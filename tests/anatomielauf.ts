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
import { MeshBVH } from 'three-mesh-bvh';
import { bereiteSkelett, gestaltPfad, HELD_KNOCHEN, STANDARD_HELD } from '../src/spieler/held.js';
import { haltungFuer, menschlicheMasse } from '../src/spieler/koerpermass.js';
import { ersterZyklus, kimodoBank, aufnahmewahl, STANDCLIP } from '../src/spieler/aufnahmen.js';
import { mitVideoclips, VIDEOCLIPS, DECKUNGSCLIP } from '../src/spieler/videoclips.js';
import { gleiteAmStiel, legeAnHeldHand } from '../src/kampf/waffenhand.js';
import teile from '../content/waffenteile.json';
import type { Waffenbaukasten } from '../src/data/schema.js';
import { koerper } from '../src/kampf/baukasten.js';
import { feinePfad } from '../src/kampf/waffenfein.js';
import { baueGriff, GREIFT, type Griff } from '../src/kampf/griff.js';
import { fallhoeheAus } from '../src/spieler/bewegung.js';
import { BEWEGUNG, GEHEN, RENNEN, SCHWERKRAFT, SCHWIMMEN_AB, SCHWIMMEN_TEMPO, sprungweg } from '../src/spieler/tempo.js';
import { Kimodoschritt } from '../src/figur/kimodo.js';
import { Kimodoanatomie } from '../src/spieler/kimodoanatomie.js';
import { blickImRaum } from '../src/spieler/kimodoblick.js';
import anatomie from '../content/anatomie.json';
import { neueLuft, meldeLuft, kimodoAbdruck, luftBild, luftClip } from '../src/figur/sprung.js';
import { neueLandung, meldeLandung, landeClip, landungLaeuft } from '../src/figur/landung.js';
import { Kimodostand } from '../src/spieler/kimodostand.js';
import { Kimodosprung } from '../src/spieler/kimodosprung.js';
import { Kimodowaffe, Kimodowechsel, axtblende, kimodoDauer } from '../src/spieler/kimodowaffe.js';
import { Ausweichaufnahme, schrittgier } from '../src/spieler/kimodoausweichen.js';
import { kimodorolle, rollwechsel, rollhang, rollauslauf, rollantritt } from '../src/spieler/kimodorolle.js';
import { baueSohlenkontakt } from '../src/spieler/sohlenkontakt.js';
import { UNTERGRUND_AN } from '../src/spiel/fussspuren.js';
import { RIG_MENSCH, nachfahren } from '../src/figur/ebenen.js';
import { PosenTraegheit, Koerperfein, sammleKnochen, elternkarte, teileClip, messeGang } from '../src/figur/laufzeit.js';
import { gangStufen, neueSchrittrichtung, schrittRichtung } from '../src/figur/fortbewegung.js';
import { hiebClipzeit, schlagebene, schreitet, standfuesse, uebergangsDauer, type Bewegungsart } from '../src/figur/kette.js';
import { leseClipmarken } from '../src/figur/clipmarken.js';
import { FIGUR, GRAD } from '../src/figur/werte.js';
import { Handschwung, neueSchrittwahl } from '../src/figur/nachschwung.js';
import { neueWende, standVersatz, wendeSchritt } from '../src/figur/wende.js';
import { KOMBO_AB, KIMODO_SPIELERIN, neuerKaempfer, ruesteAus, puffere, simuliere, setzeBlockAn,
  loeseBlock, frei, WAFFEN, type WaffenArt } from '../src/kampf/echtzeit.js';
import { haengtAmKoerper } from '../src/kampf/freieaktionen.js';
import { neueSchwimmhaltung, trockeneWasserbewegung, schwimmhaltung, richteSchwimmhaltung } from '../src/spieler/schwimmpose.js';
import marken from '../content/clipmarken.json';

const dt = 1/60;
const schwerpunkt=koerper(teile as unknown as Waffenbaukasten,'speer',teile.familien.speer.referenz).schwerpunkt;
const axtmasse=koerper(teile as unknown as Waffenbaukasten,'axt',teile.familien.axt.referenz);
function griffpunkt(griff:Griff,hand:THREE.Object3D) {
  const [a,b]=griff.kimodoLagen.r;
  const v=new THREE.Vector3(0,-1,0).applyQuaternion(griff.waffe.quaternion);
  const erst=v.angleTo(new THREE.Vector3().fromArray(a.vorn));
  const zweit=v.angleTo(new THREE.Vector3().fromArray(b.vorn));
  const t=Math.sin(erst)/(Math.sin(erst)+Math.sin(zweit));
  const p=new THREE.Vector3().fromArray(a.ort).lerp(new THREE.Vector3().fromArray(b.ort),t);
  return griff.waffe.worldToLocal(hand.localToWorld(p));
}
const arten = ['klinge','axt','speer'] as const;
type Vorher={clipzeit?:number;sprintzeit?:number;griff?:Griff;lauf:number;ober:number;elle:number;stielgriff:boolean;blatt:THREE.Quaternion[];finger:THREE.Quaternion[];ort:THREE.Vector3;lage:THREE.Quaternion};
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
    hole(datei.statements,['BLOCKCLIP','SCHWIMM_TIEFGANG']),
    hole(figur.statements,['animations','rollte','mixer','clips','lz','aktionen','hiebe','kampfVor','landVor',
      'luftVor','stielHaende','gleiteAxt','leuchtendeWaffe','ausgeruestet','sohle','spuren','schuh','wechsel','zusatz','kimodostand','sitz','wasserHaltung']),
    aufrufe[0].getText(),
    '() => [lz.art, clips.aktiv.getClip().name, clips.aktiv.time, lz.marke.scheitel]',
  ].join('\n');
  assert.match(quelle,/new Kimodoanatomie\(scene,sohle\)/);
  const code = ts.transpileModule(quelle,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return (umfeld:Record<string,unknown>)=>runInNewContext(code,umfeld,{filename:pfad}) as ()=>[Bewegungsart,string,number,number];
}

const gemeinsam = {
  THREE, HELD_KNOCHEN, FIGUR, ...aufnahmewahl('?kimodo=1'), VIDEOCLIPS, DECKUNGSCLIP, STANDCLIP,
  Kimodosprung, Kimodowaffe, Kimodowechsel, axtblende, kimodoDauer, Ausweichaufnahme, schrittgier,
  kimodorolle, rollwechsel, rollhang, rollauslauf, rollantritt, baueSohlenkontakt,
  RIG_MENSCH, nachfahren, PosenTraegheit, Koerperfein, sammleKnochen, elternkarte, teileClip, messeGang,
  ersterZyklus, gangStufen, neueSchrittrichtung, schrittRichtung, neueSchrittwahl, hiebClipzeit, schlagebene, schreitet, standfuesse,
  uebergangsDauer, CLIPMARKEN:leseClipmarken(marken), neueWende, standVersatz, wendeSchritt,
  luftBild, luftClip, landeClip, landungLaeuft, GEHEN, RENNEN, KOMBO_AB, gleiteAmStiel, GREIFT,
  neueSchwimmhaltung, schwimmhaltung, richteSchwimmhaltung, performance,
  SCHWIMMEN_AB, SCHWIMMEN_TEMPO, BEWEGUNG, SCHLEICHEN_AN:false, GELENKE_AN:false, haengtAmKoerper, waffenwahl:undefined, Spurkontext:null, useContext:()=>undefined,
  useMemo:(f:()=>unknown)=>f(), useRef:(current:unknown)=>({current}),
  held:true, FUESSE_AN:true, ZEITLUPE:1, figurfeinAn:()=>true, hoeheAn:()=>0,
  reittier:null, waffenStufen:undefined, POSE_PROBE:null, eigeneClips:[], waffenClips:[], schwimmclip:null, trage:null,
  stoff:{}, lid:{}, geraet:{}, scheide:{}, liegende:null,
  // Namen aus Fußspuren (D1450) und Kleidung (D1845), im Spiel aus den Modulen.
  gestaltPfad, wahl:STANDARD_HELD, UNTERGRUND_AN, STOFFGANG:false,
};

type Plan = {name:string; ziehenAb?:number; laufAb?:number; leichtAb?:number; schwerAb?:number; bilder:number; lauf?:number; sprint?:boolean; tempo?:number; ab?:number; sektor?:number};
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
  {name:'ziehen',bilder:120,ziehenAb:6}, {name:'leicht',bilder:180}, {name:'schwer',bilder:144}, {name:'block',bilder:96},
  {name:'schritt_hieb',bilder:150,sektor:2}, {name:'rolle_hieb',bilder:160,sektor:0},
  {name:'schritt_block',bilder:150,sektor:-1}, {name:'rolle_block',bilder:160,sektor:0},
];
// D1463, plan1.json „sprung“, neu/knochen1.json Bilder 80–112.
// Bewegung um 60° gegen die Eingabe versetzt. Beim Absprung entfällt
// der Laufwinkel in der Szene, die horizontale Flugbahn bleibt erhalten.
const schraegerSprung:Plan = {name:'sprung_schraeg',bilder:156,lauf:150,ab:72};

// Foto 6. Brustmitte und Seiten drehen sich mit spine_03. Der Höhenvergleich
// erfolgt im Raum, die Armlängen stammen aus den Weltmatrizen des Rigs.
function armprobe(scene:THREE.Object3D,vorlauf:boolean) {
  const ort=(n:string)=>scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
  const brust=scene.getObjectByName('spine_03')!;
  const mitte=ort('spine_03');
  const quer=new THREE.Vector3(1,0,0).transformDirection(brust.matrixWorld);
  const kopf=ort('Head');
  const arm=(s:string)=>{
    const oben=ort('upperarm_'+s), elle=ort('lowerarm_'+s), hand=ort('hand_'+s);
    // Handnähe auf einen Kapselradius ab Handgelenk begrenzen.
    const ende=hand.clone().addScaledVector(elle.clone().sub(hand).normalize(),.045);
    return {oben,elle,hand,seite:elle.clone().sub(mitte).dot(quer)*(s==='l'?1:-1),hub:elle.y-oben.y,
      hoch:hand.y>kopf.y,achsen:[new THREE.Line3(oben,elle),new THREE.Line3(elle,ende)]};
  };
  const l=arm('l'),r=arm('r');
  // Das Minimum liegt auf einer der vier Kanten oder im Inneren
  // des Parameterquadrats, dort auf dem gemeinsamen Lot.
  function abstand(a:THREE.Line3,b:THREE.Line3) {
    const rand=(g:THREE.Line3,p:THREE.Vector3)=>g.closestPointToPoint(p,true,new THREE.Vector3()).distanceTo(p);
    const u=a.delta(new THREE.Vector3()),v=b.delta(new THREE.Vector3());
    const n=u.clone().cross(v),d=b.start.clone().sub(a.start);
    if(n.lengthSq()>1e-16) {
      const t=d.clone().cross(v).dot(n)/n.lengthSq(),s=d.clone().cross(u).dot(n)/n.lengthSq();
      if(t>=0 && t<=1 && s>=0 && s<=1) return Math.abs(d.dot(n.normalize()));
    }
    return Math.min(rand(a,b.start),rand(a,b.end),rand(b,a.start),rand(b,a.end));
  }
  const luft=Math.min(...l.achsen.flatMap(a=>r.achsen.map(b=>abstand(a,b))));
  const zentrum=l.oben.clone().lerp(r.oben,.5);
  const links=l.oben.clone().sub(r.oben).normalize();
  const hoch=ort('neck_01').sub(ort('spine_02')).projectOnPlane(links).normalize();
  const gesicht=l.elle.clone().sub(zentrum).dot(links)<.12 && l.elle.clone().sub(l.oben).dot(hoch)>.05;
  return {l,r,luft,zentrum,links,hoch,gesicht,ausholen:vorlauf && (l.hoch||r.hoch)};
}

type Meldung=(merkmal:string,wert:number,grenze:number)=>void;
// Einzige Ausnahme von der Brustmitte. Beim Durchziehen des beidhändigen Schwungs geht der
// Ellbogen in der Aufnahme selbst hinüber: CMU 124_07, Quellbilder 366 bis 406 bei 120 Hz.
export const UEBER_MITTE={clip:'Auf_Axt_Schwer',seite:'r',cm:3,quelle:'CMU 124_07',bilder:[366,406]} as const;
export function pruefeArme(p:Pick<ReturnType<typeof armprobe>,'luft'|'ausholen'> & Record<'l'|'r',{seite:number;hub:number}>,melde:Meldung,clip='',phase='') {
  for(const s of ['l','r'] as const) {
    const nach=clip===UEBER_MITTE.clip && s===UEBER_MITTE.seite && (phase==='aktiv'||phase==='erholung');
    melde('über Mitte '+s+' cm',-100*p[s].seite,nach?UEBER_MITTE.cm:0);
    if(!p.ausholen) melde('Höhe '+s+' cm',100*p[s].hub,10);
  }
  melde('Schnitt cm',9-100*p.luft,0);
}

// ellbogen.py zieht die mitbewegte Schultermitte von beiden Orten ab.
// Die Schwenkebene ohne Eigendrehung zur nächsten Armachse mitnehmen.
// Das Scharnier bleibt auch bei gestrecktem Arm definiert.
function armfolge() {
  const seiten=(['l','r'] as const).map(s=>({
    s,elle:new THREE.Vector3(),hand:new THREE.Vector3(),achse:new THREE.Vector3(),
    normal:new THREE.Vector3(),winkel:0,min:0,max:0,sinn:0,wechsel:0,
  }));
  let zuletzt='',gefasst=false,faustZu=false,bekannt=false;
  return (pose:ReturnType<typeof armprobe>,scene:THREE.Object3D,phase:string,griff:Griff|undefined,zu:boolean,melde:Meldung,clip='')=>{
    const neu=phase==='vorlauf' && zuletzt!==phase;
    if(neu) faustZu=gefasst=false;
    if(!pose.ausholen) {
      const vor=pose.gesicht || pose.l.hub>.05 && pose.l.seite<.12;
      if(vor) melde('vor Gesicht',1,0);
    }
    const brust=scene.getObjectByName('spine_03')!.getWorldQuaternion(new THREE.Quaternion()).invert();
    for(const t of seiten) {
      const {oben,elle,hand}=pose[t.s];
      const e=elle.clone().sub(pose.zentrum),h=hand.clone().sub(pose.zentrum);
      if(bekannt) melde('Ellbogentempo '+t.s+' m/s',e.distanceTo(t.elle)/dt,1.2*h.distanceTo(t.hand)/dt+2);
      t.elle.copy(e); t.hand.copy(h);
      const achse=hand.clone().sub(oben).normalize().applyQuaternion(brust);
      const normal=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),
        (t.s==='l'?-1:1)*anatomie.ellbogen.achse*GRAD)
        .applyQuaternion(scene.getObjectByName('upperarm_'+t.s)!.getWorldQuaternion(new THREE.Quaternion()))
        .applyQuaternion(brust).projectOnPlane(achse).normalize();
      if(neu) t.winkel=t.min=t.max=t.sinn=t.wechsel=0;
      if(bekannt && /^(vorlauf|aktiv|erholung)$/.test(phase)) {
        const alt=t.normal.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(t.achse,achse));
        const w=t.winkel+=Math.atan2(alt.clone().cross(normal).dot(achse),alt.dot(normal))/GRAD;
        t.min=Math.min(t.min,w); t.max=Math.max(t.max,w);
        const sinn=t.sinn<=0 && w-t.min>15 ? 1 : t.sinn>=0 && t.max-w>15 ? -1 : t.sinn;
        if(sinn!==t.sinn) {
          if(t.sinn) t.wechsel++;
          t.min=t.max=w; t.sinn=sinn;
        }
        melde('Richtungswechsel '+t.s,t.wechsel,2);
      }
      t.achse.copy(achse); t.normal.copy(normal);
    }
    if(!griff) { zuletzt=phase; bekannt=true; return; }
    // Neben dem Greifbefehl die tatsächlichen Finger gegen die
    // verformte Griffpose prüfen, einschließlich der Filmfolgen.
    const [a,b]=griff.kimodoLagen.l!;
    const geschlossen=['index','middle','ring','pinky','thumb'].every((name,j)=>[1,2,3].every(k=>{
      const index=3*j+k-1;
      const ziel=new THREE.Quaternion().fromArray(a.finger[index]).normalize()
        .slerp(new THREE.Quaternion().fromArray(b.finger[index]).normalize(),griff.schraegLinks);
      return ziel.angleTo(scene.getObjectByName(name+'_0'+k+'_l')!.quaternion.clone().normalize())<GRAD;
    }));
    if(geschlossen) faustZu=true;
    if(phase==='aktiv' || phase==='vorlauf' && faustZu) melde('Finger offen',geschlossen?0:1,0);
    if(zu || geschlossen) {
      const p=new THREE.Vector3().fromArray(a.ort).lerp(new THREE.Vector3().fromArray(b.ort),griff.schraegLinks);
      griff.waffe.worldToLocal(scene.getObjectByName('hand_l')!.localToWorld(p));
      melde('Griff quer cm',100*Math.hypot(p.x,p.z)*griff.waffe.scale.y,2);
      gefasst=true;
    }
    if(phase==='aktiv' || phase==='vorlauf' && gefasst) melde('Griff offen',zu?0:1,0);
    zuletzt=phase;
    bekannt=true;
  };
}

// Der unverblendete Einzelclip ist ein Beleg für die Eingangsfehler.
// Das Tor prüft unabhängig davon jedes fertige Spielbild.
function pruefeClips(figur:THREE.Object3D,clips:THREE.AnimationClip[]) {
  const mixer=new THREE.AnimationMixer(figur);
  for(const clip of clips) {
    const name=clip.name;
    const m=marken.clips[name as keyof typeof marken.clips];
    const schritt=name==='Roll' || /^Kim_Schritt.*_(axt|speer)$/.test(name);
    if(!schritt && !(m && ['axt','speer'].includes(m.waffe) && ['hieb','stoss','block'].includes(m.art))) continue;
    const hz=schritt?60:marken.bildrate;
    const letztes=schritt?Math.round(clip.duration*hz):m.bilder;
    const aktion=mixer.clipAction(clip).setLoop(THREE.LoopOnce,1).play();
    aktion.clampWhenFinished=true;
    const befunde=new Map<string,{bild:number;wert:number}>();
    for(let i=schritt?0:1;i<=letztes;i++) {
      mixer.setTime(i/hz);
      const vorlauf=!schritt && 'scheitel' in m && i<=m.scheitel;
      pruefeArme(armprobe(figur,vorlauf),(merkmal,wert,grenze)=>{
        if(wert>grenze && wert>(befunde.get(merkmal)?.wert??-Infinity)) befunde.set(merkmal,{bild:i,wert});
      });
    }
    for(const [id,p] of befunde) console.error('Clip',name,id,'Bild',p.bild,p.wert.toFixed(3));
    aktion.stop();
  }
}

// Bei gebeugtem Arm kann die Schulter hinter der Klinge weiter
// herausstehen. Bei überlappender X-Projektion den Abstand zwischen
// allen tatsächlichen Flächen von Rumpf, rechtem Bein und Waffe prüfen.
function pruefeNetzschnitt(scene:THREE.Object3D) {
  const geo=new THREE.BufferGeometry(), ids:number[]=[];
  const ecken:{netz:THREE.SkinnedMesh;i:number}[]=[];
  scene.traverse(netz=>{
    if(!(netz instanceof THREE.SkinnedMesh) || /Schatten/.test(netz.name))return;
    const {index,attributes:{skinIndex}}=netz.geometry;
    if(!index)return;
    const nummern=new Map<number,number>();
    for(let i=0;i<index.count;i+=3) {
      const flaeche=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      if(!flaeche.some(j=>/^(pelvis|spine_0[123]|thigh_r|calf_r)$/.test(netz.skeleton.bones[skinIndex.getX(j)].name)))continue;
      for(const j of flaeche) {
        if(!nummern.has(j))nummern.set(j,ecken.push({netz,i:j})-1);
        ids.push(nummern.get(j)!);
      }
    }
  });
  const position=new THREE.Float32BufferAttribute(3*ecken.length,3);
  geo.setAttribute('position',position);
  geo.setIndex(ids);
  const punkt=new THREE.Vector3();
  let baum:MeshBVH|undefined;
  const teile=new Map<THREE.Mesh,MeshBVH>();
  return (waffe:THREE.Object3D)=>{
    ecken.forEach(({netz,i},j)=>{
      netz.getVertexPosition(i,punkt).applyMatrix4(netz.matrixWorld);
      position.setXYZ(j,punkt.x,punkt.y,punkt.z);
    });
    if(!baum)baum=new MeshBVH(geo);
    else baum.refit();
    let schnitt=false;
    waffe.traverse(o=>{
      if(!(o instanceof THREE.Mesh))return;
      if(!teile.has(o))teile.set(o,new MeshBVH(o.geometry.clone()));
      schnitt ||= baum!.bvhcast(teile.get(o)!,o.matrixWorld,{intersectsTriangles:(a,b)=>a.intersectsTriangle(b)});
    });
    assert.ok(teile.size && ids.length);
    return schnitt;
  };
}

export async function anatomielauf(bild:Bild, vorher=false, tragen=false, aufnahme?:(figur:THREE.Object3D)=>void) {
  const einhaengen = spielbild();
  const bahnfehler:string[]=[];
  const grenzen=new Map<string,{bild:number;wert:number;grenze:number}>();
  let seitAlt=0;
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(()=>({name:'OhneTextur',loadMaterial:async()=>new THREE.MeshStandardMaterial()}));
  const glb = (pfad:string)=>lader.parseAsync(Uint8Array.from(readFileSync('public'+pfad)).buffer,'');
  const lade = (name:string)=>glb('/figuren/held/'+name+'.glb');
  const scene = (await lade('w-waldlaeufer-fein')).scene;
  // Kimodo30. Die gespielte Mischung enthält bereits beide Gangspuren,
  // ihre gemeinsame Phase und die Eintrittsblende. Noch kein Blick,
  // keine Griff- oder Fußbindung, kein Gelenkausgleich.
  class MitVorlage extends PosenTraegheit {
    override nachMixer(dt:number) {
      super.nachMixer(dt);
      aufnahme!(scene);
    }
  }
  // Im Sprung läuft eine eigene Aufnahme über der Mischerspur.
  class MitSprung extends Kimodosprung {
    override schritt(...werte:Parameters<Kimodosprung['schritt']>) {
      super.schritt(...werte);
      if(this.flugrichtung!==undefined) aufnahme!(scene);
    }
  }
  menschlicheMasse(scene,'w');
  bereiteSkelett(scene,'w');
  const quelle = mitVideoclips((await lade('held-clips')).animations,(await lade('held-clips-video')).animations);
  const bestand = [...haltungFuer(quelle,scene,'w',true),...(await lade('held-clips-aufnahmen')).animations];
  type Datei = Parameters<typeof kimodoBank>[1];
  const heldClips = [...kimodoBank(bestand, await lade('held-clips-kimodo') as unknown as Datei,
    await lade('held-clips-antritt') as unknown as Datei,(await lade('held-clips-sprung')).animations),
    ...(await lade('held-clips-schritt')).animations];
  if(!vorher && process.argv.includes('--clip')) pruefeClips(scene.clone(),heldClips);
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
    fuehrung={schritt:()=>0,lies:()=>{}};
    loese() {}
    schritt() {}
  }
  const hand = (n:string)=>scene.getObjectByName('hand_'+n)!;
  // Gleicher Messpunkt wie in kimodoausweichen.test.ts. Die gesamte
  // Knotenmatrix einschließlich des gleitenden Axtgriffs mitnehmen.
  const spitze = (art:WaffenArt)=>waffen[art].localToWorld(
    new THREE.Vector3(0,FIGUR.kimodo.ausweichschritt.schaft[art][0],0));
  const clipLage=new THREE.Quaternion();
  let handUeberKopf=false;
  let vorKorrektur:THREE.Vector3|undefined, vorGriff:THREE.Vector3|undefined;
  const blaetter=['l','r'].map(s=>scene.getObjectByName('clavicle_'+s)!);
  const glieder:THREE.Object3D[]=[];
  scene.traverse(b=>{ if(/^(thumb|index|middle|ring|pinky)_0[123]_/.test(b.name)) glieder.push(b); });
  assert.equal(glieder.length,30);
  const roh:Vorher={lauf:0,ober:0,elle:0,stielgriff:false,blatt:blaetter.map(()=>new THREE.Quaternion()),finger:glieder.map(()=>new THREE.Quaternion()),
    ort:new THREE.Vector3(),lage:new THREE.Quaternion()};
  // Der rechte Arm vor der ersten Waffen-IK ist die Vorlage des laufenden Mixers.
  class MitAufnahme extends Kimodowaffe {
    override schritt(...werte:Parameters<Kimodowaffe['schritt']>) {
      const punkt=(n:string)=>scene.getObjectByName(n+'_r')!.getWorldPosition(new THREE.Vector3());
      const oben=punkt('lowerarm').sub(punkt('upperarm')).applyAxisAngle(new THREE.Vector3(0,1,0),-werte[3]);
      roh.ober=Math.atan2(-oben.z,-oben.y);
      roh.elle=oben.angleTo(punkt('hand').sub(punkt('lowerarm')).applyAxisAngle(new THREE.Vector3(0,1,0),-werte[3]));
      super.schritt(...werte);
    }
  }
  class MitVergleich extends Kimodoanatomie {
    constructor(...args:ConstructorParameters<typeof Kimodoanatomie>) {
      super(...args);
      // Die Stoffkorrektur kann das Schlüsselbein vor der Kopplung
      // mitnehmen. Nur die zusätzliche Drehung um seine Längsachse prüfen.
      const frei=this.jacke.frei.bind(this.jacke);
      this.jacke.frei=s=>{
        const ergebnis=frei(s), i=s==='l'?0:1;
        roh.blatt[i].copy(blaetter[i].quaternion).normalize();
        return ergebnis;
      };
      const schritt=this.fuehrung.schritt.bind(this.fuehrung);
      this.fuehrung.schritt=(...werte)=>{
        roh.griff=werte[0];
        roh.lauf=werte[2]?werte[4].lauf:0;
        if(werte[0]) {
          werte[0].waffe.getWorldQuaternion(clipLage).normalize();
          handUeberKopf=hand('r').getWorldPosition(new THREE.Vector3()).y>
            scene.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3()).y;
        }
        vorGriff=werte[1]?spitze(werte[1]):undefined;
        return schritt(...werte);
      };
    }
    override schritt(...werte:Parameters<Kimodoanatomie['schritt']>) {
      blaetter.forEach((b,i)=>roh.blatt[i].copy(b.quaternion).normalize());
      glieder.forEach((b,i)=>roh.finger[i].copy(b.quaternion));
      const [waffe,griff,,,,art]=werte;
      roh.stielgriff=griff>0;
      vorKorrektur=undefined;
      if(waffe && art==='hieb') {
        vorKorrektur=vorGriff;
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
  // D1463, Blatt 1 Nr. 23. Nur ein Abstand zwischen Daumen und
  // Zeigefinger sagt nichts über die Öffnung zum Handteller aus.
  const haut=new Map<string,(()=>THREE.Vector3)[]>();
  const rumpf:(()=>THREE.Vector3)[]=[];
  const schneidetRumpf=pruefeNetzschnitt(scene);
  if(!vorher) scene.traverse(m=>{
    if(!(m instanceof THREE.SkinnedMesh) || /Schatten/.test(m.name)) return;
    const {skinIndex}=m.geometry.attributes;
    for(let i=0;i<skinIndex.count;i++) {
      const n=m.skeleton.bones[skinIndex.getX(i)].name;
      const ort=()=>m.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(m.matrixWorld);
      if(/^(pelvis|spine_0[123]|thigh_r|calf_r)$/.test(n)) rumpf.push(ort);
      if(!/^(hand|(?:index|middle|ring|pinky)_03)_[lr]$/.test(n)) continue;
      if(!haut.has(n)) haut.set(n,[]);
      haut.get(n)!.push(ort);
    }
  });
  const hautpunkte=(name:string)=>haut.get(name)!.map(p=>p());
  const sprintfaust=new Set<string>();
  const pruefeFaust=(s:string)=>{
    const teller=hautpunkte('hand_'+s);
    const kuppen=['index','middle','ring','pinky'].map(n=>hautpunkte(n+'_03_'+s));
    const quer=new THREE.Vector3(1,0,0).applyQuaternion(scene.getObjectByName('index_03_'+s)!.getWorldQuaternion(new THREE.Quaternion()));
    const breite=kuppen[0].map(v=>v.dot(quer));
    const luecke=Math.max(...kuppen.map(ps=>Math.sqrt(Math.min(...ps.flatMap(v=>teller.map(p=>v.distanceToSquared(p)))))));
    if(luecke<(Math.max(...breite)-Math.min(...breite))/2) sprintfaust.add(s);
  };
  const vorherLinks=new THREE.Quaternion();
  for (const waffe of ['ohne',...arten] as const) {
    griffe.forEach(g=>g.loese());
    ruhe.forEach(zurueck=>zurueck());
    gruppe.updateMatrixWorld(true);
    const k = new Kimodoschritt(tragen||aufnahme?BEWEGUNG.laufen.rennen.kimodo:RENNEN);
    const sw = {kimodo:k,tempo:0,phase:0,wasser:trockeneWasserbewegung(),haende:{traegt:false},laufwinkel:0,
      sprintbahn:false,bremst:false,kurve:false,bahn:0,ausdauerAnteil:1};
    const kampf:{current:unknown}={current:null};
    const spruenge = {current:neueLuft()}, aufsetzen = {current:neueLandung()};
    let schritt!: (szene:object,dt:number)=>void;
    const lies = einhaengen({...gemeinsam, Kimodowaffe:tragen?MitAufnahme:Kimodowaffe, scene, heldClips, waffen, griffe:{current:griffe},
      PosenTraegheit:aufnahme?MitVorlage:PosenTraegheit,
      Kimodosprung:aufnahme?MitSprung:Kimodosprung,
      Kimodostand:vorher ? StandVorher : Kimodostand, Kimodoanatomie:vorher ? OhneKorrektur : MitVergleich,
      gruppe:{current:gruppe}, rollansicht:{current:rollansicht}, reiter:{current:reiter}, wasserGruppe:{current:wasser},
      gier:{current:0}, schritt:{current:sw}, kampf, luft:spruenge, landung:aufsetzen, fuss:{current:{}},
      useSpielbild:(f:typeof schritt)=>{schritt=f;},
    });
    const probe:Plan[]=[freiPlaene[0],{name:'gehen',bilder:216,lauf:216,tempo:1.4},
      {name:'laufen',bilder:216,lauf:216,tempo:GEHEN},
      {name:'sprint_halt',bilder:216,lauf:216,tempo:BEWEGUNG.laufen.rennen.kimodo},
      ...(waffe==='ohne'?[]:kampfPlaene.slice(1,3)),
      ...(waffe==='axt'||waffe==='speer'?[{name:'nah',bilder:120,ziehenAb:6,leichtAb:60}]:[]),
      // kz2.png. Ziehen bei 0,3 s und Hieb bei 1,5 s bzw.
      // Ziehen bei 0,1 s und W ab 0,4 s, Bildnummern ab null.
      ...(waffe==='axt'?[{name:'kz_hieb',bilder:172,ziehenAb:18,leichtAb:90}]:[]),
      ...(waffe==='axt'||waffe==='klinge'?[{name:'kz_lauf',bilder:216,ziehenAb:6,laufAb:24,lauf:216,tempo:GEHEN}]:[]),
      // la2.png Zeilen 1 und 3, 2 bzw. 3, J und I bei 3,2 s.
      ...(waffe==='axt'||waffe==='speer'?[{name:'kz_lang',bilder:300,ziehenAb:18,leichtAb:90,schwerAb:192}]:[])];
    const vergleich=[...probe.slice(2,4),...(waffe==='axt'?[probe[probe.length-1],kampfPlaene[1]]:[]),...freiPlaene.filter(p=>p.sektor!==undefined || p.name==='sprung')];
    for (const plan of aufnahme ? vergleich : tragen ? probe : waffe==='ohne' ? [...freiPlaene,schraegerSprung] : [...freiPlaene,...kampfPlaene]) {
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
      let folge=armfolge();
      const mitArmen=/leicht|schwer|block|hieb|rolle|schritt|nah|kz_lang/.test(name);
      let schlaege=0;
      const tiefen:number[]=[];
      let letzteElle:THREE.Vector3|undefined, letzterDrall:number|undefined;
      for(let i=-30;i<plan.bilder;i++) {
        const gezogen = waffe!=='ohne' && (plan.ziehenAb===undefined || i>=plan.ziehenAb);
        if (sektor!==undefined && i===(name==='rolle'?48:14)) {
          const winkel=sektor*Math.PI/4;
          puffere(s,'schritt',-Math.sin(winkel),-Math.cos(winkel));
        }
        if (i===plan.leichtAb || name==='leicht' && [6,36,72].includes(i) ||
          sektor!==undefined && name.endsWith('_hieb') && i===(sektor?44:62)) puffere(s,'leicht');
        if (i===plan.schwerAb || name==='schwer' && i===6) puffere(s,'schwer');
        if (name==='block' && i===6 || name.endsWith('_block') && i===(sektor?44:62)) assert.ok(setzeBlockAn(s),name);
        if (i===(name==='block'?60:95)) loeseBlock(s);
        const rollt = s.phase==='rolle';
        simuliere(welt,dt);
        if (!rollt && s.phase==='rolle') rollen++;
        if(s.phase==='aktiv') schlaege|=i<(plan.schwerAb??Infinity)?1:2;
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
        const soll = frei(s) && plan.lauf && i>=(plan.laufAb??6) && i<plan.lauf ? plan.tempo ?? (plan.sprint ? RENNEN : GEHEN) : 0;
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
        const [art,clip,clipzeit,scheitel]=lies();
        if(aufnahme) {
          roh.clipzeit=clipzeit;
          roh.sprintzeit=k.sprintAnteil>=1-1e-6 && k.cmu?k.zeit:undefined;
          bild(name,waffe,i,scene,art,tritt ? s.schrittBlick! : sw.laufwinkel,s.phase,tritt,sw.tempo,clip,gezogen ? waffe:undefined,bindung,roh,fokus);
          continue;
        }
        const melde:Meldung=(merkmal,wert,grenze)=>{
          const id=waffe+' '+name+' '+merkmal;
          assert.ok(Number.isFinite(wert),id);
          if(wert>grenze && wert>(grenzen.get(id)?.wert??-Infinity)) grenzen.set(id,{bild:i,wert,grenze});
        };
        // lb3.png. Die Spitze erkennt keine Drehung um Y. Die lokale
        // Schneide nach der kürzesten Kippung auf dieselbe Achse vergleichen.
        if(!vorher && gezogen && art==='hieb' && (clipzeit>=scheitel || s.phase!=='vorlauf')) {
          const lage=waffen[waffe].getWorldQuaternion(new THREE.Quaternion()).normalize();
          const achse=new THREE.Vector3(0,1,0).applyQuaternion(lage);
          const kippen=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0).applyQuaternion(clipLage),achse);
          const soll=new THREE.Vector3(-1,0,0).applyQuaternion(clipLage).applyQuaternion(kippen);
          const ist=new THREE.Vector3(-1,0,0).applyQuaternion(lage);
          const dreh=Math.atan2(soll.clone().cross(ist).dot(achse),soll.dot(ist))/GRAD;
          melde('Blatt '+s.phase+' Grad',Math.abs(dreh),s.phase==='erholung'?25:10);
          if(letzterDrall!==undefined) {
            const sprung=Math.abs(dreh-letzterDrall);
            melde('Blattsprung Grad',Math.min(sprung,360-sprung),anatomie.handwechsel.schlag*dt);
          }
          letzterDrall=dreh;
        } else letzterDrall=undefined;
        if(art==='rolle'||art==='luft') {
          if(!vorher && gezogen && waffe!=='klinge') melde('Schnitt cm',9-100*armprobe(scene,false).luft,0);
          folge=armfolge();
        }
        // Die Schutzhand vor dem Gesicht und der hohe Ellbogen gehören
        // in der Schulterrolle zur Aufnahme. Die Hiebregeln beginnen
        // wieder mit dem Vorlauf, auch bei direktem Anschluss.
        if(!vorher && gezogen && waffe!=='klinge' && art!=='rolle' && art!=='luft' && (waffe==='speer' || roh.stielgriff || tritt || mitArmen)) {
          const pose=armprobe(scene,s.phase==='vorlauf');
          if(waffe==='speer') {
            const {r,zentrum,links,hoch}=pose;
            const arm=r.elle.clone().sub(r.oben);
            const elle=r.elle.clone().sub(zentrum);
            if(!handUeberKopf) {
              melde('Speer rechts Höhe cm',100*r.hub,0);
              melde('Speer rechts Schulterrahmen cm',100*arm.dot(hoch),0);
            }
            // rechts.py, speer_leicht. Zusätzlich die einzelnen leichten
            // Stöße aus nah.png und lb3.png bis zum nächsten Schlag.
            const leicht=name==='leicht' || plan.leichtAb!==undefined && i<(plan.schwerAb??Infinity);
            const vergleich=name==='leicht' && i>=60 && i<=110;
            if(leicht && letzteElle) melde('Speer rechts m/s',elle.distanceTo(letzteElle)/dt,8.3);
            if(leicht && s.phase==='aktiv' || vergleich) {
              const unterarm=r.hand.clone().sub(r.elle);
              melde('Speer rechts innen cm',-100*unterarm.dot(links),0);
              melde('Speer rechts vorn cm',100*unterarm.dot(hoch.clone().cross(links)),0);
            }
            letzteElle=elle;
            if(vergleich) tiefen.push(-arm.dot(hoch));
          }
          pruefeArme(pose,melde,art==='hieb'?clip:'',s.phase);
          if(mitArmen)
            folge(pose,scene,s.phase,roh.griff!,roh.stielgriff,melde,clip);
          // Foto 6 am Durchzug, zusätzlich zur allgemeinen Höhengrenze.
          if(waffe==='axt' && (name==='kz_hieb'||name==='kz_lang') && i===90+Math.round(s.schlag.vorlauf/dt)+1) {
            assert.ok(roh.stielgriff && s.phase==='aktiv','Axt in beiden Händen');
            assert.ok(pose.l.hub<0 && pose.r.hub<0,'Foto 6, beide Ellbogen unter der Schulter');
          }
        }
        if(!vorher && gezogen) {
          const schaft=new THREE.Vector3(0,-1,0).applyQuaternion(waffen[waffe].quaternion);
          assert.ok(Math.abs(schaft.y)<=Math.sin(anatomie.tragen.schraeg*Math.PI/180)+1e-8,waffe+' Griffschräge '+name+' '+i);
        }
        if(!vorher && waffe==='ohne' && name==='sprint_halt' && i>=140 && i<=158)
          for(const s of ['l','r']) if(!sprintfaust.has(s)) pruefeFaust(s);
        if(!vorher && (waffe==='klinge' || waffe==='axt') && (name==='stand'||name==='gehen_laufen'||name==='sprint_halt'||tragen && (name==='gehen'||name==='laufen'||name==='kz_lauf' && gezogen))) {
          const g=waffen[waffe], lage=g.getWorldQuaternion(new THREE.Quaternion());
          const schneide=new THREE.Vector3(-1,0,0).applyQuaternion(lage);
          const blatt=new THREE.Vector3(0,-1,0).applyQuaternion(lage);
          const seit=Math.asin(THREE.MathUtils.clamp(blatt.x,-1,1))/GRAD;
          melde('seitlich °',Math.abs(seit),25);
          if(i>(plan.ziehenAb??0)) melde('seitlich °/s',Math.abs(seit-seitAlt)/dt,200);
          seitAlt=seit;
          // Der Frontblick in kz2 verkürzt eine nach vorne zeigende
          // Klinge. Zusätzlich die wirkliche Ebene im Doppelschritt
          // prüfen, mit der Winkeltoleranz der Standprobe unten.
          if(name==='kz_lauf' && i>=108) melde('Laufebene °',Math.abs(seit),3);
          const h=hand('r').getWorldQuaternion(new THREE.Quaternion());
          assert.ok(schneide.y<0 && schneide.x>0 && blatt.z<0,waffe+' Schneide '+name+' '+i);
          assert.ok(new THREE.Vector3(0,0,1).applyQuaternion(h).z<0 && new THREE.Vector3(-1,0,0).applyQuaternion(h).x<0);
          if(waffe==='axt' && roh.lauf===1) {
            const [kopf,ende]=FIGUR.kimodo.ausweichschritt.schaft.axt;
            const ort=griffpunkt(roh.griff!,hand('r'));
            melde('Axt Schwerpunkt m',Math.abs(ort.y-kopf-axtmasse.spitze+axtmasse.schwerpunkt),anatomie.waffenarm.eindringen);
            assert.ok(g.localToWorld(new THREE.Vector3(0,ende,0)).z>scene.getObjectByName('pelvis')!.getWorldPosition(new THREE.Vector3()).z);
          }
          if(name==='stand') {
            assert.ok(Math.abs(Math.atan2(-blatt.y,-blatt.z)*180/Math.PI-anatomie.tragen[waffe])<3,waffe+' Winkel '+Math.atan2(-blatt.y,-blatt.z)*180/Math.PI);
            if(waffe==='axt') assert.ok(g.worldToLocal(hand('r').getWorldPosition(new THREE.Vector3())).y<0);
          }
          // Trennebene wie in kimodo30. Bei überlappender Seitenprojektion
          // zusätzlich die vollständigen Dreiecke beider Netze prüfen.
          if(tragen || i===32 || name!=='stand' && i>=100 && i<=160 && i%4===0) {
            assert.ok(rumpf.length);
            const innen=new THREE.Box3().setFromObject(g,true).min.x;
            const aussen=rumpf.reduce((x,p)=>Math.max(x,p().x),-Infinity);
            if(!(aussen<innen)) {
              melde('X-Trennebene mm',Math.max(Number.EPSILON,1000*(aussen-innen)),0);
              assert.ok(!schneidetRumpf(g),waffe+' Netzschnitt '+name+' '+i);
            }
          }
        }
        // Den langen Schaft beidseits des Griffs gegen dieselben
        // Dreiecke prüfen, auch wenn seine Achse exakt waagerecht ist.
        if(tragen && waffe==='speer' && roh.lauf===1 && (name==='laufen'||name==='sprint_halt'))
          assert.ok(!schneidetRumpf(waffen.speer),'Speer Netzschnitt '+name+' '+i);
        if(!vorher && waffe==='speer' && (name==='stand'||name==='gehen_laufen'||name==='sprint_halt')) {
          if(!roh.lauf) assert.ok(vorGriff && spitze('speer').distanceTo(vorGriff)<1e-6,'Speerspitze beim Tragen '+name+' '+i);
          if(roh.lauf===1) {
            const g=waffen.speer,lage=g.getWorldQuaternion(new THREE.Quaternion());
            const achse=new THREE.Vector3(0,-1,0).applyQuaternion(lage);
            melde('Speerschaft waagerecht °',achse.angleTo(new THREE.Vector3(0,0,-1))/GRAD,3);
            const griff=griffpunkt(roh.griff!,hand('r'));
            melde('Speer Schwerpunkt m',Math.abs(griff.y+schwerpunkt),anatomie.waffenarm.eindringen);
          }
        }
        if(!vorher && waffe==='speer' && (name==='leicht'||name==='schwer')) {
          const links=hand('l').getWorldQuaternion(new THREE.Quaternion()).normalize();
          const grenze=anatomie.schulter.tempo+anatomie.ellbogen.tempo+anatomie.unterarm.tempo+anatomie.handwechsel.schlag;
          if(i) assert.ok(links.angleTo(vorherLinks)*60*180/Math.PI<grenze,'Umschlagen '+name+' '+i);
          vorherLinks.copy(links);
          if(i===74 || s.phase==='aktiv') {
            const griff=griffe.find(g=>g.waffe===waffen.speer)!;
            const [a,b]=griff.lagen.l!;
            const p=new THREE.Vector3().fromArray(a.ort).lerp(new THREE.Vector3().fromArray(b.ort),griff.schraegLinks);
            waffen.speer.worldToLocal(hand('l').localToWorld(p));
            const radius=p.y<-.745?.0142:.0165; // tools/waffenentwurf.py, Fanggabel
            assert.ok(roh.stielgriff && Math.hypot(p.x,p.z)<radius,'Speergriff '+name+' '+i+' '+Math.hypot(p.x,p.z));
          }
        }
        if(!vorher && gezogen && (art==='rolle'||tritt) && s.phase!=='aktiv') {
          // Die Sollbahn der alten Hut war keine Aufnahme. Der Griff
          // muss auf der Handachse der jetzt tatsächlich gespielten
          // Rolle bzw. des Schritts sitzen, auch am losen Speerschaft.
          const g=roh.griff!, [a,b]=g.kimodoLagen.r;
          const achse=new THREE.Vector3(0,-1,0).applyQuaternion(g.waffe.quaternion);
          const richtung=new THREE.Vector3().fromArray(a.vorn);
          const winkel=richtung.angleTo(achse);
          const gesamt=richtung.angleTo(new THREE.Vector3().fromArray(b.vorn));
          const t=Math.sin(winkel)/(Math.sin(winkel)+Math.sin(gesamt-winkel));
          const punkt=new THREE.Vector3().fromArray(a.ort).lerp(new THREE.Vector3().fromArray(b.ort),t);
          g.waffe.worldToLocal(hand('r').localToWorld(punkt));
          melde('Hautgriff rechts m',Math.hypot(punkt.x,punkt.z)*g.waffe.scale.y,anatomie.waffenarm.eindringen);
        }
        if(!vorher && gezogen && (art==='hieb'||art==='block'||s.phase==='aktiv')) {
          const vorher=art==='hieb'||s.phase==='aktiv'?vorKorrektur:vorGriff;
          assert.ok(vorher,waffe+' '+name+' Bild '+i+' ohne Waffenbahn');
          const weg=spitze(waffe).distanceTo(vorher);
          const grenze=s.phase==='aktiv'?.05:.25;
          if(weg>grenze) bahnfehler.push(waffe+' '+name+' Bild '+i+' '+s.phase+' Spitze '+weg+' m');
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
      if(!vorher && waffe==='speer' && name==='leicht') {
        // Im Mittel näher an den 20 cm aus kimodo27 als an Schulterhöhe.
        assert.equal(tiefen.length,51);
        const tiefe=tiefen.reduce((a,b)=>a+b)/tiefen.length;
        assert.ok(Math.abs(tiefe-anatomie.armfreiheit.speertiefe)<tiefe,'Speer rechts Tiefe in m '+tiefe);
      }
      if(sektor!==undefined) assert.ok(phasen.has(sektor?'schritt':'rolle'),name);
      if(name.endsWith('block')) assert.ok(phasen.has('block'),name);
      if(name==='nah'||name==='leicht'||name==='schwer'||name.endsWith('_hieb')) assert.ok(phasen.has('aktiv'),name);
      if(plan.schwerAb!==undefined) assert.equal(schlaege,3,'Beide Trefferphasen aus la2.png');
      if(plan.ab!==undefined) assert.ok(luft.nr>0,name);
    }
  }
  if(!vorher && !aufnahme) assert.equal(sprintfaust.size,2,'Sprintfaust beidseits, alle Kuppen innerhalb einer halben Fingerbreite');
  for(const [id,p] of grenzen) console.error(id,'Bild',p.bild,p.wert.toFixed(3),'Grenze',p.grenze);
  assert.equal(grenzen.size,0);
  assert.deepEqual(bahnfehler,[],'Waffenbahn vor und nach Griff und Anatomie\n'+bahnfehler.join('\n'));
}

/** Die verformten Hautkanten prüfen, auch zwischen den Ecken. Die
 * Aufrufer geben das Bezugssystem (Hand oder tatsächlicher Stiel) vor. */
export function fingerhaut(scene:THREE.Object3D,s:'l'|'r') {
  const punkte:{name:string;ort:()=>THREE.Vector3}[]=[];
  const innen=new THREE.Matrix4();
  const kanten:[number,number][]=[];
  scene.traverse(m=>{
    if(!(m instanceof THREE.SkinnedMesh) || /Schatten/.test(m.name)) return;
    const {position,skinWeight,skinIndex}=m.geometry.attributes;
    const nr=new Map<number,number>();
    for(let i=0;i<position.count;i++) {
      let j=0;
      for(let k=1;k<4;k++) if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,j)) j=k;
      const name=m.skeleton.bones[skinIndex.getComponent(i,j)].name;
      if(name.endsWith('_'+s) && /^(index|middle|ring|pinky|thumb)_/.test(name)) {
        nr.set(i,punkte.length);
        punkte.push({name,ort:()=>m.applyBoneTransform(i,new THREE.Vector3().fromBufferAttribute(position,i)).applyMatrix4(m.matrixWorld).applyMatrix4(innen)});
      }
    }
    const index=m.geometry.index!;
    for(let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
      const a=nr.get(index.getX(i+j)), b=nr.get(index.getX(i+(j+1)%3));
      if(a!==undefined && b!==undefined) kanten.push([a,b]);
    }
  });
  assert.ok(punkte.length>0 && kanten.length>0);
  const linie=new THREE.Line3(), punkt=new THREE.Vector3(), nullpunkt=new THREE.Vector3();
  function abstand(quer:THREE.Vector3[]) {
    let d=Infinity;
    for(const v of quer) d=Math.min(d,v.lengthSq());
    for(const [a,b] of kanten) {
      if(quer[a].equals(quer[b])) continue;
      linie.set(quer[a],quer[b]).closestPointToPoint(nullpunkt,true,punkt);
      d=Math.min(d,punkt.lengthSq());
    }
    return Math.sqrt(d);
  }
  return {innen,punkte,abstand};
}
