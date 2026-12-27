import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { entpackeWelt, type Weltdaten } from '../src/world/osm.js';
import { masseAus } from '../src/spiel/reviere.js';
import { aufBlatt, druckpunkt, HOEHE, KANTE, kartenausschnitt, schummerung, UMKREIS } from '../src/ui/kartenausschnitt.js';
import { FLAECHE, SCHLEIER, begangen, hoehenstufen, vermerkeWeg, zeichneWanderkarte } from '../src/ui/kartendruck.js';
import { landdruck, umrisse, wasserstrich } from '../src/ui/kartenumriss.js';
import { kartenwissen } from '../src/ui/kartenwissen.js';
import { Wanderkarte } from '../src/ui/Wanderkarte.js';

function tal(): Weltdaten {
  return {
    bbox: [47, 12, 47.01, 12.01], aufloesung: 2, hoehen: [[473, 476], [479, 482]],
    hoeheMin: 473, hoeheMax: 482, biome: [['wald', 'wald'], ['wiese', 'wiese']],
    flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
  };
}

test('Der Weg folgt den abgetasteten Positionen, ohne Sprünge oder fremde Sitzungen zu verbinden', () => {
  const welt = tal(), position = { x: 0, z: 0 };
  vermerkeWeg(welt, position);
  position.x = 5;
  vermerkeWeg(welt, position);
  vermerkeWeg(welt, { x: 0, z: 0 });
  vermerkeWeg(welt, { x: 500, z: 20 });
  const spur = begangen(welt, []);
  assert.equal(spur.punkte.length, 3);
  assert.deepEqual(spur.striche, [[{ x: 5, z: 0 }, { x: 0, z: 0 }]]);
  assert.deepEqual(begangen(tal(), []), { punkte: [], striche: [] });
});

test('Beim Laden färben nur Funde, Besuche und Standort das Papier. Das Auftragsziel bleibt unbegangen.', () => {
  const bekannt = ['fund', 'ort', 'zuflucht', 'spieler'] as const;
  const punkte = bekannt.map((art, i) => ({ art, x: i * 50, z: -50 }));
  const weg = begangen(tal(), [...punkte, { art: 'ziel', x: -300, z: 20 }]);
  assert.deepEqual(weg, { punkte, striche: [] });
});

test('Höhenlinien zwischen tatsächlichen Extremwerten mit engerer Äquidistanz im Moor', () => {
  assert.deepEqual(hoehenstufen(tal()), [{ meter: 475, haupt: true }, { meter: 480, haupt: false }]);
  const stufen = hoehenstufen({ hoeheMin: 461.1, hoeheMax: 1144.5 });
  assert.equal(stufen[0].meter, 480);
  assert.equal(stufen.at(-1)?.meter, 1140);
  assert.ok(stufen.every(s => s.meter % 20 === 0 && s.haupt === (s.meter % 100 === 0)));
});

test('Lesefolge bleibt erhalten, die Zusatzlegende hängt vom Blatt im Beutel ab', () => {
  const ausgabe = (beutel: Record<string, number>) => renderToStaticMarkup(createElement(Wanderkarte, {
    welt: tal(), masse: { breite: 4000, tiefe: 4000 }, fundzahl: 3,
    marken: [{ x: 0, z: 0, art: 'spieler' }, { x: 100, z: 20, art: 'ziel', name: 'Zum Wirt' }],
    wissen: kartenwissen(beutel, { id: 'oental', flutlinie: 499 }, 473),
    wegtext: { titel: 'Am Wehr', text: 'Weg zum Wehr', proben: [{ name: 'Probe', hinweis: 'im Beutel', vorhanden: true }] },
  }));
  assert.match(ausgabe({}), /Am Wehr.*Weg zum Wehr.*Probe.*Regionskarte.*Fundstücke \(0 von 3\).*Zum Wirt/);
  assert.doesNotMatch(ausgabe({}), /alter Almweg|Wasserstand/);
  assert.match(ausgabe({ 'flurkarte-west': 1, pegelbuch: 1 }), /alter Almweg.*Wasserstand 499 m/);
});

test('Druckplatte und Pegelfolie bleiben im Speicher. Ohne Pegelbuch wird die Folie nicht mitgezeichnet.', () => {
  const welt = tal(), masse = { breite: 4000, tiefe: 4000 };
  const { stift, bildquellen } = druckprobe();
  function zeichne(pegelbuch: number) {
    bildquellen.length = 0;
    const wissen = kartenwissen({ pegelbuch }, { id: 'oental', flutlinie: 480 }, welt.hoeheMin);
    zeichneWanderkarte(stift, welt, masse, [], wissen);
    return [...bildquellen];
  }
  const zuerst = zeichne(1);
  assert.equal(zuerst.length, 3);
  vermerkeWeg(welt, { x: 10, z: 0 });
  const danach = zeichne(1);
  assert.equal(danach[0], zuerst[0]);
  assert.equal(danach[2], zuerst[2]);
  assert.equal(zeichne(0).length, 2);
});

// Nur Zeichenbefehle prüfen. Kein Browser oder Grafikgerät.
function druckprobe() {
  const bildquellen: unknown[] = [], zahlen: number[] = [];
  const masken: Uint8ClampedArray[] = [];
  const farben = new Set<string>();
  const wasser: { breite: number; weg: number[][] }[] = [];
  let weg: number[][] = [];
  const stift = {
    fillStyle: '', strokeStyle: '', lineWidth: 0,
    canvas: { ownerDocument: { createElement: () => ({ getContext: () => stift }) } },
    drawImage: (quelle: unknown) => bildquellen.push(quelle),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h) }),
    putImageData: (bild: ImageData) => masken.push(bild.data),
    beginPath() { weg = []; }, closePath() {}, fillRect() {}, fill() { farben.add(this.fillStyle); },
    stroke() {
      farben.add(this.strokeStyle);
      if (this.strokeStyle === FLAECHE.wasser) wasser.push({ breite: this.lineWidth, weg });
    },
    moveTo(x: number, y: number) { weg.push([x, y]); },
    lineTo(x: number, y: number) { weg.push([x, y]); },
    quadraticCurveTo(...punkte: number[]) { weg.push(punkte); }, rect() {},
    arc() {}, clip() {}, strokeText() {}, fillText(text: string) { zahlen.push(Number(text)); }, save() {}, restore() {}, setTransform() {}, setLineDash() {},
  };
  return { stift: stift as unknown as CanvasRenderingContext2D, bildquellen, zahlen, farben, wasser, masken };
}

test('Schleier über 150 m, stetig und unabhängig von doppelten Besuchen', () => {
  const { stift, masken } = druckprobe();
  const welt = tal(), masse = { breite: 960, tiefe: 720 };
  const spieler = { art: 'spieler' as const, x: 1.25, z: 1.25 }; // Mitte eines Maskenpixels
  const wissen = { zeichnungen: [], pegel: [] };
  zeichneWanderkarte(stift, welt, masse, [spieler], wissen);
  vermerkeWeg(welt, spieler);
  zeichneWanderkarte(stift, welt, masse, [spieler], wissen);
  assert.deepEqual(masken[0], masken[1]);
  const w = KANTE / 4, h = HOEHE / 4;
  const mitte = (h / 2 * w + w / 2) * 4 + 3;
  const alpha = (i: number) => masken[0][mitte + i * 4];
  const deckung = parseInt(SCHLEIER.slice(-2), 16);
  assert.equal(alpha(0), 0);
  assert.ok(Math.abs(alpha(30) - deckung / 2) <= .5); // 75 m
  assert.equal(alpha(60), deckung);
  for (let i = 1; i <= 61; i++) {
    assert.ok(alpha(i) >= alpha(i - 1) && alpha(i) - alpha(i - 1) <= 2);
    assert.equal(alpha(i), alpha(-i));
  }
});

test('Druck im Œntal mit echten Höhen, Waldzeichen, Gewässern, Straßen und Häusern', () => {
  const daten = JSON.parse(readFileSync(new URL('../public/world/oental.json', import.meta.url), 'utf8'));
  const welt = entpackeWelt(daten.welt);
  const { stift, zahlen, farben } = druckprobe();
  zeichneWanderkarte(stift, welt, masseAus(welt.bbox), [{ art: 'spieler', x: 0, z: 0 }],
    { zeichnungen: [], pegel: [] });
  assert.ok(zahlen.length > 0);
  assert.ok(zahlen.every(h => hoehenstufen(welt).some(stufe => stufe.meter === h)));
  for (const farbe of [FLAECHE.wald, '#202f1ac9', FLAECHE.wasser, '#483d30', '#874e39']) assert.ok(farben.has(farbe), farbe);
});

test('Nur bekannte Marken sind wählbar, Name und Art stehen über der Legende', () => {
  const seite = renderToStaticMarkup(createElement(Wanderkarte, {
    welt: tal(), masse: { breite: 4000, tiefe: 4000 }, fundzahl: 3,
    marken: [{ x: 45, z: 63, art: 'zuflucht', name: 'Torfstadel' }, { x: 0, z: 0, art: 'spieler' },
      { x: 600, z: 10, art: 'ziel', name: 'Unbesucht' }],
    wissen: { zeichnungen: [], pegel: [] },
  }));
  assert.match(seite, /Zuflucht<.*Torfstadel<.*aria-label="Zuflucht · Torfstadel" aria-pressed="true".*kartenlegende/);
  assert.doesNotMatch(seite, /Unbesucht/);
});

test('Querformat um bespieltes Gebiet, beide Achsen maßstäblich bis zur Regionskante', () => {
  const masse = { breite: 3960, tiefe: 4000 };
  const punkte = [{ x: 1690, z: 1980 }, { x: 1940, z: 1260 }];
  const a = kartenausschnitt(masse, punkte);
  assert.equal(a.breite / a.tiefe, 4 / 3);
  assert.ok(a.breite < masse.breite / 2);
  const rand = UMKREIS * KANTE / a.breite;
  for (const p of punkte) {
    const [x, y] = druckpunkt(a, p);
    assert.ok(x >= rand && y >= rand && x <= KANTE - rand && y <= HOEHE - rand);
  }
  const [x, y] = druckpunkt(a, { x: a.x + 100, z: a.z + 100 });
  assert.equal(x - KANTE / 2, y - HOEHE / 2);
  assert.ok(aufBlatt({ art: 'ziel', x: 1790, z: 1980 }, punkte));
  assert.ok(!aufBlatt({ art: 'ziel', x: 1700, z: 1550 }, punkte));
});

test('Schummerung bei 45° Licht, Ebene und senkrecht zur Sonne stehender Hang', () => {
  assert.equal(schummerung(0, 0), Math.SQRT1_2);
  assert.ok(Math.abs(schummerung(Math.SQRT1_2, Math.SQRT1_2) - 1) < 1e-12);
  assert.equal(schummerung(-1, -1), 0);
});

test('Grunddruck Wald gegen Wiese auf ebenem Gelände, mit und ohne Schleier', t => {
  // Relative Leuchtdichte sRGB wie im Schrifttest. Setzung für Flächen: 4,5 bzw. 2.
  const rgb = (farbe: string) => farbe.match(/../g)!.map(k => parseInt(k, 16) / 255);
  const schleier = rgb(SCHLEIER.slice(1));
  function leuchtdichte(farbe: string, alpha: number) {
    const [r, g, b] = rgb(farbe.slice(1)).map((k, i) => k * (1 - alpha) + schleier[i] * alpha)
      .map(k => k < .04045 ? k / 12.92 : ((k + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  for (const alpha of [0, schleier[3]]) {
    const kontrast = (leuchtdichte(FLAECHE.wiese, alpha) + .05) / (leuchtdichte(FLAECHE.wald, alpha) + .05);
    t.diagnostic((alpha ? 'Unbegangen' : 'Begangen') + ' ' + kontrast.toFixed(2) + ' zu 1');
    assert.ok(kontrast >= (alpha ? 2 : 4.5));
  }
});

test('Wald und Lichtung teilen die geglättete Grenze. Kein Eckpunkt wandert eine halbe Zelle', () => {
  const land = ['.......', '.###...', '.####..', '.##.#..', '..###..', '.....#.', '.......']
    .map(zeile => Array.from(zeile, c => c === '#' ? 'wald' as const : 'wiese' as const));
  const grenzen = umrisse(land);
  const wald = grenzen.get('wald')!, wiese = grenzen.get('wiese')!;
  assert.equal(wald.length, 3); // Außenrand, Lichtung und diagonal anliegender Einzelbaum
  assert.ok(wald.flat().some(([x, y]) => !Number.isInteger(x) && !Number.isInteger(y)));
  for (const [x, y] of wald.flat()) {
    assert.ok(Math.hypot(x - Math.round(x), y - Math.round(y)) <= .5);
    assert.ok(wiese.flat().some(([u, v]) => u === x && v === y));
  }
  for (const [biom, ringe] of grenzen) {
    // Jede ursprüngliche Zellmitte bleibt auf ihrer Seite, auch im Loch.
    land.forEach((zeile, j) => zeile.forEach((wert, i) => {
      let innen = false;
      for (const ring of ringe) ring.forEach(([x, y], k) => {
        const [u, v] = ring[(k + 1) % ring.length];
        if ((y > j + .5) !== (v > j + .5) && i + .5 < x + (u - x) * (j + .5 - y) / (v - y)) innen = !innen;
      });
      assert.equal(innen, wert === biom);
    }));
  }
});

test('Vektorbach ersetzt die breiten Wasserstempel nur im Druck, Gewässerbreite nach Maßstab', () => {
  const welt = tal();
  welt.biome = [['wald', 'wasser'], ['wasser', 'wiese']];
  assert.deepEqual(landdruck(welt), welt.biome);
  welt.linien.push({ art: 'stream', breite: 4, punkte: [[47, 12], [47.01, 12.01]] });
  assert.ok(!landdruck(welt).flat().includes('wasser'));
  assert.equal(welt.biome[1][0], 'wasser');
  for (const pixel of [.3, 1.6]) {
    const breiten = [.3, 1, 2, 4, 12].map(m => wasserstrich(m, pixel));
    assert.ok(breiten[0] >= 3 && breiten.slice(1).every((b, i) => b > breiten[i]));
  }
  assert.equal(wasserstrich(12, 1.6), 12 * 1.6);
});

test('Standort nach nächstem Besuch in Metern, sonst Landschaft, unabhängig von Ziel und Fund', () => {
  const seite = (besucht: boolean) => renderToStaticMarkup(createElement(Wanderkarte, {
    welt: tal(), masse: { breite: 4000, tiefe: 4000 }, fundzahl: 3, landschaft: 'Bannwald',
    marken: [
      { x: 201, z: 50, art: 'fund', name: 'Blatt' },
      { x: 202, z: 49, art: 'ziel', name: 'Auftrag' },
      ...besucht ? [{ x: 0, z: 0, art: 'ort' as const, name: 'Wirt' },
        { x: 220, z: 70, art: 'zuflucht' as const, name: 'Almhütte' }] : [],
      { x: 200, z: 50, art: 'spieler' },
    ], wissen: { zeichnungen: [], pegel: [] },
  }));
  assert.match(seite(true), /Zuflucht<.*Almhütte<.*aria-label="Standort · Almhütte"/);
  assert.match(seite(false), /Standort<.*Bannwald<.*aria-label="Standort · Bannwald"/);
});

test('Durchgehender Wasserstrich auch an der Einmündung und über der Straße', () => {
  const welt = tal(), masse = { breite: 960, tiefe: 720 };
  const mitte: [number, number] = [47.005, 12.005];
  welt.linien = [
    { art: 'stream', breite: 4, punkte: [[47, 12], [47.004, 12.003], mitte, [47.01, 12.01]] },
    { art: 'ditch', breite: 1, punkte: [[47, 12.01], mitte] },
  ];
  welt.wege = [{ art: 'road', breite: 5, punkte: [[47.005, 12], [47.005, 12.01]] }];
  const { stift, wasser } = druckprobe();
  zeichneWanderkarte(stift, welt, masse, [], { zeichnungen: [], pegel: [] });
  assert.equal(wasser.length, 2);
  assert.ok(wasser[0].breite > wasser[1].breite);
  assert.ok(wasser[0].weg.some(p => p.length === 4));
  assert.deepEqual(wasser[0].weg.at(-2), wasser[1].weg.at(-1));
  assert.deepEqual(wasser[0].weg.at(-1), [KANTE, 0]);
});
