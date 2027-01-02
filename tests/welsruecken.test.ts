/** D1812: Der Rücken des langen Flussvaters folgt der Schütztafel, in beiden Fassungen des Wehrs, gemessen am gebauten Stahl. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Ray, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld } = await import('../src/world/lod.js'), { baueWehr } = await import('../src/world/wehrbau.js'), { baueWehrziel } = await import('../src/world/wehrziel.js');
const { welslager } = await import('../src/world/welslang.js'), { legeRueckenAn, rueckentafel } = await import('../src/world/welsruecken.js'), { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), ort = new Vector3(...welslager(feld)!);
/** Punkte auf allen Stahlflächen rund um die mittlere Tafel, im Raum des Modells. */
function stahlpunkte(g: BufferGeometry): Vector3[] {
  const p = (g.index ? g.toNonIndexed() : g).getAttribute('position'), aus: Vector3[] = [], [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k).sub(ort)); if (Math.min(a.z, b.z, c.z) > 2.6 || Math.max(a.z, b.z, c.z) < -2.6 || Math.min(a.x, b.x, c.x) > 1 || Math.max(a.x, b.x, c.x) < -1.1) continue;
    for (let k = 0; k <= 12; k++) for (let l = 0; l <= 12 - k; l++) aus.push(a.clone().multiplyScalar(1 - (k + l) / 12).addScaledVector(b, k / 12).addScaledVector(c, l / 12)); }
  return aus.filter(v => Math.abs(v.z) < 2.45 && Math.abs(v.x) < 1);
}
async function angelegt(ziel: boolean) {
  const { scene } = await lade('flussvater-lang'); scene.updateMatrixWorld(true); const netze = ['Haut', 'Augen', 'Anlage'].map(n => scene.getObjectByName(n) as SkinnedMesh), ecken = (o: SkinnedMesh) => { const n = o.geometry.getAttribute('position').count; return Array.from({ length: n }, (_, i) => { const v = new Vector3().fromBufferAttribute(o.geometry.getAttribute('position'), i); return o.applyBoneTransform(i, v).applyMatrix4(o.matrixWorld); }); };
  const vorher = ecken(netze[0]);
  legeRueckenAn(netze, netze[0], rueckentafel(feld, ziel)!);
  return { vorher, haut: ecken(netze[0]), index: netze[0].geometry.index! };
}
const zielwehr = await angelegt(true);
async function abstand(ziel: boolean) {
  const { vorher, haut } = ziel ? zielwehr : await angelegt(false), stahl = stahlpunkte((ziel ? baueWehrziel(feld)! : baueWehr(feld)!).stahl);
  // Zellen von 15 mal 30 cm: tiefster Stahl gegen höchste Haut.
  const zelle = (v: Vector3) => `${Math.round(v.x / .15)},${Math.round(v.z / .3)}`, unten = new Map<string, number>(), oben = new Map<string, number>(); for (const v of stahl) if (v.y > -.4) unten.set(zelle(v), Math.min(unten.get(zelle(v)) ?? 9, v.y)); for (const v of haut) if (Math.abs(v.x) < 1) oben.set(zelle(v), Math.max(oben.get(zelle(v)) ?? -9, v.y));
  const spalt = [...unten].filter(([k]) => oben.has(k)).map(([k, y]) => y - oben.get(k)!), fern = haut.map((v, i) => [v, vorher[i]] as const).filter(([, a]) => a.x < -6 || a.x > 8 || a.y < -1.4);
  return { spalt, bewegt: Math.max(...fern.map(([a, b]) => a.distanceTo(b))), heil: haut.every(v => Number.isFinite(v.x + v.y + v.z)) };
}
for (const [name, ziel] of [['neuen', true], ['alten', false]] as const) test(`Der Rücken liegt an der Tafel des ${name} Wehrs an und geht nicht durchs Blech`, async t => {
  const { spalt, bewegt, heil } = await abstand(ziel); spalt.sort((a, b) => a - b); t.diagnostic(`${spalt.length} Zellen, kleinster Spalt ${(spalt[0] * 100).toFixed(1)} cm, Mitte ${(spalt[spalt.length >> 1] * 100).toFixed(1)} cm`);
  assert(heil, 'Ecken ohne Ort'); assert(spalt.length > 20); assert(spalt[0] > -.005, `Die Haut steckt ${(-spalt[0] * 100).toFixed(1)} cm im Stahl`); assert(spalt[0] < (ziel ? .04 : .09), 'Der Rücken berührt die Tafel nicht');
  assert(bewegt < .03, `Kopf, Bauch oder Schwanz haben sich um ${(bewegt * 100).toFixed(0)} cm bewegt`);
});

/** Erster Hauttreffer in Metern, ohne dass Stäbe und Kästen eine Öffnung verdecken. */
function hautabstand(von: Vector3, richtung: Vector3) {
  const { haut, index } = zielwehr, strahl = new Ray(von, richtung.clone().normalize()), p = new Vector3();
  let d = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    const a = haut[index.getX(i)], b = haut[index.getX(i + 1)], c = haut[index.getX(i + 2)];
    if (strahl.intersectTriangle(a, b, c, false, p)) d = Math.min(d, p.distanceTo(von));
  }
  return d;
}

test('D1830: Unter und hinter der Tafel fällt der angelegte Rücken zu beiden Flanken rund ab', t => {
  const tafel = rueckentafel(feld, true)!;
  for (const x of [-.3, 1]) {
    const schnitt = Array.from({ length: 41 }, (_, i) => {
      const z = (i - 20) / 10, y = 4 - hautabstand(new Vector3(x, 4, z), new Vector3(0, -1, 0));
      assert(Number.isFinite(y), `Kein Leib bei x=${x}, z=${z}`);
      return { z, y, luft: tafel.kante(z) - y };
    });
    const oben = Math.max(...schnitt.map(p => p.y));
    const abfall = [oben - schnitt[0].y, oben - schnitt[40].y];
    t.diagnostic(`x=${x} m, Scheitel ${oben.toFixed(2)} m, Abfall bei z=±2 m ${abfall.map(h => h.toFixed(2)).join(' / ')} m`);
    assert(Math.min(...abfall) >= .6, 'Der Rücken bleibt bis zur Flanke flach');
    if (x === -.3) {
      // Kontaktzone relativ zur schrägen Blechkante, 2 cm Toleranz für Hautfalten.
      const eng = Math.min(...schnitt.map(p => p.luft)), platt = schnitt.filter(p => p.luft <= eng + .02);
      const breite = platt.at(-1)!.z - platt[0].z;
      assert(breite <= 1.5, `${breite.toFixed(2)} m breite Druckfläche`);
    }
  }
});

test('D1830: Blick vom Scheitel, vom Rücken und vom Ufer trifft Haut vor dem früheren Hohlraum', t => {
  // Prüfraster in Modellmetern durch die alten Risse bei Rechen und Pfeiler
  // (welslang.mjs, RISSE vor D1830, Bilder scheitel/ruecken-neu-trocken).
  // Vom Spiegel bis unter die obere Falte, hinten mit dem Leib absteigend.
  const see = (u: number, v: number) => new Vector3(-5.3 + 2.6 * u, .04 + .96 * v, 4.35 - 1.55 * u);
  const tal = (u: number, v: number) => new Vector3(1 + 1.2 * u, -.3 - .5 * u + .65 * v, 2.04 - .25 * u);
  for (const [name, kamera, raster] of [
    ['scheitel', new Vector3(1077, 50.6, 872.5), see],
    ['ruecken', new Vector3(1094, 47.6, 863), tal],
    ['ufer', new Vector3(1074, 49.2, 877.5), see],
  ] as const) {
    kamera.sub(ort);
    let deckung = Infinity;
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 8; j++) {
      const ziel = raster(i / 20, j / 8), weg = ziel.clone().sub(kamera);
      const davor = weg.length() - hautabstand(kamera, weg);
      assert(davor > 0, `${name} blickt in einen Hohlraum bei ${ziel.toArray().map(p => p.toFixed(2)).join('/')}`);
      deckung = Math.min(deckung, davor);
    }
    t.diagnostic(`${name} trifft die Haut mindestens ${deckung.toFixed(2)} m vor dem Prüfraster`);
  }
});
