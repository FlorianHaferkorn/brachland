/**
 * Tests für das Heft (D392, `docs/design/BRACHLAND_Quests_v1.md` §2).
 *
 * Das Heft ist eine Sicht auf den Spielstand, kein zweiter Speicher. Geprüft wird, woran es scheitern
 * kann:
 *
 * · Es steht nur drin, was der Spieler gefunden hat — und zwar im Wortlaut der Inhalte.
 * · Der Satz einer Wanderfigur bleibt an der Station hängen, an der er gefallen ist, auch wenn die
 *   Figur weitergezogen ist; ohne Stationsvermerk (alter Stand) steht nichts da, statt etwas Falsches.
 * · Ein Auftrag steht unter seinem Geber, sobald er angenommen ist — nie vorher.
 * · Unbekannte IDs lassen das Heft nicht abstürzen.
 *
 * Der zweite Teil läuft über die echten Inhalte: Die vier Aufträge aus D392 tragen den
 * Belohnungsvertrag (`lohn`) und zeigen auf Fundstücke, die es gibt.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { oeffne, verpacke } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND } from '../src/spiel/spielstand.js';
import brutmutter from '../content/regenten/brutmutter.json';
import { holeAb, lage, nimmAn } from '../src/spiel/auftraege.js';
import { heile } from '../src/spiel/heilung.js';
import { HeftGespraeche, OffenesHeft } from '../src/ui/HeftGespraeche.js';
import { Heftbild } from '../src/ui/Heftbild.js';
import heftnotizen from '../content/heftnotizen.json';
import { menueeingabe, menueFokusindex } from '../src/ui/karte.js';
import { Auftrag, Fragment, Heftnotizen, Ort, questfassung, Wanderfigur, LOHNKATEGORIEN } from '../src/data/schema.js';
import { gehoerteStationen, heftAbsaetze, notizbuch, type Heftinhalt, type Heftstand } from '../src/spiel/notizbuch.js';

let ok = 0, fehler = 0;
function pruefe(was: string, bedingung: boolean, notiz = '') {
  console.log(`  ${bedingung ? '✓' : '✗'} ${was.padEnd(66)} ${notiz}`);
  bedingung ? ok++ : fehler++;
}

function lade<T>(ordner: string, schema: { parse: (x: unknown) => T }): T[] {
  return readdirSync(ordner).filter(f => f.endsWith('.json'))
    .map(f => schema.parse(JSON.parse(readFileSync(`${ordner}/${f}`, 'utf8'))));
}
const inhalt: Heftinhalt = {
  fragmente: lade('content/fragmente', Fragment),
  orte: lade('content/orte', Ort),
  auftraege: lade('content/auftraege', Auftrag),
  figuren: lade('content/wanderfiguren', Wanderfigur),
};
const LEER: Heftstand = { fragmente: [], orte: [], auftraege: {} };

console.log('Das Heft:');
pruefe('Leerer Stand: leeres Heft', notizbuch(LEER, inhalt).length === 0);
{
  const { wetter, weg, pegel } = Heftnotizen.parse(heftnotizen);
  pruefe('Leere Heftseite enthält die drei Notizen, auch bei Leerzeichen',
    ['', '  \n'].every(text => heftAbsaetze(text).join('\n') === [wetter, weg, pegel].join('\n')));
  pruefe('Leere Absätze und Zeichen ohne Schriftzug lehnt das Schema ab',
    !Heftnotizen.safeParse({ ...heftnotizen, wetter: ' ' }).success
    && !Heftnotizen.safeParse({ ...heftnotizen, pegel: '%' }).success);
  // Die Buchstaben der Handschrift sind SVG-Verweise auf die Zeichennummer der Grundform.
  const schrift = (eintrag: string) => {
    const svg = renderToStaticMarkup(createElement(Heftbild, { eintrag }));
    return [...svg.matchAll(/<use href="#[^"]*?([0-9]+)"/g)].map(m => String.fromCharCode(Number(m[1]))).join('');
  };
  // Anführungszeichen sind im bisherigen Zeichensatz der Skizze ausgespart.
  const grundformen = (text: string) => text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/[\s\u0308„“]/g, '');
  pruefe('Alle drei Notizen passen vollständig auf die gezeichnete Seite',
    schrift('') === grundformen(wetter + weg + pegel));
  const eintrag = inhalt.orte.find(o => o.id === 'dorf-wirt')!.text;
  pruefe('Mit bekanntem Eintrag steht nur sein Wortlaut auf der Seite',
    heftAbsaetze(eintrag).join(' ') === eintrag && schrift(eintrag) === grundformen(eintrag));
}
{
  const n = notizbuch({ ...LEER, fragmente: ['stauwehr', 'pegellatte'] }, inhalt);
  const latte = inhalt.fragmente.find(f => f.id === 'pegellatte')!;
  pruefe('Gelesenes steht im Wortlaut und in der Reihenfolge des Findens',
         n.length === 2 && n[1].art === 'gelesen' && n[1].text === latte.text && n[1].quelle === latte.titel);
}
{
  const n = notizbuch({ ...LEER, orte: ['dorf-wirt', 'terrasse-saal'] }, inhalt);
  pruefe('Bewohner: gesagt; Zuflucht: gesehen', n.length === 2 && n[0].art === 'gesagt' && n[1].art === 'gesehen');
}
{
  const ohne = notizbuch({ ...LEER, orte: ['dorf-wirt'], auftraege: {} }, inhalt);
  const mit = notizbuch({ ...LEER, orte: ['dorf-wirt'], auftraege: { 'die-letzte-kerbe': 'angenommen', 'was-der-tresen-weiss': 'abgeholt' } }, inhalt);
  const kerbe = mit.find(x => x.auftrag === 'Die letzte Kerbe');
  const tresen = mit.find(x => x.auftrag === 'Was der Tresen weiß');
  pruefe('Ein nicht angenommener Auftrag steht nicht im Heft', ohne.length === 1);
  pruefe('Angenommen: Wortlaut des Gebers unter seinem Namen',
         !!kerbe && kerbe.quelle === 'Der Wirt' && kerbe.erledigt === false && kerbe.text.startsWith('Die Pegelwartin'));
  pruefe('Abgeholt: als erledigt vermerkt, nicht gelöscht', !!tresen && tresen.erledigt === true);
  pruefe('Kein Eintrag nennt ein Ziel — nur Titel und Wortlaut',
         mit.every(x => !('ziel' in x) && !('fortschritt' in x)));
}
{
  const z = inhalt.figuren.find(f => f.id === 'zaehler')!;
  const n = notizbuch({ ...LEER, orte: ['wanderfigur-zaehler', 'wanderfigur-zaehler:0', 'wanderfigur-zaehler:2'] }, inhalt);
  pruefe('Wanderfigur: je gehörter Station ein Satz, mit dem Ort in Worten',
         n.length === 2 && n[0].wo === z.stationen[0].wo && n[1].text === z.stationen[2].text);
  pruefe('Alter Stand ohne Stationsvermerk: kein Satz statt eines falschen',
         notizbuch({ ...LEER, orte: ['wanderfigur-zaehler'] }, inhalt).length === 0);
  pruefe('Gehörte Stationen: aufsteigend, ohne Doppelte, nur diese Figur',
         JSON.stringify(gehoerteStationen(['wanderfigur-zaehler:2', 'wanderfigur-pegelwartin:1', 'wanderfigur-zaehler:0', 'wanderfigur-zaehler:2'], 'zaehler')) === '[0,2]');
}
pruefe('Unbekannte IDs fallen still heraus',
       notizbuch({ fragmente: ['gibt-es-nicht'], orte: ['weg', 'wanderfigur-niemand:1', 'wanderfigur-zaehler:9'], auftraege: { nix: 'angenommen' } }, inhalt).length === 0);

console.log('Gehörte Gespräche im Heft:');
{
  const bote = inhalt.figuren.find(f => f.id === 'bote-erbe')!;
  const station = `wanderfigur-${bote.id}`;
  const heft = (orte: string[]) => renderToStaticMarkup(createElement(HeftGespraeche, { orte, figuren: inhalt.figuren }));
  const [moor, heimkehr] = bote.stationen.slice(2);
  const anzahl = (html: string, text: string) => html.split(text).length - 1;
  pruefe('Alte und unbekannte Kennungen zeigen keine Gesprächsrubrik',
    heft([station, station + ':99', 'wanderfigur-niemand:0']) === '');
  const vorHeimkehr = heft([station, station + ':2']);
  pruefe('Vor der Heimkehr ist nur die tatsächlich gehörte Mooransprache lesbar',
    anzahl(vorHeimkehr, moor.text) === 1 && !vorHeimkehr.includes(heimkehr.text));

  const orte = [station, station + ':2', station + ':02', station + ':3', station + ':3', station + ':99', 'wanderfigur-niemand:0'];
  const stand = oeffne(verpacke({ ...LEERER_STAND, orte }, new Date(0)), ergaenzeStand);
  const nachLaden = stand.art === 'ok' ? heft(stand.huelle.spiel.orte) : '';
  pruefe('Nach Laden sind beide Stationsworte einmal und chronologisch lesbar',
    anzahl(nachLaden, moor.text) === 1 && anzahl(nachLaden, heimkehr.text) === 1
    && nachLaden.indexOf(moor.text) < nachLaden.indexOf(heimkehr.text));
  pruefe('Ungehörte und unbekannte Stationen bleiben auch nach Laden verborgen',
    bote.stationen.slice(0, 2).every(s => !nachLaden.includes(s.text))
    && anzahl(nachLaden, 'class="feldbuch-hefttext"') === 2);
  pruefe('Die Ansprachefolge wird unter einem fokussierbaren Boten zusammengefasst',
    anzahl(nachLaden, `<summary tabindex="0">${bote.name}</summary>`) === 1);

  const viele = heft(inhalt.figuren.flatMap(f => f.stationen.map((_, n) => `wanderfigur-${f.id}:${n}`)));
  const gruppen = anzahl(viele, '<summary tabindex="0">');
  pruefe('Viele Stationsworte brauchen je Figur nur ein Fokusziel',
    gruppen === inhalt.figuren.length
    && anzahl(viele, 'class="feldbuch-hefttext"') === inhalt.figuren.reduce((summe, f) => summe + f.stationen.length, 0));
  pruefe('Die Menüeingabe erreicht und öffnet die letzte Gesprächsgruppe',
    menueFokusindex(gruppen - 2, gruppen, 1) === gruppen - 1
    && menueeingabe('Tab', 'Tab', false, []) === 'vor'
    && menueeingabe('Pad:Rechts', '', false, []) === 'vor'
    && menueeingabe('Enter', 'Enter', false, []) === 'bestaetigen'
    && menueeingabe('Pad:A', '', false, []) === 'bestaetigen'
    && menueeingabe('Pad:Runter', '', false, []) === 'runter');
}

// Die Stille kann den Auftrag auch erst nach der Heilung geben.
for (const frueh of [true, false]) {
  const weg = frueh ? 'Heilung vor Annahme' : 'Heilung nach Annahme';
  const auftragsdaten = lade('content/auftraege', { parse: roh => Auftrag.parse(questfassung(roh, true)) });
  const feder = auftragsdaten.find(a => a.id === 'wer-zurueckkommt')!;
  const schalen = auftragsdaten.find(a => a.id === feder.vorher)!;
  const start = { ...LEERER_STAND, region: feder.region, orte: [feder.geber], fragmente: ['leere-schalen'],
    regenten: [brutmutter.id], beutel: Object.fromEntries(brutmutter.reinkulturen.filter(id => !(id in schalen.belohnung)).map(id => [id, 1])) };
  const vorher = { ...start, ...holeAb(start, schalen)! };
  const bereit = frueh ? { ...vorher, ...heile(brutmutter, vorher)! } : vorher;
  const angenommen = { ...bereit, ...nimmAn(bereit, feder.id)! };
  const erfuellt = frueh ? angenommen : { ...angenommen, ...heile(brutmutter, angenommen)! };
  pruefe(weg + ': Zielstand bei Annahme und vor Abholung',
    lage(feder, angenommen.auftraege, angenommen) === (frueh ? 'erfuellt' : 'angenommen') &&
    lage(feder, erfuellt.auftraege, erfuellt) === 'erfuellt');
  const abgeholt = { ...erfuellt, ...holeAb(erfuellt, feder)! };
  for (const [stand, status] of [[angenommen, 'Offen'], [abgeholt, 'Abgeholt']] as const) {
    const html = renderToStaticMarkup(createElement(OffenesHeft, {
      orte: stand.orte, ortsdaten: inhalt.orte, figuren: inhalt.figuren, auftraege: stand.auftraege,
      auftragsdaten, funde: [], anzahl: inhalt.fragmente.length, herkunft: null,
    }));
    const eintrag = html.split('<section>').find(s => s.includes('>' + feder.titel + '</h2>'))?.split('</section>')[0] ?? '';
    pruefe(weg + ': Feder im Heft, ' + status, eintrag.includes(feder.text) && eintrag.includes('>' + status + '</p>') &&
      eintrag.includes('Ohne die Brutwärme kommt vielleicht zurück, wem sie gehört.') &&
      eintrag.includes('Das „vielleicht“ streicht sie durch. Dann überlegt sie und schreibt es noch einmal hin.'));
  }
}

console.log('\nAufträge aus D392 (content/auftraege):');
const NEU = ['wer-wirklich-kommt', 'die-letzte-kerbe', 'was-im-heft-steht', 'was-am-werkstor-haengt'];
for (const id of NEU) {
  const a = inhalt.auftraege.find(x => x.id === id);
  const f = a && a.ziel.art === 'finde' ? inhalt.fragmente.find(x => x.id === (a.ziel as { fragment: string }).fragment) : undefined;
  pruefe(`${id}: Fundstück vorhanden, Lohn nach Vertrag, Platzhalter markiert`,
         !!a && !!f && f.region === a.region && !!a.lohn && a.lohn.every(k => (LOHNKATEGORIEN as readonly string[]).includes(k)),
         a?.lohn?.join(', ') ?? '');
}
pruefe('Schema lehnt eine Lohnkategorie ausserhalb des Vertrags ab',
       !Auftrag.safeParse({ ...inhalt.auftraege.find(x => x.id === NEU[0])!, lohn: ['gold'] }).success);
{
  const hinweise = ['pegellatte', 'mulde-im-heu', 'boot-kieloben', 'opferstock', 'huettenbuch', 'werkstor-aushang', 'tuer-im-schlamm'];
  pruefe('Sieben neue Fundstücke liegen im Œntal',
         hinweise.every(id => inhalt.fragmente.some(f => f.id === id && f.region === 'oental')));
  // Das Rätsel am Schuppen (Traversal v2 §5) ist nur lösbar, wenn beide Hälften in der Welt stehen.
  const tafel = inhalt.fragmente.find(f => f.id === 'absetzbecken')!, spind = inhalt.fragmente.find(f => f.id === 'boot-kieloben')!;
  pruefe('Spind-Rätsel: Zahl steht am Absetzbecken, das Schloss hat vier Räder',
         tafel.text.includes('09/41') && spind.text.includes('vier Zahlenrädern') && spind.text.includes('FREIGABE') && tafel.text.includes('FREIGABE'));
}

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler > 0) process.exit(1);
