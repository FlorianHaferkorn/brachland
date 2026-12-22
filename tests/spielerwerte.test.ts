import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { KeyboardEvent, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GEHEN, RENNEN, istBodensprint } from '../src/spieler/tempo.js';
import { neueAusdauer, schritt, verbrauche, SPRUNG_KOSTEN, RUHE_BIS } from '../src/spieler/ausdauer.js';
import { vorratProzent, Weltbeutel } from '../src/ui/Spielerwerte.js';

test('Null, Überstand und fehlende Werte führen zu ehrlichen Balken', () => {
  assert.equal(vorratProzent(null), undefined);
  assert.equal(vorratProzent({ wert: 0, maximum: 0 }), undefined);
  assert.equal(vorratProzent({ wert: NaN, maximum: 100 }), undefined);
  assert.equal(vorratProzent({ wert: -1, maximum: 80 }), 0);
  assert.equal(vorratProzent({ wert: 0, maximum: 80 }), 0);
  assert.equal(vorratProzent({ wert: 20, maximum: 80 }), 25);
  assert.equal(vorratProzent({ wert: 82, maximum: 80 }), 100);
});

test('Sprint ohne Zehrung, Sprung und Erholung folgen der bestehenden Ausdauer', () => {
  const start = neueAusdauer();
  assert.equal(schritt(start, 1, 0).wert, 100);
  const gezehrt = verbrauche(start, SPRUNG_KOSTEN);
  assert.equal(vorratProzent({ wert: gezehrt.wert, maximum: 100 }), 88);
  assert.equal(schritt(gezehrt, RUHE_BIS / 2).wert, 88);
  assert.equal(schritt(gezehrt, RUHE_BIS + 1).wert, 100);
});

test('Sprintmeldung verlangt Sprintvortrieb, trockenen Boden und gemessene Bewegung im Renntempo', () => {
  assert.equal(istBodensprint(true, true, RENNEN), true);
  assert.equal(istBodensprint(true, true, 0), false);
  assert.equal(istBodensprint(true, true, GEHEN), false);
  assert.equal(istBodensprint(true, true, GEHEN + 0.001), false);
  assert.equal(istBodensprint(false, true, RENNEN), false);
  assert.equal(istBodensprint(true, false, RENNEN), false);
});

test('Weltbeutel listet Vorräte mit Namen und Menge. Leere und ungültige Einträge entfallen', () => {
  const view = Weltbeutel({
    beutel: { sud: 2, altfund: 1, leer: 0, fehler: Infinity },
    gegenstaende: new Map([['sud', { name: 'Kräutersud' }]]),
  });
  const html = renderToStaticMarkup(view);
  assert.match(html, /Beutel.*3 Stk\./);
  assert.match(html, /Kräutersud.*×2.*altfund.*×1/);
  assert.match(html, /aria-label="Beutelinhalt" tabindex="0"/);
  assert.doesNotMatch(html, /Infinity|>leer<|>fehler</);
  const leer = renderToStaticMarkup(Weltbeutel({ beutel: {} }));
  assert.match(leer, /Der Beutel ist leer/);
  assert.doesNotMatch(leer, /tabindex/);
});

test('Leertaste und Enter öffnen oder schließen einmal und halten den Sprung-Listener außen vor', () => {
  type TastenHandler = (ereignis: KeyboardEvent<HTMLElement>) => void;
  const view = Weltbeutel({ beutel: { sud: 2 } });
  const [summary, inhalt] = view.props.children as [
    ReactElement<{ onKeyDown: TastenHandler; onKeyUp: TastenHandler }>,
    ReactElement<{ onKeyDown: TastenHandler }>,
  ];
  const details = { open: false };
  function druecke(handler: TastenHandler, key: string, repeat = false) {
    const spur: string[] = [];
    handler({
      key, repeat, currentTarget: { parentElement: details },
      stopPropagation: () => spur.push('stop'), preventDefault: () => spur.push('prevent'),
    } as unknown as KeyboardEvent<HTMLElement>);
    return spur;
  }
  assert.deepEqual(druecke(summary.props.onKeyDown, ' '), ['stop', 'prevent']);
  assert.equal(details.open, true);
  assert.deepEqual(druecke(summary.props.onKeyDown, ' ', true), ['stop', 'prevent']);
  assert.equal(details.open, true);
  assert.deepEqual(druecke(summary.props.onKeyUp, ' '), ['prevent']);
  assert.deepEqual(druecke(inhalt.props.onKeyDown, 'PageDown'), ['stop']);
  assert.deepEqual(druecke(inhalt.props.onKeyDown, 'Escape'), []);
  assert.deepEqual(druecke(summary.props.onKeyDown, 'Tab'), []);
  assert.deepEqual(druecke(summary.props.onKeyDown, 'Enter'), ['stop', 'prevent']);
  assert.equal(details.open, false);
});
