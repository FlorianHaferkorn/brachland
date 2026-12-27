import { Haltestellen } from '../data/schema.js';
import haltestellen from '../../content/haltestellen.json';
import { ORTE, nachMetern } from '../data/inhalte.js';
import type { Kollisionsfeld } from '../spieler/kollision.js';
import { gesperrt } from './bauwerke.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { fahrbahnbreite, type Weltdaten } from './osm.js';
import { wegTest } from './props.js';
import dorf from '../../content/dorfheute.json';
import { DORFHEUTE_AN } from './dorfheute.js';
import { KOMBI_SCHRAEGE, schwellerauflage } from './strassenbrache.js';

export type RestArt = 'bus' | 'wagen' | 'schuppen' | 'mauer' | 'unrat';
export interface Siedlungsrest {
  art: RestArt;
  x: number;
  y: number;
  z: number;
  winkel: number;
  nick: number;
  roll: number;
  variante: number;
  schweller?: number;
  ausgeschlachtet?: boolean;
  kombi?: true;
}
const HALBMASSE: Record<RestArt, [number, number]> = {
  bus: [1.32, 4.85],
  wagen: [1.08, 2.45],
  schuppen: [1.92, 2.28],
  mauer: [1.84, 2.15],
  unrat: [1.15, 1.15],
};
const {materiallager} = dorf;
const HALTE = Haltestellen.parse(haltestellen);
const zufall = (x: number) => {
  const n = Math.sin(x * 12.9898) * 43758.5453;
  return n - Math.floor(n);
};
type Punkt = readonly [number, number];

/** Die Fundstellen sind Fiktion. Straße, Grundstück und Busstopp liefern nur ihren Standort. */
export function verteileSiedlungsreste(region: string, welt: Weltdaten, feld: HoehenFeld, kollision: Kollisionsfeld) {
  const rest: Siedlungsrest[] = [];
  const aufWeg = wegTest(welt, feld, false);
  const zuMeter = (p: [number, number]) => nachMetern(p, welt.bbox);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const orte = [...ORTE.values()].filter(o => o.region === region);
  const tabu = orte.map(o => zuMeter(o.ort));
  const nutzung = (i:number) => orte[i].art==='bewohner' || orte[i].art==='zuflucht';
  const kanten = welt.wege
    .filter((w) => ['residential', 'service', 'track', 'secondary', 'tertiary', 'unclassified'].includes(w.art))
    .flatMap((w) => {
      const punkte = w.punkte.map(zuMeter);
      return punkte.slice(1).flatMap(([x, z], i) => {
        const [ax, az] = punkte[i],
          l = Math.hypot(x - ax, z - az);
        return l < 2 ? [] : [{ x: ax, z: az, dx: (x - ax) / l, dz: (z - az) / l, l, halb: fahrbahnbreite(w) / 2, art: w.art }];
      });
    });
  const setze = (art: RestArt, x: number, z: number, winkel: number, saat: number, lager = false, kombi = false) => {
    const [b, l] = HALBMASSE[art],
      radius = Math.hypot(b, l);
    if (
      Math.abs(x) + radius >= feld.breiteMeter / 2 ||
      Math.abs(z) + radius >= feld.tiefeMeter / 2 ||
      tabu.some(([u, v],i) => Math.hypot(u - x, v - z) < (lager && nutzung(i) ? materiallager.zugangAbM : 30) + radius) ||
      rest.some(
        (o) =>
          Math.hypot(o.x - x, o.z - z) < radius + Math.hypot(...HALBMASSE[o.art]) + 1 ||
          (o.art === art && Math.hypot(o.x - x, o.z - z) < (art === 'bus' ? 510 : art === 'unrat' ? 60 : lager ? materiallager.abstandM : 100)),
      )
    )
      return false;
    const c = Math.cos(winkel),
      s = Math.sin(winkel);
    const ort = (u: number, v: number): Punkt => [x + c * u + s * v, z - s * u + c * v];
    const y = boden(x, z),
      quer = (boden(...ort(b, 0)) - boden(...ort(-b, 0))) / (2 * b);
    const laengs = (boden(...ort(0, l)) - boden(...ort(0, -l))) / (2 * l);
    if (Math.hypot(quer, laengs) > (art === 'unrat' ? 0.24 : 0.13)) return false;
    for (let i = 0; i <= Math.ceil(b * 2); i++)
      for (let j = 0; j <= Math.ceil(l * 2); j++) {
        const u = b * ((2 * i) / Math.ceil(b * 2) - 1),
          v = l * ((2 * j) / Math.ceil(l * 2) - 1);
        const [px, pz] = ort(u, v);
        if (
          aufWeg(px, pz) ||
          gesperrt(px, pz, 'props') ||
          feld.wasserTiefe(px, pz) > 0.025 ||
          Math.abs(boden(px, pz) - y - u * quer - v * laengs) > 0.11
        )
          return false;
        const [fx, fz] = kollision.schiebeRaus(px, pz);
        if (Math.hypot(px - fx, pz - fz) > 0.005) return false;
      }
    rest.push({
      art,
      x,
      y,
      z,
      winkel,
      nick: -Math.atan(laengs),
      roll: Math.atan(quer),
      variante: Math.floor(zufall(saat + 5) * 3),
    });
    if (DORFHEUTE_AN && art === 'wagen') {
      const wagen = rest.at(-1)!;
      if (lager) wagen.ausgeschlachtet = true;
      if (kombi) wagen.kombi = true;
      wagen.schweller = schwellerauflage(x,z,winkel,wagen.nick,wagen.roll,boden);
    }
    return true;
  };
  const neben = (art: RestArt, k: (typeof kanten)[number], x: number, z: number, saat: number) => {
    const abstand = k.halb + HALBMASSE[art][0] + 2.4,
      seite = zufall(saat) > 0.5 ? 1 : -1;
    const winkel = Math.atan2(k.dx, k.dz) + (zufall(saat + 1) > 0.5 ? Math.PI : 0);
    for (const delta of [0, 5, -5, 11, -11])
      for (const se of [seite, -seite]) {
        if (setze(art, x + k.dx * delta + k.dz * abstand * se, z + k.dz * delta - k.dx * abstand * se, winkel, saat))
          return true;
      }
    return false;
  };
  for (const [id, lat, lon] of HALTE[region] ?? []) {
    const [x, z] = zuMeter([lat, lon]);
    let distanz = 32,
      nah: (typeof kanten)[number] | undefined,
      px = 0,
      pz = 0;
    for (const k of kanten) {
      if (k.art === 'track') continue;
      const vor = Math.max(0, Math.min(k.l, (x - k.x) * k.dx + (z - k.z) * k.dz));
      const ax = k.x + k.dx * vor,
        az = k.z + k.dz * vor,
        d = Math.hypot(ax - x, az - z);
      if (d < distanz) {
        distanz = d;
        nah = k;
        px = ax;
        pz = az;
      }
    }
    if (nah) neben('bus', nah, px, pz, id);
  }
  for (const k of kanten) {
    if (k.l < 8) continue;
    const x = k.x + k.dx * k.l * 0.5,
      z = k.z + k.dz * k.l * 0.5,
      saat = Math.round(x * 7) + Math.round(z * 13);
    const w = zufall(saat + 2);
    if (k.art === 'track' || k.art === 'service') {
      if (w < 0.038) neben(w < 0.019 ? 'schuppen' : 'mauer', k, x, z, saat);
      else if (w > 0.945) neben('unrat', k, x, z, saat);
    } else if (w < 0.082) neben('wagen', k, x, z, saat);
  }
  // Erst nach dem Bestand, damit die zusätzlichen Blechreste keinen
  // bisherigen Fundort oder Kollisionskreis verdrängen. Keine Kampfplätze.
  if (DORFHEUTE_AN && region==='oental') for (const k of kanten) {
    if(k.art!=='service' || k.l<12) continue;
    const x=k.x+k.dx*k.l/2, z=k.z+k.dz*k.l/2;
    const nah=tabu.filter(([u,v],i)=>nutzung(i) && Math.hypot(u-x,v-z)<materiallager.einzugM);
    if(nah.length<2) continue;
    const saat=Math.round(x*7+z*13);
    const winkel=Math.atan2(k.dx,k.dz)+(zufall(saat)>.5?Math.PI:0);
    // Entlang der Zufahrt zuerst die ebene Seite zum Hof hin prüfen.
    const seite = nah.reduce((sum,[u,v])=>sum+((u-x)*k.dz-(v-z)*k.dx),0)>0?1:-1;
    // Der längere Kombi braucht eine eigene Standprobe. Den Stellplatz auf
    // derselben Zufahrt ermitteln wie die übrigen Teileträger. Das Heck
    // steht im Gras, die Front schräg (22° zur Normalen) zum Fahrbahnrand.
    const wx=x+k.dx*6+k.dz*(k.halb+3.8)*seite, wz=z+k.dz*6-k.dx*(k.halb+3.8)*seite;
    if (Math.hypot(wx-dorf.muster.wrack[0],wz-dorf.muster.wrack[1])<.05) {
      const gier=Math.atan2(-seite*k.dz,seite*k.dx);
      if (setze('wagen',wx,wz,gier+KOMBI_SCHRAEGE,saat,true,true)) continue;
    }
    suche: for(const s of [seite,-seite]) for(const ab of [k.halb+5.4,k.halb+3.8,k.halb+2.6]) {
      for(const delta of [3,0,-3,6,-6]) {
        const px=x+k.dx*delta+k.dz*ab*s, pz=z+k.dz*delta-k.dx*ab*s;
        if (setze('wagen',px,pz,winkel,saat,true)) break suche;
      }
    }
  }
  return rest;
}

/** Massive Seiten und Fahrzeuge sperren den Durchgang, die offenen Hütten und Mauerecken bleiben begehbar. */
export function restHindernisse(liste: readonly Siedlungsrest[]) {
  const aus: [number, number, number][] = [];
  for (const o of liste) {
    if (o.ausgeschlachtet) continue;
    const c = Math.cos(o.winkel),
      s = Math.sin(o.winkel);
    const kreis = (x: number, z: number, r: number) => aus.push([o.x + x * c + z * s, o.z - x * s + z * c, r]);
    if (o.art === 'bus' || o.art === 'wagen') {
      const [b, l] = HALBMASSE[o.art],
        r = b * 0.85;
      for (let z = -(l - r); z <= l - r + 0.01; z += (l - r) / 3) kreis(0, z, r);
    } else if (o.art === 'schuppen' || o.art === 'mauer') {
      for (let z = -1.9; z <= 1.91; z += 0.38) kreis(-1.47, z, 0.16);
      for (let x = -1.45; x < 1.6; x += 0.38) kreis(x, -1.8, 0.16);
      if (o.art === 'schuppen') kreis(1.48, 1.8, 0.14);
    }
  }
  return aus;
}
