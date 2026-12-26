/**
 * Tests für die Sichtlinie der Schulterkamera (D192).
 *
 * Festgehalten wird, was beim Ändern umkippt: Ein Hindernis zwischen Kamera und Ziel zieht den Arm
 * ein; eines nur neben dem Ziel (innerhalb `ZIEL_RAND`) nicht; ohne Hindernis bleibt der volle Arm;
 * und der Schulterversatz zählt mit — eine Kamera, die erst durch den Versatz in einem Stamm steht,
 * wird nicht genommen.
 */
import { armMitSicht, freieLaenge, hangHebung, gierNachlauf, GIER_SPRUNG, kuerzungSchritt, sichtFrei, ZIEL_RAND, type Versperrt, schulterSeite, SCHULTER_NAH, SCHULTER_BREIT, SCHULTER_KLAR, ZWEIKAMPF, zweikampfAnteil, blickMitFuessen, klareSicht, neueSchulterlage, schulterSchritt, schulterZug, SCHULTERWAHL } from '../src/kampf/sichtlinie.js';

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
// D943: Mit freier Sicht im Kampf hält nur das Gelände (`hart`) sofort auf.
pruefe('freie Sicht: Stamm zieht weich ein', kuerzungSchritt(0, 3, 1 / 60, undefined, 0) > 0.1 && kuerzungSchritt(0, 3, 1 / 60, undefined, 0) < 0.4);
pruefe('freie Sicht: Gelände bleibt hart', kuerzungSchritt(0, 3, 1 / 60, undefined, 2) === 2 && kuerzungSchritt(0, 3, 1 / 60, undefined, 9) === 3);
{ let k = 0; for (let i = 0; i < 60; i++) k = kuerzungSchritt(k, 3, 1 / 60, undefined, 0); pruefe('freie Sicht: nach 1 s eingezogen', k > 2.9 && k <= 3, k.toFixed(2)); }

// D781: Hang hinter der Figur hebt die Kamera, statt sie heranzuziehen — nur so weit wie nötig.
{
  const o = { x: 0, z: 0, blickY: 8.35, gier: 0, neigung: 0.32, weit: 6, max: 1.05 };
  pruefe('ebener Boden: keine Hebung', hangHebung({ ...o, boden: () => 7 }) === 0);
  pruefe('bergab hinter der Figur: keine Hebung', hangHebung({ ...o, boden: (_x, z) => 7 - 0.5 * z }) === 0);
  pruefe('Böschung 0,7 m ab 1,5 m (Figur im Bachbett): keine Hebung', hangHebung({ ...o, boden: (_x, z) => (z > 1.5 ? 7.7 : 7) }) === 0);
  const boden = (_x: number, z: number) => 7 + Math.tan(Math.PI / 6) * Math.max(0, z);
  const h = hangHebung({ ...o, boden });
  const hang: Versperrt = (x, y, z) => y < boden(x, z) + 0.45;
  const lage = (n: number) => freieLaenge([0, 8.35, 0], [0, 8.35 + Math.sin(n) * 6, Math.cos(n) * 6], hang, 0.35);
  pruefe('30°-Hang: Kamera steigt, aber höchstens 10°', h > 0.02 && h < 10 * Math.PI / 180, `${(h * 180 / Math.PI).toFixed(1)}°`);
  pruefe('… und der ganze Arm ist dort frei', lage(0.32 + h) === 6 && lage(0.32) < 5, `${lage(0.32).toFixed(2)} → ${lage(0.32 + h).toFixed(2)} m`);
  const steil = (_x: number, z: number) => (z > 2 ? 47 : 7);
  pruefe('Steilwand: nie über die Obergrenze', 0.32 + hangHebung({ ...o, boden: steil }) <= 1.05 + 1e-9);
  pruefe('Blick nach oben auf ebenem Boden bleibt', hangHebung({ ...o, neigung: -0.3, boden: () => 7 }) === 0);
}

// D786: Die Kamera dreht sofort mit; nur ein Blicksprung wird nachgezogen.
{
  pruefe('Mauszug im Bild: kein Nachlauf', gierNachlauf(0, 0.2, 1 / 60) === 0 && gierNachlauf(0, -GIER_SPRUNG + 0.01, 1 / 60) === 0);
  let rest = gierNachlauf(0, 2, 1 / 60);
  pruefe('Sprung um 2 rad: Kamera läuft erst hinterher', rest > 1.8);
  for (let i = 0; i < 90; i++) rest = gierNachlauf(rest, 0, 1 / 60);
  pruefe('… und ist nach 1,5 s angekommen', Math.abs(rest) < 0.01, rest.toFixed(4));
  pruefe('voller Kreis ist kein Sprung', Math.abs(gierNachlauf(0, 2 * Math.PI, 1 / 60)) < 1e-9);
}

{
  // D790: In der Tiefe der Figur läuft die Sehlinie um `versatz · d / (arm + d)` an ihrer Mitte vorbei.
  const vorbei = (d: number) => schulterSeite(d, 6) * d / (6 + d);
  pruefe('nahes Ziel: Versatz breiter', schulterSeite(2, 6) === SCHULTER_BREIT && vorbei(2) >= 0.54, vorbei(2).toFixed(2));
  pruefe('mittleres Ziel: liegt neben der Figur', vorbei(3) >= 0.599 && vorbei(4) >= 0.599, `${vorbei(3).toFixed(2)} ${vorbei(4).toFixed(2)}`);
  pruefe('fernes Ziel: wie bisher', schulterSeite(15, 6) === SCHULTER_NAH);
  pruefe('Kampfbild (D1243): nahes Ziel steht weiter frei, nie enger als bisher', [0.9, 1.2, 1.6, 2, 3, 5].every(d => schulterSeite(d, 6, SCHULTER_KLAR.frei, SCHULTER_KLAR.breit) > schulterSeite(d, 6)) && schulterSeite(0, 6, SCHULTER_KLAR.frei, SCHULTER_KLAR.breit) === SCHULTER_KLAR.breit);
  pruefe('ganz nah oder gleicher Ort: gedeckelt', schulterSeite(0, 6) === SCHULTER_BREIT);
}

{
  // D796: Zweikampfkamera. Verdeckt ist, was aus Kamerasicht hinter der Säule der Figur (Radius 0,3 m) liegt.
  const verdeckt = (d: number, arm: number, seite: number) => {
    const k = [seite, Math.cos(0.32) * arm]; let v = 0, n = 0;
    for (let l = -0.75; l <= 0.751; l += 0.15) for (let q = -0.2; q <= 0.201; q += 0.1) {
      const dx = q - k[0], dz = -d + l - k[1], a = dx * dx + dz * dz, b = 2 * (k[0] * dx + k[1] * dz), c = k[0] ** 2 + k[1] ** 2 - 0.09, D = b * b - 4 * a * c;
      n++; if (D > 0) { const t = (-b - Math.sqrt(D)) / 2 / a; if (t > 0 && t < 1) v++; }
    }
    return v / n;
  };
  for (const d of [1.2, 1.6]) {
    const alt = verdeckt(d, 6, schulterSeite(d, 6)), arm = 6 * ZWEIKAMPF.arm, neu = verdeckt(d, arm, schulterSeite(d, arm, ZWEIKAMPF.frei, ZWEIKAMPF.breit));
    pruefe(`Zweikampf auf ${d} m: höchstens halb so viel verdeckt`, neu <= alt / 2, `${alt.toFixed(2)} → ${neu.toFixed(2)}`);
  }
  // Bildhöhe des Wolfs (0,9 m hoch) auf 1,6 m, ohne den Seitenversatz — für das Verhältnis genügt das.
  const gross = (arm: number, grad: number) => 1 / (Math.cos(0.32) * arm + 1.6) / Math.tan(grad * Math.PI / 360);
  pruefe('der Gegner steht mindestens 40 % grösser im Bild', gross(6 * ZWEIKAMPF.arm, ZWEIKAMPF.winkel) >= 1.4 * gross(6, 55), (gross(6 * ZWEIKAMPF.arm, ZWEIKAMPF.winkel) / gross(6, 55)).toFixed(2));
  pruefe('nah nur gegen einen, nur mit Ziel', zweikampfAnteil(2, 1) === 1 && zweikampfAnteil(2, 2) === 0 && zweikampfAnteil(null, 1) === 0);
  pruefe('fern aus, dazwischen weich', zweikampfAnteil(9, 1) === 0 && zweikampfAnteil(7, 1) === 0.5);
}

{ // D944: Wolf 3,6 m höher und 5 m weg, Kamera 5 m hinter und 2,2 m über der Figur (Hangfilm, Sekunde 13,8).
  const w = 46, unten = (ly: number) => (Math.atan2(-2.2, 5) - Math.atan2(ly - 2.2, 7)) / (w * Math.PI / 360);
  const vorher = 1.4 + 0.4 * (3.6 + .7 - 1.4), ly = blickMitFuessen(2.2, vorher, 7, 0, 5, w);
  pruefe('Wolf oben: Füsse vorher draussen, jetzt im Bild', unten(vorher) < -1 && unten(ly) > -0.9, `${unten(vorher).toFixed(2)} → ${unten(ly).toFixed(2)}`);
  pruefe('ebener Boden: Blick unverändert', blickMitFuessen(2.6, 1.2, 6, 0, 5.2, w) === 1.2);
}
// D1325: Schulterwahl — ein Stamm rechts neben der Kamera, Ziel vorn.
{
  const dt = 1 / 60, W = SCHULTERWAHL;
  const seite = (a: number) => [a * 1.3, 1.75, 5] as const;
  const wahl = (v: Versperrt) => (a: number) => klareSicht(seite(a), ziel, v);
  const lauf = (v: (t: number) => Versperrt, dauer: number) => {
    const lage = neueSchulterlage(), spur: number[] = []; let zug = 1, sprung = 0;
    for (let i = 0; i < dauer / dt; i++) {
      spur.push(schulterSchritt(lage, wahl(v(i * dt)), dt));
      const neu = schulterZug(zug, spur[i], dt); sprung = Math.max(sprung, Math.abs(neu - zug)); zug = neu;
    }
    return { spur, zug, sprung, wechsel: spur.filter((a, i) => i > 0 && a !== spur[i - 1]).length };
  };
  const rechts = stamm(1.1, 3.5, 0.6), links = stamm(-1.1, 3.5, 0.6), beide: Versperrt = (x, y, z) => rechts(x, y, z) || links(x, y, z);
  const wand: Versperrt = (_x, y, z) => y < 0 || Math.abs(z) < 0.5;
  pruefe('Stamm neben der Kamera gilt als verdeckt, freies Feld nicht', !klareSicht(seite(1), ziel, rechts) && klareSicht(seite(1), ziel, leer));
  pruefe('nah am Bildrand zählt auch, wenn die Linie zum Ziel frei ist',
    sichtFrei(seite(1), ziel, stamm(1.75, 3, 0.5), ZIEL_RAND) && !klareSicht(seite(1), ziel, stamm(1.75, 3, 0.5)));
  const a = lauf(() => leer, 3); pruefe('freies Feld: bleibt über der rechten Schulter', a.wechsel === 0 && a.zug === 1);
  const b = lauf(() => rechts, 3); pruefe('Stamm rechts: andere Schulter, ein Wechsel', b.spur.at(-1) === W.lagen[1] && b.wechsel === 1 && b.zug < W.lagen[1] + 0.02, b.zug.toFixed(3));
  pruefe('D1328: links weiter aussen als rechts, der Speer auf dem Rücken bleibt neben dem Gegner', W.lagen[1] <= -1.25);
  pruefe('Wechsel weich', b.sprung <= W.tempo * dt + 1e-9, b.sprung.toFixed(4));
  const c = lauf(() => beide, 3); pruefe('Stämme beiderseits: genau dahinter oder dazwischen', Math.abs(c.spur.at(-1)!) < 1 && c.wechsel === 1, String(c.spur.at(-1)));
  const d = lauf(() => wand, 3); pruefe('nichts frei: bleibt, wo sie ist', d.wechsel === 0 && d.zug === 1);
  const e = lauf(t => t < 1 ? rechts : leer, 5); pruefe('Stamm weg: kehrt nach Haltezeit zurück', e.wechsel === 2 && e.spur.at(-1) === 1);
  const f = lauf(t => Math.floor(t / 0.2) % 2 ? rechts : links, 6); pruefe('Stämme im schnellen Wechsel: kein Flattern', f.wechsel <= Math.ceil(6 / W.halten), `${f.wechsel} Wechsel in 6 s`);
}
console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen\n`);
process.exit(fehler > 0 ? 1 : 0);
