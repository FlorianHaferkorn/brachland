/**
 * BRACHLAND — Probestück echte Grashalme um die Spielfigur (D1208), Schalter `?halme=1`, Vorgabe aus.
 *
 * Nur die Wiese und nur ein Umkreis: ein `InstancedMesh`-artiger Zeichenaufruf mit gebogenen, spitzen Halmen in
 * Büscheln. Lage, Höhe und Farbe entstehen im Vertex-Shader aus der Weltzelle (Seed) und aus den Feldtexturen des
 * Nahrings; gespeichert wird nur das Zellraster um die Mitte. Die Grasbüschelkarten treten im Umkreis zurück.
 * Niedertreten rechnet `ausweichen.ts` (Trittkarte): Der Halm kippt von der Wurzel aus, ohne gemalte Aufhellung.
 *
 * `?halmstufe=1|2|3` wählt die Halmzahl (wenig, mittel, viel).
 */
import * as THREE from 'three';
import WERTE_ROH from '../../content/halme.json';
import type { Halme } from '../data/schema.js';
import { AUSWEICH_GRAS_KOPF, AUSWEICH_UNIFORM } from './ausweichen.js';

/** Geprüft von `npm run validate`. */
export const HALM_WERTE = WERTE_ROH as Halme;

const parameter = typeof location !== 'undefined' ? new URLSearchParams(location.search) : undefined;
const stufe = Number(parameter?.get('halmstufe'));
/** `?halmkarten=0..1` ändert zum Vergleich den Anteil stehen bleibender Karten. */
const kartenRest = Number(parameter?.get('halmkarten') ?? NaN);
/** `an` ist für die Tests veränderlich; im Spiel steht es beim Laden fest. */
export const HALME = {
  an: parameter?.get('halme') === '1',
  stufe: stufe === 1 || stufe === 2 || stufe === 3 ? stufe : HALM_WERTE.stufe,
};

const zahl = (x: number): string => x.toFixed(4);

/**
 * Für den Grasteppich: So viel einer Karte bleibt am Abstand zur Figur stehen. Die meisten Karten wachsen erst
 * ausserhalb des Umkreises stetig auf, ein kleiner Rest bleibt als niedriger Unterwuchs.
 */
export const HALM_RUECKZUG_KOPF = /* glsl */ `
float halmRueckzug(vec2 ort, vec2 mitte, float zufall) {
  vec2 m = uTrittFigur.w == 0.0 ? mitte : uTrittFigur.xz;
  float t = smoothstep(${zahl(HALM_WERTE.radius_m * .6)}, ${zahl(HALM_WERTE.radius_m)}, distance(ort, m) + (fract(zufall * 7.31) - 0.5) * 1.4);
  return fract(zufall * 13.17) < ${zahl(kartenRest >= 0 && kartenRest <= 1 ? kartenRest : HALM_WERTE.karten_rest)} ? mix(${zahl(HALM_WERTE.karten_hoehe)}, 1.0, t) : t;
}
`;

/** Zellen um die Mitte, nahe zuerst (früher Tiefentest), je Büschel `je` Halme: (dx, dz, Halmnummer). */
export function halmRaster(je: number, radius = HALM_WERTE.radius_m, zelle = HALM_WERTE.buschel_m): Float32Array {
  const n = Math.ceil(radius / zelle) + 1, zellen: [number, number][] = [];
  for (let z = -n; z <= n; z++) for (let x = -n; x <= n; x++) if (Math.hypot(x, z) * zelle <= radius + zelle) zellen.push([x, z]);
  zellen.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const daten = new Float32Array(zellen.length * je * 3);
  let k = 0;
  for (const [x, z] of zellen) for (let h = 0; h < je; h++) { daten[k++] = x; daten[k++] = z; daten[k++] = h; }
  return daten;
}

/** Ein Halm: `position.x` ist die Seite (-1/1), `position.y` der Anteil der Länge; drei Dreiecke, oben spitz. */
function baueBlatt(): { position: THREE.Float32BufferAttribute; index: number[] } {
  const pos: number[] = [];
  for (const y of [0, .55]) pos.push(-1, y, 0, 1, y, 0);
  pos.push(0, 1, 0);
  return { position: new THREE.Float32BufferAttribute(pos, 3), index: [0, 1, 3, 0, 3, 2, 2, 3, 4] };
}

export interface FeldUniforms {
  uFeld: { value: unknown }; uTon: { value: unknown }; uFeldUrsprung: { value: THREE.Vector3 };
  uMitte: { value: THREE.Vector2 }; uZeit: { value: number }; uKarte: { value: unknown };
}

export const HALM_VERTEX_KOPF = /* glsl */ `
attribute vec3 aHalm;
uniform float uZeit;
uniform sampler2D uFeld;
uniform sampler2D uTon;
uniform sampler2D uKarte;
uniform vec3 uFeldUrsprung;
uniform vec2 uMitte;
varying vec3 vHalmFarbe;
varying float vHalmY;
${AUSWEICH_GRAS_KOPF}
float halmZufall(vec2 p) { p = mod(p, 4096.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 halmGefaelle;
vec4 halmFeld(sampler2D tex, vec2 welt) {
  vec2 t = welt - uFeldUrsprung.xy - 0.5;
  vec2 i = floor(t), f = t - i;
  float s = uFeldUrsprung.z;
  vec4 a = texture2D(tex, (i + vec2(0.5, 0.5)) * s), b = texture2D(tex, (i + vec2(1.5, 0.5)) * s);
  vec4 c = texture2D(tex, (i + vec2(0.5, 1.5)) * s), d = texture2D(tex, (i + vec2(1.5, 1.5)) * s);
  halmGefaelle = vec2(mix(b.r - a.r, d.r - c.r, f.y), mix(c.r - a.r, d.r - b.r, f.x));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const WEG_DAMIT = '{ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }';

export const HALM_VERTEX = /* glsl */ `
  vec2 mitte = uTrittFigur.w == 0.0 ? uMitte : uTrittFigur.xz;
  vec2 zelle = floor(mitte / ${zahl(HALM_WERTE.buschel_m)}) + aHalm.xy;
  float z1 = halmZufall(zelle), z2 = halmZufall(zelle + 17.3), z3 = halmZufall(zelle + 41.9), z4 = halmZufall(zelle + 73.1);
  vec2 stock = (zelle + vec2(z1, z2)) * ${zahl(HALM_WERTE.buschel_m)};
  float fern = distance(stock, mitte) + (z4 - 0.5) * 1.2;
  float nahe = 1.0 - smoothstep(${zahl(HALM_WERTE.radius_m * .62)}, ${zahl(HALM_WERTE.radius_m)}, fern);
  if (nahe <= 0.02) ${WEG_DAMIT}
  vec4 boden = halmFeld(uFeld, stock);
  vec2 gefaelle = halmGefaelle;
  // Ausserhalb des Blickfelds früh abbrechen: Büschel samt Halmlänge und Spielraum.
  vec4 sicht = projectionMatrix * viewMatrix * vec4(stock.x, boden.r + 0.3, stock.y, 1.0);
  if (sicht.w < -0.8 || abs(sicht.x) > sicht.w + 1.5 || abs(sicht.y) > sicht.w + 2.0) ${WEG_DAMIT}
  float frei = smoothstep(0.08, 0.50, boden.a);
  if (z3 > boden.g * mix(0.65, 1.0, frei)) ${WEG_DAMIT}
  vec2 saat = zelle + aHalm.z * vec2(13.7, 7.9);
  float h1 = halmZufall(saat + 3.1), h2 = halmZufall(saat + 29.7), h3 = halmZufall(saat + 53.3);
  float h4 = halmZufall(saat + 61.9), h5 = halmZufall(saat + 83.1), h6 = halmZufall(saat + 97.3);
  float winkel = h1 * 6.2832;
  vec2 neige = vec2(cos(winkel), sin(winkel));
  vec2 wurzel = stock + neige * (0.008 + 0.075 * h2);
  // Büschel sind verschieden hoch; innerhalb eines Büschels streut die Länge.
  float laenge = boden.b * mix(${zahl(HALM_WERTE.hoehe_min)}, ${zahl(HALM_WERTE.hoehe_max)}, h3 * h3 * 0.6 + h3 * 0.4)
    * mix(0.55, 1.3, halmZufall(zelle + 5.7)) * nahe * frei * mix(0.48, 1.0, smoothstep(0.34, 0.78, boden.a));
  if (laenge < 0.02) ${WEG_DAMIT}
  float y = position.y;
  // Kreisbogen ab der Wurzel: Neigung am Fuss plus Krümmung, die Länge bleibt.
  float fuss0 = mix(0.03, 0.40, h4), kruemmung = mix(0.2, 1.3, h5);
  float th = fuss0 + kruemmung * y;
  float aus = laenge * (cos(fuss0) - cos(th)) / kruemmung, hoch = laenge * (sin(th) - sin(fuss0)) / kruemmung;
  float wurzelY = boden.r + dot(gefaelle, wurzel - stock) - 0.012;
  float dreh = winkel + 1.5708 + (h6 - 0.5) * 1.8;
  vec2 quer = vec2(cos(dreh), sin(dreh));
  float breite = 0.5 * mix(${zahl(HALM_WERTE.breite_min_m)}, ${zahl(HALM_WERTE.breite_max_m)}, h2) * (1.0 - 0.6 * y * y);
  vec2 wind = vec2(0.8, 0.6);
  float boe = 0.5 + 0.5 * sin(dot(wurzel, wind) * 0.34 - uZeit * 1.4);
  vec2 ab = wurzel + neige * aus + wind * (0.035 + 0.20 * boe) * laenge * y * y;
  vec3 halmPos = vec3(ab.x + quer.x * breite * position.x, wurzelY + hoch, ab.y + quer.y * breite * position.x);
  vec3 fussPunkt = vec3(wurzel.x + quer.x * breite * position.x, wurzelY, wurzel.y + quer.y * breite * position.x);
  halmPos = ausweichHalm(halmPos, fussPunkt, vec3(wurzel.x, wurzelY, wurzel.y), laenge);
  // Farbe der Karten dahinter: Mittelton ihres Bildes, dazu Boden am Fuss, hellere Spitze, einzelne dürre Halme.
  vec4 ton = halmFeld(uTon, stock);
  float trockenfeld = max(0.0, ton.a);
  vec4 karte = textureLod(uKarte, vec2(0.2, 0.25), 6.0);
  vec3 blatt = karte.rgb / max(karte.a, 0.02) * mix(vec3(1.02, 1.10, 1.01), vec3(1.20, 1.12, 0.91), trockenfeld) * mix(0.95, 1.45, h6);
  blatt = mix(blatt, vec3(0.30, 0.235, 0.105) * mix(0.8, 1.25, h4), step(h5, ${zahl(HALM_WERTE.trocken_anteil)} * (0.5 + trockenfeld)));
  vHalmFarbe = mix(mix(ton.rgb, blatt, 0.6) * 0.88, blatt * vec3(0.98, 1.04, 0.92), smoothstep(0.0, 0.7, y));
  vHalmY = y;
  vec2 flaeche = vec2(-quer.y, quer.x);
  if (dot(flaeche, neige) < 0.0) flaeche = -flaeche;
  vec2 n = -clamp(gefaelle, vec2(-0.8), vec2(0.8)) * 0.64 + flaeche * 0.30 * position.x * 0.5 - neige * 0.16 * y
    + ausweichRichtung * 0.22 * ausweichLage;
  vec3 objectNormal = normalize(vec3(n.x, 1.0, n.y));
`;

export function baueHalmfeld(feld: FeldUniforms) {
  const blatt = baueBlatt();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(blatt.index);
  geo.setAttribute('position', blatt.position);
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: blatt.position.count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const raster = halmRaster(HALM_WERTE.halme_je_buschel[HALME.stufe - 1]!);
  geo.setAttribute('aHalm', new THREE.InstancedBufferAttribute(raster, 3));
  geo.instanceCount = raster.length / 3;
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, AUSWEICH_UNIFORM, {
      uFeld: feld.uFeld, uTon: feld.uTon, uFeldUrsprung: feld.uFeldUrsprung, uMitte: feld.uMitte, uZeit: feld.uZeit, uKarte: feld.uKarte,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HALM_VERTEX_KOPF}`)
      .replace('#include <beginnormal_vertex>', HALM_VERTEX)
      .replace('#include <begin_vertex>', 'vec3 transformed = halmPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHalmFarbe;\nvarying float vHalmY;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = vHalmFarbe;')
      // Beide Seiten mit derselben nach oben gekippten Normale, wie bei den Karten.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= .18;
  reflectedLight.indirectSpecular *= .19;
  #if NUM_DIR_LIGHTS > 0
    float gegenlicht = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
    reflectedLight.directDiffuse *= .90 + .22 * gegenlicht * gegenlicht * vHalmY;
  #endif
  reflectedLight.indirectDiffuse *= .92;`);
  };
  material.customProgramCacheKey = () => 'brachland-halme-d1208';
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Halme';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, dispose: () => { geo.dispose(); material.dispose(); } };
}
