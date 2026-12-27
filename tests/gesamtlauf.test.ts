/** D902, D913, D1103: alle Systeme zugleich über drei Regionen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ladeBestand } from '../tools/durchspielen.js';
import { SPIELWEISEN, spieleAlles, type Gesamtlauf } from '../tools/gesamtlauf.js';
import { vitalwerte } from '../src/spiel/dauersude.js';
import { fehlendeWaffen } from '../src/spiel/fundwaffen.js';
import { markenFassung } from '../src/spiel/marke.js';
import { flascheninhalt } from '../src/spiel/sudflasche.js';
import { WIRKT } from '../src/spiel/techniken.js';

const bestand = await ladeBestand();
/** D913: 24 statt 6. Mit Axtfund und Kleidung streut die Zahl der Waffenstufen stärker. */
const LAEUFE = 24;
/** Wer im Moor alle befallenen Molche tötet, bekommt keine Eiprobe (A-81). */
const OHNE_MOLCHE = ['ein-gelege-ohne-fahl', 'was-unter-dem-torf-bruetet', 'wenn-die-brutwaerme-nachlaesst', 'wer-zurueckkommt'];
const laeufe = new Map<string, Gesamtlauf[]>();
const mittel = (name: string, f: (l: Gesamtlauf) => number) => laeufe.get(name)!.reduce((n, l) => n + f(l), 0) / LAEUFE;
const waffen = (l: Gesamtlauf) => ['klinge', 'axt', 'speer'].reduce((n, w) => n + (l.stand.waffenStufen?.[w as 'klinge'] ?? 0), 0);

for (const wesen of SPIELWEISEN) {
  test(`${wesen.name}: keine Sackgasse, haltbarer Spielstand, keine Buchung unter null`, () => {
    laeufe.set(wesen.name, Array.from({ length: LAEUFE }, (_, i) => spieleAlles(bestand, wesen, i + 1)));
    for (const l of laeufe.get(wesen.name)!) {
      assert.deepEqual(l.fehler, []);
      assert.deepEqual(l.speicherfehler, []);
      assert.deepEqual(l.offen.map(o => o.split(' ')[0]), wesen.name === 'tötet alles' ? OHNE_MOLCHE : []);
      assert(l.enden.size > 0);
    }
  });
}

test('Töten und Reinigen lohnen sich beide, jedes auf seine Art', () => {
  assert(mittel('tötet alles', waffen) >= mittel('nur Aufträge', waffen) + 2, 'wer jagt, hat die besseren Waffen');
  assert(mittel('tötet alles', waffen) > mittel('reinigt alles', waffen) + 2);
  const marke = (l: Gesamtlauf) => markenFassung(l.stand), schlucke = (l: Gesamtlauf) => flascheninhalt(l.stand).hoechstens;
  // D915: Fünf Eichsiegel und vier Setzlinge liegen für jeden in der Welt. Zieltabelle D393: Fassung 7 zu 10, Schlucke 5 zu 6.
  assert(mittel('reinigt alles', marke) >= mittel('tötet alles', marke) + 3, 'wer reinigt, hat die größere Marke');
  assert(mittel('reinigt alles', schlucke) >= mittel('tötet alles', schlucke) + 1, 'und die größere Flasche');
  // Ohne die Funde (Schalter aus) bleibt der Abstand aus D902.
  const ohneFunde = (i: number) => Array.from({ length: 6 }, (_, k) => spieleAlles(bestand, SPIELWEISEN[i], k + 1, false, true));
  const jagd = ohneFunde(0), ruhe = ohneFunde(1), schnitt = (l: Gesamtlauf[], f: (x: Gesamtlauf) => number) => l.reduce((n, x) => n + f(x), 0) / l.length;
  for (const f of [marke, schlucke]) assert(schnitt(ruhe, f) >= schnitt(jagd, f) + 3, 'ohne Funde');
});

test('Gegenprobe: Ohne den Tausch bei der Schmiedin bringt Jagen weniger', () => {
  const zu = Array.from({ length: LAEUFE }, (_, i) => spieleAlles(bestand, SPIELWEISEN[0], i + 1, true));
  assert(mittel('tötet alles', waffen) > zu.reduce((n, l) => n + waffen(l), 0) / LAEUFE);
  const spaene = (l: Gesamtlauf) => l.stand.beutel.chitinspan ?? 0;
  assert(mittel('tötet alles', spaene) < zu.reduce((n, l) => n + spaene(l), 0) / LAEUFE / 1.5);
  console.log('ohne', zu.map(waffen), zu.map(spaene), 'mit', laeufe.get('tötet alles')!.map(waffen), laeufe.get('tötet alles')!.map(spaene));
});

test('D913: Wachsen, Lernen und Sterben greifen ineinander', () => {
  for (const wesen of SPIELWEISEN) for (const l of laeufe.get(wesen.name)!) {
    assert.deepEqual(fehlendeWaffen(l.stand), [], `${wesen.name}: am Ende hat man alle drei Waffen`);
    // Mit dem Schleichen (Vorgabe seit 27.12.2026) kam Leiser Tritt als zehnte dazu, die Einsicht reicht für neun.
    // Techniken sind noch nicht Vorgabe, die Preise entscheidet A-91.
    assert((l.stand.gelernt?.length ?? 0) >= WIRKT.size - 1, 'höchstens eine wirksame Technik bleibt unbezahlbar');
  }
  assert(mittel('tötet alles', l => l.tode) > 0 && mittel('reinigt alles', l => l.tode) > 0, 'der Lauf stirbt auch');
  const vital = (l: Gesamtlauf) => vitalwerte(l.stand);
  assert(mittel('reinigt alles', l => vital(l).ausdauer) > 0 && mittel('tötet alles', l => vital(l).leben) > 0);
  // Ausdauer kommt nur aus dem Abwurf (A-28 (8b)). Auch der Jäger bekommt ihn, sobald er eine Region heilt (D908).
  for (const l of laeufe.get('tötet alles')!) if (!l.stand.geheilt.length) assert.equal(vital(l).ausdauer, 0);
});

test('D1103: Gespräche und Tagesabläufe ändern nichts daran, was man schaffen und behalten kann', () => {
  const knoten = new Set<string>(), abgeholt = new Set<string>(), angenommen = new Set<string>();
  for (const wesen of SPIELWEISEN) for (const [i, l] of laeufe.get(wesen.name)!.entries()) {
    l.reden.knoten.forEach(k => knoten.add(k)); l.reden.abgeholt.forEach(x => abgeholt.add(x)); l.reden.angenommen.forEach(x => angenommen.add(x));
    assert(l.reden.abgebrochen > 0 && l.reden.abgeholt.length > 25, 'meistens im Gespräch, manchmal im Fenster');
    if (i >= 4) continue;
    // Derselbe Lauf nur mit dem Ortsfenster: dieselben Aufträge, dieselben offenen.
    const stumm = spieleAlles(bestand, wesen, i + 1, false, false, true);
    assert.deepEqual([stumm.reden.gespraeche, stumm.stand.bewohner], [0, undefined]);
    assert.deepEqual(l.offen, stumm.offen);
    assert.deepEqual(Object.keys(l.stand.auftraege).sort(), Object.keys(stumm.stand.auftraege).sort());
  }
  assert.equal(abgeholt.size, 41, 'jeder Auftrag wurde irgendwann im Gespräch abgeholt');
  console.log(`Gespräche: ${knoten.size} Knoten, ${angenommen.size} Aufträge im Gespräch angenommen, ${abgeholt.size} abgeholt`);
});
