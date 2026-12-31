/** D1721. Eine Fläche pro Scheibe im GLB. Luft/Glas/Luft, n nach
 * tools/hausbau/stoffe.py. Keine Absorption und kein Strahlversatz
 * durch die 4 mm Scheibendicke (Hausblatt). */
import * as THREE from 'three';
import { impostorAnsicht, impostorFarbe } from './impostor.js';
import { blenderBaum, type PropInstanz } from './props.js';
import { GRASNARBE_AN, GRASNARBEN_ALBEDO } from './bodenmaterial.js';
import type { Hauslage } from './hauslage.js';
import type { Hausrand } from '../data/schema.js';
import { REGENHIMMEL } from './regenlicht.js';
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

/** D1816: Lampe in der bewohnten Stube, 0 am Tag, 1 ab der Dämmerung. Folgt `Stimmung.fenster` (D134), das am Vormittag bei 0,2 liegt. */
export const STUBENLICHT = { value: 0 };
export const stelleStubenlicht = (fenster: number) => { STUBENLICHT.value = THREE.MathUtils.smoothstep(fenster, .23, .42); };
type Raum = NonNullable<Hausrand['raeume']>[number];
/** Petroleumlicht wie `GLUT_FARBE` der übrigen Häuser, etwas satter, weil hier der Raum selbst beschienen wird. */
const LAMPE = 'vec3(1.,.60,.27)';

const imRaum = (r: Raum, p: THREE.Vector3, rand: number) => p.x > r.von[0] - rand && p.x < r.bis[0] + rand
  && p.y > r.von[1] && p.y < r.bis[1] && p.z > r.von[2] && p.z < r.bis[2] + rand;

/** Gardine, Rahmen und Beschläge auf der Stubenseite des Glases bekommen das Lampenlicht ab. */
export function mitStubenlicht(g: THREE.BufferGeometry, matrix: THREE.Matrix4, m: THREE.MeshStandardMaterial, raeume: readonly Raum[]) {
  const pos = g.getAttribute('position'), p = new THREE.Vector3(), an = new Float32Array(pos.count);
  const hell = raeume.filter(r => r.lampe);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    an[i] = hell.some(r => imRaum(r, p, 0)) ? 1 : 0;
  }
  g.setAttribute('stubenseite', new THREE.BufferAttribute(an, 1));
  const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey();
  m.customProgramCacheKey = () => schluessel + '-stubenlicht';
  m.onBeforeCompile = (sh, gl) => {
    vorher.call(m, sh, gl);
    sh.uniforms.uStubenlicht = STUBENLICHT;
    sh.vertexShader = 'attribute float stubenseite; varying float vStubenseite;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStubenseite = stubenseite;');
    sh.fragmentShader = 'uniform float uStubenlicht; varying float vStubenseite;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb*${LAMPE}*(.62*vStubenseite*uStubenlicht);`);
  };
}

/** D1816: Hinter den Fenstern der Vorlage lag nichts, die Scheiben waren schwarze Löcher. Je Fenster steht jetzt eine Fläche knapp
 * hinter der Gardine. Ihr Bildpunkt verfolgt den Blick in den Raum aus der Hausakte: Wände, Dielen, Decke, Tür, Schrank und Tisch
 * mit richtiger Parallaxe, ein Zeichenaufruf für das ganze Haus. Am Tag kommt das Licht durchs Fenster und fällt mit dem Abstand ab,
 * abends brennt nur in der bewohnten Stube die Lampe. Näherungen: ein Fenster je Raum beleuchtet, keine Schatten der Möbel. */
export function fensterraum(glas: readonly THREE.Mesh[], raeume: readonly Raum[]) {
  const kaesten: { box: THREE.Box3; quer: boolean; raum: Raum }[] = [];
  const dreieck = [0, 1, 2].map(() => new THREE.Vector3()), mitte = new THREE.Vector3();
  for (const o of glas) {
    const pos = o.geometry.getAttribute('position'), ix = o.geometry.index;
    for (let i = 0; i < (ix?.count ?? pos.count); i += 3) {
      dreieck.forEach((p, k) => p.fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const box = new THREE.Box3().setFromPoints(dreieck), mass = box.getSize(new THREE.Vector3());
      const quer = mass.x < mass.z;
      box.getCenter(mitte);
      const raum = raeume.find(r => imRaum(r, mitte, .05));
      if (!raum) throw Error('Fenster ohne Raum in der Hausakte bei ' + mitte.toArray().map(v => v.toFixed(2)));
      // Zwei Flügel eines Fensters sind höchstens 1,3 m auseinander, zwei Fenster mindestens 3 m.
      const kasten = kaesten.find(k => k.raum === raum && k.quer === quer && k.box.getCenter(new THREE.Vector3()).distanceTo(mitte) < 1.4);
      if (kasten) kasten.box.union(box); else kaesten.push({ box, quer, raum });
    }
  }
  const ort: number[] = [], lot: number[] = [], von: number[] = [], bis: number[] = [], lampe: number[] = [], fenster: number[] = [], index: number[] = [];
  for (const { box, quer, raum } of kaesten) {
    const c = box.getCenter(new THREE.Vector3()), n = quer ? [-1, 0, 0] : [0, 0, 1];
    const [b, h] = [1.35, .95], tief = .17, nr = ort.length / 3;
    for (const [a, y] of [[-b, -h], [b, -h], [b, h], [-b, h]]) {
      ort.push(quer ? c.x + tief : Math.min(raum.bis[0] - .01, Math.max(raum.von[0] + .01, c.x + a)), Math.max(raum.von[1] + .01, Math.min(raum.bis[1] - .01, c.y + y)),
        quer ? Math.min(raum.bis[2] - .2, Math.max(raum.von[2] + .01, c.z + a)) : c.z - tief);
      lot.push(...n); von.push(...raum.von); bis.push(...raum.bis); fenster.push(...c.toArray());
      lampe.push(...(raum.lampe ?? [(raum.von[0] + raum.bis[0]) / 2, 1.8 + raum.von[1], (raum.von[2] + raum.bis[2]) / 2]), raum.lampe ? 1 : 0);
    }
    index.push(nr, nr + 1, nr + 2, nr, nr + 2, nr + 3);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, werte, zahl] of [['position', ort, 3], ['normal', lot, 3], ['raumVon', von, 3], ['raumBis', bis, 3], ['raumLampe', lampe, 4], ['raumFenster', fenster, 3]] as const)
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(werte), zahl));
  g.setIndex(index);
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const zeilen = ['vec3 vRaumOrt', 'vec3 vRaumAuge', 'vec3 vRaumVon', 'vec3 vRaumBis', 'vec4 vRaumLampe', 'vec3 vRaumFenster', 'vec3 vRaumLot'].map(v => `varying ${v};\n`).join('');
  m.customProgramCacheKey = () => 'fensterraum';
  m.onBeforeCompile = sh => {
    sh.uniforms.uStubenlicht = STUBENLICHT;
    sh.uniforms.uRaumHimmel = { value: REGENHIMMEL };
    sh.vertexShader = 'attribute vec3 raumVon, raumBis, raumFenster; attribute vec4 raumLampe;\n' + zeilen + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRaumOrt = position; vRaumAuge = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        vRaumVon = raumVon; vRaumBis = raumBis; vRaumLampe = raumLampe; vRaumFenster = raumFenster; vRaumLot = normal;`);
    sh.fragmentShader = 'uniform float uStubenlicht; uniform vec3 uRaumHimmel;\n' + zeilen + `
      // Strahl gegen einen Kasten von außen, Eintritt in m oder -1.
      float moebel(vec3 o, vec3 d, vec3 a, vec3 b, inout vec3 n) {
        vec3 t0 = (a-o)/d, t1 = (b-o)/d, nah = min(t0,t1), fern = max(t0,t1);
        float t = max(nah.x,max(nah.y,nah.z));
        if (t<0. || t>min(fern.x,min(fern.y,fern.z))) return -1.;
        n = -sign(d)*step(vec3(t),nah);
        return t;
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 o = vRaumOrt, d = normalize(vRaumOrt-vRaumAuge);
      d += vec3(lessThan(abs(d),vec3(1e-4)))*1e-4;
      vec3 weg = (mix(vRaumVon,vRaumBis,step(vec3(0.),d))-o)/d;
      float t = min(weg.x,min(weg.y,weg.z));
      vec3 n = -sign(d)*vec3(lessThanEqual(weg,vec3(t)));
      vec3 p = o+d*t, q = p-vRaumVon;
      vec3 ton;
      if (n.y>.5) ton = vec3(.17,.115,.07)*(.8+.35*fract(sin(floor(q.x/.19)*17.3)*43.7))*(1.-.6*step(.94,fract(q.x/.19)));
      else if (n.y<-.5) ton = vec3(.23,.165,.105)*(1.-.5*step(.78,fract(q.x/.85)));
      else {
        float laengs = abs(n.z)>.5 ? q.x : q.z;
        ton = q.y<1.05 ? vec3(.20,.135,.08)*(1.-.45*step(.92,fract(laengs/.16))) : vec3(.42,.365,.28);
        ton *= 1.-.5*step(1.0,q.y)*step(q.y,1.07);
        // Tür in der Rückwand
        if (abs(n.z)>.5 && abs(laengs-.85)<.48 && q.y<2.05) ton = vec3(.115,.075,.045)*(abs(laengs-.85)>.42 || q.y>1.99 ? 1.7 : 1.);
      }
      vec3 nm;
      float breit = vRaumBis.x-vRaumVon.x;
      vec3 s = vec3(vRaumVon.x+.68*breit,vRaumVon.y,vRaumVon.z);
      float ts = moebel(o,d,s-vec3(.55,0.,0.),s+vec3(.55,1.86,.52),nm);
      if (ts>0. && ts<t) {
        t = ts; n = nm; p = o+d*t;
        float quer = p.x-s.x;
        ton = vec3(.155,.095,.052)*(1.-.6*step(abs(quer),.012))*(abs(abs(quer)-.28)<.19 && abs(fract((p.y-s.y)/.93)-.5)<.38 ? .8 : 1.);
      }
      vec3 tisch = vec3(vRaumLampe.x,vRaumVon.y,vRaumLampe.z);
      ts = moebel(o,d,tisch+vec3(-.62,.70,-.42),tisch+vec3(.62,.76,.42),nm);
      if (ts>0. && ts<t) { t = ts; n = nm; p = o+d*t; ton = vec3(.27,.185,.11); }
      // Tageslicht: Fensteröffnung von 1 m² als Strahler, dazu ein kleiner Anteil Streulicht aus dem Raum.
      vec3 zum = vRaumFenster-p;
      float r2 = dot(zum,zum), r = sqrt(r2);
      float tag = max(0.,dot(n,zum))*abs(dot(vRaumLot,zum))/(r2*max(.35,r2)*PI);
      // Abends sieht man in unbeleuchtete Räume kaum hinein. Unter der Traufe kommt auch weniger Himmel an, als hier gerechnet ist.
      vec3 raumlicht = ton*uRaumHimmel*(1.6*tag+.030)*(1.-.82*uStubenlicht);
      zum = vRaumLampe.xyz-p; r2 = dot(zum,zum); r = sqrt(r2);
      float brennt = vRaumLampe.w*uStubenlicht;
      raumlicht += ton*${LAMPE}*brennt*(1.5*max(0.,dot(n,zum))/(r*(.3+r2))+.20);
      // Glaskörper der Lampe und ihr Schein
      vec3 zurLampe = vRaumLampe.xyz-o;
      float vorn = dot(zurLampe,d), quer2 = dot(zurLampe,zurLampe)-vorn*vorn;
      if (vorn<t) raumlicht += ${LAMPE}*brennt*(1.9*smoothstep(.0052,.0016,quer2)+.10*exp(-26.*quer2));
      diffuseColor.rgb = raumlicht;`);
  };
  const netz = new THREE.Mesh(g, m);
  netz.name = 'Fensterraum';
  return netz;
}
