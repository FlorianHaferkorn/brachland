/** D929: Feine Figuren laden nacheinander, die nächste zuerst, und gemeinsame Bilder liegen einmal auf der Karte (`src/scenes/nahfigur.ts`). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { bewohnerWahl, bindeAnSkelett, legeGestaltAn } from '../src/spieler/held.js';
import { bereiteWimpern, uebersetze, zeichenziel } from '../src/scenes/vorladen.js';
import { bildzeitAn } from '../src/world/pflanzensicht.js';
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

// D1724. Derselbe Weg vom Meshopt-Modell bis zum Wimpernnetz wie in useNahfigur.
{
  for (const suche of ['', '?musterhaus=2', '?bildzeit=0', '?bildzeit=2']) assert(!bildzeitAn(new URLSearchParams(suche)));
  assert(bildzeitAn(new URLSearchParams('?bildzeit=1')) && bildzeitAn(new URLSearchParams('?musterhaus=2&bildzeit=1')));
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(parser => { parser.loadTextureImage = async () => new THREE.Texture(); return { name: 'Netzprobe' }; });
  const lade = async (stufe: string) => (await lader.parseAsync(
    Uint8Array.from(readFileSync('public/figuren/held/m-foerster-' + stufe + '.glb')).buffer, '')).scene;
  const fern = await lade('fern'), fein = bindeAnSkelett(await lade('fein'), fern)!;
  legeGestaltAn(fein, bewohnerWahl('foerster', 0, undefined, 'dorf-foerster')!);
  const netz = fein.getObjectByName('Wimpern') as THREE.SkinnedMesh, stufe = netz.parent as THREE.LOD;
  assert.equal(stufe.name, 'Wimpernstufe');
  assert.equal(netz.geometry.attributes.position.count, 2840);
  assert.equal(netz.geometry.morphAttributes.position!.length, 8);
  const kamera = new THREE.PerspectiveCamera(), welt = new THREE.Scene(), sonne = new THREE.DirectionalLight();
  sonne.castShadow = true;
  sonne.add(new THREE.Mesh());
  welt.add(sonne, new THREE.Mesh(), fern);
  welt.fog = new THREE.Fog(0xffffff, 1, 50);
  welt.updateMatrixWorld(true);
  const ort = new THREE.Vector3().setFromMatrixPosition(netz.skeleton.bones.find(k => k.name === 'Head')!.matrixWorld);
  const stelle = (m: number) => {
    kamera.position.copy(ort).add(new THREE.Vector3(m, 0, 0));
    kamera.updateMatrixWorld(true);
    stufe.update(kamera);
  };
  stelle(6);
  assert(!netz.visible);
  const update = stufe.update, vorher = netz.onBeforeRender, stoff = netz.material as THREE.MeshStandardMaterial;
  const werte = JSON.stringify(stoff.userData), einfluss = netz.morphTargetInfluences!.slice();

  // Echtes three-Modul für Aufbau und Lebenszeit der Morphtextur. Nur die
  // Übergabe an das WebGL-Programm abfangen, keine Grafikkarte erforderlich.
  const modul = 'three/src/renderers/webgl/WebGLMorphtargets.js';
  const { WebGLMorphtargets } = await import(modul);
  const formen = WebGLMorphtargets({}, { maxTextureSize: 4096 }, {});
  const karten: THREE.DataArrayTexture[] = [];
  const zeichne = (o: THREE.SkinnedMesh) => formen.update(o, o.geometry, {
    getUniforms: () => ({ setValue(_: unknown, name: string, wert: THREE.DataArrayTexture) {
      if (name === 'morphTargetsTexture') karten.push(wert);
    } }),
  });

  const haupt = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
  const alt = new THREE.WebGLCubeRenderTarget(16);
  const geometrien = new Set([netz.geometry]);
  let ziel: THREE.WebGLRenderTarget | null = alt, seite = 4, mip = 2, bild = 0, letzteArbeit = -1;
  let frei = 0, erzeugt = 0, fehler = '', aufrufe = 0;
  const schatten = { autoUpdate: true, needsUpdate: true };
  const arbeit = () => { assert(bild > letzteArbeit, 'höchstens ein Schritt je Bild'); letzteArbeit = bild; };
  const gl = {
    properties: {}, info: { autoReset: true }, shadowMap: schatten, getRenderTarget: () => ziel,
    getActiveCubeFace: () => seite, getActiveMipmapLevel: () => mip,
    setRenderTarget(z: THREE.WebGLRenderTarget | null, s = 0, m = 0) { ziel = z; seite = s; mip = m; },
    compileAsync(probe: THREE.Object3D, blick: THREE.Camera, szene?: THREE.Scene) {
      arbeit();
      if (probe === fein) {
        assert.equal(szene, welt); assert.equal(blick, kamera); assert.equal(ziel, haupt);
        return Promise.resolve();
      }
      assert.notEqual(probe, welt); assert.notEqual(blick, kamera);
      assert(ziel && ziel !== haupt && ziel !== alt);
      assert.deepEqual([ziel.width, ziel.height], [1, 1]);
      erzeugt++; ziel.addEventListener('dispose', () => { frei++; });
      if (fehler === 'Übersetzung') throw Error(fehler);
      if (fehler === 'wartet') return new Promise<void>(() => {});
      return Promise.resolve();
    },
    render(probe: THREE.Scene) {
      arbeit();
      assert(ziel && ziel.width === 1 && ziel.height === 1);
      assert.equal(probe.fog, welt.fog); assert.equal(gl.info.autoReset, false);
      assert.deepEqual(schatten, { autoUpdate: false, needsUpdate: false });
      assert.equal(probe.children.length, 2);
      assert(probe.children[0] instanceof THREE.DirectionalLight && probe.children[0].castShadow);
      assert.equal(probe.children[0].children.length, 0);
      const teil = probe.children[1] as THREE.SkinnedMesh;
      assert(teil instanceof THREE.SkinnedMesh && teil !== netz && teil.visible && !teil.frustumCulled);
      assert(geometrien.has(teil.geometry)); assert.equal(teil.material, stoff);
      assert.equal(teil.skeleton, netz.skeleton); assert.notEqual(teil.onBeforeRender, vorher);
      if (fehler === 'Zeichnen') throw Error(fehler);
      aufrufe++; zeichne(teil);
    },
  };
  const pruefe = () => {
    assert.equal(gl.info.autoReset, true); assert.equal(ziel, alt); assert.equal(seite, 4); assert.equal(mip, 2);
    assert.deepEqual(schatten, { autoUpdate: true, needsUpdate: true });
    assert.equal(sonne.parent, welt); assert.equal(sonne.children.length, 1);
    assert.equal(netz.parent, stufe); assert.equal(stufe.update, update); assert.equal(netz.onBeforeRender, vorher);
    assert.equal(JSON.stringify(stoff.userData), werte); assert.deepEqual(netz.morphTargetInfluences, einfluss);
  };
  const renderer = gl as unknown as THREE.WebGLRenderer;
  const warte = async () => { pruefe(); bild++; return true; };
  const ladeVor = (z: THREE.WebGLRenderTarget | null = haupt) =>
    bereiteWimpern(renderer, fein, kamera, welt, z, warte);
  await uebersetze(renderer, fein, kamera, welt, haupt, warte);
  pruefe(); assert.equal(frei, 1); assert.equal(aufrufe, 1); assert(!netz.visible);
  assert.equal(karten[0].image.data?.length, 2840 * 8 * 4);
  const stand = bild;
  for (const m of [5.1, 4.9, 6, 2]) {
    stelle(m); await ladeVor(); assert.equal(netz.visible, m < 5);
    if (netz.visible) zeichne(netz);
  }
  assert.equal(bild, stand); assert.equal(aufrufe, 1);
  assert.equal(karten.length, 3); assert(karten.every(t => t === karten[0]), 'Original findet die vorgeladene Morphtextur');
  let geloest = 0;
  karten[0].addEventListener('dispose', () => { geloest++; });
  netz.geometry.dispose(); assert.equal(geloest, 1);
  await warte();
  const vorAbbruch = erzeugt;
  await uebersetze(renderer, fein, kamera, welt, haupt, async () => { bild++; return false; });
  assert.equal(erzeugt, vorAbbruch, 'Abbau vor der Probe');
  assert(bild > letzteArbeit);
  fehler = 'wartet';
  await bereiteWimpern(renderer, fein, kamera, welt, haupt, async () => { bild++; return false; });
  assert.equal(erzeugt, vorAbbruch + 1); assert.equal(frei, erzeugt);
  const beginn = bild;
  await ladeVor();
  assert.equal(bild - beginn, 120, 'hängender Treiber blockiert nicht die übrigen Bewohner');
  assert.equal(frei, erzeugt);
  fehler = '';
  await bereiteWimpern(renderer, fein, kamera, welt, haupt, async () => {
    gl.properties = {}; return warte();
  });
  assert.equal(aufrufe, 1, 'kein Zeichnen bei Kontextwechsel während der Übersetzung');
  for (fehler of ['Übersetzung', 'Zeichnen']) {
    await assert.rejects(ladeVor(), new RegExp(fehler));
    pruefe(); assert.equal(frei, erzeugt); bild++;
  }
  assert.equal(aufrufe, 1);
  fehler = ''; await ladeVor(null); assert.equal(aufrufe, 2);
  assert.notEqual(karten.at(-1), karten[0]);
  bild++; gl.properties = {};
  await ladeVor(); await ladeVor();
  assert.equal(aufrufe, 3, 'nach Kontextwechsel erneut genau einmal');
  pruefe(); assert.equal(frei, erzeugt); assert(netz.visible);

  // Ein anderes Netz mit demselben Material braucht seine eigene Karte.
  const anderes = netz.clone(false);
  anderes.geometry = netz.geometry.clone();
  geometrien.add(anderes.geometry);
  stufe.add(anderes);
  await warte(); gl.properties = {};
  const start = bild;
  await ladeVor(); await ladeVor();
  assert.equal(aufrufe, 5); assert(bild - start >= 3, 'beide Übersetzungen und Aufrufe in getrennten Bildern');
  assert.notEqual(karten.at(-1), karten.at(-2));
  assert.equal(frei, erzeugt);
  stufe.remove(anderes); anderes.geometry.dispose();
  console.log('✓ D1724 · Wimpern am Bewohner, Morphtextur, Wiederholung, Abbruch, Fehler und Kontextwechsel');
}
