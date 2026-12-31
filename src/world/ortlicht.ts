/** D565: zwei trilinear gefilterte Lichtfelder pro Ort. Die Sonne bleibt beweglich. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useLoader } from '@react-three/fiber';
import type { Bauwerk } from './bauwerke.js';
import { FELSLAUB_AN, KRONENLICHT_AN, RUECKSTRAHL_AN } from './echt.js';
import { Rueckstrahlung } from './ruecklicht.js';
import { SIEDLUNG_LICHT } from './milbingerlicht.js';

import { dekodiereOrtlicht, type Lichtfeld } from './regionslicht.js';

class Lichtlader extends THREE.Loader<Lichtfeld> {
  load(url: string, fertig: (licht: Lichtfeld) => void, fortschritt?: (e: ProgressEvent) => void, fehler?: (e: unknown) => void) {
    new THREE.FileLoader(this.manager).setResponseType('arraybuffer').load(url, daten => {
      try { fertig(dekodiereOrtlicht(daten as ArrayBuffer)); }
      catch (e) { fehler?.(e); }
    }, fortschritt, fehler);
  }
}

const aktiv = typeof location === 'undefined' || new URLSearchParams(location.search).get('ortlicht') !== '0';
/**
 * D741: Gräser und Kräuter der Felsmulde. Three dreht die Normale beidseitiger Blätter zum Betrachter; im Streiflicht
 * lag damit jeder zweite Halm im Dunkeln. Ein Horst zeigt der Sonne aber seine ganze Oberseite, und ein Blatt lässt
 * etwa so viel Licht durch, wie es zurückwirft, nur gelbgrüner (Blattgrün schluckt Rot und Blau). Schatten bleiben erhalten.
 * D1083: `gegenlicht` rechnet das Durchlicht auch dort, wo das Blatt der Sonne den Rücken zeigt. Ohne es überspringt
 * `kuerzeSonnenlicht` genau diese Stellen; Gras und Kraut der Felsmulde bleiben so, wie Flo sie kennt.
 */
export function mitDurchlicht(fragment: string, gegenlicht = false): string {
  const direkt = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  const pbr = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!pbr.includes(direkt)) throw Error('Durchlicht: three.js hat die direkte Beleuchtung umbenannt');
  return (gegenlicht ? '#define GEGENLICHT\n' : '') + fragment
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + .85 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz);`)
    .replace('#include <lights_physical_pars_fragment>', pbr.replace(direkt, direkt + `
      reflectedLight.directDiffuse += saturate(-dot(geometryNormal, directLight.direction)) * directLight.color
        * diffuseBRDF * vec3(.80, .95, .40);`));
}

/** Räume mit gebackenem Ortslicht; mehrere Teile eines Bauwerks melden denselben Raum. */
const raeume = new Set<THREE.Box3>();
/**
 * D744: 1 im Raum eines gebackenen Ortslichts, nach aussen in 12 m auf 0. Das Ortslicht enthält die Himmelsverdeckung
 * schon; das Schlussbild nimmt seine eigene Verdeckung dort zurück, sonst zählt sie doppelt und die Mauern saufen ab.
 */
export function ortsnaehe(ort: THREE.Vector3): number {
  let d = Infinity;
  for (const r of raeume) d = Math.min(d, r.distanceToPoint(ort));
  return 1 - THREE.MathUtils.smoothstep(d, 0, 12);
}
export function meldeOrtsraum(raum: THREE.Box3): () => void {
  raeume.add(raum);
  return () => { raeume.delete(raum); };
}

class Rohlader extends THREE.FileLoader {
  constructor(m?: THREE.LoadingManager) { super(m); this.setResponseType('arraybuffer'); }
}
/** D1087: je Lichtfeld eine Mischung; Bauten, Boden und Pflanzen eines Orts teilen sie. */
const rueckstrahlungen = new Map<Lichtfeld, Rueckstrahlung>();
/** Einmal je Bild mit der normierten Richtung zur Lichtquelle. */
export function stelleRuecklicht(richtung: THREE.Vector3): void {
  for (const r of rueckstrahlungen.values()) r.stelle(richtung);
}

export function useOrtlicht(b: Bauwerk, hoehe: number) {
  const [feld] = useLoader(Lichtlader, aktiv && b.ortlicht
    ? [`/${b.ordner}/${b.name}-ortlicht.bin?v=${b.ortlicht}`] : []);
  const [stuetzen] = useLoader(Rohlader, RUECKSTRAHL_AN && aktiv && b.ortlicht && b.rueckstrahl
    ? [`/${b.ordner}/${b.name}-rueckstrahl.bin?v=${b.rueckstrahl}`] : []) as (ArrayBuffer | undefined)[];
  const rueck = useMemo(() => {
    if (!feld || !stuetzen) return undefined;
    let r = rueckstrahlungen.get(feld);
    if (!r) rueckstrahlungen.set(feld, r = new Rueckstrahlung(stuetzen, feld.reflex, feld.sonne));
    return r;
  }, [feld, stuetzen]);
  useEffect(() => {
    if (!feld) return;
    return meldeOrtsraum(ortsraum(b, hoehe, feld));
  }, [feld, b, hoehe]);
  return useMemo(() => feld && bindeOrtlicht(b, hoehe, feld, rueck), [feld, rueck, b, hoehe]);
}

/** Gebacken ist Licht geteilt durch Pi und durch 4 (`UMLICHT_TEILER`). Im Spiel gilt es bei der Belichtung und dem Himmelslicht von `SIEDLUNG_LICHT`. */
const UMLICHT_MASS = 4 / (SIEDLUNG_LICHT.belichtung * SIEDLUNG_LICHT.hemisphaere
  * (.2126 * SIEDLUNG_LICHT.himmel.r + .7152 * SIEDLUNG_LICHT.himmel.g + .0722 * SIEDLUNG_LICHT.himmel.b));
/** Weltraum eines Lichtfelds. */
export const ortsraum = (b: Bauwerk, hoehe: number, feld: Lichtfeld) => {
  const start = feld.start.clone().add(new THREE.Vector3(b.ursprung.x, hoehe, b.ursprung.z));
  return new THREE.Box3(start, start.clone().addScaledVector(feld.masse, feld.schritt));
};
/**
 * Auch für vor dem Weltaufbau geladene Einzelhäuser. `offen` nennt eine Shadervariable mit dem eigenen, feiner gebackenen
 * Himmelsanteil des Netzes (D1721). Er ersetzt den des Felds, sonst zählt dieselbe Verdeckung doppelt; Rückstrahlung bleibt ungedämpft.
 * `umlicht` nennt eine Shadervariable mit dem in Blender gebackenen Umgebungslicht (`umlicht` in `tools/szenenexport.py`: Himmel zwischen
 * den Bäumen, Rückstrahlung, ohne direkte Sonne). Es ersetzt Himmel und Rückstrahlung des Felds und folgt dem Tag über die Helligkeit des Himmelslichts.
 */
export function bindeOrtlicht(b:Bauwerk, hoehe:number, feld:Lichtfeld, rueck?:Rueckstrahlung, offen?:string, umlicht?:string) {
  const himmel = offen ?? 'ortHimmel.a', ausserhalb = offen ? ' * ' + offen : '';
  return (material: THREE.MeshStandardMaterial, art: 'fest' | 'blatt' | 'halm' | 'krone' = 'fest') => {
    const vorher = material.onBeforeCompile;
    const schluessel = material.customProgramCacheKey();
    material.customProgramCacheKey = () => schluessel + '-ortlicht-' + art + (offen ?? '') + (umlicht ?? '');
    material.onBeforeCompile = (sh, renderer) => {
      vorher.call(material, sh, renderer);
      sh.uniforms.uLichtStart = { value: feld.start.clone().add(new THREE.Vector3(b.ursprung.x, hoehe, b.ursprung.z)) };
      sh.uniforms.uLichtSchritt = { value: feld.schritt };
      sh.uniforms.uLichtMasse = { value: feld.masse };
      sh.uniforms.uLichtSonne = rueck?.sonne ?? { value: feld.sonne };
      sh.uniforms.uLichtHimmel = { value: feld.himmel };
      sh.uniforms.uLichtReflex = rueck?.karte ?? { value: feld.reflex };
      if (art === 'halm' && FELSLAUB_AN) sh.fragmentShader = mitDurchlicht(sh.fragmentShader);
      sh.fragmentShader = `
        uniform highp sampler3D uLichtHimmel, uLichtReflex;
        uniform vec3 uLichtStart, uLichtMasse, uLichtSonne;
        uniform float uLichtSchritt;
      ` + sh.fragmentShader.replace('#include <aomap_fragment>', `
        // Etwas vor der Oberfläche messen, damit Proben im Mauerinneren
        // und unter der Erde den sichtbaren Rand nicht schwarz färben.
        vec3 ortNormal = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
        vec3 ortP = (cameraPosition - uLichtStart - vViewPosition * mat3(viewMatrix)) / uLichtSchritt + ${art === 'fest' ? '.74 * ortNormal' : 'vec3(0., .18, 0.)'};
        vec3 ortRand = min(ortP, uLichtMasse - ortP);
        float ortAnteil = smoothstep(.5, 3., min(min(ortRand.x, ortRand.y), ortRand.z));
        vec3 ortUv = ortP / uLichtMasse;
        vec4 ortHimmel = texture(uLichtHimmel, ortUv);
        vec3 streulicht = reflectedLight.indirectDiffuse * (${himmel} + .5 * ortHimmel.rgb);
        #if NUM_DIR_LIGHTS > 0
          vec3 richtung = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
          float passt = smoothstep(.85, .998, dot(richtung, uLichtSonne));
          vec4 ortReflex = texture(uLichtReflex, ortUv);
          ${art === 'krone' && KRONENLICHT_AN ? `
            // D744: Eine Büschelkarte zeigt der Sonne die ganze Fläche, die Blätter darauf hängen aber in jede
            // Richtung. Bei kugelförmiger Verteilung trifft im Mittel halb so viel Licht je Blattfläche.
            reflectedLight.directDiffuse *= .55;` : ''}
          ${art === 'krone' ? `
            // Eine Büschelkarte fasst viele Blätter zusammen. In tieferen Lagen
            // erreicht sie weniger Gegenlicht durch die davorliegenden Blätter.
            reflectedLight.directDiffuse *= 1. - ortAnteil * passt * .64 * ortReflex.a;
          ` : ''}
          streulicht += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color
            * ortReflex.rgb * (.5 * passt);
        #endif
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse${ausserhalb}, streulicht, ortAnteil);
        ${umlicht ? `
        #if NUM_HEMI_LIGHTS > 0
          reflectedLight.indirectDiffuse = ${umlicht} * diffuseColor.rgb
            * dot(hemisphereLights[0].skyColor, vec3(.2126, .7152, .0722)) * float(${UMLICHT_MASS});
        #endif` : ''}
        reflectedLight.indirectSpecular *= ${offen ?? 'mix(1., ortHimmel.a, .75 * ortAnteil)'};
        ${RUECKSTRAHL_AN && (art === 'blatt' || art === 'halm') ? `
          // D1087: Im Laub verdecken Nachbarblätter und Mauer den gespiegelten Himmel; sonst flimmern im Schatten helle Punkte.
          // Flach gesehen spiegelte ein Blatt sonst den hellen Himmel hinter der Mauer, an der es wächst.
          reflectedLight.indirectSpecular *= mix(1., ortHimmel.a * smoothstep(.0, .5, abs(dot(normal, normalize(vViewPosition)))), ortAnteil);` : ''}
        #include <aomap_fragment>
      `);
    };
  };
}
