/** D1724 · Materialanschluss und Kronendecke. Kein Bild- oder Laufzeitvergleich. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import { Color, ImageLoader, ShaderLib, Texture, type Material, type WebGLRenderer } from 'three';
import plan from '../content/wildwuchs.json';
import { baueWindMaterial, rindenFarbe } from '../src/world/windmaterial.js';
import { wildstreuMaterial } from '../src/world/wildfarbe.js';
import { baueBrachensaum } from '../src/world/brachensaum.js';
import { baumRaster, streuDeckung, streuMatrizen, streuMatrizenSchritte } from '../src/world/streukarten.js';
import { baumdatei } from '../src/world/wildmodell.js';
import { weltKronenform } from '../src/world/baum.js';
import { BAUM_UEBERBLEND, impostorMaterial } from '../src/world/impostor.js';

function shader(m:Material) {
  const stand = {...ShaderLib.standard, uniforms:{}};
  m.onBeforeCompile(stand as Parameters<Material['onBeforeCompile']>[0], {} as WebGLRenderer);
  return stand;
}

test('Birkenkennung umfasst genau das Holz, auch im Mittelnetz', async () => {
  for (const art of ['moorbirke','jungmoorbirke'] as const) for (const stufe of ['nah','mittel'] as const) {
    const datei = baumdatei(art,stufe).datei;
    const paket = await new NodeIO().read('public/props/'+datei+'.glb');
    let holz = 0, laub = 0;
    for (const g of paket.getRoot().listMeshes()[0].listPrimitives()) {
      const farbe = g.getAttribute('COLOR_0')!, uv = g.getAttribute('TEXCOORD_0')!;
      for (let i=0; i<farbe.getCount(); i++) {
        const stamm = farbe.getElement(i,[])[3]<.5;
        assert.equal(uv.getElement(i,[])[0]<-.5, stamm);
        if (stamm) holz++; else laub++;
      }
    }
    assert(holz && laub);
  }
});

test('Nur Birken wechseln die Grundfarbe, Licht, Schatten, Relief und Blattdurchlass bleiben', () => {
  const baum = (wildbirke:boolean) => baueWindMaterial({
    amplitude:.55, randFarbe:new Color(), randStaerke:0, rinde:'buche', triebkarte:new Texture(),
    durchlass:.45, loecher:.42, wildbirke,
  });
  const vorher = baum(false), nachher = baum(true);
  const normal = shader(vorher.material), wild = shader(nachher.material);
  assert.notEqual(vorher.material.customProgramCacheKey(), nachher.material.customProgramCacheKey());
  assert.equal(wild.vertexShader,normal.vertexShader);
  assert.equal(shader(nachher.tiefe!).fragmentShader,shader(vorher.tiefe!).fragmentShader);
  assert.match(wild.fragmentShader,/float schwarz = 1.-smoothstep/);
  assert.doesNotMatch(normal.fragmentShader,/float schwarz = 1.-smoothstep/);
  const danach = (text:string) => text.slice(text.indexOf('if (holzNah > 0.)'));
  assert.equal(danach(wild.fragmentShader),danach(normal.fragmentShader));
  const {borke,grau,kork} = plan.farbe3;
  for (let i=0; i<3; i++) assert(0<borke[i] && borke[i]<grau[i] && grau[i]<kork[i] && kork[i]<.5);
});

test('D1732 · Sparsame Rinde liest fern eine Karte, nah dieselben vier, und ist ohne Schalter aus', () => {
  const alt = rindenFarbe(false,false), spar = rindenFarbe(false,true), karten = /texture(Grad|Lod)\(/g;
  assert.equal(rindenFarbe(false),alt);
  assert.equal(alt.match(karten)!.length,4);
  const [nah,fern] = spar.slice(spar.indexOf('if (rFern < 1.)')).split('} else {');
  assert.equal(nah.match(karten)!.length,4);
  assert.equal(fern.slice(0,fern.indexOf('float rHoehe')).match(karten)!.length,1);
  // Moos, Poren und Relief danach bleiben Zeichen für Zeichen gleich.
  const danach = (t:string) => t.slice(t.indexOf('float rHoehe'));
  assert.equal(danach(spar),danach(alt));
});

test('Junge und alte Fernbirken korrigieren beide Ansichten vor der Mischung, auch im Altbestand', async t => {
  t.mock.method(ImageLoader.prototype,'load',()=>({}));
  for (const art of ['moorbirke','jungmoorbirke'] as const) {
    const b = baumdatei(art,'fern'), r = b.impostor!;
    const {data,info} = await sharp(`public/material/${b.datei}-farbe.webp`).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const [breite,hoehe] = r.zelle;
    // Schaft unter dem ersten Ast laut tools/baumbau.py. Auch nach WebP
    // muss der SCREEN-Sockel die Rinde vom blauen Anteil des Laubs trennen.
    const y = Math.floor(hoehe*(1-(.10*b.hoehe-r.unten)/r.hoehe));
    for (let i=0;i<r.ansichten;i++) {
      let erkannt = false;
      for (let x=0;x<breite;x++) {
        const k = (y*info.width+i*breite+x)*4;
        const blau = ((data[k+2]/255+.055)/1.055)**2.4;
        if (data[k+3]>245 && blau>=.68*.52) erkannt = true;
      }
      assert(erkannt,`${b.datei} Schaft ${i}`);
    }
    for (const form of [undefined,weltKronenform(b.art,b.hoehe,b.variante)]) {
      const standard = impostorMaterial(b.datei,r,BAUM_UEBERBLEND,form);
      const birke = impostorMaterial(b.datei,r,BAUM_UEBERBLEND,form,true);
      assert.notEqual(standard.customProgramCacheKey(),birke.customProgramCacheKey());
      assert.doesNotMatch(shader(standard).fragmentShader,/birkenAtlas/);
      const {vertexShader,fragmentShader} = shader(birke);
      assert.match(vertexShader,/vBirkenHoehe = transformed.y \* impHoehe/);
      assert.match(fragmentShader,/impA.rgb = birkenAtlas\(impA.rgb\);\s+impB.rgb = birkenAtlas\(impB.rgb\);\s+vec4 impF = mix/);
      assert.match(fragmentShader,/smoothstep\(\.08, sockel.b, farbe.b\)/);
      for (const farbe of [plan.farbe3.grau,plan.farbe3.kork,plan.farbe3.borke])
        assert(fragmentShader.includes(`vec3(${farbe.map(k=>k.toFixed(4)).join(',')})`));
    }
  }
});

test('Streu behält den Atlas und löst seine Deckung vor dem Alpha-Test auf', t => {
  t.mock.method(ImageLoader.prototype,'load',()=>({}));
  const m = wildstreuMaterial();
  assert(m.map && m.normalMap);
  const {vertexShader,fragmentShader} = shader(m);
  assert.match(vertexShader,/vStreuSaat = fract\(dot\(instanceMatrix/);
  assert.match(fragmentShader,/diffuseColor.a \*= 1.-rand[^;]+;\s+#include <alphatest_fragment>/);
  assert.match(fragmentShader,/diffuseColor.rgb = max\(diffuseColor.rgb,[^;]+;[\s\S]*float laubwert[\s\S]*#include <lights_physical_fragment>/);
});

test('Dichte Kronendecke, ortsfest unregelmäßiger Rand, Wiese außerhalb frei', () => {
  const frei = () => false;
  const brache = baueBrachensaum([],{wechsel:frei,hauptweg:frei,gesperrt:frei},{wasserTiefe:()=>0},()=>0);
  const raster = baumRaster([{x:0,z:0,nadel:false,krone:5}]);
  raster.brache = brache;
  const ring = Array.from({length:64},(_,i) => {
    const x=5*Math.sin(i), z=5*Math.cos(i);
    assert.equal(streuDeckung(-1,x,z,brache),1);
    assert.equal(streuDeckung(1,x,z,brache),0);
    assert.equal(streuDeckung(0,x,z),.5);
    return streuDeckung(0,x,z,brache);
  });
  assert(Math.max(...ring)-Math.min(...ring)>.3);
  const karten = () => streuMatrizen(0,0,9,()=>0,()=>'wiese',raster);
  const a = karten();
  let proben = 0;
  const lauf = streuMatrizenSchritte(0,0,9,()=>0,()=>{proben++; return 'wiese';},raster);
  let schritt;
  do {
    proben = 0;
    schritt = lauf.next();
    assert(proben<=16);
  } while (!schritt.done);
  assert.deepEqual(schritt.value,a);
  const r = a.flat().map(m=>Math.hypot(m.elements[12],m.elements[14]));
  const kern = r.filter(d=>d<4).length/(16*Math.PI);
  const rand = r.filter(d=>d>=4).length/((36-16)*Math.PI);
  assert(kern>4 && kern>rand && rand>0 && Math.max(...r)<6);
});
