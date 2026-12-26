/** D1470–D1473: Passfolge und Instanzpuffer ohne Browser oder Grafikkarte. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flutversuche, Spiegelholz } from '../src/world/flutspiegel.js';
import { meldeSpiegelflaeche, Spiegelbild, SPIEGELBILD, zeichneNachSpiegel } from '../src/world/spiegelbild.js';

assert.equal(flutversuche(new URLSearchParams('fluttakt=1&flutgras=1&flutlaub=1&flutholzsicht=1')), undefined);
const wahl = (suche: string) => flutversuche(new URLSearchParams('flut=1&' + suche));
assert.equal(wahl('flutgras=0&flutlaub=2'), undefined);
for (const [schalter, feld] of Object.entries({ fluttakt: 'takt', flutgras: 'gras', flutlaub: 'laub', flutholzsicht: 'holz' })) {
  assert.deepEqual(Object.entries(wahl(schalter + '=1')!).filter(([, an]) => an).map(([k]) => k), [feld]);
}

const szene = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(60, 16 / 9, .2, 200);
kamera.position.y = 3;
kamera.rotation.x = -.16;
const wasser = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
wasser.material.userData.istWasser = true;
wasser.position.z = -16;
const gras = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
gras.geometry.setAttribute('aZelle', new THREE.Float32BufferAttribute([0, 0], 2));
gras.frustumCulled = false;
const holz = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
holz.frustumCulled = false;
holz.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -2, -16));
holz.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, .1, -16));
holz.setMatrixAt(2, new THREE.Matrix4().makeTranslation(12, .1, -16));
holz.setColorAt(1, new THREE.Color(.25, .75, .5));
const { auswahl } = new Spiegelholz(holz);
szene.add(wasser, gras, holz, auswahl);
const pass = new Spiegelbild(true, true, true);
const flaeche = { x: 0, z: -16, hoehe: 0, radius: 5, teiler: 2, flut: wahl('') };
const ab = meldeSpiegelflaeche(flaeche);
let breite = 960, anzahl = 0, abbruch = false;
const gl = {
  shadowMap: { autoUpdate: true, needsUpdate: false }, info: { render: { frame: 0 } },
  getDrawingBufferSize: (v: THREE.Vector2) => v.set(breite, 540),
  getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  setRenderTarget() {}, clear() {},
  render(s: THREE.Scene, k: THREE.Camera) {
    this.info.render.frame++;
    if (k === kamera) {
      assert(s.matrixWorldAutoUpdate, 'Auch nach einer Kopie muss das Hauptbild seine Matrizen aktualisieren');
      return;
    }
    anzahl++;
    const aktiv = this.shadowMap.needsUpdate ? undefined : flaeche.flut;
    assert(!wasser.visible && !this.shadowMap.autoUpdate);
    assert.equal(gras.visible, !aktiv?.gras);
    assert.equal(!!k.userData.flutlaub, !!aktiv?.laub);
    assert.equal(holz.visible, !aktiv?.holz);
    assert.equal(auswahl.visible, !!aktiv?.holz && auswahl.count > 0);
    if (abbruch) throw new Error('Testabbruch');
  },
};
const renderer = gl as unknown as THREE.WebGLRenderer;
function bild() {
  const alt = anzahl;
  pass.aktualisiere(renderer, szene, kamera);
  assert(wasser.visible && gras.visible && holz.visible && !auswahl.visible && gl.shadowMap.autoUpdate);
  return anzahl - alt;
}
try {
  assert.equal(bild(), 1);
  assert.equal(bild(), 1);
  flaeche.flut = wahl('fluttakt=1');
  assert.equal(bild(), 1);
  const matrix = SPIEGELBILD.matrix.value.clone();
  kamera.position.x += .05;
  kamera.rotation.y += .01;
  assert.equal(bild(), 0);
  assert(SPIEGELBILD.matrix.value.equals(matrix) && SPIEGELBILD.an.value === 1);
  zeichneNachSpiegel(renderer, szene, kamera);
  assert.equal(bild(), 1, 'Nie zwei Kopien nacheinander');
  assert(!SPIEGELBILD.matrix.value.equals(matrix));
  kamera.position.x += .3;
  assert.equal(bild(), 1);
  kamera.rotation.y += .1;
  assert.equal(bild(), 1);
  breite += 2;
  assert.equal(bild(), 1);
  flaeche.hoehe = -.1;
  assert.equal(bild(), 1);
  wasser.position.x = 6;
  assert.equal(bild(), 1, 'Neues Wasser außerhalb der gezeichneten Reserve');
  wasser.visible = false;
  pass.aktualisiere(renderer, szene, kamera);
  assert.equal(SPIEGELBILD.an.value, 0);
  wasser.visible = true;
  assert.equal(bild(), 1);
  wasser.position.x = kamera.position.x = kamera.rotation.y = flaeche.hoehe = 0;

  flaeche.flut = wahl('flutholzsicht=1');
  assert.equal(bild(), 1);
  assert.equal(auswahl.count, 1, 'Unter Wasser und neben dem Ausschnitt liegendes Holz entfällt');
  assert.deepEqual(auswahl.instanceMatrix.array.slice(0, 16), holz.instanceMatrix.array.slice(16, 32));
  assert.deepEqual(auswahl.instanceColor!.array.slice(0, 3), holz.instanceColor!.array.slice(3, 6));
  const stand = auswahl.instanceMatrix.version;
  assert.equal(bild(), 1);
  assert.equal(auswahl.instanceMatrix.version, stand, 'Keine neue Übertragung für unverändertes Holz');
  holz.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, -4, -16));
  holz.instanceMatrix.needsUpdate = true;
  assert.equal(bild(), 1);
  assert.equal(auswahl.count, 0, 'Nach dem Absinken wird die Hülle erneuert');
  assert.equal(holz.count, 3);
  flaeche.flut = wahl('flutgras=1&flutlaub=1&flutholzsicht=1&fluttakt=1');
  abbruch = true;
  assert.throws(bild, /Testabbruch/);
  assert(wasser.visible && gras.visible && holz.visible && !auswahl.visible && gl.shadowMap.autoUpdate);
  abbruch = false;
  assert.equal(bild(), 1);
  gl.shadowMap.needsUpdate = true;
  assert.equal(bild(), 1, 'Eine angeforderte Schattenkarte braucht den vollständigen Bestand');
} finally { ab(); pass.dispose(); }
console.log('Flutspiegel: Schalter, Nachführung, Fensterwechsel, Holz, Schatten und Abbruch geprüft.');
