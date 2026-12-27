import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement as element } from 'react';
import { name, probe } from './standardpad.js';
import { aufnahme } from '../src/ui/Spielbildspeicher.js';
import { VorschauWebp } from '../src/data/schema.js';
import { neueSpielzeit, zeitangabe } from '../src/spiel/platzvorschau.js';
import { ALTER_SCHLUESSEL, exportiere, importiere, schluessel, verpacke, type Platz } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, loescheFassungen, loeschbeleg, plaetze } from '../src/spiel/spielstand.js';

// Prüfdaten für das Speicherformat, kein Bildvergleich.
const bild = 'data:image/webp;base64,' + Buffer.from('RIFF1234WEBPVP8 ').toString('base64');
const stand = { ...LEERER_STAND, spielzeitMs: 2 * 3600000 + 40 * 60000, vorschau: bild };

test('Der mittige Ausschnitt kommt vom Spielfeld. Zu große oder als PNG gelieferte Daten entfallen.', () => {
  const klein = {
    width: 0, height: 0,
    getContext: () => ({ drawImage: (quelle: unknown, ...masse: number[]) => {
      assert.equal(quelle, feld);
      assert.deepEqual(masse, [0, 60, 1280, 720, 0, 0, 384, 216]);
    } }),
    toDataURL: (typ: string, guete: number) => {
      assert.equal(typ, 'image/webp');
      return guete > .6 ? bild + 'a'.repeat(40000) : bild;
    },
  };
  const feld = { width: 1280, height: 840, ownerDocument: { createElement: () => klein } } as unknown as HTMLCanvasElement;
  assert.equal(aufnahme(feld), bild);
  assert.deepEqual([klein.width, klein.height], [384, 216]);
  klein.toDataURL = () => 'data:image/png;base64,abc';
  assert.equal(aufnahme(feld), undefined);
});

function speicher() {
  const daten = new Map<string, unknown>();
  for (const p of [1, 2, 3] as const) {
    daten.set(schluessel(p, 'aktuell'), verpacke(p === 2 ? stand : LEERER_STAND));
    daten.set(schluessel(p, 'rast'), verpacke(LEERER_STAND));
  }
  daten.set(ALTER_SCHLUESSEL, { ...LEERER_STAND, version: 1 });
  daten.set('sicherung/andere', 'bleibt erhalten');
  return {
    daten,
    async get(k: string) { return daten.get(k); },
    async add(wert: unknown, k: string) { daten.set(k, wert); },
    async delete(k: string) { daten.delete(k); },
  };
}

test('Spielzeit zählt in ms seit der Ladung. Pausen und mehrfach gemeldeter Start zählen nicht doppelt.', () => {
  const uhr = neueSpielzeit();
  uhr.lade(stand.spielzeitMs);
  uhr.laeuft(true, 1000);
  uhr.laeuft(true, 1100);
  uhr.laeuft(false, 1300);
  uhr.laeuft(false, 1600);
  uhr.laeuft(true, 11000);
  assert.equal(uhr.lies(11700), stand.spielzeitMs + 1000);
  assert.equal(zeitangabe(uhr.lies(11700)), '2 Std. 40 Min.');
  uhr.lade();
  assert.equal(uhr.lies(12000), 0);
});

test('Vorschau und Zeit überstehen einen Export. Fehlendes oder beschädigtes Bild lässt den Platz lesbar.', async () => {
  assert.ok(VorschauWebp.safeParse(bild).success);
  assert.ok(!VorschauWebp.safeParse(bild + 'a'.repeat(40000)).success);
  assert.ok(!VorschauWebp.safeParse('data:image/png;base64,abc').success);
  const neu = importiere(exportiere(stand).text, ergaenzeStand);
  assert.ok(neu.ok);
  assert.equal(neu.stand.spielzeitMs, stand.spielzeitMs);
  assert.equal(neu.stand.vorschau, bild);
  const { daten } = speicher();
  const liste = await plaetze(daten);
  assert.equal(liste[0].vorschau, undefined);
  assert.equal(liste[1].vorschau, bild);
  daten.set(schluessel(2, 'aktuell'), verpacke({ ...stand, vorschau: 'nicht lesbar' }));
  const kopf = (await plaetze(daten))[1];
  assert.equal(kopf.spielzeitMs, stand.spielzeitMs);
  assert.equal(kopf.vorschau, undefined);
  daten.set(schluessel(2, 'aktuell'), 'kaputt');
  daten.set(schluessel(2, 'rast'), verpacke(stand));
  assert.equal((await plaetze(daten))[1].vorschau, bild);
});

test('Ein anderer Platz oder eine neue Schreibung in einem anderen Tab entwertet die Bestätigung.', async () => {
  const db = speicher();
  const beleg = loeschbeleg(2, db.daten);
  assert.equal(await loescheFassungen(db, 3, beleg), false);
  db.daten.set(schluessel(2, 'rast'), verpacke(stand));
  const vorher = new Map(db.daten);
  assert.equal(await loescheFassungen(db, 2, beleg), false);
  assert.deepEqual(db.daten, vorher);
});

test('Nach dem Löschen von Platz 1 bleibt die alte Fassung im Archiv und erscheint nicht wieder.', async () => {
  const db = speicher();
  const alt = db.daten.get(ALTER_SCHLUESSEL);
  const jetzt = new Date();
  assert.ok(await loescheFassungen(db, 1, loeschbeleg(1, db.daten), jetzt));
  assert.equal((await plaetze(db.daten))[0].wirklichLeer, true);
  assert.equal(db.daten.get('sicherung/andere'), 'bleibt erhalten');
  assert.deepEqual(db.daten.get('sicherung/' + jetzt.toISOString() + '/platz-1-alt'),
    { herkunft: ALTER_SCHLUESSEL, aufbewahrt: jetzt.toISOString(), roh: alt });
});

test('Erst nach beiden Bestätigungen verschwindet genau der gewählte Platz samt Rast.', async t => {
  Object.assign(globalThis, { location: { search: '?oberflaeche=1&controller=1' } });
  const { MenueRahmen } = await import('../src/ui/MenueRahmen.js');
  const db = speicher();
  const vorher = new Map(db.daten);
  const ui = await probe(t);
  const klick = async (titel: string) => {
    const k = ui.anker.querySelectorAll('button').find(k => name(k) === titel);
    assert.ok(k, titel);
    await act(async () => k.click());
    await ui.bild();
    await ui.bild();
  };
  await act(() => ui.root.render(element(MenueRahmen, {
    kinder: () => null, onSchliessen() {}, aktiverPlatz: () => 1 as const,
    regionname: (id: string) => id, ladePlaetze: () => plaetze(db.daten),
    spielstandAktionen: { loeschen: (p: Platz, beleg?: string) => loescheFassungen(db, p, beleg ?? '') },
  })));
  await klick('Einstellungen');
  await klick('Spielstände');
  assert.match(ui.anker.textContent, /2 Std. 40 Min./);
  await klick('Platz 1 löschen');
  assert.match(ui.anker.textContent, /Das Spiel startet neu/);
  await klick('Abbrechen');
  await klick('Platz 2 auswählen, oental');
  await klick('Platz 2 löschen');
  await klick('Fortfahren');
  assert.deepEqual(db.daten, vorher);
  await klick('Spielstand löschen');
  vorher.delete(schluessel(2, 'aktuell'));
  vorher.delete(schluessel(2, 'rast'));
  assert.deepEqual(db.daten, vorher);
  assert.match(ui.anker.textContent, /Spielstand gelöscht/);
});
