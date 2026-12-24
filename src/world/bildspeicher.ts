/**
 * BRACHLAND — Bilder liegen einmal und nur dort, wo sie gebraucht werden (D1109)
 *
 * Gemessen am 24.12.2026 in der Felsmulde (`tools/mess/speicher.ts`): 906 MiB entpackte Bilder aus GLB-Dateien und 97 MiB
 * selbst gerechnete Mip-Ketten blieben nach dem Hochladen im Arbeitsspeicher liegen, dieselbe Felsaufnahme lag viermal auf der Karte.
 *
 * `ladeBild` teilt ein Bild zwischen allen, die dieselbe Datei verlangen. three.js legt für gleiche Einstellungen (Kachelung,
 * Filter, Farbraum) dann nur eine Textur an und zählt die Nutzer selbst; für andere Einstellungen bleibt es bei einer eigenen.
 * Freigeben lohnt hier nicht: Chrome gibt die Bildpunkte eines `<img>` im laufenden Spiel selbst her. Der Umbau auf schließbare
 * Bitmaps war gebaut und gemessen, er sparte weder im Dauerwert noch in der Spitze ([Messung](../../docs/SPEICHERBEDARF.md)).
 *
 * `mitFreigabe` (GLB) und `nurAufDerKarte` (Mip-Ketten) geben die Bildpunkte frei, sobald sie auf der Karte
 * liegen. Rückweg: Verlangt three.js die Bildpunkte noch einmal (Grafikkontext verloren, Textur weggeräumt und wieder gezeigt),
 * entpackt der Zugriff sie aus der gepackten Fassung neu. Bis dahin fehlt das Bild einige Bilder lang, danach steht es wieder da.
 *
 * `?bildspeicher=0` lässt alles wie vorher: nur zum Nachmessen.
 */
import * as THREE from 'three';

export const BILDSPEICHER_AN = typeof location === 'undefined' || new URLSearchParams(location.search).get('bildspeicher') !== '0';
/** Neu entpackte Bilder, die niemand hochlädt, liegen höchstens so lange. */
const UNGENUTZT_MS = 10_000;
/** Kleinere Daten (Platzhalter) lohnen das Freigeben nicht. */
const MINDESTENS = 4096;

type Quelle = THREE.Texture['source'];
type Fertig = (t: THREE.Texture) => void;
interface Geteilt { quelle: Quelle; bereit: boolean; wartend: { t: THREE.Texture; dann?: Fertig; fehlt?: (f: unknown) => void }[] }
const geteilt = new Map<string, Geteilt>();

/** Wie `TextureLoader.load`, nur teilen sich alle Aufrufe mit demselben Pfad ein Bild. Einstellungen gehören jedem Aufruf allein. */
export function ladeBild(pfad: string, dann?: Fertig, fehlt?: (f: unknown) => void): THREE.Texture {
  if (!BILDSPEICHER_AN) return new THREE.TextureLoader().load(pfad, dann, undefined, fehlt);
  const t = new THREE.Texture();
  const da = geteilt.get(pfad);
  if (da) {
    t.source = da.quelle;
    // `needsUpdate` erhöhte auch den Stand der gemeinsamen Quelle, dann lüde three.js das Bild ein zweites Mal hoch.
    if (da.bereit) { t.version = 1; if (dann) queueMicrotask(() => dann(t)); } else da.wartend.push({ t, dann, fehlt });
    return t;
  }
  const neu: Geteilt = { quelle: t.source, bereit: false, wartend: [{ t, dann, fehlt }] };
  geteilt.set(pfad, neu);
  new THREE.ImageLoader().load(pfad, bild => {
    neu.quelle.data = bild; neu.quelle.needsUpdate = true; neu.bereit = true;
    for (const w of neu.wartend.splice(0)) { w.t.version++; w.dann?.(w.t); }
  }, undefined, f => {
    geteilt.delete(pfad); // Der nächste Aufruf versucht es neu.
    for (const w of neu.wartend.splice(0)) w.fehlt?.(f);
  });
  return t;
}

const wachen = new WeakMap<Quelle, { hole(): Promise<unknown> | null }>();
/**
 * Legt einen Wächter vor `quelle.data`. `frei()` lässt die Bildpunkte los; der nächste Zugriff liefert `null` (three.js zeichnet
 * dann ohne dieses Bild) und stößt `neu` an. three.js fragt danach, solange die Textur auf der Karte fehlt, in jedem Bild wieder.
 * `darf`: Wartet noch eine nie gezeigte Textur auf das Bild, bleibt es liegen, sonst erschiene sie beim ersten Zeigen schwarz.
 */
function bewache(quelle: Quelle, neu: () => Promise<unknown>, vergiss: (bild: unknown) => void, darf: () => boolean = () => true) {
  let bild: unknown = quelle.data, frei = false, holt: Promise<unknown> | null = null, frist: ReturnType<typeof setTimeout> | undefined;
  const hole = () => holt ??= neu().catch(f => console.warn('Bild ließ sich nicht neu entpacken.', f)).finally(() => { holt = null; });
  const lassLos = () => { clearTimeout(frist); const weg = bild; bild = null; frei = true; vergiss(weg); };
  Object.defineProperty(quelle, 'data', {
    configurable: true, enumerable: true,
    get() {
      if (frei) void hole();
      return bild;
    },
    set(b: unknown) {
      bild = b;
      clearTimeout(frist);
      if (frei && b) frist = setTimeout(() => { if (bild === b && darf()) lassLos(); }, UNGENUTZT_MS);
      frei = false;
    },
  });
  const wache = { frei: lassLos, bild: () => bild, hole: () => frei ? hole() : null };
  wachen.set(quelle, wache);
  return wache;
}

const istBitmap = (b: unknown): b is ImageBitmap => typeof ImageBitmap !== 'undefined' && b instanceof ImageBitmap;

interface Zerleger {
  json: { textures?: { source?: number; extensions?: Record<string, { source?: number } | undefined> }[]; images?: { bufferView?: number; mimeType?: string }[] };
  associations: Map<unknown, { textures?: number } | undefined>;
  getDependency(art: string, nr: number): Promise<unknown>;
  options?: { path?: string };
  cache?: { removeAll(): void };
  extensions?: Record<string, { body?: ArrayBuffer | null } | undefined>;
}

/**
 * `useGLTF` merkt sich mit dem Modell auch den Zerleger, und der hält die ganze Datei und jeden Zwischenstand. Nach `afterRoot`
 * liest three.js nichts mehr daraus. `/bauten/` behält die Datei: `stauwehrfelder.ts` prüft später ihre Summe.
 */
function raeumeZerleger(p: Zerleger): void {
  p.cache?.removeAll();
  const datei = p.extensions?.KHR_binary_glTF;
  if (datei && !p.options?.path?.endsWith('/bauten/')) datei.body = null;
}

type Platz = { material: Record<string, unknown>; feld: string; t: THREE.Texture };
/** Ein Bild und alle Texturen, die es benutzen. */
interface Bestand { texturen: THREE.Texture[]; nimm(eigen: ImageBitmap, plaetze: readonly Platz[], ordner: string): void }
/** Texturen, die von der Karte dürfen und wiederkommen: aus welchen Ordnern sie stammen, und wie sie sich zum neuen Hochladen anmelden. */
const parkbar = new WeakMap<THREE.Texture, { ordner: Set<string>; erwarte(): void }>();
/** Nach Prüfsumme der gepackten Datei: Die Figuren tragen dieselben Haare, Augen und Hosen in jeder GLB-Datei noch einmal. */
const bestand = new Map<string, Bestand>();
async function pruefsumme(b: ArrayBuffer): Promise<string | null> {
  const s = globalThis.crypto?.subtle; // Fehlt ohne https, dann bleibt es beim eigenen Bild.
  return s ? b.byteLength + ':' + [...new Uint8Array(await s.digest('SHA-256', b))].join() : null;
}
/** Alles, worin sich zwei Texturen mit demselben Bild unterscheiden können. */
const einstellung = (t: THREE.Texture) => [t.name, t.channel, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.format, t.type, t.generateMipmaps, t.flipY,
  t.premultiplyAlpha, t.colorSpace, t.rotation, ...t.offset, ...t.repeat, ...t.center].join();

/**
 * Gibt die Bilder eines geladenen GLB frei, sobald alle Texturen, die sich ein Bild teilen, auf der Karte liegen. Kam dasselbe
 * Bild schon mit einer anderen Datei, bekommt das Material die vorhandene Textur. Rückgabe: Zahl neuer und schon vorhandener Bilder.
 */
export async function gibGlbBilderFrei(szenen: readonly THREE.Object3D[], zerleger: Zerleger): Promise<{ neu: number; vorhanden: number }> {
  const ordner = zerleger.options?.path ?? '';
  const nachQuelle = new Map<Quelle, Platz[]>(), materialien = new Set<THREE.Material>(), zahl = { neu: 0, vorhanden: 0 };
  for (const s of szenen) s.traverse(o => { if ((o as THREE.Mesh).isMesh) for (const m of [(o as THREE.Mesh).material].flat()) materialien.add(m); });
  for (const m of materialien) for (const [feld, t] of Object.entries(m)) {
    if (!(t instanceof THREE.Texture) || t.onUpdate) continue;
    const b = t.source.data as unknown;
    // Bildstapel (`src/spieler/lagenstoff.ts`) werden auf der CPU gelesen, für jede Figur wieder.
    if (!istBitmap(b) || (b.height > b.width && b.height % b.width === 0)) continue;
    const liste = nachQuelle.get(t.source);
    const platz = { material: m as unknown as Record<string, unknown>, feld, t };
    if (liste) liste.push(platz); else nachQuelle.set(t.source, [platz]);
  }
  await Promise.all([...nachQuelle].map(async ([quelle, plaetze]) => {
    const nr = plaetze.map(p => zerleger.associations.get(p.t)?.textures).find(n => n !== undefined);
    const def = nr === undefined ? undefined : zerleger.json.textures?.[nr];
    const bildNr = Object.values(def?.extensions ?? {}).find(e => e?.source !== undefined)?.source ?? def?.source;
    const eintrag = bildNr === undefined ? undefined : zerleger.json.images?.[bildNr];
    if (eintrag?.bufferView === undefined) return; // Ohne gepackte Fassung kein Rückweg, also behalten.
    const gepackt = await zerleger.getDependency('bufferView', eintrag.bufferView) as ArrayBuffer;
    const summe = await pruefsumme(gepackt), da = summe === null ? undefined : bestand.get(summe);
    if (da) { da.nimm(quelle.data as ImageBitmap, plaetze, ordner); zahl.vorhanden++; return; }
    const neu = neuerBestand(quelle, new Blob([gepackt], { type: eintrag.mimeType }));
    neu.nimm(quelle.data as ImageBitmap, plaetze, ordner);
    if (summe !== null) bestand.set(summe, neu);
    zahl.neu++;
  }));
  return zahl;
}

function neuerBestand(quelle: Quelle, gepackt: Blob): Bestand {
  const offen = new Set<THREE.Texture>(), texturen: THREE.Texture[] = [], ordnerliste = new Set<string>();
  const wache = bewache(quelle, async () => {
    // Dieselben Angaben wie `ImageBitmapLoader`, sonst kämen andere Farben zurück.
    quelle.data = await createImageBitmap(gepackt, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }, b => { if (istBitmap(b)) b.close(); }, () => !offen.size);
  return {
    texturen,
    nimm(eigen, plaetze, ordner) {
      ordnerliste.add(ordner);
      const vorher = texturen.length;
      for (const { material, feld, t } of plaetze) {
        const gleich = texturen.find(x => x === t || einstellung(x) === einstellung(t));
        if (gleich) { material[feld] = gleich; continue; }
        t.source = quelle; texturen.push(t); offen.add(t);
        parkbar.set(t, { ordner: ordnerliste, erwarte: () => { offen.add(t); } });
        t.onUpdate = () => { offen.delete(t); if (!offen.size && istBitmap(wache.bild())) wache.frei(); };
      }
      if (wache.bild() === eigen) return;
      // Eine neue Einstellung muss einmal hochladen und braucht dafür das Bild.
      if (texturen.length > vorher && !istBitmap(wache.bild())) quelle.data = eigen; else eigen.close();
    },
  };
}

/** three.js und three-stdlib (`useGLTF`) haben je einen eigenen GLTFLoader, ihre Typen passen nicht zueinander. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface Lader { register(f: (p: any) => any): unknown }
const eingerichtet = new WeakSet<Lader>();
/** Hängt die Freigabe an einen GLTFLoader. `useGLTF` benutzt für alle Dateien denselben Lader, einmal genügt. */
export function mitFreigabe<T extends Lader>(lader: T): T {
  if (!BILDSPEICHER_AN || eingerichtet.has(lader)) return lader;
  eingerichtet.add(lader);
  lader.register((p: Zerleger) => ({
    name: 'BRACHLAND_bildfreigabe',
    afterRoot: async (g: { scenes: THREE.Object3D[] }) => { await gibGlbBilderFrei(g.scenes, p); raeumeZerleger(p); },
  }));
  return lader;
}

/**
 * Holt freigegebene Bilder von `o` zurück, `null` wenn alle da sind. Für eine zweite Leinwand (Figureneditor, Stube): Sie hat eine
 * eigene Karte und zeigte die Figur sonst einige Bilder lang schwarz.
 */
export function holeBilder(o: THREE.Object3D): Promise<unknown> | null {
  const texturen = new Set<THREE.Texture>();
  o.traverse(n => {
    if ((n as THREE.Mesh).isMesh) for (const m of [(n as THREE.Mesh).material].flat()) for (const t of Object.values(m)) if (t instanceof THREE.Texture) texturen.add(t);
  });
  return holeTexturen(texturen);
}
export function holeTexturen(texturen: Iterable<THREE.Texture>): Promise<unknown> | null {
  const offen = new Set<Promise<unknown>>();
  for (const t of texturen) { const p = wachen.get(t.source)?.hole(); if (p) offen.add(p); }
  return offen.size ? Promise.all(offen) : null;
}

/**
 * Nimmt eine Textur von der Karte. Nur, wenn ihr Bild ausschließlich aus Dateien unter `anfang` kommt; sonst braucht es womöglich
 * jemand, der gerade nicht in der Szene steht. Vor dem nächsten Zeigen `holeTexturen`, das Bild bleibt dann bis zum Hochladen liegen.
 */
export function parke(t: THREE.Texture, anfang: string): boolean {
  const p = parkbar.get(t);
  if (!p || ![...p.ordner].every(o => o.startsWith(anfang))) return false;
  p.erwarte(); t.dispose();
  return true;
}

/**
 * Für Texturen, deren Bildpunkte das Spiel selbst rechnet und danach nie wieder liest. `neu` rechnet sie noch einmal und legt sie
 * wieder in `t` ab (samt `needsUpdate`).
 */
export function nurAufDerKarte(t: THREE.DataTexture, neu: () => Promise<unknown>): void {
  if (!BILDSPEICHER_AN) return;
  const wache = bewache(t.source, neu, () => { t.mipmaps = []; });
  t.onUpdate = () => {
    const daten = (wache.bild() as { data?: ArrayBufferView } | null)?.data;
    if (daten && daten.byteLength >= MINDESTENS) wache.frei();
  };
}
