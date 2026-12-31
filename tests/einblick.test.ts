/** D1782: Weiter Blick in die Wirtsstube, heranfahren, erst dann das Gesprächsfeld. Ohne Browser. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BILD_S, Einblick, FAEHRT_S, STEHT_S } from '../src/ui/einblick.js';
import { hatEinblick, WIRTSSTUBE } from '../src/ui/oberflaeche.js';
import { tastenVon } from '../src/spieler/eingabe.js';
import { OrtsEingabe } from '../src/ui/ortsEingabe.js';
import { stelleStubenkamera, WIRTSBLICK } from '../src/world/stubenbild.js';

const AUF = tastenVon('interagieren')[0]!;
const laufe = (e: Einblick, s: number) => { let n = 0; for (let t = 0; t < s; t += 1 / 60) if (e.schritt(1 / 60)) n++; return n; };

test('Vorgabe aus', () => { assert.equal(WIRTSSTUBE, false); assert.equal(hatEinblick('dorf-wirt'), false); });

test('Zeit läuft erst mit sichtbarem Raum, Ankunft wird genau einmal gemeldet', () => {
  const e = new Einblick();
  assert.equal(e.naehe(), 1, 'ohne Beginn steht die Kamera am Tresen');
  assert.equal(e.beginne(3.4, false), true);
  assert.equal(e.beginne(3.4, false), true, 'doppelter Anfangswert im StrictMode');
  assert.equal(laufe(e, 10), 0);
  assert.equal(e.phase, 'wartet'); assert.equal(e.naehe(), 0);
  e.bereit();
  laufe(e, STEHT_S - .1); assert.equal(e.phase, 'weit'); assert.equal(e.naehe(), 0);
  let vorher = 0;
  for (let t = 0; t < FAEHRT_S - .1; t += 1 / 60) { e.schritt(1 / 60); assert.ok(e.naehe() >= vorher); vorher = e.naehe(); }
  assert.equal(e.phase, 'faehrt'); assert.ok(vorher > .9 && vorher < 1);
  assert.equal(laufe(e, 1), 1);
  assert.equal(e.phase, 'nah'); assert.equal(e.naehe(), 1);
});

test('Ein stockendes Bild überspringt die Fahrt nicht', () => {
  const e = new Einblick(); e.beginne(0, false); e.bereit();
  assert.equal(e.schritt(9), false);
  assert.equal(e.phase, 'weit');
  let n = 1; while (!e.schritt(9)) n++;
  assert.ok(n >= Math.floor((STEHT_S + FAEHRT_S) / BILD_S) - 1);
});

test('Einmal je Spieltag, auch nach einem älteren Spielstand; bei reduzierter Bewegung nie', () => {
  const e = new Einblick();
  assert.equal(e.beginne(5.1, false), true); assert.equal(e.beende(), true); assert.equal(e.beende(), false);
  assert.equal(e.beginne(5.9, false), false); assert.equal(e.laeuft(), false);
  assert.equal(e.beginne(6, false), true); e.beende();
  assert.equal(e.beginne(2.3, false), true); e.beende();
  assert.equal(e.beginne(9, true), false); assert.equal(e.naehe(), 1);
  assert.equal(e.beginne(9, false), true, 'die ausgelassene Fahrt verbraucht den Tag nicht');
});

test('Jede frische Taste überspringt in jeder Phase und löst sonst nichts aus', () => {
  for (const phase of ['wartet', 'weit', 'faehrt'] as const) for (const code of ['KeyJ', 'Enter', 'Escape', 'Pad:B', 'ArrowDown']) {
    const e = new Einblick(), ziel = new EventTarget(), tasten = new OrtsEingabe(), tat: string[] = [];
    const druck = (art: string, c: string, repeat = false) => {
      const ev = Object.assign(new Event(art, { cancelable: true }), { code: c, repeat });
      ziel.dispatchEvent(ev); return ev;
    };
    const loese = tasten.binde(ziel, { fundAktiv: () => false, kannOeffnen: () => true, oeffne: () => { tat.push('auf'); tasten.beginne(); e.beginne(1, false); },
      schliesse: () => tat.push('zu'), ueberspringe: () => e.beende(),
      fokus: { anfang() {}, wechsle: () => tat.push('wechsle'), bestaetige: () => tat.push('waehle'), blaettere: () => false } });
    druck('keydown', AUF);
    assert.deepEqual(tat, ['auf']);
    if (phase !== 'wartet') e.bereit();
    if (phase === 'faehrt') laufe(e, STEHT_S + .2);
    assert.equal(e.phase, phase);
    druck('keydown', AUF, true);
    assert.equal(e.phase, phase, 'die gehaltene Öffnungstaste überspringt nichts');
    const ev = druck('keydown', code);
    assert.equal(e.laeuft(), false, code); assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(tat, ['auf']);
    druck('keydown', code, true); assert.deepEqual(tat, ['auf'], 'auch gehalten wählt sie nichts');
    loese();
  }
});

test('Nahe Kamera bleibt wie bisher, die Fahrt ist stetig, die Schmiedin unberührt', () => {
  const lage = (id: string, format: number, naehe?: number) => {
    const c = new THREE.PerspectiveCamera(); stelleStubenkamera(c, id, format, naehe);
    return [...c.position.toArray(), ...c.quaternion.toArray(), c.fov, c.filmOffset];
  };
  for (const format of [16 / 9, 4 / 3, 9 / 16]) {
    assert.deepEqual(lage('dorf-wirt', format, 1), lage('dorf-wirt', format));
    assert.deepEqual(lage('dorf-schmied', format, 0), lage('dorf-schmied', format));
    let vorher = lage('dorf-wirt', format, 0);
    for (let n = .01; n < 1.001; n += .01) {
      const jetzt = lage('dorf-wirt', format, Math.min(n, 1));
      jetzt.forEach((v, i) => assert.ok(Math.abs(v - vorher[i]!) < (i === 8 ? 1.2 : .4), `${format} ${n} ${i}`));
      vorher = jetzt;
    }
  }
  const c = new THREE.PerspectiveCamera(); stelleStubenkamera(c, 'dorf-wirt', 16 / 9);
  assert.deepEqual(c.position.toArray(), [0, 1.48, 2.65]);
  stelleStubenkamera(c, 'dorf-wirt', 16 / 9, 0);
  assert.deepEqual(c.position.toArray(), [0, ...WIRTSBLICK.auge]);
});
