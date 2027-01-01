/** D1721. Fünf Scans und Restatlas (CC0, assets/HERKUNFT.md) für alle Hausblätter.
 * Nur Albedo in sRGB. Die OpenGL-Normale und Höhen bzw. Rauheit sind lineare Daten. Optische Setzungen nach hausbau/stoffe.py.
 */
import * as THREE from 'three';
import type { Hausblatt, Hausrand } from '../data/schema.js';
import { streulichtAmHaus } from './hauslicht.js';
import { ladeOberflaeche, type Stoffprobe } from './hausoberflaeche.js';

const stoffrolle = (art: number) => art===29 || art===30 ? 3 : art <= 2 || art>=27 ? 0 : art <= 4 ? 3 : art <= 7 ? 2 : art <= 15 ? 1 :
  art <= 19 ? 3.72 : art <= 21 ? 5 : 1;

/** D1784: Fernstufe ohne Texturen. Jede Ecke bekommt die mittlere Farbe ihres Stoffs. */
export function faerbeFernstufe(gruppe: THREE.Object3D, ton: NonNullable<Hausrand['ferne']>) {
  const stoff = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.9 });
  gruppe.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const art = o.geometry.getAttribute('color'), farbe = new Float32Array(art.count*3);
    for (let i=0; i<art.count; i++) {
      const rolle = stoffrolle(Math.round(art.getX(i)*255));
      farbe.set(rolle===0 ? ton.wand : rolle===2 ? ton.dach : rolle===3 ? ton.stein : rolle===5 ? ton.glas : ton.holz, 3*i);
    }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(farbe,3));
    o.material.dispose();
    o.material = stoff;
  });
  return stoff;
}

/** D1666 liest Stoffnummer und Höhe über Sockel in m. Die Trocknungszeiten,
 * Wind, Spritzwasser und die Spiegelung laufen über dasselbe mitRegenfilm
 * wie bei den übrigen Häusern. Nummern nach regenmaterial.ts, stoffwahl. */
function hausattribute(g: THREE.BufferGeometry, lage: THREE.Matrix4, b:Hausblatt, reihenbau:boolean) {
  const ort = new THREE.Vector3();
  const farbe = g.getAttribute('color'), p = g.getAttribute('position');
  const rollen = new Float32Array(p.count), zustand = new Float32Array(p.count*2);
  const licht = new Uint8Array(p.count*3), f=b.fenster;
  const traufe=b.traufe+b.dach.pfette-b.ueberstand*Math.tan(b.neigung*Math.PI/180);
  for (let i=0; i<p.count; i++) {
    const art = Math.round(farbe.getX(i)*255);
    rollen[i] = stoffrolle(art);
    zustand[2*i+1] = ort.fromBufferAttribute(p,i).applyMatrix4(lage).y;
    const {x,y,z}=ort;
    const wand=y<b.geschoss || reihenbau ? b.mauer : b.holz.block;
    const tiefe=Math.min(x,b.laenge-x,b.breite/2-Math.abs(z));
    licht[3*i]=Math.round(255*streulichtAmHaus(b,ort,traufe));
    // Die Hinterwand der dunklen Stube erhält nur durch die Öffnungen
    // Streulicht. Setzung 8 % innen. Leinen und Fensterstock stehen im Licht.
    const raum = reihenbau ? y<b.traufe : b.spiel.name!=='reihe-1018' && (art<=2 || art===8);
    const innen=raum ? THREE.MathUtils.smoothstep(tiefe,wand*.6,wand-.001) : 0;
    licht[3*i+2]=Math.round(255*(1-.92*innen));
    // teile.py: Stock und Sprossen sind Bretter in der Laibung. 1 mm
    // Spiel für Meshopt. Türflicken und außen aufgenagelte Bretter auslassen.
    if (art===9) {
      const unten=y<b.geschoss ? f.bruestung : b.geschoss+f.oben;
      if (tiefe>=f.ruecksprung-.001 && tiefe<=f.ruecksprung+f.tiefe+.001 &&
          y>=unten-.001 && y<=unten+f.hoehe+.001 &&
          (y>b.geschoss || Math.abs(x-b.tuer.x)>b.tuer.breite/2))
        licht[3*i+1]=255;
    }
  }
  g.setAttribute('rolle', new THREE.BufferAttribute(rollen, 1));
  g.setAttribute('zustand', new THREE.BufferAttribute(zustand, 2));
  g.setAttribute('hausLicht',new THREE.BufferAttribute(licht,3,true));
}

/** Eine Maske je Haus für alle drei Stufen. Die Scans bleiben im Werkstoffvorrat. */
export async function ladeHausstoffe(basis: string, probe: Stoffprobe) {
  const herstellen = await ladeOberflaeche(basis,probe);
  let frontsicht: THREE.DataTexture | undefined;
  return (gruppe: THREE.Object3D): THREE.MeshStandardMaterial[] => {
    const b: Hausblatt = gruppe.userData.blatt;
    let abdruck: THREE.DataTexture | undefined;
    if (probe.reihenlicht && probe.stoff) {
      // Nah zuerst, dann dieselbe Bestrahlungsmaske bis in die Ferne.
      if (!frontsicht) {
        const werte = Uint8Array.from(atob(gruppe.userData.frontsicht),c=>c.charCodeAt(0));
        if (werte.length!==256*256) throw Error('Verdeckung der Eingangswand fehlt');
        frontsicht = new THREE.DataTexture(werte,256,256,THREE.RedFormat);
        frontsicht.magFilter=frontsicht.minFilter=THREE.LinearFilter;
        frontsicht.needsUpdate=true;
      }
    } else if (gruppe.userData.stufe==='mittel' && probe.stoff) {
      const {breite,hoehe,rgba}=gruppe.userData.abdruck;
      const daten = Uint8Array.from(atob(rgba),c=>c.charCodeAt(0));
      if (daten.length!==4*breite*hoehe) throw Error('Unvollständige Wandabwicklung');
      abdruck = new THREE.DataTexture(daten,breite,hoehe);
      abdruck.magFilter=abdruck.minFilter=THREE.LinearFilter;
      abdruck.needsUpdate=true;
    }
    const materialien = new Map<string, THREE.MeshStandardMaterial>();
    gruppe.updateMatrixWorld(true);
    const zurueck = gruppe.matrixWorld.clone().invert();
    const alt = new Set<THREE.Material>();
    gruppe.traverse(teil => {
      if (!(teil instanceof THREE.Mesh)) return;
      const g = teil.geometry;
      if (!g.getAttribute('position') || !g.getAttribute('uv') || g.getAttribute('color')?.itemSize !== 4) {
        throw Error('Unvollständige Hausgeometrie');
      }
      g.computeVertexNormals();
      const lage = zurueck.clone().multiply(teil.matrixWorld);
      hausattribute(g,lage,b,!!probe.reihenlicht);
      const glas = g.userData.scheibe === true;
      const art = g.userData.gruppe;
      if (!g.getAttribute('_himmel') || glas !== (art==='glas')) throw Error('Haus ohne passende Verdeckung');
      const key = art + ':' + lage.elements.join(',');
      if (!materialien.has(key)) materialien.set(key,herstellen(art,b,lage,gruppe.userData.stufe,art==='kalk' ? abdruck : undefined,frontsicht));
      alt.add(teil.material);
      teil.material = materialien.get(key)!;
      teil.castShadow = !glas;
      teil.receiveShadow = true;
    });
    for (const m of alt) m.dispose();
    return [...materialien.values()];
  };
}
