/** D543: Die ersten sechs Nummern bleiben den vermessenen Hofsträuchern vorbehalten. */
import { KAMERAFREI_AN } from '../spieler/kamerafrei.js';
import * as THREE from 'three';
import type { Biom } from './osm.js';
import type { HoehenFeld } from './lod.js';

export const STRAUCHARTEN = [
  { name: 'Hasel', hoehen: [.78, 2.45, 4.65], triebe: [2, 4, 6], radius: .46, holz: '#756953' },
  { name: 'Roter Hartriegel', hoehen: [.60, 1.65, 3.30], triebe: [2, 5, 6], radius: .56, holz: '#84513e' },
  { name: 'Faulbaum', hoehen: [.66, 2.05, 4.30], triebe: [1, 2, 3], radius: .34, holz: '#675c4a' },
  { name: 'Moor-Latsche', hoehen: [.45, 1.35, 2.10], triebe: [], radius: 0, holz: '' },
] as const;
export const STRAUCH_BEGINN = 6;
export const latsche = (variante: number): boolean => variante >= STRAUCH_BEGINN + 9;
export const strauchArt = (variante: number): number => Math.floor((variante - STRAUCH_BEGINN) / 3);
export const strauchHoehe = (variante: number): number => STRAUCHARTEN[strauchArt(variante)].hoehen[variante % 3];

/** Die Rasterkarte beschreibt einen Standort, keine beobachtete Einzelpflanze. */
export function standortStrauch(feld: Pick<HoehenFeld, 'biom' | 'hoehe' | 'wasserTiefe'>,
  x: number, z: number, groesse: number, wurf: number): number {
  const biom: Biom = feld.biom(x, z);
  const lage = .5 + .21 * Math.sin(x*.085 + z*.026) + .17 * Math.cos(z*.067 - x*.041);
  const saum = lage + .32*(wurf-.5);
  let art = saum < (biom === 'wald' ? .69 : .48) ? 0 : 1;
  if (biom === 'moor') {
    // Leicht konvexe trockene Bulten bevorzugen. Kein Latschenbestand an einer offenen Wasserlinie.
    const buckel = feld.hoehe(x,z) - .25*(feld.hoehe(x-3,z)+feld.hoehe(x+3,z)+feld.hoehe(x,z-3)+feld.hoehe(x,z+3));
    const bult = buckel > -.015 && saum < .61 && feld.wasserTiefe(x,z) <= 0
      && feld.wasserTiefe(x+3,z) <= 0 && feld.wasserTiefe(x-3,z) <= 0
      && feld.wasserTiefe(x,z+3) <= 0 && feld.wasserTiefe(x,z-3) <= 0;
    art = bult ? 3 : 2;
  } else if (biom === 'wasser' || (biom === 'gebuesch' || biom === 'wald') && saum < .45
    && (feld.biom(x+12,z) === 'moor' || feld.biom(x-12,z) === 'moor' || feld.biom(x,z+12) === 'moor' || feld.biom(x,z-12) === 'moor')) {
    art = 2;
  }
  const alter = groesse < .68 || wurf < .15 ? 0 : wurf < .78 ? 1 : 2;
  return STRAUCH_BEGINN + art * 3 + alter;
}

/** Drei Entwicklungsformen je Laubstrauch: Stockausschläge der Hasel, seitlich
 * versetzte Hartriegelruten und ein älterer, oben verzweigter Faulbaumstamm.
 * Der Atlas enthält ausschließlich belaubte Endtriebe. Grobholz ist räumlich. */
export function baueRegionalstrauch(variante: number): THREE.BufferGeometry {
  const art = strauchArt(variante), alter = variante % 3, artwert = STRAUCHARTEN[art];
  if (!artwert || art > 2) throw Error('Unbekannte Laubstrauchvariante ' + variante);
  let saat = 453092 + variante * 18947;
  const wurf = () => (saat = (Math.imul(saat, 1664525) + 1013904223) >>> 0) / 4294967296;
  const position: number[] = [], farben: number[] = [], uv: number[] = [], normen: number[] = [];
  const blatt: number[] = [], wind: number[] = [], index: number[] = [];
  const mittel: number[] = [], fern: number[] = [];
  const astfarbe = new THREE.Color(artwert.holz), weiss = new THREE.Color();
  const zweige: number[] | null = KAMERAFREI_AN ? [] : null;
  const punkt = (p: THREE.Vector3, n: THREE.Vector3, ton: THREE.Color, u: number, v: number, laub: number, zweig = false) => {
    zweige?.push(laub || +zweig);
    position.push(p.x,p.y,p.z); normen.push(n.x,n.y,n.z); farben.push(ton.r,ton.g,ton.b);
    uv.push(u,v); blatt.push(laub); wind.push(Math.max(0,p.y)**1.5 * (laub ? .50 : .16));
  };
  const radial = (az: number) => new THREE.Vector3(Math.cos(az),0,Math.sin(az));
  const holz = (linie: THREE.Vector3[], dicke: number, zweig = false) => {
    const start = position.length / 3;
    for (let j=0; j<linie.length; j++) {
      const r = dicke * (1 - .90*j/(linie.length-1));
      const achse = linie[Math.min(linie.length-1,j+1)].clone().sub(linie[Math.max(0,j-1)]).normalize();
      const quer = achse.clone().cross(new THREE.Vector3(0,0,1)).normalize(), vor = achse.clone().cross(quer);
      for (let k=0;k<3;k++) {
        const a = k*Math.PI*2/3, n = quer.clone().multiplyScalar(Math.cos(a)).addScaledVector(vor, Math.sin(a));
        const p = linie[j].clone().addScaledVector(n,r); if (!j) p.y = Math.max(0,p.y);
        punkt(p,n,astfarbe,0,0,0,zweig);
        if (!j) continue;
        const i=start+3*(j-1), m=(k+1)%3;
        const seite = [i+k,i+m,i+k+3,i+m,i+m+3,i+k+3];
        index.push(...seite);
        // Dünne Triebe belegen fern nur Bruchteile eines Pixels. Zwei Seiten
        // halten mittig den Querschnitt, eine Seite hält fern Farbe und Bogen.
        if (k !== 2) mittel.push(...seite);
        if (k === j % 3) fern.push(...seite);
      }
    }
  };
  const endtrieb = (fuss: THREE.Vector3, ziel: THREE.Vector3, az: number) => {
    const richtung = ziel.clone().sub(fuss), laenge = richtung.length();
    const neigung = wurf() * 1.25 - .625;
    const waagerecht = radial(az + Math.PI/2 + neigung);
    const breite = waagerecht.addScaledVector(richtung, -waagerecht.dot(richtung)/(laenge*laenge))
      .normalize().multiplyScalar(laenge*(art === 1 ? .46 : .40)*(.81+.31*wurf()));
    breite.applyAxisAngle(richtung.clone().normalize(), (wurf()-.5)*1.24);
    const normal = radial(az).multiplyScalar(.52);
    normal.y = .77; normal.normalize();
    // Ein kleiner Versatz am gegenüberliegenden Blattrand verdreht die Spreite.
    // Auf Entfernung genügt eine Fläche aus zwei Dreiecken je belaubtem Trieb.
    const krumm = radial(az+.6).multiplyScalar(laenge*.09);
    const spalte = alter === 2 ? 2 + Math.floor(wurf()*2) : alter;
    const hell = (.69+.31*ziel.y)*(.89+.22*wurf());
    const anfang = position.length/3;
    for (const [k,p] of [fuss,ziel].entries()) {
      for (const seite of [-1,1]) {
        const ort=p.clone().addScaledVector(breite,seite);
        if(k && seite>0) ort.add(krumm);
        ort.y=Math.max(.018,ort.y);
        punkt(ort,normal,weiss.setScalar(hell*(.89+.15*k)),
          (spalte + (seite<0?.003:.997))/4,(3-art + .003+.994*k)/4,1);
      }
    }
    const karte = [anfang,anfang+1,anfang+3,anfang,anfang+3,anfang+2];
    index.push(...karte); mittel.push(...karte); fern.push(...karte);
  };
  const hauptRichtung = wurf()*Math.PI*2;
  const anzahl = artwert.triebe[alter]!;
  for (let j=0;j<anzahl;j++) {
    // Außen steht älteres, bogiges Holz. Neue steilere Schösslinge füllen den Stock innen auf.
    const az = hauptRichtung + j*2.39996 + (wurf()-.5)*.92;
    const innen = j===0 || j%4===3;
    const h = j===0 ? .98 : innen ? .62+.34*wurf() : .44+.53*wurf();
    const r = artwert.radius*(innen ? .21+.43*wurf() : .64+.62*wurf());
    const ablage = art===1 ? .13 : art===2 ? .024 : .066;
    const fuss = radial(az).multiplyScalar(ablage*wurf());
    const bogen = (wurf()-.5)*(innen ? .18 : .58);
    const stock: THREE.Vector3[] = [];
    for(const t of [0,.28,.59,.79,1]) {
      const weg = (art===1 ? Math.sin(t*1.60) : t*(1.60-.60*t));
      const p = fuss.clone().addScaledVector(radial(az+bogen*Math.sin(t*2.40)),r*weg);
      // Hartriegel schiebt den Zweig seitlich hinaus; bei der Hasel richten sich
      // die Langtriebe zunächst auf und tragen das Laub auf bogigen Seitenästen.
      p.y=h*(art===1 && !innen ? t*(1.60-.60*t) : t*(.85+.15*t));
      stock.push(p);
    }
    holz(stock,(.006+.0025*alter)*(art===2?1.63:1.04)*(.77+.49*wurf()));
    // Im alten Faulbaum setzt das erste Astwerk höher an als im ausschlagenden Haselstock.
    const beginn = (art===2 ? .23 : art===1 ? .10 : .14) + .08*wurf();
    const aeste = (art===2 ? 4 : 3) + alter*2;
    const armDreh = wurf()*Math.PI*2;
    for(let k=0;k<aeste;k++) {
      const t = beginn+(1-beginn)*(k+.5*wurf())/aeste;
      const abschnitt=t<.28 ? 0 : t<.59 ? 1 : t<.79 ? 2 : 3;
      const teil=[0,.28,.59,.79,1];
      const von=stock[abschnitt].clone().lerp(stock[abschnitt+1],(t-teil[abschnitt])/(teil[abschnitt+1]-teil[abschnitt]));
      const winkel = innen ? armDreh+k*2.40+(wurf()-.5)*.83
        : az + Math.sin(armDreh+k*2.12)*(1.12+.32*wurf()) + (wurf()-.5)*.44;
      const spr = art===2 ? .36 : art===1 ? .38 : .43;
      const laenge = spr*(.57+.65*wurf())*(.56+.61*Math.sin(t*Math.PI));
      const waag = radial(winkel), schwenk=radial(winkel+Math.PI*.5);
      const mitte=von.clone().addScaledVector(waag,laenge*(.39+.10*wurf())).addScaledVector(schwenk,(wurf()-.5)*.065);
      mitte.y+=.04+(.11+.06*wurf())*h;
      const ende=von.clone().addScaledVector(waag,laenge); ende.y+=h*(.09+.18*wurf()) + .04;
      // Gerade dünne Innenästchen verschwanden vorher zwischen den großen Endbüscheln.
      // Ein offener Dreikant bis zur Gabel, verbliebene Seitentriebe danach im Zweigatlas.
      if(alter>0 && k%2===0) holz([von,mitte,ende],(.004+.003*(1-t))*(art===2?1.17:1),true);
      const seitentriebe = alter===0 ? 2 : alter===1 ? 3 : 4;
      for(let m=0;m<seitentriebe;m++) {
        const ansatz = m===0 ? von : m===1 ? mitte : mitte.clone().lerp(ende,(m-1)*.34);
        const eindrehung = winkel+(m===0 ? (wurf()-.5)*2.1 : (m%2?1:-1)*(.48+.92*wurf()));
        const reichweite = (.13+.14*wurf())*(1-.18*t);
        const spitze = ansatz.clone().addScaledVector(radial(eindrehung),reichweite);
        spitze.y += h*(.035 + (.14+.10*wurf())*(m===0?1:.64)) + .014;
        endtrieb(ansatz,spitze,eindrehung);
      }
      const blattende=ende.clone().addScaledVector(radial(winkel+(wurf()-.5)*.92),laenge*(.40+.21*wurf()));
      blattende.y+=h*((wurf()-.39)*.17);
      endtrieb(mitte,blattende,winkel);
    }
    const kopf = stock[4].clone().addScaledVector(radial(az+bogen),.08+.07*wurf()); kopf.y+=.028;
    endtrieb(stock[3],kopf,az+bogen);
  }
  const g = new THREE.BufferGeometry();
  for (const [k,v,n] of [['position',position,3],['normal',normen,3],['color',farben,3],['uv',uv,2],
      ['blatt',blatt,1],['aWind',wind,1]] as const) g.setAttribute(k,new THREE.Float32BufferAttribute(v,n));
  if (zweige) g.setAttribute('aKamerazweig', new THREE.Uint8BufferAttribute(zweige, 1));
  g.setIndex(index); g.userData.strauchIndex = { mittel, fern }; g.computeBoundingBox();
  const faktor=1/g.boundingBox!.max.y;
  g.scale(faktor,faktor,faktor); g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere!.radius+=.13;
  return g;
}
