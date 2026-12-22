/** Örtlicher Talwandel am kartierten Absetzbecken. Höhen und Koordinaten in Spielmetern. */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { KACHEL, LOD_STUFEN, hoeheAufFlaeche, type HoehenFeld, type Kachel } from './lod.js';
import { imPolygon, type Weltdaten } from './osm.js';
import { randAbstand } from './wasserfeld.js';
import type { PropInstanz } from './props.js';
import { regionAusSuche } from '../spiel/region.js';

type Punkt = readonly [x: number, z: number];
type Eckpunkt = readonly [x: number, y: number, z: number];
type Uferkante = readonly [Punkt, Punkt];

const SCHRITT = LOD_STUFEN[0].schritt;
const SAUM = 6;
const UFERKRONE_HALB = 1.65;
const UFERKRONE_AUSSEN = 2;
const UEBERSTAND = 0.12;
const HEBUNG_MAX = 0.55;
const PEGELOFFSET = 0.40;
const ABSENKUNG = 1.15;
const NASS_SAUM = 1.2;
const NACHBARN: readonly Punkt[] = [[1,0],[0,1],[-1,0],[0,-1],[1,-1],[-1,1]];

function glaetten(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x*x*(3-2*x);
}

function kantenabstand(x: number, z: number, a: Punkt, b: Punkt) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const l = dx*dx+dz*dz;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/l));
  return Math.hypot(x-a[0]-t*dx, z-a[1]-t*dz);
}

function flachwasser(hoehen: readonly Eckpunkt[], pegel: number) {
  const poly: Eckpunkt[] = [], ufer: Punkt[] = [];
  let a = hoehen[hoehen.length-1];
  for (const b of hoehen) {
    if ((a[1]<pegel) !== (b[1]<pegel)) {
      const t = (pegel-a[1])/(b[1]-a[1]);
      const x = a[0]+t*(b[0]-a[0]), z = a[2]+t*(b[2]-a[2]);
      poly.push([x,pegel,z]);
      ufer.push([x,z]);
    }
    if (b[1]<pegel) poly.push(b);
    a = b;
  }
  return {poly, ufer};
}

export interface Beckenstufe {
  readonly pegel: number;
  readonly feld: HoehenFeld;
  readonly ufer: readonly Uferkante[];
  /** Spiel-Y ohne den Sohlenabstand des Fußaufsetzpunkts. */
  spiegelAn(x: number, z: number): number | undefined;
  /** Erzeugt ein Netz je Zustandswechsel. Aufrufer entsorgt es. */
  wasserGeometrie(): BufferGeometry;
}

export type BeckenRahmen = readonly [west: number, nord: number, ost: number, sued: number];

export type AbsetzbeckenProbe = {
  status: 'ok';
  vorher: Beckenstufe;
  nachher: Beckenstufe;
  hebungMax: number;
  notwendig: BeckenRahmen;
} | { status: 'gesperrt'; grund: string };

export function baueAbsetzbecken(feld: HoehenFeld, welt: Weltdaten, anker: Punkt): AbsetzbeckenProbe {
  const teich = feld.teiche.find(t => imPolygon([...anker], t.punkte));
  if (!teich || teich.spiegel === undefined || !Number.isFinite(teich.spiegel))
    return {status:'gesperrt', grund:'Kein bestehendes Stillgewässer.'};
  const ring = teich.punkte, vorPegel = teich.spiegel - PEGELOFFSET;
  const ux = -feld.breiteMeter/2, uz = -feld.tiefeMeter/2;
  const xWerte = ring.map(p=>p[0]), zWerte = ring.map(p=>p[1]);
  // Der Arbeitsrahmen dient nur zur Randprüfung. Eine offene Flut wird abgewiesen.
  const polster = SAUM + 2*SCHRITT;
  const x0 = ux + Math.floor((Math.min(...xWerte)-polster-ux)/SCHRITT)*SCHRITT;
  const z0 = uz + Math.floor((Math.min(...zWerte)-polster-uz)/SCHRITT)*SCHRITT;
  const breit = 1 + Math.ceil((Math.max(...xWerte)+polster-x0)/SCHRITT);
  const hoch = 1 + Math.ceil((Math.max(...zWerte)+polster-z0)/SCHRITT);
  const x1 = x0+(breit-1)*SCHRITT, z1=z0+(hoch-1)*SCHRITT;
  if (breit>64 || hoch>64 || x0<=ux || x1>=-ux || z0<=uz || z1>=-uz)
    return {status:'gesperrt', grund:'Becken zu groß oder am Regionsrand.'};

  const [s,w,n,o] = welt.bbox;
  const ueberlappt = (punkte: readonly Punkt[], reserve: number) => {
    const coords = punkte.map(([lat,lon])=>[
      ((lon-w)/(o-w)-.5)*feld.breiteMeter, ((n-lat)/(n-s)-.5)*feld.tiefeMeter,
    ]);
    return Math.max(...coords.map(p=>p[0]))>=Math.min(...xWerte)-reserve
      && Math.min(...coords.map(p=>p[0]))<=Math.max(...xWerte)+reserve
      && Math.max(...coords.map(p=>p[1]))>=Math.min(...zWerte)-reserve
      && Math.min(...coords.map(p=>p[1]))<=Math.max(...zWerte)+reserve;
  };
  const rahmenlage = [x0,z0,x1,z1] as const;
  const fremderTeich = feld.teiche.some(t => t!==teich && t.punkte.length>0
    && Math.max(...t.punkte.map(([x])=>x))>=x0 && Math.min(...t.punkte.map(([x])=>x))<=x1
    && Math.max(...t.punkte.map(([,z])=>z))>=z0 && Math.min(...t.punkte.map(([,z])=>z))<=z1);
  if (fremderTeich || welt.gebaeude.some(g=>ueberlappt(g.punkte,SAUM+SCHRITT))
    || welt.linien.some(l=>ueberlappt(l.punkte,SAUM+SCHRITT+l.breite/2)))
    return {status:'gesperrt', grund:'Becken berührt ein Gebäude oder ein anderes Gewässer.'};

  const imRahmen=(x:number,z:number)=>x>=x0 && x<=x1 && z>=z0 && z<=z1;
  const sowenigWieMoeglich = (x:number,z:number,alt:number) => {
    if (!imRahmen(x,z)) return alt;
    const d = randAbstand(x,z,ring) * (imPolygon([x,z],ring) ? -1 : 1);
    // Auf dem bestehenden Landufer bauen. Der vorhandene Seegrund bleibt erhalten.
    const vonKrone = Math.abs(d-UFERKRONE_AUSSEN);
    const einfluss = glaetten((SAUM-UFERKRONE_AUSSEN-vonKrone)/(SAUM-UFERKRONE_AUSSEN-UFERKRONE_HALB));
    return alt+Math.max(0,vorPegel+UEBERSTAND-alt)*einfluss;
  };
  const hoehe = (x:number,z:number)=>sowenigWieMoeglich(x,z,feld.hoehe(x,z));
  const gelande: HoehenFeld = { ...feld, hoehe, teiche: feld.teiche.filter(t=>t!==teich) };

  let hebungMax=0;
  const ecken:Eckpunkt[]=[];
  for(let j=0;j<hoch;j++) for(let i=0;i<breit;i++) {
    const x=x0+i*SCHRITT, z=z0+j*SCHRITT, y=hoehe(x,z);
    hebungMax=Math.max(hebungMax,y-feld.hoehe(x,z));
    ecken.push([x,y,z]);
  }
  if (hebungMax>HEBUNG_MAX) return {status:'gesperrt', grund:`Nötige Uferhebung ${hebungMax.toFixed(3)} m überschreitet Toleranz.`};

  const lokal=(x:number,z:number)=>[(x-x0)/SCHRITT,(z-z0)/SCHRITT] as const;
  const faecher=(i:number,j:number): [number,number,number][] => {
    const a=j*breit+i, b=a+1, c=a+breit, d=c+1;
    return [[a,c,b],[b,c,d]];
  };

  function stufe(pegel:number): Beckenstufe | null {
    const flut=new Uint8Array(ecken.length), kette:number[]=[];
    const [u,v]=lokal(...anker), i0=Math.floor(u), j0=Math.floor(v);
    function zufuegen(i:number,j:number) {
      if(i<0||j<0||i>=breit||j>=hoch)return;
      const k=j*breit+i;
      if(flut[k]||ecken[k][1]>=pegel)return;
      flut[k]=1;
      kette.push(k);
    }
    const start=faecher(i0,j0)[u-i0+v-j0>1?1:0];
    for(const k of start)zufuegen(k%breit,Math.floor(k/breit));
    if(kette.length===0 || hoeheAufFlaeche(gelande,...anker)>=pegel)return null;
    for(let n=0;n<kette.length;n++) {
      const k=kette[n],i=k%breit,j=Math.floor(k/breit);
      if(i===0||j===0||i===breit-1||j===hoch-1)return null;
      for(const [di,dj] of NACHBARN)zufuegen(i+di,j+dj);
    }

    const positionen:number[]=[], uvs:number[]=[], wasserlauf:number[]=[], ufer:Uferkante[]=[];
    const maske=new Uint8Array((breit-1)*(hoch-1)*2);
    for(let j=0;j<hoch-1;j++) for(let i=0;i<breit-1;i++) {
      const dreiecke=faecher(i,j);
      for(let d=0;d<2;d++) {
        if(!dreiecke[d].some(k=>flut[k]))continue;
        // Feine Wege oder Bachreliefs können die einheitliche LOD0-Fläche hier auftrennen.
        // Der Kandidat vermeidet solche aktiven Flächen, statt sie zu verdecken.
        const mitteX=x0+(i+0.5)*SCHRITT, mitteZ=z0+(j+0.5)*SCHRITT, radius=SCHRITT*0.71;
        if(feld.feinrelief?.umfasst(mitteX,mitteZ,radius) || feld.feldwegrelief?.umfasst(mitteX,mitteZ,radius)
          || feld.wehrbett?.umfasst(mitteX,mitteZ,radius) || feld.bachbett?.umfasst(mitteX,mitteZ,radius)) return null;
        maske[(j*(breit-1)+i)*2+d]=1;
        const p=flachwasser(dreiecke[d].map(k=>ecken[k]),pegel);
        if(p.ufer.length===2)ufer.push([p.ufer[0],p.ufer[1]]);
        for(let t=1;t+1<p.poly.length;t++)for(const [x,y,z] of [p.poly[0],p.poly[t],p.poly[t+1]]) {
          const tiefe = Math.max(0,pegel-y);
          positionen.push(x,pegel,z);
          uvs.push(1-Math.min(1,tiefe/0.8),0);
          wasserlauf.push(0,0,tiefe,0);
        }
      }
    }

    const uferfelder = new Map<number,Uferkante[]>();
    for (const kante of ufer) {
      const [a,b]=kante;
      const [links, oben] = lokal(Math.min(a[0],b[0])-NASS_SAUM,Math.min(a[1],b[1])-NASS_SAUM);
      const [rechts, unten] = lokal(Math.max(a[0],b[0])+NASS_SAUM,Math.max(a[1],b[1])+NASS_SAUM);
      for(let j=Math.max(0,Math.floor(oben));j<hoch-1&&j<=unten;j++)
        for(let i=Math.max(0,Math.floor(links));i<breit-1&&i<=rechts;i++) {
          const key=j*breit+i, feld=uferfelder.get(key);
          if(feld)feld.push(kante);else uferfelder.set(key,[kante]);
        }
    }

    function inKomponente(x:number,z:number) {
      const [a,b]=lokal(x,z),i=Math.floor(a),j=Math.floor(b);
      return i>=0&&j>=0&&i<breit-1&&j<hoch-1&&!!maske[(j*(breit-1)+i)*2+(a-i+b-j>1?1:0)];
    }
    const tiefeModell=(x:number,z:number)=>inKomponente(x,z)?Math.max(0,pegel-hoeheAufFlaeche(gelande,x,z)):0;
    const imAltBecken=(x:number,z:number)=>imRahmen(x,z)&&imPolygon([x,z],ring);
    return { pegel, ufer, spiegelAn: (x,z)=>tiefeModell(x,z)>0?pegel:undefined,
      feld:{...gelande,
        wasserTiefe(x,z) {
          if(!imRahmen(x,z))return feld.wasserTiefe(x,z);
          return tiefeModell(x,z)||(imAltBecken(x,z)?0:feld.wasserTiefe(x,z));
        },
        nass(x,z) {
          if(!imRahmen(x,z))return feld.nass(x,z);
          if(tiefeModell(x,z)>0)return 1;
          if(!imAltBecken(x,z)&&randAbstand(x,z,ring)>=SAUM)return feld.nass(x,z);
          const [i,j]=lokal(x,z);
          let dist=NASS_SAUM;
          const kanten=uferfelder.get(Math.floor(j)*breit+Math.floor(i));
          if(kanten)for(const [a,b] of kanten)dist=Math.min(dist,kantenabstand(x,z,a,b));
          return (1-dist/NASS_SAUM)**2;
        },
      },
      wasserGeometrie() {
        const g=new BufferGeometry();
        g.setAttribute('position',new Float32BufferAttribute(positionen,3));
        g.setAttribute('uv',new Float32BufferAttribute(uvs,2));
        g.setAttribute('wasserlauf',new Float32BufferAttribute(wasserlauf,4));
        g.computeVertexNormals();
        return g;
      },
    };
  }
  const vorher=stufe(vorPegel), nachher=stufe(vorPegel-ABSENKUNG);
  if(!vorher||!nachher) return {status:'gesperrt', grund:'Pegel nicht lokal geschlossen, Fundpunkt außerhalb oder Reliefüberlappung.'};
  return {status:'ok',vorher,nachher,hebungMax,notwendig:rahmenlage};
}

/** Die Probe darf nie aus der impliziten Startregion oder einem anderen Zielprofil folgen. */
export function leseBeckenmessung(suche: string, region: string | undefined): 'vorher' | 'nachher' | undefined {
  if (region !== 'oental') return;
  const p = new URLSearchParams(suche);
  if (p.get('region') !== 'oental' || p.get('weltlook') !== '1' || p.get('messung') !== '1' || p.has('ziel')) return;
  const [x, z] = p.get('absetzen')?.split(',') ?? [];
  if (!x?.trim() || !z?.trim() || !Number.isFinite(Number(x)) || !Number.isFinite(Number(z))) return;
  const wahl = p.get('beckenprobe');
  return wahl === 'vor' ? 'vorher' : wahl === 'nach' ? 'nachher' : undefined;
}

/** Nur Kacheln mit positiver Überdeckung des gemeinsamen Geländenetzes bleiben im LOD0. */
export function beckenNahkacheln(
  kacheln: readonly Kachel[], [west, nord, ost, sued]: BeckenRahmen,
): ReadonlySet<Kachel> {
  const halb = KACHEL / 2;
  return new Set(kacheln.filter(({ mitte: [x, z] }) =>
    x + halb > west && x - halb < ost && z + halb > nord && z - halb < sued));
}

/** Eine Spiegeloberfläche gehört nur zu einem vollständig gebauten LOD0-Rahmen. */
export function beckenBodenBereit(
  erwartet: ReadonlySet<Kachel>,
  auswahl: readonly { kachel: Kachel; lod: number }[],
  gebaut: (kachel: Kachel) => boolean,
): boolean {
  if (erwartet.size === 0) return false;
  const bereit = new Set<Kachel>();
  for (const { kachel, lod } of auswahl) {
    if (lod === 0 && erwartet.has(kachel) && gebaut(kachel)) bereit.add(kachel);
  }
  return bereit.size === erwartet.size;
}

export type BeckenSpielmodus = 'nah' | 'fern';
const BECKEN_PROBENPARAMETER = ['absetzen', 'kampf', 'stimmung', 'kamera', 'zeit', 'ansicht', 'regent', 'ziel', 'stube'];

/** Im regulären Spiel gilt das Becken auch auf der einfachen Start- und Rückkehradresse. */
export function istRegulaeresBecken(suche: string, region: string | undefined): boolean {
  if (region !== 'oental' || regionAusSuche(suche) !== region) return false;
  const p = new URLSearchParams(suche);
  return p.getAll('region').length <= 1 && p.get('messung') !== '1' && !p.has('beckenprobe') && !p.has('beckenfern')
    && p.get('weltlook') !== '0' && p.get('gewaesser') !== '0' && !BECKEN_PROBENPARAMETER.some(k => p.has(k));
}

/** Im Becken auf das LOD0 setzen und eingetauchte Landpflanzen aus beiden Pegeln heraushalten. */
export function beckenPropHoehe(
  { art, position: [x, y, z] }: Pick<PropInstanz, 'art' | 'position'>,
  basis: HoehenFeld, hochpegel: Beckenstufe, [west, nord, ost, sued]: BeckenRahmen,
): number | undefined {
  if (x < west || x > ost || z < nord || z > sued) return y;
  if (art !== 'findling' && art !== 'totholz' && hochpegel.spiegelAn(x, z) !== undefined
    && hochpegel.feld.wasserTiefe(x, z) > 0.02) return;
  return y + (hoeheAufFlaeche(hochpegel.feld, x, z) - hoeheAufFlaeche(basis, x, z));
}


/** Echte Spielstände: keine Adressen, bei denen Main den Rastfortschritt aussetzt. */
export function leseBeckenSpielmodus(suche: string, region: string | undefined): BeckenSpielmodus | undefined {
  if (region !== 'oental') return;
  const p = new URLSearchParams(suche);
  if (p.get('beckenprobe') !== 'stand' || (p.has('region') && p.get('region') !== 'oental')
    || BECKEN_PROBENPARAMETER.some(k => p.has(k))) return;
  return p.get('beckenfern') === '1' ? 'fern' : 'nah';
}

export function istBeckenSpielprobe(suche: string, region: string | undefined): boolean {
  return leseBeckenSpielmodus(suche, region) !== undefined;
}

/** Im Fernversuch folgt das montierte Becken dem gespeicherten Zustand; der Bewuchs zieht lokal nach. */
export function waehleBeckenstufen(
  { vorher, nachher }: { vorher: Beckenstufe; nachher: Beckenstufe },
  modus: BeckenSpielmodus, bestaetigt: boolean, nahTrocken: boolean,
): { wasser: Beckenstufe; bewuchs: Beckenstufe } {
  const fern = modus === 'fern';
  const bewuchs = (fern ? bestaetigt && nahTrocken : nahTrocken) ? nachher : vorher;
  return { wasser: fern ? (bestaetigt ? nachher : vorher) : bewuchs, bewuchs };
}

/** Der kreisförmige D618-Vorlauf bleibt erhalten. Der Fernversuch prüft auch Ecken der Grasringe. */
export function naheAmBecken(
  [west, nord, ost, sued]: BeckenRahmen, x: number, z: number, puffer: number, rechteckig = false,
): boolean {
  const dx = Math.max(west - x, 0, x - ost), dz = Math.max(nord - z, 0, z - sued);
  return (rechteckig ? Math.max(dx, dz) : Math.hypot(dx, dz)) <= puffer;
}

/** Nach einem bestätigten Wechsel gibt es in diesem Dokument keinen Rückstau. */
export function beckenNachRast(trocken: boolean, bestaetigt: boolean, nah: boolean): boolean {
  return trocken || (bestaetigt && nah);
}
