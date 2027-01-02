/**
 * D760: spielbare Brachgängerin aus der Detailstudie `assets/referenz/duo03` (1.419.252 Dreiecke, `tools/kopfstudie.mjs`).
 *
 *   node tools/heldfein.mjs [ausgabe.glb]
 *
 * Reines Node, kein Blender: `meshoptimizer` verringert Flächen entlang der vorhandenen Ecken, Gewichte und UVs
 * bleiben deshalb die der Studie. Das Haar baut `haarbau.mjs` neu, Brauen und Wimpern werden flache Bänder.
 * Seit D773 kommt der Kopf samt Augen und Mimik aus `menschkopf.mjs`, seine Hautfarbe aus `menschhaut.mjs`.
 * Skelett, Ruhepose und die übrigen Frisuren kommen aus `assets/referenz/brachgaengerin.glb`; beide Quellen haben
 * bitgleiche Bindematrizen, `held-clips.glb` spielt unverändert. Alles mit gleichem Material wird ein Netz.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRTextureTransform } from '@gltf-transform/extensions';
import { prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { ansatzabstand, ansatzmass, baueHaar, hebeKnoten, kopfhaut, MITTE, laufeAus, senkeKappe, haarbild, FELDER, KRANZ, strichfeld, VOLL } from './haarbau.mjs';
import { baueKurzhaar } from './haarkurz.mjs';
import { baueFotohaar, brauenhaare, ergraut, feinbild, fotofarbe } from './haarfoto.mjs';
import { baueBart } from './bartfoto.mjs';
import { baueAugen, baueMund, baueKopf, FIGUR, MIMIK, NAME } from './menschkopf.mjs';
import { lidhaut } from './lidhaut.mjs';
import { augenbild, brauenhoehe, narbenabstand, zielhaut } from './menschhaut.mjs';
import { glaetteNaht, haarschatten, selbstschatten } from './selbstschatten.mjs';
import { raster } from './kleidbau.mjs';
import * as THREE from 'three';
import { unterKragen, verringere } from './magdteile.mjs';
import { handnetz, LAGEN, magdkleid, maleHaende, stoffbild as magdstoff } from './magdkleid.mjs';
import { AXTTIEFE, GAENGERLAGEN, grundhaut, schossAnlegen, sprintAnlegen, lagenAnlegen, saumkante, gaengerkleid, haengeTasche, hoseDrunter, teileTasche } from './gaengerkleid.mjs';
import { liesFall } from './foersterfall.mjs';
import { faltenvergleich, FILZ_R0, VORHER, westenabgleich } from './mess/foersterstoff.mjs';
import { faltenort } from './faltenkarte.mjs';
import { scanlagen } from './schneiderei/stoffkarten.mjs';
import { abriebort, gaengerabrieb, faltenbahn, lichtfaktor, feinprobe, lehmort, lehmkarte, lederlinien, RUHIG } from './schneiderei/gaengerabrieb.mjs';
import { besohle } from './schneiderei/stiefel.mjs';
import { deckenrolle, inLeinen, taschenfall } from './schneiderei/umhaengetasche.mjs';
import { BEWOHNERLAGEN, bewohnerkleid, KRAGENMASS } from './bewohnerkleid.mjs';
import { brustbein } from './brustbein.mjs';
import { BEWOHNER } from './bewohnerschnitt.mjs';
import { halsweg, koerperwechsel, versetze } from './koerperwechsel.mjs';

/** D920: `FIGUR=magd` baut die Magd auf demselben Weg: eigener Kopf, eigenes Haar, Kleidung aus `magdkleid.mjs`. Von der Studie bleiben Auge, Braue, Haarkappe und Hose. */
/** D1343: Der Brachgänger entsteht wie sie und bekommt zuletzt Männerkörper und -skelett (`koerperwechsel.mjs`). */
const STOFFPROBE = NAME === 'foerster' && ['4','5'].includes(process.env.FOERSTERSTOFF)
  ? Number(process.env.FOERSTERSTOFF) : false;
const MANNKOPF = [0, .0502, .0065] /* Kopfgelenk des Mannes gegen ihres, Meter */, GAENGERMANN = NAME === 'brachgaenger', MAGD = NAME !== 'brachgaengerin' && !GAENGERMANN, KURZ = !!FIGUR.haar?.kranz, FOTOHAAR = FIGUR.haar?.strich === 'foto', FEINBILD = !!FIGUR.haar?.foto, REIN = !!FIGUR.haar?.rein, /* D1228: Strähnenbild ohne graue Haare */
  /** D929: Bursche, Wirt und die Alte tragen eigene Kleidung (`bewohnerkleid.mjs`), die Männer ein eigenes Skelett. */
  DORF = BEWOHNERLAGEN[NAME], MANN = NAME in KRAGENMASS && FIGUR.geschlecht === 'male', BRUST = NAME in KRAGENMASS /* Hemd mit offenem Ausschnitt, darunter Brusthaut (D1354: auch die Schmiedin) */, AUSGABE = process.argv[2] ?? (STOFFPROBE ? `.cache/d1575-foerster-${STOFFPROBE}.glb` : `public/figuren/held/${MANN || GAENGERMANN ? 'm' : 'w'}-${MAGD ? NAME : 'waldlaeufer'}-fein.glb`);
const vorherBild = STOFFPROBE === 5 ? VORHER :
  process.env.FOERSTERVORHER ?? '.cache/bilder/kleid-foerster/r0/mass-m-foerster-stand.png';
const filzabgleich = STOFFPROBE ? await westenabgleich(vorherBild, STOFFPROBE === 5 ? FILZ_R0 : undefined) : null;
const MAGDZIEL = { Jacke: 8800, Halsbund: 1500, Knoepfe: 220, Schuerze: 5600, Baender: 2200, Hemdkragen: 1700, Hemdbrust: 900, Stiefel: 3600, Hose: 2600, Haende: 5200 };
const DORFZIEL = {
  bursche: { Hemd: 8600, Hemdkragen: 1400, Hose: 6600, UmschlagL: 640, UmschlagR: 640, Guertel: 620, AermelL: 860, AermelR: 860, Stiefel: 3400, Sohle: 700, Senkel: 700, Knoepfe: 260, Stiche: 700, Haende: 4800 },
  wirt: { Hemd: 5400, Weste: 5400, Hemdkragen: 1400, Hose: 6200, UmschlagL: 300, UmschlagR: 300, Westenkante0: 900, Westenkante1: 380, Westenkante2: 380, Guertel: 560, Stiefel: 3400, Sohle: 700, Senkel: 700, Knoepfe: 500, Stiche: 500, Haende: 3600 },
  alte: { Jacke: 7800, Bund: 2600, BundL: 460, BundR: 460, Unterrock: 1500, Rock: 5200, Rockbund: 480, Oberteil: 1100, Struempfe: 800, Stiefel: 3900, Sohle: 760, Senkel: 1500, Knoepfe: 300, Haende: 3600 },
  // D1353, D1354
  // D1573: Mehr Kanten am Knie, Armloch und Leder, weniger unter
  // den Kantenbändern und an den kleinen Beschlägen. Grenze bleibt 90.000.
  foerster: { Hemd: 9140, Weste: 4900, Westenkragen: 760, Hemdkragen: 1770, Hose: 9450,
    ManschetteL: 460, ManschetteR: 460, UmschlagL: 410, UmschlagR: 410, Westenkante0: 770,
    Leiste: 210, Guertel: 350, Schlaufen: 130, Stiefel: 3850, Sohle: 1110, Senkel: 1440,
    Oesen: 480, Oesenleiste: 680, Knoepfe: 340, Hemdknoepfe: 300, Stiche: 390, Westenstiche: 150, Haende: 3500 },
  schmiedin: { Hemd: 6000, Hemdkragen: 1500, Hose: 2700, UmschlagL: 300, UmschlagR: 300, AermelL: 800, AermelR: 800, Schurz: 5000, Riemen: 2200, Nieten: 200, Stiefel: 3400, Sohle: 700, Senkel: 700, Knoepfe: 120, Haende: 4800 },
}[NAME];
/** Weg vom Kopf der Brachgängerin zum Kopf des Männerskeletts. Der Bau rechnet bis zum Schluss an ihrem Ort, dort liegen alle Höhen von Gesicht, Hals und Haar. */
const WEG_MANN = MANN ? [0, .0502, .0065] : [0, 0, 0], rueckeP = (P, v) => P.map((x, i) => x + v * WEG_MANN[i % 3]);
/** D935: So viel tiefer sitzt der Kopf der Bewohner, Meter. Sie hatten den langen Hals der Brachgängerin geerbt, vom Kinn zur Halsgrube 96 mm bei der Magd. */
const KURZHALS = { magd: .022, bursche: .016, wirt: .014, alte: .01, foerster: .014, schmiedin: .02 }[NAME] ?? 0;
/** D923: `KLEIDUNG=neu` ersetzt Jacke, Kapuzenumhang, Taschen und Hände der Studie durch die simulierte Kleidung aus `gaengerkleid.mjs`. */
const NEU = !MAGD && process.env.KLEIDUNG === 'neu', EIGEN = MAGD || NEU;
const NEUZIEL = { Feldjacke: 8100, Schultertuch: 2000, Pullover: 520, Buendchen: 560, Hemdschoss: 1000, Haende: 3300, Kapuzensack: 1800, Knoepfe: 600, Stiche: 740 };
/** D1818: `HOSE=<datei>` ersetzt die Beine der Studie durch die geschneiderte Hose (`schneiderei/gaengerhose.mjs`). `HOSENZIEL` ist ihre Dreieckzahl. */
/** D1823: Abriebkarte der Jacke aus `tools/schneiderei/gaengerabrieb.mjs`, `gaengerkleid.mjs` liest denselben Schalter. */
const ABRIEB = NEU && process.env.ABRIEB;
if (ABRIEB) { sharp.cache(false); sharp.concurrency(1); }
// D1836 · Beim Vereinfachen die Grate des Umschlags und den gewellten Saum erhalten.
if (ABRIEB) Object.assign(NEUZIEL, { Feldjacke: 18300, Knoepfe: 1600, Strickpullover: 2200, Rippbund: 1400, Unterhemd: 500, Hemdschoss: 3000, Buendchen: 840, Kapuzensack: 4510, Schultertuch: 3690 });
const HOSE = process.env.HOSE, HOSENZIEL = { Hose: +(process.env.HOSENZIEL ?? (ABRIEB ? 15500 : 8000)), Hosenbesatz: 700 };
const WEG = /^(BL_Jacke|BL_Kapuze|BL_Kapuzenfutter|BL_Kapuzenfalz_und_Naht|BL_Halsbeleg|BL_Ellenbogenflicken|BL_Flickstiche|Female_Ranger_Arms)$/;
/** Zieldreiecke je Netz der Studie. Kopf und Stiefel tragen die Nahansicht, der Rest steht in Spielentfernung. */
const ZIEL = {
  BL_Jacke: 5600, Kragen: 2600, Female_Ranger_Legs: 4200, Female_Ranger_Feet: 4400, Haargrund: 1900, BL_Halsbeleg: 1900,
  'BL_Taschenklappe/Brachland · gewalktes Leder': 2250,
  'BL_Taschenklappe/Brachland · Wollköper': 2250, 'BL_Taschenklappe/Brachland · mattes Messing': 900,
  BL_Faltmass: 60, BL_Faltmassgelenk: 90,
};
if (NEU) Object.assign(ZIEL, { Female_Ranger_Legs: 3500, Female_Ranger_Feet: 3400, Kragen: 2200, 'BL_Taschenklappe/Brachland · gewalktes Leder': ABRIEB ? 640 : 1000, 'BL_Taschenklappe/Brachland · Wollköper': ABRIEB ? 640 : 1000 });
/** Anteil der behaltenen Strähnen, höchstens so viele Stützstellen je Band (nur wo die Sehne mehr als `KRUMM` abweicht), Verbreiterung gegen die ausgedünnte Deckung. */
const STRAEHNEN = {
  'Brauen und Wimpern': [.6, 3, 1.35, .0004, .0001],
};

/** Meter. Unter einem Millimeter bleibt die Sehne in der Spielkamera unsichtbar, am Knoten zählt jede Biegung. */
const KRUMM = .0016;
/** Strähnen der Studie. Verringert zerfielen sie; `haarbau.mjs` führt an ihrer Stelle Karten über dieselbe Kopfhaut. */
const ERSETZT = ['Haar_Long', 'Schlaefen', 'Scheitel', 'Lose Locken', 'Schlaefenlocken', 'Deckhaar', 'Seitenhaare'];

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const basis = await io.read('assets/referenz/brachgaengerin.glb');
const studie = await io.read('assets/referenz/duo03/brachgaengerin.glb');
const wurzel = basis.getRoot(), haut = wurzel.listSkins()[0];
const bindung = h => new Map(h.listJoints().map((g, i) => [g.getName(), h.getInverseBindMatrices().getElement(i, [])]));
{ // Voraussetzung für die Übernahme der Gewichte.
  const a = bindung(haut), b = bindung(studie.getRoot().listSkins()[0]);
  assert.deepEqual([...a.keys()], [...b.keys()], 'Gelenkfolge');
  for (const [n, m] of a) m.forEach((v, i) => assert(Math.abs(v - b.get(n)[i]) < 1e-5, 'Bindung ' + n));
}

/** @typedef {{pos:number[],nor:number[],uv:number[],far:number[],gel:number[],gew:number[],idx:number[]}} Netz */
const leer = () => ({ pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [] });
function lies(p, netz, faktor = [1, 1, 1]) {
  const n = leer(), z = p.getAttribute('POSITION').getCount(), e = [];
  const feld = (sem, liste, breite, ersatz) => {
    const a = p.getAttribute(sem);
    for (let i = 0; i < z; i++) { if (a) a.getElement(i, e); for (let k = 0; k < breite; k++) liste.push(a ? e[k] : ersatz[k]); }
  };
  feld('POSITION', n.pos, 3); feld('NORMAL', n.nor, 3); feld('TEXCOORD_0', n.uv, 2, [0, 0]);
  feld('COLOR_0', n.far, 3, [1, 1, 1]); feld('JOINTS_0', n.gel, 4); feld('WEIGHTS_0', n.gew, 4);
  for (let i = 0; i < n.far.length; i++) n.far[i] *= faktor[i % 3];
  n.idx = [...p.getIndices().getArray()];
  const lid = p.listTargets().find((_, i) => (netz.getExtras().targetNames ?? [])[i] === 'Lidschluss');
  if (lid) for (const [k, sem] of [['lid', 'POSITION'], ['lidn', 'NORMAL']]) {
    n[k] = []; for (let i = 0; i < z; i++) { lid.getAttribute(sem).getElement(i, e); n[k].push(e[0], e[1], e[2]); }
  }
  return n;
}
function dazu(ziel, n) {
  const ab = ziel.pos.length / 3;
  for (const k of ['pos', 'nor', 'uv', 'far', 'gel', 'gew', 'lid', 'lidn', 'mimik', 'mimikn', 'art', 'lage']) if (n[k]) { ziel[k] ??= []; for (const v of n[k]) ziel[k].push(v); }
  for (const i of n.idx) ziel.idx.push(i + ab);
}
/**
 * D1350: Beim Ausdünnen klappen an eng gerafften Stellen einzelne Dreiecke um und zeigen ihre dunkle Innenseite, das sah am Hosenbein aus wie ein Loch. Liefert ihre Ecken.
 * Massstab ist die Richtung der Umgebung, zwei Kanten weit und nach Fläche gewichtet. (Die Ecken zu verschieben hilft nicht: Der Stoff verzog sich dabei bis zu 36 mm.)
 */
function umgeklappt(n) {
  const nr = new Map(), von = [], D = [], ecke = [], nach = [], aus = new Set(), p = i => n.pos.slice(3 * i, 3 * i + 3), plus = (a, b) => { for (let k = 0; k < 3; k++) a[k] += b[k]; return a; };
  for (let i = 0; i < n.pos.length / 3; i++) { const s = p(i).map(v => Math.round(v * 2e4)).join(); if (!nr.has(s)) { nr.set(s, nr.size); ecke.push([0, 0, 0]); nach.push(new Set()); } von.push(nr.get(s)); }
  for (let t = 0; t < n.idx.length; t += 3) { const e = n.idx.slice(t, t + 3), [a, b, c] = e.map(p), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; D.push([e, f]); for (const i of e) { plus(ecke[von[i]], f); for (const j of e) nach[von[i]].add(von[j]); } }
  const weit = nach.map(l => { const s = [0, 0, 0]; for (const j of l) plus(s, ecke[j]); const g = Math.hypot(...s) || 1; return s.map(v => v / g); });
  for (const [e, f] of D) { const r = e.reduce((s, i) => plus(s, weit[von[i]]), [0, 0, 0]); if (f[0] * r[0] + f[1] * r[1] + f[2] * r[2] < 0) for (const i of e) aus.add(i); }
  return aus;
}
/** Farbe des sauberen Tuchs und Kachelmass (m je Bildbreite) der bisherigen Hose: Die neue trägt denselben Stoff. Unter 68 cm sitzt schon der Lehm, er machte die neue braun. */
function beinstoff(n) {
  const mittel = [0, 1, 2].map(k => { let s = 0, z = 0; for (let i = 0; i < n.far.length; i += 3) if (n.pos[i + 1] > .68) { s += n.far[i + k]; z++; } return s / z; }), l = [];
  for (let t = 0; t < n.idx.length; t += 3) { const [a, b] = n.idx.slice(t, t + 2), m = Math.hypot(...[0, 1, 2].map(k => n.pos[3 * a + k] - n.pos[3 * b + k])), u = Math.hypot(n.uv[2 * a] - n.uv[2 * b], n.uv[2 * a + 1] - n.uv[2 * b + 1]); if (u > 1e-5 && m > 1e-4) l.push(m / u); }
  l.sort((a, b) => a - b); const kachel = ABRIEB ? .27 : l[l.length >> 1]; console.log('Hosenstoff', mittel.map(v => v.toFixed(3)).join(' '), 'Kachel', kachel.toFixed(3), 'm'); return { mittel, kachel };
}
/** Unbenutzte Ecken fallen weg. */
function raeume(n) {
  const neu = new Map(), aus = leer();
  if (n.lid) { aus.lid = []; aus.lidn = []; } if (n.lage) aus.lage = []; if (n.steh) aus.steh = []; if (n.mimik) { aus.mimik = []; aus.mimikn = []; }
  const M = 3 * MIMIK.length; // Ohne diese beiden Felder verloren Magd, Alte, Bursche und Wirt alle Ausdrücke (D934).
  for (const i of n.idx) {
    if (!neu.has(i)) {
      neu.set(i, neu.size);
      for (const [k, b] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3], ['gel', 4], ['gew', 4], ...(n.lid ? [['lid', 3], ['lidn', 3]] : []), ...(n.lage ? [['lage', 1]] : []), ...(n.steh ? [['steh', 3]] : []), ...(n.mimik ? [['mimik', M], ['mimikn', M]] : [])])
        for (let j = 0; j < b; j++) aus[k].push(n[k][i * b + j]);
    }
    aus.idx.push(neu.get(i));
  }
  return aus;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const klemme = v => Math.min(1, Math.max(0, v));
const eins = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** Röhrchen → Band. Ein Ring sind drei bis fünf aufeinanderfolgende Ecken; Inseln liegen am Stück im Netz. */
function baender(n, [anteil, stuetzen, breite, weit, schmal], mitte, gilt = () => true) {
  const z = n.pos.length / 3, eltern = Int32Array.from({ length: z }, (_, i) => i);
  const w = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  for (let i = 0; i < n.idx.length; i += 3) { eltern[w(n.idx[i])] = w(n.idx[i + 1]); eltern[w(n.idx[i + 1])] = w(n.idx[i + 2]); }
  const inseln = new Map();
  for (let i = 0; i < z; i++) { const r = w(i); (inseln.get(r) ?? inseln.set(r, []).get(r)).push(i); }
  // Ringgrösse aus dem Netz, nicht aus der Teilbarkeit: 35 Dreierringe haben auch 105 = 21 × 5 Ecken. In einem Röhrchen
  // liegen benachbarte Ringe genau eine Ringgrösse auseinander, der grösste Eckabstand je Dreieck ist höchstens 2s − 1.
  const spanne = new Map(), zahl = new Map();
  for (let i = 0; i < n.idx.length; i += 3) {
    const d = [n.idx[i], n.idx[i + 1], n.idx[i + 2]], r = w(d[0]), sp = Math.max(...d) - Math.min(...d);
    spanne.set(r, Math.max(spanne.get(r) ?? 0, sp)); zahl.set(r, (zahl.get(r) ?? 0) + 1);
  }
  const aus = leer(); let nr = 0, genommen = 0;
  if (n.lid) { aus.lid = []; aus.lidn = []; } if (n.mimik) { aus.mimik = []; aus.mimikn = []; }
  for (const [wurzelEcke, ecken] of inseln) {
    if (!gilt(n.pos.slice(3 * ecken[0], 3 * ecken[0] + 3))) continue;
    // Gleichmässig über die Wuchsfolge auslassen, damit keine Schneise entsteht.
    nr++; if (Math.floor(nr * anteil) === Math.floor((nr - 1) * anteil)) continue;
    // Zwei Ecken je Ring: Brauen und Wimpern der Studie sind schon flache Bänder.
    const t = zahl.get(wurzelEcke), passt = t === ecken.length - 2 ? [2] : [3, 4, 5].filter(s => ecken.length % s === 0 && ecken.length / s >= 2 && [0, s - 2, 2 * (s - 2)].includes(t - 2 * s * (ecken.length / s - 1)));
    const seiten = passt.find(s => spanne.get(wurzelEcke) <= 2 * s - 1 && spanne.get(wurzelEcke) >= s) ?? passt[0];
    assert(seiten && ecken.at(-1) - ecken[0] === ecken.length - 1, 'Strähne ohne Ringfolge: ' + ecken.length);
    const punkt = i => n.pos.slice(3 * i, 3 * i + 3), ringe = [];
    for (let r = 0; r < ecken.length; r += seiten) {
      const e = ecken.slice(r, r + seiten), m = [0, 0, 0], f = [0, 0, 0];
      for (const i of e) for (let k = 0; k < 3; k++) { m[k] += n.pos[3 * i + k] / seiten; f[k] += n.far[3 * i + k] / seiten; }
      const l = [0, 0, 0]; if (n.lid) for (const i of e) for (let k = 0; k < 3; k++) l[k] += n.lid[3 * i + k] / seiten;
      ringe.push({ m, f, l, r: Math.max(...e.map(i => Math.hypot(...sub(punkt(i), m)))), i: e[0] });
    }
    // Stützstellen dort behalten, wo die Mittellinie am stärksten von der Sehne abweicht.
    const wahl = [0, ringe.length - 1];
    while (wahl.length < Math.min(stuetzen, ringe.length)) {
      let best = -1, wo = -1;
      for (let s = 0; s + 1 < wahl.length; s++) {
        const a = ringe[wahl[s]].m, d = sub(ringe[wahl[s + 1]].m, a), l2 = dot(d, d) || 1e-12;
        for (let i = wahl[s] + 1; i < wahl[s + 1]; i++) {
          const v = sub(ringe[i].m, a), t = dot(v, d) / l2, ab = Math.hypot(...v.map((x, k) => x - t * d[k]));
          if (ab > best) { best = ab; wo = i; }
        }
      }
      if (wo < 0 || best < KRUMM && wahl.length > 2) break;
      wahl.push(wo); wahl.sort((a, b) => a - b);
    }
    const ab = aus.pos.length / 3; genommen++;
    const dick = Math.max(...ringe.map(r => r.r));
    wahl.forEach((ri, s) => {
      const r = ringe[ri], tang = eins(sub(ringe[Math.min(ri + 1, ringe.length - 1)].m, ringe[Math.max(ri - 1, 0)].m));
      const aussen = eins(sub(r.m, mitte)), quer = eins(kreuz(tang, aussen)), normale = eins(kreuz(quer, tang));
      // Begrenzt: Zu breite Karten stehen am Scheitel ab, zu schmale flimmern.
      const spitze = s === wahl.length - 1, halb = Math.min(weit, Math.max(schmal, Math.max(r.r, spitze ? dick * .3 : dick * .75) * breite)) * (spitze ? .7 : 1);
      for (const v of [-1, 1]) {
        aus.pos.push(...r.m.map((x, k) => x + v * halb * quer[k]));
        // Licht folgt überwiegend der Kopfform. Reine Bandnormalen zerlegen das Haar in schwarze und kupferne Streifen.
        aus.nor.push(...eins(normale.map((x, k) => .45 * x + .55 * aussen[k] + v * .3 * quer[k])));
        aus.uv.push((nr * 7 % 5 + .5 + v * .46) / 6, .01 + .98 * s / (wahl.length - 1)); aus.far.push(...r.f);
        if (n.lid) { aus.lid.push(...r.l); aus.lidn.push(0, 0, 0); }
        if (n.mimik) { const b = 3 * MIMIK.length; aus.mimik.push(...n.mimik.slice(b * r.i, b * r.i + b)); aus.mimikn.push(...new Array(b).fill(0)); }
        aus.gel.push(...n.gel.slice(4 * r.i, 4 * r.i + 4)); aus.gew.push(...n.gew.slice(4 * r.i, 4 * r.i + 4));
      }
      if (s) { const a = ab + 2 * s; aus.idx.push(a - 2, a - 1, a, a, a - 1, a + 1); }
    });
  }
  return Object.assign(aus, { genommen, gesamt: inseln.size });
}

// ---- Teile der Studie einsammeln
/**
 * Schnitt der Studie: tailliert auf 28 cm. Das Zielbild zeigt eine gerade, weite Arbeitsjacke mit lockeren Ärmeln. Alles, was
 * auf der Jacke sitzt (Gurt, Taschen, Knöpfe, Futter, Hemd), läuft durch dieselbe Verformung und bleibt deshalb aufliegend.
 * Mehr Weite trägt die Bewegung nicht: Bei +25 % an der Taille sinken im Lauf 7 % der Armecken in die Jacke, bei +13 % 5 %, ohne Schnitt 3 %.
 */
const WEITE = [[.84, 1.05, 1.05], [.95, 1.08, 1.08], [1.05, 1.1, 1.1], [1.16, 1.13, 1.12], [1.26, 1.08, 1.07], [1.36, 1, 1]];
function jackenweite([x, y, z]) {
  const s = Math.abs(x), arm = klemme((s - .25) / .08) * klemme((.64 - s) / .16), o = [x, y, z];
  if (arm > 0) { o[1] = 1.42 + (y - 1.42) * (1 + .1 * arm) - .006 * arm; o[2] = .05 + (z - .05) * (1 + .1 * arm); }
  if (s < .3 && y < 1.36) {
    const i = Math.max(1, WEITE.findIndex(w => w[0] >= y)), [a, b] = [WEITE[i - 1], WEITE[i]], t = klemme((y - a[0]) / (b[0] - a[0])), w = t * t * (3 - 2 * t);
    o[0] = x * (a[1] + (b[1] - a[1]) * w); o[2] = .025 + (z - .025) * (a[2] + (b[2] - a[2]) * w);
  }
  return o;
}
function schneide(n, weite = jackenweite) {
  for (let i = 0; i < n.pos.length; i += 3) {
    const p = n.pos.slice(i, i + 3), N = eins(n.nor.slice(i, i + 3)), hilf = Math.abs(N[1]) < .8 ? [0, 1, 0] : [1, 0, 0], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const t = eins(kreuz(hilf, N)), b = kreuz(N, t), q = weite(p), e = 1e-4, d = r => weite(p.map((v, k) => v + r[k] * e)).map((v, k) => v - q[k]), neu = eins(kreuz(d(t), d(b)));
    for (let k = 0; k < 3; k++) { n.pos[i + k] = q[k]; n.nor[i + k] = neu[k]; }
  }
}
/** Weiches Rauschen im Raum, Werte 0 … 1, `m` = Fleckgrösse in Metern. */
function krume(p, m, saat) {
  const g = p.map(v => Math.floor(v / m)), f = p.map((v, k) => { const t = v / m - g[k]; return t * t * (3 - 2 * t); }); let s = 0;
  for (let e = 0; e < 8; e++) { const o = [e & 1, e >> 1 & 1, e >> 2], h = Math.sin((g[0] + o[0]) * 127.1 + (g[1] + o[1]) * 311.7 + (g[2] + o[2]) * 74.7 + saat) * 43758.5453; s += (h - Math.floor(h)) * o.reduce((a, v, k) => a * (v ? f[k] : 1 - f[k]), 1); }
  return s;
}
/** Getrockneter Lehm nach dem Zielbild: am Saum und an den Knien der Hose, am Stiefel von der Sohle her. Lineare Farbe. */
function beschmutze(n, stiefel) {
  const lehm = [.15, .1, .058];
  for (let i = 0; i < n.pos.length; i += 3) {
    const p = n.pos.slice(i, i + 3), y = p[1], fleck = .6 * krume(p, .045, 3) + .4 * krume(p, .017, 9);
    const nah = stiefel ? .25 + .75 * klemme((.13 - y) / .11) : Math.max(klemme((.42 - y) / .26), .75 * klemme(1 - Math.abs(y - .52) / .13) * klemme((.05 - p[2]) / .06));
    const a = klemme((fleck - .78 + .62 * nah) * 3.2) * (stiefel ? .7 : .75);
    for (let k = 0; k < 3; k++) n.far[i + k] = n.far[i + k] * (stiefel ? .62 : 1) * (1 - a) + lehm[k] * a;
  }
}
const stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const buckel = (a, b, c, d, v) => stufe(a, b, v) * stufe(d, c, v);
/** Mittellinie der Brauen je 2 mm Abstand von der Gesichtsmitte. `schlanke` zieht sie auf die gemessene Dicke zusammen (Zielbild 28 statt 37 Punkte). */
const BRAUENFELD = .002; let brauenlinie;
/** Brauenlinie des Zielbilds: Abstand zur Gesichtsmitte → Höhe über den Pupillen, in mm (Dunkelschwerpunkt je Spalte, beide Seiten gemittelt). */
const zielbraue = x => 1.6524 + brauenhoehe(x * 1000) / 1000;
/** Vorderste Fläche als Höhenfeld (1 mm) über der Augenpartie, z an der Stelle (x, y). */
function hoehenfeld(n) {
  const X0 = -.075, Y0 = 1.63, B = 150, H = 90, f = new Float32Array(B * H).fill(9);
  for (let t = 0; t < n.idx.length; t += 3) { const P = [0, 1, 2].map(k => 3 * n.idx[t + k]).map(i => [(n.pos[i] - X0) * 1000, (n.pos[i + 1] - Y0) * 1000, n.pos[i + 2]]), D = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (!D || P.every(p => p[1] < 0) || P.every(p => p[1] > H) || P.every(p => p[2] > 0)) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(...P.map(p => p[1])))); y <= Math.min(H - 1, Math.max(...P.map(p => p[1]))); y++) for (let x = Math.max(0, Math.ceil(Math.min(...P.map(p => p[0])))); x <= Math.min(B - 1, Math.max(...P.map(p => p[0]))); x++) { const u = ((x - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (y - P[0][1])) / D, v = ((P[1][0] - P[0][0]) * (y - P[0][1]) - (x - P[0][0]) * (P[1][1] - P[0][1])) / D; if (u < 0 || v < 0 || u + v > 1) continue; const z = P[0][2] + u * (P[1][2] - P[0][2]) + v * (P[2][2] - P[0][2]); if (z < f[y * B + x]) f[y * B + x] = z; } }
  return (x, y) => { const a = Math.min(B - 1.01, Math.max(0, (x - X0) * 1000)), b = Math.min(H - 1.01, Math.max(0, (y - Y0) * 1000)), i = a | 0, j = b | 0, p = a - i, q = b - j; return (f[j * B + i] * (1 - p) + f[j * B + i + 1] * p) * (1 - q) + (f[(j + 1) * B + i] * (1 - p) + f[(j + 1) * B + i + 1] * p) * q; };
}
/** Braue in der unveränderten Studie: Dort trennt eine Lücke sie von Wimpern und Ansatzhaar. Nach dem Umzug auf den neuen Kopf überlappen die Höhen, einzelne Strähnen rissen (D779). */
const istBraue = ([x, y]) => y > (Math.abs(x) < .02 ? 1.6554 : 1.6583) && y < 1.6774 && Math.abs(x) < .06;
function schlanke(n, flaeche, braue) {
  const f = new Map(); for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3); if (!braue[i / 3]) continue; const k = Math.floor(Math.abs(p[0]) / BRAUENFELD), g = f.get(k) ?? [0, 0]; g[0] += p[1]; g[1]++; f.set(k, g); }
  brauenlinie = x => { const t = Math.abs(x) / BRAUENFELD - .5, k = Math.floor(t); let s = 0, w = 0; for (let j = -2; j <= 3; j++) { const g = f.get(k + j); if (!g || g[1] < 40) continue; const q = Math.exp(-((t - k - j) ** 2) / 3); s += q * g[0] / g[1]; w += q; } return w > .4 ? s / w : null; };
  for (let i = 0; i < n.pos.length; i += 3) { const p = n.pos.slice(i, i + 3); if (!braue[i / 3]) continue; const m = brauenlinie(p[0]); if (m !== null) { const ab = Math.max(-.0025, Math.min(-.0009, p[2] - flaeche(p[0], p[1]))); const s = Math.abs(p[0]), x = Math.sign(p[0]) * (s < .02 ? s : .02 + (s - .02) * .8); n.pos[i] = x; n.pos[i + 1] = zielbraue(x) + (p[1] - m) * (1 - .3 * stufe(.036, .052, Math.abs(x))); n.pos[i + 2] = flaeche(x, n.pos[i + 1]) + ab; } }
}
/** Die Braue zeichnet das Hautbild (D779). Von den Haaren der Studie bleiben nur die Wimpern: Über der gemalten Braue lasen sie sich im Spiel als schwarze Punkte (Magd D938, Brachgängerin D939). */
function lichte(n) {
  const idx = [], mm = i => [-1000 * n.pos[3 * i], 1000 * (n.pos[3 * i + 1] - 1.6524)];
  for (let t = 0; t < n.idx.length; t += 3) { const e = n.idx.slice(t, t + 3), m = [0, 1].map(k => (mm(e[0])[k] + mm(e[1])[k] + mm(e[2])[k]) / 3); if (m[1] < brauenhoehe(m[0]) - 6 || Math.abs(m[0]) < 6) idx.push(...e); }
  n.idx = idx; return n;
}
/** Neuer Kopf an der Stelle des alten (D772). Haarkappe, Knoten und Brauen der Studie wandern mit der Kopfhaut. */
/** `ZWISCHEN=<ordner>` hebt Kopfnetz und Hautbild auf: Beim Feilen an Haar und Kleidung spart das rund eine Minute. Der Schlüssel deckt Quelltext, Kopfform und Eingaben ab. */
const kopfplan = () => { const t = readFileSync('tools/menschkopf.mjs', 'utf8'), a = t.indexOf('export const FIGUREN'), e = t.indexOf('export const NAME'); assert(a > 0 && e > a); const { ansatz, kranz, foto, unten, grundton } = FIGUR.haar ?? {}; return Buffer.from(t.slice(0, a) + t.slice(e) + JSON.stringify({ ...FIGUR, haar: FIGUR.haar && { ansatz, kranz, foto, unten, grundton } })); }; // Vom Haar gehen nur diese fünf Werte in Kopf und Haut ein: Wer an Karten feilt, rechnet die Haut nicht neu (D1228).
const QUELLEN = process.env.ZWISCHEN ? [kopfplan(), ...['tools/menschhaut.mjs', 'tools/haarbau.mjs' /* Haarlinie auf der Haut */, FIGUR.netz].map(d => readFileSync(d))] : []; // Gleich beim Start gelesen: Wer während des Baus weiterschreibt, legte sonst Altes unter neuem Schlüssel ab.
async function merke(name, eingaben, baue) {
  const ordner = process.env.ZWISCHEN; if (!ordner) return baue(); const h = createHash('sha1').update(serialize(eingaben)); for (const q of QUELLEN) h.update(q);
  const datei = join(ordner, `${NAME}-${name}-${h.digest('hex').slice(0, 16)}.bin`); if (existsSync(datei)) return deserialize(readFileSync(datei));
  const wert = await baue(); mkdirSync(ordner, { recursive: true }); writeFileSync(datei, serialize(wert)); return wert;
}
const kopfknoten = studie.getRoot().listNodes().find(k => k.getName() === 'Kopf'), altkopf = lies(kopfknoten.getMesh().listPrimitives()[0], kopfknoten.getMesh()); let gebaut; const echt = () => gebaut ??= baueKopf(altkopf);
const neukopf = await merke('kopf', [altkopf], () => { const { netz, augen, lidkante, lippen } = echt(); return { netz, augen, lidkante, lippen }; });
const kopfgelenk = haut.listJoints().findIndex(g => g.getName() === 'Head');
const ziehe = async (n, lid) => Object.assign(n, await merke('mit' + lid, [n.pos, altkopf.pos], () => { const { verschiebe } = echt(); for (let i = 0; i < n.pos.length; i += 3) { const v = verschiebe(n.pos.slice(i, i + 3)); for (let k = 0; k < 3; k++) { n.pos[i + k] = v.ort[k]; if (lid) n.lid[i + k] = v.lid[k]; } if (lid) (n.mimik ??= []).push(...v.mimik); } return lid ? { pos: n.pos, lid: n.lid, mimik: n.mimik } : { pos: n.pos }; }));
/** Hals an den Körper der Figur: Magd unter ihren Kragensteg; beim Mann rückt der Halsansatz 2 cm tiefer, sein Kragen ist weiter (`KRAGENMASS`). Die Alte trägt keinen Kragen. */
const halsform = p => {
  return unterSteg(MANN ? [p[0], p[1] - .02 * stufe(1.545, 1.478, p[1]), p[2]] : p);
};
const unterSteg = p => {
  if (!DORF) return unterKragen(p); if (!BRUST) return p; const { m, dy } = KRAGENMASS[NAME], M = .034, h = dy - WEG_MANN[1], zM = M - WEG_MANN[2];
  const q = unterKragen([p[0] / m, p[1] - h, M + (p[2] - zM) / m]); return [q[0] * m, q[1] + h, zM + (q[2] - M) * m];
};
const teile = new Map(), protokoll = []; let altstoff /* Oberteil der Alten vor dem Ausdünnen */, kopfroh, vormKragen, grundroh, knotenroh, hell = 0;
for (const k of studie.getRoot().listNodes()) for (const p of k.getMesh()?.listPrimitives() ?? []) {
  const mat = p.getMaterial(), name = k.getName(); if (MAGD && !/^(Kopf|Augapfel|Brauen|Haar|Knoten|Female_Ranger_Legs)/.test(name) || DORF && name === 'Female_Ranger_Legs' || KURZ && name === 'Knoten') continue; if (NEU && WEG.test(name) || ABRIEB && name === 'Kragen') continue; let roh = lies(p, k.getMesh(), mat.getBaseColorFactor());
  if (NEU && name === 'BL_Taschenklappe') roh = raeume(teileTasche(roh));
  if (KURZ && name === 'Haargrund') { grundroh = []; teile.set(name + '/' + mat.getName(), { n: leer(), mat }); continue; } // Kurzes Haar braucht keine Kappe, nur ihren Werkstoff (D929).
  const vorher = roh.idx.length / 3;
  if (name === 'Kopf') { roh = neukopf.netz; kopfroh = roh.pos; } if (name === 'Augapfel_R') continue; if (name === 'Augapfel_L') roh = baueAugen(neukopf, kopfgelenk);
  const braue = name === 'Brauen und Wimpern' && Array.from({ length: roh.pos.length / 3 }, (_, i) => istBraue(roh.pos.slice(3 * i, 3 * i + 3)));
  if (/^(Haargrund|Knoten|Brauen)/.test(name)) await ziehe(roh, !!braue); if (braue) schlanke(roh, hoehenfeld(neukopf.netz), braue);
  if (name === 'Haargrund') { senkeKappe(roh.pos, neukopf.netz.pos, FIGUR.haar?.kappe); if (FIGUR.haar) laufeAus(roh.pos, neukopf.netz.pos, FIGUR.haar.ansatz); grundroh = roh.pos; } if (name === 'Knoten') { hebeKnoten(roh.pos, FIGUR.haar?.knoten); knotenroh = roh.pos; }
  if (name === 'Haar_Long') hell = roh.far.reduce((a, b) => a + b, 0) / roh.far.length;
  if (ERSETZT.includes(name)) { protokoll.push([name, mat.getName(), vorher, 0]); continue; }
  let n;
  if (STRAEHNEN[name]) n = baender(roh, STRAEHNEN[name], [0, 1.65, 0], ([, y]) => y < 1.695); // Ansatzhaar der Studie liegt unter den Karten.
  else if (/^(Kopf|Augapfel)/.test(name)) n = roh;
  else n = raeume(verringere(roh, ZIEL[name + '/' + mat.getName()] ?? ZIEL[name] ?? Infinity));
  if (braue) n = raeume(lichte(n));
  // Die Eckfarbe der Studie halbiert das Jackenbild ein zweites Mal, im Spiellicht blieb davon Schwarz.
  if (name === 'BL_Jacke') n.far = n.far.map((v, i) => Math.min(1, v * [1.32, 1.36, 1.36][i % 3]));
  // Dunkler als in der Studie, sonst steht der Schulterbesatz hellgrau im Licht. Rot : Grün : Blau wie am Kragen (1 : 1,04 : 0,58).
  if (name === 'BL_Kapuze') n.far = n.far.map((_, i) => [.62, .6, .58][i % 3]);
  if (name.startsWith('BL_')) schneide(n);
  if (MAGD && name === 'Kopf') { const frei = i => n.pos[3 * i + 1] > (NAME === 'bursche' ? 1.415 : 1.435), idx = []; if (FIGUR.halskante) { trenne(n, p => p[1] - 1.435); idx.push(...n.idx); } else for (let t = 0; t < n.idx.length; t += 3) if (n.idx.slice(t, t + 3).every(frei)) idx.push(...n.idx.slice(t, t + 3)); n.idx = idx; n = raeume(n); vormKragen = [...n.pos]; for (let i = 0; i < n.pos.length; i += 3) halsform(n.pos.slice(i, i + 3)).forEach((v, k) => { n.pos[i + k] = v; }); } // Unter dem Kragen bleibt die Haut innerhalb des Stegs, darunter deckt das Hemd. Gemalt wird die Haut an der freien Lage, sonst rutschten die Bilder am Hals.
  if (FIGUR.haar && name === 'Haargrund') { const m = ansatzmass(FIGUR.haar.ansatz); trenne(n, p => (m(p) ?? 9) - 2); n = raeume(n); } // Die Kappe der Studie reichte über den Ansatz in die Schläfe.
  if (!MAGD && !ABRIEB && /_Legs$|_Feet$/.test(name)) beschmutze(n, name.endsWith('Feet'));
  if (ABRIEB && name === 'Female_Ranger_Feet') besohle(n, roh);
  protokoll.push([name, mat.getName(), vorher, n.idx.length / 3]);
  teile.set(name + '/' + mat.getName(), { n, mat });
}

// ---- Offener Kragen nach dem Zielbild: Die Studie trägt die Jacke bis an den Hals geschlossen.
const hol = name => { const t = [...teile].filter(([k]) => k.startsWith(name + '/')); assert.equal(t.length, 1, name); return t[0][1]; };
/** Vorderste Fläche des Netzes an der Stelle (x, y) mit den Gewichten der nächsten Ecke, sonst `null`. Vorn ist −z. */
function vorderseite(n, x, y) {
  let z = Infinity, ecke = -1;
  for (let t = 0; t < n.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => 3 * n.idx[t + k]), P = n.pos, D = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(D) < 1e-12) continue;
    const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / D, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / D; if (u < 0 || v < 0 || u + v > 1) continue;
    const q = P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]); if (q < z) { z = q; ecke = (u > v ? (u > 1 - u - v ? b : a) : v > 1 - u - v ? c : a) / 3; }
  }
  return ecke < 0 ? null : { z, ecke };
}
/** Normalen aus den Dreiecken, über Nähte im Bild hinweg gemittelt; nur für die markierten Ecken. */
function glaette(n, welche) {
  const ort = i => [0, 1, 2].map(k => Math.round(n.pos[3 * i + k] * 2e4)).join(), summe = new Map();
  for (let t = 0; t < n.idx.length; t += 3) { const e = [0, 1, 2].map(k => n.idx[t + k]), P = e.map(i => n.pos.slice(3 * i, 3 * i + 3)), N = kreuz(sub(P[1], P[0]), sub(P[2], P[0])); for (const i of e) { const o = ort(i), a = summe.get(o) ?? [0, 0, 0]; summe.set(o, a.map((v, k) => v + N[k])); } }
  for (const i of welche) { const N = eins(summe.get(ort(i))); for (let k = 0; k < 3; k++) n.nor[3 * i + k] = N[k]; }
}
/** Schneidet weg, wo `feld` negativ ist, mit neuen Ecken genau auf der Schnittlinie. Liefert die Schnittkanten. */
function trenne(n, feld) {
  const f = []; for (let i = 0; i < n.pos.length; i += 3) f.push(feld(n.pos.slice(i, i + 3)));
  const neu = new Map(), idx = [], kanten = [];
  const mitte = (a, b) => { const s = a < b ? a + ',' + b : b + ',' + a; if (neu.has(s)) return neu.get(s); const t = f[a] / (f[a] - f[b]), i = n.pos.length / 3; for (const [k, w] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3], ['vorm', 3], ['lid', 3], ['lidn', 3], ['mimik', 3 * MIMIK.length], ['mimikn', 3 * MIMIK.length]]) if (n[k]?.length) for (let j = 0; j < w; j++) n[k].push(n[k][a * w + j] * (1 - t) + n[k][b * w + j] * t); const g = t < .5 ? a : b; for (const k of ['gel', 'gew']) for (let j = 0; j < 4; j++) n[k].push(n[k][g * 4 + j]); neu.set(s, i); return i; };
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], drin = e.filter(i => f[i] >= 0).length;
    if (drin === 3) idx.push(...e); if (drin === 3 || !drin) continue;
    while ((f[e[0]] >= 0) !== (drin === 1) || (f[e[1]] >= 0) === (f[e[0]] >= 0)|| (f[e[2]] >= 0) === (f[e[0]] >= 0)) e.push(e.shift());
    const p = mitte(e[0], e[1]), q = mitte(e[0], e[2]);
    if (drin === 1) { idx.push(e[0], p, q); kanten.push([p, q]); } else { idx.push(p, e[1], e[2], p, e[2], q); kanten.push([q, p]); }
  }
  n.idx = idx; return kanten;
}
/** Glättet ein Netz `runden` Mal über seine Kanten (gleiche Orte gelten als eine Ecke) und trägt es um `dicke` · `wo(p)` nach aussen auf. */
function bausche(n, runden, dicke, wo) {
  const ort = new Map(), zu = [], P = []; for (let i = 0; i < n.pos.length / 3; i++) { const p = n.pos.slice(3 * i, 3 * i + 3), k = p.map(v => Math.round(v * 2e4)).join(); if (!ort.has(k)) { ort.set(k, P.length); P.push(p); } zu.push(ort.get(k)); }
  const nachbar = P.map(() => new Set()); for (let t = 0; t < n.idx.length; t += 3) for (let j = 0; j < 3; j++) { const a = zu[n.idx[t + j]], b = zu[n.idx[t + (j + 1) % 3]]; if (a !== b) { nachbar[a].add(b); nachbar[b].add(a); } }
  let Q = P; for (let r = 0; r < runden; r++) for (const w of [.5, -.42]) Q = Q.map((p, i) => { const g = [...nachbar[i]]; if (!g.length) return p; const m = [0, 1, 2].map(k => g.reduce((a, b) => a + Q[b][k], 0) / g.length); return p.map((v, k) => v + w * (m[k] - v)); }); // Taubin: glättet ohne zu schrumpfen
  const N = P.map(() => [0, 0, 0]); for (let i = 0; i < zu.length; i++) for (let k = 0; k < 3; k++) N[zu[i]][k] += n.nor[3 * i + k];
  Q = Q.map((p, i) => { const e = eins(N[i]), d = dicke * wo(p); return p.map((v, k) => v + d * e[k]); }); for (let i = 0; i < zu.length; i++) for (let k = 0; k < 3; k++) n.pos[3 * i + k] = Q[zu[i]][k];
}
const TIEF = 1.425, OFFEN = .8; // V-Spitze unter der Halsgrube, halbe Breite je Meter Höhe
/** Bildinseln der Hände im Atlas: [x, y, Bildpunkte je UV] für Hand und Unterarm, links und rechts. */
const PLATZ = [[1544, 8, 2480], [1544, 500, 2480], [1544, 790, 2480], [1544, 1280, 2480]];

let magdhand; const nimm = (m, ziel, kachel, lagen) => {
  magdhand = m; for (const [name, roh] of m.teile) { // Die gerundeten Kanten des 14-mm-Umschlags beim Ausdünnen erhalten.
    if (ABRIEB && name==='Hemdschoss') roh.fest=Uint8Array.from(roh.lage,(_,i)=>Number(roh.uv[2*i+1]>=2));
    if (ABRIEB && name==='Hose') roh.fest=Uint8Array.from(roh.lage,(_,i)=>Number(roh.steh[3*i+1]<.207));
    const reduziert = verringere(roh, ziel[name] ?? Infinity);

    const n = raeume(reduziert), lage = Math.floor(n.lage[0]), k = kachel(name, lage); n.uv = n.uv.map(v => v / k); const stoff = lagen[lage]?.[0] ?? 'Leder'; protokoll.push([name, stoff, roh.idx.length / 3, n.idx.length / 3]); teile.set(name + '/' + stoff, { n, mat: null }); }
  const h = handnetz(m.haende, 2048, 2048, PLATZ); teile.set('Haende/MI_Regular_Female', { n: raeume(verringere(h, ziel.Haende)), mat: null }); protokoll.push(['Haende', 'Haut', h.idx.length / 3, teile.get('Haende/MI_Regular_Female').n.idx.length / 3]);
};
/** D1823: Tasche in Leinen (Lage `Hemd`) statt Leder, obenauf die gerollte Decke der Studie. Holz und Messing bleiben. */
function leinentasche(sitz) {
  const stoffe = ['BL_Taschenklappe/Brachland · Wollköper', 'BL_Taschenklappe/Brachland · gewalktes Leder'].map(k => teile.get(k)), kachel = GAENGERLAGEN[3][1], plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t); stoffe.forEach(t => inLeinen(t.n, .274));
  const P = stoffe.flatMap(t => Array.from({ length: t.n.pos.length / 3 }, (_, i) => t.n.pos.slice(3 * i, 3 * i + 3))), oben = Math.max(...P.map(p => p[1])), tief = P.filter(p => p[1] > oben - .03).map(p => dot(sub(p, sitz.p), sitz.n)).sort((a, b) => a - b), { gel, gew } = stoffe[0].n;
  const n = deckenrolle({ p: plus(plus([sitz.p[0], oben + (ABRIEB ? .006 : .026), sitz.p[2]], sitz.n, tief[tief.length >> 1]), sitz.quer, .002), quer: eins(plus(sitz.quer, [0, 1, 0], -.065)), rauf: eins(plus([0, 1, 0], sitz.quer, .065)), vor: sitz.n, gel: gel.slice(0, 4), gew: gew.slice(0, 4) }, kachel);
  teile.set('Deckenrolle/Leinen', { n, mat: null }); protokoll.push(['Deckenrolle', 'Hemd', n.idx.length / 3, n.idx.length / 3]);
}
if (NEU) { const m = await gaengerkleid(process.env.KLEID, HOSE ? { datei: HOSE, schuh: ABRIEB && hol('Female_Ranger_Feet').n, ...beinstoff(hol('Female_Ranger_Legs').n) } : null); nimm(m, HOSE ? { ...NEUZIEL, ...HOSENZIEL } : NEUZIEL, (_, l) => GAENGERLAGEN[l]?.[1] ?? .3, GAENGERLAGEN); haengeTasche([...teile].filter(([k]) => /^BL_(Taschenklappe|Faltmass)/.test(k)).map(([, t]) => t.n), m.sitz); if (ABRIEB) {
    taschenfall([...teile].filter(([k])=>/^BL_(Taschenklappe|Faltmass)/.test(k)).map(([,t])=>t.n),m.sitz);
    leinentasche(m.sitz);
    // Nach dem Abnehmen der äußeren Schaftweite schnürt der
    // gefasste Hosensaum das Leder ein. Beim ersten Anlegen ragte
    // die obere Schnittkante 6 mm durch die vereinfachte Hose.
    const schuh = hol('Female_Ranger_Feet').n;
    // 210,6 mm je UV-Einheit am duo03-Schuh (Median der Kanten
    // nach dem Ausdünnen), 400 mm je Rapport Leather014.
    schuh.uv = schuh.uv.map(u=>u*.2106/.4);
    for(let i=0;i<schuh.pos.length;i+=3) {
      const [x,y,z] = schuh.pos.slice(i,i+3);
      if(y<.162) continue;
      const dx=x-Math.sign(x)*.105, dz=z-.065;
      const zug=.007*stufe(.162,.198,y)/Math.max(.03,Math.hypot(dx,dz));
      schuh.pos[i]-=dx*zug; schuh.pos[i+2]-=dz*zug;
    }
  } if (HOSE) { teile.delete([...teile.keys()].find(k => k.startsWith('Female_Ranger_Legs/'))); for (const k of ['Hose', 'Hosenbesatz']) { const { n } = hol(k); if (!ABRIEB) beschmutze(n, false); hoseDrunter(n, m.hemd, .735, .81); } } else hoseDrunter(hol('Female_Ranger_Legs').n, m.hemd); }
if (!MAGD) {
  const jacke = ABRIEB ? raeume(verringere(magdhand.halsbezug, NEUZIEL.Pullover)) : hol(NEU ? 'Pullover' : 'BL_Jacke').n, kopf = hol('Kopf').n, bewegt = [];
  // Unter dem Stoff wich die Haut bis 6 cm zurück. Das Brustbein fällt nach vorn ab, also folgt sie der Jacke mit 9 mm Abstand und trägt deren Gewichte.
  for (let i = 0; i < kopf.pos.length / 3; i++) {
    const [x, y, z] = kopf.pos.slice(3 * i, 3 * i + 3); if (y > 1.505 || z > .05 || kopf.nor[3 * i + 2] > -.05) continue;
    const j = vorderseite(jacke, x, Math.min(y, 1.485)); if (!j) continue;
    const w = stufe(1.505, 1.44, y) * stufe(.05, .4, -kopf.nor[3 * i + 2]), dz = w * (NEU ? j.z + .008 - z : Math.min(0, j.z + .009 - z)); if (!w) continue;
    kopf.pos[3 * i + 2] += dz; bewegt.push(i);
    const g = new Map(); for (let k = 0; k < 4; k++) { for (const [n, e, a] of [[kopf, i, 1 - w], [jacke, j.ecke, w]]) g.set(n.gel[4 * e + k], (g.get(n.gel[4 * e + k]) ?? 0) + a * n.gew[4 * e + k]); }
    const v = [...g].sort((a, b) => b[1] - a[1]).slice(0, 4), s = v.reduce((a, b) => a + b[1], 0); for (let k = 0; k < 4; k++) { kopf.gel[4 * i + k] = v[k]?.[0] ?? 0; kopf.gew[4 * i + k] = (v[k]?.[1] ?? 0) / s; }
  }
  glaette(kopf, bewegt);
  const v = ([x, y, z]) => z > .03 || y < TIEF - .02 ? 1 : Math.abs(x) - OFFEN * Math.max(0, y - TIEF) + (y < TIEF ? .001 : 0);
  if (!NEU) trenne(hol('BL_Halsbeleg').n, v);
  if (!NEU) for (const [a, b] of trenne(jacke, v)) { // Stoffkante: 7 mm nach innen umgeschlagen, sonst wirkt die Jacke wie Papier.
    const i = jacke.pos.length / 3; for (const e of [a, b, a, b]) { for (const [k, w] of [['pos', 3], ['nor', 3], ['uv', 2], ['far', 3], ['gel', 4], ['gew', 4]]) for (let j = 0; j < w; j++) jacke[k].push(jacke[k][e * w + j]); }
    for (let k = 0; k < 4; k++) { const o = 3 * (i + k), innen = -Math.sign(jacke.pos[o]) || 1; if (k > 1) jacke.pos[o + 2] += .007; jacke.nor.splice(o, 3, ...eins([innen, .5, -.3])); for (let c = 0; c < 3; c++) jacke.far[o + c] *= .8; }
    jacke.idx.push(i, i + 1, i + 3, i, i + 3, i + 2);
  }
}
if (!MAGD && !ABRIEB) {
  // Der Schlauchkragen gibt vorn nach, darunter liegt eine zweite, braune Kapuze.
  const kragen = hol('Kragen'), k = kragen.n, vorn = (x, z) => stufe(-.03, -.09, z) * stufe(.12, .03, Math.abs(x));
  for (let i = 0; i < k.pos.length; i += 3) { const g = vorn(k.pos[i], k.pos[i + 2]); k.pos[i + 1] += .02 * (1 - g) * stufe(.19, .1, Math.hypot(k.pos[i], k.pos[i + 2] - .03)) - .032 * g; k.pos[i + 2] -= .014 * g; } // am Hals 2 cm höher wie im Zielbild
  // Dicker Wollstoff wirft wenige runde Wülste. Die Studie faltet ihn wie ein dünnes Tuch: erst glätten, dann 7 mm auftragen, unten hängt er schwerer durch.
  bausche(k, 5, .007, ([x, y, z]) => .55 + .45 * stufe(1.55, 1.43, y));
  if (!NEU) { // Das innere Kapuzenblatt liegt auf der Jacke auf: Wo es in ihr steckt, rückt es davor, Aussenseite 6 mm über der Innenseite.
    const j = hol('BL_Jacke').n, Z = .012, feld = new Map(), f = (a, b) => a * 1000 + b;
    for (let t = 0; t < j.idx.length; t += 3) { const P = [0, 1, 2].map(q => j.pos.slice(3 * j.idx[t + q], 3 * j.idx[t + q] + 3)); if (P.some(p => p[2] < .04 || p[1] < 1.28 || Math.abs(p[0]) > .24)) continue;
      for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) { const q = [0, 1, 2].map(k => P[0][k] + (P[1][k] - P[0][k]) * u / 6 + (P[2][k] - P[0][k]) * v / 6), k = f(Math.floor(q[0] / Z), Math.floor(q[1] / Z)); feld.set(k, Math.max(feld.get(k) ?? -9, q[2])); } }
    const n = hol('BL_Kapuze').n; let gehoben = 0; for (let i = 0; i < n.pos.length; i += 3) { const [x, y, z] = n.pos.slice(i, i + 3); if (z < .05 || y > 1.47) continue; let m = -9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) m = Math.max(m, feld.get(f(Math.floor(x / Z) + a, Math.floor(y / Z) + b)) ?? -9); const auf = n.nor[i + 2] > 0 ? .011 : .005; if (m > 0 && z < m + auf && z > m - .05) { n.pos[i + 2] = m + auf; gehoben++; } }
    console.log('Kapuze auf die Jacke gelegt:', gehoben, 'Ecken'); }
  if (!NEU) { const h = hol('BL_Kapuze').n, voll = ([x, y, z]) => stufe(.168, .2, z) * stufe(.15, .06, Math.abs(x)) * buckel(1.335, 1.385, 1.44, 1.5, y); // Hängender Kapuzensack am Rücken: 2,5 cm Volumen, nur das äussere Blatt. Mit dem inneren hob er vom Rücken ab.
    for (const n of [h, hol('BL_Kapuzenfutter').n, hol('BL_Kapuzenfalz_und_Naht').n]) { for (let i = 0; i < n.pos.length; i += 3) { const v = voll(n.pos.slice(i, i + 3)); n.pos[i + 2] += .025 * v; n.pos[i + 1] -= .01 * v; } glaette(n, n.pos.keys().filter(i => i % 3 === 0).map(i => i / 3)); } }
  glaette(k, k.pos.keys().filter(i => i % 3 === 0).map(i => i / 3));
  const roh = verringere(Object.fromEntries(Object.entries(k).map(([n, w]) => [n, Array.isArray(w) ? [...w] : w])), 2100);
  // Nur der Teil am Hals: Weiter aussen kreuzten sich die Falten beider Lagen und Braun schlug fleckig durch.
  const fern = (x, z) => Math.hypot(x, (z - .03) * (z > .03 ? .8 : 1)); trenne(roh, ([x, , z]) => .118 + .06 * stufe(-.03, -.09, z) - fern(x, z));
  const innen = raeume(roh);
  for (let i = 0; i < innen.pos.length; i += 3) {
    const [x, y, z] = innen.pos.slice(i, i + 3), g = vorn(x, z); innen.pos[i] = x * .88; innen.pos[i + 1] = y + .007 - .012 * g - .03 * stufe(.085, .118, fern(x, z)) * (1 - g); innen.pos[i + 2] = .03 + (z - .03) * .9;
    const ton = .75 + .5 * krume([x, y, z], .03, 5); [.105, .062, .038].forEach((c, q) => { innen.far[i + q] = c * ton; });
  }
  teile.set('Innenkapuze/Köper', { n: innen, mat: kragen.mat }); protokoll.push(['Innenkapuze', 'Köper', 0, innen.idx.length / 3]);
}
/** Umkehrung einer Gelenkmatrix aus Drehung, Weg und gleichmässiger Skala. */
function umkehr(m) { const s = 1 / (m[0] ** 2 + m[1] ** 2 + m[2] ** 2), r = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]].map(v => v * s), t = [m[12], m[13], m[14]], w = [0, 1, 2].map(k => -(r[k] * t[0] + r[k + 3] * t[1] + r[k + 6] * t[2])); return [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, ...w, 1]; }
let brustAb = Infinity; // erste Ecke der Brusthaut, siehe `brustbein.mjs`
/**
 * Umgebungsverschattung aus der echten Geometrie in die Eckfarbe: Ohrmuschel, Lider, Nase, Hals unter Kinn und Kragen, Falten.
 * Ohne sie war der Hals 35 % heller als im Zielbild und die Kapuze wirkte wie Papier. Strahlen enden nach `WEIT`.
 */
const WEIT = .09, STRAHLEN = 56;
function verschatte(steh) { // `steh`: Die Schürze hängt zwischen den Beinen, ihr Schatten gilt in der Standhaltung.
  const D = [], brust = [], ZELLE = .012, gitter = new Map(), schluessel = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512;
  for (const [k, { n }] of teile) { if (/^(Brauen|Flicken|Knoepfe)/.test(k) || (FIGUR.haar?.hell || FIGUR.haar?.licht) && /^(Haargrund|Knoten)/.test(k) /* Weisses und am Ansatz dünnes Haar lässt Licht durch. Als Deckel zog es einen dunklen Strich über die Stirn. */ || steh && !(DORF ? /^(Hose|Umschlag|Stiefel|Sohle|Rock|Unterrock|Struempfe|Jacke|Weste|Guertel)/ : /^(Schuerze|Hose|Stiefel|Baender)/).test(k)) continue; const { pos } = steh?.(n) ?? n; for (let t = 0; t < n.idx.length; t += 3) {
    if (NEU && k === 'Hemdschoss' && [0, 1, 2].some(j => n.pos[3 * n.idx[t + j] + 1] > .85)) continue; // D1825: Das Hemd gehört unter die Jacke, sein oberer Rand steht im Netz stellenweise davor. Als Deckel zog er Brandflecken über den Saum.
    const P = [0, 1, 2].map(j => pos.slice(3 * n.idx[t + j], 3 * n.idx[t + j] + 3)), u = [0, 1, 2].map(j => Math.floor(Math.min(P[0][j], P[1][j], P[2][j]) / ZELLE)), o = [0, 1, 2].map(j => Math.floor(Math.max(P[0][j], P[1][j], P[2][j]) / ZELLE)), nr = D.length / 9; brust.push(k.startsWith('Kopf/') && n.idx[t] >= brustAb);
    D.push(...P[0], ...sub(P[1], P[0]), ...sub(P[2], P[0])); for (let a = u[0]; a <= o[0]; a++) for (let b = u[1]; b <= o[1]; b++) for (let c = u[2]; c <= o[2]; c++) { const q = schluessel(a, b, c); (gitter.get(q) ?? gitter.set(q, []).get(q)).push(nr); }
  } }
  const F = Float64Array.from(D), marke = new Int32Array(F.length / 9).fill(-1); let lauf = 0;
  const treffer = (o, d, ab = 1e-5, ohneBrust = false) => { // Abstand zum nächsten Dreieck, sonst WEIT. Gang durch die Zellen in halben Zellschritten.
    lauf++; let best = WEIT, alt = -1; for (let s = 0; s < WEIT; s += ZELLE * .5) { if (best < s - ZELLE) break; const q = schluessel(Math.floor((o[0] + d[0] * s) / ZELLE), Math.floor((o[1] + d[1] * s) / ZELLE), Math.floor((o[2] + d[2] * s) / ZELLE)); if (q === alt) continue; alt = q;
      for (const t of gitter.get(q) ?? []) { if (marke[t] === lauf) continue; marke[t] = lauf; if (ohneBrust && brust[t]) continue; const i = 9 * t, e1x = F[i + 3], e1y = F[i + 4], e1z = F[i + 5], e2x = F[i + 6], e2y = F[i + 7], e2z = F[i + 8], px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14) continue;
        const tx = o[0] - F[i], ty = o[1] - F[i + 1], tz = o[2] - F[i + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue; const w = (e2x * qx + e2y * qy + e2z * qz) / det; if (w > ab && w < best) best = w; } }
    return best; };
  const R = Array.from({ length: STRAHLEN }, (_, i) => { const z = Math.sqrt(1 - (i + .5) / STRAHLEN), a = i * 2.399963, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });
  for (const [k, { n }] of teile) {
    if (/^(Brauen|Haargrund|Knoten)/.test(k) || MAGD && !steh === (DORF ? /^(Hose|Umschlag|Schlitz|Seitennaht|Gesaessnaht|Taschenrand|Eingriff|Flicken|Stiche|Stiefel|Sohle|Senkel|Rock|Unterrock|Struempfe)/ : /^(Schuerze|Flicken)/).test(k)) continue; const q = steh?.(n) ?? n, z = n.pos.length / 3, w = new Float32Array(z), haut = /^Kopf|MI_Regular/.test(k), auge = k.startsWith('Augapfel');
    for (let i = 0; i < z; i++) { const N = eins(q.nor.slice(3 * i, 3 * i + 3)), a = eins(Math.abs(N[1]) < .9 ? kreuz(N, [0, 1, 0]) : kreuz(N, [1, 0, 0])), b = kreuz(N, a), o = [0, 1, 2].map(j => q.pos[3 * i + j] + N[j] * .0012); let s = 0;
      for (const r of R) { const t = treffer(o, [0, 1, 2].map(j => a[j] * r[0] + b[j] * r[1] + N[j] * r[2]), haut && i >= brustAb ? .012 : undefined, haut && i < brustAb); /* Die Halshaut liegt 1 bis 4 mm vor der Brusthaut, ihr Schatten zeichnete die Naht. Umgekehrt ebenso (D936). */ s += t < WEIT ? (1 - t / WEIT) ** .6 : 0; } w[i] = 1 - s / STRAHLEN; }
    // Einmal über die Nachbarn mitteln, sonst zeichnet das Netz sich ab.
    const s = Float32Array.from(w), m = new Float32Array(z).fill(1); for (let t = 0; t < n.idx.length; t += 3) for (let j = 0; j < 3; j++) { const a = n.idx[t + j], b = n.idx[t + (j + 1) % 3]; s[a] += .35 * w[b]; m[a] += .35; s[b] += .35 * w[a]; m[b] += .35; }
    if (haut && brustAb < z) { // D936: An der Grenze zwischen Hals und Brust sprang die Helligkeit. Oben gilt der Wert der Halshaut, über 4 cm läuft er aus.
      const benutzt = new Set(n.idx.filter(i => i < brustAb)), P = [...benutzt].filter(i => n.pos[3 * i + 1] < 1.56 && n.pos[3 * i + 2] < .06), eigen = s.map((v, i) => v / m[i]);
      for (let i = brustAb; i < z; i++) { let best = []; for (const j of P) { const d = Math.hypot(n.pos[3 * i] - n.pos[3 * j], n.pos[3 * i + 1] - n.pos[3 * j + 1], n.pos[3 * i + 2] - n.pos[3 * j + 2]); if (d < .045) best.push([d, eigen[j]]); } if (!best.length) continue;
        best = best.sort((x, y) => x[0] - y[0]).slice(0, 6); let g = 0, v = 0; for (const [d, e] of best) { const w = 1 / (d + .002); g += w; v += w * e; } const u = 1 - stufe(.003, .04, best[0][0]); s[i] = m[i] * (eigen[i] + u * (v / g - eigen[i])); } }
    // Licht, das in der Haut streut, färbt Vertiefungen rot statt grau.
    for (let i = 0; i < z; i++) { if (auge && n.uv[2 * i] < .03 && n.uv[2 * i + 1] < .03) continue; const v = Math.max(auge ? .5 : haut && FIGUR.halskante && n.pos[3 * i + 1] > 1.69 ? .75 /* Kopfhaut unterm Haar dunkelt schon das Bild, doppelt stand der Scheitel schwarz (D1227) */ : haut ? .3 : EIGEN ? .34 : .06, s[i] / m[i]); [haut ? .8 : auge ? .45 : 1.05, haut ? .98 : auge ? .45 : 1.05, haut ? 1.04 : auge ? .45 : 1.05].forEach((e, q) => { n.far[3 * i + q] = (haut ? 1 : n.far[3 * i + q]) * v ** e; }); }
  }
}
/** Der Halsansatz ist hinten breiter als der Körper der Kleidung und stach unter dem Kragen durch Hemd und Weste (D929). Unterhalb der Stoffkante liegt er jetzt 6 mm darunter. */
function nackenRein(n, stoff) {
  const P = [], N = []; for (let i = 0; i < stoff.pos.length; i += 3) if (stoff.pos[i + 1] > 1.44) { P.push(stoff.pos.slice(i, i + 3)); N.push(stoff.nor.slice(i, i + 3)); }
  const nah = raster(P), seite = p => Math.round(Math.atan2(p[0], .03 - p[2]) * 18 / Math.PI), oben = new Map(); for (const p of P) oben.set(seite(p), Math.max(oben.get(seite(p)) ?? 0, p[1])); let zahl = 0, weit = 0;
  for (let i = 0; i < n.pos.length; i += 3) {
    let p = n.pos.slice(i, i + 3); const kante = oben.get(seite(p)), w = kante ? stufe(-.01, .03, p[2]) * stufe(kante + .004, kante - .014, p[1]) : 0; if (w <= 0) continue; const alt = p;
    for (let r = 0; r < 3; r++) { let t = 0, s = 0; const e = [0, 0, 0]; for (const [d, j] of nah(p, 4)) { const g = 1 / (d + .003); s += g; for (let k = 0; k < 3; k++) { t += g * (p[k] - P[j][k]) * N[j][k]; e[k] += g * N[j][k]; } } const l = Math.hypot(...e) || 1, zu = t / s + .006; if (zu > 0) p = p.map((v, k) => v - e[k] / l * zu); }
    const d = Math.hypot(...p.map((v, k) => v - alt[k])); if (d > 1e-5) { zahl++; weit = Math.max(weit, d * w); for (let k = 0; k < 3; k++) n.pos[i + k] = alt[k] + w * (p[k] - alt[k]); }
  }
  console.log('Nacken unter den Stoff', zahl, 'Ecken, höchstens', (1000 * weit).toFixed(1), 'mm');
  /** Hinten und seitlich braucht es unter dem Stoff keine Haut. Zwischen zwei Maschenreihen stach sie trotzdem durch (D929). `bis` = erste Ecke, die bleibt. */
  if (FIGUR.halskante) return () => { // D1227: Ganze Dreiecke fortzunehmen riss Zacken, die im weiten Kragen offen lagen. Jetzt läuft der Schnitt glatt durch sie hindurch, vorn bleibt die Haut.
    const vor = n.idx.length, kante = p => { const w = Math.atan2(p[0], .03 - p[2]) * 18 / Math.PI, i = Math.floor(w), a = oben.get(i) ?? oben.get(i + 1) ?? 0, b = oben.get(i + 1) ?? a; return a + (w - i) * (b - a); };
    n.vorm = vormKragen; trenne(n, p => p[1] - kante(p) - .014 /* hinten steht der Kragen noch 2 cm höher */ + .028 * stufe(.065, .045, p[2]) + .08 * stufe(.045, -.02, p[2])); vormKragen = n.vorm; delete n.vorm; console.log('Haut unter dem Stoff glatt geschnitten', (vor - n.idx.length) / 3, 'Dreiecke');
  };
  return bis => { const vor = n.idx.length, tief = (i, um) => { if (i >= bis) return false; const p = n.pos.slice(3 * i, 3 * i + 3); return (NAME === 'alte' ? p[2] > .05 /* Vorn und seitlich liegt ihre Haut unter dem Stoff (`hautDrunter`), am runden Ausschnitt riss das Entfernen Zacken. */ : p[2] > .005) && p[1] < (oben.get(seite(p)) ?? 0) - um; }; n.idx = n.idx.filter((_, q) => { const t = q - q % 3; const e = n.idx.slice(t, t + 3); return !(e.every(i => tief(i, .009)) || e.some(i => tief(i, n.pos[3 * i + 2] < .05 ? .014 : MANN ? -.002 /* Dahinter steht der Kragen noch 2 cm höher. */ : .004))); }); console.log('Haut unter dem Stoff fort', (vor - n.idx.length) / 3, 'Dreiecke'); };
}
/** D932: Haut unter dem Halsausschnitt 4 mm unter den Stoff legen und mit seinen Gelenken bewegen. Am Hals trug sie eigene Gewichte und stach mit gesenkten Armen in Zacken durch. */
function hautDrunter(n, s, ab = 0, wo = p => p[1] <= 1.56 && p[1] >= 1.3) {
  const S = Array.from({ length: s.pos.length / 3 }, (_, i) => s.pos.slice(3 * i, 3 * i + 3)), D = [], sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let zahl = 0;
  for (let i = 0; i < s.idx.length; i += 3) { const e = [0, 1, 2].map(k => s.idx[i + k]), [a, b, c] = e.map(q => S[q]), u = sub(b, a), v = sub(c, a), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...f); if (l < 1e-10) continue; const m = f.map(x => x / l); if (dot(m, [0, 1, 2].map(k => s.nor[3 * e[0] + k])) < 0) continue; D.push({ e, a, u, v, m }); }
  for (let i = ab; i < n.pos.length / 3; i++) {
    const p = n.pos.slice(3 * i, 3 * i + 3); if (!wo(p)) continue; let best = null;
    for (const d of D) { const w = sub(p, d.a), h = dot(w, d.m); if (Math.abs(h) > .025 || best && Math.abs(h) > Math.abs(best.h)) continue; const uu = dot(d.u, d.u), uv = dot(d.u, d.v), vv = dot(d.v, d.v), wu = dot(w, d.u), wv = dot(w, d.v), N = uu * vv - uv * uv, x = (vv * wu - uv * wv) / N, y = (uu * wv - uv * wu) / N; if (x < -.02 || y < -.02 || x + y > 1.02) continue; best = { h, d, b: [1 - x - y, x, y] }; }
    if (!best) continue; const { h, d, b } = best; if (h > -.004) for (let k = 0; k < 3; k++) n.pos[3 * i + k] -= d.m[k] * (h + .004);
    const g = new Map(); d.e.forEach((q, j) => { for (let k = 0; k < 4; k++) if (s.gew[4 * q + k]) g.set(s.gel[4 * q + k], (g.get(s.gel[4 * q + k]) ?? 0) + Math.max(0, b[j]) * s.gew[4 * q + k]); }); const l = [...g].sort((x, y) => y[1] - x[1]).slice(0, 4), r = l.reduce((x, q) => x + q[1], 0); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = l[k]?.[0] ?? 0; n.gew[4 * i + k] = (l[k]?.[1] ?? 0) / r; } zahl++;
  }
  console.log('Haut unter dem Ausschnitt', zahl, 'Ecken');
}
if (DORF) { // Kleidung am Kopf der Vorlage ausrichten, siehe `WEG_MANN`.
  // D1570: Nacken als Auflage des Hemdbunds. Nur eine Kopie der Punkte
  // in den Raum des Schnitts bringen, einschliesslich der Stauchung von unten.
  const nacken = [];
  if (NAME === 'foerster') {
    const { pos } = teile.get([...teile.keys()].find(k => k.startsWith('Kopf/'))).n;
    for (let i = 0; i < pos.length; i += 3) {
      const p = rueckeP(pos.slice(i, i + 3), 1);
      if (p[2] < .05 || p[1] > 1.59 || Math.abs(p[0]) > .095) continue;
      p[1] -= KURZHALS * stufe(1.445, 1.532, pos[i + 1]);
      nacken.push(p);
    }
  }
  const vergleich = STOFFPROBE ? faltenvergleich() : null;
  const m = await bewohnerkleid(NAME, process.env.KLEID, nacken,
    vergleich ? liesFall(STOFFPROBE, vergleich.probe) : undefined, STOFFPROBE);
  if (vergleich) {
    console.log('D1575, Stufe', STOFFPROBE, 'Farbquelle', vorherBild);
    console.log('Farbkorrektur linear RGB', filzabgleich, 'Faltentiefe P95−P05 in mm vor Vereinfachung');
    console.table(vergleich.bericht());
  }
  for (const n of m.teile.values()) { n.pos = rueckeP(n.pos, -1); delete n.steh; } const { posiere } = m; m.posiere = n => posiere({ ...n, pos: rueckeP(n.pos, 1) });
  m.haende.g.P = m.haende.g.P.map(p => rueckeP(p, -1)); m.orte = new Map([...m.orte].map(([k, p]) => [k, rueckeP(p, -1)])); nimm(m, DORFZIEL, (_, l) => DORF[l][1], DORF);
  let hautFort;
  { const hole = re => teile.get([...teile.keys()].find(k => re.test(k))); const stoff = hole(/^(Hemd|Jacke)\//); assert(stoff, 'Oberteil fehlt: ' + [...teile.keys()].join(', ')); hautFort = nackenRein(hole(/^Kopf\//).n, stoff.n); }
  if (NAME === 'alte') { altstoff = teile.get([...teile.keys()].find(k => k.startsWith('Oberteil/'))).n; altstoff = Object.fromEntries(['pos', 'nor', 'idx', 'gel', 'gew'].map(k => [k, [...altstoff[k]]])); hautDrunter(teile.get([...teile.keys()].find(k => k.startsWith('Kopf/'))).n, altstoff); }
  if (FIGUR.halskante) hautFort();
  if (BRUST) { const { n } = teile.get([...teile.keys()].find(k => k.startsWith('Kopf/'))); brustAb = brustbein(n, m.traeger, WEG_MANN, haut.listJoints().map(g => g.getName()), { wirt: 1.365, foerster: 1.355, schmiedin: 1.372 }[NAME], FIGUR.halskante); vormKragen?.push(...n.pos.slice(3 * brustAb)); }
  if (FIGUR.halskante) { // D1227: Der Hals hing an seinen eigenen Gelenken, die Brust am Rumpf. Beim Kopfdrehen schob sich die eine Haut durch die andere. An der Kante gelten jetzt die Gewichte der Brust, über 5 cm laufen sie aus.
    const { n } = teile.get([...teile.keys()].find(k => k.startsWith('Kopf/'))), P = []; for (let i = brustAb; i < n.pos.length / 3; i++) P.push(n.pos.slice(3 * i, 3 * i + 3)); const nah = raster(P); let zahl = 0;
    for (let i = 0; i < brustAb; i++) { const p = n.pos.slice(3 * i, 3 * i + 3); if (p[1] > 1.5 || p[2] > .03) continue; const u = stufe(1.5, 1.45, p[1]), N = nah(p, 4).filter(([d]) => d < .02); if (!u || !N.length) continue; const g = new Map(); let s = 0; for (const [d] of N) s += 1 / (d + .001);
      for (let k = 0; k < 4; k++) if (n.gew[4 * i + k]) g.set(n.gel[4 * i + k], (g.get(n.gel[4 * i + k]) ?? 0) + (1 - u) * n.gew[4 * i + k]); for (const [d, j] of N) for (let k = 0; k < 4; k++) { const q = 4 * (brustAb + j) + k; if (n.gew[q]) g.set(n.gel[q], (g.get(n.gel[q]) ?? 0) + u * n.gew[q] / (d + .001) / s); }
      const l = [...g].sort((x, y) => y[1] - x[1]).slice(0, 4), r = l.reduce((x, q) => x + q[1], 0); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = l[k]?.[0] ?? 0; n.gew[4 * i + k] = (l[k]?.[1] ?? 0) / r; } zahl++; }
    // Die Halskante stand bis 3 mm über der Brust und warf einen Schattenstrich. Die untersten 2 cm legen sich jetzt bündig auf.
    const D = []; for (let t = 0; t < n.idx.length; t += 3) { const e = n.idx.slice(t, t + 3); if (e[0] >= brustAb) D.push(e.map(i => i - brustAb)); } const am = P.map(() => []); D.forEach((e, j) => e.forEach(i => am[i].push(j))); let bund = 0;
    const eb = new THREE.Triangle(), o = new THREE.Vector3(), q = new THREE.Vector3(), ba = new THREE.Vector3();
    for (let i = 0; i < brustAb; i++) { const u = stufe(1.457, 1.437, vormKragen[3 * i + 1]), p = n.pos.slice(3 * i, 3 * i + 3); if (!u || p[2] > .03) continue; o.set(...p); let best = null; for (const j of new Set(nah(p, 6).flatMap(([, i]) => am[i]))) { const e = D[j]; eb.set(...e.map(i => new THREE.Vector3(...P[i]))); eb.closestPointToPoint(o, q); const d = q.distanceTo(o); if (d < .012 && (!best || d < best.d)) { eb.getBarycoord(q, ba); best = { d, q: q.toArray(), N: [0, 1, 2].map(k => e.reduce((s, i, r) => s + ba.getComponent(r) * n.nor[3 * (brustAb + i) + k], 0)) }; } }
      if (!best) continue; for (let k = 0; k < 3; k++) { n.pos[3 * i + k] += u * (best.q[k] + .0004 * best.N[k] - p[k]); n.nor[3 * i + k] += u * (best.N[k] - n.nor[3 * i + k]); } bund++; }
    hautDrunter(n, teile.get([...teile.keys()].find(k => /^(Hemd|Jacke)\//.test(k))).n, brustAb, p => p[1] > 1.395 && p[1] < 1.465 && Math.abs(p[0]) > .078 && p[2] < -.005); // tiefer lag der umgeschlagene Hemdrand näher, die Haut stach dort vor den Stoff
    console.log('Hals an die Brust gehängt', zahl, 'Ecken, bündig', bund);
  } else hautFort(brustAb);
} else if (MAGD) { const [schluessel, { n: beine }] = [...teile].find(([k]) => k.startsWith('Female_Ranger_Legs/')); teile.delete(schluessel); nimm(await magdkleid(beine, process.env.KLEID), MAGDZIEL, (name, l) => name === 'Hose' ? 1 : LAGEN[l][1], LAGEN); }
verschatte(); if (MAGD) verschatte(magdhand.posiere);
const gruppe = (...schluessel) => {
  const aus = leer(); let mat;
  for (const s of schluessel) {
    const t = [...teile].filter(([k]) => k === s || k.startsWith(s + '/'));
    assert(t.length, 'Teil fehlt: ' + s);
    for (const [k, w] of t) { dazu(aus, w.n); mat ??= w.mat; teile.delete(k); }
  }
  return { n: aus, mat };
};

// ---- Texturen
basis.createExtension(EXTTextureWebP).setRequired(true);
const bilder = new Map();
async function bild(t, breite, guete, wandel) {
  if (!t) return null;
  if (!bilder.has(t)) {
    let s = sharp(Buffer.from(t.getImage())).removeAlpha();
    const { width } = await s.metadata();
    if (wandel) s = await wandel(s);
    if (width > breite) s = s.resize({ width: breite });
    bilder.set(t, basis.createTexture(t.getName()).setMimeType('image/webp').setImage(new Uint8Array(await s.webp({ quality: guete, smartSubsample: true }).toBuffer())));
  }
  return bilder.get(t);
}
const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const srgb = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
/**
 * `held.ts` legt den gewählten Hautton über die Zeichnung. Das Hautbild der Studie trägt aber schon die richtige Farbe samt
 * Sommersprossen und Rötungen. Deshalb wird die Formel des Shaders hier umgekehrt: Beim Vorgabeton 0,4 kommt genau das Bild
 * der Studie heraus, andere Töne verschieben es. `ziel` = mittlere Farbe (linear), auf die das Bild vorher gebracht wird.
 * Danach nimmt der Shader den Rotstich des Prüfstands heraus (`HAUT_AUSGLEICH` in held.ts, D925); hier bleibt er drin.
 */
const HAUTTON = ['#e8bda0', '#4e3224'].map(h => [1, 3, 5].map(i => linear(parseInt(h.slice(i, i + 2), 16)))).reduce((a, b) => a.map((v, k) => v * .6 + b[k] * .4));
const WL = [.2126, .7152, .0722], ZK = [1.7, .85, .46], hell3 = c => dot(c, WL);
function mittelfarbe(data) { const m = [0, 0, 0]; for (let i = 0; i < data.length; i++) m[i % 3] += linear(data[i]) / (data.length / 3); return m; }
function hautbild(data, ziel) {
  const f = ziel ? mittelfarbe(data).map((v, k) => ziel[k] / v) : [1, 1, 1], tl = hell3(HAUTTON);
  for (let i = 0; i < data.length; i += 3) {
    const c = f.map((v, k) => Math.min(1, linear(data[i + k]) * v)), l = hell3(c), q = c.map((v, k) => v / HAUTTON[k]);
    const s = (.8 + .2 * dot(WL, ZK)) / (dot(WL.map((w, k) => w * ZK[k]), q) || 1), z = q.map((v, k) => ZK[k] * (v * s - .2) / .8), hl = .22 * l / tl;
    for (let k = 0; k < 3; k++) data[i + k] = srgb(klemme(Math.max(0, z[k]) * hl));
  }
  return data;
}
/**
 * Leder und Köper der Studie tragen eine schräge, holzartige Maserung. Eigene Kacheln statt dessen: Leder mit
 * richtungsloser Narbung, Köper mit feinem Grat, beide mit weichen Wolken. Alle Perioden sind ganzzahlig, die Kachel schliesst.
 */
function stoffkachel(art, b) {
  const hoehe = new Float32Array(b * b), farbe = Buffer.alloc(b * b * 3), normale = Buffer.alloc(b * b * 3), rau = Buffer.alloc(b * b * 3), leder = art === 'Fettleder';
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b;
    // Narbung: Furchen, wo zwei versetzte Felder sich schneiden. Köper: Grat schräg über Kette und Schuss.
    hoehe[y * b + x] = leder ? .55 * Math.min(1, Math.abs(wolken(u, v, 11, 16)) * 5) + .45 * Math.min(1, Math.abs(wolken(u, v, 23, 8)) * 6)
      : .5 + .3 * Math.sin(2 * Math.PI * 64 * (u + v)) + .14 * wolken(u, v, 5, 10) + .08 * wolken(u, v, 6, 3);
  }
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const i = (y * b + x) * 3, h = (a, c) => hoehe[((y + c + b) % b) * b + (x + a + b) % b], k = leder ? .5 : .34, n = eins([(h(-1, 0) - h(1, 0)) * k, (h(0, 1) - h(0, -1)) * k, 1]), wolke = wolken(x / b, y / b, leder ? 3 : 7), t = hoehe[y * b + x] - .6;
    for (let q = 0; q < 3; q++) { farbe[i + q] = Math.max(0, Math.min(255, 205 + (leder ? 30 : 18) * wolke + (leder ? 20 : 14) * t)); normale[i + q] = Math.round((n[q] + 1) * 127.5); }
    rau.set([255, Math.round(255 * klemme((leder ? .66 : .9) + .1 * wolke - (leder ? .1 : .04) * t)), 0], i);
  }
  return { farbe, normale, rau };
}
/** Gitterrauschen mit Perioden 3, 6 und 12 je Kachel (mal `fein`), Werte um −1 … 1. */
function wolken(u, v, saat, fein = 1) {
  let s = 0; const zufall = (x, y, p) => { const h = Math.sin(((x % p) + p) % p * 127.1 + ((y % p) + p) % p * 311.7 + p * 74.7 + saat) * 43758.5453; return h - Math.floor(h); }, weich = t => t * t * (3 - 2 * t);
  for (const [stufe, g] of [[3, .5], [6, .32], [12, .18]]) { const p = stufe * fein, x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), a = weich(x - i), c = weich(y - j); s += g * ((zufall(i, j, p) * (1 - a) + zufall(i + 1, j, p) * a) * (1 - c) + (zufall(i, j + 1, p) * (1 - a) + zufall(i + 1, j + 1, p) * a) * c); }
  return s * 2 - 1;
}

// ---- Alte sichtbare Netze der Grundlage entfernen, andere Frisuren behalten
const held = wurzel.listNodes().find(k => k.getName() === 'Held');
for (const k of wurzel.listNodes()) if (k.getMesh()) { /* auch die alten Frisuren: Sie passen nicht auf den feinen Kopf (D1340) */ k.getMesh().dispose(); k.dispose(); }

const puffer = wurzel.listBuffers()[0];
async function lege(name, matName, { n, mat }, { breite = 1024, guete = 82, wandel, beidseitig = mat.getDoubleSided(), rau, bilder: eigene, maske, web, abrieb } = {}) {
  const m = basis.createMaterial(matName).setDoubleSided(beidseitig).setMetallicFactor(mat.getMetallicFactor()).setRoughnessFactor(rau ?? mat.getRoughnessFactor());
  if (eigene) m.setBaseColorTexture(eigene.farbe).setNormalTexture(eigene.normale).setMetallicRoughnessTexture(eigene.rau);
  else m.setBaseColorTexture(await bild(mat.getBaseColorTexture(), breite, guete, wandel));
  if (!eigene) m.setNormalTexture(await bild(mat.getNormalTexture(), breite, 86)).setNormalScale(mat.getNormalScale());
  if (!eigene) m.setMetallicRoughnessTexture(await bild(mat.getMetallicRoughnessTexture(), breite, guete));
  if (web) { // Gewebekachel im AO-Platz, `src/spieler/webstoff.ts` liest sie auf der zweiten UV-Spur.
    m.setOcclusionTexture(web); m.getOcclusionTextureInfo().setTexCoord(1).setExtension('KHR_texture_transform', basis.createExtension(KHRTextureTransform).createTransform().setScale([RASTER, RASTER]));
  }
  if (n.falten) {
    const bild = basis.createTexture('Förster Falten').setMimeType('image/webp').setImage(magdhand.falten);
    m.setOcclusionTexture(bild).setExtras({ stofffall: true, ...(filzabgleich && { filzabgleich }), ...(STOFFPROBE === 5 && { foersterstoff: 5 }) });
    m.getOcclusionTextureInfo().setTexCoord(1);
  }
  if (abrieb) { m.setOcclusionTexture(basis.createTexture('Abrieb Jacke').setMimeType('image/webp').setImage(new Uint8Array(abrieb))).setExtras({ abrieb: true }); m.getOcclusionTextureInfo().setTexCoord(1); }
  if (maske) m.setAlphaMode('MASK').setAlphaCutoff(maske);
  const acc = (typ, feld) => basis.createAccessor().setBuffer(puffer).setType(typ).setArray(feld);
  // Orte auf 2^-16 m (höchstens 0,008 mm daneben): Runde Zweierbrüche packen meshopt ein Drittel kleiner als volle Kommazahlen (D934).
  const orte = f => Float32Array.from(f, v => Math.round(v * 65536) / 65536);
  const p = basis.createPrimitive().setMaterial(m).setIndices(acc('SCALAR', n.pos.length / 3 < 65535 ? Uint16Array.from(n.idx) : Uint32Array.from(n.idx)));
  p.setAttribute('POSITION', acc('VEC3', orte(n.pos)));
  p.setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.nor)));
  if (m.getBaseColorTexture() || m.getNormalTexture()) p.setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(n.uv)));
  if (web) { const [w, h] = m.getBaseColorTexture().getSize(); p.setAttribute('TEXCOORD_1', acc('VEC2', Float32Array.from(massspur(n, w, h)))); }
  if (abrieb) p.setAttribute('TEXCOORD_1', acc('VEC2', Float32Array.from(Array.from({ length: n.lage.length }, (_, i) => Math.floor(n.lage[i] + .5) ? RUHIG : abriebort(.15 * n.uv[2 * i], .15 * n.uv[2 * i + 1])).flat())));
  if (n.falten) {
    assert.equal(n.falten.length, n.uv.length);
    p.setAttribute('TEXCOORD_1', acc('VEC2', Float32Array.from(n.falten)));
  }
  if (n.stueck) {
    // Relative Rückwürfe nach der Lichtprobe D1841 der Leitung.
    const ton = {Schultertuch:[.90,1.08,1.25],Hemdschoss:[.72,.88,1],Strickpullover:[1.08,1.18,1.26],
      Riemen:[.71,.86,.98],Hose:[.34,.38,.41],Hosenbesatz:[.34,.38,.41],Hosennaht:[.34,.38,.41]};
    for(let i=0;i<n.stueck.length;i++) {
      const name=n.stuecke[n.stueck[i]], u=n.uv[2*i]*.15;
      const farbe=ton[name] ?? ((name==='Feldjacke'||name==='Belege'||name==='Naehte') && u>.7 ? (Math.abs(u-2)<.1?null:[.87,.95,1]) :
        /^(Feldjacke|Belege|Klappe|Naehte|Tasche|Knopfloecher)/.test(name) ? [1.12,1.43,1.71] : null);
      const faktor=lichtfaktor(lichtwerte,name,u,bruch.orte[0][i],bruch.orte[1][i],bruch.uv[4*i+2]/65535);
      const fein=feinprobe(messorte.feinprobe,name,u,bruch.orte[0][i],bruch.orte[1][i],bruch.uv[4*i+2]/65535,bruch.profil[4*i+1]/127);
      bruch.profil.set([Math.round(100*Math.min(1.6,fein[3])),Math.round(100*fein[4])],4*i+2);
      // Nachmessung licht12, nur die drei freigegebenen Zonen.
      const saum=name.startsWith('Hose') ? stufe(.34,.20,n.pos[3*i+1]) : 0;
      const tonwert=name==='Female_Ranger_Feet'?[.88,.81,.77]:
        name==='Hemdschoss'?[.70,.70,.70]:[1+.24*saum,1+.15*saum,1];
      for(let j=0;j<3;j++) n.far[3*i+j]*=(farbe?.[j]??1)*Math.round(faktor[j]*100)/100*fein[j]*tonwert[j];
    }
  }
  if (n.art) { // Deckkraft der Eckfarbe: 1 Haut, 0,5 Bildfarbe, 0 Haarfarbe
    const f = new Uint16Array(n.art.length * 4); n.art.forEach((a, i) => { for (let k = 0; k < 3; k++) f[4 * i + k] = Math.round(65535 * Math.min(1, n.far[3 * i + k])); f[4 * i + 3] = Math.round(65535 * a); });
    p.setAttribute('COLOR_0', acc('VEC4', f).setNormalized(true));
  } else if (n.far.some(v => v < .999)) p.setAttribute('COLOR_0', acc('VEC3', Uint16Array.from(n.far, v => Math.round(65535 * Math.min(1, v)))).setNormalized(true));
  if (n.lage) p.setAttribute('_LAGE', acc('SCALAR', Float32Array.from(n.lage)));
  if (n.frei) p.setAttribute('_FREI', acc('VEC4', Int8Array.from(n.frei, v => Math.round(127 * v))).setNormalized(true)); // D1221
  if (n.strich) p.setAttribute('_STRICH', acc('VEC4', Int8Array.from(n.strich, v => Math.round(127 * v))).setNormalized(true)); // D1229
  if (n.saum) p.setAttribute('_SAUM', acc('SCALAR', Uint8Array.from(n.saum, v => Math.round(255 * v))).setNormalized(true));
  p.setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(n.gel)));
  p.setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(n.gew)));
  const netz = basis.createMesh(name).addPrimitive(p);
  if (n.stueck) {
    // Stoffwahl, Fettglanz und Stoffort der Spritzspuren bleiben
    // über das Umsortieren und alle Bewegungen an derselben Ecke.
    // Freier Texturplatz, Emission bleibt null. Datenlinear in lagenstoff.
    m.setEmissiveTexture(basis.createTexture('Feinfall').setMimeType('image/webp').setImage(bruch.karte));
    p.setAttribute('_PROFIL', acc('VEC4', bruch.profil));
    p.setAttribute('_FALTE', acc('VEC4', bruch.uv).setNormalized(true));
    p.setAttribute('_GEWEBE', acc('VEC4', gewebeorte(n)));
    const { steuer, netze } = steuernetze(n);
    p.setAttribute('_STUECK', acc('SCALAR', Uint8Array.from(n.stueck)));
    p.setAttribute('_STEUER', acc('SCALAR', steuer));
    netz.setExtras({ stuecke:n.stuecke, netze });
  }
  if (n.lid) {
    p.addTarget(basis.createPrimitiveTarget('Lidschluss').setAttribute('POSITION', acc('VEC3', orte(n.lid)))
      .setAttribute('NORMAL', acc('VEC3', Float32Array.from(n.lidn))));
    const b = 3 * MIMIK.length, z = n.pos.length / 3, // Unter 0,03 mm und 1,5 Grad null, der Rest auf 2^-16 m und 1/64 gerundet: Die Formen packen auf ein Drittel, zu sehen ist es nicht.
      wahl = (f, q, raster, klein) => Float32Array.from({ length: 3 * z }, (_, i) => { const o = b * Math.floor(i / 3) + 3 * q; return Math.hypot(f[o], f[o + 1], f[o + 2]) < klein ? 0 : Math.round(f[o + i % 3] / raster) * raster; });
    if (n.mimik) MIMIK.forEach((name, q) => p.addTarget(basis.createPrimitiveTarget(name).setAttribute('POSITION', acc('VEC3', wahl(n.mimik, q, 2 ** -16, 3e-5))).setAttribute('NORMAL', acc('VEC3', wahl(n.mimikn, q, 1 / 64, .026)))));
    const namen = ['Lidschluss', ...(n.mimik ? MIMIK : [])]; netz.setExtras({ targetNames: namen }).setWeights(namen.map(() => 0));
  }
  held.addChild(basis.createNode(name).setMesh(netz).setSkin(haut));
  return n.idx.length / 3;
}

/** Jackenbild heller, der blaugraue Besatz wird das Oliv des Zielbilds. Seine hellen Stiche standen auf der Schulter als weisse Punkte und gehen auf Fadenton. */
async function oliv(b) {
  const { data, info } = await b.modulate({ brightness: 1.25, saturation: .85 }).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) { const [r, g, bl] = data.subarray(i, i + 3), x = i / 3 % info.width / info.width, y = Math.floor(i / 3 / info.width) / info.height, besatz = GRUEN.some(([u0, v0, u1, v1]) => x >= u0 && x < u1 && y >= v0 && y < v1), a = besatz ? 1 : klemme((g - r + 1) / 7); if (!a) continue; const l = .3 * r + .59 * g + .11 * bl; [.96, .97, .67].forEach((t, k) => { data[i + k] = Math.min(255, data[i + k] * (1 - a) + (l > 62 ? 62 + (l - 62) * .3 : l) * t * .88 * a); }); }
  const weich = await sharp(Buffer.from(data), { raw: info }).blur(info.width / 90).raw().toBuffer(), hell = (d, i) => .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  for (const [u0, v0, u1, v1] of GRUEN) for (let y = Math.floor(v0 * info.height); y < v1 * info.height; y++) for (let x = Math.floor(u0 * info.width); x < u1 * info.width; x++) {
    const i = (y * info.width + x) * 3, l = hell(data, i), m = hell(weich, i) * 1.06; if (l > m) for (let k = 0; k < 3; k++) data[i + k] = Math.round(weich[i + k] * (m + (l - m) * .2) / hell(weich, i));
    // Der glatte Rest bekommt Flecken, der Schulterbesatz ist wie im Zielbild ausgeblichener als die Kapuze.
    const f = 1 + .22 * wolken(x / info.width, y / info.height, 31, 4) + .12 * wolken(x / info.width, y / info.height, 37, 14), bleich = y > .375 * info.height && u0 === .75 ? [1.34, 1.26, 1.2] : [1.04, 1, 1]; for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round(data[i + k] * f * bleich[k]));
  }
  return sharp(data, { raw: info });
}
/** Grüne Felder im Jackenbild (Anteile): Kapuze und Schulterbesatz, Saumstreifen. */
const GRUEN = [[.75, 0, 1, .5625], [.3, .5625, .55, .6875]];
/** Leinwandbindung mit ungleich dicken Fäden, nahtlos. Rot = Fadenhöhe (Mittel 0,5), Grün = Wolken der Verwitterung. */
const FADENBILD = 512, KACHEL = .12, FAEDEN = 96;
/** `streu`: wie verschieden dick und hell die Fäden sind. Aus der Ferne wird aus der Streuung ein Karo. */
function gewebe(b, faeden, streu = 1) {
  const hoehe = new Float32Array(b * b), wolke = new Float32Array(b * b), wurf = (i, q) => { const x = Math.sin((((i % faeden) + faeden) % faeden) * 127.1 + q * 311.7) * 43758.5453; return x - Math.floor(x); };
  let m = 0;
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) {
    const u = x / b, v = y / b, U = u * faeden + .32 * wolken(u, v, 41, 4), V = v * faeden + .32 * wolken(u, v, 43, 4), i = Math.floor(U), j = Math.floor(V), kette = (i + j) % 2 === 0;
    const dicke = (k, q, s) => .72 + .15 * (1 - streu) + .3 * streu * wurf(k, q) + .22 * Math.max(0, wolken(u, v, q + 7, 2) * s), rund = (t, d) => Math.sqrt(Math.max(0, 1 - ((t - .5) * 2 / d) ** 2)), bogen = t => .62 + .38 * Math.sin(Math.PI * t);
    const a = rund(U - i, dicke(i, 1, 1)) * (kette ? bogen(V - j) : .42), c = rund(V - j, dicke(j, 2, 1)) * (kette ? .42 : bogen(U - i));
    hoehe[y * b + x] = Math.max(a, c) * (1 - .14 * streu + .28 * streu * (kette ? wurf(i, 3) : wurf(j, 4))); m += hoehe[y * b + x] / (b * b);
    wolke[y * b + x] = klemme(.5 + .42 * wolken(u, v, 17) + .2 * wolken(u, v, 19, 4));
  }
  for (let i = 0; i < hoehe.length; i++) hoehe[i] = klemme(.5 + (hoehe[i] - m) * .8);
  return { hoehe, wolke };
}
/** Zweite UV-Spur in echter Grösse: je Bildinsel ein Massstab, sonst wäre der Faden an der Kapuze dreimal so fein wie am Rücken. `RASTER` hält die Werte für die Packung unter 1. */
const RASTER = 16;
function massspur(n, w, h) {
  const eltern = Uint32Array.from({ length: n.pos.length / 3 }, (_, i) => i), wurzelVon = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; }, insel = new Map(), aus = new Array(eltern.length * 2);
  for (let t = 0; t < n.idx.length; t += 3) for (const k of [1, 2]) eltern[wurzelVon(n.idx[t])] = wurzelVon(n.idx[t + k]);
  const p = i => n.pos.slice(3 * i, 3 * i + 3), q = i => [n.uv[2 * i] * w, n.uv[2 * i + 1] * h];
  for (let t = 0; t < n.idx.length; t += 3) {
    const [a, b, c] = n.idx.slice(t, t + 3), k = wurzelVon(a), g = insel.get(k) ?? { raum: 0, bild: 0, u: Infinity, v: Infinity }, [A, B, C] = [q(a), q(b), q(c)]; insel.set(k, g);
    g.raum += Math.hypot(...kreuz(sub(p(b), p(a)), sub(p(c), p(a)))); g.bild += Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])); g.u = Math.min(g.u, A[0], B[0], C[0]); g.v = Math.min(g.v, A[1], B[1], C[1]);
  }
  for (let i = 0; i < eltern.length; i++) { const g = insel.get(wurzelVon(i)), [u, v] = q(i), m = g?.bild ? Math.sqrt(g.raum / g.bild) / KACHEL / RASTER : 0; aus[2 * i] = m ? (u - g.u) * m : 0; aus[2 * i + 1] = m ? (v - g.v) * m : 0; }
  assert(aus.every(v => v >= 0 && v <= 1), 'Massspur ausserhalb des Rasters: ' + Math.max(...aus)); return aus;
}

// ---- Schattenhülle aus den noch getrennten Teilen: grob je Körperteil, Gewichte der Studie (Vorgabe `renderer`: höchstens 4.000)
const DORFHUELLE = { bursche: { Kopf: 300, Hemd: 1200, Hose: 1000, Stiefel: 560, Haende: 460 }, wirt: { Kopf: 300, Hemd: 900, Weste: 700, Hose: 900, Stiefel: 560, Haende: 420 }, alte: { Kopf: 260, Haargrund: 0, Knoten: 0, Jacke: 1200, Rock: 900, Unterrock: 260, Stiefel: 560, Haende: 420 },
  foerster: { Kopf: 300, Hemd: 900, Weste: 700, Hose: 900, Stiefel: 560, Haende: 420 }, schmiedin: { Kopf: 260, Haargrund: 0, Knoten: 0, Hemd: 1050, Schurz: 760, Hose: 560, Stiefel: 500, Haende: 480 } }[NAME];
const HUELLE = DORFHUELLE ?? (NEU ? { Kopf: 260, Haargrund: 0, Knoten: 0, Feldjacke: ABRIEB ? 1130 : 1180, Schultertuch: 220, Kapuzensack: ABRIEB ? 400 : 200, Kragen: 200, [HOSE ? 'Hose' : 'Female_Ranger_Legs']: 560, Female_Ranger_Feet: 640, Haende: 440, 'BL_Taschenklappe/Brachland · Wollköper': 160 } : MAGD ? { Kopf: 260, Haargrund: 0, Knoten: 0, Jacke: 1100, Schuerze: 700, Hose: 500, Stiefel: 500, Haende: 460 } : { Kopf: 260, Haargrund: 0, Knoten: 0, BL_Jacke: 760, BL_Kapuze: 260, Kragen: 200, Female_Ranger_Legs: 760, Female_Ranger_Feet: 700, 'Female_Ranger_Arms/MI_Ranger': 200, 'Female_Ranger_Arms/MI_Regular_Female': 300, 'BL_Taschenklappe/Brachland · gewalktes Leder': 180, 'BL_Taschenklappe/Brachland · Wollköper': 160 });
const huelle = leer();
/** Schnürung, Nähte und Knöpfe werfen keinen erkennbaren Schatten: Inseln unter 4 % der Fläche fallen vor dem Vereinfachen weg. */
function grossteile(idx, pos) {
  const v = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), wurz = i => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; }, mass = new Map(); let ganz = 0;
  for (let i = 0; i < idx.length; i += 3) { v[wurz(idx[i])] = wurz(idx[i + 1]); v[wurz(idx[i + 1])] = wurz(idx[i + 2]); }
  const p = i => pos.subarray(3 * i, 3 * i + 3);
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [p(idx[i]), p(idx[i + 1]), p(idx[i + 2])], u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - a[k]), f = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]), q = wurz(idx[i]); mass.set(q, (mass.get(q) ?? 0) + f); ganz += f; }
  return idx.filter((_, i) => mass.get(wurz(idx[i - i % 3])) > .04 * ganz);
}
for (const [teil, sollzahl] of Object.entries(HUELLE)) for (const [k, t] of teile) {
  if (k !== teil && !k.startsWith(teil + '/') ) continue;
  if (!sollzahl) { // Kugel um Haarkappe und Knoten, vereinfacht fielen beide zusammen
    const lo = [9, 9, 9], hi = [-9, -9, -9], ab = huelle.pos.length / 3; for (let i = 0; i < t.n.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], t.n.pos[i]); hi[i % 3] = Math.max(hi[i % 3], t.n.pos[i]); }
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 8; j++) { const w = i / 5 * Math.PI, v = j / 8 * 2 * Math.PI, d = [Math.sin(w) * Math.cos(v), Math.cos(w), Math.sin(w) * Math.sin(v)]; huelle.pos.push(...d.map((x, q) => (lo[q] + hi[q]) / 2 + x * (hi[q] - lo[q]) / 2)); huelle.nor.push(...d); huelle.uv.push(0, 0); huelle.far.push(1, 1, 1); huelle.gel.push(...t.n.gel.slice(0, 4)); huelle.gew.push(...t.n.gew.slice(0, 4)); if (i && j) { const q = ab + i * 9 + j; huelle.idx.push(q, q - 1, q - 9, q - 1, q - 10, q - 9); } }
    continue;
  }
  // Gleiche Orte verschweissen, sonst hält jede UV-Naht das Netz fest.
  const orte = new Map(), z = t.n.pos.length / 3, vertritt = new Uint32Array(z); for (let i = 0; i < z; i++) { const s = t.n.pos.slice(3 * i, 3 * i + 3).map(v => Math.round(v * 1e4)).join(); if (!orte.has(s)) orte.set(s, i); vertritt[i] = orte.get(s); }
  const pos = Float32Array.from(t.n.pos), idx = grossteile(Uint32Array.from(t.n.idx, i => vertritt[i]), pos); let [aus] = MeshoptSimplifier.simplify(idx, pos, 3, sollzahl * 3, .2, ['Prune']);
  // `Prune` wirft weg, was klein gegen das ganze Teil ist. Bei zwei Händen 1,6 m auseinander sind das beide: Der Schatten hatte keine Unterarme (D920).
  if (aus.length < sollzahl * 1.5) [aus] = MeshoptSimplifier.simplify(idx, pos, 3, sollzahl * 3, .02);
  const grob = aus.length > sollzahl * 3.6; if (grob) [aus] = MeshoptSimplifier.simplifySloppy(aus, pos, 3, null, sollzahl * 3, .2);
  if (process.env.HUELLE) console.log('Hülle', k, t.n.idx.length / 3, '→', aus.length / 3, grob ? 'grob' : '');
  assert(aus.length > sollzahl * 1.2, `Schattenhülle: ${k} fast leer (${aus.length / 3} von ${sollzahl} Dreiecken)`);
  dazu(huelle, { ...raeume({ ...t.n, lid: undefined, lidn: undefined, mimik: undefined, mimikn: undefined, idx: [...aus] }) });
}
console.log('Schattenhülle', huelle.idx.length / 3, 'Dreiecke'); assert(huelle.idx.length / 3 <= 4000);
// ---- Haar: Eckfarbe relativ zur gewählten Haarfarbe (`legeWahlAn` setzt sie als Materialfarbe), leicht entsättigt gegen Kupfer im Licht.
const TON = FIGUR.haarkanal ?? (MAGD ? [.8, .8, .8] : [.5, .73, 1.09]), straehnen = gruppe('Haargrund', ...(KURZ ? [] : ['Knoten']));
{
  const farbton = FEINBILD && !KURZ ? await fotofarbe(kopfroh, grundroh, { ansatz: FIGUR.haar.ansatz, ...FIGUR.haar.bild }, FIGUR.netz) : null; // D1228
  const bahnen = process.env.HAARBAHNEN ? [] : undefined; // D1230: Bahnen der Karten für die Einzelsträhnen (`tools/haarstraehnen.mjs`)
  const n = straehnen.n, { n: k, zahl } = FOTOHAAR ? await baueFotohaar(kopfroh, FIGUR.haar, FIGUR.netz) : KURZ ? baueKurzhaar(kopfroh, FIGUR.haar) : baueHaar(kopfroh, grundroh, knotenroh, { ...FIGUR.haar, farbton, ergraut, bahnen }), _ = FIGUR.haar?.brauen && console.log('Brauenhaare', brauenhaare(k, { mitte: zielbraue, flaeche: hoehenfeld(neukopf.netz), luecke: ([x, y]) => narbenabstand([-1000 * x, 1000 * (y - 1.6524)]) < 2.2, ...FIGUR.haar.brauen })), z = k.pos.length / 3; console.log('Haarkarten', zahl);
  if (bahnen) { const l = a => Array.from(a); await writeFile(process.env.HAARBAHNEN, JSON.stringify({ bahnen: bahnen.map(b => ({ ...b, f: farbton ? b.p.map(farbton).map(l) : null })), kopf: l(kopfroh), grund: l(grundroh), knoten: l(knotenroh), haar: FIGUR.haar, hals: [KURZHALS, altstoff ? 1.485 : 1.445, altstoff ? 1.545 : 1.532], ...(GAENGERMANN ? { weg: MANNKOPF } : {}) })); console.log('Haarbahnen', bahnen.length); process.exit(0); }
  for (let i = 0; i < n.pos.length / 3; i++) { // Kappe und Knoten tragen Strähnen entlang der Höhe, dunkler als die Karten darüber.
    n.uv[2 * i] = (VOLL + .04 + .92 * (Math.atan2(n.pos[3 * i], -n.pos[3 * i + 2]) / Math.PI * 2.5 + 5) % 1 * .92) / FELDER; n.uv[2 * i + 1] = Math.min(.99, Math.max(.01, (n.pos[3 * i + 1] - 1.55) / .24)); if (farbton) { // D1228: Gebundenes Haar läuft unter den Karten zum Knoten. Nach der Höhe gelegt standen die Strähnen der Kappe quer dazu, in Lücken wie ein Strichcode.
      const d = [0, 1, 2].map(q => n.pos[3 * i + q] - MITTE[q]), l = Math.hypot(...d), t = Math.atan2(d[1], d[0]) / Math.PI * 3 + 6; n.uv[2 * i] = (VOLL + .04 + .92 * Math.abs(2 * (t % 1) - 1)) / FELDER; n.uv[2 * i + 1] = Math.min(.99, Math.max(.01, Math.acos(Math.max(-1, Math.min(1, -d[2] / l))) / Math.PI)); } { const g = FIGUR.haar?.licht ? ansatzmass(FIGUR.haar.ansatz)(n.pos.slice(3 * i, 3 * i + 3)) : null; n.far.fill(g === null ? .72 : .72 + .3 * stufe(14, 3, g), 3 * i, 3 * i + 3); if (farbton) farbton(n.pos.slice(3 * i, 3 * i + 3)).forEach((v, q) => { n.far[3 * i + q] *= v; }); } // D937: am Ansatz so hell wie das Haar darüber
  }
  if (!KURZ) { // D932: Die Kappe endete am Ansatz als gerader Schnitt. Auf den letzten 11 mm läuft sie aus (Deckkraft der Eckfarbe), darüber liegen die Strähnen.
    const ort = i => [0, 1, 2].map(q => Math.round(n.pos[3 * i + q] * 1e4)).join(), kanten = new Map(), rand = [];
    for (let i = 0; i < n.idx.length; i++) { const e = [ort(n.idx[i]), ort(n.idx[i - i % 3 + (i + 1) % 3])]; if (e[0] === e[1]) continue; const s = e.sort().join('|'); kanten.set(s, (kanten.get(s) ?? 0) + 1); }
    for (const [s, zahl] of kanten) if (zahl === 1) rand.push(s.split('|').map(o => o.split(',').map(v => v / 1e4)));
    const zurStrecke = (p, [a, b]) => { const d = b.map((v, q) => v - a[q]), w = p.map((v, q) => v - a[q]), t = Math.min(1, Math.max(0, w.reduce((x, v, q) => x + v * d[q], 0) / (d.reduce((x, v) => x + v * v, 0) || 1))); return Math.hypot(...w.map((v, q) => v - t * d[q])); };
    assert(rand.length > 20, 'Rand der Haarkappe nicht gefunden'); n.art = Array.from({ length: n.pos.length / 3 }, (_, i) => { const p = [0, 1, 2].map(q => n.pos[3 * i + q]); let nah = 9; for (const r of rand) nah = Math.min(nah, zurStrecke(p, r)); return stufe(FIGUR.haar?.licht ? .002 : 0, FIGUR.haar?.licht ? .012 : .011, nah); });
    k.art ??= new Array(z).fill(1); console.log('Haarkappe', rand.length, 'Randkanten,', n.art.filter(v => v < 1).length, 'von', n.art.length, 'Ecken laufen aus');
  }
  dazu(n, { ...k, gel: Array.from({ length: 4 * z }, (_, i) => KURZ ? i % 4 ? 0 : kopfgelenk : n.gel[i % 4]), gew: Array.from({ length: 4 * z }, (_, i) => KURZ ? +!(i % 4) : n.gew[i % 4]) });
  if (FIGUR.vollbart) { // D1353: Der Bart liegt im selben Netz wie das Haar und trägt die Mundformen des Gesichts; `lidschlag.ts` setzt sie nach Namen auf jedem Netz.
    const b = await baueBart(neukopf.netz, FIGUR.netz, MIMIK.length, FIGUR.vollbart), m = b.n.pos.length / 3, vor = n.pos.length / 3; console.log('Bartkarten', b.zahl, 'Farbe', b.mittel.map(v => v.toFixed(3)).join('/')); dazu(n, { ...b.n, gel: Array.from({ length: 4 * m }, (_, i) => i % 4 ? 0 : kopfgelenk), gew: Array.from({ length: 4 * m }, (_, i) => +!(i % 4)), mimik: undefined });
    n.mimik = [...new Array(3 * MIMIK.length * vor).fill(0), ...b.n.mimik]; n.mimikn = new Array(n.mimik.length).fill(0); n.lid = new Array(3 * (vor + m)).fill(0); n.lidn = [...n.lid];
  }
  for (let i = 0; i < n.far.length; i++) n.far[i] = Math.min(1, n.far[i] * TON[i % 3]);
}

// ---- Kopfbild: Haut, Hände, Augen und zwei Farbfelder in einem Atlas 1536 × 2048. `art` sagt dem Shader, was es ist.
const rohbild = async (t, w, h, aus, ton) => { let s = sharp(Buffer.from(t.getImage())).removeAlpha().toColourspace('srgb'); if (aus) s = s.extract(aus); if (ton) s = s.modulate(ton); return s.resize(w, h, { fit: 'fill' }).raw().toBuffer(); };
const AB = EIGEN ? 2048 : 1536, AH = 2048, felder = { farbe: Buffer.alloc(AB * AH * 3, 255), normale: Buffer.alloc(AB * AH * 3), rau: Buffer.alloc(AB * AH * 3) };
for (let i = 0; i < AB * AH; i++) { felder.normale.set([128, 128, 255], i * 3); felder.rau.set([255, 200, 0], i * 3); }
const setze = (feld, daten, x, y, w, h) => { for (let j = 0; j < h; j++) daten.copy(felder[feld], ((y + j) * AB + x) * 3, j * w * 3, (j + 1) * w * 3); };
const teil = k => { const t = [...teile].filter(([n]) => n === k || n.startsWith(k + '/')); assert.equal(t.length, 1, k); teile.delete(t[0][0]); return t[0][1]; };
const lagen = { farbe: 'getBaseColorTexture', normale: 'getNormalTexture', rau: 'getMetallicRoughnessTexture' };
const kopfnetz = leer(); kopfnetz.lid = []; kopfnetz.lidn = []; kopfnetz.mimik = []; kopfnetz.mimikn = []; kopfnetz.art = [];
/** Inseln des Kopfs: Gesicht, Hals, Lidtaschen, Mund. Links Ausschnitt im Hautbild der Studie, rechts Platz im Atlas (ohne Rand). */
const INSELN = [[[.6412, .1824, .9935, .8513], [16, 16, 1000, 1899]], [[.196, .0261, .565, .2396], [1048, 16, 472, 273]], [[.0118, .3671, .1512, .4526], [1048, 321, 240, 147]], [[.7576, .8636, .9237, .9881], [1320, 321, 200, 150]]];
/** Setzt einen Bildausschnitt samt 14 Punkten Rand gegen Ausbluten in den Verkleinerungsstufen. */
async function ausschnitt(feld, t, [u0, v0, u1, v1], [x, y, w, h], ziel) {
  const [gb, gh] = t.getSize(), rand = 14, pu = (u1 - u0) * gb / w, pv = (v1 - v0) * gh / h, links = Math.max(0, Math.round(u0 * gb - rand * pu)), oben = Math.max(0, Math.round(v0 * gh - rand * pv));
  const b = await rohbild(t, w + 2 * rand, h + 2 * rand, { left: links, top: oben, width: Math.min(gb - links, Math.round((w + 2 * rand) * pu)), height: Math.min(gh - oben, Math.round((h + 2 * rand) * pv)) });
  setze(feld, feld === 'farbe' ? hautbild(b, ziel) : b, x - rand, y - rand, w + 2 * rand, h + 2 * rand);
}
function kopfinseln(n) {
  for (let i = 0; i < n.uv.length; i += 2) {
    const [u, v] = [n.uv[i], n.uv[i + 1]], insel = INSELN.find(([[a, b, c, d]]) => u > a - .001 && u < c + .001 && v > b - .001 && v < d + .001);
    if (!insel) { n.uv[i] = 1420 / AB; n.uv[i + 1] = 400 / AH; continue; } // zwei verdeckte Tränenpunkte
    const [[a, b, c, d], [x, y, w, h]] = insel; n.uv[i] = (x + (u - a) / (c - a) * w) / AB; n.uv[i + 1] = (y + (v - b) / (d - b) * h) / AH;
  }
}
/** Kehle und Unterkiefer liegen auf einer eigenen Bildinsel mit aufgemaltem Schatten. Neben der helleren Wange stand die Naht am Hals wie eine Narbe. */
async function glaetteKehle(n) {
  const [x0, y0, w, h] = INSELN[1][1], F = felder.farbe, R = 14, ort = (x, y) => 3 * ((y + y0) * AB + x + x0), T = [0, 0, 0]; let polygone = '';
  // Grundton: der Kiefer auf der Bildinsel des Gesichts. Die Wange ist röter, damit wurde der Hals rosa.
  const kiefer = []; for (let i = 0; i < n.pos.length / 3; i++) { const [x, y, z] = n.pos.slice(3 * i, 3 * i + 3), u = Math.round(n.uv[2 * i] * AB), v = Math.round(n.uv[2 * i + 1] * AH); if (y > 1.55 && y < 1.578 && Math.abs(x) > .035 && z < 0 && u < 1016) kiefer.push(3 * (v * AB + u)); }
  assert(kiefer.length > 20, 'Kieferton fehlt'); for (const o of kiefer) for (let k = 0; k < 3; k++) T[k] += F[o + k] / kiefer.length;
  for (let t = 0; t < n.idx.length; t += 3) { const e = [0, 1, 2].map(k => [n.uv[2 * n.idx[t + k]] * AB - x0, n.uv[2 * n.idx[t + k] + 1] * AH - y0]); if (e.every(([x, y]) => x > -4 && x < w + 4 && y > -4 && y < h + 4)) polygone += `<polygon points="${e.map(v => v.join()).join(' ')}"/>`; }
  assert(polygone, 'Insel der Kehle fehlt');
  const maske = await sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#000"/><g fill="#fff">${polygone}</g></svg>`)).removeAlpha().extractChannel(0).raw().toBuffer(), alt = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) alt[3 * (y * w + x) + k] = F[ort(x, y) + k];
  // Naht zum Gesicht (D922): Ecken, die auf beiden Inseln liegen, geben der Kehle die Farbe des Gesichts vor. Nach innen läuft sie in den Grundton aus.
  const gleich = new Map(), naht = []; for (let i = 0; i < n.pos.length / 3; i++) { const s = n.pos.slice(3 * i, 3 * i + 3).map(v => Math.round(v * 2e4)).join(); (gleich.get(s) ?? gleich.set(s, []).get(s)).push([n.uv[2 * i] * AB, n.uv[2 * i + 1] * AH]); }
  for (const L of gleich.values()) { const a = L.find(([u, v]) => u > x0 - 2 && u < x0 + w + 2 && v > y0 - 2 && v < y0 + h + 2), b = L.find(([u]) => u < 1016); if (!a || !b) continue; const s = [0, 0, 0]; for (let j = -6; j <= 6; j += 2) for (let i = -6; i <= 6; i += 2) { const o = 3 * (Math.min(AH - 1, Math.max(0, Math.round(b[1]) + j)) * AB + Math.min(1015, Math.max(0, Math.round(b[0]) + i))); for (let k = 0; k < 3; k++) s[k] += F[o + k] / 49; } naht.push([a[0] - x0, a[1] - y0, s]); }
  assert(naht.length > 20, 'Naht der Kehle fehlt');
  // Poren und Flecken aus einem Wangenstück des fertigen Gesichts, auf die gröbere Insel verkleinert und gespiegelt gekachelt.
  const mass = (INSELN[0][1][2] / (INSELN[0][0][2] - INSELN[0][0][0])) / (w / (INSELN[1][0][2] - INSELN[1][0][0])), K = 56; let wange = [9]; for (let i = 0; i < n.pos.length / 3; i++) { const p = n.pos.slice(3 * i, 3 * i + 3), d = Math.hypot(p[0] - .045, p[1] - 1.592, p[2] + .055); if (d < wange[0] && n.uv[2 * i] * AB < 1016) wange = [d, n.uv[2 * i] * AB, n.uv[2 * i + 1] * AH]; }
  const S = Math.round(K * mass), stueck = await sharp(F, { raw: { width: AB, height: AH, channels: 3 } }).extract({ left: Math.round(wange[1] - S / 2), top: Math.round(wange[2] - S / 2), width: S, height: S }).resize(K, K).raw().toBuffer(), weichst = await sharp(stueck, { raw: { width: K, height: K, channels: 3 } }).blur(5).raw().toBuffer(), falte = v => { v %= 2 * K; return v < K ? v : 2 * K - 1 - v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = [0, 0, 0]; let m = 0; for (let j = -R; j <= R; j += 2) for (let i = -R; i <= R; i += 2) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= w || v >= h || maske[v * w + u] < 128) continue; m++; for (let k = 0; k < 3; k++) s[k] += alt[3 * (v * w + u) + k]; }
    const drin = maske[y * w + x] >= 128, ton = [0, 0, 0]; let g = 1 / 45 ** 4, r2 = 1e9; for (let k = 0; k < 3; k++) ton[k] = g * T[k]; for (const [u, v, c] of naht) { const d = (u - x) ** 2 + (v - y) ** 2, e = 1 / (d + 4) ** 2; r2 = Math.min(r2, d); g += e; for (let k = 0; k < 3; k++) ton[k] += e * c[k]; } for (let k = 0; k < 3; k++) ton[k] /= g; const innen = stufe(4, 40, Math.sqrt(r2)); for (let k = 0; k < 3; k++) { const grund = m ? s[k] / m : T[k], q = 3 * (falte(y) * K + falte(x)) + k; F[ort(x, y) + k] = Math.max(0, Math.min(255, Math.round((ton[k] + .4 * (FIGUR.halskorn ?? 1) * innen * (grund - T[k])) * (stueck[q] / Math.max(1, weichst[q])) ** (.7 * (FIGUR.halskorn ?? 1)) + (drin ? innen * Math.max(-7, Math.min(7, alt[3 * (y * w + x) + k] - grund)) : 0)))); }
  }
}
/** Gemalter Übergang zur Haarkappe. `f(p, weite)` liefert je Bildpunkt drei Faktoren. */
function bemale(n, f) {
  const weite = ansatzweite(n), fertig = new Uint8Array(AB * AH);
  for (let t = 0; t < n.idx.length; t += 3) {
    const e = [n.idx[t], n.idx[t + 1], n.idx[t + 2]], W = e.map(i => weite[i]); if (Math.min(...W) >= .0139) continue; const P = e.map(i => n.pos.slice(3 * i, 3 * i + 3)); if (P[0][1] < 1.5) continue;
    const U = e.map(i => [n.uv[2 * i] * AB, n.uv[2 * i + 1] * AH]), A = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (!A || U.some(u => u[0] > 1030)) continue;
    for (let y = Math.floor(Math.min(...U.map(u => u[1]))); y <= Math.max(...U.map(u => u[1])); y++) for (let x = Math.floor(Math.min(...U.map(u => u[0]))); x <= Math.max(...U.map(u => u[0])); x++) {
      const px = x + .5, py = y + .5, b = ((px - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (py - U[0][1])) / A, c = ((U[1][0] - U[0][0]) * (py - U[0][1]) - (px - U[0][0]) * (U[1][1] - U[0][1])) / A, a = 1 - b - c, o = y * AB + x;
      if (a < -.001 || b < -.001 || c < -.001 || fertig[o]) continue; fertig[o] = 1; const w = f([0, 1, 2].map(k => a * P[0][k] + b * P[1][k] + c * P[2][k]), a * W[0] + b * W[1] + c * W[2]); for (let k = 0; k < 3; k++) felder.farbe[3 * o + k] = Math.min(255, Math.round(felder.farbe[3 * o + k] * w[k]));
    }
  }
}
/** Abstand jeder Kopfecke zur Haarkappe (bis 14 mm). Je Ecke statt je Bildpunkt: Das Feld ist glatt, die Suche war die halbe Bauzeit. */
function ansatzweite(n) {
  const Z = .014, m = new Map(), s = (a, b, c) => ((a + 256) * 512 + b + 256) * 512 + c + 256; for (let i = 0; i < grundroh.length; i += 3) { const p = grundroh.slice(i, i + 3), k = s(...p.map(v => Math.floor(v / Z))); (m.get(k) ?? m.set(k, []).get(k)).push(p); }
  const mass = (KURZ ? ansatzabstand : ansatzmass)(FIGUR.haar?.ansatz, FIGUR.haar?.kranz); // 1 Grad sind am Ansatz rund 1,9 mm
  // D938: Zwischen Schläfe und Ohr reicht das Haar tiefer als die Kappe (`ohr`). Nach ihr gemessen blieb die Haut dort hell und schien als kahler Fleck durch.
  const linie = FIGUR.haar?.licht && kopfhaut(kopfroh, grundroh, { ohr: 0, ...FIGUR.haar }).linie, seitlich = p => { if (!linie) return Z; const [x, y, z] = p.map((v, k) => v - MITTE[k]), az = Math.atan2(x, -z) * 180 / Math.PI; return Math.abs(az) < 58 || Math.abs(az) > 108 ? Z : Math.max(0, .006 - .0014 * (Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI - linie(az))); };
  return Float32Array.from({ length: n.pos.length / 3 }, (_, e) => { const p = n.pos.slice(3 * e, 3 * e + 3), grad = KURZ || p[1] > 1.63 && p[2] < 0 ? mass(p) : null; if (grad !== null) return Math.min(Z, Math.max(0, .006 - .0019 * grad)); const g = p.map(v => Math.floor(v / Z)); let d = Math.min(Z, seitlich(p)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of m.get(s(g[0] + i, g[1] + j, g[2] + k)) ?? []) d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); return d; });
}
/** Kurzes Haar (D929): Bis 9 Grad ins Haar hinein stehen Stoppeln auf der Haut, erst darunter wird sie dunkel. Je Bildpunkt gerechnet, je Ecke stand die Kante in Zacken. */
const kurzmass = KURZ && ansatzabstand(FIGUR.haar.ansatz, FIGUR.haar.kranz);
function kurzansatz([x, y, z]) {
  const g = kurzmass([x, y, z]); if (g === null) return [1, 1, 1]; const korn = krume([x * 2.2, y, z * 2.2], .0011, 3), a = .62 * stufe(korn * 5 - 3, korn * 5 + 4.5, g - (FIGUR.haar.foto ? 12 * stufe(.004, -.006, z) : 0) /* D1224: vorn trägt die Haut das Haar der Vorlage */), tief = stufe(9, 22, g - (FIGUR.haar.foto ? 5 * stufe(.004, -.006, z) : 0));
  const nah = FIGUR.haar.foto ? .2 * stufe(-8, 3, g) * (.8 + .2 * korn) : 0; // D1227: weicher Kontaktschatten, das Haar nimmt der Haut davor Himmelslicht; warm, weil Licht in der Haut streut.
  return [.5, .47, .47].map((t, k) => (1 - a + a * t) * (1 - .5 * tief) * (1 - nah * [.92, 1, .98][k])); // D1223: Dunkler Grund schon 6 Grad hinter der Linie stand als schwarzer Streif an der Schläfe.
}
/** Ansatzhaar auf Stirn und Schläfe. Brauenschatten, Lippenrot und Male trägt seit D772 das Zielbild selbst. */
const fotomass = FEINBILD && !KURZ && ansatzabstand(FIGUR.haar.ansatz, KRANZ);
function hautuebergang([x, y, z], d) {
  if (fotomass) { // D1228: Vorn trägt die Haut das Haar der Vorlage. Dunkler Grund liegt erst dahinter, davor nur der weiche Kontaktschatten wie beim kurzen Haar.
    const g = fotomass([x, y, z]), vorn = stufe(.004, -.006, z), nah = (FIGUR.haar.hell ? .1 : .2) * vorn * stufe(-8, 3, g) * (.8 + .2 * krume([x * 2.2, y, z * 2.2], .0011, 3)), grund = altgrund([x, y, z], d); const t = 1 - vorn * stufe(17, 8, g);
    return grund.map((v, k) => (1 + (v - 1) * t) * (1 - nah * [.92, 1, .98][k]));
  }
  return altgrund([x, y, z], d);
}
function altgrund([x, y, z], d) {
  if (FIGUR.haar?.hell) { const a = stufe(.011, .003, d) * (.7 + .3 * krume([x * 3, y, z * 3], .0016, 3)); return [.74, 1.02, 1.28].map(t => 1 - a + a * t); } // Weisses Haar: grauer, heller Grund. Dunkel stand er als Strich auf der Stirn, hautfarben als Loch über dem Ohr.
  const licht = FIGUR.haar?.licht, seit = licht ? stufe(56, 68, Math.atan2(Math.abs(x), .015 - z) * 180 / Math.PI) : 1; // D937: An Stirn und Schläfe scheint die Haut durch dünnes Haar. Über und hinter dem Ohr bleibt sie dunkel, dort las sie sich als kahle Stelle (D938).
  const a = ((licht ?? .88) * (1 - seit) + .88 * seit) * stufe(.013, .001, d) * (.62 + .38 * krume([x * 3, y, z * 3], .0016, 3)); return (FIGUR.haar?.licht ? [.25, .32, .38] /* kühler: In der Sonne schien die Kopfhaut rötlich durch */ : [.4, .34, .31]).map(t => (1 - a + a * t) * (1 - (.12 * (1 - seit) + .55 * seit) * stufe(.002, 0, d))); // unter den Karten liegt dunkles Unterhaar, keine helle Kopfhaut
}
function kopfteil(t, art, [x, y, w, h], [u0, v0, u1, v1], farbe = true) {
  const z = t.n.pos.length / 3; for (let i = 0; i < z; i++) { const u = klemme((t.n.uv[2 * i] - u0) / (u1 - u0)), v = klemme((t.n.uv[2 * i + 1] - v0) / (v1 - v0)); t.n.uv[2 * i] = (x + u * w) / AB; t.n.uv[2 * i + 1] = (y + v * h) / AH; }
  if (!farbe) t.n.far.fill(1); dazu(kopfnetz, { ...t.n, lid: t.n.lid ?? new Array(3 * z).fill(0), lidn: t.n.lidn ?? new Array(3 * z).fill(0), mimik: t.n.mimik ?? new Array(3 * MIMIK.length * z).fill(0), mimikn: t.n.mimikn ?? new Array(3 * MIMIK.length * z).fill(0), art: new Array(z).fill(art) });
}
{
  const kopf = teil('Kopf'), hand = EIGEN ? null : teil('Female_Ranger_Arms/MI_Regular_Female'), HU = [.32, .03, .56, .31], HF = [1048, 500, 246, 287];
  // Die Hand bekommt die mittlere Farbe der Wangen, sonst sitzt am Ärmel eine fremde Haut.
  const [gb, gh] = kopf.mat.getBaseColorTexture().getSize(), wange = mittelfarbe(await rohbild(kopf.mat.getBaseColorTexture(), 64, 64, { left: Math.round(.86 * gb), top: Math.round(.4 * gh), width: Math.round(.06 * gb), height: Math.round(.05 * gh) }));
  assert(!vormKragen || vormKragen.length === kopf.n.pos.length); { const t = kopf.mat.getBaseColorTexture(), vorher = await rohbild(t, gb, gh), kanten = [-1, 1].map(q => neukopf.lidkante.map(l => [-1000 * l.p[0], 1000 * (l.p[1] - 1.6524)]).filter(l => l[0] * q > 0)), idx = kopf.n.idx.filter((_, q) => kopf.n.idx[q - q % 3] < brustAb), /* Die Brust des Burschen leiht sich Halshaut, gemalt wird dort nur der Hals. */ frei = { ...kopf.n, idx, pos: vormKragen ?? kopf.n.pos }, gemalt = Buffer.from(await merke('haut', [frei.pos, kopf.n.nor, kopf.n.uv, idx, vorher, kanten], () => zielhaut(frei, vorher, gb, gh, kanten))),
    // D1238: Oberlidkante = Kantenpunkte, die beim Schliessen mehr als 3 mm wandern; der Weg `zu` steht im selben Raum wie `p`.
    { roh, bericht } = lidhaut(frei, neukopf.lidkante.filter(l => l.p[1] - l.zu[1] > .003).map(l => [...l.p, ...l.zu]), gemalt, gb, gh); console.log('Lidhaut gegen Umgebung vorher/nachher', JSON.stringify(bericht)); t.setMimeType('image/png').setImage(new Uint8Array(await sharp(roh, { raw: { width: gb, height: gh, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer())); }
  for (const [feld, hole] of Object.entries(lagen)) {
    for (const [von, nach] of INSELN) await ausschnitt(feld, kopf.mat[hole](), von, nach);
    if (hand) await ausschnitt(feld, hand.mat[hole](), HU, HF, wange);
  }
  const stark = kopf.mat.getNormalScale(); if (stark !== 1) for (let i = 0; i < felder.normale.length; i++) if (i % 3 < 2) felder.normale[i] = Math.max(0, Math.min(255, Math.round(128 + (felder.normale[i] - 128) * stark)));
  kopfinseln(kopf.n); kopfteil(kopf, 1, [0, 0, AB, AH], [0, 0, 1, 1]); if (hand) kopfteil(hand, 1, HF, HU);
/** D1401: Talg sitzt auf Stirn, Nase und Lippe, die Wange ist matt. Deckkraft .8 = matt, 1 = Glanz wie bisher (`held.ts`). Höhe über der Pupille 1,6524 m, Seite in Metern. */
if (FIGUR.roete) for (let i = 0; i < kopfnetz.art.length; i++) { if (kopfnetz.art[i] !== 1) continue; const [x, y0, z] = kopfnetz.pos.slice(3 * i, 3 * i + 3), y = y0 - 1.6524, blase = (cy, rx, ry) => z < 0 ? Math.exp(-((x / rx) ** 2) - (((y - cy) / ry) ** 2)) : 0; kopfnetz.art[i] = .8 + .2 * Math.min(1, blase(.045, .034, .02) + blase(-.028, .012, .03) + blase(-.075, .02, .009)); }
  await glaetteKehle(kopf.n); bemale(kopf.n, KURZ ? kurzansatz : hautuebergang);
  if (EIGEN) { // Hände in der rechten Spalte des Atlas, Grundton aus Wange und Kiefer des fertigen Hautbilds.
    const T = [0, 0, 0]; let m = 0; for (let y = 900; y < 1300; y += 4) for (let x = 330; x < 690; x += 4) { m++; for (let k = 0; k < 3; k++) T[k] += felder.farbe[3 * (y * AB + x) + k]; }
    const foerster = NAME === 'foerster';
    const grund = T.map((v, k) => foerster ? v / m : Math.min(255, v / m * [.97, 1.06, 1.1][k] * (FIGUR.handhell ?? 1)));
    await maleHaende(magdhand.haende, magdhand.orte, felder, AB, grund, PLATZ,
      foerster ? .42 : NEU ? .4 : 1, FIGUR.handalt ?? 0, foerster);
    kopfteil(teil('Haende/MI_Regular_Female'), 1, [0, 0, AB, AH], [0, 0, 1, 1]);
  }
  const augen = teil('Augapfel_L'), HALB = 13; if (MIMIK.includes('Offen')) dazu(augen.n, baueMund(neukopf.lippen, kopfgelenk)); setze('farbe', augenbild(440, 440 / (2 * HALB)), 1064, 840, 440, 440); for (let y = 840; y < 858; y++) for (let x = 1064; x < 1082; x++) felder.farbe.set([148, 114, 104], 3 * (y * AB + x)); // Ecke: Tränenfilm
  const fuelle = (x, y, w, h, rau) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) felder.rau.set([255, Math.round(rau * 255), 0], (j * AB + i) * 3); };
  fuelle(1050, 826, 468, 468, .16); fuelle(1050, 1320, 200, 400, .6);
  kopfteil(augen, .5, [1064, 840, 440, 440], [0, 0, 1, 1]);
  const brauen = teil('Brauen und Wimpern'); for (let i = 0; i < brauen.n.far.length; i += 3) { const l = (brauen.n.far[i] + brauen.n.far[i + 1] + brauen.n.far[i + 2]) / 3 / hell; [.8, 1.05, 1.25].forEach((ton, q) => { brauen.n.far[i + q] = .5 * Math.min(1, l * ton); }); } kopfteil(brauen, 0, [1150, 1500, 1, 1], [0, 0, 1, 1]);
}
/** Unbemalter Grund im Hautbild ist weiss. Aus der Entfernung mischt die Grafikkarte ihn in die Ränder, Finger und Handgelenke bekamen helle Punkte (D920).
 *  Darum läuft die Farbe der Inseln `WEIT` Bildpunkte über ihren Rand hinaus, dahinter steht ihr Mittel. Das weisse Feld der Brauen bleibt, dort zählt nur die Eckfarbe. */
function fuelleGrund(b, frei, WEIT = 48) {
  const weiss = o => b[3 * o] === 255 && b[3 * o + 1] === 255 && b[3 * o + 2] === 255, sperre = o => { const x = o % AB, y = (o - x) / AB; return x >= frei[0] && x < frei[0] + frei[2] && y >= frei[1] && y < frei[1] + frei[3]; };
  const zu = new Uint8Array(AB * AH), T = [0, 0, 0]; let rand = [], m = 0;
  for (let o = 0; o < zu.length; o++) if (sperre(o)) zu[o] = 2; else if (!weiss(o)) { zu[o] = 1; m++; for (let k = 0; k < 3; k++) T[k] += b[3 * o + k]; }
  for (let o = 0; o < zu.length; o++) if (zu[o] === 1) rand.push(o);
  for (let r = 0; r < WEIT; r++) { const neu = []; for (const o of rand) { const x = o % AB; for (const [n, gut] of [[o - 1, x > 0], [o + 1, x < AB - 1], [o - AB, o >= AB], [o + AB, o < zu.length - AB]]) if (gut && !zu[n]) { zu[n] = 1; for (let k = 0; k < 3; k++) b[3 * n + k] = b[3 * o + k]; neu.push(n); } } rand = neu; }
  for (let o = 0; o < zu.length; o++) if (!zu[o]) for (let k = 0; k < 3; k++) b[3 * o + k] = Math.round(T[k] / m);
}
if (EIGEN) fuelleGrund(felder.farbe, [1050, 1320, 200, 400]);
const fertig = async (daten, w, h, name, guete) => basis.createTexture(name).setMimeType('image/webp').setImage(new Uint8Array(await sharp(daten, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: guete, smartSubsample: true }).toBuffer()));
const kopfbild = { farbe: await fertig(felder.farbe, AB, AH, 'Kopf Farbe', 87), normale: await fertig(felder.normale, AB, AH, 'Kopf Normale', 80), rau: DORF ? await fertig(await sharp(felder.rau, { raw: { width: AB, height: AH, channels: 3 } }).resize(AB / 2, AH / 2, { kernel: 'cubic' }).raw().toBuffer(), AB / 2, AH / 2, 'Kopf Rauheit', 82) : await fertig(felder.rau, AB, AH, 'Kopf Rauheit', 78) }; // D929: Rauheit ändert sich weich, halbe Auflösung spart je Figur 16 MB Grafikspeicher.

// ---- Kleidung: gekachelte Stoffe vertragen keinen Atlas. Sie liegen als Stapel 512 × (512 · Lagen) in der Datei,
// `src/spieler/lagenstoff.ts` macht daraus eine Bildreihe mit eigener Wiederholung je Lage.
const LG = 512, kleid = leer(), stapel = { farbe: [], normale: [], rau: [] }; kleid.lage = [];
// `_saum` (D923): 1 = Jacke, .98 = liegt auf oder unter ihr und schwingt mit, 0 = Hose, Stiefel, Hände, Kragen. `src/spieler/kleiderfall.ts` bewegt damit den Saum im gemeinsamen Netz.
// D1839. IDs im gemeinsamen Netz behalten auch nach Meshopt ihre Bedeutung.
// Die Namen liegen einmal je Mesh im GLB, die Steuerpunkte in Bindepose (mm).
const saume = (wert, name) => {
  if (ABRIEB) {
    kleid.stuecke ??= []; kleid.stueck ??= [];
    const id = kleid.stuecke.push(name)-1;
    while (kleid.stueck.length < kleid.pos.length/3) kleid.stueck.push(id);
  }
  if (NEU) { kleid.saum ??= []; while (kleid.saum.length < kleid.pos.length / 3) kleid.saum.push(wert); } };
if (DORF) { for (const [art] of DORF) for (const [k, b] of Object.entries(magdstoff(art, LG, { wolken, gewebe, flachs: STOFFPROBE }))) stapel[k].push(b);
  for (const k of magdhand.teile.keys()) {
    const { n } = teil(k);
    if (NAME === 'foerster') {
      kleid.falten ??= [];
      const meter = DORF[Math.floor(n.lage[0])][1];
      for (let i = 0; i < n.uv.length; i += 2) {
        kleid.falten.push(...faltenort(k, n.uv[i]*meter, n.uv[i+1]*meter));
      }
    }
    dazu(kleid, n);
  }
}
else if (MAGD) { LAGEN.forEach(([art]) => { for (const [k, b] of Object.entries(magdstoff(art, LG, { wolken, gewebe }))) stapel[k].push(b); }); for (const k of magdhand.teile.keys()) { const { n } = teil(k); const falsch = k === 'Hose' && umgeklappt(n); dazu(kleid, falsch ? { ...n, lage: n.lage.map((l, i) => l + (falsch.has(i) ? .36 : .3)) } : k === 'Jacke' ? { ...n, lage: n.lage.map((l, i) => l + .3 * stufe(1.03, .97, n.pos[3 * i + 1])) } : n); } } // Bruchteil: Tiefenversatz hinter die Schürze, siehe `lagenstoff.ts`. Der Bund der Jacke stach beim Hocken 4 cm weit an der Hüfte hindurch (D928).
// D1841. Der Schnitt und die alten Lagen bleiben für den Stoffgang
// erhalten. Auf der Feldjacke unterscheidet der eigene Kartenplatz
// das Stopftuch. Nähte und Umschlag sitzen in der Lage ihres Trägers.
function gewebeorte(n) {
  const feld = new Int16Array(4*n.lage.length);
  for(let i=0;i<n.lage.length;i++) {
    const name=n.stuecke[n.stueck[i]], u=.15*n.uv[2*i], v=.15*n.uv[2*i+1];
    let lage=Math.round(n.lage[i]), fett=0, quer=0, hoch=0;
    if (/^(Schultertuch|Kapuzensack|Kapuzennaht)$/.test(name)) lage=9;
    if (name==='Feldjacke' && Math.abs(u-2)<.1) lage=10;
    if (name==='Riemen') lage=11;
    if (name==='Knoepfe') lage=8;
    if (/^BL_Taschenklappe.*(Wollköper|Leder)$/.test(name)) lage=12;
    // Eingriff Z. 216–229 und der 51-mm-Aufschlag unmittelbar
    // über der Hand (Kartenmaße der Belege in gaengerkleid).
    if (/^Tasche-?1$/.test(name)) fett=stufe(1.075,1.097,v);
    if (/^Klappe/.test(name)) fett=stufe(1.086,1.056,v);
    if (lage===0 && u>.7) fett=stufe(.58,.604,v);
    if (lage===12) fett=stufe(.962,1.02,n.pos[3*i+1]);
    if (lage===4 || name==='Female_Ranger_Feet') {
      const hinten=bruch.uv[4*i+2]/65535;
      const ort=bruch.orte.map((bild,h)=>lehmort(bild[i][0],bild[i][1],h,lage!==4));
      // Rückseite in gespiegelter Laufrichtung, der Übergang liegt
      // am Beinrand, nicht quer über dem Spritzfeld.
      quer=ort[0][0]*(1-hinten)+(512-ort[1][0])*hinten;
      hoch=ort[0][1]*(1-hinten)+ort[1][1]*hinten;
    }
    feld.set([lage,Math.round(255*fett),Math.round(quer),Math.round(hoch)],4*i);
  }
  return feld;
}

const scan = ABRIEB && await scanlagen(LG);
const einlegen = karte => { for(const [k,b] of Object.entries(karte)) stapel[k].push(b); };
if (NEU) {
  const garn = art => magdstoff(art,LG,{wolken,gewebe:(b,f)=>gewebe(b,f,.45)});
  if (ABRIEB) {
    // Jacke und Hose verwenden getrennte Ausschnitte des Köpers.
    einlegen(await scan('jackenkoeper',.93,.12,.74,.92));
    einlegen(await scan('loden',.94,.92,1.12,.85,garn('Strick')));
    einlegen(await scan('loden',.92,.85,.82,.59,garn('Rippe')));
    einlegen(await scan('leinen',.89,.71,1.3,1.32));
  } else for(const [art] of GAENGERLAGEN) einlegen(garn(art));
  for (const k of magdhand.teile.keys()) {
    dazu(kleid, teil(k).n);
    saume(k==='Feldjacke' ? 1 : /^(Haende|Hose|Hosenbesatz|Hosennaht)$/.test(k) ? 0 : .98,k);
  }
}
if (ABRIEB) for (const k of ['BL_Taschenklappe/Brachland · Wollköper', 'BL_Taschenklappe/Brachland · gewalktes Leder', 'Deckenrolle/Leinen']) { const { n } = teil(k); dazu(kleid, { ...n, lid: undefined, lidn: undefined, mimik: undefined, mimikn: undefined, lage: Array.from({ length: n.pos.length / 3 }, () => 3) }); saume(.98,k); }
if (!MAGD) for (const [schluessel, ...namen] of [['Köper', ...(HOSE ? [] : ['Female_Ranger_Legs']), 'BL_Taschenklappe/Brachland · Wollköper', 'Innenkapuze'], ['Fettleder', 'Female_Ranger_Feet', 'BL_Taschenklappe/Brachland · gewalktes Leder'], ['Leinen', 'Kragen'], ['Ranger', 'Female_Ranger_Arms/MI_Ranger'], ['Holz', 'BL_Faltmass'], ['Messing', 'BL_Taschenklappe/Brachland · mattes Messing']].filter(([k]) => !NEU || k !== 'Ranger').map(z => ABRIEB ? z.filter(k => !/Taschenklappe.*(Wollköper|Leder)|^(Kragen|Innenkapuze)$/.test(k)) : z)) {
  const lage = stapel.farbe.length; let mat;
  for (const n of namen) { const t = teil(n); mat ??= t.mat; dazu(kleid, { ...t.n, lid: undefined, lidn: undefined, mimik: undefined, mimikn: undefined, lage: Array.from({ length: t.n.pos.length / 3 }, (_, i) => lage + (HOSE && n === 'Female_Ranger_Feet' ? .3 * stufe(.15, .18, t.n.pos[3 * i + 1]) : 0)) /* D1818: Der Schaft steckt im Hosenbein und liegt in der Tiefe dahinter. */ }); saume(/^BL_(Taschenklappe|Faltmass)/.test(n) ? .98 : 0,n); }
  // Die ehemalige Kragenlage trägt die trockenen Spritzer.
  if (ABRIEB && schluessel==='Köper') {
    einlegen(await scan('wollkoeper',.88,.42,1.23,.94));
    continue;
  }
  if (ABRIEB && schluessel==='Fettleder') {
    einlegen(await scan('leder',.62,.02,.34,.36));
    continue;
  }
  if (!namen.length) {
    if (schluessel==='Köper') einlegen(stoffkachel(schluessel,LG));
    else for(const k of Object.keys(stapel)) stapel[k].push(
      ABRIEB && k==='rau' ? await lehmkarte(LG) : ABRIEB && k==='normale' ? await lederlinien(LG) : Buffer.alloc(LG*LG*3,128));
    continue;
  }
  const ft = mat.getBaseColorTexture(), nt = mat.getNormalTexture(), rt = mat.getMetallicRoughnessTexture(), k = mat.getNormalScale();
  if (schluessel === 'Köper' || schluessel === 'Fettleder') { for (const [k, b] of Object.entries(stoffkachel(schluessel, LG))) stapel[k].push(b); continue; }
  const fb = ft ? await rohbild(ft, LG, LG, null, schluessel === 'Ranger' ? { saturation: .55, brightness: .85 } : null) : Buffer.alloc(LG * LG * 3, 255);
  if (schluessel === 'Leinen') { // Gewachster Faden im Stoffton: Helle Stiche zeichneten sonst jede Falte nach. Das Relief bleibt.
    const h = i => .3 * fb[i] + .59 * fb[i + 1] + .11 * fb[i + 2]; let m = 0; for (let i = 0; i < fb.length; i += 3) m += h(i) / (fb.length / 3);
    for (let i = 0; i < fb.length; i += 3) { const l = h(i), z = m * 1.12; if (l > z) for (let q = 0; q < 3; q++) fb[i + q] = Math.round(fb[i + q] * (z + (l - z) * .15) / l); }
  }
  // Der Kragen trägt dasselbe Gewebe wie die Jacke, in seine Kachel (rund 25 cm) gerechnet: Fäden 2 mm, gröber als echt, damit ein Bildpunkt sie noch trennt.
  const tuch = schluessel === 'Leinen' ? gewebe(LG, 128) : null;
  if (tuch) for (let i = 0; i < LG * LG; i++) {
    const alt = stufe(.42, .7, tuch.wolke[i]), h = tuch.hoehe[i], f = (.72 + .56 * h) * (.84 + .3 * alt), ab = .5 * alt * stufe(.5, .85, h), l = (.3 * fb[3 * i] + .59 * fb[3 * i + 1] + .11 * fb[3 * i + 2]) * f * 1.22;
    [1.07, 1, .86].forEach((t, q) => { fb[3 * i + q] = Math.min(255, Math.round(fb[3 * i + q] * f * (1 - ab) + l * t * ab)); });
  }
  stapel.farbe.push(fb);
  const nb = nt ? await rohbild(nt, LG, LG) : Buffer.alloc(LG * LG * 3); for (let i = 0; i < nb.length; i += 3) { const v = nt ? [(nb[i] / 127.5 - 1) * k, (nb[i + 1] / 127.5 - 1) * k, nb[i + 2] / 127.5 - 1] : [0, 0, 1], l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) nb[i + q] = Math.round((v[q] / l + 1) * 127.5); }
  if (tuch) for (let y = 0; y < LG; y++) for (let x = 0; x < LG; x++) {
    const h = (a, c) => tuch.hoehe[((y + c + LG) % LG) * LG + (x + a + LG) % LG], i = 3 * (y * LG + x), z = nb[i + 2] / 127.5 - 1, v = eins([nb[i] / 127.5 - 1 + z * .55 * (h(-1, 0) - h(1, 0)), nb[i + 1] / 127.5 - 1 + z * .55 * (h(0, 1) - h(0, -1)), z]); for (let q = 0; q < 3; q++) nb[i + q] = Math.round((v[q] + 1) * 127.5);
  }
  stapel.normale.push(nb);
  const rb = rt ? await rohbild(rt, LG, LG) : Buffer.alloc(LG * LG * 3, 255); for (let i = 0; i < rb.length; i += 3) { rb[i + 1] = Math.round(rb[i + 1] * mat.getRoughnessFactor()); rb[i + 2] = Math.round(rb[i + 2] * mat.getMetallicFactor()); }
  // Die stumpfen Rahmen auf dem getragenen Gurt (G150, Z. 146/198).
  // Die ortsabhängige Rauheit der Stege setzt lagenstoff.ts.
  if (ABRIEB && schluessel === 'Messing') {
    // Die Patina liegt in den Ecken, die blanken Stege reflektieren.
    fb.fill(215);
    for(let i=0;i<rb.length;i+=3) rb.set([255,114,186],i);
  }
  stapel.rau.push(rb);
}
if (!MAGD) gruppe('BL_Faltmassgelenk');
const messorte = ABRIEB && JSON.parse(readFileSync(new URL('./mess/gliedmass.json',import.meta.url))).brachgaengerin.schulter;
const lichtwerte=ABRIEB && messorte.licht.map((probe,i)=>probe.map((v,k)=>
  k>=4 && k<=6 ? v*(messorte.nachlicht[i]?.[k-4]??1) : v));
const bruch = ABRIEB && await faltenbahn(kleid,magdhand.studienstand(kleid));
if (ABRIEB) {

  assert.equal(stapel.farbe.length,9);
  einlegen(await scan('loden',.95,.49,.79,1.12)); // Kapuze und Tuch
  einlegen(await scan('loden',.97,1,1.48,1.51)); // Wollflicken
  einlegen(await scan('leder',.82,.03,1.28,1.47)); // Gurt
  einlegen(await scan('hessian',.87,.36,1.65,1.26)); // Segeltuch
}
// Jeder Rapport wird einzeln gefiltert, damit die Übergänge der
// Lagen beim Verkleinern sauber bleiben. Die Spritzer behalten 1 mm.
const stoffbild = {};
const gueten = ABRIEB ? [64,63,78] : NEU ? [76,74,74] : [84,80,78];
for (const [i,k] of ['farbe','normale','rau'].entries()) {
  const b = ABRIEB && k !== 'rau' ? 384 : LG;
  const bilder = [];
  for (const bild of stapel[k]) bilder.push(b === LG ? bild :
    await sharp(bild,{raw:{width:LG,height:LG,channels:3}}).resize(b,b).raw().toBuffer());
  stoffbild[k] = await fertig(Buffer.concat(bilder), b, b*bilder.length, 'Lagen ' + k, gueten[i]);
}

const webbild = async () => { const { hoehe, wolke } = gewebe(FADENBILD, FAEDEN), d = Buffer.alloc(FADENBILD ** 2 * 3); for (let i = 0; i < hoehe.length; i++) d.set([255 * hoehe[i], 255 * wolke[i], 128], 3 * i); return fertig(d, FADENBILD, FADENBILD, 'Gewebe', 62); };
const haarkarte = async () => { const { d, b, h } = FEINBILD ? feinbild({ grauanteil: +!REIN }) : await haarbild(); return basis.createTexture(FEINBILD ? FELDER > 8 ? 'Haarfoto mit Bart' /* D1402: nur beim Förster, darf nicht unter dem Namen des geteilten Bildes stehen */ : REIN ? 'Haarfoto rein' : 'Haarfoto' : 'Haarkarte') /* Das Spiel teilt `Haarkarte` nach Namen zwischen den Figuren (nahfigur.ts); das eigene Strähnenbild braucht einen eigenen. */.setMimeType('image/webp').setImage(new Uint8Array(await sharp(d, { raw: { width: b, height: h, channels: 4 } }).webp({ quality: FELDER > 8 ? 50 : FEINBILD ? 75 : 50, alphaQuality: FELDER > 8 ? 46 : FEINBILD ? 70 : 38, effort: 6 }).toBuffer())); };
const vorlage = (rau, metall = 0) => ({ getDoubleSided: () => true, getMetallicFactor: () => metall, getRoughnessFactor: () => rau, getNormalScale: () => 1, getBaseColorTexture: () => null, getNormalTexture: () => null, getMetallicRoughnessTexture: () => null });
// D1841 · Der Feinfall ist vollständig im Schnitt verfügbar. Die
// unvollständige GLB mit der Karte der letzten Runde entfällt.
if (ABRIEB) await gaengerabrieb(ABRIEB);
const soll = [
  ['Kopf', 'MI_Superhero_Kopfatlas', { n: kopfnetz, mat: vorlage(1) }, { bilder: kopfbild }],
  ['Haar_Long', 'MI_Hair_Straehnen', straehnen, { beidseitig: true, rau: .62, bilder: { farbe: await haarkarte(), normale: null, rau: null }, maske: .4 }],
  ...(EIGEN ? [] : [['Female_Ranger_Body', 'Brachland Segeltuch und Loden', gruppe('BL_Jacke', 'BL_Kapuze', 'BL_Kapuzenfutter', 'BL_Kapuzenfalz_und_Naht', 'BL_Halsbeleg', 'BL_Ellenbogenflicken', 'BL_Flickstiche'), { breite: 1536, wandel: oliv, web: await webbild() }]]),
  [MAGD ? 'Magd_Kleid_Feet' /* `sohlenkontakt.ts` sucht die Endung */ : 'Female_Ranger_Feet', 'Brachland Lagenstoff', { n: kleid, mat: vorlage(1, 1) }, { bilder: stoffbild, abrieb: ABRIEB && readFileSync(ABRIEB) }],
];
assert.equal(teile.size, 0, 'Nicht übernommen: ' + [...teile.keys()]);
if (KURZHALS) { // Kopf und Haar rücken als Ganzes, nur der Hals dazwischen wird gestaucht. Danach liegt die Haut wieder unter dem Kragensteg; die Hände weit aussen bleiben.
  for (const n of [kopfnetz, straehnen.n, huelle]) for (let i = 0; i < n.pos.length; i += 3) { if (Math.abs(n.pos[i]) > .14) continue; const vor = n.pos[i + 1]; n.pos[i + 1] -= KURZHALS * stufe(altstoff ? 1.485 : 1.445, altstoff ? 1.545 : 1.532, vor);
    if (n === kopfnetz && vor > 1.445 && vor < 1.575) unterSteg(n.pos.slice(i, i + 3)).forEach((v, k) => { n.pos[i + k] = v; }); }
  if (altstoff) hautDrunter(kopfnetz, altstoff); // Mit dem Kopf rutschte Haut am Ausschnitt durch das Hemd.
}
if (MANN) { // Zurück an den Männerkopf, mit dessen Skelett. Gelenkfolge und Namen sind gleich, Ruhelage und Bindung kommen aus der Datei.
  for (const n of new Set([...soll.map(e => e[2].n), huelle])) n.pos = rueckeP(n.pos, 1);
  const vorbild = (await io.read(BEWOHNER[NAME].skelett)).getRoot().listSkins()[0].listJoints(), G = haut.listJoints(); G.forEach((g, i) => { const v = vorbild[i]; assert.equal(v.getName(), g.getName(), 'Gelenkfolge'); g.setTranslation(v.getTranslation()).setRotation(v.getRotation()).setScale(v.getScale()); });
  haut.setInverseBindMatrices(basis.createAccessor('Bindung ' + NAME).setType('MAT4').setBuffer(puffer).setArray(Float32Array.from(G.flatMap(g => [...umkehr(g.getWorldMatrix())]))));
}
let axttiefe = AXTTIEFE; if (GAENGERMANN) {
  const G = haut.listJoints(), ort = l => new Map(l.map(g => [g.getName(), g.getWorldTranslation()])), von = ort(G), vorbild = (await io.read('public/figuren/held/m-waldlaeufer.glb')).getRoot().listSkins()[0].listJoints();
  G.forEach((g, i) => { const v = vorbild[i]; assert.equal(v.getName(), g.getName(), 'Gelenkfolge'); g.setTranslation(v.getTranslation()).setRotation(v.getRotation()).setScale(v.getScale()); });
  haut.setInverseBindMatrices(basis.createAccessor('Bindung ' + NAME).setType('MAT4').setBuffer(puffer).setArray(Float32Array.from(G.flatMap(g => [...umkehr(g.getWorldMatrix())]))));
  const w = koerperwechsel(von, ort(vorbild)), amHals = halsweg(w), oben = p => p[1] > 1.4 && Math.abs(p[0]) < .13;
  assert(w.kopf.every((v, k) => Math.abs(v - MANNKOPF[k]) < 1e-4), 'Kopfversatz ' + w.kopf); versetze(kleid, w.weg); versetze(kopfnetz, p => oben(p) ? amHals(p) : w.weg(p)); versetze(huelle, p => oben(p) && p[1] > 1.5 ? w.kopf : w.weg(p)); for (let i = 0; i < straehnen.n.pos.length; i++) straehnen.n.pos[i] += w.kopf[i % 3];
  axttiefe += w.weg([0, 1.22, AXTTIEFE])[2]; console.log('Männerkörper, Axtabstand', axttiefe.toFixed(3));
}
{ const rand = 1.437 + WEG_MANN[1] - KURZHALS * stufe(1.445, 1.532, 1.437), band = [rand - .022, rand + .022]; if (FIGUR.halskante) for (let r = 0; r < 2; r++) console.log('Halsnaht', glaetteNaht(kopfnetz, band, [{ breite: 3, werte: kopfnetz.nor }]), 'Ecken');
  const frei = selbstschatten(kopfnetz, p => Math.abs(p[0]) < .2); if (FIGUR.halskante) glaetteNaht(kopfnetz, band, [{ breite: 4, werte: frei }]);
  const h = haarschatten(kopfnetz.pos, straehnen.n.pos, frei); kopfnetz.frei = h.frei; console.log('Haarsaum an', h.zahl, 'Ecken der Haut'); } // D1239
if (FEINBILD) { const f = straehnen.n.strich = strichfeld(straehnen.n); let leer = 0; for (let i = 0; i < f.length; i += 4) leer += !(Math.hypot(f[i], f[i + 1], f[i + 2]) > .9); console.log('Strähnenrichtung fehlt an', leer, 'von', f.length / 4, 'Ecken'); assert(leer < .02 * f.length / 4, 'Strähnenrichtung fehlt'); }
let summe = 0;
for (const [name, mat, g, wie] of soll) summe += await lege(name, mat, g, wie);
const schatten = await lege('Schattenhuelle', 'Schattenhuelle', { n: huelle, mat: vorlage(1) }, {});

// ---- Aufräumen, Ecken für den Grafikspeicher ordnen, Normalen und Gewichte packen
await basis.transform(prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ pattern: /^(NORMAL|TEXCOORD_[01]|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }));
// Die übrigen Frisuren der Grundlage bleiben wählbar, ihre Normalbilder genügen halb so gross: Der Platz geht an das Strähnenbild (D776).
for (const t of wurzel.listTextures()) if (/^T_Hair_\d_Normal$/.test(t.getName())) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).resize(512, 512).webp({ quality: 80 }).toBuffer())).setMimeType('image/webp');
basis.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
if (NEU) for (const s of wurzel.listScenes()) s.setExtras({ ...s.getExtras(), axtTiefe: axttiefe });
if (NAME === 'foerster') for (const n of basis.getRoot().listNodes()) if (n.getMesh()) n.setExtras({ ...n.getExtras(), bau: 'foersterSchnitt' }); // D1573: eigener Körperbau, `BAUTEN` in koerpermass.ts
// D1570: Nur der neue Försterschnitt erhält mehr Geometrie für Leinen und Hose.
// Das Qualitätstor des ausgelieferten Modells bleibt bis zur Abnahme bestehen.
if (NAME === 'foerster') assert(summe <= 90_000, 'Förster über 90.000 sichtbaren Dreiecken');
if (ABRIEB) {
  // D1841. Meshopt darf die Ecken zyklisch umordnen. Die Hautfarben
  // gehören zum vorhandenen Netz samt Mimik und Gelenken.
  const bestand = 'public/figuren/held/gangkleid/w-waldlaeufer-fein.glb';
  if (existsSync(bestand)) {
    const alt = (await io.read(bestand)).getRoot();
    assert.deepEqual(bindung(alt.listSkins()[0]), bindung(haut), 'Bindung des Kopfes');
    const kopiere = (a,b) => b.setArray(a.getArray().slice()).setNormalized(a.getNormalized());
    function attribute(von, nach) {
      for (const art of von.listSemantics()) kopiere(von.getAttribute(art), nach.getAttribute(art));
    }
    for (const name of ['Kopf', 'Haar_Long']) {
      const teil = baum => baum.listMeshes().find(m => m.getName() === name).listPrimitives()[0];
      const vor = teil(alt), neu = teil(wurzel);
      summe += (vor.getIndices().getCount()-neu.getIndices().getCount()) / 3;
      kopiere(vor.getIndices(), neu.getIndices());
      attribute(vor, neu);
      assert.equal(vor.listTargets().length, neu.listTargets().length);
      vor.listTargets().forEach((t,i) => attribute(t, neu.listTargets()[i]));
      for (const hole of ['getBaseColorTexture','getNormalTexture','getMetallicRoughnessTexture']) {
        const bild = vor.getMaterial()[hole]();
        if (bild) neu.getMaterial()[hole]().setImage(bild.getImage().slice());
      }
    }
  }
  const knoten = wurzel.listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  knoten.setExtras({...knoten.getExtras(), stoffgang:stoffbindung(knoten.getMesh())});
}
if (ABRIEB) assert(summe <= 120000 && schatten <= 4000 && straehnen.n.pos.length === 25669*3);
await io.write(AUSGABE, basis);
if (ABRIEB) { await grundhaut(AUSGABE,AUSGABE); await schossAnlegen(AUSGABE,AUSGABE); await sprintAnlegen(AUSGABE,AUSGABE); await lagenAnlegen(AUSGABE,AUSGABE); await saumkante(AUSGABE,AUSGABE); }
if (ABRIEB) assert((await stat(AUSGABE)).size <= 8_000_000);
if (NAME === 'foerster') assert((await stat(AUSGABE)).size <= 3200 * 1024, 'Förster über 3.200 KB');
console.table(protokoll.map(([teil, material, vorher, nachher]) => ({ teil, material, vorher, nachher })));
console.log(`${AUSGABE}: ${summe} sichtbare Dreiecke in ${soll.length} Netzen, Schattenhülle ${schatten}, ${((await stat(AUSGABE)).size / 1024).toFixed(0)} KB`);


/** Die entfernteste noch unversorgte Ecke kommt als nächstes dazu.
 * Dreiecke ergeben sich aus dem Stoff selbst. Damit bleibt insbesondere
 * der Schlitz im Hemd offen. Die obere Reihe wird vom Skelett geführt. */
function steuernetze(n) {
  const steuer = new Uint8Array(n.stueck.length).fill(255), netze = [];
  for (const [name,zahl] of [['Feldjacke',220],['Schultertuch',160],['Kapuzensack',144],['Hemdschoss',180]]) {
    const id = n.stuecke.indexOf(name), P = [], ecken = [];
    for (let i=0;i<steuer.length;i++) if (n.stueck[i]===id) {
      const p = n.pos.slice(3*i,3*i+3);
      if (name==='Feldjacke' && p[1]>1.165) continue;
      ecken.push(i); P.push(p.map(x=>Math.round(x*1000)));
    }
    const punkte = [], fest = [], d = new Float64Array(P.length).fill(Infinity);
    let weit = 0;
    for (let j=0; j<zahl; j++) {
      const p = P[weit];
      punkte.push(p);
      const u = ecken[weit]*2, v = n.uv[u+1]*.15;
      if (name==='Kapuzensack' ? v<.038 : p[1]>({Feldjacke:1130,Schultertuch:1450,Hemdschoss:995})[name]) fest.push(j);
      let abstand=-1;
      for (let i=0; i<P.length; i++) {
        const q = P[i], r = (q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2;
        if (r<d[i]) { d[i]=r; steuer[ecken[i]]=j; }
        if (d[i]>abstand) { abstand=d[i]; weit=i; }
      }
    }
    const dreiecke = [], da = new Set();
    for(let i=0; i<n.idx.length; i+=3) if(n.stueck[n.idx[i]]===id) {
      const q = n.idx.slice(i,i+3).map(e=>steuer[e]);
      if(q.includes(255) || new Set(q).size<3) continue;
      const k = [...q].sort((a,b)=>a-b).join();
      if(!da.has(k)) { da.add(k); dreiecke.push(q); }
    }
    // Im engen Umschlag können alle Nachbarn einer Ecke demselben
    // Steuerpunkt gehören. Solche Einzelpunkte an den nächsten Punkt
    // der zusammenhängenden Fläche binden, keine freien Massen erzeugen.
    const benutzt = new Set(dreiecke.flat());
    const bleibt = punkte.map((_,i)=>i).filter(i=>benutzt.has(i));
    const ziel = punkte.map((p,i)=>{
      if (benutzt.has(i)) return bleibt.indexOf(i);
      const d = j => Math.hypot(...punkte[j].map((x,k)=>x-p[k]));
      return bleibt.indexOf(bleibt.reduce((a,b)=>d(a)<d(b)?a:b));
    });
    for (const i of ecken) steuer[i] = ziel[steuer[i]];
    netze.push({id,punkte:bleibt.map(i=>punkte[i]),dreiecke:dreiecke.map(q=>q.map(i=>ziel[i])),
      fest:fest.filter(i=>benutzt.has(i)).map(i=>ziel[i])});
  }
  return {steuer,netze};
}

/** D1845. Übergabe an den Leser D1840 nach der Meshopt-Umsortierung.
 * Die Tasche ist nicht mehr am Vorzeichen der Tiefe erkennbar. Zur
 * Zuordnung dienen dieselben Stücknummern wie in den Steuernetzen.
 * Das grobe Raster des Lösers hat vier Reihen, oben fest, unten frei. */
function stoffbindung(netz) {
  const { stuecke } = netz.getExtras(), g = netz.listPrimitives()[0];
  const stueck = g.getAttribute('_STUECK'), position = g.getAttribute('POSITION');
  const P = Array.from({length:position.getCount()}, (_,i)=>position.getElement(i,[]));
  const teil = P.map(([x,y],i)=>{
    const name=stuecke[stueck.getScalar(i)];
    if (name.startsWith('BL_') || name.startsWith('Deckenrolle')) return -2;
    if (name==='Riemen' || name==='Schnallen') return -3;
    if (name==='Hemdschoss') return 1;
    if (name==='Schultertuch') return 3;
    if (/^Kapuzen/.test(name)) return 2;
    if (y<1.06 && /^(Feldjacke|Tasche|Klappe|Belege|Knopfloecher|Naehte|Knoepfe|Stiche)/.test(name)) return 0;
    return -1;
  });
  const orte = art => teil.flatMap((t,i)=>t===art?[i]:[]);
  const beutel=orte(-2).filter(i=>stuecke[stueck.getScalar(i)].startsWith('BL_Taschenklappe'));
  const grenzen=[0,1,2].map(c=>beutel.map(i=>P[i][c]));
  const mitte=grenzen.map(v=>(Math.max(...v)+Math.min(...v))/2);
  const amNaechsten = (feld,ziel) => {
    let ort=-1, d=Infinity;
    for(const i of feld){
      const [x,y,z]=P[i], r=(x-ziel[0])**2+4*(y-ziel[1])**2+(z-ziel[2])**2;
      if(r<d){ d=r; ort=i; }
    }
    assert(ort>=0);
    return ort;
  };
  const tasche=amNaechsten(beutel,mitte);
  const schulter=orte(-3).reduce((a,b)=>P[a][1]>P[b][1]?a:b);
  // Halbe Dicke quer zur längsten Achse des umgelegten Beutels.
  const radius=Math.min(...[0,2].map(c=>(Math.max(...grenzen[c])-Math.min(...grenzen[c]))/2));
  const bahnen=['feldjacke','leinenhemd','kapuze','schultertuch'].map((art,n)=>{
    const kapuze=n===2, zahl=kapuze?6:12;
    const spuren=Array.from({length:zahl},()=>[]);
    for(const i of orte(n)){
      const [x,,z]=P[i];
      if(stuecke[stueck.getScalar(i)]!==['Feldjacke','Hemdschoss','Kapuzensack','Schultertuch'][n] || (kapuze && z<.1)) continue;
      const t=kapuze ? .5+x/.34 : (Math.atan2(x,.02-z)/(2*Math.PI)+1)%1;
      spuren[Math.min(zahl-1,Math.floor(klemme(t)*zahl))].push(i);
    }
    const belegt=spuren.filter(f=>f.length), spalten=belegt.length, ecken=[];
    for(const [j,feld] of belegt.entries()){
      const y=feld.map(i=>P[i][1]), oben=Math.max(...y), unten=Math.min(...y);
      assert(oben-unten>.015);
      for(let r=0;r<4;r++){
        const h=oben+(unten-oben)*r/3, nah=feld.filter(i=>Math.abs(P[i][1]-h)<(oben-unten)/5);
        const mittel=c=>nah.reduce((s,i)=>s+P[i][c],0)/nah.length;
        const frei=feld.filter(i=>!r || P[i][1]<P[ecken[(r-1)*spalten+j]][1]-.001);
        ecken[r*spalten+j]=amNaechsten(frei,[mittel(0),h,mittel(2)]);
      }
    }
    return {art,spalten,ecken};
  });
  return {teil,schulter,tasche,radius,bahnen};
}
