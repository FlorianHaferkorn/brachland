/** D1241 · Schneidenstücke gegen bewegte Dreiecke. Zwischen zwei fertigen
 * Bildern nur die Weltpunkte linear verbinden, keine Zwischenpose erfinden. */
import assert from 'node:assert/strict';
import { Box3, Line3, Mesh, Ray, Vector3, type Object3D } from 'three';
import type { Flaeche } from './schneidenziel.js';

type Bahn = [Vector3, Vector3];
const bei = ([a, b]: Bahn, t: number) => a.clone().lerp(b, t);
const minus = (a: Vector3, b: Vector3) => a.clone().sub(b);
const det = (a: Vector3, b: Vector3, c: Vector3) => a.dot(b.clone().cross(c));

// Vier bewegte Punkte werden koplanar, wenn ihr orientiertes Volumen
// verschwindet. Kubik in Bernsteinform, Nullstellen durch Halbierung
// einschließen. 1e-8 eines Takts ist die numerische Auflösung, kein Zuschlag.
function grenzen(a: Bahn, b: Bahn, c: Bahn, d: Bahn, zeiten: number[]) {
  const x = minus(b[0], a[0]), y = minus(c[0], a[0]), z = minus(d[0], a[0]);
  const u = minus(b[1], a[1]), v = minus(c[1], a[1]), w = minus(d[1], a[1]);
  function teile(p: number, q: number, r: number, s: number, von: number, bis: number) {
    assert.ok(Number.isFinite(p + q + r + s));
    if (p === 0) zeiten.push(von);
    if (s === 0) zeiten.push(bis);
    if (Math.min(p, q, r, s) >= 0 || Math.max(p, q, r, s) <= 0) return;
    const m = (von + bis) / 2;
    if (bis - von <= 1e-8) { zeiten.push(m); return; }
    const l = (p + q) / 2, h = (q + r) / 2, k = (r + s) / 2;
    const f = (l + h) / 2, g = (h + k) / 2, j = (f + g) / 2;
    teile(p, l, f, j, von, m);
    teile(j, g, k, s, m, bis);
  }
  teile(det(x, y, z), (det(u, y, z) + det(x, v, z) + det(x, y, w)) / 3,
    (det(x, v, w) + det(u, y, w) + det(u, v, z)) / 3, det(u, v, w), 0, 1);
}

function schnitt(p: Vector3, q: Vector3, a: Vector3, b: Vector3, c: Vector3) {
  const d = minus(q, p), l = d.length();
  if (!l) return null;
  const ort = new Ray(p, d.normalize()).intersectTriangle(a, b, c, false, new Vector3());
  return ort && ort.distanceTo(p) <= l ? ort.toArray() : null;
}

function zwischen(p: Bahn, q: Bahn, a: Bahn, b: Bahn, c: Bahn) {
  const zeiten = [0, 1];
  // Ein- und Austritt über ein Streckenende oder eine der drei Kanten.
  grenzen(a, b, c, p, zeiten); grenzen(a, b, c, q, zeiten);
  grenzen(p, q, a, b, zeiten); grenzen(p, q, b, c, zeiten); grenzen(p, q, c, a, zeiten);
  zeiten.sort((x, y) => x - y);
  // Innerhalb eines offenen Intervalls ändern die fünf Vorzeichen nicht.
  // Nur eine echte Durchquerung zählt. Reine Tangenten und dauerhaft
  // koplanare Überdeckung sind damit nicht ausgeschlossen.
  for (let i = 1; i < zeiten.length; i++) {
    const ab = zeiten[i - 1], bis = zeiten[i];
    if (bis <= ab) continue;
    const probe = (ab + bis) / 2;
    const punkt = schnitt(bei(p, probe), bei(q, probe), bei(a, probe), bei(b, probe), bei(c, probe));
    if (punkt) return { ab, probe, punkt };
  }
  return null;
}

type Schnitt = { netz: string; dreieck: number; stueck: number; ab: number; probe: number; punkt: number[] };
export type Spur = { kante: Line3[]; haut: Flaeche[] };

export function vergleiche(vor: Spur | undefined, jetzt: Spur) {
  const raum = new Box3(), dreieck = new Box3();
  if (vor) {
    assert.equal(vor.haut.length, jetzt.haut.length);
    assert.equal(vor.kante.length, jetzt.kante.length);
  }
  const boxen = jetzt.kante.map(({ start, end }, i) => {
    const box = new Box3().expandByPoint(start).expandByPoint(end);
    if (vor) box.expandByPoint(vor.kante[i].start).expandByPoint(vor.kante[i].end);
    raum.union(box);
    return box;
  });
  let raster: Schnitt | null = null, bahn: Schnitt | null = null;
  for (let j = 0; j < jetzt.haut.length; j++) {
    const f = jetzt.haut[j], alt = vor?.haut[j];
    if (alt) assert.ok(alt.netz === f.netz && alt.dreieck === f.dreieck);
    dreieck.makeEmpty().expandByPoint(f.a).expandByPoint(f.b).expandByPoint(f.c);
    if (alt) dreieck.expandByPoint(alt.a).expandByPoint(alt.b).expandByPoint(alt.c);
    if (!raum.intersectsBox(dreieck)) continue;
    const { netz, dreieck: nr } = f;
    for (let i = 0; i < boxen.length; i++) {
      if (!boxen[i].intersectsBox(dreieck)) continue;
      const { start, end } = jetzt.kante[i];
      if (!raster) {
        const punkt = schnitt(start, end, f.a, f.b, f.c);
        if (punkt) raster = { netz, dreieck: nr, stueck: i, ab: 1, probe: 1, punkt };
      }
      if (!alt || !vor || bahn?.ab === 0) continue;
      const l = vor.kante[i];
      const hit = zwischen([l.start, start], [l.end, end], [alt.a, f.a], [alt.b, f.b], [alt.c, f.c]);
      if (hit && (!bahn || hit.ab < bahn.ab)) bahn = { netz, dreieck: nr, stueck: i, ...hit };
    }
  }
  return { raster, bahn };
}

export function pruefeDurchgang() {
  // Analytischer Kontrollfall in Metern. Die Fläche wandert mit, beide
  // Rasterbilder sind frei. Auch Eintritt nur über die Seitenkante testen.
  const bild = (x: number, z: number, ebene: number): Spur => ({
    kante: [new Line3(new Vector3(x, 0, z - .25), new Vector3(x, 0, z + .25))],
    haut: [{ netz: 'Kontrolle', dreieck: 0, a: new Vector3(-1, -1, ebene),
      b: new Vector3(1, -1, ebene), c: new Vector3(0, 1, ebene) }],
  });
  for (const [a, b] of [[bild(0, -1, 0), bild(0, 2, 1)], [bild(-2, 0, 0), bild(2, 0, 0)]]) {
    const { raster, bahn } = vergleiche(a, b);
    assert.equal(vergleiche(undefined, a).raster, null);
    assert.equal(raster, null);
    assert.ok(bahn && Math.abs(bahn.ab - .375) < 1e-8);
  }
  assert.ok(vergleiche(undefined, bild(0, 0, 0)).raster);
  assert.deepEqual(vergleiche(bild(1, -1, 0), bild(1, 1, 0)), { raster: null, bahn: null });
}

const nah = (ist: number, soll: number, toleranz = 1e-6) =>
  assert.ok(Math.abs(ist - soll) <= toleranz, `${ist} statt ${soll} ±${toleranz} m`);

// Schnitt des gepackten Stahls mit der Blattmitte z=0 im Griffraum.
// tools/waffenentwurf.py klinge_c: kleines x schneidet, großes x trägt die stumpfen Zähne.
// tools/waffenspiel.py BLATT: freie Kante bis y=-0,105 m, dahinter liegt der Lochwinkel.
export function gatterblatt(halter: Object3D) {
  const schnitte: { linie: Line3; dreieck: number }[] = [];
  // Für die Diagnose die Herkunft jeder Ringhöhe behalten. Eine Seite
  // bezeichnet die Stelle im Indexpuffer, an der die gerichtete Kante beginnt.
  const ansatz = -0.105;
  const ringe = new Map<number, number[]>([[ansatz, []]]);
  let ende = -Infinity;
  const netze: { netz: Mesh; spitze: Vector3; ende: Vector3 }[] = [];
  halter.updateWorldMatrix(true, true);
  const zurueck = halter.matrixWorld.clone().invert();
  halter.traverseVisible(o => {
    if (!(o instanceof Mesh) || o.material.name !== 'FeinSteel') return;
    const m = zurueck.clone().multiply(o.matrixWorld), { index, attributes } = o.geometry;
    // Unabhängiger Weg über zwei originale Ecken des gepackten Netzes.
    // Der Knoten Klinge entquantisiert mit 0,45 und verschiebt y um -0,315.
    const spitze = new Vector3(0, Infinity, 0), hinten = new Vector3(0, -Infinity, 0);
    for (let i = 0; i < attributes.position.count; i++) {
      const p = new Vector3().fromBufferAttribute(attributes.position, i);
      if (p.y < spitze.y) spitze.copy(p);
      if (p.y > hinten.y) hinten.copy(p);
    }
    netze.push({ netz: o, spitze, ende: hinten });
    const punkt = (i: number) => new Vector3().fromBufferAttribute(attributes.position, index ? index.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i < (index?.count ?? attributes.position.count); i += 3) {
      const ecken = [punkt(i), punkt(i + 1), punkt(i + 2)], rand: { p: Vector3; seite: number }[] = [];
      for (const [j, a] of ecken.entries()) {
        ende = Math.max(ende, a.y);
        const b = ecken[(j + 1) % 3];
        if ((a.z < 0) !== (b.z < 0)) rand.push({ p: a.clone().lerp(b, a.z / (a.z - b.z)), seite: i + j });
      }
      if (rand.length === 2 && rand[0].p.y !== rand[1].p.y) {
        rand.sort((a, b) => a.p.y - b.p.y);
        schnitte.push({ linie: new Line3(rand[0].p, rand[1].p), dreieck: i / 3 });
        for (const { p, seite } of rand) if (p.y < ansatz) {
          if (!ringe.has(p.y)) ringe.set(p.y, []);
          ringe.get(p.y)!.push(seite);
        }
      }
    }
  });
  const kante = [...ringe.keys()].sort((a, b) => a - b).map(y => {
    let x = Infinity;
    for (const { linie: { start: a, end: b } } of schnitte) {
      if (a.y <= y && y <= b.y) x = Math.min(x, a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
    }
    assert.ok(Number.isFinite(x));
    return new Vector3(x, y, 0);
  });
  // LANG in waffenspiel.py, Testtoleranz aus der 0,4-mm-Fase in waffenentwurf.py plus Quantisierung.
  nah(kante[0].y, -0.765, 0.0005);
  nah(ende - kante[0].y, 0.9, 0.001);
  assert.ok(kante.some(p => p.x < 0 && p.y < -0.4));
  // Für Dreiecksbelege nur echte Schnittstücke verwenden. Keine Verbindung
  // zweier Ringe über eine Lücke, keine Zahn- oder Rückenkante.
  const stuecke: Line3[] = [];
  const teilung = [];
  for (let i = 1; i < kante.length; i++) {
    const y0 = kante[i - 1].y, y1 = kante[i].y, mitte = (y0 + y1) / 2;
    let vorn: typeof schnitte[number] | undefined, x = Infinity;
    for (const teil of schnitte) {
      const l = teil.linie;
      if (l.start.y > y0 || l.end.y < y1) continue;
      const ort = l.start.x + (l.end.x - l.start.x) * (mitte - l.start.y) / (l.end.y - l.start.y);
      if (ort < x) { x = ort; vorn = teil; }
    }
    if (!vorn) continue;
    const { linie, dreieck } = vorn;
    const punkt = (y: number) => linie.at((y - linie.start.y) / (linie.end.y - linie.start.y), new Vector3());
    stuecke.push(new Line3(punkt(y0), punkt(y1)));
    teilung.push({ dreieck, vonM: y0, bisM: y1, vonSeiten: ringe.get(y0)!, bisSeiten: ringe.get(y1)! });
  }
  nah(stuecke.reduce((summe, l) => summe + l.end.y - l.start.y, 0), 0.66, 0.0005);
  assert.equal(netze.length, 1);
  return { kante, stuecke, teilung, stahl: netze[0] };
}

// Kleinster Abstand Strecke ↔ endliche senkrechte Achse. Kandidaten sind die
// nächste Stelle in der Horizontalen und die Projektionen beider Achsenenden.
export function achsabstand(a: Vector3, b: Vector3, x: number, z: number, unten: number, oben: number) {
  if (a.equals(b)) return Math.hypot(a.x - x, a.z - z, Math.max(unten - a.y, 0, a.y - oben));
  const dx = b.x - a.x, dz = b.z - a.z, d = dx * dx + dz * dz;
  const t = d ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / d)) : 0;
  const p = a.clone().lerp(b, t), linie = new Line3(a, b);
  let abstand = Math.hypot(p.x - x, p.z - z, Math.max(unten - p.y, 0, p.y - oben));
  for (const y of [unten, oben]) {
    const ende = new Vector3(x, y, z);
    abstand = Math.min(abstand, linie.closestPointToPoint(ende, true, p).distanceTo(ende));
  }
  return abstand;
}
