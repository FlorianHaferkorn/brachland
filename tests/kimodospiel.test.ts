/** D1338/1339 · Filmprotokoll bei 30 und 60 Hz am Spielmodell einschließlich Stiefel. */
import { armpruefung, netzpruefung, tragpruefung } from '../tools/kimodonetz.js';
import { gelenkbild, winkelprobe, gelenkgrenzen, beide, erweitere, pruefeGelenke, netzwerte, clipprobe } from '../tools/kimodowinkel.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { gangStufen } from '../src/figur/fortbewegung.js';
import { hiebClipzeit, schlagebene, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import { rollwaffen, ladeTragteile } from './kimodowaffen.js';
import { baueKleiderfall } from '../src/spieler/kleiderfall.js';
import { kimodorolle, rollwechsel, rollzeit, rollhang, rollauslauf, rollantritt } from '../src/spieler/kimodorolle.js';
import { kimodolauf, laufarme } from '../src/spieler/kimodolauf.js';
import { gelenkclip } from '../src/spieler/kimodogelenke.js';
import { Kimodostand } from '../src/spieler/kimodostand.js';
import { Kimodoarm } from '../src/spieler/kimodoarm.js';
import { Kimodofuehrung } from '../src/spieler/kimodofuehrung.js';
import { Kimodoanatomie } from '../src/spieler/kimodoanatomie.js';
import { Kimodoblick, kopfGegenBrust } from '../src/spieler/kimodoblick.js';
import { neuerKaempfer, setzeRolleAn, simuliere, SPIELERIN, KIMODO_SPIELERIN, KOMBO_AB } from '../src/kampf/echtzeit.js';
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
import { Handschwung } from '../src/figur/nachschwung.js';
import { spiegle } from '../src/spieler/leerehaende.js';
import { ersterZyklus, kimodoBank, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { ABSPRUNG, BEWEGUNG, GEHEN, lenkeSprint, SCHWERKRAFT } from '../src/spieler/tempo.js';
import { offeneStellen, type Offen } from './offeneStellen.js';
import offenListe from './kimodo-offen.json';
// D1842. Mit ?kimodo=1 ist das Renntempo im Spiel 6,5 m/s.
const RENNEN = BEWEGUNG.laufen.rennen.kimodo;
const offen = offeneStellen(offenListe as Offen[]);
import { bereiteSkelett } from '../src/spieler/held.js';
import { menschlicheMasse, haltungFuer } from '../src/spieler/koerpermass.js';

// Nur das Material ersetzen, damit Node keine Bilder dekodieren muss.
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(() => ({ name: 'OhneTextur', loadMaterial: async () => new T.MeshStandardMaterial() }));
const lade = (name: string) => lader.parseAsync(Uint8Array.from(readFileSync('public/figuren/held/' + name + '.glb')).buffer, '');
const figur = (await lade('w-waldlaeufer-fein')).scene;
menschlicheMasse(figur, 'w'); // Im Browser Vorgabe an, in Node sonst aus.
bereiteSkelett(figur, 'w');
const klingenmodell=(await lader.parseAsync(Uint8Array.from(readFileSync('public'+feinePfad('klinge',0))).buffer,'')).scene;
const aermel=armpruefung(figur,klingenmodell);
const schnitte=netzpruefung(figur), winkel12=winkelprobe(figur);
const bericht12:Record<string,Record<string,[number,number]>>={};
function bild12(name:string,anfang:boolean) {
  const b=bericht12[name]??={};
  erweitere(b,winkel12(anfang));
  erweitere(b,netzwerte(schnitte));
}
// Runde 15. Anbringen in der Ruhepose vor dem ersten Clip.
const gurtNetz = figur.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
const ohneGurt = gurtNetz.geometry, ohneHalter = gurtNetz.skeleton;
const loeseTasche = tascheAmGurt(figur);
assert.ok(loeseTasche, 'Tasche am Waldläufer fehlt');
// gaengerkleid.mjs hängt alle Teile der Tasche einschließlich der
// Verschlüsse mit genau einem Satz Gewichte auf. Unabhängig von
// den Ecknummern prüfen, dass nur diese Bindung gewechselt hat.
{
  const { skinIndex, skinWeight } = ohneGurt.attributes;
  const neu = gurtNetz.geometry.attributes;
  assert.deepEqual(gurtNetz.geometry.index!.array, ohneGurt.index!.array);
  const teil = 12764, jacke = FIGUR.kimodo.tragen.tasche.jacke;
  assert.ok(ohneGurt.attributes._saum.getX(jacke)>.95);
  let ecken = 0;
  for (let i = 0; i < skinIndex.count; i++) {
    const tasche = [0,1,2,3].every(j => skinIndex.getComponent(i,j) === skinIndex.getComponent(teil,j)
      && skinWeight.getComponent(i,j) === skinWeight.getComponent(teil,j));
    if (tasche) ecken++;
    for (const [name,alt] of Object.entries(ohneGurt.attributes)) {
      if (tasche && (name==='position' || name==='normal')) continue;
      const von=tasche && (name==='skinIndex' || name==='skinWeight') ? jacke : i;
      for(let j=0;j<alt.itemSize;j++) assert.equal(neu[name].getComponent(i,j),alt.getComponent(von,j));
    }
  }
  assert.equal(ecken, 1387);
}
const traeger = await ladeTragteile(figur, false);
const tragnetz = tragpruefung(figur,traeger.teile);
const tragbilder: {name:string; i:number; werte:ReturnType<typeof tragnetz>}[] = [];
function tragefolge() {
  const saum = baueKleiderfall(figur)!;
  const jacke = figur.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
  const gewichte = jacke.morphTargetInfluences!;
  let anfang = true;
  return {
    bild(name:string, i:number, tempo:number, boden:(x:number,z:number)=>number) {
      jacke.morphTargetInfluences = gewichte;
      saum.schritt(dt,gruppe.position,gruppe.rotation.y);
      traeger.schritt(dt,tempo,anfang);
      anfang = false;
      if(name==='Stand') {
        const richtung=new T.Vector3(0,-1,0).applyQuaternion(traeger.teile.klinge.getWorldQuaternion(new T.Quaternion()))
          .applyQuaternion(figur.getWorldQuaternion(new T.Quaternion()).invert());
        const grad=Math.acos(-richtung.y)/GRAD;
        assert.ok(grad>=15 && grad<=35 && richtung.z>0,'Klinge im Stand nach hinten unten '+grad);
      }
      if(name) tragbilder.push({name,i,werte:tragnetz(boden)});
      // Die älteren Gelenkproben werten dieselbe unveränderte Kleidung wie bisher aus.
      jacke.morphTargetInfluences = undefined;
    },
    loese:saum.loese,
  };
}
const datei = await lade('held-clips-kimodo');
const bestand = [...haltungFuer((await lade('held-clips')).animations, figur, 'w', true), ...(await lade('held-clips-aufnahmen')).animations];
type Clipdatei = Parameters<typeof kimodoBank>[1];
const startdatei=await lade('held-clips-antritt');
const gltf=startdatei.parser.json;
assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'));
assert.ok(gltf.accessors.some((a:{normalized?:boolean;componentType:number})=>a.normalized && a.componentType===5122));
const clips = kimodoBank(bestand, datei as unknown as Clipdatei, startdatei as unknown as Clipdatei,
  (await lade('held-clips-sprung')).animations);
const clip = (name: string) => clips.find(c => c.name === name)!;
// Alle drei Glieder beider Hände, auch beim Wechsel zum Sprint.
function fingerlage(c: T.AnimationClip, name: string) {
  const spur = c.tracks.find(t=>t.name === name+'.quaternion')!;
  return new T.Quaternion().fromArray(spur.values).normalize();
}
// D1463. Linke Idle-Hand aus Auf_Stand vor dem Umbau, dazu die vorhandene
// lockere Haltung aus D1335. Auch die Beugeseite prüfen (+X zum Handteller).
const grundhand = bestand.find(c=>c.name===STANDCLIP)!;
const beugung = {index:[6,10,6],middle:[10,14,8],ring:[14,18,10],pinky:[18,20,12],thumb:[0,0,0]};
for (const c of clips.filter(c=>[STANDCLIP,'Auf_Gang','Auf_Lauf','Koerper_Sprint'].includes(c.name) || c.name.startsWith('Kim_'))) {
  const locker = c.name.startsWith('Auf_') || /^Kim_(Antritt|Anlauf|Lauf|Trab|Links|Rechts|Auslauf)/.test(c.name);
  for (const [f,grund] of Object.entries(beugung)) for (const j of [1,2,3]) {
    const n = f+'_0'+j+'_', links = fingerlage(c,n+'l'), rechts = fingerlage(c,n+'r');
    assert.ok(spiegle(rechts).angleTo(links) < 1e-6);
    const grad = grund[j-1] + (locker ? 0 : (f==='thumb' ? [-3,0,0] : [32,38,24])[j-1]);
    const ziel = fingerlage(grundhand,n+'l').multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),grad*GRAD));
    assert.ok(links.angleTo(ziel)/GRAD < .001, c.name+' '+n+'Fingerbeugung');
  }
}
for (const c of clips.filter(c=>c.name.startsWith('Kim_'))) {
  pruefeGelenke(c.name,clipprobe(figur,c,schnitte));
}
const kn = (name: string) => figur.getObjectByName(name)!;
// D1463, kimodo24. Erst nach der Korrektur an der gepackten Hand
// prüfen. In Blatt 2 Nr. 39/52 liegen alle Finger eng beieinander.
// In Blatt 1 Nr. 35 bleibt eine Öffnung zwischen Zeigefinger und
// Daumen, in der lockeren Faust schließt sich dieser Zwischenraum.
{
  const mixer = new T.AnimationMixer(figur);
  const hand = new Kimodoanatomie(figur,baueSohlenkontakt(figur,true)!);
  const {kimodo} = BEWEGUNG.laufen.rennen;
  const glieder = ['l','r'].flatMap(s=>['index','middle','ring','pinky'].flatMap(f=>
    [1,2].map(j=>{
      const b=kn(f+'_0'+j+'_'+s);
      return {b,nullage:j===1?b.quaternion.clone().invert():new T.Quaternion(),lauf:NaN};
    })));
  const kuppen = new Map<string,(()=>T.Vector3)[]>();
  figur.traverse(m=>{
    if (!(m instanceof T.SkinnedMesh) || /Schatten/.test(m.name)) return;
    const {skinIndex}=m.geometry.attributes;
    for(let i=0;i<skinIndex.count;i++) {
      const name=m.skeleton.bones[skinIndex.getX(i)].name;
      if(!/^(index|thumb)_03_[lr]$/.test(name)) continue;
      if(!kuppen.has(name)) kuppen.set(name,[]);
      kuppen.get(name)!.push(()=>m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld));
    }
  });
  const abstand = (seite:string) => {
    const haut = (f:string)=>kuppen.get(f+'_03_'+seite)!.map(p=>p());
    const finger=haut('index');
    const achse=new T.Vector3(1,0,0).applyQuaternion(kn('index_03_'+seite).getWorldQuaternion(new T.Quaternion()));
    const quer=finger.map(p=>p.dot(achse));
    const luecke=Math.min(...haut('thumb').flatMap(p=>finger.map(q=>q.distanceTo(p))));
    return luecke/(Math.max(...quer)-Math.min(...quer));
  };
  const oeffnung = (tempo:number) => {
    const anteil = Math.max(0,(tempo-GEHEN)/(kimodo-GEHEN));
    mixer.clipAction(clip(tempo ? 'Kim_Lauf' : STANDCLIP)).setEffectiveWeight(1-anteil).play();
    mixer.clipAction(clip('Kim_Sprint')).setEffectiveWeight(anteil).play();
    mixer.update(0);
    hand.schritt(undefined,0,undefined,tempo,1/60,tempo?'gang':'stand',0,null,false,!!tempo,false);
    figur.updateMatrixWorld(true);
    for(const glied of glieder) {
      const {b,nullage}=glied;
      const grad=new T.Euler().setFromQuaternion(nullage.clone().multiply(b.quaternion),'XZY').x/GRAD;
      if(tempo===GEHEN) {
        assert.ok(grad>=35 && grad<=55,b.name+' halbe Faust '+grad);
        glied.lauf=grad;
      }
      if(tempo===kimodo) assert.ok(grad>glied.lauf,b.name+' fester als im Lauf '+grad);
    }
    for(const s of ['l','r']) {
      const ort=(f:string,j:number)=>kn(f+'_0'+j+'_'+s).getWorldPosition(new T.Vector3());
      const reihe=['index','middle','ring','pinky'];
      const quer=ort('index',1).sub(ort('pinky',1)).normalize();
      for(let i=1;i<reihe.length;i++) {
        const breite=(j:number)=>ort(reihe[i-1],j).sub(ort(reihe[i],j)).dot(quer);
        assert.ok(breite(3)>0 && breite(3)<breite(1),'Fingerfolge und Annäherung '+tempo+' '+s+' '+reihe[i]);
      }
    }
    const ergebnis=['l','r'].map(abstand);
    hand.loese();
    mixer.stopAllAction();
    return ergebnis;
  };
  const stand=oeffnung(0),lauf=oeffnung(GEHEN),sprint=oeffnung(kimodo);
  for(const [i,d] of sprint.entries()) {
    assert.ok(stand[i]>lauf[i] && lauf[i]>d,'Öffnung vom Stand bis zum Sprint '+i);
    assert.ok(lauf[i]<1/4,'Daumen im Lauf am Zeigefinger '+i+' '+lauf[i]+' Fingerbreiten');
    // Eine Lücke von einem Pixel in Nr. 39 entspricht etwa einem
    // Viertel der sichtbaren Zeigefingerdicke (vier Pixel).
    assert.ok(d<1/4,'Daumen an der Kuppe '+i+' '+d+' Fingerbreiten');
  }
}
// D1463, kimodo32. Leere Scheide wie bei gezogener Klinge und beide
// Rückenwaffen. Auslenkung ab Bindung am Trageknochen, getrennt von
// dessen eigener Bewegung. Die Achsen gelten in der stehenden Figur.
{
  const mixer=new T.AnimationMixer(figur);
  const last=['scheide','speer','axt'].map(name=>{
    const b=traeger.teile[name];
    const basis=figur.getWorldQuaternion(new T.Quaternion()).invert().multiply(b.parent!.getWorldQuaternion(new T.Quaternion()));
    return {name,b,basis,ruhe:b.quaternion.clone().invert().multiply(basis.clone().invert())};
  });
  traeger.teile.klinge.visible=false;
  const scheide=last[0].b, bindung=scheide.quaternion.clone();
  const leerproben=[];
  for(const [name,tempo] of [['Kim_Lauf',GEHEN],['Kim_Sprint',BEWEGUNG.laufen.rennen.kimodo]] as const) {
    mixer.clipAction(clip(name)).play();
    const maxima=last.map(()=>[0,0]);
    const gurt:number[]=[], leder:number[]=[], abstand:number[]=[];
    // Frontansicht am ungekippten Spielrig. Die Scheidenachse ist -Y,
    // der Sollverlauf dieselbe Achse fest in der Bindung am Becken.
    const neigung=(q:T.Quaternion)=>{
      const d=new T.Vector3(0,-1,0).applyQuaternion(q);
      return Math.atan2(-d.x,-d.y)/GRAD;
    };
    for(let i=0;i<180;i++) {
      mixer.update(1/60);
      traeger.schritt(1/60,tempo,!i);
      gurt.push(neigung(scheide.parent!.getWorldQuaternion(new T.Quaternion()).multiply(bindung)));
      leder.push(neigung(scheide.getWorldQuaternion(new T.Quaternion())));
      abstand.push(tragnetz(()=>0).scheide.koerper);
      for(const [j,{b,basis,ruhe}] of last.entries()) {
        const q=basis.clone().multiply(b.quaternion).multiply(ruhe).normalize();
        const e=new T.Euler().setFromQuaternion(q,'ZXY');
        maxima[j][0]=Math.max(maxima[j][0],Math.abs(e.z)/GRAD);
        maxima[j][1]=Math.max(maxima[j][1],Math.abs(e.x)/GRAD);
      }
    }
    const ausschlag=Math.max(...leder)-Math.min(...leder);
    // Kreuzkorrelation über ± einen halben Einzelschritt, gleiche
    // Zahl von Wertepaaren bei jeder Verschiebung.
    const rand=Math.floor(clip(name).duration*60/8);
    const mittel=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
    const a=mittel(gurt), b=mittel(leder);
    const folge=Array.from({length:2*rand+1},(_,j)=>
      gurt.slice(rand,-rand).reduce((s,x,i)=>s+(x-a)*(leder[i+j]-b),0));
    const nachlauf=folge.indexOf(Math.max(...folge))-rand;
    console.log(name,'Scheide im Raum, Grad gesamt, Nachlauf in Bildern, Abstand in m',
      ausschlag,nachlauf,Math.min(...abstand));
    leerproben.push({name,ausschlag,nachlauf,rand,luft:Math.min(...abstand)});
    for(const [j,{name:teil}] of last.entries()) {
      const [quer,laengs]=maxima[j];
      console.log(name,teil,'Ausschlag quer/längs in Grad',quer,laengs);
      assert.ok(quer<=8+1e-6 && laengs<=12+1e-6,name+' '+teil+' pendelt');
    }
    mixer.stopAllAction();
  }
  for(const {name,ausschlag,nachlauf,rand,luft} of leerproben) {
    assert.ok(ausschlag<=15 && nachlauf>0 && nachlauf<rand,name+' Scheide am Weltlot');
    assert.ok(luft>0,name+' leere Scheide schneidet Bein oder Jacke');
  }
  traeger.teile.klinge.visible=true;
  traeger.schritt(0,0,true);
}
const blickAchse = new T.Vector3(0,0,-1).applyQuaternion(kn('Head').getWorldQuaternion(new T.Quaternion()).invert());
const ballen = ['ball_l','ball_r'].map(kn), fuesse = ['foot_l','foot_r'].map(kn);
const g = FIGUR.gang;
const mess = g.aufnahmen.map(a => messeGang(figur, ersterZyklus(clip(a.clip), a.zyklen), fuesse,
  g.standHoehe, 64, { ballen, mass: g.sohle }));
const gruppe = new T.Group(), neigung = new T.Group();
gruppe.add(neigung); neigung.add(figur);
const dt = 1/60;
const laufclip = clip('Kim_Lauf'), quelle = clip('Auf_Lauf09');
const schritt = (laufclip.userData.bahn as number[][]).at(-1)![0];
assert.equal(laufclip.userData.cmuZyklen,2);
// Kniewinkel der Laufaufnahme 09_04/06 je Seite bei 60 Hz: Streckung
// am Abdruck und Einfedern vom Aufsetzen bis zur tiefsten Beugung.
const knie09 = [0,1].map(s=>{
  const y=new T.Vector3(0,1,0), n=Math.round(laufclip.duration*60);
  const w=Array.from({length:n},(_,i)=>180-y.angleTo(y.clone().applyQuaternion(
    new T.Quaternion().fromArray((laufclip.userData.knieQuelle as (zeit:number,seite:number)=>number[])(i/60,s))))/GRAD);
  const steht=(i:number)=>!!((laufclip.userData.bahn as number[][])[i%n][2] & 3<<2*s);
  const auf=w.flatMap((_,i)=>steht(i) && !steht(i+n-1)?[w[i]-Math.min(...Array.from({length:10},(_,j)=>w[(i+j)%n]))]:[]);
  assert.equal(auf.length,2);
  return {ab:Math.max(...w),federn:auf.reduce((a,b)=>a+b)/auf.length};
});
console.log('Knie in 09_04/06, links und rechts',knie09);
for (const name of ['Kim_Lauf','Kim_Trab','Kim_Sprint']) {
  for (const t of clip(name).tracks) {
    if (!/^(clavicle|upperarm|lowerarm|hand|spine|neck|Head)/.test(t.name)) continue;
    const anfang = new T.Quaternion().fromArray(t.values).normalize();
    const ende = new T.Quaternion().fromArray(t.values,t.values.length-4).normalize();
    assert.ok(anfang.angleTo(ende)<1e-5,name+' Naht '+t.name);
  }
}
// Hips-Weg horizontal, 0,876 m Beinlänge. 09_04 [30,118) und
// 09_06 [16,104) bei 120 Hz ergeben je einen Doppelschritt.
assert.ok(Math.abs(laufclip.duration/quelle.duration-1)+Math.abs(schritt/(2.691392+2.695993)-1) <= .1);
const sprintquelle=clip('Auf_Sprint');
const zeit104=(zeit:number)=>((2*zeit/laufclip.duration-18.5/24+1)*sprintquelle.duration+31/120)%sprintquelle.duration;
const spuren = new Map(quelle.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
function zeit09(zeit:number) {
  // Stützmitten im 60-Hz-Raster, einschließlich der Schleifengrenze.
  const mitten = [32.9,53.9,75.4,95.9,116.9];
  const u = (4*zeit/laufclip.duration-2*18.5/24+2)%4, k = Math.floor(u);
  return T.MathUtils.lerp(mitten[k],mitten[k+1],u-k)%84/60;
}
const winkel09=(name:string,zeit:number)=>new T.Quaternion().fromArray(spuren.get(name+'.quaternion')!.evaluate(zeit09(zeit))).normalize();
const kniebeuge=(q:T.Quaternion)=>new T.Vector3(0,1,0).angleTo(new T.Vector3(0,1,0).applyQuaternion(q));
function aufnahme(zeit: number, seite: string) {
  return [winkel09('pelvis',zeit).multiply(winkel09('thigh_'+seite,zeit)),winkel09('calf_'+seite,zeit)];
}
// Kleinste Ellbogenspanne P4 bis P96 in Grad, je Seite und Doppelschritt.
const ellbogen09=Math.min(...['l','r'].flatMap(s=>[0,42].map(ab=>{
  const reihe=Array.from({length:42},(_,i)=>kniebeuge(winkel09('lowerarm_'+s,(ab+i)/60))/GRAD);
  return quantil(reihe,.96)-quantil(reihe,.04);
})));
// Beckenfilter und Übertragung auf die Schulterbreite vor der
// Scharnierkorrektur. Die beiden Mixer unten nutzen dieselben Vorlagen.
const laufvorlage=kimodolauf(quelle,quelle,datei.scene);
const beine09=gelenkclip(laufvorlage,datei.scene).tracks.filter(t=>/^(thigh|foot|ball)_/.test(t.name));
const vergleich09=laufvorlage.tracks.filter(t=>/^(pelvis|clavicle|upperarm|lowerarm|hand|spine|neck|Head|calf).*quaternion$/.test(t.name));
const armspur=/^(clavicle|upperarm|lowerarm|hand)_/;
const sprintarme=new T.AnimationClip('Arme',sprintquelle.duration,sprintquelle.tracks.filter(t=>armspur.test(t.name)));
// Blick, Spiegelung und Knie unabhängig vom Clipbau direkt an den
// gepackten Rohspuren prüfen. Ein halber Doppelschritt dauert 21 Bilder.
const blick09=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),21*GRAD);
for(const c of [laufclip,clip('Kim_Sprint')]) {
  assert.equal(c.duration,laufclip.duration);
  for(const t of [...vergleich09,...beine09]) {
    const r=c.tracks.find(k=>k.name===t.name)!;
    const sprint=c!==laufclip && armspur.test(t.name);
    const kanal=(sprint?sprintarme.tracks.find(k=>k.name===t.name)!:t).InterpolantFactoryMethodLinear(new Float32Array(4));
    const y=new T.Vector3(0,1,0);
    for(const [i,zeit] of r.times.entries()) {
      const soll=new T.Quaternion().fromArray(kanal.evaluate(sprint?zeit104(zeit):zeit)).normalize();
      const ist=new T.Quaternion().fromArray(r.values,4*i).normalize();
      const name=t.name.split('.')[0];
      if(!sprint && /^(lowerarm|hand)_/.test(name)) {
        const links=name.endsWith('_l'), gegen=name.slice(0,-1)+(links?'r':'l');
        soll.copy(winkel09(name,zeit)).slerp(spiegle(winkel09(gegen,(zeit+21/60)%laufclip.duration)),links?.22:.7);
      } else if(name==='neck_01') {
        const brust=['pelvis','spine_01','spine_02','spine_03'].reduce((q,n)=>q.multiply(winkel09(n,zeit)),new T.Quaternion());
        soll.copy(brust).invert().multiply(blick09).multiply(brust).multiply(winkel09(name,zeit));
      } else if(/^(calf_|spine_0[23]|Head)/.test(name)) soll.copy(winkel09(name,zeit));
      const beugung=(q:T.Quaternion)=>y.angleTo(y.clone().applyQuaternion(q));
      const fehler=/^(lowerarm|calf)/.test(t.name)?Math.abs(beugung(soll)-beugung(ist))
        :t.name.startsWith('upperarm')?y.clone().applyQuaternion(soll).angleTo(y.clone().applyQuaternion(ist))
        :soll.angleTo(ist);
      assert.ok(fehler<1e-5,c.name+' '+t.name+' Bild '+i+' '+fehler/GRAD+'°');
    }
  }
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

// D1338 · Die Vorgabe lädt für Roll und Koerper_Rolle die Videobank.
// Alte Speerstütze nur in der Gegenprobe. Waffen und Schattenhülle
// zählen nie zur tiefsten Ecke des verformten Körpers.
const rueckenwaffen = await rollwaffen(figur);
const video = haltungFuer((await lade('held-clips-video')).animations,figur,'w',true);
const altrolle = video.find(c=>c.name==='Roll')!;
const rollquelle=clip('Kim_Rolle');
const neurolle=kimodorolle(figur,rollquelle);
assert.equal(neurolle.duration,KIMODO_SPIELERIN.rolle.dauer+.2);
for(let i=1;i<=Math.round(neurolle.duration/dt);i++)
  assert.ok((rollzeit(i)-rollzeit(i-1))/dt<=2.2+1e-8,'Tempo der Aufnahme 127_24 bei Bild '+i);
const rollspuren=rollquelle.tracks.filter(t=>t.name.endsWith('.quaternion')).map(t=>({
  knochen:kn(t.name.split('.')[0]), lage:t.InterpolantFactoryMethodLinear(new Float32Array(4)),
}));
const haut:T.SkinnedMesh[]=[];
figur.traverse(o=>{ if(o instanceof T.SkinnedMesh && o.name!=='Schattenhuelle') haut.push(o); });
function rollenfilm(neu:boolean, richtung:number, hang:number, anlauf=90) {
  const werte = neu ? KIMODO_SPIELERIN : SPIELERIN;
  const regel = werte.rolle, s = neuerKaempfer('Test',werte,0,0);
  const einstieg = neu ? FIGUR.kimodo.rolle.einstieg : FIGUR.uebergang.rolle;
  s.ausdauerFremd=true;
  const welt = {spielerin:s,gegner:[],ziel:null};
  const boden = (_x:number,z:number)=>-z*Math.tan(hang*GRAD);
  const gier = richtung*GRAD;
  const ansicht = new T.Group();
  gruppe.add(ansicht); ansicht.add(neigung);
  gruppe.rotation.y=0; gruppe.position.set(0,0,0); neigung.rotation.set(0,0,0);
  const mixer = new T.AnimationMixer(figur);
  const bank = (name:string)=>mixer.clipAction(clip(name));
  const rolle = mixer.clipAction(neu?neurolle:altrolle).setLoop(T.LoopOnce,1);
  rolle.timeScale=rolle.getClip().duration/(regel.dauer+.2);
  const k = new Kimodoschritt(), v={x:0,z:0};
  const sohle = baueSohlenkontakt(figur,true)!;
  const tr = new PosenTraegheit(sammleKnochen(figur)), fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief);
  const haende = ['l','r'].map(seite=>new Handschwung(kn('hand_'+seite),FIGUR.nachschwung.hand));
  const reihe:number[]=[], gleiten:number[]=[], sprung:number[]=[], waffen=[0,0];
  const normal = new T.Vector3(0,Math.cos(hang*GRAD),Math.sin(hang*GRAD));
  const kontakt:string[]=[], drehen:number[]=[], tragend:number[]=[];
  const davor = new T.Quaternion();
  const p = new T.Vector3(), vorher = new T.Vector3();
  let punkt:T.SkinnedMesh|undefined, index=0, kopf=Infinity;
  const vorherWelt=new T.Vector3(), achse=new T.Vector3(-Math.sin(gier),0,-Math.cos(gier));
  const weg:number[]=[], fehler:number[]=[], ein:number[]=[], aus:number[]=[];
  const kern:number[]=[];
  const glieder=['hand_l','hand_r','foot_l','foot_r','Head','lowerarm_r','lowerarm_l','calf_l','calf_r']
    .map(n=>({b:kn(n),punkt:new T.Vector3()}));
  const blende=rollwechsel(figur,neurolle);
  const wechsel=new Kimodowechsel(figur);
  let aktiv = bank(STANDCLIP).play();
  for(let i=-anlauf;i<Math.round(regel.dauer/dt)+25;i++){
    wechsel.loese();
    ansicht.position.set(0,0,0); ansicht.quaternion.identity();
    if(!i) assert.ok(setzeRolleAn(s,-Math.sin(gier),-Math.cos(gier)));
    const rollt=s.phase==='rolle';
    k.rollenschritt(v,s,rollt?Math.min(dt,regel.dauer-s.zeit):0,!rollt,true);
    const blick=i<0?0:gier;
    if(rollt) simuliere(welt,dt);
    else {
      k.lenke(v,-GEHEN*Math.sin(blick),-GEHEN*Math.cos(blick),dt,false,false);
      s.x+=v.x*dt; s.z+=v.z*dt;
    }
    gruppe.position.set(s.x,boden(s.x,s.z),s.z);
    const tempo=Math.hypot(v.x,v.z);
    k.steigung=Math.tan(hang*GRAD)*Math.cos(blick);
    k.quersteigung=Math.tan(hang*GRAD)*Math.sin(blick);
    const probe=k.pose(bank,!rollt,tempo,blick,false,.3);
    const ziel=probe??(rollt?rolle:bank(STANDCLIP));
    if(ziel!==aktiv){
      if(neu && rollt) { tr.rollbeginn(gruppe,boden); blende.beginn(gruppe,gier,boden); }
      tr.wechsel(rollt?einstieg:FIGUR.uebergang.gang); if (aktiv?.getClip().name==='Kim_Lauf' && ziel.getClip().name.startsWith('Kim_Auslauf')) tr.insAuslauf();
      aktiv.stop(); aktiv=ziel.reset().play();
    }
    if(probe){ probe.timeScale=0; probe.time=Math.min(k.zeit,probe.getClip().duration-1e-7); }
    mixer.update(dt); tr.nachMixer(dt);
    if(neu) blende.aus(dt,rollt,!rollt);
    const e={kimodo:probe?k:undefined,knoechelhoehe:probe?sohle.knoechelhoehe:undefined,
      schulterrolle:neu&&rollt,gier:probe?k.blick:blick,tempo,rennen:RENNEN,straff:rollt?1:0,
      fokus:null,steht:false,hoeheAn:boden,fuesse:true,halten:!rollt,hang:!rollt,staerke:1,weite:probe?k.weite:1};
    const lage=fein.schritt(dt,e);
    gruppe.rotation.y=lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e); sohle.loeseStand();
    if(neu && rollt) {
      blende.ein(gruppe,rolle.time);
      rollantritt(figur,sohle,rolle.time,true);
    }
    for(const hand of haende) hand.schritt(dt,rollt?0:FIGUR.kimodo.lauf.haltung.hand,true);
    tr.ende();
    if(neu && rollt) rollhang(ansicht,boden,kn('pelvis'),dt);
    if(neu) wechsel.schritt(dt,rollt?'rolle':'gang',undefined,false);
    if(rollt){
      rueckenwaffen(dt,boden,rolle.time/rolle.getClip().duration,neu?undefined:ansicht)
        .forEach((h,j)=>waffen[j]=Math.min(waffen[j],h));
    } else if(neu) rollauslauf(ansicht,dt,sohle,boden);
    gruppe.updateMatrixWorld(true);
    if(neu && i>=-1) bild12(i<0?'Vorlauf':rollt?'Rolle':
      i*dt<neurolle.duration?'Rollenauslauf':'Gang nach Aufstehen',i===-1);
    const becken=kn('pelvis').getWorldPosition(new T.Vector3()).sub(gruppe.position);
    if(i>=0) sprung.push(becken.distanceTo(vorher));
    vorher.copy(becken);
    const weltort=becken.clone().add(gruppe.position);
    if(i>=0) weg.push(Math.abs(weltort.clone().sub(vorherWelt).dot(achse)));
    vorherWelt.copy(weltort);
    for(const {b,punkt} of glieder){
      const rel=b.getWorldPosition(new T.Vector3()).sub(weltort);
      if(i>=0) (!rollt?aus:rolle.time<=einstieg?ein:kern).push(rel.distanceTo(punkt));
      punkt.copy(rel);
    }
    // Nach der Eintrittsblende bis zum Beginn des Fußankers kommt
    // jede Gelenkdrehung aus derselben Zeit der CMU-Aufnahme.
    if(neu && rollt && i>=Math.round(einstieg/dt) && i+1<=FIGUR.kimodo.rolle.auftritt-FIGUR.kimodo.rolle.bindung){
      for(const {knochen,lage} of rollspuren) {
        const referenz=new T.Quaternion().fromArray(lage.evaluate(rollzeit(i+1))).normalize();
        fehler.push(knochen.quaternion.clone().normalize().angleTo(referenz)/GRAD);
      }
    }
    if(!rollt) {
      if(neu && i>=0 && i*dt<regel.dauer+FIGUR.uebergang.rolle)
        assert.ok(Math.abs(Math.min(...spalt(boden)))<=.02,'Erster Standfuß nach der Rolle');
      continue;
    }
    // Dieselbe Materialecke ein Bild weiterverfolgen. Die jeweils
    // tiefste Ecke kann beim Abrollen von Bild zu Bild wechseln.
    if(punkt){
      const neu=punkt.getVertexPosition(index,new T.Vector3()).applyMatrix4(punkt.matrixWorld);
      const nah=Math.abs(neu.y-boden(neu.x,neu.z))<=.02;
      const weg=neu.sub(p);
      gleiten.push(weg.addScaledVector(normal,-weg.dot(normal)).length()/dt);
      if(nah) tragend.push(gleiten.at(-1)!);
    }
    let tief=Infinity, name='';
    const ecke=new T.Vector3();
    for(const m of haut) {
      const ind=m.geometry.getAttribute('skinIndex');
      for(let j=0;j<ind.count;j++){
        m.getVertexPosition(j,ecke).applyMatrix4(m.matrixWorld);
        const h=ecke.y-boden(ecke.x,ecke.z);
        const n=m.skeleton.bones[ind.getX(j)].name;
        if(n==='Head') kopf=Math.min(kopf,h);
        if(h<tief){ tief=h; punkt=m; index=j; p.copy(ecke); name=n; }
      }
    }
    reihe.push(tief); kontakt.push(name);
    const q=kn('pelvis').quaternion.clone().normalize();
    drehen.push(i ? davor.angleTo(q)/GRAD : 0);
    davor.copy(q);
    if(process.env.BERICHT) console.log(i+1,name,...[tief,becken.y,sprung.at(-1)!,gleiten.at(-1)??0].map(x=>Math.round(x*1000)));
  }
  wechsel.loese(); mixer.stopAllAction();
  gruppe.add(neigung); gruppe.remove(ansicht);
  gruppe.position.set(0,0,0); gruppe.rotation.y=0; neigung.rotation.set(0,0,0); figur.position.y=0;
  console.log('Rolle',neu,richtung,hang,'Boden mm',reihe.map(x=>Math.round(x*1000)).join(' '),
    'Kopf, Becken, Stelle, Waffen, Gleiten',kopf,Math.max(...sprung),sprung.indexOf(Math.max(...sprung))+1,waffen,mittel(gleiten),Math.max(...gleiten),
    'Ecke weiter am Boden',tragend.length,mittel(tragend),Math.max(...tragend));
  if(!neu) return;
  console.log('Rolle CMU, größter Winkel °',Math.max(...fehler),'Weltweg m',Math.max(...weg),
    'Glieder Eintritt/Kern/Auslauf m',Math.max(...ein),Math.max(...kern),Math.max(...aus));
  assert.ok(fehler.length && Math.max(...fehler)<.01,'Abweichung zu CMU 127_24');
  assert.ok(Math.max(...weg)<=.12+1e-6,'Becken in Rollrichtung '+Math.max(...weg));
  assert.ok(Math.max(...ein,...kern)<=.14,'Rolle gegen das Becken '+Math.max(...ein,...kern));
  assert.ok(Math.max(...aus)<=.12,'Auslauf aus der Rolle '+Math.max(...aus));
  assert.equal(reihe.length,Math.round(regel.dauer/dt));
  assert.ok(reihe.every(h=>Math.abs(h)<=.02) && kopf>0, 'Bodenabstand oder Kopf '+kopf);
  // Die Regel bewegt die Gruppe bereits vorwärts. Jede Differenz
  // relativ zur Gruppe, einschließlich beider Wechsel mit der Laufbahn.
  assert.ok(Math.max(...sprung)<=.06,'Beckensprung '+Math.max(...sprung));
  // 127_24 rollt auf der rechten Schulter, über den Rücken und
  // die linke Oberschenkelseite in die Hocke, linker Stützfuß.
  assert.match(kontakt.join(' '),/ring_.*index_.*upperarm_r.*spine_03.*spine_01.*thigh_l.*foot_l/);
  const quelleAb=Math.round(einstieg/dt);
  const spitze=drehen.indexOf(Math.max(...drehen.slice(quelleAb)),quelleAb);
  // Der größte Drehschritt sitzt in 127_24 beim Aufrollen
  // von der linken Seite. Schulter und Rücken tragen davor.
  assert.equal(kontakt[spitze],'thigh_l');
  assert.ok(waffen.every(h=>h>=-.05),'Rolle Stange/Hammer in m '+waffen);
  // Das letzte Stützbein läuft schon im Takt der vorgegebenen Strecke.
  // Auf dem Rumpf reicht der Umfang nicht. Den Rest oben ausgeben.
  if(!hang) assert.ok(gleiten.slice(-3).every(v=>v<.30),'Abdruck '+gleiten.slice(-3));
}
rollenfilm(false,0,0);
for(const winkel of [0,90,180]) for(const hang of [0,15]) rollenfilm(true,winkel,hang);
rollenfilm(true,-90,15,95); // Gegenfuß und tiefere Beckenlage vor dem Einstieg

// Gleiche Achsen und Einheiten für BVH und Spielfigur. Aufsatz bis zum
// nächsten Aufsatz desselben Fußes, ohne Randfortsetzung oder T-Pose.
// Die Rumpfachse entspricht der Übertragung aus Neck1 in aufnahmeclips.mjs.
function oberkoerper(p: T.Vector3, hals: T.Vector3, kopf: T.Vector3, vor: T.Vector3, cm: number,
  links: T.Vector3[], rechts: T.Vector3[], antritt=false) {
  const quer = vor.clone().cross(new T.Vector3(0,1,0));
  const winkel = (a:number,b:number) => Math.atan2(a,b)/GRAD;
  const [h,s] = rechts.map((r,j)=>r.clone().sub(links[j]));
  const rumpf = hals.clone().sub(p);
  function arm([,schulter,elle,hand]:T.Vector3[],seite:number) {
    const oben = elle.clone().sub(schulter);
    // Am Start kann der Ellbogen bis zur Schulter reichen.
    // Die Frontalprojektion kippt dort um. Echte Abspreizung zur
    // Sagittalebene in Grad, dieselbe 7°-Grenze je Bild.
    return { beugung: oben.angleTo(elle.clone().sub(hand))/GRAD,
      ab: antritt ? Math.asin(seite*oben.dot(quer)/oben.length())/GRAD : winkel(seite*oben.dot(quer),-oben.y),
      schwung: winkel(oben.dot(vor),-oben.y) };
  }
  const l = arm(links,-1), r = arm(rechts,1);
  const huefte = winkel(h.dot(vor),h.dot(quer)), schulter = winkel(s.dot(vor),s.dot(quer));
  return { links:l.beugung, rechts:r.beugung, abL:l.ab, abR:r.ab, armL:l.schwung, armR:r.schwung,
    huefte, schulter, verwindung:schulter-huefte, kipp:winkel(s.y,Math.abs(s.dot(quer))),
    seite:winkel(rumpf.dot(quer),rumpf.y), nick:winkel(rumpf.dot(vor),rumpf.y), hub:kopf.y*cm };
}
type Oben = ReturnType<typeof oberkoerper>;
function tabelle(zyklus:Oben[]) {
  const reihe = (k:keyof Oben)=>zyklus.map(b=>b[k]);
  const spanne = (k:keyof Oben)=>quantil(reihe(k),.96)-quantil(reihe(k),.04);
  const zentriere = (a:number[])=>{ const m=mittel(a); return a.map(x=>x-m); };
  const b = zentriere(reihe('huefte')), s = zentriere(reihe('schulter'));
  const r = b.reduce((summe,x,i)=>summe+x*s[i],0)/(Math.hypot(...b)*Math.hypot(...s));
  return { links:spanne('links'), rechts:spanne('rechts'), abL:quantil(reihe('abL'),.5), abR:quantil(reihe('abR'),.5),
    armL:spanne('armL'), armR:spanne('armR'), huefte:spanne('huefte'), schulter:spanne('schulter'), r,
    verwindung:spanne('verwindung'), kipp:spanne('kipp'), seite:spanne('seite'), nick:spanne('nick'),
    vor:quantil(reihe('nick'),.5), hub:spanne('hub') };
}
type Tabelle = ReturnType<typeof tabelle>;
// P15 bis P85 der zehn Läufe, je P96 minus P4 innerhalb eines
// Doppelschritts. Abspreizung und Vorlage sind Mediane, r ist Pearson.
const referenz: Record<keyof Tabelle,[number,number]> = {
  links:[16.56,46.27], rechts:[20.32,38.86], abL:[4.49,7.68], abR:[-.32,8.34],
  armL:[35.24,53.18], armR:[28.17,44.82], huefte:[8.52,16.82], schulter:[18.12,24.92],
  r:[.43,.89], verwindung:[14.29,19.69], kipp:[5.14,6.58], seite:[5.2,7.51],
  nick:[5.03,8.09], vor:[8.15,11.91], hub:[8.06,9.64],
};
const spalten = Object.keys(referenz) as (keyof Tabelle)[];
const runde = (x:number)=>+x.toFixed(2);

// 143_03, nullbasiert ab Bild 122. Vor Filter und Rigübertragung
// gesicherte Winkel, bei vorhandener BVH unabhängig zurückprüfen.
const startwinkel=clip('Kim_Antritt').userData.referenz as [number,number][];
assert.equal(startwinkel.length,118);
assert.equal(clip('Kim_Antritt').userData.aufnahmeHz,60);
assert.ok(Math.abs(clip('Kim_Antritt').duration-117/60)<1e-6);
assert.equal(FIGUR.kimodo.antritt.weganteil,1);
if (process.env.CMU) {
  const { BVHLoader } = await import('three/addons/loaders/BVHLoader.js');
  const {clip:roh,skeleton}=new BVHLoader().parse(readFileSync('.cache/referenz/cmu-lauf/143_03.bvh','utf8'));
  const becken=skeleton.getBoneByName('Hips')!, kopf=skeleton.getBoneByName('Head')!, hals=skeleton.getBoneByName('Neck1')!;
  const mixer=new T.AnimationMixer(becken);
  const a=mixer.clipAction(roh).setLoop(T.LoopOnce,1).play();
  a.clampWhenFinished=true;
  const zeiten=roh.tracks[0].times;
  mixer.setTime(zeiten[122]);
  const nullpunkt=becken.position.clone();
  mixer.setTime(zeiten[239]);
  const vor=becken.position.clone().sub(nullpunkt).setY(0).normalize();
  const winkel=(v:T.Vector3)=>Math.atan2(v.dot(vor),v.y)/GRAD;
  a.reset().play();
  for (const [bild,[rumpf,nick]] of startwinkel.entries()) {
    mixer.setTime(zeiten[122+bild]);
    assert.ok(Math.abs(winkel(hals.getWorldPosition(new T.Vector3()).sub(becken.position))-rumpf)<.02);
    const oben=new T.Vector3(0,1,0).applyQuaternion(kopf.getWorldQuaternion(new T.Quaternion()));
    assert.ok(Math.abs(winkel(oben)-nick)<.02);
  }
  const echt = ['16_45','16_46','35_17','35_21','35_22','35_24','09_01','09_03','09_06','09_07'].map(id=>{
    const {clip,skeleton} = new BVHLoader().parse(readFileSync('.cache/referenz/cmu-lauf/'+id+'.bvh','utf8'));
    const knoten = Object.fromEntries(skeleton.bones.map(b=>[b.name,b]));
    const folge = Array.from(clip.tracks[0].times,(_,i)=>{
      for (const t of clip.tracks) {
        const [b,k] = t.name.split('.');
        knoten[b][k as 'position'|'quaternion'].fromArray(t.values,i*t.getValueSize());
      }
      knoten.Hips.updateMatrixWorld(true);
      return Object.fromEntries(skeleton.bones.map(b=>[b.name,new T.Vector3().setFromMatrixPosition(b.matrixWorld)]));
    });
    const e = folge[0], cm = 82/(e.LeftUpLeg.distanceTo(e.LeftLeg)+e.LeftLeg.distanceTo(e.LeftFoot));
    const [a,b] = ['LeftToeBase','RightToeBase'].map(k=>{
      const y = folge.map(f=>f[k].y*cm), grenze = quantil(y,.03)+2.5;
      return y.flatMap((v,i)=>y[i-1]>=grenze && v<grenze ? [i] : []);
    }).find(h=>h.length>=2)!;
    const vor = folge[b].Hips.clone().sub(folge[a].Hips).setY(0).normalize();
    const wert = tabelle(folge.slice(a,b).map(f=>{
      const seite = (s:string)=>['UpLeg','Arm','ForeArm','Hand'].map(k=>f[s+k]);
      return oberkoerper(f.Hips,f.Neck1,f.Head,vor,cm,seite('Left'),seite('Right'));
    }));
    console.log(id,a,b,spalten.map(k=>runde(wert[k])));
    return wert;
  });
  for (const k of spalten) assert.deepEqual([.15,.85].map(q=>runde(quantil(echt.map(t=>t[k]),q))),referenz[k],k);
}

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
  let gleichlauf = 0, arme = 0;
  reihe.forEach((r,i)=>{
    gleichlauf += r.huefte*r.schulter;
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
  assert.ok(gleichlauf>0 && arme<0, 'Schulter mit Becken und Hände gegen Füße');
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
  const quelle09 = knie09[seite==='rechts'?1:0];
  pruefe(werte.auf,141,159); pruefe(werte.stand,125,141); pruefe(werte.auf-werte.stand,Math.min(13,quelle09.federn-2),20);
  // Streckung am Abdruck: 09_04/06 streckt weiter als die Läufe,
  // aus denen 150 bis 166 stammt. Oben gilt die eigene Aufnahme + 2°.
  pruefe(werte.ab,150,quelle09.ab+2); pruefe(werte.schwung,62,79);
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

const wendeseiten=new Set<string>();
function film(grad: number, ab = 2, bis = 4.6, hang = 0, quer = 0, hz = 60, filmHang = false, ebene = false, linksBelastet = false) {
  const kehrprobe=grad===180 && ab===2;
  const ober: Oben[] = [], teile = new Map<string,Oben[]>();
  let letztes: Oben | undefined;
  const schrittweiten: number[] = [], blickwinkel: number[] = [], kopflage: number[][] = [], fingerwinkel: number[] = [];
  const grundFinger = fingerlage(laufclip,'index_01_l');
  const haende = ['l','r'].map(s=>new Handschwung(kn('hand_'+s),FIGUR.nachschwung.hand));
  const reihen: Laufbild[][] = [[],[]], imLauf: boolean[] = [];
  const dt = 1/hz, richtung = filmHang ? Math.PI : 0;
  if (filmHang) gruppe.position.set(1056,0,1525);
  else gruppe.position.set(1020,0,-1460);
  gruppe.rotation.y = richtung; neigung.rotation.set(0,0,0); figur.position.y = 0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n: string) => mixer.clipAction(clip(n));
  const k = new Kimodoschritt(), v = { x: 0, z: 0 }, boden = ebene ? ()=>0 : !hang && !quer ? filmBoden : (x: number,z: number) => (x-1020)*Math.tan(quer*GRAD)-(z+1460)*Math.tan(hang*GRAD);
  if (linksBelastet) k.merkeStand(0);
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
    if (a !== neu) { tr.wechsel(FIGUR.uebergang.gang); if (a?.getClip().name==='Kim_Lauf' && neu.getClip().name.startsWith('Kim_Auslauf')) tr.insAuslauf(); a.stop(); a = neu.reset().play(); }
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
    fein.knochen(dt,e); if (probe) sohle.loeseStand(); else sohle.setze(boden,dt,!probe,false,FIGUR.fuss.hang.becken);
    for(const hand of haende) hand.schritt(dt,FIGUR.kimodo.lauf.haltung.hand,true);
    tr.ende();
    if (hz===60 && (ebene || grad===180 && ab===2) && i>=0) {
      const punkt = (n:string)=>kn(n).getWorldPosition(new T.Vector3());
      const seite = (s:string)=>['thigh_','upperarm_','lowerarm_','hand_'].map(n=>punkt(n+s));
      const cm = 82/(punkt('thigh_l').distanceTo(punkt('calf_l'))+punkt('calf_l').distanceTo(punkt('foot_l')));
      const kopf = punkt('Head'); kopf.y-=p.y;
      const vor = new T.Vector3(0,0,-1).applyQuaternion(gruppe.quaternion);
      const bild = oberkoerper(punkt('pelvis'),punkt('neck_01'),kopf,vor,cm,seite('l'),seite('r'),k.clip==='Kim_Anlauf');
      if (aufnehmen) {
        ober.push(bild);
        schrittweiten.push(k.weite);
        blickwinkel.push(vor.angleTo(blickAchse.clone().applyQuaternion(kn('Head').getWorldQuaternion(new T.Quaternion())))/GRAD);
        // Blickruhe: Nicken, Drehen und Neigen des Kopfs gegen die Laufrichtung, Grad.
        const m = new T.Matrix4().makeRotationFromQuaternion(kn('Head').getWorldQuaternion(new T.Quaternion())), quer = vor.clone().cross(new T.Vector3(0,1,0));
        const [kx,,kz] = [0,1,2].map(i=>new T.Vector3().setFromMatrixColumn(m,i)); kx!.negate();
        kopflage.push([Math.asin(kz!.y)/GRAD,Math.atan2(kz!.dot(quer),kz!.dot(vor))/GRAD,Math.asin(kx!.y)/GRAD]);
        fingerwinkel.push(grundFinger.angleTo(kn('index_01_l').quaternion.clone().normalize())/GRAD);
      }
      // Auch die Bildpaare direkt über dem Schnitt. Setzungen für
      // Antritt, Abfangen und Wenden in Grad bzw. cm pro 1/60 s.
      if (letztes) {
        const grenzen: Oben = {links:12,rechts:12,armL:10,armR:10,abL:7,abR:7,huefte:12,schulter:12,
          verwindung:5,kipp:3,seite:3,nick:3,hub:2};
        for (const n of Object.keys(grenzen) as (keyof Oben)[])
          assert.ok(Math.abs(bild[n]-letztes[n])<=grenzen[n],k.clip+' Bild '+i+' Sprung '+n);
      }
      letztes = bild;
      const name = k.clip ?? 'Stand';
      if (!teile.has(name)) teile.set(name,[]);
      teile.get(name)!.push(bild);
    }
    if (aufnehmen) {
      assert.ok(k.cmu && a.getClip().name==='Kim_Lauf');
      const ort = (n:string) => kn(n).getWorldPosition(new T.Vector3());
      for (const [j,s] of seiten.entries()) {
        const h = ort('thigh_'+s), m = ort('calf_'+s), f = ort('foot_'+s), b = ort('ball_'+s);
        const [oben,unten] = aufnahme(k.zeit,s);
        reihen[j].push({vorlage: Math.max(oben.angleTo(kn('pelvis').quaternion.clone().multiply(kn('thigh_'+s).quaternion).normalize()),
          // Nur die Beugung. Nahe der Streckung kippt in 09_06 die gemessene
          // Kniachse bis 90° zur Seite, das Scharnier am Rig bleibt fest.
          Math.abs(kniebeuge(unten)-kniebeuge(kn('calf_'+s).quaternion.clone().normalize())))/GRAD, ballen:b, knie:h.clone().sub(m).angleTo(f.clone().sub(m))/GRAD,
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
    if ((k.clip === 'Kim_Links' && kontakt === 2 || k.clip === 'Kim_Rechts' && kontakt === 8)
        && k.kontakt === 10 && k.zeit*30 >= 45) {
      if (kehrprobe) wendeseiten.add(k.clip);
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
  if (kehrprobe) assert.ok(voraus, 'Senkung vor dem zweiten Aufsatz fehlt');
  for (const [name,bilder] of teile) {
    if (!/^Kim_(Anlauf|AuslaufR?|Links|Rechts)$/.test(name)) continue;
    const werte = tabelle(bilder);
    console.log(name,spalten.map(k=>runde(werte[k])).join(' '));
    assert.ok(spalten.every(k=>Number.isFinite(werte[k])));
    // Anfang und Ende enthalten auch die gestreckten Arme des Stands.
    // In der Kehre drehen Schulter und Becken ins neue Bezugssystem.
    const kehre = name==='Kim_Links' || name==='Kim_Rechts';
    // Neben dem Scheitel führt die Laufaufnahme die Arme. Person 09
    // beugt den Ellbogen im Doppelschritt je Seite nur um 17 bis 35°.
    for (const k of ['links','rechts'] as const) assert.ok(werte[k]>(kehre ? Math.min(20,ellbogen09-2) : 80),name+' Ellbogen '+k+' '+werte[k]);
    for (const k of ['armL','armR'] as const) assert.ok(werte[k]>30);
    assert.ok(werte.verwindung<30 && werte.kipp<15 && werte.seite<20 && werte.hub<20);
    offen.hoechstens(name+' Rumpf nickt °',werte.nick,name==='Kim_Anlauf' ? 38 : 25);
    const rand = tabelle(name==='Kim_Anlauf' ? bilder.slice(0,20) : bilder.slice(-20));
    if (!kehre) assert.ok(Math.min(rand.links,rand.rechts)>10,'Arme stehen am Übergang');
  }
  if (ebene) {
    const y = reihen[1].map(r=>r.ballen.y);
    const grenze = quantil(y,.03)+.025*mittel(reihen[1].map(r=>r.laenge))/.82;
    const auf = y.flatMap((v,i)=>y[i-1]>=grenze && v<grenze ? [i] : []);
    const zyklen = auf.slice(1).map((b,i)=>tabelle(ober.slice(auf[i],b)));
    assert.ok(zyklen.length>=4);
    // Rechter Aufsatz von 09_04 und 09_06. Übertragungstoleranz als Setzung
    // für Achsen am Spielrig 1 Grad, für den ballistischen Hub der
    // Beine aus Runde vier 1,25 cm. Keine Toleranz auf die Korrelation.
    for (const k of spalten) {
      const neu = mittel(zyklen.map(t=>t[k])), [min,max] = referenz[k];
      const rand = k==='r' ? 0 : k==='hub' ? 1.25 : 1;
      console.log('CMU',k,min,max,'Spiel',runde(neu));
      assert.ok(neu>=min-rand && neu<=max+rand,k+' '+neu);
    }
    for (const [l,r] of [['links','rechts'],['armL','armR']] as const) {
      const links = mittel(zyklen.map(z=>z[l])), rechts = mittel(zyklen.map(z=>z[r]));
      assert.ok(Math.abs(links-rechts)<=.1*Math.min(links,rechts),'Seitenunterschied '+l);
    }
    for (const z of zyklen) assert.ok(z.r>0);
    assert.ok(Math.abs(zyklen[0].links-zyklen[1].links)>1,'Gleichförmige Doppelschritte');
    assert.ok(schrittweiten.every(x=>Math.abs(x-1)<.04) && Math.max(...schrittweiten)-Math.min(...schrittweiten)>.001);
    console.log('Blick und Finger in Grad',Math.max(...blickwinkel),Math.max(...fingerwinkel));
    // D1463. Der phasengleiche Vergleich steht in kimodoaufnahme.test.ts.
    const weite = [0,1,2].map(i=>Math.max(...kopflage.map(k=>k[i]!))-Math.min(...kopflage.map(k=>k[i]!)));
    console.log('Kopf nickt, dreht, neigt in Grad',weite);
    assert.ok(Math.max(...fingerwinkel)>.1 && Math.max(...fingerwinkel)<3);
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
      // Auf_Lauf09 erreicht vertikal knapp 1 m/s. Die bisherige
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
    assert.ok(serie.length >= 20 && quantil(serie,.5) < 3, 'Ballen rutscht ' + grad + ' ' + serie.length);
    offen.hoechstens('Ballen rutscht, '+grad+'° nach '+ab+' s bei '+hz+' Hz, cm/s', serie[Math.floor(.9*serie.length)], 12);
  }
  console.log(grad, 'Grad ab', ab, 's, p90 cm/s gesamt und ab Wechsel', schlupf[Math.floor(.9*schlupf.length)],wende[Math.floor(.9*wende.length)]);
}
film(0,2,6.7,0,0,60,false,true);
for (const hz of [60,30]) {
  // Nach dem längeren Antritt entscheidet der belastete Fuß am Scheitel.
  wendeseiten.clear();
  film(180,2,4.6,0,0,hz,false,false,true);
  for (const grad of [180,90,135,-135,-90]) film(grad,2,4.6,0,0,hz);
  assert.equal(wendeseiten.size,2,'Beide Wendeseiten am Scheitel');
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
const sprint = gaenge[2];
const hieb = klinge.leicht[0], marke = marken.clips.Klinge_Hieb_A, hz = marken.bildrate;
const zeiten = { scheitel: marke.scheitel/hz, durchzug: marke.durchzug/hz, kontakt: marke.kontakt/hz,
  kettenpose: marke.kette/hz, dauer: clip(hieb.clip).duration };
// Jeder Übergang in beide Richtungen. Maxima für jeden einzelnen Knochen
// über die komplette Folge, lokal und in der Welt (inklusive Figurgruppe).
const gelenke = ['pelvis','spine_03','upperarm_l','upperarm_r','thigh_l','thigh_r'].map(kn);
const aktionen = { rolle: 'Roll', block: 'Klinge_Block', hieb: hieb.clip, luft: FIGUR.sprung.clipAb, sprint: 'Koerper_Sprint' };
type Aktion = keyof typeof aktionen;
const boden = () => 0;

function wechsel(an: boolean, start: number, aus: string, aktion: Aktion, zieltempo = RENNEN,
  folge?: ReturnType<typeof sprintbild>[]) {
  const dauer = { rolle: (an?KIMODO_SPIELERIN:SPIELERIN).rolle.dauer, block: .5,
    hieb: hieb.vorlauf+hieb.aktiv+hieb.erholung, luft: 2*ABSPRUNG/SCHWERKRAFT, sprint: 3 };
  const aktivBis = folge ? 6.5 : dauer[aktion];
  const haende = folge ? ['l','r'].map(s=>new Handschwung(kn('hand_'+s),FIGUR.nachschwung.hand)) : [];
  gruppe.position.set(0,0,0); gruppe.rotation.y = 0; neigung.rotation.set(0,0,0); figur.position.y = 0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n: string) => mixer.clipAction((an ? clips : bestand).find(c=>c.name === n)!);
  const k = new Kimodoschritt(zieltempo<=BEWEGUNG.laufen.rennen.kimodo?BEWEGUNG.laufen.rennen.kimodo:RENNEN), v = { x: 0, z: 0 };
  const fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur, an)!;
  const alt = gelenke.map(()=>new T.Quaternion()), spitze = gelenke.map(()=>0), lokal = gelenke.map(()=>new T.Quaternion()), sprung = gelenke.map(()=>0);
  let name = '', art: Bewegungsart = 'stand', phase = 0, gier = 0, tempo = 0, voll = false;
  const gang = g.aufnahmen.map((s,i) => bank(an && i===2 ? 'Kim_Sprint' : s.clip));
  for (let i=-15; i < (start+aktivBis+(aktion === 'sprint' ? 1.6 : .4))*60; i++) {
    const t = i*dt, u = t-start, aktiv = u >= 0 && u < aktivBis, rennt = aktiv && aktion === 'sprint';
    const frei = !aktiv || rennt, bremst = t < 0 || (aus === 'Auslauf' && t >= 1.6 && u < 0);
    const ziel = bremst ? 0 : rennt ? zieltempo : GEHEN, vz = aus === 'Wende' && t >= 1.6 ? ziel : -ziel;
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
      const zeit = uebergangsDauer(art,neu,FIGUR.uebergang,an?FIGUR.kimodo.rolle.einstieg:undefined);
      tr.wechsel(probe ? kimodoRueckkehr(art,zeit) : zeit); if (name==='Kim_Lauf' && n.startsWith('Kim_Auslauf')) tr.insAuslauf();
      if (!probe && name.startsWith('Kim_Antritt')) tr.ausAntritt(neu==='luft' ? vorher : undefined);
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
      probe.weight = k.clip==='Kim_Lauf'?1-k.sprintAnteil:1;
      if (k.clip === 'Kim_Lauf') {
        gang[2].weight = k.sprintAnteil; gang[2].timeScale = 0; gang[2].time = probe.time;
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
    for(const hand of haende) hand.schritt(dt,FIGUR.kimodo.lauf.haltung.hand,true);
    tr.ende();
    if (an && aktion==='sprint') {
      assert.ok(Math.abs(k.sprintAnteil-anteil) <= 3.6*dt/(BEWEGUNG.laufen.rennen.kimodo-GEHEN)+1e-7, 'Sprung im Sprintanteil');
      if (k.sprintAnteil>0 && k.clip!=='Kim_Lauf') {
        assert.equal(k.clip,'Kim_Anlauf');
        assert.equal(probe!.weight,1);
        assert.ok(!gang[2].isRunning());
      }
      if (k.sprintAnteil > 0 && k.clip==='Kim_Lauf') {
        const weg = clip('Kim_Lauf').userData.bahn as number[][];
        const t = k.zeit * 60, j = Math.floor(t);
        const ds = T.MathUtils.lerp(weg[j][0],weg[j+1][0],t-j);
        const schritt = 2*ds/weg.at(-1)![0] - 18.5/24;
        const diff = gang[2].time*2/clip('Kim_Sprint').duration - 18.5/24 - schritt;
        assert.ok(Math.abs(diff-Math.round(diff)) < 1e-6, 'Versetzter Sprintfuß');
      }
      assert.ok(Math.abs(tempo-vorher) <= 3.6*dt+1e-7);
      if (tempo >= RENNEN-1e-6) assert.ok(Math.abs(gang[2].weight-1)<1e-9);
      if (tempo >= zieltempo-1e-6) {
        assert.ok(Math.abs(gang[2].weight-Math.min(1,(zieltempo-GEHEN)/(BEWEGUNG.laufen.rennen.kimodo-GEHEN)))<1e-6);
        voll=true;
      }
      if (folge && u>=0) folge.push(sprintbild(k,tempo,rennt && u>=2));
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
function sprintbild(k: Kimodoschritt, tempo:number, konstant:boolean) {
  const p = (n:string)=>kn(n).getWorldPosition(new T.Vector3());
  const h = p('pelvis'), kopf = p('Head'), vor = new T.Vector3(0,0,-1);
  const seite = (s:string)=>['thigh_','upperarm_','lowerarm_','hand_'].map(n=>p(n+s));
  const oben = oberkoerper(h,p('neck_01'),kopf,vor,100,seite('l'),seite('r'));
  const m = new T.Matrix4().makeRotationFromQuaternion(kn('Head').getWorldQuaternion(new T.Quaternion()));
  const kx = new T.Vector3().setFromMatrixColumn(m,0), kz = new T.Vector3().setFromMatrixColumn(m,2);
  const beine = ['l','r'].map((s,j)=>{
    const a = p('thigh_'+s), b = p('calf_'+s), c = p('foot_'+s), f = p('ball_'+s);
    return {f, knie:a.clone().sub(b).angleTo(c.clone().sub(b))/GRAD, vor:Math.atan2(a.z-b.z,a.y-b.y)/GRAD,
      hand:p('hand_'+s).y-kopf.y, auf:h.z-c.z, winkel:Math.asin((c.y-f.y)/f.distanceTo(c))/GRAD,
      kontakt:!!(k.kontakt & (2 << (2*j)))};
  });
  const quer = new T.Vector3(1,0,0).applyQuaternion(kn('spine_03').getWorldQuaternion(new T.Quaternion()));
  return {oben,beine,y:h.y,tempo,konstant,zeit:k.zeit,weite:k.weite,spalt:spalt(boden),
    brust:Math.asin(quer.y)/GRAD,
    kipp:Math.asin((p('thigh_l').y-p('thigh_r').y)/p('thigh_l').distanceTo(p('thigh_r')))/GRAD,
    blick:[Math.asin(kz.y)/GRAD,Math.atan2(kz.x,-kz.z)/GRAD,-Math.asin(kx.y)/GRAD]};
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

// D1338/1339 · derselbe Mixer, die Spielstiefel, Blick, Handfedern und
// Bein-IK wie oben. Beide Rampen über die Kraftregel, Auswertung der
// letzten 4,5 s bei gehaltenem Tempo. Keine Messung am Bildschirm.
function sprintreihe(tempo: number) {
  const folge: ReturnType<typeof sprintbild>[] = [];
  wechsel(true,1.6,'Lauf','sprint',tempo,folge);
  const a = folge.filter(b=>b.konstant);
  assert.ok(a.length>=269 && a.every(b=>Math.abs(b.tempo-tempo)<1e-6));
  const pruefe = (x:number,min:number,max:number,was:string) =>
    assert.ok(x>=min && x<=max,tempo+' m/s '+was+' '+x+' außerhalb '+[min,max]);
  const spanne = (x:number[])=>Math.max(...x)-Math.min(...x);
  const gleich = (l:number,r:number)=>assert.ok(Math.abs(l-r)<=.1*Math.min(l,r),'Seiten '+[l,r]);
  // Die kurze 60-Hz-Filmreihe zieht bei Armen und Verwringung das
  // gleitende Mittel über 43 Bilder ab. Zusätzlich die direkte Spanne.
  const film = (x:number[])=>{
    const f = x.map((v,i)=>v-mittel(Array.from({length:43},(_,j)=>x[Math.max(0,Math.min(x.length-1,i+j-21))])));
    return quantil(f,.96)-quantil(f,.04);
  };
  const oben = tabelle(a.map(b=>b.oben));
  const kopf = [0,1,2].map(j=>spanne(a.map(b=>b.blick[j])));
  const kipp = spanne(a.map(b=>b.kipp)), hub = spanne(a.map(b=>b.y))*100;
  const verwindung = film(a.map(b=>b.oben.verwindung));
  const brust = spanne(a.map(b=>b.brust));
  // Auch über die Übergänge beiderseits von 4,2 m/s. Grenzen in m und
  // Grad je Bild als Setzungen, Sohlen wie im Lauftest am Netz.
  const wechselgleiten:number[] = [];
  for (let i=1;i<folge.length;i++) {
    const b = folge[i], alt = folge[i-1];
    assert.ok(Math.abs(b.y-alt.y)<.016 && Math.abs(b.oben.verwindung-alt.oben.verwindung)<7);
    for (const k of ['armL','armR'] as const) assert.ok(Math.abs(b.oben[k]-alt.oben[k])<14);
    b.beine.forEach((f,j)=>{
      const vorher = alt.beine[j];
      assert.ok(Math.abs(f.vor-vorher.vor)<21 && Math.abs(f.knie-vorher.knie)<26);
      assert.ok(b.spalt[j]>-.001 && (!f.kontakt || b.spalt[j]<.001),'Sohle '+b.spalt[j]);
      if (!b.konstant && f.kontakt && vorher.kontakt)
        wechselgleiten.push(6000*Math.hypot(f.f.x-vorher.f.x,f.f.z-vorher.f.z));
    });
  }
  assert.ok(wechselgleiten.length>=50 && quantil(wechselgleiten,.9)<12);
  const aufsaetze:number[] = [];
  const beine = [0,1].map(j=>{
    const b = a.map(r=>r.beine[j]);
    const grund = quantil(b.map(f=>f.f.y),.03);
    // Aufsatz und Abdruck auf den ersten und letzten tatsächlich
    // abgetasteten Kontakt beziehen. Beide Vergleiche unabhängig am
    // gleichen Doppelschritt von Auf_Lauf09 durchführen.
    const kniefehler:number[]=[],kontaktfehler:number[]=[];
    const pruefeKnie=(n:number)=>{
      // Erst die Fußphase prüfen, dann den bei ruhendem Ballen
      // zurückgelegten Weg ab Stützmitte. Der Laufclip legt 2,94 m
      // je Doppelschritt zurück, der Sprint bei 6,5 m/s mehr.
      const bein=winkel09(j?'calf_r':'calf_l',a[n].zeit);
      const beugung=new T.Vector3(0,1,0).applyQuaternion(bein);
      kniefehler.push(Math.abs(180-Math.acos(T.MathUtils.clamp(beugung.y,-1,1))/GRAD-b[n].knie));
      const dauer=laufclip.duration/2;
      const zeit=a[n].zeit/dauer-18.5/24-j/2;
      const phase=zeit-Math.round(zeit);
      const weg=3.9865084*77/120*(tempo/3.9865084)**(2/3)*a[n].weite;
      const mitte=a[n].zeit-phase*dauer;
      const t=(mitte+phase*weg/4.2+laufclip.duration)%laufclip.duration;
      const q=winkel09(j?'calf_r':'calf_l',t);
      const innen=180-Math.acos(1-2*(q.x**2+q.z**2))/GRAD;
      kontaktfehler.push(Math.abs(innen-b[n].knie));
    };
    const gleiten:number[] = [], nah:number[] = [], stand:number[] = [], auf:number[] = [], tief:number[] = [];
    const arm = a.map(r=>j ? r.oben.armR : r.oben.armL);
    const vor = Math.max(...b.map(f=>f.vor)), hand = Math.max(...b.map(f=>f.hand));
    const filmAuf:number[] = [], filmTief:number[] = [];
    const grenze = grund+.025*(kn('calf_l').position.length()+kn('foot_l').position.length())/.82;
    for (let i=1;i<b.length;i++) {
      const f = b[i], alt = b[i-1];
      const v = 6000*Math.hypot(f.f.x-alt.f.x,f.f.z-alt.f.z);
      if (f.kontakt && alt.kontakt) gleiten.push(v);
      if (Math.max(f.f.y,alt.f.y)<grund+.012) nah.push(v);
      if (f.f.y<grenze && alt.f.y>=grenze && i+10<b.length) {
        filmAuf.push(f.knie);
        filmTief.push(Math.min(...b.slice(i,i+10).map(p=>p.knie)));
      }
      if (!f.kontakt || alt.kontakt) continue;
      aufsaetze.push(i);
      const ende = b.findIndex((p,k)=>k>i && !p.kontakt);
      if (ende<0) continue;
      if(tempo===BEWEGUNG.laufen.rennen.kimodo) {
        pruefeKnie(i);
        pruefeKnie(ende-1);
      }
      stand.push((ende-i)*dt);
      auf.push(f.knie);
      tief.push(Math.min(...b.slice(i,ende).map(p=>p.knie)));
      const y = a.slice(i,ende).map(r=>r.y);
      pruefe(y.indexOf(Math.min(...y))/(y.length-1),.3,.7,'Stützmitte');
      assert.ok(mittel(a.slice(i,ende).map(r=>r.kipp))*(j?-1:1)>0,'Schwungseite sinkt');
    }
    if(tempo===BEWEGUNG.laufen.rennen.kimodo) {
      assert.ok(kniefehler.length>=12 && kontaktfehler.length>=12);
      offen.hoechstens('Sprint, Knie gegen Auf_Lauf09 '+(j?'rechts':'links')+' °',Math.max(...kniefehler),6);
      offen.hoechstens('Sprint, Stützknie nach Weg gegen Auf_Lauf09 '+(j?'rechts':'links')+' °',Math.max(...kontaktfehler),6);
    }
    assert.ok(stand.length>=6 && gleiten.length>30 && nah.length>30);
    assert.ok(quantil(gleiten,.9)<12 && quantil(nah,.9)<12,'Ballen in cm/s '+[quantil(gleiten,.9),quantil(nah,.9)]);
    const werte = {auf:mittel(auf),tief:mittel(tief),filmAuf:mittel(filmAuf),filmTief:mittel(filmTief),
      stand:mittel(stand),vor,arm:film(arm),hand:100*hand,p90:quantil(gleiten,.9),nah:quantil(nah,.9)};
    if (tempo===RENNEN) {
      // kimodo30 prüft beide Spuren phasengleich am geladenen Rig.
      const mitte = mittel(arm);
      assert.ok(mittel(arm.map((x,i)=>(x-mitte)*b[i].vor))<0,'Arm gegen Bein');
    }
    return werte;
  });
  const [l,r] = beine;
  for (const k of ['auf','tief','stand','vor','arm'] as const) gleich(l[k],r[k]);
  gleich(oben.links,oben.rechts); gleich(oben.armL,oben.armR);
  assert.ok(spanne(a.map(b=>b.weite))>.001);
  aufsaetze.sort((l,r)=>l-r);
  const schritt = (aufsaetze.at(-1)!-aufsaetze[0])*dt/(aufsaetze.length-1);
  // Unabhängig vom Raster der Aufsatzbilder muss jeder Schritt der
  // Mischuhr die Taktgrenze halten. Vier Schritte je Laufclip.
  for(let i=1;i<a.length;i++) {
    const delta=a[i].zeit-a[i-1].zeit;
    const takt=240*(delta<0?delta+laufclip.duration:delta)/(dt*laufclip.duration);
    assert.ok(takt>0 && takt<=235.001,'Takt '+takt);
  }
  const zeit = mittel([l.stand,r.stand]), flug = schritt-zeit;
  const anteil = Math.min(1,(tempo-GEHEN)/(BEWEGUNG.laufen.rennen.kimodo-GEHEN));
  const soll = 100*SCHWERKRAFT*(flug**2/8+flug/2*zeit*((1-anteil)/4+anteil/Math.PI));
  const fall:number[] = [];
  for (let i=1;i<a.length-1;i++) {
    if (!a.slice(i-1,i+2).some(p=>p.beine.some(f=>f.kontakt))) fall.push((a[i+1].y-2*a[i].y+a[i-1].y)/dt**2);
  }
  console.log('Sprint',tempo,'m/s', {weite:schritt*tempo,takt:60/schritt,zeit,flug,soll,hub,kipp,brust,
    verwindung,direkt:oben.verwindung,vorlage:oben.vor,kopf,wechsel:quantil(wechselgleiten,.9),fall:[Math.min(...fall),Math.max(...fall)],l,r});
  assert.ok(fall.length>50 && fall.every(x=>Math.abs(x+SCHWERKRAFT)<.05));
  pruefe(hub,soll-.25,soll+.25,'Hub in cm aus Kontaktzeiten');
  return [schritt*tempo,l.vor,r.vor,mittel([l.tief,r.tief])];
}
const stufen = [5,5.5,6,RENNEN].map(sprintreihe);
for (let i=1;i<stufen.length;i++) {
  assert.ok(stufen[i].slice(0,3).every((x,j)=>x>stufen[i-1][j]),'Zunahme mit Tempo');
  offen.hoechstens('Sprint, Stützknie beugt je Tempostufe weiter °',stufen[i-1][3]-stufen[i][3],0);
}

// D1338/1339 · Freier Stand. Quasistatisches Momentengleichgewicht im
// Doppelstand. Segmentmassen als Setzung in Anteilen des Körpergewichts:
// Rumpf 50 %, Kopf 8 %, je Arm 5 %, je Bein 16 %. Die Lage jedes
// Segments wird durch seine Mitte zwischen zwei Gelenken angenähert.
function standprobe(an:boolean, sekunden:number) {
  const kopfprobe = an ? new Kimodoblick(figur) : undefined;
  gruppe.position.set(0,0,0); gruppe.rotation.y = 0; neigung.rotation.set(0,0,0); figur.position.y = 0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n:string)=>mixer.clipAction(clip(n)), k = new Kimodoschritt(), v = { x:0, z:0 };
  const fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur,true)!;
  const haende = ['l','r'].map(s=>new Handschwung(kn('hand_'+s),FIGUR.nachschwung.hand));
  const eich = bank(FIGUR.wenden.stand).play(); mixer.update(0); fein.eicheHuefte(); eich.stop();
  const stand = an ? new Kimodostand(figur,mixer,clip(STANDCLIP),sohle.knoechelhoehe) : undefined;
  if(stand) for(const finger of ['index','middle','ring','pinky','thumb']) for(const glied of [1,2,3]) {
    const n=finger+'_0'+glied+'_l';
    assert.ok(fingerlage(stand.aktion.getClip(),n).angleTo(fingerlage(laufclip,n))<1e-6);
  }
  let a = (stand?.aktion ?? bank(STANDCLIP)).play();
  const ort = (n:string)=>kn(n).getWorldPosition(new T.Vector3());
  const reihe = [];
  const gelenke = ['pelvis','Head','thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r','upperarm_l','upperarm_r','lowerarm_l','lowerarm_r'].map(kn);
  const vorher = gelenke.map(()=>new T.Quaternion());
  let sprung = 0;
  for (let i=0;i<60*sekunden+4;i++) {
    const ruht = i<60*sekunden;
    kopfprobe?.loese();
    k.lenke(v,0,ruht ? 0 : -GEHEN,dt,false,false);
    gruppe.position.z += v.z*dt;
    const tempo = -v.z, probe = k.pose(bank,!ruht,tempo,0,ruht);
    const halt = stand?.schritt(dt,ruht,k.sprintAnteil,1);
    const neu = probe ?? halt ?? bank(STANDCLIP);
    if (a !== neu) { tr.wechsel(FIGUR.uebergang.gang); if (a?.getClip().name==='Kim_Lauf' && neu.getClip().name.startsWith('Kim_Auslauf')) tr.insAuslauf(); a.stop(); a = neu.reset().play(); }
    if (probe || halt) { a.timeScale = 0; a.time = probe ? k.zeit : stand!.zeit; }
    mixer.update(dt); tr.nachMixer(dt);
    if (!probe) sohle.liesSchritt();
    const e = { kimodo: probe ? k : undefined, knoechelhoehe: probe ? sohle.knoechelhoehe : undefined,
      standAtem: halt ? stand!.hub : undefined, aufnahmeblick:an && !!probe, gier:0, tempo, rennen:RENNEN, sanfteBahn:!!probe, straff:0,
      fokus:null, steht:ruht, standAbstand:ruht?0:undefined, hoeheAn:boden, fuesse:true, halten:true, hang:true, staerke:1, weite:probe?k.weite:1 };
    const lage = fein.schritt(dt,e);
    gruppe.rotation.y = lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e);
    if (probe) sohle.loeseStand(); else sohle.setze(boden,dt,true,false,FIGUR.fuss.hang.becken);
    for(const hand of haende) hand.schritt(dt,FIGUR.kimodo.lauf.haltung.hand,true);
    tr.ende();
    kopfprobe?.schritt(dt,probe?'gang':'stand',0,null,false,!!probe,false);
    if(an && ruht) bild12('Dauerstand',!i);
    const p = ort('pelvis'), hals = ort('neck_01'), kopf = ort('Head');
    const lot = p.clone().lerp(hals,.5).multiplyScalar(.50).addScaledVector(kopf,.08);
    const glieder = ['l','r'].map(s=>{
      const [arm,elle,hand,h,k,f,b] = ['upperarm','lowerarm','hand','thigh','calf','foot','ball'].map(n=>ort(n+'_'+s));
      const teil = (a:T.Vector3,b:T.Vector3,m:number)=>lot.addScaledVector(a,m/2).addScaledVector(b,m/2);
      teil(arm,elle,.03); teil(elle,hand,.02); teil(h,k,.10); teil(k,f,.045); teil(f,b,.015);
      return {b,f,mitte:(f.x+b.x)/2,arm,elle:elle.clone().sub(arm).angleTo(hand.clone().sub(elle))/GRAD,
        knie:k.clone().sub(h).angleTo(f.clone().sub(k))/GRAD,aus:Math.atan2(Math.abs(f.x-b.x),f.z-b.z)/GRAD};
    });
    const [l,r] = glieder;
    const q = kn('Head').getWorldQuaternion(new T.Quaternion());
    const blick = Math.asin(new T.Vector3(0,0,1).applyQuaternion(q).y)/GRAD + FIGUR.kimodo.kopf.vorGrad;
    const last = (lot.x-l.mitte)/(r.mitte-l.mitte);
    if (i>=60*sekunden-1) gelenke.forEach((g,j)=>{
      const neu = g.getWorldQuaternion(new T.Quaternion()).normalize();
      if (i>=60*sekunden) sprung = Math.max(sprung,neu.angleTo(vorher[j])/GRAD);
      vorher[j].copy(neu);
    });
    reihe.push({l,r,blick,last,p,lot,ruht,tempo,spalt:spalt(boden),phase:stand?.zeit??0,hub:stand?.hub??0});
  }
  kopfprobe?.loese();
  mixer.stopAllAction();
  const teil = reihe.filter(b=>b.ruht);
  const spanne = (x:number[])=>[Math.min(...x),Math.max(...x)];
  const rutschen = teil.slice(1).flatMap(({l,r},i)=>[l.b.clone().sub(teil[i].l.b),r.b.clone().sub(teil[i].r.b)].map(v=>6000*Math.hypot(v.x,v.z)));
  const last = spanne(teil.map(b=>b.last)), blick = spanne(teil.map(b=>b.blick));
  const breite = spanne(teil.map(b=>b.r.f.x-b.l.f.x)), elle = spanne(teil.flatMap(b=>[b.l.elle,b.r.elle]));
  const schulter = spanne(teil.map(b=>b.l.arm.y)), gleiten = Math.max(...rutschen);
  const auf = spanne(teil.flatMap(b=>b.spalt));
  const knie = spanne(teil.flatMap(b=>[b.l.knie,b.r.knie]));
  console.log('Stand',an,sekunden+' s', {last,blick,elle,knie,breite,schulter,gleiten,auf,sprung});
  if (!an) return;
  assert.ok(gleiten<2 && auf[0]>-.001 && auf[1]<.001, 'Ballen cm/s, Sohlen m '+[gleiten,...auf]);
  assert.ok(blick.every(x=>Math.abs(x)<.1) && elle[0]>=15 && elle[1]<=25);
  assert.ok(breite[0]>.24 && breite[1]<.26 && schulter[1]-schulter[0]>.006);
  const einstieg = reihe.slice(teil.length);
  assert.ok(einstieg[0].tempo>0 && sprung<5 && einstieg[0].p.distanceTo(teil.at(-1)!.p)<.01, 'Antritt');
  const wechsel:number[] = [];
  for (const [i,b] of teil.entries()) {
    assert.ok(b.last>.34 && b.last<.66 && b.lot.z>Math.max(b.l.b.z,b.r.b.z) && b.lot.z<Math.min(b.l.f.z,b.r.f.z));
    assert.ok([b.l,b.r].every(f=>f.aus>9 && f.aus<13));
    const u = b.phase%1;
    if (u<.05 || u>.95) {
      const rechts = b.last>.5;
      const anteil = rechts ? b.last : 1-b.last;
      assert.ok(anteil>=.60 && anteil<=.65 && (rechts?b.r.knie<b.l.knie:b.l.knie<b.r.knie));
    }
    if (i && (b.last>.5)!==(teil[i-1].last>.5)) wechsel.push(i*dt);
  }
  if (sekunden>30) {
    assert.ok(wechsel.length>=2 && wechsel.every((t,i)=>t-(wechsel[i-1]??0)>=8 && t-(wechsel[i-1]??0)<16));
    assert.ok(last[0]<.4 && last[1]>.6 && teil.at(-1)!.last<.4);
    for (const s of ['l','r'] as const) {
      const y = spanne(teil.map(b=>b[s].f.y));
      assert.ok(y[1]-y[0]>.01, 'Ferse hebt an');
    }
    const atem = (a:number[])=>{
      const hoch = a.flatMap((x,i)=>x>0 && a[i-1]<=0 ? [i] : []);
      return [3600/(hoch[1]-hoch[0]),Math.max(...a)/GRAD];
    };
    const ruhe = atem(teil.map(b=>b.hub));
    const belastung = (sprint:number,ausdauer:number)=>Array.from({length:60*30},(_,i)=>{
      stand!.schritt(dt,i>=600,i<600?sprint:0,i<600?ausdauer:1);
      return stand!.hub;
    }).slice(600);
    const nach = belastung(1,1), schnell = atem(nach), knapp = atem(belastung(0,0));
    const erholt = Math.max(...nach.slice(-240))/GRAD;
    console.log('Wechsel s, Atemzüge/min und Hub °',wechsel,{ruhe,schnell,knapp,erholt});
    assert.ok(ruhe[0]>=12 && ruhe[0]<=16 && erholt<1.12*ruhe[1]);
    for (const a of [schnell,knapp]) assert.ok(a[0]>1.5*ruhe[0] && a[1]>1.5*ruhe[1]);
  } else assert.ok(teil.at(-1)!.last>.6);
}
standprobe(false,35);
standprobe(true,16);
standprobe(true,35);

// D1338/1339 · Wie start.py in Weltachsen, 60 Hz. Die zweite Differenz
// bezieht sich auf das Becken, die Ballengeschwindigkeit auf den Boden.
function antritt(grad:number, ziel:number, los:number, rechts:boolean, umkehr=Infinity, filmweg=false, arme=false, probeAb=Infinity, renntempo=RENNEN, winkel?:Record<string,number>[], shiftAb=0) {
  const nick = () => new T.Euler().setFromQuaternion(kopfGegenBrust(
    kn('spine_03').getWorldQuaternion(new T.Quaternion()),
    kn('Head').getWorldQuaternion(new T.Quaternion())),'YXZ').x/GRAD;
  gruppe.position.set(0,0,0); gruppe.rotation.y=0; neigung.rotation.set(0,0,0); figur.position.y=0;
  const boden=filmweg?filmBoden:()=>0;
  if(filmweg) gruppe.position.set(1020,boden(1020,-1460),-1460);
  const mixer = new T.AnimationMixer(figur);
  const bank = (n:string)=>mixer.clipAction(clip(n)), k = new Kimodoschritt(renntempo), v = { x:0, z:0 };
  const fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur,true)!;
  const kopfprobe = new Kimodoblick(figur);
  const armprobe = [new Kimodoarm(figur,'l'),new Kimodoarm(figur,'r')];
  let bereit = false;
  const loese = () => {
    kopfprobe.loese();
    if(bereit) for(const arm of armprobe) for(const {b,alt} of arm.glieder) b.quaternion.copy(alt);
  };
  const haende = ['l','r'].map(s=>new Handschwung(kn('hand_'+s),FIGUR.nachschwung.hand));
  const eich = bank(FIGUR.wenden.stand).play(); mixer.update(0); fein.eicheHuefte(); eich.stop();
  const stand = new Kimodostand(figur,mixer,clip(STANDCLIP),sohle.knoechelhoehe);
  if (rechts) for (let i=0;i<15*60;i++) stand.schritt(dt,true,0);
  let a = stand.aktion.play(), blick=0;
  const ort = (n:string)=>kn(n).getWorldPosition(new T.Vector3());
  const namen = ['hand_l','hand_r','foot_l','foot_r','calf_l','calf_r','lowerarm_l','lowerarm_r','Head','spine_03','thigh_l','thigh_r'];
  const vor = new T.Vector3(-Math.sin(grad*GRAD),0,-Math.cos(grad*GRAD));
  const reihe: {i:number; sohle:number; quelle:number; kopfnick:number; p:T.Vector3; tempo:number; clip:Kimodoschritt['clip']; kontakt:number; neigung:number; blick:number; kurs:number; rel:T.Vector3[]; b:T.Vector3[]; f:T.Vector3[]}[] = [];
  const anfang=filmweg?-24:-30;
  const tragen = arme && !rechts && (ziel===RENNEN || umkehr===100 || ziel<GEHEN) ? tragefolge() : undefined;
  for(let i=anfang;i<los+Math.ceil(ziel/3.2*60)+36;i++) {
    loese();
    const soll = i<0 || i>=los ? 0 : i<shiftAb ? GEHEN : i<umkehr ? ziel : -ziel;
    const bahn=!!soll || Math.hypot(v.x,v.z)>.001;
    if (bahn) k.lenke(v,soll*vor.x,soll*vor.z,dt,false,false);
    const x=gruppe.position.x, z=gruppe.position.z;
    if (bahn) {
      gruppe.position.x+=v.x*dt;
      gruppe.position.z+=v.z*dt;
      if(filmweg) {
        gruppe.position.y=boden(gruppe.position.x,gruppe.position.z);
        k.steigung=(boden(x,z-1.4)-boden(x,z))/1.4;
        k.quersteigung=(boden(x+1.4,z)-boden(x,z))/1.4;
      }
    }
    // Wie in RegionsSzene zählt nach der Kollision der zurückgelegte Weg.
    v.x=(gruppe.position.x-x)/dt;
    v.z=(gruppe.position.z-z)/dt;
    const tempo = Math.hypot(v.x,v.z), d = Math.atan2(-v.x,-v.z)-blick, max = BEWEGUNG.laufen.laufDrehen*GRAD*dt;
    if (tempo>.001) blick+=T.MathUtils.clamp(Math.atan2(Math.sin(d),Math.cos(d)),-max,max);
    const nachsetzen=!!k.abbruch && !bahn;
    if (!i) assert.equal(stand.zeit>.5 && stand.zeit<1.5,rechts);
    const probe = k.pose(bank,bahn || nachsetzen,tempo,blick,bahn && !soll || nachsetzen,0,sprint,stand,dt);
    const halt = stand.schritt(dt,!probe,k.sprintAnteil,1);
    if (halt) k.merkeStand(stand.zeit);
    const neu = probe ?? halt!;
    if (a!==neu) {
      tr.wechsel(uebergangsDauer(a===stand.aktion?'stand':'gang',probe?'gang':'stand',FIGUR.uebergang)); if (a?.getClip().name==='Kim_Lauf' && neu.getClip().name.startsWith('Kim_Auslauf')) tr.insAuslauf();
      mixer.stopAllAction(); a=neu.reset().play();
    }
    a.timeScale=0; a.time=probe ? Math.min(k.zeit,a.getClip().duration-1e-7) : stand.zeit;
    a.weight=k.clip==='Kim_Lauf'?1-k.sprintAnteil:1;
    if (k.clip==='Kim_Lauf') {
      const schnell = bank('Kim_Sprint').play();
      schnell.timeScale=0; schnell.time=a.time; schnell.weight=k.sprintAnteil;
    }
    mixer.update(dt); tr.nachMixer(dt);
    const aufgenommen = nick();
    if (!probe) sohle.liesSchritt();
    const e = { kimodo:probe?k:undefined, knoechelhoehe:probe?sohle.knoechelhoehe:undefined,
      standAtem:halt?stand.hub:undefined, aufnahmeblick:!!probe, gier:probe?k.blick:blick, tempo, rennen:renntempo, sanfteBahn:bahn && !!probe, straff:0,
      fokus:null, steht:!probe, standAbstand:probe?undefined:0, hoeheAn:boden, fuesse:true, halten:true, hang:true, staerke:1, weite:probe?k.weite:1 };
    const lage=fein.schritt(dt,e);
    gruppe.rotation.y=lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e);
    if(probe) sohle.loeseStand(); else sohle.setze(boden,dt,true,false,FIGUR.fuss.hang.becken);
    for(const hand of haende) hand.schritt(dt,FIGUR.kimodo.lauf.haltung.hand,true);
    tr.ende(k.angepassterSprint && k.verzoegert && k.cmu);
    // Stand und Gang in derselben Stufe prüfen, vor der Kontakt-IK.
    // Das fertige Bild einschließlich Jacke prüft kimodoaufnahme.
    for(const arm of armprobe) {
      for(const {b,alt} of arm.glieder) alt.copy(b.quaternion);
      arm.aufnahme(dt);
      arm.merke();
    }
    bereit=true;
    kopfprobe.schritt(dt,probe?'gang':'stand',e.gier,null,false,!!probe,false,undefined,probe?blick:undefined);
    tragen?.bild(i<0 ? 'Stand' : i>=los ? 'Halt' : k.clip==='Kim_Links' || k.clip==='Kim_Rechts' ? 'Wende' : k.clip==='Kim_Anlauf' ? 'Start' :
      ziel===RENNEN ? 'Sprint' : ziel<GEHEN ? 'Gang' : 'Lauf',i,probe?tempo:0,boden);
    if(arme && i>=-1) {
      const name=k.sprintAnteil>.3?'Sprint':a.getClip().name;
      const werte=aermel(gruppe,tempo,i===-1);
      werte.forEach((b,j)=>armbilder.push({...b,name,i,seite:j?'r':'l'}));
    }
    if (winkel && i>=0) winkel.push(gelenkbild(ort));
    if(i>=probeAb-1) phasenbild(i===probeAb-1);
    if(probeAb===Infinity) bild12(los<120?'Abbruch':grad?'Richtungsstart':i<0 || !probe ? 'Stand' : k.clip==='Kim_Anlauf' ? 'Start' :
      k.sprintAnteil ? 'Sprint' : k.clip??'Stand',i===anfang);
    const p=ort('pelvis'), brust=ort('neck_01').sub(p);
    const achse=new T.Vector3(0,0,1).applyQuaternion(kn('Head').getWorldQuaternion(new T.Quaternion()));
    if (k.startzeit && !k.abbruch) {
      assert.ok(k.rate>=.75 && k.rate<=1.2);
      if (k.clip==='Kim_Anlauf') assert.equal(a.getClip().name,rechts?'Kim_Antritt':'Kim_AntrittR');
    }
    if (i>=-2) reihe.push({i,p,tempo,sohle:ziel===BEWEGUNG.laufen.rennen.kimodo && shiftAb ? Math.min(...spalt(boden)) : Infinity,quelle:k.aufnahmebild,kopfnick:nick()-aufgenommen,clip:k.clip,kontakt:probe?k.kontakt:10,
      kurs:k.blick, blick:Math.asin(achse.y)/GRAD+FIGUR.kimodo.kopf.vorGrad,
      neigung:Math.atan2(brust.dot(vor),brust.y)/GRAD, rel:namen.map(n=>ort(n).sub(p)),
      b:ballen.map(b=>b.getWorldPosition(new T.Vector3())),f:fuesse.map(b=>b.getWorldPosition(new T.Vector3()))});
  }
  loese();
  mixer.stopAllAction();
  tragen?.loese();
  const waagrecht = (a:T.Vector3,b:T.Vector3)=>Math.hypot(a.x-b.x,a.z-b.z);
  const bilder=reihe.slice(2).map((b,i)=>{
    const alt=reihe[i+1], davor=reihe[i];
    const diff=b.rel.map((p,j)=>100*p.clone().addScaledVector(alt.rel[j],-2).add(davor.rel[j]).length());
    const a=Math.max(...diff);
    return {...b,a,glied:namen[diff.indexOf(a)],v:waagrecht(b.p,alt.p)*60,
      dy:b.b.map((p,j)=>100*Math.abs(p.y-alt.b[j].y)),speed:b.b.map((p,j)=>waagrecht(p,alt.b[j])*60)};
  });
  const start=reihe[1];
  return {bilder,start,vor};
}

type Startfilm = ReturnType<typeof antritt>['bilder'];
// Anders als Spitze in der Gelenkprobe (lokal zum Schienbein) hier
// Knöchel → Ballen im Grundriss, W nach −Z. Auch bei fast senkrechtem
// Fuß jedes Bild mitnehmen. Film 26…84, W ab 24 bei 60 Hz.
function fussrichtung(name:string,bilder:Pick<Startfilm[number],'b'|'f'>[],pruefen=true) {
  assert.equal(bilder.length,59);
  for(const [j,seite] of ['links','rechts'].entries()) {
    const winkel=bilder.map(({b,f})=>{
      const d=b[j].clone().sub(f[j]);
      return Math.atan2((j?1:-1)*d.x,-d.z)/GRAD;
    });
    console.log('Fußspitze °',name,seite,runde(Math.min(...winkel)),runde(Math.max(...winkel)));
    if(pruefen) winkel.forEach((a,i)=>assert.ok(Math.abs(a)<=15,name+' '+seite+' Bild '+(26+i)+' '+a));
  }
}
function kontaktwerte(bilder:Startfilm, von:number, bis=bilder.length) {
  const teil=bilder.slice(von,bis), gleiten:number[]=[];
  let sprung=0, wechsel=0;
  for (const t of teil) {
    const vorher=bilder[t.i-1]?.kontakt ?? 10;
    for (let j=0;j<2;j++) {
      const bit=2<<(2*j);
      if ((t.kontakt^vorher)&bit) {
        sprung=Math.max(sprung,t.dy[j]);
        wechsel++;
      }
      if (t.kontakt & vorher & bit) gleiten.push(t.speed[j]*100);
    }
  }
  const spitze=teil.reduce((a,b)=>a.a>b.a?a:b);
  assert.ok(gleiten.length && quantil(gleiten,.9)<12,'Ballen gleitet im Kontakt');
  return {sprung,wechsel,a:spitze.a,glied:spitze.glied,bild:spitze.i,p90:quantil(gleiten,.9)};
}
// Wie startvergleich.py, zentraler Differenzenquotient <0,9 m/s
// für mehr als 50 ms. Die Mitte jeder Stützzeit zählt, unabhängig
// von den Kontaktmarken, die die Spielsteuerung selbst vergeben hat.
function ballenweiten(b:Startfilm, vor:T.Vector3, zuerst:number, sprintstart:boolean) {
  const auf:{i:number,j:number,z:number}[]=[];
  for(const j of [0,1]) {
    let ab=0;
    for(let i=1;i<(sprintstart?220:125);i++) {
      const d=b[i+1].b[j].clone().sub(b[i-1].b[j]).setY(0);
      if(d.length()/(2*dt)<.9) continue;
      if ((i-ab)*dt>.05) auf.push({i:ab,j,z:b[(ab+i)>>1].b[j].dot(vor)});
      ab=i+1;
    }
  }
  auf.sort((a,b)=>a.i-b.i);
  const schritte=auf.filter(t=>t.i>0);
  // Bei Doppelstütze den vorderen Ballen als Ursprung nehmen.
  let z=Math.max(...auf.filter(t=>!t.i).map(t=>t.z));
  const weiten:number[]=[];
  for (const [nr,min] of [.72,1,1.15].entries()) {
    const t=schritte[nr];
    assert.equal(t.j,(zuerst+nr)%2);
    const schritt=(t.z-z)/.876;
    assert.ok(schritt>=min && schritt>=(weiten.at(-1)??0),'Schritt '+(nr+1)+' in Beinlängen '+schritt);
    // 143_03 aus dem Filmvergleich der Leitung. Höchstens
    // 0,1 Beinlängen Übertragungsfehler (Setzung am Stiefel).
    assert.ok(Math.abs(schritt-[.79,1.19,1.31][nr])<.1);
    weiten.push(schritt);
    z=t.z;
  }
  if (sprintstart) {
    // Bis zur ersten Stütze bei Zieltempo einschließlich. Danach
    // schwankt die Schrittlänge auch in der ungekürzten Schleife.
    const voll=schritte.findIndex(t=>b[t.i].tempo>=RENNEN-1e-6);
    assert.ok(voll>=4 && schritte.length>=voll+5);
    const lang=Math.max(...schritte.slice(voll+1).map((t,i)=>(t.z-schritte[voll+i].z)/.876));
    for(let i=3;i<=voll;i++) {
      const t=schritte[i], schritt=(t.z-z)/.876;
      assert.equal(t.j,(zuerst+i)%2);
      assert.ok(schritt>=weiten[i-1] && schritt<=lang,'Sprintschritt '+(i+1)+' in Beinlängen '+schritt);
      weiten.push(schritt);
      z=t.z;
    }
    assert.ok(weiten[3]>=1.5 && weiten[3]<=1.75);
    // Aufsatz drei bis vier, wie sprintbild() gegen das Lot.
    // Bei maximalem Kniehub läuft das Rig rund 5 m/s. Dieselbe
    // Seite aus der konstanten 5-m/s-Probe, 5° Übertragungsreserve.
    const j=schritte[3].j;
    const winkel=b.slice(schritte[2].i,schritte[3].i).map(t=>{
      const v=t.rel[4+j].clone().sub(t.rel[10+j]);
      return Math.atan2(v.dot(vor),-v.y)/GRAD;
    });
    const spitze=Math.max(...winkel), ziel=stufen[0][1+j];
    console.log('Sprint bis Zieltempo, längster Schritt danach, Kniehub und Vergleich in Grad',weiten.map(runde),runde(lang),runde(spitze),runde(ziel));
    assert.ok(Math.abs(spitze-ziel)<=5);
  }
  return weiten;
}
function pruefeAntritt(grad:number,rechts:boolean,ziel:number) {
  // Beim Sprint bis zum Lösen nach der ersten vollen Stütze
  // bei Zieltempo, im Lauf wie bisher bis mindestens Bild 145.
  const {bilder:b,start,vor}=antritt(grad,ziel,!grad && ziel===RENNEN ? 220 : 148,rechts);
  if(!grad) fussrichtung('Ebene '+ziel+' m/s, rechts belastet '+rechts,b.slice(2,61));
  const vorlauf=b[2].p.clone().sub(start.p);
  assert.ok(vorlauf.dot(vor)>0 && vorlauf.add(b[2].rel[9]).sub(start.rel[9]).dot(vor)>0,'Reaktion bis Bild drei');
  let hoch=0;
  const ende=b.findIndex(t=>t.tempo>=ziel-1e-6);
  assert.equal(ende+1,Math.ceil(ziel*60/3.6));
  for (const t of b.slice(0,ende+1)) {
    assert.ok(t.v>0 && t.v>=hoch-.05,'Beckentempo bei '+t.i);
    hoch=Math.max(hoch,t.v);
  }
  const zuerst=Number(!rechts), schritte:number[]=[], weiten:number[]=[];
  assert.ok(b[5].b[zuerst].y>start.b[zuerst].y+.005,'Schwungfuß noch am Boden');
  for (let nr=0;nr<3;nr++) {
    const j=(zuerst+nr)%2, bit=2<<(2*j);
    const ab=b.findIndex(t=>t.i>(schritte[nr-2]??-1) && !(t.kontakt&bit));
    const auf=b.findIndex(t=>t.i>ab && (t.kontakt&bit));
    assert.ok(ab>=0 && auf>ab && (nr || ab<6));
    // 143_03, 122 → 162 → 192 → 214, je ein BVH-Bild
    // ein Clipschlüssel. Ein Bild Spielraum für die Abtastung.
    const dauer=auf-(schritte[nr-1]??-1), quelle=[40-FIGUR.kimodo.antritt.vorlauf,30,22][nr];
    assert.ok(dauer>=quelle/1.2-1 && dauer<=quelle/.75+1);
    if (!nr) assert.ok(Math.cos(b[auf].kurs-grad*GRAD)>.999,'Kurs beim ersten Aufsatz');
    schritte.push(auf);
    const luft=b.slice(ab,auf+1);
    const hub=Math.max(...luft.map(t=>t.b[j].y))-start.b[j].y;
    // ToeBase über dem unteren 3%-Quantil der Aufnahme.
    // 3 cm bzw. 5 cm Spielraum für Sohle und Filter (Setzung).
    assert.ok(Math.abs(hub-[.034,.12,.19][nr])<=(nr ? .05 : .03),'Schwunghöhe in m '+hub);
    // Ein Maximum je Schwung. 5 cm/s Toleranz am Scheitel als Setzung.
    const v=luft.map(t=>t.speed[j]);
    for (let i=1;i<v.length-1;i++)
      assert.ok(v[i]+.05>=Math.min(Math.max(...v.slice(0,i)),Math.max(...v.slice(i+1))),'Schwung stockt '+(ab+i));
    if (!grad) {
      const t=b[auf];
      assert.ok(t.rel[j].clone().sub(t.rel[1-j]).dot(vor)<0,'Arm und Bein gleichläufig');
      // Weg des Ballens vom letzten Aufsatz desselben Fußes.
      const von=nr<2 ? start : b[schritte[nr-2]];
      const weite=t.b[j].clone().sub(von.b[j]).dot(vor);
      assert.ok(weite>=(nr ? 1.10 : .60) && weite>(weiten.at(-1)??0));
      weiten.push(weite);
    }
  }
  const bis=schritte[2]+1, werte=kontaktwerte(b,0,bis);
  // Hips von Bild 122 bis zum Tiefpunkt in 143_03, rund 6 cm
  // bei 87,6 cm Beinlänge. Gleiches Toleranzband am Spielrig.
  const senke=100*(start.p.y-Math.min(...b.slice(0,bis).map(t=>t.p.y)));
  assert.ok(senke>=3 && senke<=8 && werte.sprung<=2.5 && werte.a<=4,JSON.stringify({grad,rechts,ziel,senke,werte}));
  const neigung=Math.max(...b.slice(0,bis).map(t=>t.neigung));
  assert.ok(neigung<=23 && b.slice(0,bis).every(t=>t.clip==='Kim_Anlauf'));
  const schrittfolge=grad ? [] : ballenweiten(b,vor,zuerst,ziel===RENNEN);
  if (!grad) {
    // Höchstwerte der Relativwege aus km-start-s und km-sprint-s
    // über 148 Bilder ab Taste, bei 60 Hz am selben Satz Gelenke.
    const spitze=Math.max(...b.slice(0,148).flatMap((t,i)=>
      t.rel.map((v,j)=>100*v.distanceTo((b[i-1]??start).rel[j]))));
    assert.ok(spitze<=(ziel===GEHEN?9.094:13.993),'Glieder gegen Becken in cm/Bild '+spitze);
    const ab=b.findIndex(t=>!(t.kontakt & (2<<(2*zuerst))));
    assert.ok(ab>=0 && (ab+1)*dt<=.12);
    console.log('Ballenwechsel in Beinlängen, cm/Bild gegen Becken, Abdruck s',schrittfolge,spitze,(ab+1)*dt);
    if(ziel===GEHEN && !rechts)
      assert.equal(b.findIndex(t=>t.clip==='Kim_Lauf' && t.kontakt!==0),92);
  }
  assert.ok(b.slice(0,148).every(t=>t.neigung<=(ziel===GEHEN?25:30)),'Rumpfvorlage');
  const gleiten=[0,0];
  let max=0;
  for (const t of b.slice(0,148)) for (const j of [0,1]) {
    const bit=2<<(2*j);
    gleiten[j]=(t.kontakt & (b[t.i-1]??start).kontakt & bit) ? gleiten[j]+t.speed[j]*dt : 0;
    max=Math.max(max,gleiten[j]);
  }
  assert.ok(max<=.03,'Gleiten je Ballenkontakt in m '+max);
  const anschluss=kontaktwerte(b,bis,148);
  if (ziel===RENNEN) assert.ok(anschluss.wechsel && b.slice(ende,148).some(t=>t.kontakt));
  const anlauf='Antritt auf '+ziel+' m/s, Anschluss, Glied ';
  offen.hoechstens(anlauf+'cm/Bild',anschluss.sprung,ziel===RENNEN ? 2.5 : 3);
  offen.hoechstens(anlauf+'cm/Bild²',anschluss.a,5);
  if (!grad) {
    // Rumpf gegen die Wegmarke in 143_03. Beim Kopf ist die lokale
    // Y-Achse der BVH nicht die des Spielrigs. Daher im selben Bild
    // gegen die Brust nach Mischung messen, wie in kimodoaufnahme.
    const fehler:number[]=[];
    for (const t of b) {
      if(t.clip!=='Kim_Anlauf') break;
      const i=Math.floor(t.quelle);
      const soll=(spalte:number)=>T.MathUtils.lerp(startwinkel[i][spalte],startwinkel[i+1][spalte],t.quelle-i);
      fehler.push(Math.abs(t.kopfnick));
      assert.ok(Math.abs(t.kopfnick)<=15,'Kopfnicken Bild '+t.i+' Abweichung '+t.kopfnick);
      assert.ok(Math.abs(t.neigung-soll(0))<=5,'Rumpf Bild '+t.i+' Abweichung '+(t.neigung-soll(0)));
    }
    assert.ok(fehler.length>=bis && quantil(fehler,.5)<=6);
    console.log('Kopf gegen Aufnahme am Rig, Median und Spitze in Grad',ziel,rechts,quantil(fehler,.5),Math.max(...fehler));
    // Setzungen nach dem Einlenken des Blicks. Halsstreckung
    // näherungsweise aus der Blick- und der Rumpfachse.
    for(const t of b.slice(0,72)) {
      assert.ok(t.blick+t.neigung<=40,'Halsstreckung gegen die Rumpfachse');
    }
    console.log('Antritt',ziel,rechts,{weiten:weiten.map(runde),gleitenCm:max*100,senke,neigung,...werte},'Anschluss ab Bild',bis,anschluss);
  }
  return {senke,neigung,gleitenCm:max*100,...werte,anschluss,schrittfolge};
}
const starts:ReturnType<typeof pruefeAntritt>[]=[];
fussrichtung('Filmweg',antritt(0,GEHEN,148,false,Infinity,true).bilder.slice(2,61));
// Optional die historischen Filmwerte mit exakt derselben Rechnung ausgeben.
if(process.env.KIMODO_STARTFILM) {
  const daten:Record<string,number[]>[]=JSON.parse(readFileSync(process.env.KIMODO_STARTFILM,'utf8'));
  fussrichtung('Vergleichsfilm',daten.slice(26,85).map(t=>({
    b:['l','r'].map(s=>new T.Vector3().fromArray(t['ball_'+s])),
    f:['l','r'].map(s=>new T.Vector3().fromArray(t['foot_'+s])),
  })),false);
}
for (let grad=0;grad<360;grad+=45) for (const rechts of [false,true]) {
  const lauf=pruefeAntritt(grad,rechts,GEHEN), schnell=pruefeAntritt(grad,rechts,RENNEN);
  // Derselbe Antritt bis zur Verzweigung in die Schleifen.
  if (!grad) assert.ok(Math.abs(schnell.neigung-lauf.neigung)<.01);
  assert.ok(lauf.schrittfolge.every((s,i)=>schnell.schrittfolge[i]>=s-1e-6));
  starts.push(lauf,schnell);
}
console.log('32 Starts, Maxima cm, cm/Bild, cm/Bild², cm/s und Grad',
  ...(['senke','sprung','a','p90','neigung'] as const).map(k=>runde(Math.max(...starts.map(t=>t[k])))));
console.log('32 Starts, längster Gleitweg im Kontakt in cm',runde(Math.max(...starts.map(t=>t.gleitenCm))));
console.log('Anschluss, Maxima cm/Bild, cm/Bild², cm/s',
  ...(['sprung','a','p90'] as const).map(k=>runde(Math.max(...starts.map(t=>t.anschluss[k])))));
for (const rechts of [false,true]) {
  for (const los of [1,6,12,24]) {
    const {bilder}=antritt(0,GEHEN,los,rechts);
    const w=kontaktwerte(bilder,0);
    assert.ok(w.a<=4 && w.sprung<=2.5 && !bilder.at(-1)!.clip && !bilder.at(-1)!.tempo,JSON.stringify({los,rechts,w}));
  }
  const halt=antritt(0,GEHEN,120,rechts).bilder;
  const wende=antritt(0,GEHEN,280,rechts,100).bilder;
  const stopp=kontaktwerte(halt,120), kehre=kontaktwerte(wende,100,240);
  console.log('Anhalten und Wende, rechts belastet',rechts,{stopp,kehre});
  assert.ok(stopp.wechsel>=4 && stopp.sprung<=2.5 && kehre.wechsel>=4 && kehre.sprung<=2.5);
  assert.ok(halt.slice(120).some(t=>t.neigung<0 && t.b.some(p=>p.z<t.p.z)));
  const ruhe=halt.filter(t=>!t.clip);
  assert.ok(ruhe.length>=30 && ruhe.every(t=>!t.tempo && Math.max(...t.speed)<1),'Nachrücken im Stand');
  assert.ok(wende.some(t=>t.clip==='Kim_Links' || t.clip==='Kim_Rechts') && wende[239].p.z>wende[238].p.z);
}

// Runde 9 · Erst nach der letzten Griffkorrektur zählen Gelenkwege.
// Wie in der Szene läuft die Videobank vor den gleichnamigen Grundclips.
import { Kimodosprung } from '../src/spieler/kimodosprung.js';
import { Kimodowaffe, Kimodowechsel, axtblende, kimodoDauer, tascheAmGurt } from '../src/spieler/kimodowaffe.js';
import { kimodoAbdruck, meldeLuft, neueLuft, luftBild, luftClip } from '../src/figur/sprung.js';
import { fallhoeheAus } from '../src/spieler/bewegung.js';
import { meldeLandung, neueLandung, landeClip, landungLaeuft } from '../src/figur/landung.js';
import { sprungweg } from '../src/spieler/tempo.js';
import { baueGriff, GREIFT } from '../src/kampf/griff.js';
import { legeAnHeldHand, gleiteAmStiel } from '../src/kampf/waffenhand.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { loeseBlock, ruesteAus, setzeBlockAn, setzeSchlagAn, gefuehrteWaffe, WAFFEN, type WaffenArt } from '../src/kampf/echtzeit.js';

const knoten = ['hand_l','hand_r','foot_l','foot_r','calf_l','calf_r','lowerarm_l','lowerarm_r','Head','spine_03',
  'ball_l','ball_r','thigh_l','thigh_r','upperarm_l','upperarm_r'];
const ort9 = (n:string)=>kn(n).getWorldPosition(new T.Vector3());
import { leseClipmarken } from '../src/figur/clipmarken.js';
const anschluss = leseClipmarken(marken);
const gelenke11=['pelvis','spine_01','spine_02','spine_03','neck_01','Head',
  ...['l','r'].flatMap(s=>['clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'].map(n=>n+'_'+s))];
const folge9 = (anlauf:number, waffe?:WaffenArt, deckung='Klinge_Block', modell?:T.Object3D, leicht=false, springen=!waffe, kante=0, rechtsBelastet=false, phasenprobe=false, renntempo=RENNEN) => {
  const tragen = !phasenprobe && !waffe && !kante && (anlauf===120 || !anlauf) ? tragefolge() : undefined;
  let anlaufweg=Infinity, seitLandung=Infinity;
  const boden=(_x:number,z:number)=>kante && z < -anlaufweg-1.6 ? -kante : 0;
  const landung=neueLandung();
  gruppe.position.set(0,0,0); gruppe.rotation.y=0; neigung.rotation.set(0,0,0); figur.position.y=0;
  const mixer = new T.AnimationMixer(figur);
  const bank = (n:string)=>mixer.clipAction(video.find(c=>c.name===n) ?? clip(n));
  const k = new Kimodoschritt(renntempo), v = { x:0, z:0 };
  const fein = new Koerperfein(figur,RIG_MENSCH,mess[0].tief), tr = new PosenTraegheit(sammleKnochen(figur));
  const sohle = baueSohlenkontakt(figur,true)!;
  const eich = bank(FIGUR.wenden.stand).play(); mixer.update(0); fein.eicheHuefte(); eich.stop();
  const stand = new Kimodostand(figur,mixer,clip(STANDCLIP),sohle.knoechelhoehe);
  if (rechtsBelastet) for(let n=0;n<15*60;n++) stand.schritt(dt,true,0);
  const sprung = new Kimodosprung(figur,sohle,clips), luft = neueLuft();
  const last = new Kimodowaffe(figur), wechsel = new Kimodowechsel(figur);
  const fuehrung=waffe && anlauf && !springen?new Kimodofuehrung(figur):undefined;
  const haende = ['l','r'].map(s=>new Handschwung(kn('hand_'+s),FIGUR.nachschwung.hand));
  const s = neuerKaempfer('Test',waffe==='axt'?KIMODO_SPIELERIN:SPIELERIN,0,0), welt = {spielerin:s,gegner:[],ziel:null};
  const halter = new T.Group();
  if (modell) halter.add(modell);
  legeAnHeldHand(halter); kn('hand_r').add(halter);
  const griff = waffe && baueGriff(figur,halter,waffe,'w-waldlaeufer-fein+mass');
  if (waffe) { assert.ok(griff); ruesteAus(s,waffe); }
  let a:T.AnimationAction|undefined, art:Bewegungsart='stand', vy=0, phase=0;
  let vorher:T.Vector3[]=[];
  const reihe = [];
  // Ohne Sprung und ohne Waffe endet der freie Vergleich vor dem Block.
  const ende=waffe ? 180 : springen ? 165 : 0;
  for(let i=-anlauf-45;i<ende;i++) {
    fuehrung?.loese(); sprung.loese(); wechsel.loese(); griff?.loese();
    if (!springen && waffe && i===0) { assert.ok(setzeBlockAn(s)); assert.equal(s.phase,'block'); assert.equal(s.zeit,0); }
    if (!springen && waffe && i===32) loeseBlock(s);
    if (!springen && waffe && i===65 && (leicht || waffe==='klinge')) assert.ok(setzeSchlagAn(s,leicht?gefuehrteWaffe(s,waffe).schlag:WAFFEN.klinge.schwer));
    if (waffe) simuliere(welt,dt);
    if (!i) anlaufweg=-gruppe.position.z;
    const anlaufTempo = Math.abs(v.z);
    const frei = s.phase==='bereit', ab = springen && kimodoAbdruck(luft,dt,i===0,!luft.inLuft,anlaufTempo);
    const soll = i>=-anlauf && i<(springen ? 48 : 0) && anlauf ? anlauf>200 ? renntempo : GEHEN : 0;
    const bahn = frei && !ab && !luft.inLuft && !!(soll || v.z);
    if (bahn) k.lenke(v,0,-soll,dt,false,false);
    else v.z=-soll;
    gruppe.position.z+=v.z*dt;
    const tempo=Math.abs(v.z);
    const grund=boden(0,gruppe.position.z);
    seitLandung+=dt;
    if (ab) vy=BEWEGUNG.sprung.kimodo;
    if (ab || luft.inLuft) {
      const vor=vy; vy-=SCHWERKRAFT*dt;
      gruppe.position.y=Math.max(grund,gruppe.position.y+sprungweg(vor,vy,dt));
      if (gruppe.position.y===grund) {
        meldeLandung(landung,fallhoeheAus(-vy),BEWEGUNG.fall.schadlosBis,false,FIGUR.landung);
        seitLandung=0;
      }
    }
    meldeLuft(luft,gruppe.position.y>grund,ab,dt);
    const lande=landung.art && !tempo ? bank(landeClip(landung.art,FIGUR.landung)) : undefined;
    const abfangen=lande && landungLaeuft(seitLandung,lande.getClip().duration,false,FIGUR.landung) ? lande : undefined;
    const ballen=luft.inLuft ? 0 : sprung.landeballen;
    if (!bahn && ballen && tempo) k.folgeWeg(dt,0);
    const probe=k.pose(bank,bahn || !!(ballen && tempo),tempo,0,bahn && !soll,phase,sprint,stand,dt,ballen);
    const bild=luftBild(luft,clip(FIGUR.sprung.clipAb).duration,FIGUR.sprung);
    const halt=stand.schritt(dt,frei && !probe && !bild && !abfangen,k.sprintAnteil,1,!!waffe);
    if (halt) k.merkeStand(stand.zeit);
    const neu:Bewegungsart = bild?'luft':abfangen?'landung':probe?'gang':halt?'stand':s.phase==='block'?'block':'hieb';
    const ziel = probe ?? halt ?? abfangen ?? bank(bild ? luftClip(bild,FIGUR.sprung) : neu==='block' ? deckung : s.schlag.clip!);
    const holz:boolean=neu==='hieb' && ziel.getClip().name.startsWith('Auf_Axt_');
    if (a!==ziel) {
      const dauer=holz?axtblende(s.schlag.vorlauf):uebergangsDauer(art,neu,FIGUR.uebergang);
      tr.wechsel(kimodoDauer(art,neu,dauer,!!probe)); if (a?.getClip().name==='Kim_Lauf' && ziel.getClip().name.startsWith('Kim_Auslauf')) tr.insAuslauf();
      if (!probe && a?.getClip().name.startsWith('Kim_Antritt'))
        tr.ausAntritt(neu==='luft' && luft.absprung ? anlaufTempo : undefined);
      mixer.stopAllAction(); a=ziel.reset().play();
      if (abfangen || neu==='block' || bild==='ab') { a.setLoop(T.LoopOnce,1); a.clampWhenFinished=true; }
    }
    art=neu;
    const erholung=!leicht && s.phase==='erholung' ? s.zeit : undefined;
    if (probe || halt) {
      a.timeScale=0; a.time=probe ? Math.min(k.zeit,a.getClip().duration-1e-7) : stand.zeit;
      a.weight=k.clip==='Kim_Lauf'?1-k.sprintAnteil:1;
      if (probe) phase=(phase+gangStufen(tempo,gaenge,g).rate*dt)%1;
      if (k.clip==='Kim_Lauf') {
        const schnell = bank('Kim_Sprint').play();
        schnell.timeScale=0; schnell.time=a.time; schnell.weight=k.sprintAnteil;
      }
    } else if (s.phase==='vorlauf'||s.phase==='aktiv'||s.phase==='erholung') {
      a.timeScale=0;
      a.time=hiebClipzeit(s.phase,s.zeit,s.schlag,{...s.schlag.hieb!,...anschluss.get(s.schlag.clip!),
        dauer:a.getClip().duration},false,KOMBO_AB);
      if (!leicht) {
        const anteil=last.auslauf(erholung??0);
        a.weight=1-anteil; stand.bereit.play().weight=anteil;
        stand.bereit.timeScale=0; stand.bereit.time=stand.zeit;
      }
    } else a.timeScale=art==='block'?2:1;
    mixer.update(dt); tr.nachMixer(dt);
    if (halt) sohle.liesSchritt();
    const e={ kimodo:probe?k:undefined,knoechelhoehe:probe?sohle.knoechelhoehe:undefined,
      standAtem:halt?stand.hub:undefined,gier:probe?k.blick:0, tempo,rennen:renntempo,sanfteBahn:bahn && !!probe,
      straff:frei?0:art==='block'?.5:1,fokus:null,steht:!!halt,standAbstand:halt?0:undefined,hoeheAn:boden,
      fuesse:true,halten:!bild,hang:frei,staerke:1,weite:probe?k.weite:1 };
    const lage=fein.schritt(dt,e);
    gruppe.rotation.y=lage.huefte; neigung.rotation.set(lage.nicken,0,lage.rollen);
    fein.knochen(dt,e);
    if(halt) sohle.setze(boden,dt,true,false,FIGUR.fuss.hang.becken); else sohle.loeseStand();
    for(const hand of haende) hand.schritt(dt,FIGUR.kimodo.lauf.haltung.hand,true);
    sprung.schritt(dt,luft,tempo,lage.huefte,frei && !abfangen,boden);
    if(probe) fuehrung?.lies(false,true);
    last.schritt(dt,frei || erholung!==undefined ? waffe:undefined,halter,lage.huefte,!!probe,boden,erholung,k.sprintAnteil,false,fuehrung?tempo:0,k.clip??'');
    tr.ende();
    if (!holz && waffe==='axt' && !(probe && fuehrung)) gleiteAmStiel(halter,kn('hand_r'),kn('hand_l'),.58,GREIFT);
    let links=griff?.schritt(!!(probe && fuehrung),holz,holz ? schlagebene(a.getClip().name,a.time):undefined);
    wechsel.schritt(dt,art,waffe,s.phase==='aktiv',bahn && !soll,!!sprung.landeballen,holz && axtblende(s.schlag.vorlauf));
    sprung.ausgleich();
    if(i<=60) tragen?.bild(i < -2 ? '' : anlauf?'Laufsprung':'Standsprung',i,probe?tempo:0,boden);
    if(phasenprobe && i>=-1) phasenbild(i===-1);
    if (!phasenprobe && !waffe && i>=-1 && !kante) bild12(i<0?'Vorlauf':luft.inLuft?
      anlauf?'Laufsprung':'Standsprung':luft.einfedern!==undefined?'Einfedern':'Nach Landung',i===-1);
    const p=ort9('pelvis'), rel=knoten.map(n=>ort9(n).sub(p));
    const weg=rel.map((v,j)=>v.distanceTo(vorher[j]??v));
    vorher=rel;
    // Erst die freie Spur sichern, dann wie in SpielerFigur am
    // fertigen Griff messen, einschließlich der Neigung der Waffe.
    if(probe && griff && fuehrung) {
      links=fuehrung.schritt(griff,waffe,true,lage.huefte,last.armschwung,links??0,dt,true,false,0,false);
      fuehrung.rechts.merke();
    }
    const kopf=ort9('Head');
    const richtung=new T.Vector3(0,-1,0).applyQuaternion(halter.getWorldQuaternion(new T.Quaternion()));
    const spitze=halter.localToWorld(new T.Vector3(0,waffe==='speer'?-1.81:waffe==='axt'?-.35:-.765,0));
    const lauf=!!probe && tempo>=(anlauf>200?renntempo:GEHEN)-1e-6;
    const tief=waffe && (lauf || halt) ? new T.Box3().setFromObject(halter,true).min.y : Infinity;
    // Dasselbe Massenmodell wie in der Standprobe, hier nach den
    // letzten Korrekturen und mit dem tatsächlichen Weg in der Welt.
    let lot=p.y*.25+ort9('neck_01').y*.25+ort9('Head').y*.08;
    for (const j of [0,1]) lot+=.015*rel[14+j].y+.025*rel[6+j].y+.01*rel[j].y+
      .05*rel[12+j].y+.0725*rel[4+j].y+.03*rel[2+j].y+.0075*rel[10+j].y+.21*p.y;
    reihe.push({i,zeit:k.zeit,clip:k.clip,art,rel,p,lot,weg,phase:s.phase,erholung,richtung,spitze,kopf,tief,lauf,links,
      landeart:landung.art,ballen:sprung.landeballen,kontakt:k.kontakt,sohle:springen && (!phasenprobe || i>=-1 && i<=50)?spalt(boden):[],hoehe:gruppe.position.y,
      dreh:springen ? gelenke11.map(n=>kn(n).quaternion.clone()) : []});
  }
  tragen?.loese();
  wechsel.loese(); griff?.weg(); kn('hand_r').remove(halter); mixer.stopAllAction();
  return reihe;
};
type Folge9 = ReturnType<typeof folge9>;
const spanne9 = (reihe:Folge9,j:number)=>Math.max(...reihe.map(a=>Math.max(...reihe.map(b=>a.rel[j].distanceTo(b.rel[j])))));
function grenze9(reihe:Folge9) {
  const max=reihe.reduce((a,b)=>Math.max(...a.weg)>Math.max(...b.weg)?a:b);
  const wert=Math.max(...max.weg);
  console.log('Größter Schritt cm',runde(wert*100),max.i,knoten[max.weg.indexOf(wert)]);
  assert.ok(wert<=.120001);
}
// Runde 11 · Ein Tastendruck überlebt die Standvorbereitung. Ein zweiter
// verschiebt den Zeitpunkt nicht und ergibt keinen zweiten Impuls.
for (const hz of [24,30,60,120]) {
  const l = neueLuft(), impulse:number[]=[];
  for (let i=0;i<hz;i++) if (kimodoAbdruck(l,1/hz,i===0 || i===2,true,0)) impulse.push(i/hz);
  assert.deepEqual(impulse,[Math.floor(.1*hz)/hz]);
  assert.ok(kimodoAbdruck(l,1/hz,true,true,1.2));
  assert.ok(!kimodoAbdruck(l,1/hz,true,true,0));
  assert.ok(!kimodoAbdruck(l,1/hz,false,false,0) && l.einfedern===undefined);
}

const knie11=(b:Folge9[number],j:number)=>b.rel[12+j].clone().sub(b.rel[4+j])
  .angleTo(b.rel[2+j].clone().sub(b.rel[4+j]))/GRAD;
const spalt11=(b:Folge9[number])=>Math.min(...b.sohle);
function vergleich11(aufnahme:typeof FIGUR.kimodo.sprung.stand, flug:Folge9, impuls:number, spiegel:boolean, grenze?:(k:string,wert:number,max:number)=>void) {
  // Unabhängig vom Abspieler direkt aus der GLB lesen. Am Anfang
  // kann die Grenze von 12 cm noch einen Teil der Blende halten.
  const spuren=gelenke11.map(n=>{
    const name=spiegel?n.replace(/_([lr])$/,(_,s)=>s==='l'?'_r':'_l'):n;
    return clip(aufnahme.clip).tracks.find(t=>t.name===name+'.quaternion')!.InterpolantFactoryMethodLinear(new Float32Array(4));
  });
  const fehler=flug.map(b=>b.dreh.map((q,i)=>{
    const zeit=aufnahme.ab+((b.i-impuls+1)*dt-aufnahme.druck)*aufnahme.rate;
    const v=new T.Quaternion().fromArray(spuren[i].evaluate(zeit)).normalize();
    return q.angleTo(spiegel?spiegle(v):v)/GRAD;
  }));
  grenze?.('CMU ab Bild 5 °',Math.max(...fehler.slice(4).flat()),.01);
  grenze?.('CMU Mittel °',mittel(fehler.flat()),.5);
  assert.ok(Math.max(...fehler.slice(4).flat())<.01 && mittel(fehler.flat())<.5);
  return [runde(mittel(fehler.flat())),runde(Math.max(...fehler.flat()))];
}

// Je Doppelschritt bei 60 Hz jedes zweite Tastenbild. Die Winkel und
// Ellbogen am selben Skelett wie in der Netzprobe, ohne deren Rasterung.
const arme18=['upperarm_l','upperarm_r','lowerarm_l','lowerarm_r'].map(kn);
const rueckschwung:{elle:number;hinten:number;ab:number}[]=[];
let winkel18:typeof bericht12[string]={};
function phasenbild(anfang:boolean) {
  erweitere(winkel18,winkel12(anfang));
  if(anfang) return;
  const [l,r,el,er]=arme18.map(k=>gruppe.worldToLocal(k.getWorldPosition(new T.Vector3())));
  const mitte=l.clone().lerp(r,.5), halb=l.distanceTo(r)/2;
  for(const [j,e] of [el,er].entries()) {
    const arm=e.clone().sub(j?r:l);
    rueckschwung.push({elle:(j?1:-1)*(e.x-mitte.x)/halb,hinten:(e.z-mitte.z)/halb,ab:Math.abs(Math.asin(arm.x/arm.length())/GRAD)});
  }
}
function pruefePhasen() {
  const fehler:string[]=[];
  for(const ziel of [GEHEN,RENNEN]) for(const art of ['Sprung','Wende','Halt']) {
    const schnell=ziel>GEHEN, renntempo=schnell?ziel:RENNEN;
    const dauer=schnell
      ? 77/120*(3.9865084/ziel)**(1/3) : laufclip.duration/2;
    const start=schnell?art==='Sprung'?220:200:art==='Wende'?100:120;
    const name=(schnell?'Sprint '+ziel+' ':'Lauf ')+art;
    const spitzen:Record<string,{wert:number;bild:number;grenze:number}>={};
    const stuetzen=new Set<number>();
    for(let i=0;i<Math.round(dauer/dt);i+=2) {
      const bild=start+i;
      const grenze=(k:string,wert:number,max:number,vergleich:'>'|'>='|'<'|'<='='<=')=>{
        const min=vergleich==='>' || vergleich==='>=';
        assert.ok(Number.isFinite(wert),k);
        if(!spitzen[k] || (min?wert<spitzen[k].wert:wert>spitzen[k].wert)) spitzen[k]={wert,bild,grenze:max};
        const streng=vergleich==='>' || vergleich==='<';
        if(vergleich==='<=') offen.hoechstens(name+' '+k,wert,max);
        else if((min?wert<max:wert>max) || streng && wert===max) fehler.push(name+' '+bild+' '+k+' '+wert+' Grenze '+max);
      };
      winkel18={}; rueckschwung.length=0;
      if(art==='Sprung') {
        const folge=folge9(bild,undefined,undefined,undefined,false,true,0,false,true,renntempo);
        const luft=folge.filter(b=>b.art==='luft');
        assert.equal(luft[0].i,0);
        const ab=luft.reduce((ab,b,i)=>i<20 && spalt11(b)<=.001?i:ab,-1);
        const auf=luft.findIndex((b,i)=>i>=20 && spalt11(b)<=.001);
        assert.ok(ab>=1 && auf>ab);
        const frei=luft.slice(ab+1,auf);
        const j=luft[0].ballen===2 ? 0 : 1;
        const druck=luft.slice(0,ab+1), fangen=folge.filter(b=>b.i>=auf && b.i<auf+12);
        const vorher=folge.find(b=>b.i===-1)!, landung=folge.find(b=>b.i===39)!;
        stuetzen.add(vorher.kontakt);
        assert.ok(luft[0].ballen && landung.art==='gang');
        grenze('Abdruckseite mm',1000*(vorher.sohle[j]-vorher.sohle[1-j]),0,'>');
        grenze('Schwungknie vorn cm',100*(luft[18].rel[5-j].z-luft[18].rel[4+j].z),15,'>');
        grenze('Stützfuß mm',1000*landung.sohle[j],2,'<');
        grenze('Schwungfuß mm',1000*landung.sohle[1-j],25,'>');
        grenze('Bodenfreiheit mm',1000*Math.min(...frei.map(spalt11)),1,'>');
        const knie=knie11(frei[0],1-j);
        grenze('Abdruck °',knie,140,'>');
        grenze('Streckung °',knie-Math.min(...druck.map(b=>knie11(b,1-j))),15,'>');
        grenze('Abfangen °',knie11(fangen[0],j)-Math.min(...fangen.map(b=>knie11(b,j))),15,'>');
        grenze('Tiefe cm',100*(vorher.p.y-Math.min(...druck.map(b=>b.p.y))),1,'>');
        grenze('Flug min',frei.length,27,'>=');
        grenze('Flug max',frei.length,33);
        grenze('Lot m/s²',Math.max(...frei.slice(1,-1).map((b,i)=>Math.abs((frei[i+2].lot-2*b.lot+frei[i].lot)/dt**2+9.81))),.01,'<');
        vergleich11(FIGUR.kimodo.sprung.lauf,frei,0,!!j,grenze);
        grenze('Landung mm',1000*Math.max(...fangen.slice(0,6).map(b=>Math.abs(spalt11(b)))),2,'<');
        grenze('Vorfuß cm',100*(fangen[0].rel[2+j].y-fangen[0].rel[10+j].y),8.5,'>');
        const kniewinkel=frei.map(b=>knie11(b,j));
        grenze('Kniehub °',Math.max(...kniewinkel)-Math.min(...kniewinkel),8,'>');
        assert.equal(luft.length,39);
        grenze('Scheitel mm',1000*Math.abs(Math.max(...luft.map(b=>b.hoehe))-.522),2,'<');
        grenze('Glied cm',100*Math.max(...folge.filter(b=>b.i>=0).flatMap(b=>b.weg)),12.0001);
        grenze('Hand cm',Math.min(...[0,1].map(j=>runde(spanne9(luft,j)*100))),35,'>');
        grenze('Fuß cm',Math.min(...[2,3].map(j=>runde(spanne9(luft,j)*100))),15,'>');
      } else {
        const wende=art==='Wende';
        // Die Bremszeit wächst um die Tempodifferenz geteilt durch den Bremsbetrag.
        const mehr=Math.ceil((ziel-GEHEN)*60/BEWEGUNG.laufen.kimodo.bremsen);
        const winkel:Record<string,number>[]|undefined=!wende && ziel===BEWEGUNG.laufen.rennen.kimodo ? [] : undefined;
        const {bilder:b}=antritt(0,ziel,bild+(wende?180+mehr:0),false,wende?bild:Infinity,false,false,bild,renntempo,winkel);
        if (winkel) grenze('Gelenke °/Bild²',spruenge21('',winkel.slice(bild-2)).spitze,6);
        stuetzen.add(b[bild-1].kontakt);
        assert.ok(b[bild].tempo<b[bild-1].tempo);
        if(wende) {
          const ende=bild+140+mehr;
          assert.ok(b.slice(bild,ende).some(t=>t.clip==='Kim_Links' || t.clip==='Kim_Rechts'));
          assert.ok(b[ende-1].p.z>b[ende-2].p.z);
        } else assert.ok(!b.at(-1)!.tempo && !b.at(-1)!.clip);
        const w=kontaktwerte(b,bild,wende?bild+140+mehr:undefined);
        grenze('Kontakt cm',w.sprung,2.5);
        grenze('p90 cm/s',w.p90,12,'<');
        grenze('Wechsel',w.wechsel,4,'>=');
        let weg=0,delta=0;
        for(const t of b.slice(bild)) for(const j of [0,1,6,7]) {
          const alt=b[t.i-1].rel[j];
          weg=Math.max(weg,t.rel[j].distanceTo(alt)*100);
          delta=Math.max(delta,100*t.rel[j].clone().addScaledVector(alt,-2).add(b[t.i-2].rel[j]).length());
        }
        grenze('Arm cm',weg,10.045);
        grenze('Arm cm/Bild²',delta,3.901);
        grenze('Abspreizung °',Math.max(...rueckschwung.map(b=>b.ab)),22);
      }
      const w=beide(winkel18);
      // Wie pruefeGelenke mit 0,001° Rundung für die Float32-Spuren.
      for (const [k,[min,max]] of Object.entries(gelenkgrenzen(name))) {
        if(min===-max) grenze(k,Math.max(...w[k].map(Math.abs)),max+.001);
        else {
          grenze(k+' min',w[k][0],min-.001,'>=');
          grenze(k+' max',w[k][1],max+.001);
        }
      }
    }
    // Beide Ballen und die Flugphase vor der Taste wirklich erreicht.
    assert.ok([0,2,8].every(bit=>[...stuetzen].some(k=>(k&10)===bit)),name+' '+[...stuetzen]);
    console.log(name,'Wert@Tastenbild/Grenze',Object.entries(spitzen).map(([k,s])=>k+' '+s.wert.toFixed(5)+'@'+s.bild+'/'+s.grenze).join('  '));
  }
  assert.deepEqual(fehler,[]);
}
pruefePhasen();

function spruenge21(name:string,reihe:Record<string,number>[]) {
  const richtung=Math.sign(mittel(reihe.map(b=>b.richtung)));
  const werte=Object.keys(reihe[0]).filter(k=>k!=='richtung').map(k=>{
    const x:number[]=[];
    for(const b of reihe) {
      const alt=x.at(-1)??0;
      const grad=/^(Hüfte|Schulter) /.test(k) ? b[k]*richtung : b[k];
      x.push(grad-360*Math.round((grad-alt)/360));
    }
    const s=x.slice(4).map((v,i)=>Math.abs(v-x[i+3]-x[i+1]+x[i])/3);
    const max=Math.max(...s);
    return {k,von:quantil(x,.02),bis:quantil(x,.98),p90:quantil(s,.9),max,bild:s.indexOf(max)+2};
  });
  const schnitt=mittel(werte.map(w=>w.p90)), spitze=Math.max(...werte.map(w=>w.max));
  if(name) console.log(name,schnitt,spitze,werte.map(w=>w.k+' '+[w.von,w.bis,w.p90,w.max].map(x=>x.toFixed(2)).join(' ')+' @'+w.bild).join('\n'));
  return {schnitt,spitze};
}
if (process.env.CMU) {
  const {BVHLoader}=await import('three/addons/loaders/BVHLoader.js');
  const namen:Record<string,string>={pelvis:'Hips',neck_01:'Neck'};
  for(const [j,s] of ['l','r'].entries())
    ['thigh','calf','foot','ball','upperarm','lowerarm','hand'].forEach((n,i)=>{
      namen[n+'_'+s]=['Left','Right'][j]+['UpLeg','Leg','Foot','ToeBase','Arm','ForeArm','Hand'][i];
    });
  for (const id of ['16_46','127_05']) {
    const {clip,skeleton}=new BVHLoader().parse(readFileSync('.cache/referenz/cmu-lauf/'+id+'.bvh','utf8'));
    const knoten=Object.fromEntries(skeleton.bones.map(b=>[b.name,b]));
    const folge=[];
    for(let i=2;i<clip.tracks[0].times.length;i+=2) {
      for (const t of clip.tracks) {
        const [b,k]=t.name.split('.');
        knoten[b][k as 'position'|'quaternion'].fromArray(t.values,i*t.getValueSize());
      }
      knoten.Hips.updateMatrixWorld(true);
      folge.push(gelenkbild(n=>new T.Vector3().setFromMatrixPosition(knoten[namen[n]].matrixWorld)));
    }
    spruenge21(id,folge);
  }
}

// Wie ku-halt-s, W und Shift von 0,4 bis 2,6 s. Das Fenster beginnt
// zwei Bilder vor dem Loslassen für die zentrierte zweite Differenz.
{
  const tempo=BEWEGUNG.laufen.rennen.kimodo;
  const lauf=150;
  const wechsel=antritt(0,tempo,300,false,Infinity,false,false,Infinity,tempo,undefined,lauf).bilder;
  assert.ok(Math.abs(wechsel[lauf-1].tempo-GEHEN)<1e-6);
  assert.ok(Math.abs(wechsel[299].tempo-tempo)<1e-6);
  // Je ununterbrochener Auflage den ganzen zurückgelegten Weg
  // aufsummieren. Auch Rückrutschen zählt, ebenso der Auslauf.
  let rutschen=0;
  for(const j of [0,1]) {
    const bit=2<<(2*j);
    let weg=0;
    for(const t of wechsel) {
      weg=t.kontakt & (wechsel[t.i-1]?.kontakt??10) & bit ? weg+t.speed[j]*dt : 0;
      rutschen=Math.max(rutschen,weg);
    }
  }
  const sohle=Math.min(...wechsel.map(t=>t.sohle));
  console.log('Stand → Lauf → Sprint → Halt, Rutschen und tiefste Sohle in mm',1000*rutschen,1000*sohle,wechsel.find(t=>t.sohle===sohle)?.i);
  assert.ok(rutschen<=.02 && sohle>=0);
  const anzug=kontaktwerte(wechsel,lauf,300);
  console.log('Lauf → Sprint',anzug);
  assert.ok(anzug.sprung<=2.5 && anzug.wechsel>=4);
  for (const filmweg of [false,true]) for (const los of [132,300]) {
    const winkel:Record<string,number>[]=[];
    const {bilder}=antritt(0,tempo,los,false,Infinity,filmweg,false,Infinity,tempo,winkel);
    const kontakt=kontaktwerte(bilder,los);
    assert.ok(kontakt.sprung<=2.5 && kontakt.wechsel>=4);
    if(los===132) {
      const halt=spruenge21(filmweg?'Halt Filmweg':'Halt Ebene',winkel.slice(los-2));
      offen.hoechstens('Halt aus dem Sprint, '+(filmweg?'Filmweg':'Ebene')+', Gelenkruck Spitze °/Bild²',halt.spitze,6);
    } else {
      assert.ok(bilder.slice(150,los).every(t=>Math.abs(t.tempo-tempo)<1e-6));
      console.log('Sprintkontakt',kontaktwerte(bilder,150,los));
      const lauf=spruenge21(filmweg?'Sprint Filmweg':'Sprint Ebene',winkel.slice(150,los));
      offen.hoechstens('Sprint, '+(filmweg?'Filmweg':'Ebene')+', Gelenkruck Mittel °/Bild²',lauf.schnitt,1.8);
      offen.hoechstens('Sprint, '+(filmweg?'Filmweg':'Ebene')+', Gelenkruck Spitze °/Bild²',lauf.spitze,5);
    }
  }
}


// Beide Startfüße vor dem langsamen Sprung. Die bisherigen Grenzen
// für die Handwege bleiben auch in der Einblendung verbindlich.
// Befunde sammeln, damit jede Netzprobe im selben Lauf ausgewertet wird.
const abweichungen:string[]=[];
for (const anlauf of [0,20,72,120,139,220]) for(const rechts of anlauf===20 ? [false,true] : [false]) {
  const reihe=folge9(anlauf,undefined,undefined,undefined,false,true,0,rechts), flug=reihe.filter(b=>b.art==='luft');
  const impuls=flug[0].i, w=FIGUR.kimodo.sprung;
  const quelle=anlauf===0?w.stand:anlauf===20?w.langsam:w.lauf;
  assert.equal(impuls,anlauf?0:6);
  assert.equal(flug.length,39);
  assert.ok(Math.abs(Math.max(...flug.map(b=>b.hoehe))-.522)<.002);
  const landung=reihe.find(b=>b.i===impuls+39)!, vorher=reihe.find(b=>b.i===-1)!;
  // Die zusammenhängende Flugphase um den Scheitel zählt. Ein
  // Sprint kann bereits vor dem Einfedern einen Flugschritt haben.
  const ab=flug.reduce((ab,b,i)=>i<20 && spalt11(b)<=.001?i:ab,-1);
  const auf=flug.findIndex((b,i)=>i>=20 && spalt11(b)<=.001);
  assert.ok(ab>=1 && auf>ab,'Bodenkontakt vor und nach dem Flug');
  const frei=flug.slice(ab+1,auf), bodenphase=reihe.filter(b=>b.i>=0 && b.i<=flug[ab].i);
  const fangen=reihe.filter(b=>b.i>=flug[auf].i && b.i<=flug[auf].i+11);
  assert.ok(frei.length>=27 && frei.length<=33 && frei.every(b=>spalt11(b)>.001));
  assert.ok(fangen.slice(0,6).every(b=>Math.abs(spalt11(b))<.002));
  const tiefe=vorher.p.y-Math.min(...bodenphase.map(b=>b.p.y));
  const lauf=quelle===w.lauf, j=flug[0].ballen===2 ? 0 : 1, schub=lauf?1-j:j;
  const knie=[Math.min(...bodenphase.map(b=>knie11(b,schub))),knie11(frei[0],schub),
    knie11(fangen[0],j),Math.min(...fangen.map(b=>knie11(b,j)))];
  const wege=[0,1,2,3].map(j=>runde(spanne9(flug,j)*100));
  const abstand=vergleich11(quelle,frei,impuls,flug[0].ballen===8);
  console.log('Sprung',anlauf,quelle.clip,'Tiefe cm',runde(100*tiefe),'Luftbilder',frei.length,
    'Sohle cm',runde(100*Math.max(...frei.map(spalt11))),'Knie °',knie.map(runde),
    'Hände und Füße cm',wege,'Abstand ° Mittel/Max',abstand);
  assert.ok(tiefe>.01 && knie[1]>140 && knie[1]-knie[0]>15 && knie[2]-knie[3]>15);
  assert.ok(fangen[0].rel[10+j].y < fangen[0].rel[2+j].y-.085,'Vorfuß zuerst');
  assert.ok(Math.max(...frei.map(b=>knie11(b,j)))-Math.min(...frei.map(b=>knie11(b,j)))>8);
  const umfang=anlauf ? wege[0]>35 && wege[1]>35 && wege[2]>15 && wege[3]>15 :
    wege.every(v=>v>10 && v<20);
  if(!umfang) abweichungen.push('Bewegungsumfang der CMU-Aufnahme nach '+anlauf+' Bildern, rechts belastet '+rechts+', Hände und Füße in cm '+wege.join(', '));
  for (let i=1;i<frei.length-1;i++) {
    const a=(frei[i+1].lot-2*frei[i].lot+frei[i-1].lot)/dt**2;
    assert.ok(Math.abs(a+9.81)<.01, 'Schwerpunktbeschleunigung '+a);
  }
  if (lauf) {
    assert.ok(flug[0].ballen && vorher.sohle[j]>vorher.sohle[1-j]);
    assert.ok(landung.sohle[j]<.002 && landung.sohle[1-j]>.025 && landung.art==='gang');
    assert.ok(flug[18].rel[4+j].z<flug[18].rel[5-j].z-.15,'Schwungknie vorn');
  } else if (!anlauf) {
    assert.ok(tiefe>=.1 && tiefe<=.2);
    assert.ok(flug.slice(0,5).every(b=>b.sohle.every(h=>Math.abs(h)<.002)));
    assert.ok(frei[1].sohle.every(h=>h>.03) && landung.sohle.every(h=>Math.abs(h)<.002));
    assert.ok(fangen[6].p.y<fangen[0].p.y-.06,'Abfangen in den Knien');
  }
  grenze9(reihe.filter(b=>b.i>=0));
}
// Nach der Kante bleibt der letzte Teil der Streckung in Bewegung.
// Der Spielanker bestimmt den Aufprall und die Landung D458.
for (const kante of [2,6]) {
  const seiten=new Set<number>();
  for (const rechts of [false,true]) {
    const reihe=folge9(120,undefined,undefined,undefined,false,true,kante,rechts);
    const flug=reihe.filter(b=>b.art==='luft'), auf=reihe.find(b=>b.art==='landung')!;
    assert.ok(flug.length>55 && auf.i===flug.length && auf.landeart===(kante===2?'weich':'hart'));
    assert.ok(flug.slice(40,52).every(b=>spalt11(b)>0));
    const j=flug[0].ballen===2 ? 0 : 1;
    seiten.add(j);
    const weg=flug[40].rel[2+j].distanceTo(flug[51].rel[2+j]);
    assert.ok(weg>.001 && weg<.15,'Streckung im Fall '+weg);
    assert.ok(knie11(flug.at(-1)!,j)>140);
    grenze9(reihe.filter(b=>b.i>=0));
  }
  assert.equal(seiten.size,2,'Beide Landebeine an der Kante');
}
// Diese Stufe endet vor der anatomischen Waffenführung. Das
// Verhältnis zur freien Aufnahme prüft kimodotragen am fertigen Rig.
// Hand relativ zum Becken entlang der Laufrichtung. Für jedes
// Spielbild den Aufnahmemixer auf exakt dieselbe Fußphase stellen.
// Keine Spur aus Kim_Lauf oder Kim_Sprint dient als Sollwert.
// Bei 4,2 m/s stammen auch die letzten zwölf Anlaufbilder aus
// Auf_Lauf09, dort noch nach der Phasentabelle des Anlaufs abgetastet.
const anlaufvorlage=laufarme(datei.animations.find(c=>c.name==='Kim_Anlauf')!,laufvorlage,grundhand);
const laeufe=[155,220].map(anlauf=>{
  const schnell=anlauf>200;
  const frei=folge9(anlauf,undefined,undefined,undefined,false,false,0,false,false,BEWEGUNG.laufen.rennen.kimodo).filter(b=>b.lauf);
  const mixer=new T.AnimationMixer(figur);
  const an=mixer.clipAction(anlaufvorlage).play();
  const lauf=mixer.clipAction(laufvorlage).play();
  const arme=new T.AnimationMixer(figur);
  if(schnell) arme.clipAction(sprintarme).play();
  const soll=frei.map(b=>{
    assert.ok(b.clip==='Kim_Anlauf' || b.clip==='Kim_Lauf');
    an.weight=Number(b.clip==='Kim_Anlauf');
    lauf.weight=1-an.weight;
    mixer.setTime(b.zeit);
    if(schnell) arme.setTime(zeit104(b.zeit));
    return ort9('pelvis').z-ort9('hand_l').z;
  });
  arme.stopAllAction();
  mixer.stopAllAction();
  const ist=frei.map(b=>-b.rel[0].z);
  const weg=(reihe:number[])=>Math.max(...reihe)-Math.min(...reihe);
  const spanne=weg(ist),referenz=weg(soll);
  const korrelation=ist.reduce((s,v,j)=>s+(v-mittel(ist))*(soll[j]-mittel(soll)),0)/
    (Math.hypot(...ist.map(x=>x-mittel(ist)))*Math.hypot(...soll.map(x=>x-mittel(soll))));
  console.log(schnell?'09_04/06 mit Armen aus 104_53':'09_04 und 09_06','Hand vor/zurück in cm, Aufnahme, Spiel, Korrelation',100*referenz,100*spanne,korrelation);
  assert.ok(korrelation>.9 && spanne>=.9*referenz && spanne<=1.1*referenz);
  return {anlauf,frei,spanne:spanne9(frei,0),vor:spanne};
});
assert.ok(laeufe[1].vor>=1.6*laeufe[0].vor);
for (const art of ['klinge','axt','speer'] as const) {
  const modell=(await lader.parseAsync(Uint8Array.from(readFileSync('public'+feinePfad(art,0))).buffer,'')).scene;
  const bewaffnet=folge9(120,art,undefined,modell,false,true);
  const luft=bewaffnet.filter(b=>b.art==='luft');
  assert.ok(luft.length===39 && luft.slice(14,32).every(b=>spalt11(b)>.05 && b.spitze.x>b.p.x && b.richtung.z<-.5));
  grenze9(bewaffnet.filter(b=>b.i>=0));
  for (const deckung of art==='klinge' ? ['Klinge_Parade_Tief','Klinge_Parade_Rechts'] :
      [art==='axt'?'Axt_Block':'Speer_Block']) {
    const leicht=folge9(0,art,deckung,modell,true);
    assert.ok(leicht.some(b=>b.phase==='aktiv') && leicht.at(-1)!.art==='stand');
    grenze9(leicht.filter(b=>b.i>=0 && b.phase!=='aktiv'));
  }
  for (const {anlauf,frei,spanne} of laeufe) {
    const reihe=folge9(anlauf,art,{klinge:'Klinge_Block',axt:'Axt_Block',speer:'Speer_Block'}[art],modell,false,false,0,false,false,BEWEGUNG.laufen.rennen.kimodo);
    const lauf=reihe.filter(b=>b.lauf), stand=reihe.filter(b=>b.i>=54 && b.i<65);
    const links=spanne9(lauf,0), rechts=spanne9(lauf,1);
    const fall=art+' '+(anlauf>200?'Sprint':'Lauf');
    assert.ok(lauf.length>=60,fall+' nur '+lauf.length+' Bilder');
    assert.ok(rechts>.12,fall+' rechte Hand '+runde(100*rechts)+' cm');
    // D1463. Dieselbe Fußphase und derselbe Handort relativ zum Becken.
    // Die Toleranz in Metern deckt nur Rundung der Weltmatrizen ab.
    assert.deepEqual(lauf.map(b=>b.i),frei.map(b=>b.i),fall+' Laufbilder');
    for(const [j,b] of lauf.entries()) {
      const fehler=b.rel[0].distanceTo(frei[j].rel[0]);
      assert.ok(fehler<1e-9,fall+' linke Hand Bild '+b.i+' um '+fehler+' m versetzt');
    }
    assert.ok(Math.abs(links-spanne)<1e-9,fall+' linke Handspanne weicht vom freien Arm ab');

    for(const b of lauf) {
      const grad=Math.asin(b.richtung.y)/GRAD;
      assert.ok(b.links===0 && b.tief>.1 && b.richtung.z<0 && Math.abs(b.richtung.x)<Math.sin(3*GRAD),fall+' Laufebene '+b.i);
      assert.ok(art==='klinge'?grad>=0 && grad<=55 && b.spitze.x-b.kopf.x>=.15
        :art==='axt'?Math.abs(grad)<=20:Math.abs(b.richtung.y)<.001,fall+' Neigung '+grad+'° Bild '+b.i);
    }
    assert.ok(stand.every(b=>b.rel[3].z-b.rel[2].z>.15 && b.tief>.1));
    const max=(von:number,bis:number)=>runde(100*Math.max(...reihe.filter(b=>b.i>=von&&b.i<bis).flatMap(b=>b.weg)));
    console.log(art,anlauf,'Hände, Boden, Block an/aus (cm)',runde(100*links),runde(100*rechts),
      runde(100*Math.min(...lauf.map(b=>b.tief))),max(0,32),max(32,65));
    if (art==='klinge') {
      const erholung=reihe.filter(b=>b.erholung!==undefined);
      assert.ok(erholung.length>=29 && erholung.every(b=>b.spitze.y>0 &&
        (b.spitze.z<b.p.z || Math.abs(b.spitze.x-b.p.x)>.35)));
      assert.ok(erholung.at(-1)!.p.y>erholung[0].p.y+.2);
      assert.ok(reihe.filter(b=>b.phase==='aktiv').length>=8);
    }
    grenze9(reihe.filter(b=>b.i>=0 && b.phase!=='aktiv'));
  }
}
for (const [name,b] of Object.entries(bericht12))
  console.log('Gelenke',name,Object.entries(beide(b)).map(([k,r])=>k+' '+r.map(runde).join('…')).join('  '));

for (const name of ['Dauerstand','Stand','Start','Richtungsstart','Abbruch','Kim_Lauf','Sprint','Kim_Auslauf','Kim_AuslaufR','Kim_Links','Kim_Rechts','Rolle','Rollenauslauf','Gang nach Aufstehen','Laufsprung','Standsprung','Nach Landung'])
  assert.ok(bericht12[name],name+' fehlt in der Spielprobe');
for (const [name,b] of Object.entries(bericht12)) pruefeGelenke(name,b);


// Runde 13 · Von Bild zu Bild einschließlich Eintritt und Abbremsen.
// Bei 60 Hz beide Standbeine, beide Wenden, freier Lauf, Sprint und Trab.
// Rückschwung wie ellbogen.py im hintersten Viertel der Verteilung.
type Armbild=ReturnType<typeof aermel>[number] & {name:string;i:number;seite:string};
const armbilder:Armbild[]=[];
let handspitze=0, beschleunigung=0;
for(const b of [antritt(0,RENNEN,200,false,Infinity,false,true),
  antritt(0,GEHEN,280,true,100,false,true), antritt(0,GEHEN,280,false,100,false,true),
  antritt(0,GEHEN,280,false,Infinity,false,true),antritt(0,.65*GEHEN,190,false,Infinity,false,true)]) {
  for(const [i,t] of b.bilder.entries()) for(const j of [0,1,6,7]) {
    const alt=i?b.bilder[i-1]:b.start;
    handspitze=Math.max(handspitze,t.rel[j].distanceTo(alt.rel[j])*100);
    if(i) {
      const davor=i>1?b.bilder[i-2]:b.start;
      beschleunigung=Math.max(beschleunigung,100*t.rel[j].clone().addScaledVector(alt.rel[j],-2).add(davor.rel[j]).length());
    }
  }
}
console.log('Arme cm/Bild, cm/Bild²',handspitze,beschleunigung);
// Maxima der ersten beiden Folgen vor Runde 13, aufgerundet. Für alle fünf einhalten.
assert.ok(handspitze<=10.045);
offen.hoechstens('Arme, Ruck cm/Bild²',beschleunigung,3.901);
for(const name of new Set(armbilder.map(b=>b.name))) {
  const reihe=armbilder.filter(b=>b.name===name);
  const aussen=quantil(reihe.map(b=>b.hinten),.75);
  const hinten=reihe.filter(b=>b.hinten>=aussen);
  const elle=hinten.map(b=>b.elle);
  const rand=(n:'tiefe'|'gurt')=>[0,1,2].map(j=>{
    const b=reihe.reduce((a,b)=>a[n][j]>b[n][j]?a:b);
    return runde(b[n][j])+'@'+b.i+b.seite;
  });
  const ab=Math.max(...reihe.map(b=>Math.abs(b.ab)));
  const sicht=reihe.map(b=>100*b.sicht);
  console.log('Ärmel',name,'Abspreizung °',runde(ab),'Ellbogen min/median/max',
    [Math.min(...elle),quantil(elle,.5),Math.max(...elle)].map(runde),
    'frei % min/mittel/Rückschwung',runde(Math.min(...sicht)),runde(mittel(sicht)),runde(100*mittel(hinten.map(b=>b.sicht))),
    'Oberarm, Unterarm, Hand cm@Bild',rand('tiefe'),'Gürtel links/rechts, Klinge',rand('gurt'));
  assert.ok(ab<=22 && sicht.every(v=>v>=0 && v<=100));
  // Vor Runde 13 waren im Rückschwung von Kim_Lauf 16,7 % frei.
  // Die 1-cm-Vorgabe separat ausweisen. Keine der drei Spitzen darf
  // über die alten Messwerte aus den fünf Folgen steigen.
  if(name==='Kim_Lauf') assert.ok(mittel(hinten.map(b=>b.sicht))>.167);
  const vorher=[8.19,7.02,7.14];
  vorher.forEach((grenze,i)=>offen.hoechstens(name+' '+['Oberarm','Unterarm','Hand'][i]+' in der Jacke cm',Math.max(...reihe.map(b=>b.tiefe[i])),grenze));
  const fehlt=reihe.filter(b=>b.tiefe.some(d=>d>1) || b.gurt.some(d=>d>0));
  if(fehlt.length)
    console.log('Rest je Arm und Bild',name,'Eindringen',fehlt.length,'von',reihe.length);
}

// Runde 15. Abstände bei +2 cm gekappt, negative Tiefen aus
// Materialpunkten geschätzt. Den Bodentest über die ganze Klinge führen.
for (const name of ['Stand','Gang','Lauf','Sprint','Start','Halt','Wende','Standsprung','Laufsprung'])
  assert.ok(tragbilder.some(b=>b.name===name),'Tragprobe fehlt '+name);
for (const teil of ['klinge','schale','scheide','tasche','speer','axt','brenner']) {
  if (teil==='klinge' || teil==='scheide') {
    const luft=Math.min(...tragbilder.map(b=>b.werte[teil].wade!));
    console.log('Tragprobe',teil,'Wade und Kniekehle cm',runde(100*luft));
    assert.ok(luft>0,teil+' berührt Wade oder Kniekehle');
  }
  // Die Schale ist am Griff verschraubt und hat keinen eigenen Gurt.
  // Für die Rückenlasten den Spalt mitprotokollieren. Die Vorgabe für
  // Aufliegen und Nachschwung gilt an den beiden neuen Gürtelsitzen.
  if (teil!=='schale') {
    const abstand=(b:typeof tragbilder[number])=>Math.max(...b.werte[teil].spalt);
    assert.ok(tragbilder.every(b=>Number.isFinite(abstand(b))));
    const weit=tragbilder.reduce((a,b)=>abstand(a)>abstand(b)?a:b);
    const stand=tragbilder.filter(b=>b.name==='Stand');
    console.log('Tragespalt',teil,'cm im Stand',stand[0].werte[teil].spalt.map((_,j)=>
      runde(100*Math.max(...stand.map(b=>b.werte[teil].spalt[j])))),
      'höchstens',runde(100*abstand(weit)),weit.name,weit.i);
    if (['klinge','scheide','tasche'].includes(teil)) {
      const fehlt=tragbilder.filter(b=>abstand(b)>(b.name==='Stand'?.01:.03));
      offen.hoechstens(teil+' Spalt zu weit, Bilder',fehlt.length,0);
      for (const im of [true,false]) offen.hoechstens(teil+' Spalt '+(im?'im Stand':'in Bewegung')+' cm',
        100*Math.max(...tragbilder.filter(b=>(b.name==='Stand')===im).map(abstand)),im?1:3);
    }
  }
  for (const ort of ['arm','koerper','boden'] as const) {
    if (ort==='boden' && teil!=='klinge' && teil!=='scheide') continue;
    const ziel = ort==='arm' ? .01 : ort==='koerper' ? -.01 : .05;
    const d = (b:typeof tragbilder[number])=>b.werte[teil][ort];
    assert.ok(tragbilder.every(b=>Number.isFinite(d(b))));
    const eng = tragbilder.reduce((a,b)=>d(a)<d(b)?a:b);
    const fehlt = tragbilder.filter(b=>d(b)<ziel);
    console.log('Tragprobe',teil,ort,'cm',runde(100*d(eng)),eng.name,eng.i,
      'unter',100*ziel,'cm',fehlt.length,'von',tragbilder.length);
    // Dem Arm fehlt Abstand, der Rest bleibt hart.
    if (ort==='arm') offen.hoechstens(teil+' am Arm, fehlender Abstand cm',100*(ziel-d(eng)),0);
    else if (fehlt.length) abweichungen.push(teil+' '+ort+' in '+fehlt.length+' Bildern unter '+100*ziel+
      ' cm, Minimum '+runde(100*d(eng))+' cm bei '+eng.name+' Bild '+eng.i);
  }
}
assert.deepEqual(abweichungen,[],'Sprung, Handspannen und getragene Teile');
loeseTasche();
assert.equal(gurtNetz.geometry, ohneGurt);
assert.equal(gurtNetz.skeleton, ohneHalter);
offen.abschluss();
