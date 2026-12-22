import type { Kampfbericht } from './kampfende.js';

export type Kampfmeldung =
  | { art: 'regulaer'; sieg: boolean; bericht: Kampfbericht }
  | { art: 'umwelt' }
  | { art: 'rueckzug' };

type BerichtLeser = () => Kampfbericht | undefined;

let letzteKennung = 0;

/** Der Abschluss gehört zu genau einer Aufstellung im laufenden Spiel. */
export function neuerKampfabschluss() {
  const kennung = ++letzteKennung;
  let leser: { lese: BerichtLeser } | undefined;
  let abgeschlossen: Kampfmeldung['art'] | undefined;

  return {
    kennung,
    bindeLeser(lese: BerichtLeser): () => void {
      const bindung = { lese };
      if (!abgeschlossen) leser = bindung;
      return () => { if (leser === bindung) leser = undefined; };
    },
    durchUmweltBeendet: () => abgeschlossen === 'umwelt',
    /** Erst nach den synchronen Bildaufrufern melden. Eine Niederlage im selben Bild hat Vorrang. */
    meldeRueckzug(pruefe: () => boolean, melde: (meldung: Extract<Kampfmeldung, { art: 'rueckzug' }>) => void): void {
      const bindung = leser;
      if (abgeschlossen || !bindung) return;
      queueMicrotask(() => {
        if (!abgeschlossen && leser === bindung && pruefe()) melde({ art: 'rueckzug' });
      });
    },
    uebernimm(meldung: Kampfmeldung): { sieg: boolean; bericht?: Kampfbericht } | undefined {
      if (abgeschlossen) return undefined;
      const rueckzug = meldung.art === 'rueckzug' ? leser?.lese() : undefined;
      if (meldung.art === 'rueckzug') {
        const tier = rueckzug?.gegner[0];
        // Nur den noch offenen Kampf gegen ein Tier still verlassen. Echte Kampfenden bleiben regulär.
        if (!rueckzug || rueckzug.sieg || rueckzug.gegner.length !== 1 || !tier || tier.mensch || tier.ausgang !== 'steht') return undefined;
      }
      abgeschlossen = meldung.art;
      const vorher = leser;
      leser = undefined;
      if (meldung.art === 'regulaer') return { sieg: meldung.sieg, bericht: meldung.bericht };
      if (meldung.art === 'rueckzug') return { sieg: false, bericht: rueckzug };
      const stand = vorher?.lese();
      return { sieg: false, bericht: stand && { ...stand, sieg: false } };
    },
  };
}

export type Kampfabschluss = ReturnType<typeof neuerKampfabschluss>;
