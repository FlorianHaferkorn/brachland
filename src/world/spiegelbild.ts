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
import { SKALA } from './hochskalierung.js';
import { empfangsprofil, type Hangprofil } from './hangsicht.js';
import { zeichneKronensicht } from './laubkarten.js';
import { nurScheibe, SPRUNG, teileAuf, UEBERSTAND } from './spiegelscheiben.js';

// D574. Die Szene ändert sich zwischen der Spiegelung (Priorität 0,5) und
// dem Hauptbild (1) nicht. Die Kamera aktualisiert Three davon unabhängig.
// Nach einem Vorlauf, anderem Renderziel-Durchgang oder ausgelassenem
// Spiegel gilt wieder der normale Matrixlauf.
const gespiegelt = new WeakMap<THREE.Scene, number>();
export function zeichneNachSpiegel(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera): void {
  const bild = gespiegelt.get(szene);
  if (bild === undefined) { gl.render(szene, kamera); return; }
  gespiegelt.delete(szene);
  const an = szene.matrixWorldAutoUpdate;
  try {
    if (bild === gl.info.render.frame) szene.matrixWorldAutoUpdate = false;
    zeichneKronensicht(gl, szene, kamera);
  } finally { szene.matrixWorldAutoUpdate = an; }
}

/** Reine Gelände-, Karten- und Propgruppen enthalten keine Empfänger,
 * Brechungsmaterialien oder Halmpuffer. Gezeichnet werden sie weiterhin. */
function sucheEmpfaenger(o: THREE.Object3D, pruefe: (objekt: THREE.Object3D) => void): void {
  if (!o.visible || o.userData.ohneSpiegelEmpfang) return;
  if (o instanceof THREE.Mesh) pruefe(o);
  for (let i=0; i<o.children.length; i++) sucheEmpfaenger(o.children[i], pruefe);
}

/** Uniforms, die jedes Wassermaterial teilt. `an` 0 = kein Spiegelbild in diesem Bild. */
export const SPIEGELSICHT = new THREE.Frustum();
export const SPIEGELBILD = {
  karte: { value: null as THREE.Texture | null },
  matrix: { value: new THREE.Matrix4() },
  hoehe: { value: 0 },
  an: { value: 0 },
};

export const WEHR_SPIEGEL = { hoehenband: 0.86, normalenversatz: 0.045 } as const;
const STANDARD_SPIEGEL = { hoehenband: 0.6, normalenversatz: 0.03 };

export interface Spiegelflaeche { x: number; z: number; hoehe: number; radius: number;
  /** D1367: Trübes, bewegtes Wasser braucht kein scharfes Spiegelbild. 2 = halbe Kantenlänge; ohne Angabe volle Auflösung (D281). */
  teiler?: number;
  /** D1811: In so vielen Bildern nacheinander entsteht ein Spiegelbild; ohne Angabe wie bisher in jedem Bild ganz. */
  scheiben?: number;
  /** D1789: Der Spiegel sinkt erst auf der Grafikkarte (`flutFall`). Die Netze stehen hier noch auf alter Höhe und taugen nicht als Grenze des Ausschnitts. */
  gesunken?: boolean }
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
  // Ein schräg durch das Bild laufender Bach belegt nur einen Teil seines
  // Begrenzungsrechtecks. Die vier Diagonalen schließen dessen leere Ecken aus.
  private readonly diagonalen = new THREE.Box2();
  private readonly gruppeDiagonal = new THREE.Box2();
  private readonly kanten = Array.from({length: 4}, () => new THREE.Plane());
  private readonly ecke = new THREE.Vector3();
  private rand = Infinity;
  private readonly ufer = typeof location === 'undefined' || new URLSearchParams(location.search).get('spiegelufer') !== '0';
  private readonly winkel = typeof location === 'undefined' || new URLSearchParams(location.search).get('spiegelwinkel') !== '0';

  constructor() {
    if (!this.winkel) return;
    const trifft = this.spiegelSicht.intersectsBox;
    this.spiegelSicht.intersectsBox = box => {
      if (!trifft.call(this.spiegelSicht,box)) return false;
      if (this.rand === Infinity) return true;
      for (const p of this.kanten) {
        const n = p.normal;
        this.ecke.set(n.x >= 0 ? box.max.x : box.min.x, n.y >= 0 ? box.max.y : box.min.y,
          n.z >= 0 ? box.max.z : box.min.z);
        if (p.distanceToPoint(this.ecke) < 0) return false;
      }
      return true;
    };
  }
  private readonly matrix = new THREE.Matrix4();
  private readonly skala = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private readonly puffer = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly schnitt = [new THREE.Plane(), new THREE.Plane()];
  private readonly fallbackschnitt = Array.from({length: 2}, () =>
    Array.from({length: 12}, () => new THREE.Vector3()));
  private readonly uv = new THREE.Box2();
  private readonly wellen = typeof location === 'undefined' || new URLSearchParams(location.search).get('spiegelwellen') !== '0';
  private readonly achse = new THREE.Vector3();
  private readonly randUV = new THREE.Vector4();
  private readonly gesamtUV = new THREE.Box2();
  private readonly cache = new WeakMap<THREE.BufferGeometry, {
    position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute; index: THREE.BufferAttribute | null;
    version: number; indexstand: number; gruppen: THREE.Box3[];
    normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    normalstand: number; lot: number[];
  }>();

  private gruppen(geo: THREE.BufferGeometry) {
    const position = geo.getAttribute('position'), index = geo.getIndex();
    const version = 'data' in position ? position.data.version : position.version;
    const normal = geo.getAttribute('normal');
    const normalstand = !normal ? -1 : 'data' in normal ? normal.data.version : normal.version;
    const alt = this.cache.get(geo);
    if (alt && alt.position === position && alt.index === index && alt.version === version
      && alt.indexstand === (index?.version ?? 0) && alt.normal === normal && alt.normalstand === normalstand) return alt;
    const gruppen: THREE.Box3[] = [], lot: number[] = [];
    const anzahl = index?.count ?? position.count;
    // Je 16 aufeinanderfolgende Dreiecke: lange Bandkacheln bleiben auch an der Nahgrenze lokal.
    for (let i = 0; i < anzahl; i += 48) {
      const box = new THREE.Box3();
      let minY = normal ? 1 : -1;
      for (let j = i; j < Math.min(i + 48, anzahl); j++) {
        const k = index ? index.getX(j) : j;
        box.expandByPoint(this.puffer[0].fromBufferAttribute(position, k));
        if (normal) minY = Math.min(minY, this.puffer[0].fromBufferAttribute(normal, k).normalize().y);
      }
      lot.push(minY);
      gruppen.push(box);
    }
    const neu = { position, index, version, indexstand: index?.version ?? 0, gruppen, normal, normalstand, lot };
    this.cache.set(geo, neu);
    return neu;
  }

  private sammle(x: number, y: number, z: number, spiegel: THREE.Matrix4): boolean {
    // Nur UV und Nenner werden gebraucht. Keine Zwischenergebnisse in
    // einen Vector4 schreiben, insbesondere nicht für jeden Dreieckspunkt.
    const m = spiegel.elements;
    const w = m[3]*x + m[7]*y + m[11]*z + m[15];
    if (!(w > .001)) return false;
    const u = (m[0]*x + m[4]*y + m[8]*z + m[12])/w;
    const v = (m[1]*x + m[5]*y + m[9]*z + m[13])/w;
    this.uv.min.x = Math.min(this.uv.min.x, u); this.uv.max.x = Math.max(this.uv.max.x, u);
    this.uv.min.y = Math.min(this.uv.min.y, v); this.uv.max.y = Math.max(this.uv.max.y, v);
    if (this.winkel) {
      const {min,max} = this.gruppeDiagonal;
      min.x = Math.min(min.x,u+v); max.x = Math.max(max.x,u+v);
      min.y = Math.min(min.y,u-v); max.y = Math.max(max.y,u-v);
    }
    return true;
  }

  /** Bit je Frustumebene, die die Hülle schneiden kann. */
  private schnitte(): number {
    let maske = 0;
    const { min, max } = this.box;
    for (let i=0; i<6; i++) {
      const ebene = this.sicht.planes[i], n = ebene.normal;
      if (ebene.constant + n.x * (n.x >= 0 ? min.x : max.x) + n.y * (n.y >= 0 ? min.y : max.y) +
        n.z * (n.z >= 0 ? min.z : max.z) <= 1e-7) maske |= 1 << i;
    }
    return maske;
  }

  /** Bei positivem homogenem Nenner liegen die UV-Extrema auf den Ecken. */
  private sichtbareBox(spiegel: THREE.Matrix4): boolean {
    const { min, max } = this.box;
    const m = spiegel.elements;
    if (m[15] + m[3] * (m[3] >= 0 ? min.x : max.x) + m[7] * (m[7] >= 0 ? min.y : max.y) +
      m[11] * (m[11] >= 0 ? min.z : max.z) <= .001) return false;
    for (let i = 0; i < 8; i++)
      this.sammle(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, spiegel);
    return true;
  }

  /** Nahe oder nur teilweise sichtbare Dreiecke exakt am erweiterten Hauptfrustum und Höhenband schneiden. */
  private dreieck(spiegel: THREE.Matrix4, maske: number): boolean {
    let quelle = this.fallbackschnitt[0], ziel = this.fallbackschnitt[1], n = 3;
    for (let i = 0; i < 3; i++) quelle[i].copy(this.puffer[i]);
    for (let i = 0; i < 8 && n; i++) {
      if (!(maske & (1 << i))) continue;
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
    hoehe: number, wasser: readonly THREE.Mesh[], rahmen: THREE.Vector4, band = .6, versatz = .03, hang?: Hangprofil): void {
    this.rand = Infinity;
    this.diagonalen.makeEmpty();
    this.gruppeDiagonal.makeEmpty();
    if (kamera.reversedDepth || kamera.coordinateSystem !== THREE.WebGLCoordinateSystem) return;
    this.skala.makeScale(1/(1+4/breite),1/(1+4/hoehe),1);
    this.matrix.multiplyMatrices(this.skala,kamera.projectionMatrix).multiply(kamera.matrixWorldInverse);
    this.sicht.setFromProjectionMatrix(this.matrix);
    const rand = band + .002;
    this.schnitt[0].normal.set(0,1,0); this.schnitt[0].constant = rand-h;
    this.schnitt[1].normal.set(0,-1,0); this.schnitt[1].constant = rand+h;
    this.uv.makeEmpty();
    const eng = this.wellen && versatz === 2 * WEHR_SPIEGEL.normalenversatz;
    let nurEinheitsnormalen = eng;
    const lotAchse = this.achse.set(0,1,0).transformDirection(kamera.matrixWorldInverse);
    const gesamt = this.gesamtUV.makeEmpty();
    const randUV = this.randUV.setScalar(versatz);
    // Einheitsnormalen auf der oberen Halbkugel. Ist die Blickachse
    // abwärts geneigt, liegt die größte Projektion auf dem Horizont.
    const anteil = (a: number) => (a < 0 ? Math.sqrt(Math.max(0,1-a*a)) : 1) - a;
    const pruefen = this.ufer && hang;
    // Ein Stück im Inneren der bereits benötigten Spiegelhülle hat keinen
    // Einfluss mehr auf das Ergebnis. Nur neue Extremwerte am Hang prüfen.
    const abschliessen = (einzeln=false) => {
      if (this.uv.isEmpty()) return;
      const x0=this.uv.min.x-randUV.x, y0=this.uv.min.y-randUV.y;
      const x1=this.uv.max.x+randUV.z, y1=this.uv.max.y+randUV.w;
      const erweitert=x0<gesamt.min.x || y0<gesamt.min.y || x1>gesamt.max.x || y1>gesamt.max.y ||
        (this.winkel && !this.diagonalen.containsBox(this.gruppeDiagonal));
      if (erweitert) {
        if (pruefen && einzeln) {
          this.box.setFromPoints(this.puffer);
          this.box.min.y=Math.max(this.box.min.y,h-rand);
          this.box.max.y=Math.min(this.box.max.y,h+rand);
        }
        if (!pruefen || !pruefen.verdeckt(kamera.position,this.sicht,this.box,true)) {
          gesamt.min.x=Math.min(gesamt.min.x,x0); gesamt.min.y=Math.min(gesamt.min.y,y0);
          gesamt.max.x=Math.max(gesamt.max.x,x1); gesamt.max.y=Math.max(gesamt.max.y,y1);
          if (this.winkel) this.diagonalen.union(this.gruppeDiagonal);
        }
      }
      this.gruppeDiagonal.makeEmpty();
      this.uv.makeEmpty();
    };
    for (const mesh of wasser) {
      if (!mesh.layers.test(kamera.layers)) continue;
      const geo = mesh.geometry;
      if (mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh ||
        geo.morphAttributes.position || !geo.hasAttribute('position')) return;
      mesh.updateWorldMatrix(true,false);
      if (!geo.boundingBox) geo.computeBoundingBox();
      this.box.copy(geo.boundingBox!).applyMatrix4(mesh.matrixWorld);
      if (this.box.min.y > h+rand || this.box.max.y < h-rand || !this.sicht.intersectsBox(this.box)) continue;
      const {position,index,gruppen,lot} = this.gruppen(geo);
      const m = mesh.material, w = mesh.matrixWorld.elements;
      const profil = eng && !Array.isArray(m) && m.userData.spiegelWellen;
      // Unbekannte Empfänger dürfen beide UV-Komponenten unabhängig auslenken.
      if (profil !== 'fluss' && profil !== 'normal') nurEinheitsnormalen = false;
      const verschoben = w[0]===1 && w[5]===1 && w[10]===1 && w[15]===1 &&
        !w[1] && !w[2] && !w[3] && !w[4] && !w[6] && !w[7] && !w[8] && !w[9] && !w[11];
      const waagerecht = verschoben && profil === 'fluss' && !Array.isArray(m) &&
        !('flatShading' in m && m.flatShading) && !geo.morphAttributes.normal;
      const neigung = waagerecht && this.ufer && !Array.isArray(m) && m.userData.spiegelNeigung;
      const steine: readonly number[][] = neigung && !Array.isArray(m) ? m.userData.spiegelSteine ?? [] : [];
      randUV.setScalar(profil === 'normal' ? .03 : versatz);
      for (let i = 0; i < gruppen.length; i++) {
        // Die meisten Gruppen sind nur verschoben. Bereits vor dem
        // Transformieren aller acht Ecken das feste Höhenband prüfen.
        const g = gruppen[i];
        if (verschoben) {
          if (g.min.y+w[13] > h+rand || g.max.y+w[13] < h-rand) continue;
          this.box.min.set(g.min.x+w[12],g.min.y+w[13],g.min.z+w[14]);
          this.box.max.set(g.max.x+w[12],g.max.y+w[13],g.max.z+w[14]);
        } else this.box.copy(g).applyMatrix4(mesh.matrixWorld);
        const unten = this.box.min.y < h-rand, oben = this.box.max.y > h+rand;
        this.box.min.y = Math.max(this.box.min.y,h-rand); this.box.max.y = Math.min(this.box.max.y,h+rand);
        if (this.box.isEmpty() || !this.sicht.intersectsBox(this.box)) continue;
        if (waagerecht) {
          // Interpolation und anschließende Normierung bleiben im Kegel
          // der Ecknormalen um das Lot. Sein Radius ist die Sehnenlänge.
          if (lot[i] > 0) {
            const r = Math.sqrt(2-2*lot[i]) + .002;
            const {x,y} = lotAchse;
            randUV.set(anteil(-x)+r, anteil(-y)+r, anteil(x)+r, anteil(y)+r)
              .multiplyScalar(WEHR_SPIEGEL.normalenversatz).clampScalar(0,versatz);
            if (neigung) {
              let hub = neigung;
              const { min, max } = this.box;
              for (let k=0; k<steine.length; k++) {
                const x = steine[k][0], z = steine[k][1], radius = steine[k][2];
                if (max.x>=x-radius && min.x<=x+radius && max.z>=z-radius && min.z<=z+radius) hub+=.34;
              }
              // Die geglättete Flussnormale dreht höchstens bis zum Lot
              // (Sehnenlänge r). Bei rein horizontaler Störung bleibt die
              // Länge vor Normierung >= lot. Damit ist der zweite Weg auf
              // der Einheitskugel höchstens hub / lot.
              const grenze = (r + hub/lot[i] + .003)*WEHR_SPIEGEL.normalenversatz;
              randUV.clampScalar(0, grenze);
            }
          } else randUV.setScalar(versatz);
        }
        // Getrennte Wasserflächen können in derselben Gruppe liegen.
        // Dann kann die Box zwischen den Dreiecken weit über den Bach ragen.
        const gross = eng && this.ufer &&
          (this.box.max.x-this.box.min.x>6 || this.box.max.z-this.box.min.z>6);
        const schnitte = this.schnitte();
        if (!gross && !schnitte && this.sichtbareBox(spiegel)) { abschliessen(); continue; }
        // Das Lesen der übrigen Banddreiecke entfällt bereits auf Gruppenebene.
        // Projiziert wird nur der Anteil der Dreiecke, den der Wassershader erreichen kann.
        // Bei angeschnittenem Höhenband kann ein vorher außerhalb liegender
        // Punkt eine Seitenebene kreuzen. Die Reihenfolge der acht Schnitte
        // und damit auch den Rundungspfad in diesem Fall beibehalten.
        const maske = (unten || oben ? 63 : schnitte) | (unten ? 64 : 0) | (oben ? 128 : 0);
        const ende = Math.min((i+1)*48,index?.count ?? position.count);
        for (let j = i*48; j+2 < ende; j+=3) {
          for (let k = 0; k < 3; k++) this.puffer[k]
            .fromBufferAttribute(position,index ? index.getX(j+k) : j+k).applyMatrix4(mesh.matrixWorld);
          if (!this.dreieck(spiegel,maske)) return;
          if (gross) abschliessen(true);
        }
        if (!gross) abschliessen();
      }
    }
    if (gesamt.isEmpty()) { rahmen.set(0,0,0,0); return; }
    if (this.winkel) {
      // Die Differenz zweier Einheitsnormalen hat Länge höchstens zwei.
      // Projektion auf (1,±1) und Reserve für die bilinearen Nachbarn.
      this.rand = (nurEinheitsnormalen ? Math.SQRT2 : 2)*versatz + 3/breite + 3/hoehe;
      const {min,max} = this.diagonalen;
      const m = spiegel.elements;
      for (let i=0; i<4; i++) {
        const x = i&1 ? -1 : 1, y = i<2 ? x : -x;
        const w = this.rand + (i===0 ? -min.x : i===1 ? max.x : i===2 ? -min.y : max.y);
        this.kanten[i].setComponents(
          x*m[0]+y*m[1]+w*m[3], x*m[4]+y*m[5]+w*m[7],
          x*m[8]+y*m[9]+w*m[11], x*m[12]+y*m[13]+w*m[15]);
      }
    }
    const x = Math.max(rahmen.x, Math.floor(gesamt.min.x*breite)-2);
    const y = Math.max(rahmen.y, Math.floor(gesamt.min.y*hoehe)-2);
    const rechts = Math.min(rahmen.x+rahmen.z, Math.ceil(gesamt.max.x*breite)+2);
    const oben = Math.min(rahmen.y+rahmen.w, Math.ceil(gesamt.max.y*hoehe)+2);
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
  private readonly gemeinsam: boolean;
  private readonly empfaenger = new SpiegelEmpfaenger();
  private bild = 0;
  private readonly ausschnitt = new SpiegelAusschnitt();
  private groesse = new THREE.Vector2();
  private v = new THREE.Vector3(); private ziel3 = new THREE.Vector3(); private blick = new THREE.Vector3();
  private dreh = new THREE.Matrix4(); private ebene = new THREE.Plane(); private clip = new THREE.Vector4();
  private readonly volleProjektion = new THREE.Matrix4();
  private readonly teilProjektion = new THREE.Matrix4();
  private q = new THREE.Vector4(); private oben = new THREE.Vector3(0, 1, 0);

  /** D1811: zweites Ziel, in dem das nächste Spiegelbild in Scheiben wächst, während das Wasser noch das letzte liest. */
  private werk: THREE.WebGLRenderTarget | null = null;
  private reihe: { f: Spiegelflaeche; i: number; teile: THREE.Object3D[][]; hoehe: number; sicht: THREE.Frustum | undefined; teilViewport: boolean } | null = null;
  /** Fläche, deren ganzes Spiegelbild gerade im Wasser steht, und die Kamera beim Beginn der letzten Reihe. */
  private fertig: Spiegelflaeche | null = null;
  private readonly werkMatrix = new THREE.Matrix4();
  private readonly startOrt = new THREE.Vector3(); private readonly startDreh = new THREE.Quaternion();

  constructor(private readonly wehr = false, private readonly feldSicht = false,
    private readonly teilViewport = false) {
    this.gemeinsam = wehr && (typeof location === 'undefined' || new URLSearchParams(location.search).get('spiegelgruppe') !== '0');
    SPIEGELBILD.karte.value = this.ziel.texture;
  }

  dispose(): void { this.ziel.dispose(); this.werk?.dispose(); SPIEGELBILD.an.value = 0; SPIEGELBILD.karte.value = null; }

  /** Vor dem Hauptbild aufrufen. */
  aktualisiere(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.PerspectiveCamera): void {
    gespiegelt.delete(szene);
    const k = kamera.position;
    let beste: Spiegelflaeche | null = null, bestAbstand = Infinity;
    for (const f of flaechen) {
      if (k.y <= f.hoehe + 0.05) continue;   // unter Wasser: kein Spiegel von oben
      const d = Math.hypot(k.x - f.x, k.z - f.z) - f.radius;
      if (d < REICHWEITE && d < bestAbstand) { bestAbstand = d; beste = f; }
    }
    if (!beste) { SPIEGELBILD.an.value = 0; this.reihe = this.fertig = null; return; }
    const h = beste.hoehe, n = beste.scheiben ?? 1;
    if (this.fertig && (this.fertig !== beste || n < 2 || this.startOrt.distanceTo(k) > SPRUNG.weg || this.startDreh.angleTo(kamera.quaternion) > SPRUNG.winkel)) this.reihe = this.fertig = null;
    if (this.reihe) { this.zeichneScheibe(gl, szene); return; }
    if (this.bild++ === 0) console.info(`[spiegel] Ebene ${h.toFixed(2)} m bei ${beste.x.toFixed(0)}/${beste.z.toFixed(0)}, ${flaechen.size} Flächen`);

    // D281 hält das Spiegelziel in voller Auflösung.
    gl.getDrawingBufferSize(this.groesse);
    // D721: „volle Auflösung“ heisst die der Szene, die das Spiegelbild liest.
    if (n > 1) { this.werk ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 }); [this.ziel, this.werk] = [this.werk, this.ziel]; this.startOrt.copy(k); this.startDreh.copy(kamera.quaternion); }
    const abbildung = n > 1 ? this.werkMatrix : SPIEGELBILD.matrix.value;
    const fein = SKALA / (beste.teiler ?? 1), b = Math.max(2, Math.round(this.groesse.x * fein)), hh = Math.max(2, Math.round(this.groesse.y * fein));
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
    if (n > 1) { r.projectionMatrix.elements[0] /= UEBERSTAND; r.projectionMatrix.elements[5] /= UEBERSTAND; }

    abbildung.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(r.projectionMatrix).multiply(r.matrixWorldInverse);

    const profil = this.wehr ? WEHR_SPIEGEL : STANDARD_SPIEGEL;
    // Differenz zweier Einheitsnormalen kann pro Komponente bis zu zwei betragen.
    const versatz = profil.normalenversatz * (this.wehr ? 2 : 1);
    this.ausschnitt.berechne(kamera, abbildung, h, b, hh, this.ziel.scissor, profil.hoehenband, versatz);
    if (!this.ziel.scissor.z || !this.ziel.scissor.w) { SPIEGELBILD.an.value = 0; this.fertig = null; return; }
    this.wasser.length = this.empfang.length = this.starreFelder.length = this.teilpruefung.length = this.verborgen.length = 0;
    let brauchtVolleGeometrie = gl.shadowMap.needsUpdate;
    const pruefe = (o: THREE.Object3D) => {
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
    };
    if (this.gemeinsam) sucheEmpfaenger(szene, pruefe);
    else szene.traverseVisible(pruefe);
    if (!beste.gesunken) this.empfaenger.begrenze(kamera, abbildung, h, b, hh, this.empfang, this.ziel.scissor, profil.hoehenband, versatz,
      this.wehr ? empfangsprofil(szene) : undefined);
    if (!this.ziel.scissor.z || !this.ziel.scissor.w) { SPIEGELBILD.an.value = 0; this.fertig = null; return; }
    if (n > 1) {
      // Bis das Bild ausgedient hat, wandert der Wasserausschnitt mit der Kamera.
      const a = this.ziel.scissor, rx = Math.ceil(b * .08), ry = Math.ceil(hh * .08), x0 = Math.max(0, a.x - rx), y0 = Math.max(0, a.y - ry);
      a.set(x0, y0, Math.min(b, a.x + a.z + rx) - x0, Math.min(hh, a.y + a.w + ry) - y0);
    }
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
    const teilViewport = !!sicht && this.teilViewport;
    if (sicht) {
      for (const teil of this.teilpruefung) {
        teil.updateWorldMatrix(true,false);
        if (!teil.intersectsFrustum(sicht)) this.verborgen.push(teil);
      }
    }
    if (n > 1 && this.fertig) {
      this.reihe = { f: beste, i: 0, teile: teileAuf(szene, n, new Set<THREE.Object3D>([...this.wasser, ...this.verborgen])), hoehe: h, sicht, teilViewport };
      this.zeichneScheibe(gl, szene);
    } else this.zeichnePass(gl, szene, sicht, teilViewport, true, true);

    // Die nächste Spiegelung nutzt die letzte vollständige Sonnenkarte.
    if (sicht) SPIEGELSICHT.copy(sicht);
    else SPIEGELSICHT.setFromProjectionMatrix(this.volleProjektion.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),
      r.coordinateSystem,r.reversedDepth);
    if (this.gemeinsam && szene.matrixWorldAutoUpdate) gespiegelt.set(szene, gl.info.render.frame);
    if (this.reihe) return;
    if (n > 1) { this.uebernimm(h); this.fertig = beste; return; }
    SPIEGELBILD.karte.value = this.ziel.texture;
    SPIEGELBILD.hoehe.value = h;
    SPIEGELBILD.an.value = 1;
  }

  private uebernimm(h: number): void {
    SPIEGELBILD.karte.value = this.ziel.texture; SPIEGELBILD.matrix.value.copy(this.werkMatrix);
    SPIEGELBILD.hoehe.value = h; SPIEGELBILD.an.value = 1;
  }

  /** Die nächste Scheibe der laufenden Reihe; mit der letzten wechselt das Wasser auf das neue Bild. */
  private zeichneScheibe(gl: THREE.WebGLRenderer, szene: THREE.Scene): void {
    const l = this.reihe!, ende = l.i === l.teile.length - 1;
    nurScheibe(gl, szene, l.teile, l.i, () => this.zeichnePass(gl, szene, l.sicht, l.teilViewport, l.i === 0, ende));
    if (this.gemeinsam && szene.matrixWorldAutoUpdate) gespiegelt.set(szene, gl.info.render.frame);
    if (ende) { this.uebernimm(l.hoehe); this.reihe = null; } else l.i++;
  }

  /** Ein Aufruf in das Ziel. `leeren` am Anfang, `ende`, wenn die Tiefe danach niemand mehr braucht. */
  private zeichnePass(gl: THREE.WebGLRenderer, szene: THREE.Scene, sicht: THREE.Frustum | undefined, teilViewport: boolean, leeren: boolean, ende: boolean): void {
    const r = this.kamera, b = this.ziel.width, hh = this.ziel.height;
    // Zwischen zwei Scheiben kann das Spiel selbst etwas ausgeblendet haben; das bleibt aus.
    const wasser = this.wasser.filter(o => o.visible), verborgen = this.verborgen.filter(o => o.visible);
    const vorher = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    const schatten = gl.shadowMap.autoUpdate;
    try {
      for (const o of wasser) o.visible = false;
      for (const o of verborgen) o.visible = false;
      gl.shadowMap.autoUpdate = false;
      if (teilViewport) {
        // Darstellungsfenster und Projektion gemeinsam beschneiden. Die Auflösung
        // und die UV-Koordinaten des Spiegelbilds bleiben dabei pixelgleich.
        this.volleProjektion.copy(r.projectionMatrix);
        r.projectionMatrix.copy(this.teilProjektion);
        r.projectionMatrixInverse.copy(r.projectionMatrix).invert();
        this.ziel.viewport.copy(this.ziel.scissor);
      }
      if (leeren && this.werk) {
        // Außerhalb des Ausschnitts bleibt das Ziel leer (Alpha 0): Dort nimmt das Wasser den Himmel statt eines alten Rests.
        const eng = this.ziel.scissorTest, alpha = gl.getClearAlpha();
        this.ziel.scissorTest = false; gl.setRenderTarget(this.ziel); gl.setClearAlpha(0); gl.clear(); gl.setClearAlpha(alpha); this.ziel.scissorTest = eng;
        gl.setRenderTarget(this.ziel);
      } else { gl.setRenderTarget(this.ziel); if (leeren) gl.clear(); }
      if (sicht) {
        r.userData.laubSpiegelsicht = sicht;
        for (const netz of this.starreFelder) netz.userData.spiegelfeldSicht = sicht;
        for (const teil of this.teilpruefung)
          if (teil.visible && teil.geometry.hasAttribute('aFenster')) teil.userData.halmfensterGesetzt = true;
      }
      if (this.gemeinsam) zeichneKronensicht(gl, szene, r);
      else gl.render(szene, r);
      // Die Wasseroberfläche liest nur die Farbe. Die nächste Aufnahme
      // löscht die Tiefe ohnehin unabhängig von der letzten Kamerapose.
      if (ende && this.wehr && gl.getRenderTarget() === this.ziel) {
        const kontext = gl.getContext() as WebGL2RenderingContext;
        kontext.invalidateFramebuffer(kontext.FRAMEBUFFER,[kontext.DEPTH_ATTACHMENT]);
      }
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
      for (const o of wasser) o.visible = true;
      for (const o of verborgen) o.visible = true;
    }
  }
}
