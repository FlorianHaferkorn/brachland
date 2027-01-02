/**
 * D1351 — Der Unterarm dreht sich mit der Hand. Elle und Speiche verteilen eine Drehung der Hand auf ihre ganze Länge; das Skelett der Figuren
 * hat dafür nur das Handgelenk. Dort steckten an Axt und Speer 50 bis 130° in fünf Zentimetern: Ärmel und Haut schnürten ein wie ein Bonbonpapier,
 * und die Hand sass schief vor der Manschette. Zwei Zwischenknochen je Arm (Mitte und Handgelenk) übernehmen sie jetzt stufenlos ab dem Ellbogen.
 * Die Ecken werden beim Laden umgehängt, die Figurdateien bleiben, wie sie sind. In der Ruhelage ändert sich keine Ecke.
 */
import * as THREE from 'three';
import { schosshub, sprinthub } from './lagenstoff.js';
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

function kontaktdruck(hand: THREE.Object3D, bezug: THREE.Matrix4, punkt: THREE.Vector3, seite: number, angriff?: THREE.Vector3): number {
  let druck=0;
  for(let i=1;i<=5;i++) {
    const p=punkt.copy(hand.position).multiplyScalar(i/5).applyMatrix4(bezug);
    const innen=Math.min(.235-seite*p.x,.202-Math.abs(p.z-.022));
    const trifft=THREE.MathUtils.smoothstep(p.y,.92,1.055)*(1-THREE.MathUtils.smoothstep(p.y,1.32,1.41));
    if (innen*trifft>druck) {
      druck=innen*trifft;
      angriff?.copy(p);
    }
  }
  return Math.min(.082,druck);
}

const gefuehrt = new WeakSet<THREE.Object3D>();
/** Restweg am Kontaktpunkt über eine Drehung im Schultergelenk. Die
 * Aufnahme bleibt in den lokalen Quaternionen erhalten. Die Korrektur
 * wirkt in der Gelenkmatrix auch auf Hand und Griff. */
function armabstand(arm: THREE.Bone, seite: number, bindung: THREE.Matrix4): void {
  const oben=arm.parent, hand=arm.children.find(o=>o.name===(seite>0?'hand_r':'hand_l'));
  if (!oben || !hand || gefuehrt.has(oben)) return;
  let rumpf: THREE.Object3D | null=oben.parent;
  while (rumpf && rumpf.name!=='spine_02') rumpf=rumpf.parent;
  if (!rumpf) return;
  const bezug=rumpf, lokal=oben.updateMatrix.bind(oben);
  const lage=new THREE.Matrix4(), ell=new THREE.Matrix4(), punkt=new THREE.Vector3();
  const richtung=new THREE.Vector3(), achse=new THREE.Vector3(), drehung=new THREE.Matrix4();
  oben.updateMatrix=()=>{
    lokal();
    lage.multiplyMatrices(bezug.matrixWorld,bindung).invert().multiply(oben.parent!.matrixWorld).multiply(oben.matrix);
    ell.compose(arm.position,arm.quaternion,arm.scale).premultiply(lage);
    const rest=kontaktdruck(hand,ell,punkt,seite,richtung)-.041;
    if(rest<=0) return;
    richtung.applyMatrix4(lage.invert());
    punkt.set(seite,0,0).transformDirection(lage);
    achse.crossVectors(richtung,punkt);
    const hebel=achse.length();
    if(hebel>.041) oben.matrix.multiply(drehung.makeRotationAxis(achse.normalize(),Math.asin(rest/hebel)));
  };
  gefuehrt.add(oben);
}

/** D1845. Druck des Unterarms auf die lose Seitenbahn. Wie am
 * Hosensaum folgt die Bindung der aufgenommenen Gelenklage, der
 * Stoff weicht bis 41 mm aus. Den Rest übernimmt die Schulter.
 * Maße am gepackten Auf_Stand im Raum von spine_02. Taille bis
 * Achsel 163–182 mm Halbmesser, vorne 105, hinten 159 mm,
 * halber Ärmel 45–55 mm. Quasistatische Kontaktannahme ohne Trägheit. */
class Seitenbahn extends THREE.Bone {
  readonly bindung = new THREE.Matrix4();
  readonly zurueck = new THREE.Matrix4();
  readonly mitte = new THREE.Matrix4();
  readonly punkt = new THREE.Vector3();
  quelle = '';
  seite = 1;

  override copy(vor: this, tief?: boolean): this {
    super.copy(vor,tief);
    this.bindung.copy(vor.bindung);
    this.quelle=vor.quelle;
    this.seite=vor.seite;
    return this;
  }
  override updateMatrixWorld(): void {
    // Der Hilfsknochen hängt zuletzt unter dem Unterarm, dadurch sind
    // Rumpf und Ellbogen bereits in der aktuellen Aufnahme angekommen.
    let traeger=this.parent, rumpf=this.parent;
    while (traeger && traeger.name!==this.quelle) traeger=traeger.parent;
    while (rumpf && rumpf.name!=='spine_02') rumpf=rumpf.parent;
    const hand=geschwister(this,this.seite>0?'hand_r':'hand_l');
    if (!rumpf || !traeger || !hand || !this.parent) return;
    this.mitte.multiplyMatrices(rumpf.matrixWorld,this.bindung);
    this.zurueck.copy(this.mitte).invert().multiply(this.parent.matrixWorld);
    const druck=kontaktdruck(hand,this.zurueck,this.punkt,this.seite);
    this.matrixWorld.copy(traeger.matrixWorld);
    const weg=-this.seite*Math.min(.041,druck);
    for(let j=0;j<3;j++) this.matrixWorld.elements[12+j]+=weg*this.mitte.elements[j];
  }
}

const abgesteckt = new WeakSet<THREE.BufferGeometry>();
function bindeSeitenbahn(m: THREE.SkinnedMesh): void {
  const g=m.geometry,{position,skinWeight:w,skinIndex:j,_stueck,uv}=g.attributes;
  const {bones,boneInverses}=m.skeleton, neu=[...bones], invers=[...boneInverses];
  const bezug=bones.findIndex(b=>b.name==='spine_02');
  const namen=m.userData.stuecke as string[];
  for(const s of [-1,1]) {
    const ende=s>0?'r':'l', arm=bones.find(b=>b.name==='lowerarm_'+ende)!;
    const ziel=new Map<number,number>();
    for(const quelle of ['spine_01','spine_02','spine_03','pelvis']) {
      const i=bones.findIndex(b=>b.name===quelle);
      const name=quelle+'_seitenbahn_'+ende;
      let bahn=arm.children.find(b=>b.name===name) as Seitenbahn | undefined;
      if (!bahn) {
        bahn=new Seitenbahn();
        bahn.name=name; bahn.quelle=quelle; bahn.seite=s;
        bahn.bindung.multiplyMatrices(boneInverses[bezug],m.bindMatrix);
        arm.add(bahn);
      }
      armabstand(arm,s,bahn.bindung);
      ziel.set(i,neu.length);
      neu.push(bahn); invers.push(boneInverses[i]);
    }
    if(abgesteckt.has(g)) continue;
    for(let i=0;i<position.count;i++) {
      const name=namen[_stueck.getX(i)];
      if(!/^(Feldjacke|Belege|Tasche|Klappe|Naehte|Knoepfe|Knopfloecher|Strickpullover|Rippbund|Hemdschoss|Stiche)/.test(name)) continue;
      // Am eingesetzten Zwickel bleiben die getrennten UV-Ecken
      // der beiden Bahnen auch unter Druck am selben Punkt.
      if(name==='Feldjacke' && uv.getX(i)*.15>.7 && !m.userData.grundhaut) continue;
      const x=s*position.getX(i), y=position.getY(i);
      if(x<=.025 || y<.91 || y>1.41) continue;
      const f=Math.min(1,(x-.025)/.108)*THREE.MathUtils.smoothstep(y,.91,1.045)*
        (1-THREE.MathUtils.smoothstep(y,1.31,1.41));
      // Die Beiträge aller Wirbel müssen denselben Weg mitgehen.
      // Bei gemischter Bindung würde sonst die Seitennaht aufklaffen.
      let rest=f;
      for(let k=0;k<4 && rest>0;k++) {
        const quelle=j.getComponent(i,k), bahn=ziel.get(quelle), anteil=w.getComponent(i,k);
        if(!anteil || bahn===undefined) continue;
        if(rest>=anteil) {
          j.setComponent(i,k,bahn);
          rest-=anteil;
        } else if(!w.getW(i)) {
          j.setW(i,bahn); w.setW(i,rest); w.setComponent(i,k,anteil-rest);
          break;
        } else if(rest>=anteil/2) {
          j.setComponent(i,k,bahn);
          break;
        }
      }
    }
  }
  abgesteckt.add(g);
  m.skeleton=new THREE.Skeleton(neu,invers);
}

// D1845 · Die Schenkelachse in Beckenkoordinaten ist unabhängig
// von der Weltneigung, auch in der Rolle. Zwei Stützwerte je Seite.
// Die Bewegung selbst bleibt vollständig in der Aufnahme.
const mitSchoss=new WeakSet<THREE.SkinnedMesh>();
function bindeSchoss(m:THREE.SkinnedMesh):void {
  const formen=m.geometry.attributes._schoss;
  if(!formen||mitSchoss.has(m)) return;
  const anteil=new THREE.Vector2(), sprint=new THREE.Vector2();
  const {_sprint_l:l,_sprint_r:r}=m.geometry.attributes;
  const {bones,boneInverses}=m.skeleton;
  const becken=boneInverses[bones.findIndex(b=>b.name==='pelvis')].clone().invert();
  const seiten=['l','r'].map(s=>({
    knie:bones.find(b=>b.name==='calf_'+s)!,
    bein:bones.find(b=>b.name==='thigh_'+s)!,
    nr:s==='l'?0:1
  }));
  const weiter=m.updateMatrixWorld;
  m.updateMatrixWorld=function(force){
    for(const s of seiten){
      _p.copy(s.knie.position).applyQuaternion(s.bein.quaternion).transformDirection(becken);
      const grad=Math.atan2(-_p.z,-_p.y)*THREE.MathUtils.RAD2DEG;
      anteil.setComponent(s.nr,THREE.MathUtils.clamp((grad-25)/55,0,1));
      // Am waagerechten Schenkel greift die Auflage bereits weitgehend.
      // Bei 110° läuft die Stütze mit waagerechter Tangente aus.
      const t=THREE.MathUtils.clamp((110-grad)/30,0,1);
      sprint.setComponent(s.nr,1-t*t*t*t);
    }
    if(!Array.isArray(m.material)) {
      schosshub(m.material).copy(anteil);
      if(l) sprinthub(m.material).copy(sprint);
    }
    weiter.call(this,force);
  };
  // Dieselbe Reihenfolge wie im Vertexshader, auch für die Steuerpunkte.
  m.getVertexPosition=function(i,p){
    THREE.Mesh.prototype.getVertexPosition.call(this,i,p);
    p.y+=(formen.getX(i)*anteil.x+formen.getZ(i)*anteil.y)/4096;
    p.z+=(formen.getY(i)*anteil.x+formen.getW(i)*anteil.y)/4096;
    if(l && r){
      p.x+=(l.getX(i)*sprint.x+r.getX(i)*sprint.y)/512;
      p.y+=(l.getY(i)*sprint.x+r.getY(i)*sprint.y)/512;
      p.z+=(l.getZ(i)*sprint.x+r.getZ(i)*sprint.y)/320;
    }
    return this.applyBoneTransform(i,p);
  };
  mitSchoss.add(m);
}

/** Setzt die Zwischenknochen in alle Skelette unter `figur`. Mehrfach aufgerufen geschieht nichts. Netze gleicher Knochen behalten ihr gemeinsames Skelett. */
export function drehtMit(figur: THREE.Object3D): void {
  const neu = new Map<THREE.Skeleton, { sk: THREE.Skeleton; arme: Parameters<typeof haengeUm>[1] } | null>();
  figur.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    if (m.userData.grundhaut) bindeSchoss(m);
    if (m.skeleton.bones.some(b => b instanceof Drallknochen)) {
      // SkeletonUtils übernimmt die Knochen, aber keine Methoden,
      // die nur auf der jeweiligen Schulter eingerichtet sind.
      if(m.geometry.attributes._falte) for(const b of m.skeleton.bones) {
        if(b instanceof Seitenbahn && b.parent instanceof THREE.Bone) armabstand(b.parent,b.seite,b.bindung);
      }
      return;
    }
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
    if (m.geometry.attributes._falte && m.userData.stuecke) bindeSeitenbahn(m);
    if (geschneidert(m) && m.name === 'SchneiderKleid') saumAnlegen(m);
    if (m.userData.aermelstand && m.skeleton.bones.some(b => b.userData.menschlich)) legeAermelAn(m, m.userData.aermelstand);
  });
}
