/** Druckplatte aus den geladenen Regionsdaten. Keine Beute-, Revier- oder Ortsdaten. */
import type { Biom, Weltdaten } from '../world/osm.js';
import { weltZuKarte, type Kartenmarke } from './karte.js';
import { hoehenlinie, zeichneKartenwissen, type Kartenwissen } from './kartenwissen.js';

type Punkt = { x: number; z: number };
type Masse = { breite: number; tiefe: number };
type Stift = CanvasRenderingContext2D;

// Gestalterische Setzungen in Druckpixeln. Die Anzeige skaliert auf das Seitenverhältnis der Region.
export const KANTE = 1536;
export const TINTE = { blatt: '#81251f', pegel: '#26435a' };
const FLAECHE: Record<Biom, string> = {
  wald: '#656945', wiese: '#b2ae80', fels: '#afa18c', gebuesch: '#898957',
  acker: '#c7ae83', wasser: '#798e97', moor: '#898669', industrie: '#b0a392',
  siedlung: '#c2b197', ruine: '#a29483', unbekannt: '#c8b99a',
};

interface Spur {
  zuletzt?: Punkt;
  punkte: Map<string, Punkt>;
  striche: Map<string, [Punkt, Punkt]>;
}
const wege = new WeakMap<Weltdaten, Spur>();
const platten = new WeakMap<Weltdaten, HTMLCanvasElement>();
const folien = new WeakMap<Weltdaten, { schluessel: string; folie: HTMLCanvasElement }>();

/** Nur die laufende Sitzung. Der Spielstand belegt Funde und Besuche, aber keinen Weg dazwischen.
 * Bei 1 s Abtastung als Zeichenregel höchstens 20 m verbinden (Versetzen auslassen).
 * 5 m Raster begrenzt die Einträge auch bei vielen Runden über denselben Weg. */
export function vermerkeWeg(welt: Weltdaten, ort: Punkt): void {
  if (!Number.isFinite(ort.x) || !Number.isFinite(ort.z)) return;
  let spur = wege.get(welt);
  if (!spur) {
    spur = { punkte: new Map(), striche: new Map() };
    wege.set(welt, spur);
  }
  const feld = (p: Punkt) => Math.round(p.x / 5) + ',' + Math.round(p.z / 5);
  const a = spur.zuletzt, b = { x: ort.x, z: ort.z };
  const ende = feld(b);
  spur.punkte.set(ende, b);
  spur.zuletzt = b;
  if (!a || Math.hypot(b.x - a.x, b.z - a.z) > 20) return;
  const start = feld(a);
  if (start !== ende) spur.striche.set(start < ende ? start + ':' + ende : ende + ':' + start, [a, b]);
}

export function begangen(welt: Weltdaten, marken: readonly Kartenmarke[]) {
  const spur = wege.get(welt);
  return {
    punkte: [...(spur?.punkte.values() ?? []), ...marken.filter(m => m.art !== 'ziel')],
    striche: [...(spur?.striche.values() ?? [])],
  };
}

/** Äquidistanz in m als Drucksetzung. Für die flache Moorregion engere Linien. */
export function hoehenstufen(welt: Pick<Weltdaten, 'hoeheMin' | 'hoeheMax'>) {
  const schritt = welt.hoeheMax - welt.hoeheMin < 100 ? 5 : 20;
  const stufen: { meter: number; haupt: boolean }[] = [];
  for (let h = Math.ceil(welt.hoeheMin / schritt) * schritt; h <= welt.hoeheMax; h += schritt) {
    stufen.push({ meter: h, haupt: h % (5 * schritt) === 0 });
  }
  return stufen;
}

function druckplatte(c: Stift, welt: Weltdaten, masse: Masse) {
  let keim = 1609;
  const wurf = () => (keim = (Math.imul(1664525, keim) + 1013904223) >>> 0) / 4294967296;
  const [sued, west, nord, ost] = welt.bbox;
  function linie(punkte: [number, number][]) {
    punkte.forEach(([lat, lon], i) => {
      const x = (lon - west) / (ost - west) * KANTE, y = (nord - lat) / (nord - sued) * KANTE;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    });
  }
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = FLAECHE.unbekannt;
  c.fillRect(0, 0, KANTE, KANTE);
  // Auch Regionen ohne Flächenpolygone haben ein Biomraster. Gleiche Nachbarn gemeinsam drucken.
  const zelle = KANTE / welt.biome.length;
  welt.biome.forEach((reihe, j) => {
    for (let i = 0; i < reihe.length;) {
      const anfang = i, biom = reihe[i++];
      while (i < reihe.length && reihe[i] === biom) i++;
      if (biom === 'unbekannt') continue;
      c.fillStyle = FLAECHE[biom];
      c.fillRect(anfang * zelle, j * zelle, (i - anfang) * zelle, zelle);
    }
  });
  // Dieselbe Priorität wie im Biomraster. Die Polygone bewahren Waldränder und Lichtungen.
  for (let i = welt.flaechen.length - 1; i >= 0; i--) {
    const f = welt.flaechen[i];
    if (f.biom === 'unbekannt') continue;
    c.fillStyle = FLAECHE[f.biom];
    c.beginPath();
    linie(f.punkte);
    f.loecher?.forEach(linie);
    c.fill('evenodd');
  }

  // Kleine Schraffurzeichen in echten Waldzellen, keine zusätzlichen Bäume im Spiel.
  c.fillStyle = '#303d27a6';
  c.strokeStyle = '#2c3324a1';
  c.lineWidth = 1;
  welt.biome.forEach((reihe, j) => reihe.forEach((biom, i) => {
    if (biom !== 'wald' || wurf() > .15) return;
    const x = (i + wurf()) * zelle, y = (j + wurf()) * zelle, b = 3 + wurf() * 5;
    c.beginPath();
    c.moveTo(x, y - 1.8 * b);
    c.lineTo(x + .72 * b, y - .2 * b);
    c.lineTo(x + .42 * b, y - .38 * b);
    c.lineTo(x + b, y + b);
    c.lineTo(x, y + .66 * b);
    c.lineTo(x - b, y + b);
    c.lineTo(x - .42 * b, y - .38 * b);
    c.lineTo(x - .72 * b, y - .2 * b);
    c.closePath();
    c.fill();
    c.stroke();
  }));

  const raster = KANTE / welt.hoehen.length;
  for (const { meter, haupt } of hoehenstufen(welt)) {
    c.strokeStyle = haupt ? '#3d3326c9' : '#4438298c';
    c.lineWidth = haupt ? 2 : 1.25;
    c.beginPath();
    for (const [x, y, u, v] of hoehenlinie(welt.hoehen, meter)) {
      c.moveTo((x + .5) * raster, (y + .5) * raster);
      c.lineTo((u + .5) * raster, (v + .5) * raster);
    }
    c.stroke();
  }

  // Kartensignaturen mit Mindeststrich für kleine Bäche und Pfade.
  function band(punkte: [number, number][], breite: number, farbe: string, rand: string) {
    c.beginPath();
    linie(punkte);
    c.lineWidth = breite + 2;
    c.strokeStyle = rand;
    c.stroke();
    c.lineWidth = breite;
    c.strokeStyle = farbe;
    c.stroke();
  }
  const pixel = KANTE / masse.breite;
  for (const l of welt.linien) band(l.punkte, Math.max(2, l.breite * pixel), '#91a5a9', '#33494f');
  c.setLineDash([6, 6]);
  c.strokeStyle = '#42311fc7';
  c.lineWidth = 2;
  for (const w of welt.wege) if (w.breite < 3) {
    c.beginPath();
    linie(w.punkte);
    c.stroke();
  }
  c.setLineDash([]);
  for (const w of welt.wege) if (w.breite >= 3) {
    band(w.punkte, Math.max(2, w.breite * pixel), w.breite >= 5 ? '#deb984' : '#d3bfa0', '#483d30');
  }
  c.fillStyle = '#874e39';
  c.strokeStyle = '#412e23';
  c.lineWidth = 1.5;
  for (const haus of welt.gebaeude) {
    c.beginPath();
    linie(haus.punkte);
    c.fill();
    c.stroke();
  }
  // Zweifarbiger, ortsfester Druckabrieb.
  for (const tinte of ['#3728152d', '#fff8d942']) {
    c.fillStyle = tinte;
    for (let i = 0; i < 30000; i++) c.fillRect(wurf() * KANTE, wurf() * KANTE, 1 + 4 * wurf(), 1);
  }
}

/** Auf der durchsichtigen Folie nur Wissen aus dem aktuellen Beutel. Die Pegellinien brauchen
 * denselben Höhenraster-Durchlauf wie die Druckplatte, daher nur beim Blattwechsel zeichnen. */
function zeichneFolie(c: Stift, welt: Weltdaten, wissen: Kartenwissen) {
  if (!wissen.pegel.length && !wissen.zeichnungen.length) return;
  const schluessel = JSON.stringify([wissen.pegel, wissen.zeichnungen.map(z => z.gegenstand)]);
  let stand = folien.get(welt);
  if (stand?.schluessel !== schluessel) {
    const folie = c.canvas.ownerDocument.createElement('canvas');
    folie.width = folie.height = KANTE;
    const stift = folie.getContext('2d');
    if (!stift) return;
    zeichneKartenwissen(stift, welt, KANTE, wissen, TINTE);
    stand = { schluessel, folie };
    folien.set(welt, stand);
  }
  c.drawImage(stand.folie, 0, 0);
}

/** Druckplatte nur einmal je Weltdatensatz, persönliche Einzeichnungen darüber. */
export function zeichneWanderkarte(c: Stift, welt: Weltdaten, masse: Masse, marken: Kartenmarke[], wissen: Kartenwissen) {
  let grund = platten.get(welt);
  if (!grund) {
    grund = c.canvas.ownerDocument.createElement('canvas');
    grund.width = grund.height = KANTE;
    const stift = grund.getContext('2d');
    if (!stift) return;
    druckplatte(stift, welt, masse);
    platten.set(welt, grund);
  }
  c.drawImage(grund, 0, 0);
  const { punkte, striche } = begangen(welt, marken);
  // §4.1: etwa 150 m um den begangenen Weg. Blass bleibt lesbar wie auf der bisherigen Karte.
  const schleier = c.canvas.ownerDocument.createElement('canvas');
  schleier.width = schleier.height = welt.biome.length;
  const maske = schleier.getContext('2d');
  if (maske) {
    maske.fillStyle = '#c9b99ec2';
    maske.fillRect(0, 0, schleier.width, schleier.height);
    maske.globalCompositeOperation = 'destination-out';
    const radius = 150 * schleier.width / masse.breite;
    const verlauf = maske.createRadialGradient(0, 0, radius * .55, 0, 0, radius);
    verlauf.addColorStop(0, '#000');
    verlauf.addColorStop(1, '#0000');
    maske.fillStyle = verlauf;
    for (const p of punkte) {
      const [x, y] = weltZuKarte(p.x, p.z, schleier.width, masse.breite, masse.tiefe);
      maske.setTransform(1, 0, 0, masse.breite / masse.tiefe, x, y);
      maske.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    }
    c.drawImage(schleier, 0, 0, KANTE, KANTE);
  }
  zeichneFolie(c, welt, wissen);
  const punkt = (p: Punkt) => weltZuKarte(p.x, p.z, KANTE, masse.breite, masse.tiefe);
  c.save();
  c.lineCap = 'round';
  c.beginPath();
  for (const [a, b] of striche) {
    c.moveTo(...punkt(a));
    c.lineTo(...punkt(b));
  }
  c.lineWidth = 11;
  c.strokeStyle = '#f2e3be91';
  c.stroke();
  c.lineWidth = 6;
  c.strokeStyle = TINTE.blatt;
  c.stroke();
  c.restore();
}
