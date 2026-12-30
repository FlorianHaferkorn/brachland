import assert from 'node:assert/strict';
import { InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import { BoxGeometry, BufferAttribute, Frustum, Group, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera, BufferGeometry } from 'three';
import { FesteNetzgruppe, aktualisiereKachelpuffer, begrenzeStarresNetz, bereiteKachelpuffer, nutzeKachelbereiche, nutzeHausbereiche, sammleKachel } from '../src/world/kachelgruppen.js';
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

// D1500: Das fehlende Gartenattribut darf bei keiner Kopierart eine Hausgruppe verschlucken.
{
  const haus = new BoxGeometry(), garten = new BoxGeometry();
  haus.name = 'Haus 1103 (Kachel 1:0)';
  garten.name = 'Garten (Kachel 1:0)';
  haus.setAttribute('laibung', new BufferAttribute(new Float32Array(haus.attributes.position.count * 3), 3));
  const gruppe: Kachelsammlung = new Map();
  sammleKachel(gruppe, kachel(1), haus, 'haus');
  sammleKachel(gruppe, kachel(1), garten, 'haus');
  const meldung = console.error;
  try {
    // Three meldet den absichtlich erzeugten Fehler zusätzlich auf der Konsole.
    console.error = (...args) => { if (!String(args[0]).includes('mergeGeometries')) meldung(...args); };
    for (const gestaffelt of [false, true]) {
      assert.throws(() => Array.from(bereiteKachelpuffer(new Map(), gruppe, undefined, gestaffelt)),
        /haus:0:0.*Teil 0 Haus 1103.*mit Index.*position.*laibung×3.*Teil 1 Garten.*position/);
    }
  } finally {
    console.error = meldung;
    haus.dispose();
    garten.dispose();
  }
}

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
  // Eine breite Kugel erreicht die Lücke, keine Teilkachel tut es.
  const volumen = (x: number) => {
    const k = blick(x);
    return new Frustum().setFromProjectionMatrix(k.projectionMatrix.clone().multiply(k.matrixWorldInverse));
  };
  const luecke = volumen(15);
  assert(netz.intersectsFrustum(luecke));
  nutzeHausbereiche(netz);
  assert(!netz.intersectsFrustum(luecke));
  assert(netz.intersectsFrustum(volumen(10)));
  assert(netz.intersectsFrustum(volumen(30)));
  assert(!netz.intersectsFrustum(luecke));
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

// D571. Zwischen zwei sichtbaren Teilnetzen darf es leere Zellen, aber
// keine unsichtbaren Dreiecke geben. Der Sonnenpass zeichnet sofort.
for (const sortiert of [false, true]) {
  const x = [-4, -2, 2, -1, 4];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(
    x.flatMap(v => [v,0,-8, v+.5,0,-8, v,1,-8])), 3));
  g.setIndex(Array.from({ length: x.length*3 }, (_, i) => i));
  const netz = new Mesh(g, new MeshBasicMaterial());
  const boxen = x.map(v => [v,0,-8, v+.5,1,-8]);
  boxen.splice(1, 0, []);
  const abbauen = teileNetzfelder(netz, { boxen, laeufe: [9,11,12,13,14] }, 0, sortiert, true)!;
  const auswahl = (f: Frustum) => {
    assert(!netz.intersectsFrustum(f));
    return netz.children.filter((o): o is Mesh => o instanceof Mesh && o.intersectsFrustum(f));
  };
  const bereiche = (liste: Mesh[]) => liste.map(({ geometry: { drawRange: r } }) => [r.start, r.count]);
  const licht = new Frustum().setFromProjectionMatrix(new OrthographicCamera(-5, -3, 5, -5, 1, 20).projectionMatrix);
  const farbe = auswahl(links);
  assert.deepEqual(bereiche(farbe), [[0,6],[9,3]]);
  const schatten = auswahl(licht);
  assert.deepEqual(bereiche(schatten), [[0,3]]);
  for (const o of schatten) o.onAfterShadow(null!, null!, kamera, kamera, o.geometry, netz.material, null!);
  assert.deepEqual(bereiche(farbe), [[0,6],[9,3]], 'Vorgemerkte Farbe bleibt nach dem Schattenpass vollständig.');
  for (const o of farbe) o.onAfterRender(null!, null!, kamera, o.geometry, netz.material, null!);
  assert.deepEqual(bereiche(farbe), [[0,3],[9,3]]);
  netz.position.x = 1.25;
  netz.updateMatrixWorld();
  assert.deepEqual(bereiche(auswahl(links)), [[0,6]], 'Gespeicherte Feldgrenzen folgen der Weltmatrix.');
  abbauen();
  assert.equal(netz.children.length, 0);
}
console.log('Wehrwald: Teilbereiche, Schatten vor Farbe und verschobene Felder geprüft.');

// D572. Farb- und Sonnenkamera benutzen denselben Zeichenslot mit
// unterschiedlichem Start und einem unvollständigen letzten Abschnitt.
for (const sortiert of [false, true]) {
  const geo = zweig.clone();
  if (sortiert) {
    const daten = Int16Array.from([-4,-3,-4,3,4,3].flatMap((x,i) => [42,x*2048,i%3===2?2048:0,-16384]));
    geo.setAttribute('position', new InterleavedBufferAttribute(new InterleavedBuffer(daten,4), 3, 1, true));
    geo.computeBoundingSphere();
  }
  const indices = Array.from({ length: 193 * 3 }, (_, i) => (i < 96*3 ? 0 : 3) + i%3);
  geo.setIndex(indices);
  const netz = new Mesh(geo, new MeshBasicMaterial());
  if (sortiert) { netz.scale.setScalar(16); netz.updateMatrixWorld(); }
  const plan = { boxen: [sortiert ? [-1,0,-1,1,1,0] : [-4,0,-8,4,1,-8]], laeufe: [193 * 9] };
  const abbauen = teileNetzfelder(netz, plan, 0, sortiert, true, true)!;
  const teil = netz.children[0] as Mesh;
  const auswahl = (f: Frustum) => {
    assert(!netz.intersectsFrustum(f));
    assert(teil.intersectsFrustum(f));
    return { ...teil.geometry.drawRange };
  };
  assert.deepEqual(auswahl(rechts), { start: 288, count: 291 });
  assert.deepEqual(auswahl(links), { start: 0, count: 288 });
  teil.onAfterShadow(null!, null!, kamera, kamera, teil.geometry, netz.material, null!);
  assert.deepEqual(teil.geometry.drawRange, { start: 288, count: 291 });
  teil.onAfterRender(null!, null!, kamera, teil.geometry, netz.material, null!);
  assert.ok(netz.intersectsFrustum(sicht));
  assert(!teil.intersectsFrustum(sicht));
  assert.deepEqual(Array.from(teil.geometry.index!.array), indices);
  abbauen();
}
