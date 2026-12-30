/** D1635 · Werkstatthof ab Torachse. Maße in Metern, Abstände und Arten als Setzung. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { mulberry } from '../world/wandschaden.js';
import { dorfmessAus } from '../world/dorfheute.js';
import { blattlicht } from './Dorflaub.js';
import type { Musterbau, Punkt } from './Musterbau.js';

const {sin,cos,PI}=Math;
const lage=(p:Punkt,mass:Punkt,y=0,z=0,x=0)=>new T.Matrix4().compose(new T.Vector3(...p),
  new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ')),new T.Vector3(...mass));

/** Dunkler Rindensaum und radialer Trockenriss an der Schnittfläche.
 * Nur die inneren Ringe schwanken, der Außenrand folgt dem Stammprofil. */
function stirnholz() {
  const pos:number[]=[.11,-.04,0], uv:number[]=[.35,.35], ton:number[]=[.72,.59,.43], index:number[]=[];
  let start=0;
  for(const [r,f] of [[.53,.94],[.88,1],[.94,.24],[1,.12]]) {
    const k=pos.length/3;
    for(let i=0;i<10;i++){
      const a=i*PI/5+PI/2, d=r+(1-r)*.09*sin(7*a+.3);
      pos.push(d*cos(a),d*sin(a),0);
      uv.push(.36+.245*d*cos(a),.51+.16*d*sin(a));
      const licht=f*(.94+.06*sin(i*13.47));
      ton.push(licht,licht,licht);
      const j=(i+1)%10;
      if(start===0) index.push(0,k+i,k+j);
      else index.push(start+i,k+i,k+j,start+i,k+j,start+j);
    }
    start=k;
  }
  const k=pos.length/3;
  pos.push(.11,-.04,0,.54,.24,.0007,.52,.31,.0007,.72,.48,0);
  uv.push(.35,.35,.47,.41,.47,.4,.52,.45);
  for(let i=0;i<4;i++)ton.push(.09,.07,.05);
  index.push(k,k+1,k+2,k+1,k+3,k+2);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(ton,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Der nächste Stamm berührt die beiden darunter. Schnittpunkt der Kreise
 * um beide Mittelpunkte mit der Summe der jeweiligen Radien. */
function holzstoss(b:Musterbau,w:()=>number) {
  const x=-7.20,z=-.17;
  const holz=b.material('holz','#ccab82');
  const y=Math.min(...[-1,0,1].flatMap(a=>[-.27,.27].map(v=>b.boden(x+a,z+v))));
  b.brett('Lagerholz',[x,y+.055,z],[1.94,.115,.59],holz,.007);
  for(const a of [-1,1]){
    const u=a*.91, unten=1.427+u*Math.tan(.142)-.0345/cos(.142);
    // Die Pfette überbrückt die beiden Stützen und trägt alle sechs Dachbretter.
    b.brett('Lagerpfette',[x+u,y+unten-.041,z],[.092,.084,.752],holz,.006,[0,0,.142]);
    const h=unten-.192;
    for(const v of [-1,1]){
      b.brett('Holzstütze',[x+u,y+.11+h/2,z+v*.25],[.085,h,.084],holz,.007);
      b.stab('Kopfband',[x+u,y+unten-.34,z+v*.25],[x+a*.61,y+unten-.043*a,z+v*.25],.036,'#604633');
    }
  }
  for(let i=0;i<6;i++) b.brett('Schutzdach',[x,y+1.427,z+(i-2.5)*.136],
    [2.088,.069,.136],b.material('holz',i%2?'#8f7455':'#756047'),.006,[0,0,.142]);
  const rinde=new T.CylinderGeometry(1,1,1,10,1,true).rotateX(PI/2);
  const schnitt=stirnholz();
  const palette=['#ffedc5','#f8d59b','#fff7db','#f0c992'].map(farbe=>{
    // Helles Splintholz am frischen Schnitt. Die dunkle Längsfaser der
    // Holzkarte nur schwach einmischen. Rinde und Risse bleiben Eckfarben.
    const m=b.material('holz',farbe).clone();
    m.customProgramCacheKey=()=>'Hirnholz1684';
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 holz = texture2D(map,vMapUv).rgb;
        // Das Splintholz am frischen Schnitt ist heller als die Rinde.
        vec2 radial = (vMapUv-vec2(.36,.51))/vec2(.245,.16);
        float ring = length(radial) * 55. + 2. * holz.r;
        float spaetholz = smoothstep(.57,1.,sin(ring)) * (1.-smoothstep(.4,2.,fwidth(ring)));
        diffuseColor.rgb *= mix(vec3(.86,.82,.74),holz,.15) * (1.-.23*spaetholz);
      `);
    };
    m.vertexColors=true;
    return m;
  });
  let reihe:{u:number;v:number;r:number}[]=[];
  for(let i=0;i<10;i++){
    const r=.076+w()*.019;
    const a=reihe.at(-1);
    reihe.push({u:a?a.u+a.r+r:-.866+r,v:.112+r,r});
  }
  for(let j=0;j<7;j++){
    for(const {u,v,r} of reihe) {
      // Der Inkreis jedes kantigen Scheits liegt auf seinen Nachbarn.
      const radius=r/cos(PI/10);
      const t=.43+.075*w(),winkel=w()*PI;
      const ort:Punkt=[x+u,y+v,z+.016];
      b.teil('Scheitrinde',rinde,b.material('holz',w()<.5?'#6c5034':'#584226'),lage(ort,[radius,radius,t],0,winkel));
      for(const s of [-1,1]) {
        const ende:Punkt=[x+u,y+v,ort[2]+s*t/2];
        b.teil('Stirnholz',schnitt,palette[Math.floor(4*w())],lage(ende,[radius,radius,1],s<0?PI:0,s*winkel));
      }
    }
    reihe=reihe.slice(1).map((a,i)=>{
      const l=reihe[i],r=.073+w()*.023,dx=a.u-l.u,dy=a.v-l.v,d=Math.hypot(dx,dy);
      const q=((r+l.r)**2-(r+a.r)**2+d*d)/(2*d),h=Math.sqrt((r+l.r)**2-q*q);
      return {u:l.u+(dx*q-dy*h)/d,v:l.v+(dy*q+dx*h)/d,r};
    });
  }
}

/** Außenblätter hängen über, der hellere Mittelnerv bleibt aufgerichtet. */
function blattform(schmal:boolean) {
  const g=new T.BufferGeometry(),werte:number[]=[],index:number[]=[],ton:number[]=[];
  const n=schmal?4:9;
  for(let i=0;i<=n;i++){
    const t=i/n,h=t*(2.18-1.34*t),r=.017+.5*Math.pow(sin(PI*t),schmal?.53:.74);
    for(const s of [-1,0,1]){
      const rand=schmal?1:1+.16*sin(4*i+s);
      werte.push(s*r*rand,h-(schmal?.014:.14)*Math.abs(s)*r,t*t+.054*r*s);
      const f=(.28+.72*Math.sqrt(t))*(s===0?1.26:rand*.86);
      ton.push(f,f,f*.87);
    }
    const k=i*3;
    if(i>0) for(const j of [k,k+1])index.push(j-3,j,j-2,j,j+1,j-2);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(werte,3));
  g.setAttribute('color',new T.Float32BufferAttribute(ton,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Von der Torlaibung und der feuchten Putzkante abrücken, dahinter
// bleibt ein Streifen für den Wurzelstock des Hartriegels.
const beetLinks=1.76,beetHinten=.47;
const front=daten.muster.torwand, tor=front.torBreiteM/2;
const mitte=(z:number)=>-.23*z*z;
const bestand=(z:number)=>1.28-.107*z+.083*sin(4*z)-.37*T.MathUtils.smoothstep(z,.35,1.52);

const mehr=(z:number)=>(tor-1.30)*(1-T.MathUtils.smoothstep(z,.35,1.52));
const halbeSpur=(z:number)=>bestand(z)+mehr(z);

/** Abrieb in der Tormitte, humoser Rand. Höhen folgen dem Dreiecksnetz des Geländes. */
function spur(b:Musterbau,w:()=>number){
  const pos:number[]=[],farbe:number[]=[],uv:number[]=[],index:number[]=[];
  for(let j=0;j<=36;j++) for(let i=0;i<=24;i++) {
    const z=.33+.088*j,u=(i-12)/12;
    const x=mitte(z)+u*halbeSpur(z)+.032*(w()-.5);
    // Nach dem breiten Vortritt zwei ineinanderlaufende Schrittfolgen.
    const versatz=x-mitte(z)-.083*sin(5*z);
    const tritt=Math.exp(-((Math.abs(versatz)-.147)**2)/.074);
    // Ausgetretene Mitte, an den Seiten mischen sich Humus und Gras.
    // Ortsfest ausgefranster Saum ohne deckende Außenkante.
    const boden=1-Math.abs(u)+.072*sin(11*x+5*z)+.045*sin(19*z-7*x);
    const rand=T.MathUtils.smoothstep(boden,.055,.70+.13*w())*T.MathUtils.smoothstep(36-j,0,10);
    const ton=.48+.68*tritt+.16*w()+.13*sin(5*x+z*2);
    pos.push(x,b.boden(x,z)+.005-(1-rand)**3*.008,z);
    uv.push(x/1.12+.05*sin(3*z),z/1.18+.04*cos(3*x));
    farbe.push(ton,ton*(.82+.08*tritt),ton*(.62+.19*tritt),rand);
    const k=j*25+i;
    if(i*j)index.push(k-26,k-1,k,k-26,k,k-25);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(farbe,4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const erde=b.material('beton','#f5e6cf').clone();
  erde.vertexColors=true;erde.transparent=true;erde.depthWrite=false;
  b.teil('Torspur',geo,erde);
  // Angeschwemmte Erde am Fuß des Putzes. Die Außenkante taucht ins Gelände ein.
  for(const [von,bis] of [[-6.07,-tor-.01],[tor+.01,6.07]]) {
    const pos:number[]=[],uv:number[]=[],farbe:number[]=[],index:number[]=[];
    for(let i=0;i<=80;i++) {
      const x=von+(bis-von)*i/80, breite=.16+.045*sin(x*5)+.036*cos(x*14);
      const rand=Math.min(1,i*.5,(80-i)*.5);
      const ende=Math.min(.257,.074+breite*rand,.093+Math.abs(x+5.584)**2);
      for(const [j,z] of [.03,.069,ende].entries()) {
        const ton=.49+j*.23;
        pos.push(x,b.boden(x,z)+[.026,.018,-.015][j]*(.8+.2*sin(x*17)),z);
        uv.push(x/1.63,z/1.8);
        farbe.push(ton,ton*.73,ton*.51,j===2?0:rand);
        const k=i*3+j;
        if(i*j)index.push(k-4,k-3,k,k-4,k,k-1);
      }
    }
    const rand=new T.BufferGeometry();
    rand.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    rand.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    rand.setAttribute('color',new T.Float32BufferAttribute(farbe,4));
    rand.setIndex(index);
    rand.computeVertexNormals();
    b.teil('Erdrand',rand,erde);
  }
  // Schuhe drücken die Mitte fest und schieben groben Kies an den Wegrand.
  const kies=new T.DodecahedronGeometry(1);
  const splitter=new T.OctahedronGeometry(1);
  for(let i=0;i<390;i++){
    const z=.36+w()*2.99,u=(i%2?1:-1)*(i%4<2 ? .72+.56*w() : 1.21*Math.sqrt(w()));
    const x=mitte(z)+u*halbeSpur(z),r=.009+(.016+.043*Math.abs(u))*w()**3;
    b.teil('Kies',r>.045?kies:splitter,w()<.5?'#baaa8d':'#8c7c63',
      lage([x,b.boden(x,z)-.001,z],[r,.005+r*(.29+.28*w()),r*(.5+.34*w())],w()*6,.22*w()));
  }
}

/** Sieben bogige Halme oder sechs breit ausladende Blätter einer Wegerichrosette.
 * Jeder Horst teilt einen Wurzelpunkt. Dunkle Blattscheiden im Schatten der Spitze. */
function horst(w:()=>number,kraut:boolean,fern=false) {
  const pos:number[]=[],ton:number[]=[],index:number[]=[];
  for(let j=0;j<(kraut?6:7);j++){
    const a=2.4*j+w()*.74, hoch=.52+.53*w(), weit=1.27-hoch*.89;
    const k=pos.length/3, breite=(kraut?.184:.062)*(.72+.6*w());
    // Die unterirdische Blattscheide läuft in einen Punkt aus.
    for(const [t,r] of [[0,0],[.42,kraut?.72:1],[.77,kraut?1:.52],[1,0]]) {
      if(fern && t===.77) continue;
      const z=weit*t*t,y=hoch*t*(1.78-.9*t);
      for(const s of r ? [-1,1] : [0]) {
        const x=s*breite*r, f=.28+.73*t;
        pos.push(cos(a)*x+sin(a)*z,y+.013*s*r,cos(a)*z-sin(a)*x);
        ton.push(f*(.82+.24*t),f,.88*f);
      }
    }
    index.push(k,k+1,k+2,k+1,k+3,k+2);
    if(!fern) index.push(k+2,k+3,k+4,k+3,k+5,k+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(ton,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Über 10 m genügt eine Biegung je Halm für die gemeinsame Silhouette. */
export function fernhorst() {
  return horst(mulberry(daten.muster.saat+39),false,true);
}

function saum(b:Musterbau,wurf:()=>number,laub:T.MeshStandardMaterial[]) {
  const gruen=new T.MeshStandardMaterial({color:'#a9ad53',vertexColors:true,side:T.DoubleSide});
  const kraut=gruen.clone();
  kraut.color.set('#93a64e');
  const formen=[horst(wurf,false),horst(wurf,false),horst(wurf,true)];
  const blatt=new T.BufferGeometry();
  // Trockenes Falllaub mit gewölbtem Mittelnerv und leicht aufgerollter Spitze.
  // Der Stiel steckt im Boden, die Längsachse folgt dem Hang.
  blatt.setAttribute('position',new T.Float32BufferAttribute([
    0,1,.43, 0,0,0, -.34,.35,.13, -.48,.28,.39, -.31,.22,.73,
    .06,.58,1, .32,.36,.71, .5,.43,.4, .33,.28,.14,
  ],3));
  blatt.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,5, 0,5,6, 0,6,7, 0,7,8, 0,8,1]);
  blatt.computeVertexNormals();
  const [beetBreite,beetTiefe]=daten.muster.beetM;
  // Unabhängige Nachsaat im trockenen Streifen. Kleine Horste ab 8 cm
  // Wandabstand, dieselben Ausschlüsse wie an Tonne, Tor und Beet.
  const nachsaat=mulberry(daten.muster.saat+82);
  for(let i=0;i<1340;i++) {
    const w=i<1120 ? wurf : nachsaat;
    // Dichte Nester an der Wand und zwischen den Tritten am Rand des Zugangs.
    const wand=i<435 || i>=1120,weg=i>=835 && !wand;
    const u=w()*12-6, z=i>=1120?.08+.3*w():wand?.065+.57*w()**2:.24+w()*2.9;
    // Bestehende Saat und Blattzahl erhalten, nur den Saum am Tor versetzen.
    const alt=weg?mitte(z)+(i%2?1:-1)*(bestand(z)+.71*w()**2-.25):u;
    const x=alt+Math.sign(alt-mitte(z))*mehr(z)*(1-T.MathUtils.smoothstep(Math.abs(alt),1.45,1.95));
    const abstandBeet=Math.max(beetLinks-alt,alt-beetLinks-beetBreite,beetHinten-z,z-beetHinten-beetTiefe);
    const frei=Math.min(abstandBeet,Math.hypot(x+5.584,z-.399)-front.fassDurchmesserM/2,z-.04);
    if(frei<.032)continue;
    const rand=Math.abs(alt-mitte(z))-bestand(z);
    if(rand<-.26 || (z<.42 && Math.abs(alt)<1.4))continue;
    const y=b.boden(x,z), nest=.5+.24*sin(alt*4.77+z*3)+.26*sin(alt*2.7-z*6);
    if(y>.26 || !wand&&!weg&&nest<w()*.7) continue;
    const art=w()<(weg?.29:.12)?2:i%2;
    const h=(i>=1120?.09+.087*w():.088+.21*nest*w()+.13*Math.max(0,1-2*z)*w())*(.28+.72*T.MathUtils.smoothstep(rand,-.24,.22));
    const ausladung=Math.min(.8*h,frei,Math.max(beetLinks-x,x-beetLinks-beetBreite,beetHinten-z,z-beetHinten-beetTiefe));
    b.teil(art===2?'Wegerich':'Sockelgras',formen[art],art===2?kraut:gruen,
      lage([x,y-.009,z],[ausladung,art===2?h*.46:h,ausladung],w()*PI*2));
    if(i>=1120 || w()>(Math.abs(rand)<.26?.89:.46)) continue;
    // Setzung: 4–8 cm, maximal 14 % der Blattlänge aufgewölbt.
    const a=w()*PI*2,l=Math.min(.04+.04*w(),frei);
    const dy=b.boden(x+sin(a)*l,z+cos(a)*l)-y;
    b.teil('Falllaub',blatt,laub[4+(i%2)],lage([x,y-.001,z],[l*.56,l*.14,l],a,0,-Math.atan2(dy,l)));
  }
}

/** Rundliche Spreite mit angedeuteten Seitenlappen. Das erste Dreieck
 * verbindet den Blattstiel mit der gewölbten Basis am Mittelnerv. */
export function efeu() {
  const pos:number[]=[0,.47,.23,-.025,0,0,.025,0,0],ton:number[]=[1.24,1.22,.96,.53,.48,.31,.53,.48,.31];
  const index:number[]=[1,2,3];
  const rand=[[0,.18],[-.26,.105],[-.45,.21],[-.49,.42],[-.35,.72],
    [.035,1],[.34,.74],[.49,.43],[.44,.22],[.26,.11]];
  for(const [i,[x,y]] of rand.entries()) {
    pos.push(x,y,.18+y*.12-Math.abs(x)*.25);
    const f=.88+.16*y+.12*x;
    ton.push(f,f,f*.87);
    index.push(0,3+(i+1)%rand.length,3+i);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(ton,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Junger Stock mit gegenständigen Blattpaaren hinter der rechten
 * Beetecke. Die Ruten biegen sich nach außen, unten verholzt. */
function hartriegel(b:Musterbau) {
  const w=mulberry(daten.muster.saat+27), blatt=new T.BufferGeometry();
  blatt.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, -.48,.37,.09, 0,.51,.19, .45,.36,.065, -.33,.71,.12, .29,.74,.1, 0,1,.04,
  ],3));
  blatt.setIndex([0,3,2,0,2,1,1,2,4,2,3,5,4,2,6,2,5,6]);
  blatt.computeVertexNormals();
  const farben=['#3c4926','#51592b','#606431','#80612e'].map(color=>
    new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.82}));
  for(let i=0;i<9;i++){
    const x=4.96+.13*(w()-.5),z=.53+.13*(w()-.5), h=1.1+w()*.91, a=i*2.4;
    let fuss:Punkt=[x,b.boden(x,z)-.028,z];
    for(let j=1;j<=7;j++){
      const t=j/7;
      const p:Punkt=[x+.44*t*t*sin(a)+.045*sin(j*1.6),fuss[1]+h/7,z+.29*t*t*cos(a)];
      b.stab('Hartriegel',fuss,p,.013-.01*t,'#633f28',3);
      if(j>=3) {
        const ende:Punkt=[p[0]+.18*sin(a+j),p[1]+.09+w()*.09,p[2]+.086*cos(a+j)];
        b.stab('Gartenzweig',p,ende,.003,'#62452b',3);
        for(let k=1;k<=4;k++) for(const s of [-1,1]) {
          const ort:Punkt=[p[0]+(ende[0]-p[0])*k/4,p[1]+(ende[1]-p[1])*k/4,p[2]+(ende[2]-p[2])*k/4];
          const l=.061+.047*w();
          b.teil('Strauchblatt',blatt,farben[w()<.06?3:Math.floor(w()*3)],
            lage(ort,[l*.6,l,l],a+k*1.51,s*(1.02+.88*w()),.31*w()));
        }
      }
      fuss=p;
    }
  }
}

export function mustergarten(b:Musterbau) {
  const w=mulberry(daten.muster.saat+12);
  holzstoss(b,w);
  spur(b,w);
  const blatt=blattform(false),halm=blattform(true);
  // Ältere äußere Lauchblätter knicken unter ihrem eigenen Gewicht ab.
  const bogen=halm.clone(), spitze=bogen.attributes.position;
  for(let i=0;i<spitze.count;i++) {
    const t=Math.floor(i/3)/4;
    spitze.setY(i,spitze.getY(i)-.49*t**3);
  }
  bogen.computeVertexNormals();
  const laub=['#687634','#829549','#9ca556','#677f3e','#746033','#ad8a4c'].map((color,i)=>
    new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.82,vertexColors:i<4}));
  const [l,t]=daten.muster.beetM,x=beetLinks+l/2,z=beetHinten+t/2;
  const y=Math.min(...[-1,1].flatMap(a=>[-1,1].map(s=>b.boden(x+a*l/2,z+s*t/2))));
  const holz=b.material('holz','#ddbf9a');
  b.brett('Gartenerde',[x,y+.115,z],[l-.07,.23,t-.07],'#443221',.009);
  for(const s of [-1,1]){
    for(const h of [.066,.2]){
      b.brett('Beetwand',[x,y+h,z+s*(t/2-.02)],[l,.134,.04],holz,.006);
      b.brett('Beetende',[x+s*(l/2-.02),y+h,z],[t-.08,.134,.04],holz,.006,[0,PI/2,0]);
    }
    const a=x+s*(l/2-.062);
    for(const v of [-1,1]) {
      const p=z+v*(t/2-.062);
      b.brett('Pflock',[a,y+.315,p],[.049,.68,.049],holz,.005);
      for(const h of [.06,.2]) b.stab('Beetnagel',[a,y+h,p],[a,y+h,p+v*.067],.007,'#524233');
    }
    const ende=t/2-.062;
    for(let i=0;i<6;i++) b.stab('Spanndraht',[a,y+.279+i*.063,z-ende],[a,y+.279+i*.063,z+ende],.0024,'#615543',4);
    for(let j=-7;j<=7;j++) b.stab('Draht',[a,y+.25,z+ende*j/8],[a,y+.594,z+ende*j/8],.002,'#72694f',4);
    // Auf die Stirnbretter genagelt. Das Drahtgeflecht liegt innen,
    // die beiden Nägel je Latte halten den Zaun gegen Kippen.
    for(let j=-2;j<=2;j++){
      const h=.519+.042*sin(j*12.23+s*14);
      b.brett('Zaunlatte',[x+s*(l/2+.011),y+.118+h/2,z+j*ende*.39],[.024,h,.046],holz,.005);
      for(const v of [.158,.233]) b.stab('Lattennagel',[x+s*(l/2-.019),y+v,z+j*ende*.39],
        [x+s*(l/2+.025),y+v,z+j*ende*.39],.004,'#473329',4);
    }
  }
  // Zwei Reihen, links breite Kohlrosetten, rechts Lauch. Die älteren
  // Außenblätter gehen mehr in die Breite, das Herz wächst nach oben.
  for(let i=0;i<10;i++){
    const breit=i<4, groesse=.93+.39*w(), winkel=w()*PI;
    const ort:Punkt=[x-.93+Math.floor(i/2)*.46+.092*(w()-.5),y+.221,z+(i%2?.263:-.263)+.074*(w()-.5)];
    for(let k=0;k<10;k++) {
      const t=k/10,r=groesse*(.9+.2*w());
      const mass:Punkt=breit?[.206-.114*t,.218+.18*t,.155-.115*t]:[.042,.28+.22*t,.164-.115*t];
      b.teil('Gemüse',breit?blatt:k<4?bogen:halm,laub[breit?(t<.51?0:2):(w()<.55?1:3)],
        lage(ort,[mass[0]*r,mass[1]*r,mass[2]*r],winkel+k*2.39+w()*.32));
    }
  }
  // Zwischenkultur aus drei jüngeren Salatköpfen und vier Lauchpflanzen.
  // Eine eigene Saat lässt den Bewuchs um das Beet unverändert.
  const zusatz=mulberry(daten.muster.saat+14);
  for(let i=0;i<7;i++) {
    const salat=i<3, ort:Punkt=[x-.90+i*.301,y+.221,z+.026*(zusatz()-.5)];
    const winkel=zusatz()*2*PI;
    for(let k=0;k<11;k++) {
      const t=k/11, r=.9+.21*zusatz();
      const mass:Punkt=salat ? [.163-.078*t,.157+.114*t,.122-.095*t] : [.045,.32+.14*t,.135-.102*t];
      b.teil('Gemüse',salat?blatt:k<5?bogen:halm,laub[salat?(t<.46?1:2):3],
        lage(ort,[mass[0]*r,mass[1]*r,mass[2]*r],winkel+k*2.39+zusatz()*.28));
    }
  }
  // Kleine Rosetten in den Lücken, mit demselben Wurzelpunkt wie das
  // Gemüse knapp unter der Oberfläche. Eigene Saat erhält die Trittspur.
  const nachsaat=mulberry(daten.muster.saat+13);
  const rosette=horst(nachsaat,true);
  for(let i=0;i<18;i++) {
    const u=x-1.04+i*.122, v=z+(i%2?1:-1)*(.32+.056*nachsaat()), r=.086+nachsaat()*.066;
    b.teil('Beetkraut',rosette,laub[i%3],lage([u,y+.223,v],[r,r*.97,r],nachsaat()*PI*2));
  }
  hartriegel(b);
  // Die Messprobe überspringt nur die Ausgabe der Grasgruppe. Der
  // Zufallsstrom für die anschließenden Rankentriebe bleibt identisch.
  const gras=dorfmessAus('gras') ? {...b,teil:()=>{}} : b;
  saum(gras,w,laub);
  const bueschel=horst(w,false);
  for(let i=0;i<80;i++){
    const x=-8.14+w()*2.13,z=.16+.18*w();
    gras.teil('Lagergras',bueschel,laub[i%2],lage([x,b.boden(x,z)-.009,z],[.096,.092+.135*w(),.096],w()*6));
  }
  if(dorfmessAus('ranken')) return;
  const efeublatt=efeu();
  const efeugruen=['#697e3d','#78934a','#8a9c4e','#9b803d'].map(color=>
    blattlicht(new T.MeshStandardMaterial({color,vertexColors:true,side:T.DoubleSide,roughness:.79})));
  const trieb=mulberry(daten.muster.saat+14);
  const blattwurf=mulberry(daten.muster.saat+51);
  function austrieb(p:Punkt,s:number,laenge:number) {
    // Blattstiele weisen von der Mauer weg, ältere Blätter hängen herab.
    const winkel=-s*(.53+w()*1.97),farbe=efeugruen[blattwurf()<.057?3:Math.floor(w()*3)];
    laenge=Math.max(.041,laenge*(.65+.19*blattwurf()));
    const mass=new T.Vector3(Math.min(.062,laenge*(.81+.16*w())),laenge,laenge);
    // Erst vom Putz abheben, dann in der Wandebene drehen.
    const drehung=new T.Euler(.21+.53*w(),s*(w()-.5)*.54,winkel,'ZYX');
    b.teil('Rankenblatt',efeublatt,farbe,new T.Matrix4().compose(
      new T.Vector3(...p),new T.Quaternion().setFromEuler(drehung),mass));
  }
  // Haftwurzeln im Pfeiler zwischen Fenster und Brettern, Triebe vor der Bank.
  const pfeiler=-(front.fensterAchseM+front.brettAchseM)/2;
  for(const [x,h] of [[pfeiler+.04,1.94],[pfeiler-.05,1.49],[2.54,2.4],[2.82,1.63],[2.18,1.09],[-4.92,.86]]) {
    let a:Punkt=[x,b.boden(x,.14)-.02,.14];
    for(let i=0;i<24;i++) {
      const q=(i+.48*w())/24;
      const z=Math.max(h*q<.56?.052:.024,.058+.026*sin(i*.35));
      const links=x<0 && h>1;
      const p:Punkt=[x+(links ? .051 : .17)*sin(i*.36+x)*q+.038*sin(i*.89)*q,h*q,
        links && h*q>.94 ? Math.max(z,.124) : z];
      b.stab('Ranke',a,p,.012-.008*q,'#524a22',4);
      const s=i%2?1:-1;
      austrieb(p,s,.059+.036*w());
      if(q<.48) austrieb(p,-s,.068+.022*blattwurf());
      if(i%2===1){
        // Der Austrieb sitzt an jedem zweiten Knoten. Die Seite muss
        // pro Austrieb wechseln, sonst wachsen alle Zweige nach rechts.
        const richtungX=(i%4===1?1:-1)*(x>0?1:-1);
        b.stab('Haftwurzel',p,[p[0],p[1],-.022],.005,'#453a1f',3);
        let f=p;
        // Die älteren Abschnitte tragen längere seitliche Triebe,
        // der noch wachsende Gipfel bleibt locker.
        const laenge=2+Math.floor(4*w()+3*(1-q)**2),richtung=.12+w()*.99;
        for(let l=0;l<laenge;l++){
          const d=.039+w()*.028;
          const ende:Punkt=[f[0]+richtungX*d*cos(richtung),f[1]+d*sin(richtung)+.024*(w()-.5),f[2]+.006+w()*.03];
          b.stab('Seitentrieb',f,ende,.005-.002*l/laenge,'#514622',3);
          austrieb(ende,l%2?s:-s,.064+.037*w()-.012*l/laenge);
          if(l>0 || q<.55) austrieb(ende,l%2?-s:s,.055+.033*w());
          // Kurze, vom Putz abstehende Triebe tragen eine zweite Blattlage.
          // In Bodennähe bleiben Sockel, Beet und Tonne frei.
          if(l===1 && ende[1]>.61) {
            const spitze:Punkt=[ende[0]-.048*richtungX,ende[1]+.025+.05*trieb(),ende[2]+.038+.051*trieb()];
            b.stab('Seitentrieb',ende,spitze,.0035,'#514622',3);
            for(const seite of [-1,1]) austrieb(spitze,seite,.064+.027*trieb());
          }
          f=ende;
        }
      }
      a=p;
    }
  }
}
