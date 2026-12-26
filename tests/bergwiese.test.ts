/** Bergwiese (D1461): Bestand und Netze ohne Darstellung. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Krautstandort } from '../src/world/hofkraut.js';
import { bestandsanteil, SAMMELWEG, sammleWiese, strohmass, WIESE_WEIT, WIESENARTEN, wieseInZelle, wiesenmass, wiesenplatz, nahanteil, WIESE_UEBERGABE, type Wiesenpflanze } from '../src/world/bergwiese.js';
import * as THREE from 'three';
import { wiesenmaterial, wiesennetz } from '../src/world/bergwiesenbau.js';
import { BEWEGUNG } from '../src/spieler/tempo.js';

const wiese: Krautstandort = { hoehe: () => 5, biom: () => 'wiese', aufgabe: () => 1, wandabstand: () => 99, belegt: () => false };
const feld = (ort: Krautstandort, r = 40): Wiesenpflanze[] => { const l: Wiesenpflanze[] = []; for (let i = -r; i < r; i++) for (let j = -r; j < r; j++) { const p = wieseInZelle(i, j, ort); if (p) l.push(p); } return l; };

test('derselbe Fleck trägt immer denselben Bestand, jede Art kommt vor', () => {
  const a = feld(wiese, 90); assert.deepEqual(a, feld(wiese, 90));
  WIESENARTEN.forEach((n, k) => assert.ok(a.some(p => p.art === k), n));
});
test('Überständer lassen Lücken und stehen nicht auf jeder Zelle', () => {
  const je = feld(wiese, 90).length / 180 ** 2; assert.ok(je > .15 && je < .75, String(je));
});
test('Weg, Wasser, Wald und gemähte Flächen bleiben frei oder dünn', () => {
  assert.equal(feld({ ...wiese, belegt: () => true }).length, 0);
  assert.equal(feld({ ...wiese, biom: () => 'wald' }).length, 0);
  assert.ok(feld({ ...wiese, belegt: x => Math.abs(x) < 1 }).every(p => Math.abs(p.x) >= 1.1));
  assert.ok(feld({ ...wiese, aufgabe: () => 0 }).length < .5 * feld(wiese).length);
});
test('Blüten stehen in Gruppen: Nachbarn sind öfter von derselben Art als im Mittel', () => {
  const b = feld(wiese, 90).filter(p => p.art > 1), gleich = (p: Wiesenpflanze) => { const n = b.filter(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 1.5); return n.length ? n.filter(q => q.art === p.art).length / n.length : NaN; };
  const w = b.slice(0, 400).map(gleich).filter(v => !Number.isNaN(v)); assert.ok(w.reduce((s, v) => s + v, 0) / w.length > .55);
});
test('Pflanzen haben natürliches Maß, das ferne Netz ist leichter', () => {
  for (const art of WIESENARTEN) {
    const nah = wiesennetz(art, 7, false), fern = wiesennetz(art, 7, true); nah.computeBoundingBox();
    const h = nah.boundingBox!.max.y; assert.ok(h > .15 && h < 1.05, `${art} ${h}`); assert.ok(nah.boundingBox!.min.y > -.05);
    assert.ok(fern.index!.count < .65 * nah.index!.count, art); assert.ok(nah.index!.count / 3 < 1000, art); assert.equal(nah.getAttribute('quer').count, nah.getAttribute('position').count);
  }
});
test('Der Bestand lichtet sich zum Rand hin stetig', () => {
  let vor = 1; for (let r = 0; r <= WIESE_WEIT; r++) { const a = bestandsanteil(r); assert.ok(a <= vor && vor - a < .08); vor = a; }
  assert.equal(bestandsanteil(5), 1); assert.ok(bestandsanteil(WIESE_WEIT) < .25);
});

test('Bis 12 m bleiben D1461-Los, Maßstab und Kamera-Netzwahl auch für Blüten erhalten', () => {
  for (let i = 0; i <= 120; i++) {
    const d = i / 10;
    for (let k = 0; k <= 100; k++) assert.equal(wiesenmass(d, k / 100), Number(k / 100 <= bestandsanteil(d)));
    for (const kamera of [0, 8, 10.999, 11, 12, 16]) assert.equal(nahanteil(d, kamera), Number(kamera < 11));
  }
  for (const kamera of [0, 8, 10, 10.999, 11, 16]) {
    let vor = nahanteil(12, kamera);
    for (let i = 121; i <= 340; i++) {
      const nah = nahanteil(i / 10, kamera);
      assert.ok(nah >= 0 && nah <= vor);
      if (i >= 160 || kamera >= 11) assert.equal(nah, 0);
      vor = nah;
    }
  }
  assert.ok(nahanteil(14, 8) === .5);
});

test('Grasfluss lässt hinter 12 m die verbleibenden Blüten stetig auslaufen', () => {
  for (let k = 0; k <= 100; k++) {
    const los = k / 100;
    let vor = wiesenmass(12, los);
    for (let i = 121; i <= 340; i++) {
      const mass = wiesenmass(i / 10, los);
      assert.ok(mass <= vor && vor - mass <= .006001);
      assert.ok(vor ** 2 - mass ** 2 <= .012001);
      vor = mass;
    }
    assert.equal(vor, 0);
    if (los > bestandsanteil(12)) continue;
    const endet = WIESE_WEIT - 3 * los;
    assert.ok(Math.abs(wiesenmass((12 + endet) / 2, los) - .5) < 1e-8);
    assert.equal(wiesenmass(endet, los), 0);
  }
  assert.ok(wiesenmass(25, .02) > wiesenmass(25, .96));
});

// D1461. Für ein aus der Ferne bildpunktbreites Band ist die Fläche
// proportional zur Höhe, für die Ährchen proportional zum Quadrat.
function alteHoehe(d: number, los: number) {
  if (d > WIESE_WEIT || los > bestandsanteil(d)) return 0;
  const h = 1 - THREE.MathUtils.smoothstep(d,.72 * WIESE_WEIT,WIESE_WEIT);
  return h < .05 ? 0 : h;
}

test('Rispen und Altgras behalten mindestens die D1461-Deckung vor gegenseitiger Verdeckung', t => {
  for (const d of [20,25,30]) {
    const mittel = (f: typeof strohmass, exponent: number) => {
      let summe=0;
      for(let k=0;k<1000;k++) summe+=f(d,(k+.5)/1000)**exponent;
      return summe/1000;
    };
    const alt=mittel(alteHoehe,1), vier=mittel(wiesenmass,2), neu=mittel(strohmass,2);
    t.diagnostic(`${d} m, Deckung des Halmbands ohne / Runde 4 / Runde 5 in %: ${[alt,vier,neu].map(v=>(100*v).toFixed(1)).join(' / ')}`);
    assert.ok(neu>=alt && alt>vier);
  }
  for (let k=0; k<=100; k++) {
    const los=k/100;
    let vor=1;
    for (let i=0; i<=350; i++) {
      const d=i/10, neu=strohmass(d,los), alt=alteHoehe(d,los);
      if (d<=12) assert.equal(neu,alt);
      assert.ok(neu**2 >= alt-1e-10 && neu<=vor);
      if (i>120) assert.ok(vor**2-neu**2 <= .023063);
      vor=neu;
    }
    assert.equal(vor,0);
  }
});

test('Überständer mit mehr als 25 Prozentpunkten Deckungsänderung je Meter Weg', t => {
  // 40 Schritte à 1 m über die freie Testwiese, beide Richtungen des
  // Entfernungswechsels, alle Wurzeln im 34-m-Kreis samt Ein- und Austritt.
  // Normiert auf die ganze Pflanze, vor Sichtkegel und gegenseitiger Verdeckung.
  const bestand=feld(wiese,90);
  for (const stroh of [true,false]) {
    const pflanzen=bestand.filter(p=>(p.art<2)===stroh);
    const mass=stroh ? strohmass : wiesenmass;
    let alt=0, neu=0, runde4=0;
    for (let x=-20;x<20;x++) {
      let vorher=0, jetzt=0;
      for (const p of pflanzen) {
        const a=Math.hypot(p.x-x,p.z), b=Math.hypot(p.x-x-1,p.z);
        if (Math.min(a,b)>WIESE_WEIT) continue;
        const sprung=(f: typeof mass, exponent=2) => Number(Math.abs(f(a,p.los)**exponent-f(b,p.los)**exponent)>.25);
        vorher+=sprung(alteHoehe,stroh ? 1 : 2);
        runde4+=sprung(wiesenmass);
        jetzt+=sprung(mass);
      }
      assert.ok(4*jetzt<=vorher,JSON.stringify({x,stroh,vorher,jetzt}));
      alt+=vorher;
      neu+=jetzt;
    }
    t.diagnostic(`${stroh?'Rispen und Altgras':'Blüten'} je m ohne ${alt/40}, Runde 4 ${runde4/40}, Runde 5 ${neu/40}`);
    assert.ok(alt>0 && 4*neu<=alt);
  }
});

test('Der Bestand stellt vor dem Nachziehen aus jeder Richtung alle Wurzeln bis 34 m bereit', () => {
  const x = -.001, z = .619;
  const sichtbar = (p: Wiesenpflanze) => Math.hypot(p.x - x, p.z - z) < WIESE_WEIT;
  const soll = feld(wiese, 65).filter(sichtbar), cache = new Map<number, Wiesenpflanze | null>();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const bestand = sammleWiese(x + SAMMELWEG * Math.cos(a), z + SAMMELWEG * Math.sin(a), wiese, cache, true);
    assert.deepEqual(bestand.filter(sichtbar), soll);
  }
  for (const r of [WIESE_WEIT, WIESE_UEBERGABE]) {
    const anzahl = soll.filter(p => Math.hypot(p.x - x, p.z - z) < r).length;
    assert.ok(anzahl <= wiesenplatz(r));
  }
});

test('D1461-Netze ohne Fernton, gleiche Windrechnung und Bandbreite vor der Verkleinerung', () => {
  const dreiecke = [[388,80], [960,180], [456,108], [234,90], [348,144], [248,108], [152,80]];
  for (const [i, art] of WIESENARTEN.entries()) {
    for (const leicht of [false, true]) {
      const netz = wiesennetz(art, 1461 + i, leicht);
      assert.equal(netz.hasAttribute('fernton'), false);
      assert.equal(netz.index!.count / 3, dreiecke[i][Number(leicht)]);
      netz.dispose();
    }
  }
  const shader = (fluss: boolean) => {
    const material = wiesenmaterial({ value: 0 }, fluss);
    const s = { ...THREE.ShaderLib.standard, uniforms: {} };
    material.onBeforeCompile(s as never, {} as THREE.WebGLRenderer);
    material.dispose();
    return s;
  };
  const vorher = shader(false), nachher = shader(true);
  assert.match(nachher.vertexShader, /transformed \*= auslauf;/);
  assert.equal(nachher.vertexShader.replace('\nattribute float auslauf;', '').replace('  transformed *= auslauf;\n', ''), vorher.vertexShader);
  assert.equal(nachher.fragmentShader, vorher.fragmentShader);
});

test('D1441: Auf der Bergwiese stehen Rispen über der Duckhöhe', () => {
  const art = WIESENARTEN.indexOf('rispe'), g = wiesennetz('rispe', 1461 + art, false);
  g.computeBoundingBox();
  assert.ok(feld(wiese).some(p => p.art === art && g.boundingBox!.max.y * p.mass - .015 > BEWEGUNG.schleichen.hoehe));
});
