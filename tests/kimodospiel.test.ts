/** D1338/1339 · Filmprotokoll bei 30 und 60 Hz am Spielmodell einschließlich Stiefel. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { gangStufen } from '../src/figur/fortbewegung.js';
import { hiebClipzeit, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import { KOMBO_AB } from '../src/kampf/echtzeit.js';
import klinge from '../content/waffen/klinge.json';
import marken from '../content/clipmarken.json';
import { baueHoehenfeld } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { baueFeldwegrelief } from '../src/world/feldwegrelief.js';
import { trittflaeche } from '../src/world/trittflaeche.js';
import { kimodoLose } from '../src/spieler/kimodokraft.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { Kimodoschritt, kimodoRueckkehr } from '../src/figur/kimodo.js';
import { Koerperfein, PosenTraegheit, sammleKnochen, messeGang } from '../src/figur/laufzeit.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { spiegle } from '../src/spieler/leerehaende.js';
import { ersterZyklus, kimodoBank, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { ABSPRUNG, BEWEGUNG, GEHEN, lenkeSprint, RENNEN, SCHWERKRAFT } from '../src/spieler/tempo.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { menschlicheMasse, haltungFuer } from '../src/spieler/koerpermass.js';

// Nur das Material ersetzen, damit Node keine Bilder dekodieren muss.
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(() => ({ name: 'OhneTextur', loadMaterial: async () => new T.MeshStandardMaterial() }));
const lade = (name: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + name + '.glb')).buffer, '');
const figur = (await lade('w-waldlaeufer-fein')).scene;
menschlicheMasse(figur, 'w'); // Im Browser Vorgabe an, in Node sonst aus.
bereiteSkelett(figur, 'w');
const datei = await lade('held-clips-kimodo');
const bestand = [...haltungFuer((await lade('held-clips')).animations, figur, 'w', true), ...(await lade('held-clips-aufnahmen')).animations];
const clips = kimodoBank(bestand, datei as unknown as Parameters<typeof kimodoBank>[1]);
const clip = (name: string) => clips.find(c => c.name === name)!;
// Alle drei Glieder beider Hände, auch beim Wechsel zum Sprint.
function fingerlage(c: T.AnimationClip, name: string) {
  const spur = c.tracks.find(t=>t.name === name+'.quaternion')!;
  return new T.Quaternion().fromArray(spur.values).normalize();
}
for (const c of clips.filter(c=>c.name.startsWith('Kim_') || c.name === 'Koerper_Sprint')) {
  for (const f of ['index','middle','ring','pinky','thumb']) for (const j of [1,2,3]) {
    const n = f+'_0'+j+'_', links = fingerlage(c,n+'l'), rechts = fingerlage(c,n+'r');
    assert.ok(spiegle(rechts).angleTo(links) < 1e-6);
    const grad = links.angleTo(fingerlage(clip(STANDCLIP),n+'l'))/GRAD;
    assert.ok(Math.abs(grad-(f==='thumb' ? [3,0,0] : [32,38,24])[j-1]) < .001);
  }
}
const kn = (name: string) => figur.getObjectByName(name)!;
const ballen = ['ball_l','ball_r'].map(kn), fuesse = ['foot_l','foot_r'].map(kn);
const g = FIGUR.gang;
const mess = g.aufnahmen.map(a => messeGang(figur, ersterZyklus(clip(a.clip), a.zyklen), fuesse,
  g.standHoehe, 64, { ballen, mass: g.sohle }));
const gruppe = new T.Group(), neigung = new T.Group();
gruppe.add(neigung); neigung.add(figur);
const dt = 1/60;
const laufclip = clip('Kim_Lauf'), quelle = clip('Auf_Lauf');
const schritt = (laufclip.userData.bahn as number[][]).at(-1)![0];
assert.ok(Math.abs(laufclip.duration/(quelle.duration/2)-1)+Math.abs(schritt/(4.24*quelle.duration/2)-1) <= .1);
// Vergleich vor der Stützkorrektur unmittelbar aus den vier Stützphasen
// von Auf_Lauf. Hüfte in Raumrichtung des Oberschenkels, Knie lokal.
const spuren = new Map(quelle.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
function aufnahme(zeit: number, seite: string) {
  const mitten = [14,35,55,76], ob = new T.Quaternion(), un = new T.Quaternion();
  for (let j=0;j<4;j++) {
    const u = (2*(zeit/laufclip.duration-18.5/24)+j+4)%4, k = Math.floor(u);
    const bild = T.MathUtils.lerp(mitten[k],mitten[k+1]??98,u-k)%84;
    const q = (name:string) => new T.Quaternion().fromArray(spuren.get(name+'.quaternion')!.evaluate(bild/60)).normalize();
    const s = j%2 ? (seite==='l'?'r':'l') : seite;
    const oben = q('pelvis').multiply(q('thigh_'+s)), unten = q('calf_'+s);
    ob.slerp(j%2?spiegle(oben):oben,1/(j+1));
    un.slerp(j%2?spiegle(unten):unten,1/(j+1));
  }
  return [ob,un];
}

// Gegenprobe am Netz, unabhängig von den Stützproben des Spiels.
const stiefel = kn('Female_Ranger_Feet') as T.SkinnedMesh;
const pos = stiefel.geometry.getAttribute('position'), ind = stiefel.geometry.getAttribute('skinIndex');
const rand = Array.from({length: pos.count}, (_, i) => i).filter(i => pos.getY(i) < .10);
function spalt(boden: (x: number,z: number)=>number) {
  gruppe.updateMatrixWorld(true);
  const p = new T.Vector3(), tief = [Infinity,Infinity];
  for (const i of rand) {
    stiefel.getVertexPosition(i,p).applyMatrix4(stiefel.matrixWorld);
    const j = stiefel.skeleton.bones[ind.getX(i)].name.endsWith('_l') ? 0 : 1;
    tief[j] = Math.min(tief[j],p.y-boden(p.x,p.z));
  }
  return tief;
}
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
const feld = baueHoehenfeld(welt);
const filmBoden = trittflaeche({...feld, feldwegrelief: baueFeldwegrelief(welt,feld,new Set(),false)}).hoehe;
type Laufbild = {
  ballen: T.Vector3; knie: number; zehe: number; laenge: number; becken: number;
  huefte: number; schulter: number; hand: number; fuss: number;
  korrektur: number; vorlage: number; kontakt: boolean;
};
function quantil(werte: number[], q: number) {
  const reihe = [...werte].sort((a,b)=>a-b), t = q*(reihe.length-1);
  return T.MathUtils.lerp(reihe[Math.floor(t)],reihe[Math.ceil(t)],t%1);
}
const mittel = (werte: number[]) => werte.reduce((a,b)=>a+b,0)/werte.length;

// Entsprechend laufvergleich.py. Bei 60 Hz sind 0,1 s sechs Bilder.
// Die BVH kennt keine Sohle. Ihr Nullpunkt ist das dritte Perzentil
// des Ballens, die gemeinsame Vergleichsbeinlänge beträgt 82 cm.
function vergleiche(reihe: Laufbild[], seite: string) {
  const mass = .82/mittel(reihe.map(r=>r.laenge));
  const grund = quantil(reihe.map(r=>r.ballen.y),.03);
  const y = reihe.map(r=>(r.ballen.y-grund)*100*mass);
  const flach = quantil(reihe.filter((_,i)=>y[i]<1.5).map(r=>r.zehe),.5);
  const knie = reihe.map(r=>r.knie);
  const auf = reihe.map((_,i)=>i).filter(i=>i>=7 && i+18<reihe.length && y[i]<2.5 && y[i-1]>=2.5 && Math.max(...y.slice(i-7,i))>4);
  assert.ok(auf.length>=4);
  const wert = (f: (i:number)=>number) => mittel(auf.map(f));
  const hub = reihe.slice(21,-21).map((r,i)=>200*mass*(r.becken-mittel(reihe.slice(i,i+43).map(a=>a.becken))));
  const gleiten: number[] = [], fall: number[] = [];
  let gegenschwung = 0, arme = 0;
  reihe.forEach((r,i)=>{
    gegenschwung += r.huefte*r.schulter;
    arme += r.hand*r.fuss;
    if (i && r.kontakt && reihe[i-1].kontakt) {
      const d = r.ballen.clone().sub(reihe[i-1].ballen);
      gleiten.push(6000*Math.hypot(d.x,d.z));
    }
    if (i<4 || i+4>=reihe.length) return;
    const a = (reihe[i+1].becken-2*r.becken+reihe[i-1].becken)*3600;
    assert.ok(Math.abs(a)<13,'Beschleunigung im Lauf '+a);
    if (r.becken>reihe[i-1].becken && r.becken>=reihe[i+1].becken) {
      for (let j=i-3;j<=i+3;j++) {
        fall.push((reihe[j+1].becken-2*reihe[j].becken+reihe[j-1].becken)*3600);
      }
    }
  });
  assert.ok(gegenschwung<0 && arme<0, 'Schulter gegen Becken und Hände gegen Füße');
  assert.ok(fall.length>=56 && fall.every(a=>Math.abs(a+SCHWERKRAFT)<.05),'Flug '+fall);
  assert.ok(gleiten.length>=30);
  const werte = {
    auf: wert(i=>knie[i]),
    stand: wert(i=>Math.min(...knie.slice(i,i+10))),
    ab: wert(i=>Math.max(...knie.slice(i+6,i+18))),
    schwung: quantil(knie,.03),
    ballen: wert(i=>Math.max(...y.slice(i-6,i))),
    zehe: wert(i=>Math.max(...reihe.slice(i-6,i).map(r=>r.zehe))-flach),
    zeit: wert(i=>(y.findIndex((h,j)=>j>i && h>=2.5)-i)/60),
    hub: quantil(hub,.95),
    korrektur: Math.max(...reihe.map(r=>r.korrektur)), vorlage: Math.max(...reihe.map(r=>r.vorlage)),
    median: quantil(gleiten,.5), p90: quantil(gleiten,.9),
  };
  console.log('CMU',seite,werte);
  const pruefe = (x:number,min:number,max:number) => assert.ok(min<=x && x<=max,seite+' '+x+' außerhalb '+[min,max]);
  pruefe(werte.auf,141,159); pruefe(werte.stand,125,141); pruefe(werte.auf-werte.stand,13,20);
  pruefe(werte.ab,150,166); pruefe(werte.schwung,62,79);
  pruefe(werte.ballen,5,9); pruefe(werte.zehe,6,17);
  pruefe(werte.zeit,.15,.19); pruefe(werte.hub,6,12); pruefe(werte.korrektur,0,6); pruefe(werte.vorlage,0,6);
  assert.ok(werte.median<3 && werte.p90<12);
  for (const i of auf) {
    for (let j=i-3;j<=i;j++) assert.ok(y[j]<=y[j-1],seite+' Ballen steigt beim Aufsetzen');
    const ende = y.findIndex((h,j)=>j>i && h>=2.5);
    const hoehen = reihe.slice(i,ende).map(r=>r.becken);
    const tief = hoehen.indexOf(Math.min(...hoehen));
    pruefe(tief/(hoehen.length-1),.3,.7);
  }
  return werte;
}

function film(grad: number, ab = 2, bis = 4.6, hang = 0, quer = 0, hz = 60, filmHang = false, ebene = false) {
  const reihen: Laufbild[][] = [[],[]], imLauf: boolean[] = [];
  const dt = 1/hz, richtung = filmHang ? Math.PI : 0;
  if (filmHang) gruppe.position.set(1056,0,1525);
  else gruppe.position.set(1020,0,-1460);
  gruppe.rotation.y = richtung; neigung.rotation.set(0,0,0); figur.position.y = 0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n: string) => mixer.clipAction(clip(n));
  const k = new Kimodoschritt(), v = { x: 0, z: 0 }, boden = ebene ? ()=>0 : !hang && !quer ? filmBoden : (x: number,z: number) => (x-1020)*Math.tan(quer*GRAD)-(z+1460)*Math.tan(hang*GRAD);
  let spaltMax = 0, tief = 0, vorher = 0, kehrt = false, lauf = 0;
  const finger = ['index_02_l','index_02_r','thumb_01_l','thumb_01_r'].map(n=>kn(n).quaternion);
  const alt = finger.map(q=>q.clone());
  let sprung = 0;
  const fein = new Koerperfein(figur, RIG_MENSCH, mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur, true)!;
  assert.ok(sohle);
  const bilder: T.Vector3[][] = [];
  let a = bank(STANDCLIP).play(), blick = richtung;
  let neigungSumme = 0, halt = 0;
  const pelvis = kn('pelvis'), bahn: T.Vector3[] = [], dreh: T.Quaternion[] = [];
  let kontakt = 0, voraus = false;
  const auflage: number[] = [];
  const altBallen = ballen.map(()=>new T.Vector3());
  for (let i = -hz/2; i < (bis+2)*hz; i++) {
    const t = i*dt, ziel = t < (filmHang ? .2 : grad ? .4 : .6) || t >= bis ? 0 : GEHEN, winkel = richtung + (t >= ab ? grad*GRAD : 0);
    const p = gruppe.position, x = p.x, z = p.z;
    k.lenke(v,-ziel*Math.sin(winkel),-ziel*Math.cos(winkel),dt,feld.nass(x,z)>0,kimodoLose(feld,x,z));
    p.x += v.x*dt; p.z += v.z*dt; v.x = (p.x-x)/dt; v.z = (p.z-z)/dt;
    const tempo = Math.hypot(v.x,v.z), d = Math.atan2(-v.x,-v.z)-blick, max = BEWEGUNG.laufen.laufDrehen*GRAD*dt;
    if (tempo > .001) blick += T.MathUtils.clamp(Math.atan2(Math.sin(d),Math.cos(d)),-max,max);
    p.y = boden(p.x,p.z);
    k.steigung = tempo ? (boden(x+1.4*v.x/tempo,z+1.4*v.z/tempo)-boden(x,z))/1.4 : 0;
    k.quersteigung = tempo ? (boden(x-1.4*v.z/tempo,z+1.4*v.x/tempo)-boden(x,z))/1.4 : 0;
    if (grad && t >= ab && tempo < 1e-6) kehrt = true;
    if (kehrt && tempo && ziel) assert.ok(tempo >= vorher - 1e-7, 'Tempo trotz gehaltener Taste gesunken');
    vorher = tempo;
    gruppe.rotation.y = blick;
    const altPhase = k.phase, warLauf = k.cmu;
    const probe = k.pose(bank,true,tempo,blick,!ziel);
    if (k.cmu) {
      assert.ok(tempo >= .8*GEHEN-1e-6);
      if (!warLauf) assert.ok(Math.abs(k.phase-altPhase-Math.round(k.phase-altPhase)) < .1, 'Fußwechsel beim Einstieg');
    }
    const neu = probe ?? bank(STANDCLIP);
    if (a !== neu) { tr.wechsel(FIGUR.uebergang.gang); a.stop(); a = neu.reset().play(); }
    if (probe) { a.timeScale = 0; a.time = Math.min(k.zeit, a.getClip().duration - 1e-7); }
    mixer.update(dt); tr.nachMixer(dt);
    if (!probe) sohle.liesSchritt();
    const e = {knoechelhoehe: probe ? sohle.knoechelhoehe : undefined, kimodo: probe ? k : undefined, gier: probe ? k.blick : blick, tempo, rennen: RENNEN,
      sanfteBahn: !!probe, straff: 0, fokus: null, steht: !probe, hoeheAn: boden, fuesse: true,
      halten: true, hang: true, staerke: 1, weite: probe ? k.weite : 1 };
    const seiten = ['l','r'];
    const aufnehmen = ebene && t>=2.5 && t<bis;
    const roh = aufnehmen ? seiten.map(s=>['thigh_','calf_'].map(n=>kn(n+s).quaternion.clone().normalize())) : [];
    const lage = fein.schritt(dt,e);
    gruppe.rotation.y = lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e); if (probe) sohle.loeseStand(); else sohle.setze(boden,dt,!probe,false,FIGUR.fuss.hang.becken); tr.ende();
    if (aufnehmen) {
      assert.ok(k.cmu && a.getClip().name==='Kim_Lauf');
      const ort = (n:string) => kn(n).getWorldPosition(new T.Vector3());
      for (const [j,s] of seiten.entries()) {
        const h = ort('thigh_'+s), m = ort('calf_'+s), f = ort('foot_'+s), b = ort('ball_'+s);
        const [oben,unten] = aufnahme(k.zeit,s);
        reihen[j].push({vorlage: Math.max(oben.angleTo(kn('pelvis').quaternion.clone().multiply(kn('thigh_'+s).quaternion).normalize()),
          unten.angleTo(kn('calf_'+s).quaternion.clone().normalize()))/GRAD, ballen:b, knie:h.clone().sub(m).angleTo(f.clone().sub(m))/GRAD,
          zehe:Math.asin((b.y-f.y)/b.distanceTo(f))/GRAD, laenge:h.distanceTo(m)+f.distanceTo(m),
          becken:ort('pelvis').y, huefte:ort('thigh_l').z-ort('thigh_r').z, schulter:ort('upperarm_l').z-ort('upperarm_r').z,
          hand:ort('hand_l').z-ort('hand_r').z, fuss:ort('foot_l').z-ort('foot_r').z,
          korrektur:Math.max(...['thigh_','calf_'].map((n,l)=>kn(n+s).quaternion.clone().normalize().angleTo(roh[j][l])/GRAD)),
          kontakt:!!(k.kontakt & (2 << (2*j)))});
      }
    }
    finger.forEach((q,j)=>{
      if (i >= 0) sprung = Math.max(sprung, q.angleTo(alt[j])/GRAD);
      alt[j].copy(q);
    });
    if (k.clip === 'Kim_Lauf' || k.clip === 'Kim_Trab') {
      lauf++;
      if (t < bis) neigungSumme -= lage.nicken;
    }
    if (probe && (hang || quer)) for (let j = 0; j < 2; j++) {
      if (((k.kontakt >> (2*j)) & 3) !== 3) continue;
      const flaeche = new T.Vector3(0,1,0).applyQuaternion(ballen[j].getWorldQuaternion(new T.Quaternion()));
      const lot = new T.Vector3(-Math.tan(quer*GRAD),1,Math.tan(hang*GRAD)).normalize();
      assert.ok(Math.abs(flaeche.dot(lot)) < .001, 'Zehen folgen dem Hang');
      halt++;
    }
    if (i < 0) continue;
    const ort = pelvis.getWorldPosition(new T.Vector3());
    ort.y -= boden(ort.x,ort.z);
    ort.x -= p.x; ort.z -= p.z;
    bahn.push(ort); imLauf.push(k.cmu);
    dreh.push(pelvis.getWorldQuaternion(new T.Quaternion()).normalize());
    // Doppelstütze am Scheitel der Filmwende. Der Körper muss bereits
    // im Schwung nachgeben. Ein Kappen erst beim Auftritt reicht nicht.
    if (k.clip === 'Kim_Links' && kontakt === 2 && k.kontakt === 10 && k.zeit*30 >= 45) {
      const vor = bahn.slice(i-hz/5,i).map(p=>p.y);
      voraus = Math.max(...vor)-Math.min(...vor.slice(-hz/10)) > .01;
    }
    if (probe) {
      ballen.forEach((b,j)=>{
        const neu = b.getWorldPosition(new T.Vector3()), alt = altBallen[j];
        if (kontakt & k.kontakt & (2 << (2*j))) {
          auflage.push(Math.hypot(neu.x-alt.x,neu.z-alt.z)*hz*100);
        }
        alt.copy(neu);
      });
      spalt(boden).forEach((h,j) => {
        tief = Math.min(tief,h);
        if (k.kontakt & (3 << (2*j))) spaltMax = Math.max(spaltMax,h);
      });
    }
    kontakt = probe ? k.kontakt : 0;
    if (i % (hz/30) !== hz/30-1 || i >= 5*hz) continue;
    const bild = ballen.map(b => b.getWorldPosition(new T.Vector3()).multiplyScalar(1e4).round().multiplyScalar(1e-4));
    if (process.env.BERICHT && i>105) console.log(Math.floor(i*30/hz),k.clip,Math.round(k.zeit*30),k.kontakt,
      ...bild.flatMap((b,j) => [Math.round(b.y*1000),Math.round(3000*b.clone().sub(bilder.at(-1)![j]).setY(0).length())]));
    bilder.push(bild);
  }
  mixer.stopAllAction();
  if (grad === 180 && ab === 2) assert.ok(voraus, 'Senkung vor dem zweiten Aufsatz fehlt');
  if (ebene) {
    const [l,r] = reihen.map((reihe,i)=>vergleiche(reihe,i?'rechts':'links'));
    assert.ok(Math.abs(l.zeit-r.zeit)<=.15*Math.min(l.zeit,r.zeit));
    for (const k of ['auf','stand','ab','schwung'] as const) assert.ok(Math.abs(l[k]-r[k])<=8);
  }
  // Jeder markierte Stützabschnitt am Netz, auch am Hang.
  assert.ok(auflage.length>hz && quantil(auflage,.5)<3 && quantil(auflage,.9)<12,
    'Gleiten im Kontakt in cm/s '+[quantil(auflage,.5),quantil(auflage,.9)]);
  // Weltachsen abzüglich der Bahn der Spielergruppe. Für die Drehung
  // Differenz der Weltquaternionen, inklusive Wechsel der Drehachse.
  // Geschwindigkeit in m/s und °/s, Beschleunigung in m/s² und °/s².
  // Jeder native Schritt muss die Schranke erfüllen, auch bei 60 Hz.
  // Setzungen zur Prüfung der Differenzen einschließlich Standwechsel.
  const namen = ['Hub', 'Hubbeschleunigung', 'Versatz', 'Querbeschleunigung', 'Drehung', 'Winkelbeschleunigung'];
  const grenzen = [.75, 13, .75, 18, 580, 5500];
  const spitzen = grenzen.map(()=>0), stelle = spitzen.slice();
  let vAlt = new T.Vector3(), w = new T.Quaternion();
  for (let i = 1; i < bahn.length; i++) {
    const u = bahn[i].clone().sub(bahn[i-1]).multiplyScalar(hz);
    const q = dreh[i].clone().multiply(dreh[i-1].clone().invert());
    const a = u.clone().sub(vAlt).multiplyScalar(hz);
    const werte = [Math.abs(u.y), Math.abs(a.y), Math.hypot(u.x,u.z), Math.hypot(a.x,a.z),
      dreh[i].angleTo(dreh[i-1])/GRAD*hz, q.angleTo(w)/GRAD*hz*hz];
    werte.forEach((x,j)=>{
      // Auf_Lauf erreicht vertikal knapp 1 m/s. Die bisherige
      // Beschleunigungsgrenze bleibt auch im Lauf und beim Wechsel.
      const grenze = (imLauf[i] || imLauf[i-1]) && j===0 ? 1 : grenzen[j];
      assert.ok(x <= grenze, `${hz} Hz, ${grad}° ab ${ab}, Hang ${hang}/${quer}, Bild ${i}, ${namen[j]}: ${x} > ${grenze}`);
      if (x>spitzen[j]) { spitzen[j]=x; stelle[j]=i; }
    });
    vAlt = u; w = q;
  }
  console.log('Spitzen',hz,grad,ab,hang,quer,filmHang,spitzen.map((x,j)=>x.toFixed(2)+'@'+stelle[j]).join(' '),'Ballen p90/max cm/s',quantil(auflage,.9),Math.max(...auflage),'Sohle',tief,spaltMax);
  assert.ok(lauf > 0 && (!grad || kehrt));
  assert.ok(sprung * hz < 6 * 60, 'Finger springen ' + sprung);
  assert.ok(tief > -.001 && spaltMax < .001, 'Sohle in m ' + [tief,spaltMax]);
  if (hang) assert.ok(k.weite < 1);
  if (hang || quer) assert.ok(halt > 10);
  if (hang > 0) assert.ok(neigungSumme / lauf > 0);
  if (hang < 0) assert.ok(neigungSumme / lauf > -GRAD);
  if (hang || quer) console.log('Hang längs/quer',hang,quer,'Sohle mm',tief*1000,spaltMax*1000);
  if (hang || quer || filmHang) return;
  const schlupf: number[] = [], wende: number[] = [];
  for (let i = 1; i < bilder.length; i++) {
    const grund = Math.min(...bilder.slice(Math.max(0,i-9),i+10).flat().map(b=>b.y));
    bilder[i].forEach((b,j) => {
      const a = bilder[i-1][j];
      if (Math.max(a.y,b.y)-grund < .012) {
        const v=Math.hypot(b.x-a.x,b.z-a.z)*3000;
        schlupf.push(v);
        if (i >= (grad ? ab : .6)*30 && i < bis*30) wende.push(v);
      }
    });
  }
  schlupf.sort((a,b)=>a-b);
  wende.sort((a,b)=>a-b);
  for (const serie of [schlupf, wende]) {
    assert.ok(serie.length >= 20 && quantil(serie,.5) < 3 && serie[Math.floor(.9*serie.length)] < 12, 'Ballen rutscht ' + grad + ' ' + serie.length + ' ' + serie[Math.floor(.9*serie.length)]);
  }
  console.log(grad, 'Grad ab', ab, 's, p90 cm/s gesamt und ab Wechsel', schlupf[Math.floor(.9*schlupf.length)],wende[Math.floor(.9*wende.length)]);
}
film(0,2,6.7,0,0,60,false,true);
for (const hz of [60,30]) {
  for (const grad of [180,90,135,-135,-90]) film(grad,2,4.6,0,0,hz);
  film(0,2,3,0,0,hz);
  film(180,1.6,4.6,0,0,hz);
  film(180,1,4.6,0,0,hz);
  film(180,1.6,4.9,0,0,hz,true);
  for (const grad of [8,12,15]) {
    film(0,2,3,grad,0,hz);
    film(0,2,3,-grad,0,hz);
    film(0,2,3,0,grad,hz);
  }
}

const gaenge = g.aufnahmen.map((a,i)=>({tempo: mess[i].tempo ?? a.tempo, dauer: clip(a.clip).duration/a.zyklen}));
const sprint = {...gaenge[2], mitte: mess[2].standMitte!};
const hieb = klinge.leicht[0], marke = marken.clips.Klinge_Hieb_A, hz = marken.bildrate;
const zeiten = { scheitel: marke.scheitel/hz, durchzug: marke.durchzug/hz, kontakt: marke.kontakt/hz,
  kettenpose: marke.kette/hz, dauer: clip(hieb.clip).duration };
// Jeder Übergang in beide Richtungen. Maxima für jeden einzelnen Knochen
// über die komplette Folge, lokal und in der Welt (inklusive Figurgruppe).
const gelenke = ['pelvis','spine_03','upperarm_l','upperarm_r','thigh_l','thigh_r'].map(kn);
const aktionen = { rolle: 'Roll', block: 'Klinge_Block', hieb: hieb.clip, luft: FIGUR.sprung.clipAb, sprint: 'Koerper_Sprint' };
const dauer = { rolle: .55, block: .5, hieb: hieb.vorlauf+hieb.aktiv+hieb.erholung, luft: 2*ABSPRUNG/SCHWERKRAFT, sprint: 3 };
type Aktion = keyof typeof aktionen;
const boden = () => 0;

function wechsel(an: boolean, start: number, aus: string, aktion: Aktion) {
  gruppe.position.set(0,0,0); gruppe.rotation.y = 0; neigung.rotation.set(0,0,0); figur.position.y = 0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n: string) => mixer.clipAction((an ? clips : bestand).find(c=>c.name === n)!);
  const k = new Kimodoschritt(), v = { x: 0, z: 0 };
  const fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur, an)!;
  const alt = gelenke.map(()=>new T.Quaternion()), spitze = gelenke.map(()=>0), lokal = gelenke.map(()=>new T.Quaternion()), sprung = gelenke.map(()=>0);
  let name = '', art: Bewegungsart = 'stand', phase = 0, gier = 0, tempo = 0, voll = false;
  const gang = g.aufnahmen.map(s => bank(s.clip));
  for (let i=-15; i < (start+dauer[aktion]+(aktion === 'sprint' ? 1.6 : .4))*60; i++) {
    const t = i*dt, u = t-start, aktiv = u >= 0 && u < dauer[aktion], rennt = aktiv && aktion === 'sprint';
    const frei = !aktiv || rennt, bremst = t < 0 || (aus === 'Auslauf' && t >= 1.6 && u < 0);
    const ziel = bremst ? 0 : rennt ? RENNEN : GEHEN, vz = aus === 'Wende' && t >= 1.6 ? ziel : -ziel;
    const vorher = tempo, anteil = k.sprintAnteil;
    if (frei) {
      // Die Rolle in dieser Folge zeigt immer nach −Z, auch bei S als Folgewunsch.
      if (an && art === 'rolle') k.ausRolle(v,0,-GEHEN,false);
      if (an) k.lenke(v,0,vz,dt,false,false);
      else lenkeSprint(v,0,vz,dt,bremst,bremst ? BEWEGUNG.laufen.laufBremsen : rennt ? undefined : BEWEGUNG.laufen.laufAntritt);
      const winkel = v.z > 0 ? Math.PI : 0, max = BEWEGUNG.laufen.laufDrehen*GRAD*dt;
      if (v.z) gier += T.MathUtils.clamp(winkel-gier,-max,max);
    } else {
      gier = 0;
      v.z = aktion === 'luft' ? vz : 0;
    }
    gruppe.position.z += v.z*dt;
    gruppe.position.y = aktiv && aktion === 'luft' ? u*(ABSPRUNG-.5*SCHWERKRAFT*u) : 0;
    gruppe.rotation.y = gier;
    tempo = Math.abs(v.z);
    const probe = an ? k.pose(bank,frei,tempo,gier,bremst,phase,sprint) : null;
    if (an && i === Math.round(start*60)-1) assert.ok(aus === 'Wende' ? /^Kim_(Links|Rechts)$/.test(k.clip!) : k.clip?.startsWith('Kim_'+aus), String(k.clip));
    const gm = gangStufen(tempo,gaenge,g);
    const neu: Bewegungsart = !frei ? aktion as Bewegungsart : probe || tempo >= .15 ? 'gang' : 'stand';
    const n = probe ? probe.getClip().name : neu === 'stand' ? STANDCLIP : frei ? 'gang'
      : aktion === 'luft' && u > clip(FIGUR.sprung.clipAb).duration ? FIGUR.sprung.clipFlug : aktionen[aktion];
    if (name !== n) {
      const zeit = uebergangsDauer(art,neu,FIGUR.uebergang);
      tr.wechsel(probe ? kimodoRueckkehr(art,zeit) : zeit);
      mixer.stopAllAction();
      name = n; art = neu;
      if (name === 'gang') gang.forEach(a=>a.reset().play());
      else {
        const a = bank(name).reset().play();
        if (!frei && name !== FIGUR.sprung.clipFlug) { a.setLoop(T.LoopOnce,1); a.clampWhenFinished = true; }
        if (probe && k.clip === 'Kim_Lauf') gang[2].reset().play();
      }
    }
    if (neu === 'gang') phase += gm.rate*dt;
    if (probe) {
      probe.timeScale = 0; probe.time = Math.min(k.zeit,probe.getClip().duration-1e-7);
      probe.weight = 1-k.sprintAnteil;
      if (k.clip === 'Kim_Lauf') {
        gang[2].weight = k.sprintAnteil; gang[2].timeScale = 0; gang[2].time = k.sprintZeit;
      }
    } else if (frei && neu === 'gang') gang.forEach((a,j)=>{
      a.weight = j === gm.stufe ? 1-gm.rennen : j === gm.stufe+1 ? gm.rennen : 0;
      a.timeScale = 0;
      a.time = (phase + (1+mess[j].standMitte!-mess[0].standMitte!)%1)%g.aufnahmen[j].zyklen*gaenge[j].dauer;
    });
    if (!frei) {
      const a = bank(name);
      a.timeScale = aktion === 'block' ? 2 : aktion === 'rolle' ? a.getClip().duration/(dauer.rolle+.2) : 1;
      if (aktion === 'hieb') {
        const p = u < hieb.vorlauf ? 'vorlauf' : u < hieb.vorlauf+hieb.aktiv ? 'aktiv' : 'erholung';
        a.timeScale = 0; a.time = hiebClipzeit(p,u-(p==='vorlauf'?0:hieb.vorlauf+(p==='aktiv'?0:hieb.aktiv)),hieb,zeiten,false,KOMBO_AB);
      }
    }
    mixer.update(dt); tr.nachMixer(dt);
    if (!probe && frei) sohle.liesSchritt();
    const e = {kimodo: probe ? k : undefined, knoechelhoehe: probe ? sohle.knoechelhoehe : undefined,
      gier: probe ? k.blick : gier, tempo, rennen: RENNEN, sanfteBahn: frei && art==='gang', huefteAufBahn: frei && !!gier,
      straff: frei || art==='luft' ? 0 : art==='block' ? .5 : 1, fokus: null, steht: art==='stand', hoeheAn: boden,
      fuesse: true, halten: art!=='rolle' && art!=='luft', hang: frei || art==='luft', staerke: 1, weite: probe ? k.weite : art==='gang' ? gm.weite : 1};
    const lage = fein.schritt(dt,e);
    gruppe.rotation.y = lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e);
    if (!probe && frei) sohle.setze(boden,dt,art==='stand',false,FIGUR.fuss.hang.becken); else sohle.loeseStand();
    tr.ende();
    if (an && aktion==='sprint') {
      assert.ok(Math.abs(k.sprintAnteil-anteil) <= 3.6*dt/(RENNEN-GEHEN)+1e-7, 'Sprung im Sprintanteil');
      if (k.sprintAnteil > 0) {
        const weg = clip('Kim_Lauf').userData.bahn as number[][];
        const t = k.zeit * 60, j = Math.floor(t);
        const ds = T.MathUtils.lerp(weg[j][0],weg[j+1][0],t-j);
        const schritt = ds/weg.at(-1)![0] - 18.5/24;
        const diff = gang[2].time/sprint.dauer - sprint.mitte - schritt;
        assert.ok(Math.abs(diff-Math.round(diff)) < 1e-6, 'Versetzter Sprintfuß');
      }
      assert.ok(Math.abs(tempo-vorher) <= 3.6*dt+1e-7);
      if (tempo >= RENNEN-1e-6) { assert.equal(gang[2].weight,1); voll=true; }
    }
    gelenke.forEach((b,j)=>{
      const q = b.getWorldQuaternion(new T.Quaternion());
      if (u >= 0) spitze[j] = Math.max(spitze[j],q.angleTo(alt[j])/GRAD);
      if (u>=0) sprung[j] = Math.max(sprung[j],b.quaternion.angleTo(lokal[j])/GRAD);
      lokal[j].copy(b.quaternion);
      alt[j].copy(q);
    });
  }
  if (an && aktion==='sprint') assert.ok(voll && Math.abs(tempo-GEHEN)<1e-6);
  mixer.stopAllAction();
  return [...spitze, ...sprung];
}
const maxima = [false,true].map(an => {
  const reihen = (Object.keys(aktionen) as Aktion[]).flatMap(aktion =>
    ['Anlauf','Lauf','Auslauf','Wende'].map((aus,j) => wechsel(an,[.7,1.6,1.95,2.6][j],aus,aktion)));
  return reihen[0].map((_,j)=>Math.max(...reihen.map(r=>r[j])));
});
console.log('Maxima Grad je Bild, Bestand und Kimodo, Welt und lokal',maxima.map(a=>a.map(x=>+x.toFixed(3))));
maxima[1].forEach((winkel,i) => {
  assert.ok(winkel <= maxima[0][i]+1e-5, gelenke[i%gelenke.length].name+' '+winkel+' > '+maxima[0][i]);
});
