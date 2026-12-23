/**
 * BRACHLAND — Fernmodell zu einer feinen Figur (D920)
 *
 *   node tools/fernfigur.mjs <fein.glb> <fern.glb> [Hautwert] [Haarfarbe]
 *
 * Vereinfacht die sichtbaren Netze der feinen Figur auf zusammen höchstens 9.000 Dreiecke und legt ihnen die gemittelten
 * Farben als Eckfarbe auf. Die Schattenhülle kommt unverändert mit, der Schatten ist also nah und fern derselbe. Die Farbe zählt beim Vereinfachen mit: Haaransatz, Träger und Flicken bleiben an ihrem Ort.
 * Umriss und Farben stimmen dadurch mit dem feinen Modell überein; der Wechsel in der Nähe (`src/scenes/nahfigur.ts`)
 * tauscht nur Einzelheiten. Eigene Clips kommen danach mit `clipnachbau.mjs einfuegen` dazu. Haut und Haar rechnen wie
 * `figurShader` in `src/spieler/held.ts`.
 */
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dequantize, prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from 'three';

const [ein, aus, hautwert = '.28', haarfarbe = '#38322c'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ein); await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
const wurzel = doc.getRoot(), knoten = name => wurzel.listNodes().find(n => n.getName() === name && n.getMesh());
const huelle = knoten('Schattenhuelle'); assert(huelle, 'Keine Schattenhülle');

const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, LUM = [.2126, .7152, .0722], hell = f => f[0] * LUM[0] + f[1] * LUM[1] + f[2] * LUM[2];
const farbe = c => new THREE.Color(c).toArray(), haut = new THREE.Color('#e8bda0').lerp(new THREE.Color('#4e3224'), Number(hautwert)).toArray(), haar = farbe(haarfarbe);
const MITTEL = .22, AUSGLEICH = [1, 1.28, 1.42] /* wie `HAUT_AUSGLEICH` in held.ts (D925) */, klemme = (v, a, b) => Math.min(b, Math.max(a, v));
/** Hautton wie im Kopfatlas: Zeichnung der Vorlage bleibt, Helligkeit kommt vom gewählten Ton. */
function hautton(f) {
  const l = hell(f), z = [1.7, .85, .46], ton = haut.map((h, k) => h * (.2 + .8 * klemme(f[k] / Math.max(l, .015) / z[k], 0, 3)) * AUSGLEICH[k]), n = hell(haut) / Math.max(hell(ton), .001), m = klemme(l / MITTEL, .04, 1.8);
  return ton.map(t => t * n * m);
}
const bild = async (t, w, h) => { const { data, info } = await sharp(Buffer.from(t.getImage())).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return (u, v) => { const x = klemme(Math.floor((u - Math.floor(u)) * info.width), 0, info.width - 1), y = klemme(Math.floor((v - Math.floor(v)) * info.height), 0, info.height - 1), i = 4 * (y * info.width + x); return [linear(data[i]), linear(data[i + 1]), linear(data[i + 2]), data[i + 3] / 255]; }; };

// Proben: jedes sichtbare Dreieck mit Ort, Richtung, Fläche und Farbe
const proben = [];
for (const name of ['Kopf', 'Haar_Long', 'Magd_Kleid_Feet']) {
  const p = knoten(name).getMesh().listPrimitives()[0], a = s => p.getAttribute(s), pos = a('POSITION').getArray(), nor = a('NORMAL').getArray(), uv = a('TEXCOORD_0').getArray(), far = a('COLOR_0'), lage = a('_LAGE')?.getArray(), idx = p.getIndices().getArray(), t = p.getMaterial().getBaseColorTexture();
  let lese; if (lage) { const [b, h] = t.getSize(), n = h / b, mittel = await bild(t, 1, n); lese = (u, v, l) => mittel(0, (Math.floor(l + .5) + .5) / n); } else lese = await bild(t, name === 'Kopf' ? 512 : 256, 512);
  const f = [];
  for (let i = 0; i < idx.length; i += 3) {
    const e = [idx[i], idx[i + 1], idx[i + 2]], m = (feld, g, k) => (feld[g * e[0] + k] + feld[g * e[1] + k] + feld[g * e[2] + k]) / 3;
    const u = [0, 1, 2].map(k => pos[3 * e[1] + k] - pos[3 * e[0] + k]), w = [0, 1, 2].map(k => pos[3 * e[2] + k] - pos[3 * e[0] + k]);
    const flaeche = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2, b = lese(m(uv, 2, 0), m(uv, 2, 1), lage?.[e[0]]), c = [1, 1, 1, 1];
    if (far) { c.fill(0); for (const q of e) far.getElement(q, f).forEach((v, k) => { c[k] += v / 3; }); if (f.length < 4) c[3] = 1; }
    let ton = b.slice(0, 3); if (name === 'Haar_Long') { if (b[3] < .2) continue; ton = ton.map((v, k) => v * haar[k] * 4.3 * c[k]); } else if (name === 'Kopf') ton = (c[3] > .75 ? hautton(ton) : c[3] > .25 ? ton : [...haar]).map((v, k) => v * c[k]); else ton = ton.map((v, k) => v * c[k]);
    proben.push({ art: name, e: e[0], o: [0, 1, 2].map(k => m(pos, 3, k)), n: [0, 1, 2].map(k => m(nor, 3, k)), f: ton, g: flaeche * (name === 'Haar_Long' ? b[3] : 1) });
  }
}
const ZELLE = .03, gitter = new Map(), zelle = o => o.map(v => Math.floor(v / ZELLE)); proben.forEach(q => { const s = zelle(q.o).join(); if (!gitter.has(s)) gitter.set(s, []); gitter.get(s).push(q); });

/** Gemittelte Farbe an einer Stelle aus den Proben der genannten Netze. Was weiter aussen liegt, verdeckt: Die Schürze zählt, nicht die Hose dahinter. */
function farbeAn(o, n, arten, breite, nimm = () => true) {
  const c = zelle(o);
  for (let r = 1; r < 5; r++) {
    const summe = [0, 0, 0]; let mass = 0;
    for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let w = -r; w <= r; w++) for (const q of gitter.get([c[0] + x, c[1] + y, c[2] + w].join()) ?? []) {
      if (!arten.includes(q.art) || !nimm(q)) continue;
      const d = q.o.map((v, k) => v - o[k]), blick = q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2]; if (blick < .2) continue;
      const tief = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], g = q.g * blick * Math.exp(-(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) / (2 * (breite * r) ** 2) + klemme(tief / .006, -4, 4)); mass += g; for (let k = 0; k < 3; k++) summe[k] += g * q.f[k];
    }
    if (mass > 1e-12) return summe.map(v => v / mass);
  }
  return null;
}
/** Zusammenhängende Teile eines Netzes, Ecken nach Ort verschweisst (UV-Nähte trennen sonst). */
function inseln(name, nimm = () => true) {
  const q = knoten(name).getMesh().listPrimitives()[0], pos = q.getAttribute('POSITION').getArray(), nor = q.getAttribute('NORMAL').getArray(), idx = q.getIndices().getArray(), orte = new Map(), N = new Float32Array(pos.length);
  const eins = Uint32Array.from({ length: pos.length / 3 }, (_, i) => { const s = [0, 1, 2].map(k => Math.round(pos[3 * i + k] * 1e4)).join(); if (!orte.has(s)) orte.set(s, i); const o = orte.get(s); for (let k = 0; k < 3; k++) N[3 * o + k] += nor[3 * i + k]; return o; });
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  const v = Uint32Array.from(eins), wurz = i => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; }, F = Uint32Array.from(idx, i => eins[i]), teile = new Map();
  for (let i = 0; i < F.length; i += 3) { v[wurz(F[i])] = wurz(F[i + 1]); v[wurz(F[i + 1])] = wurz(F[i + 2]); }
  for (let i = 0; i < F.length; i += 3) { const k = wurz(F[i]); if (!teile.has(k)) teile.set(k, []); teile.get(k).push(F[i], F[i + 1], F[i + 2]); }
  return { q, eins, pos: Float32Array.from(pos), N, liste: [...teile.values()].filter(l => nimm(l, pos)).sort((a, b) => b.length - a.length) };
}
const fern = { pos: [], nor: [], far: [], gel: [], gew: [], idx: [] }, f4 = []; let leer = 0;
/** Ein Teil auf `soll` Dreiecke. `farbmass` wiegt die geglättete Farbe gegen die Form; zu viel davon verzieht den Umriss. */
function lege({ q, pos, N }, dreiecke, soll, arten, farbmass, nimm, hoch = 0) {
  const ecken = [...new Set(dreiecke)], C = new Float32Array(pos.length); for (const i of ecken) { const c = farbeAn([...pos.subarray(3 * i, 3 * i + 3)], [...N.subarray(3 * i, 3 * i + 3)], arten, .01, nimm) ?? [.1, .1, .1]; for (let k = 0; k < 3; k++) C[3 * i + k] = Math.sqrt(c[k]); }
  let [aus] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(dreiecke), pos, 3, C, 3, [farbmass, farbmass, farbmass], null, soll * 3, .12, []);
  if (aus.length > soll * 3.6) [aus] = MeshoptSimplifier.simplifySloppy(aus, pos, 3, null, soll * 3, .2);
  assert(aus.length > soll * 1.2, `Teil fast leer: ${aus.length / 3} von ${soll} Dreiecken`);
  const neu = new Map(), G = q.getAttribute('JOINTS_0'), W = q.getAttribute('WEIGHTS_0');
  for (const i of aus) {
    if (!neu.has(i)) {
      const o = [...pos.subarray(3 * i, 3 * i + 3)], n = [...N.subarray(3 * i, 3 * i + 3)], c = farbeAn(o, n, arten, .009, nimm); if (!c) leer++;
      neu.set(i, fern.pos.length / 3); fern.pos.push(...o.map((v, k) => v + hoch * n[k])); fern.nor.push(...n); fern.far.push(...(c ?? [.05, .045, .04]).map(v => Math.round(65535 * klemme(v, 0, 1))), 65535); fern.gel.push(...G.getElement(i, f4)); fern.gew.push(...W.getElement(i, f4));
    }
    fern.idx.push(neu.get(i));
  }
  return aus.length / 3;
}
const kopf = inseln('Kopf', l => l.length > 6000), haarteile = inseln('Haar_Long', l => l.length > 4000), kleid = inseln('Magd_Kleid_Feet', l => l.length > 900);
assert(kopf.liste.length === 3 && haarteile.liste.length === 2, `Kopf, zwei Hände, Haarkappe und Knoten erwartet, gefunden ${kopf.liste.length} und ${haarteile.liste.length}`);
const zahl = { Kopf: lege(kopf, kopf.liste[0], 1500, ['Kopf'], .15), Haende: lege(kopf, kopf.liste[1], 480, ['Kopf'], 0) + lege(kopf, kopf.liste[2], 480, ['Kopf'], 0), Haar: haarteile.liste.map(l => lege(haarteile, l, 220, ['Haar_Long'], 0)).reduce((a, b) => a + b) };
// Schürze, Träger, Bund und Flicken liegen aussen und haben klare Ränder. Mit den Nachbarn gemischt verblassten die Träger im Braun der Jacke und sprangen beim Wechsel hell heraus.
// Sie nehmen nur ihre eigene Farbe, die Kleidung darunter nimmt die der aufgesetzten Teile nicht. Diese liegen 4 mm höher, damit das vereinfachte Tuch nicht durchsticht.
const lagen = kleid.q.getAttribute('_LAGE').getArray(), auf = kleid.liste.map(l => l.length < 1800), tuch = kleid.liste.map((l, i) => !auf[i] && Math.round(lagen[l[0]]) === 2), von = new Map(); kleid.liste.forEach((l, i) => l.forEach(e => von.set(e, i)));
assert(auf.filter(Boolean).length === 5 && tuch.filter(Boolean).length === 1, 'Zwei Träger, Bund, zwei Flicken und eine Schürze erwartet');
for (const q of proben) q.insel = q.art === 'Magd_Kleid_Feet' ? von.get(kleid.eins[q.e]) : -1;
// Ein Flicken ist ein flaches Kissen aus wenigen Dreiecken: Mit eigenen Normalen schattiert er fleckig, mit denen der Schürze darunter glatt.
kleid.liste.forEach((l, i) => { if (!auf[i] || Math.round(lagen[l[0]]) === 2) return; for (const e of new Set(l)) { const o = kleid.pos.subarray(3 * e, 3 * e + 3), s = [0, 0, 0]; for (const q of proben) if (tuch[q.insel] && Math.hypot(...q.o.map((v, k) => v - o[k])) < .025) for (let k = 0; k < 3; k++) s[k] += q.g * q.n[k]; const g = Math.hypot(...s); if (g > 0) for (let k = 0; k < 3; k++) kleid.N[3 * e + k] = s[k] / g; } });
const stoffsumme = kleid.liste.reduce((s, l) => s + l.length / 3, 0); zahl.Kleid = kleid.liste.map((l, i) => lege(kleid, l, Math.max(60, Math.round(5600 * l.length / 3 / stoffsumme)), ['Magd_Kleid_Feet'], .1, auf[i] || tuch[i] ? q => q.insel === i : q => !auf[q.insel], auf[i] ? .004 : 0)).reduce((a, b) => a + b);
const z = fern.pos.length / 3; assert(leer < .02 * z, `${leer} von ${z} Ecken ohne Farbe`); assert(fern.idx.length / 3 <= 9000, `${fern.idx.length / 3} Dreiecke`);
const puffer = wurzel.listBuffers()[0], stoff = doc.createMaterial('Fernfigur').setMetallicFactor(0).setRoughnessFactor(.92).setDoubleSided(true), feld = (art, w) => doc.createAccessor().setBuffer(puffer).setType(art).setArray(w), p = doc.createPrimitive();
p.setAttribute('POSITION', feld('VEC3', Float32Array.from(fern.pos))).setAttribute('NORMAL', feld('VEC3', Float32Array.from(fern.nor))).setAttribute('COLOR_0', feld('VEC4', Uint16Array.from(fern.far)).setNormalized(true)).setAttribute('JOINTS_0', feld('VEC4', Uint8Array.from(fern.gel))).setAttribute('WEIGHTS_0', feld('VEC4', Float32Array.from(fern.gew))).setIndices(feld('SCALAR', Uint16Array.from(fern.idx))).setMaterial(stoff);
const NAME = 'Fernfigur_Feet' /* `sohlenkontakt.ts` sucht die Endung */, netz = doc.createNode(NAME).setMesh(doc.createMesh(NAME).addPrimitive(p)).setSkin(huelle.getSkin());
(huelle.getParentNode() ?? wurzel.listScenes()[0]).addChild(netz);
for (const n of wurzel.listNodes()) if (n.getMesh() && n !== huelle && n !== netz) { n.getMesh().dispose(); n.dispose(); }
for (const n of wurzel.listNodes()) if (/^BL_|^Haar_|^Female_/.test(n.getName()) && !n.listChildren().length) n.dispose();
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(aus, doc);
console.log(`${aus}: ${fern.idx.length / 3} Dreiecke (${Object.entries(zahl).map(x => x.join(' ')).join(', ')}), ${z} Ecken, ${leer} leer, ${(statSync(aus).size / 1024).toFixed(0)} KB`);
