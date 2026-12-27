/** D1601–D1608. React mit der Standardpad-Probe, ohne Browser und WebGL. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { Knoten, probe, name } from './standardpad.js';
import { Figurenform, FigurenwahlDaten } from '../src/data/schema.js';
import daten from '../content/figurenwahl.json';
import type { HeldWahl } from '../src/spieler/held.js';

Object.assign(globalThis, { location: { search: '?figureneditor=1&straehnen=0' } });
const { istStartsuche, spielstartAdresse } = await import('../src/spieler/controller.js');
const { FIGURENEDITOR, GRUPPEN, entwurf, mitKoerper, massstab, rumpffaktor, wuerfleFigur } = await import('../src/spieler/figurenwahl.js');
const { STANDARD_HELD, heldWahl, setzeHeldWahl } = await import('../src/spieler/held.js');
const { ergaenzeStand } = await import('../src/spiel/spielstand.js');
const { importiere, exportiere } = await import('../src/spiel/speicherformat.js');
const grafik = registerHooks({
  resolve(s, kontext, weiter) {
    const quelle = s === './Figurenbuehne.js' ? 'export function Figurenbuehne(){return null}'
      : s === './Figurenbilder.js' ? 'export function Figurenbilder(){return null}' : '';
    return quelle ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(quelle) } : weiter(s, kontext);
  },
});
const { default: Figureneditor } = await import('../src/ui/Figureneditor.js').finally(() => grafik.deregister());

test('Start, Fortsetzen und Galerie behalten den Schalter', () => {
  assert.ok(FIGURENEDITOR);
  assert.ok(istStartsuche('?figureneditor=1&held=editor&oberflaeche=1'));
  assert.ok(!istStartsuche('?figureneditor=1&figureneditor=1'));
  assert.equal(spielstartAdresse('?figureneditor=0'), '/?figureneditor=0');
  assert.equal(spielstartAdresse('?figureneditor=1&held=editor&controller=1'), '/?controller=1');
});

test('Schriftfarben der Oberfläche auf Anthrazit und dem Grundton des Bandes erreichen 4,5 zu 1', () => {
  const stil = readFileSync('src/ui/Oberflaeche.css', 'utf8');
  const band = readFileSync('src/ui/klebeband.svg', 'utf8');
  // Relative Leuchtdichte in sRGB nach WCAG. Die Filterwirkung prüft das Bildpaar.
  function helligkeit(hex: string) {
    const linear = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  }
  const ton = (name: string) => new RegExp('--' + name + ': (#[0-9a-f]{6})').exec(stil)![1];
  const streifen = [...band.matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map(t => t[1]);
  assert.ok(streifen.length);
  for (const farbe of [ton('emaille'), ton('zink'), ...streifen]) {
    assert.ok((helligkeit(farbe) + .05) / (helligkeit(ton('anthrazit')) + .05) >= 4.5);
  }
});

test('Vorlagen, Zufall und Größenmaß halten die Grenzen beider Körper ein', () => {
  assert.ok(FigurenwahlDaten.safeParse(daten).success);
  assert.equal(new Set(daten.koepfe.map(k => JSON.stringify(k))).size, 6);
  for (const art of ['w', 'm'] as const) {
    const w = mitKoerper(entwurf(STANDARD_HELD), art);
    assert.equal(massstab(w), 1);
    let saat = 41;
    for (let i = 0; i < 128; i++) {
      const neu = wuerfleFigur(w, () => ((saat = Math.imul(1664525, saat) + 1013904223) >>> 0) / 4294967296);
      assert.ok(Figurenform.safeParse(neu.form).success);
      assert.equal(neu.name, w.name);
      assert.equal(neu.koerper, w.koerper);
      assert.ok(neu.form.groesse >= daten.groesse.min && neu.form.groesse <= daten.groesse.max);
      const y = massstab(neu), x = y * rumpffaktor(neu.form.statur, .15, 1);
      assert.equal(rumpffaktor(neu.form.statur, .08, 1.65), 1);
      assert.equal(rumpffaktor(neu.form.statur, .15, .02), 1);
      assert.ok(Math.abs(y * daten.groesse[art] - neu.form.groesse) < 1e-10);
      assert.ok(Math.abs(x / y - 1) <= daten.staturAnteil + 1e-10);
    }
  }
});

test('Stand v1 behält Bart, Frisur und Töne, neue Form übersteht Export und Rückkehr', () => {
  const alt = importiere(readFileSync('tests/staende/v1-oental-unterwegs.json', 'utf8'), ergaenzeStand);
  assert.ok(alt.ok && alt.stand.held);
  const w = alt.stand.held;
  setzeHeldWahl(w);
  const { form, ...uebernommen } = heldWahl()!;
  assert.deepEqual(uebernommen, w);
  assert.equal(form?.breite, 0);
  assert.equal(form?.augenfarbe, '');
  const neu = wuerfleFigur(entwurf(w), () => .65);
  const gelesen = importiere(exportiere({ ...alt.stand, held: neu }).text, ergaenzeStand);
  assert.ok(gelesen.ok);
  assert.deepEqual(gelesen.stand.held, neu);
  assert.deepEqual(entwurf({ ...w, form: { ...neu.form, breite: NaN } }), entwurf(w));
});

test('Gesamter Weg am Standardpad ohne controller=1, Regler, Rückweg und Name', async t => {
  // React setzt input.type als Eigenschaft. Im DOM ist sie zugleich das Attribut.
  Object.defineProperty(Knoten.prototype, 'type', {
    configurable: true,
    get(this: Knoten) { return this.getAttribute('type') ?? 'text'; },
    set(this: Knoten, wert: string) { this.setAttribute('type', wert); },
  });
  const { anker, root, dokument, druck, taste } = await probe(t, [], true);
  const aus: HeldWahl[] = [];
  await act(() => root.render(createElement(Figureneditor, { onFertig: w => aus.push(w) })));
  const aktiv = () => name(dokument.activeElement);
  assert.equal(aktiv(), 'Vorlage');
  assert.deepEqual(anker.querySelectorAll('[data-schritt]').map(name), [...GRUPPEN]);
  const fokus = (ziel: string) => {
    const k = anker.querySelectorAll('button,input').find(k => name(k) === ziel);
    assert.ok(k, ziel);
    k.focus();
  };
  assert.ok(anker.textContent.includes('Morgen'));
  await taste('KeyL');
  assert.ok(anker.textContent.includes('L · Tag'));
  assert.equal(aktiv(), 'Vorlage');
  fokus('Vorlage 3');
  await druck(0);
  await druck(9);
  assert.equal(aktiv(), 'Körper');
  fokus('Größe');
  assert.ok(dokument.activeElement.matches('input[type="range"]'), JSON.stringify([...dokument.activeElement.attribute]));
  await druck(15);
  await druck(9);
  assert.equal(aktiv(), 'Gesicht');
  fokus('Nahansicht');
  await druck(0);
  assert.equal(dokument.activeElement.getAttribute('aria-pressed'), 'true');
  fokus('Feinheiten');
  await druck(0);
  assert.equal(dokument.activeElement.getAttribute('aria-expanded'), 'true');
  fokus('Gesichtsbreite');
  fokus('Augenabstand');
  fokus('Brauen');
  fokus('Nase');
  await druck(14);
  await druck(1);
  assert.equal(aktiv(), 'Körper');
  await taste('PageDown');
  await taste('PageDown');
  assert.equal(aktiv(), 'Haar');
  assert.ok(!anker.textContent.includes('Bart'));
  fokus('Kupfer');
  await druck(0);
  await druck(9);
  fokus('Hautton 7');
  await druck(0);
  await druck(9);
  fokus('Moos');
  await druck(0);
  await druck(9);
  assert.equal(aktiv(), 'Name');
  await druck(13);
  assert.ok(dokument.activeElement.matches('input[aria-label="Name"]'));
  await druck(2);
  await druck(15);
  await druck(0);
  await druck(9);
  assert.equal(aus.length, 1);
  assert.equal(aus[0].form?.groesse, daten.groesse.w + 1);
  assert.equal(aus[0].form?.nase, -.65);
  assert.equal(aus[0].haarfarbe, daten.haar.Kupfer);
  assert.equal(aus[0].haut, daten.haut[6]);
  assert.equal(aus[0].kleidfarbe, daten.stoff.Moos);
  assert.equal(aus[0].name, 'Wanderib');
});
