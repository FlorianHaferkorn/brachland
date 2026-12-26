import { test } from 'node:test';
import { ok, equal } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KAMERAFREI_AN, KAMERAFREI as K, Kamerafahrt, nahgrenze } from '../src/spieler/kamerafrei.js';
import { Kameradach } from '../src/spieler/kameradach.js';
import { baueKollision, SPIELER_RADIUS } from '../src/spieler/kollision.js';
import { KamerafahrtDaten } from '../src/data/schema.js';
import { PROBE_ABSTAND } from '../src/kampf/sichtlinie.js';
import type { Weltdaten } from '../src/world/osm.js';

// Prüfsetzungen in m und s. Blickhöhe, Arm und Mindestabstand gemäß RegionsSzene und GROESSE.
const dt = 1 / 60, GRENZE = 0.20, min = 1.3;
const flach = () => 0;
const ort = (x: number, z: number, y = 1.5) => ({ x, y, z });
type Ort = ReturnType<typeof ort>;
const weg = (a: Ort, b: Ort) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function feld(...rechtecke: number[][]) {
  const welt = { bbox: [-50, -50, 50, 50], gebaeude: rechtecke.map(([l, v, r, h]) =>
    ({ art: 'haus', ebenen: 4, punkte: [[-v,l], [-v,r], [-h,r], [-h,l]] })) } as Weltdaten;
  return baueKollision([], welt, 100, 100, []);
}

function fahrt(k: Kamerafahrt, bilder: number, lage: (i: number) => [Ort, Ort], pruefe?: (p: Ort, i: number) => void) {
  let vorher: Ort | undefined;
  for (let i = 0; i < bilder; i++) {
    const [brust, wunsch] = lage(i);
    const p = k.schritt(brust, wunsch, dt, min);
    equal(p, k.lage);
    ok(!k.trifft(p.x, p.y, p.z), 'Kugel im Körper, Schritt ' + i);
    if (vorher) {
      ok(weg(p, vorher) <= GRENZE + 1e-9, 'Sprung in Schritt ' + i + ': ' + weg(p, vorher));
      for (let j = 1; j < 8; j++) {
        const t = j / 8;
        ok(!k.trifft(p.x + (vorher.x - p.x) * t, p.y + (vorher.y - p.y) * t, p.z + (vorher.z - p.z) * t), 'Weg gesperrt ' + i);
      }
    }
    pruefe?.(p, i);
    vorher = { ...p };
  }
}

test('Vorgabe aus, Schema, Kugel um die Nahebene und Überdeckung im Raster', () => {
  equal(KAMERAFREI_AN, false);
  ok(KamerafahrtDaten.safeParse(K).success);
  ok(!KamerafahrtDaten.safeParse({ ...K, einzug: K.rueckkehr }).success);
  ok(Math.hypot(K.radius, PROBE_ABSTAND / 2) <= SPIELER_RADIUS);
  ok(nahgrenze(55, 16 / 9) > .2);
  // 90° und quadratisches Bild ergeben (d,d,d) an jeder Ecke.
  ok(Math.abs(nahgrenze(90, 1) - K.radius / Math.sqrt(3)) < 1e-12);
  equal(K.tempo * dt, GRENZE);
});

test('Hohe Wand bis auf Schulterbreite, zurück ins Freie, kein Mindestarm durch Beton', () => {
  const k = new Kamerafahrt(feld([-20, 0, 20, 2]), flach);
  fahrt(k, 481, i => {
    const z = -.36 - Math.max(0, Math.abs(i - 180) - 30) * .05;
    return [ort(0, z), ort(0, z + 6, 3.4)];
  }, (p, i) => {
    ok(p.z <= -K.radius);
    if (i === 180) ok(Math.abs(p.x) > min, 'seitlich an der Wand');
  });
  ok(Math.abs(k.lage.x) < .01, 'wieder hinter der Figur');
});

test('Um eine Hausecke und am Pfosten vorbei, Kugel streift auch bei freier Mittellinie', () => {
  const k = new Kamerafahrt(feld([0, 2, 4, 6]), flach);
  ok(k.trifft(-.2, 2, 1.8));
  ok(!k.trifft(-.22, 2, 1.78));
  fahrt(k, 301, i => {
    const x = i * .04 - 4;
    return [ort(x, 0), ort(x, 6, 3.4)];
  });
  ok(k.lage.z > 5.9);
});

test('Echte Hochrunst-Tür in beide Richtungen, Sturzhöhe und offener Durchgang', () => {
  const welt: Weltdaten = JSON.parse(readFileSync('public/world/fahlmoos.json', 'utf8')).welt;
  const [s, w, n, o] = welt.bbox;
  const k = new Kamerafahrt(baueKollision([], welt, (o-w)*111320*Math.cos((s+n)*Math.PI/360), (n-s)*111320, [], true), flach);
  const { aussen: [x,z], innen: [u,v] } = JSON.parse(readFileSync('tools/ort/hochrunst.json', 'utf8')).durchgang;
  const l = Math.hypot(u-x,v-z), dx = (u-x)/l, dz = (v-z)/l;
  let sturz = false;
  fahrt(k, 241, i => {
    const t = (1 - Math.abs(120 - i) / 120) * l, a = ort(x + t*dx, z + t*dz);
    ok(!k.trifft(a.x, a.y, a.z));
    sturz ||= k.trifft(a.x, 2.5, a.z);
    return [a, ort(a.x - dx*5.6, a.z - dz*5.6, 3.5)];
  });
  ok(sturz);
  ok(weg(k.lage, ort(x,z)) > 5);
});

test('Unter die Dachtraufe absenken und nach dem Austritt die Neigung wieder aufnehmen', () => {
  const dach = new Kameradach();
  const punkte = [-3,2.4,1, 3,2.4,1, 3,2.4,7, -3,2.4,7];
  dach.erfasse({ getAttribute: name => name === 'position' ? { array: punkte } : undefined,
    index: { array: [0,1,2, 0,2,3] } }, 0, 0);
  const k = new Kamerafahrt(feld(), flach, dach);
  fahrt(k, 361, i => {
    const z = -9 + .05 * Math.min(i, 360-i);
    return [ort(0,z), ort(0,z+5.6,3.4)];
  }, (p,i) => {
    if (i === 180) ok(p.y < 2.1 && p.z > 5, 'unter der Traufe bleibt Abstand');
  });
  ok(k.lage.y > 3.3);
});

test('Unter Bäumen bleiben die Stämme fest und eine niedrige Mauer hat eine Oberkante', () => {
  const k = new Kamerafahrt(baueKollision([], undefined, 0, 0, [[0, 3, .4], [3, 5, .25]], false, [[-2, 4, 1.8]]), flach);
  ok(k.trifft(0, 4, 3));
  ok(k.trifft(-2, 2, 4));
  ok(!k.trifft(-2, 2.11, 4));
  fahrt(k, 321, i => {
    const x = -6 + i * .04;
    return [ort(x, 0), ort(x, 6, 3.4)];
  }, p => ok(Math.hypot(p.x, p.z-3) >= .7 && Math.hypot(p.x-3, p.z-5) >= .55));
  ok(k.lage.z > 5.9);
});

test('Kampf mit Schulterversatz, Körper und erhöhtes Ziel innerhalb des Bildwinkels', () => {
  const k = new Kamerafahrt(baueKollision([], undefined, 0, 0, [[1.8, 5.4, .4]]), flach);
  const a = ort(0,0), ziel = ort(0,-3,3), b = ort(0,5.4,3);
  for (let i = 0; i < 160; i++) {
    const p = k.schritt(a,b,dt,min,ziel,1.8);
    ok(!k.trifft(p.x,p.y,p.z));
    const blick = k.rahmeKampf(a,0,1.8,ziel,55,.4,16/9);
    // Einbeschriebener Kegel (bei Querformat in beiden Achsen im Bild).
    for (const q of [ort(0,0,0), ort(0,0,1.8), ziel]) {
      const cos = ((q.x-p.x)*(blick.x-p.x) + (q.y-p.y)*(blick.y-p.y) + (q.z-p.z)*(blick.z-p.z)) / (weg(p,q)*weg(p,blick));
      ok(cos > Math.cos(55 * Math.PI / 360), 'außerhalb des Bilds in Schritt ' + i);
    }
  }
  ok(k.lage.x < 0, 'freie linke Schulter');
});

test('Kante flattert um die Abtastgrenze, die gewählte Seite bleibt stehen', () => {
  const k = new Kamerafahrt(feld([0, 2, 4, 6]), flach);
  const x = -Math.hypot(K.radius, PROBE_ABSTAND / 2);
  fahrt(k, 120, i => {
    const zitter = x + (i % 2 ? -.01 : .01);
    return [ort(zitter, 0), ort(zitter, 6, 3.4)];
  }, p => ok(p.x < -3 && p.z > 4, 'kein Wechsel bei 1 cm Schwankung'));
});

test('Schneller Einzug, verzögerte Rückfahrt und kein Trefferstoß durch die Wand', () => {
  // Prüfaufbau: Ein Riegel schließt den schmalen Gang am hinteren Armende und öffnet wieder.
  let zu = false;
  const k = new Kamerafahrt({ trifftKugel: (x, _y, z, r) => Math.abs(x) + r > 1 || (zu && z + r >= 5.5) }, flach);
  const a = ort(0,0), b = ort(0,6);
  k.schritt(a,b,dt,min);
  zu = true;
  for (let i=0; i<10; i++) k.schritt(a,b,dt,min);
  ok(k.lage.z > 5 && k.lage.z < 5.2);
  ok(!k.stossFrei(ort(0,5.25)));
  const nah = k.lage.z;
  zu = false;
  for (let i=0; i<10; i++) k.schritt(a,b,dt,min);
  equal(k.lage.z, nah);
  for (let i=0; i<10; i++) k.schritt(a,b,dt,min);
  ok(k.lage.z > nah && k.lage.z < 5.6);
  for (let i=0; i<180; i++) k.schritt(a,b,dt,min);
  ok(k.lage.z > 5.99);
});

test('Enger Kampf bei 46° Grundwinkel, beide Körperachsen im erweiterten Bild', () => {
  const k = new Kamerafahrt(feld(), flach), a = ort(0,0), ziel = { ...ort(0,-2,2.4), fuss: 1, kopf: 3 };
  const p = k.schritt(a,ort(0,1.6,1.6),dt,min,ziel);
  const b = k.rahmeKampf(a,0,1.8,ziel,46,.4,16/9);
  ok(k.bildwinkel > 46 && k.bildwinkel <= K.weitwinkel);
  const neigung = Math.atan2(b.y-p.y,p.z-b.z);
  for (const q of [ort(0,0,0), ort(0,0,1.8), ort(0,-2,1), ort(0,-2,3)])
    ok(Math.abs(Math.atan2(q.y-p.y,p.z-q.z) - neigung) < k.bildwinkel * Math.PI / 360);
});

test('Einsetzen auf der Stammachse findet seitlich eine freie Kugel', () => {
  const k = new Kamerafahrt(baueKollision([], undefined, 0, 0, [[0, 0, .55]]), flach);
  const p = k.schritt(ort(0,0), ort(0,6), dt, min);
  ok(Math.hypot(p.x,p.z) > .55 + K.radius);
  ok(!k.trifft(p.x,p.y,p.z));
});
