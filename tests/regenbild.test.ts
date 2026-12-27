/** D1666. Werkstoff, Aufsicht, Abfluss und echte Shader-Hooks ohne WebGL. */
import './ohne-regenbild.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { Regenbilddaten } from '../src/data/schema.js';
import { PHYSIK } from '../src/engine/physik.js';
import { REGENWERTE as R, WASSER_F0, laufhoehe, fuelleMulden, schlagregenneigung, sichtbaresWasser, stoffnaesse } from '../src/engine/regenbild.js';
import { wetterBei, WETTERWERTE } from '../src/engine/wetter.js';
import { falltempoLuft } from '../src/engine/windphysik.js';
import { baueRegen } from '../src/scenes/Regenfall.js';
import { regenbildAn } from '../src/spiel/region.js';
import { WETTER } from '../src/spiel/wetter.js';
import { istStartsuche, spielstartAdresse } from '../src/spieler/controller.js';
import { baueQuerschnittMaterial, baueWegMaterial } from '../src/world/bandmaterial.js';
import { wiesenmaterial } from '../src/world/bergwiesenbau.js';
import { baueBodenMaterial } from '../src/world/bodenmaterial.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { baueGrasteppich } from '../src/world/grasteppich.js';
import { baueHausMaterial } from '../src/world/hausmaterial.js';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { REGENDECKE } from '../src/world/regenlicht.js';
import { mitRegenfilm, setzeRegenmaterial } from '../src/world/regenmaterial.js';
import { Regenschutz } from '../src/world/regenschutz.js';
import { baumRaster } from '../src/world/streukarten.js';
import { baueWindMaterial } from '../src/world/windmaterial.js';

const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt);
feld.feldwegrelief = baueFeldwegrelief(welt, feld);
const wetter = (tag: number) => wetterBei(WETTERWERTE.saat, tag*TAG_SEKUNDEN, welt.hoeheMin);
const trocken = wetter(.24), regen = wetter(.4), danach = wetter(.6);

test('Vorgabe an, jeder der beiden Schalter nimmt den Regen weg, auch beim Neustart. Drei feste Kalenderstände', () => {
  for (const suche of ['', '?regenbild=1', '?wetter=1']) assert(regenbildAn(suche));
  for (const suche of ['?wetter=0', '?regenbild=0', '?wetter=0&regenbild=1']) assert(!regenbildAn(suche));
  const aus = '?wetter=0&regenbild=0';
  assert(istStartsuche(aus) && istStartsuche('?regenbild=0'));
  assert.equal(spielstartAdresse(aus+'&zeit=0.4'), '/'+aus);
  assert.equal(spielstartAdresse('?wetter=1&zeit=0.4'), '/');
  assert.equal(sichtbaresWasser(trocken), 0);
  assert.equal(regen.regenMmH, WETTERWERTE.lagen.landregen.regenMmH);
  assert.equal(danach.regenMmH, 0);
  assert(sichtbaresWasser(danach) > R.mulde.abNaesse);
});

test('Porenverlust, Rauheit und verschiedene Zeitkonstanten im dünnen Film', () => {
  Regenbilddaten.parse(R);
  const s = R.stoffe;
  for (const v of Object.values(s)) {
    assert(v.poren >= 0 && v.poren < 1 && v.film >= 0 && v.film < 1 && v.trockenH > 0);
    assert(v.trockenH <= WETTERWERTE.wasser.bodenH);
  }
  for (const art of ['erde','putz','holz'] as const) {
    assert(s[art].poren > s.metall.poren && s[art].film > s.glas.film);
    const nachTau = Math.exp(-s[art].trockenH / WETTERWERTE.wasser.bodenH);
    assert(Math.abs(stoffnaesse(art, nachTau, 0) - 1/Math.E) < 1e-10);
  }
  assert(stoffnaesse('holz', .6, 0) > stoffnaesse('dach', .6, 0));
  assert(stoffnaesse('dach', .6, 0) > stoffnaesse('blatt', .6, 0));
  assert(!Regenbilddaten.safeParse({...R, stoffe: {...s, erde: {...s.erde, film: 1.1}}}).success);
  assert(!Regenbilddaten.safeParse({...R, aufhellung: {...R.aufhellung, weg: 0}}).success);
  assert(!Regenbilddaten.safeParse({...R, fassade: {...R.fassade, laufbreiteM: 0}}).success);
  assert(!Regenbilddaten.safeParse({...R, mulde: {...R.mulde, himmelsanteil: 1.1}}).success);
  assert(!Regenbilddaten.safeParse({...R, fall: {...R.fall, strichBelichtungS: -1}}).success);
  assert(!Regenbilddaten.safeParse({...R, fall: {...R.fall, strichDichte: 1.01}}).success);
  assert(!Regenbilddaten.safeParse({...R, grashimmel: {...R.grashimmel, blauZuGruen: 0}}).success);
  assert(!Regenbilddaten.safeParse({...R, mulde: {...R.mulde, kroneS: 0}}).success);
  assert(!Regenbilddaten.safeParse({...R, mulde: {...R.mulde, kronenglanz: 1.1}}).success);
});

test('Grashimmel kühlt das Gras bei gleicher linearer Leuchtdichte, ohne es zu bereifen', () => {
  // Am Spielbild gewählt (D1666, 27.12.2026). Der Abgleich auf das Mittel des
  // Zielbilds ergab milchiges Gras, weil dort der braune Weg mitgemessen war.
  const linear = (r: number, g: number, b: number) => new THREE.Color().setRGB(r/255,g/255,b/255,THREE.SRGBColorSpace);
  const vorher = linear(70,73,42);
  const {rotZuGruen,blauZuGruen} = R.grashimmel;
  const hell = (c: THREE.Color) => .2126*c.r+.7152*c.g+.0722*c.b;
  function bedeckt(c: THREE.Color) {
    const licht = c.clone().multiply(new THREE.Color(rotZuGruen,1,blauZuGruen));
    return licht.multiplyScalar(hell(c)/Math.max(1e-8,hell(licht)));
  }
  const neu = bedeckt(vorher);
  assert(neu.b/neu.g>vorher.b/vorher.g && neu.b/neu.g<1.5*vorher.b/vorher.g);
  const stroh = linear(88,76,45);
  for (const c of [vorher,stroh,new THREE.Color(0)]) {
    assert(Math.abs(hell(bedeckt(c))-hell(c))<1e-12);
  }
  const abstand = (a: THREE.Color, b: THREE.Color) => (a.r/a.g)/(b.r/b.g);
  assert(Math.abs(abstand(neu,bedeckt(stroh))-abstand(vorher,stroh))<1e-12);
});

test('Kurze Kapillar-Schwerewelle, Spritzkrone und begrenztes Streulicht im flachen Blick', () => {
  const m = R.mulde;
  // Dispersionsrelation für eine ebene Wasseroberfläche. Oberflächenspannung
  // 0,073 N/m für kühles Süßwasser gesetzt, Wellenzahl aus dem Shader in rad/m.
  const k = 215, sigma = .073;
  const tempo = Math.sqrt((PHYSIK.schwerkraft/k + sigma*k/PHYSIK.wasserdichte) * Math.tanh(k*m.tiefeM));
  assert(Math.abs(m.ringTempoMs-tempo)<.015);
  assert(m.ringSteigung>.105 && m.ringSteigung/k<.001);
  assert(m.kroneS*m.ringTempoMs<2*Math.PI/k);
  // CIE-Horizont = 3/7 des Himmelsmittels. Die Mischung liegt auch
  // bei streifender Sicht dazwischen, senkrecht bleibt der Zenit erhalten.
  const licht = (sinHoehe: number) => {
    const himmel = (1+2*sinHoehe)*3/7;
    return himmel+Math.max(0,1-himmel)*m.streulicht*(1-sinHoehe)**2;
  };
  assert(licht(0)>3/7 && licht(0)<1);
  assert.equal(licht(1),9/7);
});

test('Schlagregen erreicht die Wand nach der Fallzeit des mittleren Tropfens', () => {
  const {durchmesserMm,cw} = R.fall.tropfen[1];
  const radius = durchmesserMm / 2000, volumen = 4/3 * Math.PI * radius**3;
  const gewicht = (PHYSIK.wasserdichte-PHYSIK.luftdichte)*volumen*PHYSIK.schwerkraft;
  const tempo = Math.sqrt(2*gewicht/(PHYSIK.luftdichte*cw*Math.PI*radius**2));
  // Beispiel mit 3 m Fallweg, waagerechter Wind in m/s.
  for (const wind of [-4,0,4]) {
    assert(Math.abs(3*schlagregenneigung(wind) - wind*(3/tempo)) < 1e-12);
  }
});

test('Fresnel bei senkrechtem Einfall und Massenerhaltung im breiten Radlauf', () => {
  assert(Math.abs(WASSER_F0-.02037)<.00001);
  assert.equal(laufhoehe(0,.01),0);
  assert(laufhoehe(1,.01)>laufhoehe(1,.05));
  assert(laufhoehe(2,.01)>laufhoehe(1,.01));
  for (const gefaelle of [.005,.02,.1]) {
    const h = laufhoehe(regen.regenMmH,gefaelle);
    const v = h**(2/3)*Math.sqrt(gefaelle)/PHYSIK.gerinnerauheit;
    const abfluss = h*R.mulde.laufbreiteM*v;
    const zufluss = regen.regenMmH/1000/3600*R.mulde.einzugM2;
    assert(Math.abs(zufluss-abfluss)<1e-12);
  }
  assert(!Regenbilddaten.safeParse({...R,mulde:{...R.mulde,brechzahl:1}}).success);
});

test('Dachschräge, Traufe, offener Rand, Krone und ersetzte Kachel', () => {
  const schutz = new Regenschutz(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0,3,0, 0,5,4, 4,3,0, 4,5,4], 3));
  g.setAttribute('rolle', new THREE.Float32BufferAttribute([2,2,2,2],1));
  g.setIndex([0,1,2, 1,3,2]);
  schutz.erfasse(g,'haus');
  const kronen = baumRaster([{x:-4,z:0,krone:3,nadel:false}]);
  schutz.aktualisiere(0,0,kronen);
  assert.equal(schutz.dach(2,2.125),4.0625);
  assert.equal(schutz.dach(2,-.25),-Infinity);
  assert.equal(schutz.traufen.length,1);
  assert.equal(schutz.traufen[0].y,3);
  const { data, width } = schutz.karte.image;
  assert(data instanceof Uint16Array);
  const krone = THREE.DataUtils.fromHalfFloat(data[4*((width/2)*width + width/2 - width*4*schutz.rahmen.z)+2]);
  assert.equal(krone,1);
  assert(1-R.dachschutz < 1-R.kronenschutz*krone && R.kronenschutz>0);
  schutz.erfasse(null, 'haus');
  schutz.aktualisiere(0,0,null);
  assert.equal(schutz.dach(2,2.125),-Infinity);
  assert.equal(schutz.traufen.length,0);
  schutz.dispose();
  g.dispose();
});

test('Fensterbank und Zaun aus den Dreiecken, ohne falsche Dachdeckung', () => {
  const schutz = new Regenschutz(), g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, .11,1.05,0, 0,1.05,0],3));
  schutz.erfasseZaun(g,'zaun');
  g.setAttribute('position',new THREE.Float32BufferAttribute([0,5,0, 1,5,0, 1,6,0],3));
  g.setAttribute('rolle',new THREE.Float32BufferAttribute([5,5,5],1));
  g.setAttribute('zustand',new THREE.Float32BufferAttribute([0,1, 0,1, 0,2],2));
  schutz.erfasse(g,'wand');
  schutz.aktualisiere(0,0,null);
  assert.equal(schutz.zaunkanten.length,1);
  assert(Math.abs(schutz.zaunkanten[0].y-1.05)<1e-5);
  assert.equal(schutz.dach(0,0),-Infinity);
  const {data} = schutz.karte.image;
  assert(data instanceof Uint16Array);
  assert.equal(data.filter((v,i)=>i%4===3 && THREE.DataUtils.fromHalfFloat(v)===1).length,2);
  schutz.erfasse(null,'wand');
  schutz.erfasseZaun(null,'zaun');
  schutz.aktualisiere(0,0,null);
  assert.equal(schutz.zaunkanten.length,0);
  assert(data.every(v=>v===0));
  g.dispose(); schutz.dispose();
});

function muldentiefen(h: Float32Array, n: number) {
  const lauf = fuelleMulden(h,n);
  let stand = lauf.next();
  while (!stand.done) stand = lauf.next();
  return stand.value;
}

test('Abfluss am niedrigsten Sattel, kein Stau am Hang, Rückhalt an der Dorfkamera', () => {
  const h = new Float32Array(25).fill(5);
  h[12]=1; h[11]=2; h[10]=0;
  assert.equal(muldentiefen(h,5)[12],1);
  h[11]=0;
  assert.equal(muldentiefen(h,5)[12],0);
  assert(muldentiefen(Float32Array.from(h, (_, i) => i/100),5).every(t => t===0));
  const schutz = new Regenschutz();
  for (let i=0; i<30; i++) schutz.sammleMulden(feld,1423,-1287.7);
  const {data, width} = schutz.mulden.image;
  assert(data instanceof Uint16Array);
  let inSpur = false;
  assert.equal(data.length,width*width*4);
  let offen = false;
  for (let j=0; j<width*width; j++) {
    const x=schutz.ausschnitt.x+((j%width)-(width-1)/2)*.5;
    const z=schutz.ausschnitt.y+(Math.floor(j/width)-(width-1)/2)*.5;
    const tiefe = THREE.DataUtils.fromHalfFloat(data[4*j]);
    const abtrag = THREE.DataUtils.fromHalfFloat(data[4*j+1]);
    assert(Math.abs(abtrag+feld.feldwegrelief!.versatz(x,z))<.0005);
    if (x>1423 && z>-1287.7 && feld.feldwegrelief!.versatz(x,z)<-.04) {
      if (tiefe>R.mulde.saumM) inSpur = true;
      if (tiefe===0 && abtrag>.04) {
        const hang = Math.hypot(THREE.DataUtils.fromHalfFloat(data[4*j+2]),THREE.DataUtils.fromHalfFloat(data[4*j+3]));
        if (hang>0) offen = true;
      }
    }
  }
  assert(inSpur);
  assert(offen,'Zwischen den Senken gibt es auch offene Abschnitte mit Gefälle');
  schutz.dispose();
});

function programm(m: THREE.Material) {
  const quelle = m instanceof THREE.MeshPhongMaterial ? THREE.ShaderLib.phong :
    m instanceof THREE.MeshDepthMaterial ? THREE.ShaderLib.depth : THREE.ShaderLib.standard;
  const sh = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: quelle.vertexShader, fragmentShader: quelle.fragmentShader };
  m.onBeforeCompile(sh as never, {} as THREE.WebGLRenderer);
  return { ...sh, schluessel: m.customProgramCacheKey() };
}

function gleicheProgramme(a: ReturnType<typeof programm>, b: ReturnType<typeof programm>) {
  assert.equal(a.vertexShader,b.vertexShader);
  assert.equal(a.fragmentShader,b.fragmentShader);
  assert.equal(a.schluessel,b.schluessel);
}

test('Beide Shadertexte und Programmschlüssel aus und trocken bytegleich, Film blendet stetig ein', () => {
  const schutz = new Regenschutz();
  const teppich = baueGrasteppich(feld,()=>false,1,6,.5);
  const gras = teppich.mesh.getObjectByProperty('isMesh',true) as THREE.Mesh;
  const baum = baueWindMaterial({amplitude:.55,randFarbe:new THREE.Color(),randStaerke:0,loecher:.42});
  const faelle = [
    [baueBodenMaterial(), 'erde'], [baueWegMaterial(false,true,true), 'weg'],
    [baueQuerschnittMaterial(), 'strasse'], [baueHausMaterial(), 'haus'],
    [wiesenmaterial({value:0},true),'wiese'],
    [gras.material as THREE.Material,'gras'], [baum.material,'baum'], [baum.tiefe!,'baum'],
    [new THREE.MeshPhongMaterial(),'blatt'], [new THREE.MeshStandardMaterial(),'laubkarte'], [new THREE.MeshStandardMaterial(),'fels'],
  ] as const;
  const aus = new THREE.MeshStandardMaterial();
  const altAus = programm(aus);
  mitRegenfilm(aus, 'fels');
  for (const [m,art] of faelle) {
    setzeRegenmaterial(undefined,schutz,1);
    const original = programm(m);
    mitRegenfilm(m,art,true);
    assert.equal(setzeRegenmaterial(trocken,schutz,1),false);
    gleicheProgramme(programm(m),original);
    assert(setzeRegenmaterial(regen,schutz,.001));
    const nass = programm(m);
    assert.deepEqual(programm(aus),altAus);
    assert.notEqual(nass.schluessel,original.schluessel);
    assert(nass.uniforms.uSchauer.value>0 && nass.uniforms.uSchauer.value<.01);
    assert.match(nass.vertexShader,/vRegen =/);
    if (!(m instanceof THREE.MeshDepthMaterial)) assert.match(nass.fragmentShader,/regenFilm = wasserfilm/);
    if (art==='gras') assert.match(nass.vertexShader,/richtungKnick/);
    if (art==='gras') {
      assert(nass.fragmentShader.includes(`halmLicht * vec3(${R.grashimmel.rotZuGruen.toFixed(5)},1.,${R.grashimmel.blauZuGruen.toFixed(5)})`));
      assert.match(nass.fragmentShader,/dot\(halmLicht,hellHalm\).*dot\(halmHimmel,hellHalm\)/);
      assert.match(nass.fragmentShader,/mix\(halmLicht,halmHimmel,uRegendecke\*vRegen.x\)/);
    } else assert.doesNotMatch(nass.fragmentShader,/halmHimmel/);
    if (['erde','weg','gras','wiese','haus'].includes(art)) {
      assert.equal(nass.uniforms.uRegendecke,REGENDECKE);
      assert.match(nass.fragmentShader,/indirectDiffuse \*= 1\. \+ uRegendecke/);
    } else assert.doesNotMatch(nass.fragmentShader,/indirectDiffuse \*= 1\. \+ uRegendecke/);
    if (art==='gras' || art==='wiese') {
      assert.doesNotMatch(nass.fragmentShader,/gruenNass/);
      assert.match(nass.fragmentShader,/farbe \*= 1\.-wirkung.x/);
      assert.match(nass.fragmentShader,/outgoingLight \*= mix\(1\.,anteilNass,fernNass\)/);
    }
    if (art==='wiese') assert.doesNotMatch(nass.vertexShader,/richtungKnick|blattLast/);
    if (art==='weg' || art==='erde') {
      assert.match(nass.fragmentShader,/ueberKies/);
      assert.match(nass.fragmentShader,/naturboden\*freieSicht/);
      assert.match(nass.fragmentShader,/sin\(phase\*215\.\)/);
      assert(nass.fragmentShader.includes(`kronenweg = ${(R.mulde.kroneS*R.mulde.ringTempoMs).toFixed(6)}`));
      assert.match(nass.fragmentShader,/ringpaar\.z\) \* aufloesungNass \* naturboden \* spiegel/);
      assert.match(nass.fragmentShader,/max\(wolkenlicht,uRegenhimmel\),streulicht/);
    } else assert.doesNotMatch(nass.fragmentShader,/kronenweg|aufschlagNass|float streulicht =/);
    if (art==='strasse') assert.doesNotMatch(nass.fragmentShader,/ueberKies|freieSicht|naturboden/);
    if (art==='haus') assert.equal(nass.vertexShader.match(/attribute float rolle;/g)?.length,1);
    if (art==='haus') {
      assert.match(nass.fragmentShader,/nonPerturbedNormal\*mat3/);
      assert.match(nass.fragmentShader,/unterBank/);
      assert.match(nass.fragmentShader,/regenRolle<4.5 \|\| scheibe/);
      assert.match(nass.fragmentShader,/luv.xz -= uFallneigung\*fallweg/);
      assert.match(nass.fragmentShader,/deckungNass = scheibe/);
      assert.equal(nass.uniforms.uFallneigung.value.x,schlagregenneigung(regen.windX));
      assert.equal(nass.uniforms.uFallneigung.value.y,schlagregenneigung(regen.windZ));
      assert.equal(nass.vertexShader.match(/attribute vec2 zustand;/g)?.length,1);
    }
    if (art==='weg') {
      assert.match(nass.fragmentShader,/regenTiefe/);
      assert.match(nass.fragmentShader,/radlaufNass/);
      assert.match(nass.fragmentShader,/textureLod\(uOrtsbild/);
      assert.match(nass.fragmentShader,/tropfenring\(regenXZ/);
      assert.match(nass.fragmentShader,/vPfadprofil.x/);
    }
    if (art==='laubkarte') {
      assert(nass.vertexShader.indexOf('vRegen =') < nass.vertexShader.indexOf('#include <project_vertex>'));
      assert.doesNotMatch(nass.vertexShader,/blattLast/);
    }
    if (art==='erde') {
      assert.doesNotMatch(nass.fragmentShader,/samplerCube uOrtsbild/);
      assert.match(nass.vertexShader,/textureLod\(uOrtsbild/);
    }
    if ((art==='baum' || art==='gras' || art==='laubkarte') && !(m instanceof THREE.MeshDepthMaterial)) {
      assert.match(nass.fragmentShader,/glattNass \*= nahNass/);
      assert.match(nass.fragmentShader,/min\(outgoingLight,uRegenHorizont/);
    }
    assert(setzeRegenmaterial(danach,schutz,30));
    assert(!setzeRegenmaterial(trocken,schutz,30));
    const wiederTrocken = programm(m);
    gleicheProgramme(wiederTrocken,original);
    assert.equal(wiederTrocken.uniforms.uFilm,nass.uniforms.uFilm);
    m.dispose();
  }
  aus.dispose(); teppich.dispose(); schutz.dispose();
});

test('Falltempo aus Kräftegleichgewicht, Wind, drei Schichten, Bewegungsreduktion und Ausregnen', t => {
  const schutz = new Regenschutz(), kamera = new THREE.Vector3(1423,15.25,-1287.7);
  const vorher = WETTER.aktuell;
  t.after(() => { WETTER.aktuell = vorher; schutz.dispose(); });
  const vorliebe = {matches:false};
  const alt = Object.getOwnPropertyDescriptor(globalThis,'matchMedia');
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>vorliebe});
  t.after(() => { if (alt) Object.defineProperty(globalThis,'matchMedia',alt); else Reflect.deleteProperty(globalThis,'matchMedia'); });
  const r = baueRegen(feld,schutz);
  t.after(r.aufraeumen);
  assert.equal(r.gruppe.children.length,2);
  assert.equal(R.fall.schichten.length,3);
  const striche = r.gruppe.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
  const bahn = striche.geometry.getAttribute('aBahn');
  const tempo = R.fall.tropfen.map(({durchmesserMm,cw}) => falltempoLuft(durchmesserMm/1000,PHYSIK.wasserdichte,cw));
  assert(Math.abs(tempo[0]-4.02)<.01 && tempo.every(v=>v>=4 && v<=9));
  assert(tempo[2]>tempo[1] && tempo[1]>tempo[0]);
  // Freier Fall mit Endtempo, vertikale Strichlänge in m ohne Wind. 1/50 s ist die Bildzeit.
  assert(R.fall.strichBelichtungS<=1/50 && tempo[2]*R.fall.strichBelichtungS<.17);
  assert(R.fall.schichten[0].anzahl>1050 && R.fall.schichten[1].anzahl>2850);
  assert(R.fall.streukreisM<.004);
  assert(striche.material.vertexShader.includes(`const float offen = ${R.fall.strichBelichtungS.toFixed(6)};`));
  assert.match(striche.material.fragmentShader,/6\. \/ 7\./);
  assert.equal(striche.geometry.instanceCount,R.fall.schichten.reduce((n,s)=>n+s.anzahl,0));
  for (let i=0; i<bahn.count; i++) assert(tempo.some(v=>Math.abs(v-bahn.getZ(i))<1e-5));
  assert.match(striche.material.vertexShader,/kopf.y <= dachHoehe\(kopf\)/);
  WETTER.aktuell = regen;
  r.schritt(kamera,.01);
  const spritzer = r.gruppe.children[1] as THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
  const start = spritzer.geometry.getAttribute('aOrt'), v = spritzer.geometry.getAttribute('aBahn');
  for (let i=0; i<3; i++) {
    assert.equal(start.getX(i),start.getX(0));
    assert.equal(start.getY(i),start.getY(0));
    assert.equal(start.getZ(i),start.getZ(0));
    assert(v.getY(i)>0 && v.getY(i)<=R.fall.spritzerMs);
    assert(v.getY(i)**2/(2*PHYSIK.schwerkraft)<.08);
  }
  assert.match(spritzer.material.vertexShader,/log\(cosh\(t \/ tau\)\)/);
  assert.match(spritzer.material.vertexShader,/const float offen = 0\.018000;/);
  const dicht = r.u.dichte.value;
  assert.equal(dicht,.72);
  assert.equal(r.u.strichDichte.value,.9);
  assert.match(striche.material.vertexShader,/aOrt.w, strichDichte\)/);
  assert.match(spritzer.material.vertexShader,/aBahn.y, dichte\)/);
  // Unveränderte Instanzen, zusätzliche Striche nur aus der Reserve.
  const lose = striche.geometry.getAttribute('aOrt');
  let anfang = 0;
  for (const schicht of R.fall.schichten) {
    let vorher = 0, jetzt = 0;
    for (let i=anfang; i<anfang+schicht.anzahl; i++) {
      if (lose.getW(i)<=dicht) vorher++;
      if (lose.getW(i)<=r.u.strichDichte.value) jetzt++;
    }
    assert(jetzt>vorher && jetzt<schicht.anzahl);
    anfang += schicht.anzahl;
  }
  assert(r.gruppe.visible);
  assert.equal(r.u.wind.value.x,regen.windX);
  assert.equal(r.u.wind.value.y,regen.windZ);
  vorliebe.matches = true;
  r.schritt(kamera,.01);
  assert.equal(r.u.dichte.value,dicht*R.fall.reduziert);
  assert.equal(r.u.strichDichte.value,R.fall.strichDichte*R.fall.reduziert);
  WETTER.aktuell = danach;
  r.schritt(kamera,1);
  assert(r.gruppe.visible && r.u.menge.value>0 && r.u.menge.value<1);
  r.schritt(kamera,1);
  assert(!r.gruppe.visible);
});
