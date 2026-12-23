/** D792 — Nachgehen: die ganze Strecke Felsmulde → Bach, gehend, rennend, mit Halt und Umkehr. */
import { ANKUNFT, anmarsch, BEGLEITER, begleitschritt, folge, neuerBegleiter, type Begleitphase, type Begleitumstand } from '../src/spieler/begleiter.js';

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

{
  // D798: ganzer Weg mit Ankunft. Die Spielfigur geht zur Magd und bleibt dort; sein Platz liegt 14,6 m daneben.
  const PLATZ: [number, number] = [-58, 33];
  const ANWEG: [number, number][] = [[-90, 49], [-66, 48]];
  const u = (s: { x: number; z: number }, x: Partial<Begleitumstand> = {}): Begleitumstand =>
    ({ spieler: [s.x, s.z], ziel: BACH, platz: PLATZ, blick: 0.17, anweg: ANWEG, leute: () => [], sieht: () => true, ...x });
  for (const tempo of [4.2, 8.5]) {
    const s = { x: MULDE[0], z: MULDE[1] }, b = neuerBegleiter(s.x + 8, s.z + 4);
    let phase: Begleitphase = 'folgt', groessterSchritt = 0, t = 0; const folge3: string[] = ['folgt'];
    while (phase !== 'steht' && t < 600) {
      const dx = BACH[0] - s.x, dz = BACH[1] - s.z, d = Math.hypot(dx, dz), w = Math.min(d, tempo * DT);
      if (d > 0) { s.x += dx / d * w; s.z += dz / d * w; }
      const vx = b.x, vz = b.z, neu = begleitschritt(b, phase, u(s), DT);
      groessterSchritt = Math.max(groessterSchritt, Math.hypot(b.x - vx, b.z - vz));
      if (neu !== phase) folge3.push(neu); phase = neu; t += DT;
    }
    pruefe(`${tempo} m/s: folgt, geht zum Platz, steht`, folge3.join() === 'folgt,zumPlatz,steht' && b.x === PLATZ[0] && b.z === PLATZ[1], folge3.join());
    pruefe(`${tempo} m/s: springt nie`, groessterSchritt <= BEGLEITER.tempo * DT + 1e-6, groessterSchritt.toFixed(3));
  }
  const fern = { x: 100, z: 0 };
  const a = neuerBegleiter(0, 0);
  pruefe('verloren, aber im Bild: Er kommt weiter nach', begleitschritt(a, 'folgt', u(fern), DT) === 'folgt' && Math.hypot(a.x, a.z) < 1);
  pruefe('verloren und ausser Sicht: Er wartet am Bach', begleitschritt(a, 'folgt', u(fern, { sieht: () => false }), DT) === 'steht' && a.x === PLATZ[0]);
  const n = neuerBegleiter(0, 0);
  pruefe('ausser Sicht, aber nah: kein Sprung', begleitschritt(n, 'folgt', u({ x: ANKUNFT.verloren - 1, z: 0 }, { sieht: () => false }), DT) === 'folgt' && Math.hypot(n.x, n.z) < 1);
  const r = neuerBegleiter(0, 0);
  for (let i = 0; i < 120; i++) begleitschritt(r, 'folgt', u({ x: 40, z: 0 }, { ruht: true }), DT);
  pruefe('während sie kämpft, wartet er', r.x === 0 && r.z === 0 && r.tempo === 0);

  // D873: Sie steht bei der Magd und schaut auf seinen Platz, er ist verloren gegangen. Früher sprang er dann nie.
  const beiIhr = { x: BACH[0], z: BACH[1] }, v = neuerBegleiter(-300, 300);
  let phase = begleitschritt(v, 'folgt', u(beiIhr, { sieht: (x, z) => x === PLATZ[0] && z === PLATZ[1] }), DT), t = DT;
  pruefe('verloren, sein Platz im Bild: Er kommt am Anfang des letzten Wegs herein', phase === 'zumPlatz' && Math.hypot(v.x - ANWEG[0][0], v.z - ANWEG[0][1]) < 1, `${v.x} ${v.z}`);
  while (phase !== 'steht' && t < 60) { phase = begleitschritt(v, phase, u(beiIhr), DT); t += DT; }
  pruefe('und ist nach höchstens 25 s da', phase === 'steht' && t < 25, t.toFixed(1));
  // Selbst wenn alles im Bild ist, kommt er an, nur zu Fuss.
  const z = neuerBegleiter(-300, 300);
  for (phase = 'folgt', t = 0; phase !== 'steht' && t < 90; t += DT) phase = begleitschritt(z, phase, u(beiIhr), DT);
  pruefe('immer im Bild: Er kommt gelaufen, sie hängt nicht fest', phase === 'steht' && t < 60, t.toFixed(1));

  const imWeg = anmarsch({ x: -90, z: 60 }, u(beiIhr, { leute: () => [[-66, 39.75]] }));
  pruefe('steht jemand auf dem kurzen Weg, geht er aussen herum', imWeg.length === 2 && imWeg[0][0] === ANWEG[1][0], JSON.stringify(imWeg));
  pruefe('ist frei, geht er gerade', anmarsch({ x: -90, z: 60 }, u(beiIhr)).length === 1);
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
