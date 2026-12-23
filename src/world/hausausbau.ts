/**
 * Hausausbau (D759, `?hausausbau=1`): Dorfhäuser aus der Nähe und auf Straßenlänge.
 *
 * Zwei Schichten. Der gebündelte Hauskörper (`terrain.ts`) trägt Laibung, Bank und einfache Läden für jede
 * Entfernung. Innerhalb von `NAH_RADIUS` legt sich eine instanzierte Schicht darüber: Kreuzstockfenster mit
 * Sprossen, abgeschrägte Bank, Läden mit Rahmen und Lamellen. Beide nehmen Lage, Farbe und Öffnungswinkel aus
 * demselben Fensterplatz, deshalb springt beim Näherkommen nichts.
 */
import * as THREE from 'three';

export const NAH_RADIUS = 48;
export const NAH_FENSTER = 200;
/** Regelmaß des Fensters in `terrain.ts`; andere Größen werden je Instanz gestreckt. */
export const FENSTER_BREITE = .9, FENSTER_HOEHE = 1.15;
export const LADEN_DICKE = .04;
/** Tiefe der Scheibe hinter der Wandflucht. */
const SCHEIBE = -.18;

/** `seite` von außen gesehen: −1 links, 1 rechts. */
export interface Ladenfluegel { seite: -1 | 1; breite: number; winkel: number }
export interface Fensterplatz {
  /** Mitte der Fensterunterkante in der Wandflucht, Weltmeter. */
  ort: readonly [number, number, number];
  normal: readonly [number, number];
  breite: number;
  hoehe: number;
  /** Abstand der Bandachse von der Fenstermitte und von der Wand. */
  angel: number;
  vorstand: number;
  laeden: readonly Ladenfluegel[];
  ladenfarbe: THREE.Color;
  rahmenfarbe: THREE.Color;
}

let sammler: ((f: Fensterplatz) => void) | null = null;
/** Der Hausbau meldet Fenster nur, solange ein Sammler gesetzt ist (Szene, Tests). */
export function setzeFenstersammler(s: ((f: Fensterplatz) => void) | null): void { sammler = s; }
export const meldeFenster = (f: Fensterplatz): void => { sammler?.(f); };

/** Übliche Anstriche an Läden im Alpenvorland, nach Häufigkeit; dazu ungestrichenes Holz. */
const ANSTRICHE = ['#64805a', '#64805a', '#557356', '#8a4a3a', '#7d6449', '#6d828a'];
export function ladenanstrich(saat: number): THREE.Color {
  return new THREE.Color(ANSTRICHE[Math.min(ANSTRICHE.length - 1, Math.floor(saat * ANSTRICHE.length))]);
}

/** Wie `VERFALL_FARBE` in `hausmaterial.ts` gestrichene Teile vergraut; die Nahschicht muss denselben Ton treffen. */
export function vergraut(farbe: THREE.Color, stufe: number, verfallen: boolean): THREE.Color {
  if (!verfallen || stufe < 1) return farbe.clone();
  const schwer = stufe >= 2 ? 1 : 0, l = .2126 * farbe.r + .7152 * farbe.g + .0722 * farbe.b;
  return farbe.clone().lerp(new THREE.Color(l * 1.02, l, l * .9), .36 + .38 * schwer).multiplyScalar(.89 - .17 * schwer);
}

/**
 * Dachfarbe aus dem Luftbild. Dunst und Überbelichtung machen Ziegel dort rosa und violett. Belastbar ist nur der
 * Rotanteil gegenüber Grün und Blau: Er trennt Tonziegel von grauer Deckung. Der Farbton kommt vom gealterten Material.
 */
export function ziegelfarbe(luftbild: string, saat: number): THREE.Color {
  const n = parseInt(luftbild.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  const rot = THREE.MathUtils.smoothstep(r / Math.max(1, (g + b) / 2), 1.04, 1.3);
  const hell = (r + g + b) / 765;
  return new THREE.Color('#5a544c').lerp(new THREE.Color('#7a4c39'), rot).multiplyScalar(.82 + .28 * hell + .16 * (saat - .5));
}

/** Tiefe eines Hausflügels aus Fläche und Umfang. Das umschließende Rechteck überschätzt sie bei Winkelhäusern stark. */
export function fluegeltiefe(p: readonly (readonly [number, number])[]): number {
  let flaeche = 0, umfang = 0;
  for (let i = 0; i < p.length; i++) {
    const [x, z] = p[i], [u, w] = p[(i + 1) % p.length];
    flaeche += (x * w - u * z) / 2; umfang += Math.hypot(u - x, w - z);
  }
  const halb = umfang / 2;
  return (halb - Math.sqrt(Math.max(0, halb * halb - 4 * Math.abs(flaeche)))) / 2;
}

/** Sammelt Quader und Vierecke, Ecken in Metern, von außen gesehen gegen den Uhrzeigersinn. */
class Bau {
  readonly ort: number[] = [];
  readonly normale: number[] = [];
  readonly ton: number[] = [];
  flaeche(a: number[], b: number[], c: number[], d: number[], ton: number) {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    for (const p of [a, b, c, a, c, d]) { this.ort.push(p[0], p[1], p[2]); this.normale.push(n.x, n.y, n.z); this.ton.push(ton, ton, ton); }
  }
  /** `neig` senkt die Vorderkante der Oberseite, `rueck` baut auch die Rückseite. */
  kasten(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ton = 1, neig = 0, rueck = false) {
    const v = y1 - neig;
    this.flaeche([x0, y0, z1], [x1, y0, z1], [x1, v, z1], [x0, v, z1], ton);
    this.flaeche([x0, y1, z0], [x0, v, z1], [x1, v, z1], [x1, y1, z0], ton);
    this.flaeche([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ton);
    this.flaeche([x0, y0, z0], [x0, y0, z1], [x0, v, z1], [x0, y1, z0], ton);
    this.flaeche([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, v, z1], ton);
    if (rueck) this.flaeche([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], ton);
  }
  geometrie(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.ort, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normale, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.ton, 3));
    return g;
  }
}

/** Kreuzstock: Blendrahmen, Kämpfer auf 60 % wie das einfache Fensterkreuz der Ferne, vier Flügel, Bank. */
export function fensterGeometrie(): THREE.BufferGeometry {
  const b = new Bau(), a = FENSTER_BREITE / 2, h = FENSTER_HOEHE, z = SCHEIBE + .004;
  for (const s of [-1, 1]) b.kasten(Math.min(s * a, s * (a - .05)), Math.max(s * a, s * (a - .05)), 0, h, z, z + .07);
  b.kasten(-a + .05, a - .05, 0, .06, z, z + .07);
  b.kasten(-a + .05, a - .05, h - .05, h, z, z + .07);
  const kaempfer = h * .6;
  b.kasten(-a + .05, a - .05, kaempfer - .028, kaempfer + .028, z, z + .085);
  b.kasten(-.026, .026, .06, h - .05, z, z + .078);
  for (const s of [-1, 1]) for (const [y0, y1, sprossen] of [[.06, kaempfer - .028, 1], [kaempfer + .028, h - .05, 0]] as const) {
    const i = s < 0 ? -a + .05 : .026, o = i + a - .076;
    b.kasten(i, i + .024, y0, y1, z, z + .05, .94); b.kasten(o - .024, o, y0, y1, z, z + .05, .94);
    b.kasten(i + .024, o - .024, y0, y0 + .03, z, z + .05, .94); b.kasten(i + .024, o - .024, y1 - .024, y1, z, z + .05, .94);
    if (sprossen) { const y = (y0 + y1) / 2; b.kasten(i + .024, o - .024, y - .011, y + .011, z, z + .032, .94); }
  }
  // Der Rahmen ist wettergrau, nicht weiß; sonst springt er vor die Fasche.
  for (let i = 0; i < b.ton.length; i++) b.ton[i] *= .62;
  // Bank mit Gefälle und Überstand; das Wasser tropft vor der Wand ab.
  b.kasten(-a - .13, a + .13, -.18, -.105, -.01, .145, .6, .02);
  b.kasten(-a, a, -.02, .012, SCHEIBE, .03, .62, .012);
  return b.geometrie();
}

/** Ein Flügel von 1 m Breite ab der Bandachse, nach links (−1) oder rechts (1); die Breite streckt die Instanz. */
export function ladenGeometrie(seite: -1 | 1): THREE.BufferGeometry {
  const b = new Bau(), h = FENSTER_HOEHE + .04, r = .14, d = LADEN_DICKE;
  b.kasten(0, r, 0, h, 0, d, 1, 0, true); b.kasten(1 - r, 1, 0, h, 0, d, 1, 0, true);
  const riegel = [[0, .09], [h * .46, h * .46 + .08], [h - .08, h]] as const;
  for (const [y0, y1] of riegel) b.kasten(r, 1 - r, y0, y1, 0, d, .97, 0, true);
  // Lamellen fallen nach außen ab. Dahinter bleibt es dunkel, ohne dass Licht durch den Laden scheint.
  for (const [u, o] of [[riegel[0][1], riegel[1][0]], [riegel[1][1], riegel[2][0]]] as const) {
    const n = Math.max(3, Math.round((o - u) / .062));
    for (let i = 0; i < n; i++) {
      const y0 = u + (o - u) * i / n, y1 = u + (o - u) * (i + 1) / n;
      b.flaeche([r, y0 - .004, d * .84], [1 - r, y0 - .004, d * .84], [1 - r, y1, d * .2], [r, y1, d * .2], .9);
      b.flaeche([r, y0 - .004, d * .3], [1 - r, y0 - .004, d * .3], [1 - r, y0 - .004, d * .84], [r, y0 - .004, d * .84], .4);
    }
    b.flaeche([1 - r, u, .002], [r, u, .002], [r, o, .002], [1 - r, o, .002], .7);
  }
  // Langbänder aus Schmiedeeisen.
  for (const y of [.13, h - .17]) b.kasten(-.02, .62, y, y + .035, d, d + .008, .22);
  // Gespiegelt als eigenes Netz: Eine negative Instanzgröße würde Vorder- und Rückseiten vertauschen.
  if (seite < 0) for (let i = 0; i < b.ort.length; i += 9) for (let k = 0; k < 3; k++) {
    for (const feld of [b.ort, b.normale]) [feld[i + 3 + k], feld[i + 6 + k]] = [feld[i + 6 + k], feld[i + 3 + k]];
    b.ort[i + k * 3] *= -1; b.normale[i + k * 3] *= -1;
  }
  return b.geometrie();
}

const q = new THREE.Quaternion(), dreh = new THREE.Quaternion(), HOCH = new THREE.Vector3(0, 1, 0);
export function fensterMatrix(f: Fensterplatz, ziel: THREE.Matrix4): THREE.Matrix4 {
  q.setFromAxisAngle(HOCH, Math.atan2(f.normal[0], f.normal[1]));
  return ziel.compose(new THREE.Vector3(...f.ort), q, new THREE.Vector3(f.breite / FENSTER_BREITE, f.hoehe / FENSTER_HOEHE, 1));
}
export function ladenMatrix(f: Fensterplatz, l: Ladenfluegel, ziel: THREE.Matrix4): THREE.Matrix4 {
  const [nx, nz] = f.normal, hy = f.hoehe / FENSTER_HOEHE;
  // Von außen gesehen läuft +x nach rechts: Tangente (nz, −nx).
  const tx = nz, tz = -nx, a = l.seite * f.angel;
  q.setFromAxisAngle(HOCH, Math.atan2(nx, nz)).multiply(dreh.setFromAxisAngle(HOCH, -l.seite * l.winkel));
  const ort = new THREE.Vector3(f.ort[0] + tx * a + nx * f.vorstand, f.ort[1] - .02, f.ort[2] + tz * a + nz * f.vorstand);
  return ziel.compose(ort, q, new THREE.Vector3(l.breite, hy, 1));
}

/** Gestrichenes Holz: Der Anstrich blättert an Kanten und unten zuerst, darunter liegt silbergraues Holz. */
export function anstrichMaterial(verlust: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAnstrich;\nvarying float vAnstrichSaat;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vAnstrich = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.);
  vAnstrichSaat = fract(dot(instanceMatrix[3].xz, vec2(.371, .617))) * 61.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAnstrich;
varying float vAnstrichSaat;
float anstrichHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float anstrichRauschen(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(anstrichHash(i), anstrichHash(i + vec2(1., 0.)), f.x), mix(anstrichHash(i + vec2(0., 1.)), anstrichHash(i + 1.), f.x), f.y);
}`).replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec2 p = vAnstrich.xy + vAnstrichSaat;
    float pixel = length(fwidth(vAnstrich.xy)), nah = 1. - smoothstep(.01, .04, pixel);
    float grob = anstrichRauschen(p * vec2(7., 2.6)), fein = mix(.5, anstrichRauschen(p * vec2(64., 11.)), nah);
    float ab = smoothstep(.60, .72, grob * .62 + fein * .38 + ${verlust.toFixed(2)} * (1.15 - vAnstrich.y));
    float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
    vec3 holz = vec3(.23, .205, .17) * (.62 + .7 * fein) * smoothstep(.0, .06, l + .03);
    diffuseColor.rgb = mix(diffuseColor.rgb * (.86 + .28 * grob), holz, ab * .8);
  }`);
  };
  m.customProgramCacheKey = () => `anstrich-759-${verlust.toFixed(2)}`;
  return m;
}

/** Schlusslage im Hausmaterial, nach Verfall und Brettfugen; benutzt deren Rauschen und Projektion. */
export const AUSBAU_FARBE = /* glsl */ `
  if (scanR < 2.5) {
    vec2 ausbauM = vec2(dot(vHausPos, scanT), dot(vHausPos, scanB));
    float frei = 1.0 - efeuDeckung;
    float gross = verfallRauschen(ausbauM * .21 + 3.0);
    if (scanR > 1.5) {
      // Umgedeckte Felder, Wasserbahnen in Falllinie, helle Krustenflechten. Alles in Metern, unter vier Pixeln gemittelt.
      float bahn = verfallFein(ausbauM * vec2(1.7, .13), 1.7);
      float reihen = verfallFein(ausbauM * vec2(2.1, 3.2), 3.2);
      float flechte = verfallFein(ausbauM * 6.1 + 9.0, 6.1);
      diffuseColor.rgb *= mix(vec3(.70, .72, .73), vec3(1.20, 1.11, 1.02), gross) * (.70 + .36 * bahn + .24 * reihen);
      float kruste = smoothstep(.56, .78, .46 * flechte + .34 * gross + .26 * bahn) * .42;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .26, .20) * (.7 + .6 * flechte), kruste);
    } else if (scanR > .5) {
      // Unter dem Dachüberstand bleibt Fichtenholz braun, erst die Wetterseite wird silbern.
      float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      vec3 braun = l * vec3(1.42, .94, .60);
      diffuseColor.rgb = mix(diffuseColor.rgb, braun, (.72 - .30 * gross) * frei);
    } else {
      // Kalk wird in Lagen gestrichen: helle Felder, warme Ausbesserungen, feine Haarrisse nur in der Nähe.
      float lage = verfallFein(ausbauM * vec2(.8, 1.3) + 21.0, 1.3);
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.98, .93, .84), vec3(1.24, 1.20, 1.10), .55 * gross + .45 * lage), frei);
    }
  } else if (scanR > 4.5) {
    // Ungeputzte Scheiben: Staub und Kalkränder fangen Licht, sonst liest sich jedes Fenster als schwarzes Loch.
    vec2 scheibe = vec2(vHausPos.x + vHausPos.z, vHausPos.y);
    float staub = .55 * verfallRauschen(scheibe * vec2(1.3, .9)) + .45 * verfallFein(scheibe * vec2(9.0, 3.4), 9.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.125, .128, .112), .18 + .62 * staub * staub);
  }
`;
