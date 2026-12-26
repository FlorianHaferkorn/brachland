/**
 * Materialien des Altbau-Baukastens (D1410). Der Grundton steht fest im Material, das Licht bleibt das der Region.
 *
 * Wand: Kalkputz, darunter Grobputz, darunter Bruchstein. Die Schadenskarte des Hauses sagt, wie weit eine Stelle von der
 * Bruchkante entfernt ist; Feinzeichnung aus der Putzkachel zerfranst sie. Holz, Stein und Blech teilen sich ein Programm.
 */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { SCHADEN_SPANNE, type Schadenskarte } from './wandschaden.js';

function bild(name: string, farbig = false): THREE.Texture {
  const t = ladeBild(`/material/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (farbig) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function wandmaterial(k: Schadenskarte): { material: THREE.MeshStandardMaterial; entsorge: () => void } {
  const schaden = new THREE.DataTexture(k.daten, k.breite, k.hoehe);
  schaden.wrapS = THREE.RepeatWrapping; schaden.minFilter = THREE.LinearMipmapLinearFilter; schaden.magFilter = THREE.LinearFilter;
  schaden.generateMipmaps = true; schaden.anisotropy = 4; schaden.needsUpdate = true;
  const putz = bild('dorf-putz'), mauer = bild('dorf-mauer', true), relief = bild('dorf-mauer-relief');
  const m = new THREE.MeshStandardMaterial({ roughness: .94 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSchaden: { value: schaden }, uPutz: { value: putz }, uMauer: { value: mauer }, uMauerRelief: { value: relief },
      uAbwicklung: { value: new THREE.Vector2(k.umfang, k.hoch) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLauf;\nvarying vec3 vWandN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLauf = uv; vWandN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
uniform sampler2D uSchaden, uPutz, uMauer, uMauerRelief;
uniform vec2 uAbwicklung;
varying vec2 vLauf;
varying vec3 vWandN;
vec3 altbauNormale = vec3(0., 0., 1.);
float altbauNass = 0., altbauOffen = 1.;`)
      .replace('#include <map_fragment>', /* glsl */`
  {
    vec2 karte = vLauf / uAbwicklung, dx = dFdx(vLauf), dy = dFdy(vLauf);
    float pixel = max(length(dx), length(dy)), nah = 1. - smoothstep(.004, .02, pixel);
    vec4 ort = texture2D(uSchaden, karte);
    vec3 fein = texture2D(uPutz, vLauf / 3.).rgb;
    float fein2 = texture2D(uPutz, vLauf / vec2(.91, .83) + .37).b - .5, grob = texture2D(uPutz, vLauf / 7.3 + .61, 2.).b - .5;
    // Für die Ränder nur weiche Stufen: Einzelne Körner sähen wie Bildfehler aus.
    float zug = texture2D(uPutz, vLauf / 1.3 + .19, 3.).b - .5, zahn = texture2D(uPutz, vLauf / .52 + .71, 2.).b - .5;
    const float SPANNE = ${SCHADEN_SPANNE.toFixed(2)};
    float kante = (ort.r - .5) * SPANNE + zug * 1.1 + zahn * .32;
    vec2 hang = vec2(texture2D(uSchaden, karte + vec2(.09 / uAbwicklung.x, 0.)).r, texture2D(uSchaden, karte + vec2(0., .09 / uAbwicklung.y)).r) - ort.r;
    hang = hang / max(.02, length(hang));
    float w = max(.006, pixel);
    // Der Kalk löst sich zuerst, der Grobputz darunter hält eine Handbreit länger.
    float loch = smoothstep(-w, w, kante), blank = smoothstep(-w, w, kante + .085 + grob * 1.3) * smoothstep(.03, .10, ort.r);
    vec3 kalk = vec3(.500, .425, .312) * (.80 + .40 * ort.a) * (1. + .55 * (fein.b - .5) + .30 * fein2);
    kalk = mix(kalk, kalk * vec3(1.05, .97, .86), smoothstep(.45, .8, ort.a + grob * 2.));
    vec3 grobputz = vec3(.335, .275, .200) * (1. + 1.1 * (fein.b - .5) + .8 * fein2);
    vec3 farbe = mix(kalk, grobputz, blank);
    vec2 n = (fein.rg * 2. - 1.) * mix(.85, 1.4, blank);
    // Die Bruchkanten stehen 6 und 18 mm vor und fangen Licht oder werfen Schatten.
    float lippe = exp(-pow((kante + .085 + grob * 1.3) / .010, 2.)) * .45 * step(.03, ort.r) + exp(-pow(kante / .013, 2.));
    n += hang * lippe * .85 * nah;
    if (loch > .001) {
      vec2 q = vLauf / 2.4;
      vec3 stein = textureGrad(uMauer, q, dx / 2.4, dy / 2.4).rgb, r = textureGrad(uMauerRelief, q, dx / 2.4, dy / 2.4).rgb;
      // In der Nische unter der oberen Kante liegt Schatten.
      float nische = exp(-max(0., kante) / .035) * (.42 + .34 * max(0., -hang.y));
      stein *= 1. - nische;
      altbauOffen = mix(1., (1. - .6 * nische) * mix(.72, 1., r.b), loch);
      farbe = mix(farbe, stein * vec3(.93, .90, .84), loch);
      n = mix(n, (r.rg * 2. - 1.) * 1.1 + hang * lippe * .6, loch);
    }
    float lauf = ort.b * (.75 + 2.5 * fein2);
    farbe *= 1. - .34 * clamp(lauf, 0., 1.);
    // Aufsteigende Feuchte und Spritzschmutz; über der Grenze blüht ein heller Kalkrand aus.
    float nass = smoothstep(.10, .80, ort.g + (fein.b - .5) * 1.3 + fein2 * .7 + grob * 1.2);
    float ausblueh = smoothstep(.04, .15, ort.g) * (1. - smoothstep(.20, .42, ort.g)) * (1. - loch);
    farbe *= 1. + .13 * ausblueh;
    float spritz = (1. - smoothstep(.0, .42, vLauf.y)) * smoothstep(-.03, .05, fein2 + .6 * (fein.b - .5) + .10 * (1. - vLauf.y / .42) - .035);
    farbe = mix(farbe, farbe * vec3(.42, .37, .31), nass);
    farbe = mix(farbe, vec3(.090, .070, .048), .62 * spritz);
    farbe = mix(farbe, vec3(.060, .068, .030), .55 * nass * smoothstep(.005, .05, grob + .035 * (1. - vLauf.y * 3.)));
    diffuseColor.rgb = farbe;
    altbauNormale = vec3(n, 1.);
    altbauNass = nass;
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - .20 * altbauNass;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
  {
    vec3 a = normalize(vWandN), laengs = vec3(-a.z, 0., a.x);
    normal = normalize((viewMatrix * vec4(laengs * altbauNormale.x + vec3(0., altbauNormale.y, 0.) + a, 0.)).xyz);
  }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= altbauOffen;');
  };
  m.customProgramCacheKey = () => 'altbau-wand-1410';
  // `uv` steht im Kopf des Vertexshaders nur, wenn eine Karte gesetzt ist.
  m.defines = { ...m.defines, USE_UV: '' };
  return { material: m, entsorge: () => { m.dispose(); for (const t of [schaden, putz, mauer, relief]) t.dispose(); } };
}

type Stoff = 'holz' | 'stein' | 'blech' | 'tuch';
/** Bauteile mit Ton je Punkt. Die Kacheln schwanken um 0,5, deshalb der doppelte Grundton. */
export function bauteilmaterial(stoff: Stoff): THREE.MeshStandardMaterial {
  const [karte, relief, stark, rauh, metall] = ({ holz: ['dorf-holz', 'dorf-holz-relief', .9, .86, 0], stein: ['dorf-putz', 'dorf-putz', 0, .9, 0],
    blech: ['dorf-blech', 'dorf-putz', .5, .62, .25], tuch: ['dorf-blech', 'dorf-putz', .5, .97, 0] } as const)[stoff];
  const m = new THREE.MeshStandardMaterial({ map: bild(karte), normalMap: bild(relief), vertexColors: true, roughness: rauh, metalness: metall });
  m.normalScale.setScalar(stark); m.color.setScalar(2);
  if (stoff === 'tuch') m.side = THREE.DoubleSide;
  // Putz- und Reliefkacheln tragen im blauen Kanal Höhe oder Helligkeit statt der dritten Normalenrichtung.
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', NORMALE_AUS_RG)
      .replace('#include <map_fragment>', stoff === 'stein' ? 'diffuseColor.rgb *= .5 + 2.6 * (texture2D(map, vMapUv * .8).b - .5) + 1.3 * (texture2D(map, vMapUv * 3.1).b - .5);' : '#include <map_fragment>');
  };
  m.customProgramCacheKey = () => 'altbau-bauteil-1410' + (stoff === 'stein' ? '-stein' : '');
  return m;
}
const NORMALE_AUS_RG = /* glsl */`
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 1.);
  mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
#endif`;

/** `gewoelbt`: Die Pfannen sind gebaut, die Karte liefert nur Korn; sonst trägt die Karte ihre Wölbung. */
export function pfannenmaterial(gewoelbt: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: bild('dorf-dach', true), normalMap: bild(gewoelbt ? 'dorf-putz' : 'dorf-dach-relief'), vertexColors: true, roughness: .9 });
  m.normalScale.setScalar(gewoelbt ? .8 : .9);
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float moos;\nvarying float vMoos;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMoos = moos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMoos;\nfloat altbauMoos = 0.;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
  {
    float korn = texture2D(normalMap, vMapUv * vec2(3.1, 2.3)).b, hell = dot(texture2D(map, vMapUv).rgb, vec3(.3, .5, .2));
    // Es hält sich an der Tropfkante und in der Mulde der Pfanne.
    float kante = 1. - smoothstep(0., .45, fract(vMapUv.y * 6.));
    altbauMoos = smoothstep(.42, .86, vMoos * (.62 + .55 * kante) + (korn - .5) * 2.6 - (hell - .10) * .7);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.040, .044, .016), vec3(.105, .108, .036), clamp(.5 + 3. * (korn - .5), 0., 1.)), altbauMoos * .72);
  }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 1., altbauMoos);')
      .replace('#include <normal_fragment_maps>', NORMALE_AUS_RG);
  };
  m.customProgramCacheKey = () => 'altbau-pfannen-1410';
  return m;
}

/**
 * Scheibe eines alten Kastenfensters. Vorhang und Raum liegen nur im Shader hinter dem Glas, mit richtiger Verschiebung beim
 * Vorbeigehen. Vorne spiegelt die Scheibe: unten die Bäume gegenüber, oben den Himmel, in jeder Scheibe etwas anders gewellt.
 */
export function glasmaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float schein;\nvarying vec3 vScheibe;\nvarying vec3 vMass;\nvarying vec3 vBlick;\nvarying vec3 vGlasN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vScheibe = vec3(uv, schein); vMass = color; vGlasN = normal;
  vBlick = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
varying vec3 vScheibe, vMass, vBlick, vGlasN;
float glasRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1., 0.), vec2(12.9, 78.2)), dot(i + vec2(0., 1.), vec2(12.9, 78.2)), dot(i + 1., vec2(12.9, 78.2)))) * 43758.5);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}`)
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', /* glsl */`
  float glasSpiegel; vec3 glasRichtung;
  {
    vec3 n = normalize(vGlasN), t = vec3(n.z, 0., -n.x), d = normalize(vBlick);
    vec3 innen = vec3(dot(d, t), d.y, max(.12, -dot(d, n)));
    float saat = vMass.z * 37.;
    // Stoff 9 cm hinter dem Glas, seitlich gerafft, unten offener als oben.
    vec2 v = vScheibe.xy + innen.xy / innen.z * .09;
    float weit = vMass.x * (.40 + .16 * fract(saat * 1.7)) * (1. - .22 * smoothstep(.0, 1.1, v.y));
    float rechts = step(0., v.x), innenkante = vMass.x - abs(v.x) + .016 * sin(v.y * 9. + saat);
    float stoff = 1. - smoothstep(weit - .008, weit + .008, innenkante);
    float falte = .5 + .5 * sin(v.x * 88. + 2.4 * sin(v.x * 23. + saat) + .5 * sin(v.y * 3. + saat));
    vec3 leinen = vec3(.40, .355, .275) * (.42 + .58 * falte) * (.75 + .25 * smoothstep(0., .5, v.y)) * (.92 + .16 * glasRauschen(v * vec2(60., 9.)));
    // Der Raum dahinter: Tischkante, Rückwand, an manchen Fenstern eine Kerze.
    vec2 tief = vScheibe.xy + innen.xy / innen.z * .75;
    float wand = glasRauschen(tief * vec2(2.1, 1.6) + saat);
    vec3 raum = vec3(.013, .011, .009) * (.6 + wand);
    float tisch = 1. - smoothstep(.19, .21, tief.y);
    vec2 kerze = tief - vec2((fract(saat) - .3) * .34, .34);
    float glut = exp(-dot(kerze, kerze) * 7.), flamme = exp(-dot(kerze * vec2(75., 26.), kerze * vec2(75., 26.)));
    float wachs = step(abs(kerze.x), .014) * step(kerze.y, -.02) * step(-.13, kerze.y);
    vec3 schein = vec3(1., .46, .13) * (glut * (.10 + .10 * wand) * (1. - .55 * tisch) + .05 * wachs) + vec3(1., .68, .30) * flamme * 1.5;
    diffuseColor.rgb = mix(raum, leinen * .62, stoff);
    totalEmissiveRadiance += vScheibe.z * mix(schein, vec3(1., .50, .19) * .035 * (.5 + .5 * falte) * exp(-dot(kerze, kerze) * 3.), stoff);
    vec2 welle = vec2(glasRauschen(vScheibe.xy * 5. + saat), glasRauschen(vScheibe.xy * 5. + saat + 9.)) - .5;
    glasRichtung = reflect(d, normalize(n + (t * welle.x + vec3(0., welle.y, 0.)) * .045));
    glasSpiegel = .05 + .95 * pow(1. - clamp(-dot(d, n), 0., 1.), 5.);
    // Staub und Wasserflecken auf der Scheibe.
    float staub = glasRauschen(vScheibe.xy * vec2(7., 3.) + saat) * glasRauschen(vScheibe.xy * 31. + saat);
    diffuseColor.rgb += vec3(.085, .080, .066) * staub * (.5 + .5 * smoothstep(.25, .0, vScheibe.y));
  }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  {
    vec3 himmel = vec3(0.);
    #ifdef USE_ENVMAP
      vec3 glasStrahl = normalize((viewMatrix * vec4(glasRichtung, 0.)).xyz);
      himmel = getIBLRadiance(glasStrahl, glasStrahl, .12);
    #endif
    #if NUM_HEMI_LIGHTS > 0
      himmel = max(himmel, .6 * RECIPROCAL_PI * mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-.1, .5, glasRichtung.y)));
    #endif
    float saum = .20 + .13 * glasRauschen(vec2(atan(glasRichtung.x, glasRichtung.z) * 9., 2.)) + .05 * glasRauschen(vec2(atan(glasRichtung.x, glasRichtung.z) * 41., 7.));
    float laub = smoothstep(saum - .04, saum + .04, glasRichtung.y);
    reflectedLight.directSpecular *= .3;
    reflectedLight.indirectSpecular = himmel * glasSpiegel * 2.2 * mix(.30, 1., laub);
  }`);
  };
  m.customProgramCacheKey = () => 'altbau-glas-1410';
  return m;
}
