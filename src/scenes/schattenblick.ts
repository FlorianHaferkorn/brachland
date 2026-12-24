/**
 * BRACHLAND — Belichtung im Schatten (D1072, `?schattenblick=1`, Vorgabe aus)
 *
 * Auge und Kamera stellen sich auf den Ort ein, an dem man steht. Gemessen wird deshalb nicht das Bild, sondern wie viel
 * vom Umkreis der Figur in der Sonne liegt: `PUNKTE` Stellen, einen Meter über dem Boden, in der Schattenkarte der Sonne.
 * Das Ergebnis hängt nicht von der Blickrichtung ab, ein Schwenk kann es also nicht verändern. Anzeige und Menü zählen
 * nicht mit. Der Wert bleibt in einem 1×1-Ziel auf der Grafikkarte, nichts wird zurückgelesen.
 *
 * Wirkt nur, soweit der klare Mittag aus D1068 eingeblendet ist; 9:20, Dämmerung und Nacht behalten Faktor 1.
 */
import * as THREE from 'three';

export const SCHATTENBLICK = {
  /** Höchster Belichtungsfaktor im Vollschatten (Vorgabe der Leitung). */
  hoechst: 1.4,
  radius: 8, punkte: 32, hoehe: 1,
  /** Anteil besonnter Punkte: darunter Vollschatten, darüber wie im Offenen. */
  dunkel: .1, offen: .5,
  /** Zeitwerte in Sekunden; nach dem Dreifachen sind 95 % erreicht. */
  heller: .85, dunkler: .28,
  /** Weiter versetzt als das (Meter in einem Bild) ist ein Ortswechsel, kein Lauf. */
  sprung: 6,
} as const;

/** Versatz der Messpunkte in der Ebene (Sonnenblumenmuster, gleiche Fläche je Punkt). */
export const MESSPUNKTE: readonly (readonly [number, number])[] = Array.from({ length: SCHATTENBLICK.punkte }, (_, i) => {
  const r = SCHATTENBLICK.radius * Math.sqrt((i + .5) / SCHATTENBLICK.punkte), w = i * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(w), r * Math.sin(w)] as const;
});

/** 0 im Offenen, 1 im Vollschatten; dieselbe Rechnung wie im Shader. */
export function schattenmass(besonnt: number): number {
  const t = Math.min(1, Math.max(0, (besonnt - SCHATTENBLICK.dunkel) / (SCHATTENBLICK.offen - SCHATTENBLICK.dunkel)));
  return 1 - t * t * (3 - 2 * t);
}

/** Ein Zeitschritt: im Schatten langsam auf, in der Sonne schnell zu. */
export function naechstesMass(alt: number, ziel: number, dt: number): number {
  return ziel + (alt - ziel) * Math.exp(-dt / (ziel > alt ? SCHATTENBLICK.heller : SCHATTENBLICK.dunkler));
}

const f = (x: number) => x.toFixed(4);
const FRAGMENT = /* glsl */ `
  uniform sampler2DShadow tSchatten;
  uniform mat4 uSchattenMatrix;
  uniform vec3 uPunkte[${SCHATTENBLICK.punkte}];
  uniform sampler2D tVorher;
  uniform float uDt;
  uniform float uSofort;
  void main() {
    float summe = 0.0;
    for (int i = 0; i < ${SCHATTENBLICK.punkte}; i++) {
      vec4 s = uSchattenMatrix * vec4(uPunkte[i], 1.0);
      s.xyz /= s.w;
      bool innen = all(greaterThan(s.xyz, vec3(0.0))) && all(lessThan(s.xyz, vec3(1.0)));
      summe += innen ? texture(tSchatten, vec3(s.xy, s.z - 0.0005)) : 1.0;
    }
    float ziel = 1.0 - smoothstep(${f(SCHATTENBLICK.dunkel)}, ${f(SCHATTENBLICK.offen)}, summe / ${f(SCHATTENBLICK.punkte)});
    float alt = texelFetch(tVorher, ivec2(0), 0).r;
    float neu = ziel + (alt - ziel) * exp(-uDt / (ziel > alt ? ${f(SCHATTENBLICK.heller)} : ${f(SCHATTENBLICK.dunkler)}));
    gl_FragColor = vec4(uSofort > 0.5 ? ziel : neu, 0.0, 0.0, 1.0);
  }
`;

export class Schattenblick {
  private readonly ziele: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly material: THREE.ShaderMaterial;
  private readonly szene = new THREE.Scene();
  private readonly kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly ort = new THREE.Vector3(NaN, 0, 0);
  private index = 0;
  private gueltig = false;

  constructor(dreieck: THREE.BufferGeometry) {
    const neu = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.ziele = [neu(), neu()];
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAGMENT,
      uniforms: {
        tSchatten: { value: null }, uSchattenMatrix: { value: new THREE.Matrix4() }, tVorher: { value: null },
        uPunkte: { value: MESSPUNKTE.map(() => new THREE.Vector3()) }, uDt: { value: 0 }, uSofort: { value: 1 },
      },
      depthTest: false, depthWrite: false,
    });
    const netz = new THREE.Mesh(dreieck, this.material);
    netz.frustumCulled = false;
    this.szene.add(netz);
  }

  /** Misst am Ort der Figur und gibt das Maß als 1×1-Textur zurück; `null`, solange es keine Schattenkarte gibt. */
  miss(gl: THREE.WebGLRenderer, licht: THREE.DirectionalLight, figur: THREE.Vector3, hoeheAn: (x: number, z: number) => number,
    dt: number, sofort: boolean): THREE.Texture | null {
    const karte = licht.shadow.map?.depthTexture;
    if (!karte?.compareFunction) { this.gueltig = false; return null; }
    const u = this.material.uniforms;
    const weg = this.ort.distanceTo(figur);
    if (!(weg < .1)) {
      MESSPUNKTE.forEach(([dx, dz], i) => {
        const x = figur.x + dx, z = figur.z + dz;
        (u.uPunkte.value as THREE.Vector3[])[i].set(x, hoeheAn(x, z) + SCHATTENBLICK.hoehe, z);
      });
    }
    u.tSchatten.value = karte;
    u.uSchattenMatrix.value.copy(licht.shadow.matrix);
    u.uDt.value = Math.min(dt, .1);
    u.uSofort.value = sofort || !this.gueltig || !(weg < SCHATTENBLICK.sprung) ? 1 : 0;
    if (!(weg < .1)) this.ort.copy(figur);
    u.tVorher.value = this.ziele[this.index].texture;
    this.index = 1 - this.index;
    const vorher = gl.getRenderTarget();
    gl.setRenderTarget(this.ziele[this.index]);
    gl.render(this.szene, this.kamera);
    gl.setRenderTarget(vorher);
    this.gueltig = true;
    return this.ziele[this.index].texture;
  }

  /** Nach einer Zeit ohne Messung (Nacht, Schalter) gilt der nächste Wert sofort. */
  ruhe(): void { this.gueltig = false; }

  dispose(): void { this.ziele.forEach(z => z.dispose()); this.material.dispose(); }
}
