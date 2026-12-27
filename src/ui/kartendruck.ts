/** Druckplatte aus den geladenen Regionsdaten. Keine Beute-, Revier- oder Ortsdaten. */
import { fahrbahnbreite, type Biom, type Weltdaten } from '../world/osm.js';
import type { Kartenmarke } from './karte.js';
import { hoehenlinie, zeichneKartenwissen, type Kartenwissen } from './kartenwissen.js';
import { druckpunkt, HOEHE, KANTE, kartenausschnitt, schummerung, UMKREIS, type Ausschnitt } from './kartenausschnitt.js';

type Punkt = { x: number; z: number };
type Masse = { breite: number; tiefe: number };
type Stift = CanvasRenderingContext2D;

// Gestalterische Setzungen in Druckpixeln und sRGB.
export const SCHLEIER = '#c9b99e73';
export const TINTE = { blatt: '#81251f', pegel: '#26435a' };
export const FLAECHE: Record<Biom, string> = {
  wald: '#374d2c', wiese: '#c2b680', fels: '#afa18c', gebuesch: '#898957',
  acker: '#c7ae83', wasser: '#527f9a', moor: '#898669', industrie: '#b0a392',
  siedlung: '#c2b197', ruine: '#a29483', unbekannt: '#c8b99a',
};

interface Spur {
  zuletzt?: Punkt;
  punkte: Map<string, Punkt>;
  striche: Map<string, [Punkt, Punkt]>;
}
const wege = new WeakMap<Weltdaten, Spur>();
const isolinien = new WeakMap<Weltdaten, ReturnType<typeof gelaendelinien>>();
const platten = new WeakMap<Weltdaten, { schluessel: string; grund: HTMLCanvasElement }>();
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

function gelaendelinien(welt: Weltdaten) {
  return hoehenstufen(welt).map(stufe => ({ ...stufe, strecken: hoehenlinie(welt.hoehen, stufe.meter) }));
}

function druckplatte(c: Stift, welt: Weltdaten, masse: Masse, a: Ausschnitt) {
  const [links, oben] = druckpunkt(a, { x: -masse.breite / 2, z: -masse.tiefe / 2 });
  const pixel = KANTE / a.breite;
  const breite = masse.breite * pixel, hoehe = masse.tiefe * pixel;
  let keim = 1609;
  const wurf = () => (keim = (Math.imul(1664525, keim) + 1013904223) >>> 0) / 4294967296;
  const [sued, west, nord, ost] = welt.bbox;
  function linie(punkte: [number, number][]) {
    punkte.forEach(([lat, lon], i) => {
      const x = links + (lon - west) / (ost - west) * breite, y = oben + (nord - lat) / (nord - sued) * hoehe;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    });
  }
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = FLAECHE.unbekannt;
  c.fillRect(0, 0, KANTE, HOEHE);
  c.save();
  c.beginPath();
  c.rect(links, oben, breite, hoehe);
  c.clip();
  // Auch Regionen ohne Flächenpolygone haben ein Biomraster. Gleiche Nachbarn gemeinsam drucken.
  const bx = breite / welt.biome.length, by = hoehe / welt.biome.length;
  welt.biome.forEach((reihe, j) => {
    for (let i = 0; i < reihe.length;) {
      const anfang = i, biom = reihe[i++];
      while (i < reihe.length && reihe[i] === biom) i++;
      if (biom === 'unbekannt') continue;
      c.fillStyle = FLAECHE[biom];
      c.fillRect(links + anfang * bx, oben + j * by, (i - anfang) * bx + 1, by + 1);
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

  // Zentrale Differenzen im tatsächlichen Höhenraster, Lücken ohne Schummerung.
  const h = welt.hoehen, rx = breite / h.length, ry = hoehe / h.length;
  const dx = masse.breite / h.length, dz = masse.tiefe / h.length;
  // Beim Vergrößern zwischen den Zellmitten interpolieren, sonst entstehen
  // an steilen Hängen Treppen von bis zu einer ganzen Rasterzelle.
  const relief = c.canvas.ownerDocument.createElement('canvas');
  relief.width = relief.height = h.length;
  const hang = relief.getContext('2d');
  if (hang && h.length > 2) {
    for (let j = 1; j < h.length - 1; j++) {
      const y = oben + j * ry;
      if (y + 2 * ry < 0 || y - ry > HOEHE) continue;
      for (let i = 1; i < h[j].length - 1; i++) {
        const x = links + i * rx;
        if (x + 2 * rx < 0 || x - rx > KANTE) continue;
        const licht = schummerung((h[j][i + 1] - h[j][i - 1]) / (2 * dx), (h[j + 1][i] - h[j - 1][i]) / (2 * dz));
        if (!Number.isFinite(licht)) continue;
        hang.globalAlpha = Math.abs(licht - Math.SQRT1_2) * .58;
        hang.fillStyle = licht < Math.SQRT1_2 ? '#211e18' : '#fff3c9';
        hang.fillRect(i, j, 1, 1);
      }
    }
    c.drawImage(relief, links, oben, breite, hoehe);
  }

  // Kleine Schraffurzeichen in echten Waldzellen, keine zusätzlichen Bäume im Spiel.
  c.fillStyle = '#202f1ac9';
  c.strokeStyle = '#b7b17e9e';
  c.lineWidth = 1;
  welt.biome.forEach((reihe, j) => reihe.forEach((biom, i) => {
    if (biom !== 'wald' || wurf() > Math.min(.85, bx * by / 430)) return;
    const x = links + (i + wurf()) * bx, y = oben + (j + wurf()) * by, b = 5 + wurf() * 5;
    if (x < -10 || x > KANTE + 10 || y < -10 || y > HOEHE + 20) return;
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

  const zahlen: { x: number; y: number; meter: number; haupt: boolean }[] = [];
  const linien = isolinien.get(welt) ?? gelaendelinien(welt);
  isolinien.set(welt, linien);
  for (const { meter, haupt, strecken } of linien) {
    c.strokeStyle = haupt ? '#3d3326c9' : '#4438298c';
    c.lineWidth = haupt ? 2 : 1.25;
    c.beginPath();
    for (const [x, y, u, v] of strecken) {
      const px = links + (x + .5) * rx, py = oben + (y + .5) * ry;
      if (px < -rx || px > KANTE + rx || py < -ry || py > HOEHE + ry) continue;
      c.moveTo(px, py);
      c.lineTo(links + (u + .5) * rx, oben + (v + .5) * ry);
      if (px > 60 && px < KANTE - 60 && py > 42 && py < HOEHE - 42) zahlen.push({ x: px, y: py, meter, haupt });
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

  for (const l of welt.linien) band(l.punkte, Math.max(3, l.breite * pixel), FLAECHE.wasser, '#243640');
  c.setLineDash([6, 6]);
  c.strokeStyle = '#42311fc7';
  c.lineWidth = 2;
  for (const w of welt.wege) if (fahrbahnbreite(w) < 3) {
    c.beginPath();
    linie(w.punkte);
    c.stroke();
  }
  c.setLineDash([]);
  for (const w of welt.wege) {
    const meter = fahrbahnbreite(w);
    if (meter < 3) continue;
    band(w.punkte, Math.max(2, meter * pixel), meter >= 5 ? '#deb984' : '#d3bfa0', '#483d30');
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
  // Höhen in m ü. NN genau an den Isolinien, Hauptlinien zuerst. Lichthof auf Wald.
  c.font = 'italic 600 26px "Brach Jost", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 5;
  c.strokeStyle = '#d7c698';
  c.fillStyle = '#271f17';
  const gesetzt: { x: number; y: number }[] = [];
  for (const haupt of [true, false]) for (const ort of zahlen) {
    if (haupt !== ort.haupt || gesetzt.some(p => Math.hypot(p.x - ort.x, p.y - ort.y) < 280)) continue;
    c.strokeText(String(ort.meter), ort.x, ort.y);
    c.fillText(String(ort.meter), ort.x, ort.y);
    gesetzt.push(ort);
  }
  c.restore();
  // Unregelmäßige abgeschabte Fasern am Blattrand, in Druckpixeln.
  for (const [breite, hoehe] of [[KANTE, HOEHE], [HOEHE, KANTE]]) {
    for (let x = 0; x < breite; x += 2) {
      for (const seite of [0, 1]) {
        const abrieb = 3 + wurf() * 10 + Math.max(0, 22 - Math.min(x, breite - x)) * .7;
        c.fillStyle = wurf() < .5 ? '#38271cb0' : '#f4d398af';
        const y = seite ? hoehe - abrieb : 0;
        if (breite === KANTE) c.fillRect(x, y, 3, abrieb);
        else c.fillRect(y, x, abrieb, 3);
      }
    }
  }
  // Zweifarbiger, ortsfester Druckabrieb.
  for (const tinte of ['#3728152d', '#fff8d942']) {
    c.fillStyle = tinte;
    for (let i = 0; i < 30000; i++) c.fillRect(wurf() * KANTE, wurf() * HOEHE, 1 + 4 * wurf(), 1);
  }
}

/** Auf der durchsichtigen Folie nur Wissen aus dem aktuellen Beutel. Die Pegellinien brauchen
 * denselben Höhenraster-Durchlauf wie die Druckplatte, daher nur beim Blattwechsel zeichnen. */
function zeichneFolie(c: Stift, welt: Weltdaten, wissen: Kartenwissen, masse: Masse, a: Ausschnitt) {
  if (!wissen.pegel.length && !wissen.zeichnungen.length) return;
  const schluessel = JSON.stringify([a, wissen.pegel, wissen.zeichnungen.map(z => z.gegenstand)]);
  let stand = folien.get(welt);
  if (stand?.schluessel !== schluessel) {
    const folie = c.canvas.ownerDocument.createElement('canvas');
    folie.width = KANTE;
    folie.height = HOEHE;
    const stift = folie.getContext('2d');
    if (!stift) return;
    const [x, y] = druckpunkt(a, { x: -masse.breite / 2, z: -masse.tiefe / 2 });
    stift.setTransform(masse.breite / a.breite, 0, 0, masse.tiefe / a.breite, x, y);
    zeichneKartenwissen(stift, welt, KANTE, wissen, TINTE, a.breite / masse.breite);
    stand = { schluessel, folie };
    folien.set(welt, stand);
  }
  c.drawImage(stand.folie, 0, 0);
}

/** Pro Welt den letzten Ausschnitt halten. Besuchte Orte und Weg bleiben unabhängig vom Gelände. */
export function zeichneWanderkarte(c: Stift, welt: Weltdaten, masse: Masse, marken: Kartenmarke[], wissen: Kartenwissen) {
  const { punkte, striche } = begangen(welt, marken);
  const a = kartenausschnitt(masse, punkte);
  const schluessel = JSON.stringify(a);
  let platte = platten.get(welt);
  if (platte?.schluessel !== schluessel) {
    const grund = c.canvas.ownerDocument.createElement('canvas');
    grund.width = KANTE;
    grund.height = HOEHE;
    const stift = grund.getContext('2d');
    if (!stift) return;
    druckplatte(stift, welt, masse, a);
    platte = { schluessel, grund };
    platten.set(welt, platte);
  }
  c.drawImage(platte.grund, 0, 0);
  // Unbegangenes behält Relief und Grunddruck. Private Einträge nur im bekannten Teil.
  const schleier = c.canvas.ownerDocument.createElement('canvas');
  schleier.width = KANTE / 4;
  schleier.height = HOEHE / 4;
  const maske = schleier.getContext('2d');
  if (maske) {
    maske.fillStyle = SCHLEIER;
    maske.fillRect(0, 0, schleier.width, schleier.height);
    maske.globalCompositeOperation = 'destination-out';
    const radius = UMKREIS * schleier.width / a.breite;
    const verlauf = maske.createRadialGradient(0, 0, radius * .75, 0, 0, radius);
    verlauf.addColorStop(0, '#000');
    verlauf.addColorStop(1, '#0000');
    maske.fillStyle = verlauf;
    for (const p of punkte) {
      const [x, y] = druckpunkt(a, p);
      maske.setTransform(1, 0, 0, 1, x / 4, y / 4);
      maske.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    }
    c.drawImage(schleier, 0, 0, KANTE, HOEHE);
  }
  c.save();
  if (wissen.pegel.length || wissen.zeichnungen.length) {
    c.save();
    c.beginPath();
    const r = UMKREIS * KANTE / a.breite;
    for (const p of punkte) {
      const [x, y] = druckpunkt(a, p);
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, 2 * Math.PI);
    }
    c.clip();
    zeichneFolie(c, welt, wissen, masse, a);
    c.restore();
  }
  c.lineCap = 'round';
  c.beginPath();
  for (const [von, bis] of striche) {
    c.moveTo(...druckpunkt(a, von));
    c.lineTo(...druckpunkt(a, bis));
  }
  c.lineWidth = 11;
  c.strokeStyle = '#f2e3be91';
  c.stroke();
  c.lineWidth = 6;
  c.strokeStyle = TINTE.blatt;
  c.stroke();
  c.restore();
}
