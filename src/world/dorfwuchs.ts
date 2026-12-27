/** D1621 · Verwilderung am Haus. Alle Längen in m. Richtwerte außer Efeu sind Setzungen.
 * Die Hausgeometrie liefert nur Standorte mit Halt und Tageslicht. */
import dorf from '../../content/dorfheute.json';
import { dorfmessAus } from './dorfheute.js';
import massstab from '../../content/massstab.json';
import type { Blockhaut, Dorfteil } from './dorfteil.js';
import { wachseEfeu, type Oeffnung, type WuchsKnoten } from './efeuwuchs.js';
import { mulberry } from './wandschaden.js';

type Ort = readonly [number, number, number];
type Vektor = [number, number, number];
const EFEU = massstab.referenzen.find(r => r.id === 'efeublatt')!;
const W = dorf.wuchs;
const mal = (p: Ort, f: number): Vektor => [p[0] * f, p[1] * f, p[2] * f];
const plus = (p: Ort, v: Ort, f = 1): Vektor => [p[0] + f * v[0], p[1] + f * v[1], p[2] + f * v[2]];
const einheit = (v: Ort, laenge: number) => mal(v, laenge / Math.hypot(...v));
const kreuz = (a: Ort, b: Ort): Vektor => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const spanne = ([a, b]: readonly number[], t: number) => a + t * (b - a);

/** Fußpunkt am Ast, Blattspitze bzw. nächster Knoten genau eine Achsenlänge weiter. */
function trieb(teile: Dorfteil[], fuss: Ort, y: Vektor, breite: number, farbe: string, blattNormal?: Ort) {
  // Blattflächen stehen am Mauerwerk zum seitlichen Licht, im Freien eher zum Himmel.
  const norm: Ort = blattNormal ?? [0,1,0];
  const quer = kreuz(y,norm);
  const x = einheit(Math.hypot(...quer) > .001 ? quer : kreuz(y,[0,0,1]), breite);
  teile.push({ form: blattNormal ? 'blatt' : 'rohr', ort: plus(fuss, y, .5), x, y, z: einheit(kreuz(x,y), breite), farbe });
}

interface Rankwand {
  start: readonly [number, number];
  normal: readonly [number, number];
  laenge: number;
  boden: (x: number, z: number) => number;
  oeffnungen: readonly Oeffnung[];
  traufe: number;
  saat: number;
  feuchte: number;
  /** Oberkante der Platte in m. start und laenge beschreiben genau ein Balkonfeld. */
  balkon?: number;
  /** Nur an intakter Traufe. Steigung ist die Höhendifferenz je horizontalem Meter. */
  dach?: { ueber: number; dick: number; neigung: number };
}

export function dorfRanke(teile: Dorfteil[], v: Rankwand): void {
  if (dorfmessAus('ranken') || v.feuchte < W.feuchteMin || v.laenge < 1.5) return;
  if (v.balkon !== undefined) {
    // 18 cm Platte (betonbalkon), 10 cm Blattreserve zusätzlich zum
    // Endabstand des Wuchsmodells. Ein zweiter Stock keimt im Laub darüber.
    rankstock(teile, { ...v, traufe: v.balkon - .28, dach: undefined, balkon: undefined });
    rankstock(teile, { ...v, saat: v.saat ^ 0x3c813a9 });
    return;
  }
  rankstock(teile, v);
}

function rankstock(teile: Dorfteil[], v: Rankwand, nurHolz=false) {
  const zufall = mulberry(v.saat), [nx,nz] = v.normal;
  const rand = v.balkon === undefined ? 0 : .21;
  const laenge = Math.min(2.4, v.laenge - 2*rand), links = zufall() < .5;
  const ab = links ? rand : v.laenge - laenge - rand;
  const ort = (u: number, y: number, d = .017): Vektor =>
    [v.start[0] - (ab + u) * nz + d * nx, y, v.start[1] + (ab + u) * nx + d * nz];
  const bodenBei = (u: number) => {
    if (v.balkon !== undefined) return v.balkon + .06;
    const [x,,z] = ort(u,0);
    return v.boden(x,z);
  };
  // Abstand auch für die größte Spreite und die Sehne zwischen zwei Knoten.
  const frei = v.oeffnungen.map(o => ({ u0: o.u0 - ab - .21, u1: o.u1 - ab + .21, y0: o.y0 - .21, y1: o.y1 + .21 }));
  const ecke = v.balkon === undefined ? undefined : { seite: (links ? -1 : 1) as -1|1, stock: v.traufe - v.balkon };
  const { strecken } = wachseEfeu({ laenge, bodenBei, traufe: v.traufe, oeffnungen: frei, ecke,
    staerke: Math.min(1, .62 + .5 * v.feuchte), ueberwaechst: false, zufall });

  // Den höchsten zusammenhängenden Haupttrieb wählen. Seitenzweige des Bestands teilen
  // dessen Ansatzpunkt. Beim Zusammenfassen von Strecken diesen Knoten erhalten.
  const haupt: WuchsKnoten[][] = [], zweige: WuchsKnoten[][] = [];
  const ketten = new Map<WuchsKnoten, WuchsKnoten[]>();
  for (const {a,b} of strecken) {
    if (a.ordnung > 1) continue;
    let kette = ketten.get(a);
    if (!kette) {
      kette = [a];
      (a.ordnung === 0 ? haupt : zweige).push(kette);
    }
    kette.push(b);
    ketten.set(b,kette);
  }
  const stamm = haupt.sort((a,b) => b.at(-1)!.y - a.at(-1)!.y)[0];
  if (!stamm || stamm.length < 5) return;
  if (v.balkon !== undefined) {
    // Ein Polster verrotteten Laubs in der Fuge trägt den Stammfuß.
    teile.push({ form:'kugel', ort:ort(stamm[0].u, v.balkon + .04, .08), farbe:'#3e3222',
      x:[nz*.46,0,-nx*.46], y:[0,.105,0], z:[nx*.16,0,nz*.16] });
  }
  const aeste = zweige.filter(z => z.length >= 4 && stamm.some(k => k.u === z[0].u && k.y === z[0].y))
    .sort((a,b) => b.length - a.length).slice(0,3);
  // Europäische Wildrebe: braucht Rankhilfe. Nur an besonnten Efeustämmen (Süden = +z).
  const wein = nz > -.25 && zufall() < .68;
  const bewachsen = (a: Ort, b: Ort, dicke: number, dach = false, dunkel = false) => {
    const dy = plus(b,a,-1);
    trieb(teile, a, dy, dicke, '#52432d');
    if (nurHolz) return;
    if (wein) trieb(teile, plus(a, [nx,0,nz], .012), dy, .013, '#70503b');
    if (dunkel) return;
    const n = Math.ceil(Math.hypot(...dy) * (dach ? 28 : v.balkon === undefined ? 14 : 20));
    for (let i = 0; i < n; i++) {
      const rebe = wein && i % 2 === 1;
      const fuss = plus(plus(a,dy,(i + zufall()) / n), [nx,0,nz], rebe ? .012 : 0);
      if (v.balkon !== undefined && fuss[1] < v.balkon + .17) continue;
      const l = rebe ? spanne(W.weinblatt,zufall()) : EFEU.min + (EFEU.max - EFEU.min) * zufall() ** 1.6;
      const quer = (zufall() < .5 ? -1 : 1) * (.35 + zufall());
      const seitlich = dach ? zufall() - .5 : .25 + zufall() * .52;
      const auf = dach ? .4 - seitlich * v.dach!.neigung : zufall() - .68;
      const richtung = plus([-nz * quer, auf, nx * quer], [nx,0,nz], seitlich);
      const farbe = rebe ? (zufall() < .48 ? '#973f29' : '#858139') : (zufall() < .5 ? '#60753a' : '#7b9045');
      trieb(teile, fuss, einheit(richtung,l), rebe ? .92*l : Math.min(.07,.82*l), farbe, dach ? [0,1,0] : [nx,.28,nz]);
    }
  };
  for (const triebverlauf of [stamm,...aeste]) {
    let a = triebverlauf[0];
    for (let i = 1; i < triebverlauf.length; i++) {
      const b = triebverlauf[i];
      if (i % 3 && i + 1 < triebverlauf.length && !aeste.some(([k]) => k.u === b.u && k.y === b.y)) continue;
      bewachsen(ort(a.u,a.y),ort(b.u,b.y),a.ordnung ? .014 : .032);
      a = b;
    }
  }
  // Unter dem Überstand bis zur Regenrinne, dann um die Kante auf die Pfannen.
  const {u,y} = stamm.at(-1)!;
  if (!v.dach || v.traufe - y > .24) return;
  const { ueber, dick, neigung } = v.dach;
  const unten = (d: number) => v.traufe + (ueber - d) * neigung - .017*Math.hypot(1,neigung);
  // Rinnenachse 75 mm vor der Stirn, Außenradius mit Haltern 81 mm.
  // Der Trieb wächst unter der Stirn vorbei und legt sich über den Wulst.
  const aussen = ueber + .18, oben = v.traufe + dick + .08*Math.hypot(1,neigung);
  const knick = ort(u,unten(.017)), rinne = ort(u,v.traufe - .15,aussen);
  bewachsen(ort(u,y), knick,.032,false,true);
  bewachsen(knick,ort(u,unten(ueber-.13),ueber-.13),.032,false,true);
  bewachsen(ort(u,unten(ueber-.13),ueber-.13),rinne,.032,false,true);
  bewachsen(rinne,ort(u,oben,aussen),.03);
  let spitze = ort(u,oben,aussen);
  for (let i = 0; i <= 4; i++) {
    const b = ort(u + .10*Math.sin(i), oben + i*.21*neigung - (nurHolz && i>0 ? .07*Math.hypot(1,neigung) : 0), ueber - i*.21);
    bewachsen(spitze,b,.028 - .003*i,true);
    spitze = b;
  }
}

interface Keimplatz {
  wurzel: Ort;
  saat: number;
  feuchte: number;
  balkon?: boolean;
  /** Balkon: lichte Höhe. Sonst Höhe bis zur Oberkante der Öffnung, 0 bei fehlendem Dach. */
  frei: number;
}

export function dorfGehoelz(teile: Dorfteil[], v: Keimplatz): void {
  if (v.feuchte < W.feuchteMin || v.frei < 0 || (v.balkon && v.frei < W.balkonHoehe[0] + .2)) return;
  const zufall = mulberry(v.saat);
  const k = zufall();
  const art = k < .33 && (v.balkon || v.frei < 2) ? 'holunder' : k < .65 ? 'birke' : 'esche';
  const rinde = art === 'birke' ? '#bcb59e' : art === 'esche' ? '#655543' : '#554638';
  const laub = art === 'birke' ? '#87983f' : art === 'esche' ? '#667e38' : '#556a30';
  const h = v.balkon ? Math.min(v.frei-.2, spanne(W.balkonHoehe,zufall())) : spanne(W.dachHoehe,zufall());
  const fuss = v.wurzel;
  if (v.balkon) {
    // Humus und Laub in der Fuge auf der Betonplatte. Nur Jungwuchs.
    teile.push({ form: 'kugel', ort: plus(fuss,[0,.025,0]), x: [.4,0,0], y: [0,.12,0], z: [0,0,.4], farbe: '#35291c' });
  }
  const schaft = v.balkon ? 0 : v.frei;
  const basis = plus(fuss,[0,schaft,0]);
  const d = .014 * (h + schaft);
  if (schaft > 0) trieb(teile,fuss,[0,schaft,0],d,rinde);
  // Der schlanke Stamm bleibt bis ins Freie senkrecht. Erst über der Dachkante fächert sich die Krone auf.
  const achse: Vektor = [(zufall()-.5)*.12*h,h,(zufall()-.5)*.12*h];
  trieb(teile,basis,achse,d*.72,rinde);
  const drehung = zufall()*Math.PI*2;
  for (let i = 0; i < 10; i++) {
    const gegenstaendig = art !== 'birke';
    const anteil = (gegenstaendig ? i-i%2 : i) / 10;
    const winkel = drehung + (gegenstaendig ? Math.floor(i/2)*Math.PI/2 + i%2*Math.PI : i * 2.4);
    const richtung: Vektor = [Math.cos(winkel),0,Math.sin(winkel)];
    const p = plus(basis,achse,art === 'holunder' ? anteil*.24 : .13 + .75 * anteil);
    const breite = Math.min(v.balkon ? .19 : .74,h * (.21 + .21*zufall())) * (1 - .55 * anteil);
    const ast = plus(mal(richtung,breite),[0,h * (art === 'holunder' ? .61 : .14),0]);
    trieb(teile,p,ast,.009*h,'#524133');
    for (let a = 0; a < 2; a++) {
      const zweig = plus(p,ast,.66 + a*.34);
      const fieder = plus(mal(richtung,.09),[Math.sin(winkel),0,-Math.cos(winkel)],a ? .11 : -.11);
      fieder[1] = (art === 'birke' ? -.095 : .086) + .05*zufall();
      trieb(teile,zweig,fieder,.005,'#686039');
      for (let j = 0; j < 7; j++) {
        const ort = plus(zweig,fieder,gegenstaendig ? Math.floor(j/2)/3 : j/6);
        const laenge = (art === 'birke' ? .045 : .066) + .026*zufall();
        const richt = j === 6 ? fieder : plus(mal(fieder,.32),[fieder[2],.04,-fieder[0]], j % 2 ? .7 : -.7);
        trieb(teile,ort,einheit(richt,laenge), laenge * (gegenstaendig ? .43 : .81), zufall() < .24 ? '#778538' : laub, [0,1,0]);
      }
    }
  }
}

/** 1709. Die Hafttriebe stammen aus demselben Wuchsmodell wie im Tal.
 * Seitliche Ausläufer tragen Blattbüschel, ihre Enden einzelne Blätter. */
export function blockgruen(haut:Blockhaut, teile:Dorfteil[], v:Rankwand,
  frei:(x:number,z:number)=>boolean) {
  if(v.feuchte<W.feuchteMin || v.laenge<1.5 || v.balkon===undefined) return;
  const {balkon}=v, [nx,nz]=v.normal, zufall=mulberry(v.saat^0x6a8cd4);
  const quer:Vektor=[-nz,0,nx], aussen:Vektor=[nx,0,nz], auf:Vektor=[0,1,0];
  const ort=(u:number,y:number,d:number):Vektor=>[v.start[0]-nz*u+d*nx,y,v.start[1]+nx*u+d*nz];
  const abstand=(p:Ort)=>(p[0]-v.start[0])*nx+(p[2]-v.start[1])*nz;
  const laengs=(p:Ort)=>(p[2]-v.start[1])*nx-(p[0]-v.start[0])*nz;
  const {ranken}=haut;
  // Jedes Blatt setzt am Holz an. Efeu nach massstab.json, die breiteren
  // Weinblätter nach dorfheute.json. Nur besonnte Endtriebe verfärben sich.
  const belaube=(fuss:Vektor,weg:Vektor,norm:Vektor,wein:boolean,rot:boolean,hang=false)=>{
    const n=Math.ceil(Math.hypot(...weg)*(hang ? 22 : 28));
    const entlang=Math.abs(weg[1])<.45*Math.hypot(...weg);
    const seite=entlang ? einheit(kreuz(norm,quer),1) : quer;
    for(let i=0;i<n;i++) {
      const t=(i+zufall())/n, p=plus(fuss,weg,t);
      const l=wein ? spanne(W.weinblatt,.32+.68*zufall()) : EFEU.ziel+(EFEU.max-EFEU.ziel)*zufall();
      if(abstand(p)<1.08 && p[1]<balkon && p[1]+l>balkon-.18) continue;
      if(p[1]>=balkon && p[1]-l<balkon) continue;
      const offen=plus(mal(seite,(i%2 ? 1 : -1)*(.62+.70*zufall())),norm,.21+.38*zufall());
      const richtung=plus(offen,auf,hang ? -.34-.78*t : zufall()-.62);
      // Auf den Pfannen darf keine Spitze nach innen zeigen. Die
      // Querachse liegt schon parallel zum Dach (Kreuzprodukt in trieb).
      if(norm[1]===1) richtung[1]=Math.max(richtung[1],.04-richtung[0]*norm[0]-richtung[2]*norm[2]);
      const farbe=wein ? rot && zufall()<.76 ? (zufall()<.6 ? '#90442a' : '#a05936')
        : (zufall()<.32 ? '#958142' : '#718640') : (zufall()<.5 ? '#60753a' : '#7b9045');
      // Gleiche Zufallsfolge bis zu den Sträuchern am Boden. Jeder dritte
      // Ansatz entfällt. Das seitliche Laub bleibt parallel zur Haltfläche,
      // der neue Trieb steht etwas von ihr ab. Den Plattenrand frei halten.
      if(i%3===2) continue;
      const bueschel=i%4!==3 && (!hang || t<.76) &&
        (abstand(p)>1.08 || p[1]>balkon+3*l || p[1]<balkon-.18-3*l);
      trieb(ranken,p,einheit(richtung,l),wein ? .97*l : Math.min(.07,.82*l),farbe,norm);
      if(bueschel) ranken[ranken.length-1].bueschel=true;
    }
  };
  const ast=(fuss:Vektor,weg:Vektor,dicke:number,norm:Vektor,wein:boolean,rot=false,hang=false)=>{
    trieb(ranken,fuss,weg,dicke,'#52432d');
    if(norm[1]===1) ranken[ranken.length-1].dachNormal=norm;
    belaube(fuss,weg,norm,wein,rot,hang);
    return plus(fuss,weg);
  };
  // Hinter der Brüstung oder an der Traufe fest, danach freier Fall.
  // Kleine Seitenäste verkürzen sich zum Ende der hängenden Ranke.
  const vorhang=(kopf:Vektor,fall:number,wein:boolean,rot:boolean)=>{
    const versatz=mal(quer,(zufall()-.5)*.24);
    const mitte=ast(kopf,plus(versatz,[0,-fall*.4,0]),.014,aussen,wein,rot,true);
    ast(mitte,plus(mal(versatz,-.35),[0,-fall*.6,0]),.009,aussen,wein,rot,true);
    if(fall>.66) ast(mitte,plus(mal(quer,(zufall()<.5 ? -1 : 1)*.19),[0,-fall*.36,0]),.008,aussen,wein,false,true);
  };
  const holz:Dorfteil[]=[];
  rankstock(holz,{...v, traufe:balkon-.28, dach:undefined, balkon:undefined},true);
  rankstock(holz,{...v, saat:v.saat^0x3c813a9},true);
  let ansatz:Vektor|undefined;
  const dach=v.dach, wein=zufall()<.71;
  for(const t of holz) {
    if(t.form==='kugel') { teile.push(t); continue; }
    ranken.push(t);
    const d=abstand(t.ort), y=t.ort[1];
    const oben=dach && d<dach.ueber && y>=v.traufe+dach.dick+(dach.ueber-d)*dach.neigung;
    if(oben && d<dach.ueber-.20 && !ansatz) ansatz=t.ort;
    if(!oben && d>.2) continue;
    const norm:Vektor=oben ? [nx*dach.neigung,1,nz*dach.neigung] : aussen;
    if(oben) ranken[ranken.length-1].dachNormal=norm;
    belaube(plus(t.ort,t.y,-.5),t.y,norm,wein && y>balkon,false);
    // Seitentriebe laufen versetzt um die Öffnungen hoch. Die letzte
    // Blattlänge bleibt als Abstand zur Fensterlaibung und Platte frei.
    if(d>.15 || zufall()>.51) continue;
    const u=laengs(t.ort), s=zufall()<.5 ? -1 : 1, l=.21+.44*zufall();
    const ziel=u+s*l, dy=.12+.34*zufall(), grenze=y>balkon ? v.traufe : balkon-.18;
    if(ziel<.18 || ziel>v.laenge-.18 || y+dy+.16>grenze ||
      v.oeffnungen.some(o=>o.u0<Math.max(u,ziel)+.16 && o.u1>Math.min(u,ziel)-.16 &&
        o.y0<y+dy+.16 && o.y1>y-.16)) continue;
    ast(t.ort,plus(mal(quer,s*l),[0,dy,0]),.012,aussen,wein);
  }
  if(ansatz && dach) {
    const {ueber,neigung}=dach, norm:Vektor=[nx*neigung,1,nz*neigung];
    const u=laengs(ansatz);
    for(const s of [-1,1]) {
      const breite=Math.min(s<0 ? u : v.laenge-u,1.3+2.6*zufall());
      if(breite<.28) continue;
      const arm=mal(quer,s*breite), rot=wein && zufall()<.32;
      ast(ansatz,arm,.021,norm,wein,rot);
      for(let j=.13;j<breite;j+=.31+.46*zufall()) {
        const ort=plus(ansatz,quer,s*j), d=abstand(ort);
        // Nur im äußeren, intakten Streifen der Deckung. Die erste
        // Pfannenreihe folgt der Steigung auch bei schiefem Grundriss.
        const lauf=.23+.38*zufall();
        ast(ort,plus(mal(aussen,-lauf),[0,neigung*lauf,0]),.012,norm,wein,rot);
        if(zufall()<.46) {
          const rand=plus(ort,aussen,ueber+.18-d);
          rand[1]+= .08-neigung*(ueber-d);
          trieb(ranken,ort,plus(rand,ort,-1),.012,'#52432d');
          vorhang(rand,.28+zufall()*1.22,wein,rot);
        }
      }
    }
  }
  // 1,08 m tiefe Betonplatte, Zwischenholm bei 65,4 cm. Das Holz
  // durchwächst die Lücke über dem Sockel und liegt auf dem Holm.
  if(zufall()<.88) {
    const u=.42+zufall()*(v.laenge-.84), fuss=ort(u,balkon+.05,.88);
    teile.push({form:'kugel',ort:fuss,x:[nz*.48,0,-nx*.48],y:[0,.16,0],z:[nx*.18,0,nz*.18],farbe:'#35291c'});
    const ecke=ast(fuss,[0,.615,0],.024,aussen,false);
    const rand=ast(ecke,mal(aussen,.19),.022,aussen,wein);
    for(const s of [-1,1]) {
      const breite=Math.min(s<0 ? u-.12 : v.laenge-u-.12,.49+zufall()*1.9);
      const rot=wein && zufall()<.19;
      ast(rand,mal(quer,s*breite),.022,aussen,wein,rot);
      for(let j=.12;j<breite;j+=.24+.52*zufall()) {
        const zweig=plus(rand,quer,s*j), kopf=plus(zweig,aussen,.09);
        trieb(ranken,zweig,plus(kopf,zweig,-1),.014,'#52432d');
        vorhang(kopf,.26+1.94*zufall()**2,wein,rot);
      }
    }
  }
  // Regionale Hasel und Hartriegel aus dem bestehenden Pflanzensatz.
  // Vor der Tropflinie bleibt um jeden Wurzelstock Platz für die Krone.
  for(let j=0;j<2;j++) {
    const u=(j+.21+.58*zufall())*v.laenge/2, vor=1.86+zufall()*1.85;
    const [x,,z]=ort(u,0,vor);
    if(!frei(x,z)||![[-1,0],[1,0],[0,1],[0,-1]].every(([a,b])=>frei(x+a,z+b))) continue;
    if(haut.straeucher.some(p=>Math.hypot(x-p.ort[0],z-p.ort[2])<.95)) continue;
    const art=zufall()<.58 ? 'hasel' : 'hartriegel';
    const hoehe=art==='hasel' ? .72+.34*zufall() : 1.21+.53*zufall();
    haut.straeucher.push({ort:[x,v.boden(x,z)-.06,z],winkel:2*Math.PI*zufall(),hoehe,art});
  }
}

/** Eine junge Hänge-Birke am Wiesenrand. Zwei Stämmlinge aus demselben
 * Stock, wechselständige Äste und zum Ende hin hängende Kurztriebe.
 * Maße in m, Setzung für den lichten Saum an der Zufahrt. */
export function hofbirke(boden:(x:number,z:number)=>number) {
  const [x,z]=dorf.muster.birke, y=boden(x,z);
  const teile:Dorfteil[]=[], zufall=mulberry(dorf.muster.saat+91);
  for(const s of [-1,1]) {
    const achse:Vektor=[s*.33+.075, s<0?2.96:2.47,.24*s];
    const fuss:Vektor=[x,y-.05,z];
    for(let i=0;i<5;i++){
      const p=plus(fuss,achse,i/5);
      trieb(teile,p,mal(achse,.2),.102-.020*i,i===0?'#c2b9a3':i<4?'#f3eddd':'#b0a182');
      // Am jungen Ende ist die Borke noch glatt. Die eingesparten
      // dunklen Rindenringe stehen als Dreiecke für das Laub zur Verfügung.
      for(let j=0;j<(i===4 ? 0 : i===0 ? 1 : 2);j++) {
        const d=plus(p,achse,.01+.17*zufall());
        trieb(teile,d,mal(achse,.0035),.104-.020*i,'#594e41');
      }
    }
    for(let i=0;i<14;i++){
      const a=i*2.4+s+.26*zufall(), t=.32+i*.049;
      const p=plus(fuss,achse,t);
      const radial:Vektor=[Math.sin(a),0,Math.cos(a)];
      // Asymmetrischer Wuchs zum offenen Wiesenrand. Auf der Hofseite
      // bis zu 25 % kürzer, damit der Dachholm des Kombis frei bleibt.
      const lang=(1.11-t)*(.76+.40*zufall())*(1-.25*Math.max(0,radial[0]));
      const ast=plus(mal(radial,lang),[0,.21+.17*zufall(),0]);
      trieb(teile,p,ast,.016-.0007*i,'#775b38');
      for(let j=0;j<5;j++){
        const ansatz=plus(p,ast,.22+j*.195);
        const quer:Vektor=[radial[2],0,-radial[0]];
        const reis=plus(plus(mal(radial,.16),quer,(j%2?1:-1)*.18),[0,.11-.12*j,0]);
        trieb(teile,ansatz,reis,.004,'#654929');
        for(let l=0;l<11;l++){
          const k=plus(ansatz,reis,l/10);
          const f=plus(plus(reis,quer,(l%2?1:-1)*.34),[0,zufall()*.32-.09,0]);
          const laenge=.052+.020*zufall();
          trieb(teile,k,einheit(f,laenge),.78*laenge,
            zufall()<.30?'#b6b561':i<6?'#74813c':'#929c52',[0,1,0]);
        }
      }
    }
  }
  return {x,z,teile,radius:1.45};
}
