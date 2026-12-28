/** D1721. Nur über den Adressschalter vor dem Aufbau der Welt geladen.
 * Ein Haus wird erst nach allen drei Stufen und Werkstoffen freigegeben. */
import * as THREE from 'three';
import { useLayoutEffect, useMemo } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { musterhausRunde } from '../spiel/region.js';
import { hausboden } from '../world/hausboden.js';
import { hausanschluss } from '../world/hausanschluss.js';
import { freierHaussaum, hausfarne, haussaum } from '../world/haussaum.js';
import { Hausblatt } from '../data/schema.js';
import type { Kameradach } from '../spieler/kameradach.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { hauslage, pruefeHausdaten, stufenanteil, type Hauslage } from '../world/hauslage.js';
import { ladeHausstoffe } from '../world/hausstoffe.js';
import type { Weltdaten } from '../world/osm.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { orientierteHuelle } from '../world/terrain.js';
import { trittflaeche } from '../world/trittflaeche.js';
import type { Regenschutz } from '../world/regenschutz.js';
import { mitRegionslicht } from '../world/regionslicht.js';
import { mulberry, type PropInstanz } from '../world/props.js';
import { wachseEfeu } from '../world/efeuwuchs.js';
import { kachelGeometrie, kartenMaterial, kartenMatrizen, type EfeuKarte } from '../world/efeukarten.js';
import { horstgeometrie } from '../world/torfstadelbau.js';
import { krautMaterial } from './Hofkraut.js';
import { istAus } from './abschalter.js';
import { useSpielbild } from './spielbild.js';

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
  const neu = musterhausRunde(suche)===2;
  const an = (name:string) => !neu || parameter.get('haus'+name)!=='0';
  const karte = neu ? parameter.get('hauskarte') : null;
  return { karte, stoff:an('stoff'), pflanzen:an('pflanzen'), relief:an('relief'), schatten:an('schatten'),
    glas:an('glas'), ao:an('ao'), detail:an('detail') };
}

async function laden(quelle: Hausblatt, b: Hausblatt, probe: ReturnType<typeof hausprobe>) {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gruppen: THREE.Group[] = [];
  for (const art of ['nah','mittel','fern']) {
    const url = '/hausbau/' + b.spiel.name + (b.spiel.runde === 2 ? '-r3-' : '-') + art + '.glb';
    const antwort = await fetch(url);
    if (!antwort.ok) throw Error(url + ' fehlt');
    const daten = await antwort.arrayBuffer();
    // Vite liefert bei fehlender Datei mitunter die Startseite (HTTP 200).
    if (daten.byteLength < 12 || new DataView(daten).getUint32(0,true) !== 0x46546c67) throw Error(url + ' ist kein GLB');
    const { scene } = await lader.parseAsync(daten, '/hausbau/');
    if (!scene.children.length) throw Error(url + ' ist leer');
    gruppen.push(scene);
  }
  // Der gesicherte erste Satz enthält noch keine Böschungswerte.
  if (!b.spiel.runde && !gruppen[0].userData.blatt?.spiel?.hang) delete quelle.spiel.hang;
  if (!b.spiel.runde && !gruppen[0].userData.blatt?.spiel?.umfeld) delete quelle.spiel.umfeld;
  const { teile, tritt } = pruefeHausdaten(quelle, gruppen.map(g=>g.userData));
  const stoff = await ladeHausstoffe('/material/',b.spiel.runde===2 ? probe : undefined);
  const stufen = gruppen.map(g=>stufe(g,stoff(g)));
  for (const s of stufen) {
    if (!probe.schatten || !probe.glas) s.gruppe.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return;
      if (!probe.schatten) o.castShadow = false;
      if (!probe.glas && o.material.transparent) o.visible = false;
    });
  }
  return { b, teile, tritt, stufen, probe };
}
type Modell = Awaited<ReturnType<typeof laden>>;

export async function ladeMusterhaeuser(region: string, ortslage: Ortslage,
  blaetter = import.meta.glob('../../content/hausblaetter/*.json', { eager: true, import: 'default' }),
  suche = typeof location === 'undefined' ? '' : location.search) {
  if (istAus('haeuser')) return;
  const modelle: Modell[] = [];
  const probe = hausprobe(suche);
  for (const quelle of Object.values(blaetter)) {
    // Für den vollständigen GLB-Abgleich auch die Blender-Felder behalten.
    const blatt = structuredClone(quelle) as Hausblatt;
    if (musterhausRunde(suche)===2 && blatt?.spiel && typeof blatt.spiel==='object') blatt.spiel.runde=2;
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
          for (const m of s.stoffe) { masken.add(m.userData.hausmaske); m.dispose(); }
        }
        for (const m of masken) m?.dispose();
      }
    },
  };
}
export type Hauspaket = Awaited<ReturnType<typeof ladeMusterhaeuser>>;

interface Haus { lage: Hauslage; modell: Modell }
function aufstellen(modelle: Modell[], welt: Weltdaten, feld: HoehenFeld, ortslage: Ortslage) {
  const haeuser: Haus[] = [];
  for (const modell of modelle) {
    const { b, teile } = modell, g = welt.gebaeude[b.spiel.gebaeude], ort = ortslage(b.spiel.ort);
    if (!g || !ort) continue;
    const [sued,west,nord,ost] = welt.bbox;
    const ring = g.punkte.map(([lat,lon]): [number,number]=>[
      ((lon-west)/(ost-west)-.5)*feld.breiteMeter, ((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter,
    ]);
    const h = orientierteHuelle(ring);
    const mitte = h.welt((h.minU+h.maxU)/2,(h.minV+h.maxV)/2);
    // Modellnull ist die Aufstandsfläche. Die Schwelle sitzt bereits im GLB darüber.
    const y = feld.hausplanum?.platz(g.punkte)?.y ?? hoeheAufFlaeche(feld,...mitte);
    const lage = hauslage(b,mitte,h.achse,ort,y,teile);
    haeuser.push({ lage, modell });
  }
  if (!haeuser.length) return;
  const koerper = new Map(haeuser.map(({lage:l})=>[l.b.spiel.gebaeude,l.koerper]));
  const tueren = new Map(haeuser.map(({lage:l})=>[l.b.spiel.ort,l.tuer]));
  const lagen = haeuser.map(h=>h.lage);
  const boden = hausanschluss(welt,feld,lagen);
  return { haeuser, koerper, tueren, Schicht, pflanzen,
    feld: lagen[0].b.spiel.runde===2 ? { ...boden, haussaum:freierHaussaum(lagen), hausboden:hausboden(lagen) } : boden };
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
    if (b.spiel.runde === 2) {
      if (modell.probe.pflanzen) props.push(...hausfarne(l,feld));
      continue;
    }
    const wurf = mulberry(b.saat);
    for (const [x,z] of saum(l,b.spiel.saum.farn,wurf,Math.hypot(.442,.491)*.89))
      props.push({ art:'farn', variante:1, position:[x,hoeheAufFlaeche(feld,x,z),z], drehung:wurf()*Math.PI*2, skalierung:.65+wurf()*.24 });
  }
  return props;
}

// Wie in haus.py. Die halbe Diagonale von farn_scan_a in m bei maximaler Größe
// lässt die Wedel bei jeder Drehung außerhalb der Mauer.
function saum(l: Hauslage, zahl: number, wurf: ()=>number, radius = .10) {
  const {b,teile} = l, {abstandM,breiteM} = b.spiel.saum, punkte: [number,number][] = [];
  const rand = Math.max(abstandM,radius);
  for (let i=0;i<zahl*32 && punkte.length<zahl;i++) {
    const u = wurf()*b.laenge, v = b.breite/2+abstandM+breiteM*wurf();
    if (v-b.breite/2 < rand || Math.abs(b.tuer.x-u) < b.tuer.breite ||
        teile.some(t => u>t.x0-rand && u<t.x1+rand && v<t.z1+rand)) continue;
    const [x,z] = l.welt(u,v);
    if (!punkte.some(([a,c])=>Math.hypot(a-x,c-z)<radius)) punkte.push([x,z]);
  }
  return punkte;
}

/** Eine abgewickelte Ecke für den Wuchs aus einem Stock. Am Laubenboden
 * endet die Haftfläche. Die Ranken laufen auch auf die Giebelwand. */
function bewuchs(l: Hauslage, feld: HoehenFeld, zeit: { value: number }, bereich: THREE.Vector2) {
  const { b } = l, w = b.breite/2, wurf = mulberry(b.saat+1);
  const gruppe = new THREE.Group(), matrix = new THREE.Matrix4().makeRotationY(l.drehung);
  const [x,z] = l.welt(0,0);
  matrix.setPosition(x,l.y,z);
  const karten: EfeuKarte[] = [];
  const f = b.fenster, ecke = w-f.breite;
  const wuchs = wachseEfeu({
    laenge:ecke+b.raster[0], wurzel:ecke+b.vorplatz.efeu.wurzeln[0], bodenBei:()=>0,
    traufe:b.geschoss-b.laube.balken, staerke:1, zufall:wurf, ueberwaechst:false,
    oeffnungen:[{u0:ecke+b.raster[0]-f.breite,u1:ecke+b.raster[0],y0:f.bruestung,y1:f.bruestung+f.hoehe}],
  });
  const haut = b.vorplatz.efeu.trieb;
  const punkt = (u:number,y:number) => new THREE.Vector3(Math.max(-haut,u-ecke),y,w+Math.min(haut,u-ecke+haut));
  const holz = new THREE.MeshStandardMaterial({ color:0x493b27, roughness:1 });
  const triebe = new THREE.InstancedMesh(new THREE.CylinderGeometry(.8,1,1,5),holz,wuchs.strecken.length);
  const o = new THREE.Object3D(), oben = new THREE.Vector3(0,1,0);
  wuchs.strecken.forEach(({a,b},i)=>{
    const start = punkt(a.u,a.y), ende = punkt(b.u,b.y), achse = ende.clone().sub(start);
    const r = haut*(.18+.82*a.alter);
    o.position.lerpVectors(start,ende,.5);
    o.scale.set(r,achse.length()+r,r);
    o.quaternion.setFromUnitVectors(oben,achse.normalize());
    o.updateMatrix();
    triebe.setMatrixAt(i,o.matrix.premultiply(matrix));
    if (b.y < .28 || (b.ordnung && wurf() < .55)) return;
    karten.push({ ort:ende.toArray(), normal:b.u<ecke?[-1,0]:[0,1], winkel:Math.atan2(-b.du,b.dy),
      vorstand:.12, groesse:.6+.25*b.alter, saat:Math.floor(wurf()*2147483647) });
  });
  gruppe.add(triebe);
  const laub = kartenMaterial('efeu',.55);
  // UV der vier Atlasfelder je Instanz. Ein Aufruf auch bei verzweigtem Wuchs.
  const matrizen = kartenMatrizen(karten), anzahl = matrizen.reduce((n,a)=>n+a.length,0);
  const g = kachelGeometrie(0), versatz = new THREE.InstancedBufferAttribute(new Float32Array(2*anzahl),2);
  const blaetter = new THREE.InstancedMesh(g,laub,anzahl);
  let i = 0;
  matrizen.forEach((liste,k)=>liste.forEach(m=>{
    versatz.setXY(i,(k%2)/2,-Math.floor(k/2)/2);
    blaetter.setMatrixAt(i++,m.premultiply(matrix));
  }));
  g.setAttribute('kachel',versatz);
  // D359. Auch im Schatten muss die ausgestanzte Kontur zur gewählten Atlaszelle passen.
  const schatten = new THREE.MeshDepthMaterial({ map:laub.map, alphaTest:laub.alphaTest, depthPacking:THREE.RGBADepthPacking });
  for (const m of [laub,schatten]) {
    const alt = m.onBeforeCompile;
    m.onBeforeCompile = function(sh,gl) {
      alt.call(this,sh,gl);
      sh.vertexShader = 'attribute vec2 kachel;\n'+sh.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv += kachel;\n#ifdef USE_NORMALMAP\n vNormalMapUv += kachel;\n#endif\n');
    };
  }
  blende(schatten,bereich);
  blaetter.castShadow = true;
  blaetter.customDepthMaterial = schatten;
  gruppe.add(blaetter);
  const stellen = saum(l,b.spiel.saum.gras,wurf);
  const gras = new THREE.InstancedMesh(horstgeometrie('pfeifengras',b.saat),
    krautMaterial(new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.92 }),zeit),stellen.length);
  stellen.forEach(([x,z],i)=>{
    o.position.set(x,hoeheAufFlaeche(feld,x,z)-.01,z);
    o.rotation.set(0,wurf()*Math.PI*2,0);
    o.scale.setScalar(.38+.45*wurf());
    o.updateMatrix();
    gras.setMatrixAt(i,o.matrix);
  });
  if (!istAus('gras')) gruppe.add(gras);
  for (const mesh of [triebe,blaetter,gras]) {
    mesh.receiveShadow = true;
    blende(mesh.material,bereich);
  }
  return { gruppe, entsorge() {
    schatten.dispose();
    for (const mesh of [triebe,blaetter,gras]) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
  } };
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

interface Ansicht { haus: Haus; feld: HoehenFeld; fenster: number; regenschutz?: Regenschutz; kameradach?: Kameradach }
function Schicht({haus,feld,fenster,regenschutz,kameradach}: Ansicht) {
  const {lage:l,modell:{stufen,probe}} = haus;
  const bau = useMemo(()=>{
    const { tritt,dach,matrix } = hausauflage(haus);
    const zeit = { value:0 };
    const gruen = l.b.spiel.runde===2
      ? haussaum(l,feld,zeit,stufen[0].bereich,blende,krautMaterial,probe.pflanzen && !istAus('gras'),probe.pflanzen)
      : bewuchs(l,feld,zeit,stufen[0].bereich);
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
    const anteil = stufenanteil(d,l.b.spiel.stufenM);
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
  });
  return <>
    <group name={l.b.spiel.name} matrix={bau.matrix} matrixAutoUpdate={false} dispose={null}>
      {stufen.map(s=><primitive key={s.gruppe.uuid} object={s.gruppe} />)}
    </group>
    <primitive object={bau.gruen.gruppe} />
  </>;
}
