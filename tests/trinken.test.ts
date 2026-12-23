/** Trinken im Kampf: Dauer, Unterbrechung und was der Schluck kostet (D903). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TrinkenDaten } from '../src/data/schema.js';
import {
  blickAuf, KEILER, loeseTreffer, neueFlasche, neuerKaempfer, puffere, ruesteAus, SCHRITT, schrittKaempfer, setzeBlockAn, setzeSchlagAn, setzeTrinkenAn, simuliere, SPIELERIN, TRINKEN, UEBUNGSGEGNER,
  type Kampfwelt,
} from '../src/kampf/echtzeit.js';
import { giltIn } from '../src/spieler/eingabe.js';
import { messeTrinken } from '../tools/trinksim.js';

/** Ein Keiler in `abstand` m, der nur tut, was der Test ihm sagt. */
function welt(leben: number, schlucke = 3, abstand = 6): Kampfwelt {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0), g = neuerKaempfer('g', KEILER, 0, -abstand, Math.PI);
  ruesteAus(s, 'klinge');
  s.leben = leben * SPIELERIN.lebenMax;
  return { spielerin: s, gegner: [g], ziel: null, friedlich: true, flasche: neueFlasche(schlucke, 0.35) };
}
const laufe = (w: Kampfwelt, dauer: number) => { for (let t = 0; t < dauer - 1e-9; t += SCHRITT) simuliere(w, SCHRITT); };
const anteil = (w: Kampfwelt) => Math.round(w.spielerin.leben / SPIELERIN.lebenMax * 100) / 100;

test('Der Schluck heilt erst, wenn er unten ist, danach setzt sie ab', () => {
  const w = welt(0.4);
  assert.equal(setzeTrinkenAn(w), 'begonnen');
  laufe(w, TRINKEN.bisSchluck - 0.05);
  assert.deepEqual([anteil(w), w.flasche!.schlucke, w.flasche!.ereignisse.length], [0.4, 3, 0]);
  laufe(w, 0.1);
  assert.deepEqual([anteil(w), w.flasche!.schlucke, w.flasche!.ereignisse], [0.75, 2, ['getrunken']]);
  assert.equal(w.spielerin.phase, 'trinken');
  laufe(w, TRINKEN.absetzen);
  assert.equal(w.spielerin.phase, 'bereit');
  assert.equal(w.flasche!.unten, null);
  assert.equal(w.flasche!.ereignisse.length, 1, 'ein Schluck, eine Buchung');
});

test('Ansetzen legt fest, absetzen lässt sich wegrollen', () => {
  const w = welt(0.4);
  setzeTrinkenAn(w);
  laufe(w, 0.2);
  puffere(w.spielerin, 'rolle', 1, 0);
  laufe(w, 0.1);
  assert.equal(w.spielerin.phase, 'trinken');
  laufe(w, TRINKEN.bisSchluck);
  puffere(w.spielerin, 'rolle', 1, 0);
  laufe(w, 0.05);
  assert.equal(w.spielerin.phase, 'rolle');
  assert.deepEqual([anteil(w), w.flasche!.unten], [0.75, null]);
});

test('Ein Treffer vor dem Schluck heilt nichts und kostet ihn, einmal', () => {
  const w = welt(0.9, 3, 2);
  setzeTrinkenAn(w);
  assert.ok(setzeSchlagAn(w.gegner[0]));
  laufe(w, 2.5);
  const erwartet = 0.9 - KEILER.schlag.schaden / SPIELERIN.lebenMax;
  assert.ok(Math.abs(w.spielerin.leben / SPIELERIN.lebenMax - erwartet) < 1e-9, `${anteil(w)}`);
  assert.deepEqual([w.flasche!.schlucke, w.flasche!.ereignisse], [2, ['verschuettet']]);
});

test('Wann es nicht geht, sagt die Antwort', () => {
  assert.equal(setzeTrinkenAn(welt(1)), 'heil');
  assert.equal(setzeTrinkenAn(welt(0.4, 0)), 'leer');
  const w = welt(0.4);
  setzeSchlagAn(w.spielerin);
  assert.equal(setzeTrinkenAn(w), 'beschaeftigt');
  const t = welt(0.4);
  setzeTrinkenAn(t);
  assert.equal(setzeTrinkenAn(t), 'trinkt-schon');
  delete w.flasche;
  assert.equal(setzeTrinkenAn(w), 'keine-flasche');
});

test('Die Taste gilt in der Welt und im Kampf, die Werte passen zum Schema', () => {
  for (const z of ['welt', 'kampf_frei', 'kampf_ziel'] as const) assert.ok(giltIn('trinken', z), z);
  assert.ok(TrinkenDaten.safeParse(JSON.parse(readFileSync('content/trinken.json', 'utf8'))).success);
});

test('Wer eine Lücke abwartet, trinkt ungestört; wer blind trinkt, verschüttet; beides hilft', () => {
  const flasche = { schlucke: 3, staerke: 0.35, ab: 0.65 };
  const ohne = messeTrinken('wolf', 1, 60, 0.4);
  const luecke = messeTrinken('wolf', 1, 60, 0.4, { ...flasche, wann: 'luecke' });
  const sofort = messeTrinken('wolf', 1, 60, 0.4, { ...flasche, wann: 'sofort' });
  assert.ok(luecke.siege > ohne.siege + 0.1, `${ohne.siege} → ${luecke.siege}`);
  assert.ok(luecke.getrunken > 1 && luecke.gestoert < 0.1, `${luecke.getrunken}/${luecke.gestoert}`);
  assert.ok(sofort.gestoert > 0.5, `${sofort.gestoert}`);
});

test('D907: Nur Schlucke aus der Flasche heilen mit Schafgarbe nach, über die volle Dauer', () => {
  const lauf = (schlucke: number) => {
    const w = welt(0.2);
    w.flasche = { ...w.flasche!, nachheilung: { anteil: 0.1, dauerS: 10, schlucke, offen: 0 } };
    assert.equal(setzeTrinkenAn(w), 'begonnen');
    laufe(w, 14);
    return w.spielerin.leben / SPIELERIN.lebenMax - 0.2;
  };
  assert.ok(Math.abs(lauf(1) - 0.45) < 1e-6, String(lauf(1)));
  assert.ok(Math.abs(lauf(0) - 0.35) < 1e-6);
});

test('D908: Bricht der Block, bleibt der Höchstwert der Ausdauer aus Dauersuden stehen', () => {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0), g = neuerKaempfer('g', UEBUNGSGEGNER, 0, -1.6, blickAuf(0, -1.6, 0, 0));
  s.ausdauer = { wert: 5, max: 110, seitZehrung: 0, erschoepft: false };
  setzeSchlagAn(g); setzeBlockAn(s);
  for (let t = 0; t < 2 && !loeseTreffer(g, [s]).length; t += SCHRITT) { schrittKaempfer(s, SCHRITT); schrittKaempfer(g, SCHRITT); }
  assert.deepEqual([s.ausdauer.erschoepft, s.ausdauer.max], [true, 110]);
});
