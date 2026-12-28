/** D1721 Runde 5a. Zuordnung wie tools/hausbau/stoffe.py und D298/D365.
 * Farbe in sRGB, alle übrigen Kanäle linear, V nach oben (OpenGL). */
import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
import { mitHauslicht } from './hauslicht.js';
import { glasbaumkarte, mitHausglas } from './hausglas.js';
import { ladeBild } from './bildspeicher.js';
import { wertrauschen } from './wandschaden.js';

export interface Stoffprobe { relief: boolean; ao: boolean; stoff: boolean; karte: string|null }
const PUTZ_M = { kalk:1.65, grob:1.45 } as const;

async function karten(basis: string) {
  function bild(name: string, farbe: boolean, wiederholen = false) {
    return new Promise<THREE.Texture>((fertig,fehlt)=>ladeBild(basis+name+'.webp',t=>{
      t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.flipY = true;
      if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      fertig(t);
    },fehlt));
  }
  async function putz(name:string) {
    const [map,normalMap] = await Promise.all([bild(name+'-Diffuse',true,true),bild(name+'-nor_gl',false,true)]);
    return {map,normalMap};
  }
  const [map,normalMap,roughnessMap,hoehe,kalk,grob] = await Promise.all([
    bild('hof-scans',true),bild('hof-scans-nor',false),bild('hof-scans-arm',false),bild('hof-scans-hoehe',false),
    putz('dorf-1684-white_rough_plaster'),putz('dorf-1684-grey_plaster_02'),
  ]);
  return {fest:{map,normalMap,roughnessMap},kalk,grob,glas:{},hoehe};
}
const vorrat = new Map<string,ReturnType<typeof karten>>();

/** Je Haus vier Wände à 256 × 128. R Bank- und Balkenablauf, G Schlagregenflecken,
 * B Höhe der Kalkkruste, A kapillarer Saum. 0,135 m und 0,83 m aus
 * stoffe.py/fensterlauf, Frequenzen in 1/m wie dort optische Setzungen. */
function wandkarte(b:Hausblatt) {
  const daten = new Uint8Array(512*256*4);
  const eg = b.raster.filter(x=>x!==b.tuer.x), f=b.fenster;
  for (let seite=0;seite<4;seite++) {
    const breite = seite%2 ? b.breite : b.laenge, saat=b.saat+seite*7;
    // Gleiche Teilung wie in bau.py. Laufspuren nur unter den eingespannten
    // Köpfen an Süd- und Westwand, ab Unterkante abwärts (Setzung 0,68 m).
    const feld = breite/Math.max(1,Math.round(breite/b.laube.feld));
    for (let j=0;j<128;j++) {
      const h = (j+.5)/128*b.traufe, oben = h>b.geschoss;
      const fall = b.geschoss-b.laube.balken-h;
      const bank = oben ? b.geschoss+f.oben : f.bruestung;
      const achsen = !seite ? (oben ? b.raster : eg) : seite===1 && !oben ? [breite/2] : [];
      for (let i=0;i<256;i++) {
        const x = (i+.5)/256*breite;
        let lauf=0;
        if (h<=bank && bank-h<.83) for (const mitte of achsen) {
          const rand=Math.abs(Math.abs(mitte-x)-f.breite/2);
          lauf=Math.max(lauf,(1-THREE.MathUtils.smoothstep(rand,.014,.135))*(1-THREE.MathUtils.smoothstep(bank-h,.07,.83)));
        }
        if (seite<2 && fall>=0 && fall<.68) {
          const rand = Math.abs(x-Math.round(x/feld)*feld);
          lauf=Math.max(lauf,(1-THREE.MathUtils.smoothstep(rand,.025,b.laube.balken))
            *(1-THREE.MathUtils.smoothstep(fall,.04,.68)));
        }
        const grob=wertrauschen(1.75*x,1.75*h,saat), fein=wertrauschen(14*x,14*h,saat+1);
        const k=4*(512*(j+128*(seite>>1))+i+256*(seite%2));
        daten[k]=Math.round(255*lauf*(.46+.54*wertrauschen(13*x,2*h,saat+2)));
        daten[k+1]=Math.round(255*(.72*grob+.28*fein));
        daten[k+2]=Math.round(255*fein);
        daten[k+3]=Math.round(255*(1-THREE.MathUtils.smoothstep(h-.42*grob,.02,.56)));
      }
    }
  }
  const t = new THREE.DataTexture(daten,512,256,THREE.RGBAFormat);
  t.magFilter=t.minFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}

const KOPF = /* glsl */ `
varying vec3 vHaus;
varying float vHimmelHaus;
varying vec3 vHausLicht;
uniform vec3 uMasse, uLaube;
uniform vec4 uNaegel;
uniform sampler2D uHausmaske;
uniform sampler2D uHaushoehe;
uniform sampler2D uUnterputz;
uniform float uGrobM;
uniform float uGlut;
`;

const MASKE = /* glsl */ `
vec2 mitte = vec2(vHaus.x-uMasse.x*.5,vHaus.z);
bool giebel = abs(mitte.x)-uMasse.x*.5 > abs(mitte.y)-uMasse.y*.5;
vec2 zelle = giebel ? vec2(1.,step(0.,mitte.x)) : vec2(0.,step(mitte.y,0.));
vec2 anteil = vec2(giebel ? .5+mitte.y/uMasse.y : vHaus.x/uMasse.x,vHaus.y/uMasse.z);
vec4 wand = texture2D(uHausmaske,(zelle+clamp(anteil,vec2(.002,.004),vec2(.998,.996)))*.5);
float feucht = wand.a;
`;

const PUTZ = /* glsl */ `
vec2 ort = uvM/uKachelM;
vec3 scan = texture2D(map,ort).rgb;
float hell = dot(scan,vec3(.2126,.7152,.0722));
// Hausmeter statt der je Dreieck verschobenen UV für den zweiten Scan.
// So stehen Ausbrüche auch über den Kachelgrenzen des Kalks zusammen.
vec2 wandM = vec2(giebel ? vHaus.z : vHaus.x,vHaus.y);
vec3 grob = texture2D(uUnterputz,wandM/uGrobM).rgb;
float korn = dot(grob,vec3(.2126,.7152,.0722));
float poren = 1.-smoothstep(.07,.28,min(korn,hell));
float schaden = .61*wand.g+.23*wand.b+.16*(1.-korn)+.12*wand.r+.09*feucht;
float pixel = max(.008,.5*fwidth(schaden));
// Zwei Schichtgrenzen im Relief. Der tiefe Ausbruch bleibt Geometrie.
float kreide = smoothstep(.636-pixel,.636+pixel,schaden);
float abtrag = smoothstep(.714-pixel,.714+pixel,schaden);
float lippe = (kreide*(1.-kreide)+abtrag*(1.-abtrag))*4.*min(1.,.018/pixel);
// Risse entlang unregelmäßiger Feuchtegrenzen (Setzung 1,6 mm).
// Unter einem Pixel bleibt nur der überdeckte Anteil der Breite.
float naht = wand.g-.56+.07*(wand.b-.5)+.028*(korn-.25);
float deckung = .0016/max(.0004,.7071*length(fwidth(wandM)));
float breite = max(.0001,fwidth(naht))*max(1.,deckung);
float riss = (1.-smoothstep(0.,breite,abs(naht)))*min(1.,deckung)*smoothstep(.33,.64,wand.b);
vec3 kalk = scan*vec3(.84,.765,.635);
vec3 sand = grob*vec3(1.12,.97,.78);
vec3 ton = art==2 ? scan*vec3(1.09,.93,.74) :
  mix(kalk*mix(vec3(1.),vec3(.78,.74,.66),kreide),sand,abtrag);
ton *= mix(vec3(1.),vec3(.56,.51,.43),(.35+.65*regen)*wand.g);
ton *= mix(vec3(1.),vec3(.29,.25,.19),wand.r);
ton *= (1.-.39*lippe)*(1.-.82*riss)*(1.-.35*poren);
float rau = .88+.10*abtrag;
float metall = 0.;
float ao = (1.-.33*poren)*(1.-.39*lippe);
// Setzungen in m. Kalkhaut 0,9 mm, abgeplatzte Lage weitere 2,8 mm.
float hoeheM = .0016*(korn-poren-riss)-.0009*kreide-.0028*abtrag;
float moos = feucht*smoothstep(.48,.75,wand.g)*max(lippe,riss);
#ifdef HAUS_RELIEF
  vec3 relief = texture2D(normalMap,ort).xyz*2.-1.;
  relief.xy *= art==2 ? 1.38 : art==1 ? .74 : 1.42;
#endif
`;

const BAUTEILE = /* glsl */ `
bool brett = (art>=8 && art<=13) || art==26;
bool ziegel = art>=5 && art<=7;
vec2 feld = ziegel ? vec2(0.) : brett ? vec2(1.) : vec2(1.,0.);
vec2 ort = uvM*.5;
// D298: 8 Brettstreifen. Die ungebrochene V-Achse läuft längs der Faser.
if (brett) ort = vec2(.08+mod(floor(los*8.),8.)*.109+uvM.x*.079,ort.y+los);
if (ziegel) ort = vec2(vHaus.x,-abs(vHaus.z)*uDachstreckung)/3.;
vec2 kachel = feld*.5+(8.+fract(ort)*1008.)/2048.;
vec2 dx = dFdx(ort)*(1008./2048.), dy = dFdy(ort)*(1008./2048.);
vec3 scan = textureGrad(map,kachel,dx,dy).rgb;
vec3 arm = textureGrad(roughnessMap,kachel,dx,dy).rgb;
float hell = dot(scan,vec3(.2126,.7152,.0722));
float rau = arm.g;
float metall = 0.;
float ao = arm.r;
float hoch = textureGrad(uHaushoehe,kachel,dx,dy).r;
float hoeheM = hoch*(brett ? .007*.87 : .002);
#ifdef HAUS_RELIEF
  vec3 relief = textureGrad(normalMap,kachel,dx,dy).xyz*2.-1.;
  relief.xy *= brett ? 1.28 : art>=16 ? .16 : 1.;
#endif
// Ableitungen vor der Werkstoffverzweigung, auch an Brettgrenzen.
vec3 flaecheHaus = normalize(cross(dFdx(vHaus),dFdy(vHaus)));
float breiteU = max(.001,fwidth(uvM.x));
float pixelM = max(.0001,length(fwidth(vHaus))*.7071);
vec3 ton;
float moos = 0.;
if (brett) {
  // Das Los bleibt auf dem Brett konstant. Ast und Spalt laufen mit
  // der Faser, auch bei gedrehten Holmen. U ist der Anteil der Breite.
  float quer = uvM.x;
  float laengs = vColor.a;
  float astX = .2+.6*fract(17.39*los);
  float astY = .16+.68*fract(47.17*los);
  float astR = length(vec2(quer-astX,2.85*(laengs-astY)));
  float ast = (1.-smoothstep(.055,.105,astR))*step(.59,fract(63.17*los));
  float ader = quer+.014*sin(19.*uvM.y+los*45.)+.024*(hoch-.5);
  float phase = ader*117.+3.*sin(ader*31.)+ast*5.;
  float faser = sin(phase)*(1.-smoothstep(1.,3.14,fwidth(phase)));
  float rissU = ader-.12-.76*fract(los*29.);
  float pixelU = max(.009,fwidth(rissU));
  float riss = (1.-smoothstep(0.,pixelU,abs(rissU)))*(.009/pixelU)
    *(1.-smoothstep(.03,.13+.56*los,laengs));
  float splitter = (1.-smoothstep(.0,.08,laengs))*smoothstep(.47,.73,1.-hoch+.16*faser);
  float grau = (art==9 ? .55 : .32)+regen*(art==9 ? .45 : .68);
  ton = mix(vec3(.132,.082,.048),vec3(.141,.122,.098),grau);
  if (art==10) ton = vec3(.29,.187,.103);
  if (art==13) {
    // Rinde mit tiefen Längsfurchen auf den erhaltenen Mantelflächen.
    float furche = 1.-smoothstep(.24,.51,hoch+.12*faser);
    ton = mix(vec3(.117,.067,.039),vec3(.032,.023,.014),furche);
    hoeheM -= .003*furche;
  }
  ton *= mix(.64,1.34,los)*clamp(.19+hell*5.25+.64*(hoch-.5),.31,1.91);
  ton *= (1.+.18*faser)*(1.-.69*ast)*(1.-.67*riss)*(1.-.49*splitter);
  hoeheM += .00038*faser-.0018*ast-.0023*riss-.003*splitter;
  if (art!=12 && art!=13) {
    // Breite Spätholzzonen bleiben stehen, wenn das feine Faserbild
    // kleiner als ein Pixel wird. Der Verlauf biegt um Astansätze ab.
    float bogen = (quer-astX)*exp(-9.*astR*astR);
    float band = (ader+.49*bogen)*(24.+14.*los)+13.*los+1.6*sin(8.*ader+los);
    float spaet = sin(band)*(1.-smoothstep(.028,.092,breiteU));
    float querRand = min(quer,1.-quer);
    float fuge = 1.-smoothstep(.008,.066+breiteU*.35,querRand);
    // Kernholz und verwitterte graue Bretter. Das Brettlos bestimmt den
    // Grundton unabhängig von der Wahl des Scanstreifens.
    float alter = fract(37.71*los);
    vec3 patina = mix(vec3(.64,.48,.36),vec3(.94,1.03,1.13),alter);
    if (art==10) patina = vec3(1.,.96,.89);
    ton *= patina * (1.+.36*spaet) * (1.-.73*fuge);
    hoeheM += .0008*spaet-.002*fuge;
    // Nur an der Laube. Niederschlag erreicht die Oberseite der Holme,
    // die gebrochene Kante und die vorspringenden Enden der Träger.
    float aussen = max(-vHaus.x,vHaus.z-uMasse.y*.5);
    float auflage = smoothstep(.47,.95,flaecheHaus.y)*smoothstep(.65,1.18,aussen);
    float kolonie = .44*wand.g+.29*(1.-hoch)+.27*wand.b+.13*regen;
    moos = auflage*smoothstep(.47,.65,kolonie)*step(uLaube.x-uLaube.y,vHaus.y)
      *(1.-step(uLaube.z+.01,vHaus.y));
    hoeheM += .004*moos;
  }
  if (art==11 || art==12 || art==26) {
    float kante = 1.-smoothstep(.002,.095,min(uvM.x,1.-uvM.x));
    float unten = 1.-smoothstep(.01,.18,vColor.a);
    float nagel = 0.;
    if (art==26) {
      float d = min(abs(vColor.a-uNaegel.x),abs(vColor.a-uNaegel.y));
      nagel = 1.-smoothstep(1.,3.,length(vec2(d,uvM.x-.5)/uNaegel.zw));
      unten = kante;
    }
    // Farbverlust folgt derselben Rille wie das Relief, auch ohne Normalenprobe.
    float abrieb = .43*(1.-hoch)+.37*(1.-ao)+.25*smoothstep(.10,.24,hell);
    float blank = smoothstep(.46,.52,abrieb+.19*kante+.14*unten+.10*regen+.42*nagel+.42*riss+.11*ast);
    vec3 lack = art==12 ? vec3(.056,.096,.119) : vec3(.038,.071,.047);
    if (art!=12) {
      // An der Westseite trifft Schlagregen selbst die geschützten
      // oberen Läden. Offene Risse verbreitern sich zu Lackinseln.
      float west = 1.-smoothstep(0.,uMasse.x*.55,vHaus.x);
      float wetter = clamp(.64*regen+.36*west,0.,1.);
      float streifen = sin(ader*44.+2.6*sin(uvM.y*4.+los*11.)+los*27.);
      float scholle = .46*wand.b+.31*(1.-hoch)+.14*streifen+.09*faser;
      float verlust = scholle+.17*wetter+.21*kante+.18*unten+.56*nagel+.32*riss+.13*ast;
      blank = max(blank,smoothstep(.52,.61,verlust));
      lack = mix(vec3(.021,.052,.034),vec3(.104,.129,.087),wetter)
        * (.76+.45*fract(los*17.));
      // Freigelegtes, ausgeblichenes Splintholz an den Abrisskanten.
      ton = mix(ton,vec3(.28,.158,.075)*(.42+hoch),.52+.22*faser);
      hoeheM -= .0006*4.*blank*(1.-blank);
    }
    ton = mix(lack*(.71+.53*hoch+.09*faser),ton,blank);
    hoeheM += .00042*(1.-blank);
  }
  ton *= 1.-.49*wand.r;
} else if (ziegel) {
  // Inneres Pfannenfeld: wie teile.falzziegel fällt der Grat zum Kopf
  // auf null. An der Traufe und am Ortgang ist er bereits Geometrie.
  float falz = max(0.,1.-uvM.y-abs(uvM.x/.13-(1.-uvM.y)));
  hoeheM += falz*vColor.a*.0255;
  float nord = 1.-smoothstep(-1.,1.,vHaus.z);
  float polster = art==7 ? 1. : smoothstep(.64,.93,1.-ao+.32*(1.-hoch)+.21*nord);
  vec3 lehm = mix(vec3(.052,.038,.029),vec3(.146,.111,.084),los);
  if (art==6) lehm = vec3(.161,.091,.053);
  ton = mix(mix(lehm,vec3(hell),.37),vec3(.061,.076,.013)*(.68+hoch),polster);
  rau = mix(.84,.97,polster);
} else if (art<=4) {
  ton = mix(vec3(hell)*vec3(1.13,1.02,.87),vec3(.184,.157,.125),.21);
  // Der Scan liefert die Fugen und gebrochenen Kanten, die Wandkarte
  // nur deren Feuchte. Kein flächiger Grünauftrag auf Bruchstein.
  moos = feucht*smoothstep(.36,.67,1.-ao+.52*(1.-hoch))*smoothstep(.23,.66,wand.g);
} else if (art<=15) {
  // Die Scheite haben den UV-Ursprung im Mark des Stamms. Nur an
  // Balkenköpfen ist der Markversatz eine gestalterische Setzung.
  vec2 mark = mod(uvM+2.,4.)-2.;
  if (art==14) mark += vec2(.08*los-.04,-.018);
  float radius = length(mark);
  // Mittlere Ringbreite 4 mm (Setzung), oberhalb der Auflösung ausmitteln.
  float ring = sin(radius*1570.8+hell*3.+1.4*sin(radius*131.))*(1.-smoothstep(.0007,.002,fwidth(radius)));
  ton = (art==14 ? vec3(.095,.062,.039) : vec3(.34,.22,.11))*(.68+hell+.25*ring);
  hoeheM += .00028*ring;
  if (art==14) {
    // Trocknungsrisse vom Rand zum Mark. Halbbreite außen bis
    // 3 mm, darunter Flächendeckung statt flimmernder schwarzer Linien.
    float spalt = 0.;
    for (int i=0;i<3;i++) {
      float winkel = 6.283185*los+float(i)*2.19+.23*sin(17.*los+float(i));
      vec2 strahl = vec2(cos(winkel),sin(winkel));
      float laenge = dot(mark,strahl);
      float quer = dot(mark,vec2(-strahl.y,strahl.x))+.0016*sin(211.*laenge+winkel);
      float halb = .003*smoothstep(.012+.014*float(i),.108,laenge);
      float k = max(pixelM,halb);
      spalt = max(spalt,(1.-smoothstep(0.,k,abs(quer)))*halb/k);
    }
    ton *= 1.-.94*spalt;
    hoeheM -= .004*spalt;
  }
} else if (art<=19) {
  ton = art==16 ? vec3(.116,.053,.025) : art==17 ? vec3(.074,.060,.048) :
        art==18 ? vec3(.32,.35,.36) : vec3(.42,.4,.37);
  ton *= .58+hell;
  metall = art==16 ? .42 : art==19 ? .88 : .7;
  rau = art==16 ? .69 : art==19 ? .31 : .49;
  hoeheM *= .12;
} else if (art<=21) {
  ton = vec3(.022,.031,.034);
  rau = .12;
} else {
  ton = art==22 ? vec3(.149,.111,.084) : art==23 ? vec3(.102,.032,.019) :
        art==24 ? vec3(.65,.56,.44) : vec3(.106,.06,.03);
  ton *= .6+hell;
  rau = .94;
}
`;

// Oberflächengradient nach Mikkelsen wie three.js bumpmap_pars_fragment.
// Ableitungen in m je Pixel auf beiden Seiten, Betrag unabhängig vom Abstand.
// Die Höhe steht bereits im Register. Keine weiteren Nachbarproben.
const RELIEF = /* glsl */ `
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
vec3 r1 = cross(sy,normal), r2 = cross(normal,sx);
float detHaus = dot(sx,r1);
vec3 gefaelle = (dFdx(hoeheM)*r1+dFdy(hoeheM)*r2)*sign(detHaus)/max(abs(detHaus),1.e-10);
mat3 hausTbn = getTangentFrame(-vViewPosition,normal,ort);
normal = normalize(hausTbn*vec3(relief.xy*faceDirection,relief.z)-gefaelle);
`;

type Gruppe = 'fest'|'glas'|'kalk'|'grob';
export async function ladeOberflaeche(basis:string,probe:Stoffprobe) {
  if (probe.stoff) glasbaumkarte();
  if (!vorrat.has(basis)) vorrat.set(basis,karten(basis).catch(e=>{ vorrat.delete(basis); throw e; }));
  const bilder = await vorrat.get(basis)!;
  let maske: THREE.DataTexture | undefined;
  return (art:Gruppe,b:Hausblatt,naegel:number[],lage:THREE.Matrix4)=>{
    if (!['fest','glas','kalk','grob'].includes(art)) throw Error('Unbekannte Werkstoffgruppe');
    const glas = art==='glas', putz = art==='kalk' || art==='grob';
    const relief = probe.relief && !glas;
    const glut={value:0};
    if (!probe.stoff) {
      // Vergleich bei gleicher Geometrie, Schatten, Regen und Durchsicht.
      const grau = new THREE.MeshStandardMaterial({color:0x888888,flatShading:true,side:THREE.DoubleSide,
        transparent:glas,opacity:glas ? .64 : 1,depthWrite:!glas});
      grau.forceSinglePass=true;
      grau.userData.glut=glut;
      return grau;
    }
    const m = new THREE.MeshStandardMaterial({...bilder[art],vertexColors:true,flatShading:true,side:THREE.DoubleSide,
      transparent:glas,depthWrite:!glas});
    m.forceSinglePass=true;
    if (!relief) m.normalMap=null;
    const karte=maske ??= wandkarte(b);
    // Datenansichten nach der Tonkurve, ohne Änderung an der Weltbeleuchtung.
    const ansicht = glas ? '' : probe.karte==='farbe' ? 'linearToOutputTexel(vec4(ton,1.)).rgb'
      : probe.karte==='normale' && relief ? 'normalize(relief)*.5+.5'
      : probe.karte==='hoehe' ? 'vec3(clamp(.5+hoeheM/0.008,0.,1.))'
      : probe.karte==='maske' ? 'wand.rga' : probe.karte==='ao' ? 'vec3(vHimmelHaus)' : '';
    Object.assign(m.userData,{glut,hausmaske:karte});
    m.customProgramCacheKey=()=>['haus-r5a',art,probe.relief,probe.ao,ansicht].join('-');
    m.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,{
        uHausLage:{value:lage}, uHausmaske:{value:karte}, uHaushoehe:{value:bilder.hoehe},
        uUnterputz:{value:bilder.grob.map}, uGrobM:{value:PUTZ_M.grob},
        uGlut:glut, uNaegel:{value:new THREE.Vector4().fromArray(naegel)},
        uLaube:{value:new THREE.Vector3(b.geschoss,b.laube.balken,b.geschoss+b.laube.diele+b.laube.bruestung)},
        uMasse:{value:new THREE.Vector3(b.laenge,b.breite,b.traufe)},
        uKachelM:{value:putz ? PUTZ_M[art] : 1}, uDachstreckung:{value:1/Math.cos(b.neigung*Math.PI/180)},
      });
      sh.vertexShader = `varying vec3 vHaus;
        attribute float _himmel;
        attribute vec3 hausLicht;
        varying vec3 vHausLicht;
        varying float vHimmelHaus;
        uniform mat4 uHausLage;
      `+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vHaus = (uHausLage*vec4(position,1.)).xyz;
        vHausLicht = hausLicht;
        vHimmelHaus = _himmel;`);
      const farbe = glas ? `float rau=.12, metall=0., feucht=0., ao=1.;
        diffuseColor.rgb=vec3(0.);` : `
        vec2 uvM = vMapUv*(65535./1024.);
        float regen = vColor.g;
        ${MASKE}
        ${putz ? PUTZ : BAUTEILE}
        // Nur Grundfarben in linearem Licht, vor Nässe und Moos.
        // Setzungen nach Flos Zielbildern. Die Läden behalten ihren Lack.
        vec3 neutral = vec3(dot(ton,vec3(.2126,.7152,.0722)));
        ${putz ? 'ton = mix(neutral,ton,.31);' : `
          if (art==8 || art==9 || art==10 || art==14 || art==15) {
            ton = mix(neutral,ton,art==10 || art==15 ? .64 : .39);
            ton *= 1.+.62*vHausLicht.y;
          }`}
        if (art<=4 || (art>=8 && art<=13)) ton *= 1.-.24*feucht;
        ton = mix(ton,vec3(.044,.067,.014),moos);
        diffuseColor.rgb = ton;`;
      sh.fragmentShader = KOPF+'uniform float uKachelM, uDachstreckung;\n'+sh.fragmentShader
        .replace('#include <map_fragment>',`
          int art = int(floor(vColor.r*255.+.5));
          float los = floor(vColor.b*255.+.5)/255.;
          ${farbe}
          ${probe.ao ? 'ao *= mix(.35,1.,vHimmelHaus);' : ''}`)
        .replace('#include <color_fragment>','')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = mix(rau,min(.65,rau),feucht);')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = metall;')
        .replace('#include <normal_fragment_maps>',relief ? RELIEF : '')
        // Vor mitRegionslicht die unverdeckte diffuse Umgebung sichern.
        // Setzung für fehlende Mehrfachreflexionen unter der Laube: mind.
        // 45 % davon erhalten, auch wenn Scan, Haus und Ortsfeld überlappen.
        // Bei Nacht folgt die Untergrenze dem Himmel, kein Eigenleuchten.
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec3 hausUmgebung = reflectedLight.indirectDiffuse;`)
        .replace('#include <aomap_fragment>',`#include <aomap_fragment>
          reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse * ao, .45 * hausUmgebung) * vHausLicht.z;
          reflectedLight.indirectSpecular *= max(.35,ao);`)
        .replace('#include <emissivemap_fragment>','if (art==20 || art==21) totalEmissiveRadiance += vec3(.30,.21,.11)*los*uGlut;');
      if (!glas) sh.fragmentShader = mitHauslicht(sh.fragmentShader,'1.','ao',true);
      else mitHausglas(sh,m.userData.spiegelbaeume ?? [],probe.relief);
      if (ansicht) sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',
        `gl_FragColor.rgb = ${ansicht};`);
      if (relief) sh.fragmentShader='#define HAUS_RELIEF\n'+sh.fragmentShader;
    };
    return m;
  };
}
