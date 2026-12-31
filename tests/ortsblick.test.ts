import { test } from 'node:test';
import { equal, ok } from 'node:assert/strict';
import { LAGE } from '../src/bewohner/gang.js';
import { blickImGespraech, neuerOrtsblick } from '../src/scenes/tagesfigur.js';
import { ORTSBLICK } from '../src/ui/oberflaeche.js';

const BILD = 1 / 60, ich = { x: 0, z: 0 };
const winkel = (d: number) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
/** Azimut wie in der Szene: 0 zeigt nach −Z. */
const richtung = (p: { x: number; z: number }) => Math.atan2(-p.x, -p.z);
const folge = (blick: ReturnType<typeof neuerOrtsblick>, gier: number, sekunden: number, eigen = false) => {
  let sprung = 0;
  for (let t = 0; t < sekunden; t += BILD) { const neu = blick(gier, ich, BILD, eigen); sprung = Math.max(sprung, Math.abs(neu - gier)); gier = neu; }
  return { gier, sprung };
};

test('Vorgabe aus', () => equal(ORTSBLICK, false));

test('Aus jeder Richtung dreht der Blick zur Person, seitlich versetzt, und kehrt nach dem Schließen ruhig zurück', () => {
  for (const weit of [.6, 1.1, 2.5, 6]) for (let grad = -180; grad < 180; grad += 15) {
    const start = grad * Math.PI / 180, wo = { x: weit * .6, z: -weit * .8 }, blick = neuerOrtsblick();
    LAGE.ortsfenster = { id: 'magd', wo };
    const da = folge(blick, start, 3), neben = winkel(richtung(wo) - da.gier);
    ok(neben > .41 && neben < 1.01, `${weit} m, ${grad}°: ${neben}`);
    // Quer zur Blickachse steht die Person neben der Figur, nicht hinter ihr.
    ok(Math.sin(neben) * weit > .49, `${weit} m, ${grad}°: ${Math.sin(neben) * weit} m daneben`);
    LAGE.ortsfenster = null;
    const zurueck = folge(blick, da.gier, 3);
    ok(winkel(zurueck.gier - start) < .003, `${grad}° zurück: ${zurueck.gier}`);
    ok(zurueck.sprung < .3, 'kein Sprung');
  }
});

test('Wer nach dem Schließen selbst schaut, behält seinen Blick', () => {
  const blick = neuerOrtsblick();
  LAGE.ortsfenster = { id: 'magd', wo: { x: 0, z: -3 } };
  const da = folge(blick, 2, 3).gier;
  LAGE.ortsfenster = null;
  equal(blick(da, ich, BILD, true), da);
  equal(blick(da, ich, BILD, false), da);
});

test('Ohne Ortsfenster und ohne bekannten Platz bleibt der Blick, das Gespräch dreht wie bisher', () => {
  const blick = neuerOrtsblick();
  equal(blick(1.2, ich, BILD, false), 1.2);
  LAGE.ortsfenster = { id: 'magd', wo: null };
  equal(blick(1.2, ich, BILD, false), 1.2);
  LAGE.ortsfenster = null;
  LAGE.gespraech = 'magd'; LAGE.figuren.set('magd', { x: 0, z: -1, tut: 'stehen' as never });
  let gier = 1;
  for (let i = 0; i < 300; i++) gier = blickImGespraech(gier, ich, BILD);
  ok(Math.abs(gier - .42) < .001, 'unverändert 0,42 neben der Mitte: ' + gier);
  LAGE.gespraech = null; LAGE.figuren.clear();
});
