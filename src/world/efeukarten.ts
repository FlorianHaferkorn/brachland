/**
 * BRACHLAND — Efeukarten (D358): die Masse des Efeus als gebackene Karten in echter Blattgrösse.
 *
 * Einzelblätter in echter Grösse (4–12 cm, `content/massstab.json`) tragen keine geschlossene Efeumatte: Eine Wand
 * bräuchte zehntausende davon (D353/D354). Die Karten kommen aus `tools/efeukarten.py` (Blender, Cycles CPU): vier
 * Felder von 1 × 1 m mit derselben Wuchsregel, gebacken als Grundfarbe, Normale und Wandabstand. Die Efeu-Bauer in
 * `hausbewuchs.ts` melden je Polster und Triebabschnitt einen Kartenplatz; die Szene zeichnet alle Plätze als vier
 * `InstancedMesh` (eine je Atlas-Kachel), zwei Schichten je Platz.
 *
 * Die Kartengrösse bleibt nahe 1 m, weil sie die Blattgrösse festlegt: 0,6–1,1 m ergibt 4–13 cm Blattlänge.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { HAUSEFEU_AN } from './echt.js';
import { efeureihen, wilderEfeu, type Efeuwand } from './wildefeu.js';
import { WILDWUCHS_AN } from './wildwuchs.js';
import wild from '../../content/wildwuchs.json';
import dorf from '../../content/dorfheute.json';

export interface EfeuKarte {
  /** D1724 · Bodenpunkt des Triebes im zusätzlichen Wildwuchs. */
  wurzel?: readonly [number, number, number];
  /** Farbabweichung des Stocks, dimensionslos. */
  ton?: number;
  /** Mitte auf der Wand, Weltmeter. */
  ort: readonly [number, number, number];
  /** Wandnormale nach aussen (waagerecht). */
  normal: readonly [number, number];
  /** Auf und unter der Traufe die wirkliche Flächennormale. */
  flaeche?: readonly [number,number,number];
  /** Abstand des Polsters vor der Wand in Metern. */
  vorstand: number;
  /** Gewünschte Kantenlänge in Metern (wird auf 0,6–1,1 m begrenzt). */
  groesse: number;
  /** D359: Wuchsrichtung als Drehung in der Wandebene (Bogenmass, 0 = aufwärts); ohne Angabe frei. */
  winkel?: number;
  saat: number;
}

// Der Hausbau meldet nur die Wand. Die Triebe entstehen später unter
// derselben Bildfrist wie die Instanzmatrizen. Die Wände leben mit der Kachel.
export type Efeusatz=EfeuKarte[] & {waende?:Efeuwand[]};
let waende:Efeuwand[]|undefined;
export function meldeWildwand(wand:Efeuwand) {
  if(waende) waende.push(wand);
  else if(sammler) wilderEfeu(wand,sammler);
}

let sammler: ((k: EfeuKarte) => void) | null = null;

/** Der Hausbau meldet Karten nur, solange ein Sammler gesetzt ist (Szene, Tests). */
export function setzeEfeuSammler(s: ((k: EfeuKarte) => void) | null, aufschub?:Efeuwand[]): void { sammler = s; waende = aufschub; }
export function meldeEfeuKarte(k: EfeuKarte): void { sammler?.(k); }

const KANTE_MIN = 0.6, KANTE_MAX = 1.1;

/** Zwei Schichten je Platz: hinten gross an der Wand, vorn kleiner auf dem Polster, verdreht. */
export function kartenMatrizen(karten: readonly EfeuKarte[], belegt?: readonly number[]): THREE.Matrix4[][] {
  const kacheln: THREE.Matrix4[][] = [[], [], [], []];
  const q = new THREE.Quaternion(), dreh = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const z = new THREE.Vector3(0, 0, 1);
  for (const k of karten) {
    const n = k.flaeche ? new THREE.Vector3(...k.flaeche).normalize() : new THREE.Vector3(k.normal[0], 0, k.normal[1]).normalize();
    q.setFromUnitVectors(z, n);
    const kante = Math.min(KANTE_MAX, Math.max(KANTE_MIN, k.groesse));
    let h = (k.saat >>> 0) || 1;
    const zufall = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
    // Zweite Schicht nur auf dicken Polstern; dünne Ranken bleiben eine Lage.
    const schichten: (readonly [number, number])[] = k.vorstand > 0.15
      ? [[0.02, 1], [Math.max(0.05, k.vorstand * 0.8), 0.72]] : [[0.02, 1]];
    for (const [tiefe, anteil] of schichten) {
      // Mit Wuchsrichtung: der Karte folgen (±10°), sonst ±17° um die Senkrechte.
      const winkel = k.winkel !== undefined ? k.winkel + (zufall() - 0.5) * 0.35 : (zufall() - 0.5) * 0.6;
      dreh.setFromAxisAngle(z, winkel);
      // Kein Spiegeln: eine gespiegelte Karte zeigt die Rückseite, Normalen und Licht kehren sich um (D358, Tarnmuster).
      p.set(k.ort[0] + n.x * tiefe, k.ort[1] + n.y * tiefe, k.ort[2] + n.z * tiefe);
      // Alle vier Punkte haben lokal z = 0. Die Länge der dritten
      // Achse trägt den Farbton des Stocks ohne zusätzlichen Instanzpuffer.
      // Die positive Länge lässt die normierte Flächennormale gleich.
      if (k.ton!==undefined) s.set(kante,kante,3+k.ton);
      else s.set(kante * anteil, kante * anteil, 1);
      // Am Wildwuchs nur bereits belegte Atlasgruppen mitbenutzen. Ohne
      // Efeubestand genügt eine Gruppe (ein Farb- und ein Schattenpass).
      const kachel = k.wurzel ? belegt?.[Math.floor(zufall() * belegt.length)] ?? 0 : Math.floor(zufall() * 4) % 4;
      kacheln[kachel].push(new THREE.Matrix4().compose(p, q.clone().multiply(dreh), s));
    }
  }
  return kacheln;
}

/** Ebene 1 × 1 m, UV auf eine Atlas-Kachel (2 × 2) abgebildet. */
export function kachelGeometrie(kachel: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const ox = (kachel % 2) * 0.5, oy = (1 - Math.floor(kachel / 2)) * 0.5;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ox + uv.getX(i) * 0.5, oy + uv.getY(i) * 0.5);
  return g;
}

/**
 * D361: gebackene Karte (Farbe + Deckung, Normale + Abstand/Höhe in Alpha) als Material — für Efeu und Streu.
 * `tief` ist die Helligkeit der tiefsten Lage (Alpha 0). `dämpfen`: entsättigt und dunkler (Streu las im Spiel zu rot, D361).
 */
export function kartenMaterial(art: string, tief: number, dämpfen = false): THREE.MeshStandardMaterial {
  const lade = (name: string, farbe: boolean) => {
    // Geteilt, damit Bodenpflanzen und Dachbewuchs dieselbe Textur auf der Karte benutzen (D1434).
    const t = ladeBild(`/material/${art}-karten-${name}.webp`, undefined,
      () => { t.userData.ladenFehlgeschlagen = true; });
    t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const m = new THREE.MeshStandardMaterial({
    map: lade('farbe', true), normalMap: lade('normal', false), alphaTest: 0.5,
    side: THREE.DoubleSide, roughness: 0.6, metalness: 0,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `
#include <normal_fragment_maps>
// Abstand/Höhe (A der Normalenkarte): tiefe Lagen liegen im Schatten der oberen.
diffuseColor.rgb *= mix(${tief.toFixed(2)}, 1.0, texture2D(normalMap, vNormalMapUv).a);
${dämpfen ? 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.2126,.7152,.0722))), diffuseColor.rgb, .62) * .78;' : ''}`);
  };
  // D366: Der Programm-Cache von three.js unterscheidet sonst nur nach dem Quelltext von `onBeforeCompile` — Efeu,
  // Streu und Bodenpflanzen mit verschiedenem `tief`/`dämpfen` könnten sich ein Programm teilen.
  m.customProgramCacheKey = () => `karten-${art}-${tief}-${dämpfen}`;
  return m;
}

/** Dünne Spreiten streuen auch Himmelslicht der Rückseite. 30 % Durchlass
 * als Setzung. Die Summe beider Anteile bleibt eins, Sonne und Schatten
 * kommen unverändert aus dem Lichtdurchgang. */
export function blattlicht(m:THREE.MeshStandardMaterial,anteil='.30') {
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-blattlicht'+(anteil==='.30' ? '' : anteil);
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`
      #if NUM_HEMI_LIGHTS > 0 && defined(RE_IndirectDiffuse)
        vec3 vorn=getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal);
        vec3 hinten=getHemisphereLightIrradiance(hemisphereLights[0],-geometryNormal);
        irradiance+=${anteil}*(hinten-vorn);
      #endif
      #include <lights_fragment_end>`);
  };
  return m;
}


// Durchlass der dünnen Blattfläche nach der Schattenprobe. Das direkte
// Licht wird für jede Lichtquelle auf Vorder- und Rückseite verteilt.
export function gegenlicht(shader:string,anteil:string) {
  const licht=THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,',`
    gegenlicht += max(0.,-dot(geometryNormal,directLight.direction))
      * directLight.color * BRDF_Lambert(material.diffuseColor);
    RE_Direct( directLight,`);
  // GEGENLICHT hält die Schattenprobe auch auf Rückseiten offen (sonnenschatten.ts).
  return '#define GEGENLICHT\n'+shader.replace('#include <lights_fragment_begin>',`
    vec3 gegenlicht=vec3(0.);
    ${licht}
    reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,gegenlicht,${anteil});`);
}

// D1724 · Wie an Giebel 506 stammt die Normale vom Blatt im Atlas.
// Das Ortslicht ist hier nicht pro Haus verfügbar. Die lichte Wand
// gibt näherungsweise ein Fünftel des diffusen Himmels zurück
// (Setzung: halber Raumwinkel × 40 % Reflexion). Kein Eigenleuchten.
export function wildesBlattlicht(m:THREE.MeshStandardMaterial) {
  const anteil=wild.efeu4.durchlicht.toFixed(3);
  const {gruenanteil,rauheit,helligkeit,rot,blau}=wild.efeu4;
  const [r,g,b]=dorf.wuchs.giebelefeu.blattton;
  m.color.setRGB(r,g,b);
  m.roughness=rauheit;
  blattlicht(m,anteil);
  const vorher=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-wildes-blatt-6';
  m.onBeforeCompile=function(sh,renderer) {
    vorher.call(this,sh,renderer);
    const farbe='varying vec3 vEfeuton;\n';
    sh.vertexShader=farbe+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float jung=0., stock=0.;
      #ifdef USE_INSTANCING
        float kennung=length(instanceMatrix[2].xyz)-3.;
        if(kennung>-1.5) {
          stock=kennung;
          jung=clamp((1.08-length(instanceMatrix[0].xyz))/.28,0.,1.);
        }
      #endif
      // Lineare Reflexion vor der Beleuchtung. Helles junges Laub
      // reflektiert mehr Rot, auch im blauen Licht des freien Himmels.
      vEfeuton=vec3(mix(${rot.map(v=>v.toFixed(3)).join(',')},jung)+stock,1.,${blau.toFixed(3)})
        *mix(${helligkeit[0].toFixed(3)},${helligkeit[1].toFixed(3)},jung);`);
    sh.fragmentShader=farbe+gegenlicht(sh.fragmentShader,anteil)
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        float grauEfeu=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        // Helligkeitszeichnung der Blattadern erhalten. Beim Mischen
        // aller Kanäle mit Grau stieg der Blauanteil im Schatten stark.
        diffuseColor.rgb=mix(grauEfeu,diffuseColor.g,${gruenanteil.toFixed(3)})*vEfeuton;`)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        #if NUM_HEMI_LIGHTS > 0
          reflectedLight.indirectDiffuse += diffuseColor.rgb * hemisphereLights[0].skyColor
            * (.20 * RECIPROCAL_PI);
        #endif`);
  };
  return m;
}

let material: THREE.MeshStandardMaterial | null = null;
let tiefe: THREE.MeshDepthMaterial | null = null;

/** D359: Schatten mit demselben Blattumriss — ohne eigenes Tiefenmaterial würfe jede Karte ein volles Quadrat. */
export function efeuKartenTiefe(): THREE.MeshDepthMaterial {
  if (tiefe) return tiefe;
  tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: efeuKartenMaterial().map, alphaTest: 0.5 });
  return tiefe;
}

/** Ein Material für alle Karten: Ausschnitt per Alpha-Test, Tiefe (Normalen-Alpha) dunkelt das Innere des Polsters ab. */
export function efeuKartenMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  if (WILDWUCHS_AN) {
    material=wildesBlattlicht(kartenMaterial('efeu',dorf.wuchs.giebelefeu.tief));
    return material;
  }
  material = kartenMaterial('efeu', HAUSEFEU_AN ? .55 : .42);
  if (!HAUSEFEU_AN) return material;
  // D1088: Ein Blatt lässt etwa so viel Licht durch, wie es zurückwirft (D741). Im Schatten leuchtet das Laub deshalb auch von
  // hinten; ohne diesen Anteil stand Efeu an der Schattenwand fast schwarz. Gemessen an Haus 19 im Schatten 0,0097
  // im Grün, im Zielbild D373 0,0091.
  const karte = material.onBeforeCompile, schluessel = material.customProgramCacheKey();
  material.onBeforeCompile = (sh, gl) => {
    karte.call(material, sh, gl);
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= vec3(1.80, 1.95, 1.40);');
  };
  material.customProgramCacheKey = () => schluessel + '-hausefeu';
  return material;
}

/** In der Brache einen ganzen Fächer nach dem anderen übernehmen.
 * Die Hauskachel hält nur die in ihr vorhandenen Wurzeln fest. Jede Wurzel
 * teilt sich die Lage ihrer Karten, auch wenn am Horizont Häuser nachladen. */
export function efeuvorrat(max:number) {
  type Wurzel=NonNullable<EfeuKarte['wurzel']>;
  const cache=new WeakMap<EfeuKarte[],{alt:THREE.Matrix4[][];neu:Map<Wurzel,EfeuKarte[]>}>();
  const stock=new WeakMap<Efeuwand,Map<Wurzel,EfeuKarte[]>>();
  const saetze=new WeakMap<EfeuKarte[],{art:string;lagen:THREE.Matrix4[][]}>();
  return function* waehle(quelle:Map<string,Efeusatz>,x:number,z:number) {
    const atlas:THREE.Matrix4[][]=[[],[],[],[]];
    const faecher:{karten:EfeuKarte[];q:number}[]=[];
    let n=0;
    for(const karten of quelle.values()) {
      if(++n%32===0) yield;
      if(karten.waende) for(const wand of karten.waende) {
        if(++n%32===0) yield;
        // Abstand zur endlichen Wand in m. Reichweite wie die Strauchschicht.
        const dx=x-wand.start[0], dz=z-wand.start[1], [nx,nz]=wand.normal;
        const u=Math.max(0,Math.min(wand.laenge,dz*nx-dx*nz));
        if((dx+u*nz)**2+(dz-u*nx)**2>wild.sichtM.strauchFern**2) continue;
        let gruppe=stock.get(wand);
        if(!gruppe) {
          const neu=new Map<Wurzel,EfeuKarte[]>();
          yield* efeureihen(wand,k=>{
            const w=k.wurzel!, liste=neu.get(w);
            if(liste) liste.push(k); else neu.set(w,[k]);
          });
          stock.set(wand,gruppe=neu);
        }
        for(const [w,liste] of gruppe) faecher.push({karten:liste,q:(w[0]-x)**2+(w[2]-z)**2});
      }
      let s=cache.get(karten);
      if(!s) {
        const neu=new Map<Wurzel,EfeuKarte[]>(), alt:THREE.Matrix4[][]=[[],[],[],[]];
        for(let i=0;i<karten.length;i+=32) {
          const bestand:EfeuKarte[]=[];
          for(const k of karten.slice(i,i+32)) {
            if(!k.wurzel) { bestand.push(k); continue; }
            const liste=neu.get(k.wurzel);
            if(liste) liste.push(k); else neu.set(k.wurzel,[k]);
          }
          if(bestand.length) kartenMatrizen(bestand).forEach((a,j)=>alt[j].push(...a));
          yield;
        }
        cache.set(karten,s={alt,neu});
      }
      for(const [w,karten] of s.neu) faecher.push({karten,q:(w[0]-x)**2+(w[2]-z)**2});
      for(let j=0;j<4;j++) for(const m of s.alt[j]) {
        if(++n%128===0) yield;
        atlas[j].push(m);
      }
    }
    const belegt=[0,1,2,3].filter(i=>atlas[i].length), art=belegt.join();
    let rest=max;
    faecher.sort((a,b)=>a.q-b.q);
    for(const {karten} of faecher) {
      if(++n%32===0) yield;
      if(karten.length>rest) continue;
      rest-=karten.length;
      let s=saetze.get(karten);
      if(s?.art!==art) {
        const lagen:THREE.Matrix4[][]=[[],[],[],[]];
        for(let i=0;i<karten.length;i+=32) {
          kartenMatrizen(karten.slice(i,i+32),belegt).forEach((a,j)=>lagen[j].push(...a));
          yield;
        }
        saetze.set(karten,s={art,lagen});
      }
      s.lagen.forEach((a,j)=>atlas[j].push(...a));
    }
    return atlas;
  };
}
