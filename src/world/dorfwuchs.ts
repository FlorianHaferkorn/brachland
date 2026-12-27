/** D1621 · Verwilderung am Haus. Alle Längen in m. Richtwerte außer Efeu sind Setzungen.
 * Die Hausgeometrie liefert nur Standorte mit Halt und Tageslicht. */
import dorf from '../../content/dorfheute.json';
import massstab from '../../content/massstab.json';
import type { Dorfteil } from './dorfteil.js';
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
  if (v.feuchte < W.feuchteMin || v.laenge < 1.5) return;
  if (v.balkon !== undefined) {
    // 18 cm Platte (betonbalkon), 10 cm Blattreserve zusätzlich zum
    // Endabstand des Wuchsmodells. Ein zweiter Stock keimt im Laub darüber.
    rankstock(teile, { ...v, traufe: v.balkon - .28, dach: undefined, balkon: undefined });
    rankstock(teile, { ...v, saat: v.saat ^ 0x3c813a9 });
    return;
  }
  rankstock(teile, v);
}

function rankstock(teile: Dorfteil[], v: Rankwand) {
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
      const farbe = rebe ? (zufall() < .48 ? '#973f29' : '#858139') : (zufall() < .5 ? '#3d5329' : '#5d722f');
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
    const b = ort(u + .10*Math.sin(i), oben + i*.21*neigung, ueber - i*.21);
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

/** 1709. Die dicht belaubten Abschnitte sitzen auf den bestehenden Stämmen.
 * Freistehende Holunderpolster folgen ihren Zweigen. Kartenmaß wie D358. */
export function blockgruen(haut:import('./dorfteil.js').Blockhaut, teile:Dorfteil[], v:Rankwand,
  frei:(x:number,z:number)=>boolean) {
  const [nx,nz]=v.normal, zufall=mulberry(v.saat^0x6a8cd4);
  const polster=(ort:Vektor,normal:Vektor,herbst:number,groesse=1)=>{
    haut.polster.push({ort,normal,herbst,kante:Math.max(.60,(.83+.27*zufall())*groesse),
      kachel:Math.floor(4*zufall()),winkel:(zufall()-.5)*1.25});
  };
  const ab=teile.length;
  dorfRanke(teile,v);
  const rot=zufall()<.44, quer:Vektor=[-nz,0,nx], aussen:Vektor=[nx,0,nz];
  const herbst=(sonne:number)=>rot ? Math.min(1,.08+.47*zufall()+sonne*.5) : .03+.14*zufall();
  let ansatz:Vektor|undefined;
  // Nur der verholzte Haupttrieb und die dickeren Seitentriebe.
  for(let i=ab;i<teile.length;i++) {
    const t=teile[i];
    if(t.form!=='rohr'||t.farbe!=='#52432d'||Math.hypot(...t.x)<.014) continue;
    const dach=v.dach;
    const [x,y,z]=t.ort;
    const d=(x-v.start[0])*nx+(z-v.start[1])*nz;
    const rinne=dach && d>=dach.ueber && y>v.traufe;
    const oben=dach && d<dach.ueber && y>=v.traufe+dach.dick;
    if(!oben && !rinne && d>.2) continue;
    if(oben && d<dach.ueber-.10 && !ansatz) ansatz=t.ort;
    const norm:Vektor=oben ? [nx*dach.neigung,1,nz*dach.neigung] : [nx,.11,nz];
    const farbe=herbst(oben ? 1 : y>(v.balkon ?? v.traufe) ? .55 : .13);
    polster(plus(t.ort,norm,.025+.04*zufall()),norm,farbe,.69+.31*zufall());
    if(zufall()<.31) {
      polster(plus(plus(t.ort,quer,(zufall()-.5)*.62),norm,.11),norm,farbe,.85);
    }
  }
  // Ein bereits über die Rinne gebogener Trieb verzweigt sich längs
  // der ersten Pfannenreihen. Auflage und Normale folgen dem Dachgefälle.
  if(ansatz && v.dach) {
    const {neigung}=v.dach, norm:Vektor=[nx*neigung,1,nz*neigung];
    const u=(ansatz[2]-v.start[1])*nx-(ansatz[0]-v.start[0])*nz;
    for(const s of [-1,1]) {
      const breite=Math.min(s<0 ? u : v.laenge-u,.58+2.35*zufall());
      if(breite<.28) continue;
      const ast=mal(quer,s*breite);
      trieb(teile,ansatz,ast,.021,'#52432d');
      const n=Math.ceil(breite/.34);
      for(let j=0;j<=n;j++) {
        const ort=plus(ansatz,ast,j/n);
        polster(ort,norm,herbst(.96),1-.24*j/n);
        if(zufall()<.55) {
          // Hängender Teil vor der Traufe, genau am Randtrieb.
          const d=(ort[0]-v.start[0])*nx+(ort[2]-v.start[1])*nz;
          const lauf=v.dach.ueber+.18-d;
          const ende=plus(ort,aussen,lauf);
          ende[1]-=neigung*(v.dach.ueber-d);
          trieb(teile,ort,plus(ende,ort,-1),.012,'#52432d');
          const fall=.25+zufall()*.81;
          trieb(teile,ende,[0,-fall,0],.011,'#52432d');
          for(let h=0;h<fall;h+=.33)
            polster(plus(ende,[0,-h,0]),aussen,herbst(.86),1-.29*h/fall);
        }
      }
    }
  }
  if(v.balkon===undefined) return;
  // Die Triebe der feuchten Balkonfuge folgen dem Zwischenholm, dann
  // hängen sie von ihm herab. Der Stahl sitzt bei 1,01 m Wandabstand.
  if(zufall()<.72) {
    const u=.42+zufall()*(v.laenge-.84);
    const fuss:Vektor=[v.start[0]-nz*u+.88*nx,v.balkon+.05,v.start[1]+nx*u+.88*nz];
    teile.push({form:'kugel',ort:fuss,x:[nz*.48,0,-nx*.48],y:[0,.16,0],z:[nx*.18,0,nz*.18],farbe:'#35291c'});
    // Außenkante des Zwischenholms bei 1,04 m und 65,4 cm Höhe.
    const rand=plus([fuss[0],v.balkon+.659,fuss[2]],aussen,.163);
    const ecke:Vektor=[fuss[0],rand[1],fuss[2]];
    trieb(teile,fuss,plus(ecke,fuss,-1),.027,'#52432d');
    trieb(teile,ecke,plus(rand,ecke,-1),.025,'#52432d');
    const auslage=Math.min(Math.max(u,v.laenge-u)-.12,.64+zufall()*1.14);
    const ast=mal(quer,(u<v.laenge/2 ? 1 : -1)*auslage);
    trieb(teile,rand,ast,.022,'#52432d');
    for(const f of [0,.28,.66,1]) {
      const zweig=plus(rand,ast,f), kopf=plus(zweig,aussen,.052);
      trieb(teile,zweig,plus(kopf,zweig,-1),.017,'#52432d');
      const laenge=.24+1.55*zufall()**2;
      trieb(teile,kopf,[0,-laenge,0],.017,'#52432d');
      for(let d=0;d<laenge;d+=.33)
        polster(plus(kopf,[.04*nx,-d,.04*nz]),[nx,.13,nz],herbst(.54),1-.34*d/laenge);
    }
  }
  // Unter dem Balkon bleibt es trocken. Die Sträucher wurzeln vor der Tropflinie.
  for(let j=0;j<3;j++) {
    const u=(j+.21+.58*zufall())*v.laenge/3, vor=1.86+zufall()*1.85;
    const x=v.start[0]-nz*u+nx*vor, z=v.start[1]+nx*u+nz*vor;
    if(!frei(x,z)||![[-1,0],[1,0],[0,1],[0,-1]].every(([a,b])=>frei(x+a,z+b))) continue;
    const wurzel:Vektor=[x,v.boden(x,z)-.06,z], h=.56+zufall()*1.59;
    for(let i=0;i<5;i++) {
      const w=2.4*i+u, seite=.22+.39*zufall(), sin=Math.sin(w),cos=Math.cos(w);
      const zweig:Vektor=[sin*seite,h*(.45+.53*zufall()),cos*seite];
      trieb(teile,wurzel,zweig,.023,'#604533');
      for(const f of [.42,.74,1]) {
        const winkel=w+f*2.7;
        polster(plus(wurzel,zweig,f),[Math.sin(winkel),.22+.56*f,Math.cos(winkel)],.08+.16*zufall(),.82);
      }
    }
  }
}

/** Eine junge Hänge-Birke am Wiesenrand. Zwei Stämmlinge aus demselben
 * Stock, wechselständige Äste und zum Ende hin hängende Kurztriebe.
 * Maße in m, Setzung für den lichten Saum an der Zufahrt. */
export function hofbirke(boden:(x:number,z:number)=>number) {
  const [x,z]=dorf.muster.birke, y=boden(x,z);
  const teile:Dorfteil[]=[], zufall=mulberry(dorf.muster.saat+91);
  for(const s of [-1,1]) {
    const achse:Vektor=[s*.37+.09, s<0?2.54:2.08,.24*s];
    const fuss:Vektor=[x,y-.05,z];
    for(let i=0;i<5;i++){
      const p=plus(fuss,achse,i/5);
      trieb(teile,p,mal(achse,.2),.079-.014*i,i===0?'#95816b':i<4?'#dcd3bf':'#8c7852');
      for(let j=0;j<4;j++) {
        const d=plus(p,achse,.01+.17*zufall());
        trieb(teile,d,mal(achse,.0035),.081-.014*i,'#554838');
      }
    }
    for(let i=0;i<14;i++){
      const a=i*2.4+s+.26*zufall(), t=.24+i*.054;
      const p=plus(fuss,achse,t);
      const lang=(1.03-t)*(.66+.42*zufall());
      const radial:Vektor=[Math.sin(a),0,Math.cos(a)];
      const ast=plus(mal(radial,lang),[0,.21+.17*zufall(),0]);
      trieb(teile,p,ast,.016-.0007*i,'#775b38');
      for(let j=0;j<5;j++){
        const ansatz=plus(p,ast,.22+j*.195);
        const quer:Vektor=[radial[2],0,-radial[0]];
        const reis=plus(plus(mal(radial,.16),quer,(j%2?1:-1)*.157),[0,.125-.061*j,0]);
        trieb(teile,ansatz,reis,.004,'#654929');
        for(let l=0;l<9;l++){
          const k=plus(ansatz,reis,l/8);
          const f=plus(plus(reis,quer,(l%2?1:-1)*.34),[0,zufall()*.32-.09,0]);
          const laenge=.043+.029*zufall();
          trieb(teile,k,einheit(f,laenge),.78*laenge,
            zufall()<.28?'#a4a448':i<6?'#637331':'#829137',[0,1,0]);
        }
      }
    }
  }
  return {x,z,teile,radius:1.45};
}
