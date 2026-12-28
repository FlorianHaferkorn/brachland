/** D1705–D1708. Die Daten des tatsächlich gebundenen Materials, ohne WebGL. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShaderLib, type DataTexture } from 'three';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { BACHWERTE, beckenwellen } from '../src/engine/bachfein.js';
import { wetterBei, WETTERWERTE } from '../src/engine/wetter.js';
import { Wildbachplan } from '../src/data/schema.js';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=oental&weltlook=1&bachfein=1'),
});
const { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
const material = baueWasserMaterial(false,false,'band');
const sh = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
material.onBeforeCompile(sh,null!);
const { data, width: b, height: h } = (sh.uniforms.uFlocken.value as DataTexture).image;
assert(data instanceof Uint8Array);
const daten = data;
const { fein } = BACHWERTE;
const n = b*h;
const falsch = (werte: Partial<typeof fein>) =>
  !Wildbachplan.safeParse({ ...BACHWERTE, fein: { ...fein, ...werte } }).success;

test('Nachlauf hat getrennte Fäden in Fließrichtung und endet nach 1 bis 2 m', () => {
  // Vier Nachbarn einschließlich der Wiederholungsnähte. Setzung für
  // einen dichten Kern ≥60 %, Zellfläche bei Normalabfluss 1 cm².
  assert.equal(b,256); assert.equal(h,512);
  const kern = (i: number) => daten[4*i] >= .6*255;
  const besucht = new Uint8Array(n);
  let gesamt = 0, groesster = 0, quer = 0, laengs = 0;
  for (let i=0; i<n; i++) {
    if (besucht[i] || !kern(i)) continue;
    const stapel = [i];
    let flaeche = 0;
    while (stapel.length) {
      const j = stapel.pop()!;
      if (besucht[j] || !kern(j)) continue;
      besucht[j] = 1;
      flaeche++;
      const rechts = j%b === b-1 ? j-b+1 : j+1, unten = (j+b)%n;
      if (!kern(rechts)) quer++;
      if (!kern(unten)) laengs++;
      stapel.push(rechts,unten,j%b ? j-1 : j+b-1,(j-b+n)%n);
    }
    groesster = Math.max(groesster,flaeche);
    gesamt += flaeche;
  }
  // Setzungen gegen leere, kompakte und richtungslose Felder.
  assert(gesamt/n>.10 && gesamt/n<.25);
  assert(groesster<800 && quer>1.3*laengs);
  assert(falsch({ nachlaufM: 2.1 }) && falsch({ nachlaufM: .9 }));
  assert(sh.fragmentShader.includes('1.-smoothstep(.85,'+fein.nachlaufM.toFixed(7)+',ab)'));
  assert.match(sh.fragmentShader,/feld\.r-\.21\*max\(0\.,ab\)/);
  assert.match(sh.fragmentShader,/faden\*spur\*quelle/);
});

test('Aufprall streut über 20 bis 60 cm, mit feiner und grober Körnung', () => {
  const [kurz,lang] = fein.aufprallM;
  let summe = 0, quadrate = 0, nah = 0, fern = 0;
  for (let i=0; i<n; i++) {
    // Volle Impulsstärke bei 1 m Fallhöhe und Grundabfluss.
    const laenge = kurz+(lang-kurz)*daten[4*i+3]/255;
    assert(laenge>=.20 && laenge<=.60);
    summe += laenge;
    quadrate += laenge**2;
    const korn = (j: number) => daten[4*(i-i%b+(i+j)%b)+1]/255;
    nah += Math.abs(korn(1)-korn(0));
    fern += Math.abs(korn(8)-korn(0));
  }
  // Setzungen für die Streuung in m und die mittleren Kontraste
  // auf 1 und 8 cm. Ein gleichförmiges oder weißes Rauschen fällt durch.
  assert(Math.sqrt(quadrate/n-(summe/n)**2)>.045);
  assert(nah/n>.08 && fern>1.4*nah);
  assert.match(sh.fragmentShader,/stoss\*feld\.a/);
  assert.match(sh.fragmentShader,/dicht\*walze/);
  assert(falsch({ aufprallM: [.1,.6] }) && falsch({ aufprallM: [.2,.7] }));
});

test('Kapillar-Schwerewellen bleiben unter 2 cm und neigen sich vorwiegend längs des Bachs', () => {
  const wellen = beckenwellen();
  for (const w of wellen) {
    assert(w.laenge>=.05 && w.laenge<=.40);
    assert(Math.abs(w.omega**2 - (9.81*w.k+.073*w.k**3/1000))<1e-9);
    assert(sh.fragmentShader.includes(w.steigung.toFixed(7)+'*cos(winkel+paket+biegung)*sichtbar*gruppe*gruppe'));
  }
  assert(wellen.reduce((s,w) => s+2*w.steigung/w.k,0)<.02);
  let laengs = 0, quer = 0;
  for (let i=0; i<10000; i++) {
    let a = 0, b = 0;
    for (const w of wellen) {
      const neigung = w.steigung*Math.cos(w.omega*i*.01);
      a += neigung*w.laengs;
      b += neigung*w.quer;
    }
    laengs += a*a;
    quer += b*b;
  }
  // Mittlere quadratische Neigung unabhängiger Phasen = Σ (A k)²/2.
  const soll = wellen.reduce((s,w) => s+w.steigung**2/2,0);
  assert(Math.abs((laengs+quer)/10000-soll)<.001*soll && laengs>1.5*quer);
  assert(falsch({ wellen: [[.35,.014,0],[.25,.004,0],[.10,.003,0]] }));
});

test('Ringfronten folgen dem Niederschlag und enden auch bei noch nassem Boden', async () => {
  const { Regenschutz } = await import('../src/world/regenschutz.js');
  const { setzeRegenmaterial } = await import('../src/world/regenmaterial.js');
  const schutz = new Regenschutz();
  const wetter = (tag: number) => wetterBei(WETTERWERTE.saat,tag*TAG_SEKUNDEN,500);
  const danach = wetter(.6);
  assert.equal(sh.uniforms.uSchauer.value,0);
  setzeRegenmaterial(wetter(.4),schutz,1);
  assert(sh.uniforms.uSchauer.value>.8 && sh.uniforms.uRegenzeit.value>0);
  setzeRegenmaterial(danach,schutz,30);
  assert(danach.bodennaesse>0 && sh.uniforms.uSchauer.value<.001);
  assert.match(sh.fragmentShader,/if \(uSchauer > .001/);
  assert.match(sh.fragmentShader,/tropfenring\(regenort\)\*uSchauer/);
  schutz.dispose();
});
