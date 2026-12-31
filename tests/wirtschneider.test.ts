/** D1735, D1736 · Der Wirt im umgepassten Schnitt, gemessen am gepackten Modell in der angezogenen Standlage (m). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { auswahl, istRuhe } from '../src/bewohner/lebendig.js';
import { bewohnerNahPfad, bewohnerPfad } from '../src/spieler/held.js';
import { SCHNEIDER_TOENE } from '../src/spieler/schneiderstoff.js';
// @ts-expect-error Bauwerkzeug in JavaScript.
import { skelett } from '../tools/schneiderei/einkleiden.mjs';

const wirt = { koerper: 'm', kleid: 'bauer', eigen: 'm-wirt' } as const;

test('Nur hinter dem Schalter, die anderen Figuren unverändert', () => {
  assert.equal(bewohnerPfad(wirt, false), '/figuren/held/m-wirt-fern.glb');
  assert.equal(bewohnerNahPfad(wirt, false, false), '/figuren/held/m-wirt-fein.glb');
  assert.equal(bewohnerPfad(wirt, true), '/figuren/held/m-wirt-schneider-fern.glb');
  assert.equal(bewohnerNahPfad(wirt, false, true), '/figuren/held/m-wirt-schneider.glb');
  assert.equal(bewohnerNahPfad({ eigen: 'w-magd' }, false, true), '/figuren/held/w-magd-fein.glb');
  assert.equal(SCHNEIDER_TOENE['m-foerster'], undefined);
});

test('Kein Bewohner nimmt die Hände auf den Rücken, von vorn wirkte er dabei armlos', () => {
  for (const id of ['dorf-wirt', 'dorf-foerster', 'dorf-schmied', 'dorf-alte', 'dorf-magd', 'dorf-bursche']) for (const innen of [true, false]) {
    const alle = auswahl(id, innen), taschen = alle.includes('HandsInPockets_ID');
    assert(!alle.some(n => n.startsWith('ArmsBehindBack')));
    // D1739: Verschränkte Arme nur noch bei Wirt und Förster.
    assert.equal(alle.filter(istRuhe).length, 3 + (taschen ? 2 : 0) + (/wirt|foerster/.test(id) ? 3 : 0));
  }
});

test('Kragen liegt auf der Weste, Ausschnitt und Spitzen nach der Vorlage', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const d = await io.read((process.env.SCHNEIDER_ORDNER ?? 'public/figuren/held') + '/m-wirt-schneider.glb');
  const rig = await skelett(d, 'wirtSchneider'), k = d.getRoot().listNodes().find(n => n.getName() === 'SchneiderKleid')!;
  const p = k.getMesh()!.listPrimitives()[0], a = (n: string, i: number): number[] => p.getAttribute(n)!.getElement(i, []);
  const alle = Array.from({ length: p.getAttribute('POSITION')!.getCount() }, (_, i) => i);
  const netz = rig.ziehe(alle.map(i => new T.Vector3().fromArray(a('POSITION', i))), alle.map(i => a('JOINTS_0', i)
    .map((b, j) => [rig.gelenke[b].getName(), a('WEIGHTS_0', i)[j]]).filter(([, w]) => (w as number) > 0)));
  const ort = alle.map(i => netz.getVertexPosition(i, new T.Vector3()) as T.Vector3);
  const { bahnen, bau } = k.getExtras() as { bahnen: Record<string, [number, number]>; bau: string };
  assert.equal(bau, 'wirtSchneider');
  assert(!Object.keys(bahnen).some(n => /stehkragen|flicken|huefttasche/.test(n)));
  const I = p.getIndices()!.getArray()!, ids = (n: string) => [...new Set(I.slice(bahnen[n][0], bahnen[n][0] + bahnen[n][1]))];
  const weste = Object.keys(bahnen).filter(n => n.startsWith('weste-vorder') || n.startsWith('weste-ruecken'));
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(ort).setIndex(weste.flatMap(n => Array.from(I.slice(bahnen[n][0], bahnen[n][0] + bahnen[n][1])))));
  // Von jeder Ecke des Blatts nach außen darf keine Weste mehr kommen.
  const blatt = ids('hemd-kragen'), unter = blatt.filter(i => {
    const n = new T.Vector3(ort[i].x + .014, .06, ort[i].z - .012).normalize();
    return !!baum.raycastFirst(new T.Ray(ort[i], n), T.DoubleSide, .0005, .05);
  });
  assert(unter.length / blatt.length < .04, `${unter.length} von ${blatt.length} Ecken des Kragens unter der Weste`);
  // D1737, D1739: schmaler, höher stehend. Maße aus g150-wirt-ganz-01, seitlich ab der Halsmitte: Spitze 131, über der Schulter 101 mm (vorher 116).
  const quer = (q: T.Vector3) => Math.abs(q.x + .0145), kragen = blatt.map(i => ort[i]);
  const breit = Math.max(...kragen.map(quer)), umbruch = Math.max(...kragen.map(q => q.y));
  const schulter = Math.max(...kragen.filter(q => q.y > 1.53).map(quer));
  assert(Math.abs(breit - .131) < .012, `Kragenspitze ${breit.toFixed(3)} statt 0,131 m neben der Mitte`);
  assert(schulter < .105, `Kragen über der Schulter ${schulter.toFixed(3)} m breit`);
  assert(umbruch > 1.558, `Umbruch nur ${umbruch.toFixed(3)} m hoch`);
  for (const s of ['m', 'p']) {
    const vorn = ids('weste-vorderteil-' + s).map(i => ort[i]);
    const kante = (y: number) => Math.min(...vorn.filter(q => Math.abs(q.y - y) < .015).map(q => Math.abs(q.x)));
    assert(kante(1.08) - kante(1.34) > .012, 'Ausschnitt öffnet sich nach unten');
    const spitze = vorn.reduce((x, q) => q.y < x.y ? q : x), seite = Math.min(...vorn.filter(q => Math.abs(q.x) > .185).map(q => q.y));
    assert(seite - spitze.y > .03, `Spitze ${spitze.y.toFixed(3)} unter dem Seitensaum ${seite.toFixed(3)}`);
  }
  // D1739: Der Kragen liegt am Hals an. Vorher stand er ringsum 16 mm ab, im Zielbild berührt er ihn fast.
  const kopf = d.getRoot().listNodes().find(n => n.getName() === 'Kopf')!.getMesh()!.listPrimitives()[0], h = (n: string, i: number): number[] => kopf.getAttribute(n)!.getElement(i, []);
  const hals = Array.from({ length: kopf.getAttribute('POSITION')!.getCount() }, (_, i) => i);
  const haut = rig.ziehe(hals.map(i => new T.Vector3().fromArray(h('POSITION', i))), hals.map(i => h('JOINTS_0', i)
    .map((b, j) => [rig.gelenke[b].getName(), h('WEIGHTS_0', i)[j]]).filter(([, w]) => (w as number) > 0)));
  const hautbaum = new MeshBVH(new T.BufferGeometry().setFromPoints(hals.map(i => haut.getVertexPosition(i, new T.Vector3()) as T.Vector3)).setIndex(Array.from(kopf.getIndices()!.getArray()!)));
  const luft = kragen.filter(q => q.y > 1.5 && quer(q) < .09).map(q => hautbaum.closestPointToPoint(q)!.distance).sort((x, y) => x - y);
  assert(luft[Math.floor(luft.length * .25)] < .012, `Kragen ${(1000 * luft[Math.floor(luft.length * .25)]).toFixed(1)} mm vom Hals`);
  // D1739: Brusttasche und zwei Hüfttaschen der Vorlage, als Leisten auf dem Vorderteil.
  assert(ids('weste-besatz-taschen').length > 60);
});

test('Die Schürze der Magd folgt dem Becken ohne Sprung, dort klappte sie um (D1739)', async () => {
  await MeshoptDecoder.ready;
  const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/figuren/held/w-magd-fein.glb');
  const n = d.getRoot().listNodes().find(k => k.getName() === 'Magd_Kleid_Feet')!, p = n.getMesh()!.listPrimitives()[0], g = d.getRoot().listSkins()[0].listJoints().map(j => j.getName());
  const a = (name: string, i: number): number[] => p.getAttribute(name)!.getElement(i, []), summe = new Map<number, number[]>();
  for (let i = 0; i < p.getAttribute('POSITION')!.getCount(); i++) {
    if (Math.floor(a('_LAGE', i)[0]) !== 2) continue;
    const h = Math.round((a('POSITION', i)[1] * n.getScale()[1] + n.getTranslation()[1]) * 50), w = a('WEIGHTS_0', i);
    const anteil = a('JOINTS_0', i).reduce((s, b, j) => s + (/^(pelvis|spine)/.test(g[b]) ? w[j] : 0), 0);
    summe.set(h, [...(summe.get(h) ?? []), anteil]);
  }
  const mittel = (h: number) => { const l = summe.get(h)!; return l.reduce((x, y) => x + y) / l.length; };
  for (let h = 44; h < 54; h++) assert(mittel(h + 1) - mittel(h) > -.05, `Beckenanteil fällt bei ${h / 50} m von ${mittel(h).toFixed(2)} auf ${mittel(h + 1).toFixed(2)}`);
});
