/** D1786: die kleine Hütte am Wehr (`?flut=1&wehrziel=1`): ersetzt das amtliche Haus nur mit Schalter, steht dicht am Pfeiler, bleibt über Wasser, versperrt keinen Weg; Aufschriften aus den Daten. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PerspectiveCamera, Vector3, type BufferGeometry } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt, imPolygon } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { baueWehr } = await import('../src/world/wehrbau.js'), { baueWehrziel } = await import('../src/world/wehrziel.js');
const { baueWehrhuette, huettenplatz, raeumeHuette } = await import('../src/world/wehrhuette.js'), { meldungen, schreibbar, wehrtexte } = await import('../src/world/wehrschilder.js'), { treibholz, treibholzSperren, treibbahn } = await import('../src/world/treibholz.js'), { welslager, WELSFELD, leibsperren } = await import('../src/world/welslang.js');
const { ersetzteGebaeude } = await import('../src/world/hofbau.js'), { baueKollision } = await import('../src/spieler/kollision.js'), { GEHEN_MAX_GRAD } = await import('../src/spieler/klettern.js'), { FLUTPEGEL } = await import('../src/world/flutpegel.js'), { schieberhausKoerper } = await import('../src/world/schieberhaus.js');
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8')), region = lies('content/regions/oental.json'), welt = entpackeWelt(lies('public/world/oental.json').welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, W = becken.plan.wehr!, H = W.ziel!.huette!, X = becken.plan.damm.linie[0]![0], huette = baueWehrhuette(feld)!, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const teile = ['beton', 'stahl', 'putz', 'dach', 'teile', 'glas', 'schilder', 'anzeige'] as const, huelle = (g: BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const umriss = schieberhausKoerper(welt.gebaeude[H.gebaeude]!.punkte)!.grundriss.map(([lat, lon]) => { const [sued, west, nord, ost] = welt.bbox; return [((lon! - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat!) / (nord - sued) - .5) * feld.tiefeMeter] as [number, number]; });

test('Nur mit Schalter: Das amtliche Haus weicht der Hütte, sonst steht es wie bisher', () => {
  assert(schieberhausKoerper(welt.gebaeude[H.gebaeude]!.punkte), 'Index zeigt nicht auf das Schieberhaus'); assert(ersetzteGebaeude('oental').has(H.gebaeude)); assert(!ersetzteGebaeude('fahlmoos').has(H.gebaeude));
  const ohne = (q: string) => spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `globalThis.location=new URL('http://localhost/?region=oental&weltlook=1${q}');const m=await import('./src/world/hofbau.ts');console.log((m.default??m).ersetzteGebaeude('oental').has(${H.gebaeude}))`], { encoding: 'utf8' }).stdout.trim();
  assert.deepEqual(['', '&flut=1', '&flut=1&welslang=1'].map(ohne), ['false', 'false', 'false']);
});

test('Die Hütte steht im Boden, schliesst am Pfeiler an und lässt das Nordfeld frei', () => {
  const nordfeld = Math.min(...W.felder), pfeiler = nordfeld - W.weite / 2 - W.pfeiler; let zahl = 0;
  for (const t of teile) { const g = huette[t], b = huelle(g), p = g.getAttribute('position'); zahl += p.count / 3; assert(b.max.z <= pfeiler + .01, `${t} ragt in den Pfeiler: ${b.max.z}`); for (const v of p.array) assert(Number.isFinite(v), t); }
  assert(zahl < 1600, `${zahl} Dreiecke`);
  // Der Kampfplatz zum See wird nur grösser: Seeseitig liegt jeder neue Körper auf dem Grund des alten Hauses.
  for (const { ring } of huette.koerper) for (const [x, z] of ring) if (x < X) assert(imPolygon([x, z], umriss), `${x.toFixed(1)}/${z.toFixed(1)} ausserhalb des alten Hauses`);
  for (let z = H.nord + .1; z < pfeiler; z += .4) for (const ab of [H.vorn, H.hinten]) assert(boden(X + ab, z) > Math.min(huelle(huette.putz).min.y, huelle(huette.beton).min.y), `Luft unter der Wand bei z ${z}`);
});

test('Tür, Fenster und Schilder liegen über dem Hochwasser und frei nebeneinander', () => {
  assert(H.boden > .1 && H.tuer.unten >= H.boden && H.fenster.unten > .5 && H.tuer.hoch >= 1.95 && H.tuer.unten + H.tuer.hoch < H.traufe);
  const reihe = [H.fenster, H.tuer, H.tafel].map(o => [o.z - o.breit / 2, o.z + o.breit / 2] as const); for (let i = 1; i < reihe.length; i++) assert(reihe[i]![0] > reihe[i - 1]![1] + .02, `Stück ${i} überlappt`);
  assert(H.zaehlung.z === H.tafel.z && H.tafel.y - H.tafel.hoch / 2 - H.zaehlung.y - H.zaehlung.hoch / 2 > .02, 'Die Fischzählung hängt nicht unter der Tafel'); assert(H.zaehlung.y - H.zaehlung.hoch / 2 > H.podest.oben + .6);
  assert(reihe[0]![0] > H.nord + H.wand && reihe.at(-1)![1] < Math.min(...W.felder) - W.weite / 2 - W.pfeiler); assert(Math.abs(H.welle.y - H.boden - 1.55) < .15, 'Welle nicht in Augenhöhe'); assert(H.welle.breit < .22);
  // Abgang: 1,5 × 0,8 m an der Nordwand bleiben frei, das Pult mit der Anzeige steht nicht darauf.
  const A = H.abgang; assert(A.lang >= 1.5 && A.breit >= .8 && A.nord >= H.nord + H.wand && A.nord - H.nord - H.wand < .1 && A.ab > H.vorn + H.wand && A.ab + A.lang < H.hinten - H.wand);
  const p = huette.teile.getAttribute('position'), S = becken.spiegel; for (let i = 0; i < p.count; i++) { const ab = p.getX(i) - X, y = p.getY(i) - S, z = p.getZ(i); assert(!(ab > A.ab && ab < A.ab + A.lang && z > A.nord && z < A.nord + A.breit && y > H.boden - .3 && y < H.boden + 2), 'Etwas steht auf dem Abgang'); }
  // Nur das Podest schaut aus dem Hochwasser, die nächste Stufe liegt darunter.
  assert(H.podest.oben > 0 && H.podest.oben < H.boden && H.podest.oben - H.podest.stufe < 0);
  // Baumasse der Aussentreppe (D1810, Richtwert kleines Wohnhaus) und Geländer, wo es über .5 m hinuntergeht.
  const { stufe, auftritt, tief, gelaender } = H.podest; assert(stufe >= .14 && stufe <= .20 && auftritt >= .23 && auftritt <= .37 && tief - .15 >= .8 && gelaender >= .9); assert(2 * stufe + auftritt >= .59 && 2 * stufe + auftritt <= .65, 'Schrittmass');
  const st = huette.stahl.getAttribute('position'), seekante = X + H.vorn - tief + .1; let hoch = -9, nord = 1e9; for (let i = 0; i < st.count; i++) if (Math.abs(st.getX(i) - seekante) < .04) { hoch = Math.max(hoch, st.getY(i) - S - H.podest.oben); nord = Math.min(nord, st.getZ(i)); }
  assert(hoch >= gelaender - .01 && nord < H.tuer.z - .65 - auftritt * 8, 'Geländer reicht nicht bis zum Fuss');
});

/** Begehbar in Meterzellen mit dem Kollisionsfeld des Spiels. `schwimmen`: tiefes Wasser zählt mit. */
function erreichbar(start: readonly [number, number], schwimmen: boolean, ziele: readonly (readonly [string, number, number, number])[]) {
  const X0 = 900, Z0 = 760, NX = 300, NZ = 260, M = Math.tan(GEHEN_MAX_GRAD * Math.PI / 180), nr = (x: number, z: number) => Math.round(z - Z0) * NX + Math.round(x - X0), frei = new Int8Array(NX * NZ), h = new Float32Array(NX * NZ).fill(NaN);
  const offen = (c: number) => { if (!frei[c]) { const x = X0 + c % NX, z = Z0 + Math.floor(c / NX), [a, b] = kollision.schiebeRaus(x, z, boden(x, z)); h[c] = boden(x, z); frei[c] = Math.hypot(a - x, b - z) < .05 && (schwimmen || feld.wasserTiefe(x, z) <= 1.2) ? 1 : -1; } return frei[c] === 1; };
  const da = new Uint8Array(NX * NZ), q = [nr(...start)]; assert(offen(q[0]!), `Start ${start} gesperrt`); da[q[0]!] = 1;
  for (let k = 0; k < q.length; k++) { const c = q[k]!, i = c % NX, j = (c - i) / NX; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const u = i + a, v = j + b, n = v * NX + u; if (u < 0 || v < 0 || u >= NX || v >= NZ || da[n] || !offen(n)) continue; const nass = schwimmen && feld.wasserTiefe(X0 + u, Z0 + v) > 1.2; if (!nass && h[n]! - h[c]! > M && !(schwimmen && feld.wasserTiefe(X0 + i, Z0 + j) > .3)) continue; da[n] = 1; q.push(n); } }
  for (const [name, x, z, r] of ziele) { let nah = Infinity; for (let i = Math.floor(x - r); i <= x + r; i++) for (let j = Math.floor(z - r); j <= z + r; j++) if (da[nr(i, j)]) nah = Math.min(nah, Math.hypot(i - x, j - z)); assert(nah <= r, `${name} von ${start} aus nicht erreichbar (${nah})`); }
}
const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, undefined, false, [], new Map([[H.gebaeude, huette.koerper]]));
kollision.ergaenze(treibholzSperren(feld, raeumeHuette(feld, treibholz(feld, WELSFELD)))); kollision.ergaenze(baueWehrziel(feld)!.sperren); kollision.ergaenze(leibsperren(welslager(feld)!));
const SUED = [1038, 908] as const, NORD = [1040, 800] as const, TUER: readonly [string, number, number, number] = ['Hüttentür', X + H.vorn - 1.4, H.tuer.z, 1.6];

test('Gehwelt des Spiels: Fund trocken, Tafel und Tür vor dem Sieg schwimmend über die Stufen, danach zu Fuss', async () => {
  // Eigener Prozess: Die Probe setzt die Adresse vor dem ersten Weltmodul.
  const aus = spawnSync(process.execPath, ['--import', 'tsx', 'tools/mess/wehrwege.ts', '--json'], { encoding: 'utf8' }); assert.equal(aus.status, 0, aus.stderr);
  const wege = JSON.parse(aus.stdout) as { zeit: string; start: string; ziel: string; art: string; geschwommen?: number; hakt?: string }[], gut = (zeit: string, ziel: string, art: string) => wege.filter(g => g.zeit === zeit && g.ziel === ziel && g.art === art && !g.hakt).map(g => g.start);
  for (const zeit of ['vor dem Sieg', 'nach dem Sieg']) assert.deepEqual(gut(zeit, 'Fund stauwehr', 'zu Fuss'), ['Lehrstart', 'Südufer', 'Nordufer'], zeit);
  assert.deepEqual(gut('vor dem Sieg', 'Tafel und Tür', 'schwimmend'), ['Fund', 'Südufer', 'Nordufer']); assert.deepEqual(gut('nach dem Sieg', 'Tafel und Tür', 'zu Fuss'), ['Fund', 'Südufer', 'Nordufer']);
  assert(wege.find(g => g.zeit === 'vor dem Sieg' && g.start === 'Nordufer' && g.art === 'schwimmend')!.geschwommen! < 15);
});

test('Der Fund „stauwehr“ ist von beiden Wegen aus trocken erreichbar, die Tür bei Flut schwimmend', () => {
  const fund: readonly [string, number, number, number] = ['Fund', ...(becken.plan.fund as [number, number]), 1];
  for (const start of [SUED, NORD]) { erreichbar(start, false, [fund, ['Weg West', 930, 940, 1], ['Schuppen', 1105, 815, 1]]); erreichbar(start, true, [fund, TUER]); }
});

test('Nach dem Auslaufen kommt man zu Fuss bis an die Treppe', () => {
  FLUTPEGEL[1] = becken.plan.auslauf!.tiefe; try { for (const start of [SUED, NORD]) erreichbar(start, false, [['Treppe', X + H.vorn - H.podest.tief - .8, H.tuer.z - 2.6, 1.6]]); } finally { FLUTPEGEL.fill(0); }
});

test('Kein Uferholz in der Hütte und auf der Treppe', () => {
  const gesperrt = huettenplatz(feld)!, H1 = X + H.vorn - H.podest.tief; assert(gesperrt(X, H.tuer.z) && gesperrt(H1, H.tuer.z - 2) && !gesperrt(X, H.nord - 2) && !gesperrt(X + H.hinten + 2, H.tuer.z));
});

test('Vor der Seeseite treibt nichts: kein Stamm liegt dort oder fährt irgendwann vorn durch das Seebild', () => {
  const frei = W.ziel!.umgebung.treibgut, holz = raeumeHuette(feld, treibholz(feld, WELSFELD, true)), staemme = holz.filter(h => h.schwimmt && (h.art === 'bruch' || h.art === 'moder'));
  assert(staemme.some(h => h.weg), 'anderswo treibt weiter Holz');
  // Seekamera des Zielbilds; „vorn“ ist das untere Viertel der linken Bildhälfte, näher als 10 m.
  const k = [1063.07, 48.7, 863.5], z = [1082.21, 45.95, 858.39], v = z.map((q, i) => q - k[i]!), l = Math.hypot(...v), f = v.map(q => q / l), rl = Math.hypot(f[2]!, f[0]!), r = [-f[2]! / rl, 0, f[0]! / rl];
  const u = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!], t = Math.tan(22.5 * Math.PI / 180), in3 = (p: number[], e: number[]) => p.reduce((s, q, i) => s + (q - k[i]!) * e[i]!, 0);
  for (const h of staemme) {
    const dx = (h.b[0] - h.a[0]) / 2, dz = (h.b[2] - h.a[2]) / 2, bahn = h.weg ? treibbahn(h.weg, dx, dz, 200) : [[h.a[0], h.a[2], h.b[0], h.b[2]] as const];
    for (const [ax, az, bx, bz] of bahn) {
      const quer: number[] = [];
      for (let i = 0; i <= 16; i++) { const p = [ax + (bx - ax) * i / 16, becken.spiegel, az + (bz - az) * i / 16], d = in3(p, f); if (d < .5 || d > 10) continue;
        const px = in3(p, r) / d / t, py = in3(p, u) / d / t; if (py < -.47 && py > -1 && px < .08 && px > -16 / 9) quer.push(px); }
      // Ein Ende in der Bildecke stört nicht; quer vor der Kamera heisst: breiter als ein Achtel der Bildhöhe.
      assert(!quer.length || Math.max(...quer) - Math.min(...quer) < .25, `Stamm quer vorn im Bild bei ${((ax + bx) / 2).toFixed(1)} / ${((az + bz) / 2).toFixed(1)}`);
    }
    if (!h.weg) assert(Math.hypot((h.a[0] + h.b[0]) / 2 - frei.ort[0], (h.a[2] + h.b[2]) / 2 - frei.ort[1]) >= frei.radius);
  }
});

test('Trefferkörper: Wände dicht, vor der Hütte frei, ohne Schalter das alte Haus', () => {
  const mitte = (H.nord + H.tuer.z) / 2, drin = (k: typeof kollision, x: number, z: number) => { const [a, b] = k.schiebeRaus(x, z, boden(x, z)); return Math.hypot(a - x, b - z) > .05; };
  assert(drin(kollision, X, mitte)); assert(drin(kollision, X + H.hinten + .2, mitte)); assert(!drin(kollision, X + H.hinten + .6, mitte)); assert(!drin(kollision, X + H.vorn - H.podest.tief - .5, H.tuer.z));
  const alt = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []); assert(drin(alt, X + 5, 852), 'altes Haus fehlt'); assert(!drin(kollision, X + 5, 852), 'altes Haus sperrt noch');
  assert.deepEqual(baueWehrziel(feld)!.sperren, baueWehr(feld)!.sperren);
});

test('Aufschriften stehen Wort für Wort in den Daten', () => {
  const text = lies('content/fragmente/stauwehr.json').text as string, t = wehrtexte(text), o = lies('content/regenten/flussvater.json').ortstexte;
  assert.equal(t.zaehlung.length, 4); for (const z of [...t.tafel, ...t.zaehlung]) assert(text.includes(z), z); assert(t.zaehlung.every(schreibbar), 'Handschrift kennt ein Zeichen nicht'); assert.equal(t.tafel.join(' '), 'NOTFALLPROTOKOLL. BESTAND SICHERN, BIS PERSONAL EINTRIFFT. DAUER: SIEHE STAMMKARTE.');
  assert.deepEqual(meldungen(o.sieg), ['BESTAND 0 KG', 'PERSONAL ERWARTET']); assert.deepEqual(meldungen(o.heilung), ['ANWESEND 1']); assert.deepEqual(meldungen(o.begegnung), []);
});

test('D1847: Gitter und Putzkante liegen in der Talansicht',()=>{
  const kamera = new PerspectiveCamera(55,16/9,.05,2500);
  kamera.position.set(1102.5,46.6,860.2); kamera.lookAt(1090.7,45.9,858.7); kamera.updateMatrixWorld();
  const o = H.hinterfenster;
  for (const z of [o.z-o.breit/2,o.z+o.breit/2]) {
    const p = new Vector3(X+H.hinten,becken.spiegel+o.unten,z).project(kamera);
    assert(p.x>.75 && p.x<1 && Math.abs(p.y)<1);
  }
  const pos = huette.putz.getAttribute('position'), ab = huette.putz.getAttribute('bruch');
  let ziegel=0;
  for(let i=0;i<pos.count;i++) if (ab.getX(i)<0) {
    assert(Math.abs(pos.getX(i)-X-H.hinten+.02)<.001); ziegel++;
  }
  assert(ziegel>=18);
});
