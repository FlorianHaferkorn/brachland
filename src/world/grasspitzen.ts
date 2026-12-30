/** D1535. Streiflicht an der Hangkante. Die Streifen sitzen auf Kanten des
 * gerade gezeichneten Dreiecksnetzes, einschließlich seiner jeweiligen Höhe.
 * Im Gegenhang bleibt bei auflösbaren Halmen ein Teil der Höhe stehen. */
import * as THREE from 'three';
import { BODEN_LOCH, BODENRAUSCHEN_GLSL, grasMitte, grasZeit } from './bodenmaterial.js';
import { ADERMITTEL, BLATT_GLSL, BLATTFREI, RISPE_GLSL, WIESENBILD_GLSL } from './grasfluss.js';
import { HORST_SCHWELLE, wiesengrasTextur } from './grashorst.js';

type Sperre = (x: number, z: number) => boolean;
const vorrat = new WeakMap<THREE.BufferGeometry, { gesperrt?: Sperre; daten: Float32Array }>();

/** Auch im gestaffelten Kachelbau aufrufbar. Die aktiven Streifen wechseln
 * erst mit dem gemeinsamen Freigeben der fertigen Bodenkacheln. */
export function vorbereiteGrasspitzen(g: THREE.BufferGeometry, gesperrt?: Sperre) {
  const alt = vorrat.get(g);
  if (alt && alt.gesperrt === gesperrt) return alt.daten;
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), w = g.getAttribute('wiesenstand');
  const ton = g.getAttribute('wiesenton');
  if (!ton || !w || !p?.count || !n) return new Float32Array();
  const daten: number[] = [];
  const ecke = (i: number) => g.index ? g.index.getX(i) : i;
  const x0 = p.getX(ecke(0)), z0 = p.getZ(ecke(0));
  // Setzung in m für die Hülle aus Blatt und Rispe, innerhalb des Höhenbereichs
  // von D1461. Auf trockenen Rücken und nach der Mahd stehen weniger hohe Triebe.
  const hoehe = (i: number) => .18 + .44 * w.getY(i) + .13 * w.getZ(i);
  const streifen = (a: number, b: number, schritt: number) => {
    const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b);
    // Auch zwischen den Ecken grober Kacheln nach Wegen und Hofraum sehen.
    if (gesperrt) for (let m = 2; m < schritt; m += 2) {
      if (gesperrt(ax + (bx - ax) * m / schritt, az + (bz - az) * m / schritt)) return;
    }
    const trocken = 1 - .5 * (w.getZ(a) + w.getZ(b));
    daten.push(ax, p.getY(a), az, hoehe(a), bx, p.getY(b), bz, hoehe(b),
      n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b), trocken,
      .5 * (ton.getX(a) + ton.getX(b)), .5 * (ton.getY(a) + ton.getY(b)), .5 * (ton.getZ(a) + ton.getZ(b)));
  };
  for (let i = 0, ende = (g.index ?? p).count; i < ende; i += 3) {
    const a = ecke(i), b = ecke(i + 1), c = ecke(i + 2);
    if (w.getX(a) < 1) continue;
    // Nur das erste Dreieck je Rasterquadrat (lod.ts). Keine Schürzen, keine
    // unterteilten Weg- und Bachprofile. 8 m Reihenabstand als Kosten-Setzung,
    // in den Stufen 2, 4 und 8 m jeweils dieselbe Linie in Weltkoordinaten.
    const x = p.getX(a), z = p.getZ(a), schritt = p.getZ(b) - z;
    if (schritt < 2 || p.getX(b) !== x || p.getZ(c) !== z || p.getX(c) - x !== schritt) continue;
    // Eine gesperrte dritte Ecke liegt außerhalb der bewachsenen Kante.
    if (w.getX(b) === 1 && Math.round(x - x0) % 8 === 0) streifen(a, b, schritt);
    if (w.getX(c) === 1 && Math.round(z - z0) % 8 === 0) streifen(a, c, schritt);
  }
  const eintrag = { gesperrt, daten: new Float32Array(daten) };
  vorrat.set(g, eintrag);
  return eintrag.daten;
}

export function baueGrasspitzen(geometrien: readonly THREE.BufferGeometry[], gesperrt?: Sperre) {
  const teile = geometrien.map(g => vorbereiteGrasspitzen(g, gesperrt));
  const daten = new Float32Array(teile.reduce((summe, t) => summe + t.length, 0));
  let start = 0;
  for (const t of teile) { daten.set(t, start); start += t.length; }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1,1,0], 3));
  // Three wählt ohne Normalen FLAT_SHADED und entfernt vNormal, obwohl
  // die tatsächliche Hangnormale im Shader aus aHang stammt.
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0,1,0, 0,1,0, 0,1,0, 0,1,0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const puffer = new THREE.InstancedInterleavedBuffer(daten, 15);
  g.instanceCount = daten.length / 15;
  g.setAttribute('aTon', new THREE.InterleavedBufferAttribute(puffer, 3, 12));
  for (const [i, name] of ['aAnfang', 'aEnde', 'aHang'].entries()) {
    g.setAttribute(name, new THREE.InterleavedBufferAttribute(puffer, 4, i * 4));
  }
  const bildhoehe = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide,
    alphaTest: HORST_SCHWELLE, alphaToCoverage: true });
  m.customProgramCacheKey = () => 'grasspitzen-1535';
  m.onBeforeCompile = s => {
    s.uniforms.uGrasZeit = grasZeit;
    s.uniforms.uGrasMitte = grasMitte;
    s.uniforms.uBildhoehe = bildhoehe;
    s.uniforms.uBodenLoch = BODEN_LOCH;
    s.uniforms.uHorste = { value: wiesengrasTextur() };
    const uebergabe = 'centroid varying vec4 vHorst;\ncentroid varying vec2 vWurzel, vHang; centroid varying vec3 vTon; uniform vec2 uGrasMitte;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
${uebergabe}
${BLATT_GLSL}
attribute vec3 aTon;
attribute vec4 aAnfang, aEnde, aHang;
uniform float uGrasZeit, uBildhoehe;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
  vec3 boden = normalize(aHang.xyz);
  vec2 hang = blattHang(boden.xz / max(.001, boden.y));
  vec3 objectNormal = normalize(vec3(hang.x, 1., hang.y));
  vec4 fuss = mix(aAnfang, aEnde, position.x);
  vec3 blick = cameraPosition - fuss.xyz;
  float weit = length(blick);
  // Projektionsmaß f in Pixeln, mal der sichtbaren Höhe quer zur Blickachse.
  float tiefe = max(.1, -(modelViewMatrix * vec4(fuss.xyz, 1.)).z);
  float px = .5 * uBildhoehe * projectionMatrix[1][1] * fuss.w * length(blick.xz) / (tiefe * max(.1, weit));
  float flach = abs(dot(boden, blick)) / max(.1, weit);
  // Setzungen: Abstand zum dichten Horstfeld 38–65 m, Rand um 1 Pixel.
  // Die Streuung sitzt auf der Wurzel, auch wenn die Kamera wendet.
  float los = fract(dot(fuss.xz, vec2(.4137,.3271)));
  // Setzung: Am Gegenhang ab 60 m bis zu 60 % der Halmhöhe,
  // bis zum steilen Aufblick und unterhalb eines Bildpunkts ausblenden.
  float abstand = distance(fuss.xz,uGrasMitte) - 5. * los;
  float kante = 1. - smoothstep(.05,.24,flach);
  float hanganteil = .60 * smoothstep(60.,80.,abstand) * (1. - smoothstep(.32,.55,flach));
  float h = fuss.w * smoothstep(38.,60.,abstand) * smoothstep(.65,1.4,px) * max(kante, hanganteil);
  vec2 wind = vec2(.8,.6);
  float boe = sin(dot(fuss.xz,wind) * .34 - uGrasZeit * 1.4);
  float oben = position.y * h;
  vec2 lage = fuss.xz + wind * (.12 + .09 * boe) * oben;
  vTon = aTon; vHang = boden.xz;
  vWurzel = fuss.xz;
  vHorst = vec4(dot(fuss.xz, vec2(.93,1.07)), position.y, aHang.w, boe);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(lage.x, fuss.y + oben - .015, lage.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
${uebergabe}
${BODENRAUSCHEN_GLSL}
${WIESENBILD_GLSL}
uniform sampler2D uHorste;
uniform vec4 uBodenLoch;`)
      .replace('#include <color_fragment>', /* glsl */`
  // Je rund 1 m ein Horst. Die Ableitungen vor dem Umbruch bestimmen die
  // Mipstufe auch am Kachelrand. Der Atlas ist derselbe wie im Grasteppich.
  vec2 streifen = vec2(vHorst.x, 1. - vHorst.y);
  float los = fract(floor(streifen.x) * .618034);
  // Auf trockenen Rücken öfter Lagergras, in Mulden Nasshorste.
  float art = los < .35 * (1. - vHorst.z) ? 1. : floor(los * 4.);
  vec2 innen = .008 + .984 * vec2(fract(streifen.x), streifen.y);
  vec2 mass = vec2(.4,.5);
  vec2 karte = (vec2(mod(art,2.),floor(art*.5)) + innen) * mass;
  vec4 horst = textureGrad(uHorste, karte, dFdx(streifen) * mass, dFdy(streifen) * mass);
  float hell = dot(horst.rgb, vec3(.213,.715,.072)) / max(.002, horst.a);
  diffuseColor.rgb = sichtbaresBlatt(vTon) * wiesenBild(vWurzel, vHang, fwidth(vWurzel), distance(vWurzel,uGrasMitte), vHorst.w)
    * (1. + .095 * (clamp(hell / .13 - 1., -.72, .85) - ${ADERMITTEL}));
  // Nur freistehende Enden trockener Horste der vierten Atlaszelle.
  // Setzung bis 35 % des linearen Rispentons aus D1461.
  float stroh = smoothstep(.89, .98, los) * vHorst.z * smoothstep(.22, .58, vHorst.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${RISPE_GLSL}, .35 * stroh);
  diffuseColor.a = horst.a;`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
  if (uBodenLoch.z > 0. && distance(vWurzel, uBodenLoch.xy) < uBodenLoch.z) discard;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= .18;
  reflectedLight.indirectSpecular *= .19;
  reflectedLight.indirectDiffuse *= .92;
  #if NUM_DIR_LIGHTS > 0
    float gegen = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
    reflectedLight.directDiffuse *= .90 + .75 * gegen * gegen * ${BLATTFREI};
  #endif`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'Grasspitzen';
  mesh.visible = g.instanceCount > 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return { mesh, bildhoehe, entsorge: () => { g.dispose(); m.dispose(); } };
}
