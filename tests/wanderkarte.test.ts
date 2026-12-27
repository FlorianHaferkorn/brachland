import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Weltdaten } from '../src/world/osm.js';
import { begangen, hoehenstufen, vermerkeWeg, zeichneWanderkarte } from '../src/ui/kartendruck.js';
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
  const bildquellen: unknown[] = [];
  // Nur die Reihenfolge der Zeichenbefehle prüfen. Kein Browser oder Grafikgerät.
  const stift = {
    canvas: { ownerDocument: { createElement: () => ({ getContext: () => stift }) } },
    drawImage: (quelle: unknown) => bildquellen.push(quelle),
    createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, closePath() {}, fillRect() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}, rect() {},
    save() {}, restore() {}, setTransform() {}, setLineDash() {},
  };
  function zeichne(pegelbuch: number) {
    bildquellen.length = 0;
    const wissen = kartenwissen({ pegelbuch }, { id: 'oental', flutlinie: 480 }, welt.hoeheMin);
    zeichneWanderkarte(stift as unknown as CanvasRenderingContext2D, welt, masse, [], wissen);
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
