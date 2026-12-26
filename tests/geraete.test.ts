/**
 * BRACHLAND — Geräte mit Elementangriffen (D410). Geprüft wird, dass die Geräte das **vorhandene**
 * Elementsystem benutzen (derselbe Kreis, dieselbe Dämpfung wie der Kernfunke), dass sie Nahbereich
 * bleiben, und dass es Geräte gibt, die nicht töten können — die des Heilers.
 */
import { readFileSync } from 'node:fs';
import { ELEMENTE, Geraete, Gegenstand, schadensfaktor, type Element } from '../src/data/schema.js';
import { funkenFaktor, gibAuf, KEILER, GRATHORN, WOLF, WACHWOLF, WEGELAGERER, FUCHS, GAMS, WAFFEN, SPIELERIN, neuerKaempfer, puffere, ruesteAus, setzeGeraetAn, simuliere, vorwaerts,
  type Kampfwelt, type KampfWerte, type Treffer } from '../src/kampf/echtzeit.js';
import { BRANDPULS, einsaetze, elementFaktor, staerkste, toetet, trifft, wirkung } from '../src/kampf/geraete.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++; console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const geraete = Geraete.parse(lies('content/geraete.json'));
const TIERE = { keiler: KEILER, grathorn: GRATHORN, wolf: WOLF, fuchs: FUCHS, gams: GAMS };

// --- Kein zweites Elementsystem
pruefe('jedes Gerät trägt ein Element aus ELEMENTE, keines doppelt', geraete.every(g => ELEMENTE.includes(g.element))
  && new Set(geraete.map(g => g.element)).size === geraete.length);
for (const e of ['wasser', 'stein'] as const) for (const [name, t] of Object.entries(TIERE))
  pruefe(`Dämpfung wie der Kernfunke: ${e} gegen ${name}`, Math.abs(elementFaktor(e, t.elemente) - funkenFaktor(e, t)) < 1e-12);
pruefe('der Faktor ist die Wurzel des Kreisfaktors', ELEMENTE.every(a => ELEMENTE.every(d =>
  Math.abs(elementFaktor(a, [d]) - Math.sqrt(schadensfaktor(a, [d]))) < 1e-12)));
pruefe('ohne Element (Mensch) wirkt jedes Gerät neutral', geraete.every(g => elementFaktor(g.element, undefined) === 1));

// --- Schwächen der fünf Tiere, abgeleitet aus dem Bestand (content/gegner/*.json `elemente`)
const stark = (tier: keyof typeof TIERE) => ELEMENTE.filter(e => wirkung(e, TIERE[tier].elemente) === 'stark').sort().join();
pruefe('Keiler (holz): schwach gegen frost und faeulnis', stark('keiler') === 'faeulnis,frost', stark('keiler'));
pruefe('Grathorn und Gams (stein): schwach gegen holz und faeulnis', stark('grathorn') === 'faeulnis,holz' && stark('gams') === 'faeulnis,holz');
pruefe('Fuchs (alt-tech): schwach gegen holz und stein', stark('fuchs') === 'holz,stein', stark('fuchs'));
pruefe('Wolf (alt-tech + frost): schwach gegen stein und brand', stark('wolf') === 'brand,stein', stark('wolf'));
const kapitel1 = geraete.filter(g => g.status === 'kapitel-1');
pruefe('vier Geräte in Kapitel 1', kapitel1.length === 4, kapitel1.map(g => g.id).join());
for (const tier of Object.keys(TIERE) as (keyof typeof TIERE)[])
  pruefe(`gegen ${tier} wirkt in Kapitel 1 ein Gerät stark`, kapitel1.some(g => wirkung(g.element, TIERE[tier].elemente) === 'stark'),
    kapitel1.map(g => `${g.id} ${wirkung(g.element, TIERE[tier].elemente)}`).join(', '));
pruefe('kein Gerät aus Kapitel 1 wirkt gegen alle fünf Tiere stark', kapitel1.every(g => Object.values(TIERE).some(t => wirkung(g.element, t.elemente) !== 'stark')));
pruefe('gegen den Keiler ist der Löscher das stärkste Gerät des Kapitels', staerkste(kapitel1, [...KEILER.elemente!]).join() === 'loescher');

// --- Nahbereich: Geräte ergänzen den Nahkampf (D406: Fernkampf erst nach Kapitel 1)
const weitesterHieb = Math.max(...Object.values(WAFFEN).flatMap(w => [...w.leicht, w.schwer, w.lauf].map(s => s.reichweite)));
pruefe('kein Aufsatz reicht weiter als der weiteste Hieb', geraete.every(g => g.aufsaetze.every(a => a.reichweite <= weitesterHieb)), `${weitesterHieb}`);
pruefe('kein Aufsatz trifft härter als 1,5 leichte Hiebe, bevor der Kreis greift', geraete.every(g => g.aufsaetze.every(a => a.schaden <= 1.5)));
pruefe('je Gerät zwei bis drei Aufsätze', geraete.every(g => g.aufsaetze.length >= 2 && g.aufsaetze.length <= 3));

// --- Verhältnis zum Reinigen: es gibt Geräte, die nicht töten können
const nieToedlich = geraete.filter(g => g.aufsaetze.every(a => !toetet(a)));
pruefe('die Räucherkanne kann nicht töten', nieToedlich.some(g => g.id === 'raeucherkanne'));
pruefe('der Löscher hat Aufsätze ohne Schaden, die verlangsamen', geraete.find(g => g.id === 'loescher')!.aufsaetze.filter(a => !toetet(a) && a.zustand === 'verlangsamt').length >= 2);
pruefe('das Abflammgerät tötet mit jedem Aufsatz', geraete.find(g => g.id === 'abflammgeraet')!.aufsaetze.every(toetet));
pruefe('wer nicht töten will, hat in Kapitel 1 zwei Geräte', kapitel1.filter(g => g.aufsaetze.some(a => !toetet(a) && !!a.zustand)).length >= 2);
const kanne = geraete.find(g => g.id === 'raeucherkanne')!, rauch = kanne.aufsaetze[0];
pruefe('Rauch hält gegen ein Stein-Tier länger als gegen den Keiler', trifft(kanne, rauch, GAMS.elemente).zustandSek > trifft(kanne, rauch, KEILER.elemente).zustandSek);

// --- Speisung: Betriebsstoff je Gerät, als Gegenstand mit Traglast
for (const g of geraete.filter(x => x.status !== 'geparkt')) {
  const stoff = Gegenstand.safeParse(lies(`content/gegenstaende/${g.betriebsstoff.gegenstand}.json`));
  pruefe(`${g.id}: Betriebsstoff ${g.betriebsstoff.gegenstand} gibt es`, stoff.success);
  pruefe(`${g.id}: jeder Aufsatz löst mindestens zweimal je Füllung aus`, g.aufsaetze.every(a => einsaetze(g, a) >= 2), g.aufsaetze.map(a => einsaetze(g, a)).join());
}
pruefe('was tötet, läuft auf Altbestand; was nicht tötet, wächst nach', geraete.filter(g => g.status !== 'geparkt').every(g =>
  g.aufsaetze.every(a => !toetet(a)) ? g.betriebsstoff.nachschub === 'nachwachsend' : true)
  && geraete.find(g => g.id === 'abflammgeraet')!.betriebsstoff.nachschub === 'altbestand');
pruefe('jedes Gerät nennt Wirklichkeit, Abweichung und Risiko', geraete.every(g => g.real.length > 30 && g.abweichung.length > 20 && g.risiko.length > 20));
pruefe('Schema lehnt ein zweites Gerät desselben Elements ab', !Geraete.safeParse([...geraete.slice(0, 5), { ...geraete[0], id: 'zweites' }]).success);
pruefe('Schema lehnt einen Aufsatz über 4 m ab', !Geraete.safeParse(geraete.map((g, i) => i ? g : { ...g, aufsaetze: g.aufsaetze.map(a => ({ ...a, reichweite: 9 })) })).success);

// --- D1380: Breitbrenner im Echtzeitkampf
{
  const flamme = geraete.find(g => g.id === 'abflammgeraet')!, breit = flamme.aufsaetze.find(a => a.id === 'breitbrenner')!, L = WAFFEN.klinge.leicht[0], nah = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;
  /** Ein Zweikampf, der Gegner steht `d` m vor ihr und `quer` m daneben und tut nichts. */
  const platz = (werte: KampfWerte, d = 1.6, quer = 0, vorrat = 2): Kampfwelt => {
    const s = neuerKaempfer('spielerin', SPIELERIN, 0, 0), [fx, fz] = vorwaerts(0), g = neuerKaempfer('g', werte, fx * d - fz * quer, fz * d + fx * quer);
    ruesteAus(s, 'klinge'); return { spielerin: s, gegner: [g], ziel: null, friedlich: true, geraet: { geraet: flamme, aufsatz: breit, fuellung: flamme.betriebsstoff.jeFuellung, vorrat } };
  };
  const lauf = (w: Kampfwelt, sek: number, dt = 1 / 60) => { const e: Treffer[] = []; for (let t = 0; t < sek - 1e-9; t += dt) e.push(...simuliere(w, dt)); return e; };
  const e = breit.einsatz!, ganz = e.vorlauf + e.stoss + e.erholung;

  for (const [name, werte] of Object.entries(TIERE)) {
    const w = platz({ ...werte, lebenMax: 1000 }), f = elementFaktor('brand', werte.elemente);
    pruefe(`Breitbrenner ${name}: beginnt`, setzeGeraetAn(w) === 'begonnen');
    const t = lauf(w, 9), direkt = t.filter(x => x.brand === 'flamme'), nach = t.filter(x => x.brand === 'nach'), summe = t.reduce((a, x) => a + x.schaden, 0);
    pruefe(`Breitbrenner ${name}: ein Treffer je Stoss, danach Nachbrand`, direkt.length === 1 && nach.length >= 5, `${direkt.length} ${nach.length}`);
    pruefe(`Breitbrenner ${name}: Schaden gesamt wie in den Daten`, nah(summe, trifft(flamme, breit, werte.elemente).schaden * L.schaden), `${summe.toFixed(3)} soll ${(breit.schaden * L.schaden * f).toFixed(3)}`);
    pruefe(`Breitbrenner ${name}: brennt so lange wie in den Daten`, !w.gegner[0].brand && Math.abs(nach.length * BRANDPULS - breit.dauerSek * f) <= BRANDPULS);
  }
  { const w = platz(KEILER), x = w.gegner[0].x, z = w.gegner[0].z; setzeGeraetAn(w); lauf(w, 2); pruefe('Gas schiebt niemanden', w.gegner[0].x === x && w.gegner[0].z === z); }
  { const w = platz(KEILER); setzeGeraetAn(w); lauf(w, e.vorlauf - 0.05); pruefe('bezahlt wird erst mit der Flamme', w.geraet!.fuellung === 6); lauf(w, 0.1); pruefe('ein Stoss kostet eine Einheit', w.geraet!.fuellung === 5); lauf(w, 3); pruefe('und nur eine', w.geraet!.fuellung === 5); }
  { const w = platz(KEILER, 4); setzeGeraetAn(w); pruefe('ausser Reichweite trifft nichts', lauf(w, 3).length === 0 && !w.gegner[0].brand); }
  { const w = platz(WOLF, 0.2, 1.7); setzeGeraetAn(w); pruefe('neben dem Kegel trifft nichts', lauf(w, 3).length === 0); }
  { const w = platz({ ...KEILER, lebenMax: 1000 }); setzeGeraetAn(w); lauf(w, ganz + 0.1); setzeGeraetAn(w); lauf(w, e.vorlauf + 0.05); const b = w.gegner[0].brand!; pruefe('zweiter Stoss frischt auf, stapelt nicht', nah(b.jeSek, breit.schaden * L.schaden * e.nachbrand / breit.dauerSek) && b.rest <= breit.dauerSek); }
  { // Vorrat: sechs Stösse, Tausch, sechs, leer
    const w = platz({ ...KEILER, lebenMax: 1e5 }, 1.6, 0, 1); let n = 0; const folge: string[] = [];
    for (let i = 0; i < 20; i++) { w.spielerin.ausdauer = { ...w.spielerin.ausdauer, wert: 100, erschoepft: false }; const a = setzeGeraetAn(w); folge.push(a); if (a === 'begonnen') n++; if (a === 'leer') break; lauf(w, 3); }
    pruefe('sechs Stösse je Kartusche, dann tauschen, dann leer', n === 12 && folge[6] === 'tauscht' && folge.at(-1) === 'leer', folge.join());
  }
  { const w = platz(KEILER); w.geraet!.fuellung = 0; setzeGeraetAn(w); lauf(w, 1); w.spielerin.phase = 'zucken'; w.spielerin.zeit = 0; lauf(w, 2); pruefe('beim Tausch getroffen: nichts getauscht', w.geraet!.fuellung === 0 && w.geraet!.vorrat === 2);
    const v = platz(KEILER, 0.3); v.geraet!.fuellung = 0; setzeGeraetAn(v); pruefe('Tauschen verletzt niemanden', lauf(v, 3).length === 0 && v.geraet!.fuellung === 6); }
  { const w = platz(KEILER); ruesteAus(w.spielerin, 'speer'); setzeGeraetAn(w); pruefe('mit dem Speer doppelter Vorlauf', nah(w.spielerin.schlag.vorlauf, e.vorlauf * 2)); }
  { const w = platz({ ...KEILER, lebenMax: 12 }); setzeGeraetAn(w); const t = lauf(w, 6); pruefe('der Nachbrand kann töten', t.at(-1)!.brand === 'nach' && t.at(-1)!.toedlich && w.gegner[0].phase === 'gefallen' && !w.gegner[0].brand); }
  { const w = platz({ ...WACHWOLF, lebenMax: 10 }); w.gegner[0].hinkt = true; w.gegner[0].brand = { rest: 4, jeSek: 5, offen: 0, seit: 0 }; lauf(w, 5); pruefe('eine Wachlinie verbrennt nicht nebenbei', w.gegner[0].leben >= 1); }
  { const w = platz({ ...WEGELAGERER }); w.gegner[0].brand = { rest: 4, jeSek: 5, offen: 0, seit: 0 }; gibAuf(w.gegner[0]); const l = w.gegner[0].leben; lauf(w, 1); pruefe('wer aufgibt, brennt nicht weiter', w.gegner[0].leben === l); }
  { const w = platz(KEILER); w.spielerin.schadenFaktor = 1.5; w.spielerin.element = 'wasser'; w.spielerin.ladung = 1; setzeGeraetAn(w); const t = lauf(w, e.vorlauf + 0.1)[0]; pruefe('Schmiedestufe und Funke gehören der Waffe', nah(t.schaden, breit.schaden * L.schaden * (1 - e.nachbrand) * elementFaktor('brand', KEILER.elemente)) && w.spielerin.ladung === 1 && !t.element); }
  { const a = platz({ ...WOLF, lebenMax: 500 }), b = platz({ ...WOLF, lebenMax: 500 }); setzeGeraetAn(a); setzeGeraetAn(b); lauf(a, 6, 1 / 30); lauf(b, 6, 1 / 120); pruefe('gleich bei 30 und 120 Bildern', nah(a.gegner[0].leben, b.gegner[0].leben, 1e-9)); }
  { const w = platz(KEILER); delete w.geraet; pruefe('ohne Gerät geschieht nichts', setzeGeraetAn(w) === 'kein-geraet' && w.spielerin.phase === 'bereit'); }
  { const w = platz(KEILER); setzeGeraetAn(w); lauf(w, 3); puffere(w.spielerin, 'leicht'); lauf(w, 0.05); pruefe('danach beginnt die Kette vorn', w.spielerin.schlag.name === WAFFEN.klinge.leicht[0].name, w.spielerin.schlag.name); }
}

const elementeDerGeraete: Element[] = geraete.map(g => g.element);
console.log(`  Geräte: ${geraete.map(g => `${g.name} (${g.element})`).join(', ')} — ${elementeDerGeraete.length} von ${ELEMENTE.length} Elementen`);
console.log(`\n${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
