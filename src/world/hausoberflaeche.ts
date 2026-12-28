/** D1721 Runde 6. Zuordnung wie tools/hausbau/stoffe.py und D298/D365.
 * Farbe in sRGB, alle übrigen Kanäle linear, V nach oben (OpenGL). */
import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
import { mitHauslicht } from './hauslicht.js';
import { glasbaumkarte, mitHausglas } from './hausglas.js';
import { ladeBild } from './bildspeicher.js';

export interface Stoffprobe { relief: boolean; ao: boolean; stoff: boolean; karte: string|null }


async function karten(basis: string) {
  function bild(name: string, farbe: boolean) {
    return new Promise<THREE.Texture>((fertig,fehlt)=>ladeBild(basis+name+'.webp',t=>{
      t.colorSpace = farbe ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.flipY = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      fertig(t);
    },fehlt));
  }
  async function paar(name:string) {
    const [map,normalMap] = await Promise.all([
      bild('haus6/'+name+'-farbe',true),bild('haus6/'+name+'-relief',false),
    ]);
    return {map,normalMap};
  }
  const [fest,kalk,bruch,holz] = await Promise.all(['rest','kalk','bruch','holz'].map(paar));
  return {fest,kalk,bruch,holz,glas:{}};
}
const vorrat = new Map<string,ReturnType<typeof karten>>();

/** Süd, West, Nord, Ost. R Ablauf, G Schadensgewicht, B Moosanteil,
 * A Feuchte. Keine Form eines Ausbruchs in dieser Ortskarte.
 * Die Auftragshöhen beider Scans bestimmen die tatsächliche Grenze. */
function wandkarte(b:Hausblatt) {
  const daten = new Uint8Array(512*256*4);
  const eg = b.raster.filter(x=>x!==b.tuer.x), f=b.fenster;
  const v=b.oberflaechen.verteilung;
  const abfall=(d:number,m:number)=>1-THREE.MathUtils.smoothstep(d,0,m);
  for (let seite=0;seite<4;seite++) {
    const breite = seite%2 ? b.breite : b.laenge;
    const achsen = !seite ? eg : seite===1 ? [breite/2] : [];
    for (let j=0;j<128;j++) {
      const h = (j+.5)/128*b.traufe, sockel=abfall(h,v.sockelM);
      const fall=f.bruestung-h;
      for (let i=0;i<256;i++) {
        const x = (i+.5)/256*breite;
        let lauf=0, bank=0;
        if (fall>=0) for (const mitte of achsen) {
          const rand=Math.abs(mitte-x)-f.breite/2;
          lauf=Math.max(lauf,abfall(Math.abs(rand),.135)*abfall(fall,.83));
          bank=Math.max(bank,abfall(rand,v.bankM/2)*abfall(fall,v.bankM));
        }
        const ecke=abfall(Math.min(x,breite-x),v.eckeM);
        const rohr=seite===0 ? abfall(Math.abs(x-b.rinne.x),v.rohrM) :
          seite===1 ? abfall(breite-x,v.rohrM) : 0;
        const schaden=Math.max(sockel,bank,ecke,rohr);
        const k=4*(512*(j+128*(seite>>1))+i+256*(seite%2));
        daten[k]=Math.round(255*lauf);
        daten[k+1]=Math.round(255*(v.grund+(1-v.grund)*schaden));
        daten[k+2]=Math.round(255*Math.max(sockel,seite===2?v.nord:0));
        daten[k+3]=Math.round(255*sockel);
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
uniform vec3 uMasse, uKalk, uBruch, uGrau, uBraun, uGruen, uFrisch, uDaube;
uniform vec3 uSatt, uSchicht;
uniform sampler2D uKalkrelief, uRestrelief, uHausmaske, uBruchfarbe, uBruchrelief, uHolzfarbe, uHolzrelief;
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

// Das Netz trägt den Versatz pro Feld bereits in Metern. Die Höhe
// ist auf den Median der jeweiligen Schicht bezogen (scans.mjs).
const PUTZ = /* glsl */ `
vec2 ort = uvM-4.;
vec2 dx = dFdx(ort), dy = dFdy(ort);
float lage = (wand.g-.5)*uSchicht.x;
vec4 kalkN = textureGrad(uKalkrelief,ort/1.80,dx/1.80,dy/1.80);
vec4 bruchN = textureGrad(uBruchrelief,ort/1.85,dx/1.85,dy/1.85);
#ifdef HAUS_RELIEF
  float distanz = length(vViewPosition);
  vec3 sichtbar = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  mat3 basisPutz = getTangentFrame(-vViewPosition,sichtbar,ort);
  vec3 auge = normalize(vViewPosition)*basisPutz;
  if (distanz<12.) {
    // Ein Versatz am höheren der beiden gemessenen Profile, auf
    // flachen Blickwinkeln begrenzt. Die Ortsmaske verschiebt keine UV.
    float hoch = max(kalkN.a,bruchN.a+lage)-max(0.,lage)-.5;
    ort += auge.xy/max(.25,auge.z)*hoch*uSchicht.z*(1.-smoothstep(10.,12.,distanz));
    kalkN = textureGrad(uKalkrelief,ort/1.80,dx/1.80,dy/1.80);
    bruchN = textureGrad(uBruchrelief,ort/1.85,dx/1.85,dy/1.85);
  }
#endif
vec3 kalk = textureGrad(map,ort/1.80,dx/1.80,dy/1.80).rgb;
vec3 bruch = textureGrad(uBruchfarbe,ort/1.85,dx/1.85,dy/1.85).rgb;
// Nur bereits im Kalkscan bewachsene Stellen behalten bei Feuchte
// Vorrang. Das Verhältnis Blau zu Grün trennt Moos vom grauen Kalk.
float bewuchs = wand.b*(1.-smoothstep(.48,.72,kalk.b/max(.001,kalk.g)));
float grenze = bruchN.a+lage-kalkN.a-bewuchs*uSchicht.x;
float abtrag = smoothstep(-uSchicht.y,uSchicht.y,grenze);
vec3 luma = vec3(.2126,.7152,.0722);
kalk = mix(vec3(dot(kalk,luma)),kalk,mix(uSatt.x,1.,wand.b))*uKalk;
bruch = mix(vec3(dot(bruch,luma)),bruch,uSatt.y)*uBruch;
vec3 ton = mix(kalk,bruch,abtrag)*(1.-.12*wand.r);
float rau = .89, metall = 0., ao = 1.;
float hoeheM = (max(kalkN.a,bruchN.a+lage)-max(0.,lage)-.5)*uSchicht.z;
#ifdef HAUS_RELIEF
  vec3 relief = mix(kalkN.rgb,bruchN.rgb,abtrag)*2.-1.;
#endif
`;

const BAUTEILE = /* glsl */ `
bool brett = (art>=8 && art<=15) || art==26;
bool ziegel = art>=5 && art<=7;
bool gruen = art==11 || art==26;
bool braun = art==8 || art==13 || art==14 || art==15;
// Sechs fugenfreie Streifen. UV bleiben auf allen Teilflächen
// desselben Werkstücks im gleichen Streifen, V kachelt längs.
vec2 ort = ziegel ? vec2(vHaus.x,-abs(vHaus.z)*uDachstreckung)/3. : uvM*.5;
vec2 kachel = vec2(ziegel ? 0. : .5,0.)+vec2(.5,1.)*(8.+fract(ort)*1008.)/1024.;
vec2 mass = vec2(.5,1.)*(1008./1024.);
if (brett) {
  float spalte = (gruen ? 4. : braun ? 2. : 0.)+step(.5,los);
  ort = vec2(uvM.x,(uvM.y-4.)/(braun ? 1.80 : 1.50)+los);
  if (art==14 || art==15) ort.x=fract(uvM.x*.5+0.5);
  kachel = vec2((spalte+.015625+.96875*ort.x)/6.,ort.y);
  mass = vec2(.96875/6.,1.);
}
vec2 dx = dFdx(ort)*mass, dy = dFdy(ort)*mass;
vec3 scan;
vec4 daten;
if (brett) {
  scan = textureGrad(uHolzfarbe,kachel,dx,dy).rgb;
  daten = textureGrad(uHolzrelief,kachel,dx,dy);
} else {
  scan = textureGrad(map,kachel,dx,dy).rgb;
  daten = textureGrad(uRestrelief,kachel,dx,dy);
}
float hell = dot(scan,vec3(.2126,.7152,.0722));
float rau = brett ? daten.a : .88;
float metall = 0., ao = 1.;
float hoch = daten.a;
float hoeheM = brett ? 0. : hoch*.002;
#ifdef HAUS_RELIEF
  vec3 relief = daten.rgb*2.-1.;
  if (art>=16 && art<=19) relief.xy *= .16;
#endif
vec3 ton;
if (brett) {
  ton = gruen ? scan*uGruen : braun ? mix(vec3(hell),scan,uSatt.z)*uBraun :
    scan*(art==10 ? uFrisch : art==12 ? uDaube : uGrau);
  ton *= 1.+.62*vHausLicht.y;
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
// V liegt in Metern, U am Holz in Brettbreiten. Beide Achsen separat
// normieren, sonst schwächt der Maßstabsunterschied das Längsrelief.
hausTbn[0] /= max(length(hausTbn[0]),1.e-8);
hausTbn[1] /= max(length(hausTbn[1]),1.e-8);
normal = normalize(hausTbn*vec3(relief.xy*faceDirection,relief.z)-gefaelle);
`;

type Gruppe = 'fest'|'glas'|'kalk';
export async function ladeOberflaeche(basis:string,probe:Stoffprobe) {
  if (probe.stoff) glasbaumkarte();
  if (!vorrat.has(basis)) vorrat.set(basis,karten(basis).catch(e=>{ vorrat.delete(basis); throw e; }));
  const bilder = await vorrat.get(basis)!;
  let maske: THREE.DataTexture | undefined;
  return (art:Gruppe,b:Hausblatt,lage:THREE.Matrix4)=>{
    if (!['fest','glas','kalk'].includes(art)) throw Error('Unbekannte Werkstoffgruppe');
    const glas = art==='glas', putz = art==='kalk';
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
    m.customProgramCacheKey=()=>['haus-r6',art,probe.relief,probe.ao,ansicht].join('-');
    m.onBeforeCompile=sh=>{
      const o=b.oberflaechen, v=o.verteilung;
      Object.assign(sh.uniforms,{
        uHausLage:{value:lage}, uHausmaske:{value:karte}, uGlut:glut,
        uKalkrelief:{value:bilder.kalk.normalMap}, uRestrelief:{value:bilder.fest.normalMap},
        uBruchfarbe:{value:bilder.bruch.map}, uBruchrelief:{value:bilder.bruch.normalMap},
        uHolzfarbe:{value:bilder.holz.map}, uHolzrelief:{value:bilder.holz.normalMap},
        uSatt:{value:new THREE.Vector3(o.saettigung.kalk,o.saettigung.bruch,o.saettigung.braun)},
        uSchicht:{value:new THREE.Vector3(v.hebung,v.uebergang,v.reliefM)},
        uKalk:{value:o.kalk},uBruch:{value:o.bruch},uBraun:{value:o.braun},uGrau:{value:o.grau},
        uGruen:{value:o.gruen},uDaube:{value:o.daube},uFrisch:{value:o.frisch},
        uMasse:{value:new THREE.Vector3(b.laenge,b.breite,b.traufe)},
        uDachstreckung:{value:1/Math.cos(b.neigung*Math.PI/180)},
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
        ${MASKE}
        ${putz ? PUTZ : BAUTEILE}
        if (art<=4) ton *= 1.-.24*feucht;
        diffuseColor.rgb = ton;`;
      sh.fragmentShader = KOPF+'uniform float uDachstreckung;\n'+sh.fragmentShader
        .replace('#include <map_fragment>',`
          int art = int(floor(vColor.r*255.+.5));
          float los = floor(vColor.b*255.+.5)/255.;
          ${farbe}
          ${probe.ao ? 'ao *= mix(.35,1.,vHimmelHaus);' : ''}`)
        .replace('#include <color_fragment>','')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = mix(rau,min(.65,rau),feucht);')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = metall;')
        .replace('#include <normal_fragment_maps>',!relief ? '' : putz ?
          'normal = normalize(basisPutz*vec3(relief.xy*faceDirection,relief.z));' : RELIEF)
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
