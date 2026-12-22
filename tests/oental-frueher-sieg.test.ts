import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Auftrag, Fragment, Ort, Regent, Wanderfigur } from '../src/data/schema.js';
import { lage } from '../src/spiel/auftraege.js';
import { fehlende, heile, heillage } from '../src/spiel/heilung.js';
import { ladePlatz, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { LEERER_STAND, ergaenzeStand, type Spielstand } from '../src/spiel/spielstand.js';
import { stationVon } from '../src/spiel/wanderfiguren.js';

const lies = (pfad: string): unknown => JSON.parse(readFileSync(`content/${pfad}.json`, 'utf8'));
const flussvater = Regent.parse(lies('regenten/flussvater'));
const bote = Wanderfigur.parse(lies('wanderfiguren/bote-erbe'));
const auftrag = (id: string) => Auftrag.parse(lies(`auftraege/${id}`));
const stehendesWasser = auftrag('das-stehende-wasser');
const imStau = auftrag('was-im-stau-liegt');
const danach = auftrag('was-danach-waechst');
const [nord, west, sued] = ['was-der-tresen-weiss', 'was-am-stollen-steht', 'nach-vorher-schmecken'].map(auftrag);

const speicher = new Map<string, unknown>();
const ablage: Ablage = {
  async lies(k) { return structuredClone(speicher.get(k)); },
  async schreibe(k, v) { speicher.set(k, structuredClone(v)); },
  async schluessel() { return [...speicher.keys()]; },
};

async function neuLaden(stand: Spielstand): Promise<Spielstand> {
  const geschrieben = await schreibePlatz(ablage, 1, stand);
  if (!geschrieben.ok) assert.fail(geschrieben.grund);
  const geladen = await ladePlatz(ablage, 1, ergaenzeStand);
  assert.equal(geladen.art, 'geladen');
  assert.equal(geladen.fassung, 'aktuell');
  return geladen.stand;
}

// Wie das Ortsfenster: Annahme erst bei "offen", Belohnung erst nach Zielerfüllung beim Geber.
function abholen(a: Auftrag, stand: Spielstand): Spielstand {
  const geber = Ort.parse(lies(`orte/${a.geber}`));
  assert.equal(geber.region, flussvater.region);
  assert.equal(geber.art, 'bewohner');
  assert.equal(lage(a, stand.auftraege, stand), 'offen', a.id);
  const angenommen: Spielstand = { ...stand, auftraege: { ...stand.auftraege, [a.id]: 'angenommen' } };
  assert.equal(lage(a, angenommen.auftraege, angenommen), 'erfuellt', a.id);
  const beutel = { ...angenommen.beutel };
  for (const [id, zahl] of Object.entries(a.belohnung)) beutel[id] = (beutel[id] ?? 0) + zahl;
  return { ...angenommen, auftraege: { ...angenommen.auftraege, [a.id]: 'abgeholt' }, beutel };
}

function findeUndHoleAb(a: Auftrag, stand: Spielstand): Spielstand {
  assert.equal(a.ziel.art, 'finde', a.id);
  const fund = Fragment.parse(lies(`fragmente/${a.ziel.fragment}`));
  assert.equal(fund.region, flussvater.region);
  return abholen(a, { ...stand, fragmente: [...stand.fragmente, fund.id] });
}

assert.equal(stationVon(bote, LEERER_STAND), null);
assert.equal(lage(imStau, LEERER_STAND.auftraege, LEERER_STAND), 'gesperrt');
// Eingespieltes Ergebnis der Wehrbegegnung. Kampf, Fußweg und Flood-Rendering sind hier ohne Browser.
const sieg = await neuLaden({ ...LEERER_STAND, fragmente: ['stauwehr'],
  besiegt: [`regent:${flussvater.id}`], regenten: [flussvater.id] });
assert.equal(stationVon(bote, sieg), 0);
assert.equal(heillage(flussvater, sieg), 'unvollstaendig');
assert.equal(heile(flussvater, sieg), null);

// Hauptaufträge erst nach dem Sieg annehmen. Bereits gelesene Fragmente und der Sieg müssen zählen.
const hauptpfad = abholen(imStau, abholen(stehendesWasser, sieg));
const zweiKulturen = await neuLaden(findeUndHoleAb(west, findeUndHoleAb(sued, hauptpfad)));
assert.deepEqual(fehlende(flussvater, zweiKulturen), ['wasserprobe-quell']);
assert.equal(heile(flussvater, zweiKulturen), null);
assert.equal(stationVon(bote, zweiKulturen), 0);

const bereit = findeUndHoleAb(nord, zweiKulturen);
assert.equal(heillage(flussvater, bereit), 'bereit');
const heilung = heile(flussvater, bereit);
assert.ok(heilung);
const geheilt = await neuLaden({ ...bereit, ...heilung });
assert.equal(stationVon(bote, geheilt), 1);
assert.equal(heile(flussvater, geheilt), null);
assert.ok(flussvater.reinkulturen.every(id => (geheilt.beutel[id] ?? 0) === 0));

const abgeschlossen = await neuLaden(abholen(danach, geheilt));
assert.equal(lage(danach, abgeschlossen.auftraege, abgeschlossen), 'abgeholt');
assert.equal(stationVon(bote, abgeschlossen), 2);
console.log('Œntal: Früher Sieg, nachträgliche Aufträge und Heilung mit Botenstationen bestanden.');
