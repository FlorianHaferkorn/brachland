/** D1666. Ein Wasserfilm für Standard- und Phong-Materialien.
 * Nur am Übergang trocken/nass wechselt die Programmvariante. */
import * as THREE from 'three';
import { REGENBILD_AN, schalterAn } from '../spiel/region.js';
import { WETTERWERTE, type Wetterzustand } from '../engine/wetter.js';
import { REGENWERTE as R, WASSER_F0, laufhoehe, schlagregenneigung, sichtbaresWasser, stoffnaesse, strassenvorratM, type Regenstoff } from '../engine/regenbild.js';
import { FELDWEG_SPURVERSATZ_GLSL } from './feldwegrelief.js';
import type { WasserReflexProbe } from './bandmaterial.js';
import { REGENDECKE, REGENHIMMEL, SPIEGELHIMMEL } from './regenlicht.js';
import type { Regenschutz } from './regenschutz.js';

type Flaeche = Regenstoff | 'haus' | 'baum' | 'gras' | 'wiese' | 'laubkarte';
const arten = Object.keys(R.stoffe) as Regenstoff[];
const stoff = (art: Regenstoff) => 'uFilm[' + arten.indexOf(art) + ']';
export const SPIEGELMATERIAL = new WeakSet<THREE.Material>();
export const PFUETZENPROBE: WasserReflexProbe = {
  karte: { value: null }, mitte: { value: new THREE.Vector3() }, bereit: { value: 0 },
};
const u = {
  uOrtsbild: PFUETZENPROBE.karte, uSpiegelort: PFUETZENPROBE.mitte, uAufnahme: PFUETZENPROBE.bereit,
  uLauf: { value: 0 }, uFallneigung: { value: new THREE.Vector2() }, uRegendecke: REGENDECKE,
  uFilm: { value: arten.map(() => new THREE.Vector3()) },
  uRegenhimmel: { value: REGENHIMMEL },
  uRegenZenit: { value: SPIEGELHIMMEL.zenit }, uRegenHorizont: { value: SPIEGELHIMMEL.horizont },
  uRegenzeit: { value: 0 }, uSchauer: { value: 0 }, uFuellung: { value: 0 },
  uStrassenvorrat: { value: 0 },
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
  u.uLauf.value += (laufhoehe(w?.regenMmH ?? 0, 1)-u.uLauf.value)*misch;
  u.uFallneigung.value.set(schlagregenneigung(w?.windX ?? 0), schlagregenneigung(w?.windZ ?? 0));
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
  u.uStrassenvorrat.value = strassenvorratM(boden);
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
  uniform float uRegenzeit, uSchauer, uFuellung, uRegendecke;
  // x: Eindunklung durch Porenwasser, y: geglätteter Anteil der Rauheit.
  vec2 wasserfilm(vec3 s, float frei, inout vec3 farbe) {
    vec2 wirkung = s.xy * (s.z * frei);
    farbe *= 1.-wirkung.x;
    return wirkung;
  }
`;

// Keine periodische Kante am Zellrand. Die Welle klingt innerhalb des
// Abstands vom Auftreffpunkt zur nächsten Zellgrenze aus. Längen in m.
const wasserort = /* glsl */ `
  float regenKorn(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float regenFleck(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(regenKorn(i),regenKorn(i+vec2(1,0)),f.x),
               mix(regenKorn(i+vec2(0,1)),regenKorn(i+vec2(1)),f.x),f.y);
  }
`;
/** D1755, `?wandregen=1`. Putz saugt: Nass wird er dunkel, sein rauer Film spiegelt kaum. Nur schmale Rinnsale tragen
 * genug Wasser für einen Glanz. Vorher spiegelte die ganze Laufbahn unter einer Fensterbank den Himmel wie helle Farbe. */
const WANDREGEN_AN = schalterAn('wandregen');
const ringe = (natur: boolean) => /* glsl */ `
  ${natur ? 'vec3' : 'vec2'} tropfenring(vec2 p) {
    vec2 zelle = floor(p/.42);
    vec2 wurf = vec2(regenKorn(zelle),regenKorn(zelle+21.7));
    vec2 d = p - .42*(zelle+.32+.36*wurf);
    float r = length(d);
    float front = fract(uRegenzeit*${R.mulde.ringTempoMs}/.16+regenKorn(zelle-13.2))*.16;
    float phase = r-front;
    float amplitude = smoothstep(0.,.019,front)*(1.-smoothstep(.06,.13,front))
      * (1.-smoothstep(.008,.045,abs(phase))) * (1.-smoothstep(.10,.133,r));
    ${natur ? `
    // Krone und Welle gehören zum selben Einschlag. Der helle Rand
    // läuft mit der Front und fällt beim Aufbau des ersten Rings ein.
    const float kronenweg = ${(R.mulde.ringTempoMs*R.mulde.kroneS).toFixed(6)};
    float krone = smoothstep(0.,.20*kronenweg,front) * (1.-smoothstep(.25*kronenweg,kronenweg,front))
      * (1.-smoothstep(0.,.65*kronenweg,abs(phase)));
    return vec3(d/max(.002,r) * (amplitude*sin(phase*215.)), krone);`
    : 'return d/max(.002,r) * (.105*amplitude*sin(phase*215.));'}
  }
`;

/** Derselbe Regen und dieselbe Ringfront wie auf der Straße. Im Bach
 * liefert der Aufrufer die mit dem Wasser wandernden Koordinaten. */
export function bindeTropfenringe(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uRegenzeit = u.uRegenzeit;
  shader.uniforms.uSchauer = u.uSchauer;
  shader.fragmentShader = 'uniform float uRegenzeit, uSchauer;\n' + wasserort + ringe(false) + shader.fragmentShader;
}

const muldenkarte = 'uniform sampler2D uMulden; uniform vec3 uMuldenort;\n';
const ortsbild = /* glsl */ `
  uniform samplerCube uOrtsbild;
  uniform vec3 uSpiegelort;
  uniform float uAufnahme, uLauf;
  // Vier bilineare Abfragen über Zellgrenzen hinweg. Der Kern glättet
  // die Sattelkante, auch wenn dort kein Vertex des Weges liegt.
  vec4 regenProfil(vec2 p) {
    vec2 d = (p-uMuldenort.xy)*uMuldenort.z;
    float rand = max(abs(d.x),abs(d.y));
    if (rand >= .5) return vec4(0.);
    vec2 a = vec2(.29)/vec2(textureSize(uMulden,0));
    vec2 uv = d+.5;
    return .25*(1.-smoothstep(.36,.5,rand)) *
      (texture2D(uMulden,uv+a)+texture2D(uMulden,uv-a)
       +texture2D(uMulden,uv+vec2(a.x,-a.y))+texture2D(uMulden,uv+vec2(-a.x,a.y)));
  }
`;

// Nur tatsächlich gebundene Reliefanteile aus dem vorigen Material-Hook.
// Im Wegband kennzeichnet Schicht -1 alle anderen Beläge, im vermessenen
// Querschnitt trennt die Rolle die Fahrbahn von Bord und Zufahrt.
function asphaltprofil(art: Flaeche, quelle: string) {
  const band = art==='weg' && quelle.includes('varying float vBruchschicht;');
  if (!band && !(art==='strasse' && quelle.includes('varying vec4 vQuerprofil;'))) return;
  const hoehen = [
    quelle.includes('vec3 strassenbruch =') && 'strassenbruch.y',
    quelle.includes('float fahrbahnRelief =') && 'fahrbahnRelief',
    quelle.includes('float substratHoehe =') && 'substratHoehe',
  ].filter(Boolean);
  if (!hoehen.length) return;
  const a = R.asphalt;
  return /* glsl */ `
    float asphaltNass = ${band ? 'step(-.5,vBruchschicht)' : 'asphalt'};
    float deckhoehe = ${hoehen.join(' + ')};
    // Steigung des Bruchs in m/m, unabhängig von Blick und Scan-Normalen.
    // Die ungestörte Normale trägt das Gefälle der Straße bzw. Lochwand.
    vec3 querX = vec3(dFdx(regenXZ),dFdx(deckhoehe));
    vec3 querY = vec3(dFdy(regenXZ),dFdy(deckhoehe));
    vec3 gradient = cross(querX,querY);
    float steilQ = dot(gradient.xy,gradient.xy)/max(1.e-16,gradient.z*gradient.z);
    vec3 lotStrasse = nonPerturbedNormal*mat3(viewMatrix);
    float hangStrasse = length(lotStrasse.xz)/max(.001,lotStrasse.y);
    ${band ? 'if (vRegen.y > -.5) steilQ = hangStrasse*hangStrasse;' : ''}
    float bruchflanke = asphaltNass * smoothstep(${(a.neigungAb**2).toFixed(7)},${(a.neigungVoll**2).toFixed(7)},steilQ);
    roughnessFactor = mix(roughnessFactor,max(roughnessFactor,${a.bruchrauheit}),bruchflanke*regenFilm.y);
    float bruchkorn = 0.;
    vec3 spiegelLot = normal;
  `;
}

function mulde(weg: boolean, profil: boolean, erde: boolean, asphalt?: string) {
  return /* glsl */ `
  vec2 regenXZ = regenOrt.xz;
  float regenPixel = length(fwidth(regenXZ));
  ${asphalt ?? ''}
  ${weg ? `
    // Die Längsrichtung aus dem Band folgt der Kurve, quer dazu ruht
    // der Spiegel. Ableitungen in Bildschirmkoordinaten zurückdrehen.
    vec2 achseNass = dFdx(regenXZ)*dFdy(vBand.x)-dFdy(regenXZ)*dFdx(vBand.x);
    achseNass /= max(1.e-10,length(achseNass));
  ` : ''}
  float regenSaum = 0., spiegel = 0.;
  float regenTiefe = 0.;
  ${weg || erde ? 'float aufschlagNass = 0.;' : ''}
  vec2 regenHang = vec2(0.);
  float regenAbstand = max(abs(regenXZ.x-cameraPosition.x),abs(regenXZ.y-cameraPosition.z));
  if (regenAbstand < 22.) {
    float bucht = regenFleck(regenXZ*1.63)-.5;
    float kies = (regenFleck(regenXZ*13.)-.5)*(1.-smoothstep(.02,.13,regenPixel));
    ${erde ? 'float stau = vRegen.y;' : `
    vec4 profilNass = regenProfil(regenXZ+vec2(.12*bucht,.07*kies)${asphalt ? '*(1.-asphaltNass)' : ''});
    float stau = profilNass.r;
    ${weg ? `
    // Querkoordinate und Radmitte wie im Feldwegrelief. Die längs
    // offene Spur führt Wasser auch zwischen den geschlossenen Mulden.
    vec2 ort = regenXZ;
    float halbNass = ${profil ? 'vPfadprofil.x' : '1.4'};
    float querNass = vBand.x*halbNass + ${FELDWEG_SPURVERSATZ_GLSL};
    float radNass = abs(abs(querNass)-min(.73,.52*halbNass));
    float breiteNass = ${R.mulde.laufbreiteM}*.5 + .18*bucht + .055*kies;
    float radlaufNass = (1.-smoothstep(breiteNass*.52,breiteNass+.14,radNass))
      * smoothstep(.34,.52,vBelag.x) * smoothstep(.001,.022,profilNass.g);
    regenHang = achseNass * dot(achseNass,profilNass.ba);
    float zufluss = uLauf * pow(max(${R.mulde.mindestGefaelle},length(regenHang)),-.3);
    regenTiefe = min(zufluss,profilNass.g)*radlaufNass;
    regenHang *= smoothstep(0.,max(.0001,stau),regenTiefe);
    ` : ''}
    `}
    // Schlicksaum und Kiesinseln. Tiefen sind optisch, keine zusätzliche
    // Kollisionsfläche über dem Terrain. Am trockenen Hang kein Wasser.
    regenTiefe = max(regenTiefe,min(stau,${R.mulde.tiefeM})*uFuellung)*vRegen.x;
    regenTiefe *= 1.+.42*bucht+.35*kies;
    ${asphalt ? `
    // Am Asphalt streut das vorhandene Korn nur den Glanz. Der Spiegel
    // schneidet die ruhende Oberfläche auf Höhe des sinkenden Pegels.
    if (asphaltNass > .5) {
      bruchkorn = smoothstep(-.12,.25,kies+.5*bucht);
      float vorrat = uStrassenvorrat*vRegen.x;
      // Für reine Materialsenken sind Sohle und tiefste Auslaufstelle
      // nur lokal abschätzbar. Absenkung ab Deckenhöhe in m, zusätzlich
      // begrenzt durch den Höhenverlust bis zur talseitigen Lippe.
      float senkung = max(${R.mulde.tiefeM}-vorrat,${R.asphalt.auslaufM}*hangStrasse);
      float wasserstand = stau-deckhoehe-senkung;
      ${weg ? 'if (vRegen.y > -.5) wasserstand = vRegen.y;' : ''}
      regenTiefe = clamp(wasserstand,0.,vorrat)*(1.-smoothstep(18.,22.,regenAbstand));
      regenHang = vec2(0.);
    }` : ''}
    regenSaum = smoothstep(0.,${R.mulde.saumM}*.32,regenTiefe);
    spiegel = smoothstep(${R.mulde.saumM}*.13,${R.mulde.saumM}*.62,regenTiefe);
    ${weg || erde ? `
    // Höhe über dem Kies statt über dem mittleren Wegbett. Im Saum
    // ragen einzelne nasse Steine heraus, in tiefem Wasser keine.
    float kornNass = smoothstep(.04,.37,kies);
    float ueberKies = regenTiefe - ${R.mulde.kieshoeheM}*kornNass;
    float wasserhaut = smoothstep(${R.mulde.saumM}*.11,${R.mulde.saumM}*.34,ueberKies);
    spiegel = mix(spiegel,wasserhaut,naturboden);
    float uferKies = naturboden*regenSaum*(1.-spiegel);
    roughnessFactor *= 1.-.36*uferKies*kornNass;
    diffuseColor.rgb *= 1.-.33*regenSaum+uferKies*(.56*kornNass-.09);
    ` : 'diffuseColor.rgb *= 1.-.33*regenSaum;'}
    ${weg ? 'diffuseColor.a = mix(diffuseColor.a,1.,spiegel);' : ''}
    if (spiegel > 0.) {
      ${weg || erde ? `
      vec3 ringpaar = tropfenring(regenXZ)+tropfenring(regenXZ.yx+vec2(.18,.22)).yxz;
      float aufloesungNass = uSchauer * (1.-smoothstep(.018,.075,regenPixel));
      vec2 wellen = ringpaar.xy * mix(.105,${R.mulde.ringSteigung.toFixed(5)},naturboden) * aufloesungNass;
      aufschlagNass = min(1.,ringpaar.z) * aufloesungNass * naturboden * spiegel;
      ` : `
      vec2 wellen = (tropfenring(regenXZ)+tropfenring(regenXZ.yx+vec2(.18,.22)).yx)
        * uSchauer * (1.-smoothstep(.018,.075,regenPixel));`}
      ${asphalt ? 'wellen *= mix(1.,spiegel*vRegen.x,asphaltNass);' : ''}
      vec2 steigung = wellen - regenHang;
      vec3 lot = mat3(viewMatrix)*normalize(vec3(steigung.x,1.,steigung.y));
      normal = normalize(mix(normal,lot,spiegel));
      ${asphalt ? `
      // Die Deckung im Uferpixel darf den Himmelsstrahl nicht entlang
      // der steilen Wand drehen. Das Wasser spiegelt bis zum Rand im Lot.
      spiegelLot = mix(normal,lot,asphaltNass);` : ''}
      roughnessFactor = mix(roughnessFactor,.085,spiegel);
    }
  }
`;
}

function stoffwahl(art: Flaeche) {
  if (art==='haus') return `regenRolle < .5 ? ${stoff('putz')} :
    regenRolle < 1.5 ? ${stoff('holz')} : regenRolle < 2.5 ? ${stoff('dach')} :
    abs(regenRolle-3.72)<.02 ? ${stoff('metall')} : regenRolle<3.75 ? ${stoff('fels')} :
    abs(regenRolle-5.)<.1 ? ${stoff('glas')} : regenRolle>6.5 ? ${stoff('blatt')} : ${stoff('holz')}`;
  if (art==='erde') return `mix(${stoff('fels')},${stoff('erde')},naturboden)`;
  if (art==='weg') return `mix(${stoff('strasse')},${stoff('weg')},naturboden)`;
  if (art==='baum') return `mix(${stoff('rinde')},${stoff('blatt')},laubmaske)`;
  return stoff(art==='gras' || art==='wiese' || art==='laubkarte' ? 'blatt' : art);
}

// Die lokale Belichtung verstärkt nur den diffusen Anteil. Bestehende
// Neigung zur Halbkugel und Verdeckung bleiben im Lichtterm erhalten.
function aufhellung(art: Flaeche) {
  const faktor = R.aufhellung;
  const licht = (wert: number, maske: string) =>
    `reflectedLight.indirectDiffuse *= 1. + uRegendecke * ${(wert-1).toFixed(4)} * ${maske};`;
  switch (art) {
    case 'wiese': return licht(faktor.wiese, 'vRegen.x');
    case 'gras': return licht(faktor.wiese, 'vRegen.x') + /* glsl */ `
      // Nur den diffusen Himmelsanteil am Gras verschieben. Gleiche
      // Leuchtdichte je Halm, die Farbverhältnisse zwischen den Horsten
      // bleiben erhalten. Die Schutzkarte dämpft auch dieses Licht.
      vec3 halmLicht = reflectedLight.indirectDiffuse;
      vec3 halmHimmel = halmLicht * vec3(${R.grashimmel.rotZuGruen.toFixed(5)},1.,${R.grashimmel.blauZuGruen.toFixed(5)});
      const vec3 hellHalm = vec3(.2126,.7152,.0722);
      halmHimmel *= dot(halmLicht,hellHalm)/max(1.e-8,dot(halmHimmel,hellHalm));
      reflectedLight.indirectDiffuse = mix(halmLicht,halmHimmel,uRegendecke*vRegen.x);`;
    case 'erde': return licht(faktor.boden, 'naturboden * vRegen.x');
    case 'weg': return licht(faktor.weg, 'naturboden * vRegen.x');
    case 'haus': return licht(faktor.wand, '(wandNass && !scheibe ? 1. : 0.)');
    default: return '';
  }
}

type Programm = Parameters<THREE.Material['onBeforeCompile']>[0];
function ergaenzeFilm(sh: Programm, art: Flaeche) {
  const haus = art==='haus', gras = art==='gras', baum = art==='baum', laub = art==='blatt';
  const wiese = gras || art==='wiese';
  const boden = art==='erde' || art==='weg' || art==='strasse';
  const fahrbahn = art==='weg' || art==='strasse';
  const karte = art==='laubkarte';
  const pflanze = wiese || baum || laub || karte;
  const phong = sh.fragmentShader.includes('#include <lights_phong_fragment>');
  const tiefe = !phong && !sh.fragmentShader.includes('#include <lights_physical_fragment>');
  const asphalt = asphaltprofil(art,sh.fragmentShader);
  const loch = art==='weg' && asphalt;
  const vorrat = 'uniform float uStrassenvorrat;\n';
  // Die Perlen sitzen auf der Pflanze und folgen dem Wind.
  const perlen = pflanze && !tiefe ? 'varying vec3 vPerlenort;\n' : '';
  const licht = phong ? '#include <lights_phong_fragment>' : '#include <lights_physical_fragment>';
  // Gelände belegt bereits alle Fragment-Sampler. Die Wegbänder
  // haben dagegen Platz für die Muldenkarte und den Szenenwürfel.
  const bodenbild = art==='erde' ? 'varying vec3 vMuldenbild;\n' : '';
  const rolle = haus ? 'varying float regenRolle;\n' : '';
  const deklariere = haus && !sh.vertexShader.includes('attribute float rolle;');
  const kopf = film + perlen + rolle + (deklariere ? 'attribute float rolle;\n' : '') + (haus ? '' : schirm)
    + (loch ? vorrat+'attribute vec2 bruchpegel;\n' : '')
    + (haus && !sh.vertexShader.includes('attribute vec2 zustand;') ? 'attribute vec2 zustand;\n' : '')
    + (art==='erde' ? bodenbild+muldenkarte+ortsbild : '');
  // Der Fernbaum ersetzt project_vertex und richtet seine ganze Krone
  // zur Kamera aus. Keine Verformung der gebackenen Silhouette.
  if (karte) {
    sh.vertexShader = film + perlen + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  vRegen = vec2(1.,0.); vPerlenort = position;');
  } else sh.vertexShader = kopf + sh.vertexShader.replace('#include <project_vertex>', /* glsl */ `
    ${haus ? 'regenRolle = rolle; vRegen = vec2(1.,zustand.y);' : `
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
    ${loch ? `
    // Abstand zum gemeinsamen Spiegel vorzeichenrichtig bis über die
    // Lippe interpolieren. -1 m kennzeichnet das ungeschnittene Band.
    vRegen.y = bruchpegel.x > 0.
      ? min(.001*(bruchpegel.x-1.),uStrassenvorrat)-.001*bruchpegel.y : -1.;` : ''}
    ${art==='erde' ? `
    vRegen.y = regenProfil(regenP.xz).r;
    // Gelände hat keinen freien Fragment-Sampler mehr. Grobe Silhouette
    // an den Gitterpunkten, auf dem Weg selbst pro Bildpunkt mit Ringen.
    vMuldenbild = vec3(-1.);
    vec3 regenBlick = regenP.xyz-cameraPosition;
    if (uAufnahme>.5 && dot(regenBlick.xz,regenBlick.xz)<28.*28.) {
      vec3 strahlNass = reflect(normalize(regenBlick),vec3(0.,1.,0.));
      vMuldenbild = textureLod(uOrtsbild,strahlNass*18.+(regenP.xyz-uSpiegelort),0.).rgb;
    }` : ''}
    ${perlen ? (gras ? 'vPerlenort = vec3(ort.x + position.x * breite, y * hoehe, ort.y);' : 'vPerlenort = position;') : ''}
    ${gras ? `
    // Zusatzlast biegt um den feststehenden Fuß. Rotation in Biegerichtung.
    float knick = ${R.halmNeigungRad} * ${stoff('blatt')}.z * vRegen.x * y;
    float cosMinusEins = cos(knick)-1.;
    float sinKnick = sin(knick);
    vec2 richtungKnick = biege / max(length(biege),.0001);
    float auslageKnick = length(biege)*hoehe;
    float hochKnick = y*hoehe*(1.-.25*length(biege));
    transformed.xz += richtungKnick * (hochKnick*sinKnick+auslageKnick*cosMinusEins);
    transformed.y += hochKnick*cosMinusEins-auslageKnick*sinKnick;` : ''}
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
  const pfad = sh.fragmentShader.includes('varying vec3 vPfadprofil;');
  sh.fragmentShader = film + perlen + rolle + bodenbild + (haus ? schirm+'uniform vec2 uFallneigung;\n' : '')
    + wasserfilm + (boden || haus ? wasserort : '') + (boden ? ringe(art!=='strasse') : '')
    + (fahrbahn ? muldenkarte+ortsbild : '') + (asphalt ? vorrat : '') + sh.fragmentShader
    .replace(licht, /* glsl */ `
      vec3 regenOrt = cameraPosition - vViewPosition * mat3(viewMatrix);
      float regenFrei = ${haus ? 'freierRegen(regenOrt,1.)' : 'vRegen.x'};
      ${haus ? `
      // Die Verschiebung bis zum Dach ergibt sich aus der Fallhöhe
      // in m und dem Verhältnis von Wind- zu Fallgeschwindigkeit.
      vec3 aussenNass = nonPerturbedNormal*mat3(viewMatrix);
      float dachNass = step(1.5,regenRolle)*(1.-step(2.5,regenRolle));
      bool scheibe = abs(regenRolle-5.)<.1;
      bool wandNass = abs(aussenNass.y)<.62 && (regenRolle<4.5 || scheibe) && dachNass<.5;
      float wandPixel = length(fwidth(regenOrt));
      float spritzNass = 0., bahnNass = 0.;
${WANDREGEN_AN ? '      float fadenNass = 1.;\n' : ''}      if (wandNass) {
        float windNass = clamp(-dot(aussenNass.xz,uFallneigung),0.,1.);
        float querWand = dot(regenOrt.xz,vec2(-aussenNass.z,aussenNass.x));
        float wolkeNass = regenFleck(vec2(querWand*1.6,regenOrt.y*2.7));
        spritzNass = 1.-smoothstep(.06,.32+.44*wolkeNass,vRegen.y);
        vec2 uvDach = (regenOrt.xz-uSchutzort.xy)*uSchutzort.z+.5;
        vec2 dachprobe = texture2D(uSchutzkarte,uvDach).rg;
        float fallweg = dachprobe.r/max(.001,dachprobe.g)-regenOrt.y;
        if (windNass>0. && fallweg>0. && dachprobe.g>.5) {
          vec3 luv = regenOrt;
          luv.xz -= uFallneigung*fallweg;
          regenFrei = max(regenFrei,freierRegen(luv,1.));
        }
        float benetzt = mix(${R.fassade.spruehnebel.toFixed(5)},1.,windNass*regenFrei);
        float schlieren = regenFleck(vec2(querWand*6.+.32*wolkeNass,regenOrt.y*.42));
        if (scheibe) {
          // Schmale, senkrechte Läufer. Unter einem Pixel bleibt die mittlere Deckung.
          float aufloesung = 1.-smoothstep(${R.fassade.laufbreiteM},${(R.fassade.laufbreiteM*3).toFixed(5)},wandPixel);
          float lauf = regenFleck(vec2(querWand/${R.fassade.laufbreiteM}+.55*wolkeNass,regenOrt.y/${R.fassade.laufhoeheM}));
          bahnNass = mix(.24,smoothstep(.57,.84,lauf),aufloesung)*(.45+.55*schlieren);
        } else {
          float ablauf = dachprobe.g*step(0.,fallweg)
            * (1.-smoothstep(.40,.49,max(abs(uvDach.x-.5),abs(uvDach.y-.5))))
            * (1.-smoothstep(.25,4.,fallweg));
          bahnNass = smoothstep(.47,.8,schlieren)*max(ablauf,benetzt);
        }
        // Die nächste untere Fensterbank liegt an den Enden der
        // Glasscheibe. Jede Höhe einzeln lesen, damit kein leerer
        // Nachbar die Fallhöhe verändert.
        vec2 rasterBank = uvDach*vec2(textureSize(uSchutzkarte,0))-.5;
        if (regenRolle<1.5 && max(abs(uvDach.x-.5),abs(uvDach.y-.5))<.49) {
          for (int i=0; i<4; i++) {
            vec2 punktBank = floor(rasterBank)+vec2(i%2,i/2);
            float bank = texelFetch(uSchutzkarte,ivec2(punktBank),0).a;
            float unterBank = bank-vRegen.y;
            if (bank>0. && unterBank>=0.) {
              float rinnsal = 1.-smoothstep(.15,.97,length(punktBank-rasterBank)+.21*(wolkeNass-.5));
              ${WANDREGEN_AN ? `// Das Wasser tropft an einzelnen Stellen von der Bank und läuft verschieden weit.
              float strang = regenFleck(vec2(querWand*17.+.4*wolkeNass,floor(bank*3.)));
              float laenge = mix(.35,1.6,regenFleck(vec2(querWand*9.,bank*5.)));
              bahnNass = max(bahnNass,rinnsal*mix(.25,1.,smoothstep(.35,.7,strang))*(1.-smoothstep(.08,laenge,unterBank)));`
              : 'bahnNass = max(bahnNass,rinnsal*(1.-smoothstep(.08,1.45,unterBank)));'}
            }
          }
        }
        ${WANDREGEN_AN ? `if (!scheibe) {
          float feinWand = 1.-smoothstep(${R.fassade.laufbreiteM},${(R.fassade.laufbreiteM*3).toFixed(5)},wandPixel);
          float rinne = regenFleck(vec2(querWand/${R.fassade.laufbreiteM}+.9*wolkeNass,regenOrt.y/${R.fassade.laufhoeheM}));
          // Mittel der Schwelle über das Rauschen, damit der Glanz in der Ferne nicht springt.
          fadenNass = .5*mix(.09,smoothstep(.68,.9,rinne),feinWand);
        }` : ''}
        regenFrei = max(benetzt,max(spritzNass,bahnNass));
      }` : ''}
      ${art==='weg' ? 'float naturboden = smoothstep(.0,.4,vBelag.x);' : ''}
      ${art==='erde' ? 'float naturboden = smoothstep(.65,.9,vWeltNormal.y);' : ''}
      vec2 regenFilm = wasserfilm(${stoffwahl(art)}, regenFrei, diffuseColor.rgb);
      ${phong ? '' : 'roughnessFactor *= 1.-regenFilm.y;'}
      ${haus ? `diffuseColor.rgb *= 1.-regenFilm.x*max(.68*spritzNass,.52*bahnNass);
      // D1816: Moos saugt sich voll. Es wird dunkler und satter, zwischen den Blättchen steht kein glatter Film wie auf dem Ziegel.
      // Erkannt an der Farbe: Moos und Algen sind gelbgrün, blanker Ziegel ist rötlicher, Zink, Schiefer und Putz sind grau.
      float moosNass = dachNass*regenFrei*smoothstep(.60,.88,diffuseColor.g/max(.0001,diffuseColor.r))
        *smoothstep(.30,.60,1.-diffuseColor.b/max(.0001,diffuseColor.g));
      vec3 moosTon = vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));
      moosTon = max(vec3(0.),mix(moosTon,diffuseColor.rgb,1.5))*vec3(.66,.94,.62);
      diffuseColor.rgb = mix(diffuseColor.rgb,moosTon,moosNass);` : ''}
      ${pflanze && !wiese ? `
      // Nur olivgrüne Blattflächen. Die Farbe der Blüten bleibt erhalten.
      float gruenNass = smoothstep(.67,1.,diffuseColor.g/max(.001,diffuseColor.r))
        * smoothstep(.04,.44,1.-diffuseColor.b/max(.001,diffuseColor.g))${baum ? '*laubmaske' : ''};
      diffuseColor.rgb *= mix(vec3(1.),vec3(.62,1.12,1.06),gruenNass*regenFrei*${stoff('blatt')}.z);` : ''}
      ${boden ? `
      // Neutraler Kies unter dem Wasserfilm. Warme Erde bleibt erkennbar.
      float rotNass = max(0.,diffuseColor.r-diffuseColor.g);
      diffuseColor.r -= rotNass * min(1.,1.5*regenFilm.x);
      ${mulde(art==='weg',pfad,art==='erde',asphalt)}` : ''}
      ${licht}
      ${phong ? 'material.specularShininess /= max(.05,1.-regenFilm.y);' : ''}`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      ${aufhellung(art)}
      ${pflanze || boden ? `
      // Der vorhandene Randglanz und die trockene Umgebungskarte
      // würden den nassen Reflex ein zweites Mal aufhellen.
      reflectedLight.indirectSpecular *= 1.-${pflanze ? stoff('blatt')+'.z' : 'max(spiegel,min(1.,1.5*regenFilm.y))'};` : ''}`)
    .replace('#include <opaque_fragment>', /* glsl */ `
      // Fresnel-Schlick für Luft/Wasser (n≈1,33). Der raue Film spiegelt
      // nur einen Teil des diffusen Himmels, die Pfütze die ganze Halbkugel.
      float streif = 1.-clamp(abs(dot(${asphalt ? 'spiegelLot' : 'normal'},normalize(vViewPosition))),0.,1.);
      float fresnelNass = mix(${WASSER_F0.toFixed(7)},1.,streif*streif*streif*streif*streif);
      float glattNass = ${boden ? 'mix(.58*regenFilm.y,1.,spiegel)' : '.32*regenFilm.y'};
      ${asphalt ? `
      // Der dünne Film auf Bruchstein kann nur oberhalb des Horizonts
      // den Himmel treffen. Die ebene Decke und Wasser behalten den Glanz.
      vec3 bruchstrahl = reflect(-normalize(vViewPosition),spiegelLot)*mat3(viewMatrix);
      float himmelBruch = smoothstep(0.,${R.asphalt.neigungVoll},bruchstrahl.y);
      float schimmer = bruchkorn*himmelBruch*(1.-roughnessFactor);
      glattNass -= (1.-spiegel)*.58*regenFilm.y*bruchflanke*(1.-schimmer);` : ''}
      ${pflanze ? `
      float nahNass = 1.-smoothstep(${(R.perlenBisM*.5).toFixed(2)},${R.perlenBisM.toFixed(2)},length(vViewPosition));
      glattNass *= nahNass;
      if (nahNass>0.) {
        vec3 perle = fract(vPerlenort*49.+.32*sin(vPerlenort.zxy*175.))-.5;
        float punkt = 1.-smoothstep(.085,.18,length(perle));
        glattNass = mix(glattNass,1.,punkt*nahNass*regenFilm.y${baum ? '*laubmaske' : ''});
        fresnelNass = mix(fresnelNass,1.,punkt*nahNass*regenFilm.y${baum ? '*laubmaske' : ''});
      }` : ''}
      vec3 regenLicht = uRegenhimmel;
      ${haus ? `
      if (dachNass>.5) {
        vec3 dachStrahl = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        regenLicht = mix(uRegenHorizont,uRegenZenit,clamp(dachStrahl.y,0.,1.));
        glattNass = regenFilm.y*smoothstep(-.12,.08,dachStrahl.y)*(1.-.94*moosNass);
      } else if (wandNass) {
        // Glas ist schon glatt. Die Benetzung bestimmt die Deckung,
        // unabhängig vom geringen zusätzlichen Rauheitsverlust.
        vec3 wandStrahl = reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float laufGlanz = max(spritzNass,bahnNass)${WANDREGEN_AN ? '*fadenNass' : ''};
        regenLicht = mix(uRegenHorizont,uRegenZenit,clamp(wandStrahl.y,0.,1.));
        float deckungNass = scheibe ? ${stoff('glas')}.z*regenFrei : regenFilm.y;
        glattNass = min(1.,deckungNass*(.52+1.6*laufGlanz))*smoothstep(-.28,.08,wandStrahl.y);
        // Gekrümmte Menisken enthalten auch streifend gesehene Facetten.
        fresnelNass = mix(fresnelNass,1.,.26*laufGlanz);
      }` : ''}
      ${boden ? `if (spiegel>0.) {
        vec3 strahl = ${asphalt ? 'bruchstrahl' : 'reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix)'};
        vec3 wolkenlicht = mix(uRegenHorizont,uRegenZenit,clamp(strahl.y,0.,1.));
        vec3 bild = wolkenlicht;
        ${fahrbahn ? `
        if (uAufnahme>.5) {
          // Parallaxe angenähert auf eine gesetzte Häuserdistanz von 18 m.
          vec3 richtung = strahl*18.+(regenOrt-uSpiegelort);
          bild = textureLod(uOrtsbild,richtung,0.).rgb;
        }` : 'if (vMuldenbild.r>=0.) bild = mix(bild,vMuldenbild,.86);'}
        ${art==='erde' || art==='weg' ? `
        // Nur helle Richtungen der Aufnahme an die CIE-Wolkendecke angleichen.
        // Dunkle Silhouetten im Würfel und Asphalt behalten ihre Aufnahme.
        float freieSicht = smoothstep(.62,1.08,bild.g/max(.00001,uRegenHorizont.g));
        // Im flachen Blick spiegeln nicht aufgelöste Wellenflanken auch höhere
        // Himmelsrichtungen. Näherung über das vorhandene Mittel E/π.
        float streulicht = ${R.mulde.streulicht.toFixed(5)}*streif*streif;
        wolkenlicht = mix(wolkenlicht,max(wolkenlicht,uRegenhimmel),streulicht);
        bild = mix(bild,max(bild,wolkenlicht),${R.mulde.himmelsanteil.toFixed(5)}*uRegendecke*naturboden*freieSicht);
        ` : ''}
        regenLicht = mix(regenLicht,bild,spiegel);
      }` : ''}
      outgoingLight = mix(outgoingLight,regenLicht,glattNass*fresnelNass);
      ${art==='erde' || art==='weg' ? `
      // Gekrümmte Facetten der Spritzkrone spiegeln kurz den Zenit.
      outgoingLight = mix(outgoingLight,uRegenZenit,${R.mulde.kronenglanz.toFixed(5)}*aufschlagNass);` : ''}
      ${pflanze || art==='rinde' ? `
      // Vor dem Dunst im linearen Licht begrenzen. Auch bei streifendem
      // Blick kann ein ferner Halm die Wolkendecke nicht überstrahlen.
      float fernNass = smoothstep(0.,${(WETTERWERTE.lagen.nieselregen.regenMmH/WETTERWERTE.lagen.landregen.regenMmH).toFixed(6)},uSchauer)
        * smoothstep(${R.perlenBisM.toFixed(1)},18.,length(vViewPosition));
      ${wiese ? `
      // Stroh und Blüten behalten die Kanalverhältnisse. Dieselbe
      // Leuchtdichte wie nach der Begrenzung, mit einem Faktor für RGB.
      if (fernNass>0.) {
        vec3 grenzeNass = min(outgoingLight,uRegenHorizont*.64);
        const vec3 hellNass = vec3(.2126,.7152,.0722);
        float anteilNass = dot(grenzeNass,hellNass)/max(.000001,dot(outgoingLight,hellNass));
        outgoingLight *= mix(1.,anteilNass,fernNass);
      }` : 'outgoingLight = mix(outgoingLight,min(outgoingLight,uRegenHorizont*.64),fernNass);'}` : ''}
      #include <opaque_fragment>`);
}

/** Nach den vorhandenen Hooks binden. Auch der alte Programmschlüssel
 * muss trocken erhalten bleiben, einschließlich des three-Standardwertes. */
export function mitRegenfilm<T extends THREE.Material>(m: T, art: Flaeche, an = REGENBILD_AN): T {
  // Auch ohne Wetter: Die Fensterscheiben spiegeln dieselbe Aufnahme (D1757).
  if (art==='haus' || art==='baum' || art==='blatt' || art==='rinde') SPIEGELMATERIAL.add(m);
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
