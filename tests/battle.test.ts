/**
 * Regressionstests gegen die Design-Simulationen.
 * Die Zahlen stammen aus Kampfsystem v2.4 — weicht die Engine ab, ist entweder
 * die Engine falsch oder eine Designentscheidung wurde still verändert.
 */
import { readFileSync } from 'node:fs';
import { ELEMENTE, BAND, effektivitaet } from '../src/data/schema.js';
import { erstelle, kampf, phaseBei, kpVorPhase, elementFaktor, rng, REGELN,
         type Kaempfer, type Team, type MoveDef } from '../src/engine/battle.js';

let pass = 0, fail = 0;
const pruefe = (name: string, ist: boolean, detail = '') => {
  console.log(`  ${ist ? '✓' : '✗'} ${name}${detail ? `  ${detail}` : ''}`);
  ist ? pass++ : fail++;
};
const imBereich = (name: string, wert: number, min: number, max: number) =>
  pruefe(name, wert >= min && wert <= max, `(${wert.toFixed(1)}, erwartet ${min}–${max})`);

const mv = (el: string, band: any): MoveDef =>
  ({ id: `${el}-${band}`, name: `${el} ${band}`, element: el as any, band });

function macheKaempfer(el: string, seed: number, zustand: any = 'rein'): Kaempfer {
  const r = rng(seed);
  return erstelle({
    id: `k${seed}`, name: `${el}-${seed}`, elemente: [el as any], zustand,
    maxKp: 115 + Math.round(r() * 30 - 15),
    ang: 55 + Math.round(r() * 12 - 6),
    ver: 50 + Math.round(r() * 12 - 6),
    ini: 52 + Math.round(r() * 20 - 10),
    moves: [mv(el, 'normal'), mv(el, 'schwer'), mv(el, 'leicht')],
  });
}
const macheTeam = (els: string[], seed: number, zustand: any = 'rein'): Team =>
  ({ kaempfer: els.map((e, i) => macheKaempfer(e, seed * 100 + i, zustand)), aktiv: 0 });

function flussvater(): Kaempfer {
  return erstelle({
    id: 'flussvater', name: 'Flussvater', elemente: ['wasser'], zustand: 'rein',
    maxKp: 480, ang: 74, ver: 64, ini: 50,
    moves: [mv('wasser', 'normal'), mv('wasser', 'schwer')],
    phasen: [
      // Lesart wie im Schema und in content/regenten: ab diesem Anteil abwärts (D244).
      { elemente: ['wasser'], abKpAnteil: 1 },
      { elemente: ['faeulnis'], abKpAnteil: 0.66 },
      { elemente: ['alt-tech'], abKpAnteil: 0.33 },
    ],
  });
}

function harterFlussvater(): Kaempfer {
  const b = flussvater();
  return erstelle({ ...b, maxKp: 760, ang: 96, ver: 78, ini: 62 });
}

const quote = (fn: (s: number) => boolean, n = 800) => {
  let w = 0; for (let s = 1; s <= n; s++) if (fn(s)) w++; return 100 * w / n;
};

console.log('\n1. Elementmatrix\n');
pruefe('Zirkulant: holz schlägt stein', effektivitaet('holz', 'stein') === 2);
pruefe('holz unterliegt frost', effektivitaet('holz', 'frost') === 0.5);
pruefe('holz vs sporen neutral', effektivitaet('holz', 'sporen') === 1);
pruefe('Doppeltyp Abstand 1 ergibt 4x', elementFaktor('holz', ['stein', 'alt-tech']) === 4);
pruefe('Gegenrichtung ergibt 0,25x', elementFaktor('alt-tech', ['holz', 'stein']) === 0.25);
let ausgewogen = true;
for (const a of ELEMENTE) {
  if (ELEMENTE.filter(d => effektivitaet(a, d) === 2).length !== 2) ausgewogen = false;
  if (ELEMENTE.filter(d => effektivitaet(d, a) === 2).length !== 2) ausgewogen = false;
}
pruefe('alle 8 Elemente ausgewogen (2 Siege / 2 Niederlagen)', ausgewogen);

console.log('\n2. Fokus-Ökonomie\n');
pruefe('normal und schwer gleich effizient (Tempo statt Effizienz)',
  Math.abs(BAND.normal.power / BAND.normal.fokus - BAND.schwer.power / BAND.schwer.fokus) < 0.001);
pruefe('leicht am effizientesten, aber langsamsten',
  BAND.leicht.power / BAND.leicht.fokus > BAND.normal.power / BAND.normal.fokus
  && BAND.leicht.power < BAND.normal.power);
pruefe('schwer nicht durchgehend bezahlbar (Regen < Kosten)',
  REGELN.FOKUS_REGEN < BAND.schwer.fokus);

console.log('\n3. Elementvorteil entscheidet (Sim: ~89 % gegen ~30 %)\n');
const mitKonter = quote(s => kampf(macheTeam(['sporen','holz','frost','brand','stein','wasser'], s), flussvater(), s).sieg);
const ohneKonter = quote(s => kampf(macheTeam(['brand','frost','brand','frost','holz','wasser'], s), flussvater(), s).sieg);
imBereich('Team mit Konter-Elementen', mitKonter, 60, 100);
pruefe('Konter-Team deutlich besser als Nachteils-Team',
  mitKonter - ohneKonter > 20, `(${mitKonter.toFixed(0)} % vs ${ohneKonter.toFixed(0)} %)`);

console.log('\n4. Phasen erzwingen Wechseln (Sim: 45 % → 99 %)\n');
function ohneWechsel(seed: number) {
  const t = macheTeam(['sporen','holz','frost','stein','wasser','alt-tech'], seed);
  const boss = harterFlussvater();
  // Wechsel unterbinden: alle bis auf den aktiven ausblenden, bis er fällt
  let runden = 0;
  for (const k of t.kaempfer) {
    const einer: Team = { kaempfer: [k], aktiv: 0 };
    const r = kampf(einer, boss, seed);
    runden += r.runden;
    if (r.sieg) return true;
  }
  return false;
}
const mitW = quote(s => kampf(macheTeam(['sporen','holz','frost','stein','wasser','alt-tech'], s), harterFlussvater(), s).sieg, 400);
const ohneW = quote(s => ohneWechsel(s), 400);
pruefe('Wechseln hilft gegen den Phasen-Regenten', mitW >= ohneW - 5,
  `(mit ${mitW.toFixed(0)} %, ohne ${ohneW.toFixed(0)} %)`);

console.log('\n5. Zehrung: befallen ist kurzfristig stärker, langfristig teurer\n');
const rein = quote(s => kampf(macheTeam(['sporen','alt-tech','holz','stein','frost','wasser'], s, 'rein'), harterFlussvater(), s).sieg, 500);
const bef  = quote(s => kampf(macheTeam(['sporen','alt-tech','holz','stein','frost','wasser'], s, 'befallen'), harterFlussvater(), s).sieg, 500);
pruefe('Zehrung greift bei 12 %', REGELN.ZEHRUNG === 0.12);
pruefe('befallen und rein ungefähr gleichauf (Entscheidung statt Automatik)', Math.abs(bef - rein) <= 15,
  `(rein ${rein.toFixed(0)} %, befallen ${bef.toFixed(0)} %)`);

console.log('\n6. Determinismus\n');
const a1 = kampf(macheTeam(['sporen','holz','stein'], 42), flussvater(), 42);
const a2 = kampf(macheTeam(['sporen','holz','stein'], 42), flussvater(), 42);
pruefe('gleicher Seed ergibt gleiches Ergebnis',
  a1.sieg === a2.sieg && a1.runden === a2.runden && a1.verluste === a2.verluste);

console.log('\n7. Kampfdauer im Zielkorridor\n');
const dauern: number[] = [];
for (let s = 1; s <= 300; s++) dauern.push(kampf(macheTeam(['sporen','alt-tech','holz','stein','frost','wasser'], s), flussvater(), s).runden);
imBereich('Regentenkampf Ø Runden', dauern.reduce((a, b) => a + b, 0) / dauern.length, 8, 40);

console.log('\n8. Phase nach KP-Anteil — eine Regel für Simulation und Kampfbildschirm (D244)\n');
{
  const r = flussvater();
  const phase = (anteil: number) => { r.kp = Math.round(r.maxKp * anteil); return phaseBei(r); };
  pruefe('volle KP: Phase 0', phase(1) === 0);
  pruefe('unter 2/3: Phase 1', phase(0.6) === 1);
  pruefe('unter 1/3: Phase 2', phase(0.2) === 2);
  pruefe('ohne Phasen: 0', phaseBei(macheKaempfer('wasser', 1)) === 0);
  // Messadresse ?regent=<n> (D245): kurz davor stehen, ein Punkt Schaden kippt die Phase.
  for (const n of [1, 2]) {
    r.kp = kpVorPhase(r, n);
    const davor = phaseBei(r);
    r.kp -= 1;
    pruefe(`kpVorPhase(${n}): davor ${n - 1}, ein Punkt später ${n}`, davor === n - 1 && phaseBei(r) === n,
      `kp ${r.kp + 1}: ${davor} → ${phaseBei(r)}`);
  }
}

console.log('\n9. Brutmutter aus content/ — Frost ist der Engpass, das alte Team reicht nicht (D246)\n');
{
  // Aus den Dateien, nicht nachgebaut: Die Werte sollen genau das prüfen, was im Spiel steht.
  const lies = (pfad: string) => JSON.parse(readFileSync(new URL(`../content/${pfad}.json`, import.meta.url), 'utf8'));
  const bm = lies('regenten/brutmutter');
  const brutmutter = () => erstelle({
    id: bm.id, name: bm.name, elemente: bm.phasen[0].elemente, zustand: 'rein',
    maxKp: bm.werte.kp, ang: bm.werte.ang, ver: bm.werte.ver, ini: bm.werte.ini,
    moves: bm.moves.map((id: string) => lies(`moves/${id}`)), phasen: bm.phasen,
  });
  // Sim 18.10.2026 (800 Kämpfe): Konter 67 %, Œntal-Team 21 %, ohne Frost 10 %.
  const konter = quote(s => kampf(macheTeam(['frost','stein','alt-tech','sporen','frost','holz'], s), brutmutter(), s).sieg);
  const oental = quote(s => kampf(macheTeam(['sporen','alt-tech','holz','stein','frost','wasser'], s), brutmutter(), s).sieg);
  const ohneFrost = quote(s => kampf(macheTeam(['stein','alt-tech','holz','sporen','wasser','faeulnis'], s), brutmutter(), s).sieg);
  imBereich('Konter-Team (Frost, Stein/Alt-Tech)', konter, 55, 85);
  pruefe('das Œntal-Team reicht nicht', konter - oental > 25, `(${konter.toFixed(0)} % vs ${oental.toFixed(0)} %)`);
  imBereich('ohne Frost kaum zu schaffen', ohneFrost, 0, 25);
  // Gegenprobe zum Datenfehler: proRunde 6 hätte jeden Kämpfer im ersten Tick gelöscht.
  const dot = lies('moves/giftbiss').effekte[0];
  pruefe('Giftbiss zehrt einen Anteil, keine Punktzahl', dot.proRunde > 0 && dot.proRunde <= 0.25);
}

console.log('\n10. Werksleib aus content/ — Wasser und Sporen öffnen, ohne beide geht nichts (D886)\n');
{
  const lies = (pfad: string) => JSON.parse(readFileSync(new URL(`../content/${pfad}.json`, import.meta.url), 'utf8'));
  const w = lies('regenten/werksleib');
  const werksleib = () => erstelle({
    id: w.id, name: w.name, elemente: w.phasen[0].elemente, zustand: 'rein',
    maxKp: w.werte.kp, ang: w.werte.ang, ver: w.werte.ver, ini: w.werte.ini,
    moves: w.moves.map((id: string) => lies(`moves/${id}`)), phasen: w.phasen,
  });
  // Sim 22.12.2026 (600 Kämpfe): Konter 60 %, Œntal-Team 38 %, Moor-Team 6 %, ohne Wasser und Sporen 0 %.
  const gegen = (els: string[]) => quote(s => kampf(macheTeam(els, s), werksleib(), s).sieg);
  const konter = gegen(['wasser', 'sporen', 'holz', 'stein', 'frost', 'wasser']);
  const oental = gegen(['sporen', 'alt-tech', 'holz', 'stein', 'frost', 'wasser']);
  imBereich('Konter-Team (Wasser, Sporen)', konter, 50, 75);
  pruefe('das Œntal-Team hat es schwerer', konter - oental > 10, `(${konter.toFixed(0)} % vs ${oental.toFixed(0)} %)`);
  imBereich('das Moor-Team (Frost) hilft hier nicht', gegen(['frost', 'stein', 'alt-tech', 'sporen', 'frost', 'holz']), 0, 20);
  imBereich('ohne Wasser und Sporen kaum zu schaffen', gegen(['stein', 'alt-tech', 'holz', 'frost', 'faeulnis', 'stein']), 0, 10);
}

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen\n`);
process.exit(fail ? 1 : 0);
