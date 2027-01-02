/** D1721. Derselbe Bestand in Hausmetern von der Tür bis zum Waldrand. */
import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Reihengarten, Reihenlicht, Vorlagerand, type Hausvorlage, type Hauswiese } from '../data/schema.js';
import { gras } from './haussaum.js';
import { hauswiese, pfadabstand, pfadrand } from './haussaumplan.js';
import { abstandZumRing, baueWegabstand } from './hausplanum.js';
import { type Hauslage, stufenanteil } from './hauslage.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { hofStrauchMaterial, landschaftsStrauchGeometrie } from './hofstrauch.js';
import { STRAUCH_BEGINN, strauchHoehe } from './straucharten.js';
import { BLENDER_BAEUME, blenderBaum, mulberry, propPfad, type PropInstanz } from './props.js';
import { baueWindMaterial, windAusHoehe } from './windmaterial.js';
import { waldtriebTextur } from './laubkarten.js';
import { BAUM_UEBERBLEND, impostorGeometrie, impostorMaterial } from './impostor.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { fugenabstand, RISSE_AN } from './strassenbrache.js';
import { WEG_UEBER_GRUND } from './strassenquerschnitt.js';
import { ladeBild } from './bildspeicher.js';
import { gegenlicht } from './efeukarten.js';
import { VORLAGELAUB_AN } from './echt.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import { dorfatlas, HORST_SCHWELLE, horstRechteckAbWurzel, ladeHorstAtlas, type HorstKachel } from './grashorst.js';
import karten from '../../public/material/boden-karten.json';
import halmkarten from '../../public/material/gras-horste.json';

const brombeere = karten.bodenbusch.find(k=>k.name==='brombeere-jung')!;
type Altplan=ReturnType<typeof Reihengarten.parse>;
const hartriegel = STRAUCH_BEGINN + 4; // siedlungsrand.py, gebuesch, Variante 4
type Blende = (m:THREE.Material,bereich:THREE.Vector2)=>void;
type Zeit = {value:number};
type Punkt = [number,number];

function richtung(plan:Altplan,orte:number[][],i:number) {
  // Am seitlichen Durchblick wächst die geneigte Krone vom Dach weg.
  if (orte===plan.birke && i===0) return Math.PI;
  const [u,v] = orte[i], [x,z] = orte[(i+1)%orte.length];
  return Math.atan2(v-z,x-u);
}

/** Bild-x in zwei Abschnitten über die Tür und die beiden Hauskanten.
 * Hülle einschließlich beider Windkomponenten aus hofstrauch und windmaterial.
 * Den ganzen Wurzelstock bis zur tiefsten berührten Bodenstelle einbinden. */
function gebuesch(plan:Altplan,l:Hauslage,feld:HoehenFeld,g:THREE.BufferGeometry,nessel=false) {
  const { b } = l, [links,tuer,rechts] = plan.frontPx;
  const w = b.breite/2, weg = Math.max(b.spiel.umfeld.pfadM,b.tuer.breite)/2;
  const a = g.getAttribute('position'), wind=g.getAttribute('aWind');
  const auf = new THREE.Vector3(0,1,0), p = new THREE.Vector3();
  const [klein,gross]=plan.nesselM;
  const front=plan.front.filter(([x,stufe])=>x<rechts && stufe<=2.4);
  return (nessel ? [front] : [plan.front,plan.flanke]).flatMap((satz,flanke)=>{
    const orte = satz.map(([x,stufe,h])=>[
      x<tuer ? b.tuer.x*(x-links)/(tuer-links) : b.tuer.x+(x-tuer)*(b.laenge-b.tuer.x)/(rechts-tuer),
      w+(flanke ? -1 : 1)*stufe*b.fenster.breite/2,
      nessel ? THREE.MathUtils.clamp(h*b.fenster.bruestung/plan.bankPx,klein,gross)+plan.einbindungM
        : h*b.fenster.bruestung/plan.bankPx,
    ]);
    return orte.map(([u,v,mass],i)=>{
      const winkel = richtung(plan,orte,i);
      let links=0,rechts=0,hinten=0,vorne=0;
      for(let j=0;j<a.count;j++) {
        p.fromBufferAttribute(a,j).applyAxisAngle(auf,winkel);
        // D747 im Windfeld, sonst die Amplitude des Hartriegels.
        const r=nessel ? .035*1.4*p.y**2 : .12*Math.hypot(1,.5)*wind.getX(j);
        links=Math.max(links,(r-p.x)*mass); rechts=Math.max(rechts,(r+p.x)*mass);
        // Die Platte ragt um Rücksprung plus Stocktiefe vor den Putz.
        const bank=nessel && p.y*mass-plan.einbindungM>=b.fenster.bruestung
          ? b.fenster.ruecksprung+b.fenster.tiefe : 0;
        hinten=Math.max(hinten,(r-p.z)*mass+bank); vorne=Math.max(vorne,(r+p.z)*mass);
      }
      const rand=nessel ? b.putz.welle : b.spiel.saum.abstandM;
      if (flanke) u=Math.max(u,b.laenge+rand+links);
      else {
        v=nessel ? w+rand+hinten+(satz[i][1]-1)*b.fenster.tiefe : Math.max(v,w+rand+hinten);
        u=u<b.tuer.x ? Math.max(links,Math.min(u,pfadabstand(b,0,v+vorne)-weg-rechts))
          : Math.max(b.tuer.x+weg+links,u);
      }
      const [x,z]=l.welt(u,v), drehung=l.drehung+winkel;
      let y=hoeheAufFlaeche(feld,x,z);
      for(let j=0;!nessel && j<a.count;j++) if (!wind.getX(j)) {
        p.fromBufferAttribute(a,j).applyAxisAngle(auf,drehung).multiplyScalar(mass);
        y=Math.min(y,hoeheAufFlaeche(feld,x+p.x,z+p.z)-p.y);
      }
      return new THREE.Matrix4().makeRotationY(drehung).scale(p.setScalar(mass)).setPosition(x,y-plan.einbindungM,z);
    });
  });
}

/** D272. Die Horste der Hauswiese liefern den Bestand. Auf der ungemähten
 * Seite der Sträucher gilt die höhere Sockellage. Kraut sitzt am Bestandsrand.
 * Halbe Kartendiagonale vom schmalen Pfad, der Brandwand und den Wegen frei. */
function krautschicht(plan:Altplan,l:Hauslage,feld:HoehenFeld) {
  const { b }=l, w=b.breite/2, weg=feld.hausplanum?.wegabstand;
  const {aussen,sockel,staude}=b.spiel.umfeld.wuchshoeheM;
  const besetzt:Punkt[]=[];
  return hauswiese(l,weg).filter(p=>{
    if (p.v<w && p.u<b.laenge) return false;
    const h=(p.mass-aussen[0])/(aussen[1]-aussen[0]);
    const d=Math.min(...plan.streu.map(([u,v])=>Math.hypot(p.u-u,p.v-v)));
    // Keine D272-Blüten. Einzelne D366-Büschel aus der Staffel an
    // den Streuorten besetzen nur den Kern einer Triebgruppe.
    p.kraut=d<brombeere.kante/2;
    const [min,max]=p.kraut ? plan.brombeereM : [sockel[0],staude[1]];
    p.mass=min+(max-min)*h;
    const r=p.mass*(p.kraut ? .5*brombeere.kante/brombeere.hoehe : .84);
    if (p.u<=r || (p.v<=w+r && p.u<=b.laenge+r) || p.v<=-w ||
        pfadabstand(b,p.u,p.v)<=b.spiel.umfeld.pfadM/2+r || (weg && weg(...l.welt(p.u,p.v))<=r)) return false;
    if (p.kraut) {
      if (besetzt.some(([u,v])=>Math.hypot(p.u-u,p.v-v)<r)) return false;
      besetzt.push([p.u,p.v]);
    }
    return true;
  });
}

/** Blatt D358 wie wandefeu.py. Stielansatz bei null, Länge 1.
 * D358 setzt die Glieder im Abstand von 3 cm. Die oberirdischen
 * Ausläufer folgen der Beetkante jeweils eine Blattlänge voneinander. */
function bodenlaub(plan:Altplan,altlaub:THREE.Color,l:Hauslage,feld:HoehenFeld,stellen:ReturnType<typeof krautschicht>) {
  const g=new THREE.BufferGeometry(), aussaat:{u:number;v:number;winkel:number;alt:boolean}[]=[];
  const ort:number[]=[], index:number[]=[], laenge=1.12*Math.hypot(1,.02);
  for(const [u,v] of [[0,0],...plan.spreite]) {
    const h=v+.44;
    ort.push(u/laenge,(.02*h-.2*u*u)/laenge,h/laenge);
  }
  for(let i=1;i<=plan.spreite.length;i++) index.push(0,i,i%plan.spreite.length+1);
  g.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
  g.setIndex(index);
  g.computeVertexNormals();
  const blatt=l.b.vorplatz.efeu.blatt, schritt=plan.gliedM;
  for (const ring of plan.decke) {
    const geschlossen=[...ring,ring[0]], x=ring.map(p=>p[0]), z=ring.map(p=>p[1]);
    const x0=Math.min(...x), x1=Math.max(...x), z0=Math.min(...z), z1=Math.max(...z);
    const quer=x1-x0>z1-z0, breite=quer ? z1-z0 : x1-x0, lauf=quer ? x1-x0 : z1-z0;
    for(let d=0,j=0;d<=breite;d+=blatt,j++) {
      for(let s=(j%2)*schritt/2,i=0;s<=lauf;s+=schritt,i++) {
        const u=x0+(quer?s:d), v=z0+(quer?d:s);
        if (abstandZumRing(u,v,geschlossen)>0) continue;
        // Wechselständiger Blattfächer an der Ausläuferachse wie wandefeu.py.
        const winkel=(quer?Math.PI/2:0)+(i%2 ? .87 : -1.04)*(j%2 ? -1 : 1)
          +(i%2 ? 1 : -1)*s/lauf*Math.PI/4;
        aussaat.push({u,v,winkel,alt:false});
      }
    }
  }
  for(const p of stellen) if (p.kraut) aussaat.push({u:p.u,v:p.v,winkel:p.drehung,alt:true});
  const n=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.7}),aussaat.length);
  const o=new THREE.Object3D(), ton=new THREE.Color(), p=new THREE.Vector3(), a=g.getAttribute('position');
  aussaat.forEach(({u,v,winkel,alt},i)=>{
    const [x,z]=l.welt(u,v);
    o.position.set(x,hoeheAufFlaeche(feld,x,z),z);
    o.rotation.set(alt ? 0 : -Math.atan2(.44,.92),l.drehung+winkel,0,'YXZ');
    o.scale.setScalar(blatt);
    o.updateMatrix();
    if(alt) {
      // Das Falllaub auf die höchste berührte Bodenstelle absenken.
      let hub=-Infinity;
      for(let j=0;j<a.count;j++) {
        p.fromBufferAttribute(a,j).applyMatrix4(o.matrix);
        hub=Math.max(hub,hoeheAufFlaeche(feld,p.x,p.z)-p.y);
      }
      o.position.y+=hub;
      o.updateMatrix();
    }
    n.setMatrixAt(i,o.matrix);
    n.setColorAt(i,alt ? ton.setRGB(.040,.026,.014) : altlaub);
  });
  return n;
}

/** D229. Die Mittelpunkte folgen siedlungsrand.saum. Nur die freie
 * Teilmenge, ohne Versatz in das Nachbarhaus und ohne Verdopplung am Pfad. */
function farne(plan:Altplan,l:Hauslage,feld:HoehenFeld):PropInstanz[] {
  const {b}=l, [min,max]=b.spiel.umfeld.wuchshoeheM.farn;
  const liste:PropInstanz[]=[];
  plan.farn.forEach(([u,v],i)=>{
    // Alter und Breite aus der unveränderten D229-Karte. Größere
    // Horste sitzen in den breiten, freien Lücken.
    const frei=Math.min(u,Math.max(u-b.laenge,v-b.breite/2),pfadabstand(b,u,v)-b.spiel.umfeld.pfadM/2);
    const mass=Math.min(max/.439,frei/Math.hypot(.442,.491));
    if (mass<min/.439) return;
    const r=mass*Math.hypot(.442,.491);
    const [x,z]=l.welt(u,v);
    if(u<r || (u<b.laenge+r && v<b.breite/2+r) || pfadabstand(b,u,v)<b.spiel.umfeld.pfadM/2+r
        || (feld.hausplanum?.wegabstand?.(x,z)??Infinity)<r) return;
    liste.push({art:'farn',variante:1,position:[x,hoeheAufFlaeche(feld,x,z),z],
      drehung:l.drehung+richtung(plan,plan.farn,i),skalierung:mass});
  });
  return liste;
}

/** baumbau.py legt waagerechte Stammringe an. Im Schatten genügen
 * Stamm und die größeren Kronenflächen. Alle Eckdaten bleiben geteilt.
 * Nur den vorderen Teil des Index für den Sonnenpass freigeben. */
function schattenbereich(g:THREE.BufferGeometry) {
  const index=g.index!, a=g.getAttribute('position'), farbe=g.getAttribute('color');
  const stamm:number[]=[], rest:number[]=[], laub:{flaeche:number; ecken:number[]}[]=[];
  const dreieck=new THREE.Triangle();
  for(let i=0;i<index.count;i+=3) {
    const ecken=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    const [x,y,z]=ecken;
    if (farbe.getW(x)>.5) {
      dreieck.a.fromBufferAttribute(a,x);
      dreieck.b.fromBufferAttribute(a,y);
      dreieck.c.fromBufferAttribute(a,z);
      laub.push({ecken,flaeche:dreieck.getArea()});
    } else if (a.getY(x)===a.getY(y) || a.getY(y)===a.getY(z) || a.getY(z)===a.getY(x)) {
      stamm.push(...ecken);
    } else rest.push(...ecken);
  }
  laub.sort((a,b)=>b.flaeche-a.flaeche);
  laub.forEach(({ecken},i)=>(i<laub.length/2 ? stamm : rest).push(...ecken));
  g.setIndex([...stamm,...rest]);
  return stamm.length;
}

/** Die Birke teilt die 1,8 × 3,6 m Rindenaufnahme mit der Buche.
 * Verwitterung nach siedlungsrand.stamm, ohne das künstliche Porenraster.
 * Die Mulden des Scans lassen am Fuß die dunkle Rinde durch. */
function birkenrinde(g:THREE.BufferGeometry,skala:number) {
  const a=g.getAttribute('position'), f=g.getAttribute('color'), uv=g.getAttribute('uv');
  const ton=new THREE.Float32BufferAttribute(new Float32Array(4*a.count),4);
  for (let i=0;i<a.count;i++) {
    if (f.getW(i)>.5) ton.setXYZW(i,f.getX(i),f.getY(i),f.getZ(i),f.getW(i));
    else {
      uv.setX(i,0);
      const fuss=.82*(1-THREE.MathUtils.smoothstep(a.getY(i)*skala,0,2.1));
      ton.setXYZW(i,f.getX(i)*THREE.MathUtils.lerp(2.94,.16,fuss),f.getY(i)*THREE.MathUtils.lerp(2.85,.18,fuss),
        f.getZ(i)*THREE.MathUtils.lerp(2.59,.11,fuss),0);
    }
  }
  g.setAttribute('color',ton);
}

/** Die Stammringe der beiden Netze bei 0,65 / 1 / 1,50 m liegen
 * seitlich versetzt. Ihre konvexe Hülle berücksichtigt auch die Neigung.
 * Die flachen Ausläufer der Wurzeln bleiben für den Spieler übersteigbar. */
function stammring(netz:THREE.BufferGeometry):Punkt[] {
  const a=netz.getAttribute('position'), punkte:Punkt[]=[];
  for(let i=0;i<a.count;i++) {
    if (a.getY(i)>.6 && a.getY(i)<1.51) punkte.push([a.getX(i),a.getZ(i)]);
  }
  punkte.sort(([x,z],[u,v])=>x-u || z-v);
  function rand() {
    const k:Punkt[]=[];
    for(const [x,z] of punkte) {
      while(k.length>1) {
        const [u,v]=k[k.length-2], [r,s]=k[k.length-1];
        if ((r-u)*(z-v)>(s-v)*(x-u)) break;
        k.pop();
      }
      k.push([x,z]);
    }
    return k.slice(0,-1);
  }
  const hin=rand();
  punkte.reverse();
  return [...hin,...rand()];
}

/** Originale von siedlungsrand.py mit der Baumzuordnung aus props.ts.
 * Der Fuß reicht im GLB bereits 45 cm unter Gelände. */
export async function ladeReihengarten(lader:GLTFLoader) {
  // Alte Versuchsdaten nur bei der historischen Gegenprobe laden.
  const plan=Reihengarten.parse((await import('../../content/hausblaetter/zuschnitte/reihengarten-1018.json')).default);
  const licht=(await import('../../content/hausblaetter/zuschnitte/reihenlicht-1018.json')).default;
  const altlaub=new THREE.Color(...Reihenlicht.parse(licht).alt);
  lader.setMeshoptDecoder(MeshoptDecoder);
  const baeume = await Promise.all(([['birke',5],['buche',4]] as const).map(async ([art,id])=>{
    const baum=blenderBaum('buche',id,'nah')!;
    const {scene}=await lader.loadAsync(propPfad(baum.datei));
    scene.updateMatrixWorld(true);
    const stamm=scene.getObjectByProperty('isMesh',true);
    if(!(stamm instanceof THREE.Mesh) || !baum.bhd) throw Error('Baum fehlt: '+baum.datei);
    const netz=windAusHoehe(stamm.geometry.applyMatrix4(stamm.matrixWorld),baum.hoehe);
    for(const m of Array.isArray(stamm.material)?stamm.material:[stamm.material]) m.dispose();
    const skala=art==='birke' ? plan.birkeBhdM/baum.bhd : 1;
    if (art==='birke') birkenrinde(netz,skala);
    const fern=blenderBaum('buche',id,'fern')!;
    return {art,netz,fern,skala,werfer:schattenbereich(netz),fuss:stammring(netz),orte:plan[art]};
  }));
  // D747. Normalisierte 16-Bit-Positionen vor der Knotenmatrix
  // entpacken, sonst schlägt oberhalb von 1 m die Spitze nach unten um.
  const {scene}=await lader.loadAsync(propPfad('kraut_scan_hof'));
  scene.updateMatrixWorld(true);
  const trupp=scene.getObjectByName('nessel_a_nah');
  if (!(trupp instanceof THREE.Mesh) || !(trupp.material instanceof THREE.MeshStandardMaterial))
    throw Error('Brennnessel fehlt');
  const staude:THREE.BufferGeometry=trupp.geometry;
  const a=staude.getAttribute('position'), p=new THREE.Vector3();
  const ort=new THREE.Float32BufferAttribute(new Float32Array(3*a.count),3);
  let spitze=0;
  for(let i=0;i<a.count;i++) {
    p.fromBufferAttribute(a,i).applyMatrix4(trupp.matrixWorld);
    ort.setXYZ(i,p.x,p.y,p.z);
    spitze=Math.max(spitze,p.y);
  }
  staude.setAttribute('position',ort);
  staude.scale(1/spitze,1/spitze,1/spitze);
  staude.computeBoundingSphere();
  const bereich = new THREE.Vector2(0,1);
  const wechsel={value:new THREE.Vector2(plan.fernM,plan.fernM*.2)};
  type Kamera=Pick<THREE.Vector3,'x'|'y'|'z'>;
  type Wechsel=(kamera:Kamera)=>void;
  let aktuell: {gruppe:THREE.Group; wind:(t:number)=>void; zeit:Zeit; wechsel:Wechsel[];
    boden:THREE.Vector2; nah:THREE.Object3D[]} | undefined;
  return {
    farne:(l:Hauslage,feld:HoehenFeld)=>farne(plan,l,feld),
    staemme(l:Hauslage) {
      for(const {fuss,orte,skala} of baeume) orte.forEach(([u,v],i)=>{
        const winkel=richtung(plan,orte,i), c=skala*Math.cos(winkel), s=skala*Math.sin(winkel);
        l.koerper.push({ring:fuss.map(([x,z])=>l.welt(u+c*x+s*z,v-s*x+c*z))});
      });
    },
    baue(l:Hauslage,feld:HoehenFeld,zeit:Zeit,schatten:boolean,blende:Blende,kraut:Parameters<typeof gras>[3]) {
      const gruppe=new THREE.Group(), frei:(()=>void)[]=[];
      gruppe.name='reihengarten';
      function einbauen(name:string,n:THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>,tiefe?:THREE.MeshDepthMaterial) {
        n.name=name; n.receiveShadow=true; n.castShadow=schatten && !!tiefe;
        n.customDepthMaterial=tiefe;
        n.computeBoundingSphere(); n.boundingSphere!.radius+=1;
        gruppe.add(n);
        frei.push(()=>n.dispose());
      }
      const basis=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide});
      const auswahl:Wechsel[]=[], boden=new THREE.Vector2(0,1);
      // D367, komplementäre Bildpunkte zwischen 20 und 25 m ab Stammfuß.
      const wald=baueWindMaterial({amplitude:.55,randFarbe:new THREE.Color(0),randStaerke:0,
        loecher:.42,loecherSkala:9,durchlass:.45,rinde:'buche',ueberblend:wechsel,
        triebkarte:typeof document==='undefined' ? undefined : waldtriebTextur('buche')},basis);
      basis.dispose();
      blende(wald.material,bereich); blende(wald.tiefe!,bereich);
      frei.push(()=>{wald.material.dispose();wald.tiefe?.dispose();});
      for(const {art,netz,orte,skala,werfer,fern} of baeume) {
        const n=new THREE.InstancedMesh(netz,wald.material,orte.length);
        const rahmen=fern.impostor!;
        const vorlage=impostorMaterial(fern.datei,rahmen,BAUM_UEBERBLEND);
        const stoff=vorlage.clone(), karte=impostorGeometrie(rahmen);
        // Das geteilte Material bleibt beim 110-m-Band der Welt.
        stoff.customProgramCacheKey=()=>vorlage.customProgramCacheKey()+'-garten';
        stoff.onBeforeCompile=(sh,gl)=>{
          vorlage.onBeforeCompile(sh,gl);
          sh.uniforms.uUeberblend=wechsel;
        };
        blende(stoff,bereich);
        karte.setAttribute('aUeberblend',new THREE.InstancedBufferAttribute(new Float32Array(orte.length).fill(1),1));
        const bild=new THREE.InstancedMesh(karte,stoff,orte.length);
        const matrizen=orte.map(([u,v],i)=>{
          const [x,z]=l.welt(u,v);
          const m=new THREE.Matrix4().makeRotationY(l.drehung+richtung(plan,orte,i))
            .scale(new THREE.Vector3().setScalar(skala)).setPosition(x,hoeheAufFlaeche(feld,x,z),z);
          n.setMatrixAt(i,m);
          bild.setMatrixAt(i,m);
          n.getMatrixAt(i,m); // Die Entfernung auf dieselbe Float32-Lage wie im Shader beziehen.
          return m;
        });
        einbauen(art,n,wald.tiefe);
        einbauen(art+'-fern',bild);
        bild.visible=false;
        bild.count=0;
        frei.push(()=>{karte.dispose();stoff.dispose();});
        // Nahinstanzen zuerst, dahinter der Rest für den Sonnenpass.
        // Ein entfernter Baum darf in dieselbe Schattenkarte fallen.
        let nah=orte.length, vorher=-1;
        n.onBeforeShadow=()=>{ n.count=orte.length; netz.setDrawRange(0,werfer); };
        n.onAfterShadow=()=>{ n.count=nah; netz.setDrawRange(0,Infinity); };
        auswahl.push(kamera=>{
          let maske=0;
          for(let i=0;i<matrizen.length;i++) {
            const e=matrizen[i].elements;
            const d=Math.hypot(e[12]-kamera.x,e[13]-kamera.y,e[14]-kamera.z);
            if (d<wechsel.value.x) maske|=1<<(2*i);
            if (d>wechsel.value.x-wechsel.value.y) maske|=2<<(2*i);
          }
          if (maske===vorher) return;
          vorher=maske;
          let hinten=orte.length;
          nah=bild.count=0;
          for(let i=0;i<matrizen.length;i++) {
            n.setMatrixAt(maske & (1<<(2*i)) ? nah++ : --hinten,matrizen[i]);
            if (maske & (2<<(2*i))) bild.setMatrixAt(bild.count++,matrizen[i]);
          }
          n.count=nah;
          n.instanceMatrix.needsUpdate=bild.instanceMatrix.needsUpdate=true;
          bild.visible=bild.count>0;
        });
      }
      const g=landschaftsStrauchGeometrie(hartriegel), m=hofStrauchMaterial(hartriegel);
      const stoff=m.clone();
      stoff.onBeforeCompile=m.onBeforeCompile; stoff.onBeforeRender=m.onBeforeRender;
      stoff.customProgramCacheKey=()=>m.customProgramCacheKey();
      blende(stoff,bereich);
      const plaetze=gebuesch(plan,l,feld,g), busch=new THREE.InstancedMesh(g,stoff,plaetze.length);
      plaetze.forEach((ort,i)=>busch.setMatrixAt(i,ort));
      einbauen('hartriegel',busch);
      frei.push(()=>stoff.dispose());
      const herde=gebuesch(plan,l,feld,staude,true), nesseln=new THREE.InstancedMesh(staude,kraut(trupp.material,zeit),herde.length);
      herde.forEach((ort,i)=>nesseln.setMatrixAt(i,ort));
      blende(nesseln.material,boden);
      einbauen('brennnessel',nesseln);
      frei.push(()=>nesseln.material.dispose());
      const stellen=krautschicht(plan,l,feld);
      const wiese=gras(l,feld,zeit,kraut,stellen,brombeere), laub=bodenlaub(plan,altlaub,l,feld,stellen);
      for (const n of [wiese,laub]) {
        blende(n.material,n===laub ? boden : bereich);
        einbauen(n===wiese ? 'horste':'bodenefeu',n);
        frei.push(()=>{n.material.dispose();n.geometry.dispose();});
      }
      aktuell={gruppe,wind:wald.setzeZeit,zeit,wechsel:auswahl,boden,nah:[laub,nesseln]};
      return {gruppe,entsorge() {
        frei.forEach(f=>f());
      }};
    },
    sicht(d:number,grenzen:Hauslage['b']['spiel']['stufenM'],kamera?:Kamera) {
      if(!aktuell) return;
      bereich.x=Math.max(0,stufenanteil(d,grenzen)-1);
      aktuell.gruppe.visible=d<grenzen[3];
      // Dieselbe Nahblende wie die Stufe der Wand, bezogen auf die
      // Hausmitte. Die Sträucher und Horste bleiben bis zur Hausferne.
      aktuell.boden.x=Math.min(1,stufenanteil(d,grenzen));
      for(const n of aktuell.nah) n.visible=d<grenzen[1];
      if(kamera && aktuell.gruppe.visible) for (const waehle of aktuell.wechsel) waehle(kamera);
      aktuell.wind(aktuell.zeit.value);
    },
    entsorge() {
      aktuell=undefined;
      for (const {netz} of baeume) netz.dispose();
      scene.traverse(n=>{
        if (!(n instanceof THREE.Mesh)) return;
        n.geometry.dispose();
        n.material.map?.dispose();
        n.material.dispose();
      });
    },
  };
}

/** D1721. siedlungsrand.staffel vereint alle Horste einer Art zu einem Netz.
 * pflanzenexport.MUSTER kennt weder „mittel1“ noch „Unterholz 0“ und kürzt
 * große Vorlagen auf 600 Flächen. Deshalb hier die Instanzen vor der Vereinigung
 * und die ursprünglichen Spielnetze. Keine zusätzliche Aussaat. */
type Stelle = [number,number,number,number,number];

/** D1784. Halme bis an die Platten und in deren Fugen, dieselbe Fugenlage wie auf dem Belag. `d` ist der Abstand zur
 * Fahrbahnkante, innen negativ. Auf den Platten bleibt das Gras kurz, in der Mitte wird es niedergetreten. */
function halmAmWeg(ort:Stelle,d:number,x:number,z:number) {
  const los=ort[3]*97%1, innen=-d;
  if(d>0) {
    ort[4]*=THREE.MathUtils.lerp(.5,1,THREE.MathUtils.smoothstep(d,0,.8));
    return true;
  }
  if(los<1-THREE.MathUtils.smoothstep(innen,.30,.75)) ort[4]*=.45;
  // D1852: Mitten in der heilen Decke wurzelt nichts mehr, nur noch am Rand.
  else if(!RISSE_AN && fugenabstand(x,z)<.05 && los<(innen<1 ? 1 : .45)) {
    ort[4]*=.28;
  } else return false;
  // Die Decke steigt auf dem äußeren halben Meter auf ihre volle Höhe (schliesseWegsaum).
  ort[2]+=WEG_UEBER_GRUND*Math.min(1,innen/.5);
  return true;
}

/** Kurzer Trittrasen am Pfad und an den Platten: Jeder grüne Horst nahe am Rand bekommt niedrige Ableger ringsum.
 * Ohne sie bleibt zwischen Tritt und hoher Wiese ein kahler Streifen, den es auf altem Boden nicht gibt. */
function trittrasen({orte,kachel}:ReturnType<typeof halmorte>,l:Hauslage,weg:(x:number,z:number)=>number,endeM:number) {
  const {b}=l, r=mulberry(orte.length), halb=b.breite/2;
  for(const ort of [...orte]) {
    const k=kachel.get(ort)!, [u,v]=ort, d=weg(...l.welt(u,v));
    const amPfad=v>halb+.2 && v<halb+endeM && d>0 && Math.abs(pfadabstand(b,u,v)-b.spiel.umfeld.pfadM/2-.35)<.6;
    if(k.art!=='gruen' || !amPfad && !(d>-.7 && d<.9)) continue;
    // Am Belag dichter: Dort läuft die Decke auf einem halben Meter aus, und das Gras steht bis an die festen Platten.
    for(let i=d<.4 ? 7 : 4;i>0;i--) {
      const x=u+.7*(r()-.5), y=v+.7*(r()-.5), w=r()*2*Math.PI, mass=k.groesse*(.28+.24*r());
      if(y<halb+.12 || pfadrand(b,x,y,endeM)<-.06 || Math.abs(x-b.tuer.x)<.75 && y<halb+2.4) continue;
      const neu:Stelle=[x,y,-.01,w,mass];
      kachel.set(neu,k);
      orte.push(neu);
    }
  }
}

/** Der Abstand der Wege endet an der Fahrbahnkante bei null. Für die Halme auf dem Belag zählt auch der Weg nach innen,
 * dafür bleibt ein um `WEGKERN` schmalerer Kern. Tiefer innen gilt nur noch die Fuge. */
const WEGKERN=1;
function wegabstand(welt:Weltdaten,feld:HoehenFeld) {
  const [s,w,n,o]=welt.bbox;
  const bauen=(schmaler:number)=>baueWegabstand(welt.wege.map(a=>({halb:Math.max(.05,fahrbahnbreite(a)/2-schmaler),
    punkte:a.punkte.map(([lat,lon]):Punkt=>[
      ((lon-w)/(o-w)-.5)*feld.breiteMeter,((n-lat)/(n-s)-.5)*feld.tiefeMeter])})));
  const aussen=feld.hausplanum?.wegabstand ?? bauen(0);
  let kern:typeof aussen|undefined;
  return (x:number,z:number)=>aussen(x,z) || (kern??=bauen(WEGKERN))(x,z)-WEGKERN;
}

/** In der Fahrspur der Blender-Szene fehlen die übernommenen Wiesenpflanzen. Im Spiel liegt der Weg woanders,
 * die Lücke füllen Nachbarn vom Rand derselben Spur. */
function fuelleSpur(orte:Record<string,Stelle[]>,{v,neigung,breiteM}:NonNullable<Hauswiese['spur']>) {
  const r=mulberry(Math.round(v*100)), hub=1.3*breiteM, gefuellt={...orte};
  for(const art in orte) if(wiesenarten.has(art)) gefuellt[art]=orte[art].concat(orte[art].flatMap(([a,b,h,w,m]):Stelle[]=>{
    const s=b-v-neigung*a;
    return Math.abs(s)>breiteM && Math.abs(s)<breiteM+hub && r()<.65 ? [[a,b-Math.sign(s)*hub,h,w+1+4*r(),m*(.8+.3*r())]] : [];
  }));
  return gefuellt;
}

function freieOrte(l:Hauslage,welt:Weltdaten,feld:HoehenFeld,stellen:Record<string,Stelle[]>,weg:ReturnType<typeof wegabstand>) {
  const [s,w,n,o]=welt.bbox;
  const meter=([lat,lon]:readonly number[]):Punkt=>[
    ((lon-w)/(o-w)-.5)*feld.breiteMeter,((n-lat)/(n-s)-.5)*feld.tiefeMeter];
  // Alle Grundrisse prüfen, auch solche ohne Planum. Nur überlappende
  // Hüllrechtecke kommen für die Übertragung überhaupt infrage.
  const bestand=new THREE.Box2(), p=new THREE.Vector2();
  for(const orte of Object.values(stellen)) for(const [u,v] of orte)
    bestand.expandByPoint(p.set(...l.welt(u,v)));
  const ringe=welt.gebaeude.map(g=>g.punkte.map(meter)).filter(ring=>{
    const rahmen=new THREE.Box2();
    for(const [x,z] of ring) rahmen.expandByPoint(p.set(x,z));
    return rahmen.intersectsBox(bestand);
  });
  const frei:Record<string,Stelle[]>={};
  for(const [art,orte] of Object.entries(stellen)) frei[art]=orte.filter(ort=>{
    const [x,z]=l.welt(ort[0],ort[1]), d=weg(x,z);
    return (art==='halm' ? halmAmWeg(ort,d,x,z) : d>0) && ringe.every(r=>abstandZumRing(x,z,r)>0);
  });
  return frei;
}

/** Zwölf Tritte aus siedlungsrand.zugang. Die Geländehöhe trägt den
 * Plattenmittelpunkt. Ein starres Stück kippt mit dem örtlichen Gefälle. */
function trittplatten(l:Hauslage,feld:HoehenFeld,platten:[number,number,number][][],steinM:number) {
  const position:number[]=[], uv:number[]=[], index:number[]=[];
  const h=(x:number,z:number)=>hoeheAufFlaeche(feld,x,z);
  const p=new THREE.Vector3(), oben=new THREE.Vector3(0,1,0);
  for(const platte of platten) {
    const punkte=platte.map(([u,v,y])=>{
      const [x,z]=l.welt(u,-v);
      return new THREE.Vector3(x,y,z);
    });
    const rahmen=new THREE.Box3().setFromPoints(punkte);
    const {x,z}=rahmen.getCenter(p);
    const {x:dx,z:dz}=rahmen.getSize(p).multiplyScalar(.5);
    const senkrecht=new THREE.Vector3((h(x-dx,z)-h(x+dx,z))/(2*dx),1,(h(x,z-dz)-h(x,z+dz))/(2*dz));
    const neigung=new THREE.Quaternion().setFromUnitVectors(oben,senkrecht.normalize());
    const mitte=new THREE.Vector3(x,h(x,z),z);
    for(const [i,punkt] of punkte.entries()) {
      if(i%4===0) {
        const j=position.length/3;
        index.push(j,j+1,j+2,j,j+2,j+3);
      }
      punkt.sub(p.set(x,0,z)).applyQuaternion(neigung).add(mitte);
      position.push(...punkt.toArray());
      uv.push(platte[i][0]/steinM,platte[i][1]/steinM);
    }
  }
  const g=new THREE.BufferGeometry().setIndex(index)
    .setAttribute('position',new THREE.Float32BufferAttribute(position,3))
    .setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

/** Originale Knoten einschließlich der Meshopt-Entpackung übernehmen. Bei
 * normierten Short-Positionen würde ein applyMatrix4 direkt ins Attribut
 * die Spitzen und die Wurzeln jenseits von ±1 m abschneiden. */
function spielnetz(o:THREE.Mesh) {
  const g:THREE.BufferGeometry=o.geometry;
  const a=g.getAttribute('position');
  if (a.normalized) {
    const p=new THREE.Vector3(), ort=new Float32Array(a.count*3);
    for(let i=0;i<a.count;i++) p.fromBufferAttribute(a,i).toArray(ort,3*i);
    g.setAttribute('position',new THREE.BufferAttribute(ort,3));
  }
  g.applyMatrix4(o.matrixWorld);
  if(!g.hasAttribute('normal')) g.computeVertexNormals();
  return g;
}

/** Arten, die Blender als eigenes Objekt aus einer GLB setzt. Wiese und Gebüsch entstehen dort als Netz mit Drehung. */
const ausGlb=/^(baum-|farn_scan_|totholz_|nessel_|kraut_[ab]_)/;
/** Kleinpflanzen aus wiese.glb. Einzelne Stauden, Farne und Blüten bleiben vollzählig. */
const wiesenarten=new Set(['bermuda','mittel1','mittel2','scharbock','loewenzahn','sauerampfer','kraut']);
/** Gezeigter Anteil eines Pflanzenfelds im Vorlagenlaub, stetig über dem Abstand zum Feldrand. Feste Grenzen ließen beim
 * Gehen bis zu zwei Drittel eines Felds in einem Bild erscheinen. Ab 9 m deckt ein Halm weniger als einen Bildpunkt Breite.
 * `grenze` liegt zwischen 18 und 35 m. */
export function feldanteil(d:number,wiese:boolean,grenze:number) {
  const punkte=wiese ? [[6,1],[12,.6],[18,.42],[grenze,.36],[35,.25],[45,.125]] : [[grenze,1],[35,.33],[45,.125]];
  let [a,x]=punkte[0];
  for(const [b,y] of punkte) {
    if(d<b) return b===a ? y : x+(y-x)*Math.max(0,(d-a)/(b-a));
    [a,x]=[b,y];
  }
  return x;
}
type Himmelsraster=ReturnType<typeof Vorlagerand.parse>['himmel'];

/** D1730. Himmelsanteil 0 bis 1 am Hausmaß u, v und in der Höhe h, zwischen den Rasterpunkten linear. */
export function himmelsanteil(r:Himmelsraster,u:number,v:number,h:number) {
  const stelle=(x:number,n:number):[number,number]=>{
    const p=THREE.MathUtils.clamp(x,0,n-1), i=Math.min(n-2,Math.floor(p));
    return [i,p-i];
  };
  const [i,x]=stelle((u-r.von[0])/r.schrittM,r.spalten), [j,y]=stelle((v-r.von[1])/r.schrittM,r.zeilen);
  const hoehe=THREE.MathUtils.clamp(h,r.hoehenM[0],r.hoehenM.at(-1)!);
  const k=Math.min(r.hoehenM.length-2,r.hoehenM.findLastIndex(a=>a<=hoehe));
  const z=(hoehe-r.hoehenM[k])/(r.hoehenM[k+1]-r.hoehenM[k]);
  const wert=(a:number,b:number,c:number)=>r.prozent[((k+c)*r.zeilen+j+b)*r.spalten+i+a];
  const flaeche=(c:number)=>THREE.MathUtils.lerp(THREE.MathUtils.lerp(wert(0,0,c),wert(1,0,c),x),
    THREE.MathUtils.lerp(wert(0,1,c),wert(1,1,c),x),y);
  return THREE.MathUtils.lerp(flaeche(0),flaeche(1),z)/100;
}

/** Töne aus siedlungsrand.py: `laub` für Birke, Buche und Gebüsch, `stamm` für helle Rinde und dunkle Borke. */
const VORLAGE={
  birke:{laub:[2,1.61,.92],rinde:[2.94,2.85,2.59]},
  buche:{laub:[1.76,1.39,.75],rinde:[.91,.86,.75]},
  /** Mitte der weichen Kartendeckung .25 bis .58 aus `laub`. Bei .30 wären die Kronen dichter als in der Vorlage. */
  deckung:.415,
  strauch:[1.92,1.61,.91], borke:[.16,.18,.11], durchlass:.29, durchlassFarn:.15,
  /** Mittlere Blattfarbe, `strauchzweige` mal Ton, linear über die gedeckten Texel. */
  nachbar:[.168,.213,.033],
} as const;
const vec=(a:readonly number[])=>'vec3('+a.map(x=>x.toFixed(4)).join(',')+')';

/** Die Eckfarbe trägt je Art den Ton der Vorlage, Laub und Holz trennt weiter der Alphakanal.
 * Fußdunkel und Borke kommen aus dem Stoff, nicht mehr aus der Ecke. */
function vorlagenton(g:THREE.BufferGeometry,art:keyof Pick<typeof VORLAGE,'birke'|'buche'>) {
  const f=g.getAttribute('color'), uv=g.getAttribute('uv'), ton=new Float32Array(4*f.count);
  for(let i=0;i<f.count;i++) {
    const laub=f.getW(i)>.5;
    ton.set(laub ? VORLAGE[art].laub : VORLAGE[art].rinde,4*i);
    ton[4*i+3]=+laub;
    // Unter -.5 griffe sonst die helle Moorbirkenregel der Region (windmaterial.ts).
    if(!laub) uv.setX(i,0);
  }
  g.setAttribute('color',new THREE.BufferAttribute(ton,4));
}

function ersetze(quelle:string,alt:string|RegExp,neu:string) {
  const s=quelle.replace(alt,()=>neu);
  if(s===quelle) throw Error('Vorlagenlaub: Shaderstelle fehlt '+alt);
  return s;
}

/** D1730. Himmelslicht nur, soweit der Himmel am Standort offen ist. `aHimmel` nennt den Anteil am Fuß, an der Spitze
 * und die Höhe des Netzes. Den verdeckten Teil füllen Nachbarblätter mit einer Rückstrahlung: Reflexion und Durchlicht der
 * Vorlage zusammen, so weit beschienen wie der Standort selbst (Näherung, höhere Ordnungen fehlen).
 * Auf der Blattfläche teilen sich Vorder- und Rückseite dasselbe Himmelslicht wie in Blender.
 * `matt` nimmt den Glanz weg, den die Vorlage nicht hat. */
function mitStandort(m:THREE.MeshStandardMaterial,name:string,durchlass:number,maske='1.',matt=false,
  weiter?:(sh:{fragmentShader:string;uniforms:Record<string,THREE.IUniform>})=>void) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-vorlage-'+name;
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    weiter?.(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
attribute vec3 aHimmel; varying float vFreierHimmel;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vFreierHimmel=mix(aHimmel.x,aHimmel.y,clamp(position.y/aHimmel.z,0.,1.));`);
    sh.fragmentShader=ersetze(sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFreierHimmel;'),
      '#include <aomap_fragment>',`#include <aomap_fragment>
{
  ${durchlass ? `#if NUM_HEMI_LIGHTS > 0
    reflectedLight.indirectDiffuse+=BRDF_Lambert(diffuseColor.rgb)*${durchlass.toFixed(3)}*${maske}
      *(getHemisphereLightIrradiance(hemisphereLights[0],-geometryNormal)-getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal));
  #endif` : ''}
  reflectedLight.indirectDiffuse*=vFreierHimmel;
  #if NUM_HEMI_LIGHTS > 0 && NUM_DIR_LIGHTS > 0
    reflectedLight.indirectDiffuse+=BRDF_Lambert(diffuseColor.rgb)*${vec(VORLAGE.nachbar)}*(1.-vFreierHimmel)*vFreierHimmel
      *(.5*(hemisphereLights[0].skyColor+hemisphereLights[0].groundColor)+.5*directionalLights[0].color);
  #endif
  reflectedLight.indirectSpecular*=vFreierHimmel${matt ? `*(1.-${maske})` : ''};
  ${matt ? `reflectedLight.directSpecular*=1.-${maske};` : ''}
}`);
  };
  return m;
}

/** D1731. Rinde wie in windmaterial.ts, ohne Moos. Dort liest jeder Holzpunkt acht Karten, das war fast die Hälfte der
 * Kosten des ganzen Vorlagerands. Ab 14 m genügt je Karte die Seite, die zur Kamera zeigt, ohne Relief. Das Relief blendet
 * ab 9 m aus, damit am Wechsel nichts springt. */
const rindeGlsl=/* glsl */ `  if (istHolz) {
    vec3 rN=normalize(vRindeNormal);
    vec2 rw=pow(abs(rN.xz)+1e-3,vec2(4.)); rw/=rw.x+rw.y;
    float rWeite=length(vViewPosition), rHoehe=vRindePos.y, kork=1.;
    vec3 bOrt=vRindePos/1.7, kOrt=vRindePos*vec3(1.68,4.2,1.68);
    vec3 bZu=uRindeKachel.xyx/1.7, kZu=uRindeKachel.xyx*vec3(1.68,4.2,1.68);
    vec4 rindeScan, knoten;
    rindeNormale=rN; rindeRauheit=.9;
    vec2 uvA=rindenOrt.zy, uvB=rindenOrt.xy+.5;
    if(rWeite<14.) {
      // Eine Seite unter 3 % sieht man nicht. Ein Quadrat aus vier Bildpunkten liegt immer ganz auf Holz, die Mips stimmen also.
      rw=step(.03,rw)*rw; rw/=rw.x+rw.y;
      rindeScan=knoten=vec4(0.);
      vec4 rnA=vec4(.5,.5,1.,0.), rnB=rnA;
      float k=0.;
      if(rw.x>0.) {
        rindeScan+=texture2D(uRindeFarbe,uvA)*rw.x; knoten+=texture2D(uBorke,bOrt.zy)*rw.x;
        k+=texture2D(uRindeFarbe,kOrt.zy).a*rw.x; rnA=texture2D(uRindeNormal,uvA);
      }
      if(rw.y>0.) {
        rindeScan+=texture2D(uRindeFarbe,uvB)*rw.y; knoten+=texture2D(uBorke,bOrt.xy)*rw.y;
        k+=texture2D(uRindeFarbe,kOrt.xy).a*rw.y; rnB=texture2D(uRindeNormal,uvB);
      }
      kork=k;
      float relief=1.-smoothstep(9.,14.,rWeite);
      rindeRauheit=mix(.9,rnA.a*rw.x+rnB.a*rw.y,relief);
      vec3 tA=rnA.xyz*2.-1., tB=rnB.xyz*2.-1.;
      vec3 nA=vec3(tA.xy+rN.zy,abs(tA.z)*rN.x), nB=vec3(tB.xy+rN.xy,abs(tB.z)*rN.z);
      rindeNormale=normalize(mix(rN,normalize(nA.zyx*rw.x+nB*rw.y),relief));
    } else {
      bool seite=rw.x>rw.y;
      vec2 dx=seite ? rdx.zy : rdx.xy, dy=seite ? rdy.zy : rdy.xy, kachel=vec2(textureSize(uRindeFarbe,0));
      float stufe=.5*log2(max(1e-8,max(dot(dx*kachel,dx*kachel),dot(dy*kachel,dy*kachel))))-.5;
      rindeScan=textureLod(uRindeFarbe,seite ? uvA : uvB,stufe);
      knoten=textureLod(uBorke,seite ? bOrt.zy : bOrt.xy,stufe+log2(bZu.y*float(textureSize(uBorke,0).y)/kachel.y));
      if(vColor.r>1.5) kork=textureLod(uRindeFarbe,seite ? kOrt.zy : kOrt.xy,stufe+log2(kZu.y)).a;
    }
    float rinne=1.-smoothstep(.12,.43,rindeScan.a);
    vec3 holzFarbe=rindeScan.rgb*(1.-(1.-smoothstep(5.,18.,rWeite))*rinne*(uRindeKachel.y<3. ? .31 : .12));
    float dunkel=max(1.-smoothstep(.448,.565,knoten.a),.82*(1.-clamp(rHoehe/2.1,0.,1.)));
    if(vColor.r>1.5) dunkel=max(dunkel,1.-clamp((kork-.304)/.066,0.,1.));
    diffuseColor.rgb=mix(diffuseColor.rgb*holzFarbe,knoten.rgb*${vec(VORLAGE.borke)},dunkel);
  }`;

/** Laub und Rinde der Bäume wie `laub` und `stamm`. Die Moosregel D364 (Wetterseite bis 3,8 m) entfällt hier:
 * Der Aufhellfaktor der Birke traf das Moos mit und färbte den Stamm grün. Die Vorlage hat dunkle Borke statt Moos. */
function vorlagenwald(m:THREE.MeshStandardMaterial,borke:THREE.Texture,tiefe?:THREE.Material) {
  // Farbe und Schatten schneiden die Blattkarte an derselben Stelle.
  const licht=(f:string)=>ersetze(f,'triebFarbe.a < .30',`triebFarbe.a < ${VORLAGE.deckung}`);
  if(tiefe) {
    const vorher=tiefe.onBeforeCompile, key=tiefe.customProgramCacheKey();
    tiefe.customProgramCacheKey=()=>key+'-vorlage';
    tiefe.onBeforeCompile=function(sh,renderer) {
      vorher.call(this,sh,renderer);
      sh.fragmentShader=licht(sh.fragmentShader);
    };
  }
  return mitStandort(m,'wald',VORLAGE.durchlass,'laubmaske',true,sh=>{
    sh.uniforms.uBorke={value:borke};
    sh.uniforms.uDurchlass={value:VORLAGE.durchlass};
    // Ohne die Farbwolken der Region, die Vorlage hat einen Ton je Art. Spart zugleich zwei Rauschwerte je Blattpunkt.
    sh.uniforms.uLoecher={value:0};
    let f=ersetze(licht(sh.fragmentShader),'#include <common>','#include <common>\nuniform sampler2D uBorke;');
    f=ersetze(f,'diffuseColor.rgb = triebFarbe.rgb *','diffuseColor.rgb = triebFarbe.rgb * vColor.rgb *');
    f=ersetze(f,'reflectedLight.indirectDiffuse *= 1.0 - uDurchlass;','');
    f=ersetze(f,/  if \(istHolz\) \{\s*vec3 rN = [\s\S]*?rindeNormale = normalize\([^;]*;\s*\}/,rindeGlsl);
    sh.fragmentShader=f;
  });
}

/** `krautMaterial` legt das Durchlicht auf das volle Auflicht und kippt jede Normale nach oben (D741, Felsmulde).
 * Hier teilen sich beide Seiten das Licht nach dem Mischer der Vorlage, die Blattlage bleibt. */
function vorlagenkraut(m:THREE.MeshStandardMaterial,durchlass:number,matt:boolean) {
  return mitStandort(m,'kraut-'+durchlass+matt,durchlass,'1.',matt,sh=>{
    let f=ersetze(sh.fragmentShader,/normal = normalize\(normal \+ \.85 \* [^;]*;/,'');
    f=ersetze(f,/reflectedLight\.directDiffuse \+= saturate\(-dot\(geometryNormal, directLight\.direction\)\)[^;]*;/,'');
    sh.fragmentShader=durchlass ? gegenlicht(f,durchlass.toFixed(3)) : f;
  });
}

const halmkacheln=halmkarten.kacheln as unknown as HorstKachel[];
/** D1765. Feine Halme zwischen den Horsten wie in `foerstervorlage.umgebung`: vorn dichter, im Kies nur einzelne
 * kurze. Seed statt Standortliste. Die Drehung zählt je Karte, die Kachel je Standort. */
export function halmorte(w:Hauswiese,b:Hauslage['b']) {
  const r=mulberry(w.saat), [links,rechts,hinten,vorn]=w.feldM, halb=b.breite/2;
  const zwischen=(von:number,bis:number)=>von+(bis-von)*r();
  const lose=halmkacheln.map(k=>k.art==='gruen' ? 5 : 1), summe=lose.reduce((a,x)=>a+x,0);
  // Blüten und Rosetten behalten ihr Maß. Hohe Nester und niedrige Stellen in Metern Abstand, wie auf einer Wiese, die niemand mäht.
  const wuchs=(u:number,v:number)=>THREE.MathUtils.lerp(...w.wuchs,
    THREE.MathUtils.smoothstep(.5+.25*(Math.sin(u*.9+1.7*Math.sin(v*.6))+Math.sin(v*1.1+1.4*Math.sin(u*.5+2))),.25,.8));
  const orte:Stelle[]=[], kachel=new WeakMap<Stelle,HorstKachel>();
  for(let i=0;i<w.halme;i++) {
    // Dreiecksverteilung mit der Spitze am vorderen Feldrand, bis 6 m hinter die Hausmitte.
    const v=r()<.7 ? vorn-(vorn+6)*(1-Math.sqrt(1-r())) : zwischen(hinten,vorn), u=zwischen(links,rechts);
    const abstand=Math.max(-u,u-b.laenge,Math.abs(v)-halb);
    // D1784: Am Trampelpfad werden die Halme zum Rand hin seltener und kürzer. In der Mitte tritt sie jeder Schritt nieder.
    const quer=pfadabstand(b,u,v), rand=pfadrand(b,u,v,w.pfadEndeM);
    const kahl=abstand<w.kiesM;
    if(r()*w.randM>Math.min(u-links,rechts-u,v-hinten,vorn-v)) continue;
    if(abstand<.12 || Math.abs(u-b.tuer.x)<.75 && v>0 && v<halb+2.4 || kahl && r()<.93) continue;
    if(quer<.16 || rand<.1 && r()>THREE.MathUtils.smoothstep(rand,-.25,.1)) continue;
    const niedrig=THREE.MathUtils.smoothstep(rand,-.1,.9);
    let los=r()*summe, n=0;
    while(n<lose.length-1 && (los-=lose[n])>=0) n++;
    const k=halmkacheln[n], ort:Stelle=[u,v,-.01,r()*2*Math.PI,
      k.groesse*(kahl ? zwischen(.35,.6) : zwischen(.8,1.35)*(k.art==='blume'||k.art==='kraut' ? 1 : wuchs(u,v))*THREE.MathUtils.lerp(.30,1,niedrig))];
    kachel.set(ort,k);
    orte.push(ort);
  }
  return {orte,kachel};
}

/** Zwei gekreuzte Karten mit Kantenlänge 1, uv ab der Wurzel. */
function halmnetz() {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0, 0,0,.5,0,0,-.5,0,1,-.5,0,1,.5],3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1, 1,0,0,1,0,0,1,0,0,1,0,0],3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1, 0,0,1,0,1,1,0,1],2));
  g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  return g;
}

/** Je Standort eine Kachel des Horstatlas. Dessen Farben sind linear mit der Deckung gewichtet (D272). Aus der Ferne wird die
 * Deckung zur Kantenglättung, eine feste Schwelle machte aus feinen Halmen geschlossene Flecken. */
function mitHalmkachel(m:THREE.MeshStandardMaterial) {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-halm';
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.vertexShader='attribute vec4 aKachel; varying float vHalmhoehe;\n'+ersetze(sh.vertexShader,'#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv=aKachel.xy+uv*aKachel.zw;\nvHalmhoehe=uv.y;');
    // Unten verdecken sich die Halme gegenseitig, in Blender rechnet das der Strahlengang.
    sh.fragmentShader='varying float vHalmhoehe;\n'+ersetze(sh.fragmentShader,'#include <map_fragment>',`vec4 halm=texture2D(map,vMapUv);
      diffuseColor*=vec4(halm.rgb/max(halm.a,1e-5)*mix(.28,1.,smoothstep(0.,.55,vHalmhoehe)),halm.a);`);
    sh.fragmentShader=ersetze(sh.fragmentShader,'#include <alphatest_fragment>',`diffuseColor.a=min(1.,1.5*diffuseColor.a);
      if(diffuseColor.a<.1) discard;`);
  };
}

/** Eigene Fassung des gemeinsamen Strauchstoffs. Karte, Wind und Nahlaub laufen über dieselben Shaderhaken. */
function vorlagenstrauch(basis:THREE.MeshStandardMaterial) {
  const m=basis.clone(), key=basis.customProgramCacheKey();
  m.onBeforeCompile=(sh,renderer)=>basis.onBeforeCompile(sh,renderer);
  m.customProgramCacheKey=()=>key;
  return mitStandort(m,'strauch',VORLAGE.durchlass,'vStrauchBlatt',true,sh=>{
    sh.uniforms.uDurchlass={value:VORLAGE.durchlass};
    let f=ersetze(sh.fragmentShader,'diffuseColor *= mix(vec4(1.0), texture2D(map, vMapUv), vStrauchBlatt);',
      `diffuseColor *= mix(vec4(1.0), texture2D(map, vMapUv)*vec4(${vec(VORLAGE.strauch)},1.), vStrauchBlatt);`);
    sh.fragmentShader=ersetze(f,'reflectedLight.indirectDiffuse *= 1.0 - uDurchlass;','');
  });
}

export async function ladeVorlagerand(lader:GLTFLoader,nummer:number,rand:Hausvorlage['rand'],treu=VORLAGELAUB_AN,wiese?:Hauswiese) {
  const {orte,platten,horste,himmel}=Vorlagerand.parse(
    (await import(`../../content/hausblaetter/zuschnitte/vorlagerand-${nummer}.json`)).default);
  // In der freigegebenen Vorlage steht jede Pflanze aus einer GLB ungedreht. Der Import legt die Drehung als Quaternion
  // an, `pflanze` in siedlungsrand.py schreibt aber den Eulerwinkel, und den übergeht Blender. Am vorderen Stamm
  // entscheidet das über Neigung, sichtbaren Ast und Sonnenseite. Auch das Himmelsraster stammt aus diesem Stand.
  if(treu) for(const art in orte) if(ausGlb.test(art))
    orte[art]=orte[art].map(([u,v,h,,faktor]):Stelle=>[u,v,h,0,faktor]);
  lader.setMeshoptDecoder(MeshoptDecoder);
  const netze=new Map<string,THREE.BufferGeometry>(), wurzeln=new Map<string,Punkt[]>();
  const stoffe=new Map<string,THREE.MeshStandardMaterial>(), bilder=new Set<THREE.Texture>();
  const geladen=new Set<THREE.Material>(), geometrien=new Set<THREE.BufferGeometry>();
  const laden=async (pfad:string,name?:string)=>{
    const {scene}=await lader.loadAsync(pfad);
    scene.updateMatrixWorld(true);
    scene.traverse(o=>{
      if(!(o instanceof THREE.Mesh)) return;
      geometrien.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material]) {
        geladen.add(m);
        for(const t of Object.values(m)) if(t instanceof THREE.Texture) bilder.add(t);
      }
      const art=name??o.name;
      if(!(art in orte)) return;
      const g=spielnetz(o);
      netze.set(art,g);
      const baum=BLENDER_BAEUME.find(b=>b.datei===art);
      if(baum) {
        windAusHoehe(g,baum.hoehe);
        if(treu) vorlagenton(g,art.includes('birke')?'birke':'buche');
        else if(art.includes('birke')) birkenrinde(g,1);
        wurzeln.set(art,stammring(g));
      }
      if(art.endsWith('_nah')) stoffe.set(art,o.material);
    });
  };
  if(horste.length) orte.weiss=orte.gruen=horste.map(([x,z,a])=>[x,z,0,a,1]);
  await Promise.all([laden('/material/dorf11/wiese.glb'),laden(propPfad('kraut_scan_hof')),
    ...(horste.length ? [laden('/hausbau/vorlage-blueten.glb')] : []),
    ...Object.keys(orte).filter(k=>/^(baum-|farn_scan_|totholz_)/.test(k)).map(k=>laden(propPfad(k),k))]);
  const strauch=(art:string)=>STRAUCH_BEGINN+Number(art.slice('strauch'.length));
  for (const art in orte) {
    if(art.startsWith('strauch')) netze.set(art,landschaftsStrauchGeometrie(strauch(art)));
    if(!netze.has(art)) throw Error('Siedlungsrand ohne Spielnetz '+art);
  }
  const bild=(name:string,normal=false)=>{
    const t=ladeBild('/material/'+name+'.webp');
    if(!normal) t.colorSpace=THREE.SRGBColorSpace;
    t.flipY=false;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    bilder.add(t);
    return t;
  };
  const farbe=(r:number,g:number,b:number)=>new THREE.Color(r,g,b);
  const vorlage=(karte:string,ton:THREE.Color)=>new THREE.MeshStandardMaterial({
    map:bild(karte+'-farbe'),normalMap:bild(karte+'-normal',true),roughness:rand.rauheitHolzStein,color:ton,side:THREE.DoubleSide,
  });
  // Die Farbfaktoren stammen aus siedlungsrand.stein_oder_holz, .saum und .blueten.
  const moder=farbe(...rand.moder), wurzel=farbe(...rand.wurzel);
  stoffe.set('totholz_moderstamm',vorlage('moderholz',moder));
  stoffe.set('totholz_scan_ast',vorlage('ast',moder));
  stoffe.set('totholz_scan_wurzel',vorlage('wurzel-a',wurzel));
  stoffe.set('totholz_scan_wurzel2',vorlage('wurzel-b',wurzel));
  const stein=vorlage('biberstein',farbe(...rand.stein));
  stein.map!.flipY=stein.normalMap!.flipY=true;
  const grasbasis=new THREE.MeshStandardMaterial({map:bild('dorf11/wiese-diff'),color:farbe(...rand.wiese),roughness:1});
  const farnbasis=new THREE.MeshStandardMaterial({map:bild('hof-farn-farbe'),roughness:rand.rauheitFarn});
  const gruen=new THREE.MeshStandardMaterial({color:farbe(...rand.gruen),roughness:1});
  const weiss=new THREE.MeshStandardMaterial({color:farbe(...rand.weiss),roughness:1});
  const borke=treu ? bild('rinde-farbe') : undefined;
  // Je Hauslage, sonst nimmt der nächste Aufbau dem vorigen die Kacheln weg (StrictMode baut doppelt).
  const kacheln=new WeakMap<Hauslage,WeakMap<Stelle,HorstKachel>>();
  const halmbasis=new THREE.MeshStandardMaterial({roughness:1});
  if(wiese) {
    halmbasis.color.setRGB(...wiese.ton);
    if(typeof document!=='undefined') halmbasis.map=(await ladeHorstAtlas()).textur;
    const g=halmnetz();
    netze.set('halm',g);
    geometrien.add(g);
    stoffe.set('halm',halmbasis);
    // Dieselbe Karte mit erhaltener Deckung in jeder Verkleinerung (D1635). Sonst verschwinden die Horste ab wenigen Metern.
    if(DORFHEUTE_AN && typeof document!=='undefined') grasbasis.map=await dorfatlas();
  }
  const plaetze=new WeakMap<Hauslage,Record<string,Stelle[]>>();
  const fern=new THREE.Vector2(0,1);
  let zeige: ((p:THREE.Vector3)=>void)|undefined;
  const kamera=new THREE.Vector3();
  return {
    farne:(_lage:Hauslage,_feld:HoehenFeld):PropInstanz[]=>[],
    staemme(l:Hauslage,welt:Weltdaten,feld:HoehenFeld) {
      const halme=wiese && halmorte(wiese,l.b);
      if(halme) kacheln.set(l,halme.kachel);
      const weg=wegabstand(welt,feld);
      if(halme) trittrasen(halme,l,weg,wiese!.pfadEndeM);
      const satz=wiese?.spur ? fuelleSpur(orte,wiese.spur) : orte;
      const frei=freieOrte(l,welt,feld,halme ? {...satz,halm:halme.orte} : satz,weg);
      for(const [art,fuss] of wurzeln) for(const [u,v,,winkel,skala] of frei[art]) {
        const c=skala*Math.cos(winkel),s=skala*Math.sin(winkel);
        l.koerper.push({ring:fuss.map(([x,z])=>l.welt(u+c*x+s*z,v-s*x+c*z))});
      }
      // Das Haus ist bewohnt: Der Trittpfad von der Tür zum Weg bleibt frei.
      if(wiese) for(const art in frei) if(!/^(baum|strauch|totholz)/.test(art))
        frei[art]=frei[art].filter(([u,v])=>pfadabstand(l.b,u,v)>l.b.spiel.umfeld.pfadM/2 || art==='halm' || v>l.b.breite/2+wiese.pfadEndeM);
      plaetze.set(l,frei);
    },
    baue(l:Hauslage,feld:HoehenFeld,zeit:Zeit,schatten:boolean,blende:Blende,kraut:Parameters<typeof gras>[3]) {
      const frei=plaetze.get(l);
      if(!frei) throw Error('Standorte vor dem Aufbau prüfen');
      const gruppe=new THREE.Group(), eigen=new Set<THREE.Material>();
      const felder:{n:THREE.InstancedMesh;zahl:number;soll:number;rand:number;voll:THREE.Matrix4}[]=[];
      const basis=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide});
      const wald=baueWindMaterial({amplitude:.55,randFarbe:new THREE.Color(0),randStaerke:0,
        loecher:.42,loecherSkala:9,durchlass:.45,rinde:'buche',
        triebkarte:typeof document==='undefined'?undefined:waldtriebTextur('buche')},basis);
      basis.dispose();
      if(borke) vorlagenwald(wald.material,borke,wald.tiefe);
      eigen.add(wald.material);
      if(wald.tiefe) eigen.add(wald.tiefe);
      const eigeneNetze:THREE.BufferGeometry[]=[];
      const beweglich=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>();
      function krautstoff(m:THREE.MeshStandardMaterial) {
        let blatt=beweglich.get(m);
        if(!blatt) {
          blatt=kraut(m,zeit);
          const gras=m===grasbasis||m===halmbasis;
          if(treu) vorlagenkraut(blatt,gras?VORLAGE.durchlass:m===farnbasis?VORLAGE.durchlassFarn:0,gras);
          blatt.alphaToCoverage=Boolean(wiese);
          if(m===halmbasis) mitHalmkachel(blatt);
          else if(wiese && m===grasbasis) blatt.alphaTest=HORST_SCHWELLE;
          beweglich.set(m,blatt);
          eigen.add(blatt);
        }
        return blatt;
      }
      const tritt=trittplatten(l,feld,platten,rand.steinM);
      const pfad=new THREE.Mesh(tritt,stein);
      pfad.name='Tritte'; pfad.receiveShadow=true;
      gruppe.add(pfad);
      const strauchstoffe=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>();
      function strauchstoff(m:THREE.MeshStandardMaterial) {
        if(!treu) return m;
        let blatt=strauchstoffe.get(m);
        if(!blatt) strauchstoffe.set(m,blatt=vorlagenstrauch(m));
        return blatt;
      }
      const m=new THREE.Matrix4(), skala=new THREE.Vector3(), fuss=new THREE.Vector3();
      for(const [art,stellen] of Object.entries(frei)) {
        const g=netze.get(art)!;
        g.computeBoundingBox();
        const netzhoehe=Math.max(.001,g.boundingBox!.max.y);
        const baum=wurzeln.has(art), busch=art.startsWith('strauch'), holz=art.startsWith('totholz_');
        const klein=!(baum||busch||holz);
        const stoff=baum ? wald.material : busch ? strauchstoff(hofStrauchMaterial(strauch(art))) : holz ? stoffe.get(art)! :
          krautstoff(stoffe.get(art) ?? (art.startsWith('farn_')?farnbasis:art==='gruen'?gruen:art==='weiss'?weiss:grasbasis));
        const teile=new Map<string,Stelle[]>();
        for(const ort of stellen) {
          // Feldgröße und Mischreihenfolge wie BauwerkPflanzen D450.
          const k=klein ? Math.floor(ort[0]/12)+','+Math.floor(ort[1]/12) : art;
          const liste=teile.get(k)??[];
          liste.push(ort);
          teile.set(k,liste);
        }
        for(const liste of teile.values()) {
          if(klein) for(let k=liste.length-1;k>0;k--) {
            const j=(k*7919+13)%(k+1);
            [liste[k],liste[j]]=[liste[j],liste[k]];
          }
          // Eigenes Netz je Feld, weil der Himmelsanteil am Standort hängt. Die großen Puffer bleiben geteilt.
          const netz=treu&&!holz ? new THREE.BufferGeometry().setIndex(g.index) : g;
          if(netz!==g) {
            for(const [name,a] of Object.entries(g.attributes)) netz.setAttribute(name,a);
            const offen=new Float32Array(3*liste.length);
            liste.forEach(([u,v,,,faktor],i)=>{
              const hoehe=netzhoehe*faktor*(busch ? strauchHoehe(strauch(art)) : 1);
              // Ein Stamm steht über dem Kraut. Am Boden verdeckt es den Himmel zu vier Fünfteln, ab Kniehöhe ist er frei.
              offen.set([himmelsanteil(himmel,u,v,baum ? 1.8 : 0),himmelsanteil(himmel,u,v,hoehe),netzhoehe],3*i);
            });
            netz.setAttribute('aHimmel',new THREE.InstancedBufferAttribute(offen,3));
            if(art==='halm') netz.setAttribute('aKachel',new THREE.InstancedBufferAttribute(
              new Float32Array(liste.flatMap(ort=>horstRechteckAbWurzel(kacheln.get(l)!.get(ort)!))),4));
            eigeneNetze.push(netz);
          }
          const n=new THREE.InstancedMesh(netz,stoff,liste.length);
          n.name=art; n.receiveShadow=true;
          n.castShadow=schatten&&(baum||holz||treu&&(busch||art.startsWith('nessel')));
          if(baum) n.customDepthMaterial=wald.tiefe;
          liste.forEach(([u,v,h,w,faktor],i)=>{
            const [x,z]=l.welt(u,v), y=hoeheAufFlaeche(feld,x,z);
            const mass=faktor*(busch ? strauchHoehe(strauch(art)) : 1);
            m.makeRotationY(l.drehung+w).scale(skala.setScalar(mass)).setPosition(x,y+h,z);
            if(busch) {
              // An einem geneigten Standort liegen die Stockausschläge
              // seitlich vom Mittelpunkt. Alle Füße bis zum Boden absenken.
              const a=g.getAttribute('position'),wind=g.getAttribute('aWind');
              let grund=y+h;
              for(let j=0;j<a.count;j++) if(!wind.getX(j)) {
                fuss.fromBufferAttribute(a,j).applyMatrix4(m);
                grund=Math.min(grund,hoeheAufFlaeche(feld,fuss.x,fuss.z));
              }
              m.setPosition(x,grund,z);
            }
            n.setMatrixAt(i,m);
          });
          n.computeBoundingSphere();
          gruppe.add(n);
          if(klein) felder.push({n,zahl:liste.length,soll:-1,rand:-1,voll:new THREE.Matrix4()});
        }
      }
      for(const m of eigen) blende(m,fern);
      zeige=p=>{
        gruppe.visible=fern.x<1;
        if(!gruppe.visible) return;
        wald.setzeZeit(zeit.value);
        for(const feldstand of felder) {
          const {n,zahl}=feldstand;
          // D464. Die Nahgrenze gilt ab Feldrand, damit der vollständige
          // Laubgürtel an der Abnahmekamera (19,4 m zur Wand) erhalten bleibt.
          const d=n.boundingSphere!.distanceToPoint(p);
          if(!treu) {
            n.count=d<l.b.spiel.stufenM[1]?zahl:Math.ceil(zahl/(d<35?3:8));
            continue;
          }
          const soll=Math.max(1,zahl*feldanteil(d,wiesenarten.has(n.name),l.b.spiel.stufenM[1]));
          if(soll===feldstand.soll) continue;
          feldstand.soll=soll;
          n.count=Math.ceil(soll);
          // Felder außerhalb des Bilds laden nichts hoch und sammeln Bereiche. Dann ersetzt einer für den ganzen Puffer die vielen.
          if(n.instanceMatrix.updateRanges.length>32) {
            n.instanceMatrix.clearUpdateRanges();
            n.instanceMatrix.addUpdateRange(0,16*zahl);
          }
          // Die letzte Pflanze wächst aus dem Boden, statt in voller Größe zu erscheinen. Die vorige bekommt ihr Maß zurück.
          const letzte=n.count-1, teil=soll-letzte;
          if(feldstand.rand!==letzte) {
            if(feldstand.rand>=0) {
              n.setMatrixAt(feldstand.rand,feldstand.voll);
              n.instanceMatrix.addUpdateRange(16*feldstand.rand,16);
            }
            n.getMatrixAt(letzte,feldstand.voll);
            feldstand.rand=letzte;
          }
          n.setMatrixAt(letzte,m.copy(feldstand.voll).scale(skala.setScalar(teil)));
          n.instanceMatrix.addUpdateRange(16*letzte,16);
          n.instanceMatrix.needsUpdate=true;
        }
      };
      return {gruppe,platten:tritt,entsorge(){
        gruppe.children.forEach(n=>{if(n instanceof THREE.InstancedMesh) n.dispose();});
        for(const m of [...eigen,...strauchstoffe.values()]) m.dispose();
        for(const g of eigeneNetze) g.dispose();
        tritt.dispose();
      }};
    },
    sicht(d:number,grenzen:Hauslage['b']['spiel']['stufenM'],p?:Pick<THREE.Vector3,'x'|'y'|'z'>) {
      fern.x=Math.max(0,stufenanteil(d,grenzen)-1);
      if(p) zeige?.(kamera.set(p.x,p.y,p.z));
    },
    entsorge(){
      for(const m of [...geladen,...stoffe.values(),stein,grasbasis,farnbasis,gruen,weiss]) m.dispose();
      for(const g of geometrien) g.dispose();
      for(const t of bilder) t.dispose();
    },
  };
}
