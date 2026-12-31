/**
 * D1789: Der alte Wels, der nach dem Tod des Flussvaters auf dem Kies liegt (`runde/story/szenen.md`, Szene 1, 8). Ein stilles Netz ohne Gelenke, reines Node.
 *   node tools/tiere/altwels.mjs <ausgabe.glb> [karte=1024] [zelle=.009] [soll=9000]
 * Vorlage: Silurus glanis. Länge 2,85 m wie der Fang im Po von 2023 (Presse, nicht amtlich bestätigt). Masse nach den Fotos aus dem Ledger D1781 (nur angesehen):
 * Kopf flach, breit, ein Fünftel der Länge; Augen winzig, weit aussen hinter dem Mundwinkel; zwei Barteln oben, so lang wie der Kopf, vier kurze am Kinn; winzige Rückenflosse
 * über den Brustflossen; Leib hinter dem After seitlich flach, Afterflosse bis dicht vor die kleine, stumpfe Schwanzflosse. Rauminhalt rund 0,13 m³, also rund 130 kg.
 * Lage: Der flache Kopf und der Bauch liegen auf, der seitlich flache Schwanz fällt um. Kein Muskel hält mehr etwas: Flossen und Barteln liegen am Boden.
 */
import { stat } from 'node:fs/promises';
import { Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { mitStreifen } from './befallbau.mjs';
import { ell, glatt, klemme, kurve, misch, mischF, oberflaeche, vereine, verringere } from './formnetz.mjs';
import { abwickeln, backe, bilder, eckeUV, einheit, netzUV, quer, rau3, rauP, schreibe, seil } from './hautbau.mjs';
import { dateien } from './tierkoerper.mjs';

const io = await dateien(), ziel = process.argv[2]; if (!ziel) throw new Error('Aufruf: node tools/tiere/altwels.mjs <ausgabe.glb>');
const arg = (n, v) => +(process.argv.find(a => a.startsWith(n + '='))?.slice(n.length + 1) ?? v), KARTE = arg('karte', 1024), ZELLE = arg('zelle', .009), SOLL = arg('soll', 9000), t0 = Date.now();
const LANG = 2.85, RUMPF = 2.70, FEST = [[0, 0, 0, 0], [1, 0, 0, 0]], gew = () => FEST;

// ---- Form, gerade und aufrecht gebaut: z ab Maulspitze, halbe Breite, Rücken, Bauch.
const PROFIL = [[0, .125, .024, .034], [.03, .182, .040, .052], [.10, .216, .062, .074], [.25, .230, .092, .106], [.45, .216, .128, .142], [.62, .200, .154, .168], [.80, .184, .160, .176], [1.05, .154, .155, .172], [1.30, .120, .145, .156], [1.60, .088, .130, .134], [1.95, .062, .110, .110], [2.30, .040, .086, .085], [2.55, .025, .062, .061], [2.66, .015, .050, .049], [RUMPF, .009, .044, .043]];
function masse(s) { let i = 0; while (i < PROFIL.length - 2 && PROFIL[i + 1][0] < s) i++; const a = PROFIL[i], b = PROFIL[i + 1], q = PROFIL[Math.max(0, i - 1)], e = PROFIL[Math.min(PROFIL.length - 1, i + 2)], h = b[0] - a[0], t = klemme((s - a[0]) / h), t2 = t * t, t3 = t2 * t;
  return [1, 2, 3].map(k => { const ma = i ? (b[k] - q[k]) / (b[0] - q[0]) * h : b[k] - a[k], mb = (e[k] - a[k]) / (e[0] - a[0]) * h; return Math.max(.006, (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb); }); }
const ECKE = .135, spalt = s => -.004 - .020 * glatt(.02, ECKE, s);
function leib(x, y, s) {
  const sk = klemme(s, 0, RUMPF), [w, o, u] = masse(sk), h = y > 0 ? o : u, e = misch(2.7, 2, glatt(.30, .9, sk)), ax = Math.abs(x) / w, ay = Math.abs(y) / h, k = (ax ** e + ay ** e) ** (1 / e), vor = Math.max(0, -s, s - RUMPF);
  const l = Math.hypot(x, y) || 1e-6, n = Math.hypot(ax ** (e - 1) / w, ay ** (e - 1) / h) / Math.max(k, 1e-6) ** (e - 1) || 1 / l, d = (k - 1) / n; return Math.hypot(Math.max(d, 0), vor) + Math.min(d, 0);
}
const kiemenbogen = (x, y, s) => s - .47 + 1.5 * (y + .02) ** 2 - .16 * Math.abs(x);
function haut(x, y, s) {
  let d = leib(x, y, s); if (Math.abs(d) > .12) return d;
  if (s < .24) { // Maul: breite Spalte um die Schnauze, im Tod einen Finger breit offen; der Unterkiefer steht vor.
    const q = y - spalt(s), da = glatt(ECKE + .035, ECKE - .035, s), aussen = d;
    d -= da * (.0085 * Math.exp(-(((q - .017) / .011) ** 2)) + .013 * Math.exp(-(((q + .020) / .013) ** 2)));
    d = Math.max(d, -Math.max(Math.abs(q) - .0085 * da * glatt(ECKE + .01, .05, s) - .004 * da, -(aussen + .075 * da), s - ECKE - .02));
    for (const f of [-1, 1]) { d = vereine(d, ell(x, y, s, [.198 * f, .036, .165], [.020, .016, .024]), .022); d = vereine(d, ell(x, y, s, [.075 * f, .046, .050], [.009, .011, .012]), .012); d = vereine(d, ell(x, y, s, [.182 * f, .014, .066], [.018, .014, .020]), .016); }
  }
  const kd = kiemenbogen(x, y, s); if (Math.abs(kd) < .09 && y < .08) d += glatt(.08, .03, y) * (.012 * Math.exp(-((kd - .012) ** 2) / .00018) - .008 * Math.exp(-((kd + .022) ** 2) / .0006));
  // Altes Fleisch: Die Bauchhaut wirft flache Falten.
  return d - .0035 * glatt(.45, .6, s) * glatt(1.6, 1.2, s) * glatt(.02, -.08, y) * Math.sin(s * 74 + 5 * rau3(x * 6, y * 6, s * 5)) - .003 * rau3(x * 14, y * 14, s * 9);
}

// ---- Stoff (linear): Rücken oliv bis schwarzbraun, Flanke gelblich marmoriert, Bauch blass; Schrammen und helle Flecken wie auf dem Kopffoto.
const TON = { ruecken: [.022, .021, .015], mitte: [.058, .053, .034], gold: [.150, .122, .064], bauch: [.330, .285, .215], fleck: [.070, .058, .040], narbe: [.360, .300, .245], lippe: [.250, .200, .135] };
/** Schrammen eines langen Lebens: Ort längs, Winkel ab Rücken, halbe Länge, Richtung. */
const FELDER = [[.24, .75, .055, .030], [.83, -.5, .10, .035], [1.36, .55, .09, .040]], SCHRAMMEN = [[.11, .5, .030, .5], [.21, -.9, .040, -.4], [.28, .95, .035, 1.0], [.33, 1.15, .028, .9], [.40, -.4, .050, .2], [.58, .8, .055, -.3], [.62, .95, .045, -.35], [.79, -1.0, .060, .6], [.93, .4, .040, 1.2], [1.12, 1.1, .070, .1], [1.20, -.7, .045, -.8], [1.47, .7, .055, .4], [1.72, -1.1, .040, .2], [1.95, 1.2, .05, -.2]];
function stoff([x, y, s]) {
  const [w, o, u] = masse(klemme(s, 0, RUMPF)), hoch = y / (y > 0 ? o : u), gross = rau3(x * 6, y * 6, s * 5), mittel = rau3(x * 19, y * 19, s * 15), klein = rau3(x * 58, y * 58, s * 48), korn = rau3(x * 210, y * 210, s * 190);
  let f = mischF(TON.ruecken, TON.mitte, glatt(-.4, .6, .5 * gross + .6 * mittel)); f = mischF(f, TON.gold, .75 * glatt(.02, .42, .55 * mittel + .5 * klein) * glatt(.75, .05, hoch));
  f = mischF(f, mischF(TON.bauch, TON.fleck, .7 * glatt(.05, .5, .6 * mittel + .55 * klein)), glatt(.0, -.55, hoch + .25 * mittel) * .92);
  let r = klemme(.30 + .10 * korn + .08 * mittel, .16, .6), h = .0004 * korn + .0010 * klein;
  // Schrammen: kurze helle Striche schräg zur Achse, dazu wenige grosse, verheilte Stellen.
  const um = Math.atan2(x, y); let strich = 0; for (const [s0, u0, l, dreh] of SCHRAMMEN) { const a = s - s0, b = (um - u0) * .19 + .006 * mittel; if (Math.abs(a) > .2 || Math.abs(b) > .2) continue; const c = Math.cos(dreh), q = Math.sin(dreh), t = a * c + b * q, d = b * c - a * q; strich = Math.max(strich, glatt(.0042, .0012, Math.abs(d + 3 * t * t)) * glatt(l, l * .5, Math.abs(t)) * glatt(-.7, .1, klein)); }
  let stelle = 0; for (const [s0, u0, ls, lu] of FELDER) stelle = Math.max(stelle, glatt(1, .35, Math.hypot((s - s0) / ls, (um - u0) * .19 / lu) + .35 * gross + .30 * mittel + .22 * klein));
  f = mischF(f, TON.narbe, Math.max(.6 * strich, .38 * stelle)); h -= .0006 * strich; r = misch(r, .5, stelle);
  // Seitenlinie: feine helle Punktreihe
  f = mischF(f, TON.gold, .6 * glatt(.05, .015, Math.abs(hoch - .12)) * glatt(.5, .6, s) * glatt(-.1, .5, Math.sin(s * 260)));
  if (s < .24) { const q = y - spalt(s), da = glatt(ECKE + .04, ECKE - .02, s), aussen = leib(x, y, s); f = mischF(f, mischF(TON.lippe, TON.fleck, .6 * glatt(0, .4, mittel + .4 * klein)), da * (q > 0 ? glatt(.034, .016, q) : glatt(-.050, -.030, q)) * .85); f = mischF(f, [.060, .022, .018], da * glatt(-.010, -.022, aussen) * glatt(.020, .012, Math.abs(q))); }
  const kd = kiemenbogen(x, y, s), furche = Math.exp(-((kd + .022) ** 2) / .0005) * glatt(.08, .03, y); f = f.map(v => v * (1 - .45 * furche) * (1 + .12 * korn));
  return { f: f.map(v => klemme(v)), r, h };
}
const flossenbild = (u, v) => { const n = 34, q = Math.abs((u * n) % 1 - .5) * 2, strahl = glatt(.50, .95, q), fl = rauP(u * 16, v * 5, 16, 5), k = rauP(u * 64, v * 14, 64, 14, 3); return { f: mischF(mischF([.040, .034, .024], [.098, .084, .056], strahl), [.024, .020, .014], glatt(.0, .6, fl) * .7).map(e => e * (1 + .25 * k)), r: .34 + .1 * k, h: 2.6 * strahl + .6 * k }; };
const bartelbild = (u, v) => { const a = rauP(u * 40, v * 6, 40, 6, 5), k = rauP(u * 90, v * 8, 90, 8, 1); return { f: mischF([.150, .122, .082], [.060, .049, .034], glatt(-.5, .5, a + .4 * k)).map(q => q * (1 + .14 * k)), r: .3, h: k }; };

// ---- Netz
const koerper = verringere(oberflaeche(haut, [-.27, -.24, -.03], [.54, .45, RUMPF + .08], ZELLE), haut, (x, y, z) => [glatt(.02, -.08, y), z < .3 ? 1 : 0, 0], gew, SOLL);
const atlas = abwickeln(koerper, KARTE, { teil: p => (p[2] < .5 ? [1, 1.5] : [2, 1]), rand: 4 }), e1 = mitStreifen(backe(atlas, stoff), KARTE / 8, flossenbild), e2 = mitStreifen(e1.felder, KARTE / 32, bartelbild), N = atlas.netz, FL = e1.streifen.map(e2.v), BA = e2.streifen;
N.uv = N.uv.map((v, i) => (i % 2 ? e2.v(e1.v(v)) : v));
N.col = Array.from({ length: N.pos.length / 3 }, (_, i) => { const p = N.pos.slice(i * 3, i * 3 + 3), n = N.nor.slice(i * 3, i * 3 + 3); let ao = 1; for (const r of [.008, .02, .045]) ao -= .27 * klemme((r - haut(...p.map((v, k) => v + n[k] * r))) / r); const v = klemme(ao, .2, 1); return [v, v, v]; }).flat();
let raum = 0; for (let t = 0; t < koerper.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => koerper.pos.slice(koerper.idx[t + k] * 3, koerper.idx[t + k] * 3 + 3)), q = quer(b, c); raum += (a[0] * q[0] + a[1] * q[1] + a[2] * q[2]) / 6; }

// ---- Lage: Achse als sanfter Bogen, der Schwanz kippt ab dem After zur Seite; tiefste Stelle jedes Schnitts am Boden, der Bauch drückt sich flach.
const kippe = s => 1.32 * glatt(.75, 2.0, s), BOGEN = [[0, 0]]; { let w = -.10; for (let i = 1; i <= 300; i++) { const s = i / 300 * (LANG + .1); w = -.10 + .62 * glatt(.6, 2.3, s) - .35 * glatt(2.0, 2.85, s); const p = BOGEN[i - 1], h = (LANG + .1) / 300; BOGEN.push([p[0] + Math.sin(w) * h, p[1] + Math.cos(w) * h]); } }
const MITTE = BOGEN[150];
function lege([x, y, s], n) {
  const i = klemme(s / (LANG + .1) * 300, 0, 299.99), k = Math.floor(i), a = BOGEN[k], b = BOGEN[k + 1], t = i - k, l = Math.hypot(b[0] - a[0], b[1] - a[1]), S = (b[0] - a[0]) / l, C = (b[1] - a[1]) / l, vor = Math.min(0, s), r = kippe(s), c = Math.cos(r), q = Math.sin(r), [w, , u] = masse(klemme(s, 0, RUMPF));
  const X = x * c - y * q, tief = Math.hypot(w * q, u * c) - .018; let Y = x * q + y * c + tief; if (Y < .004) Y = .004 + .12 * (Y - .004);
  const p = [misch(a[0], b[0], t) - MITTE[0] + X * C + vor * S, Y, misch(a[1], b[1], t) - MITTE[1] - X * S + vor * C]; if (!n) return p; const nx = n[0] * c - n[1] * q, ny = n[0] * q + n[1] * c; return [p, einheit([nx * C + n[2] * S, ny, n[2] * C - nx * S])];
}
for (let i = 0; i < N.pos.length; i += 3) { const [p, n] = lege(N.pos.slice(i, i + 3), N.nor.slice(i, i + 3)); for (let k = 0; k < 3; k++) { N.pos[i + k] = p[k]; N.nor[i + k] = n[k]; } }

// ---- Flossen und Barteln, gleich in der Lage
const feld = (U, V, ort, bahnen) => { const ab = N.pos.length / 3, P = (i, j) => { const p = lege(ort(klemme(i / U), klemme(j / V))); p[1] = Math.max(p[1], .007); return p; }; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const a = P(i, j), du = P(i + .5, j).map((v, k) => v - P(i - .5, j)[k]), dv = P(i, j + .5).map((v, k) => v - P(i, j - .5)[k]), v = .6 + .4 * j / V; let n = einheit(quer(du, dv)); if (n[1] < 0) n = n.map(e => -e); eckeUV(N, a, n, [v, v, v], FEST, [i / U * bahnen, misch(FL[0], FL[1], j / V)]); if (i < U && j < V) { const e = ab + i * (V + 1) + j, g = e + V + 1; N.idx.push(e, g, e + 1, e + 1, g, g + 1); } } };
feld(60, 3, (t, q) => { const s = misch(1.34, 2.67, t), [, , u] = masse(s), l = .112 * glatt(0, .06, t) * misch(1, .7, glatt(.6, 1, t)); return [.012 * Math.sin(t * 40) * q, -u * .93 - q * l, s + q * .05]; }, 5);
feld(14, 3, (t, q) => { const w = misch(-1.25, 1.25, t), l = .012 + q * .155 * (1 - .06 * Math.cos(w * 2)); return [.006 * Math.sin(t * 12) * q, Math.sin(w) * l * .80, RUMPF - .02 + Math.cos(w) * l]; }, 1);
feld(6, 3, (t, q) => { const s = .73 + t * .055, [, o] = masse(s), l = .085 * Math.sin(Math.PI * misch(.3, .9, t)) ** .8; return [q * l * .75, o * .97 + q * l * .55, s + q * l * .6]; }, .25);
for (const f of [-1, 1]) {
  feld(12, 4, (t, q) => { const w = misch(-.30, 1.10, t), l = q * .215 * (1 - .25 * t); return [f * (.196 + Math.cos(w) * l * .70), -.075 - .55 * l, .56 + Math.sin(w) * l + l * .5]; }, .6);
  feld(8, 3, (t, q) => { const w = misch(0, 1.1, t), l = q * .105; return [f * (.075 + Math.cos(w) * l * .8), -.150 - .2 * l, 1.20 + Math.sin(w) * l + l * .4]; }, .4);
  const boden = l => l.map(([x, y, z]) => { const p = lege([x, y, z]); p[1] = Math.max(p[1], .010); return p; }), hell = () => [.9, .9, .9];
  // Die langen Barteln fallen vom Mundwinkel zu Boden und liegen dort lose, jede anders.
  seil(N, kurve(boden(f < 0 ? [[-.182, .016, .064], [-.232, .010, .045], [-.272, -.085, .030], [-.330, -.2, .070], [-.420, -.2, .190], [-.440, -.2, .330], [-.400, -.2, .470]] : [[.182, .016, .064], [.226, .012, .025], [.248, -.080, -.030], [.260, -.2, -.110], [.215, -.2, -.215], [.090, -.2, -.290], [-.030, -.2, -.300]]), 30), t => .0018 + .0078 * (1 - t) ** .8, FEST, { seiten: 6, streifen: BA, meter: .3, farbe: hell, beule: .05, saat: f });
  for (const P of [[[.085, -.070, .115], [.105, -.105, .100], [.135, -.2, .100], [.170, -.2, .150], [.180, -.2, .215]], [[.040, -.062, .080], [.050, -.100, .055], [.066, -.2, .030], [.100, -.2, .010], [.125, -.2, .030]]]) seil(N, kurve(boden(P.map(([x, y, z]) => [x * f, y, z])), 10), t => .0045 * (1 - .7 * t), FEST, { seiten: 5, streifen: BA, meter: .2, farbe: hell, beule: .05, saat: f * 3 });
}
const karten = await bilder(e2.felder, { farbeQ: 76, normalQ: 58, normalB: KARTE, rauB: 256, rauQ: 44 });

// ---- Augen: im Tod trüb
const augen = netzUV(); for (const f of [-1, 1]) { const m = [0, .040, .165], r = .0115; { let x = .15; while (haut(x * f, m[1], m[2]) < 0) x += .0005; m[0] = (x - r * .45) * f; } const U = 12, V = 8, ab = augen.pos.length / 3, blick = einheit([f * .9, .38, -.2]); for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const a = i / V * Math.PI, b = j / U * 6.283, n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], v = n[0] * blick[0] + n[1] * blick[1] + n[2] * blick[2], [p, nn] = lege(m.map((c, k) => c + n[k] * r), n); eckeUV(augen, p, nn, v > .84 ? [.19, .19, .17] : v > .60 ? [.30, .25, .14] : [.05, .045, .035], FEST, [0, 0]); if (i < V && j < U) { const e = ab + i * (U + 1) + j, g = e + U + 1; augen.idx.push(e, e + 1, g, e + 1, g + 1, g); } } }

// ---- Datei: ohne Skelett, es bewegt sich nichts mehr
const d = new Document(); d.createBuffer(); const szene = d.createScene('Altwels'), summe = schreibe(d, szene, null, [{ name: 'Haut', netz: N, bilder: karten, doppelt: true, raster: 4096 }, { name: 'Augen', netz: augen, rau: .22, raster: 8192 }]);
for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('JOINTS_0', null).setAttribute('WEIGHTS_0', null);
szene.listChildren().find(k => k.getName() === 'Haut').setExtras({ lang: LANG, raum: +raum.toFixed(3) });
d.createExtension(EXTTextureWebP).setRequired(true); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await d.transform(prune({ keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
await io.write(ziel, d); console.log(`${ziel}: ${summe} Dreiecke, ${raum.toFixed(3)} m³, ${((await stat(ziel)).size / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
