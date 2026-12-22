/**
 * Tests für die Stämme der Blender-Szenen (G-136).
 *
 * Anlass: Im Lock-On-Video vom 07.10.2026 stand das aufgeschaltete Ziel hinter einem Stauwehr-Stamm,
 * und die Kamera zog nicht nach — die Szenen-Stämme fehlten im Kollisionsfeld. Festgehalten wird:
 * jede Szene hat Stämme, sie liegen in ihrem Freihalte-Radius (sonst stimmt die Achsenlage nicht),
 * das Kollisionsfeld kennt sie, die Sichtlinie sieht sie, und `staemme.json` passt zu den GLB.
 */
import { readFileSync } from 'node:fs';
import { BAUWERKE, staemmeVon } from '../src/world/bauwerke.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { wehrBaeume } from '../src/world/szenenprops.js';
import { sichtFrei } from '../src/kampf/sichtlinie.js';
import { berechneStaemme } from '../tools/staemme.js';

let ok = 0, fehler = 0;
function pruefe(was: string, gut: boolean, info = '') {
  console.log(`  ${gut ? '✓' : '✗'} ${was.padEnd(66)} ${info}`);
  gut ? ok++ : fehler++;
}

console.log('Szenen-Stämme — Kollision und Sicht im Freihalte-Radius\n');

// D745: Am Stauwehr stehen Weltbäume statt der meisten Szenen-Stämme. Sie kommen wie im Spiel über die Props ins Feld.
const weltbaeume = wehrBaeume({ hoehe: () => 0 });
const feld = baueKollision(weltbaeume);
const alleStaemme = (name: string): (readonly [number, number])[] => [
  ...staemmeVon(name).map(([x, z]) => [x, z] as const),
  ...(name === 'stauwehr' ? weltbaeume.map(p => [p.position[0], p.position[2]] as const) : []),
];
const schiebt = (x: number, z: number) => { const [ax, az] = feld.schiebeRaus(x + .05, z); return Math.hypot(ax - x, az - z) > .3; };
const offen = weltbaeume.filter(p => !schiebt(p.position[0], p.position[2])).length;
pruefe('stauwehr: jeder Weltbaum hält die Figur auf', offen === 0, `${offen} von ${weltbaeume.length} durchlässig`);
for (const b of BAUWERKE) {
  const s = alleStaemme(b.name);
  pruefe(`${b.name}: mindestens 100 Stämme`, s.length >= 100, `${s.length}`);
  const f = b.frei!;
  const draussen = s.filter(([x, z]) => Math.hypot(x - f.x, z - f.z) > f.props + 10).length;
  pruefe(`${b.name}: alle im Freihalte-Radius (${f.props} m)`, draussen === 0, `${draussen} draussen`);
  const [x, z] = s[Math.floor(s.length / 2)];
  const [ax, az] = feld.schiebeRaus(x + 0.05, z);
  pruefe(`${b.name}: Kollisionsfeld schiebt aus einem Stamm`, Math.hypot(ax - x, az - z) > 0.3);
}

// Der Stamm aus dem Video: 66 m vom Stauwehr, beim Testpunkt ?absetzen=1045,885
const nah = alleStaemme('stauwehr').find(([x, z]) => Math.hypot(x - 1049, z - 887) < 2);
pruefe('Stauwehr-Stamm am Testpunkt (1049/887) ist bekannt', !!nah, nah ? JSON.stringify(nah) : '-');
if (nah) {
  const [x, z] = nah;
  const versperrt = (px: number, _y: number, pz: number) => { const [qx, qz] = feld.schiebeRaus(px, pz); return qx !== px || qz !== pz; };
  pruefe('… und verdeckt die Sicht quer durch ihn', !sichtFrei([x - 4, 1.5, z], [x + 4, 1.2, z], versperrt));
}

const frisch = await berechneStaemme();
const datei = JSON.parse(readFileSync('public/bauten/staemme.json', 'utf8'));
pruefe('staemme.json passt zu den GLB (sonst: npx tsx tools/staemme.ts)', JSON.stringify(frisch) === JSON.stringify(datei));

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen\n`);
process.exit(fehler > 0 ? 1 : 0);
