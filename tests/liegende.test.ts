/**
 * D1802/D1803: Wer erlöst wird und etwas trägt, bleibt liegen, bis es genommen ist. Weggehen, Rasten, Speichern und Laden
 * ändern daran nichts. Getötete und Gereinigte geben ihren Lohn wie bisher sofort.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import type { Kampfbericht } from '../src/kampf/kampfende.js';
import type { HoehenFeld } from '../src/world/lod.js';
import type { Spielstand } from '../src/spiel/spielstand.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?erloesen=1&regentenlohn=1') });
const { folgenDerBegegnung } = await import('../src/spiel/begegnungen.js');
const { falle, vomTraeger } = await import('../src/spiel/buendel.js');
const { reinigeKleintier } = await import('../src/spiel/kleintiere.js');
const { liegtNoch, naechsterLiegender, nimmVomLiegenden } = await import('../src/spiel/liegende.js');
const { LOHN, gleiterNachLohn } = await import('../src/spiel/regentenlohn.js');
const { vermerkeBegegnung } = await import('../src/spiel/reviere.js');
const { exportiere, importiere } = await import('../src/spiel/speicherformat.js');
const { LEERER_STAND, ergaenzeStand } = await import('../src/spiel/spielstand.js');

const QUELLTOPF = 'verhaertet:quelltopf', HIER = { region: 'oental', x: 100, z: 50 };
const G = [{ id: 'gleiter', wirkung: { art: 'werkzeug' } }, { id: 'chitinspan', wirkung: { art: 'material' }, gewicht: .1, traglast: 5, liegtBeiTod: true }] as unknown as Parameters<typeof falle>[2];
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...structuredClone(LEERER_STAND), region: 'oental', beutel: {}, ...neu });
function lade(s: Spielstand): Spielstand {
  const r = importiere(exportiere(s).text, ergaenzeStand);
  assert(r.ok, r.ok ? '' : r.grund);
  return r.stand;
}
const treffe = (s: Spielstand, ausgang: Kampfbericht['gegner'][number]['ausgang'], id = QUELLTOPF, zeit = 9) => folgenDerBegegnung(s, { sieg: true, markenLadung: null,
  gegner: [{ id: 'g1', art: 'grathorn', kreatur: 'grathorn', mensch: false, platz: 1, ausgang, aufgegeben: false, x: HIER.x, z: HIER.z, blick: 1.5 }] },
{ begegnung: id, vorkommen: id, region: 'oental', zeit });
const frei = (s: Spielstand) => gleiterNachLohn(s.regenten, s);

test('Das erlöste Grathorn behält den Gleiter, bis man ihn nimmt', () => {
  const f = treffe(stand(), 'erloest');
  assert.deepEqual([f.stand.beutel, f.stand.erloest, frei(f.stand)], [{}, [QUELLTOPF], false]);
  assert.deepEqual(f.stand.liegende, [{ id: QUELLTOPF, kreatur: 'grathorn', ...HIER, blick: 1.5, inhalt: { gleiter: 1 } }]);
  assert(f.hinweis!.endsWith(LOHN.gleiter.hinweis));
  const n = nimmVomLiegenden(f.stand, HIER, G)!, danach = { ...f.stand, ...n.stand };
  assert.deepEqual([n.genommen, danach.beutel, danach.liegende, frei(danach)], [{ gleiter: 1 }, { gleiter: 1 }, [], true]);
  assert.equal(nimmVomLiegenden(danach, HIER, G), null, 'nur einmal');
});

test('Weggehen, Fallen, Speichern und Laden: Der Gleiter bleibt am Tier', () => {
  let s = lade(treffe(stand(), 'erloest').stand);
  assert.equal(naechsterLiegender(s, { ...HIER, x: HIER.x + 300 }), null);
  assert.equal(naechsterLiegender(s, { ...HIER, region: 'fahlmoos' }), null);
  assert.equal(nimmVomLiegenden(s, { ...HIER, x: HIER.x + 300 }, G), null);
  s = lade(falle(s, { ...HIER, x: 900 }, G, 20));
  assert.deepEqual([liegtNoch(s, 'gleiter'), frei(s)], [true, false]);
  assert.deepEqual(nimmVomLiegenden(s, HIER, G)?.genommen, { gleiter: 1 });
});

test('Getötet und gereinigt wie bisher: sofort im Beutel, niemand bleibt liegen', () => {
  for (const ausgang of ['getoetet', 'gereinigt'] as const) {
    const s = treffe(stand(), ausgang).stand;
    assert.deepEqual([s.beutel.gleiter, 'liegende' in s, frei(s)], [1, false, true], ausgang);
  }
});

test('Wer nichts trägt, bleibt nicht liegen. Alte Stände behalten den Gleiter', () => {
  assert(!('liegende' in treffe(stand(), 'erloest', 'grathorn:1:2').stand));
  assert.equal(frei(stand({ erloest: [QUELLTOPF] })), true);
});

test('Gleiche Regel für das Bündel: am Erlösten nehmen, was nicht passt, bleibt dort', () => {
  const zweimal = falle(falle(stand({ beutel: { chitinspan: 7 } }), HIER, G, 1), { ...HIER, x: 160 }, G, 2);
  const f = treffe(zweimal, 'erloest', 'grathorn:1:2'), s = lade(f.ereignisse.reduce(vermerkeBegegnung, f.stand));
  assert.deepEqual([s.liegende?.[0].inhalt, s.buendel, vomTraeger(s, G)], [{ chitinspan: 7 }, [], null]);
  const erst = { ...s, ...nimmVomLiegenden(s, HIER, G)!.stand };
  assert.deepEqual([erst.beutel, erst.liegende?.[0].inhalt, nimmVomLiegenden(erst, HIER, G)], [{ chitinspan: 5 }, { chitinspan: 2 }, null]);
  const tot = treffe(zweimal, 'getoetet', 'grathorn:1:2');
  assert.deepEqual(vomTraeger(tot.ereignisse.reduce(vermerkeBegegnung, tot.stand), G)?.genommen, { chitinspan: 5 }, 'getötet wie bisher');
});

test('Auch ein erlöstes Kleintier behält das Bündel', () => {
  const zweimal = falle(falle(stand({ beutel: { chitinspan: 3 } }), HIER, G, 1), { ...HIER, x: 160 }, G, 2);
  const tier = { id: 'alpenmurmel:1:2', kreatur: 'alpenmurmel', name: 'Murmel', x: 101, z: 50, abstand: 1, mutation: 2 } as Parameters<typeof reinigeKleintier>[1];
  const s = { ...zweimal, ...reinigeKleintier(zweimal, tier, 'oental', 5, true)!.stand };
  assert.deepEqual([s.liegende?.map(l => [l.kreatur, l.inhalt]), s.buendel], [[['alpenmurmel', { chitinspan: 3 }]], []]);
  assert(!('liegende' in reinigeKleintier(zweimal, tier, 'oental', 5)!.stand), 'gereinigt wie bisher');
});

test('Gezeichnet wird das letzte Bild des Kampfs, am Boden und mit Gehörn', async () => {
  const platz = await import('../src/kampf/Kampfplatz.js'), { lade: hole } = await import('./tierlader.js');
  const feld: HoehenFeld = { hoehe: () => 180, wasserTiefe: () => 0, nass: () => 0, teiche: [], biom: () => 'wiese', bodenfarbe: (_x, _z, z) => z, breiteMeter: 100, tiefeMeter: 100 };
  for (const [kreatur, hoch] of [['grathorn', 1.0], ['nebelgams', 1.0], ['alpenmurmel', .5]] as const) {
    const art = platz.kampfartVon(kreatur), datei = art && platz.kampfdatei(art);
    assert.equal(!!datei, kreatur !== 'alpenmurmel', kreatur);
    const statisch = await hole(kreatur), rig = datei ? await hole(datei.replace('/creatures/', '').replace('.glb', '')) : null;
    const k = platz.baueLiegenden({ id: 'x', kreatur, x: 10, z: 20, blick: .7 }, statisch.scene, rig && { scene: rig.scene, clips: rig.animations }, feld)!;
    const stehend = new THREE.Box3().setFromObject(statisch.scene, true), kasten = new THREE.Box3();
    k.gruppe.updateMatrixWorld(true);
    k.gruppe.traverse(o => { if ((o as THREE.Mesh).isMesh && o.visible && !((o as THREE.Mesh).material as THREE.Material).transparent && o.parent?.visible) kasten.expandByObject(o, true); });
    assert(Math.hypot(kasten.getCenter(new THREE.Vector3()).x - 10, kasten.getCenter(new THREE.Vector3()).z - 20) < 1.5, `${kreatur} liegt am Ort`);
    assert(kasten.min.y > 180 - .35 && kasten.min.y < 180.1, `${kreatur} liegt auf dem Boden: ${(kasten.min.y - 180).toFixed(2)} m`);
    assert(kasten.max.y - 180 < Math.max(hoch, (stehend.max.y - stehend.min.y) * .95), `${kreatur} liegt: ${(kasten.max.y - 180).toFixed(2)} m hoch`);
    k.loese();
  }
});

test('Am Hang liegt es auf wie in der Ebene, samt Gehörn, in jede Richtung', async () => {
  const platz = await import('../src/kampf/Kampfplatz.js'), { lade: hole } = await import('./tierlader.js');
  const gemessen = new Set<string>();
  for (const kreatur of ['grathorn', 'nebelgams', 'spuerfuchs', 'k7-wolf', 'wurzelkeiler', 'alpenmurmel']) {
    const art = platz.kampfartVon(kreatur), datei = art && platz.kampfdatei(art), statisch = await hole(kreatur);
    const rig = datei ? await hole(datei.replace('/creatures/', '').replace('.glb', '')) : null;
    for (const grad of [0, 15, 30]) for (const blick of grad ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0]) {
      const hoehe = (x: number) => 180 + x * Math.tan(grad * Math.PI / 180);
      const feld: HoehenFeld = { hoehe, wasserTiefe: () => 0, nass: () => 0, teiche: [], biom: () => 'wiese', bodenfarbe: (_x, _z, z) => z, breiteMeter: 100, tiefeMeter: 100 };
      const k = platz.baueLiegenden({ id: 'x', kreatur, x: 10, z: 20, blick }, statisch.scene, rig && { scene: rig.scene, clips: rig.animations }, feld)!;
      k.gruppe.updateMatrixWorld(true);
      k.gruppe.traverse(o => {
        const m = o as THREE.SkinnedMesh, p = new THREE.Vector3(), ecken = m.geometry?.getAttribute('position');
        if (!m.isMesh || !m.visible || !ecken || ecken.count < 60) return; // ohne Zielmarken
        gemessen.add(`${kreatur} ${m.name}`);
        let tief = Infinity, hoch = -Infinity;
        for (let i = 0; i < ecken.count; i++) {
          if (m.isSkinnedMesh) m.getVertexPosition(i, p); else p.fromBufferAttribute(ecken, i);
          p.applyMatrix4(m.matrixWorld); const luft = p.y - hoehe(p.x); tief = Math.min(tief, luft); hoch = Math.max(hoch, luft);
        }
        const wo = `${kreatur} ${m.name}, ${grad}°, Blick ${blick.toFixed(1)}: ${tief.toFixed(2)} bis ${hoch.toFixed(2)} m`;
        assert(tief > -.22 && tief < .1, `steckt im Boden oder schwebt. ${wo}`);
        assert(hoch > .15, `ganz im Boden. ${wo}`);
      });
      k.loese();
    }
  }
  assert.deepEqual([...gemessen].map(n => n.split(' ')[0]).filter((n, i, a) => a.indexOf(n) === i).length, 6);
  assert(gemessen.has('grathorn Anbau'), [...gemessen].join());
});

test('Im Bach und an seinem Ufer bleibt es sichtbar und schwebt nicht', async () => {
  const platz = await import('../src/kampf/Kampfplatz.js'), { lade: hole } = await import('./tierlader.js');
  const statisch = await hole('grathorn'), r = await hole('kampf/grathorn'), ecke = new THREE.Vector3();
  // Ufer fällt mit 30° in ein 1,2 m tiefes Bett, Spiegel bei 180 m.
  const hoehe = (x: number) => Math.max(178.8, Math.min(180.4, 180 - x * .58)), wasserTiefe = (x: number) => Math.max(0, 180 - hoehe(x));
  const feld: HoehenFeld = { hoehe, wasserTiefe, nass: () => 0, teiche: [], biom: () => 'wiese', bodenfarbe: (_x, _z, z) => z, breiteMeter: 100, tiefeMeter: 100 };
  for (const x of [-3, -.5, 0, .5, 1, 5]) for (const blick of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const k = platz.baueLiegenden({ id: 'x', kreatur: 'grathorn', x, z: 0, blick }, statisch.scene, { scene: r.scene, clips: r.animations }, feld)!;
    k.gruppe.updateMatrixWorld(true);
    let ueber = 0, n = 0, luft = Infinity, hoch = -Infinity;
    k.gruppe.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || !m.visible) return;
      n = m.geometry.getAttribute('position').count;
      for (let i = 0; i < n; i++) {
        m.getVertexPosition(i, ecke).applyMatrix4(m.matrixWorld);
        const d = ecke.y - hoehe(ecke.x) - wasserTiefe(ecke.x); luft = Math.min(luft, d); hoch = Math.max(hoch, d); if (d > 0) ueber++;
      }
    });
    const wo = `x ${x}, Blick ${blick.toFixed(1)}: ${(100 * ueber / n).toFixed(0)} % über Boden und Wasser, von ${luft.toFixed(2)} bis ${hoch.toFixed(2)} m`;
    assert(ueber / n > .2 && hoch > .2, `verschwindet. ${wo}`);
    assert(luft < .05, `schwebt. ${wo}`);
    k.loese();
  }
});

test('Im Spiel angeschlossen: Knopf, Speichern und Szene', () => {
  const main = readFileSync('src/main.tsx', 'utf8'), szene = readFileSync('src/scenes/RegionsSzene.tsx', 'utf8');
  assert.match(main, /liegende !== st0\.liegende && \{ liegende, buendel \}/);
  assert.match(main, /inGriffweite === 'liegend' \? nimmVomTier/);
  assert.match(szene, /<Liegende liste=\{liegende\} feld=\{feld\} \/>/);
});
