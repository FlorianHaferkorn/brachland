/** D1245: Lebensbalken der Gegner (`src/ui/balkenlauf.ts`). */
import { BALKEN, balkenSicht, laufeBalken } from '../src/ui/balkenlauf.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean) => { if (ok) gut++; else { schlecht++; console.error('✗', name); } };
const ziel = { ziel: true, gefallen: false }, fremd = { ziel: false, gefallen: false };

const voll = laufeBalken(undefined, 1, 0);
pruefe('Unverletzt: kein heller Rest, ohne Ziel unsichtbar, als Ziel sichtbar', voll.nach === 1 && balkenSicht(fremd, voll) === 0 && balkenSicht(ziel, voll) === 1);
pruefe('Regent immer sichtbar', balkenSicht({ ...fremd, name: 'Flussvater' }, voll) === 1);
let l = laufeBalken(voll, 0.6, 1 / 60);
pruefe('Treffer: Leben sofort, Verlust bleibt stehen, Balken erscheint auch ohne Ziel', l.leben === 0.6 && l.nach === 1 && balkenSicht(fremd, l) === 1);
for (let t = 0; t < BALKEN.halten - 0.05; t += 1 / 60) l = laufeBalken(l, 0.6, 1 / 60);
pruefe('Der helle Teil hält', l.nach === 1);
l = laufeBalken(l, 0.5, 1 / 60); for (let t = 0; t < BALKEN.halten - 0.05; t += 1 / 60) l = laufeBalken(l, 0.5, 1 / 60);
pruefe('Ein zweiter Treffer hält ihn weiter an', l.nach === 1);
for (let t = 0; t < 1.2; t += 1 / 60) l = laufeBalken(l, 0.5, 1 / 60);
pruefe('Danach läuft er auf das Leben zu und nie darunter', Math.abs(l.nach - 0.5) < 1e-9);
for (let t = 0; t < BALKEN.sichtbar; t += 1 / 60) l = laufeBalken(l, 0.5, 1 / 60);
pruefe('Ohne Ziel verschwindet er wieder', balkenSicht(fremd, l) === 0 && balkenSicht(ziel, l) === 1);
const tot = laufeBalken(l, 0, 1 / 60);
pruefe('Gefallen: kurz sichtbar, dann weg, auch als Ziel', balkenSicht({ ...ziel, gefallen: true }, tot) === 1 && balkenSicht({ ...ziel, gefallen: true }, { ...tot, seit: 2 }) === 0);
console.log(`Lebensbalken: ${gut} bestanden, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
