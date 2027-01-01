/** D1609–D1620: Schalter, echte Menüeingabe und Rückfragen. Keine Spielwelt nötig. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement as element } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Knoten, name, probe } from './standardpad.js';
import { Auftrag, Gegenstand, Ort } from '../src/data/schema.js';
import wirt from '../content/orte/dorf-wirt.json';
import kerbe from '../content/auftraege/die-letzte-kerbe.json';
import sud from '../content/gegenstaende/kraeutersud.json';

Object.assign(globalThis, { location: { search: '?oberflaeche=1&controller=1' } });
const { istStartsuche, spielstartAdresse } = await import('../src/spieler/controller.js');
const { MenueRahmen } = await import('../src/ui/MenueRahmen.js');
const { BeutelReiter } = await import('../src/ui/MenueBeutel.js');
const { OffenesHeft } = await import('../src/ui/HeftGespraeche.js');
const { Reisedialog } = await import('../src/ui/Reisedialog.js');
const { einstellungen } = await import('../src/spiel/einstellungen.js');
const { LADEBILD_AN } = await import('../src/scenes/ladezeit.js');
const { Ladegrund } = await import('../src/ui/Ladebild.js');

test('Nur das bewusste Abschalten der Oberfläche bleibt bei der Rückkehr neben den Bedienhilfen erhalten', () => {
  assert.ok(istStartsuche('?oberflaeche=1&controller=1'));
  assert.ok(istStartsuche('?held=editor&oberflaeche=1'));
  assert.equal(spielstartAdresse('?oberflaeche=1&region=fahlmoos&controller=1'), '/?controller=1');
  assert.equal(spielstartAdresse('?oberflaeche=0'), '/?oberflaeche=0');
  assert.ok(istStartsuche('?oberflaeche=0'));
  assert.equal(spielstartAdresse(''), '/');
  assert.equal(istStartsuche('?oberflaeche=1&oberflaeche=1'), false);
  assert.ok(LADEBILD_AN);
});

test('Menü mit Schalter behält Rückweg, Pad, Tastatur, Regler und Abbrechen vor dem Löschen', async t => {
  const ui = await probe(t);
  const aktiv = () => ui.dokument.activeElement;
  const knopf = (titel: string) => {
    const k = ui.anker.querySelectorAll('button').find(k => name(k) === titel);
    assert.ok(k, titel);
    return k;
  };
  const warte = async () => { await ui.bild(); await ui.bild(); };
  const klick = async (k: Knoten) => { await act(async () => k.click()); await warte(); };
  let geloescht = 0, geschlossen = 0, figur = 0, richtung = true;
  const p = {
    onFigur: () => { figur++; }, richtung, onRichtung: (an: boolean) => { richtung = an; },
    kinder: (reiter: string) => reiter, onSchliessen: () => { geschlossen++; },
    aktiverPlatz: () => 1 as const, regionname: (id: string) => id,
    ladePlaetze: async () => [{ platz: 2 as const, region: 'oental', belegt: true, geschrieben: null, version: null }],
    spielstandAktionen: { loeschen: () => { geloescht++; return true; } },
  };
  await act(() => ui.root.render(element(MenueRahmen, p)));
  assert.equal(name(aktiv()), 'Karte');
  assert.doesNotMatch(ui.anker.textContent, /Spielstände|Richtung|Figur|Steuerung/);
  await ui.druck(5);
  assert.equal(name(aktiv()), 'Beutel');
  await klick(knopf('Einstellungen'));
  assert.equal(name(aktiv()), 'Zurück');
  const laut = Number(einstellungen().wert('lautstaerke-gesamt'));
  const regler = ui.anker.querySelector('input[data-menue-regler]');
  assert.ok(regler);
  const ton = ui.anker.querySelectorAll('input[data-menue-regler]');
  assert.deepEqual(ton.map(name), ['Gesamtlautstärke', 'Effekte', 'Umgebung']);
  assert.ok(ton.every(k => k.getAttribute('aria-valuetext')?.endsWith('%')));
  assert.ok(ui.anker.querySelectorAll('output').every(k => !k.textContent.includes('%')));
  assert.ok(ui.anker.textContent.indexOf('Untertitel') < ui.anker.textContent.indexOf('Stumm im Hintergrund'));
  regler.focus();
  await ui.taste('ArrowLeft');
  assert.equal(einstellungen().wert('lautstaerke-gesamt'), laut - 5);
  await ui.druck(15);
  assert.equal(einstellungen().wert('lautstaerke-gesamt'), laut);
  await klick(knopf('Anzeige'));
  await klick(knopf('Spielstände'));
  await klick(knopf('Platz 2 löschen'));
  assert.equal(name(aktiv()), 'Abbrechen');
  await klick(knopf('Fortfahren'));
  assert.equal(name(aktiv()), 'Abbrechen');
  await ui.druck(1);
  await warte();
  assert.equal(name(aktiv()), 'Platz 2 löschen');
  assert.equal(geloescht, 0);
  await ui.taste('Escape');
  await warte();
  assert.equal(aktiv().dataset.menueFokus, 'platzliste');
  assert.ok(knopf('Anzeige zurücksetzen'));
  await ui.taste('Escape');
  await warte();
  assert.equal(name(aktiv()), 'Einstellungen');
  await klick(knopf('Einstellungen'));
  await klick(knopf('Figur'));
  assert.equal(figur, 1);
  await klick(knopf('Steuerung'));
  assert.ok(knopf('Steuerung zurücksetzen'));
  await klick(knopf('Richtungskampf'));
  assert.equal(richtung, false);
  await ui.taste('Escape');
  await warte();
  assert.equal(name(aktiv()), 'Einstellungen');
  assert.equal(geschlossen, 0);
  await ui.taste('Escape');
  assert.equal(geschlossen, 1);
  await act(() => ui.root.render(element(MenueRahmen, { ...p, key: 'pause', nurPause: true })));
  await klick(knopf('Einstellungen'));
  assert.doesNotMatch(ui.anker.textContent, /Beutel|Spielstände|Figur/);
});

test('Heft gibt nur bekannte Aufträge und deren unveränderten Text wieder', () => {
  const heft = (stand: string) => renderToStaticMarkup(element(OffenesHeft, {
    orte: [wirt.id], auftraege: { [kerbe.id]: stand }, ortsdaten: [Ort.parse(wirt)], figuren: [],
    auftragsdaten: [Auftrag.parse(kerbe)], funde: [], anzahl: 0, herkunft: null,
  }));
  assert.ok(!heft('unbekannt').includes(kerbe.titel));
  assert.ok(heft('angenommen').includes(kerbe.text));
  assert.match(heft('abgeholt'), /Abgeholt/);
  assert.ok(heft('angenommen').includes(wirt.text));
});

test('Heft: Der lange Text rollt auch, wenn der Fokus auf dem Auftrag oder den Fundstücken in der Liste steht', async t => {
  const ui = await probe(t);
  Object.assign(ui.dokument, { createElementNS: (_: string, tag: string) => ui.dokument.createElement(tag) }); // Heftbild ist ein SVG
  Object.assign(Knoten.prototype, { scrollTop: 0, scrollHeight: 100, clientHeight: 100, scrollIntoView() {} });
  const funde = [{ id: 'a', titel: 'Blechdose', text: 'Lang.' }];
  await act(() => ui.root.render(element(MenueRahmen, {
    kinder: (reiter: string) => reiter === 'heft' ? element(OffenesHeft, { orte: ['dorf-wirt'], figuren: [], ortsdaten: [Ort.parse(wirt)],
      auftraege: { [kerbe.id]: 'offen' }, auftragsdaten: [Auftrag.parse(kerbe)], funde, anzahl: 1, herkunft: 'Quellen' }) : reiter,
    onSchliessen: () => assert.fail('Blättern schließt das Menü nicht.'), regionname: (id: string) => id,
    aktiverPlatz: () => 1 as const, ladePlaetze: async () => [],
  })));
  await ui.druck(5);
  await ui.druck(5);
  const liste = ui.anker.querySelector('[data-menue-scrollziel="liste"]') as unknown as HTMLElement & Knoten;
  const eintraege = liste.querySelectorAll('button');
  assert.ok(eintraege.length >= 3, 'eine Person, Fundstücke, Modellquellen');
  for (const eintrag of [eintraege[0], eintraege[eintraege.length - 2]]) {
    await act(async () => eintrag.click());
    const text = ui.anker.querySelector('[data-menue-scrollziel="detail"]') as unknown as HTMLElement & Knoten;
    Object.assign(text, { scrollHeight: 300, clientHeight: 100 });
    for (const [weg, tu] of [['Pfeil', () => ui.taste('ArrowDown')], ['Bild runter', () => ui.taste('PageDown')], ['Ende', () => ui.taste('End')], ['RT', () => ui.druck(7)]] as const) {
      text.scrollTop = 0;
      eintrag.focus();
      await tu();
      assert.ok(text.scrollTop > 0, `${eintrag.textContent}, ${weg}: Der Text rollt nicht`);
      eintrag.focus();
      await ui.taste('Home');
      assert.equal(text.scrollTop, 0, weg);
    }
    assert.equal(liste.scrollTop, 0, 'Eine kurze Liste bleibt stehen');
  }
});

test('Beutel zeigt echten Sud und Vorrat, Rückfrage wählt Bleiben, Fortschritt nur mit Gesamtzahl', () => {
  const beutel = renderToStaticMarkup(element(BeutelReiter, {
    beutel: { kraeutersud: 1 }, gegenstaende: new Map([[sud.id, Gegenstand.parse(sud)]]),
    heilmittel: { leben: .35, nimm: () => {} }, onAuswahl: () => {},
  }));
  assert.match(beutel, /aria-label="Kräutersud, Vorrat 1"/);
  const bilder = [...beutel.matchAll(/class="of-sudflasche" alt="" src="(data:image\/svg\+xml,[^"]+)"/g)];
  assert.equal(bilder.length, 2);
  assert.equal(bilder[0][1], bilder[1][1]);
  const glas = decodeURIComponent(bilder[0][1]);
  assert.match(glas, /viewBox="0 0 196 654"/);
  assert.doesNotMatch(glas, /NaN|Infinity|<image/);
  assert.doesNotMatch(beutel, /kraeutersud\.webp|Pro Stück/);
  assert.match(beutel, /Trinken/);
  assert.match(beutel, /35.*des Lebens.*Im Kampf nur bei leerer Sudflasche.*Aufguss aus Bergkräutern/);
  assert.doesNotMatch(beutel, /für zwischendurch|—/);
  const reise = renderToStaticMarkup(element(Reisedialog, {
    ziel: 'Fahlmoos', ref: null, bereit: true, reist: false, onAbbrechen: () => {}, onReisen: () => {},
  }));
  assert.match(reise, /Ins Fahlmoos reisen<\/h2>/);
  assert.match(reise, /data-ort-fokus="anfang"[^>]*>Bleiben/);
  assert.match(reise, />Gehen<\/button>/);
  const lade = (von: number) => renderToStaticMarkup(element(Ladegrund, { region: 'Œntal', text: 'Gelände', da: 1, von }));
  assert.match(lade(4), /width:25%/);
  assert.doesNotMatch(lade(0), /width:\d+%/);
});

test('Jeder heutige Fund hat ein Bild, eine Sachzeichnung oder ein vorhandenes Spielmodell', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { Beutelbild } = await import('../src/ui/Beutelbild.js');
  const quelle = new URL('../content/gegenstaende/', import.meta.url);
  for (const datei of readdirSync(quelle).filter(f => f.endsWith('.json'))) {
    const g = Gegenstand.parse(JSON.parse(readFileSync(new URL(datei, quelle), 'utf8')));
    // SSR startet keine WebGL-Aufnahme. Für diese drei Funde bleibt der Name bis zum Laden sichtbar.
    const bild = renderToStaticMarkup(element(Beutelbild, { g, ersatz: g.name }));
    if (g.id === 'schafgarbe' || g.wirkung.art === 'waffe') assert.equal(bild, g.name);
    else assert.match(bild, /<(svg|img) /, g.id);
  }
});

test('Textfarben erreichen 4,5 zu 1 auf dem Grund, hinter dem Schleier und auf dem Klebestreifen', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/ui/Oberflaeche.css', import.meta.url), 'utf8');
  const band = readFileSync(new URL('../src/ui/klebeband.svg', import.meta.url), 'utf8');
  const rgb = (hex: string) => hex.match(/[0-9a-f]{2}/gi)!.map(s => parseInt(s, 16) / 255);
  const farbe = (name: string) => rgb(css.match(new RegExp('--' + name + ': (#[0-9a-f]+)'))![1]);
  // Relative Leuchtdichte nach WCAG 2.2, sRGB.
  function helligkeit(werte: number[]) {
    const [r, g, b] = werte.map(w => w <= .04045 ? w / 12.92 : ((w + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  }
  const kontrast = (hell: number[], dunkel: number[]) => (helligkeit(hell) + .05) / (helligkeit(dunkel) + .05);
  const grund = farbe('anthrazit');
  const schleier = css.match(/\.brach-schleier \{\s*background: ([^;]+)/)![1].match(/#[a-f0-9]{8}/g)!;
  for (const text of ['emaille', 'zink']) {
    assert.ok(kontrast(farbe(text), grund) >= 4.5);
    for (const schicht of schleier) {
      const [r, g, b, a] = rgb(schicht);
      assert.ok(kontrast(farbe(text), [r,g,b].map(w => w * a + 1 - a)) >= 4.5);
    }
  }
  const faser = Number(band.match(/feFuncA type="linear" slope="([.0-9]+)"/)![1]);
  for (const [, ton] of band.matchAll(/stop-color="(#[0-9a-f]+)"/g)) {
    assert.ok(kontrast(rgb(ton).map(w => w * (1 - faser)), grund) >= 4.5);
  }
});
