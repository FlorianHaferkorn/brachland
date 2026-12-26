/** D1485–D1489 · Beugung der Menschen. Nur Haut und Stoff, ohne Rückwirkung auf die Pose. */
import { FIGUR, GRAD } from './werte.js';

export const gelenkeGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('gelenke') === '1';
export const GELENKE_AN = typeof location !== 'undefined' && gelenkeGewaehlt(location.search);
export const FORM = FIGUR.gelenke;
export type Gelenk = 'ellbogen' | 'knie' | 'hand' | 'schulter' | 'huefte';

export interface Verbindung {
  art: Gelenk;
  oben: number;
  unten: number;
  hilfe: number;
  /** D1351 verteilt das Gewicht des Unterarms bereits auf bis zu drei Knochen. */
  drall: number[];
}

/**
 * Scharnier: Auf der Mittellinie trägt die Winkelhalbierende den ganzen Querschnitt.
 * Nach der Rundung übernimmt das jeweilige Glied bis zum Zonenrand linear. Damit liegen auch zwei
 * verschieden gewichtete Stofflagen auf demselben Bogen. Gemalt bleibt die Summe
 * des Paares, z.B. neben der freien Bahn eines Rocksaums am anderen Bein.
 * An Schulter, Hüfte und Hand bestimmt die gemalte Falte selbst die Mitte:
 * Gleiche Teile beider Seiten gehen an die Hilfe, der Überschuss bleibt stehen.
 */
export function verteileLast(last: Map<number, number>, v: Verbindung, laengs: number): void {
  const { oben, unten, hilfe, drall } = v, form = FORM[v.art];
  const a = last.get(oben) ?? 0;
  let b = last.get(unten) ?? 0;
  for (const i of drall) b += last.get(i) ?? 0;
  if (!a && !b) return;
  if ('zone' in form) {
    let t = laengs / form.zone;
    if (Math.abs(t) >= 1) return;
    if ('rundung' in form && Math.abs(laengs) < form.rundung) {
      // Die lineare Rampe hätte an der Kniescheibe einen Knick. Die Kubik
      // beginnt flach und trifft die Rampe mit gleicher Steigung wieder.
      const u = Math.abs(laengs) / form.rundung;
      t *= u * (2 - u);
    }
    const summe = a + b;
    last.set(oben, summe * Math.max(0, -t));
    const rest = summe * Math.max(0, t);
    if (b && drall.length) {
      for (const i of drall) last.set(i, (last.get(i) ?? 0) * rest / b);
      last.set(unten, (last.get(unten) ?? 0) * rest / b);
    } else last.set(unten, rest);
    last.set(hilfe, summe * (1 - Math.abs(t)));
  } else if (a && b) {
    const teil = Math.min(a, b);
    last.set(oben, a - teil);
    last.set(unten, b - teil);
    last.set(hilfe, 2 * teil);
  }
}

/** Gleiche Lasten immer nach Knochennummer auflösen, unabhängig von der Reihenfolge am UV-Schnitt. */
export function vierGewichte(last: Map<number, number>, nummern: Uint16Array, werte: Float32Array, start: number): void {
  const beste = [...last].filter(p => p[1] > 0).sort(([i, a], [j, b]) => b - a || i - j).slice(0, 4);
  const summe = beste.reduce((s, p) => s + p[1], 0);
  for (let k = 0; k < beste.length; k++) {
    nummern[start + k] = beste[k][0];
    werte[start + k] = beste[k][1] / summe;
  }
}

/** An beiden Enden mit waagrechter Tangente in die feste Bindung übergehen. */
export function nahanteil(abstand: number): number {
  const t = Math.max(0, Math.min(1, (FORM.nah - abstand) / FORM.ausblenden));
  return t * t * (3 - 2 * t);
}

export interface Lastfeld { nummern: Uint16Array; werte: Float32Array }

/** Einmal beim Binden. Gemeinsame Knochen auf denselben Platz setzen, die
 * übrigen von beiden Enden her, stärkste zuerst. So teilen sich nur bei
 * mehr als vier verschiedenen Knochen zwei der schwächeren einen Platz. */
export function ordneWechsel(fern: Lastfeld, nah: Lastfeld, start: number): void {
  const rest = new Map<number, number>();
  for (let k = start; k < start + 4; k++) {
    const b = fern.nummern[k], w = fern.werte[k];
    if (w) rest.set(b, (rest.get(b) ?? 0) + w);
  }
  // vierGewichte hat die Nahbindung schon nach absteigender Last geordnet.
  for (let k = start; k < start + 4; k++) {
    const b = nah.nummern[k];
    fern.nummern[k] = b;
    fern.werte[k] = nah.werte[k] ? rest.get(b) ?? 0 : 0;
    if (nah.werte[k]) rest.delete(b);
  }
  let k = start + 3;
  for (const [b, w] of [...rest].sort(([i, x], [j, y]) => y - x || i - j)) {
    while (fern.werte[k]) k--;
    fern.nummern[k] = b;
    fern.werte[k] = w;
    if (!nah.werte[k]) nah.nummern[k] = b;
    k--;
  }
}

/** Ein Knochen darf seinen Platz erst mit Gewicht null abgeben. Bei vier
 * belegten Plätzen ohne gemeinsamen Knochen die Wechsel zeitlich versetzen,
 * damit immer ein tragender Anteil bleibt. */
export function mischeLast(fern: Lastfeld, nah: Lastfeld, ziel: Lastfeld, stellen: Uint32Array, t: number): boolean {
  let wechsel = false;
  for (const start of stellen) {
    let summe = 0;
    for (let j = 0; j < 4; j++) {
      const k = start + j, a = fern.nummern[k], b = nah.nummern[k];
      let w = (1 - t) * fern.werte[k] + t * nah.werte[k];
      let nr = a;
      if (a !== b) {
        const grenze = (j + 1) / 5;
        w = t < grenze ? fern.werte[k] * (1 - t / grenze) : nah.werte[k] * ((t - grenze) / (1 - grenze));
        if (t >= grenze) nr = b;
      }
      if (ziel.nummern[k] !== nr) wechsel = true;
      ziel.nummern[k] = nr;
      ziel.werte[k] = w;
      summe += w;
    }
    for (let k = start; k < start + 4; k++) ziel.werte[k] /= summe;
  }
  return wechsel;
}

interface Drehung { x: number; y: number; z: number; w: number }

/**
 * Drehung des Kindes gegen die Bindung im Elternraum. Die normierte Summe
 * der Einheitsquaternionen halbiert den kürzeren Bogen. Am Handgelenk ist
 * der Ausgang die volle Unterarmdrehung, so bleibt nur das Abknicken zu teilen.
 * 1 − cos(Winkel/2) ist im Stand null und hat dort auch Steigung null.
 */
export function halbeDrehung(von: Drehung, bis: Drehung, ziel: Drehung): number {
  const cos = von.x * bis.x + von.y * bis.y + von.z * bis.z + von.w * bis.w;
  const vorzeichen = cos < 0 ? -1 : 1;
  const mal = 1 / Math.sqrt(2 + 2 * Math.abs(cos));
  ziel.x = (von.x + vorzeichen * bis.x) * mal;
  ziel.y = (von.y + vorzeichen * bis.y) * mal;
  ziel.z = (von.z + vorzeichen * bis.z) * mal;
  ziel.w = (von.w + vorzeichen * bis.w) * mal;
  return Math.max(0, 1 - Math.abs(cos));
}

export function dicke(art: Gelenk, beugung: number): number {
  return 1 + FORM[art].zuwachs * beugung;
}

/** Die Kniescheibe steht nach vorn. Quer zur Beugeebene verjüngt sich der
 * Querschnitt zur Gelenkmitte hin, am Zonenrand trägt wieder das Glied allein. */
export function breite(art: Gelenk, beugung: number): number {
  return art === 'knie' ? 1 - FORM.knie.verjuengung * beugung : dicke(art, beugung);
}

/** Schub entgegen der Differenz beider Längsachsen, bei reiner Drehung null. */
export function schub(art: Gelenk, beugung: number): number {
  const form = FORM[art];
  // Am Ellbogen schon im mittleren Winkelbereich greifen lassen:
  // 1 − cos⁴(Winkel/2) statt 1 − cos(Winkel/2).
  const anteil = art === 'ellbogen' ? 1 - (1 - beugung) ** 4 : beugung;
  return 'spitze' in form ? -.5 * form.spitze * anteil : 0;
}

type Ort = { x: number; y: number; z: number };
const minus = (a: Ort, b: Ort) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const kreuz = (a: Ort, b: Ort) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const skalar = (a: Ort, b: Ort) => a.x * b.x + a.y * b.y + a.z * b.z;
function drehe(p: Ort, w: number) {
  const c = Math.cos(w), s = Math.sin(w);
  return { x: p.x, y: c * p.y - s * p.z, z: s * p.y + c * p.z };
}

const pruefung = FORM.pruefGrad * GRAD;
interface Probe { lage: Ort; weg: Ort; drall: number }
export interface Ecke { ruhe: Ort; last: number; proben: Probe[] }

function rolle(p: Ort, w: number): Ort {
  const c = Math.cos(w), s = Math.sin(w);
  return { x: c * p.x + s * p.z, y: p.y, z: c * p.z - s * p.x };
}

/** Nur beim Laden. Probe im lokalen Raum des Scharniers (+Y längs, +X Beugung).
 * Der Weg einer Ecke beim Ändern der Hilfslast ist eine Gerade. Für den Ärmel
 * auch die beiden Drehrichtungen der Zwischenknochen aus D1351 einbeziehen. */
export function pruefeEcke(art: Gelenk, ruhe: Ort, last: number, mitte: number, ende: number): Ecke {
  const halb = drehe(ruhe, pruefung / 2), beugung = 1 - Math.cos(pruefung / 2);
  const d = dicke(art, beugung), s = schub(art, beugung);
  const ziel = { x: halb.x * breite(art, beugung), y: halb.y * d + s * (Math.cos(pruefung) - 1), z: halb.z * d + s * Math.sin(pruefung) };
  function probe(w: number): Probe {
    const p = { ...ruhe };
    if (w) {
      const m = minus(rolle(ruhe, w / 2), ruhe), e = minus(rolle(ruhe, w), ruhe);
      p.x += mitte * m.x + ende * e.x;
      p.z += mitte * m.z + ende * e.z;
    }
    const basis = ruhe.y > 0 ? drehe(p, pruefung) : p;
    const weg = minus(ziel, basis);
    const lage = { x: basis.x + last * weg.x, y: basis.y + last * weg.y, z: basis.z + last * weg.z };
    return { lage, weg, drall: (1 - last) * (mitte / 2 + ende) * w };
  }
  const proben = [probe(0)];
  if (mitte || ende) proben.push(probe(pruefung), probe(-pruefung));
  return { ruhe, last, proben };
}

/**
 * Schmale Dreiecke am Hosenbein können den Beugebogen wie eine Sehne schneiden.
 * Die orientierte Fläche in Richtung der mitgedrehten Bindungsnormalen muss
 * positiv bleiben. Nur bei zu wenig Reserve längs des Flächengradienten die
 * kleinste nötige Laständerung verteilen. Nahtkopien teilen sich dieselbe Ecke.
 */
export function sichereFlaechen(felder: [Ecke, Ecke, Ecke][], zone: number): void {
  const proben = felder.flatMap(([a, b, c]) => {
    const n = kreuz(minus(b.ruhe, a.ruhe), minus(c.ruhe, a.ruhe));
    const t = (a.ruhe.y + b.ruhe.y + c.ruhe.y) / (3 * zone);
    return Array.from({ length: Math.max(a.proben.length, b.proben.length, c.proben.length) }, (_, i) => {
      const u = a.proben[i] ?? a.proben[0], v = b.proben[i] ?? b.proben[0], w = c.proben[i] ?? c.proben[0];
      const normal = drehe(rolle(n, (u.drall + v.drall + w.drall) / 3), pruefung * (1 + t) / 2);
      return { a, b, c, u, v, w, normal, soll: FORM.flaechenreserve * skalar(n, n) };
    });
  });
  const aendere = (e: Ecke, wert: number) => {
    const d = Math.max(-e.last, Math.min(1 - e.last, wert));
    e.last += d;
    for (const p of e.proben) {
      p.lage.x += d * p.weg.x; p.lage.y += d * p.weg.y; p.lage.z += d * p.weg.z;
    }
  };
  // Benachbarte Dreiecke teilen Ecken, deshalb begrenzt nachführen.
  for (let lauf = 0; lauf < 8; lauf++) {
    let fertig = true;
    for (const { a, b, c, u, v, w, normal, soll } of proben) {
      const fehlt = soll - skalar(normal, kreuz(minus(v.lage, u.lage), minus(w.lage, u.lage)));
      if (fehlt <= soll * 1e-4) continue;
      const da = skalar(normal, kreuz(u.weg, minus(v.lage, w.lage)));
      const db = skalar(normal, kreuz(v.weg, minus(w.lage, u.lage)));
      const dc = skalar(normal, kreuz(w.weg, minus(u.lage, v.lage)));
      const quadrat = da * da + db * db + dc * dc;
      if (!quadrat) continue;
      const f = fehlt / quadrat;
      aendere(a, f * da); aendere(b, f * db); aendere(c, f * dc);
      fertig = false;
    }
    if (fertig) break;
  }
}
