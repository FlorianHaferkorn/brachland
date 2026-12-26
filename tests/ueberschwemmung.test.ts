/** D1366: Die Überschwemmung am Wehr (`?flut=1`, Rohfassung): Fläche, Tier als Pfropf im Verhau, erreichbares Ufer, freie Wege, trübes Wasser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { riegelholz } = await import('../src/world/riegelholz.js');
const { wehrlager, wehrhoehe, TIEFGANG, WELSGROESSE } = await import('../src/world/wehrlager.js'), { GEHEN_MAX_GRAD } = await import('../src/spieler/klettern.js'), { FLUT_AN } = await import('../src/world/echt.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, plan = becken.plan, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const lager = wehrlager(boden, 1072.17, 870.52, 6, becken.einlass, WELSGROESSE), sn = Math.sin(lager.drehung), cs = Math.cos(lager.drehung);
const am = (x: number, z: number): [number, number] => [lager.x + x * cs + z * sn, lager.z - x * sn + z * cs];

test('Schalter: `?flut=1` hebt den Pegel', () => { assert(FLUT_AN); assert(S > 46, `Spiegel ${S}`); });

test('Der Talboden steht unter Wasser, nicht nur das Bachbett', () => {
  let flaeche = 0, wiese = 0; for (let x = 920; x < 1095; x++) for (let z = 805; z < 985; z++) { const t = becken.tiefe(x + .5, z + .5) ?? 0; if (t > .02) flaeche++; if (t > .1 && t < 1.35) wiese++; }
  assert(flaeche > 5000, `${flaeche} m² Wasser`); assert(wiese > 3000, `${wiese} m² bis Hüfthöhe`);
});

test('Der Flussvater schwimmt und steckt als Pfropf vor dem Riegel', () => {
  for (let z = -6; z <= 2; z++) for (const x of [-1.2, 0, 1.2]) { const [a, b] = am(x, z); assert(S - boden(a, b) > TIEFGANG.gross.auflage - TIEFGANG.gross.schwimmt + .2, `${x}/${z}: ${(S - boden(a, b)).toFixed(2)} m`); }
  assert(Math.abs(wehrhoehe(boden(lager.x, lager.z), S, TIEFGANG.gross) - S - TIEFGANG.gross.schwimmt) < 1e-9);
  const [hx] = am(0, 6); assert(Math.abs(hx - plan.damm.linie[0][0]) < 7, `Heck ${Math.abs(hx - plan.damm.linie[0][0]).toFixed(1)} m vor dem Riegel`);
});

test('Verhau: überragt das Wasser, lässt den Platz des Tiers frei', () => {
  const g = riegelholz(feld), hoch = g.flatMap(q => q.teile.map(t => t.matrix.elements)).filter(e => Math.abs(e[12] - plan.damm.linie[0][0]) < 6).map(e => e[13] - S);
  assert(hoch.filter(y => y > 1).length > 60, 'zu wenig Holz über dem Wasser'); assert(Math.max(...hoch) < 6);
  for (const q of g) for (const { matrix: { elements: e } } of q.teile) { const dx = e[12] - lager.x, dz = e[14] - lager.z, a = dx * cs - dz * sn, l = dx * sn + dz * cs; assert(!(Math.abs(a) < 1.2 && l > -6 && l < 2 && e[13] > S - .3), `Holz im Tier bei ${a.toFixed(1)}/${l.toFixed(1)}`); }
});

test('Ufer und Wege: Fundstück trocken, an das Tier und auf beide Seiten kommt man zu Fuss', () => {
  const [fx, fz] = plan.fund; assert((becken.tiefe(fx, fz) ?? 0) === 0, 'Fundstück im Wasser');
  const X = 900, Z = 760, NX = 300, NZ = 260, h = new Float32Array(NX * NZ), t = new Float32Array(NX * NZ), M = Math.tan(GEHEN_MAX_GRAD * Math.PI / 180), nr = (x: number, z: number) => Math.round(z - Z) * NX + Math.round(x - X);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { h[j * NX + i] = boden(X + i, Z + j); t[j * NX + i] = feld.wasserTiefe(X + i, Z + j); }
  const da = new Uint8Array(NX * NZ), q = [nr(1140, 884)]; da[q[0]] = 1;
  for (let k = 0; k < q.length; k++) { const c = q[k], i = c % NX, j = (c - i) / NX; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, n = v * NX + u; if (u < 0 || v < 0 || u >= NX || v >= NZ || da[n] || t[n] > 1.2 || h[n] - h[c] > M) continue; da[n] = 1; q.push(n); } }
  for (const [name, x, z] of [['Fund', fx, fz], ['Weg Süd', 1038, 908], ['Weg West', 930, 940], ['Wiese Nord', 1040, 800], ['Schuppen', 1105, 815]] as const) assert(da[nr(x, z)], `${name} nicht erreichbar`);
  let nah = Infinity; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (da[j * NX + i]) for (let l = -6; l <= 2; l++) { const [a, b] = am(0, l); nah = Math.min(nah, Math.hypot(X + i - a, Z + j - b)); }
  assert(nah < 4.5, `nächster Stand ${nah.toFixed(1)} m neben dem Rumpf`);
});

test('Das Wasser ist überall trüb', () => { let n = 0; becken.zellen(1000, 840, 1090, 900, 4, boden, (_x, _z, _t, _vx, _vz, _l, trueb) => { n++; assert.equal(trueb, 1); }); assert(n > 500); });
