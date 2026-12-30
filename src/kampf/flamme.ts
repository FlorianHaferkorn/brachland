/**
 * D1381 — Gasflamme des Breitbrenners, Nachbrennen am Getroffenen, Glutfetzen, Funken und Rauch.
 *
 * Vorbild ist eine echte Propan-Butan-Flamme: An der Düse verbrennt vorgemischtes Gas blau und fast durchsichtig, weiter vorn fehlt Luft, der Russ
 * glüht gelb bis orange, und die Spitze reisst in Fetzen ab. Heisses Gas steigt, deshalb biegt sich die Flamme nach oben. Rauch gibt es wenig.
 * Das Blau ist satt und geht ins Violette; der Befall leuchtet blass eisblau (`PALETTE.befall.signal`) und türkis. `tests/flamme.test.ts` prüft den Abstand.
 *
 * Drei Zeichenaufrufe, alle nur, solange etwas brennt: der Strahl als Raumkörper (höchstens 36 Schritte durch ein kleines Rauschfeld; Karten sähen von hinten,
 * wo die Kamera steht, aus wie Pappe), Zungen am Getroffenen, Teilchen. Die Teilchen rechnet die Grafikkarte aus Startort, Tempo und Alter.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_FUNKTIONEN, WIND_GLSL, WINDZEIT } from '../world/windfeld.js';
import { WETTER_AN } from '../spiel/region.js';
import { WETTER } from '../spiel/wetter.js';
import * as THREE from 'three';
import { FLAMMENLICHT } from './flammenlicht.js';

/** Farben der Flamme, linear, mit Leuchtdichte. `glut`: über die Lebenszeit eines Fetzens von Gelb nach Dunkelrot, wie glühender Russ beim Abkühlen. */
export const FLAMMENFARBE = {
  duese: [0.055, 0.075, 1.0], rand: [1.0, 0.16, 0.015], mitte: [1.0, 0.36, 0.05], kern: [1.0, 0.68, 0.24],
  glut: [[1, 0.72, 0.28], [1, 0.34, 0.05], [0.55, 0.06, 0.008], [0.08, 0.006, 0.001]],
} as const;
const v3 = (f: readonly number[]) => `vec3(${f.map(x => x.toFixed(4)).join(',')})`;

const RAUSCHEN = 32;
/** Kachelndes Rauschen, zwei Kanäle: grob und fein. Fester Startwert, damit jedes Bild wiederholbar ist. */
function baueRauschen(): THREE.Data3DTexture {
  let z = 1234567; const zufall = () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 4294967296; };
  const n = RAUSCHEN, daten = new Uint8Array(n * n * n * 2);
  for (const [kanal, gitter] of [[0, 8], [1, 16]] as const) {
    const w = Float32Array.from({ length: gitter ** 3 }, zufall), g = (x: number, y: number, k: number) => w[((k % gitter) * gitter + (y % gitter)) * gitter + (x % gitter)], f = (t: number) => t * t * (3 - 2 * t);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const s = gitter / n, x = i * s, y = j * s, t = k * s, X = Math.floor(x), Y = Math.floor(y), T = Math.floor(t), a = f(x - X), b = f(y - Y), c = f(t - T), m = (p: number, q: number, r: number) => p + (q - p) * r;
      daten[((k * n + j) * n + i) * 2 + kanal] = 255 * m(m(m(g(X, Y, T), g(X + 1, Y, T), a), m(g(X, Y + 1, T), g(X + 1, Y + 1, T), a), b), m(m(g(X, Y, T + 1), g(X + 1, Y, T + 1), a), m(g(X, Y + 1, T + 1), g(X + 1, Y + 1, T + 1), a), b), c);
    }
  }
  const t = new THREE.Data3DTexture(daten, n, n, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const MISCHUNG = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false } as const;
const FARBVERLAUF = /* glsl */`
  vec3 russ(float h) { return h < 0.5 ? mix(${v3(FLAMMENFARBE.rand)}, ${v3(FLAMMENFARBE.mitte)}, h * 2.0) : mix(${v3(FLAMMENFARBE.mitte)}, ${v3(FLAMMENFARBE.kern)}, h * 2.0 - 1.0); }`;

/** Kasten um den Strahl, Meter: halbe Breite und was er über die Spitze hinausragt. */
const BREIT = 0.75, UEBER = 0.3;
const STRAHL_VERTEX = /* glsl */`
  uniform float uLaenge; varying vec3 vOrt;
  void main() { vOrt = vec3(position.x * ${BREIT}, position.y * (uLaenge + ${UEBER}), position.z * ${BREIT}); gl_Position = projectionMatrix * modelViewMatrix * vec4(vOrt, 1.0); }`;
const STRAHL_FRAGMENT = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D tRauschen; uniform float uLaenge, uKraft, uZeit, uWeit, uBoden, uHell; uniform vec3 uDuese, uAuf; uniform mat3 uDreh; varying vec3 vOrt;
  ${FARBVERLAUF}
  void main() {
    vec3 uAuge = uDreh * (cameraPosition - uDuese);
    vec3 r = normalize(vOrt - uAuge), inv = 1.0 / r, hoch = vec3(${BREIT}, uLaenge + ${UEBER}, ${BREIT}), tief = vec3(-${BREIT}, 0.0, -${BREIT});
    vec3 a = (tief - uAuge) * inv, b = (hoch - uAuge) * inv, lo = min(a, b), hi = max(a, b);
    float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z));
    if (t1 <= t0) discard;
    const int N = 36;
    float dt = (t1 - t0) / float(N), t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uZeit * 7.0));
    vec3 summe = vec3(0.0); float durch = 1.0;
    for (int i = 0; i < N; i++, t += dt) {
      vec3 p = uAuge + r * t; float y = p.y, l = y / uLaenge;
      if (dot(p, uAuf) < uBoden || l > 1.25) continue;
      // Auftrieb: Je weiter vorn, desto langsamer und heisser, desto mehr steigt sie.
      vec3 q = p - uAuf * 0.26 * l * l * uLaenge; q.y = y;
      float tempo = 7.0 - 3.0 * min(l, 1.0);
      vec2 g = texture(tRauschen, vec3(q.x * 1.5, y * 0.75 - uZeit * tempo * 0.75, q.z * 1.5)).rg;
      vec2 f = texture(tRauschen, vec3(q.z * 3.6 + 0.37, y * 1.7 - uZeit * tempo * 1.7, q.x * 3.6)).rg;
      float wild = (g.x - 0.5) * 1.5 + (f.y - 0.5) * 0.9;
      // Am Körper staut sie sich und weicht zur Seite aus.
      float stau = smoothstep(uWeit - 0.45, uWeit, y);
      float weit = 0.024 + y * 0.17 + stau * 0.16, rand = length(q.xz) / weit;
      float dicht = smoothstep(0.0, 0.55, 1.0 - rand + wild * smoothstep(0.02, 0.45, l) * 1.15);
      dicht *= smoothstep(${BREIT.toFixed(2)}, ${BREIT.toFixed(2)} * 0.75, max(abs(p.x), abs(p.z)));
      dicht *= smoothstep(1.05, 0.5, l + (g.y - 0.5) * 0.9 + (f.x - 0.5) * 0.35) * smoothstep(0.22, 0.0, y - uWeit);
      if (dicht < 0.004) continue;
      // Blau und durchsichtig an der Düse, dann Russ.
      float gelb = smoothstep(0.08, 0.46, l + wild * 0.14);
      float heiss = clamp(dicht * 1.25 - rand * 0.45 - l * 0.35 + 0.25 + wild * 0.35, 0.0, 1.0);
      vec3 licht = mix(${v3(FLAMMENFARBE.duese)} * (0.7 + 1.0 * smoothstep(0.9, 0.0, abs(rand - 0.5))) * max(0.0, 1.0 - l * 1.7), russ(heiss) * (0.40 + 0.8 * heiss * heiss), gelb);
      // Zwischen Blau und Russ ist die Flamme am dünnsten.
      float s = dicht * dt * (5.5 - 3.0 * gelb * (1.0 - gelb) * 4.0 * 0.6);
      summe += durch * max(licht, 0.0) * s * uHell; durch *= exp(-s * mix(0.12, 0.95, gelb));
      if (durch < 0.03) break;
    }
    float deck = 1.0 - durch;
    gl_FragColor = vec4(summe * uKraft, deck * uKraft);
  }`;

/** Zungen am Getroffenen: je Körper acht, stehend zur Kamera gedreht. */
const ZUNGEN = 8, KOERPER = 3;
const ZUNGE_VERTEX = /* glsl */`
  attribute vec4 aOrt; attribute vec2 aArt; varying vec2 vUv; varying vec2 vArt;
  void main() {
    vUv = uv; vArt = aArt;
    vec3 nah = cameraPosition - aOrt.xyz, seit = normalize(vec3(nah.z, 0.0, -nah.x));
    vec3 w = aOrt.xyz + seit * position.x * aOrt.w * 0.62 + vec3(0.0, (position.y + 0.42) * aOrt.w, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    if (aArt.x <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const ZUNGE_FRAGMENT = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D tRauschen; uniform float uZeit, uHell; varying vec2 vUv; varying vec2 vArt;
  ${FARBVERLAUF}
  void main() {
    float y = vUv.y, t = uZeit + vArt.y * 9.0;
    vec2 g = texture(tRauschen, vec3(vUv.x * 0.45 + vArt.y, y * 0.4 - t * 0.85, vArt.y * 3.0)).rg, f = texture(tRauschen, vec3(vUv.x * 1.1, y * 0.9 - t * 1.7, vArt.y * 5.0)).rg;
    float x = (vUv.x - 0.5) * 2.0 + (g.x - 0.5) * 1.5 * y, wild = (g.y - 0.5) * 0.9 + (f.x - 0.5) * 0.7;
    float breit = 0.62 * smoothstep(0.0, 0.18, y) * (1.0 - y * 0.75);
    float d = smoothstep(0.0, 0.7, 1.0 - abs(x) / max(breit, 0.02) + wild) * smoothstep(1.0, 0.35, y + wild * 0.75) * smoothstep(0.0, 0.1, y);
    d *= vArt.x; if (d < 0.01) discard;
    float h = clamp(d * 1.15 - y * 0.55 + 0.1, 0.0, 1.0);
    gl_FragColor = vec4(russ(h) * (0.45 + 1.7 * h * h) * d * uHell, d * 0.4);
  }`;

/** Teilchen: Funke (0), Glutfetzen (1), Rauch (2). */
const TEILCHEN = 160;
const TEIL_VERTEX = /* glsl */`${PHYSIK_AKTIV ? WIND_FUNKTIONEN : ''}
  ${WETTER_AN ? 'attribute vec3 aLuft;' : ''}
  attribute vec4 aStart; attribute vec4 aTempo; attribute vec3 aArt; uniform float uZeit; varying vec2 vUv; varying float vAlter, vSorte, vSaat;
  void main() {
    float t = uZeit - aStart.w, a = t / aArt.x; vUv = uv * 2.0 - 1.0; vAlter = a; vSorte = aArt.y; vSaat = aTempo.w;
    if (a < 0.0 || a >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // Luft bremst (Zeitkonstante tau); Funken fallen, Glutfetzen trägt die warme Luft, Rauch steigt.
    float tau = aArt.y < 0.5 ? 0.55 : aArt.y < 1.5 ? 0.35 : 0.5, zieh = aArt.y < 0.5 ? -${PHYSIK_AKTIV ? PHYSIK.schwerkraft.toFixed(7) : '6.5'} : aArt.y < 1.5 ? 0.55 : 0.9, e = exp(-t / tau);
    vec3 v = aTempo.xyz * e + vec3(0.0, zieh * tau * (1.0 - e), 0.0), ort = aStart.xyz + aTempo.xyz * tau * (1.0 - e) + vec3(0.0, zieh * tau * (t - tau * (1.0 - e)), 0.0);
    ${PHYSIK_AKTIV || WETTER_AN ? `// Wind beim Ausstoß, über die kurze Lebenszeit als konstant angenähert.
    vec2 luft = ${PHYSIK_AKTIV ? `${WIND_GLSL} * windtempo(aStart.xz, uWindzeit - t)` : 'vec2(0.)'};
    ${WETTER_AN ? 'if (aLuft.z > 0.) luft = aLuft.xy;' : ''}
    v.xz += luft * (1. - e);
    ort.xz += luft * (t - tau * (1. - e));` : ''}
    if (aArt.y > 0.5) ort += vec3(sin(t * 5.0 + vSaat * 40.0), 0.0, cos(t * 4.3 + vSaat * 23.0)) * 0.05 * t * 2.0;
    vec4 m = viewMatrix * vec4(ort, 1.0); float gr = aArt.z;
    if (aArt.y > 1.5) { gr *= 0.5 + 2.2 * a; float w = vSaat * 6.28 + t * 0.6; m.xy += mat2(cos(w), -sin(w), sin(w), cos(w)) * position.xy * 2.0 * gr; }
    else { // Bewegungsspur: Das Auge sieht in 1/60 s einen Strich.
      vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz; float s = length(vv.xy); vec2 l = s > 0.01 ? vv.xy / s : vec2(0.0, 1.0);
      m.xy += l * position.y * 2.0 * (gr + min(s, 5.0) * (aArt.y < 0.5 ? 0.007 : 0.003)) + vec2(l.y, -l.x) * position.x * 2.0 * gr;
    }
    gl_Position = projectionMatrix * m;
  }`;
const [G0, G1, G2, G3] = FLAMMENFARBE.glut;
const TEIL_FRAGMENT = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D tRauschen; uniform vec3 uTag; uniform float uHell; varying vec2 vUv; varying float vAlter, vSorte, vSaat;
  void main() {
    float r = dot(vUv, vUv); if (r > 1.0) discard;
    if (vSorte > 1.5) {
      float n = texture(tRauschen, vec3(vUv * 0.22 + vSaat, vAlter * 0.4 + vSaat)).r;
      float a = 0.13 * smoothstep(0.0, 0.2, vAlter) * (1.0 - vAlter) * smoothstep(1.0, 0.1, r + (n - 0.5) * 1.3);
      gl_FragColor = vec4(uTag * 0.16 * a, a); return;
    }
    float k = vAlter * 3.0; vec3 c = k < 1.0 ? mix(${v3(G0)}, ${v3(G1)}, k) : k < 2.0 ? mix(${v3(G1)}, ${v3(G2)}, k - 1.0) : mix(${v3(G2)}, ${v3(G3)}, k - 2.0);
    float hell = vSorte < 0.5 ? 6.0 : 4.0, a = 1.0 - r;
    gl_FragColor = vec4(c * hell * a * uHell, vSorte < 0.5 ? 0.0 : a * 0.8);
  }`;

export interface Brennender { x: number; y: number; z: number; hoehe: number; radius: number; halbLaenge: number; blick: number; /** 0…1 */ staerke: number; /** Rumpfstellen des gezeichneten Körpers (Welt): Springt er, brennt es dort und nicht in der Kapsel. */ stellen?: readonly THREE.Vector3[] }

export type Flamme = ReturnType<typeof baueFlamme>;
export function baueFlamme() {
  const gruppe = new THREE.Group(); gruppe.name = 'flamme'; gruppe.visible = false;
  const rauschen = baueRauschen(), zeit = { value: 0 }, tRauschen = { value: rauschen }, uHell = { value: 1 }, uTag = { value: new THREE.Color(1, 1, 1) };
  const kasten = new THREE.BoxGeometry(2, 1, 2); kasten.translate(0, 0.5, 0);
  const us = { tRauschen, uZeit: zeit, uHell, uLaenge: { value: 1.6 }, uKraft: { value: 0 }, uWeit: { value: 9 }, uBoden: { value: -9 }, uDuese: { value: new THREE.Vector3() }, uDreh: { value: new THREE.Matrix3() }, uAuf: { value: new THREE.Vector3(0, 1, 0) } };
  const strahl = new THREE.Mesh(kasten, new THREE.ShaderMaterial({ ...MISCHUNG, uniforms: us, vertexShader: STRAHL_VERTEX, fragmentShader: STRAHL_FRAGMENT }));
  strahl.frustumCulled = false; strahl.renderOrder = 6; strahl.visible = false;
  const karte = () => { const k = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = k.index; g.setAttribute('position', k.attributes.position); g.setAttribute('uv', k.attributes.uv); return g; };
  const satz = (g: THREE.BufferGeometry, name: string, n: number, breite: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * breite), breite); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const zg = karte(); zg.instanceCount = ZUNGEN * KOERPER; const zOrt = satz(zg, 'aOrt', ZUNGEN * KOERPER, 4), zArt = satz(zg, 'aArt', ZUNGEN * KOERPER, 2);
  const zungen = new THREE.Mesh(zg, new THREE.ShaderMaterial({ ...MISCHUNG, side: THREE.DoubleSide, uniforms: { tRauschen, uZeit: zeit, uHell }, vertexShader: ZUNGE_VERTEX, fragmentShader: ZUNGE_FRAGMENT }));
  zungen.frustumCulled = false; zungen.renderOrder = 5; zungen.visible = false;
  const tg = karte(); tg.instanceCount = TEILCHEN; const tStart = satz(tg, 'aStart', TEILCHEN, 4), tTempo = satz(tg, 'aTempo', TEILCHEN, 4), tArt = satz(tg, 'aArt', TEILCHEN, 3);
  const tLuft = WETTER_AN ? satz(tg, 'aLuft', TEILCHEN, 3) : undefined;
  for (let i = 0; i < TEILCHEN; i++) { tStart.setW(i, -99); tArt.setX(i, 1); }
  const teile = new THREE.Mesh(tg, new THREE.ShaderMaterial({ ...MISCHUNG, uniforms: { tRauschen, uZeit: zeit, uHell, uTag }, vertexShader: TEIL_VERTEX, fragmentShader: TEIL_FRAGMENT }));
  if (PHYSIK_AKTIV) teile.material.uniforms.uWindzeit = WINDZEIT;
  teile.frustumCulled = false; teile.renderOrder = 7; teile.visible = false;
  gruppe.add(strahl, zungen, teile);

  let naechster = 0, letztes = -99, rest = [0, 0, 0], licht = 0;
  const w = Math.random, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), OBEN = new THREE.Vector3(0, 1, 0), lichtort = new THREE.Vector3();
  const wirf = (sorte: number, ort: THREE.Vector3, tempo: THREE.Vector3, leben: number, groesse: number) => {
    const i = naechster; naechster = (naechster + 1) % TEILCHEN;
    tStart.setXYZW(i, ort.x, ort.y, ort.z, zeit.value); tTempo.setXYZW(i, tempo.x, tempo.y, tempo.z, w()); tArt.setXYZ(i, leben, sorte, groesse);
    if (tLuft) {
      const wetter = WETTER.aktuell;
      tLuft.setXYZ(i, wetter?.windX ?? 0, wetter?.windZ ?? 0, wetter ? 1 : 0);
      tLuft.needsUpdate = true;
    }
    for (const a of [tStart, tTempo, tArt]) a.needsUpdate = true;
    letztes = Math.max(letztes, zeit.value + leben);
  };
  /** Anzahl je Sekunde in ganze Teilchen je Bild. */
  const faellig = (art: number, jeSek: number, dt: number) => { rest[art] += jeSek * dt; const n = Math.floor(rest[art]); rest[art] -= n; return n; };
  const streue = (v: THREE.Vector3, richtung: THREE.Vector3, tempo: number, auf: number) => v.set(w() - 0.5, w() - 0.5, w() - 0.5).multiplyScalar(2 * auf).add(richtung).normalize().multiplyScalar(tempo);

  return {
    gruppe,
    /** Alle drei Programme vor dem ersten Stoss übersetzen lassen, sonst stockt das Bild beim ersten Druck. */
    waermeVor(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera) { const v = [gruppe, strahl, zungen, teile]; for (const o of v) o.visible = true; gl.compile(gruppe, kamera, szene); for (const o of v) o.visible = false; },
    /**
     * Ein Bild. `kraft` 0…1 des Strahls, `weit` Meter bis zum getroffenen Körper (oder unendlich), `tag` Himmelslicht der Szene (Leuchtdichte),
     * `reicht` die Länge der Flamme. Alles in Metern der Welt.
     */
    schritt(dt: number, duese: THREE.Vector3, richtung: THREE.Vector3, kraft: number, reicht: number, weit: number, boden: number, brennt: readonly Brennender[], tag: number) {
      zeit.value += dt;
      const an = kraft > 0.01;
      strahl.visible = an;
      // Am Tag überstrahlt die Sonne eine Gasflamme; die Belichtung der Szene steht fest, also leuchtet sie nachts im Verhältnis zur Umgebung.
      uTag.value.setScalar(tag); uHell.value = 0.75 + 0.45 * Math.min(1, tag);
      if (an) {
        strahl.position.copy(duese); strahl.quaternion.setFromUnitVectors(OBEN, richtung); strahl.updateMatrixWorld(true);
        us.uLaenge.value = reicht * (0.35 + 0.65 * kraft); us.uKraft.value = Math.min(1, kraft * 1.6); us.uWeit.value = weit; us.uBoden.value = boden - duese.y;
        _q.copy(strahl.quaternion).invert(); us.uAuf.value.set(0, 1, 0).applyQuaternion(_q); us.uDuese.value.copy(duese); us.uDreh.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q));
        const vorn = Math.min(us.uLaenge.value, weit);
        for (let n = faellig(0, 22 * kraft, dt); n > 0; n--) { _a.copy(duese).addScaledVector(richtung, 0.25 + w() * 0.5); wirf(0, _a, streue(_b, richtung, 5 + w() * 5, 0.24), 0.25 + w() * 0.45, 0.0014 + w() * 0.0014); }
        for (let n = faellig(1, 26 * kraft, dt); n > 0; n--) { _a.copy(duese).addScaledVector(richtung, vorn * (0.55 + w() * 0.45)).add(streue(_b, OBEN, 0.12, 1)); wirf(1, _a, streue(_b, richtung, 1.6 + w() * 2.4, 0.5), 0.5 + w() * 0.8, 0.0025 + w() * 0.004); }
        for (let n = faellig(2, 7 * kraft, dt); n > 0; n--) { _a.copy(duese).addScaledVector(richtung, vorn * (0.8 + w() * 0.2)); _a.y += 0.2; wirf(2, _a, streue(_b, richtung, 1.2, 0.4), 1.1 + w() * 0.7, 0.16 + w() * 0.1); }
      }
      // ---- Nachbrennen
      let feuer = 0, nr = 0; lichtort.set(0, 0, 0);
      for (const k of brennt.slice(0, KOERPER)) {
        const s = Math.min(1, k.staerke); feuer += s;
        const bx = -Math.sin(k.blick), bz = -Math.cos(k.blick);
        for (let i = 0; i < ZUNGEN; i++, nr++) {
          // Feste Stellen am Leib: rundum und auf dem Rücken, unten kräftiger als oben; je schwächer der Brand, desto weniger.
          const win = i * 2.4, h = 0.38 + 0.5 * ((i * 0.618) % 1), l = (((i * 0.377) % 1) * 2 - 1) * k.halbLaenge, rr = k.radius * (0.55 + 0.25 * ((i * 0.23) % 1));
          const lebt = Math.max(0, Math.min(1, s * ZUNGEN * 1.1 - i)), gr = (0.24 + 0.2 * ((i * 0.51) % 1)) * (0.6 + 0.4 * s);
          const o = k.stellen?.length ? k.stellen[i % k.stellen.length] : null, f = 0.45 * k.radius;
          if (o) zOrt.setXYZW(nr, o.x + Math.cos(win) * f, o.y + 0.15 * k.radius, o.z + Math.sin(win) * f, gr); else zOrt.setXYZW(nr, k.x + bx * l + Math.cos(win) * rr, k.y + k.hoehe * h, k.z + bz * l + Math.sin(win) * rr, gr); 
          zArt.setXY(nr, lebt, (i * 0.137 + k.hoehe) % 1);
        }
        lichtort.x += k.x * s; lichtort.y += (k.y + k.hoehe * 0.7) * s; lichtort.z += k.z * s;
        if (w() < 9 * s * dt) { _a.set(k.x + (w() - 0.5) * k.radius, k.y + k.hoehe * (0.5 + w() * 0.4), k.z + (w() - 0.5) * k.radius); wirf(1, _a, _b.set(w() - 0.5, 0.8 + w(), w() - 0.5), 0.6 + w() * 0.8, 0.0022 + w() * 0.003); }
        if (w() < 3.5 * s * dt) { _a.set(k.x, k.y + k.hoehe * 0.95, k.z); wirf(2, _a, _b.set((w() - 0.5) * 0.4, 0.7, (w() - 0.5) * 0.4), 1.2 + w() * 0.8, 0.14 + w() * 0.08); }
      }
      zungen.visible = nr > 0;
      if (nr > 0) { for (; nr < ZUNGEN * KOERPER; nr++) zArt.setXY(nr, 0, 0); zOrt.needsUpdate = zArt.needsUpdate = true; }
      teile.visible = zeit.value < letztes;
      gruppe.visible = an || zungen.visible || teile.visible;
      // ---- Licht: im Verhältnis zum Tag. Flackern wie Gas, schnell und klein.
      const soll = (an ? 1.5 * kraft : 0) + 0.45 * Math.min(1.5, feuer);
      licht += (soll - licht) * (1 - Math.exp(-dt * 22));
      if (licht < 0.01 && soll === 0) { licht = 0; FLAMMENLICHT.staerke = 0; } else {
        const t = zeit.value; FLAMMENLICHT.staerke = licht * (1 + 0.10 * Math.sin(t * 31) + 0.07 * Math.sin(t * 47 + 1)) / Math.max(0.05, tag);
        if (an) FLAMMENLICHT.ort.copy(duese).addScaledVector(richtung, Math.min(us.uLaenge.value, weit) * 0.55); else if (feuer > 0) FLAMMENLICHT.ort.copy(lichtort).multiplyScalar(1 / feuer);
      }
    },
    /** Kurzes Aufhellen und Funkenschlag, wo die Flamme trifft. */
    treffer(ort: THREE.Vector3, richtung: THREE.Vector3) {
      licht += 1.4;
      for (let i = 0; i < 22; i++) wirf(0, ort, streue(_b, richtung, 2.5 + w() * 4.5, 0.75), 0.25 + w() * 0.5, 0.0015 + w() * 0.0016);
      for (let i = 0; i < 8; i++) wirf(1, ort, streue(_b, OBEN, 1 + w() * 1.6, 0.9), 0.6 + w() * 0.8, 0.003 + w() * 0.004);
    },
    aus() { gruppe.visible = strahl.visible = zungen.visible = teile.visible = false; licht = 0; letztes = -99; rest = [0, 0, 0]; FLAMMENLICHT.staerke = 0; },
    weg() { this.aus(); gruppe.removeFromParent(); for (const m of [strahl, zungen, teile]) { m.geometry.dispose(); m.material.dispose(); } rauschen.dispose(); },
  };
}
