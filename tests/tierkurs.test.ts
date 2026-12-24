/** D1057: Frei laufende Tiere drehen im Bogen oder auf der Stelle, nie in einem Bild; Tempo je Grösse und Laune aus `content/tiergang.json`. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { Vector3 } from 'three';
import { lade } from './tierlader.js';
import { bogenFrei, fluchtanteil, kursNach, rest, TIERGANG, type Laune, type Umfeld } from '../src/world/tierkurs.js';

const DT = 1 / 60, eben: Umfeld = { hoeheAn: () => 0, tiefeAn: () => 0, schiebeRaus: (x, z) => [x, z] };
/** Sekunden bis 10° vor dem Ziel und grösster Schritt je Bild. */
const wende = (art: string, laune: Laune, von: number, nach: number) => {
  let k = von, gang = laune === 'ruhig' ? 0 : 1, t = 0, sprung = 0;
  while (Math.abs(rest(k, nach)) > .17 && t < 20) { gang += (1 - gang) * DT * 3; const n = kursNach(art, laune, k, nach, DT, gang, laune === 'flucht' ? 6 * fluchtanteil(k, nach) : 0); assert.ok(Math.abs(rest(n, nach)) <= Math.abs(rest(k, nach)) + 1e-9, 'dreht vom Ziel weg'); sprung = Math.max(sprung, Math.abs(n - k)); k = n; t += DT; }
  return { t, sprung };
};
const arten = readdirSync('content/creatures').filter(d => d.endsWith('.json')).map(d => d.slice(0, -5)).sort();
assert.deepEqual(Object.keys(TIERGANG.arten).sort(), arten, 'jede Kreatur hat eine Grösse');
for (const art of arten) for (const [von, nach] of [[0, Math.PI], [2.9, -2.9], [-3.1, 1], [.2, .2]]) {
  assert.ok(wende(art, 'ruhig', von, nach).sprung < .025, `${art}: höchstens 1,4° je Bild`);
  assert.ok(wende(art, 'flucht', von, nach).sprung < .09, art);
}
const ruhig = wende('spuerfuchs', 'ruhig', 0, Math.PI).t, flucht = wende('spuerfuchs', 'flucht', 0, Math.PI).t, keiler = wende('wurzelkeiler', 'flucht', 0, Math.PI).t;
assert.ok(ruhig > 2.5 && ruhig < 4.5, `Kehrtwende beim Äsen ${ruhig.toFixed(1)} s`);
assert.ok(flucht < 1, `Fuchs auf der Flucht ${flucht.toFixed(2)} s`);
assert.ok(keiler > flucht * 1.3 && keiler < 2.5, `Keiler ${keiler.toFixed(2)} s`);
assert.equal(fluchtanteil(0, Math.PI), 0, 'rennt nicht los, solange es zum Spieler schaut');

// Der Bogen: links herum liegt ein Hindernis, Wasser oder ein Hang. Der gerade Weg ist frei.
const f = (u: Partial<Umfeld>, art = 'spuerfuchs', ziel = Math.PI - .1) => bogenFrei(art, 0, 0, 0, ziel, .5, { ...eben, ...u });
assert.ok(f({}));
assert.ok(!f({ tiefeAn: (x: number) => x < -.2 ? .3 : 0 }), 'nicht durch Wasser');
assert.ok(f({ tiefeAn: (x: number) => x < -.2 ? .3 : 0 }, 'myzelmolch'), 'der Molch darf');
assert.ok(!f({ schiebeRaus: (x: number, z: number) => [Math.max(x, -.2), z]}), 'nicht durch eine Wand');
assert.ok(!f({ hoeheAn: (x: number) => x < -.2 ? -1 : 0 }), 'nicht über eine Kante');
assert.ok(!f({ hoeheAn: (x: number) => x * .9 }), 'nicht am Steilhang');
assert.ok(f({ hoeheAn: (x: number) => x * .3 }), 'am flachen Hang schon');
assert.ok(f({ tiefeAn: (x: number) => x > .2 ? .3 : 0 }), 'Wasser auf der anderen Seite stört nicht');

// Füsse: Eine Pfote, die trägt, rutscht nicht. Bogen beim Losgehen und Drehung auf der Stelle, je eine halbe Umdrehung.
const { baueGelenktier } = await import('../src/world/gelenktier.js'), { WOLF_IM_SPIEL } = await import('../src/world/wolf-bewegung.js'), { baueSpuerfuchsBewegung, FUCHSMASS } = await import('../src/world/spuerfuchs-bewegung.js');
type L = { x: number; y: number; z: number; kurs: number; tempo: number; gang: number; amOrt: boolean };
/** Weg (cm), den jede tragende Pfote über den Boden rutscht. Sie trägt, solange sie weniger als ein Siebtel des Hubs (mindestens 4 mm) über dem Boden ist. */
const rutschen = (art: string, zeichne: (l: L) => void, pfoten: () => Vector3[], tempo: number, ziel: number) => {
  const l: L = { x: 0, y: 0, z: 0, kurs: 0, tempo: 0, gang: 0, amOrt: false }; for (let i = 0; i < 90; i++) zeichne(l);
  l.tempo = tempo ? 1 : 0; l.amOrt = !tempo; const boden = pfoten().map(p => p.y), weg = [0, 0, 0, 0], spur: Vector3[][] = []; let t = 0, hub = 0;
  for (; t < 3.2; t += DT) {
    l.gang += (1 - l.gang) * DT * 3; l.kurs = kursNach(art, 'ruhig', l.kurs, ziel, DT, l.gang); if (tempo) { l.x -= Math.sin(l.kurs) * tempo * DT; l.z -= Math.cos(l.kurs) * tempo * DT; } zeichne(l);
    spur.push(pfoten()); spur.at(-1)!.forEach((p, i) => { hub = Math.max(hub, p.y - boden[i]); });
  }
  for (let n = 1; n < spur.length; n++) spur[n].forEach((p, i) => { const v = spur[n - 1][i]; if (Math.max(p.y, v.y) - boden[i] < Math.max(hub, .03) / 7) weg[i] += Math.hypot(p.x - v.x, p.z - v.z); });
  return { cm: weg.map(w => +(w * 100).toFixed(1)), summe: weg.reduce((a, b) => a + b) * 100, hubCm: +(hub * 100).toFixed(1) };
};
const { WOLF_K7_FEIN } = await import('../src/world/wolf-bewegung.js');
const gerade = { fuchs: 0 };
for (const [name, tempo, ziel] of [['geradeaus', .5, 0], ['Bogen', .5, Math.PI - .05], ['auf der Stelle', 0, Math.PI - .05]] as const) {
  const wolf = async (art: typeof WOLF_IM_SPIEL, datei: string) => { const w = baueGelenktier(art, await lade(datei), () => 0), P = ['FFL', 'FFR', 'FFBL', 'FFBR'].map(n => w.objekt.getObjectByName(n)!); return rutschen('k7-wolf', l => { w.zeichne(l, DT); w.objekt.updateMatrixWorld(true); }, () => P.map(o => o.getWorldPosition(new Vector3())), tempo, ziel); };
  const { laeufe: _, ...ohne } = WOLF_IM_SPIEL, alt = await wolf(ohne, 'k7-wolf-gelenk'), neu = await wolf(WOLF_IM_SPIEL, 'k7-wolf-gelenk'), fein = await wolf(WOLF_K7_FEIN, 'k7-wolf-fein');
  const f = baueSpuerfuchsBewegung(await lade('spuerfuchs-endwirt') as never, FUCHSMASS, () => 0), F = ['Vorderzehen.L', 'Vorderzehen.R', 'Hinterzehen.L', 'Hinterzehen.R'].map(n => f.objekt.getObjectByName(n.replace('.', ''))!);
  const fuchs = rutschen('spuerfuchs', l => { f.zeichne(l, DT); f.objekt.updateMatrixWorld(true); }, () => F.map(o => o.getWorldPosition(new Vector3())), tempo, ziel);
  if (name === 'geradeaus') gerade.fuchs = fuchs.summe;
  else { assert.ok(neu.summe < alt.summe * .25 && fein.summe < alt.summe * .25, `${name}: Der Wolf rutscht ${neu.summe.toFixed(0)} und ${fein.summe.toFixed(0)} cm, ohne Pfotenhalt ${alt.summe.toFixed(0)}`); assert.ok(fuchs.hubCm > 2, 'Der Fuchs hebt die Pfoten'); }
  for (const [wer, w] of Object.entries({ 'Wolf ohne Halt': alt, Wolf: neu, 'Wolf fein': fein, Fuchs: fuchs })) console.log(`${name}, ${wer}: ${w.cm.join(' ')} cm, Hub ${w.hubCm} cm`);
  if (name !== 'geradeaus') assert.ok(fuchs.summe < gerade.fuchs * 2, `${name}: Der Fuchs rutscht ${fuchs.summe.toFixed(0)} cm, geradeaus ${gerade.fuchs.toFixed(0)}`);
}
console.log('tierkurs: bestanden');
