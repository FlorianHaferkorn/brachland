/** D1057 · Nur lesender Zusatz zu wolfsohle76 --zehen. Keine zweite Pose.
 * wolffein.mjs:332–337, formnetz.mjs:98–110: vier offene Krallenstränge
 * je Pfote. Der hintere Rand (+Z) steckt in der Zehe. Keine Indexreihenfolge
 * aus dem Bau übernehmen, Meshopt ordnet die Ecken um. */
import assert from 'node:assert/strict';
import { Matrix4, Triangle, Vector3, type SkinnedMesh } from 'three';
import type { Lauf } from '../../src/world/pfotenhalt.js';

type Netz = { netz: SkinnedMesh; bindepunkt(i: number): Vector3; ort(i: number): Vector3 };
const grad = 180 / Math.PI;
const mittel = (p: Vector3[]) => p.reduce((s, v) => s.add(v), new Vector3()).divideScalar(p.length);

export function ansatz(k: Netz, ecken: number[]) {
  const kanten = new Map(ecken.map(i => [i, new Set<number>()]));
  const idx = k.netz.geometry.index!.array;
  for (let n = 0; n < idx.length; n += 3) {
    if (!kanten.has(idx[n])) continue;
    for (let a = 0; a < 3; a++) {
      const i = idx[n + a], j = idx[n + (a + 1) % 3];
      kanten.get(i)!.add(j); kanten.get(j)!.add(i);
    }
  }
  // Im triangulierten Schlauch haben die Randpunkte vier Nachbarn, innen sechs.
  const rand = ecken.filter(i => kanten.get(i)!.size === 4);
  assert.equal(rand.length, 12);
  const ring = new Set([rand[0]]);
  for (const i of ring) for (const j of kanten.get(i)!) if (rand.includes(j)) ring.add(j);
  assert.equal(ring.size, 6);
  const enden = [[...ring], rand.filter(i => !ring.has(i))].map(ids => ({
    ids, mitte: mittel(ids.map(k.bindepunkt)),
  })).sort((a, b) => b.mitte.z - a.mitte.z);
  return { ecken, wurzel: enden[0], spitze: enden[1] };
}

// Nächster Punkt auf einem echten Dreieck, auch im Inneren. In allen
// Folgebildern genau dieser Materialpunkt, kein Wechsel zum nächsten Nachbarn.
function nachbar(f: Netz, p: Vector3) {
  const idx = f.netz.geometry.index!.array, t = new Triangle(), q = new Vector3();
  let ab = Infinity, ids: number[] = [];
  for (let n = 0; n < idx.length; n += 3) {
    t.set(f.bindepunkt(idx[n]), f.bindepunkt(idx[n + 1]), f.bindepunkt(idx[n + 2]));
    if (!t.getArea()) continue;
    const d = t.closestPointToPoint(p, q).distanceToSquared(p);
    if (d < ab) { ab = d; ids = [idx[n], idx[n + 1], idx[n + 2]]; }
  }
  assert.equal(ids.length, 3);
  const dreieck = (ort: Netz['ort']) => new Triangle(ort(ids[0]).clone(), ort(ids[1]).clone(), ort(ids[2]).clone());
  const ruhe = dreieck(f.bindepunkt), punkt = ruhe.closestPointToPoint(p, q);
  const bary = ruhe.getBarycoord(punkt, new Vector3());
  if (!bary) throw new Error('Keine Flächenkoordinaten der Zehe');
  const { skinIndex, skinWeight } = f.netz.geometry.attributes;
  const anteile: Record<string, number> = {};
  ids.forEach((i, e) => {
    for (let s = 0; s < skinIndex.itemSize; s++) {
      const w = skinWeight.getComponent(i, s) * bary.getComponent(e);
      if (!w) continue;
      const name = f.netz.skeleton.bones[skinIndex.getComponent(i, s)].name;
      anteile[name] = (anteile[name] ?? 0) + w;
    }
  });
  return { ids, bary, punkt, anteile, normale: ruhe.getNormal(new Vector3()), jetzt: () => dreieck(f.ort) };
}

export function zehenprobe(l: Lauf, gruppen: number[][], f: Netz, k: Netz, band: number) {
  const s = k.netz.skeleton;
  assert.equal(s, f.netz.skeleton);
  const ff = s.bones.findIndex(b => b.name === l.pfote), ik = s.bones.findIndex(b => b.name === l.fuss);
  assert.ok(ff >= 0 && ik >= 0);
  assert.equal(s.bones[ff].parent, s.bones[ik]);
  const bindung = new Vector3().setFromMatrixPosition(s.boneInverses[ff].clone().invert());
  const matrix = (i: number) => new Matrix4().multiplyMatrices(s.bones[i].matrixWorld, s.boneInverses[i]);
  const nick = (m: Matrix4) => {
    const v = new Vector3(0, 0, -1).transformDirection(m);
    return grad * Math.atan2(v.y, -v.z);
  };
  const zehen = gruppen.map(g => ansatz(k, g)).sort((a, b) => a.wurzel.mitte.x - b.wurzel.mitte.x);
  const reihe = zehen.map(({ ecken, wurzel, spitze }) => {
    const haut = nachbar(f, wurzel.mitte);
    // Nach den vier realen Wurzelmitten quer zur Laufrichtung zuordnen.
    // Liegt das nächste Dreieck an einem anderen Zeh, den Vergleich kennzeichnen.
    const quer = (z: typeof zehen[number]) => Math.abs(z.wurzel.mitte.x - haut.punkt.x);
    const gleicherZeh = zehen.every(z => z.wurzel === wurzel || quer(z) > Math.abs(wurzel.mitte.x - haut.punkt.x));
    const lage = () => {
      const m = matrix(ff), t = haut.jetzt(), w = haut.bary;
      const p = t.a.clone().multiplyScalar(w.x).addScaledVector(t.b, w.y).addScaledVector(t.c, w.z);
      const normal = t.getNormal(new Vector3());
      assert.ok(normal.lengthSq() > 0, 'Fellfläche im Walk entartet');
      const a = mittel(wurzel.ids.map(i => k.ort(i).clone()));
      const b = mittel(spitze.ids.map(i => k.ort(i).clone()));
      const achse = b.sub(a);
      return {
        ffGrad: nick(m), fussGrad: nick(matrix(ik)), kralleGrad: grad * Math.atan2(achse.y, -achse.z),
        hautWinkelGrad: grad * normal.angleTo(haut.normale.clone().transformDirection(m)),
        abstandMm: a.distanceTo(p) * 1000, driftMm: p.distanceTo(haut.punkt.clone().applyMatrix4(m)) * 1000,
        wurzelFehlerMm: a.distanceTo(wurzel.mitte.clone().applyMatrix4(m)) * 1000,
      };
    };
    let vorher: ReturnType<typeof lage>;
    const zeiten: { art: string; von: number; bis: number; abPhase: number; bisPhase: number;
      tiefMm: number; driftMaxMm: number; hautWinkelMaxGrad: number; ffMinGrad: number; ffMaxGrad: number;
      fussZuZeheMaxGrad: number; fuehrungMaxGrad: number; wurzelFehlerMaxMm: number }[] = [];
    let tief: { mm: number; bild: number; phase: number; index: number; bindungMm: number; hubMm: number;
      drehungMm: number; restMm: number; vor: ReturnType<typeof lage>; nach: ReturnType<typeof lage> } | undefined;
    return {
      vor() { vorher = lage(); },
      nach(bild: number, phase: number, fest: boolean, kontakt: string) {
        const nach = lage();
        let y = Infinity, index = -1;
        for (const i of ecken) {
          const h = k.ort(i).y;
          if (h < y) { index = i; y = h; }
        }
        assert.ok(Number.isFinite(y));
        const mm = y * 1000;
        if (!tief || mm < tief.mm) {
          // Dieselbe Ecke: Bindehöhe + Hub des FF-Ursprungs + Drehanteil am Hebelarm.
          const p = k.bindepunkt(index), m = matrix(ff), achse = bindung.clone().applyMatrix4(m);
          const bindungMm = p.y * 1000, hubMm = (achse.y - bindung.y) * 1000;
          const drehungMm = (p.clone().applyMatrix4(m).y - achse.y - (p.y - bindung.y)) * 1000;
          tief = { mm, bild, phase, index, bindungMm, hubMm, drehungMm, restMm: mm - bindungMm - hubMm - drehungMm, vor: vorher, nach };
        }
        const art = [fest ? 'Halt' : 'frei', kontakt, y < -band ? 'Schnitt' : y > band ? 'Luft' : 'Band'].join('/');
        const fussZuZehe = Math.abs(nach.ffGrad - nach.fussGrad), fuehrung = Math.abs(nach.ffGrad - vorher.ffGrad);
        const z = zeiten.at(-1);
        if (z?.art === art) {
          z.bis = bild; z.bisPhase = phase; z.tiefMm = Math.min(z.tiefMm, mm);
          z.driftMaxMm = Math.max(z.driftMaxMm, nach.driftMm);
          z.hautWinkelMaxGrad = Math.max(z.hautWinkelMaxGrad, nach.hautWinkelGrad);
          z.ffMinGrad = Math.min(z.ffMinGrad, nach.ffGrad); z.ffMaxGrad = Math.max(z.ffMaxGrad, nach.ffGrad);
          z.fussZuZeheMaxGrad = Math.max(z.fussZuZeheMaxGrad, fussZuZehe);
          z.fuehrungMaxGrad = Math.max(z.fuehrungMaxGrad, fuehrung);
          z.wurzelFehlerMaxMm = Math.max(z.wurzelFehlerMaxMm, nach.wurzelFehlerMm);
        } else zeiten.push({ art, von: bild, bis: bild, abPhase: phase, bisPhase: phase, tiefMm: mm,
          ffMinGrad: nach.ffGrad, ffMaxGrad: nach.ffGrad, fussZuZeheMaxGrad: fussZuZehe,
          fuehrungMaxGrad: fuehrung, wurzelFehlerMaxMm: nach.wurzelFehlerMm,
          driftMaxMm: nach.driftMm, hautWinkelMaxGrad: nach.hautWinkelGrad });
      },
      bilanz: () => ({ wurzel: wurzel.ids, spitze: spitze.ids, kralle: { [l.pfote]: 1 }, fuss: l.fuss,
        fell: { gleicherZeh, ecken: haut.ids, bary: haut.bary.toArray(), gewichte: haut.anteile,
          abstandBindungMm: 1000 * wurzel.mitte.distanceTo(haut.punkt) }, tief, zeiten }),
    };
  });
  return {
    vor: () => reihe.forEach(z => z.vor()),
    nach: (i: number, phase: number, fest: boolean, kontakt: string) => reihe.forEach(z => z.nach(i, phase, fest, kontakt)),
    bilanz: () => reihe.map(z => z.bilanz()),
  };
}
