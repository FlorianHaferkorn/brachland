/** CPU-Probe mit der echten OrtsEingabe. Synthetische Uhr, Renderer und Dialogelemente. */
import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';
import { bereiteWehrdialog, wehrdialogbericht } from '../tools/mess/wehrdialog.mjs';
import { laufzeiten } from '../tools/mess/bildzeiten.mjs';

const { OrtsEingabe } = await tsImport(pathToFileURL(resolve('src/ui/ortsEingabe.ts')).href, import.meta.url);

async function probe(ordner, abbruch) {
  const window = new EventTarget(), document = new EventTarget(), frames = new Map();
  let nr = 0, t = 1000, jetzt = t, offen = false, bereit = false, mutation, pruefe, spaeteTasten = 0;
  const titel = 'Testregent', kamera = {};
  const requestAnimationFrame = f => { frames.set(++nr, f); return nr; };
  const cancelAnimationFrame = i => frames.delete(i);
  const render = function(s) {
    assert.equal(this, gl);
    jetzt++;
    if (s === szene) this.render({}, kamera);
    return 17;
  };
  const gl = { render }, zustand = { gl, camera:kamera, frameloop:'always' };
  const root = { getState:() => zustand, subscribe(fn) { pruefe = fn; return () => { pruefe = null; }; } };
  const szene = { traverse:fn => fn({ __r3f:{root} }) };
  Object.assign(window, { requestAnimationFrame, cancelAnimationFrame, __szene:szene });
  document.getElementById = () => ({ textContent:titel });
  document.querySelectorAll = () => offen ? [{ getAttribute:() => 'titel', querySelector:() => bereit }] : [];
  class MutationObserver {
    constructor(fn) { mutation = fn; }
    observe() {}
    disconnect() { mutation = null; }
  }
  const kontext = createContext({ window, document, performance:{now:() => jetzt}, MutationObserver,
    requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout });
  const uebertrage = fn => runInContext('(' + fn.toString() + ')', kontext);
  const schritt = (ms = 16) => {
    t += ms;
    jetzt = t+1;
    if (zustand.frameloop === 'always') assert.equal(gl.render(szene, kamera), 17);
    const liste = [...frames.values()];
    frames.clear();
    for (const f of liste) f(t);
  };
  const seite = {
    addInitScript(fn, arg) { uebertrage(fn)(arg); },
    waitForFunction(fn) { assert(uebertrage(fn)()); },
    async evaluate(fn, n) {
      const ausgabe = uebertrage(fn)(n);
      // Lange Intervalle innerhalb der Pause, über Escape hinweg und direkt im Nachlauf.
      for (let i = 0; i < n; i++) schritt(n === 90 && i === 4 ? 72 :
        !offen && bereit && i === 0 ? 45 : !offen && bereit && i === 1 ? 56 : 16);
      return structuredClone(await ausgabe);
    },
  };
  const messen = await bereiteWehrdialog(seite, titel, ordner);
  const ort = new OrtsEingabe();
  const loese = ort.binde(window, {
    fundAktiv:() => false, kannOeffnen:() => true,
    oeffne() {
      assert(ort.beginne());
      jetzt += 4; offen = true; mutation();
      jetzt += 2; zustand.frameloop = 'never'; pruefe();
      ort.sichtbar(window, () => { bereit = true; mutation(); });
    },
    schliesse() {
      ort.schliesst();
      jetzt += 3; zustand.frameloop = 'always'; pruefe();
      jetzt += 2; offen = false; mutation();
      ort.verborgen();
    },
  });
  // Der zu spät registrierte Hörer muss beide Tasten verpassen.
  window.addEventListener('keydown', () => spaeteTasten++, true);
  function druecke(code) {
    jetzt++;
    for (const typ of ['keydown', 'keyup']) {
      const e = Object.assign(new Event(typ, { cancelable:true }), { code });
      Object.defineProperty(e, 'timeStamp', { value:jetzt-2 });
      window.dispatchEvent(e);
      assert(e.defaultPrevented);
    }
  }
  try {
    return await messen(() => {
      druecke('KeyF');
      assert(offen && !bereit);
      schritt(); assert(!bereit);
      schritt(); assert(bereit);
      if (abbruch) throw Error('UI abgebrochen');
    }, () => { druecke('Escape'); assert(!offen); });
  } finally {
    loese();
    assert.equal(spaeteTasten, 0);
    assert.equal(frames.size, 0);
    assert.equal(window.__wehrdialogEnde, undefined);
    assert.equal(gl.render, render);
    assert.equal(mutation, null);
    assert.equal(pruefe, null);
  }
}

const ort = mkdtempSync(tmpdir() + '/wehrdialog-test-');
try {
  const b = await probe(ort, false);
  const pfad = ort + '/' + readdirSync(ort)[0];
  const roh = JSON.parse(readFileSync(pfad+'/roh.json', 'utf8'));
  assert.deepEqual(wehrdialogbericht(roh), b);
  assert.deepEqual(JSON.parse(readFileSync(pfad+'/bericht.json', 'utf8')), b);
  assert.deepEqual(b.vorher, laufzeiten(roh.bilder.slice(0,60)));
  assert.deepEqual(b.nachher, laufzeiten(roh.bilder.slice(-60)));
  assert.deepEqual(b.oeffnen, { ereignisBisCaptureMs:2, domMs:4, aktionenBereitMs:29, pauseMs:6 });
  assert.equal(b.lesen.aufrufe, 0);
  assert.equal(b.schliessen.ereignisBisCaptureMs, 2);
  assert.equal(b.schliessen.domMs, 5);
  assert.equal(b.schliessen.aktivMs, 3);
  assert.equal(b.schliessen.ersterHauptbeginnMs, 44);
  assert.equal(b.schliessen.erstesHauptendeMs, 46);
  assert.equal(b.schliessen.ersterRafMs, 43);
  assert.deepEqual(b.ersteRafAbstaendeMs, [56,...Array(9).fill(16)]);
  assert.deepEqual(b.ersteHauptabstaendeMs, b.ersteRafAbstaendeMs);
  assert.deepEqual(b.spitzen.map(s=>s.rafMs), [72,45,56]);
  assert.equal(b.nachher.ueber50ms, 1);
  assert.equal(b.vorher.ueber25ms, 0);
  assert.deepEqual(b.spitzen.map(s => [s.von,s.bis]), [['lesen','lesen'],['lesen','nachher'],['nachher','nachher']]);
  assert.deepEqual(b.hauptluecken.map(l => l.ms), [56]);
  assert.equal(b.pause.haupt, 0);
  assert.equal(b.hauptVorher, 60);
  assert.equal(b.hauptNachher, 60);
  assert(b.pause.dauerMs > b.lesen.dauerMs);
  // Ein später Beobachter und ein ausgelassener Hauptaufruf müssen unterscheidbar bleiben.
  const auswerten = aenderung => wehrdialogbericht({ ...roh, ...aenderung });
  const { marken, bilder, aufrufe } = roh;
  const mod = (name, fn) => marken.map(m => m[0] === name ? fn(m) : m);
  assert.equal(auswerten({ marken:mod('KeyF', m => m.slice(0,2)) }).oeffnen.ereignisBisCaptureMs, null);
  const mitLeck = auswerten({ aufrufe:[...aufrufe, [bilder[80][0], bilder[80][0]+31, 'haupt']].sort((a,b)=>a[0]-b[0]) });
  assert.equal(mitLeck.lesen.haupt, 1);
  assert.equal(mitLeck.rufspitzen[0].phase, 'lesen');
  const stumm = auswerten({ aufrufe:aufrufe.filter(([t]) => t < bilder[10][0] || t >= bilder[13][0]) });
  assert.equal(stumm.hauptluecken[0].ms, 64);
  assert.equal(stumm.vorher.ueber25ms, 0);
  const beobachter = auswerten({ bilder:bilder.map(([t,u],i) => [t,i===33 ? u+12 : u]) });
  assert.equal(beobachter.spitzen[0].rafMs, 16);
  assert.equal(beobachter.spitzen[0].beobachterMs, 28);
  assert.throws(() => auswerten({ fehler:['Sichtbarkeit verloren'] }), /Sichtbarkeit/);
  assert.throws(() => auswerten({ marken:marken.slice(1) }), /Marke KeyF/);
  assert.throws(() => auswerten({ marken:[...marken,marken[0]] }), /Marke KeyF/);
  assert.throws(() => auswerten({ marken:mod('zu', () => ['zu', 4]) }), /Reihenfolge/);
  assert.throws(() => auswerten({ bilder:[bilder[0],...bilder] }), /rAF/);
  assert.throws(() => auswerten({ aufrufe:[[1,null,'haupt']] }), /Renderaufruf/);
  assert.throws(() => auswerten({ aufrufe:aufrufe.slice(0,10) }), /Wiederaufnahme/);
  assert.throws(() => auswerten({ bilder:bilder.slice(55) }), /zu kurz/);
  await assert.rejects(probe(ort, true), /UI abgebrochen/);
  assert.equal(readdirSync(ort).length, 2);
  const abbruch = readdirSync(ort).map(name => ort + '/' + name).find(p => p !== pfad);
  assert.deepEqual(readdirSync(abbruch), ['roh.json']);
  assert.throws(() => wehrdialogbericht(JSON.parse(readFileSync(abbruch+'/roh.json','utf8'))), /UI-Folge abgebrochen/);
} finally {
  rmSync(ort, { recursive:true, force:true });
}
console.log('Wehrdialog geprüft.');
