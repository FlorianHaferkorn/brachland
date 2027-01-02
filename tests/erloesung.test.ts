/**
 * D1802: Regenten, Verhärtete und Tiere der Befallstufe 3 lassen sich nur noch erlösen. Dieser Prozess läuft mit
 * `?erloesen=1`, das ist seit 01.01.2027 die Vorgabe; die alte Regel prüfen die Aufrufe mit `an = false` und `erloesen-saetze.test.ts` in einem eigenen.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { GegnerArt } from '../src/kampf/gegnerregister.js';
import { Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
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
const { nimmVomLiegenden } = await import('../src/spiel/liegende.js');
const { ERLOESEN, ERLOESEN_AN, bucheErloesung, nurErloesbar } = await import('../src/spiel/erloesung.js');
const { regentAbgeschlossen, regentLebt, regentenfortschritt, regentenlage } = await import('../src/spiel/heilung.js');
const { mutationBei } = await import('../src/spiel/fortschritt.js');
const { oentalWegtext } = await import('../src/spiel/oental-wegtext.js');
const { reinigeKleintier } = await import('../src/spiel/kleintiere.js');
const { fuelleMarke, hebeMarke, laeuterung, markenFassung, markenLadung, stufeDerMarke } = await import('../src/spiel/marke.js');
const { baueRevierwelt, istRuhig, istUnberuehrt, regelnAus, revierZustaende, vermerkeBegegnung } = await import('../src/spiel/reviere.js');
const { exportiere, importiere } = await import('../src/spiel/speicherformat.js');
const { LEERER_STAND, ergaenzeStand } = await import('../src/spiel/spielstand.js');
const { verhaerte, verhaerteterZu } = await import('../src/spiel/verhaertete.js');
const { eingriffe } = await import('../src/spiel/wanderfiguren.js');
const { zaehleTaten } = await import('../src/bewohner/gedaechtnis.js');
const { regentenAktionen } = await import('../src/ui/regentenEingabe.js');

const lies = (p: string) => JSON.parse(readFileSync('content/' + p, 'utf8'));
const KARTE = Revierkarte.parse(lies('reviere/oental.json')), WELT = baueRevierwelt([KARTE], [Region.parse(lies('regions/oental.json'))]);
const REVIER = KARTE.reviere[0], REGELN = regelnAus(Oekonomie.parse(lies('oekonomie.json')));
const R = { id: 'flussvater', reinkulturen: ['a', 'b', 'c'] }, PROBEN = { a: 1, b: 1, c: 1 };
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

test('Zählweisen: eigen, gereinigt und getötet stellen nur die Listen um, die Marke wächst in jeder gleich', () => {
  const id = 'wurzelkeiler:1:2', bericht = griff('keiler', false, true).bericht;
  const soll = {
    eigen: { gereinigt: [], besiegt: [], art: 'umgangen', laeuterung: 1, eingriffe: 1, taten: [0, 0] },
    gereinigt: { gereinigt: [id], besiegt: [], art: 'gereinigt', laeuterung: 1, eingriffe: 1, taten: [0, 1] },
    getoetet: { gereinigt: [], besiegt: [id], art: 'getoetet', laeuterung: 1, eingriffe: 1, taten: [1, 0] },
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

test('Die Marke wächst am Erlösten wie am Gereinigten, nie stärker, und niemand zählt doppelt', () => {
  assert.deepEqual(ERLOESEN.zaehltFuerLaeuterung, ['tier', 'verhaerteter']);
  for (const [id, wert] of [['wurzelkeiler:1:2', 1], ['alpenmurmel:1:2', 1], [HART, 5]] as const) {
    const erloest = stand({ erloest: [id] }), geheilt = stand({ gereinigt: [id] });
    assert.deepEqual([laeuterung(erloest), laeuterung(geheilt), laeuterung(stand({ erloest: [id], gereinigt: [id] }))], [wert, wert, wert], id);
    assert.equal(laeuterung(erloest, []), 0, 'das Feld stellt es ab');
  }
  // Ein gereinigter Regent gab nie Läuterung, also gibt auch der erlöste keine. Sonst stiege die Marke dessen, der alles tötet.
  const vorher = stand({ beutel: PROBEN }), regent = stand({ ...regentenfortschritt(R, vorher, 'sieg') });
  assert.deepEqual([regent.erloest, laeuterung(regent), laeuterung(stand({ ...regentenfortschritt(R, vorher, 'reinigen', false) }))], [['regent:flussvater'], 0, 0]);
  assert.equal(laeuterung(regent, ['regent']), 15, 'das Feld kann es zuschalten');
  // Stufe, Fassung, Rast und Speichern folgen, ohne dass der Stand etwas Neues schreibt.
  const viele = lade(stand({ erloest: Array.from({ length: 25 }, (_, i) => `wurzelkeiler:${i}:0`) }));
  assert.deepEqual([stufeDerMarke(viele), markenFassung(viele), fuelleMarke(viele).ladung], [1, markenFassung(stand()) + 1, markenFassung(stand()) + 1]);
  assert.equal(markenLadung({ ...viele, marke: { ladung: 99 } }), markenFassung(viele));
  assert.equal(hebeMarke(viele as unknown as Record<string, unknown>).marke.ladung, viele.marke.ladung);
});

test('Erlöste befrieden kein Revier und zählen bei den Bewohnern nicht als Tat, bei den Mönchen aber als Eingriff', () => {
  const lage = { x: REVIER.kern[0], z: REVIER.kern[1], region: 'oental', zeit: 1 };
  const viele = Object.values(REVIER.tiere).reduce((a, b) => a + b, 0);
  const mit = (art: 'erloest' | 'gereinigt') => Array.from({ length: viele }, (_, i) => `wurzelkeiler:${i}:0`).reduce((s, id) => {
    const f = folgenDerBegegnung(s, { sieg: true, markenLadung: null, gegner: [{ id, art: 'keiler', kreatur: 'wurzelkeiler', mensch: false, platz: 1, ausgang: art, aufgegeben: false, x: lage.x, z: lage.z }] }, rahmen(id));
    return f.ereignisse.reduce(vermerkeBegegnung, f.stand);
  }, stand());
  const ruhig = (s: Spielstand) => istRuhig(revierZustaende(WELT, s).get(REVIER.id)!, REGELN);
  const erloest = mit('erloest'), geheilt = mit('gereinigt');
  assert.deepEqual([ruhig(geheilt), ruhig(erloest), zaehleTaten(erloest).gereinigt], [true, false, 0]);
  // Die Mönche zählen, wie oft man eingreift: Stand und unberührte Reviere wie beim Reinigen, der Regent zählt nie mit.
  assert.equal(ERLOESEN.zaehltFuerMoenche, 'gereinigt');
  const G = { getoetet: 1, gereinigt: .25 }, z = (s: Spielstand) => revierZustaende(WELT, s).get(REVIER.id)!;
  assert.deepEqual([eingriffe(erloest, G), eingriffe(geheilt, G)], [viele / 4, viele / 4]);
  assert.deepEqual([eingriffe(erloest, G, 'getoetet'), eingriffe(erloest, G, 'nicht')], [viele, 0], 'das Feld stellt es um');
  assert.deepEqual([istUnberuehrt(z(geheilt)), istUnberuehrt(z(erloest)), istUnberuehrt(z(erloest), 'nicht'), istUnberuehrt(z(stand()))], [false, false, true, true]);
  assert.equal(istUnberuehrt(z(stand({ erloest: ['wurzelkeiler:1:2'] }))) && istUnberuehrt(revierZustaende(WELT, stand({ erloest: ['wurzelkeiler:1:2'] })).get(WELT.revierAn('oental', ...WELT.vorkommenLage('oental', 'wurzelkeiler:1:2')!)!.id)!), false, 'auch ohne gemeldete Begegnung');
  assert.deepEqual([eingriffe(stand({ erloest: ['a:1:1'], gereinigt: ['a:1:1'] }), G), eingriffe(stand({ erloest: ['a:1:1'], besiegt: ['a:1:1'] }), G), eingriffe(stand({ erloest: ['regent:flussvater'] }), G)], [.25, 1, 0]);
  assert.equal(laeuterung(erloest), laeuterung(geheilt));
});

test('Die Meldung steht in der Einzahl: In einem Kampf ist nie mehr als ein Tier zu erlösen', () => {
  assert.equal(ERLOESEN.texte.nachKampf, 'Das Tier ist erlöst. Der Pilz ist mit ihm gestorben.');
  // Mehrere Wildtiere stellt nur die Lehrstrecke, und die liegt unter Stufe 3. Wird das anders, fehlt die Mehrzahl (UEBERGABE_CLOUD, Nr. 12).
  const { stufe } = lies('strecken/weg-nach-brannburg/lernbogen.json') as { stufe: number };
  assert.equal(nurErloesbar({ id: 'wurzelkeiler:lernbogen:x:1', mutation: mutationBei(stufe, 3) }, true), false);
  assert.equal(readFileSync('src/main.tsx', 'utf8').split('wildplaetze: ').length, 2, 'nur ein Weg zu mehreren Wildtieren');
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

test('Ein Bündel kommt auch vom erlösten Träger zurück: Er behält es, bis man es nimmt', () => {
  const G = [{ id: 'chitinspan', wirkung: { art: 'material' }, gewicht: .1, liegtBeiTod: true }] as unknown as Parameters<typeof falle>[2];
  const hier = { region: 'oental', x: 0, z: 0 };
  const zweimal = falle(falle(stand({ beutel: { chitinspan: 7 } }), hier, G, 1), { ...hier, x: 300 }, G, 2);
  const f = folgenDerBegegnung(zweimal, griff('keiler', false, true).bericht, rahmen('wurzelkeiler:1:2'));
  const danach = f.ereignisse.reduce(vermerkeBegegnung, f.stand), l = danach.liegende![0];
  assert.equal(vomTraeger(danach, G), null);
  assert.deepEqual(nimmVomLiegenden(danach, l, G)?.genommen, { chitinspan: 7 });
});

test('Kleintier: Stufe 3 wird erlöst und lässt sich kein zweites Mal greifen', () => {
  const tier = { id: 'alpenmurmel:1:2', kreatur: 'alpenmurmel', name: 'Murmel', x: 1, z: 2, abstand: 1, mutation: 2 } as Parameters<typeof reinigeKleintier>[1];
  const alt = reinigeKleintier(stand(), tier, 'oental', 5)!, neu = reinigeKleintier(stand(), tier, 'oental', 5, true)!;
  assert.deepEqual([alt.stand.gereinigt, 'erloest' in alt.stand], [[tier.id], false]);
  assert.deepEqual([neu.stand.gereinigt, neu.stand.erloest, neu.stand.marke], [[], [tier.id], alt.stand.marke]);
  assert.equal(reinigeKleintier({ ...stand(), ...neu.stand } as Spielstand, tier, 'oental', 6, true), null);
});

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
  // Mit dem Schalter ist er trotzdem tot: Niemand spricht ihn am leeren Wehr an, dort liegt das Protokoll.
  assert.deepEqual([regentLebt(R.id, s), regentLebt(R.id, s, false)], [false, true]);
  assert.equal(regentLebt(R.id, { ...s, besiegt: ['regent:' + R.id] }, false), false);
  assert.match(oentalWegtext('oental', s)!.text, /Protokoll am Wehr/); assert.doesNotMatch(oentalWegtext('oental', s)!.text, /ansprechen/);
});
