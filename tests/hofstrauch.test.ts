/** Sträucher bleiben deterministisch, bodenständig und in der vorgesehenen Metergrösse. */
import assert from 'node:assert/strict';
import { baueHofStrauch, landschaftsStrauchGeometrie } from '../src/world/hofstrauch.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { strassenGehoelzorte } from '../src/world/strassengehoelz.js';
import type { PropInstanz } from '../src/world/props.js';
import type { Strassenwuchsfeld } from '../src/world/strassenwuchs.js';
import { standortStrauch, strauchArt, strauchHoehe } from '../src/world/straucharten.js';
let anzahl = 0;
for (const [variante, hoehe] of [0.9, 1.2, 1.5, 1.8, 2.1, 2.4].entries()) {
  const g = baueHofStrauch(variante, hoehe), p = g.getAttribute('position');
  assert.ok(Math.abs(g.boundingBox!.min.y) < 1e-6); anzahl++;
  assert.ok(Math.abs(g.boundingBox!.max.y - hoehe) < 1e-5); anzahl++;
  assert.ok(g.boundingBox!.max.x - g.boundingBox!.min.x > hoehe * 0.7); anzahl++;
  assert.ok(p.count / 3 <= 1500); anzahl++;
  for (const a of ['normal', 'color', 'uv', 'blatt', 'aWind']) {
    const attribut = g.getAttribute(a);
    assert.equal(attribut.count, p.count); assert.ok([...attribut.array].every(Number.isFinite));
  }
  anzahl++;
  assert.ok([...g.getAttribute('uv').array].every(v => v >= 0 && v <= 1)); anzahl++;
  const blatt = g.getAttribute('blatt');
  assert.ok([...blatt.array].some(v => v === 0) && [...blatt.array].some(v => v === 1)); anzahl++;
  const wind = g.getAttribute('aWind');
  assert.ok([...wind.array].some(v => v > 0.35));
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 1e-6) assert.ok(wind.getX(i) < 1e-5);
  anzahl++;
  const gleich = baueHofStrauch(variante, hoehe);
  assert.deepEqual([...gleich.getAttribute('position').array], [...p.array]); anzahl++;
  assert.deepEqual([...gleich.getAttribute('uv').array], [...g.getAttribute('uv').array]); anzahl++;
  gleich.dispose(); g.dispose();
}
const landschaft = landschaftsStrauchGeometrie();
assert.equal(landschaft, landschaftsStrauchGeometrie()); anzahl++;
const position = landschaft.getAttribute('position'), blatt = landschaft.getAttribute('blatt');
assert.ok(position.count / 3 <= 90); anzahl++;
assert.ok(Math.abs(landschaft.boundingBox!.min.y) < 1e-6 && Math.abs(landschaft.boundingBox!.max.y - 1) < 1e-6); anzahl++;
assert.ok([...blatt.array].includes(0) && [...blatt.array].includes(1)); anzahl++;
const uv = landschaft.getAttribute('uv'), wind = landschaft.getAttribute('aWind');
for (let i = 0; i < position.count; i++) {
  if (position.getY(i) < 1e-5) assert.ok(wind.getX(i) < 1e-5);
  if (blatt.getX(i) > 0) assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1);
}
anzahl++;
assert.throws(() => baueHofStrauch(0, 0)); anzahl++;
assert.throws(() => baueHofStrauch(0, NaN)); anzahl++;
const feld = { biom: () => 'moor' as const, hoehe: () => 1, wasserTiefe: () => 0 };
assert.equal(strauchArt(standortStrauch(feld, 0, 0, .6, .2)), 3, 'trockene Moorbulten tragen Latschen');
assert.equal(strauchArt(standortStrauch({ ...feld, wasserTiefe: () => .1 }, 0, 0, .6, .2)), 2, 'nasser Rand trägt Faulbaum');
for (const biom of ['siedlung','ruine','wiese','fels'] as const) {
  assert.ok([0,1].includes(strauchArt(standortStrauch({ ...feld, biom: () => biom }, 100, -11, 1, .40))));
}
for (const start of [6, 9, 12, 15]) {
  const netze = [0,1,2].map(a => landschaftsStrauchGeometrie(start+a));
  for (const [a,g] of netze.entries()) {
    assert.equal(g, landschaftsStrauchGeometrie(start+a), 'Geteilter Geometriepuffer');
    assert.ok(Math.abs(g.boundingBox!.min.y)<1e-5 && Math.abs(1-g.boundingBox!.max.y)<1e-5);
    const mittel = landschaftsStrauchGeometrie(start+a, 'mittel');
    const fern = landschaftsStrauchGeometrie(start+a, 'fern');
    assert.ok(fern.index!.count < mittel.index!.count && mittel.index!.count < g.index!.count);
    // Auf Entfernung verschlanken sich nur dünne Hölzer. Reihenfolge und Beleuchtung
    // aller Blattdreiecke bleiben identisch, einschließlich der Nadelkarten der Latsche.
    const laubindex = (netz: typeof g) => Array.from(netz.index!.array).filter(i =>
      netz.hasAttribute('blatt') ? netz.getAttribute('blatt').getX(i) === 1 : netz.getAttribute('color').getW(i) === 1);
    for (const netz of [mittel, fern]) {
      assert.deepEqual(laubindex(netz), laubindex(g));
      assert.equal(netz.boundingBox, g.boundingBox);
      for (const [name, wert] of Object.entries(g.attributes)) assert.equal(netz.getAttribute(name), wert);
    }
    assert.ok(strauchHoehe(start+a) > (a ? strauchHoehe(start+a-1) : 0));
    if (a) assert.notEqual(g.getAttribute('position').count,netze[0].getAttribute('position').count,
      'Die Altersstufe hat einen eigenen Astaufbau');
  }
  anzahl++;
}
// Eine Straße mit beidseitigem Saum; Wuchs soll mit der Freigabe und derselben Bodenhöhe wechseln.
const randfeld = (offen: number): Pick<Strassenwuchsfeld, 'probe'> => ({ probe(x, z) {
  const rand = Math.abs(z) - 2;
  if (rand > 5) return;
  return { wegIndex: 0, osmWeg: 883, rand, station: x, halbbreite: 2, nx: 0, nz: Math.sign(z) || 1,
    aufgabe: offen, gras: offen, strauch: offen, jungbaum: offen };
} });
const trieb = (art: PropInstanz['art'], variante: number, x: number, z: number): PropInstanz =>
  ({ art, variante, position: [x, 0, z], drehung: .72, skalierung: .95 });
const wild = [trieb('busch', 7, 0, 12), trieb('laubbaum', 4, 10, -11), trieb('nadelbaum', 6, 20, 12),
  trieb('laubbaum', 5, 30, 11), trieb('busch', 6, 40, 100)];
const fuss = (x: number, z: number) => 4 + x * .02 + z * .15;
const suche = (offen: number, frei = (_x: number, _z: number) => true) =>
  strassenGehoelzorte(wild, randfeld(offen), frei, fuss, () => 'wald');
const orte = suche(1);
assert.equal(suche(0).size, 0);
assert.deepEqual([...orte.keys()], wild.slice(0, 3));
assert.deepEqual(suche(1), orte);
for (const [p, [x, y, z]] of orte) {
  assert.ok(Math.abs(z) > 2.6 && Math.abs(z) < 6);
  assert.equal(Math.sign(z), Math.sign(p.position[2]));
  assert.equal(y, fuss(x, z));
}
const kollisionsfeld = baueKollision(wild.map(p => ({ ...p, position: orte.get(p) ?? p.position })), undefined, 0, 0, []);
const [tx, , tz] = orte.get(wild[1])!;
assert.notDeepEqual(kollisionsfeld.schiebeRaus(tx + .1, tz), [tx + .1, tz], 'Fester Jungstamm am neuen Fußpunkt');
assert.deepEqual(kollisionsfeld.schiebeRaus(10.1, -11), [10.1, -11], 'Der frühere Standort ist begehbar');
assert.deepEqual(kollisionsfeld.schiebeRaus(tx, 0), [tx, 0], 'Die Fahrt entlang der Straßenachse bleibt frei');
assert.equal(suche(1, (_x, z) => Math.abs(z) >= 7).size, 0, 'Wasser und gesperrte Bankette bleiben frei');
assert.equal(strassenGehoelzorte(wild, randfeld(1), () => true, x => x, () => 'wald').size, 0, 'Zu steiler Hang');
assert.equal(strassenGehoelzorte(wild, randfeld(1), () => true, fuss, (_x, z) => Math.abs(z) < 7 ? 'moor' : 'wald').size,
  0, 'Der Waldsaum besetzt keinen offenen Torfboden');
const [bx, , bz] = orte.get(wild[0])!;
const mitFels = strassenGehoelzorte([...wild, trieb('findling', 2, bx, bz)], randfeld(1), () => true, fuss, () => 'wald');
assert.ok(!mitFels.has(wild[0]), 'Ein belegter Fußpunkt bleibt frei');
anzahl++;
console.log(`${anzahl} Hof- und Regionalstrauchprüfungen bestanden.`);
