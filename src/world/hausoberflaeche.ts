/** D1721 Runde 2. Zuordnung wie tools/hausbau/stoffe.py und D298/D365.
 * Farbe in sRGB, alle übrigen Kanäle linear, V nach oben (OpenGL). */
import * as THREE from 'three';
import type { Hausblatt } from '../data/schema.js';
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

/** Je Haus vier Wände à 256 × 128. R Bankablauf, G Schlagregenflecken,
 * B Höhe der Kalkkruste, A kapillarer Saum. 0,135 m und 0,83 m aus
 * stoffe.py/fensterlauf, Frequenzen in 1/m wie dort optische Setzungen. */
function wandkarte(b:Hausblatt) {
  const daten = new Uint8Array(512*256*4);
  const eg = b.raster.filter(x=>x!==b.tuer.x), f=b.fenster;
  for (let seite=0;seite<4;seite++) {
    const breite = seite%2 ? b.breite : b.laenge, saat=b.saat+seite*7;
    for (let j=0;j<128;j++) {
      const h = (j+.5)/128*b.traufe, oben = h>b.geschoss;
      const bank = oben ? b.geschoss+f.oben : f.bruestung;
      const achsen = !seite ? (oben ? b.raster : eg) : seite===1 && !oben ? [breite/2] : [];
      for (let i=0;i<256;i++) {
        const x = (i+.5)/256*breite;
        let lauf=0;
        if (h<=bank && bank-h<.83) for (const mitte of achsen) {
          const rand=Math.abs(Math.abs(mitte-x)-f.breite/2);
          lauf=Math.max(lauf,(1-THREE.MathUtils.smoothstep(rand,.014,.135))*(1-THREE.MathUtils.smoothstep(bank-h,.07,.83)));
        }
        const grob=wertrauschen(1.75*x,1.75*h,saat), fein=wertrauschen(14*x,14*h,saat+1);
        const k=4*(512*(j+128*(seite>>1))+i+256*(seite%2));
        daten[k]=Math.round(255*lauf*(.35+.65*wertrauschen(13*x,2*h,saat+2)));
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
uniform vec3 uMasse;
uniform vec4 uNaegel;
uniform sampler2D uHausmaske;
uniform sampler2D uHaushoehe;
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
float kruste = smoothstep(.54,.79,wand.b*.63+hell*.74);
float poren = 1.-smoothstep(.055,.29,hell);
vec3 grund = art==2 ? vec3(1.04,.91,.73) : art==1 ? vec3(1.,.95,.84) : vec3(1.16,1.08,.96);
vec3 ton = scan*grund;
ton *= mix(vec3(1.),vec3(.58,.53,.47),regen*wand.g);
ton *= mix(vec3(1.),vec3(.31,.28,.21),wand.r);
ton *= 1.+(art==2 ? .64 : .21)*kruste-.45*poren;
float rau = .88;
float metall = 0.;
float ao = 1.-.33*poren;
// Wie Cycles: zusätzlich zur Tangentennormale 2,8 mm Kruste und Poren.
float hoeheM = .0028*.66*(kruste*.65-poren);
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
vec3 ton;
if (brett) {
  float grau = (art==9 ? .55 : .32)+regen*(art==9 ? .45 : .68);
  ton = mix(vec3(.096,.065,.044),vec3(.177,.159,.137),grau);
  if (art==10) ton = vec3(.29,.187,.103);
  if (art==13) ton = vec3(.105,.058,.032);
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
    float riss = .43*(1.-hoch)+.37*(1.-ao)+.34*smoothstep(.10,.24,hell);
    float blank = smoothstep(.53,.67,riss+.19*kante+.14*unten+.14*regen+.42*nagel);
    ton = mix(art==12 ? vec3(.056,.096,.119) : vec3(.038,.071,.047),ton,blank);
  }
  ton *= mix(.74,1.26,los)*clamp(.17+hell*6.2+.49*(hoch-.5),.18,1.94);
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
  ton = mix(vec3(hell)*vec3(1.13,1.02,.87),vec3(.184,.157,.125),.42);
} else if (art<=15) {
  float radius = length(mod(uvM+2.,4.)-2.+vec2(.08*los-.04,-.018));
  float ring = sin(radius*590.+hell*4.)*(1.-smoothstep(.001,.006,fwidth(radius)));
  ton = (art==14 ? vec3(.14,.099,.063) : vec3(.34,.22,.11))*(.68+hell+.14*ring);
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
      transparent:glas,opacity:glas ? .64 : 1,depthWrite:!glas});
    m.forceSinglePass=true;
    if (!relief) m.normalMap=null;
    const karte=maske ??= wandkarte(b);
    // Datenansichten nach der Tonkurve, ohne Änderung an der Weltbeleuchtung.
    const ansicht = glas ? '' : probe.karte==='farbe' ? 'linearToOutputTexel(vec4(ton,1.)).rgb'
      : probe.karte==='normale' && relief ? 'normalize(relief)*.5+.5'
      : probe.karte==='hoehe' ? 'vec3(clamp(.5+hoeheM/0.008,0.,1.))'
      : probe.karte==='maske' ? 'wand.rga' : probe.karte==='ao' ? 'vec3(vHimmelHaus)' : '';
    Object.assign(m.userData,{glut,hausmaske:karte});
    m.customProgramCacheKey=()=>['haus-r2',art,relief,probe.ao,ansicht].join('-');
    m.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,{
        uHausLage:{value:lage}, uHausmaske:{value:karte}, uHaushoehe:{value:bilder.hoehe},
        uGlut:glut, uNaegel:{value:new THREE.Vector4().fromArray(naegel)},
        uMasse:{value:new THREE.Vector3(b.laenge,b.breite,b.traufe)},
        uKachelM:{value:putz ? PUTZ_M[art] : 1}, uDachstreckung:{value:1/Math.cos(b.neigung*Math.PI/180)},
      });
      sh.vertexShader = `varying vec3 vHaus;
        attribute float _himmel;
        varying float vHimmelHaus;
        uniform mat4 uHausLage;
      `+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vHaus = (uHausLage*vec4(position,1.)).xyz;
        vHimmelHaus = _himmel;`);
      const farbe = glas ? `float rau=.12, metall=0., feucht=0., ao=1.;
        diffuseColor.rgb=vec3(.022,.031,.034);` : `
        vec2 uvM = vMapUv*(65535./1024.);
        float regen = vColor.g;
        ${MASKE}
        ${putz ? PUTZ : BAUTEILE}
        if (art<=4 || (art>=8 && art<=13)) {
          ton *= mix(vec3(1.),vec3(.37,.44,.23),feucht);
          ton = mix(ton,vec3(.044,.067,.014),feucht*smoothstep(.3,.72,wand.g));
        }
        diffuseColor.rgb = ton;`;
      sh.fragmentShader = KOPF+'uniform float uKachelM, uDachstreckung;\n'+sh.fragmentShader
        .replace('#include <map_fragment>',`
          int art = int(floor(vColor.r*255.+.5));
          float los = vColor.b;
          ${farbe}
          ${probe.ao ? 'ao *= mix(.18,1.,vHimmelHaus);' : ''}`)
        .replace('#include <color_fragment>','')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = mix(rau,min(.32,rau),feucht);')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = metall;')
        .replace('#include <normal_fragment_maps>',relief ? RELIEF : '')
        .replace('#include <aomap_fragment>','#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;')
        .replace('#include <emissivemap_fragment>','if (art==20 || art==21) totalEmissiveRadiance += vec3(.30,.21,.11)*los*uGlut;');
      if (ansicht) sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',
        `gl_FragColor.rgb = ${ansicht};`);
      if (relief) sh.fragmentShader='#define HAUS_RELIEF\n'+sh.fragmentShader;
    };
    return m;
  };
}
