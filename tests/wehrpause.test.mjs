// Reine CPU-Probe. Kein WebGL initialisieren, nur Aufrufe am Ausgang mitzählen.
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { createRoot } from '@react-three/fiber';
import * as T from 'three';
import { tsImport } from 'tsx/esm/api';
import { pathToFileURL } from 'node:url';

// In eigenem Node-Prozess ausführen, wie die übrigen .mjs-Proben.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.location = new URL('http://localhost/?region=oental&weltlook=1');
const lade = pfad => tsImport(pathToFileURL(process.cwd() + '/src/' + pfad).href, import.meta.url);
const { WasserUmgebung } = await lade('scenes/WasserUmgebung.tsx');
const { HOFBAU_AN } = await lade('world/echt.ts');
const { Kontur, konturAn, aoStaerke, aoReichweite } = await lade('scenes/Kontur.tsx');
const { STIMMUNG } = await lade('world/stimmung.ts');
const { mitTallicht } = await lade('world/milbingerlicht.ts');
// Eine aktive Wurzel mit dem Pausenschalter der RegionsSzene. Kein Spielzustand und kein DOM.
// Beim Zurückkehren muss dieselbe Szene mit derselben Hauptkamera weiterzeichnen.
const wartend = new Map();
let id = 0, zeit = 0, seite = 0, stufe = 0, ziel = null, glAufrufe = 0, welt = 0, zustand, szene;
globalThis.requestAnimationFrame = f => { wartend.set(++id, f); return id; };
globalThis.cancelAnimationFrame = i => wartend.delete(i);
const ziele = new Set(), kameras = new Set();
const gl = {
  coordinateSystem: T.WebGLCoordinateSystem, xr: { enabled: false }, shadowMap: { autoUpdate: true },
  info: { reset() { }, render: { frame: 0 } }, setPixelRatio() { }, getPixelRatio: () => 1, setSize() { },
  getRenderTarget: () => ziel, getActiveCubeFace: () => seite, getActiveMipmapLevel: () => stufe,
  setRenderTarget(z, s = 0, m = 0) {
    ziel = z; seite = s; stufe = m;
    if (z) ziele.add(z);
  },
  getScissorTest: () => false, getScissor: v => v.set(0, 0, 1280, 720), setScissor() { }, setScissorTest() { },
  render(s, k) {
    glAufrufe++;
    this.info.render.frame++;
    if (s === zustand?.scene) {
      welt++;
      kameras.add(k);
    }
  }
};

const root = createRoot({});
const licht = [STIMMUNG.nacht, STIMMUNG.daemmerung].map(s => mitTallicht(s));
const proben = [];
async function zeige(phase, pause, n, lichtId = 0, width = 1280) {
  const s = licht[lichtId], vor = [glAufrufe, welt, ziele.size, kameras.size];
  await act(async () => {
    await root.configure({ gl, size: { width, height: width * 9 / 16, left: 0, top: 0 }, dpr: [1, 1],
      camera: { fov: 55, near: .2, far: 12000, position: [0, 3.4, 6] }, frameloop: pause ? 'never' : 'always' });
    const werte = { zenit: s.zenit, horizont: s.horizont, dunst: s.nebel, sonne: s.sonne, sonnenstand: s.sonnenstand,
      scheibe: s.scheibe, hof: s.hof, atmosphaere: s.atmosphaere };
    const store = root.render(h(WasserUmgebung, { werte }, h(Kontur, {
      an: konturAn(!HOFBAU_AN), ao: aoStaerke(1.4), aoRadius: aoReichweite(8), bloom: .12,
      schacht: .45, sonne: s.sonnenstand, sonnenFarbe: s.sonne })));
    zustand = store.getState();
    szene ??= zustand.scene;
    assert.equal(zustand.scene, szene);
    assert.equal(zustand.frameloop, pause ? 'never' : 'always');
  });
  const vorRaf = glAufrufe - vor[0];
  for (let i = 0; i < n; i++) {
    zeit += 1000 / 60;
    const liste = [...wartend.values()];
    wartend.clear();
    await act(async () => { for (const f of liste) f(zeit); });
  }
  const [aufrufe, haupt, neueZiele, neueKameras] = [glAufrufe, welt, ziele.size, kameras.size].map((v, i) => v - vor[i]);
  const messung = { phase, n, vorRaf, aufrufe, haupt, neueZiele, neueKameras, rest: wartend.size };
  proben.push(messung);
  console.log(JSON.stringify(messung));
}

await zeige('Laden', false, 8);
await zeige('Aussen', false, 60);
await zeige('Oeffnen', true, 1);
await zeige('Lesen', true, 90);
await zeige('Zurueck', false, 1);
await zeige('Weiter', false, 60);
await zeige('Lichtwechsel', false, 1, 1);
await zeige('Groessenwechsel', false, 1, 1, 960);
await act(async () => root.unmount());

const [start, aussen, oeffnen, lesen, zurueck, weiter, wechsel, groesse] = proben;
assert(start.vorRaf > 0 && start.neueZiele > 0 && start.neueKameras === 1);
for (const p of [oeffnen, lesen]) {
  assert.equal(p.aufrufe, 0, p.phase);
  assert.equal(p.rest, 0, p.phase);
}
for (const p of [aussen, zurueck, weiter]) {
  assert.equal(p.haupt, p.n, p.phase);
  assert.equal(p.vorRaf, 0, p.phase);
  assert.equal(p.aufrufe / p.n, aussen.aufrufe / aussen.n, p.phase);
  assert.equal(p.neueZiele + p.neueKameras, 0, p.phase);
}
assert.equal(wechsel.haupt, 1);
assert(wechsel.vorRaf > 0, 'Kontrollwechsel muss den Wasserhimmel neu filtern');
assert.equal(wechsel.vorRaf, start.vorRaf);
assert.equal(wechsel.neueZiele, 0, 'Lichtwechsel muss dieselben Ziele wiederverwenden');
assert(groesse.neueZiele > 0 && groesse.vorRaf === 0, 'Pixelmaßänderung muss neue Bildziele zeigen und den Himmel behalten');
