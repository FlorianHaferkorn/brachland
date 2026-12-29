/**
 * D795 — Welchen Clip die Wachlinie (K7-Wolf, `content/gegner/wachwolf.json` `wache`) gerade spielt und an welcher Stelle.
 *
 * Renderfrei: Die Regel (`echtzeit.ts`) ist die Wahrheit, das Bild folgt ihr. `hat` sagt, welche Clips die geladene Datei
 * trägt — die eigenen Wolfsclips gibt es nur im feinen Modell. Fehlt einer, kommt `null`, und `Kampfplatz.tsx` zeichnet
 * den Augenblick wie jedes andere Tier.
 *
 * Marken der Clips am 22.12.2026 an der Datei gemessen: `Biss` und `Aufbaeumen` holen bis 0,5 s aus, das Maul ist erst
 * bei 0,6 s vorn. Die Regel setzt den Schaden zu Beginn von `aktiv`; `satzZeit` (D787) zieht den Satz deshalb davor.
 */
import type { Kaempfer } from './echtzeit.js';
import { satzZeit } from '../figur/kette.js';

export interface Wachbild {
  clip: string;
  /** Feste Stelle im Clip (s); `null`: Der Clip läuft selbst mit `rate`. */
  zeit: number | null;
  rate: number;
  schleife: boolean;
}

/** Sekunden im Clip; Tempo in m/s, für das die Schleife gebaut ist. */
export const WACHCLIP = {
  Biss: { scheitel: 0.5, vorn: 0.6, ende: 1.3 },
  Aufbaeumen: { scheitel: 0.5, vorn: 0.6, ende: 1.2 },
  Haken: { fest: 0.6, loest: 2.1, ende: 2.5 },
  Zusammenbruch: { ende: 1.4 },
  Schuetteln: { ende: 1.6 },
  Wachgang: 1.4, Hinken: 0.7, Trab: 1.6 / 0.53,
} as const;
/** Darunter steht er; ab `trab` läuft er, ab `galopp` übernimmt der Galopp des Rigs. */
const TEMPO = { steht: 0.15, trab: 1.9, galopp: 4.8 };

const fest = (clip: string, zeit: number, ende: number): Wachbild => ({ clip, zeit: Math.max(0, Math.min(zeit, ende * 0.999)), rate: 0, schleife: false });
const lauf = (clip: string, rate: number): Wachbild => ({ clip, zeit: null, rate, schleife: true });

/** `gehalten`: Die Marke der Spielerin liegt gerade auf ihm. `v`: gezeichnetes Tempo (m/s). */
export function wachBild(g: Kaempfer, v: number, gehalten: boolean, hat: (clip: string) => boolean, wild = false): Wachbild | null {
  if (!g.werte.wache && !(wild && g.werte.gegnerart === 'wolf')) return null;
  const b = waehle(g, v, gehalten);
  return b && hat(b.clip) ? b : null;
}

function waehle(g: Kaempfer, v: number, gehalten: boolean): Wachbild | null {
  const s = g.schlag, w = g.werte.wache;
  // Das Rudel übernimmt nur den Sprungbiss. Gang, Rückzug und Trefferreaktion bleiben seine eigenen.
  if (!w && g.phase !== 'vorlauf' && g.phase !== 'aktiv' && g.phase !== 'erholung') return null;
  switch (g.phase) {
    case 'vorlauf': case 'aktiv': case 'erholung': {
      const auf = s.name === w?.aufbaeumen.name, c = auf ? WACHCLIP.Aufbaeumen : WACHCLIP.Biss;
      // D959: Mit langer Folgeansage holt das Rudel neu aus. Der kurze Nachbiss beginnt mitten im Ducken.
      const holtAus = !w && g.werte.folgeVorlauf !== undefined && s.vorlauf >= g.werte.folgeVorlauf;
      const start = !auf && !holtAus && s.name !== g.werte.schlag.name ? c.scheitel / 2 : 0;
      // D953: Das Rudel nimmt die Vorderläufe im Sprung hoch. Ab Kontakt läuft der Clip weiter,
      // auch während des Trefferfensters. Erst nach dem letzten Biss strecken wir die Landung.
      if (!w && g.phase !== 'vorlauf') {
        const nach = c.vorn + s.aktiv;
        const t = g.phase === 'aktiv' ? c.vorn + g.zeit
          : g.folge.length ? nach + g.zeit : nach + (c.ende - nach) * Math.min(1, g.zeit / s.erholung);
        return fest('Biss', t, c.ende);
      }
      const kp = satzZeit(g.phase, g.zeit, s);
      // Steht noch ein Nachbiss aus, zieht er nur an; sonst füllt der Rückweg die Erholung.
      const t = kp.phase === 'vorlauf' ? start + (c.scheitel - start) * Math.min(1, kp.zeit / s.vorlauf)
        : kp.phase === 'aktiv' ? c.scheitel + (c.vorn - c.scheitel) * Math.min(1, kp.zeit / s.aktiv)
        : g.folge.length > 0 ? c.vorn + g.zeit : c.vorn + (c.ende - c.vorn) * Math.min(1, g.zeit / s.erholung);
      return fest(auf ? 'Aufbaeumen' : 'Biss', t, c.ende);
    }
    case 'betaeubt': {
      const dauer = g.betaeubtFuer ?? g.werte.betaeubt;
      // Im Griff steht er festgehakt; der Griff endet genau dort, wo sich der Haken löst — dann bäumt er sich auf.
      if (gehalten) return fest('Haken', WACHCLIP.Haken.fest + (WACHCLIP.Haken.loest - WACHCLIP.Haken.fest) * Math.min(1, g.zeit / dauer), WACHCLIP.Haken.ende);
      if (g.bricht && !g.hinkt) return fest('Zusammenbruch', WACHCLIP.Zusammenbruch.ende * Math.min(1, g.zeit / dauer), WACHCLIP.Zusammenbruch.ende);
      return g.gestellt ? fest('Haken', WACHCLIP.Haken.ende * Math.min(1, g.zeit / dauer), WACHCLIP.Haken.ende) : null;
    }
    case 'bereit':
      if (g.hinkt) return lauf('Hinken', v < TEMPO.steht ? 0 : v / WACHCLIP.Hinken);
      if (v < TEMPO.steht) return lauf('Lauern', 1);
      if (v < TEMPO.trab) return lauf('Wachgang', v / WACHCLIP.Wachgang);
      return v < TEMPO.galopp ? lauf('Trab', v / WACHCLIP.Trab) : null;
    case 'gefallen':
      return g.ausgang === 'gereinigt' && g.zeit < WACHCLIP.Schuetteln.ende && v < TEMPO.steht
        ? fest('Schuetteln', g.zeit, WACHCLIP.Schuetteln.ende) : null;
    default: return null;
  }
}

/**
 * D940: Ein Treffer in die Ansage. Er bricht sie nicht (nur Wurf, Parade und Haltungsbruch tun das), darum sah es aus, als
 * spüre der Wolf nichts. Jetzt reisst es den Kopf in Schlagrichtung weg und hoch; nach `dauer` s ist er zurück, und vor dem
 * Satz klingt es aus (`aus` s), damit der Biss pünktlich und gerade ankommt. Grad auf Hals und Kopf zusammen, über dem Clip;
 * `leib` (Grad) und `weg` (m) nehmen den Rumpf über stehenden Läufen mit, denn von hinten verdeckt die Spielfigur oft den Kopf.
 * Den Clip zurückzuspulen war im Bild nicht zu sehen, er hält die Ausholpose 0,25 s lang. Nur Bild — eine Verzögerung in der
 * Regel ist gemessen und verworfen: ab 0,06 s nahm blindes Hämmern mit der Klinge weniger Schaden als heute.
 */
export const ZUCKEN = { gier: 34, nick: -16, roll: 14, leib: 10, weg: 0.08, dauer: 0.26, aus: 0.12 } as const;
/** Stärke 0…1 zu diesem Augenblick: schnell da (nach einem Drittel), langsamer zurück. */
export function zuckStaerke(g: Kaempfer): number {
  const s = g.schlag, u = g.seitTreffer / ZUCKEN.dauer;
  // Der Treffer muss in diese Ansage gefallen sein, nicht in das, was davor war.
  if (!g.werte.wache || g.phase !== 'vorlauf' || g.seitTreffer > g.zeit || u >= 1) return 0;
  const bisSatz = s.vorlauf - Math.min(s.aktiv, s.vorlauf / 2) - g.zeit;
  return 6.75 * u * (1 - u) * (1 - u) * Math.max(0, Math.min(1, bisSatz / ZUCKEN.aus));
}
/**
 * Der Satz: wie weit (m) der Leib über den Clip hinaus nach vorn geht. Die Regel trifft bis 2,2 m, das Maul reicht im
 * Clip gut 1,3 m vor die Mitte — der Rest ist der Sprung, nach dem wirklichen Abstand, damit der Biss dort ankommt, wo
 * er schadet. Beim Sprung verlassen die Pfoten den Boden; benannte Vereinfachung: Der Leib gleitet dabei 0,05–0,1 s.
 */
export interface Satz { weite: number; von: number; ziel: number }
export const SATZ = { maul: 1.35, tief: 0.1, hoechstens: 0.75, abkling: 10 } as const;
export const neuerSatz = (): Satz => ({ weite: 0, von: 0, ziel: 0 });

/** `abstand`: Mitte zu Mitte; `radius`: der Spielerin. Gibt die Weite dieses Bilds zurück. */
export function fuehreSatz(a: Satz, g: Kaempfer, abstand: number, radius: number, dt: number): number {
  const s = g.schlag, kp = satzZeit(g.phase, g.zeit, s);
  if (kp.phase === 'vorlauf') {
    // Der Nachbiss kommt von dort, wo der erste Satz endete.
    if (s.name === g.werte.schlag.name || s.name === g.werte.wache?.aufbaeumen.name || s.vorlauf >= 0.3) a.weite *= Math.exp(-SATZ.abkling * dt);
    a.von = a.weite;
    a.ziel = Math.max(a.von, Math.min(SATZ.hoechstens, abstand - radius + SATZ.tief - SATZ.maul));
  } else if (kp.phase === 'aktiv') a.weite = a.von + (a.ziel - a.von) * Math.min(1, kp.zeit / s.aktiv);
  else if (g.phase === 'erholung' && g.folge.length === 0) {
    const u = Math.min(1, g.zeit / s.erholung);
    a.weite = a.ziel * (1 - u) * (1 - u);
  } else if (g.phase !== 'erholung') a.weite *= Math.exp(-SATZ.abkling * dt);
  return a.weite;
}

/**
 * D799: Auf dem fein gezeichneten Fell (`tierfein`) deckt volles Leuchten die Haare zu, Kopf und Schulter werden eine Farbfläche.
 * Die Ansage tragen dort Haltung, Bodenfächer und Richtungszeichen; das Leuchten (`glut`) färbt nur noch.
 * D943: Im Licht von `klartag` war er mit 1,2 fast einfarbig orange oder blau; 0,25 lässt das Fell stehen und tönt noch erkennbar.
 * D940: Beim Treffer zuckt der Wolf; ein volles Aufblitzen deckte genau diese 120 ms weiss zu (`blitz`). Beide mal Fellfarbe.
 */
export const IM_FELL = { glut: 0.25, blitz: 0.5 };
