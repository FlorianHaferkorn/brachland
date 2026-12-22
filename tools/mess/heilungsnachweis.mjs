/** Lesender Nachweis der direkten Flussvater-Heilung aus einem archivierten Gerätelauf. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { regentenfortschritt } from '../../src/spiel/heilung.ts';
import { oeffne } from '../../src/spiel/speicherformat.ts';
import { ergaenzeStand } from '../../src/spiel/spielstand.ts';

const json = pfad => readFile(pfad, 'utf8').then(JSON.parse);
const ziel = await json(new URL('../../content/regenten/flussvater.json', import.meta.url));
const sha = wert => createHash('sha256').update(JSON.stringify(wert)).digest('hex');
const hashformat = /^[a-f0-9]{64}$/;
const abschnitte = [
  ['fund', 'absetzbecken'], ['fund', 'oberstollen'], ['abgabe', 'steinbruch-wart'],
  ['fund', 'saatkammer'], ['abgabe', 'dorf-magd'], ['abgabe', 'dorf-wirt'], ['wehr', ziel.id],
];
const anzahl = (stand, id) => stand.beutel[id] ?? 0;

export async function leseHeilungsnachweis(archiv, fahrt) {
  const [halte, uebergabe, nach] = await Promise.all([
    Promise.all(abschnitte.map((_, i) => json(join(archiv, String(i + 1).padStart(2, '0') + '-halt.json')))),
    json(join(fahrt, '01-halt07-identisch.json')),
    json(join(fahrt, '02-heilung.json')),
  ]);
  const halt = halte.at(-1);
  assert(hashformat.test(halt.fassung), 'Ungültiger Hash für Halt 07');
  const vor = await json(join(archiv, '07-' + halt.fassung + '-paar.json'));
  return { halte, uebergabe, vor, nach };
}

export function pruefeHeilungsnachweis({ halte, uebergabe, vor, nach }) {
  assert.equal(halte.length, abschnitte.length, 'Sieben archivierte Halte erforderlich');
  const alt = vor.aktuell.spiel;
  const neu = nach.aktuell.spiel;
  const rastHash = sha(vor.rast);
  const kulturen = Object.fromEntries(ziel.reinkulturen.map(id => [id, 1]));
  for (const [i, halt] of halte.entries()) {
    assert.equal(halt.abschnitt, i + 1, 'Falsche Haltnummer');
    assert.deepEqual([halt.art, halt.ziel], abschnitte[i], 'Falscher Abschnitt');
    assert(hashformat.test(halt.fassung), 'Ungültiger Halt-Hash');
    assert.equal(halt.vor, i ? halte[i - 1].fassung : null, 'Lücke in der Haltkette');
    assert.equal(halt.rast, rastHash, 'Rast in der Haltkette verändert');
  }
  const halt = halte.at(-1);
  assert.equal(halt.fassung, sha(vor.aktuell), 'Archivhülle stimmt nicht mit Halt 07 überein');
  assert.equal(uebergabe.aktuell, halt.fassung, 'Die Fahrt startete auf einer anderen Live-Hülle');
  assert.equal(uebergabe.rast, rastHash, 'Die Fahrt startete mit einer anderen Rasthülle');
  assert.equal(halt.geschrieben, vor.aktuell.geschrieben);
  assert.deepEqual(halt.position, alt.position);
  assert.deepEqual(halt.kulturen, kulturen, 'Halt 07 belegt nicht den vollständigen Kulturvorrat');
  assert.deepEqual(nach.rast, vor.rast, 'Heilung veränderte die Rasthülle');

  assert.equal(alt.region, ziel.region);
  assert(!alt.regenten.includes(ziel.id) && !alt.geheilt.includes(ziel.id)
    && !alt.besiegt.includes('regent:' + ziel.id), 'Flussvater war am Start bereits abgeschlossen');
  const abzug = Object.fromEntries(ziel.reinkulturen.map(id => {
    assert.equal(anzahl(alt, id), 1, 'Falscher Vorrat für ' + id);
    return [id, anzahl(alt, id) - anzahl(neu, id)];
  }));
  assert.deepEqual(abzug, kulturen, 'Je eine Einheit aller drei Kulturen muss abgehen');
  assert.equal(neu.position.length, 2);
  assert(neu.position.every(Number.isFinite), 'Nachweis enthält keine gültige gesicherte Position');
  assert(Date.parse(nach.aktuell.geschrieben) > Date.parse(vor.aktuell.geschrieben), 'Keine neue aktuelle Sicherung');
  const fortschritt = regentenfortschritt(ziel, alt, 'reinigen');
  assert(fortschritt && 'geheilt' in fortschritt, 'Regel erlaubt die direkte Heilung am Start nicht');
  assert.deepEqual(neu.beutel, fortschritt.beutel, 'Übriger Beutel verändert oder Beute vergeben');
  assert.deepEqual(neu.besiegt, alt.besiegt, 'Kampfsieg oder Tierbeute eingetragen');
  assert.deepEqual(neu.regenten, fortschritt.regenten, 'Falscher Regentenabschluss');
  assert.deepEqual(neu.geheilt, fortschritt.geheilt, 'Falsche Heilungsbuchung');
  assert.deepEqual(nach.aktuell, {
    ...vor.aktuell, geschrieben: nach.aktuell.geschrieben,
    spiel: { ...alt, ...fortschritt, position: neu.position },
  }, 'Die Heilung änderte weitere Spielstandfelder');

  const geladen = oeffne(nach.aktuell, ergaenzeStand);
  assert.equal(geladen.art, 'ok', 'Geheilte Hülle muss normal lesbar sein');
  for (const handlung of ['reinigen', 'umschreiben', 'sieg']) {
    assert.equal(regentenfortschritt(ziel, geladen.huelle.spiel, handlung), null, 'Erneute Buchung nach Regelladen');
  }

  return {
    geraet: { abzug, regent: ziel.id, geheilt: true, siegmarkierung: false,
      beutezuwachs: false, rastUnveraendert: true, position: neu.position },
    cpu: { wiederholungNachRegelladen: 'keine erneute Buchung' },
    offen: ['Tiere im geheilten Revier', 'erneute Interaktion nach echtem Neustart'],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { archiv: { type: 'string' }, fahrt: { type: 'string' } } });
  assert(values.archiv && values.fahrt, 'Aufruf: --archiv ORDNER_MIT_HALTEN --fahrt ORDNER_MIT_HEILUNGSBELEG');
  console.log(JSON.stringify(pruefeHeilungsnachweis(await leseHeilungsnachweis(values.archiv, values.fahrt)), null, 2));
}
