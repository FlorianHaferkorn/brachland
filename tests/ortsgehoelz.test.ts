/** D1724 · Statische Karten- und Modellprüfung ohne Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Mesh, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import daten from '../content/wildwuchs.json';
import { Wildboden, Wildwuchsplan } from '../src/data/schema.js';
import { ortsbaum, ortshorst } from '../src/world/ortsgehoelz.js';
import { wildlader, duerrstaender } from '../src/scenes/wildlader.js';
import { baumdatei, istBaum } from '../src/world/wildmodell.js';
import type { Wildpflanze } from '../src/world/wildwuchs.js';
import { wildbasis } from './wildprobe.js';

const plan=Wildwuchsplan.parse(daten).ort4;
const probe=await wildbasis('oental','wildwuchs4=1');
const {WILDWUCHS4_AN,WILDWUCHS_AN,wildwuchsAn,wildwuchs4An,fertigstellen}=await import('../src/world/wildwuchs.js');
const {wildwuchsKosten,stufen,dreieckeJeNetz,wildsicht}=await import('../src/world/wildsicht.js');
const {scanmatrix,baumgruppe}=await import('../src/scenes/Wildwuchs.js');
const {landschaftsStrauchGeometrie}=await import('../src/world/hofstrauch.js');
const {STRAUCH_BEGINN,strauchHoehe}=await import('../src/world/straucharten.js');

test('Nur der eigene Schalter wählt Runde 4 und lädt dabei den Bestand',()=>{
  assert(WILDWUCHS4_AN && WILDWUCHS_AN);
  for(const adr of ['','wildwuchs=1','wildwuchs4=0','wildwuchs4=true'])
    assert(!wildwuchs4An(new URLSearchParams(adr)));
  assert(wildwuchsAn(new URLSearchParams('wildwuchs=1')));
  assert(!wildwuchsAn(new URLSearchParams('')));
});

test('Vollständiger Horst, genormte Bestandsform und Wurzeln auf dem Hang',()=>{
  const boden=(x:number,z:number)=>.12*x-.04*z;
  const horst=()=>{
    const gruppe:Wildpflanze[]=[];
    fertigstellen(ortshorst(2,-4,778,plan,()=>true,boden,gruppe));
    return gruppe;
  };
  const gruppe=horst();
  assert.deepEqual(gruppe,horst());
  assert.deepEqual(new Set(gruppe.map(p=>p.art)),new Set(['hasel','brombeere','holunder','nessel']));
  for(const p of gruppe) {
    assert(p.hoehe>=1 && p.hoehe<=2.5);
    assert.equal(p.y,boden(p.x,p.z));
    assert(Math.hypot(p.x-2,p.z+4)<=plan.horstM[1]);
  }
  const hasel=gruppe[0], variante=STRAUCH_BEGINN+1;
  assert.equal(strauchHoehe(variante),plan.haselVorlageM);
  const m=scanmatrix(new Object3D(),hasel);
  for(const stufe of stufen) {
    const g=landschaftsStrauchGeometrie(variante,stufe);
    assert.equal(g.index!.count/3,dreieckeJeNetz('hasel',stufe));
    const a=g.attributes.position;
    let hoch=0, tief=Infinity;
    for(let i=0;i<a.count;i++) {
      const p=new Vector3().fromBufferAttribute(a,i).applyMatrix4(m);
      assert(Math.hypot(p.x-hasel.x,p.z-hasel.z)<=hasel.radius);
      hoch=Math.max(hoch,p.y); tief=Math.min(tief,p.y);
    }
    assert(Math.abs(tief-hasel.y)<1e-6 && Math.abs(hoch-hasel.y-hasel.hoehe)<1e-6);
  }
});

test('Holzmaske und Drehachse im geladenen Netz, Hüllkreis bis Kopfhöhe',async()=>{
  const lader=new GLTFLoader();
  wildlader(lader);
  const datei=baumdatei('duerr','fern').datei;
  const {scene}=await lader.parseAsync(new Uint8Array(readFileSync('public/props/'+datei+'.glb')).buffer,'');
  scene.updateMatrixWorld(true);
  const m=scene.children[0];
  assert(m instanceof Mesh);
  const quelle=m.geometry.clone().applyMatrix4(m.matrixWorld);
  const holz=duerrstaender(quelle);
  assert(holz.index!.count<quelle.index.count);
  assert.equal(holz.index!.count/3,dreieckeJeNetz('duerr','fern'));
  for(const i of holz.index!.array) assert(holz.attributes.color.getW(i)<.5);
  for(let i=1;i<=128;i++) {
    const b=ortsbaum(plan,i,16);
    const p={...b,x:1,y:3,z:-2};
    for(const stufe of stufen) {
      const instanz=baumgruppe({form:p.form,stufe,schatten:false,pflanzen:[p]}).instanzen[0];
      const objekt=new Object3D();
      objekt.rotation.set(0,instanz.drehung,instanz.bodenwinkel![0],'YXZ');
      const spitze=new Vector3(0,plan.kopfM/Math.cos(b.neigung),0).applyEuler(objekt.rotation);
      const r=baumdatei(p.form,stufe).bhd!*b.faktor/2;
      assert(Math.abs(spitze.y-plan.kopfM)<1e-9);
      assert(Math.abs(Math.hypot(spitze.x,spitze.z)+r/Math.cos(b.neigung)-b.radius)<1e-9);
    }
  }
});

test('Standortkarte der Siedlung, Durchgänge, Arten und vollständige Kosten mit Reserve',()=>{
  const karte=Wildboden.parse(JSON.parse(readFileSync('content/wildboden-oental.json','utf8')));
  const start=probe.start(karte);
  const nah=fertigstellen(start.erweitere(1330,-215,132,80));
  const fern=fertigstellen(start.erweitere(1330,-215,234,120));
  const pflanzen=nah.pflanzen.concat(fern.pflanzen);
  const hier=wildsicht(pflanzen)(1330,-215);
  const ort=hier.gruppen.flatMap(g=>g.pflanzen).filter(p=>Math.hypot(p.x-1330,p.z+215)<35);
  for(const art of ['hasel','brombeere','holunder','nessel','duerr','totholz'])
    assert(ort.some(p=>p.art===art),art);
  assert(new Set(ort.filter(p=>istBaum(p.form)).map(p=>p.form)).size>=3);
  assert(ort.some(p=>istBaum(p.form) && p.neigung!==0));
  for(const p of ort) {
    assert(!start.frei.gesperrt(p.x,p.z,p.radius));
    if(p.form==='hasel') {
      assert(!start.frei.durchblick(p.x,p.z,p.radius));
      assert(start.raster.dickicht?.(p.x,p.z));
      assert(ort.some(q=>q.form==='strauch4' && Math.hypot(p.x-q.x,p.z-q.z)<1));
    }
  }
  for(const [x,z] of [[1330,-215],[688,-680],[1346.55,420.43],[1486,-702]]) {
    const alle=x===1330?pflanzen:fertigstellen(probe.start(karte).erweitere(x,z,234,120)).pflanzen;
    const kosten=wildwuchsKosten(alle,x,z);
    console.log(x,kosten);
    assert.equal(kosten.ausgelassen,0);
    assert(kosten.mitReserve.dreiecke<=700000 && kosten.mitReserve.aufrufe<=40);
  }
});
