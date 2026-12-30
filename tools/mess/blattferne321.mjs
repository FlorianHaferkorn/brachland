// Nur lokale Daten aus vorprobe318. Keine Szene zeichnen oder verändern.
import assert from 'node:assert/strict'
import {readFileSync, statSync} from 'node:fs'
import {Matrix4, Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {hausabstand} from '../../src/world/haussaumplan.js'
import {pruefeHausdaten, stufenanteil} from '../../src/world/hauslage.js'

const [schalter, ordner, vergleich336] = process.argv.slice(2)
const lage = schalter === '--trieblage348'
const polster = schalter === '--efeupolster359'
const dach = schalter === '--efeudach375'
const gruppenprobe = dach || polster || lage || schalter === '--laubgruppen336'
const vergleich = schalter === '--blattdeckung326'
assert((gruppenprobe || vergleich || schalter === '--blattferne321') && ordner, '--efeudach375, --efeupolster359, --trieblage348, --laubgruppen336, --blattferne321 oder --blattdeckung326 <vorprobe318/neu>')
const json = pfad => JSON.parse(readFileSync(pfad, 'utf8'))
const {start, bahn, fehler} = json(ordner + '/werte.json')
assert.deepEqual(fehler, [])
assert.equal(bahn.length, 76)
const basis = gruppenprobe ? '.cache/blattdeckung326/reihe-1018' : '.cache/blattkarte312/reihe-1018'
const b = json(basis + '.json')
const rand = b.efeu.blattkarte312
assert.deepEqual(rand, json('content/hausblaetter/zuschnitte/laubinseln-1018.json'))
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const gruppen = []
for (const name of ['nah','mittel','fern']) {
  const daten = readFileSync(basis + '-r8-' + name + '.glb')
  const {scene} = await lader.parseAsync(Uint8Array.from(daten).buffer, '')
  scene.updateMatrixWorld(true)
  gruppen.push(scene)
}
pruefeHausdaten(b, gruppen.map(g => g.userData))

// Hausmodell.useSpielbild mit der aufgezeichneten Hausmatrix rückwärts.
const lokal = new Matrix4().fromArray(start.haus).invert()
const grenzen = b.spiel.stufenM
const fahrt = bahn.map((ort,i) => {
  const bild = String(i).padStart(3,'0') + '.jpg'
  assert(statSync(ordner + '/' + bild).size > 0, bild)
  const {x,y,z} = new Vector3(...ort).applyMatrix4(lokal)
  const mitteM = Math.hypot(x-b.laenge/2,y-b.geschoss,z)
  const wandM = Math.hypot(hausabstand(b,x,z), Math.max(0,-y,y-b.traufe))
  const s = stufenanteil(mitteM >= grenzen[2] ? mitteM : wandM, grenzen)
  assert(Number.isFinite(s) && Number.isFinite(mitteM) && Number.isFinite(wandM))
  return {bild,wandM,mitteM,nah:Math.max(0,1-s),mittel:1-Math.abs(1-s),fern:Math.max(0,s-1)}
})

// Geraden in Hausmetern schneiden, erst danach zurück in Vorlagenpixel.
// So bleiben auch Dreiecke quer über den Maßstabswechsel an der Bank exakt.
const bank = b.geschoss + b.fenster.bruestung
const oben = (b.efeu.triebeM[0].at(-1)[1]-bank)/84
const unten = (b.geschoss-b.fenster.hoehe)/77
const wand = ([x,y]) => [(x-232)*b.laenge/230, bank+(218-y)*(y<=218 ? oben : unten)]
const bildX = x => 232+x*230/b.laenge
const huelle = [rand.randPx,rand.lueckePx].map(ring => ring.map(wand))

function blaetter(gruppe) {
  const netz = []
  gruppe.traverse(o => {
    if (!o.isMesh) return
    const {index,attributes:{position,color}} = o.geometry
    const blatt = i => Math.round(color.getX(i)*255)===7 && color.getZ(i)>.999
    for (let j=0;j<index.count;j+=3) {
      const ids = [0,1,2].map(k => index.getX(j+k))
      if (!ids.some(blatt)) continue
      assert(ids.every(blatt))
      netz.push(ids.map(i => {
        const p = new Vector3().fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld)
        return [p.x,p.y]
      }))
    }
  })
  return netz
}
const netze = gruppen.map(blaetter)
const kosten = gruppe => {
  let dreiecke=0, aufrufe=0
  gruppe.traverse(o => {
    if (!o.isMesh) return
    dreiecke+=o.geometry.index.count/3
    aufrufe++
  })
  return {dreiecke,aufrufe}
}
let budget
if (gruppenprobe) {
  const neu = dach ? '.cache/efeudach375/reihe-1018' : polster ? '.cache/efeupolster359/reihe-1018' : lage ? '.cache/trieblage348/reihe-1018' : '.cache/laubgruppen336/reihe-1018'
  for (const ende of ['.json','-r8-fern.glb'])
    assert(readFileSync(neu+ende).equals(readFileSync(basis+ende)),ende+' weicht von 326 ab')
  const satz = []
  budget = {}
  for (const art of ['nah','mittel']) {
    const daten = readFileSync(neu+'-r8-'+art+'.glb')
    const {scene} = await lader.parseAsync(Uint8Array.from(daten).buffer,'')
    scene.updateMatrixWorld(true)
    const alt = kosten(gruppen[satz.length])
    if (dach) {
      assert.deepEqual(kosten(scene),{...alt,dreiecke:alt.dreiecke+56},art)
      assert(kosten(scene).dreiecke<=(art==='nah'?38579:8945))
    } else assert.deepEqual(kosten(scene),alt,art)
    budget[art] = kosten(scene)
    satz.push(scene)
    netze.push(blaetter(scene))
  }
  pruefeHausdaten(b,[...satz,gruppen[2]].map(g => g.userData))
}
if (vergleich) {
  const neu = '.cache/blattdeckung326/reihe-1018'
  for (const ende of ['.json','-r8-nah.glb','-r8-fern.glb'])
    assert(readFileSync(neu+ende).equals(readFileSync(basis+ende)),ende+' weicht von 312 ab')
  const daten = readFileSync(neu+'-r8-mittel.glb')
  const {scene} = await lader.parseAsync(Uint8Array.from(daten).buffer,'')
  scene.updateMatrixWorld(true)
  pruefeHausdaten(b,[gruppen[0],scene,gruppen[2]].map(g => g.userData))
  budget = {alt:kosten(gruppen[1]),neu:kosten(scene)}
  for (const feld of ['dreiecke','aufrufe']) assert(budget.neu[feld]<=budget.alt[feld],feld)
  netze.push(blaetter(scene))
  assert(netze[3].length>0)
}
assert.deepEqual(netze.slice(0,3).map(n => n.length>0), [true,true,false])

function schnitte(ring,h) {
  const xs = []
  let [u,v] = ring.at(-1)
  for (const [x,y] of ring) {
    if ((v>h)!==(y>h)) xs.push(bildX(u+(x-u)*(h-v)/(y-v)))
    u=x
    v=y
  }
  return xs
}

// Gerade/ungerade für das Putzauge. Blattintervalle innerhalb der Hülle
// vereinigen, damit sich überlagernde Faltungen nur einmal zählen.
function zeile(y) {
  const h = wand([232,y])[1]
  const xs = huelle.flatMap(r => schnitte(r,h)).sort((a,b) => a-b)
  assert(xs.length && xs.length%2===0)
  const soll = []
  for (let i=0;i<xs.length;i+=2) soll.push([xs[i],xs[i+1]])
  const breite = liste => liste.reduce((s,[a,b]) => s+b-a,0)
  function belegung(netz,intervalle=soll) {
    const teile = []
    for (const dreieck of netz) {
      const [a,b] = schnitte(dreieck,h).sort((a,b) => a-b)
      if (a===undefined) continue
      for (const [l,r] of intervalle) {
        const von = Math.max(a,l), bis = Math.min(b,r)
        if (von<bis) teile.push([von,bis])
      }
    }
    const belegt = []
    for (const [a,b] of teile.sort(([a],[b]) => a-b)) {
      const ende = belegt.at(-1)
      if (ende && a<=ende[1]) ende[1]=Math.max(ende[1],b)
      else belegt.push([a,b])
    }
    return {anteil:breite(belegt)/breite(intervalle), rechtsPx:belegt.at(-1)?.[1] ?? null, belegt}
  }
  const [nah,mittel,fern,neu,mittel336] = netze.map(n => belegung(n))
  if (vergleich || gruppenprobe) {
    const auge = schnitte(huelle[1],h).sort((a,b) => a-b)
    const augenPx = auge.length ? netze.map(n => breite(belegung(n,[auge]).belegt)) : []
    const abstand = stufe => {
      let gemeinsam = 0
      for (const [a,b] of nah.belegt) for (const [l,r] of stufe.belegt)
        gemeinsam += Math.max(0,Math.min(b,r)-Math.max(a,l))
      return (breite(nah.belegt)+breite(stufe.belegt)-2*gemeinsam)/breite(soll)
    }
    if (gruppenprobe) {
      // Größter zusammenhängender Putzstreifen zwischen Blättern,
      // getrennt je Sollintervall, damit das Auge nicht mitzählt.
      function luecke(stufe) {
        let max = 0
        for (const [l,r] of soll) {
          const teile = stufe.belegt.filter(([a,b]) => a>=l && b<=r)
          for (let i=1;i<teile.length;i++) max=Math.max(max,teile[i][0]-teile[i-1][1])
        }
        return max
      }
      return {y,soll,nah,mittel,...(dach ? {nah375:neu,mittel375:mittel336} : polster ? {nah359:neu,mittel359:mittel336} : lage ? {nah348:neu,mittel348:mittel336} : {nah336:neu,mittel336}),auge,augenPx,
        lueckenPx:[nah,mittel,neu,mittel336].map(luecke)}
    }
    return {y,soll,nah,mittel,fern,neu,auge,augenPx,fehler312:abstand(mittel),fehler326:abstand(neu)}
  }
  return {y,soll,nah,mittel,fern}
}
const ys = rand.randPx.map(p => p[1])
const zeilen = Array.from({length:Math.max(...ys)-Math.min(...ys)},(_,i) => zeile(Math.min(...ys)+i+.5))
let verlauf,gegen336
if (gruppenprobe) {
  const keil = zeilen.filter(r => r.y>133 && r.y<171)
  assert.equal(keil.length,38)
  const mittel = f => keil.reduce((s,r) => s+f(r),0)/keil.length
  verlauf = ['nah','mittel',dach?'nah375':polster?'nah359':lage?'nah348':'nah336',dach?'mittel375':polster?'mittel359':lage?'mittel348':'mittel336'].map((stufe,i) => ({
    stufe,anteil:mittel(r => r[stufe].anteil),lueckePx:mittel(r => r.lueckenPx[i]),
    augePx:Math.max(...zeilen.map(r => r.augenPx[i<2 ? i : i+1] ?? 0))
  }))
  for (const i of [0,1]) {
    const alt = verlauf[i], neu = verlauf[i+2]
    if (neu.anteil<=alt.anteil || neu.lueckePx>=alt.lueckePx || neu.augePx>0) process.exitCode=1
  }
  if (polster || dach) {
    const alt = json(vergleich336)
    if (!dach) assert.deepEqual(alt.budget,budget)
    else for (const art of ['nah','mittel']) assert.deepEqual(alt.budget[art],{...budget[art],dreiecke:budget[art].dreiecke-56})
    assert.deepEqual(alt.verlauf.slice(0,2),verlauf.slice(0,2))
    gegen336 = ['nah','mittel'].map((art,i) => {
      const vor = alt.verlauf[i+2], nach = verlauf[i+2]
      assert.equal(vor.stufe,art+'336')
      const anteil = nach.anteil-vor.anteil, lueckePx = nach.lueckePx-vor.lueckePx
      const schlechter = keil.flatMap((r,j) => {
        const a = alt.zeilen[j]
        assert.equal(a.y,r.y)
        const delta = r[art+(dach?'375':'359')].anteil-a[art+'336'].anteil
        const mehrPx = r.lueckenPx[i+2]-a.lueckenPx[i+2]
        return delta<0 || mehrPx>0 ? [{y:r.y,delta,mehrPx}] : []
      })
      if (anteil<=0 || lueckePx>0) process.exitCode=1
      return {art,anteil,lueckePx,schlechter}
    })
    console.error({gegen336})
  }
  console.error({budget,verlauf})
}
if (vergleich) {
  assert(fahrt.every(f => f.fern===0))
  function bereich(reihen) {
    const mittel = f => reihen.reduce((s,r) => s+f(r),0)/reihen.length
    return {anzahl:reihen.length,nah:mittel(r => r.nah.anteil),alt:mittel(r => r.mittel.anteil),
      neu:mittel(r => r.neu.anteil),fehler312:mittel(r => r.fehler312),fehler326:mittel(r => r.fehler326),
      augeMaxPx:Math.max(...reihen.map(r => r.augenPx[3] ?? 0))}
  }
  verlauf = {keil:bereich(zeilen.filter(r => r.y<171 && r.y>133)),
    auge:bereich(zeilen.filter(r => r.auge.length)),arm:bereich(zeilen.filter(r => r.y>264 && r.y<288))}
  assert.deepEqual(Object.values(verlauf).map(v => v.anzahl),[38,11,24])
  for (const v of Object.values(verlauf)) {
    if (v.fehler326>=v.fehler312 || Math.abs(v.neu-v.nah)>=Math.abs(v.alt-v.nah) || v.augeMaxPx>0)
      process.exitCode=1
  }
  console.error({budget,verlauf})
}
console.log(JSON.stringify({grenzen,fahrt,zeilen,budget,verlauf,gegen336}))
