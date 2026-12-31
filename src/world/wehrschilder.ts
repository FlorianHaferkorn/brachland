/**
 * BRACHLAND — Aufschriften am kleinen Schieberhaus (D1786): Blechtafel, Fischzählung, Anzeige und die blaue Welle der VERIDIA
 *
 * Der Wortlaut kommt aus `content/fragmente/stauwehr.json` und den Ortstexten des Flussvaters, hier steht keiner. Gezeichnet wird auf eine Zeichenfläche, ohne
 * Bilddatei. Schriften des Rechners nur für Schablone und Anzeige; die Handschrift besteht aus eigenen Strichen und sieht überall gleich aus.
 */
import { mulberry } from './props.js';

type Stift = CanvasRenderingContext2D;
export interface Wehrtexte { tafel: string[]; zaehlung: string[] }
/** Tafel und Zählung aus dem Fundtext: jeder Satz der Tafel eine Zeile, jede Zählung eine Zeile. */
export function wehrtexte(text: string): Wehrtexte {
  const tafel = /Tafel: (.+?) Daneben/.exec(text)?.[1], zaehlung = /Fischzählung: ((?:[\d.]+ Stück, [\d.]+ kg\. ?)+)/.exec(text)?.[1];
  if (!tafel || !zaehlung) throw new Error('Stauwehr: Tafel oder Fischzählung fehlt im Fundtext');
  return { tafel: tafel.split(/(?<=\.) /), zaehlung: zaehlung.trim().split(/(?<=kg)\. ?/).filter(Boolean) };
}
/** Meldungen in Grossbuchstaben aus einem Ortstext, ohne den Punkt am Ende. */
export const meldungen = (text: string): string[] => [...text.matchAll(/(?<=[.!?] )([A-ZÄÖÜ]{3,}(?: [A-ZÄÖÜ\d]+)*)(?=\.)/g)].map(m => m[1]!);

/** Abgeplatzte Stellen: nimmt Farbe weg (`destination-out`) oder legt Rost darüber. */
function platzer(c: Stift, b: number, h: number, zahl: number, r: number, saat: number, rost?: string) {
  const z = mulberry(saat); c.save(); if (rost) c.fillStyle = rost; else c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < zahl; i++) { const x = z() * b, y = z() * h, g = r * (.25 + z() ** 3 * 1.6); c.beginPath(); for (let k = 0; k < 7; k++) { const w = k / 7 * 6.283, q = g * (.5 + .7 * z()); c.lineTo(x + Math.cos(w) * q * 1.3, y + Math.sin(w) * q); } c.closePath(); c.globalAlpha = .5 + .5 * z(); c.fill(); }
  c.restore();
}
/** Schablonenschrift: schmale Fette, senkrechte Stege in jeder Zeile. */
function schablone(c: Stift, zeilen: readonly string[], b: number, y0: number, schritt: number, hoehe: number, farbe: string) {
  c.save(); c.fillStyle = farbe; c.textAlign = 'center'; c.textBaseline = 'middle';
  zeilen.forEach((t, i) => { c.font = `700 ${i ? hoehe : hoehe * 1.12}px "Arial Narrow", Arial, sans-serif`; c.fillText(t, b / 2, y0 + schritt * i, b * .86); }); c.restore();
}

/** Stammstück Blechtafel: emailliertes Blech mit Aufdruck, Schraublöchern und Rostkanten. */
export function blechtafel(c: Stift, b: number, h: number, zeilen: readonly string[], saat = 178_650) {
  // Zu lange Zeilen brechen am Wort um, damit die Schrift gross bleibt.
  const kurz = zeilen.flatMap(t => { if (t.length <= 24) return [t]; const w = t.split(' '), aus = ['']; for (const s of w) { const l = aus.at(-1)!; if ((l + ' ' + s).trim().length > 22) aus.push(s); else aus[aus.length - 1] = (l + ' ' + s).trim(); } return aus; });
  c.fillStyle = '#a39a7c'; c.fillRect(0, 0, b, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(40,34,20,.10)'); g.addColorStop(1, 'rgba(50,34,18,.42)'); c.fillStyle = g; c.fillRect(0, 0, b, h);
  c.strokeStyle = '#26241f'; c.lineWidth = b * .008; c.strokeRect(b * .035, b * .035, b * .93, h - b * .07);
  const s = h * .78 / kurz.length; schablone(c, kurz, b, h * .5 - s * (kurz.length - 1) / 2, s, Math.min(s * .72, h * .16), '#211f1b');
  platzer(c, b, h, 46, b * .010, saat, '#5b3420'); platzer(c, b, h, 12, b * .022, saat + 1, '#47291b');
  for (const [x, y] of [[.03, .05], [.97, .05], [.03, .95], [.97, .95]] as const) { const r = c.createRadialGradient(b * x, h * y, 1, b * x, h * y, b * .06); r.addColorStop(0, '#2a1a12'); r.addColorStop(.2, 'rgba(92,48,26,.9)'); r.addColorStop(1, 'rgba(92,48,26,0)'); c.fillStyle = r; c.fillRect(b * x - b * .06, h * y - b * .06, b * .12, b * .12); }
}

/** Handschrift: je Zeichen Strichzüge im Feld 0 bis 1 (x rechts, y nach unten, Grundlinie 1). */
const ZUG: Record<string, readonly (readonly number[])[]> = {
  0: [[.5, 0, .12, .3, .15, .8, .5, 1, .85, .7, .85, .25, .5, 0]], 1: [[.25, .28, .6, 0, .55, 1]], 2: [[.15, .25, .45, 0, .82, .2, .7, .5, .12, 1, .9, .97]], 3: [[.15, .08, .8, .05, .45, .42, .85, .62, .7, .95, .15, .95]],
  4: [[.6, 0, .1, .65, .9, .62], [.68, .35, .62, 1.05]], 5: [[.85, .02, .3, .04, .22, .45, .75, .45, .85, .75, .55, 1, .12, .92]], 6: [[.75, .03, .3, .35, .15, .8, .5, 1, .82, .75, .5, .55, .2, .72]], 7: [[.12, .06, .88, .04, .4, 1], [.3, .5, .75, .48]],
  8: [[.5, .48, .2, .22, .5, 0, .8, .22, .5, .48, .15, .78, .5, 1, .85, .78, .5, .48]], 9: [[.8, .3, .45, .5, .2, .25, .5, 0, .82, .2, .75, .7, .55, 1]], '.': [[.3, .96, .38, 1]], ',': [[.35, .95, .2, 1.2]],
  S: [[.85, .12, .5, 0, .2, .22, .55, .5, .8, .75, .45, 1, .1, .88]], t: [[.45, .1, .4, .9, .7, .98], [.15, .4, .8, .36]], 'ü': [[.12, .45, .15, .9, .5, .98, .8, .45, .8, 1], [.3, .2, .33, .25], [.65, .18, .68, .23]], c: [[.85, .5, .45, .42, .2, .75, .5, 1, .88, .9]],
  k: [[.2, 0, .18, 1], [.8, .42, .22, .72, .85, 1]], g: [[.8, .48, .4, .42, .18, .7, .5, .92, .8, .5, .78, 1.2, .4, 1.38, .1, 1.2]],
};
export const schreibbar = (t: string) => [...t].every(z => z === ' ' || z in ZUG);
function handschrift(c: Stift, t: string, x: number, y: number, h: number, z: () => number) {
  const b = h * .56; c.save(); c.lineCap = c.lineJoin = 'round'; let ort = x;
  for (const s of t) { if (s !== ' ') for (const zug of ZUG[s] ?? []) { c.lineWidth = h * (.075 + .035 * z()); c.globalAlpha = .72 + .28 * z(); c.beginPath(); for (let i = 0; i < zug.length; i += 2) { const px = ort + (zug[i]! + (zug[i + 1]! - .5) * -.18) * b * .82 + (z() - .5) * h * .045, py = y + zug[i + 1]! * h + (z() - .5) * h * .045; if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke(); } ort += s === '.' || s === ',' ? b * .5 : s === ' ' ? b * .6 : b; y += (z() - .5) * h * .02; }
  c.restore();
}
export const schriftbreite = (t: string, h: number) => [...t].reduce((s, z) => s + h * .56 * (z === '.' || z === ',' ? .5 : z === ' ' ? .6 : 1), 0);

/** Stammstück Fischzählung: Vordruck auf dem Klemmbrett, mit Bleistift ausgefüllt. Die Striche werden von Zeile zu Zeile fahriger. */
export function fischzaehlung(c: Stift, b: number, h: number, zeilen: readonly string[], saat = 178_660) {
  c.fillStyle = '#4d3b29'; c.fillRect(0, 0, b, h); c.save(); c.translate(b * .055, h * .075); c.rotate(.008); const w = b * .89, l = h * .88; c.fillStyle = '#b3a88a'; c.fillRect(0, 0, w, l);
  const fleck = c.createRadialGradient(w * .75, l * .85, 4, w * .75, l * .85, w * .6); fleck.addColorStop(0, 'rgba(82,60,30,.45)'); fleck.addColorStop(.85, 'rgba(92,70,38,.28)'); fleck.addColorStop(1, 'rgba(92,70,38,0)'); c.fillStyle = fleck; c.fillRect(0, 0, w, l);
  c.fillStyle = 'rgba(50,56,60,.75)'; c.font = `600 ${l * .058}px Arial, sans-serif`; c.textBaseline = 'middle'; c.fillText('Fischzählung', w * .06, l * .075); c.strokeStyle = 'rgba(60,66,70,.5)'; c.lineWidth = 2; const n = 11; for (let i = 0; i <= n; i++) { const y = l * (.15 + .078 * i); c.beginPath(); c.moveTo(w * .04, y); c.lineTo(w * .96, y); c.stroke(); }
  const z = mulberry(saat); c.strokeStyle = '#2e2d30'; zeilen.forEach((t, i) => { const voll = l * .056, hh = voll * Math.min(1, w * .88 / schriftbreite(t, voll)); handschrift(c, t, w * .06 + z() * 6, l * (.15 + .078 * (i * 2 + 1)) - hh * 1.08, hh, z); });
  c.restore(); c.fillStyle = '#6d6a62'; c.fillRect(b * .32, 0, b * .36, h * .06); c.fillStyle = '#3f3d39'; c.fillRect(b * .32, h * .045, b * .36, h * .018);
}

/**
 * Stammstück Firmenwelle: Zeichen der VERIDIA, eine einzelne Wellenlinie über einem waagerechten Strich, verblasstes Blau, mit der Schablone gesprüht, abgeplatzt.
 * Ohne Schrift. Entwurf, bis Flo ihn gesehen hat. Durchsichtiger Grund: Er sitzt auf Türen, Kisten und Schildern.
 */
export function firmenwelle(c: Stift, b: number, h: number, saat = 178_670) {
  c.save(); c.clearRect(0, 0, b, h); const farbe = '#3f6d8f', d = h * .125, x0 = b * .1, x1 = b * .9, y = h * .4, a = h * .2; c.fillStyle = farbe;
  // Eine Periode mit steiler Mitte; die Enden sind gerade abgeschnitten wie bei einer Blechschablone.
  c.beginPath(); for (const s of [-1, 1]) for (let k = 0; k <= 48; k++) { const t = s < 0 ? k / 48 : 1 - k / 48, q = y - a * Math.sin(t * 2 * Math.PI) * (.92 + .08 * Math.cos(t * 2 * Math.PI)); c.lineTo(x0 + (x1 - x0) * t, q + s * d * (.5 + .22 * Math.sin(t * Math.PI))); } c.closePath(); c.fill();
  c.fillRect(x0, h * .76, x1 - x0, d * .92);
  // Stege der Schablone, dann Nebel vom Sprühen und Verlust.
  c.globalCompositeOperation = 'destination-out'; for (const t of [.36, .7]) c.fillRect(x0 + (x1 - x0) * t, h * .74, b * .014, d * 1.2);
  c.globalCompositeOperation = 'source-over'; platzer(c, b, h, 95, h * .020, saat); platzer(c, b, h, 9, h * .055, saat + 1);
  const z = mulberry(saat + 2); c.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 30; i++) { c.fillStyle = z() > .5 ? 'rgba(126,148,158,.30)' : 'rgba(36,58,76,.25)'; c.fillRect(z() * b, 0, b * (.01 + .04 * z()), h); } c.restore();
}

/** Stammstück Bestandsanzeige: Fallblattanzeige mit zwei Zeilen. Leer stehen dunkle Blätter da. */
export function bestandsanzeige(c: Stift, b: number, h: number, zeilen: readonly string[], spalten = 17) {
  c.fillStyle = '#0c0d0c'; c.fillRect(0, 0, b, h); const bz = b * .94 / spalten, hz = h * .40, x0 = b * .03, zeichen = zeilen.length === 1 ? [zeilen[0]!, ''] : [zeilen[0] ?? '', zeilen[1] ?? ''];
  zeichen.forEach((t, r) => { const y = h * .07 + r * h * .46, von = Math.floor((spalten - t.length) / 2); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < spalten; i++) { const x = x0 + i * bz, s = t[i - von] ?? ' '; c.fillStyle = '#1b1d1a'; c.fillRect(x + bz * .05, y, bz * .9, hz); if (s.trim()) { c.fillStyle = '#e2dcc4'; c.font = `700 ${hz * .8}px "Arial Narrow", Arial, sans-serif`; c.fillText(s, x + bz / 2, y + hz * .53, bz * .8); } c.fillStyle = '#060706'; c.fillRect(x, y + hz * .49, bz, Math.max(1, h * .008)); } });
}
