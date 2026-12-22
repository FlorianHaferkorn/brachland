/** D792 — Nachgehen: die ganze Strecke Felsmulde → Bach, gehend, rennend, mit Halt und Umkehr. */
import { BEGLEITER, folge, neuerBegleiter } from '../src/spieler/begleiter.js';

let bestanden = 0, gescheitert = 0;
const pruefe = (name: string, gut: boolean, info = '') => {
  if (gut) bestanden++; else { gescheitert++; console.log(`✗ ${name} ${info}`); }
};
const DT = 1 / 60;
const MULDE: [number, number] = [-790, 594], BACH: [number, number] = [-62, 19];

/** Die Spielfigur läuft die Punkte mit `tempo` ab; `je` sieht jedes Bild. */
function laufe(tempo: number, punkte: [number, number][], pausen = false) {
  const s = { x: punkte[0][0], z: punkte[0][1] };
  const b = neuerBegleiter(s.x + 3, s.z);
  const spur: [number, number][] = [[s.x + 3, s.z], [s.x, s.z]];
  let weitester = 0, engster = Infinity, abseits = 0, stehtBeiHalt = true, t = 0, losgegangen = false;
  for (const [zx, zz] of punkte.slice(1)) {
    for (;;) {
      const d = Math.hypot(zx - s.x, zz - s.z);
      if (d < 0.01) break;
      const schritt = Math.min(d, tempo * DT);
      s.x += (zx - s.x) / d * schritt; s.z += (zz - s.z) / d * schritt;
      spur.push([s.x, s.z]);
      folge(b, s.x, s.z, DT); t += DT;
      const a = Math.hypot(s.x - b.x, s.z - b.z);
      if (b.tempo > 0) losgegangen = true;
      if (losgegangen) { weitester = Math.max(weitester, a); if (b.tempo > 0) engster = Math.min(engster, a); }
      // Erreichbar heisst hier: nie weiter als eine Spurweite neben dem Weg der Spielfigur.
      if (Math.round(t / DT) % 30 === 0) abseits = Math.max(abseits, Math.min(...spur.map(([x, z]) => Math.hypot(x - b.x, z - b.z))));
      // Alle 60 s bleibt sie 6 s stehen.
      if (pausen && t % 60 < DT) {
        for (let i = 0; i < 360; i++) folge(b, s.x, s.z, DT);
        const x = b.x, z = b.z;
        folge(b, s.x, s.z, DT);
        stehtBeiHalt &&= b.tempo === 0 && b.x === x && b.z === z;
      }
    }
  }
  // Am Ziel bleibt sie stehen; er schliesst auf.
  for (let i = 0; i < 300; i++) folge(b, s.x, s.z, DT);
  return { b, s, weitester, engster, abseits, stehtBeiHalt };
}

for (const [name, tempo] of [['gehend', 4.5], ['rennend', 11]] as const) {
  const r = laufe(tempo, [MULDE, [-500, 420], [-300, 200], BACH], true);
  const ab = Math.hypot(r.s.x - r.b.x, r.s.z - r.b.z);
  pruefe(`${name}: er kommt mit bis zum Bach`, ab <= BEGLEITER.weit + 0.5, `${ab.toFixed(1)}`);
  pruefe(`${name}: nie mehr als 20 m hinten`, r.weitester <= 20, `${r.weitester.toFixed(1)}`);
  pruefe(`${name}: drängt nie (nie näher als 12 m im Gehen)`, r.engster >= BEGLEITER.nah - 0.2, `${r.engster.toFixed(1)}`);
  pruefe(`${name}: bleibt auf dem Weg der Spielfigur`, r.abseits <= BEGLEITER.spur + 0.2, `${r.abseits.toFixed(2)}`);
  pruefe(`${name}: steht, wenn sie steht`, r.stehtBeiHalt);
}
// Umkehr: Sie geht 100 m, 60 m zurück, dann quer — er läuft den Umweg nicht nach.
{
  const r = laufe(4.5, [[0, 0], [100, 0], [40, 0], [40, 60]]);
  pruefe('nach der Umkehr kein Umweg', r.b.x < 60 && r.weitester <= 70, `x ${r.b.x.toFixed(1)} weit ${r.weitester.toFixed(1)}`);
  pruefe('und wieder im Abstand', Math.hypot(r.s.x - r.b.x, r.s.z - r.b.z) <= BEGLEITER.weit + 0.5);
}
// Steht sie neben ihm, rührt er sich nicht.
{
  const b = neuerBegleiter(0, 0);
  for (let i = 0; i < 300; i++) folge(b, 5, 0, DT);
  pruefe('neben ihm bleibt er stehen', b.x === 0 && b.z === 0 && b.tempo === 0);
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
