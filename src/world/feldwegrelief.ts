/** Eingetretene Fahrgasse in losem Boden. Alle Längen beziehen sich auf Weltmeter. */
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import type { Feinrelief, HoehenFeld } from './lod.js';

const LOCKER = new Set(['ground','dirt','unpaved','mud','grass','gravel','fine_gravel','compacted']);
const KIES = new Set(['gravel','fine_gravel','compacted']);
type Weg = Weltdaten['wege'][number];

export function istKiesfeldweg(weg: Weg): boolean {
  return KIES.has(weg.quelle?.oberflaeche ?? '');
}

export function istLoserFeldweg(weg: Weg, ausgebaut?: ReadonlySet<number>): boolean {
  const quelle = weg.quelle;
  return weg.art === 'track' && (!quelle || !ausgebaut?.has(quelle.osmId))
    && (!quelle?.oberflaeche || LOCKER.has(quelle.oberflaeche));
}

export function feldwegSpurversatz(x: number, z: number): number {
  return .09 * Math.sin(x*.43 + z*.22) + .065 * Math.sin(z*.71 - x*.18);
}
export const FELDWEG_SPURVERSATZ_GLSL = '(.09*sin(ort.x*.43+ort.y*.22)+.065*sin(ort.y*.71-ort.x*.18))';

/** Letzte 32 m zwischen Kachelentscheidungen und ein Kameraabstand von mehreren
 * Metern sind berücksichtigt: vor 90 m Entfernung ist die Rinne bereits ausgelaufen. */
export const FELDWEG_FERNE_GLSL = `transformed.y -= aFeldwegHub*.001
  * smoothstep(25.0, 50.0, distance(cameraPosition.xz,(modelMatrix*vec4(transformed,1.0)).xz));`;

function weich(t: number): number {
  t = Math.max(0, Math.min(1, t));
  return t*t*(3-2*t);
}

interface Teil {
  x: number; z: number; tx: number; tz: number; laenge: number; halb: number; erde: number;
}
interface Rechteck { x0:number; z0:number; x1:number; z1:number }
interface Zelle { wege: Teil[]; sperren: Teil[]; gebaeude?: Rechteck[]; amSee?: boolean }
const ZELLE = 12;
const kennung = (ix: number, iz: number) => ix*1048576 + iz;

/** Abstand zum endlichen Liniensegment. Links-/Rechtsversatz wird erst für den nächsten Weg ausgewertet. */
function abstand(teil: Teil, x: number, z: number): number {
  const u = x-teil.x, v = z-teil.z;
  const station = Math.max(0, Math.min(teil.laenge, u*teil.tx + v*teil.tz));
  const dx = u-station*teil.tx, dz = v-station*teil.tz;
  return dx*dx+dz*dz;
}

export function baueFeldwegrelief(welt: Weltdaten, feld: Pick<HoehenFeld,'breiteMeter'|'tiefeMeter'|'biom'|'teiche'|'wasserTiefe'>, ausgebaut?: ReadonlySet<number>, moor = false): Feinrelief {
  const zellen = new Map<number,Zelle>();
  const [sued,west,nord,ost] = welt.bbox;
  const ort = ([lat,lon]: readonly number[]) => [((lon-west)/(ost-west)-.5)*feld.breiteMeter, ((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter];
  function eintragen(punkte: number[][], halb: number, festigkeit: number, sperre: boolean) {
    const radius = halb + (sperre ? 1.6 : 1.1);
    for (let i=1; i<punkte.length; i++) {
      const [x,z] = punkte[i-1], dx=punkte[i][0]-x, dz=punkte[i][1]-z;
      const laenge = Math.hypot(dx,dz);
      if (!laenge) continue;
      // Feuchter Torf sackt stärker und breiter als ein trockener Kiesrücken.
      // Bei unerfasster Unterlage beschreibt das lokale Biom eine Spielannahme.
      const biom = moor && !sperre ? feld.biom(x+dx*.5,z+dz*.5) : undefined;
      const erde = festigkeit * (biom === 'moor' ? 1.18 : biom === 'fels' ? .64 : 1);
      const teil = { x,z,tx:dx/laenge,tz:dz/laenge,laenge,halb,erde };
      for (let ix=Math.floor((Math.min(x,x+dx)-radius)/ZELLE); ix<=Math.floor((Math.max(x,x+dx)+radius)/ZELLE); ix++)
        for (let iz=Math.floor((Math.min(z,z+dz)-radius)/ZELLE); iz<=Math.floor((Math.max(z,z+dz)+radius)/ZELLE); iz++) {
          const key = kennung(ix,iz);
          let zelle = zellen.get(key);
          if ((!zelle && sperre) || abstand(teil,(ix+.5)*ZELLE,(iz+.5)*ZELLE)>(radius+.71*ZELLE)**2) continue;
          if (!zelle) { zelle={ wege:[], sperren:[] }; zellen.set(key,zelle); }
          (sperre ? zelle.sperren : zelle.wege).push(teil);
        }
    }
  }
  for (const weg of welt.wege) if (istLoserFeldweg(weg,ausgebaut))
    eintragen(weg.punkte.map(ort),fahrbahnbreite(weg)/2,istKiesfeldweg(weg) ? .48 : 1,false);
  for (const weg of welt.wege) if (!istLoserFeldweg(weg,ausgebaut))
    eintragen(weg.punkte.map(ort),fahrbahnbreite(weg)/2,0,true);
  for (const wasser of welt.linien) eintragen(wasser.punkte.map(ort),wasser.breite/2+.6,0,true);

  // Geschützte Eintritte, Schwellen und Wasserflächen werden nur in bereits
  // belegten Wegzellen vermerkt. Am Zugang klingt der Abtrag über 1,5 m aus.
  function schuetze(ring: readonly (readonly number[])[], gebaeude: boolean) {
    if (!ring.length) return;
    const xs=ring.map(p=>p[0]), zs=ring.map(p=>p[1]), abstand=gebaeude ? 3.2 : .8;
    const r={ x0:Math.min(...xs), x1:Math.max(...xs), z0:Math.min(...zs), z1:Math.max(...zs) };
    for(let ix=Math.floor((r.x0-abstand)/ZELLE);ix<=Math.floor((r.x1+abstand)/ZELLE);ix++)
      for(let iz=Math.floor((r.z0-abstand)/ZELLE);iz<=Math.floor((r.z1+abstand)/ZELLE);iz++) {
        const zelle=zellen.get(kennung(ix,iz));
        if (!zelle) continue;
        if (gebaeude) (zelle.gebaeude ??= []).push(r);
        else zelle.amSee=true;
      }
  }
  for(const haus of welt.gebaeude) schuetze(haus.punkte.map(ort),true);
  for(const teich of feld.teiche) {
    schuetze(teich.punkte,false);
    if (teich.punkte.length>2) eintragen([...teich.punkte,teich.punkte[0]],.5,0,true);
  }
  return {
    umfasst(x,z,rand) {
      // Das Terrain fragt nacheinander nach der Kachel und der einzelnen 2-m-Zelle.
      for (let ix=Math.floor((x-rand)/ZELLE); ix<=Math.floor((x+rand)/ZELLE); ix++)
        for (let iz=Math.floor((z-rand)/ZELLE); iz<=Math.floor((z+rand)/ZELLE); iz++) {
          const zelle=zellen.get(kennung(ix,iz));
          if (zelle?.wege.some(w=>abstand(w,x,z)<(w.halb+.85+rand)**2)) return true;
        }
      return false;
    },
    versatz(x,z) {
      const zelle=zellen.get(kennung(Math.floor(x/ZELLE),Math.floor(z/ZELLE)));
      if (!zelle) return 0;
      let naechster: Teil | undefined, kleinster=Infinity;
      for (const w of zelle.wege) {
        const d=abstand(w,x,z);
        if (d<kleinster && d<(w.halb+.85)**2) { kleinster=d; naechster=w; }
      }
      if (!naechster) return 0;
      const w=naechster, dist=Math.sqrt(kleinster);
      let anteil=weich((w.halb+.85-dist)/1.05);
      for (const sperre of zelle.sperren) {
        anteil=Math.min(anteil,weich((Math.sqrt(abstand(sperre,x,z))-sperre.halb-.2)/1.35));
        if (!anteil) return 0;
      }
      if (zelle.amSee && feld.wasserTiefe(x,z)>0) return 0;
      if (zelle.gebaeude) for (const haus of zelle.gebaeude) {
        const distanz = Math.hypot(Math.max(haus.x0-x,0,x-haus.x1),Math.max(haus.z0-z,0,z-haus.z1));
        anteil=Math.min(anteil,weich((distanz-1.6)/1.5));
        if (!anteil) return 0;
      }
      const u=x-w.x,v=z-w.z;
      const station=u*w.tx+v*w.tz;
      // Eine am Linienende abgeschnittene Kornspur geht in die Wiese über.
      anteil *= weich(1-Math.max(0,-station,station-w.laenge)/1.25);
      const quer=v*w.tx-u*w.tz+feldwegSpurversatz(x,z);
      const rad=Math.min(.73,.52*w.halb);
      const mulde=.5+.5*Math.sin(x*.29-z*.38+1.4*Math.sin(x*.11+z*.13));
      const seite=quer<0 ? -1 : 1;
      // In einer alten Gasse läuft der Reifenboden flach aus. Erdreich vom
      // Hang, Laub und Grasnarben haben eine Radseite stellenweise wieder gefüllt.
      const abfluss = .5+.5*Math.sin(x*.17+z*.24 + 1.65*Math.sin(x*.13-z*.16) + seite*1.52);
      const freilage = .5+.5*Math.sin(x*.23+z*.17+1.35*Math.sin(x*.08-z*.19));
      const freigelegt = .16+.84*weich((freilage-.14)/.69);
      const erhalt = freigelegt*weich((abfluss-.19)/.71);
      const flanke = (Math.abs(quer)-rad)/(.52+.20*(1-erhalt));
      const rinne = 1/(1+flanke*flanke)**2;
      const ruecken = 1-weich(Math.abs(quer)/Math.max(.22,rad*1.04));
      const bank = 1-weich(Math.abs(Math.abs(quer)-rad-.62)/.73);
      const buckel = .028*Math.sin(x*.61-z*.35+1.4*Math.sin(z*.27));
      const abtrag = (.019+(.105+.12*mulde)*erhalt)*rinne;
      return anteil*w.erde*(buckel-.022-.052*mulde-abtrag
        +(.014+.035*(1-mulde))*freigelegt*ruecken+.017*bank);
    },
  };
}
