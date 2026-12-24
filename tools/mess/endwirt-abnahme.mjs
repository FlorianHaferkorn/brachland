/** Isolierte Geräteabnahme für den Endwirt. Fixtures starten keinen Browser. */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { playwright } from './pw.mjs';
import {
  beobachteEndwirtRueckzug, endwirtHud, fahreEndwirtSieg, passtEndwirtSchreibung,
} from './endwirt-kampf.mjs';

const lade = (pfad) => tsImport(pfad, import.meta.url);
const inhalt = async (pfad) => JSON.parse(await readFile(new URL('../../content/' + pfad, import.meta.url), 'utf8'));
const [format, spielstand, befall, auftraege, griff, held, schmiede, schema, welt, auftrag, regionDaten] =
  await Promise.all([
    lade('../../src/spiel/speicherformat.ts'), lade('../../src/spiel/spielstand.ts'),
    lade('../../src/spiel/befall.ts'), lade('../../src/spiel/auftraege.ts'),
    lade('../../src/kampf/markengriff.ts'), lade('../../src/spieler/held.ts'),
    lade('../../src/spiel/schmiede.ts'), lade('../../src/data/schema.ts'),
    lade('./wehrkampf-daten.ts'), inhalt('auftraege/schritte-auf-der-strasse.json'), inhalt('regions/oental.json'),
  ]);
const region = schema.Region.parse(regionDaten);
const dateinamen = await readdir(new URL('../../content/creatures/', import.meta.url));
const streunende = await Promise.all(dateinamen.filter(name => name.endsWith('.json')).sort().map(async datei =>
  schema.Kreatur.parse(await inhalt('creatures/' + datei))));
const vorkommen = await welt.ladeWehrvorkommen({ REGIONEN: new Map([[region.id, region]]), STREUNENDE: streunende });
const wirt = vorkommen.find(tier => tier.id === befall.MARIONETTE.id);
assert(wirt?.kreatur === auftrag.ziel.kreatur, 'Endwirt fehlt in der echten Weltverteilung');
const [x, , z] = wirt.position;
const endwirt = [x, z];
// Von 1204 übernommener Anlauf relativ zum realen Vorkommen.
const startort = [x + 1.65, z + 6.5];
const datenbank = 'brachland';
const version = 1;
const tabelle = 'spielstand';
const fassungen = ['aktuell', 'rast'];
const rig = 'Spuerfuchs_Bau06';
const rigDatei = '/creatures/spuerfuchs-endwirt.glb';
const bestandDatei = '/creatures/spuerfuchs.glb';
const endeSieg = 'Das Geflecht ist erloschen.';
const endeRueckzug = 'Sie haben den Kampf verlassen.';
const kampfSelektor = '[data-kampf][data-ich][data-gegner]';
const ladeRadius = .8;
const sichtweite = 140; // KREATUR_SICHT, RegionsSzene.tsx
const entfernung = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function liesHuelle(huelle) {
  const geladen = format.oeffne(huelle, spielstand.ergaenzeStand);
  assert.equal(geladen.art, 'ok', 'Spielstandhülle muss geöffnet werden können');
  assert.equal(huelle.version, format.AKTUELLE_VERSION);
  assert(Number.isFinite(Date.parse(huelle.geschrieben)));
  return geladen.huelle.spiel;
}

function speicherMap(eintraege = []) {
  const daten = new Map(structuredClone(eintraege));
  return {
    lies: async key => daten.get(key),
    schreibe: async (key, wert) => { daten.set(key, structuredClone(wert)); },
    schluessel: async () => [...daten.keys()],
  };
}

async function profilPaar(alt, platz = 1) {
  const ablage = speicherMap();
  const { marionette, ...basis } = spielstand.LEERER_STAND;
  const stand = {
    ...basis, held: { ...held.STANDARD_HELD },
    position: platz === 1 ? startort : [startort[0], startort[1] + 20],
    auftraege: { [auftrag.id]: 'angenommen' },
    beutel: { ...basis.beutel, reinkultur: 1 },
    gesehen: [auftrag.ziel.kreatur],
    waffenStufen: { ...basis.waffenStufen, klinge: schmiede.MAX_STUFE },
    richtungskampf: false,
    ...(alt ? {} : { marionette }),
  };
  const geschrieben = await format.beginneNeu(ablage, platz, stand, new Date(0));
  assert(geschrieben.ok, 'Testplatz konnte nicht regulär angelegt werden');
  return liesPaar(key => ablage.lies(key), platz);
}

const historisch = JSON.parse(await readFile(
  new URL('../../tests/staende/v1-oental-unterwegs.json', import.meta.url), 'utf8'));
const historischOffen = format.oeffne(historisch, spielstand.ergaenzeStand, new Date(0));
assert.equal(historischOffen.art, 'ok', 'Archivhülle muss sich öffnen lassen');
assert.equal(historischOffen.vonVersion, 1, 'Archivprobe muss vor D415 beginnen');
assert(Object.hasOwn(historisch, 'team') && !Object.hasOwn(historisch, 'spiel'), 'Nacktes Archivformat erwartet');

function pruefeMigration(paar, original) {
  assert.deepEqual(original, historisch, 'Historischer Schlüssel wurde ersetzt oder gelöscht');
  for (const fassung of fassungen) {
    const s = liesHuelle(paar[fassung]);
    assert.deepEqual(s, historischOffen.huelle.spiel, 'Migrationsdaten verändert: ' + fassung);
    assert.deepEqual(s.position, historisch.position, 'Position aus dem Archiv ging verloren');
    assert.equal(befall.marionettenLage(s, s.region), 'bestand', 'Migration führte Sonderwirt ein');
  }
}

export async function pruefeArchivmigration() {
  const altKey = format.ALTER_SCHLUESSEL;
  const zweiter = fassungen.map(f => [format.schluessel(2, f), schutz[f]]);
  const ablage = speicherMap([[altKey, historisch], ...zweiter]);
  for (const fassung of fassungen) assert.equal(await ablage.lies(format.schluessel(1, fassung)), undefined);
  const ladung = await format.ladePlatz(ablage, 1, spielstand.ergaenzeStand, new Date(0));
  assert.equal(ladung.art, 'geladen');
  assert.equal(ladung.fassung, 'alt');
  assert.equal(ladung.vonVersion, 1);
  const paar = await liesPaar(key => ablage.lies(key), 1);
  pruefeMigration(paar, await ablage.lies(altKey));
  assert.deepEqual(await liesPaar(key => ablage.lies(key), 2), schutz);
  assert.throws(() => pruefeMigration(paar, null), /Historischer Schlüssel/);
  const spiel = paar.aktuell.spiel;
  const aenderungen = [{ marionette: 'aktiv' }, { team: [] }, { position: startort }];
  for (const aenderung of aenderungen) assert.throws(() => pruefeMigration({
    ...paar, aktuell: { ...paar.aktuell, spiel: { ...spiel, ...aenderung } },
  }, historisch), /Migrationsdaten verändert/);
  console.log('Archivmigration bestanden', JSON.stringify({
    von: ladung.vonVersion, bis: paar.aktuell.version, position: ladung.stand.position,
    team: ladung.stand.team.length, lage: 'bestand',
  }));
}

async function liesPaar(lies, platz) {
  const [aktuell, rast] = await Promise.all(fassungen.map(f => lies(format.schluessel(platz, f))));
  return { aktuell, rast };
}

function fortschritt(stand) {
  const { position: _position, tauchluft, ...inhalt } = stand;
  return tauchluft === undefined ? inhalt : { ...inhalt, tauchluft };
}

function pruefePaar(vorher, nachher, lage, ort, neuerAls) {
  const alt = liesHuelle(vorher.aktuell);
  const neu = liesHuelle(nachher.aktuell);
  liesHuelle(nachher.rast);
  assert.equal(befall.marionettenLage(neu, neu.region), lage, 'Unerwarteter Endwirt-Status');
  assert.deepEqual(auftraege.werteZiel(auftrag.ziel, neu), auftraege.werteZiel(auftrag.ziel, alt),
    'Der Endwirt darf den echten Spürfuchs-Auftragszähler nicht ändern');
  const erwartet = lage === 'erloschen' ? { ...fortschritt(alt), marionette: 'erloschen' } : fortschritt(alt);
  assert.deepEqual(fortschritt(neu), erwartet, 'Unerwartete Änderung an Fortschritt, Marke, Vorräten oder Revier');
  assert.deepEqual(nachher.rast, vorher.rast, 'Rastfassung verändert');
  assert(entfernung(neu.position, ort) <= ladeRadius, 'Falsche Position in der aktuellen Hülle');
  if (neuerAls !== undefined) assert(Date.parse(nachher.aktuell.geschrieben) > neuerAls, 'Neuer Schreibzeitpunkt fehlt');
}

const [alt, neu, schutz] = await Promise.all([profilPaar(true), profilPaar(false), profilPaar(true, 2)]);
assert.equal(befall.marionettenLage(liesHuelle(alt.aktuell), 'oental'), 'bestand');
assert.equal(befall.marionettenLage(liesHuelle(neu.aktuell), 'oental'), 'aktiv');
assert(liesHuelle(neu.aktuell).marke.ladung > 0, 'F-Test benötigt eine geladene Marke');

export function pruefeSpeicherFixtures() {
  assert.deepEqual(fassungen.map(f => liesHuelle(neu[f]).position), [startort, startort]);
  assert(entfernung(startort, endwirt) > 6 && entfernung(startort, endwirt) < 7);
  assert.notDeepEqual(liesHuelle(schutz.aktuell).position, startort);
  const anlage = storageState(new URL('http://127.0.0.1:4218/'), neu);
  assert.deepEqual(anlage.origins[0].indexedDB[0].stores[0].records.map(e => e.key),
    [format.schluessel(1, 'aktuell'), format.schluessel(1, 'rast'),
      format.schluessel(2, 'aktuell'), format.schluessel(2, 'rast')]);
  const spur = { dokument: 1, verbergen: 0, pagehide: 0 };
  pruefeLebenszyklus(spur, spur);
  for (const abweichung of [{ dokument: 2 }, { verbergen: 1 }, { pagehide: 1 }]) {
    assert.throws(() => pruefeLebenszyklus(spur, { ...spur, ...abweichung }), /Lebenszyklus/);
  }
  const s = liesHuelle(neu.aktuell);
  assert.equal(s.auftraege[auftrag.id], 'angenommen');
  assert(auftraege.werteZiel(auftrag.ziel, s).ist < auftrag.ziel.anzahl, 'Questzähler darf nicht am Anschlag sein');
  const ort = [startort[0], startort[1] + 2];
  const zeit = Date.parse(neu.aktuell.geschrieben);
  const huelle = (stand) => format.verpacke({ ...stand, position: ort }, new Date(zeit + 1));
  const sieg = { ...neu, aktuell: huelle({ ...s, marionette: 'erloschen' }) };
  pruefePaar(neu, sieg, 'erloschen', ort, zeit);
  pruefePaar(neu, { ...neu, aktuell: huelle(s) }, 'aktiv', ort, zeit);
  pruefePaar(alt, alt, 'bestand', startort);
  const siegstand = liesHuelle(sieg.aktuell);
  for (const [aenderung, meldung] of [
    [{ marionette: 'aktiv' }, /Endwirt-Status/],
    [{ besiegt: [...s.besiegt, befall.MARIONETTE.id] }, /Auftragszähler/],
    [{ beutel: { ...s.beutel, reinkultur: 0 } }, /Fortschritt/],
    [{ marke: { ...s.marke, ladung: s.marke.ladung - 1 } }, /Fortschritt/],
    [{ reviere: { ...s.reviere, rasten: s.reviere.rasten + 1 } }, /Fortschritt/],
  ]) assert.throws(() => pruefePaar(neu, { ...sieg, aktuell: huelle({ ...siegstand, ...aenderung }) },
    'erloschen', ort, zeit), meldung);
  assert.throws(() => pruefePaar(neu, { ...sieg, rast: sieg.aktuell }, 'erloschen', ort, zeit), /Rastfassung/);
  assert.throws(() => pruefePaar(neu, sieg, 'erloschen', startort, zeit), /Position/);
  assert.throws(() => pruefePaar(neu, sieg, 'erloschen', ort, zeit + 1), /Schreibzeitpunkt/);
  // Bedeutung des optionalen Luftwerts aus QA 1138. Auch 0 Liter sind ein vorhandener Wert.
  const luft = { liter: 0, fuellung: 2 };
  const vorher = { ...neu, aktuell: huelle({ ...s, tauchluft: luft }) };
  pruefePaar(vorher, { ...sieg, aktuell: huelle({ ...siegstand, tauchluft: luft }) }, 'erloschen', ort);
  assert.throws(() => pruefePaar(vorher, sieg, 'erloschen', ort), /Fortschritt/);
  pruefePaar(neu, { ...sieg, aktuell: huelle({ ...siegstand, tauchluft: undefined }) }, 'erloschen', ort);
  console.log('CPU-Fixtures bestanden', JSON.stringify({
    vorkommen: wirt.id, endwirt, startort, geschuetzterPlatz: liesHuelle(schutz.aktuell).position,
  }));
}

function storageState(url, paar) {
  const records = [paar, schutz].flatMap((satz, i) => satz ? fassungen.map(fassung => ({
    key: format.schluessel(i + 1, fassung), value: satz[fassung],
  })) : [{ key: format.ALTER_SCHLUESSEL, value: historisch }]);
  return { cookies: [], origins: [{ origin: url.origin, localStorage: [], indexedDB: [{
    name: datenbank, version, stores: [{ name: tabelle, autoIncrement: false, indexes: [], records }],
  }] }] };
}

function leseSpeicher(seite, keys) {
  return seite.evaluate(async ({ bank, version, laden, keys }) => {
    const db = await new Promise((ok, fehler) => {
      const oeffnen = indexedDB.open(bank, version);
      oeffnen.onupgradeneeded = () => oeffnen.transaction.abort();
      oeffnen.onsuccess = () => ok(oeffnen.result);
      oeffnen.onerror = () => fehler(oeffnen.error);
    });
    try {
      const speicher = db.transaction(laden, 'readonly').objectStore(laden);
      return await Promise.all(keys.map(key => new Promise((ok, fehler) => {
        const anfrage = speicher.get(key);
        anfrage.onsuccess = () => ok(anfrage.result);
        anfrage.onerror = () => fehler(anfrage.error);
      })));
    } finally { db.close(); }
  }, { bank: datenbank, version, laden: tabelle, keys });
}

async function leseFassungen(seite, platz = 1) {
  const [aktuell, rast] = await leseSpeicher(seite, fassungen.map(f => format.schluessel(platz, f)));
  return { aktuell, rast };
}

async function pruefeArchivImProfil(seite, paar) {
  const [original] = await leseSpeicher(seite, [format.ALTER_SCHLUESSEL]);
  pruefeMigration(paar, original);
}

function lebenszyklus(seite) {
  return seite.evaluate(() => ({
    ...window.__endwirtLebenszyklus, dokument: performance.timeOrigin, zeit: Date.now(),
  }));
}

function pruefeLebenszyklus(vorher, jetzt) {
  for (const feld of ['dokument', 'verbergen', 'pagehide']) {
    assert.equal(jetzt[feld], vorher[feld], 'Lebenszyklus änderte sich vor bestätigter Sicherung: ' + feld);
  }
}

async function figurAmOrt(seite, ort) {
  await seite.getByRole('button', { name: 'Menü', exact: true }).waitFor({ timeout: 90_000 });
  return seite.waitForFunction(([x, z, radius]) => {
    const figuren = window.__szene?.children.filter(o => o.type === 'Object3D'
      && Math.hypot(o.position.x - x, o.position.z - z) < radius);
    return figuren?.length === 1 ? figuren[0] : null;
  }, [...ort, ladeRadius], { timeout: 65_000 });
}

const position = (figur) => figur.evaluate(o => [o.position.x, o.position.z]);
const anzeige = (seite) => seite.locator(kampfSelektor);
const hinweis = (seite, text) => seite.getByText(text, { exact: true });
const rigDa = (seite) => seite.evaluate((name) => !!window.__szene?.getObjectByName(name), rig);

async function anlauf(seite, figur) {
  await seite.waitForFunction((name) => !!window.__szene?.getObjectByName(name), rig, { timeout: 35_000 });
  await seite.keyboard.down('w');
  try {
    try { await anzeige(seite).waitFor({ timeout: 3000 }); }
    finally { await seite.keyboard.up('w'); }
  } catch (e) {
    const lage = await seite.evaluate(name => {
      const o = window.__szene?.getObjectByName(name);
      return { wirt: o?.position.toArray(), text: document.body.innerText.slice(-450) };
    }, rig);
    throw new Error('Endwirt-Anlauf ohne Kampf ' + JSON.stringify({ figur: await position(figur), ...lage }), { cause: e });
  }
  await hinweis(seite, befall.MARIONETTE.text).waitFor({ timeout: 3500 });
  assert.equal(await seite.locator('[data-kampfmenue]').count(), 0, 'Endwirt landete im alten Kampfmenü');
}

async function markenProbe(seite, davor) {
  const ladungen = anzeige(seite).locator('[title="Marke — Ladungen; Rast füllt sie"]');
  await ladungen.waitFor();
  const balken = () => ladungen.evaluate(o => [...o.children].map(c => [c.style.display, c.style.background]));
  const vor = await balken();
  assert(vor.some(([sichtbar, farbe]) => sichtbar !== 'none' && farbe && farbe !== 'transparent'));
  await seite.keyboard.press('f');
  await hinweis(seite, griff.GRIFF_MELDUNG.wirtTot).waitFor({ timeout: 4000 });
  assert.deepEqual(await balken(), vor, 'F hat eine sichtbare Markenladung verbraucht');
  assert(!/^reinigen\b/.test(await anzeige(seite).getAttribute('data-ich')), 'F startete einen Markengriff');
  const beimKampf = await leseFassungen(seite);
  assert.equal(liesHuelle(beimKampf.aktuell).beutel.reinkultur, liesHuelle(davor.aktuell).beutel.reinkultur);
  assert.equal(befall.marionettenLage(liesHuelle(beimKampf.aktuell), 'oental'), 'aktiv');
  assert.deepEqual(beimKampf.rast, davor.rast);
}

async function siege(seite, figur) {
  const [klinge, fuchs] = await Promise.all([inhalt('waffen/klinge.json'), inhalt('gegner/fuchs.json')]);
  const ausgang = await fahreEndwirtSieg({
    zeit: () => performance.now(), hud: () => seite.evaluate(endwirtHud),
    taste: key => seite.keyboard.press(key), runter: key => seite.keyboard.down(key),
    hoch: key => seite.keyboard.up(key), warte: ms => seite.waitForTimeout(ms),
    warteSieg: () => hinweis(seite, endeSieg).waitFor({ timeout: 4000 }),
    warteKampfende: () => anzeige(seite).waitFor({ state: 'detached', timeout: 4000 }),
    ende: async () => ({ adresse: seite.url(), ort: await position(figur).catch(() => null),
      hud: await seite.evaluate(endwirtHud), sichttext: (await seite.locator('body').innerText()).slice(-650) }),
  }, {
    // HUD rundet auf Dezimeter. Bei der Angriffswahl knapp innerhalb der Klingenreichweite bleiben.
    schlagDistanz: klinge.schwer.reichweite - .1,
    gefahrDistanz: fuchs.schlag.reichweite + fuchs.schlag.schritt + .4,
    klinge: klinge.name,
  });
  console.log('Endwirt-Siegeingaben', JSON.stringify(ausgang));
}

async function ziehZurueck(seite, figur) {
  const beobachtung = await figur.evaluateHandle(beobachteEndwirtRueckzug, endeRueckzug);
  const frist = Date.now() + 75_000;
  const lesen = () => beobachtung.evaluate(spur => spur.ereignis);
  const warteAufEreignis = async ms => {
    const bis = Math.min(frist, Date.now() + ms);
    do {
      const ereignis = await lesen();
      if (ereignis) return ereignis;
      if (Date.now() >= bis) return null;
      await seite.waitForTimeout(Math.max(1, Math.min(40, bis - Date.now())));
    } while (true);
  };
  let letzterOrt = await position(figur), ereignis;
  try {
    await seite.keyboard.down('Shift');
    try {
      await seite.keyboard.down('s');
      try {
        while (!ereignis && Date.now() < frist) {
          ereignis = await warteAufEreignis(800);
          if (ereignis) break;
          const ort = await position(figur);
          if (entfernung(ort, letzterOrt) < .3 && !await lesen()) {
            await seite.keyboard.down('d');
            try { ereignis = await warteAufEreignis(450); } finally { await seite.keyboard.up('d'); }
          }
          letzterOrt = ort;
        }
      } finally { await seite.keyboard.up('s'); }
    } finally { await seite.keyboard.up('Shift'); }
    assert(ereignis, 'Rückzugsereignis blieb aus: ' + JSON.stringify({
      ort: await position(figur), letzterKampf: await beobachtung.evaluate(spur => spur.letzterKampf),
    }));
    await hinweis(seite, endeRueckzug).waitFor({ timeout: 1000 });
    await anzeige(seite).waitFor({ state: 'detached', timeout: 4000 });
    assert(entfernung(ereignis.ort, endwirt) > sichtweite - 4,
      'Der echte Rückzug muss am Weltort plausibel sein');
    const nachLoslassen = await seite.evaluate(() => Date.now());
    console.log('Endwirt-Rückzug', JSON.stringify({ ereignis, nachLoslassen, halteOrt: await position(figur),
      kampfBeendet: true }));
    return ereignis;
  } finally {
    await beobachtung.evaluate(spur => spur.stop()).catch(() => {});
    await beobachtung.dispose();
  }
}

async function bestaetigung(seite, vorher, lage, ort, vorKampfende, spur) {
  const bis = Date.now() + 12_000;
  let paar;
  do {
    paar = await leseFassungen(seite);
    pruefeLebenszyklus(spur, await lebenszyklus(seite));
    if (passtEndwirtSchreibung(paar, vorKampfende, spur.zeit, ort, ladeRadius)) {
      pruefePaar(vorher, paar, lage, ort, Date.parse(vorKampfende.aktuell.geschrieben));
      return paar;
    }
    await seite.waitForTimeout(100);
  } while (Date.now() < bis);
  throw new Error('Keine reguläre Speicherung am Abschlussort: ' + JSON.stringify({
    erwartet: ort, zuletzt: paar?.aktuell?.spiel?.position, geschrieben: paar?.aktuell?.geschrieben,
    lage: paar?.aktuell?.spiel && befall.marionettenLage(paar.aktuell.spiel, paar.aktuell.spiel.region),
  }));
}

async function geraeteFall(browser, url, fall) {
  const migration = fall === 'migration';
  const bestand = migration || fall === 'bestand';
  const erwartet = migration ? null : bestand ? alt : neu;
  const optionen = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' };
  const kontext = await browser.newContext({ ...optionen, storageState: storageState(url, erwartet) });
  let kalt;
  const fehler = [], dateien = [];
  const tab = async (profil) => {
    const seite = await profil.newPage();
    await seite.addInitScript(() => {
      const spur = { verbergen: 0, pagehide: 0 };
      window.__endwirtLebenszyklus = spur;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') spur.verbergen++;
      });
      window.addEventListener('pagehide', () => { spur.pagehide++; });
    });
    seite.on('pageerror', e => fehler.push(e.message));
    seite.on('response', r => {
      const pfad = new URL(r.url()).pathname;
      if (pfad === rigDatei || pfad === bestandDatei) dateien.push([pfad, r.status()]);
    });
    assert((await seite.goto(url.href, { waitUntil: 'domcontentloaded' }))?.ok());
    return seite;
  };
  try {
    const seite = await tab(kontext);
    const spawn = migration ? historisch.position : startort;
    const figur = await figurAmOrt(seite, spawn);
    const vorher = await leseFassungen(seite);
    if (migration) await pruefeArchivImProfil(seite, vorher);
    else pruefePaar(erwartet, vorher, bestand ? 'bestand' : 'aktiv', spawn);
    const bestandVorher = await leseFassungen(seite, 2);
    assert.deepEqual(bestandVorher, schutz, 'Der geschützte zweite Platz muss vollständig vorliegen');
    let bestaetigt = vorher;
    let lage = 'bestand';
    const sicht = await lebenszyklus(seite);

    if (!bestand) {
      await anlauf(seite, figur);
      assert(dateien.some(([pfad, status]) => pfad === rigDatei && status >= 200 && status < 300), 'Rig-Datei wurde im Spielszenario nicht erfolgreich geladen');
      const vorKampfende = await leseFassungen(seite);
      pruefePaar(vorher, vorKampfende, 'aktiv', vorKampfende.aktuell.spiel.position);
      const spur = await lebenszyklus(seite);
      if (fall === 'marke') await markenProbe(seite, vorKampfende);
      let rueckzug;
      if (fall === 'sieg') await siege(seite, figur);
      else rueckzug = await ziehZurueck(seite, figur);
      lage = fall === 'sieg' ? 'erloschen' : 'aktiv';
      const abschlussort = rueckzug?.ort ?? await position(figur);
      bestaetigt = await bestaetigung(seite, vorher, lage, abschlussort, vorKampfende, spur);
      console.log('Bestätigte Endwirt-Schreibung', JSON.stringify({
        fall, abschlussort, ereignisZeit: rueckzug?.zeit, gespeichert: bestaetigt.aktuell.geschrieben,
        position: bestaetigt.aktuell.spiel.position, lage,
      }));
    } else if (!migration) {
      await seite.waitForFunction(pfad =>
        performance.getEntriesByName(location.origin + pfad).some(e => e.responseEnd > 0),
      bestandDatei, { timeout: 25_000 });
      assert(dateien.some(([pfad, status]) => pfad === bestandDatei && status >= 200 && status < 300),
        'Reguläres Weltmodell des Fuchses im Altbestand fehlt');
      assert.equal(await rigDa(seite), false, 'Der alte Platz darf den Sonderwirt nicht laden');
      assert(!Object.hasOwn(vorher.aktuell.spiel, 'marionette'), 'Dem Altstand wurde ein neuer Begegnungsstatus hinzugefügt');
    }

    await figur.dispose();
    // Nur die vor pagehide bestätigte IDB-Fassung geht in das neue flüchtige Profil.
    const profil = await kontext.storageState({ indexedDB: true });
    pruefeLebenszyklus(sicht, await lebenszyklus(seite));
    await seite.close();
    assert.equal(kontext.pages().length, 0);
    kalt = await browser.newContext({ ...optionen, storageState: profil });
    const neuGeladen = await tab(kalt);
    const neuOrt = bestaetigt.aktuell.spiel.position;
    const geladen = await figurAmOrt(neuGeladen, neuOrt);
    const nachher = await leseFassungen(neuGeladen);
    if (migration) {
      await pruefeArchivImProfil(neuGeladen, nachher);
      assert(entfernung(await position(geladen), historisch.position) <= ladeRadius, 'Historische Spielfigur am falschen Ort');
    } else pruefePaar(vorher, nachher, lage, await position(geladen));
    assert(Date.parse(nachher.aktuell.geschrieben) >= Date.parse(bestaetigt.aktuell.geschrieben),
      'Kaltstart hat die bestätigte Hülle verloren');
    assert.deepEqual(await leseFassungen(neuGeladen, 2), bestandVorher, 'Der zweite Platz wurde verändert');
    assert.equal(await anzeige(neuGeladen).count(), 0, 'Kampfinstanz hat den Dokumentneustart überlebt');
    if (lage !== 'aktiv') {
      assert.equal(await rigDa(neuGeladen), false, 'Sonderwirt nach Laden unerwartet vorhanden');
      if (bestand) assert(!dateien.some(([pfad]) => pfad === rigDatei), 'Altbestand hat das Sondermodell angefordert');
    }
    assert.deepEqual(fehler, [], 'Browserfehler im Gerätefall');
    console.log(JSON.stringify({ fall, lage, neuOrt, geladenOrt: await position(geladen),
      geladenBeobachtet: (await lebenszyklus(neuGeladen)).zeit, geladenGeschrieben: nachher.aktuell.geschrieben,
      quest: auftraege.werteZiel(auftrag.ziel, liesHuelle(nachher.aktuell)),
      gespeichert: bestaetigt.aktuell.geschrieben }));
    await geladen.dispose();
  } finally {
    try { await kalt?.close(); } finally { await kontext.close(); }
  }
}

async function haupt() {
  const { values } = parseArgs({ options: {
    url: { type: 'string' }, fall: { type: 'string', default: 'alle' }, fixtures: { type: 'boolean' },
  } });
  const faelle = ['sieg', 'rueckzug', 'marke', 'bestand', 'migration'];
  assert(values.fall === 'alle' || faelle.includes(values.fall),
    '--fall sieg|rueckzug|marke|bestand|migration|alle');
  pruefeSpeicherFixtures();
  await pruefeArchivmigration();
  if (values.fixtures) return;
  assert(values.url, 'Lokale Vorschau mit --url http://127.0.0.1:PORT/ angeben');
  const url = new URL(values.url);
  assert(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
    && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password,
  'Explizite lokale Spiel-Startseite ohne Messparameter erforderlich');
  const { chromium } = await playwright();
  const browser = await chromium.launch({ args: [
    '--disable-background-networking', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist',
  ] });
  try {
    for (const fall of values.fall === 'alle' ? faelle : [values.fall]) await geraeteFall(browser, url, fall);
  } finally { await browser.close(); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await haupt();
