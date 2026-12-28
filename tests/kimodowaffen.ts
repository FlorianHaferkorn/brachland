/** D1338 · Eindringtiefe der beiden Rückenwaffen, unabhängig vom Körperkontakt. */
import { rollwaffen as rolleAmGurt } from '../src/spieler/kimodorolle.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { KIMODO_SPIELERIN } from '../src/kampf/echtzeit.js';
import { readFileSync } from 'node:fs';
import { Group, MathUtils, Mesh, MeshStandardMaterial, type Object3D, type SkinnedMesh, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { bindeSpeertragepose, SPEERTRAGE } from '../src/kampf/speertragepose.js';
import { AXT_URSPRUNG_VOR_D429 } from '../src/kampf/waffenhand.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { geraetAmGurt, baueAbflammgeraet } from '../src/kampf/abflammgeraet.js';
import { GEHEN } from '../src/spieler/tempo.js';
import { klingeAmGurt, rueckengurt } from '../src/spieler/kimodowaffe.js';
import { baueScheide } from '../src/spieler/kimodoscheide.js';
import { Traglast } from '../src/figur/nachschwung.js';

/** Wie trageAmKoerper in RegionsSzene in Ruhelage aufrufen, vor dem ersten Clip. */
export async function rollwaffen(figur: Object3D) {
  const brust = figur.getObjectByName('spine_03');
  if (!brust) throw new Error('Trageknochen der Rückenwaffen fehlt');
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(() => ({ name: 'OhneTextur', loadMaterial: async () => new MeshStandardMaterial() }));
  const axt = { dir: [.42, .9, 0], mitte: [0, 1.22, figur.userData.axtTiefe ?? .2], auf: .36 } as const;
  const stuecke = await Promise.all((['speer', 'axt'] as const).map(async art => {
    const daten = readFileSync('public' + feinePfad(art, 0));
    const modell = (await lader.parseAsync(Uint8Array.from(daten).buffer, '')).scene;
    if (art === 'axt') modell.position.y += AXT_URSPRUNG_VOR_D429;
    const lage = art === 'axt' ? axt : SPEERTRAGE;
    const dir = new Vector3().fromArray(lage.dir).normalize();
    const halter = new Group().add(modell);
    halter.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), dir);
    halter.position.fromArray(lage.mitte).addScaledVector(dir, -lage.auf);
    figur.add(halter);
    brust.attach(halter);
    return halter;
  }));
  const speer = bindeSpeertragepose(stuecke[0], figur);
  const anlegen=rolleAmGurt({speer:stuecke[0],axt:stuecke[1]});
  // Zuerst wird die alte Ansicht zum Vergleich geprüft. Für die
  // Kimodo-Rolle gelten die neuen Ruheorte wie in RegionsSzene.
  const vorher = stuecke.map(o=>({p:o.position.clone(),q:o.quaternion.clone()}));
  const gurt = rueckengurt(figur,{speer:stuecke[0],axt:stuecke[1]});
  stuecke.forEach((o,j)=>{o.position.copy(vorher[j].p); o.quaternion.copy(vorher[j].q);});
  const w=FIGUR.kimodo.rolle, winkel=w.schraegGrad*GRAD;
  const basis=brust.getWorldQuaternion(new Quaternion()).invert().multiply(figur.getWorldQuaternion(new Quaternion()));
  brust.remove(...stuecke);
  const punkt = new Vector3();
  // Die Feder hat in der Rolle Gewicht null. Beide Schäfte folgen der Diagonalen am Rücken.
  // Kein Anheben der Ansicht, keine Waffenecken im Netz der Figur.
  return (_dt: number, boden: (x: number, z: number) => number, clipAnteil: number, alteAnsicht?: Object3D) => {
    if(alteAnsicht) speer.stelle(clipAnteil);
    else {
      const zeit=clipAnteil*(KIMODO_SPIELERIN.rolle.dauer+.2);
      anlegen(zeit); gurt(zeit);
      if(Math.min(zeit,KIMODO_SPIELERIN.rolle.dauer-zeit)>=w.anlegen) {
        const druck=MathUtils.smoothstep(zeit,w.schulter-w.anlegen,w.schulter)
          *(1-MathUtils.smoothstep(zeit,w.schulter,w.schulter+.6*w.anlegen));
        const neigung=druck*w.neigungGrad*GRAD;
        const soll=new Vector3(-Math.sin(winkel)*Math.cos(neigung),
          Math.cos(winkel)*Math.cos(neigung),Math.sin(neigung)).applyQuaternion(basis);
        for(const halter of stuecke)
          if(punkt.set(0,-1,0).applyQuaternion(halter.quaternion).angleTo(soll)>1e-5)
            throw new Error('Schaft weicht von der Diagonalen am Gurt ab');
      }
    }
    brust.add(...stuecke);
    if (alteAnsicht) speer.stuetze(alteAnsicht, boden, clipAnteil);
    const abstaende = stuecke.map(halter => {
      halter.updateWorldMatrix(true, true);
      let tief = Infinity;
      halter.traverse(o => {
        if (!(o instanceof Mesh)) return;
        const ort = o.geometry.getAttribute('position');
        for (let i = 0; i < ort.count; i++) {
          punkt.fromBufferAttribute(ort, i).applyMatrix4(o.matrixWorld);
          tief = Math.min(tief, punkt.y - boden(punkt.x, punkt.z));
        }
      });
      if (!Number.isFinite(tief)) throw new Error('Kein Bodenabstand für die Rückenwaffe');
      return tief;
    });
    brust.remove(...stuecke);
    return abstaende;
  };
}

/** Kimodo, freie Bewegung. Die Szene legt die Lasten vor dem ersten Clip an. */
export async function ladeTragteile(figur:Object3D, alt:boolean) {
  const brust = figur.getObjectByName('spine_03')!, becken = figur.getObjectByName('pelvis')!;
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(() => ({ name: 'OhneTextur', loadMaterial: async () => new MeshStandardMaterial() }));
  const teile:Record<string,Object3D> = {};
  const lasten:Pick<Traglast,'schritt'>[] = [];
  const lagen = {
    speer: SPEERTRAGE,
    axt: { dir:[.42,.9,0], mitte:[0,1.22,figur.userData.axtTiefe ?? .2], auf:.36 },
    klinge: { dir:[.1,-.94,.32], mitte:[-.2,.86,.06], auf:.25 },
  };
  for (const art of ['speer','axt','klinge'] as const) {
    const daten = readFileSync('public' + feinePfad(art, 0));
    const modell = (await lader.parseAsync(Uint8Array.from(daten).buffer, '')).scene;
    if (art === 'axt') modell.position.y += AXT_URSPRUNG_VOR_D429;
    const lage = lagen[art], dir = new Vector3().fromArray(lage.dir).normalize();
    const halter = new Group().add(modell);
    halter.quaternion.setFromUnitVectors(new Vector3(0,-1,0),dir);
    halter.position.fromArray(lage.mitte).addScaledVector(dir,-lage.auf);
    figur.add(halter);
    (art==='klinge'?becken:brust).attach(halter);
    const ort = art==='klinge'?'guertel':'ruecken';
    lasten.push(!alt && art==='klinge' ? klingeAmGurt(halter,figur) : new Traglast(halter,figur,lage.auf,FIGUR.nachschwung[ort],ort));
    teile[art]=halter;
  }
  if(!alt) rueckengurt(figur,teile);
  const netz = figur.getObjectByProperty('isSkinnedMesh',true) as SkinnedMesh;
  const brenner = baueAbflammgeraet().gruppe;
  geraetAmGurt(netz,alt ? undefined : FIGUR.kimodo.tragen.brenner).decompose(brenner.position,brenner.quaternion,brenner.scale);
  becken.add(brenner);
  teile.brenner = brenner;
  if (!alt) {
    teile.scheide=baueScheide();
    becken.add(teile.scheide);
  }
  function folgeKlinge() {
    if (!teile.scheide) return;
    teile.scheide.position.copy(teile.klinge.position);
    teile.scheide.quaternion.copy(teile.klinge.quaternion);
    teile.scheide.scale.copy(teile.klinge.scale);
  }
  folgeKlinge();
  return { teile, schritt(dt:number,tempo:number,anfang:boolean) {
    for (const last of lasten) {
      if(anfang) last.schritt(0,0);
      last.schritt(dt,Math.min(1,tempo/GEHEN));
    }
    folgeKlinge();
    figur.updateWorldMatrix(true,true);
  }};
}
