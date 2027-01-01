/**
 * Browserabnahme der Wiederaufnahme und Rast, der Lehrstrecke, des Fundtexts und der Startdiagnose.
 * Vom Repo-Wurzelverzeichnis: node tools/mess/spielabnahme.mjs --dist dist
 * --fixtures prüft die Spielstandproben ohne Build, Server oder Browser.
 */
import assert from 'node:assert/strict';
import { wehrteam, wehrkampfImBrowser, pruefeSiegstand } from './wehrkampf.mjs';
import { playwright } from './pw.mjs';
import { pruefeFeldbuch } from './feldbuch-abnahme.mjs';
import { pruefeWirtPad, pruefeFundPad, pruefeTalwegSteuerung, talwegProfil } from './spielabnahme-eingabe.mjs';
import { warteAufCache, warteAufSpielszene, warteBisOfflineBereit } from './spielabnahme-offline.mjs';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, sep, extname } from 'node:path';
import { setTimeout as kurzWarten } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const DATENBANK = 'brachland';
const LADEN = 'spielstand';
const DB_VERSION = 1;
const ZEITLIMIT = 30_000;
const KURZFAELLE = ['start', 'magd', 'fund', 'rast', 'speicherfehler', 'editor', 'hinreise', 'rueckreise', 'offline', 'brutmutter', 'reinigung', 'spaetheilung', 'verlauf', 'ankunftsfehler',
  'reiseneustart', 'sitzungsfehler', 'regentenwahl', 'torfstadel', 'hinterauer',
  'talrast', 'aufwachreise', 'torfkern', 'altproben', 'wegkarte', 'ankunftszuflucht'];
const FAELLE = [...KURZFAELLE, 'moorkader', 'moorweiter', 'eimischweg', 'eirast', 'eiersatz', 'eiaufbruch', 'eisuche', 'eiheimweg', 'eiabgabe', 'moorgelege', 'moorkapitel', 'wirtwechsel', 'stadelabbruch', 'molchschutz', 'nordmolch', 'weltabriss', 'startpad', 'wehrwechsel', 'wildabstand', 'dienstkarte', 'altadresse', 'wehrpad', 'wehrtasten', 'kartenfokus', 'feldbuch-gross', 'feldbuch-klein', 'stadelwandel', 'mooraufbruch', 'moorgrenze', 'moorheimkehr', 'wehrsieg', 'siegrast', 'heilrast', 'molchzug', 'molchrest', 'molchsperre', 'beckenoffline', 'zieloffline', 'sitzungslesefehler', 'moorproben', 'schmalekarte', 'menuepause', 'menue-pad', 'torfweg', 'tageslauf', 'beckenweg', 'molchrueckkehr', 'aufwachfehler', 'aufwachschreibung', 'beckenrast', 'beckenabbruch', 'regentenwahl-pad', 'heimkehr', 'umweltsturz', 'sturzschreibung', 'werkstor', 'oental-antritt', 'wirt-fokus', 'wirt-pad-akkord', 'fund-pad-rueckkehr', 'talweg-steuerung', 'spind', 'spind-zu', 'menue-seiten', 'menue-tasten', 'wirt-tasten', 'platzwechsel', 'tauchgang', 'tauchrast', 'spindweg', 'leerstart', 'hinterauer-bericht', 'zweittab', 'zweitreise', 'wehrfurt', 'teichlot', 'moorfurt', 'moorlot', 'doppelsperre', 'kulturweg', 'werkbericht', 'bote-heimkehr', 'fundposition', 'offlineheimkehr', 'offlinealtstand', 'offlineneuerstand', 'zweittaboffline'];
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.webp': 'image/webp',
  '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
};
const PROJEKT = pathToFileURL(resolve('.') + sep);

async function pruefdaten() {
  const { tsImport } = await import('tsx/esm/api');
  const quelle = pfad => tsImport(new URL(pfad, PROJEKT).href, import.meta.url);
  const json = async pfad => JSON.parse(await readFile(new URL(pfad, PROJEKT), 'utf8'));
  const padBSchwelle = async () => {
    const belegung = await json('content/belegung.json');
    const knopf = belegung.doppel.find(knopf => knopf.knopf === 'Pad:B');
    assert(knopf?.tippen === 'Pad:B:tippen' && knopf.schwelleS > 0);
    return knopf.schwelleS;
  };
  const [{ LEERER_STAND, ergaenzeStand }, { verpacke, oeffne, schluessel, ALTER_SCHLUESSEL, FORMAT, AKTUELLE_VERSION }, { STANDARD_HELD },
    { Region, Ort, Fragment, Regent }, { ankunft }, { lehrbeginn, lehrankunft }] = await Promise.all([
    quelle('src/spiel/spielstand.ts'), quelle('src/spiel/speicherformat.ts'), quelle('src/spieler/held.ts'),
    quelle('src/data/schema.ts'), quelle('src/spiel/region.ts'), quelle('src/spiel/lehrstrecke.ts'),
  ]);
  const [rohesOental, rohesFahlmoos, roherSaal, roheMagd, roherFund, licht] = await Promise.all([
    json('content/regions/oental.json'), json('content/regions/fahlmoos.json'),
    json('content/orte/terrasse-saal.json'), json('content/orte/dorf-magd.json'),
    json('content/fragmente/hoftor-fahrweg.json'), json('public/ortlicht/register.json'),
  ]);
  const oental = Region.parse(rohesOental);
  const fahlmoos = Region.parse(rohesFahlmoos);
  const saal = Ort.parse(roherSaal);
  const magd = Ort.parse(roheMagd);
  const fund = Fragment.parse(roherFund);
  const opferstock = Fragment.parse(await json('content/fragmente/opferstock.json'));
  const start = lehrbeginn(oental.id, { pathname: '/', search: '', hash: '' }, true);
  const begruessung = lehrankunft(oental.id, magd.id, []);
  assert(start && begruessung, 'Lehrstart und erster Ankunftssatz müssen aus dem Spielcode kommen');
  assert.equal(saal.art, 'zuflucht');
  assert.equal(magd.art, 'bewohner');
  for (const inhalt of [saal, magd, fund]) assert.equal(inhalt.region, oental.id);

  const felder = licht.felder.filter(feld => feld.region === fahlmoos.id);
  const moor = felder.find(feld => feld.id === fahlmoos.id);
  assert(moor, 'Ortslicht-Register enthält das Fahlmoos-Feld');
  const lichtpfade = felder.map(({ id, version }) => '/ortlicht/' + id + '.bin?v=' + version);
  await Promise.all(lichtpfade.map(async pfad => {
    const datei = new URL('public' + pfad, PROJEKT);
    assert((await stat(datei)).size > 44, pfad + ' hat keine Lichtfelddaten');
  }));

  for (const region of [oental, fahlmoos]) {
    const { welt } = await json('public/world/' + region.id + '.json');
    assert.deepEqual(welt.bbox, region.bbox, 'Fixture und Welt nutzen dieselben Kartengrenzen');
  }

  // Dieselbe Gradprojektion wie in data/inhalte.ts. Dessen Vite-Glob läuft nur im Build.
  const masse = ([sued, west, nord, ost]) => ({
    breite: (ost - west) * 111_320 * Math.cos((sued + nord) * Math.PI / 360),
    tiefe: (nord - sued) * 111_320,
  });
  const position = ([lat, lon], region) => {
    const [sued, west, nord, ost] = region.bbox;
    const { breite, tiefe } = masse(region.bbox);
    return [((lon - west) / (ost - west) - 0.5) * breite, ((nord - lat) / (nord - sued) - 0.5) * tiefe];
  };
  const weltmass = masse(oental.bbox);
  const grenzlage = [0, masse(fahlmoos.bbox).tiefe / 2 - 2];
  const ankunftsort = ankunft(oental, fahlmoos.id, weltmass.breite, weltmass.tiefe);
  assert.equal(fahlmoos.nachbarn.find(nachbar => nachbar.seite === 'sued')?.region, oental.id);
  assert.equal(oental.nachbarn.find(nachbar => nachbar.seite === 'nord')?.region, fahlmoos.id);

  const huelle = (region, ort, zusatz = {}) => {
    const spiel = { ...LEERER_STAND, held: STANDARD_HELD, region: region.id, position: ort, ...zusatz };
    const h = verpacke(spiel, new Date(0));
    const offen = oeffne(h, ergaenzeStand);
    assert.equal(offen.art, 'ok', JSON.stringify(offen));
    assert.deepEqual(offen.huelle.spiel.position, ort);
    assert.equal(offen.huelle.spiel.region, region.id);
    assert(offen.huelle.spiel.held, 'Browserfixture benötigt eine gewählte Figur');
    const { breite, tiefe } = masse(region.bbox);
    assert(Math.abs(ort[0]) <= breite / 2 && Math.abs(ort[1]) <= tiefe / 2, 'Fixture liegt außerhalb der Karte');
    return h;
  };
  const brutmutter = Regent.parse(await json('content/regenten/' + fahlmoos.regent + '.json'));
  assert.equal(brutmutter.id, 'brutmutter');
  assert.equal(brutmutter.region, fahlmoos.id);
  const gelege = position(brutmutter.ort, fahlmoos);
  const aussen = huelle(fahlmoos, [moor.x, moor.z]);
  const flussvater = Regent.parse(await json('content/regenten/flussvater.json'));
  const protokoll = await json('content/fragmente/gespraeche/flussvater-protokoll.json');
  const [x, z] = position(flussvater.ort, oental);
  const amWehr = sieg => huelle(oental, [x, z + 12], {
    fragmente: ['stauwehr'],
    regenten: sieg ? [flussvater.id] : [],
    besiegt: sieg ? ['regent:' + flussvater.id] : [],
    beutel: { ...LEERER_STAND.beutel, ...Object.fromEntries(flussvater.reinkulturen.map(id => [id, 1])) },
  });
  const bote = await json('content/wanderfiguren/bote-erbe.json');
  const werkstor = Ort.parse(await json('content/orte/werk-schichtbuch.json'));
  const wirt = Ort.parse(await json('content/orte/dorf-wirt.json'));
  const schuppen = Ort.parse(await json('content/orte/schuppen-nordufer.json'));
  const torfstadel = Ort.parse(await json('content/orte/torfstadel.json'));
  const hinterauer = Ort.parse(await json('content/orte/torfhuette-stecherin.json'));
  const anreise = await json('content/orte/torfstadel/ankunft.json');
  const heilweg = await json('content/orte/torfhuette-stecherin/heilweg.json');
  const aufwachpunkt = position(torfstadel.ort, fahlmoos).map((wert, i) => wert + torfstadel.aufwachen[i]);
  const { vermerkeReise } = await quelle('src/spiel/wiederaufnahme.ts');
  const aufwachreise = huelle(oental, [0, 0], { letzteZuflucht: torfstadel.id, talwandel: true });
  const quellbeleg = JSON.stringify([[schluessel(1, 'aktuell'), JSON.stringify(aufwachreise)]]);
  let merkmal;
  const aufwachsuche = vermerkeReise({ setItem: (key, wert) => { merkmal = [key, wert]; } },
    { pathname: '/', search: '?region=fahlmoos&aufwachen=' + torfstadel.id, hash: '' },
    { platz: 1, von: oental.id, nach: fahlmoos.id, quellbeleg }, 'aufwachprobe');
  const saalpunkt = position(saal.ort, oental).map((wert, i) => wert + saal.aufwachen[i]);
  const zug = await json('content/fahlmoos-zuwanderung.json');
  const vorZug = (rest, geheilt) => huelle(fahlmoos, [-532.2, 574.6], {
    letzteZuflucht: torfstadel.id, fragmente: ['diensthuette-hochrunst'], orte: [torfstadel.id, hinterauer.id],
    besiegt: zug.bestand.filter(id => !rest || id !== zug.erreichbar[0]),
    ...(geheilt ? { regenten: [flussvater.id], geheilt: [flussvater.id] } : {}),
    auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'angenommen' },
  });
  const werkErledigt = {
    regenten: [flussvater.id], geheilt: [flussvater.id], talwandel: true,
    fragmente: ['stauwehr', protokoll.id], orte: [saal.id, werkstor.id],
    auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'abgeholt', 'was-danach-waechst': 'abgeholt' },
  };
  const moordaten = await json('tools/mess/moorweg-punkte.json');
  const abHuette = moordaten.abschnitte[0].bis;
  assert.equal(moordaten.abschnitte[0].id, hinterauer.id);
  const moorweg = async () => {
    // Die Geländeprobe löst die Vite-Inhalte über eigene Node-Hooks auf.
    // Derselbe Aufruf wie bei der CPU-Abnahme hält diese Hooks aus dem Browserlauf.
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const { spielwegAusAbschnitten } = await import('./spielweg.mjs');
    const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'tools/mess/moorweg-probe.ts']);
    const { punkte, halte } = spielwegAusAbschnitten(JSON.parse(stdout));
    return { punkte: punkte.slice(abHuette), blick: 0, halte: Object.fromEntries(
      Object.entries(halte).filter(([nr]) => Number(nr) > abHuette).map(([nr, h]) => [Number(nr) - abHuette, h])) };
  };
  // Altbestand nach dem Sieg ohne Flussheilung. Die zweite Reinigung gehört ins Œntal.
  const eiprobe = (region, ort, fertig) => huelle(region, ort, {
    begegnungen: fertig ? [{ art: 'gereinigt', gegnerId: zug.quellen[0].id, region: oental.id, x: -366, z: -1855, zeit: 2 }] : [],
    gefangen: zug.bestand.filter(id => id !== zug.erreichbar[0]),
    gereinigt: fertig ? [zug.erreichbar[0], zug.quellen[0].id] : [zug.erreichbar[0]],
    regenten: [flussvater.id], besiegt: ['regent:flussvater'], talwandel: true,
    beutel: { 'regelkarte-inkubator': 1 }, marke: { ladung: fertig ? 2 : 3 },
    letzteZuflucht: torfstadel.id, fragmente: ['diensthuette-hochrunst'], orte: [torfstadel.id, hinterauer.id],
    auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'angenommen' },
  });
  const { fuelleMarke } = await quelle('src/spiel/marke.ts');
  const nachWehr = {
    marke: fuelleMarke({ regenten: [flussvater.id], gereinigt: [] }),
    regenten: [flussvater.id], besiegt: ['regent:flussvater'], talwandel: true,
    gefangen: wehrteam.slice(1).map(t => t.id),
    team: wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' })),
    fragmente: ['diensthuette-hochrunst'], letzteZuflucht: torfstadel.id, orte: [torfstadel.id],
  };
  const moorrand = masse(fahlmoos.bbox);
  // Letzte freie Anlaufstrecke zur Kirchenruine, aus dem gegangenen Saalweg.
  const fundweg = [[-257.590159, -1780.286625], [-263, -1782.4], [-281, -1788.9]];
  const fundabstand = punkt => Math.hypot(...position(opferstock.ort, oental).map((wert, i) => wert - punkt[i]));
  assert.equal(opferstock.region, oental.id);
  assert(fundweg.slice(0, -1).every(punkt => fundabstand(punkt) > 12) && fundabstand(fundweg.at(-1)) < 8,
    'Der Weg beginnt außerhalb des Leseradius und endet darin');
  const staende = {
    eimischweg: huelle(oental, ankunftsort, {
      ...eiprobe(oental, ankunftsort, true).spiel, gereinigt: [zug.quellen[0].id],
    }),
    eirast: huelle(fahlmoos, moordaten.punkte[abHuette], {
      ...eiprobe(fahlmoos, moordaten.punkte[abHuette], false).spiel,
      gefangen: [], besiegt: ['regent:flussvater', ...zug.bestand.filter(id => id !== zug.erreichbar[0])],
    }),
    eiersatz: huelle(oental, ankunftsort, {
      ...eiprobe(oental, ankunftsort, false).spiel, besiegt: ['regent:flussvater', zug.quellen[0].id], marke: { ladung: 0 },
    }),
    eiaufbruch: eiprobe(fahlmoos, moordaten.punkte[abHuette], false),
    eisuche: eiprobe(oental, ankunftsort, false),
    eiheimweg: eiprobe(oental, ankunftsort, true),
    eiabgabe: eiprobe(fahlmoos, ankunft(fahlmoos, oental.id, moorrand.breite, moorrand.tiefe), true),
    moorweiter: huelle(fahlmoos, moordaten.punkte[abHuette], nachWehr),
    moorkader: huelle(fahlmoos, moordaten.punkte.at(-1), {
      ...nachWehr, orte: [torfstadel.id, hinterauer.id], gereinigt: zug.erreichbar.slice(0, 2),
      auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'abgeholt', 'was-unter-dem-torf-bruetet': 'angenommen' },
      beutel: { ...LEERER_STAND.beutel, 'regelkarte-inkubator': 1, 'eiprobe-rein': 1 },
      marke: { ladung: nachWehr.marke.ladung - 2 },
    }),
    moorgelege: huelle(fahlmoos, moordaten.punkte[abHuette], {
      fragmente: ['diensthuette-hochrunst'], letzteZuflucht: torfstadel.id, orte: [torfstadel.id],
    }),
    mooraufbruch: huelle(oental, position(werkstor.ort, oental), {
      ...werkErledigt, auftraege: { ...werkErledigt.auftraege, 'was-danach-waechst': 'angenommen' },
    }),
    moorgrenze: huelle(oental, [0, -weltmass.tiefe / 2 + 2], werkErledigt),
    moorheimkehr: huelle(fahlmoos, grenzlage, {
      ...werkErledigt, regenten: [flussvater.id, brutmutter.id], geheilt: [flussvater.id, brutmutter.id],
      letzteZuflucht: torfstadel.id, orte: [...werkErledigt.orte, torfstadel.id, hinterauer.id],
      auftraege: { ...werkErledigt.auftraege, 'wenn-die-brutwaerme-nachlaesst': 'abgeholt' },
    }),
    molchzug: vorZug(false, false),
    molchrest: vorZug(true, false),
    molchsperre: vorZug(false, true),
    // Vor D240 waren die drei Abholungen schon möglich, ohne Proben im Beutel zu erhalten.
    altproben: huelle(oental, [x, z + 12], {
      fragmente: ['stauwehr'],
      regenten: [flussvater.id], besiegt: ['regent:' + flussvater.id],
      auftraege: {
        'was-der-tresen-weiss': 'abgeholt', 'nach-vorher-schmecken': 'abgeholt', 'was-am-stollen-steht': 'abgeholt',
      },
    }),
    // Abgeholte Aufträge mit allen Nachweisen, aber ohne Proben im Beutel.
    moorproben: huelle(fahlmoos, [gelege[0], gelege[1] + 8], {
      regenten: [oental.regent, brutmutter.id],
      besiegt: ['regent:' + oental.regent, 'regent:' + brutmutter.id],
      geheilt: [oental.regent], gereinigt: ['myzelmolch:110:242', 'myzelmolch:151:252'],
      fragmente: ['diensthuette-hochrunst'],
      auftraege: {
        'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'abgeholt', 'was-unter-dem-torf-bruetet': 'abgeholt',
      },
    }),
    wegkarte: huelle(fahlmoos, [-532.2, 574.6]),
    molchrueckkehr: huelle(fahlmoos, [518.35, -850.29], {
      letzteZuflucht: saal.id, fragmente: ['diensthuette-hochrunst'], talwandel: true,
    }),
    'wirt-fokus': huelle(oental, [696, -660], { fragmente: ['pegellatte'] }),
    spind: huelle(oental, [440.50, -1237.54], { fragmente: ['absetzbecken'] }),
    'spind-zu': huelle(oental, [440.50, -1237.54]),
    altadresse: huelle(oental, position(torfstadel.ort, fahlmoos), { fragmente: ['stauwehr'] }),
    moorfurt: huelle(fahlmoos, [-457.291138, 527.659017], { beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 } }),
    moorlot: huelle(fahlmoos, [1225.427816, 1700.152629], { beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 } }),
    wehrfurt: huelle(oental, [1120.75, 845.25], { beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 } }),
    teichlot: huelle(oental, [-185.761052, -741.433756], { beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 } }),
    tauchgang: huelle(oental, [169.960163, -1533.9896], {
      fragmente: ['absetzbecken', 'boot-kieloben'], beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 },
    }),
    tauchrast: huelle(oental, [440.50, -1237.54], {
      fragmente: ['absetzbecken', 'boot-kieloben'], beutel: { ...LEERER_STAND.beutel, tauchzeug: 1 },
      orte: [schuppen.id], tauchluft: { liter: 97, fuellung: 2 },
    }),
    beckenrast: huelle(oental, [440.50, -1237.54], {
      regenten: [flussvater.id], besiegt: ['regent:' + flussvater.id],
      fragmente: ['absetzbecken'], orte: [schuppen.id],
    }),
    beckenoffline: huelle(oental, [178.09, -1538.62], { fragmente: ['absetzbecken'] }),
    beckenweg: huelle(oental, [204.352102, -1564.402355], { fragmente: ['absetzbecken'] }),
    talrast: huelle(fahlmoos, [-532.2, 574.6], { besiegt: ['regent:' + flussvater.id] }),
    aufwachreise,
    // Alter Spielstand mit technischem Sieg und zwei bereits gereinigten Vorkommen.
    torfkern: huelle(fahlmoos, position(hinterauer.ort, fahlmoos), {
      besiegt: ['regent:' + brutmutter.id], gereinigt: ['myzelmolch:110:242', 'myzelmolch:151:252'],
      fragmente: ['diensthuette-hochrunst'], auftraege: { 'die-karte-hinter-glas': 'angenommen' },
    }),
    regentenwahl: amWehr(false),
    'regentenwahl-pad': amWehr(false),
    reiseneustart: huelle(fahlmoos, grenzlage),
    sitzungsfehler: huelle(fahlmoos, grenzlage),
    // Wegknoten zwischen Pfad und Wirtschaftsweg. Der frühere Pfahl lag außer Reichweite.
    stadelwandel: huelle(fahlmoos, [-532.2, 574.6], {
      regenten: [flussvater.id, brutmutter.id], geheilt: [flussvater.id, brutmutter.id],
      talwandel: true, orte: [torfstadel.id, hinterauer.id],
      auftraege: { 'wenn-die-brutwaerme-nachlaesst': 'abgeholt' },
    }),
    torfstadel: huelle(fahlmoos, [-532.2, 574.6]),
    'hinterauer-bericht': huelle(fahlmoos, position(hinterauer.ort, fahlmoos), {
      orte: [hinterauer.id], regenten: [oental.regent, brutmutter.id], geheilt: [oental.regent, brutmutter.id],
      besiegt: ['regent:' + brutmutter.id], auftraege: {
        'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'abgeholt', 'was-unter-dem-torf-bruetet': 'abgeholt',
      },
    }),
    stadelabbruch: huelle(fahlmoos, [-532.2, 574.6], {
      regenten: [flussvater.id], besiegt: ['regent:flussvater'], marke: { ladung: 0 },
      letzteZuflucht: saal.id, orte: [torfstadel.id, saal.id],
      team: [{ kreatur: 'grathorn', stufe: 3, kp: 7, erfahrung: 0, zustand: 'rein' }],
    }),
    molchschutz: huelle(fahlmoos, [627.757157, -421.421123], {
      regenten: [flussvater.id], geheilt: [flussvater.id], marke: { ladung: 0 },
      besiegt: zug.bestand.filter(id => !zug.erreichbar.includes(id)),
      letzteZuflucht: torfstadel.id, orte: [torfstadel.id, hinterauer.id],
    }),
    nordmolch: huelle(oental, [-366.29259, -1852.64589], {
      gefangen: zug.bestand, fragmente: ['diensthuette-hochrunst'], orte: [torfstadel.id, hinterauer.id],
      auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'angenommen' },
    }),
    dienstkarte: huelle(fahlmoos, [351.763822, -687.185397], { letzteZuflucht: torfstadel.id, orte: [torfstadel.id] }),
    wildabstand: huelle(fahlmoos, [627.757157, -421.421123], {
      letzteZuflucht: torfstadel.id, fragmente: ['diensthuette-hochrunst'], orte: [torfstadel.id, hinterauer.id],
      auftraege: { 'die-karte-hinter-glas': 'abgeholt', 'ein-gelege-ohne-fahl': 'angenommen' },
      beutel: { ...LEERER_STAND.beutel, 'regelkarte-inkubator': 1 },
    }),
    hinterauer: huelle(fahlmoos, position(hinterauer.ort, fahlmoos), { fragmente: ['diensthuette-hochrunst'] }),
    reinigung: amWehr(false),
    spaetheilung: amWehr(true),
    verlauf: huelle(fahlmoos, grenzlage),
    ankunftsfehler: huelle(fahlmoos, grenzlage),
    kulturweg: huelle(oental, [696, -660], {
      orte: [wirt.id, werkstor.id], fragmente: ['stauwehr', 'absetzbecken', 'oberstollen'],
      beutel: { 'saatgut-rein': 1, 'katalysator-v3': 1 },
      auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen',
        'nach-vorher-schmecken': 'abgeholt', 'was-am-stollen-steht': 'abgeholt', 'was-der-tresen-weiss': 'angenommen' },
    }),
    'bote-heimkehr': huelle(oental, position(bote.stationen[2].ort, oental), {
      regenten: [flussvater.id, brutmutter.id], geheilt: [flussvater.id, brutmutter.id],
      talwandel: true, orte: ['wanderfigur-bote-erbe:2'], auftraege: {
        'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'abgeholt', 'was-danach-waechst': 'abgeholt',
      },
    }),
    wehrsieg: huelle(oental, [1076, 880], {
      orte: [saal.id, wirt.id, werkstor.id], letzteZuflucht: saal.id, fragmente: ['stauwehr','pegellatte','absetzbecken','oberstollen','saatkammer'],
      beutel: { 'saatgut-rein': 1, 'katalysator-v3': 1, 'wasserprobe-quell': 1 },
      auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen', 'die-letzte-kerbe': 'abgeholt',
        'nach-vorher-schmecken': 'abgeholt', 'was-am-stollen-steht': 'abgeholt', 'was-der-tresen-weiss': 'abgeholt' },
      gefangen: wehrteam.slice(1).map(t => t.id),
      team: wehrteam.map(({ kreatur, stufe, kp }) => ({ kreatur, stufe, kp, erfahrung: 0, zustand: 'rein' })),
    }),
    werkbericht: huelle(oental, position(werkstor.ort, oental), {
      regenten: [flussvater.id], geheilt: [flussvater.id], fragmente: ['stauwehr', protokoll.id],
      auftraege: { 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'angenommen' },
    }),
    werkstor: huelle(oental, position(werkstor.ort, oental), {
      besiegt: ['regent:' + flussvater.id], fragmente: ['stauwehr'], talwandel: true,
    }),
    heimkehr: huelle(oental, position(saal.ort, oental), {
      regenten: [flussvater.id], orte: [saal.id], fragmente: ['stauwehr'],
      auftraege: { 'die-letzte-kerbe': 'abgeholt', 'das-stehende-wasser': 'abgeholt', 'was-im-stau-liegt': 'abgeholt' },
    }),
    start: undefined,
    startpad: undefined,
    magd: huelle(oental, position(magd.ort, oental)),
    fund: huelle(oental, position(fund.ort, oental)),
    fundposition: huelle(oental, fundweg[0], {
      ...nachWehr, letzteZuflucht: saal.id,
    }),
    siegrast: huelle(oental, position(saal.ort, oental), {
      orte: [saal.id], regenten: [flussvater.id], besiegt: ['regent:' + flussvater.id],
      fragmente: ['stauwehr'], beutel: { 'wasserprobe-quell': 1 },
    }),
    heilrast: huelle(oental, position(saal.ort, oental), {
      orte: [saal.id], regenten: [flussvater.id], geheilt: [flussvater.id],
      fragmente: ['stauwehr', protokoll.id],
    }),
    rast: huelle(oental, position(saal.ort, oental), { regenten: [oental.regent], orte: [saal.id] }),
    speicherfehler: aussen,
    editor: aussen,
    hinreise: huelle(oental, [0, -weltmass.tiefe / 2 + 2]),
    rueckreise: huelle(fahlmoos, grenzlage),
    offline: aussen,
    // Die besiegte Brutmutter wartet auf die Rückkehr mit allen drei Proben.
    brutmutter: huelle(fahlmoos, [gelege[0], gelege[1] + 8], {
      regenten: [oental.regent, brutmutter.id],
      besiegt: ['regent:' + oental.regent, 'regent:' + brutmutter.id],
      geheilt: [oental.regent],
      beutel: { ...LEERER_STAND.beutel, ...Object.fromEntries(brutmutter.reinkulturen.map(id => [id, 1])) },
    }),
  };
  const altstand = await json('tests/staende/v1-oental-unterwegs.json');
  const altladung = oeffne(altstand, ergaenzeStand);
  assert(altladung.art === 'ok' && altladung.huelle.spiel.region === oental.id);
  const aktuell = schluessel(1, 'aktuell'), rast = schluessel(1, 'rast');
  const neuerStand = { format: FORMAT, version: AKTUELLE_VERSION + 1,
    geschrieben: new Date(0).toISOString(), spiel: altstand };
  assert.equal(oeffne(neuerStand, ergaenzeStand).art, 'neuer');
  const offlineFassungen = {
    offlinealtstand: { saetze: [{ key: ALTER_SCHLUESSEL, value: altstand }],
      schluessel: [ALTER_SCHLUESSEL, aktuell, rast], erwartet: [altstand, null, null] },
    offlineneuerstand: { saetze: [{ key: aktuell, value: neuerStand }, { key: rast, value: altstand }],
      schluessel: [aktuell, rast], erwartet: [neuerStand, altstand] },
  };
  // Die lange Probe geht von derselben Nordgrenze aus, ohne Standortwechsel nach der Ankunft.
  const torfweg = async () => {
    const { entpackeWelt } = await quelle('src/world/osm.ts');
    const welt = entpackeWelt((await json('public/world/fahlmoos.json')).welt);
    const knoten = (nr, art, von, bis) => {
      const weg = welt.wege[nr];
      assert.equal(weg.art, art);
      const punkte = weg.punkte.map(p => position(p, fahlmoos));
      const finde = ([x, z]) => punkte.findIndex(([a, b]) => Math.hypot(x - a, z - b) < 0.3);
      const a = finde(von), b = finde(bis);
      assert(a >= 0 && b >= 0 && a !== b, 'Kartierte Abzweigung fehlt auf Weg ' + nr);
      return a < b ? punkte.slice(a, b + 1) : punkte.slice(b, a + 1).reverse();
    };
    const strasse = [-188.1, 1767.3], einmuendung = [-249.6, 1764.2];
    const gabel = [-164.7, 942.1], filzen = [-488.9, 602.1], zufahrt = [-537.3, 580.5];
    const punkte = [ankunft(fahlmoos, oental.id, masse(fahlmoos.bbox).breite, masse(fahlmoos.bbox).tiefe),
      ...knoten(7, 'unclassified', strasse, einmuendung),
      ...knoten(40, 'track', einmuendung, gabel).slice(1),
      ...knoten(184, 'track', gabel, filzen).slice(1),
      ...knoten(65, 'track', filzen, zufahrt).slice(1)];
    const [x, z] = position(torfstadel.ort, fahlmoos);
    assert(Math.hypot(punkte.at(-1)[0] - x, punkte.at(-1)[1] - z) < 7);
    return punkte;
  };
  const feldbuch = huelle(oental, staende.kulturweg.spiel.position, {
    ...staende.kulturweg.spiel, beutel: { ...staende.kulturweg.spiel.beutel, kraeutersud: 2 },
  });
  return {
    offlineFassungen, padBSchwelle, talwegProfil: () => talwegProfil(quelle),
    wirt, zug, werkstor, schuppen, schuppenort: position(schuppen.ort, oental), heilweg, aufwachpunkt, aufwachsuche, merkmal, saalpunkt,
    torfraster: async () => ({ ...masse(fahlmoos.bbox), kante: (await quelle('src/world/lod.ts')).KACHEL }),
    moorweg, staende: { ...staende,
      'wirt-pad-akkord': staende['wirt-fokus'], 'fund-pad-rueckkehr': staende.fund, 'talweg-steuerung': staende.start,
      'feldbuch-gross': feldbuch, 'feldbuch-klein': feldbuch, moorkapitel: staende.moorgelege, wirtwechsel: staende['wirt-fokus'], weltabriss: staende['wirt-fokus'],
      wehrwechsel: huelle(oental, [1076, 880], {
        ...staende.wehrsieg.spiel, beutel: { ...staende.wehrsieg.spiel.beutel, kraeutersud: 2 },
      }),
      wehrtasten: staende.wehrsieg, wehrpad: staende.wehrsieg, kartenfokus: staende.kulturweg, spindweg: staende['spind-zu'], zweittab: staende['wirt-fokus'],
      zweittaboffline: staende['wirt-fokus'], zweitreise: staende.hinreise, leerstart: staende.wegkarte, platzwechsel: staende.wegkarte, 'menue-seiten': staende.wegkarte, 'menue-pad': staende.wegkarte, 'menue-tasten': staende.wegkarte, 'wirt-tasten': staende['wirt-fokus'], menuepause: staende.wegkarte, schmalekarte: staende.wegkarte, zieloffline: staende.hinreise, sitzungslesefehler: staende.hinreise, doppelsperre: staende.hinreise, beckenabbruch: staende.beckenrast, torfweg: staende.hinreise, tageslauf: staende.hinreise,
      aufwachfehler: staende.molchrueckkehr, aufwachschreibung: staende.molchrueckkehr,
      umweltsturz: staende.molchrueckkehr, sturzschreibung: staende.molchrueckkehr,
      ankunftszuflucht: staende.aufwachreise, offlineheimkehr: staende.moorgrenze },
    lichtOental: licht.felder.filter(feld => feld.region === oental.id)
      .map(({ id, version }) => '/ortlicht/' + id + '.bin?v=' + version),
    torfweg, saal, magd, fund, fundweg, opferstock, torfstadel, hinterauer, anreise, begruessung, lichtpfade, ankunftsort,
    brutmutter, flussvater, protokoll,
    hinfahrt: ankunft(fahlmoos, oental.id, masse(fahlmoos.bbox).breite, masse(fahlmoos.bbox).tiefe),
    startposition: position(start.ort, oental),
    platz3: [schluessel(3, 'aktuell'), schluessel(3, 'rast')],
    platz2: [schluessel(2, 'aktuell'), schluessel(2, 'rast')],
    schluessel: [schluessel(1, 'aktuell'), schluessel(1, 'rast')],
  };
}

/** Nur Dateien aus dem vorhandenen Build. Auch Browseranfragen an Fremdhosts enden hier. */
export async function bereitstellen(dist, verlaufcache, anschluss = 0) {
  const wurzel = await realpath(dist);
  for (const datei of ['index.html', 'sw.js', 'manifest.webmanifest']) {
    assert((await stat(resolve(wurzel, datei))).isFile(), 'Produktionsbuild fehlt: ' + datei);
  }
  let netzErlaubt = true;
  let ursprung;
  const server = createServer(async (anfrage, antwort) => {
    try {
      if (!anfrage.url?.startsWith('/') || anfrage.url.startsWith('//')
        || anfrage.headers.host !== new URL(ursprung).host) {
        antwort.writeHead(403).end();
        return;
      }
      if (!netzErlaubt) { antwort.writeHead(503).end(); return; }
      if (!['GET', 'HEAD'].includes(anfrage.method)) { antwort.writeHead(405).end(); return; }
      const pfad = decodeURIComponent(new URL(anfrage.url, ursprung).pathname);
      const ziel = resolve(wurzel, '.' + (pfad === '/' ? '/index.html' : pfad));
      if (!ziel.startsWith(wurzel + sep)) { antwort.writeHead(403).end(); return; }
      const datei = await realpath(ziel);
      if (!datei.startsWith(wurzel + sep)) { antwort.writeHead(403).end(); return; }
      const meta = await stat(datei);
      if (!meta.isFile()) { antwort.writeHead(404).end(); return; }
      antwort.writeHead(200, {
        'Content-Type': TYPEN[extname(datei)] ?? 'application/octet-stream',
        'Content-Length': meta.size,
        'Cache-Control': verlaufcache ? 'no-cache' : 'no-store',
      });
      if (anfrage.method === 'HEAD') antwort.end();
      else {
        const strom = createReadStream(datei);
        strom.on('error', () => antwort.destroy());
        antwort.on('close', () => strom.destroy());
        strom.pipe(antwort);
      }
    } catch (fehler) {
      if (antwort.headersSent) antwort.destroy();
      else antwort.writeHead(fehler.code === 'ENOENT' ? 404 : 400).end();
    }
  });
  server.on('connect', (_anfrage, socket) => socket.destroy());
  server.listen(anschluss, HOST);
  await once(server, 'listening');
  ursprung = 'http://' + HOST + ':' + server.address().port;
  return {
    ursprung,
    setzeNetz: erlaubt => { netzErlaubt = erlaubt; },
    schliesse: () => new Promise((ok, fehler) => server.close(e => e ? fehler(e) : ok())),
  };
}

function browserSpeicher(ursprung, schluessel, huelle, zweite = []) {
  if (!huelle && zweite.length === 0) return undefined;
  return { cookies: [], origins: [{ origin: ursprung, localStorage: [], indexedDB: [{
    name: DATENBANK, version: DB_VERSION, stores: [{
      name: LADEN, autoIncrement: false, indexes: [],
      records: [...(huelle ? schluessel.map(key => ({ key, value: huelle })) : []), ...zweite],
    }],
  }] }] };
}

export function liesFassungen(seite, schluessel) {
  return seite.evaluate(async ({ bank, version, laden, schluessel }) => {
    const db = await new Promise((ok, fehler) => {
      const oeffnen = indexedDB.open(bank, version);
      oeffnen.onupgradeneeded = () => oeffnen.transaction.abort();
      oeffnen.onsuccess = () => ok(oeffnen.result);
      oeffnen.onerror = () => fehler(oeffnen.error);
    });
    try {
      const tx = db.transaction(laden);
      const speicher = tx.objectStore(laden);
      return await Promise.all(schluessel.map(key => new Promise((ok, fehler) => {
        const lesen = speicher.get(key);
        lesen.onsuccess = () => ok(lesen.result ?? null);
        lesen.onerror = () => fehler(lesen.error);
      })));
    } finally { db.close(); }
  }, { bank: DATENBANK, version: DB_VERSION, laden: LADEN, schluessel });
}

/** Wartet auf veröffentlichte Daten, ohne einen erfolgreichen Commit aus einer Wartezeit abzuleiten. */
export async function warteFassungen(seite, daten, passt, beschreibung, zeitlimit = ZEITLIMIT) {
  const ende = Date.now() + zeitlimit;
  do {
    const fassungen = await liesFassungen(seite, daten.schluessel);
    if (passt(fassungen)) return fassungen;
    await kurzWarten(120);
  } while (Date.now() < ende);
  throw Error('Spielstand nicht bestätigt: ' + beschreibung);
}

async function naechstenPutAbbrechen(seite, key, methode = 'put') {
  await seite.evaluate(({ key, methode, bank, laden }) => {
    const original = IDBObjectStore.prototype[methode];
    IDBObjectStore.prototype[methode] = function (wert, schluessel) {
      const anfrage = original.call(this, wert, schluessel);
      if (this.name === laden && this.transaction.db.name === bank && schluessel === key) {
        IDBObjectStore.prototype[methode] = original;
        this.transaction.abort();
      }
      return anfrage;
    };
  }, { key, methode, bank: DATENBANK, laden: LADEN });
}

export const spielbar = async seite => {
  await seite.getByRole('button', { name: 'Menü', exact: true }).waitFor();
  await seite.locator('canvas').first().waitFor();
};
const seiteVerbergen = seite => seite.evaluate(() => window.dispatchEvent(new Event('pagehide')));

function amOrt(ist, soll, beschreibung) {
  assert(ist?.length === 2 && Math.hypot(ist[0] - soll[0], ist[1] - soll[1]) < 0.5,
    beschreibung + ': ' + JSON.stringify({ ist, soll }));
}

async function standardpad(seite) {
  // Wie die Ortsabnahme: Standard-Gamepad anstelle direkt gesendeter Pad-Tasten.
  await seite.evaluate(() => {
    const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const setze = (tasten, bilder = 4) => seite.evaluate(async ({ tasten, bilder }) => {
    navigator.getGamepads()[0].buttons.forEach((b, i) => { b.pressed = tasten.includes(i); b.value = Number(b.pressed); });
    for (let n = 0; n < bilder; n++) await new Promise(ok => requestAnimationFrame(ok));
  }, { tasten, bilder });
  const druck = async taste => { await setze([taste], 1); await setze([]); };
  return { setze, druck };
}

async function ueberDieGrenze(seite, taste, name, region, fehlerprobe = false, vorBestaetigung) {
  // Erst Eingaben senden, wenn die Szene aufgebaut ist. Die Diagnose bleibt aus.
  await warteAufSpielszene(seite);
  const ziel = seite.getByRole('button', { name });
  await seite.keyboard.down(taste);
  try { await ziel.waitFor({ timeout: 12_000 }); }
  finally { await seite.keyboard.up(taste); }
  const vorher = seite.url();
  const dialog = seite.getByRole('dialog', { name: /reisen\?/ });
  await seite.keyboard.press('f');
  await dialog.waitFor();
  const reisen = dialog.getByRole('button', { name: 'Reisen', exact: true });
  await seite.waitForFunction(() => document.querySelectorAll('[role="dialog"][aria-modal="true"] button:enabled').length === 2);
  assert(await dialog.getByText('Abbrechen', { exact: true }).evaluate(el => el === document.activeElement));
  await seite.keyboard.press('Escape');
  await ziel.waitFor();
  assert.equal(seite.url(), vorher);
  assert.equal(await seite.evaluate(() => sessionStorage.getItem('brachland.reise')), null);
  await ziel.click();
  if (vorBestaetigung) await vorBestaetigung();
  await reisen.click();
  if (region === null) return; // Fehlende Ablage. Das Quellfenster bleibt offen.
  await seite.waitForURL(url => url.searchParams.get('region') === region);
  if (fehlerprobe) return;
  await spielbar(seite);
}

async function amWehrHeilen({ seite, oeffne, daten }, spaet, fall = spaet ? 'spaetheilung' : 'reinigung') {
  const alt = daten.staende[fall];
  const { flussvater, protokoll } = daten;
  // Direkt reinigen geht seit D1802 nur noch nach der alten Regel.
  await oeffne(spaet ? '/' : '/?erloesen=0');
  await spielbar(seite);
  const direkt = seite.getByRole('button', { name: /Mit Reinkulturen reinigen/ });
  if (spaet) {
    await seite.getByRole('button', { name: 'Reinkulturen einsetzen' }).click();
  } else {
    await seite.getByRole('button', { name: 'Stellen', exact: true }).waitFor();
    await direkt.click();
  }
  const sprechen = seite.getByRole('button', { name: spaet ? 'Protokoll am Wehr lesen' : 'Flussvater ansprechen' });
  await sprechen.waitFor();
  const [heil, rast] = await warteFassungen(seite, daten,
    ([h]) => h?.spiel.geheilt?.includes(flussvater.id), 'Heilung am Wehr');
  assert.deepEqual(heil.spiel.regenten, [flussvater.id]);
  assert.deepEqual(heil.spiel.besiegt, alt.spiel.besiegt, 'Nur ein echter Sieg hat einen Siegschlüssel');
  assert.deepEqual(heil.spiel.beutel, { kraeutersud: 2 });
  assert.deepEqual(heil.spiel.fragmente, ['stauwehr'], 'Keine automatische Protokollvergabe');
  assert.notEqual(heil.spiel.talwandel, true);
  assert.deepEqual(rast, alt);
  if (spaet) await sprechen.click();
  else await seite.keyboard.press('f');
  const text = seite.getByRole('dialog', { name: protokoll.titel, exact: true });
  await text.getByText(protokoll.text, { exact: true }).waitFor();
  await warteFassungen(seite, daten, ([h]) => h?.spiel.fragmente.includes(protokoll.id), 'Protokoll gelesen');
  await oeffne();
  await seite.getByRole('button', { name: 'Protokoll erneut lesen' }).click();
  await text.getByRole('button', { name: 'Weiter' }).click();
  await seite.getByRole('button', { name: 'Menü', exact: true }).click();
  await seite.getByRole('button', { name: 'Heft', exact: true }).click();
  await seite.locator('summary').filter({ hasText: protokoll.titel }).click();
  await seite.locator('details[open]').getByText(protokoll.text, { exact: true }).waitFor();
  const [nachlesen] = await liesFassungen(seite, daten.schluessel);
  assert.deepEqual(nachlesen.spiel.fragmente, ['stauwehr', protokoll.id]);
  assert.deepEqual(nachlesen.spiel.beutel, heil.spiel.beutel);
}

async function rasteAmTorfstadel(seite, daten) {
  await seite.locator('[data-ort="torfstadel"]').waitFor();
  await seite.keyboard.press('f');
  const dialog = seite.getByRole('dialog', { name: daten.torfstadel.name });
  await dialog.getByText(daten.torfstadel.text, { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
  await warteFassungen(seite, daten, beide => beide.every(h =>
    h?.spiel.letzteZuflucht === daten.torfstadel.id && h.spiel.region === 'fahlmoos'), 'Torfstadel');
}

function beckenweg(start) {
  return [
    start, [441.203, -1234.744], [433.2, -1230.74],
    [397.2, -1274.74], [397.2, -1330.74], [361.2, -1370.74], [321.2, -1410.74],
    [281.2, -1450.74], [249.2, -1494.74], [213.2, -1534.74],
    [204.352102, -1564.402355], [191, -1551.29], [177.46, -1537.99],
  ];
}

/** Vom Schuppen zur D614-Querung mit wirklicher Steuerung, ohne Sprung oder Szenenwechsel. */
async function beckenNachRastImSpiel({ seite, oeffne, daten, kontext, server, fehlanfragen, warnungen }, abbruch) {
  const { bereiteSpielweg, laufeSpielweg } = await import('./hofwestroute.mjs');
  const { laufzeiten } = await import('./bildzeiten.mjs');
  const punkte = beckenweg(daten.staende.beckenrast.spiel.position);
  const alltag = process.env.MESS_SPIELBECKEN === '1';
  const fern = alltag || process.env.MESS_FERNPEGEL === '1';
  await oeffne(alltag ? '/' : '/?region=oental&weltlook=1&beckenprobe=stand' + (fern ? '&beckenfern=1' : ''));
  await spielbar(seite);
  // Während des Funddialogs pausiert die Szene mitsamt dem Kachelaufbau.
  // Deshalb erst lesen und danach wie bisher auf die volle Ladezeit warten.
  await schliesseFund(seite, 'Unter dem Boot');
  await warteFassungen(seite, daten, ([h]) => h?.spiel.fragmente.includes('boot-kieloben'), 'Boot gelesen');
  await seite.keyboard.press('F3');
  await seite.getByText(/Ladezeit/).first().waitFor();
  await seite.keyboard.press('F3');
  if (alltag) assert.equal(new URL(seite.url()).search, '', 'Kein Prüfparameter im regulären Spiel');
  const start = await liesFassungen(seite, daten.schluessel);
  assert(start.every(h => h.spiel.talwandel !== true));
  const figur = await seite.evaluateHandle(([x, z]) => window.__szene.children.find(o =>
    o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8), punkte[0]);
  const pegelLesen = () => seite.evaluate(() => {
    const hoehen = [];
    window.__szene.traverseVisible(o => {
      if (o.name === 'Absetzbecken' && o.isMesh) hoehen.push(o.geometry.attributes.position.getY(0));
    });
    return hoehen;
  });
  // Erst bei Freigabe der Nahkacheln gibt es ein Netz. Seine Abwesenheit belegt keinen Pegel.
  const amSchuppen = fern ? await pegelLesen() : [];
  if (fern && amSchuppen.length) {
    assert.equal(amSchuppen.length, 1);
    assert(Math.abs(amSchuppen[0] - 45.851) < 0.02);
  }
  const ort = seite.locator('[data-ort="schuppen-nordufer"]');
  await ort.waitFor();
  await seite.keyboard.press('f');
  const dialog = seite.getByRole('dialog', { name: daten.schuppen.name });
  if (abbruch) await naechstenPutAbbrechen(seite, daten.schluessel[1]);
  await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
  if (abbruch) {
    await seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' }).waitFor();
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.notEqual(stand.spiel.talwandel, true);
    assert.deepEqual(rast, start[1]);
  } else {
    await warteFassungen(seite, daten, beide => beide.every(h =>
      h?.spiel.talwandel === true && h.spiel.letzteZuflucht === daten.schuppen.id), 'Bestätigter Talwandel');
  }
  await dialog.waitFor({ state: 'hidden' });
  if (fern) {
    // Auf den Szenencommit warten, ohne die Figur zu bewegen.
    await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
    const nachRast = await pegelLesen();
    const [x, , z] = await figur.evaluate(o => o.position.toArray());
    console.log('Fernpegel am Schuppen', { x, z, amSchuppen, nachRast, abbruch });
    assert(Math.hypot(x - punkte[0][0], z - punkte[0][1]) < 0.8);
    if (alltag) assert.equal(amSchuppen.length, 1, 'Reguläres Becken schon am Schuppen aufgebaut');
    if (amSchuppen.length || nachRast.length) {
      assert.equal(nachRast.length, 1);
      assert(Math.abs(nachRast[0] - (abbruch ? 45.851 : 44.701)) < 0.02);
    } else console.log('Keine Nahkacheln am Schuppen, Fernpegel nicht belegt.');
  }
  // Erst vom Schuppen wegdrehen. Zwei Mauszüge wie im Spiel, ohne die Kamera zu setzen.
  for (let i = 0; i < 2; i++) {
    await seite.mouse.move(800, 240);
    await seite.mouse.down();
    await seite.mouse.move(336, 240, { steps: 24 });
    await seite.mouse.up();
  }
  await bereiteSpielweg(seite, { punkte, blick: 928 / 320 }, 195000);
  const fortschritt = setInterval(() => {
    void seite.evaluate(() => {
      const weg = window.__hofwestroute;
      return [weg.wegpunkte.length, ...weg.bilder.at(-1)?.slice(1) ?? []];
    }).then(([nr, x, z]) => console.log('Becken bis Wegpunkt', nr, 'bei', x, z), () => {});
  }, 30000);
  const lauf = await laufeSpielweg(seite, 200000).finally(() => clearInterval(fortschritt));
  console.log('Beckenweg ab Schuppen', { abbruch, erreicht: lauf.wegpunkte.length,
    ziel: punkte.length - 1, zeiten: laufzeiten(lauf.bilder) });
  if (lauf.fehler) console.log((await seite.locator('body').innerText()).slice(0, 320));
  assert.equal(lauf.fehler, null);
  assert.equal(lauf.wegpunkte.length, punkte.length - 1);
  await seite.waitForTimeout(800);
  const [x, y, z] = await figur.evaluate(o => o.position.toArray());
  await figur.dispose();
  const pegel = await pegelLesen();
  console.log('Am Pegel', { x, y, z, pegel });
  // Erst nach Ende der Zeitmessung aufnehmen. Frühere Vergleichsbilder bleiben erhalten.
  const bild = (alltag ? '.cache/bilder/D628/' : fern ? '.cache/bilder/D624/' : '.cache/bilder/D618/') + (abbruch ? 'Vorher-' : 'Nachher-') + Date.now() + '.png';
  await seite.evaluate(text => {
    const schild = document.createElement('div');
    schild.textContent = text;
    schild.style.cssText = 'position:fixed;right:14px;bottom:15px;z-index:9999;color:#fff;background:#121715ef;' +
      'font:600 14px system-ui;padding:7px 10px;border-radius:4px';
    document.body.appendChild(schild);
  }, abbruch ? 'Vorher · Rast abgebrochen' : 'Nachher · Rast bestätigt');
  await seite.screenshot({ path: bild });
  console.log('Beckenbild', bild);
  assert.equal(pegel.length, 1, 'Genau eine Beckenfläche im Nahbereich');
  assert(Math.abs(pegel[0] - (abbruch ? 45.851 : 44.701)) < 0.02);
  assert(Math.hypot(x - 177.46, z + 1537.99) < 1);
  if (abbruch) assert(Math.abs(y - 44.701) < 0.05, 'Schwimmen am hohen Spiegel');
  else assert(y < 44.35 && y > 43.65, 'Waten auf der Sohle am niedrigen Spiegel');
  const beide = await liesFassungen(seite, daten.schluessel);
  assert(beide.every(h => (h.spiel.talwandel === true) === !abbruch));
  if (abbruch) assert.deepEqual(beide[1], start[1]);
  if (!alltag) return;

  // Die Sicherung muss nach einer echten Seitentrennung auch ohne Netz dieselbe Sohle liefern.
  await seiteVerbergen(seite);
  await warteFassungen(seite, daten, ([h]) => h?.spiel.position
    && Math.hypot(h.spiel.position[0] - x, h.spiel.position[1] - z) < 0.5, 'Uferposition vor Offline-Fortsetzung');
  await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
  await seite.goto('about:blank');
  const bis = fehlanfragen.length, bisWarnung = warnungen.length;
  server.setzeNetz(false);
  try {
    await kontext.setOffline(true);
    const antwort = await oeffne();
    assert(antwort.fromServiceWorker(), 'Becken muss offline im Spiel erreichbar sein');
    await spielbar(seite);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.waitForLoadState('networkidle');
    const nachLaden = await pegelLesen();
    assert.equal(nachLaden.length, 1);
    assert(Math.abs(nachLaden[0] - pegel[0]) < 0.001);
    const ist = await seite.evaluate(([x, z]) => window.__szene.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8)?.position.toArray(), [x,z]);
    console.log('Offline am Pegel', { ist, nachLaden });
    assert(ist && Math.abs(ist[1] - y) < 0.08, 'Wasser und Figur nach Fortsetzung auf gleicher Höhe');
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.talwandel === true, !abbruch);
    assert.deepEqual(rast, beide[1]);
    assert.deepEqual(fehlanfragen.slice(bis), []);
    assert.deepEqual(warnungen.slice(bisWarnung), []);
  } finally {
    server.setzeNetz(true);
    await kontext.setOffline(false);
  }
}

async function pruefeHeimweg(seite, titel, text) {
  await seite.getByRole('button', { name: 'Menü', exact: true }).click();
  await seite.getByRole('button', { name: 'Karte', exact: true }).click();
  await seite.getByRole('img', { name: 'Regionskarte' }).waitFor();
  const feld = seite.locator('[aria-labelledby="karten-wegtext"]');
  if (titel) {
    await feld.getByRole('heading', { name: titel, exact: true }).waitFor();
    await feld.locator('p').filter({ hasText: text }).waitFor();
  } else {
    assert.equal(await feld.count(), 0, 'Nach dem ersten Talwandel bleibt der Heimweg erledigt');
  }
  await seite.keyboard.press('Escape');
  await seite.getByRole('img', { name: 'Regionskarte' }).waitFor({ state: 'hidden' });
}

/** Nur die Fallhöhe ist vorgegeben. Die Physik löst die Niederlage aus.
 * Die Figur bleibt horizontal am Wildvorkommen. Keine Meldung wird von außen aufgerufen. */
async function sturzImMoor(seite, daten) {
  const [stand] = await liesFassungen(seite, daten.schluessel);
  assert(!stand.spiel.gesehen.includes('myzelmolch'));
  await seite.evaluate(async ([x, z]) => {
    const figuren = window.__szene.children.filter(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 1);
    if (figuren.length !== 1) throw Error('Keine eindeutige Figur am Wildvorkommen');
    const p = figuren[0].position, boden = p.y;
    p.y += 20;
    // Eine echte Flugphase ist nötig. Ein Sprung zurück auf den Boden reicht nicht.
    await new Promise(ok => setTimeout(ok, 800));
    if (!(p.y > boden + 5 && p.y < boden + 20)) throw Error('Kein freier Fall über dem Vorkommen');
  }, daten.staende.molchrueckkehr.spiel.position);
}

async function schliesseFund(seite, titel) {
  const dialog = seite.getByRole('dialog', { name: titel, exact: true });
  await dialog.waitFor();
  // Erst der Fokus belegt den React-Effekt. Das Öffnungsbild verbraucht
  // absichtlich dieselbe Taste, die den Fund ausgelöst haben könnte.
  await dialog.locator('button:focus').waitFor();
  await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await seite.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
}

async function spindProbe({ seite, oeffne, daten }, frei, mitGang = false) {
  const dialog = seite.getByRole('dialog', { name: daten.schuppen.name, exact: true });
  const oeffnen = async () => {
    await seite.locator('[data-ort="schuppen-nordufer"]').waitFor();
    await seite.keyboard.press('f');
    await dialog.locator('[data-ort-fokus="anfang"]:focus').waitFor();
  };
  const aktion = dialog.getByRole('button', { name: 'Freigabe einstellen', exact: true });
  await oeffne();
  await spielbar(seite);
  await schliesseFund(seite, 'Unter dem Boot');
  await warteFassungen(seite, daten, ([h]) => h?.spiel.fragmente.includes('boot-kieloben'), 'Boot gelesen');
  if (mitGang) {
    await oeffnen();
    await dialog.getByText(/verschlossene.*Spind/i).waitFor();
    assert.equal(await aktion.count(), 0);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.keyboard.press('F3');
    const { laufeBrowserSpielweg } = await import('./spielweg.mjs');
    const hin = beckenweg(daten.staende.spindweg.spiel.position);
    const tafel = daten.staende.tauchgang.spiel.position;
    const punkte = [...hin, tafel, ...hin.slice().reverse()];
    // Am Außenpunkt sind es noch 6,41 m bis zur Ortsmarke. Der übliche
    // Halt bis zu 90 cm vor dem Ziel kann außerhalb des 7-m-Radius liegen.
    const halte = {
      [hin.length]: { id: 'absetzbecken', radius: 0.75 },
      [punkte.length - 1]: { id: daten.schuppen.id, radius: 0.45, anker: daten.schuppenort, aktionsradius: 6.9 },
    };
    const lauf = await laufeBrowserSpielweg(seite, { blick: 0, punkte, halte }, {
      zeitlimitMs: 480000,
      beiPause: async ({ art, name }) => {
        if (art === 'fenster') return;
        assert.equal(art, 'fund', 'Unerwartete Pause am Becken ' + name);
        await schliesseFund(seite, name);
      },
      beiWegpunkt: async ({ halt, x, z }) => {
        if (halt.id === daten.schuppen.id) {
          const [sx, sz] = daten.schuppenort;
          console.log('Rückkehr zum Schuppen', { x, z, abstand: Math.hypot(sx - x, sz - z) });
          await seite.locator('[data-ort="schuppen-nordufer"]').waitFor({ timeout: 5000 });
          return;
        }
        await warteFassungen(seite, daten, ([h]) => h?.spiel.fragmente.includes('absetzbecken'), 'Tafel beim Schwimmen');
        console.log('Tafel im Becken gelesen');
      },
    });
    console.log('Weg zum Werksspind', lauf.gegangenM, lauf.wegpunkte.length, lauf.fehler);
    assert.equal(lauf.fehler, null);
    assert(lauf.fertig);
    assert.equal(lauf.wegpunkte.length, punkte.length - 1);
    assert(lauf.pausen.some(p => p.dialoge.some(d => d.art === 'fund' && d.name === 'Auf dem Grund')));
    const [, rast] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(rast, daten.staende.spindweg);
  }
  await oeffnen();
  const vorher = await warteFassungen(seite, daten, ([h]) => h?.spiel.orte.includes(daten.schuppen.id), 'Besuch am Schuppen');
  assert.equal(vorher[0].spiel.beutel.tauchzeug, undefined);
  assert.equal(vorher[0].spiel.fragmente.includes('absetzbecken'), frei);
  if (!frei) {
    await dialog.getByText(/verschlossene.*Spind/i).waitFor();
    assert.equal(await aktion.count(), 0);
    return;
  }
  await seite.keyboard.press('Tab');
  await dialog.locator('button:focus').filter({ hasText: 'Freigabe einstellen' }).waitFor();
  await seite.keyboard.press('Enter');
  const [stand, rast] = await warteFassungen(seite, daten, ([h]) => h?.spiel.beutel.tauchzeug === 1, 'Tauchzeug im Beutel');
  assert.deepEqual(stand.spiel.beutel, { ...vorher[0].spiel.beutel, tauchzeug: 1 });
  assert.deepEqual(stand.spiel.auftraege, vorher[0].spiel.auftraege);
  assert.deepEqual(stand.spiel.fragmente, vorher[0].spiel.fragmente);
  assert.deepEqual(rast, vorher[1]);
  await dialog.getByText(/Spind steht offen/i).waitFor();
  assert.equal(await aktion.count(), 0);
  await seite.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await oeffne();
  await spielbar(seite);
  await oeffnen();
  await dialog.getByText(/Spind steht offen/i).waitFor();
  assert.equal(await aktion.count(), 0);
  await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
  await warteFassungen(seite, daten, beide => beide.every(h =>
    h?.spiel.letzteZuflucht === daten.schuppen.id && h.spiel.beutel.tauchzeug === 1), 'Einmaliges Tauchzeug in beiden Fassungen');
}

// Kontrolllot auf den sichtbaren Dreiecken, unabhängig vom Kachelindex des Spiels.
async function wasserkontrolle({ seite, oeffne, daten }, fall) {
  const [spiegelY, sohleY, schwimmt] = {
    wehrfurt: [42.64688, 41.30051, false],
    teichlot: [191.76581, 190.4061, true],
    moorfurt: [16.66913, 15.59988, false],
    moorlot: [7.51795, 6.15623, true],
  }[fall];
  const position = daten.staende[fall].spiel.position;
  const messung = () => seite.evaluate(([x, z]) => {
    const figur = window.__szene.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .05);
    let spiegel = null;
    window.__szene.traverseVisible(o => {
      if (!o.isMesh || !o.material.userData?.istWasser) return;
      const { index, attributes: { position: p } } = o.geometry;
      const punkt = i => index ? index.getX(i) : i;
      for (let i = 0; i + 2 < (index?.count ?? p.count); i += 3) {
        const a = punkt(i), b = punkt(i + 1), c = punkt(i + 2);
        const ax = p.getX(a), az = p.getZ(a);
        const bx = p.getX(b) - ax, bz = p.getZ(b) - az;
        const cx = p.getX(c) - ax, cz = p.getZ(c) - az;
        const d = bx * cz - bz * cx;
        if (Math.abs(d) < 1e-10) continue;
        const u = ((x - ax) * cz - (z - az) * cx) / d;
        const v = ((z - az) * bx - (x - ax) * bz) / d;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = (1 - u - v) * p.getY(a) + u * p.getY(b) + v * p.getY(c);
        if (spiegel === null || y > spiegel) spiegel = y;
      }
    });
    return { y: figur?.position.y, spiegel, liter: document.querySelector('meter')?.value };
  }, position);
  const ankunft = async () => {
    await oeffne();
    await spielbar(seite);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.keyboard.press('F3');
    await seite.waitForTimeout(4200);
    const m = await messung();
    console.log(fall, 'Einstieg', m);
    assert(Number.isFinite(m.spiegel) && Number.isFinite(m.y), 'Spieler im sichtbaren Gewässer');
    assert(Math.abs(m.spiegel - spiegelY) < .02, 'LOD0-Spiegel');
    assert(Math.abs(m.y - (schwimmt ? m.spiegel - 1.15 : sohleY)) < .035,
      schwimmt ? 'Schwimmhöhe am Pegel' : 'Waten auf der Sohle der Furt');
    return m;
  };
  const vorher = await ankunft();
  if (schwimmt) assert.equal(vorher.liter, 300);
  else assert.equal(await seite.getByRole('meter', { name: 'Flaschenluft' }).count(), 0);
  await seite.keyboard.down('ShiftLeft');
  try {
    if (schwimmt) await seite.waitForFunction(() => document.querySelector('meter')?.value < 298, null, { timeout: 5000 });
    else await seite.waitForTimeout(1200);
    const unten = await messung();
    console.log(fall, 'Renntaste', unten);
    assert(Math.abs(unten.y - (schwimmt ? sohleY : vorher.y)) < .035);
    if (!schwimmt) assert.equal(await seite.getByRole('meter', { name: 'Flaschenluft' }).count(), 0);
  } finally { await seite.keyboard.up('ShiftLeft'); }
  if (!schwimmt) {
    // Die Anzeige ist beim Waten ausgeblendet. Den tatsächlichen Flascheninhalt
    // nach dem Schritt über die bestätigte Positionssicherung abfragen.
    await seiteVerbergen(seite);
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.tauchluft?.liter === 300, 'Volle Flasche nach dem Waten');
    assert.deepEqual(stand.spiel.position, position);
    return;
  }
  await seite.waitForTimeout(1800);
  const oben = await messung();
  assert(Math.abs(oben.y - vorher.y) < .035);
  assert(oben.liter < 298);
  await seiteVerbergen(seite);
  const [gesichert] = await warteFassungen(seite, daten, ([h]) => h?.spiel.tauchluft?.liter < 298, 'Luft nach dem Tauchen');
  const neu = await ankunft();
  assert.equal(neu.liter, Math.ceil(gesichert.spiel.tauchluft.liter));
}

const eingabeHelfer = { spielbar, standardpad, warteAufSpielszene, liesFassungen, warteFassungen, amOrt };
const laeufe = {
  'wirt-pad-akkord': aufruf => pruefeWirtPad(aufruf, eingabeHelfer),
  'fund-pad-rueckkehr': aufruf => pruefeFundPad(aufruf, eingabeHelfer),
  'talweg-steuerung': aufruf => pruefeTalwegSteuerung(aufruf, eingabeHelfer),

  async altadresse({ seite, oeffne, daten }) {
    const start = daten.staende.altadresse;
    await oeffne('/?region=fahlmoos');
    const rueckkehr = seite.getByRole('link', { name: 'Am gespeicherten Ort fortsetzen' });
    await rueckkehr.waitFor({ timeout: 10000 });
    assert.equal(await seite.locator('[data-ort="torfstadel"]').count(), 0);
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), [start, start]);
    await rueckkehr.click();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '');
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(stand.spiel.position, start.spiel.position);
    assert.equal(stand.spiel.region, 'oental');
    assert.deepEqual(stand.spiel.fragmente, start.spiel.fragmente);
    assert.deepEqual(rast, start);
  },

  async wehrwechsel({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const [vorher, rast] = await liesFassungen(seite, daten.schluessel);
    await seite.getByRole('button', { name: 'Stellen', exact: true }).click();
    const kampf = seite.getByRole('dialog', { name: /Kampf gegen .*Flussvater/ });
    await kampf.waitFor();
    await kampf.getByRole('button', { name: 'Auftakt überspringen' }).waitFor({ state: 'hidden' });
    for (const name of [/^Wechseln/, /^Witterfuchs/, /^Beutel/, /^Kräutersud/]) {
      await kampf.getByRole('button', { name }).click();
    }
    const [aktuell, nachrast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.beutel.kraeutersud === 1, 'Verbrauch nach Teamwechsel');
    assert.equal(aktuell.spiel.team[0].kp, vorher.spiel.team[0].kp);
    await kampf.getByRole('button', { name: /^Sensorsprung/ }).waitFor({ timeout: 2500 });
    const [starter, fuchs] = aktuell.spiel.team;
    assert.deepEqual(starter, vorher.spiel.team[0]);
    assert(fuchs.kp > 0 && fuchs.kp < vorher.spiel.team[1].kp, 'Gegenzug fehlt in der Speicherfassung');
    await kampf.getByText(fuchs.kp + ' / ' + vorher.spiel.team[1].kp, { exact: true }).waitFor();
    assert.deepEqual(nachrast, rast);
    await oeffne();
    await spielbar(seite);
    const [geladen, nachNeustart] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(geladen.spiel.team, aktuell.spiel.team);
    assert.deepEqual(geladen.spiel.beutel, aktuell.spiel.beutel);
    assert.deepEqual(nachNeustart, rast);
  },

  async wehrtasten({ seite, oeffne, daten }, pad = false) {
    const { fuehreWehrkampf, liesKampfbild } = await import('./wehrkampf.mjs');
    await seite.setViewportSize({ width: 640, height: 360 });
    await oeffne();
    await spielbar(seite);
    const eingabe = pad ? await standardpad(seite) : null;
    const [vorher, rast] = await liesFassungen(seite, daten.schluessel);
    await seite.getByRole('button', { name: 'Stellen', exact: true }).click();
    const kampf = seite.getByRole('dialog', { name: /Kampf gegen .*Flussvater/ });
    await kampf.waitFor({ timeout: 6000 });
    await kampf.getByRole('button', { name: 'Auftakt überspringen' }).waitFor({ state: 'hidden' });
    await kampf.locator('button:focus').waitFor({ timeout: 2500 });
    const zuege = await fuehreWehrkampf({
      lies: () => kampf.evaluate(liesKampfbild),
      druecke: async aktion => {
        const ziel = kampf.locator('button:focus').filter({ hasText: aktion });
        for (let i = 0; i < 14 && !await ziel.count(); i++) {
          if (eingabe) await eingabe.druck(15);
          else await seite.keyboard.press('Tab');
        }
        assert.equal(await ziel.count(), 1, 'Fokus fehlt bei ' + aktion);
        const box = await ziel.boundingBox();
        assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 640 && box.y + box.height <= 360,
          'Knopf außerhalb der Ansicht bei ' + aktion + ' ' + JSON.stringify(box));
        if (eingabe) {
          await eingabe.setze([0], 5);
          await eingabe.setze([]);
        } else {
          await seite.keyboard.press('Enter');
          await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
        }
      },
    });
    assert.equal(zuege.length, 8);
    await seite.locator('main[aria-label="Spielfeld"]:focus').waitFor({ timeout: 3000 });
    const [sieg, danach] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.besiegt.includes('regent:flussvater'), 'Wehrsieg ohne Maus im Kampf');
    pruefeSiegstand(vorher.spiel, sieg.spiel);
    assert.deepEqual(danach, rast);
  },
  wehrpad: aufruf => laeufe.wehrtasten(aufruf, true),

  moorfurt: aufruf => wasserkontrolle(aufruf, 'moorfurt'),
  moorlot: aufruf => wasserkontrolle(aufruf, 'moorlot'),
  wehrfurt: aufruf => wasserkontrolle(aufruf, 'wehrfurt'),
  teichlot: aufruf => wasserkontrolle(aufruf, 'teichlot'),
  spind: aufruf => spindProbe(aufruf, true),
  spindweg: aufruf => spindProbe(aufruf, true, true),
  'spind-zu': aufruf => spindProbe(aufruf, false),
  async 'wirt-fokus'({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const dialog = seite.getByRole('dialog', { name: daten.wirt.name, exact: true });
    const titel = dialog.getByText('Die letzte Kerbe', { exact: true });
    await seite.locator('[data-ort="dorf-wirt"]').waitFor();
    await seite.keyboard.press('f');
    await dialog.locator('button:focus').waitFor();
    const schliessen = dialog.locator('button:focus').filter({ hasText: 'Schließen' });
    for (const [aktion, lage] of [['Annehmen', 'angenommen'], ['Abschließen', 'abgeholt']]) {
      await titel.locator('..').getByRole('button', { name: aktion, exact: true }).click();
      await warteFassungen(seite, daten, ([h]) => h?.spiel.auftraege['die-letzte-kerbe'] === lage, 'Auftragsstand beim Wirt');
      await schliessen.waitFor({ timeout: 3000 });
    }
    await seite.keyboard.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    await seite.locator('[data-ort="dorf-wirt"]:focus').waitFor();
    const quittung = seite.getByRole('status').filter({ hasText: 'Die letzte Kerbe erledigt' });
    await quittung.waitFor();
    await quittung.waitFor({ state: 'hidden', timeout: 7500 });
    assert.equal(await seite.locator('[data-ort="dorf-wirt"]:focus').count(), 1);
  },

  async 'oental-antritt'(aufruf) {
    const { pruefeOentalAntritt } = await import('./oental-antritt.mjs');
    await pruefeOentalAntritt(aufruf, { spielbar, warteFassungen, amOrt });
  },
  umweltsturz: aufruf => laeufe.molchrueckkehr(aufruf, true),
  sturzschreibung: aufruf => laeufe.aufwachschreibung(aufruf, true),
  async kulturweg({ seite, oeffne, daten }) {
    const pruefe = async bereit => {
      await seite.getByRole('button', { name: 'Menü', exact: true }).click();
      await seite.getByRole('img', { name: 'Regionskarte' }).waitFor();
      const liste = seite.getByRole('list', { name: 'Reinkulturen am Wehr' });
      await liste.waitFor();
      if (bereit) await seite.getByRole('heading', { name: 'Mit den drei Proben zum Wehr' }).waitFor();
      const zeilen = await liste.getByRole('listitem').allTextContents();
      assert.equal(zeilen.length, 3);
      assert.match(zeilen[0], /Saatgut, rein.*im Beutel/);
      assert.match(zeilen[1], /Katalysator V3.*im Beutel/);
      assert.match(zeilen[2], bereit ? /Quellwasserprobe.*im Beutel/ : /Quellwasserprobe.*Abholen beim Wirt/);
      await seite.keyboard.press('Escape');
      await liste.waitFor({ state: 'hidden' });
    };
    await oeffne();
    await spielbar(seite);
    await pruefe(false);
    await seite.locator('[data-ort="dorf-wirt"]').click();
    const dialog = seite.getByRole('dialog', { name: daten.wirt.name });
    await dialog.getByText('Was der Tresen weiß', { exact: true }).locator('..')
      .getByRole('button', { name: 'Abschließen', exact: true }).click();
    const [stand] = await warteFassungen(seite, daten, ([h]) => h?.spiel.beutel['wasserprobe-quell'] === 1,
      'Bestätigte Wasserprobe');
    assert.equal(stand.spiel.auftraege['was-der-tresen-weiss'], 'abgeholt');
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await pruefe(true);
    await oeffne();
    await spielbar(seite);
    await pruefe(true);
  },

  async 'bote-heimkehr'({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="wanderfigur-bote-erbe"]').click();
    const dialog = seite.getByRole('dialog', { name: 'Der Bote' });
    await dialog.getByText(/nennt eine Zahl/).waitFor();
    assert.doesNotMatch(await dialog.innerText(), /brütet|Handel gilt dort weiter/);
    const [stand] = await warteFassungen(seite, daten, ([h]) => h?.spiel.orte.includes('wanderfigur-bote-erbe:3'),
      'Heimkehr am Hof über dem Nordufer');
    assert(stand.spiel.orte.includes('wanderfigur-bote-erbe:2'));
  },

  async wehrsieg({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const [vorher, rast] = await liesFassungen(seite, daten.schluessel);
    await seite.getByRole('button', { name: 'Stellen', exact: true }).click();
    const zuege = await wehrkampfImBrowser(seite);
    console.log(JSON.stringify(zuege));
    const [sieg, rastNachher] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.besiegt.includes('regent:flussvater'), 'Wehrsieg');
    pruefeSiegstand(vorher.spiel, sieg.spiel);
    assert.deepEqual(rastNachher, rast);
    assert.deepEqual(sieg.spiel.beutel, vorher.spiel.beutel);
    await oeffne();
    await spielbar(seite);
    await seite.getByRole('button', { name: 'Reinkulturen einsetzen', exact: true }).waitFor();
    const [geladen] = await liesFassungen(seite, daten.schluessel);
    pruefeSiegstand(vorher.spiel, geladen.spiel);
  },
  async werkbericht({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="werk-schichtbuch"]').click();
    const dialog = seite.getByRole('dialog', { name: daten.werkstor.name });
    const auftrag = dialog.getByText('Was im Stau liegt', { exact: true }).locator('..');
    await auftrag.getByText('Regent gereinigt', { exact: true }).waitFor();
    assert.equal(await dialog.getByText('Regent besiegt', { exact: true }).count(), 0);
    await auftrag.getByRole('button', { name: 'Abschließen', exact: true }).click();
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['was-im-stau-liegt'] === 'abgeholt', 'Bericht über direkte Reinigung');
    assert.deepEqual(stand.spiel.besiegt, []);
    assert.deepEqual(stand.spiel.geheilt, [daten.flussvater.id]);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await pruefeHeimweg(seite, 'Was danach wächst', /an und gebt den Auftrag dort ab/);
    await seite.locator('[data-ort="werk-schichtbuch"]').click();
    const abgabe = dialog.getByText('Was danach wächst', { exact: true }).locator('..');
    for (const name of ['Annehmen', 'Abschließen']) await abgabe.getByRole('button', { name, exact: true }).click();
    const [belohnt] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['was-danach-waechst'] === 'abgeholt', 'Abgabe vor der ersten Rast');
    assert(!belohnt.spiel.talwandel);
    assert.equal(stand.spiel.beutel.reinkultur, 2);
    assert.equal(belohnt.spiel.beutel.reinkultur, 3);
    assert.equal(belohnt.spiel.beutel.quellwasser, (stand.spiel.beutel.quellwasser ?? 0) + 3);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await pruefeHeimweg(seite, 'Vom Werk wieder zum Saal', /Rastet am Pfahl/);
  },

  async werkstor({ seite, oeffne, daten }) {
    // Altstand mit Siegreentrag, aber ohne Eintrag in der später eingeführten Liste.
    const ort = seite.locator('[data-ort="werk-schichtbuch"]');
    const dialog = seite.getByRole('dialog', { name: daten.werkstor.name });
    const druecke = async (titel, name) => {
      const karte = dialog.getByText(titel, { exact: true }).locator('..');
      await karte.getByRole('button', { name, exact: true }).click({ timeout: 5000 });
    };
    await oeffne();
    await spielbar(seite);
    await ort.click();
    for (const titel of ['Das stehende Wasser', 'Was im Stau liegt']) {
      await druecke(titel, 'Annehmen');
      await druecke(titel, 'Abschließen');
    }
    await druecke('Was danach wächst', 'Annehmen');
    const [stand, rast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['was-danach-waechst'] === 'angenommen', 'Folgeauftrag am Werkstor');
    assert.equal(stand.spiel.auftraege['was-im-stau-liegt'], 'abgeholt');
    assert.equal(stand.spiel.auftraege['das-stehende-wasser'], 'abgeholt');
    assert.deepEqual(stand.spiel.besiegt, daten.staende.werkstor.spiel.besiegt);
    assert.deepEqual(stand.spiel.regenten, []);
    assert.deepEqual(stand.spiel.geheilt, []);
    assert.deepEqual(rast, daten.staende.werkstor);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Was danach wächst', /Wart vom Bruch/);
    await ort.click();
    await dialog.getByText('Was danach wächst', { exact: true }).waitFor();
    assert.equal(await dialog.getByText('Was im Stau liegt', { exact: true }).count(), 0);
    assert.deepEqual((await liesFassungen(seite, daten.schluessel))[0].spiel.beutel, stand.spiel.beutel);
  },

  async heimkehr({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const vorRast = () => pruefeHeimweg(seite, 'Vom Werk wieder zum Saal', /Rastet am Pfahl/);
    const raste = async () => {
      const knopf = seite.getByRole('button', { name: 'Rasten', exact: true });
      await knopf.first().click();
      const dialog = seite.getByRole('dialog', { name: daten.saal.name });
      await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
    };
    await vorRast();
    await naechstenPutAbbrechen(seite, daten.schluessel[1]);
    await raste();
    await seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' }).waitFor();
    await vorRast();
    await raste();
    await warteFassungen(seite, daten, beide => beide.every(h => h?.spiel.talwandel === true), 'Heimkehr');
    await pruefeHeimweg(seite, 'Was danach wächst', /Westuferweg.*Werkstor.*Nehmt/);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Was danach wächst', /Westuferweg.*Werkstor.*Nehmt/);
  },

  beckenrast: aufruf => beckenNachRastImSpiel(aufruf, false),
  beckenabbruch: aufruf => beckenNachRastImSpiel(aufruf, true),
  altproben: aufruf => amWehrHeilen(aufruf, true, 'altproben'),

  async 'menue-pad'({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.keyboard.press('F3');
    const { setze, druck } = await standardpad(seite);
    const START = 9, RB = 5, RECHTS = 15, A = 0;
    const menue = seite.getByRole('dialog', { name: 'Spielmenü' });
    const reiter = id => menue.locator('[data-menue-reiter="' + id + '"][aria-pressed="true"]:focus');
    const spielfeldFrei = async () => {
      await menue.waitFor({ state: 'hidden' });
      await seite.locator('main[aria-label="Spielfeld"]:focus').waitFor();
    };
    await setze([START], 8);
    await reiter('karte').waitFor({ timeout: 5000 });
    await setze([]);
    await druck(RB);
    await reiter('beutel').waitFor();
    await druck(RECHTS);
    await druck(A);
    await reiter('heft').waitFor();
    await setze([START], 8);
    await spielfeldFrei();
    await setze([]);
    await seite.keyboard.press('Escape');
    await reiter('karte').waitFor();
    await seite.keyboard.press('Escape');
    await spielfeldFrei();
  },

  /** D823 · Nur Tastatur: jedes Register und jede Unterseite öffnen, alle Knöpfe per Tab erreichen, Fokus sichtbar. */
  async 'menue-tasten'({ seite, oeffne }) {
    await oeffne(); await spielbar(seite);
    const taste = t => seite.keyboard.press(t);
    const dialog = seite.getByRole('dialog');
    const rundgang = async ansicht => {
      await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
      const soll = await dialog.evaluate(d => {
        let n = 0;
        for (const el of d.querySelectorAll('button:not(:disabled), input:not(:disabled), summary, a[href]')) {
          const r = el.getBoundingClientRect();
          if (r.width && r.height && getComputedStyle(el).visibility !== 'hidden') el.dataset.rundgang = String(n++);
        }
        return n;
      });
      const erreicht = new Set(), blind = [];
      for (let i = 0; i < soll * 2 + 8 && erreicht.size < soll; i++) {
        await taste('Tab');
        const f = await seite.evaluate(() => {
          const el = document.activeElement, s = getComputedStyle(el);
          return { drin: !!el.closest('[role=dialog]'), nr: el.dataset.rundgang,
            sichtbar: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== 'none',
            name: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 40) };
        });
        assert(f.drin, ansicht + ': der Fokus verlässt den Dialog bei „' + f.name + '“');
        if (f.nr === undefined) continue;
        erreicht.add(f.nr);
        if (!f.sichtbar) blind.push(f.name);
      }
      assert.equal(erreicht.size, soll, ansicht + ': per Tab erreichte Bedienelemente');
      assert.deepEqual([...new Set(blind)], [], ansicht + ': Fokus ohne sichtbaren Rahmen');
      console.log('Tastatur', ansicht, erreicht.size + '/' + soll);
      await dialog.evaluate(d => d.querySelectorAll('[data-rundgang]').forEach(el => delete el.dataset.rundgang));
    };
    const aufFokus = async sel => {
      // Nach einem Seitenwechsel sperrt das Feldbuch Eingaben für zwei Bilder.
      await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
      const gesehen = [];
      for (let i = 0; i < 40; i++) {
        const [da, name] = await seite.evaluate(s => [document.activeElement.matches(s),
          document.activeElement.tagName + ':' + (document.activeElement.dataset.menueFokus ?? document.activeElement.textContent.trim().slice(0, 20))], sel);
        if (da) return;
        gesehen.push(name);
        await taste('Tab');
      }
      assert.fail('Per Tab nicht erreichbar: ' + sel + ' · Weg: ' + gesehen.slice(0, 14).join(' | '));
    };
    await taste('Escape');
    await seite.locator('[data-menue-reiter="karte"]:focus').waitFor({ timeout: 5000 });
    for (const reiter of ['karte', 'beutel', 'heft']) {
      await aufFokus('[data-menue-reiter="' + reiter + '"]');
      await taste('Enter');
      await seite.locator('[data-menue-reiter="' + reiter + '"][aria-pressed="true"]').waitFor();
      await rundgang(reiter);
    }
    for (const unter of ['spielstaende', 'einstellungen', 'steuerung']) {
      await aufFokus('[data-menue-fokus="' + unter + '"]');
      await taste('Enter');
      // „Steuerung“ öffnet die Einstellungen und setzt den Fokus gleich auf die Belegung.
      await seite.locator('[data-menue-fokus="' + (unter === 'steuerung' ? 'steuerung' : 'zurueck') + '"]:focus').waitFor({ timeout: 3000 });
      await rundgang(unter);
      await taste('Escape');
      await seite.locator('[data-menue-fokus="' + unter + '"]:focus').waitFor({ timeout: 3000 });
    }
    await taste('Escape');
    await seite.getByRole('dialog').waitFor({ state: 'hidden', timeout: 5000 });
    await seite.locator('main[aria-label="Spielfeld"]:focus').waitFor({ timeout: 5000 });
  },

  /** D823 · Nur Tastatur: Wirt ansprechen, Auftrag annehmen und abgeben, schliessen. */
  async 'wirt-tasten'({ seite, oeffne, daten }) {
    await oeffne(); await spielbar(seite);
    const taste = t => seite.keyboard.press(t);
    const dialog = seite.getByRole('dialog', { name: daten.wirt.name, exact: true });
    await seite.locator('[data-ort="dorf-wirt"]').waitFor();
    for (const ende of ['Escape', 'Enter']) {
      await taste('f');
      await dialog.locator('button:focus').waitFor();
      if (ende === 'Escape') {
        for (const [aktion, lage] of [['Annehmen', 'angenommen'], ['Abschließen', 'abgeholt']]) {
          for (let i = 0; i < 12 && await seite.evaluate(() => document.activeElement.textContent.trim()) !== aktion; i++) await taste('Tab');
          assert.equal(await seite.evaluate(() => document.activeElement.textContent.trim()), aktion);
          await taste('Enter');
          await warteFassungen(seite, daten, ([h]) => h?.spiel.auftraege['die-letzte-kerbe'] === lage, 'Auftragsstand beim Wirt');
        }
        await taste('Escape');
      } else {
        for (let i = 0; i < 12 && !(await seite.evaluate(() => document.activeElement.textContent)).includes('Schließen'); i++) await taste('Tab');
        await dialog.locator('button:focus').filter({ hasText: 'Schließen' }).waitFor({ timeout: 3000 });
        await taste('Enter');
      }
      await dialog.waitFor({ state: 'hidden' });
      await seite.locator('[data-ort="dorf-wirt"]:focus').waitFor();
    }
  },

  async tauchgang({ seite, oeffne, daten }) {
    const [x, z] = daten.staende.tauchgang.spiel.position;
    const luft = seite.getByRole('meter', { name: 'Flaschenluft' });
    const stand = () => luft.evaluate(el => el.value);
    const hoehe = () => seite.evaluate(([x, z]) => window.__szene.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8)?.position.y, [x, z]);
    const einstieg = async () => {
      await oeffne();
      await spielbar(seite);
      await seite.keyboard.press('F3');
      await seite.getByText(/Ladezeit/).first().waitFor();
      await seite.keyboard.press('F3');
      await seite.waitForTimeout(3000);
      assert(Math.abs(await hoehe() - 44.701) < 0.06, 'Schwimmhöhe am nassen Becken');
    };
    await einstieg();
    assert.equal(await stand(), 300);
    await seite.keyboard.down('ShiftLeft');
    try {
      await seite.waitForFunction(() => document.querySelector('meter')?.value < 298, null, { timeout: 5000 });
      const y = await hoehe();
      console.log('Sohle', { y, liter: await stand() });
      assert(y >= 43.96 && y <= 44.07, 'Tauchgang endet am Beckenboden');
    } finally { await seite.keyboard.up('ShiftLeft'); }
    await seite.waitForTimeout(1800);
    assert(Math.abs(await hoehe() - 44.701) < 0.06, 'Loslassen bringt die Figur zurück an die Oberfläche');
    const liter = await stand();
    await seiteVerbergen(seite);
    const [aktuell, rast] = await warteFassungen(seite, daten, ([h]) =>
      Math.ceil(h?.spiel.tauchluft?.liter) === liter, 'Gespeicherte Flaschenluft');
    assert.deepEqual(rast, daten.staende.tauchgang);
    console.log('Wiederaufnahme', aktuell.spiel.tauchluft);
    await einstieg();
    assert.equal(await stand(), liter, 'Wiederaufnahme an der Oberfläche verbraucht keine weitere Luft');
  },

  async tauchrast({ seite, oeffne, daten }) {
    const dialog = seite.getByRole('dialog', { name: daten.schuppen.name, exact: true });
    const raste = async () => {
      await seite.locator('[data-ort="schuppen-nordufer"]').waitFor();
      await seite.keyboard.press('f');
      await dialog.locator('[data-ort-fokus="anfang"]:focus').waitFor();
      await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
    };
    await oeffne();
    await spielbar(seite);
    const luft = seite.getByRole('meter', { name: 'Flaschenluft' });
    assert.equal(await luft.evaluate(el => el.value), 97);
    await naechstenPutAbbrechen(seite, daten.schluessel[1]);
    await raste();
    await seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' }).waitFor();
    assert.equal(await luft.evaluate(el => el.value), 97);
    const vor = await liesFassungen(seite, daten.schluessel);
    for (const h of vor) assert.deepEqual(h.spiel.tauchluft, { liter: 97, fuellung: 2 });
    await raste();
    await warteFassungen(seite, daten, beide => beide.every(h =>
      h?.spiel.tauchluft?.liter === 300 && h.spiel.tauchluft.fuellung === 3), 'Tauchluft nach bestätigter Rast');
    await seite.waitForFunction(() => document.querySelector('meter')?.value === 300);
  },

  async zweitreise({ seite, oeffne, kontext, server, daten }) {
    await oeffne();
    await spielbar(seite);
    let bestaetigt;
    const fehler = [];
    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos', true, async () => {
      // Während die Reisebestätigung offen ist, geht der zweite Tab zurück ins Tal.
      const neuer = await kontext.newPage();
      neuer.on('pageerror', e => fehler.push(e.message));
      await neuer.goto(server.ursprung + '/', { waitUntil: 'domcontentloaded' });
      // Das Betriebssystem kann den zweiten Tab im Hintergrund öffnen.
      // Für den Gehversuch muss er sichtbar sein und selbst Bilder ausgeben.
      await neuer.bringToFront();
      await spielbar(neuer);
      await neuer.waitForFunction(() => document.visibilityState === 'visible' && !!window.__szene);
      await neuer.keyboard.press('F3');
      const ladezeit = neuer.getByText(/Ladezeit/).first();
      await ladezeit.waitFor();
      console.log('Zweiter Tab geladen', await ladezeit.innerText());
      await neuer.keyboard.press('F3');
      const [vorher] = await liesFassungen(neuer, daten.schluessel);
      await neuer.keyboard.down('s');
      try { await neuer.waitForTimeout(1000); }
      finally { await neuer.keyboard.up('s'); }
      await seiteVerbergen(neuer);
      bestaetigt = await warteFassungen(neuer, daten,
        ([h]) => h?.spiel.position[1] > vorher.spiel.position[1] + 0.6, 'Neuer Stand im Tal');
      await seite.bringToFront();
      await neuer.close();
      bestaetigt = await liesFassungen(seite, daten.schluessel);
      assert.equal(bestaetigt[0].spiel.region, 'oental');
      assert(bestaetigt[0].spiel.position[1] > vorher.spiel.position[1] + 0.6);
      console.log('Zweiter Tab im Tal', bestaetigt[0].spiel.position);
    });
    await seite.getByRole('alert').filter({ hasText: 'Ankunft' }).waitFor({ timeout: 15_000 });
    await seiteVerbergen(seite);
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), bestaetigt);
    await seite.getByRole('link', { name: 'Am letzten gesicherten Ort fortsetzen' }).click();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).searchParams.get('region') ?? 'oental', 'oental');
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), bestaetigt);
    assert.deepEqual(fehler, []);
  },

  zweittaboffline: aufruf => laeufe.zweittab(aufruf, true),

  async zweittab({ seite, oeffne, kontext, server, daten }, offline = false) {
    const id = 'die-letzte-kerbe';
    const ort = tab => tab.locator('[data-ort="dorf-wirt"]');
    await oeffne();
    await spielbar(seite);
    if (offline) {
      await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
      assert((await oeffne()).fromServiceWorker(), 'Kontrollierter Start des ersten Tabs');
      await spielbar(seite);
      await warteBisOfflineBereit(seite, ['/world/oental.json', ...daten.lichtOental]);
    } else await warteAufSpielszene(seite);
    await ort(seite).waitFor();
    const [vorher, vorRast] = await liesFassungen(seite, daten.schluessel);
    assert(vorher && vorRast);
    assert.equal(vorher.spiel.auftraege[id], undefined, 'Der Auftrag muss offen beginnen');

    const neuer = await kontext.newPage();
    const fehler = [];
    neuer.on('pageerror', e => fehler.push(e.message));
    try {
      await neuer.goto(server.ursprung + '/', { waitUntil: 'domcontentloaded' });
      await neuer.bringToFront();
      await spielbar(neuer);
      await ort(neuer).click();
      const dialog = neuer.getByRole('dialog', { name: daten.wirt.name, exact: true });
      const zeile = dialog.getByText('Die letzte Kerbe', { exact: true }).locator('..');
      await zeile.getByRole('button', { name: 'Annehmen' }).click();
      await zeile.getByRole('button', { name: 'Abschließen' }).click();
      const gespeichert = await warteFassungen(neuer, daten,
        ([h]) => h?.spiel.auftraege[id] === 'abgeholt', 'Belohnung des zweiten Tabs');
      assert.notDeepEqual(gespeichert[0].spiel.beutel, vorher.spiel.beutel, 'Der zweite Tab muss eine echte Belohnung sichern');
      assert.deepEqual(gespeichert[1], vorRast, 'Der Auftrag ändert die letzte Rast nicht');

      if (offline) {
        server.setzeNetz(false);
        await kontext.setOffline(true);
        assert.equal(await seite.evaluate(() => navigator.onLine), false);
      }
      // Beide Dokumente bleiben beim Autosave offen. Keine Aktivierung nötig:
      // Das Verbergen des schreibenden Tabs könnte eine weitere Sicherung erzeugen.
      await seiteVerbergen(seite);
      const warnung = seite.getByRole('alert').filter({ hasText: /neu laden|neueste|anderen Tab/i });
      await warnung.waitFor();
      assert.deepEqual(await liesFassungen(seite, daten.schluessel), gespeichert, 'Alter Tab bewahrt beide Fassungen');
      assert.deepEqual(await liesFassungen(neuer, daten.schluessel), gespeichert, 'Schreibender Tab behält beide Fassungen');

      await seite.bringToFront();
      const antwort = await seite.reload({ waitUntil: 'domcontentloaded' });
      if (offline) assert(antwort?.fromServiceWorker(), 'Neustart ohne Netz aus dem Service Worker');
      await spielbar(seite);
      const [fortsetzung, fortRast] = await liesFassungen(seite, daten.schluessel);
      // Der zweite Tab darf beim Verbergen dieselben Spieldaten mit neuer Schreibzeit sichern.
      assert.deepEqual(fortsetzung.spiel, gespeichert[0].spiel, 'Neustart behält den Spielstand mit Belohnung');
      assert.deepEqual(fortRast, gespeichert[1], 'Neustart behält die Rastfassung');
      await ort(seite).click();
      const wieder = seite.getByRole('dialog', { name: daten.wirt.name, exact: true });
      await wieder.waitFor();
      assert.equal(await wieder.getByText('Die letzte Kerbe', { exact: true }).count(), 0);
      assert.equal(await warnung.isVisible(), false);
      assert.deepEqual(fehler, []);
    } finally {
      try { await neuer.close(); }
      finally {
        if (offline) {
          server.setzeNetz(true);
          await kontext.setOffline(false);
        }
      }
    }
  },

  async leerstart({ seite, oeffne, daten, kontext, server }) {
    const taste = (tab, name) => tab.getByRole('button', { name, exact: true });
    // Wie beim Fortsetzen erst nach der Sperre gegen gehaltene Tasten handeln.
    const wechsel = tab => tab.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const frage = tab => tab.getByRole('alertdialog');
    const anlegen = tab => taste(tab, 'Neues Spiel starten').click();
    const wahl = tab => tab.evaluate(() => [localStorage, sessionStorage].map(s => s.getItem('brachland.platz')));
    const ziel = () => liesFassungen(seite, daten.platz3);
    const plaetze = async (tab, aktiv) => {
      await spielbar(tab);
      await taste(tab, 'Menü').click();
      await taste(tab, 'Spielstände').click();
      await tab.getByText('Platz ' + aktiv + ' · aktiv', { exact: true }).waitFor();
      await wechsel(tab);
      assert.equal(await tab.getByRole('button', { name: /löschen/i }).count(), 0);
    };
    const beginne = async tab => {
      assert.equal(await tab.getByRole('button', { name: /neu starten/i }).count(), 1);
      await taste(tab, 'Auf Platz 3 neu starten').click();
      await frage(tab).locator('button:focus').waitFor();
      assert.equal(await frage(tab).locator('button:focus').innerText(), 'Abbrechen');
      await wechsel(tab);
    };
    await oeffne();
    await plaetze(seite, 1);
    await taste(seite, 'Platz 2 fortsetzen').waitFor();
    const start = await wahl(seite);
    assert.equal(start[1], '1');
    const { druck, setze } = await standardpad(seite);
    for (const zweite of [9, 12]) {
      await beginne(seite);
      await druck(13);
      assert.equal(await frage(seite).locator('button:focus').innerText(), 'Neues Spiel starten');
      await setze([0, zweite]);
      await setze([]);
      if (zweite === 12) {
        assert.equal(await frage(seite).locator('button:focus').innerText(), 'Abbrechen');
        await druck(1);
      }
      await frage(seite).waitFor({ state: 'hidden' });
      await wechsel(seite);
      assert(await taste(seite, 'Auf Platz 3 neu starten').evaluate(el => el === document.activeElement));
      assert.deepEqual(await wahl(seite), start);
      assert.deepEqual(await ziel(), [null, null]);
    }
    await beginne(seite);
    await seite.keyboard.press('Escape');
    await frage(seite).waitFor({ state: 'hidden' });
    await wechsel(seite);
    assert.deepEqual(await ziel(), [null, null]);
    await beginne(seite);
    await naechstenPutAbbrechen(seite, daten.platz3[1], 'add');
    await anlegen(seite);
    await frage(seite).getByRole('alert').waitFor();
    assert.deepEqual(await ziel(), [null, null]);
    assert.deepEqual(await wahl(seite), start);

    // Zweiter Tab im selben Profil sieht Platz 3 noch frei und bestätigt später.
    const gast = await kontext.newPage();
    const fehler = [];
    gast.on('pageerror', e => fehler.push(e.message));
    await gast.addInitScript(() => {
      if (!sessionStorage.getItem('brachland.platz')) sessionStorage.setItem('brachland.platz', '2');
    });
    await gast.goto(server.ursprung + '/', { waitUntil: 'domcontentloaded' });
    await plaetze(gast, 2);
    await beginne(gast);
    await seite.bringToFront();
    await anlegen(seite);
    const los = taste(seite, 'Aufbrechen');
    await los.waitFor();
    assert.deepEqual(await wahl(seite), ['3', '3']);
    const neu = await ziel();
    assert.deepEqual(neu[0], neu[1]);
    assert.equal(neu[0].spiel.region, 'oental');
    assert.equal(neu[0].spiel.held, null);
    amOrt(neu[0].spiel.position, daten.startposition, 'Neuer Spielstand am Lehrbeginn');
    await gast.bringToFront();
    await anlegen(gast);
    await frage(gast).getByRole('alert').filter({ hasText: /inzwischen belegt/ }).waitFor();
    assert.deepEqual(await ziel(), neu);
    assert.deepEqual(await wahl(gast), ['3', '2']);
    await gast.reload({ waitUntil: 'domcontentloaded' });
    await plaetze(gast, 2);
    await taste(gast, 'Platz 3 fortsetzen').waitFor();
    assert.equal(await gast.getByRole('button', { name: /neu starten/i }).count(), 0);
    assert.deepEqual(fehler, []);
    await gast.close();
    await seite.bringToFront();
    await los.click();
    await spielbar(seite);
    await warteFassungen(seite, { schluessel: daten.platz3 }, ([h]) => !!h?.spiel.held, 'Bestätigte Figur auf Platz 3');
    const [, rast1, , rast2] = await liesFassungen(seite, [...daten.schluessel, ...daten.platz2]);
    assert.deepEqual(rast1, daten.staende.wegkarte);
    assert.deepEqual(rast2, daten.staende.heimkehr);
    await oeffne();
    await plaetze(seite, 3);
  },

  async 'hinterauer-bericht'({ seite, oeffne, daten }) {
    const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
    const besuch = async () => {
      await oeffne();
      await spielbar(seite);
      await seite.locator('[data-ort="torfhuette-stecherin"]').click();
    };
    const antwort = dialog.getByText(/Dann will ich einmal wieder hinhören/);
    const id = 'wenn-die-brutwaerme-nachlaesst';
    await besuch();
    const zeile = dialog.getByText('Wenn die Brutwärme nachlässt', { exact: true }).locator('..');
    await dialog.getByText(/Du warst drüben am Gelege/).waitFor();
    await zeile.getByRole('button', { name: 'Annehmen' }).click();
    await dialog.getByText(/Ist der Torf da drüben noch warm/).waitFor();
    await zeile.getByRole('button', { name: 'Abschließen' }).click();
    await antwort.waitFor();
    const [stand, rast] = await warteFassungen(seite, daten,
      ([h]) => h.spiel.auftraege[id] === 'abgeholt', 'Rückmeldung an der Torfhütte');
    assert.deepEqual(rast, daten.staende['hinterauer-bericht']);
    assert.deepEqual(stand.spiel.geheilt, rast.spiel.geheilt);
    assert.deepEqual(stand.spiel.beutel, rast.spiel.beutel);
    await besuch();
    await antwort.waitFor();
    assert.equal(await zeile.count(), 0);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await seite.getByRole('button', { name: 'Menü', exact: true }).click();
    await seite.getByRole('button', { name: 'Karte', exact: true }).click();
    await seite.getByText('Über den Torfstadel ins Œntal', { exact: true }).waitFor();
    await seite.getByText(/Geht von Hinterauers Torfhütte/).first().waitFor();
  },

  async platzwechsel({ seite, oeffne, daten }) {
    const knopf = name => seite.getByRole('button', { name, exact: true });
    const pause = () => seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const wahl = () => seite.evaluate(() => [localStorage, sessionStorage].map(s => s.getItem('brachland.platz')));
    const frage = seite.getByRole('alertdialog');
    const plaetze = async aktiv => {
      await spielbar(seite);
      await knopf('Menü').click();
      await knopf('Spielstände').click();
      await seite.getByText('Platz ' + aktiv + ' · aktiv', { exact: true }).waitFor();
      await pause();
    };
    const pruefe = async () => {
      const beide = await liesFassungen(seite, [...daten.schluessel, ...daten.platz2]);
      assert.deepEqual(beide.map(s => s?.spiel.region), ['fahlmoos', 'fahlmoos', 'oental', 'oental']);
      assert.deepEqual(beide[1], daten.staende.wegkarte);
      assert.deepEqual(beide[3], daten.staende.heimkehr);
    };
    const waehle = async ziel => {
      await knopf('Platz ' + ziel + ' fortsetzen').click();
      await frage.locator('button:focus').waitFor();
      assert.equal(await frage.locator('button:focus').innerText(), 'Abbrechen');
      await pause();
    };
    const weiter = async (ziel, suche) => {
      await Promise.all([
        seite.waitForURL(url => url.search === suche, { waitUntil: 'domcontentloaded' }),
        knopf('Fortsetzen').click(),
      ]);
      await spielbar(seite);
      assert.deepEqual(await wahl(), [ziel, ziel]);
      await pruefe();
    };
    await oeffne();
    await plaetze(1);
    const start = await wahl();
    const { druck, setze } = await standardpad(seite);
    await waehle(2);
    await druck(13);
    assert.equal(await frage.locator('button:focus').innerText(), 'Fortsetzen');
    await setze([0, 9]);
    await setze([]);
    await frage.waitFor({ state: 'hidden' });
    await pause();
    assert.deepEqual(await wahl(), start);
    await pruefe();
    await waehle(2);
    await seite.keyboard.press('Escape');
    await frage.waitFor({ state: 'hidden' });
    assert.deepEqual(await wahl(), start);
    await pruefe();
    await waehle(2);
    await naechstenPutAbbrechen(seite, daten.schluessel[0]);
    await knopf('Fortsetzen').click();
    await frage.getByText('Die letzte Position konnte nicht gesichert werden.').waitFor();
    assert.deepEqual(await wahl(), start);
    await pruefe();
    await weiter('2', '');
    await oeffne();
    await plaetze(2);
    await waehle(1);
    await weiter('1', '?region=fahlmoos');
    await plaetze(1);
  },

  async 'menue-seiten'({ seite, oeffne }) {
    await oeffne(); await spielbar(seite);
    await seite.keyboard.press('F3'); await seite.getByText(/Ladezeit/).first().waitFor(); await seite.keyboard.press('F3');
    const {druck}=await standardpad(seite);
    const menu=seite.getByRole('dialog',{name:/^(Spielmenü|Spielstände|Einstellungen)$/}), taste=t=>seite.keyboard.press(t);
    const fokus=async id=>{
    await seite.locator('[data-menue-fokus="'+id+'"]:focus').waitFor({timeout:3000});
    await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    };
    const weiter=async n=>{while(n-->0)await taste('Tab');};
    await taste('Escape');
    await seite.locator('[data-menue-reiter="karte"]:focus').waitFor({timeout:3000});
    await weiter(3);await fokus('spielstaende');await taste('Enter');await fokus('zurueck');
    await seite.getByText('Platz 1 · aktiv',{exact:true}).waitFor({timeout:3000});
    await seite.getByRole('dialog',{name:'Spielstände',exact:true}).waitFor({timeout:3000});
    assert.equal(await menu.getByRole('listitem').count(),3);
    assert.equal(await menu.getByRole('button',{name:/Neu|Löschen/i}).count(),0);
    await taste('Escape');await fokus('spielstaende');
    await weiter(1);await fokus('einstellungen');await taste('Enter');await fokus('zurueck');
    await seite.getByRole('dialog',{name:'Einstellungen',exact:true}).waitFor({timeout:3000});
    await weiter(1);
    const regler = seite.locator('button[aria-label="Gesamtlautstärke verringern"]:focus');
    await regler.waitFor({timeout:2500});
    await taste('Enter');
    await menu.getByText('75%',{exact:true}).waitFor({timeout:2500});
    await druck(1);await fokus('einstellungen');
    await druck(0);await fokus('zurueck');
    await menu.getByText('75%',{exact:true}).waitFor({timeout:2500});
    await druck(15);await regler.waitFor({timeout:2500});
    await druck(15);await druck(0);
    await menu.getByText('80%',{exact:true}).waitFor({timeout:2500});
    await druck(1);await fokus('einstellungen');
    await druck(1);await menu.waitFor({state:'hidden',timeout:2500});
    await seite.locator('main[aria-label="Spielfeld"]:focus').waitFor({timeout:2500});
  },

  async menuepause({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    const uhr = seite.getByLabel('Tageszeit', { exact: true });
    await seite.getByLabel('Zeit anhalten', { exact: true }).waitFor();
    const figur = await seite.evaluateHandle(([x, z]) => window.__szene.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8), daten.staende.menuepause.spiel.position);
    const punkt = () => figur.evaluate(o => [o.position.x, o.position.z]);
    const menue = seite.getByRole('button', { name: 'Menü', exact: true });
    await menue.click();
    await seite.getByRole('button', { name: 'Karte', exact: true }).waitFor();
    const zeit = await uhr.inputValue(), ort = await punkt();
    // Ein gehaltener Analogstick liefert auch ohne neue Tastendrücke weiter Achsenwerte.
    await seite.evaluate(() => {
      const pad = { connected: true, mapping: 'standard', axes: [0, -1, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await seite.waitForTimeout(2600);
    const halt = await punkt(), angehalten = await uhr.inputValue();
    console.log('Menü mit Stick', { zeit, angehalten, ort, halt });
    assert.deepEqual(halt, ort, 'Kein Weiterlaufen unter der Karte');
    assert.equal(angehalten, zeit, 'Die Tageszeit bleibt in der Karte stehen');
    await seite.keyboard.press('Escape');
    await menue.waitFor();
    await seite.waitForFunction(([o, x, z]) => Math.hypot(o.position.x - x, o.position.z - z) > 0.5,
      [figur, ...ort], { timeout: 5000 });
    await seite.evaluate(() => { navigator.getGamepads()[0].axes[1] = 0; });
    await seite.waitForFunction(wert => document.querySelector('[aria-label="Tageszeit"]').value !== wert,
      zeit, { timeout: 5000 });
  },

  async stadelwandel({ seite, oeffne, daten }) {
    const ort = seite.locator('[data-ort="torfstadel"]');
    const dialog = seite.getByRole('dialog', { name: daten.torfstadel.name });
    const text = dialog.getByText(/keinen Befall mehr.*Hinterauer/);
    await oeffne();
    await spielbar(seite);
    await ort.click();
    await text.waitFor();
    await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
    await seite.getByText(/Die verbliebenen Tiere der Filze sind frei vom Befall/).waitFor();
    const [stand, rast] = await warteFassungen(seite, daten, beide => beide.every(h =>
      h?.spiel.letzteZuflucht === daten.torfstadel.id), 'Rast nach dem Bericht');
    assert.deepEqual(stand, rast);
    assert.deepEqual(stand.spiel.geheilt, daten.staende.stadelwandel.spiel.geheilt);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Vom Torfstadel zur Südgrenze', /Südrand/);
    await ort.click();
    await text.waitFor();
  },

  'feldbuch-gross': ({ seite, oeffne, daten }) => pruefeFeldbuch({
    seite, oeffne, spielbar, standardpad, warteAufSpielszene, position: daten.staende['feldbuch-gross'].spiel.position,
    breite: 1280, hoehe: 720,
  }),
  'feldbuch-klein': ({ seite, oeffne, daten }) => pruefeFeldbuch({
    seite, oeffne, spielbar, standardpad, warteAufSpielszene, position: daten.staende['feldbuch-klein'].spiel.position,
    breite: 640, hoehe: 360,
  }),

  async kartenfokus({ seite, oeffne }) {
    await seite.setViewportSize({ width: 640, height: 360 });
    await oeffne();
    await spielbar(seite);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.keyboard.press('F3');
    const { druck } = await standardpad(seite);
    const karte = seite.locator('[data-menue-reiter="karte"]:focus');
    const panel = seite.locator('[data-menue-inhalt]');
    const dritte = panel.getByRole('listitem').filter({ hasText: /Quellwasserprobe.*Abholen beim Wirt/ });
    const imBild = async () => {
      const probe = await dritte.boundingBox();
      const feld = await panel.boundingBox();
      assert(await dritte.evaluate(el => el === document.activeElement), 'Fokus auf der letzten Kultur');
      assert(probe && feld && probe.y >= Math.max(0, feld.y) - 1
        && probe.y + probe.height <= Math.min(seite.viewportSize().height, feld.y + feld.height) + 1,
      'Letzte Probe vollständig im Bild: ' + JSON.stringify({ probe, feld }));
    };
    for (const pad of [false, true]) {
      const taste = (nr, name) => pad ? druck(nr) : seite.keyboard.press(name);
      await taste(9, 'Escape');
      await karte.waitFor({ timeout: 5000 });
      await taste(13, 'ArrowDown');
      await seite.locator('[data-menue-inhalt]:focus').waitFor({ timeout: 5000 });
      for (let i = 0; i < 4; i++) await taste(15, 'Tab');
      await imBild();
      await taste(14, 'Shift+Tab');
      await taste(15, 'Tab');
      await imBild();
      await taste(9, 'Escape');
      await seite.getByRole('dialog', { name: 'Spielmenü' }).waitFor({ state: 'hidden', timeout: 5000 });
    }
  },

  async schmalekarte({ seite, oeffne, daten }) {
    await seite.setViewportSize({ width: 640, height: 540 });
    await oeffne();
    await spielbar(seite);
    const menue = seite.getByRole('button', { name: 'Menü', exact: true });
    await menue.click();
    const karte = seite.getByRole('button', { name: 'Karte', exact: true });
    const text = seite.getByText(daten.anreise.text, { exact: true });
    await text.waitFor();
    await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    const pos = await text.boundingBox();
    assert(pos && pos.y >= 0 && pos.y + pos.height <= 540, 'Wegtext beim Öffnen vollständig sichtbar');
    assert(await karte.evaluate(el => document.activeElement === el), 'Startfokus auf Karte');
    await seite.keyboard.press('Tab');
    await seite.keyboard.press('Enter');
    await seite.locator('[data-menue-reiter="beutel"][aria-pressed="true"]').waitFor();
    await seite.keyboard.press('Shift+Tab');
    await seite.keyboard.press('Enter');
    await text.waitFor();
    const panel = seite.getByRole('region', { name: 'Menüinhalt' });
    await seite.keyboard.press('End');
    assert(await panel.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1));
    await seite.keyboard.press('Home');
    assert.equal(await panel.evaluate(el => el.scrollTop), 0);
    await seite.keyboard.press('Escape');
    await menue.waitFor();
    await seite.waitForFunction(() => document.activeElement === document.querySelector('button[aria-label="Menü"]'));
  },

  async wegkarte({ seite, oeffne, daten }) {
    const pruefe = async (titel, text) => {
      await seite.getByRole('button', { name: 'Menü', exact: true }).click();
      await seite.getByRole('button', { name: 'Karte', exact: true }).click();
      const abschnitt = seite.locator('[aria-labelledby="karten-wegtext"]');
      await abschnitt.getByRole('heading', { name: titel, exact: true }).waitFor();
      await abschnitt.getByText(text, { exact: true }).waitFor();
      const leinwand = seite.getByRole('img', { name: 'Regionskarte', exact: true });
      const rahmen = await leinwand.boundingBox();
      assert(rahmen && rahmen.y + rahmen.height <= seite.viewportSize().height, 'Ganze Karte neben Wegtext sichtbar');

      await seite.keyboard.press('Escape');
      await abschnitt.waitFor({ state: 'hidden' });
    };
    await oeffne();
    await spielbar(seite);
    await pruefe('Vom Südrand zum Torfstadel', daten.anreise.text);
    await rasteAmTorfstadel(seite, daten);
    await oeffne();
    await spielbar(seite);
    await pruefe('Vom Torfstadel zu Hinterauer', daten.torfstadel.text);
  },

  molchrest: aufruf => laeufe.molchzug(aufruf, 1),
  molchsperre: aufruf => laeufe.molchzug(aufruf, 0),
  async molchzug({ seite, oeffne, daten }, soll = 2) {
    await oeffne();
    await spielbar(seite);
    const pruefeWeg = async muster => {
      await seite.getByRole('button', { name: 'Menü', exact: true }).click();
      const abschnitt = seite.locator('[aria-labelledby="karten-wegtext"]');
      await abschnitt.waitFor();
      assert.match(await abschnitt.innerText(), muster);
      await seite.keyboard.press('Escape');
      await abschnitt.waitFor({ state: 'hidden' });
    };
    const pruefe = (fassungen, rasten, anzahl) => {
      for (const { spiel } of fassungen) {
        assert.equal(spiel.reviere.rasten, rasten);
        assert.equal(spiel.besiegt.filter(id => daten.zug.bestand.includes(id)).length, soll === 1 ? 63 : 64);
        assert.equal(spiel.auftraege['ein-gelege-ohne-fahl'], 'angenommen');
        assert.equal(spiel.gereinigt.length, 0);
        const neu = spiel.reviere.zuwanderer ?? [];
        assert.equal(neu.length, anzahl, 'Nur bestätigte Zuwanderung');
        assert.equal(new Set(neu.map(v => v.quellId)).size, anzahl);
        for (const v of neu) {
          assert.equal(v.region, 'fahlmoos');
          assert.equal(v.quellRegion, 'oental');
          assert(daten.zug.quellen.some(q => q.id === v.quellId && q.stufe === v.stufe));
          assert(daten.zug.plaetze.some(p => p.x === v.x && p.z === v.z));
        }
      }
    };
    const bestaetige = async n => {
      await rasteAmTorfstadel(seite, daten);
      const fassungen = await warteFassungen(seite, daten,
        beide => beide.every(h => h?.spiel.reviere.rasten === n), 'Bestätigte Rast ' + n);
      pruefe(fassungen, n, n < 3 ? 0 : soll);
      return fassungen;
    };
    await bestaetige(1);
    const vor = await bestaetige(2);
    await pruefeWeg(soll ? /noch einmal im Torfstadel/ : /keine mehr nach/);
    await naechstenPutAbbrechen(seite, daten.schluessel[1]);
    await rasteAmTorfstadel(seite, daten);
    await seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' }).waitFor();
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), vor);
    await seiteVerbergen(seite);
    const nach = await warteFassungen(seite, daten,
      ([h]) => h && h.geschrieben !== vor[0].geschrieben, 'Autosave nach Abbruch der dritten Rast');
    pruefe(nach, 2, 0);
    assert.deepEqual(nach[1], vor[1]);
    const dritt = await bestaetige(3);
    await oeffne();
    await spielbar(seite);
    const neu = await liesFassungen(seite, daten.schluessel);
    pruefe(neu, 3, soll);
    assert.deepEqual(neu[0].spiel.reviere, dritt[0].spiel.reviere);
    assert.deepEqual(neu[1], dritt[1]);
    await pruefeWeg(soll === 2 ? /240 und 350/ : soll === 1 ? /240 Meter/ : /keine mehr nach/);
  },

  async talrast({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const alt = await liesFassungen(seite, daten.schluessel);
    assert(alt.every(h => h.spiel.talwandel !== true));
    await rasteAmTorfstadel(seite, daten);
    const beide = await liesFassungen(seite, daten.schluessel);
    assert(beide.every(h => h.spiel.talwandel === true), 'Wandel nach erster Rast mit frühem Sieg');
    const erfolg = seite.getByText('Ausgeruht.', { exact: true });
    await erfolg.waitFor();
    await erfolg.waitFor({ state: 'hidden', timeout: 8000 });
    await oeffne();
    await spielbar(seite);
    await seiteVerbergen(seite);
    const [stand, rast] = await warteFassungen(seite, daten,
      ([h]) => h.geschrieben !== beide[0].geschrieben, 'Torfstadel nach Neuladen');
    assert.equal(stand.spiel.talwandel, true);
    assert.deepEqual(rast, beide[1]);
  },

  async ankunftszuflucht({ seite, oeffne, daten }) {
    // Der erste Schreibversuch im Ziel scheitert. Nach der Wiederholung bleibt
    // der Reiseparameter durch eine gesperrte Adressbereinigung erhalten.
    await seite.addInitScript(([key, wert]) => {
      if (!new URLSearchParams(location.search).has('reise')) return;
      const start = Number(sessionStorage.getItem('test-zuflucht')) + 1;
      sessionStorage.setItem('test-zuflucht', String(start));
      if (start === 1) sessionStorage.setItem(key, wert);
      if (start === 2) history.replaceState = () => { throw Error('Test nach Ankunft'); };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const anfrage = put.apply(this, args);
        if (args[1] === 'platz-1/aktuell' && !document.querySelector('canvas')) {
          const n = Number(sessionStorage.getItem('test-versuche'));
          sessionStorage.setItem('test-versuche', String(n + 1));
          if (start === 1) this.transaction.abort();
        }
        return anfrage;
      };
    }, daten.merkmal);
    await oeffne('/' + daten.aufwachsuche);
    const erneut = seite.getByRole('button', { name: 'Aufwachen erneut versuchen' });
    await erneut.waitFor();
    const quelle = daten.staende.ankunftszuflucht;
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), [quelle, quelle]);
    const fehler = seite.getByRole('alertdialog', { name: 'Aufwachen fehlgeschlagen' });
    await fehler.waitFor();
    assert(await erneut.evaluate(el => document.activeElement === el), 'Fokus beim Wiederholen');
    await seite.keyboard.press('Tab');
    assert(await fehler.getByRole('link').evaluate(el => document.activeElement === el));
    await seite.keyboard.press('Shift+Tab');
    assert(await erneut.evaluate(el => document.activeElement === el));
    await seite.keyboard.press('Enter');
    await spielbar(seite);
    assert(new URL(seite.url()).searchParams.has('reise'));
    const [ziel] = await liesFassungen(seite, daten.schluessel);
    amOrt(ziel.spiel.position, daten.aufwachpunkt, 'Aufwachen nach abgebrochener Ankunft');
    await seite.reload();
    await spielbar(seite);
    await seite.locator('[data-ort="torfstadel"]').waitFor();
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
    assert.equal(await seite.evaluate(() => sessionStorage.getItem('test-versuche')), '2');
    assert.equal(await seite.evaluate(key => sessionStorage.getItem(key), daten.merkmal[0]), null);
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    amOrt(stand.spiel.position, daten.aufwachpunkt, 'Kein zweiter Sprung');
    assert.equal(stand.spiel.talwandel, true);
    assert.deepEqual(rast, quelle);
  },

  async aufwachreise({ seite, oeffne, daten }) {
    // Übergabe des vorhandenen Aufwachpfads nachbilden. Die Spielfigur stirbt hier nicht.
    await seite.addInitScript(([key, wert]) => {
      if (new URLSearchParams(location.search).has('reise')) sessionStorage.setItem(key, wert);
    }, daten.merkmal);
    await oeffne('/' + daten.aufwachsuche);
    await spielbar(seite);
    await seite.locator('[data-ort="torfstadel"]').waitFor();
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    amOrt(stand.spiel.position, daten.aufwachpunkt, 'Aufwachen an der Zuflucht im anderen Gebiet');
    assert.equal(stand.spiel.region, 'fahlmoos');
    assert.equal(stand.spiel.talwandel, true);
    assert.deepEqual(rast, daten.staende.aufwachreise);
    assert.equal(await seite.evaluate(key => sessionStorage.getItem(key), daten.merkmal[0]), null);
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="torfstadel"]').waitFor();
  },

  async torfkern({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.getByRole('button', { name: 'Menü', exact: true }).click();
    await seite.getByRole('button', { name: 'Karte', exact: true }).click();
    await seite.getByText('Abholen · ' + daten.hinterauer.name, { exact: true }).first().waitFor();
    await seite.keyboard.press('Escape');
    const ort = seite.locator('[data-ort="torfhuette-stecherin"]');
    await ort.click();
    const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
    const abholen = dialog.getByRole('button', { name: 'Abschließen', exact: true });
    const annehmen = titel => dialog.getByText(titel, { exact: true }).locator('..')
      .getByRole('button', { name: 'Annehmen', exact: true }).click();
    await abholen.click();
    await annehmen('Ein Gelege ohne Fahl');
    await abholen.click();
    await annehmen('Was unter dem Torf brütet');
    await abholen.click();
    await dialog.getByText(daten.heilweg.mitProben, { exact: true }).waitFor();
    const [stand, rast] = await warteFassungen(seite, daten,
      ([h]) => h.spiel.auftraege['was-unter-dem-torf-bruetet'] === 'abgeholt', 'Alle drei Aufträge abgeholt');
    for (const id of daten.brutmutter.reinkulturen) assert.equal(stand.spiel.beutel[id], 1);
    assert.deepEqual(rast, daten.staende.torfkern);
    assert.deepEqual(stand.spiel.regenten, daten.staende.torfkern.spiel.regenten);
    await oeffne();
    await spielbar(seite);
    await ort.click();
    await dialog.getByText(daten.heilweg.mitProben, { exact: true }).waitFor();
    assert.equal(await abholen.count(), 0);
  },

  async aufwachschreibung({ seite, oeffne, daten }, sturz = false) {
    // Der Begegnungsbericht konnte am Ausgangsort noch nicht gesichert werden.
    await oeffne();
    await spielbar(seite);
    await seite.getByText(/F Reinigen/).first().waitFor();
    await seite.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const anfrage = put.apply(this, args);
        if (args[1] === 'platz-1/aktuell' && args[0].spiel.gesehen.includes('myzelmolch')) this.transaction.abort();
        return anfrage;
      };
      window.schreibenErlauben = () => { IDBObjectStore.prototype.put = put; };
    });
    if (sturz) await sturzImMoor(seite, daten);
    const erneut = seite.getByRole('button', { name: 'Aufwachen erneut versuchen' });
    await erneut.waitFor({ timeout: sturz ? 12000 : 100000 });
    const [vorher] = await liesFassungen(seite, daten.schluessel);
    assert(!vorher.spiel.gesehen.includes('myzelmolch'));
    assert.equal(vorher.spiel.region, 'fahlmoos');
    await seite.evaluate(() => window.schreibenErlauben());
    await erneut.click();
    await seite.waitForURL(url => url.searchParams.get('region') === 'oental');
    await spielbar(seite);
    await seite.locator('[data-ort="terrasse-saal"]').waitFor();
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'oental');
    amOrt(stand.spiel.position, daten.saalpunkt, 'Aufwachen nach erneutem Speichern');
    assert(stand.spiel.gesehen.includes('myzelmolch'));
    assert.deepEqual(rast, daten.staende.aufwachschreibung);
  },

  async aufwachfehler({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.getByText(/F Reinigen/).first().waitFor();
    await seite.evaluate(() => {
      const setze = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, wert) {
        if (key === 'brachland.reise') throw new DOMException('Test', 'QuotaExceededError');
        return setze.call(this, key, wert);
      };
    });
    const erneut = seite.getByRole('button', { name: 'Aufwachen erneut versuchen' });
    await erneut.waitFor({ timeout: 100000 });
    await seite.getByRole('alert').filter({ hasText: 'Sitzungsspeicher' }).waitFor();
    const vorher = await liesFassungen(seite, daten.schluessel);
    assert.equal(vorher[0].spiel.region, 'fahlmoos');
    assert(vorher[0].spiel.gesehen.includes('myzelmolch'));
    await seiteVerbergen(seite);
    await seite.reload();
    await erneut.waitFor();
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), vorher);
    await erneut.click();
    await seite.waitForURL(url => url.searchParams.get('region') === 'oental');
    await spielbar(seite);
    await seite.locator('[data-ort="terrasse-saal"]').waitFor();
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'oental');
    amOrt(stand.spiel.position, daten.saalpunkt, 'Aufwachen nach Wiederholung');
    assert.deepEqual(stand.spiel.gesehen, vorher[0].spiel.gesehen);
    assert.deepEqual(rast, daten.staende.aufwachfehler);
  },

  async molchrueckkehr({ seite, oeffne, daten }, sturz = false) {
    // Die Spielfigur bleibt an einem befallenen Wildvorkommen stehen. Kein
    // gesetztes Kampfende, keine Parameter für Kampf oder Regionswahl.
    await oeffne();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
    await seite.getByText(/F Reinigen/).first().waitFor();
    if (sturz) await sturzImMoor(seite, daten);
    await seite.waitForURL(url => url.searchParams.get('region') === 'oental', { timeout: sturz ? 12000 : 100000 });
    await spielbar(seite);
    await seite.locator('[data-ort="terrasse-saal"]').waitFor();
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'oental');
    amOrt(stand.spiel.position, daten.saalpunkt, 'Aufwachen nach der Wildbegegnung');
    assert(stand.spiel.gesehen.includes('myzelmolch'), 'Begegnungsbericht muss vor der Abreise gesichert sein');
    if (sturz) {
      assert.equal(stand.spiel.gesehen.filter(id => id === 'myzelmolch').length, 1);
      assert.deepEqual(stand.spiel.besiegt, daten.staende.molchrueckkehr.spiel.besiegt);
      assert.deepEqual(stand.spiel.beutel, daten.staende.molchrueckkehr.spiel.beutel);
    }
    assert.equal(stand.spiel.talwandel, true);
    assert.deepEqual(stand.spiel.gereinigt, daten.staende.molchrueckkehr.spiel.gereinigt);
    assert.deepEqual(stand.spiel.fragmente, daten.staende.molchrueckkehr.spiel.fragmente);
    assert.deepEqual(rast, daten.staende.molchrueckkehr, 'Tod erzeugt keine neue Rast');
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="terrasse-saal"]').waitFor();
  },

  async beckenweg({ seite, oeffne, daten }) {
    // Gleicher Weg aus dem trockenen Uferbereich. Die beiden Zustände
    // werden unabhängig geladen und schreiben keinen Talwandel.
    const { bereiteSpielweg, laufeSpielweg } = await import('./hofwestroute.mjs');
    const punkte = [[204.352102, -1564.402355], [191, -1551.29], [177.46, -1537.99]];
    const [x, z] = punkte[0];
    const hoehen = [];
    for (const phase of ['vor', 'nach']) {
      const suche = new URLSearchParams({ region: 'oental', weltlook: '1', messung: '1',
        beckenprobe: phase, absetzen: [x, z, 135].join(','), zeit: '.26' });
      await oeffne('/?' + suche);
      await spielbar(seite);
      await seite.getByText(/Ladezeit/).first().waitFor();
      const figur = await seite.evaluateHandle(([x, z]) => window.__szene.children.find(o =>
        o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8), punkte[0]);
      try {
        await bereiteSpielweg(seite, { punkte, blick: 135 * Math.PI / 180 }, 32000);
        const lauf = await laufeSpielweg(seite, 35000);
        assert.equal(lauf.fehler, null);
        assert.equal(lauf.wegpunkte.length, 2);
        // Auftrieb und Schritt nach dem Anhalten einschwingen lassen.
        await seite.waitForTimeout(800);
        const ziel = await figur.evaluate(o => o.position.toArray());
        hoehen.push(ziel[1]);
        console.log('Absetzbecken', phase, ziel);
        assert(Math.hypot(ziel[0] - punkte[2][0], ziel[2] - punkte[2][1]) < 1);
        await seite.keyboard.down('s');
        try {
          await seite.waitForFunction(({ figur, x, z }) => Math.hypot(figur.position.x - x, figur.position.z - z) < 1.5,
            { figur, x, z }, { timeout: 35000 });
        } finally { await seite.keyboard.up('s'); }
      } finally { await figur.dispose(); }
    }
    // Oberer Spielpegel 45,851 m minus 1,15 m Tiefgang. Auf der abgesenkten Stufe läuft die Figur am Boden.
    assert(Math.abs(hoehen[0] - 44.701) < 0.05, 'Auftrieb am oberen Spiegel');
    assert(hoehen[0] - hoehen[1] > 0.35, 'Fußpunkt beim Waten muss der Sohle folgen');
    const beide = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(beide, [daten.staende.beckenweg, daten.staende.beckenweg]);
  },

  tageslauf: aufruf => laeufe.torfweg(aufruf, true),

  async torfweg(aufruf, tageslauf = false) {
    const { seite, oeffne, daten } = aufruf;
    const { bereiteSpielweg, laufeSpielweg } = await import('./hofwestroute.mjs');
    const { laufzeiten } = await import('./bildzeiten.mjs');
    const punkte = await daten.torfweg();
    const torfspur = !tageslauf && process.env.MESS_TORFSPUR === '1'
      ? await (await import('./torfspur.mjs')).beginneTorfspur(seite, await daten.torfraster(),
          { bank: DATENBANK, laden: LADEN, key: daten.schluessel[0] })
      : null;
    await oeffne();
    await spielbar(seite);
    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos');
    await seite.getByText(daten.anreise.text, { exact: true }).waitFor();
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.keyboard.press('F3');
    if (tageslauf) {
      // Unveränderte Einreise, zehn Wechsel der Spieluhr auf dem ersten Abschnitt.
      const ring = () => seite.evaluate(() => {
        const netze = [];
        window.__szene.traverseVisible(o => {
          const u = o.material?.uniforms;
          if (o.isMesh && o.renderOrder === -500 && u?.uFernSonne) {
            netze.push({ id: o.geometry.id, indices: o.geometry.index.count,
              licht: [...u.uFernSonne.value.toArray(), ...u.uFernDirekt.value.toArray()] });
          }
        });
        return netze;
      });
      await seite.waitForTimeout(3000);
      const vorher = await ring();
      assert.equal(vorher.length, 1, 'Genau ein geladener Fernring');
      const [a, b] = punkte;
      await bereiteSpielweg(seite, { punkte: [a, a.map((v, i) => v + (b[i] - v) * 0.3)], blick: 0 }, 32000);
      const lauf = await laufeSpielweg(seite, 35000);
      const nachher = await ring();
      console.log('Tageslauf', { vorher, nachher, zeiten: laufzeiten(lauf.bilder) });
      assert.equal(lauf.fehler, null);
      assert.equal(lauf.wegpunkte.length, 1);
      assert.equal(nachher.length, 1);
      assert.notDeepEqual(nachher[0].licht, vorher[0].licht, 'Tageslicht muss weiterlaufen');
      assert.equal(nachher[0].indices, vorher[0].indices);
      assert.equal(nachher[0].id, vorher[0].id, 'Der Tageslauf darf das Ringnetz nicht ersetzen');
      return;
    }
    await bereiteSpielweg(seite, { punkte, blick: 0 }, 720000);
    const fortschritt = setInterval(() => {
      void seite.evaluate(() => {
        const route = window.__hofwestroute;
        return [route.wegpunkte.length, ...route.bilder.at(-1)?.slice(1) ?? []];
      }).then(([nr, x, z]) => console.log('Torfweg bis Wegpunkt', nr, 'bei', x, z), () => {});
    }, 30000);
    const lauf = await laufeSpielweg(seite, 725000).finally(() => clearInterval(fortschritt));
    const meter = punkte.slice(1).reduce((summe, [x, z], i) =>
      summe + Math.hypot(x - punkte[i][0], z - punkte[i][1]), 0);
    console.log('Torfweg', { sollMeter: meter, erreicht: lauf.wegpunkte.length, ziel: punkte.length - 1,
      zeiten: laufzeiten(lauf.bilder) });
    if (torfspur) await torfspur(lauf);
    if (lauf.fehler) console.log((await seite.locator('body').innerText()).slice(0, 320));
    assert.equal(lauf.fehler, null);
    assert.equal(lauf.wegpunkte.length, punkte.length - 1);
    await rasteAmTorfstadel(seite, daten);
    await oeffne();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
    await seite.locator('[data-ort="torfstadel"]').waitFor();
  },

  async torfstadel({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await rasteAmTorfstadel(seite, daten);
  },

  async wildabstand({ seite, oeffne, daten }) {
    const { laufeBrowserSpielweg } = await import('./spielweg.mjs');
    // D665, zweiter Molch bis zur Torfhütte. Die Steuerung entfernt sich nur,
    // ohne zu schlagen, zu reinigen oder eine Niederlage hinzunehmen.
    const punkte = [[627.757157, -421.421123], [618, -420], [588, -444], [552, -462], [510, -504], [486, -534], [444, -582], [402, -624], [360, -672], [356.728761, -682.220458]];
    await oeffne();
    await spielbar(seite);
    const kampf = seite.locator('[data-kampf]');
    await kampf.waitFor({ timeout: 15_000 });
    const [vorher, rast] = await liesFassungen(seite, daten.schluessel);
    const gang = await laufeBrowserSpielweg(seite, { blick: 0, punkte }, { abweichungM: .95 });
    console.log(gang.gegangenM, gang.abweichungMaxM, gang.fehler);
    assert.equal(gang.fehler, null);
    assert(gang.fertig);
    await seite.waitForTimeout(1200);
    assert.equal(await kampf.count(), 0, 'Der Molchkampf blieb über 350 Meter bis zur Hütte aktiv');
    await seite.locator('[data-ort="torfhuette-stecherin"]').click();
    const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
    await dialog.waitFor();
    const [stand, nachrast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.gesehen.includes('myzelmolch') && Math.hypot(h.spiel.position[0] - punkte.at(-1)[0],
        h.spiel.position[1] - punkte.at(-1)[1]) < 6, 'Molch gesichtet und zur Torfhütte zurückgekehrt');
    for (const feld of ['beutel', 'marke', 'begegnungen', 'gereinigt', 'besiegt', 'gefangen', 'auftraege', 'lagerSieg']) {
      assert.deepEqual(stand.spiel[feld], vorher.spiel[feld], feld);
    }
    assert.deepEqual(nachrast, rast);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="torfhuette-stecherin"]').waitFor();
    assert.equal(await kampf.count(), 0);
  },

  async dienstkarte({ seite, oeffne, daten }) {
    const { laufeBrowserSpielweg } = await import('./spielweg.mjs');
    const hin = [[351.763822, -687.185397], [341.38, -698.115], [325.38, -826.115], [309.38, -850.115], [125.38, -1026.115], [109.38, -1058.115], [109.38, -1082.115], [87.38, -1088.115], [87.38, -1084.115]];
    const punkte = [...hin, ...hin.slice(0, -1).reverse()];
    await oeffne();
    await spielbar(seite);
    const knopf = seite.locator('[data-ort="torfhuette-stecherin"]');
    await knopf.click();
    const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
    const auftrag = titel => dialog.getByText(titel, { exact: true }).locator('..');
    const karte = auftrag('Die Karte hinter Glas');
    await karte.getByRole('button', { name: 'Annehmen' }).click();
    const [vorher, rast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['die-karte-hinter-glas'] === 'angenommen', 'Dienstkarte angenommen');
    assert(!vorher.spiel.fragmente.includes('diensthuette-hochrunst'));
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    let gelesen = false;
    const gang = await laufeBrowserSpielweg(seite, { blick: 0, punkte }, {
      abweichungM: .95,
      beiPause: async ({ art, name }) => {
        if (art === 'fenster') return;
        assert.equal(art, 'fund');
        const text = seite.getByRole('dialog', { name, exact: true });
        await text.waitFor();
        if ((await text.innerText()).includes('BRUTANLAGE FILZE III')) {
          gelesen = true;
        }
        await seite.keyboard.press('Escape');
        await text.waitFor({ state: 'hidden' });
      },
    });
    console.log(gang.gegangenM, gang.abweichungMaxM, gang.fehler);
    assert.equal(gang.fehler, null);
    assert(gang.fertig && gelesen);
    await knopf.click();
    await karte.getByRole('button', { name: 'Abschließen' }).click();
    await auftrag('Ein Gelege ohne Fahl').getByRole('button', { name: 'Annehmen' }).click();
    const [stand, nachrast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['ein-gelege-ohne-fahl'] === 'angenommen', 'Folgeauftrag nach dem Hüttenweg');
    assert.equal(stand.spiel.auftraege['die-karte-hinter-glas'], 'abgeholt');
    assert(stand.spiel.fragmente.includes('diensthuette-hochrunst'));
    assert.equal(stand.spiel.beutel['regelkarte-inkubator'], 1);
    assert.deepEqual(nachrast, rast);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /0\/2 gereinigt/);
  },

  async hinterauer({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="torfhuette-stecherin"]').click();
    const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
    await dialog.getByText(/Innen am offenen Türflügel/).waitFor();
    const nimm = titel => dialog.getByText(titel, { exact: true }).locator('..')
      .getByRole('button', { name: 'Annehmen', exact: true }).click();
    await dialog.getByText('Wenn die Brutwärme nachlässt', { exact: true }).waitFor();
    await nimm('Die Karte hinter Glas');
    await dialog.getByRole('button', { name: 'Abschließen' }).click();
    await dialog.getByText('Ein Gelege ohne Fahl', { exact: true }).waitFor();
    await nimm('Ein Gelege ohne Fahl');
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['ein-gelege-ohne-fahl'] === 'angenommen', 'Folgeauftrag bei Hinterauer');
    assert.equal(stand.spiel.auftraege['die-karte-hinter-glas'], 'abgeholt');
    assert.equal(stand.spiel.beutel['regelkarte-inkubator'], 1);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /0\/2 gereinigt/);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /0\/2 gereinigt/);
  },

  async regentenwahl({ seite, oeffne, daten }) {
    const messen = process.env.MESS_WEHRDIALOG === '1'
      ? await (await import('./wehrdialog.mjs')).bereiteWehrdialog(seite, daten.flussvater.name) : null;
    await oeffne('/?erloesen=0');
    await spielbar(seite);
    const knopf = seite.getByRole('button', { name: 'Aktion wählen', exact: true });
    const dialog = seite.getByRole('dialog', { name: daten.flussvater.name });
    const oeffnen = async () => {
      await knopf.waitFor();
      await seite.keyboard.press('f');
      await dialog.locator('button:enabled:focus').waitFor();
      await dialog.locator('button:enabled').filter({ hasText: 'Mit Reinkulturen reinigen' }).waitFor();
      assert.equal(await dialog.locator('button:focus').innerText(), 'Abbrechen');
    };
    const abbrechen = async () => {
      await seite.keyboard.press('Escape');
      await knopf.waitFor();
      assert(await knopf.evaluate(el => el === document.activeElement));
    };
    if (messen) {
      await knopf.waitFor();
      await messen(oeffnen, abbrechen);
    } else {
      await oeffnen();
      await abbrechen();
    }
    const [alt] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(alt.spiel.beutel, daten.staende.regentenwahl.spiel.beutel);
    await oeffnen();
    await seite.keyboard.press('Tab');
    await seite.keyboard.press('Tab');
    assert.match(await dialog.locator('button:focus').innerText(), /Mit Reinkulturen reinigen/);
    await seite.keyboard.press('Enter');
    await seite.getByRole('button', { name: 'Flussvater ansprechen' }).waitFor();
    const [neu] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.geheilt?.includes(daten.flussvater.id), 'Reinigung per Tastatur');
    assert.deepEqual(neu.spiel.beutel, { kraeutersud: 2 });
    assert.deepEqual(neu.spiel.besiegt, alt.spiel.besiegt);
  },

  async 'regentenwahl-pad'({ seite, oeffne, daten }) {
    await oeffne('/?erloesen=0');
    await spielbar(seite);
    const knopf = seite.getByRole('button', { name: 'Aktion wählen', exact: true });
    const dialog = seite.getByRole('dialog', { name: daten.flussvater.name });
    const fokus = text => dialog.locator('button:focus').filter({ hasText: text }).waitFor();
    await knopf.waitFor();

    const A = 0, B = 1, X = 2, START = 9, RUNTER = 13;
    const { setze, druck } = await standardpad(seite);
    const bereit = async () => {
      await dialog.locator('button:enabled').filter({ hasText: 'Mit Reinkulturen reinigen' }).waitFor();
      await fokus('Abbrechen');
    };
    const geschlossen = async () => {
      await dialog.waitFor({ state: 'hidden' });
      await knopf.waitFor();
      assert(await knopf.evaluate(el => el === document.activeElement), 'Fokus zurück auf Aktion wählen');
    };

    // Das vor dem Öffnen gehaltene B darf beim Loslassen nicht abbrechen.
    await setze([B], 1);
    await setze([B, X]);
    await bereit();
    await setze([]);
    await fokus('Abbrechen');
    await druck(B);
    await geschlossen();

    await druck(X);
    await bereit();
    await druck(START);
    await geschlossen();
    const [alt] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(alt.spiel.beutel, daten.staende['regentenwahl-pad'].spiel.beutel);

    await setze([X, A]);
    await bereit();
    await setze([]);
    await druck(RUNTER);
    await fokus('Stellen');
    // A wird im selben Pad-Bild vor Richtung unten gemeldet. Keine Aktion am alten Fokus.
    await setze([A, RUNTER]);
    await fokus('Mit Reinkulturen reinigen');
    await setze([A]);
    const [nochAlt] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(nochAlt.spiel.beutel, alt.spiel.beutel);
    await setze([]);
    await setze([A]);
    await seite.getByRole('button', { name: 'Flussvater ansprechen' }).waitFor();
    await setze([A]);
    await setze([]);
    const [neu] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.geheilt?.includes(daten.flussvater.id), 'Reinigung per Standardcontroller');
    assert.deepEqual(neu.spiel.beutel, { kraeutersud: 2 });
    assert.deepEqual(neu.spiel.besiegt, alt.spiel.besiegt);
    await druck(X);
    await seite.getByRole('dialog', { name: /Protokoll/i }).waitFor();
  },

  async zieloffline({ seite, oeffne, kontext, server, daten, fehlanfragen, warnungen }) {
    // Ein wirklich warmes Œntal und eine noch nie geladene Zielwelt.
    await oeffne();
    await spielbar(seite);
    await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
    await oeffne();
    await spielbar(seite);
    await warteBisOfflineBereit(seite, ['/world/oental.json', ...daten.lichtOental]);
    // Auch nachgeladene Hausbestandteile müssen vor der Sperre vollständig im Cache sein.
    await warteAufCache(seite, async () => {
      const vorhang = performance.getEntriesByType('resource').find(e =>
        new URL(e.name).pathname === '/bauten/hof-708-vorhang.glb');
      return vorhang && (await caches.match(vorhang.name))?.ok;
    }, undefined, 'Hofvorhang');
    assert(await seite.evaluate(async () =>
      !!(await caches.match('/world/oental.json')) && !(await caches.match('/world/fahlmoos.json'))));
    server.setzeNetz(false);
    try {
      await kontext.setOffline(true);
      await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos', true);
      await seite.getByRole('alert').filter({ hasText: 'Ankunft' }).waitFor();
      const [stand, rast] = await liesFassungen(seite, daten.schluessel);
      assert.equal(stand.spiel.region, 'oental');
      assert.deepEqual(rast, daten.staende.zieloffline);
      const bis = fehlanfragen.length, bisWarnung = warnungen.length;
      await seite.getByRole('link', { name: 'Am letzten gesicherten Ort fortsetzen' }).click();
      await spielbar(seite);
      await warteAufSpielszene(seite);
      assert.deepEqual(fehlanfragen.slice(bis), [], 'Gesicherte Ausgangswelt lädt vollständig ohne Netz');
      assert.deepEqual(warnungen.slice(bisWarnung), []);
      assert.equal(new URL(seite.url()).search, '');
      assert.equal(await seite.evaluate(() => sessionStorage.getItem('brachland.reise')), null);
      const [neu, sicher] = await liesFassungen(seite, daten.schluessel);
      amOrt(neu.spiel.position, stand.spiel.position, 'Fortsetzung bei kalter Zielwelt');
      assert.deepEqual(sicher, rast);
    } finally {
      server.setzeNetz(true);
      await kontext.setOffline(false);
    }
  },

  async doppelsperre(aufruf) {
    await aufruf.seite.addInitScript(() => {
      if (new URLSearchParams(location.search).has('reise')) {
        history.replaceState = () => { throw new DOMException('Test', 'SecurityError'); };
      }
    });
    await laeufe.sitzungslesefehler(aufruf);
  },

  async sitzungslesefehler({ seite, oeffne, daten }) {
    // Erst die Ankunft blockieren. Nach der Rückkehr ist der Speicher wieder lesbar.
    await seite.addInitScript(() => {
      if (!new URLSearchParams(location.search).has('reise') || sessionStorage.getItem('leseprobe')) return;
      sessionStorage.setItem('leseprobe', '1');
      const lies = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        if (key === 'brachland.reise') throw new DOMException('Test', 'SecurityError');
        return lies.call(this, key);
      };
    });
    await oeffne();
    await spielbar(seite);
    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos', true);
    await seite.getByRole('alert').filter({ hasText: 'Ankunft' }).waitFor();
    await seite.getByRole('link', { name: 'Am letzten gesicherten Ort fortsetzen' }).click();
    await spielbar(seite);
    await seite.goBack();
    await spielbar(seite);
    await seite.reload();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '');
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'oental');
    assert.deepEqual(rast, daten.staende.sitzungslesefehler);
  },

  async sitzungsfehler({ seite, oeffne, daten }) {
    await seite.addInitScript(() => {
      const setze = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, wert) {
        if (key === 'brachland.reise') throw new DOMException('Test', 'QuotaExceededError');
        return setze.call(this, key, wert);
      };
    });
    await oeffne();
    await spielbar(seite);
    const quelle = seite.url();
    await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, null);
    await seite.locator('[role=status]:focus').filter({ hasText: 'Sitzungsspeicher' }).waitFor();
    assert.equal(seite.url(), quelle);
    const [vorher] = await liesFassungen(seite, daten.schluessel);
    await seiteVerbergen(seite);
    const [neu] = await warteFassungen(seite, daten, ([h]) => h?.geschrieben !== vorher.geschrieben, 'Weiterspielen');
    assert.equal(neu.spiel.region, 'fahlmoos');
  },

  async reiseneustart({ seite, oeffne, daten }) {
    // Einmal die Ankunft abbrechen, beim zweiten Start den Commit erlauben,
    // aber die URL nicht bereinigen. Der dritte Start darf nicht erneut ankommen.
    await seite.addInitScript(() => {
      if (!new URLSearchParams(location.search).has('reise')) return;
      const start = Number(sessionStorage.getItem('test-start')) + 1;
      sessionStorage.setItem('test-start', String(start));
      let verborgen = false;
      window.addEventListener('pagehide', () => { verborgen = true; });
      document.addEventListener('visibilitychange', () => { verborgen ||= document.hidden; });
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const anfrage = put.apply(this, args);
        if (args[1] === 'platz-1/aktuell') {
          const spur = JSON.parse(sessionStorage.getItem('test-put') ?? '[]');
          spur.push({ start, verborgen, szene: !!document.querySelector('canvas'), ort: args[0]?.spiel?.position });
          sessionStorage.setItem('test-put', JSON.stringify(spur));
          if (start === 1) this.transaction.abort();
        }
        return anfrage;
      };
      if (start === 2) history.replaceState = () => { throw Error('Test vor URL-Bereinigung'); };
    });
    await oeffne();
    await spielbar(seite);
    await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, 'oental', true);
    await seite.getByRole('alert').filter({ hasText: 'Ankunft' }).waitFor();
    const reise = seite.url();
    assert(new URL(reise).searchParams.has('reise'));
    await seite.reload({ waitUntil: 'domcontentloaded' });
    await spielbar(seite);
    assert.equal(seite.url(), reise);
    const [stand] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'oental');
    await seite.reload({ waitUntil: 'domcontentloaded' });
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '?region=oental');
    const spur = await seite.evaluate(() => JSON.parse(sessionStorage.getItem('test-put')));
    // pagehide schreibt die laufende Position auch beim Reload nach dem Commit.
    // Nur dieser nachgewiesene Fall ist eine Positionssicherung statt einer Ankunft.
    assert.deepEqual(spur.filter(e => !e.verborgen).map(e => [e.start, e.szene]), [[1, false], [2, false]]);
    for (const e of spur) {
      if (e.verborgen) assert(e.start === 2 && e.szene, 'Keine Positionssicherung vor dem Spielbeginn');
      amOrt(e.ort, daten.ankunftsort, 'Nur die bestätigte Zielposition schreiben');
    }
    assert.equal(await seite.evaluate(() => sessionStorage.getItem('brachland.reise')), null);
    const [neu, rast] = await liesFassungen(seite, daten.schluessel);
    amOrt(neu.spiel.position, daten.ankunftsort, 'Position nach zweitem Neustart');
    assert.deepEqual(rast, daten.staende.reiseneustart);
  },

  reinigung: aufruf => amWehrHeilen(aufruf, false),
  spaetheilung: aufruf => amWehrHeilen(aufruf, true),

  async verlauf({ seite, oeffne, daten }) {
    await seite.addInitScript(() => {
      window.addEventListener('pageshow', e => {
        if (e.persisted) sessionStorage.setItem('test-wiederhergestellt', 'ja');
      });
    });
    await oeffne();
    await spielbar(seite);
    await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, 'oental');
    const [ziel, rast] = await liesFassungen(seite, daten.schluessel);
    assert.equal(ziel.spiel.region, 'oental');
    assert.deepEqual(rast, daten.staende.verlauf);
    for (const sprung of ['goBack', 'goForward']) {
      await seite[sprung]({ waitUntil: 'commit' });
      await seite.waitForURL(url => !url.search || url.search === '?region=oental');
      await spielbar(seite);
      assert.equal(await seite.evaluate(() => sessionStorage.getItem('brachland.reise')), null);
      const [vorher] = await liesFassungen(seite, daten.schluessel);
      await seiteVerbergen(seite);
      const [aktuell, rueckfall] = await warteFassungen(seite, daten,
        ([h]) => !!h && h.geschrieben !== vorher.geschrieben, 'Position nach Verlauf');
      assert.equal(aktuell.spiel.region, 'oental');
      amOrt(aktuell.spiel.position, daten.ankunftsort, 'Position nach ' + sprung);
      assert.deepEqual(rueckfall, rast);
    }
    const wiederhergestellt = await seite.evaluate(() => sessionStorage.getItem('test-wiederhergestellt') === 'ja');
    console.log('Verlauf mit beobachtetem pageshow.persisted:', wiederhergestellt);
    await oeffne('/?region=fahlmoos');
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
    await seiteVerbergen(seite);
    await oeffne();
    await spielbar(seite);
    const [aktuell] = await liesFassungen(seite, daten.schluessel);
    assert.equal(aktuell.spiel.region, 'oental', 'Direktlink überschreibt keine fremde Position');
  },

  async ankunftsfehler({ seite, oeffne, daten }) {
    await seite.addInitScript(() => {
      if (!new URLSearchParams(location.search).has('reise')) return;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const anfrage = put.apply(this, args);
        if (args[1] === 'platz-1/aktuell') this.transaction.abort();
        return anfrage;
      };
    });
    await oeffne();
    await spielbar(seite);
    await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, 'oental', true);
    await seite.getByRole('alert').filter({ hasText: 'Ankunft' }).waitFor();
    await seiteVerbergen(seite);
    assert.deepEqual(await liesFassungen(seite, daten.schluessel),
      [daten.staende.ankunftsfehler, daten.staende.ankunftsfehler]);
    await seite.getByRole('link', { name: 'Am letzten gesicherten Ort fortsetzen' }).click();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '?region=fahlmoos');
  },

  async weltabriss({ seite, oeffne, daten }) {
    const pfad = '**/world/oental.json';
    const abgebrochen = route => route.fulfill({
      status: 200, contentType: 'application/json', body: '{"welt":',
    });
    await seite.route(pfad, abgebrochen);
    await oeffne();
    await seite.getByText(/konnte nicht geladen werden|Weltdaten fehlen/).first().waitFor();
    const vorher = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(vorher, [daten.staende.weltabriss, daten.staende.weltabriss]);
    assert(!await seite.evaluate(async () => !!(await caches.match('/world/oental.json'))),
      'Abgebrochene Kartendatei wurde für den nächsten Start gespeichert');
    await seite.unroute(pfad, abgebrochen);
    await seite.getByRole('button', { name: 'Erneut laden' }).click();
    await spielbar(seite);
    await seite.locator('[data-ort="dorf-wirt"]').waitFor();
    const [stand, rast] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(stand.spiel.position, vorher[0].spiel.position);
    assert.deepEqual(rast, vorher[1]);
    assert(await seite.evaluate(async () => !!(await (await caches.match('/world/oental.json'))?.json())?.welt));
  },

  async startpad({ seite, oeffne, daten }) {
    await seite.setViewportSize({ width: 640, height: 360 });
    await seite.addInitScript(() => {
      const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, value: Number(i === 0) })) };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    });
    await oeffne();
    const setze = (tasten, bilder = 4) => seite.evaluate(async ({ tasten, bilder }) => {
      navigator.getGamepads()[0].buttons.forEach((b, i) => {
        b.pressed = tasten.includes(i);
        b.value = Number(b.pressed);
      });
      for (let i = 0; i < bilder; i++) await new Promise(ok => requestAnimationFrame(ok));
    }, { tasten, bilder });
    const druck = async i => { await setze([i]); await setze([]); };
    const knopf = name => seite.getByRole('button', { name, exact: true });
    await knopf('weiblich').waitFor();
    await setze([0], 8);
    const aktiv = ziel => ziel.evaluate(k => k === k.ownerDocument.activeElement);
    assert(await aktiv(knopf('weiblich')));
    const pruefeVorschau = async () => {
      const bild = await seite.locator('[data-held-editor] canvas').boundingBox();
      const fokus = await seite.locator('[data-held-editor] :focus').boundingBox();
      const { width, height } = seite.viewportSize();
      for (const box of [bild, fokus]) {
        assert(box && box.width > 0 && box.height > 0 && box.x >= 0 && box.y >= 0
          && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
          'Vorschau und Wahl gleichzeitig sichtbar ' + JSON.stringify(box));
      }
    };
    await pruefeVorschau();
    await setze([]);
    await setze([0, 15]);
    await setze([]);
    assert(await aktiv(knopf('männlich')));
    assert.equal(await knopf('weiblich').getAttribute('aria-pressed'), 'true');
    await druck(0);
    for (const ziel of [knopf('Landvolk'), knopf('kahl'), seite.getByRole('slider', { name: 'Haut' }), knopf('Aufbrechen')]) {
      for (let i = 0; i < 24 && !await aktiv(ziel); i++) await druck(13);
      assert(await aktiv(ziel), 'Fokus fehlt bei ' + ziel);
      await pruefeVorschau();
      if (await ziel.evaluate(k => k.type === 'range')) {
        await druck(15);
        await druck(15);
        assert.equal(await ziel.inputValue(), '0.42');
      } else if (await ziel.innerText() === 'Aufbrechen') {
        await setze([0], 8);
      } else await druck(0);
    }
    await spielbar(seite);
    await seite.locator('main[aria-label="Spielfeld"]:focus').waitFor();
    await setze([]);
    const [h] = await warteFassungen(seite, daten, ([h]) => !!h?.spiel.held, 'Pad-Start');
    const { name, geschlecht, koerper, haut, haar, kleid } = h.spiel.held;
    assert.deepEqual([name, geschlecht, koerper, haut, haar, kleid], ['Wanderer', 'm', 'm', .42, 'Kahl', 'bauer']);
    amOrt(h.spiel.position, daten.startposition, 'Regulärer Einstieg am Talweg');
    await oeffne();
    await spielbar(seite);
    assert.deepEqual((await liesFassungen(seite, daten.schluessel))[0].spiel.held, h.spiel.held);
  },

  async moorgelege({ seite, oeffne, daten }) {
    const { laufeMoorwegMitMolchen } = await import('./moorbegegnung.mjs');
    const weg = await daten.moorweg();
    assert.deepEqual(weg.punkte[0], daten.staende.moorgelege.spiel.position);
    await laeufe.hinterauer({ seite, oeffne, daten });
    await seite.waitForFunction(([x, z]) => window.__szene?.children.some(o =>
      o.type === 'Object3D' && Math.hypot(x - o.position.x, z - o.position.z) < .8
      && o.visible && Number.isFinite(o.children[0]?.rotation.y)), weg.punkte[0]);
    const [start, rast] = await liesFassungen(seite, daten.schluessel);
    const gang = await laufeMoorwegMitMolchen({ seite, daten }, { liesFassungen, warteFassungen }, weg, {
      abweichungM: .95,
      beiPause: async ({ art, name }) => {
        if (art === 'fenster') return;
        assert(['fund', 'menue'].includes(art), 'Unerwartete Pause unterwegs: ' + name);
        const dialog = seite.getByRole('dialog', { name, exact: true });
        await dialog.waitFor();
        await seite.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
      },
      beiWegpunkt: async ({ nr, x, z, halt }) => {
        const [jetzt, sicher] = await liesFassungen(seite, daten.schluessel);
        assert.deepEqual(sicher, rast);
        console.log('Fahlmoos', nr, halt.id, x, z, jetzt.spiel.marke.ladung);
        if (halt.art === 'molch') {
          assert(jetzt.spiel.gereinigt.includes(halt.id));
        } else if (halt.art === 'ort') {
          assert.equal(jetzt.spiel.marke.ladung, start.spiel.marke.ladung - 2);
          await seite.locator('[data-ort="torfhuette-stecherin"]').click();
          const dialog = seite.getByRole('dialog', { name: daten.hinterauer.name });
          const auftrag = titel => dialog.getByText(titel, { exact: true }).locator('..');
          await auftrag('Ein Gelege ohne Fahl').getByRole('button', { name: 'Abschließen' }).click();
          await auftrag('Was unter dem Torf brütet').getByRole('button', { name: 'Annehmen' }).click();
          const [gelege, nachRast] = await warteFassungen(seite, daten,
            ([h]) => h?.spiel.auftraege['was-unter-dem-torf-bruetet'] === 'angenommen', 'Nachweis der Eiprobe');
          assert.deepEqual(nachRast, rast);
          assert.equal(gelege.spiel.beutel['eiprobe-rein'], 1);
          assert.equal(gelege.spiel.auftraege['ein-gelege-ohne-fahl'], 'abgeholt');
          await seite.keyboard.press('Escape');
          await dialog.waitFor({ state: 'hidden' });
        } else {
          assert.equal(halt.art, 'regent');
          await seite.getByRole('button', { name: 'Regentenkampf vorbereiten', exact: true }).waitFor();
        }
      },
    });
    assert.equal(gang.fehler, null);
    assert(gang.fertig);
    assert.equal(gang.wegpunkte.length, weg.punkte.length - 1);
    assert.deepEqual(gang.reinigungen.map(e => e.id), ['myzelmolch:110:242', 'myzelmolch:151:252']);
    console.log('Gelege erreicht', gang.gegangenM, gang.abweichungMaxM);
    return rast;
  },

  async moorkader({ seite, oeffne, daten }) {
    const { spieleAmGelege } = await import('./moorabschluss.mjs');
    await oeffne();
    await spielbar(seite);
    const [vor, rast] = await liesFassungen(seite, daten.schluessel);
    const zuege = await spieleAmGelege(seite, true);
    assert.equal(zuege.length, 11);
    const [sieg, danach] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.regenten.includes(daten.brutmutter.id), 'Sieg mit dem Wehrteam');
    assert.deepEqual(danach, rast);
    assert(sieg.spiel.besiegt.includes('regent:' + daten.brutmutter.id));
    assert.deepEqual(sieg.spiel.geheilt, vor.spiel.geheilt);
    assert.deepEqual(sieg.spiel.gefangen, vor.spiel.gefangen);
    assert.deepEqual(sieg.spiel.beutel, vor.spiel.beutel);
    assert.deepEqual(sieg.spiel.team, vor.spiel.team.map((tier, i) => ({ ...tier, kp: [0, 0, 95][i] })));
    await oeffne();
    await spielbar(seite);
    await seite.getByText(daten.brutmutter.ortstexte.protokoll, { exact: true }).waitFor();
    const [neu, sicher] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(sicher, rast);
    assert.deepEqual(neu.spiel.team, sieg.spiel.team);
    console.log('Wehrteam am Gelege', zuege, neu.spiel.team);
  },

  moorweiter: aufruf => laeufe.moorkapitel(aufruf, true),

  async moorkapitel(aufruf, vomWehr = false) {
    const { seite, oeffne, daten } = aufruf;
    const { bereiteMoorfaengeVor } = await import('./moorfang.mjs');
    const { spieleMoorabschluss } = await import('./moorabschluss.mjs');
    const rast = await laeufe.moorgelege(aufruf);
    const beobachte = async (...argumente) => {
      const beide = await warteFassungen(...argumente);
      assert.deepEqual(beide[1], rast);
      console.log(argumente.at(-1), beide[0].spiel.position);
      return beide;
    };
    if (!vomWehr) await bereiteMoorfaengeVor(aufruf, { warteFassungen: beobachte });
    await spieleMoorabschluss(aufruf, { liesFassungen, warteFassungen: beobachte }, vomWehr);
    await oeffne();
    await spielbar(seite);
    const [stand, sicher] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(sicher, rast);
    assert(stand.spiel.geheilt.includes(daten.brutmutter.id));
    assert.equal(stand.spiel.auftraege['wenn-die-brutwaerme-nachlaesst'], 'abgeholt');
  },

  async stadelabbruch({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const raste = async () => {
      await seite.locator('[data-ort="torfstadel"]').click();
      const dialog = seite.getByRole('dialog', { name: daten.torfstadel.name });
      await dialog.getByRole('button', { name: 'Rasten', exact: true }).click();
      await dialog.waitFor({ state: 'hidden' });
    };
    const vor = await liesFassungen(seite, daten.schluessel);
    await naechstenPutAbbrechen(seite, daten.schluessel[1]);
    await raste();
    await seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' }).waitFor();
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), vor);
    await seiteVerbergen(seite);
    const [stand, rast] = await warteFassungen(seite, daten,
      ([h]) => h.geschrieben !== vor[0].geschrieben, 'Sicherung nach Abbruch am Stadel');
    assert.deepEqual(rast, vor[1]);
    assert.deepEqual(stand.spiel.marke, vor[0].spiel.marke, 'Erholung trotz abgebrochener Rast');
    assert.deepEqual(stand.spiel.team, vor[0].spiel.team);
    assert.equal(stand.spiel.letzteZuflucht, vor[0].spiel.letzteZuflucht);
    assert.deepEqual(stand.spiel.reviere, vor[0].spiel.reviere);
    await oeffne();
    await spielbar(seite);
    await raste();
    const [nach, sicher] = await warteFassungen(seite, daten,
      ([h]) => h.spiel.letzteZuflucht === daten.torfstadel.id, 'Erfolgreiche Wiederholung am Stadel');
    assert.deepEqual(nach, sicher);
    assert.equal(nach.spiel.team[0].kp, 135);
    assert.equal(nach.spiel.reviere.rasten, vor[0].spiel.reviere.rasten + 1);
    assert(nach.spiel.marke.ladung > 0);
    await oeffne();
    await spielbar(seite);
    assert.deepEqual((await liesFassungen(seite, daten.schluessel))[0].spiel, nach.spiel);
  },

  async wirtwechsel({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="dorf-wirt"]').waitFor();
    const pad = await standardpad(seite);
    await pad.setze([], 8);
    await pad.druck(2);
    const dialog = seite.getByRole('dialog', { name: daten.wirt.name, exact: true });
    const titel = dialog.getByText('Die letzte Kerbe', { exact: true }).locator('..');
    const ziel = titel.getByRole('button', { name: 'Annehmen' });
    await ziel.waitFor({ timeout: 5000 });
    for (let i = 0; i < 16 && !await ziel.evaluate(k => k === document.activeElement); i++) await pad.druck(13);
    assert(await ziel.evaluate(k => k === document.activeElement), 'Fokus beim Wirt fehlt');
    await seite.evaluate(() => {
      const ersatz = { ...navigator.getGamepads()[0], id: 'Ersatz', index: 1 };
      ersatz.buttons = ersatz.buttons.map((b, i) => ({ pressed: i === 0, value: Number(i === 0) }));
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [ersatz] });
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await pad.setze([0], 8);
    await pad.setze([]);
    assert(await ziel.isVisible(), 'Das Ersatzpad hat den Auftrag selbst angenommen');
    await pad.setze([0, 13]);
    await pad.setze([0]);
    await pad.setze([]);
    assert(await ziel.isVisible(), 'Richtung und A haben am alten Fokus bestätigt');
    assert(!await ziel.evaluate(k => k === document.activeElement), 'Steuerkreuz ohne Wirkung');
    await pad.druck(12);
    assert(await ziel.evaluate(k => k === document.activeElement), 'Rückkehr zur Annahme fehlt');
    await pad.druck(0);
    await warteFassungen(seite, daten, ([h]) =>
      h.spiel.auftraege['die-letzte-kerbe'] === 'angenommen', 'Bewusste Annahme mit Ersatzpad');
    await dialog.locator('button:focus').filter({ hasText: 'Schließen' }).waitFor();
  },

  async molchschutz({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-kampf]').waitFor({ timeout: 15000 });
    await seite.getByRole('status').filter({ hasText: /Eiprobe.*Kampf zurück.*Torfstadel/ }).waitFor({ timeout: 2000 });
    const [jetzt, rast] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(jetzt.spiel.besiegt, rast.spiel.besiegt);
    assert.deepEqual(jetzt.spiel.gereinigt, []);
    assert.equal(jetzt.spiel.marke.ladung, 0);
  },

  async eimischweg({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /Hinüber ins Fahlmoos.*Myzelmolch.*1\/2/i);
  },
  async eirast({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /Rastet noch 3 Mal.*Nordhang im Œntal.*selbst reinigen/);
  },
  async eiersatz({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Myzelmolche am Nordhang', /Rastet.*Marke.*250 Meter südlich/);
  },
  async eiaufbruch({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zwei Myzelmolche reinigen', /Südgrenze.*Kirche am Nordhang.*1\/2/);
  },
  async eisuche({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Myzelmolche am Nordhang', /Kirche am Nordhang.*nordwestlich/);
  },
  async eiheimweg({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zurück zu Hinterauer für die Eiprobe', /Nordrand.*Fahlmoos/);
  },
  async eiabgabe({ seite, oeffne }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Zurück zu Hinterauer für die Eiprobe', /Südrand.*Torfstadel.*Eiprobe/);
  },
  async nordmolch({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-kampf]').waitFor({ timeout: 9000 });
    const { spieleAmMolch } = await import('./moorbegegnung.mjs');
    const [vor, rast] = await liesFassungen(seite, daten.schluessel);
    const figur = await seite.waitForFunction(([x, z]) => window.__szene?.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .8
      && Number.isFinite(o.children[0]?.rotation.y)), vor.spiel.position, { timeout: 6000 });
    try { await spieleAmMolch(seite, figur); } finally { await figur.dispose(); }
    const id = 'myzelmolch:14:156';
    const [jetzt, sicher] = await warteFassungen(seite, daten, ([h]) => h.spiel.gereinigt.includes(id), 'Nordhang-Molch');
    assert.equal(jetzt.spiel.auftraege['ein-gelege-ohne-fahl'], 'angenommen');
    assert.deepEqual(jetzt.spiel.gereinigt, [id]);
    assert.deepEqual(jetzt.spiel.besiegt, vor.spiel.besiegt);
    assert.deepEqual(jetzt.spiel.gefangen, vor.spiel.gefangen);
    assert.equal(jetzt.spiel.marke.ladung, vor.spiel.marke.ladung - 1);
    assert.deepEqual(sicher, rast);
  },

  async start({ seite, oeffne, daten }) {
    await oeffne();
    await seite.getByRole('button', { name: 'Aufbrechen', exact: true }).click();
    await spielbar(seite);
    const [aktuell] = await warteFassungen(seite, daten, ([h]) => !!h?.spiel.held, 'Spielstart');
    assert.equal(aktuell.spiel.region, 'oental');
    amOrt(aktuell.spiel.position, daten.startposition, 'Regulärer Einstieg am Talweg');

    await pruefeHeimweg(seite, 'Vom Talweg zur Magd', /Furt/);
    const zeit = seite.getByRole('slider');
    assert.equal(await zeit.count(), 0, 'Diagnose ist beim normalen Start ausgeblendet');
    await seite.keyboard.press('F3');
    await seite.getByText(/Dreiecke/).first().waitFor();
    await seite.getByRole('button', { name: 'Zeit anhalten' }).click();
    const stunde = Number(await zeit.inputValue());
    assert(stunde >= 0.25 && stunde < 0.35, 'Startzeit liegt am Morgen: ' + stunde);
    await seite.keyboard.press('F3');
    await zeit.waitFor({ state: 'hidden' });
  },

  async magd({ seite, oeffne, daten }) {
    await oeffne();
    const knopf = seite.getByRole('button', { name: 'Ansprechen', exact: true });
    await knopf.waitFor();
    await seite.keyboard.press('f');
    await seite.getByText(daten.magd.name, { exact: true }).first().waitFor();
    await seite.getByText(daten.begruessung, { exact: true }).waitFor();
    await warteFassungen(seite, daten, ([h]) => h?.spiel.orte.includes(daten.magd.id), 'Besuch bei der Magd');
    const dialog = seite.getByRole('dialog', { name: daten.magd.name });
    await dialog.locator('button:focus').waitFor();
    await seite.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert(await knopf.evaluate(el => el === document.activeElement), 'Fokus zurück auf Ansprechen');
    await pruefeHeimweg(seite, 'Von der Magd zum Saal', daten.begruessung);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Von der Magd zum Saal', daten.begruessung);
  },

  async fund({ seite, oeffne, daten }) {
    await oeffne();
    await schliesseFund(seite, daten.fund.titel);
    await spielbar(seite);
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.fragmente.includes(daten.fund.id), 'Fundstück');
    assert.equal(stand.spiel.fragmente.filter(id => id === daten.fund.id).length, 1);
  },

  async fundposition({ seite, oeffne, daten }) {
    const { laufeBrowserSpielweg } = await import('./spielweg.mjs');
    const { fundweg: punkte, opferstock } = daten;
    const dialog = seite.getByRole('dialog', { name: opferstock.titel, exact: true });
    const sucheFigur = ([x, z]) => window.__szene?.children.find(o =>
      o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < .8
      && Number.isFinite(o.children[0]?.rotation.y));
    const beende = new AbortController();
    await oeffne();
    await spielbar(seite);
    const [start, rast] = await liesFassungen(seite, daten.schluessel);
    assert.deepEqual(start.spiel.position, punkte[0]);
    assert(!start.spiel.fragmente.includes(opferstock.id));
    assert(!await dialog.isVisible(), 'Das Heft öffnet erst während des Wegs');
    const figur = await seite.waitForFunction(sucheFigur, punkte[0]);
    const blick = await figur.evaluate(o => o.children[0].rotation.y);
    await figur.dispose();

    let minutenort, fundort, fundstand;
    const lauf = await laufeBrowserSpielweg(seite, { punkte, blick, halte: { 1: { radius: .42 } } }, {
      signal: beende.signal, abweichungM: .95, zeitlimitMs: 20_000, kampfpausen: true,
      beiWegpunkt: async ({ x, z }) => {
        const [minute, alteRast] = await warteFassungen(seite, daten, ([h]) => h
          && !h.spiel.fragmente.includes(opferstock.id)
          && Math.hypot(h.spiel.position[0] - x, h.spiel.position[1] - z) < .5,
        'Minutensicherung am Halt vor der Kirche', 75_000);
        minutenort = minute.spiel.position;
        assert.deepEqual(alteRast, rast);
      },
      beiPause: async ({ art, name, punkt }) => {
        assert.equal(art, 'fund');
        assert.equal(name, opferstock.titel);
        assert(minutenort && Math.hypot(punkt[0] - minutenort[0], punkt[1] - minutenort[1]) > 5,
          'Weg vom Minutensicherungsort zum Fund');
        const [aktuell, alteRast] = await warteFassungen(seite, daten,
          ([h]) => h?.spiel.fragmente.includes(opferstock.id), 'Sofortschreibung des Opferstocks');
        amOrt(aktuell.spiel.position, punkt, 'Aktueller Stand unmittelbar am Fundort');
        assert.deepEqual(alteRast, rast, 'Unveränderte Rastfassung');
        assert.equal(aktuell.spiel.fragmente.filter(id => id === opferstock.id).length, 1);
        fundort = punkt;
        fundstand = aktuell.spiel.position;
        beende.abort();
      },
    });
    assert(fundort && lauf.gegangenM > 10 && lauf.fehler?.art === 'abgebrochen',
      'Fund wurde gehend erreicht: ' + JSON.stringify(lauf.fehler));
    await dialog.waitFor();

    // Die geprüfte IDB-Fassung vor dem Verbergen einfrieren. Ein pagehide-Autosave
    // kann damit die Position für die Wiederaufnahmeprobe nicht nachträglich reparieren.
    const profil = await seite.context().storageState({ indexedDB: true });
    const kontext = await seite.context().browser().newContext({ storageState: profil });
    try {
      const neu = await kontext.newPage();
      assert((await neu.goto(new URL('/', seite.url()).href))?.ok());
      await spielbar(neu);
      const wieder = await neu.waitForFunction(sucheFigur, fundstand);
      await wieder.dispose();
      const [aktuell, alteRast] = await liesFassungen(neu, daten.schluessel);
      amOrt(aktuell.spiel.position, fundort, 'Aktuelle Position nach Wiederaufnahme');
      assert.equal(aktuell.spiel.fragmente.filter(id => id === opferstock.id).length, 1);
      assert.deepEqual(alteRast, rast);
      assert(!await neu.getByRole('dialog', { name: opferstock.titel, exact: true }).isVisible());
    } finally { await kontext.close(); }
  },

  siegrast: aufruf => laeufe.rast(aufruf, true),
  heilrast: aufruf => laeufe.rast(aufruf, true),

  async rast({ seite, oeffne, daten }, mitNeustart = false) {
    await oeffne();
    await spielbar(seite);
    const vorher = await liesFassungen(seite, daten.schluessel);
    const warnung = seite.getByRole('alert').filter({ hasText: 'Rast nicht gespeichert' });
    const raste = async () => {
      const knopf = seite.getByRole('button', { name: 'Rasten', exact: true });
      await knopf.first().click();
      await seite.getByText(daten.saal.name, { exact: true }).first().waitFor();
      await knopf.last().click();
    };

    await naechstenPutAbbrechen(seite, daten.schluessel[1]);
    await raste();
    await warnung.waitFor();
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), vorher, 'Abbruch setzt beide Fassungen zurück');

    await seiteVerbergen(seite);
    const nachAutosave = await warteFassungen(seite, daten,
      ([h]) => !!h && h.geschrieben !== vorher[0].geschrieben, 'Autosave nach Rastabbruch');
    assert.notEqual(nachAutosave[0].spiel.talwandel, true);
    assert.deepEqual(nachAutosave[1], vorher[1], 'Autosave ändert die letzte Rast nicht');
    assert(await warnung.isVisible(), 'Warnung bleibt bis zur erfolgreichen Rast erhalten');
    const pruefeWeg = spiel => {
      for (const feld of ['regenten', 'besiegt', 'geheilt', 'fragmente', 'beutel']) {
        assert.deepEqual(spiel[feld], vorher[0].spiel[feld], 'Vor der Rast gesicherter Fortschritt: ' + feld);
      }
    };
    if (mitNeustart) {
      await oeffne();
      await spielbar(seite);
      const [neu, sicher] = await liesFassungen(seite, daten.schluessel);
      assert.deepEqual(sicher, vorher[1]);
      assert.notEqual(neu.spiel.talwandel, true);
      assert.deepEqual(neu.spiel.reviere, vorher[0].spiel.reviere);
      pruefeWeg(neu.spiel);
    }

    await raste();
    await warnung.waitFor({ state: 'hidden' });
    const [aktuell, rast] = await warteFassungen(seite, daten,
      fassungen => fassungen.every(h => h?.spiel.talwandel === true), 'Talwandel nach erneuter Rast');
    assert.deepEqual(aktuell, rast, 'Rast und aktueller Stand stammen aus derselben Paarschreibung');
    assert.equal(rast.spiel.letzteZuflucht, daten.saal.id);
    assert.deepEqual(rast.spiel.geheilt, vorher[1].spiel.geheilt);
    assert.equal(rast.spiel.reviere.rasten, vorher[0].spiel.reviere.rasten + 1);
    await oeffne();
    await spielbar(seite);
    for (const h of await liesFassungen(seite, daten.schluessel)) {
      assert.equal(h?.spiel.talwandel, true);
      assert.deepEqual(h.spiel.reviere, rast.spiel.reviere);
      pruefeWeg(h.spiel);
    }
  },

  async speicherfehler({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    const vorher = await liesFassungen(seite, daten.schluessel);
    const warnung = seite.getByRole('alert').filter({ hasText: 'Fortschritt nicht gespeichert' });
    await naechstenPutAbbrechen(seite, daten.schluessel[0]);
    await seiteVerbergen(seite);
    await warnung.waitFor();
    assert.deepEqual(await liesFassungen(seite, daten.schluessel), vorher, 'Abbruch der Positionssicherung');

    await seiteVerbergen(seite);
    await warnung.waitFor({ state: 'hidden' });
    const [aktuell, rast] = await warteFassungen(seite, daten,
      ([h]) => !!h && h.geschrieben !== vorher[0].geschrieben, 'Wiederholung der Positionssicherung');
    assert.equal(aktuell.spiel.region, 'fahlmoos');
    assert.deepEqual(rast, vorher[1], 'Positionssicherung erhält die Rastfassung');
  },

  async editor({ seite, oeffne, daten }) {
    const vorher = daten.staende.editor;
    await oeffne('/?held=editor');
    await seite.getByRole('button', { name: 'Aufbrechen', exact: true }).waitFor();
    const url = new URL(seite.url());
    assert.equal(url.searchParams.get('held'), 'editor');
    assert.equal(url.searchParams.get('region'), 'fahlmoos');
    await seiteVerbergen(seite);
    const [danach] = await warteFassungen(seite, daten,
      ([h]) => !!h && h.geschrieben !== vorher.geschrieben, 'Positionssicherung im geöffneten Editor');
    assert.equal(danach.spiel.region, vorher.spiel.region);
    amOrt(danach.spiel.position, vorher.spiel.position, 'Editor erhält die Position');

    const explizit = '/?region=oental&absetzen=0,0&zeit=0.26';
    await oeffne(explizit);
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, explizit.slice(1));
  },

  async mooraufbruch({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await seite.locator('[data-ort="werk-schichtbuch"]').click();
    const dialog = seite.getByRole('dialog', { name: daten.werkstor.name });
    const karte = dialog.getByText('Was danach wächst', { exact: true }).locator('..');
    await karte.getByRole('button', { name: 'Abschließen', exact: true }).click();
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.auftraege['was-danach-waechst'] === 'abgeholt', 'Abschluss am Werkstor');
    assert.equal(stand.spiel.beutel.reinkultur, 1);
    await seite.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await pruefeHeimweg(seite, 'Vom Œntal ins Fahlmoos', /Kirche am Nordhang/);
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Vom Œntal ins Fahlmoos', /Kirche am Nordhang/);
    assert.deepEqual((await liesFassungen(seite, daten.schluessel))[0].spiel.beutel, stand.spiel.beutel);
  },

  async moorgrenze({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Hinüber ins Fahlmoos', /Bestätigt die Reise/);
    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos');
    await spielbar(seite);
    await pruefeHeimweg(seite, 'Vom Südrand zum Torfstadel', daten.anreise.text);
    const [stand] = await liesFassungen(seite, daten.schluessel);
    assert.equal(stand.spiel.region, 'fahlmoos');
    assert.equal(stand.spiel.auftraege['was-danach-waechst'], 'abgeholt');
    assert.equal(stand.spiel.talwandel, true);
  },

  async moorheimkehr(aufruf) {
    await laeufe.rueckreise(aufruf, true);
    await pruefeHeimweg(aufruf.seite, 'Vom Nordrand zur Kirche', /westwärts.*Kirche am Nordhang/);
  },

  async hinreise({ seite, oeffne, daten }) {
    await oeffne();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '');
    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos');
    const [stand] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.region === 'fahlmoos', 'Ankunft in Fahlmoos');
    amOrt(stand.spiel.position, daten.hinfahrt, 'Ankunft am Südrand');
    await seite.getByText(daten.anreise.text, { exact: true }).waitFor();
    await oeffne();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).searchParams.get('region'), 'fahlmoos');
    const [neu] = await liesFassungen(seite, daten.schluessel);
    assert.equal(neu.spiel.region, 'fahlmoos');
    amOrt(neu.spiel.position, daten.hinfahrt, 'Fortsetzung in Fahlmoos');
  },

  async rueckreise({ seite, oeffne, daten }, heimweg = false) {
    await oeffne();
    await spielbar(seite);
    await seite.waitForURL(url => url.searchParams.get('region') === 'fahlmoos');
    if (heimweg) await pruefeHeimweg(seite, 'Hinüber ins Œntal', /Bestätigt die Reise.*Kirche am Nordhang/);
    await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, 'oental');
    const [ankunft] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.region === 'oental', 'Ankunft in Œntal');
    amOrt(ankunft.spiel.position, daten.ankunftsort, 'Ankunft am Nordrand');
    await oeffne();
    await spielbar(seite);
    assert.equal(new URL(seite.url()).search, '');
    const [fortsetzung] = await liesFassungen(seite, daten.schluessel);
    assert.equal(fortsetzung.spiel.region, 'oental');
    amOrt(fortsetzung.spiel.position, daten.ankunftsort, 'Fortsetzung in Œntal');
  },

  offlineneuerstand: aufruf => laeufe.offlinealtstand(aufruf, 'offlineneuerstand'),

  async offlinealtstand({ seite, oeffne, kontext, server, daten }, fall = 'offlinealtstand') {
    const falle = daten.offlineFassungen[fall];
    if (fall === 'offlinealtstand') await seite.addInitScript(rast => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (wert, key) {
        const anfrage = put.call(this, wert, key);
        if (this.name === 'spielstand' && this.transaction.db.name === 'brachland' && key === rast) {
          this.transaction.abort();
          window.__abnahmeRastAbgebrochen = true;
        }
        return anfrage;
      };
    }, daten.schluessel[1]);
    await oeffne();
    await spielbar(seite);
    await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert((await oeffne()).fromServiceWorker(), 'Kontrollierter Start vor der Netzsperre');
    await spielbar(seite);
    await warteBisOfflineBereit(seite, ['/world/oental.json', ...daten.lichtOental]);
    await seite.goto('about:blank');
    server.setzeNetz(false);
    try {
      await kontext.setOffline(true);
      assert((await oeffne()).fromServiceWorker(), 'Kaltstart ohne Netz aus dem Service Worker');
      await spielbar(seite);
      await seiteVerbergen(seite);
      if (fall === 'offlinealtstand') {
        assert(await seite.evaluate(() => window.__abnahmeRastAbgebrochen === true), 'Rast-Put wurde wirklich abgebrochen');
      } else {
        await seite.getByRole('alert').filter({ hasText: /Spielstand|Fortschritt/ }).first().waitFor();
      }
      assert.deepEqual(await liesFassungen(seite, falle.schluessel), falle.erwartet);
      assert.deepEqual(await liesFassungen(seite, daten.platz2), [daten.staende.heimkehr, daten.staende.heimkehr]);
    } finally {
      server.setzeNetz(true);
      await kontext.setOffline(false);
    }
  },

  async offlineheimkehr({ seite, oeffne, kontext, server, daten, fehlanfragen, warnungen }) {
    const oentalPfade = ['/world/oental.json', ...daten.lichtOental];
    const moorPfade = ['/world/fahlmoos.json', ...daten.lichtpfade];
    const warm = pfade => warteBisOfflineBereit(seite, pfade);

    await oeffne();
    await spielbar(seite);
    await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert((await oeffne()).fromServiceWorker(), 'Kontrollierter Start im Œntal');
    await spielbar(seite);
    await warm(oentalPfade);

    await ueberDieGrenze(seite, 'w', /Hinüber ins Fahlmoos/, 'fahlmoos');
    const [moor, rast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.region === 'fahlmoos', 'Hinreise nach Fahlmoos');
    amOrt(moor.spiel.position, daten.hinfahrt, 'Ankunft in Fahlmoos');
    assert.deepEqual(rast, daten.staende.offlineheimkehr);
    await warm(moorPfade);

    const bis = fehlanfragen.length, bisWarnung = warnungen.length;
    const httpFehler = [];
    const beiAntwort = antwort => {
      if (antwort.status() >= 400) httpFehler.push({ url: antwort.url(), status: antwort.status() });
    };
    seite.on('response', beiAntwort);
    server.setzeNetz(false);
    try {
      await kontext.setOffline(true);
      assert.equal(await seite.evaluate(() => navigator.onLine), false);
      await ueberDieGrenze(seite, 's', /Hinüber ins Œntal/, 'oental', false, async () => {
        // Der gemeinsame Grenzlauf hat bereits abgebrochen und die Rückfrage erneut geöffnet.
        const [nachAbbruch, alteRast] = await liesFassungen(seite, daten.schluessel);
        assert.equal(nachAbbruch.spiel.region, 'fahlmoos', 'Abbruch bewahrt die Quellregion');
        assert.deepEqual(alteRast, rast);
      });
      const [heim, heimrast] = await warteFassungen(seite, daten,
        ([h]) => h?.spiel.region === 'oental', 'Rückreise ohne Netz');
      amOrt(heim.spiel.position, daten.ankunftsort, 'Rückkehr am Nordrand');
      assert.deepEqual(heimrast, rast);
      await warm(oentalPfade);
      assert.deepEqual(fehlanfragen.slice(bis), [], 'Keine fehlgeschlagene Anforderung bei der Rückreise');
      assert.deepEqual(httpFehler, [], 'Keine HTTP-Fehler bei der Rückreise');

      await seite.goto('about:blank');
      assert((await oeffne()).fromServiceWorker(), 'Offline-Fortsetzung aus dem Service Worker');
      await spielbar(seite);
      await warm(oentalPfade);
      assert.equal(new URL(seite.url()).search, '');
      const [fortsetzung, alteRast] = await liesFassungen(seite, daten.schluessel);
      assert.equal(fortsetzung.spiel.region, 'oental');
      amOrt(fortsetzung.spiel.position, daten.ankunftsort, 'Offline-Fortsetzung am Nordrand');
      assert.deepEqual(alteRast, rast);
      assert.deepEqual(fehlanfragen.slice(bis), [], 'Keine fehlgeschlagene Anforderung bis zur Fortsetzung');
      assert.deepEqual(httpFehler, [], 'Keine HTTP-Fehler bis zur Fortsetzung');
      assert.deepEqual(warnungen.slice(bisWarnung), [], 'Ortslicht lädt ohne Netz');
    } finally {
      seite.off('response', beiAntwort);
      server.setzeNetz(true);
      await kontext.setOffline(false);
    }
  },

  moorproben: aufruf => laeufe.brutmutter(aufruf, 'moorproben'),

  async brutmutter({ seite, oeffne, daten }, fall = 'brutmutter') {
    const { id, ortstexte } = daten.brutmutter;
    const vorher = daten.staende[fall];
    if (fall === 'moorproben') {
      for (const id of daten.brutmutter.reinkulturen) assert.equal(vorher.spiel.beutel[id], undefined);
    }
    await oeffne();
    await spielbar(seite);
    const einsetzen = seite.getByRole('button', { name: 'Reinkulturen einsetzen', exact: true });
    await einsetzen.waitFor();
    await seite.getByText(ortstexte.protokoll, { exact: true }).waitFor();
    assert.match(ortstexte.protokoll, /Brutmutter/);
    const pruefeGelege = async geheilt => {
      await seite.waitForFunction(geheilt => {
        const ort = window.__szene?.getObjectByName('Gelege der Brutmutter');
        return ort?.children.length === 2 && ort.children.some(netz =>
          netz.name === (geheilt ? 'Eier mit leerer Innenschale' : 'Eier im Gelege'));
      }, geheilt);
    };
    await pruefeGelege(false);
    await einsetzen.click();
    await seite.getByText(ortstexte.geheilt, { exact: true }).waitFor();
    await seite.getByText(ortstexte.rueckkehr, { exact: true }).waitFor();
    assert.match(ortstexte.geheilt, /Fahlmoos/);
    await pruefeGelege(true);
    const [aktuell, rast] = await warteFassungen(seite, daten,
      ([h]) => h?.spiel.geheilt.includes(id), 'Brutmutter geheilt');
    assert.deepEqual(aktuell.spiel.geheilt, [...vorher.spiel.geheilt, id]);
    assert.deepEqual(aktuell.spiel.regenten, vorher.spiel.regenten);
    const beutel = { ...vorher.spiel.beutel };
    for (const probe of daten.brutmutter.reinkulturen) delete beutel[probe];
    assert.deepEqual(aktuell.spiel.beutel, beutel);
    assert.deepEqual(rast, vorher, 'Die letzte Rast bleibt bei der Heilung erhalten');
    await oeffne();
    await seite.getByText(ortstexte.geheilt, { exact: true }).waitFor();
    assert.equal(await einsetzen.count(), 0, 'Kein zweiter Verbrauch nach Neustart');
    await pruefeGelege(true);
  },

  async beckenoffline({ seite, oeffne, kontext, server, daten, fehlanfragen, warnungen }) {
    // Ohne Messparameter muss die gespeicherte Figur im Wasser auch nach einem Kaltstart auftreiben.
    await oeffne();
    await spielbar(seite);
    await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
    await seite.keyboard.press('F3');
    await seite.getByText(/Ladezeit/).first().waitFor();
    await seite.waitForLoadState('networkidle');
    await seite.goto('about:blank');
    const bis = fehlanfragen.length, bisWarnung = warnungen.length;
    server.setzeNetz(false);
    try {
      await kontext.setOffline(true);
      const antwort = await oeffne();
      assert(antwort.fromServiceWorker(), 'Becken nicht aus dem Service Worker geladen');
      await spielbar(seite);
      await seite.keyboard.press('F3');
      await seite.getByText(/Ladezeit/).first().waitFor();
      await seite.waitForLoadState('networkidle');
      assert.deepEqual(fehlanfragen.slice(bis), [], 'Ufer braucht alle Materialien auch ohne Netz');
      assert.deepEqual(warnungen.slice(bisWarnung), []);
      const probe = await seite.evaluate(([x,z]) => {
        const figur = window.__szene.children.find(o =>
          o.type === 'Object3D' && Math.hypot(o.position.x - x, o.position.z - z) < 0.8);
        const pegel = [];
        window.__szene.traverseVisible(o => {
          if (o.name === 'Absetzbecken' && o.isMesh) pegel.push(o.geometry.attributes.position.getY(0));
        });
        const atlas = performance.getEntriesByName(new URL('/material/gras-horste.json', location.origin).href);
        return { pegel, y: figur?.position.y, atlas: atlas.length };
      }, daten.staende.beckenoffline.spiel.position);
      console.log('Offline im Becken', probe);
      assert.equal(probe.pegel.length, 1);
      assert(Math.abs(probe.pegel[0] - 45.851) < 0.02);
      assert(Math.abs(probe.y - 44.701) < 0.05);
      assert(probe.atlas > 0, 'Graskacheln am Becken nicht abgerufen');
      const [stand, rast] = await liesFassungen(seite, daten.schluessel);
      assert.notEqual(stand.spiel.talwandel, true);
      assert.deepEqual(rast, daten.staende.beckenoffline);
    } finally {
      server.setzeNetz(true);
      await kontext.setOffline(false);
    }
  },

  async offline({ seite, oeffne, kontext, server, daten, fehlanfragen, warnungen }) {
    await oeffne();
    await spielbar(seite);
    await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
    await oeffne();
    await spielbar(seite);
    await warteBisOfflineBereit(seite, ['/world/fahlmoos.json', ...daten.lichtpfade]);
    await seite.goto('about:blank');

    const bis = fehlanfragen.length;
    const bisWarnung = warnungen.length;
    server.setzeNetz(false);
    try {
      await kontext.setOffline(true);
      const antwort = await oeffne();
      assert(antwort.fromServiceWorker(), 'Offline-Navigation muss aus dem Service Worker kommen');
      await spielbar(seite);
      assert.equal(new URL(seite.url()).searchParams.get('region'), 'fahlmoos');
      await seite.waitForFunction(pfade => {
        const namen = new Set(performance.getEntriesByType('resource').map(e => e.name));
        return pfade.every(pfad => namen.has(new URL(pfad, location.origin).href));
      }, daten.lichtpfade);
      await warteBisOfflineBereit(seite, ['/world/fahlmoos.json', ...daten.lichtpfade]);
      const fremdeWelt = await seite.evaluate(() => performance.getEntriesByType('resource')
        .some(e => new URL(e.name).pathname === '/world/oental.json'));
      assert(!fremdeWelt, 'Der Fahlmoos-Kaltstart lädt keine Œntal-Weltdaten');
      assert.deepEqual(fehlanfragen.slice(bis), [], 'Keine Offline-Ressource darf am Netz scheitern');
      assert.deepEqual(warnungen.slice(bisWarnung), [], 'Ortslicht-Atlas ohne Ladefehler');
      const [aktuell] = await liesFassungen(seite, daten.schluessel);
      assert.equal(aktuell.spiel.region, 'fahlmoos');
      amOrt(aktuell.spiel.position, daten.staende.offline.spiel.position, 'Offline-Spielstand');
    } finally {
      server.setzeNetz(true);
      await kontext.setOffline(false);
    }
  },
};

async function fuehreAus(browser, server, daten, art) {
  const kontext = await browser.newContext({
    viewport: { width: 960, height: 540 },
    storageState: browserSpeicher(server.ursprung, daten.schluessel, daten.staende[art],
      daten.offlineFassungen[art]
        ? [...daten.offlineFassungen[art].saetze, ...daten.platz2.map(key => ({ key, value: daten.staende.heimkehr }))]
        : art === 'menue-seiten' ? [...daten.platz2, ...daten.platz3].map(key => ({ key, value: daten.staende.heimkehr }))
      : art === 'platzwechsel' || art === 'leerstart' ? daten.platz2.map(key => ({ key, value: daten.staende.heimkehr })) : []),
  });
  try {
    kontext.setDefaultTimeout(ZEITLIMIT);
    const seite = await kontext.newPage();
    const browserfehler = [], fehlanfragen = [], warnungen = [], fremdanfragen = [];
    seite.on('pageerror', fehler => browserfehler.push(fehler.message));
    seite.on('requestfailed', anfrage => {
      const fehler = anfrage.failure()?.errorText;
      if (fehler !== 'net::ERR_ABORTED') fehlanfragen.push({ url: anfrage.url(), fehler });
    });
    seite.on('request', anfrage => {
      const url = new URL(anfrage.url());
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== server.ursprung) fremdanfragen.push(url.href);
    });
    seite.on('console', meldung => {
      if (meldung.type() === 'warning' && meldung.text().includes('Ortslicht konnte nicht geladen werden')) {
        warnungen.push(meldung.text());
      }
    });
    const oeffne = async (pfad = '/') => {
      const antwort = await seite.goto(server.ursprung + pfad, { waitUntil: 'domcontentloaded' });
      assert(antwort?.ok(), 'Spielnavigation fehlgeschlagen: ' + pfad);
      return antwort;
    };
    try {
      await laeufe[art]({ seite, oeffne, kontext, server, daten, fehlanfragen, warnungen });
      assert.deepEqual(browserfehler, [], 'Keine unbehandelten Seitenfehler');
      assert.deepEqual(fremdanfragen, [], 'Der Build darf keine Fremdanfragen stellen');
    } catch (fehler) {
      throw new Error(art + ': ' + fehler.message + '\n' + JSON.stringify({
        url: seite.url(), browserfehler, fehlanfragen: fehlanfragen.slice(-8), warnungen, fremdanfragen,
      }), { cause: fehler });
    }
  } finally { await kontext.close(); }
}

async function main() {
  const { values } = parseArgs({ options: {
    dist: { type: 'string', default: 'dist' },
    fall: { type: 'string', multiple: true },
    playwright: { type: 'string' },
    metal: { type: 'boolean' },
    verlaufcache: { type: 'boolean' },
    fixtures: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('Aufruf ab Repo-Wurzel: node tools/mess/spielabnahme.mjs [--dist dist] [--fall NAME] [--playwright PAKETPFAD] [--metal] [--verlaufcache] [--fixtures]');
    console.log('Standard: ' + KURZFAELLE.join(', ') + '. Zusätzlich --fall ' + FAELLE.slice(KURZFAELLE.length).join(', ') + '.');
    console.log('Browserfälle benötigen Chromium und Playwright mit IndexedDB-storageState. --fixtures benötigt nur die Projektabhängigkeiten.');
    return;
  }
  const auswahl = values.fall ?? KURZFAELLE;
  for (const art of auswahl) assert(FAELLE.includes(art), 'Unbekannter Fall: ' + art);
  const daten = await pruefdaten();
  if (values.fixtures) {
    if (auswahl.includes('oental-antritt')) {
      const { antrittsweg } = await import('./oental-antritt.mjs');
      console.log('Wegpunkte Œntal', (await antrittsweg()).punkte.length);
    }
    if (auswahl.some(fall => ['moorgelege', 'moorkapitel', 'moorweiter'].includes(fall))) {
      const weg = await daten.moorweg();
      const { moorEtappen } = await import('./moorbegegnung.mjs');
      assert.deepEqual(weg.punkte[0], daten.staende.moorgelege.spiel.position);
      assert.equal(moorEtappen(weg).length, 4);
      console.log('Wegpunkte ab Hinterauer', weg.punkte.length - 1);
    }
    for (const fall of auswahl) {
      assert.equal(typeof laeufe[fall], 'function', 'Browserfall fehlt: ' + fall);
      if (fall === 'wirt-pad-akkord') {
        const wirt = daten.staende[fall].spiel;
        assert.equal(wirt.region, 'oental');
        assert(wirt.held && wirt.fragmente.includes('pegellatte'));
        assert.equal(wirt.auftraege['die-letzte-kerbe'], undefined);
        console.log('Wirt-Pad-Fixture geprüft:', daten.wirt.name, wirt.position);
      }
      if (fall === 'fund-pad-rueckkehr') {
        const fund = daten.staende[fall].spiel;
        assert.equal(fund.region, daten.fund.region);
        assert(fund.held && !fund.fragmente.includes(daten.fund.id));
        console.log('Fund-Pad-Fixture geprüft:', daten.fund.titel, fund.position, 'B-Schwelle', await daten.padBSchwelle());
      }
      if (fall === 'talweg-steuerung') {
        assert(Object.hasOwn(daten.staende, fall) && daten.staende[fall] === undefined, 'Talweg startet im leeren Profil');
        await daten.talwegProfil();
        console.log('Talweg-Profil geprüft: Sprint N (umschalten), Kamera M, Pad unverändert.');
      }
      const rohe = daten.offlineFassungen[fall];
      if (rohe) {
        const keys = [...rohe.saetze.map(satz => satz.key), ...daten.platz2];
        assert.equal(new Set(keys).size, keys.length, 'Rohfassungen dürfen keinen Platz doppelt belegen');
        console.log('Offline-Rohfassungen geprüft: ' + fall);
      }
    }
    if (auswahl.includes('torfweg')) console.log('Wegpunkte Fahlmoos', (await daten.torfweg()).length);
    console.log('Fixtures geprüft: ' + Object.entries(daten.staende)
      .map(([art, h]) => art + ' ' + (h ? h.spiel.region + ' ' + JSON.stringify(h.spiel.position) : 'leeres Profil')).join(', '));
    return;
  }
  const laden = createRequire(new URL('package.json', PROJEKT));
  const { chromium } = values.playwright ? laden(resolve(values.playwright)) : await playwright();
  const server = await bereitstellen(values.dist, values.verlaufcache);
  try {
    const browser = await chromium.launch({
      // Der eigene HTTP-Server lehnt Proxytunnel und absolute Fremd-URLs ab.
      ignoreDefaultArgs: values.verlaufcache ? ['--disable-back-forward-cache'] : [],
      args: ['--disable-background-networking', '--proxy-server=' + server.ursprung,
        '--proxy-bypass-list=<-loopback>;' + new URL(server.ursprung).host,
        ...(values.metal ? ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] : [])],
    });
    try {
      for (const art of auswahl) {
        await fuehreAus(browser, server, daten, art);
        console.log('Bestanden: ' + art);
      }
    } finally { await browser.close(); }
  } finally { await server.schliesse(); }
}

// Beim Einbinden durch `kapitelreise.ts` nur die Helfer liefern, keinen Lauf starten.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(fehler => {
  console.error(fehler.message);
  process.exitCode = 1;
});
