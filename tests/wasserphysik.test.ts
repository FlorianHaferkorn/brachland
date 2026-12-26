/** Wasserphysik. Eigener Prozess für den Vergleich mit den Lot- und Fluttests ohne Schalter. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { readFileSync } from 'node:fs';
import type { Treibstamm } from '../src/world/treibholz.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?physik=1&flut=1&weltlook=1'), configurable: true });
const { stammlage, fliessTempo, wellenfrequenz, treibtempo } = await import('../src/engine/wasserphysik.js');
const { PHYSIK } = await import('../src/engine/physik.js');

test('Archimedes am liegenden Stamm mit Radius 20 cm', () => {
  const r = .2;
  assert(Math.abs(stammlage(r, 500)!) < 1e-10);
  assert.equal(stammlage(r, 1100), null);
  assert.equal(PHYSIK.holzdichte, 900);
  // Unabhängige Integration in senkrechten Streifen. Masse je Meter in kg.
  for (const [dichte, kg] of [[650, 81.68], [800, 100.53], [PHYSIK.holzdichte, 113.10]]) {
    const achse = stammlage(r, dichte)!;
    let flaeche = 0;
    const dx = 2 * r / 10000;
    for (let i = 0; i < 10000; i++) {
      const halb = Math.sqrt(r*r - ((i+.5)*dx-r)**2);
      flaeche += (halb + Math.min(-achse, halb)) * dx;
    }
    assert(Math.abs(flaeche * 1000 - kg) < .01);
  }
});

test('Treibender Stamm stößt die Figur an, erhält den Bahnimpuls und lässt sie seitlich abgleiten', async () => {
  const { holzkontakt, treibschritt } = await import('../src/world/treibholz.js');
  const fahrt = { ux: 1, uz: 0, rest: 1, tempo: .17, strom: .17, masse: 900 * Math.PI * .2 ** 2 * 4, widerstand: 1 };
  const stamm: Treibstamm = {
    a: [1, -.14, -2], b: [1, -.14, 2], r: .2, art: 'bruch', rolle: 0, ruht: [.2, .2], schwimmt: true,
    weg: { von: [0, 0], nach: [1, 0], dauer: 1/.17, versatz: 0, fahrt },
  };
  const drift = { x: 0, z: .1 }, impuls = fahrt.masse * fahrt.tempo;
  treibschritt([stamm], .1, 0);
  const [x, z] = holzkontakt([stamm], .55, .01, -1.15, .65, .35, 90, drift);
  assert(Math.abs(x - .567) < 1e-10);
  assert.equal(z, .01);
  assert.equal(drift.z, .1);
  assert(drift.x > 0 && drift.x < .17);
  assert(Math.abs(drift.x - fahrt.tempo) < 1e-10);
  assert(Math.abs(impuls - 90 * drift.x - fahrt.masse * fahrt.tempo) < 1e-10);
  treibschritt([stamm], .1, 0);
  assert(fahrt.tempo > drift.x && fahrt.tempo < .17);
  // Unter dem Stamm kann man hindurchtauchen. Am Verhau bleiben auch die Enden fest.
  assert.deepEqual(holzkontakt([stamm], .1, 0, -3, -1.2, .35, 90, drift), [.1, 0]);
  treibschritt([stamm], 10, 0);
  assert.equal(fahrt.rest, 0);
  assert.equal(fahrt.tempo, 0);
  const [, ende] = holzkontakt([stamm], 1, 2.45, -1.15, .65, .35, 90, drift);
  assert(Math.abs(ende - 2.55) < 1e-10);
  const [mitte] = holzkontakt([stamm], 1, 0, -1.15, .65, .35, 90, drift);
  assert(Math.abs(mitte - 1.55) < 1e-10);
});

test('Gerinne mit hydraulischem Radius 1 m und 0,2025 % Gefälle, Rückstau und Stufe', () => {
  assert(Math.abs(fliessTempo(.002025, 4, 2) - 1) < .00001);
  assert.equal(fliessTempo(-.1, 4, 2), 0);
  assert.equal(fliessTempo(0, 4, 2), 0);
  // Fr=1 bei 1 m Tiefe, danach ein Meter Fall ohne Verlust, 45° Gefälle.
  assert(Math.abs(fliessTempo(1, 4, 1, 1) - Math.sqrt(3*9.81/2)) < 1e-9);
  assert.equal(treibtempo(1, 0), .17);
  assert.equal(treibtempo(-1, 0), 0);
});

test('Eine 1 m lange Tiefwasserwelle hat 0,8 s Periode', () => {
  assert(Math.abs(2*Math.PI/wellenfrequenz(2*Math.PI) - .8) < .001);
});

test('Nahwasserlot interpoliert ausschließlich die Strömung des höchsten Dreiecks', async () => {
  const { baueWasserlot } = await import('../src/world/trittflaeche.js');
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0,2,0, 1,2,0, 0,2,1],3));
  g.setAttribute('wasserlauf', new Float32BufferAttribute([1,0,1,0, 2,0,1,0, 1,-1,1,0],4));
  const tief = g.clone().translate(0,-1,0);
  tief.deleteAttribute('wasserlauf');
  assert.deepEqual(baueWasserlot([g,tief],()=>0)(.5,.25)?.strom,[1.5,-.25]);
  g.dispose(); tief.dispose();
});

test('Stämme im tatsächlichen Flutplan folgen der berechneten Schwimmlage', async () => {
  const { entpackeWelt } = await import('../src/world/osm.js');
  const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
  const { treibholz, treibschritt, holzkontakt } = await import('../src/world/treibholz.js');
  const { FLUTPEGEL } = await import('../src/world/flutpegel.js');
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, JSON.parse(readFileSync('content/regions/oental.json','utf8')).nahhoehen);
  const holz = treibholz(feld).filter(h => h.weg && (h.art === 'bruch' || h.art === 'moder'));
  assert(holz.length > 0);
  for (const h of holz) {
    assert.equal(h.a[1], h.b[1]);
    assert.equal(h.a[1], feld.staubecken!.spiegel + stammlage(h.r)!);
    const { von, nach, dauer, fahrt } = h.weg!;
    assert(fahrt);
    const laenge = Math.hypot(h.b[0] - h.a[0], h.b[2] - h.a[2]);
    assert(Math.abs(fahrt.masse - 900 * Math.PI * h.r ** 2 * laenge) < 1e-8);
    const winkel = Math.atan2(h.b[2] - h.a[2], h.b[0] - h.a[0]) - Math.atan2(fahrt.uz, fahrt.ux);
    const flaeche = .9 * Math.PI * h.r ** 2 * Math.abs(Math.cos(winkel))
      + laenge * (h.r - stammlage(h.r)!) * Math.abs(Math.sin(winkel));
    assert(Math.abs(fahrt.widerstand - 500 * flaeche / fahrt.masse) < 1e-8);
    assert(Math.hypot(nach[0]-von[0],nach[1]-von[1]) / dauer <= Math.hypot(PHYSIK.flutOst,PHYSIK.flutNord) + 1e-10);
  }
  const vorher = FLUTPEGEL[1];
  try {
    FLUTPEGEL[1] = feld.staubecken!.plan.auslauf!.tiefe;
    treibschritt(holz, .1, FLUTPEGEL[1]);
    for (const h of holz) {
      const { ux, uz, rest, tempo } = h.weg!.fahrt!;
      assert.equal(tempo, 0);
      const x = h.a[0] - ux * rest, z = h.a[2] - uz * rest, grund = hoeheAufFlaeche(feld, x, z);
      const y = Math.max(h.a[1] - feld.staubecken!.gefallen(x, z), Math.min(h.a[1], grund + h.r));
      const [a, b] = holzkontakt([h], x, z, y - .1, y + .1, .35, 90, { x: 0, z: 0 }, feld);
      assert(Math.abs(Math.hypot(a - x, b - z) - h.r - .35) < 1e-8);
    }
  } finally { FLUTPEGEL[1] = vorher; }
});

test('Bach, Stromschnelle und Weiher erhalten Wellenfrequenz und Windfeld im Programmtext', async () => {
  const { ShaderLib } = await import('three');
  const { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
  const { WINDZEIT } = await import('../src/world/windfeld.js');
  for (const [fall, form] of [[true, 'band'], [false, 'band'], [false, 'weiher']] as const) {
    const m = baueWasserMaterial(fall, false, form);
    const sh = { ...ShaderLib.standard, uniforms: {} as Record<string, unknown> };
    m.onBeforeCompile(sh as never, undefined as never);
    assert.equal(sh.uniforms.uWindzeit, WINDZEIT);
    assert(sh.fragmentShader.includes(wellenfrequenz(6.8).toFixed(6)));
    assert(sh.fragmentShader.includes('neigung *= windlast(wp)'));
    if (fall) assert(sh.fragmentShader.includes('float wirbel = wasserMuster'));
    m.dispose();
  }
});

test('Abstieg bis 0,75 m in einer Sekunde und eine Sekunde auf Grund', async () => {
  const { neuerTauchgang, tauchgangSchritt } = await import('../src/spieler/tauchen.js');
  const lot = { sohle: -.75, schwimmY: 0 };
  const bereit = tauchgangSchritt(neuerTauchgang(), 0, .1, lot, false);
  const unten = tauchgangSchritt(bereit.gang, 0, 2, lot, true);
  assert.equal(unten.y, -.75);
  const liter = 2 * (1 + .0981 * .375) + 2 * (1 + .0981 * .75);
  assert(Math.abs(300 - unten.gang.luft.liter - liter) < 1e-9);
});
