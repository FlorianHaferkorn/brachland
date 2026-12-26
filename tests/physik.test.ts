/** D1528–D1534. Referenzen in SI, ohne Renderer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PHYSIK, PHYSIK_AKTIV, pendelSchritt, physikAusAdresse } from '../src/engine/physik.js';
import { Physik } from '../src/data/schema.js';
import { bodenFolgt, gleitbahn, fallSchritt, hangtempo, eimerlast, beutellast, driftSchritt, schirmSchritt } from '../src/spieler/wegphysik.js';
import { druckverhaeltnis } from '../src/spieler/tauchen.js';
import { begrenzeFall, fallschaden } from '../src/spieler/bewegung.js';
import { ABSPRUNG, BEWEGUNG, GEHEN, lenkeSprint } from '../src/spieler/tempo.js';

const nahe = (ist: number, soll: number, fehler = 1e-8) =>
  assert.ok(Math.abs(ist - soll) <= fehler, `${ist} statt ${soll}`);

test('Standard bleibt aus, nur physik=1 aktiviert die Probe, SI-Daten sind gültig', () => {
  assert.equal(PHYSIK_AKTIV, false);
  for (const suche of ['', '?physik=0', '?himmel=physik', '?physik=true']) assert.equal(physikAusAdresse(suche), false);
  assert.ok(physikAusAdresse('?zeit=0&physik=1'));
  Physik.parse(PHYSIK);
  assert.equal(Physik.safeParse({ ...PHYSIK, licht: { ...PHYSIK.licht, nacht: 1 } }).success, false);
  assert.equal(Physik.safeParse({ ...PHYSIK, schwerkraft: -1 }).success, false);
});

for (const h of [2, 5, 10]) test(`Fallzeit und Aufprall aus ${h} m bei verschiedenen Schrittweiten`, () => {
  const ideal = Math.sqrt(2 * h / 9.81);
  // Unabhängige Umkehrung des Weggesetzes für v∞=53 m/s.
  const zeit = 53 / 9.81 * Math.acosh(Math.exp(h * 9.81 / 53 ** 2));
  assert.ok(zeit > ideal && zeit < ideal * 1.006);
  for (const hz of [10, 30, 60, 144]) {
    let y = h, v = 0, t = 0;
    while (y > 0 && t < 2) {
      const f = fallSchritt(y, v, 1 / hz, 0);
      y = f.y; v = f.steigen; t += f.dauer;
    }
    nahe(t, zeit);
    const aufprall = 53 * Math.sqrt(1 - Math.exp(-2 * 9.81 * h / 53 ** 2));
    nahe(-v, aufprall);
    nahe(fallschaden(-v), Math.max(0, (aufprall ** 2 / 19.62 - 4.5) / 10.5));
  }
});

test('Sprung über den Scheitel, Energieverlust und asymptotische Fallgrenze', () => {
  const a = fallSchritt(0, ABSPRUNG, .6, 0);
  assert.ok(a.y > 1.4 && a.y < 1.49 && a.steigen < 0);
  const b = fallSchritt(a.y, a.steigen, .7, 0);
  assert.ok(b.y === 0 && -b.steigen < ABSPRUNG && b.steigen < -5.3);
  const tief = fallSchritt(2000, 0, 60, 0);
  nahe(tief.steigen, -53, .001);
});

test('D1529 · Tabelle für ebenen Sprung und Fall aus 10 m ohne Schirm', () => {
  // Bestand wie im Spiel, fester Rechenschritt 1/60 s, Kontakt am Schrittende.
  function bestand(y: number, v: number) {
    let schritte = 0, maximum = y;
    do {
      v = begrenzeFall(v - PHYSIK.schwerkraft / 60);
      y += v / 60;
      maximum = Math.max(y, maximum);
      schritte++;
    } while (y > 0 && schritte < 180);
    return { maximum, dauer: schritte / 60, tempo: -v };
  }
  const alt = bestand(0, ABSPRUNG);
  nahe(alt.maximum, 1.441275);
  nahe(alt.dauer, 1.1);
  nahe(bestand(10, 0).tempo, 14.061);

  // Exakte Umkehrzeit und Höhe bei quadratischem Widerstand, ab Scheitel freier Fall.
  const g = 9.81, grenze = 53, v = 5.4;
  const auf = grenze / g * Math.atan(v / grenze);
  const hoehe = grenze ** 2 / (2 * g) * Math.log1p((v / grenze) ** 2);
  const dauer = auf + grenze / g * Math.asinh(v / grenze);
  nahe(fallSchritt(0, ABSPRUNG, auf, 0).y, hoehe);
  nahe(fallSchritt(0, ABSPRUNG, 2, 0).dauer, dauer);
  nahe(hoehe, 1.47858, .000005);
  nahe(dauer, 1.09808, .000005);
  nahe(-fallSchritt(10, 0, 2, 0).steigen, 13.766, .0005);
});

test('Pendeldauer und Rückkehr in die statische Windlage', () => {
  const p = { winkel: .01, rate: 0 };
  // Sekundenpendel, 1 m Faden: 2,006 s pro Schwingung.
  for (let i = 0; i < 120; i++) pendelSchritt(p, 1, 2.00606668 / 120);
  nahe(p.winkel, .01);
  nahe(p.rate, 0);
  pendelSchritt(p, .205, 40, .1, .85, .55);
  nahe(p.winkel, .1 / (.85 * 9.81));
});

test('Bremsweg der vorhandenen Laufsteuerung im Rahmen eines halben Zeitschritts', () => {
  const a = BEWEGUNG.laufen.laufBremsen, ideal = GEHEN ** 2 / (2 * a);
  for (const hz of [30, 60, 120]) {
    const lauf = { x: GEHEN, z: 0 };
    let s = 0;
    for (let i = 0; i < hz && lauf.x > 0; i++) {
      lenkeSprint(lauf, 0, 0, 1 / hz, true, a);
      s += lauf.x / hz;
    }
    nahe(lauf.x, 0);
    nahe(s, ideal, GEHEN / (2 * hz) + 1e-9);
  }
});

test('Hubarbeit, Beutellast und 10 l Wasser', () => {
  nahe(hangtempo(4.2, 0, 0, false), 4.2);
  nahe(hangtempo(4.2, 0, 10, false), 3.78);
  nahe(hangtempo(4.2, .1, 0, false), 4.2 * 3.6 / (Math.hypot(1, .1) * 3.6 + .981));
  assert.ok(hangtempo(4.2, 0, 10, true) > 3.78);
  nahe(beutellast({ holz: 5, luft: 1 }, new Map([['holz', { gewicht: 2 }]])), 10);
  nahe(eimerlast(10) - eimerlast(0), 10);
});

test('Hydrostatischer Druck und zeitstabile Drift im Wasser', () => {
  nahe(druckverhaeltnis(10), 1.981);
  const v = { x: 0, z: 0 };
  for (let i = 0; i < 60; i++) driftSchritt(v, [0, -2], 1 / 60);
  nahe(v.z, -2 + 2 / (1 + 2 * 2.5));
  nahe(v.x, 0);
});

test('Gleitzahl drei im stationären Flug und endliche Kraft beim Öffnen', () => {
  const f = schirmSchritt(12, -4, 1);
  nahe(f.hub, -4); nahe(f.weg, 12);
  const an = schirmSchritt(4, -8, .01);
  assert.ok(an.vor > 4 && an.vor < 4.1 && an.steigen < -7.9);
  const lang = schirmSchritt(4, -8, 30);
  nahe(lang.vor, 12, .01); nahe(lang.steigen, -4, .01);
});

test('Schritt an der Kante, Flug im Rückenwind und begrenzte Wende', () => {
  assert.ok(bodenFolgt(.2, .1, .87));
  assert.ok(!bodenFolgt(2, .1, .87));
  const v = { x: 12 + 2.4, z: 1.8 };
  const f = gleitbahn(v, -4, 1, 0, 3, 1);
  nahe(f.dx, 14.4); nahe(f.dz, 1.8); nahe(f.hub, -4);
  const w = gleitbahn(v, -4, -1, 0, 3, .1);
  assert.ok(w.vx > 14 && w.vx < v.x);
  nahe(Math.abs(Math.atan2(w.vz - 1.8, w.vx - 2.4)), 9.81 * .1 / 12);
});
