/** D1601. Zwei instanzierte Netze im normalen Tiefentest, keine Kopie des Bildes.
 * Die Zahl sichtbarer Tropfen ist eine Stichprobe. Belichtung in s, alle Wege in m.
 * Breite unter einem Bildpunkt wird für den Rasterer verbreitert und abgedunkelt. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { PHYSIK } from '../engine/physik.js';
import { REGENWERTE } from '../engine/regenbild.js';
import { WETTERWERTE } from '../engine/wetter.js';
import { falltempoLuft } from '../engine/windphysik.js';
import { WETTER } from '../spiel/wetter.js';
import type { HoehenFeld } from '../world/lod.js';
import { zufall } from '../world/pinsel.js';
import { REGENHIMMEL } from '../world/regenlicht.js';
import type { Regenschutz } from '../world/regenschutz.js';
import { tierwasser } from '../world/tierwasser.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { useSpielbild } from './spielbild.js';

const F = REGENWERTE.fall;
const STRICH = /* glsl */ `
  attribute vec4 aOrt, aBahn;
  uniform float zeit, pixel, menge, dichte;
  uniform vec2 wind, versatz;
  uniform sampler2D deckung;
  uniform vec3 rahmen;
  varying float deckkraft;
  varying vec2 rand;

  float dachHoehe(vec3 p) {
    vec2 dach = texture2D(deckung, (p.xz - rahmen.xy) * rahmen.z + .5).rg;
    return dach.g > .01 ? dach.r / max(dach.g, .0001) : -1.e6;
  }
  void strich(vec3 a, vec3 b, float breite, float alpha) {
    vec3 an = (viewMatrix * vec4(a, 1.)).xyz, bis = (viewMatrix * vec4(b, 1.)).xyz;
    if (alpha <= 0. || max(an.z, bis.z) > -.2) return;
    vec2 richtung = bis.xy * -an.z - an.xy * -bis.z;
    vec2 quer = vec2(richtung.y, -richtung.x) / max(length(richtung), 1.e-7);
    vec3 p = mix(an, bis, position.y);
    float halb = max(breite, -p.z * pixel / projectionMatrix[1][1]);
    p.xy += quer * position.x * halb;
    gl_Position = projectionMatrix * vec4(p, 1.);
    deckkraft = alpha * min(1., breite / halb);
  }

  void main() {
    gl_Position = vec4(2., 2., 2., 1.);
    deckkraft = 0.;
    rand = position.xy;
    const float g = ${PHYSIK.schwerkraft.toFixed(5)};
    const float offen = ${F.belichtungS.toFixed(6)};
`;

// Drei ineinanderliegende, periodische Volumen. Nur an ihren ausgeblendeten
// Rändern folgen sie der Kamera, im Innern zählt der integrierte Windweg.
const FALL = /* glsl */ `
    float innen = aBahn.x, aussen = aBahn.y;
    float anteil = smoothstep(aOrt.w - .05, aOrt.w, dichte);
    if (anteil <= 0.) return;
    vec3 halb = vec3(aussen, min(14., aussen), aussen);
    vec3 weg = vec3(versatz.x, -zeit * aBahn.z, versatz.y);
    vec3 ort = mod(aOrt.xyz * 2. * halb + weg - cameraPosition + halb, 2. * halb) - halb;
    float r = length(ort);
    float ring = smoothstep(max(.6, innen * .72), max(1.7, innen), r) *
      (1. - smoothstep(.72 * aussen, aussen, r)) *
      (1. - smoothstep(.85 * halb.y, halb.y, abs(ort.y)));
    if (ring <= 0.) return;
    vec3 kopf = cameraPosition + ort;
    vec3 ende = kopf - vec3(wind.x, -aBahn.z, wind.y) * offen * mix(.35, 1., smoothstep(1., 6., r));
    if (kopf.y <= dachHoehe(kopf) || ende.y <= dachHoehe(ende)) return;
    // In der Ferne fasst ein Strich ein Bündel zu einem durchscheinenden Schleier zusammen.
    float fern = smoothstep(13., 35., r);
    float alpha = mix(.06, .23, smoothstep(1., 6., r)) * mix(1., .32, fern);
    strich(ende, kopf, aBahn.w + .003 + fern * .026, alpha * anteil * ring * menge);
  }
`;

// Der Nahbereich hat eigene, am Aufschlag verankerte Stichproben. Eine
// Traufe (negative Startzeit) zeigt nur die ersten Dezimeter des freien Falls.
const SPRITZER = /* glsl */ `
    vec3 p = aOrt.xyz;
    if (aOrt.w < 0.) {
      float nah = (1. - smoothstep(12., 20., distance(p, cameraPosition)))
        * smoothstep(aBahn.y - .05, aBahn.y, dichte);
      if (nah <= 0.) return;
      float t = fract(zeit * aBahn.x - aOrt.w) / aBahn.x;
      float ab = max(0., t - offen);
      vec3 fall = vec3(0., -.5 * g, 0.);
      strich(p + fall * ab * ab, p + fall * t * t, .005,
        .65 * nah * menge * (1. - smoothstep(.21, .32, t)));
      return;
    }
    float t = zeit - aOrt.w;
    float ende = 2. * aBahn.y / g;
    if (t < 0. || t >= ende) return;
    p.y = max(p.y, dachHoehe(p));
    float nah = 1. - smoothstep(12., 20., distance(p, cameraPosition));
    float ab = max(0., t - offen);
    vec3 fall = vec3(0., -.5 * g, 0.);
    strich(p + aBahn.xyz * ab + fall * ab * ab, p + aBahn.xyz * t + fall * t * t,
      .007, aBahn.w * nah * menge * (1. - smoothstep(.45, 1., t / ende)));
  }
`;

export function baueRegen(feld: HoehenFeld, schutz: Regenschutz) {
  const wurf = zufall(WETTERWERTE.saat);
  const u = {
    zeit: { value: 0 }, pixel: { value: 0 }, menge: { value: 0 }, dichte: { value: 0 },
    wind: { value: new THREE.Vector2() }, versatz: { value: new THREE.Vector2() },
    rahmen: { value: schutz.rahmen }, deckung: { value: schutz.karte }, farbe: { value: REGENHIMMEL },
  };
  function netz(anzahl: number, bahn: string) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0], 3));
    g.setIndex([0,1,2, 2,1,3]);
    const ort = new THREE.InstancedBufferAttribute(new Float32Array(4 * anzahl), 4);
    const lauf = new THREE.InstancedBufferAttribute(new Float32Array(4 * anzahl), 4);
    g.setAttribute('aOrt', ort);
    g.setAttribute('aBahn', lauf);
    g.instanceCount = anzahl;
    const m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false,
      vertexShader: STRICH + bahn,
      fragmentShader: /* glsl */ `
        uniform vec3 farbe;
        varying float deckkraft;
        varying vec2 rand;
        void main() {
          float weich = (1. - rand.x * rand.x) * (1. - abs(rand.y * 2. - 1.));
          gl_FragColor = vec4(farbe, deckkraft * weich);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    return { mesh, ort, lauf };
  }

  const regen = netz(F.schichten.reduce((n, s) => n + s.anzahl, 0), FALL);
  const tropfen = F.tropfen.map(t => ({
    radius: t.durchmesserMm / 2000, tempo: falltempoLuft(t.durchmesserMm / 1000, PHYSIK.wasserdichte, t.cw),
  }));
  const traegheitS = tropfen[Math.floor(tropfen.length / 2)].tempo / PHYSIK.schwerkraft;
  let innen = 0, i = 0;
  for (const { bisM, anzahl } of F.schichten) {
    for (let j = 0; j < anzahl; j++, i++) {
      const t = tropfen[Math.floor(wurf() ** 2 * tropfen.length)];
      regen.ort.setXYZW(i, wurf(), wurf(), wurf(), wurf());
      regen.lauf.setXYZW(i, innen, bisM, t.tempo, t.radius);
    }
    innen = bisM;
  }
  const boden = trittflaeche(feld), wasser = tierwasser(feld);
  const plaetze = 192, maximum = plaetze + 1024;
  const nah = netz(maximum, SPRITZER);
  let letzterRand: Regenschutz['traufen'] | undefined, platz = 0, rest = 0;
  const gruppe = new THREE.Group();
  gruppe.add(regen.mesh, nah.mesh);
  gruppe.visible = false;
  const reduziert = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let ziel = -1, rate = 0, beginn = 0, seit = 0;

  function schritt(kamera: THREE.Vector3, dt: number) {
    const w = WETTER.aktuell;
    if (!w) {
      gruppe.visible = false;
      ziel = -1;
      return;
    }
    // D862: Zwischen zwei Ablesungen des Lichttakts (2 s) die Anzahl
    // sichtbarer Striche stetig angleichen, auch beim Ausregnen.
    const ablesung = w.regenMmH / WETTERWERTE.lagen.landregen.regenMmH;
    if (ablesung !== ziel) {
      beginn = ziel < 0 ? ablesung : rate;
      ziel = ablesung;
      seit = 0;
    }
    seit += dt;
    rate = THREE.MathUtils.lerp(beginn, ziel, THREE.MathUtils.smoothstep(seit, 0, 2));
    gruppe.visible = rate > 0;
    if (!gruppe.visible) return;
    u.menge.value = Math.min(1.4, Math.sqrt(rate));
    u.dichte.value = Math.min(1, .72 * Math.sqrt(rate)) * (reduziert?.matches ? F.reduziert : 1);
    // Waagerechte Trägheit, linearisiert bei Endgeschwindigkeit: τ ≈ v/g.
    const anteil = u.zeit.value ? -Math.expm1(-dt / traegheitS) : 1;
    const wind = u.wind.value;
    wind.x += (w.windX - wind.x) * anteil;
    wind.y += (w.windZ - wind.y) * anteil;
    u.versatz.value.addScaledVector(wind, dt);
    u.zeit.value += dt;

    if (letzterRand !== schutz.traufen) {
      letzterRand = schutz.traufen;
      let j = plaetze;
      for (const { x, y, z, dx, dz } of letzterRand) {
        const laenge = Math.hypot(dx, dz);
        // Nahbereich plus halbe Diagonale des 8-m-Rasterschritts der Dachkarte.
        if (Math.hypot(x + dx/2 - schutz.rahmen.x, z + dz/2 - schutz.rahmen.y) > 26 + laenge/2) continue;
        const punkt = zufall(Math.round(x * 73 + z * 151));
        for (let m = punkt() * .32; m < laenge && j < maximum; m += .2 + punkt() * .24) {
          nah.ort.setXYZW(j, x + dx * m / laenge, y, z + dz * m / laenge, -1 - punkt());
          nah.lauf.setXYZW(j++, .75 + punkt() * 1.9, punkt(), 0, 0);
        }
      }
      nah.mesh.geometry.instanceCount = j;
    }
    // Aufwand je Bild begrenzen. Neue Lote nur beim Anlegen eines Spritzers.
    rest = Math.min(12, rest + dt * 480 * u.dichte.value);
    for (; rest >= 1; rest--) {
      const a = wurf() * 2 * Math.PI, r = 1 + 16 * wurf();
      const x = kamera.x + Math.cos(a) * r, z = kamera.z + Math.sin(a) * r;
      const pegel = wasser(x, z) ?? -Infinity;
      const y = Math.max(boden.hoehe(x, z), pegel);
      const winkel = wurf() * 2 * Math.PI, v = F.spritzerMs * (.55 + .45 * wurf());
      nah.ort.setXYZW(platz, x, y, z, u.zeit.value);
      nah.lauf.setXYZW(platz, .4 * v * Math.cos(winkel), v, .4 * v * Math.sin(winkel), y === pegel ? .9 : .65);
      platz = (platz + 1) % plaetze;
    }
    nah.ort.needsUpdate = nah.lauf.needsUpdate = true;
  }
  return { gruppe, u, schritt, aufraeumen() {
    for (const { mesh } of [regen, nah]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  } };
}

export function Regenfall({ feld, schutz }: { feld: HoehenFeld; schutz: Regenschutz }) {
  const regen = useMemo(() => baueRegen(feld, schutz), [feld, schutz]);
  useEffect(() => regen.aufraeumen, [regen]);
  useSpielbild(({ camera, size, viewport }, dt) => {
    regen.schritt(camera.position, dt);
    if (!regen.gruppe.visible) return;
    regen.u.pixel.value = 1.5 / (size.height * viewport.dpr);
  });
  return <primitive object={regen.gruppe} />;
}
