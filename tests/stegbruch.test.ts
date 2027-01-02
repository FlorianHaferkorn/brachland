/** D1787: Der Steg am Flussvater: trägt, bricht vom Wasser zum Ufer in unter einer Sekunde, lässt niemanden hängen, treibt mit der gemeinsamen Strömung und steht nach einer Niederlage wieder. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1&wehrziel=1&flutkampf=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { welslager, leibsperren } = await import('../src/world/welslang.js');
const { baueSteg, brichSteg, raeumeSteg, stelleSteg, taktSteg } = await import('../src/world/stegbruch.js'), { FELDSTROM, FLUTPEGEL, PUMPSTROM, zugstaerke, anfangsstand, zieheFlutpegel } = await import('../src/world/flutpegel.js'), { PUMPMENGE, SOGSTAERKE } = await import('../src/world/flutkampf.js');
const { FLUTKAMPF_AN } = await import('../src/world/echt.js'), { grosseFassung } = await import('../src/spiel/regentenkampf.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt), feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const s = baueSteg(feld)!, P = feld.staubecken!.plan.steg!, S = feld.staubecken!.spiegel, ort = welslager(feld)!, mitte = [ort[0], ort[2]] as const, leib = leibsperren(ort), boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
assert(FLUTKAMPF_AN && s); const a = P.richtung * Math.PI / 180, am = (t: number, q = 0): [number, number] => [P.von[0] - Math.sin(a) * t + Math.cos(a) * q, P.von[1] - Math.cos(a) * t - Math.sin(a) * q];

// Ort: Ufer, flaches Wasser darunter, Ende in Reichweite des ersten Schlags.
assert(Math.abs(boden(...am(0)) - S) < .15, 'Der Anfang liegt nicht am Ufer'); for (let t = 0; t <= P.lang; t += .25) for (const q of [-.6, 0, .6]) assert(S - boden(...am(t, q)) < .7, `Unter dem Steg sind es bei ${t} m mehr als 0,7 m`);
const kampf = grosseFassung(JSON.parse(readFileSync('content/regentenkampf/flussvater.json', 'utf8'))), reich = kampf.schlaege.find(k => k.move === 'wehrschlag')!.reichweite, ende = am(P.lang); assert(Math.hypot(ende[0] - P.stoss[0], ende[1] - P.stoss[1]) < reich, 'Der Schlag erreicht das Ende nicht');
assert(s.bretter.length > 24 && s.stuecke.filter(p => p.art === 'brett').length === s.bretter.length * 2); assert(s.traegt(...am(3)) && !s.traegt(...am(3, .7)) && !s.traegt(...am(-.3)));

// Bruch: vom Wasser zum Ufer, in unter einer Sekunde.
assert(!taktSteg(s, .016, feld, mitte, leib)); brichSteg(s); const weg: number[] = []; for (let i = 0; i < 60; i++) { taktSteg(s, 1 / 60, feld, mitte, leib); for (let t = 0; t < 5; t++) if (weg[t] === undefined && !s.traegt(...am(P.lang * (t + .5) / 5))) weg[t] = s.uhr; }
assert(weg.length === 5 && weg.every((v, i) => v !== undefined && v < 1 && (i === 0 || v < weg[i - 1]!)), `Reihenfolge ${weg.map(v => v.toFixed(2))}`); assert(s.stuecke.every(p => p.da && p.bricht < 1));
// Nach einer halben Minute schwimmt alles flach am Spiegel oder liegt auf Grund; nichts steckt im Boden, nichts ist weit geflogen.
for (let i = 0; i < 60 * 25; i++) taktSteg(s, 1 / 60, feld, mitte, leib);
for (const p of s.stuecke) { const g = boden(p.x, p.z); assert(p.y > g - .01, `${p.art} steckt im Grund`); assert(p.y < Math.max(S, g + p.dick) + .03, `${p.art} schwebt ${(p.y - S).toFixed(2)} m über dem Spiegel`); assert(Math.abs(Math.sin(p.roll)) < .05 && Math.abs(Math.sin(p.kipp)) < .05); assert(Math.hypot(p.x - p.ruhe[0], p.z - p.ruhe[2]) < 5); }
assert(!taktSteg(s, 1 / 60, feld, mitte, leib), 'Ohne Strömung kommt das Holz zur Ruhe und kostet nichts mehr.');

// Sog: dieselbe Zahl wie `flutpegel.ts`; was schwimmt, rückt zum Durchlass und dringt nicht in den Leib.
PUMPSTROM[0] = PUMPMENGE; const st = anfangsstand(false), A = feld.staubecken!.plan.auslauf!; zieheFlutpegel(st, .1, false, A); assert.equal(FELDSTROM[1], PUMPMENGE); assert.equal(FLUTPEGEL[1], 0); assert(Math.abs(zugstaerke(FELDSTROM[1]!) - SOGSTAERKE) < 1e-6);
const fern = (p: { x: number; z: number }) => Math.hypot(p.x - mitte[0], p.z - mitte[1]), vorher = s.stuecke.map(fern); for (let i = 0; i < 60 * 60; i++) taktSteg(s, 1 / 60, feld, mitte, leib);
const naeher = s.stuecke.filter((p, i) => fern(p) < vorher[i]! - 1).length; assert(naeher > s.stuecke.length * .4, `Nur ${naeher} von ${s.stuecke.length} Stücken treiben mit`); for (const p of s.stuecke) for (const [x, z, r] of leib) assert(Math.hypot(p.x - x, p.z - z) > r - .1, 'Holz steckt im Leib');
// Sieg: Der Durchlass ist frei, was schwimmt, geht hindurch. Der Rest strandet auf der flachen Anlandung.
PUMPSTROM[0] = 0; FELDSTROM[1] = 50; for (let i = 0; i < 60 * 90; i++) taktSteg(s, 1 / 60, feld, mitte, []); const durch = s.stuecke.filter(p => !p.da).length; assert(durch > 5, `Nur ${durch} Stücke gehen durch`); for (const p of s.stuecke) if (p.da) assert(S - boden(p.x, p.z) < .35, 'Im tiefen Wasser bleibt nichts stehen');
FELDSTROM.fill(0);
// Niederlage: Er steht wieder. Geladener Sieg: nur Pfosten.
stelleSteg(s); assert(s.traegt(...am(3)) && s.stuecke.every(p => !p.da && p.x === p.ruhe[0] && p.y === p.ruhe[1] && p.roll === 0)); raeumeSteg(s); assert(!s.traegt(...am(3)) && s.stuecke.every(p => !p.da) && !taktSteg(s, .016, feld, mitte, leib)); assert.equal(s.pfosten.length, 8);
console.log(`stegbruch: trägt, bricht in ${Math.max(...weg).toFixed(2)} s vom Wasser zum Ufer, ${naeher} von ${s.stuecke.length} Stücken treiben in einer Minute mehr als 1 m zum Durchlass`);
// D1847 · Beide Wasserflächen kennen im Kampf jede Größe, die der Sog liest (bandmaterial.ts, SOG_GLSL).
const { ShaderLib } = await import('three'), { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
for (const see of [false, true]) {
  const m = baueWasserMaterial(false, false, 'band', null, see), sh = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(sh, null!);
  for (const name of ['flutschaum', 'schwarz', 'flutdecke']) if (new RegExp(`\\b${name}\\b`).test(sh.fragmentShader))
    assert.equal(sh.fragmentShader.match(new RegExp(`float (?:\\w+ = [^;,]+, )?${name} =`, 'g'))?.length, 1, `${name} auf ${see ? 'dem See' : 'dem Band'}`);
  m.dispose();
}
