/** D797: den vollen Eimer tragen — `src/spieler/eimertragen.ts`, Zahlen aus `content/stueck/der-eimer.json`. */
import { readFileSync } from 'node:fs';
import { Stueck, type Eimerstand } from '../src/data/schema.js';
import { ABSTELLWEITE, abstellort, eimerangebot, sichernNoetig, trageschritt, tuEimer, type Tragelage } from '../src/spieler/eimertragen.js';
import type { Handtat } from '../src/spiel/eimer.js';

let ok = 0, schlecht = 0;
const pruefe = (n: string, w: boolean, d = '') => { if (w) { ok++; console.log(`  ✓ ${n}${d && ` — ${d}`}`); } else { schlecht++; console.log(`  ✗ ${n}${d && ` — ${d}`}`); } };
const r = Stueck.parse(JSON.parse(readFileSync(new URL('../content/stueck/der-eimer.json', import.meta.url), 'utf8'))).eimer!;
const voll: Eimerstand = { wo: 'hand', fuellung: r.fuellung }, null0 = { spruenge: 0, treffer: 0, stuerze: 0 };
const lage = (x: Partial<Tragelage> = {}): Tragelage => ({ ort: [0, 0], tempo: 0, tat: null, ...null0, ...x });
const laufe = (tempo: number, s: number, hz: number) => {
  let e: Eimerstand = voll, l = 0;
  for (let i = 0; i < s * hz; i++) { const n = trageschritt(r, e, lage({ tempo }), null0, 1 / hz); e = n.stand!; l += n.verschuettet; }
  return { e, l };
};

const gehen = laufe(4.2, 120, 60);
pruefe('zwei Minuten im Gang: kein Tropfen', gehen.e.fuellung === r.fuellung && gehen.l === 0);
const rennen = laufe(8.5, 30, 60), langsam = laufe(8.5, 30, 20);
pruefe('30 s im Rennen: zu wenig zum Abgeben', rennen.e.fuellung < r.genug, rennen.e.fuellung.toFixed(2));
pruefe('verschüttet ist, was fehlt', Math.abs(rennen.l - (r.fuellung - rennen.e.fuellung) * r.liter) < 1e-9, `${rennen.l.toFixed(1)} l`);
pruefe('unabhängig von der Bildrate', Math.abs(rennen.e.fuellung - langsam.e.fuellung) < 1e-9);

for (const tat of ['kampf', 'waffe', 'klettern', 'gleiten', 'rolle', 'reiten'] as Handtat[]) {
  const n = trageschritt(r, voll, lage({ tat, tempo: 8.5 }), null0, 1 / 60, [1, 2]);
  pruefe(`${tat}: abgestellt, nichts verschüttet`, n.stand!.wo === 'steht' && n.stand!.fuellung === r.fuellung && n.stand!.ort![0] === 1 && n.verschuettet === 0);
}
const nass = trageschritt(r, voll, lage({ tat: 'schwimmen' }), null0, 1 / 60);
pruefe('im tiefen Wasser läuft er leer, bleibt in der Hand', nass.stand!.wo === 'hand' && nass.stand!.fuellung === 0 && Math.abs(nass.verschuettet - 7.5) < 1e-9);

const biss = trageschritt(r, voll, lage({ treffer: 1, tat: 'kampf' }), null0, 1 / 60);
pruefe('Treffer verschüttet, bevor er steht', biss.stand!.wo === 'steht' && Math.abs(biss.stand!.fuellung - r.fuellung * (1 - r.ruck.treffer)) < 1e-9);
pruefe('derselbe Treffer zählt nur einmal', trageschritt(r, voll, lage({ treffer: 1 }), { ...null0, treffer: 1 }, 1 / 60).verschuettet === 0);
pruefe('Sprung kostet, Sturz leert', trageschritt(r, voll, lage({ spruenge: 1 }), null0, 0).stand!.fuellung === r.fuellung * (1 - r.ruck.sprung)
  && trageschritt(r, voll, lage({ stuerze: 1 }), null0, 0).stand!.fuellung === 0);
const steht: Eimerstand = { wo: 'steht', fuellung: 0.6, ort: [0, 0] };
pruefe('ein abgestellter Eimer merkt nichts', trageschritt(r, steht, lage({ tempo: 9, treffer: 3, tat: 'kampf' }), null0, 1).stand === steht);
pruefe('ohne Eimer geschieht nichts', trageschritt(r, undefined, lage({ tat: 'kampf' }), null0, 1).stand === undefined);

const becken = [100, 0] as const;
pruefe('Angebot: abstellen, aufnehmen, sonst nichts', eimerangebot(r, voll, [0, 0], becken) === 'abstellen'
  && eimerangebot(r, steht, [1, 0], becken) === 'aufnehmen' && eimerangebot(r, steht, [9, 0], becken) === null && eimerangebot(r, undefined, becken, becken) === null);
pruefe('Angebot: am Becken nachfüllen, ein voller nicht', eimerangebot(r, { wo: 'hand', fuellung: 0.3 }, becken, becken) === 'fuellen'
  && eimerangebot(r, voll, becken, becken) === 'abstellen');
pruefe('abgegeben ist vorbei', eimerangebot(r, { wo: 'abgegeben', fuellung: 0.7, tag: 1 }, becken, becken) === null);
const auf = tuEimer(r, steht, 'aufnehmen', [1, 0], becken, [0, 0]), neu = tuEimer(r, { wo: 'hand', fuellung: 0.1 }, 'fuellen', becken, becken, [0, 0]);
pruefe('aufnehmen behält den Rest, füllen macht voll', auf.wo === 'hand' && auf.fuellung === 0.6 && neu.fuellung === r.fuellung);
pruefe('abstellen und wieder aufnehmen verliert nichts', tuEimer(r, tuEimer(r, voll, 'abstellen', [0, 0], becken, abstellort(0, 0, 0)), 'aufnehmen', [0, 0], becken, [0, 0]).fuellung === r.fuellung);

const [ax, az] = abstellort(5, 5, 0);
pruefe('abgestellt links neben dem Fuss, in Reichweite', Math.abs(ax - (5 - ABSTELLWEITE)) < 1e-9 && Math.abs(az - 5) < 1e-9 && ABSTELLWEITE < r.reichweite);
pruefe('sichern beim Wechsel, sonst in 5-%-Schritten', sichernNoetig(voll, steht) && !sichernNoetig(voll, { ...voll, fuellung: r.fuellung - 0.04 })
  && sichernNoetig(voll, { ...voll, fuellung: r.fuellung - 0.06 }) && !sichernNoetig(voll, voll) && sichernNoetig({ ...voll, fuellung: 0.03 }, { ...voll, fuellung: 0 }));

console.log(`\n${ok} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
