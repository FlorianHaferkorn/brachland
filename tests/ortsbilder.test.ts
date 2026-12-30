/** D1609: Die Ortsfenster mit dem neuen Streifen und den bisherigen Eingabewegen, ohne Renderer. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { act, createElement, type ReactElement } from 'react';
import { name, probe } from './standardpad.js';
import { NEUES_GEDAECHTNIS } from '../src/bewohner/gedaechtnis.js';
import { Auftrag, Ort, questfassung } from '../src/data/schema.js';
import { beiGeber, holeAb, nimmAn, type Auftragsstand } from '../src/spiel/auftraege.js';
import { renderToStaticMarkup } from 'react-dom/server';
import { OffenesHeft } from '../src/ui/HeftGespraeche.js';
import estner from '../content/orte/kieswerk-kranfuehrerin.json';
import kies from '../content/auftraege/kies-ohne-rechnung.json';
import anbau from '../content/auftraege/der-baut-an.json';
import zettel from '../content/fragmente/wiegezettel.json';
import kerbe from '../content/auftraege/die-letzte-kerbe.json';
import wirt from '../content/orte/dorf-wirt.json';
import schmied from '../content/orte/dorf-schmied.json';
import stadel from '../content/orte/torfstadel.json';
import harz from '../content/gegenstaende/harzverband.json';

Object.assign(globalThis, { location: { search: '?oberflaeche=1&controller=1' } });
// Wie in gamepad-wechsel.test.ts: Vites Glob steht hier nicht zur Verfügung.
const ersatz = registerHooks({
  resolve(s, kontext, weiter) {
    if (s !== '../data/inhalte.js' || !kontext.parentURL?.endsWith('/src/ui/Ortsfenster.tsx')) return weiter(s, kontext);
    const quelle = `export const GEGENSTAENDE = new Map(${JSON.stringify([[harz.id, harz]])}), KREATUREN = new Map();`;
    return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(quelle) };
  },
});
const { Ortsfenster } = await import('../src/ui/Ortsfenster.js').finally(() => ersatz.deregister());
const { Gespraech } = await import('../src/ui/Gespraech.js');
const { OrtsEingabe, ortsFokus } = await import('../src/ui/ortsEingabe.js');

test('Kies ohne Rechnung: Vorfund erlaubt sofortiges Abschließen, das Heft wartet auf die Abholung', async t => {
  // Das normale Ortsfenster lädt das Porträt per React.lazy. Wie in buehnenkamera.test.ts
  // die echten Grafikmodule in Node fertig laden, bevor die Probe ihr kurzes DOM einsetzt.
  await import('../src/ui/Figurenbilder.js');
  const ui = await probe(t);
  const ort = Ort.parse(questfassung(estner, true));
  const auftrag = Auftrag.parse(questfassung(kies, true)), folge = Auftrag.parse(questfassung(anbau, true));
  assert.match(auftrag.text, /Mich würd interessieren, wer da bestellt/);
  const auftragsdaten = [auftrag, folge];
  const taten = { besiegt: [], gefangen: [], gereinigt: [], fragmente: [zettel.id], regenten: [], geheilt: [] };
  const auftraege: Record<string, Exclude<Auftragsstand, 'unbekannt'>> = {};
  const buch = { auftraege, beutel: {} };
  const heft = () => renderToStaticMarkup(createElement(OffenesHeft, {
    orte: [ort.id], ortsdaten: [ort], figuren: [], auftragsdaten, auftraege: buch.auftraege,
    funde: [zettel], anzahl: 1, herkunft: null,
  }));
  async function zeige() {
    const auftraege = beiGeber(auftragsdaten, ort.id, buch.auftraege, taten);
    await act(() => ui.root.render(createElement(Ortsfenster, {
      ort, auftraege, onSchliessen: () => assert.fail(), onRasten: () => assert.fail(),
      onAnnehmen: id => {
        assert.equal(id, auftrag.id);
        const neu = nimmAn(buch, id);
        assert(neu);
        Object.assign(buch, neu);
      },
      onAbholen: id => {
        assert.equal(id, auftrag.id);
        const neu = holeAb(buch, auftrag);
        assert(neu);
        Object.assign(buch, neu);
      },
    })));
    return auftraege.map(a => [a.auftrag.id, a.lage]);
  }
  async function waehle(text: string) {
    const knopf = ui.anker.querySelectorAll('button').find(k => name(k) === text);
    assert(knopf && !knopf.disabled, text);
    await act(() => knopf.click());
  }

  assert.deepEqual(await zeige(), [[auftrag.id, 'offen']]);
  assert(ui.anker.textContent.includes(auftrag.text) && ui.anker.textContent.includes('Fundstück gelesen'));
  assert(!heft().includes(auftrag.titel));
  await waehle('Annehmen');
  assert.equal(buch.auftraege[auftrag.id], 'angenommen');
  assert.deepEqual(await zeige(), [[auftrag.id, 'erfuellt']]);
  const abholbereit = heft();
  assert(abholbereit.includes(auftrag.text) && abholbereit.includes('<p>Offen</p>'));
  await waehle('Abschließen');
  assert.deepEqual(await zeige(), [[folge.id, 'offen']]);
  assert(!ui.anker.textContent.includes(auftrag.titel) && ui.anker.textContent.includes(folge.titel));
  const abgeholt = heft();
  assert(abgeholt.includes(auftrag.text) && abgeholt.includes('<p>Abgeholt</p>'));
  assert.deepEqual(buch.beutel, auftrag.belohnung);
  assert.equal(holeAb(buch, auftrag), null);
});

test('Wirt, Schmiedin, Rast und Gespräch behalten Texte, Fokus und Rückweg', async t => {
  const ui = await probe(t);
  const taten: string[] = [];
  const knoepfe = () => ui.anker.querySelectorAll('button');
  const aktiv = () => name(ui.dokument.activeElement);
  const fokus = ortsFokus(knoepfe, () => ui.dokument.activeElement);
  const eingabe = new OrtsEingabe();
  const onSchliessen = () => { taten.push('zu'); eingabe.verborgen(); };
  t.after(eingabe.binde(ui.fenster, {
    fokus, fundAktiv: () => false, kannOeffnen: () => false, oeffne: () => assert.fail(), schliesse: onSchliessen,
  }));
  async function zeige(fenster: ReactElement) {
    await act(() => ui.root.render(fenster));
    assert.equal(ui.anker.querySelector('[role="dialog"]')?.getAttribute('class'), 'ort-spalte');
    fokus.anfang();
    eingabe.sichtbar(ui.fenster);
    await ui.bild();
    await ui.bild();
  }
  const aktionen = {
    onAnnehmen: (id: string) => { taten.push(id); }, onAbholen: () => assert.fail(),
    onSchliessen, onRasten: (bis?: 'morgen' | 'abend') => { taten.push(bis ?? 'rast'); }, auftraege: [],
  };
  await zeige(createElement(Ortsfenster, {
    ...aktionen, ort: Ort.parse(wirt), auftraege: beiGeber([Auftrag.parse(kerbe)], wirt.id, {}, {
      besiegt: [], gefangen: [], gereinigt: [], fragmente: [], regenten: [], geheilt: [],
    }),
  }));
  assert.ok(ui.anker.textContent.includes(wirt.text) && ui.anker.textContent.includes(kerbe.text));
  assert.equal(aktiv(), 'Annehmen');
  await ui.druck(0);
  assert.equal(aktiv(), 'Gehen');
  await ui.taste('Enter');

  await zeige(createElement(Ortsfenster, {
    ...aktionen, ort: Ort.parse(schmied), fehlt: ['speer'], waffenStufen: { klinge: 0, axt: 3 },
    beutel: { [harz.id]: 1 }, onSchmiede: w => { taten.push(w); },
  }));
  assert.equal(knoepfe().length, 3);
  assert.ok(knoepfe()[0].textContent.includes(harz.name) && knoepfe()[1].disabled);
  await ui.taste('Tab');
  assert.equal(aktiv(), 'Gehen');
  await act(() => knoepfe()[0].click());
  await ui.taste('Escape');

  await zeige(createElement(Ortsfenster, { ...aktionen, ort: Ort.parse(stadel) }));
  assert.deepEqual(knoepfe().map(name), ['Rasten', 'Bis Morgen warten', 'Bis Abend warten', 'Gehen']);
  assert.equal(aktiv(), 'Rasten');
  await ui.taste('Enter');
  await ui.taste('ArrowDown');
  assert.equal(aktiv(), 'Bis Morgen warten');
  await ui.druck(0);
  await ui.taste('ArrowDown');
  assert.equal(aktiv(), 'Bis Abend warten');
  await ui.taste('Enter');

  await zeige(createElement(Gespraech, {
    gespraech: { id: wirt.id, name: wirt.name, lauf: {
      knoten: 'anfang', fassung: { zeilen: [{ sagt: wirt.text }, { sagt: wirt.textAbend }] },
      antworten: [{ text: 'Zum Bach', nach: 'bach' }, { text: 'Zum Hof', nach: 'hof' }], gedaechtnis: NEUES_GEDAECHTNIS,
    } },
    onAntwort: a => { taten.push(a.nach); }, onSchliessen,
  }));
  assert.equal(aktiv(), 'Weiterlesen');
  await ui.druck(0);
  assert.ok(ui.anker.textContent.includes(wirt.textAbend));
  await ui.taste('ArrowDown');
  assert.equal(aktiv(), 'Zum Hof');
  await ui.druck(0);
  await ui.druck(1);
  assert.deepEqual(taten, [kerbe.id, 'zu', 'klinge', 'zu', 'rast', 'morgen', 'abend', 'hof', 'zu']);
});

test('Die Tür bleibt der Kamerastandort, die Brust liegt bei 31 % der Bildbreite', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { stubenObjektiv } = await import('../src/ui/Stube.js');
  const { baueStube } = await import('../src/world/stube.js');
  for (const ort of [Ort.parse(wirt), Ort.parse(schmied)]) {
    const bau = baueStube(ort.innen!, ort.id);
    const ziel: [number, number, number] = [bau.figur.ort[0], 1.13, bau.figur.ort[2]];
    bau.geometrie.dispose();
    for (const format of [16 / 9, 4 / 3]) {
      const cam = new PerspectiveCamera(52, format);
      cam.position.set(...bau.kamera.ort);
      cam.lookAt(...ziel);
      stubenObjektiv(cam, ziel, format);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      assert.deepEqual(cam.position.toArray(), bau.kamera.ort);
      const mitte = new Vector3(...ziel);
      assert.ok(Math.abs((mitte.clone().project(cam).x + 1) / 2 - .31) < 1e-8);
      // Setzung 1,70 m in der Bildebene: jeweils 85 cm bis zur oberen und unteren Kante.
      for (const seite of [-1, 1]) {
        const rand = new Vector3(0, .85 * seite, 0).applyQuaternion(cam.quaternion).add(mitte);
        assert.ok(Math.abs(rand.project(cam).y - seite) < 1e-8);
      }
    }
  }
});
