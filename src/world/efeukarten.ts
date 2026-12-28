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

export interface EfeuKarte {
  /** D1724 · Bodenpunkt des Triebes im zusätzlichen Wildwuchs. */
  wurzel?: readonly [number, number, number];
  /** Mitte auf der Wand, Weltmeter. */
  ort: readonly [number, number, number];
  /** Wandnormale nach aussen (waagerecht). */
  normal: readonly [number, number];
  /** Abstand des Polsters vor der Wand in Metern. */
  vorstand: number;
  /** Gewünschte Kantenlänge in Metern (wird auf 0,6–1,1 m begrenzt). */
  groesse: number;
  /** D359: Wuchsrichtung als Drehung in der Wandebene (Bogenmass, 0 = aufwärts); ohne Angabe frei. */
  winkel?: number;
  saat: number;
}

let sammler: ((k: EfeuKarte) => void) | null = null;

/** Der Hausbau meldet Karten nur, solange ein Sammler gesetzt ist (Szene, Tests). */
export function setzeEfeuSammler(s: ((k: EfeuKarte) => void) | null): void { sammler = s; }
export function meldeEfeuKarte(k: EfeuKarte): void { sammler?.(k); }

const KANTE_MIN = 0.6, KANTE_MAX = 1.1;

/** Zwei Schichten je Platz: hinten gross an der Wand, vorn kleiner auf dem Polster, verdreht. */
export function kartenMatrizen(karten: readonly EfeuKarte[], belegt?: readonly number[]): THREE.Matrix4[][] {
  const kacheln: THREE.Matrix4[][] = [[], [], [], []];
  const q = new THREE.Quaternion(), dreh = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const z = new THREE.Vector3(0, 0, 1);
  for (const k of karten) {
    const n = new THREE.Vector3(k.normal[0], 0, k.normal[1]).normalize();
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
      p.set(k.ort[0] + n.x * tiefe, k.ort[1], k.ort[2] + n.z * tiefe);
      if (k.wurzel) s.setScalar(kante); else s.set(kante * anteil, kante * anteil, 1);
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
  const saetze=new WeakMap<EfeuKarte[],{art:string;lagen:THREE.Matrix4[][]}>();
  return function* waehle(quelle:Map<string,EfeuKarte[]>,x:number,z:number) {
    const atlas:THREE.Matrix4[][]=[[],[],[],[]];
    const faecher:{karten:EfeuKarte[];q:number}[]=[];
    let n=0;
    for(const karten of quelle.values()) {
      if(++n%32===0) yield;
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
