/**
 * BRACHLAND — Spiegelbild auf stillem Wasser (D280, `?gewaesser=1` / `?echt=1`)
 *
 * Teiche und Weiher spiegelten nur die Himmelskarte: Bei flachem Blick lag eine helle, glatte Fläche wie
 * Eis zwischen den Ufern, ohne das Spiegelbild der Bäume (Teich-Render 14.11.2026). Stilles Wasser wirkt
 * erst mit dem Spiegelbild der Umgebung echt. Hier: **eine** waagerechte Spiegelebene je Bild — die des
 * nächsten gemeldeten Stillgewässers —, ein Szenenpass aus der gespiegelten Kamera in ein HalfFloat-Ziel in
 * voller Auflösung (D281), mit schräger Clip-Ebene (Lengyel), damit nichts unter dem Spiegel ins Bild kommt.
 * Das Wassermaterial (`bandmaterial.ts`) liest das Bild über `SPIEGELBILD.matrix` und ersetzt damit die
 * Himmelsstrahlung, wo die Fläche auf der Spiegelhöhe liegt; Fresnel und Wellen bleiben im Material.
 *
 * Kosten: ein zusätzlicher Szenenpass in voller Auflösung, begrenzt auf den sichtbaren Wasserstreifen (ADR-0016,
 * Stufe „Ultra“). Wasserflächen selbst werden für den Pass ausgeblendet (`userData.istWasser`).
 */
import * as THREE from 'three';

/** Uniforms, die jedes Wassermaterial teilt. `an` 0 = kein Spiegelbild in diesem Bild. */
export const SPIEGELBILD = {
  karte: { value: null as THREE.Texture | null },
  matrix: { value: new THREE.Matrix4() },
  hoehe: { value: 0 },
  an: { value: 0 },
};

export interface Spiegelflaeche { x: number; z: number; hoehe: number; radius: number }
const flaechen = new Set<Spiegelflaeche>();

/** Ein Stillgewässer anmelden; gibt die Abmeldung zurück. */
export function meldeSpiegelflaeche(f: Spiegelflaeche): () => void {
  flaechen.add(f);
  return () => { flaechen.delete(f); };
}

/** Wie weit ausserhalb des Gewässers das Spiegelbild noch gerechnet wird (Meter). */
const REICHWEITE = 160;

// Ecken des Kamerastumpfs: Bit 0 = rechts, Bit 1 = oben, Bit 2 = fern.
const KANTEN = [[0,1],[2,3],[4,5],[6,7], [0,2],[1,3],[4,6],[5,7], [0,4],[1,5],[2,6],[3,7]];

/** Hülle aller sichtbaren Empfänger, auch Bachbänder weit außerhalb des gewählten Teichs.
 * Zwei parallele Ebenen schneiden den Kamerastumpf. Die Ecken des Schnittkörpers sind
 * alte Ecken oder Schnittpunkte der zwölf Kanten. Bei positivem Projektionsnenner
 * liegen die UV-Extrema an diesen Ecken. */
export class SpiegelAusschnitt {
  private readonly ecken = Array.from({ length: 8 }, () => new THREE.Vector3());
  private readonly punkt = new THREE.Vector3();
  private readonly uv = new THREE.Vector4();

  berechne(kamera: THREE.PerspectiveCamera, matrix: THREE.Matrix4, hoehe: number,
    breite: number, bildhoehe: number, ausschnitt: THREE.Vector4): void {
    ausschnitt.set(0, 0, breite, bildhoehe);
    if (kamera.reversedDepth || kamera.coordinateSystem !== THREE.WebGLCoordinateSystem) return;
    const unten = hoehe - .601, oben = hoehe + .601; // Shadergrenze 0,6 m plus Rundungsreserve
    // Reserve für das versetzte Teilpixel des nachfolgenden TAA-Hauptbilds.
    const sx = 1 + 4 / breite, sy = 1 + 4 / bildhoehe;
    let links = Infinity, rechts = -Infinity, boden = Infinity, decke = -Infinity;
    const sammle = (p: THREE.Vector3) => {
      const uv = this.uv.set(p.x, p.y, p.z, 1).applyMatrix4(matrix);
      if (!(uv.w > kamera.near)) return false;
      const x = uv.x / uv.w, y = uv.y / uv.w;
      links = Math.min(links, x); rechts = Math.max(rechts, x);
      boden = Math.min(boden, y); decke = Math.max(decke, y);
      return true;
    };
    for (let i = 0; i < 8; i++) {
      const p = this.ecken[i].set(i & 1 ? sx : -sx, i & 2 ? sy : -sy, i & 4 ? 1 : -1).unproject(kamera);
      if (p.y >= unten && p.y <= oben && !sammle(p)) return;
    }
    for (const [a,b] of KANTEN) {
      const p = this.ecken[a], q = this.ecken[b];
      for (let grenze = 0; grenze < 2; grenze++) {
        const y = grenze ? oben : unten;
        if ((p.y < y && q.y > y) || (p.y > y && q.y < y)) {
          this.punkt.lerpVectors(p, q, (y - p.y) / (q.y - p.y));
          if (!sammle(this.punkt)) return;
        }
      }
    }
    if (links === Infinity) { ausschnitt.set(0, 0, 0, 0); return; }
    if (!Number.isFinite(links + rechts + boden + decke)) return;
    // ±0,03 UV durch die Wellennormale. Zwei Zielpixel decken die bilineare
    // Probe und die Rundung der Rasterkoordinaten ab. Kein neues Mipniveau.
    const x0 = Math.max(0, Math.floor((links - .03) * breite) - 2);
    const y0 = Math.max(0, Math.floor((boden - .03) * bildhoehe) - 2);
    const x1 = Math.min(breite, Math.ceil((rechts + .03) * breite) + 2);
    const y1 = Math.min(bildhoehe, Math.ceil((decke + .03) * bildhoehe) + 2);
    ausschnitt.set(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  }
}

export class Spiegelbild {
  private ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  private kamera = new THREE.PerspectiveCamera();
  private wasser: THREE.Object3D[] = [];
  private bild = 0;
  private readonly ausschnitt = new SpiegelAusschnitt();
  private groesse = new THREE.Vector2();
  private v = new THREE.Vector3(); private ziel3 = new THREE.Vector3(); private blick = new THREE.Vector3();
  private dreh = new THREE.Matrix4(); private ebene = new THREE.Plane(); private clip = new THREE.Vector4();
  private q = new THREE.Vector4(); private oben = new THREE.Vector3(0, 1, 0);

  constructor() { SPIEGELBILD.karte.value = this.ziel.texture; }

  dispose(): void { this.ziel.dispose(); SPIEGELBILD.an.value = 0; SPIEGELBILD.karte.value = null; }

  /** Vor dem Hauptbild aufrufen. */
  aktualisiere(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.PerspectiveCamera): void {
    const k = kamera.position;
    let beste: Spiegelflaeche | null = null, bestAbstand = Infinity;
    for (const f of flaechen) {
      if (k.y <= f.hoehe + 0.05) continue;   // unter Wasser: kein Spiegel von oben
      const d = Math.hypot(k.x - f.x, k.z - f.z) - f.radius;
      if (d < REICHWEITE && d < bestAbstand) { bestAbstand = d; beste = f; }
    }
    if (!beste) { SPIEGELBILD.an.value = 0; return; }
    const h = beste.hoehe;
    if (this.bild++ === 0) console.info(`[spiegel] Ebene ${h.toFixed(2)} m bei ${beste.x.toFixed(0)}/${beste.z.toFixed(0)}, ${flaechen.size} Flächen`);

    // Spiegeltextur und Hauptbild behalten dieselben Pixelmaße.
    gl.getDrawingBufferSize(this.groesse);
    // D281: volle Auflösung (Stufe „Ultra“, ADR-0016) — in halber war das Spiegelbild treppig.
    const b = Math.max(2, this.groesse.x), hh = Math.max(2, this.groesse.y);
    if (this.ziel.width !== b || this.ziel.height !== hh) this.ziel.setSize(b, hh);

    // Gespiegelte Kamera an der Ebene y = h (nach three.js `Reflector`).
    const r = this.kamera;
    kamera.updateWorldMatrix(true, false);
    r.copy(kamera, false);
    r.position.set(k.x, 2 * h - k.y, k.z);
    this.dreh.extractRotation(kamera.matrixWorld);
    this.blick.set(0, 0, -1).applyMatrix4(this.dreh).add(k);
    this.ziel3.set(this.blick.x, 2 * h - this.blick.y, this.blick.z);
    r.up.set(0, 1, 0).applyMatrix4(this.dreh); r.up.y = -r.up.y;
    r.lookAt(this.ziel3);
    r.updateMatrixWorld();
    r.projectionMatrix.copy(kamera.projectionMatrix);
    r.projectionMatrix.elements[8] *= -1; r.projectionMatrix.elements[12] *= -1;

    SPIEGELBILD.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(r.projectionMatrix).multiply(r.matrixWorldInverse);

    this.ausschnitt.berechne(kamera, SPIEGELBILD.matrix.value, h, b, hh, this.ziel.scissor);
    if (!this.ziel.scissor.z || !this.ziel.scissor.w) { SPIEGELBILD.an.value = 0; return; }
    this.ziel.scissorTest = this.ziel.scissor.z < b || this.ziel.scissor.w < hh;

    // Wasserflächen **jedes Bild** neu sammeln (Kacheln kommen und gehen). Früher alle 60 Bilder: Beim
    // Laden (Messlauf SwiftShader: ~16 Bilder in 10 min) fehlte das Bachband in der Liste des ersten Bilds,
    // wurde in den Spiegelpass gezeichnet und las dabei das Ziel, in das es schrieb (GL-Rückkopplung,
    // „Feedback loop formed between Framebuffer and active Texture“). Ein Durchlauf über ~1.300 Objekte.
    {
      this.wasser.length = 0;
      szene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(m) ? m.some(x => x.userData.istWasser) : m?.userData.istWasser) this.wasser.push(o);
      });
    }

    // Schräge Clip-Ebene: nur, was über dem Spiegel liegt.
    this.ebene.setFromNormalAndCoplanarPoint(this.oben, this.v.set(beste.x, h, beste.z)).applyMatrix4(r.matrixWorldInverse);
    this.clip.set(this.ebene.normal.x, this.ebene.normal.y, this.ebene.normal.z, this.ebene.constant);
    const p = r.projectionMatrix.elements;
    this.q.set((Math.sign(this.clip.x) + p[8]) / p[0], (Math.sign(this.clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    p[2] = this.clip.x; p[6] = this.clip.y; p[10] = this.clip.z + 1; p[14] = this.clip.w;
    r.projectionMatrixInverse.copy(r.projectionMatrix).invert();

    const sichtbar = this.wasser.map((o) => o.visible);
    const vorher = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    const schatten = gl.shadowMap.autoUpdate;
    try {
      this.wasser.forEach(o => { o.visible = false; });
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(this.ziel);
      gl.clear();
      gl.render(szene, r);
    } finally {
      // Die Zielbindung stellt auch dessen eigenen Viewport und Scissor wieder her.
      gl.setRenderTarget(vorher, seite, mip);
      gl.shadowMap.autoUpdate = schatten;
      this.wasser.forEach((o, i) => { o.visible = sichtbar[i]; });
    }

    SPIEGELBILD.hoehe.value = h;
    SPIEGELBILD.an.value = 1;
  }
}
