/** D1635. Ungemähte Teilfläche am Werkstatthof. Alle Maße in m,
 * Abstände und Bewuchsstärken sind Setzungen für die Darstellung. */
import dorf from '../../content/dorfheute.json';
import { AKTIVE_REGION } from '../spiel/region.js';
import { DORFHEUTE_AN, DORF_GRAS, dorfmessAus } from './dorfheute.js';
import { BERGWIESE_AN } from './echt.js';
import type { Krautstandort } from './hofkraut.js';
import { mulberry, wertrauschen } from './wandschaden.js';
import { WINDRICHTUNG, WIESENARTEN, wuchszug, type Wiesenart } from './bergwiese.js';

export const DORFWIESE_AN = DORFHEUTE_AN && !dorfmessAus('gras') && BERGWIESE_AN && AKTIVE_REGION === 'oental';
const { mitte, radienM, halmM, torweg, saumbreiteM } = dorf.muster.wiese;
const klemme = (t: number) => Math.min(1, Math.max(0, t));
function weich(t: number) {
  const u = klemme(t);
  return u * u * (3 - 2 * u);
}

const saum = dorf.muster.blocksaum;
const saumradius = Math.max(...saum.radienM);
const winkel = saum.winkelGrad * Math.PI / 180;
const c = Math.cos(winkel), s = Math.sin(winkel);

/** Auslauf des ungemähten Streifens längs der Südwestwand. Die genaue
 * Kante liefern Hausplanum und Wegetest, auch am Rücksprung der Balkone. */
export function blockanteil(x: number, z: number) {
  const dx = x - saum.mitte[0], dz = z - saum.mitte[1];
  if (Math.abs(dx) > saumradius || Math.abs(dz) > saumradius) return 0;
  const u = (dx * c + dz * s) / saum.radienM[0], v = (dz * c - dx * s) / saum.radienM[1];
  return weich((1 - u*u - v*v) / .56);
}

/** Der viel betretene Torvorplatz verjüngt sich zum Fußpfad. */
export function torwegrand(x: number, z: number): number {
  let rand = Infinity;
  for (let i = 1; i < torweg.length; i++) {
    const [a, b] = torweg[i - 1], dx = torweg[i][0] - a, dz = torweg[i][1] - b;
    const t = klemme(((x - a) * dx + (z - b) * dz) / Math.max(.001, dx * dx + dz * dz));
    const breite = .63 + (i === 1 ? .85 * (1 - t) : 0);
    rand = Math.min(rand, Math.hypot(x - a - t * dx, z - b - t * dz) - breite);
  }
  return rand;
}

export function hofflaeche(x: number, z: number): number {
  const r2 = ((x - mitte[0]) / radienM[0]) ** 2 + ((z - mitte[1]) / radienM[1]) ** 2;
  return weich((1 - r2) / .56);
}

// Außerhalb dieses Rechtecks liegt der Torweg weiter weg als sein Saum und zählt voll mit 1 (D1806).
// 1,49 m ist etwas mehr als die größte halbe Breite in `torwegrand`.
const wegRahmen = [0, 1].map(k => [Math.min(...torweg.map(p => p[k])) - saumbreiteM - 1.49, Math.max(...torweg.map(p => p[k])) + saumbreiteM + 1.49]);

/** Dieselbe Nutzungsgrenze für Erdboden, niedrige Horste und Blüten. */
export function dorfwiesenAnteil(x: number, z: number): number {
  const hof = hofflaeche(x,z);
  if (!hof) return blockanteil(x,z);
  if (x < wegRahmen[0][0] || x > wegRahmen[0][1] || z < wegRahmen[1][0] || z > wegRahmen[1][1]) return hof;
  return hof * weich(torwegrand(x,z) / saumbreiteM);
}

export const NARBENARTEN = ['kies','falllaub'] as const;
export const KRAEUTER = ['scharbock','loewenzahn','sauerampfer','kraut'] as const;
export const SCANARTEN = ['bermuda','mittel1','mittel2',...KRAEUTER] as const;
export type Scanart = typeof SCANARTEN[number];
type Zelle = Narbenart | typeof KRAEUTER[number] | 'kurzgras' | 'hochgras';
export type Narbenart = typeof NARBENARTEN[number];

/** Eine Mischungsprobe ist eine bewachsene Zelle, kein Einzelblatt.
 * Vorgezogene Rosetten und die niedrigen Gräser teilen sich die Fläche.
 * An der Trittspur kommt statt einer Wurzel gelegentlich Streu zu liegen. */
export function hofnarbe(ort: Krautstandort) {
  const { narbenrasterM: schritt, anteile: [gras,kraut] } = dorf.muster.wiese;
  const w = mulberry(dorf.muster.saat + 1635);
  const bestand: { x:number; y:number; z:number; dreh:number; art:Zelle; mass:number }[] = [];
  const nx = Math.ceil(radienM[0]/schritt), nz = Math.ceil(radienM[1]/schritt);
  for (let i=-nx; i<nx; i++) for (let j=-nz; j<nz; j++) {
    const x = mitte[0] + (i+w())*schritt, z = mitte[1] + (j+w())*schritt;
    const los = w(), wahl = w(), artlos = w(), dreh = w()*Math.PI*2, mass = .83+.17*w();
    const anteil = dorfwiesenAnteil(x,z);
    if (!anteil || ort.biom(x,z)!=='siedlung' || ort.belegt(x,z)) continue;
    const frei = dorfsaum(ort.wandabstand(x,z), .5);
    if (!frei) continue;
    let art: Zelle;
    if (los >= anteil*frei) {
      if (torwegrand(x,z) > saumbreiteM || artlos > .42) continue;
      art = wahl < .6 ? 'kies' : 'falllaub';
    } else {
      // Kleine Herden je Art, mit zufälliger Einmischung an ihren Rändern.
      const gruppe = wertrauschen(x*.83,z*.83,1635);
      art = wahl < gras ? 'kurzgras' : wahl >= gras+kraut ? 'hochgras' :
        KRAEUTER[Math.min(3,Math.floor(4*weich((gruppe-.12)*1.12 + (artlos-.5)*.24)))];
    }
    bestand.push({ x,y:ort.hoehe(x,z),z,dreh,art,mass });
  }
  return bestand;
}

export const dorfhalm = (zug: number) => halmM[0] + (halmM[1] - halmM[0]) * zug;

/** Kleine Horste unterbrechen den breiten Wuchszug der Bergwiese. */
export function dorfwiesenzug(x: number, z: number, zug: number) {
  const horst = wertrauschen(.82 * x, .82 * z, dorf.muster.saat);
  return weich((.46 * zug + .54 * horst - .24) / .52);
}

/** Vorjähriges Lagergras in Hauptwindrichtung. Setzung für den offenen Hof
 * vor 1684, längs 5 m und quer 1,25 m. Die Streifen steuern Wuchs und
 * Strohanteil. Ob Licht darauf fällt, entscheidet die Schattenkarte. */
export function lagergras(x: number, z: number, anteil: number) {
  const dx = x - mitte[0], dz = z - mitte[1];
  if (!anteil || Math.abs(dx) >= radienM[0] || Math.abs(dz) >= radienM[1]) return 0;
  const [u,v] = WINDRICHTUNG;
  const lager = wertrauschen((u*dx + v*dz)/5, (u*dz - v*dx)/1.25, dorf.muster.saat + 1);
  return anteil * weich((lager - .39) / .37);
}

/** Unmittelbar am Haus bleibt die Traufe trocken. An der Tropflinie
 * stehen zwischen trockenen Büscheln schon hohe Halme. Setzung in m. */
export function dorfsaum(wand: number, zug: number) {
  return weich((wand - .15) / (1.55 - .58 * zug));
}

/** Gleiche Außengrenze für die Karten der Bergwiese. Der Standort im
 * 1-m-Feld entscheidet weiterhin, ob überhaupt ein Halm wachsen darf. */
export const DORFWIESEN_RAND_GLSL = DORFWIESE_AN ? `
  vec2 hofOrt = (ort - vec2(${mitte.join(',')})) / vec2(${radienM.join(',')});
  vec2 zumBlock = ort - vec2(${saum.mitte.join(',')});
  vec2 blockOrt = mat2(${c}, ${-s}, ${s}, ${c}) * zumBlock / vec2(${saum.radienM.join(',')});
  float werkstatt = 1. - smoothstep(.44, 1., dot(hofOrt, hofOrt));
  vDorfwiese = max(werkstatt, 1. - smoothstep(.44, 1., dot(blockOrt, blockOrt)));` : '';

// Erst im Auslauf des räumlichen Rasens übernehmen die Graskarten.
// Der Übergang zu den hohen Horsten dahinter bleibt unabhängig davon.
const scan = dorf.muster.wiese.scan;
export const SCAN_AUSLAUF = scan.auslaufM;
const rasenEnde = dorf.muster.wiese.rasen.wechselM[2];
const tempoEnde = dorf.muster.wiese.rasen.wechselTempoM[2];
// Die alten Graskarten weichen erst dort, wo die wandernde Schicht
// tatsächlich steht. Roter Kanal je 37-cm-Zelle im ortsfesten Ring.
export const RASENWECHSEL = { value:null as import('three').Texture|null };
export const HOFNARBE_GLSL = DORFWIESE_AN ? `
  float hofDistanz = distance(vec3(ort.x,boden.r,ort.y), cameraPosition);
  float dorfRasen = texture2D(uRasenwechsel, fract(ort / (${dorf.muster.wiese.rasen.rasterM} * 256.))).r;
  float narbeHof = ${DORF_GRAS ? 'werkstatt' : 'max(werkstatt, dorfRasen)'} * (1. - smoothstep(${rasenEnde.map(n=>n.toFixed(2)).join(',')}, hofDistanz));${DORF_GRAS ? `
  narbeHof = max(narbeHof, dorfRasen * (1. - smoothstep(${tempoEnde.map(n=>n.toFixed(2)).join(',')}, hofDistanz)));` : ''}
  if (narbeHof > 0.) {
    // Vor Wind und Atlasprobe aussteigen. Im Übergang wächst nur die
    // projizierte Breite der Ersatzkarten, die Standhöhe bleibt erhalten.
    float frei = 1. - narbeHof;
    if (frei <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float kurz = mix(${dorf.muster.wiese.kurzhalmM.join(',')}, .34*h4 + .66*h5);
    hoehe = mix(hoehe, kurz * da * freiesUfer, narbeHof);
    breite = mix(breite, kurz * (.40 + .12*h2) * da * freiesUfer, narbeHof) * frei;
  }` : '';

/** Bodenfeuchte und Trittlücken als Setzung auf drei ortsfesten Skalen.
 * Eigene Saat für die Höhe, damit sich auch im dichten Bestand Horste abheben. */
export function rasenwuchs(x:number,z:number) {
  const [a,b,c] = dorf.muster.wiese.wuchsweitenM, saat = dorf.muster.saat;
  const zug = .32*wertrauschen(x/a,z/a,saat+96) + .38*wertrauschen(x/b,z/b,saat+97)
    + .30*wertrauschen(x/c,z/c,saat+98);
  // Trittlücken sind kleinräumiger als der Höhenzug.
  const bestand = .49*wertrauschen(x/a,z/a,saat+23) + .34*wertrauschen(x/b,z/b,saat+24)
    + .17*wertrauschen(x/c,z/c,saat+25);
  return { hoehe: weich((zug-.27)/.46), dichte: weich((bestand-.30)/.08) };
}

/** In offenen Stellen bleibt neben den Steinen des Torwegs kleiner
 * Kies sichtbar. Die Trittspur und die Saat der Kräuter bleiben erhalten. */
export function narbenstreu(bestand:ReturnType<typeof hofnarbe>,art:Narbenart) {
  const streu=bestand.filter(p=>p.art===art);
  if(art==='kies') for(const p of bestand) {
    if(p.art==='kurzgras' && torwegrand(p.x,p.z)>saumbreiteM && rasenwuchs(p.x,p.z).dichte<.15)
      streu.push({...p,art,mass:p.mass*.65});
  }
  return streu;
}

/** Rosetten in kleinen Herden. Die gescannten Hochgräser behalten ihre
 * eigene Saat. Für Klee und Dolden bleibt ein Teil der Krautdichte frei. */
export function scanwiese(ort: Krautstandort, zellen = hofnarbe(ort)) {
  const bestand: { x:number; y:number; z:number; art:Scanart; hoch:boolean; mass:number;
    dreh:number; neigung:number; hoehe:number; stroh:number }[] = [];
  const {rasen,narbenrasterM} = dorf.muster.wiese;
  const flaeche = zellen.filter(p=>p.art!=='kies' && p.art!=='falllaub').length*narbenrasterM**2;
  const herden = mulberry(dorf.muster.saat+14);
  const rosetten:{pflanze:typeof bestand[number]; los:number}[]=[];
  const kraut=mulberry(dorf.muster.saat+12);
  for(const {x,y,z,art} of zellen) {
    if (art==='kurzgras' || art==='kies' || art==='falllaub') continue;
    const hoch=art==='hochgras';
    const mass=scan.mass[0]+kraut()*(scan.mass[1]-scan.mass[0]);
    const [von,bis]=hoch ? scan.horstM : scan.krautM;
    const hoehe=art==='loewenzahn' ? .04*mass : von+(bis-von)*kraut();
    const stroh=hoch ? .27*kraut()+.63*lagergras(x,z,1)*kraut() : .05*kraut();
    const pflanze:typeof bestand[number] = {x,y,z,art:art==='hochgras' ? (kraut()<.5?'mittel1':'mittel2') : art,
      hoch,mass,hoehe,stroh,dreh:kraut()*Math.PI*2,neigung:(kraut()-.5)*(hoch?.30:.12)};
    if(hoch) bestand.push(pflanze);
    else rosetten.push({pflanze,los:herden()});
  }
  // Kleine Gruppen derselben Art erhalten, statt isolierte Blätter auszudünnen.
  rosetten.sort((a,b)=>a.los-b.los);
  const paareJeArt=Math.floor(flaeche*rasen.rosettenJeM2/(2*KRAEUTER.length));
  for(const art of KRAEUTER) {
    const gruppe=rosetten.filter(r=>r.pflanze.art===art).map(r=>r.pflanze);
    const auswahl=new Set<typeof bestand[number]>();
    for(const p of gruppe) {
      if(auswahl.size===2*paareJeArt) break;
      if(auswahl.has(p)) continue;
      const nachbar=gruppe.find(q=>q!==p && !auswahl.has(q) && (p.x-q.x)**2+(p.z-q.z)**2<.6**2);
      if(!nachbar) continue;
      auswahl.add(p);
      auswahl.add(nachbar);
    }
    bestand.push(...auswahl);
  }
  return bestand;
}

/** Die Dolde ist auf die beiden Wiesen am Hof und Block beschränkt. Die Artenwahl im übrigen Tal bleibt gleich. */
export const WIESENNETZE: readonly Wiesenart[] = DORFWIESE_AN ? [...WIESENARTEN, 'wildeMoehre'] : WIESENARTEN;
export const DORFWIESE = DORFWIESE_AN ? { anteil: dorfwiesenAnteil, zug: dorfwiesenzug, lagergras, radius: Math.max(saumradius,...radienM) } : undefined;

/** Von der Halle aus reicht der Bergwiesenbestand nur 34 m weit.
 * Überständer am Block bleiben deshalb ortsfest, auch ohne Fernring.
 * Die Nesseln nutzen die nährstoffreiche Tropflinie, der Rasen darunter
 * bleibt der dynamische Grasteppich. Keine spielwirksame Deckung. */
export function blockpflanzen(ort: Krautstandort, wegkante: (x:number,z:number)=>number) {
  const w = mulberry(dorf.muster.saat ^ dorf.muster.block);
  const pflanzen: { x:number; y:number; z:number; hoehe:number; drehung:number; art:number }[] = [];
  const schritt = saum.horstabstandM, n = Math.ceil(saumradius / schritt);
  for (let i=-n; i<n; i++) for (let j=-n; j<n; j++) {
    const x = saum.mitte[0] + (i+w())*schritt, z = saum.mitte[1] + (j+w())*schritt;
    const anteil = blockanteil(x,z);
    if (!anteil || ort.biom(x,z)!=='siedlung') continue;
    const wand = ort.wandabstand(x,z);
    if (wand < .22 || ort.belegt(x,z) || wegkante(x,z)<.65) continue;
    const zug = dorfwiesenzug(x,z,wuchszug(x,z));
    if (w() > anteil * (.46 + .52*zug)) continue;
    const herde = wertrauschen(x*.56,z*.56,747);
    const nessel = wand >= .42 && wand < saum.nesselBisM && herde > .52 && w() < .39;
    const [kurz,lang] = saum.halmM;
    const hoehe = nessel ? .60 + .55*w() : (kurz+(lang-kurz)*zug)*(.8+.37*w());
    pflanzen.push({x,y:ort.hoehe(x,z),z,hoehe,drehung:w()*2*Math.PI,
      art:nessel ? (w()<.5 ? 0 : 1) : 2});
  }
  return pflanzen;
}
