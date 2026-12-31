/** Nur wolfsohle76 --profil. Untere Kontur der linken Vorderpfote.
 * Bindekoordinaten bestimmen den Ausschnitt, die Höhe kommt aus dem
 * jeweiligen Walk-Bild. Die zwei Achsen sind keine anatomische Einteilung. */
import assert from 'node:assert/strict';
import { Vector3, type SkinnedMesh } from 'three';
import { ansatz } from './wolfzehe90.js';

type Netz = { netz: SkinnedMesh; listen: number[][]; bindepunkt(i: number): Vector3; ort(i: number): Vector3 };
type Probe = { y: number; orte?: Map<number, Vector3> };
type Punkt = { a: number; b: number; t: number };

// Pro Streifen liegt das Minimum eines linear verformten Dreiecks an
// einer Originalecke oder am Schnitt einer Kante mit dem Streifenrand.
// Die Schnittpunkte behalten im Walk ihre Materialkoordinaten.
function streifen(achse: 'x' | 'z', marken: Vector3[], bindung: Map<number, Vector3>, kanten: [number, number][]) {
  const werte = [...bindung.values()].map(p => p[achse]);
  const min = Math.min(...werte), max = Math.max(...werte);
  const grenzen = [...new Set([min, max, ...marken.map(p => p[achse]).filter(x => x > min && x < max)])].sort((a, b) => a - b);
  const teile = grenzen.slice(1).map((bis, i) => {
    const ab = grenzen[i], punkte: Punkt[] = [];
    for (const [a, p] of bindung) if (p[achse] >= ab && p[achse] <= bis) punkte.push({ a, b: a, t: 0 });
    for (const [a, b] of kanten) {
      const x = bindung.get(a)![achse], y = bindung.get(b)![achse];
      for (const rand of [ab, bis]) if (rand > Math.min(x, y) && rand < Math.max(x, y)) {
        punkte.push({ a, b, t: (rand - x) / (y - x) });
      }
    }
    return punkte;
  });
  return { grenzenMm: grenzen.map(x => x * 1000), teile };
}

export function profilFFL(haut: Netz, glanz: Netz, gruppen: number[][], gewichte: (i: number) => Record<string, number>) {
  const s = haut.netz.skeleton;
  assert.equal(s, glanz.netz.skeleton);
  const gelenk = (name: string) => {
    const i = s.bones.findIndex(b => b.name === name);
    assert.ok(i >= 0);
    return new Vector3().setFromMatrixPosition(s.boneInverses[i].clone().invert());
  };
  const ff = gelenk('FFL'), ik = gelenk('IKFrontLegL');
  const krallen = gruppen.map(g => ansatz(glanz, g)).sort((a, b) => a.wurzel.mitte.x - b.wurzel.mitte.x);
  const wurzeln = krallen.map(k => k.wurzel.mitte);
  const bindung = (t: Netz) => new Map(t.listen[0].map(i => [i, t.bindepunkt(i)] as const));
  const fell = bindung(haut), horn = bindung(glanz);
  const direkt = new Set(haut.listen[0].filter(i => gewichte(i).FFL > 0));
  assert.ok(direkt.size && krallen.length === 4);
  const idx = haut.netz.geometry.index!.array, kanten = new Map<string, [number, number]>();
  const rand = new Set<number>();
  for (let i = 0; i < idx.length; i += 3) {
    const ids = [idx[i], idx[i + 1], idx[i + 2]];
    if (!ids.every(a => fell.has(a))) {
      for (const a of ids) if (fell.has(a)) rand.add(a);
      continue;
    }
    for (const [n, a] of ids.entries()) {
      const b = ids[(n + 1) % 3];
      kanten.set(Math.min(a, b) + '/' + Math.max(a, b), [a, b]);
    }
  }
  const quer = streifen('x', wurzeln, fell, [...kanten.values()]);
  const laengs = streifen('z', [ff, ik, ...wurzeln], fell, [...kanten.values()]);
  const minimum = (orte: Map<number, Vector3>, ids: Iterable<number>) => {
    let index = -1, y = Infinity;
    for (const i of ids) if (orte.get(i)!.y < y) { index = i; y = orte.get(i)!.y; }
    return index < 0 ? null : { index, mm: y * 1000 };
  };
  const tiefInBindung = minimum(fell, fell.keys())!;
  function profil(h: Map<number, Vector3>, k: Map<number, Vector3>) {
    const unten = (punkte: Punkt[]) => {
      let alle = Infinity, zehe = Infinity;
      for (const { a, b, t } of punkte) {
        const y = h.get(a)!.y + t * (h.get(b)!.y - h.get(a)!.y);
        alle = Math.min(alle, y);
        if (direkt.has(a) && direkt.has(b)) zehe = Math.min(zehe, y);
      }
      return [Number.isFinite(alle) ? alle * 1000 : null, Number.isFinite(zehe) ? zehe * 1000 : null];
    };
    const hautMin = minimum(h, h.keys())!, mitFFL = minimum(h, direkt)!;
    const querMm = quer.teile.map(unten), laengsMm = laengs.teile.map(unten);
    // Jede Ecke muss in beiden Profilen enthalten sein, auch in Bindepose.
    for (const reihe of [querMm, laengsMm]) {
      assert.equal(Math.min(...reihe.map(p => p[0] ?? Infinity)), hautMin.mm);
      assert.equal(Math.min(...reihe.map(p => p[1] ?? Infinity)), mitFFL.mm);
    }
    return { hautMin, gewichte: gewichte(hautMin.index), mitFFL, rand: minimum(h, rand), querMm, laengsMm,
      aktuelleEckeInBindungMm: fell.get(hautMin.index)!.y * 1000, bindetiefpunktJetztMm: h.get(tiefInBindung.index)!.y * 1000,
      krallen: krallen.map(g => minimum(k, g.ecken)!) };
  }
  const bindepose = profil(fell, horn);
  const bilder: { bild: number; phase: number; stand: boolean; fest: boolean; profil: ReturnType<typeof profil> }[] = [];
  return {
    bild(bild: number, phase: number, stand: boolean, fest: boolean, [h, k]: Probe[]) {
      const p = profil(h.orte!, k.orte!);
      assert.equal(p.hautMin.mm, h.y * 1000);
      assert.equal(Math.min(...p.krallen.map(t => t.mm)), k.y * 1000);
      bilder.push({ bild, phase, stand, fest, profil: p });
    },
    bilanz: () => ({ hautEcken: fell.size, mitFFL: direkt.size, randEcken: rand.size, krallenEcken: horn.size,
      querGrenzenMm: quer.grenzenMm, laengsGrenzenMm: laengs.grenzenMm,
      reihenfolge: 'Haut der Laufkette, davon Punkte mit FFL-Gewicht an beiden Kantenenden. Fehlende Probe = null.',
      krallenNachX: krallen.map(g => g.wurzel.ids), bindepose, bilder }),
  };
}
