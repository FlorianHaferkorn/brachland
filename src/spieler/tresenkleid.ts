/**
 * D1844 · Der Wirt am Tresen trägt Hemd und Weste, die in genau dieser Haltung geschnitten sind, statt des im Stand
 * genähten und verbogenen Kleids. Dazu kommen ein eigener Hals und die Korrekturform seiner Hände. Beides liegt im
 * Binderaum und hängt an denselben Knochen, es atmet also mit. Gepackt von `tools/schneiderei/tresenpaket.mjs`.
 */
import * as T from 'three';

export const TRESENKLEID = '/figuren/held/m-wirt-tresen.glb';
/** Versatz in Hundertstelmillimetern (`_VERSATZ`). */
const VERSATZ = 1e-5;

function findeNetz(scene: T.Object3D, name: string): T.SkinnedMesh | undefined {
  const o = scene.getObjectByName(name);
  return o instanceof T.SkinnedMesh ? o : undefined;
}

/** Kopfnetz mit Korrekturform auf eigener Geometrie. `null`, wenn die Form nicht zu dieser Figur gehört. */
export function korrigiereForm(kopf: T.SkinnedMesh, form: T.Object3D): T.BufferGeometry | null {
  if (!(form instanceof T.Points)) return null;
  const g = kopf.geometry, alt = g.getAttribute('position'), normal = g.getAttribute('normal');
  const { position: ort, _versatz: weg, _neun: neu, _nr: nr } = form.geometry.attributes;
  if (!ort || !weg || !neu || !nr || alt.count !== form.userData.kopfecken) return null;
  const p = new Float32Array(alt.count * 3), n = new Float32Array(alt.count * 3);
  for (let i = 0; i < alt.count; i++) for (let j = 0; j < 3; j++) { p[3 * i + j] = alt.getComponent(i, j); n[3 * i + j] = normal.getComponent(i, j); }
  for (let k = 0; k < nr.count; k++) {
    const i = nr.getX(k);
    if (Math.hypot(p[3 * i]! - ort.getX(k), p[3 * i + 1]! - ort.getY(k), p[3 * i + 2]! - ort.getZ(k)) > .001) return null;
    for (let j = 0; j < 3; j++) { p[3 * i + j]! += weg.getComponent(k, j) * VERSATZ; n[3 * i + j] = neu.getComponent(k, j); }
  }
  const eigen = new T.BufferGeometry();
  for (const [name, feld] of Object.entries(g.attributes)) eigen.setAttribute(name, feld);
  eigen.setAttribute('position', new T.BufferAttribute(p, 3)); eigen.setAttribute('normal', new T.BufferAttribute(n, 3));
  eigen.setIndex(g.index); eigen.morphAttributes = { ...g.morphAttributes }; eigen.morphTargetsRelative = g.morphTargetsRelative;
  eigen.userData = g.userData; for (const t of g.groups) eigen.addGroup(t.start, t.count, t.materialIndex);
  return eigen;
}

/** Nur noch die Hose aus dem Schneiderkleid zeigen: Hemd und Weste kommen aus dem Tresenkleid. */
function nurHose(kleid: T.SkinnedMesh): T.BufferGeometry | null {
  const g = kleid.geometry, bahnen = kleid.userData.bahnen as Record<string, [number, number]> | undefined, index = g.index;
  if (!bahnen || !index) return null;
  const teile = Object.entries(bahnen).filter(([name]) => name.startsWith('hose')).map(([, [ab, zahl]]) => index.array.slice(ab, ab + zahl));
  const feld = new Uint32Array(teile.reduce((s, t) => s + t.length, 0)); let ab = 0;
  for (const t of teile) { feld.set(t, ab); ab += t.length; }
  const eigen = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) eigen.setAttribute(name, a);
  eigen.setIndex(new T.BufferAttribute(feld, 1)); eigen.morphAttributes = { ...g.morphAttributes }; eigen.morphTargetsRelative = g.morphTargetsRelative;
  return eigen;
}

/** Zieht der Figur das Tresenkleid an. Rückgabe: wieder ausziehen. */
export function legeTresenkleidAn(scene: T.Object3D, paket: T.Object3D): (() => void) | undefined {
  const kopf = findeNetz(scene, 'Kopf'), alt = findeNetz(scene, 'SchneiderKleid'), stoff = paket.getObjectByName('TresenKleid'), form = paket.getObjectByName('TresenForm'), hals = paket.getObjectByName('TresenHals');
  if (!kopf || !alt || !form || !(stoff instanceof T.Mesh) || !(hals instanceof T.Mesh)) return;
  const haende = korrigiereForm(kopf, form), hose = nurHose(alt), namen = stoff.userData.namen as string[] | undefined;
  if (!haende || !hose || !namen) { console.warn('Tresenkleid passt nicht zu dieser Figur'); return; }
  const platz = new Map(kopf.skeleton.bones.map((b, i) => [b.name, i])), material = (stoff.material as T.MeshStandardMaterial).clone();
  material.side = T.DoubleSide; // Man sieht in die Manschetten und unter den Kragen.
  const haenge = (quelle: T.Mesh, name: string, m: T.Material) => {
    const g = (quelle.geometry as T.BufferGeometry).clone(), gelenk = g.getAttribute('skinIndex');
    for (let i = 0; i < gelenk.count; i++) for (let j = 0; j < 4; j++) gelenk.setComponent(i, j, platz.get(namen[gelenk.getComponent(i, j)]!) ?? 0);
    const netz = new T.SkinnedMesh(g, m);
    netz.name = name; netz.castShadow = netz.receiveShadow = true; netz.frustumCulled = false; netz.userData.heldEigen = true;
    kopf.parent!.add(netz); netz.position.copy(kopf.position); netz.quaternion.copy(kopf.quaternion); netz.scale.copy(kopf.scale);
    netz.bind(kopf.skeleton, kopf.bindMatrix);
    return netz;
  };
  // Der Hals setzt am offenen Rand des Gesichtsnetzes an und trägt dasselbe Hautmaterial, sonst sitzt das Gesicht wie eine Maske darauf.
  const netze = [haenge(stoff, 'TresenKleid', material), haenge(hals, 'TresenHals', [kopf.material].flat()[0]!)];
  const vorher = { kopf: kopf.geometry, kleid: alt.geometry };
  kopf.geometry = haende; alt.geometry = hose;
  return () => {
    kopf.geometry = vorher.kopf; alt.geometry = vorher.kleid;
    for (const n of netze) { n.removeFromParent(); n.geometry.dispose(); }
    material.dispose(); haende.dispose(); hose.dispose();
  };
}

/** Hautton am Tresen: ein Faktor für das Gesicht und einer für die Hände, dazu die eigene Verdeckung, durch vier geteilt. */
export function tresenTonkarte(paket: T.Object3D): T.Texture | null {
  const form = paket.getObjectByName('TresenForm');
  return form instanceof T.Points ? (form.material as T.PointsMaterial).map : null;
}
