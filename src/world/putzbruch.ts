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
export function mischung(x:number,y:number) {
  const t=Math.max(0,Math.min(1,.5+.48*Math.sin(1.13*x+.56*y)+.37*Math.cos(.82*x-1.42*y)));
  return .16+.68*t*t*(3-2*t);
}
export function putzhoehe(daten:Uint8Array,x:number,y:number) {
  function probe(u:number,v:number,kanal:number) {
    const s=u*KANTE-.5,t=(1-v)*KANTE-.5, a=Math.floor(s), b=Math.floor(t);
    const wert=(i:number,j:number)=>daten[2*((i&255)+KANTE*(j&255))+kanal];
    const zeile=(j:number)=>wert(a,j)*(1-s+a)+wert(a+1,j)*(s-a);
    return zeile(b)*(1-t+b)+zeile(b+1)*(t-b);
  }
  const f=mischung(x,y);
  return ((1-f)*probe(x/KALK_M,y/KALK_M,0)+f*probe(x/ALT_M+.37,y/ALT_M+.61,1))/255;
}

/** Das Schadensfeld begrenzt nur den Suchraum. Vom Schadensherd aus
 * die steigende Stufe zum intakten Putz suchen. Benachbarte Strahlen
 * teilen sich eine Bruchlinie. Sprünge über mehrere Rillen bestrafen,
 * damit nicht auf jedem Strahl eine andere Rille gewinnt. */
function bruchlinie([l,r,lo,hi]:Feld,n:number,daten:Uint8Array):Ort[] {
  const x=(l+r)/2,y=(lo+hi)/2,stufen=48;
  const strahlen=Array.from({length:n},(_,i)=>{
    const t=i*2*Math.PI/n;
    const dx=Math.cos(t),dy=Math.sin(t),d=.987/Math.max(Math.abs(dx),Math.abs(dy));
    const u=d*dx*(r-x),v=d*dy*(hi-y);
    const ort=(j:number):Ort=>[x+u*(.29+.71*j/stufen),y+v*(.29+.71*j/stufen),0];
    const sprung=.016*stufen/(.71*Math.hypot(u,v));
    const h=(j:number)=>{
      const [a,b]=ort(j);
      return putzhoehe(daten,a,b);
    };
    const kosten=Array.from({length:stufen+1},(_,j)=>
      h(j-sprung)-h(j+sprung)+.3*h(j)+.000052*(j-27)**2);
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
        const preis=davor[k]+.00046*(j-k)**2;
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
    rand[i]=ort(j+.48*(a-b)/(.001+Math.abs(a)+Math.abs(b)));
    j=strahlen[i].von[j];
  }
  return rand;
}

export function ausbruch(feld:Feld,saat:number,mauer:boolean,n:number,daten:Uint8Array) {
  const [l,r,lo,hi]=feld;
  const zufall=mulberry(saat),x=(l+r)/2,y=(lo+hi)/2;
  const rand=bruchlinie(feld,n,daten);
  const radial=([u,v]:Ort,f:number,z:number):Ort=>[x+(u-x)*f,y+(v-y)*f,z];
  const {oberM,unterM,anstrichM,hubM}=aufbau;
  // Die abgerissene Putzlippe überragt den Fuß. Die Unterseite hat
  // eine nach innen gerichtete Normale, getrennt von der Sichtfläche.
  const lippe=rand.map(p=>radial(p,.938+.038*zufall(),-anstrichM));
  const hohl=lippe.map(p=>radial(p,1.027,-oberM));
  const grund=lippe.map(p=>radial(p,.89,-oberM));
  const kern=grund.map(p=>radial(p,.41+.15*zufall(),-oberM));
  const stein=kern.map(p=>radial(p,.94,-oberM-unterM));
  const haut:Flaeche[]=[], ruecksprung:Flaeche[]=[], schollen:Flaeche[][]=[];
  const band=(ziel:Flaeche[],a:Ort,b:Ort,c:Ort,d:Ort,lage:number,licht:number)=>{
    ziel.push({a,b,c,lage,licht},{a,b:c,c:d,lage,licht});
  };
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    band(haut,rand[i],rand[j],lippe[j],lippe[i],LAGE.ohneFarbe,.93);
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
  const zahl=Math.max(2,Math.floor(n/10));
  for(let k=0;k<zahl;k++) {
    const i=Math.floor((k+.45)*n/zahl), j=(i+1)%n;
    const hub=hubM[0]+zufall()*(hubM[1]-hubM[0]);
    const stueck:Flaeche[]=[];
    const schnitt=(q:number,t:number):Ort=>radial(lippe[q],1-t*(q===i?.16:.12),-anstrichM+t*t*(hub+anstrichM));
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

/** Statisch liegende, gebrochene Platten mit dreieckigem Grundriss.
 * Alle drei Auflager folgen einzeln dem Gelände. Volumen = Grundfläche
 * mal lotrechte Dicke, auch am Hang. Rest nach Abräumen und Auswaschung. */
export function schutt(feld:Feld,fehltM3:number,saat:number,boden:(u:number,d:number)=>number,abstand=0) {
  const [l,r]=feld, zufall=mulberry(saat+451);
  const menge=fehltM3*aufbau.restanteil;
  const zahl=Math.min(14,2+Math.ceil(menge/.000035));
  const teile:Flaeche[][]=[];
  for(let i=0;i<zahl;i++) {
    const fein=i===0, hoehe=fein?.0025:.007+.009*zufall();
    const volumen=menge*(fein?.14:.86/(zahl-1));
    const radius=Math.sqrt(volumen/(1.25*hoehe));
    const u=l+(r-l)*(i+.2+.6*zufall())/zahl;
    const d=abstand+.071+radius+zufall()*.19, w=6.28*zufall();
    const punkt=(s:number,t:number):Ort=>{
      const x=u+radius*(s*Math.cos(w)-t*Math.sin(w));
      const z=d+radius*(t*Math.cos(w)+s*Math.sin(w));
      return [x,boden(x,z)-.0006,z];
    };
    // Basis 2r, Höhe 1,25r. Von oben gegen den Uhrzeigersinn.
    const unten=[punkt(-1,.5),punkt(1,.5),punkt(-.37,-.75)];
    const oben=unten.map(([x,y,z]):Ort=>[x,y+hoehe,z]);
    const lage=fein?LAGE.staub:LAGE.brocken;
    const stueck:Flaeche[]=[{a:oben[0],b:oben[1],c:oben[2],lage,licht:1},
      {a:unten[0],b:unten[2],c:unten[1],lage,licht:.48}];
    for(let k=0;k<3;k++) {
      const j=(k+1)%3;
      stueck.push({a:unten[k],b:unten[j],c:oben[k],lage,licht:.73},
        {a:oben[k],b:unten[j],c:oben[j],lage,licht:.73});
    }
    teile.push(stueck);
  }
  return teile;
}
