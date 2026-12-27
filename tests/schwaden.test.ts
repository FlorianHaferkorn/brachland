/** D1586–D1590. Rechenproben und Aufbau der Zeichnung ohne Browser oder Grafikkarte. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { FrontSide } from 'three';
import { Geraetewerte } from '../src/data/schema.js';
import { SPIELERIN, neuerKaempfer, setzeGeraetAn, simuliere, type Kampfwelt } from '../src/kampf/echtzeit.js';
import { BETRIEB, balgstoss, co2Kg, legeAn, neuerGurt, treibe, waehleGeraet } from '../src/kampf/geraeteeinsatz.js';
import { kartenpuffer, verteileSchwaden } from '../src/kampf/schwaden.js';
import { baueRauchkarten } from '../src/kampf/rauchkarten.js';

const nah = (a: number, b: number, e = 1e-8) => assert(Math.abs(a - b) <= e, a + ' statt ' + b);
const { rauch: r, schwaden: n } = BETRIEB;

function kanne(windX: number) {
  const g = neuerGurt(), q = balgstoss({ x: 0, y: 0, z: 0, blick: 0 }, g.fach.raeucherkanne.aufsatz);
  g.wolken.push(q);
  treibe(q, { windX, windZ: 0 }, .5);
  const k = kartenpuffer();
  assert.equal(verteileSchwaden(g, k), 48);
  return { g, q, k };
}

test('Der Wind trägt die Karten samt Schwerpunkt, oben schneller als unten. Windstille bleibt symmetrisch', () => {
  const ost = kanne(3), west = kanne(-3), still = kanne(0);
  const weg = 3 * (.5 - r.mitnahmeS * (1 - Math.exp(-.5 / r.mitnahmeS)));
  nah(ost.k.reduce((s, k) => s + k.x, 0) / 48, weg);
  nah(west.k.reduce((s, k) => s + k.x, 0) / 48, -weg);
  for (const [i, k] of still.k.entries()) {
    const schub = weg * (1 + (k.y - still.q.y) * n.scherungProM);
    nah(ost.k[i].x - k.x, schub);
    nah(west.k[i].x - k.x, -schub);
    nah(ost.k[i].z, k.z);
  }
});

test('Verdünnung nimmt optische Tiefe zurück. Integral vor der Ausblendung entspricht der Rauchmasse', () => {
  const { g, q, k } = kanne(0);
  const mengeKg = () => k.reduce((s, a) => s + a.tau * 2 * Math.PI * a.sigma ** 2 / n.rauchM2kg, 0);
  nah(mengeKg(), r.masseMg * 1e-6);
  const tau = k[0].tau;
  treibe(q, { windX: 0, windZ: 0 }, .5);
  verteileSchwaden(g, k);
  nah(mengeKg(), r.masseMg * 1e-6);
  assert(k[0].tau > 0 && k[0].tau < tau);
  assert(!Geraetewerte.safeParse({ ...BETRIEB, schwaden: { ...n, sinkanteil: 1.1 } }).success);
});

function loescher() {
  const s = neuerKaempfer('ich', SPIELERIN, 0, 0);
  const w: Kampfwelt = { spielerin: s, gegner: [], ziel: null, friedlich: true };
  const g = neuerGurt();
  g.wetter = { windX: 0, windZ: 0, regenMmH: 0, bodennaesse: 0 };
  g.boden = () => 0;
  legeAn(w, g);
  assert(waehleGeraet(w, 'loescher'));
  assert.equal(setzeGeraetAn(w), 'begonnen');
  return { s, w, g };
}

test('Schneerohr erreicht nach 0,1 s die 2,5 m. Masse folgt dem Ventil, Kälte sinkt nach Abbruch bis zum Boden', () => {
  const { s, w, g } = loescher();
  simuliere(w, .6);
  const vorn = g.schnee[0];
  nah(vorn.alter, .1);
  nah(vorn.z, -2.5);
  const masse = () => g.schnee.reduce((m, p) => m + p.kg, 0);
  nah(masse(), .02);
  s.phase = 'zucken';
  simuliere(w, .4);
  nah(masse(), 2 - co2Kg(g.fach.loescher));
  const tau = n.sinkzeitS;
  nah(vorn.y, r.hoeheM - 9.81 * n.sinkanteil * tau * (.5 - tau * (1 - Math.exp(-.5 / tau))));
  assert(vorn.vy < 0 && vorn.y < r.hoeheM);
  simuliere(w, .5);
  nah(vorn.y, 0); nah(vorn.vy, 0);
  simuliere(w, .3);
  assert.equal(g.schnee.length, 0);
});

test('Eine instanzierte Fläche für beide Geräte zusammen, ohne zweiten Materialdurchlauf', () => {
  const { g, w } = loescher(), bild = baueRauchkarten();
  const { feldbild } = bild, geo = feldbild.geometry, mat = feldbild.material;
  bild.stelle(g);
  assert(!feldbild.visible);
  simuliere(w, 1.7);
  bild.stelle(g);
  assert.equal(geo.instanceCount, 24);
  const { q } = kanne(3);
  g.wolken.push(q, { ...q, z: q.z + 1 });
  g.boden = (x, z) => .1 * x - .2 * z;
  bild.stelle(g);
  assert.equal(geo.instanceCount, 48);
  assert(geo.isInstancedBufferGeometry && feldbild.visible && feldbild.children.length === 0);
  assert(!Array.isArray(mat) && mat.side === FrontSide && mat.depthTest && !mat.depthWrite && mat.lights);
  assert.equal(geo.groups.length, 0);
  assert.equal(geo.index?.count, 6);
  const stoff = geo.getAttribute('stoff'), grund = geo.getAttribute('grund');
  for (let i = 0; i < 48; i++) {
    assert(stoff.getX(i) > 0);
    assert.equal(stoff.getY(i), Number(i >= 24));
  }
  nah(grund.getY(47), .1); nah(grund.getZ(47), -.2);
  const rauschen = mat.uniforms.rauschen.value;
  assert(rauschen.isDataTexture && new Set(rauschen.image.data).size > 64);
  bild.stelle(undefined);
  assert(!feldbild.visible);
  assert.equal(geo.instanceCount, 0);
  bild.entsorge();
});
