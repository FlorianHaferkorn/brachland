/** D1363: Im normalen Spiel führt kein Weg in den alten Rundenkampf. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Gegenstand } from '../src/data/schema.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { istKleintier, KLEINTIERE_AN } from '../src/spiel/kleintiere.js';
import { vorgabeAn } from '../src/spiel/region.js';
import { FLASCHE_AN } from '../src/spiel/sudflasche.js';
import { kampfhinweis } from '../src/ui/eingabeart.js';
import { gegenstandsinfo } from '../src/ui/MenueBeutel.js';

const lies = (ordner: string): unknown[] => readdirSync(ordner).filter(d => d.endsWith('.json')).map(d => JSON.parse(readFileSync(`${ordner}/${d}`, 'utf8')));
const haupt = readFileSync('src/main.tsx', 'utf8');

test('Vorgabe an, nur die 0 schaltet ab', () => {
  assert.equal(vorgabeAn('regenten', ''), true);
  assert.equal(vorgabeAn('regenten', '?regenten=1'), true);
  assert.equal(vorgabeAn('regenten', '?regenten=0'), false);
  assert.equal(KLEINTIERE_AN && FLASCHE_AN, true, 'Kleintiere und Flasche gehören zum Echtzeitkampf');
  assert.match(haupt, /const REGENTEN_ECHTZEIT = vorgabeAn\('regenten'\);/);
});

test('Jedes Auftragstier hat einen Echtzeitgegner oder ist ein Kleintier', () => {
  let geprueft = 0;
  for (const a of lies('content/auftraege').map(a => Auftrag.parse(a))) {
    if (a.ziel.art !== 'besiege' && a.ziel.art !== 'reinige') continue;
    geprueft++;
    const kreatur = a.ziel.kreatur, art = wildbegegnungsArt(kreatur, a.region, true, false, true);
    // Kleintiere fängt `begegne` in main.tsx ab, bevor der Kampf beginnt.
    assert(istKleintier(kreatur, a.region) || (art !== null && art !== 'runde'), `${a.id}: ${kreatur} liefe in den Rundenkampf`);
  }
  assert(geprueft >= 8);
});

test('Am Regentenort gibt es keine Vorbereitung und keinen Griff mit der Marke', () => {
  // „vorbereiten“ ist der einzige Weg, der den Rundenkampf für alle Tiere öffnet.
  assert.match(haupt, /filter\(x => !REGENTEN_ECHTZEIT \|\| x !== 'vorbereiten'\)/);
  assert.match(haupt, /!regentenvorbereitung && !REGENTEN_ECHTZEIT && <button/);
  assert.match(haupt, /onBegegnung=\{KLEINTIERE_AN \? begegne : beginneKampf\}/);
  assert.match(haupt, /greift=\{!weltKampf\?\.regent\}/);
  for (const art of ['tasten', 'pad'] as const) {
    assert.match(kampfhinweis(art), /Reinigen/);
    assert.doesNotMatch(kampfhinweis(art, false), /Reinigen|· {2}|··/);
  }
});

test('Der Beutel verspricht keine Wirkung im Rundenkampf', () => {
  for (const g of lies('content/gegenstaende').map(g => Gegenstand.parse(g))) {
    const { wirkung, kontext = '' } = gegenstandsinfo(g);
    assert.doesNotMatch(`${wirkung} ${kontext}`, /Rundenkampf|Gefährten|Regentenvorbereitung|Fokus/, g.id);
  }
});

test('D1364: `?pixel=` wählt 1 bis 2 Bildpunkte je Bildschirmpunkt, sonst gilt die Dichte für das Gerät', () => {
  assert.match(haupt, /get\('pixel'\)\);\n\s*const vorgabe = \{ \.\.\.QUALITAET_STANDARD, dpr: pixeldichteFuer\(leseGeraet\(\), QUALITAET_STANDARD\.dpr\) \};\n\s*return \{ \.\.\.vorgabe, .*\.\.\.\(p >= 1 && p <= 2 && \{ dpr: p \}\) \};/);
  assert.match(readFileSync('src/scenes/RegionsSzene.tsx', 'utf8'), /QUALITAET_STANDARD: Qualitaet = \{ dpr: 2,/);
});
