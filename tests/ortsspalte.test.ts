/** D1646–D1655 · Ohne Grafik Wortlaut, Bedienung und Platzbedarf prüfen.
 * ORTSSPALTE_BROWSER=1 ergänzt den echten CSS-Umbruch mit lokalem Playwright. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { act, createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { probe } from './standardpad.js';
import { Auftrag, Kreatur, Ort } from '../src/data/schema.js';
import { auftragsseiten } from '../src/ui/Stubenspalte.js';
import wirt from '../content/orte/dorf-wirt.json';
import schmied from '../content/orte/dorf-schmied.json';
import magd from '../content/orte/dorf-magd.json';
import stadel from '../content/orte/torfstadel.json';

Object.assign(globalThis, { location: { search: '?oberflaeche=1&controller=1' } });
const linien = readdirSync('content/creatures').filter(f => f.endsWith('.json')).map(f => {
  const { id, linie } = Kreatur.parse(JSON.parse(readFileSync('content/creatures/' + f, 'utf8')));
  return [id, { linie }] as const;
});
const ersatz = registerHooks({
  resolve(s, kontext, weiter) {
    if (s !== '../data/inhalte.js' || !kontext.parentURL?.endsWith('/src/ui/Ortsfenster.tsx')) return weiter(s, kontext);
    const quelle = `export const GEGENSTAENDE = new Map(), KREATUREN = new Map(${JSON.stringify(linien)});`;
    return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(quelle) };
  },
});
const { Ortsfenster } = await import('../src/ui/Ortsfenster.js').finally(() => ersatz.deregister());
const { OrtsEingabe, ortsFokus } = await import('../src/ui/ortsEingabe.js');
const auftraege = readdirSync('content/auftraege').filter(f => f.endsWith('.json'))
  .map(f => Auftrag.parse(JSON.parse(readFileSync('content/auftraege/' + f, 'utf8'))))
  .filter(a => a.geber === wirt.id || a.geber === schmied.id).sort((a, b) => b.text.length - a.text.length);
const formate = [[1280, 720], [1536, 864], [1920, 1080]] as const;
const orte = [wirt, schmied, stadel].map(o => Ort.parse(o));

function fall(ort: Ort): ComponentProps<typeof Ortsfenster> {
  const fehler = () => assert.fail('Unbeabsichtigte Aktion');
  return {
    ort, auftraege: auftraege.filter(a => a.geber === ort.id).map(auftrag => ({
      auftrag, lage: 'erfuellt', fortschritt: { ist: 1, soll: 1, erfuellt: true },
    })),
    beutel: {}, waffenStufen: { klinge: 2, axt: 2, speer: 2 },
    onAnnehmen: fehler, onAbholen: fehler, onSchliessen: fehler, onSchmiede: fehler, onRasten: fehler,
  };
}

test('Alle Tierlinien stehen mit Anzeigename und Stand im Raum und im normalen Ortsfenster', () => {
  const vorlage = auftraege.find(a => a.id === 'harz-fuer-die-esse')!;
  assert.ok(linien.some(([id]) => id === 'trafomarder'));
  for (const [kreatur, { linie }] of linien) {
    for (const [ort, art, verb] of [[schmied, 'besiege', 'besiegen'], [magd, 'reinige', 'reinigen']] as const) {
      const daten = fall(Ort.parse(ort));
      daten.auftraege = [{
        auftrag: { ...vorlage, geber: ort.id, ziel: { art, kreatur, anzahl: 1 } },
        lage: 'offen', fortschritt: { ist: 0, soll: 1, erfuellt: false },
      }];
      const text = renderToStaticMarkup(createElement(Ortsfenster, daten));
      assert.ok(text.includes(`${linie} ${verb} · 0/1`), kreatur + ' ' + art);
    }
  }
});

test('Der gewählte Auftrag blättert vollständig und bestätigt genau seine eigene Aktion', async t => {
  const ui = await probe(t);
  const knoepfe = () => ui.anker.querySelectorAll('button, summary[data-stubensatz]');
  const fokus = ortsFokus(knoepfe, () => ui.dokument.activeElement);
  const eingabe = new OrtsEingabe();
  t.after(eingabe.binde(ui.fenster, {
    fokus, fundAktiv: () => false, kannOeffnen: () => false, oeffne: () => assert.fail(), schliesse: () => assert.fail(),
  }));
  const abgeholt: string[] = [];
  for (const ort of orte) {
    const daten = fall(ort);
    await act(() => ui.root.render(createElement(Ortsfenster, { ...daten, onAbholen: id => abgeholt.push(id) })));
    fokus.anfang();
    eingabe.sichtbar(ui.fenster);
    await ui.bild();
    await ui.bild();
    assert.equal(ui.anker.querySelectorAll('[aria-pressed="true"]').length, 1);
    assert.ok(ui.anker.textContent.includes(ort.text));
    for (const { auftrag } of daten.auftraege) {
      const knopf = knoepfe().find(k => k.dataset.ortThema === auftrag.id)!;
      await act(() => knopf.click());
      assert.equal(knopf.getAttribute('aria-pressed'), 'true');
      assert.equal(ui.anker.querySelectorAll('[aria-pressed="true"]').length, 1);
      const sichtbar = () => ui.anker.querySelector('[aria-live="polite"]')!.children.filter(k => !k.hidden);
      assert.equal(sichtbar().length, 0);
      let text = '';
      for (const seite of auftragsseiten(auftrag.text)) {
        await ui.taste('ArrowRight');
        assert.equal(sichtbar().length, 1);
        assert.equal(sichtbar()[0].textContent, seite);
        text += seite;
      }
      assert.equal(text, auftrag.text);
      await ui.druck(6);
      assert.equal(sichtbar()[0].textContent, auftragsseiten(text).at(-2));
      await ui.taste('Enter');
      assert.deepEqual(abgeholt.splice(0), [auftrag.id]);
    }
    for (const knopf of ui.anker.querySelectorAll('[aria-disabled="true"]')) {
      await act(() => knopf.click());
      assert.equal(ui.anker.querySelector('[data-ort-annahme]'), null);
      assert.ok(knopf.textContent.includes('Stufe'));
    }
  }
});

const css = readFileSync('src/ui/Ortsbild.css', 'utf8');
for (const [breite, hoehe] of formate) {
  test(`Platzreserve für Titel, längste Auftragsseite und Aktionsleiste bei ${breite} × ${hoehe}`, () => {
    assert.match(css, /grid-template-rows: auto minmax\(0, 1fr\) auto/);
    assert.match(css, /\.stuben-mitte\s*\{[^}]*overflow-y: auto/);
    assert.match(css, /\.stuben-fuss\s*\{[^}]*white-space: nowrap/);
    const vw = breite / 100, vh = hoehe / 100;
    const spalte = (37 - 2 * 3.35) * vw;
    // Setzungen zur Reserve, keine Messwerte. Für den Fuß 0,75 em je
    // Großbuchstabe inkl. Laufweite, 0,55 em im Tastenhinweis.
    const fuss = ('ABSCHLIESSENGEHEN'.length * .75 + 2.35) * 1.36 * vw
      + '↕ · Enter · Esc'.length * .55 * 1.05 * vw + 1;
    assert.ok(fuss < spalte);
    const titel = 3 * 1.12 * 3 * vw + 4 * vh + 1; // bis zu drei Zeilen
    const mitte = hoehe - 15 * vh - titel - (1.5 * vh + 2.15 * 1.36 * vw);
    const schrift = Math.max(14, 1.18 * vw);
    const zeichen = Math.floor((spalte - 1.8 * vw - 15) / (.7 * schrift));
    for (const a of auftraege) {
      const seiten = auftragsseiten(a.text);
      assert.equal(seiten.join(''), a.text);
      for (const seite of seiten) {
        const zeilen = Math.ceil(seite.length / zeichen) + 1;
        // Auch bei längeren Listen muss der gewählte Eintrag samt
        // zweizeiligem Titel, Ziel und Blätterknöpfen als Ganzes passen.
        assert.ok((zeilen + 2) * 1.38 * schrift + 2 * 1.85 * 1.48 * vw + 8 * vh < mitte);
      }
    }
  });
}

if (process.env.ORTSSPALTE_BROWSER === '1') {
  test('CSS mit Jost im Browser, längste Texte und alle Seiten, auch aufgeklappt', async t => {
    const loader = '../tools/mess/pw.mjs';
    const { chromium } = await (await import(loader)).playwright();
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const seite = await browser.newPage();
    const schrift = readFileSync('public/schrift/jost.woff2').toString('base64');
    const basis = readFileSync('src/ui/Oberflaeche.css', 'utf8').replace(/@import[^;]+;/g, '');
    for (const [width, height] of formate) {
      await seite.setViewportSize({ width, height });
      for (const ort of orte) {
        const html = renderToStaticMarkup(createElement(Ortsfenster, fall(ort)));
        await seite.setContent(`<!doctype html><html lang="de" class="oberflaeche"><style>
          @font-face {font-family:"Brach Jost";src:url(data:font/woff2;base64,${schrift});font-weight:100 900}
          ${css}${basis}</style><body>${html}</body></html>`);
        await seite.evaluate(async () => {
          await document.fonts.ready;
          const dialog = document.querySelector<HTMLElement>('.ort-spalte')!;
          const kopf = document.querySelector('header')!, fuss = document.querySelector('footer')!;
          const mitte = document.querySelector<HTMLElement>('.stuben-mitte')!;
          const eintrag = document.querySelector<HTMLElement>('.stuben-eintrag')!;
          const seiten = [...dialog.querySelectorAll<HTMLElement>('[aria-live] span')];
          for (const offen of [false, true]) {
            document.querySelector('details')!.toggleAttribute('open', offen);
            for (const seite of [null, ...seiten]) {
              for (const s of seiten) s.hidden = s !== seite;
              const a = kopf.getBoundingClientRect(), b = mitte.getBoundingClientRect(), c = fuss.getBoundingClientRect();
              if (a.top < 0 || a.bottom > b.top || b.bottom > c.top || c.bottom > innerHeight ||
                  dialog.scrollHeight > dialog.clientHeight || [dialog, kopf, mitte, fuss].some(e => e.scrollWidth > e.clientWidth))
                throw Error(document.querySelector('h2')!.textContent + ' läuft über bei ' + innerWidth + ' × ' + innerHeight);
              eintrag.scrollIntoView({ block: 'nearest' });
              const d = eintrag.getBoundingClientRect();
              if (d.top < b.top - 1 || d.bottom > b.bottom + 1) throw Error('Auswahl unter dem Fuß');
            }
          }
        });
      }
    }
  });
}
