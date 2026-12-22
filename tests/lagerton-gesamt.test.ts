import assert from 'node:assert/strict';
import { einstellungen } from '../src/spiel/einstellungen.js';

const gesten = new Map<string, () => void>();
const zielpegel: number[] = [];
const ausgang = {};
function knoten() {
  let verbunden: unknown;
  return {
    gain: {
      value: 0,
      setTargetAtTime(wert: number) {
        if (verbunden === ausgang) zielpegel.push(wert);
      },
    },
    frequency: { value: 0 },
    Q: { value: 0 },
    connect<T>(ziel: T): T { verbunden = ziel; return ziel; },
    start() {},
  };
}
class Audioprobe {
  destination = ausgang;
  currentTime = 0;
  sampleRate = 48_000;
  createGain = knoten;
  createBiquadFilter = knoten;
  createBufferSource = knoten;
  createOscillator = knoten;
  createBuffer() { return { getChannelData: () => new Float32Array(2 * this.sampleRate) }; }
  resume() { return Promise.resolve(); }
}

Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  AudioContext: Audioprobe,
  requestIdleCallback() {},
  addEventListener(art: string, handler: () => void) { gesten.set(art, handler); },
} });

let sichtwechsel: (() => void) | undefined;
const tab = { hidden: false, addEventListener(art: string, handler: () => void) {
  if (art === 'visibilitychange') sichtwechsel = handler;
} };
Object.defineProperty(globalThis, 'document', {configurable: true, value: tab});
const { lagerTon } = await import('../src/ton/lagerton.js');
const entsperren = gesten.get('keydown');
assert.ok(entsperren);
entsperren();

const regler = einstellungen();
regler.setze('lautstaerke-gesamt', 100);
lagerTon(0, false);
assert.ok((zielpegel.at(-1) ?? 0) > 0, 'Ein nahes Lager muss bei 100 einen positiven Ausgangspegel setzen');
regler.setze('lautstaerke-gesamt', 50);
assert.equal(zielpegel.at(-1), .06, 'Auch ohne weiteren Frame muss der Regler wirken');
regler.setze('lautstaerke-gesamt', 0);
assert.equal(regler.wert('lautstaerke-gesamt'), 0);
lagerTon(0, false);
assert.equal(zielpegel.at(-1), 0, 'Gesamtlautstärke 0 muss auch den Lagerausgang stummschalten');
regler.setze('lautstaerke-gesamt', 100);
assert.ok(sichtwechsel);
tab.hidden = true;
sichtwechsel();
assert.equal(zielpegel.at(-1), 0);
tab.hidden = false;
sichtwechsel();
assert.equal(zielpegel.at(-1), .12);
lagerTon(Infinity, false);
assert.equal(zielpegel.at(-1), 0);
console.log('Lagerton folgt Gesamtlautstärke, Tabwechsel und Entfernung.');
