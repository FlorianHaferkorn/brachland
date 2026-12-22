/** D567. Gleicher Weg wie im Ortsfilm, mit echter Uhr und ohne Aufnahmen.
 * node tools/mess/ortsleistung.mjs <neuer Ordner> <Port> [Orte...]
 * GANG=1 prüft stattdessen den spielbaren Start mit gedrückter W-Taste.
 * SICHTPROBE=1 mit GANG=1 prüft vier Bilder am Wehr auf leere Zeichenaufrufe.
 * PROGRAMME=1 protokolliert Zusatzarbeit und meldet das Verknüpfen im
 * Wehrgang als Rückfall. Prüft dabei auch den ersten Fund in beiden
 * Speicherfassungen. Diese Messung getrennt vom Bildratenlauf halten. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tsImport } from 'tsx/esm/api';
import { playwright } from './pw.mjs';
import { bildzeiten } from './bildzeiten.mjs';
import { bachblicke, bachadresse } from './bachblicke.mjs';

const [ziel, port, ...orte] = process.argv.slice(2);
if (!ziel || !/^\d+$/.test(port)) throw Error('Ausgabe und Port fehlen');
const { waehleZielort } = await tsImport('../../src/spiel/zielort.ts', import.meta.url);
const gang = process.env.GANG === '1';
const sichtprobe = process.env.SICHTPROBE === '1';
if (sichtprobe && (!gang || orte.length!==1 || orte[0]!=='stauwehr' || process.env.PROGRAMME==='1'))
  throw Error('Sichtprobe getrennt mit GANG=1 und stauwehr ausführen');
const { chromium } = await playwright();
mkdirSync(ziel);
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
try {
  for (const id of orte.length ? orte : ['stauwehr','milbinger','hof708','hochrunst','fahlmoos']) {
    const bach = bachblicke[id];
    if (bach && gang) throw Error('Freie Bachkameras haben keinen Gehweg');
    const suche = bach ? bachadresse(id) : '?ziel='+id+'&zeit=.26&ortlicht=1'+(gang?'':'&zielkamera=1');
    const { parameter, ort } = waehleZielort(suche);
    if (!ort && !bach) throw Error(id);
    const punkt = parameter.get('kamera')?.split(',').map(Number);
    const fov = Number(parameter.get('fov'));
    const url = 'http://127.0.0.1:'+port+'/'+suche;
    const seite = await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const fehler = [], anfragen = [];
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('console', m => { if (m.type()==='error'|| /INVALID_|too many|ortslicht/i.test(m.text())) fehler.push(m.text()); });
    seite.on('response', r => { if (new URL(r.url()).pathname.startsWith('/ortlicht/')) anfragen.push([r.url(),r.status()]); });
    await seite.goto(url, {waitUntil:'domcontentloaded'});
    await seite.waitForFunction(()=>window.__szene && document.body.textContent.includes('Ladezeit'), null, {timeout:150000});
    await seite.waitForTimeout(7500);
    if (fehler.length) throw Error(fehler.join('\n'));
    if (process.env.PROGRAMME==='1') await seite.evaluate(()=>{
      let wurzel;
      window.__szene.traverse(o=>{wurzel ??= o.__r3f?.root;});
      const r=wurzel.getState().gl, gl=r.getContext();
      const spur = window.__programmspur = [];
      // D571. CPU-Zeit am Renderthread samt möglicher Wartezeit auf
      // Metal. Die GPU selbst wird separat mit kronenzeit.mjs gemessen.
      const s=wurzel.getState();
      const pass=s.internal.subscribers.find(e=>e.priority===1);
      // D573. Nur im Diagnoselauf. Die Referenz bleibt bei React, so werden
      // auch nach einem neuen Render die aktuellen Funktionen ausgeführt.
      for (const [i,eintrag] of s.internal.subscribers.entries()) {
        const ref=eintrag.ref;
        let aufruf=ref.current;
        function messen(...args) {
          const t=performance.now();
          const wert=aufruf(...args);
          const ms=performance.now()-t;
          if(ms>1) spur.push([t,'Schritt',i,ms,eintrag.priority,String(aufruf).slice(0,125)]);
          return wert;
        }
        Object.defineProperty(ref,'current',{configurable:true,get:()=>messen,set:f=>{aufruf=f;}});
      }
      for (const name of ['bufferData','bufferSubData','texImage2D','texSubImage2D','getBufferSubData','readPixels']) {
        const alt=gl[name];
        gl[name]=function(...args) {
          const t=performance.now();
          const wert=alt.apply(this,args);
          const ms=performance.now()-t;
          if(ms>.5) spur.push([t,'Übertragung',name,ms,args.find(a=>a?.byteLength)?.byteLength]);
          return wert;
        };
      }
      const marke=(rang,name)=>s.internal.subscribe({current:()=>{
        const p=s.camera.position;
        const figur=window.__gangPosition;
        if (figur && name==='Anfang') spur.push([performance.now(),name,p.x,p.z,figur.x,figur.y,figur.z]);
        else spur.push([performance.now(),name,p.x,p.z]);
      }},rang,pass.store);
      // Nur im isolierten Diagnosebrowser. Fundtext und Speichervorgang
      // zeitlich zuordnen, ohne Inhalte oder Schlüssel aufzuzeichnen.
      const speichern=IDBObjectStore.prototype.put;
      let folge=0;
      IDBObjectStore.prototype.put=function(...args) {
        const nr=++folge, anfang=performance.now();
        const auftrag=speichern.apply(this,args);
        spur.push([anfang,'Speicherauftrag',nr,performance.now()-anfang]);
        this.transaction.addEventListener('complete',()=>spur.push([performance.now(),'Gespeichert',nr]),{once:true});
        this.transaction.addEventListener('abort',()=>spur.push([performance.now(),'Abbruch',nr]),{once:true});
        return auftrag;
      };
      marke(-2000,'Anfang');
      marke(.49,'vor Spiegel');
      marke(.51,'nach Spiegel');
      marke(.99,'vor Hauptbild');
      marke(2,'Ende');
      const verknuepfen=gl.linkProgram;
      gl.linkProgram=function(...args){
        spur.push([performance.now(),'linkProgram']);
        return verknuepfen.apply(this,args);
      };
      const zeichnen = r.renderBufferDirect, benutzt = new Set();
      r.renderBufferDirect=function(kamera,szene,geo,mat,o) {
        const name = o.name;
        if(!benutzt.has(mat)) {
          benutzt.add(mat);
          spur.push([performance.now(),'erster Aufruf',name,mat.customProgramCacheKey().slice(0,55),o.count]);
        }
        const t=performance.now();
        const wert = zeichnen.apply(this,arguments);
        if(performance.now()-t>3) spur.push([t,'zeichnen',name,performance.now()-t]);
        return wert;
      };
      new PerformanceObserver(e=>{
        for(const v of e.getEntries()) spur.push([v.startTime,'lange Aufgabe',v.duration]);
      }).observe({type:'longtask'});
    });
    if (sichtprobe) await seite.evaluate(()=>{
      // Vier einzelne Spielbilder. ANY_SAMPLES_PASSED erfasst auch Ausschuss
      // durch Tiefentest, Clip-Ebene und Alpha. Kein Verdeckungsbeweis für
      // einen späteren Blick. Die Abfragen steuern niemals den Spielrenderer.
      const szene=window.__szene;
      let wurzel;
      szene.traverse(o=>{wurzel ??= o.__r3f?.root;});
      const s=wurzel.getState(), r=s.gl, gl=r.getContext();
      const pass=s.internal.subscribers.find(e=>e.priority===1);
      const anfang=performance.now(), zeitpunkte=[250,3000,5850,8700], proben=[], offen=[];
      let bild;
      const abmelden=s.internal.subscribe({current:()=>{
        const ms=performance.now()-anfang;
        bild=undefined;
        if (ms>=zeitpunkte[proben.length]) {
          bild={ms,x:s.camera.position.x,z:s.camera.position.z,durchgaenge:{}};
          proben.push(bild);
        }
      }},-1999,pass.store);
      const zeichne=r.renderBufferDirect;
      r.renderBufferDirect=function(kamera,welt,geo,material,objekt) {
        // WebGLShadowMap reicht die Tiefenmaterialien ohne Szene ein.
        if (!bild || (welt!==szene && !(welt===null && kamera.isOrthographicCamera))) return zeichne.apply(this,arguments);
        const name=kamera===s.camera?'Hauptbild':kamera.isOrthographicCamera?'Schatten':'Spiegel';
        const gruppe=bild.durchgaenge[name] ??= {aufrufe:0,dreiecke:0,leer:0,leereDreiecke:0,quellen:{}};
        if (name==='Spiegel') gruppe.fenster ??= r.getRenderTarget()?.scissor.toArray();
        const q=gl.createQuery();
        if (!q) throw Error('Keine Sichtabfrage verfügbar');
        const info=r.info.render, davor=info.triangles, anzahl=info.calls;
        gl.beginQuery(gl.ANY_SAMPLES_PASSED,q);
        try { return zeichne.apply(this,arguments); }
        finally {
          gl.endQuery(gl.ANY_SAMPLES_PASSED);
          const n=info.triangles-davor;
          if (info.calls===anzahl || n<=0) gl.deleteQuery(q);
          else {
            const quelle=geo.hasAttribute('aKarte')?'Blattkarten':objekt.name || objekt.parent?.name || material.type;
            gruppe.aufrufe++;
            gruppe.dreiecke+=n;
            offen.push({q,n,gruppe,quelle});
          }
        }
      };
      window.__sichtErgebnis=()=>{
        abmelden();
        r.renderBufferDirect=zeichne;
        for (const {q,n,gruppe,quelle} of offen) {
          if (!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) throw Error('Sichtabfrage noch offen');
          if (!gl.getQueryParameter(q,gl.QUERY_RESULT)) {
            gruppe.leer++;
            gruppe.leereDreiecke+=n;
            gruppe.quellen[quelle]=(gruppe.quellen[quelle]??0)+n;
          }
          gl.deleteQuery(q);
        }
        if (proben.length!==zeitpunkte.length || proben.some(p=>Object.keys(p.durchgaenge).length!==3))
          throw Error('Sichtprobe unvollständig');
        return proben;
      };
    });
    if (gang) {
      await seite.evaluate(([x,z])=>{
        const figuren=window.__szene.children.filter(o=>o.type==='Object3D' && Math.hypot(o.position.x-x,o.position.z-z)<.8);
        if (figuren.length!==1) throw Error('Startfigur nicht eindeutig');
        window.__gangPosition=figuren[0].position;
      },ort.laufzeit.start);
      await seite.keyboard.down('w');
    }
    const daten = await seite.evaluate(async ({punkt,fov})=>{
      let wurzel;
      window.__szene.traverse(o=>{wurzel ??= o.__r3f?.root;});
      const s = wurzel.getState(), k=s.camera, gl=s.gl;
      const {width,height}=gl.domElement;
      const pass=s.internal.subscribers.find(e=>e.priority===1);
      const [x,y,z,a,b,c] = punkt ?? [];
      const dx=a-x, dz=c-z, d=Math.hypot(dx,dz);
      const start=k.position.toArray();
      const pos=window.__gangPosition;
      let meter=0, altX=pos?.x, altZ=pos?.z;
      const bilder=[];
      const kontext=gl.getContext();
      const ext=kontext.getExtension('WEBGL_debug_renderer_info');
      const gpu=ext && kontext.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      await new Promise(fertig=>{
        let anfang;
        s.internal.subscribe({current:()=>{
          const jetzt=performance.now();
          anfang ??= jetzt+(punkt?1000:0);
          const t=Math.max(0,jetzt-anfang);
          if(punkt) {
            const u=(.5-Math.abs(t/3000-1))*Math.min(2.4,.21*d)/d;
            k.position.set(x-u*dz,y,z+u*dx);
            k.lookAt(a,b,c);
            k.fov=fov;
            k.updateProjectionMatrix();
            k.updateMatrixWorld(true);
          }
          if(pos) {
            meter+=Math.hypot(pos.x-altX,pos.z-altZ);
            altX=pos.x; altZ=pos.z;
          }
          if(jetzt>=anfang) bilder.push([jetzt,gl.info.render.calls,gl.info.render.triangles]);
          if(t>=(punkt?6000:10000)) fertig();
        }},.5,pass.store);
      });
      return {width,height,gpu,start,ende:k.position.toArray(),bilder,meter,programme:window.__programmspur};
    }, {punkt,fov});
    if (gang) await seite.keyboard.up('w');
    if (fehler.length) throw Error(fehler.join('\n'));
    if(gang && daten.meter<1) throw Error('Kein messbarer Gang in '+id);
    if (sichtprobe) {
      const proben=await seite.evaluate(()=>window.__sichtErgebnis());
      writeFileSync(join(ziel,'sicht.json'),JSON.stringify({url,gpu:daten.gpu,proben},null,2),{flag:'wx'});
      await seite.close();
      continue;
    }
    const intervalle=daten.bilder.slice(1).map(([t],i)=>t-daten.bilder[i][0]);
    const werte=bildzeiten(intervalle);
    if (gang && id==='stauwehr' && daten.programme) {
      // Nach Ende der Messung aus einer zweiten Verbindung zurücklesen.
      // Jede Probe läuft in einem frischen, isolierten Browserkontext.
      daten.fund=await seite.evaluate(async()=>{
        const fertig=anfrage=>new Promise((resolve,reject)=>{
          anfrage.onsuccess=()=>resolve(anfrage.result);
          anfrage.onerror=()=>reject(anfrage.error);
        });
        const db=await fertig(indexedDB.open('brachland'));
        try {
          const fach=db.transaction('spielstand','readonly').objectStore('spielstand');
          return await Promise.all(['aktuell','rast'].map(async name=>{
            const stand=await fertig(fach.get('platz-1/'+name));
            return stand?.spiel?.fragmente?.filter(id=>id==='stauwehr').length===1;
          }));
        } finally { db.close(); }
      });
      if (!daten.fund.every(Boolean)) throw Error('Fund fehlt im aktuellen Stand oder der ersten Rast');
    }
    const mittel=i=>Math.round(daten.bilder.reduce((s,b)=>s+b[i],0)/daten.bilder.length);
    console.log(id,daten.width,daten.height,werte.fps.toFixed(2),werte.p95Ms.toFixed(1),werte.maxMs.toFixed(1),werte.ueber25ms,werte.ueber50ms,mittel(1),mittel(2),anfragen.length,daten.meter.toFixed(1));
    writeFileSync(join(ziel,id+'.json'),JSON.stringify({url,anfragen,werte,...daten}),{flag:'wx'});
    if (gang && id==='stauwehr' && daten.programme) {
      const neu = daten.programme.filter(([t,art])=>art==='linkProgram' && t>=daten.bilder[0][0]);
      if (neu.length) throw Error(neu.length+' neue Shaderprogramme während des Wehrgangs');
    }
    await seite.close();
  }
} finally { await browser.close(); }
