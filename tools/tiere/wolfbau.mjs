/**
 * D764: K7-Wolf, neuer Körper auf dem vorhandenen Skelett. Reines Node.
 *   node tools/tiere/wolfbau.mjs <ausgabe.glb>
 * Aus `public/creatures/kampf/k7-wolf.glb` kommen Skelett, sieben Clips und die Gewichte des alten Körpers. Neu: Körper, Fell,
 * Klemmrippen des Rückenmoduls und der Befall an der linken Schulter als eigenes Netz (ein gereinigter Wolf trägt ihn nicht).
 * Vorbild ist g150-k7-studie-01. Alle Masse in Metern, Blick nach −Z, Sohlen auf y = 0.
 */
import { stat } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, quantize, reorder, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { ell, fern, gewichtsfeld, glatt, kapsel, klemme, konsolenpilz, kugel, kurve, misch, mischF, netz, normiere, oberflaeche, rausch, schreibeNetze, setze, straehnen, strang, streu, vereine, verringere } from './formnetz.mjs';

const ziel = process.argv[2];
if (!ziel) throw Error('Aufruf: node tools/tiere/wolfbau.mjs <ausgabe.glb>');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const d = await io.read('public/creatures/kampf/k7-wolf.glb'), wurzel = d.getRoot();
const skin = wurzel.listSkins()[0], gelenke = skin.listJoints(), NR = Object.fromEntries(gelenke.map((g, i) => [g.getName(), i]));
let lauf = 0; const wuerfel = () => streu(++lauf, 29, 11), zwischen = (a, b) => misch(a, b, wuerfel());

// ---- Alter Körper in Weltmassen; danach bindet das Skelett direkt in Metern
const welt = gelenke.map(g => new Matrix4().fromArray(g.getWorldMatrix())), bindung = skin.getInverseBindMatrices(), alt = [], ruheOrt = Object.fromEntries(welt.map((m, i) => [gelenke[i].getName(), new Vector3().setFromMatrixPosition(m)]));
{
  const M = welt.map((m, i) => m.clone().multiply(new Matrix4().fromArray(bindung.getElement(i, [])))), p = wurzel.listMeshes()[0].listPrimitives()[0], [P, J, W] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map(s => p.getAttribute(s));
  for (let i = 0; i < P.getCount(); i++) { const j = J.getElement(i, []), w = W.getElement(i, []), v = new Vector3().fromArray(P.getElement(i, [])).applyMatrix4(M[j[0]]); alt.push({ p: v.toArray(), j, w }); }
  welt.forEach((m, i) => bindung.setElement(i, m.clone().invert().toArray()));
}
const gewicht = gewichtsfeld(alt, .055, .55);

// ---- Körper. x ist gespiegelt gerechnet, das Skelett steht symmetrisch
const VORN = [[[.105, .885, -.41], [.135, .665, -.525], .085, .078], [[.135, .665, -.525], [.145, .5, -.462], .072, .05], [[.145, .5, -.462], [.145, .125, -.553], .046, .029], [[.145, .125, -.553], [.145, .045, -.6], .031, .035]];
const HINTEN = [[[.085, .83, .2], [.142, .6, .1], .125, .085], [[.142, .6, .1], [.15, .37, .435], .08, .033], [[.15, .37, .435], [.15, .1, .35], .031, .027], [[.15, .1, .35], [.15, .045, .305], .028, .033]];
const RUTE = [[0, .85, .27], [0, .87, .4], [0, .865, .58], [0, .853, .78], [0, .86, .98], [0, .885, 1.16]], RUTE_R = [.042, .058, .076, .078, .058, .014];
const AUGE = [.0625, .977, -1.04], AUGE_R = .0165, NASE = [0, .918, -1.222];
function pfote(x, y, z, p) {
  let r = ell(x, y, z, [p[0], .038, p[2] - .02], [.042, .036, .058]);
  for (const v of [-1, 1]) for (const [a, b] of [[.0125, .078], [.032, .062]]) r = vereine(r, ell(x, y, z, [p[0] + a * v, .026, p[2] - b], [.0145, .023, .03]), .009);
  return r;
}
function koerperform(x, y, z) {
  const ax = Math.abs(x); let r = 9;
  if (z > -.8 && z < .55) {
    r = ell(x, y, z, [0, .755, -.42], [.155, .215, .27]);
    r = vereine(r, ell(x, y, z, [0, .775, -.1], [.13, .165, .32]), .1);
    r = vereine(r, ell(x, y, z, [0, .8, .18], [.125, .145, .2]), .09);
    r = vereine(r, ell(x, y, z, [0, .905, -.44], [.075, .09, .2]), .08);        // Widerrist
    r = vereine(r, ell(ax, y, z, [.08, .89, .19], [.045, .045, .075]), .06);     // Hüfthöcker
    if (z < -.1) for (const [a, b, p, q] of VORN) r = vereine(r, kapsel(ax, y, z, a, b, p, q), y > .5 ? .07 : .022);
    if (z > -.1) for (const [a, b, p, q] of HINTEN) r = vereine(r, kapsel(ax, y, z, a, b, p, q), y > .52 ? .07 : .022);
    if (y < .16) r = vereine(vereine(r, pfote(ax, y, z, [.145, 0, -.6]), .016), pfote(ax, y, z, [.15, 0, .3]), .016);
  }
  if (z < -.4) {
    r = vereine(r, kapsel(x, y, z, [0, .83, -.53], [0, .935, -.84], .17, .115), .11);
    r = vereine(r, ell(x, y, z, [0, .98, -.93], [.106, .08, .125]), .06);
    r = vereine(r, ell(ax, y, z, [.084, .92, -.9], [.066, .078, .095]), .045);
    r = vereine(r, kapsel(x, y, z, [0, .945, -1.03], [0, .92, -1.178], .066, .044), .05);
    r = vereine(r, kapsel(x, y, z, [0, .888, -1.0], [0, .872, -1.16], .047, .029), .014);
    r = vereine(r, ell(ax, y, z, [.027, .9, -1.155], [.025, .025, .045]), .014);
    r = vereine(r, ell(ax, y, z, [.05, 1.006, -1.008], [.031, .015, .04]), .024);   // Brauenwulst
    r = Math.max(r, -ell(ax, y, z, AUGE, [.0175, .0125, .02]));
    r += .007 * Math.exp(-(((y - misch(.905, .891, klemme((-1.0 - z) / .19))) / .0052) ** 2)) * glatt(-.985, -1.03, z);
  }
  if (z > .2) for (let i = 0; i < 5; i++) r = vereine(r, kapsel(x, y, z, RUTE[i], RUTE[i + 1], RUTE_R[i], RUTE_R[i + 1]), .04);
  return r;
}
const zottel = (x, y, z) => .0042 * rausch(x * 85, y * 48, z * 28) + .0055 * rausch(x * 28, y * 24, z * 16);
const haut = (x, y, z) => koerperform(x, y, z) + zottel(x, y, z) * (z < -1 ? .22 : y < .2 ? .3 : z < -.85 ? .6 : 1);

// ---- Farbe: Grauwolf mit dunklem Sattel, hellen Wangen und rostigem Nasenrücken
const FELL = { grau: [.112, .09, .07], dunkel: [.02, .017, .016], sand: [.2, .135, .082], creme: [.44, .37, .29], rost: [.2, .105, .052] };
const HERD = [-.17, .86, -.36];
const herd = (x, y, z) => glatt(.34, .1, Math.hypot((x - HERD[0]) * 1.15, (y - HERD[1]) * 1.05, (z - HERD[2]) * .85) + .05 * rausch(x * 12, y * 12, z * 12));
function fellfarbe(x, y, z, n) {
  const ax = Math.abs(x), w = rausch(x * 24, y * 24, z * 20) * .5 + rausch(x * 75, y * 45, z * 26) * .5, kopf = glatt(-.8, -.88, z);
  let c = mischF(FELL.grau, FELL.sand, klemme(.28 + .5 * w + .55 * glatt(.72, .5, y)));
  c = mischF(c, FELL.dunkel, klemme((glatt(.8, .95, y + .05 * w) * (1 - kopf) * .85 + glatt(.93, 1.1, z) + (z > .3 ? .6 * glatt(.86, .92, y) : 0)) * (.8 + .5 * w)));
  c = mischF(c, FELL.creme, klemme(glatt(-.3, -.8, n[1]) * glatt(.42, .55, y) * .7 * (1 - kopf) + glatt(.5, .2, y) * .35 * glatt(.02, -.1, (ax - .145) * 4)));
  if (kopf > 0) {
    let k = mischF(FELL.grau, FELL.dunkel, klemme(.42 + .55 * w + .35 * glatt(.985, 1.03, y)));
    k = mischF(k, FELL.rost, .75 * glatt(-1.03, -1.09, z) * glatt(.9, .93, y) * glatt(.05, .02, ax));
    k = mischF(k, FELL.creme, klemme(glatt(.925, .895, y + .25 * Math.max(0, -1.05 - z)) + .8 * glatt(.03, .012, Math.hypot(ax - .034, y - 1.006, (z + 1.03) * .6)) + .65 * glatt(.05, .02, Math.hypot(ax - .1, (y - .925) * .9, (z + .95) * .6)) + w * .12));
    k = mischF(k, FELL.dunkel, Math.max(glatt(.032, .02, Math.hypot(ax - AUGE[0], (y - AUGE[1]) * 1.35, (z - AUGE[2]) * .7)), .8 * glatt(.0125, .004, Math.abs(y - misch(.905, .891, klemme((-1 - z) / .19)))) * glatt(-1.0, -1.04, z)));
    c = mischF(c, k, kopf);
  }
  let ao = 1; for (const r of [.015, .04, .09]) ao -= .25 * klemme((r - koerperform(x + n[0] * r, y + n[1] * r, z + n[2] * r)) / r);
  return c.map(v => klemme(v * klemme(ao, .32, 1) * (.86 + .28 * w)));
}
const flaeche = oberflaeche(haut, [-.27, -.03, -1.27], [.54, 1.13, 2.48], .0084);
const fell = verringere(flaeche, haut, fellfarbe, gewicht, 9000);
console.log(`Körper: ${flaeche.dreiecke.length / 3} → ${fell.idx.length / 3} Dreiecke`);

// ---- Ohren
const kopf = [[NR.Head, 0, 0, 0], [1, 0, 0, 0]];
for (const f of [-1, 1]) {
  const U = 10, V = 9, achse = new Vector3(f * .3, 1, -.02).normalize(), vorn = new Vector3(f * .45, .05, -1); vorn.addScaledVector(achse, -vorn.dot(achse)).normalize();
  const quer = achse.clone().cross(vorn), fuss = new Vector3(f * .082, 1.01, -.915), seite = f < 0 ? '.L' : '.R';
  for (const innen of [0, 1]) {
    const ab = fell.pos.length / 3;
    for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) {
      const t = v / V, w = misch(-1.9, 1.9, u / U), breit = (.05 * Math.sin(Math.PI * misch(.4, 1, t ** 1.2)) ** .75 + .001) * (innen ? .88 : 1);
      const p = fuss.clone().addScaledVector(achse, .122 * t).addScaledVector(quer, Math.sin(w) * breit).addScaledVector(vorn, -Math.cos(w) * breit * .7 + .014 * (1 - t) + (innen ? .004 : 0));
      const n = quer.clone().multiplyScalar(Math.sin(w)).addScaledVector(vorn, -Math.cos(w)).addScaledVector(achse, .25).normalize(); if (innen) n.negate();
      const rand = glatt(1.3, 1.85, Math.abs(w)), faser = .8 + .4 * rausch(u * 2.3, v * .6, f * 3 + innen);
      const c = innen ? mischF([.15, .095, .07], FELL.creme, .6 * rand + .3 * glatt(.5, .1, t)) : mischF(FELL.grau, FELL.dunkel, glatt(.2, .8, t + .1 * faser));
      setze(fell, p.toArray(), n.toArray(), c.map(x => x * faser), normiere([[NR['Ear1' + seite], glatt(0, .25, t) * glatt(.75, .4, t) + .001], [NR['Ear3' + seite], glatt(.4, .75, t)], [NR.Head, glatt(.25, 0, t)]]));
      if (u < U && v < V) { const q = ab + v * (U + 1) + u; fell.idx.push(...(innen ? [q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2] : [q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1])); }
    }
  }
}

// ---- Fell: lange Mähne, kurze Läufe, buschige Rute
const maehne = p => p[2] < -.46 && p[2] > -.88 && p[1] > .66;
straehnen(fell, 5200, {
  dicht: m => (m.z < -1.01 || m.y > 1.045 ? 0 : m.y < .13 ? .08 : m.y < .45 ? .45 : m.z > .3 && m.y > .7 ? 1.8 : m.z < -.86 ? 1.3 : maehne(m.toArray()) ? 1.7 : 1),
  strich: p => (p[2] > .3 && p[1] > .7 ? [0, -.35, 1] : p[1] < .5 ? [0, -1, .3] : p[2] < -.86 ? [p[0] * 9, -.35, 1] : [p[0] * 2, -.6, 1]),
  lang: p => (p[2] > .3 && p[1] > .7 ? [.075, .14] : p[1] < .5 ? [.022, .042] : p[2] < -.86 ? [.035, .065] : maehne(p) ? [.07, .125] : [.05, .095]),
  hub: p => (p[2] > .3 && p[1] > .7 ? .34 : maehne(p) ? .3 : .2), tief: .006, boden: () => -1,
}, wuerfel, gewicht);

// ---- Hautstelle zu Längslage und Winkel (0 = oben, positiv = rechts)
function stelle(z, w, hoch = 0) {
  const cy = z < -.55 ? misch(.8, .9, klemme((-.55 - z) / .25)) : .78, r = [Math.sin(w), Math.cos(w)]; let a = .01, b = .34;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (koerperform(r[0] * m, cy + r[1] * m, z) < 0) a = m; else b = m; }
  return [r[0] * (a + hoch), cy + r[1] * (a + hoch), z];
}
// ---- Glanz: Augen, Nase, Krallen und das Metall der Klemmrippen
const glanz = netz();
for (const s of [-1, 1]) {
  const blick = new Vector3(.4 * s, .02, -.92).normalize();
  kugel(glanz, [AUGE[0] * s - .003 * s, AUGE[1], AUGE[2] + .002], [AUGE_R, AUGE_R, AUGE_R], n => { const c = n[0] * blick.x + n[1] * blick.y + n[2] * blick.z; return c > .955 ? [.004, .004, .004] : c > .78 ? mischF([.5, .2, .025], [.16, .055, .01], glatt(.88, .78, c)) : [.02, .013, .01]; }, kopf, 14, 10);
}
kugel(glanz, NASE, [.03, .024, .021], n => (n[2] < -.3 && Math.abs(Math.abs(n[0]) - .55) < .2 && Math.abs(n[1]) < .35 ? [.002, .002, .002] : [.014, .013, .013]), kopf, 12, 8);
for (const s of [-1, 1]) for (const [px, pz, g] of [[.145, -.6, 'FF'], [.15, .3, 'FFB']]) for (const v of [-1, 1]) for (const [a, b] of [[.0125, .104], [.032, .088]]) {
  const m = [(px + a * v) * s, .02, pz - b], gw = [[NR[g + (s < 0 ? '.L' : '.R')], 0, 0, 0], [1, 0, 0, 0]];
  strang(glanz, [m, [m[0], .02, m[2] - .013], [m[0], .006, m[2] - .026]], t => .0055 * (1 - t * .8), gw, { seiten: 4, farbe: [.02, .017, .015] });
}
/** Eine Klemmrippe: vierkantiger Bügel über dem Rückgrat, an beiden Enden im Fell verschraubt. */
function klemmrippe(z, weit, hoch, fehlt = 0) {
  const N = 16, B = .019, D = .0085, ab = glanz.pos.length / 3, punkt = i => { const w = misch(-weit * (1 - fehlt), weit, i / N), p = stelle(z, w, hoch * Math.cos(w / weit * Math.PI / 2) ** .6 + .012); return new Vector3(...p); };
  for (let i = 0; i <= N; i++) {
    const p = punkt(i), t = punkt(Math.min(N, i + .5)).sub(punkt(Math.max(0, i - .5))).normalize(), l = new Vector3(0, 0, 1), o = l.clone().cross(t).normalize(), g = gewicht(p.x, Math.min(p.y, .95), p.z);
    for (const [a, b, n] of [[-1, 1, o], [1, 1, o], [1, 1, l], [1, -1, l], [1, -1, o.clone().negate()], [-1, -1, o.clone().negate()], [-1, -1, l.clone().negate()], [-1, 1, l.clone().negate()]]) {
      const q = p.clone().addScaledVector(l, a * B).addScaledVector(o, b * D), rost = klemme(.35 + .75 * rausch(q.x * 30, q.y * 30, z * 40 + a)) * glatt(.2, .9, Math.abs(i / N - .5) * 2);
      setze(glanz, q.toArray(), n.toArray(), mischF([.115, .115, .12].map(v => v * (.7 + .5 * rausch(q.x * 90, i, a * 3 + b))), [.1, .042, .018], rost), g);
    }
    if (i < N) for (const k of [0, 2, 4, 6]) { const q = ab + i * 8 + k; glanz.idx.push(q, q + 8, q + 1, q + 1, q + 8, q + 9); }
  }
  for (const i of fehlt ? [N] : [0, N]) { const p = punkt(i); kugel(glanz, p.toArray(), [.02, .02, .02], () => [.07, .07, .074], gewicht(...p.toArray()), 8, 5); }
}
for (const [z, weit, hoch, fehlt] of [[-.56, .85, .05, 0], [-.42, .95, .062, 0], [-.27, 1, .062, 0], [-.11, .95, .055, 0], [.05, .85, .045, 0]]) klemmrippe(z, weit, hoch, fehlt);

// ---- Befall: Porling und Harz an der linken Schulter
const befall = netz(), HARZ = [.3, .115, .022], PORLING = { tief: [.05, .042, .03], hut: [.155, .135, .098], saum: [.4, .335, .23], falte: [.3, .235, .15] };
{
  const nr = new Map(), kern = 9000 * 3;
  for (let t = 0; t < kern && t < fell.idx.length; t += 3) {
    const e = fell.idx.slice(t, t + 3), h = e.map(i => herd(...fell.pos.slice(i * 3, i * 3 + 3))); if (Math.max(...h) < .06) continue;
    for (const i of e) {
      if (!nr.has(i)) {
        const p = fell.pos.slice(i * 3, i * 3 + 3), n = fell.nor.slice(i * 3, i * 3 + 3), w = herd(...p), poren = rausch(p[0] * 42, p[1] * 42, p[2] * 42), hoch = -.012 + w * (.05 + .02 * poren);
        nr.set(i, setze(befall, p.map((v, k) => v + n[k] * hoch), n, mischF([.028, .012, .008], mischF(PORLING.tief, HARZ, klemme(.4 + .9 * rausch(p[0] * 17, p[1] * 17, p[2] * 17))), klemme(.35 + .8 * poren) * w), [fell.jo.slice(i * 4, i * 4 + 4), fell.we.slice(i * 4, i * 4 + 4)]));
      }
      befall.idx.push(nr.get(i));
    }
  }
}
for (const [z, w, r] of [[-.2, -.35, .15], [-.13, -.62, .17], [-.2, -.95, .16], [-.12, -1.2, .15], [-.27, -1.35, .17], [-.36, -1.62, .15], [-.23, -1.75, .13], [-.42, -1.95, .12], [-.31, -.12, .11], [-.06, -.85, .12], [-.5, -1.45, .1], [-.05, -1.45, .1], [-.55, -1.8, .085], [-.33, -2.2, .1]]) {
  const p = stelle(z, w, -.005); konsolenpilz(befall, PORLING, wuerfel, p, [-1, 0, zwischen(-.5, .45)], r * zwischen(.85, 1.1), gewicht(...p));
}
// Harzfäden spannen sich vom Hals und von den Klemmrippen über die offene Schulter.
for (let i = 0; i < 46; i++) {
  const a = stelle(zwischen(-.66, -.4), -zwischen(.35, 2.1), .012), b = stelle(zwischen(-.36, -.1), -zwischen(.25, 2.0), .05), g = gewicht(...a), h = gewicht(...b), dick = zwischen(.0022, .0062);
  strang(befall, kurve([a, [misch(a[0], b[0], .5) - .022, misch(a[1], b[1], .5) - .008, misch(a[2], b[2], .5)], b], 7), t => dick * (.55 + 1.7 * (2 * t - 1) ** 4), t => (t < .5 ? g : h), { seiten: 3, farbe: mischF(HARZ, [.36, .25, .13], wuerfel()) });
}
for (let i = 0; i < 40; i++) {
  const p = stelle(zwischen(-.5, -.08), -zwischen(1.5, 2.3), .03), l = zwischen(.04, .13), g = gewicht(...p);
  strang(befall, [p, [p[0] - .004, p[1] - l * .5, p[2]], [p[0], p[1] - l, p[2] + .004]], t => .0028 * (1.1 - t), g, { seiten: 3, farbe: [.2, .13, .06] });
}

// ---- Rute: Das Ausgangstier trug sie wie ein Hund hoch. Ein Wolf lässt sie hängen; der Ausschlag der Clips bleibt.
const senken = { Tail1: -.5, Tail2: -.22, Tail3: 0 }, dreh = {};
for (const [n, w] of Object.entries(senken)) dreh[n] = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), w);
for (const a of wurzel.listAnimations()) for (const k of a.listChannels()) {
  const n = k.getTargetNode()?.getName(); if (!dreh[n] || k.getTargetPath() !== 'rotation') continue;
  const aus = k.getSampler().getOutput().clone(); k.setSampler(k.getSampler().clone().setOutput(aus)); a.addSampler(k.getSampler());
  for (let i = 0; i < aus.getCount(); i++) aus.setElement(i, new Quaternion().fromArray(aus.getElement(i, [])).multiply(dreh[n]).toArray());
}

// ---- Schritt: Der alte Clip setzte vorn 0,82 m und hinten 1,85 m Weg je Umlauf voraus, die Pfoten rutschten bei jedem Tempo.
// Neu geführt: Pass-Folge hinten links, vorn links, hinten rechts, vorn rechts; Standanteil 62 %, gemeinsame Weite.
const SCHRITT = .8, STAND = .62, DAUER = .8;
{
  const obj = new Map(); const baue = k => { const o = new Object3D(); o.name = k.getName(); o.position.fromArray(k.getTranslation()); o.quaternion.fromArray(k.getRotation()); o.scale.fromArray(k.getScale()); obj.set(o.name, o); for (const c of k.listChildren()) o.add(baue(c)); return o; };
  const boden = new Object3D(); for (const k of wurzel.listScenes()[0].listChildren()) boden.add(baue(k));
  // Ausgangshaltung ist das erste Bild im Stand; daher stimmen Kopf, Rute und Übergang.
  for (const k of wurzel.listAnimations().find(a => a.getName() === 'Idle').listChannels()) { const o = obj.get(k.getTargetNode().getName()), v = k.getSampler().getOutput().getElement(0, []); if (k.getTargetPath() === 'rotation') o.quaternion.fromArray(v); else if (k.getTargetPath() === 'translation') o.position.fromArray(v); }
  const ruhe = new Map([...obj].map(([n, o]) => [n, [o.position.clone(), o.quaternion.clone()]])), Q = () => new Quaternion(), V = () => new Vector3(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  const drehe = (n, achse, w) => { const o = obj.get(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromAxisAngle(achse, w)).multiply(e)); o.updateMatrixWorld(true); };
  const richte = (n, von, nach) => { const o = obj.get(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromUnitVectors(von.normalize(), nach.normalize())).multiply(e)); o.updateMatrixWorld(true); };
  const lege = (n, ort) => { const o = obj.get(n); o.position.copy(o.parent.worldToLocal(ort.clone())); o.updateMatrixWorld(true); };
  /** Zwei-Glied-Lösung: `a` und `b` drehen so, dass der Punkt am Ende von `b` auf `Ziel` liegt; das Knie zeigt nach `pol`. */
  function fuehre(a, b, ende, Ziel, pol) {
    const A = obj.get(a).getWorldPosition(V()), l1 = ruheOrt[a].distanceTo(ruheOrt[b]), l2 = ruheOrt[b].distanceTo(ende), weg = Ziel.clone().sub(A), l = klemme(weg.length(), Math.abs(l1 - l2) + .002, l1 + l2 - .001); rest = Math.max(rest, weg.length() - l); weg.normalize();
    const p = pol.clone().addScaledVector(weg, -pol.dot(weg)).normalize(), v = (l1 * l1 - l2 * l2 + l * l) / (2 * l), K = A.clone().addScaledVector(weg, v).addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - v * v)));
    richte(a, obj.get(b).getWorldPosition(V()).sub(A), K.clone().sub(A));
    const B = obj.get(b).getWorldPosition(V()), achse = ende.clone().sub(ruheOrt[b]).applyQuaternion(obj.get(b).getWorldQuaternion(Q()).multiply(ruheDreh[b].clone().invert())); richte(b, achse, Ziel.clone().sub(B));
  }
  let rest = 0; const ruheDreh = Object.fromEntries(welt.map((m, i) => { const q = Q(); m.decompose(V(), q, V()); return [gelenke[i].getName(), q]; }));
  const N = 24, spuren = new Map([...obj].map(([n]) => [n, { translation: [], rotation: [] }]));
  for (let i = 0; i <= N; i++) {
    const p = i / N, T = Math.PI * 2; for (const [n, o] of obj) { o.position.copy(ruhe.get(n)[0]); o.quaternion.copy(ruhe.get(n)[1]); } boden.updateMatrixWorld(true);
    const k = obj.get('Body'); lege('Body', k.getWorldPosition(V()).add(new Vector3(.012 * Math.sin(T * p), -.045 + .009 * Math.cos(2 * T * p), 0)));
    drehe('Back', Z, .035 * Math.sin(T * p)); drehe('Torso', Y, .05 * Math.sin(T * p + .6)); drehe('Torso2', Y, -.07 * Math.sin(T * p + .6)); drehe('Torso3', Z, -.03 * Math.sin(T * p + 1.4));
    drehe('Neck1', X, -.09 + .03 * Math.cos(2 * T * p + .8)); drehe('Neck2', Y, .03 * Math.sin(T * p)); drehe('Head', X, .07 - .025 * Math.cos(2 * T * p + .5)); for (const [n, a] of [['Tail1', .06], ['Tail2', .08], ['Tail4', .1], ['Tail6', .1]]) drehe(n, Y, a * Math.sin(T * p - .5 * +n[4]));
    for (const [s, vb, hb] of [['.L', .25, 0], ['.R', .75, .5]]) for (const [start, vorn] of [[vb, true], [hb, false]]) {
      let q = p - start; q -= Math.floor(q); const halb = SCHRITT * STAND / 2; let dz, dy = 0, kipp = 0;
      if (q < STAND) { dz = misch(-halb, halb, q / STAND); kipp = -.5 * glatt(.78, 1, q / STAND); } else { const u = (q - STAND) / (1 - STAND); dz = misch(halb, -halb, glatt(0, 1, u)); dy = .085 * Math.sin(Math.PI * u) ** 1.2; kipp = -.5 * glatt(.45, 0, u) - (vorn ? .75 : .35) * Math.sin(Math.PI * u) + .12 * glatt(.7, 1, u) * glatt(1, .85, u); }
      // Beim Abrollen dreht der Fuss um die Zehen, deshalb hebt sich das Gelenk darüber.
      const n = (vorn ? 'IKFrontLeg' : 'IKBackLeg') + s, zeh = ruheOrt[(vorn ? 'FF' : 'FFB') + s].clone(), hoch = Q().setFromAxisAngle(X, kipp), versatz = new Vector3(0, dy, dz), gelenk = ruheOrt[n].clone().sub(zeh).applyQuaternion(hoch).add(zeh).add(versatz);
      lege(n, gelenk); const o = obj.get(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.copy(e.invert().multiply(hoch).multiply(ruheDreh[n])); o.updateMatrixWorld(true);
      if (vorn) fuehre('FrontUpperLeg' + s, 'FrontLowerLeg' + s, ruheOrt[n], gelenk, new Vector3(0, .1, 1));
      else {
        const sprung = ruheOrt['BackLowerLeg' + s].clone().sub(ruheOrt[n]).applyAxisAngle(X, kipp * .55 + .5 * dz).add(gelenk);
        fuehre('BackLeg' + s, 'BackUpperLeg' + s, ruheOrt['BackLowerLeg' + s], sprung, new Vector3(0, .1, -1));
        const b = 'BackLowerLeg' + s, B = obj.get(b).getWorldPosition(V()), achse = ruheOrt[n].clone().sub(ruheOrt[b]).applyQuaternion(obj.get(b).getWorldQuaternion(Q()).multiply(ruheDreh[b].clone().invert())); richte(b, achse, gelenk.clone().sub(B));
      }
    }
    for (const [n, s] of spuren) { const o = obj.get(n); s.translation.push(...o.position.toArray()); s.rotation.push(...o.quaternion.toArray()); }
  }
  console.log(`Schritt: grösster Rest der Pfotenführung ${(rest * 1000).toFixed(1)} mm`);
  const alterClip = wurzel.listAnimations().find(a => a.getName() === 'Walk'), clip = d.createAnimation('Walk'), puffer = wurzel.listBuffers()[0], zeit = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from({ length: N + 1 }, (_, i) => i / N * DAUER));
  for (const c of alterClip.listChannels()) c.dispose(); for (const c of alterClip.listSamplers()) c.dispose(); alterClip.dispose();
  for (const g of gelenke) for (const pfad of ['translation', 'rotation']) {
    const werte = spuren.get(g.getName())[pfad]; if (pfad === 'rotation') for (let i = 4; i < werte.length; i += 4) if (werte[i] * werte[i - 4] + werte[i + 1] * werte[i - 3] + werte[i + 2] * werte[i - 2] + werte[i + 3] * werte[i - 1] < 0) for (let k = 0; k < 4; k++) werte[i + k] *= -1;
    const sam = d.createAnimationSampler().setInput(zeit).setOutput(d.createAccessor().setBuffer(puffer).setType(pfad === 'rotation' ? 'VEC4' : 'VEC3').setArray(Float32Array.from(werte))).setInterpolation('LINEAR'); clip.addSampler(sam).addChannel(d.createAnimationChannel().setTargetNode(g).setTargetPath(pfad).setSampler(sam));
  }
}

// ---- Datei
const szene = wurzel.listScenes()[0]; for (const k of wurzel.listNodes()) if (k.getMesh()) { k.getMesh().dispose(); k.dispose(); }
const weit = netz(); for (const n of [fern(fell, 2500), fern(glanz, 420)]) { const ab = weit.pos.length / 3; for (const f of ['pos', 'nor', 'col', 'jo', 'we']) weit[f].push(...n[f]); weit.idx.push(...n.idx.map(i => i + ab)); }
const summe = schreibeNetze(d, szene, skin, [['Fell', fell, .78, true], ['Glanz', glanz, .34, false], ['Befall', befall, .52, true], ['Fell_fern', weit, .78, true], ['Befall_fern', fern(befall, 1300), .52, true]]);
await d.transform(prune({ keepLeaves: true }), resample(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|WEIGHTS_0)$/, quantizeNormal: 10 }));
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(ziel, d);
console.log(`${ziel}: ${summe} Dreiecke in allen Stufen, ${((await stat(ziel)).size / 1024).toFixed(0)} KB`);
