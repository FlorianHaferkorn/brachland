import * as THREE from 'three';
import { FELSLAUB_AN, KRONENLICHT_AN, MULDENSTOFF_AN } from './echt.js';
import { BECKEN_HOEHE, UFERZEIT } from './uferlicht.js';
import { SpiegelEmpfaenger } from './spiegelbild.js';

const BREITE = 720;
const HOEHE = 450;
const RASTER = 48;
const RAND_UV = .062;
const BECKEN_RAND = new THREE.Vector4(-804.25, 600.45, 3.5, 5.1);
/** D731: So lange gilt das Spiegelbild bei stehender Kamera, in ms; mit einer Figur im Spiegel kürzer, damit ihre
 * Bewegung nicht ruckt. In Bewegung bleibt es bei jedem zweiten Bild. Nur mit `?beckenhalt=1`, der Gewinn ist nicht belegt. */
export const BECKENHALT = { ruhe: 250, figur: 100 };
const HALT_AN = typeof location === 'undefined' || new URLSearchParams(location.search).get('beckenhalt') === '1';
/** Steht die Kamera? Unter 1 mm und 0,01 Grad wandert im Spiegelbild kein Bildpunkt. */
const STAND_WEG = .001, STAND_DREHUNG = .0002;

/** Darf das vorhandene Spiegelbild noch einmal gezeigt werden? `weg` und `drehung` zählen ab der letzten Aufnahme. */
export function haeltSpiegelbild(weg: number, drehung: number, alter: number, figur: boolean, schonKopiert: boolean): boolean {
  if (HALT_AN && weg <= STAND_WEG && drehung <= STAND_DREHUNG && alter < (figur ? BECKENHALT.figur : BECKENHALT.ruhe)) return true;
  return !schonKopiert && weg <= .12 && drehung < .045;
}

const KRAUT = /^(grass_medium_0[12]|nettle_plant|weed_plant_02|celandine_01|fern_02|shrub_sorrel_01|dandelion_01)(?:[_.-][0-9]+)?$/;

// R8-Lotraster von Becken_Wasser auf Becken aus den Zielbau-GLBs. Z nimmt
// zeilenweise zu. 2.242 von 2.304 Loten trafen, Sohle bei 0,91 m. R8 endet bei 0,90 m.
const TIEFENRASTER = 'ACMrMQAAAAAAAiw1ODo2MCwAAB8AAAALKi8oJCInAAMeMDM0O0BALAASEhMTAD8+AP////////////81NzYJExP//////////wIWAgEA/w8sLi4r////////CQgCNAYQAP////////////////////////////////////////////////////////8dDCY8AP////////////////////////////////////////////////////////8PNEFGAP//////////////////////////////////////////////////////////IC80B////////////////////////////////////////////////////////////w4dAP////////////////////////////////////////////////////////////8AAP////////////////////////////////////////////////////////////8JAP//////////////////////////////////////////////////////////GQQnFBX/////////////////////////////////////////////////////////DAUoAAYMEf//////////////////////////////////////////////////////CwMiQwACC/////////////////////////////////////////////////////////8TMSv///////////////////////////////////////////////////////////8AAP////////////////////////////////////////////////////////////8AAP////////////////////////////////////////////////////////////8iAP////////////////////////////////////////////////////////////8mFv////////////////////////////////////////////////////////////8ABQcO//////////////////////////////////////////////////////////8AAgMFDv////////////////////////////////////////////////////////8AAxv///////////////////////////////////////////////////////////8OMgQd//////////////////////////////////////////////////////////8RMDEJH/////////////////////////////////////////////////////////8AABkc//////////////////////////////////////////////////////////8AI/////////////////////////////////////////////////////////////8APv////////////////////////////////////////////////////////////8AQRf///////////////////////////////////////////////////////////8AQgz///////////////////////////////////////////////////////////8AP/////////////////////////////////////////////////////////////8AGv////////////////////////////////////////////////////////////8AAP////////////////////////////////////////////////////////////8AABgRB/////////////////////////////////////////////////////////8ALSQgG/////////////////////////////////////////////////////////8AMiMh//////////////////////////////////////////////////////////8ASjUj//////////////////////////////////////////////////////////8BRBT///////////////////////////////////////////////////////////8AEA7///////////////////////////////////////////////////////////8AFxYUCv////////////////////////////////////////////////////////8AKgAZ//////////////////////////////////////////////////////////8AOxIH//////////////////////////////////////////////////////////8AAAL//////////////////////////////////////////////////////////xJBAP////////////////////////////////////////////////////////8VQkNCAP///////////////////////////////////////////////////////xs/QEA/AP//////////////////////////////////////////////////////LBI+P0FBAP////////////////////////////////////////////////////////8dOT48Af///////////////////////////////////////////////////////////xgBIBki//////////////////////////////////////////////////////8a//8bEgcJDgoN/x4gISX///////////////////////8LDQ4TGf//////////JgQ0NhkPAzA4OgAFIg0yLi8DCjgcEgcAAAAbOjxAPyYFAAQCBAQHDQAAAAAAABQSCQI1NTgV';

/** Nur für das gebaute Felsmuldenbecken. Karte und Matrix bleiben beim Wiederverwenden ein Paar. */
export class Felsmuldenbecken {
  private readonly ziel = new THREE.WebGLRenderTarget(BREITE, HOEHE, { type: THREE.HalfFloatType });
  private readonly tiefe = new THREE.DataTexture(Uint8Array.from(atob(TIEFENRASTER), c => c.charCodeAt(0)),
    RASTER, RASTER, THREE.RedFormat);
  private readonly spiegel = {
    uSpiegelAn: { value: 0 },
    uSpiegelHoehe: { value: BECKEN_HOEHE },
    uSpiegelKarte: { value: this.ziel.texture },
    uSpiegelMatrix: { value: new THREE.Matrix4() },
  };
  private readonly kamera = new THREE.PerspectiveCamera();
  private readonly sicht = new THREE.Frustum();
  private readonly sichtmatrix = new THREE.Matrix4();
  private readonly rand = new THREE.Box3();
  private readonly punkt = new THREE.Vector3();
  private readonly oben = new THREE.Vector3(0, 1, 0);
  private readonly ebene = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly uv = new THREE.Vector4();
  private readonly zuschnitt = new SpiegelEmpfaenger();
  private readonly teilprojektion = new THREE.Matrix4();
  private readonly linsenmatrix = new THREE.Matrix4();
  private readonly letztePosition = new THREE.Vector3();
  private readonly letzteDrehung = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly drehung = new THREE.Quaternion();
  private letztesLicht = NaN;
  private letzteKarte: THREE.Texture | null = null;
  private letzterKartenstand = -1;
  private kopie = false;
  private aufnahme = -Infinity;
  private figurImSpiegel = false;
  private eingemessen = false;

  constructor(private readonly material: THREE.MeshStandardMaterial) {
    this.ziel.texture.name = 'Felsmulde Beckenspiegel';
    this.tiefe.minFilter = this.tiefe.magFilter = THREE.LinearFilter;
    this.tiefe.needsUpdate = true;

    const grund = material.onBeforeCompile;
    const schluessel = material.customProgramCacheKey();
    material.customProgramCacheKey = () => schluessel + '|felsmuldenbecken';
    material.onBeforeCompile = (shader, renderer) => {
      grund.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.spiegel, {
        uBeckenTiefe: { value: this.tiefe },
        uBeckenRand: { value: BECKEN_RAND },
        uBeckenEingemessen: { value: 0 },
      });
      const eingemessen = shader.uniforms.uBeckenEingemessen;
      eingemessen.value = this.eingemessen ? 1 : 0;
      this.tiefenSchalter = eingemessen;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D uBeckenTiefe;
uniform vec4 uBeckenRand;
uniform float uBeckenEingemessen;`)
        .replace('normal.xy * 0.03', '(normal.xy - nonPerturbedNormal.xy) * 0.028')
        .replace('  float cosBlick =', `  if (uBeckenEingemessen > 0.5) {
    vec2 teichUV = (vWasserPos.xz - uBeckenRand.xy) / uBeckenRand.zw;
    float beckenTiefe = texture2D(uBeckenTiefe, teichUV).r * 0.90;
    float einfall = clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    dicke = beckenTiefe / max(0.65, sqrt(1.0 - (1.0 - einfall * einfall) / 1.777));
    ${KRONENLICHT_AN ? `// D744: Auch die Sonne verliert auf ihrem Weg zum Grund. Im Wasser steht sie steiler (Brechung 1,333).
    #if NUM_DIR_LIGHTS > 0
      float sonnenhoch = clamp(dot(nonPerturbedNormal, directionalLights[0].direction), 0.0, 1.0);
      dicke += beckenTiefe / sqrt(1.0 - (1.0 - sonnenhoch * sonnenhoch) / 1.777);
    #endif` : ''}
    ${FELSLAUB_AN ? '// D741: Klares Waldwasser streut kaum. Der alte Wert lag über dem Spiegelbild der Mauer und las sich als Milch.\n    outgoingLight += vec3(.0026,.0036,.0022) * (1.0 - exp(-1.3 * dicke));' : 'outgoingLight += vec3(.014,.028,.023) * (1.0 - exp(-1.3 * dicke));'}
    ${MULDENSTOFF_AN ? `// D755: Gelöste Gerbstoffe aus dem Laub am Grund färben den Tümpel teebraun, der Grund tritt zurück und die Spiegelung trägt das Bild.
    dicke *= 2.4;
    outgoingLight *= vec3(1.12, .74, .66);` : ''}
  }
  float cosBlick =`);
    };
  }

  private tiefenSchalter?: { value: number };

  vermesse(objekt: THREE.Object3D): void {
    this.rand.setFromObject(objekt, true);
    const { min, max } = this.rand;
    this.eingemessen = Math.abs(min.x - BECKEN_RAND.x) <= .02 &&
      Math.abs(min.z - BECKEN_RAND.y) <= .02 && Math.abs(min.y - BECKEN_HOEHE) <= .02 &&
      Math.abs(max.x - min.x - BECKEN_RAND.z) <= .02 &&
      Math.abs(max.z - min.z - BECKEN_RAND.w) <= .02 && max.y - min.y <= .005;
    if (this.tiefenSchalter) this.tiefenSchalter.value = this.eingemessen ? 1 : 0;
    this.spiegel.uSpiegelHoehe.value = min.y;
    this.spiegel.uSpiegelAn.value = 0;
  }

  aktualisiere(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera, licht: number): void {
    UFERZEIT.value = performance.now() / 1000;
    if (!this.eingemessen || !(kamera instanceof THREE.PerspectiveCamera)) return;
    kamera.getWorldPosition(this.position);
    const h = this.rand.min.y;
    if (this.position.y <= h + .05 || this.rand.distanceToPoint(this.position) > 28 ||
      !this.sicht.setFromProjectionMatrix(this.sichtmatrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse),
        kamera.coordinateSystem, kamera.reversedDepth).intersectsBox(this.rand)) {
      this.spiegel.uSpiegelAn.value = 0;
      return;
    }
    kamera.getWorldQuaternion(this.drehung);
    const karte = this.material.envMap;
    const jetzt = performance.now();
    if (this.spiegel.uSpiegelAn.value && licht === this.letztesLicht &&
      karte === this.letzteKarte && (karte?.version ?? -1) === this.letzterKartenstand &&
      this.linsenmatrix.equals(kamera.projectionMatrix) &&
      haeltSpiegelbild(this.position.distanceTo(this.letztePosition), this.drehung.angleTo(this.letzteDrehung),
        jetzt - this.aufnahme, this.figurImSpiegel, this.kopie)) {
      this.kopie = true;
      return;
    }

    const r = this.kamera;
    r.copy(kamera, false);
    r.position.copy(this.position);
    r.position.y = 2 * h - r.position.y;
    this.punkt.set(0, 0, -1).applyQuaternion(this.drehung).add(this.position);
    this.punkt.y = 2 * h - this.punkt.y;
    r.up.copy(this.oben).applyQuaternion(this.drehung);
    r.up.y *= -1;
    r.lookAt(this.punkt);
    r.updateMatrixWorld(true);
    const p = r.projectionMatrix.elements;
    p[8] *= -1;
    p[12] *= -1;
    this.spiegel.uSpiegelMatrix.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
      .multiply(r.projectionMatrix).multiply(r.matrixWorldInverse);
    this.ebene.setFromNormalAndCoplanarPoint(this.oben, this.rand.min).applyMatrix4(r.matrixWorldInverse);
    this.clip.set(this.ebene.normal.x, this.ebene.normal.y, this.ebene.normal.z, this.ebene.constant);
    this.q.set((Math.sign(this.clip.x) + p[8]) / p[0], (Math.sign(this.clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    p[2] = this.clip.x; p[6] = this.clip.y; p[10] = this.clip.z + 1; p[14] = this.clip.w;

    this.begrenzeAufnahme(h);
    if (this.ziel.scissorTest) {
      this.zuschnitt.halmsicht(r, BREITE, HOEHE, this.ziel.scissor, this.teilprojektion);
      r.projectionMatrix.copy(this.teilprojektion);
    }
    r.projectionMatrixInverse.copy(r.projectionMatrix).invert();
    this.figurImSpiegel = false;
    this.zeichne(gl, szene);
    this.aufnahme = jetzt;
    this.letztesLicht = licht;
    this.letzteKarte = karte;
    this.letzterKartenstand = karte?.version ?? -1;
    this.linsenmatrix.copy(kamera.projectionMatrix);
    this.letztePosition.copy(this.position);
    this.letzteDrehung.copy(this.drehung);
    this.kopie = false;
    this.spiegel.uSpiegelAn.value = 1;
  }

  private begrenzeAufnahme(h: number): void {
    const { min, max } = this.rand;
    let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
    this.ziel.scissorTest = false;
    this.ziel.viewport.set(0, 0, BREITE, HOEHE);
    for (let ecke = 0; ecke < 4; ecke++) {
      const uv = this.uv.set(ecke & 1 ? max.x : min.x, h, ecke & 2 ? max.z : min.z, 1)
        .applyMatrix4(this.spiegel.uSpiegelMatrix.value);
      // Bei einem Teil der Fläche hinter der Kamera das ganze Ziel aktualisieren.
      if (uv.w <= .001) return;
      u0 = Math.min(u0, uv.x / uv.w); u1 = Math.max(u1, uv.x / uv.w);
      v0 = Math.min(v0, uv.y / uv.w); v1 = Math.max(v1, uv.y / uv.w);
    }
    // Zweifache Wellenamplitude (Differenz der Normalen) plus Texelfilterreserve.
    const x0 = Math.max(0, Math.floor((u0 - RAND_UV) * BREITE));
    const x1 = Math.min(BREITE, Math.ceil((u1 + RAND_UV) * BREITE));
    const y0 = Math.max(0, Math.floor((v0 - RAND_UV) * HOEHE));
    const y1 = Math.min(HOEHE, Math.ceil((v1 + RAND_UV) * HOEHE));
    if (x1 <= x0 || y1 <= y0) return;
    this.ziel.scissor.set(x0, y0, x1 - x0, y1 - y0);
    this.ziel.viewport.copy(this.ziel.scissor);
    this.ziel.scissorTest = true;
  }

  private zeichne(gl: THREE.WebGLRenderer, szene: THREE.Scene): void {
    const ziel = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    const auto = gl.shadowMap.autoUpdate, schatten = gl.shadowMap.needsUpdate;
    const zeichne = gl.renderBufferDirect;
    const kameraSpiegel = this.kamera, merkeFigur = () => { this.figurImSpiegel = true; };
    try {
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
      gl.renderBufferDirect = function (kamera, ...argumente) {
        const [, geo, material, objekt] = argumente;
        if (kamera === kameraSpiegel && (material.userData.istWasser ||
          KRAUT.test(objekt.name) || KRAUT.test(material.name) || objekt.name.startsWith('Grasteppich') ||
          geo.hasAttribute('aZelle') || geo.hasAttribute('aFenster'))) return;
        if (kamera === kameraSpiegel && objekt instanceof THREE.SkinnedMesh) merkeFigur();
        zeichne.call(this, kamera, ...argumente);
      };
      gl.setRenderTarget(this.ziel);
      gl.clear();
      gl.render(szene, this.kamera);
    } finally {
      gl.renderBufferDirect = zeichne;
      gl.setRenderTarget(ziel, seite, mip);
      gl.shadowMap.autoUpdate = auto;
      gl.shadowMap.needsUpdate = schatten;
    }
  }

  dispose(): void {
    this.ziel.dispose();
    this.tiefe.dispose();
  }
}
