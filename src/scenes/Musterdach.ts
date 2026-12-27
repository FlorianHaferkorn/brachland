/** D1635 · Werkstatthalle. Alle Maße in Metern, örtlich vom Tor aus.
 * First und Traufe aus dem Deckfeld, waagerechte Achse parallel zur Außenwand.
 * Latten, Falze, Montageabstände und Rinnengefälle sind Setzungen. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { dorfmessAus } from '../world/dorfheute.js';
import { mulberry } from '../world/wandschaden.js';
import type { Musterbau, Punkt } from './Musterbau.js';

const breite = 13.826, lauf = 5.735, fall = 1.76, first = 5.64, mitte = -4.79;
const laenge = Math.hypot(lauf, fall), winkel = Math.atan2(fall, lauf);
const spalten = Math.round(breite / daten.pfanne.breiteM), reihen = Math.round(laenge / daten.pfanne.schrittM);
const schritt = laenge / reihen, deckmass = breite / spalten, griff = daten.pfanne.uebergriffM;
const eisen = '#80786c', rost = '#875438', kupfer = '#988872', holz = '#826b56';
type Material = string | T.MeshStandardMaterial;

/** Auf der Schalung gemessen. v läuft zur Rinne, h senkrecht zur Dachhaut. */
function fluegel(s: number) {
  return (x: number, v: number, h: number): Punkt =>
    [x, first + (lauf*h-fall*v)/laenge, mitte+s*(lauf*v+fall*h)/laenge];
}

function flaeche(p: number[], uv: number[], index: number[]) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Ausschnitte zwischen den Fugen des Fotos roof_tiles_14, abgenommen
 * auf 400 × 400 px. Die Überdeckung und ihr Schatten entstehen am Profil. */
const steine = [
  [10,17],[34,47],[58,107],[82,137],[108,76],[133,166],[156,16],[182,198],
  [208,260],[235,109],[260,230],[285,139],[309,17],[334,292],[361,76],[286,294],
];

function pfanne(wulst: number) {
  const p: number[]=[], uv: number[]=[], index: number[]=[];

  // Unter dem Wulst liegt der Gegenfalz der Nachbarpfanne. Setzung 6 mm
  // seitliche Deckung, bis 3 mm Höhenunterschied zwischen den Pressformen.
  const profil = [[0,.013],[.084,.028],[.14,.033+wulst],[.265,.004],[.59,0],[1,.006]];
  for(const [u,h] of profil) {
    const i=p.length/3;
    for(const [v,t,zeile] of [[0,.014,0],[.984,.039,19],[1,.033,20],[1,.015,22]]) {
      p.push((u-.5)*(deckmass+.006),h+t,v);
      uv.push(18*u/400,-zeile/400);
    }
    if(i) for(let j=i;j<i+3;j++) index.push(j-4,j-3,j,j,j-3,j+1);
  }
  // Getrennte Normalen am Seitenabschluss. Dieselben Eckpunkte für
  // Seiten und Deckfläche zogen die Glanzkante quer über die ganze Pfanne.
  for(const i of [0,(profil.length-1)*4]) {
    const j=p.length/3;
    p.push(...p.slice(i*3,i*3+12),p[i*3]+(i===0?.006:-.006),0,0);
    for(let k=i;k<i+4;k++) uv.push(uv[k*2]+.07*p[k*3+1],uv[k*2+1]);
    uv.push(uv[i*2],uv[i*2+1]);
    for(let k=j;k<j+3;k++) {
      if(i===0) index.push(j+4,k+1,k);
      else index.push(j+4,k,k+1);
    }
  }
  // Die Schalung und die jeweils folgende Reihe verdecken die
  // Unterseite. Die Tropfnase und beide Auflager bleiben im Profil.
  return flaeche(p,uv,index);
}

/** Dieselben Auflagen, Atlasfelder und Übergriffe in allen Stufen.
 * Im Mittelbereich den Wulst und die Tropfnase, in der Ferne nur
 * den geneigten Rücken und die abgedunkelte Unterkante auflösen. */
export function fernpfanne(weit:boolean) {
  const pos:number[]=[],uv:number[]=[],ton:number[]=[],index:number[]=[];
  for(const [u,h] of (weit ? [[0,0],[1,0]] : [[0,.013],[.14,.033],[.265,.004],[1,.006]])) {
    const k=pos.length/3;
    for(const [z,y,v,f] of [[0,.014,0,.62],[1,.039,20,1],[1,.015,22,.34]]) {
      // Am verdeckten Kopf beide Außenkanten auf die Schalung
      // führen. 1,5 % der Länge rücken sie unter die Firsthaube.
      const fuss=!z && (u===0 || u===1);
      pos.push((u-.5)*(deckmass+(fuss?-.006:.006)),fuss?0:h+y,fuss?.015:z);
      uv.push(18*u/400,-v/400);
      ton.push(f,f,f);
    }
    if(k) for(let j=k;j<k+2;j++) index.push(j-3,j-2,j,j,j-2,j+1);
  }
  const geo=flaeche(pos,uv,index);
  geo.setAttribute('color',new T.Float32BufferAttribute(ton,3));
  return geo;
}

/** Offenes Blechprofil mit gebördeltem Rand längs der X-Achse. */
function profilbogen(radius:number, von:number, bis:number, n:number) {
  const p:number[]=[], uv:number[]=[], index:number[]=[];
  for(let i=0;i<=n;i++) {
    const w=von+(bis-von)*i/n;
    for(const x of [-.5,.5]) {
      p.push(x,radius*Math.cos(w),radius*Math.sin(w));
      uv.push(x+.5,i/n);
    }
    const j=i*2;
    if(i) index.push(j-2,j,j-1,j,j+1,j-1);
  }
  return flaeche(p,uv,index);
}

function lage(ort:Punkt, drehung:Punkt, mass:Punkt):T.Matrix4 {
  return new T.Matrix4().compose(new T.Vector3(...ort),
    new T.Quaternion().setFromEuler(new T.Euler(...drehung)),new T.Vector3(...mass));
}

function deckung(b:Musterbau) {
  const wurf=mulberry(daten.muster.saat);
  const versatz=mulberry(daten.muster.saat+39);
  const glasur=b.material('pfanne','#fffaf3');
  glasur.side=T.DoubleSide;
  glasur.normalScale.setScalar(.43);
  glasur.customProgramCacheKey=()=>'Pfannenatlas1684';
  glasur.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 kachel;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv += kachel;
      vNormalMapUv += kachel;
      vAoMapUv += kachel;
      vRoughnessMapUv += kachel;
      vMetalnessMapUv += kachel;
    `);
  };
  // Drei Pressformen statt einer Form je Foto. Die Wulsthöhe
  // weicht um höchstens 1 mm von der bisherigen Sinuskurve ab.
  const formen=[-.002,0,.002].map(pfanne);
  const pfannen=steine.map(([x,y],i)=>({
    geo:formen[1+Math.round(1.5*Math.sin(i*4))],
    kachel:new T.Vector2(x/400,1-y/400),
  }));
  const moos=new T.IcosahedronGeometry(1,0);
  const belag=['#818047','#656534'].map(color=>new T.MeshStandardMaterial({color,roughness:.96}));
  const schalung=b.material('holz', '#785f4a');
  const band=new T.MeshStandardMaterial({color:'#c6b59b',roughness:.61,metalness:.25,side:T.DoubleSide});
  for(const s of [-1,1]) {
    const ort=fluegel(s), neigung:Punkt=[s*winkel,0,0];
    b.brett('Schalung',ort(0,laenge/2,-.022),[breite,.044,laenge+.018],schalung,0,neigung);
    for(let i=0;i<=18;i++) {
      const x=(i-9)*.758;
      b.brett('Sparrenkopf',ort(x,laenge/2,-.136),[.11,.19,laenge-.048],holz,.007,neigung);
    }
    for(const x of [-1,1]) {
      const a=x*(breite/2+.011);
      b.brett('Ortgang',ort(a,laenge/2,-.057),[.033,.239,laenge+.04],schalung,.007,neigung);
      b.brett('Ortgangblech',ort(a-x*.027,laenge/2,.067),[.095,.012,laenge+.055],eisen,.004,neigung);
    }
    for(let i=0;i<spalten;i++) for(let j=0;j<reihen;j++) {
      if(s>0 && j>=3 && i>=10 && i<(j<10?16:14)) continue;
      // Einzelne gelockerte Pfannen rutschen bis 26 mm zur Rinne.
      // Bei 62 mm Überdeckung und 10,5 mm Längentoleranz bleibt der Stoß gedeckt.
      const rutsch=j>0 && j<reihen-1 && versatz()<.08 ? .014+.012*versatz() : 0;
      const x=(i+.5)*deckmass-breite/2, v=j*schritt-.012+rutsch, d=schritt+griff+(wurf()-.5)*.021;
      const m=lage(ort(x,v,0),[s*winkel,s<0?Math.PI:0,(wurf()-.5)*.027],[1,1,d]);
      const {geo,kachel}=pfannen[Math.floor(wurf()*pfannen.length)];
      b.teil('Dachpfanne',geo,glasur,m,kachel);
      // Feuchte hält sich vor allem im seitlichen Falz der Nordseite und unter der Überdeckung.
      // Nordost (−Z in der Welt) trocknet langsamer. Auf der Südwestseite
      // hält die Deckung neben dem Flicken zusätzlich ablaufendes Wasser.
      const nebenBlech=j>=3 && (i===9 || i===(j<10?16:14));
      const feucht=s<0 ? .32 : nebenBlech ? .45 : .17;
      if(wurf()<feucht*(1+Math.cos(i*.47+j*.33))) {
        const a=x-s*deckmass*.194, ton=belag[wurf()<.5?0:1];
        // Polster längs der Wasserkehle und unter der Tropfnase der oberen Reihe.
        b.teil('Fugenmoos',moos,ton,
          lage(ort(a,v+griff+.062,.029),neigung,[.023+wurf()*.025,.020,.084+wurf()*.112]));
        if(j && versatz()<.63) b.teil('Fugenmoos',moos,ton,
          lage(ort(a+s*.078,v+griff+.018,.031),neigung,[.071+versatz()*.069,.020,.032]));
      }
    }
    rinne(b,s,band);
  }
  const haube=profilbogen(.149,-1.34,1.34,10), falz=profilbogen(.159,-1.35,1.35,10);
  // Ein seitlicher Wulst greift über die vorige Pfanne und liegt auf ihr auf.
  const rand=falz.attributes.position;
  for(let i=0;i<rand.count;i+=2) {
    rand.setY(i,rand.getY(i)*.925);
    rand.setZ(i,rand.getZ(i)*.925);
  }
  falz.computeVertexNormals();
  b.brett('Firstlatte',[0,first+.064,mitte],[breite,.143,.087],holz);
  for(let i=0;i<38;i++) {
    const x=(i+.5)*breite/38-breite/2;
    // Die Firstklammer greift an der Überdeckung durch die Haube in die Latte.
    b.brett('Firstklammer',[x+.16,first+.141,mitte],[.024,.071,.036],eisen);
    b.teil('Firstfalz',falz,eisen,lage([x+.166,first+.006,mitte],[0,0,.032],[.034,1,1]));
    b.teil('Firstpfanne',haube,i%3?'#817261':'#907a61',lage([x,first+.006,mitte],[0,0,.032],[breite/38+.042,1,1]));
  }
}

function flicken(b:Musterbau) {
  const ort=fluegel(1), neigung:Punkt=[winkel,0,0];
  const blech=b.material('blech','#fff9ee');
  blech.side=T.DoubleSide;
  blech.metalness=.25;
  blech.vertexColors=true;
  // Das Profil selbst liefert die Wellen. Nur die feine Korrosion aus der
  // Normalkarte übernehmen, damit keine zweite Wellenteilung sichtbar wird.
  blech.normalScale.setScalar(.12);
  for(const [n,j,ende,hub] of [[4,10,reihen,.035],[6,3,10,.065]]) {
    const x=(10+n/2)*deckmass-breite/2, v=j*schritt-.025, tiefe=ende*schritt-v+.059;
    const wellen=n*3, l=n*deckmass+.047;
    const p:number[]=[], uv:number[]=[], index:number[]=[], ton:number[]=[];
    const achsen=[.1,tiefe*.49,tiefe-.13];
    const zeilen=[0,...achsen.flatMap(t=>[t-.034,t,t+.06,Math.min(tiefe-.02,t+.46)]),tiefe,tiefe];
    const m=zeilen.length;
    for(let a=0;a<=wellen*8;a++) {
      const u=a/(wellen*8), h=.012*(1-Math.cos(a*Math.PI/4)), k=p.length/3;
      // Rost direkt am Blech statt einer zweiten Fläche 1 mm darüber.
      // Querabstand zum nächsten verschraubten Wellenberg, in Metern.
      const schraube=Math.floor((a+4)/16);
      const abstand=Math.abs(a-4-16*schraube)*l/(8*wellen);
      const rinne=1-h/.024;
      for(const [i,t] of zeilen.entries()) {
        const umbug=i===m-1;
        p.push((u-.5)*l,h-(umbug?.005:0),t);
        uv.push(u*wellen/29+n*.12,1-(t+(umbug?.005:0))/2.88);
        const kante=umbug || t===tiefe || a===0 || a===wellen*8;
        // An Schnittkanten und in den Tälern hält der Wasserfilm länger.
        // Jeder Schraubensitz ist unterschiedlich stark beschädigt.
        let rost=kante?.86+.13*Math.sin(53*u+t*4):0;
        const saum=Math.exp(-((tiefe-t)/.048));
        rost=Math.max(rost,saum*(.65+.35*rinne));
        if(schraube<wellen/2) for(const z of achsen) {
          const weg=t-z, schaden=.5+.5*Math.sin(11.13*schraube+17*z+n);
          const lang=.21+1.04*schaden, breite=.021+.032*schaden;
          if(weg<0 || weg>=lang) continue;
          const ablauf=(1-weg/lang)**.72;
          const fahne=Math.exp(-((abstand/breite)**2))*(.53+.47*schaden);
          rost=Math.max(rost,ablauf*(fahne+.32*rinne*schaden*Math.exp(-((abstand/.063)**2))));
        }
        ton.push(1-.06*rost,1-.84*rost,1-.97*rost);
        if(k && i) {
          const e=k+i;
          index.push(e-m-1,e-m,e-1,e-1,e-m,e);
        }
      }
    }
    const bahn=flaeche(p,uv,index);
    bahn.setAttribute('color',new T.Float32BufferAttribute(ton,3));
    b.teil('Flickblech',bahn,blech,lage(ort(x,v,hub),neigung,[1,1,1]));
    for(const t of achsen) {
      b.brett('Tragleiste',ort(x,v+t,hub/2),[n*deckmass,hub+.001,.061],holz,0,neigung);
      for(let a=0;a<wellen;a+=2) {
        const u=x+((a+.5)/wellen-.5)*l;
        b.stab('Rost am Schraubloch',ort(u,v+t,hub+.019),ort(u,v+t,hub+.026),.018,rost,8);
        b.stab('Blechschraube',ort(u,v+t,hub-.014),ort(u,v+t,hub+.036),.009,kupfer,6);
      }
    }
  }
}

function solar(b:Musterbau) {
  // Rahmen und Haken als Einheit 63 cm weiter zur Traufe, auf denselben Sparren.
  const ort=fluegel(1), x=-.12, v=1.98, r:Punkt=[winkel,0,0];
  const {modulBreite:w,modulLaenge:h}=daten.zubehoer;
  const platte=(name:string,u:number,t:number,y:number,mass:Punkt,m:Material,fase=0)=>
    b.brett(name,ort(x+u,v+t,y),mass,m,fase,r);
  for(const s of [-1,1]) {
    const t=s*.54;
    platte('Montageschiene',0,t,.11,[2.23,.04,.05],kupfer,.006);
    // Beide Haken reichen durch die Schalung in die Sparren links und rechts der Mitte.
    for(const i of [-1,1]) platte('Dachhaken',i*.758-x,t,.019,[.049,.155,.038],eisen);
    const u=s*(w/2+.016);
    platte('Modulrahmen',u,0,.15,[w,.04,h],'#948a73',.007);
    // Linkes Modul gereinigt, rechts diffuse Staubschicht. Die Putzkarte
    // liefert nur den unregelmäßigen Auftrag, kein Relief auf dem Deckglas.
    const glas=s<0 ? new T.MeshStandardMaterial({color:'#3c485a',roughness:.18})
      : new T.MeshStandardMaterial({color:'#bec3c6',map:b.material('putz').map,roughness:.59});
    platte('Solarglas',u,0,.172,[w-.045,.006,h-.045],glas);
    if(s>0) platte('Staubrand',u,h*.5-.034,.175,[w-.047,.001,.022],'#847861');
    for(let i=-2;i<=2;i++) platte('Zellkontakt',u+i*.165,0,.175,[.005,.002,h-.046],'#aaa79e');
    for(let j=-4;j<=4;j++) platte('Zellkontakt',u,j*.166,.175,[w-.046,.002,.005],'#827d71');
    for(const a of [-1,1]) platte('Modulklemme',u+s*w*.5,a*.54,.152,[.051,.053,.085],eisen);
    const kontakt=ort(x+u,v,.131), abzweig=ort(x,v,.089);
    b.stab('Modulkabel',kontakt,abzweig,.012,'#221f1b');
    if(s>0) b.stab('Kabeldurchführung',abzweig,ort(x,v,-.089),.019,'#221f1b');
  }
}

const rohrX=-5.584;
function rinne(b:Musterbau,s:number,band:T.MeshStandardMaterial) {
  // 3 mm/m Gefälle von beiden Enden zum Einhang. Stirnbrett sitzt vor den Sparren.
  const z=mitte+s*(lauf+.088), y=(x:number)=>3.798+.003*Math.abs(x-rohrX);
  b.brett('Traufbohle',[0,3.744,z-s*.11],[breite,.206,.045],b.material('holz','#bda48a'),.006);
  const zink=new T.MeshStandardMaterial({color:'#8a8b86',side:T.DoubleSide,roughness:.55,metalness:.27});
  const rand=new T.MeshStandardMaterial({color:'#c4c5bd',roughness:.38,metalness:.42});
  const schale=profilbogen(.087,Math.PI*.49,Math.PI*1.51,12);
  for(const [a,c] of [[-breite/2,rohrX],[rohrX,breite/2]]) {
    const m=(a+c)*.5;
    b.teil('Dachrinne',schale,zink,lage([m,y(m),z],[0,0,(y(c)-y(a))/(c-a)],[c-a,1,1]));
    for(const d of [-.087,.087]) b.stab('Wulstrand',[a,y(a),z+d],[c,y(c),z+d],.008,rand,8);
  }
  if(s>0) {
    // Undichte Verbindung in Flucht des Wasserlaufs auf der Torwand.
    const x=2.27;
    const stoss=profilbogen(.089,Math.PI*.48,Math.PI*1.52,12);
    const kante=stoss.attributes.position;
    for(const i of [0,1,kante.count-2,kante.count-1]) kante.setZ(i,kante.getZ(i)*.95);
    stoss.computeVertexNormals();
    b.teil('Rinnenstoß',stoss,band,lage([x,y(x),z],[0,0,.003],[.094,1,1]));
    b.stab('Rost am Stoß',[x,y(x)-.084,z],[x,y(x)-.091,z],.021,rost,8);
  }
  const bogen=profilbogen(.091,Math.PI*.48,Math.PI*1.52,10);
  for(let i=0;i<=18;i++) {
    const x=(i-9)*.758;
    b.teil('Rinneneisen',bogen,band,lage([x,y(x),z],[0,0,0],[.046,1,1]));
    b.stab('Halterhaken',[x-.024,y(x),z+s*.087],[x+.024,y(x),z+s*.087],.013,band,8);
    b.brett('Halterlasche',[x,3.75,z-s*.092],[.035,.152,.013],kupfer);
    b.stab('Rost am Halter',[x,3.698,z-s*.099],[x,3.698,z-s*.08],.012,rost,6);
  }
  for(const x of [-breite/2,breite/2])
    b.brett('Rinnenboden',[x,y(x)-.042,z],[.008,.089,.175],eisen);
  const ort=(h:number,q:number):Punkt=>[rohrX,h,mitte+s*(4.79+q)];
  b.stab('Ablaufstutzen',ort(3.728,1.033),ort(3.579,1.033),.065,eisen,12);
  const kurve=new T.CatmullRomCurve3([[3.62,1.033],[3.544,1.027],[3.495,.97],
    [3.19,.212],[3.131,.147],[3.035,.133]].map(([h,q])=>new T.Vector3(...ort(h,q))));
  b.teil('Fallrohrbogen',new T.TubeGeometry(kurve,16,.049,12,false),eisen);
  for(const [h,q] of [[3.584,1.031],[3.053,.133]])
    b.stab('Rohrmuffe',ort(h-.028,q),ort(h+.028,q),.054,kupfer,12);
  if(s<0) {
    b.stab('Fallrohr Nord',ort(3.063,.133),ort(.187,.133),.049,eisen,12);
    b.stab('Auslauf Nord',ort(.2,.133),ort(.017,.525),.049,eisen,12);
    for(const h of [1.25,2.95]) b.stab('Wandanker Nord',ort(h,.133),ort(h,-.019),.025,kupfer,8);
    return;
  }
  // Gescanntes System von Poly Haven, Baugröße 0,1 m statt 0,16 m Rohrdurchmesser.
  // Ursprung mittig unter der Hülle, die Schelle sitzt 6 cm vor deren Mitte.
  function scan(name:string,h:number,q:number,hoehe?:number) {
    const teil=b.modell('modular_metal_gutter_'+name);
    teil.position.set(...ort(h,q));
    teil.scale.set(.64,hoehe??.64,.64);
    b.gruppe.add(teil);
  }
  scan('section',1.033,.133,2.04);
  scan('outlet',.805,.168);
  // Kurzes eingestecktes Endstück bis in die lichte Öffnung des Fasses.
  const spitze = new T.LineCurve3(new T.Vector3(...ort(.883,.194)),new T.Vector3(...ort(.76,.317)));
  const mund = new T.MeshStandardMaterial({color:'#3b3933',side:T.DoubleSide});
  b.teil('Ausguss',new T.TubeGeometry(spitze,1,.046,16,false),mund);
  for(const h of [1.25,2.95]) {
    scan('bracing',h-.032,.086);
    b.stab('Schellenband',ort(h-.013,.133),ort(h+.013,.133),.055,eisen,14);
    for(const a of [-1,1]) b.brett('Spannöse',[rohrX+a*.055,h,.133],[.027,.023,.019],kupfer,.003);
  }
}

export function musterdach(b:Musterbau):void {
  if(dorfmessAus('dach')) {
    // Die geschlossene Schalung hält die Lichtverhältnisse in der Werkstatt stabil.
    for(const s of [-1,1]) b.brett('Schalung',fluegel(s)(0,laenge/2,-.022),
      [breite,.044,laenge+.018],b.material('holz','#785f4a'),0,[s*winkel,0,0]);
    return;
  }
  deckung(b);
  flicken(b);
  solar(b);
}
