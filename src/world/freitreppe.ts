/** Stufen vor Haustüren (D740). Steigung und Auftritt nach der Schrittmaßregel 2 s + a = 63 cm. */
import type { Color } from 'three';
import type { HausQuad } from './hausbauteil.js';

import Z from '../../content/hauszugang.json';
import type { Oeffnung } from './hausaufnahme.js';

type Hoehe = (x: number, z: number) => number;
type Lage = readonly [number, number];
export const STEIGUNG = .17, AUFTRITT = .29, PODEST = .9;
const HOECHSTENS = 14;

/** Zahl der Steigungen von `unten` bis `oben`; bis 20 cm genügt die Türschwelle selbst. */
export const stufenzahl = (oben: number, unten: number) =>
  oben - unten <= .20 ? 0 : Math.min(HOECHSTENS, Math.ceil((oben - unten) / STEIGUNG));

/**
 * Podest vor der Tür und Stufen geradeaus ins Gelände. Der Antritt liegt weiter unten als die Wand, also wird die
 * Höhe am tatsächlichen Fuß gemessen, bis Lauf und Gelände zusammenpassen. Garagen bekommen eine Rampe.
 */
export function baueFreitreppe(
  quad: HausQuad, ort: Lage, t: Lage, n: Lage, halb: number, oben: number,
  hoehe: (x: number, z: number) => number, farbe: Color, rampe = false,
): number {
  const P = (u: number, y: number, v: number): [number, number, number] =>
    [ort[0] + t[0] * u + n[0] * v, y, ort[1] + t[1] * u + n[1] * v];
  const grund = (v: number) => Math.min(...[-halb, 0, halb].map(u => { const q = P(u, 0, v); return hoehe(q[0], q[2]); }));
  let zahl = stufenzahl(oben, Math.min(grund(.12), grund(.72)));
  if (!zahl) return 0;
  const vor = rampe ? .1 : PODEST;
  for (let i = 0; i < 4; i++) {
    const neu = stufenzahl(oben, grund(vor + zahl * AUFTRITT));
    if (neu <= zahl) break;
    zahl = neu;
  }
  const hoch = (oben - Math.min(oben - .1, grund(vor + (zahl - 1) * AUFTRITT))) / zahl;
  const auf: [number, number, number] = [0, 1, 0], aussen: [number, number, number] = [n[0], 0, n[1]];
  const seite = (s: number): [number, number, number] => [t[0] * s, 0, t[1] * s];
  if (rampe) {
    // Zufahrt höchstens 1 : 4; steiler setzt ein Fahrzeug auf.
    const ende = Math.max(1.2, (oben - grund(3)) * 4), tief = grund(ende) - .12;
    quad(P(-halb, oben, 0), P(halb, oben, 0), P(halb, tief + .14, ende), P(-halb, tief + .14, ende), farbe, auf);
    for (const s of [-1, 1]) quad(P(s * halb, oben, 0), P(s * halb, tief + .14, ende), P(s * halb, tief - .2, ende), P(s * halb, grund(0) - .2, 0), farbe, seite(s));
    return zahl;
  }
  for (let i = 0; i < zahl; i++) {
    const y = oben - i * hoch, v0 = i ? PODEST + (i - 1) * AUFTRITT : -.04, v1 = PODEST + i * AUFTRITT;
    const unten = Math.min(y - hoch, grund(v1)) - .15;
    quad(P(-halb, y, v0), P(halb, y, v0), P(halb, y, v1), P(-halb, y, v1), farbe, auf);
    quad(P(-halb, unten, v1), P(halb, unten, v1), P(halb, y, v1), P(-halb, y, v1), farbe, aussen);
    // An der Wand folgt die Wange dem Boden dort, sonst reicht sie am Hang tiefer als das Haus.
    const innen = Math.min(y - .02, grund(v0)) - .15;
    for (const s of [-1, 1]) quad(P(s * halb, innen, v0), P(s * halb, unten, v1), P(s * halb, y, v1), P(s * halb, y, v0), farbe, seite(s));
  }
  return zahl;
}

/** D1498. Das Vorfeld folgt der Türnormalen, auch an schrägen Fassaden.
 * Probe in m auf der gezeichneten Nahfläche. Pro Teilrechteck zwei Dreiecke,
 * tan(Neigung) = Betrag des Höhengradienten längs und quer zum Ausgang. */
export function vorfeld(tuer: Oeffnung, hoehe: Hoehe) {
  const { x, z, nx, nz, unten } = tuer;
  const grund = (u: number, v: number) => hoehe(x - nz*u + nx*v, z + nx*u + nz*v);
  const halb = Z.breite / 2;
  const n = Math.ceil(Z.vorfeld / .2), du = halb / 2, dv = Z.vorfeld / n;
  let tief = Infinity, steil = 0;
  let alt: number[] = [];
  for (let j = 0; j <= n; j++) {
    const reihe = [];
    for (let i = 0; i <= 4; i++) {
      const h = grund(i*du - halb, j*dv);
      tief = Math.min(tief, h);
      if (i && j) {
        steil = Math.max(steil,
          Math.hypot((h-reihe[i-1])/du, (h-alt[i])/dv),
          Math.hypot((alt[i]-alt[i-1])/du, (reihe[i-1]-alt[i-1])/dv));
      }
      reihe.push(h);
    }
    alt = reihe;
  }
  const luft = unten - tief, grad = Math.atan(steil)*180/Math.PI;
  const noetig = luft > Z.absturz + 1e-9 || grad > Z.hangGrad + 1e-9;
  // Die bergseitige Podestkante darf nicht im Hang verschwinden.
  let schwelle = unten;
  if (noetig) for (const v of [0, PODEST/2, PODEST]) for (const u of [-halb, 0, halb])
    schwelle = Math.max(schwelle, grund(u,v) + .02);
  return { grund, luft, grad, noetig, schwelle };
}

/** Massiver Steinbau. Jede Wange reicht unter den tiefsten Dreiecksschnitt
 * ihrer gesamten Kante, auch am Übergang auf eine gröbere Geländestufe. */
export function baueSteinzugang(quad: HausQuad, tuer: Oeffnung, probe: ReturnType<typeof vorfeld>,
  schnitt: (ax: number, az: number, bx: number, bz: number, hub?: number) => number, farbe: Color, garage: boolean) {
  const { x, z, nx, nz, unten: oben } = tuer, { grund } = probe;
  const a = garage ? tuer.breite / 2 : Z.breite / 2;
  const punkt = (u: number, v: number, y: number): [number, number, number] => [x - nz*u + nx*v, y, z + nx*u + nz*v];
  const teil = (von: number, bis: number, y0: number, y1: number) => {
    const rand = [punkt(-a,von,y0), punkt(a,von,y0), punkt(a,bis,y1), punkt(-a,bis,y1)];
    const kante = (i: number, j: number, hub = 0) =>
      schnitt(rand[i][0],rand[i][2],rand[j][0],rand[j][2],hub);
    // Die Sohle folgt dem Gefälle. Beide Wangen um die tiefste Mulde
    // unter der Verbindung ihrer Enden absenken.
    const hinten = Math.min(y0, kante(0,1)), vorne = Math.min(y1, kante(2,3));
    const hub = vorne-hinten;
    const tief = Math.min(hinten, kante(0,3,hub), kante(1,2,hub)) - Z.einbindung;
    const fuss = rand.map(([px,,pz],i): [number,number,number] => [px,i < 2 ? tief : tief+hub,pz]);
    quad(rand[0],rand[1],rand[2],rand[3],farbe,[0,1,0]);
    quad(fuss[0],fuss[1],fuss[2],fuss[3],farbe,[0,-1,0]);
    const seiten = [[-nx,0,-nz],[-nz,0,nx],[nx,0,nz],[nz,0,-nx]] as const;
    for (let i=0; i<4; i++) {
      const j = (i+1)%4;
      quad(rand[i],rand[j],fuss[j],fuss[i],farbe,seiten[i]);
    }
  };
  // D740: Rampe höchstens 1:4. Erst eben aus dem Tor, dann zum ersten
  // erreichbaren Boden. Den Lauf wie D740 nach dem Gefälle an der 3-m-Marke begrenzen.
  if (garage) {
    const lauf = Math.max(Z.vorfeld, (oben-grund(0,3))*4);
    for (let i=1; i<=Math.ceil(lauf/AUFTRITT); i++) {
      const ende = PODEST + i*AUFTRITT, ziel = grund(0,ende);
      if (Math.abs(oben-ziel) <= (ende-PODEST)/4) {
        teil(0,PODEST,oben,oben);
        teil(PODEST,ende,oben,ziel);
        return 2;
      }
    }
  }
  teil(0,PODEST,oben,oben);
  // Bei Querhang zählt die Gehlinie. Stufen nur, wenn der Lauf den Boden
  // mit höchstens 17 cm je Steigung erreicht. Sonst bleibt das Podest.
  if (!garage && oben-grund(0,PODEST) > STEIGUNG) {
    for (let n=2; n<=HOECHSTENS; n++) {
      const hub = (oben-grund(0,PODEST+(n-1)*AUFTRITT))/n;
      if (hub <= 0) break;
      if (hub > STEIGUNG) continue;
      for (let i=1; i<n; i++) teil(PODEST+(i-1)*AUFTRITT, PODEST+i*AUFTRITT, oben-i*hub, oben-i*hub);
      return n;
    }
  }
  return 1;
}
