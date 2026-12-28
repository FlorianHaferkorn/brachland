/** D1463. Der Spielbild-Aufruf aus SpielerFigur am gepackten Skelett, ohne GPU.
 * Ebene, 60 Hz. Eingaben aus plan1/2 der Leitung plus gespiegelte Schritte,
 * Anschlüsse und Sprünge aus Stand und Sprint. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three-stdlib';
import { MeshoptDecoder } from 'meshoptimizer';
import { bereiteSkelett, HELD_KNOCHEN } from '../src/spieler/held.js';
import { haltungFuer, menschlicheMasse } from '../src/spieler/koerpermass.js';
import { ersterZyklus, kimodoBank, aufnahmewahl, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { mitVideoclips, VIDEOCLIPS, DECKUNGSCLIP } from '../src/spieler/videoclips.js';
import { gleiteAmStiel, legeAnHeldHand } from '../src/kampf/waffenhand.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { baueGriff, GREIFT } from '../src/kampf/griff.js';
import { fallhoeheAus } from '../src/spieler/bewegung.js';
import { BEWEGUNG, GEHEN, RENNEN, SCHWERKRAFT, sprungweg } from '../src/spieler/tempo.js';
import { Kimodoschritt } from '../src/figur/kimodo.js';
import { Kimodoanatomie } from '../src/spieler/kimodoanatomie.js';
import { blickImRaum } from '../src/spieler/kimodoblick.js';
import anatomie from '../content/anatomie.json';
import { neueLuft, meldeLuft, kimodoAbdruck, luftBild, luftClip } from '../src/figur/sprung.js';
import { neueLandung, meldeLandung, landeClip, landungLaeuft } from '../src/figur/landung.js';
import { Kimodostand } from '../src/spieler/kimodostand.js';
import { Kimodosprung } from '../src/spieler/kimodosprung.js';
import { Kimodowaffe, Kimodowechsel, kimodoDauer } from '../src/spieler/kimodowaffe.js';
import { Ausweichaufnahme, schrittgier } from '../src/spieler/kimodoausweichen.js';
import { kimodorolle, rollwechsel, rollhang, rollauslauf, rollantritt } from '../src/spieler/kimodorolle.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { RIG_MENSCH, nachfahren } from '../src/figur/ebenen.js';
import { PosenTraegheit, Koerperfein, sammleKnochen, elternkarte, teileClip, messeGang } from '../src/figur/laufzeit.js';
import { gangStufen, neueSchrittrichtung, schrittRichtung } from '../src/figur/fortbewegung.js';
import { hiebClipzeit, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import { leseClipmarken } from '../src/figur/clipmarken.js';
import { FIGUR } from '../src/figur/werte.js';
import { Handschwung, neueSchrittwahl } from '../src/figur/nachschwung.js';
import { neueWende, standVersatz, wendeSchritt } from '../src/figur/wende.js';
import { KOMBO_AB, KIMODO_SPIELERIN, neuerKaempfer, ruesteAus, puffere, simuliere, setzeBlockAn,
  loeseBlock, frei, WAFFEN, type WaffenArt } from '../src/kampf/echtzeit.js';
import { neueSchwimmhaltung, trockeneWasserbewegung, schwimmhaltung, richteSchwimmhaltung } from '../src/spieler/schwimmpose.js';
import marken from '../content/clipmarken.json';

const dt = 1/60;
const arten = ['klinge','axt','speer'] as const;
type Vorher={stielgriff:boolean;blatt:THREE.Quaternion[];finger:THREE.Quaternion[];ort:THREE.Vector3;lage:THREE.Quaternion};
type Bild = (bewegung:string, waffe:WaffenArt|'ohne', nr:number, wurzel:THREE.Object3D,
  art:Bewegungsart, blick:number, phase:string, tritt:boolean, tempo:number, clip:string,
  handwaffe:WaffenArt|undefined, ruhe:Record<string,THREE.Quaternion>,roh:Vorher,fokus:THREE.Vector3|null) => void;

// Wie talwandel-reise-einbau: die echte Spielfunktion im isolierten Umfeld.
// Nur die zur Pose gehörenden Hooks und den vollständigen Spielbild-Callback
// einhängen. Modell- und Texturlader sowie JSX entfallen in Node.
function spielbild() {
  const pfad = 'src/scenes/RegionsSzene.tsx';
  const datei = ts.createSourceFile(pfad,readFileSync(pfad,'utf8'),ts.ScriptTarget.Latest,true);
  const figur = datei.statements.find((s):s is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(s) && s.name?.text==='SpielerFigur')?.body;
  assert.ok(figur);
  const hole = (anweisungen: readonly ts.Statement[], namen:string[]) => namen.map(name=>{
    const stellen = anweisungen.filter(s=>ts.isVariableStatement(s) && s.declarationList.declarations.some(d=>d.name.getText()===name));
    assert.equal(stellen.length,1,'SpielerFigur: '+name);
    return stellen[0].getText();
  }).join('\n');
  const aufrufe = figur.statements.filter(s=>ts.isExpressionStatement(s) && s.getText().startsWith('useSpielbild('));
  assert.equal(aufrufe.length,1);
  const quelle = [
    hole(datei.statements,['BLOCKCLIP','SCHWIMMEN_AB','SCHWIMMEN_TEMPO','SCHWIMM_TIEFGANG']),
    hole(figur.statements,['animations','rollte','mixer','clips','lz','aktionen','hiebe','kampfVor','landVor',
      'luftVor','stielHaende','gleiteAxt','leuchtendeWaffe','sohle','zusatz','kimodostand','sitz','wasserHaltung']),
    aufrufe[0].getText(),
    '() => [lz.art, clips.aktiv.getClip().name]',
  ].join('\n');
  assert.match(quelle,/new Kimodoanatomie\(scene,sohle\)/);
  const code = ts.transpileModule(quelle,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return (umfeld:Record<string,unknown>)=>runInNewContext(code,umfeld,{filename:pfad}) as ()=>[Bewegungsart,string];
}

const gemeinsam = {
  THREE, HELD_KNOCHEN, FIGUR, ...aufnahmewahl('?kimodo=1'), VIDEOCLIPS, DECKUNGSCLIP, STANDCLIP,
  Kimodosprung, Kimodowaffe, Kimodowechsel, kimodoDauer, Ausweichaufnahme, schrittgier,
  kimodorolle, rollwechsel, rollhang, rollauslauf, rollantritt, baueSohlenkontakt,
  RIG_MENSCH, nachfahren, PosenTraegheit, Koerperfein, sammleKnochen, elternkarte, teileClip, messeGang,
  ersterZyklus, gangStufen, neueSchrittrichtung, schrittRichtung, neueSchrittwahl, hiebClipzeit,
  uebergangsDauer, CLIPMARKEN:leseClipmarken(marken), neueWende, standVersatz, wendeSchritt,
  luftBild, luftClip, landeClip, landungLaeuft, GEHEN, RENNEN, KOMBO_AB, gleiteAmStiel, GREIFT,
  neueSchwimmhaltung, schwimmhaltung, richteSchwimmhaltung, performance,
  useMemo:(f:()=>unknown)=>f(), useRef:(current:unknown)=>({current}),
  held:true, FUESSE_AN:true, ZEITLUPE:1, figurfeinAn:()=>true, hoeheAn:()=>0,
  reittier:null, waffenStufen:undefined, POSE_PROBE:null, eigeneClips:[], waffenClips:[], schwimmclip:null, trage:null,
  stoff:{}, lid:{}, geraet:{}, scheide:{}, liegende:null,
};

type Plan = {name:string; bilder:number; lauf?:number; sprint?:boolean; ab?:number; sektor?:number};
const freiPlaene:Plan[] = [
  {name:'stand',bilder:90}, {name:'gehen_laufen',bilder:180,lauf:150},
  {name:'sprint_halt',bilder:300,lauf:168,sprint:true}, {name:'wende',bilder:180,lauf:156},
  {name:'sprung',bilder:156,lauf:150,ab:72}, {name:'sprung_stand',bilder:150,ab:6},
  {name:'sprung_sprint',bilder:300,lauf:240,sprint:true,ab:165},
  {name:'rolle',bilder:144,lauf:84,sektor:0}, {name:'zielschritt',bilder:144,sektor:2},
  ...Object.entries({seite:-2, links:2, schraeg:1, rechts_vor:-1, zurueck:4, links_zurueck:3, rechts_zurueck:-3})
    .map(([n,sektor])=>({name:'schritt_'+n,bilder:144,sektor})),
];
const kampfPlaene:Plan[] = [
  {name:'ziehen',bilder:120}, {name:'leicht',bilder:180}, {name:'schwer',bilder:144}, {name:'block',bilder:96},
  {name:'schritt_hieb',bilder:150,sektor:2}, {name:'rolle_hieb',bilder:160,sektor:0},
  {name:'schritt_block',bilder:150,sektor:-1}, {name:'rolle_block',bilder:160,sektor:0},
];
// D1463, plan1.json „sprung“, neu/knochen1.json Bilder 80–112.
// Bewegung um 60° gegen die Eingabe versetzt. Beim Absprung entfällt
// der Laufwinkel in der Szene, die horizontale Flugbahn bleibt erhalten.
const schraegerSprung:Plan = {name:'sprung_schraeg',bilder:156,lauf:150,ab:72};

export async function anatomielauf(bild:Bild, vorher=false) {
  const einhaengen = spielbild();
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new THREE.MeshStandardMaterial()}));
  const glb = (pfad:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public'+pfad)).buffer,'');
  const lade = (name:string)=>glb('/figuren/held/'+name+'.glb');
  const scene = (await lade('w-waldlaeufer-fein')).scene;
  menschlicheMasse(scene,'w');
  bereiteSkelett(scene,'w');
  const quelle = mitVideoclips((await lade('held-clips')).animations,(await lade('held-clips-video')).animations);
  const bestand = [...haltungFuer(quelle,scene,'w',true),...(await lade('held-clips-aufnahmen')).animations];
  type Datei = Parameters<typeof kimodoBank>[1];
  const heldClips = [...kimodoBank(bestand, await lade('held-clips-kimodo') as unknown as Datei,
    await lade('held-clips-antritt') as unknown as Datei,(await lade('held-clips-sprung')).animations),
    ...(await lade('held-clips-schritt')).animations];
  // b1e24f6d: beim Antritt und im Lauf waren die Fingerkanäle des
  // Sprints aktiv, beim Auf_*-Rückfall die unbearbeiteten Aufnahmespuren.
  const finger = heldClips.find(c=>c.name==='Kim_Sprint')!.tracks.filter(t=>/^(index|middle|ring|pinky|thumb)_/.test(t.name));
  const faust = (c:THREE.AnimationClip)=>{
    for (const t of c.tracks) {
      const vor = finger.find(f=>f.name===t.name);
      if(vor) for(let i=0;i<t.times.length;i++) t.values.set(vor.values.subarray(0,4),i*4);
    }
  };
  if(vorher) heldClips.forEach((c,i)=>{
    if(/^Kim_(Antritt|Anlauf|Lauf|Trab|Links|Rechts|Auslauf)/.test(c.name)) {
      const alt = c.clone();
      alt.userData = c.userData;
      faust(alt);
      heldClips[i]=alt;
    }
    if(/^Auf_(Gang|Lauf)$/.test(c.name)) heldClips[i]=bestand.find(b=>b.name===c.name)!;
  });
  class StandVorher extends Kimodostand {
    constructor(...args:ConstructorParameters<typeof Kimodostand>) {
      super(...args);
      faust(this.aktion.getClip());
    }
  }
  // Im Vergleichslauf denselben Spielbild-Aufruf unverändert ausführen.
  // Nur die neue Korrektur auslassen und die alten Fingerspuren einsetzen.
  class OhneKorrektur {
    loese() {}
    schritt() {}
  }
  const hand = (n:string)=>scene.getObjectByName('hand_'+n)!;
  // Gleicher Messpunkt wie in kimodoausweichen.test.ts. Die gesamte
  // Knotenmatrix einschließlich des gleitenden Axtgriffs mitnehmen.
  const spitze = (art:WaffenArt)=>waffen[art].localToWorld(
    new THREE.Vector3(0,FIGUR.kimodo.ausweichschritt.schaft[art][0],0));
  let vorKorrektur:THREE.Vector3|undefined;
  const blaetter=['l','r'].map(s=>scene.getObjectByName('clavicle_'+s)!);
  const glieder:THREE.Object3D[]=[];
  scene.traverse(b=>{ if(/^(thumb|index|middle|ring|pinky)_0[123]_/.test(b.name)) glieder.push(b); });
  assert.equal(glieder.length,30);
  const roh:Vorher={stielgriff:false,blatt:blaetter.map(()=>new THREE.Quaternion()),finger:glieder.map(()=>new THREE.Quaternion()),
    ort:new THREE.Vector3(),lage:new THREE.Quaternion()};
  class MitVergleich extends Kimodoanatomie {
    override schritt(...werte:Parameters<Kimodoanatomie['schritt']>) {
      blaetter.forEach((b,i)=>roh.blatt[i].copy(b.quaternion).normalize());
      glieder.forEach((b,i)=>roh.finger[i].copy(b.quaternion));
      const [waffe,griff,,,,art]=werte;
      roh.stielgriff=griff>0;
      vorKorrektur=undefined;
      if(waffe && art==='hieb') {
        vorKorrektur=spitze(waffe);
        hand('r').getWorldPosition(roh.ort);
        hand('r').getWorldQuaternion(roh.lage).normalize();
      }
      super.schritt(...werte);
    }
  }
  const waffen = {klinge:new THREE.Group(),axt:new THREE.Group(),speer:new THREE.Group(),
    haende:['l','r'].map(n=>new Handschwung(hand(n),FIGUR.nachschwung.hand)), ruecken:{}, lasten:[]};
  const griffe = arten.map(a=>{
    const gruppe = waffen[a];
    hand('r').add(gruppe);
    legeAnHeldHand(gruppe);
    const griff = baueGriff(scene,gruppe,a,'w-waldlaeufer-fein+mass');
    assert.ok(griff);
    return griff;
  });
  for (const a of arten) waffen[a].add((await glb(feinePfad(a,0))).scene);
  waffen.axt.userData.griffLinks = (await glb('/figuren/kampf/waffen.glb')).scene.getObjectByName('Axt')!.userData.griff_links;
  assert.ok(waffen.axt.userData.griffLinks>0);
  const gruppe = new THREE.Group(), rollansicht = new THREE.Group(), reiter = new THREE.Group(), wasser = new THREE.Group();
  gruppe.add(rollansicht); rollansicht.add(reiter); reiter.add(wasser); wasser.add(scene);
  const ruhe:(()=>void)[] = [];
  const bindung:Record<string,THREE.Quaternion>={};
  gruppe.traverse(o=>{
    if ((o as THREE.Bone).isBone) bindung[o.name]=o.quaternion.clone();
    const p=o.position.clone(), q=o.quaternion.clone();
    ruhe.push(()=>{ o.position.copy(p); o.quaternion.copy(q); });
  });
  for (const waffe of ['ohne',...arten] as const) {
    griffe.forEach(g=>g.loese());
    ruhe.forEach(zurueck=>zurueck());
    gruppe.updateMatrixWorld(true);
    const k = new Kimodoschritt();
    const sw = {kimodo:k,tempo:0,phase:0,wasser:trockeneWasserbewegung(),haende:{traegt:false},laufwinkel:0,
      sprintbahn:false,bremst:false,kurve:false,bahn:0,ausdauerAnteil:1};
    const kampf:{current:unknown}={current:null};
    const spruenge = {current:neueLuft()}, aufsetzen = {current:neueLandung()};
    let schritt!: (szene:object,dt:number)=>void;
    const lies = einhaengen({...gemeinsam, scene, heldClips, waffen, griffe:{current:griffe},
      Kimodostand:vorher ? StandVorher : Kimodostand, Kimodoanatomie:vorher ? OhneKorrektur : MitVergleich,
      gruppe:{current:gruppe}, rollansicht:{current:rollansicht}, reiter:{current:reiter}, wasserGruppe:{current:wasser},
      gier:{current:0}, schritt:{current:sw}, kampf, luft:spruenge, landung:aufsetzen, fuss:{current:{}},
      useSpielbild:(f:typeof schritt)=>{schritt=f;},
    });
    for (const plan of waffe==='ohne' ? [...freiPlaene,schraegerSprung] : [...freiPlaene,...kampfPlaene]) {
      const schraeg = plan===schraegerSprung;
      const kurs = schraeg ? Math.PI/3 : 0;
      const v = {x:0,z:0};
      const luft = spruenge.current = neueLuft(), landung = aufsetzen.current = neueLandung();
      sw.laufwinkel=sw.bahn=0;
      const s = neuerKaempfer('Anatomie',KIMODO_SPIELERIN,0,0);
      if (waffe!=='ohne') assert.ok(ruesteAus(s,waffe));
      const welt = {spielerin:s,gegner:[],ziel:null,friedlich:true};
      const {name,sektor} = plan;
      const fokus=name==='zielschritt'?new THREE.Vector3(-3,1.6,-3):null;
      let vy=0, rollen=0;
      const phasen = new Set<string>();
      for(let i=-30;i<plan.bilder;i++) {
        const gezogen = waffe!=='ohne' && (name!=='ziehen' || i>=6);
        if (sektor!==undefined && i===(name==='rolle'?48:14)) {
          const winkel=sektor*Math.PI/4;
          puffere(s,'schritt',-Math.sin(winkel),-Math.cos(winkel));
        }
        if (name==='leicht' && [6,36,72].includes(i) || name.endsWith('_hieb') && i===(sektor?44:62)) puffere(s,'leicht');
        if (name==='schwer' && i===6) puffere(s,'schwer');
        if (name==='block' && i===6 || name.endsWith('_block') && i===(sektor?44:62)) assert.ok(setzeBlockAn(s),name);
        if (i===(name==='block'?60:95)) loeseBlock(s);
        const rollt = s.phase==='rolle';
        simuliere(welt,dt);
        if (!rollt && s.phase==='rolle') rollen++;
        phasen.add(s.phase);
        const tritt = s.phase==='schritt';
        const sl = s.schlag;
        kampf.current = !gezogen && frei(s) && !fokus ? null : {
          freiBereit:frei(s), waffeVerstaut:!gezogen, phase:s.phase, schwung:s.schwung, rollen, getroffen:0,
          rolleDauer:s.werte.rolle.dauer, rolleBlick:Math.atan2(-s.rolleX,-s.rolleZ), fokus,
          ausweichschritt:tritt ? {sektor:s.schrittSektor,blick:s.schrittBlick} : undefined,
          zeit:s.zeit, vorlauf:sl.vorlauf, aktiv:sl.aktiv, erholung:sl.erholung, waffe:s.waffe,
          clip:sl.clip, hieb:sl.hieb, haltung:WAFFEN[s.waffe??'klinge'].haltung,
        };
        const ab=kimodoAbdruck(luft,dt,i===plan.ab,!luft.inLuft,sw.tempo);
        const soll = frei(s) && plan.lauf && i>=6 && i<plan.lauf ? plan.sprint ? RENNEN : GEHEN : 0;
        const vx = schraeg ? -soll*Math.sin(kurs) : 0;
        const vz = name==='wende' && i>=78 ? soll : -soll*Math.cos(kurs);
        sw.sprintbahn = frei(s) && !ab && !luft.inLuft && !!(soll || v.z);
        sw.bremst = sw.sprintbahn && !soll;
        sw.kurve = sw.sprintbahn && vz*v.z<0;
        k.rollenschritt(v,gruppe.position,s.phase==='rolle' && name==='rolle' ? dt:0,!!soll,VIDEOCLIPS);
        if(sw.sprintbahn) k.lenke(v,vx,vz,dt,false,false);
        else { if(schraeg) v.x=vx; v.z=vz; }
        if(schraeg) s.x+=v.x*dt;
        s.z+=v.z*dt;
        sw.tempo=schraeg ? Math.hypot(v.x,v.z) : Math.abs(v.z);
        if (sw.tempo>.001) {
          sw.bahn=Math.atan2(-v.x,-v.z);
          const rest=Math.atan2(Math.sin(sw.bahn-sw.laufwinkel),Math.cos(sw.bahn-sw.laufwinkel));
          const weit=BEWEGUNG.laufen.laufDrehen*Math.PI/180*dt;
          sw.laufwinkel+=THREE.MathUtils.clamp(rest,-weit,weit);
        }
        if (schraeg && (ab || luft.inLuft)) sw.laufwinkel=0;
        if (ab) vy=BEWEGUNG.sprung.kimodo;
        if (ab || luft.inLuft) {
          const vor=vy; vy-=SCHWERKRAFT*dt;
          gruppe.position.y=Math.max(0,gruppe.position.y+sprungweg(vor,vy,dt));
          if (!gruppe.position.y) meldeLandung(landung,fallhoeheAus(-vy),BEWEGUNG.fall.schadlosBis,false,FIGUR.landung);
        }
        meldeLuft(luft,gruppe.position.y>0,ab,dt);
        gruppe.position.set(s.x,gruppe.position.y,s.z);
        schritt({},dt);
        if (i<0) continue;
        gruppe.updateMatrixWorld(true);
        const [art,clip]=lies();
        if(!vorher && waffe!=='ohne' && s.phase==='aktiv') {
          assert.ok(vorKorrektur,waffe+' '+name+' Bild '+i+' ohne Hiebbahn');
          const weg=spitze(waffe).distanceTo(vorKorrektur);
          assert.ok(weg<=.05,waffe+' '+name+' Bild '+i+' Spitze '+weg+' m');
        }
        if(schraeg && !vorher && i>=80 && i<=112) {
          if(art==='luft') assert.equal(sw.laufwinkel,0);
          assert.ok(Math.abs(sw.bahn-kurs)<1e-8);
          const kopf = scene.getObjectByName('Head')!.getWorldQuaternion(new THREE.Quaternion());
          const gier = new THREE.Euler().setFromQuaternion(blickImRaum(kopf),'YXZ').y;
          const abstand = Math.atan2(Math.sin(gier-kurs),Math.cos(gier-kurs))*180/Math.PI;
          assert.ok(Math.abs(abstand)<=anatomie.ausweichen.drehen,'Blick schräger Sprung Bild '+i+' '+abstand+'°');
        }
        bild(name,waffe,i,scene,art,tritt ? s.schrittBlick! : sw.laufwinkel,s.phase,tritt,sw.tempo,clip,gezogen ? waffe:undefined,bindung,roh,fokus);
        if(gezogen && !vorher) for(const [j,b] of glieder.entries())
          if(b.name.endsWith('_r') || roh.stielgriff) assert.ok(b.quaternion.equals(roh.finger[j]),waffe+' '+name+' Bild '+i+' Griff geändert '+b.name);
      }
      if(sektor!==undefined) assert.ok(phasen.has(sektor?'schritt':'rolle'),name);
      if(name.endsWith('block')) assert.ok(phasen.has('block'),name);
      if(name==='leicht'||name==='schwer'||name.endsWith('_hieb')) assert.ok(phasen.has('aktiv'),name);
      if(plan.ab!==undefined) assert.ok(luft.nr>0,name);
    }
  }
}
