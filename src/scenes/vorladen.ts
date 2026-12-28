/**
 * BRACHLAND — Bilder und Programme vorab auf die Karte, ohne das Spiel anzuhalten (D930)
 *
 * Gemessen am 23.12.2026 am Bildschirmtakt: Ein Gesichtsbild (2048 × 2048, sRGB) direkt hochzuladen hielt das Spiel 53 bis 65 ms
 * an, vom Nebenprozess vorbereitet 0,1 ms (`tools/mess/magdprobe.ts`, Fall `wege`).
 * three.js baut für die Leinwand und für ein Zwischenbild verschiedene Programme (Farbraum, Tonkurve). Das Spiel zeichnet in
 * ein Zwischenbild, `compileAsync` übersetzte bisher für die Leinwand: Beim ersten Zeigen einer feinen Figur entstand alles neu.
 */
import * as THREE from 'three';

type Antwort = { nr: number; bild: ImageBitmap | null };
let arbeiter: Worker | null | undefined, nummer = 0;
const offen = new Map<number, (b: ImageBitmap | null) => void>();
function holeArbeiter(): Worker | null {
  if (arbeiter !== undefined) return arbeiter;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof ImageBitmap === 'undefined') return arbeiter = null;
  arbeiter = new Worker(new URL('./bildarbeiter.ts', import.meta.url), { type: 'module' });
  arbeiter.onmessage = (e: MessageEvent<Antwort>) => { const f = offen.get(e.data.nr); offen.delete(e.data.nr); if (f) f(e.data.bild); else e.data.bild?.close(); };
  arbeiter.onerror = () => { arbeiter = null; for (const f of offen.values()) f(null); offen.clear(); };
  return arbeiter;
}
/**
 * Tauscht das Bild von `t` gegen eines, das schon auf der Karte liegt. Nur für Bilder ohne Deckung. Ohne Nebenprozess, bei
 * einem Fehler oder nach zwei Sekunden bleibt das alte Bild stehen und geht den langsamen Weg (`false`).
 */
export async function bereiteBild(t: THREE.Texture): Promise<boolean> {
  const alt = t.source.data as unknown, a = holeArbeiter();
  if (!a || !(alt instanceof ImageBitmap)) return false;
  const nr = ++nummer, neu = await new Promise<ImageBitmap | null>(ok => {
    const frist = setTimeout(() => { offen.delete(nr); ok(null); }, 2000);
    offen.set(nr, b => { clearTimeout(frist); ok(b); });
    a.postMessage({ nr, bild: alt }); // Eine Abschrift der Beschreibung, die Bildpunkte bleiben gemeinsam.
  });
  if (!neu) return false;
  t.source.data = neu; alt.close();
  return true;
}

/**
 * Das Ziel, in das die Szene mit dieser Kamera gerade zeichnet (`null` = Leinwand, `undefined` = `warte` hat abgebrochen).
 * Zeichnet die Szene zwei Sekunden lang nicht, gilt die Leinwand: Ein offenes Warten hielte die Ladeschlange für alle an.
 */
export async function zeichenziel(szene: THREE.Scene, kamera: THREE.Camera, warte: () => Promise<boolean>): Promise<THREE.WebGLRenderTarget | null | undefined> {
  const vorher = szene.onBeforeRender;
  let ziel: THREE.WebGLRenderTarget | null | undefined;
  const lausche: typeof vorher = function (this: THREE.Scene, ...a) {
    vorher.apply(this, a);
    if (a[2] === kamera) ziel = a[0].getRenderTarget() as THREE.WebGLRenderTarget | null;
  };
  szene.onBeforeRender = lausche;
  try {
    for (let i = 0; i < 120 && ziel === undefined; i++) if (!await warte()) return undefined;
    return ziel ?? null;
  } finally { if (szene.onBeforeRender === lausche) szene.onBeforeRender = vorher; }
}
/** Auch bei asynchroner Übersetzung das Ziel noch im selben Aufruf zurückstellen. */
function imZiel<T>(gl: THREE.WebGLRenderer, ziel: THREE.WebGLRenderTarget | null, arbeit: () => T): T {
  const vorher = gl.getRenderTarget(), seite = gl.getActiveCubeFace(), stufe = gl.getActiveMipmapLevel();
  try {
    gl.setRenderTarget(ziel);
    return arbeit();
  } finally { gl.setRenderTarget(vorher, seite, stufe); }
}

/** Ein Bild Abstand auch bei einem schon fertigen Programm. Beim Abbau
 * nicht auf den Treiber warten. Die Obergrenze entspricht zeichenziel. */
async function programmBereit(auftrag: Promise<unknown>, warte: () => Promise<boolean>): Promise<boolean> {
  let bereit: boolean | undefined;
  auftrag.then(() => { bereit = true; }, () => { bereit = false; });
  for (let i = 0; i < 120; i++) {
    if (!await warte()) return false;
    if (bereit !== undefined) return bereit;
  }
  return false;
}

/** Übersetzt die Programme von `o` für `ziel`: three.js baut für Leinwand und Zwischenbild verschiedene (Farbraum, Tonkurve). */
export async function uebersetze(gl: THREE.WebGLRenderer, o: THREE.Object3D, kamera: THREE.Camera, szene: THREE.Scene,
  ziel: THREE.WebGLRenderTarget | null, warte?: () => Promise<boolean>): Promise<void> {
  if (warte) {
    // D1724. Vor dem Einhängen in der seriellen Schlange, nie beim Abstandstest.
    const kontext = gl.properties;
    try {
      if (!await programmBereit(imZiel(gl, ziel, () => gl.compileAsync(o, kamera, szene)), warte) || gl.properties !== kontext) return;
      await bereiteWimpern(gl, o, kamera, szene, ziel, warte);
    }
    catch { /* Optionaler Vorlauf gescheitert. Regulär beim ersten Zeigen zeichnen. */ }
    return;
  }
  const vorher = gl.getRenderTarget();
  gl.setRenderTarget(ziel);
  const fertig = gl.compileAsync(o, kamera, szene);
  gl.setRenderTarget(vorher);
  await fertig.catch(() => undefined);
}

// D1724. Bei Kontextwiederkehr ersetzt three die WebGLProperties. Eine neue
// Geometrie braucht auch bei identischem Programm ihre eigene Morphtextur.
const vorbereitet = new WeakMap<THREE.WebGLRenderer['properties'], WeakMap<THREE.BufferGeometry, THREE.Material>>();

/** Nur die Lichtarten des Hauptpasses, ohne Welt, Hintergrund, Schattenbau oder Szenen-Haken. */
function lichtprobe(szene: THREE.Scene, kamera: THREE.Camera): THREE.Scene {
  const probe = new THREE.Scene();
  probe.fog = szene.fog;
  probe.environment = szene.environment;
  probe.environmentIntensity = szene.environmentIntensity;
  probe.environmentRotation.copy(szene.environmentRotation);
  szene.traverseVisible(o => {
    if (o instanceof THREE.Light && o.layers.test(kamera.layers)) probe.add(o.clone(false).clear());
  });
  return probe;
}

/** D1724. WebGLMorphtargets legt die DataArrayTexture erst beim Zeichnen an.
 * Die Ladeschlange ruft dies vor dem Einhängen auf, auch bei einem Start direkt
 * neben der Figur. Kein Eingriff in die LOD oder den abstandsabhängigen Lidstrich. */
export async function bereiteWimpern(gl: THREE.WebGLRenderer, fein: THREE.Object3D, kamera: THREE.Camera,
  szene: THREE.Scene, ziel: THREE.WebGLRenderTarget | null, warte: () => Promise<boolean>): Promise<void> {
  const kontext = gl.properties;
  const fertig = vorbereitet.get(kontext) ?? new WeakMap<THREE.BufferGeometry, THREE.Material>();
  vorbereitet.set(kontext, fertig);
  const netze: THREE.SkinnedMesh[] = [];
  fein.traverse(o => {
    if (o instanceof THREE.SkinnedMesh && o.name === 'Wimpern' && o.parent instanceof THREE.LOD &&
        o.geometry.morphAttributes.position?.length && o.layers.test(kamera.layers)) netze.push(o);
  });
  for (const netz of netze) {
    const { geometry, material } = netz;
    if (Array.isArray(material) || !material.visible || fertig.get(geometry) === material) continue;
    const probe = lichtprobe(szene, kamera), blick = kamera.clone().clear();
    blick.matrixWorldAutoUpdate = false;
    // SkinnedMesh.clone teilt Geometrie, Material und Palette, aber keine
    // Zeichen-Haken. Nur die Kopie wird unabhängig von der Blickrichtung erfasst.
    const teil = netz.clone(false);
    teil.visible = true;
    teil.frustumCulled = false;
    teil.boundingSphere ??= new THREE.Sphere();
    probe.add(teil);
    const pixel = new THREE.WebGLRenderTarget(1, 1, ziel ? {
      type: ziel.texture.type, samples: ziel.samples, depthBuffer: ziel.depthBuffer, stencilBuffer: ziel.stencilBuffer,
    } : {});
    try {
      // Auch bei Leinwand oder inzwischen anderem Licht keine neue Variante
      // synchron beim ersten Zeichnen abwarten. Der Hauptpass ist bereits übersetzt.
      if (!await programmBereit(imZiel(gl, pixel, () => gl.compileAsync(probe, blick)), warte) || gl.properties !== kontext) return;
      if (netz.geometry !== geometry || netz.material !== material) continue;
      const { autoUpdate, needsUpdate } = gl.shadowMap, { autoReset } = gl.info;
      try {
        gl.info.autoReset = false; // Aufwand mitzählen, Hauptpass nicht aus der Anzeige löschen.
        gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
        imZiel(gl, pixel, () => gl.render(probe, blick));
        fertig.set(geometry, material);
        const loese = () => {
          geometry.removeEventListener('dispose', loese);
          material.removeEventListener('dispose', loese);
          if (fertig.get(geometry) === material) fertig.delete(geometry);
        };
        geometry.addEventListener('dispose', loese);
        material.addEventListener('dispose', loese);
      } finally {
        gl.info.autoReset = autoReset;
        gl.shadowMap.autoUpdate = autoUpdate;
        gl.shadowMap.needsUpdate = needsUpdate;
      }
    } finally { pixel.dispose(); }
    if (netz !== netze.at(-1) && (!await warte() || gl.properties !== kontext)) return;
  }
}
