/** D1450: Ein Aufsetzen ergibt höchstens einen Abdruck. Weltmeter, +Y oben, bei Kurs 0 vorwärts nach −Z. */
import type { Fussspuren } from '../data/schema.js';
import { wertrauschen } from '../world/wandschaden.js';
import type { Biom } from '../world/osm.js';

export type Spurmass = Fussspuren['arten'][string];
export type Auftritt = (x: number, z: number, kurs: number, seite: number, skala: number) => void;

export interface Spurgrund {
  biom: Biom;
  nass: number;
  wasser: number;
  befestigt: boolean;
  schlamm: boolean;
  steigung: number;
}

/** Das Feuchtefeld misst den Abstand zum Wasser. Moor bleibt auch abseits des Ufers weich. */
export function spurfeuchte(w: Fussspuren, g: Spurgrund): number {
  if (g.befestigt || g.biom === 'fels' || g.steigung > w.hangMax || g.wasser > w.wattiefeM) return 0;
  // Eine eigene Torf- oder Schlammdecke ersetzt den Bewuchs des groben Biomrasters.
  if (!g.schlamm && (g.biom === 'wiese' || g.biom === 'wald' || g.biom === 'gebuesch')) return 0;
  if (g.wasser > 0) return 1;
  if (g.schlamm || g.biom === 'moor') return Math.max(w.moorfeuchte, g.nass);
  return g.nass >= w.uferAb ? g.nass : 0;
}

/** Näherung für den Druck: Last je Bein auf einer zur Länge² proportionalen Fläche.
 * Bei vergrößerten Tieren wächst die Masse mit der dritten Potenz, der Druck also linear.
 * Die Wurzel dämpft große Unterschiede. Tiefe steuert nur die Schattierung. */
export function eindruck(w: Fussspuren, art: Spurmass, skala: number, nass: number) {
  const druck = art.kg / w.bezugKg * 2 / art.beine * (w.arten.spieler.langM / art.langM) ** 2 * skala;
  return {
    tiefe: w.tiefeM * Math.sqrt(druck * nass),
    dauer: w.trockenS + (w.nassS - w.trockenS) * nass,
  };
}

/** Der Mond, das bedeckte Ortslicht und der Westhimmel am Moor liefern nur Streulicht.
 * Den örtlichen Übergang mit derselben Gewichtung wie in der Szene mischen. */
export function spursonne(tag: boolean, scheibe: number, wolken: number, ort: number, ortssonne: boolean) {
  if (!tag || scheibe <= 0) return 0;
  const frei = 1 - wolken;
  return frei * (1 - ort) + (ortssonne ? ort : 0);
}

/** Ortsfeste Streuung. Andere Tiere, Bildfolge und Wiederbelegung ändern den Wurf nicht. */
export function spurstreuung(w: Fussspuren, x: number, z: number) {
  const r = w.relief, wurf = (saat: number) => 2 * wertrauschen(x / w.arten.spieler.langM, z / w.arten.spieler.langM, saat) - 1;
  return { tiefe: 1 + r.streuung * wurf(r.saat), winkel: r.drehungGrad * Math.PI / 180 * wurf(r.saat + 1) };
}

/** Bei flachem Schwung kann das Lastminimum zwischen zwei Bildern liegen. Erst
 * bei voller Last und nach der Sohlenkorrektur den nächsten Tritt verbrauchen. */
export function schuhwechsel(w: Fussspuren) {
  const wechsel = fusswechsel(), s = w.schritt;
  let zuletzt = -1, letzterTritt: number | undefined;
  return {
    loese() { zuletzt = -1; wechsel.loese(); },
    abgehoben() { zuletzt = -1; wechsel.abgehoben(); },
    auflage(i: number, hub: number, last: number) {
      // Bei gemischtem Gang kann ein Stiefel sehr flach schwingen und Restlast
      // behalten. Trug zuletzt der andere, genügt die Entlastung als Nachweis.
      if (last <= .01 || ((hub > s.hubM || zuletzt === 1 - i) && last < s.entlastet)) return wechsel.aufgesetzt(i, false);
      return last >= s.traegt && wechsel.aufgesetzt(i, true);
    },
    // Beim Abrollen kann der gleiche Stiefel vorn nochmals Last aufnehmen.
    // Auf dem Weg zählt erst der andere Fuß, bei der Landung zählen beide.
    aufgesetzt(i: number, spalt: number, gang: boolean, zyklus?: number) {
      if (spalt > s.spaltM) return wechsel.aufgesetzt(i, false);
      if (gang && i === zuletzt) return false;
      // Beim Mischen der Clips kann das hintere Bein vor seinem Schwung kurz
      // Last zurückbekommen. Bis zur halben Schrittdauer den Kontakt offen halten.
      if (gang && zuletzt >= 0 && zyklus !== undefined && letzterTritt !== undefined
        && Math.abs(zyklus - letzterTritt) < s.abstandZyklen) return wechsel.aufgesetzt(i, false);
      zuletzt = gang ? i : -1;
      letzterTritt = zyklus;
      return true;
    },
  };
}

/** Nur der Übergang vom Schwung zum Stand zählt, auch nach Pause oder Ortswechsel kein erster Stempel. */
export function fusswechsel() {
  let oben = 0;
  return {
    loese() { oben = 0; },
    abgehoben() { oben = 3; }, // nach dem Sprung können beide Schuhe gleichzeitig aufsetzen
    aufgesetzt(i: number, steht: boolean) {
      const bit = 1 << i, warOben = (oben & bit) !== 0;
      if (steht) oben &= ~bit;
      else oben |= bit;
      return steht && warOben;
    },
  };
}

/** D138: Die tiefen Modellpunkte bewegen sich im Windmaterial diagonal gepaart.
 * Einmal die Mitte jeder Auflage lesen. Beim Vogel gehören alle Zehen einer Seite zusammen. */
export function fusslagen(p: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }, beine: number) {
  const teile = Array.from({ length: beine }, () => ({ links: Infinity, rechts: -Infinity, vorn: Infinity, hinten: -Infinity }));
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > .03) continue;
    const x = p.getX(i), z = p.getZ(i);
    const t = teile[+(x > 0) + (beine === 4 && z < -.15 ? 2 : 0)];
    t.links = Math.min(t.links, x); t.rechts = Math.max(t.rechts, x);
    t.vorn = Math.min(t.vorn, z); t.hinten = Math.max(t.hinten, z);
  }
  return teile.filter(t => Number.isFinite(t.links)).map(t => {
    const x = (t.links + t.rechts) / 2, z = (t.vorn + t.hinten) / 2;
    return { x, z, paar: (x < 0 ? -1 : 1) * (z < -.15 ? -1 : 1) };
  });
}

export function modelltritte(fuesse: ReturnType<typeof fusslagen>, tritt: Auftritt) {
  const wechsel = fusswechsel();
  return (lauf: { x: number; z: number; kurs: number; gang: number; tempo: number }, takt: number, skala: number) => {
    if (!lauf.tempo) { wechsel.loese(); return; }
    const hub = Math.cos(takt);
    for (let i = 0; i < fuesse.length; i++) {
      const f = fuesse[i];
      if (!wechsel.aufgesetzt(i, hub * f.paar <= 0)) continue;
      const dx = skala * f.x, dz = skala * (f.z + Math.sin(takt) * f.paar * .11 * lauf.gang);
      const s = Math.sin(lauf.kurs), c = Math.cos(lauf.kurs);
      tritt(lauf.x + dx * c + dz * s, lauf.z - dx * s + dz * c, lauf.kurs, Math.sign(dx), skala);
    }
  };
}

/** Eine feste Zahl von Plätzen, der älteste wird zuerst überschrieben. Nach Ablauf des letzten Tritts ruht das Netz. */
export function spurplaetze(grenze: number) {
  let frei = 0, ende = 0, zeit = 0, zahl = 0;
  return {
    get zeit() { return zeit; },
    get zahl() { return zahl; },
    belege(dauer: number) {
      ende = Math.max(ende, zeit + dauer);
      const i = frei;
      frei = (frei + 1) % grenze;
      zahl = Math.max(zahl, i + 1);
      return i;
    },
    weiter(dt: number) {
      zeit += dt;
      if (zeit >= ende) frei = zahl = 0;
    },
  };
}

export type Spurauflage = (x: number, z: number) => { y: number; nass: number; wasser: number } | undefined;
