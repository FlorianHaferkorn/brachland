/**
 * D957 — Kampfbild, Vorgabe seit D1246 (`?kampfbild=0` schaltet es ab): Der Gegner sagt seinen Angriff mit Körper, Klinge und Ton an statt mit einer Farbfläche
 * am Boden und einem leuchtenden Hemd; er umkreist mit der Hüfte in Laufrichtung, und Körper stehen nicht ineinander.
 * Werte in `content/figurgegner.json` `kampfbild`. Rein, ohne three.js.
 */
import type { Kaempfer, KampfWerte, Kampfwelt, Linie } from './echtzeit.js';

const url = (name: string): string | null => typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(name);
export const KAMPFBILD = url('kampfbild') !== '0';

/**
 * D958 — das Zeichen, Vorgabe seit D1246 (`?zeichen=0` schaltet es ab): Körper, Klinge, Ton und Linienraute sagen den Treffer immer im gleichen
 * Abstand an (`content/figurgegner.json` `zeichen.vor`). Das Gelb der Raute kam mit dem Paradefenster, 0,15 s vor dem Treffer; ein
 * Mensch reagiert in rund 0,25 s. Fenster, Schaden und Zeiten der Regel bleiben.
 */
export const ZEICHEN = url('zeichen') !== '0';
/** D1244: dasselbe Zeichen bei den Regenten, `?regentenzeichen=1`. Vorgabe aus, bis Flo einen Film davon gesehen hat. */
export const REGENTENZEICHEN = ZEICHEN && url('regentenzeichen') === '1';

/** Bildebene: Kamerakoordinaten geteilt durch die Tiefe, y nach oben. */
export interface Umriss { links: number; rechts: number; oben: number; unten: number; x: number; y: number }

/**
 * D1243 — wo der Keil steht und wohin er zeigt. Er steht auf der Seite des Angreifers, von der der Schlag kommt, und seine Spitze zeigt immer
 * auf die Spielfigur. Läge er auf ihr, weicht er nach oben aus (beim Schlag von unten zur Seite des Angreifers), nie auf die andere Seite des
 * Angreifers: Dort würde er die falsche Linie ansagen. Ohne Linie (Regenten) steht er genau bei `a`. `war` = er ist in diesem Angriff schon ausgewichen und bleibt dort, statt zu springen.
 */
export function keilLage(linie: Linie | undefined, a: { x: number; y: number; quer: number; hoch: number; groesse: number }, f: Umriss, war = false): { x: number; y: number; winkel: number; weicht: boolean } {
  let x = a.x + (linie === 'rechts' ? a.quer : linie === 'links' ? -a.quer : 0), y = a.y + (linie === 'oben' ? a.hoch : linie === 'unten' ? -a.hoch : 0);
  const r = a.groesse, weicht = war || (x + r > f.links && x - r < f.rechts && y + r > f.unten && y - r < f.oben);
  if (weicht && linie === 'unten') x = a.x >= f.x ? Math.max(x, f.rechts + r) : Math.min(x, f.links - r);
  else if (weicht) y = Math.max(y, f.oben + r);
  return { x, y, winkel: Math.atan2(f.y - y, f.x - x), weicht };
}

/** Sekunden bis zum nächsten Treffer dieses Gegners, über Schwung und Erholung hinweg, wenn ein Folgeschlag aussteht; sonst `Infinity`. */
export function bisTreffer(g: Pick<Kaempfer, 'phase' | 'zeit' | 'schlag' | 'folge'>): number {
  if (g.phase === 'vorlauf') return g.schlag.vorlauf - g.zeit;
  const f = g.folge[0];
  if (!f) return Infinity;
  if (g.phase === 'aktiv') return g.schlag.aktiv - g.zeit + g.schlag.erholung + f.vorlauf;
  return g.phase === 'erholung' ? g.schlag.erholung - g.zeit + f.vorlauf : Infinity;
}

/**
 * Spannung des Körpers im Ausholen, 0…1: Bis zum Zeichen sammelt er sich nur (`vorher`), mit dem Zeichen geht er in `dauer` ganz hinein und
 * hält. So ist der Ruck bei jedem Tier gleich weit vom Treffer weg, wie lang sein Ausholen auch ist.
 */
export function zeichenSpannung(zeit: number, vorlauf: number, w: { vor: number; dauer: number; vorher: number }): number {
  const ab = Math.max(0, vorlauf - w.vor), weich = (u: number) => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
  return w.vorher * weich(zeit / Math.max(1e-6, ab || w.dauer)) + (1 - w.vorher) * weich((zeit - ab) / w.dauer);
}

/** Einstellung „Schlagfläche am Boden“; mit `?kampfbild=0` steht sie nicht im Menü, dann ist die Fläche immer da. */
export const SCHLAGFLAECHE = 'schlagflaeche';

/** Clip der erhobenen Hände für den, der aufgibt und zurückweicht (`tools/videoclips.json`); das Knien bleibt `Koerper_Aufgabe`. */
export const ERGEBEN = 'Koerper_Ergeben';

/**
 * Wohin die Hüfte beim Gehen zeigt: Der Blick bleibt beim Gegenüber, die Beine laufen, wohin er sich bewegt. `x`/`z` ist die
 * Bewegung, `blick` nach der Regel (0 = −Z). Mehr als `maxGrad` dreht sich die Hüfte nicht gegen die Schultern; geht es nach
 * hinten, laufen die Beine rückwärts und die Hüfte zeigt der Bewegung entgegen. `versatz` in Radiant.
 */
export function gangHuefte(blick: number, x: number, z: number, maxGrad: number, war = false): { versatz: number; rueck: boolean } {
  if (Math.hypot(x, z) < 1e-6) return { versatz: 0, rueck: war };
  const diff = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), hin = diff(Math.atan2(-x, -z) - blick);
  // Genau seitwärts entscheidet, was er schon tat, sonst wechselten die Beine von Bild zu Bild.
  const rueck = Math.abs(hin) > Math.PI / 2 + (war ? -0.25 : 0.25), max = maxGrad * Math.PI / 180;
  return { versatz: Math.max(-max, Math.min(max, rueck ? diff(hin + Math.PI) : hin)), rueck };
}

/**
 * Wie weit der Rumpf im Ausholen steht: 0 am Anfang, 1 sobald die Waffe oben steht (`steht`), gehalten bis `los`, im Treffer schon
 * über die Mitte hinaus (−`nach`) und im Aktiv zurück auf 0. Der Rumpf löst sich vor der Waffe, sie kommt mit ihm an.
 */
export function ausholWelle(phase: string, zeit: number, s: { vorlauf: number; aktiv: number }, steht: number, los: number, nach = 0.35): number {
  const weich = (u: number) => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
  if (phase === 'aktiv') return -nach * (1 - weich(zeit / Math.max(1e-6, s.aktiv)));
  if (phase !== 'vorlauf') return 0;
  return zeit < los ? weich(zeit / Math.max(1e-6, steht)) : 1 - (1 + nach) * weich((zeit - los) / Math.max(1e-6, s.vorlauf - los));
}

/** Lichtreflex auf dem Stahl, 0…1: Er blitzt, wenn die Waffe oben steht (`steht`, s nach Beginn des Ausholens), und klingt in `dauer` ab. */
export function klingenreflex(zeit: number, steht: number, dauer: number): number {
  const t = (zeit - steht) / dauer;
  return t < 0 || t >= 1 ? 0 : t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
}

/** D959 (Fassung A): Folgeschläge holen selbst aus, mindestens `folgeVorlauf` s. Gegner ohne die Angabe bleiben, wie sie sind. */
export function mitFolgeAnsage(w: KampfWerte): KampfWerte {
  const v = w.folgeVorlauf;
  return v === undefined || !w.kette ? w : { ...w, kette: w.kette.map(s => ({ ...s, vorlauf: Math.max(v, s.vorlauf) })) };
}

/** D1247: Nach einer Parade steht der Gegner `offen` s offen (`content/figurgegner.json` `zeichen.paradeOffen`). Die Regenten bleiben bei `PARADE_BETAEUBT`. */
export const mitParadeLohn = (w: KampfWerte, offen: number): KampfWerte => ({ ...w, paradeOffen: offen });

/** Alle Gegner dieser Welt bekommen einen festen Körper (Regel `trenneKoerper`, D794). */
export function mitFestenKoerpern(w: Kampfwelt): Kampfwelt {
  for (const g of w.gegner) g.werte = { ...g.werte, koerperfest: true };
  return w;
}
