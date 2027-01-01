/** D1803: Der Gleiter liegt beim Grathorn am Quelltopf, der Flussvater gibt die Freigabe Wasser. Mit und ohne Regel. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Kampfbericht } from '../src/kampf/kampfende.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { regentenfortschritt } from '../src/spiel/heilung.js';
import { nimmVomLiegenden } from '../src/spiel/liegende.js';
import { LOHN, LOHN_AN, freigaben, gleiterNachLohn } from '../src/spiel/regentenlohn.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { verhaerteterZu } from '../src/spiel/verhaertete.js';
import { GLEIT_AB, GLEIT_SINKEN, gleitSchritt, gleiterFrei, neuerFall } from '../src/spieler/gleiten.js';

const QUELLTOPF = 'verhaertet:quelltopf', FLUSSVATER = { id: 'flussvater', reinkulturen: ['a', 'b', 'c'] };
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...structuredClone(LEERER_STAND), region: 'oental', ...neu });
function lade(s: Spielstand): Spielstand {
  const r = importiere(exportiere(s).text, ergaenzeStand);
  assert(r.ok, r.ok ? '' : r.grund);
  return r.stand;
}
const bericht = (ausgang: Kampfbericht['gegner'][number]['ausgang'], kreatur = 'grathorn'): Kampfbericht => ({ sieg: ausgang !== 'steht', markenLadung: null,
  gegner: [{ id: 'g1', art: kreatur, kreatur, mensch: false, platz: 1, ausgang, aufgegeben: false, x: 0, z: 0 }] });
const treffe = (s: Spielstand, ausgang: Parameters<typeof bericht>[0], lohn: boolean, id = QUELLTOPF) =>
  folgenDerBegegnung(s, bericht(ausgang), { begegnung: id, vorkommen: id, region: 'oental', zeit: 1 }, undefined, lohn);
const sieg = (s: Spielstand, lohn: boolean): Spielstand => ({ ...s, ...regentenfortschritt(FLUSSVATER, s, 'sieg', false, lohn) });
const frei = (s: Spielstand) => gleiterNachLohn(s.regenten, s);
/** Ein Erlöster behält den Gleiter, bis man ihn nimmt (`liegende.test.ts`). */
const nimm = (s: Spielstand): Spielstand => ({ ...s, ...nimmVomLiegenden(s, { region: 'oental', x: 0, z: 0 }, [])?.stand });

test('Vorgabe aus: Sieg und Grathorn schreiben, was sie immer schrieben', () => {
  assert.equal(LOHN_AN, false);
  assert.deepEqual(regentenfortschritt(FLUSSVATER, stand(), 'sieg'), { regenten: ['flussvater'], besiegt: ['regent:flussvater'], erloest: ['regent:flussvater'] });
  const f = folgenDerBegegnung(stand(), bericht('getoetet'), { begegnung: QUELLTOPF, vorkommen: QUELLTOPF, region: 'oental', zeit: 1 });
  assert.deepEqual([f.stand.beutel, 'hinweis' in f], [stand().beutel, false]);
  assert.match(readFileSync('src/main.tsx', 'utf8'), /LOHN_AN \? gleiterNachLohn\(taten\.regenten, stand \?\? \{\}\) : gleiterOffen\(taten\.regenten\)/);
  assert.match(readFileSync('src/main.tsx', 'utf8'), /LOHN_AN \? verhaerteteIn\(AKTIVE_REGION\)\.filter\(v => v\.id === LOHN\.gleiter\.von\) : \[\]/);
});

test('Mit der Regel gibt der Regent keinen Gleiter, das Grathorn schon, in jeder Reihenfolge', () => {
  const nachSieg = lade(sieg(stand(), true));
  assert.deepEqual([nachSieg.ohneGleiter, frei(nachSieg), gleiterFrei(nachSieg.regenten)], [['flussvater'], false, true]);
  for (const ausgang of ['getoetet', 'gereinigt', 'erloest'] as const) for (const vorher of [stand(), nachSieg]) {
    const f = treffe(vorher, ausgang, true), liegt = lade(f.stand), s = nimm(liegt);
    assert.equal(frei(liegt), ausgang !== 'erloest', ausgang);
    assert.deepEqual([s.beutel.gleiter, frei(s)], [1, true], ausgang);
    assert(f.hinweis!.endsWith(LOHN.gleiter.hinweis), ausgang);
    assert.equal(frei(sieg(s, true)), true);
  }
  assert.equal(frei(treffe(stand(), 'steht', true).stand), false);
  assert.equal(frei(treffe(stand(), 'getoetet', true, 'grathorn:1:2').stand), false, 'ein gewöhnliches Grathorn trägt nichts');
});

test('Was der Fund verspricht, stimmt: Der Gleiter trägt sofort, öffnet sich von selbst, und Springen klappt ihn zusammen', () => {
  assert.equal(LOHN.gleiter.hinweis, 'Im Geweih hängt ein Gleiter. Spring damit von einer hohen Kante, dann öffnet er sich von selbst und trägt dich.');
  const nachSieg = sieg(stand(), true), fund = nimm(treffe(nachSieg, 'erloest', true).stand);
  const falle = (s: Spielstand, tief: number, falten = false) =>
    gleitSchritt(neuerFall(100), { y: 100 - tief, steigen: -12, amBoden: false, gesperrt: false, frei: frei(s), falten });
  assert.deepEqual([falle(fund, GLEIT_AB).gleitet, falle(fund, GLEIT_AB).steigen], [true, -GLEIT_SINKEN]);
  assert.equal(falle(fund, GLEIT_AB - .5).gleitet, false, 'nicht bei einem kleinen Sprung');
  assert.equal(falle(fund, 20, true).gleitet, false, 'Springen klappt ihn zusammen');
  for (const s of [stand(), nachSieg]) assert.equal(falle(s, 20).gleitet, false, 'vor dem Fund trägt nichts, auch nicht nach dem Regenten');
  // Der Fund kommt mit dem Beutel aus den Folgen des Kampfs in den Spielstand.
  assert.match(readFileSync('src/main.tsx', 'utf8'), /const beutel = \{ \.\.\.folgen\.stand\.beutel \};/);
});

for (const [adresse, soll] of [['?', 'Öffnet sich nach dem ersten Regentenabschluss bei einem tiefen Fall.'],
  ['?regentenlohn=1', 'Öffnet sich von selbst, wenn du tief fällst. Springen klappt ihn wieder zusammen.']] as const) {
  test(`Der Beutel sagt mit der Adresse ${adresse}, wann der Gleiter aufgeht`, () => {
    const aus = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
      Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + process.argv[1]) });
      const { readFileSync } = await import('node:fs');
      const { gegenstandsinfo } = await import('./src/ui/MenueBeutel.tsx');
      console.log(gegenstandsinfo(JSON.parse(readFileSync('content/gegenstaende/gleiter.json', 'utf8'))).kontext);`, adresse], { encoding: 'utf8' });
    assert.equal(aus.trim(), soll);
  });
}

/** Ein Sieg am Wehr wie im Spiel: Adresse, `wehrsieg`, `{ ...alt, ...neu }` wie `standMit` in `main.tsx`, Speicherrunde. */
const SPIELWEG = `
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + process.argv[1]) });
  const { wehrsieg } = await import('./src/spiel/wehrsieg.ts');
  const { LOHN_AN, gleiterNachLohn } = await import('./src/spiel/regentenlohn.ts');
  const { gleiterFrei } = await import('./src/spieler/gleiten.ts');
  const { exportiere, importiere } = await import('./src/spiel/speicherformat.ts');
  const { LEERER_STAND, ergaenzeStand } = await import('./src/spiel/spielstand.ts');
  const alt = { ...LEERER_STAND, region: 'oental' };
  const neu = wehrsieg({ id: 'flussvater', reinkulturen: ['a', 'b', 'c'] }, alt, { art: 'regulaer', sieg: true,
    bericht: { sieg: true, markenLadung: null, gegner: [{ id: 'flussvater', ausgang: 'getoetet' }] } });
  const r = importiere(exportiere({ ...alt, ...neu }).text, ergaenzeStand);
  const frei = s => LOHN_AN ? gleiterNachLohn(s.regenten, s) : gleiterFrei(s.regenten);
  console.log(JSON.stringify([frei({ ...alt, ...neu }), frei(r.stand), r.stand.regenten, r.stand.ohneGleiter ?? null]));`;
for (const [adresse, soll] of [['?', [true, true, ['flussvater'], null]], ['?regentenlohn=1', [false, false, ['flussvater'], ['flussvater']]]] as const) {
  test(`Sieg am Wehr mit der Adresse ${adresse}`, () => {
    const aus = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', SPIELWEG, adresse], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(aus), soll);
  });
}

test('Das Hauptprogramm speichert jeden Sieg als Ganzes', () => {
  const haupt = readFileSync('src/main.tsx', 'utf8');
  // Einzeln übernommene Felder verlören `ohneGleiter`, dann gäbe der Regent den Gleiter doch.
  const danach = haupt.split('regentenfortschritt(').slice(1);
  assert.equal(danach.length, 3);
  for (const teil of danach) assert.match(teil.slice(0, 700), /\bsichere\(neu(, team)?\);/);
  assert.match(haupt, /\.\.\.alt,\s*\.\.\.aenderung,/);
});

test('Alte Stände behalten den Gleiter und können ihn nicht verpassen', () => {
  const alt = lade(sieg(stand(), false));
  assert(!('ohneGleiter' in alt));
  assert.equal(frei(alt), true, 'Regent nach der alten Regel besiegt');
  assert.equal(frei({ ...alt, regenten: [...alt.regenten, 'brutmutter'], ohneGleiter: ['brutmutter'] }), true, 'ein späterer Sieg nimmt ihn nicht weg');
  // Grathorn schon mit `?verhaertete=1` besiegt: Es steht nicht mehr da, der Gleiter gilt trotzdem.
  for (const feld of ['besiegt', 'gereinigt', 'erloest'] as const) assert.equal(frei(stand({ [feld]: [QUELLTOPF] })), true, feld);
});

test('Freigabe Wasser folgt aus dem Sieg und steht nicht im Spielstand', () => {
  const s = sieg(stand(), true);
  assert.deepEqual([freigaben([]), freigaben(['brutmutter']), freigaben(s.regenten)], [[], [], ['wasser']]);
  assert(!JSON.stringify(s).includes('wasser"'));
  assert.equal(verhaerteterZu(LOHN.gleiter.von)?.platz, 'quelltopf');
});
