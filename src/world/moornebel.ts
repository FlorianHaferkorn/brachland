/**
 * Bodennebel im Moor (D1430). Er nutzt den Durchgang des Volumennebels (`scenes/Kontur.tsx`, halbe Auflösung).
 *
 * Strahlungsnebel: Der Boden kühlt aus, über ihm kondensiert eine flache Schicht. Ihre Dichte fällt mit der Höhe über dem
 * geglätteten Gelände (`exp(−h/HOEHE)`), in Senken liegt sie dichter. Je Bildpunkt läuft ein Strahl durch die Schicht. Licht
 * kommt vom Himmel (gleichmäßig) und von der Laterne; deren Anteil entlang des Strahls hat eine geschlossene Lösung,
 * ∫ σ·I/(4π r²) ds = σ·I/(4π D)·Δatan(s/D), D ist der Abstand des Strahls von der Laterne. Hinter der Torwand kommt keiner an.
 * Benannte Abweichung (D398): nur Einfachstreuung, gleichmäßig in alle Richtungen.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_GLSL } from './windfeld.js';
import * as THREE from 'three';
import { mulberry } from './wandschaden.js';

export const MOORNEBEL = { halb: 95, oben: 9, dichte: .042, hoehe: 1.15, schritte: 11, reichweite: 170, raster: 96 } as const;
/** Sichtweite im dichtesten Nebel nach Koschmieder, in Metern. */
export const sichtweite = (dichte: number = MOORNEBEL.dichte): number => 3.912 / dichte;

export interface Moornebel { uniforms: Record<string, { value: unknown }>; stelle(szene: THREE.Scene): boolean; entsorge(): void }

/** Tageszeit und Nebel für den Stadel. Als Ablage statt Eigenschaft: Sonst zeichnete React bei jeder Uhrzeit das ganze Gelände neu. */
export const MOORSTAND: { zeit: number; geheilt?: boolean; nebel?: Moornebel } = { zeit: .39 };

export function baueMoornebel(hoehe: (x: number, z: number) => number, x: number, z: number, laterne: THREE.Vector3, wand: { nx: number; nz: number }, licht: THREE.Color): Moornebel {
  const n = MOORNEBEL.raster, daten = new Float32Array(n * n), grob = new Float32Array(n * n), schritt = 2 * MOORNEBEL.halb / (n - 1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) daten[j * n + i] = hoehe(x - MOORNEBEL.halb + i * schritt, z - MOORNEBEL.halb + j * schritt);
  // Über rund 8 m geglättet: Kaltluft gleicht kleine Buckel aus und sammelt sich in den Senken.
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, g = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= n || v >= n) continue; const w = 1 / (1 + a * a + b * b); s += w * daten[v * n + u]; g += w; } grob[j * n + i] = s / g; }
  const halbe = new Uint16Array(n * n); grob.forEach((v, k) => { halbe[k] = THREE.DataUtils.toHalfFloat(v); });
  const karte = new THREE.DataTexture(halbe, n, n, THREE.RedFormat, THREE.HalfFloatType);
  karte.minFilter = karte.magFilter = THREE.LinearFilter; karte.needsUpdate = true;
  // Zufallsfeld zum Nachschlagen statt je Bildpunkt gerechnet. Die Saat ist gewählt: Anfangs liegen die Schwaden im Wald, nicht vor dem Tor.
  const wurf = mulberry(1734), feld = new THREE.DataTexture(Uint8Array.from({ length: 64 * 64 }, () => Math.floor(wurf() * 256)), 64, 64, THREE.RedFormat);
  feld.wrapS = feld.wrapT = THREE.RepeatWrapping; feld.minFilter = feld.magFilter = THREE.LinearFilter; feld.needsUpdate = true;
  const uniforms = {
    tSchwaden: { value: feld },
    tNebelboden: { value: karte }, uMitte: { value: new THREE.Vector4(x, z, MOORNEBEL.halb, Math.max(...grob) + MOORNEBEL.oben) }, uGrund: { value: Math.min(...grob) - 1 },
    uUmfeld: { value: new THREE.Color() }, uLaterne: { value: laterne }, uLaternenlicht: { value: licht }, uTorwand: { value: new THREE.Vector2(wand.nx, wand.nz) },
    uStunde: { value: 0 }, uWehen: { value: 0 },
  };
  let himmel: THREE.HemisphereLight | null = null;
  return {
    uniforms, entsorge: () => { karte.dispose(); feld.dispose(); },
    stelle(szene) {
      if (uniforms.uStunde.value < .004) return false;
      if (!himmel?.parent) { himmel = null; szene.traverse(o => { if (!himmel && o instanceof THREE.HemisphereLight) himmel = o; }); }
      // Mittlere Strahldichte um einen Tropfen: oben der Himmel, unten der dunkle Boden.
      // Seitlich fällt vor allem der blaue Himmel über dem Horizont ein; er gibt den Farbton.
      if (himmel) {
        const dunst = szene.fog?.color ?? himmel.color, hell = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
        uniforms.uUmfeld.value.copy(dunst).multiplyScalar(hell(himmel.color) / Math.max(1e-4, hell(dunst)) * himmel.intensity * .38 / Math.PI);
      }
      return !!himmel;
    },
  };
}

export const MOORNEBEL_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  __TIEFE__
  uniform vec2 uTanHalb;
  uniform mat4 uKameraWelt;
  uniform float uFrame;
  uniform sampler2D tNebelboden;
  uniform vec4 uMitte;      // Mitte x, z, halbe Kante, Oberkante
  uniform float uGrund, uStunde, uWehen;
  uniform vec3 uUmfeld, uLaterne, uLaternenlicht;
  uniform vec2 uTorwand;
  const int SCHRITTE = ${MOORNEBEL.schritte};

  uniform sampler2D tSchwaden;
  float schwaden(vec2 p) { return texture2D(tSchwaden, p / 64.).r; }
  float dichte(vec3 p) {
    vec2 q = (p.xz - uMitte.xy) / uMitte.z, rand = smoothstep(vec2(1.), vec2(.72), abs(q));
    float h = p.y - texture2D(tNebelboden, q * .5 + .5).r;
    // Schwaden von rund 14 und 5 m, sie treiben mit einem Hauch Wind.
    ${PHYSIK_AKTIV ? `vec2 mitwind = p.xz - uWehen * ${WIND_GLSL} * ${(PHYSIK.wind.tempo * PHYSIK.wind.moorfaktor).toFixed(7)};
    float s = .65 * schwaden(mitwind / 14.) + .35 * schwaden(mitwind / 5. + 7.);` : `float s = .65 * schwaden(p.xz / 14. + uWehen * vec2(.010, .004)) + .35 * schwaden(p.xz / 5. - uWehen * vec2(.016, -.009) + 7.);`}
    float hoch = ${MOORNEBEL.hoehe.toFixed(2)} * (.55 + 1.1 * s);
    return ${MOORNEBEL.dichte.toFixed(4)} * uStunde * rand.x * rand.y * (.35 + 1.3 * s) * exp(-max(h, 0.) / hoch);
  }

  void main() {
    float d = meter(vUv);
    vec3 blick = vec3((vUv * 2. - 1.) * uTanHalb, -1.);
    vec3 kam = (uKameraWelt * vec4(0., 0., 0., 1.)).xyz, ziel = (uKameraWelt * vec4(blick * d, 1.)).xyz, strahl = ziel - kam;
    float laenge = min(length(strahl), ${MOORNEBEL.reichweite.toFixed(1)});
    vec3 r = normalize(strahl), inv = 1. / (r + vec3(1e-6));
    vec3 lo = vec3(uMitte.x - uMitte.z, uGrund, uMitte.y - uMitte.z), hi = vec3(uMitte.x + uMitte.z, uMitte.w, uMitte.y + uMitte.z);
    vec3 t0 = (lo - kam) * inv, t1 = (hi - kam) * inv, tmin = min(t0, t1), tmax = max(t0, t1);
    float ein = max(max(max(tmin.x, tmin.y), tmin.z), 0.), aus = min(min(min(tmax.x, tmax.y), tmax.z), laenge);
    if (aus <= ein) { gl_FragColor = vec4(0.); return; }
    float zufall = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * vec2(5.588238), vec2(.06711056, .00583715))));
    // Vorn dichter proben als hinten.
    float T = 1., vorher = ein; vec3 summe = vec3(0.);
    float nahT = dot(uLaterne - kam, r), tLaterne = clamp(nahT, ein, aus), TLaterne = 1.;
    for (int i = 0; i < SCHRITTE; i++) {
      float a = (float(i) + 1.) / float(SCHRITTE), ende = ein + (aus - ein) * a * a * (.35 * a + .65), ds = ende - vorher;
      float tau = dichte(kam + r * (vorher + zufall * ds)) * ds, durch = exp(-tau);
      if (vorher <= tLaterne) TLaterne = T;
      summe += T * (1. - durch) * uUmfeld;
      T *= durch; vorher = ende;
    }
    // Laterne: nur der Teil des Strahls vor der Torwand.
    float D = max(length(kam + r * nahT - uLaterne), .06), an = ein, ab = aus;
    float neigung = dot(r.xz, uTorwand), grenze = -(dot(kam.xz - uLaterne.xz, uTorwand) + .34);
    if (abs(neigung) > 1e-4) { if (neigung > 0.) an = max(an, grenze / neigung); else ab = min(ab, grenze / neigung); } else if (grenze > 0.) ab = an;
    if (ab > an) {
      float bogen = atan((ab - nahT) / D) - atan((an - nahT) / D);
      summe += uLaternenlicht * (dichte(kam + r * tLaterne) * bogen / (12.566371 * D) * TLaterne);
    }
    gl_FragColor = vec4(summe, 1. - T);
  }
`;
