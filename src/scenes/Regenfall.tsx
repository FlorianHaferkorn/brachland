/** D1666. Zwei instanzierte Netze im normalen Tiefentest, keine Kopie des Bildes.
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
const tropfen = F.tropfen.map(t => ({
  radius: t.durchmesserMm / 2000, tempo: falltempoLuft(t.durchmesserMm / 1000, PHYSIK.wasserdichte, t.cw),
}));
const traufentempo = Math.max(...tropfen.map(t => t.tempo));
const fallbeschleunigung = PHYSIK.schwerkraft * (1 - PHYSIK.luftdichte / PHYSIK.wasserdichte);
const STRICH = /* glsl */ `
  attribute vec4 aOrt, aBahn;
  uniform float zeit, pixel, menge, dichte, strichDichte;
  uniform vec2 wind, versatz;
  uniform sampler2D deckung;
  uniform vec3 rahmen;
  varying float deckkraft;
  varying vec2 rand;

  float dachHoehe(vec3 p) {
    vec2 dach = texture2D(deckung, (p.xz - rahmen.xy) * rahmen.z + .5).rg;
    return dach.g >= .5 ? dach.r / dach.g : -1.e6;
  }
  // Traufe aus der Ruhe, mit quadratischem Luftwiderstand in Fallrichtung.
  // Seitliche Kopplung an den Wind wie beim freien Regen linear angenähert.
  vec3 tropfenweg(float t) {
    const float v = ${traufentempo.toFixed(5)};
    const float tau = v / ${fallbeschleunigung.toFixed(5)};
    vec2 drift = wind * (t - tau * (1. - exp(-t / tau)));
    return vec3(drift.x, -v * tau * log(cosh(t / tau)), drift.y);
  }
  void strich(vec3 a, vec3 b, float breite, float alpha) {
    vec3 an = (viewMatrix * vec4(a, 1.)).xyz, bis = (viewMatrix * vec4(b, 1.)).xyz;
    if (alpha <= 0. || max(an.z, bis.z) > -.2) return;
    vec2 richtung = bis.xy * -an.z - an.xy * -bis.z;
    vec2 laengs = length(richtung) > 1.e-7 ? normalize(richtung) : vec2(0., -1.);
    vec2 quer = vec2(laengs.y, -laengs.x);
    vec3 p = mix(an, bis, position.y);
    float halb = max(breite, -p.z * pixel / projectionMatrix[1][1]);
    // Auch am Scheitel der Flugbahn hat der Spritzer einen Durchmesser.
    p.xy += (quer * position.x + laengs * (2. * position.y - 1.)) * halb;
    gl_Position = projectionMatrix * vec4(p, 1.);
    deckkraft = min(.86, alpha * min(1., breite / halb));
  }

  void main() {
    gl_Position = vec4(2., 2., 2., 1.);
    deckkraft = 0.;
    rand = position.xy;
    const float g = ${PHYSIK.schwerkraft.toFixed(5)};
`;

// Drei ineinanderliegende, periodische Volumen. Nur an ihren ausgeblendeten
// Rändern folgen sie der Kamera, im Innern zählt der integrierte Windweg.
const FALL = /* glsl */ `
    const float offen = ${F.strichBelichtungS.toFixed(6)};
    float innen = aBahn.x, aussen = aBahn.y;
    float anteil = smoothstep(aOrt.w - .05, aOrt.w, strichDichte);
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
    vec3 ende = kopf - vec3(wind.x, -aBahn.z, wind.y) * offen;
    if (kopf.y <= dachHoehe(kopf) || ende.y <= dachHoehe(ende)) return;
    // In der Ferne fasst ein Strich ein Bündel zu einem durchscheinenden Schleier zusammen.
    float fern = smoothstep(7., 35., r);
    float alpha = mix(.13, ${F.strichDeckkraft.toFixed(5)}, smoothstep(1., 5., r)) * mix(1., .42, fern);
    // Setzung: Bündel und Streukreis der Optik zusammen in m, mit
    // schmalerem Kern vorn und geringerem Kontrast kleiner Tropfen.
    float breite = aBahn.w + ${F.streukreisM.toFixed(6)} + fern * ${F.fernBuendelM.toFixed(6)};
    strich(ende, kopf, breite, alpha * anteil * ring * menge);
  }
`;

// Der Nahbereich hat eigene, am Aufschlag verankerte Stichproben. Eine
// Traufe (negative Startzeit) zeigt nur das erste Stück des freien Falls.
const SPRITZER = /* glsl */ `
    const float offen = ${F.belichtungS.toFixed(6)};
    vec3 p = aOrt.xyz;
    if (aOrt.w < 0.) {
      float nah = (1. - smoothstep(16., 28., distance(p, cameraPosition)))
        * smoothstep(aBahn.y - .05, aBahn.y, dichte);
      if (nah <= 0.) return;
      float t = fract(zeit * aBahn.x - aOrt.w) / aBahn.x;
      float ab = max(0., t - offen);
      // Vor dem nächsten Tropfen der Stichprobe weich ausblenden.
      float ende = min(.46, 1. / aBahn.x);
      if (t >= ende) return;
      strich(p + tropfenweg(ab), p + tropfenweg(t), .008,
        .85 * nah * menge * (1. - smoothstep(.68 * ende, ende, t)));
      return;
    }
    float t = zeit - aOrt.w;
    float ende = 2. * aBahn.y / g;
    if (t < 0. || t >= ende) return;
    p.y = max(p.y, dachHoehe(p));
    float nah = 1. - smoothstep(14., 22., distance(p, cameraPosition));
    float ab = max(0., t - offen);
    vec3 fall = vec3(0., -.5 * g, 0.);
    strich(p + aBahn.xyz * ab + fall * ab * ab, p + aBahn.xyz * t + fall * t * t,
      .006, aBahn.w * nah * menge * (1. - smoothstep(.6, 1., t / ende)));
  }
`;

export function baueRegen(feld: HoehenFeld, schutz: Regenschutz) {
  const wurf = zufall(WETTERWERTE.saat);
  const u = {
    zeit: { value: 0 }, pixel: { value: 0 }, menge: { value: 0 }, dichte: { value: 0 }, strichDichte: { value: 0 },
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
          float weich = (1. - smoothstep(.08, 1., abs(rand.x))) *
            (1. - smoothstep(.48, 1., abs(rand.y * 2. - 1.)));
          // Freier Regen streut Licht aus vielen Richtungen. CIE wie regenlicht,
          // Mittel über den Raumwinkel: <sin(h)> = 1/2, L = (6/7) E/π.
          // Die Alphamischung hebt ihn vor dunklem Grund stärker ab.
          // Spritzer und Traufen behalten den Glanz aus dem Zenit.
          gl_FragColor = vec4(farbe * (${bahn === FALL ? '6.' : '9.'} / 7.), deckkraft * weich);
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
  // Dreiergruppen pro Aufschlag. Auch bei voller Dichte keine Überschreibung
  // vor der Rückkehr zur Aufschlaghöhe (Flugdauer 2v/g in s).
  const plaetze = 3 * (1 + Math.ceil(F.aufprallProS * 2 * F.spritzerMs / PHYSIK.schwerkraft));
  const maximum = plaetze + 2048;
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
    // Mehr freie Striche aus denselben Puffern. Die Zahl der Bodenlote
    // und der Tropfen an den Traufen hängt weiterhin an der alten Stichprobe.
    const wurzel = Math.sqrt(rate), anteilBewegung = reduziert?.matches ? F.reduziert : 1;
    u.menge.value = Math.min(1.4, wurzel);
    u.dichte.value = Math.min(1, .72 * wurzel) * anteilBewegung;
    u.strichDichte.value = Math.min(1, F.strichDichte * wurzel) * anteilBewegung;
    // Waagerechte Trägheit, linearisiert bei Endgeschwindigkeit: τ ≈ v/g.
    const anteil = u.zeit.value ? -Math.expm1(-dt / traegheitS) : 1;
    const wind = u.wind.value;
    wind.x += (w.windX - wind.x) * anteil;
    wind.y += (w.windZ - wind.y) * anteil;
    u.versatz.value.addScaledVector(wind, dt);
    u.zeit.value += dt;

    const neueTraufen = letzterRand !== schutz.traufen;
    if (neueTraufen) {
      letzterRand = schutz.traufen;
      let j = plaetze;
      for (const { x, y, z, dx, dz } of letzterRand) {
        const laenge = Math.hypot(dx, dz);
        // Nahbereich plus halbe Diagonale des 8-m-Rasterschritts der Dachkarte.
        if (Math.hypot(x + dx/2 - schutz.rahmen.x, z + dz/2 - schutz.rahmen.y) > 34 + laenge/2) continue;
        const punkt = zufall(Math.round(x * 73 + z * 151));
        for (let m = punkt() * F.traufenAbstandM; m < laenge && j < maximum;
          m += (.6 + punkt() * .8) * F.traufenAbstandM) {
          const tx = x + dx*m/laenge, tz = z + dz*m/laenge;
          if (schutz.dach(tx - .25*dz/laenge, tz + .25*dx/laenge) >= y - .2) continue;
          nah.ort.setXYZW(j, tx, y, tz, -1 - punkt());
          nah.lauf.setXYZW(j++, 1.2 + punkt() * 1.45, punkt(), 0, 0);
        }
      }
      nah.mesh.geometry.instanceCount = j;
    }
    // Aufwand je Bild begrenzen. Neue Lote nur beim Anlegen eines Spritzers.
    // Setzung: Schmale Zaunoberkanten und Dachstreifen über der Traufe
    // häufiger abtasten. Das Lot im Vertexshader liefert die Dachhöhe.
    rest = Math.min(32, rest + dt * F.aufprallProS * u.dichte.value);
    for (; rest >= 1; rest--) {
      let x: number, y: number, z: number;
      const kanten = schutz.zaunkanten, los = wurf();
      if (kanten.length && los < .125) {
        const k = kanten[Math.floor(wurf()*kanten.length)], t = wurf();
        x = k.x+k.dx*t; y = k.y+k.dy*t; z = k.z+k.dz*t;
      } else if (los >= .125 && los < .3 && schutz.traufen.length) {
        const k = schutz.traufen[Math.floor(wurf()*schutz.traufen.length)], t = wurf();
        const d = (.25 + .8 * wurf()) / Math.hypot(k.dx,k.dz);
        x = k.x+k.dx*t+k.dz*d; z = k.z+k.dz*t-k.dx*d;
        if (Math.hypot(x-kamera.x,z-kamera.z) >= 22 || schutz.dach(x,z) < k.y) continue;
        y = k.y;
      } else {
        const a = wurf() * 2 * Math.PI, r = 1 + 19 * wurf();
        x = kamera.x + Math.cos(a) * r;
        z = kamera.z + Math.sin(a) * r;
        y = Math.max(boden.hoehe(x, z), wasser(x, z) ?? -Infinity);
      }
      const winkel = wurf() * 2 * Math.PI;
      for (let k=0; k<3; k++) {
        const phi = winkel + (k + .4 * wurf()) * (2*Math.PI/3);
        const v = F.spritzerMs * (.5 + .5 * wurf());
        const quer = (.28 + .54 * wurf()) * v;
        nah.ort.setXYZW(platz, x, y, z, u.zeit.value);
        nah.lauf.setXYZW(platz, quer * Math.cos(phi), v, quer * Math.sin(phi), .7 + .25 * wurf());
        platz = (platz + 1) % plaetze;
      }
    }
    // Traufen hängen am Kachelwechsel, nur die Spritzer ändern sich je Bild.
    const ende = neueTraufen ? nah.mesh.geometry.instanceCount : plaetze;
    for (const puffer of [nah.ort, nah.lauf]) {
      puffer.clearUpdateRanges();
      puffer.addUpdateRange(0, 4*ende);
      puffer.needsUpdate = true;
    }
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
