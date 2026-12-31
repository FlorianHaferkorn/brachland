/** D1721. Eine Fläche pro Scheibe im GLB. Luft/Glas/Luft, n nach
 * tools/hausbau/stoffe.py. Keine Absorption und kein Strahlversatz
 * durch die 4 mm Scheibendicke (Hausblatt). */
import * as THREE from 'three';
import { impostorAnsicht, impostorFarbe } from './impostor.js';
import { blenderBaum, type PropInstanz } from './props.js';
import { GRASNARBE_AN, GRASNARBEN_ALBEDO } from './bodenmaterial.js';
import type { Hauslage } from './hauslage.js';
import type { WasserReflexProbe } from './bandmaterial.js';

/** Ein Würfel für das nächste übertragene Haus (D1757), aufgenommen wie der Pfützenspiegel (D1666). */
export const GLASPROBE: WasserReflexProbe = {
  karte: { value: null }, mitte: { value: new THREE.Vector3() }, bereit: { value: 0 },
};
const BRECHZAHL = 1.52;
export const GLAS_F0 = ((BRECHZAHL-1)/(BRECHZAHL+1))**2;
const BUCHE = blenderBaum('buche',0,'fern')!;
const RAHMEN = BUCHE.impostor!;
const ANZAHL = 4;

/** Die Wasserkarte enthält allein den Himmel. Für die gegenüberliegenden
 * Kronen die D367-Buche als Stellvertreter auf tatsächliche Standorte
 * setzen. Setzung für den Aufwand: die vier winkelgrößten Laubbäume vor
 * den Fensterwänden im Umkreis von 85 m (Reichweite der Regenaufnahme). */
export function spiegelbaeume(l: Hauslage, props: PropInstanz[]) {
  const baeume = [];
  for (const p of props) {
    if (p.art !== 'laubbaum') continue;
    const [x,y,z] = p.position, dx=l.mx-x, dz=l.mz-z;
    if (dx*dx+dz*dz > 85*85) continue;
    const [u,v] = l.lokal(x,z);
    if (u>=0 && v<=l.b.breite/2) continue;
    const vorlage = blenderBaum('buche',p.variante,'nah');
    if (!vorlage || !(p.skalierung>0)) continue;
    const hoehe = vorlage.hoehe*p.skalierung;
    const mass = hoehe/BUCHE.hoehe;
    const blick = impostorAnsicht(dx,dz,p.drehung,RAHMEN.ansichten);
    const ansicht = blick.misch<.5 ? blick.a : blick.b;
    const entfernung = Math.hypot(dx,dz);
    baeume.push({ gewicht:hoehe/entfernung, entfernung, ansicht,
      ort:new THREE.Vector4(x,y+RAHMEN.unten*mass,z,1/mass) });
  }
  return baeume.sort((a,b)=>b.gewicht-a.gewicht).slice(0,ANZAHL).sort((a,b)=>b.entfernung-a.entfernung);
}

/** Normale aus zwei kleinen Wellen im Scheibenglas. Setzung: Amplitude
 * jeweils 0,3 mm, Kreiswellenzahlen 20 und 37 rad/m. Die Steigungen
 * folgen den Ableitungen der Höhen, die Koordinaten den GLB-Hausmetern. */
const WELLEN = /* glsl */ `
  vec3 hochGlas = mat3(viewMatrix)[1];
  vec3 querGlas = cross(hochGlas,normal);
  vec2 lageGlas = vec2(vHaus.x+vHaus.z,vHaus.y);
  vec2 welleGlas = .0003*vec2(20.,37.)*cos(vec2(20.,37.)*lageGlas);
  normal = normalize(normal - querGlas*welleGlas.x - hochGlas*welleGlas.y);
`;

/** Spiegelbild der Umgebung in `bildGlas`. `hoehe` ist die Höhe über dem Vorplatz in m. */
const spiegelbild = (hoehe: string, aufnahme = false) => /* glsl */ `
  vec3 blickGlas = normalize(vViewPosition);
  vec3 strahlGlas = reflect(-blickGlas,normal)*mat3(viewMatrix);
  vec3 ortGlas = cameraPosition - vViewPosition*mat3(viewMatrix);
  vec3 himmelGlas = vec3(0.), grundGlas = vec3(0.);
  #if NUM_HEMI_LIGHTS > 0
    himmelGlas = hemisphereLights[0].skyColor * RECIPROCAL_PI;
    grundGlas = hemisphereLights[0].groundColor * RECIPROCAL_PI;
  #endif
  vec3 bildGlas = himmelGlas;
  #ifdef USE_ENVMAP
    bildGlas = getIBLRadiance(blickGlas,normal,roughnessFactor);
  #endif
${aufnahme ? `
  // D1757: Aufnahme der wirklichen Umgebung vor dem Haus. Parallaxe auf einen gesetzten Waldrand in 25 m.
  if (uGlasBereit>.5) bildGlas = textureLod(uGlasBild,strahlGlas*25.+(ortGlas-uGlasOrt),0.).rgb;` : ''}
  // Der Wasserhimmel enthält keine Wiese. Strahlen unter dem Horizont
  // treffen den nahen Boden, auch im EG. Ebener Vorplatz als Näherung.
  // D1461 mittlere Gras-Albedo, Lambert mit diffusem Himmel und Sonne.
  float wegGlas = ${hoehe}/max(.0001,-strahlGlas.y);
  vec3 lichtGlas = himmelGlas;
  #if NUM_DIR_LIGHTS > 0
    float einfallGlas = max(0.,dot(directionalLights[0].direction,mat3(viewMatrix)[1]));
    lichtGlas += directionalLights[0].color*einfallGlas*RECIPROCAL_PI;
  #endif
  vec3 rasenGlas = vec3(.101,.111,.041);
  ${GRASNARBE_AN ? `if (strahlGlas.y<0.) {
    vec2 treffpunkt = ortGlas.xz+strahlGlas.xz*wegGlas;
    float stufe = clamp(log2(max(1.,wegGlas*1.5)),0.,9.);
    vec3 narbe = textureLod(uHausWiese,treffpunkt*.5,stufe).rgb;
    rasenGlas = mix(vec3(.052,.064,.022),vec3(.150,.158,.060),smoothstep(.12,.8,dot(narbe,vec3(4.))));
  }` : ''}
  rasenGlas *= lichtGlas;
  grundGlas = mix(grundGlas,rasenGlas,1.-smoothstep(65.,85.,wegGlas));
  bildGlas = mix(grundGlas,bildGlas,smoothstep(-.02,.02,strahlGlas.y));
  // Schnitt mit der aufrechten Baumkarte entlang des reflektierten
  // Strahls. Weltlage pro Fragment für Parallaxe von Fenster zu Fenster.
  float ebeneGlas = max(.0001,length(strahlGlas.xz));
  vec2 achseGlas = strahlGlas.xz/ebeneGlas;
  for (int i=0; i<${ANZAHL}; i++) {
    ${aufnahme ? 'if (uGlasBereit>.5) break;' : ''}
    vec4 baum = uHausBaum[i];
    vec3 abstand = (baum.xyz-ortGlas)*baum.w;
    float tiefe = dot(abstand.xz,achseGlas);
    if (tiefe<=0.) continue;
    float strecke = length(abstand.xz);
    if (strecke*strecke>wegGlas*ebeneGlas*tiefe) continue;
    float quer = dot(abstand.xz,vec2(achseGlas.y,-achseGlas.x))*strecke/tiefe;
    float hoch = strecke*strecke*strahlGlas.y/(ebeneGlas*tiefe)-abstand.y;
    vec2 uvBaum = vec2(.5+quer/${RAHMEN.breite.toFixed(5)},hoch/${RAHMEN.hoehe.toFixed(5)});
    if (all(lessThan(abs(uvBaum-.5),vec2(.5)))) {
      uvBaum.x = (uvBaum.x + uHausAnsicht[i])/${RAHMEN.ansichten}.;
      vec4 krone = textureLod(uHausBuche,uvBaum,1.5);
      bildGlas = mix(bildGlas,krone.rgb*himmelGlas,krone.a);
    }
  }
`;
const SPIEGEL = spiegelbild('vHaus.y') + /* glsl */ `
  // Fresnel-Schlick je Grenzfläche, dann geometrische Reihe für die
  // internen Reflexe. Das normale Alphamischen lässt 1-R zum Raum durch.
  float streifGlas = 1.-clamp(abs(dot(blickGlas,normal)),0.,1.);
  float fGlas = mix(${GLAS_F0.toFixed(9)},1.,pow4(streifGlas)*streifGlas);
  diffuseColor.a = 2.*fGlas/(1.+fGlas);
  // Das Raumlicht D134 gehört zum Durchlass. Das Alphamischen
  // multipliziert die Ausgabe noch mit R (mindestens 8,17 %).
  outgoingLight = bildGlas + totalEmissiveRadiance*((1.-diffuseColor.a)/diffuseColor.a);
`;

export function glasbaumkarte() {
  return impostorFarbe(BUCHE.datei);
}

function bindeSpiegelbild(sh: THREE.WebGLProgramParametersWithUniforms, baeume: ReturnType<typeof spiegelbaeume>) {
  if (GRASNARBE_AN) sh.uniforms.uHausWiese = GRASNARBEN_ALBEDO;
  sh.uniforms.uHausBuche = { value: glasbaumkarte() };
  sh.uniforms.uHausBaum = { value: Array.from({length:ANZAHL},(_,i)=>baeume[i]?.ort ?? new THREE.Vector4(0,0,0,0)) };
  sh.uniforms.uHausAnsicht = { value: Array.from({length:ANZAHL},(_,i)=>baeume[i]?.ansicht ?? 0) };
  sh.fragmentShader = `uniform sampler2D uHausBuche, uHausWiese;
    uniform vec4 uHausBaum[${ANZAHL}];
    uniform float uHausAnsicht[${ANZAHL}];\n`+sh.fragmentShader;
}

export function mitHausglas(sh: THREE.WebGLProgramParametersWithUniforms,
  baeume: ReturnType<typeof spiegelbaeume>, relief: boolean) {
  bindeSpiegelbild(sh,baeume);
  // Keine zweite Auswertung des Himmels im Standardwerkstoff. MitRegenfilm
  // ergänzt die nassen Läufer nach dem Spiegel und vor der Farbausgabe.
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n'+(relief ? WELLEN : ''))
    .replace('#include <lights_fragment_maps>', '')
    .replace('#include <opaque_fragment>', SPIEGEL+'\n#include <opaque_fragment>');
}

/** D1752: Scheibe aus der Blender-Vorlage als einfache Überblendung.
 * `transmission` lässt three.js die ganze Szene ein zweites Mal zeichnen, im Zielbild
 * rund 20 ms auf dem M1. Hier bleibt der gerechnete Glanz des Werkstoffs, der Raum dahinter
 * scheint mit (1-R)*T durch. T ist die Helligkeit der gebackenen Farbkarte samt Schmutz.
 * Abweichungen: Der Farbton des Schmutzes tönt den Durchblick nicht, raue Stellen
 * verwischen ihn nicht. Die 4 mm Scheibe versetzt den Strahl ohnehin nicht sichtbar. */
export function alsScheibe(m: THREE.MeshPhysicalMaterial) {
  m.transmission = 0;
  m.userData.scheibe = true;
  m.transparent = true;
  m.depthWrite = false;
  // Vorder- und Rückseite der Scheibe liegen 4 mm auseinander. Je Blick zählt nur die zugewandte.
  m.side = THREE.FrontSide;
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-scheibe';
  m.onBeforeCompile = (sh, gl) => {
    vorher.call(m, sh, gl);
    // D1757: Himmel, Wiese und Bäume gegenüber wie an den übrigen Häusern. Ohne sie blieb nur der dunkle Raum.
    bindeSpiegelbild(sh, m.userData.spiegelbaeume ?? []);
    sh.uniforms.uGlasBoden = { value: m.userData.boden ?? 0 };
    sh.uniforms.uGlasBild = GLASPROBE.karte;
    sh.uniforms.uGlasOrt = GLASPROBE.mitte;
    sh.uniforms.uGlasBereit = GLASPROBE.bereit;
    sh.fragmentShader = 'uniform float uGlasBoden, uGlasBereit; uniform vec3 uGlasOrt; uniform samplerCube uGlasBild;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float durchGlas = clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),0.,1.);
        diffuseColor.rgb = vec3(0.);`)
      .replace('#include <opaque_fragment>', `
        ${spiegelbild('max(.1,cameraPosition.y-(vViewPosition*mat3(viewMatrix)).y-uGlasBoden)',true)}
        // Beide Grenzflächen wie oben: R = 2F/(1+F). Das Alphamischen multipliziert die Ausgabe mit der Deckung.
        float streifScheibe = 1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
        float fScheibe = mix(${GLAS_F0.toFixed(9)},1.,pow4(streifScheibe)*streifScheibe);
        float doppelScheibe = 2./(1.+fScheibe), offenScheibe = (1.-doppelScheibe*fScheibe)*durchGlas;
        ${sh.fragmentShader.includes('float glattNass') ? `
        // Der Regenfilm hat seinen Spiegel schon eingemischt. Wo er liegt, deckt er auch den Raum dahinter,
        // sonst schwächt die Durchsicht die Wasserläufe mit ab.
        float filmScheibe = clamp(glattNass*fresnelNass,0.,1.);
        outgoingLight = outgoingLight*doppelScheibe-regenLicht*filmScheibe*(doppelScheibe-1.)
          + bildGlas*doppelScheibe*fScheibe*(1.-filmScheibe);
        offenScheibe *= 1.-filmScheibe;` : 'outgoingLight = doppelScheibe*(outgoingLight+fScheibe*bildGlas);'}
        diffuseColor.a = 1.-offenScheibe;
        outgoingLight /= max(.0001,diffuseColor.a);
        #include <opaque_fragment>`);
  };
}
