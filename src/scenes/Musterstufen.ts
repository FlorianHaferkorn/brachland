/** D1635 · Nur Halle 1684. Abstände und Vereinfachungen sind Setzungen.
 * Die normale Fassung bleibt innerhalb von 10 m um die Außenhaut aktiv. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { buendleScans, montiere, werkzeug, type Eintrag, type Vorrat } from './Musterbau.js';
import { fernhorst } from './Mustergarten.js';
import { fernpfanne } from './Musterdach.js';
import { schattenhuelle } from './Dorfpfannen.js';

type Bau=ReturnType<typeof werkzeug>;

/** Abstand zum Dachumriss statt zum Tor, damit man auch an der Rückwand
 * die Nahfassung erreicht. 1 m Hysterese beim Verlassen einer Stufe. */
export function detailstufe(x:number,z:number,alt:number) {
  const d=Math.hypot(Math.max(0,Math.abs(x)-6.95),Math.max(0,Math.abs(z+4.79)-5.92));
  const [nah,mittel]=daten.muster.detailM;
  return d<nah+Number(alt===0) ? 0 : d<mittel+Number(alt<=1) ? 1 : 2;
}

const schattenTeile=new Set(['Schalung','Ortgang','Traufbohle','Modulrahmen','Torlamellen',
  'Sturz','Fensterbank','Nagelbrett','Schutzdach','Beetwand','Beetende','Sparrenkopf']);

function schattenkoerper(wand:number[],teile:Eintrag[],scans:T.Group[]) {
  // Zwei geschlossene Dachflächen aus der Schalung. Sparren und Anbauten
  // als gedrehte Hüllquader ohne Fasen, der Stapel als geschlossener Block.
  const box=new T.BoxGeometry(), p=new T.Vector3(), mass=new T.Vector3();
  function quader(grenze:T.Box3,m:T.Matrix4,unterSchalung=false) {
    // Längste Bauteilachse in Metern vor der Drehung, auch bei Instanzen.
    grenze.getSize(mass).multiply(p.setFromMatrixScale(m));
    if(Math.max(mass.x,mass.y,mass.z)<.15) return;
    const lage=new T.Matrix4().makeScale(...grenze.getSize(mass).toArray())
      .setPosition(grenze.getCenter(p)).premultiply(m);
    // Die Oberseite der Sparren steckt 3 mm in der geschlossenen Schalung.
    for(const i of box.index!.array) {
      if(unterSchalung && box.attributes.normal.getY(i)>.99) continue;
      wand.push(...p.fromBufferAttribute(box.attributes.position,i).applyMatrix4(lage).toArray());
    }
  }
  const stapel=new T.Box3(),identitaet=new T.Matrix4();
  for(const {name,geo,matrix} of teile) {
    if(!schattenTeile.has(name) && name!=='Scheitrinde') continue;
    if(!geo.boundingBox) geo.computeBoundingBox();
    if(name==='Scheitrinde') stapel.union(geo.boundingBox!.clone().applyMatrix4(matrix));
    else if(name==='Torlamellen') {
      // Endleiste und Dichtung schließen den Panzer bis zur lichten Höhe.
      const kasten=geo.boundingBox!.clone(), tor=daten.muster.torwand;
      kasten.min.y=tor.durchlassM-tor.absenkungM;
      quader(kasten,matrix);
    } else quader(geo.boundingBox!,matrix,name==='Sparrenkopf');
  }
  if(!stapel.isEmpty()) quader(stapel,identitaet);
  const fass=scans.find(o=>o.name==='Barrel_02');
  if(fass) quader(new T.Box3().setFromObject(fass,true),identitaet);
  box.dispose();
  return schattenhuelle('Schatten 1684',wand);
}

const kisten=new Map([['wooden_crate_01','#765336'],['plastic_crate_02','#59554d'],['metal_toolbox','#574735']]);
const immer=new Set(['Barrel_02','Shelf_01','rollershutter_door']);
const klein=new Set(['Rost am Halter','Rost am Schraubloch','Blechschraube','Schraubenrost','Schienenbolzen',
  'Nagelrost','Nagel','Dosendeckel','Griffhals','Endniet','Halterhaken','Haftwurzel','Spannöse']);
const fein=new Set(['Draht','Spanndraht','Falllaub','Kies','Beetnagel','Fensterband','Fugenmoos',
  'Vorratsdose','Schlossschraube','Zellkontakt','Firstklammer','Modulklemme']);

// Große Fotoflächen, Glas und Arbeitslicht werden nur einmal montiert.
function wechselt(m:T.MeshStandardMaterial) {
  return m.name==='pfanne' || (!m.map && !m.transparent && m.roughness>.2);
}

function fernteile(bau:Bau,scans:T.Group[],vorrat:Vorrat,weit:boolean) {
  const fern=werkzeug(vorrat,bau.b.boden), pfanne=fernpfanne(weit);
  const moos=new T.OctahedronGeometry(1),gras=fernhorst();
  // Der untere Scheitel sitzt in der Fuge bis auf Höhe der Schalung.
  // So haftet das Moos auch am vereinfachten Profil.
  const polster=moos.attributes.position;
  for(let i=0;i<polster.count;i++) if(polster.getY(i)<0) polster.setY(i,-1.7);
  moos.computeVertexNormals();
  // Auch in der Ferne erhalten alle 1.582 Pfannen ihre bisherige Atlaslage.
  let glasur:T.MeshStandardMaterial|undefined;
  const stoff=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>();
  for(const t of bau.teile) {
    if(!wechselt(t.mat) || klein.has(t.name) || (weit && fein.has(t.name))) continue;
    if(t.kachel) {
      if(!glasur) {
        glasur=t.mat.clone();
        glasur.vertexColors=true;
        glasur.onBeforeCompile=t.mat.onBeforeCompile;
        glasur.customProgramCacheKey=t.mat.customProgramCacheKey;
      }
      fern.teile.push({...t,geo:pfanne,mat:glasur});
      continue;
    }
    // Kleine blanke Teile haben auf Entfernung keine eigene Glanzstufe.
    if(!stoff.has(t.mat)) {
      const m=t.mat.clone();
      if(t.name==='Rankenblatt') {
        m.onBeforeCompile=t.mat.onBeforeCompile;
        m.customProgramCacheKey=t.mat.customProgramCacheKey;
      }
      m.roughness=.83;
      m.metalness=0;
      stoff.set(t.mat,m);
    }
    const geo=t.name==='Fugenmoos'?moos:
      t.name==='Sockelgras'||t.name==='Lagergras'?gras:t.geo;
    fern.teile.push({...t,geo,mat:stoff.get(t.mat)!});
  }
  // Unter dem Sturz bleiben Bank, Licht, Regal und Kisten an ihren
  // Auflagern. Im Mittelbereich noch Werkzeug und obere Kistenränder.
  for(const o of scans) {
    if(immer.has(o.name)) continue;
    const kiste=kisten.get(o.name);
    const grenze=new T.Box3().setFromObject(o,true), p=grenze.getCenter(new T.Vector3());
    const d=grenze.getSize(new T.Vector3());
    if(kiste) {
      fern.b.brett(o.name,p.toArray(),d.toArray(),kiste);
      if(!weit) fern.b.brett('Kistenfalz',[p.x,grenze.max.y-.017,p.z],[d.x+.012,.034,d.z+.012],'#826e55');
    } else if(o.name.startsWith('modular_metal_gutter')) {
      if(o.name.endsWith('bracing')) fern.b.brett('Schelle',p.toArray(),d.toArray(),'#594736');
      else fern.b.stab('Fallrohr',[p.x,grenze.max.y,.133],[p.x,grenze.min.y,o.name.endsWith('outlet')?.26:.133],.05,'#51493d',8);
    } else if(o.name==='industrial_wall_lamp') {
      fern.b.brett(o.name,p.toArray(),d.toArray(),'#887960');
    } else if(!weit) {
      fern.b.brett(o.name,p.toArray(),[d.x,d.y,.029],'#736249');
    }
  }
  return montiere(fern);
}

export function abstufen(bau:Bau,wand:number[],vorrat:Vorrat) {
  const haus=bau.b.gruppe;
  // Die Modellgruppen sind hier noch im lokalen System, ohne Hausdrehung.
  const scans=haus.children.filter((o):o is T.Group=>o instanceof T.Group);
  const schatten=schattenkoerper(wand,bau.teile,scans);
  const nah=haus.children.filter(o=>o instanceof T.Mesh ? wechselt(o.material) :
    o instanceof T.Group && !immer.has(o.name));
  const mittel=fernteile(bau,scans,vorrat,false), weit=fernteile(bau,scans,vorrat,true);
  // Getrennt zurückgeben, damit die Kontaktprobe den vollständigen
  // Nahpuffer ohne doppelte Flächen und ohne Schattenhülle prüfen kann.
  return {schatten,mittel,weit,buendle:()=>buendleScans(scans.filter(o=>!immer.has(o.name))),waehle(stufe:number) {
    for(const o of nah) o.visible=stufe===0;
    mittel.visible=stufe===1;
    weit.visible=stufe===2;
  }};
}
