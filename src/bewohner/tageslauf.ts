/**
 * BRACHLAND — Tageslauf eines Bewohners (D862)
 *
 * Aus Plätzen, Fußwegen und Blöcken entsteht einmal je Ablauf ein Fahrplan über den ganzen Spieltag. Wo jemand steht,
 * folgt damit allein aus der Uhr: nach dem Laden, nach einem Kampf und in jedem Test gleich. Nichts davon wird
 * gespeichert. Rein, ohne three.js; Koordinaten in Weltmetern (x nach Ost, z nach Süd).
 */
import type { Bewohner, Taetigkeit } from '../data/schema.js';
import { alleGelten, type Augenblick } from './bedingungen.js';
import { TAG_SEKUNDEN } from './uhr.js';

export type Punkt = readonly [number, number];
export type Last = 'keine' | 'leer' | 'voll';
interface Abschnitt {
  von: number; bis: number;
  tut: Taetigkeit; last: Last;
  /** Platz, an dem er steht, oder zu dem er geht. */
  platz: string;
  blick?: number;
  strecke?: Strecke;
}
export interface Fahrplan { ablauf: string; abschnitte: readonly Abschnitt[] }
export interface Aufenthalt {
  x: number; z: number;
  /** Drehung um y wie `rotation.y` der Szene: 0 = Nord, positiv nach links. */
  drehung: number;
  tut: Taetigkeit; last: Last; platz: string; tempo: number;
  /** Geführt statt nach Plan (D868): bleibt vor dem Spieler nicht von sich aus stehen und sieht ihn im Stand an. */
  gefuehrt?: true;
  /** Schaut in `drehung`, auch wenn der Spieler vor ihr steht oder sie anspricht (D872). */
  blickt?: true;
  /** Im Haus und nicht anzusprechen (D878). */
  zu?: true;
}

const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface Strecke { punkte: readonly Punkt[]; meter: readonly number[] }

/** Zeiten aus D177. Der bisherige Gang wechselt bei diesen Tagesanteilen die Richtung. */
const HEIM = .2, ZUM_WIRT = .74;
export const abendgang = (zeit: number) => zeit >= ZUM_WIRT || zeit < HEIM;

/** Ohne gespeicherte Figurposition reicht der letzte Aufbruch. Der Rückweg
 * hat bis zum Folgeabend länger Zeit als der Hinweg und endet wieder am Haus. */
export function letzterAbendweg(bis: number): { von: number; bis: number } | null {
  if (bis < ZUM_WIRT) return null;
  return { von: Math.floor(bis - ZUM_WIRT) + ZUM_WIRT, bis };
}

/** Weg zum Wirt ohne eigenen Fahrplan. Während der Rast dieselben Meter
 * wie im Bild ablaufen, auch wenn mitten im Warten der Rückweg beginnt.
 * Negative Meter sind der Rückweg vom kurzen Gang vor dem eigenen Haus. */
export function abendwegNachWarten({ von, bis }: { von: number; bis: number }, meter: number,
  laengeM: number, tempoMS: number): number {
  // Bis zur nächsten Zielstunde wird höchstens eine Mitternacht überschritten.
  for (const tag of [Math.floor(von), Math.floor(von) + 1]) {
    for (const ende of [tag + HEIM, tag + ZUM_WIRT, tag + 1]) {
      const bisHier = Math.min(ende, bis);
      if (bisHier <= von) continue;
      const strecke = (bisHier - von) * TAG_SEKUNDEN * tempoMS;
      if (ende === tag + ZUM_WIRT) meter = Math.max(0, meter - strecke);
      else meter = Math.min(laengeM, meter + strecke);
      von = bisHier;
    }
  }
  return meter;
}

/** Weglänge in der Laufebene, wie die Schrittweite in tagesfigur.ts. */
export function fussweg(punkte: readonly Punkt[]): Strecke {
  const meter = [0];
  for (let i = 1; i < punkte.length; i++) meter.push(meter[i - 1] + abstand(punkte[i - 1], punkte[i]));
  return { punkte, meter };
}

/** D177. Die Gäste stehen vor dem Wirt im Halbkreis. Auch der Rückweg folgt allen Knicken. */
export function zumWirt(heim: Punkt, knicke: readonly Punkt[], wirt: Punkt, blick: number, gast: number, anzahl: number): Strecke {
  const w = blick * Math.PI / 180 + (gast - (anzahl - 1) / 2) * .55;
  return fussweg([heim, ...knicke, [wirt[0] - Math.sin(w) * 3.2, wirt[1] - Math.cos(w) * 3.2]]);
}

export function aufStrecke({ punkte, meter: m }: Strecke, weit: number) {
  let i = 1;
  while (i < m.length - 1 && m[i] < weit) i++;
  const [ax, az] = punkte[i - 1], [bx, bz] = punkte[i], t = (weit - m[i - 1]) / (m[i] - m[i - 1] || 1);
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, drehung: Math.atan2(-(bx - ax), -(bz - az)) };
}

export const ablaufVon = (b: Bewohner, a: Augenblick) => b.ablaeufe.find(x => alleGelten(x.wenn, a)) ?? b.ablaeufe.at(-1)!;

/** Punkte eines Fußwegs samt Anfang und Ende. Ohne eingetragenen Weg geht es nicht weiter: ein Datenfehler. */
export function wegZwischen(b: Bewohner, von: string, nach: string, meter: (ll: Punkt) => Punkt): Punkt[] {
  // Breitensuche über die eingetragenen Wege: Nicht jedes Paar braucht einen eigenen.
  const her = new Map<string, string>([[von, von]]), offen = [von];
  for (const p of offen) for (const w of b.wege) {
    const q = w.von === p ? w.nach : w.nach === p ? w.von : undefined;
    if (q && !her.has(q)) { her.set(q, p); offen.push(q); }
  }
  if (!her.has(nach)) throw new Error(`${b.id}: kein Weg von ${von} nach ${nach}`);
  const halte = [nach];
  while (halte[0] !== von) halte.unshift(her.get(halte[0])!);
  const punkte: Punkt[] = [meter(b.plaetze[von].ort)];
  for (let i = 1; i < halte.length; i++) {
    const w = b.wege.find(x => x.von === halte[i - 1] && x.nach === halte[i]) ?? b.wege.find(x => x.nach === halte[i - 1] && x.von === halte[i])!;
    const knicke = w.punkte.map(meter);
    punkte.push(...(w.von === halte[i - 1] ? knicke : knicke.reverse()), meter(b.plaetze[halte[i]].ort));
  }
  return punkte;
}

export function baueFahrplan(b: Bewohner, ablauf: Bewohner['ablaeufe'][number], meter: (ll: Punkt) => Punkt): Fahrplan {
  const bloecke = ablauf.bloecke;
  const blockBei = (s: number) => {
    const t = (s % TAG_SEKUNDEN) / TAG_SEKUNDEN;
    let i = bloecke.length - 1;
    for (let k = 0; k < bloecke.length; k++) if (t >= bloecke[k].ab) i = k;
    return i;
  };
  // Zwei Tage hintereinander gehen, der zweite gilt: Er beginnt dort, wo der erste aufgehört hat.
  const roh: Abschnitt[] = [];
  let s = 0, block = blockBei(0), nr = 0;
  let platz = bloecke[block].stationen[0].platz, last: Last = bloecke[block].stationen[0].last;
  const bisBlockende = () => blockBei(s) !== block ? 0
    : (bloecke[(block + 1) % bloecke.length].ab * TAG_SEKUNDEN - s % TAG_SEKUNDEN + TAG_SEKUNDEN) % TAG_SEKUNDEN || (bloecke.length === 1 ? TAG_SEKUNDEN : 0);
  const steh = (tut: Taetigkeit, l: Last, dauer: number) => {
    const vor = roh.at(-1);
    if (vor && !vor.strecke && vor.platz === platz && vor.tut === tut && vor.bis === s) vor.bis = s + dauer;
    else roh.push({ von: s, bis: s + dauer, tut, last: l, platz, blick: b.plaetze[platz].blick });
    s += dauer;
  };
  while (s < 2 * TAG_SEKUNDEN) {
    const jetzt = blockBei(s);
    if (jetzt !== block) { block = jetzt; nr = 0; }
    const stationen = bloecke[block].stationen, st = stationen[nr % stationen.length];
    nr++;
    if (st.platz !== platz) {
      const strecke = fussweg(wegZwischen(b, platz, st.platz, meter));
      const dauer = strecke.meter.at(-1)! / (last === 'voll' ? b.tempo.beladen : b.tempo.leer);
      // Kein Gang mehr, der erst nach dem Ende des Blocks ankäme: Sie bleibt, wo sie ist.
      if (nr > 1 && dauer > bisBlockende()) { steh('stehen', last, Math.max(1e-3, bisBlockende())); continue; }
      roh.push({ von: s, bis: s + dauer, tut: 'gehen', last, platz: st.platz, strecke });
      s += dauer; platz = st.platz;
    }
    const dauer = stationen.length === 1 ? bisBlockende() : st.dauer ?? 10;
    // Der winzige Schritt trägt über Rundungsreste am Blockende hinweg.
    steh(st.tut, st.last, Math.max(1e-3, dauer));
    last = st.last;
  }
  const abschnitte = roh.filter(x => x.bis > TAG_SEKUNDEN && x.von < 2 * TAG_SEKUNDEN)
    .map(x => ({ ...x, von: x.von - TAG_SEKUNDEN, bis: x.bis - TAG_SEKUNDEN }));
  return { ablauf: ablauf.id, abschnitte };
}

/** Im Haus oder auf dem Weg dorthin (D876). */
export function gehtHeim(f: Fahrplan, sekunde: number): boolean {
  const s = ((sekunde % TAG_SEKUNDEN) + TAG_SEKUNDEN) % TAG_SEKUNDEN, i = f.abschnitte.findLastIndex(a => a.von <= s);
  const a = f.abschnitte[Math.max(0, i)], n = f.abschnitte[(Math.max(0, i) + 1) % f.abschnitte.length];
  return a.tut === 'drinnen' || (a.tut === 'gehen' && n.tut === 'drinnen');
}

const BLICK = Math.PI / 180;
/** Wo und wie er zu dieser Sekunde des Tages ist. */
export function aufenthalt(b: Bewohner, f: Fahrplan, sekunde: number, meter: (ll: Punkt) => Punkt): Aufenthalt {
  const s = ((sekunde % TAG_SEKUNDEN) + TAG_SEKUNDEN) % TAG_SEKUNDEN;
  let u = 0, o = f.abschnitte.length - 1;
  while (u < o) { const m = (u + o + 1) >> 1; if (f.abschnitte[m].von <= s) u = m; else o = m - 1; }
  const a = f.abschnitte[u];
  if (!a.strecke) {
    const [x, z] = meter(b.plaetze[a.platz].ort);
    return { x, z, drehung: (a.blick ?? 0) * BLICK, tut: a.tut, last: a.last, platz: a.platz, tempo: 0 };
  }
  const gesamt = a.strecke.meter.at(-1)!;
  const weit = Math.min(gesamt, (s - a.von) / (a.bis - a.von) * gesamt);
  return { ...aufStrecke(a.strecke, weit), tut: 'gehen', last: a.last, platz: a.platz, tempo: gesamt / (a.bis - a.von) };
}
