/** Startadresse und schreibfreie Spielstandprobe. Browser und IndexedDB bleiben außen vor. */
import { deepStrictEqual, strictEqual } from 'node:assert/strict';
import { test } from 'node:test';
import { starteSpiel } from '../src/start.js';
import { regionAusSuche } from '../src/spiel/region.js';
import {
  AKTUELLE_VERSION, ALTER_SCHLUESSEL, ladePlatz, schluessel, verpacke, type Ablage,
} from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { waehleZielort } from '../src/spiel/zielort.js';
import {
  abreiseNachSchreibungen, aufwachenImVerlauf, entwerteReise, neueSeitennavigation, pruefeReise,
  vermerkeReise, verlaufFuerAnkunft, verlaufFuerAufwachen, verlaufFuerFortsetzung, verlaufOhneAufwachen,
} from '../src/spiel/wiederaufnahme.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';

const ZEIT = new Date('2026-12-16T08:00:00Z');
const FAHLMOOS: Spielstand = { ...LEERER_STAND, region: 'fahlmoos', position: [240, -350] };
const AKTUELL = schluessel(1, 'aktuell');
const RAST = schluessel(1, 'rast');
const URSPRUNG = 'https://brachland.test';

test('Reload übernimmt eine offene Aufwachfahrt ausschließlich für dieselbe Quelle', () => {
  const adresse = new URL('/?region=oental', URSPRUNG);
  const quelle = { platz: 1, region: 'oental', zuflucht: 'torfstadel' };
  const verlauf = verlaufFuerAufwachen(null, adresse, quelle);
  strictEqual(aufwachenImVerlauf(structuredClone(verlauf), adresse, quelle), true);
  strictEqual(aufwachenImVerlauf(null, adresse, quelle), false, 'Ein direkter Link ist kein Aufwachauftrag');
  strictEqual(aufwachenImVerlauf(verlauf, new URL('/?region=oental&absetzen=0,0', URSPRUNG), quelle), false);
  strictEqual(aufwachenImVerlauf(verlauf, adresse, { ...quelle, platz: 2 }), false);
  strictEqual(aufwachenImVerlauf(verlauf, adresse, { ...quelle, region: 'fahlmoos' }), false);
  strictEqual(aufwachenImVerlauf(verlauf, adresse, { ...quelle, zuflucht: 'terrasse-saal' }), false);
});

test('Aufwachvermerk lässt sich entfernen, ohne den Fortsetzungsverlauf zu verändern', () => {
  const adresse = new URL('/?region=oental', URSPRUNG);
  const quelle = { platz: 1, region: 'oental', zuflucht: 'torfstadel' };
  const original = verlaufFuerFortsetzung({ anderes: 42 }, '/?region=oental', '');
  const verlauf = verlaufFuerAufwachen(original, adresse, quelle);
  strictEqual(verlaufOhneAufwachen(verlauf, adresse, { ...quelle, platz: 2 }), undefined);
  deepStrictEqual(verlaufOhneAufwachen(verlauf, adresse, quelle), original);
  strictEqual(aufwachenImVerlauf(verlauf, adresse, quelle), true);
  strictEqual(aufwachenImVerlauf(original, adresse, quelle), false);
});

function liesNur(eintraege: readonly (readonly [string, unknown])[]) {
  const daten = new Map(eintraege);
  const keineSchreibung = async () => { throw Error('Die Vorabprobe darf keine Daten schreiben'); };
  const ablage: Ablage = {
    lies: async k => structuredClone(daten.get(k)),
    schreibe: keineSchreibung,
    sicherePaar: keineSchreibung,
    schluessel: async () => [...daten.keys()],
  };
  return ladePlatz(ablage, 1, ergaenzeStand, ZEIT, true);
}

function startProbe(pfad: string, anfangsverlauf?: unknown) {
  const adresse = new URL(pfad, URSPRUNG);
  const ereignisse: string[] = [];
  let spielSuche: string | undefined;
  let verlauf = anfangsverlauf;
  async function starte(
    liesRegion: () => Promise<string | null | undefined>,
    kenntRegion: (region: string) => Promise<boolean> = async region => region === 'fahlmoos',
  ) {
    await starteSpiel(adresse, async () => {
      ereignisse.push('lesen');
      return liesRegion();
    }, kenntRegion, (ziel, neu) => {
      ereignisse.push('Adresse setzen');
      adresse.search = new URL(ziel, adresse).search;
      verlauf = neu;
    }, async () => {
      ereignisse.push('Spiel importieren');
      spielSuche = adresse.search;
    }, () => { ereignisse.push('Standard vorladen'); }, () => verlauf);
    if (spielSuche === undefined) throw Error('Das Spiel muss importiert werden');
    return spielSuche;
  }
  return { adresse, ereignisse, starte, verlauf: () => verlauf };
}

test('Leeres Profil: Œntal vorladen und ohne Umschreiben der Adresse starten', async () => {
  const probe = startProbe('/');
  strictEqual(await probe.starte(async () => null), '');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Standard vorladen', 'Spiel importieren']);
});

test('Lesefehler, unbekannte und bereits gespeicherte Standardregion starten ohne Preload', async () => {
  for (const region of [undefined, 'unbekannt', 'oental']) {
    const probe = startProbe('/');
    strictEqual(await probe.starte(async () => region), '');
    deepStrictEqual(probe.ereignisse, ['lesen', 'Spiel importieren']);
  }
});

test('Ein leeres Profil und ein ausschließlich defekter Platz liefern beide keine Ladung', async () => {
  deepStrictEqual(await liesNur([]), { art: 'leer', meldungen: [] });
  deepStrictEqual(await liesNur([[AKTUELL, { kaputt: true }]]), { art: 'leer', meldungen: [] });
});

test('Implizites Fortsetzen setzt Fahlmoos vor dem Spielimport und behält die Position', async () => {
  const probe = startProbe('/');
  const suche = await probe.starte(async () => {
    const ladung = await liesNur([[AKTUELL, verpacke(FAHLMOOS, ZEIT)], [RAST, verpacke(LEERER_STAND, ZEIT)]]);
    strictEqual(ladung.art, 'geladen');
    strictEqual(ladung.fassung, 'aktuell');
    deepStrictEqual(ladung.stand.position, FAHLMOOS.position);
    return ladung.stand.region;
  });
  strictEqual(suche, '?region=fahlmoos');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Adresse setzen', 'Spiel importieren']);
});

test('Raststand bleibt vorab lesbar, wenn aktuell fehlt oder defekt ist', async () => {
  const rast = verpacke(FAHLMOOS, ZEIT);
  for (const eintraege of [
    [[RAST, rast]],
    [[AKTUELL, { kaputt: true }], [RAST, rast]],
  ] as const) {
    const ladung = await liesNur(eintraege);
    strictEqual(ladung.art, 'geladen');
    strictEqual(ladung.fassung, 'rast');
    strictEqual(ladung.stand.region, FAHLMOOS.region);
    deepStrictEqual(ladung.stand.position, FAHLMOOS.position);
  }
});

test('V1-Altstand wird im Speicher migriert, ohne die Ablage zu beschreiben', async () => {
  const ladung = await liesNur([[ALTER_SCHLUESSEL, { ...FAHLMOOS, version: 1 }]]);
  strictEqual(ladung.art, 'geladen');
  strictEqual(ladung.fassung, 'alt');
  strictEqual(ladung.vonVersion, 1);
  strictEqual(ladung.stand.version, AKTUELLE_VERSION);
  strictEqual(ladung.stand.region, FAHLMOOS.region);
  deepStrictEqual(ladung.stand.position, FAHLMOOS.position);
});

test('Direkter Charaktereditor wählt die gespeicherte Region und bleibt geöffnet', async () => {
  const probe = startProbe('/?held=editor');
  const suche = await probe.starte(async () => FAHLMOOS.region);
  const { parameter } = waehleZielort(suche);
  strictEqual(parameter.get('held'), 'editor');
  strictEqual(parameter.get('region'), 'fahlmoos');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Adresse setzen', 'Spiel importieren']);
});

test('Explizite Rückreise nach Œntal gewinnt gegen gespeichertes Fahlmoos', async () => {
  const probe = startProbe('/?region=oental');
  const suche = await probe.starte(async () => FAHLMOOS.region);
  strictEqual(suche, '?region=oental');
  strictEqual(regionAusSuche(suche), 'oental');
  deepStrictEqual(probe.ereignisse, ['Spiel importieren']);
});

test('Messadressen, Regionswahl im Editor, Hash und anderer Pfad behalten Vorrang', async () => {
  for (const pfad of [
    '/?ziel=hochrunst', '/?absetzen=1,2', '/?kampf=wegelagerer&galerie=1',
    '/?held=editor&region=oental', '/?held=editor&absetzen=1,2', '/#probe', '/probe',
  ]) {
    const probe = startProbe(pfad);
    strictEqual(await probe.starte(async () => FAHLMOOS.region), new URL(pfad, URSPRUNG).search);
    deepStrictEqual(probe.ereignisse, ['Spiel importieren'], pfad);
  }
});

test('Eine neue Testadresse während der Leseprobe wird weder ersetzt noch vorgeladen', async () => {
  for (const region of ['fahlmoos', null]) {
    const probe = startProbe('/');
    const ziel = '?region=oental&absetzen=1,2';
    strictEqual(await probe.starte(async () => {
      await Promise.resolve();
      probe.adresse.search = ziel;
      return region;
    }), ziel);
    deepStrictEqual(probe.ereignisse, ['lesen', 'Spiel importieren']);
  }
});

test('Eine explizite Rückreise kann auch während der Regionsprüfung Vorrang erhalten', async () => {
  const probe = startProbe('/');
  strictEqual(await probe.starte(async () => FAHLMOOS.region, async () => {
    await Promise.resolve();
    probe.adresse.search = '?region=oental';
    return true;
  }), '?region=oental');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Spiel importieren']);
});

test('Start ohne optionalen Vorlade-Callback funktioniert bei bestätigter Leere', async () => {
  let importe = 0;
  await starteSpiel(new URL('/', URSPRUNG), async () => null, async () => false,
    () => { throw Error('Leere darf die Adresse nicht ändern'); }, async () => { importe++; });
  strictEqual(importe, 1);
});

test('Zurück und Vorwärts verwenden den jüngsten Stand auf markierten Spieleinträgen', async () => {
  const start = startProbe('/', { anderweitig: 'bleibt' });
  strictEqual(await start.starte(async () => 'fahlmoos'), '?region=fahlmoos');
  strictEqual((start.verlauf() as { anderweitig: string }).anderweitig, 'bleibt');
  const zurueck = startProbe('/' + start.adresse.search, start.verlauf());
  strictEqual(await zurueck.starte(async () => 'oental'), '');
  deepStrictEqual(zurueck.ereignisse, ['lesen', 'Adresse setzen', 'Spiel importieren']);

  const reiseziel = new URL('/?region=oental', URSPRUNG);
  const vor = startProbe('/?region=oental', verlaufFuerAnkunft(reiseziel, undefined));
  strictEqual(await vor.starte(async () => 'fahlmoos'), '?region=fahlmoos');
  deepStrictEqual(vor.ereignisse, ['lesen', 'Adresse setzen', 'Spiel importieren']);
});

test('Markierter Editor bleibt beim Wiederöffnen im zuletzt gespeicherten Gebiet', async () => {
  const editor = startProbe('/?held=editor');
  strictEqual(await editor.starte(async () => 'fahlmoos'), '?held=editor&region=fahlmoos');
  const wieder = startProbe('/' + editor.adresse.search, editor.verlauf());
  strictEqual(await wieder.starte(async () => 'oental'), '?held=editor');
});

test('Ein unbekannter oder nicht lesbarer Stand verändert eine markierte URL nicht', async () => {
  const url = '/?region=fahlmoos';
  for (const region of [undefined, 'unbekannt']) {
    const probe = startProbe(url, verlaufFuerFortsetzung(null, url, ''));
    strictEqual(await probe.starte(async () => region), '?region=fahlmoos');
    deepStrictEqual(probe.ereignisse, ['lesen', 'Spiel importieren']);
  }
});

test('Bestätigte Leere löst eine alte Regionsadresse vor dem Œntal-Preload auf', async () => {
  const url = '/?region=fahlmoos';
  const probe = startProbe(url, verlaufFuerFortsetzung(null, url, ''));
  strictEqual(await probe.starte(async () => null), '');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Adresse setzen', 'Standard vorladen', 'Spiel importieren']);
});

test('Direkte Links und Messadressen werden auch bei alten Markierungen nicht umgedeutet', async () => {
  for (const [adresse, verlauf] of [
    ['/?region=fahlmoos', undefined],
    ['/?region=fahlmoos&zeit=0.25', verlaufFuerFortsetzung(null, '/?region=fahlmoos', '')],
    ['/?region=fahlmoos&ortlicht=0', verlaufFuerFortsetzung(null, '/?region=fahlmoos&ortlicht=0', '')],
  ] as const) {
    const probe = startProbe(adresse, verlauf);
    strictEqual(await probe.starte(async () => 'oental'), new URL(adresse, URSPRUNG).search);
    deepStrictEqual(probe.ereignisse, ['Spiel importieren']);
  }
  strictEqual(verlaufFuerAnkunft(new URL('/?region=oental&messung=1', URSPRUNG), null), undefined);
});

test('Auch auf einem markierten Eintrag gewinnt eine spätere ausdrückliche Auswahl', async () => {
  const url = '/?region=fahlmoos';
  const probe = startProbe(url, verlaufFuerFortsetzung(null, url, ''));
  strictEqual(await probe.starte(async () => {
    await Promise.resolve();
    probe.adresse.search = '?region=oental&absetzen=1,2';
    return 'oental';
  }), '?region=oental&absetzen=1,2');
  deepStrictEqual(probe.ereignisse, ['lesen', 'Spiel importieren']);
});

function sitzungsablage() {
  const daten = new Map<string, string>();
  return {
    getItem: (key: string) => daten.get(key) ?? null,
    setItem: (key: string, wert: string) => { daten.set(key, wert); },
    removeItem: (key: string) => { daten.delete(key); },
  };
}

test('Eine offene Reise ist nur für ihre eigene Zieladresse und den gewählten Platz gültig', async () => {
  const ablage = sitzungsablage();
  const reise = { platz: 1, von: 'fahlmoos', nach: 'oental' };
  const pruefung = { platz: 1, standregion: 'fahlmoos', nach: 'oental' };
  const ziel = new URL('/?region=oental', URSPRUNG);
  const ansprung = vermerkeReise(ablage, ziel, reise, 'reise-a');
  const ankunft = new URL('/' + ansprung, URSPRUNG);
  strictEqual(pruefeReise(ablage, ziel, pruefung), undefined);
  strictEqual(pruefeReise(ablage, ankunft, { ...pruefung, platz: 2 }), undefined);
  strictEqual(pruefeReise(ablage, ankunft, { ...pruefung, standregion: undefined }), undefined, 'Ohne geladenen Stand');
  strictEqual(pruefeReise(ablage, ankunft, { ...pruefung, standregion: 'fremd' }), undefined);
  strictEqual(pruefeReise(ablage, new URL('/' + ansprung + '&zeit=0.25', URSPRUNG), pruefung), undefined);
  const probe = startProbe('/' + ansprung);
  strictEqual(await probe.starte(async () => 'fahlmoos'), ansprung);
  deepStrictEqual(probe.ereignisse, ['Spiel importieren']);
  const offen = pruefeReise(ablage, ankunft, pruefung);
  strictEqual(offen?.art, 'offen');
  strictEqual(offen.suche, '?region=oental');
});

test('Reload vor dem Commit kann dieselbe Reise mit unverändertem Quellstand erneut aufnehmen', () => {
  const ablage = sitzungsablage();
  const reise = { platz: 1, von: 'fahlmoos', nach: 'oental' };
  const ziel = new URL('/?region=oental', URSPRUNG);
  ziel.search = vermerkeReise(ablage, ziel, reise, 'reise-ladefenster');
  const pruefung = { platz: reise.platz, nach: reise.nach, standregion: reise.von };
  const vorReload = pruefeReise(ablage, ziel, pruefung);
  strictEqual(vorReload?.art, 'offen');
  deepStrictEqual(pruefeReise(ablage, ziel, pruefung), vorReload);
});

test('Reload nach dem Commit schließt die Reise ohne zweites Schreiben ab', () => {
  const ablage = sitzungsablage();
  const reise = { platz: 1, von: 'fahlmoos', nach: 'oental' };
  const ziel = new URL('/?region=oental', URSPRUNG);
  ziel.search = vermerkeReise(ablage, ziel, reise, 'reise-commitfenster');
  const pruefung = { platz: reise.platz, nach: reise.nach, standregion: reise.nach };
  const angekommen = pruefeReise(ablage, ziel, pruefung);
  strictEqual(angekommen?.art, 'angekommen');
  strictEqual(angekommen.suche, '?region=oental');
  entwerteReise(ablage, angekommen);
  strictEqual(pruefeReise(ablage, ziel, pruefung), undefined);
});

test('Der späte Abschluss einer vorigen Reise entfernt keine neue Reiseabsicht', () => {
  const ablage = sitzungsablage();
  const ziel = new URL('/?region=oental', URSPRUNG);
  const reise = { platz: 1, von: 'fahlmoos', nach: 'oental' };
  const pruefung = { platz: reise.platz, nach: reise.nach, standregion: reise.von };
  ziel.search = vermerkeReise(ablage, ziel, reise, 'reise-alt');
  const alt = pruefeReise(ablage, ziel, pruefung);
  strictEqual(alt?.art, 'offen');
  ziel.search = vermerkeReise(ablage, ziel, reise, 'reise-neu');
  entwerteReise(ablage, alt);
  strictEqual(pruefeReise(ablage, ziel, pruefung)?.art, 'offen');
});

test('Doppelte Bestätigung startet nur eine Reise und sperrt Positionssicherungen', () => {
  const seite = neueSeitennavigation(() => { throw Error('Hier darf nicht neu geladen werden'); });
  strictEqual(seite.beginneReise(), true);
  strictEqual(seite.beginneReise(), false);
  strictEqual(seite.darfPositionSichern('oental', 'oental'), false);
  strictEqual(seite.darfSchreibauftragAnnehmen(), true, 'Späte Aufträge dürfen bis zur Abfahrt eintreffen');
  strictEqual(seite.fahreAb(), true);
  strictEqual(seite.fahreAb(), false);
  strictEqual(seite.darfSchreibauftragAnnehmen(), false);
  strictEqual(seite.darfSchreiben(), true, 'Bereits eingereihte Schreibung darf auslaufen');
  seite.brichReiseAb();
  strictEqual(seite.darfPositionSichern('oental', 'oental'), true);
});

test('Eine unbestätigte Karte schreibt keine neue Position und die Zeitprobe bleibt möglich', () => {
  const seite = neueSeitennavigation(() => {});
  strictEqual(seite.darfPositionSichern('oental', 'fahlmoos'), false);
  strictEqual(seite.darfPositionSichern('oental', 'fahlmoos', true), true);
  strictEqual(seite.darfPositionSichern('oental', 'oental'), true);
});

test('Aus dem bfcache wiederhergestellte Seite verbleibt schreibgesperrt und lädt einmal neu', () => {
  let neustarts = 0;
  const seite = neueSeitennavigation(() => { neustarts++; });
  seite.seiteZeigen(false);
  seite.seiteVerbergen(false);
  strictEqual(seite.darfSchreiben(), true, 'Normales pagehide und die D605-Eventprobe bleiben möglich');
  seite.seiteVerbergen(true);
  strictEqual(seite.darfSchreiben(), false);
  strictEqual(seite.darfSchreibauftragAnnehmen(), false);
  strictEqual(seite.darfPositionSichern('fahlmoos', 'fahlmoos', true), false);
  seite.seiteZeigen(true);
  seite.seiteZeigen(true);
  strictEqual(neustarts, 1);
  strictEqual(seite.darfSchreiben(), false);
  strictEqual(seite.beginneReise(), false);
});

test('Ein eingereihter alter Autosave schreibt nach Übernahme durch ein neues Dokument nicht', async () => {
  const seite = neueSeitennavigation(() => {});
  const ablage = sitzungsablage();
  seite.uebernimmDokument(ablage, 'vorher');
  const schreibungen: string[] = [];
  let ersterCommit: (bestaetigt: boolean) => void = () => { throw Error('Erster Schreibauftrag fehlt'); };
  const ersterLauf = new Promise<boolean>(resolve => { ersterCommit = resolve; });
  const schreibfolge = neueRastschreibung(async stand => {
    if (!seite.darfSchreiben()) return false;
    schreibungen.push(stand.region);
    return ersterLauf;
  });
  const angefangen = schreibfolge(FAHLMOOS);
  const autosave = schreibfolge(FAHLMOOS);
  seite.seiteVerbergen(false);
  strictEqual(seite.darfPositionSichern('fahlmoos', 'fahlmoos'), true, 'Letzte Position beim Verlassen ist erlaubt');
  const naechste = neueSeitennavigation(() => {});
  naechste.uebernimmDokument(ablage, 'nachher');
  strictEqual(seite.darfSchreibauftragAnnehmen(), false);
  strictEqual(naechste.darfPositionSichern('fahlmoos', 'fahlmoos'), true);
  ersterCommit(true);
  await Promise.all([angefangen, autosave]);
  deepStrictEqual(schreibungen, ['fahlmoos']);
});

test('Ein wiederhergestelltes Dokument lädt auch mit noch eigener Kennung neu', () => {
  let neustarts = 0;
  const seite = neueSeitennavigation(() => { neustarts++; });
  seite.uebernimmDokument(sitzungsablage(), 'ursprung');
  seite.seiteVerbergen(true);
  strictEqual(seite.darfPositionSichern('oental', 'oental'), true);
  seite.seiteZeigen(true);
  strictEqual(neustarts, 1);
  strictEqual(seite.darfSchreiben(), false);
});

test('Eine offene Rast und ein später eintreffender Fund werden vor der Abfahrt bestätigt', async () => {
  const seite = neueSeitennavigation(() => {});
  const ereignisse: string[] = [];
  let fertigRast: (ok: boolean) => void = () => { throw Error('Rast fehlt'); };
  const rastCommit = new Promise<boolean>(resolve => { fertigRast = resolve; });
  const queue = neueRastschreibung(async (stand, opt) => {
    if (opt.rast) {
      ereignisse.push('Rast begonnen');
      return rastCommit;
    }
    ereignisse.push(stand.fragmente.includes('probe') ? 'Fund gespeichert' : 'Autosave');
    return true;
  });
  let letzteSchreibung = queue(FAHLMOOS, { rast: true });
  strictEqual(seite.beginneReise(), true);
  const abfahrt = abreiseNachSchreibungen(() => letzteSchreibung, () => null, () => {
    if (!seite.fahreAb()) return false;
    ereignisse.push('Abfahrt');
    return true;
  });
  if (seite.darfSchreibauftragAnnehmen()) letzteSchreibung = queue({ ...FAHLMOOS, fragmente: ['probe'] });
  deepStrictEqual(ereignisse, ['Rast begonnen']);
  fertigRast(true);
  strictEqual(await abfahrt, 'gestartet');
  deepStrictEqual(ereignisse, ['Rast begonnen', 'Fund gespeichert', 'Abfahrt']);
});

test('Rastabbruch und fehlgeschlagener Autosave verhindern die Abfahrt nach dem Warteschlangenabschluss', async () => {
  for (const rast of [true, false]) {
    let problem: 'rast' | 'aktuell' | null = null;
    let fertig: (ok: boolean) => void = () => { throw Error('Schreibung fehlt'); };
    const commit = new Promise<boolean>(resolve => { fertig = resolve; });
    const queue = neueRastschreibung(async (_stand, opt) => {
      if (await commit) return true;
      problem = opt.rast ? 'rast' : 'aktuell';
      return false;
    });
    const auftrag = queue(FAHLMOOS, { rast });
    const abfahrt = abreiseNachSchreibungen(() => auftrag, () => problem, () => {
      throw Error('Nach fehlgeschlagenem Auftrag darf keine Reise starten');
    });
    fertig(false);
    strictEqual(await abfahrt, rast ? 'rast' : 'aktuell');
  }
});

test('Eine nach der Bestätigung zusätzlich eingereihte fehlgeschlagene Schreibung hält die Reise an', async () => {
  let problem: 'aktuell' | null = null;
  let bestaetigeErste: () => void = () => { throw Error('Erster Auftrag fehlt'); };
  let lehneZweiteAb: () => void = () => { throw Error('Zweiter Auftrag fehlt'); };
  const erste = new Promise<void>(resolve => { bestaetigeErste = resolve; });
  const zweite = new Promise<void>(resolve => { lehneZweiteAb = () => { problem = 'aktuell'; resolve(); }; });
  let letzterAuftrag = erste;
  const abfahrt = abreiseNachSchreibungen(() => letzterAuftrag, () => problem, () => {
    throw Error('Die verspätete Speicherung muss zuerst bestätigt sein');
  });
  letzterAuftrag = zweite;
  bestaetigeErste();
  await Promise.resolve();
  lehneZweiteAb();
  strictEqual(await abfahrt, 'aktuell');
});

test('Eine begonnene Reise gilt nur für die bestätigte Quelle und bleibt nach dem Zielschreiben abschließbar', () => {
  const ablage = sitzungsablage();
  const reise = { platz: 1, von: 'fahlmoos', nach: 'oental', quellbeleg: 'erste Fassung' };
  const ziel = new URL('/?region=oental', URSPRUNG);
  ziel.search = vermerkeReise(ablage, ziel, reise, 'reise-beleg');
  strictEqual(ziel.search, '?region=oental&reise=reise-beleg');
  const pruefung = { platz: reise.platz, nach: reise.nach, standregion: reise.von };
  strictEqual(pruefeReise(ablage, ziel, pruefung), undefined);
  strictEqual(pruefeReise(ablage, ziel, { ...pruefung, quellbeleg: 'zweite Fassung' }), undefined);
  strictEqual(pruefeReise(ablage, ziel, { ...pruefung, quellbeleg: reise.quellbeleg })?.art, 'offen');
  strictEqual(pruefeReise(ablage, ziel, { ...pruefung, standregion: reise.nach, quellbeleg: 'Ziel' })?.art, 'angekommen');
});
