/**
 * D1802: Regenten, Verhärtete und Tiere der Befallstufe 3 lassen sich nur noch erlösen. Dieser Prozess läuft mit
 * `?erloesen=1`; die Vorgabe prüfen die Aufrufe mit `an = false` und `erloesen-saetze.test.ts` in einem eigenen.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { GegnerArt } from '../src/kampf/gegnerregister.js';
import type { Spielstand } from '../src/spiel/spielstand.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?erloesen=1') });
const { REINIGEN, SCHRITT, neueMarke, simuliere } = await import('../src/kampf/echtzeit.js');
const { baueKampfwelt } = await import('../src/kampf/gegnerregister.js');
const { gehtAb, geflechtGeloest, kampfbericht } = await import('../src/kampf/kampfende.js');
const { drueckeReinigen } = await import('../src/kampf/markengriff.js');
const { werteZiel, zielText } = await import('../src/spiel/auftraege.js');
const { auftragstatenAus } = await import('../src/spiel/auftragstaten.js');
const { folgenDerBegegnung } = await import('../src/spiel/begegnungen.js');
const { falle, vomTraeger } = await import('../src/spiel/buendel.js');
const { bossteile } = await import('../src/spiel/dauersude.js');
const { ERLOESEN, ERLOESEN_AN, bucheErloesung, nurErloesbar } = await import('../src/spiel/erloesung.js');
const { regentAbgeschlossen, regentenfortschritt, regentenlage } = await import('../src/spiel/heilung.js');
const { reinigeKleintier } = await import('../src/spiel/kleintiere.js');
const { laeuterung } = await import('../src/spiel/marke.js');
const { vermerkeBegegnung } = await import('../src/spiel/reviere.js');
const { exportiere, importiere } = await import('../src/spiel/speicherformat.js');
const { LEERER_STAND, ergaenzeStand } = await import('../src/spiel/spielstand.js');
const { verhaerte, verhaerteterZu } = await import('../src/spiel/verhaertete.js');
const { eingriffe } = await import('../src/spiel/wanderfiguren.js');
const { zaehleTaten } = await import('../src/bewohner/gedaechtnis.js');
const { regentenAktionen } = await import('../src/ui/regentenEingabe.js');

const HART = 'verhaertet:jagdhuette';
const rahmen = (id: string) => ({ begegnung: id, vorkommen: id, region: 'oental', zeit: 5 });
const stand = (neu: Partial<Spielstand> = {}): Spielstand => ({ ...structuredClone(LEERER_STAND), region: 'oental', ...neu });
function lade(s: Spielstand): Spielstand {
  const r = importiere(exportiere(s).text, ergaenzeStand);
  assert(r.ok, r.ok ? '' : r.grund);
  return r.stand;
}

test('Der Schalter ist in diesem Prozess an, ohne ihn gilt die Regel nie', () => {
  assert.equal(ERLOESEN_AN, true);
  for (const id of [HART, 'wurzelkeiler:1:2']) for (const mutation of [0, 1, 2]) assert.equal(nurErloesbar({ id, mutation }, true, false), false);
});

test('Stufe 1 und 2 rettet die Marke, Stufe 3 und Verhärtete erlöst sie; Reine und Zuchtlinien nie', () => {
  const tier = (mutation: number) => nurErloesbar({ id: 'wurzelkeiler:1:2', mutation }, true);
  assert.deepEqual([0, 1, 2].map(tier), [false, false, true]);
  assert.equal(nurErloesbar({ id: HART, mutation: 0 }, true), true);
  assert.equal(nurErloesbar({ id: 'wurzelkeiler:1:2', mutation: 2 }, false), false);
  assert.equal(nurErloesbar({ id: 'k7-wolf:1:2', mutation: 2, ursprung: 'zuchtlinie' }, true), false);
});

/** Dauernd betäubt und wund, die Marke setzt immer neu an, bis das Tier aus dem Kampf ist. */
function griff(art: GegnerArt, hart: boolean, nurErloesen: boolean) {
  const w = baueKampfwelt(0, 1.6, 0, [art], false, [0, 0]);
  if (hart) verhaerte(w, verhaerteterZu(HART)!);
  w.marke = neueMarke();
  w.marke.reinkultur = hart;
  const g = w.gegner[0], voll = w.marke.ladung;
  if (nurErloesen) g.nurErloesen = true;
  let griffe = 0, dauer = 0;
  for (; dauer < 90 && g.phase !== 'gefallen'; dauer += SCHRITT) {
    if (w.spielerin.phase === 'bereit') {
      g.leben = g.werte.lebenMax * REINIGEN.schwelle * 0.9; g.phase = 'betaeubt'; g.zeit = 0;
      if (drueckeReinigen(w) === 'begonnen') griffe++;
    }
    simuliere(w, SCHRITT);
  }
  return { g, griffe, dauer, ladung: voll - w.marke.ladung, bericht: kampfbericht(w, [art]) };
}

for (const [name, art, hart] of [['Tier der Stufe 3', 'fuchs', false], ['Verhärteter', 'keiler', true]] as const) {
  test(`${name}: gleicher Griff, gleiche Dauer und Ladung, anderes Ende`, () => {
    const alt = griff(art, hart, false), neu = griff(art, hart, true);
    assert.deepEqual([alt.bericht.gegner[0].ausgang, neu.bericht.gegner[0].ausgang], ['gereinigt', 'erloest']);
    assert(neu.griffe > 0);
    assert.deepEqual([neu.griffe, neu.dauer, neu.ladung], [alt.griffe, alt.dauer, alt.ladung]);
    // Das Geflecht löst sich in beiden Fällen, aber nur der Gerettete steht auf und geht.
    assert.deepEqual([gehtAb(alt.g), gehtAb(neu.g), geflechtGeloest(alt.g), geflechtGeloest(neu.g)], [true, false, true, true]);
  });
}

test('Zählweisen: eigen, gereinigt und getötet stellen nur die Listen um', () => {
  const id = 'wurzelkeiler:1:2', bericht = griff('keiler', false, true).bericht;
  const soll = {
    eigen: { gereinigt: [], besiegt: [], art: 'umgangen', laeuterung: 0, eingriffe: 0, taten: [0, 0] },
    gereinigt: { gereinigt: [id], besiegt: [], art: 'gereinigt', laeuterung: 1, eingriffe: 1, taten: [0, 1] },
    getoetet: { gereinigt: [], besiegt: [id], art: 'getoetet', laeuterung: 0, eingriffe: 1, taten: [1, 0] },
  } as const;
  for (const als of ['eigen', 'gereinigt', 'getoetet'] as const) {
    const f = folgenDerBegegnung(stand(), bericht, rahmen(id), als), s = f.ereignisse.reduce(vermerkeBegegnung, f.stand), taten = zaehleTaten(s);
    assert.deepEqual({ gereinigt: s.gereinigt, besiegt: s.besiegt, art: f.ereignisse[0].art, laeuterung: laeuterung(s), eingriffe: eingriffe(s),
      taten: [taten.getoetet, taten.gereinigt] }, soll[als], als);
    assert.deepEqual([s.erloest, f.erloest, f.hinweis], [[id], 1, ERLOESEN.texte.nachKampf], als);
    // Ein Auftrag, der das Tier nur los sein will, ist in jeder Zählweise zufrieden, und zählt es einmal.
    assert.equal(werteZiel({ art: 'besiege', kreatur: 'wurzelkeiler', anzahl: 3 }, auftragstatenAus('oental', s)).ist, 1, als);
    assert.equal(werteZiel({ art: 'reinige', kreatur: 'wurzelkeiler', anzahl: 3 }, auftragstatenAus('oental', s)).ist, als === 'gereinigt' ? 1 : 0, als);
    assert.deepEqual(lade(s), s, als);
  }
  assert.equal(ERLOESEN.zaehltAls, 'eigen');
  assert.deepEqual(bucheErloesung({ erloest: [id] }, id), { erloest: [id] });
});

test('Ein gerettetes Tier bucht wie ohne die Regel und hinterlässt kein neues Feld', () => {
  const f = folgenDerBegegnung(stand(), griff('keiler', false, false).bericht, rahmen('wurzelkeiler:1:2'));
  assert.deepEqual([f.stand.gereinigt, f.gereinigt, 'erloest' in f.stand, 'erloest' in f, 'hinweis' in f], [['wurzelkeiler:1:2'], 1, false, false, false]);
});

test('Erlöster Verhärteter: Reinkultur verbraucht, ein Teil für den Dauersud, nach dem Laden dasselbe', () => {
  const s = lade(folgenDerBegegnung(stand({ beutel: { reinkultur: 2 } }), griff('keiler', true, true).bericht, rahmen(HART)).stand);
  assert.deepEqual([s.beutel, s.erloest, s.gereinigt, s.besiegt], [{ reinkultur: 1 }, [HART], [], []]);
  assert.deepEqual(bossteile(s), [{ von: HART, teil: ERLOESEN.bossteil }]);
});

test('Ein Bündel kommt auch vom erlösten Träger zurück', () => {
  const G = [{ id: 'chitinspan', wirkung: { art: 'material' }, gewicht: .1, liegtBeiTod: true }] as unknown as Parameters<typeof falle>[2];
  const hier = { region: 'oental', x: 0, z: 0 };
  const zweimal = falle(falle(stand({ beutel: { chitinspan: 7 } }), hier, G, 1), { ...hier, x: 300 }, G, 2);
  const f = folgenDerBegegnung(zweimal, griff('keiler', false, true).bericht, rahmen('wurzelkeiler:1:2'));
  assert.deepEqual(vomTraeger(f.ereignisse.reduce(vermerkeBegegnung, f.stand), G)?.genommen, { chitinspan: 7 });
});

test('Kleintier: Stufe 3 wird erlöst und lässt sich kein zweites Mal greifen', () => {
  const tier = { id: 'alpenmurmel:1:2', kreatur: 'alpenmurmel', name: 'Murmel', x: 1, z: 2, abstand: 1, mutation: 2 } as Parameters<typeof reinigeKleintier>[1];
  const alt = reinigeKleintier(stand(), tier, 'oental', 5)!, neu = reinigeKleintier(stand(), tier, 'oental', 5, true)!;
  assert.deepEqual([alt.stand.gereinigt, 'erloest' in alt.stand], [[tier.id], false]);
  assert.deepEqual([neu.stand.gereinigt, neu.stand.erloest, neu.stand.marke], [[], [tier.id], alt.stand.marke]);
  assert.equal(reinigeKleintier({ ...stand(), ...neu.stand } as Spielstand, tier, 'oental', 6, true), null);
});

const R = { id: 'flussvater', reinkulturen: ['a', 'b', 'c'] }, PROBEN = { a: 1, b: 1, c: 1 };
test('Regent: Drei Proben heilen das Tal, nicht ihn', () => {
  const vorher = stand({ beutel: PROBEN });
  assert.deepEqual([regentenlage(R, vorher), regentenlage(R, vorher, false)], ['unbesiegt', 'wahl']);
  assert.deepEqual(regentenAktionen(R, vorher, false), ['stellen', 'vorbereiten']);
  assert.equal(regentenfortschritt(R, vorher, 'reinigen'), null);
  assert(regentenfortschritt(R, vorher, 'reinigen', false));
  assert.equal(regentenfortschritt(R, vorher, 'umschreiben'), null, 'erst erlösen, dann heilen');
  const sieg = lade({ ...vorher, ...regentenfortschritt(R, vorher, 'sieg') });
  assert.deepEqual([sieg.regenten, sieg.besiegt, sieg.erloest, sieg.geheilt, sieg.beutel], [['flussvater'], ['regent:flussvater'], ['regent:flussvater'], [], PROBEN]);
  assert.deepEqual(regentenAktionen(R, sieg, false), ['umschreiben']);
  const heil = lade({ ...sieg, ...regentenfortschritt(R, sieg, 'umschreiben') });
  assert.deepEqual([regentenlage(R, heil), heil.geheilt, heil.beutel], ['geheilt', ['flussvater'], {}]);
  const taten = auftragstatenAus('oental', heil), ziel = { art: 'regent', regent: 'flussvater' } as const;
  assert.equal(zielText(ziel, werteZiel(ziel, taten)), 'Regent erlöst');
});

test('Alter Stand mit direkt gereinigtem Regenten: lädt, bleibt geheilt, nichts wird nachgetragen', () => {
  const { erloest: _, ...alt } = stand({ regenten: ['flussvater'], geheilt: ['flussvater'], gereinigt: [HART, 'wurzelkeiler:1:2'] }) as Spielstand & { erloest?: string[] };
  const s = lade(alt as Spielstand);
  assert.deepEqual(s, alt);
  assert(!('erloest' in s));
  assert.deepEqual([regentenlage(R, s), regentAbgeschlossen(R.id, s), regentenAktionen(R, s, false)], ['geheilt', true, []]);
  assert.equal(regentenfortschritt(R, s, 'sieg'), null);
  assert.deepEqual(bossteile(s).map(t => t.teil), ['abwurf', 'abwurf']);
});
