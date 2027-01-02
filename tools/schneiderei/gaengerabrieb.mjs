/** D1841 · Kappnähte mit Einzelstichen und Abrieb in Schnittmetern.
 * heldfein.mjs liefert die gefallene Fläche und das ausgedünnte Netz
 * für die Falten. Keine Projektion des Zielbildes in eine Spielkarte. */
import { writeFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

export const KANTE = 1024;
/** Bereiche der Stoffkarte in Metern [u0, v0, u1, v1] und ihr Platz auf der Abriebkarte [x, y, Bildpunkte je Meter]. Jacke: Rumpf, zwei Ärmel. Schulterbesatz (`TUCHPLATZ` daneben): Rumpf, zwei Ärmelansätze. */
export const BEREICHE = [
  { wo: [-.60, .91, .62, 1.53], platz: [4, 4, 720] }, { wo: [.74, .17, 1.26, .67], platz: [4, 456, 700] }, { wo: [2.74, .17, 3.26, .67], platz: [376, 456, 700] },
  { wo: [5.42, 1.28, 6.62, 1.53], platz: [4, 814, 720], tuch: true }, { wo: [6.78, .17, 7.24, .27], platz: [750, 456, 560], tuch: true }, { wo: [8.78, .17, 9.24, .27], platz: [750, 520, 560], tuch: true },
  // D1836 · Das gemeinsame Blatt und die erhabene Kappnaht sind im selben
  // Stapel. Das schmale Nahtband nutzt den freien Streifen rechts der Jacke.
  { wo: [4.16, -.01, 4.84, .22], platz: [750, 592, 390], tuch: true, kapuze: true },
  { wo: [5.14, -.004, 5.18, .38], platz: [910, 8, 1100], tuch: true, naht: true },
  { wo: [-1.10,.922,-.90,1.112], platz:[872,824,740], beutel:true },
  { wo: [-1.40,1.02,-1.20,1.132], platz:[763,696,990], klappe:true },
  { wo: [-1.65,.03,-1.61,.15], platz:[964,8,1210], passe:true }];
/** Ruhiger Punkt für alles ohne Abrieb: Faktor 1. */
export const RUHIG = [1000.5 / KANTE, 1000.5 / KANTE];
/** Stoffkarte in Metern → Abriebkarte 0…1. */
export function abriebort(u, v) {
  const b = BEREICHE.find(({ wo }) => u >= wo[0] && u <= wo[2] && v >= wo[1] && v <= wo[3]); if (!b) return RUHIG;
  return [(b.platz[0] + (u - b.wo[0]) * b.platz[2]) / KANTE, (b.platz[1] + (v - b.wo[1]) * b.platz[2]) / KANTE];
}

const grat = (d,b) => Math.exp(-((d/b)**2));
const byte = v => Math.min(255,Math.max(0,Math.round(v)));

/** 15-nah, Brust. Zwei Reihen 3 mm Zwirn im Abstand 6 mm, je 0,6 mm Einstich.
 * 20-nah, Breite 1,5 mm, zur Hälfte eingezogen. Die Welle neben
 * dem Faden bleibt flacher als der freie halbe Querschnitt. */
function stepp(abstand, lauf, halb=.003) {
  const phase=2*Math.PI*(lauf+.00022*Math.sin(lauf/.006))/.0036;
  // Kräuselung nach 14-nah. Drei Stiche je Welle an der Passe,
  // vier in den längeren Abschnitten von Saum und Rücken.
  const welle=Math.sin(phase/3+.7*Math.sin(phase/4));
  const d=Math.abs(abstand)-halb+.00026*welle;
  const faden=grat(d,.0009)*Math.min(1,3.8*(1+Math.cos(phase)));
  const zone=grat(Math.max(0,Math.abs(abstand)-halb),.0032+.001*welle);
  return [.00025*faden+.00042*zone*welle-.00012*grat(d+.0006,.00044),
    faden,zone*(.74+.24*welle)];
}

function profil(b,u,v) {
  if (b.passe) return stepp(u+1.63-.006*(v-.05)/.083,v);
  if (b.naht) return stepp(u-5.157,v);
  if (b.beutel || b.klappe) {
    // Die Stiche folgen denselben abgerundeten Ecken wie stueck.
    const x=Math.abs(u+(b.klappe?1.30:1)), f=x/.0815;
    const unten=b.klappe?1.037+.027*x/.0865:.936+.015*f*f;
    const rand=b.klappe?.0865:.0815-.018*Math.max(0,1-(v-.936)/.026);
    const d=Math.min(rand-x,v-unten,(b.klappe?1.12:1.097)-v);
    if(d<-.002) return [0,0,0];
    const [h,r,a]=stepp(d-.004,rand-x<v-unten?v:x,.003);
    return [h,r,Math.max(a,.84*grat(d,.004))];
  }
  if (b.kapuze) {
    // Der Steg liegt auf der Kapuze. Seine beiden Schultern
    // reiben am Blatt bei u=4,495 m und auf der Gegenseite.
    const [h,r,a]=stepp(v-.045,u);
    return [h,r,Math.max(a,grat(Math.abs(u-4.5)-.005,.0032))];
  }
  if (b.tuch) return stepp(v-(b===BEREICHE[3]?1.327:.247),u);
  const arm=b!==BEREICHE[0], x=arm ? u-Math.round(u) : Math.abs(u);
  // Armnaht in seite bei (534,575), (530,660), (526,744).
  // Zum aufgesetzten Band hin in die Nahtmitte einlaufen.
  const armnaht=.138+.030*Math.min(1,Math.max(0,(v-.236)/.12));
  const naehte = arm
    ? [stepp(x-armnaht,v),stepp(v-.610,x),stepp(v-.556,x)]
    : [stepp(v-.936,x),stepp(x-Math.PI*.17,v)];
  let abrieb=0;
  if (!arm) {
    // G150 Vorderkante und Passe. Die aufgesetzten Stücke übernehmen
    // die Kartenorte der Jacke, die Leiste ist 34 mm breit.
    const a=.016+.019*Math.min(1,Math.max(0,(1.31-v)/.23))
      +.023*Math.min(1,Math.max(0,(1.07-v)/.156));
    if (v>.938 && v<1.376) {
      naehte.push(stepp(x-a-.004,v,.003));
      abrieb+=.16*(grat(x-a,.0013)+grat(x-a-.034,.0013));
    }

    abrieb+=.16*grat(v-.919,.0013);
  }
  // Nur die Fläche, die anliegt und reibt. Die durchgehende
  // Außenkante liegt 17 mm unter dem Band der Saumnaht.
  const kante=arm ? grat(v-.611,.006) : Math.max(grat(v-.919,.006),abrieb/.16);
  if(!arm) {
    // Rückenmitte in 16-nah. Zwischen den Reihen bleibt dunkler Stoff.
    const d=Math.abs(x-Math.PI*.17);
    naehte[1][2]*=Math.min(1,d/.003)*.64;
    naehte[1][1]*=.74;
  }
  return naehte.reduce(([h,r,e],[a,b,w])=>[h+a,r+b,Math.max(e,w)],[0,0,kante]);
}

export async function gaengerabrieb(ziel) {
  const bild=Buffer.alloc(4*KANTE*KANTE,128);
  for(let i=3;i<bild.length;i+=4) bild[i]=255;
  for(const b of BEREICHE) {
    const {wo,platz:[x0,y0,m]}=b, z=1/m;
    for(let y=y0;y<y0+(wo[3]-wo[1])*m;y++) for(let x=x0;x<x0+(wo[2]-wo[0])*m;x++) {
      const u=wo[0]+(x-x0)/m, v=wo[1]+(y-y0)/m, i=4*(y*KANTE+x);
      // Der Zwirn ist schmaler als ein Texel. Seine Deckung
      // über die Texelfläche integrieren, statt ihn zu verbreitern.
      const [h,r,rand]=profil(b,u,v);
      // Alpha bleibt auf freiem Stoff neutral. Im Falz ist das
      // Gegenstück zur Deckung der aufgerauten Kettfäden gespeichert.
      bild[i+3]=255-4*Math.round(Math.min(1,rand)*60);
      if(r<.00001 && Math.abs(h)<1e-8 && rand<.001) continue;
      let abrieb=0;
      for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++)
        abrieb+=profil(b,u+j*z/5,v+k*z/5)[1]/25;
      bild[i]=byte(128+8*Math.round(15*abrieb));
      const d=.35*z;
      bild[i+1]=byte(128+63.75/d*(profil(b,u-d,v)[0]-profil(b,u+d,v)[0]));
      bild[i+2]=byte(128+63.75/d*(profil(b,u,v-d)[0]-profil(b,u,v+d)[0]));
    }
  }

  // Messung aus den vier registrierten Ansichten, Breite und
  // Stützpunkte in Schnittmillimetern, ohne Helligkeitsübernahme.
  const ordner='.cache/schneiderei/fein';
  execFileSync(process.env.PYTHON??'python3',['-B','tools/schneiderei/fall.py',ordner,'--brueche'],{stdio:'inherit'});
  const brueche=JSON.parse(readFileSync(ordner+'/brueche.json','utf8'));
  let anzahl=0;
  const bruch=Buffer.alloc(KANTE*KANTE);
  for(const [d,zug] of brueche) {
    const platz=zug.map(([x,y])=>abriebort(x/1000,y/1000));
    if(platz.includes(RUHIG)) continue;
    const b=BEREICHE.find(({wo:[x,y,u,v]})=>zug.every(([s,t])=>s>=1000*x&&s<=1000*u&&t>=1000*y&&t<=1000*v));
    if(!b) continue;
    anzahl++;
    const breite=d*b.platz[2]/1000;
    for(let i=1;i<platz.length;i++) {
      const [x,y]=platz[i-1].map(a=>a*KANTE), [u,v]=platz[i].map(a=>a*KANTE);
      const l=(u-x)**2+(v-y)**2;
      if(l<.001) continue;
      for(let j=Math.floor(Math.min(y,v)-2);j<Math.max(y,v)+2;j++)
        for(let k=Math.floor(Math.min(x,u)-2);k<Math.max(x,u)+2;k++) {
          const t=Math.max(0,Math.min(1,((k-x)*(u-x)+(j-y)*(v-y))/l));
          const r=Math.hypot(k-x-t*(u-x),j-y-t*(v-y));
          const deck=Math.min(breite,Math.max(0,.5+breite/2-r));
          const ende=Math.min(1,(i-1+t)/1.5,(platz.length-i-t)/1.5);
          const o=j*KANTE+k;
          bruch[o]=Math.max(bruch[o],Math.round(51*deck*ende));
        }
    }
  }
  // Nur freigelegte Kettfäden. Keine zusätzlichen Glanzkanten
  // durch aufgeprägte Normalen an den feinen Brüchen.
  for(let o=0;o<bruch.length;o++)
    bild[4*o+3]=Math.min(bild[4*o+3],255-4*bruch[o]);
  console.log('Knitterbrüche innerhalb einer Schnittbahn',anzahl);
  await schaft(bild);
  // Neigung und Kontakt in Schritten von 16/255.
  // Die offene Fläche behält Alpha 255. Garn in Schritten von 8/255.
  for(let i=0;i<bild.length;i+=4) {
    for(const k of [1,2]) bild[i+k]=byte(16*Math.round(bild[i+k]/16));
    bild[i+3]=255-16*Math.round((255-bild[i+3])/16);
  }
  await writeFile(ziel,await sharp(bild,{raw:{width:KANTE,height:KANTE,channels:4}})
    .webp({lossless:true,effort:6}).toBuffer());
}

/** 15-nah, Stiefel und rechte Seite x 490–670 y 1940–2060.
 * Freies Feld neben der Taschenklappe. Querzüge und kurze Schrammen
 * in der Ebene des Schafts, von der Ferse zum Spann (mm). */
async function schaft(bild) {
  const bruch='M-77 109 Q-55 103 -26 99 L-6 101 M-64 97 Q-23 95 4 87 M-30 86 Q-6 79 21 82 M-9 68 Q21 76 48 69 M15 63 L53 57 M-48 141 L-23 138 M-26 128 L20 121 M-72 118 L-43 113 M-33 110 Q-5 115 18 105';
  const licht='M-92 67 L-66 63 M-89 72 L-78 70 M-50 103 L-20 99 M-43 110 L-15 104 M-51 152 L-31 147 M-40 142 L-23 140 M-16 149 L9 143 M-52 122 L-16 114 M-50 120 L-27 115 M-73 91 L-49 90 M-28 97 L11 79 M-23 91 L-3 83 M-5 86 L19 72 M-9 78 L15 70 M-46 93 L-19 82 M-55 81 L-21 73 M-22 67 L11 60 M-7 58 L14 54 M27 106 L43 100 M33 125 L62 120 M45 65 L64 56 M69 95 L80 85';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="416" height="416" viewBox="-94 15 188 188"><rect x="-94" y="15" width="188" height="188" fill="#808080"/><g fill="none">'+
    '<path d="'+bruch+'" stroke="#80ee42" stroke-width="5"/><path d="'+bruch+'" transform="translate(0 3)" stroke="#8080db" stroke-width="3"/>'+
    '<path d="'+licht+'" stroke="#ff8080" stroke-width="1.7"/></g></svg>';
  const daten=await sharp(Buffer.from(svg)).resize(104,104).removeAlpha().raw().toBuffer();
  for(let j=0;j<104;j++) for(let i=0;i<104;i++) {
    const a=3*(104*j+i),o=4*(KANTE*(700+j)+916+i);
    daten.copy(bild,o,a,a+3);
  }
}

/** Perspektive von heldbild.mjs, Stand und Rücken bei zweifacher
 * Auflösung. Der Abstand zum Ziel ist die Länge von (0,.1,±5). */
export function lichtort(x,y,z,hinten) {
  const d=Math.hypot(5,.1), h=y-.9, t=hinten?-z:z;
  const tiefe=d+(5*t-.1*h)/d, mass=2200*d/(1.95*tiefe);
  return [640+(hinten?x:-x)*mass,1100-(5*h+.1*t)*mass/d,tiefe];
}

// Die beiden Ansichten teilen sich die Fläche in Rot und Blau.
// 1,125 Bildpunkte je Texel am Bein, am Schuh eigene 64 Zeilen.
export function lehmort(x,y,hinten,schuh) {
  const u=256+(x-640)/1.125;
  const v=schuh?(2120-y)/4:96+((hinten?1965:1890)-y)/1.125;
  return [Math.max(1,Math.min(511,u)),Math.max(schuh?1:67,Math.min(schuh?62:510,v))];
}

/** Lehm im Standbild vermessen. Nur Maße, Schwerpunkte und
 * Achsen der zusammenhängenden Inseln verlassen die Messung. */
async function spritzer(hinten) {
  const name=hinten?'hinten':'vorn';
  const datei=process.env.UEBERMALUNG+'/gaengerin-'+name+'-deckend.png';
  const b=1280, h=670, oben=1450;
  const bild=sharp(datei).extract({left:0,top:oben,width:b,height:h}).removeAlpha();
  const farbe=await bild.clone().raw().toBuffer(), grund=await bild.clone().blur(4).greyscale().raw().toBuffer();
  const feld=new Uint8Array(b*h), aus=[];
  for(let i=0;i<feld.length;i++) {
    const y=oben+Math.floor(i/b), x=i%b;
    if(x<375||x>910||y<(hinten?1550:1480)) continue;
    const r=farbe[3*i],g=farbe[3*i+1],bl=farbe[3*i+2];
    // Warmes Spitzlicht gegenüber der Umgebung im Radius 4 px.
    if(r-bl>17 && .21*r+.72*g+.07*bl>grund[i]+16) feld[i]=1;
  }
  for(let i=0;i<feld.length;i++) if(feld[i]){
    const gruppe=[i];
    let x=0,y=0;
    feld[i]=0;
    for(const j of gruppe) {
      x+=j%b; y+=Math.floor(j/b);
      for(const k of [j-1,j+1,j-b,j+b]) if(feld[k]) { feld[k]=0; gruppe.push(k); }
    }
    const m=gruppe.length, mm=2*Math.sqrt(m/Math.PI)*1950/2200;
    if(mm<1 || mm>8) continue;
    // Hauptachse und Seitenverhältnis aus den Flächenträgheitsmomenten,
    // ohne Umriss oder Tonwerte der Vorlage zu speichern.
    let xx=0,xy=0,yy=0;
    for(const j of gruppe) {
      const u=j%b-x/m,v=Math.floor(j/b)-y/m;
      xx+=u*u; xy+=u*v; yy+=v*v;
    }
    const a=.5*Math.atan2(2*xy,xx-yy), e=Math.hypot(xx-yy,2*xy);
    const streck=Math.min(2.2,((xx+yy+e+m/6)/(xx+yy-e+m/6))**.25);
    // Größere Flecken in Teilflächen entlang ihrer Hauptachse
    // zerlegen. Drei Schwerpunkte bewahren Ausläufer und Schieflage.
    if(m<6) aus.push([x/m,oben+y/m,mm,a,streck]);
    else {
      const projekt=j=>Math.cos(a)*(j%b-x/m)+Math.sin(a)*(Math.floor(j/b)-y/m);
      gruppe.sort((l,r)=>projekt(l)-projekt(r));
      for(let k=0;k<3;k++){
        const teil=gruppe.slice(Math.floor(k*m/3),Math.floor((k+1)*m/3));
        const mittel=f=>teil.reduce((s,j)=>s+f(j),0)/teil.length;
        aus.push([mittel(j=>j%b),oben+mittel(j=>Math.floor(j/b)),mm/Math.sqrt(3),a+Math.PI/2,Math.sqrt(3)/streck]);
      }
    }
  }
  return aus;
}

/** Leere Normalenlage 6. Oben links die Kappe, rechts die Ferse,
 * unten die Seitenbahn. Maße in mm über der Sohle. Verläufe aus
 * gaengerin-vorn-deckend (x 398–543, y 2023–2090), hinten
 * (x 444–563, y 1969–2078) und rechts-1 am Schaft. */
export async function lederlinien(b) {
  const naht='M24 50 Q93 23 162 48 M219 100 Q286 64 355 101 M279 8 L279 79 M287 8 L287 79 M20 298 Q113 300 180 267 L209 200 M231 201 L217 273 Q261 284 309 285 L348 298';
  const licht='M56 117 Q74 96 114 87 M53 106 L88 77 M50 97 L81 74 M93 103 L129 79 M75 115 L107 92 M124 87 L149 79 M125 90 L145 84 M106 121 L134 110 M48 101 L58 94 M97 108 L104 99 M302 104 L316 96 M266 114 L289 99 M246 135 L255 130 M34 316 L87 297 M52 315 L72 304 M138 310 L156 295';
  const falz='M32 63 Q84 48 151 62 M53 75 Q102 61 147 73 M226 55 Q295 39 337 56';
  const zeichnung = (pfad,farbe,breite,versatz=0,stich='')=>
    '<path d="'+pfad+'" transform="translate(0 '+versatz+')" fill="none" stroke="'+farbe+'" stroke-width="'+breite+'" stroke-dasharray="'+stich+'"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="1152" viewBox="0 0 384 384"><rect width="384" height="384" fill="#808080"/>'+
    zeichnung(naht,'#484848',3)+zeichnung(naht,'#ddd',1.7,2,'3.5 1.5')+
    zeichnung(falz,'#505050',2.4)+zeichnung(falz,'#bcbcbc',1.8,2)+
    zeichnung(licht,'#eee',1.7)+'</svg>';
  return sharp(Buffer.from(svg)).resize(b,b).removeAlpha().raw().toBuffer();
}

export async function lehmkarte(b) {
  const maske=Buffer.alloc(b*b*3);
  for(const hinten of [0,1]) {
    const punkte=await spritzer(hinten);
    console.log('Teilflächen der Lehmspritzer 1–8 mm',hinten?'hinten':'vorn',punkte.length);
    for(const [x,y,d,winkel,streck] of punkte) {
      const schuh=y>(hinten?1965:1915);
      // Am Spann sind es Ösen und Schnürung. Am Stiefel nur
      // die Spritzer oberhalb des Sohlenrahmens berücksichtigen.
      if(schuh && y<(hinten?2029:2055)) continue;
      const [u,v]=lehmort(x,y,hinten,schuh);
      if(v>=462) continue;
      // Weicher Rand, mindestens eine Texelbreite am Leder.
      const A=d/2*Math.max(streck,1/streck), B=schuh?A*1.125/4:A, c=Math.cos(winkel),s=Math.sin(winkel);
      for(let j=Math.max(0,Math.floor(v-B-1));j<=Math.min(b-1,v+B+1);j++)
        for(let i=Math.max(0,Math.floor(u-A-1));i<=Math.min(b-1,u+A+1);i++){
          const x=i+.5-u,y=(j+.5-v)*(schuh?4/1.125:1);
          const r=Math.hypot((c*x+s*y)/(d/2*streck+.24),(c*y-s*x)/(d/2/streck+.25)),o=3*(j*b+i)+2*hinten;
          maske[o]=Math.max(maske[o],byte(185*Math.exp(-1.32*r*r)));
        }
    }
  }
  for(let j=67;j<322;j++) for(let i=0;i<b;i++){
    const o=3*(j*b+i);
    for(const c of [0,2]){
      // An der umgelegten Kante streicht der Schaft feuchten
      // Lehm quer aus. Nur über schon vermessenen Treffern.
      let streif=0;
      for(let k=-6;k<=6;k++)
        streif=Math.max(streif,maske[o+c+3*k]*grat(k,4));
      maske[o+c]=byte(maske[o+c]+grat(j-94,55)*(.42*streif+13));
    }
  }
  for(let i=0;i<maske.length;i+=3) maske[i+1]=(maske[i]+maske[i+2])/2;
  return maske;
}

/** D1845. Gemessenes Relief auf dem Auf_Stand. Der zweite
 * Kartenplatz liegt spiegelbildlich zur Vorderbahn. Die Normale
 * des Spielnetzes überträgt den Hub zurück in die Bindepose. */
export async function faltenbahn(n, stand) {
  const orte=[false,true].map(hinten=>n.lage.map((_,i)=>lichtort(
    stand.pos[3*i]+stand.achse,stand.pos[3*i+1],stand.pos[3*i+2],hinten)));
  // Erst Maßanpassung, Seitenbahn und Handdrall wie im Spiel.
  // Nur zum Messen das unverdichtete Netz an dieselbe Bindung hängen.
  // Die Farbreferenz oben bleibt im Bezug der bisherigen Lichtprobe.
  const T=await import('three'), {gangstand}=await import('../mess/gliedmass.js');
  let kleid;
  await gangstand('public/figuren/held/gangkleid/w-waldlaeufer-fein.glb','Auf_Stand',true,0,scene=>{
    scene.traverse(m=>{
      if(!m.isSkinnedMesh || !m.geometry.attributes._saum) return;
      kleid=m;
      const g=m.geometry=new T.BufferGeometry();
      for(const [name,werte,k] of [['position',n.pos,3],['skinWeight',n.gew,4],['skinIndex',n.gel,4],
        ['uv',n.uv,2],['_stueck',n.stueck,1],['_saum',n.saum,1],['_falte',n.lage,1]])
        g.setAttribute(name,new T.Float32BufferAttribute(werte,k));
      m.userData.stuecke=n.stuecke;
    });
  });
  const netz=new T.BufferGeometry(), p=new T.Vector3(), pos=[];
  for(let i=0;i<n.lage.length;i++) {
    kleid.getVertexPosition(i,p).applyMatrix4(kleid.matrixWorld);
    pos.push(p.x-stand.achse,p.y,p.z);
  }
  netz.setAttribute('position',new T.Float32BufferAttribute(pos,3)).setIndex(n.idx);
  netz.computeVertexNormals();
  const ordner='.cache/schneiderei/fein';
  mkdirSync(ordner,{recursive:true});
  writeFileSync(ordner+'/stand.json',JSON.stringify({achse:stand.achse,pos,nor:Array.from(netz.attributes.normal.array),
    idx:n.idx,teile:n.stuecke,id:n.stueck,uv:n.uv}));
  execFileSync(process.env.PYTHON??'python3',['-B','tools/schneiderei/fall.py',ordner],{stdio:'inherit'});
  const hub = new Float32Array(Uint8Array.from(readFileSync(ordner+'/hub.bin')).buffer);
  if(hub.length!==n.lage.length) throw Error('Feinfall passt nicht auf das Spielnetz');
  const seite=new Float32Array(Uint8Array.from(readFileSync(ordner+'/profil.bin')).buffer);
  const profil=new Int16Array(4*seite.length);
  const karte=await sharp(readFileSync(ordner+'/relief.rgb'),{raw:{width:1024,height:1024,channels:3}})
    .webp({quality:90,effort:6}).toBuffer();
  // Tiefe der getragenen Bahnen. Die Trennebene folgt
  // dem Versatz von Wade, Ellbogen und Schulter im Stand.
  const uv = new Uint16Array(n.lage.length*4), schnitte = new Map();

  function schnitt(i) {
    const name=n.stuecke[n.stueck[i]], [x,y,z]=stand.pos.slice(3*i,3*i+3);
    const teil=name.startsWith('Hose')?'Bein':Math.abs(x)>.192 && y> .92?'Arm':'Rumpf';
    return [teil+(teil==='Rumpf'?0:Math.sign(x))+'/'+Math.floor(40*y),z];
  }
  for(let i=0;i<n.lage.length;i++) {

    if(!/^(Feldjacke|Hose|Hemdschoss|Schultertuch|Kapuze)/.test(n.stuecke[n.stueck[i]])) continue;
    const [k,z]=schnitt(i), [a,c]=schnitte.get(k)??[Infinity,-Infinity];
    schnitte.set(k,[Math.min(a,z),Math.max(c,z)]);
  }
  for(let i=0;i<n.lage.length;i++) {
    const name=n.stuecke[n.stueck[i]];
    if(name==='Female_Ranger_Feet'){
      // Freie Faltenkoordinaten des Leders in der Bindepose,
      // x quer zum Leisten, y über Grund und z längs in mm.
      const z=stand.pos[3*i+2], [a,b,c]=n.pos.slice(3*i,3*i+3);
      uv[4*i]=Math.round(65535*(Math.abs(a)-.105+.128)/.256);
      uv[4*i+1]=Math.round(65535*Math.max(0,b)/.256);
      profil[4*i]=Math.round(8192*c);
      uv[4*i+2]=Math.round(65535*Math.min(1,Math.max(0,.5+(z+.035)/.08)));
    }
    if (!/^(Feldjacke|Naehte|Stiche|Belege|Tasche|Klappe|Hose|Hemdschoss|Schultertuch|Kapuze|Knoepfe|Knopfloecher)/.test(name)) continue;
    const [x,y,z]=pos.slice(3*i,3*i+3);
    // Beide Profile spiegeln sich um die Kartenmitte. Der signierte
    // Anteil gehört zur Ecke und bleibt auch beim Armschwung derselbe.
    profil.set([Math.round(8*(424-470*(z-.058))),Math.round(127*seite[i])],4*i);
    const s=(168-500*x)/1024,t=(1.618-y)*680/1024;
    const [a,c]=schnitte.get(schnitt(i)[0])??[0,.04], mitte=(a+c)/2;
    const hinten=Math.min(1,Math.max(0,.5+(stand.pos[3*i+2]-mitte)/.076));

    uv.set([s,t,hinten,1].map(v=>Math.round(v*65535)),i*4);
    for(let k=0;k<3;k++) n.pos[3*i+k]+=n.nor[3*i+k]*hub[i];
  }
  return {karte,uv,orte,profil};
}

/** Korrekturen der Leitung in linearem RGB. Der Mittelwert einer
 * 53-px-Probe gilt im ganzen Feld. Übergänge nur zwischen Messorten,
 * an der Seitennaht zwischen Vorder- und Rückbahn. */
export function lichtfaktor(proben, name, u, vorn, hinten, seite) {
  const mische=(a,b,t)=>a.map((x,k)=>x+(b[k]-x)*t);
  const gleit=(x,a,b)=>{
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  };
  const f=i=>proben[i].slice(4,7);
  const [x,y]=vorn,[a,b]=hinten;
  if(/^Hose/.test(name)) {
    const oben=mische(f(9),f(10),gleit(y,1330,1525));
    const kniefeld=mische(oben,f(11),gleit(y,1560,1790));
    // Die hohe Aufhellung sitzt vorn an der Kniescheibe, nicht
    // über der ganzen Beinbreite. Am Außenrand bleibt der Köper.
    const abstand=Math.abs(x-(x<640?500:767));
    const unten=mische(kniefeld,mische(f(9),f(11),gleit(y,1300,1790)),gleit(abstand,38,96));
    return mische(unten,mische(f(19),f(20),gleit(b,1330,1720)),seite);
  }
  if(name==='Female_Ranger_Feet') return mische(f(12),f(21),seite);
  if(name==='Feldjacke' && Math.abs(u-2)<.1) return f(15);
  if(/^(Tasche|Klappe)/.test(name)) return f(2);
  if(/^(Feldjacke|Belege|Knopfloecher|Naehte)/.test(name)) {
    if(u>.7 && Math.abs(x-640)>150) return mische(f(x<640?3:4),f(18),seite);
    const rueck=mische(f(13),f(14),gleit((700-a)*180+(b-800)*130,9000,40300));
    return mische(mische(f(0),f(1),gleit(x,550,760)),rueck,seite);
  }
  if(name==='Schultertuch') return f(5);
  if(name.startsWith('Kapuze')) return f(16);
  if(name==='Riemen') return f(6);
  if(name==='Strickpullover'||name==='Rippbund') return f(7);
  if(name==='Hemdschoss') return f(8);
  if(name.startsWith('BL_Taschenklappe')) return f(17);
  return [1,1,1];
}


/** Stofforte der Messung licht11. Vorne und hinten getrennt.
 * Die seitliche Probe am Ärmel behält ihre Farbe. */
export function feinprobe(werte,name,u,[x,y],[,b],r,profil) {
  const mische=(a,b,t)=>a.map((v,k)=>v+t*(b[k]-v));
  const weg=(v,a,b)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
  const neutral=[1,1,1,1,1];
  if(/^Hose/.test(name)) {
    const vorn=mische(mische(werte[9],werte[10],weg(y,1300,1560)),werte[11],weg(y,1560,1790));
    return mische(vorn,mische(werte[19],werte[20],weg(b,1300,1750)),r);
  }
  if(name==='Female_Ranger_Feet') return werte[12];
  if(name==='Schultertuch') return werte[5];
  if(name==='Hemdschoss') return werte[8];
  if(name.startsWith('Kapuze')) return mische([1,1,1,1,2.8],werte[16],r);
  if(!/^(Feldjacke|Belege|Knopfloecher|Naehte)/.test(name)||Math.abs(u-2)<.1) return neutral;
  if(u>.7) return mische(werte[18],werte[x<640?3:4],(1-Math.abs(profil))*(1-r)*weg(y,630,790));
  return mische(mische(werte[0],werte[1],weg(x,520,790)),mische(werte[13],werte[14],weg(b,800,930)),r);
}

// D1845 · Differenzprobe an vier Schnittfeldern (mm). Auf 2 m
// entspricht ein Pixel frontal 0,88 mm nach der Kamera in heldbild.
// Mip 0, bilinear, mittlerer Faden. Relativer linearer Y-Zuwachs
// im Jackenton der Sonnenprobe. Nur die Brüche aus Alpha entfernen.
export async function bruchprobe(datei,alt=false) {
  const bild=await sharp(datei).ensureAlpha().raw().toBuffer();
  const felder=[['Brust',60,1150,172,1290],['Rücken',350,1150,492,1290],
    ['Oberarm',932,245,1092,342],['Klappe',-1360,1062,-1240,1106]];
  const werte=[];
  for(const [name,x,y,u,v] of felder){
    const b=BEREICHE.find(b=>x>=b.wo[0]*1000&&x<b.wo[2]*1000&&y>=b.wo[1]*1000&&y<b.wo[3]*1000);
    const [a,c,m]=b.platz,werteY=[];
    const leer=new Map();
    for(let i=x;i<u;i+=.88) for(let j=y;j<v;j+=.88){
      const U=a+(i/1000-b.wo[0])*m-.5,V=c+(j/1000-b.wo[1])*m-.5;
      let mit=0,ohne=0,deck=0;
      for(let s=Math.floor(U);s<=U+1;s++)for(let t=Math.floor(V);t<=V+1;t++){
        const w=(1-Math.abs(s-U))*(1-Math.abs(t-V)),o=4*(s+t*KANTE);
        if(!leer.has(o)){
          const rand=profil(b,b.wo[0]+(s-a)/m,b.wo[1]+(t-c)/m)[2];
          leer.set(o,16*Math.round(Math.round(Math.min(1,rand)*60)/4));
        }
        mit+=w*(255-bild[o+3]);ohne+=w*leer.get(o);deck+=w*(bild[o]-128)/127;
      }
      const zug=x>700||x< -800?1:1-Math.min(1,Math.max(0,(j-1020)/170));
      const f=alt?.75*(.24+.76*zug*zug*(3-2*zug)):1;
      const hub=(alt?(x===350?.35:.60)*.82:0)*(1-f)+f*1.25*(.39+.65*.5);
      const farbe=(.2126*.077+.7152*.052*.75+.0722*.039*.43)/(.2126*.077+.7152*.052+.0722*.039);
      werteY.push(Math.max(0,mit-ohne)/240*hub*farbe*(1-Math.min(1,4*deck))*100);
    }
    werteY.sort((a,b)=>a-b);
    werte.push([name,m/100,werteY.reduce((a,b)=>a+b)/werteY.length,werteY[Math.floor(.98*werteY.length)]]);
  }
  return werte;
}
