import assert from 'node:assert/strict';
import test from 'node:test';
import { pruefeArchivmigration, pruefeSpeicherFixtures } from '../tools/mess/endwirt-abnahme.mjs';
import {
  beobachteEndwirtRueckzug, fahreEndwirtSieg, liesEndwirtKampf, passtEndwirtSchreibung,
} from '../tools/mess/endwirt-kampf.mjs';
import klinge from '../content/waffen/klinge.json' with { type: 'json' };
import fuchs from '../content/gegner/fuchs.json' with { type: 'json' };

const werte = {
  schlagDistanz: klinge.schwer.reichweite - .1,
  gefahrDistanz: fuchs.schlag.reichweite + fuchs.schlag.schritt + .4,
  klinge: klinge.name,
};

// HUD-Verlauf aus der Geräteabnahme R1227 auf Probe1209.
const frames = [
  ['bereit 100', '*vorlauf:Schnappen@1.8', false],
  ['block 100', '*vorlauf:Schnappen@1.8', true],
  ['block 100', '*aktiv:Schnappen@1.5', true],
  ['block 100', '*erholung@1.4', true],
  ['bereit 100', '*erholung@1.5', true],
  ['vorlauf:Zweihandhieb 100', '*erholung@1.5', true],
  ['aktiv:Zweihandhieb 100', '*gefallen@1.2', false],
].map(([ich, gegner, aufgeschaltet]) => ({ ich, gegner, aufgeschaltet, waffe: klinge.name }));

function kampfAdapter(beobachtungen, meldung = true) {
  let zeit = 0, index = 0;
  const eingaben = [], abschluesse = [], gehalten = new Set();
  return { eingaben, abschluesse, gehalten, adapter: {
    zeit: () => zeit,
    hud: async () => beobachtungen[index] ?? null,
    taste: async key => { eingaben.push({ index, taste: key }); },
    runter: async key => {
      assert(!gehalten.has(key));
      gehalten.add(key);
      eingaben.push({ index, runter: key });
    },
    hoch: async key => {
      assert(gehalten.delete(key));
      eingaben.push({ index, hoch: key });
    },
    warte: async ms => { zeit += ms; index++; },
    warteSieg: async () => { abschluesse.push('Siegmeldung'); assert(meldung, 'Siegmeldung fehlt'); },
    warteKampfende: async () => { abschluesse.push('HUD entfernt'); },
    ende: async () => ({ ort: [1, 2] }),
  } };
}

test('schaltet nur ein nicht erfasstes Ziel auf, blockt das Schnappen und nutzt danach den Angriff', async () => {
  for (const vorherAufgeschaltet of [false, true]) {
    const start = { ...frames[0], aufgeschaltet: vorherAufgeschaltet };
    assert.equal(liesEndwirtKampf(start).aufgeschaltet, vorherAufgeschaltet);
    const lauf = kampfAdapter([start, ...frames.slice(1)]);
    const ergebnis = await fahreEndwirtSieg(lauf.adapter, werte);
    assert.equal(ergebnis.grund, 'Endwirt gefallen');
    assert.deepEqual(lauf.eingaben, [
      ...(vorherAufgeschaltet ? [] : [{ index: 0, taste: 'l' }]),
      { index: 0, runter: 'u' },
      { index: 3, hoch: 'u' },
      { index: 4, taste: 'i' },
    ]);
    assert.deepEqual(lauf.abschluesse, ['Siegmeldung', 'HUD entfernt']);
    assert.equal(lauf.gehalten.size, 0);
  }
});

test('fehlende Siegmeldung bleibt trotz entferntem HUD oder gefallenem Gegner ein Fehler', async t => {
  const fehler = t.mock.method(console, 'error', () => {});
  for (const [spur, grund] of [
    [[frames[0]], /HUD entfernt/],
    [frames, /Endwirt gefallen/],
    [[frames[0], { ...frames[3], ich: 'gefallen 0' }], /Spielerin gefallen/],
  ]) {
    const lauf = kampfAdapter(spur, false);
    await assert.rejects(() => fahreEndwirtSieg(lauf.adapter, werte), grund);
    assert.deepEqual(lauf.abschluesse, ['Siegmeldung']);
    assert.equal(lauf.gehalten.size, 0);
    const [titel, diagnose] = fehler.mock.calls.at(-1).arguments;
    assert.equal(titel, 'Endwirt-Siegdiagnose');
    assert.match(JSON.parse(diagnose).grund, grund);
    assert(JSON.parse(diagnose).spur.some(e => e.art === 'HUD'));
  }
});

const rueckzuege = [
  { fall: 'marke', uebergang: 1797766096281, gespeichert: '2026-12-20T11:28:16.261Z',
    abschlussort: [-76.14027995722998, 1681.839596984065], halteort: [-76.14027995722998, 1682.649283283991] },
  { fall: 'rueckzug', uebergang: 1797766131998, gespeichert: '2026-12-20T11:28:51.972Z',
    abschlussort: [-76.14186584652262, 1691.6704850201916], halteort: [-76.14186584652262, 1692.9519259192139] },
];

test('R1227 belegt die Schreibung am Rückzugspunkt vor der sichtbaren Meldung', () => {
  for (const { gespeichert, uebergang, abschlussort, halteort } of rueckzuege) {
    const schreibzeit = Date.parse(gespeichert);
    const vorher = { aktuell: { geschrieben: new Date(schreibzeit - 600).toISOString() } };
    const paar = { aktuell: { geschrieben: gespeichert, spiel: { position: abschlussort } } };
    assert(schreibzeit < uebergang);
    assert(passtEndwirtSchreibung(paar, vorher, schreibzeit - 1, abschlussort, .8));
    assert(!passtEndwirtSchreibung(paar, vorher, schreibzeit - 1, halteort, .8));
    assert(!passtEndwirtSchreibung(paar, vorher, schreibzeit + 1, abschlussort, .8));
    assert(!passtEndwirtSchreibung(paar, paar, schreibzeit - 1, abschlussort, .8));
  }
});

test('der Rückzugsbeobachter sichert den Ort beim Übergang und verlangt die echte Meldung', () => {
  const { abschlussort, halteort } = rueckzuege[1];
  const figur = { position: { x: abschlussort[0], z: abschlussort[1] } };
  let hud = { dataset: { ich: 'bereit 100', gegner: 'bereit@148.4' } }, status = [], mutation, getrennt = false;
  const main = { querySelector: () => hud, querySelectorAll: () => status };
  Object.assign(globalThis, {
    document: { querySelector: () => main },
    MutationObserver: class {
      constructor(fn) { mutation = fn; }
      observe() {}
      disconnect() { getrennt = true; }
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  });
  try {
    const meldung = 'Sie haben den Kampf verlassen.';
    const spur = beobachteEndwirtRueckzug(figur, meldung);
    hud = null;
    status = [{ textContent: 'Andere Meldung' }];
    mutation();
    assert.equal(spur.ereignis, null);
    [figur.position.x, figur.position.z] = halteort;
    status = [{ textContent: meldung }];
    mutation();
    assert.deepEqual(spur.ereignis.ort, abschlussort);
    assert.equal(spur.ereignis.letzterKampf.gegner, 'bereit@148.4');
    assert(getrennt);
  } finally {
    for (const key of ['document', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame']) delete globalThis[key];
  }
});

test('reguläre Testhüllen bewahren Tauchluft, Rast, Queststand und zweiten Platz', pruefeSpeicherFixtures);
test('archivierter V1-Stand migriert mit Position und Mannschaft in den Altbestand', pruefeArchivmigration);
