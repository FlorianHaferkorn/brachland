import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moorEtappen, liesMoorHUD, spieleMolch, pruefeMolchReinigung } from '../tools/mess/moorbegegnung.mjs';
import { ladeMoorweg, ladeMoorroute } from '../tools/mess/moorweg-probe.js';
import { aktionenVon } from '../src/spieler/eingabe.js';
import {
  blickAuf, drehe, loeseBlock, neueMarke, PARADE, puffere, ruesteAus, setzeBlockAn, simuliere, ZIELEN,
} from '../src/kampf/echtzeit.js';
import { baueKampfwelt } from '../src/kampf/gegnerregister.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { drueckeReinigen, reinigenLage } from '../src/kampf/markengriff.js';
import { lage, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { vermerkeBegegnung } from '../src/spiel/reviere.js';
import { LEERER_STAND, ergaenzeStand } from '../src/spiel/spielstand.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';

const route = ladeMoorroute();
const auftrag = JSON.parse(readFileSync(new URL('../content/auftraege/ein-gelege-ohne-fahl.json', import.meta.url), 'utf8'));
const grundstand = { ...LEERER_STAND, region: 'fahlmoos',
  auftraege: { 'die-karte-hinter-glas': 'abgeholt', [auftrag.id]: 'angenommen' } };

async function echterMolch(welt, halt, stand, abtastung = 16) {
  const wild = welt.molche.find(m => m.id === halt.id);
  assert(wild, halt.id);
  const anfang = route.punkte[halt.bis];
  const [x, z] = wild.punkt;
  const [fx, fz] = anfang;
  assert(Math.hypot(fx - x, fz - z) <= 4.5);
  const w = baueKampfwelt(fx, fz, blickAuf(fx, fz, x, z), ['myzelmolch'], false, [x, z]);
  w.richtung = true;
  w.marke = neueMarke();
  w.marke.ladung = stand.marke.ladung;
  const s = w.spielerin, tier = w.gegner[0];
  const tasten = new Set();
  const gedrueckt = new Set();
  let zeit = 0, abgang = null;
  let paraden = 0, schaden = 0, vorReinigung = null;
  assert(aktionenVon('ArrowDown').includes('linie_unten'));
  assert(aktionenVon('KeyL').includes('zielen'));
  assert(aktionenVon('Digit1').includes('waffe_klinge'));
  s.linie = 'unten';
  ruesteAus(s, 'klinge');
  w.ziel = tier.id;
  const gespielt = await spieleMolch({
    lies() {
      if (abgang !== null && zeit - abgang > 1500) return null;
      const lage = reinigenLage(w);
      return {
        ich: s.phase, eigeneKP: Math.round(s.leben), tier: tier.phase,
        angriffsname: ['vorlauf', 'aktiv'].includes(tier.phase) ? tier.schlag.name : undefined,
        distanz: Number(Math.hypot(tier.x - s.x, tier.z - s.z).toFixed(1)),
        zielLeben: Number((tier.leben / tier.werte.lebenMax * 100).toFixed(1)),
        greifbar: lage.stufe === 'greifbar', kanal: lage.stufe === 'kanal',
        parierfenster: tier.phase === 'vorlauf' && tier.schlag.vorlauf - tier.zeit <= PARADE,
        reinmeldung: abgang !== null,
      };
    },
    druecke(taste) {
      const [aktion] = aktionenVon('Key' + taste.toUpperCase());
      if (aktion === 'angriff_leicht') puffere(s, 'leicht');
      else if (aktion === 'reinigen') assert.equal(drueckeReinigen(w), 'begonnen');
      else throw Error('Unerwartete Aktion: ' + aktion);
    },
    halte(taste, aktiv) {
      assert(aktionenVon('Key' + taste.toUpperCase()).includes('block'));
      if (aktiv) { tasten.add(taste); gedrueckt.add(taste); }
      else tasten.delete(taste);
    },
    warte(ms) {
      const dt = Math.max(abtastung, ms) / 1000;
      zeit += dt * 1000;
      s.y = welt.hoehe([s.x, s.z]);
      tier.y = welt.hoehe([tier.x, tier.z]);
      drehe(s, blickAuf(s.x, s.z, tier.x, tier.z), ZIELEN.drehrate, dt);
      if (tasten.has('u') && s.phase !== 'block') setzeBlockAn(s);
      if (!tasten.has('u')) loeseBlock(s);
      for (const treffer of simuliere(w, dt, (x, z) => welt.kollision.schiebeRaus(x, z))) {
        if (treffer.pariert) paraden++;
        if (treffer.auf === tier.id) schaden += treffer.schaden;
      }
      for (const e of w.marke.ereignisse.splice(0)) {
        if (e.art === 'gereinigt') { abgang = zeit; vorReinigung = tier.leben; }
      }
    },
    uhr: () => zeit,
  });
  const bericht = kampfbericht(w, ['myzelmolch']);
  assert(bericht.sieg && vorReinigung > 0 && schaden > 0);
  assert(gedrueckt.has('u') && paraden > 0);
  assert.equal(tasten.size, 0);
  assert.deepEqual(bericht.gegner.map(g => [g.kreatur, g.ausgang]), [['myzelmolch', 'gereinigt']]);
  assert(gespielt.zuege.filter(e => e.taste === 'f').length >= 3);
  const folgen = folgenDerBegegnung(stand, bericht, {
    begegnung: halt.id, vorkommen: halt.id, region: stand.region, zeit: Math.round(1000 + zeit),
  });
  const gesichert = oeffne(JSON.parse(JSON.stringify(verpacke(folgen.ereignisse.reduce(vermerkeBegegnung, folgen.stand)))), ergaenzeStand);
  assert.equal(gesichert.art, 'ok');
  const neu = gesichert.huelle.spiel;
  return { neu, report: pruefeMolchReinigung(stand, neu, halt.id), paraden, vorReinigung, schaden,
    zuege: gespielt.zuege.map(({ taste }) => taste).join('') };
}

test('Beide realen Vorkommen regulär niederringen und lebend mit Markenkanälen reinigen', async t => {
  const welt = await ladeMoorweg();
  try {
    let stand = grundstand;
    for (const [i, halt] of route.abschnitte.filter(a => a.art === 'molch').entries()) {
      const aus = await echterMolch(welt, halt, stand, i ? 34 : 16);
      stand = aus.neu;
      t.diagnostic(JSON.stringify({ report: aus.report, paraden: aus.paraden, leben: aus.vorReinigung, zuege: aus.zuege }));
      assert.equal(werteZiel(auftrag.ziel, stand).ist, i + 1);
    }
    assert.equal(lage(auftrag, stand.auftraege, stand), 'erfuellt');
    assert.equal(stand.beutel['eiprobe-rein'], undefined);
    const langsamerTakt = await echterMolch(welt, route.abschnitte.find(a => a.art === 'molch'), grundstand, 72);
    assert.equal(langsamerTakt.report.art, 'gereinigt');
    t.diagnostic(JSON.stringify({ abtastungMs: 72, paraden: langsamerTakt.paraden,
      leben: langsamerTakt.vorReinigung, zuege: langsamerTakt.zuege }));
  } finally { welt.entsorge(); }
});

test('Etappenbindung verlangt genau die beiden vorgesehenen individuellen Ziele', () => {
  const halte = Object.fromEntries(route.abschnitte.map(a => [a.bis, a]));
  const etappen = moorEtappen({ punkte: route.punkte, halte });
  assert.deepEqual(etappen.map(e => e.von), [0, 32, 39, 54, 63]);
  const falsch = { ...halte, 39: { ...halte[39], id: halte[54].id } };
  assert.throws(() => moorEtappen({ punkte: route.punkte, halte: falsch }));
});

test('Der Beleg verwirft altes Ergebnis, gefangen, getötet und falsche Reviermeldung', () => {
  const id = 'myzelmolch:110:242', anderer = 'myzelmolch:151:252';
  const gültig = { ...grundstand, gereinigt: [id], marke: { ladung: grundstand.marke.ladung - 1 },
    begegnungen: [{ gegnerId: id, art: 'gereinigt', region: 'fahlmoos', x: 1, z: 2, zeit: 10 }] };
  assert.equal(pruefeMolchReinigung(grundstand, gültig, id).art, 'gereinigt');
  assert.throws(() => pruefeMolchReinigung(gültig, gültig, id), /unverbraucht/);
  assert.throws(() => pruefeMolchReinigung(grundstand, { ...gültig, besiegt: [id] }, id), /tödlichen/);
  assert.throws(() => pruefeMolchReinigung(grundstand, { ...gültig, gefangen: [id] }, id), /Fang/);
  assert.throws(() => pruefeMolchReinigung(grundstand, { ...gültig, gereinigt: [anderer] }, id), /Genau dieser/);
  assert.throws(() => pruefeMolchReinigung(grundstand, { ...gültig, begegnungen: [] }, id), /Reviermeldung/);
});

test('Das sichtbare Einzelgegner-HUD projiziert Wundschwelle, Parierfenster und Grifffreigabe', () => {
  const oben = { style: { opacity: '1' }, firstElementChild: { firstElementChild: { style: { width: '31.6%' } } } };
  const unten = { style: { backgroundColor: 'rgb(224, 176, 80)' }, parentElement: { parentElement: oben } };
  const hud = { dataset: { ich: 'bereit 83', gegner: '*vorlauf:Schnappen@1.8' },
    querySelector: () => unten, querySelectorAll: () => [{ childElementCount: 0, textContent: 'F — greifen' }] };
  const alt = globalThis.document;
  try {
    globalThis.document = { querySelector: () => hud };
    assert.deepEqual(liesMoorHUD(), { ich: 'bereit', eigeneKP: 83, tier: 'vorlauf', angriffsname: 'Schnappen',
      distanz: 1.8, zielLeben: 31.6, greifbar: true, kanal: false, parierfenster: true, reinmeldung: false });
    hud.dataset.gegner += ' bereit@4.1';
    assert(liesMoorHUD().mehrdeutig);
  } finally {
    if (alt) globalThis.document = alt;
    else delete globalThis.document;
  }
});

test('Ein vor dem Halt sichtbarer Kampf unterbricht den echten Wegläufer und lässt W los', async () => {
  const { setImmediate: naechsterTakt } = await import('node:timers/promises');
  const { fahreSpielweg } = await import('../tools/mess/spielweg.mjs');
  const { fahreBisMoorKampf } = await import('../tools/mess/moorbegegnung.mjs');
  let zeitMs = 0, z = 0, vorwaerts = false, kampf = false;
  const ergebnis = await fahreBisMoorKampf({
    sichtbar: () => kampf,
    warte: () => naechsterTakt(),
    laufe: signal => fahreSpielweg({
      lies: () => ({ x: 0, z, zeitMs }),
      vorwaerts: aktiv => { vorwaerts = aktiv; },
      drehen: () => { throw Error('Geradeaus erwartet'); },
      warten: async ms => {
        zeitMs += ms;
        if (vorwaerts) z -= .18;
        if (z <= -3) kampf = true;
        await naechsterTakt();
      },
    }, { blick: 0, punkte: [[0, 0], [0, -9]] }, { signal }),
  });
  assert.equal(ergebnis.kampf, true);
  assert.equal(ergebnis.bericht.fehler.art, 'abgebrochen');
  assert.equal(vorwaerts, false);
  assert.equal(ergebnis.bericht.wegpunkte.length, 0, 'Der geplante Halt wurde tatsächlich noch nicht erreicht');
});

test('Verschwundener HUD oder gefallene Figur liefern keinen Reinigungsabschluss', async () => {
  const steuerung = { lies: () => null, druecke: () => assert.fail('unerwartete Eingabe'),
    halte: () => assert.fail('unerwarteter Block'), warte: () => {}, uhr: () => 10 };
  await assert.rejects(() => spieleMolch(steuerung), /ohne sichtbare Reinigung/);
  await assert.rejects(() => spieleMolch({ ...steuerung, lies: () => ({ ich: 'gefallen', eigeneKP: 0 }) }), /Niederlage/);
});
