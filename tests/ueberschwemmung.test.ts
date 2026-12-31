/** D1366, D1367: Die Überschwemmung am Wehr (`?flut=1`): Fläche, Tier als Pfropf im Verhau, erreichbares Ufer, freie Wege, trübes Wasser, Treibholz, Auslauf nach dem Sieg. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz, treibholzSperren, beimTier, endhoehe } = await import('../src/world/treibholz.js'), { anfangsstand, FELDOFFEN, FELDSTROM, FLUTPEGEL, seeflaeche, WEHRUHR, zieheFlutpegel } = await import('../src/world/flutpegel.js');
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

test('D1368: Nach dem Auslaufen steht an der Flanke eine Böschung, keine Wand, und neben dem Bach bleibt keine abgeschnittene Pfütze', () => {
  let steil = 0; for (let x = 1066; x < 1083; x += .25) for (let z = 862; z < 882; z += .25) { const h = boden(x, z), p = S - Math.min(plan.auslauf!.tiefe, becken.senkbar(x, z)); if (h > p && Math.hypot(boden(x + .25, z) - h, boden(x, z + .25) - h) / .25 > Math.tan(70 * Math.PI / 180)) steil++; }
  assert(steil / 16 < 1, `${steil / 16} m² steiler als 70 Grad`);
  for (const [x, z] of [[1060, 870], [1064, 869]]) assert(boden(x, z) > S - plan.auslauf!.tiefe, `Pfütze bei ${x}/${z}`);
});

test('Der Flussvater schwimmt und steckt als Pfropf vor dem Riegel', () => {
  for (let z = -6; z <= 2; z++) for (const x of [-1.2, 0, 1.2]) { const [a, b] = am(x, z); assert(S - boden(a, b) > TIEFGANG.gross.auflage - TIEFGANG.gross.schwimmt + .2, `${x}/${z}: ${(S - boden(a, b)).toFixed(2)} m`); }
  assert(Math.abs(wehrhoehe(boden(lager.x, lager.z), S, TIEFGANG.gross) - S - TIEFGANG.gross.schwimmt) < 1e-9);
  const [hx] = am(0, 6); assert(Math.abs(hx - plan.damm.linie[0][0]) < 7, `Heck ${Math.abs(hx - plan.damm.linie[0][0]).toFixed(1)} m vor dem Riegel`);
});

const holz = treibholz(feld), sperren = treibholzSperren(feld, holz);
test('Verhau: ganze Stämme mit Wurzeltellern überragen das Wasser und lassen den Platz des Tiers frei', () => {
  const vorn = plan.damm.linie[0][0], stamm = holz.filter(h => h.art === 'bruch' || h.art === 'moder');
  assert(stamm.filter(h => Math.abs((h.a[0] + h.b[0]) / 2 - vorn) < 6 && Math.max(h.a[1], h.b[1]) > S + (plan.wehr ? .4 : 1)).length > 25, 'zu wenig Holz über dem Wasser');
  assert(holz.filter(h => h.art === 'wurzel').length > 15); assert(Math.max(...holz.map(h => Math.max(h.a[1], h.b[1]))) < S + 6);
  for (const h of holz.filter(h => !h.weg)) for (const t of [0, .25, .5, .75, 1]) {
    const x = h.a[0] + (h.b[0] - h.a[0]) * t, z = h.a[2] + (h.b[2] - h.a[2]) * t, dx = x - lager.x, dz = z - lager.z, a = dx * cs - dz * sn, l = dx * sn + dz * cs;
    assert(!(Math.abs(a) < 1.2 && l > -6 && l < 2), `Holz im Tier bei ${x.toFixed(1)}/${z.toFixed(1)}`);
  }
});

test('Treibende Stämme haben auf ihrem Weg Wasser unter sich und meiden das Tier', () => {
  const wandert = holz.filter(h => h.weg && h.art !== 'wurzel' && h.art !== 'ast'); assert(wandert.length >= 8, `${wandert.length} treiben`);
  for (const { weg } of wandert) for (let t = 0; t <= 1; t += .05) { const x = weg!.nach[0] + (weg!.von[0] - weg!.nach[0]) * t, z = weg!.nach[1] + (weg!.von[1] - weg!.nach[1]) * t; assert((becken.tiefe(x, z) ?? 0) > .4, `trocken bei ${x.toFixed(0)}/${z.toFixed(0)}`); assert(!beimTier(feld, x, z, .4)); }
});

test('Nach dem Sieg fällt das Wasser, der alte Bach bleibt, das Holz kommt auf Grund', () => {
  const nass = () => { let n = 0; for (let x = 930; x < 1087; x += 2) for (let z = 806; z < 985; z += 2) if (feld.wasserTiefe(x, z) > .05) n++; return n * 4; }, voll = nass(), a = plan.auslauf!, { tiefe } = a, st = anfangsstand(false);
  const [fx, fz] = [lager.x, lager.z], vorher = feld.wasserTiefe(fx, fz);
  FLUTPEGEL[0] = S; while (zieheFlutpegel(st, .1, true, a, plan.wehr!.weite)); assert(Math.abs(FLUTPEGEL[1] - tiefe) < 1e-5);
  const leer = nass(); assert(leer < voll * .4, `${voll} → ${leer} m²`); assert(Math.abs(vorher - feld.wasserTiefe(fx, fz) - tiefe) < .3); assert(feld.wasserTiefe(fx, fz) > 1, 'das Tier läge trocken');
  let bach = 0; for (let x = 940; x < 1080; x++) for (let z = 806; z < 985; z++) if (feld.wasserTiefe(x, z) > .1) bach++; assert(bach > 200, `Bach ${bach} m²`);
  for (const h of holz) for (const [p, r] of [[h.a, h.ruht[0]], [h.b, h.ruht[1]]] as const) { const g = boden(p[0], p[2]), y = endhoehe(p[1], becken.gefallen(p[0], p[2]), g, r); assert(y <= p[1] + 1e-6 && (y >= g - .35 || y === p[1] || h.art === 'wurzel'), `Holz unter dem Grund ${(y - g).toFixed(2)}`); }
  FLUTPEGEL.fill(0); assert.equal(nass(), voll, 'ohne Sieg steht das Wasser wieder');
});

test('Ufer und Wege: Fundstück trocken, an das Tier und auf beide Seiten kommt man zu Fuss', () => {
  const [fx, fz] = plan.fund; assert((becken.tiefe(fx, fz) ?? 0) === 0, 'Fundstück im Wasser');
  const X = 900, Z = 760, NX = 300, NZ = 260, h = new Float32Array(NX * NZ), t = new Float32Array(NX * NZ), M = Math.tan(GEHEN_MAX_GRAD * Math.PI / 180), nr = (x: number, z: number) => Math.round(z - Z) * NX + Math.round(x - X);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { h[j * NX + i] = boden(X + i, Z + j); t[j * NX + i] = feld.wasserTiefe(X + i, Z + j); }
  const da = new Uint8Array(NX * NZ), q = [nr(1140, 884)]; da[q[0]] = 1;
  // D1367: Verkeilte Stämme sperren; die Figur misst 0,35 m Halbmesser.
  for (const [x, z, r] of sperren) for (let i = Math.floor(x - r - .35); i <= x + r + .35; i++) for (let j = Math.floor(z - r - .35); j <= z + r + .35; j++) if (Math.hypot(i - x, j - z) < r + .35) da[nr(i, j)] = 2;
  for (let k = 0; k < q.length; k++) { const c = q[k], i = c % NX, j = (c - i) / NX; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, n = v * NX + u; if (u < 0 || v < 0 || u >= NX || v >= NZ || da[n] || t[n] > 1.2 || h[n] - h[c] > M) continue; da[n] = 1; q.push(n); } }
  for (const [name, x, z] of [['Fund', fx, fz], ['Weg Süd', 1038, 908], ['Weg West', 930, 940], ['Wiese Nord', 1040, 800], ['Schuppen', 1105, 815]] as const) assert(da[nr(x, z)] === 1, `${name} nicht erreichbar`);
  let nah = Infinity; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (da[j * NX + i] === 1) for (let l = -6; l <= 2; l++) { const [a, b] = am(0, l); nah = Math.min(nah, Math.hypot(X + i - a, Z + j - b)); }
  assert(nah < 4.5, `nächster Stand ${nah.toFixed(1)} m neben dem Rumpf`);
});

test('Das Wasser ist überall trüb', () => { let n = 0; becken.zellen(1000, 840, 1090, 900, 4, boden, (_x, _z, _t, _vx, _vz, _l, trueb) => { n++; assert.equal(trueb, 1); }); assert(n > 500); });

test('D1813: Der See fällt erst, wenn die Felder frei sind, dann so schnell, wie das Wasser durchpasst', t => {
  t.after(() => { FLUTPEGEL.fill(0); FELDOFFEN.fill(0); FELDSTROM.fill(0); WEHRUHR[0] = -1; });
  const a = plan.auslauf!, W = plan.wehr!, st = anfangsstand(false), bei: Record<string, number> = {}; let strom = 0, menge = 0;
  assert.equal(a.felder.length, W.felder.length); assert.equal(a.weite, W.weite);
  zieheFlutpegel(st, .1, false, a, W.weite); assert.deepEqual([...FELDOFFEN], [0, 0, 0]);
  while (zieheFlutpegel(st, .1, true, a, W.weite)) {
    const rest = 1 - FLUTPEGEL[1] / a.tiefe, summe = FELDSTROM.reduce((x, y) => x + y, 0); strom = Math.max(strom, summe); menge += summe * .1;
    if (st.uhr < 18.9) assert(FLUTPEGEL[1] === 0 && summe === 0, 'Solange er im Loch liegt, läuft nichts ab');
    if (st.uhr < a.felder[1].bruch) assert(FLUTPEGEL[1] < .01 && !FELDOFFEN[0] && !FELDOFFEN[2], 'Die Strahlen senken den See nicht sichtbar');
    for (const q of [.9, .5, .2, .1]) if (rest < q) bei[q] ??= st.uhr - a.felder[1].bruch;
  }
  assert.deepEqual([...FELDOFFEN], [1, 1, 1]); assert.equal(FLUTPEGEL[1], Math.fround(a.tiefe));
  t.diagnostic(`90/50/20/10 % nach ${[.9, .5, .2, .1].map(q => bei[q].toFixed(0)).join('/')} s, höchstens ${strom.toFixed(0)} m³/s, ${menge.toFixed(0)} m³, leer nach ${st.uhr.toFixed(0)} s`);
  assert(bei[.2] > 90 && bei[.1] < 180, 'Hauptabfall in zwei bis drei Minuten'); assert(bei[.5] < bei[.2] - bei[.5] + 20, 'erst schnell, dann langsamer'); assert(strom > 100 && strom < 160);
  // Die Fläche in den Daten ist die des Geländes.
  for (const g of [0, 1.45, 2.9]) { FLUTPEGEL[1] = g; let n = 0; for (let x = 925; x < 1087; x += 2) for (let z = 806; z < 985; z += 2) if (feld.wasserTiefe(x, z) > .02) n += 4; assert(Math.abs(n / seeflaeche(a, g) - 1) < .03, `${g} m: ${n} m²`); }
  // Leib und Wasser laufen nach einer Uhr, auch wenn der Sieg erst später gemeldet wird.
  const spaet = anfangsstand(false); FLUTPEGEL[1] = 0; WEHRUHR[0] = 28; zieheFlutpegel(spaet, .1, true, a, W.weite); assert.equal(FELDOFFEN[1], 1); assert.equal(FELDOFFEN[0], 0);
});
