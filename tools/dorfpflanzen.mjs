/** D1635 · node tools/dorfpflanzen.mjs oder über dorfscans.mjs. Quellen CC0 in assets/HERKUNFT.md.
 * Jede Zeile benennt ein Quellnetz, die erste Ecke je zusammenhängendem Blatt und die
 * Dreieckzahl je Blatt nah/fern. Die Fernstufe behält die äußeren und höchsten Blätter.
 * Nur Löwenzahn e (2080 Dreiecke). Die beiden großen Varianten werden nie zerlegt. */
import { mkdir } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const auswahl = [
  ['bermuda', 'grass_bermuda_01', 18, [0], 8, 5, 1],
  ['mittel1', 'grass_medium_01', 6, [201, 0, 315, 234, 168, 339], 4, 3, 4],
  ['mittel2', 'grass_medium_02', 0, [117, 64, 563, 604, 537, 222], 4, 3, 4],
  ['scharbock', 'celandine_01', 4, [255, 123, 60, 297, 192, 0, 277], 6, 4, 5],
  ['loewenzahn', 'dandelion_01', 4, [186, 141, 96, 36, 66, 342, 303, 0], 5, 4, 5],
  ['sauerampfer', 'shrub_sorrel_01', 9, [0, 15], 20, 12, 2],
  ['kraut', 'weed_plant_02', 2, [0, 554], 19, 10, 2],
]
const ziel = 'public/material/dorf11'
await mkdir(ziel, {recursive: true})
await MeshoptSimplifier.ready
const io = new NodeIO(), d = new Document(), szene = d.createScene(), puffer = d.createBuffer()
d.getRoot().setDefaultScene(szene)
const atlas = {diff: [], nor: [], arm: []}
const seite = 1024

function blaetter(teil, wahl, kopfblatt) {
  const pos = teil.getAttribute('POSITION'), uv = teil.getAttribute('TEXCOORD_0')
  const index = teil.getIndices().getArray()
  const eltern = Array.from({length: pos.getCount()}, (_, i) => i)
  function gruppe(i) {
    while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]
    return i
  }
  for (let i = 0; i < index.length; i += 3) {
    eltern[gruppe(index[i])] = gruppe(index[i + 1])
    eltern[gruppe(index[i + 1])] = gruppe(index[i + 2])
  }
  const teile = wahl.map(start => {
    const ix = []
    for (let i = 0; i < index.length; i += 3) {
      if (gruppe(index[i]) === gruppe(start)) ix.push(index[i], index[i + 1], index[i + 2])
    }
    const ecken = [...new Set(ix)]
    if (Math.min(...ecken) !== start) throw Error('Quellnetz geändert')
    const punkt = i => pos.getElement(i, [])
    const unten = ecken.reduce((a,b) => punkt(a)[1] < punkt(b)[1] ? a : b)
    const oben = ecken.reduce((a,b) => punkt(a)[1] > punkt(b)[1] ? a : b)
    const norm = i => Math.hypot(...punkt(i))
    const spitze = ecken.reduce((a,b) => norm(a) > norm(b) ? a : b)
    return {ix: Uint32Array.from(ix), ecken, unten, oben, spitze}
  })
  // Der Sauerampfer hat ein separates dreiteiliges Kopfblatt. Die nächstgelegenen
  // Ecken an Stiel und Kopf verbinden und beim Kantenkollaps in beiden Stufen sperren.
  if (kopfblatt) {
    const [stiel, blatt] = teile
    let abstand = Infinity
    for (const i of stiel.ecken) for (const j of blatt.ecken) {
      const weg = pos.getElement(i, []).map((x,k) => x - pos.getElement(j, [])[k])
      if (Math.hypot(...weg) < abstand) {
        abstand = Math.hypot(...weg)
        stiel.gelenk = i
        blatt.gelenk = j
      }
    }
    if (abstand > .001) throw Error('Blatt sitzt nicht am Stiel')
    pos.setElement(blatt.gelenk, pos.getElement(stiel.gelenk, []))
  }
  return {teile, pos, uv, normal: teil.getAttribute('NORMAL')}
}

/** Die RGB-JPEGs haben trotz Materialkennzeichen keine Alphaspur. Die UV-Dreiecke
 * schneiden die Blätter aus den Farbsäumen, in den Gräsern zusätzlich Schwarz lösen.
 * Erst in der Auflösung der Quelle freistellen, dann mit Alpha flächengewichtet filtern. */
function maske(teile, uv, farbe) {
  const alpha = Buffer.alloc(seite * seite)
  const bildort = i => uv.getElement(i, []).map(x => x * seite - .5)
  for (const {ix} of teile) for (let i = 0; i < ix.length; i += 3) {
    const [a,b,c] = [ix[i], ix[i+1], ix[i+2]].map(bildort)
    const kreuz = (p, q, x, y) => (q[0]-p[0])*(y-p[1]) - (q[1]-p[1])*(x-p[0])
    const vorzeichen = Math.sign(kreuz(a,b,...c))
    if (!vorzeichen) continue
    for (let y = Math.ceil(Math.min(a[1],b[1],c[1])); y <= Math.max(a[1],b[1],c[1]); y++) {
      for (let x = Math.ceil(Math.min(a[0],b[0],c[0])); x <= Math.max(a[0],b[0],c[0]); x++) {
        if (vorzeichen*kreuz(a,b,x,y)<0 || vorzeichen*kreuz(b,c,x,y)<0 || vorzeichen*kreuz(c,a,x,y)<0) continue
        const k = y*seite+x
        const max = farbe ? Math.max(farbe[3*k], farbe[3*k+1], farbe[3*k+2]) : 255
        alpha[k] = Math.min(255, Math.max(0, (max - 8)*12))
      }
    }
  }
  return alpha
}

// Beim Kantenkollaps überspannt ein langes Dreieck mitunter den Bogen eines
// schmalen Halms oder Blattstiels. In diesen Lücken die nächste echte Scanprobe
// fortsetzen. Bei Bermuda bleibt der Büschelumriss frei.
function halmrand(deckung, uv, vereinfacht) {
  const umriss = maske(vereinfacht, uv)
  const nachbar = new Int32Array(deckung.length).fill(-1)
  const schlange = new Int32Array(deckung.length)
  let ende = 0
  for (let i=0; i<deckung.length; i++) {
    if (deckung[i] > 127) {
      nachbar[i] = i
      schlange[ende++] = i
    }
  }
  for (let k=0; k<ende; k++) {
    const i = schlange[k]
    for (const j of [i-1,i+1,i-seite,i+seite]) {
      if (nachbar[j] !== -1 || Math.abs(i%seite-j%seite)>1) continue
      nachbar[j] = nachbar[i]
      schlange[ende++] = j
    }
  }
  for (let i=0; i<deckung.length; i++) if (umriss[i]) deckung[i] = 255
  return nachbar
}

async function kachel(netz, quelle, nr) {
  const {teile, uv} = netz
  const punkte = teile.flatMap(t => t.ecken.map(i => uv.getElement(i, [])))
  const min = [0,1].map(k => Math.floor(Math.min(...punkte.map(v => v[k]))*seite))
  const mass = [0,1].map(k => Math.ceil(Math.max(...punkte.map(v => v[k]))*seite)-min[k])
  const left = nr%4*256+6, top = Math.floor(nr/4)*512+6, width = 244, height = 500
  const pfad = art => '.cache/scans-runde11/'+quelle+'/textures/'+quelle+'_'+art+'_1k.jpg'
  const farbe = await sharp(pfad('diff')).removeAlpha().raw().toBuffer()
  if (farbe.length !== 3*seite*seite) throw Error('Unerwartetes Scanformat')
  const deckung = maske(teile, uv, quelle.startsWith('grass_') ? farbe : null)
  const rand = (quelle.startsWith('grass_medium') || quelle === 'celandine_01')
    ? halmrand(deckung, uv, netz.vereinfacht) : null
  let maskeKlein
  for (const [art, liste] of Object.entries(atlas)) {
    let karte = sharp(pfad(art === 'nor' ? 'nor_gl' : art))
    if (rand) {
      const rgb = await karte.removeAlpha().toColourspace('srgb').raw().toBuffer()
      for (let i=0; i<rand.length; i++) if (rand[i] !== i) {
        for (let k=0; k<3; k++) rgb[3*i+k] = rgb[3*rand[i]+k]
      }
      karte = sharp(rgb, {raw: {width: seite, height: seite, channels: 3}})
    }
    if (art === 'diff') karte = sharp(await karte.joinChannel(deckung, {raw: {width: seite, height: seite, channels: 1}}).png().toBuffer())
    const input = await karte.extract({left:min[0],top:min[1],width:mass[0],height:mass[1]})
      .resize(width, height, {fit:'fill'}).png().toBuffer()
    liste.push({input, left, top})
    if (art === 'diff') maskeKlein = await sharp(input).extractChannel('alpha').raw().toBuffer()
  }
  return ([u,v], auflage) => {
    let x = width*(u*seite-min[0])/mass[0], y = height*(v*seite-min[1])/mass[1]
    // Der Fuß darf beim Filtern nicht in die transparente Randzeile geraten.
    if (auflage) {
      let nah = Infinity, ix, iy
      for (let k=0; k<maskeKlein.length; k++) if (maskeKlein[k] > 225) {
        const a = k%width+.5, b = Math.floor(k/width)+.5
        const abstand = (x-a)**2 + (y-b)**2
        if (abstand < nah) { nah = abstand; ix = a; iy = b }
      }
      if (!Number.isFinite(nah)) throw Error('Leere Pflanzenmaske')
      x = ix
      y = iy
    }
    return [(left+x)/seite, (top+y)/seite]
  }
}

function vereinfachen(netz, zielJeBlatt, anzahl) {
  const {teile, pos, uv} = netz
  return teile.slice(0, anzahl).map(({ix, unten, oben, spitze, gelenk}) => {
    const sperre = new Uint8Array(pos.getCount())
    sperre[unten] = sperre[oben] = sperre[spitze] = 1
    if (gelenk !== undefined) sperre[gelenk] = 1
    const [neu] = MeshoptSimplifier.simplifyWithAttributes(ix, pos.getArray(), 3,
      uv.getArray(), 2, [.12,.12], sperre, Math.min(ix.length, zielJeBlatt*3), 10, ['Sparse'])
    return {ix: neu, unten, oben, gelenk}
  })
}

function netzSchreiben(name, netz, lage, teile) {
  const {pos, uv, normal} = netz
  const ort = [], bild = [], nn = [], index = []
  for (const {ix: neu, unten, oben, gelenk} of teile) {
    const ecken = new Map()
    for (const i of neu) {
      if (!ecken.has(i)) {
        ecken.set(i, ort.length/3)
        const p = pos.getElement(i, [])
        // Jeder Blattfuß sitzt auf der Grasnarbe. Die Stielspitze bleibt am Kopfblatt.
        if (i === unten && p[1] < .005) p.fill(0)
        ort.push(p[0], Math.max(0, p[1]), p[2])
        bild.push(...lage(uv.getElement(i, []), i === unten || i === gelenk))
        nn.push(...normal.getElement(i, []))
      }
      index.push(ecken.get(i))
    }
    if (!ecken.has(unten) || !ecken.has(oben) || (gelenk !== undefined && !ecken.has(gelenk))) throw Error(name+' verliert Auflager oder Spitze')
  }
  const hoehe = Math.max(...ort.filter((_,i) => i%3 === 1))
  const feld = (typ, werte) => d.createAccessor().setBuffer(puffer).setType(typ).setArray(werte)
  const p = feld('VEC3', Float32Array.from(ort, x => x/hoehe))
  const teil = d.createPrimitive().setAttribute('POSITION', p)
    .setAttribute('NORMAL', feld('VEC3', Float32Array.from(nn)))
    .setAttribute('TEXCOORD_0', feld('VEC2', Float32Array.from(bild)))
    .setIndices(feld('SCALAR', Uint16Array.from(index)))
  szene.addChild(d.createNode(name).setMesh(d.createMesh(name).addPrimitive(teil)))
  console.log(name, index.length/3, p.getMax([]).map((v,k) => (v-p.getMin([])[k]).toFixed(2)))
}
for (const [nr, [name, quelle, modell, wahl, nah, fern, anzahl]] of auswahl.entries()) {
  const scan = await io.read('.cache/scans-runde11/'+quelle+'/'+quelle+'.gltf')
  const netz = blaetter(scan.getRoot().listMeshes()[modell].listPrimitives()[0], wahl, name === 'sauerampfer')
  const fein = vereinfachen(netz, nah, wahl.length), grob = vereinfachen(netz, fern, anzahl)
  const lage = await kachel({...netz, vereinfacht:[...fein, ...grob]}, quelle, nr)
  netzSchreiben(name, netz, lage, fein)
  netzSchreiben(name+'Fern', netz, lage, grob)
}
// Viertes Feld der zweiten Zeile: vier aufrechte Austriebe für die
// vorhandenen gekreuzten Karten zwischen den Netzen. Pixel im 1k-Foto.
// Rand schwarz wie bei den Halmnetzen, Halmfuß in der letzten Nutzzeile.
const triebe = [[44,420,153,135],[272,404,205,149],[540,360,200,201],[788,320,180,244]]
for (const [nr,[left,top,width,height]] of triebe.entries()) {
  const x = 768 + (nr%2)*128 + 4, y = 512 + Math.floor(nr/2)*256 + 6
  const pfad = art => '.cache/scans-runde11/grass_bermuda_01/textures/grass_bermuda_01_'+art+'_1k.jpg'
  for (const [art,liste] of Object.entries(atlas)) {
    let karte=sharp(pfad(art==='nor'?'nor_gl':art)).extract({left,top,width,height})
    if (art==='diff') {
      const rgb=await karte.raw().toBuffer(), alpha=Buffer.alloc(width*height)
      for(let j=0;j<alpha.length;j++) {
        const k=3*j
        alpha[j]=Math.min(255,Math.max(0,(Math.max(rgb[k],rgb[k+1],rgb[k+2])-8)*12))
      }
      karte=sharp(await sharp(rgb,{raw:{width,height,channels:3}})
        .joinChannel(alpha,{raw:{width,height,channels:1}}).png().toBuffer())
    }
    const input=await karte.resize(120,244,{fit:'fill'}).png().toBuffer()
    liste.push({input,left:x,top:y})
  }
}
for (const [art, liste] of Object.entries(atlas)) {
  const channels = art === 'diff' ? 4 : 3
  const bild = sharp({create: {width: seite, height: seite, channels, background: '#00000000'}})
  await bild.composite(liste).webp({quality: 93, alphaQuality: 100}).toFile(ziel+'/wiese-'+art+'.webp')
}
await io.write(ziel+'/wiese.glb', d)
