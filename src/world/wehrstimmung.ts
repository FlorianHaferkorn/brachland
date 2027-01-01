/**
 * BRACHLAND — Regenstimmung am Betonwehr (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Himmel mit Zeichnung, nasses dunkles Grün und hellere Schatten gelten nur bei Regen und nur um das Wehr. Die allgemeine Stimmung bleibt, wie sie ist.
 */
import beckenplan from '../../content/staubecken.json';
import { WEHRZIEL_AN } from './echt.js';

/** Wie stark sie gerade gilt, 0 bis 1: Regendecke mal Nähe der Kamera. Dieselbe Liste liegt als Uniform im Himmel und im Nebelbaustein. */
export const WEHRSTIMMUNG = new Float32Array(1);
/** Mitte des Wehrs; bis `voll` Meter gilt sie ganz, bei `ende` nicht mehr. */
export const STIMMUNGSORT = { x: 1087, z: 860, voll: 55, ende: 95 } as const;
export function setzeWehrstimmung(x: number, z: number, decke: number): void {
  const t = Math.max(0, Math.min(1, (Math.hypot(x - STIMMUNGSORT.x, z - STIMMUNGSORT.z) - STIMMUNGSORT.voll) / (STIMMUNGSORT.ende - STIMMUNGSORT.voll)));
  WEHRSTIMMUNG[0] = decke * (1 - t * t * (3 - 2 * t));
}

/** Im Himmelsshader als `wehrSonne`: Richtung zur Sonne (x Ost, z Süd) und Stärke des warmen Spalts unter der Wolkendecke, dazu der Faktor für die Himmelskugel (`WEHRLICHT`). */
export const WEHRSONNE = new Float32Array(4);
const stufe = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Nur bei niedriger Sonne: voll bis 6° Höhe, weg ab 14°; nach dem Untergang bis -2° voll, ab -6° weg. Richtung und Höhe vom wahren Stand der Sonne, in Grad. */
export function setzeWehrsonne({ azimut, hoehe }: { azimut: number; hoehe: number }, himmel: number): void {
  const a = azimut * Math.PI / 180;
  WEHRSONNE[0] = Math.sin(a); WEHRSONNE[1] = -Math.cos(a); WEHRSONNE[2] = stufe(-6, -2, hoehe) * (1 - stufe(6, 14, hoehe)); WEHRSONNE[3] = himmel;
}

/** D1788, Versuch P1: Rund ums Wehr entfällt die Kantenschattierung auf hellen Flächen wie im Ortslicht, sonst reiht sie dunkle Punkte an den Wasserfuß.
 * Anteil 0 bis 1 nach dem Abstand der Kamera zu diesem Rechteck, weich über 12 m wie `ortsnaehe`; ohne `wehrziel=1` null. Gilt bei jedem Wetter. */
export const KANTENORT = { x0: 1060, x1: 1108, z0: 830, z1: 882, rand: 12 } as const;
export function wehrkantenlicht(x: number, z: number, an: boolean = WEHRZIEL_AN): number {
  const K = KANTENORT, t = Math.min(1, Math.hypot(Math.max(K.x0 - x, 0, x - K.x1), Math.max(K.z0 - z, 0, z - K.z1)) / K.rand);
  return an ? 1 - t * t * (3 - 2 * t) : 0;
}

/** Schlammweg im Bodenshader: getretene Rinne auf der kartierten Linie, darin Trittlöcher mit Regenwasser, zum Gras hin ausgefranst. */
export function schlammwegGlsl(text: string, grasfern: boolean): string {
  const { linie, breit } = beckenplan.flut.wehr.ziel.umgebung.schlammweg, f = (v: number) => v.toFixed(3), xs = linie.map(p => p[0]!), zs = linie.map(p => p[1]!), rand = breit * 2;
  const strecken = linie.slice(1).map((b, i) => `wegAbstand = min(wegAbstand, wehrStrecke(o, vec2(${f(linie[i]![0]!)},${f(linie[i]![1]!)}), vec2(${f(b[0]!)},${f(b[1]!)})));`).join(' ');
  return text.replace('#include <common>', '#include <common>\nfloat wehrStrecke(vec2 p, vec2 a, vec2 b) { vec2 d = b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }')
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  float wehrlache = 0.;
  if (vWeltPos.x > ${f(Math.min(...xs) - rand)} && vWeltPos.x < ${f(Math.max(...xs) + rand)} && vWeltPos.z > ${f(Math.min(...zs) - rand)} && vWeltPos.z < ${f(Math.max(...zs) + rand)}) {
    vec2 o = vWeltPos.xz; float wegAbstand = 99.; ${strecken}
    float grob = bodenRauschen(o*.9), mittel = bodenRauschen(o*3.1), fein = bodenRauschen(o*12.), lage = wegAbstand + .55*(grob-.5) + .30*(mittel-.5);
    float schlamm = 1.-smoothstep(${f(breit * .72)}, ${f(breit * 1.25)}, lage);
    wehrlache = (1.-smoothstep(${f(breit * .35)}, ${f(breit * .75)}, lage))*smoothstep(.54,.62,.6*bodenRauschen(o*.75+7.)+.4*mittel);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.092,.066,.042)*(.55+.55*mittel+.35*fein), schlamm);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.026,.022,.016), wehrlache);
    roughnessFactor = mix(mix(roughnessFactor,.55,schlamm),.07,wehrlache);${grasfern ? '\n    grasLicht *= 1.-schlamm;' : ''}
  }`)
    .replace('#include <lights_physical_fragment>', `normal = normalize(mix(normal, viewMatrix[1].xyz, wehrlache));
  #include <lights_physical_fragment>`)
    .replace('#include <opaque_fragment>', `
  // Wasser in den Trittlöchern spiegelt den Himmel nach Fresnel, n = 1,333; angenähert durch das indirekte Licht, abgesenkt auf den dunklen Himmel über dem Hang.
  #ifdef RE_IndirectDiffuse
    outgoingLight = mix(outgoingLight, irradiance*RECIPROCAL_PI*.55, wehrlache*(.02037+.97963*pow(1.-clamp(normalize(cameraPosition-vWeltPos).y,0.,1.),5.)));
  #endif
  #include <opaque_fragment>`);
}
