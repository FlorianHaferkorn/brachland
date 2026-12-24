// D755: Dichte Zweigkarten für die 13 Bäume der Felsmulde. Backt aus den acht Blattscans (island_tree_01, CC0) 16 Zweige mit
// je rund 130 spitzen Blättern (10 cm) und Normalen und setzt sie dorthin, wo im Scan die Blätter sitzen. Ohne Blender.
//   node tools/laubbueschel/zweigbacken.mjs [ausgabe.glb]
// Liest felsmulde-baeume.glb (Blattlagen, Blattscans) und felsmulde-bueschel.glb (Stämme, Äste, Baumlagen).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, prune, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const aus = process.argv[2] ?? 'public/bauten-ziel/felsmulde-zweige.glb';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const alt = await io.read('public/bauten-ziel/felsmulde-baeume.glb');
const doc = await io.read('public/bauten-ziel/felsmulde-bueschel.glb');

let saat = 7;
const zufall = () => { saat = (saat + 0x6D2B79F5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const zw = (a, b) => a + (b - a) * zufall();
const plus = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };

// --- Blattscans: zusammenhängende helle Flächen im Atlas
const blattbild = alt.getRoot().listTextures().find(t => t.getName().includes('leaves_diff'));
const scan = await sharp(blattbild.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const SB = scan.info.width, SH = scan.info.height, S = scan.data;
const marke = new Int32Array(SB * SH), blaetter = [];
for (let s = 0; s < SB * SH; s++) {
  if (marke[s] || S[3 * s] + S[3 * s + 1] + S[3 * s + 2] < 60) continue;
  const stapel = [s]; marke[s] = blaetter.length + 1; let x0 = SB, x1 = 0, y0 = SH, y1 = 0, n = 0;
  while (stapel.length) {
    const i = stapel.pop(), x = i % SB, y = (i / SB) | 0; n++;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    for (const [j, da] of [[i - 1, x > 0], [i + 1, x < SB - 1], [i - SB, y > 0], [i + SB, y < SH - 1]])
      if (da && !marke[j] && S[3 * j] + S[3 * j + 1] + S[3 * j + 2] >= 60) { marke[j] = marke[s]; stapel.push(j); }
  }
  blaetter.push({ x0, x1, y0, y1, n, nr: marke[s] });
}
const gut = blaetter.filter(b => b.n > 9000);
if (gut.length < 5) throw Error('Zu wenige Blattscans: ' + gut.length);

const mittelton = [0, 0, 0]; { let n = 0; for (let i = 0; i < SB * SH; i += 7) if (gut.some(b => b.nr === marke[i])) { n++; for (let d = 0; d < 3; d++) mittelton[d] += S[3 * i + d]; } for (let d = 0; d < 3; d++) mittelton[d] /= n; }

// --- Zweige zeichnen: 4 × 4 Kacheln, doppelt so fein gerechnet
const KACHEL = 512, FEIN = 2, K = KACHEL * FEIN, N = 4, KANTE = KACHEL * N;
const farbe = Buffer.alloc(KANTE * KANTE * 4), normale = Buffer.alloc(KANTE * KANTE * 3);
const BLATT = .165;           // Blattlänge je Kachelbreite: rund 10 cm
for (let k = 0; k < N * N; k++) {
  const rgb = new Float32Array(K * K * 3), nor = new Float32Array(K * K * 3), z = new Float32Array(K * K).fill(-9), da = new Uint8Array(K * K);
  const setze = (x, y, t, c, n) => {
    const px = Math.round(x * K), py = Math.round((1 - y) * K);
    if (px < 6 || py < 6 || px >= K - 6 || py >= K - 6) return;
    const i = py * K + px; if (t <= z[i]) return;
    z[i] = t; da[i] = 1; rgb.set(c, 3 * i); nor.set(n, 3 * i);
  };
  const ast = (von, bis, dick) => { for (let s = 0; s <= 700; s++) { const p = plus(von, plus(bis, von, -1), s / 700); for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
    if (q * q + r * r > 16) continue; const h = Math.sqrt(16 - q * q - r * r) / 4; setze(p[0] + q * dick / 8, p[1] + r * dick / 8, p[2] + h * dick, [58 + 24 * h, 47 + 20 * h, 30 + 12 * h], [q / 4, r / 4, h]); } } };
  const blatt = (fuss, achse, laenge) => {
    const b = gut[Math.floor(zufall() * gut.length)], hoch = b.y1 - b.y0, breit = b.x1 - b.x0;
    const seite = norm(kreuz(achse, norm([zw(-.5, .5), zw(-.2, .9), 1]))), auf = kreuz(seite, achse);
    const ton = zw(.55, 1.35), kruemmung = zw(.1, .5), falte = zw(.15, .4), schritte = Math.ceil(laenge * K * 1.7);
    // Umriss eiförmig-lanzettlich mit ausgezogener Spitze, Breite rund 42 % der Länge. Farbe und Adern kommen aus der Mitte des
    // Blattscans; dessen Flecken sind Herbstschäden und treten zur mittleren Blattfarbe zurück.
    for (let a = 0; a <= schritte; a++) for (let c = 0; c <= schritte * .6; c++) {
      const v = a / schritte, q = (c / (schritte * .6) - .5) * .5, halb = .235 * Math.sin(Math.PI * v ** .78) * (1 - .30 * v);
      if (Math.abs(q) > halb) continue;
      const sx = Math.round((b.x0 + b.x1) / 2 + q / .25 * breit * .26), sy = Math.round(b.y1 - (.22 + .52 * v) * hoch), si = sy * SB + sx;
      const f = [0, 1, 2].map(d => marke[si] === b.nr ? .45 * S[3 * si + d] + .55 * mittelton[d] : mittelton[d]);
      const ader = Math.abs(q) < .012 ? 1.18 : 1;
      const w = -kruemmung * v * v * .5 + falte * Math.abs(q);
      const p = plus(plus(plus(fuss, achse, v * laenge), seite, q * laenge), auf, w * laenge);
      let n = norm(plus(plus(auf, achse, kruemmung * v), seite, -falte * Math.sign(q)));
      const hinten = n[2] < 0; if (hinten) n = n.map(e => -e);
      const hell = ton * (hinten ? 1.08 : 1);
      setze(p[0], p[1], p[2], [f[0] * hell * ader, f[1] * hell * ader, f[2] * hell * ader * (hinten ? 1.15 : 1)], n);
    }
  };
  const stamm = [[zw(.44, .56), .03, 0], [zw(.40, .60), zw(.68, .78), zw(-.05, .05)]];
  ast(...stamm, .008);
  // Haupttrieb, wechselständige Seitentriebe, daran kurze Triebe mit zweizeilig gestellten Blättern. Jedes Blatt sitzt an Holz.
  const belaube = (von, bis, zahl) => {
    const r = norm(plus(bis, von, -1)), quer = norm(kreuz(r, [zw(-.3, .3), zw(-.3, .3), 1]));
    for (let q = 0; q <= zahl; q++) {
      const am = (q + .6) / (zahl + .6), s = q % 2 ? 1 : -1, spitze = q === zahl;
      blatt(plus(von, plus(bis, von, -1), am), norm(plus(plus(plus([0, 0, 0], r, spitze ? 1 : zw(.45, .8)), quer, spitze ? 0 : s * zw(.6, 1)), [0, 0, 1], zw(-.8, .8))), BLATT * zw(.7, 1.1) * (1 - .15 * am));
    }
  };
  const seiten = 9 + Math.floor(zufall() * 3);
  for (let t = 0; t < seiten; t++) {
    const f = .10 + .90 * t / (seiten - 1), von = plus(stamm[0], plus(stamm[1], stamm[0], -1), f), rechts = t % 2 ? 1 : -1, letzter = t === seiten - 1;
    const weite = zw(.26, .52) * (1 - .55 * Math.abs(f - .40));
    const bis = plus(von, norm([letzter ? zw(-.3, .3) : rechts * zw(.7, 1), zw(.05, .75), zw(-.4, .4)]), weite);
    ast(von, bis, .0045);
    belaube(plus(von, plus(bis, von, -1), .35), bis, 4);
    const r = norm(plus(bis, von, -1)), quer = norm(kreuz(r, [0, 0, 1]));
    for (let k2 = 0; k2 < 2; k2++) {
      const an = plus(von, plus(bis, von, -1), .28 + .34 * k2 + zw(-.05, .05)), s = k2 % 2 ? 1 : -1;
      const ende = plus(an, norm(plus(plus(r, quer, s * zw(.6, 1)), [0, 0, 1], zw(-.5, .5))), zw(.13, .23));
      ast(an, ende, .003); belaube(an, ende, 3);
    }
  }
  // Auf die Zielgröße mitteln, Rand mit Laubfarbe füllen
  const kx = (k % N) * KACHEL, ky = ((k / N) | 0) * KACHEL;
  for (let y = 0; y < KACHEL; y++) for (let x = 0; x < KACHEL; x++) {
    const f = [0, 0, 0], n = [0, 0, 0]; let m = 0;
    for (let j = 0; j < FEIN; j++) for (let i = 0; i < FEIN; i++) { const s = (y * FEIN + j) * K + x * FEIN + i; if (!da[s]) continue; m++; for (let d = 0; d < 3; d++) { f[d] += rgb[3 * s + d]; n[d] += nor[3 * s + d]; } }
    const o = (ky + y) * KANTE + kx + x, nn = m ? norm(n) : [0, 0, 1];
    for (let d = 0; d < 3; d++) { farbe[4 * o + d] = m ? Math.min(255, f[d] / m) : [78, 84, 34][d]; normale[3 * o + d] = 127.5 + 127.5 * nn[d]; }
    farbe[4 * o + 3] = 255 * m / FEIN ** 2;
  }
}
const deckung = farbe.reduce((s, v, i) => i % 4 === 3 && v > 127 ? s + 1 : s, 0) / KANTE ** 2;

// --- Karten setzen
const root = doc.getRoot(), puffer = root.listBuffers()[0];
const feld = (typ, daten) => doc.createAccessor().setBuffer(puffer).setType(typ).setArray(daten);
const farbtex = doc.createTexture('Zweige').setMimeType('image/webp').setImage(await sharp(farbe, { raw: { width: KANTE, height: KANTE, channels: 4 } }).webp({ quality: 84, alphaQuality: 90 }).toBuffer());
const normtex = doc.createTexture('Zweige-Normale').setMimeType('image/webp').setImage(await sharp(normale, { raw: { width: KANTE, height: KANTE, channels: 3 } }).resize(KANTE / 2).webp({ quality: 82 }).toBuffer());
const laub = doc.createMaterial('zweige-leaves').setMetallicFactor(0).setRoughnessFactor(.62).setAlphaMode('MASK').setAlphaCutoff(.45)
  .setDoubleSided(true).setBaseColorTexture(farbtex).setNormalTexture(normtex);
const lagen = alt.getRoot().listMeshes().map(m => {
  const p = m.listPrimitives().find(q => /leaves/.test(q.getMaterial().getName())), pos = p.getAttribute('POSITION'), ix = p.getIndices(), punkte = [];
  for (let i = 0; i < ix.getCount(); i += 6) { const c = [0, 0, 0]; for (let j = 0; j < 6; j++) { const e = pos.getElement(ix.getScalar(i + j), []); for (let d = 0; d < 3; d++) c[d] += e[d] / 6; } punkte.push(c); }
  return punkte;
});
const JE_KARTE = 13;          // Blattlagen des ausgedünnten Scans je Karte (rund 37 des Originals)
root.listMeshes().forEach((mesh, art) => {
  const P = lagen[art], anzahl = Math.round(P.length / JE_KARTE), mitte = [0, 1, 2].map(d => P.reduce((s, p) => s + p[d], 0) / P.length);
  let kern = Array.from({ length: anzahl }, (_, i) => P[Math.floor((i + .5) * P.length / anzahl)]);
  for (let lauf = 0; lauf < 7; lauf++) {
    const summe = kern.map(() => [0, 0, 0, 0]);
    for (const p of P) { let b = 0, bd = 9; for (let i = 0; i < kern.length; i++) { const d = (p[0] - kern[i][0]) ** 2 + (p[1] - kern[i][1]) ** 2 + (p[2] - kern[i][2]) ** 2; if (d < bd) { bd = d; b = i; } } for (let d = 0; d < 3; d++) summe[b][d] += p[d]; summe[b][3]++; }
    kern = kern.map((c, i) => summe[i][3] ? summe[i].slice(0, 3).map(v => v / summe[i][3]) : c);
  }
  const radius = kern.map(c => Math.hypot((c[0] - mitte[0]), (c[1] - mitte[1]) * 1.25, c[2] - mitte[2])), rand = [...radius].sort((a, b) => a - b)[Math.floor(.92 * anzahl)];
  const ecken = [], normalen = [], uvs = [], farben = [], indices = [];
  kern.forEach((c, i) => {
    const hinaus = norm(plus(c, mitte, -1)), auf = norm(plus(plus(hinaus, [0, .55, 0]), [zw(-.5, .5), zw(-.3, .3), zw(-.5, .5)]));
    const n0 = norm(plus([zw(-1, 1), zw(-.4, 1), zw(-1, 1)], hinaus, .6)), rechts = norm(kreuz(auf, n0)), n = norm(kreuz(rechts, auf));
    const g = zw(.05, .066), kachel = Math.floor(zufall() * N * N), u0 = (kachel % N) / N, v0 = ((kachel / N) | 0) / N, spiegel = zufall() < .5;
    // Beleuchtung über die gewölbte Krone: halb Kartenebene, halb nach aussen
    const licht = norm(plus(punkt(n, hinaus) < 0 ? n.map(v => -v) : n, hinaus, 1.1));
    const tief = Math.min(1, Math.max(0, radius[i] / rand)), dunkel = .5 + .5 * tief * tief, b = ecken.length / 3;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      ecken.push(...plus(plus(c, rechts, (x - .5) * 2 * g), auf, (y - .45) * 2 * g)); normalen.push(...licht);
      uvs.push(u0 + (spiegel ? 1 - x : x) / N, v0 + (1 - y) / N); farben.push(dunkel, dunkel, dunkel, 1);
    }
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  let holz = 0, vorher = 0;
  for (const p of mesh.listPrimitives()) {
    if (/leaves/.test(p.getMaterial().getName())) { p.dispose(); continue; }
    const ix = p.getIndices(); vorher += ix.getCount() / 3;
    if (/branches/.test(p.getMaterial().getName())) {   // Feine Äste liegen jetzt unter Laub
      const pos = p.getAttribute('POSITION'), f = new Float32Array(pos.getCount() * 3); for (let i = 0; i < pos.getCount(); i++) f.set(pos.getElement(i, []), 3 * i);
      const [neu] = MeshoptSimplifier.simplify(new Uint32Array(ix.getArray()), f, 3, 3 * Math.floor(ix.getCount() / 3 * .5), .02);
      p.setIndices(feld('SCALAR', neu)); compactPrimitive(p);
    }
    holz += p.getIndices().getCount() / 3;
  }
  mesh.addPrimitive(doc.createPrimitive().setAttribute('POSITION', feld('VEC3', new Float32Array(ecken))).setAttribute('NORMAL', feld('VEC3', new Float32Array(normalen)))
    .setAttribute('TEXCOORD_0', feld('VEC2', new Float32Array(uvs))).setAttribute('COLOR_0', feld('VEC4', new Float32Array(farben)))
    .setIndices(feld('SCALAR', new Uint32Array(indices))).setMaterial(laub));
  console.log(mesh.getName() || 'Baum ' + (art + 1), anzahl, 'Karten, Holz', vorher, '→', holz, 'Dreiecke');
});
await doc.transform(prune(), quantize({ quantizePosition: 14, quantizeTexcoord: 14 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: 'QUANTIZE' });
await io.write(aus, doc);
console.log('Deckung', deckung.toFixed(2), 'Blattscans', gut.length);
if (process.env.ATLAS) await sharp(farbe, { raw: { width: KANTE, height: KANTE, channels: 4 } }).flatten({ background: '#c83cc8' }).resize(1200).toFile(process.env.ATLAS);
