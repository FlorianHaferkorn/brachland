/**
 * BRACHLAND — Platz um das Betonwehr nach den Zielbildern (D1788, nur mit `?flut=1&wehrziel=1`)
 *
 * Unter dem Wehr liegt im Zielbild kein Gras: Jede Flut räumt die Narbe aus, übrig bleiben Geschiebe, Blöcke und angeschwemmtes Holz. Das Kiesbett ist eine
 * Fläche in `content/staubecken.json`; `feld.nass` trägt sie, Boden, Gras und Steine lesen sie wie an jedem Bachufer. Die aufgeschüttete Sohle liegt in wehrbett.ts.
 * Bäume in den beiden Blicken auf das Bauwerk fehlen samt ihrem Trefferkörper. Alles andere steht, wo es stand.
 */
import { mulberry, type PropInstanz } from './props.js';
import type { SaumInstanz } from './lesesteine.js';

export interface Umgebungsplan {
  /** Fläche in Spielmetern, Breite des ausgefransten Rands, Nässe darin (0 bis 1). */
  kiesbett: { umriss: readonly (readonly [number, number])[]; saum: number; nass: number };
  /** Kleine Steine ohne Trefferkörper: Anzahl, kleinste und grösste Breite in Metern. */
  steine: import('zod').infer<typeof import('../data/schema.js').Wehrgeschiebe>;
  /** Steine in den zwei Bacharmen: Höchstzahl, höchster Überstand in Metern. */
  wassersteine: { zahl: number; ueber: number };
  /** Geröll in den Wehrfeldern, das nach dem Auslaufen die glatte Uferstufe bricht: Anzahl je Feld, kleinste und grösste Breite. Ohne Trefferkörper. */
  feldsteine: { zahl: number; von: number; bis: number };
  /** Blöcke: Ort, Mooskuppe (0 oder 1), Breite in Metern. */
  bloecke: readonly (readonly [x: number, z: number, variante: number, groesse: number])[];
  /** Angeschwemmtes Holz: Ort, Modell aus `VARIANTEN.totholz`, Drehung, Größe. */
  holz: readonly (readonly [x: number, z: number, variante: number, drehung: number, groesse: number])[];
  /** Freies Wasser vor der Seeseite: Treibende Stämme, die hier liegen (`radius` um ihre Mitte) oder deren Leib auf der Fahrt näher als `fahrt` herankommt, entfallen in Bild und Kollision. */
  treibgut: { ort: readonly [number, number]; radius: number; fahrt: number };
  /** Zaunpfosten am Südufer: Ort, Höhe, Neigung in x und z je Meter. Ohne Trefferkörper. */
  pfosten: { stehend: readonly (readonly [x: number, z: number, hoch: number, ost: number, sued: number])[] };
  /** Ungemähtes Gras zwischen See und Weg: Mittellinie, halbe Breite, Höhe des Wuchses wie im Grasteppich. */
  ufergras: { linie: readonly (readonly [number, number])[]; breit: number; hoch: number };
  /** Getretener Weg auf der kartierten, hier ausgewaschenen Strasse: Mittellinie, halbe Breite. */
  schlammweg: { linie: readonly (readonly [number, number])[]; breit: number };
  /** Stammfüsse der Bäume, die vor dem Bauwerk stünden. */
  lichten: readonly (readonly [number, number])[];
}
const weich = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Abstand zum Rand der Fläche, innen positiv. */
function innen(ring: Umgebungsplan['kiesbett']['umriss'], x: number, z: number): number {
  let d = Infinity, drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i]!, [bx, bz] = ring[j]!, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); if ((az > z) !== (bz > z) && x < ax + (z - az) * dx / dz) drin = !drin;
  }
  return drin ? d : -d;
}
/** Wie sehr der Ort zum Kiesbett gehört, 0 bis 1. Der Rand springt in Zungen vor und zurück, statt der Linie zu folgen. */
export function kiesanteil(plan: Umgebungsplan, x: number, z: number): number {
  const { umriss, saum } = plan.kiesbett, d = innen(umriss, x, z); if (d < -saum) return 0; if (d > 2 * saum) return 1;
  const zunge = .55 * Math.sin(x * .93 + 1.7 * Math.sin(z * .61)) + .30 * Math.sin(z * 2.1 - x * 1.4) + .15 * Math.sin(x * 4.3 + z * 3.7);
  return weich(-.35 * saum, .65 * saum, d + zunge * saum * .6);
}
function zurLinie(linie: readonly (readonly [number, number])[], x: number, z: number): number {
  let d = Infinity;
  for (let i = 1; i < linie.length; i++) { const [ax, az] = linie[i - 1]!, [bx, bz] = linie[i]!, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); }
  return d;
}
/** Abstand zur Mitte des Schlammwegs in Metern. */
export const schlammabstand = (plan: Umgebungsplan, x: number, z: number) => zurLinie(plan.schlammweg.linie, x, z);
/** Wie sehr der Ort zum hohen Ufergras gehört, 0 bis 1. Auf dem getretenen Weg wächst es nicht. */
export function ufergras(plan: Umgebungsplan, x: number, z: number): number {
  const { linie, breit } = plan.ufergras, d = zurLinie(linie, x, z), tritt = plan.schlammweg.breit;
  return weich(tritt * .8, tritt * 1.5, schlammabstand(plan, x, z)) * (1 - weich(.45 * breit, breit, d + .5 * Math.sin(x * 1.3 + z * .7)));
}
/** D1847: Umkehrung der Verteilungsfunktion zu n(d) ∝ d^(-p). */
function korn(u: number, von: number, bis: number, p: number) {
  const e = 1 - p;
  return (von ** e + u * (bis ** e - von ** e)) ** (1 / e);
}

/** Breite bezeichnet die lange Achse der Auflage.
 * Die normierte Steinform reicht von 0 bis 1. Ein Drittel bis die
 * Hälfte steckt in der Sohle. Freie Drehung im Talbild. */
function geschiebe(x: number, z: number, grund: number, breite: number, w: () => number): SaumInstanz {
  const form = w(), sitz = w(), block = breite >= .25;
  const hoch = breite * (block ? .40 + .11 * form : .35 + .16 * form);
  return { art: 0, x, y: grund - hoch * (block ? .333334 : (2 + sitz) / 6), z, breite, hoehe: hoch,
    winkel: 2 * Math.PI * sitz, tiefe: breite * (.68 + .25 * w()) };
}
function imBlock(plan: Umgebungsplan, x: number, z: number, d: number) {
  return plan.bloecke.some(([a,b,,breit]) => Math.hypot(a-x,b-z) < .46 * (breit + d));
}
export function wehrsteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, _tiefe: (x: number, z: number) => number): SaumInstanz[] {
  const w = mulberry(178_800), { zahl, von, bis, potenz, baenke, mittel, mittlere, gruppe, jeBlock } = plan.steine;
  const aus = plan.bloecke.map(([x,z,,d]) => geschiebe(x,z,hoehe(x,z),d,w));
  // Talbild, Öffnungen und Vordergrund. Erst die schweren Blöcke,
  // dann füllt das kleinere Korn deren Zwischenräume (Maße in m).
  // Aus der Talansicht übertragene Blöcke. Das kleinere Geschiebe
  // liegt am Rand der Auflageellipse, bevorzugt in deren Strömungsschatten.
  for (const block of aus.slice()) {
    for (let i=0, n=0; n<jeBlock && i<24; i++) {
      const d = korn(w(),...gruppe,potenz), winkel = Math.PI*(w()-.5);
      const a = winkel+block.winkel;
      const r = .5/Math.hypot(Math.cos(a)/block.breite,Math.sin(a)/block.tiefe)+d*.5;
      const x = block.x+r*Math.cos(winkel), z = block.z+r*Math.sin(winkel);
      if (kiesanteil(plan,x,z)<.5 || aus.some(s=>s!==block && Math.hypot(s.x-x,s.z-z)<.48*(s.breite+d))) continue;
      aus.push(geschiebe(x,z,hoehe(x,z),d,w)); n++;
    }
  }
  const grenze = aus.length+mittlere;
  for (let i=0; aus.length<zahl && i<zahl*16; i++) {
    const [x0,z0,x1,z1] = baenke[i%baenke.length]!;
    const fein = aus.length>=grenze;
    // Große Körner zuerst. Eine verworfene Lage darf die Größenverteilung
    // nicht zugunsten der kleinsten Steine verschieben.
    const d = fein ? korn(w(),von,bis,potenz) : korn((grenze-aus.length-.5)/mittlere,...mittel,potenz);
    // Ein Teil des feinen Geschiebes läuft mit der Strömung aus den Bänken aus.
    const x = x0+w()*(x1-x0)+(fein && i%10===0 ? 8 : 0), z = z0+w()*(z1-z0);
    if (kiesanteil(plan,x,z)<.5 || aus.some(s => Math.abs(x-s.x)<d+s.breite && Math.hypot(x-s.x,z-s.z)<.44*(s.breite+d))) continue;
    aus.push(geschiebe(x,z,hoehe(x,z),d,w));
  }
  return aus;
}

/** Nur Kuppen, die bei der vorgegebenen Korngröße aus dem Bach ragen.
 * Tiefe Rinnen bleiben offen. Größere Blöcke stehen im gemeinsamen Plan. */
export function wassersteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, tiefe: (x: number, z: number) => number, achse: number, felder: readonly number[]): SaumInstanz[] {
  const w = mulberry(178_801), aus: SaumInstanz[] = [], { zahl, ueber } = plan.wassersteine;
  const arme = [Math.min(...felder), Math.max(...felder)];
  for (let i = 0; i < zahl * 100 && aus.length < zahl; i++) {
    const x = achse + 1.7 + 12 * w(), m = arme[i % 2]!;
    const z = m + (w() - .5) * 5.4 - (m > 858 ? .42 * (x - achse - 1) : 0);
    const d = korn(w(), .15, .25, plan.steine.potenz);
    const t = tiefe(x,z);
    if (t <= 0 || t >= d*.34 || kiesanteil(plan,x,z) < .1 || imBlock(plan,x,z,d)) continue;
    if (aus.some(s => Math.hypot(s.x-x,s.z-z) < .48*(s.breite+d))) continue;
    const g = hoehe(x,z), s = geschiebe(x,z,g,d,w), rest = s.y+s.hoehe-g-t;
    if (rest > 0 && rest < ueber) aus.push(s);
  }
  return aus;
}
/**
 * Geröll auf der Sohle und an der Böschung in den Feldern. Vor dem Bruch liegt es unter dem Stau, danach bricht es die Stufe zwischen Seegrund und Bach. Am steilen Hang liegt es dicht und steckt tiefer,
 * auf dem Weg durch die Feldmitte bleibt es klein. Eigener Würfel; `achse`: x der Mauer, `weite`: lichte Weite.
 */
export function feldsteine(plan: Umgebungsplan, hoehe: (x: number, z: number) => number, achse: number, felder: readonly number[], weite: number): SaumInstanz[] {
  const w = mulberry(178_802), { zahl, von, bis } = plan.feldsteine;
  return felder.flatMap(m => { const aus: SaumInstanz[] = [];
    for (let i = 0; i < zahl * 30 && aus.length < zahl; i++) {
      const ab = -3.4 + 5 * w(), q = (w() * 2 - 1) * (weite / 2 - .12), los = w(), x = achse + ab, z = m + q, y = hoehe(x, z), hang = Math.min(1.6, Math.hypot(hoehe(x + .3, z) - hoehe(x - .3, z), hoehe(x, z + .3) - hoehe(x, z - .3)) / .6), breite = von + (bis - von) * w() ** 2.4, hoch = breite * (.40 + .11 * w()), winkel = 2 * Math.PI * w(), schmal = .6 + .35 * w();
      if (los > .22 + .6 * hang || breite > .34 && Math.abs(q) < .9 + breite / 2 || Math.abs(q) + breite / 2 > weite / 2 || aus.some(s => Math.hypot(s.x - x, s.z - z) < .4 * (s.breite + breite))) continue;
      aus.push({ art: 0, x, y: y - hoch * (2 + Math.min(1, hang)) / 6, z, winkel, breite, hoehe: hoch, tiefe: breite * schmal });
    } return aus; });
}
/** Bestand am Wehr: ohne die Bäume vor dem Bauwerk und ohne Büsche im Kies, dazu Blöcke und Treibholz. Reihenfolge und Lage aller übrigen bleiben. */
export function wehrbestand(plan: Umgebungsplan, props: readonly PropInstanz[], hoehe: (x: number, z: number) => number): PropInstanz[] {
  const weg = (p: PropInstanz) => { const [x, , z] = p.position;
    if (p.art === 'nadelbaum' || p.art === 'laubbaum') return plan.lichten.some(([a, b]) => Math.hypot(x - a, z - b) < .3);
    return p.art !== 'totholz' && kiesanteil(plan, x, z) > .4; };
  const aus = props.filter(p => !weg(p));
  // Scanblöcke und Trittfläche lesen dieselben Lagen aus steinlagen.
  for (const [x, z, variante, drehung, skalierung] of plan.holz) aus.push({ art: 'totholz', variante, skalierung, drehung, position: [x, hoehe(x, z), z] });
  return aus;
}

/** D1847. Die 22 großen Auflager bleiben. Im restlichen Korn bekommen
 * die Nachbarn am Fuß, im Feld und am Ufer die wirkliche Scanform. */
export function steinlagen(plan: Umgebungsplan, boden: (x:number,z:number)=>number, tiefe: (x:number,z:number)=>number,
  achse: number, felder: readonly number[], weite: number, pfeiler: number) {
  const kies = wehrsteine(plan,boden,tiefe), bach = wassersteine(plan,boden,tiefe,achse,felder);
  const feld = feldsteine(plan,boden,achse,felder,weite);
  const [von,bis] = plan.steine.scangroesse;
  const gross = kies.filter(s=>s.breite>=.30);
  const groesster = Math.max(...gross.map(s=>s.breite));
  const klein = [...kies,...bach,...feld].filter(s=>s.breite>=.10 && s.breite<.30);
  const orte = [...plan.bloecke.map(([x,z])=>[x,z] as const),...felder.flatMap(z=>
    [z-weite/2,z+weite/2].flatMap(q=>[[achse+2.6,q],[achse-.5,q]] as const))];
  const nachbarn: SaumInstanz[] = [];
  // An jedem Pfeiler überlagern drei Steine die untere Mörtelkante.
  const koepfe = new Set(felder.flatMap(z=>[z-(weite+pfeiler)/2,z+(weite+pfeiler)/2].map(m=>Math.round(m*100)/100)));
  for (const z of koepfe) for (const [versatz,d] of [[-.42,.23],[.06,.29],[.37,.19]] as const) {
    const x = achse+2.5+.32*d, q = z+versatz;
    nachbarn.push(geschiebe(x,q,boden(x,q),d,mulberry(Math.round(q*100))));
  }
  for (let i=0;nachbarn.length<plan.steine.nachbarn && klein.length;i++) {
    const [x,z] = orte[i%orte.length]!;
    const ab = (s: SaumInstanz)=>Math.hypot(s.x-x,s.z-z);
    let j=0;
    for (let k=1;k<klein.length;k++) if (ab(klein[k]!)<ab(klein[j]!)) j=k;
    nachbarn.push(klein.splice(j,1)[0]!);
  }
  // Die Fundorte und Auflager bleiben. Breiten innerhalb der beiden
  // Detailstufen auf die Korngrößen des Talbildes umlegen.
  return [...gross,...nachbarn].map(s=>{
    const d = s.breite>=.30 ? .30+(s.breite-.30)*(bis-.30)/(groesster-.30)
      : von+(s.breite-.10)*(.30-von)/.20;
    const k = d/s.breite, y = boden(s.x,s.z);
    return {...s, breite:d, hoehe:s.hoehe*k, tiefe:s.tiefe*k, y:y+(s.y-y)*k};
  });
}

/** D1847. In den Kiesbänken des Talbildes sitzen Gruppen an den großen
 * Steinen. Im Zwischenraum entstehen neue Gruppen um ein erstes Korn.
 * Der Schutt unter dem Geröll und die flachen Watstellen bleiben frei. */
export function rundsteine(plan: Umgebungsplan, boden: (x:number,z:number)=>number,
  tiefe: (x:number,z:number)=>number, lager: readonly SaumInstanz[]) {
  const {zahl,breite,grob,grobzahl,saat,ufer} = plan.steine.rundsteine, w = mulberry(saat);
  const aus: SaumInstanz[] = [], raster = new Map<number,SaumInstanz[]>();
  const ort = (x:number,z:number)=>Math.floor(x*2)+1024*Math.floor(z*2);
  function eintragen(s:SaumInstanz) {
    const k=ort(s.x,s.z);
    if (!raster.has(k)) raster.set(k,[]);
    raster.get(k)!.push(s);
  }
  lager.forEach(eintragen);
  const anker = lager.filter(s=>s.breite>=.30);
  function belegt(x:number,z:number,d:number) {
    const k=ort(x,z);
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const nah = raster.get(k+i+1024*j);
      if (nah?.some(s=>(s.x-x)**2+(s.z-z)**2 < (.46*(s.breite+d))**2)) return true;
    }
    return false;
  }
  for (let i=0;i<zahl*32 && aus.length<zahl;i++) {
    // Erst die größeren Gerölle absetzen, Feinkies in die Zwickel.
    // Auf engem Raum würde die Kollisionsprüfung sonst die Größen sortieren.
    const [von,bis] = aus.length<grobzahl ? grob : breite;
    const d = von+(bis-von)*w(), a = anker[Math.floor(w()*anker.length)]!;
    const winkel = w()*Math.PI*2, r = (a.breite+d)*.5;
    const [x0,z0,x1,z1] = ufer[i%ufer.length]!;
    const neu = i%5===0;
    const x = neu ? x0+w()*(x1-x0) : a.x+Math.cos(winkel)*r;
    const z = neu ? z0+w()*(z1-z0) : a.z+Math.sin(winkel)*r;
    if (!ufer.some(([l,u,h,v])=>x>=l && x<=h && z>=u && z<=v) || belegt(x,z,d)
        || kiesanteil(plan,x,z)<.5 || tiefe(x,z)>d*.30) continue;
    const y = boden(x,z), s = geschiebe(x,z,y,d,w);
    s.y = y-s.hoehe/3;
    eintragen(s); aus.push(s); anker.push(s);
  }
  return aus;
}

/** Wasserstand bis zum niedrigsten offenen Abfluss. Am Rand läuft
 * Wasser frei ab. Zwei Laufrichtungen propagieren auch um Kiesrücken
 * herum. Die Öffnungen entwässern in das Bett, nicht unter den Damm. */
export function senkentiefen(grund: Float32Array, b: number) {
  const h = grund.length/b, pegel = grund.slice();
  for (let z=1;z<h-1;z++) pegel.fill(Infinity,z*b+1,z*b+b-1);
  let weiter = true;
  while (weiter) {
    weiter = false;
    for (const d of [1,-1]) for (let z=d>0 ? 1 : h-2;z>0 && z<h-1;z+=d) {
      for (let x=d>0 ? 1 : b-2;x>0 && x<b-1;x+=d) {
        const i = z*b+x;
        const stand = Math.max(grund[i]!,Math.min(pegel[i-1]!,pegel[i+1]!,pegel[i-b]!,pegel[i+b]!));
        if (stand<pegel[i]!) { pegel[i]=stand; weiter=true; }
      }
    }
  }
  return pegel.map((y,i)=>y-grund[i]!);
}
