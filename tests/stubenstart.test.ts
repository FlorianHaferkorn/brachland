/** D1729. Reihenfolge beim Öffnen der Stube, Frist, Abbruch, Dateivorrat und Schattensorten ohne Browser. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { STUBENSTART } from '../src/ui/oberflaeche.js';
import { baueStubenmeldung, programmschritte, teileSchattenwerfer, warteAufStube } from '../src/ui/stubenstart.js';
import { baueStubenbild, raumdateien, richteEin } from '../src/world/stubenbild.js';
import { datei, legeBereit } from '../src/world/stubendatei.js';

const schlaf = (ms: number) => new Promise(r => setTimeout(r, ms));

test('Vorgabe aus', () => assert.equal(STUBENSTART, false));

test('Programme erst, wenn Raum und Person da sind', async () => {
  const m = baueStubenmeldung(true), folge: string[] = [];
  const fertig = warteAufStube(m, async () => { folge.push('programme'); await schlaf(5); folge.push('bereit'); }, new AbortController().signal, 2000).then(ok => { folge.push('zeigen'); return ok; });
  m.raumDa(); await schlaf(10); assert.deepEqual(folge, []);
  m.personDa(); assert.equal(await fertig, true);
  assert.deepEqual(folge, ['programme', 'bereit', 'zeigen']);
});

test('Ein leerer Raum wartet auf niemanden', async () => {
  const m = baueStubenmeldung(false); m.raumDa();
  let lief = 0;
  assert.equal(await warteAufStube(m, async () => { lief++; }, new AbortController().signal, 2000), true);
  assert.equal(lief, 1);
});

test('Nach der Frist erscheint, was da ist; ein Fehler beim Übersetzen hält nichts auf', async () => {
  let lief = 0;
  const haengt = baueStubenmeldung(true); haengt.raumDa();
  assert.equal(await warteAufStube(haengt, async () => { lief++; }, new AbortController().signal, 20), true);
  assert.equal(lief, 0);
  const kaputt = baueStubenmeldung(false); kaputt.raumDa();
  assert.equal(await warteAufStube(kaputt, () => Promise.reject(new Error('Probe')), new AbortController().signal, 2000), true);
});

test('Vor der Tür gilt keine Frist, sie beginnt mit dem Eintreten', async () => {
  const haengt = baueStubenmeldung(true), folge: string[] = []; let eintreten!: () => void;
  const w = warteAufStube(haengt, async () => {}, new AbortController().signal, 30, new Promise<void>(ok => { eintreten = ok; })).then(ok => { folge.push('zeigen'); return ok; });
  await schlaf(90); assert.deepEqual(folge, [], 'halb fertig gilt nicht als fertig');
  eintreten(); assert.equal(await w, true);
  const wartet = baueStubenmeldung(false); wartet.raumDa(); let bereit = 0;
  assert.equal(await warteAufStube(wartet, async () => { bereit++; }, new AbortController().signal, 30, new Promise<void>(() => {})), true, 'fertig braucht kein Eintreten');
  assert.equal(bereit, 1);
});

test('Vorher geschlossen: sofort zu Ende, nichts wird mehr übersetzt', async () => {
  const m = baueStubenmeldung(true), abbruch = new AbortController(); let lief = 0;
  const w = warteAufStube(m, async () => { lief++; }, abbruch.signal, 60_000);
  abbruch.abort(); assert.equal(await w, false);
  m.raumDa(); m.personDa(); await schlaf(5); assert.equal(lief, 0);
});

test('Schattenwerfer je Sorte, zusammen wieder alle', () => {
  const szene = new THREE.Scene(), kiste = new THREE.BoxGeometry(), stoff = new THREE.MeshStandardMaterial(), blatt = new THREE.MeshStandardMaterial({ alphaTest: .5, map: new THREE.Texture() });
  const netze = [stoff, stoff, blatt, stoff].map(m => new THREE.Mesh(kiste, m));
  netze.forEach((n, i) => { n.castShadow = i < 3; szene.add(n); });
  const sorten = teileSchattenwerfer(szene);
  assert.ok(netze.every(n => !n.castShadow));
  assert.deepEqual(sorten.map(s => s.length), [2, 1]);
  assert.deepEqual(new Set(sorten.flat()), new Set(netze.slice(0, 3)));
});

/** Alle Abrufe gehen an die Probe statt ins Netz. */
async function mitNetz<T>(antwort: (pfad: string) => Response, tu: (abrufe: string[]) => Promise<T>): Promise<T> {
  const alt = globalThis.fetch, abrufe: string[] = [];
  globalThis.fetch = (async (p: string) => { abrufe.push(p); return antwort(p); }) as typeof fetch;
  try { return await tu(abrufe); } finally { globalThis.fetch = alt; }
}

test('Vorab bestellte Dateien laden einmal, danach wieder regulär', () => mitNetz(p => new Response('x' + p), async abrufe => {
  const signal = new AbortController().signal;
  legeBereit(['/a']); legeBereit(['/a']);
  assert.equal(await (await datei('/a', signal)).text(), 'x/a');
  assert.deepEqual(abrufe, ['/a']);
  await datei('/a', signal);
  assert.deepEqual(abrufe, ['/a', '/a']);
}));

test('Scheitert die Bestellung, folgt der gewohnte Abruf', async () => {
  let n = 0;
  await mitNetz(() => new Response('', { status: n++ ? 200 : 404 }), async abrufe => {
    legeBereit(['/b']);
    assert.equal((await datei('/b', new AbortController().signal)).status, 200);
    assert.equal(abrufe.length, 2);
  });
});

/** Zeichenfläche ohne Wirkung für den gemalten Ausblick. */
const stift: unknown = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : stift, set: () => true, apply: () => stift });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => stift }) };
(globalThis as { createImageBitmap?: unknown }).createImageBitmap ??= () => Promise.reject(new Error('ohne Browser'));

for (const id of ['dorf-wirt', 'dorf-schmied', 'torfstadel']) test(id + ': Vorrat und Raum holen dieselben Dateien', () => mitNetz(() => new Response('', { status: 404 }), async abrufe => {
  const warnt = console.warn; console.warn = () => {};
  const bau = baueStubenbild(id, .39, 0, false);
  try { await richteEin(bau, id, .39, 0, false, new AbortController().signal, () => {}); } finally { console.warn = warnt; bau.loese(); }
  assert.deepEqual([...abrufe].sort(), raumdateien(id).sort());
}));

test('Programme gehen einzeln in Auftrag, gleiche Sorten nur einmal, und das Zeichenziel bleibt', () => {
  const szene = new THREE.Scene(), stoff = new THREE.MeshStandardMaterial(), kasten = new THREE.BoxGeometry(), anders = kasten.clone(); anders.setAttribute('color', kasten.attributes.position!.clone());
  const eltern = new THREE.Mesh(kasten, stoff); eltern.add(new THREE.Mesh(kasten, new THREE.MeshBasicMaterial()));
  szene.add(eltern, new THREE.Mesh(kasten, stoff), new THREE.Mesh(anders, stoff), new THREE.InstancedMesh(kasten, stoff, 2), new THREE.PointLight());
  const ziel = {}, auftraege: number[] = []; let jetzt: unknown = ziel;
  const gl = { getRenderTarget: () => jetzt, setRenderTarget: (z: unknown) => { jetzt = z; }, compile: (o: THREE.Object3D) => { assert.equal(jetzt, null); let n = 0; o.traverse(() => n++); auftraege.push(n); } };
  for (const _ of programmschritte(gl as unknown as THREE.WebGLRenderer, szene, new THREE.PerspectiveCamera())) assert.equal(jetzt, ziel);
  assert.deepEqual(auftraege, [1, 1, 1, 1]); assert.equal(eltern.children.length, 1);
});
