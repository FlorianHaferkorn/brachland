/** D1067: Neue Netze warten auf ihr Programm und ihre Texturen, Gezeichnetes verschwindet nie wieder. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ANMELDUNGEN_JE_BILD, FREIGABEN_JE_BILD, Programmwache, WACHE_FRIST_MS, WIEDERHOLT_HOECHSTENS } from '../src/world/programmwache.js';

const eigen = new Map<object, any>(); let uebersetzt = 0, hochgeladen = 0, ziel: unknown = 'bild';
const gl = {
  properties: { get: (o: object) => { if (!eigen.has(o)) eigen.set(o, {}); return eigen.get(o); } },
  initTexture: (t: THREE.Texture) => { hochgeladen++; gl.properties.get(t).__version = t.version; },
  getRenderTarget: () => ziel, setRenderTarget: (z: unknown) => { ziel = z; },
  compile: (g: THREE.Object3D) => { assert.notEqual(ziel, 'bild', 'übersetzt für ein Zeichenziel, nicht für den Bildschirm');
    g.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material, e = gl.properties.get(m);
      if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) { m.needsUpdate = true; m.needsUpdate = true; } // wie three, `prepareMaterial`
      if (!e.programs) { uebersetzt++; e.programs = new Map([['a', { bereit: false, isReady() { return this.bereit; } }]]); } }); },
} as any;
const textur = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(), wache = new Programmwache();
const netz = (m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(), m); szene.add(o); return o; };
/** Ein Bild: Welche Netze wären zu sehen? */
const bild = (t: number, ladend = false) => { wache.schritt(gl, t, ladend); wache.blendeAus(gl, szene, kamera, t); wache.blendeAus(gl, szene, kamera, t);
  const da = szene.children.filter(o => o.visible && o.layers.test(kamera.layers)); wache.blendeEin(); return da; };

const m = new THREE.MeshStandardMaterial({ map: textur(), normalMap: textur() }), a = netz(m), kind = new THREE.Mesh(a.geometry, m); a.add(kind);
assert.deepEqual(bild(0), [], 'neu: noch nicht gezeichnet');
assert.equal(a.layers.mask, 1, 'Maske steht nach dem Bild wieder'); assert.equal(uebersetzt, 1); assert.equal(ziel, 'bild', 'Zeichenziel zurückgesetzt');
bild(16); assert.equal(hochgeladen, 0, 'erst übersetzen, dann hochladen');
gl.properties.get(m).programs.get('a').bereit = true;
assert.deepEqual(bild(32), []); assert.equal(hochgeladen, 1, 'eine Textur je Bild');
assert.deepEqual(bild(48), [a], 'fertig: sichtbar'); assert.equal(hochgeladen, 2); assert.equal(wache.offen, 0);
// Dasselbe Material an einem weiteren Netz kommt sofort.
const b = netz(m); assert.deepEqual(bild(64), [a, b]);
// Ein Netz, das schon zu sehen war, bleibt auch mit neuem Material im Bild.
a.material = new THREE.MeshStandardMaterial(); assert.ok(bild(80).includes(a), 'Gezeichnetes blinkt nicht');
// Mehrere fertige Programme verteilen sich auf mehrere Bilder.
const neue = [1, 2, 3].map(() => netz(new THREE.MeshStandardMaterial())); bild(96);
for (const o of neue) gl.properties.get(o.material).programs.get('a').bereit = true;
assert.equal(bild(112).length, 2 + FREIGABEN_JE_BILD); assert.equal(bild(128).length, 2 + 2 * FREIGABEN_JE_BILD); bild(144);
// Hinter dem Ladebild ohne Obergrenze.
const viele = [1, 2, 3, 4].map(() => netz(new THREE.MeshStandardMaterial())); bild(160, true);
for (const o of viele) gl.properties.get(o.material).programs.get('a').bereit = true;
assert.equal(bild(176, true).length, 9);
// Wird ein Programm nie fertig, erscheint das Netz trotzdem.
const stur = netz(new THREE.MeshStandardMaterial()); bild(200); assert.ok(!bild(200 + WACHE_FRIST_MS - 1).includes(stur)); assert.ok(bild(200 + WACHE_FRIST_MS).includes(stur));
// Beim Laden zählt die Frist nicht, danach schon. Der Zähler für die Anzeige stimmt.
const spaet = netz(new THREE.MeshStandardMaterial()); bild(20000, true); assert.ok(!bild(20000 + 3 * WACHE_FRIST_MS, true).includes(spaet));
assert.equal(wache.angemeldet - wache.erledigt, 1); assert.ok(bild(20000 + 4 * WACHE_FRIST_MS).includes(spaet)); assert.equal(wache.angemeldet, wache.erledigt);
// Unsichtbare Zweige bleiben unberührt.
const zu = netz(new THREE.MeshStandardMaterial()); zu.visible = false; const vorher = uebersetzt; bild(60000); assert.equal(uebersetzt, vorher);
// Hinter einem offenen Fenster: kleine Schritte beim Anmelden und Freigeben, aber ohne Frist.
{ const w = new Programmwache(), sz = new THREE.Scene(); w.bedienbar = true;
  const n = [1, 2, 3, 4, 5].map(() => { const o = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); sz.add(o); return o; });
  const eins = (t: number) => { w.schritt(gl, t, true); w.blendeAus(gl, sz, kamera, t); const da = n.filter(o => o.layers.mask !== 0).length; w.blendeEin(); return da; };
  const davor = uebersetzt; eins(0); assert.equal(uebersetzt - davor, ANMELDUNGEN_JE_BILD); assert.ok(w.offen > 0);
  eins(16); eins(32); assert.equal(uebersetzt - davor, 5); assert.equal(eins(10 * WACHE_FRIST_MS), 0, 'keine Frist');
  for (const o of n) gl.properties.get(o.material).programs.get('a').bereit = true;
  assert.equal(eins(70000), FREIGABEN_JE_BILD); assert.equal(eins(70016), 2 * FREIGABEN_JE_BILD);
  w.bedienbar = false; assert.equal(eins(70032), 5, 'Fenster zu, Ladebild noch da: alles auf einmal'); assert.equal(w.offen, 0); }
// D1806: Kommt der Nebel erst nach dem Anmelden, ist das Programm ein anderes und wird eigens vorbereitet.
{ const w = new Programmwache(), sz = new THREE.Scene(), o = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); sz.add(o);
  w.blendeAus(gl, sz, kamera, 0); w.blendeEin(); w.blendeAus(gl, sz, kamera, 1); w.blendeEin(); assert.equal(w.angemeldet, 1);
  sz.fog = new THREE.Fog('#888888', 1, 9); w.blendeAus(gl, sz, kamera, 2); w.blendeEin(); assert.equal(w.angemeldet, 2);
  w.blendeAus(gl, sz, kamera, 3); w.blendeEin(); assert.equal(w.angemeldet, 2); }
// D1806: Der Nebel steht vor dem ersten Bild. In `useEffect` käme er danach, und die Wache übersetzte alles doppelt.
{ const quelle = readFileSync(new URL('../src/scenes/RegionsSzene.tsx', import.meta.url), 'utf8'), stellen = [...quelle.matchAll(/use(Layout)?Effect\(\(\) => \{\s*scene\.fog = new THREE\.Fog\(/g)];
  assert.equal(stellen.length, 1, 'eine Stelle setzt den Nebel der Welt'); assert.equal(stellen[0]![1], 'Layout', 'Nebel erst nach dem ersten Bild'); }
// D1109: Liegt die Textur auf der Karte, fragt die Wache nicht nach dem Bild. Ein freigegebenes würde sich dabei neu entpacken.
{ const t = textur(); let gefragt = 0; const daten = t.source.data; gl.initTexture(t);
  Object.defineProperty(t.source, 'data', { configurable: true, get: () => { gefragt++; return daten; } });
  const o = netz(new THREE.MeshStandardMaterial({ map: t })), hoch = hochgeladen; bild(80000); gl.properties.get(o.material).programs.get('a').bereit = true;
  assert.ok(bild(80016).includes(o)); assert.equal(gefragt, 0, 'Bild auf der Karte bleibt unangetastet'); assert.equal(hochgeladen, hoch); }
// D1096: Schaltet sich die Wache mitten im Spiel ein, bleibt alles sichtbar, was ohne sie schon gezeichnet war. Neues danach wartet.
{ const w = new Programmwache(), sz = new THREE.Scene(), neu = () => { const o = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); sz.add(o); return o; };
  const alt = neu(), innen = new THREE.Mesh(alt.geometry, new THREE.MeshStandardMaterial()), versteckt = neu(); alt.add(innen); versteckt.visible = false;
  w.schritt(gl, 0); const davor = uebersetzt;   // ohne Wache gezeichnet: `blendeAus` lief nicht
  w.uebernimm(sz, kamera); w.bedienbar = true;
  const jung = neu(); versteckt.visible = true; w.schritt(gl, 16); w.blendeAus(gl, sz, kamera, 16);
  assert.equal(alt.layers.mask, 1, 'Sichtbares verschwindet nicht'); assert.equal(innen.layers.mask, 1);
  assert.equal(jung.layers.mask, 0); assert.equal(versteckt.layers.mask, 0, 'war nie zu sehen, darf warten'); assert.equal(uebersetzt - davor, 2, 'Altes wird nicht angemeldet');
  w.blendeEin(); assert.equal(jung.layers.mask, 1); }
// D1806: three zählt durchsichtige, beidseitige Materialien beim Übersetzen selbst hoch. Sie melden sich trotzdem nur einmal an und erscheinen.
{ const w = new Programmwache(), sz = new THREE.Scene(), gischt = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true, side: THREE.DoubleSide })); sz.add(gischt);
  let da = false; const eins = (t: number) => { w.schritt(gl, t, true); w.blendeAus(gl, sz, kamera, t); da = gischt.layers.mask !== 0; w.blendeEin(); };
  eins(0); assert.ok(gischt.material.version >= 2, 'der Ersatz zählt hoch wie three'); gl.properties.get(gischt.material).programs.get('a').bereit = true; eins(16);
  assert.equal(w.angemeldet, 1); assert.equal(w.offen, 0); assert.ok(da, 'sichtbar, sobald das Programm steht'); }
// Ändert sich ein Material wirklich in jedem Bild, hält es das Laden nicht fest. Ein echtes neues Programm daneben zählt weiter.
{ const w = new Programmwache(), sz = new THREE.Scene(), unruhig = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); sz.add(unruhig);
  const eins = (t: number) => { unruhig.material.needsUpdate = true; w.schritt(gl, t, true); w.blendeAus(gl, sz, kamera, t); w.blendeEin(); };
  eins(0); assert.equal(w.wartend, 1); gl.properties.get(unruhig.material).programs.get('a').bereit = true;
  for (let i = 1; i <= WIEDERHOLT_HOECHSTENS; i++) { eins(i * 16); assert.equal(w.wartend, 1, 'ein paar Fassungen sind normal'); }
  for (let i = 0; i < 200; i++) { eins(1000 + i * 16); assert.equal(w.wartend, 0, 'dauernd neu: nicht mehr warten'); }
  assert.equal(w.fortschritt, 1 + WIEDERHOLT_HOECHSTENS, 'und kein Fortschritt, der die Frist verlängert'); assert.ok(w.erledigt > 100);
  const echt = new THREE.Mesh(unruhig.geometry, new THREE.MeshStandardMaterial()); sz.add(echt); eins(9000); assert.equal(w.wartend, 1); }
// Protokoll: Abstand und Verzug des ersten Zeichnens.
const mit = new Programmwache(); mit.auftritte = []; const fern = new THREE.Scene(), stein = new THREE.Mesh(new THREE.SphereGeometry(1), m); stein.position.z = -11; fern.add(stein); kamera.updateMatrixWorld();
mit.blendeAus(gl, fern, kamera, 100, true); assert.equal(mit.auftritte.length, 1); assert.ok(Math.abs(mit.auftritte[0].abstand - 10) < .01); assert.ok(mit.auftritte[0].imBild);
console.log('Programmwache: warten, freigeben, nie blinken.');
