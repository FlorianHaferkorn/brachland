import {deepStrictEqual} from 'node:assert/strict'
import {playwright} from './pw.mjs'
import {mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import {preview} from 'vite'
// Dieselbe Bahn, Wartezeiten und Auflösung wie Leitung16, Prüfung 310.
const [bau,ord,satz,vergleich]=process.argv.slice(2)
const deckung=satz==='blattdeckung326'
const gruppen=satz==='efeudach375'||satz==='laubgruppen336'||satz==='trieblage348'||satz==='efeupolster359'
const karte=gruppen || deckung || satz==='blattkarte312'
if(karte && !vergleich)throw Error('Vergleichsordner fehlt')
if(!karte && satz!=='laubinseln307-neu')throw Error('Falscher Datensatz')
if(process.env.M1_SPERRE!=='1' || !existsSync(bau+'/index.html') || !ord || existsSync(ord))throw Error('Sperre, Bau und Ausgabe prüfen')
mkdirSync(ord,{recursive:true})
const {chromium}=await playwright()
const port=4216
const server=await preview({build:{outDir:bau},preview:{host:'127.0.0.1',strictPort:true,port}})
const browser=await chromium.launch({args:['--use-angle=metal','--enable-gpu-rasterization','--ignore-gpu-blocklist']})
const fehler=[],werte={},bilder=76
const wache=setTimeout(()=>process.exit(4),295000)
try{
const s=await browser.newPage({viewport:{width:1152,height:768},deviceScaleFactor:2,serviceWorkers:'block'})
s.on('pageerror',e=>fehler.push(e.message));s.on('console',e=>{if(e.type()==='error')fehler.push(e.text().slice(0,250))})
s.on('console',e=>{if(/Reihenende|Musterhaus|Pflanzsaum/.test(e.text()))console.log(e.text().slice(0,320))})
s.on('response',x=>{if(/reihe-1018/.test(x.url()))console.log(x.status(),x.url())})
await s.route('**/*',r=>/^(https?:\/\/127\.0\.0\.1:4216\/|data:|blob:)/.test(r.request().url())?r.continue():r.abort())

let hofkarte=false
s.on('response',r=>{if(r.url().endsWith('/material/hof-efeu-farbe.webp') && r.ok())hofkarte=true})
werte.geladen=[]
let mittel326=false
if(deckung) await s.route('http://127.0.0.1:4216/hausbau/blattdeckung326/reihe-1018-r8-mittel.glb',async r=>{
 mittel326=true
 werte.geladen.push('reihe-1018-r8-mittel.glb')
 await r.fulfill({path:'.cache/blattdeckung326/reihe-1018-r8-mittel.glb',contentType:'model/gltf-binary'})
})
await s.route('http://127.0.0.1:4216/hausbau/'+(gruppen?satz+'/':'')+'reihe-1018*',async r=>{
 const name=new URL(r.request().url()).pathname.split('/').pop()
 if(!/^reihe-1018(?:-r8-(?:nah|mittel|fern)[.]glb|[.]json)$/.test(name))throw Error(name)
 werte.geladen.push(name)
 await r.fulfill({path:'.cache/'+(deckung?'blattkarte312':satz)+'/'+name,contentType:name.endsWith('glb')?'model/gltf-binary':'application/json'})
})
await s.addInitScript(()=>{
 const echt=requestAnimationFrame.bind(window),ab=cancelAnimationFrame.bind(window),wartend=new Map();let nr=1e7
 window.requestAnimationFrame=f=>{if(!window.halt)return echt(f);wartend.set(++nr,f);return nr}
 window.cancelAnimationFrame=i=>{if(!wartend.delete(i))ab(i)}
 window.schritt=()=>new Promise(ok=>echt(n=>{const l=[...wartend.values()];wartend.clear();for(const f of l)f(n);ok(l.length)}))
})
await s.goto('http://127.0.0.1:'+port+'/?bildzeit=1&held=1&region=oental&kamera=1331.5,37.14,-230.4,1342,38.4,-236&fov=55&absetzen=1333,-231,0&wetter=0&zeit=.4'+'&musterhaus=2&reihenende=1&schattenlauf=1'+(gruppen?'&'+satz+'=1':deckung?'&blattdeckung326=1':karte?'&blattkarte312=1':''),{waitUntil:'domcontentloaded'})
await s.waitForFunction(()=>window.__szene&&document.body.innerText.includes('Ladezeit'),null,{timeout:85000})
await s.waitForTimeout(10000)
werte.start=await s.evaluate(async()=>{
 const sz=window.__szene,haus=sz.getObjectByName('reihe-1018'),canvas=document.querySelector('canvas')
 let gefunden=false
 haus?.traverse(o=>{if(o.isMesh && o.material.customProgramCacheKey?.().includes('haus-r8-312-'))gefunden=true})
 const parameter=new URLSearchParams(location.search)
 if(gefunden!==(parameter.has('blattkarte312')||parameter.has('blattdeckung326')||parameter.has('laubgruppen336')||parameter.has('trieblage348')||parameter.has('efeupolster359')||parameter.has('efeudach375')))throw Error('Unpassender Shader im Spielbau')
 const k=await new Promise(ok=>{const alt=sz.onBeforeRender;sz.onBeforeRender=function(...a){alt.apply(this,a);if(a[2].isPerspectiveCamera && Math.abs(a[2].position.x-1331.5)<.01){sz.onBeforeRender=alt;ok(a[2])}}})
 const punkt=(x,y,z)=>[1335.5874+.46179*x-.88699*(z-6.098774),35.5522+y,-236.0318+.88699*x+.46179*(z-6.098774)]
 const p=k.position.set.bind(k.position),b=k.lookAt.bind(k)
 k.position.set=(x,y,z)=>x===1331.5&&y===37.14&&window.blick?p(...window.blick[0]):p(x,y,z)
 k.lookAt=(x,y,z)=>x===1342&&y===38.4&&window.blick?b(...window.blick[1]):b(x,y,z)
 window.punkt=punkt;window.fahrt=i=>{
   const t=Math.min(1,i/75)
   window.blick=[punkt(6.75-3.65*t,1.58,34.3-26*t),punkt(3.1,3.8-2.2*t,6.1)]
 }
 window.k=k
 return {breite:canvas.width,hoehe:canvas.height,haus:haus?.matrixWorld.toArray(),kamera:k.position.toArray(),fov:k.fov}
})
console.log(werte.start)
if(!werte.start.haus)throw Error('Haus fehlt')
if(werte.start.breite!==2304||werte.start.hoehe!==1536)throw Error('Falsche Auflösung')
if(deckung && !mittel326)throw Error('Mittelstufe 326 fehlt')
if(karte && !hofkarte)throw Error('Hofkarte fehlt, Spielbau prüfen')
if(new Set(werte.geladen).size!==4)throw Error('Unvollständiger Vergleichssatz')
{
 for(const [name,anfang,dauer] of [['gang',0,7200],['wiederholung',0,7200]]){
  await s.evaluate(i=>{if(i>=0)window.fahrt(i)},anfang)
  await s.waitForTimeout(2500)
  const zeiten=await s.evaluate(([i,d])=>new Promise(ok=>{
   let start,alt;const a=[]
   function tick(n){start??=n;if(alt)a.push(n-alt);alt=n
    if(i>=0) window.fahrt(i+75*Math.min(1,(n-start)/d))
    if(n-start>=d)ok(a);else requestAnimationFrame(tick)}
   requestAnimationFrame(tick)
  }),[anfang,dauer])
  const z=zeiten.slice().sort((a,b)=>a-b),ms=z.reduce((a,b)=>a+b)/z.length
  const w={n:z.length,ms,fps:1000/ms,p95:z[Math.floor(.95*z.length)],max:z.at(-1),lang:z.filter(t=>t>50.05).length}
  console.log(name,w);werte[name]={...w,zeiten}
 }
}
werte.pflanzen=await s.evaluate(()=>{
 const n=window.__szene.getObjectByName('reihe-1018')
 const gruppen=[]
 for(const gruppe of n.parent.children) {
   const kinder=gruppe.children.filter(m=>m.isInstancedMesh)
   if (kinder.length<4||kinder.length>5) continue
   gruppen.push(kinder.map(m=>({name:m.name,anzahl:m.count,punkte:m.geometry.getAttribute('position').count})))
 }
 return gruppen
})
console.log('Pflanzengruppen',JSON.stringify(werte.pflanzen))
werte.bahn=[]
{
 for(const i of [0,22,44,55,66,75]) {
 await s.evaluate(i=>window.fahrt(i),i)
 await s.waitForTimeout(360)
 await s.screenshot({path:ord+'/bild-'+i+'.jpg',type:'jpeg',quality:94})
 }

 await s.evaluate(()=>{for(const e of document.querySelectorAll('body *'))if(e.tagName!=='CANVAS'&&!e.querySelector('canvas')) e.style.visibility='hidden';window.halt=true})
 await s.waitForTimeout(140)
 const reihe=Array.from({length:bilder},(_,i)=>i)
 for(const i of reihe){
   const lage=await s.evaluate(async i=>{window.fahrt(i);for(let n=0;n<((i===0||i===96)?9:1);n++)await window.schritt()
     return [window.k.position.toArray(),window.blick[0]]},i)
   werte.bahn.push(lage[0]);if(lage[0].some((v,j)=>Math.abs(v-lage[1][j])>.001))throw Error('Kamera '+i+' '+JSON.stringify(lage))
   await s.screenshot({path:ord+'/'+String(i).padStart(3,'0')+'.jpg',type:'jpeg',quality:94})
   if(i%48===0)console.log('Aufnahme',i,lage[0])
 }
}
if(karte){
 const alt=JSON.parse(readFileSync(vergleich+'/werte.json','utf8'))
 for(const feld of ['start','pflanzen','bahn'])deepStrictEqual(werte[feld],alt[feld],feld)
}
werte.fehler=fehler;writeFileSync(ord+'/werte.json',JSON.stringify(werte));console.log('Fehler',fehler.length)
if(fehler.length)throw Error(fehler.join(' ').slice(0,600))
}finally{clearTimeout(wache);console.log(fehler.slice(0,2));await browser.close();await new Promise(ok=>server.httpServer.close(ok))}
