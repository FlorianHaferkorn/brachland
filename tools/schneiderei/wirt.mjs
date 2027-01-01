/**
 * D1735 · node --import tsx tools/schneiderei/wirt.mjs [Ausgabeordner] [Stoffordner] [--neu]
 * Hemd, Weste und Hose des Försters auf den Wirt umpassen. Beide stehen auf demselben Skelett und demselben
 * MPFB-Grundnetz, der Stofffall bleibt der gerechnete. Der Stehkragen der Weste entfällt (g150-wirt-ganz-01).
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
import { BEWOHNER } from '../bewohnerschnitt.mjs';
import { verdichte } from '../kleidbau.mjs';
import { baueKoerper } from '../koerperbau.mjs';
import { SCHNEIDER_TOENE } from '../../src/spieler/schneiderstoff.ts';
import { ausputz } from './ausputz.mjs';
import { halskragen } from './halskragen.mjs';
import { taschen } from './taschen.mjs';
import { aermelstand, bereit, einkleiden, fernfassung, io, karten, knoten, matrizen, netz, normiere, rueckbindung, schnitt, skelett, trenneStiefel, vektor, vorbereiten } from './einkleiden.mjs';

const HELD = 'public/figuren/held/', BAU = 'wirtSchneider';
const ziel = process.argv[2] ?? '.cache/schneiderei/wirt', stoffe = process.argv[3] ?? '.cache/schneiderei/tragbar-r9';

/**
 * Weg jeder Stoffecke vom Körper des Försters zum Körper des Wirts, im ruhenden Stand. Über 22 mm gemittelt, damit keine
 * Falte bricht. Beide Körper hängen an der Bindung des Försterkörpers (koerper.glb, dieselbe Eckenfolge).
 */
async function koerperweg(rig) {
  const schnitt = await io.read(BEWOHNER.wirt.skelett);
  const m = new Map(schnitt.getRoot().listSkins()[0].listJoints().map(b => [b.getName(), b.getWorldTranslation()]));
  const [F, W] = ['foerster', 'wirt'].map(n => baueKoerper(BEWOHNER[n].koerper, m));
  const { gewichte } = netz(await io.read('.cache/schneiderei/koerper-foerster/koerper.glb'), 'Förster').getExtras();
  const { von: folge } = verdichte(F.F.filter((_, i) => F.gruppe[i] === 'body'), F.P);
  assert(gewichte && folge.length === gewichte.length, 'Andere Eckenfolge des Körpers');
  const G = gewichte.map(normiere);
  const [A, B] = [F, W].map(k => {
    const g = rig.ziehe(folge.map(i => new T.Vector3(...k.P[i])), G);
    return folge.map((_, i) => g.getVertexPosition(i, new T.Vector3()));
  });
  const zelle = .05, gitter = new Map(), id = (x, y, z) => [x, y, z].map(v => Math.floor(v / zelle)).join();
  A.forEach((p, i) => { const k = id(p.x, p.y, p.z); if (!gitter.has(k)) gitter.set(k, []); gitter.get(k).push(i); });
  return p => {
    const sum = new T.Vector3(); let w = 0;
    for (let r = 2; r < 6 && w < 1e-12; r++) {
      sum.set(0, 0, 0); w = 0;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++)
        for (const i of gitter.get(id(p.x + a * zelle, p.y + b * zelle, p.z + c * zelle)) ?? []) {
          const g = Math.exp(-A[i].distanceToSquared(p) / (2 * .022 ** 2));
          w += g; sum.addScaledVector(B[i], g).addScaledVector(A[i], -g);
        }
    }
    assert(w > 0, 'Kein Körper bei ' + p.toArray());
    return sum.divideScalar(w);
  };
}

// Umrisse von Weste und Hose in g150-wirt-ganz-01 (Bildpunkte: Zeile, links, rechts), von Hand abgelesen.
// `m` liegt im Bild links (x > 0). Je Zeile wird von Kante zu Kante gestreckt, die Falten bleiben gerechnet.
/** Das Licht der Stube und die Tonkurve verstärken den Kontrast: Streuung im Fotolicht 1,0 statt 0,6 wie im Zielbild. */
const HAERTE = .7;
const VORLAGE = 'docs/bilder/zielbild/g150-wirt-ganz-01.jpg';
const UMRISS = {
  'weste-m': [[300, 318, 384], [350, 317, 393], [400, 315, 389], [450, 314, 382], [500, 311, 374], [550, 311, 366], [578, 330, 358]],
  'weste-p': [[300, 482, 545], [350, 473, 549], [400, 477, 550], [450, 483, 551], [500, 489, 552], [550, 501, 553], [578, 506, 534]],
  'hose-m': [[582, 312, 428], [650, 316, 431], [705, 312, 431], [750, 313, 419], [800, 315, 407], [850, 313, 400], [900, 312, 398], [1000, 315, 390], [1034, 319, 385]],
  'hose-p': [[582, 436, 551], [650, 436, 547], [705, 436, 553], [750, 446, 551], [800, 455, 550], [850, 461, 550], [900, 466, 550], [1000, 473, 549], [1034, 481, 546]],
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

/** Umrechnung zwischen Bildpunkt der Vorlage und Lage im Stand für eine Bahn aus `UMRISS`. */
function bildlage(teil, P, ids) {
  const tab = UMRISS[teil], weste = teil.startsWith('weste'), raster = new Map();
  // Rand der Bahn je Zentimeter Höhe, danach Höhe und Breite auf die Vorlage.
  for (const i of ids) { const k = Math.round(P[i].y * 100), r = raster.get(k) ?? [9, -9]; r[0] = Math.min(r[0], P[i].x); r[1] = Math.max(r[1], P[i].x); raster.set(k, r); }
  // Über 5 cm gemittelt und dazwischen linear, sonst springt das Bild an jeder Zeile.
  const reihe = k => { let a = 0, b = 0, n = 0; for (let j = -2; j <= 2; j++) { const q = raster.get(k + j); if (q) { a += q[0]; b += q[1]; n++; } } return n ? [a / n, b / n] : null; };
  const rand = y => { const k = Math.floor(y * 100), t = y * 100 - k, u = reihe(k) ?? reihe(k + 1), o = reihe(k + 1) ?? u; return [u[0] + t * (o[0] - u[0]), u[1] + t * (o[1] - u[1])]; };
  const zeile = y => weste ? T.MathUtils.mapLinear(y, 1.46, .985, 290, 580)
    : y > SCHRITT ? T.MathUtils.mapLinear(y, 1.045, SCHRITT, 582, 705) : T.MathUtils.mapLinear(y, SCHRITT, .14, 705, 1034);
  const ort = p => { const y = T.MathUtils.clamp(zeile(p.y), tab[0][0], tab.at(-1)[0]), [l, r] = linie(tab, y), [a, b] = rand(p.y); return [T.MathUtils.clamp(T.MathUtils.mapLinear(p.x, b, a, l, r), l + 2, r - 2), y]; };
  /** Umkehrung, nur Weste. */
  const lage = (x, z) => { const y = T.MathUtils.mapLinear(z, 290, 580, 1.46, .985), [l, r] = linie(tab, z), [a, b] = rand(y); return [T.MathUtils.mapLinear(x, l, r, b, a), y]; };
  return { ort, lage };
}

async function abrieb(P, N, uv, I, bahnen, { farbe, orm, breite }, entfernt) {
  const unter = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(entfernt)), treffer = {};
  const lies = async weich => { let b = sharp(VORLAGE).removeAlpha(); if (weich) b = b.blur(weich); return b.raw().toBuffer({ resolveWithObject: true }); };
  const scharf = await lies(0), weich = await lies(9), tuch = await lies(4.5), { width: w, height: h } = scharf.info;
  const probe = ({ data }, x, y) => { const o = 3 * (Math.min(h - 1, Math.round(y)) * w + Math.min(w - 1, Math.round(x))); return [linear[data[o]], linear[data[o + 1]], linear[data[o + 2]]]; };
  const aus = Buffer.from(farbe);
  // Die Fasern des Lodens streuen grün und violett. Der Wirt trägt schwarzbraunes Tuch: ein Farbton (D1737).
  const srgb = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
  farbe = Buffer.from(farbe);
  for (const [name, [ab, laenge]] of Object.entries(bahnen)) if (name.startsWith('weste-') && !/knoepfe|taschen/.test(name)) for (const q of texel(uv, I, ab, laenge, breite)) {
    // D1739: Gewachstes Tuch ist ruhig. Die Wolken des Lodenscans wirkten wie gesprenkelter Stein.
    for (let j = 0; j < 3; j++) farbe[q + j] = Math.round(srgb(LODEN[j]));
  }
  farbe.copy(aus);
  for (const [teil, tab] of Object.entries(UMRISS)) {
    const [art, seite] = teil.split('-');
    const teile = Object.keys(bahnen).filter(n => art === 'weste' ? n === 'weste-vorderteil-' + seite : ['hose-vorderteil-' + seite, 'hose-hinterteil-' + seite].includes(n));
    const ids = [...new Set(teile.flatMap(n => { const [a, l] = bahnen[n]; return Array.from(I.subarray(a, a + l)); }))];
    const { ort } = bildlage(teil, P, ids);
    const mittel = [0, 0, 0]; let zahl = 0;
    for (let y = tab[0][0]; y < tab.at(-1)[0]; y += 3) { const [l, r] = linie(tab, y); for (let x = l; x < r; x += 3) { probe(scharf, x, y).forEach((v, k) => { mittel[k] += v; }); zahl++; } }
    mittel.forEach((v, k) => { mittel[k] = v / zahl; });
    const hellwert = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    const bunt = g => { const f = hellwert(g) / hellwert(mittel); return g.map((v, k) => mittel[k] * f * (v / (mittel[k] * f)) ** .5); };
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
            // Knöpfe und Knopflöcher sitzen als eigene Teile an der Kante, das Bild dort nur weich.
            const hinten = name.includes('hinter'), nah = hinten ? .7 : T.MathUtils.smoothstep(-n.z, .15, .6), [bx, by] = ort(p);
            const anKante = art === 'weste' && (seite === 'm' ? linie(tab, by)[1] - bx : bx - linie(tab, by)[0]) < 24, s = hinten || art === 'weste' ? null : probe(scharf, bx, by), g = probe(art === 'weste' && !anKante ? tuch : weich, bx, by), q = 3 * (y * breite + x);
            for (let j = 0; j < 3; j++) {
              const hell = s ? (.2126 * s[0] + .7152 * s[1] + .0722 * s[2]) / (.2126 * g[0] + .7152 * g[1] + .0722 * g[2]) : 1; // Farbe nur aus dem weichen Bild, sonst streut das Bildrauschen bunt
              // Buntheit der Vorlage nur zur Hälfte: In den dunklen Flächen ist sie meist Bildrauschen (D1737).
              let wert = T.MathUtils.clamp((nah * bunt(g)[j] * hell + (1 - nah) * (hinten ? mittel[j] : .6 * bunt(g)[j] + .4 * mittel[j])) / mittel[j], .35, 2.6);
              // Helle Stellen sind Abnutzung, dunkle in der Vorlage meist Faltenschatten: Die liefert im Spiel das Licht.
              if (art === 'weste' && wert < 1) wert **= .45;
              // Potenz statt Umrechnung nach linear und zurück, Fehler bei diesen dunklen Tönen unter einer Stufe.
              aus[q + j] = Math.min(255, Math.round((farbe[q + j] + 14.025) * wert ** (HAERTE / 2.4) - 14.025));
            }
            // Unter den abgenommenen Taschen und Flicken ist die Verdeckung schwarz gebacken.
            if (unter.closestPointToPoint(p, treffer, 0, .016)) orm[q] = Math.max(orm[q], 225);
          }
      }
    }
  }
  return aus;
}
/** Höhe des Hosenschritts im Stand, m. */
const SCHRITT = .82;

/** Weste nach der Vorlage: Ausschnitt öffnet sich nach unten, das Vorderteil endet in einer Spitze (Bildmaße mal 1,73 mm). */
function westenform(p, name) {
  if (!/^weste-(vorderteil|besatz|umschlag)/.test(name) || p.z > .02) return;
  const x = p.x + .004, a = Math.abs(x), innen = 1 - T.MathUtils.smoothstep(a, .075, .17);
  p.x += Math.sign(x) * innen * T.MathUtils.lerp(.034, 0, T.MathUtils.smoothstep(p.y, 1.02, 1.36));
  const mitte = .125, tief = 1 - T.MathUtils.smoothstep(p.y, .96, 1.10);
  p.y -= .040 * tief * Math.exp(-(((Math.abs(p.x + .004) - mitte) / .034) ** 2));
}

await bereit;
await mkdir(ziel, { recursive: true });
// 1. Nähen ohne den Stehkragen der Weste. Unter der Weste bleiben 7 cm Hemd, weil sie beim Wirt weiter offen steht.
const rohdatei = join(ziel, 'roh.glb');
if (process.argv.includes('--neu') || !existsSync(rohdatei)) {
  const teile = schnitt(await io.read(join(stoffe, 'tragbar.glb'))).filter(t => t.name !== 'weste-stehkragen');
  await writeFile(rohdatei, (await einkleiden(teile, await karten(stoffe), undefined, { reserve: .07, roh: true })).fein);
}
const fertig = await io.readBinary(await ausputz(await readFile(rohdatei), { rueckbindung, skelett, kragenLiegt: true }));
const vorlage = netz(fertig, 'SchneiderKleid'), extras = knoten(fertig, 'SchneiderKleid').getExtras();

// 2. In die Datei des Wirts übernehmen. Knochen über den Namen zuordnen.
const nah = await io.read(HELD + 'm-wirt-fein.glb'), fern = await io.read(HELD + 'm-wirt-fern.glb');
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
// Im Stand umpassen, danach zurück in die Ruhelage der neuen Figur. Der breitere Rumpf (BAUTEN) steckt schon in rigW.
const rigF = await skelett(fertig), rigW = await skelett(nah, BAU), W = kleid.getAttribute('WEIGHTS_0'), N = kleid.getAttribute('NORMAL');
const reihe = Array.from({ length: P.getCount() }, (_, i) => i), ecken = reihe.map(i => vektor(P, i));
const G = reihe.map(i => J.getElement(i, []).map((b, k) => [rigW.gelenke[b].getName(), W.getElement(i, [])[k]]).filter(([, w]) => w));
const alterStand = matrizen(rigF.ziehe(ecken, G)), neu = rigW.ziehe(ecken, G), weg = await koerperweg(rigW);
let groesster = 0;
const stand = reihe.map(i => {
  const p = neu.getVertexPosition(i, new T.Vector3()), d = weg(p);
  groesster = Math.max(groesster, d.length());
  return p.add(d);
});
const teilVon = new Map();
for (const [name, [ab, l]] of Object.entries(extras.bahnen)) for (const i of kleid.getIndices().getArray().subarray(ab, ab + l)) teilVon.set(i, name);
for (const [i, name] of teilVon) { westenform(stand[i], name); if (/^weste-.*knoepfe/.test(name)) stand[i].z -= .0012; } // Knöpfe frei über der Kante
const standN = reihe.map(i => vektor(N, i).transformDirection(alterStand(i)));
{
  const I = kleid.getIndices().getArray(), felder = Object.fromEntries(Object.entries(extras.bahnen).map(([n, [ab, l]]) => [n, Array.from(I.subarray(ab, ab + l))]));
  const k = netz(nah, 'Kopf'), a = n => k.getAttribute(n), r = Array.from({ length: a('POSITION').getCount() }, (_, i) => i);
  const m = rigW.ziehe(r.map(i => vektor(a('POSITION'), i)), r.map(i => a('JOINTS_0').getElement(i, []).map((b, j) => [rigW.gelenke[b].getName(), a('WEIGHTS_0').getElement(i, [])[j]]).filter(([, w]) => w)));
  const haut = new MeshBVH(new T.BufferGeometry().setFromPoints(r.map(i => m.getVertexPosition(i, new T.Vector3()))).setIndex(Array.from(k.getIndices().getArray())));
  const { umkehren, leiste, knopf } = halskragen({ P: stand, N: standN, bahnen: felder, faden: kleid.getAttribute('TEXCOORD_1'), farbe: kleid.getAttribute('COLOR_0'), haut });
  // Knopf und Leiste trugen die Gewichte des hohen Försterkragens und verschwanden in Bewegung hinter dem Hemd. Sie folgen jetzt dem Stoff unter sich.
  const hemd = [...new Set(Object.keys(felder).filter(n => /^hemd-vorderteil/.test(n)).flatMap(n => felder[n]))].filter(i => stand[i].z < 0 && stand[i].y > 1.38);
  const darunter = p => hemd.reduce((a, i) => p.distanceToSquared(stand[i]) < p.distanceToSquared(stand[a]) ? i : a), mitte = knopf.reduce((q, i) => q.add(stand[i]), new T.Vector3()).divideScalar(knopf.length);
  const folge = kleid.listSemantics().filter(s => /^_|^(JOINTS|WEIGHTS)_0$/.test(s)).map(s => kleid.getAttribute(s));
  for (const i of leiste) { const k = darunter(stand[i]); G[i] = G[k]; for (const f of folge) f.setElement(i, f.getElement(k, [])); }
  // Der Knopf mischt die vier Leistenecken um sich, sonst sinkt er ein, sobald sich die Leiste neigt.
  const rund = [...leiste].sort((a, b) => stand[a].distanceTo(mitte) - stand[b].distanceTo(mitte)).slice(0, 4), summe = new Map();
  for (const k of rund) for (const [n, w] of G[k]) summe.set(n, (summe.get(n) ?? 0) + w / stand[k].distanceTo(mitte));
  const vier = [...summe].sort((a, b) => b[1] - a[1]).slice(0, 4), ganz = vier.reduce((a, [, w]) => a + w, 0), misch = vier.map(([n, w]) => [n, w / ganz]);
  for (const i of knopf) { for (const f of folge) f.setElement(i, f.getElement(rund[0], [])); G[i] = misch; J.setElement(i, [0, 1, 2, 3].map(k => misch[k] ? nr.get(misch[k][0]) : 0)); W.setElement(i, [0, 1, 2, 3].map(k => misch[k]?.[1] ?? 0)); }
  for (const name of umkehren) { const [ab, l] = extras.bahnen[name]; for (let k = ab; k < ab + l; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; }
}
console.log('Weg Förster zu Wirt höchstens', (1000 * groesster).toFixed(1), 'mm');
const leisten = await setzeTaschen();
/** Neue Ecken an alle Attribute hängen, Bindung und Kreuzform aus dem Stoff darunter (D1739). */
async function setzeTaschen() {
  const I = kleid.getIndices().getArray(), feld = n => { const [ab, l] = extras.bahnen[n]; return Array.from(I.subarray(ab, ab + l)); };
  const bild = await sharp(VORLAGE).removeAlpha().blur(4.5).raw().toBuffer({ resolveWithObject: true }), hellwert = (x, y) => { const o = 3 * (Math.round(y) * bild.info.width + Math.round(x)); return .2126 * linear[bild.data[o]] + .7152 * linear[bild.data[o + 1]] + .0722 * linear[bild.data[o + 2]]; };
  const lagen = {}, mittel = {}, bahnen = {};
  for (const s of ['m', 'p']) {
    const teil = 'weste-' + s, tab = UMRISS[teil]; bahnen['weste-vorderteil-' + s] = feld('weste-vorderteil-' + s);
    lagen[teil] = bildlage(teil, stand, new Set(bahnen['weste-vorderteil-' + s])).lage;
    let a = 0, n = 0; for (let y = tab[0][0]; y < tab.at(-1)[0]; y += 3) { const [l, r] = linie(tab, y); for (let x = l; x < r; x += 3) { a += hellwert(x, y); n++; } } mittel[teil] = a / n;
  }
  const K = kleid.getAttribute('_KREUZ');
  const { punkte, I: dreiecke } = taschen({ P: stand, G, kreuz: i => K.getElement(i, []), bahnen, ort: (teil, x, y) => lagen[teil](x, y), hell: (x, y) => { const h = hellwert(x, y) / mittel[x > 432 ? 'weste-p' : 'weste-m']; return T.MathUtils.clamp(h < 1 ? h ** .45 : h, .5, 2.4) ** HAERTE; } });
  const alt = stand.length;
  for (const s of kleid.listSemantics()) { const f = kleid.getAttribute(s), d = f.getArray(), plus = new d.constructor((alt + punkte.length) * f.getElementSize()); plus.set(d); f.setArray(plus); punkte.forEach((e, k) => f.setElement(alt + k, f.getElement(e.von, []))); }
  punkte.forEach((e, k) => {
    const i = alt + k, j = [0, 0, 0, 0], w = [0, 0, 0, 0]; e.g.forEach(([n, x], m) => { j[m] = nr.get(n); w[m] = x; });
    J.setElement(i, j); W.setElement(i, w);
    kleid.getAttribute('TEXCOORD_1').setElement(i, e.faden);
    kleid.getAttribute('COLOR_0').setElement(i, [.13, e.hell / 4, .01, ...kleid.getAttribute('COLOR_0').getElement(i, []).slice(3)]);
    const schritt = Math.max(1, Math.ceil(Math.max(...e.delta.map(Math.abs)) / 32767)); K.setElement(i, [...e.delta.map(a => Math.round(a / schritt)), schritt]);
    stand.push(e.p); standN.push(e.n); G.push(e.g); reihe.push(i);
  });
  return dreiecke.map(i => i + alt);
}
const { bindung, normale } = rueckbindung(rigW, stand, standN, G);
for (const i of reihe) { P.setElement(i, bindung[i].toArray()); N.setElement(i, normale[i].toArray()); }
const entfernt = [];
// Die Flicken des Försters sitzen an seinen Stellen, die des Wirts kommen aus der Vorlage.
{
  const I = kleid.getIndices().getArray(), idx = [], bereiche = {}, namen = {};
  const letzte = Object.keys(extras.bahnen).filter(n => /^weste-(?!.*flicken|besatz-(huefttasche|leiste))/.test(n)).at(-1);
  for (const [name, [ab, l]] of Object.entries(extras.bahnen)) {
    if (/flicken|weste-besatz-(huefttasche|leiste)/.test(name)) { for (let k = ab; k < ab + l; k++) entfernt.push(I[k]); continue; }
    namen[name] = [idx.length, l];
    for (let k = ab; k < ab + l; k++) idx.push(I[k]);
    if (name === letzte) { namen['weste-besatz-taschen'] = [idx.length, leisten.length]; idx.push(...leisten); }
  }
  for (const art of ['hemd', 'weste', 'hose']) {
    const e = Object.entries(namen).filter(([k]) => k.startsWith(art + '-')).map(([, v]) => v), ab = Math.min(...e.map(v => v[0]));
    bereiche[art] = [ab, e.reduce((a, v) => a + v[1], 0)];
  }
  kleid.setIndices(kleid.getIndices().clone().setArray(Uint16Array.from(idx)));
  extras.bahnen = namen; extras.schneider = bereiche;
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
    const q = m.getVertexPosition(i, new T.Vector3()); if (q.y > 1.56 || Math.abs(q.x) > .25 || q.y < 1.1) return false;
    const n = vektor(NK, i).transformDirection(M(i));
    // Am Ausschnitt schaut man schräg unter die Hemdkante. Dort bleibt die Haut, solange sie nicht durchsticht (D1737).
    if (q.y > 1.437 && Math.abs(q.x + .0145) < .05 && q.z < -.02) return !!vorn.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.006), n), T.DoubleSide, 0, .0075);
    // Hals im offenen Kragen
    if (q.y > 1.475 && Math.abs(q.x) < (q.z > .03 ? .09 : .042 + .7 * (q.y - 1.475))) return Math.abs(q.x + .0145) > .032 && !!vorn.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.008), n), T.DoubleSide, 0, .02);
    return !!baum.raycastFirst(new T.Ray(q.clone().addScaledVector(n, -.04), n), T.DoubleSide, 0, .11);
  });
  // An der Naht zum Steg bleiben angeschnittene Dreiecke stehen: Die Haut weicht dort 7 mm, seitlich 13 mm nach innen, auslaufend über 18 mm.
  for (const i of r) {
    const q = m.getVertexPosition(i, new T.Vector3()); if (q.y < 1.41 || q.y > 1.56 || Math.abs(q.x) > .12) continue;
    const c = vorn.closestPointToPoint(q, {}, 0, .018); if (c) A.setElement(i, vektor(A, i).addScaledVector(vektor(NK, i), -(Math.abs(q.x + .0145) > .04 ? .013 : .007) * (1 - T.MathUtils.smoothstep(c.distance, .006, .018))).toArray());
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
bilder.farbe = await abrieb(stand, standN, uv, kleid.getIndices().getArray(), extras.bahnen, bilder, entfernt);
orm.setImage(await sharp(bilder.orm, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 60, smartSubsample: true }).toBuffer());
const farbkarte = bild(von.getBaseColorTexture()).setImage(await sharp(bilder.farbe, { raw: { width: bilder.breite, height: bilder.breite, channels: 3 } }).webp({ quality: 84, smartSubsample: true }).toBuffer());
mat.setBaseColorTexture(farbkarte).setNormalTexture(bild(von.getNormalTexture()))
  .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm).setEmissiveTexture(bild(von.getEmissiveTexture())).setEmissiveFactor([0, 0, 0]);
kleid.setMaterial(mat);

// 4. Ferne Fassung und Schatten aus demselben Kleid, dort mit eingerechnetem Ton.
const t = SCHNEIDER_TOENE['m-wirt'], art = { hemd: t.leinen, weste: t.loden, hose: t.koeper };
fernfassung(fern, nah, extras.schneider, bilder, { bau: BAU, ton: k => art[k] });
const lage = aermelstand(rigW);
for (const d of [nah, fern]) for (const o of d.getRoot().listNodes())
  if (['SchneiderKleid', 'Fernfigur_Feet', 'Schattenhuelle'].includes(o.getName())) o.setExtras({ ...o.getExtras(), aermelstand: lage });
await vorbereiten(nah); await vorbereiten(fern);
const a = await io.writeBinary(nah), b = await io.writeBinary(fern);
await writeFile(join(ziel, 'm-wirt-schneider.glb'), a); await writeFile(join(ziel, 'm-wirt-schneider-fern.glb'), b);
const sicht = nah.getRoot().listNodes().filter(o => o.getMesh() && o.getName() !== 'Schattenhuelle').reduce((s, o) => s + o.getMesh().listPrimitives()[0].getIndices().getCount() / 3, 0);
console.log('Dreiecke', sicht, 'Byte nah/fern', a.length, b.length);
