/** D1721. Nur über den Adressschalter vor dem Aufbau der Welt geladen.
 * Ein Haus wird erst mit vollständigem Register und Werkstoffen freigegeben. */
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ortsakten } from '#ortsakten';
import { ORTSPARAMETER, type Ortsprobe } from '../spiel/zielort.js';
import { Bauwerk, bauwerkPfad } from '../world/bauwerke.js';
import { bindeOrtlicht, meldeOrtsraum, ortsraum } from '../world/ortlicht.js';
import { foerstervorlageAn, musterhausRunde } from '../spiel/region.js';
import { hausboden } from '../world/hausboden.js';
import { hausanschluss } from '../world/hausanschluss.js';
import { alsScheibe, fensterraum, GLASPROBE, mitStubenlicht, spiegelbaeume, stelleStubenlicht } from '../world/hausglas.js';
import { freierHaussaum, hausfarne, haussaum } from '../world/haussaum.js';
import { Hausblatt, Hausrand, Hausvorlage, Reihenblatt, Reihenlicht, type Hauswiese } from '../data/schema.js';
import type { Kameradach } from '../spieler/kameradach.js';
import { mitRegenfilm, SPIEGELMATERIAL } from '../world/regenmaterial.js';
import { hausabstand } from '../world/haussaumplan.js';
import { hauslage, pruefeEinbau, pruefeHausdaten, stufenanteil, type Hauslage } from '../world/hauslage.js';
import { faerbeFernstufe, ladeHausstoffe } from '../world/hausstoffe.js';
import type { Weltdaten } from '../world/osm.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { orientierteHuelle } from '../world/terrain.js';
import { trittflaeche } from '../world/trittflaeche.js';
import type { Regenschutz } from '../world/regenschutz.js';
import { dekodiereOrtlicht, type Lichtfeld, mitRegionslicht } from '../world/regionslicht.js';
import type { PropInstanz } from '../world/props.js';
import { blattlicht, gegenlicht } from './Dorflaub.js';
import { kartenMaterial } from '../world/efeukarten.js';
import { ladeBild } from '../world/bildspeicher.js';
import { krautMaterial } from './Hofkraut.js';
import { istAus } from './abschalter.js';
import { useSpielbild } from './spielbild.js';
import { bauePfuetzenprobe, useWasserUmgebung } from './WasserUmgebung.js';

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
    glas:an('glas'), ao:an('ao'), detail:an('detail'), brechung:parameter.get('glasbrechung')==='1' };
}

/** D358 als eine ausgeschnittene Lage am Holz, davor die gefalteten
 * Einzelblätter. Beide folgen der Sonne mit derselben Transmission wie D1701. */
function efeulicht(m:THREE.MeshStandardMaterial, licht:Reihenlicht, stoff:boolean, karte:boolean) {
  m.customProgramCacheKey=()=>['wandefeu2',karte,stoff].join('-');
  m.onBeforeCompile=sh=>{
    sh.uniforms.uAlt={value:licht.alt};
    sh.uniforms.uJung={value:licht.jung};
    sh.fragmentShader='uniform vec3 uAlt, uJung;\n'+gegenlicht(sh.fragmentShader,'.30')
      .replace('#include <color_fragment>',!stoff ? 'diffuseColor.rgb=vec3(.246);' : karte ? '' : `
        // D320, mittleres lineares Y 0,0597. Die Adern bleiben Teil
        // der Albedo, die Instanzfarbe benennt allein den Austrieb.
        float ader=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/.0597;
        diffuseColor.rgb=mix(uAlt,uJung,vColor.r)*ader;`)
      .replace('#include <aomap_fragment>',`#include <aomap_fragment>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.132,.118,.10)
            * smoothstep(.45,1.65,directionalLights[0].color.r);
        #endif
        // Durchlass für diffuses Licht der zweiten Blattseite wie D1088.
        reflectedLight.indirectDiffuse *= vec3(1.80,1.95,1.40);`);
  };
  return mitRegionslicht(blattlicht(m));
}

function wandlaub(gruppe:THREE.Group, licht:Reihenlicht, probe:ReturnType<typeof hausprobe>) {
  const netz = gruppe.getObjectByName('Wandefeu'), karten = gruppe.getObjectByName('Efeukarten');
  if (!(netz instanceof THREE.InstancedMesh) || !netz.instanceColor || netz.parent!==gruppe ||
      !(karten instanceof THREE.Mesh) || karten.parent!==gruppe)
    throw Error('Gerüst oder Blattkarten des Wandefeus fehlen');
  // Beide Knoten behalten die Transformation der Meshopt-Quantisierung.
  for (const n of [netz,karten]) {
    n.removeFromParent();
    n.material.dispose();
    n.geometry.computeVertexNormals();
    n.receiveShadow=true;
    n.castShadow=probe.schatten;
  }
  const blatt=ladeBild('/material/hof-efeu-farbe.webp');
  blatt.colorSpace=THREE.SRGBColorSpace;
  blatt.flipY=false;
  const stoff=new THREE.MeshStandardMaterial({map:blatt,roughness:.59,side:THREE.DoubleSide,flatShading:true});
  netz.material=efeulicht(stoff,licht,probe.stoff,false);
  const tiefe=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  netz.customDepthMaterial=tiefe;
  const bereich=new THREE.Vector2(0,1);
  blende(stoff,bereich);
  blende(tiefe,bereich);
  const feld=kartenMaterial('efeu',1);
  // glTF-V läuft von oben. D358 und seine Tangentennormale von unten.
  for (const t of [feld.map!,feld.normalMap!]) {
    t.repeat.y=-1;
    t.offset.y=1;
  }
  karten.material=efeulicht(feld,licht,probe.stoff,true);
  const umriss=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide,
    map:feld.map,alphaTest:feld.alphaTest});
  karten.customDepthMaterial=umriss;
  return {netz,karten,bereich,entsorge(){
    for(const n of [netz,karten]) n.geometry.dispose();
    netz.dispose();
    for(const t of [blatt,feld.map,feld.normalMap,stoff,feld,tiefe,umriss]) t?.dispose();
  }};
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
  const neuesHaus = reihe && gruppen[0].userData.blatt.reihenbau;
  const reihenlicht = neuesHaus ? Reihenlicht.parse(gruppen[0].userData.blatt.reihenlicht) : undefined;
  const efeu = reihenlicht ? wandlaub(gruppen[0],reihenlicht,probe) : undefined;
  const stoff = await ladeHausstoffe('/material/',{...probe,reihe,reihenlicht});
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
  const garten = neuesHaus && probe.pflanzen && !istAus('gras')
    ? await (await import('../world/reihengarten.js')).ladeReihengarten(lader) : undefined;
  return { b, teile, tritt, stufen, probe, funde, efeu, laub:efeu?.netz, garten };
}
type Stufenmodell = Awaited<ReturnType<typeof laden>>;
type Modell = Omit<Stufenmodell,'garten'> & {
  garten?:Stufenmodell['garten'] | Awaited<ReturnType<typeof import('../world/reihengarten.js').ladeVorlagerand>>;
  vorlage?:{licht:Lichtfeld; wiese?:Hauswiese; ferne?:{gruppe:THREE.Group;abM:number}; grenzen?:Hausrand['grenzen'] & Partial<Hausvorlage['grenzen']>};
};

// Das frühere Reihenmodell bleibt nur für den Regressionstest seiner gepackten Stufen lesbar.
export async function pruefeReihenarchiv(ortslage:Ortslage) {
  const quelle=await (await fetch('/hausbau/reihe-1018.json')).json();
  return paket([await laden(quelle,Reihenblatt.parse(quelle),hausprobe(''))],ortslage);
}

/** D159 an Punkten bzw. Instanzen: reicht den Himmelsanteil nur durch, `bindeOrtlicht` verrechnet ihn mit der
 * Rückstrahlung im Raum (D565). Die Sonne bleibt in beiden Fällen dynamisch. */
function mitVerdeckung(m:THREE.MeshStandardMaterial, efeu?:Hausvorlage['efeu']) {
  m.customProgramCacheKey=()=> 'haus-umlicht-'+(efeu?.durchlicht ?? 'punkt');
  m.onBeforeCompile=sh=>{
    // Blätter tragen nur ihr Umlicht. Wie offen sie liegen, folgt für den Glanz aus dessen Helligkeit.
    sh.vertexShader=(efeu?'':'attribute float _himmel;\nattribute vec3 _umlicht;\n')+'varying float vOffen;\nvarying vec3 vUmlicht;\n'+
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n'+(efeu
        ? 'vUmlicht = instanceColor; vOffen = min(1., 4. * dot(instanceColor, vec3(.2126, .7152, .0722)));'
        : 'vUmlicht = _umlicht; vOffen = _himmel;'));
    if(efeu) sh.fragmentShader=gegenlicht(sh.fragmentShader,String(efeu.durchlicht))
      .replace('#include <color_fragment>','');
    sh.fragmentShader='varying float vOffen;\nvarying vec3 vUmlicht;\n'+sh.fragmentShader;
  };
}

async function ladeVorlage(ort:Ortsprobe, probe:ReturnType<typeof hausprobe>, blaetter:Record<string,unknown>):Promise<Modell> {
  const akte=ort.hausbau!;
  const antwort=await fetch('/hausbau/register.json');
  if(!antwort.ok) throw Error('Register der Hausbau-Ortskette fehlt');
  const register=await antwort.json();
  const werk=Bauwerk.parse({...register.bauwerke.find((b:Bauwerk)=>b.name===ort.id),ordner:'hausbau'});
  if(!werk.ortlicht || !werk.dateien.includes('bauten') || !werk.dateien.includes('schatten') ||
     werk.region!==ort.region || werk.h0!==ort.h0 || werk.ursprung.x!==ort.ursprung.x || werk.ursprung.z!==ort.ursprung.z)
    throw Error('Ortsakte und Register passen nicht zusammen');
  const lader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  async function lese(url:string) {
    const antwort=await fetch(url);
    if(!antwort.ok) throw Error(url+' fehlt');
    return antwort.arrayBuffer();
  }
  async function netz(teil:Bauwerk['dateien'][number]) {
    const url=bauwerkPfad(werk,teil);
    const {scene}=await lader.parseAsync(await lese(url),'/hausbau/');
    if(!scene.children.length) throw Error(url+' ist leer');
    return scene;
  }
  const gruppe=await netz('bauten'), schatten=await netz('schatten');
  const licht=dekodiereOrtlicht(await lese('/hausbau/'+werk.name+'-ortlicht.bin?v='+werk.ortlicht));
  const binde=bindeOrtlicht(werk,werk.h0,licht,undefined,'vOffen','vUmlicht');
  const bindeGlas=bindeOrtlicht(werk,werk.h0,licht,undefined,'vOffen');
  // Das Schlussbild nimmt seine eigene Verdeckung hier zurück (D744). Ein Regionswechsel lädt die Seite neu.
  meldeOrtsraum(ortsraum(werk,werk.h0,licht));
  const stoffe=new Set<THREE.MeshStandardMaterial>();
  let b:Hausblatt, anschluss:Record<string,unknown>, garten:Modell['garten'], daten:Hausvorlage|undefined, rand:Hausrand|undefined;
  let dreiecke=0, ferne:{gruppe:THREE.Group;abM:number}|undefined;
  if(akte.vorlage) {
    const nummer=akte.haus;
    if(akte.vorlage!==`content/hausblaetter/zuschnitte/vorlage-${nummer}.json` || !werk.dateien.includes('efeu'))
      throw Error('Zuordnung der Vorlage fehlt');
    daten=Hausvorlage.parse((await import(`../../content/hausblaetter/zuschnitte/vorlage-${nummer}.json`)).default);
    const laub=await netz('efeu');
    const blatt=laub.getObjectByName('Efeublatt');
    if(!(blatt instanceof THREE.InstancedMesh) || !blatt.instanceColor || laub.userData.stand!==akte.stand)
      throw Error('Originalblätter oder Blattverdeckung fehlen');
    b=Reihenblatt.parse(laub.userData.blatt);
    anschluss=laub.userData;
    const karte=ladeBild('/material/'+daten.efeu.karte+'.webp');
    karte.colorSpace=THREE.SRGBColorSpace;
    karte.flipY=false;
    const m=new THREE.MeshStandardMaterial({map:karte,color:new THREE.Color(...daten.efeu.farbe),
      roughness:daten.efeu.rauheit,side:THREE.DoubleSide,flatShading:true});
    mitVerdeckung(m,daten.efeu);
    binde(m,'blatt');
    stoffe.add(m);
    blatt.material.dispose();
    blatt.material=m;
    blatt.castShadow=probe.schatten;
    blatt.receiveShadow=true;
    dreiecke+=blatt.count*(blatt.geometry.index?.count ?? blatt.geometry.attributes.position.count)/3;
    gruppe.add(laub);
    if(probe.pflanzen && !istAus('gras')) garten=await (await import('../world/reihengarten.js')).ladeVorlagerand(lader,nummer,daten.rand);
  } else {
    // Bestehende Hausblätter tragen Tritt und Hindernisse bereits am Nahnetz.
    b=Hausblatt.parse(Object.values(blaetter).find(q=>(q as Hausblatt)?.spiel?.name===akte.name));
    const alt=await lader.parseAsync(await lese('/hausbau/'+akte.name+'-r8-nah.glb'),'/hausbau/');
    anschluss=alt.scene.userData;
    alt.scene.traverse(o=>{if(o instanceof THREE.Mesh) o.geometry.dispose();});
    if(akte.rand) rand=Hausrand.parse((await import(`../../content/hausblaetter/zuschnitte/hausrand-${akte.haus}.json`)).default);
    if(rand?.ferne) {
      const {scene}=await lader.parseAsync(await lese('/hausbau/'+akte.name+'-r8-fern.glb'),'/hausbau/');
      stoffe.add(mitRegionslicht(faerbeFernstufe(scene,rand.ferne)));
      scene.visible=false;
      ferne={gruppe:scene,abM:rand.ferne.abM};
    }
    if(rand && probe.pflanzen && !istAus('gras')) {
      garten=await (await import('../world/reihengarten.js')).ladeVorlagerand(lader,akte.haus,rand.rand,true,rand.wiese);
    }
  }
  if(b.spiel.name!==akte.name || b.spiel.gebaeude!==akte.haus || b.spiel.region!==ort.region)
    throw Error('Falscher Hausanschluss');
  const {teile,tritt}=pruefeEinbau(anschluss);
  gruppe.updateMatrixWorld(true);
  const tuer=gruppe.getObjectByName('Tuerblatt');
  if(daten && !tuer) throw Error('Türblatt fehlt');
  if(tuer) {
    // Die Vorlage zeigt den geschlossenen Flügel, seine Hülle enthält auch den Griff.
    const {min,max}=new THREE.Box3().setFromObject(tuer,true);
    teile.push({art:'Tuerblatt',x0:min.x,x1:max.x,z0:min.z,z1:max.z,hoehe:max.y});
  }
  const glas:THREE.Mesh[]=[], raeume=rand?.raeume;
  gruppe.traverse(o=>{
    if(!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const m=o.material, g:THREE.BufferGeometry=o.geometry;
    if(!(m instanceof THREE.MeshStandardMaterial) || !g.hasAttribute('_himmel') || !g.hasAttribute('_umlicht')) throw Error('Unvollständiger Backlauf an '+o.name);
    o.receiveShadow=true;
    o.castShadow=probe.schatten && !!tuer?.getObjectById(o.id);
    const pos=g.getAttribute('position'), p=new THREE.Vector3();
    dreiecke+=(g.index?.count ?? pos.count)/3;
    const rolle=m.name.endsWith('_Glas')?5:m.name.includes('_Metall_')?3.72:
      /^(Satteldach|Vordach)/.test(m.name)?2:/^(Fenster|Haustuer)/.test(m.name)?1:0;
    const zustand=new Float32Array(2*pos.count);
    for(let i=0;i<pos.count;i++) zustand[2*i+1]=p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).y;
    g.setAttribute('rolle',new THREE.BufferAttribute(new Float32Array(pos.count).fill(rolle),1));
    g.setAttribute('zustand',new THREE.BufferAttribute(zustand,2));
    if(m.name.endsWith('_Glas')) glas.push(o);
    if(stoffe.has(m)) return;
    stoffe.add(m);
    mitVerdeckung(m);
    // Glas streut kaum, sein gebackenes Umlicht ist null. Es behält Himmel und Rückstrahlung aus dem Lichtfeld.
    (m.name.endsWith('_Glas') ? bindeGlas : binde)(m);
    mitRegenfilm(m,'haus');
    // Nach dem Regenfilm, damit die Scheibe dessen Deckung kennt.
    if(m.name.endsWith('_Glas') && m instanceof THREE.MeshPhysicalMaterial && !probe.brechung) alsScheibe(m);
    if(raeume && /^Fenster_(tex|Metall)/.test(m.name)) mitStubenlicht(g,o.matrixWorld,m,raeume);
  });
  // Rücken an Rücken liegende Flächen auf denselben Ecken schreibt der glTF-Export nur einmal, der Werkstoff ist beidseitig.
  if(dreiecke!==akte.bestand.dreiecke-(akte.bestand.doppelt ?? 0)+(akte.bestand.raster ?? 0)) throw Error('Unvollständige Hausgeometrie: '+dreiecke);
  const tiefe=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,colorWrite:false,depthWrite:false});
  // Dach und Vordach sind dünne, offene Lagen. Die Schattenkarte zeichnet sonst nur Rückseiten und ließe sie weg.
  // Die Mauern sind geschlossen; beidseitig gezeichnet lägen Streifen auf ihnen.
  const duenn=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,colorWrite:false,depthWrite:false,side:THREE.DoubleSide});
  tiefe.addEventListener('dispose',()=>duenn.dispose());
  schatten.traverse(o=>{
    if(!(o instanceof THREE.Mesh)) return;
    o.material.dispose();
    o.material=/^(Satteldach|Vordach)/.test(o.name) || /^(Satteldach|Vordach)/.test(o.parent?.name ?? '') ? duenn : tiefe;
    o.castShadow=probe.schatten;
    // D1784: Die Hülle schreibt im Hauptbild weder Farbe noch Tiefe, ihre Dreiecke gehen nur noch in die Schattenkarte.
    const g:THREE.BufferGeometry=o.geometry;
    const ruhe=()=>g.setDrawRange(0,0);
    ruhe();
    o.onBeforeShadow=()=>g.setDrawRange(0,Infinity);
    o.onAfterShadow=ruhe;
  });
  gruppe.add(schatten);
  if(raeume) {
    const raum=fensterraum(glas,raeume);
    tiefe.addEventListener('dispose',()=>raum.material.dispose());
    gruppe.add(raum);
  }
  const stufen=[{gruppe,stoffe:[...stoffe],bereich:new THREE.Vector2(0,1),tiefe}];
  return {b,teile,tritt,stufen,probe,funde:[],efeu:undefined,laub:undefined,garten,vorlage:{licht,grenzen:daten?.grenzen ?? (garten && rand?.grenzen),wiese:garten && rand?.wiese,ferne}};
}

/** Diese Schalter kleiden nur die Umgebung der Ortsprobe, im Spiel gelten sie ohnehin. */
const UMGEBUNG = new Set(['held','bau','lod2']);

export async function ladeMusterhaeuser(region: string, ortslage: Ortslage,
  blaetter = import.meta.glob('../../content/hausblaetter/*.json', { eager: true, import: 'default' }),
  suche = ORTSPARAMETER.toString()) {
  if (!musterhausRunde(suche) || istAus('haeuser')) return;
  const modelle: Modell[] = [];
  const probe = hausprobe(suche);
  const parameter=new URLSearchParams(suche);
  if(foerstervorlageAn(suche)) { parameter.set('musterhaus','2'); parameter.set('foerstervorlage','1'); }
  const orte=ortsakten.filter(a=>a.hausbau && a.region===region &&
    [...new URLSearchParams(a.spiel.schalterNachher.join('&'))].every(([k,v])=>UMGEBUNG.has(k)||parameter.get(k)===v));
  if (orte.length) {
    for (const ort of orte) try {
      modelle.push(await ladeVorlage(ort,probe,blaetter));
    } catch (e) {
      console.warn(ort.id+' nicht vollständig, Bestand bleibt stehen',e);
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
  return paket(modelle,ortslage);
}

function paket(modelle:Modell[],ortslage:Ortslage) {
  return {
    aufstellen: (welt: Weltdaten, feld: HoehenFeld) => aufstellen(modelle, welt, feld, ortslage),
    entsorge() {
      for (const modell of modelle) {
        modell.vorlage?.licht.himmel.dispose();
        modell.vorlage?.licht.reflex.dispose();
        modell.vorlage?.ferne?.gruppe.traverse(o=>{ if(o instanceof THREE.Mesh) o.geometry.dispose(); });
        modell.garten?.entsorge();
        modell.efeu?.entsorge();
        const masken = new Set<THREE.Texture>();
        for (const s of modell.stufen) {
          s.gruppe.traverse(o=>{ if (o instanceof THREE.Mesh) o.geometry.dispose(); if(o instanceof THREE.InstancedMesh) o.dispose(); });
          s.tiefe.dispose();
          for (const m of s.stoffe) {
            if(modell.vorlage) for(const t of Object.values(m)) if(t instanceof THREE.Texture) masken.add(t);
            masken.add(m.userData.hausmaske); masken.add(m.userData.abdruck); masken.add(m.userData.frontsicht); m.dispose(); }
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
    const reihe = b.laube.tiefe===0;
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
    modell.garten?.staemme(lage,welt,feld);
    haeuser.push({ lage, modell });
  }
  if (!haeuser.length) return;
  const koerper = new Map(haeuser.map(({lage:l})=>[l.b.spiel.gebaeude,l.koerper]));
  const tueren = new Map(haeuser.map(({lage:l})=>[l.b.spiel.ort,l.tuer]));
  const lagen = haeuser.map(h=>h.lage);
  const boden = hausanschluss(welt,feld,lagen);
  for (const haus of haeuser) setzeSchutt(haus,boden);
  // Vorlagen mit eigenem Rand halten nur ihre Wiese frei, alle übrigen Häuser ihren Saum und Vorplatz.
  const raender=haeuser.flatMap(({lage,modell:{vorlage}})=>{
    const wiese=vorlage?.grenzen?.wiese ?? vorlage?.wiese?.feldM;
    return wiese ? [{lage,wiese,randM:vorlage?.wiese?.randM ?? 0}] : [];
  });
  const uebrige=haeuser.filter(h=>!h.modell.vorlage?.grenzen?.wiese).map(h=>h.lage);
  const saum=freierHaussaum(uebrige);
  return { haeuser, koerper, tueren, Schicht, pflanzen,
    feld: { ...boden, haussaum:raender.length
      ? (x:number,z:number)=>raender.some(r=>imFeld(r.lage,x,z,r.wiese,r.randM)) || saum(x,z) : saum,
    ...(uebrige.length && { hausboden:hausboden(uebrige,l=>haeuser.find(h=>h.lage===l)?.modell.vorlage?.wiese) }) } };
}
export type Hausbestand = ReturnType<typeof aufstellen>;

function imFeld(l:Hauslage,x:number,z:number,[links,rechts,hinten,vorn]:number[],randM=0) {
  if(Math.abs(x-l.mx)+Math.abs(z-l.mz)>2*(rechts-links+vorn-hinten)) return false;
  const [u,v]=l.lokal(x,z);
  const tief=Math.min(u-links,rechts-u,v-hinten,vorn-v);
  if(tief<0 || tief>=randM) return tief>=0;
  // Weicher Rand: je Standort ein fester Wert aus der Lage, kein Zufallsstrom.
  const n=Math.sin(x*127.1+z*311.7)*43758.5453;
  return n-Math.floor(n)<tief/randM;
}

/** D229-Farne gehen in die vorhandenen Wind- und Instanzpuffer der Welt. */
function pflanzen(haeuser: Haus[], props: PropInstanz[], feld: HoehenFeld) {
  for (const {lage:l,modell} of haeuser) {
    const {b} = l;
    // Im Antritt und unter der Laube keine übrigen Zufallsobjekte.
    const rand=modell.vorlage?.grenzen;
    props = props.filter(({position:[x,,z],art})=>{
      const baum=art==='laubbaum'||art==='nadelbaum';
      if(rand && art!=='findling' && imFeld(l,x,z,baum?rand.wald:rand.gruen)) return false;
      if(baum && rand?.lichtung && imFeld(l,x,z,rand.lichtung)) return false;
      if (Math.abs(l.mx-x)+Math.abs(l.mz-z)>b.laenge+b.breite) return true;
      const [u,v] = l.lokal(x,z);
      return u < -b.laube.tiefe || u > b.laenge+b.ueberstand || v < -b.breite/2-b.ueberstand
        || v > b.breite/2+b.laube.tiefe+b.tuer.breite;
    });
    if (modell.garten) props.push(...modell.garten.farne(l,feld));
    else if (modell.probe.pflanzen && b.laube.tiefe>0) props.push(...hausfarne(l,feld));
    if (modell.probe.stoff && modell.probe.glas) {
      const baeume = spiegelbaeume(l,props);
      for (const s of modell.stufen) for (const m of s.stoffe) {
        if (m.transparent) { m.userData.spiegelbaeume = baeume; m.userData.boden = l.y; }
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
  const mitte = (modell.stufen[1] ?? modell.stufen[0]).gruppe;
  mitte.updateMatrixWorld(true);
  mitte.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.getAttribute('position');
    if(!g.hasAttribute('rolle')) return;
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

/** D1757. Der Würfel steht 3 m vor der freien Hausecke, von dort sind Straßenseite und Giebel frei. Eine Seite pro Bild,
 * danach Pause: Der Wald steht still, nur das Tageslicht wandert. Setzungen: 45 m Reichweite, Erneuerung nach 4 s und dann alle 20 s. */
function Glasspiegel({lage:l}: {lage: Hauslage}) {
  const aufnahme = useMemo(()=>{
    const [x,z] = l.welt(l.b.laenge/2+3,l.b.breite/2+3);
    return { probe:bauePfuetzenprobe(GLASPROBE,SPIEGELMATERIAL), ort:new THREE.Vector3(x,l.y,z), seite:0, zahl:0, naechste:0 };
  },[l]);
  useEffect(()=>()=>aufnahme.probe.dispose(),[aufnahme]);
  useFrame(({gl,scene,camera,clock})=>{
    const a = aufnahme, jetzt = clock.elapsedTime;
    if (a.seite===0 && (jetzt<a.naechste || camera.position.distanceTo(a.ort)>45)) return;
    a.probe.schritt(gl,scene,jetzt,a.ort,()=>l.y+2.2);
    if (++a.seite<6) return;
    a.seite = 0;
    a.naechste = jetzt+(a.zahl++ ? 20 : 4);
  },-0.1);
  return null;
}

interface Ansicht { haus: Haus; feld: HoehenFeld; fenster: number; regenschutz?: Regenschutz; kameradach?: Kameradach }
function Schicht({haus,feld,fenster,regenschutz,kameradach}: Ansicht) {
  const {lage:l,modell:{stufen,probe,funde}} = haus;
  const bau = useMemo(()=>{
    const { tritt,dach,matrix } = hausauflage(haus);
    const zeit = { value:0 };
    // Ein eigener Garten ersetzt den Saum des Hausblatts.
    const gruen = haus.modell.garten || l.b.laube.tiefe===0
      ? haus.modell.garten?.baue(l,feld,zeit,probe.schatten,blende,krautMaterial) ?? { gruppe:new THREE.Group(), entsorge() {} }
      : haussaum(l,feld,zeit,stufen[0].bereich,blende,krautMaterial,probe.pflanzen && !istAus('gras'),probe.pflanzen);
    return { tritt,dach,matrix,zeit,gruen };
  },[haus,feld,l,stufen,probe]);
  useLayoutEffect(()=>{
    const nr = l.b.spiel.gebaeude, id = 'hausbau/'+nr;
    const platten='platten' in bau.gruen && bau.gruen.platten instanceof THREE.BufferGeometry && bau.gruen.platten.index?.count ? [bau.gruen.platten] : [];
    const abmelden = trittflaeche(feld).anmelden([bau.tritt,...platten],true);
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
    if(haus.modell.vorlage) {
      stelleStubenlicht(fenster);
      haus.modell.garten?.sicht(d,grenzen,p);
      const {ferne} = haus.modell.vorlage;
      if(ferne) stufen[0].gruppe.visible = !(ferne.gruppe.visible = d>ferne.abM);
      return;
    }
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
    if (haus.modell.efeu) {
      haus.modell.efeu.bereich.y=Math.min(1,2-st);
      haus.modell.efeu.netz.visible=st<2;
    }
    if (haus.modell.garten) haus.modell.garten.sicht(d,grenzen,p);
    else bau.gruen.gruppe.visible = anteil<1;
    for (const fund of funde) fund.visible = anteil<1;
  });
  return <>
    {probe.stoff && probe.glas && stufen.map(s=>s.stoffe.map(m=>
      m.transparent && <Glashimmel key={m.uuid} stoff={m} />))}
    {haus.modell.vorlage && probe.glas && !probe.brechung && ORTSPARAMETER.get('glasprobe')!=='0' && <Glasspiegel lage={l} />}
    <group name={l.b.spiel.name} matrix={bau.matrix} matrixAutoUpdate={false} dispose={null}>
      {haus.modell.efeu && <primitive object={haus.modell.efeu.karten} />}
      {haus.modell.laub && <primitive object={haus.modell.laub} />}
      {funde.map(g=><primitive key={g.uuid} object={g} />)}
      {stufen.map(s=><primitive key={s.gruppe.uuid} object={s.gruppe} />)}
      {haus.modell.vorlage?.ferne && <primitive object={haus.modell.vorlage.ferne.gruppe} />}
    </group>
    <primitive object={bau.gruen.gruppe} />
  </>;
}
