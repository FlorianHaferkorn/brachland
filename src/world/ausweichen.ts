/**
 * BRACHLAND — Pflanzen weichen der Spielfigur aus (D1206), Schalter `?ausweichen=1`, Vorgabe aus.
 *
 * Nicht der Körper schiebt die Pflanzen, sondern eine senkrechte Kapsel um die Figur, gegeben durch die letzten Orte
 * ihrer Füsse. Die CPU führt nur diese Spur (acht Punkte), die Verformung rechnet der Vertex-Shader dort, wo auch der
 * Wind rechnet. Zwischen den Punkten liegen Strecken: die Spur im Gras ist durchgehend, auch beim Rennen.
 * Nur Bild: Kollision und Spielregeln kennen die Spur nicht. Tiere und Gegner können später eigene Spuren beisteuern.
 *
 * Abweichung von der Wirklichkeit (D398): Echtes Gras bleibt niedergetreten liegen; hier steht es nach gut einer Sekunde
 * wieder, sonst bräuchte es ein Gedächtnis je Halm. Halme werden gekippt, nicht geknickt, ihre Länge bleibt erhalten.
 */
import * as THREE from 'three';
import WERTE_ROH from '../../content/ausweichen.json';
import type { Ausweichen } from '../data/schema.js';

/** Geprüft von `npm run validate`. */
export const AUSWEICH_WERTE = WERTE_ROH as Ausweichen;
export type AusweichArt = keyof Ausweichen['pflanzen'];

/** `an` ist für die Tests veränderlich; im Spiel steht es beim Laden fest. */
export const AUSWEICHEN = {
  an: typeof location !== 'undefined' && new URLSearchParams(location.search).get('ausweichen') === '1',
};

export const SPUR_PUNKTE = 5;
/** Unter diesem Weg gilt die Figur als stehend. */
const MINDESTWEG = .06;
/** Ein weiterer Satz in einem Bild ist eine Versetzung, keine Bewegung. */
const SPRUNGWEITE = 4;

const weich = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Wie stark ein Ort noch gedrückt ist, `alter` Sekunden nachdem die Figur ihn verlassen hat. */
export function abklingen(alter: number, rueckstellzeit: number): number {
  return 1 - weich(0, rueckstellzeit, alter);
}

export interface Spurpunkt { x: number; y: number; z: number; gewicht: number }
interface Ort { x: number; y: number; z: number; alter: number }

/** Die letzten Orte der Füsse. Punkt 0 ist immer die Figur selbst, danach vom jüngsten zum ältesten. */
export function baueSpur(rueckstellzeit = AUSWEICH_WERTE.rueckstellzeit_s) {
  // Sechs volle Takte zwischen Eintrag und Verdrängung: Der verdrängte Punkt hat dann sicher kein Gewicht mehr.
  const takt = rueckstellzeit / (SPUR_PUNKTE - 2);
  const alt: Ort[] = [];
  let seit = 0;
  const jetzt: Ort = { x: 0, y: 0, z: 0, alter: 0 };
  return {
    schritt(dt: number, x: number, y: number, z: number): void {
      if (Math.hypot(x - jetzt.x, z - jetzt.z) > SPRUNGWEITE) alt.length = 0;
      jetzt.x = x; jetzt.y = y; jetzt.z = z;
      seit += dt;
      for (const p of alt) p.alter += dt;
      const letzter = alt[0];
      if (!letzter) { alt.unshift({ x, y, z, alter: 0 }); seit = 0; return; }
      const weg = Math.hypot(x - letzter.x, y - letzter.y, z - letzter.z);
      // Im Stand altert der jüngste Punkt nicht, sonst richtete sich die Stelle beim Losgehen auf einen Schlag auf.
      if (weg < MINDESTWEG) letzter.alter = 0;
      else if (seit >= takt) {
        alt.unshift({ x, y, z, alter: 0 });
        alt.length = Math.min(alt.length, SPUR_PUNKTE - 1);
        seit = 0;
      }
    },
    /** Immer genau `SPUR_PUNKTE` Einträge; fehlende liegen gewichtslos auf dem ältesten. */
    punkte(): Spurpunkt[] {
      const liste: Spurpunkt[] = [{ x: jetzt.x, y: jetzt.y, z: jetzt.z, gewicht: 1 }];
      for (const p of alt) liste.push({ x: p.x, y: p.y, z: p.z, gewicht: abklingen(p.alter, rueckstellzeit) });
      while (liste.length < SPUR_PUNKTE) liste.push({ ...liste[liste.length - 1]!, gewicht: 0 });
      return liste;
    },
  };
}

/**
 * Halm oder Trieb um die Wurzel kippen: `rel` ist der Punkt relativ zum Fuss, `schubX/Z` der seitliche Anteil der Länge.
 * Der Abstand zum Fuss bleibt gleich, und die Spitze taucht nicht in den Boden. Dieselbe Rechnung steht im GLSL.
 */
export function neige(rel: readonly [number, number, number], schubX: number, schubZ: number): [number, number, number] {
  const laenge = Math.hypot(...rel);
  let x = rel[0] + schubX * laenge, z = rel[2] + schubZ * laenge;
  const quer = Math.hypot(x, z), grenze = laenge * .97;
  if (quer > grenze) { x *= grenze / quer; z *= grenze / quer; }
  return [x, Math.sqrt(Math.max(0, laenge * laenge - x * x - z * z)), z];
}

/** Uniforms aller Pflanzenmaterialien. `uAusweichKreis` (Mitte, Radius) erspart allen übrigen Pflanzen die Schleife. */
export const AUSWEICH_UNIFORM = {
  uAusweichSpur: { value: Array.from({ length: SPUR_PUNKTE }, () => new THREE.Vector4()) },
  uAusweichKreis: { value: new THREE.Vector3(0, 0, -1) },
};

const spur = baueSpur();

/** Je Bild mit dem Ort der Füsse. */
export function ausweichSchritt(dt: number, ort: { x: number; y: number; z: number } | undefined, ziel = spur, uniforms = AUSWEICH_UNIFORM): void {
  if (!ort) return;
  ziel.schritt(dt, ort.x, ort.y, ort.z);
  const punkte = ziel.punkte();
  punkte.forEach((p, i) => uniforms.uAusweichSpur.value[i]!.set(p.x, p.y, p.z, p.gewicht));
  // Mitte der Spur statt Figur: beim Rennen liegt alles hinter ihr, ein Kreis um die Füsse wäre doppelt so gross.
  const wirksam = punkte.filter(p => p.gewicht > 0);
  let links = ort.x, rechts = ort.x, hinten = ort.z, vorn = ort.z;
  for (const p of wirksam) { links = Math.min(links, p.x); rechts = Math.max(rechts, p.x); hinten = Math.min(hinten, p.z); vorn = Math.max(vorn, p.z); }
  const x = (links + rechts) / 2, z = (hinten + vorn) / 2;
  let weit = 0;
  for (const p of wirksam) weit = Math.max(weit, Math.hypot(p.x - x, p.z - z));
  uniforms.uAusweichKreis.value.set(x, z, weit + Math.max(AUSWEICH_WERTE.radius_m, AUSWEICH_WERTE.strauchradius_m));
}

const zahl = (n: number): string => n.toFixed(3);

/** Schub aus der Spur an einer Stelle. `unten`/`oben` begrenzen die Höhe, `radius` den Abstand. */
const SCHUB_GLSL = /* glsl */ `
uniform vec4 uAusweichSpur[${SPUR_PUNKTE}];
uniform vec3 uAusweichKreis;
vec2 ausweichSchub(vec3 ort, float radius, float spitze, float tiefe) {
  vec2 summe = vec2(0.0);
  float gewicht = 0.0, hoechst = 0.0;
  for (int i = 0; i < ${SPUR_PUNKTE - 1}; i++) {
    vec4 a = uAusweichSpur[i], b = uAusweichSpur[i + 1];
    vec2 ab = b.xz - a.xz;
    vec4 p = mix(a, b, clamp(dot(ort.xz - a.xz, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0));
    vec2 weg = ort.xz - p.xz;
    float d = length(weg);
    float w = p.w * (1.0 - smoothstep(0.45 * radius, radius, d));
    // Füsse über der Spitze: nichts. Pflanze über dem Kopf (anderes Stockwerk): nichts.
    w *= smoothstep(0.0, tiefe, spitze - p.y) * (1.0 - smoothstep(${zahl(AUSWEICH_WERTE.figurhoehe_m - .3)}, ${zahl(AUSWEICH_WERTE.figurhoehe_m)}, ort.y - p.y));
    summe += weg / max(d, 0.08) * w;
    gewicht += w;
    hoechst = max(hoechst, w);
  }
  return summe / max(gewicht, 1e-4) * hoechst;
}
`;

/** Vertexshader-Teile des Grasteppichs. Die kleine Streuung der Wurzel hält auch den Halm unter dem Stiefel unten. */
export const AUSWEICH_GRAS_KOPF = SCHUB_GLSL + /* glsl */ `
vec3 ausweichHalm(vec3 halm, vec3 fuss, vec3 wurzel, float hoehe) {
  vec2 weit = wurzel.xz - uAusweichKreis.xy;
  if (dot(weit, weit) > uAusweichKreis.z * uAusweichKreis.z) return halm;
  vec2 streu = fract(sin(vec2(dot(wurzel.xz, vec2(12.9898, 78.233)), dot(wurzel.xz, vec2(39.346, 11.135)))) * 43758.5453) - 0.5;
  vec3 stelle = vec3(wurzel.x + 0.16 * streu.x, wurzel.y, wurzel.z + 0.16 * streu.y);
  vec2 schub = ausweichSchub(stelle, ${zahl(AUSWEICH_WERTE.radius_m)}, wurzel.y + hoehe, max(0.5 * hoehe, 0.05));
  if (schub == vec2(0.0)) return halm;
  vec3 rel = halm - fuss;
  float laenge = length(rel);
  vec2 quer = rel.xz + schub * ${zahl(AUSWEICH_WERTE.staerke)} * laenge;
  float q = length(quer);
  if (q > 0.97 * laenge) quer *= 0.97 * laenge / q;
  return fuss + vec3(quer.x, sqrt(max(0.0, laenge * laenge - dot(quer, quer))), quer.y);
}
`;

/** Aufruf im Grasteppich, nach `halmPos`; `ach`, `ort`, `boden`, `breite` und `hoehe` sind die Namen dort. */
export const AUSWEICH_GRAS_AUFRUF = /* glsl */ `
  halmPos = ausweichHalm(halmPos, vec3(ort.x + ach.x * position.x * breite, boden.r, ort.y + ach.y * position.x * breite),
                         vec3(ort.x, boden.r, ort.y), hoehe);`;

/** Instanzierte Pflanzen (Windmaterial): Kopf je Vertexshader, der Körper folgt nach dem Wind. */
export const AUSWEICH_PFLANZE_KOPF = SCHUB_GLSL;
export function ausweichPflanzeGlsl(art: AusweichArt): string {
  const p = AUSWEICH_WERTE.pflanzen[art];
  return /* glsl */ `
  #ifdef USE_INSTANCING
  {
    mat4 lage = modelMatrix * instanceMatrix;
    vec2 weit = lage[3].xz - uAusweichKreis.xy;
    float reich = uAusweichKreis.z + 2.0;
    if (dot(weit, weit) < reich * reich) {
      mat3 m = mat3(lage);
      vec3 rel = m * transformed;
      float weichheit = smoothstep(${zahl(p.starr_m)}, ${zahl(p.weich_m)}, length(vec3(rel.x, rel.y * ${zahl(p.hochanteil)}, rel.z)));
      // Den Druck auf halbem Weg zur Wurzel ablesen: Ein Wedel oder Zweig dreht sich so als Ganzes, statt zu verschmieren.
      vec3 stelle = lage[3].xyz + rel * vec3(0.5, 1.0, 0.5);
      vec2 schub = ausweichSchub(stelle, ${zahl(AUSWEICH_WERTE.strauchradius_m)}, stelle.y + 0.1, 0.25) * weichheit * ${zahl(p.weg_m)};
      // Höchstens rund 30 Grad um den Wurzelhals.
      schub *= min(1.0, 0.55 * length(rel) / max(length(schub), 1e-4));
      if (schub != vec2(0.0)) {
        // Gleiche Länge vom Wurzelhals: Der Trieb dreht sich weg und sinkt, er dehnt sich nicht.
        vec3 neu = vec3(rel.x + schub.x, rel.y, rel.z + schub.y);
        neu *= length(rel) / max(length(neu), 1e-4);
        transformed = (neu * m) / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
      }
    }
  }
  #endif
`;
}
