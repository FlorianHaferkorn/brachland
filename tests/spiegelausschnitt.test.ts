import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Scene, PerspectiveCamera, PlaneGeometry, Vector3, Vector4 } from 'three';
import { SpiegelAusschnitt, SpiegelEmpfaenger, Spiegelbild, WEHR_SPIEGEL, meldeSpiegelflaeche } from '../src/world/spiegelbild.js';

const breite = 960, hoehe = 540;
const ausschnitt = new SpiegelAusschnitt();
const voll = [0, 0, breite, hoehe];

function blick(augenhoehe: number, neigung: number) {
  const kamera = new PerspectiveCamera(60, breite / hoehe, .2, 100);
  kamera.rotation.x = neigung * Math.PI / 180;
  kamera.position.y = augenhoehe;
  kamera.updateMatrixWorld();
  return kamera;
}

function bereich(kamera: PerspectiveCamera) {
  // Die Spiegelebene ist y = 0. Einen Weltpunkt daran spiegeln und mit der
  // ursprünglichen Kamera projizieren; im Spiegelbild kehrt sich die x-Achse um.
  const matrix = new Matrix4().set(-.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)
    .multiply(kamera.projectionMatrix).multiply(kamera.matrixWorldInverse)
    .multiply(new Matrix4().makeScale(1,-1,1));
  const fenster = new Vector4();
  ausschnitt.berechne(kamera, matrix, 0, breite, hoehe, fenster);
  return { matrix, fenster };
}

// Die ganze Wasserschicht liegt beim Blick nach oben außerhalb der Sicht.
assert.deepEqual(bereich(blick(4, 65)).fenster.toArray(), [0,0,0,0]);
// Direkt über Wasser können sichtbare Empfänger hinter die Spiegel-Nahgrenze ragen.
assert.deepEqual(bereich(blick(.1, -64)).fenster.toArray(), voll);

const waagerecht = blick(4, 0);
const { matrix, fenster } = bereich(waagerecht);
assert.ok(fenster.w > 0 && fenster.w < hoehe * .6, 'Der Blick entlang des Ufers zählt als Teilsicht.');
function pruefeFilter(punkt: Vector3, m: Matrix4, f: Vector4) {
  const uv = new Vector4(punkt.x, punkt.y, punkt.z, 1).applyMatrix4(m);
  for (const wellenversatz of [-.03, .03]) {
    const y = (uv.y / uv.w + wellenversatz) * hoehe - .5;
    const unteresTexel = Math.max(0, Math.min(hoehe - 1, Math.floor(y)));
    const oberesTexel = Math.max(0, Math.min(hoehe - 1, Math.ceil(y)));
    assert.ok(f.y <= unteresTexel && oberesTexel < f.y + f.w, 'Wellenversatz und beide bilinearen Texel müssen im Spiegel liegen.');
  }
}
pruefeFilter(new Vector3(0, -.599, -99.9), matrix, fenster);

// Knapp am unteren Bildrand: ohne Jitter liegt sogar die unterste Fernecke
// über Wasser. Der Halton-Versatz kann trotzdem einen Wasserpunkt ins Bild holen.
const streifend = blick(0, 29);
streifend.position.y = .62 - new Vector3(0,-1,1).unproject(streifend).y;
streifend.updateMatrixWorld();
const rand = bereich(streifend);
assert.ok(new Vector3(0,-1,1).unproject(streifend).y > .601);
streifend.setViewOffset(breite, hoehe, 0, .49, breite, hoehe);
const randprobe = new Vector3(0,-.9999,.99999).unproject(streifend);
assert.ok(Math.abs(randprobe.y) < .6, 'Die versetzte Kamera muss in der Wasserschicht landen.');
pruefeFilter(randprobe, rand.matrix, rand.fenster);
console.log('Spiegelfenster: Nahgrenze, leere Sicht, Teilsicht und Filter am versetzten Bildrand geprüft.');

// Ein einzelnes, versetztes Gewässer belegt nur seinen eigenen Ausschnitt.
const empfaenger = new SpiegelEmpfaenger();
const wasser = new Mesh(new PlaneGeometry(3, 4));
wasser.rotation.x = -Math.PI / 2;
wasser.position.set(2, 0, -16);
const eng = fenster.clone();
empfaenger.begrenze(waagerecht, matrix, 0, breite, hoehe, [wasser], eng);
assert.ok(eng.z * eng.w < fenster.z * fenster.w / 3);
assert.ok(eng.z > 0 && eng.w > 0);
for (const x of [-1.5,0,1.5]) for (const z of [-2,0,2])
  pruefeFilter(wasser.position.clone().add(new Vector3(x,0,z)), matrix, eng);

// Sichtbares Band, dessen Dreieck außerhalb des Frustums beginnt und hinter der Kamera endet.
const dreieck = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([
  -6,.1,-8, 6,-.1,-8, 0,.2,3,
],3));
const band = new Mesh(dreieck), k = blick(1.1,-13), randfall = bereich(k);
empfaenger.begrenze(k, randfall.matrix, 0, breite, hoehe, [band], randfall.fenster);
let proben = 0;
for (let i=0;i<=50;i++) for (let j=0;j<=50-i;j++) {
  const u=i/50, v=j/50, w=1-u-v;
  const punkt = new Vector3(-6*u+6*v, .1*u-.1*v+.2*w, -8*u-8*v+3*w);
  const ndc = punkt.clone().project(k);
  if (Math.max(Math.abs(ndc.x),Math.abs(ndc.y),Math.abs(ndc.z)) >= 1) continue;
  const proj = new Vector4(punkt.x,punkt.y,punkt.z,1).applyMatrix4(randfall.matrix);
  for (const sx of [-.03,.03]) for (const sy of [-.03,.03]) {
    const px=(proj.x/proj.w+sx)*breite-.5, py=(proj.y/proj.w+sy)*hoehe-.5;
    if (px<0 || py<0 || px>=breite-1 || py>=hoehe-1) continue;
    const f=randfall.fenster;
    assert.ok(Math.floor(px)>=f.x && Math.ceil(px)<f.x+f.z && Math.floor(py)>=f.y && Math.ceil(py)<f.y+f.w);
    proben++;
  }
}
assert.ok(proben>30);
wasser.position.y=2;
const trocken = fenster.clone();
empfaenger.begrenze(waagerecht,matrix,0,breite,hoehe,[wasser],trocken);
assert.equal(trocken.z*trocken.w,0);

// Die weiche Spiegelblende am Wehr reicht weiter als bei Teichen.
wasser.position.y = .75;
const alt = fenster.clone();
empfaenger.begrenze(waagerecht, matrix, 0, breite, hoehe, [wasser], alt);
assert.equal(alt.z * alt.w, 0);
const erweitert = new Vector4();
const versatz = WEHR_SPIEGEL.normalenversatz * 2;
ausschnitt.berechne(waagerecht, matrix, 0, breite, hoehe, erweitert, WEHR_SPIEGEL.hoehenband, versatz);
empfaenger.begrenze(waagerecht, matrix, 0, breite, hoehe, [wasser], erweitert, WEHR_SPIEGEL.hoehenband, versatz);
assert.ok(erweitert.z * erweitert.w > 0);
for (const x of [-1.5, 1.5]) for (const z of [-2, 2]) {
  const p = wasser.position.clone().add(new Vector3(x, 0, z));
  const uv = new Vector4(p.x, p.y, p.z, 1).applyMatrix4(matrix);
  for (const ox of [-versatz, versatz]) for (const oy of [-versatz, versatz]) {
    const px = (uv.x / uv.w + ox) * breite - .5;
    const py = (uv.y / uv.w + oy) * hoehe - .5;
    assert.ok(Math.floor(px) >= erweitert.x && Math.ceil(px) < erweitert.x + erweitert.z);
    assert.ok(Math.floor(py) >= erweitert.y && Math.ceil(py) < erweitert.y + erweitert.w);
  }
}

// In der Mitte und am Rand verbleiben exakt dieselben Spiegel-Pixelkoordinaten.
const teilfenster=new Vector4(100,108,460,240);
const teilprojektion=new Matrix4();
const teilfrustum=empfaenger.halmsicht(waagerecht,breite,hoehe,teilfenster,teilprojektion);
for (const x of [98,102,350,558,562]) for (const y of [106,110,228,346,350]) {
  const weltpunkt=new Vector3(x/breite*2-1,y/hoehe*2-1,.8).unproject(waagerecht);
  assert.equal(teilfrustum.containsPoint(weltpunkt),x>100 && x<560 && y>108 && y<348);
  const teilpixel=weltpunkt.applyMatrix4(waagerecht.matrixWorldInverse).applyMatrix4(teilprojektion);
  assert.ok(Math.abs(teilfenster.x+(teilpixel.x*.5+.5)*teilfenster.z-x)<1e-8);
  assert.ok(Math.abs(teilfenster.y+(teilpixel.y*.5+.5)*teilfenster.w-y)<1e-8);
  assert.ok(Math.abs(teilpixel.z-.8)<1e-8);
}
console.log('Empfängerausschnitt: reale Dreiecke, Ebenenabstand, Filter und Teilsicht der Halmkacheln geprüft.');

// Transiente Sichtbarkeit gilt nur für den Spiegelpass, auch wenn der Renderer abbricht.
const szene = new Scene(), spiegelung = new Spiegelbild();
const abmelden = meldeSpiegelflaeche({x:2,z:-16,hoehe:0,radius:3});
wasser.position.y=0;
wasser.material=new MeshBasicMaterial();
wasser.material.userData.istWasser=true;
const aussen=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial());
aussen.position.set(45,0,-16);
aussen.geometry.setAttribute('aZelle',new Float32BufferAttribute([0,0],2));
const fensterKachel=new Mesh(new PlaneGeometry(1,1),aussen.material);
fensterKachel.position.copy(aussen.position);
fensterKachel.geometry.setAttribute('aFenster',new Float32BufferAttribute([0,0,1,1],4));
const vorherUnsichtbar=new Mesh(); vorherUnsichtbar.visible=false;
const innenKachel=fensterKachel.clone(); innenKachel.intersectsFrustum=()=>true;
szene.add(wasser,aussen,fensterKachel,vorherUnsichtbar,innenKachel);
const renderer = {
  shadowMap:{autoUpdate:true,needsUpdate:false},
  getDrawingBufferSize:(v:{set:(x:number,y:number)=>unknown})=>v.set(breite,hoehe),
  getRenderTarget:()=>null, getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
  setRenderTarget:()=>{}, clear:()=>{},
  render(_szene: Scene, kamera: PerspectiveCamera) {
    assert.ok(kamera.userData.laubSpiegelsicht);
    assert.equal(innenKachel.userData.halmfensterGesetzt,true);
    assert.equal(wasser.visible,false); assert.equal(aussen.visible,false); assert.equal(fensterKachel.visible,false);
    throw new Error('Testabbruch nach dem Ausblenden');
  },
};
try {
  assert.throws(()=>spiegelung.aktualisiere(renderer as unknown as import('three').WebGLRenderer,szene,waagerecht),
    /Testabbruch nach dem Ausblenden/);
  assert.equal(wasser.visible,true); assert.equal(aussen.visible,true); assert.equal(fensterKachel.visible,true); assert.equal(vorherUnsichtbar.visible,false);
  assert.equal(renderer.shadowMap.autoUpdate,true);
  assert.equal(innenKachel.userData.halmfensterGesetzt,false);
} finally { abmelden(); spiegelung.dispose(); }
