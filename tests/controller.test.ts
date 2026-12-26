/** D1511/D1513: vom Standardpad durch den echten Poller bis zur Steuerung und den Kampfregeln. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { geraet, probe } from './standardpad.js';
import type { Eingabe } from '../src/spieler/steuerung.js';
import type { Kampfwelt } from '../src/kampf/echtzeit.js';
import geraete from '../content/geraete.json';

Object.assign(globalThis, { location: { search: '?controller=1&schleichen=1&reitprobe=1&geraete=1' } });
const { benutzeSteuerung, bindeReitprobe } = await import('../src/spieler/steuerung.js');
const { einstellungen } = await import('../src/spiel/einstellungen.js');
const { bindeEingabeart, eingabeart, kampfhinweis, markenhinweis } = await import('../src/ui/eingabeart.js');
const { aktionenVon, aktiv, kollisionen, standardKarte, umgeschaltet } = await import('../src/spieler/eingabe.js');
const { padAchsen } = await import('../src/spieler/gamepad.js');
const { MenueSchalter } = await import('../src/ui/menueSchalter.js');
const { bindePadListe } = await import('../src/ui/padListe.js');
const { neueKampfabsicht, kampfdruck, zielEingabe } = await import('../src/kampf/kampfeingabe.js');
const { neuerKaempfer, SPIELERIN, FUCHS, neueMarke, neueFlasche, WAFFEN, puffere, verarbeitePuffer, ruesteAus,
  setzeBlockAn, loeseBlock, setzeTrinkenAn, setzeGeraetAn } = await import('../src/kampf/echtzeit.js');
const { drueckeReinigen, rolleImGriff } = await import('../src/kampf/markengriff.js');
const { naechsteWaffe, rollrichtung } = await import('../src/kampf/freieaktionen.js');
const { Geraete } = await import('../src/data/schema.js');
const { BEWEGUNG, GEHEN, RENNEN, lenkeSprint, SCHWERKRAFT } = await import('../src/spieler/tempo.js');
const { neuerBlick, neigeBlick } = await import('../src/spieler/blickneigung.js');
const { duckanteil } = await import('../src/spiel/schleichen.js');
const { neuerTauchgang, tauchgangSchritt, schwimmtempo } = await import('../src/spieler/tauchen.js');
const { tauchhinweis } = await import('../src/ui/Tauchanzeige.js');
const { besteReittier, REITEN_GEHEN, REITEN_RENNEN } = await import('../src/spiel/reiten.js');
const { koerperFolge, fallschaden } = await import('../src/spieler/bewegung.js');
const { sturz, ausStand, VOLL } = await import('../src/kampf/lebensvorrat.js');
const { spielstartAdresse } = await import('../src/spieler/controller.js');
const { startSuche, verlaufFuerAnkunft } = await import('../src/spiel/wiederaufnahme.js');
const { lehrbeginn } = await import('../src/spiel/lehrstrecke.js');

function kampf(): Kampfwelt {
  return {
    spielerin: neuerKaempfer('ich', SPIELERIN, 0, 0),
    gegner: [neuerKaempfer('vorn', FUCHS, 0, -1.5), neuerKaempfer('rechts', FUCHS, 2, -2)],
    friedlich: true, ziel: null, marke: neueMarke(), flasche: neueFlasche(1, .5),
  };
}

test('Standardpad in der Welt und im Echtzeitkampf', async t => {
  const ui = await probe(t, undefined, true);
  t.after(bindeEingabeart(ui.fenster));
  const menue = new MenueSchalter();
  let pausiert = false, imKampf = false, sattel = false;
  const pausen: boolean[] = [];
  t.after(menue.binde(ui.fenster, { frei: () => true, setzeOffen(an) {
    pausen.push(an);
    pausiert = an;
    menue.nachCommit(an);
  } }));
  t.after(bindeReitprobe(ui.fenster, () => !imKampf && !pausiert, () => { sattel = !sattel; }));
  let e!: Eingabe;
  function Spieler() {
    e = benutzeSteuerung(ui.anker as unknown as HTMLElement).current;
    return null;
  }
  await act(() => ui.root.render(createElement(Spieler)));
  const gehalten = new Set<string>(), aktionen: string[] = [];
  const a = neueKampfabsicht();
  const leere = () => Object.assign(a, neueKampfabsicht());
  ui.fenster.addEventListener('keydown', ev => {
    if (pausiert) return;
    const { code } = ev as KeyboardEvent;
    gehalten.add(code);
    aktionen.push(...aktionenVon(code));
    kampfdruck(a, code, !imKampf, true);
  });
  ui.fenster.addEventListener('keyup', ev => gehalten.delete((ev as KeyboardEvent).code));
  const achsen = async (x = 0, y = 0, rechts = 0, unten = 0) => {
    ui.erstes.axes = [x, y, rechts, unten];
    await ui.bild();
  };
  await t.test('Totzone radial, beide Sticks getrennt, Kamera und Belegung', async () => {
    assert.deepEqual(kollisionen(standardKarte()).filter(k => k.taste.startsWith('Pad:')), []);
    await achsen(.09, -.12, .15);
    assert.deepEqual([e.vor, e.seit, e.drehRate, e.neigRate], [0, 0, 0, 0]);
    await achsen(0, -.575, 0, -1);
    assert.equal(eingabeart(), 'pad', 'Schon der Stick wechselt die Hinweise');
    assert.ok(Math.abs(e.vor * GEHEN - GEHEN / 2) < 1e-10);
    const blick = neuerBlick(), vorher = blick.winkel;
    neigeBlick(blick, e, .1, true);
    assert.ok(Math.abs(blick.winkel - vorher - .11) < 1e-10, '1,1 rad/s für 0,1 s');
    await achsen(0, -1);
    assert.equal(e.vor, 1, 'Rechter Stick losgelassen');
    await achsen(1, -1, 1);
    assert.ok(Math.abs(Math.hypot(e.vor, e.seit) - 1) < 1e-10);
    await achsen(0, 0, 1);
    assert.equal(e.drehRate, -2.4, 'Linker Stick losgelassen');
    einstellungen().setze('gamepad-totzone-rechts', 30);
    await achsen(.2, 0, .2);
    assert.ok(e.seit > 0 && !e.drehRate);
    await achsen();
    await ui.druck(14); await ui.druck(15); await ui.druck(11);
    assert.deepEqual(aktionen.slice(-3), ['umschau', 'ansicht', 'zielen']);
    assert.equal(a.zielen, false, 'R3 zentriert in der Welt');
    await ui.druck(0); assert.ok(e.springen); e.springen = false;
  });

  await t.test('Sprint, Schleichen, Schwimmen, Tauchen, Aufsitzen und Absitzen', async () => {
    await achsen(0, -1);
    await ui.pad([10]);
    assert.ok(e.rennen && e.renntaste);
    const lauf = { x: 0, z: 0 };
    lenkeSprint(lauf, 0, -e.vor * RENNEN, .1, false);
    assert.equal(-lauf.z, BEWEGUNG.laufen.sprintAntritt * .1, 'Δv = a · Δt in m/s');
    await ui.pad([8]);
    assert.equal(duckanteil(0, !!e.ducken, BEWEGUNG.schleichen.duckenS), 1);
    await ui.pad([]);
    assert.ok(!e.ducken && !e.rennen);
    const lot = { schwimmY: 0, sohle: -5 };
    assert.equal(e.vor * schwimmtempo(true, 1.6, true), BEWEGUNG.tauchen.tempo);
    const oben = tauchgangSchritt(neuerTauchgang(), 0, .1, lot, e.renntaste);
    await ui.pad([1]); await ui.bild(310);
    const tief = tauchgangSchritt(oben.gang, 0, .1, lot, e.renntaste);
    assert.equal(tief.gang.modus, 'taucht');
    assert.equal(tief.y, -.1 * (BEWEGUNG.tauchen.tempo / BEWEGUNG.tauchen.zeitfaktor));
    assert.doesNotMatch(tauchhinweis('oberflaeche', 100), /Umschalt/);
    await ui.pad([]);
    assert.equal(tauchgangSchritt(tief.gang, tief.y, .1, lot, e.renntaste).gang.modus, 'oberflaeche');
    assert.equal(a.rolle, false, 'B halten rollt nicht');
    await ui.pad([1]); await ui.pad([], 310);
    assert.ok(!a.rolle && !e.rennen, 'Auch bei einer Abfragelücke löst langes B keine Rolle aus');
    const team = [{ platz: 0, kreatur: 'keiler', name: 'Keiler', basisRig: 'quadruped', mutation: 1 }];
    assert.equal(besteReittier(team, false), null);
    assert.equal(besteReittier(team), team[0], 'Nur die alte Reitprobe');
    await ui.druck(13); assert.ok(sattel);
    const tempo = () => e.vor * (e.rennen ? REITEN_RENNEN : REITEN_GEHEN);
    assert.equal(tempo(), BEWEGUNG.reiten.gehen);
    await ui.pad([10]); assert.equal(tempo(), BEWEGUNG.reiten.rennen);
    await ui.druck(13); assert.ok(!sattel);
    await achsen();
  });

  imKampf = true;
  await t.test('Hieb, schwerer Schlag, Laufangriff, Waffenfolge und Rolle', async () => {
    for (const [knopf, lauf, schlag] of [[5, false, WAFFEN.klinge.leicht[0]], [7, false, WAFFEN.klinge.schwer],
      [5, true, WAFFEN.klinge.lauf]] as const) {
      leere();
      await achsen(0, -1);
      await ui.pad(lauf ? [knopf, 10] : [knopf]);
      const s = kampf().spielerin;
      s.rennt = e.rennen && !!e.vor;
      assert.ok(a.schlag);
      puffere(s, a.schlag); assert.ok(verarbeitePuffer(s));
      assert.equal(s.schlag, schlag);
      await ui.pad([]);
    }
    const s = kampf().spielerin;
    for (const art of ['axt', 'speer', 'klinge']) {
      leere(); await ui.druck(3); assert.equal(a.waffe, 'tausch');
      assert.ok(ruesteAus(s, naechsteWaffe(s.waffe ?? 'klinge')));
      assert.equal(s.waffe, art);
    }
    await ui.druck(1); assert.ok(a.rolle && !e.rennen);
    const w = kampf();
    rolleImGriff(w, ...rollrichtung(0, e.vor, e.seit));
    assert.ok(verarbeitePuffer(w.spielerin));
    assert.equal(w.spielerin.phase, 'rolle');
    await achsen();
    await ui.druck(13); assert.ok(!sattel, 'Im Kampf bleibt der Sattel gesperrt');
  });

  await t.test('Ziel erfassen, wechseln, blocken, vier Linien und lösen', async () => {
    const w = kampf(), s = w.spielerin;
    leere(); await ui.druck(11); assert.ok(a.zielen);
    assert.equal(zielEingabe(w, a), false);
    assert.equal(w.ziel, 'vorn');
    for (const richtung of [1, -1] as const) {
      leere(); await achsen(0, 0, richtung);
      assert.equal(a.wechsel, richtung);
      zielEingabe(w, a);
      assert.equal(a.wechsel, 0);
      assert.equal(w.ziel, richtung === 1 ? 'rechts' : 'vorn');
      leere(); await ui.bild(); assert.equal(a.wechsel, 0);
      await achsen();
    }
    await ui.pad([4]);
    assert.ok(aktiv('block', gehalten) && setzeBlockAn(s));
    for (const [x, y, linie] of [[1, 0, 'rechts'], [0, 1, 'unten'], [-1, 0, 'links'], [0, -1, 'oben']] as const) {
      leere(); await achsen(0, 0, x, y);
      assert.equal(a.linie, linie); assert.equal(a.wechsel, 0);
      assert.ok(!e.drehRate && !e.neigRate);
    }
    await ui.pad([]); assert.ok(!aktiv('block', gehalten)); loeseBlock(s);
    assert.ok(!e.neigRate, 'Nach dem Block erst in die Ruhe');
    await achsen(); leere(); await ui.druck(11); assert.ok(a.zielen && w.ziel);
    assert.ok(zielEingabe(w, a));
    assert.equal(w.ziel, null);
    assert.equal(a.zielen, false);
  });

  await t.test('Markengriff, Sud und Gerät, Padtexte', async () => {
    const w = kampf(), fuchs = w.gegner[0];
    fuchs.phase = 'betaeubt'; fuchs.betaeubtFuer = 1; fuchs.leben = 1;
    leere(); await ui.druck(2); assert.ok(a.reinigen);
    assert.equal(drueckeReinigen(w), 'begonnen');
    const trinkt = kampf(); trinkt.spielerin.leben--;
    await ui.druck(12); assert.ok(a.trinken);
    assert.equal(setzeTrinkenAn(trinkt), 'begonnen');
    const g = Geraete.parse(geraete).find(g => g.id === 'abflammgeraet')!;
    const werk = kampf();
    werk.geraet = { geraet: g, aufsatz: g.aufsaetze.find(a => a.id === 'breitbrenner')!, fuellung: g.betriebsstoff.jeFuellung, vorrat: 2 };
    await ui.druck(6); assert.ok(a.geraet); assert.equal(setzeGeraetAn(werk), 'begonnen');
    assert.match(markenhinweis('greifbar', eingabeart()), /X/);
    assert.doesNotMatch(kampfhinweis(eingabeart()), /Shift|RMT|Pfeile|\b[JKILUFR]\b/);
  });

  await t.test('Trennen im Kampf, gleicher Anschluss, keine automatische Fortsetzung', async () => {
    leere();
    einstellungen().setze('blocken-modus', 'umschalten');
    await ui.pad([4, 1, 10]); assert.ok(umgeschaltet.blocken && e.rennen);
    ui.trenne();
    assert.ok(pausiert && !e.rennen && !umgeschaltet.blocken);
    const neu = geraet(0); neu.axes = [0, -1, 1, 0];
    ui.verbinde(neu, [0, 5, 9]);
    await ui.bild(); await ui.bild();
    assert.deepEqual(pausen, [true]);
    assert.ok(!e.springen && !a.rolle && !a.schlag && !a.wechsel);
    assert.ok(!padAchsen().ly && !padAchsen().rx);
    await ui.pad([]); await ui.druck(9);
    assert.deepEqual(pausen, [true, false]);
    assert.ok(!e.vor && !e.drehRate);
    neu.axes.fill(0); await ui.bild(); neu.axes[1] = -1;
    await ui.druck(5);
    assert.equal(a.schlag, 'leicht'); assert.equal(e.vor, 1);
    leere(); await ui.pad([0, 5, 9]);
    assert.ok(pausiert && !a.schlag && !e.springen, 'Start hat Vorrang');
    await ui.pad([]); await ui.druck(9);
    assert.ok(!pausiert);
  });

  await t.test('Tod, neuer Start, Bedienung nach dem Aufwachen und Rückweg aus der Galerie', async () => {
    const v = Math.sqrt(2 * SCHWERKRAFT * BEWEGUNG.fall.toedlichAb);
    const rest = sturz(VOLL, fallschaden(v));
    assert.equal(koerperFolge(rest, 'welt'), 'niederlage');
    assert.equal(koerperFolge(rest, null), 'aufwachen');
    assert.equal(ausStand(rest), VOLL);
    const pfad = spielstartAdresse('?controller=1&aktionsblick=1&reise=alt&kampf=1');
    assert.equal(pfad, '/?controller=1&aktionsblick=1');
    const start = new URL(pfad, 'https://spiel.invalid');
    assert.ok(lehrbeginn('oental', start, true));
    assert.equal(startSuche(start, null), start.search);
    const ziel = new URL(pfad + '&region=fahlmoos', start);
    assert.equal(startSuche(ziel, verlaufFuerAnkunft(ziel, null)), start.search);
    imKampf = false;
    await ui.druck(0); assert.ok(e.springen); e.springen = false;
    const liste = ui.anker.appendChild(ui.dokument.createElement('div'));
    const erster = liste.appendChild(ui.dokument.createElement('button'));
    const letzter = liste.appendChild(ui.dokument.createElement('button'));
    letzter.setAttribute('data-zurueck', '');
    let klicks = 0;
    t.mock.method(letzter, 'click', () => { klicks++; });
    t.after(bindePadListe(ui.fenster, liste as unknown as HTMLElement));
    assert.equal(ui.dokument.activeElement, erster);
    await ui.druck(13); assert.equal(ui.dokument.activeElement, letzter);
    await ui.druck(0); await ui.druck(1);
    assert.ok(!e.springen && !sattel && !a.rolle);
    assert.equal(klicks, 2);
  });
});
