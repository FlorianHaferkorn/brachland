/**
 * D761: Spürfuchs als Marionette, neuer Körper auf dem geprüften Skelett. Reines Node.
 *   node tools/tiere/fuchsbau.mjs <ausgabe.glb>
 * Aus `assets/referenz/marionettenfuchs.glb` kommen nur Skelett, Clips und die Gewichte des alten Körpers (nächste Ecken).
 * Neu: Körper mit Kopf, Augen und Fellsträhnen; Haken, Rippenstränge, Konsolenpilze und Fäden als eigene Geometrie.
 * Netze: Fell, Geflecht, Glanz (Augen, Nase, Tropfen) und je eine Fernstufe von Fell und Geflecht. Vorbild ist g150-spuerfuchs-studie-06.
 */
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Vector3 } from 'three';
import { ell, fern, gewichtsfeld, glatt, kapsel, klemme, konsolenpilz, kugel, kurve, misch, mischF, netz, normiere, oberflaeche, rausch, schreibeNetze, setze, straehnen, strang, streu, vereine, verringere } from './formnetz.mjs';

const ziel = process.argv[2];
if (!ziel) throw Error('Aufruf: node tools/tiere/fuchsbau.mjs <ausgabe.glb>');
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const d = await io.read('assets/referenz/marionettenfuchs.glb'), wurzel = d.getRoot(), puffer = wurzel.listBuffers()[0];
const skin = wurzel.listSkins()[0], gelenke = skin.listJoints(), NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i]));
const G = Object.fromEntries(gelenke.map(g => [g.getName(), g.getWorldTranslation()]));
let lauf = 0; const wuerfel = () => streu(++lauf, 17, 5), zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Gewichte vom alten Körper: Umkreis der nächsten Ecken, nach Abstand gemittelt
const alt = [];
for (const k of wurzel.listNodes()) {
  if (!['Rost, Creme und Silber · Fell', 'Schwerer schwarzer Myzelfilz'].includes(k.getName())) continue;
  const p = k.getMesh().listPrimitives()[0], [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map(s => p.getAttribute(s));
  for (let i = 0; i < P.getCount(); i++) {
    const w = W.getElement(i, []), j = J.getElement(i, []);
    // Haken und Fäden führen ihre Teile unten selbst; der Körper soll ihnen nicht folgen.
    if (j.some((n, q) => w[q] > .02 && /^(Haken|Zugfaden)/.test(gelenke[n].getName()))) continue;
    alt.push({ p: P.getElement(i, []), j, w });
  }
}

const gewicht = gewichtsfeld(alt, .02, .25);

// ---- Körper
const LAUF = ['L', 'R'].map(s => ({
  v: [[G['Schulterblatt.' + s], G['Oberarm.' + s], .034, .031], [G['Oberarm.' + s], G['Unterarm.' + s], .029, .021], [G['Unterarm.' + s], G['Vordermittelfuss.' + s], .019, .0125], [G['Vordermittelfuss.' + s], G['Vorderzehen.' + s], .0125, .0135]],
  h: [[G['Oberschenkel.' + s], G['Unterschenkel.' + s], .05, .034], [G['Unterschenkel.' + s], G['Hintermittelfuss.' + s], .031, .0125], [G['Hintermittelfuss.' + s], G['Hinterzehen.' + s], .013, .0125]],
  pv: G['Vorderzehen.' + s], ph: G['Hinterzehen.' + s],
}));
function pfote(x, y, z, p) {
  let r = ell(x, y, z, [p[0], .0145, p[2] - .012], [.0165, .0135, .024]);
  for (const v of [-1, 1]) for (const [a, b] of [[.0045, .037], [.0125, .03]]) r = vereine(r, ell(x, y, z, [p[0] + a * v, .0105, p[2] - b], [.0056, .0085, .0115]), .004);
  return r;
}
const LUNTE = ['Lunte1', 'Lunte2', 'Lunte3', 'Lunte4', 'Lunte5'].map(n => G[n]).concat([[-.024, .068, .462]]), LUNTE_R = [.022, .034, .041, .039, .027, .008];
const AUGE = [.0255, .4165, -.3975], AUGE_R = .0088, NASE = [0, .3665, -.4865];
const RIPPEN = z => Math.pow(Math.abs(Math.cos(Math.PI * (z + .02) / .032)), 3);
function koerperform(x, y, z) {
  const ax = Math.abs(x); let r = 9;
  if (z > -.3 && z < .28) {
    r = ell(x, y, z, [0, .3, -.115], [.06, .082, .125]);
    r = vereine(r, ell(x, y, z, [0, .318, .03], [.045, .054, .14]), .05);
    r = vereine(r, ell(x, y, z, [0, .315, .12], [.053, .058, .085]), .04);
    // Ausgezehrt: Rippen, Flankengrube und Hüfthöcker zeichnen sich ab.
    if (z > -.17 && z < .07 && y > .23) r += .0045 * RIPPEN(z + (y - .3) * .25) * glatt(.02, .045, ax) * glatt(.07, .02, z) * glatt(.375, .34, y);
    r = vereine(r, ell(ax, y, z, [.036, .352, .105], [.02, .02, .03]), .025);
    for (const l of LAUF) {
      if (z < .02) for (const [a, b, p, q] of l.v) r = vereine(r, kapsel(x, y, z, a, b, p, q), y > .22 ? .03 : .01);
      if (z > 0) for (const [a, b, p, q] of l.h) r = vereine(r, kapsel(x, y, z, a, b, p, q), y > .24 ? .03 : .01);
      if (y < .07) r = vereine(vereine(r, pfote(x, y, z, l.pv), .008), pfote(x, y, z, l.ph), .008);
    }
  }
  if (z < -.12) {
    r = vereine(r, kapsel(x, y, z, [0, .325, -.175], [0, .392, -.305], .06, .043), .045);
    r = vereine(r, ell(x, y, z, [0, .415, -.352], [.04, .036, .05]), .03);
    r = vereine(r, ell(ax, y, z, [.027, .388, -.343], [.025, .027, .038]), .02);
    r = vereine(r, kapsel(x, y, z, [0, .397, -.392], [0, .371, -.474], .0245, .0128), .02);
    r = vereine(r, kapsel(x, y, z, [0, .371, -.385], [0, .3555, -.461], .0165, .0085), .006);
    r = vereine(r, ell(ax, y, z, [.009, .364, -.462], [.0085, .0085, .017]), .006);       // Lefzenpolster
    r = vereine(r, ell(ax, y, z, [.0215, .429, -.387], [.013, .0065, .017]), .01);        // Brauenwulst
    r = Math.max(r, -ell(ax, y, z, AUGE, [.0095, .0074, .0115]));
    r += .003 * Math.exp(-(((y - misch(.372, .3605, klemme((-.385 - z) / .08))) / .0022) ** 2)) * glatt(-.38, -.4, z);
  }
  if (z > .14) for (let i = 0; i < 5; i++) r = vereine(r, kapsel(x, y, z, LUNTE[i], LUNTE[i + 1], LUNTE_R[i], LUNTE_R[i + 1]), .018);
  return r;
}
const zottel = (x, y, z) => .0016 * rausch(x * 210, y * 120, z * 70) + .0022 * rausch(x * 70, y * 60, z * 40);
const haut = (x, y, z) => koerperform(x, y, z) + zottel(x, y, z) * (z < -.4 ? .35 : y < .1 ? .4 : 1);

/** 0 = Fell, 1 = vom Geflecht überwachsen. Kopf vorn, Brustmitte und Teile der Flanke bleiben frei. */
function befall(x, y, z) {
  let b = glatt(.31, .375, y) * glatt(-.37, -.27, z) * glatt(.3, .2, z);
  b = Math.max(b, glatt(.075, .03, Math.hypot(y - .335, (z + .13) * .8)), glatt(.075, .03, Math.hypot(y - .33, (z - .13) * .8)));
  return klemme(b * 1.15 + .35 * rausch(x * 26 + 3, y * 26, z * 26) - .05);
}
const FELL = { rost: [.25, .066, .015], dunkel: [.024, .015, .011], creme: [.42, .34, .25], filz: [.03, .0175, .012] };
function fellfarbe(x, y, z, n) {
  const ax = Math.abs(x), w = rausch(x * 60, y * 60, z * 60) * .5 + rausch(x * 170, y * 100, z * 60) * .5;
  let c = mischF(FELL.rost, [.115, .03, .01], klemme(.35 + .55 * w + .5 * glatt(.32, .38, y) * glatt(-.33, -.2, z)));
  const wange = z < -.3 ? glatt(.4, .378, y + .1 * Math.max(0, -.42 - z)) * glatt(.004, .016, ax + (y < .375 ? .02 : 0)) : 0;
  const brust = z >= -.3 ? glatt(-.13, -.18, z) * glatt(.36, .3, y) * glatt(.05, .02, ax) : 0;
  c = mischF(c, FELL.creme, klemme(Math.max(wange, brust, glatt(-.35, -.8, n[1]) * glatt(.2, .25, y) * .6, glatt(.375, .415, z)) + w * .16));
  const laeufe = z < .3 && z > -.3 ? glatt(.215, .12, y + w * .035) : 0;
  c = mischF(c, FELL.dunkel, Math.max(laeufe, z < -.3 ? glatt(.47, .5, y) * glatt(0, .3, n[2] + .3) : 0));
  if (z < -.3 && y > .455 && n[2] < -.35) c = mischF(c, FELL.creme, .45);
  // Dunkler Lidrand und Tränenstreif.
  const auge = Math.hypot(ax - AUGE[0], (y - AUGE[1]) * 1.35, (z - AUGE[2]) * .7); if (z < -.37) c = mischF(c, FELL.dunkel, Math.max(glatt(.0165, .0105, auge), .7 * glatt(.006, .002, Math.abs(ax - misch(.022, .011, klemme((-.4 - z) / .07)))) * glatt(-.4, -.41, z) * glatt(.38, .39, y)));
  c = mischF(c, FELL.filz, befall(x, y, z) * .92);
  let ao = 1; for (const r of [.006, .016, .035]) ao -= .27 * klemme((r - koerperform(x + n[0] * r, y + n[1] * r, z + n[2] * r)) / r);
  return c.map(v => klemme(v * klemme(ao, .3, 1) * (.88 + .24 * w)));
}
const { punkte, dreiecke } = oberflaeche(haut, [-.13, -.012, -.51], [.26, .56, 1], .0034);
const fell = verringere({ punkte, dreiecke }, haut, fellfarbe, gewicht, 10000);
console.log(`Körper: ${dreiecke.length / 3} → ${fell.idx.length / 3} Dreiecke`);

// ---- Ohren: gewölbte, spitz zulaufende Schalen; für das Raster des Körpers sind sie zu dünn
for (const f of [-1, 1]) {
  const U = 12, V = 12, ohr = NR[f < 0 ? 'Ohr.L' : 'Ohr.R'], achse = new Vector3(f * .22, 1, .07).normalize(), vorn = new Vector3(f * .42, .05, -1).addScaledVector(achse, -new Vector3(f * .42, .05, -1).dot(achse)).normalize(), quer = achse.clone().cross(vorn), fuss = new Vector3(f * .036, .436, -.345);
  for (const innen of [0, 1]) {
    const ab = fell.pos.length / 3;
    for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
      const t = v / V, w = misch(-1.9, 1.9, u / U), breit = (.0255 * Math.sin(Math.PI * misch(.36, 1, t ** 1.12)) ** .8 + .0004) * (innen ? .9 : 1);
      const p = fuss.clone().addScaledVector(achse, .096 * t - (innen ? .001 : 0)).addScaledVector(quer, Math.sin(w) * breit).addScaledVector(vorn, -Math.cos(w) * breit * .72 + .008 * (1 - t) + (innen ? .0016 : 0)); p.x += f * .006 * t * t;
      const n = quer.clone().multiplyScalar(Math.sin(w)).addScaledVector(vorn, -Math.cos(w)).addScaledVector(achse, .25).normalize(); if (innen) n.negate();
      const rand = glatt(1.35, 1.85, Math.abs(w)), faser = .8 + .4 * rausch(u * 2.3, v * .5, f * 3 + innen);
      const c = innen ? mischF(mischF([.17, .085, .06], FELL.creme, .75 * rand + .25 * glatt(.5, .1, t)), FELL.dunkel, .45 * glatt(.75, 1, t)) : mischF(FELL.rost, FELL.dunkel, glatt(.28, .62, t + .1 * faser));
      setze(fell, p.toArray(), n.toArray(), c.map(x => x * faser), normiere([[ohr, glatt(0, .25, t) + .001], [NR.Kopf, glatt(.25, 0, t)]]));
      if (u < U && v < V) { const q = ab + v * (U + 1) + u; fell.idx.push(...((innen ? 1 : 0) ? [q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2] : [q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1])); }
    }
  }
}

// ---- Fellsträhnen: nasse, zugespitzte Büschel entlang des Strichs, gleichmässig über die Fläche verteilt
straehnen(fell, 2950, {
  dicht: m => (m.z < -.385 || m.y > .458 ? 0 : m.y < .06 ? .15 : m.z > .2 ? 1.7 : m.z > -.24 && m.z < .17 && m.y > .25 ? .3 : m.z < -.3 ? (m.y > .44 ? .5 : 1.2) : 1),
  // Strich: am Rumpf nach hinten unten, an den Läufen abwärts, an der Lunte entlang ihrer Achse.
  strich: p => (p[2] > .2 ? [-.02, -.62, .55] : p[1] < .23 ? [0, -1, .25] : p[2] < -.3 ? [p[0] * 9, -.25, 1] : [p[0] * 2, -.5, 1]),
  lang: p => (p[2] > .2 ? [.03, .062] : p[1] < .16 ? [.008, .016] : p[2] < -.3 ? [.012, .024] : [.018, .042]),
  hub: p => (p[2] > .2 ? .42 : .26), tief: .0025,
  // Im Schritt sinkt die Lunte um gut 5 cm; ihre Spitzen brauchen diese Bodenfreiheit schon in Ruhe.
  boden: p => (p[2] > .2 ? .052 : -1),
}, wuerfel, gewicht);

// ---- Glanz: Augen und Nase
const glanz = netz();
const kopf = [[NR.Kopf, 0, 0, 0], [1, 0, 0, 0]];
for (const s of [-1, 1]) {
  // Trüber Bernstein: Der Wirt ist tot (G-150), das Auge bleibt matt und starr. Der Blick geht nach vorn aussen.
  const blick = new Vector3(.62 * s, .02, -.78).normalize();
  kugel(glanz, [AUGE[0] * s - .0012 * s, AUGE[1], AUGE[2] + .0005], [AUGE_R, AUGE_R, AUGE_R], n => { const c = n[0] * blick.x + n[1] * blick.y + n[2] * blick.z, spalt = Math.hypot((n[0] * blick.z - n[2] * blick.x) * 2.4, n[1] * 1.05); return spalt < .3 && c > 0 ? [.006, .005, .005] : c > .72 ? [.3, .15, .035] : [.02, .013, .01]; }, kopf, 16, 12);
}
kugel(glanz, NASE, [.0098, .0078, .0075], n => (n[2] < -.3 && Math.abs(Math.abs(n[0]) - .55) < .2 && Math.abs(n[1]) < .35 ? [.002, .002, .002] : [.014, .012, .012]), kopf);

// ---- Geflecht
const geflecht = netz();
const RINDE = { tief: [.009, .0055, .004], grat: [.082, .037, .021], hut: [.062, .024, .014], saum: [.27, .15, .08], falte: [.42, .32, .22], moos: [.085, .1, .014], perle: [.38, .27, .15] };
/** Hautstelle zu Längslage und Winkel um die Rumpfachse (0 = oben, positiv = rechts). */
function stelle(z, w, hoch = 0) {
  const cy = z < -.18 ? misch(.325, .395, klemme((-.18 - z) / .13)) : .305, r = [Math.sin(w), Math.cos(w)]; let a = .005, b = .13;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (koerperform(r[0] * m, cy + r[1] * m, z) < 0) a = m; else b = m; }
  return [r[0] * (a + hoch), cy + r[1] * (a + hoch), z];
}
const anKoerper = (_, p) => gewicht(p.x, p.y, p.z);

// Haken: aus Strängen gedrehte Stämme, die an Schulter und Becken austreten. Jeder Stamm folgt seinen vier Gelenken.
const HAKEN = ['Schulter', 'Becken'].map(n => ({ n, k: [1, 2, 3, 4].map(i => 'Haken' + n + i), wirt: n === 'Schulter' ? 'Brust' : 'Becken' }));
const spitzen = [], oben = [];
for (const h of HAKEN) {
  const g = h.k.map(n => G[n]), f = h.n === 'Schulter' ? -1 : 1, ansatz = [g[0][0] * .6, g[0][1] - .015, g[0][2] - .02 * f];
  const ende = [g[3][0] + .004, g[3][1] - .035, g[3][2] - .03 * f];
  const mitte = kurve([ansatz, g[0], [misch(g[0][0], g[1][0], .55), misch(g[0][1], g[1][1], .5), misch(g[0][2], g[1][2], .3)], g[1], [misch(g[1][0], g[2][0], .5), Math.max(g[1][1], g[2][1]) + .045, misch(g[1][2], g[2][2], .5)], g[2], g[3], ende], 34);
  const gew = s => { const q = klemme(s * 7 - 1, 0, 5.999), stufe = [0, .5, 1, 1.5, 2, 3, 3][Math.min(6, Math.floor(q))], naechst = [0, .5, 1, 1.5, 2, 3, 3][Math.min(6, Math.floor(q) + 1)], v = misch(stufe, naechst, q % 1), a = Math.floor(v), t = v - a, wirt = glatt(.2, .02, s); return normiere([[NR[h.wirt], wirt], [NR[h.k[a]], (1 - wirt) * (1 - t)], [NR[h.k[Math.min(3, a + 1)]], (1 - wirt) * t]]); };
  const dick = s => (misch(.027, .0095, glatt(0, .95, s)) + .02 * glatt(.2, .02, s)) * (s > .93 ? misch(1, .35, (s - .93) / .07) : 1);
  mitte.forEach((p, i) => { const s = i / 34, a = .011 * glatt(.1, .3, s) * glatt(1, .9, s); p[0] += a * 1.6 * rausch(i * .33, f * 7, 1); p[1] += a * rausch(i * .33, f * 7, 4); p[2] += a * rausch(i * .33, f * 7, 9); });
  for (let k = 0; k < 7; k++) {
    const w0 = k / 7 * Math.PI * 2, dreh = (k % 2 ? 9 : 5.5) * f, bahn = mitte.map((p, i) => { const s = i / (mitte.length - 1), t = new Vector3(...mitte[Math.min(mitte.length - 1, i + 1)]).sub(new Vector3(...mitte[Math.max(0, i - 1)])).normalize(), u = new Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), v = t.clone().cross(u), w = w0 + dreh * s, r = dick(s) * (.62 + .3 * rausch(k * 5, s * 9, f)); return new Vector3(...p).addScaledVector(u, Math.cos(w) * r).addScaledVector(v, Math.sin(w) * r).toArray(); });
    strang(geflecht, bahn, s => dick(s) * (.5 + .16 * rausch(k * 9, s * 14, 2)), gew, { seiten: 5 });
  }
  // Seitenhaken zweigen ab und krümmen sich nach unten.
  for (const [s, seit, lang] of [[.33, 1, .1], [.42, -1, .17], [.52, 1, .19], [.64, -1, .15], [.76, 1, .12], [.86, -1, .08]]) {
    const p = mitte[Math.round(s * 34)], q = [p[0] + seit * lang * .35, p[1] + .012, p[2] + f * lang * .45], r = [p[0] + seit * lang * .62, p[1] - lang * .35, p[2] + f * lang * .62], e = [p[0] + seit * lang * .5, p[1] - lang * .85, p[2] + f * lang * .35];
    for (let k = 0; k < 3; k++) { const w = k * 2.1; strang(geflecht, kurve([p, q, r, e], 11).map((x, i) => { const v = (.0045 + lang * .03) * (1 - i / 13); return [x[0] + Math.cos(w + i * .5) * v, x[1] + Math.sin(w + i * .5) * v, x[2] + Math.sin(w + i * .5 + 1) * v]; }), t => misch(.0062 + lang * .032, .0016, t), gew(s), { seiten: 4 }); }
    spitzen.push([e, gew(s)]); kurve([p, q, r, e], 8).slice(1, 7).forEach((x, i) => oben.push([x, gew(s), .009 * (1 - i / 9), f]));
  }
  spitzen.push([ende, gew(1)]);
  mitte.forEach((p, i) => { if (i > 9) oben.push([p, gew(i / 34), dick(i / 34), f]); });
}

// Wurzelstränge: Der Fuss jedes Hakens läuft in Stränge aus, die sich in Schulter, Hals und Hüfte graben.
for (const h of HAKEN) for (let i = 0; i < 12; i++) {
  const p0 = G[h.k[0]], f = h.n === 'Schulter' ? -1 : 1, w = i / 12 * Math.PI * 2, z1 = klemme(p0[2] + Math.cos(w) * zwischen(.08, .15), -.31, .19), w1 = Math.sin(w) * zwischen(.9, 1.9), wirt = normiere([[NR[h.wirt], .4], [NR[h.k[0]], .6]]);
  const oberhalb = [p0[0] + Math.sin(w) * .024, p0[1] + .055, p0[2] + Math.cos(w) * .024 + .012 * f], bahn = kurve([oberhalb, [misch(p0[0], stelle(z1, w1 * .3)[0], .35), p0[1] + .012, misch(p0[2], z1, .3)], stelle(misch(p0[2], z1, .6), w1 * .55, .006), stelle(z1, w1, .003)], 12);
  strang(geflecht, bahn, t => misch(.0135, .003, glatt(0, 1, t)), (t, p) => (t < .3 ? wirt : gewicht(p.x, p.y, p.z)), { seiten: 5 });
}
// Stränge auf dem Körper: Rippenbögen, Längsstränge über Rücken, Hals und Hüfte.
for (const s of [-1, 1]) {
  for (let i = 0; i < 9; i++) { const z = misch(-.175, .055, i / 8); strang(geflecht, Array.from({ length: 15 }, (_, k) => { const t = k / 14; return stelle(z + .035 * t - .02 * t * t + .004 * Math.sin(k * 1.7 + i), s * misch(.12, 2.5 + .2 * rausch(i, s, 1), t), .0055); }), t => misch(.0088, .0034, t) * (.85 + .3 * rausch(i * 3, t * 9, s)), anKoerper, { seiten: 5 }); }
  for (let i = 0; i < 24; i++) { const z0 = zwischen(-.33, -.06), z1 = zwischen(.02, .2), w0 = s * zwischen(.05, 1.7), w1 = s * zwischen(.1, 2.3), ph = zwischen(0, 6); strang(geflecht, Array.from({ length: 19 }, (_, k) => { const t = k / 18; return stelle(misch(z0, z1, t), misch(w0, w1, t) + .2 * Math.sin(t * 7 + ph), .0055); }), t => (i % 4 ? .0044 : .0082) * (.45 + .55 * Math.sin(Math.PI * klemme(t, .04, .96))) * zwischen(.9, 1.1), anKoerper, { seiten: 4 }); }
  // Um die Oberschenkel und Schultern gewickelt.
  for (const [a, b, r] of [['Oberschenkel', 'Unterschenkel', .046], ['Unterschenkel', 'Hintermittelfuss', .024], ['Oberarm', 'Unterarm', .029], ['Unterarm', 'Vordermittelfuss', .0195]]) for (let i = 0; i < 3; i++) {
    const seite = s < 0 ? '.L' : '.R', A = new Vector3(...G[a + seite]), D = new Vector3(...G[b + seite]).sub(A), t0 = D.clone().normalize(), u = new Vector3(1, 0, 0).addScaledVector(t0, -t0.x).normalize(), v = t0.clone().cross(u);
    strang(geflecht, Array.from({ length: 13 }, (_, k) => { const t = k / 12, w = t * 5.5 * s + i * 3.1; return A.clone().addScaledVector(D, .1 + t * .8).addScaledVector(u, Math.cos(w) * misch(r, r * .72, t)).addScaledVector(v, Math.sin(w) * misch(r, r * .72, t)).toArray(); }), t => .0036 * (1 - .5 * t), anKoerper, { seiten: 4 });
  }
}

const konsole = (m, aus, r, gew) => konsolenpilz(geflecht, RINDE, wuerfel, m, aus, r, gew);
for (const s of [-1, 1]) for (const [z, w, r, zahl] of [[-.125, .62, .088, 3], [-.215, .7, .05, 2], [.12, .66, .078, 3], [.15, 1.4, .046, 2], [-.325, .8, .034, 2]]) for (let i = 0; i < zahl; i++) {
  const p = stelle(z + .024 * i * (i % 2 ? 1 : -1), s * (w + i * .33), -.006), g = r * (1 - .2 * i); konsole(p, [s, 0, zwischen(-.45, .3)], g * (s < 0 ? 1.12 : .9), gewicht(...p));
}
for (let i = 0; i < 11; i++) { const [p, g, r, f] = oben[Math.floor((i + .5) / 11 * oben.length)], s = i % 2 ? 1 : -1; konsole([p[0] + s * r * .5, p[1] + r * .4, p[2]], [s, 0, zwischen(-.8, .8) * f], zwischen(.026, .046), g); }

// Zugfäden zwischen Haken und Körper laufen über ihre eigenen Gelenke, damit die Spannung sichtbar bleibt.
for (let i = 1; i <= 6; i++) { const k = Array.from({ length: 10 }, (_, j) => `Zugfaden${i}.${j + 1}`); strang(geflecht, k.map(n => G[n]), t => .0019 + .0006 * Math.sin(t * 31), s => normiere([[NR[k[Math.round(s * 9)]], 1]]), { seiten: 3, farbe: [.13, .062, .03] }); }
// Hängende Fäden mit Perlen, Moos auf den Oberseiten.
const perle = (p, r, g, farbe) => { const ab = geflecht.pos.length / 3; for (const n of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) setze(geflecht, p.map((v, k) => v + n[k] * r), n, farbe, g); for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]]) geflecht.idx.push(ab + a, ab + c, ab + b); };
for (let i = 0; i < 92; i++) {
  let p, g, l;
  if (i < 74) { const o = oben[Math.floor(wuerfel() * oben.length)]; p = [o[0][0] + zwischen(-1, 1) * o[2] * .7, o[0][1] - o[2] * .5, o[0][2]]; g = o[1]; l = zwischen(.03, .14); }
  else { const s = i % 2 ? 1 : -1; p = stelle(zwischen(-.22, .16), s * zwischen(1.9, 2.8), .001); g = gewicht(...p); l = zwischen(.018, .05); }
  strang(geflecht, [p, [p[0] + zwischen(-.004, .004), p[1] - l * .5, p[2] + zwischen(-.004, .004)], [p[0] + zwischen(-.006, .006), p[1] - l, p[2] + zwischen(-.006, .006)]], t => .0012 * (1.15 - t * .6), g, { seiten: 3, farbe: i % 3 ? [.09, .05, .026] : RINDE.moos }); if (i % 2) perle([p[0], p[1] - l, p[2]], .0026, g, RINDE.perle);
}
// Fransen: dünne, nasse Zotteln, die überall aus dem Geflecht hängen und die Kontur aufreissen.
for (let i = 0; i < 1500; i++) {
  let p, g, l, aus; const wo = i % 7;
  if (wo < 3) { const o = oben[Math.floor(wuerfel() * oben.length)], w = zwischen(-2.6, 2.6); aus = [Math.sin(w), Math.cos(w), zwischen(-.5, .5)]; p = o[0].map((v, k) => v + aus[k] * o[2] * .9); g = o[1]; l = zwischen(.012, .034); }
  else { const w = (i % 2 ? 1 : -1) * (wo < 6 ? zwischen(.3, 2) : zwischen(2, 3)); p = stelle(zwischen(-.3, .19), w, .002); g = gewicht(...p); aus = [Math.sin(w), Math.cos(w) * .5, .6]; l = zwischen(.014, .042); }
  const b = zwischen(.0009, .0019), a = zwischen(0, 3.1), x = Math.cos(a) * b, z = Math.sin(a) * b, f = mischF(RINDE.tief, RINDE.grat, wuerfel() * .9), n = new Vector3(...aus).normalize().toArray();
  const A = setze(geflecht, [p[0] + x, p[1], p[2] + z], n, f, g), B = setze(geflecht, [p[0] - x, p[1], p[2] - z], n, f, g), C = setze(geflecht, [p[0] + n[0] * l * .55, p[1] + n[1] * l * .3 - l * .75, p[2] + n[2] * l * .4], n, f, g); geflecht.idx.push(A, B, C);
}
for (let i = 0; i < 70; i++) { const o = oben[Math.floor(wuerfel() * oben.length)], w = zwischen(-1, 1); perle([o[0][0] + w * o[2], o[0][1] + o[2] * 1.05 + zwischen(0, .008), o[0][2] + zwischen(-.01, .01)], zwischen(.0016, .0032), o[1], RINDE.perle); }
for (let i = 0; i < 330; i++) {
  let p, g; if (i < 220) { const o = oben[Math.floor(wuerfel() ** 1.4 * oben.length)], w = zwischen(-1.2, 1.2); p = [o[0][0] + Math.sin(w) * o[2] * 1.05, o[0][1] + Math.cos(w) * o[2] * 1.05, o[0][2]]; g = o[1]; } else { p = stelle(zwischen(-.27, .17), zwischen(-.7, .7), .004); g = gewicht(...p); }
  const l = zwischen(.005, .012), a = zwischen(0, 6.3), x = Math.cos(a) * .0022, z = Math.sin(a) * .0022, f = RINDE.moos.map(v => v * zwischen(.6, 1.7));
  const A = setze(geflecht, [p[0] + x, p[1], p[2] + z], [0, 1, 0], f.map(v => v * .5), g), B = setze(geflecht, [p[0] - x, p[1], p[2] - z], [0, 1, 0], f.map(v => v * .5), g), C = setze(geflecht, [p[0] + z * 2, p[1] + l, p[2] - x * 2], [0, 1, 0], f, g); geflecht.idx.push(A, B, C);
}

// ---- Datei: alte Netze raus, neue an dasselbe Skelett
const elter = wurzel.listNodes().find(k => k.getName() === 'Spuerfuchs');
for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); }
const summe = schreibeNetze(d, elter, skin, [['Fell', fell, .72, true], ['Geflecht', geflecht, .46, true], ['Glanz', glanz, .16, false], ['Fell_fern', fern(fell, 3000), .72, true], ['Geflecht_fern', fern(geflecht, 4300), .46, true]]);
await d.transform(prune({ keepLeaves: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d);
console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
