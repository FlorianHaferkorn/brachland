/** D1811: Spiegelbild der Flut in Scheiben: Jedes Netz kommt genau einmal, das Wasser liest immer ein ganzes Bild, danach ist alles wie vorher. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BackSide, BoxGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, type Object3D, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { meldeSpiegelflaeche, SPIEGELBILD, Spiegelbild } from '../src/world/spiegelbild.js';
import { aufwand, nurScheibe, teileAuf } from '../src/world/spiegelscheiben.js';

const kiste = new BoxGeometry(), himmel = new Mesh(kiste, new MeshBasicMaterial({ side: BackSide, depthWrite: false })), glas = new Mesh(kiste, new MeshBasicMaterial({ transparent: true }));
const wald = Array.from({ length: 9 }, (_, i) => { const n = new InstancedMesh(kiste, new MeshBasicMaterial(), 50 + 40 * i); n.position.set(i - 4, 2, -20); n.frustumCulled = false; return n; });
const wasser = new Mesh(new PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new MeshBasicMaterial()); wasser.material.userData.istWasser = true; wasser.position.set(0, 0, -12);
const szene = new Scene(); szene.background = new Color('red'); szene.add(himmel, glas, ...wald, wasser); szene.updateMatrixWorld(true);

test('Aufteilung: jedes Netz genau einmal, Himmel zuerst, Durchsichtiges zuletzt, Aufwand ausgewogen', () => {
  const teile = teileAuf(szene, 3, new Set<Object3D>([wasser])), alle = teile.flat();
  assert.equal(alle.length, 11); assert.equal(new Set(alle).size, 11); assert(!alle.includes(wasser)); assert(teile[0].includes(himmel) && teile[2].includes(glas));
  const last = teile.map(t => t.reduce((a, o) => a + aufwand(o as Mesh), 0)); assert(Math.max(...last) < 1.6 * Math.min(...last), last.join(' '));
});

test('Eine Scheibe stellt Ebenen, Hintergrund und Schattenanforderung wieder her, auch nach einem Abbruch', () => {
  const teile = teileAuf(szene, 3, new Set<Object3D>([wasser])), gl = { autoClear: true, shadowMap: { needsUpdate: true } };
  assert.throws(() => nurScheibe(gl as unknown as WebGLRenderer, szene, teile, 1, () => { assert(teile[0].every(o => o.layers.mask === 0) && teile[1].every(o => o.layers.mask === 1)); assert(!gl.autoClear && !gl.shadowMap.needsUpdate && szene.background === null); throw new Error('Abbruch'); }), /Abbruch/);
  assert(teile.flat().every(o => o.layers.mask === 1) && gl.autoClear && gl.shadowMap.needsUpdate && szene.background instanceof Color);
});

test('Das Wasser liest nie ein halbes Bild; Sprünge rechnen sofort neu; ohne Angabe bleibt alles wie zuvor', () => {
  let ziel: WebGLRenderTarget | null = null; const laeufe: { ziel: WebGLRenderTarget; netze: number }[] = [];
  const gl = { autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: false }, info: { render: { frame: 0 } }, getClearAlpha: () => 1, setClearAlpha() {}, clear() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getRenderTarget: () => null,
    getDrawingBufferSize: (v: { set(x: number, y: number): unknown }) => v.set(640, 360), setRenderTarget(z: WebGLRenderTarget | null) { ziel = z; },
    render(s: Scene) { assert(!wasser.visible); let n = 0; s.traverseVisible(o => { if ((o as Mesh).isMesh && o.layers.mask) n++; }); laeufe.push({ ziel: ziel!, netze: n }); } } as unknown as WebGLRenderer;
  const kamera = new PerspectiveCamera(60, 16 / 9, .1, 200); kamera.position.set(0, 3, 0); kamera.lookAt(0, 0, -12); kamera.updateMatrixWorld(true);
  const spiegel = new Spiegelbild(), flaeche = { x: 0, z: -12, hoehe: 0, radius: 8, scheiben: 3 }, ab = meldeSpiegelflaeche(flaeche), bild = () => { spiegel.aktualisiere(gl, szene, kamera); return SPIEGELBILD.karte.value; };
  try {
    const erstes = bild(); assert.equal(laeufe.length, 1); assert.equal(laeufe[0].netze, 11); assert.equal(SPIEGELBILD.an.value, 1); assert.equal(erstes, laeufe[0].ziel.texture);
    const matrix = new Matrix4().copy(SPIEGELBILD.matrix.value); kamera.position.x = .3; kamera.updateMatrixWorld(true);
    assert.equal(bild(), erstes); assert.equal(bild(), erstes); assert(SPIEGELBILD.matrix.value.equals(matrix), 'Das alte Bild braucht seine alte Matrix');
    const zweites = bild(); assert.notEqual(zweites, erstes); assert(!SPIEGELBILD.matrix.value.equals(matrix));
    assert.equal(laeufe.slice(1).reduce((a, l) => a + l.netze, 0), 11); assert(laeufe.slice(1).every(l => l.ziel.texture === zweites)); assert(wasser.visible);
    bild(); kamera.position.x = 9; kamera.updateMatrixWorld(true); const v = laeufe.length, neu = bild(); assert.equal(laeufe.length, v + 1); assert.equal(laeufe[v].netze, 11); assert.equal(neu, laeufe[v].ziel.texture);
    kamera.position.x = 0; kamera.updateMatrixWorld(true); (flaeche as { scheiben?: number }).scheiben = undefined; bild(); bild(); assert(laeufe.slice(-2).every(l => l.netze === 11)); assert.equal(SPIEGELBILD.karte.value, laeufe.at(-1)!.ziel.texture);
  } finally { ab(); spiegel.dispose(); }
});
