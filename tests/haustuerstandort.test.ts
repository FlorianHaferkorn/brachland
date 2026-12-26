import assert from 'node:assert/strict';
import test from 'node:test';
import { bessererTuereingang } from '../src/world/haustuerstandort.js';

const ring = [[0,0],[6,0],[6,3],[0,3],[0,0]] as const;
const frei = () => false;

test('eine eingegrabene Schwelle wechselt auf eine Wand mit durchgängig passendem Antritt', () => {
  const hoehe = (_x:number,z:number) => z<0 ? 1.1 : 0;
  assert.equal(bessererTuereingang(ring,0,1.05,.02,hoehe,frei),2);
});

test('eine passende oder frei liegende Schwelle bleibt auf ihrer bisherigen Wand', () => {
  assert.equal(bessererTuereingang(ring,0,1.05,.02,()=>0,frei),0);
  assert.equal(bessererTuereingang(ring,0,1.05,.02,()=>-.6,frei),0);
});

test('ein verschütteter Antritt weicht zur Treppe aus, ebener Zugang hat Vorrang', () => {
  const hang = (_x: number, z: number) => z < -.6 ? 1 : -.6;
  assert.equal(bessererTuereingang(ring, 0, 1.05, .02, hang, frei, Infinity, 0), 1);
  assert.equal(bessererTuereingang(ring, 0, 1.05, .02, (x, z) => z > 3 ? 0 : hang(x, z), frei, Infinity, 0), 2);
});

test('ein nur in der Mitte passender Zugang und eine gesperrte Wand bleiben ausgeschlossen', () => {
  const hoehe = (x:number,z:number) => z<0 || (z>3 && x>3.1) ? 1.1 : 0;
  const gesperrt = (x:number) => x<0 || x>6;
  assert.equal(bessererTuereingang(ring,0,1.05,.02,hoehe,gesperrt),0);
});
