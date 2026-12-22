import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { ladeMoorweg, abstand } from '../tools/mess/moorweg-probe.js';
import { fahreMoorfangSpur, ladeMoorfangwege, moorfangfolge } from '../tools/mess/moorfang.mjs';
import { fahreSpielweg } from '../tools/mess/spielweg.mjs';
import { geheMoorfang, pruefeMoorfang } from '../tools/mess/moorfang-probe.js';

test('Gelege, fünf bewegte Sporenhähne und Rückkehr in der D695-Fangreihenfolge', async t => {
  const regelprobe = readFileSync(new URL('./fahlmoos-ressourcen.test.ts', import.meta.url), 'utf8');
  const ids = /const fangIds = \[([^\]]+)\]/.exec(regelprobe)?.[1];
  assert(ids);
  assert.deepEqual(moorfangfolge.map(e => e.id), [...ids.matchAll(/'([^']+)'/g)].map(t => t[1]));
  const welt = await ladeMoorweg();
  try {
    const wege = await ladeMoorfangwege();
    const grund = await pruefeMoorfang(welt, wege);
    assert(grund.abstandFremde >= 18, 'Die Spur führt in die Reichweite eines konkurrierenden Ankers.');
    const { meter, proben, wassertiefe, steigung, abstandFremde } = grund;
    t.diagnostic(JSON.stringify({ meter, proben, wassertiefe, steigung, abstandFremde }));
    for (const option of [
      { bildMs: 45 },
      { bildMs: 33, vorbereitungsSekunden: 17, mitVorlauf: true },
      { bildMs: 67, vorbereitungsSekunden: 8, start: [1.71, -3.30] as const },
    ]) {
      const lauf = await geheMoorfang(welt, wege, grund, option);
      assert.deepEqual(lauf.faenge.map(b => b.id), moorfangfolge.map(b => b.id));
      for (const f of lauf.faenge) {
        const anker = welt.vorkommen.find(v => v.id === f.id)!;
        assert(abstand(f.tier, [anker.position[0], anker.position[2]]) > .01, 'Fang am unbewegten Testanker');
      }
      t.diagnostic(JSON.stringify({ option, ...lauf }));
    }
  } finally { welt.entsorge(); }
});

test('Konkurrierende Kämpfe beenden die Spur mit losgelassenem W', async () => {
  for (const [art, fehler] of [
    ['weltkampf', /Unerwartete Unterbrechung.*anderer Molch/],
    ['rundenkampf', /Rundenkampf außerhalb des Fanghalts/],
  ] as const) {
    let zeitMs = 0, x = 0, gehalten = false, versuche = 0;
    const wege = [{ id: moorfangfolge[0].id, punkte: [[0, 0], [30, 0]] as [number, number][] }];
    await assert.rejects(fahreMoorfangSpur((spur, optionen) => fahreSpielweg({
      lies: () => ({ x, z: 0, zeitMs, dialog: x > 1 ? { art, name: 'anderer Molch' } : null }),
      vorwaerts: (aktiv) => { gehalten = aktiv; },
      drehen: () => { throw Error('Gerade Testspur'); },
      warten: (ms) => { zeitMs += ms; if (gehalten) x += ms / 300; },
    }, spur, optionen), wege, () => { versuche++; }), fehler);
    assert(!gehalten && versuche === 0);
  }
});
