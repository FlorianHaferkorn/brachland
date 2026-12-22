import { deepStrictEqual, equal, match, ok } from 'node:assert/strict';
import { test } from 'node:test';
import schuppenRoh from '../content/orte/schuppen-nordufer.json';
import tafelRoh from '../content/fragmente/absetzbecken.json';
import bootRoh from '../content/fragmente/boot-kieloben.json';
import wirtRoh from '../content/auftraege/was-der-tresen-weiss.json';
import tauchzeugRoh from '../content/gegenstaende/tauchzeug.json';
import bewegungRoh from '../content/bewegung.json';
import { Auftrag, Bewegung, Fragment, Gegenstand, Ort } from '../src/data/schema.js';
import { todesverlust } from '../src/spiel/oekonomie.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import {
  exportiere, importiere, oeffne, schluessel, schreibePlatz, verpacke, type Ablage, type Fassung,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import {
  entnimmTauchzeug, TAUCHZEUG_ENTNOMMEN, tauchzeugSpind,
} from '../src/spiel/tauchzeug-spind.js';

const schuppen = Ort.parse(schuppenRoh);
const tafel = Fragment.parse(tafelRoh);
const boot = Fragment.parse(bootRoh);
const wirt = Auftrag.parse(wirtRoh);
const tauchzeug = Gegenstand.parse(tauchzeugRoh);
const bewegung = Bewegung.parse(bewegungRoh);
const bereit = { ...LEERER_STAND, fragmente: [tafel.id] };

function laden(stand: Spielstand): Spielstand {
  const r = importiere(exportiere(stand).text, ergaenzeStand);
  if (!r.ok) throw new Error(r.grund);
  return r.stand;
}

test('Am Nordufer bleibt der Spind ohne die Tafel verschlossen', () => {
  equal(schuppen.art, 'zuflucht');
  const vormSpind = { ...LEERER_STAND, fragmente: [boot.id], orte: [schuppen.id] };
  const vorher = tauchzeugSpind(schuppen.id, vormSpind);
  match(vorher?.text ?? '', /verschlossene[nr]? Werksspind/);
  ok(!vorher?.text.includes('09/41'));
  equal(vorher?.aktion, undefined);
  const beimWirt: Spielstand = { ...vormSpind, auftraege: { [wirt.id]: 'abgeholt' } };
  equal(entnimmTauchzeug(schuppen.id, beimWirt), beimWirt);
});

test('Die gelesene Tafel gibt nur am Schuppen in derselben Region eine Ortsaktion frei', () => {
  equal(tafel.region, schuppen.region);
  deepStrictEqual(wirt.ziel, { art: 'finde', fragment: tafel.id });
  equal(tauchzeugSpind(undefined, bereit), undefined);
  equal(tauchzeugSpind(wirt.geber, bereit), undefined);
  equal(entnimmTauchzeug(wirt.geber, bereit), bereit);
  const fremd = { ...bereit, region: 'fahlmoos' };
  equal(tauchzeugSpind(schuppen.id, fremd), undefined);
  equal(entnimmTauchzeug(schuppen.id, fremd), fremd);
  equal(tauchzeugSpind(schuppen.id, bereit)?.aktion, 'Freigabe einstellen');
  equal(bereit.beutel[tauchzeug.id], undefined);
});

test('Eine bestätigte Handlung vergibt genau ein Tauchzeug und lässt den Wirt-Auftrag offen', () => {
  const gelesen = { ...bereit, fragmente: [tafel.id, boot.id], beutel: { kraeutersud: 7 } };
  const neu = entnimmTauchzeug(schuppen.id, gelesen);
  deepStrictEqual(neu, { ...gelesen, beutel: { kraeutersud: 7, [tauchzeug.id]: 1 } });
  deepStrictEqual(gelesen.beutel, { kraeutersud: 7 });
  equal(entnimmTauchzeug(schuppen.id, neu), neu);
  equal(tauchzeugSpind(schuppen.id, neu)?.aktion, undefined);
  match(TAUCHZEUG_ENTNOMMEN, /09\/41.*Tauchzeug/);
  match(tafel.text, /09\/41/);
  match(tauchzeugSpind(schuppen.id, neu)?.text ?? '', /spind steht offen/i);
});

test('Die Lesereihenfolge, der Altstand und das erneute Laden erhalten die einmalige Abholung', () => {
  const alt = verpacke({ ...bereit, regenten: ['flussvater'], talwandel: true });
  const r = importiere(JSON.stringify({ ...alt, version: 4, spiel: { ...alt.spiel, version: 4 } }), ergaenzeStand);
  ok(r.ok);
  equal(r.vonVersion, 4);
  equal(tauchzeugSpind(schuppen.id, r.stand)?.aktion, 'Freigabe einstellen');
  const neu = entnimmTauchzeug(schuppen.id, r.stand);
  for (const stand of [neu, laden(neu), laden({ ...neu, region: 'fahlmoos' })]) {
    equal(stand.beutel[tauchzeug.id], 1);
    equal(entnimmTauchzeug(schuppen.id, stand), stand);
  }
  equal(neu.talwandel, true);
});

test('Eingereihte Positionssicherung, Entnahme und anschließende Rast bewahren dieselbe Abholung', async () => {
  const faecher = new Map<string, unknown>();
  const ablage: Ablage = {
    async lies(k) { return faecher.get(k); },
    async schreibe(k, v) { faecher.set(k, v); },
    async schluessel() { return [...faecher.keys()]; },
    async sicherePaar(aktuell, rast, huelle, raste) {
      faecher.set(aktuell, huelle);
      if (raste || !faecher.has(rast)) faecher.set(rast, huelle);
    },
  };
  const schreiben = neueRastschreibung(async (stand, opt) =>
    (await schreibePlatz(ablage, 1, stand, opt)).ok);
  const positionVorEntnahme = schreiben(bereit);
  const neu = entnimmTauchzeug(schuppen.id, bereit);
  const entnahme = schreiben(neu);
  const rast = schreiben({ ...neu, letzteZuflucht: schuppen.id }, { rast: true });
  await Promise.all([positionVorEntnahme, entnahme, rast]);

  for (const fassung of ['aktuell', 'rast'] satisfies Fassung[]) {
    const gelesen = oeffne(await ablage.lies(schluessel(1, fassung)), ergaenzeStand);
    ok(gelesen.art === 'ok');
    equal(gelesen.huelle.spiel.letzteZuflucht, schuppen.id);
    equal(gelesen.huelle.spiel.beutel[tauchzeug.id], 1);
    equal(entnimmTauchzeug(schuppen.id, gelesen.huelle.spiel), gelesen.huelle.spiel);
  }
});

test('Das vorhandene Werkzeug erfüllt den Kälteschutz und bleibt bei normalem Beutelverlust erhalten', () => {
  equal(bewegung.kaelte.anzug, tauchzeug.id);
  deepStrictEqual(tauchzeug.wirkung, { art: 'werkzeug', faehigkeit: 'tauchen' });
  equal(tauchzeug.einmalig, true);
  equal(tauchzeug.beuteChance, 0);
  const neu = entnimmTauchzeug(schuppen.id, bereit);
  const { behalten } = todesverlust(neu.beutel, [tauchzeug]);
  equal(behalten[tauchzeug.id], 1);
});
