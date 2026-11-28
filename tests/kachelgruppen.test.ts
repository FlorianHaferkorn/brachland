import assert from 'node:assert/strict';
import { BoxGeometry, BufferAttribute, Frustum, Group, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera, BufferGeometry } from 'three';
import { FesteNetzgruppe, aktualisiereKachelpuffer, begrenzeStarresNetz, bereiteKachelpuffer, nutzeKachelbereiche, sammleKachel } from '../src/world/kachelgruppen.js';
import type { Kachelpuffer, Kachelsammlung } from '../src/world/kachelgruppen.js';

import { teileNetzfelder } from '../src/world/stauwehrfelder.js';

const a = new BoxGeometry();
const b = new BoxGeometry();
const c = new BoxGeometry();
const kachel = (ix: number) => ({ ix, iz: 0, mitte: [0, 0] as [number, number], radius: 1 });

const vor: Kachelsammlung = new Map();
sammleKachel(vor, kachel(0), a, 'haus');
sammleKachel(vor, kachel(1), b, 'haus');
sammleKachel(vor, kachel(4), c, 'haus');
const puffer = aktualisiereKachelpuffer(new Map(), vor);
const umgedreht: Kachelsammlung = new Map();
sammleKachel(umgedreht, kachel(4), c, 'haus');
sammleKachel(umgedreht, kachel(1), b, 'haus');
sammleKachel(umgedreht, kachel(0), a, 'haus');
const wieder = aktualisiereKachelpuffer(puffer, umgedreht);
assert.equal(wieder.get('haus:0:0')?.geometrie, puffer.get('haus:0:0')?.geometrie);
assert.equal(wieder.get('haus:1:0')?.geometrie, puffer.get('haus:1:0')?.geometrie);

const nach: Kachelsammlung = new Map();
sammleKachel(nach, kachel(1), b, 'haus');
sammleKachel(nach, kachel(4), c, 'haus');
const neu = aktualisiereKachelpuffer(wieder, nach);
assert.notEqual(neu.get('haus:0:0')?.geometrie, puffer.get('haus:0:0')?.geometrie);
assert.equal(neu.get('haus:0:0')?.geometrie.index?.count, b.index?.count);
assert.equal(neu.get('haus:1:0')?.geometrie, puffer.get('haus:1:0')?.geometrie);
assert.equal(aktualisiereKachelpuffer(neu, new Map()).size, 0);
console.log('Kachelgruppen: unveränderte Puffer bleiben, geänderte und entfallene Gruppen werden erkannt.');

function pruefeTeilkopien(sammlung: Kachelsammlung, breiterIndex: boolean): void {
  const referenz = aktualisiereKachelpuffer(new Map(), sammlung);
  const bau = bereiteKachelpuffer(new Map(), sammlung, undefined, true);
  let schritte = 0;
  let schritt = bau.next();
  while (!schritt.done) {
    schritte++;
    schritt = bau.next();
  }
  const ergebnis: Kachelpuffer = schritt.value;
  assert.ok(schritte > referenz.size, 'Die Kopien müssen sich unterbrechen lassen.');
  for (const [id, { geometrie: erwartet }] of referenz) {
    const erhalten = ergebnis.get(id)?.geometrie;
    assert.ok(erhalten);
    assert.deepEqual(erhalten.index?.array, erwartet.index?.array);
    assert.equal(erhalten.index?.array instanceof Uint32Array, breiterIndex);
    for (const name of Object.keys(erwartet.attributes)) {
      assert.deepEqual(erhalten.getAttribute(name).array, erwartet.getAttribute(name).array);
    }
    erwartet.computeBoundingSphere();
    assert.deepEqual(erhalten.boundingSphere, erwartet.boundingSphere);
  }
}

pruefeTeilkopien(vor, false);
const ohneIndex: Kachelsammlung = new Map();
sammleKachel(ohneIndex, kachel(0), a.toNonIndexed(), 'weg');
sammleKachel(ohneIndex, kachel(1), b.toNonIndexed(), 'weg');
pruefeTeilkopien(ohneIndex, false);
const breit = new Map();
const vieleEcken = new BoxGeometry();
vieleEcken.setAttribute('position', new BufferAttribute(new Float32Array(65535 * 3), 3));
vieleEcken.setAttribute('normal', new BufferAttribute(new Float32Array(65535 * 3), 3));
vieleEcken.setAttribute('uv', new BufferAttribute(new Float32Array(65535 * 2), 2));
sammleKachel(breit, kachel(0), vieleEcken, 'boden');
sammleKachel(breit, kachel(1), b, 'boden');
pruefeTeilkopien(breit, true);
console.log('Kachelgruppen: Teilkopien erhalten Indizes, Attribute und Hüllkugel bitgleich.');


// Spiel- und Schattenkamera dürfen unterschiedliche Teilkacheln sehen. Nach jedem
// Pass muss der vollständige Bereich etwa für Raycasts wieder zur Verfügung stehen.
for (const indiziert of [true, false]) {
  const sammlung: Kachelsammlung = new Map();
  for (let i = 0; i < 4; i++) {
    const block = new BoxGeometry().translate(i * 10, 0, 0);
    sammleKachel(sammlung, kachel(i), indiziert ? block : block.toNonIndexed(), 'test');
  }
  const g = aktualisiereKachelpuffer(new Map(), sammlung, true).get('test:0:0')!.geometrie;
  const netz = new Mesh(g, new MeshBasicMaterial());
  netz.position.x = 4;
  netz.updateMatrixWorld();
  nutzeKachelbereiche(netz);
  const blick = (x: number) => {
    const kamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
    kamera.position.set(x + netz.position.x, 0, 10);
    kamera.updateMatrixWorld();
    return kamera;
  };
  const kamera = blick(10), licht = blick(30);
  g.setDrawRange(12, 120);
  netz.onBeforeRender(null!, null!, kamera, g, netz.material, null!);
  assert.deepEqual(g.drawRange, { start: 36, count: 36 });
  netz.onAfterRender(null!, null!, kamera, g, netz.material, null!);
  assert.deepEqual(g.drawRange, { start: 12, count: 120 });
  netz.onBeforeShadow(null!, null!, kamera, licht, g, netz.material, null!);
  assert.deepEqual(g.drawRange, { start: 108, count: 24 });
  netz.onAfterShadow(null!, null!, kamera, licht, g, netz.material, null!);
  assert.deepEqual(g.drawRange, { start: 12, count: 120 });
  netz.onBeforeRender(null!, null!, blick(-20), g, netz.material, null!);
  assert.equal(g.drawRange.count, 0);
  netz.onAfterRender(null!, null!, kamera, g, netz.material, null!);
  assert.deepEqual(g.drawRange, { start: 12, count: 120 });
}

// Der Renderer erzwingt den Durchlauf auch bei einem unbewegten Szenengraphen.
// Geladene Kacheln und versetzte Eltern müssen trotzdem sofort nachziehen.
const wurzel = new Group(), gruppe = new FesteNetzgruppe(), normal = new Group();
wurzel.add(gruppe, normal);
const einfuegen = (x: number) => {
  const mesh = new Object3D();
  mesh.position.set(x, 1, -3);
  gruppe.add(mesh);
  const zweig = mesh.clone();
  normal.add(zweig);
};
const pruefeMatrizen = () => {
  wurzel.updateMatrixWorld(true);
  gruppe.children.forEach((o,i) => assert.deepEqual(o.matrixWorld.elements, normal.children[i].matrixWorld.elements));
};
einfuegen(7);
pruefeMatrizen();
let weitereBesuche = 0;
const erstes = gruppe.children[0], aktualisieren = erstes.updateMatrixWorld.bind(erstes);
erstes.updateMatrixWorld = force => { weitereBesuche++; aktualisieren(force); };
pruefeMatrizen();
assert.equal(weitereBesuche, 0);
wurzel.rotation.y = .81;
gruppe.getWorldPosition(wurzel.position.clone());
pruefeMatrizen();
assert.equal(weitereBesuche, 1);
einfuegen(-5);
pruefeMatrizen();
assert.equal(weitereBesuche, 2);
console.log('Statische Kacheln: Weltraum beim Nachladen und Bewegen der Eltern bitgleich.');

const wald = new Mesh(new BoxGeometry(100, 2, 100));
const sicht = new Frustum();
const kamera = new OrthographicCamera(-5, 5, 5, -5, 1, 200);
sicht.setFromProjectionMatrix(kamera.projectionMatrix);
wald.position.set(0, 15, -100);
wald.updateMatrixWorld();
assert.ok(wald.intersectsFrustum(sicht), 'Die breite Hüllkugel erreicht den Blick unter dem Wald.');
begrenzeStarresNetz(wald);
assert.equal(wald.intersectsFrustum(sicht), false);
wald.rotation.z = Math.PI / 2;
wald.updateMatrixWorld();
assert.ok(wald.intersectsFrustum(sicht), 'Gedrehte Geometrie erreicht den Blick wieder.');

const zweig = new BufferGeometry();
zweig.setAttribute('position', new BufferAttribute(new Float32Array([-4, 0, -8, -3, 0, -8, -4, 1, -8, 3, 0, -8, 4, 0, -8, 3, 1, -8]), 3));
zweig.setIndex([0, 1, 2, 3, 4, 5]);
const baeume = new Mesh(zweig);
const karte = new Object3D();
baeume.add(karte);
const loese = teileNetzfelder(baeume, { boxen: [[-4, 0, -8, -3, 1, -8], [3, 0, -8, 4, 1, -8]], laeufe: [9, 10] }, 0)!;
const links = new Frustum().setFromProjectionMatrix(new OrthographicCamera(-5, 0, 5, -5, 1, 20).projectionMatrix);
const rechts = new Frustum().setFromProjectionMatrix(new OrthographicCamera(0, 5, 5, -5, 1, 20).projectionMatrix);
const sichtbar = (f: Frustum) => [baeume, ...baeume.children.filter(o => o instanceof Mesh)].map(o => o.intersectsFrustum(f));
assert.deepEqual(sichtbar(links), [false, true, false]);
assert.deepEqual(sichtbar(rechts), [false, false, true]);
assert.deepEqual(sichtbar(sicht), [true, false, false], 'Im vollständigen Blick genügt ein Aufruf.');
loese();
assert.deepEqual(baeume.children, [karte]);
