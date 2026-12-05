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

export const WEHR_SPIEGEL = { hoehenband: 0.86, normalenversatz: 0.045 } as const;
const STANDARD_SPIEGEL = { hoehenband: 0.6, normalenversatz: 0.03 };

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
    breite: number, bildhoehe: number, ausschnitt: THREE.Vector4, band = .6, versatz = .03): void {
    ausschnitt.set(0, 0, breite, bildhoehe);
    if (kamera.reversedDepth || kamera.coordinateSystem !== THREE.WebGLCoordinateSystem) return;
    const unten = hoehe - band - .001, oben = hoehe + band + .001;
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
    // Zwei Zielpixel zusätzlich zum Normalenversatz decken die bilineare
    // Probe und die Rundung der Rasterkoordinaten ab. Kein neues Mipniveau.
    const x0 = Math.max(0, Math.floor((links - versatz) * breite) - 2);
    const y0 = Math.max(0, Math.floor((boden - versatz) * bildhoehe) - 2);
    const x1 = Math.min(breite, Math.ceil((rechts + versatz) * breite) + 2);
    const y1 = Math.min(bildhoehe, Math.ceil((decke + versatz) * bildhoehe) + 2);
    ausschnitt.set(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
  }
}

/** Sichtbare Wasserflächen begrenzen die zweite Kamera. Nur die Empfänger,
 * die im Hauptbild liegen, können Texel aus dem Spiegelziel lesen. */
export class SpiegelEmpfaenger {
  private readonly sicht = new THREE.Frustum();
  private readonly spiegelSicht = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly skala = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private readonly punkt = new THREE.Vector4();
  private readonly puffer = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly schnitt = [new THREE.Plane(), new THREE.Plane()];
  private readonly fallbackschnitt = Array.from({length: 2}, () =>
    Array.from({length: 12}, () => new THREE.Vector3()));
  private readonly uv = new THREE.Box2();
  private readonly cache = new WeakMap<THREE.BufferGeometry, {
    position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; index: THREE.BufferAttribute | null;
    version: number; indexstand: number; gruppen: THREE.Box3[];
  }>();

  private gruppen(geo: THREE.BufferGeometry) {
    const position = geo.getAttribute('position'), index = geo.getIndex();
    const version = 'data' in position ? position.data.version : position.version;
    const alt = this.cache.get(geo);
    if (alt && alt.position === position && alt.index === index && alt.version === version
      && alt.indexstand === (index?.version ?? 0)) return alt;
    const gruppen: THREE.Box3[] = [];
    const anzahl = index?.count ?? position.count;
    // Je 16 aufeinanderfolgende Dreiecke: lange Bandkacheln bleiben auch an der Nahgrenze lokal.
    for (let i = 0; i < anzahl; i += 48) {
      const box = new THREE.Box3();
      for (let j = i; j < Math.min(i + 48, anzahl); j++)
        box.expandByPoint(this.puffer[0].fromBufferAttribute(position, index ? index.getX(j) : j));
      gruppen.push(box);
    }
    const neu = { position, index, version, indexstand: index?.version ?? 0, gruppen };
    this.cache.set(geo, neu);
    return neu;
  }

  private sammle(x: number, y: number, z: number, spiegel: THREE.Matrix4): boolean {
    const p = this.punkt.set(x,y,z,1).applyMatrix4(spiegel);
    if (!(p.w > .001)) return false;
    const u = p.x / p.w, v = p.y / p.w;
    this.uv.min.x = Math.min(this.uv.min.x, u); this.uv.max.x = Math.max(this.uv.max.x, u);
    this.uv.min.y = Math.min(this.uv.min.y, v); this.uv.max.y = Math.max(this.uv.max.y, v);
    return true;
  }

  /** Für eine vollständig sichtbare Gruppe reichen die acht Ecken ihrer Hülle.
   * Mit positivem homogenem Nenner liegen alle UV-Extrema des Kastens auf den Ecken. */
  private sichtbareBox(spiegel: THREE.Matrix4): boolean {
    const { min, max } = this.box;
    for (const ebene of this.sicht.planes) {
      const n = ebene.normal;
      if (ebene.constant + n.x * (n.x >= 0 ? min.x : max.x) + n.y * (n.y >= 0 ? min.y : max.y) +
        n.z * (n.z >= 0 ? min.z : max.z) < 0) return false;
    }
    const m = spiegel.elements;
    if (m[15] + m[3] * (m[3] >= 0 ? min.x : max.x) + m[7] * (m[7] >= 0 ? min.y : max.y) +
      m[11] * (m[11] >= 0 ? min.z : max.z) <= .001) return false;
    for (let i = 0; i < 8; i++)
      this.sammle(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, spiegel);
    return true;
  }

  /** Nahe oder nur teilweise sichtbare Dreiecke exakt am erweiterten Hauptfrustum und Höhenband schneiden. */
  private dreieck(spiegel: THREE.Matrix4): boolean {
    let quelle = this.fallbackschnitt[0], ziel = this.fallbackschnitt[1], n = 3;
    for (let i = 0; i < 3; i++) quelle[i].copy(this.puffer[i]);
    for (let i = 0; i < 8 && n; i++) {
      const ebene = i < 6 ? this.sicht.planes[i] : this.schnitt[i-6];
      let m = 0, a = quelle[n-1], da = ebene.distanceToPoint(a);
      for (let j = 0; j < n; j++) {
        const b = quelle[j], db = ebene.distanceToPoint(b);
        if ((da < 0) !== (db < 0)) ziel[m++].lerpVectors(a,b,da/(da-db));
        if (db >= 0) ziel[m++].copy(b);
        a = b; da = db;
      }
      const vorher = quelle; quelle = ziel; ziel = vorher; n = m;
    }
    for (let j = 0; j < n; j++) {
      const p = quelle[j];
      if (!this.sammle(p.x,p.y,p.z,spiegel)) return false;
    }
    return true;
  }

  begrenze(kamera: THREE.PerspectiveCamera, spiegel: THREE.Matrix4, h: number, breite: number,
    hoehe: number, wasser: readonly THREE.Mesh[], rahmen: THREE.Vector4, band = .6, versatz = .03): void {
    if (kamera.reversedDepth || kamera.coordinateSystem !== THREE.WebGLCoordinateSystem) return;
    this.skala.makeScale(1/(1+4/breite),1/(1+4/hoehe),1);
    this.matrix.multiplyMatrices(this.skala,kamera.projectionMatrix).multiply(kamera.matrixWorldInverse);
    this.sicht.setFromProjectionMatrix(this.matrix);
    const rand = band + .002;
    this.schnitt[0].normal.set(0,1,0); this.schnitt[0].constant = rand-h;
    this.schnitt[1].normal.set(0,-1,0); this.schnitt[1].constant = rand+h;
    this.uv.makeEmpty();
    for (const mesh of wasser) {
      if (!mesh.layers.test(kamera.layers)) continue;
      const geo = mesh.geometry;
      if (mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh ||
        geo.morphAttributes.position || !geo.hasAttribute('position')) return;
      mesh.updateWorldMatrix(true,false);
      if (!geo.boundingBox) geo.computeBoundingBox();
      this.box.copy(geo.boundingBox!).applyMatrix4(mesh.matrixWorld);
      if (this.box.min.y > h+rand || this.box.max.y < h-rand || !this.sicht.intersectsBox(this.box)) continue;
      const {position,index,gruppen} = this.gruppen(geo);
      for (let i = 0; i < gruppen.length; i++) {
        this.box.copy(gruppen[i]).applyMatrix4(mesh.matrixWorld);
        this.box.min.y = Math.max(this.box.min.y,h-rand); this.box.max.y = Math.min(this.box.max.y,h+rand);
        if (this.box.isEmpty() || !this.sicht.intersectsBox(this.box)) continue;
        if (this.sichtbareBox(spiegel)) continue;
        // Das Lesen der übrigen Banddreiecke entfällt bereits auf Gruppenebene.
        // Projiziert wird nur der Anteil der Dreiecke, den der Wassershader erreichen kann.
        const ende = Math.min((i+1)*48,index?.count ?? position.count);
        for (let j = i*48; j+2 < ende; j+=3) {
          for (let k = 0; k < 3; k++) this.puffer[k]
            .fromBufferAttribute(position,index ? index.getX(j+k) : j+k).applyMatrix4(mesh.matrixWorld);
          if (!this.dreieck(spiegel)) return;
        }
      }
    }
    if (this.uv.isEmpty()) { rahmen.set(0,0,0,0); return; }
    const x = Math.max(rahmen.x, Math.floor((this.uv.min.x-versatz)*breite)-2);
    const y = Math.max(rahmen.y, Math.floor((this.uv.min.y-versatz)*hoehe)-2);
    const rechts = Math.min(rahmen.x+rahmen.z, Math.ceil((this.uv.max.x+versatz)*breite)+2);
    const oben = Math.min(rahmen.y+rahmen.w, Math.ceil((this.uv.max.y+versatz)*hoehe)+2);
    rahmen.set(x,y,Math.max(0,rechts-x),Math.max(0,oben-y));
  }

  /** Verengt den Stumpf auf das Fenster. Seine NDC gehören zum gleich großen Viewport. */
  halmsicht(kamera: THREE.Camera, breite: number, hoehe: number, f: THREE.Vector4, projektion?: THREE.Matrix4): THREE.Frustum {
    const sx = breite / f.z, sy = hoehe / f.w;
    this.skala.set(sx,0,0,(breite-2*f.x-f.z)/f.z, 0,sy,0,(hoehe-2*f.y-f.w)/f.w, 0,0,1,0, 0,0,0,1);
    this.matrix.multiplyMatrices(this.skala,kamera.projectionMatrix);
    projektion?.copy(this.matrix);
    this.matrix.multiply(kamera.matrixWorldInverse);
    return this.spiegelSicht.setFromProjectionMatrix(this.matrix,kamera.coordinateSystem,kamera.reversedDepth);
  }
}

export class Spiegelbild {
  private ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
  private kamera = new THREE.PerspectiveCamera();
  private wasser: THREE.Mesh[] = [];
  private empfang: THREE.Mesh[] = [];
  private starreFelder: THREE.Mesh[] = [];
  private teilpruefung: THREE.Mesh[] = [];
  private verborgen: THREE.Mesh[] = [];
  private readonly empfaenger = new SpiegelEmpfaenger();
  private bild = 0;
  private readonly ausschnitt = new SpiegelAusschnitt();
  private groesse = new THREE.Vector2();
  private v = new THREE.Vector3(); private ziel3 = new THREE.Vector3(); private blick = new THREE.Vector3();
  private dreh = new THREE.Matrix4(); private ebene = new THREE.Plane(); private clip = new THREE.Vector4();
  private readonly volleProjektion = new THREE.Matrix4();
  private readonly teilProjektion = new THREE.Matrix4();
  private q = new THREE.Vector4(); private oben = new THREE.Vector3(0, 1, 0);

  constructor(private readonly wehr = false, private readonly feldSicht = false,
    private readonly teilViewport = false) {
    SPIEGELBILD.karte.value = this.ziel.texture;
  }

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

    // D281 hält das Spiegelziel in voller Auflösung.
    gl.getDrawingBufferSize(this.groesse);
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

    const profil = this.wehr ? WEHR_SPIEGEL : STANDARD_SPIEGEL;
    // Differenz zweier Einheitsnormalen kann pro Komponente bis zu zwei betragen.
    const versatz = profil.normalenversatz * (this.wehr ? 2 : 1);
    this.ausschnitt.berechne(kamera, SPIEGELBILD.matrix.value, h, b, hh, this.ziel.scissor, profil.hoehenband, versatz);
    if (!this.ziel.scissor.z || !this.ziel.scissor.w) { SPIEGELBILD.an.value = 0; return; }
    this.wasser.length = this.empfang.length = this.starreFelder.length = this.teilpruefung.length = this.verborgen.length = 0;
    let brauchtVolleGeometrie = gl.shadowMap.needsUpdate;
    szene.traverseVisible(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material;
      if (Array.isArray(m) ? m.some(x => x.userData.istWasser) : m.userData.istWasser) {
        this.wasser.push(o);
        if (Array.isArray(m) ? m.some(x => x.userData.spiegelEmpfang !== false) : m.userData.spiegelEmpfang !== false)
          this.empfang.push(o);
      }
      else {
        // Eine angeforderte Schattenkarte oder die Brechungs-Voraufnahme kann
        // Geometrie außerhalb des Farbausschnitts abtasten.
        if (!brauchtVolleGeometrie) brauchtVolleGeometrie = Array.isArray(m)
          ? m.some(x => x.transmission > 0) : m.transmission > 0;
        if (this.feldSicht && o.userData.starreSpiegelfelder) this.starreFelder.push(o);
        if (o.frustumCulled && (o.geometry.hasAttribute('aZelle') || o.geometry.hasAttribute('aFenster')))
          this.teilpruefung.push(o);
      }
    });
    this.empfaenger.begrenze(kamera, SPIEGELBILD.matrix.value, h, b, hh, this.empfang, this.ziel.scissor, profil.hoehenband, versatz);
    if (!this.ziel.scissor.z || !this.ziel.scissor.w) { SPIEGELBILD.an.value = 0; return; }
    this.ziel.scissorTest = this.ziel.scissor.z < b || this.ziel.scissor.w < hh;

    // Schräge Clip-Ebene: nur, was über dem Spiegel liegt.
    this.ebene.setFromNormalAndCoplanarPoint(this.oben, this.v.set(beste.x, h, beste.z)).applyMatrix4(r.matrixWorldInverse);
    this.clip.set(this.ebene.normal.x, this.ebene.normal.y, this.ebene.normal.z, this.ebene.constant);
    const p = r.projectionMatrix.elements;
    this.q.set((Math.sign(this.clip.x) + p[8]) / p[0], (Math.sign(this.clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    p[2] = this.clip.x; p[6] = this.clip.y; p[10] = this.clip.z + 1; p[14] = this.clip.w;
    r.projectionMatrixInverse.copy(r.projectionMatrix).invert();

    const sicht = this.ziel.scissorTest && !brauchtVolleGeometrie
      ? this.empfaenger.halmsicht(r, b, hh, this.ziel.scissor, this.teilViewport ? this.teilProjektion : undefined)
      : undefined;
    const teilViewport = sicht && this.teilViewport;
    if (sicht) {
      for (const teil of this.teilpruefung) {
        teil.updateWorldMatrix(true,false);
        if (!teil.intersectsFrustum(sicht)) this.verborgen.push(teil);
      }
    }
    const vorher = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    const schatten = gl.shadowMap.autoUpdate;
    try {
      for (const o of this.wasser) o.visible = false;
      for (const o of this.verborgen) o.visible = false;
      gl.shadowMap.autoUpdate = false;
      if (teilViewport) {
        // Darstellungsfenster und Projektion gemeinsam beschneiden. Die Auflösung
        // und die UV-Koordinaten des Spiegelbilds bleiben dabei pixelgleich.
        this.volleProjektion.copy(r.projectionMatrix);
        r.projectionMatrix.copy(this.teilProjektion);
        r.projectionMatrixInverse.copy(r.projectionMatrix).invert();
        this.ziel.viewport.copy(this.ziel.scissor);
      }
      gl.setRenderTarget(this.ziel);
      gl.clear();
      if (sicht) {
        r.userData.laubSpiegelsicht = sicht;
        for (const netz of this.starreFelder) netz.userData.spiegelfeldSicht = sicht;
        for (const teil of this.teilpruefung)
          if (teil.visible && teil.geometry.hasAttribute('aFenster')) teil.userData.halmfensterGesetzt = true;
      }
      gl.render(szene, r);
    } finally {
      delete r.userData.laubSpiegelsicht;
      for (const netz of this.starreFelder) delete netz.userData.spiegelfeldSicht;
      if (sicht) for (const teil of this.teilpruefung)
        if (teil.userData.halmfensterGesetzt) teil.userData.halmfensterGesetzt = false;
      if (teilViewport) {
        this.ziel.viewport.set(0, 0, b, hh);
        r.projectionMatrix.copy(this.volleProjektion);
        r.projectionMatrixInverse.copy(r.projectionMatrix).invert();
      }
      // Die Zielbindung stellt auch dessen eigenen Viewport und Scissor wieder her.
      gl.setRenderTarget(vorher, seite, mip);
      gl.shadowMap.autoUpdate = schatten;
      for (const o of this.wasser) o.visible = true;
      for (const o of this.verborgen) o.visible = true;
    }

    SPIEGELBILD.hoehe.value = h;
    SPIEGELBILD.an.value = 1;
  }
}
