/** D1840 · SI-Proben am Stoffstreifen und am Saumpendel, dann das gepackte Kleid mit Spielclips. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { StoffgangDaten, type Stoffwert } from '../src/data/schema.js';
import { H, Saumpendel, Stoffbahn, ort } from '../src/figur/stoffgang.js';
import { FIGUR, G } from '../src/figur/werte.js';
import { baueKleiderfall, naherKleiderfall, stoffgangGewaehlt } from '../src/spieler/kleiderfall.js';
import { ladeHeld } from '../tools/mess/standmasse.js';

const daten = StoffgangDaten.parse(FIGUR.stoffgang);
const { feldjacke, leinenhemd } = daten.stoffe;
const datei = 'public/figuren/held/gangkleid/w-waldlaeufer-fein.glb';

test('D1840 · Überhang bis 41,5° zur Waagerechten, halbe freie Länge ist die Biegelänge', () => {
  for (const [name,stoff] of Object.entries(daten.stoffe)) {
    let kurz = .01, lang = .09;
    for (let k=0; k<8; k++) {
      const l = (kurz+lang)/2, n = 6;
      const b = new Stoffbahn({ spalten: 1, fest: 2, stoff, breite: .02,
        punkte: Array.from({length:n+2},(_,i)=>ort((i-1)*l/n)) });
      // Millimetermaschen der Laborprobe verlangen mehr Iterationen als das Kleid.
      for (let t=0; t<200; t++) b.schritt(0,0,0,[],0,100);
      const {x,y} = b.punkte.at(-1)!.p;
      if (Math.atan2(-y,x)>41.5*Math.PI/180) lang = l; else kurz = l;
    }
    const c = (kurz+lang)/4;
    assert(Math.abs(c/stoff.biegelaenge-1)<.1, name+' '+c+' m');
  }
});

test('D1840 · freier Fall und Schwingzeit eines frei aufgehängten Streifens ohne Luft oder innere Dämpfung', () => {
  const stoff = { ...feldjacke, daempfung: 0 }, l = .5;
  for (const fest of [0,1]) {
    const b = new Stoffbahn({ spalten: 1, fest, stoff, breite: .04,
      punkte: Array.from({length:9},(_,i)=>ort(.05*l*i/8,-l*i/8)) });
    const spitze = b.punkte.at(-1)!, durchgang: number[] = [];
    for (let j=1; j<=240; j++) {
      b.schritt(0,0,0,[],0,24);
      if (!fest) assert(Math.abs(spitze.v.y/(j*H)+9.81)<1e-5);
      if (spitze.alt.x>0 && spitze.p.x<=0) durchgang.push(j*H);
    }
    // Kleiner Ausschlag, homogener Streifen: Trägheitsmoment m L²/3, Schwerpunkt L/2.
    if (fest) assert(Math.abs((durchgang[1]-durchgang[0])/(2*Math.PI*Math.sqrt(2*l/(3*G)))-1)<.1, durchgang.join(','));
  }
});

test('D1840 · im gleichen Wind hebt Leinen früher ab und weht weiter aus, Nässe erhöht seine Masse', () => {
  function blase(stoff: Stoffwert, nass = 0) {
    const b = new Stoffbahn({ stoff, spalten: 3, fest: 3,
      punkte: Array.from({length:15},(_,i)=>ort(.05*(i%3),-.05*Math.floor(i/3))) });
    const ecke = b.punkte.at(-1)!;
    let beginn = Infinity, weit = 0;
    for (let i=0; i<180; i++) {
      b.schritt(0,2,nass);
      if (ecke.p.z>.005) beginn = Math.min(beginn,i);
      weit = Math.max(weit,ecke.p.z);
    }
    return { beginn, weit, kg: 1/ecke.w };
  }
  const hemd = blase(leinenhemd), jacke = blase(feldjacke);
  assert(hemd.beginn<jacke.beginn && hemd.weit>jacke.weit);
  assert(Math.abs(blase(leinenhemd,.5).kg/hemd.kg-1.2)<1e-6);
  assert(Math.abs(blase(leinenhemd,2).kg/hemd.kg-1.4)<1e-6);
});

test('D1840 · Wind, nasses Pendel und Anschlag am Körper', ()=>{
  const trocken=new Saumpendel(.2,.35,feldjacke,leinenhemd);
  const nass=new Saumpendel(.2,.35,feldjacke,leinenhemd);
  for(let i=0;i<8;i++) {
    trocken.schritt(0,G,3,0,0);
    nass.schritt(0,G,3,1,0);
  }
  assert(trocken.winkel>nass.winkel && nass.winkel>0);
  trocken.schritt(0,G,-3,0,.2);
  assert(trocken.winkel>=.2);
  trocken.schritt(10000,G,0,0,0);
  assert.equal(trocken.winkel,trocken.grenze);
});

test('D1840 · Vorgabe, gepacktes D1845, gemeinsames Skelett, Schatten, Ortswechsel und Rückbau',async ()=>{
  assert(!stoffgangGewaehlt('') && !stoffgangGewaehlt('?stoffgang=0') && stoffgangGewaehlt('?stoffgang=1'));
  const {scene}=await ladeHeld('w',false,datei);
  const m=scene.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
  const h=scene.getObjectByName('Schattenhuelle') as T.SkinnedMesh;
  const original=m.geometry, haut=m.skeleton, licht=m.material as T.Material;
  const alt=baueKleiderfall(scene)!;
  assert.equal(m.morphTargetInfluences?.length,6);
  assert(!alt.rechnung);
  const formen=m.geometry;
  alt.loese();
  const fall=baueKleiderfall(scene,true)!, r=fall.rechnung!;
  assert.equal(m.geometry.index,original.index);
  assert.equal(m.skeleton,haut);
  for(const [name,wert] of Object.entries(original.attributes)) assert.equal(m.geometry.attributes[name],wert);
  assert.equal(r.skelett.bones.length,2*(daten.ketten.huefte.zahl+8+1)+2);
  assert.equal(r.ketten.filter(k=>k.art==='tuch').length,8);
  assert.equal(r.kapseln.length,6);
  for(const k of r.ketten) {
    assert.equal(k.oben.parent,k.eltern);
    if(k.unten) assert.equal(k.unten.parent,k.oben);
  }
  const {saumZone,_stueck}=m.geometry.attributes;
  const namen:string[]=m.userData.stuecke;
  for(let i=0;i<_stueck.count;i++) {
    if(/^(Hemdschoss|Tasche|Klappe)/.test(namen[_stueck.getX(i)])) assert.equal(saumZone.getX(i),1);
  }
  for(const material of [licht,m.customDepthMaterial!,h.customDepthMaterial!]) {
    const sh={uniforms:{} as Record<string,{value:unknown}>,vertexShader:material===licht ? T.ShaderLib.standard.vertexShader : T.ShaderLib.depth.vertexShader};
    material.onBeforeCompile(sh as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    assert.equal(sh.uniforms.uSaum.value,r.palette);
    assert(sh.vertexShader.includes('saumHaut * vec4(transformed') && !sh.vertexShader.includes('gl_VertexID'));
  }
  for (const dt of [0,H/2,H/2,1/60,.14,1/60]) {
    scene.position.z+=dt;
    fall.schritt(dt,scene.position,0);
    assert(r.palette.every(a=>a.elements.every(Number.isFinite)));
  }
  assert(r.ketten.some(k=>k.winkel>0));
  scene.position.x+=20;
  fall.schritt(H,scene.position,0);
  const eins=new T.Matrix4();
  assert(r.palette.every(a=>a.elements.every((x,j)=>Math.abs(x-eins.elements[j])<1e-8)));
  fall.loese();
  assert.equal(m.geometry,original);
  assert(r.ketten.every(k=>!k.oben.parent));
  const aus=baueKleiderfall(scene)!;
  assert.equal(m.geometry,formen);
  aus.loese();
});

test('D1840 · Ausschlag der freien Kanten und Beruhigung nach dem Halt',async ()=>{
  const {scene,clips}=await ladeHeld('w',false,datei,true), mixer=new T.AnimationMixer(scene);
  const fall=baueKleiderfall(scene,true)!, m=fall.rechnung!.m;
  const {position:p,_stueck:id}=m.geometry.attributes;
  const namen:string[]=m.userData.stuecke;
  // Je die letzte Biegelänge. Das Hemd folgt mit seinem längeren Saum
  // demselben Gelenkpaar. Die Grenzen gelten für den Weg am Stoff.
  const teile=['Feldjacke','Hemdschoss','Schultertuch','Kapuzensack'];
  const schnitt=[daten.ketten.huefte.saum,Infinity,daten.ketten.tuch.saum,daten.ketten.kapuze.saum];
  const grenze=[feldjacke,leinenhemd,daten.stoffe.schultertuch,daten.stoffe.kapuze];
  for(let i=0;i<p.count;i++) if(namen[id.getX(i)]==='Hemdschoss') schnitt[1]=Math.min(schnitt[1],p.getY(i));
  const ecken=teile.map((teil,k)=>Array.from({length:p.count},(_,i)=>i)
    .filter(i=>namen[id.getX(i)]===teil && p.getY(i)<schnitt[k]+grenze[k].biegelaenge));
  assert(ecken.every(l=>l.length>0));
  const haut=new T.Vector3(), neu=new T.Vector3();
  mixer.clipAction(clips.find(c=>c.name==='Auf_Stand')!).play();
  mixer.setTime(0);
  for(let j=0;j<=120;j++) fall.schritt(j?H:0,scene.position,0);
  let stand=0;
  for(let i=0;i<p.count;i++){
    m.getVertexPosition(i,haut); fall.verforme!(m,i,neu.copy(haut));
    stand=Math.max(stand,neu.distanceTo(haut));
  }
  console.log('Stand, größte Verschiebung in mm',(stand*1000).toFixed(2));
  mixer.stopAllAction();
  const lauf=FIGUR.gang.stufen.find(s=>s.clip==='Koerper_Laufschritt')!;
  const clip=clips.find(c=>c.name===lauf.clip)!;
  mixer.clipAction(clip).play();
  const weg=[0,0,0,0], n=Math.ceil(clip.duration/H);
  for(let j=0;j<2*n;j++) {
    mixer.setTime(j*H); scene.position.z=-j*H*lauf.tempo;
    fall.schritt(j?H:0,scene.position,0);
    if(j<n) continue;
    for(const [k,liste] of ecken.entries()) for(const i of liste) {
      m.getVertexPosition(i,haut); fall.verforme!(m,i,neu.copy(haut));
      weg[k]=Math.max(weg[k],neu.distanceTo(haut));
    }
  }
  console.log('Lauf, Spitzen in mm',teile.map((t,i)=>t+' '+(weg[i]*1000).toFixed(2)).join(', '));
  const gehen=teile.map(()=>0);
  mixer.stopAllAction();
  const gang=FIGUR.gang.aufnahmen[0];
  mixer.clipAction(clips.find(c=>c.name===gang.clip)!).play();
  const stop=222, kante=ecken.flat(), reihe:Float64Array[]=[];
  for(let j=0;j<=stop+240;j++) {
    const t=Math.min(j,stop)*H;
    mixer.setTime(t); scene.position.z=-gang.tempo*t;
    fall.schritt(j?H:0,scene.position,0);
    if(j<stop) {
      if(j>=stop/2) for(const [k,liste] of ecken.entries()) for(const i of liste) {
        m.getVertexPosition(i,haut); fall.verforme!(m,i,neu.copy(haut));
        gehen[k]=Math.max(gehen[k],neu.distanceTo(haut));
      }
      continue;
    }
    const bild=new Float64Array(3*kante.length);
    for(const [k,i] of kante.entries()) {
      m.getVertexPosition(i,neu); fall.verforme!(m,i,neu);
      neu.toArray(bild,3*k);
    }
    reihe.push(bild);
  }
  // Unter 1 mm zum Endzustand für alle folgenden Bilder, keine
  // Verwechslung eines Umkehrpunkts mit dem Ende des Ausschwingens.
  const ende=reihe.at(-1)!;
  let start=0, ausschlaege=0;
  const still=ecken.map(liste=>{
    let t=0;
    for(let i=start;i<start+3*liste.length;i+=3) {
      // Erst 1 mm Rückweg trennt zwei sichtbare Ausschläge. Der
      // Anfangsausschlag beim Halt zählt mit, Zittern darunter nicht.
      let tal=0,spitze=0,zahl=0;
      for(let j=0;j<reihe.length;j++) {
        const bild=reihe[j], d=Math.hypot(bild[i]-ende[i],bild[i+1]-ende[i+1],bild[i+2]-ende[i+2]);
        if(d>.001) t=Math.max(t,(j+1)*H);
        if(spitze>d+.001) {
          if(spitze>tal+.001) zahl++;
          tal=spitze=d;
        } else {
          tal=Math.min(tal,d); spitze=Math.max(spitze,d);
        }
      }
      ausschlaege=Math.max(ausschlaege,zahl);
    }
    start+=3*liste.length;
    return t;
  });
  console.log('Sichtbare Ausschläge bis zur Ruhe',ausschlaege);
  console.log('Gang, Spitzen in mm',teile.map((t,i)=>t+' '+(gehen[i]*1000).toFixed(2)).join(', '));
  console.log('Halt bis unter 1 mm',teile.map((t,i)=>t+' '+still[i].toFixed(3)+' s').join(', '));
  assert(ausschlaege<=2);
  assert(stand<=.003);
  assert(weg[0]>=.02 && weg[0]<=.05 && weg[1]<=.05 && weg[2]>=.01 && weg[2]<=.04 && weg[3]>0);
  assert(gehen[0]>=.015 && gehen[0]<=.03 && gehen[1]>=.02 && gehen[1]<=.04);
  assert(still[0]>=.5 && still[0]<=.8 && still[1]>=.7 && still[1]<=1.1 && still[2]>=.8 && still[2]<=1.2);
  fall.loese();
});

test('D1840 · höchstens zwei nahe Figuren unter 15 m, außerhalb wieder der alte Saum', async () => {
  const ziel = {current:new T.Group()}, figuren = [];
  for (let i=0; i<3; i++) {
    const {scene} = await ladeHeld('w',false,datei);
    const fall = naherKleiderfall(scene,ziel,true)!;
    figuren.push({scene,fall});
    scene.position.x = i+1;
    fall.schritt(H,scene.position,0);
    assert.equal(!!fall.rechnung,i<2);
  }
  figuren[0].scene.position.x = 15;
  for (const {scene,fall} of figuren) fall.schritt(H,scene.position,0);
  assert(!figuren[0].fall.rechnung && figuren[2].fall.rechnung);
  assert.equal((figuren[0].scene.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh).morphTargetInfluences?.length,6);
  for (const {fall} of figuren) fall.loese();
});

test('D1840 · Node, 600 bewegte Bilder bei 60 Hz, ohne Mixer oder Zeichnen', async () => {
  const {scene,clips} = await ladeHeld('w',false,datei,true), mixer = new T.AnimationMixer(scene);
  const fall = baueKleiderfall(scene,true)!;
  const messung: number[][] = [];
  mixer.clipAction(clips.find(c=>c.name==='Auf_Gang')!).play();
  for (let lauf=0; lauf<3; lauf++) {
    const zeit: number[] = [];
    for (let j=0; j<720; j++) {
      mixer.setTime(j/60); scene.position.z = -FIGUR.gang.aufnahmen[0].tempo*j/60;
      const start = performance.now();
      fall.schritt(1/60,scene.position,0);
      if (j>=120) zeit.push(performance.now()-start);
    }
    messung.push(zeit.sort((a,b)=>a-b));
    console.log('Node Lauf',lauf+1,zeit[300].toFixed(3),zeit[569].toFixed(3),'ms');
  }
  const zeit = messung.flat().sort((a,b)=>a-b), median = zeit[900];
  console.log('Node, Median und 95. Perzentil über 3 × 600 Aufrufe',median.toFixed(3),zeit[1709].toFixed(3),'ms');
  assert(zeit[1709]<=.2);
  assert(median<=.1);
  fall.loese();
});

// Sicht, Durchtrittstiefe, Winkel und Restfläche mit Ketten in kleiderlagen.test.ts.
