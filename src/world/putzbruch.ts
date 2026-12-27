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

export function ausbruch([l,r,lo,hi]:Feld,saat:number,mauer:boolean,n:number) {
  const zufall=mulberry(saat), x=(l+r)/2, y=(lo+hi)/2, phase=zufall()*6;
  const {sin,cos}=Math;
  const rand=Array.from({length:n},(_,i):Ort=>{
    const t=i*2*Math.PI/n;
    const schub=(r-l>1.3?.24:.12)*sin(2*t)+.104*sin(3*t+phase)+.073*cos(8*t+phase);
    let radius=.68+.24*Math.tanh(4*schub)+.085*(zufall()-.5);
    // Am Leck läuft der Ausbruch vom Sturz schräg bis fast zur Traufe.
    if(r-l>1.3) radius+= (.985-radius)*Math.abs(sin(t))**8;
    radius/=Math.hypot(cos(t)**3,sin(t)**3)**(1/3);
    return [x+cos(t)*(r-x)*radius,y+sin(t)*(hi-y)*radius,0];
  });
  const radial=([u,v]:Ort,f:number,z:number):Ort=>[x+(u-x)*f,y+(v-y)*f,z];
  const {oberM,unterM,anstrichM,hubM}=aufbau;
  // Die abgerissene Putzlippe überragt den Fuß. Die Unterseite hat
  // eine nach innen gerichtete Normale, getrennt von der Sichtfläche.
  const lippe=rand.map(p=>radial(p,.87+.06*zufall(),-anstrichM));
  const hohl=lippe.map(p=>radial(p,1.027,-oberM));
  const grund=lippe.map(p=>radial(p,.89,-oberM));
  const kern=grund.map(p=>radial(p,.58+.29*zufall(),-oberM));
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
    const schnitt=(q:number,t:number):Ort=>radial(lippe[q],1-t*(q===i?.30:.23),-anstrichM+t*t*(hub+anstrichM));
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

/** Eine wiederholbare Kachel, R Höhe, G Flächendeckung der Fuge,
 * BA Neigung. 8 × 8 Schollen. Verbogene Ränder teilen dieselben
 * Knoten, damit an Verzweigungen keine weißen Spalten entstehen. */
export const KACHEL_M=1.92;
export const KANTE=512;
export function schollenkarte(saat:number) {
  const rand=KANTE/8, mm=1000*KACHEL_M/KANTE;
  const zufall=mulberry(saat);
  const zellen=Array.from({length:64},(_,i)=>({
    hub:((i+(i>>3))%2 ? 2.5 : 0)+1.45*zufall(),
    breite:aufbau.rissM[0]+zufall()**2*(aufbau.rissM[1]-aufbau.rissM[0]),
  }));
  const daten=new Uint8Array(KANTE*KANTE*4);
  const welle=(n:number)=>Float32Array.from({length:KANTE},(_,i)=>Math.sin(i*2*Math.PI*n/KANTE));
  const a=welle(2), b=welle(5), c=welle(14), d=welle(37);
  const index=(x:number,y:number)=>4*((x & (KANTE-1))+KANTE*(y & (KANTE-1)));
  for(let y=0;y<KANTE;y++) for(let x=0;x<KANTE;x++) {
    const u=x+KANTE+10*a[y]+5*b[y]+1.7*c[y]+.73*d[y]+1.2*(zufall()-.5);
    const v=y+KANTE+12*b[x]+3*a[x]+1.5*c[x]+.51*d[x]+1.2*(zufall()-.5);
    const i=Math.floor(u/rand), j=Math.floor(v/rand);
    const z=zellen[(i&7)+8*(j&7)], k=index(x,y);
    const du=u-rand*i, dv=v-rand*j;
    const distanz=Math.min(du,dv,rand-du,rand-dv)*mm;
    // Deckung über die Breite eines Texels integrieren, auch für 1 mm.
    const halb=z.breite*500;
    const spalt=Math.min(1,2*halb/mm,Math.max(0,.5+(halb-distanz)/mm));
    const kelle=.21*c[(y+Math.floor(9*a[x]+3*b[x]))&(KANTE-1)]+.24*zufall();
    daten[k]=Math.round(255*Math.max(0,1.3+z.hub+kelle-4*spalt)/7);
    daten[k+1]=Math.round(spalt*255);
  }
  for(let y=0;y<KANTE;y++) for(let x=0;x<KANTE;x++) {
    const k=index(x,y);
    daten[k+2]=128+Math.round(.44*(daten[index(x-1,y)]-daten[index(x+1,y)]));
    daten[k+3]=128+Math.round(.44*(daten[index(x,y-1)]-daten[index(x,y+1)]));
  }
  return daten;
}
