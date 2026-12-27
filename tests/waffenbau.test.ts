/** D1581–D1585 · Fund, Werkstatt, Speicherung und Kampf mit den echten Daten. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ladeSpielinhalte } from '../tools/spielwelt.js';
import { Waffenbaukasten, Werkstattstand, type Werkstueck } from '../src/data/schema.js';
import type { WaffenStufen } from '../src/spiel/schmiede.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?waffenbau=1'), configurable: true });
const { WAFFENBAU_AN, AUSRUESTUNG_AN, schalterAn } = await import('../src/spiel/region.js');
const { istStartsuche, spielstartAdresse } = await import('../src/spieler/controller.js');
const { GEGENSTAENDE, FRAGMENTE, ORTE } = await ladeSpielinhalte();
const { Ortsfenster } = await import('../src/ui/Ortsfenster.js');
const { nimmFunde } = await import('../src/spiel/funde.js');
const { FUNDWAFFEN_AN, fehlendeWaffen } = await import('../src/spiel/fundwaffen.js');
const { LEERER_STAND, ergaenzeStand } = await import('../src/spiel/spielstand.js');
const { exportiere, importiere } = await import('../src/spiel/speicherformat.js');
const { materialVonGetoeteten } = await import('../src/spiel/begegnungen.js');
const { verhaerteteIn } = await import('../src/spiel/verhaertete.js');
const { SPIELERIN, WAFFEN, ZIELEN, drehe, neuerKaempfer, ruesteAus, naechsterSchlag } = await import('../src/kampf/echtzeit.js');
const { baukasten, arbeiten, FAMILIEN, fuehrung, kampfbau, schmiedeUm, werkstueck, werkvergleich } = await import('../src/spiel/waffenbau.js');
const k = baukasten(), leer = LEERER_STAND.waffenStufen;
const nahe = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-10, a + ' statt ' + b);

test('Eigenständiger Schalter, regulärer Neubeginn und nur gefundene Waffen', () => {
  assert(WAFFENBAU_AN && FUNDWAFFEN_AN && !AUSRUESTUNG_AN);
  assert(istStartsuche('?waffenbau=1'));
  assert.equal(spielstartAdresse('?region=oental&waffenbau=1'), '/?waffenbau=1');
  for (const suche of ['', '?waffenbau=0', '?ausruestung=1', '?waffenbau=ja']) assert(!schalterAn('waffenbau', suche));
  assert(ORTE.get('dorf-schmied')?.schmied);
  const fehlt = fehlendeWaffen(LEERER_STAND);
  assert.deepEqual(fehlt, ['axt', 'speer']);
  assert.equal(schmiedeUm(leer, { federstahl: 10 }, 'axt', arbeiten(leer, 'axt')[0].danach, fehlt), null);
  for (const art of FAMILIEN) assert.deepEqual(kampfbau(leer).gebaut[art], WAFFEN[art]);
});

test('Lesen, Blatt tauschen, speichern und wechseln. Kein Doppelabbuchen und keine fremden Teile', () => {
  const alt = { ...LEERER_STAND, fragmente: ['erstes-haus', 'mulde-im-heu'] };
  const fund = nimmFunde(alt, FRAGMENTE.values(), GEGENSTAENDE)!;
  assert.deepEqual(fund.genommen, { federstahl: 1, chitinspan: 2 });
  assert.equal(nimmFunde({ ...alt, ...fund.stand }, FRAGMENTE.values(), GEGENSTAENDE), null);
  const angebot = arbeiten(leer, 'klinge'), ziel = angebot.find(a => a.danach.kopf === 'kurz')!.danach;
  assert.equal(schmiedeUm(leer, {}, 'klinge', ziel, []), null);
  for (const falsch of [{ kopf: 'schonkopf' }, { schaft: 'langgriff' }, { bezahlt: 2, aktiv: 2 }]) {
    assert.equal(schmiedeUm(leer, fund.stand.beutel, 'klinge', { ...ziel, ...falsch }, []), null);
  }
  const neu = schmiedeUm(leer, fund.stand.beutel, 'klinge', ziel, [])!;
  assert.equal(neu.beutel.federstahl, 0);
  assert.equal(fund.stand.beutel.federstahl, 1);
  assert.equal(schmiedeUm(neu.waffenStufen, { federstahl: 1 }, 'klinge', ziel, []), null);
  const nachschub = nimmFunde({ ...fund.stand, ...neu, fragmente: [...alt.fragmente, 'bruchkante'] }, FRAGMENTE.values(), GEGENSTAENDE)!;
  assert.deepEqual(nachschub.genommen, { federstahl: 1 });
  const knauf = arbeiten(neu.waffenStufen, 'klinge').find(a => a.danach.schaft === 'knaufschwer')!;
  const fertig = schmiedeUm(neu.waffenStufen, nachschub.stand.beutel, 'klinge', knauf.danach, [])!;
  const r = importiere(exportiere({ ...alt, ...nachschub.stand, ...fertig }).text, ergaenzeStand);
  assert(r.ok);
  assert.deepEqual(r.stand.waffenStufen, fertig.waffenStufen);
  assert.deepEqual(r.stand.beutel, fertig.beutel);
  const s = neuerKaempfer('s', SPIELERIN, 0, 0), g = neuerKaempfer('g', SPIELERIN, 0, 0);
  s.werkstatt = kampfbau(r.stand.waffenStufen).gebaut;
  assert(ruesteAus(s, 'axt') && ruesteAus(s, 'klinge') && ruesteAus(g, 'klinge'));
  const v = fuehrung('klinge', knauf.danach);
  assert.deepEqual(s.schlag, v.waffe.schlag);
  assert.deepEqual(naechsterSchlag(s, 'schwer').schlag, v.waffe.schwer);
  s.rennt = true;
  assert.deepEqual(naechsterSchlag(s, 'leicht').schlag, v.waffe.lauf);
  s.komboOffen = 1;
  assert.deepEqual(naechsterSchlag(s, 'leicht').schlag, v.waffe.leicht[1]);
  assert.equal(g.schlag, WAFFEN.klinge.schlag);
  nahe(g.schlag.reichweite - s.schlag.reichweite, 0.15);
  s.phase = 'vorlauf';
  drehe(s, Math.PI / 2, ZIELEN.drehrate, 0.1);
  nahe(s.blick, s.schlag.nachdrehen * 0.1);
});

test('Material statt Heilmittel, drei Schritte, leichtere Einsätze bleiben verfügbar', () => {
  const hart = verhaerteteIn('oental').slice(0, 3);
  const beute = materialVonGetoeteten(hart.map(v => ({ art: 'getoetet', gegnerId: v.id })));
  assert.deepEqual(beute, { haertling: 3 });
  let stufen: WaffenStufen = { ...leer, funke: 'wasser' };
  let beutel: Record<string, number> = { chitinspan: 44, federstahl: 7, ...beute, harzverband: 6, herzfunke: 3 };
  for (const aktiv of [1, 2, 3, 0, 2, 3]) {
    const optionen = arbeiten(stufen, 'klinge');
    const ziel = optionen.find(a => a.stufe === aktiv)!.danach;
    assert(!optionen.some(a => a.stufe > 3));
    if (aktiv === 1) assert.equal(schmiedeUm(stufen, { harzverband: 6, herzfunke: 3 }, 'klinge', ziel, []), null);
    const neu = schmiedeUm(stufen, beutel, 'klinge', ziel, [])!;
    stufen = neu.waffenStufen;
    beutel = neu.beutel;
    assert.equal(kampfbau(stufen).klinge, aktiv);
    assert.equal(stufen.klinge, 0);
    assert.equal(stufen.funke, 'wasser');
  }
  assert.deepEqual(beutel, { chitinspan: 0, federstahl: 0, haertling: 0, harzverband: 6, herzfunke: 3 });
  const alt = werkstueck({ ...leer, axt: 2 }, 'axt');
  assert.equal(alt.aktiv, 2);
  assert(!Werkstattstand.safeParse({ axt: { ...alt, aktiv: 3 } }).success);
  assert(!Waffenbaukasten.safeParse({ ...k, werkstatt: { ...k.werkstatt, stufen: k.werkstatt.stufen.slice(1) } }).success);
});

test('Punktmasse am Spaltkopf, Haltemoment und Impuls. D177 und D407 gehen nicht noch einmal ein', () => {
  const alt = werkstueck(leer, 'axt'), neu: Werkstueck = { ...alt, aktiv: 3, bezahlt: 3 };
  const a = fuehrung('axt', alt), b = fuehrung('axt', neu);
  nahe(b.masse, 2.25);
  nahe(b.schwerpunkt, (1.55 * 0.65 + 0.7 * 0.28) / 2.25);
  nahe(b.traegheit - a.traegheit, 0.15 * 0.65 ** 2);
  nahe(b.moment, 2.25 * 9.81 * (0.30 + b.schwerpunkt));
  nahe(b.bewegung.impuls, b.traegheit * b.bewegung.tempo / 0.65);
  nahe(b.waffe.schlag.schaden, 36 * b.bewegung.zeit / a.bewegung.zeit * 60 / 46);
  const kopie = structuredClone(k);
  kopie.familien.axt.kopf[0].ausgleich = 1.3;
  kopie.material[3].guete = 1.5;
  assert.deepEqual(fuehrung('axt', neu, kopie), b);
});

test('Das Ortsfenster nennt Einsatz, Materialmangel und Vergleich vor der Bestätigung', () => {
  const leererKnopf = () => {};
  const fenster = (n: number, klinge = 0) => renderToStaticMarkup(createElement(Ortsfenster, {
    ort: ORTE.get('dorf-schmied')!, auftraege: [], onRasten: leererKnopf, onAnnehmen: leererKnopf,
    onAbholen: leererKnopf, onSchliessen: leererKnopf, onUmbau: leererKnopf,
    beutel: { chitinspan: n }, waffenStufen: { ...leer, klinge }, fehlt: fehlendeWaffen(LEERER_STAND),
  }));
  const knapp = fenster(7);
  const fund = k.werkstatt.fundhinweis;
  for (const text of ['Vorher', 'Nachher', 'Schiene und Schliff', 'Material fehlt', 'Chitinspan ×8', 'Beutel 7',
    fund.chitinspan, '„' + k.werkstatt.einsatzrat.schneide + '“']) {
    assert(knapp.includes(text), text);
  }
  assert(!knapp.includes('Harz und Funken') && !knapp.includes('>Axt<'));
  assert.match(knapp, /aria-pressed="true"[^>]*><span>Schiene und Schliff<\/span>/, 'Der nächste Schliff ist vorgewählt');
  assert.match(fenster(8), />Umbauen<\/button>/);
  assert(!fenster(8).includes(fund.chitinspan));
  assert(fenster(14, 1).includes(fund.federstahl));
  assert(fenster(22, 2).includes(fund.haertling));
  assert(!knapp.includes(fund.federstahl) && !knapp.includes(fund.haertling));
  const tabelle = knapp.match(/<tbody>(.*?)<\/tbody>/s)![1];
  assert.equal(tabelle.match(/<tr>/g)?.length, 3);
  assert.equal(tabelle.match(/<td aria-hidden="true"/g)?.length, 3);
  assert.deepEqual(tabelle.replace(/<[^>]+>/g, ' ').trim().split(/\s+/),
    ['Schaden', '22', '24', 'Wucht', '34', '35', 'Gewicht', '1100', 'g', '1135', 'g']);
  const ziel = arbeiten(leer, 'klinge').find(a => a.stufe === 1)!;
  nahe(fuehrung('klinge', ziel.danach).waffe.schlag.schaden, 24.044109230596245);
  for (const html of [knapp, fenster(8), fenster(14, 1), fenster(22, 2)]) {
    assert.doesNotMatch(html, /µm|N·m|rad\/s|kg·m²|24,044/);
    for (const [knopf] of html.matchAll(/<button[^>]*>.*?<\/button>/gs)) assert(!knopf.includes('·'));
  }
});

test('Jeder Umbau zeigt nur geänderte ganze Werte, höchstens fünf, und genau einen Rat', () => {
  const namen = ['Schaden', 'Wucht', 'Tempo', 'Reichweite', 'Gewicht'];
  const grund = werkstueck(leer, 'klinge');
  const kurz = werkvergleich('klinge', grund, { ...grund, kopf: 'kurz' });
  assert.deepEqual(kurz.map(z => z.name), namen);
  assert.deepEqual(kurz.map(z => z.vorher), [22, 34, Math.round(60 / (0.18 + 0.12 + 0.32)), 240, 1100]);
  assert.deepEqual(kurz.map(z => z.nachher), [21, 23, 99, 225, 950]);
  for (const art of FAMILIEN) {
    const f = k.familien[art];
    for (const kopf of f.kopf) for (const schaft of f.schaft) for (const aktiv of k.werkstatt.stufen.keys()) {
      if (kopf.brauchtPose || schaft.brauchtPose) continue;
      const jetzt = { kopf: kopf.id, schaft: schaft.id, aktiv, bezahlt: 3 };
      assert.deepEqual(werkvergleich(art, jetzt, jetzt), []);
      for (const a of arbeiten({ ...leer, werkstatt: { [art]: jetzt } }, art)) {
        const zeilen = werkvergleich(art, jetzt, a.danach);
        assert(zeilen.length > 0 && zeilen.length <= 5);
        assert.deepEqual(zeilen.map(z => z.name), namen.filter(n => zeilen.some(z => z.name === n)));
        assert(zeilen.every(z => z.vorher !== z.nachher && Number.isInteger(z.vorher) && Number.isInteger(z.nachher)));
        assert.match(a.text, /^[^.!?]+\.$/);
        assert(!a.name.includes('·'));
        for (const id of Object.keys(a.preis)) assert(Object.hasOwn(k.werkstatt.fundhinweis, id));
      }
    }
  }
});
