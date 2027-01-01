/**
 * D367: Die Impostor-Ansicht passt zur Bake-Richtung in `tools/baumbau.py`, und das Register trägt je Baum einen
 * Impostor-Rahmen statt einer Fern-GLB.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { baumRaster } from '../src/world/streukarten.js';
import { baueWurzelsohle } from '../src/world/halmsohle.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../src/world/lod.js';
import { vorgabeAn } from '../src/spiel/schalter.js';
import { WURZELFEIN_AN, passeBaumfussAn } from '../src/world/stammfuss.js';
import { baueWindMaterial, windAusHoehe } from '../src/world/windmaterial.js';
import { BLENDER_BAEUME } from '../src/world/baumregister.js';
import { BoxGeometry, Color, Mesh, Ray, ShaderLib, Texture, Triangle, Vector3, type Material, type WebGLRenderer, InstancedMesh, Matrix4, MeshStandardMaterial, PerspectiveCamera, Vector2 } from 'three';
import { begrenzeBaumgruppe, kronenHoehe, verdichteBaumkrone, weltKronenform, type BaumArt } from '../src/world/baum.js';
import { baumAmStandort, blenderBaum } from '../src/world/props.js';
import { impostorAnsicht, impostorGeometrie, type ImpostorRahmen } from '../src/world/impostor.js';

const N = 8;
// Bake: Ansicht i aus Blender-Richtung (cos a, sin a, 0) → three (cos a, 0, −sin a).
for (let i = 0; i < N; i++) {
  const a = 2 * Math.PI * i / N;
  const v = impostorAnsicht(Math.cos(a), -Math.sin(a), 0, N);
  assert.ok(v.misch < 1e-9 || v.misch > 1 - 1e-9, `Ansicht ${i} liegt genau auf einer gebackenen Richtung`);
  assert.equal(v.misch > 0.5 ? v.b : v.a, i, `Ansicht ${i} ohne Drehung`);
}
// Drehung der Instanz: Kamera fest, Baum um θ gedreht = Kamera um −θ im Modell.
const th = 2 * Math.PI * 3 / N;
const v = impostorAnsicht(1, 0, th, N);
assert.equal(v.misch > 0.5 ? v.b : v.a, N - 3, 'Baum um drei Ansichten gedreht = Kamera um drei zurück');
// Zwischen zwei Ansichten: halbe Mischung, Nachbarn modulo n
const h = impostorAnsicht(Math.cos(-Math.PI / N), -Math.sin(-Math.PI / N), 0, N);
assert.equal(h.a, N - 1); assert.equal(h.b, 0); assert.ok(Math.abs(h.misch - 0.5) < 1e-9);

const register = JSON.parse(readFileSync('public/props/baeume.json', 'utf8')) as {
  baeume: { art: BaumArt; variante: number; stufe: string; datei: string; hoehe: number; impostor?: ImpostorRahmen }[] };
for (const art of ['buche', 'fichte'] as const) {
  const fern = register.baeume.filter(b => b.art === art && b.stufe === 'fern');
  assert.equal(fern.length, 4, `${art}: vier Fernbäume`);
  for (const b of fern) {
    assert.ok(b.impostor && b.impostor.ansichten === N, `${b.datei}: Impostor mit ${N} Ansichten`);
    assert.ok(b.impostor.hoehe > 15 && b.impostor.breite > 5, `${b.datei}: Rahmen in Metern`);
    for (const k of ['farbe', 'normal']) readFileSync(`public/material/${b.datei}-${k}.webp`);
    const form = weltKronenform(art, b.hoehe, b.variante);
    assert.equal(kronenHoehe(1.3, form), 1.3, 'Stammfuß und Brusthöhe bleiben am Platz');
    for (let i = 1; i < 500; i++) {
      assert.ok(kronenHoehe(b.hoehe * i / 480, form) > kronenHoehe(b.hoehe * (i - 1) / 480, form),
        'Astetagen bleiben geordnet');
    }
    const fernnetz = impostorGeometrie(b.impostor, form);
    assert.equal(fernnetz.index?.count, 6, 'Der Fernbaum bleibt bei zwei Dreiecken');
    fernnetz.computeBoundingBox();
    assert.ok(fernnetz.boundingBox!.max.x > b.impostor.breite / 2, 'Rahmen nimmt die verbreiterte Krone auf');
    fernnetz.dispose();
    const nahnetz = new BoxGeometry(1, b.hoehe, 1, 1, 20, 1).translate(0, b.hoehe / 2, 0);
    nahnetz.computeBoundingBox();
    const boden = nahnetz.boundingBox!.min.y;
    const dreiecke = nahnetz.index!.count;
    verdichteBaumkrone(nahnetz, form);
    assert.equal(nahnetz.index!.count, dreiecke);
    // Der Lichttrieb kann nach links wachsen. Die gesamte Breite misst echten Zuwachs unabhängig von seiner Richtung.
    assert.ok(nahnetz.boundingBox!.max.x - nahnetz.boundingBox!.min.x > 1.10, 'Kronenbereich wird sichtbar breiter');
    assert.equal(nahnetz.boundingBox!.min.y, boden);
    assert.ok(nahnetz.getAttribute('normal').array.every(Number.isFinite));
    nahnetz.dispose();
  }
}
console.log('✓ impostor: Ansichten, Atlanten und verformte Kronen in allen acht Varianten geprüft');

for (const [art, variante, dateiname, unten, oben, bhdMin, bhdMax] of [
  ['fichte',4,'jungfichte',5,9,.10,.21], ['buche',4,'jungbuche',5,9,.10,.21],
  ['buche',5,'moorbirke',12,20,.22,.46], ['buche',6,'jungmoorbirke',3,6,.05,.14], ['fichte',5,'weisstanne',24,36,.40,.80],
  ['fichte',6,'jungweisstanne',6,11,.12,.26],
] as const) {
  for (const stufe of ['nah','mittel','fern'] as const) {
    const b = blenderBaum(art, variante, stufe)!;
    assert.equal(b.datei, `baum-${dateiname}-0-${stufe}`);
    assert.ok(b.hoehe >= unten && b.hoehe <= oben && b.bhd! > bhdMin && b.bhd! < bhdMax);
    if (stufe === 'fern') {
      assert.equal(b.impostor?.ansichten, 8);
      for (const kanal of ['farbe','normal']) readFileSync(`public/material/${b.datei}-${kanal}.webp`);
    } else {
      const datei = readFileSync(`public/props/${b.datei}.glb`);
      const json = JSON.parse(datei.toString('utf8', 20, 20 + datei.readUInt32LE(12)));
      const attr = json.meshes[0].primitives[0].attributes;
      for (const name of ['POSITION','NORMAL','TEXCOORD_0','COLOR_0']) assert.ok(Number.isInteger(attr[name]));
    }
  }
}
// Große Karten fielen vom Weg aus als gezackte Flächen auf. Am tatsächlichen GLB
// messen, da die Dezimierung oder ein neuer Bake den Endtrieb wieder aufziehen könnte.
for (const [art, variante] of [['buche',0],['fichte',3],['fichte',5],['fichte',6]] as const) {
  const b = blenderBaum(art, variante, 'nah')!;
  const datei = readFileSync(`public/props/${b.datei}.glb`);
  const jsonEnde = 20 + datei.readUInt32LE(12);
  const json = JSON.parse(datei.toString('utf8', 20, jsonEnde));
  const roh = datei.subarray(jsonEnde + 8);
  const teil = json.meshes[0].primitives[0];
  const kanal = (nr: number) => {
    const a = json.accessors[nr], d = json.bufferViews[a.bufferView];
    return { ...a, start: (d.byteOffset ?? 0) + (a.byteOffset ?? 0) };
  };
  const ind = kanal(teil.indices), pos = kanal(teil.attributes.POSITION), farbe = kanal(teil.attributes.COLOR_0);
  assert.equal(pos.componentType,5126, 'Position aus Float32');
  assert.ok([5121,5123].includes(farbe.componentType) && farbe.normalized);
  const blatt = (v: number) => farbe.componentType === 5123 ? roh.readUInt16LE(farbe.start + v*8 + 6) > 32767
    : roh[farbe.start + v*4 + 3] > 127;
  const index = (i: number) => ind.componentType === 5123 ? roh.readUInt16LE(ind.start + i*2) : roh.readUInt32LE(ind.start + i*4);
  const ecke = (v: number, achse: number) => roh.readFloatLE(pos.start + v*12 + achse*4);
  let max = 0, messungen = 0, tiefsteNadeln = 1, zweigeUnten = 0, zweigeOben = 0;
  for (let i=0; i<ind.count; i+=3) {
    const v = [index(i),index(i+1),index(i+2)];
    if (!v.every(blatt)) continue;
    for (let k=0; k<3; k++) {
      const a=v[k], z=v[(k+1)%3];
      const hoehenanteil = ecke(a,1) / b.hoehe;
      tiefsteNadeln = Math.min(tiefsteNadeln, hoehenanteil);
      if (hoehenanteil < .28) zweigeUnten++;
      if (hoehenanteil > .84) zweigeOben++;
      max = Math.max(max,Math.hypot(ecke(a,0)-ecke(z,0),ecke(a,1)-ecke(z,1),ecke(a,2)-ecke(z,2)));
      messungen++;
    }
  }
  if (art === 'fichte' && variante === 6) {
    assert.ok(tiefsteNadeln < .13 && zweigeUnten > zweigeOben,
      'Jungtanne trägt die dichten unteren Quirle und einen schmal auslaufenden Wipfel');
  }
  if (art === 'fichte' && variante === 5) assert.ok(tiefsteNadeln > .31, 'Alttanne mit ausreichend freiem Schaft');
  assert.ok(messungen > 100 && max < 3.1, `${b.datei}: längste Kante einer Zweiggruppe ${max.toFixed(2)} m`);
}
let jungeMoorbirken = 0, alteMoorbirken = 0, tannen = 0, jungtannen = 0;
for (let i=0; i<2000; i++) {
  const x = i%60*6.3, z = Math.floor(i/60)*8.7;
  assert.equal(baumAmStandort('nadelbaum', i%4, 'moor', x,z,.3,false), null);
  const baum = baumAmStandort('laubbaum',i%4,'moor',x,z,.3,true)!;
  if (baum.variante === 5) alteMoorbirken++;
  if (baum.variante === 6) jungeMoorbirken++;
  const nadel = baumAmStandort('nadelbaum',i%4,'wald',x,z,.4,false,true);
  if (nadel?.variante === 5) tannen++;
  if (nadel?.variante === 6) jungtannen++;
  assert.ok((baumAmStandort('nadelbaum',i%4,'wald',x,z,.4,false,false)?.variante ?? 0) < 5);
}
assert.ok(jungeMoorbirken > 100 && alteMoorbirken > 100 && tannen > 20 && jungtannen > 10);
console.log('✓ Jungbäume, Moorbirkenalter, Tannenstandort und registrierte GLBs in allen drei Stufen geprüft');

// Am Bildrand und im Schattenpass müssen verschiedene Instanzbereiche desselben Puffers funktionieren.
const instanzen = new InstancedMesh(new BoxGeometry(2, 8, 2), new MeshStandardMaterial(), 3);
instanzen.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -12));
instanzen.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -100));
instanzen.setMatrixAt(2, new Matrix4().makeTranslation(12, 0, 0));
const spielblick = new PerspectiveCamera(55, 1, .1, 150);
const sonnenblick = spielblick.clone(); sonnenblick.rotation.y = -Math.PI / 2;
spielblick.updateMatrixWorld(); sonnenblick.updateMatrixWorld();
const aufheben = begrenzeBaumgruppe(instanzen, new Vector2(50, 24));
const vorFarbe = instanzen.onBeforeRender as (...werte: unknown[]) => void;
const nachFarbe = instanzen.onAfterRender as (...werte: unknown[]) => void;
const vorTiefe = instanzen.onBeforeShadow as (...werte: unknown[]) => void;
const nachTiefe = instanzen.onAfterShadow as (...werte: unknown[]) => void;
vorFarbe(null, null, spielblick);
assert.equal(instanzen.count, 1, 'Verdeckte und bereits abgegebene hintere Einträge sparen');
nachFarbe();
vorTiefe(null, null, spielblick, spielblick);
assert.equal(instanzen.count, 2, 'Eine bereits abgegebene Krone wirft weiter Schatten');
nachTiefe();
vorTiefe(null, null, spielblick, sonnenblick);
assert.equal(instanzen.count, 3, 'Seitlicher Baum bleibt für die Sonnenkamera erhalten');
nachTiefe();
assert.equal(instanzen.count, 3, 'Instanzbestand nach dem letzten Pass ungekürzt');
aufheben();

// D1826. Raumlage derselben GLBs wie in useNormiertesPropMesh, einschließlich
// Knotenmatrix. Das Gelände schneidet beide Rasterdiagonalen und einen Feldweg.
assert.equal(WURZELFEIN_AN, true);
assert.equal(vorgabeAn('wurzelfein','?wurzelfein=0'), false);
const hang: HoehenFeld = {
  wasserTiefe:()=>0, nass:()=>0, teiche:[], biom:()=>'wald', bodenfarbe:(_x,_z,ton)=>ton,
  breiteMeter: 1264.75, tiefeMeter: 1100.1,
  hoehe: (x:number,z:number) => 112 + .31*x - .24*z + .08*Math.abs(x-z),
  feldwegrelief: { umfasst: (x:number,z:number,r:number) => Math.abs(x) < 3+r,
    versatz: (x:number) => -.08*Math.max(0,1-Math.abs(x-1)) },
};
const sohle = baueWurzelsohle(hang);
function boden(x:number,z:number) {
  const { data, width } = sohle.karte.image;
  assert.ok(data instanceof Float32Array);
  const u=(x-sohle.ursprung.x)/sohle.schritt, v=(z-sohle.ursprung.y)/sohle.schritt;
  const i=Math.floor(u), j=Math.floor(v), a=u-i, b=v-j;
  const k=4*(((j%width+width)%width)*width+(i%width+width)%width);
  assert.ok(data[k+3]>1, 'beide Dreiecke belegt');
  return data[k] + data[k+1]*a + data[k+2]*b + (data[k+3]-128)*Math.max(0,a+b-1);
}
for (const x of [0,5,-12,235,-334,0]) {
  sohle.nachziehen(x,x);
  for (const d of [-89,0,89]) assert.ok(Math.abs(boden(x+d,x-d)-hoeheAufFlaeche(hang,x+d,x-d))<.0001);
}
// Am Ortsrelief gelten Viertelmeter-Dreiecke, auch nach erneutem Überrollen
// derselben Plätze durch eine Kachel ohne Bäume.
const ortsfeld={...hang,feinrelief:{umfasst:()=>true,versatz:(x:number)=>.13*Math.abs(x%1)}};
const klein=baueWurzelsohle(ortsfeld,baumRaster([{x:0,z:0,nadel:true,krone:2.3}]));
assert.equal(klein.schritt,.25);
for (const x of [0,klein.anzahl*4,0]) {
  klein.nachziehen(x,0);
  assert.equal(klein.rahmen.x<=0 && klein.rahmen.z>0,x===0);
}
klein.karte.dispose();
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const drehung = new Matrix4().makeRotationY(.86).scale(new Vector3(1.35,1.08,1.35));
drehung.setPosition(.23,hang.hoehe(.23,-.36),-.36);
for (const b of BLENDER_BAEUME.filter(b=>b.stufe!=='fern')) {
  const daten = readFileSync('public/props/'+b.datei+'.glb');
  const {scene} = await lader.parseAsync(Uint8Array.from(daten).buffer,'');
  scene.updateMatrixWorld(true);
  const m = scene.getObjectByProperty('isMesh',true);
  assert.ok(m instanceof Mesh);
  const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
  verdichteBaumkrone(g,weltKronenform(b.art,b.hoehe,b.variante));
  windAusHoehe(g,b.hoehe);
  const vorher = g.clone();
  const ausgang = structuredClone(g.attributes);
  assert.equal(passeBaumfussAn(g,false),0);
  assert.deepEqual(structuredClone(g.attributes),ausgang);
  const anzahl = passeBaumfussAn(g,true);
  assert.deepEqual(g.index.array,vorher.index.array);
  assert.ok(b.stufe==='nah' ? anzahl>=4 && anzahl<=7 : anzahl===0,b.datei);
  const p=g.attributes.position, gewicht=g.attributes.aWurzel;
  let geerdet=0;
  for(let i=0;i<p.count;i++) {
    if (p.getY(i)>=1.2) assert.equal(gewicht.getX(i),0);
    if (gewicht.getX(i)!==1) continue;
    assert.equal(g.attributes.aWind.getX(i),0);
    const ort=new Vector3().fromBufferAttribute(p,i).applyMatrix4(drehung);
    const hub=boden(ort.x,ort.z)-drehung.elements[13];
    const ueberGrund=ort.y+hub-hoeheAufFlaeche(hang,ort.x,ort.z);
    assert.ok(Math.abs(ueberGrund-1.08*p.getY(i))<.0001, b.datei);
    if(ueberGrund<0) geerdet++;
  }
  assert.ok(geerdet>0);
  if (!anzahl) continue;
  // Erste geänderte Ecke ist die Schulter am ersten Ring.
  let start=0;
  while(start<p.count && p.getY(start)===vorher.attributes.position.getY(start)) start++;
  // baumbau.py erstellt zuerst das Stammnetz, danach die offenen Wurzelringe.
  // Unabhängig vom Umbau vom Ring nach außen gegen den ursprünglichen Stamm prüfen.
  type Stammflaeche = {a:number; b:number; c:number; dreieck:Triangle};
  const haut: Stammflaeche[] = [];
  const ecke = (i:number)=>new Vector3().fromBufferAttribute(vorher.attributes.position,i);
  const normale = (i:number)=>new Vector3().fromBufferAttribute(vorher.attributes.normal,i);
  for(let j=0;j<vorher.index.count;j+=3) {
    const [a,b,c]=vorher.index.array.subarray(j,j+3);
    if(Math.max(a,b,c)>=start || Math.min(p.getY(a),p.getY(b),p.getY(c))>1.2) continue;
    haut.push({a,b,c,dreieck:new Triangle(ecke(a),ecke(b),ecke(c))});
  }
  for(let n=0;n<anzahl;n++,start+=80) {
    const breite=ecke(start).distanceTo(ecke(start+4));
    for(let i=start;i<start+40;i++) {
      const ort=new Vector3().fromBufferAttribute(p,i);
      const richtung=ort.clone().setY(0).normalize();
      const strahl=new Ray(ort.clone().addScaledVector(richtung,b.hoehe),richtung.negate());
      const treffer=new Vector3();
      const f: Stammflaeche | undefined=haut.find(({dreieck:d})=>strahl.intersectTriangle(d.a,d.b,d.c,false,treffer)
        && treffer.dot(ort.clone().setY(0))>0); // gegenüberliegende Stammseite ausschließen
      if(i<start+8) {
        assert.ok(f,b.datei+' · Stamm vor offener Ringkante');
        assert.ok(Math.hypot(ort.x,ort.z)<=.85001*Math.hypot(treffer.x,treffer.z),b.datei+' · Ring im Wulst');
      }
      if(!f || (i>=start+8 && ort.distanceTo(treffer)>breite*.1)) continue;
      const w=new Vector3();
      f.dreieck.getBarycoord(treffer,w);
      const rinde=normale(f.a).multiplyScalar(w.x).addScaledVector(normale(f.b),w.y).addScaledVector(normale(f.c),w.z).normalize();
      const anlauf=new Vector3().fromBufferAttribute(g.attributes.normal,i);
      assert.ok(anlauf.dot(rinde)>.99,b.datei+' · keine harte Lichtkante am Austritt');
    }
    for(let i=start;i<start+80;i+=8) {
      for(const k of [0,4,5,6,7]) assert.ok(p.getY(i+k)<0, b.datei+' · Flanken und Sohle im Hang');
    }
    const ruecken=(j:number)=>p.getY(start+8*j+2);
    assert.ok(ruecken(0)>0 && ruecken(7)<0 && ruecken(8)>0 && ruecken(9)<0);
    if (b.variante<4) assert.ok(Math.abs(ruecken(5)-.048)<1e-6,'single_root bei 0,89 m');
  }
}
const windwerte = {amplitude:.55,randFarbe:new Color(),randStaerke:0,loecher:.42,
  rinde:'fichte' as const,triebkarte:new Texture()};
for (const aktiv of [false,true]) {
  const satz=baueWindMaterial({...windwerte,wurzelsohle:aktiv ? sohle : undefined});
  for (const m of [satz.material,satz.tiefe!]) {
    const shader={...(m===satz.material ? ShaderLib.standard : ShaderLib.depth),uniforms:{}};
    m.onBeforeCompile(shader as Parameters<Material['onBeforeCompile']>[0],{} as WebGLRenderer);
    assert.equal(shader.vertexShader.includes('transformed.y += wurzelHub'),aktiv);
    assert.equal('uHalmsohle' in shader.uniforms,aktiv);
    assert.equal(shader.fragmentShader.includes('uWurzelerde'),aktiv && m===satz.material);
  }
}
sohle.karte.dispose();
console.log('✓ Wurzelprofile und Bodenkontakt, beide Baumstufen und Schatten, Vorgabe unverändert');
