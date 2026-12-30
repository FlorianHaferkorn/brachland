/** D1621. Anschlüsse in Wandmetern, im selben Hauspuffer wie die Aussparung.
 * Detailmaße sind Annahmen. Die Tiefe endet vor einer gegenüberliegenden Außenwand. */
import dorf from '../../content/dorfheute.json';
import { Color } from 'three';
import { fassadenKasten, type HausQuad } from './hausbauteil.js';
import type { Blockhaut } from './dorfteil.js';
import type { Oeffnung } from './hausaufnahme.js';

type Punkt = [number, number, number];

export function innenraum(quad: HausQuad, o: Oeffnung, hinten: number, tiefe: number, dunkel: Color,
  lo = o.unten-.12, zimmer?: { decke: number; licht: number }) {
  const { x,z,nx,nz,unten,oben } = o;
  const p = (u: number,y: number,v: number): Punkt => [x-nz*u+nx*v,y,z+nx*u+nz*v];
  // Aufgeweitete Leibung, Boden, Decke und Rückwand. Die Blickrichtung
  // verschiebt die sichtbare Innenkante, auch bei schrägem Lichteinfall.
  const a = o.breite/2, b = a+.14, hi = zimmer?.decke ?? oben+.12;
  const l = p(-b,lo,-tiefe), r = p(b,lo,-tiefe), L = p(-b,hi,-tiefe), R = p(b,hi,-tiefe);
  if (zimmer) {
    // Waagerechte Decke und Boden hinter der inneren Wandkante.
    // Verdeckung im Zimmer als Setzung im linearen Farbwert. Der vorhandene
    // Hausshader beleuchtet die Flächen mit dem Tageslicht der Szene.
    const kalk = (anteil:number) => dunkel.clone().multiplyScalar(anteil*zimmer.licht);
    quad(l,r,R,L,kalk(.41),[nx,0,nz]);
    quad(l,L,p(-b,hi,hinten),p(-b,lo,hinten),kalk(.83),[-nz,0,nx]);
    quad(r,R,p(b,hi,hinten),p(b,lo,hinten),kalk(.83),[nz,0,-nx]);
    quad(l,r,p(b,lo,hinten),p(-b,lo,hinten),kalk(.33),[0,1,0]);
    quad(L,R,p(b,hi,hinten),p(-b,hi,hinten),kalk(1.19),[0,-1,0]);
    return;
  }
  quad(l,r,R,L,dunkel,[nx,0,nz]);
  quad(l,L,p(-a,oben,hinten),p(-a,unten,hinten),dunkel,[-nz,0,nx]);
  quad(r,R,p(a,oben,hinten),p(a,unten,hinten),dunkel,[nz,0,-nx]);
  quad(l,r,p(a,unten,hinten),p(-a,unten,hinten),dunkel,[0,1,0]);
  quad(L,R,p(a,oben,hinten),p(-a,oben,hinten),dunkel,[0,-1,0]);
}

/** Flügelreste am Block. In der Hülle über alle Nahstufen, mit derselben
 * Glasrolle wie intakte Scheiben. Alle Längen in m, Winkel in rad (Setzung). */
export function fensterbruch(quad:HausQuad,o:Oeffnung,hinten:number,tiefe:number,
  rahmen:Color,glas:Color,saat:number,anschlag:number) {
  const {x,z,nx,nz,unten,oben}=o;
  const rand=.057, halb=o.breite/2-rand, hoch=oben-unten-2*rand;
  const s=anschlag<.5 ? -1 : 1;
  const p=(u:number,h:number,v:number):Punkt=>[x-nz*u+nx*v,unten+rand+h,z+nx*u+nz*v];
  // Ein schmaler Flügel öffnet zum Zimmer. Das untere Band trägt ihn,
  // das verbogene obere hält ihn trotz des abgesunkenen freien Endes.
  const fluegel=saat<.39 && tiefe+hinten>halb+.06;
  const drehung=fluegel ? .47+1.6*saat : 0, neigung=fluegel ? .035+.033*anschlag : 0;
  const c=Math.cos(drehung), t=Math.sin(drehung), cos=Math.cos(neigung), sin=Math.sin(neigung);
  const normal:Punkt=[nx*c+s*nz*t,0,nz*c-s*nx*t];
  const punkt=(u:number,h:number):Punkt=>{
    const lauf=u*cos+h*sin;
    return p(s*(halb-lauf*c),h*cos-u*sin,hinten+(fluegel ? 0 : .028)-lauf*t);
  };
  const steg=.051, breite=halb-.033;
  if(fluegel) {
    const leiste=(a:number,b:number,y:number,Y:number)=>{
      const A=punkt(a,y), B=punkt(b,y), C=punkt(b,Y), D=punkt(a,Y);
      quad(A,B,C,D,rahmen,normal);
      quad(A,B,C,D,rahmen,[-normal[0],0,-normal[2]]);
    };
    leiste(0,breite,0,steg);
    leiste(0,breite,hoch-steg,hoch);
    leiste(0,steg,steg,hoch-steg);
    leiste(breite-steg,breite,steg,hoch-steg);
    for (const y of [.115,hoch-.16]) {
      quad(p(s*halb,y,hinten),punkt(0,y),punkt(0,y+.045),p(s*halb,y+.045,hinten),rahmen,normal);
    }
  }
  // Zacken im unteren Falz. Ein Teil der Rahmen ist vollständig ausgeräumt.
  if(saat>.82) return;
  const falz=fluegel ? steg : 0, b=(breite-2*falz)*(.47+.29*anschlag), h=.11+.18*saat;
  const ecke=punkt(falz,falz), spitze=punkt(falz+b*.26,falz+h*.32);
  quad(ecke,punkt(falz+b,falz),spitze,punkt(falz,falz+h),glas,normal);
}

export function sektionaltor(quad: HausQuad, tor: Oeffnung, offen: boolean, blech: Color, dunkel: Color, bank: Color, halle = false) {
  const { x,z,nx,nz,unten,oben } = tor;
  const mass = dorf.muster.torwand;
  const a = tor.breite/2, anzahl = halle ? mass.lamellen : 10;
  const h = halle ? (oben-unten-mass.durchlassM)/anzahl : (oben-unten)/10;
  const start = halle ? mass.durchlassM : 0;
  const k = fassadenKasten(quad,[x,z],[-nz,nx],[nx,nz]);
  const stahl = new Color('#665544'), fach = new Color('#987b59'), kiste = new Color('#8e9486');
  if (offen) {
    innenraum(quad,tor,-.14,1.42,dunkel,unten);
    // Links Arbeitsplatte, rechts verschraubtes Regal. Die Kästen stehen auf den Böden.
    const tisch = halle ? mass.werkbankM : .89;
    k(-.44,1.16,unten+(halle ? tisch-.07 : .82),unten+tisch,-1.42,-.86,bank);
    if (halle) {
      // Das linke Wandregal teilt seine Auflager mit der Laibung.
      for (const y of [.36,.84,1.32]) k(1.19,a,unten+y,unten+y+.04,-1.42,-.93,fach);
    }
    for (const u of [-.40,1.04]) k(u,u+.08,unten,unten+(halle ? tisch-.07 : .82),-1.38,-.88,bank);
    for (const u of [-1.22,-.58]) k(u,u+.06,unten,unten+1.94,-1.42,-1.03,fach);
    for (const y of [.14,.59,1.04,1.49]) {
      k(-1.16,-.58,unten+y,unten+y+.04,-1.42,-1.03,fach);
      k(-1.13,-.82,unten+y+.04,unten+y+.24,-1.36,-1.08,kiste);
      if (!halle) k(-.79,-.64,unten+y+.04,unten+y+.32,-1.36,-1.13,stahl);
    }
    k(.23,.82,unten,unten+.34,-1.39,-.93,kiste);
    k(.21,.84,unten+.34,unten+.38,-1.41,-.91,stahl);
    k(.83,1.05,unten+tisch,unten+1.12,-1.34,-1.10,stahl);
    k(-.32,-.13,unten+tisch,unten+1.04,-1.32,-1.08,kiste);
    // Leuchte unter dem Wandbord, Lichtabfall um die Leiste über die Eckfarben.
    k(-.26,1.13,unten+1.36,unten+1.41,-1.42,-1.12,fach);
    k(.08,.82,unten+1.31,unten+1.36,-1.22,-1.14,werklicht);
  }
  for (let i=offen && !halle ? 5 : 0; i<anzahl; i++) {
    const y = unten+start+i*h;
    k(-a+.045,a-.045,y,y+h-.014,-.14,-.098,blech,halle && i>0);
    k(-a+.045,a-.045,y+h-.014,y+h,-.14,-.11,stahl,true);
  }
  const griff = unten+(halle ? start : (offen?5:0)*h)+.08;
  k(a-.40,a-.19,griff,griff+.037,-.098,-.039,stahl);
  for (const u of [-a,a-.045]) k(u,u+.045,unten,oben,-.16,-.063,stahl);
}

export const werklicht = new Color('#ffce80');

/** Profile mit Anschlag und getrennten Flügeln, vorn bleibt die Leibung frei. */
export function fluegelfenster(quad:HausQuad,o:Oeffnung,v:number,ton:Color,glas:boolean) {
  const {x,z,nx,nz,unten:y,oben:h}=o, a=o.breite/2;
  const rand=glas ? .084 : .057;
  const P=(u:number,y:number,d:number):Punkt=>[x-nz*u+nx*d,y,z+nx*u+nz*d];
  // Die Laibung und die Scheibe schließen die Rückseiten. Nur die
  // sichtbaren Flanken an den Glaskanten brauchen ein eigenes Profil.
  const schausteg=(l:number,r:number,lo:number,hi:number,t:number)=>{
    quad(P(l,lo,t),P(r,lo,t),P(r,hi,t),P(l,hi,t),ton,[nx,0,nz]);
  };
  const seite=(u:number,s:number,t:number)=>{
    quad(P(u,y+rand,v),P(u,y+rand,t),P(u,h-rand,t),P(u,h-rand,v),ton,[-nz*s,0,nx*s]);
  };
  const vorn=v+.066;
  for(const u of [-a,a-rand]) schausteg(u,u+rand,y+rand,h-rand,vorn);
  for(const l of [y,h-rand]) schausteg(-a,a,l,l+rand,vorn);
  for(const s of [-1,1]) {
    seite(s*(a-rand),-s,vorn);
    const l=s<0?y+rand:h-rand;
    quad(P(-a+rand,l,v),P(a-rand,l,v),P(a-rand,l,vorn),P(-a+rand,l,vorn),ton,[0,-s,0]);
  }
  if(glas) {
    schausteg(-.044,.044,y+rand,h-rand,v+.078);
    for(const s of [-1,1]) seite(s*.044,s,v+.078);
    schausteg(-a+rand,-.044,y+.61,y+.65,v+.047);
  }
}

/** Haarriss mit abnehmender Breite vom Sturz in den Putz. */
export function sturzriss(quad:HausQuad,o:Oeffnung,s:number,laenge:number,saat:number) {
  const {x,z,nx,nz,oben}=o, ton=new Color('#6d5b46');
  const p=(u:number,y:number):Punkt=>[x-nz*u+nx*.003,oben+y,z+nx*u+nz*.003];
  let u=s*(o.breite/2+.025), y=.07;
  for(let i=1;i<=9;i++) {
    const v=u+s*laenge*(.046+.071*Math.sin(i*2.35+saat*49)), h=y+laenge/10, b=.019-.0016*i;
    quad(p(u,y),p(u+b,y),p(v+b,h),p(v,h),ton,[nx,0,nz]);
    u=v; y=h;
  }
}

export function betonbalkon(quad: HausQuad, links: [number,number], normal: [number,number],
  von: number, bis: number, y: number, beton: Color, stahl: Color, offen = false) {
  const [nx,nz] = normal, k = fassadenKasten(quad,links,[-nz,nx],normal);
  // 1,08 m Auskragung. Die Platte greift in die Geschossdecke, die
  // Brüstung steht auf der Platte und ist seitlich in die Wand geführt.
  k(von,bis,y-.18,y,-.12,1.08,beton);
  if (offen) {
    // Kniehohes Betonfeld mit Stahlpfosten, Zwischenholm und umlaufendem Handlauf.
    const rost=new Color('#875237'), frost=beton.clone().multiplyScalar(.69);
    const blech=new Color('#634639');
    // Seitliche Fugen und zurückgesetzte Fertigteilplatte. Die Stirn
    // trägt den Abfluss aus den rostenden Pfostenschuhen.
    k(von,bis,y,y+.36,.96,1.06,frost);
    for(const u of [von,bis-.09]) k(u,u+.09,y,y+.36,0,.96,frost);
    const n=Math.ceil((bis-von)/1.32);
    const p=(u:number,h:number):Punkt=>[links[0]-nz*u+nx*1.063,y+h,links[1]+nx*u+nz*1.063];
    for(let i=0;i<=n;i++) {
      const u=von+.045+(bis-von-.09)*i/n;
      k(u-.026,u+.026,y+.35,y+.98,.985,1.035,i%2 ? stahl : rost);
      k(u-.043,u+.043,y+.36,y+.381,.97,1.056,blech);
      const ende=.14+.112*Math.sin(34*u+links[0]);
      quad(p(u-.038,.36),p(u+.038,.36),p(u+.012,ende),p(u-.006,ende),blech,[nx,0,nz]);
    }
    for(const h of [.61,.98]) {
      k(von,bis,y+h,y+h+.044,.98,1.04,rost);
      for(const u of [von+.02,bis-.07]) k(u,u+.05,y+h,y+h+.044,-.035,.98,rost);
    }
    return;
  }
  k(von,bis,y,y+.88,.96,1.06,beton);
  for (const u of [von,bis-.09]) k(u,u+.09,y,y+.88,0,.96,beton);
  k(von-.02,bis+.02,y+.88,y+.93,.95,1.07,stahl);
}

/** Nur die Deckung von 1709 in den Putzpuffer umleiten. Das vorhandene
 * Winkeldach liefert die Ausschnitte. a,b liegen auf demselben Höhenschlag,
 * c,d darüber. Der selbe UV-Ursprung hält die Fugen über den Bruch hinweg
 * in einer Flucht, V misst die schräge Länge ab der Traufe in Metern. */
export function blockdach(haut:Blockhaut,deckung:Color,traufkante:number,rest:HausQuad):HausQuad {
  return (a,b,c,d,farbe,n)=>{
    if(farbe!==deckung || n[1]!==1 || c[1]<=a[1]) return rest(a,b,c,d,farbe,n);
    const dx=b[0]-a[0], dz=b[2]-a[2], breite=Math.hypot(dx,dz);
    const quer=((c[0]-a[0])*dz-(c[2]-a[2])*dx)/breite;
    const richtung=Math.sign(quer), faktor=Math.hypot(1,quer/(c[1]-a[1]));
    for(const p of richtung>0 ? [a,b,c,a,c,d] : [a,c,b,a,d,c]) {
      const lauf=(p[1]-traufkante)*faktor;
      haut.position.push(...p);
      haut.uv.push(richtung*(p[0]*dx+p[2]*dz)/breite,lauf);
      haut.nass.push(Math.exp(-lauf));
    }
  };
}

/** Putzschatten unter der Tropfkante. In den letzten 12 cm läuft der
 * Halbschatten zur örtlichen Wandfarbe aus. */
export function bankkontakt(quad:HausQuad,o:Oeffnung,ton:Color) {
  const {x,z,nx,nz,unten}=o, a=o.breite/2+.065;
  const punkt=(u:number,y:number):Punkt=>[x-nz*u+nx*.002,unten-y,z+nx*u+nz*.002];
  quad(punkt(-a,.076),punkt(a,.076),punkt(a-.025,.20),punkt(-a+.025,.20),ton,[nx,0,nz]);
}

/** Geschlossenes Türblatt mit umlaufendem Rahmen und anliegendem Beschlag. */
export function haustuer(quad:HausQuad,t:Oeffnung,hinten:number,holz:Color,metall:Color) {
  const {x,z,nx,nz,unten,oben}=t, a=t.breite/2;
  const k=fassadenKasten(quad,[x,z],[-nz,nx],[nx,nz]);
  for (const u of [-a,a-.064]) k(u,u+.064,unten,oben,hinten,hinten+.072,holz);
  k(-a+.064,a-.064,oben-.068,oben,hinten,hinten+.072,holz);
  for (const h of [unten+.11,unten+.92,oben-.19]) k(-a+.064,a-.064,h,h+.085,hinten,hinten+.03,holz);
  k(.15-a,.21-a,unten+.94,unten+1.15,hinten+.03,hinten+.052,metall);
  k(.15-a,.33-a,unten+1.06,unten+1.092,hinten+.052,hinten+.126,metall);
}

/** 1709. Dieselben geschlossenen Felder wie im Hauspuffer, im Uhrzeigersinn.
 * Fensterbänke, Sockel und Traufe bestimmen die Feuchte. U,V in Metern. */
export function blockwand(haut:Blockhaut, x:number, z:number, nx:number, nz:number,
  boden:number, traufe:number, fenster:readonly {u0:number;u1:number;y0:number}[],sockel=false) {
  return (a:Punkt,b:Punkt,c:Punkt,d:Punkt) => {
    (haut.felder??=[]).push({start:haut.nass.length,sockel,traufe:traufe-boden});
    for(const p of [a,c,b,a,d,c]) {
      const u=(p[2]-z)*nx-(p[0]-x)*nz, y=p[1];
      let wasser=Math.max(.87*Math.exp(-Math.abs(y-traufe)*1.5),.78*Math.exp(-Math.max(0,y-boden-.4)*1.5));
      for(const f of fenster) if(y<=f.y0) {
        const du=Math.min(Math.abs(f.u0-u),Math.abs(f.u1-u));
        wasser=Math.max(wasser,.73*Math.exp(-du*4-.92*(f.y0-y)));
      }
      haut.position.push(...p);
      haut.uv.push(u,y-boden);
      haut.nass.push(wasser);
    }
  };
}

/** Je zwei Seiten, Sturz und Brüstung. Um die Vorderkante klappen.
 * Die positive U-Achse des Putzes läuft gegen die Aufmaßrichtung. */
export function blocklaibung(haut:Blockhaut,x:number,z:number,nx:number,nz:number,
  boden:number,vorne:number):HausQuad {
  const feld:NonNullable<Blockhaut['laibungen']>=haut.laibungen??={position:[],uv:[],ebene:[]};
  return (a,b,c,d,_,n)=>{
    const seite=n[2]*nx-n[0]*nz;
    for(const p of [a,b,c,a,c,d]) {
      const dx=p[0]-x,dz=p[2]-z,tiefe=vorne-dx*nx-dz*nz;
      feld.position.push(...p);
      feld.uv.push(dx*nz-dz*nx-seite*tiefe,p[1]-boden+n[1]*tiefe);
      feld.ebene.push(nx,nz,nx*x+nz*z);
    }
  };
}
