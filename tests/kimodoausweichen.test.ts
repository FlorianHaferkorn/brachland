/** D1462. Regel, Clipbank, Übergang, Stiefel und echte Griffe bei 60 Hz. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import A from '../content/anatomie.json';
import { Ausweichaufnahme, schrittwahl, schrittgier, schrittclip } from '../src/spieler/kimodoausweichen.js';
import { kimodorolle, rollwechsel, rollantritt, rollhang, rollauslauf } from '../src/spieler/kimodorolle.js';
import { Kimodowechsel, axtblende, kimodoDauer, tascheAmGurt } from '../src/spieler/kimodowaffe.js';
import { ausweichhalt, ausweichtaste, type Ausweichdruck } from '../src/kampf/rollenvorrang.js';
import { rollrichtung } from '../src/kampf/freieaktionen.js';
import { setzeBlockAn, schrittBahn, schrittweg, KOMBO_AB, KIMODO_SPIELERIN, neuerKaempfer, puffere, ruesteAus, schrittSektor, simuliere, gefuehrteWaffe, WAFFEN, type WaffenArt } from '../src/kampf/echtzeit.js';
import { RIG_MENSCH } from '../src/figur/ebenen.js';
import { Koerperfein, PosenTraegheit, sammleKnochen, messeGang } from '../src/figur/laufzeit.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { ersterZyklus, kimodoBank, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { RENNEN } from '../src/spieler/tempo.js';
import { bereiteSkelett } from '../src/spieler/held.js';
import { menschlicheMasse, haltungFuer } from '../src/spieler/koerpermass.js';
import { baueGriff, GREIFT } from '../src/kampf/griff.js';
import { legeAnHeldHand, gleiteAmStiel } from '../src/kampf/waffenhand.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { hiebClipzeit, schlagebene, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import marken from '../content/clipmarken.json';
import { leseClipmarken } from '../src/figur/clipmarken.js';
import { gelenkbild, schrittwinkel, schrittbereiche, winkelprobe, erweitere, pruefeGelenke, netzwerte } from '../tools/kimodowinkel.js';
import { netzpruefung, tragpruefung } from '../tools/kimodonetz.js';
import { ladeTragteile } from './kimodowaffen.js';

const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(() => ({ name:'OhneTextur',loadMaterial:async()=>new T.MeshStandardMaterial() }));
const glb=(pfad:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public'+pfad)).buffer,'');
const lade=(name:string)=>glb('/figuren/held/'+name+'.glb');
const figur=(await lade('w-waldlaeufer-fein')).scene;
menschlicheMasse(figur,'w');
bereiteSkelett(figur,'w');
const kn=(k:string)=>figur.getObjectByName(k)!;
const ort=(k:string)=>kn(k).getWorldPosition(new T.Vector3());
const schritte=await lade('held-clips-schritt');
assert.ok(schritte.parser.json.extensionsRequired.includes('EXT_meshopt_compression'));
assert.ok(schritte.parser.json.accessors.some((a:{normalized?:boolean;componentType:number})=>a.normalized && a.componentType===5122));
const quelle=haltungFuer((await lade('held-clips')).animations,figur,'w',true);
const video=haltungFuer((await lade('held-clips-video')).animations,figur,'w',true);
type Datei=Parameters<typeof kimodoBank>[1];
const clips=[...schritte.animations,...video,...kimodoBank([...quelle,...(await lade('held-clips-aufnahmen')).animations],
  await lade('held-clips-kimodo') as unknown as Datei,await lade('held-clips-antritt') as unknown as Datei,(await lade('held-clips-sprung')).animations)];
const clip=(name:string)=>clips.find(c=>c.name===name)!;
// D1463. Der Spielrig-Vergleich beginnt am Mixer. Vor der Blende
// zusätzlich jeden übertragenen Schlüssel direkt mit der gepackten
// Quelle vergleichen. Nur Überschüsse über den vollen Umfang abtragen.
const neutral=(n:keyof typeof A.neutral)=>new T.Quaternion().fromArray(A.neutral[n]).normalize();
const winkelKopf=(clip:T.AnimationClip)=>{
  const spuren=['neck_01','Head'].map(n=>clip.tracks.find(t=>t.name===n+'.quaternion')!
    .InterpolantFactoryMethodLinear(new Float32Array(4)));
  return (t:number)=>{
    const q=neutral('spine_03');
    for(const spur of spuren) q.multiply(new T.Quaternion().fromArray(spur.evaluate(t)));
    const e=new T.Euler().setFromQuaternion(q.multiply(neutral('Head').invert()).normalize(),'YXZ');
    return [e.x/GRAD,e.y/GRAD,e.z/GRAD];
  };
};
for(const sektor of [2,-1,4]) {
  const glb=clip(schrittwahl(sektor).clip);
  const roh=winkelKopf(glb), rig=winkelKopf(schrittclip(glb,sektor));
  const min=[-A.kopf.heben,-A.kopf.drehen,-A.kopf.neigen],max=[A.kopf.senken,A.kopf.drehen,A.kopf.neigen];
  const spitze=[0,0,0];
  for(let i=0;i<=Math.round(60*glb.duration);i++) {
    const quelle=roh(i/60), uebertragen=rig(i/60);
    quelle.forEach((v,j)=>{
      const soll=T.MathUtils.clamp(v,min[j],max[j]);
      if(Math.abs(v)>Math.abs(spitze[j])) spitze[j]=v;
      assert.ok(Math.abs(uebertragen[j]-soll)<.001,glb.name+' Kopf '+i+' Achse '+j+' '+uebertragen[j]+' statt '+soll);
    });
  }
  console.log(glb.name,'Rohspitzen Nicken, Drehen, Neigen in Grad',spitze);
}
const g=FIGUR.gang, gang=g.aufnahmen[0];
const tief=messeGang(figur,ersterZyklus(clip(gang.clip),gang.zyklen),['foot_l','foot_r'].map(kn),
  g.standHoehe,64,{ballen:['ball_l','ball_r'].map(kn),mass:g.sohle}).tief;
const gruppe=new T.Group(), neigung=new T.Group();
const ansicht=new T.Group();
gruppe.add(ansicht); ansicht.add(neigung); neigung.add(figur);
const rolle=kimodorolle(figur,clip('Kim_Rolle'));
const dt=1/60, w=FIGUR.kimodo.ausweichschritt;
const winkel=winkelprobe(figur), netz=netzpruefung(figur);
tascheAmGurt(figur);
const tragen=await ladeTragteile(figur,false);

const waffen=new Map<WaffenArt,T.Object3D>();
for(const art of ['klinge','axt','speer'] as const) waffen.set(art,(await glb(feinePfad(art,0))).scene);
const glieder=['calf_l','calf_r','foot_l','foot_r','lowerarm_l','lowerarm_r','Head','hand_l','hand_r','ball_l','ball_r'];
const bericht={bilder:0,ueber:0,davonEinstieg:0,mittel:0,max:0,weg:0,gleiten:0,spitze:Infinity,boden:Infinity,becken:0};
const eng:Record<string,number>={};
const abnahme=process.argv.includes('--abnahme');
const mitNetz=abnahme || process.argv.includes('--netz');
// Kimodo19. Zentimeter je Bild bzw. Bild², Grad um die Weltlotrechte.
// Die Rolle (0) und der ungekürzte Anlauf gehören zu D1338, getrennt ausweisen.
const grenzen={weg:6,wechsel:1.5,hub:2.5,hand:16,fuss:16,versatz:12,gleiten:1.5,gier:8,vor:5};
const reihen=new Map<string,Record<string,number>>();
const verletzungen=new Map<string,string>();
const aufnahmefehler:string[]=[];
const richtungen=[0,2,4,-1,3,-2,1,-3];

// Aus zwei Bildern der Laufaufnahme vor K und dem ab Loslassen geltenden
// Regelweg. n Änderungen des Bildwegs um höchstens a können den Endpunkt
// nur um a · (1+2+…+n) verschieben. Auch die 1 mm Streckreserve der IK
// müssen innerhalb der 12 cm bleiben.
function bremsgrenze(p:T.Vector3,delta:T.Vector3,x:number,z:number,sektor:number) {
  let a=grenzen.wechsel;
  for(let n=1;n<=6;n++) {
    const d=schrittweg(schrittBahn(sektor),n/60);
    const winkel=sektor*Math.PI/4;
    const abstand=Math.hypot(p.x-x+n*delta.x+d*Math.sin(winkel),p.z-z+n*delta.z+d*Math.cos(winkel));
    a=Math.max(a,(abstand*100-11.9)*2/(n*(n+1)));
  }
  return a;
}
const anschluss=leseClipmarken(marken);
type Messbild={gier:number; sohlen:number[]; winkel:Record<string,number>; p:T.Vector3; regel:T.Vector3; spitze:T.Vector3; aktiv:boolean; punkte:T.Vector3[]; arme:Record<string,T.Vector3>};
type Probe={aktion:'leicht'|'schwer'|'block'; ab:number; stand:boolean; bilder:Messbild[]};
type Folge='Ende'|'Schlag'|'Schritt';
function film(sektor:number,hang:number,waffe?:WaffenArt, von?:'Gang'|'Lauf'|'Erholung', folge?:Folge, probe?:Probe) {
  gruppe.position.setScalar(0); gruppe.rotation.y=0; neigung.rotation.set(0,0,0); figur.position.y=0;
  const boden=(x:number,z:number)=>Math.tan(hang*GRAD)*x;
  const mixer=new T.AnimationMixer(figur);
  const fein=new Koerperfein(figur,RIG_MENSCH,tief), tr=new PosenTraegheit(sammleKnochen(figur));
  const sohle=baueSohlenkontakt(figur,true)!;
  const eich=mixer.clipAction(clip(FIGUR.wenden.stand)).play(); mixer.update(0); fein.eicheHuefte(); eich.stop();
  const tritt=new Ausweichaufnahme(figur,sohle), wechsel=new Kimodowechsel(figur);
  const s=neuerKaempfer('Test',KIMODO_SPIELERIN,0,0), welt={spielerin:s,gegner:[],ziel:null,friedlich:true};
  if(folge==='Schlag' && !waffe) ruesteAus(s,'klinge');
  const halter=new T.Group();
  if(waffe) { ruesteAus(s,waffe); halter.add(waffen.get(waffe)!); }
  legeAnHeldHand(halter); kn('hand_r').add(halter);
  const lasten=mitNetz && sektor && !von && !folge ? tragpruefung(figur,waffe?{...tragen.teile,hand:halter}:tragen.teile) : null;
  const blende=rollwechsel(figur,rolle);
  const griff=waffe && baueGriff(figur,halter,waffe,'w-waldlaeufer-fein+mass');
  const hut=waffe ? clip(WAFFEN[waffe].haltung) : undefined;
  if(waffe) assert.ok(griff && hut);
  const {clip:name,spiegel}=schrittwahl(sektor);
  const ref=schritte.parser.json.animations.find((a:{name:string})=>a.name===name).extras;
  const bereich:Record<string,[number,number]>={};
  let anzahl=0;
  let a:T.AnimationAction|undefined, art:Bewegungsart='stand';
  let gleiten=0, fuss=-1, anlauf=-1;
  const anker=new T.Vector3();
  let vorher:T.Vector3[]=[], sprung=0, abw=0, summe=0, wurzel=0, minimum=Infinity, spitze=Infinity;
  let alt:T.Vector3[]|undefined, delta:T.Vector3|undefined, gier=0, vorK=0;
  let kontakt=-1, bremsen=grenzen.wechsel;
  const code='KeyK', schwelle=s.werte.schritt!.halteschwelle;
  let druck:Ausweichdruck=null;
  const fest=new T.Vector3();
  const leicht=gefuehrteWaffe(s).leicht[0];
  const schlagEnde=30+Math.ceil((leicht.vorlauf+leicht.aktiv+leicht.erholung)/dt);
  const dauer=Math.round(60*schrittBahn(sektor).dauer);
  if(sektor) {
    const quelle=Math.abs(sektor)===1?['102_25',54,120,190,292]:
      Math.abs(sektor)===2?['102_24',24,96,168,300]:['76_11',42,198,198,198];
    assert.deepEqual([ref.id,ref.von,ref.ab,ref.an,ref.bis],quelle);
    const bilder=ref.bis-ref.von-(ref.an===ref.ab?0:ref.an-ref.ab+20);
    assert.equal(dauer*2,bilder);
    assert.ok(Math.abs(clip(name).duration-bilder/120)<1e-6);
    assert.equal(ref.vergleich.length,dauer+1);
  }
  const ende=!sektor?48:folge==='Schritt'?30+dauer:folge==='Schlag'?schlagEnde:dauer;
  const kurve:Record<string,number>[]=[];
  const stutzfuss=(bild:number)=>{
    const [a,b]=Math.abs(sektor)>=3?[35,75]:Math.abs(sektor)===2?[22,38]:[16,40];
    if(Math.abs(sektor)<3 && bild>(Math.abs(sektor)===2?26:22) && bild<b) return -1;
    const erster=Math.abs(sektor)>=3 || sektor>0?1:0;
    return bild<a||bild>=b?erster:1-erster;
  };
  const schlag=probe?.aktion==='schwer'?gefuehrteWaffe(s).schwer:leicht;
  const standdauer=probe?.stand && probe.aktion==='leicht' ? schlag.vorlauf+schlag.aktiv+schlag.erholung : 0;
  const bis=probe?probe.ab+Math.max(32,Math.ceil((schlag.vorlauf+schlag.aktiv)/dt),Math.ceil(standdauer/dt)+2):ende+30;
  for(let i=-21;i<=bis;i++) {
    tritt.loese(); wechsel.loese(); griff?.loese();
    if(probe && !sektor) ansicht.position.setScalar(0);
    if(von==='Erholung' && i===-21) puffere(s,'leicht');
    const vorlauf=i<=0 && von && von!=='Erholung';
    if(vorlauf) s.z-=(von==='Lauf'?4.2:1.4)*dt;
    if(von==='Erholung' && i===31) puffere(s,'leicht');
    if(folge==='Schlag' && i===31) puffere(s,'leicht');
    if(folge && (i===-4 || folge==='Schritt' && i===26))
      druck=ausweichtaste(null,{art:'druck',code},0,schwelle,s.blick).druck;
    const warten:boolean=druck!==null && i<=0 && ausweichhalt(von==='Lauf'?4.2:von?1.4:0,druck.blick);
    const antritt:boolean=druck!==null && i<=0 && !warten && !von;
    if(druck && i<=0) assert.equal(warten,!von);
    if(probe && i===probe.ab+1) {
      if(probe.aktion==='block') assert.ok(setzeBlockAn(s));
      else puffere(s,probe.aktion);
    }
    if((!probe?.stand && i===1) || folge==='Schritt' && i===31) {
      const d=sektor*Math.PI/4;
      if(folge) {
        const los:ReturnType<typeof ausweichtaste>=ausweichtaste(druck,{art:'los',code},80,schwelle,s.blick);
        assert.equal(los.aktion,'schritt');
        const [x,z]=rollrichtung(los.blick!,Math.cos(d),-Math.sin(d));
        puffere(s,los.aktion,x,z,los.blick);
        druck=los.druck;
      } else puffere(s,'schritt',-Math.sin(d),-Math.cos(d));
    }
    simuliere(welt,dt);
    gruppe.position.set(s.x,boden(s.x,s.z),s.z);
    const aktiv=s.phase==='schritt', rollt=s.phase==='rolle';
    if(von==='Erholung' && i===0) assert.equal(s.phase,'erholung');
    if(von==='Erholung' && i===31) assert.equal(s.phase,'vorlauf');
    if(folge && i===31 && folge!=='Ende') assert.equal(s.phase,folge==='Schlag'?'vorlauf':'schritt');
    if(probe && i===probe.ab+1) assert.equal(s.phase,probe.aktion==='block'?'block':'vorlauf');
    if(!probe && i>=1 && i<(!sektor?48:von==='Erholung' || folge==='Schlag'?31:folge==='Schritt'?30+dauer:dauer)) assert.equal(s.phase,sektor?'schritt':'rolle');
    if(aktiv) assert.equal(schrittSektor(s.schrittBlick!,s.rolleX,s.rolleZ),sektor);
    const hieb=s.phase==='vorlauf'||s.phase==='aktiv'||s.phase==='erholung';
    const gang:boolean=!!antritt || !!vorlauf || !folge && i>=dauer && von==='Gang';
    const block=s.phase==='block';
    const ziel:T.AnimationAction=block?mixer.clipAction(clip({klinge:'Klinge_Block',axt:'Axt_Block',speer:'Speer_Block'}[waffe!])):gang?mixer.clipAction(clip(von==='Lauf'?'Kim_Lauf':'Auf_Gang')):hieb?mixer.clipAction(clip(s.schlag.clip!)):aktiv ? tritt.aktion(mixer,clips,sektor,waffe) : mixer.clipAction(rollt?rolle:hut??clip(STANDCLIP));
    const neu:Bewegungsart=block?'block':gang?'gang':hieb?'hieb':rollt?'rolle':aktiv || hut?'hut':'stand';
    const holz:boolean=neu==='hieb' && ziel.getClip().name.startsWith('Auf_Axt_');
    if(a!==ziel || aktiv && a.time>s.zeit) {
      if(aktiv && art==='gang') {
        anlauf=ort('ball_l').y<ort('ball_r').y?0:1;
        tritt.ausGang();
      }
      if(rollt) { tr.rollbeginn(gruppe,boden); blende.beginn(gruppe,0,boden); }
      const dauer=holz?axtblende(s.schlag.vorlauf):uebergangsDauer(art,neu,FIGUR.uebergang);
      tr.wechsel(rollt?FIGUR.kimodo.rolle.einstieg:aktiv?w.anschluss:tritt.aktiv && (neu==='stand'||neu==='hut')?w.aus:kimodoDauer(art,neu,dauer,false));
      mixer.stopAllAction(); a=ziel.reset().play();
    }
    art=neu;
    if(block) { a.setLoop(T.LoopOnce,1); a.clampWhenFinished=true; a.timeScale=2; }
    if(aktiv) { a.timeScale=0; a.time=s.zeit; }
    if(s.phase==='vorlauf'||s.phase==='aktiv'||s.phase==='erholung'){
      a.timeScale=0;
      a.time=hiebClipzeit(s.phase,s.zeit,s.schlag,{...s.schlag.hieb!,...(probe && anschluss.get(s.schlag.clip!)),dauer:a.getClip().duration},false,KOMBO_AB);
    }
    if(rollt) a.timeScale=rolle.duration/(s.werte.rolle.dauer+.2);
    mixer.update(dt); tr.nachMixer(dt);
    blende.aus(dt,rollt,art==='stand');
    const einhaendig:boolean=aktiv||rollt||gang;
    const e={aufnahmeblick:einhaendig,schulterrolle:rollt,gier:aktiv?schrittgier(sektor,s.zeit):antritt?sektor*Math.PI/4:0,tempo:0,rennen:RENNEN,
      straff:aktiv||rollt||probe && hieb?1:.5,fokus:null,steht:art==='stand'||art==='hut',hoeheAn:boden,fuesse:!aktiv,halten:!rollt,hang:false,staerke:1,weite:1};
    const lage=fein.schritt(dt,e);
    gruppe.rotation.y=lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen); fein.knochen(dt,e);
    if(rollt) { blende.ein(gruppe,a.time); rollantritt(figur,sohle,a.time,true); }
    if(aktiv) tritt.pose(dt,sektor,s.zeit,lage.huefte,boden,waffe,gruppe,s.schrittBlick);
    else tritt.aus(dt,rollt,hieb,art==='stand'||art==='hut',gruppe,boden,block?0:hieb?s.schlag.vorlauf:undefined);
    tr.ende();
    if(!holz && !einhaendig && waffe==='axt') gleiteAmStiel(halter,kn('hand_r'),kn('hand_l'),.58,GREIFT);
    const gewicht:number|undefined=griff?.schritt(einhaendig,holz,holz ? schlagebene(a.getClip().name,a.time):undefined);
    if(griff && einhaendig) assert.equal(gewicht,0,'Die zweite Hand bleibt frei');
    if(probe && !sektor) {
      if(rollt) rollhang(ansicht,boden,kn('pelvis'),dt);
      else rollauslauf(ansicht,dt,sohle,boden,tritt.rollanschluss);
    }
    wechsel.schritt(dt,art,waffe,!!(folge||probe) && s.phase==='aktiv',false,false,holz && axtblende(s.schlag.vorlauf),waffe && halter,tritt.fuehrt);
    if(s.phase==='vorlauf'||s.phase==='aktiv')
      tritt.vorgriff(a.getClip(),s.phase==='vorlauf'?s.zeit:s.schlag.vorlauf+s.zeit,s.schlag,
        {...s.schlag.hieb!,...(probe && anschluss.get(s.schlag.clip!)),dauer:a.getClip().duration});
    // D1338 bleibt bitgleich. Die Vorwärtsrolle und der Vorlauf
    // werden an ihren eigenen Weltorten vor der Schrittkorrektur geprüft.
    const frei=folge && (!sektor || i<=0)?['pelvis','Head','hand_l','hand_r','foot_l','foot_r'].map(ort):null;
    const drehung=frei && kn('pelvis').getWorldQuaternion(new T.Quaternion());
    tritt.gelenke(dt,halter,waffe,holz && axtblende(s.schlag.vorlauf));
    wechsel.merke(waffe && halter);
    if(probe) {
      if(i<probe.ab-2) continue;
      const achse=new T.Vector3(1,0,0).applyQuaternion(kn('pelvis').getWorldQuaternion(new T.Quaternion()));
      const sohlen=['l','r'].map((seite,j)=>{
        const f=kn('foot_'+seite), v=ort(f.name);
        return v.y-sohle.knoechelhoehe(j,v.x,v.z,f.getWorldQuaternion(new T.Quaternion()),kn('ball_'+seite),boden);
      });
      probe.bilder.push({gier:Math.atan2(-achse.z,achse.x),sohlen,winkel:gelenkbild(ort),p:ort('pelvis'),regel:gruppe.position.clone(),
        spitze:halter.localToWorld(new T.Vector3(0,w.schaft[waffe!][0],0)).sub(gruppe.position),aktiv:s.phase==='aktiv',
        punkte:['ball_l','ball_r','hand_l','hand_r','foot_l','foot_r'].map(ort),
        // Oberarm im Rahmen des Beckens (quer, hoch, vor). Der Winkel in
        // der Seitenebene ist am seitlich gestreckten Arm unbestimmt.
        arme:Object.fromEntries(['l','r'].map(s=>{
          const v=ort('lowerarm_'+s).sub(ort('upperarm_'+s)).normalize();
          const quer=achse.clone().setY(0).normalize();
          return ['Schulter '+s,new T.Vector3(v.dot(quer),v.y,v.dot(new T.Vector3(0,1,0).cross(quer)))];
        }))});
      continue;
    }
    if(!folge && sektor && !von && !hang) kurve.push(schrittwinkel(ort));
    const p=ort('pelvis'), rel=glieder.map(k=>ort(k).sub(p));
    const weg=Math.max(...rel.map((v,j)=>v.distanceTo(vorher[j]??v)));

    if(i>0 && (!hieb || i<=36)) sprung=Math.max(sprung,weg);
    vorher=rel;
    if(folge) {
      // Fünf Bilder K bis zum Loslassen. Ab zwölf Bildern davor alle
      // sechs Weltorte, einschließlich der Nähte und des letzten Auslaufs.
      const jetzt=[p,...['Head','hand_l','hand_r','foot_l','foot_r'].map(ort)];
      if(frei && drehung) {
        for(const [j,v] of frei.entries()) assert.ok(v.equals(jetzt[j]));
        assert.ok(drehung.equals(kn('pelvis').getWorldQuaternion(new T.Quaternion())));
      }
      const achse=new T.Vector3(1,0,0).applyQuaternion(kn('pelvis').getWorldQuaternion(new T.Quaternion()));
      const winkel=Math.atan2(-achse.z,achse.x);
      if(i===-5) vorK=winkel;
      const grad=(d:number)=>Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))/GRAD;
      const schritt=p.clone().sub(alt?.[0]??p);
      const hub=Math.abs(schritt.y);
      schritt.y=0;
      const bild=Math.round(s.zeit*60);
      const stutz=folge==='Schritt' && i>=31 && bild<6 ? stutzfuss(Math.abs(sektor)>=3?30:22)
        : anlauf>=0 && bild<6 && i<=6 ? anlauf : stutzfuss(bild);
      const punkt=ort(stutz?'ball_r':'ball_l').setY(0);
      if(!aktiv || stutz<0 || kontakt!==stutz) fest.copy(punkt);
      kontakt=aktiv?stutz:-1;
      if(i>=-17 && alt && delta) {
        if(i===0 && von==='Lauf') bremsen=bremsgrenze(p,schritt,s.x,s.z,sektor);
        const werte={weg:100*schritt.length(),wechsel:100*delta.distanceTo(schritt),hub:100*hub,
          kopf:100*jetzt[1].distanceTo(alt[1]),
          hand:100*Math.max(...[2,3].map(j=>jetzt[j].distanceTo(alt![j]))),
          fuss:100*Math.max(...[4,5].map(j=>jetzt[j].distanceTo(alt![j]))),
          versatz:100*Math.hypot(p.x-s.x,p.z-s.z),gleiten:100*punkt.distanceTo(fest),
          gier:grad(winkel-gier),vor:!von && i>=-5 && i<=0?grad(winkel-vorK):0};
        const id=i<=0 && von ? von:String(sektor);
        if(!reihen.has(id)) reihen.set(id,{});
        const r=reihen.get(id)!;
        for(const [k,v] of Object.entries(werte)) {
          assert.ok(Number.isFinite(v));
          r[k]=Math.max(r[k]??0,v);
          // Nur wenn die vorher gemessene Laufphase dies erzwingt,
          // gilt beim Bremsen die kinematische Untergrenze.
          const max=k==='wechsel' && i>0 && i<=6 ? bremsen:grenzen[k as keyof typeof grenzen];
          if(max===undefined || !sektor && i>0 || id==='Lauf' && (k==='weg'||k==='hand')) continue;
          if(v>max+1e-5 && !verletzungen.has(id+k))
            verletzungen.set(id+k,[id,k,v.toFixed(5),max.toFixed(5),von??'Stand',waffe??'frei',folge,i,s.phase].join(' '));
        }
      }
      alt=jetzt; delta=schritt; gier=winkel;
      continue;
    }
    if(!aktiv) continue;
    if(lasten) {
      tragen.schritt(dt,0,i===1);
      const werte=lasten(boden);
      for(const [teil,l] of Object.entries(werte)) {
        if(teil===waffe || teil==='schale' && waffe==='klinge') continue;
        for(const [k,d] of Object.entries({arm:teil==='hand'?Infinity:l.arm,leib:l.koerper,boden:l.boden,
          stahl:l.hand??Infinity})) {
          if(d<=0) eng[teil+k]=Math.min(eng[teil+k]??0,Math.round(d*1000));
        }
      }
    }
    const erwartet=anlauf>=0 && i*dt<w.ein ? anlauf : stutzfuss(i);
    const punkt=ort(erwartet?'ball_r':'ball_l').setY(0);
    if(erwartet<0 || fuss!==erwartet) { anker.copy(punkt); fuss=erwartet; }
    gleiten=Math.max(gleiten,anker.distanceTo(punkt));
    const werte=winkel(i===1);
    erweitere(bereich,werte); erweitere(bereich,netzwerte(netz));
    const abstand=ref.punkte.map((k:string,j:number)=>{
      if(k.startsWith('lowerarm') && waffe && (waffe!=='klinge'||k.endsWith(spiegel?'_l':'_r'))) return undefined;
      const v=new T.Vector3().fromArray(ref.vergleich[i],j*3).multiplyScalar(.001);
      if(spiegel) v.x*=-1;
      const punkt=spiegel?k.replace(/_([lr])$/,(_,s)=>s==='l'?'_r':'_l'):k;
      return ort(punkt).sub(ort('thigh_l').lerp(ort('thigh_r'),.5)).distanceTo(v.applyAxisAngle(new T.Vector3(0,1,0),lage.huefte));
    }).filter((v:number|undefined)=>v!==undefined) as number[];
    const fehler=abstand.reduce((x,y)=>x+y)/abstand.length;
    assert.ok(Number.isFinite(fehler));
    if(fehler>.06) {
      bericht.ueber++;
      if(i*dt<=w.ein) bericht.davonEinstieg++;
    }
    anzahl++; bericht.bilder++;
    abw=Math.max(abw,fehler); summe+=fehler;
    wurzel=Math.max(wurzel,Math.hypot(p.x-s.x,p.z-s.z));
    for(const [j,l] of ['l','r'].entries()){
      const f=kn('foot_'+l), b=kn('ball_'+l), v=ort(f.name);
      minimum=Math.min(minimum,v.y-sohle.knoechelhoehe(j,v.x,v.z,f.getWorldQuaternion(new T.Quaternion()),b,boden));
    }
    if(waffe) {
      const v=halter.localToWorld(new T.Vector3(0,waffe==='speer'?-1.81:waffe==='axt'?-.35:-.765,0));
      spitze=Math.min(spitze,v.y-boden(v.x,v.z));
    }

  }
  ansicht.position.setScalar(0);
  tritt.loese(); wechsel.loese(); griff?.loese(); mixer.stopAllAction(); halter.removeFromParent();
  if(folge || probe) return;
  if(!sektor) { assert.equal(s.phase,'bereit'); return; }
  const fall=[name,sektor,waffe,hang,von].join(' ');
  if(process.env.DETAIL) console.log(fall,Math.round(summe*1000/anzahl),Math.round(wurzel*100),Math.round(abw*100));
  if(kurve.length) {
    const vergleich=schrittbereiche([kurve]);
    const ruhe=schrittbereiche([kurve.slice(0,22)]);
    for(const [k,v] of Object.entries(vergleich)) {
      if(waffe && /^(Elle|Schulter|Oberarm)/.test(k) && (waffe!=='klinge'||k.endsWith('_r'))) continue;
      const key=spiegel?k.replace(/_([lr])$/,(_,s)=>s==='l'?'_r':'_l'):k;
      const q=ref.winkel[key];
      const anders=spiegel && k==='Verdrehung';
      const min=Math.min(ruhe[k].min,anders?-q.max:q.min);
      const max=Math.max(ruhe[k].max,anders?-q.min:q.max);
      const sprung=Math.min(5,1.3*q.sprung);
      if(process.env.DETAIL) console.log(k,...[min,max,sprung,v.min,v.max,v.sprung,v.bild-21].map(x=>x.toFixed(2)));
      if(v.min<min-10 || v.max>max+10 || v.sprung>sprung)
        aufnahmefehler.push([fall,k,...[min,max,sprung,v.min,v.max,v.sprung,v.bild-21].map(x=>x.toFixed(3))].join(' '));
    }
    if(summe/anzahl>.05) aufnahmefehler.push(fall+' Abstand in cm '+(100*summe/anzahl).toFixed(2));
  }
  pruefeGelenke(fall,bereich);
  assert.ok(sprung<=.14,fall+' Sprung '+sprung);
  assert.ok(gleiten<=.03,fall+' Gleiten '+gleiten);
  assert.ok(minimum>=-1e-6 && spitze>=0,fall+' Boden '+minimum+' Spitze '+spitze);
  bericht.max=Math.max(bericht.max,abw);
  bericht.mittel+=summe;
  bericht.weg=Math.max(bericht.weg,sprung);
  bericht.becken=Math.max(bericht.becken,wurzel);
  bericht.gleiten=Math.max(bericht.gleiten,gleiten);
  bericht.spitze=Math.min(bericht.spitze,spitze);
  bericht.boden=Math.min(bericht.boden,minimum);
  if(lasten) console.log(fall,eng);
}

// Kimodo22. Zwei Stützstellen beiderseits des ersten und letzten
// Messbilds. Phasen und Vorschritt kommen aus der echten Kampfuhr.
function vergleich(waffe:WaffenArt,aktion:Probe['aktion'],sektor:number,ab:number,stand=false) {
  const bilder:Messbild[]=[];
  film(sektor,0,waffe,undefined,undefined,{aktion,ab,stand,bilder});
  for(let i=1;i<bilder.length;i++) {
    const w=bilder[i].winkel;
    for(const k of Object.keys(w)) w[k]-=360*Math.round((w[k]-bilder[i-1].winkel[k])/360);
  }
  return bilder;
}
function sprung22(r:Messbild[],i:number,k:string,raum=false) {
  if(raum && r[i].arme[k]) {
    const v=(j:number)=>r[i+j].arme[k];
    return v(2).clone().sub(v(1)).sub(v(-1)).add(v(-2)).length()/3/GRAD;
  }
  const a=(j:number)=>r[i+j].winkel[k];
  return Math.abs(a(2)-a(1)-a(-1)+a(-2))/3;
}
const fehler22:string[]=[], bahnfehler:string[]=[];
const hoechste:Record<string,number>={};
for(const art of ['klinge','axt','speer'] as const) for(const aktion of ['leicht','schwer','block'] as const) {
  const stand=vergleich(art,aktion,2,30,true);
  const gelenke=Object.keys(stand[0].winkel).filter(k=>k!=='richtung');
  if(aktion==='leicht') {
    const spitzen:string[]=[];
    for(let i=3;i<stand.length-2;i++) for(const k of gelenke) {
      const v=sprung22(stand,i,k);
      if(v>4) spitzen.push(k+' '+(i-3)+'/'+v.toFixed(2));
    }
    console.log(art,'Stand ab 0, Bild/Grad je Bild²',spitzen.join(', '));
  }
  let spitze=0, schlechtester='', verfehlt=0;
  // Räumlich an den Axtschlägen aus 124_07 und Kimodo. Die übrigen Hiebe
  // und Blöcke haben keine Aufnahme, dort bleibt die Seitenebene Tor.
  const raum=art==='axt' && aktion!=='block', offen={wert:0,text:''};
  for(const d of [2,-1,4,0]) for(const ab of d?[30,48]:[48,54]) {
    const r=vergleich(art,aktion,d,ab), id=[art,aktion,d,ab].join(' ');
    const fehler:string[]=[];
    let daneben=false;
    const abgehoben=stand[0].sohlen.map((_,j)=>r[2].sohlen[j]>1e-6);
    const pruefe=(k:string,v:number,g:number,i:number)=>{
      hoechste[k]=Math.max(hoechste[k]??0,v);
      if(!(v<=g+1e-6)) fehler.push(k+' '+(i-3)+'/'+v.toFixed(2)+'>'+g.toFixed(2));
    };
    for(let i=3;i<r.length;i++) {
      const b=r[i],a=r[i-1];
      assert.equal(b.aktiv,stand[i].aktiv);
      if(b.aktiv) {
        const d=100*b.spitze.distanceTo(stand[i].spitze);
        assert.ok(Number.isFinite(d));
        if(d>spitze) { spitze=d; schlechtester=id+' Bild '+(i-3); }
        if(d>5) daneben=true;
      }
      if(i>32) continue;
      for(const k of gelenke) pruefe(k,sprung22(r,i,k,raum),Math.max(5,sprung22(stand,i,k,raum)+1),i);
      if(!raum) for(const k of ['Schulter l','Schulter r']) {
        const v=sprung22(r,i,k,true);
        if(v>Math.max(5,sprung22(stand,i,k,true)+1)+1e-6 && v>offen.wert) Object.assign(offen,{wert:v,text:id+' '+k+' Bild '+(i-3)});
      }
      const weg=b.p.clone().sub(a.p);
      pruefe('Hub',100*Math.abs(weg.y),2,i);
      const davor=a.p.y-r[i-2].p.y, danach=r[i+1].p.y-b.p.y;
      if(Math.min(Math.abs(davor),Math.abs(danach))>1e-10 && davor*weg.y<0 && weg.y*danach<0) pruefe('Umkehr',100*Math.abs(weg.y),0,i);
      pruefe('Versatz',100*b.p.clone().sub(b.regel).setY(0).length(),grenzen.versatz,i);
      const fuss=!d || d===4 && ab===48 || d===-1?0:1;
      if((!d||d===4||ab===48) && i<12)
        pruefe('Stütze',100*b.punkte[fuss].clone().sub(r[2].punkte[fuss]).setY(0).length(),grenzen.gleiten,i);
      const gier=b.gier-a.gier;
      pruefe('Gier',Math.abs(Math.atan2(Math.sin(gier),Math.cos(gier)))/GRAD,grenzen.gier,i);
      for(const j of [0,1]) {
        if(b.sohlen[j]>1e-6) abgehoben[j]=true;
        if(!abgehoben[j]) pruefe('Abheben',100*b.punkte[j].clone().sub(r[2].punkte[j]).setY(0).length(),grenzen.gleiten,i);
      }
      pruefe('Weg',100*weg.setY(0).length(),grenzen.weg,i);
      pruefe('Wechsel',100*weg.sub(a.p).add(r[i-2].p).setY(0).length(),grenzen.wechsel,i);
      for(const j of [2,3,4,5]) pruefe(j<4?'Hand':'Fuß',100*b.punkte[j].distanceTo(a.punkte[j]),16,i);
    }
    if(daneben) verfehlt++;
    if(fehler.length) fehler22.push(id+' '+fehler.join(', '));
  }
  if(offen.wert) console.log('Ohne Aufnahme, offen: Schulter im Raum',offen.text,offen.wert.toFixed(1)+'° je Bild²');
  if(aktion!=='block') {
    const aktiv=stand.slice(3).filter(b=>b.aktiv);
    assert.ok(aktiv.length);
    const hand=Math.max(...aktiv.map(b=>b.punkte[3].distanceTo(stand[stand.indexOf(b)-1].punkte[3])));
    const versatz=Math.max(...aktiv.map(b=>b.p.clone().sub(b.regel).setY(0).length()));
    const text=schlechtester+' Spitze '+spitze.toFixed(2)+' cm, '+verfehlt+'/8 über 5 cm';
    console.log(text,'Stand Hand cm/Bild', (100*hand).toFixed(2),'Versatz cm',(100*versatz).toFixed(2));
    if(verfehlt) bahnfehler.push(text);
    // Beide Holzschläge müssen nach dem Ausweichen im aktiven Fenster
    // wieder die Bahn des Standhiebs erreichen, auch im normalen Lauf.
    if(art==='axt') assert.equal(verfehlt,0,text);
  }
}
console.log('Kimodo22, Maxima in cm und Grad bei 60 Hz',hoechste);
assert.deepEqual(fehler22,[]);
if(abnahme || process.argv.includes('--waffenbahn')) assert.deepEqual(bahnfehler,[],'Waffenspitze im Trefferfenster');
for(const art of [undefined,'klinge','axt','speer'] as const) {
  for(const d of richtungen) for(const hang of [0,15]) film(d,hang,art);
}
for(const von of ['Gang','Lauf','Erholung'] as const) for(const d of [2,4,-1]) film(d,0,von==='Erholung'?'klinge':undefined,von);
bericht.mittel/=bericht.bilder;
console.log('D1462, m, Bilder über 6 cm gegen CMU',bericht);
if(mitNetz) console.log('Schnitte der Dreiecksnetze in mm',eng);

if(mitNetz) {
  const treffer=Object.keys(eng).filter(k=>k.startsWith('hand') || k.endsWith('stahl'));
  assert.deepEqual(treffer,[],'Waffe in der Hand schneidet Körper oder Lasten');
}
if(abnahme) assert.deepEqual({bilder:bericht.ueber,schnitte:eng},{bilder:0,schnitte:{}},
  'D1462 erfordert in jedem Bild höchstens 6 cm mittlere Abweichung und freie Tragepunkte');

for(const d of richtungen) {
  for(const von of [undefined,'Gang','Lauf'] as const) for(const art of [undefined,'klinge','axt','speer'] as const)
    for(const folge of d ? ['Ende','Schlag','Schritt'] as const : ['Ende'] as const) film(d,0,art,von,folge);
}
for(const [id,r] of reihen) {
  console.log(id,Object.entries(r).map(([k,v])=>k+' '+v.toFixed(2)).join(' '));
  assert.ok(r.kopf>0);
}
assert.equal(reihen.size,richtungen.length+2);
assert.deepEqual([...verletzungen.values()],[]);
assert.deepEqual(aufnahmefehler,[],'CMU und Stand gegen Spiel. Jeweils Minimum, Maximum und Sprunggrenze bzw. Sprung in Grad, zuletzt Bildnummer');
