// Nur vorhandene Bilder und Kameradaten. Keine Szene nachstellen.
import assert from 'node:assert/strict'
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {Matrix4, PerspectiveCamera, Vector3} from 'three'
import sharp from 'sharp'

const [leitung,alt,neu,ziel] = process.argv.slice(2)
const lies = pfad => JSON.parse(readFileSync(pfad,'utf8'))
const b = lies('.cache/efeudach375/reihe-1018.json')
const {start,bahn} = lies(alt+'/werte.json')
const projektion = lies(ziel+'.json')
const referenz = leitung+'/pruefung372/neu'
for (const ordner of [referenz,neu]) {
  const lauf = lies(ordner+'/werte.json')
  assert.deepEqual(lauf.start,start)
  assert.deepEqual(lauf.bahn,bahn)
  assert.deepEqual(lauf.fehler,[])
}
mkdirSync(ziel)
const haus = new Matrix4().fromArray(start.haus)
const bank = b.geschoss+b.fenster.bruestung
const hoch = (b.efeu.triebeM[0].at(-1)[1]-bank)/84
const breite = 144, hoehe = 85
const raster = Array.from({length:breite*hoehe},(_,j)=>[232.5+j%breite,133.5+Math.floor(j/breite)])
const maske = raster.map(([x,y])=>projektion.zeilen[y-133.5].soll.some(([l,r])=>x>=l && x<r))
const anker = [[232,134],[462,134],[232,218],[462,218],[325,168],[375,218]]
function kamera(i) {
  const k = new PerspectiveCamera(start.fov,start.breite/start.hoehe)
  k.position.fromArray(bahn[i])
  // Ziel wie Fahrt 312. Die Messbahn verwendet gerundete Ortsachsen.
  const z = 6.1-6.098774
  k.lookAt(1335.5874+.46179*3.1-.88699*z,35.5522+3.8-2.2*i/75,-236.0318+.88699*3.1+.46179*z)
  k.updateMatrixWorld()
  return (x,y) => {
    const p = new Vector3((x-232)*b.laenge/230,bank+(218-y)*hoch,b.breite/2)
      .applyMatrix4(haus).project(k)
    return [(1+p.x)*start.breite/2,(1-p.y)*start.hoehe/2]
  }
}

async function lese(datei,abbildung,foto=false) {
  const {data,info} = await sharp(datei).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],foto?[700,466,3]:[start.breite,start.hoehe,3])
  function pixel(x,y) {
    const [u,v] = abbildung(x,y).map(Math.floor)
    assert(u>=0 && v>=0 && u<info.width && v<info.height,datei+' außerhalb')
    const j = 3*(u+v*info.width)
    return [...data.subarray(j,j+3)]
  }
  return {pixel,anker:anker.map(p=>abbildung(...p))}
}

// Putz und Laub aus denselben kleinen Binnenfeldern der Vorlage und 336.
// Helligkeit allein würde Schatten als Laub zählen. RGB-Abstand relativ
// zur Helligkeit, mit einem zweiten Resultat nur aus der Helligkeit.
const hell = ([r,g,b])=>(r+g+b)/3
const gruen = ([r,g,b])=>(g-r)/Math.max(1,r+g+b)
function eichung(bild) {
  return [hell,gruen].map(f=>{
    function median(x,y,blatt) {
      const werte = raster.filter(([u,v])=>Math.abs(u-x)<4 && Math.abs(v-y)<4)
        .map(p=>bild.pixel(...p))
      // Im Versuch laufen Putzstreifen auch durch das Laubfeld.
      // Als Blattprobe nur dessen dunklere Hälfte verwenden.
      werte.sort((a,b)=>hell(a)-hell(b))
      if (blatt) werte.length = Math.floor(werte.length/2)
      return werte.map(f).sort((a,b)=>a-b)[Math.floor(werte.length/2)]
    }
    const laub = median(247,188,true), putz = median(304,186,false)
    assert(f===hell?laub<putz:laub>putz,'Eichfelder am Bild kontrollieren')
    return {laub,putz}
  })
}
function befund(bild,eich,dx=0,dy=0) {
  const farben = raster.map(([x,y])=>bild.pixel(x+dx,y+dy))
  const klassen = [hell,gruen].map((f,i)=>farben.map(rgb=>{
    const {laub,putz} = eich[i]
    return Math.abs(f(rgb)-laub)<Math.abs(f(rgb)-putz)
  }))
  const innen = maske.filter(Boolean).length
  const zaehle = f=>maske.filter((m,j)=>m && f(j)).length
  const [dunkel,gruenlich] = klassen
  const sicher = j=>dunkel[j] && gruenlich[j]
  const frei = j=>!dunkel[j] && !gruenlich[j]
  const rest = new Set(maske.flatMap((m,j)=>m && sicher(j)?[j]:[]))
  let groesste = []
  while (rest.size) {
    const start = rest.values().next().value
    rest.delete(start)
    const insel = [start]
    for (const j of insel) {
      for (const k of [j-breite,j+breite,j-1,j+1]) {
        if (Math.abs(k%breite-j%breite)<=1 && rest.delete(k)) insel.push(k)
      }
    }
    if (insel.length>groesste.length) groesste=insel
  }
  const rand = Array(hoehe).fill(null)
  for (const j of groesste) {
    const y = Math.floor(j/breite)
    rand[y]=Math.max(rand[y]??0,raster[j][0])
  }
  return {putzMin:zaehle(frei)/innen,putzMax:1-zaehle(sicher)/innen,
    zusammen:groesste.length/innen,rechtsPx:rand,
    rgb:Buffer.from(farben.flat()),maske:Buffer.from(farben.flatMap((_,j)=>
      !maske[j]?[44,44,44]:frei(j)?[255,255,255]:sicher(j)?[30,91,47]:[211,148,62]))}
}

// Die Traufkante steigt im Foto von links nach rechts um rund 5 Bildzeilen.
// An der Bank ist die Höhenkorrektur null. Keine unbekannte Brennweite fitten.
const foto = await lese(leitung+'/vorlage-siedlung90.jpg',
  (x,y)=>[x,y+(130+5*(x-232)/230-134)*(218-y)/84],true)

// Handablesung an den linken Hälften der beiden Tafeln, rückgerechnet
// nach pruefung372/fenster.cjs. Unabhängige Kontrolle der Kameraprojektion.
function kontrolle(i,abbildung) {
  if (i!==12 && i!==32) return null
  const [links,oben,w,h,bildW,bildH,kopf,punkte] = i===12
    ? [890,486,522,551,608,642,40,[[93,154],[526,153],[262,225],[351,314]]]
    : [793,382,725,648,472,422,964,[[67,1018],[407,1013],[200,1071],[269,1138]]]
  return punkte.map(([u,v],j)=>{
    const [x,y] = anker[[0,1,4,5][j]]
    const [a,d] = abbildung(x,y)
    return [a-links-u*w/bildW,d-oben-(v-kopf)*h/bildH]
  })
}
const bericht = {}
for (const i of [4,12,32,39]) {
  const {bild,nah,mittel} = projektion.fahrt[i]
  const aufnahme = kamera(i)
  const bilder = [foto]
  for (const ord of [alt,referenz,neu]) bilder.push(await lese(ord+'/'+bild,aufnahme))
  const ebenen = []
  const ergebnis = {nah,mittel,abweichungBildPx:kontrolle(i,aufnahme)}
  const namen = ['Vorlage','336','359','375']
  const basis = eichung(bilder[1])
  for (const [j,quelle] of bilder.entries()) {
    const eich = j===0?eichung(foto):basis
    const {rgb,maske:karte,...werte} = befund(quelle,eich)
    const versatz = []
    for (const x of [-2,0,2]) for (const y of [-2,0,2]) {
      const {putzMin,putzMax,zusammen} = befund(quelle,eich,x,y)
      versatz.push({x,y,putzMin,putzMax,zusammen})
    }
    ergebnis[namen[j]] = {anker:quelle.anker,eich,...werte,versatz}
    const left = j*breite*3
    ebenen.push({input:Buffer.from(`<svg width="432" height="32"><text x="8" y="23" font-size="18" fill="white">${namen[j]} · ${bild}</text></svg>`),left,top:0})
    for (const [k,daten] of [rgb,karte].entries()) {
      const input = await sharp(daten,{raw:{width:breite,height:hoehe,channels:3}})
        .resize(breite*3,hoehe*3,{kernel:'nearest'}).png().toBuffer()
      ebenen.push({input,left,top:32+k*hoehe*3})
    }
  }
  bericht[bild] = ergebnis
  await sharp({create:{width:breite*12,height:32+hoehe*6,channels:3,background:'#252525'}})
    .composite(ebenen).png().toFile(ziel+'/'+i+'.png')
}
writeFileSync(ziel+'/befund.json',JSON.stringify(bericht,null,2))
