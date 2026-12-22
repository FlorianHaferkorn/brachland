import { deepStrictEqual, equal, ok, throws } from 'node:assert/strict';
import { after, test } from 'node:test';
import { moorwegLauf } from '../tools/mess/moorweg-lauf.mjs';
import { abstand, GRENZEN, ladeMoorroute, ladeMoorweg, messeMoorsegment, pruefeMoorweg } from '../tools/mess/moorweg-probe.js';

const welt = await ladeMoorweg();
after(() => welt.entsorge());
const route = ladeMoorroute();
const soll = ['torfhuette-stecherin', 'myzelmolch:110:242', 'myzelmolch:151:252', 'torfhuette-stecherin', 'brutmutter'];
const bericht = pruefeMoorweg(welt, route);

test('Der fehlende Fußweg setzt am Torfweg-Ende an und verbindet alle fünf realen Halte', () => {
  ok(abstand(bericht.start, welt.start) < .001);
  deepStrictEqual(bericht.abschnitte.map(a => a.id), soll);
  ok(bericht.proben >= Math.floor(bericht.meter / 0.2) * 5);
  for (const [i, abschnitt] of bericht.abschnitte.entries()) {
    equal(abschnitt.von, i ? bericht.abschnitte[i - 1].bis : 0);
    ok(abschnitt.distanz < abschnitt.ausloeserRadius);
    equal(abschnitt.schub, 0);
    ok(abschnitt.tiefe < GRENZEN.schwimmen && abschnitt.steigung < GRENZEN.gefaelle);
    ok(abschnitt.moeglicheBegegnungen.every(m => m.abstand >= GRENZEN.molch));
  }
  const ziel = bericht.abschnitte.at(-1);
  ok(ziel.haltpunkt[1] < ziel.anker[1], 'Der Antritt ans Gelege kommt aus Norden');
  equal(ziel.bis, bericht.punkte.length - 1);
});

test('Die Datenprobe verwirft lose Abschnitte, eine falsche Startposition und einen verbrauchten Molch', () => {
  const [a, ...rest] = route.abschnitte;
  throws(() => pruefeMoorweg(welt, { ...route, abschnitte: [{ ...a, von: 1 }, ...rest] }), /Offener Abschnittsübergang/);
  const [[x, z], ...punkte] = route.punkte;
  throws(() => pruefeMoorweg(welt, { ...route, punkte: [[x + 5, z], ...punkte] }), /Endknoten/);
  throws(() => pruefeMoorweg(welt, route, new Set(['myzelmolch:110:242'])), /Molch fehlt, ist verbraucht/);
});

test('Die direkte Verbindung von der Torfhütte zum Gelege ist keine begehbare Abkürzung', () => {
  const quer = messeMoorsegment(welt, welt.huette, welt.gelege);
  ok(quer.tiefe >= GRENZEN.schwimmen || quer.schub > .01 || quer.steigung > GRENZEN.gefaelle);
});

test('Dieselbe Spielweg-Steuerung geht den Korridor mit Kollisions- und Höhenabfrage ohne Positionssprung ab', async () => {
  const lauf = await moorwegLauf(welt, bericht);
  equal(lauf.fehler, null);
  equal(lauf.fertig, true);
  equal(lauf.wegpunkte.length, route.punkte.length - 1);
  deepStrictEqual(lauf.halte.map(h => h.id), soll);
  for (const [i, h] of lauf.halte.entries()) ok(h.abstand <= bericht.abschnitte[i].ausloeserRadius);
  ok(Math.abs(lauf.gegangenM - bericht.meter) < bericht.meter * .02);
  ok(lauf.groessterSchritt < .2);
  ok(lauf.tiefsterSchritt < GRENZEN.schwimmen);
});

test('Die gezeichneten Gräben entscheiden am Torfstadel und im Südosten über Waten oder Schwimmen', () => {
  const furt = [-457.291138, 527.659017];
  const graben = [1225.427816, 1700.152629];
  const steg = [1794.111572, 1519.581787];
  ok(welt.bettTiefe(furt) > GRENZEN.schwimmen && Math.abs(welt.wasser(furt) - 1.06926) < .003);
  ok(welt.bettTiefe(graben) < GRENZEN.schwimmen && Math.abs(welt.wasser(graben) - 1.36173) < .003);
  ok(welt.bettTiefe(steg) > .8 && welt.wasser(steg) < .01);
  ok(welt.wasser([455.82591, -809.078494]) === 0);
});

test('Überhang aller Moorbänder und Fallstreifen bleibt in der Suchweite und fehlende Quellen bleiben unbekannt', async () => {
  const { KACHEL } = await import('../src/world/lod.js');
  let punkte = 0;
  for (const kachel of welt.kacheln) {
    const id = kachel.ix + ':' + kachel.iz;
    for (const quelle of [welt.baender, welt.faelle]) {
      ok(quelle.has(id));
      const p = quelle.get(id)?.attributes.position;
      if (!p) continue;
      for (let i = 0; i < p.count; i++) {
        ok(Math.abs(p.getX(i) - kachel.mitte[0]) < KACHEL / 2 + 12);
        ok(Math.abs(p.getZ(i) - kachel.mitte[1]) < KACHEL / 2 + 12);
        punkte++;
      }
    }
  }
  ok(punkte > 0);
  const p = [-457.291138, 527.659017];
  try {
    welt.lot.zeige(welt.baender, new Map());
    throws(() => welt.wasser(p), /Kein bestätigtes Nahwasser/);
    welt.lot.zeige(welt.baender);
    throws(() => welt.wasser(p), /Kein bestätigtes Nahwasser/);
  } finally { welt.lot.zeige(welt.baender, welt.faelle); }
  ok(welt.wasser(p) > 1);
});
