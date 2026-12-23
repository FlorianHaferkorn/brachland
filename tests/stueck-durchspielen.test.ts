/** D894: „Der Eimer“ in zufälligen Reihenfolgen, mit Neuladen an jeder Stelle, ab leeren und alten Spielständen. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { holeAb } from '../src/spiel/auftraege.js';
import { importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand } from '../src/spiel/spielstand.js';
import { spieleStueck, type Vorgaben } from '../tools/stueck-durchspielen.js';

const laeufe = (n: number, v: Vorgaben) => Array.from({ length: n }, (_, i) => spieleStueck(i + 1, v));
const sauber = (n: number, v: Vorgaben) => {
  const alle = laeufe(n, v);
  assert.deepEqual(alle.flatMap(l => l.fehler).sort((a, b) => a.length - b.length).slice(0, 3), []);
  assert(alle.every(l => l.beendet));
  return new Set(alle.flatMap(l => [...l.knoten]));
};

test('Jede Reihenfolge lässt sich beenden, keine Bitte um Geschehenes, ein Lohn', () => {
  const knoten = sauber(1200, {});
  for (const k of ['nach-tot', 'nach-rein', 'nach-umgangen', 'ausgeschuettet', 'rest-tot', 'rest-geht', 'rein-wartet', 'nach-tot-spaeter', 'wasser-nachgereicht', 'rein-nachts', 'rein-nachts-still']) {
    assert(knoten.has(k), `nie betreten: ${k}`);
  }
});
test('Ohne das Stück lässt sich der Auftrag mit dem Saatgut im Gespräch beenden', () => {
  const knoten = sauber(400, { stueck: false });
  for (const k of ['saat', 'saat-ja', 'saat-fertig']) assert(knoten.has(k), `nie betreten: ${k}`);
});
for (const datei of readdirSync('tests/staende').filter(n => n.endsWith('.json'))) {
  test(`Ab altem Spielstand: ${datei}`, () => {
    const r = importiere(readFileSync(`tests/staende/${datei}`, 'utf8'), ergaenzeStand);
    assert(r.ok, r.ok ? '' : r.grund);
    sauber(200, { von: r.stand });
  });
}
test('Gegenprobe: Zahlt die Magd nur nach einer Zusage, findet der Durchspieler die Sackgasse', () => {
  const nurAngenommen: typeof holeAb = (s, a) => (s.auftraege[a.id] === 'angenommen' ? holeAb(s, a) : null);
  assert(laeufe(50, { holeAb: nurAngenommen }).some(l => l.fehler.some(f => f.startsWith('Sackgasse'))));
});
test('Abholen zahlt genau einmal, mit und ohne Zusage', () => {
  const a = { id: 'x', belohnung: { quellwasser: 2 } } as unknown as Parameters<typeof holeAb>[1];
  for (const auftraege of [{}, { x: 'angenommen' }] as Parameters<typeof holeAb>[0]['auftraege'][]) {
    const neu = holeAb({ auftraege, beutel: { quellwasser: 1 } }, a)!;
    assert.deepEqual(neu, { auftraege: { x: 'abgeholt' }, beutel: { quellwasser: 3 } });
    assert.equal(holeAb(neu, a), null);
  }
});
