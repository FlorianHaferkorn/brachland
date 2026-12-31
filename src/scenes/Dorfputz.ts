/** D1635. Ein gemeinsamer Schnittpuffer. Die Außenwand bleibt im Kachelnetz.
 * Bei Ausfall des Puffers bleibt die gezeichnete Schicht geschlossen. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import wild from '../../content/wildwuchs.json';
import { WILDWUCHS_AN } from '../world/wildwuchs.js';
import { bruchkarte, formen, sektoren, type Putzstelle } from '../world/dorfkalk.js';
import { DORF_PUFFER, DORFPUTZ_AN } from '../world/dorfheute.js';
import type { Dorfgruppe } from '../world/dorfteil.js';

import { ladeBild } from '../world/bildspeicher.js';
import { KALK_FELD as k, KALK_HUB, KANTE, KALK_M, ALT_M, FUGE_ALT, aufbau } from '../world/putzbruch.js';
import { unterputzTon, kalkWert, putzfotos, ladePutzhoehen } from './Putzrelief.js';

const weit=dorf.muster.detailM[1];
export function schnitte(material:T.Material) {
  // 32 Seiten, je zwei Dreiecke Flanke und eines Unterputz. Der kleine
  // Übergriff unter den Anstrich fängt die Rundung der Weltkoordinaten ab.
  const g=new T.BufferGeometry(), max=192;
  const ring=bruchkarte(), je=1+2*sektoren;
  const dx=ring.map((r,j)=>r*Math.cos(2*Math.PI*j/sektoren));
  const dy=ring.map((r,j)=>r*Math.sin(2*Math.PI*j/sektoren));
  const pos=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const normal=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const farbe=new T.BufferAttribute(new Float32Array(max*je*3).fill(1),3);
  const uv=new T.BufferAttribute(new Float32Array(max*je*3),3);
  const zustand=new T.BufferAttribute(new Float32Array(max*je*2),2);
  const nullen=new T.BufferAttribute(new Float32Array(max*je),1);
  g.setAttribute('position',pos).setAttribute('normal',normal).setAttribute('color',farbe)
    .setAttribute('raumUv',uv).setAttribute('zustand',zustand).setAttribute('laibung',new T.BufferAttribute(new Float32Array(max*je*3),3))
    .setAttribute('glut',nullen).setAttribute('rolle',nullen);
  const index:number[]=[];
  for(let n=0;n<max;n++) for(let i=0;i<sektoren;i++) {
    const m=n*je,a=m+1+i*2,b=m+1+((i+1)%sektoren)*2;
    index.push(m,a,b,a,a+1,b+1,a,b+1,b);
  }
  g.setIndex(index);
  const netz=new T.Mesh(g,material);
  netz.name='Unterputz im Dorf';
  netz.receiveShadow=true;
  netz.frustumCulled=false;
  netz.visible=false;
  const ort=new T.Vector3(Infinity,0,0);
  let stand=-1;
  const reichweite=material.userData.kalkNah as {value:number}|undefined;
  const auswahl:Putzstelle[]=[];
  // Die Stellen einer geladenen Gruppe sind unveränderlich. Geänderte
  // Kacheln ersetzen die Objekte. Auch bei Bewegung nur neue Plätze schreiben.
  const belegt:Putzstelle[]=[];
  function aktualisiere(q:{je:Map<string,Dorfgruppe[]>;stand:number},kamera:T.Camera) {
    if(!reichweite || (stand===q.stand && ort.distanceToSquared(kamera.position)<1)) return;
    stand=q.stand;
    ort.copy(kamera.position);
    auswahl.length=0;
    // Ein Meter Nachlauf und ein Meter Reserve für das ganze Feld.
    const d=(s:Putzstelle)=>Math.hypot(s.x-ort.x,s.y-ort.y,s.z-ort.z);
    for(const gruppen of q.je.values()) for(const gruppe of gruppen) {
      if(!gruppe.putz || Math.hypot(gruppe.x-ort.x,gruppe.z-ort.z)>weit+2+(gruppe.radius??0)) continue;
      for(const s of gruppe.putz) {
        // Von der Rückseite wird die Wand ohnehin verworfen.
        if((ort.x-s.x)*s.nx+(ort.z-s.z)*s.nz < -1) continue;
        if(d(s)<weit+2) auswahl.push(s);
      }
    }
    if(auswahl.length>max) auswahl.sort((a,b)=>d(a)-d(b));
    // Nie ein Loch ohne Grund öffnen, auch wenn zu viele Wände zusammenkommen.
    reichweite.value=auswahl.length>max?Math.max(0,d(auswahl[max])-2):weit;
    const anzahl=Math.min(max,auswahl.length);
    netz.visible=anzahl>0;
    let von=anzahl, bis=0;
    for(let n=0;n<anzahl;n++) {
      const s=auswahl[n];
      if(DORF_PUFFER) {
        if(belegt[n]===s) continue;
        belegt[n]=s;
        von=Math.min(von,n);
        bis=n+1;
      }
      const ecke=(i:number,u:number,v:number,tief:number)=>{
        pos.setXYZ(i,s.x+u*s.nz,s.y+v,s.z-u*s.nx);
        normal.setXYZ(i,s.nx,0,s.nz);
        // Der ganzzahlige Zweierschritt kodiert die Kartenzeile.
        // Die letzte Einheit ist nur im Vertexshader die Schichttiefe.
        uv.setXYZ(i,u/s.halb,v/s.hoch,64+2*s.form+tief);
        zustand.setXY(i,s.stufe+.5,s.y+v-s.grund);
      };
      ecke(n*je,0,0,1);
      for(let j=0;j<sektoren;j++) {
        const k=s.form*sektoren+j,i=n*je+1+2*j;
        const u=dx[k]*s.halb,v=dy[k]*s.hoch;
        ecke(i,u*.975,v*.975,1);
        ecke(i+1,u*1.018,v*1.018,0);
      }
    }
    g.setDrawRange(0,anzahl*sektoren*9);
    for(const a of [pos,normal,uv,zustand]) {
      if(DORF_PUFFER) {
        if(!bis) continue;
        const alt=a.updateRanges[0], schritt=je*a.itemSize;
        const start=Math.min(von*schritt,alt?.start??Infinity);
        const ende=Math.max(bis*schritt,alt ? alt.start+alt.count : 0);
        a.clearUpdateRanges();
        a.addUpdateRange(start,ende-start);
        a.needsUpdate=true;
      } else {
        a.clearUpdateRanges();
        if(anzahl) { a.addUpdateRange(0,anzahl*je*a.itemSize); a.needsUpdate=true; }
      }
    }
  }
  return {netz,aktualisiere,freigeben() { if(reichweite) reichweite.value=0; g.dispose(); }};
}

// D1702. Die gemeinsame Höhenkarte der Schnitte hat bereits beide
// Schichten in RG. Bis sie vorliegt, genügt der weiche Übergang am Rand.
function mischhoehen(m:T.Material) {
  const uKalkHub={value:null as T.DataTexture|null},uHubBereit={value:false};
  let aktiv=true;
  void ladePutzhoehen().then(daten=>{
    if(!aktiv) return;
    const t=new T.DataTexture(daten,KANTE,KANTE,T.RGFormat);
    t.flipY=true;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=t.needsUpdate=true;
    uKalkHub.value=t;
    uHubBereit.value=true;
  }).catch(fehler=>console.warn('Putzmischung ohne Höhenkarte',fehler));
  m.addEventListener('dispose',()=>{ aktiv=false; uKalkHub.value?.dispose(); });
  return {uKalkHub,uHubBereit};
}

// Eigene Quelle für die gefilterte Farbe. Halle und Block behalten das
// gemeinsame Original. Jede Aufgabe gibt ihren Arbeiter wieder frei.
async function filtereKalk(bild:HTMLImageElement,alt:boolean) {
  const arbeiter=new Worker(new URL('./kalkarbeiter.ts',import.meta.url),{type:'module'});
  try {
    return await new Promise<ImageData>((fertig,fehler)=>{
      arbeiter.onmessage=e=>fertig(e.data);
      arbeiter.onerror=fehler;
      arbeiter.onmessageerror=fehler;
      createImageBitmap(bild).then(kopie=>arbeiter.postMessage({bild:kopie,alt},[kopie])).catch(fehler);
    });
  } finally { arbeiter.terminate(); }
}

// Dieselben Quellen und dasselbe Fenster im Kalkscan wie an der Halle.
export function kalkvorrat(m:T.Material) {
  const bereit={value:false};
  const uKalkNah=m.userData.kalkNah={value:0};
  let fertig=0;
  const da=()=>{bereit.value=++fertig===4;};
  const bilder=[0,1,3,4].map(i=>{
    const farbe=DORFPUTZ_AN && i%3===0 ? new T.Texture() : undefined;
    const original=ladeBild(putzfotos[i],farbe ? async quelle=>{
      try {
        farbe.image=await filtereKalk(quelle.image as HTMLImageElement,i===3);
      } catch(fehler) {
        console.warn('Kalk ohne Hochpass',fehler);
        farbe.source=quelle.source;
      }
      farbe.needsUpdate=true;
      da();
    } : da);
    const t=farbe??original;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(i%3===0) { t.colorSpace=T.SRGBColorSpace; t.anisotropy=4; }
    return t;
  });
  m.addEventListener('dispose',()=>bilder.forEach(t=>t.dispose()));
  return {...(DORFPUTZ_AN && mischhoehen(m)),uKalkNah,uKalkBereit:bereit,uBruch:{value:bruchkarte()},uKalk:{value:bilder[0]},
    uKalkN:{value:bilder[1]},uAltKalk:{value:bilder[2]},uAltKalkN:{value:bilder[3]}};
}

export const KALK_VERTEX=/* glsl */`
  if (raumUv.z>63.5 && rolle==0.) {
    float tiefe=1.-smoothstep(${dorf.muster.detailM[0].toFixed(2)},${weit.toFixed(2)},distance(cameraPosition,position));
    transformed-=normal*(${aufbau.oberM}*mod(raumUv.z,2.)*tiefe);
  }`;
export const KALK_PARS=/* glsl */`
  uniform sampler2D uKalk,uKalkN,uAltKalk,uAltKalkN;
  uniform bool uKalkBereit;${DORFPUTZ_AN ? '\n  uniform sampler2D uKalkHub;\n  uniform bool uHubBereit;' : ''}
  uniform float uKalkNah;${WILDWUCHS_AN ? '\n  varying vec3 vAblauf;' : ''}
  uniform vec4 uBruch[${formen*sektoren/4}];
  // Exakter Strahlschnitt zwischen den zwei Stützstellen der Nahgeometrie.
  float bruchrand(vec2 p,int form) {
    const float schritt=${2*Math.PI/sektoren};
    float a=atan(p.y,p.x+.000001)/schritt;
    float f=fract(a)*schritt;
    int i=int(mod(floor(a),${sektoren}.0));
    int j=(i+1)%${sektoren};
    int start=form*${sektoren/4};
    float r=uBruch[start+i/4][i%4],s=uBruch[start+j/4][j%4];
    return length(p)-r*s*sin(schritt)/(s*sin(schritt-f)+r*sin(f));
  }
`;

// Am Spielbild eingestellt (27.12.2026): Die Hausfarbe steckt schon in vColor.
// Der Hallenton obendrauf färbte das ganze Dorf orange.
const wandTon=[1.29,1.25,1.07] as const;
const scanFarbe=.1, hausFarbe=.5, altAb=.6;
// D1702. Setzungen in Wandmetern. Ein durchgehender Kalkgrund mit
// leicht gestörter Projektion, darüber gedrehte Altputzfelder. Am Rand
// jedes Felds verschwindet der Auftrag samt Normale vor dem UV-Wechsel.
const {flickenM,regenM,spritzM}=dorf.kalk;
const kalkLagen=DORFPUTZ_AN ? /* glsl */`    vec2 phase=vec2(.73*p.y+.23*p.x,.94*p.x-.31*p.y);
    vec2 grund=p+.19*sin(phase);
    vec2 steigung=.19*cos(phase);
    mat2 lage=dreh*mat2(1.+.23*steigung.x,.94*steigung.y,.73*steigung.x,1.-.31*steigung.y);
    vec2 t=2.*fract(dreh*grund/(2.*span*meter))-1.;
    vec2 uv=vec2(${k.u},${k.v})+span*abs(t);
    vec2 gx=sign(t)*(lage*dx)/meter,gy=sign(t)*(lage*dy)/meter;

    vec2 feld=grund/altM;
    vec2 zelle=floor(feld);
    float winkel=6.2831853*verfallHash(zelle);
    vec2 achse=vec2(cos(winkel),sin(winkel));
    mat2 drehen=mat2(achse,vec2(-achse.y,achse.x));
    vec2 alt=drehen*(p/altM-zelle)+fract(zelle*vec2(.37,.61));
    vec2 ax=drehen*dx/altM,ay=drehen*dy/altM;
    vec2 feldRand=.5-abs(fract(feld)-.5);
    // Unregelmäßige Ausbesserung in Wandmetern, unabhängig von der Kachel.
    float flicken=verfallRauschen(p/vec2(${flickenM.join(',')}));
    float w=1.42*flicken-.21;
    w=(.05+.75*smoothstep(${altAb},1.15,w))*smoothstep(${FUGE_ALT.innen},${FUGE_ALT.aussen},abs(fract(alt.x)-${FUGE_ALT.mitte}));
    w*=smoothstep(.0,.13,min(feldRand.x,feldRand.y));
    vec3 anstrich=vec3(.76);
    vec3 korn=vec3(0.,0.,1.);
    if(uKalkBereit) {
      // Hervorstehende Körner behalten mehr Deckung. Die Korrektur
      // ist an beiden Enden null. Ab 12 m nur die vier Grundproben.
      float hub=1.-smoothstep(5.,12.,length(vViewPosition));
      if(uHubBereit && hub>0. && w>0.) {
        float unten=textureGrad(uKalkHub,uv,gx,gy).r;
        unten=clamp(.5+(unten-${KALK_HUB.mitte})*${KALK_HUB.faktor},0.,1.);
        float oben=textureGrad(uKalkHub,alt,ax,ay).g;
        w+=w*(1.-w)*hub*(oben-unten);
      }
      anstrich=mix(textureGrad(uKalk,uv,gx,gy).rgb*${kalkWert},textureGrad(uAltKalk,alt,ax,ay).rgb,w);
      korn=textureGrad(uKalkN,uv,gx,gy).xyz*2.-1.;
      korn.xy=(korn.xy*sign(t))*lage;
      vec3 altKorn=textureGrad(uAltKalkN,alt,ax,ay).xyz*2.-1.;
      altKorn.xy=altKorn.xy*drehen;
      korn=mix(korn,altKorn,w);
    }` : /* glsl */`    vec2 t=2.*fract(dreh*p/(2.*span*meter))-1.;
    vec2 uv=vec2(${k.u},${k.v})+span*abs(t);
    vec2 gx=sign(t)*(dreh*dx)/meter,gy=sign(t)*(dreh*dy)/meter;
    vec2 alt=p/altM+vec2(.37,.61);
    float w=.5+.48*sin(1.13*p.x+.56*p.y)+.37*cos(.82*p.x-1.42*p.y);
    w=(.05+.75*smoothstep(${altAb},1.15,w))*smoothstep(${FUGE_ALT.innen},${FUGE_ALT.aussen},abs(fract(alt.x)-${FUGE_ALT.mitte}));
    vec3 anstrich=vec3(.76);
    vec3 korn=vec3(0.,0.,1.);
    if(uKalkBereit) {
      anstrich=mix(textureGrad(uKalk,uv,gx,gy).rgb*${kalkWert},textureGrad(uAltKalk,alt,dx/altM,dy/altM).rgb,w);
      korn=textureGrad(uKalkN,uv,gx,gy).xyz*2.-1.;
      korn.xy=(korn.xy*sign(t))*dreh;
      korn=mix(korn,textureGrad(uAltKalkN,alt,dx/altM,dy/altM).xyz*2.-1.,w);
    }`;

// D1724. Ruhende Rückstände nach vielen Regenfällen. Die Nässe an
// der Nordseite hält länger an (+Z ist Süden). 72 mm Banküberstand
// wie bei baueFassadenbank. Alle Mischgewichte sind Setzungen.
const spur=wild.wand;
const wandspur=WILDWUCHS_AN ? /* glsl */`
    if (vStufe>.75) {
      float quelle=floor(vAblauf.z+.5);
      bool bank=quelle==11.;
      bool traufe=quelle==12.;
      bool leck=abs(vRaumUv.z-10.)<.1;
      if (bank || traufe || leck || vHoehe<${spur.sockelM}) {
        ${DORFPUTZ_AN ? '' : `float nass=.78-.22*scanN.z;
        float fleck=verfallRauschen(p*vec2(1.7,2.1));
        float lauf=verfallFein(p/vec2(${regenM.join(',')}),${1/regenM[0]});`}
        // Die schmalen Läufe bleiben im Lot. Stärkere Auswaschung
        // unter beiden Enden der Bank und an echten Rinnenlecks.
        vec2 q=vAblauf.xy;
        float breiteM=${spur.breiteM}*(.72+.48*fleck)+min(.045,verfallPixel);
        float ende=abs(abs(q.x)-${(dorf.wohnhaus.fensterBreiteM/2+.072).toFixed(3)});
        float strieme=verfallFein(p/vec2(${spur.breiteM},${spur.traufM}),${1/spur.breiteM});
        float bahn=bank ? 1.-smoothstep(.055,breiteM,ende)
          : traufe ? smoothstep(.29,.69,.78*strieme+.22*lauf) : 0.;
        float tiefe=(bank ? ${spur.bankM} : ${spur.traufM})*(.74+.26*lauf);
        float ablauf=bahn*(1.-smoothstep(.02,tiefe,-q.y));
        if (leck && vRaumUv.y<=0.)
          ablauf=max(ablauf,(1.-smoothstep(.085,1.5*breiteM,abs(vRaumUv.x)))
            *(1.-smoothstep(.02,${spur.traufM},-vRaumUv.y)));
        float algen=(.46+.54*nass)*ablauf*(.79+.21*lauf);
        float saum=${spur.sockelM}*(.68+.32*fleck);
        float moos=(.65+.35*nass)*(.82+.18*lauf)*(1.-smoothstep(saum-.13,saum,vHoehe));
        ton*=mix(vec3(1.),vec3(${spur.algen.join(',')}),algen);
        ton*=mix(vec3(1.),vec3(${spur.moos.join(',')}),moos);
      }
    }` : '';

export const KALK_FARBE=/* glsl */`
  vec3 kalkNormale=vHausNormal;
  if (dorfKalk) {
    vec2 p=vec2(dot(vHausPos,scanT),vHausPos.y);
    vec2 dx=dFdx(p),dy=dFdy(p);

    bool schnitt=vRaumUv.z>63.5;
    float randAbstand=1.e4,kern=schnitt?1.:0.;
    vec2 q=vRaumUv.xy;
    float breite=max(.002,max(length(dFdx(q)),length(dFdy(q))));
    if (vRaumUv.z>15.5 && dot(q,q)<1.1) {
      randAbstand=bruchrand(q,schnitt?int((vRaumUv.z-63.5)*.5):int(vRaumUv.z-15.5));
      if (!schnitt) kern=1.-smoothstep(-.5*breite,.5*breite,randAbstand);
    }
    const mat2 dreh=mat2(${k.cos},-${k.sin},${k.sin},${k.cos});
    const vec2 span=vec2(${k.breite},${k.hoehe});
    const float meter=${KALK_M},altM=${ALT_M};
${kalkLagen}
    // Der Scan liefert Zeichnung und nur wenig eigenen Ton. Auf Entfernung tritt sie
    // zurück, sonst reiht sich die Kachel auf großen Wänden zu einem Muster.
    anstrich=mix(vec3(dot(anstrich,vec3(.2126,.7152,.0722))),anstrich,${scanFarbe});
    float fern=smoothstep(5.,22.,length(vViewPosition));
    ${DORFPUTZ_AN ? 'float wolke=1.9*(flicken-.5);' : 'float wolke=sin(.71*p.x+1.3*sin(.43*p.y+vHausPos.z*.11))*sin(.59*p.y-.37*p.x+1.7);'}
    anstrich=mix(anstrich,vec3(.55),.72*fern)*(${DORFPUTZ_AN ? dorf.kalk.kalkgrund.toFixed(4) : '1.'}+.07*wolke);
    float feuchte=(1.-smoothstep(.06,.68+.23*w,vHoehe))*(.21+.08*floor(vZustand.x));
    if(abs(vRaumUv.z-10.)<.1) feuchte+=.27*(1.-smoothstep(.04,.18+.12*w,abs(q.x)))
      *smoothstep(-3.,0.,q.y)*(1.-smoothstep(0.,.04,q.y));
    ${DORFPUTZ_AN ? `// +Z zeigt nach Süden (sonnenlauf.ts). Langfristige Trocknung,
    // kein wandernder Sonnenschatten. Die schmalen Bahnen folgen dem Lot.
    float nass=.78-.22*scanN.z;
    float fleck=verfallRauschen(p*vec2(1.7,2.1));
    float lauf=verfallFein(p/vec2(${regenM.join(',')}),${1/regenM[0]});
    float fuss=1.-smoothstep(.04,mix(${spritzM.join(',')},fleck),vHoehe);
    feuchte+=nass*(.065*lauf+.087*fuss*fleck)-.016;
    ` : ''}vec3 haus=mix(vec3(dot(vColor.rgb,vec3(.2126,.7152,.0722))),vColor.rgb,${hausFarbe});
    vec3 ton=haus*vec3(${wandTon.map(x=>x.toFixed(2)).join(",")})*anstrich*(1.-feuchte-.055*floor(vZustand.x));
    if(abs(vRaumUv.z-9.)<.1) ton*=mix(vec3(.64,.67,.71),vec3(.29,.41,.19),1.-smoothstep(0.,.15,vHoehe));${wandspur}
    float grau=mix(.63,dot(anstrich,vec3(.2126,.7152,.0722)),.36);
    vec3 sand=mix(vec3(${(unterputzTon[0]*.2126+unterputzTon[1]*.7152+unterputzTon[2]*.0722).toFixed(3)}),vec3(${unterputzTon.join(",")}),.8)*grau*.95;
    float lippe=1.-smoothstep(.0,.025+breite*.45,abs(randAbstand));
    diffuseColor.rgb=mix(ton,sand,kern)*(1.-.39*lippe);
    vec2 kante=q*lippe*.72;
    korn.xy=.85*korn.xy-kante;
    kalkNormale=normalize(scanT*korn.x+scanB*korn.y+scanN*korn.z);
    efeuDeckung=0.;
    if (schnitt && length(vViewPosition)>=uKalkNah) discard;
    if (!schnitt && randAbstand<0. && length(vViewPosition)<uKalkNah) discard;
  }`;
