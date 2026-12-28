/**
 * BRACHLAND — Fernmodell zu einer feinen Figur (D920)
 *
 *   node tools/fernfigur.mjs <fein.glb> <fern.glb> [Hautwert] [Haarfarbe] [Kleidfarbe]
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

const [ein, aus, hautwert = '.28', haarfarbe = '#252223', kleidfarbe] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ein); await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
const wurzel = doc.getRoot(), knoten = name => wurzel.listNodes().find(n => n.getName() === name && n.getMesh());
const huelle = knoten('Schattenhuelle'); assert(huelle, 'Keine Schattenhülle');

const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, LUM = [.2126, .7152, .0722], hell = f => f[0] * LUM[0] + f[1] * LUM[1] + f[2] * LUM[2];
const farbe = c => new THREE.Color(c).toArray(), haut = new THREE.Color('#e8bda0').lerp(new THREE.Color('#4e3224'), Number(hautwert)).toArray(), haar = farbe(haarfarbe); haar[1] *= 1 - .16 * Math.max(0, 1 - haar[2] / Math.max(haar[0], .001)); // D1229: Farbstoff schluckt Grün, wie im Haarmaterial in held.ts
const MITTEL = .22, AUSGLEICH = [1, 1.28, 1.42] /* wie `HAUT_AUSGLEICH` in held.ts (D925) */, klemme = (v, a, b) => Math.min(b, Math.max(a, v));
/** Hautton wie im Kopfatlas: Zeichnung der Vorlage bleibt, Helligkeit kommt vom gewählten Ton. */
function hautton(f) {
  const l = hell(f), z = [1.7, .85, .46], ton = haut.map((h, k) => h * (.2 + .8 * klemme(f[k] / Math.max(l, .015) / z[k], 0, 3)) * AUSGLEICH[k]), n = hell(haut) / Math.max(hell(ton), .001), m = klemme(l / MITTEL, .04, 1.8);
  return ton.map(t => t * n * m);
}
/**
 * D1342: dunkle Stoffe und Kleiderfarbe wie im Schattierer von `src/spieler/lagenstoff.ts` (dieselben Zahlen, `tests/bewohnerfein.test.ts` vergleicht sie). Das Fernmodell hat keinen eigenen
 * Schattierer: Der Zuschlag aufs Umgebungslicht steckt deshalb zur Hälfte in der Farbe, das entspricht halb Sonne, halb Himmel.
 */
const STOFFLICHT = { boden: .026, himmel: .55, dunkel: .035, hell: .13 }, OBERTEIL = Object.entries({ magd: [0, 1], alte: [0, 1], bursche: [0], wirt: [0], foerster: [3], schmiedin: [0] }).find(([n]) => ein.includes(n))?.[1] ?? [];
function stoffton(f, lage) {
  let m = Math.max(hell(f), .0005), aus = f;
  if (kleidfarbe && OBERTEIL.includes(lage)) { const k = farbe(kleidfarbe), w = hell(k), heller = klemme((w / m) ** .35, .7, 1.4); aus = f.map((v, i) => v * (.3 + .7 * klemme(k[i] * (m / w) / Math.max(v, .0005), .3, 3)) * heller); m = hell(aus); }
  const heb = Math.min(4, Math.sqrt(1 + (STOFFLICHT.boden / m) ** 2)), x = klemme((m * heb - STOFFLICHT.dunkel) / (STOFFLICHT.hell - STOFFLICHT.dunkel), 0, 1);
  return aus.map(v => v * heb * (1 + .5 * STOFFLICHT.himmel * (1 - x * x * (3 - 2 * x))));
}
const bild = async (t, w, h) => { const { data, info } = await sharp(Buffer.from(t.getImage())).resize(w, h, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return (u, v) => { const x = klemme(Math.floor((u - Math.floor(u)) * info.width), 0, info.width - 1), y = klemme(Math.floor((v - Math.floor(v)) * info.height), 0, info.height - 1), i = 4 * (y * info.width + x); return [linear(data[i]), linear(data[i + 1]), linear(data[i + 2]), data[i + 3] / 255]; }; };

// Proben: jedes sichtbare Dreieck mit Ort, Richtung, Fläche und Farbe
const proben = [];
/** Netz der Kleidung: Magd `Magd_Kleid_Feet`, die übrigen Bewohner tragen dieselbe Endung (D929). */
const KLEID = wurzel.listNodes().find(n => n.getMesh() && /_Feet$/.test(n.getName()))?.getName(); assert(KLEID, 'Kein Kleidernetz'); const MAGD = /magd/.test(ein);
/** Bewohner (D929): Haarton nah gegen fern im Browserbild gemessen, Kartenhaar verschattet sich selbst; `aussen` = Stofflagen, die 3 mm vorrücken, damit beim Vereinfachen nichts durchsticht. */
const FERNART = Object.entries({ bursche: { haar: .62, aussen: [4] }, wirt: { haar: .78, aussen: [3, 4] }, alte: { haar: 1.1, aussen: [0, 1] }, foerster: { haar: .78, aussen: [3, 4] }, schmiedin: { haar: 1, aussen: [2] } }).find(([n]) => ein.includes(n))?.[1] ?? { haar: 1, aussen: [] };
for (const name of ['Kopf', 'Haar_Long', KLEID]) {
  let p = knoten(name).getMesh().listPrimitives()[0], a = s => p.getAttribute(s), pos = a('POSITION').getArray(), nor = a('NORMAL').getArray(), uv = a('TEXCOORD_0').getArray(), far = a('COLOR_0'), lage = a('_LAGE')?.getArray(), idx = p.getIndices().getArray(), t = p.getMaterial().getBaseColorTexture();
  if (name === 'Haar_Long') { let hoch = 0; for (let i = 1; i < pos.length; i += 3) hoch = Math.max(hoch, pos[i]); const braue = i => Math.abs(pos[3 * i]) < .06 && pos[3 * i + 2] < -.05 && pos[3 * i + 1] < hoch - .085, neu = []; for (let i = 0; i < idx.length; i += 3) if (!braue(idx[i])) neu.push(idx[i], idx[i + 1], idx[i + 2]); if (neu.length < idx.length) { console.log('Ohne Brauenhaare', (idx.length - neu.length) / 3); idx = Uint32Array.from(neu); p.getIndices().setArray(idx); } } // Die Braue zeichnet in der Ferne das Kopfbild; Karten wurden dort zu Lappen über den Augen (D1227).
  let lese; if (lage) { const [b, h] = t.getSize(), n = h / b, mittel = await bild(t, 1, n); lese = (u, v, l) => mittel(0, (Math.floor(l + .5) + .5) / n); } else lese = await bild(t, name === 'Kopf' ? 512 : 256, 512);
  const f = [];
  for (let i = 0; i < idx.length; i += 3) {
    const e = [idx[i], idx[i + 1], idx[i + 2]], m = (feld, g, k) => (feld[g * e[0] + k] + feld[g * e[1] + k] + feld[g * e[2] + k]) / 3;
    const u = [0, 1, 2].map(k => pos[3 * e[1] + k] - pos[3 * e[0] + k]), w = [0, 1, 2].map(k => pos[3 * e[2] + k] - pos[3 * e[0] + k]);
    const flaeche = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2, b = lese(m(uv, 2, 0), m(uv, 2, 1), lage?.[e[0]]), c = [1, 1, 1, 1];
    if (far) { c.fill(0); for (const q of e) far.getElement(q, f).forEach((v, k) => { c[k] += v / 3; }); if (f.length < 4) c[3] = 1; }
    let ton = b.slice(0, 3); if (name === 'Haar_Long') { if (b[3] < .2) continue; ton = ton.map((v, k) => v * haar[k] * 4.3 * FERNART.haar * c[k]); } else if (name === 'Kopf') ton = (c[3] > .75 ? hautton(ton) : c[3] > .25 ? ton : [...haar]).map((v, k) => v * c[k]); else ton = stoffton(ton.map((v, k) => v * c[k]), Math.floor((lage?.[e[0]] ?? 0) + .5));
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
/** D1227: Am umgeschlagenen Saum behält das Verringern mal die vordere, mal die hintere Lage. Ecken der hinteren zeigen in den Körper, nehmen dunkle Farbe von innen und standen als schwarze Flecken auf Hemd und Weste. Am Rumpf zeigt Stoff vom Körper weg. */
const amRumpf = (o, arten) => !MAGD && arten[0] === KLEID && Math.abs(o[0]) < .17 && o[1] > 1, weg = (o, n) => n[0] * o[0] + n[1] * Math.max(0, o[1] - 1.3) + n[2] * (o[2] - .02), aussen = (o, n, arten) => amRumpf(o, arten) && weg(o, n) < 0 ? n.map(v => -v) : n;
const fern = { pos: [], nor: [], far: [], gel: [], gew: [], idx: [] }, f4 = []; let leer = 0, gedreht = 0;
/** Ein Teil auf `soll` Dreiecke. `farbmass` wiegt die geglättete Farbe gegen die Form; zu viel davon verzieht den Umriss. */
function lege({ q, pos, N }, dreiecke, soll, arten, farbmass, nimm, hoch = 0) {
  const ecken = [...new Set(dreiecke)], C = new Float32Array(pos.length); for (const i of ecken) { const c = farbeAn([...pos.subarray(3 * i, 3 * i + 3)], [...N.subarray(3 * i, 3 * i + 3)], arten, .01, nimm) ?? [.1, .1, .1]; for (let k = 0; k < 3; k++) C[3 * i + k] = Math.sqrt(c[k]); }
  let [aus] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(dreiecke), pos, 3, C, 3, [farbmass, farbmass, farbmass], null, soll * 3, .12, []);
  if (aus.length > soll * 3.6) [aus] = MeshoptSimplifier.simplifySloppy(aus, pos, 3, null, soll * 3, .2);
  assert(aus.length > soll * 1.2, `Teil fast leer: ${aus.length / 3} von ${soll} Dreiecken`);
  const neu = new Map(), G = q.getAttribute('JOINTS_0'), W = q.getAttribute('WEIGHTS_0');
  for (const i of aus) {
    if (!neu.has(i)) {
      const o = [...pos.subarray(3 * i, 3 * i + 3)], n = aussen(o, [...N.subarray(3 * i, 3 * i + 3)], arten), c = farbeAn(o, n, arten, .009, nimm); if (!c) leer++;
      neu.set(i, fern.pos.length / 3); fern.pos.push(...o.map((v, k) => v + hoch * n[k])); fern.nor.push(...n); fern.far.push(...(c ?? [.05, .045, .04]).map(v => Math.round(65535 * klemme(v, 0, 1))), 65535); fern.gel.push(...G.getElement(i, f4)); fern.gew.push(...W.getElement(i, f4));
    }
    fern.idx.push(neu.get(i));
  }
  for (let t = fern.idx.length - aus.length; t < fern.idx.length; t += 3) { // Umlauf dort ebenso, der beidseitige Werkstoff dreht sonst die Richtung um.
    const e = fern.idx.slice(t, t + 3), P = e.map(i => fern.pos.slice(3 * i, 3 * i + 3)), m = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3), u = P[1].map((v, k) => v - P[0][k]), w = P[2].map((v, k) => v - P[0][k]);
    if (amRumpf(m, arten) && weg(m, [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]) < 0) { fern.idx[t + 1] = e[2]; fern.idx[t + 2] = e[1]; gedreht++; }
  }
  return aus.length / 3;
}
/** Kurzhaar besteht nur aus Karten, eine Kappe darunter fehlt (D929). Für die Ferne wächst die Kopfhaut auf die Höhe der Karten darüber und trägt deren Farbe. */
function haarhaube({ q, pos, N }, dreiecke) {
  const P = proben.filter(s => s.art === 'Haar_Long'), ecken = [...new Set(dreiecke)].filter(i => pos[3 * i + 1] > 1.55), hoch = new Map(), nachbar = new Map(ecken.map(i => [i, new Set()]));
  for (const i of ecken) {
    const o = pos.subarray(3 * i, 3 * i + 3), n = N.subarray(3 * i, 3 * i + 3), H = [];
    for (const s of P) { const a = s.o[0] - o[0], b = s.o[1] - o[1], c = s.o[2] - o[2], t = a * n[0] + b * n[1] + c * n[2]; if (t < -.004 || t > .045 || a * a + b * b + c * c - t * t > 8.1e-5) continue; H.push(t); }
    hoch.set(i, H.length > 2 ? Math.max(0, H.sort((x, y) => x - y)[Math.floor(.8 * H.length)]) : 0);
  }
  for (let t = 0; t < dreiecke.length; t += 3) for (let k = 0; k < 3; k++) { const a = dreiecke[t + k], b = dreiecke[t + (k + 1) % 3]; if (hoch.has(a) && hoch.has(b)) { nachbar.get(a).add(b); nachbar.get(b).add(a); } }
  for (let r = 0; r < 4; r++) for (const [i, h] of [...hoch]) { const M = [...nachbar.get(i)]; if (M.length) hoch.set(i, .5 * h + .5 * M.reduce((s, j) => s + hoch.get(j), 0) / M.length); }
  // D1228: Haarkarten fallen über das Ohr. Die Haube wuchs dort mit und hing als dunkler Klumpen an der Muschel.
  const oben = ecken.reduce((m, i) => Math.max(m, pos[3 * i + 1]), 0); for (const i of ecken) { const [x, y, w] = pos.subarray(3 * i, 3 * i + 3); if (Math.abs(x) > .062 && y < oben - .1 && y > oben - .18 && w > 0 && w < .055) hoch.set(i, 0); }
  const neu = Float32Array.from(pos); for (const [i, h] of hoch) for (let k = 0; k < 3; k++) neu[3 * i + k] += N[3 * i + k] * h;
  const F = []; for (let t = 0; t < dreiecke.length; t += 3) { const e = dreiecke.slice(t, t + 3); if (e.every(i => hoch.get(i) > .0012)) F.push(...e); }
  assert(F.length > 2000, 'Haube zu klein: ' + F.length / 3); return [{ q, pos: neu, N }, F];
}
const zahl = {};
if (MAGD) {
  const kopf = inseln('Kopf', l => l.length > 6000), haarteile = inseln('Haar_Long', l => l.length > 4000), kleid = inseln(KLEID, l => l.length > 900);
  assert(kopf.liste.length === 3 && haarteile.liste.length === 2, `Kopf, zwei Hände, Haarkappe und Knoten erwartet, gefunden ${kopf.liste.length} und ${haarteile.liste.length}`);
  Object.assign(zahl, { Kopf: lege(kopf, kopf.liste[0], 1500, ['Kopf'], .15), Haende: lege(kopf, kopf.liste[1], 480, ['Kopf'], 0) + lege(kopf, kopf.liste[2], 480, ['Kopf'], 0), Haar: haarteile.liste.map(l => lege(haarteile, l, 220, ['Haar_Long'], 0)).reduce((a, b) => a + b) });
  // Schürze, Träger, Bund und Flicken liegen aussen und haben klare Ränder. Mit den Nachbarn gemischt verblassten die Träger im Braun der Jacke und sprangen beim Wechsel hell heraus.
  // Sie nehmen nur ihre eigene Farbe, die Kleidung darunter nimmt die der aufgesetzten Teile nicht. Diese liegen 4 mm höher, damit das vereinfachte Tuch nicht durchsticht.
  const lagen = kleid.q.getAttribute('_LAGE').getArray(), auf = kleid.liste.map(l => l.length < 1800), tuch = kleid.liste.map((l, i) => !auf[i] && Math.round(lagen[l[0]]) === 2), von = new Map(); kleid.liste.forEach((l, i) => l.forEach(e => von.set(e, i)));
  assert(auf.filter(Boolean).length === 5 && tuch.filter(Boolean).length === 1, 'Zwei Träger, Bund, zwei Flicken und eine Schürze erwartet');
  for (const q of proben) q.insel = q.art === KLEID ? von.get(kleid.eins[q.e]) : -1;
  // Ein Flicken ist ein flaches Kissen aus wenigen Dreiecken: Mit eigenen Normalen schattiert er fleckig, mit denen der Schürze darunter glatt.
  kleid.liste.forEach((l, i) => { if (!auf[i] || Math.round(lagen[l[0]]) === 2) return; for (const e of new Set(l)) { const o = kleid.pos.subarray(3 * e, 3 * e + 3), s = [0, 0, 0]; for (const q of proben) if (tuch[q.insel] && Math.hypot(...q.o.map((v, k) => v - o[k])) < .025) for (let k = 0; k < 3; k++) s[k] += q.g * q.n[k]; const g = Math.hypot(...s); if (g > 0) for (let k = 0; k < 3; k++) kleid.N[3 * e + k] = s[k] / g; } });
  const stoffsumme = kleid.liste.reduce((s, l) => s + l.length / 3, 0); zahl.Kleid = kleid.liste.map((l, i) => lege(kleid, l, Math.max(60, Math.round(5600 * l.length / 3 / stoffsumme)), [KLEID], .1, auf[i] || tuch[i] ? q => q.insel === i : q => !auf[q.insel], auf[i] ? .004 : 0)).reduce((a, b) => a + b);
} else {
  // Übrige Bewohner (D929): Kopf und Hände wie oben, das Haar als ein Stück. Die Kleidung geht nach Stofflagen, jede nimmt nur die eigene Farbe:
  // Gemischt verblasst der helle Kragen im Hemd daneben. Knöpfe, Stiche und Senkel (unter 300 Dreiecken) sind aus der Ferne nicht zu sehen und entfallen.
  const kopf = inseln('Kopf', l => l.length > 300), haar = inseln('Haar_Long', l => l.length > 1000 /* nur Kappe und Knoten; mit den Karten zusammen vereinfacht blieben Fetzen übrig (D1228) */), kleid = inseln(KLEID, l => l.length > 900);
  // Hände (beim Burschen mit Unterarm) liegen in der Bindepose weit aussen, der Rest gehört zum Kopf: erst das Gesicht, dazu die Haut im offenen Kragen der Männer.
  const seite = l => l.reduce((s, e) => s + kopf.pos[3 * e], 0) / l.length, hand = v => kopf.liste.filter(l => seite(l) * v > .4).flat(), mitte = kopf.liste.filter(l => Math.abs(seite(l)) <= .4).sort((x, y) => y.length - x.length), brust = mitte.slice(1).filter(l => l.length > 3000).flat();
  assert(mitte[0].length > 6000 && hand(1).length > 1500 && hand(-1).length > 1500, `Kopf und zwei Hände erwartet, gefunden ${kopf.liste.map(l => l.length + ' bei x ' + seite(l).toFixed(2)).join(', ')}`);
  zahl.Kopf = lege(kopf, mitte[0], 1500, ['Kopf'], .15) + (brust.length ? lege(kopf, brust, 160, ['Kopf'], .1) : 0); zahl.Haende = lege(kopf, hand(1), 480, ['Kopf'], 0) + lege(kopf, hand(-1), 480, ['Kopf'], 0); zahl.Haar = haar.liste.length ? haar.liste.map(l => lege(haar, l, 230, ['Haar_Long'], 0)).reduce((a, b) => a + b) : lege(...haarhaube(kopf, mitte[0]), 460, ['Haar_Long'], 0);
  const lagen = kleid.q.getAttribute('_LAGE').getArray(), je = new Map(); for (const q of proben) q.lage = q.art === KLEID ? Math.floor(lagen[q.e]) : -1; for (const l of kleid.liste) { const s = Math.floor(lagen[l[0]]); je.set(s, [...(je.get(s) ?? []), ...l]); }
  const summe = [...je.values()].reduce((s, l) => s + l.length / 3, 0); zahl.Kleid = 0; for (const [s, l] of je) zahl.Kleid += lege(kleid, l, Math.max(160, Math.round(5400 * l.length / 3 / summe)), [KLEID], .1, q => q.lage === s, FERNART.aussen.includes(s) ? .003 : 0);
}
const z = fern.pos.length / 3; assert(leer < .02 * z, `${leer} von ${z} Ecken ohne Farbe`); assert(fern.idx.length / 3 <= 9000, `${fern.idx.length / 3} Dreiecke`);
const puffer = wurzel.listBuffers()[0], stoff = doc.createMaterial('Fernfigur').setMetallicFactor(0).setRoughnessFactor(.92).setDoubleSided(true), feld = (art, w) => doc.createAccessor().setBuffer(puffer).setType(art).setArray(w), p = doc.createPrimitive();
p.setAttribute('POSITION', feld('VEC3', Float32Array.from(fern.pos))).setAttribute('NORMAL', feld('VEC3', Float32Array.from(fern.nor))).setAttribute('COLOR_0', feld('VEC4', Uint16Array.from(fern.far)).setNormalized(true)).setAttribute('JOINTS_0', feld('VEC4', Uint8Array.from(fern.gel))).setAttribute('WEIGHTS_0', feld('VEC4', Float32Array.from(fern.gew))).setIndices(feld('SCALAR', Uint16Array.from(fern.idx))).setMaterial(stoff);
const NAME = 'Fernfigur_Feet' /* `sohlenkontakt.ts` sucht die Endung */, netz = doc.createNode(NAME).setMesh(doc.createMesh(NAME).addPrimitive(p)).setSkin(huelle.getSkin()).setExtras(huelle.getExtras() /* D1405: eigener Körperbau */);
(huelle.getParentNode() ?? wurzel.listScenes()[0]).addChild(netz);
for (const n of wurzel.listNodes()) if (n.getMesh() && n !== huelle && n !== netz) { n.getMesh().dispose(); n.dispose(); }
for (const n of wurzel.listNodes()) if (/^BL_|^Haar_|^Female_/.test(n.getName()) && !n.listChildren().length) n.dispose();
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(aus, doc);
console.log(`${aus}: ${fern.idx.length / 3} Dreiecke (${Object.entries(zahl).map(x => x.join(' ')).join(', ')}), ${z} Ecken, ${leer} leer, ${gedreht} gewendet, ${(statSync(aus).size / 1024).toFixed(0)} KB`);
