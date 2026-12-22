import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Scene, PerspectiveCamera, PlaneGeometry, Vector3, Vector4 } from 'three';
import { SpiegelAusschnitt, SpiegelEmpfaenger, Spiegelbild, WEHR_SPIEGEL, meldeSpiegelflaeche, zeichneNachSpiegel } from '../src/world/spiegelbild.js';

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

// D574. Ein Bach und der anders beleuchtete Weiher teilen das Spiegelziel.
// Auch eine bis zum Horizont geneigte Welle muss beide Filtertexel behalten.
{
  const fluss = new Mesh(new PlaneGeometry(4, 3).rotateX(-Math.PI/2), new MeshBasicMaterial());
  fluss.position.set(-2,0,-13);
  fluss.material.userData.spiegelWellen = 'fluss';
  const teich = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI/2), new MeshBasicMaterial());
  teich.position.set(3,0,-18);
  teich.material.userData.spiegelWellen = 'normal';
  let proben = 0;
  for (const neigung of [0,.12,.34]) {
    const normalen = fluss.geometry.getAttribute('normal');
    for (let i=0;i<normalen.count;i++) normalen.setXYZ(i,Math.sin(neigung),Math.cos(neigung),0);
    normalen.needsUpdate = true;
    for (const rolle of [-.4,0,.7]) {
      const k = blick(3,-11);
      k.rotateZ(rolle); k.updateMatrixWorld();
      const {matrix: sp} = bereich(k);
      const f = new Vector4(0,0,breite,hoehe);
      empfaenger.begrenze(k,sp,0,breite,hoehe,[fluss,teich],f,WEHR_SPIEGEL.hoehenband,versatz);
      assert.ok(f.z < breite && f.w < hoehe);
      for (const o of [fluss,teich]) {
        const pos = o.geometry.getAttribute('position');
        for (let j=0; j<pos.count; j++) {
          const welt = new Vector3().fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld);
          const ursprung = new Vector3().fromBufferAttribute(o.geometry.getAttribute('normal'),j)
            .transformDirection(k.matrixWorldInverse);
          const uv = new Vector4(...welt.toArray(),1).applyMatrix4(sp);
          for (let i=0; i<32; i++) {
            const w = i*Math.PI/16;
            const n = new Vector3(Math.cos(w),0,Math.sin(w)).transformDirection(k.matrixWorldInverse);
            if (o===fluss) n.sub(ursprung).multiplyScalar(WEHR_SPIEGEL.normalenversatz);
            else n.multiplyScalar(.03);
            const x = (uv.x/uv.w+n.x)*breite-.5, y = (uv.y/uv.w+n.y)*hoehe-.5;
            assert.ok(Math.floor(x)>=f.x && Math.ceil(x)<f.x+f.z);
            assert.ok(Math.floor(y)>=f.y && Math.ceil(y)<f.y+f.w);
            proben++;
          }
        }
      }
    }
  }
  console.log('Gemeinsames Spiegelziel, Filterproben:',proben);
}

// Pro erfolgreicher Spiegelaufnahme nur das unmittelbar folgende Hauptbild
// ohne Matrixlauf. Andere Renderaufrufe und Fehler dürfen nichts hinterlassen.
{
  const s = new Scene(), pass = new Spiegelbild(true,true,true);
  const ende = meldeSpiegelflaeche({x:2,z:-16,hoehe:0,radius:3});
  const fluss = new Mesh(new PlaneGeometry(4, 4).rotateX(-Math.PI/2), new MeshBasicMaterial());
  fluss.position.set(0,0,-16);
  fluss.material.userData.istWasser=true;
  s.add(fluss);
  const zustaende: boolean[]=[];
  let fehler=false;
  const gl = { ...renderer, info:{render:{frame:0}},
    render(bild: Scene) {
      this.info.render.frame++;
      zustaende.push(bild.matrixWorldAutoUpdate);
      if (fehler) throw new Error('Abbruch');
    },
  };
  const r = gl as unknown as import('three').WebGLRenderer;
  try {
    pass.aktualisiere(r,s,waagerecht);
    zeichneNachSpiegel(r,s,waagerecht);
    zeichneNachSpiegel(r,s,waagerecht);
    pass.aktualisiere(r,s,waagerecht);
    gl.info.render.frame++;
    zeichneNachSpiegel(r,s,waagerecht);
    pass.aktualisiere(r,s,waagerecht);
    fehler=true;
    assert.throws(()=>zeichneNachSpiegel(r,s,waagerecht),/Abbruch/);
    assert.ok(s.matrixWorldAutoUpdate);
    assert.deepEqual(zustaende,[true,false,true,true,true,true,false]);
  } finally { ende(); pass.dispose(); }
}

// D577. Zwei getrennte Bachstücke in einer Gruppe. Ein Rechteck aus allen
// Weltkoordinaten würde bis zur rechten Bildkante reichen.
{
  const k=blick(3,-9), sp=bereich(k).matrix;
  const ecken=[1,0,-10, 2,0,-10, 2,0,-12, 12,0,-60, 14,0,-60, 12,0,-56];
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(ecken,3));
  g.computeVertexNormals();
  const bach=new Mesh(g,new MeshBasicMaterial());
  bach.material.userData.spiegelWellen='fluss';
  bach.material.userData.spiegelNeigung=.40;
  const f=new Vector4();
  function fenster() {
    f.set(0,0,breite,hoehe);
    empfaenger.begrenze(k,sp,0,breite,hoehe,[bach],f,WEHR_SPIEGEL.hoehenband,versatz);
    return f.z;
  }
  // Das zweite Dreieck zeigt zunächst nach unten. Ohne gesicherte obere
  // Halbkugel muss der breitere Sicherheitsrand aktiv bleiben.
  const unbekannt=fenster();
  g.setIndex([0,1,2,3,5,4]);
  g.computeVertexNormals();
  const ohne=fenster();
  assert(unbekannt>ohne);
  assert(ohne>0 && ohne<breite*.2);
  bach.material.userData.spiegelSteine=[[1, -11, 3]];
  assert(fenster()>ohne,'Felsnachlauf erweitert den erreichbaren Bereich');
  let anzahl=0;
  for (const rolle of [0,.5,-.35]) {
    k.rotation.z=rolle; k.updateMatrixWorld();
    sp.copy(bereich(k).matrix);
    for (const gefaelle of [0,.28,.7]) {
      const normal=new Vector3(Math.sin(gefaelle),Math.cos(gefaelle),0);
      const n=g.getAttribute('normal');
      for (let i=0;i<6;i++) n.setXYZ(i,normal.x,normal.y,0);
      n.needsUpdate=true;
      fenster();
      for (let j=0;j<6;j++) {
        const p=new Vector4(...new Vector3().fromArray(ecken,3*j).toArray(),1).applyMatrix4(sp);
        for (let i=0;i<32;i++) for (const strom of [0,.78]) {
          const neigung=i*Math.PI/16, hub=j<3 ? .74 : .4;
          const delta=normal.clone().lerp(new Vector3(0,1,0),strom).normalize()
            .add(new Vector3(Math.cos(neigung)*hub,0,Math.sin(neigung)*hub)).normalize()
            .sub(normal).applyMatrix4(k.matrixWorldInverse.clone().setPosition(0,0,0))
            .multiplyScalar(WEHR_SPIEGEL.normalenversatz);
          const x=(p.x/p.w+delta.x)*breite-.5,y=(p.y/p.w+delta.y)*hoehe-.5;
          assert(Math.floor(x)>=f.x && Math.ceil(x)<f.x+f.z);
          assert(Math.floor(y)>=f.y && Math.ceil(y)<f.y+f.w);
          anzahl++;
        }
      }
    }
  }
  console.log('Getrennte Gewässer, Gefälle und Felsnachlauf:',anzahl);
}

// Ein Quergrat verdeckt das Wasser, solange die Nahkachel aktiv und vollständig ist.
{
  const {Hangprofil}=await import('../src/world/hangsicht.js');
  const loch={z:0}, hang=new Hangprofil(loch);
  const g=new PlaneGeometry(64,64,32,32).rotateX(-Math.PI/2).translate(0,-1,-32);
  const p=g.getAttribute('position');
  for (let i=0;i<p.count;i++) if (p.getZ(i)<-12 && p.getZ(i)>-24) p.setY(i,6);
  assert(hang.ergaenze(g,-32,-64));
  const k=blick(3,-6), sp=bereich(k).matrix;
  const bach=new Mesh(new PlaneGeometry(4,4).rotateX(-Math.PI/2));
  bach.position.z=-36;
  const f=new Vector4();
  for (const radius of [0,1,0]) {
    loch.z=radius;
    f.set(0,0,breite,hoehe);
    empfaenger.begrenze(k,sp,0,breite,hoehe,[bach],f,.86,.09,hang);
    assert.equal(f.z*f.w>0,radius!==0);
  }
}
