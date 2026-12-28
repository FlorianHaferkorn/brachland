/** D1690 · Kontrolle der Seitennaht am bewegten Netz. Alle Längen in m. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

type Punkte = T.Vector3[];

export function seitenprobe(stand: Punkte, stoff: number[], bahnen: Record<string, [number, number]>, scene: T.Object3D) {
  const bahn = (muster: RegExp) => Object.entries(bahnen).flatMap(([name, [ab, n]]) =>
    muster.test(name) ? stoff.slice(ab, ab + n) : []);
  const weste = bahn(/^weste-(vorderteil|ruecken|seite)-/);
  const rumpf = bahn(/^hemd-(vorderteil|ruecken|passe)/);
  // UV-Nähte im Stand auf 0,1 mm zusammenführen. Nur freie Kanten
  // gehören zum Ausschnitt. Die Taschen dürfen keine Löcher verdecken.
  const id = stand.map(p => p.toArray().map(x => Math.round(x * 1e4)).join('/'));
  const rand = new Map<string, number[]>();
  for (let i = 0; i < weste.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = weste[i + j], b = weste[i + (j + 1) % 3];
    const k = [id[a], id[b]].sort().join(':');
    if (!rand.delete(k)) rand.set(k, [a, b]);
  }
  const frei = [...new Set([...rand.values()].flat())];
  const leinen = new Set(rumpf.map(i => id[i]));
  const loden = [...new Set(weste)];
  // Bezugsraum der Rippen unterm Arm. Im Stand dient der tiefste
  // Ärmelansatz als Näherung der Achsel. Beim Heben rutscht der Stoff
  // mit der Schulter hoch. Daher die Marke am Brustkorb mitführen.
  const brust = scene.getObjectByName('spine_02');
  assert(brust);
  const ruhe = brust.matrixWorld.clone().invert();
  const achsen = [-1, 1].map(s => {
    const seite = (i: number) => s * (stand[i].x + .014);
    const aermel = bahn(s < 0 ? /^hemd-aermel-p$/ : /^hemd-aermel-m$/);
    const ansatz = [...new Set(aermel)].filter(i => leinen.has(id[i]));
    assert(ansatz.length > 10, 'Ärmelansatz fehlt');
    const achsel = stand[ansatz.reduce((a, i) => stand[i].y < stand[a].y ? i : a)];
    const loch = frei.filter(i => seite(i) > .115 && stand[i].y > 1.045);
    assert(loch.length, 'Armloch fehlt');
    // Stichproben auf Vorder- und Rückenbahn einschließlich Seitennaht.
    // Die offene Mitte unter der Knopfleiste gehört nicht zur Seite.
    const proben = [...new Set(rumpf)].filter(i => seite(i) > .105 && stand[i].y < 1.30);
    assert(proben.length > 50);
    const flaechen: number[] = [];
    for (let i = 0; i < rumpf.length; i += 3) {
      const a = rumpf[i], b = rumpf[i + 1], c = rumpf[i + 2];
      if ((seite(a) + seite(b) + seite(c)) / 3 > .105) flaechen.push(a, b, c);
    }
    return { achsel, loch, proben, flaechen };
  });
  const g = new T.BufferGeometry().setFromPoints(stand);
  g.setIndex(weste);
  const bvh = new MeshBVH(g);
  return (lage: Punkte) => {
    for (const i of loden) g.attributes.position.setXYZ(i, lage[i].x, lage[i].y, lage[i].z);
    bvh.refit();
    const jetzt = brust.matrixWorld.clone().multiply(ruhe);
    const auf = new T.Vector3(0, 1, 0).transformDirection(jetzt);
    let tiefe = 0, sichtbar = 0;
    for (const [k, a] of achsen.entries()) {
      // Bei Drehung und Hocke mit der Brust messen. Der Ärmel wird aus
      // der Sichtlinie genommen, damit er keinen offenen Zwickel kaschiert.
      const seitlich = new T.Ray(new T.Vector3(), new T.Vector3(k ? 1 : -1, 0, 0).transformDirection(jetzt));
      const unten = Math.min(...a.loch.map(i => auf.dot(lage[i])));
      const marke = auf.dot(a.achsel.clone().applyMatrix4(jetzt));
      tiefe = Math.max(tiefe, marke - unten);
      function pruefe(p: T.Vector3) {
        if (auf.dot(p) >= Math.max(unten, marke - .060)) return;
        seitlich.origin.copy(p);
        if (!bvh.raycastFirst(seitlich, T.DoubleSide)) sichtbar++;
      }
      for (const i of a.proben) pruefe(lage[i]);
      const mitte = new T.Vector3(), f = a.flaechen;
      for (let i = 0; i < f.length; i += 3) {
        pruefe(mitte.copy(lage[f[i]]).add(lage[f[i + 1]]).add(lage[f[i + 2]]).divideScalar(3));
      }
    }
    return { tiefe, sichtbar };
  };
}
