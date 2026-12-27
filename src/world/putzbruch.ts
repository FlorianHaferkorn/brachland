/** D1635. Schnitt in Wandmetern, z nach außen. Der Untergrund bleibt
 * tragend. Aufgebogene Schollen behalten eine durchgehende Haftkante. */
import dorf from '../../content/dorfheute.json';
import { mulberry } from './wandschaden.js';

export const aufbau=dorf.muster.putzaufbau;
export type Ort=[number,number,number];
export type Feld=[number,number,number,number];
export const LAGE={kalk:0,ohneFarbe:1,sand:2,ziegel:3,sockel:4,brocken:5,staub:6,riss:7,moertel:8} as const;
export type Flaeche={a:Ort;b:Ort;c:Ort;lage:number;licht:number};

function flaeche(ring:Ort[],x:number,y:number) {
  return ring.reduce((f,[u,v],i)=>{
    const [s,t]=ring[(i+1)%ring.length];
    return f+((u-x)*(t-y)-(v-y)*(s-x))*.5;
  },0);
}

/** Jede sichtbare Ziegelfläche am tatsächlichen Loch zuschneiden.
 * Das fanförmig geteilte Loch ist sternförmig. Jedes Teildreieck
 * bleibt beim Schneiden mit den vier Steinseiten konvex. */
function mauerwerk(ring:Ort[],mitte:Ort,haut:Flaeche[],flanken:Flaeche[]) {
  const [breite,hoch]=aufbau.ziegelRasterM, f=aufbau.fugeM/2;
  const z=mitte[2], vorn=z+.003;
  const zuschnitt=(feld:Ort[],achse:0|1,w:number,richtung:number)=>{
    const aus:Ort[]=[];
    for(let i=0;i<feld.length;i++) {
      const a=feld[i], b=feld[(i+1)%feld.length];
      const da=(a[achse]-w)*richtung, db=(b[achse]-w)*richtung;
      if(da>=0) aus.push(a);
      if(da*db<0) {
        const t=da/(da-db);
        const q:Ort=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),vorn];
        q[achse]=w;
        aus.push(q);
      }
    }
    return aus;
  };
  const oben=([x,y]:Ort):Ort=>[x,y,vorn];
  for(let i=0;i<ring.length;i++) {
    const dreieck=[oben(ring[i]),oben(ring[(i+1)%ring.length]),oben(mitte)];
    const ys=dreieck.map(p=>p[1]), xs=dreieck.map(p=>p[0]);
    for(let j=Math.floor(Math.min(...ys)/hoch);j*hoch<Math.max(...ys);j++) {
      const ab=j*hoch+f,bis=(j+1)*hoch-f;
      const reihe=zuschnitt(zuschnitt(dreieck,1,ab,1),1,bis,-1);
      const versatz=(j%2)*breite/2;
      for(let k=Math.floor((Math.min(...xs)-versatz)/breite);k*breite+versatz<Math.max(...xs);k++) {
        const l=k*breite+versatz+f,r=(k+1)*breite+versatz-f;
        const stein=zuschnitt(zuschnitt(reihe,0,l,1),0,r,-1);
        for(let t=2;t<stein.length;t++) {
          const a=stein[0], b=stein[t-1], c=stein[t];
          if(flaeche([a,b,c],a[0],a[1])>1e-8)
            haut.push({a,b,c,lage:LAGE.ziegel,licht:1});
        }
        // Nur echte Stoß- und Lagerfugen schließen. Innerhalb des Steins
        // grenzen benachbarte Dreiecke ohne zusätzliche Seiten aneinander.
        for(let t=0;t<stein.length;t++) {
          const a=stein[t],b=stein[(t+1)%stein.length];
          if(!((a[0]===b[0] && (a[0]===l || a[0]===r)) ||
            (a[1]===b[1] && (a[1]===ab || a[1]===bis)))) continue;
          if(Math.hypot(a[0]-b[0],a[1]-b[1])<.00015) continue;
          const c:Ort=[a[0],a[1],z],d:Ort=[b[0],b[1],z];
          flanken.push({a:c,b:d,c:a,lage:LAGE.ziegel,licht:.73},{a,b:d,c:b,lage:LAGE.ziegel,licht:.73});
        }
      }
    }
  }
}

/** Kanten in m je Scan (Setzung, die lokalen JPGs enthalten kein Aufmaß).
 * Die CPU liest dieselbe Höhenmischung wie der POM-Strahl, auf 256²
 * vorgefiltert. Das erste Bytepaar liegt wie bei WebP oben links. */
export const KANTE=256;
export const KALK_M=2.31, ALT_M=2.93;
// Intakter Bereich in damaged_plaster (1024², x 64…672, Zeilen 216…384).
// Gespiegelte Wiederholung ohne Schnittkante. Die Drehung lässt die
// Wiederholung quer zur zweiten Aufnahme laufen, bei gleichem Maßstab.
export const KALK_FELD={u:64/1024,v:640/1024,breite:608/1024,hoehe:168/1024,cos:.96,sin:.28};
// Normierung wie in dorfscans.mjs. putz.bin (256²) hat im Ausschnitt
// eine Streuung von 0,0483 um 0,521 statt 0,103 in der Gesamtkarte.
export const KALK_HUB={mitte:.521,faktor:2.13};
export function kalkUV(x:number,y:number) {
  const {u,v,breite,hoehe,cos,sin}=KALK_FELD;
  function spiegel(m:number,spanne:number) {
    const t=m/(2*spanne*KALK_M);
    return spanne*Math.abs(2*(t-Math.floor(t))-1);
  }
  return [u+spiegel(cos*x+sin*y,breite),v+spiegel(cos*y-sin*x,hoehe)];
}
// In worn_plaster_wall liegt die senkrechte Fuge um Spalte 710 von 1024.
// 80 px je Seite schließen beide Ränder ein, dann 96 px weicher Übergang.
// Diese Maske gilt für alle Kanäle und den geometrischen Schnitt.
export const FUGE_ALT={mitte:710/1024,innen:80/1024,aussen:176/1024};
export function mischung(x:number,y:number) {
  const t=Math.max(0,Math.min(1,.5+.48*Math.sin(1.13*x+.56*y)+.37*Math.cos(.82*x-1.42*y)));
  const u=x/ALT_M+.37;
  const {mitte,innen,aussen}=FUGE_ALT;
  const q=Math.max(0,Math.min(1,(Math.abs(u-Math.floor(u)-mitte)-innen)/(aussen-innen)));
  return (.16+.68*t*t*(3-2*t))*q*q*(3-2*q);
}
export function putzhoehe(daten:Uint8Array,x:number,y:number) {
  function probe(u:number,v:number,kanal:number) {
    const s=u*KANTE-.5,t=(1-v)*KANTE-.5, a=Math.floor(s), b=Math.floor(t);
    const wert=(i:number,j:number)=>daten[2*((i&255)+KANTE*(j&255))+kanal];
    const zeile=(j:number)=>wert(a,j)*(1-s+a)+wert(a+1,j)*(s-a);
    return zeile(b)*(1-t+b)+zeile(b+1)*(t-b);
  }
  const f=mischung(x,y);
  const [u,v]=kalkUV(x,y);
  const h=.5+(probe(u,v,0)/255-KALK_HUB.mitte)*KALK_HUB.faktor;
  return (1-f)*Math.min(1,Math.max(0,h))+f*probe(x/ALT_M+.37,y/ALT_M+.61,1)/255;
}

/** Das Schadensfeld begrenzt nur den Suchraum. Vom Schadensherd aus
 * die steigende Stufe zum intakten Putz suchen. Benachbarte Strahlen
 * teilen sich eine Bruchlinie. Sprünge über mehrere Rillen bestrafen,
 * damit nicht auf jedem Strahl eine andere Rille gewinnt. */
function bruchlinie([l,r,lo,hi]:Feld,n:number,daten:Uint8Array,leck:boolean):Ort[] {
  const x=(l+r)/2,y=(lo+hi)/2,stufen=28;
  // Am großen Leck wandert der nasse Streifen von der Traufe
  // zur linken Sturzecke. Der Suchraum hat gerundete Flanken.
  const strahlen=Array.from({length:n},(_,i)=>{
    const t=i*2*Math.PI/n;
    const dx=Math.cos(t),dy=Math.sin(t),d=.995/(dx**6+dy**6)**(1/6);
    const u=d*(leck?.73*dx+.26*dy:dx)*(r-x),v=d*dy*(hi-y);
    // Breite Bögen durch langsame Änderung der Suchmitte. Kleine
    // Kanten aus der Aufnahme dürfen diese Linie örtlich versetzen.
    const mitte=leck?.78:.76;
    const breite=leck?.22:.23;
    const richtung=leck?15+20*Math.max(dy**8,Math.max(0,-(dx+dy)*.707)**8):14;
    const ort=(j:number):Ort=>{
      const f=mitte+breite*(2*j/stufen-1);
      return [x+u*f,y+v*f,0];
    };
    const sprung=.016*stufen/(2*breite*Math.hypot(u,v));
    const h=(j:number)=>{
      const [a,b]=ort(j);
      return putzhoehe(daten,a,b);
    };
    const kosten=Array.from({length:stufen+1},(_,j)=>
      h(j-sprung)-h(j+sprung)+.3*h(j)+(leck?.00012:.00034)*(j-richtung)**2);
    return {ort,kosten,von:new Uint8Array(stufen+1)};
  });
  // Zweimal umlaufen, um den ersten Strahl aus derselben Nachbarschaft
  // wie die übrigen zu wählen. Rückwärts die zusammenhängende Naht lesen.
  let davor=strahlen[n-1].kosten;
  for(let i=0;i<2*n;i++) {
    const {kosten,von}=strahlen[i%n];
    davor=kosten.map((wert,j)=>{
      let min=Infinity;
      for(let k=Math.max(0,j-7);k<=Math.min(stufen,j+7);k++) {
        const knick=i>0?j-2*k+strahlen[(i+n-1)%n].von[k]:0;
        const preis=davor[k]+.002*(j-k)**2+(leck?.003:0)*knick**2;
        if(preis<min) { min=preis; von[j]=k; }
      }
      return min+wert;
    });
  }
  const rand:Ort[]=[];
  let j=davor.indexOf(Math.min(...davor));
  for(let i=n-1;i>=0;i--) {
    // Subtexelgenau am lokalen Minimum, auch bei drei in der
    // Suchstufe übereinstimmenden Nachbarn kein gerader Rasterrand.
    const {kosten,ort}=strahlen[i];
    const a=kosten[Math.max(0,j-1)]-kosten[j],b=kosten[Math.min(stufen,j+1)]-kosten[j];
    const fein=j+.48*(a-b)/(.001+Math.abs(a)+Math.abs(b));
    rand[i]=ort(Math.max(0,Math.min(stufen,fein)));
    j=strahlen[i].von[j];
  }
  if(!leck) return rand;
  // Über das große Feld die Krümmung mitteln. Feinere Absätze
  // längs der Tangente suchen, nicht jeden Punkt radial ausreißen.
  return rand.map(([a,b],i):Ort=>{
    const [u,v]=rand[(i+n-1)%n],[s,t]=rand[(i+1)%n];
    let beste:Ort=[a,b,0],wert=-Infinity;
    for(let k=-6;k<=6;k++) {
      const p=a+.15*(u+s-2*a)+.027*k*(s-u),q=b+.15*(v+t-2*b)+.027*k*(t-v);
      const dx=p-x,dy=q-y,schritt=.016/Math.hypot(dx,dy);
      for(const versatz of [-.25,0,.25]) {
        const u=p+versatz*schritt*dx,v=q+versatz*schritt*dy;
        if(u<=l || u>=r || v<=lo || v>=hi) continue;
        const h=(f:number)=>putzhoehe(daten,u+f*schritt*dx,v+f*schritt*dy);
        const stufe=h(1)-h(-1)-.000075*k*k;
        if(stufe>wert) { beste=[u,v,0]; wert=stufe; }
      }
    }
    return beste;
  });
}

export function ausbruch(feld:Feld,saat:number,mauer:boolean,n:number,daten:Uint8Array,torleck=false) {
  const [l,r,lo,hi]=feld;
  const zufall=mulberry(saat),x=(l+r)/2,y=(lo+hi)/2;
  const rand=bruchlinie(feld,n,daten,torleck || (hi-lo>1.5 && r-l>1.5));
  const radial=([u,v]:Ort,f:number,z:number):Ort=>[x+(u-x)*f,y+(v-y)*f,z];
  const {oberM,unterM,anstrichM,hubM}=aufbau;
  // Die abgerissene Putzlippe überragt den Fuß. Die Unterseite hat
  // eine nach innen gerichtete Normale, getrennt von der Sichtfläche.
  // Setzung in m, unabhängig vom Durchmesser des Ausbruchs.
  // Nur im Schlagschatten direkt unter der Lippe dunkelt Sand nach.
  const einzug=(p:Ort,m:number,z:number)=>radial(p,1-m/Math.hypot(p[0]-x,p[1]-y),z);
  const lippe=rand.map(p=>einzug(p,.002+.004*zufall(),-anstrichM));
  const hohl=lippe.map(p=>einzug(p,-.0015,-oberM));
  const grund=lippe.map(p=>einzug(p,.001+.004*zufall(),-oberM));
  const kern=grund.map(p=>radial(p,.41+.15*zufall(),-oberM));
  const stein=kern.map(p=>radial(p,.94,-oberM-unterM));
  const haut:Flaeche[]=[], ruecksprung:Flaeche[]=[], schollen:Flaeche[][]=[];
  const band=(ziel:Flaeche[],a:Ort,b:Ort,c:Ort,d:Ort,lage:number,licht:number)=>{
    ziel.push({a,b,c,lage,licht},{a,b:c,c:d,lage,licht});
  };
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    band(haut,rand[i],rand[j],lippe[j],lippe[i],LAGE.kalk,1);
    band(ruecksprung,lippe[i],lippe[j],hohl[j],hohl[i],LAGE.sand,.43);
    band(haut,hohl[i],hohl[j],grund[j],grund[i],LAGE.sand,.69);
    if(mauer) {
      band(haut,grund[i],grund[j],kern[j],kern[i],LAGE.sand,1);
      band(haut,kern[i],kern[j],stein[j],stein[i],LAGE.sand,.74);
    }
    const innen=mauer?stein:grund;
    haut.push({a:innen[i],b:innen[j],c:[x,y,mauer?-oberM-unterM:-oberM],
      lage:mauer?LAGE.moertel:LAGE.sand,licht:1});
  }
  const fugen:Flaeche[]=[];
  if(mauer) mauerwerk(stein,[x,y,-oberM-unterM],haut,fugen);
  // Ein zusammenhängendes Stück pro Sektor. Wölbung quadratisch ab
  // der Haftlinie. Die Seiten schließen bis zur dünnen Unterseite.
  const zahl=2;
  for(let k=0;k<zahl;k++) {
    const i=Math.floor((k+.45)*n/zahl), j=(i+1)%n;
    const hub=hubM[0]+zufall()*(hubM[1]-hubM[0]);
    const stueck:Flaeche[]=[];
    const schnitt=(q:number,t:number):Ort=>einzug(lippe[q],t*(q===i?.024:.017),-anstrichM+t*t*(hub+anstrichM));
    const a=lippe[i], b=lippe[j], c=schnitt(i,.5), d=schnitt(j,.5), e=schnitt(i,1), f=schnitt(j,1);
    const g:Ort=[e[0],e[1],e[2]-.003], h:Ort=[f[0],f[1],f[2]-.003];
    band(stueck,a,b,d,c,LAGE.kalk,.96);
    band(stueck,c,d,f,e,LAGE.kalk,1);
    band(stueck,e,f,h,g,LAGE.ohneFarbe,.83);
    const m:Ort=[c[0],c[1],c[2]-.0025], o:Ort=[d[0],d[1],d[2]-.0025];
    band(stueck,b,a,m,o,LAGE.sand,.54);
    band(stueck,o,m,g,h,LAGE.sand,.54);
    stueck.push({a,b:c,c:m,lage:LAGE.ohneFarbe,licht:.72},{a:d,b,c:o,lage:LAGE.ohneFarbe,licht:.72});
    band(stueck,c,e,g,m,LAGE.ohneFarbe,.72);
    band(stueck,f,d,o,h,LAGE.ohneFarbe,.72);
    schollen.push(stueck);
  }
  const fehltM2=flaeche(lippe,x,y);
  // Über dem vorstehenden Stein fehlt 3 mm weniger Unterputz als
  // über dem Mörtel. Hängende Schollen sind noch an der Wand.
  const volumen=({a,b,c}:Flaeche)=>flaeche([a,b,c],a[0],a[1])*(a[2]+b[2]+c[2])/3;
  const ziegelM3=haut.reduce((v,t)=>v+(t.lage===LAGE.ziegel ?
    flaeche([t.a,t.b,t.c],t.a[0],t.a[1])*(t.a[2]+oberM+unterM):0),0);
  const haftetM3=schollen.flat().reduce((v,t)=>v+volumen(t),0);
  const fehltM3=fehltM2*oberM+(mauer?flaeche(stein,x,y)*unterM-ziegelM3:0)-haftetM3;
  return {rand,haut,fugen,ruecksprung,schollen,fehltM2,fehltM3};
}

/** Die Oberseite liest den Scan in der Bodenebene, die Bruchseite
 * entlang ihrer Kante. Wand-UV würden auf der Oberseite entarten. */
export function schuttUV({a,b,c,lage}:Flaeche) {
  if(lage!==LAGE.brocken && lage!==LAGE.staub) return;
  const x=b[0]-a[0],z=b[2]-a[2];
  if((c[0]!==a[0] || c[2]!==a[2]) && (c[0]!==b[0] || c[2]!==b[2]))
    return ([u,,d]:Ort):[number,number]=>[u,-d];
  const l=Math.hypot(x,z);
  return ([u,v,d]:Ort):[number,number]=>[(u*x+d*z)/l,v];
}

/** Setzung: zusammengebackene Putzreste mit 12–18 mm Dicke am
 * Scheitel. In feuchter Erde steckt die halbe Randdicke. Das Volumen
 * über jedem Grunddreieck ist Fläche mal mittlere lotrechte Dicke. */
export function schutt(feld:Feld,fehltM3:number,saat:number,boden:(u:number,d:number)=>number,abstand=0) {
  const [l,r]=feld, zufall=mulberry(saat+451);
  const menge=fehltM3*aufbau.restanteil;
  const zahl=Math.min(14,2+Math.ceil(menge/.000035));
  const teile:Flaeche[][]=[];
  const haufen:{u:number;d:number;radius:number}[]=[];
  const mitte=l+(r-l)*(.27+.38*zufall()),fuss=abstand+.06+Math.sqrt(menge/.014);
  const gewichte=Array.from({length:zahl},()=>.28+zufall());
  const summe=gewichte.reduce((a,b)=>a+b);
  for(let i=0;i<zahl;i++) {
    const fein=i===zahl-1, hoehe=fein?.003:.012+.006*zufall();
    const volumen=menge*gewichte[i]/summe;
    const n=4+Math.floor(3*zufall()),w=2*Math.PI*zufall();
    const rand=Array.from({length:n},(_,k)=>{
      const winkel=w-(k+.32*zufall())*2*Math.PI/n;
      const r=.68+.32*zufall();
      return {x:r*Math.cos(winkel),z:r*Math.sin(winkel),h:hoehe*(.64+.3*zufall())};
    });
    let einheit=0;
    for(let k=0;k<n;k++) {
      const a=rand[k],b=rand[(k+1)%n];
      einheit+=(a.z*b.x-a.x*b.z)*(hoehe+a.h+b.h)/6;
    }
    const radius=Math.sqrt(volumen/einheit);
    // Jeden weiteren Brocken dicht an einem der Nachbarn anlegen.
    // Umkreise dürfen sich berühren, nicht ineinander stecken.
    const minD=abstand+.025+radius;
    let u=mitte,d=Math.max(minD,fuss);
    if(haufen.length) {
      d=Math.max(...haufen.map(q=>q.d+q.radius))+radius;
      let nah=d-fuss;
      for(const q of haufen) for(let j=0;j<12;j++) {
        const a=w+j*Math.PI/6,x=q.u+(q.radius+radius)*Math.cos(a),z=q.d+(q.radius+radius)*Math.sin(a);
        const weg=Math.hypot(x-mitte,z-fuss);
        if(z<minD || weg>=nah || haufen.some(p=>Math.hypot(x-p.u,z-p.d)<radius+p.radius-1e-10)) continue;
        u=x; d=z; nah=weg;
      }
    }
    haufen.push({u,d,radius});
    const punkt=(x:number,z:number,h:number):Ort=>[x,boden(x,z)+h,z];
    const unten=rand.map(({x,z,h})=>punkt(u+x*radius,d+z*radius,-.5*h));
    const oben=rand.map(({x,z,h})=>punkt(u+x*radius,d+z*radius,.5*h));
    const basis=punkt(u,d,-.5*hoehe),spitze=punkt(u,d,.5*hoehe);
    const lage=fein?LAGE.staub:LAGE.brocken;
    const stueck:Flaeche[]=[];
    for(let k=0;k<n;k++) {
      const j=(k+1)%n;
      stueck.push({a:spitze,b:oben[k],c:oben[j],lage,licht:.9},
        {a:basis,b:unten[j],c:unten[k],lage,licht:.48},
        {a:unten[k],b:unten[j],c:oben[k],lage,licht:.73},
        {a:oben[k],b:unten[j],c:oben[j],lage,licht:.73});
    }
    teile.push(stueck);
  }
  return teile;
}
