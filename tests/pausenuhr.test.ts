import { readdirSync, readFileSync } from 'node:fs';
import { stelleUhrBeimAnhalten, PAUSENBILD } from '../src/spieler/pausenuhr.js';

let bestanden = 0, fehl = 0;
const pruefe = (name: string, ok: boolean) => { if (ok) bestanden++; else { fehl++; console.log('✗', name); } };

// So rechnet R3F das Bild (`events-*.esm.js`, `update`).
const delta = (s: { frameloop: string; clock: { elapsedTime: number } }, t: number) => t - s.clock.elapsedTime;

const halt = { frameloop: 'never', clock: { elapsedTime: 0 } };
pruefe('ohne die Regel ist das übrige Bild so lang wie der Zeitstempel', delta(halt, 31_416) === 31_416);
stelleUhrBeimAnhalten(halt, 31_416);
pruefe('angehalten: das übrige Bild ist 1 ms lang', Math.abs(delta(halt, 31_416) - PAUSENBILD) < 1e-9);
const lauf = { frameloop: 'always', clock: { elapsedTime: 12 } };
stelleUhrBeimAnhalten(lauf, 31_416);
pruefe('im Lauf bleibt die Uhr unberührt', lauf.clock.elapsedTime === 12);

// Die Annahme über R3F steht und fällt mit dieser Zeile — ein Update, das sie ändert, soll hier auffallen.
const dist = 'node_modules/@react-three/fiber/dist';
const quellen = readdirSync(dist).filter(f => f.endsWith('.js')).map(f => readFileSync(`${dist}/${f}`, 'utf8'));
pruefe('R3F rechnet angehalten noch so', quellen.some(q => q.includes('delta = timestamp - state.clock.elapsedTime')));
pruefe('die Szene hängt die Regel ein', readFileSync('src/scenes/RegionsSzene.tsx', 'utf8').includes('stelleUhrBeimAnhalten('));

console.log(`${bestanden} bestanden, ${fehl} fehlgeschlagen`);
if (fehl) process.exit(1);
