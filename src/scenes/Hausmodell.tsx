/** D1721. Nur über den Adressschalter vor dem Aufbau der Welt geladen.
 * Ein Haus wird erst nach allen drei Stufen und Werkstoffen freigegeben. */
import * as THREE from 'three';
import { useLayoutEffect, useMemo } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { musterhausRunde } from '../spiel/region.js';
import { hausboden } from '../world/hausboden.js';
import { hausanschluss } from '../world/hausanschluss.js';
import { spiegelbaeume } from '../world/hausglas.js';
import { freierHaussaum, hausfarne, haussaum } from '../world/haussaum.js';
import { Hausblatt, Reihenblatt } from '../data/schema.js';
import type { Kameradach } from '../spieler/kameradach.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { hausabstand } from '../world/haussaumplan.js';
import { hauslage, pruefeHausdaten, stufenanteil, type Hauslage } from '../world/hauslage.js';
import { ladeHausstoffe } from '../world/hausstoffe.js';
import type { Weltdaten } from '../world/osm.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { orientierteHuelle } from '../world/terrain.js';
import { trittflaeche } from '../world/trittflaeche.js';
import type { Regenschutz } from '../world/regenschutz.js';
import { mitRegionslicht } from '../world/regionslicht.js';
import type { PropInstanz } from '../world/props.js';
import { krautMaterial } from './Hofkraut.js';
import { istAus } from './abschalter.js';
import { useSpielbild } from './spielbild.js';
import { useWasserUmgebung } from './WasserUmgebung.js';

type Ortslage = (id: string) => [number,number] | undefined;

/** Derselbe Schwellwert auf beiden Netzen verhindert Löcher im Übergang.
 * Auch die Schattenkarte blendet mit. Keine Änderung der Modellmaße. */
function blende(m: THREE.Material, bereich: THREE.Vector2) {
  const vorher = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-hausstufe';
  m.onBeforeCompile = function(sh, gl) {
    vorher.call(this, sh, gl);
    sh.uniforms.uHausstufe = { value: bereich };
    sh.fragmentShader = 'uniform vec2 uHausstufe;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      float losHaus = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
      if (losHaus < uHausstufe.x || losHaus >= uHausstufe.y) discard;
    `);
  };
}

function stufe(gruppe: THREE.Group, stoffe: THREE.MeshStandardMaterial[]) {
  const bereich = new THREE.Vector2(0,1);
  const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  blende(tiefe, bereich);
  for (const m of stoffe) {
    blende(mitRegionslicht(m), bereich);
    mitRegenfilm(m,'haus');
  }
  gruppe.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
    o.customDepthMaterial = tiefe;
  });
  return { gruppe, stoffe, bereich, tiefe };
}

function hausprobe(suche: string) {
  const parameter = new URLSearchParams(suche);
  const an = (name:string) => parameter.get('haus'+name)!=='0';
  const karte = parameter.get('hauskarte');
  return { karte, stoff:an('stoff'), pflanzen:an('pflanzen'), relief:an('relief'), schatten:an('schatten'),
    glas:an('glas'), ao:an('ao'), detail:an('detail') };
}

async function laden(quelle: Hausblatt, b: Hausblatt, probe: ReturnType<typeof hausprobe>) {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gruppen: THREE.Group[] = [];
  for (const art of ['nah','mittel','fern']) {
    const url = '/hausbau/' + b.spiel.name + '-r8-' + art + '.glb';
    const antwort = await fetch(url);
    if (!antwort.ok) throw Error(url + ' fehlt');
    const daten = await antwort.arrayBuffer();
    // Vite liefert bei fehlender Datei mitunter die Startseite (HTTP 200).
    if (daten.byteLength < 12 || new DataView(daten).getUint32(0,true) !== 0x46546c67) throw Error(url + ' ist kein GLB');
    const { scene } = await lader.parseAsync(daten, '/hausbau/');
    if (!scene.children.length) throw Error(url + ' ist leer');
    gruppen.push(scene);
  }
  const { teile, tritt } = pruefeHausdaten(quelle, gruppen.map(g=>g.userData));
  const reihe = b.spiel.name==='reihe-1018';
  const stoff = await ladeHausstoffe('/material/',{...probe,reihe});
  const stufen = gruppen.map(g=>stufe(g,stoff(g)));
  for (const s of stufen) {
    if (!probe.schatten || !probe.glas) s.gruppe.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return;
      if (!probe.schatten) o.castShadow = false;
      if (!probe.glas && o.material.transparent) o.visible = false;
    });
  }
  // D1721. Derselbe CC0-Satz wie im Stubenbild. Die Regalwand bleibt
  // hinter dem Flur, die Zimmerzugänge und die Achse des Eingangs frei.
  const funde: THREE.Group[] = [];
  if (reihe) {
    const {holz,raum} = quelle as Hausblatt & {holz:{schalung:number};raum:{tiefeM:number}};
    const querwand = b.breite/2-b.mauer-raum.tiefeM;
    const regalX = b.tuer.x + (b.laenge-b.mauer-b.tuer.x)/2;
    const anker = [
      ['regal',regalX,-b.breite/2+b.mauer,0],
      ['werkzeugkasten',b.tuer.x-(b.tuer.breite/2),querwand-b.mauer,Math.PI],
      ['eimer',regalX,-b.breite/2+b.mauer,0],
    ] as const;
    for (const [name,x,z,drehung] of anker) {
      const {scene} = await lader.loadAsync('/stuben/'+name+'.glb');
      scene.rotation.y=drehung;
      const rahmen=new THREE.Box3().setFromObject(scene,true);
      // Das Werkzeug liegt auf den Dielen. Der Eimer steht vor dem Regal.
      const tiefe = name==='eimer' ? teile.find(t=>t.art==='regal')!.z1-z : 0;
      scene.position.set(x,holz.schalung-rahmen.min.y,z-rahmen.min.z+tiefe);
      rahmen.translate(scene.position);
      teile.push({art:name,x0:rahmen.min.x,x1:rahmen.max.x,z0:rahmen.min.z,z1:rahmen.max.z,hoehe:rahmen.max.y});
      scene.traverse(o=>{ if(o instanceof THREE.Mesh) o.receiveShadow=o.castShadow=true; });
      scene.name='fund-'+name;
      funde.push(scene);
    }
  }
  return { b, teile, tritt, stufen, probe, funde };
}
type Modell = Awaited<ReturnType<typeof laden>>;

export async function ladeMusterhaeuser(region: string, ortslage: Ortslage,
  blaetter = import.meta.glob('../../content/hausblaetter/*.json', { eager: true, import: 'default' }),
  suche = typeof location === 'undefined' ? '' : location.search) {
  if (!musterhausRunde(suche) || istAus('haeuser')) return;
  const modelle: Modell[] = [];
  const probe = hausprobe(suche);
  if (new URLSearchParams(suche).get('reihenende')==='1' && region==='oental') {
    try {
      const quelle = await (await fetch('/hausbau/reihe-1018.json')).json();
      if (quelle.spiel.name!=='reihe-1018' || quelle.spiel.gebaeude!==1018 || quelle.nachbar!==1017 ||
          !quelle.offeneTuer || quelle.spiel.hang.gefaelle!==0 || quelle.laube.tiefe!==0)
        throw Error('Falscher Zuschnitt für das Reihenende');
      // Ein Haus ohne Laube oder Gefälle. Die Pflichtmaße der Laube und des
      // Vorplatzes am Försterhaus bleiben für alle anderen Blätter bestehen.
      const b = Reihenblatt.parse(quelle);
      modelle.push(await laden(quelle,b,probe));
    } catch (e) {
      console.warn('Reihenende nicht vollständig, Bestand bleibt stehen',e);
    }
  } else for (const quelle of Object.values(blaetter)) {
    // Für den vollständigen GLB-Abgleich auch die Blender-Felder behalten.
    const blatt = structuredClone(quelle) as Hausblatt;
    if (blatt?.spiel && typeof blatt.spiel==='object') blatt.spiel.runde=2;
    const daten = Hausblatt.safeParse(blatt);
    if (!daten.success || daten.data.spiel.region !== region) continue;
    try {
      modelle.push(await laden(blatt,daten.data,probe));
    } catch (e) {
      console.warn('Musterhaus nicht vollständig, Bestand bleibt stehen', e);
    }
  }
  if (!modelle.length) return;
  return {
    aufstellen: (welt: Weltdaten, feld: HoehenFeld) => aufstellen(modelle, welt, feld, ortslage),
    entsorge() {
      for (const modell of modelle) {
        const masken = new Set<THREE.Texture>();
        for (const s of modell.stufen) {
          s.gruppe.traverse(o=>{ if (o instanceof THREE.Mesh) o.geometry.dispose(); });
          s.tiefe.dispose();
          for (const m of s.stoffe) { masken.add(m.userData.hausmaske); masken.add(m.userData.abdruck); m.dispose(); }
        }
        for (const gruppe of modell.funde) gruppe.traverse(o=>{
          if (!(o instanceof THREE.Mesh)) return;
          o.geometry.dispose();
          for(const m of Array.isArray(o.material)?o.material:[o.material]) {
            for(const t of Object.values(m)) if(t instanceof THREE.Texture) t.dispose();
            m.dispose();
          }
        });
        for (const m of masken) m?.dispose();
      }
    },
  };
}
export type Hauspaket = Awaited<ReturnType<typeof ladeMusterhaeuser>>;

interface Haus { lage: Hauslage; modell: Modell }
/** Das gerundete Planum weicht am Kiesrand schon um Millimeter ab.
 * Die dünnen Späne an jeder Ecke auf dasselbe Dreieck setzen wie den Kies.
 * A enthält die ursprüngliche Höhe, auch beim erneuten Aufstellen. */
function setzeSchutt({lage:l,modell}: Haus, feld:HoehenFeld) {
  const gruppe=modell.stufen[0].gruppe;
  gruppe.updateMatrixWorld(true);
  const zurueck=gruppe.matrixWorld.clone().invert();
  gruppe.traverse(o=>{
    if (!(o instanceof THREE.Mesh) || o.geometry.userData.gruppe!=='kalk') return;
    const g:THREE.BufferGeometry=o.geometry;
    const ort=g.getAttribute('position'), farbe=g.getAttribute('color'), regen=g.getAttribute('zustand');
    const lage=zurueck.clone().multiply(o.matrixWorld), lokal=lage.clone().invert();
    const p=new THREE.Vector3();
    for(let i=0;i<ort.count;i++) {
      if (Math.round(farbe.getX(i)*255)!==31) continue;
      p.fromBufferAttribute(ort,i).applyMatrix4(lage);
      const [x,z]=l.welt(p.x,p.z);
      p.y=hoeheAufFlaeche(feld,x,z)-l.y+Math.round(farbe.getW(i)*255)*.0001;
      p.applyMatrix4(lokal);
      ort.setXYZ(i,p.x,p.y,p.z);
      regen.setY(i,p.fromBufferAttribute(ort,i).applyMatrix4(lage).y);
    }
    ort.needsUpdate=regen.needsUpdate=true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
}

function aufstellen(modelle: Modell[], welt: Weltdaten, feld: HoehenFeld, ortslage: Ortslage) {
  const haeuser: Haus[] = [];
  for (const modell of modelle) {
    const { b, teile } = modell, g = welt.gebaeude[b.spiel.gebaeude], ort = ortslage(b.spiel.ort);
    const reihe = b.spiel.name==='reihe-1018';
    if (!g || (!ort && !reihe)) continue;
    const [sued,west,nord,ost] = welt.bbox;
    const ring = g.punkte.map(([lat,lon]): [number,number]=>[
      ((lon-west)/(ost-west)-.5)*feld.breiteMeter, ((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter,
    ]);
    const h = orientierteHuelle(ring);
    const mitte = h.welt((h.minU+h.maxU)/2,(h.minV+h.maxV)/2);
    // Modellnull ist die Aufstandsfläche. Die Schwelle sitzt bereits im GLB darüber.
    const y = feld.hausplanum?.platz(g.punkte)?.y ?? hoeheAufFlaeche(feld,...mitte);
    // Brandwand 0–3 statt der längeren Achse des umschließenden Rechtecks.
    const [x,z] = ring[3], dx=x-ring[0][0], dz=z-ring[0][1];
    if (reihe && (ring.length!==5 || Math.abs(Math.hypot(dx,dz)-b.breite)>.02 ||
        Math.abs(Math.hypot(ring[2][0]-x,ring[2][1]-z)-b.laenge)>.02)) continue;
    const lage = reihe ? hauslage(b,mitte,Math.atan2(-dx,dz),ring[3],y,teile,true)
      : hauslage(b,mitte,h.achse,ort!,y,teile);
    haeuser.push({ lage, modell });
  }
  if (!haeuser.length) return;
  const koerper = new Map(haeuser.map(({lage:l})=>[l.b.spiel.gebaeude,l.koerper]));
  const tueren = new Map(haeuser.map(({lage:l})=>[l.b.spiel.ort,l.tuer]));
  const lagen = haeuser.map(h=>h.lage);
  const boden = hausanschluss(welt,feld,lagen);
  for (const haus of haeuser) setzeSchutt(haus,boden);
  return { haeuser, koerper, tueren, Schicht, pflanzen,
    feld: { ...boden, haussaum:freierHaussaum(lagen), hausboden:hausboden(lagen) } };
}
export type Hausbestand = ReturnType<typeof aufstellen>;

/** D229-Farne gehen in die vorhandenen Wind- und Instanzpuffer der Welt. */
function pflanzen(haeuser: Haus[], props: PropInstanz[], feld: HoehenFeld) {
  for (const {lage:l,modell} of haeuser) {
    const {b} = l;
    // Im Antritt und unter der Laube keine übrigen Zufallsobjekte.
    props = props.filter(({position:[x,,z]})=>{
      if (Math.abs(l.mx-x)+Math.abs(l.mz-z)>b.laenge+b.breite) return true;
      const [u,v] = l.lokal(x,z);
      return u < -b.laube.tiefe || u > b.laenge+b.ueberstand || v < -b.breite/2-b.ueberstand
        || v > b.breite/2+b.laube.tiefe+b.tuer.breite;
    });
    if (modell.probe.pflanzen && b.laube.tiefe>0) props.push(...hausfarne(l,feld));
    if (modell.probe.stoff && modell.probe.glas) {
      const baeume = spiegelbaeume(l,props);
      for (const s of modell.stufen) for (const m of s.stoffe) {
        if (m.transparent) m.userData.spiegelbaeume = baeume;
      }
    }
  }
  return props;
}

/** Die mittlere Stufe enthält die durchgehenden Deckreihen und die
 * Laubenuntersicht. Weltmeter für D1508 und das Regenraster D1666. */
export function hausauflage({lage:l,modell}: Haus) {
  const matrix = new THREE.Matrix4().makeRotationY(l.drehung), [x,z] = l.welt(0,0);
  matrix.setPosition(x,l.y,z);
  const tritt = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(modell.tritt,3)).applyMatrix4(matrix);
  const punkte: number[] = [], rollen: number[] = [], zustand: number[] = [], v = new THREE.Vector3();
  const mitte = modell.stufen[1].gruppe;
  mitte.updateMatrixWorld(true);
  mitte.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.getAttribute('position');
    // Die Stufengruppe selbst wird erst durch den äußeren Hausknoten platziert.
    const m = mitte.matrixWorld.clone().invert().multiply(o.matrixWorld);
    for (let i=0;i<(g.index?.count ?? p.count);i+=3) {
      const art = g.getAttribute('rolle').getX(g.index?.getX(i) ?? i);
      const anfang = punkte.length;
      for (let j=i;j<i+3;j++) {
        v.fromBufferAttribute(p,g.index?.getX(j) ?? j).applyMatrix4(m);
        // Die Unterkanten der Scheiben speisen auch unten die Fensterbankspuren.
        if (art !== 5 && v.y < l.b.geschoss-l.b.laube.balken-l.b.tuer.schwelle) { punkte.length = anfang; break; }
        v.applyMatrix4(matrix);
        punkte.push(v.x,v.y,v.z);
      }
      for (let j=anfang+1;j<punkte.length;j+=3) {
        rollen.push(art);
        zustand.push(0,punkte[j]-l.y);
      }
    }
  });
  const dach = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(punkte,3));
  dach.setAttribute('rolle',new THREE.Float32BufferAttribute(rollen,1));
  dach.setAttribute('zustand',new THREE.Float32BufferAttribute(zustand,2));
  return { tritt, dach, matrix };
}

/** Dieselbe gefilterte Himmelsaufnahme wie auf den Gewässern, ohne eigene Kamera. */
function Glashimmel({stoff}: {stoff: THREE.MeshStandardMaterial}) {
  useWasserUmgebung(stoff);
  return null;
}

interface Ansicht { haus: Haus; feld: HoehenFeld; fenster: number; regenschutz?: Regenschutz; kameradach?: Kameradach }
function Schicht({haus,feld,fenster,regenschutz,kameradach}: Ansicht) {
  const {lage:l,modell:{stufen,probe,funde}} = haus;
  const bau = useMemo(()=>{
    const { tritt,dach,matrix } = hausauflage(haus);
    const zeit = { value:0 };
    const gruen = l.b.laube.tiefe===0 ? { gruppe:new THREE.Group(), entsorge() {} } : haussaum(l,feld,zeit,stufen[0].bereich,blende,krautMaterial,probe.pflanzen && !istAus('gras'),probe.pflanzen);
    return { tritt,dach,matrix,zeit,gruen };
  },[haus,feld,l,stufen,probe]);
  useLayoutEffect(()=>{
    const nr = l.b.spiel.gebaeude, id = 'hausbau/'+nr;
    const abmelden = trittflaeche(feld).anmelden([bau.tritt],true);
    kameradach?.erfasse(bau.dach,-1,nr);
    regenschutz?.erfasse(bau.dach,id);
    return ()=>{
      abmelden();
      kameradach?.erfasse(null,-1,nr);
      regenschutz?.erfasse(null,id);
      bau.tritt.dispose(); bau.dach.dispose(); bau.gruen.entsorge();
    };
  },[bau,feld,l,kameradach,regenschutz]);
  useSpielbild(({camera},dt)=>{
    bau.zeit.value += dt;
    const p = camera.position, d = Math.hypot(p.x-l.mx,p.z-l.mz,p.y-l.y-l.b.geschoss);
    // Nah zählt der Abstand zur Fassade, fern weiter die Hausmitte.
    const [u,v] = l.lokal(p.x,p.z);
    const grenzen = l.b.spiel.stufenM;
    const wand = Math.hypot(hausabstand(l.b,u,v),Math.max(0,l.y-p.y,p.y-l.y-l.b.traufe));
    const anteil = stufenanteil(d>=grenzen[2] ? d : wand,grenzen);
    const st = probe.detail ? anteil : Math.max(1,anteil);
    for (let i=0; i<3; i++) {
      const s = stufen[i];
      s.gruppe.visible = Math.abs(st-i)<1;
      if (!s.gruppe.visible) continue;
      s.bereich.set(Math.max(0,st-i),Math.min(1,1+st-i));
      for (const m of s.stoffe) {
        m.userData.glut.value = fenster;
      }
    }
    if (!probe.detail) stufen[0].bereich.set(Math.min(1,anteil),1);
    bau.gruen.gruppe.visible = anteil<1;
    for (const fund of funde) fund.visible = anteil<1;
  });
  return <>
    {probe.stoff && probe.glas && stufen.map(s=>s.stoffe.map(m=>
      m.transparent && <Glashimmel key={m.uuid} stoff={m} />))}
    <group name={l.b.spiel.name} matrix={bau.matrix} matrixAutoUpdate={false} dispose={null}>
      {funde.map(g=><primitive key={g.uuid} object={g} />)}
      {stufen.map(s=><primitive key={s.gruppe.uuid} object={s.gruppe} />)}
    </group>
    <primitive object={bau.gruen.gruppe} />
  </>;
}
