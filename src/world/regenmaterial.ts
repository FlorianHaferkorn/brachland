/** D1601. Ein Wasserfilm für Standard- und Phong-Materialien.
 * Nur am Übergang trocken/nass wechselt die Programmvariante. */
import * as THREE from 'three';
import { REGENBILD_AN } from '../spiel/region.js';
import { WETTERWERTE, type Wetterzustand } from '../engine/wetter.js';
import { REGENWERTE as R, sichtbaresWasser, stoffnaesse, type Regenstoff } from '../engine/regenbild.js';
import { REGENHIMMEL, SPIEGELHIMMEL } from './regenlicht.js';
import type { Regenschutz } from './regenschutz.js';

type Flaeche = Regenstoff | 'haus' | 'baum' | 'gras';
const arten = Object.keys(R.stoffe) as Regenstoff[];
const stoff = (art: Regenstoff) => 'uFilm[' + arten.indexOf(art) + ']';
const u = {
  uFilm: { value: arten.map(() => new THREE.Vector3()) },
  uRegenhimmel: { value: REGENHIMMEL },
  uRegenZenit: { value: SPIEGELHIMMEL.zenit }, uRegenHorizont: { value: SPIEGELHIMMEL.horizont },
  uRegenzeit: { value: 0 }, uSchauer: { value: 0 }, uFuellung: { value: 0 },
  uSchutzkarte: { value: null as THREE.Texture | null }, uSchutzort: { value: new THREE.Vector3() },
  uMulden: { value: null as THREE.Texture | null }, uMuldenort: { value: new THREE.Vector3() },
};
const materialien = new Set<WeakRef<THREE.Material>>();
const gebunden = new WeakSet<THREE.Material>();
let nass = false, boden = 0;

/** Der Wetterlauf liefert diskrete Lichttakte. Nur die Anzeige glätten.
 * Ohne Ortswetter (Lehrweg, feste Kämpfe) gilt sofort das alte Programm. */
export function setzeRegenmaterial(w: Readonly<Wetterzustand> | undefined, schutz: Regenschutz, dt: number) {
  const misch = w ? -Math.expm1(-dt/.45) : 1;
  boden += (sichtbaresWasser(w)-boden)*misch;
  const rate = Math.min(1, (w?.regenMmH ?? 0)/WETTERWERTE.lagen.landregen.regenMmH);
  u.uSchauer.value += (rate-u.uSchauer.value)*misch;
  const aktiv = boden>1e-5 || u.uSchauer.value>1e-5;
  if (aktiv !== nass) {
    nass = aktiv;
    for (const ref of materialien) {
      const m = ref.deref();
      if (m) m.needsUpdate = true;
      else materialien.delete(ref);
    }
  }
  if (!nass) return false;
  u.uSchutzkarte.value = schutz.karte;
  u.uSchutzort.value = schutz.rahmen;
  u.uMulden.value = schutz.mulden;
  u.uMuldenort.value = schutz.ausschnitt;
  u.uRegenzeit.value += dt;
  u.uFuellung.value = THREE.MathUtils.smoothstep(boden, R.mulde.abNaesse, 1);
  for (let i=0; i<arten.length; i++) {
    const art = arten[i], s = R.stoffe[art];
    u.uFilm.value[i].set(s.poren, s.film, stoffnaesse(art, boden, u.uSchauer.value));
  }
  return true;
}

const film = /* glsl */ `
  uniform vec3 uFilm[${arten.length}];
  centroid varying vec2 vRegen;
`;
const schirm = /* glsl */ `
  uniform sampler2D uSchutzkarte;
  uniform vec3 uSchutzort;
  float freierRegen(vec3 p, float unterKrone) {
    vec2 d = (p.xz-uSchutzort.xy)*uSchutzort.z;
    float nah = 1.-smoothstep(.40,.50,max(abs(d.x),abs(d.y)));
    if (nah <= 0.) return 1.;
    vec3 k = texture2D(uSchutzkarte,d+.5).rgb;
    float dach = k.g * smoothstep(.08,.38,k.r/max(.0001,k.g)-p.y);
    return (1.-${R.dachschutz}*dach*nah)*(1.-${R.kronenschutz}*k.b*nah*unterKrone);
  }
`;
const wasserfilm = /* glsl */ `
  uniform vec3 uRegenhimmel, uRegenZenit, uRegenHorizont;
  uniform float uRegenzeit, uSchauer, uFuellung;
  // x: Eindunklung durch Porenwasser, y: geglätteter Anteil der Rauheit.
  vec2 wasserfilm(vec3 s, float frei, inout vec3 farbe) {
    vec2 wirkung = s.xy * (s.z * frei);
    farbe *= 1.-wirkung.x;
    return wirkung;
  }
`;
const mulde = /* glsl */ `
  // Effektiver Rückhalt in m. Kleines Einzugsgebiet, gesättigte Spur.
  // Nur die optische Grenzfläche wird waagerecht, das Netz bleibt fest.
  float regenTiefe = min(vRegen.y, ${R.mulde.tiefeM}) * uFuellung * vRegen.x;
  float regenSaum = smoothstep(0., ${R.mulde.saumM}, regenTiefe);
  float spiegel = smoothstep(${R.mulde.saumM}, ${2*R.mulde.saumM}, regenTiefe);
  diffuseColor.rgb *= 1. - .27 * regenSaum;
  if (spiegel > 0.) {
    vec2 ort = regenOrt.xz * 2.5;
    vec2 wurf = fract(sin(vec2(dot(floor(ort),vec2(23.1,17.2)),dot(floor(ort),vec2(7.7,11.3))))*437.31);
    vec2 delta = fract(ort)-(.32+.36*wurf);
    float radius = length(delta);
    float alter = fract(uRegenzeit*${2.5*R.mulde.ringTempoMs}+wurf.y);
    float phase = radius-alter;
    float ring = sin(phase*95.)*(1.-smoothstep(.01,.08,abs(phase)))
      * (1.-smoothstep(.13,.31,alter))*smoothstep(0.,.04,alter)*uSchauer;
    vec2 wellen = .11*ring*delta/max(.01,radius);
    vec3 lot = mat3(viewMatrix)*normalize(vec3(wellen.x,1.,wellen.y));
    normal = normalize(mix(normal,lot,spiegel));
    roughnessFactor = mix(roughnessFactor,.085,spiegel);
  }
`;

function stoffwahl(art: Flaeche) {
  if (art==='haus') return `regenRolle < .5 ? ${stoff('putz')} :
    regenRolle < 1.5 ? ${stoff('holz')} : regenRolle < 2.5 ? ${stoff('dach')} :
    abs(regenRolle-3.72)<.02 ? ${stoff('metall')} : regenRolle<3.75 ? ${stoff('fels')} :
    abs(regenRolle-5.)<.1 ? ${stoff('glas')} : regenRolle>6.5 ? ${stoff('blatt')} : ${stoff('holz')}`;
  if (art==='erde') return `mix(${stoff('fels')},${stoff('erde')},smoothstep(.65,.9,vWeltNormal.y))`;
  if (art==='weg') return `mix(${stoff('strasse')},${stoff('weg')},smoothstep(.0,.4,vBelag.x))`;
  if (art==='baum') return `mix(${stoff('rinde')},${stoff('blatt')},laubmaske)`;
  return stoff(art==='gras' ? 'blatt' : art);
}

type Programm = Parameters<THREE.Material['onBeforeCompile']>[0];
function ergaenzeFilm(sh: Programm, art: Flaeche) {
  const haus = art==='haus', gras = art==='gras', baum = art==='baum', laub = art==='blatt';
  const boden = art==='erde' || art==='weg' || art==='strasse';
  const pflanze = gras || baum || laub;
  const phong = sh.fragmentShader.includes('#include <lights_phong_fragment>');
  const tiefe = !phong && !sh.fragmentShader.includes('#include <lights_physical_fragment>');
  // Die Perlen sitzen auf der Pflanze und folgen dem Wind.
  const perlen = pflanze && !tiefe ? 'varying vec3 vPerlenort;\n' : '';
  const licht = phong ? '#include <lights_phong_fragment>' : '#include <lights_physical_fragment>';
  // Am Boden sind alle Fragment-Sampler belegt. Schutz und Rückhalt daher
  // an den Gitterpunkten lesen, beide Netze haben dieselben Weltkoordinaten.
  const rolle = haus ? 'varying float regenRolle;\n' : '';
  const deklariere = haus && !sh.vertexShader.includes('attribute float rolle;');
  const kopf = film + perlen + rolle + (deklariere ? 'attribute float rolle;\n' : '') + (haus ? '' : schirm)
    + (boden ? 'uniform sampler2D uMulden; uniform vec3 uMuldenort;\n' : '');
  sh.vertexShader = kopf + sh.vertexShader.replace('#include <project_vertex>', /* glsl */ `
    ${haus ? 'regenRolle = rolle; vRegen = vec2(1.,0.);' : `
    vec4 regenP = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      regenP = instanceMatrix * regenP;
    #endif
    regenP = modelMatrix * regenP;
    float unterKrone = ${laub ? '0.' : '1.'};
    ${baum ? `#ifdef USE_COLOR_ALPHA
      unterKrone = 1.-color.a;
    #endif` : ''}
    vRegen = vec2(freierRegen(regenP.xyz,unterKrone),0.);`}
    ${boden ? `
    vec2 regenUv = (regenP.xz-uMuldenort.xy)*uMuldenort.z;
    float regenRand = max(abs(regenUv.x),abs(regenUv.y));
    if (regenRand < .5) vRegen.y = texture2D(uMulden,regenUv+.5).r * (1.-smoothstep(.36,.5,regenRand));` : ''}
    ${perlen ? (gras ? 'vPerlenort = vec3(ort.x + position.x * breite, y * hoehe, ort.y);' : 'vPerlenort = position;') : ''}
    ${gras ? `
    // Zusatzlast biegt um den feststehenden Fuß. Rotation in Biegerichtung.
    float knick = ${R.halmNeigungRad} * ${stoff('blatt')}.z * vRegen.x * y;
    // Bis 0,12 rad genügt die Kleinwinkelnäherung 2. Ordnung.
    float cosMinusEins = -.5*knick*knick;
    vec2 richtungKnick = biege / max(length(biege),.0001);
    float auslageKnick = length(biege)*hoehe;
    float hochKnick = y*hoehe*(1.-.25*length(biege));
    transformed.xz += richtungKnick * (hochKnick*knick+auslageKnick*cosMinusEins);
    transformed.y += hochKnick*cosMinusEins-auslageKnick*knick;` : ''}
    ${baum || laub ? `
    #ifdef USE_INSTANCING
      float blattLast = ${stoff('blatt')}.z * vRegen.x;
      ${baum ? `#ifdef USE_COLOR_ALPHA
        blattLast *= color.a * clamp(aWind,0.,1.);
      #else
        blattLast = 0.;
      #endif` : 'blattLast *= uv.y;'}
      transformed.y -= ${R.blattSenkungM} * blattLast / max(.001,length(instanceMatrix[1].xyz));
    #endif` : ''}
    #include <project_vertex>`);
  if (tiefe) return;
  sh.fragmentShader = film + perlen + rolle + (haus ? schirm : '') + wasserfilm + sh.fragmentShader
    .replace(licht, /* glsl */ `
      vec3 regenOrt = cameraPosition - vViewPosition * mat3(viewMatrix);
      float regenFrei = ${haus ? 'freierRegen(regenOrt,1.)' : 'vRegen.x'};
      vec2 regenFilm = wasserfilm(${stoffwahl(art)}, regenFrei, diffuseColor.rgb);
      ${phong ? '' : 'roughnessFactor *= 1.-regenFilm.y;'}
      ${boden ? mulde : ''}
      ${licht}
      ${phong ? 'material.specularShininess /= max(.05,1.-regenFilm.y);' : ''}`)
    .replace('#include <opaque_fragment>', /* glsl */ `
      // Fresnel-Schlick für Luft/Wasser (n≈1,33). Der raue Film spiegelt
      // nur einen Teil des diffusen Himmels, die Pfütze die ganze Halbkugel.
      float streif = 1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
      float fresnelNass = .02+.98*streif*streif*streif*streif*streif;
      float glattNass = ${boden ? 'mix(.32*regenFilm.y,1.,spiegel)' : '.32*regenFilm.y'};
      ${pflanze ? `
      float nahNass = 1.-smoothstep(${(R.perlenBisM*.5).toFixed(2)},${R.perlenBisM.toFixed(2)},length(vViewPosition));
      if (nahNass>0.) {
        vec3 perle = fract(vPerlenort*49.+.32*sin(vPerlenort.zxy*175.))-.5;
        float punkt = 1.-smoothstep(.085,.18,length(perle));
        glattNass = mix(glattNass,1.,punkt*nahNass*regenFilm.y${baum ? '*laubmaske' : ''});
        fresnelNass = mix(fresnelNass,1.,punkt*nahNass${baum ? '*laubmaske' : ''});
      }` : ''}
      vec3 regenLicht = uRegenhimmel;
      ${boden ? `if (spiegel>0.) {
        vec3 strahl = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        regenLicht = mix(regenLicht,mix(uRegenHorizont,uRegenZenit,clamp(strahl.y,0.,1.)),spiegel);
      }` : ''}
      outgoingLight = mix(outgoingLight,regenLicht,glattNass*fresnelNass);
      #include <opaque_fragment>`);
}

/** Nach den vorhandenen Hooks binden. Auch der alte Programmschlüssel
 * muss trocken erhalten bleiben, einschließlich des three-Standardwertes. */
export function mitRegenfilm<T extends THREE.Material>(m: T, art: Flaeche, an = REGENBILD_AN): T {
  if (!an || gebunden.has(m)) return m;
  gebunden.add(m);
  materialien.add(new WeakRef(m));
  const davor = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => nass ? schluessel+'-regen-'+art : schluessel;
  m.onBeforeCompile = (sh, gl) => {
    davor.call(m, sh, gl);
    // three.js merkt sich Programme je Schlüssel, die Uniform-Tabelle
    // aber je Material. Auch beim Rückwechsel ein bereits kompiliertes
    // Regenprogramm versorgen. Trocken werden diese Werte nicht gelesen.
    Object.assign(sh.uniforms, u);
    if (nass) ergaenzeFilm(sh, art);
  };
  return m;
}
