/** D792 — Nachgehen: die ganze Strecke Felsmulde → Bach, gehend, rennend, mit Halt und Umkehr. */
import { ANKUNFT, anmarsch, BEGLEITER, begleitschritt, folge, neuerBegleiter, umweg, type Begleitphase, type Begleitumstand } from '../src/spieler/begleiter.js';
import { RENNEN } from '../src/spieler/tempo.js';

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

for (const [name, tempo] of [['gehend', 4.5], ['rennend', RENNEN]] as const) {
  const r = laufe(tempo, [MULDE, [-500, 420], [-300, 200], BACH], true);
  const ab = Math.hypot(r.s.x - r.b.x, r.s.z - r.b.z);
  pruefe(`${name}: er kommt mit bis zum Bach`, ab <= BEGLEITER.weit + 0.5, `${ab.toFixed(1)}`);
  pruefe(`${name}: nie mehr als 20 m hinten`, r.weitester <= 20, `${r.weitester.toFixed(1)}`);
  pruefe(`${name}: drängt nie (nie näher als 12 m im Gehen)`, r.engster >= BEGLEITER.halt - 0.2, `${r.engster.toFixed(1)}`);
  pruefe(`${name}: bleibt auf dem Weg der Spielfigur`, r.abseits <= BEGLEITER.spur + 0.2, `${r.abseits.toFixed(2)}`);
  pruefe(`${name}: steht, wenn sie steht`, r.stehtBeiHalt);
}
// Umkehr: Sie geht 100 m, 60 m zurück, dann quer — er läuft den Umweg nicht nach.
{
  const r = laufe(4.5, [[0, 0], [100, 0], [40, 0], [40, 60]]);
  pruefe('nach der Umkehr kein Umweg', r.b.x < 60 && r.weitester <= 70, `x ${r.b.x.toFixed(1)} weit ${r.weitester.toFixed(1)}`);
  pruefe('und wieder im Abstand', Math.hypot(r.s.x - r.b.x, r.s.z - r.b.z) <= BEGLEITER.weit + 0.5);
}
// D856: Kein Ruck und keine Wende in einem Bild, auch bei Ecken, Halt, Umkehr und auf dem Weg zum Platz.
{
  const s = { x: 0, z: 0 }, b = neuerBegleiter(0, 6); let phase: Begleitphase = 'folgt', ruck = 0, dreht = 0, quer = 0, welle = 0, flieh = 0;
  const weg: [number, number, number][] = [[14, 1.4, 0], [12, 4.2, 20], [12, RENNEN, 20], [8, RENNEN, 110], [5, 0, 110], [14, RENNEN, 290], [5, 0, 290], [30, 0, -1]];
  for (const [dauer, v, grad] of weg) for (let i = 0; i < dauer / DT; i++) {
    const g = grad * Math.PI / 180, vor = { ...b };
    if (grad >= 0) { s.x -= Math.sin(g) * v * DT; s.z -= Math.cos(g) * v * DT; folge(b, s.x, s.z, DT); }
    else phase = begleitschritt(b, phase, { spieler: [s.x, s.z], ziel: [s.x, s.z], platz: [s.x + 6, s.z], blick: -1.83, anweg: [], leute: () => [], sieht: () => true }, DT);
    const d = Math.hypot(b.x - vor.x, b.z - vor.z), ab = b.blick - vor.blick, schief = Math.atan2(vor.x - b.x, vor.z - b.z) - b.blick;
    ruck = Math.max(ruck, Math.abs(b.tempo - vor.tempo) / DT); dreht = Math.max(dreht, Math.abs(Math.atan2(Math.sin(ab), Math.cos(ab))) / DT);
    flieh = Math.max(flieh, Math.abs(Math.atan2(Math.sin(ab), Math.cos(ab))) / DT * d / DT);
    if (d > 0.01) quer = Math.max(quer, Math.abs(Math.atan2(Math.sin(schief), Math.cos(schief))));
    // Gleichmässiges Gehen der Figur, gleichmässiges Tempo des Tiers (die letzten zwei Sekunden der ersten Strecken).
    if (v > 0 && grad < 100 && i * DT > dauer - 2) welle = Math.max(welle, Math.abs(b.tempo - v));
  }
  pruefe('läuft an und bremst wie ein Tier', ruck <= BEGLEITER.bremse + 0.01, `${ruck.toFixed(1)} m/s²`);
  pruefe('wendet nicht in einem Bild', dreht <= BEGLEITER.dreht + 0.01, `${dreht.toFixed(1)} rad/s`);
  pruefe('D963: Fliehkraft in der Kurve bleibt unter 1,7 g', flieh < 17, `${flieh.toFixed(1)} m/s²`);
  pruefe('läuft nie quer oder rückwärts', quer < 1.2, `${(quer * 57.3).toFixed(0)}°`);
  pruefe('hält ihr Tempo ohne Wellen', welle < 0.1, `${welle.toFixed(2)} m/s`);
  pruefe('kommt am Platz an und schaut, wohin er soll', phase === 'steht' && b.tempo === 0, phase);
}
// Steht sie neben ihm, rührt er sich nicht.
{
  const b = neuerBegleiter(0, 0);
  for (let i = 0; i < 300; i++) folge(b, 5, 0, DT);
  pruefe('neben ihm bleibt er stehen', b.x === 0 && b.z === 0 && b.tempo === 0);
}

// Auch bei Rucklern (0,1 s je Bild): bleibt dran, läuft nicht auf, verlässt die Spur kaum. Neben der Spur ist das Gelände ungeprüft.
for (const dt of [DT, 0.1]) for (const v of [4.2, RENNEN]) {
  const ecken: [number, number][] = [[0, 0], [0, -60], [25, -60], [25, -100], [-10, -120], [-10, -200]];
  const spur: [number, number][] = [[0, 13]], s = { x: 0, z: 0 }, b = neuerBegleiter(0, 13);
  let neben = 0, nah = Infinity, weit = 0;
  const pruefeLage = () => {
    let d = Infinity;
    for (let i = 1; i < spur.length; i++) {
      const [ax, az] = spur[i - 1], [cx, cz] = spur[i], q = (cx - ax) ** 2 + (cz - az) ** 2 || 1;
      const u = Math.min(1, Math.max(0, ((b.x - ax) * (cx - ax) + (b.z - az) * (cz - az)) / q));
      d = Math.min(d, Math.hypot(b.x - ax - (cx - ax) * u, b.z - az - (cz - az) * u));
    }
    neben = Math.max(neben, d); nah = Math.min(nah, Math.hypot(s.x - b.x, s.z - b.z)); weit = Math.max(weit, Math.hypot(s.x - b.x, s.z - b.z));
  };
  for (const [ex, ez] of ecken.slice(1)) while (Math.hypot(ex - s.x, ez - s.z) > 1e-6) {
    const d = Math.hypot(ex - s.x, ez - s.z), w = Math.min(d, v * dt);
    s.x += (ex - s.x) / d * w; s.z += (ez - s.z) / d * w; spur.push([s.x, s.z]); folge(b, s.x, s.z, dt); pruefeLage();
  }
  for (let t = 0; t < 8; t += dt) { folge(b, s.x, s.z, dt); pruefeLage(); }
  const name = `${v} m/s, Bild ${(dt * 1000).toFixed(0)} ms`;
  pruefe(`${name}: bleibt auf der Spur`, neben < 0.5, `${neben.toFixed(2)} m`);
  pruefe(`${name}: Abstand 11,5 bis 22 m`, nah > 11.5 && weit < 22, `${nah.toFixed(1)}–${weit.toFixed(1)}`);
  // Sie kämpft: Er bremst aus vollem Lauf und läuft dabei nicht auf sie auf.
  const c = neuerBegleiter(0, 40); let q = 0, naechst = Infinity;
  for (let t = 0; t < 6; t += dt) { q -= v * dt; folge(c, 0, q, dt); }
  for (let t = 0; t < 4; t += dt) { begleitschritt(c, 'folgt', { spieler: [0, q], ziel: [0, -900], platz: [5, -905], blick: 0, anweg: [], leute: () => [], sieht: () => true, ruht: true }, dt); naechst = Math.min(naechst, Math.hypot(c.x, c.z - q)); }
  pruefe(`${name}: hält an, wenn sie kämpft`, c.tempo === 0 && naechst > 11.5, naechst.toFixed(1));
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

// D1044: Nach dem Kampf steht er manchmal hinter der Stützmauer. Früher lief er geradeaus hindurch.
{
  // Eine Mauer aus Säulen bei x = 0, z -6 bis 4; `eng` wie `schiebeRaus` im Spiel.
  const mauer = Array.from({ length: 21 }, (_, i) => [0, -6 + i * 0.5]), eng = (x: number, z: number) => Math.max(0, ...mauer.map(([a, b]) => 0.75 - Math.hypot(x - a, z - b)));
  /** Sie geht von (-4, 0) weg, oder erst auf ihrer Seite entlang und um das kurze Ende zu ihm herum und zurück. */
  const fahrt = (weg: [number, number][], mit: boolean) => {
    const b = neuerBegleiter(4, 0); let tief = 0, [sx, sz] = weg[0];
    for (const [zx, zz] of weg.slice(1)) for (let d = Infinity; d > 0.08;) {
      d = Math.hypot(zx - sx, zz - sz); const s = Math.min(1, 4.2 * DT / (d || 1)); sx += (zx - sx) * s; sz += (zz - sz) * s;
      folge(b, sx, sz, DT, mit ? eng : undefined); tief = Math.max(tief, eng(b.x, b.z));
    }
    for (let i = 0; i < 900; i++) { folge(b, sx, sz, DT, mit ? eng : undefined); tief = Math.max(tief, eng(b.x, b.z)); }
    return { tief, ab: Math.hypot(b.x - sx, b.z - sz) };
  };
  const fort: [number, number][] = [[-4, 0], [-40, 0]], herum: [number, number][] = [[-1.2, 0], [-1.2, 6], [1.2, 6], [1.2, 0], [1.2, 6], [-1.2, 6], [-40, 6]];
  pruefe('Gegenprobe: ohne Abfrage geht er durch die Mauer', fahrt(fort, false).tief > 0.5);
  for (const [name, weg] of [['geradeaus fort', fort], ['um das Ende herum', herum]] as const) {
    const f = fahrt(weg, true);
    pruefe(`${name}: Er geht aussen herum und kommt an`, f.tief <= 0.16 && f.ab < BEGLEITER.weit + 0.1, `${f.tief.toFixed(2)} m tief, ${f.ab.toFixed(1)} m weit`);
  }
  const u = umweg(4, 0, -4, 0, eng)!;
  pruefe('und nimmt das nähere Ende', Math.max(...u.map(([, z]) => z)) > 4 && Math.min(...u.map(([, z]) => z)) > -1, JSON.stringify(u));
  pruefe('ist er eingeschlossen, bleibt es beim geraden Weg', umweg(0, 0, 30, 0, (x, z) => Math.abs(Math.hypot(x, z) - 5) < 1 ? 1 : 0) === null);
}

console.log(`${bestanden} bestanden, ${gescheitert} fehlgeschlagen`);
if (gescheitert) process.exit(1);
