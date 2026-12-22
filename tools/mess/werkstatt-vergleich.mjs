import {playwright} from './pw.mjs'
import {pathToFileURL} from 'node:url'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const [datei,ziel,anzahl]=process.argv.slice(2)
// Fester Zeitschritt für den Bildvergleich. Keine Messung der Wiedergabegeschwindigkeit.
const n=Number(anzahl??90)
if(!datei||!ziel||!Number.isInteger(n)||n<2)throw Error('Aufruf: node tools/mess/werkstatt-vergleich.mjs Duo.html neuer-Ordner [Bilder-je-Einstellung]')
await mkdir(ziel)
const {chromium}=await playwright()
const browser=await chromium.launch({args:['--use-angle=metal','--ignore-gpu-blocklist']})
try{
const s=await browser.newPage({viewport:{width:960,height:850}})
const fehler=[]
s.on('pageerror',e=>fehler.push(String(e)))
s.on('console',m=>{if(['warning','error'].includes(m.type())&&!m.text().includes('ReadPixels'))fehler.push(m.text().slice(0,200))})
await s.addInitScript(()=>{
 let zeit=0, lauf=[]
 window.requestAnimationFrame=f=>lauf.push(f)
 window.schritt=dt=>{zeit+=dt;const q=lauf;lauf=[];q.forEach(f=>f(zeit))}
})
await s.goto(pathToFileURL(datei).href)
await s.waitForFunction(()=>document.querySelector('output').value.includes('Brachgängerin'),null,{timeout:45000,polling:50})
if(await s.locator('#wahl button').count()!==2||!await s.locator('#alt').isVisible())throw Error('Duo mit zwei Ausgangsmodellen erforderlich')
await s.addStyleTag({content:'header,footer,aside,main span,output{display:none!important}body{display:block}main,section{height:100vh;width:100vw}'})
await s.waitForTimeout(100)
console.log(await s.evaluate(()=>[document.querySelector('canvas').width,document.querySelector('canvas').height]))
let f=0
for(const [figur,nah,suche,start,ende] of [[0,true,'ruhe|idle',-.83,.34],[0,false,'gehen|walk',-.94,.54],[1,true,'ruhe|idle',-.8,.12],[1,false,'schritt|walk',-.51,.29]]){
 const clip=await s.evaluate(({figur,nah,suche})=>{
  document.querySelectorAll('#wahl button')[figur].click()
  if(nah)document.getElementById('nah').click()
  const w=document.querySelector('select')
  const k=[...w.options].findIndex(x=>new RegExp(suche,'i').test(x.textContent))
  if(k<0 && !(figur===1 && nah))throw Error('Bewegung fehlt '+suche)
  if(k>=0){w.selectedIndex=k;w.dispatchEvent(new Event('change'))}
  const c=document.querySelector('canvas')
  c.hasPointerCapture=()=>true
  window.schritt(0)
  return [w.value,[...w.options].map(x=>x.textContent)]
 },{figur,nah,suche})
 console.log(figur,nah,clip)
 const dauer=n
 let vorher=0
 for(let j=0;j<dauer;j++){
  const winkel=start+(ende-start)*(.5-.5*Math.cos(Math.PI*j/(dauer-1)))
  const dx=Math.round(-winkel/.009)
  const bild=await s.evaluate(([m,figur,nah])=>{
   window.schritt(1000/30)
   const c=document.querySelector('canvas')
   c.onpointermove({movementX:m,movementY:0,pointerId:1})
   if(!window.rahmen) {
    const bild=document.createElement('canvas')
    bild.width=c.width*2; bild.height=c.height+86
    const g=bild.getContext('2d',{alpha:false})
    g.fillStyle="#151c1c";g.fillRect(0,0,bild.width,bild.height);g.translate(0,86);g.scale(c.width,c.height)
    const verlauf=g.createRadialGradient(.48,.39,0,.48,.39,.82)
    verlauf.addColorStop(0,'#616259');verlauf.addColorStop(.58,'#303a3a');verlauf.addColorStop(1,'#111819')
    g.fillStyle=verlauf
    window.rahmen=g
   }
   const g=window.rahmen
   for (const [i,id] of ['alt','neu'].entries()){
    const wahl=document.querySelector('select').value
    document.getElementById(id).click()
    if(document.querySelector('select').value!==wahl)throw Error('Abweichende Bewegungen')
    g.save()
    g.translate(i,0)
    g.fillRect(0,0,1,1)
    g.drawImage(c,0,0,1,1)
    g.setTransform(1,0,0,1,i*c.width,0)
    g.fillStyle="#151c1c";g.fillRect(0,0,c.width,86)
    g.font='bold 30px Helvetica, sans-serif';g.fillStyle=i?'#efcb8f':'#e9e9df'
    g.fillText(i?'NACHHER':'VORHER',35,54)
    g.font='26px Helvetica, sans-serif';g.fillStyle='#b9c3bc';g.textAlign='right'
    g.fillText((figur?'Rotfuchs':'Brachgängerin')+(nah?'   /   Kopf':'   /   Gang'),c.width-35,54)
    g.fillStyle='#151c1c';g.fillRect(0,86,3,c.height);g.fillRect(c.width-3,86,3,c.height)
    g.restore()
   }
   return g.canvas.toDataURL('image/jpeg',.955).split(',')[1]
  },[dx-vorher,figur,nah])
  vorher=dx
  await writeFile(join(ziel,String(f++).padStart(4,'0')+'.jpg'),Buffer.from(bild,'base64'))
 }
}
if(fehler.length)throw Error(fehler.slice(0,4).join('\n'))
console.log(f,'Vergleichsbilder mit 30 Bildern je Sekunde')
}finally{await browser.close()}
