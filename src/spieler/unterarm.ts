/**
 * D1351 — Der Unterarm dreht sich mit der Hand. Elle und Speiche verteilen eine Drehung der Hand auf ihre ganze Länge; das Skelett der Figuren
 * hat dafür nur das Handgelenk. Dort steckten an Axt und Speer 50 bis 130° in fünf Zentimetern: Ärmel und Haut schnürten ein wie ein Bonbonpapier,
 * und die Hand sass schief vor der Manschette. Zwei Zwischenknochen je Arm (Mitte und Handgelenk) übernehmen sie jetzt stufenlos ab dem Ellbogen.
 * Die Ecken werden beim Laden umgehängt, die Figurdateien bleiben, wie sie sind. In der Ruhelage ändert sich keine Ecke.
 */
import * as THREE from 'three';
import { legeAermelAn } from './aermel.js';

const _q = new THREE.Quaternion(), _p = new THREE.Vector3();
const VOLL = 2 * Math.PI;
/** Weiter dreht der Ärmel nicht in eine Richtung, rad (230°). Darüber nimmt er den kürzeren Weg andersherum. */
const GRENZE = 230 * Math.PI / 180;

/**
 * Drehung der Hand gegen ihre Ruhelage um die Achse des Unterarms, rad. Eine halbe Umdrehung links und rechts herum ist dieselbe Haltung der Hand, aber nicht
 * derselbe Ärmel: Genommen wird der Weg, der an `zuletzt` anschliesst, sonst schlüge der Ärmel bei 180° in einem Bild um.
 */
export function handdrall(hand: THREE.Quaternion, ruheInvers: THREE.Quaternion, achse: THREE.Vector3, zuletzt: number): number {
  _q.copy(hand).multiply(ruheInvers);
  const x = 2 * Math.atan2(_q.x * achse.x + _q.y * achse.y + _q.z * achse.z, _q.w), kurz = x - Math.round(x / VOLL) * VOLL;
  const nah = kurz + Math.round((zuletzt - kurz) / VOLL) * VOLL;
  return Math.abs(nah) <= GRENZE ? nah : kurz;
}

// Im Bildpfad keinen Such-Callback pro Gelenk erzeugen.
function geschwister(k: THREE.Bone, name: string) {
  const kinder = k.parent?.children;
  if (kinder) for (let i = 0; i < kinder.length; i++) if (kinder[i].name === name) return kinder[i];
}

/** Folgt der Hand neben ihm im Baum, sobald seine Matrix gebraucht wird; niemand muss ihn stellen. */
export class Drallknochen extends THREE.Bone {
  hand = ''; anteil = 0; private drall = 0;
  readonly achse = new THREE.Vector3(0, 1, 0); readonly ruheInvers = new THREE.Quaternion();
  override updateMatrix(): void {
    const h = geschwister(this, this.hand);
    if (h) this.quaternion.setFromAxisAngle(this.achse, this.anteil * (this.drall = handdrall(h.quaternion, this.ruheInvers, this.achse, this.drall)));
    super.updateMatrix();
  }
  override copy(quelle: this, tief?: boolean): this {
    super.copy(quelle, tief);
    this.hand = quelle.hand; this.anteil = quelle.anteil; this.achse.copy(quelle.achse); this.ruheInvers.copy(quelle.ruheInvers);
    return this;
  }
}

/** Anteil der drei Knochen (Unterarm, Mitte, Handgelenk) an einer Ecke, `s` = 0 am Ellbogen, 1 am Handgelenk. Der Ellbogen selbst bleibt ruhig. */
export function anteile(s: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, (s - 0.08) / 0.84)) * 2;
  return t <= 1 ? [1 - t, t, 0] : [0, 2 - t, t - 1];
}

/** D1690 · Die steife Manschette (rund 70 mm bei 284 mm Unterarm)
 * dreht als Ganzes. Setzung mit Reserve für die obere Naht bei 72 %. */
export function manschettenanteile(s: number): [number, number, number] {
  return anteile(s * .92 / .72);
}

/** D1690, D1735: Figuren im Schnitt aus `tools/schneiderei`. */
const geschneidert = (m: THREE.Object3D): boolean => m.userData.bau === 'foersterSchneider' || m.userData.bau === 'wirtSchneider';
const umgehaengt = new WeakSet<THREE.BufferGeometry>();
function haengeUm(netz: THREE.SkinnedMesh, arme: { arm: number; mitte: number; ende: number; achse: THREE.Vector3; laenge: number; invers: THREE.Matrix4 }[]): void {
  const g = netz.geometry, P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
  if (!P || !J || !W || umgehaengt.has(g)) return;
  umgehaengt.add(g);
  // Schuhe, Hose, Rock: Ohne Ecke am Unterarm bleiben die Felder, wie sie sind.
  const amArm = () => { for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0 && arme.some(a => a.arm === J.getComponent(i, k))) return true; return false; };
  if (!amArm()) return;
  const manschette = geschneidert(netz);
  const n = P.count, j = new Uint8Array(n * 4), w = manschette ? new Float32Array(n * 4) : new Uint16Array(n * 4), summe = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    summe.clear();
    for (let k = 0; k < 4; k++) {
      const v = W.getComponent(i, k), b = J.getComponent(i, k);
      if (v <= 0) continue;
      const a = arme.find(e => e.arm === b);
      if (!a) { summe.set(b, (summe.get(b) ?? 0) + v); continue; }
      const s = _p.fromBufferAttribute(P, i).applyMatrix4(netz.bindMatrix).applyMatrix4(a.invers).dot(a.achse) / a.laenge;
      (manschette ? manschettenanteile(s) : anteile(s)).forEach((t, q) => { if (t > 0) { const z = [a.arm, a.mitte, a.ende][q]; summe.set(z, (summe.get(z) ?? 0) + v * t); } });
    }
    const beste = [...summe].sort((x, y) => y[1] - x[1]).slice(0, 4), ganz = beste.reduce((x, y) => x + y[1], 0) || 1;
    // Die Schneiderbahn wird beim Bau iterativ aus dem Stand zurückgerechnet.
    // Eine zweite 16-Bit-Rundung im Drall kann zwischen zwei Werten pendeln.
    if (manschette) {
      beste.forEach(([b, v], k) => { j[i * 4 + k] = b; w[i * 4 + k] = v / ganz; });
      continue;
    }
    let rest = 65535;
    beste.forEach(([b, v], k) => { const r = Math.min(rest, Math.round(v / ganz * 65535)); j[i * 4 + k] = b; w[i * 4 + k] = r; rest -= r; });
    w[i * 4] += rest;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, !manschette));
}

// D1690 · Quasistatische Auflage auf dem Spann, ohne Reibverzug.
// R5, Kontaktprobe am langen Bein in 5-mm-Schritten. Bei 44° zwischen
// Knöchel–Knie und Knöchel–Ballen braucht der Umschlag 140 mm Hub,
// bei 61° noch 85 mm. Im gestreckten Fuß drückt die Ferse von hinten.
// Stetige Näherung in m, mit Reserve für die seitliche Fußdrehung.
class Saumknochen extends THREE.Bone {
  fuss = '';
  readonly zumKnie = new THREE.Vector3();
  readonly zumBallen = new THREE.Vector3();
  override updateMatrix(): void {
    const fuss = geschwister(this, this.fuss);
    if (fuss) {
      const cos = _p.copy(this.zumBallen).applyQuaternion(fuss.quaternion).dot(this.zumKnie);
      const winkel = Math.acos(THREE.MathUtils.clamp(cos, -1, 1)) * THREE.MathUtils.RAD2DEG;
      const hub = .043 * THREE.MathUtils.smoothstep(104 - winkel, 0, 36)
        + .105 * THREE.MathUtils.smoothstep(74 - winkel, 0, 32)
        + .016 * THREE.MathUtils.smoothstep(winkel, 111.5, 123);
      this.position.copy(this.zumKnie).multiplyScalar(hub);
    }
    super.updateMatrix();
  }
  override copy(quelle: this, tief?: boolean): this {
    super.copy(quelle, tief);
    this.fuss = quelle.fuss;
    this.zumKnie.copy(quelle.zumKnie);
    this.zumBallen.copy(quelle.zumBallen);
    return this;
  }
}

const amSchaft = new WeakSet<THREE.BufferGeometry>();
function saumAnlegen(m: THREE.SkinnedMesh): void {
  // Das Nahmodell teilt die Knochen der Fernfigur. Die zusätzlichen
  // Matrizen braucht nur das Netz der drei Schnittteile.
  const g = m.geometry, { bones, boneInverses } = m.skeleton;
  const j = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), p = g.getAttribute('position');
  const neu = [...bones], invers = [...boneInverses];
  for (const s of ['l', 'r']) {
    const a = bones.findIndex(b => b.name === 'calf_' + s);
    const fuss = bones.find(b => b.name === 'foot_' + s);
    const ballen = bones.find(b => b.name === 'ball_' + s);
    if (!fuss || !ballen || fuss.parent !== bones[a] || ballen.parent !== fuss) continue;
    const name = 'hosensaum_' + s;
    let k = bones[a].children.find(b => b.name === name);
    if (!(k instanceof Saumknochen)) {
      const saum = new Saumknochen();
      saum.name = name;
      saum.fuss = fuss.name;
      saum.zumKnie.copy(fuss.position).normalize().negate();
      saum.zumBallen.copy(ballen.position).normalize();
      bones[a].add(saum);
      k = saum;
    }
    const nr = neu.length;
    neu.push(k as THREE.Bone);
    invers.push(boneInverses[a].clone());
    if (amSchaft.has(g)) continue;
    const achse = fuss.position.clone().normalize().negate();
    for (let i = 0; i < p.count; i++) {
      if (j.getX(i) !== a || w.getW(i) !== 0) continue;
      const h = _p.fromBufferAttribute(p, i).applyMatrix4(m.bindMatrix)
        .applyMatrix4(boneInverses[a]).sub(fuss.position).dot(achse);
      // Der Umschlag bleibt starr, die Stauchung verteilt sich bis
      // 31,5 cm über dem Knöchel über den Gewichtsanteil der Wade.
      const fest = THREE.MathUtils.smoothstep(h, .085, .315);
      if (fest === 1) continue;
      const anteil = w.getX(i) * (1 - fest);
      j.setW(i, nr);
      w.setX(i, w.getX(i) - anteil);
      w.setW(i, anteil);
    }
  }
  amSchaft.add(g);
  m.skeleton = new THREE.Skeleton(neu, invers);
}

/** Setzt die Zwischenknochen in alle Skelette unter `figur`. Mehrfach aufgerufen geschieht nichts. Netze gleicher Knochen behalten ihr gemeinsames Skelett. */
export function drehtMit(figur: THREE.Object3D): void {
  const neu = new Map<THREE.Skeleton, { sk: THREE.Skeleton; arme: Parameters<typeof haengeUm>[1] } | null>();
  figur.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || m.skeleton.bones.some(b => b instanceof Drallknochen)) return;
    let e = neu.get(m.skeleton);
    if (e === undefined) {
      const { bones, boneInverses } = m.skeleton, b2 = [...bones], i2 = [...boneInverses], arme: Parameters<typeof haengeUm>[1] = [];
      for (const s of ['r', 'l'] as const) {
        const a = bones.findIndex(b => b.name === `lowerarm_${s}`), h = bones.findIndex(b => b.name === `hand_${s}`);
        if (a < 0 || h < 0 || bones[h].parent !== bones[a]) continue;
        // Ruhelage der Hand am Unterarm, aus der Bindung gelesen: Die Figur kann schon in Bewegung sein.
        const ruhe = new THREE.Quaternion(), ort = new THREE.Vector3(); boneInverses[a].clone().multiply(boneInverses[h].clone().invert()).decompose(ort, ruhe, _p);
        const achse = ort.clone().normalize();
        const knochen = ([['mitte', 0.5], ['ende', 1]] as const).map(([n, anteil]) => {
          const name = `unterarm_${n}_${s}`, da = bones[a].children.find(c => c.name === name);
          if (da) return da as Drallknochen;
          const k = new Drallknochen();
          k.name = name; k.hand = `hand_${s}`; k.anteil = anteil; k.achse.copy(achse); k.ruheInvers.copy(ruhe).invert();
          bones[a].add(k); k.updateMatrixWorld(true);
          return k;
        });
        arme.push({ arm: a, mitte: b2.length, ende: b2.length + 1, achse, laenge: ort.length(), invers: boneInverses[a] });
        b2.push(...knochen); i2.push(boneInverses[a].clone(), boneInverses[a].clone());
      }
      e = arme.length ? { sk: new THREE.Skeleton(b2, i2), arme } : null;
      neu.set(m.skeleton, e);
    }
    if (!e) return;
    haengeUm(m, e.arme); m.skeleton = e.sk;
    if (geschneidert(m) && m.name === 'SchneiderKleid') saumAnlegen(m);
    if (m.userData.aermelstand && m.skeleton.bones.some(b => b.userData.menschlich)) legeAermelAn(m, m.userData.aermelstand);
  });
}
