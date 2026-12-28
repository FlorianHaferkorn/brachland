/** D1721. Eckwuchs, Kontakt und Kosten der getrennt schaltbaren Nahpflanzen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import blatt from '../content/hausblaetter/foersterhaus.json';
import { Hausblatt } from '../src/data/schema.js';
import { hauslage } from '../src/world/hauslage.js';
import { freierHaussaum, hausfarne, haussaum } from '../src/world/haussaum.js';
import { ranken, saumplan } from '../src/world/haussaumplan.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../src/world/lod.js';

const b = Hausblatt.parse(blatt), w = b.breite/2, { bankachse,bank } = blatt.vorplatz;
const l = hauslage(b,[4,3],.61,[0,20],2,[
  {art:'Bank',x0:bankachse-bank[0]/2,x1:bankachse+bank[0]/2,z0:w,z1:w+bank[1],hoehe:bank[2]},
]);
// Die geneigte Prüfebene deckt feste Höhen und vertauschte Hausachsen auf.
const feld = { hoehe:(x:number,z:number)=>2+.029*x-.12*z, breiteMeter:64, tiefeMeter:64 } as HoehenFeld;

test('Ein Wurzelstock mit angeschlossenen Seitentrieben am Giebel und über dem ganzen Fenster',()=>{
  const holz = ranken(b), wurzeln = b.vorplatz.efeu.wurzeln;
  assert.deepEqual(holz,ranken(b));
  const erreicht = new Set<typeof holz[number]['von']>();
  const achse = Math.min(...b.raster), f = b.fenster;
  for (const {von,bis,radius} of holz) {
    assert(erreicht.has(von) || (von.y===0 && wurzeln.includes(von.u)));
    assert(von.u*bis.u>=0,'Keine Abkürzung durch die Hausecke');
    assert(radius>0 && radius<=b.vorplatz.efeu.trieb);
    for (let i=0;i<=10;i++) {
      const u = von.u+(bis.u-von.u)*i/10, y = von.y+(bis.y-von.y)*i/10;
      assert(y>=0 && y<b.geschoss-b.laube.balken);
      assert(Math.abs(u-achse)>f.breite || y<f.bruestung || y>f.bruestung+f.hoehe);
    }
    erreicht.add(bis);
  }
  assert(holz.some(({bis})=>bis.u<0));
  assert(holz.some(({bis})=>bis.u>achse+f.breite/2 && bis.y>f.bruestung+f.hoehe));
});

test('Saum schützt Tritt und Einbauten, Farn und Horste bleiben vor der Wand',()=>{
  const frei = freierHaussaum([l]);
  assert(frei(...l.welt(b.tuer.x,w+b.tuer.tritt)));
  assert(frei(...l.welt(1,w+b.spiel.saum.breiteM)));
  assert(!frei(...l.welt(b.tuer.x,w+b.laube.tiefe+1)));
  for (const art of ['farn','gras'] as const) {
    const plan = saumplan(l,art);
    assert.deepEqual(plan,saumplan(l,art));
    assert.equal(plan.length,b.spiel.saum[art]);
    for (const {u,v,radius} of plan) {
      assert(Math.abs(u-b.tuer.x)>=b.tuer.breite+radius);
      assert(v>w+radius);
      assert(l.teile.every(t=>u<=t.x0-radius || u>=t.x1+radius || v>=t.z1+radius));
    }
  }
  const farne = hausfarne(l,feld);
  assert.equal(farne.length,b.spiel.saum.farn);
  for (const {art,variante,position:[x,y,z]} of farne) {
    assert(art==='farn' && variante===1);
    assert.equal(y,hoeheAufFlaeche(feld,x,z));
  }
});

test('Kies in Weltmetern, Grasfüße auf dem Boden, Schalter und Dreieckkosten',t=>{
  t.mock.method(THREE.ImageLoader.prototype,'load',(_url:string,fertig:(bild:unknown)=>void)=>{
    queueMicrotask(()=>fertig({width:1024,height:1024}));
  });
  const auflage = (x:number,y:number,z:number)=>assert(Math.abs(y-hoeheAufFlaeche(feld,x,z))<1e-5);
  for (const [pflanzen,gras,zahl] of [[true,true,4],[true,false,3],[false,false,1]] as const) {
    const s = haussaum(l,feld,{value:0},new THREE.Vector2(0,1),()=>{},m=>m.clone(),gras,pflanzen);
    t.after(()=>s.entsorge());
    const netze = s.gruppe.children as THREE.Mesh[];
    assert.equal(netze.length,zahl);
    const kies = netze[0].geometry, p = kies.getAttribute('position'), uv = kies.getAttribute('uv');
    for (let i=0;i<p.count;i++) {
      const x = p.getX(i), z = p.getZ(i), [u,v] = l.lokal(x,z);
      auflage(x,p.getY(i),z);
      assert(Math.abs(u-uv.getX(i)*2)<1e-5 && Math.abs(v-w+uv.getY(i)*2)<1e-5);
      assert(kies.getAttribute('normal').getY(i)>.98);
    }
    if (gras) {
      const horste = netze[3] as THREE.InstancedMesh, m = new THREE.Matrix4();
      assert.equal(horste.count,2*b.spiel.saum.gras);
      for (let i=0;i<horste.count;i++) {
        horste.getMatrixAt(i,m);
        auflage(m.elements[12],m.elements[13],m.elements[14]);
      }
    }
    const kosten = netze.reduce((n,m)=>n+m.geometry.index!.count/3*(m instanceof THREE.InstancedMesh ? m.count : 1),0);
    // Setzung für den separaten Saum ohne D229-Weltpuffer.
    assert(kosten<=2200);
  }
});
