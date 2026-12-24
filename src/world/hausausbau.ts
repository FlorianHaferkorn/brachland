/**
 * Hausausbau (D759, `?hausausbau=1`): Dorfhäuser aus der Nähe und auf Straßenlänge.
 *
 * Zwei Schichten. Der gebündelte Hauskörper (`terrain.ts`) trägt Laibung, Bank und einfache Läden für jede
 * Entfernung. Innerhalb von `NAH_RADIUS` legt sich eine instanzierte Schicht darüber: Kreuzstockfenster mit
 * Sprossen, abgeschrägte Bank, Läden mit Rahmen und Lamellen. Beide nehmen Lage, Farbe und Öffnungswinkel aus
 * demselben Fensterplatz, deshalb springt beim Näherkommen nichts.
 */
import * as THREE from 'three';

/** Bei 32 m misst eine Lamelle noch zwei Bildpunkte; weiter weg trägt der Hauskörper das Bild allein. */
export const NAH_RADIUS = 32;
export const NAH_FENSTER = 140;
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
const ANSTRICHE = ['#6d7d61', '#6d7d61', '#5f7059', '#83503f', '#7d6449', '#6f7f84'];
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
  return new THREE.Color('#5a544c').lerp(new THREE.Color('#74503f'), rot).multiplyScalar(.82 + .28 * hell + .16 * (saat - .5));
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

type Punkt2 = readonly [number, number];
const netze = new WeakMap<object, Map<string, Punkt2[]>>();
const MASCHE = 40;
/**
 * D1088: Hausecke für den Efeu. `p` ist der geschlossene Umriss, `strasse` bewertet eine Wandnormale (1 zur Straße).
 * Efeu wurzelt gern in Außenecken; die Tür braucht Abstand, und die Ecke soll man vom Weg aus sehen.
 */
export function efeuEcke(p: readonly (readonly [number, number])[], strasse: (nx: number, nz: number) => number,
  tuerWand: number, saat: number): number {
  const n = p.length - 1;
  let beste = -1, wert = -Infinity;
  for (let c = 0; c < n; c++) {
    const a = p[(c + n - 1) % n], b = p[c], d = p[(c + 1) % n];
    const x1 = b[0] - a[0], z1 = b[1] - a[1], x2 = d[0] - b[0], z2 = d[1] - b[1];
    const l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2);
    if (l1 < 3.2 || l2 < 3.2) continue;
    if ((x2 * z1 - z2 * x1) / (l1 * l2) > -.5) continue;   // einspringend oder fast gerade
    const s1 = strasse(z1 / l1, -x1 / l1), s2 = strasse(z2 / l2, -x2 / l2);
    const tuer = (c === tuerWand || (c + n - 1) % n === tuerWand) ? .45 : 0;
    const w = Math.max(s1, s2) + .35 * Math.min(s1, s2) - tuer + .25 * ((saat * (c + 3) * 7.31) % 1);
    if (w > wert) { wert = w; beste = c; }
  }
  return beste;
}

/** Nächster Punkt des Wegenetzes im Umkreis von 40 m; Eingänge liegen dort, wo man ankommt. Das Netz wird je Welt einmal gebaut. */
export function naechsteStrasse(wege: readonly { punkte: readonly Punkt2[] }[], zuWelt: (a: number, b: number) => Punkt2, x: number, z: number): Punkt2 | null {
  let netz = netze.get(wege);
  if (!netz) {
    netz = new Map();
    for (const { punkte } of wege) for (let i = 1; i < punkte.length; i++) {
      const a = zuWelt(...punkte[i - 1]), b = zuWelt(...punkte[i]), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      for (let k = 0; k <= n; k++) {
        const p: Punkt2 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], schluessel = `${Math.floor(p[0] / MASCHE)}:${Math.floor(p[1] / MASCHE)}`;
        const feld = netz.get(schluessel);
        if (feld) feld.push(p); else netz.set(schluessel, [p]);
      }
    }
    netze.set(wege, netz);
  }
  let beste: Punkt2 | null = null, weite = MASCHE * MASCHE;
  const ix = Math.floor(x / MASCHE), iz = Math.floor(z / MASCHE);
  for (let i = ix - 1; i <= ix + 1; i++) for (let k = iz - 1; k <= iz + 1; k++) for (const p of netz.get(`${i}:${k}`) ?? []) {
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (d < weite) { weite = d; beste = p; }
  }
  return beste;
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

/** Wertrauschen ohne Sinus, alle vier Ecken in einem Zug (Streuwert nach Hoskins). Unter der Bandgrenze entfällt die Rechnung
 * ganz. Gemessen auf `stueck-dorf`: Mit dem Sinusrauschen des Verfalls kostete die Farbe rund 1,4 von 37 B/s. */
export const AUSBAU_RAUSCHEN = /* glsl */ `
float ausbauRauschen(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  vec4 x = fract(vec4(i.x, i.x + 1.0, i.x, i.x + 1.0) * .1031), y = fract(vec4(i.yy, i.yy + 1.0) * .1031), z = x;
  vec4 d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  vec4 h = fract((x + y + 2.0 * d) * (z + d));
  vec2 zeile = mix(h.xz, h.yw, f.x);
  return mix(zeile.x, zeile.y, f.y);
}
float ausbauFein(vec2 p, float dichte) {
  float breite = verfallPixel * dichte;
  if (breite > .78) return .5;
  return mix(ausbauRauschen(p), .5, smoothstep(.26, .78, breite));
}
`;

/** Schlusslage im Hausmaterial, nach Verfall und Brettfugen; benutzt deren Bandgrenze und Projektion. */
export const AUSBAU_FARBE = /* glsl */ `
  if (scanR < 2.5) {
    vec2 ausbauM = vec2(dot(vHausPos, scanT), dot(vHausPos, scanB));
    float frei = 1.0 - efeuDeckung;
    float gross = ausbauRauschen(ausbauM * .21 + 3.0);
    if (scanR > 1.5) {
      // Umgedeckte Felder, Wasserbahnen in Falllinie, helle Krustenflechten. Alles in Metern, unter vier Pixeln gemittelt.
      float bahn = ausbauFein(ausbauM * vec2(1.7, .13), 1.7);
      float reihen = ausbauFein(ausbauM * vec2(2.1, 3.2), 3.2);
      float flechte = ausbauFein(ausbauM * 6.1 + 9.0, 6.1);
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
      float lage = ausbauFein(ausbauM * vec2(.8, 1.3) + 21.0, 1.3);
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(.98, .93, .84), vec3(1.24, 1.20, 1.10), .55 * gross + .45 * lage), frei);
      // Wandfuß: Spritzwasser und aufsteigende Feuchte dunkeln den Kalk, Algen färben ihn grün.
      // Über 1,45 m reicht kein Spritzwasser; am bewohnten Haus bleibt dort nichts zu rechnen.
      if (vHoehe < 1.45 || vStufe > .5) {
      vec2 wandM = vec2(ausbauM.x, vHausPos.y);
      float zug = ausbauRauschen(wandM * vec2(.62, .4) + 11.0), krume = ausbauFein(wandM * 3.4 + 2.0, 3.4);
      float spritz = 1.0 - smoothstep(.12, .95, vHoehe - .55 * (zug - .35) + .22 * (krume - .5));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(.60, .57, .46), .85 * spritz * frei);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .095, .048), spritz * smoothstep(.42, .72, krume * .5 + zug * .5) * .5 * frei);
      float haftRest = .52 * zug + .30 * krume - .52 - .34 * smoothstep(.10, 1.1, vHoehe) + .05 * vStufe;
      if (vStufe > .5 && haftRest > -.22) {
        // Abgeplatzter Putz am Fuß zeigt das Ziegelmauerwerk. 25 x 6,5 cm mit 1 cm Fuge, halber Versatz je Schar.
        float splitter = ausbauFein(wandM * vec2(9.0, 12.0), 12.0);
        float haft = haftRest + .22 * splitter;
        float bruch = smoothstep(0.0, .025, haft) * frei;
        if (bruch > 0.0) {
          vec2 stein = wandM / vec2(.26, .075);
          float schar = floor(stein.y); stein.x += .5 * mod(schar, 2.0);
          vec2 rand = min(fract(stein), 1.0 - fract(stein)) * vec2(.26, .075);
          float schaerfe = max(.004, verfallPixel);
          float fuge = 1.0 - smoothstep(.005, .005 + schaerfe, min(rand.x, rand.y));
          float brand = verfallHash(vec2(floor(stein.x), schar));
          vec3 ziegel = mix(vec3(.20, .105, .068), vec3(.29, .175, .12), brand) * (.72 + .5 * krume);
          ziegel = mix(ziegel, vec3(.23, .21, .17), fuge * (1.0 - smoothstep(.02, .06, verfallPixel)));
          // Die Putzkante steht 2 cm vor und wirft einen schmalen Schatten in die Ausbruchstelle.
          ziegel *= .55 + .45 * smoothstep(.01, .055, haft);
          diffuseColor.rgb = mix(diffuseColor.rgb, ziegel * mix(1.0, .62, spritz), bruch);
        }
      }
      }
    }
  } else if (scanR < 3.5) {
    // Der Sockel aus Bruchstein und Mörtel ist grau, nicht schwarz; unten setzt er Moos an.
    float sockelmoos = ausbauFein(vec2(vHausPos.x + vHausPos.z, vHausPos.y) * vec2(1.1, 2.3), 2.3);
    diffuseColor.rgb = mix(diffuseColor.rgb * 1.7, vec3(.135, .125, .10), .4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .088, .040), smoothstep(.45, .75, sockelmoos) * .55);
  } else if (scanR > 4.5) {
    // Ungeputzte Scheiben: Staub und Kalkränder fangen Licht, sonst liest sich jedes Fenster als schwarzes Loch.
    vec2 scheibe = vec2(vHausPos.x + vHausPos.z, vHausPos.y);
    float staub = .55 * ausbauRauschen(scheibe * vec2(1.3, .9)) + .45 * ausbauFein(scheibe * vec2(9.0, 3.4), 9.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.125, .128, .112), .18 + .62 * staub * staub);
  }
`;

/** Laube des Inntaler Hauses: Boden auf Balkenköpfen, Brüstung aus gesägten Brettern. Maße in Metern. */
export interface Laubenplatz {
  /** Beginn und Ende entlang der Wand. */
  von: number; bis: number;
  /** Oberkante des Bodens; auf Höhe der Geschossdecke. */
  y: number;
  tiefe: number;
  /** Mitte des Fensters, unter dem die Füllung der Balkontür sitzt, mit Unterkante und Breite. */
  tuer?: { u: number; bis: number; breite: number };
  /** Verfallsstufe 0 bis 2. */
  stufe: number; saat: number;
}
export const BRUESTUNG = .95, LAUBENPLATZ = .55;
/** Balkentiefe endet unter dem Dachvorsprung, sonst stünde die Laube im Regen. Ohne genug Vorsprung keine Laube. */
export const laubentiefe = (dachvorsprung: number): number => {
  const t = Math.min(1.05, dachvorsprung - .12);
  return t >= LAUBENPLATZ ? t : 0;
};

type Kasten = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, farbe: THREE.Color, nurSchau?: boolean) => void;
export function baueSchaulaube(kasten: Kasten, l: Laubenplatz, toene: readonly THREE.Color[]): number {
  let h = Math.floor(l.saat * 4294967295) | 1, bretter = 0;
  const wurf = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
  const { von, bis, y, tiefe } = l, dunkel = toene[0], hell = toene[toene.length - 1], weit = bis - von;
  // Deckenbalken stehen als Köpfe vor und tragen den Boden, rund alle 1,6 m.
  const koepfe = Math.max(2, Math.round(weit / 1.6) + 1);
  for (let i = 0; i < koepfe; i++) {
    const u = von + .12 + (weit - .24) * i / (koepfe - 1);
    kasten(u - .08, u + .08, y - .27, y - .05, .0, tiefe - .10, dunkel);
  }
  kasten(von, bis, y - .05, y, .0, tiefe, toene[1]);
  kasten(von - .03, bis + .03, y - .13, y + .05, tiefe - .04, tiefe + .03, dunkel);
  const pfosten = Math.max(1, Math.round(weit / 2.6));
  for (let i = 0; i <= pfosten; i++) {
    const u = von + .05 + (weit - .1) * i / pfosten;
    kasten(u - .05, u + .05, y, y + BRUESTUNG, tiefe - .10, tiefe, dunkel);
  }
  const lauf = (a: number, b: number) => {
    kasten(a, b, y + BRUESTUNG, y + BRUESTUNG + .06, tiefe - .12, tiefe + .05, hell);
    kasten(a, b, y + .10, y + .17, tiefe - .07, tiefe - .02, dunkel);
  };
  // An aufgegebenen Häusern fehlt ein Feld samt Handlauf, einzelne Bretter fehlen überall mit dem Alter.
  const luecke = l.stufe >= 2 && pfosten > 1 ? Math.floor(wurf() * pfosten) : -1;
  for (let f = 0; f < pfosten; f++) {
    const a = von + .05 + (weit - .1) * f / pfosten, b = von + .05 + (weit - .1) * (f + 1) / pfosten;
    if (f === luecke) continue;
    lauf(a, b);
    const zahl = Math.max(2, Math.round((b - a) / .19)), schritt = (b - a) / zahl;
    for (let i = 0; i < zahl; i++) {
      const ton = toene[Math.floor(wurf() * toene.length)], fehlt = wurf() < .09 * l.stufe, kurz = wurf() < .06 * l.stufe;
      if (fehlt) continue;
      const u = a + (i + .5) * schritt;
      kasten(u - schritt * .39, u + schritt * .39, y + .06, y + BRUESTUNG - (kurz ? .35 : .02), tiefe - .02, tiefe + .012, ton, true);
      bretter++;
    }
  }
  for (const [u, s] of [[von, 1], [bis, -1]] as const) {
    kasten(Math.min(u, u + s * .06), Math.max(u, u + s * .06), y + BRUESTUNG, y + BRUESTUNG + .06, .0, tiefe - .12, hell);
    for (let i = 0, zahl = Math.max(2, Math.round(tiefe / .2)); i < zahl; i++) {
      const v = tiefe * (i + .5) / zahl;
      kasten(Math.min(u + s * .01, u + s * .04), Math.max(u + s * .01, u + s * .04), y + .06, y + BRUESTUNG, v - .07, v + .07, toene[(i * 2) % toene.length]);
    }
  }
  if (l.tuer) {
    const { u, bis: oben, breite } = l.tuer, r = breite / 2;
    kasten(u - r - .09, u + r + .09, y, oben - .16, .0, .035, dunkel);
    for (const s of [-1, 1]) kasten(u + s * r / 2 - r / 2 + .05, u + s * r / 2 + r / 2 - .05, y + .14, oben - .28, .035, .06, toene[2]);
  }
  return bretter;
}
