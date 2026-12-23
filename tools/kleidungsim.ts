/**
 * BRACHLAND — Kleidung im Kampf messen (D906): dieselben Kämpfe mit und ohne Stück, dazu die Kräuter der Flasche (D907).
 *
 *   npx tsx tools/kleidungsim.ts [kämpfe=300]
 */
import { readFileSync, readdirSync } from 'node:fs';
import type { Gegenstand } from '../src/data/schema.js';
import { istTragbar, kleidungswerte, OHNE_KLEIDUNG } from '../src/spiel/kleidung.js';
import { krautwirkung } from '../src/spiel/sudflasche.js';
import { BOT_D407, GEGNER, HEILER, PROFILE, kampf } from './kampfbot.js';

const n = Number(process.argv[2] ?? 300);
const bestand = new Map(readdirSync('content/gegenstaende').filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(`content/gegenstaende/${f}`, 'utf8')) as Gegenstand).map(g => [g.id, g]));
/** D914: Zwei Kräuter, verbunden mit `+`. Die Nachheilung der Schafgarbe rechnet der Kampf nur beim Trinken, hier fehlt sie. */
const stuecke = [undefined, ...[...bestand.keys()].filter(id => istTragbar(id, bestand) || krautwirkung(id)), 'fichtenspitzen+baldrianwurzel'];
for (const reinigt of [false, true]) {
  console.log(`\n${reinigt ? 'Reinigen' : 'Töten'}, Klinge, ${n} Kämpfe: gestorben % / Zeitgrenze % / erlittener Schaden je Kampf`);
  console.log('Gegner'.padEnd(16) + 'Spiel'.padEnd(12) + stuecke.map(s => (s ?? 'ohne').padStart(30)).join(''));
  for (const name of ['wolf', 'keiler', 'wolf+wolf', ...(reinigt ? [] : ['wegelagerer'])]) for (const p of PROFILE.slice(0, 2)) {
    const zellen = stuecke.map(id => {
      const kraut = krautwirkung(id?.split('+'));
      const kleidung = kraut ? { schaden: 1, erholung: kraut.erholung, griff: kraut.griff } : id ? kleidungswerte({ beutel: { [id]: 1 }, kleidung: id }, bestand) : OHNE_KLEIDUNG;
      const e = Array.from({ length: n }, (_, i) => kampf(GEGNER[name], 'klinge', p, i + 1, undefined, 1, undefined,
        reinigt ? { modus: 'immer' } : undefined, { ...(reinigt ? HEILER : BOT_D407), kleidung }));
      return `${Math.round(e.filter(x => !x.sieg && x.erlitten >= 100).length / n * 100)} / ${Math.round(e.filter(x => !x.sieg && x.erlitten < 100).length / n * 100)} / ${(e.reduce((a, x) => a + x.erlitten, 0) / n).toFixed(0)}`.padStart(30);
    });
    console.log(name.padEnd(16) + p.name.padEnd(12) + zellen.join(''));
  }
}
