import { test } from 'node:test';
import { deepEqual, doesNotMatch, equal, match, ok } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import molchdaten from '../content/fahlmoos-zuwanderung.json';
import kirche from '../content/orte/kirche-nordhang.json';
import texte from '../content/orte/torfhuette-stecherin/kapitelwege.json';
import { fahlmoosNordhangweg } from '../src/spiel/fahlmoos-wegtext.js';
import eiRoh from '../content/auftraege/ein-gelege-ohne-fahl.json';
import kernRoh from '../content/auftraege/was-unter-dem-torf-bruetet.json';
import regelkarte from '../content/auftraege/die-karte-hinter-glas.json';
import eiprobe from '../content/gegenstaende/eiprobe-rein.json';
import oentalRoh from '../content/regions/oental.json';
import moorRoh from '../content/regions/fahlmoos.json';
import flussvater from '../content/regenten/flussvater.json';
import brutmutter from '../content/regenten/brutmutter.json';
import oentalreviere from '../content/reviere/oental.json';
import moorreviere from '../content/reviere/fahlmoos.json';
import oekonomie from '../content/oekonomie.json';
import { Auftrag, Kreatur, Oekonomie, Region, Revierkarte } from '../src/data/schema.js';
import {
  blickAuf, kannReinigen, loeseBlock, neueMarke, puffere, REINIGEN, ruesteAus, SCHRITT, setzeBlockAn, simuliere,
} from '../src/kampf/echtzeit.js';
import { giltAuftrag } from '../src/spiel/aufnahmebruecke.js';
import { baueKampfwelt, wildbegegnungsArt, type GegnerArt } from '../src/kampf/gegnerregister.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { drueckeReinigen } from '../src/kampf/markengriff.js';
import { beiGeber, holeAb, lage, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { verhaerteterZu } from '../src/spiel/verhaertete.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { fahlmoosAuftragstaten } from '../src/spiel/fahlmoos-heilweg.js';
import { molchweg, nordhangMolche, reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { regentenlage, wildZustand } from '../src/spiel/heilung.js';
import { MARIONETTE, marionettenLage } from '../src/spiel/befall.js';
import { markenLadung } from '../src/spiel/marke.js';
import { ankunft, nachbarAn, randSeite } from '../src/spiel/region.js';
import { baueRevierwelt, masseAus, regelnAus, revierZustaende, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { entpackeWelt } from '../src/world/osm.js';
import { regionaleVorkommen, vorkommenSaatId } from '../src/world/vorkommen-id.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/'), configurable: true });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');

const oental = Region.parse(oentalRoh), moor = Region.parse(moorRoh);
const ei = Auftrag.parse(eiRoh), kern = Auftrag.parse(kernRoh);
const reviere = baueRevierwelt([Revierkarte.parse(oentalreviere), Revierkarte.parse(moorreviere)], [oental, moor]);
const regeln = regelnAus(Oekonomie.parse(oekonomie));
const auftraege = [ei, kern];
const [ersterMolch] = molchdaten.erreichbar;
const fehlendeMolche = molchdaten.bestand.filter(id => id !== ersterMolch);

const einMolch: Spielstand = {
  ...LEERER_STAND, region: moor.id, orte: ['torfstadel', ei.geber],
  regenten: [flussvater.id], besiegt: [`regent:${flussvater.id}`], talwandel: true,
  gereinigt: [ersterMolch], marke: { ladung: 3 }, beutel: { 'regelkarte-inkubator': 1 },
  begegnungen: [{ art: 'gereinigt', gegnerId: ersterMolch, region: moor.id, x: 515.7, z: -854.4, zeit: 1 }],
  auftraege: { [regelkarte.id]: 'abgeholt', [ei.id]: 'angenommen' },
};

const ausblick = (stand: Spielstand) => molchweg(reviere, regeln, stand);
const karte = (stand: Spielstand) => fahlmoosKapitelweg(stand.region, stand, () => ausblick(stand));
const lagerOrt = (stand: Spielstand) => beiGeber(auftraege, ei.geber, stand.auftraege, fahlmoosAuftragstaten(moor.id, stand));

function laden(stand: Spielstand): Spielstand {
  const geladen = oeffne(verpacke(stand), ergaenzeStand);
  if (geladen.art !== 'ok') throw new Error(JSON.stringify(geladen));
  return geladen.huelle.spiel;
}

const quelle = ts.createSourceFile('main.tsx', readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const app = quelle.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === 'App') as ts.FunctionDeclaration;
ok(app?.body);

function ausMain<T>(name: string, kontext: Record<string, unknown>): T {
  const anweisung = app.body!.statements.find(s => ts.isVariableStatement(s)
    && s.declarationList.declarations.some(d => d.name.getText(quelle) === name));
  ok(anweisung, name);
  const js = ts.transpileModule(`${anweisung.getText(quelle)}\n${name};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return runInNewContext(js, { useCallback: (f: unknown) => f, STUECK: null, ...kontext }) as T;
}

test('Die Karte macht 1/2 vor dem Nordhang-Ausflug und die Rückkehr zur Eiprobe lesbar', () => {
  // Derselbe Altbestand ohne anrechenbare Tötungen wie in der Browserprobe aus Runde 23.
  const alt = { ...einMolch, gefangen: fehlendeMolche };
  equal(ausblick(alt)?.art, 'nordhang');
  const vor = karte(alt)?.text ?? '';
  match(vor, /Torfstadel.*Südgrenze.*zurück ins Œntal.*Kirche am Nordhang.*nordwestlich der Kirche/);
  match(vor, /noch fehlenden Molche.*Nordrand.*Hinüber ins Fahlmoos.*1\/2 gereinigt/);
  const zweiteReinigung = molchdaten.quellen[0].id;
  const zurueck = laden({ ...alt, gereinigt: [ersterMolch, zweiteReinigung] });
  const nach = karte(zurueck);
  equal(nach?.titel, 'Zurück zu Hinterauer für die Eiprobe');
  match(nach?.text ?? '', /Südrand.*Straße.*Wirtschaftsweg.*Torfstadel.*rechts hinüber.*Eiprobe/);
  doesNotMatch(nach?.text ?? '', /such(t|en Sie) am Nordhang|noch.*Mal im Torfstadel/i);
});

test('Die Spur wechselt nach jedem verlorenen Tier, bei leerer Marke geht es zuerst zur Kirche', () => {
  const weg = (stand: Spielstand) => fahlmoosNordhangweg(oental.id, { ...stand, region: oental.id }, reviere, [0, -1978]);
  const alt = { ...einMolch, gefangen: fehlendeMolche };
  const leer = weg({ ...alt, marke: { ladung: 0 } })?.text ?? '';
  match(leer, /Rasten Sie.*Kirche am Nordhang/);
  const entfernt: string[] = [];
  for (const spur of texte.eiprobe.spuren) {
    const noch = { ...alt, gefangen: [...fehlendeMolche, ...entfernt] };
    ok(weg(noch)?.text.includes(spur.text), spur.id);
    ok(karte(noch)?.text.includes(spur.text), spur.id);
    entfernt.push(spur.id);
  }
  const ohne = { ...alt, gefangen: [...fehlendeMolche, ...entfernt] };
  equal(weg(ohne), undefined);
  equal(ausblick(ohne)?.art, 'keinZuzug');
  equal(weg({ ...alt, geheilt: [flussvater.id] }), undefined);
  equal(weg({ ...alt, auftraege: {} }), undefined);
  equal(weg(einMolch), undefined);
});

test('Bei einer Reinigung im Tal und einem verbliebenen Moortier führt die Karte vor Abgabe zurück', () => {
  const id = molchdaten.quellen[0].id;
  const alt: Spielstand = { ...einMolch, region: oental.id, gereinigt: [], gefangen: fehlendeMolche, begegnungen: [] };
  const weg = (s: Spielstand) => fahlmoosNordhangweg(oental.id, s, reviere, [-366, -1855]);
  ok(nordhangMolche(alt)?.has(id));
  const nach = vermerkeBegegnung({ ...alt, gereinigt: [id] }, {
    art: 'gereinigt', gegnerId: id, region: oental.id, x: -366, z: -1855, zeit: 8,
  });
  equal(nordhangMolche(nach), undefined);
  match(weg(nach)?.text ?? '', /Hinüber ins Fahlmoos.*Myzelmolch.*1\/2/);
  doesNotMatch(weg(nach)?.text ?? '', /Holen Sie.*Eiprobe/);
  const ohne = { ...nach, gefangen: [...molchdaten.bestand, ...molchdaten.quellen.slice(1).map(q => q.id)] };
  match(weg(ohne)?.text ?? '', /keine mehr/);
  equal(weg({ ...nach, begegnungen: [] }), undefined);
});

test('Eine echte Nordhangreinigung ergänzt 1/2 und bleibt bei der Rückkehr im Herkunftsrevier', () => {
  const weltRoh = JSON.parse(readFileSync(new URL('../public/world/oental.json', import.meta.url), 'utf8')).welt;
  const welt = entpackeWelt(weltRoh);
  const feld = baueHoehenfeld(welt, undefined, undefined, oental.nahhoehen);
  const raster = welt.aufloesung - 1;
  const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const kreaturen = readdirSync(new URL('../content/creatures/', import.meta.url)).filter(n => n.endsWith('.json')).sort()
    .map(n => Kreatur.parse(JSON.parse(readFileSync(new URL('../content/creatures/' + n, import.meta.url), 'utf8'))))
    .filter(k => oental.kreaturen.includes(k.id));
  const tiere = regionaleVorkommen(verteileKreaturen(welt, kreaturen,
    (i, j) => [(j / raster - .5) * feld.breiteMeter, (i / raster - .5) * feld.tiefeMeter],
    hoehe, feld.breiteMeter, feld.tiefeMeter), oental.id);
  const [sued, west, nordBreite, ost] = oental.bbox;
  const [lat, lon] = kirche.ort;
  const xKirche = ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter;
  const zKirche = ((nordBreite - lat) / (nordBreite - sued) - 0.5) * feld.tiefeMeter;
  deepEqual(texte.eiprobe.spuren.map(p => p.id).sort(), molchdaten.quellen.map(q => q.id).sort());
  let davor = 0;
  for (const spur of texte.eiprobe.spuren) {
    const tier = tiere.find(t => t.id === spur.id);
    ok(tier);
    const [x, , z] = tier.position;
    const distanz = Math.hypot(x - xKirche, z - zKirche);
    const meter = Number(spur.text.match(/(\d+) Meter/)?.[1]);
    ok(distanz > davor && Math.abs(meter - distanz) < 15, spur.id + ' ' + distanz);
    equal(reviere.revierAn(oental.id, x, z)?.id, 'oental-nordhang');
    equal(feld.wasserTiefe(x, z), 0);
    davor = distanz;
  }
  const donor = tiere.find(v => v.id === 'myzelmolch:14:156');
  ok(donor);
  const [x, , z] = donor.position;
  equal(reviere.revierAn(oental.id, x, z)?.id, 'oental-nordhang');
  equal(feld.wasserTiefe(x, z), 0);
  const mass = masseAus(moor.bbox);
  const sueden = randSeite(0, mass.tiefe / 2 + .25, mass.breite / 2, mass.tiefe / 2);
  const norden = randSeite(0, -feld.tiefeMeter / 2 - .25, feld.breiteMeter / 2, feld.tiefeMeter / 2);
  equal(nachbarAn(moor, sueden), oental.id);
  equal(nachbarAn(oental, norden), moor.id);

  // Gegenprobe aus demselben 1/2 mit nachweisbarem Verlust statt einem alten Fangbestand.
  const verbraucht = { ...einMolch, besiegt: [...einMolch.besiegt, ...fehlendeMolche] };
  deepEqual(ausblick(verbraucht), { art: 'rast', noch: 3 });
  const raste = (stand: Spielstand) => ({ ...stand, reviere: reviereBeiRast(reviere, regeln, stand, brutmutter.id) });
  const vorReise = raste(raste(verbraucht));
  deepEqual(ausblick(vorReise), { art: 'rast', noch: 1 });
  equal(raste(vorReise).reviere.zuwanderer?.length, 1);
  const ort = ankunft(oental, moor.id, feld.breiteMeter, feld.tiefeMeter);
  const nord = laden({ ...vorReise, region: oental.id, position: ort });
  equal(werteZiel(ei.ziel, nord).ist, 1);
  const nordhang = nordhangMolche(nord);
  equal(nordhang?.size, molchdaten.quellen.length);
  ok(nordhang?.has(donor.id));
  equal(nordhangMolche({ ...nord, geheilt: [flussvater.id] }), undefined);

  let aufstellung: GegnerArt[] = [];
  const bereit = { current: false };
  const rastSchreibt = { current: true };
  const beginne = ausMain<(tier: typeof donor, x: number, z: number) => boolean>('beginneKampf', {
    rastSchreibt, menueSchalter: { aktiv: () => false }, kampfLaeuftRef: bereit, weltKampfRef: bereit,
    ausstehendeUmweltniederlage: bereit, aufwachSperre: bereit, KAMPFPLATZ: false,
    lernbogen: undefined, verbraucht: new Set(nord.besiegt),
    gereinigte: new Set(nord.gereinigt), nordhang, AKTIVE_REGION: oental.id,
    MARIONETTE, fadenwirt: marionettenLage(nord, oental.id),
    verhaerteterZu, istBefallen: (id: string) => wildZustand(vorkommenSaatId(id), flussvater.befall, false) === 'befallen',
    wildbegegnungsArt, regentenvorbereitung: false, giltAuftrag, auftragstiere: { jagd: new Set(), pflege: new Set() }, regentenTeam: () => {},
    starteWeltkampf: (daten: { aufstellung: GegnerArt[] }) => { aufstellung = daten.aufstellung; return true; },
  });
  equal(beginne(donor, x, z), false, 'Vor dem Rastabschluss bleibt der Molch frei');
  equal(aufstellung.length, 0);
  rastSchreibt.current = false;
  ok(beginne(donor, x, z));
  equal(aufstellung[0], 'myzelmolch');

  const kampf = baueKampfwelt(x, z + 2, 0, aufstellung, false, [x, z]);
  kampf.richtung = true;
  kampf.marke = neueMarke();
  kampf.marke.ladung = markenLadung(nord);
  const s = kampf.spielerin, tier = kampf.gegner[0];
  s.linie = 'unten';
  ruesteAus(s, 'klinge');
  for (let t = 0; t < 45 && s.phase !== 'gefallen' && tier.phase !== 'gefallen'; t += SCHRITT) {
    s.y = hoehe(s.x, s.z);
    tier.y = hoehe(tier.x, tier.z);
    if (s.phase === 'block' && tier.phase !== 'vorlauf' && tier.phase !== 'aktiv') loeseBlock(s);
    if (s.phase === 'bereit') s.blick = blickAuf(s.x, s.z, tier.x, tier.z);
    if (kannReinigen(kampf, tier)) drueckeReinigen(kampf);
    else if (s.phase === 'bereit' && tier.phase === 'vorlauf' && tier.schlag.vorlauf - tier.zeit <= 0.1) setzeBlockAn(s);
    else if (s.phase === 'bereit' && tier.leben > REINIGEN.schwelle * tier.werte.lebenMax
      && (tier.phase === 'betaeubt' || tier.phase === 'erholung')) puffere(s, 'leicht');
    simuliere(kampf, SCHRITT);
  }
  const bericht = kampfbericht(kampf, aufstellung);
  equal(bericht.gegner[0].ausgang, 'gereinigt');
  const folgen = folgenDerBegegnung(nord, bericht, { begegnung: donor.id, vorkommen: donor.id, region: oental.id, zeit: 2 });
  const gereinigt = laden(folgen.ereignisse.reduce(vermerkeBegegnung, folgen.stand));
  equal(gereinigt.begegnungen.at(-1)?.region, oental.id);
  deepEqual(gereinigt.gereinigt, [ersterMolch, donor.id]);
  deepEqual(gereinigt.besiegt, nord.besiegt);
  equal(markenLadung(gereinigt), markenLadung(nord) - 1);
  equal(gereinigt.beutel['eiprobe-rein'], undefined);
  equal(nordhangMolche(gereinigt), undefined);

  const rueckkehr = laden({ ...gereinigt, region: moor.id, position: ankunft(moor, oental.id, mass.breite, mass.tiefe) });
  equal(werteZiel(ei.ziel, rueckkehr).ist, 2);
  const zustaende = revierZustaende(reviere, rueckkehr);
  equal(zustaende.get('oental-nordhang')?.gereinigt, 1);
  equal(zustaende.get('fahlmoos-filze')?.gereinigt, 1);
  equal(ausblick(rueckkehr), undefined);
  const nachRast = raste(rueckkehr);
  equal(nachRast.reviere.zuwanderer, undefined);
  equal(nachRast.reviere.je['fahlmoos-filze']?.wartet, vorReise.reviere.je['fahlmoos-filze']?.wartet);
  equal(lagerOrt(rueckkehr)[0]?.lage, 'erfuellt');

  let abgeholt = rueckkehr;
  const holeAuftrag = ausMain<(id: string) => void>('holeAuftrag', {
    standRef: { current: rueckkehr }, holeAb, AUFTRAEGE: auftraege, GEGENSTAENDE: new Map([[eiprobe.id, eiprobe]]),
    sichere: (aenderung: Partial<Spielstand>) => { abgeholt = laden({ ...rueckkehr, ...aenderung }); },
    setHinweis: () => {}, setQuittung: () => {},
  });
  holeAuftrag(ei.id);
  equal(abgeholt.beutel['eiprobe-rein'], 1);
  equal(lage(kern, abgeholt.auftraege, abgeholt), 'offen');
  equal(regentenlage(brutmutter, abgeholt), 'unbesiegt');
  const zumGelege: Spielstand = { ...abgeholt, auftraege: { ...abgeholt.auftraege, [kern.id]: 'angenommen' } };
  equal(karte(zumGelege)?.titel, 'Von Hinterauer zum Gelege');
  match(karte(zumGelege)?.text ?? '', /Brutmutter.*Westen.*Gräben.*Süden.*Moor/);
  ok(regentenAktionen(brutmutter, zumGelege, false).includes('stellen'));
});
