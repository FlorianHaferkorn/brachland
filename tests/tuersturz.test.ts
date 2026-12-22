import { readFileSync } from 'node:fs';
import { baueKollision } from '../src/spieler/kollision.js';
import { freieLaenge, kameraVersperrt, type Punkt } from '../src/kampf/sichtlinie.js';

// D789, mit der echten Hochrunst-Hütte: unten durch die Tür gehen, oben ist Wand.
let bestanden = 0, fehl = 0;
const pruefe = (name: string, ok: boolean) => { if (ok) bestanden++; else { fehl++; console.log('✗', name); } };

const welt = JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt;
const [s, w, n, o] = welt.bbox;
const br = (o - w) * 111_320 * Math.cos((s + n) / 2 * Math.PI / 180), ti = (n - s) * 111_320;
const k = baueKollision([], welt, br, ti, [], true);
const akte = JSON.parse(readFileSync('tools/ort/hochrunst.json', 'utf8')).durchgang;
const [ax, az] = akte.aussen as [number, number], [ix, iz] = akte.innen as [number, number];
const an = (t: number): [number, number] => [ax + (ix - ax) * t, az + (iz - az) * t];

const tuer: number[] = [];
let frei = true;
for (let i = 0; i <= 200; i++) {
  const [x, z] = an(i / 200), [kx, kz] = k.schiebeRaus(x, z);
  if (Math.hypot(kx - x, kz - z) > 1e-6) frei = false;
  if (k.sturzHoehe!(x, z) !== null) tuer.push(i / 200);
}
pruefe('der Weg durch die Tür ist begehbar', frei);
pruefe('auf dem Weg liegt genau ein Sturz', tuer.length > 0 && tuer.at(-1)! - tuer[0] < 0.25);
pruefe('abseits der Tür kein Sturz', k.sturzHoehe!(ax, az) === null && k.sturzHoehe!(ix, iz) === null);

const versperrt = kameraVersperrt(k, () => 0);
const [tx, tz] = an(tuer[Math.floor(tuer.length / 2)]);
pruefe('in der Tür: auf 1,5 m frei', !versperrt(tx, 1.5, tz));
pruefe('in der Tür: auf 2,5 m Wand', versperrt(tx, 2.5, tz));

// Figur 1,8 m hinter der Tür, Kamera 6 m zurück und 3,5 m hoch: Der Arm endet vor dem Giebel.
const laenge = Math.hypot(ix - ax, iz - az), [ux, uz] = [(ix - ax) / laenge, (iz - az) / laenge];
const bis = Math.hypot(ix - tx, iz - tz);
const blick: Punkt = [ix, 1.5, iz], kam: Punkt = [ix - ux * 5.6, 3.5, iz - uz * 5.6];
const arm = freieLaenge(blick, kam, versperrt);
pruefe('Kamera bleibt drinnen oder unter dem Sturz', arm < Math.hypot(kam[0] - ix, 2, kam[2] - iz) && arm * 5.6 / Math.hypot(5.6, 2) < bis);
pruefe('ohne Sturz sähe sie durch den Giebel', freieLaenge(blick, kam, kameraVersperrt({ schiebeRaus: k.schiebeRaus }, () => 0)) > 5.5);

console.log(`${bestanden} bestanden, ${fehl} fehlgeschlagen`);
if (fehl) process.exit(1);
