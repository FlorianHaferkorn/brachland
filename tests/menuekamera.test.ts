/**
 * Menükamera mit Boden- und Wandprüfung (D592, A-62 (2)) — `src/spiel/menuekamera.ts`.
 *
 * Festgehalten: Frei bleibt die Kamera auf der Seite der Spielkamera mit vollem Pendel; eine Wand auf dieser Seite
 * dreht sie weg, ohne dass ein Punkt des Pendelbogens in der Wand liegt; ein Hang hinter der Figur (Gelände höher als
 * die Kamera) zählt wie eine Wand; ist ringsum alles zu, zieht sie ein, nie unter 1,2 m; je Bild zieht sie hart ein.
 * Dazu (D592, A-62): Menüton — jedes Ereignis hat Dateien, die liegen und Herkunft haben, keine direkte Wiederholung;
 * Titel nach „Zum Titel“ genau einmal (Merker wird gelöscht).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MENUETON, planeMenueton } from '../src/ton/menueton.js';
import { MENUE_TON_EREIGNISSE, Menueton } from '../src/data/schema.js';
import { titelBeimStart, TITEL_MERKER } from '../src/spiel/spielphase.js';
import { freierAbstand, kameraPunkt, waehleMenueLage, MENUE_KAMERA, KUERZESTER, type Versperrt } from '../src/spiel/menuekamera.js';

let bestanden = 0, fehlgeschlagen = 0;
function pruefe(name: string, ok: boolean, zusatz = '') {
  if (ok) { bestanden++; console.log(`  ✓ ${name.padEnd(66)} ${zusatz}`); }
  else { fehlgeschlagen++; console.log(`  ✗ ${name.padEnd(66)} ${zusatz}`); }
}
console.log('Menükamera — Boden- und Wandprüfung\n');

const fuss = [0, 0, 0] as const;
const frei: Versperrt = () => false;
const l0 = waehleMenueLage(fuss, 0.3, frei);
pruefe('frei: Seite der Spielkamera, voller Abstand, volles Pendel',
  l0.winkel === 0.3 && l0.abstand === MENUE_KAMERA.abstand && l0.pendel === MENUE_KAMERA.pendel);
pruefe('ohne Prüfung (Kampfplatz, Galerie): wie D573', JSON.stringify(waehleMenueLage(fuss, 1, null))
  === JSON.stringify({ winkel: 1, abstand: MENUE_KAMERA.abstand, pendel: MENUE_KAMERA.pendel }));

// Wand auf der +z-Seite ab 2 m (wie eine Hauswand hinter der Spielkamera).
const wand: Versperrt = (_x, _y, z) => z > 2;
const l1 = waehleMenueLage(fuss, 0, wand);
const bogen = (l: typeof l1) => [-1, -0.5, 0, 0.5, 1].map(i => kameraPunkt(fuss, l.winkel + i * l.pendel, l.abstand));
pruefe('Wand: kein Punkt des Pendelbogens in der Wand', bogen(l1).every(([x, y, z]) => !wand(x, y, z)), JSON.stringify(l1));
pruefe('Wand: nächste freie Richtung, nicht die Gegenseite', Math.abs(l1.winkel) < Math.PI * 0.75, `${(l1.winkel * 180 / Math.PI).toFixed(0)}°`);

// Hang: Gelände steigt nach +z mit 60 % — die Kamera (1,55 m über dem Fuss) stäke nach 2 m im Boden.
const hang: Versperrt = (_x, y, z) => y < 0.6 * z + 0.45;
const l2 = waehleMenueLage(fuss, 0, hang);
pruefe('Hang: Kamera über dem Gelände', bogen(l2).every(([x, y, z]) => !hang(x, y, z)), JSON.stringify(l2));

// Hütte: ringsum Wände in 1,5 m.
const huette: Versperrt = (x, _y, z) => Math.hypot(x, z) > 1.5;
const l3 = waehleMenueLage(fuss, 0, huette);
pruefe('Hütte: eingezogen, ohne Pendel, nicht unter der Grenze', l3.pendel === 0 && l3.abstand >= KUERZESTER && l3.abstand < 1.6,
  JSON.stringify(l3));

// Je Bild: ein Stamm auf halber Strecke zieht hart ein.
const stamm: Versperrt = (x, _y, z) => Math.hypot(x, z - 2) < 0.4;
const d = freierAbstand(fuss, 0, MENUE_KAMERA.abstand, stamm);
pruefe('Stamm in der Sichtlinie: vor dem Stamm', d < 1.6 && d >= KUERZESTER, d.toFixed(2));
pruefe('freie Sichtlinie: voller Abstand', freierAbstand(fuss, 0, 3.4, frei) === 3.4);

// --- Menüton (A-62 (3))
pruefe('menueton.json gegen das Schema', Menueton.safeParse(MENUETON).success);
const herkunft = readFileSync('assets/HERKUNFT.md', 'utf8');
for (const e of MENUE_TON_EREIGNISSE) for (const f of MENUETON.baender[e].dateien) {
  pruefe(`${e}: ${f} liegt und hat Herkunft`, existsSync(join('public', MENUETON.ordner, f)) && herkunft.includes(`${MENUETON.ordner}/${f}`));
}
{
  const zuletzt = {}; let wiederholt = 0, vorige = '';
  let z = 0.1; const zufall = () => (z = (z * 9301 + 49297) % 233280 / 233280);
  for (let i = 0; i < 200; i++) { const p = planeMenueton('reiter', zufall, zuletzt); if (p.datei === vorige) wiederholt++; vorige = p.datei;
    if (p.rate < 0.9 || p.rate > 1.1) pruefe('Rate in ±1 Halbton', false, String(p.rate)); }
  pruefe('Blättern: nie zweimal dieselbe Aufnahme hintereinander', wiederholt === 0, `${wiederholt}`);
}

// --- Titel (A-62 (6))
{
  const speicher = new Map<string, string>([[TITEL_MERKER, '1']]);
  const s = { getItem: (k: string) => speicher.get(k) ?? null, removeItem: (k: string) => { speicher.delete(k); } };
  pruefe('Merker aus „Zum Titel“: Titel', titelBeimStart('', s));
  pruefe('… nur einmal (nach dem nächsten Laden wieder ins Spiel)', !titelBeimStart('', s));
  pruefe('?titel=1: Titel', titelBeimStart('?titel=1', null));
  pruefe('ohne Merker und Adresse: kein Titel', !titelBeimStart('?kampf=wolf', null));
}

console.log(`\n${bestanden} bestanden, ${fehlgeschlagen} fehlgeschlagen`);
if (fehlgeschlagen) process.exit(1);
