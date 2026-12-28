/** D1338/1339 · Querschnitte am Spielnetz. Einmal in Ruhe schneiden, danach
 * dieselben Materialpunkte mitführen. So kann weder ein verrutschter Ärmel
 * noch ein davorliegender Körperteil den Schnitt im nächsten Bild ersetzen. */
import * as T from 'three';
import { Traglast } from '../src/figur/nachschwung.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { GEHEN } from '../src/spieler/tempo.js';

type Schnittpunkt = { i: number; j: number; t: number; ort: T.Vector3 };

// Betrag des Flächenvektors (doppelte Fläche in m²). Bei einem verformten,
// nicht mehr ebenen Ring zählt die Projektion senkrecht zu seiner mittleren
// Normalen. Eine reine Drehung im Raum ändert den Wert nicht.
function doppelflaeche(ring: Schnittpunkt[]) {
  const summe = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  for (let i = 2; i < ring.length; i++) {
    a.subVectors(ring[i - 1].ort, ring[0].ort);
    b.subVectors(ring[i].ort, ring[0].ort);
    summe.add(a.cross(b));
  }
  return summe.length();
}

function schnitt(netz: T.SkinnedMesh, mitte: T.Vector3, achse: T.Vector3) {
  const index = netz.geometry.index!;
  const punkte = Array.from({ length: netz.geometry.getAttribute('position').count }, (_, i) =>
    netz.getVertexPosition(i, new T.Vector3()).applyMatrix4(netz.matrixWorld).sub(mitte));
  const abstand = punkte.map(p => p.dot(achse));
  const strecken: Schnittpunkt[][] = [];
  for (let f = 0; f < index.count; f += 3) {
    const paar: Schnittpunkt[] = [];
    for (let e = 0; e < 3; e++) {
      const i = index.getX(f + e), j = index.getX(f + (e + 1) % 3);
      if ((abstand[i] > 0) === (abstand[j] > 0)) continue;
      const t = abstand[i] / (abstand[i] - abstand[j]);
      paar.push({ i, j, t, ort: punkte[i].clone().lerp(punkte[j], t) });
    }
    // Suchradius 19 cm als Setzung für den weiten Ärmel an der Schulter.
    if (paar.length === 2 && paar.every(p => p.ort.length() < .19)) strecken.push(paar);
  }
  // An UV-Nähten sind Ecknummern verschieden. Bis 0,01 mm gelten die
  // Schnittpunkte als gleich. Bei mehreren Lagen zählt der größte
  // geschlossene Ring. Einzelne Schnallen und offene Kanten fallen weg.
  const gleich = (a: Schnittpunkt, b: Schnittpunkt) => a.ort.distanceToSquared(b.ort) < 1e-10;
  let ring: Schnittpunkt[] = [];
  while (strecken.length) {
    const zug = strecken.pop()!;
    while (!gleich(zug[0], zug[zug.length - 1])) {
      const ende = zug[zug.length - 1];
      const k = strecken.findIndex(paar => paar.some(p => gleich(p, ende)));
      if (k < 0) break;
      const [a, b] = strecken.splice(k, 1)[0];
      zug.push(gleich(a, ende) ? b : a);
    }
    if (!gleich(zug[0], zug[zug.length - 1])) continue;
    zug.pop();
    if (doppelflaeche(zug) > doppelflaeche(ring)) ring = zug;
  }
  if (ring.length < 3 || !(doppelflaeche(ring) > 0)) throw new Error('Kein geschlossener Schnitt an ' + mitte.toArray());
  const ecken = new Map<number, T.Vector3>();
  for (const { i, j } of ring) {
    ecken.set(i, new T.Vector3());
    ecken.set(j, new T.Vector3());
  }
  function flaeche() {
    for (const [i, p] of ecken) netz.getVertexPosition(i, p).applyMatrix4(netz.matrixWorld);
    for (const { ort, i, j, t } of ring) ort.lerpVectors(ecken.get(i)!, ecken.get(j)!, t);
    return doppelflaeche(ring);
  }
  const ruhe = flaeche();
  return () => flaeche() / ruhe;
}

/** Nach bereiteSkelett in Ruhelage anlegen. Ergebnis je Bild als Anteil der
 * Ruhefläche am weiblichen Waldläufermodell einschließlich D1351. */
export function netzpruefung(figur: T.Object3D): () => Record<string, number> {
  const schnitte: Record<string, () => number> = {};
  const aktualisiere = () => {
    figur.parent?.updateWorldMatrix(true, false);
    figur.updateMatrixWorld(true); // aktualisiert auch bindMatrixInverse des SkinnedMesh
  };
  aktualisiere();
  for (const s of ['l', 'r']) {
    const ort = (name: string) => figur.getObjectByName(name + '_' + s)!.getWorldPosition(new T.Vector3());
    const setze = (stelle: string, von: string, bis: string, t: number, netz = 'Female_Ranger_Feet') => {
      const a = ort(von), b = ort(bis);
      schnitte[stelle + '_' + s] = schnitt(figur.getObjectByName(netz) as T.SkinnedMesh,
        a.clone().lerp(b, t), b.sub(a).normalize());
    };
    // Schnittorte als Setzung in Anteilen der Knochenlänge. Die Haut
    // des Handgelenks liegt im Netz „Kopf“, die Manschette davor im Ärmel.
    setze('Schulter', 'upperarm', 'lowerarm', .2);
    setze('Oberarm', 'upperarm', 'lowerarm', .5);
    setze('Unterarm', 'lowerarm', 'hand', .25);
    setze('Unterarm_vorn', 'lowerarm', 'hand', .75);
    setze('Manschette', 'lowerarm', 'hand', .93);
    setze('Handgelenk', 'lowerarm', 'hand', 1, 'Kopf');
    // Am Knöchel senkrecht zur Winkelhalbierenden beider Segmente durch
    // das Gelenk schneiden, damit die Schuhspitze außerhalb bleibt.
    const fuss = ort('foot');
    const achse = fuss.clone().sub(ort('calf')).normalize().add(ort('ball').sub(fuss).normalize()).normalize();
    schnitte['Knoechel_' + s] = schnitt(figur.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh, fuss, achse);
  }
  return () => {
    aktualisiere();
    const werte: Record<string, number> = {};
    for (const stelle in schnitte) werte[stelle] = schnitte[stelle]();
    return werte;
  };
}

type Ecke = T.Vector3 & { arm: number; seite: number; teil: number };
type Flaeche = { a: Ecke; b: Ecke; c: Ecke; teil: number; dreieck: T.Triangle };

// D1338 · Orthografische Ansicht in Blickrichtung der Spielergruppe.
// Testet die verformten Ecken, nicht Knochenkapseln. Arme in der T-Pose
// nach führendem Gewicht trennen. Die ersten 8 cm längs des Oberarms
// gehören zum Achselübergang, bleiben aber als Sichtblende erhalten.
export function armpruefung(figur: T.Object3D, klinge: T.Object3D) {
  const kn = (k:string)=>figur.getObjectByName(k)!;
  const halter = new T.Group().add(klinge);
  const dir = new T.Vector3(.1,-.94,.32).normalize();
  halter.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),dir);
  halter.position.set(-.2,.86,.06).addScaledVector(dir,-.25);
  figur.add(halter);
  const becken = kn('pelvis');
  becken.attach(halter);
  let last = new Traglast(halter,figur,.25,FIGUR.nachschwung.guertel,'guertel');
  const arme: Ecke[] = [], flaechen: Flaeche[] = [];
  const matrix = new T.Matrix4(), welt = new T.Matrix4();
  const aktualisiere: (()=>void)[] = [];
  const schultern = ['l','r'].map(s=>kn('upperarm_'+s));
  const orte = [...schultern,...['l','r'].map(s=>kn('lowerarm_'+s))];
  const ruhe = schultern.map(k=>k.getWorldPosition(new T.Vector3()));
  const achsen = ruhe.map((p,j)=>orte[j+2].getWorldPosition(new T.Vector3()).sub(p).normalize());
  figur.updateMatrixWorld(true);
  function nimm(n:T.Mesh,waffe=false) {
    const {index,attributes}=n.geometry;
    if(n.name==='Female_Ranger_Feet' && attributes.position.count!==19127)
      throw new Error('Zuweisung der Gürtelteile am Waldläufernetz prüfen');
    const ecken:Ecke[]=[];
    const haut = n as T.SkinnedMesh;
    const namen = haut.skeleton?.bones.map(b=>b.name);
    for(let i=0;i<attributes.position.count;i++) {
      const p=n.getVertexPosition(i,new T.Vector3()).applyMatrix4(n.matrixWorld);
      const name=waffe?'':namen[attributes.skinIndex.getX(i)];
      const seite=Number(name.endsWith('_r'));
      let arm=0;
      if(name.startsWith('upperarm')) arm=p.clone().sub(ruhe[seite]).dot(achsen[seite])>=.08 ? 1 : -1;
      else if(/^(lowerarm|unterarm)/.test(name)) arm=2;
      else if(/^(hand|thumb|index|middle|ring|pinky)_/.test(name)) arm=3;
      // Separate zusammenhängende Teile des feinen Waldläufernetzes.
      // Beide Hüftseiten einschließlich Verschlüssen und Gurtbesatz.
      const teil=waffe ? 3 : (i>=12764 && i<13401 || i>=17215 && i<17747 || i>=18970) ? 1 :
        (i>=5550 && i<5835 || i>=6615 && i<7832) ? 2 : 0;
      const e=Object.assign(p,{arm,seite,teil});
      ecken.push(e);
      if(arm>0) arme.push(e);
    }
    const benutzt = new Set<number>();
    for(let i=0;i<index!.count;i+=3) {
      const ids=[0,1,2].map(j=>index!.getX(i+j));
      const [a,b,c]=ids.map(j=>ecken[j]);
      if(!waffe && !a.arm && !b.arm && !c.arm && (n.name==='Kopf' || Math.max(a.y,b.y,c.y)<.55)) continue;
      for(const j of ids) benutzt.add(j);
      flaechen.push({a,b,c,teil:a.arm||b.arm||c.arm ? -1 : a.teil,dreieck:new T.Triangle(a,b,c)});
    }
    aktualisiere.push(()=>{
      matrix.multiplyMatrices(welt,n.matrixWorld);
      for(const i of benutzt) n.getVertexPosition(i,ecken[i]).applyMatrix4(matrix);
    });
  }
  nimm(kn('Female_Ranger_Feet') as T.Mesh);
  nimm(kn('Kopf') as T.Mesh);
  klinge.traverse(n=>{if(n instanceof T.Mesh) nimm(n,true);});
  becken.remove(halter);
  // 4-mm-Raster für den Flächenanteil, Tiefentest gegen Rumpf, andere
  // Armsegmente und Gürtel. x rechts, y oben, kleineres z näher am Auge.
  const raster=250, breite=512;
  const sicht=Array.from({length:3},()=>new Float32Array(breite**2));
  const felder=Array.from({length:128**2},()=>[] as Flaeche[]);
  const feld=(x:number)=>Math.floor(x*50)+64;
  const nah=new T.Vector3(), schnitt=new T.Vector3();
  const strahl=new T.Ray(new T.Vector3(),new T.Vector3(1,0,0));
  const innen=new Float64Array(4), aussen=innen.slice();
  return (gruppe:T.Object3D,tempo:number,anfang:boolean)=>{
    becken.add(halter);
    if(anfang) {
      last.loese();
      last=new Traglast(halter,figur,.25,FIGUR.nachschwung.guertel,'guertel');
    }
    last.schritt(1/60,Math.min(1,tempo/GEHEN));
    gruppe.updateMatrixWorld(true);
    welt.copy(gruppe.matrixWorld).invert();
    const [l,r,el,er]=orte.map(k=>k.getWorldPosition(new T.Vector3()).applyMatrix4(welt));
    const mitte=l.clone().lerp(r,.5), halb=l.distanceTo(r)/2;
    welt.premultiply(matrix.makeTranslation(-mitte.x,-mitte.y,-mitte.z));
    for(const f of aktualisiere) f();
    becken.remove(halter);
    for(const s of sicht) s.fill(Infinity);
    for(const f of felder) f.length=0;
    for(const f of flaechen) {
      const {a,b,c}=f;
      if(f.teil>=0) {
        const y0=feld(Math.min(a.y,b.y,c.y)),y1=feld(Math.max(a.y,b.y,c.y));
        const z0=feld(Math.min(a.z,b.z,c.z)),z1=feld(Math.max(a.z,b.z,c.z));
        for(let y=y0;y<=y1;y++) for(let z=z0;z<=z1;z++) felder[y*128+z].push(f);
      }
      const y0=Math.ceil(Math.min(a.y,b.y,c.y)*raster), y1=Math.floor(Math.max(a.y,b.y,c.y)*raster);
      if(y1 < -110 || y0>110) continue;
      const x0=Math.ceil(Math.min(a.x,b.x,c.x)*raster), x1=Math.floor(Math.max(a.x,b.x,c.x)*raster);
      const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y,d=bx*cy-cx*by;
      if(!d) continue;
      const bild=sicht[(Number(a.arm===1)+Number(b.arm===1)+Number(c.arm===1))>=2 ? a.seite+1 : 0];
      for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
        const dx=x/raster-a.x,dy=y/raster-a.y;
        const u=(dx*cy-dy*cx)/d,v=(dy*bx-dx*by)/d;
        if(u<0 || v<0 || u+v>1) continue;
        const j=(y+256)*breite+x+256;
        bild[j]=Math.min(bild[j],a.z+u*(b.z-a.z)+v*(c.z-a.z));
      }
    }
    const ergebnis=[el,er].map((e,j)=>{
      const s=j?1:-1,arm=e.clone().sub(j?r:l);
      let frei=0,gesamt=0;
      const bild=sicht[j+1];
      for(let i=0;i<bild.length;i++) if(bild[i]<Infinity) {
        gesamt++;
        if(bild[i]<=sicht[0][i] && bild[i]<=sicht[2-j][i]) frei++;
      }
      return {elle:s*(e.x-mitte.x)/halb,ab:Math.asin(s*arm.x/arm.length())/GRAD,
        hinten:(e.z-mitte.z)/halb,sicht:frei/gesamt,tiefe:[0,0,0],gurt:[0,0,0]};
    });
    // Je Lage getrennt. Nur zwischen zwei entgegengesetzt orientierten
    // Außenflächen zählt ein Punkt als innen. Dann den kürzesten Abstand
    // zur Dreiecksfläche suchen (in m), nicht den schrägen Strahlweg.
    for(const p of arme) {
      const y=feld(p.y),z=feld(p.z);
      const liste=felder[y*128+z];
      if(!liste.length) continue;
      innen.fill(Infinity); aussen.fill(Infinity);
      strahl.origin.copy(p).setX(-2);
      for(const {a,b,c,teil} of liste) {
        if(!strahl.intersectTriangle(a,b,c,false,schnitt)) continue;
        const weg=schnitt.x-p.x;
        const werte=weg>0?aussen:innen;
        if(Math.abs(weg)<Math.abs(werte[teil])) {
          const positiv=(b.y-a.y)*(c.z-a.z)>(b.z-a.z)*(c.y-a.y);
          werte[teil]=positiv?weg:-weg;
        }
      }
      for(let j=0;j<4;j++) {
        if(!(innen[j]>0 && aussen[j]>0 && Number.isFinite(innen[j]+aussen[j]))) continue;
        let d=Math.min(innen[j],aussen[j]);
        const b=ergebnis[p.seite];
        const werte=j?b.gurt:b.tiefe, k=j?j-1:p.arm-1;
        if(d*100<=werte[k]) continue;
        const radius=Math.ceil(d*50);
        for(let h=y-radius;h<=y+radius;h++) for(let t=z-radius;t<=z+radius;t++)
          for(const f of felder[h*128+t]) if(f.teil===j)
            d=Math.min(d,p.distanceTo(f.dreieck.closestPointToPoint(p,nah)));
        werte[k]=Math.max(werte[k],100*d);
      }
    }
    return ergebnis;
  };
}
