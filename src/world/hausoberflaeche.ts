/** D1721 Runde 8. Zuordnung wie tools/hausbau/stoffe.py und D298/D365.
 * Farbe in sRGB, alle übrigen Kanäle linear, V nach oben (OpenGL). */
import * as THREE from 'three';
import type { Hausblatt, Reihenblatt, Reihenlicht } from '../data/schema.js';
import { mitHauslicht } from './hauslicht.js';
import { glasbaumkarte, mitHausglas } from './hausglas.js';
import { ladeBild } from './bildspeicher.js';

export interface Stoffprobe { reihenlicht?:Reihenlicht; reihe?:boolean; detail: boolean; relief: boolean; ao: boolean; stoff: boolean; karte: string|null }


async function karten(basis: string, reihe=false) {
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
    const ordner=name==='mauer' ? 'haus8/' : 'haus6/';
    const [map,normalMap] = await Promise.all([
      bild(ordner+name+'-farbe',true),bild(ordner+name+'-relief',false),
    ]);
    return {map,normalMap};
  }
  const [fest,kalk,bruch,holz,mauer] = await Promise.all(['rest','kalk','bruch','holz','mauer'].map(paar));
  mauer.map.wrapS=mauer.map.wrapT=mauer.normalMap.wrapS=mauer.normalMap.wrapT=THREE.ClampToEdgeWrapping;
  const kern = reihe ? await bild('dorf11/red_brick_plaster_patch_02-diff',true) : undefined;
  return {fest,kalk,bruch,holz,mauer,kern,glas:{}};
}
const vorrat = new Map<string,ReturnType<typeof karten>>();

/** Süd, West, Nord, Ost. R Ablauf, G Schadensgewicht, B Moosanteil,
 * A Feuchte. Keine Form eines Ausbruchs in dieser Ortskarte.
 * Die Netzrollen folgen den Höhenlinien der Bruchaufnahme. */
function wandkarte(b:Hausblatt, reihe:boolean) {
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
        if (reihe && !seite) {
          // Bankenden im OG und Trauflecks am Fallrohr und über dem
          // Ausbruch. Senkrechter Ablauf wie an der EG-Bank (Dorfputz).
          const oben=fall+b.geschoss, traufe=b.traufe-h;
          if (oben>=0) lauf=Math.max(lauf,
            abfall(Math.abs(Math.abs(b.tuer.x-x)-f.breite/2),.135)*abfall(oben,.83));
          lauf=Math.max(lauf, abfall(traufe,v.bankM),
            abfall(Math.abs(x-b.rinne.x),v.rohrM/2)*abfall(traufe,b.geschoss));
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
uniform sampler2D uKalkrelief, uRestfarbe, uRestrelief, uHausmaske, uBruchfarbe, uBruchrelief, uHolzfarbe, uHolzrelief;
uniform float uGlut, uGeschoss;
uniform sampler2D uAbdruck;
#ifdef HAUS_STELLEN
  uniform vec2 uStellen[HAUS_STELLEN];
#endif
`;

const MASKE = /* glsl */ `
vec2 mitte = vec2(vHaus.x-uMasse.x*.5,vHaus.z);
bool giebel = abs(mitte.x)-uMasse.x*.5 > abs(mitte.y)-uMasse.y*.5;
vec2 zelle = giebel ? vec2(1.,step(0.,mitte.x)) : vec2(0.,step(mitte.y,0.));
vec2 anteil = vec2(giebel ? .5+mitte.y/uMasse.y : vHaus.x/uMasse.x,vHaus.y/uMasse.z);
vec4 wand = texture2D(uHausmaske,(zelle+clamp(anteil,vec2(.002,.004),vec2(.998,.996)))*.5);
float feucht = wand.a;
`;

// Flat Shading wie normal_fragment_begin. Die beiden Kreuzprodukte dienen
// zugleich der Tangentenbasis und dem Höhengradienten der Bauteile.
const FLAECHE = /* glsl */ `
float faceDirection = gl_FrontFacing ? 1. : -1.;
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
vec3 normal = normalize(cross(sx,sy));
vec3 nonPerturbedNormal = normal;
vec3 r1 = cross(sy,normal), r2 = cross(normal,sx);
`;

// Die Netzrolle entscheidet über die Schicht, die Feld-UV über die
// zugehörige Scanprobe. Keine zweite Schadensgrenze im Material.
const PUTZ = /* glsl */ `
vec2 ort = uvM-4.;
vec2 dx = dFdx(ort), dy = dFdy(ort);
float schicht = art==2 ? 1. : art==29 ? 2. : art==30 ? 3. : art==28 ? 1. : 0.;
float himmelPutz = vHimmelHaus;
vec2 grobNormal = vec2(0.);
#ifdef HAUS_ABDRUCK
  if (art==0 && los>0.) {
    // Gleiche Abwicklung wie packen.mjs, Süd, West, Nord, Ost.
    float l=uMasse.x, w=uMasse.y*.5;
    float u=los*255.<1.5 ? vHaus.x : los*255.<2.5 ? l+w+vHaus.z :
      los*255.<3.5 ? 2.*l+2.*w-vHaus.x : 2.*l+3.*w-vHaus.z;
    vec4 abzug=texture2D(uAbdruck,vec2(u/(2.*l+4.*w),vHaus.y/uGeschoss));
    grobNormal=(abzug.rg*255.-128.)/127.;
    himmelPutz=abzug.b;
    schicht=3.*abzug.a;
  }
#endif
#ifdef HAUS_RELIEF
  // Gleiche Normierung wie getTangentFrame, vor jedem Schichtwechsel.
  vec3 tu=r1*dx.x+r2*dy.x, tv=r1*dx.y+r2*dy.y;
  float quadrat=max(dot(tu,tu),dot(tv,tv));
  float faktor=quadrat>0. ? inversesqrt(quadrat) : 0.;
  mat3 basisPutz=mat3(tu*faktor,tv*faktor,normal);
  #ifndef HAUS_ABDRUCK
    // Lokale Facettenneigung der Südwand. Ableitungen vor der Verzweigung.
    vec3 hausDx=dFdx(vHaus), hausDy=dFdy(vHaus);
  #endif
#endif
float rau=.91, metall=0., ao=1.;
vec3 ton=vec3(0.);
vec4 korn=vec4(0.);
const vec3 luma=vec3(.2126,.7152,.0722);
#ifdef HAUS_NAH
  float sonnensicht=1.;
#endif
if (schicht<1.) {
  vec2 kx=dx/1.80, ky=dy/1.80;
  #ifdef HAUS_NAH
    float distanz=length(vViewPosition);
    if (distanz<8. && art==0 && schicht==0.) {
      float anteilNah=1.-smoothstep(6.,8.,distanz);
      float tiefe=uSchicht.z*anteilNah;
      vec3 auge=vViewPosition*basisPutz;
      vec2 strahl=auge.xy*(tiefe/max(.24*distanz,auge.z));
      vec2 uvKalk=ort/1.80, schritt=strahl*(.25/1.80);
      // Vier Intervalle wie bisher. Alpha liegt laut scans.mjs in [2,254]/255.
      // Bei h=1 ist der Strahl sicher frei. Den Wert dort brauchen wir
      // nur für die Interpolation eines Treffers im obersten Intervall.
      float oben=.75-textureGrad(uKalkrelief,uvKalk+schritt,kx,ky).a;
      float unten, h;
      if (oben<=0.) {
        h=.75;
        unten=oben;
        oben=1.-textureGrad(uKalkrelief,uvKalk+2.*schritt,kx,ky).a;
      } else {
        h=.5;
        unten=.5-textureGrad(uKalkrelief,uvKalk,kx,ky).a;
        if (unten>0.) {
          h=.25;
          oben=unten;
          unten=.25-textureGrad(uKalkrelief,uvKalk-schritt,kx,ky).a;
          if (unten>0.) {
            h=0.;
            oben=unten;
            unten=-textureGrad(uKalkrelief,uvKalk-2.*schritt,kx,ky).a;
          }
        }
      }
      float treffer=h-.25*unten/max(.0001,oben-unten);
      ort+=strahl*(treffer-.5);
      #if NUM_DIR_LIGHTS > 0
        vec3 licht=directionalLights[0].direction*basisPutz;
        if (licht.z>0.) {
          // Der dritte Hub endet bei h=1, über der höchsten möglichen Probe.
          float hub=(1.-treffer)/3.;
          vec2 weg=licht.xy*(tiefe*hub/max(.12,licht.z));
          float a=textureGrad(uKalkrelief,(ort+weg)/1.80,kx,ky).a-hub;
          float b=textureGrad(uKalkrelief,(ort+2.*weg)/1.80,kx,ky).a-2.*hub;
          sonnensicht=1.-anteilNah*smoothstep(.025,.105,max(a,b)-treffer);
        }
      #endif
    }
  #endif
  korn=textureGrad(uKalkrelief,ort/1.80,kx,ky);
  vec3 kalk=textureGrad(map,ort/1.80,kx,ky).rgb;
  #ifdef REIHENPUTZ
    // Reine Verschiebung des linearen Scanmittels je Kanal. Der
    // Unterschied zweier trockener Proben bleibt unverändert.
    kalk+=uKalkVersatz;
    ton=kalk*(1.-.27*wand.r);
    if (art==0) ton*=mix(vec3(1.),vec3(.29,.41,.19),wand.b*(.36+.64*korn.a));
  #else
    kalk=mix(vec3(dot(kalk,luma)),kalk,mix(uSatt.x,1.,wand.b))*uKalk;
    ton=kalk*(1.-.12*wand.r);
  #endif
  if (art==27 || art==31) {
    // Querbruch und Brocken behalten den Kornton auch an der hellen Lippe.
    ton=mix(kalk,vec3(.60,.54,.45),art==27 ? .46 : .42)*(.71+.52*korn.a);
    rau=.97;
  }
}
// Nur die gefilterte Mittelstufe mischt zwei benachbarte Werkstoffe.
if (schicht>0. && schicht<2.) {
  vec4 bruchN=textureGrad(uBruchrelief,ort/1.85,dx/1.85,dy/1.85);
  vec3 bruch=textureGrad(uBruchfarbe,ort/1.85,dx/1.85,dy/1.85).rgb;
  bruch=mix(vec3(dot(bruch,luma)),bruch,uSatt.y)*uBruch;
  bruch*=(art==28 ? .66 : .80)*(.73+.54*bruchN.a)*(1.-.12*wand.r);
  float abtrag=min(1.,schicht);
  ton=mix(ton,bruch,abtrag);
  korn=mix(korn,bruchN,abtrag);
  rau=mix(rau,.97,abtrag);
}
if (schicht>1.) {
  // 256 Texel pro Meter aus dem Zentrum von old_stone_wall.
  // Nah liegen die Meter-UV bereits auf dem passenden Ausschnitt.
  vec2 fels=ort, fx=dx, fy=dy;
  #ifdef HAUS_STELLEN
    // Im Abdruck gehört die UV zur Putzhaut. Wie bruch.py zur
    // nächsten Schadensmitte und zum selben Zuschnitt zurückgehen.
    vec2 versatz=vHaus.xy-uStellen[0], bezug=uStellen[0];
    float quadratAbstand=dot(versatz,versatz);
    for (int i=1;i<HAUS_STELLEN;i++) {
      versatz=vHaus.xy-uStellen[i];
      float abstand=dot(versatz,versatz);
      if (abstand<quadratAbstand) {
        quadratAbstand=abstand;
        bezug=uStellen[i];
      }
    }
    fels=vHaus.xy+.5-floor(4.*bezug+.5)*.25;
  #endif
  vec4 felsN=textureGrad(uRestrelief,fels,fx,fy);
  vec3 stein=textureGrad(uRestfarbe,fels,fx,fy).rgb;
  float frei=min(1.,schicht-1.);
  ton=mix(ton,stein,frei);
  korn=mix(korn,felsN,frei);
  rau=mix(rau,.89+.09*(1.-felsN.a),frei);
  #ifdef HAUS_RELIEF
    // Der Scan enthält bereits die grobe Neigung. Nah die Steigung
    // des Netzes abziehen, im Abdruck keine zweite Normale aufaddieren.
    #ifdef HAUS_ABDRUCK
      grobNormal*=1.-frei;
    #else
      vec3 neigung=cross(hausDx,hausDy);
      if (neigung.z>0.) korn.xy-=neigung.xy*((korn.z-.5)/neigung.z);
    #endif
  #endif
}
float hoeheM=(korn.a-.5)*uSchicht.z;
#ifdef HAUS_RELIEF
  vec3 relief=korn.rgb*2.-1.;
  // Nur im Unterputz steckt bereits das grobe Relief desselben Scans im Netz.
  float grund=max(0.,1.-abs(schicht-1.));
  relief.xy*=1.-.40*grund;
  relief=vec3(relief.xy+grobNormal,max(.1,relief.z));
#endif
`;

// Vorderzimmer C6. Die Trennwände liegen jeweils mittig zwischen den
// Achsen. Flächenersatz für die lichte Öffnung mit A/(π r²) im Fernfeld,
// am Rand begrenzt. Jenseits des Zimmers bleibt nur der Stubenanteil.
const RAUMLICHT = /* glsl */ `
float raumlicht = vHausLicht.z;
float tiefeInnen = uMasse.y*.5-vHaus.z;
if (tiefeInnen>0. && raumlicht<1.) {
  bool eg = vHaus.y<uGeschoss;
  float achse = !eg ? uFenster.y : vHaus.x<(uFenster.x+uFenster.y)*.5 ? uFenster.x :
    vHaus.x>(uFenster.y+uFenster.z)*.5 ? uFenster.z : uFenster.y;
  bool tuer = eg && achse==uFenster.y;
  vec2 lichte = tuer ? uLichte.zw : uLichte.xy;
  vec2 mitteInnen = vec2(achse,(eg ? 0. : uGeschoss)+(tuer ? 0. : uFenster.w)+lichte.y*.5);
  vec2 randInnen = max(abs(vHaus.xy-mitteInnen)-lichte*.5,vec2(0.));
  float r2 = dot(randInnen,randInnen)+tiefeInnen*tiefeInnen;
  float a = lichte.x*lichte.y*RECIPROCAL_PI;
  float fensterblick = a/(r2+a)*tiefeInnen*inversesqrt(r2);
  // An der Querwand endet der sichtbare Kegel.
  float offen = 1.-smoothstep(uZimmer-uMauer,uZimmer,tiefeInnen);
  raumlicht += (1.-raumlicht)*fensterblick*offen;
}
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
vec2 du = dFdx(ort), dv = dFdy(ort);
vec2 dx = du*mass, dy = dv*mass;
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
  if (art>=16 && art<=19) relief.xy *= art==16 ? .32 : .16;
#endif
vec3 ton;
if (brett) {
  // Altanstrich und Leiste getrennt, die hellen Abriebfasern weniger tönen.
  ton = gruen ? mix(vec3(hell),scan,.36)*uGruen*
    mix(art==26 ? .76 : .59,.93,smoothstep(.35,.76,hell)) : braun ? mix(vec3(hell),scan,uSatt.z)*uBraun :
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
  #ifdef REIHENKERN
    // Originalmaß und Farbkorrektur aus siedlung.py. Giebel und Front
    // nehmen die jeweils horizontale Achse, keine Projektion vom Dach.
    if (art==6 && vColor.a>.999) {
      vec2 stein = vec2(giebel ? vHaus.z : vHaus.x,vHaus.y)/1.64;
      ton = texture2D(uKern,stein).rgb*vec3(.71,.48,.41);
      hoeheM=0.;
      #ifdef HAUS_RELIEF
        relief=vec3(0.,0.,1.);
      #endif
    }
  #endif
} else if (art<=4) {
  ton = mix(vec3(hell)*vec3(1.13,1.02,.87),vec3(.184,.157,.125),.21);
} else if (art<=19) {
  ton = art==16 ? mix(vec3(.034,.026,.021),vec3(.081,.056,.039),hoch) : art==17 ? vec3(.074,.060,.048) :
        art==18 ? vec3(.32,.35,.36) : vec3(.42,.4,.37);
  ton *= .58+hell;
  metall = art==16 ? .42 : art==19 ? .88 : .7;
  rau = art==16 ? .83-.13*hoch : art==19 ? .31 : .49;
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
if (vColor.g<.001 && (art==4 || art==9)) {
  // G=0 ist der obere Schnitt von Sitzbohle und Fensterbank.
  ton=mix(ton,vec3(.74,.67,.53),.08+.22*smoothstep(.35,.8,daten.g));
}
`;

// Oberflächengradient nach Mikkelsen wie three.js bumpmap_pars_fragment.
// Ableitungen in m je Pixel auf beiden Seiten, Betrag unabhängig vom Abstand.
// Die Höhe steht bereits im Register. Keine weiteren Nachbarproben.
const RELIEF = /* glsl */ `
float detHaus = dot(sx,r1);
vec3 gefaelle = (dFdx(hoeheM)*r1+dFdy(hoeheM)*r2)*sign(detHaus)/max(abs(detHaus),1.e-10);
vec3 tu=r1*du.x+r2*dv.x, tv=r1*du.y+r2*dv.y;
// V liegt in Metern, U am Holz in Brettbreiten. Beide Achsen separat
// normieren, sonst schwächt der Maßstabsunterschied das Längsrelief.
tu*=inversesqrt(max(dot(tu,tu),1.e-30));
tv*=inversesqrt(max(dot(tv,tv),1.e-30));
mat3 hausTbn=mat3(tu,tv,normal);
normal = normalize(hausTbn*vec3(relief.xy*faceDirection,relief.z)-gefaelle);
`;

type Gruppe = 'fest'|'glas'|'kalk';
export async function ladeOberflaeche(basis:string,probe:Stoffprobe) {
  if (probe.stoff) glasbaumkarte();
  const key = probe.reihe ? basis+'reihe' : basis;
  if (!vorrat.has(key)) vorrat.set(key,karten(basis,probe.reihe).catch(e=>{ vorrat.delete(key); throw e; }));
  const bilder = await vorrat.get(key)!;
  let maske: THREE.DataTexture | undefined;
  return (art:Gruppe,b:Hausblatt,lage:THREE.Matrix4,stufe:string,abdruck?:THREE.DataTexture,frontsicht?:THREE.DataTexture)=>{
    if (!['fest','glas','kalk'].includes(art)) throw Error('Unbekannte Werkstoffgruppe');
    const licht=probe.reihenlicht;
    const glas = art==='glas', putz = art==='kalk';
    const relief = probe.relief && !glas;
    // Mit hausdetail=0 kann die Mittelstufe auch direkt vor der Kamera stehen.
    const nah = putz && relief && (stufe==='nah' || (stufe==='mittel' && !probe.detail));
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
    const karte=maske ??= wandkarte(b,!!licht);
    // Datenansichten nach der Tonkurve, ohne Änderung an der Weltbeleuchtung.
    const ansicht = glas ? '' : probe.karte==='farbe' ? 'linearToOutputTexel(vec4(ton,1.)).rgb'
      : probe.karte==='normale' && relief ? 'normalize(relief)*.5+.5'
      : probe.karte==='hoehe' ? 'vec3(clamp(.5+hoeheM/0.008,0.,1.))'
      : probe.karte==='maske' ? 'wand.rga' : probe.karte==='ao' ? (putz ? 'vec3(himmelPutz)' : 'vec3(vHimmelHaus)') : '';
    Object.assign(m.userData,{glut,hausmaske:karte,abdruck,frontsicht});
    const stellen=abdruck ? b.putz.schaeden.map(s=>new THREE.Vector2(...s.ortM)) : [];
    const rest=putz ? bilder.mauer : bilder.fest;
    m.customProgramCacheKey=()=>[licht ? 'reihenbau' : 'haus-r8',!!bilder.kern,stellen.length,art,nah,!!abdruck,probe.relief,probe.ao,ansicht].join('-');
    m.onBeforeCompile=sh=>{
      const o=b.oberflaechen, v=o.verteilung;
      Object.assign(sh.uniforms,{
        uAbdruck:{value:abdruck},uGeschoss:{value:b.geschoss},
        uHausLage:{value:lage}, uHausmaske:{value:karte}, uGlut:glut,
        uKalkrelief:{value:bilder.kalk.normalMap}, uRestfarbe:{value:rest.map}, uRestrelief:{value:rest.normalMap},
        uStellen:{value:stellen},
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
      const albedo = !licht ? '' : putz ? `
        if (art==0 && vHaus.z>uMasse.y*.5-.025) {
          himmelPutz=texture2D(uFrontsicht,vHaus.xy/uMasse.xz).r;
        }` : `
        if (brett) {
          float mitteHolz = gruen ? .150 : braun ? .080 : .062;
          float y = dot(ton,vec3(.2126,.7152,.0722));
          ton *= mix(uHolzY.x,uHolzY.y,hell/(hell+mitteHolz))/max(.00001,y);
        }`;
      if (licht && !glas) {
        const reihe=b as Reihenblatt;
        sh.uniforms.uFrontsicht={value:frontsicht};
        sh.uniforms.uKalkVersatz={value:new THREE.Vector3(...licht.kalkMittel)
          .sub(new THREE.Vector3(...licht.scanMittel))};
        sh.uniforms.uFenster={value:new THREE.Vector4(b.raster[0],b.tuer.x,b.raster[2],b.fenster.bruestung)};
        sh.uniforms.uLichte={value:new THREE.Vector4(b.fenster.breite,b.fenster.hoehe,b.tuer.breite,reihe.tuer.hoehe)};
        sh.uniforms.uMauer={value:b.mauer};
        sh.uniforms.uZimmer={value:b.mauer+reihe.raum.tiefeM};
        sh.uniforms.uHolzY={value:licht.holz};
        sh.fragmentShader=`#define REIHENPUTZ
          uniform sampler2D uFrontsicht;
          uniform vec3 uKalkVersatz;
          uniform vec2 uHolzY;
          uniform vec4 uFenster,uLichte;
          uniform float uMauer,uZimmer;
        `+sh.fragmentShader;
      }
      const farbe = glas ? `float rau=.12, metall=0., feucht=0., ao=1.;
        diffuseColor.rgb=vec3(0.);` : `
        vec2 uvM = vMapUv*(65535./1024.);
        ${MASKE}
        ${relief ? FLAECHE : ''}
        ${putz ? PUTZ : BAUTEILE}
        ${albedo}
        if (art<=4 || art>=27) ton *= 1.-.24*feucht;
        ${licht ? RAUMLICHT : ''}
        diffuseColor.rgb = ton;`;
      sh.fragmentShader = KOPF+'uniform float uDachstreckung;\n'+sh.fragmentShader
        .replace('#include <map_fragment>',`
          int art = int(floor(vColor.r*255.+.5));
          float los = floor(vColor.b*255.+.5)/255.;
          ${farbe}
          ${probe.ao ? licht ? (putz ? 'ao = min(1.,himmelPutz/.95);' : 'ao = vHimmelHaus;') : (putz ? `ao *= mix(.35,1.,himmelPutz);
            // Enger Himmelsausschnitt an der Schnittkante und in der Fuge.
            if (schicht>0. || art==27) {
              float kontakt=(1.-himmelPutz)*(1.-.55*korn.a);
              ao*=1.-.68*kontakt*(art==27 ? 1. : min(1.,schicht));
            }` : 'ao *= mix(.35,1.,vHimmelHaus);') : ''}
          ${licht && !glas ? `// Nur der diffuse Restanteil ist durch die Hülle verdeckt.
          // Das separat berechnete Fensterlicht hat freie Sicht.
          ao=mix(1.,ao,vHausLicht.z/raumlicht);` : ''}`)
        .replace('#include <color_fragment>','')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = mix(rau,min(.65,rau),feucht);')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor = metall;')
        .replace('#include <normal_fragment_begin>',relief ? '' : '#include <normal_fragment_begin>')
        .replace('#include <normal_fragment_maps>',!relief ? '' : putz ?
          'normal = normalize(basisPutz*vec3(relief.xy*faceDirection,relief.z));' : RELIEF)
        // Vor mitRegionslicht die unverdeckte diffuse Umgebung sichern.
        // Setzung für fehlende Mehrfachreflexionen unter der Laube: mind.
        // 45 % davon erhalten, auch wenn Scan, Haus und Ortsfeld überlappen.
        // Bei Nacht folgt die Untergrenze dem Himmel, kein Eigenleuchten.
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec3 hausUmgebung = reflectedLight.indirectDiffuse;`)
        .replace('#include <aomap_fragment>',`#include <aomap_fragment>
          ${licht && !glas ? `reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse * ao, .45 * hausUmgebung) * raumlicht;
          reflectedLight.indirectSpecular *= max(.35,ao) * raumlicht;` :
          `reflectedLight.indirectDiffuse = max(reflectedLight.indirectDiffuse * ao, .45 * hausUmgebung) * vHausLicht.z;
          reflectedLight.indirectSpecular *= max(.35,ao);`}`)
        .replace('#include <emissivemap_fragment>','if (art==20 || art==21) totalEmissiveRadiance += vec3(.30,.21,.11)*los*uGlut;');
      if (bilder.kern && art==='fest') {
        sh.uniforms.uKern={value:bilder.kern};
        sh.fragmentShader='#define REIHENKERN\nuniform sampler2D uKern;\n'+sh.fragmentShader;
      }
      if (stellen.length) sh.fragmentShader='#define HAUS_STELLEN '+stellen.length+'\n'+sh.fragmentShader;
      if (abdruck) sh.fragmentShader='#define HAUS_ABDRUCK\n'+sh.fragmentShader;
      if (nah) {
        sh.fragmentShader='#define HAUS_NAH\n'+sh.fragmentShader;
        const sonne='getDirectionalLightInfo( directionalLight, directLight );';
        sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replace(sonne,sonne+`
            #if UNROLLED_LOOP_INDEX == 0
              directLight.color *= sonnensicht;
            #endif`));
      }
      if (!glas) sh.fragmentShader = mitHauslicht(sh.fragmentShader,'1.','ao',true,!!licht);
      if (glas) mitHausglas(sh,m.userData.spiegelbaeume ?? [],probe.relief);
      if (ansicht) sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',
        `gl_FragColor.rgb = ${ansicht};`);
      if (relief) sh.fragmentShader='#define HAUS_RELIEF\n'+sh.fragmentShader;
    };
    return m;
  };
}
