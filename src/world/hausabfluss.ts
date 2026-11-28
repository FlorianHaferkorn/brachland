/** Das abgerissene Regenrohr und seine Ablagerung teilen die Lage mit den Feuchtemasken. */
import { Box2, Color, Vector2 } from 'three';
import inhalt from '../../content/milbinger-substanz.json';
import { baueFassadenFallrohr, type HausQuad } from './hausbauteil.js';

const daten = inhalt.hausabfluss;
const [a, b] = daten.traufkante;
const laenge = Math.hypot(b[0] - a[0], b[1] - a[1]);
const tx = (b[0] - a[0]) / laenge, tz = (b[1] - a[1]) / laenge;
const nx = -tz, nz = tx;
const station = daten.rohrstation;
const x = a[0] + tx * station, z = a[1] + tz * station;
const start: [number,number] = [x + nx * .19, z + nz * .19];
const [ex, ez] = daten.laufende;
const distanz = Math.hypot(ex - start[0], ez - start[1]);
const dx = (ex - start[0]) / distanz, dz = (ez - start[1]) / distanz;
const rohr = new Color('#585649'), rost = new Color('#654932');
const steine = ['#777266', '#6c665a', '#83776a', '#625f54'].map(f => new Color(f));
type Punkt = [number, number, number];

/** Die geringe Krümmung folgt der offenen Gartenkante. Das Gerinne weitet sich am Belagrand. */
const knick = (t: number) => .39 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
const breite = (t: number) => .10 + .33 * t * t + .21 * Math.exp(-12 * t);

/** Der nackte Kern der Ausspülung steckt in der vorhandenen ortsfesten Grasdichte-Maske. */
export function abflussGrasmaske() {
  const rahmen = new Box2().setFromPoints([new Vector2(...start), new Vector2(ex, ez)]).expandByScalar(.8);
  const enthaelt = (px: number, pz: number) => {
    const u = px-start[0], v = pz-start[1], t = (u*dx + v*dz)/distanz;
    return t >= 0 && t <= 1 && Math.abs(v*dx-u*dz-knick(t)) < .08 + .74*breite(t);
  };
  return { rahmen, enthaelt };
}

export function baueHausabfluss(quad: HausQuad, boden: number, hoeheAn: (x: number, z: number) => number) {
  const welt = (u: number, y: number, v: number): Punkt => [a[0] + tx*u + nx*v, y, a[1] + tz*u + nz*v];
  const grund = hoeheAn(...start);
  const rinne = boden + a[2] + (b[2]-a[2]) * station / laenge - daten.rinnenbodenUnterWandkopf;
  // Das untere Rohrstück fehlt. Der rostige Muffenrand beendet das obere Rohr rund 2,6 m über Grund.
  baueFassadenFallrohr(quad, welt, station, [[rinne,daten.rinnenausladung], [rinne-.19,daten.rinnenausladung], [rinne-.63,.12], [grund+2.60,.12]], rohr);
  for (const y of [grund+2.60, grund+4.04, rinne-.79]) {
    baueFassadenFallrohr(quad, welt, station, [[y+.065,.12],[y,.12]], rost, .062);
    quad(welt(station-.035,y,0),welt(station-.035,y,.12),welt(station+.035,y,.12),welt(station+.035,y,0),rost,[0,1,0]);
  }
  // Im Spritztrichter bleibt gröberer Kies liegen; am Ende tritt Feinkies seitlich aus dem Lauf.
  let saat = daten.haus;
  const zufall = () => ((saat = (Math.imul(saat,1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 96; i++) {
    const t = Math.pow(zufall(), 1.6) * .94, kante = (zufall() < .5 ? -1 : 1) * (.38 + zufall()*.78);
    const quer = knick(t) + breite(t)*kante;
    const px = start[0]+dx*t*distanz-dz*quer, pz = start[1]+dz*t*distanz+dx*quer;
    const r = (.019 + .062 * zufall()) * (1 - .47*t), winkel = zufall()*Math.PI;
    const hoehe = r * (.36 + .46*zufall()), farbe = steine[i % steine.length];
    const spitze: Punkt = [px+r*.12,hoeheAn(px,pz)+hoehe,pz];
    const rand: Punkt[] = [];
    for (let k = 0; k < 4; k++) {
      const w = winkel + k*2*Math.PI/4, radius = r*(.8 + .4*zufall());
      const sx=px+Math.cos(w)*radius, sz=pz+Math.sin(w)*radius*.77;
      rand.push([sx,hoeheAn(sx,sz)-.003,sz]);
    }
    quad(spitze,rand[0],rand[1],rand[2],farbe,[0,1,0]);
    quad(spitze,rand[2],rand[3],rand[0],farbe,[0,1,0]);
  }
}

// Ortskonstanten aus derselben Bauakte ins Material backen. Keine Uniformupdates je Bild.
const vec2 = (u: number, v: number) => `vec2(${u.toFixed(5)}, ${v.toFixed(5)})`;
export const ABFLUSS_WAND_VERTEX = `
  vec2 bezug = (modelMatrix * vec4(transformed, 1.0)).xz - ${vec2(x,z)};
  vRohr = vec4(dot(bezug,${vec2(tx,tz)}), dot(bezug,${vec2(nx,nz)}), zustand.y,
    float(rolle < .5 || abs(rolle - 3.0) < .4));
`;

export const ABFLUSS_WAND = /* glsl */ `
  if (abs(vRohr.x) < 1.87 && abs(vRohr.y) < .19 && vRohr.w > .99 && vRohr.z < 6.9) {
    float h = max(vRohr.z,0.0);
    float fuss = 1.0-smoothstep(.13,1.15,h);
    float leck = 1.0-smoothstep(2.45,2.70,h);
    float aussen = .065 + .29*leck + .69*fuss;
    float fleck = rohrKorn(vRohr.xz * vec2(6.7,1.65)), laeufer = rohrKorn(vRohr.xz * vec2(27.0,3.6));
    float dist = abs(vRohr.x + .15*(fleck-.5) + .065*(laeufer-.5));
    float nass = (1.0-smoothstep(.04,aussen*(.8+.52*fleck),dist))*(.66+.32*laeufer);
    float salz = (1.0-smoothstep(.025,.11,abs(dist-aussen*.77))) * (leck*.55+fuss*.3) * smoothstep(.44,.69,laeufer);
    diffuseColor.rgb *= mix(vec3(1.0),vec3(.34,.39,.25),nass);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38,.37,.30), salz*.52);
    roughnessFactor = mix(roughnessFactor,.67,nass);
  }`;

export const ABFLUSS_KORN = /* glsl */ `
  float rohrHash(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*.1031);
    a += dot(a,a.yzx + 33.33);
    return fract((a.x+a.y)*a.z);
  }
  float rohrKorn(vec2 p) {
    vec2 g = floor(p), f = fract(p); f *= f*(3.0-2.0*f);
    return mix(mix(rohrHash(g),rohrHash(g+vec2(1,0)),f.x),mix(rohrHash(g+vec2(0,1)),rohrHash(g+vec2(1)),f.x),f.y);
  }`;

/** Begrenzte Materialmaske für Gartenboden und Asphalt mit derselben Anschlusslinie. */
export function auswaschungGlsl(ort: string, korn: string) {
  return /* glsl */ `
    vec2 vonRohr = ${ort} - ${vec2(...start)};
    float lauf = dot(vonRohr,${vec2(dx,dz)}) / ${distanz.toFixed(5)};
    float querLauf = dot(vonRohr,${vec2(-dz,dx)});
    float auswaschungRohr = 0.0;
    if (lauf > -.032 && lauf < 1.05 && abs(querLauf) < 1.05) {
      float t = clamp(lauf,0.0,1.0);
      float b = .10 + .33*t*t + .21*exp(-12.0*t);
      float d = abs(querLauf - .39*sin(t*6.28318)*sin(t*3.14159) + .085*(${korn}-.5));
      auswaschungRohr = (1.0-smoothstep(.20*b,b,d)) * smoothstep(-.032,.009,lauf)
        * (1.0-smoothstep(.91,1.05,lauf));
    }`;
}
