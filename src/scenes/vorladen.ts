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
/** Übersetzt die Programme von `o` für `ziel`: three.js baut für Leinwand und Zwischenbild verschiedene (Farbraum, Tonkurve). */
export async function uebersetze(gl: THREE.WebGLRenderer, o: THREE.Object3D, kamera: THREE.Camera, szene: THREE.Scene, ziel: THREE.WebGLRenderTarget | null): Promise<void> {
  const vorher = gl.getRenderTarget();
  gl.setRenderTarget(ziel);
  const fertig = gl.compileAsync(o, kamera, szene);
  gl.setRenderTarget(vorher);
  await fertig.catch(() => undefined);
}
