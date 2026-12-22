/**
 * Tests für die Sichtlinie der Schulterkamera (D192).
 *
 * Festgehalten wird, was beim Ändern umkippt: Ein Hindernis zwischen Kamera und Ziel zieht den Arm
 * ein; eines nur neben dem Ziel (innerhalb `ZIEL_RAND`) nicht; ohne Hindernis bleibt der volle Arm;
 * und der Schulterversatz zählt mit — eine Kamera, die erst durch den Versatz in einem Stamm steht,
 * wird nicht genommen.
 */
import { armMitSicht, freieLaenge, hangHebung, kuerzungSchritt, sichtFrei, ZIEL_RAND, type Versperrt } from '../src/kampf/sichtlinie.js';

let ok = 0, fehler = 0;
function pruefe(was: string, gut: boolean, info = '') {
  console.log(`  ${gut ? '✓' : '✗'} ${was.padEnd(64)} ${info}`);
  gut ? ok++ : fehler++;
}

/** Stamm als senkrechter Zylinder, Boden bei y = 0. */
const stamm = (sx: number, sz: number, radius: number): Versperrt =>
  (x, y, z) => y < 0 || Math.hypot(x - sx, z - sz) < radius;
const leer: Versperrt = (_x, y) => y < 0;

console.log('Sichtlinie — Figur im Ursprung, Kamera hinten (+z), Ziel vorn (−z)\n');

const blick = [0, 1.5, 0] as const;
const richtung = [0, 0, 1] as const;
const ziel = [0, 1.2, -4] as const;
const basis = { blick, richtung, versatz: [0.85, 0.25, 0] as const, ziel, min: 1.3, max: 6 };

pruefe('freie Strecke ist frei', sichtFrei([0, 1, 0], [0, 1, -10], leer));
pruefe('Stamm auf der Strecke versperrt', !sichtFrei([0, 1, 0], [0, 1, -10], stamm(0, -5, 0.6)));
pruefe(`Stamm innerhalb ${ZIEL_RAND} m vor dem Ziel zählt nicht`,
  sichtFrei([0, 1, 0], [0, 1, -10], stamm(0, -9.6, 0.3), ZIEL_RAND));
pruefe('schmaler Stamm (r 0,3) auf 10 m wird nicht übersprungen',
  !sichtFrei([0, 1, 0], [0.37, 1, -10], stamm(0.2, -4.9, 0.3)));

const frei = armMitSicht({ ...basis, versperrt: leer });
pruefe('ohne Hindernis voller Arm', frei === 6, `${frei} m`);

// Stamm hinter der Figur, genau dort, wo die Kamera mit Versatz stünde (x 0,85, z 5).
const hinten = armMitSicht({ ...basis, versperrt: stamm(0.85, 5, 0.6) });
pruefe('Kamera mit Versatz im Stamm → Arm kürzer', hinten < 5 && hinten >= 1.3, `${hinten.toFixed(2)} m`);

// Stamm, der nur die Strecke Kamera → Ziel schneidet, nicht Figur → Kamera: seitlich hinter der
// Schulter zwischen Kamera (x 0,85, z 6) und Ziel (z −4); die Strecke Figur → Kamera läuft 0,4 m daneben.
const zwischen = armMitSicht({ ...basis, versperrt: stamm(0.55, 1, 0.25) });
pruefe('Stamm zwischen Kamera und Ziel → Arm kürzer', zwischen < 6, `${zwischen.toFixed(2)} m`);
pruefe('… ohne Ziel (nur Figur) bliebe der volle Arm',
  armMitSicht({ ...basis, ziel: null, versperrt: stamm(0.55, 1, 0.25) }) === 6);

const zu = armMitSicht({ ...basis, versperrt: (x, y, z) => y < 0 || z > 0.5 });
pruefe('alles versperrt → Mindestarm', zu === 1.3, `${zu} m`);

// D781: stetig — Stamm quer am Arm vorbeischieben (Umkreisen) in 1-cm-Schritten.
{
  let sprung = 0, vor: number | null = null;
  for (let sz = 3; sz <= 5; sz += 0.01) {
    const l = armMitSicht({ ...basis, ziel: null, versatz: [0, 0, 0], versperrt: stamm(0, sz, 0.6) });
    if (vor !== null) sprung = Math.max(sprung, Math.abs(l - vor));
    vor = l;
  }
  pruefe('Arm folgt dem Stamm ohne Stufen (vorher 0,59 m je Sprung)', sprung < 0.03, `${(sprung * 100).toFixed(1)} cm`);
  const l = freieLaenge(blick, [0, 1.5, 6], stamm(0, 4, 0.6), 0.35);
  pruefe('freie Länge endet am Stamm minus Puffer', Math.abs(l - 3.05) < 0.02, `${l.toFixed(3)} m`);
  pruefe('freie Länge ohne Hindernis = ganze Strecke', freieLaenge(blick, [0, 1.5, 6], leer, 0.35) === 6);
}
pruefe('Stamm zwischen Figur und Gegner: Arm bleibt lang statt auf 1,3 m zu fallen',
  armMitSicht({ ...basis, versperrt: stamm(0, -2, 0.5) }) === 6);
pruefe('Einziehen hart', kuerzungSchritt(0, 3, 1 / 60) === 3);
pruefe('Ausfahren weich', kuerzungSchritt(3, 0, 1 / 60) > 2.8 && kuerzungSchritt(3, 0, 1) === 0);

// D781: Hang hinter der Figur hebt die Kamera, statt sie heranzuziehen.
{
  const o = { x: 0, z: 0, gier: 0, neigung: 0.32, weit: 6, max: 1.05 };
  pruefe('ebener Boden: keine Hebung', hangHebung({ ...o, boden: () => 7 }) === 0);
  pruefe('bergab hinter der Figur: keine Hebung', hangHebung({ ...o, boden: (_x, z) => -0.5 * z }) === 0);
  const h = hangHebung({ ...o, boden: (_x, z) => Math.tan(Math.PI / 6) * Math.max(0, z) });
  const soll = Math.atan(Math.tan(0.32) + Math.tan(Math.PI / 6)) - 0.32;
  pruefe('30°-Hang hinter der Figur: Kamera steigt um den Hang', Math.abs(h - soll) < 0.005, `${(h * 180 / Math.PI).toFixed(1)}°`);
  const hang: Versperrt = (_x, y, z) => y < Math.tan(Math.PI / 6) * Math.max(0, z) + 0.45;
  const lage = (n: number) => freieLaenge([0, 1.35, 0], [0, 1.35 + Math.sin(n) * 6, Math.cos(n) * 6], hang, 0.35);
  pruefe('… und der Arm wird dort länger', lage(0.32 + h) > lage(0.32) + 1, `${lage(0.32).toFixed(2)} → ${lage(0.32 + h).toFixed(2)} m`);
  pruefe('Steilwand: nie über die Obergrenze', 0.32 + hangHebung({ ...o, boden: (_x, z) => (z > 1 ? 40 : 0) }) <= 1.05 + 1e-9);
  pruefe('Blick nach oben bleibt auf ebenem Boden', hangHebung({ ...o, neigung: -0.3, boden: () => 0 }) === 0);
}

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen\n`);
process.exit(fehler > 0 ? 1 : 0);
