/** D1721. D298-Atlas (CC0, assets/HERKUNFT.md) für alle Hausblätter.
 * Nur Albedo in sRGB. Die OpenGL-Normale und ARM (R Verdeckung, G Rauheit,
 * B Metallanteil) sind lineare Daten. Optische Setzungen nach hausbau/stoffe.py.
 */
import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
import { ladeOberflaeche, type Stoffprobe } from './hausoberflaeche.js';
import { ladeBild } from './bildspeicher.js';

async function atlas(basis: string) {
  const [map, normalMap, roughnessMap] = await Promise.all(['', '-nor', '-arm'].map(async endung => {
    const t = await new Promise<THREE.Texture>((fertig, fehlt) => {
      ladeBild(basis + 'hof-scans' + endung + '.webp', fertig, fehlt);
    });
    t.colorSpace = endung ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }));
  return { map, normalMap, roughnessMap };
}
const vorrat = new Map<string, ReturnType<typeof atlas>>();

/** Pro Haus einmal R8, vier Fassaden. Laufspuren unter den Bankenden wie
 * in stoffe.py, je 0,135 m Auslauf seitwärts und 0,83 m abwärts. */
function regenatlas(b: Hausblatt) {
  const werte = new Uint8Array(256 * 128);
  const eg = b.raster.filter(x => x !== b.tuer.x);
  for (let seite = 0; seite < 4; seite++) {
    const breite = seite % 2 ? b.breite : b.laenge;
    for (let j = 0; j < 64; j++) {
      const h = (j + .5) / 64 * b.traufe;
      const oben = h > b.geschoss;
      const bank = oben ? b.geschoss + b.fenster.oben : b.fenster.bruestung;
      const achsen = seite === 0 ? (oben ? b.raster : eg) : seite === 1 ? [breite / 2] : [];
      for (let i = 0; i < 128; i++) {
        const x = (i + .5) / 128 * breite;
        let lauf = 0;
        for (const mitte of achsen) {
          const rand = Math.abs(Math.abs(mitte - x) - b.fenster.breite / 2);
          const spur = 1 - THREE.MathUtils.smoothstep(rand, .014, .135);
          if (h <= bank) lauf = Math.max(lauf, spur * (1 - THREE.MathUtils.smoothstep(bank - h, .07, .83)));
        }
        werte[256 * (j + 64 * (seite >> 1)) + i + 128 * (seite % 2)] = Math.round(lauf * 255);
      }
    }
  }
  const karte = new THREE.DataTexture(werte, 256, 128, THREE.RedFormat);
  karte.magFilter = karte.minFilter = THREE.LinearFilter;
  karte.needsUpdate = true;
  return karte;
}

const KOPF = /* glsl */ `
varying vec3 vHaus;
uniform vec3 uMasse;
uniform vec4 uNaegel;
uniform sampler2D uHausmaske;
uniform float uGlut;
`;

// COLOR_0 aus spiel.py. R Werkstoff, G Wetterseite unter Berücksichtigung
// des Dachüberstands, B Versatz des Zuschnitts, A Lage auf der Brettlänge.
// Der D298-Atlas hat je Feld 1008 Pixel und 8 Pixel Saum (hof-scans.json).
const WERKSTOFF = /* glsl */ `
int art = int(floor(vColor.r * 255.0 + .5));
float regen = vColor.g, los = vColor.b;
vec2 uvM = vMapUv * (65535.0 / 1024.0);
bool brett = (art >= 8 && art <= 13) || art == 26;
bool ziegel = art >= 5 && art <= 7;
bool glas = art == 20 || art == 21;
bool eisen = art >= 16 && art <= 19;
vec2 feld = art == 3 || art == 4 ? vec2(1.,0.) :
            ziegel ? vec2(0.,0.) : brett ? vec2(1.,1.) : vec2(0.,1.);
vec2 ort = uvM * (art < 3 ? .25 : .5);
if (brett) ort = vec2(.08 + mod(floor(los * 8.),8.) * .109 + uvM.x * .079, ort.y + los);
// Durchgehende Deckung vom Ortgang zum First, unabhängig vom Pfannenzuschnitt.
if (ziegel) ort = vec2(vHaus.x,-abs(vHaus.z)) / 3.;
vec2 kachel = feld*.5 + (8. + fract(ort)*1008.) / 2048.;
vec2 dx = dFdx(ort) * (1008./2048.), dy = dFdy(ort) * (1008./2048.);
vec3 scan = textureGrad(map, kachel, dx, dy).rgb;
vec3 arm = textureGrad(roughnessMap, kachel, dx, dy).rgb;
vec3 relief = textureGrad(normalMap, kachel, dx, dy).xyz * 2. - 1.;
float hell = dot(scan,vec3(.2126,.7152,.0722));
float rau = arm.g;
float metall = arm.b;
float ao = arm.r;
vec3 ton = scan;
if (art <= 4) {
  if (art <= 1) ton *= art == 0 ? vec3(1.16,1.08,.96) : vec3(1.,.95,.84);
  else if (art == 2) ton *= vec3(.62,.54,.42);
  else ton = mix(vec3(hell) * vec3(1.13,1.02,.87), vec3(.184,.157,.125),.42);
} else if (ziegel) {
  vec3 lehm = mix(vec3(.076,.046,.032),vec3(.24,.127,.069),los);
  if (art == 6) lehm = vec3(.21,.11,.057);
  float nord = 1. - smoothstep(-1.,1.,vHaus.z);
  float polster = art == 7 ? 1. : smoothstep(.5,.87,1. - ao + nord*.28);
  ton = mix(lehm * (.53 + 1.5*hell),vec3(.08,.09,.014)*(.76+hell),polster);
  rau = mix(rau,.94,polster);
} else if (brett) {
  float grau = art == 9 ? .43 + .57*regen : regen;
  ton = mix(vec3(.112,.058,.031),vec3(.192,.156,.121),grau);
  if (art == 10) ton = vec3(.34,.193,.087);
  if (art == 13) ton = vec3(.098,.047,.022);
  if (art == 11 || art == 12 || art == 26) {
    // Dieselbe Faser in Lackmaske und Relief. Nägel sitzen auf den
    // Querleisten. Abstand in Nagelradien, Kopf bis dreifacher Radius.
    float quer = min(uvM.x,1.-uvM.x);
    float kante = 1. - smoothstep(.0,.13,quer);
    float unten = 1. - smoothstep(.01,.18,vColor.a);
    float nagel = 0.;
    if (art == 26) {
      float d = min(abs(vColor.a-uNaegel.x),abs(vColor.a-uNaegel.y));
      nagel = 1. - smoothstep(1.,3.,length(vec2(d,uvM.x-.5)/uNaegel.zw));
      unten = kante;
    }
    float riss = abs(relief.x)*.69 + (1.-ao)*.37 + hell*.42;
    float blank = smoothstep(.51,.68,riss+.20*kante+.19*unten+.19*regen+.42*nagel);
    vec3 anstrich = art == 12 ? vec3(.056,.096,.119) : vec3(.048,.075,.05);
    ton = mix(anstrich,ton,blank);
  }
  ton *= mix(.74,1.26,los)*clamp(.19+hell*5.2,.23,1.93);
  // Vereinzelt an der Wetterecke. Der Umriss liegt in Hausmetern über den Brettfugen.
  float west = 1. - smoothstep(.0,uMasse.y*.16,vHaus.x);
  float insel = sin(vHaus.y*8.+vHaus.z*4.+2.*hell) * sin(vHaus.z*11.-vHaus.y*3.+3.*ao);
  ton = mix(ton,vec3(.154,.163,.084),west*regen*smoothstep(.82,.99,insel)*smoothstep(.08,.38,hell));
} else if (art <= 15) {
  // Hirnholz mit versetztem Mark. UV-Nullpunkt nach Kachelversatz zurückholen.
  vec2 mark = mod(uvM + 2.,4.) - 2. + vec2(.08*los-.04,-.018);
  float radius = length(mark);
  float ring = sin(radius*590. + hell*4.) * (1.-smoothstep(.001,.006,fwidth(radius)));
  ton = (art == 14 ? vec3(.14,.099,.063) : vec3(.34,.22,.11)) * (.68+hell+.14*ring);
} else if (eisen) {
  ton = art == 16 ? vec3(.116,.053,.025) : art == 17 ? vec3(.074,.060,.048) :
        art == 18 ? vec3(.32,.35,.36) : vec3(.42,.4,.37);
  ton *= .58 + hell;
  metall = art == 16 ? .42 : art == 19 ? .88 : .7;
  rau = art == 16 ? .69 : art == 19 ? .31 : .49;
  relief.xy *= .16;
} else if (glas) {
  ton = vec3(.022,.031,.034);
  rau = .12;
  ao = 1.;
  relief.xy *= .04;
} else {
  ton = art == 22 ? vec3(.149,.111,.084) : art == 23 ? vec3(.102,.032,.019) :
        art == 24 ? vec3(.65,.56,.44) : vec3(.106,.06,.03);
  ton *= .6 + hell;
  rau = .94;
}
vec2 mitte = vec2(vHaus.x-uMasse.x*.5,vHaus.z);
bool giebel = abs(mitte.x)-uMasse.x*.5 > abs(mitte.y)-uMasse.y*.5;
vec2 zelle = giebel ? vec2(1., step(0.,mitte.x)) : vec2(0.,step(mitte.y,0.));
vec2 anteil = vec2(giebel ? .5+mitte.y/uMasse.y : vHaus.x/uMasse.x,vHaus.y/uMasse.z);
vec2 maske = (zelle + clamp(anteil,vec2(.004,.008),vec2(.996,.992)))*.5;
float spur = texture2D(uHausmaske,maske).r;
float fuss = 1. - smoothstep(.03,.72,vHaus.y + (hell-.32)*.32);
float feucht = fuss*.71;
if (art <= 4 || brett) {
  ton *= 1. - .43*spur;
  ton = mix(ton,vec3(.055,.061,.016),fuss*smoothstep(.04,.47,hell)*.83);
}
diffuseColor.rgb = ton * (1. - .36*feucht);
ao *= 1. - .32 * fuss;
`;

function werkstoff(karten: Awaited<ReturnType<typeof atlas>>, maske: THREE.DataTexture,
  b: Hausblatt, naegel: number[], scheibe: boolean) {
  // Die Scheibe ersetzt beide Grenzflächen. Durchsicht ohne Lichtbrechung
  // wie beim Schattenstrahl in Cycles. Auch der Rückblick braucht nur einen Pass.
  const m = new THREE.MeshStandardMaterial({ ...karten, vertexColors: true, flatShading: true,
    side: THREE.DoubleSide, transparent: scheibe, opacity: scheibe ? .64 : 1, depthWrite: !scheibe });
  m.forceSinglePass = true;
  const glut = { value: 0 };
  Object.assign(m.userData, { glut, hausmaske: maske });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uGlut: glut, uHausmaske: { value: maske },
      uMasse: { value: new THREE.Vector3(b.laenge, b.breite, b.traufe) },
      uNaegel: { value: new THREE.Vector4().fromArray(naegel) },
    });
    shader.vertexShader = 'varying vec3 vHaus;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHaus = position;');
    shader.fragmentShader = KOPF + shader.fragmentShader
      .replace('#include <map_fragment>', WERKSTOFF)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(rau,min(.32,rau),feucht);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metall;')
      .replace('#include <normal_fragment_maps>', `
        mat3 hausTbn = getTangentFrame(-vViewPosition, normal, ort);
        normal = normalize(hausTbn * vec3(relief.xy * faceDirection, relief.z));`)
      // mitRegionslicht ergänzt seine indirekte Beleuchtung an genau dieser Stelle.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;')
      .replace('#include <emissivemap_fragment>', 'if (glas) totalEmissiveRadiance += vec3(.30,.21,.11) * los * uGlut;');
  };
  m.customProgramCacheKey = () => 'hausblatt-d1721';
  return m;
}

/** D1666 liest Stoffnummer und Höhe über Sockel in m. Die Trocknungszeiten,
 * Wind, Spritzwasser und die Spiegelung laufen über dasselbe mitRegenfilm
 * wie bei den übrigen Häusern. Nummern nach regenmaterial.ts, stoffwahl. */
function regenattribute(g: THREE.BufferGeometry, lage: THREE.Matrix4) {
  const ort = new THREE.Vector3();
  const farbe = g.getAttribute('color'), p = g.getAttribute('position');
  const rollen = new Float32Array(p.count), zustand = new Float32Array(p.count*2);
  for (let i=0; i<p.count; i++) {
    const art = Math.round(farbe.getX(i)*255);
    rollen[i] = art <= 2 ? 0 : art <= 4 ? 3 : art <= 7 ? 2 : art <= 15 ? 1 :
      art <= 19 ? 3.72 : art <= 21 ? 5 : 1;
    zustand[2*i+1] = ort.fromBufferAttribute(p,i).applyMatrix4(lage).y;
  }
  g.setAttribute('rolle', new THREE.BufferAttribute(rollen, 1));
  g.setAttribute('zustand', new THREE.BufferAttribute(zustand, 2));
}

async function ersteRunde(basis: string) {
  if (!vorrat.has(basis)) vorrat.set(basis, atlas(basis).catch(fehler => {
    vorrat.delete(basis);
    throw fehler;
  }));
  const karten = await vorrat.get(basis)!;
  let maske: THREE.DataTexture | undefined;
  return (art:string,b:Hausblatt,naegel:number[])=>werkstoff(karten,maske ??= regenatlas(b),b,naegel,art==='glas');
}

/** Eine Maske je Haus für alle drei Stufen. Die Scans bleiben im Werkstoffvorrat. */
export async function ladeHausstoffe(basis = '/material/',probe?: Stoffprobe) {
  const herstellen = await (probe ? ladeOberflaeche(basis,probe) : ersteRunde(basis));
  return (gruppe: THREE.Object3D): THREE.MeshStandardMaterial[] => {
    const b: Hausblatt = gruppe.userData.blatt;
    const naegel = gruppe.userData.naegel;
    if (!Array.isArray(naegel) || naegel.length !== 4) throw Error('Haus ohne Nagelmaße');
    const materialien = new Map<string, THREE.MeshStandardMaterial>();
    gruppe.updateMatrixWorld(true);
    const zurueck = gruppe.matrixWorld.clone().invert();
    const alt = new Set<THREE.Material>();
    gruppe.traverse(teil => {
      if (!(teil instanceof THREE.Mesh)) return;
      const g = teil.geometry;
      if (!g.getAttribute('position') || !g.getAttribute('uv') || g.getAttribute('color')?.itemSize !== 4) {
        throw Error('Unvollständige Hausgeometrie');
      }
      g.computeVertexNormals();
      const lage = zurueck.clone().multiply(teil.matrixWorld);
      regenattribute(g,lage);
      const glas = g.userData.scheibe === true;
      const art = probe ? g.userData.gruppe : glas ? 'glas' : 'fest';
      if (probe && (!g.getAttribute('_himmel') || glas !== (art==='glas'))) throw Error('Haus ohne passende Verdeckung');
      const key = art + ':' + lage.elements.join(',');
      if (!materialien.has(key)) materialien.set(key,herstellen(art,b,naegel,lage));
      alt.add(teil.material);
      teil.material = materialien.get(key)!;
      teil.castShadow = !glas;
      teil.receiveShadow = true;
    });
    for (const m of alt) m.dispose();
    return [...materialien.values()];
  };
}
