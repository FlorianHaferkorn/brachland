/** D1635. Ungemähte Teilfläche am Werkstatthof. Alle Maße in m,
 * Abstände und Bewuchsstärken sind Setzungen für die Darstellung. */
import dorf from '../../content/dorfheute.json';
import { AKTIVE_REGION } from '../spiel/region.js';
import { DORFHEUTE_AN, dorfmessAus } from './dorfheute.js';
import { BERGWIESE_AN, GRASFERN_AN, GRASFLUSS_AN } from './echt.js';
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

/** Dieselbe Nutzungsgrenze für Erdboden, niedrige Horste und Blüten. */
export function dorfwiesenAnteil(x: number, z: number): number {
  const hof = hofflaeche(x,z);
  return hof ? hof * weich(torwegrand(x,z) / saumbreiteM) : blockanteil(x,z);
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

// Schon bei 12 m tragen die vorhandenen Wiesenringe die Narbe allein.
// Die kurzen Halme der Ringe behalten ihren bisherigen Übergang zum
// hohen Bestand. Sonst schießt dieser beim Netzwechsel auf 50 cm hoch.
const scan = dorf.muster.wiese.scan;
export const SCAN_AUSLAUF = scan.auslaufM;
const kartenAuslauf = GRASFLUSS_AN || GRASFERN_AN ? [15,21] : [14,17];
export const HOFNARBE_GLSL = DORFWIESE_AN ? `
  float narbeHof = werkstatt * (1. - smoothstep(${kartenAuslauf.map(n=>n.toFixed(2)).join(',')}, distance(vec3(ort.x,boden.r,ort.y), cameraPosition)));
  if (narbeHof > 0.) {
    // Schlanke grüne Triebe zwischen den Scans. Die alten breiten,
    // niedrig gezogenen Karten lagen wie Stängel auf dem Boden.
    float kurz = mix(${dorf.muster.wiese.kurzhalmM.join(',')}, .34*h4 + .66*h5);
    hoehe = mix(hoehe, kurz * da * freiesUfer, narbeHof);
    breite = mix(breite, kurz * (.40 + .12*h2) * da * freiesUfer, narbeHof);
  }` : '';

/** Getrennte Raster für die geschlossene Narbe und die Artengruppen.
 * Der Standort prüft auch die Zwischenräume unter einer Rosette.
 * Gestaffelte Reihen mit leichtem Versatz, alle Maße in m. */
export function scanwiese(ort: Krautstandort, zellen = hofnarbe(ort)) {
  const w = mulberry(dorf.muster.saat + 11);
  const bestand: { x:number; y:number; z:number; art:Scanart; hoch:boolean; mass:number;
    dreh:number; neigung:number; hoehe:number; stroh:number }[] = [];
  function pflanze(x:number,z:number,art:Scanart,hoch=false) {
    const mass = scan.mass[0] + w() * (scan.mass[1]-scan.mass[0]);
    const gras = art==='bermuda' || art==='mittel1' || art==='mittel2';
    const [von,bis] = hoch ? scan.horstM : gras ? dorf.muster.wiese.kurzhalmM : scan.krautM;
    const hoehe = art==='loewenzahn' ? .04*mass :
      hoch || !gras ? von + (bis-von)*w() :
      Math.max(von+.012, Math.min(bis-.006,(.085+.018*w()) * mass));
    const stroh = gras ? .27*w() + .63*lagergras(x,z,1)*w() : .05*w();
    bestand.push({x,y:ort.hoehe(x,z),z,art,hoch,mass,hoehe,stroh,
      dreh:w()*Math.PI*2,neigung:(w()-.5)*(gras?.30:.12)});
  }
  const r = scan.rasterM, nx = Math.ceil(radienM[0]/r), nz = Math.ceil(radienM[1]/r);
  for (let i=-nx;i<nx;i++) for (let j=-nz;j<nz;j++) {
    const x=mitte[0]+(i+.25+.5*(j&1)+.46*(w()-.5))*r;
    const z=mitte[1]+(j+.5+.46*(w()-.5))*r;
    const anteil=dorfwiesenAnteil(x,z);
    if (!anteil || w()>=anteil*dorfsaum(ort.wandabstand(x,z),.5) ||
        ort.biom(x,z)!=='siedlung' || ort.belegt(x,z)) continue;
    const los=w();
    pflanze(x,z,los<.045?'mittel1':los<.09?'mittel2':'bermuda');
  }
  for(const {x,z,art} of zellen) {
    if (art==='hochgras') pflanze(x,z,w()<.5?'mittel1':'mittel2',true);
    else if (art!=='kurzgras' && art!=='kies' && art!=='falllaub') pflanze(x,z,art);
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
