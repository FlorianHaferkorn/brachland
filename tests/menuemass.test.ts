/** D1620. Nur künstliche Pixel im Speicher. Keine Abhängigkeit von Aufnahmen oder Grafik. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

function pruefe(code: string) {
  return execFileSync('python3', ['-B', '-c', 'from tools.mess import menuemass as m\n' + code], { encoding: 'utf8' });
}

test('Menümaße erlauben genau 6 px, 8 je Kanal und 5 Prozent je Schriftmaß', () => {
  const gruende = pruefe(`
from dataclasses import replace
suchfeld = m.Suche('Probe', 'Text', (0, 0, 100, 100))
soll = m.Mass((10, 10, 70, 20), (100, 110, 120), 20, 10)
grenze = m.Mass((16, 4, 76, 14), (92, 118, 112), 21, 9.5)
for wert in (grenze, replace(grenze, kasten=(3, 10, 70, 20)),
             replace(grenze, farbe=(100, 101, 120)), replace(grenze, hoehe=22),
             replace(grenze, lauf=10.6), replace(grenze, rand=True), None):
    print(m.vergleich(suchfeld, soll, wert)[1])
`).split(/\r?\n/);
  assert.equal(gruende[0], '');
  for (const [i, wort] of ['Geometrie', 'Farbe', 'Höhe', 'Lauf', 'Suchfeldrand', 'nicht erkannt'].entries()) {
    assert.ok(gruende[i + 1].includes(wort), wort);
  }
});

test('Papier und Aufdruck ergeben getrennte Kästen und Farben', () => {
  const daten = pruefe(`
import json
rgb = bytearray(m.BREITE * 3 * 40)
for x in range(10, 90):
    for y in range(5, 35):
        i = 3 * (y * m.BREITE + x)
        druck = (30 <= x < 42 or 50 <= x < 62) and 12 <= y < 28
        rgb[i:i+3] = bytes((20, 20, 20) if druck else (201, 188, 152))
for art in ['Band', 'Druck']:
    wert = m.messen(rgb, m.Suche('Probe', art, (0, 0, 100, 40)))
    print(json.dumps([wert.kasten, wert.farbe, wert.hoehe, wert.lauf]))
`);
  assert.deepEqual(daten.trim().split('\n').map(s => JSON.parse(s)), [
    [[10, 5, 80, 30], [201, 188, 152], 0, 0],
    [[30, 12, 32, 16], [20, 20, 20], 16, 16],
  ]);
});

test('Vorlage trennt alle zehn Fenster und enthält keine ausgedachten Ergebnisse', () => {
  const text = execFileSync('python3', ['tools/mess/menuemass.py', '--vorlage'], { encoding: 'utf8' });
  assert.equal(text.match(/^\| Element \| Soll \| Ist \| Δ \|$/gm)?.length, 10);
  assert.match(text, /\| Bügelflasche \| offen \| offen \| – \|/);
  assert.match(text, /\| Ringheft \| offen \| offen \| – \|/);
});
