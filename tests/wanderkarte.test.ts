import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { entpackeWelt, type Weltdaten } from '../src/world/osm.js';
import { masseAus } from '../src/spiel/reviere.js';
import { aufBlatt, druckpunkt, HOEHE, KANTE, kartenausschnitt, schummerung, UMKREIS } from '../src/ui/kartenausschnitt.js';
import { FLAECHE, SCHLEIER, begangen, hoehenstufen, vermerkeWeg, zeichneWanderkarte } from '../src/ui/kartendruck.js';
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
  const farben = new Set<string>();
  const stift = {
    fillStyle: '', strokeStyle: '',
    canvas: { ownerDocument: { createElement: () => ({ getContext: () => stift }) } },
    drawImage: (quelle: unknown) => bildquellen.push(quelle),
    createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, closePath() {}, fillRect() {}, fill() { farben.add(this.fillStyle); },
    stroke() { farben.add(this.strokeStyle); }, moveTo() {}, lineTo() {}, rect() {},
    arc() {}, clip() {}, strokeText() {}, fillText(text: string) { zahlen.push(Number(text)); }, save() {}, restore() {}, setTransform() {}, setLineDash() {},
  };
  return { stift: stift as unknown as CanvasRenderingContext2D, bildquellen, zahlen, farben };
}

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
