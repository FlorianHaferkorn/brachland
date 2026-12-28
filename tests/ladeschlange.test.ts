/** D929: Feine Figuren laden nacheinander, die nächste zuerst, und gemeinsame Bilder liegen einmal auf der Karte (`src/scenes/nahfigur.ts`). */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { uebersetze, zeichenziel } from '../src/scenes/vorladen.js';
import { gibBilderFrei, neueLadeschlange, teileBilder } from '../src/scenes/nahfigur.js';

const s = neueLadeschlange(), folge: string[] = [], orte: Record<string, number> = { magd: 50, alte: 40, bursche: 30, wirt: 58 }; let gleichzeitig = 0, hoechstens = 0, fertig!: () => void; const ende = new Promise<void>(r => { fertig = r; });
const lade = (n: string, scheitert = false) => s.stell(() => orte[n]!, async () => { hoechstens = Math.max(hoechstens, ++gleichzeitig); await new Promise(r => setTimeout(r, 5)); folge.push(n); gleichzeitig--; if (n === 'bursche') orte.wirt = 10; if (folge.length === 4) fertig(); if (scheitert) throw new Error('Datei fehlt'); });
lade('magd'); lade('alte'); lade('bursche', true); lade('wirt'); await ende;
assert.equal(hoechstens, 1, 'nie zwei zugleich');
assert.deepEqual(folge, ['bursche', 'wirt', 'alte', 'magd'], 'die nächste zuerst, auch wenn sich die Abstände ändern; ein Fehler hält die übrigen nicht auf');
{ let lief = false; await new Promise<void>(r => s.stell(() => 1, async () => { lief = true; r(); })); assert(lief, 'Schlange läuft nach einer Pause wieder an'); }

const bild = (name: string) => { const t = new THREE.Texture(); t.name = name; let weg = 0; t.addEventListener('dispose', () => { weg++; }); return { t, weg: () => weg }; };
const [ha, hb, ka, kb] = [bild('Haarfoto'), bild('Haarfoto'), bild('Kopf Farbe'), bild('Kopf Farbe')], m = (h: THREE.Texture) => new THREE.MeshStandardMaterial({ map: h }), [a, b, c, d] = [m(ha.t), m(hb.t), m(ka.t), m(kb.t)];
for (const x of [a, b, c, d]) teileBilder(x);
assert.equal(b.map, a.map, 'Haarfoto geteilt'); assert.equal(hb.weg(), 1); assert.notEqual(c.map, d.map, 'jedes Gesicht behält sein Bild');
gibBilderFrei(a); assert.equal(ha.weg(), 0, 'die zweite Figur braucht sie noch'); gibBilderFrei(b); assert.equal(ha.weg(), 1, 'mit der letzten Figur frei'); gibBilderFrei(c); assert.equal(ka.weg(), 1); assert.equal(kb.weg(), 0);
const neu = bild('Haarfoto'), e = m(neu.t); teileBilder(e); assert.equal(e.map, neu.t, 'nach dem Freigeben beginnt es von vorn');

// D1575: Nur die Försterprobe besitzt die ungeteilte Faltenkarte.
const falten = bild('Förster Falten');
const filz = new THREE.MeshStandardMaterial({ aoMap: falten.t });
filz.userData.stofffall = true;
gibBilderFrei(filz);
assert.equal(falten.weg(), 1);

// D930
{ // Übersetzt wird für das Ziel der Hauptkamera, nicht für das des Spiegelbilds; danach steht alles wieder wie vorher.
  const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(), spiegel = new THREE.PerspectiveCamera(), haupt = new THREE.WebGLRenderTarget(4, 4), nebenan = new THREE.WebGLRenderTarget(2, 2), vorher = szene.onBeforeRender; let ziel: THREE.WebGLRenderTarget | null = null, uebersetztFuer: unknown;
  const gl = { getRenderTarget: () => ziel, setRenderTarget: (z: THREE.WebGLRenderTarget | null) => { ziel = z; }, compileAsync: async () => { uebersetztFuer = ziel; } } as unknown as THREE.WebGLRenderer, zeichne = (k: THREE.Camera, z: THREE.WebGLRenderTarget | null) => { ziel = z; (szene.onBeforeRender as (...a: unknown[]) => void)(gl, szene, k, z); ziel = null; };
  let bild = 0; const da = await zeichenziel(szene, kamera, async () => { zeichne(spiegel, nebenan); if (++bild === 3) zeichne(kamera, haupt); return true; });
  assert.equal(da, haupt); assert.equal(bild, 3); assert.equal(szene.onBeforeRender, vorher);
  await uebersetze(gl, new THREE.Object3D(), kamera, szene, haupt); assert.equal(uebersetztFuer, haupt); assert.equal(ziel, null);
  assert.equal(await zeichenziel(szene, kamera, async () => true), null, 'zeichnet nichts, wartet es nicht ewig'); assert.equal(await zeichenziel(szene, kamera, async () => false), undefined, 'Abbau'); assert.equal(szene.onBeforeRender, vorher);
}
console.log('✓ Ladeschlange: nacheinander, die nächste zuerst; Haarfoto einmal auf der Karte; Programme für das richtige Ziel');
