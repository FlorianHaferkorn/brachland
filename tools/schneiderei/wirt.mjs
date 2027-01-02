/**
 * D1735 · node --import tsx tools/schneiderei/wirt.mjs [Ausgabeordner] [Stoffordner] [--neu]
 * Hemd, Weste und Hose des Wirts, auf seinem eigenen Körper gefallen (D1767), in seine Figur einbauen. Genäht wird in der
 * Lage am Förster (grundlage.py, tragbar.py), danach kehrt jede Ecke mit derselben Abbildung an seinen Körper zurück.
 * Alle Längen in m im Binderaum, vorn −Z.
 */
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { compactPrimitive, quantize } from '@gltf-transform/functions';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BAUTEN } from '../../src/spieler/koerpermass.ts';
import { SCHNEIDER_TOENE } from '../../src/spieler/schneiderstoff.ts';
import { ausputz } from './ausputz.mjs';
import { fernhaut, haargrau, hautbild } from './hautbild.mjs';
import { aermelansatz, hosenschlitz, kartenGlatt } from './glattlegen.mjs';
import { gesichtsruhe, hautdetail } from './hautdetail.mjs';
import { halskragen, kopfrahmen } from './halskragen.mjs';
import { koerperweg } from './koerperweg.mjs';
import { fernform, kopfform, kopforte } from './kopfform.mjs';
import { KNOEPFE, LOECHER, knopfloecher, setzeKnoepfe, traeger } from './knopfleiste.mjs';
import { taschen } from './taschen.mjs';
import { aermelstand, bereit, einkleiden, fernfassung, io, karten, knoten, matrizen, netz, normiere, rueckbindung, schnitt, skelett, trenneStiefel, vektor, vorbereiten, vereinfache } from './einkleiden.mjs';

const HELD = 'public/figuren/held/', BAU = 'wirtSchneider', LAGER = '.cache/schneiderei/';
/** Der Wirt misst mit dem kleineren Kopf 1,666 m (content/koerpergroessen.json). Höhen aus den Bauten vor der Umstellung gelten mal MAL. */
const MAL = BAUTEN[BAU].mal ?? 1;
const ziel = process.argv[2] ?? '.cache/schneiderei/wirt', stoffe = process.argv[3] ?? '.cache/schneiderei/wirt-kleid/tragbar';

// Umrisse von Weste und Hose in g150-wirt-ganz-01 (Bildpunkte: Zeile, links, rechts), von Hand abgelesen.
// `m` liegt im Bild links (x > 0). Je Zeile wird von Kante zu Kante gestreckt, die Falten bleiben gerechnet.
/** Das Licht der Stube und die Tonkurve verstärken den Kontrast: Streuung im Fotolicht 1,0 statt 0,6 wie im Zielbild. */
const HAERTE = .7;
const VORLAGE = 'docs/bilder/zielbild/g150-wirt-ganz-01.jpg';
/** Sohle als Zeile der Vorlage und Meter je Bildpunkt bei 1,70 m (tools/mess/koerperbild.json). */
const SOHLE = 1114, BILDPUNKT = .001646;
/** D1844: Die Vorderseite liegt näher an der Kamera als die Körpermitte. Knöpfe, Taschen und Abnutzung saßen deshalb 13 Bildpunkte zu hoch. */
const VORN = 1101;
/** D1844, je Bildzeile von g150-wirt-ganz-01: Vorderkante und Seite der Weste zur Mitte hin, in Bildpunkten. */
const WESTE = {
  m: { kante: [[285, 7], [320, 10], [345, 14], [400, 7], [450, 6], [500, 7], [520, 12], [540, 18], [592, 15]], seite: [[255, 11], [300, 9], [345, 8], [375, 0], [525, 0], [550, 12], [592, 9]] },
  p: { kante: [[285, 0], [320, 5], [345, 9], [400, 6], [450, 7], [500, 5], [520, 8], [540, 11], [592, 11]], seite: [[255, 5], [300, 2], [345, 2], [375, 0], [525, 0], [550, 12], [592, 9]] },
};
/** D1844: So weit reichen Manschette und Hosensaum in der Vorlage weiter nach unten. Der Saum liegt vorn auf dem Rist, hinten tiefer (Meter über der Sohle). */
const AERMELLAENGE = .041, SAUM = { vorn: .1, hinten: .085 };
const UMRISS = {
  'weste-m': [[268, 322, 352], [300, 318, 384], [350, 317, 393], [400, 315, 389], [450, 314, 382], [500, 311, 374], [550, 311, 366], [578, 330, 358]],
  'weste-p': [[268, 510, 543], [300, 482, 545], [350, 473, 549], [400, 477, 550], [450, 483, 551], [500, 489, 552], [550, 501, 553], [578, 506, 534]],
  'hose-m': [[582, 312, 428], [650, 316, 431], [705, 312, 431], [750, 313, 419], [800, 315, 407], [850, 313, 400], [900, 312, 398], [1000, 315, 390], [1034, 319, 385]],
  'hose-p': [[582, 436, 551], [650, 436, 547], [705, 436, 553], [750, 446, 551], [800, 455, 550], [850, 461, 550], [900, 466, 550], [1000, 473, 549], [1034, 481, 546]],
};
/** D1820 · Ärmel der Vorlage von der Achsel bis zur Manschette, ebenso abgelesen. Nur für die Falten. */
const AERMEL = {
  'aermel-m': [[291, 291, 320], [322, 277, 319], [366, 263, 316], [411, 251, 313], [455, 242, 309], [499, 236, 307], [544, 234, 306], [584, 245, 307]],
  'aermel-p': [[291, 548, 577], [322, 549, 590], [366, 551, 606], [411, 551, 615], [455, 555, 624], [499, 558, 629], [544, 559, 633], [584, 566, 622]],
};
/** D1844 · [Zeile der Vorlage, fehlende mm je Seite außen], gemessen mit `rand` aus koerperbild.ts gegen den freigestellten Umriss des Fotos. */
const WEITE = {
  arm: [[470, 0], [506, 6], [528, 12], [550, 25], [572, 18], [590, 6], [632, 5]],
  hose: [[575, 0], [612, 7], [700, 7], [726, 9], [770, 18], [814, 22], [925, 22], [968, 16], [1034, 10]],
};
const linie = (tab, y) => {
  let k = 1; while (k < tab.length - 1 && tab[k][0] < y) k++;
  const [a, b] = [tab[k - 1], tab[k]], t = T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
};
const linear = Float32Array.from({ length: 256 }, (_, i) => i <= 10 ? i / 255 / 12.92 : ((i / 255 + .055) / 1.055) ** 2.4);

/** Abrieb, Flicken und Stopfstellen der Vorlage als Faktor je Atlaspunkt. Hinten nur der weiche Anteil der Hose. */
const LODEN = [.01641, .01967, .01253], LODEN_Y = .2126 * LODEN[0] + .7152 * LODEN[1] + .0722 * LODEN[2]; // wie schneiderstoff.ts
/** Bildstellen (Index im RGB-Feld) unter den Dreiecken einer Bahn, mit einem Bildpunkt Rand. */
function texel(uv, I, ab, laenge, breite) {
  const aus = new Set();
  for (let k = ab; k < ab + laenge; k += 3) {
    const [A, B, C] = [I[k], I[k + 1], I[k + 2]].map(i => uv[i].map(v => v * breite));
    const f = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (!f) continue;
    const luft = 1.5 / Math.sqrt(Math.abs(f));
    for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 1)); y <= Math.min(breite - 1, Math.max(A[1], B[1], C[1]) + 1); y++)
      for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) - 1)); x <= Math.min(breite - 1, Math.max(A[0], B[0], C[0]) + 1); x++) {
        const u = ((x + .5 - A[0]) * (C[1] - A[1]) - (y + .5 - A[1]) * (C[0] - A[0])) / f, v = ((B[0] - A[0]) * (y + .5 - A[1]) - (B[1] - A[1]) * (x + .5 - A[0])) / f;
        if (Math.min(u, v, 1 - u - v) >= -luft) aus.add(3 * (y * breite + x));
      }
  }
  return aus;
}

/**
 * D1767 · Westenstoff der Vorlage in linearem Licht: Knöpfe und Knopflöcher sind aus der Umgebung aufgefüllt (sie sind
 * eigene Teile), jede Glättung zählt nur Punkte der Bahn. Vorher zog der helle Bildhintergrund in die Kanten.
 */
const westenbild = (() => { let quelle; const fertig = new Map(); return async (teil, sigma) => {
  const key = teil + sigma; if (fertig.has(key)) return fertig.get(key);
  quelle ??= await sharp(VORLAGE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = quelle.info, maske = new Float32Array(w * h), bild = Float32Array.from(quelle.data, x => linear[x]), tab = UMRISS[teil] ?? AERMEL[teil];
  for (let y = tab[0][0]; y <= tab.at(-1)[0]; y++) { const [l, r] = linie(tab, y); for (let x = Math.ceil(l + 1); x <= r - 1; x++) maske[y * w + x] = UMRISS[teil] && y < 294 && (teil === 'weste-m' ? x > 353 : x < 513) ? 0 : 1; } // Dort liegt der Hemdkragen auf.
  for (const [[cx, cy], a, b] of teil === 'weste-m' ? KNOEPFE.map(c => [c, 8.5, 8.5]) : teil === 'weste-p' ? LOECHER.map(c => [c, 9.5, 4.5]) : []) for (let y = Math.floor(cy - b); y <= cy + b; y++) for (let x = Math.floor(cx - a); x <= cx + a; x++) if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1) maske[y * w + x] = 0;
  const kern = Array.from({ length: 2 * Math.ceil(3 * sigma) + 1 }, (_, i) => Math.exp(-((i - Math.ceil(3 * sigma)) ** 2) / (2 * sigma ** 2))), R = Math.ceil(3 * sigma);
  const falte = feld => { for (const schritt of [1, w]) { const aus = new Float32Array(w * h); for (let y = 250; y < 600; y++) for (let x = 200; x < 660; x++) { let q = 0; for (let k = -R; k <= R; k++) q += kern[k + R] * feld[y * w + x + k * schritt]; aus[y * w + x] = q; } feld = aus; } return feld; };
  const g = falte(maske), k = [0, 1, 2].map(j => falte(maske.map((m, i) => m * bild[3 * i + j])));
  const roh = (x, y) => { let r = 0, o; do { o = -1; for (let a = -r; a <= r && o < 0; a++) for (const b of [-r, r]) { for (const i of [(y + a) * w + x + b, (y + b) * w + x + a]) if (g[i] > 1e-3) { o = i; break; } if (o >= 0) break; } r++; } while (o < 0 && r < 30); return o < 0 ? null : k.map(f => f[o] / g[o]); };
  /** Zwischen den Bildpunkten linear. */
  const lies = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, t = y - b, q = [roh(a, b), roh(a + 1, b), roh(a, b + 1), roh(a + 1, b + 1)], f = [(1 - u) * (1 - t), u * (1 - t), (1 - u) * t, u * t], s = f.reduce((z, x, i) => z + (q[i] ? x : 0), 0); return [0, 1, 2].map(j => q.reduce((z, c, i) => z + (c ? c[j] * f[i] : 0), 0) / s); };
  fertig.set(key, lies); return lies;
}; })();
const hellwert = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const westenmittel = async teil => { const lies = await westenbild(teil, 1.3), tab = UMRISS[teil], m = [0, 0, 0]; let n = 0; for (let y = tab[0][0]; y < tab.at(-1)[0]; y += 3) { const [l, r] = linie(tab, y); for (let x = l + 2; x < r - 2; x += 3) { lies(x, y).forEach((v, k) => { m[k] += v; }); n++; } } return m.map(v => v / n); };
/** Abnutzung als Faktor gegen das Mittel. Schatten der Vorlage schwächer als Abrieb: Einen Teil liefert im Spiel das Licht. */
const abnutzung = f => T.MathUtils.clamp(f < 1 ? f ** SCHATTEN : f, .35, 2.6);
const SCHATTEN = .8;

/** Umrechnung zwischen Bildpunkt der Vorlage und Lage im Stand für eine Bahn aus `UMRISS`. */
function bildlage(teil, P, ids) {
  const tab = UMRISS[teil], raster = new Map();
  // Rand der Bahn je Zentimeter Höhe, danach Höhe und Breite auf die Vorlage.
  for (const i of ids) { const k = Math.round(P[i].y * 100), r = raster.get(k) ?? [9, -9]; r[0] = Math.min(r[0], P[i].x); r[1] = Math.max(r[1], P[i].x); raster.set(k, r); }
  // Über 5 cm gemittelt und dazwischen linear, sonst springt das Bild an jeder Zeile.
  const reihe = k => { let a = 0, b = 0, n = 0; for (let j = -2; j <= 2; j++) { const q = raster.get(k + j); if (q) { a += q[0]; b += q[1]; n++; } } return n ? [a / n, b / n] : null; };
  const rand = y => { const k = Math.floor(y * 100), t = y * 100 - k, u = reihe(k) ?? reihe(k + 1), o = reihe(k + 1) ?? u; return [u[0] + t * (o[0] - u[0]), u[1] + t * (o[1] - u[1])]; };
  const zeile = y => VORN - y / BILDPUNKT;
  const ort = p => { const y = T.MathUtils.clamp(zeile(p.y), tab[0][0], tab.at(-1)[0]), [l, r] = linie(tab, y), [a, b] = rand(p.y); return [T.MathUtils.clamp(T.MathUtils.mapLinear(p.x, b, a, l, r), l + 2, r - 2), y]; };
  /** Umkehrung, nur Weste. */
  const lage = (x, z) => { const y = (VORN - z) * BILDPUNKT, [l, r] = linie(tab, z), [a, b] = rand(y); return [T.MathUtils.mapLinear(x, l, r, b, a), y]; };
  return { ort, lage };
}

async function abrieb(P, N, uv, I, bahnen, { farbe, orm, normale, breite }, entfernt, auflage) {
  const unter = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(entfernt)), treffer = {};
  const lies = async weich => { let b = sharp(VORLAGE).removeAlpha(); if (weich) b = b.blur(weich); return b.raw().toBuffer({ resolveWithObject: true }); };
  const scharf = await lies(0), weich = await lies(9), aufbaum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(auflage)), { width: w, height: h } = scharf.info;
  const probe = ({ data }, x, y) => { const o = 3 * (Math.min(h - 1, Math.round(y)) * w + Math.min(w - 1, Math.round(x))); return [linear[data[o]], linear[data[o + 1]], linear[data[o + 2]]]; };
  const aus = Buffer.from(farbe);
  // Die Fasern des Lodens streuen grün und violett. Der Wirt trägt schwarzbraunes Tuch: ein Farbton (D1737).
  const srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
  farbe = Buffer.from(farbe);
  for (const [name, [ab, laenge]] of Object.entries(bahnen)) if (name.startsWith('weste-') && !name.includes('besatz')) for (const q of texel(uv, I, ab, laenge, breite)) {
    // D1739: Gewachstes Tuch ist ruhig. Die Wolken des Lodenscans wirkten wie gesprenkelter Stein.
    for (let j = 0; j < 3; j++) farbe[q + j] = Math.round(srgb(LODEN[j]));
  }
  farbe.copy(aus);
  for (const [teil, tab] of Object.entries(UMRISS)) {
    const [art, seite] = teil.split('-');
    const teile = Object.keys(bahnen).filter(n => art === 'weste' ? n === 'weste-vorderteil-' + seite : ['hose-vorderteil-' + seite, 'hose-hinterteil-' + seite].includes(n));
    const ids = [...new Set(teile.flatMap(n => { const [a, l] = bahnen[n]; return Array.from(I.subarray(a, a + l)); }))];
    const { ort } = bildlage(teil, P, ids);
    const fein = art === 'weste' && await westenbild(teil, 1.3), falte = art === 'weste' && [await westenbild(teil, 2.2), await westenbild(teil, 14)], fleck = art === 'weste' && await westenbild(teil, 2.2), hoehen = new Map();
    let mittel = [0, 0, 0], zahl = 0;
    for (let y = tab[0][0]; y < tab.at(-1)[0]; y += 3) { const [l, r] = linie(tab, y); for (let x = l; x < r; x += 3) { probe(scharf, x, y).forEach((v, k) => { mittel[k] += v; }); zahl++; } }
    mittel.forEach((v, k) => { mittel[k] = v / zahl; });
    if (fein) mittel = await westenmittel(teil);
    // Rost und Bräune der Vorlage voll übernehmen (Rot zu Grün 1,2 bis 1,33 gegen 1,0 im Tuch), übrige Buntheit halb.
    const rost = c => T.MathUtils.smoothstep(c[0] / c[1] / (mittel[0] / mittel[1]), 1.04, 1.16);
    const bunt = (g, voll = 0) => { const f = hellwert(g) / hellwert(mittel); return g.map((v, k) => mittel[k] * f * (v / (mittel[k] * f)) ** (.5 + 1.0 * voll)); };
    for (const name of teile) {
      const [ab, laenge] = bahnen[name];
      for (let k = ab; k < ab + laenge; k += 3) {
        const e = [I[k], I[k + 1], I[k + 2]], [A, B, C] = e.map(i => uv[i].map(v => v * breite));
        const f = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (!f) continue;
        for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 1)); y <= Math.min(breite - 1, Math.max(A[1], B[1], C[1]) + 1); y++)
          for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) - 1)); x <= Math.min(breite - 1, Math.max(A[0], B[0], C[0]) + 1); x++) {
            const u = ((x + .5 - A[0]) * (C[1] - A[1]) - (y + .5 - A[1]) * (C[0] - A[0])) / f, v = ((B[0] - A[0]) * (y + .5 - A[1]) - (B[1] - A[1]) * (x + .5 - A[0])) / f, o = 1 - u - v;
            const luft = 1.2 / Math.sqrt(Math.abs(f)); if (Math.min(u, v, o) < -luft) continue;
            const p = new T.Vector3().addScaledVector(P[e[0]], o).addScaledVector(P[e[1]], u).addScaledVector(P[e[2]], v);
            const n = new T.Vector3().addScaledVector(N[e[0]], o).addScaledVector(N[e[1]], u).addScaledVector(N[e[2]], v).normalize();
            const hinten = name.includes('hinter'), nah = hinten ? .7 : T.MathUtils.smoothstep(-n.z, .15, .6), [bx, by] = ort(p), q = 3 * (y * breite + x);
            const s = hinten || fein ? null : probe(scharf, bx, by), g = fein ? fein(bx, by) : probe(weich, bx, by), voll = fein ? rost(fleck(bx, by)) : 0;
            let schatten = 1, zug = 0;
            if (fein) {
              // Dunkel gleich tief: gilt bei dem weichen Frontlicht der Vorlage. Höhe der Falten in m. D1820: 3,6 statt 2,5 mm, in der Stube war davon nichts zu sehen; dazu leicht schattiert.
              zug = Math.log(hellwert(falte[0](bx, by)) / hellwert(falte[1](bx, by))); hoehen.set(y * breite + x, nah * .0036 * Math.tanh(1.6 * zug));
              // Schlagschatten unter Taschenleiste und Knopf, das Licht kommt von oben.
              const t = aufbaum.closestPointToPoint(p, treffer, 0, .009); if (t) schatten = 1 - (t.point.y > p.y + .0005 ? .62 : .45) * (1 - T.MathUtils.smoothstep(t.distance, .0008, t.point.y > p.y + .0005 ? .008 : .0035));
              // Gewachstes Tuch glänzt matt, abgescheuertes nicht mehr.
              orm[q + 1] = Math.round(255 * T.MathUtils.lerp(.66, .92, T.MathUtils.smoothstep(hellwert(g) / hellwert(mittel), .8, 1.8)));
            }
            for (let j = 0; j < 3; j++) {
              const hell = s ? (.2126 * s[0] + .7152 * s[1] + .0722 * s[2]) / (.2126 * g[0] + .7152 * g[1] + .0722 * g[2]) : 1; // Farbe nur aus dem weichen Bild, sonst streut das Bildrauschen bunt
              // Buntheit der Vorlage nur zur Hälfte: In den dunklen Flächen ist sie meist Bildrauschen (D1737).
              let wert = T.MathUtils.clamp((nah * bunt(g, voll)[j] * hell + (1 - nah) * (hinten ? mittel[j] : .6 * bunt(g, voll)[j] + .4 * mittel[j])) / mittel[j], .35, 2.6);
              if (fein) wert = abnutzung(wert) * (schatten * Math.exp(.15 * nah * T.MathUtils.clamp(zug, -.9, .6))) ** (1 / HAERTE);
              // Potenz statt Umrechnung nach linear und zurück, Fehler bei diesen dunklen Tönen unter einer Stufe.
              aus[q + j] = Math.min(255, Math.round((farbe[q + j] + 14.025) * wert ** (HAERTE / 2.4) - 14.025));
            }
            // Unter den abgenommenen Taschen und Flicken ist die Verdeckung schwarz gebacken.
            if (unter.closestPointToPoint(p, treffer, 0, .016)) orm[q] = Math.max(orm[q], 225);
          }
      }
      if (fein) {
        // Falten der Vorlage als Relief. Die alten Knopflöcher des Försters in der Karte fallen damit weg.
        let bild = 0, stoff = 0; for (let k = ab; k < ab + laenge; k += 3) { const e = [I[k], I[k + 1], I[k + 2]], [A, B, C] = e.map(i => uv[i].map(v => v * breite)); bild += Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2; stoff += new T.Triangle(...e.map(i => P[i])).getArea(); }
        const schritt = Math.sqrt(stoff / bild);
        for (const [o, z] of hoehen) { const h = d => hoehen.get(o + d) ?? z, nn = new T.Vector3(-(h(1) - h(-1)) / (2 * schritt), (h(breite) - h(-breite)) / (2 * schritt), 1).normalize(); for (let j = 0; j < 3; j++) normale[3 * o + j] = Math.round(127.5 + 127.5 * nn.getComponent(j)); }
      }
    }
  }
  return aus;
}
/**
 * D1820 · Die Falten der Ärmel nach der Vorlage. Der Fall rechnet den Stoff, aber am Förster und ohne die vielen gelegenen Knicke eines
 * getragenen Flanells: In der Stube wirkten die Arme aufgeblasen. Die Helligkeit der Vorlage ohne ihren weichen Verlauf gilt als Höhe,
 * um den Arm gewickelt, hinten gespiegelt (dafür gibt es kein Bild). Liefert je Punkt Höhe in m und Helligkeit gegen die Umgebung.
 */
// Ganzbild ab Zeile 455: etwa doppelt so kräftige Knicke wie am Oberarm.
// Am aufgestützten Arm laufen sie quer, haltung-wirt.jpg (x 130–250, y 665–823).
const FALTENTIEFE = .006, FALTENTON = 1.15;
async function aermelfalten(P, felder) {
  const aus = {};
  for (const s of ['m', 'p']) {
    const teil = 'aermel-' + s, tab = AERMEL[teil], ids = [...new Set(felder['hemd-aermel-' + s])], [fein, weit] = [await westenbild(teil, 1.4), await westenbild(teil, 9)];
    const ys = ids.map(i => P[i].y).sort((a, b) => a - b), unten = ys[Math.floor(ys.length * .004)], oben = ys.at(-1), achse = [];
    for (let k = 0; k <= 60; k++) { const y = unten + (oben - unten) * k / 60, q = ids.filter(i => Math.abs(P[i].y - y) < .02).map(i => P[i]); achse.push([0, 1].map(j => { const w = q.map(p => j ? p.z : p.x); return (Math.min(...w) + Math.max(...w)) / 2; })); }
    const mitte = y => { const k = T.MathUtils.clamp((y - unten) / (oben - unten) * 60, 0, 59.999), i = Math.floor(k); return [0, 1].map(j => achse[i][j] + (k - i) * (achse[i + 1][j] - achse[i][j])); };
    aus[s] = p => {
      const [cx, cz] = mitte(p.y), w = Math.atan2(p.x - cx, cz - p.z) * 2 / Math.PI, quer = Math.abs(w) > 1 ? Math.sign(w) * (2 - Math.abs(w)) : w;
      const y = T.MathUtils.mapLinear(p.y, oben, unten, tab[0][0] - 20, tab.at(-1)[0]), [l, r] = linie(tab, y), x = (l + r) / 2 - quer * ((r - l) / 2 - 8), zeile = T.MathUtils.clamp(y, tab[0][0] + 3, tab.at(-1)[0] - 3);
      const f = Math.log(hellwert(fein(x, zeile)) / hellwert(weit(x, zeile))), rand = T.MathUtils.smoothstep(p.y, unten, unten + .03) * (1 - T.MathUtils.smoothstep(p.y, oben - .09, oben - .03));
      // Abstand der Faltentäler entlang der sichtbaren Außenkante, in m ab Ellbogen.
      // Breiten und Tiefe als Übertragung der weichen 6–12 px breiten Schatten, keine Stoffsimulation.
      const druck = T.MathUtils.smoothstep(y, 385, 455);
      let knick = 0;
      if (s === 'm' && druck) {
        const lauf = (470 - y) * BILDPUNKT + .021 * quer;
        for (const [lage, breite] of [[.102,.008],[.059,.007],[.027,.006],[.003,.006],[-.024,.009],[-.062,.007],[-.108,.01],[-.142,.006]]) {
          const t = (lauf - lage) / breite;
          knick += .55 * Math.exp(-((t - 1.5) ** 2) / 2) - Math.exp(-t*t/2);
        }
      }
      const relief = (1 + .65 * druck) * f + .6 * knick;
      return { hoehe: rand * FALTENTIEFE * Math.tanh(1.6 * relief), ton: Math.exp(rand * FALTENTON * T.MathUtils.clamp(relief, -1.2, .75)) };
    };
  }
  return aus;
}
/** Die Falten als Relief und leichte Schattierung in die Karten des Hemds rechnen, zusätzlich zum gerechneten Faltenwurf. */
function faltenkarten(P, uv, I, bahnen, { farbe, normale, breite }, falten) {
  for (const s of ['m', 'p']) {
    const [ab, l] = bahnen['hemd-aermel-' + s], hoehen = new Map(), toene = new Map(); let bild = 0, stoff = 0;
    for (let k = ab; k < ab + l; k += 3) {
      const e = [I[k], I[k + 1], I[k + 2]], [A, B, C] = e.map(i => uv[i].map(v => v * breite)), f = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (!f) continue;
      bild += Math.abs(f) / 2; stoff += new T.Triangle(...e.map(i => P[i])).getArea(); const luft = 1.5 / Math.sqrt(Math.abs(f));
      for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 1)); y <= Math.min(breite - 1, Math.max(A[1], B[1], C[1]) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) - 1)); x <= Math.min(breite - 1, Math.max(A[0], B[0], C[0]) + 1); x++) {
        const u = ((x + .5 - A[0]) * (C[1] - A[1]) - (y + .5 - A[1]) * (C[0] - A[0])) / f, v = ((B[0] - A[0]) * (y + .5 - A[1]) - (B[1] - A[1]) * (x + .5 - A[0])) / f, o = 1 - u - v; if (Math.min(u, v, o) < -luft) continue;
        const r = falten[s](new T.Vector3().addScaledVector(P[e[0]], o).addScaledVector(P[e[1]], u).addScaledVector(P[e[2]], v)); hoehen.set(y * breite + x, r.hoehe); toene.set(y * breite + x, r.ton);
      }
    }
    const schritt = Math.sqrt(stoff / bild);
    for (const [o, z] of hoehen) {
      const h = d => hoehen.get(o + d) ?? z, q = 3 * o, n = new T.Vector3(normale[q] / 127.5 - 1, normale[q + 1] / 127.5 - 1, Math.max(.2, normale[q + 2] / 127.5 - 1)); n.divideScalar(n.z);
      n.x -= (h(1) - h(-1)) / (2 * schritt); n.y += (h(breite) - h(-breite)) / (2 * schritt); n.normalize();
      for (let j = 0; j < 3; j++) { normale[q + j] = Math.round(127.5 + 127.5 * n.getComponent(j)); farbe[q + j] = T.MathUtils.clamp(Math.round((farbe[q + j] + 14.025) * toene.get(o) ** (1 / 2.4) - 14.025), 0, 255); }
    }
    const w = [...hoehen.values()].sort((a, b) => a - b); console.log('Ärmelfalten', s, hoehen.size, 'Bildpunkte, Höhe P5/P95', ...[.05, .95].map(f => (1000 * w[Math.floor(f * w.length)]).toFixed(1)), 'mm, Bildpunkt', (1000 * schritt).toFixed(2), 'mm');
  }
}
/** Flächengewichtet, auch über getrennte UV-Inseln einer Naht. Die
 * Faltenbrüche über 40° behalten die Normale ihrer jeweiligen Seite. */
function fallnormalen(P,I) {
  const kanten = new Map(), gruppe = P.map(p=>{
    const id=p.toArray().map(x=>Math.round(x*1e5)).join('/');
    if (!kanten.has(id)) kanten.set(id,[]);
    return kanten.get(id);
  });
  const n=P.map(()=>new T.Vector3());
  for (let k=0;k<I.length;k+=3) {
    const [a,b,c]=I.subarray(k,k+3);
    const f=P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]));
    for (const i of [a,b,c]) { n[i].add(f); gruppe[i].push(f); }
  }
  return n.map((q,i)=>{
    const sum=new T.Vector3();
    for (const f of gruppe[i]) if (q.angleTo(f)<40*Math.PI/180) sum.add(f);
    return sum.lengthSq()?sum.normalize():q.normalize();
  });
}

/** D1844: Begutachtete Haltung aus lebendig.json. Die Rückbindung
 * geschieht nach dem Umhängen der Ärmel auf ihre B-Spline-Knochen. */
async function tresenzug(d, datei) {
  const { ladeStand } = await import('../mess/standmasse.ts');
  const { baueAufnahme } = await import('../../src/spieler/bewohneraufnahme.ts');
  const { liesClips } = await import('../../src/spieler/lebendigclips.ts');
  const { standkoerper } = await import('./koerperweg.mjs');
  const { scene, clips } = await ladeStand('dorf-wirt', true, false, datei);
  const daten = liesClips(Uint8Array.from(await readFile(HELD+'lebendig.bin')).buffer);
  const aufnahme = baueAufnahme(daten,scene,clips,'dorf-wirt',true,.94);
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clips.find(c => c.name === 'Idle_Ruhig')).play();
  mixer.update(1/30); aufnahme.schritt(1/30,true,new T.Vector3()); scene.updateMatrixWorld(true);
  const m = scene.getObjectByName('SchneiderKleid'), g = m.geometry, I = g.index.array;
  const kleid = netz(d,'SchneiderKleid'), zahl = g.attributes.position.count;
  assert.equal(kleid.getAttribute('POSITION').getCount(),zahl);
  const v = () => new T.Vector3(), lage = () => Array.from({length:zahl}, (_,i)=>m.getVertexPosition(i,v()).applyMatrix4(m.matrixWorld));
  const P = lage(), matrix = matrizen(m);
  const knochen = m.skeleton.bones.filter(b=>!/^aermel_|hosensaum_/.test(b.name));
  const zielpose = knochen.map(b=>[b.position.clone(),b.quaternion.clone()]);
  aufnahme.loese(); mixer.stopAllAction();
  mixer.clipAction(clips.find(c=>c.name==='Idle')).play(); mixer.setTime(0);
  scene.updateMatrixWorld(true);
  const start = knochen.map(b=>[b.position.clone(),b.quaternion.clone()]);
  // Die vollständige Haut aus der Anprobe, einschließlich Hände und Handgelenke.
  const koerper = join(stoffe,'../koerper.glb'), haut = await standkoerper(koerper);
  const dreiecke = (await io.read(koerper)).getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getArray();
  const nr = new Map(m.skeleton.bones.map((b,i)=>[b.name,i]));
  const gewichte = haut.G.map(g=>g.map(([name,w])=>[nr.get(name),w]));
  const gelenke = () => m.skeleton.bones.map((b,i)=>b.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]).elements);
  const M = new T.Matrix4();
  function bindung(feld,i) {
    M.elements.fill(0);
    for (const [k,w] of gewichte[i]) for(let j=0;j<16;j++) M.elements[j]+=feld[k][j]*w;
    return M;
  }
  const stand = gelenke(), ruhe = haut.P.map((q,i)=>q.clone().applyMatrix4(bindung(stand,i).invert()));
  const bahnen = m.userData.bahnen, flach = Array.from({length:zahl},(_,i)=>kleid.getAttribute('TEXCOORD_1').getElement(i,[]));
  for (const [name,[ab,l]] of Object.entries(bahnen)) {
    if (!/^hemd-(aermel|manschette|vorderteil|passe|ruecken)/.test(name)) continue;
    // Das Gitter der Farbkarte wurde vergrößert. Die Schnittmeter wiederherstellen.
    for (const i of new Set(I.subarray(ab,ab+l))) flach[i]=flach[i].map(u=>u/(name.includes('aermel')?.28:.38));
  }
  const schritte = 64; // hemd.WECHSEL bei 30 Hz
  const schnittDaten=JSON.stringify({bahnen,flach,schritte,haut:haut.P.length,
    stoff:Array.from(I),koerper:Array.from(dreiecke),wirt:zahl});
  const folge = new Float32Array((schritte+1)*(zahl+haut.P.length)*3);
  let ab=0;
  for(let k=0;k<=schritte;k++) {
    const t=T.MathUtils.smoothstep(k,0,schritte);
    knochen.forEach((b,i)=>{
      b.position.lerpVectors(start[i][0],zielpose[i][0],t);
      b.quaternion.slerpQuaternions(start[i][1],zielpose[i][1],t);
    });
    scene.updateMatrixWorld(true);
    const feld=gelenke();
    for(const q of k===schritte ? P : lage()) { q.toArray(folge,ab); ab+=3; }
    for(const [i,q] of ruhe.entries()) { q.clone().applyMatrix4(bindung(feld,i)).toArray(folge,ab); ab+=3; }
  }
  if(process.argv.includes('--gefallen')) {
    assert(schnittDaten===await readFile(join(ziel,'schnitt.json'),'utf8'),'Anderer Schnitt');
    assert(Buffer.from(folge.buffer).equals(await readFile(join(ziel,'wechsel.bin'))),'Andere Haltung');
  } else {
    await writeFile(join(ziel,'schnitt.json'),schnittDaten);
    await writeFile(join(ziel,'wechsel.bin'),folge);
    execFileSync(process.env.PYTHON ?? 'python3',['-B','tools/schneiderei/fall.py',ziel,'--haltung'],{stdio:'inherit'});
  }
  const aus=await readFile(join(ziel,'fall.bin')), neu = new Float32Array(aus.buffer,aus.byteOffset,aus.length/4);
  assert.equal(neu.length,3*zahl);
  const delta=new Int16Array(zahl*4), normal=new Int8Array(zahl*4);
  const kleidpunkte = new Set();
  for (const [name,[start,l]] of Object.entries(bahnen)) {
    if (/^(hemd|weste)-/.test(name)) for (const i of I.subarray(start,start+l)) kleidpunkte.add(i);
  }
  const zielP=P.map((p,i)=>kleidpunkte.has(i)?v().fromArray(neu,3*i):p);
  // Den Flächenzuwachs der Korrektur gegenüber der gebeugten Bindung
  // begrenzen. Die drei Ecken teilen sich die Reaktion nach dem jeweiligen
  // Flächengradienten. Nur die Ausgleichsform bewegt sich, der Stand bleibt.
  const matr = P.map((_,i)=>new T.Matrix3().setFromMatrix4(matrix(i).multiply(m.bindMatrix)));
  const inv = matr.map(m=>m.clone().invert());
  const a=v(),b=v(),c=v(),achse=v(),u=v(),w=v(),q=v();
  const fest = new Set(), flaechen=[], kanten=[], stiche=new Map();
  const hemd=[], weste=[], besatz=[], saum=[];
  for(const [name,[start,l]] of Object.entries(bahnen)) {
    const leinen=/^hemd-(vorderteil|ruecken|passe|aermel|manschette)/.test(name);
    const loden=/^weste-(vorderteil|ruecken|seite)/.test(name);
    if (!leinen && !loden) {
      // Der auf fast null Dicke gepresste obere Abschluss der
      // Übertrittsleiste sitzt im Knopfloch. Er bleibt an der Bindung.
      if (name.startsWith('hemd-besatz-uebertritt')) {
        for(const i of I.subarray(start,start+l)) {
          if(Math.abs(folge[3*i])<.05 && folge[3*i+1]>1.265) fest.add(i);
        }
      }
      if(name.startsWith('weste-')) besatz.push(...I.subarray(start,start+l));
      if(name.startsWith('hemd-besatz') || name==='hemd-leistenansatz') saum.push(...I.subarray(start,start+l));
      continue;
    }
    const bahn=I.subarray(start,start+l);
    (leinen?hemd:weste).push(...bahn);
    for(const i of new Set(bahn)) {
      // Gleicher gefallener Ort bedeutet gleicher Stich. Den Nahtpunkt
      // über die UV-Inseln hinweg nur einmal bewegen.
      const id=zielP[i].toArray().join('/');
      if(!stiche.has(id)) stiche.set(id,zielP[i]);
      zielP[i]=stiche.get(id);
    }
    for(let i=0;i<l;i+=3) for(let h=0;h<3;h++) {
      const j=bahn[i+h],k=bahn[i+(h+1)%3];
      const d=Math.hypot(flach[j][0]-flach[k][0],flach[j][1]-flach[k][1]);
      if(d>0) kanten.push([j,k,d]);
    }
  }
  for(let i=0;i<I.length;i+=3) {
    const [j,k,l]=I.subarray(i,i+3);
    if(!kleidpunkte.has(j)) continue;
    const vorher=achse.crossVectors(u.subVectors(P[k],P[j]),w.subVectors(P[l],P[j])).length();
    if(vorher<1e-7 && vorher>0) for(const n of [j,k,l]) fest.add(n);
    flaechen.push([j,k,l,vorher]);
  }
  for(const i of fest) zielP[i].copy(P[i]);
  // Die letzte Auflage auch zwischen den Abtastpunkten prüfen.
  // Reaktion am Loden entlang der äußeren Richtung des Rumpfs.
  const baum = index=>new MeshBVH(new T.BufferGeometry().setFromPoints(zielP).setIndex(index.slice()));
  const innen=baum(hemd), aussen=baum(weste);
  // Die Ärmelauflage und Leiste haben sich gegenüber der Bindung
  // bewegt. Der Saum folgt der tatsächlichen Bahn, ohne den während
  // des Falls verschobenen Auflagerpunkt nochmals abzuziehen.
  const grundHemd = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(hemd.slice()));
  const saumstich = new Map();
  for(const i of new Set(saum)) {
    if(fest.has(i)) continue;
    const t=grundHemd.closestPointToPoint(P[i]);
    const e=[0,1,2].map(j=>grundHemd.geometry.index.getX(3*t.faceIndex+j));
    const gewichte=new T.Triangle(...e.map(j=>P[j])).getBarycoord(t.point,v());
    if(gewichte) saumstich.set(i,[e,gewichte.toArray()]);
  }
  const anfang=zielP.map(p=>p.clone());
  const ort=scene.getObjectByName('spine_03').getWorldPosition(v());
  const achseRumpf=new T.Line3(scene.getObjectByName('pelvis').getWorldPosition(v()),ort);
  const lot=zielP.map(p=>p.clone().sub(achseRumpf.closestPointToPoint(p,true,v())).normalize());
  // Die Knochen stehen nach dem Wechsel wieder in der gelösten Haltung.
  const traeger=new Map();
  for(const i of new Set(besatz)) {
    const treffer=aussen.closestPointToPoint(zielP[i]), index=aussen.geometry.index;
    const e=[0,1,2].map(j=>index.getX(3*treffer.faceIndex+j));
    traeger.set(i,e.reduce((a,b)=>zielP[a].distanceToSquared(zielP[i])<zielP[b].distanceToSquared(zielP[i])?a:b));
  }
  function trennen() {
    for(const t of [innen,aussen]) {
      const g=t.geometry;
      for(let i=0;i<zielP.length;i++) g.attributes.position.setXYZ(i,...zielP[i].toArray());
      t.refit();
    }
    const druck=new Map();
    innen.bvhcast(aussen,new T.Matrix4(),{intersectsTriangles(h,w,ih,iw) {
      if(!h.intersectsTriangle(w)) return false;
      for(let k=0;k<3;k++) {
        const i=aussen.geometry.index.getX(3*iw+k);
        h.closestPointToPoint(zielP[i],q);
        const tiefe=q.sub(zielP[i]).dot(lot[i])+.0025;
        druck.set(i,Math.max(druck.get(i)??0,Math.min(.0025,tiefe)));
      }
      return false;
    }});
    for(const [i,d] of druck) zielP[i].addScaledVector(lot[i],d);
    return druck.size;
  }
  const buchen = i=>{
    if(fest.has(i)) zielP[i].copy(P[i]);
    q.subVectors(zielP[i],P[i]).applyMatrix3(inv[i]);
    assert(q.length()<.45,'Stoff löst sich bei Ecke '+i+' um '+q.length()+' m');
    const raster = Math.max(1,Math.ceil(q.length()/ .0032));
    q.multiplyScalar(1e7/raster).round().toArray(delta,4*i);
    delta[4*i+3]=raster;
    zielP[i].copy(q.multiplyScalar(raster/1e7).applyMatrix3(matr[i])).add(P[i]);
  };
  for(let r=0;r<1200;r++) {
    if(r<180 && r%5===0) trennen();
    if(r===180) for(const [i,j] of traeger) zielP[i].add(q.subVectors(zielP[j],anfang[j]));
    if(r===180) for(const [i,[e,anteile]] of saumstich) {
      zielP[i].copy(P[i]);
      e.forEach((j,k)=>zielP[i].addScaledVector(q.subVectors(zielP[j],P[j]),anteile[k]));
    }
    if(r===850) {
      // Für die letzte Rundung haben die beiden Seiten eines Stichs
      // im Allgemeinen verschiedene inverse Knochenmatrizen.
      for(const i of kleidpunkte) { zielP[i]=zielP[i].clone(); buchen(i); }
    }
    let zahl=0;
    for(const [j,k,d] of kanten) {
      const ab=u.subVectors(zielP[k],zielP[j]), laenge=ab.length();
      if(laenge<=1.087*d) continue;
      ab.multiplyScalar(.5*(1-1.075*d/laenge));
      zielP[j].add(ab); zielP[k].sub(ab);
      if(r>=850) { buchen(j); buchen(k); }
      zahl++;
    }
    for(const [j,k,l,alt] of flaechen) {
      if(!alt) continue;
      const A=zielP[j], B=zielP[k], C=zielP[l];
      const neu=achse.crossVectors(u.subVectors(B,A),w.subVectors(C,A)).length();
      if(neu<=1.066*alt) continue;
      achse.divideScalar(neu);
      a.subVectors(B,C).cross(achse); b.subVectors(C,A).cross(achse); c.subVectors(A,B).cross(achse);
      if(fest.has(j)) a.setScalar(0);
      if(fest.has(k)) b.setScalar(0);
      if(fest.has(l)) c.setScalar(0);
      const lambda=(alt*1.04-neu)/(a.lengthSq()+b.lengthSq()+c.lengthSq());
      if(!Number.isFinite(lambda)) continue;
      A.addScaledVector(a,lambda); B.addScaledVector(b,lambda); C.addScaledVector(c,lambda);
      if(r>=850) { buchen(j); buchen(k); buchen(l); }
      zahl++;
    }
    if((!zahl && r>=850) || r%100===0 || r===1199) console.log('Flächenbegrenzung',r,zahl);
    if(!zahl && r>=850) break;
  }
  const N=fallnormalen(zielP,I);
  for (const i of kleidpunkte) {
    N[i].applyMatrix3(inv[i]).normalize().multiplyScalar(127).round().toArray(normal,4*i);
    normal[4*i+3]=1;
  }
  kleid.setAttribute('_FALLN',d.createAccessor().setType('VEC4').setArray(normal).setBuffer(kleid.getAttribute('POSITION').getBuffer()));
  kleid.setAttribute('_TRESEN',d.createAccessor().setType('VEC4').setArray(delta).setBuffer(kleid.getAttribute('POSITION').getBuffer()));
}

await bereit;
await mkdir(ziel, { recursive: true });
// 1. Nähen in der Lage am Förster. Unter der Weste bleibt das Hemd vollständig.
// Nur die Ausgleichsform neu backen, wenn die unveränderte gepackte
// Grundfigur aus demselben Schnitt vorliegt.
async function mitTresenform(quelle) {
  const d = await io.read(quelle);
  await tresenzug(d, quelle);
  await vorbereiten(d);
  return io.writeBinary(d);
}
if (process.argv.includes('--grund')) {
  const a = await mitTresenform(process.argv[process.argv.indexOf('--grund')+1]);
  await writeFile(join(ziel,'m-wirt-schneider.glb'),a);
  console.log('Mit Tresenform', a.length, 'Byte');
  process.exit(0);
}
const rohdatei = join(ziel, 'roh.glb');
if (process.argv.includes('--neu') || !existsSync(rohdatei) || statSync(rohdatei).mtimeMs < statSync(join(stoffe, 'tragbar.glb')).mtimeMs) {
  const teile = schnitt(await io.read(join(stoffe, 'tragbar.glb')));
  await writeFile(rohdatei, (await einkleiden(teile, await karten(stoffe), undefined, { reserve: Infinity, roh: true, eigen: true })).fein);
}
const fertig = await io.readBinary(await ausputz(await readFile(rohdatei), { rueckbindung, skelett, kragenLiegt: true, eigen: true }));
const vorlage = netz(fertig, 'SchneiderKleid'), extras = knoten(fertig, 'SchneiderKleid').getExtras();

// 2. In die Datei des Wirts übernehmen. Knochen über den Namen zuordnen.
const nah = await io.read(HELD + 'm-wirt-fein.glb'), fern = await io.read(HELD + 'm-wirt-fern.glb');
const vorKopf = kopforte(nah); kopfform(nah);
console.log('Kopfform fern', fernform(fern, vorKopf, kopforte(nah)));
gesichtsruhe(nah); await hautbild(nah); haargrau(nah); console.log('Hände und Hals', await hautdetail(nah), 'Bildpunkte'); console.log('Haut fern', fernhaut(fern), 'Ecken');
const gelenke = d => d.getRoot().listSkins()[0].listJoints();
const nr = new Map(gelenke(nah).map((b, i) => [b.getName(), i])), alt = gelenke(fertig).map(b => nr.get(b.getName()));
assert(alt.every(i => i !== undefined));
const skelettWirt = await skelett(nah, BAU);
const kleid = trenneStiefel(nah, netz(nah, 'Magd_Kleid_Feet')), puffer = nah.getRoot().listBuffers()[0];
dunkleStiefel();
/** D1737: Schaft fast schwarz, nur die abgestossene Kappe bleibt braun (g150-wirt-ganz-01, je Kanal in linearem Licht). */
function dunkleStiefel() {
  const p = netz(nah, 'Stiefel_Feet'), a = k => p.getAttribute(k), C = a('COLOR_0'), r = Array.from({ length: C.getCount() }, (_, i) => i);
  const rig = skelettWirt, m = rig.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, k) => [rig.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[k]]).filter(([, w]) => w)));
  const Q = r.map(i => m.getVertexPosition(i, new T.Vector3())), spitze = [-1, 1].map(s => Math.min(...Q.filter(q => q.x * s > 0).map(q => q.z)));
  const farbe = a('COLOR_0').clone();
  for (const i of r) {
    const q = Q[i], kappe = (1 - T.MathUtils.smoothstep(q.z - spitze[q.x > 0 ? 1 : 0], .05, .12)) * T.MathUtils.smoothstep(q.y, .03, .05);
    farbe.setElement(i, C.getElement(i, []).map((v, k) => k > 2 ? v : v * ([.42, .5, .54][k] + kappe * [.36, .36, .35][k])));
  }
  p.setAttribute('COLOR_0', farbe);
}
const kopie = a => nah.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(puffer);
kleid.setIndices(kopie(vorlage.getIndices()));
for (const s of vorlage.listSemantics()) kleid.setAttribute(s, kopie(vorlage.getAttribute(s)));
const J = kleid.getAttribute('JOINTS_0'), P = kleid.getAttribute('POSITION');
for (let i = 0; i < J.getCount(); i++) J.setElement(i, J.getElement(i, []).map(b => alt[b]));
// Vom Stand am Förster in den Stand des Wirts, danach zurück in die Ruhelage der neuen Figur.
const rigF = await skelett(fertig), rigW = await skelett(nah, BAU), W = kleid.getAttribute('WEIGHTS_0'), N = kleid.getAttribute('NORMAL');
const reihe = Array.from({ length: P.getCount() }, (_, i) => i), ecken = reihe.map(i => vektor(P, i));
const G = reihe.map(i => J.getElement(i, []).map((b, k) => [rigW.gelenke[b].getName(), W.getElement(i, [])[k]]).filter(([, w]) => w));
const teilVon = new Map();
for (const [name, [ab, l]] of Object.entries(extras.bahnen)) for (const i of kleid.getIndices().getArray().subarray(ab, ab + l)) teilVon.set(i, name);
const amFoerster = rigF.ziehe(ecken, G), alterStand = matrizen(amFoerster), weg = await koerperweg(LAGER + 'foerster-koerper', LAGER + 'wirt-kleid');
const lagen = new Map(), standN = [];
let groesster = 0, rahmen, ansatz;
const stand = reihe.map(i => {
  const p = amFoerster.getVertexPosition(i, new T.Vector3()), n = vektor(N, i).transformDirection(alterStand(i)), rumpf = /^(weste|hose)-/.test(teilVon.get(i) ?? '');
  // Ecken an Nähten und Bildkanten liegen mehrfach da und wandern gemeinsam.
  const id = rumpf + p.toArray().map(x => Math.round(x * 1e5)).join('/');
  if (!lagen.has(id)) {
    const d = weg(p, rumpf), h = .001, spalten = ['x', 'y', 'z'].map(k => {
      const q = p.clone(), r = p.clone(); q[k] += h; r[k] -= h;
      const a = weg(q, rumpf).sub(weg(r, rumpf)).divideScalar(2 * h); a[k] += 1; return a;
    });
    lagen.set(id, { d, m: new T.Matrix3().getNormalMatrix(new T.Matrix4().makeBasis(...spalten)) });
  }
  const { d, m } = lagen.get(id);
  groesster = Math.max(groesster, d.length());
  standN.push(n.applyMatrix3(m).normalize());
  return p.add(d);
});
// Formen für die Armhaltungen gelten in Metern am Förster.
{ const K = kleid.getAttribute('_KREUZ'); for (const i of reihe) { const [x, y, z, w] = K.getElement(i, []); K.setElement(i, [x, y, z].map(a => Math.round(a * MAL)).concat(w)); } }
for (const [i, name] of teilVon) if (/^weste-.*knoepfe/.test(name)) stand[i].z -= .0012; // Knöpfe frei über der Kante
{
  const I = kleid.getIndices().getArray(), felder = Object.fromEntries(Object.entries(extras.bahnen).map(([n, [ab, l]]) => [n, Array.from(I.subarray(ab, ab + l))]));
  const k = netz(nah, 'Kopf'), a = n => k.getAttribute(n), r = Array.from({ length: a('POSITION').getCount() }, (_, i) => i);
  const m = rigW.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, j) => [rigW.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[j]]).filter(([, w]) => w)));
  // Der Kragen ist in den Maßen vor der Umstellung auf 1,70 m beschrieben (D1739): dort rechnen, danach zurück.
  const Q = r.map(i => m.getVertexPosition(i, new T.Vector3()).divideScalar(MAL)); // Rahmen aus der neuen Ohrbreite. Der hintere Umbruch bleibt auf Höhe der
  // Halswurzel (Ganzbild: y 225, also knapp 40 mm über dem Kinn bei y 249).
  const kopf = kopfrahmen(Q), versatz = .024;
  rahmen = { ...kopf, hin: p => { p.y -= versatz; return kopf.hin(p); },
    her: p => { kopf.her(p); p.y += versatz; return p; } };
  console.log('Kragen: Kopf', rahmen.mal.toFixed(3), 'mal so breit wie im Vorbild, Kinn', rahmen.kinn.toFixed(3));
  const haut = new MeshBVH(new T.BufferGeometry().setFromPoints(Q.map(q => rahmen.hin(q))).setIndex(Array.from(k.getIndices().getArray())));
  for (const p of stand) rahmen.hin(p.divideScalar(MAL));
  ansatz = aermelansatz({ P: stand, N: standN, bahnen: felder });
  const { umkehren, leiste, knopf: kragenknopf, zweiter: knopf, naht } = halskragen({ P: stand, N: standN, bahnen: felder, faden: kleid.getAttribute('TEXCOORD_1'), farbe: kleid.getAttribute('COLOR_0'), haut, eigen: true });
  // Unter dem früheren Kragen ist die Verdeckung schwarz gebacken, das neue Leistenende hat gar kein eigenes Bild.
  // Das Vorderteil nimmt ein ruhiges Stück von anderer Stelle des Hemds, als eine zusammenhängende Fläche im Maßstab des Tuchs (D1767).
  {
    const { data, info } = await sharp(join(stoffe, 'ao.png')).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }), U = kleid.getAttribute('TEXCOORD_0');
    const hell = (x, y) => data[info.channels * (Math.min(info.height - 1, Math.floor(y * info.height)) * info.width + Math.min(info.width - 1, Math.floor(x * info.width)))];
    const linien = naht.slice(1).map((p, k) => new T.Line3(naht[k], p)), dort = new T.Vector3(), I = kleid.getIndices().getArray(), mitten = (f, k) => [0, 1, 2].reduce((q, m) => q.add(stand[f[k + m]]), new T.Vector3()).divideScalar(3);
    // Abbildung Ort -> Bild je Dreieck.
    // Das Leistenende nimmt den Kartenwert der Leiste direkt darunter. Mit einem Stück Rücken stand es als helles Rechteck heraus. Gewebe und Faden kommen aus dem Fadenlauf.
    const unten = Math.min(...felder['hemd-leistenansatz'].map(i => stand[i].y)), nachbar = [...new Set(felder['hemd-besatz-uebertritt-und-manschettenkanten'])].filter(i => stand[i].z < 0 && Math.abs(stand[i].x) < .05 && stand[i].y < unten && stand[i].y > unten - .06).sort((a, b) => hell(...U.getElement(a, [])) - hell(...U.getElement(b, []))); assert(nachbar.length > 5, 'Leiste unter dem Ansatz');
    const leistenort = U.getElement(nachbar[nachbar.length >> 1], []);
    // Die Vorderteile nehmen die hellste Umgebung von 80 × 80 mm aus Rücken und Vorderteil.
    const R = Object.keys(felder).filter(n => /^hemd-(ruecken|vorderteil)/.test(n)).flatMap(n => felder[n]); let flicken = null;
    for (let k = 0; k < R.length; k += 3) {
      const m = mitten(R, k), [a, b, c] = [0, 1, 2].map(q => stand[R[k + q]]), [ua, ub, uc] = [0, 1, 2].map(q => U.getElement(R[k + q], []));
      const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, det = bx * cy - cx * by; if (Math.abs(det) < 2e-5) continue;
      const J = [0, 1].map(q => { const p = ub[q] - ua[q], r = uc[q] - ua[q]; return [(p * cy - r * by) / det, (r * bx - p * cx) / det]; }), um = [0, 1].map(q => (ua[q] + ub[q] + uc[q]) / 3), bild = (x, y) => J.map((z, q) => um[q] + z[0] * x + z[1] * y);
      let tief = 255; for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) tief = Math.min(tief, hell(...bild(x / 100, y / 100)));
      if (!flicken || tief > flicken.tief) flicken = { tief, bild, m };
    }
    assert(flicken.tief > 90, `Kein ruhiges Stück im Hemd: ${flicken.tief}`);
    const ansatz = felder['hemd-leistenansatz'], mitte = [...new Set(ansatz)].reduce((q, i, _, l) => q.addScaledVector(stand[i], 1 / l.length), new T.Vector3());
    const neu = new Map(), quelle = [], ecke = (i, p) => { const s = i + ':' + p.x; if (!neu.has(s)) { neu.set(s, stand.length + quelle.length); quelle.push([i, p === mitte ? leistenort : flicken.bild(Math.max(-.045, Math.min(.045, stand[i].x - p.x)), Math.max(-.045, Math.min(.045, stand[i].y - p.y)))]); } return neu.get(s); };
    const setze = (n, dunkel) => { const f = felder[n], [ab] = extras.bahnen[n]; let zahl = 0;
      for (let k = 0; k < f.length; k += 3) {
        const e = [f[k], f[k + 1], f[k + 2]]; let p = mitte;
        if (dunkel) {
          const m = mitten(f, k); if (m.z > 0) continue;
          let nah = Infinity, fuss = null; for (const l of linien) { const d = l.closestPointToPoint(m, true, dort).distanceTo(m); if (d < nah) { nah = d; fuss = l.start; } } if (nah > .045) continue;
          const u = e.map(i => U.getElement(i, [])); let tief = 255; for (let a = 0; a <= 6; a++) for (let b = 0; a + b <= 6; b++) tief = Math.min(tief, hell(...[0, 1].map(q => (u[0][q] * a + u[1][q] * b + u[2][q] * (6 - a - b)) / 6)));
          if (tief >= 90) continue; p = fuss;
        }
        e.forEach((i, m) => { const z = ecke(i, p); f[k + m] = z; I[ab + k + m] = z; }); zahl++;
      }
      return zahl; };
    const zahl = [setze('hemd-leistenansatz', false), ...Object.keys(felder).filter(n => /^hemd-vorderteil/.test(n)).map(n => setze(n, true))];
    for (const s of kleid.listSemantics()) { const f = kleid.getAttribute(s), d = f.getArray(), plus = new d.constructor((stand.length + quelle.length) * f.getElementSize()); plus.set(d); f.setArray(plus); quelle.forEach(([i], k) => f.setElement(stand.length + k, f.getElement(i, []))); }
    const UV = kleid.getAttribute('TEXCOORD_0'), vor = stand.length; quelle.forEach(([i, uv], k) => { UV.setElement(vor + k, uv); teilVon.set(vor+k,teilVon.get(i)); reihe.push(stand.length); stand.push(stand[i].clone()); standN.push(standN[i].clone()); G.push(G[i]); });
    leiste.splice(0, leiste.length, ...new Set(ansatz)); const mx = mitte.x;
    console.log(`Kartenflicken am Kragen: Dreiecke ${zahl}, Ecken ${quelle.length}, Verdeckung ab ${flicken.tief}, Leiste ${hell(...leistenort)}`);
    // Der offene Kragenknopf liegt unter dem Blatt: 9 mm zum Hals hin, sonst sah sein Rand hervor.
    { const m = kragenknopf.reduce((q, i) => q.add(stand[i]), new T.Vector3()).divideScalar(kragenknopf.length), hin = new T.Vector3(mx - m.x, 0, -m.z).setLength(.009); for (const i of kragenknopf) stand[i].add(hin); }
  }
  for (const p of stand) rahmen.her(p).multiplyScalar(MAL);
  // Die Spitzen bleiben am Schultermaß des Ganzbilds (x 355 und 510).
  const blatt = new Set(['hemd-kragen', 'hemd-kragen-kante', 'hemd-kragen-futter'].flatMap(n => felder[n]));
  for (const i of blatt) {
    const p = stand[i], quer = p.x + .0145;
    p.x += .014 * Math.sign(quer) * T.MathUtils.smoothstep(Math.abs(quer), .065, .107) * (1 - T.MathUtils.smoothstep(p.z, -.086, -.035));
  }
  hosenschlitz({ P: stand, N: standN, bahnen: felder }); // in Metern am Wirt, deshalb erst nach der Rückrechnung
  // Knopf und Leiste trugen die Gewichte des hohen Försterkragens und verschwanden in Bewegung hinter dem Hemd. Sie folgen jetzt dem Stoff unter sich.
  const hemd = [...new Set(Object.keys(felder).filter(n => /^hemd-vorderteil/.test(n)).flatMap(n => felder[n]))].filter(i => stand[i].z < 0 && stand[i].y > 1.38 * MAL);
  const darunter = p => hemd.reduce((a, i) => p.distanceToSquared(stand[i]) < p.distanceToSquared(stand[a]) ? i : a), mitte = knopf.reduce((q, i) => q.add(stand[i]), new T.Vector3()).divideScalar(knopf.length);
  const folge = kleid.listSemantics().filter(s => /^_|^(JOINTS|WEIGHTS)_0$/.test(s)).map(s => kleid.getAttribute(s));
  for (const i of leiste) { const k = darunter(stand[i]); G[i] = G[k]; for (const f of folge) f.setElement(i, f.getElement(k, [])); }
  // Der Knopf mischt die vier Leistenecken um sich, sonst sinkt er ein, sobald sich die Leiste neigt.
  const rund = [...leiste].sort((a, b) => stand[a].distanceTo(mitte) - stand[b].distanceTo(mitte)).slice(0, 4), summe = new Map();
  for (const k of rund) for (const [n, w] of G[k]) summe.set(n, (summe.get(n) ?? 0) + w / stand[k].distanceTo(mitte));
  const vier = [...summe].sort((a, b) => b[1] - a[1]).slice(0, 4), ganz = vier.reduce((a, [, w]) => a + w, 0), misch = vier.map(([n, w]) => [n, w / ganz]);
  for (const i of knopf) { for (const f of folge) f.setElement(i, f.getElement(rund[0], [])); G[i] = misch; J.setElement(i, [0, 1, 2, 3].map(k => misch[k] ? nr.get(misch[k][0]) : 0)); W.setElement(i, [0, 1, 2, 3].map(k => misch[k]?.[1] ?? 0)); }
  // Der offene Kragenknopf hängt am Blatt über sich.
  { const m = kragenknopf.reduce((q, i) => q.add(stand[i]), new T.Vector3()).divideScalar(kragenknopf.length), k = [...new Set(felder['hemd-kragen'])].reduce((a, i) => m.distanceToSquared(stand[i]) < m.distanceToSquared(stand[a]) ? i : a); for (const i of kragenknopf) { G[i] = G[k]; for (const f of folge) f.setElement(i, f.getElement(k, [])); } }
  for (const name of umkehren) { const [ab, l] = extras.bahnen[name]; for (let k = ab; k < ab + l; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; }
}
console.log('Weg Förster zu Wirt höchstens', (1000 * groesster).toFixed(1), 'mm');
const besatz = await setzeTaschen();
/** Neue Ecken an alle Attribute hängen, Bindung und Kreuzform aus dem Stoff darunter (D1739). */
async function setzeTaschen() {
  const I = kleid.getIndices().getArray(), feld = n => { const [ab, l] = extras.bahnen[n]; return Array.from(I.subarray(ab, ab + l)); };
  const lagen = {}, mittel = {}, bilder = {}, bahnen = {}, C = kleid.getAttribute('COLOR_0');
  for (const s of ['m', 'p']) {
    const teil = 'weste-' + s; bahnen['weste-vorderteil-' + s] = feld('weste-vorderteil-' + s);
    lagen[teil] = bildlage(teil, stand, new Set(bahnen['weste-vorderteil-' + s])); mittel[teil] = hellwert(await westenmittel(teil)); bilder[teil] = await westenbild(teil, 1.3);
  }
  const K = kleid.getAttribute('_KREUZ'), hell = (x, y) => { const teil = x > 432 ? 'weste-p' : 'weste-m'; return abnutzung(hellwert(bilder[teil](x, y)) / mittel[teil]) ** HAERTE; };
  const auf = traeger({ P: stand, G, kreuz: i => K.getElement(i, []), bahnen, ort: (teil, x, y) => lagen[teil].lage(x, y) });
  // Kante der Weste: vorn die Abnutzung der Vorlage, am Bruch hell abgewetzt. Hinten gibt es keine Vorlage.
  for (const i of new Set(feld('weste-umschlag'))) { const p = stand[i], vorn = 1 - T.MathUtils.smoothstep(p.z, -.06, .02); C.setElement(i, [.15, T.MathUtils.lerp(1, 0.88 * hell(...lagen[p.x > -.004 ? 'weste-m' : 'weste-p'].ort(p)), vorn) / 4, .01]); }
  const knoepfe = setzeKnoepfe({ P: stand, N: standN, feld: feld('weste-besatz-sieben-hornknoepfe'), vorderteil: bahnen['weste-vorderteil-m'] }, auf);
  const semantik = kleid.listSemantics(), muster = new Map([...knoepfe.neu].map(([i, e]) => [i, semantik.map(s => kleid.getAttribute(s).getElement(/^_|^(JOINTS|WEIGHTS)_0$/.test(s) ? e.von : e.wie, []))]));
  const binde = (i, e) => {
    const j = [0, 0, 0, 0], w = [0, 0, 0, 0]; e.g.forEach(([n, x], m) => { j[m] = nr.get(n); w[m] = x; }); J.setElement(i, j); W.setElement(i, w);
    const schritt = Math.max(1, Math.ceil(Math.max(...e.delta.map(Math.abs)) / 32767)); K.setElement(i, [...e.delta.map(a => Math.round(a / schritt)), schritt]);
  };
  const mehr = [...knoepfe.neu.keys()].filter(i => i >= stand.length);
  if (mehr.length) for (const s of semantik) { const f = kleid.getAttribute(s), d = f.getArray(), plus = new d.constructor((stand.length + mehr.length) * f.getElementSize()); plus.set(d); f.setArray(plus); }
  reihe.push(...mehr);
  for (const [i, e] of knoepfe.neu) { semantik.forEach((s, k) => kleid.getAttribute(s).setElement(i, muster.get(i)[k])); binde(i, e); stand[i] = e.p; standN[i] = e.n; G[i] = e.g; }
  const [tasche, loch] = [taschen(auf, hell), knopfloecher(auf, hell)], punkte = [...tasche.punkte, ...loch.punkte];
  const alt = stand.length;
  for (const s of kleid.listSemantics()) { const f = kleid.getAttribute(s), d = f.getArray(), plus = new d.constructor((alt + punkte.length) * f.getElementSize()); plus.set(d); f.setArray(plus); punkte.forEach((e, k) => f.setElement(alt + k, f.getElement(e.von, []))); }
  punkte.forEach((e, k) => {
    const i = alt + k; binde(i, e);
    kleid.getAttribute('TEXCOORD_1').setElement(i, e.faden); C.setElement(i, [.13, e.hell / 4, .01]);
    stand.push(e.p); standN.push(e.n); G.push(e.g); reihe.push(i);
  });
  return { taschen: tasche.I.map(i => i + alt), knopfloecher: loch.I.map(i => i + alt + tasche.punkte.length), knoepfe: knoepfe.I };
}
// Der Schlitzbesatz am Unterarm hing teils an Becken und Wirbelsäule, weil die Hand neben der Hüfte liegt. Er folgt dem Ärmel unter ihm (D1767).
{
  // Mit den Gewichten wandern die Korrekturformen, die zu ihnen gehören.
  const mit = kleid.listSemantics().filter(n => /^(JOINTS_0|WEIGHTS_0|_ARMZUG_\d+|_KREUZ)$/.test(n)).map(n => kleid.getAttribute(n));
  const aermel = [...teilVon].filter(([, n]) => /^hemd-(aermel|manschette)/.test(n)).map(([i]) => i); let zahl = 0;
  for (const [i, n] of teilVon) if (n === 'hemd-besatz-uebertritt-und-manschettenkanten' && Math.abs(stand[i].x) > .15) {
    const k = aermel.reduce((a, q) => stand[q].distanceToSquared(stand[i]) < stand[a].distanceToSquared(stand[i]) ? q : a);
    G[i] = G[k]; for (const f of mit) f.setElement(i, f.getElement(k, [])); zahl++;
  }
  console.log('Schlitzbesatz an den Ärmel gebunden', zahl);
}
// D1844: Außen fehlten am Unterarm und an den Hosenbeinen bis 28 mm zum Umriss der Vorlage. Der Ärmel staut sich dort über der Manschette, die Hose fällt weit. Nur die Außenhälfte rückt nach außen,
// jede Lage mit demselben Weg, damit Taschen, Flicken und Nähte auf dem Stoff bleiben.
{
  const wert = (tab, z) => { if (z <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (z < tab[i][0]) return T.MathUtils.lerp(tab[i - 1][1], tab[i][1], T.MathUtils.smoothstep(z, tab[i - 1][0], tab[i][0])); return tab.at(-1)[1]; }, mitte = new Map();
  const gruppe = (i, n) => /^hose-/.test(n) ? 'hose' : /^hemd-(aermel|manschette)/.test(n) || /^hemd-besatz/.test(n) && Math.abs(stand[i].x) > .15 ? 'arm' : null, feld = [...teilVon].map(([i, n]) => [i, gruppe(i, n)]).filter(([, g]) => g);
  for (const [i, g] of feld) { const p = stand[i], k = g + Math.sign(p.x) + Math.round(p.y * 50), r = mitte.get(k) ?? [9, -9]; r[0] = Math.min(r[0], Math.abs(p.x)); r[1] = Math.max(r[1], Math.abs(p.x)); mitte.set(k, r); }
  const rand = (g, s, y) => { let a = 0, b = 0, n = 0; for (let d = -2; d <= 2; d++) { const r = mitte.get(g + s + Math.round(y * 50 + d)); if (r) { a += r[0]; b += r[1]; n++; } } return [a / n, b / n]; };
  const wege = feld.map(([i, g]) => { const p = stand[i], zu = wert(WEITE[g], SOHLE - p.y / BILDPUNKT) / 1000; if (!zu) return null; const s = Math.sign(p.x), [a, b] = rand(g, s, p.y); return [i, s * zu * T.MathUtils.smoothstep((Math.abs(p.x) - a) / (b - a), .2, .95)]; });
  for (const w of wege) if (w) stand[w[0]].x += w[1];
}
// D1844: Längen und Lagen der Kleidung nach g150-wirt-ganz-01: Ärmel bis zur Handwurzel, Hosensaum auf dem Rist, Weste mit ihrer Kante.
{
  const I = kleid.getIndices().getArray(), glied = f => { const [ab, l] = extras.bahnen[f]; return Array.from(I.subarray(ab, ab + l)); }, alle = r => Object.keys(extras.bahnen).filter(n => r.test(n)).flatMap(glied), ss = T.MathUtils.smoothstep;
  const netzVon = ids => new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(ids)), vor = stand.map(p => p.clone()), bildzeile = y => VORN - y / BILDPUNKT, strahl = new T.Ray();
  const dreiecke = [...alle(/^(hemd-(aermel|manschette|besatz)|hose-|weste-)/), ...Object.values(besatz).flat()], ort = p => p.toArray().map(x => Math.round(x * 2e4)).join('/');
  /** Flächenrichtung je Ort. Nur ihre Drehung geht in die gespeicherte Richtung ein, damit das Relief der Simulation bleibt. */
  const richtungen = (P, namen) => { const r = new Map(), n = new T.Vector3(), u = new T.Vector3(); for (let k = 0; k < dreiecke.length; k += 3) { const [a, b, c] = [0, 1, 2].map(m => dreiecke[k + m]); n.copy(P[b]).sub(P[a]).cross(u.copy(P[c]).sub(P[a])); for (const i of [a, b, c]) { const o = namen[i]; if (!r.has(o)) r.set(o, new T.Vector3()); r.get(o).add(n); } } return r; };
  const namen = stand.map((p, i) => ort(p) + '/' + (/^[a-z]+/.exec(teilVon.get(i) ?? 'weste')[0])), vorher = richtungen(vor, namen);
  const hautteil = (name) => { const p = netz(nah, name), a = k => p.getAttribute(k), r = Array.from({ length: a('POSITION').getCount() }, (_, i) => i), m = rigW.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, k) => [rigW.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[k]]).filter(([, w]) => w))); return { m, bvh: new MeshBVH(new T.BufferGeometry().setFromPoints(r.map(i => m.getVertexPosition(i, new T.Vector3()))).setIndex(Array.from(p.getIndices().getArray()))) }; };
  /** Weitester Treffer vom Punkt `a` in Richtung `d`. */
  const weit = (bvh, a, d, bis = 9) => { strahl.origin.copy(a); strahl.direction.copy(d); let w = 0; for (const t of bvh.raycast(strahl, T.DoubleSide)) if (t.distance < bis) w = Math.max(w, t.distance); return w; };

  // Ärmel: ab der Mitte des Unterarms länger, die Manschette wandert als Ganzes. Sie weitet sich über der Handwurzel.
  const koerper = hautteil('Kopf'), knochen = n => koerper.m.skeleton.getBoneByName(n).getWorldPosition(new T.Vector3());
  for (const s of [-1, 1]) {
    const seite = s > 0 ? 'r' : 'l', e = knochen('lowerarm_' + seite), h = knochen('hand_' + seite); assert(Math.sign(h.x) === s);
    const achse = h.clone().sub(e), lang = achse.length(); achse.divideScalar(lang);
    const arm = [...teilVon].filter(([i, n]) => /^hemd-(aermel|manschette|besatz)/.test(n) && Math.abs(stand[i].x) > .15 && Math.sign(stand[i].x) === s), t = i => stand[i].clone().sub(e).dot(achse), bund = arm.filter(([, n]) => n.includes('hemd-manschette')).map(([i]) => t(i)), ab = Math.min(...bund);
    // Sie weitet sich je Richtung über ihre ganze Länge gleich, sonst stünde sie am Daumenballen trompetenförmig ab.
    const quer = new T.Vector3(0, 0, 1).cross(achse).normalize(), hoch = achse.clone().cross(quer), F = 24, mehr = new Array(F).fill(0), lage = p => { const q = p.clone().sub(e).dot(achse), fuss = e.clone().addScaledVector(achse, q), d = p.clone().sub(fuss), r = d.length(); return { q, fuss, d: d.divideScalar(r), r, w: (Math.atan2(d.dot(hoch), d.dot(quer)) / (2 * Math.PI) + 1) % 1 * F }; };
    let ende = 0; const teile = [];
    for (const [i] of arm) {
      const k = ss(t(i), lang * .1, ab); if (!k) continue; const l = lage(stand[i].addScaledVector(achse, AERMELLAENGE * k)); ende = Math.max(ende, l.q); teile.push([i, k]);
      if (k < 1) continue; const w = weit(koerper.bvh, l.fuss, l.d); if (w > 0 && w < .07) { const f = Math.floor(l.w) % F; mehr[f] = Math.max(mehr[f], Math.min(.014, w + .004 - l.r)); }
    }
    const rund = mehr.map((_, k) => [-2, -1, 0, 1, 2].reduce((a, d) => a + mehr[(k + d + F) % F] * [.1, .2, .4, .2, .1][d + 2], 0)), geweitet = Math.max(...rund);
    for (const [i, k] of teile) { const l = lage(stand[i]), a = Math.floor(l.w); stand[i].addScaledVector(l.d, T.MathUtils.lerp(rund[a % F], rund[(a + 1) % F], l.w - a) * k ** 3); }
    // g150-wirt-ganz-01: Über dem Bund bleibt der rechte Ärmel rund 69 Bildpunkte weit.
    // Die Kerbe im Fall bis zum inneren Faltenrand ausstreichen (1,65 mm/px abzüglich Faltentiefe).
    if (seite === 'r') for (const [i, n] of arm) if (n === 'hemd-aermel-m') {
      const { q, r, d } = lage(stand[i]), rand = ab + AERMELLAENGE - q;
      const vorBund = ss(rand, 0, .018) * (1 - ss(rand, .062, .10));
      stand[i].addScaledVector(d, vorBund * Math.max(0, .048 - r));
    }
    // haltung-wirt.jpg (260/854): Der vorhandene Knopf saß auf der Unterseite.
    // Zur sichtbaren Bahn drehen, Bildpunkt auf die Manschette zurückprojiziert (im Stand in m).
    if (seite === 'r') {
      const knopfreihe = [...new Set(glied('hemd-besatz-knopf-manschette-m'))];
      const bund = netzVon(glied('hemd-manschette-m'));
      const treff = bund.closestPointToPoint(new T.Vector3(.286, .843, -.012));
      const mitte = new T.Box3().setFromPoints(knopfreihe.map(i => stand[i])).getCenter(new T.Vector3());
      const a = lage(mitte).d, b = lage(treff.point).d, dreh = new T.Quaternion().setFromUnitVectors(a, b);
      const ort = treff.point.clone().addScaledVector(b, .002);
      const traeger = arm.filter(([, n]) => n === 'hemd-manschette-m').map(([i]) => i)
        .reduce((a, i) => stand[i].distanceTo(ort) < stand[a].distanceTo(ort) ? i : a);
      for (const i of knopfreihe) {
        stand[i].sub(mitte).applyQuaternion(dreh).add(ort);
        G[i] = G[traeger];
        for (const n of kleid.listSemantics().filter(n => /^_|^(JOINTS|WEIGHTS)_0$/.test(n))) {
          const feld = kleid.getAttribute(n); feld.setElement(i, feld.getElement(traeger, []));
        }
      }
    }
    console.log('Ärmel', seite, 'Unterarm', (1000 * lang).toFixed(0), 'mm, Manschette endet jetzt', (1000 * (ende - lang)).toFixed(0), 'mm hinter dem Handgelenk, geweitet bis', (1000 * geweitet).toFixed(1), 'mm');
  }

  // Hose: Der Saum liegt in der Vorlage auf dem Rist auf, darüber staut sich der Stoff.
  const stiefel = hautteil('Stiefel_Feet').bvh, hosen = [...teilVon].filter(([, n]) => /^hose-/.test(n)).map(([i]) => i), huelle = alle(/^hose-(vorderteil|hinterteil)/);
  // Ganzbild, Schritt (432/707): Nach der Maßänderung fehlen 13–14 px bis zur
  // Naht. Den halben Abstand (12 mm) im Zwickel zugeben, auslaufend zum Bein.
  for (const i of hosen) {
    const p = stand[i];
    p.y -= .012 * (1 - ss(Math.abs(p.x), .022, .085)) * (1 - ss(Math.abs(p.y - .69), .045, .12));
  }
  for (const s of [-1, 1]) {
    const bein = hosen.filter(i => Math.sign(stand[i].x) === s && stand[i].y < .5), unten = bein.filter(i => stand[i].y < .2), c = new T.Box3().setFromPoints(unten.map(i => stand[i])).getCenter(new T.Vector3()), saum = [];
    const winkel = p => (Math.atan2(p.x - c.x, -(p.z - c.z)) / (2 * Math.PI) + 1) % 1, glatt = w => { let k = saum.findIndex(q => q[0] > w); const n = saum.length, [v, h] = k < 0 ? [saum[n - 1], [saum[0][0] + 1, saum[0][1]]] : k ? [saum[k - 1], saum[k]] : [[saum[n - 1][0] - 1, saum[n - 1][1]], saum[0]]; return T.MathUtils.mapLinear(w, v[0], h[0], v[1], h[1]); };
    // Der Saum ist die offene Kante der Hosenbahnen: Kanten, die nur zu einem Dreieck gehören, über gleiche Orte zusammengefasst.
    const kanten = new Map(), punkt = new Map(), eins = i => { const o = ort(stand[i]); if (!punkt.has(o)) punkt.set(o, i); return punkt.get(o); };
    for (let k = 0; k < huelle.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = eins(huelle[k + a]), v = eins(huelle[k + b]), n = Math.min(u, v) + '/' + Math.max(u, v); kanten.set(n, (kanten.get(n) ?? 0) + 1); }
    for (const i of new Set([...kanten].filter(([, z]) => z === 1).flatMap(([n]) => n.split('/').map(Number)))) if (Math.sign(stand[i].x) === s && stand[i].y < .2) saum.push([winkel(stand[i]), stand[i].y]);
    saum.sort((a, b) => a[0] - b[0]); assert(saum.length > 20, 'Hosensaum');
    for (const i of bein) {
      const p = stand[i], w = winkel(p), alt = glatt(w), vorn = .5 + .5 * Math.cos(2 * Math.PI * w), ziel = T.MathUtils.lerp(SAUM.hinten, SAUM.vorn, vorn), k = 1 - ss(p.y, alt + .03, .42); p.y += (ziel - alt) * k;
      // Zwei Stauchfalten über dem Saum, vorn und außen am stärksten, wie im Bild leicht schräg.
      const d = new T.Vector3(p.x - c.x, 0, p.z - c.z).normalize(), schraeg = .012 * Math.sin(2 * Math.PI * w) * s, z = p.y - schraeg, falte = .006 * Math.exp(-(((z - .158) / .011) ** 2)) - .003 * Math.exp(-(((z - .138) / .009) ** 2)) + .005 * Math.exp(-(((z - .232) / .014) ** 2)) * (.5 + .5 * Math.cos(2 * Math.PI * w - 1.2 * s));
      p.addScaledVector(d, falte * (.35 + .65 * vorn));
    }
    const stoff = netzVon(huelle), m = new T.Vector3(), d = new T.Vector3(); let tiefste = 0; const schub = bein.map(i => {
      const p = stand[i]; if (p.y > .34) return 0; d.set(p.x - c.x, 0, p.z - c.z).normalize(); m.set(c.x, p.y, c.z); let schuh = 0; for (const y of p.y > .17 ? [-.05, -.035, -.02, -.01, 0, .01] : [-.005, 0, .01]) for (const w of [-.12, 0, .12]) schuh = Math.max(schuh, weit(stiefel, new T.Vector3(c.x, p.y + y, c.z), d.clone().applyAxisAngle(new T.Vector3(0, 1, 0), w), .13) + .6 * Math.min(0, y + .01)); // über dem Schaftrand läuft der Abstand aus if (!schuh || schuh > .16) return 0;
      const innen = weit(stoff, m.setY(Math.max(p.y, SAUM.vorn + .004)), d) || Math.hypot(p.x - c.x, p.z - c.z), z = Math.max(0, schuh + .006 - Math.min(innen, Math.hypot(p.x - c.x, p.z - c.z))); tiefste = Math.max(tiefste, z); return z;
    });
    bein.forEach((i, k) => { if (schub[k]) { const p = stand[i]; d.set(p.x - c.x, 0, p.z - c.z).normalize(); p.addScaledVector(d, schub[k]); } });
    console.log('Hosensaum', s, 'bisher', (1000 * Math.min(...saum.map(q => q[1]))).toFixed(0), 'bis', (1000 * Math.max(...saum.map(q => q[1]))).toFixed(0), 'mm über der Sohle, vom Stiefel gelöst bis', (1000 * tiefste).toFixed(1), 'mm');
  }

  // Weste: Vorderkante, Armloch und Saum. Der Abstand zum Hemd bleibt, auch wenn die Kante über den Bauch wandert.
  const schulter = netzVon(alle(/^hemd-(vorderteil|ruecken|passe|aermel)/)), auflage = [...new Set(Object.values(besatz).flat())], westenteile = alle(/^weste-(vorderteil|umschlag)/), westenflaeche = netzVon(westenteile), innen = netzVon(alle(/^(hemd-(vorderteil|ruecken|passe|besatz)|hose-(bund|vorderteil|hinterteil|besatz-(lederguertel|messingschnalle)))/)), weste = new Set([...teilVon].filter(([, n]) => /^weste-/.test(n)).map(([i]) => i).filter(i => !auflage.includes(i))), X0 = -.004, raster = new Map();
  const wert = (tab, z) => { if (z <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (z < tab[i][0]) return T.MathUtils.mapLinear(z, tab[i - 1][0], tab[i][0], tab[i - 1][1], tab[i][1]); return tab.at(-1)[1]; };
  for (const i of weste) { const p = vor[i]; if (p.z > -.02) continue; const a = Math.abs(p.x - X0), k = Math.sign(p.x - X0) * (1000 + Math.round(p.y * 50)), r = raster.get(k) ?? [9, 0]; r[0] = Math.min(r[0], a); r[1] = Math.max(r[1], a); raster.set(k, r); }
  const rand = (s, y) => { let a = 0, b = 0, g = 0; const q = y * 50; for (let k = Math.floor(q) - 1; k <= Math.floor(q) + 2; k++) { const r = raster.get(s * (1000 + k)), w = Math.max(0, 2 - Math.abs(k - q)); if (r) { a += w * r[0]; b += w * r[1]; g += w; } } return g ? [a / g, b / g] : [0, .2]; };
  let gehoben = 0;
  for (const i of weste) {
    const p = stand[i], x = p.x - X0, s = Math.sign(x), z = bildzeile(p.y), tab = WESTE[s > 0 ? 'm' : 'p'], [a, b] = rand(s, p.y), u = T.MathUtils.clamp((Math.abs(x) - a) / Math.max(.02, b - a), 0, 1), hinten = ss(p.z, -.05, .01), seite = wert(tab.seite, z) * ss(u, .15, .9), kante = wert(tab.kante, z) * (1 - ss(u, .1, .85)) * (1 - hinten), dx = -s * (seite + kante) * BILDPUNKT; if (!dx) continue;
    const vorn = (1 - hinten) * (1 - ss(u, .55, .9)) * ss(z, 290, 320), m = new T.Vector3(X0, p.y, .02), d = new T.Vector3(), leib = q => { let a = 0, n = 0; for (const y of [-.012, 0, .012]) for (const w of [-.06, 0, .06]) { const r = weit(innen, m.setY(q.y + y), d.set(q.x - X0, 0, q.z - .02).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), w)); if (r) { a += r; n++; } } return n ? a / n : 0; };
    const r = Math.hypot(x, p.z - .02), alt = vorn && leib(p);
    // An der Schulter steigt das Hemd zum Hals hin an: dort bleibt der Abstand zur Fläche gleich. Die Richtung hängt nur am Ort, an der Kante selbst zeigt die Flächenrichtung zur Seite.
    const oben = 1 - ss(z, 300, 330), n = new T.Vector3(0, 1, 12 * p.z).normalize(), luft = () => { let a = 0, g = 0; for (const [u, v] of [[0, 0], [.008, 0], [-.008, 0], [0, .008], [0, -.008]]) { strahl.direction.copy(n).negate(); strahl.origin.copy(p).addScaledVector(n, .05).add(d.set(u, 0, v)); const t = schulter.raycastFirst(strahl, T.DoubleSide); if (t && t.distance < .1) { a += t.distance - .05; g++; } } return g ? a / g : null; }, frei = oben ? luft() : null;
    p.x += dx; if (frei !== null) { const jetzt = luft(); if (jetzt !== null && jetzt < frei) p.addScaledVector(n, (frei - jetzt) * oben); }
    if (!vorn) continue;
    const neu = leib(p), q = Math.hypot(p.x - X0, p.z - .02), hub = Math.max(0, neu && alt ? neu - alt + r - q : 0) * vorn; p.addScaledVector(d.set(p.x - X0, 0, p.z - .02).normalize(), hub); gehoben = Math.max(gehoben, hub);
  }
  // Knöpfe, Knopflöcher und Taschen wandern mit der Stelle des Stoffs, auf der sie sitzen.
  const P = westenflaeche.geometry.attributes.position, ecke = k => new T.Vector3().fromBufferAttribute(P, k), idx = westenflaeche.geometry.index, bary = new T.Vector3();
  for (const i of auflage) { const f = westenflaeche.closestPointToPoint(stand[i]).faceIndex, e = [0, 1, 2].map(k => idx.getX(3 * f + k)), [a, b, c] = e.map(ecke), q = westenflaeche.closestPointToPoint(stand[i]).point; T.Triangle.getBarycoord(q, a, b, c, bary); const von = stand[i].clone(); e.forEach((k, m) => stand[i].addScaledVector(stand[k].clone().sub(ecke(k)), bary.getComponent(m))); assert(stand[i].distanceTo(von) < .06); }
  console.log('Weste über dem Hemd gehalten bis', (1000 * gehoben).toFixed(1), 'mm');
  const nachher = richtungen(stand, namen), dreh = new T.Quaternion();
  for (const i of reihe) { if (stand[i].distanceToSquared(vor[i]) < 1e-9) continue; const a = vorher.get(namen[i]), b = nachher.get(namen[i]); if (a?.lengthSq() && b?.lengthSq()) standN[i].applyQuaternion(dreh.setFromUnitVectors(a.clone().normalize(), b.clone().normalize())).normalize(); }
}
// Auch der Umriss des Ärmels bekommt die Falten, sonst bleibt er eine glatte Röhre. Die Richtungen der Ecken bleiben, das Relief steht in der Karte.
const felder = Object.fromEntries(['m', 'p'].map(s => { const n = 'hemd-aermel-' + s, [ab, l] = extras.bahnen[n]; return [n, Array.from(kleid.getIndices().getArray().subarray(ab, ab + l))]; })), falten = await aermelfalten(stand, felder), glatt = stand.map(p => p.clone());
for (const s of ['m', 'p']) for (const i of new Set(felder['hemd-aermel-' + s])) stand[i].addScaledVector(standN[i], falten[s](glatt[i]).hoehe);
const { bindung, normale } = rueckbindung(rigW, stand, standN, G);
for (const i of reihe) { P.setElement(i, bindung[i].toArray()); N.setElement(i, normale[i].toArray()); }
const entfernt = [];
// Die Taschenleisten der Weste kommen mit Dicke und Ort aus der Vorlage (taschen.mjs).
{
  const I = kleid.getIndices().getArray(), idx = [], bereiche = {}, namen = {};
  const letzte = Object.keys(extras.bahnen).filter(n => /^weste-(?!.*flicken|besatz-)/.test(n)).at(-1);
  // D1844: Für die volle Hemdunterlage die großen Hosenbahnen innen
  // vereinfachen. Wie in einkleiden.mjs bleiben alle Nahtkanten stehen.
  const orte = stand.flatMap(p => p.toArray());
  for (const [name, [ab, l]] of Object.entries(extras.bahnen)) {
    if (/^weste-besatz-(huefttasche|leiste)/.test(name)) { for (let k = ab; k < ab + l; k++) entfernt.push(I[k]); continue; }
    if (/^weste-.*knoepfe/.test(name)) continue;
    const anfang = idx.length, bahn = I.subarray(ab, ab+l);
    const innen = /^hose-(hinterteil|vorderteil)/.test(name);
    idx.push(...(innen ? vereinfache(orte, bahn, Math.floor(l / 3 * .615), true) : bahn));
    namen[name] = [anfang, idx.length - anfang];
    if (name === letzte) for (const [n, f] of Object.entries(besatz)) { namen['weste-besatz-' + n] = [idx.length, f.length]; for (const i of f) idx.push(i); }
  }
  for (const art of ['hemd', 'weste', 'hose']) {
    const e = Object.entries(namen).filter(([k]) => k.startsWith(art + '-')).map(([, v]) => v), ab = Math.min(...e.map(v => v[0]));
    bereiche[art] = [ab, e.reduce((a, v) => a + v[1], 0)];
  }
  kleid.setIndices(kleid.getIndices().clone().setArray(Uint16Array.from(idx)));
  extras.bahnen = namen; extras.schneider = bereiche; console.log('Vollständiges Hemd', bereiche.hemd[1]/3, 'Dreiecke');
}
await verdeckteHaut();
/** Haut unter Hemd und Kragen entfernen. Gemessen im Stand entlang der Hautnormalen, 4 cm nach innen und 7 cm nach außen. */
async function verdeckteHaut() {
  const p = netz(nah, 'Kopf'), A = p.getAttribute('POSITION'), JK = p.getAttribute('JOINTS_0'), WK = p.getAttribute('WEIGHTS_0'), NK = p.getAttribute('NORMAL');
  const r = Array.from({ length: A.getCount() }, (_, i) => i);
  const m = rigW.ziehe(r.map(i => vektor(A, i)), r.map(i => JK.getElement(i, []).map((b, k) => [rigW.gelenke[b].getName(), WK.getElement(i, [])[k]]).filter(([, w]) => w))), M = matrizen(m);
  const I = kleid.getIndices().getArray(), feld = Object.entries(extras.bahnen).filter(([k]) => /^(hemd|weste)-/.test(k)).flatMap(([, [ab, l]]) => Array.from(I.subarray(ab, ab + l)));
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(feld));
  // Am Hals nur, wo das Vorderteil unmittelbar anliegt: Dort stach die Haut bis 3,4 mm durch (D1737).
  const vorn = new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(Object.entries(extras.bahnen).filter(([k]) => k.startsWith('hemd-vorderteil')).flatMap(([, [ab, l]]) => Array.from(I.subarray(ab, ab + l)))));
  const zu = r.map(i => {
    const q = m.getVertexPosition(i, new T.Vector3()), { x, y, z } = rahmen.hin(q.clone().divideScalar(MAL)); if (Math.abs(x) > .22 || y < 1.21) return false;
    // Zwei offene Knöpfe. Hals und Brust bleiben bis unter die Leiste,
    // auch wenn sie in der Standhaltung hinter dem Hemd liegen.
    if (y>1.24 && z<.04 && Math.abs(x+.0145)<.105 || y>1.46 && Math.abs(x+.0145)<.112) return false;
    // Im Nacken reicht der Kragen bis 1,588 m und liegt am Hals an. Darunter wölbte sich die Haut bis 26 mm vor Blatt und Weste (D1767).
    if (z > .02 && y < (z > .045 ? 1.5825 : 1.562)) return true;
    if (y > 1.56) return false;
    const n = vektor(NK, i).transformDirection(M(i));
    // Am Ausschnitt schaut man schräg unter die Hemdkante. Dort bleibt die Haut, solange sie nicht durchsticht (D1737).
    if (y > 1.437 && Math.abs(x + .0145) < .05 && z < -.02) return !!vorn.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.006), n), T.DoubleSide, 0, .0075);
    // Hals im offenen Kragen
    if (y > 1.475 && Math.abs(x) < (z > .03 ? .09 : .042 + .7 * (y - 1.475))) return Math.abs(x + .0145) > .032 && !!vorn.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.008), n), T.DoubleSide, 0, .02);
    return !!baum.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.04), n), T.DoubleSide, 0, .11);
  });
  // An der Naht zum Steg bleiben angeschnittene Dreiecke stehen: Die Haut weicht dort 7 mm, seitlich 13 mm nach innen, auslaufend über 18 mm.
  for (const i of r) {
    const q = m.getVertexPosition(i, new T.Vector3()), { x, y, z } = rahmen.hin(q.clone().divideScalar(MAL));
    // Der Rest unter der Oberkante des Kragens weicht im Nacken 5 mm zurück, auslaufend bis zur Kante.
    if (z > .045 && y > 1.56 && y < 1.60) A.setElement(i, vektor(A, i).addScaledVector(vektor(NK, i), -.005 * (1 - T.MathUtils.smoothstep(y, 1.585, 1.60))).toArray());
    if (y < 1.41 || y > 1.56 || Math.abs(x) > .12) continue;
    const c = vorn.closestPointToPoint(q, {}, 0, .018); if (c) A.setElement(i, vektor(A, i).addScaledVector(vektor(NK, i), -(Math.abs(x + .0145) > .04 ? .013 : .007) * (1 - T.MathUtils.smoothstep(c.distance, .006, .018))).toArray());
  }
  const alt = p.getIndices().getArray(), neu = [];
  for (let k = 0; k < alt.length; k += 3) if (!(zu[alt[k]] && zu[alt[k + 1]] && zu[alt[k + 2]])) neu.push(alt[k], alt[k + 1], alt[k + 2]);
  console.log('Verdeckte Hautdreiecke', (alt.length - neu.length) / 3);
  // Der alte Kopfatlas endet vor dem zweiten offenen Knopf. Den
  // Brustansatz aus demselben Körper wie die Auflage des Hemds ergänzen.
  const { standkoerper } = await import('./koerperweg.mjs');
  const pfad=join(stoffe,'../koerper.glb'), haut=await standkoerper(pfad);
  const dreiecke=(await io.read(pfad)).getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getArray();
  const feldHaut=[];
  for(let k=0;k<dreiecke.length;k+=3) {
    const e=dreiecke.subarray(k,k+3);
    // Beim Anprobekörper reicht das Kinn in den Höhenbereich des
    // Halsansatzes. Von ihm darf keine Kopffläche ins Spiel gelangen.
    if(e.some(i=>haut.G[i].some(([name])=>name==='Head'))) continue;
    if(e.some(i=>{
      const {x,y,z}=haut.P[i];
      return y>1.174 && y<1.365 && Math.abs(x+.014)<(y>1.30?.115:.068) && z<.018;
    })) feldHaut.push(...e);
  }
  const geo=new T.BufferGeometry().setFromPoints(haut.P).setIndex(Array.from(dreiecke));
  geo.computeVertexNormals();
  const brust=vereinfache(geo.attributes.position.array,feldHaut,380,true);
  const ids=[...new Set(brust)], ab=A.getCount(), nummer=new Map(ids.map((j,i)=>[j,i+ab]));
  const normal=ids.map(j=>new T.Vector3().fromBufferAttribute(geo.attributes.normal,j));
  const orte=ids.map((j,i)=>haut.P[j].clone().addScaledVector(normal[i],-.007));
  const gewichte=ids.map(j=>haut.G[j]), bind=rueckbindung(rigW,orte,normal,gewichte);
  const altHaut=r.map(i=>m.getVertexPosition(i,new T.Vector3()));
  const anker=r.filter(i=>Math.abs(altHaut[i].x)<.12 && altHaut[i].y>1.24 && altHaut[i].y<1.45);
  assert(anker.length);
  for(const a of new Set([p,...p.listTargets()].flatMap(t=>t.listAttributes()))) {
    const alt=a.getArray(), feld=new alt.constructor((ab+ids.length)*a.getElementSize());
    feld.set(alt); a.setArray(feld);
  }
  for(const [k,q] of orte.entries()) {
    const i=ab+k, vor=anker.reduce((a,b)=>altHaut[a].distanceToSquared(q)<altHaut[b].distanceToSquared(q)?a:b);
    for(const a of p.listAttributes()) a.setElement(i,a.getElement(vor,[]));
    A.setElement(i,bind.bindung[k].toArray());
    NK.setElement(i,bind.normale[k].toArray());
    JK.setElement(i,gewichte[k].map(([n])=>rigW.nr.get(n)).concat(0,0,0).slice(0,4));
    WK.setElement(i,gewichte[k].map(([,w])=>w).concat(0,0,0).slice(0,4));
  }
  for(const j of brust) neu.push(nummer.get(j));
  console.log('Brustansatz',brust.length/3,'Dreiecke');
  p.setIndices(p.getIndices().clone().setArray(Uint16Array.from(neu)));
  compactPrimitive(p);
}
const n = knoten(nah, 'SchneiderKleid');
n.setExtras({ ...extras, bau: BAU });
n.getMesh().setExtras({ schneider: extras.schneider, bahnen: extras.bahnen });

// 3. Werkstoff übernehmen. Der Ton entsteht im Spiel (SCHNEIDER_TOENE), die Karten bleiben gleich.
const von = vorlage.getMaterial(), mat = nah.createMaterial('Schneider').setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1);
const bild = t => nah.createTexture(t.getName()).setMimeType(t.getMimeType()).setImage(t.getImage());
// Verdeckung und Rauheit sind weich, stärker gepackt als beim Förster.
const orm = bild(von.getMetallicRoughnessTexture()).setMimeType('image/webp');
const bilder = await karten(stoffe);
const uv = reihe.map(i => kleid.getAttribute('TEXCOORD_0').getElement(i, []));
kartenGlatt({ I: kleid.getIndices().getArray(), uv, bahnen: extras.bahnen, gewicht: ansatz }, bilder, texel);
bilder.farbe = await abrieb(stand, standN, uv, kleid.getIndices().getArray(), extras.bahnen, bilder, entfernt, [...besatz.taschen, ...besatz.knoepfe]);
faltenkarten(glatt, uv, kleid.getIndices().getArray(), extras.bahnen, bilder, falten);
// D1844: Dasselbe Leinen wie bisher. Im Fadenlauf gröbere Bündel abbilden, damit
// das Korn im Tresenabstand (1,1 mm/px) auch nach der Mip-Filterung lesbar bleibt.
// Das Gitter in haltung-wirt ist etwa 4–6 px breit. Farbe weiter aus dem Ganzbild.
{
  const faden = kleid.getAttribute('TEXCOORD_1');
  const masse = JSON.parse(await readFile('tools/schneiderei/schnittmasse.json','utf8')).wirt.hemd;
  for (const [i, name] of teilVon) if (/^hemd-(aermel|manschette|vorderteil|passe|ruecken)/.test(name)) {
    // Die vorhandenen Schnittmeter quer zum Faden enger nehmen.
    // 15 % laut D1844, zum Armloch und zum Bund auslaufen lassen.
    if (name.startsWith('hemd-aermel')) {
      const [u,v] = faden.getElement(i,[]), weg=1-v;
      const eng = T.MathUtils.smoothstep(weg,0,masse.oberarm/2)*(1-T.MathUtils.smoothstep(weg,.44,.517));
      faden.setElement(i,[u*(1-.15*eng),v]);
    }
    const mass = name.includes('aermel') ? .28 : .38;
    faden.setElement(i, faden.getElement(i, []).map(v => v * mass));
  }
}
// D1844: Unter der Achsel liegt die Weste im Schatten des Arms, das Fensterlicht ohne Schattenkarte traf sie dort voll. Die Verdeckung steht in Farbe und Verdeckungskarte.
{
  const I = kleid.getIndices().getArray(), P = kleid.getAttribute('POSITION'), ss = T.MathUtils.smoothstep, dunkel = new Map(), tief = i => { const [x, y, z] = P.getElement(i, []); return ss(Math.abs(x), .155, .195) * ss(y, .98, 1.05) * ss(z, -.108, -.085); };
  for (const [n, [ab, l]] of Object.entries(extras.bahnen)) if (/^weste-(?!besatz)/.test(n)) for (let k = ab; k < ab + l; k += 3) { const w = (tief(I[k]) + tief(I[k + 1]) + tief(I[k + 2])) / 3; if (w > .02) for (const q of texel(uv, I, k, 3, bilder.breite)) dunkel.set(q, Math.max(w, dunkel.get(q) ?? 0)); }
  for (const [q, w] of dunkel) { for (let j = 0; j < 3; j++) bilder.farbe[q + j] = Math.round(bilder.farbe[q + j] * (1 - .9 * w)); bilder.orm[q] = Math.round(bilder.orm[q] * (1 - .7 * w)); bilder.orm[q + 1] = Math.round(T.MathUtils.lerp(bilder.orm[q + 1], 255, w)); }
  // Auf Innenseiten und schmalen Atlasinseln ersetzt der Shader die Karte. Auch dort
  // die Verdeckung behalten, einschließlich des umgelegten hellen Randes am Armloch.
  const C = kleid.getAttribute('COLOR_0');
  for (const [i, name] of teilVon) if (/^weste-(seite|ruecken|vorderteil|umschlag)/.test(name)) {
    const w = name.startsWith('weste-seite') ? 1 : tief(i);
    if (!w) continue;
    const c = C.getElement(i, []); c[1] *= 1 - .82 * w; C.setElement(i, c);
  }
  console.log('Weste unter der Achsel', dunkel.size, 'Bildpunkte');
}
const normalbild = bild(von.getNormalTexture()).setMimeType('image/webp').setImage(await sharp(bilder.normale, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 69, smartSubsample: true }).toBuffer());
orm.setImage(await sharp(bilder.orm, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 34, smartSubsample: true }).toBuffer());
const farbkarte = bild(von.getBaseColorTexture()).setImage(await sharp(bilder.farbe, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 84, smartSubsample: true }).toBuffer());
mat.setBaseColorTexture(farbkarte).setNormalTexture(normalbild)
  .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setEmissiveTexture(bild(von.getEmissiveTexture())).setEmissiveFactor([0, 0, 0]);
kleid.setMaterial(mat);

// Die gröbsten Flächen unter dem geöffneten Kragen unterteilen.
 // Schwerpunkte bleiben innerhalb der Dreiecke, keine T-Stöße an den Nähten.
{
  const I=kleid.getIndices().getArray(), neu=[], plus=[], alt=stand.length;
  for (const [name,[ab,l]] of Object.entries(extras.bahnen)) {
    const start=neu.length;
    for(let i=ab;i<ab+l;i+=3) {
      const [a,b,c]=I.subarray(i,i+3), f=new T.Triangle(stand[a],stand[b],stand[c]), m=f.getMidpoint(new T.Vector3());
      if (name.startsWith('hemd-vorderteil') && m.y>1.18 && Math.abs(m.x+.014)<.102 && m.z<0 && f.getArea()>.00006) {
        const j=alt+plus.length;
        plus.push([a,b,c]); neu.push(a,b,j,b,c,j,c,a,j);
      } else neu.push(a,b,c);
    }
    extras.bahnen[name]=[start,neu.length-start];
  }
  for(const name of kleid.listSemantics()) {
    const f=kleid.getAttribute(name), werte=f.getArray(), feld=new werte.constructor((alt+plus.length)*f.getElementSize());
    feld.set(werte); f.setArray(feld);
    plus.forEach((e,i)=>{
      const [a,b,c]=e.map(j=>f.getElement(j,[]));
      // Knochennummern und ihre Korrekturformen gemeinsam übernehmen.
      f.setElement(alt+i,/^(POSITION|TEXCOORD|NORMAL|COLOR)/.test(name)?a.map((x,k)=>(x+b[k]+c[k])/3):a);
    });
  }
  kleid.setIndices(kleid.getIndices().clone().setArray(Uint16Array.from(neu)));
  for (const art of ['hemd','weste','hose']) {
    const teile=Object.entries(extras.bahnen).filter(([k])=>k.startsWith(art+'-')).map(([,v])=>v);
    extras.schneider[art]=[teile[0][0],teile.reduce((sum,v)=>sum+v[1],0)];
  }
  console.log('Brust zusätzlich',plus.length,'Punkte');
}
// 4. Ferne Fassung und Schatten aus demselben Kleid, dort mit eingerechnetem Ton.
const t = SCHNEIDER_TOENE['m-wirt'], art = { hemd: t.leinen, weste: t.loden, hose: t.koeper };
// D1844: Die ferne Halshaut folgt der nahen. Nur dort weicht die Haut unter dem Kragen zurück, der ferne Hals stand sonst bis 3 mm breiter.
{
  const k = netz(nah, 'Kopf'), baum = new MeshBVH(new T.BufferGeometry().setFromPoints(Array.from({ length: k.getAttribute('POSITION').getCount() }, (_, i) => vektor(k.getAttribute('POSITION'), i))).setIndex(Array.from(k.getIndices().getArray())));
  const f = netz(fern, 'Fernfigur_Feet'), A = f.getAttribute('POSITION'), JF = f.getAttribute('JOINTS_0'), WF = f.getAttribute('WEIGHTS_0'), namen = fern.getRoot().listSkins()[0].listJoints().map(b => b.getName()); let zahl = 0;
  for (let i = 0; i < A.getCount(); i++) {
    const w = WF.getElement(i, []), j = JF.getElement(i, []), hals = w.reduce((a, x, n) => a + (/^neck/.test(namen[j[n]]) ? x : 0), 0); if (hals < .35) continue;
    const p = vektor(A, i), q = baum.closestPointToPoint(p, {}, 0, .012); if (q) { A.setElement(i, q.point.toArray()); zahl++; }
  }
  console.log('Ferne Halshaut an die nahe gelegt', zahl, 'Ecken');
}
fernfassung(fern, nah, extras.schneider, bilder, { bau: BAU, ton: k => art[k], weit: { hemd: 1700, weste: 1320, hose: 1730 }, fest: { art: 'hemd', ab: extras.bahnen['hemd-kragen'][0], n: extras.bahnen['hemd-kragen'][1], ziel: 468 } });
const lage = aermelstand(rigW);
for (const d of [nah, fern]) for (const o of d.getRoot().listNodes())
  if (['SchneiderKleid', 'Fernfigur_Feet', 'Schattenhuelle'].includes(o.getName())) o.setExtras({ ...o.getExtras(), aermelstand: lage });
// Wie heldfein.mjs: Bindekoordinaten in Metern, Fadenlauf in UV1 ebenfalls in m.
for (const d of [nah, fern]) {
  await d.transform(quantize({ pattern: /^(NORMAL|TEXCOORD_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
  await vorbereiten(d);
}
const grund = join(ziel, 'grund.glb');
await writeFile(grund, await io.writeBinary(nah));
const a = process.argv.includes('--stand') ? await readFile(grund) : await mitTresenform(grund), b = await io.writeBinary(fern);
await writeFile(join(ziel, 'm-wirt-schneider.glb'), a); await writeFile(join(ziel, 'm-wirt-schneider-fern.glb'), b);
const sicht = nah.getRoot().listNodes().filter(o => o.getMesh() && o.getName() !== 'Schattenhuelle').reduce((s, o) => s + o.getMesh().listPrimitives()[0].getIndices().getCount() / 3, 0);
console.log('Dreiecke', sicht, 'Byte nah/fern', a.length, b.length);
