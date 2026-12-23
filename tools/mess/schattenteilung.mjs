/** Isolierte PCF-Probe auf dem Produktionsbuild, ohne Eingriff in den Spielrenderer.
 * node tools/mess/schattenteilung.mjs <neuer-ordner> <port> <stand|sprint> <basis|cache>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { playwright } from './pw.mjs';
import { bildzeiten } from './bildzeiten.mjs';

const [ausgabe, port, gang, modus] = process.argv.slice(2);
if (!ausgabe || !/^\d+$/.test(port) || !['stand', 'sprint'].includes(gang) || !['basis', 'cache'].includes(modus))
  throw Error('Ausgabeordner, Port, stand/sprint und basis/cache angeben.');
mkdirSync(ausgabe);
const { chromium } = await playwright();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  const seite = await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const fehler = [];
  seite.on('pageerror', e => fehler.push(e.message));
  seite.on('console', m => { if(m.type()==='error') fehler.push(m.text()); });
  await seite.goto('http://127.0.0.1:' + port + '/?ziel=stauwehr&absetzen=1045,885,304&zeit=.26&kontur=0');
  await seite.waitForFunction(()=>window.__szene && document.body.textContent.includes('Ladezeit'), null, {timeout:150000});
  await seite.waitForTimeout(15000);
  await seite.evaluate(modus => {
    const szene = window.__szene;
    let wurzel;
    szene.traverse(o => { if(o.__r3f?.root) wurzel=o.__r3f.root; });
    const zustand = wurzel.getState(), r = zustand.gl, gl = r.getContext(), sm = r.shadowMap;
    const original = sm.render, direkt = r.renderBufferDirect, leeren = r.clear;
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const zeit = [], offen = [], stat = {bilder:0, treffer:0, aufbau:0, rueckfall:0, bauten:0, holz:0, dynamisch:0};
    let aktiv = false, pass = '', sonne, zuletzt, gueltig, karte, vorbereitet, pruefart, pruefungAngefordert=false;
    // Gebackene, undurchsichtige Einzelnetze. Blattkarten, Haut, Instanzen und eigene
    // Tiefenshader behalten ihren normalen Schattenpfad.
    function art(o) {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.customDepthMaterial || o.morphTargetInfluences?.length) return '';
      const m=o.material;
      if (!m || Array.isArray(m) || m.transparent || m.alphaTest || m.displacementMap || m.clipShadows) return '';
      if (/^WaldHolz-Schattentiefe(?:-Feld\d+)?$/.test(o.name)) return 'holz';
      if (/^(Wehr(?:_Kern)?|Steg|Sturzstamm|Weide[1-5]_Holz|Geroell)$/.test(o.name)) return 'bauten';
      return '';
    }
    function schluessel(licht, kamera) {
      const s=licht.shadow;
      s.updateMatrices(licht,kamera);
      // Nur die optionale Instanzüberschreibung aus begrenzeSonnenwerfer bezieht
      // das Hauptbild in die Schattengeometrie ein. TAA allein entwertet keine Sonnenkarte.
      const teile=[s.map.uuid,s.map.width,s.map.height,s.camera.layers.mask,kamera.layers.mask,
        ...s.camera.matrixWorldInverse.elements,...s.camera.projectionMatrix.elements,
        s.radius,s.normalBias];
      const frustum=s.getFrustum();
      if(Object.hasOwn(frustum,'intersectsBox') || Object.hasOwn(frustum,'intersectsSphere'))
        teile.push(...kamera.projectionMatrix.elements,...kamera.matrixWorldInverse.elements);
      szene.traverseVisible(o=>{
        if (!o.castShadow || !art(o)) return;
        const g=o.geometry, m=o.material, pos=g.attributes.position;
        teile.push(o.id,g.id,g.index?.id,g.index?.version,g.index?.count,pos?.id,pos?.version,
          g.drawRange.start,g.drawRange.count,m.id,m.version,m.visible,m.side,m.shadowSide,o.layers.mask,...o.matrixWorld.elements);
      });
      return teile.join(',');
    }
    function kopiereTiefe(von, nach) {
      const leser=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), schreiber=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,r.properties.get(von).__webglFramebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,r.properties.get(nach).__webglFramebuffer);
      gl.blitFramebuffer(0,0,von.width,von.height,0,0,nach.width,nach.height,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,leser);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,schreiber);
    }
    r.clear=function(...args) {
      const ergebnis = leeren.apply(this,args);
      if(pass==='dynamisch' && r.getRenderTarget()===sonne.shadow.map) kopiereTiefe(karte,sonne.shadow.map);
      return ergebnis;
    };
    r.renderBufferDirect=function(k,s,g,m,o,gruppe) {
      if(!pass) return direkt.call(this,k,s,g,m,o,gruppe);
      const klasse=art(o);
      if ((pass==='starr' && !klasse) || (pass==='dynamisch' && klasse)) return;
      if(aktiv) stat[klasse || 'dynamisch']++;
      return direkt.call(this,k,s,g,m,o,gruppe);
    };
    function zeichne(artPass, argumente) {
      pass=artPass;
      try { original.apply(sm,argumente); } finally { pass=''; }
    }
    function teile(argumente, neu) {
      const s=sonne.shadow, ziel=s.map;
      if (!karte || karte.width!==ziel.width || karte.height!==ziel.height) {
        karte?.dispose(); karte=ziel.clone(); neu=true;
      }
      if (neu) {
        try { s.map=karte; zeichne('starr',argumente); }
        finally { s.map=ziel; }
      }
      zeichne('dynamisch',argumente);
    }
    sm.render=function(...args) {
      if(!sm.enabled || (!sm.autoUpdate && !sm.needsUpdate) || args[0].length!==1 ||
          !args[0][0].isDirectionalLight || !args[0][0].shadow.map?.depthTexture || args[1]!==szene)
        return original.apply(sm,args);
      sonne=args[0][0];
      if(pruefungAngefordert){
        pruefungAngefordert=false;
        const s=sonne.shadow,ziel=s.map,referenz=ziel.clone();
        const id=schluessel(sonne,args[2]);
        try{
          s.map=referenz;zeichne('voll',args);s.map=ziel;
          if(karte && id===gueltig) {
            pruefart='Treffer aus dem Spielbetrieb';
          } else {
            teile(args,true);gueltig=id;
            pruefart='Aufbau und erneute Verwendung bei identischer Sonnenkamera';
          }
          teile(args,false);vorbereitet=[referenz,ziel];
        } finally{s.map=ziel;}
        return;
      }
      const hatIntervall=aktiv && ext;
      let abfrage;
      if(hatIntervall) {
        if(gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          for(const q of offen)gl.deleteQuery(q);
          offen.length=0;
        }
        while(offen.length && gl.getQueryParameter(offen[0],gl.QUERY_RESULT_AVAILABLE)){
          const q=offen.shift(); zeit.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);
        }
        if(stat.bilder%8===0 && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
          abfrage=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,abfrage);
        }
      }
      if(aktiv) stat.bilder++;
      try {
        if(modus==='basis') return zeichne('voll',args);
        const id=schluessel(sonne,args[2]);
        if(id===gueltig && karte) {
          if(aktiv)stat.treffer++;
          teile(args,false);
        } else if(id===zuletzt) {
          if(aktiv)stat.aufbau++;
          teile(args,true);gueltig=id;
        } else {
          if(aktiv)stat.rueckfall++;
          zeichne('voll',args);
        }
        zuletzt=id;
      } finally {
        if(abfrage){ gl.endQuery(ext.TIME_ELAPSED_EXT);offen.push(abfrage); }
      }
    };
    window.__schattentest={
      start(){ aktiv=true; },
      stopp(){ aktiv=false; return {stat,schattenGpuMs:zeit}; },
      pruefe(){
        pruefungAngefordert=true;
        r.render(szene,zustand.camera);
        if(!vorbereitet)throw Error('Kein PCF-Sonnenpass zur Gegenprüfung');
      },
      get material(){return vorbereitet;},
      get starr(){return karte;},
      get pruefart(){return pruefart;},
      gl:r,
    };
  },modus);
  await seite.waitForTimeout(1500);
  await seite.evaluate(()=>window.__schattentest.start());
  if(gang==='sprint') { await seite.keyboard.down('Shift'); await seite.keyboard.down('w'); }
  const zeiten=await seite.evaluate(async()=>{
    const t=[];const anfang=performance.now();
    do { t.push(await new Promise(ok=>requestAnimationFrame(ok))); } while(performance.now()-anfang<12000);
    return t.slice(1).map((v,i)=>v-t[i]);
  });
  if(gang==='sprint'){ await seite.keyboard.up('w');await seite.keyboard.up('Shift'); }
  const bericht=await seite.evaluate(()=>window.__schattentest.stopp());
  await seite.screenshot({path:ausgabe+'/ende.png',style:'* {visibility:hidden !important} canvas {visibility:visible !important}'});
  writeFileSync(ausgabe+'/zeit.json',JSON.stringify({gang,modus,...bildzeiten(zeiten),...bericht,fehler},null,2));
  const tiefen=await seite.evaluate(vergleicheTiefe);
  writeFileSync(ausgabe+'/bericht.json',JSON.stringify({gang,modus,...bildzeiten(zeiten),...bericht,tiefen,fehler},null,2));
  console.log(gang,modus,bildzeiten(zeiten).fps,bericht.stat,tiefen);
  if(fehler.length || tiefen.abweichend!==0 || !bericht.stat.bilder || !bericht.stat.dynamisch || !tiefen.starrBelegt)process.exitCode=1;
}finally{await browser.close();}

/** Außerhalb der Zeitmessung dieselbe Szene im selben JS-Aufruf zweimal rendern. Eine
 * RGBA32UI-Ausgabe zählt alle ungleichen D24-Texel, einschließlich des freien Hintergrunds. */
function vergleicheTiefe(){
  const probe=window.__schattentest;
  probe.pruefe();
  const [a,b]=probe.material, r=probe.gl, gl=r.getContext();
  const vorher=r.getRenderTarget(), seite=r.getActiveCubeFace(), mip=r.getActiveMipmapLevel();
  const block=16,w=Math.ceil(a.width/block),h=Math.ceil(a.height/block);
  const sampler=gl.createSampler();
  gl.samplerParameteri(sampler,gl.TEXTURE_COMPARE_MODE,gl.NONE);
  gl.samplerParameteri(sampler,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.samplerParameteri(sampler,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  function shader(typ,code){
    const s=gl.createShader(typ);gl.shaderSource(s,code);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
  }
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,`#version 300 es
  void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0.,1.);}`));
  gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;precision highp int;uniform highp sampler2D a,b,c;
  layout(location=0) out uvec4 wert;
  void main(){ivec2 u=ivec2(gl_FragCoord.xy)*16;wert=uvec4(0);for(int j=0;j<16;j++)for(int i=0;i<16;i++){
    ivec2 k=u+ivec2(i,j);if(any(greaterThanEqual(k,textureSize(a,0))))continue;
    wert.x+=uint(texelFetch(a,k,0).r!=texelFetch(b,k,0).r);wert.y+=uint(texelFetch(c,k,0).r<1.);}}`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const fb=gl.createFramebuffer(), aus=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,aus);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32UI,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,aus,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Prüfziel unvollständig');
  gl.useProgram(p);
  [a,b,probe.starr].forEach((rt,i)=>{
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,r.properties.get(rt.depthTexture).__webglTexture);
    gl.bindSampler(i,sampler);gl.uniform1i(gl.getUniformLocation(p,['a','b','c'][i]),i);
  });
  gl.bindVertexArray(null);gl.viewport(0,0,w,h);gl.colorMask(true,true,true,true);
  for(const zustand of [gl.CULL_FACE,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.SCISSOR_TEST,gl.BLEND,gl.RASTERIZER_DISCARD])gl.disable(zustand);
  gl.drawArrays(gl.TRIANGLES,0,3);
  const daten=new Uint32Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA_INTEGER,gl.UNSIGNED_INT,daten);
  if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL-Fehler beim Tiefenvergleich');
  let abweichend=0,starrBelegt=0;
  for(let i=0;i<daten.length;i+=4){abweichend+=daten[i];starrBelegt+=daten[i+1];}
  for(let i=0;i<3;i++)gl.bindSampler(i,null);
  gl.deleteSampler(sampler);gl.deleteTexture(aus);gl.deleteFramebuffer(fb);gl.deleteProgram(p);
  r.resetState();r.setRenderTarget(vorher,seite,mip);
  a.dispose();
  return {pruefart:probe.pruefart,breite:a.width,hoehe:a.height,abweichend,starrBelegt};
}
