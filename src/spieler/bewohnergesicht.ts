import * as THREE from 'three';

export type Gesichtsprofil = 'magd' | 'wart' | 'wirt';

// Beidseitige Verschiebung in Metern. Nase positiv bedeutet nach vorne.
const PROFILE = {
  magd: { kiefer: -.0035, wange: .0026, nase: .0016 },
  wart: { kiefer: .0044, wange: -.0025, nase: .0027 },
  wirt: { kiefer: .0022, wange: .0041, nase: -.0019 },
} satisfies Record<Gesichtsprofil, { kiefer: number; wange: number; nase: number }>;

const varianten = new WeakMap<THREE.BufferGeometry, Map<Gesichtsprofil, THREE.BufferGeometry>>();
const urspruenge = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const weich = THREE.MathUtils.smoothstep;
const fenster = (x: number, a: number, b: number, c: number, d: number) =>
  weich(x, a, b) * (1 - weich(x, c, d));

/** Nur die vermessenen Köpfe der beiden leichten Bauernmodelle, gepackt oder vom Körpermaß
 * schon in Meter gebracht (D1728). */
function form(quelle: THREE.BufferGeometry, profil: Gesichtsprofil): THREE.BufferGeometry | undefined {
  const pos = quelle.getAttribute('position'), norm = quelle.getAttribute('normal');
  const weiblich = profil === 'magd';
  const anzahl = weiblich ? 1019 : 1021;
  const meter = quelle.userData.meter === true;
  if (!pos || !norm || pos.count !== anzahl || !(meter || pos.normalized && pos.array instanceof Int16Array)
    || quelle.morphAttributes.position?.length) return;
  const mass = meter ? 1 : weiblich ? .14041948 : .13773489;
  const mitteY = meter ? 0 : weiblich ? 1.62637580 : 1.67234188;
  const mitteZ = meter ? 0 : weiblich ? .00049684 : .00400088;
  const nachUnten = weiblich ? 0 : .044;
  const { kiefer, wange, nase } = PROFILE[profil];

  function versatz(x: number, y: number, z: number, ziel: THREE.Vector3) {
    const seite = Math.abs(x * mass);
    const hoch = y * mass + mitteY - nachUnten;
    const vorne = -(z * mass + mitteZ);
    const kieferanteil = fenster(hoch, 1.535, 1.549, 1.561, 1.583)
      * fenster(seite, .026, .039, .053, .071) * weich(vorne, .025, .060)
      * (1 - weich(hoch, 1.552, 1.566) * (1 - weich(seite, .038, .046)));
    const wangenanteil = fenster(hoch, 1.576, 1.596, 1.616, 1.635)
      * fenster(seite, .039, .048, .060, .072) * weich(vorne, .031, .057);
    const nasenanteil = fenster(hoch, 1.602, 1.612, 1.624, 1.635)
      * (1 - weich(seite, .010, .025)) * weich(vorne, .098, .110);
    return ziel.set(Math.sign(x) * (kiefer * kieferanteil + wange * wangenanteil) / mass, 0, -nase * nasenanteil / mass);
  }

  const geo = quelle.clone();
  const punkte = new Float32Array(anzahl * 3), normalen = new Float32Array(anzahl * 3);
  const delta = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const ableitung = new THREE.Matrix3(), eps = .000014 / mass;
  for (let i = 0; i < anzahl; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    versatz(x, y, z, delta);
    punkte.set([x + delta.x, y, z + delta.z], i * 3);
    n.fromBufferAttribute(norm, i);
    if (delta.lengthSq() > 0) {
      // Die vorhandenen, geglätteten Normalen mit derselben Deformation
      // transformieren. UV-Duplikate brauchen keine neue Normalenmittelung.
      const dx = versatz(x + eps, y, z, a).sub(versatz(x - eps, y, z, b)).multiplyScalar(.5 / eps);
      const xx = dx.x, zx = dx.z;
      const dy = versatz(x, y + eps, z, a).sub(versatz(x, y - eps, z, b)).multiplyScalar(.5 / eps);
      const xy = dy.x, zy = dy.z;
      const dz = versatz(x, y, z + eps, a).sub(versatz(x, y, z - eps, b)).multiplyScalar(.5 / eps);
      ableitung.set(1 + xx, xy, dz.x, 0, 1, 0, zx, zy, 1 + dz.z).invert().transpose();
      n.applyMatrix3(ableitung).normalize();
    }
    normalen.set([n.x, n.y, n.z], i * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(punkte, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normalen, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Wiederholte Wahl und Rücknahme bleiben ohne kumulative Verformung. */
export function legeGesichtsformAn(mesh: THREE.SkinnedMesh, profil?: Gesichtsprofil): void {
  if (mesh.name !== 'Kopf') return;
  const basis = urspruenge.get(mesh.geometry) ?? mesh.geometry;
  if (!profil) { mesh.geometry = basis; return; }
  let cache = varianten.get(basis);
  if (!cache) { cache = new Map(); varianten.set(basis, cache); }
  let variante = cache.get(profil);
  if (!variante) {
    variante = form(basis, profil);
    if (!variante) { mesh.geometry = basis; return; }
    cache.set(profil, variante);
    urspruenge.set(variante, basis);
  }
  mesh.geometry = variante;
}
