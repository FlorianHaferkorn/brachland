import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Auftrag, Kreatur, Oekonomie, Regent, Region, Revierkarte } from '../src/data/schema.js';
import { baueKampfwelt, wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import {
  blickAuf, kannReinigen, loeseBlock, neueMarke, puffere, REINIGEN, ruesteAus, SCHRITT, setzeBlockAn, simuliere,
} from '../src/kampf/echtzeit.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { drueckeReinigen } from '../src/kampf/markengriff.js';
import { werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { fahlmoosKapitelweg } from '../src/spiel/fahlmoos-kapitelweg.js';
import { nordhangMolche, molchweg, reviereBeiRast, istZugvorkommen } from '../src/spiel/fahlmoos-zuwanderung.js';
import { wildZustand } from '../src/spiel/heilung.js';
import { markenLadung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { baueRevierwelt, regelnAus, vermerkeBegegnung, werteRastAus, type Zuwanderer } from '../src/spiel/reviere.js';
import { oeffne, schluessel, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { entpackeWelt } from '../src/world/osm.js';
import { regionaleVorkommen, vorkommenSaatId } from '../src/world/vorkommen-id.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=fahlmoos') });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { verteileKreaturen } = await import('../src/world/vorkommen.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const daten = lies('content/fahlmoos-zuwanderung.json') as {
  bestand: string[]; erreichbar: string[]; quellen: { id: string; stufe: number }[]; plaetze: { x: number; z: number }[];
};
const linien = readdirSync('content/creatures').filter(n => n.endsWith('.json')).sort()
  .map(n => Kreatur.parse(lies(`content/creatures/${n}`)));
const regionen = ['oental', 'fahlmoos'].map(id => Region.parse(lies(`content/regions/${id}.json`)));
const reviere = baueRevierwelt(regionen.map(r => Revierkarte.parse(lies(`content/reviere/${r.id}.json`))), regionen);
const regeln = regelnAus(Oekonomie.parse(lies('content/oekonomie.json')));
const gelege = Auftrag.parse(lies('content/auftraege/ein-gelege-ohne-fahl.json'));

function bestand(region: typeof regionen[number]) {
  const welt = entpackeWelt(lies(`public/world/${region.id}.json`).welt);
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const raster = welt.aufloesung - 1;
  const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const wild = regionaleVorkommen(verteileKreaturen(welt, linien.filter(k => region.kreaturen.includes(k.id)),
    (i, j) => [(j / raster - 0.5) * feld.breiteMeter, (i / raster - 0.5) * feld.tiefeMeter],
    hoehe, feld.breiteMeter, feld.tiefeMeter), region.id);
  const r = Regent.parse(lies(`content/regenten/${region.regent}.json`));
  const molche = wild.filter(v => v.kreatur === 'myzelmolch' && wildZustand(vorkommenSaatId(v.id), r.befall, false) === 'befallen');
  return { wild, molche, hoehe, feld };
}

const tal = bestand(regionen[0]), moor = bestand(regionen[1]);
const start: Spielstand = {
  ...LEERER_STAND, region: 'fahlmoos', besiegt: moor.molche.map(v => v.id), letzteZuflucht: 'torfstadel',
  auftraege: { 'die-karte-hinter-glas': 'abgeholt', [gelege.id]: 'angenommen' },
};
const berechneReviere = (s: Spielstand) => reviereBeiRast(reviere, regeln, s, 'brutmutter');
const rasten = (stand: Spielstand, anzahl: number) => {
  for (let i = 0; i < anzahl; i++) stand = { ...stand, reviere: berechneReviere(stand) };
  return stand;
};

test('die Quelle enthält sechs lebende befallene Molche im echten Nordhang und die Zielplätze sind trocken', () => {
  equal(moor.molche.length, 64);
  deepStrictEqual(daten.bestand, moor.molche.map(v => v.id));
  const echte = tal.molche.filter(v => reviere.revierAn('oental', v.position[0], v.position[2])?.id === 'oental-nordhang');
  equal(echte.length, 6);
  deepStrictEqual(daten.quellen, echte.map(v => ({ id: v.id, stufe: v.stufe })));
  const moorrevier = reviere.revier('fahlmoos-filze')!;
  equal(Object.values(moorrevier.tiere).reduce((a, b) => a + b, 0), moor.wild.length);
  ok(moorrevier.nachbarn.includes('oental-nordhang'));
  ok(reviere.revier('oental-nordhang')!.nachbarn.includes(moorrevier.id));
  for (const p of daten.plaetze) {
    equal(reviere.revierAn('fahlmoos', p.x, p.z)?.id, moorrevier.id);
    equal(moor.feld.wasserTiefe(p.x, p.z), 0);
    ok(moor.wild.every(v => Math.hypot(v.position[0] - p.x, v.position[2] - p.z) > 30));
  }
});

test('bei 63 Tötungen genügt ein belegter Überlebender und ein Donor nach der dritten Rast', () => {
  const erhalten = daten.erreichbar[0];
  const knapp = { ...start, besiegt: start.besiegt.filter(id => id !== erhalten) };
  equal(knapp.besiegt.length, 63);
  const wartet = rasten(knapp, 2);
  equal(wartet.reviere.zuwanderer, undefined);
  const bestaetigt = rasten(wartet, 1);
  equal(bestaetigt.reviere.zuwanderer?.length, 1);
  equal(werteZiel(gelege.ziel, bestaetigt).ist, 0);
  deepStrictEqual(bestaetigt.besiegt, knapp.besiegt);
  const ohneWegbeleg = { ...start, besiegt: start.besiegt.filter(id => id !== daten.bestand[0]) };
  ok(!daten.erreichbar.includes(daten.bestand[0]));
  equal(rasten(ohneWegbeleg, 3).reviere.zuwanderer?.length, 2);
});

function ringeNiederUndReinige(stand: Spielstand, v: Zuwanderer, zeit: number) {
  const befallen = !stand.geheilt.includes('brutmutter') && !stand.gereinigt.includes(v.id)
    && istZugvorkommen(v.id, v.region, stand.reviere);
  const art = wildbegegnungsArt(v.kreatur, v.region, befallen, false, false);
  equal(art, 'myzelmolch');
  if (art !== 'myzelmolch') throw new Error('Zuwanderer nicht im Regulärkampf.');
  const w = baueKampfwelt(v.x, v.z + 4.5, 0, [art], false, [v.x, v.z]);
  w.richtung = true;
  w.marke = neueMarke();
  w.marke.ladung = markenLadung(stand);
  const s = w.spielerin, molch = w.gegner[0];
  ruesteAus(s, 'klinge');
  s.linie = 'unten';
  for (let t = 0; t < 45 && s.phase !== 'gefallen' && molch.phase !== 'gefallen'; t += SCHRITT) {
    s.y = moor.hoehe(s.x, s.z);
    molch.y = moor.hoehe(molch.x, molch.z);
    if (s.phase === 'block' && molch.phase !== 'vorlauf' && molch.phase !== 'aktiv') loeseBlock(s);
    if (s.phase === 'bereit') s.blick = blickAuf(s.x, s.z, molch.x, molch.z);
    if (kannReinigen(w, molch)) drueckeReinigen(w);
    else if (s.phase === 'bereit' && molch.phase === 'vorlauf' && molch.schlag.vorlauf - molch.zeit <= 0.1) setzeBlockAn(s);
    else if (s.phase === 'bereit' && molch.leben > REINIGEN.schwelle * molch.werte.lebenMax
      && (molch.phase === 'betaeubt' || molch.phase === 'erholung')) puffere(s, 'leicht');
    simuliere(w, SCHRITT);
  }
  const bericht = kampfbericht(w, [art]);
  equal(bericht.gegner[0].ausgang, 'gereinigt');
  const folgen = folgenDerBegegnung(stand, bericht, { begegnung: v.id, vorkommen: v.id, region: v.region, zeit });
  return folgen.ereignisse.reduce(vermerkeBegegnung, folgen.stand);
}

test('bei 64 Tötungen kommen zwei unterschiedliche Individuen, die regulär auf 2/2 führen', () => {
  const gewandert = rasten(start, 3);
  const tiere = gewandert.reviere.zuwanderer ?? [];
  equal(tiere.length, 2);
  equal(new Set(tiere.map(v => v.id)).size, 2);
  equal(new Set(tiere.map(v => v.quellId)).size, 2);
  equal(gewandert.reviere.je['fahlmoos-filze'].zugewandert, 2);
  ok(tiere.every(v => !start.besiegt.includes(v.id)));
  deepStrictEqual(gewandert.besiegt, start.besiegt);
  ok(tiere.every(v => istZugvorkommen(v.id, 'fahlmoos', gewandert.reviere) && !istZugvorkommen(v.id, 'oental', gewandert.reviere)));
  equal(werteZiel(gelege.ziel, gewandert).ist, 0);
  const danach = tiere.reduce((s, v, i) => ringeNiederUndReinige(s, v, i + 1), gewandert);
  equal(werteZiel(gelege.ziel, danach).ist, 2);
  equal(danach.beutel['eiprobe-rein'], undefined);
  deepStrictEqual(rasten(danach, 5).reviere.zuwanderer, tiere);
  const knapper = { ...gewandert, besiegt: [...gewandert.besiegt, tiere[0].id] };
  const ersetzt = rasten(knapper, 1).reviere.zuwanderer ?? [];
  equal(ersetzt.length, 3);
  equal(new Set(ersetzt.map(v => v.quellId)).size, 3);
  const ohneListe = { ...knapper, reviere: { ...knapper.reviere, zuwanderer: undefined } };
  ok(rasten(ohneListe, 1).reviere.zuwanderer?.every(v => v.id !== tiere[0].id));
});

test('geheilte und verbrauchte Quellen sowie Heilung im Ziel liefern keine Ersatztiere', () => {
  equal(rasten({ ...start, geheilt: ['flussvater'] }, 6).reviere.zuwanderer, undefined);
  equal(rasten({ ...start, regenten: ['flussvater'] }, 3).reviere.zuwanderer?.length, 2);
  equal(rasten({ ...start, geheilt: ['brutmutter'] }, 6).reviere.zuwanderer, undefined);
  const ohneQuellen = { ...start, besiegt: [...start.besiegt, ...daten.quellen.map(v => v.id)] };
  equal(rasten(ohneQuellen, 6).reviere.zuwanderer, undefined);
  const nurFang = { ...start, gefangen: start.besiegt, besiegt: [] };
  equal(rasten(nurFang, 6).reviere.zuwanderer, undefined);
  const ohneAnschluss = werteRastAus(reviere, rasten(start, 2), regeln, { geheilt: false });
  equal(ohneAnschluss.reviere.je['fahlmoos-filze']?.zugewandert, undefined);
});

test('abgebrochene dritte Rast verliert keine Wartezeit und publiziert keine Tiere, Autosave behält eine bestätigte Rast', async () => {
  const datenbank = new Map<string, unknown>();
  const ablage: Ablage = {
    lies: async k => datenbank.get(k),
    schreibe: async (k, wert) => { datenbank.set(k, wert); },
    schluessel: async () => [...datenbank.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      datenbank.set(aktuell, huelle);
      if (raste || !datenbank.has(rast)) datenbank.set(rast, huelle);
    },
  };
  let stand = start, abbrechen = false;
  const speichern = neueRastschreibung(async (s, opt) => {
    if (abbrechen && opt.rast) {
      equal(s.reviere.zuwanderer?.length, 2);
      return false;
    }
    return (await schreibePlatz(ablage, 1, s, opt)).ok;
  });
  const raste = () => speichern(stand, {
    rast: true, berechneReviere, beiErfolg: geschrieben => { stand = geschrieben; },
  });
  await raste();
  await raste();
  equal(stand.reviere.rasten, 2);
  abbrechen = true;
  await Promise.all([raste(), speichern(stand)]);
  equal(stand.reviere.rasten, 2);
  equal(stand.reviere.zuwanderer?.length ?? 0, 0);
  abbrechen = false;
  await Promise.all([raste(), speichern(stand)]);
  equal(stand.reviere.rasten, 3);
  equal(stand.reviere.zuwanderer?.length, 2);
  for (const fassung of ['aktuell', 'rast'] as const) {
    const geladen = oeffne(await ablage.lies(schluessel(1, fassung)), ergaenzeStand);
    if (geladen.art !== 'ok') throw new Error('Bestätigte Fassung nicht lesbar.');
    deepStrictEqual(geladen.huelle.spiel.reviere, stand.reviere);
    deepStrictEqual(rasten(geladen.huelle.spiel, 2).reviere.zuwanderer, stand.reviere.zuwanderer);
  }
});

test('Karte zählt nur bestätigte Rasten und zeigt ausschließlich erreichbare, noch befallene Zugplätze', () => {
  const weg = (s: Spielstand) => fahlmoosKapitelweg(s.region, { ...s, orte: [gelege.geber] },
    () => molchweg(reviere, regeln, s))!.text;
  const vorher = structuredClone(start);
  ok(weg(start).includes('noch 3 Mal'));
  deepStrictEqual(start, vorher);
  ok(weg(rasten(start, 1)).includes('noch 2 Mal'));
  ok(weg(rasten(start, 2)).includes('noch einmal'));
  const dritt = rasten(start, 3);
  const [nah, fern] = dritt.reviere.zuwanderer!;
  ok(weg(dritt).includes('240 und 350'));
  const nachNah = weg({ ...dritt, gereinigt: [nah.id] });
  ok(nachNah.includes('350') && !nachNah.includes('240') && nachNah.includes('1/2'));
  const nachFern = weg({ ...dritt, gereinigt: [fern.id] });
  ok(nachFern.includes('240') && !nachFern.includes('350') && nachFern.includes('1/2'));
  ok(weg({ ...dritt, gereinigt: [nah.id, fern.id] }).includes('Holen Sie bei Hinterauer'));
  ok(weg({ ...start, geheilt: ['flussvater'] }).includes('keine mehr'));
  ok(weg({ ...start, gefangen: start.besiegt, besiegt: [] }).includes('zurück ins Œntal'));
});

test('Nordhang erlaubt die Reinigung für einen offenen Engpass nur an noch freien Quellen', () => {
  const alt = { ...start, region: 'oental', gefangen: start.besiegt, besiegt: [] };
  const id = daten.quellen.map(q => q.id);
  deepStrictEqual([...(nordhangMolche(alt) ?? [])], id);
  equal(nordhangMolche({ ...alt, gefangen: [] }), undefined);
  equal(nordhangMolche({ ...alt, auftraege: {} }), undefined);
  equal(nordhangMolche({ ...alt, geheilt: ['flussvater'] }), undefined);
  equal(nordhangMolche({ ...alt, geheilt: ['brutmutter'] }), undefined);
  equal(nordhangMolche({ ...alt, gereinigt: id.slice(0, 2) }), undefined);
  equal(nordhangMolche(start), undefined);
  const rest = nordhangMolche({ ...alt, gereinigt: [id[0]], besiegt: [id[1]] });
  deepStrictEqual([...(rest ?? [])], id.slice(2));
  const nachZug = rasten(start, 3);
  const zugewandert = nachZug.reviere.zuwanderer!;
  const weiter = nordhangMolche({ ...nachZug, region: 'oental',
    besiegt: [...start.besiegt, ...zugewandert.map(z => z.id)] });
  deepStrictEqual([...(weiter ?? [])], id.filter(n => !zugewandert.some(z => z.quellId === n)));
});
