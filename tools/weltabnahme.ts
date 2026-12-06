/** D538: Räumliche Stichprobe aus den spielbaren Karten. Aufruf: npx tsx tools/weltabnahme.ts [--alle-orte] */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Fragment, Ort, Regent, Region } from '../src/data/schema.js';
import { baueKollision } from '../src/spieler/kollision.js';
import { baueHoehenfeld, hoeheAufFlaeche } from '../src/world/lod.js';
import { entpackeWelt, fahrbahnbreite, type Biom } from '../src/world/osm.js';

type Punkt = readonly [number, number];
type Art = 'siedlung' | 'strasse' | 'wald' | 'offenland' | 'ufer' | 'hang' | 'moor' | 'story';
interface Blick {
  x: number;
  z: number;
  winkel: number;
  art: Art;
  blickweite: number;
  blickhoehe?: number;
  guete: number;
  quelle?: string;
}

const RASTER = 3;
const RAND_M = 42;
const ABSTAND_M = 300;
const EBEN = Math.PI / 180;
const RICHTUNGEN = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);
const meter = (x: number) => Number(x.toFixed(2));
const qr = (p: Blick, x: number, z: number) => (p.x - x) ** 2 + (p.z - z) ** 2;
const offeneBiome: readonly Biom[] = ['wiese', 'acker', 'gebuesch', 'unbekannt'];

function dateien<T>(ordner: string, schema: { parse(wert: unknown): T }): T[] {
  return readdirSync(ordner).filter(d => d.endsWith('.json')).sort().map(d =>
    schema.parse(JSON.parse(readFileSync(join(ordner, d), 'utf8'))));
}

const orte = dateien('content/orte', Ort);
const fragmente = dateien('content/fragmente', Fragment);
const regenten = dateien('content/regenten', Regent);

function regionSichten(region: Region, alleOrte: boolean) {
  const welt = entpackeWelt(JSON.parse(readFileSync(`public/world/${region.id}.json`, 'utf8')).welt);
  if (!welt.bbox.every((v, i) => v === region.bbox[i])) throw Error(`${region.id}: Welt und Regionsgrenzen weichen voneinander ab.`);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const { breiteMeter: breite, tiefeMeter: tiefe } = feld;
  const [sued, west, nord, ost] = welt.bbox;
  const xz = ([lat, lon]: Punkt): Punkt => [((lon - west) / (ost - west) - .5) * breite,
    ((nord - lat) / (nord - sued) - .5) * tiefe];
  const kollision = baueKollision([], welt, breite, tiefe, []);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const neigung = (x: number, z: number, radius: number) =>
    Math.hypot(boden(x + radius, z) - boden(x - radius, z), boden(x, z + radius) - boden(x, z - radius)) / (2 * radius);
  const trocken = (x: number, z: number) => feld.wasserTiefe(x, z) <= .04;
  const innen = (x: number, z: number) => Math.abs(x) < breite / 2 - RAND_M && Math.abs(z) < tiefe / 2 - RAND_M;
  const randabstand = (x: number, z: number) => Math.min(breite / 2 - Math.abs(x), tiefe / 2 - Math.abs(z));
  const frei = (x: number, z: number) => {
    if (!innen(x, z) || !trocken(x, z) || neigung(x, z, 2) > .52) return false;
    const [fx, fz] = kollision.schiebeRaus(x, z);
    return Math.hypot(fx - x, fz - z) < .02;
  };
  const gehlaenge = (x: number, z: number, winkel: number) => {
    const dx = -Math.sin(winkel), dz = -Math.cos(winkel);
    for (const ab of [3, 10, 20, 34, 52, 72]) if (!frei(x + dx * ab, z + dz * ab)) return ab;
    return 72;
  };
  const panoramablick = (x: number, z: number, art: Art): number => {
    let beste = { winkel: 0, wert: -Infinity };
    for (const winkel of RICHTUNGEN) {
      const dx = -Math.sin(winkel), dz = -Math.cos(winkel);
      const weg = gehlaenge(x, z, winkel);
      const biomFern = feld.biom(x + dx * 54, z + dz * 54);
      const tal = (boden(x, z) - boden(x + dx * 70, z + dz * 70)) / 3;
      const wert = weg + Math.max(-15, Math.min(20, tal)) + (offeneBiome.includes(biomFern) ? 5 : 0)
        + (art === 'moor' && biomFern === 'moor' ? 23 : 0);
      if (wert > beste.wert) beste = { winkel, wert };
    }
    return beste.winkel;
  };
  const kandidaten: Blick[] = [];
  let meterWege = 0;
  // Die OSM-Teilsegmente liefern Blickrichtung, Wegart und eine reproduzierbare Freifläche.
  for (const weg of welt.wege) {
    const punkte = weg.punkte.map(xz);
    for (let i = 1; i < punkte.length; i++) {
      const [ax, az] = punkte[i - 1], [bx, bz] = punkte[i];
      const lx = bx - ax, lz = bz - az, laenge = Math.hypot(lx, lz);
      meterWege += laenge;
      if (laenge < 8) continue;
      const winkel = Math.atan2(-lx, -lz);
      for (let t = 0; t < 1; t += 50 / laenge) {
        const x = ax + lx * t, z = az + lz * t;
        if (!frei(x, z)) continue;
        const gerade = gehlaenge(x, z, winkel), zurueck = gehlaenge(x, z, winkel + Math.PI);
        if (Math.max(gerade, zurueck) < 20) continue;
        const biom = feld.biom(x, z);
        const art = biom === 'siedlung' || biom === 'industrie' ? 'siedlung' : 'strasse';
        kandidaten.push({ x, z, art, winkel: gerade >= zurueck ? winkel : winkel + Math.PI,
          blickweite: 38, guete: Math.max(gerade, zurueck) / 8 + Math.min(fahrbahnbreite(weg), 8) * .5,
          quelle: weg.quelle?.osmId ? `osm-way:${weg.quelle.osmId}` : `osm-weg:${weg.art}` });
      }
    }
  }
  // Rasterdaten werden vollständig gezählt und in kleinem Abstand für Sichtpunkte abgetastet.
  const biome: Partial<Record<Biom, number>> = {};
  for (const reihe of welt.biome) for (const biom of reihe) biome[biom] = (biome[biom] ?? 0) + 1;
  for (let z = -tiefe / 2 + 25; z < tiefe / 2; z += 45) {
    for (let x = -breite / 2 + 25; x < breite / 2; x += 45) {
      if (!frei(x, z)) continue;
      const biom = feld.biom(x, z);
      const hang = neigung(x, z, 16);
      const wasserblick = RICHTUNGEN.find(winkel => {
        const dx = -Math.sin(winkel), dz = -Math.cos(winkel);
        return [9, 18, 30].some(d => feld.wasserTiefe(x + d * dx, z + d * dz) > .12);
      });
      const art: Art = wasserblick !== undefined ? 'ufer' : biom === 'moor' ? 'moor'
        : hang >= .23 || biom === 'fels' ? 'hang' : biom === 'wald' ? 'wald' : biom === 'siedlung' ? 'siedlung' : 'offenland';
      if (art === 'offenland' && !offeneBiome.includes(biom)) continue;
      const winkel = wasserblick ?? panoramablick(x, z, art);
      kandidaten.push({ x, z, art, winkel, blickweite: art === 'ufer' ? 22 : 54,
        guete: gehlaenge(x, z, winkel) / 5 + (art === 'hang' ? hang * 20 : 2) });
    }
  }

  const story = [
    ...(region.enklave ? [{ id: 'enklave', ort: region.enklave.ort, klasse: 'enklave', vorrang: 0 }] : []),
    ...regenten.filter(r => r.region === region.id).map(r => ({ ...r, klasse: 'regent', vorrang: 1 })),
    ...orte.filter(o => o.region === region.id).map(o => ({ ...o, klasse: o.art, vorrang: o.art === 'zuflucht' ? 4 : 5 })),
    ...(region.verborgeneOrte ?? []).map(o => ({ ...o, klasse: 'entdeckung', vorrang: 2 })),
    ...fragmente.filter(f => f.region === region.id).map(f => ({ ...f, klasse: 'fragment', vorrang: 6 })),
  ].sort((a, b) => a.vorrang - b.vorrang);
  const benutzt = new Set<string>();
  const geklaert = new Set<string>();
  const gewaehlt: (Blick & { id: string })[] = [];
  for (const s of story) {
    if (!alleOrte && benutzt.has(s.klasse)) continue;
    const [tx, tz] = xz(s.ort);
    const optionen = [8, 14, 24, 40, 65].flatMap(d => RICHTUNGEN.map(winkel => ({
      x: tx + Math.sin(winkel) * d, z: tz + Math.cos(winkel) * d, winkel, blickweite: d,
    })));
    const blick = optionen.find(p => frei(p.x, p.z) && gehlaenge(p.x, p.z, p.winkel) >= 3);
    if (!blick) continue;
    const schluessel = `${s.klasse}-${s.id}`;
    gewaehlt.push({ ...blick, blickhoehe: boden(tx, tz) + 1.2, id: `story-${schluessel}`, art: 'story', guete: 0, quelle: s.id });
    benutzt.add(s.klasse);
    geklaert.add(schluessel);
  }

  const felder: string[] = [];
  for (let i = 0; i < RASTER; i++) for (let j = 0; j < RASTER; j++) {
    const x = ((j + .5) / RASTER - .5) * breite, z = ((i + .5) / RASTER - .5) * tiefe;
    const id = `feld-${i + 1}-${j + 1}`;
    const wert = (p: Blick) => p.guete - qr(p, x, z) / 4200
      - gewaehlt.filter(q => q.art === p.art).length * 5;
    const sicht = kandidaten.filter(p => Math.abs(p.x - x) < breite / (2 * RASTER)
      && Math.abs(p.z - z) < tiefe / (2 * RASTER)).sort((a, b) => wert(b) - wert(a))[0];
    if (sicht) gewaehlt.push({ ...sicht, id });
    felder.push(sicht ? id : `offen:${id}`);
  }
  for (const art of ['siedlung', 'strasse', 'wald', 'offenland', 'ufer', 'hang', 'moor'] as const) {
    const gleicherTyp = gewaehlt.filter(p => p.art === art);
    const bewerten = (p: Blick) => p.guete + Math.min(ABSTAND_M ** 2,
      ...gleicherTyp.map(q => qr(q, p.x, p.z))) / 4500
      + Math.min(500, randabstand(p.x, p.z)) / 35 - Math.abs(p.x / breite + p.z / tiefe) / 10;
    const bester = kandidaten.filter(p => p.art === art && gleicherTyp.every(q => qr(q, p.x, p.z) >= 30 ** 2))
      .sort((a,b) => bewerten(b) - bewerten(a))[0];
    if (bester) gewaehlt.push({ ...bester, id: `typ-${art}` });
  }

  const proben = gewaehlt.map(({ x, z, winkel, blickweite, blickhoehe, id, art, quelle }) => {
    const tx = x - Math.sin(winkel) * blickweite, tz = z - Math.cos(winkel) * blickweite;
    const y = boden(x, z) + 1.82, ty = blickhoehe ?? Math.max(y - 12, Math.min(y + 7, boden(tx, tz) + 1.2));
    // Für Zeitmessungen an einem Ufer oder vor einer Hütte entlang der freien Seite laufen.
    // Die feste Kamera blickt weiterhin auf das Motiv.
    const laufwinkel = gehlaenge(x, z, winkel) >= 34 ? winkel : panoramablick(x, z, art);
    const grad = meter((laufwinkel / EBEN + 360) % 360);
    const extra = `&region=${encodeURIComponent(region.id)}`;
    const kamera = [x - Math.sin(winkel) * .6, y, z - Math.cos(winkel) * .6, tx, ty, tz].map(meter).join(',');
    return { id: `${region.id}-${id}`, art, ort: [meter(x), meter(z), grad].join(','), extra,
      bildExtra: `${extra}&kamera=${kamera}&fov=48&zeit=0.26&kontur=0`, biom: feld.biom(x,z),
      ...(quelle ? { quelle } : {}) };
  });
  const arten = Object.fromEntries([...new Set(kandidaten.map(p => p.art))].sort().map(art =>
    [art, proben.filter(p => p.art === art).length]));
  return { region: region.id, name: region.name, abdeckung: {
    breiteM: meter(breite), tiefeM: meter(tiefe), wegeKm: meter(meterWege / 1000), gebaeude: welt.gebaeude.length,
    biomRasterzellen: biome, rasterfelder: felder, arten, storyOrte: story.length, storyProben: geklaert.size,
    storyOrteOhneProbe: story.map(s => `${s.klasse}-${s.id}`).filter(id => !geklaert.has(id)),
  }, proben };
}

const argumente = process.argv.slice(2);
if (argumente.some(a => a !== '--alle-orte')) throw Error('Aufruf: npx tsx tools/weltabnahme.ts [--alle-orte]');
const regionen = dateien('content/regions', Region).map(r => regionSichten(r, argumente.includes('--alle-orte')));
console.log(JSON.stringify({ regionen }, null, 2));
