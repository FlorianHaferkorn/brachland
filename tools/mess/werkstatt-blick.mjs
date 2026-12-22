// Kein Spielbenchmark. Beide Fassungen laufen mit derselben Clipphase und Beleuchtung.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { legeGestaltAn } from '../../src/spieler/held.ts';
import { fuchsClipAmOrt } from '../../src/world/spuerfuchs-bewegung.ts';

const suche = s => document.querySelector(s);
const meldung = suche('output');
const profile = [
  {winkel:Math.PI+.38, mitte:[0,0.9,0], detail:[0,1.39,0], hoehe:2.08, faktor:2.4, clips:['Idle','Koerper_Laufschritt','Koerper_Sprint','Roll'], namen:['Ruhe','Lauf','Sprint','Rolle']},
  {winkel:2.23, mitte:[0,0.4,0], detail:[0,0.385,-0.26], hoehe:1.04, faktor:1.72, clips:['Schritt','Trab','Halt','Absprung_Landung_Gefaelle','Wende_Gefaelle'], namen:['Schritt','Trab','Halt','Sprung','Wende']},
  {winkel:2.55, mitte:[0,1.26,0], detail:[0,1.33,-2.16], hoehe:4.7, faktor:1.84, clips:['Stauen','Stroemen','Faeulnis','Geheilt','Wehrhaltung'], namen:['Stauen','Strömen','Fäulnis','Geheilt','Wehrhaltung']},
];
async function start() {
  const flaeche = suche('main');
  const knoepfe = [...document.querySelectorAll('#wahl button')];
  const anzahl = knoepfe.length, duo = anzahl===2;
  const pause = suche('#pause');
  if (duo) {
    Object.assign(profile[1], {winkel:-2.06, mitte:[0,.274,0], detail:[0,.443,-.353], hoehe:.75, faktor:2.22});
    Object.assign(profile[0], {detail:[0,1.606,-.035],faktor:4.7});
  }
  const rohbau = Number(flaeche.dataset.rohbau);
  const ziele = JSON.parse(suche('#ziele').textContent);
  suche('#ziele').remove();
  const vorlage = suche('aside');
  const ausschnitt = suche('aside svg');
  const bildquelle = suche('aside image');
  const ton = new T.MeshStandardMaterial({color:0x9d958a,roughness:.82,side:T.DoubleSide});
  let zeigtZiel = !duo && ziele.length>0;
  const zielwinkel = [Math.PI,-1.77,Math.PI-.19];
  function zeigeVorlage() {
    vorlage.hidden = !zeigtZiel;
    suche('#ziel').setAttribute('aria-pressed',String(zeigtZiel));
    if (!zeigtZiel) return;
    const [breite,hoehe] = [[1536,1024],[1536,1024],[1672,941]][figur];
    if (bildquelle.dataset.figur !== String(figur)) {
      bildquelle.dataset.figur = String(figur);
      bildquelle.setAttribute('width',breite);
      bildquelle.setAttribute('height',hoehe);
      bildquelle.setAttribute('href','data:image/png;base64,'+ziele[figur]);
    }
    // Das Blatt der Brachgängerin enthält vier Ansichten und darunter fünf Einzelheiten.
    const fenster = figur===0 ? (nah?[0,606,334,418]:[0,0,427,599]) :
      duo ? (nah?[1030,48,506,361]:[0,50,612,362]) : [0,0,breite,hoehe];
    ausschnitt.setAttribute('viewBox',fenster.join(' '));
    const schnitt = suche('#schnitt rect');
    ['x','y','width','height'].forEach((name,i)=>schnitt.setAttribute(name,fenster[i]));
  }
  const renderer = new T.WebGLRenderer({canvas:suche('canvas'), antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  if (duo) renderer.toneMappingExposure=.84;
  const szene = new T.Scene(), kamera = new T.PerspectiveCamera(28,1,.01,100);
  const filter = new T.PMREMGenerator(renderer);
  const himmel = suche('#himmel');
  const draussen = !!himmel.textContent;
  if (draussen) {
    // Feste Lichtquellen erlauben das Prüfen von Glanz und Schatten beim Drehen.
    const bild = new HDRLoader().parse(Uint8Array.from(atob(himmel.textContent),c=>c.charCodeAt(0)).buffer);
    const hdr = new T.DataTexture(bild.data,bild.width,bild.height,T.RGBAFormat,bild.type);
    hdr.colorSpace=bild.colorSpace;
    hdr.flipY=bild.flipY;
    hdr.needsUpdate=true;
    szene.environment=filter.fromEquirectangular(hdr).texture;
    szene.environmentIntensity=1.13;
    hdr.dispose();
  } else {
    const umgebung = new RoomEnvironment();
    szene.environment = filter.fromScene(umgebung, .04).texture;
    szene.environmentIntensity = .52;
    umgebung.dispose();
  }
  himmel.remove();
  filter.dispose();
  for (const [farbe, staerke, x,y,z] of draussen ? [] : [[0xffebce,2.4,-3,4,3],[0xc4e4ff,3.8,2,2,-3]]) {
    const licht = new T.DirectionalLight(farbe,staerke);
    licht.position.set(x,y,z);
    kamera.add(licht);
    licht.target.position.z = -3;
    kamera.add(licht.target);
  }
  szene.add(kamera);
  szene.add(new T.HemisphereLight(0xfff9ef,0x927c63,draussen?.54:.72));
  if (duo) {
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    const sonne = new T.DirectionalLight(0xfff2dc,draussen?2.75:1.25);
    if (draussen) sonne.position.set(-2.2,2.4,-3.6);
    else sonne.position.set(-2,5,-2);
    sonne.castShadow=true;
    sonne.shadow.mapSize.set(2048,2048);
    Object.assign(sonne.shadow.camera,{left:-1.6,right:1.6,top:2.2,bottom:-1.0,near:1,far:10});
    sonne.shadow.normalBias=.001;
    if (draussen) sonne.shadow.radius=3;
    sonne.shadow.bias=-.0002;
    const boden = new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.45}));
    boden.rotation.x=-Math.PI/2;
    boden.receiveShadow=true;
    szene.add(sonne,boden);
  }
  const daten = JSON.parse(suche('#daten').textContent);
  suche('#daten').remove();
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const lade = async quelle => {
    const bytes = Uint8Array.from(atob(quelle), c=>c.charCodeAt(0));
    return lader.parseAsync(bytes.buffer,'');
  };
  const bank = await lade(daten.pop());
  const modelle = await Promise.all(daten.map(async (d,i) => {
    const glb = await lade(d);
    const objekt = glb.scene;
    objekt.visible = false;
    szene.add(objekt);
    // Ein Formversuch hat noch keine Kleidungsvarianten, Gelenke oder Spielclips.
    if (i===rohbau) return {objekt};
    // Gleicher linearer Grundton wie bei der Laufzeitkorrektur in Marionette.tsx.
    if (!duo && i%3 === 1) objekt.traverse(o=>{
      if (o.isMesh && o.material.name==='Abgestorbene trockene Hautflecken')
        o.material.color.setRGB(.29,.18,.12);
    });
    if (i%anzahl === 0 && (!duo || (i>=anzahl && !glb.animations.length))) legeGestaltAn(objekt, {name:'Wanderin',geschlecht:'w',koerper:'w',kleid:'waldlaeufer',
      haar:'Long',bart:false,haut:.4,haarfarbe:'#4a3020'}, 'oberflaeche');
    const mixer = new T.AnimationMixer(objekt);
    if (duo) {
      objekt.traverse(o=>{ if(o.isMesh) { o.castShadow=true; o.receiveShadow=draussen; } });
      const bewegung = glb.animations.length ? glb.animations : i%anzahl===0 && objekt.getObjectByName('pelvis')
        ? profile[0].clips.map(name=>T.AnimationClip.findByName(bank.animations,name)).filter(Boolean) : [];
      if (!bewegung.length) return {objekt};
      const namen = bewegung.map(c=>profile[0].namen[profile[0].clips.indexOf(c.name)] ??
        ({Walk:'Gehen',Run:'Laufen'})[c.name] ?? c.name);
      return {objekt,mixer,namen:['Stand',...namen],clips:[null,...bewegung.map(c=>mixer.clipAction(c))]};
    }
    const clips = profile[i%3].clips.map(name => {
      const clip = T.AnimationClip.findByName(i%3 === 0 ? bank.animations : glb.animations, name);
      if (!clip) throw Error('Clip fehlt – ' + name);
      return mixer.clipAction(i%3 === 1 ? fuchsClipAmOrt(clip, name) : clip);
    });
    return {objekt,mixer,clips};
  }));
  daten.length = 0;
  let figur=0, alt=false, nah=false, spielt=true, winkel=0, neigung=.11, sek=0, zuletzt=0, aktiv;
  const auswahl = suche('select');
  function bild() {
    const p = profile[figur];
    const gesicht = !duo && zeigtZiel && figur===0 && nah;
    const ziel = new T.Vector3(...(gesicht?[0,1.61,0]:nah?p.detail:p.mitte));
    const abgleich = zeigtZiel && !nah ? [.92,.91,1][figur] : 1;
    const radius = abgleich * p.hoehe / (2*Math.tan(kamera.fov*Math.PI/360)) / (gesicht?5.4:nah?p.faktor:1) *
      Math.max(1, (nah ? [.8,1.08,1.22] : [.62,duo?1.57:1.24,1.48])[figur]/kamera.aspect);
    kamera.position.setFromSphericalCoords(radius, Math.PI/2-neigung, winkel).add(ziel);
    kamera.lookAt(ziel);
    aktiv.mixer?.setTime(sek);
    renderer.render(szene,kamera);
  }
  function wechsel() {
    if (aktiv) { aktiv.objekt.visible=false; aktiv.mixer?.stopAllAction(); }
    aktiv=modelle[figur+(alt?anzahl:0)];
    if (duo) {
      const wahl=auswahl.value;
      auswahl.replaceChildren(...(aktiv.namen??[]).map(n=>new Option(n)));
      if (aktiv.namen?.includes(wahl)) auswahl.value=wahl;
    }
    aktiv.objekt.visible=true;
    const aktion=aktiv.clips?.[auswahl.selectedIndex];
    aktion?.play();
    auswahl.hidden = !aktiv.mixer;
    pause.hidden = !aktion;
    suche('#alt').setAttribute('aria-pressed',String(alt));
    suche('#neu').setAttribute('aria-pressed',String(!alt));
    suche('#nah').setAttribute('aria-pressed',String(nah));
    zeigeVorlage();
    meldung.value = [knoepfe[figur].textContent, alt?'Vorher':datenAlt?'Nachher':'',
      aktiv.mixer ? auswahl.selectedOptions[0].text : 'Rohbau'].filter(Boolean).join(' · ');
    bild();
  }
  function waehle(i) {
    figur=i; nah=false; winkel=zeigtZiel?zielwinkel[i]:profile[i].winkel; neigung=zeigtZiel ? .025 : .11; sek=0;
    knoepfe.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    auswahl.replaceChildren(...(duo?[]:profile[i].namen).map(n=>new Option(n)));
    wechsel();
  }
  knoepfe.forEach((b,i)=>b.onclick=()=>waehle(i));
  auswahl.onchange=()=>{sek=0; wechsel();};
  suche('#alt').onclick=()=>{alt=true;wechsel();};
  suche('#neu').onclick=()=>{alt=false;wechsel();};
  suche('#nah').onclick=()=>{nah=!nah;wechsel();};
  const datenAlt = modelle.length===2*anzahl;
  if (!datenAlt) suche('#neu').hidden=true;
  suche('#ziel').onclick=()=>{
    zeigtZiel=!zeigtZiel;
    winkel=zeigtZiel?zielwinkel[figur]:profile[figur].winkel;
    neigung=zeigtZiel ? .025 : .11;
    zeigeVorlage();
    bild();
  };
  suche('#ton').onclick=()=>{
    szene.overrideMaterial = szene.overrideMaterial ? null : ton;
    suche('#material').textContent=szene.overrideMaterial?'3D · OHNE TEXTUREN':'3D-MODELL';
    suche('#ton').setAttribute('aria-pressed',String(!!szene.overrideMaterial));
    bild();
  };
  suche('#start').onclick=()=>waehle(figur);
  pause.onclick=e=>{spielt=!spielt;e.currentTarget.textContent=spielt?'Pause':'Abspielen';};
  const leinwand = renderer.domElement;
  leinwand.onpointerdown=e=>leinwand.setPointerCapture(e.pointerId);
  leinwand.onpointermove=e=>{
    if (!leinwand.hasPointerCapture(e.pointerId)) return;
    winkel-=.009*e.movementX; neigung=T.MathUtils.clamp(neigung+.007*e.movementY,-1.25,1.25); bild();
  };
  waehle(rohbau>=0 ? rohbau : 0);
  new ResizeObserver(()=>{
    const w=flaeche.clientWidth, h=flaeche.clientHeight;
    if (!w || !h) return;
    kamera.aspect=w/h; kamera.updateProjectionMatrix(); renderer.setSize(w,h,false); bild();
  }).observe(flaeche);
  renderer.setAnimationLoop(ms=>{
    if (spielt && aktiv.mixer && !pause.hidden) {sek+=Math.min(.1,(ms-zuletzt)/1000);bild();}
    zuletzt=ms;
  });
}
start().catch(e=>{meldung.value='Vorschau konnte nicht starten – '+e.message;console.error(e);});
