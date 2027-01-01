/**
 * D1735 · node --import tsx tools/schneiderei/wirt.mjs [Ausgabeordner] [Stoffordner] [--neu]
 * Hemd, Weste und Hose des Wirts, auf seinem eigenen Körper gefallen (D1767), in seine Figur einbauen. Genäht wird in der
 * Lage am Förster (grundlage.py, tragbar.py), danach kehrt jede Ecke mit derselben Abbildung an seinen Körper zurück.
 * Alle Längen in m im Binderaum, vorn −Z.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { compactPrimitive } from '@gltf-transform/functions';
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
import { aermelstand, bereit, einkleiden, fernfassung, io, karten, knoten, matrizen, netz, normiere, rueckbindung, schnitt, skelett, trenneStiefel, vektor, vorbereiten } from './einkleiden.mjs';

const HELD = 'public/figuren/held/', BAU = 'wirtSchneider', LAGER = '.cache/schneiderei/';
/** Der Wirt misst 1,70 statt 1,83 m (content/koerpergroessen.json). Höhen aus den Bauten vor der Umstellung gelten mal MAL. */
const MAL = BAUTEN[BAU].mal ?? 1;
const ziel = process.argv[2] ?? '.cache/schneiderei/wirt', stoffe = process.argv[3] ?? '.cache/schneiderei/wirt-kleid/tragbar';

// Umrisse von Weste und Hose in g150-wirt-ganz-01 (Bildpunkte: Zeile, links, rechts), von Hand abgelesen.
// `m` liegt im Bild links (x > 0). Je Zeile wird von Kante zu Kante gestreckt, die Falten bleiben gerechnet.
/** Das Licht der Stube und die Tonkurve verstärken den Kontrast: Streuung im Fotolicht 1,0 statt 0,6 wie im Zielbild. */
const HAERTE = .7;
const VORLAGE = 'docs/bilder/zielbild/g150-wirt-ganz-01.jpg';
/** Sohle als Zeile der Vorlage und Meter je Bildpunkt bei 1,70 m (tools/mess/koerperbild.json). */
const SOHLE = 1114, BILDPUNKT = .001646;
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
  const zeile = y => SOHLE - y / BILDPUNKT;
  const ort = p => { const y = T.MathUtils.clamp(zeile(p.y), tab[0][0], tab.at(-1)[0]), [l, r] = linie(tab, y), [a, b] = rand(p.y); return [T.MathUtils.clamp(T.MathUtils.mapLinear(p.x, b, a, l, r), l + 2, r - 2), y]; };
  /** Umkehrung, nur Weste. */
  const lage = (x, z) => { const y = (SOHLE - z) * BILDPUNKT, [l, r] = linie(tab, z), [a, b] = rand(y); return [T.MathUtils.mapLinear(x, l, r, b, a), y]; };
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
const FALTENTIEFE = .0045, FALTENTON = .55;
async function aermelfalten(P, felder) {
  const aus = {};
  for (const s of ['m', 'p']) {
    const teil = 'aermel-' + s, tab = AERMEL[teil], ids = [...new Set(felder['hemd-aermel-' + s])], [fein, weit] = [await westenbild(teil, 2), await westenbild(teil, 11)];
    const ys = ids.map(i => P[i].y).sort((a, b) => a - b), unten = ys[Math.floor(ys.length * .004)], oben = ys.at(-1), achse = [];
    for (let k = 0; k <= 60; k++) { const y = unten + (oben - unten) * k / 60, q = ids.filter(i => Math.abs(P[i].y - y) < .02).map(i => P[i]); achse.push([0, 1].map(j => { const w = q.map(p => j ? p.z : p.x); return (Math.min(...w) + Math.max(...w)) / 2; })); }
    const mitte = y => { const k = T.MathUtils.clamp((y - unten) / (oben - unten) * 60, 0, 59.999), i = Math.floor(k); return [0, 1].map(j => achse[i][j] + (k - i) * (achse[i + 1][j] - achse[i][j])); };
    aus[s] = p => {
      const [cx, cz] = mitte(p.y), w = Math.atan2(p.x - cx, cz - p.z) * 2 / Math.PI, quer = Math.abs(w) > 1 ? Math.sign(w) * (2 - Math.abs(w)) : w;
      const y = T.MathUtils.mapLinear(p.y, oben, unten, tab[0][0] - 20, tab.at(-1)[0]), [l, r] = linie(tab, y), x = (l + r) / 2 - quer * ((r - l) / 2 - 8), zeile = T.MathUtils.clamp(y, tab[0][0] + 3, tab.at(-1)[0] - 3);
      const f = Math.log(hellwert(fein(x, zeile)) / hellwert(weit(x, zeile))), rand = T.MathUtils.smoothstep(p.y, unten, unten + .03) * (1 - T.MathUtils.smoothstep(p.y, oben - .09, oben - .03));
      return { hoehe: rand * FALTENTIEFE * Math.tanh(1.8 * f), ton: Math.exp(rand * FALTENTON * T.MathUtils.clamp(f, -.9, .6)) };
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
await bereit;
await mkdir(ziel, { recursive: true });
// 1. Nähen in der Lage am Förster. Unter der Weste bleiben 7 cm Hemd, weil sie beim Wirt weiter offen steht.
const rohdatei = join(ziel, 'roh.glb');
if (process.argv.includes('--neu') || !existsSync(rohdatei)) {
  const teile = schnitt(await io.read(join(stoffe, 'tragbar.glb')));
  await writeFile(rohdatei, (await einkleiden(teile, await karten(stoffe), undefined, { reserve: .07, roh: true, eigen: true })).fein);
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
  const Q = r.map(i => m.getVertexPosition(i, new T.Vector3()).divideScalar(MAL)); rahmen = kopfrahmen(Q);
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
    const UV = kleid.getAttribute('TEXCOORD_0'), vor = stand.length; quelle.forEach(([i, uv], k) => { UV.setElement(vor + k, uv); reihe.push(stand.length); stand.push(stand[i].clone()); standN.push(standN[i].clone()); G.push(G[i]); });
    leiste.splice(0, leiste.length, ...new Set(ansatz)); const mx = mitte.x;
    console.log(`Kartenflicken am Kragen: Dreiecke ${zahl}, Ecken ${quelle.length}, Verdeckung ab ${flicken.tief}, Leiste ${hell(...leistenort)}`);
    // Der offene Kragenknopf liegt unter dem Blatt: 9 mm zum Hals hin, sonst sah sein Rand hervor.
    { const m = kragenknopf.reduce((q, i) => q.add(stand[i]), new T.Vector3()).divideScalar(kragenknopf.length), hin = new T.Vector3(mx - m.x, 0, -m.z).setLength(.009); for (const i of kragenknopf) stand[i].add(hin); }
  }
  for (const p of stand) rahmen.her(p).multiplyScalar(MAL);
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
  // Hemdstoff, über dem im Umkreis von 14 mm überall Weste liegt, sieht man in keiner Haltung. Mit verschränkten Armen stach er durch (D1767).
  // Näher am Rand bleibt er und liegt 4 mm tiefer, am offenen Rand bleibt er, wo er ist.
  const stoff = r => Object.entries(extras.bahnen).filter(([k]) => r.test(k)).flatMap(([, [ab, l]]) => Array.from(I.subarray(ab, ab + l)));
  const weste = new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(stoff(/^weste-(vorderteil|ruecken|seite|umschlag)/))), gedeckt = new Map(); let weg = 0;
  const deckt = (i, r) => { const n = standN[i], dreh = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n);
    return Array.from({ length: 9 }, (_, k) => new T.Vector3(k && r * Math.cos(k * Math.PI / 4), k && r * Math.sin(k * Math.PI / 4), -.006)).every(q => weste.raycastFirst(new T.Ray(q.applyQuaternion(dreh).add(stand[i]), n), T.DoubleSide)?.distance < .036); };
  const ganzVerdeckt = i => { if (!gedeckt.has(i)) gedeckt.set(i, deckt(i, .014)); return gedeckt.get(i); };
  for (const i of new Set(stoff(/^hemd-(vorderteil|passe|ruecken)/))) if (deckt(i, .005)) P.setElement(i, vektor(P, i).addScaledVector(vektor(N, i), -.004).toArray());
  for (const [name, [ab, l]] of Object.entries(extras.bahnen)) {
    if (/^weste-besatz-(huefttasche|leiste)/.test(name)) { for (let k = ab; k < ab + l; k++) entfernt.push(I[k]); continue; }
    if (/^weste-.*knoepfe/.test(name)) continue;
    const anfang = idx.length, duenn = /^hemd-(vorderteil|passe|ruecken)/.test(name);
    for (let k = ab; k < ab + l; k += 3) if (duenn && [0, 1, 2].every(m => ganzVerdeckt(I[k + m]))) weg++; else idx.push(I[k], I[k + 1], I[k + 2]);
    namen[name] = [anfang, idx.length - anfang];
    if (name === letzte) for (const [n, f] of Object.entries(besatz)) { namen['weste-besatz-' + n] = [idx.length, f.length]; for (const i of f) idx.push(i); }
  }
  for (const art of ['hemd', 'weste', 'hose']) {
    const e = Object.entries(namen).filter(([k]) => k.startsWith(art + '-')).map(([, v]) => v), ab = Math.min(...e.map(v => v[0]));
    bereiche[art] = [ab, e.reduce((a, v) => a + v[1], 0)];
  }
  kleid.setIndices(kleid.getIndices().clone().setArray(Uint16Array.from(idx)));
  extras.bahnen = namen; extras.schneider = bereiche; console.log('Hemd unter der Weste entfernt', weg, 'Dreiecke');
}
verdeckteHaut();
/** Haut unter Hemd und Kragen entfernen. Gemessen im Stand entlang der Hautnormalen, 4 cm nach innen und 7 cm nach außen. */
function verdeckteHaut() {
  const p = netz(nah, 'Kopf'), A = p.getAttribute('POSITION'), JK = p.getAttribute('JOINTS_0'), WK = p.getAttribute('WEIGHTS_0'), NK = p.getAttribute('NORMAL');
  const r = Array.from({ length: A.getCount() }, (_, i) => i);
  const m = rigW.ziehe(r.map(i => vektor(A, i)), r.map(i => JK.getElement(i, []).map((b, k) => [rigW.gelenke[b].getName(), WK.getElement(i, [])[k]]).filter(([, w]) => w))), M = matrizen(m);
  const I = kleid.getIndices().getArray(), feld = Object.entries(extras.bahnen).filter(([k]) => /^(hemd|weste)-/.test(k)).flatMap(([, [ab, l]]) => Array.from(I.subarray(ab, ab + l)));
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(feld));
  // Am Hals nur, wo das Vorderteil unmittelbar anliegt: Dort stach die Haut bis 3,4 mm durch (D1737).
  const vorn = new MeshBVH(new T.BufferGeometry().setFromPoints(stand).setIndex(Object.entries(extras.bahnen).filter(([k]) => k.startsWith('hemd-vorderteil')).flatMap(([, [ab, l]]) => Array.from(I.subarray(ab, ab + l)))));
  const zu = r.map(i => {
    const q = m.getVertexPosition(i, new T.Vector3()), { x, y, z } = rahmen.hin(q.clone().divideScalar(MAL)); if (Math.abs(x) > .22 || y < 1.21) return false;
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
const normalbild = bild(von.getNormalTexture()).setMimeType('image/webp').setImage(await sharp(bilder.normale, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 82, smartSubsample: true }).toBuffer());
orm.setImage(await sharp(bilder.orm, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 60, smartSubsample: true }).toBuffer());
const farbkarte = bild(von.getBaseColorTexture()).setImage(await sharp(bilder.farbe, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 84, smartSubsample: true }).toBuffer());
mat.setBaseColorTexture(farbkarte).setNormalTexture(normalbild)
  .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setEmissiveTexture(bild(von.getEmissiveTexture())).setEmissiveFactor([0, 0, 0]);
kleid.setMaterial(mat);

// 4. Ferne Fassung und Schatten aus demselben Kleid, dort mit eingerechnetem Ton.
const t = SCHNEIDER_TOENE['m-wirt'], art = { hemd: t.leinen, weste: t.loden, hose: t.koeper };
fernfassung(fern, nah, extras.schneider, bilder, { bau: BAU, ton: k => art[k], weit: { hemd: 1850, weste: 1320, hose: 1730 } });
const lage = aermelstand(rigW);
for (const d of [nah, fern]) for (const o of d.getRoot().listNodes())
  if (['SchneiderKleid', 'Fernfigur_Feet', 'Schattenhuelle'].includes(o.getName())) o.setExtras({ ...o.getExtras(), aermelstand: lage });
await vorbereiten(nah); await vorbereiten(fern);
const a = await io.writeBinary(nah), b = await io.writeBinary(fern);
await writeFile(join(ziel, 'm-wirt-schneider.glb'), a); await writeFile(join(ziel, 'm-wirt-schneider-fern.glb'), b);
const sicht = nah.getRoot().listNodes().filter(o => o.getMesh() && o.getName() !== 'Schattenhuelle').reduce((s, o) => s + o.getMesh().listPrimitives()[0].getIndices().getCount() / 3, 0);
console.log('Dreiecke', sicht, 'Byte nah/fern', a.length, b.length);
