/** Druckplatte aus den geladenen Regionsdaten. Keine Beute-, Revier- oder Ortsdaten. */
import { fahrbahnbreite, type Biom, type Weltdaten } from '../world/osm.js';
import { landdruck, umrisse, wasserstrich, type Ecke } from './kartenumriss.js';
import type { Kartenmarke } from './karte.js';
import { hoehenlinie, zeichneKartenwissen, type Kartenwissen } from './kartenwissen.js';
import { druckpunkt, HOEHE, KANTE, kartenausschnitt, schummerung, UMKREIS, type Ausschnitt } from './kartenausschnitt.js';

type Punkt = { x: number; z: number };
type Masse = { breite: number; tiefe: number };
type Stift = CanvasRenderingContext2D;

// Gestalterische Setzungen in Druckpixeln und sRGB.
export const SCHLEIER = '#b3ada73d';
export const TINTE = { blatt: '#81251f', pegel: '#26435a' };
export const FLAECHE: Record<Biom, string> = {
  wald: '#2c4023', wiese: '#b5a876', fels: '#988974', gebuesch: '#787a47',
  acker: '#b79b70', wasser: '#487fa4', moor: '#777657', industrie: '#9e917f',
  siedlung: '#b19b7c', ruine: '#8e7f6a', unbekannt: '#b39e7a',
};

interface Spur {
  zuletzt?: Punkt;
  punkte: Map<string, Punkt>;
  striche: Map<string, [Punkt, Punkt]>;
}
const wege = new WeakMap<Weltdaten, Spur>();
const raender = new WeakMap<Weltdaten, ReturnType<typeof umrisse>>();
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

/** Kleine Federzeichnung mit einseitiger Schraffur. Maße in Druckpixeln. */
function baum(c: Stift, x: number, y: number, b: number, form: number) {
  const spitze = x + (form - .5) * .55 * b;
  c.fillStyle = form < .55 ? '#202f1ac9' : '#596333b0';
  c.strokeStyle = '#1f291bd9';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(spitze, y - 1.85 * b);
  for (const seite of [1, -1]) {
    const ast = (i: number) => {
      const a = i / 2;
      c.lineTo(x + seite * (.55 + .45 * a) * b, y + (a * 1.6 - .55) * b);
    };
    for (let i = 0; i < 3; i++) {
      ast(seite > 0 ? i : 2 - i);
      if (i < 2) {
        const k = seite > 0 ? i : 1 - i;
        c.lineTo(x + seite * (.25 + .15 * k) * b, y + (.8 * k - .74) * b);
      }
    }
    if (seite > 0) c.lineTo(x, y + .74 * b);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = '#beb37c94';
  c.beginPath();
  c.moveTo(spitze, y - 1.5 * b);
  c.lineTo(x - .53 * b, y - .5 * b);
  c.moveTo(x, y - .45 * b);
  c.lineTo(x - .78 * b, y + .91 * b);
  c.stroke();
}

function druckplatte(c: Stift, welt: Weltdaten, masse: Masse, a: Ausschnitt) {
  const [links, oben] = druckpunkt(a, { x: -masse.breite / 2, z: -masse.tiefe / 2 });
  const pixel = KANTE / a.breite;
  const breite = masse.breite * pixel, hoehe = masse.tiefe * pixel;
  // Wie in osm.ts liegen die äußersten Stützpunkte auf der Gebietsgrenze.
  const bx = breite / (welt.biome[0].length - 1), by = hoehe / (welt.biome.length - 1);
  let keim = 1609;
  const wurf = () => (keim = (Math.imul(1664525, keim) + 1013904223) >>> 0) / 4294967296;
  const [sued, west, nord, ost] = welt.bbox;
  const projektion = ([lat, lon]: Ecke): Ecke =>
    [links + (lon - west) / (ost - west) * breite, oben + (nord - lat) / (nord - sued) * hoehe];
  function linie(punkte: Ecke[]) {
    punkte.forEach((ort, i) => {
      if (i) c.lineTo(...projektion(ort)); else c.moveTo(...projektion(ort));
    });
  }
  // Nur die Feder um die Ecke führen. Hausgrundrisse sind bereits
  // Polygone. Bachenden und Einmündungen müssen exakt zusammenfallen.
  const anschluss = new Set<string>();
  for (const { punkte } of welt.linien) if (punkte.length) {
    anschluss.add(String(punkte[0]));
    anschluss.add(String(punkte.at(-1)));
  }
  function feder(punkte: Ecke[]) {
    const p = punkte.map(projektion);
    if (p.length < 2) return;
    const radius = Math.min(6, .49 * Math.min(bx, by));
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i];
      if (anschluss.has(String(punkte[i]))) {
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
        continue;
      }
      const ansatz = ([u, v]: Ecke): Ecke => {
        const f = Math.min(.35, radius / Math.hypot(u - x, v - y));
        return [x + f * (u - x), y + f * (v - y)];
      };
      const vor = ansatz(p[(i + p.length - 1) % p.length]);
      if (i) c.lineTo(...vor); else c.moveTo(...vor);
      c.quadraticCurveTo(x, y, ...ansatz(p[(i + 1) % p.length]));
    }
  }
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = FLAECHE.unbekannt;
  c.fillRect(0, 0, KANTE, HOEHE);
  c.save();
  c.beginPath();
  c.rect(links, oben, breite, hoehe);
  c.clip();
  const grenzen = raender.get(welt) ?? umrisse(landdruck(welt));
  raender.set(welt, grenzen);
  const karte = ([i, j]: Ecke): Ecke => [links + (i - .5) * bx, oben + (j - .5) * by];
  function flaeche(ringe: Ecke[][]) {
    c.beginPath();
    for (const ring of ringe) {
      c.moveTo(...karte(ring[0]));
      for (let i = 1; i < ring.length; i++) c.lineTo(...karte(ring[i]));
      c.closePath();
    }
  }
  for (const [biom, ringe] of grenzen) {
    flaeche(ringe);
    c.fillStyle = FLAECHE[biom];
    c.fill('evenodd');
    c.strokeStyle = biom === 'wald' ? '#303820' : FLAECHE[biom];
    c.lineWidth = biom === 'wald' ? 1.6 : .8;
    c.stroke();
  }

  // Zentrale Differenzen im tatsächlichen Höhenraster, Lücken ohne Schummerung.
  const h = welt.hoehen, rx = breite / (h.length - 1), ry = hoehe / (h.length - 1);
  const dx = masse.breite / (h.length - 1), dz = masse.tiefe / (h.length - 1);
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
        // Druckkurve um die Ebene spreizen, Sonnenstand und Hang bleiben maßstäblich.
        hang.globalAlpha = .68 * Math.tanh(2.7 * Math.abs(licht - Math.SQRT1_2));
        hang.fillStyle = licht < Math.SQRT1_2 ? '#211e18' : '#fff3c9';
        hang.fillRect(i, j, 1, 1);
      }
    }
    c.drawImage(relief, links - rx / 2, oben - ry / 2, breite + rx, hoehe + ry);
  }

  const wald = grenzen.get('wald');
  if (wald) {
    flaeche(wald);
    c.save();
    c.clip('evenodd');
    // Unregelmäßige Gruppen im Bestand, unabhängig vom Abstand der Rasterpunkte.
    for (let i = 0; i < 1450; i++) {
      const x = wurf() * KANTE, y = wurf() * HOEHE;
      const anzahl = 2 + Math.floor(4 * wurf());
      for (let j = 0; j < anzahl; j++) {
        const px = x + 17 * j + wurf() * 9, py = y + wurf() * 28;
        const b = 5 + wurf() * 5, form = wurf();
        if (welt.biome[Math.round((py - oben) / by)]?.[Math.round((px - links) / bx)] === 'wald') {
          baum(c, px, py, b, form);
        }
      }
    }
    c.restore();
    // Entlang der Bogenlänge säumen einzelne Kronen die Grenze. Der Wald
    // liegt auch bei Lichtungen immer rechts vom gerichteten Rand.
    for (const ring of wald) {
      let rest = wurf() * 24;
      let [x, y] = karte(ring.at(-1)!);
      for (const punkt of ring) {
        const [u, v] = karte(punkt), dx = u - x, dy = v - y, laenge = Math.hypot(dx, dy);
        for (; rest < laenge; rest += 14 + wurf() * 23) {
          const px = x + (rest * dx - 3 * dy) / laenge, py = y + (rest * dy + 3 * dx) / laenge;
          if (px > -10 && px < KANTE + 10 && py > -10 && py < HOEHE + 20) {
            baum(c, px, py, 5 + wurf() * 4, wurf());
          }
        }
        rest -= laenge;
        x = u; y = v;
      }
    }
  }

  const zahlen: { x: number; y: number; meter: number; haupt: boolean }[] = [];
  const linien = isolinien.get(welt) ?? gelaendelinien(welt);
  isolinien.set(welt, linien);
  for (const { meter, haupt, strecken } of linien) {
    c.strokeStyle = haupt ? '#221b13f0' : '#2d241bd4';
    c.lineWidth = haupt ? 2.5 : 1.65;
    c.beginPath();
    for (const [x, y, u, v] of strecken) {
      const px = links + x * rx, py = oben + y * ry;
      if (px < -rx || px > KANTE + rx || py < -ry || py > HOEHE + ry) continue;
      c.moveTo(px, py);
      c.lineTo(links + u * rx, oben + v * ry);
      if (px > 60 && px < KANTE - 60 && py > 42 && py < HOEHE - 42) zahlen.push({ x: px, y: py, meter, haupt });
    }
    c.stroke();
  }

  // Kartensignaturen mit Mindeststrich für kleine Bäche und Pfade.
  c.setLineDash([6, 6]);
  c.strokeStyle = '#322416';
  c.lineWidth = 2.4;
  for (const w of welt.wege) if (fahrbahnbreite(w) < 3) {
    c.beginPath();
    linie(w.punkte);
    c.stroke();
  }
  c.setLineDash([]);
  // Erst alle Kanten, dann alle Fahrbahnen, damit Kreuzungen offen bleiben.
  for (const rand of [true, false]) for (const w of welt.wege) {
    const meter = fahrbahnbreite(w);
    if (meter < 3) continue;
    c.beginPath();
    linie(w.punkte);
    c.lineWidth = Math.max(3, meter * pixel) + (rand ? 3.6 : 0);
    c.strokeStyle = rand ? '#483d30' : meter >= 5 ? '#e5c285' : '#dfcca7';
    c.stroke();
  }
  c.fillStyle = '#874e39';
  c.strokeStyle = '#2c1e14';
  c.lineWidth = 2.2;
  for (const haus of welt.gebaeude) {
    c.beginPath();
    linie(haus.punkte);
    c.closePath();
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
  // Den Raum für die Höhenzahl nicht mit einem Bach teilen. Dafür
  // genügt das gröbere, mit den Gewässern gestempelte Originalraster.
  function amWasser(x: number, y: number) {
    const west = Math.max(0, Math.round((x - links - 46) / bx));
    const ost = Math.min(welt.biome[0].length - 1, Math.round((x - links + 46) / bx));
    const nord = Math.max(0, Math.round((y - oben - 24) / by));
    const sued = Math.min(welt.biome.length - 1, Math.round((y - oben + 24) / by));
    for (let j = nord; j <= sued; j++) for (let i = west; i <= ost; i++) {
      if (welt.biome[j][i] === 'wasser') return true;
    }
    return false;
  }
  const gesetzt: { x: number; y: number }[] = [];
  for (const haupt of [true, false]) for (const ort of zahlen) {
    if (haupt !== ort.haupt || gesetzt.some(p => Math.hypot(p.x - ort.x, p.y - ort.y) < 280) || amWasser(ort.x, ort.y)) continue;
    c.strokeText(String(ort.meter), ort.x, ort.y);
    c.fillText(String(ort.meter), ort.x, ort.y);
    gesetzt.push(ort);
  }
  // Zuerst sämtliche Ufer, dann die Wasserfarbe über die Nahtstellen,
  // auch über Straßenquerungen. Breiten aus osm.ts in m.
  for (const see of welt.flaechen) if (see.biom === 'wasser') {
    c.beginPath();
    linie(see.punkte);
    see.loecher?.forEach(linie);
    c.fillStyle = FLAECHE.wasser;
    c.fill('evenodd');
    c.strokeStyle = '#182a34';
    c.lineWidth = 3.6;
    c.stroke();
  }
  for (const rand of [true, false]) {
    c.strokeStyle = rand ? '#182a34' : FLAECHE.wasser;
    for (const bach of welt.linien) {
      c.beginPath();
      feder(bach.punkte);
      c.lineWidth = wasserstrich(bach.breite, pixel) + (rand ? 3.6 : 0);
      c.stroke();
    }
  }
  c.restore();
  // Derselbe Abrieb bei jedem Ausschnitt. Der erste senkrechte Falz trifft
  // im großen Querformat die Klebestreifen (Setzungen in Blattanteilen).
  keim = 1620;
  for (const tinte of ['#3728152d', '#fff8d942']) {
    c.fillStyle = tinte;
    for (let i = 0; i < 30000; i++) c.fillRect(wurf() * KANTE, wurf() * HOEHE, 1 + 4 * wurf(), 1);
  }
  for (const [breite, hoehe] of [[KANTE, HOEHE], [HOEHE, KANTE]]) {
    c.globalCompositeOperation = 'source-atop';
    const punkt = (x: number, y: number): Ecke => breite === KANTE ? [x, y] : [y, x];
    const falze = breite === KANTE ? [.37, .82] : [.5];
    for (const falz of falze) {
      let versatz = 0;
      c.beginPath();
      c.moveTo(...punkt(breite * falz, 0));
      for (let y = 2; y <= hoehe; y += 2) {
        versatz = .91 * versatz + (wurf() - .5) * 1.6;
        c.lineTo(...punkt(breite * falz + versatz + 6 * (.5 - y / hoehe), y));
      }
      for (const [staerke, farbe] of [[9, '#502e161f'], [3.8, '#3c230bb3'], [1.8, '#bf965abf']] as const) {
        c.lineWidth = staerke;
        c.strokeStyle = farbe;
        c.stroke();
      }
    }
    // Faserlagen parallel zur Kante. An Ecken und Knicken reißt das
    // Papier tiefer ein. Die äußerste Lage stanzt den Rand ganz aus.
    for (const seite of [0, 1]) {
      const rand = (x: number, tiefe: number) => punkt(x, seite ? hoehe - tiefe : tiefe);
      let riss = 0, kerbe = 0;
      const saum: Ecke[] = [];
      for (let x = 0; x <= breite; x += 2) {
        const ecke = Math.max(0, 78 - Math.min(x, breite - x));
        const falte = Math.max(0, ...falze.map(f => 26 - Math.abs(x - breite * f)));
        riss = .92 * riss + 4 * (wurf() - .5);
        kerbe = wurf() < .012 ? 7 + 10 * wurf() : Math.max(0, kerbe - 3);
        saum.push([x, Math.max(6, 11 + riss + .57 * ecke + .6 * falte + kerbe)]);
      }
      c.save();
      for (const [farbe, zusatz] of [['#482b1966', 11], ['#b4905bab', 4], ['#e1ba7fc9', 0], ['#50331cb0', -3], ['#000', -6]] as const) {
        c.beginPath();
        c.moveTo(...rand(0, 0));
        for (const [x, d] of saum) c.lineTo(...rand(x, d + zusatz + 3 * wurf()));
        c.lineTo(...rand(breite, 0));
        c.closePath();
        c.fillStyle = farbe;
        if (zusatz === -6) c.globalCompositeOperation = 'destination-out';
        c.fill();
      }
      c.restore();
    }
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

/** Viertelauflösung genügt für den Schleier. Jede Stelle zählt einmal nach
 * der Entfernung zum nächsten Besuch. Sonst brennen dichte Wegspuren und
 * doppelte Standorte einen harten Kreis in den Verlauf. */
function zeichneSchleier(c: Stift, a: Ausschnitt, punkte: Punkt[]) {
  const schleier = c.canvas.ownerDocument.createElement('canvas');
  const w = KANTE / 4, h = HOEHE / 4;
  schleier.width = w;
  schleier.height = h;
  const maske = schleier.getContext('2d');
  if (!maske) return;
  const bild = maske.createImageData(w, h);
  const [r, g, b, deckung] = SCHLEIER.slice(1).match(/../g)!.map(k => parseInt(k, 16));
  const radius = UMKREIS * w / a.breite;
  const quadrat = new Float32Array(w * h).fill(radius * radius);
  for (const p of punkte) {
    const [x, y] = druckpunkt(a, p);
    const u = x / 4 - .5, v = y / 4 - .5;
    const links = Math.max(0, Math.ceil(u - radius)), rechts = Math.min(w - 1, u + radius);
    for (let j = Math.max(0, Math.ceil(v - radius)); j <= Math.min(h - 1, v + radius); j++) {
      for (let i = links; i <= rechts; i++) {
        const k = j * w + i;
        quadrat[k] = Math.min(quadrat[k], (i - u) ** 2 + (j - v) ** 2);
      }
    }
  }
  for (let k = 0; k < quadrat.length; k++) {
    const t = Math.min(1, Math.sqrt(quadrat[k]) / radius);
    bild.data[4 * k] = r;
    bild.data[4 * k + 1] = g;
    bild.data[4 * k + 2] = b;
    bild.data[4 * k + 3] = deckung * t * t * (3 - 2 * t);
  }
  maske.putImageData(bild, 0, 0);
  c.drawImage(schleier, 0, 0, KANTE, HOEHE);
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
  c.save();
  // Auch die ausgeschnittenen Papierkanten übernehmen und frei lassen.
  c.globalCompositeOperation = 'copy';
  c.drawImage(platte.grund, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  // Unbegangenes behält Relief und Grunddruck. Private Einträge nur im bekannten Teil.
  zeichneSchleier(c, a, punkte);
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
