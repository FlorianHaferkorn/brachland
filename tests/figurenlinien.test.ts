/**
 * Tests für Figurenlinien und die Heft-Anzeige (D572, A-27 (1) und (8), `docs/design/BRACHLAND_Quests_v1.md` §2.3–§2.4, §5).
 *
 * Festgehalten wird, was beim Ändern umkippt:
 *
 * · Ein Zwischenstand kippt mit dem Stand (Zähler: geheilt, dann über die Schwelle); ein haltender Zweig nicht.
 * · Die Reihenfolge zählt: „Flussvater besiegt, bevor er im Stadel war“ hält nur, wenn es so geschah.
 * · Töten zerstört endgültig — auch wenn am Lager später ein anderer sitzt und verschont wird.
 * · Sind alle Ausgänge unmöglich geworden, ist die Linie zerstört, ohne dass jemand gestorben ist.
 * · `validate` (`pruefeLinien`) findet tote Zweige, falsche Verweise und Sperren gegen Regel 5 — an echten Inhalten
 *   nichts, an absichtlich kaputten jeden Fall.
 * · Das Heft gliedert in Personen, Orte, Gesehenes, Gelesenes; die Probeadresse füllt alle vier aus echten IDs.
 * · „Neu“ hängt an einem Schlüssel je Notiz (`heftGesehen`): ein abgeholter Auftrag wird wieder neu, Wortlaut nicht.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { Auftrag, Figurenlinie, Fragment, GegnerDaten, Gegenstand, Ort, Wanderfigur, SpielstandDaten } from '../src/data/schema.js';
import { entscheideLinien, faeden, gesperrteAuftraege, giltLinie, lageDerLinie, pruefeLinien,
  type Linienkontext, type Linienwelt } from '../src/spiel/figurenlinien.js';
import { heftSeiten, notizbuch, notizSchluessel, seiteNeu, type Heftinhalt } from '../src/spiel/notizbuch.js';
import { heftProbe } from '../src/spiel/heftprobe.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { LEERER_STAND, ergaenzeStand } from '../src/spiel/spielstand.js';

let ok = 0, fehler = 0;
function pruefe(was: string, bedingung: boolean, notiz = '') {
  console.log(`  ${bedingung ? '✓' : '✗'} ${was.padEnd(72)} ${notiz}`);
  bedingung ? ok++ : fehler++;
}
function lade<T>(ordner: string, schema: { parse: (x: unknown) => T }): T[] {
  return readdirSync(ordner).filter(f => f.endsWith('.json'))
    .map(f => schema.parse(JSON.parse(readFileSync(`${ordner}/${f}`, 'utf8'))));
}

const linien = lade('content/figurenlinien', Figurenlinie);
const auftraege = lade('content/auftraege', Auftrag);
const fragmente = lade('content/fragmente', Fragment);
const orte = lade('content/orte', Ort);
const figuren = lade('content/wanderfiguren', Wanderfigur);
const gegner = lade('content/gegner', GegnerDaten);
const gegenstaende = lade('content/gegenstaende', Gegenstand);
const kreaturen = readdirSync('content/creatures').filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`content/creatures/${f}`, 'utf8')).id as string);
const L = (id: string) => linien.find(l => l.id === id)!;

const LEER: Linienwelt = { fragmente: [], regenten: [], geheilt: [], auftraege: {}, besiegt: [], gereinigt: [], begegnungen: [] };
const mit = (x: Partial<Linienwelt>): Linienwelt => ({ ...LEER, ...x });
const begegnung = (art: 'getoetet' | 'gereinigt' | 'verschont', gegnerId: string, zeit = 1) =>
  ({ art, gegnerId, region: 'oental', x: 0, z: 0, zeit, ...(gegnerId.startsWith('wegelagerer') ? { mensch: true as const } : {}) });

console.log('Figurenlinien — Inhalte:');
pruefe('Neun Linien F1–F9, je eine Datei', linien.length === 9 && new Set(linien.map(l => l.entwurf)).size === 9, linien.map(l => l.entwurf).sort().join(' '));
pruefe('Drei Wanderfiguren gehören je zu einer Linie', figuren.every(f => linien.filter(l => l.wanderfigur === f.id).length === 1));
pruefe('Wart hält keinen Faden (keine Fraktion)', L('wart').fraktion === 'keine');

// Wegelager wie `validate` sie liest — aus dem Quelltext von main.tsx.
const lager = new Map<string, string[]>();
for (const m of readFileSync('src/main.tsx', 'utf8').matchAll(/id: '(lager-[a-z0-9-]+)'[^\n]*?aufstellung: \[([^\]]*)\]/g))
  lager.set(m[1], [...m[2].matchAll(/'([a-z0-9-]+)'/g)].map(x => KREATUR_DER_ART[x[1]] ?? x[1]));
const kontext: Linienkontext = {
  auftraege, fragmente: new Set(fragmente.map(f => f.id)), regenten: new Set(['flussvater']),
  wanderfiguren: new Set(figuren.map(f => f.id)),
  kreaturen: new Set([...kreaturen, ...gegner.map(g => g.id)]),
  menschen: new Set(gegner.filter(g => g.mensch).map(g => g.id)),
  lager,
  notwendig: new Set(gegenstaende.filter(g => g.wirkung.art === 'komponente' || g.wirkung.art === 'werkzeug').map(g => g.id)),
};
pruefe('Wegelager am Bruchweg: Mensch und K7-Wolf', JSON.stringify(lager.get('lager-bruchweg')) === '["wegelagerer","k7-wolf"]');
const echt = pruefeLinien(linien, kontext);
pruefe('Echte Inhalte: keine toten Zweige, keine falschen Verweise', echt.length === 0, echt.join(' | '));

console.log('\nAuswertung:');
{
  const id = 'wegelagerer:lager-bruchweg:1:5';
  pruefe('begegnung: gegnerId mit Kreatur und Lager vorn', giltLinie({ art: 'begegnung', ausgang: 'getoetet', kreatur: 'wegelagerer', lager: 'lager-bruchweg' },
    mit({ begegnungen: [begegnung('getoetet', id)] })));
  pruefe('begegnung: anderes Lager zählt nicht', !giltLinie({ art: 'begegnung', ausgang: 'getoetet', kreatur: 'wegelagerer', lager: 'lager-bruchweg' },
    mit({ begegnungen: [begegnung('getoetet', 'wegelagerer:lager-almsteig:1:5')] })));
  pruefe('angenommen: auch abgeholt zählt', giltLinie({ art: 'angenommen', auftrag: 'x' }, mit({ auftraege: { x: 'abgeholt' } })));
  pruefe('getoetet: zählt nach Präfix in besiegt', giltLinie({ art: 'getoetet', kreatur: 'firnhase', anzahl: 2 }, mit({ besiegt: ['firnhase:1:2', 'firnhase:3:4', 'firnhase-alt:1:1'] }))
    && !giltLinie({ art: 'getoetet', kreatur: 'firnhase', anzahl: 3 }, mit({ besiegt: ['firnhase:1:2', 'firnhase:3:4', 'firnhase-alt:1:1'] })));
}
{
  const l = L('pegelwartin');
  pruefe('Pegelwartin, nichts geschehen: kein Zweig, drei offen', lageDerLinie(l, LEER).zweig === null && lageDerLinie(l, LEER).offen.length === 3);
  const besiegt = mit({ regenten: ['flussvater'] });
  pruefe('Flussvater besiegt: Ausgang a als Zwischenstand, nichts festgehalten',
    lageDerLinie(l, besiegt).zweig?.id === 'tuer-zu' && entscheideLinien([l], besiegt, {}).pegelwartin === undefined);
  const geheilt = mit({ regenten: ['flussvater'], geheilt: ['flussvater'] });
  pruefe('Dann geheilt: Ausgang b, festgehalten', lageDerLinie(l, geheilt).zweig?.id === 'geheilt' && entscheideLinien([l], geheilt, {}).pegelwartin === 'geheilt');
}
{
  const l = L('zaehler');
  const viel = Array.from({ length: 41 }, (_, i) => `k7-wolf:${i}:0`);
  const geheilt = mit({ regenten: ['flussvater'], geheilt: ['flussvater'] });
  pruefe('Zähler: geheilt, wenig eingegriffen → Vollenden (Zwischenstand)', lageDerLinie(l, geheilt).zweig?.id === 'vollenden' && !lageDerLinie(l, geheilt).zerstoert);
  const danach = { ...geheilt, besiegt: viel };
  const fest = entscheideLinien([l], danach, {});
  pruefe('… dann 41 getötet: abgewandt, zerstört, festgehalten', fest.zaehler === 'abgewandt' && lageDerLinie(l, danach, fest.zaehler).zerstoert);
}
{
  const l = L('bursche');
  const zuerstRegent = mit({ regenten: ['flussvater'] });
  const fest = entscheideLinien([l], zuerstRegent, {});
  pruefe('Bursche: Flussvater vor dem Stadel → Mulde kalt, festgehalten', fest.bursche === 'mulde-kalt');
  const spaeter = mit({ regenten: ['flussvater'], fragmente: ['mulde-im-heu'] });
  pruefe('… später doch im Stadel: bleibt kalt (Reihenfolge gehalten)', lageDerLinie(l, spaeter, fest.bursche).zweig?.id === 'mulde-kalt'
    && entscheideLinien([l], spaeter, fest) === fest);
  pruefe('Erst Stadel, dann Flussvater: nie kalt', entscheideLinien([l], spaeter, {}).bursche === undefined && lageDerLinie(l, spaeter).zweig === null);
  pruefe('… Ausgang c ist unmöglich, die Linie aber nicht zerstört (a/b sind Entwurf, `fehlt`)', lageDerLinie(l, spaeter).offen.length === 0 && !lageDerLinie(l, spaeter).zerstoert);
  const ohneEntwurf = { ...l, fehlt: undefined };
  pruefe('Ohne Entwurfs-Ausgänge: alle Ausgänge unmöglich → zerstört', lageDerLinie(ohneEntwurf, spaeter).zerstoert);
}
{
  const l = L('wart');
  const tot = mit({ begegnungen: [begegnung('getoetet', 'wegelagerer:lager-bruchweg:1:10'), begegnung('getoetet', 'k7-wolf:lager-bruchweg:2:10')] });
  const fest = entscheideLinien([l], tot, {});
  pruefe('Wart: Vorarbeiter getötet → zerstört, festgehalten', fest.wart === 'vorarbeiter-tot' && lageDerLinie(l, tot, fest.wart).zerstoert);
  const danach = mit({ begegnungen: [...tot.begegnungen!, begegnung('verschont', 'wegelagerer:lager-bruchweg:1:99'), begegnung('gereinigt', 'k7-wolf:lager-bruchweg:2:99')] });
  pruefe('… nach 40 Minuten sitzt ein anderer dort und wird verschont: bleibt zerstört', entscheideLinien([l], danach, fest) === fest);
  const gut = mit({ begegnungen: [begegnung('verschont', 'wegelagerer:lager-bruchweg:1:10'), begegnung('gereinigt', 'k7-wolf:lager-bruchweg:2:10')] });
  pruefe('Verschont und Wolf gereinigt → beide-verschont', entscheideLinien([l], gut, {}).wart === 'beide-verschont');
  pruefe('Verschont und Wolf getötet → wolf-tot', entscheideLinien([l], mit({ begegnungen: [begegnung('verschont', 'wegelagerer:lager-bruchweg:1:10'), begegnung('getoetet', 'k7-wolf:lager-bruchweg:2:10')] }), {}).wart === 'wolf-tot');
  const bisher = { wart: 'wolf-tot' };
  pruefe('Nichts Neues: dasselbe Objekt zurück (main.tsx schreibt dann nicht)', entscheideLinien(linien, LEER, bisher) === bisher);
  pruefe('Unbekannte Zweig-ID im Stand gilt als nicht gesetzt', lageDerLinie(l, LEER, 'gibt-es-nicht').festgehalten === false);
}
{
  const l = L('alte');
  const w = mit({ auftraege: { 'die-zahl-am-morgen': 'angenommen' }, besiegt: ['firnhase:1:1', 'firnhase:2:2'] });
  const fest = entscheideLinien([l], w, {});
  pruefe('Alte: Firnhasen getötet statt gereinigt → Zahl stimmt nie', fest.alte === 'zahl-stimmt-nie');
  pruefe('… sperrt „Was im Heft steht“', gesperrteAuftraege(linien, fest).has('was-im-heft-steht') && gesperrteAuftraege(linien, {}).size === 0);
}
{
  const w = mit({ regenten: ['flussvater'], geheilt: ['flussvater'], begegnungen: [begegnung('getoetet', 'wegelagerer:lager-bruchweg:1:10')] });
  const fest = entscheideLinien(linien, w, {});
  const f = faeden(linien, w, fest, 'oental');
  pruefe('Fäden: Wart zählt für keine Fraktion; alle drei halten noch', f.size === 3 && fest.wart === 'vorarbeiter-tot', [...f].join(', '));
}

console.log('\nPrüfung für validate (absichtlich kaputt):');
{
  const basis = { id: 'probe', region: 'oental', entwurf: 'F0', name: 'Probe', fraktion: 'keine' as const, auftraege: [], fragmente: [] };
  const finde = (f: string) => ({ art: 'finde' as const, fragment: f });
  const mel = (zweige: unknown[]) => pruefeLinien([Figurenlinie.parse({ ...basis, zweige })], kontext);
  pruefe('wenn X, ohne X → tot', mel([{ id: 'a', art: 'ausgang', wenn: [finde('pegellatte')], ohne: [finde('pegellatte')], bedeutet: '-' }]).some(x => /ist tot/.test(x)));
  pruefe('wenn Auftrag abgeholt, ohne sein Fundstück → tot (Folgerung)', mel([{ id: 'a', art: 'ausgang', wenn: [{ art: 'auftrag', auftrag: 'die-letzte-kerbe' }], ohne: [finde('pegellatte')], bedeutet: '-' }]).some(x => /ist tot/.test(x)));
  pruefe('wenn geheilt, ohne Regent besiegt → tot', mel([{ id: 'a', art: 'ausgang', wenn: [{ art: 'heile', regent: 'flussvater' }], ohne: [{ art: 'regent', regent: 'flussvater' }], bedeutet: '-' }]).some(x => /ist tot/.test(x)));
  pruefe('wenn 50 Eingriffe, ohne 40 Eingriffe → tot (Schwelle)', mel([{ id: 'a', art: 'ausgang', wenn: [{ art: 'eingriffe', anzahl: 50 }], ohne: [{ art: 'eingriffe', anzahl: 40 }], bedeutet: '-' }]).some(x => /ist tot/.test(x)));
  pruefe('Früherer haltender Zweig mit weniger Bedingungen verdeckt den späteren', mel([
    { id: 'a', art: 'ausgang', wenn: [finde('pegellatte')], endgueltig: true, bedeutet: '-' },
    { id: 'b', art: 'ausgang', wenn: [finde('pegellatte'), finde('stauwehr')], bedeutet: '-' }]).some(x => /'b' ist tot: 'a'/.test(x)));
  pruefe('… nicht, wenn der frühere ein ohne hat, das der spätere nicht teilt', !mel([
    { id: 'a', art: 'ausgang', wenn: [finde('pegellatte')], ohne: [finde('stauwehr')], endgueltig: true, bedeutet: '-' },
    { id: 'b', art: 'ausgang', wenn: [finde('pegellatte')], bedeutet: '-' }]).some(x => /ist tot/.test(x)));
  pruefe('Regel 5: West-Auftrag sperren (einzige Quelle katalysator-v3) → abgelehnt', mel([
    { id: 'a', art: 'zerstoert', wenn: [{ art: 'begegnung', ausgang: 'getoetet', kreatur: 'wegelagerer', lager: 'lager-bruchweg' }], sperrt: ['was-am-stollen-steht'], bedeutet: '-' },
    { id: 'b', art: 'ausgang', wenn: [finde('stollenmund')], bedeutet: '-' }]).some(x => /katalysator-v3/.test(x)));
  pruefe('Sperre an einem Zwischenstand → abgelehnt', mel([{ id: 'a', art: 'ausgang', wenn: [finde('pegellatte')], sperrt: ['was-im-heft-steht'], bedeutet: '-' }]).some(x => /sperrt nur/.test(x)));
  pruefe('Unbekanntes Wegelager, Tier verschont, Mensch gereinigt → je ein Befund', (() => {
    const b = mel([{ id: 'a', art: 'ausgang', bedeutet: '-', wenn: [
      { art: 'begegnung', ausgang: 'getoetet', kreatur: 'wegelagerer', lager: 'lager-nirgends' },
      { art: 'begegnung', ausgang: 'verschont', kreatur: 'k7-wolf', lager: 'lager-bruchweg' },
      { art: 'begegnung', ausgang: 'gereinigt', kreatur: 'wegelagerer', lager: 'lager-bruchweg' }] }]);
    return b.some(x => /gibt es nicht/.test(x)) && b.some(x => /nur bei Menschen/.test(x)) && b.some(x => /nicht reinigbar/.test(x));
  })());
  pruefe('Schema: Linie nur mit Zerstören wird abgelehnt', !Figurenlinie.safeParse({ ...basis, zweige: [{ id: 'a', art: 'zerstoert', wenn: [finde('x')], bedeutet: '-' }] }).success);
}

console.log('\nHeft (Anzeige):');
const inhalt: Heftinhalt = { fragmente, orte, auftraege, figuren, linien };
{
  const n = notizbuch(heftProbe, inhalt);
  const s = heftSeiten(n);
  pruefe('Probe: jede ID steht in content/', heftProbe.fragmente.every(id => fragmente.some(f => f.id === id))
    && heftProbe.orte.every(id => orte.some(o => o.id === id) || /^wanderfigur-/.test(id))
    && Object.keys(heftProbe.auftraege).every(id => auftraege.some(a => a.id === id))
    && Object.entries(heftProbe.linien).every(([l, z]) => L(l)?.zweige.some(x => x.id === z)));
  pruefe('Probe füllt alle vier Kategorien', s.personen.length > 0 && s.orte.length > 0 && s.gesehenes.length > 0 && s.gelesenes.length === 3,
    `${s.personen.length}/${s.orte.length}/${s.gesehenes.length}/${s.gelesenes.length}`);
  const pw = s.personen.find(x => x.quelle === 'Die Pegelwartin');
  pruefe('Pegelwartin: beide Stationen auf einer Seite, mit Ort in Worten', pw?.eintraege.length === 2 && pw.eintraege.every(e => !!e.wo));
  const wirt = s.personen.find(x => x.eintraege.some(e => e.auftrag === 'Die letzte Kerbe'));
  pruefe('Auftrag steht unter seinem Geber, als erledigt', !!wirt && wirt.eintraege.find(e => e.auftrag)!.erledigt === true);
  pruefe('Zerstörte Linie: was der Wart gesagt hat, bleibt; die Tat steht unter Gesehen',
    s.personen.some(x => x.quelle === 'Der Wart vom Bruch') && s.gesehenes.some(x => x.quelle === 'Der Mann am Bruchweg'));
  pruefe('Kein Eintrag nennt ein Ziel, eine Zahl „von“ oder eine Richtung zum Auftrag', n.every(x => !('ziel' in x)));
  pruefe('Reihenfolge: Seiten in der Reihenfolge der ersten Notiz', s.personen[0].quelle === n.find(x => x.art === 'gesagt')!.quelle);
  pruefe('Ohne linien im Stand: kein Gesehen-Eintrag aus Linien', !heftSeiten(notizbuch({ ...heftProbe, linien: {} }, inhalt)).gesehenes.some(x => x.quelle === 'Der Mann am Bruchweg'));
  const alle = new Set(n.map(notizSchluessel));
  pruefe('Schlüssel: jede Notiz der Probe hat einen eigenen', alle.size === n.length, `${alle.size}/${n.length}`);
  pruefe('Neu: ohne Gesehenes ist jede Seite neu, mit allem keine',
    Object.values(s).flat().every(x => seiteNeu(x, new Set())) && !Object.values(s).flat().some(x => seiteNeu(x, alle)));
  const kerbe = n.find(x => x.auftrag === 'Die letzte Kerbe')!;
  pruefe('Neu: ein Auftrag, dessen Lohn abgeholt ist, gilt wieder als neu',
    notizSchluessel(kerbe) !== notizSchluessel({ ...kerbe, erledigt: false }));
  pruefe('Neu: geänderter Wortlaut macht nichts neu', notizSchluessel(kerbe) === notizSchluessel({ ...kerbe, text: 'anders' }));
}

console.log('\nSpielstand:');
pruefe('Leerer Stand: linien leer', JSON.stringify(LEERER_STAND.linien) === '{}');
{
  const alt = { ...LEERER_STAND } as Record<string, unknown>;
  delete alt.linien;
  const e = ergaenzeStand(alt);
  pruefe('Stand ohne linien (v4) wird ergänzt, ohne Versionssprung', JSON.stringify(e.linien) === '{}' && SpielstandDaten.safeParse(e).success);
  pruefe('Kaputtes linien-Feld fällt auf leer zurück', JSON.stringify(ergaenzeStand({ ...alt, linien: 'x' }).linien) === '{}');
  pruefe('linien mit Eintrag besteht die Prüfung', SpielstandDaten.safeParse({ ...e, linien: { wart: 'vorarbeiter-tot' } }).success);
  pruefe('Stand ohne heftGesehen (v4): leer, alles neu', Array.isArray(e.heftGesehen) && e.heftGesehen.length === 0);
  pruefe('Kaputtes heftGesehen: nur Zeichenketten bleiben', JSON.stringify(ergaenzeStand({ ...alt, heftGesehen: ['a', 3, null] }).heftGesehen) === '["a"]'
    && JSON.stringify(ergaenzeStand({ ...alt, heftGesehen: 'x' }).heftGesehen) === '[]');
  pruefe('heftGesehen mit Schlüsseln besteht die Prüfung', SpielstandDaten.safeParse({ ...e, heftGesehen: ['gesagt|Die Pegelwartin|||'] }).success);
}

console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler > 0) process.exit(1);
