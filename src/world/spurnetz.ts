/** D1450: Ein Netz, je Trittform eine Lage im gemeinsamen Relief. Keine eigene Bodenfarbe. */
import * as THREE from 'three';
import type { Fussspuren } from '../data/schema.js';
import { spurplaetze, type Spurmass } from '../spiel/fussspuren.js';
import { profil } from './trittboden.js';

const FORMEN = ['schuh', 'pfote', 'schale', 'faecher', 'zehen'] as const;
const RAND = 1.4;

/** Tiefe als Anteil des Eindrucks, Auswurf negativ. Die zwei Kanäle halten die
 * trockene und die steilere, feuchte Schuhwand. Licht und Schatten lesen dieselbe Höhe. */
function spurkarte(w: Fussspuren) {
  const n = 256, schritt = RAND / n;
  const daten = new Uint16Array(n*n * FORMEN.length * 2), halb = THREE.DataUtils.toHalfFloat;
  FORMEN.forEach((form, i) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = (x + .5 - n/2) * schritt, l = (y + .5 - n/2) * schritt;
      const k = 2 * (i*n*n + y*n + x);
      daten[k] = halb(profil(w, form, q, l));
      daten[k+1] = form === 'schuh' ? halb(profil(w, form, q, l, w.relief.wandNassM)) : daten[k];
    }
  });
  const karte = new THREE.DataArrayTexture(daten, n, n, FORMEN.length);
  karte.format = THREE.RGFormat; karte.type = THREE.HalfFloatType;
  karte.magFilter = THREE.LinearFilter; karte.minFilter = THREE.LinearMipmapLinearFilter;
  karte.generateMipmaps = true; karte.needsUpdate = true;
  return karte;
}

// Relative Leuchtdichte im linearen sRGB-Farbraum (Rec. 709).
const leuchtdichte = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;

export function baueSpurnetz(w: Fussspuren) {
  const plaetze = spurplaetze(w.grenze), zeit = { value: 0 }, karte = spurkarte(w);
  const sonne = new THREE.Vector3(), anteil = { value: 0 };
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const daten = new THREE.InstancedBufferAttribute(new Float32Array(w.grenze * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const innen = new THREE.InstancedBufferAttribute(new Float32Array(w.grenze * 2), 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('spur', daten); g.setAttribute('innen', innen);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    // Zweimal Quelle × Ziel. Der halbe Faktor bleibt auch beim Aufhellen
    // im Bereich 0…1. Alle Farbkanäle des linearen Bodens behalten ihr Verhältnis.
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uZeit: zeit, uRelief: { value: karte }, uSonne: { value: sonne }, uAnteil: anteil,
      uRand: { value: RAND }, uSchritt: { value: RAND / karte.image.width },
      uWulst: { value: w.relief.wulstAnteil }, uDunkel: { value: w.relief.schattenMax }, uHell: { value: w.relief.lichtMax } },
    vertexShader: /* glsl */`
      attribute vec4 spur;
      attribute vec2 innen;
      uniform float uZeit;
      uniform vec3 uSonne;
      varying vec3 vOrt, vLicht;
      varying vec4 vDruck;
      void main() {
        float rest = 1. - smoothstep(0., spur.w, uZeit - spur.z);
        float seite = sign(spur.x);
        vOrt = vec3(seite < 0. ? 1. - uv.x : uv.x, uv.y, abs(spur.x) - 1.);
        // Die Normale des Hangs ist lokal +Y, die Zehen zeigen nach -Z.
        // Mit dem linken Schuh auch die Querkomponente der Sonne spiegeln.
        mat3 achsen = mat3(instanceMatrix);
        float mass = length(achsen[0]);
        vLicht = (uSonne * achsen) * vec3(seite, 1., -1.) / mass;
        vDruck = vec4(spur.y * rest, innen, rest);
        gl_Position = rest > 0. ? projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.)
                               : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform highp sampler2DArray uRelief;
      uniform float uAnteil, uRand, uSchritt, uWulst, uDunkel, uHell;
      varying vec3 vOrt, vLicht;
      varying vec4 vDruck;
      vec2 dx, dy;

      // Abstände und Tiefen in Fußlängen. Dieselbe Filterstufe auch bei den
      // versetzten Proben, sonst verwischt die Wand entlang des Schattenstrahls.
      float tiefe(float q, float l) {
        vec3 ort = vOrt + vec3(q, l, 0.) / uRand;
        vec2 h = textureGrad(uRelief, ort, dx, dy).rg;
        return mix(h.x, h.y, vDruck.z);
      }

      float spurlicht() {
        float h = tiefe(0., 0.);
        if (h == 0.) return 1.;
        float innenlicht = 1. - sqrt(max(h, 0.)) * vDruck.y;
        float hoch = vLicht.y;
        if (uAnteil <= 0. || hoch <= 0.) return mix(1., innenlicht, vDruck.w);

        // Höhe = −Tiefe. Die Ableitung enthält Tiefe/Länge genau einmal.
        float mass = vDruck.x / (2. * uSchritt);
        float q = (tiefe(uSchritt, 0.) - tiefe(-uSchritt, 0.)) * mass;
        float l = (tiefe(0., uSchritt) - tiefe(0., -uSchritt)) * mass;
        float einfall = max(0., hoch + q*vLicht.x + l*vLicht.z) / sqrt(1. + q*q + l*l);

        // Von der Sohle zur Sonne bis zur Geländeebene. In der Waagerechten
        // reicht der Schatten Tiefe / tan(Sonnenhöhe) weit. Auch Stollen verdecken.
        float deckung = 0.;
        if (h > 0. && einfall > 0.) {
          for (int i = 1; i <= 6; i++) {
            float hub = h * float(i) / 6.;
            float weg = hub * vDruck.x / hoch;
            deckung = max(deckung, h - hub - tiefe(weg*vLicht.x, weg*vLicht.z));
          }
        }
        einfall *= 1. - smoothstep(0., .1, deckung);
        // Diffuses Licht bleibt im Schatten. Direkten Anteil relativ zum
        // unberührten Hang rechnen, die Helligkeitsgrenzen gelten pro Tritt.
        float fuellung = 1. - uAnteil;
        float faktor = innenlicht * (fuellung + uAnteil * einfall) / max(.0001, fuellung + uAnteil * hoch);
        // An der Nulllinie keine durchgehende Kontur durch die Nachbarprobe.
        float rand = smoothstep(0., uWulst, abs(h));
        return mix(1., clamp(faktor, 1. - uDunkel, 1. + uHell), rand * vDruck.w);
      }

      void main() {
        dx = dFdx(vOrt.xy);
        dy = dFdy(vOrt.xy);
        gl_FragColor = vec4(vec3(.5 * spurlicht()), 1.);
      }`,
  });
  const netz = new THREE.InstancedMesh(g, m, w.grenze), lage = new THREE.Object3D();
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.name = 'Fußspuren'; netz.count = 0; netz.frustumCulled = false; netz.renderOrder = 3;
  const oben = new THREE.Vector3(0, 1, 0), lot = new THREE.Vector3();
  return {
    netz,
    licht(l: THREE.DirectionalLight, fuellung: number, sichtbar: number, himmel?: THREE.Color) {
      sonne.subVectors(l.position, l.target.position).normalize();
      const direkt = sichtbar * l.intensity * leuchtdichte(l.color);
      const diffus = fuellung * (himmel ? leuchtdichte(himmel) : 1);
      anteil.value = sonne.y > 0 && direkt > 0 ? direkt / (direkt + diffus) : 0;
    },
    setze(x: number, y: number, z: number, dx: number, dz: number, kurs: number, seite: number,
      form: Spurmass['form'], lang: number, tiefe: number, dauer: number, nass: number) {
      const i = plaetze.belege(dauer);
      lot.set(-dx, 1, -dz).normalize();
      lage.position.set(x, y, z).addScaledVector(lot, .004);
      lage.quaternion.setFromUnitVectors(oben, lot);
      lage.rotateY(kurs); lage.scale.setScalar(lang * RAND); lage.updateMatrix();
      netz.setMatrixAt(i, lage.matrix);
      daten.setXYZW(i, (FORMEN.indexOf(form) + 1) * (seite < 0 ? -1 : 1), tiefe / lang, plaetze.zeit, dauer);
      innen.setXY(i, Math.sqrt(Math.min(1, tiefe / w.tiefeM)) * (w.relief.verdeckung + nass * w.relief.feuchteanteil), nass);
      innen.needsUpdate = daten.needsUpdate = netz.instanceMatrix.needsUpdate = true;
      netz.count = plaetze.zahl;
    },
    weiter(dt: number) { plaetze.weiter(dt); zeit.value = plaetze.zeit; netz.count = plaetze.zahl; },
    entsorge() { netz.dispose(); karte.dispose(); m.dispose(); g.dispose(); },
  };
}
