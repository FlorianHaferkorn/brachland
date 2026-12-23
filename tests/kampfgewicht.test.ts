/**
 * BRACHLAND — Gewicht im Kampfregelwerk (D570, D423, A-40 Nr. 4): vier Regeln hinter Datenschaltern, renderfrei.
 *
 *  * **Vorgabe seit D592:** `abbruch` an (A-60 (a), Flo 06.12.2026 „wie Soulframe“, Messung in D592), die anderen drei aus.
 *  * **Alle aus = die Regel bis D592:** `waffenwerk` gibt die Objekte aus `WAFFEN` zurück, kein Schlag trägt ein Feld der
 *    Gewichtsregeln (der Fingerabdruck in `kampfprotokoll.test.ts` hält den Rest). Ab Abschnitt 1 läuft der Test mit
 *    allen Schaltern aus und schaltet jede Regel selbst — wie bis D592.
 *  * **Werte aus der Physik nachgerechnet:** Abbruchpunkt 0,35 · (L / L_Klinge)^¼, Rolle nach der Bremszeit aus
 *    `gewicht.ts`, Finte nur unter der Trägheitsgrenze, Namen und Clips der Messwaffe gegen Waffen und Clipmarken.
 *  * **Jede Regel einzeln:** (a) Kette der Axt erst ab 53 % der Erholung, Rolle erst nach 94 ms; (b) Axthieb kostet 36;
 *    (c) Klinge rollt aus dem Vorlauf bis zur Hälfte, die Axt nie; (d) der schwere Messerhieb zuckt im Vorlauf und
 *    trägt im Aktiven durch. Die Figur steht am Abbruchpunkt in der Kettenpose (`figur/kette.ts`).
 */
import {
  neuerKaempfer, ruesteAus, setzeSchlagAn, simuliere, puffere, kannRollen, loeseTreffer, blickAuf, SPIELERIN, UEBUNGSGEGNER, WOLF,
  WAFFEN, KOMBO_AB, KAMPFGEWICHT, MESSWAFFEN, GEWICHTSREGELN, schalteGewicht, gewichtsSchalter, leseGewichtsAdresse, waffenwerk,
  abbruchAnteil, SCHRITT, type Kampfwelt, type Schlag, type WaffenArt,
} from '../src/kampf/echtzeit.js';
import { GEWICHT, schwung, waffenkoerper, schlagWucht } from '../src/kampf/gewicht.js';
import { hiebClipzeit } from '../src/figur/kette.js';
import CLIPMARKEN_ROH from '../content/clipmarken.json';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}
const nah = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;
const ARTEN: WaffenArt[] = ['klinge', 'axt', 'speer'];
const NEUE: (keyof Schlag)[] = ['abbruchAb', 'rolleAb', 'finteBis', 'standfestAb'];
const alleSchlaege = (w: typeof WAFFEN[WaffenArt]) => [...w.leicht, w.schwer, w.lauf];
const aus = Object.fromEntries(GEWICHTSREGELN.map(r => [r, false])) as Record<typeof GEWICHTSREGELN[number], boolean>;

// ---- 0. Vorgabe (D592): nur der Abbruchpunkt je Waffe mit Rolle nach der Bremszeit
pruefe('Daten: abbruch an, ausdauer/finte/ruestung aus', KAMPFGEWICHT.an.abbruch && !KAMPFGEWICHT.an.ausdauer
  && !KAMPFGEWICHT.an.finte && !KAMPFGEWICHT.an.ruestung);
pruefe('ausserhalb des Browsers gelten die Daten', GEWICHTSREGELN.every(r => gewichtsSchalter()[r] === KAMPFGEWICHT.an[r]));
pruefe('Vorgabe: Axt kettet ab 0,53 der Erholung', waffenwerk({ waffe: 'axt' }).leicht.every(s => s.abbruchAb === 0.53 && (s.rolleAb ?? 0) > 0.05));
pruefe('Vorgabe: Axt kostet wie bisher', waffenwerk({ waffe: 'axt' }).leicht.every((s, i) => s.kosten === WAFFEN.axt.leicht[i].kosten));
pruefe('Vorgabe: Messer ohne Hyperrüstung', waffenwerk({ waffe: 'klinge', messwaffe: 'kriegsmesser' }).schwer.standfestAb === undefined);
pruefe('Vorgabe: Klinge ohne Finte', waffenwerk({ waffe: 'klinge' }).leicht.every(s => s.finteBis === undefined));
schalteGewicht(Object.fromEntries(GEWICHTSREGELN.map(r => [r, false])));

// ---- 1. Alle aus = die Regel bis D592
pruefe('alle aus geschaltet', GEWICHTSREGELN.every(r => gewichtsSchalter()[r] === false));
for (const art of ARTEN) {
  pruefe(`${art}: waffenwerk ist WAFFEN selbst`, waffenwerk({ waffe: art }) === WAFFEN[art]);
  pruefe(`${art}: kein Feld der Gewichtsregeln im Bestand`, alleSchlaege(WAFFEN[art]).every(s => NEUE.every(f => s[f] === undefined)));
  pruefe(`${art}: Abbruchpunkt ohne Schalter KOMBO_AB`, alleSchlaege(WAFFEN[art]).every(s => abbruchAnteil(s) === KOMBO_AB));
}
pruefe('Messwaffe ohne Schalter: ohne Hyperrüstung', MESSWAFFEN.kriegsmesser.schwer.standfest === undefined);

// ---- 2. Adresse
const alle = leseGewichtsAdresse('?gewichtregel=alle');
pruefe('?gewichtregel=alle schaltet alle vier', GEWICHTSREGELN.every(r => alle[r]));
const zwei = leseGewichtsAdresse('?kampf=wolf&gewichtregel=abbruch,finte');
pruefe('?gewichtregel=abbruch,finte genau zwei', zwei.abbruch && zwei.finte && !zwei.ausdauer && !zwei.ruestung);
pruefe('unbekannte Regel schaltet nichts', GEWICHTSREGELN.every(r => leseGewichtsAdresse('?gewichtregel=quatsch')[r] === KAMPFGEWICHT.an[r]));
pruefe('ohne Adresse die Vorgabe', GEWICHTSREGELN.every(r => leseGewichtsAdresse(null)[r] === KAMPFGEWICHT.an[r]));
pruefe('?gewichtregel=aus: alle aus (Vergleich mit der Regel bis D592)', GEWICHTSREGELN.every(r => !leseGewichtsAdresse('?gewichtregel=aus')[r]));

// ---- 3. Werte gegen die Physik (D398)
const drehimpuls = (id: string) => { const w = waffenkoerper(id); return w.traegheit * schwung(w).tempo; };
const lk = drehimpuls('klinge');
for (const [id, a] of Object.entries(KAMPFGEWICHT.abbruch.je)) {
  const w = waffenkoerper(id);
  const soll = w.bewegung === 'stoss' ? KOMBO_AB : KOMBO_AB * (drehimpuls(id) / lk) ** 0.25;
  pruefe(`Abbruchpunkt ${id} ≈ 0,35·(L/L_Klinge)^¼`, nah(a, soll, 0.015), `${a} gegen ${soll.toFixed(3)}`);
}
pruefe('Abbruchpunkt: schwerer = später', KAMPFGEWICHT.abbruch.je.hirschfaenger < KAMPFGEWICHT.abbruch.je.klinge
  && KAMPFGEWICHT.abbruch.je.klinge < KAMPFGEWICHT.abbruch.je.kriegsmesser && KAMPFGEWICHT.abbruch.je.kriegsmesser < KAMPFGEWICHT.abbruch.je.axt);
const leicht = Object.keys(GEWICHT.waffen).filter(id => waffenkoerper(id).traegheit < KAMPFGEWICHT.finte.traegheitBis).sort();
pruefe('Finte genau für die Waffen unter der Trägheitsgrenze', JSON.stringify([...KAMPFGEWICHT.finte.waffen].sort()) === JSON.stringify(leicht),
  `${KAMPFGEWICHT.finte.waffen} gegen ${leicht}`);
const namen = new Set([...ARTEN.flatMap(a => alleSchlaege(WAFFEN[a])), ...Object.values(MESSWAFFEN).flatMap(alleSchlaege)].map(s => s.name));
for (const n of [...Object.keys(KAMPFGEWICHT.ausdauer.je), ...Object.keys(KAMPFGEWICHT.ruestung.je)]) pruefe(`Schlag '${n}' gibt es`, namen.has(n));
for (const [n, k] of Object.entries(KAMPFGEWICHT.ausdauer.je)) {
  const alt = alleSchlaege(WAFFEN.axt).find(s => s.name === n)?.kosten ?? 0;
  pruefe(`Ausdauer ${n} steigt (${alt} → ${k})`, k > alt);
}
const marken = (CLIPMARKEN_ROH as { clips: Record<string, { scheitel?: number; durchzug?: number; kette?: number }> }).clips;
for (const s of alleSchlaege(MESSWAFFEN.kriegsmesser)) {
  const m = marken[s.clip ?? ''];
  pruefe(`Messwaffe ${s.name}: Clip ${s.clip} mit Scheitel/Durchzug der Clipmarken`, !!m && !!s.hieb
    && nah(s.hieb.scheitel * 24, m.scheitel ?? -1, 1e-6) && nah(s.hieb.durchzug * 24, m.durchzug ?? -1, 1e-6));
}

// ---- 4. Regeln einzeln
/** Spielerin mit Waffe, Pfosten 1,6 m vor ihr, friedlich. */
function platz(art: WaffenArt, messwaffe?: string) {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0);
  ruesteAus(s, art);
  if (messwaffe) s.messwaffe = messwaffe;
  const g = neuerKaempfer('g', { ...UEBUNGSGEGNER, lebenMax: 9999, haltungMax: 9999 }, 0, -1.6, blickAuf(0, -1.6, 0, 0));
  const w: Kampfwelt = { spielerin: s, gegner: [g], ziel: null, friedlich: true };
  return { s, g, w };
}
/** Wann (s in der Erholung) beginnt der gepufferte zweite leichte Schlag? */
function ketteAb(art: WaffenArt): number {
  const { s, w } = platz(art);
  puffere(s, 'leicht');
  simuliere(w, SCHRITT);
  const erster = s.schwung;
  puffere(s, 'leicht');
  for (let i = 0; i < 600; i++) {
    const vorher = { phase: s.phase, zeit: s.zeit };
    simuliere(w, SCHRITT);
    if (s.schwung > erster) return vorher.phase === 'erholung' ? vorher.zeit : NaN;
  }
  return NaN;
}
/** Kann `art` nach `t` s Erholung rollen? */
function rolltNach(art: WaffenArt, t: number): boolean {
  const { s } = platz(art);
  setzeSchlagAn(s, waffenwerk(s).leicht[0]);
  s.phase = 'erholung'; s.zeit = t;
  return kannRollen(s);
}
/** Kann `art` nach `anteil` des Vorlaufs rollen? */
function fintetBei(art: WaffenArt, anteil: number): boolean {
  const { s } = platz(art);
  const sch = waffenwerk(s).leicht[0];
  setzeSchlagAn(s, sch);
  s.zeit = anteil * sch.vorlauf;
  return kannRollen(s);
}

const axtAusKette = ketteAb('axt');
pruefe('aus: Axt kettet bei 35 % der Erholung', nah(axtAusKette, WAFFEN.axt.leicht[0].erholung * KOMBO_AB, SCHRITT + 1e-9), `${axtAusKette}`);
pruefe('aus: Rolle gleich zu Beginn der Erholung', rolltNach('axt', 0));
pruefe('aus: keine Finte, auch nicht mit der Klinge', !fintetBei('klinge', 0.1));

schalteGewicht({ ...aus, abbruch: true });
const axtAn = ketteAb('axt'), klingeAn = ketteAb('klinge');
pruefe('(a) Axt kettet erst bei 53 % der Erholung', nah(axtAn, WAFFEN.axt.leicht[0].erholung * 0.53, SCHRITT + 1e-9), `${axtAn}`);
pruefe('(a) Klinge kettet wie bisher', nah(klingeAn, WAFFEN.klinge.leicht[0].erholung * KOMBO_AB, SCHRITT + 1e-9), `${klingeAn}`);
const brems = schwung(waffenkoerper('axt')).bremszeit;
pruefe('(a) Rolle der Axt nicht vor der Bremszeit', !rolltNach('axt', brems * 0.9) && rolltNach('axt', brems * 1.01), `${brems.toFixed(3)} s`);
pruefe('(a) Bremszeit der Axt 80–110 ms', brems > 0.08 && brems < 0.11, `${brems}`);
const spalt = waffenwerk({ waffe: 'axt' }).schwer;
pruefe('(a) Spalthieb bremst nach Wucht länger', nah(spalt.rolleAb ?? 0, brems * schlagWucht(spalt, WAFFEN.axt.leicht[0]), 1e-12) && (spalt.rolleAb ?? 0) > brems);
pruefe('(a) Gegner unberührt', WOLF.schlag.abbruchAb === undefined && abbruchAnteil(WOLF.schlag) === KOMBO_AB);
{
  const t = WAFFEN.axt.leicht[0], m = { scheitel: 0.5, durchzug: 16 / 24, dauer: 34 / 24, einstieg: 5 / 24, kettenpose: 21 / 24 };
  const sek = hiebClipzeit('erholung', t.erholung * 0.53, t, m, false, abbruchAnteil(waffenwerk({ waffe: 'axt' }).leicht[0]));
  pruefe('(a) die Figur steht am Abbruchpunkt in der Kettenpose', nah(sek, m.kettenpose, 1e-9), `${sek}`);
}

schalteGewicht({ ...aus, ausdauer: true });
{
  const { s } = platz('axt');
  const vor = s.ausdauer.wert;
  setzeSchlagAn(s, waffenwerk(s).leicht[0]);
  pruefe('(b) Axthieb kostet 36', nah(vor - s.ausdauer.wert, 36, 1e-9), `${vor - s.ausdauer.wert}`);
  pruefe('(b) Klinge unverändert', waffenwerk({ waffe: 'klinge' }).leicht[0].kosten === WAFFEN.klinge.leicht[0].kosten);
}

schalteGewicht({ ...aus, finte: true });
pruefe('(c) Klinge rollt bis zur Hälfte des Vorlaufs', fintetBei('klinge', 0.25) && fintetBei('klinge', 0.5));
pruefe('(c) Klinge nach der Hälfte nicht mehr', !fintetBei('klinge', 0.6));
pruefe('(c) Axt und Saufeder finten nie', !fintetBei('axt', 0.1) && !fintetBei('speer', 0.1));
pruefe('(c) Messer fintet nie', (() => { const { s } = platz('klinge', 'kriegsmesser'); setzeSchlagAn(s, waffenwerk(s).leicht[0]); s.zeit = 0.01; return !kannRollen(s); })());

/** Schwerer Messerhieb, der Wolf beisst im Anteil `anteil` des Vorlaufs bzw. im Aktiven — zuckt die Spielerin? */
function zucktMesser(phase: 'vorlauf' | 'aktiv', anteil: number): boolean {
  const s = neuerKaempfer('s', SPIELERIN, 0, 0, 0);
  ruesteAus(s, 'klinge'); s.messwaffe = 'kriegsmesser';
  const sch = waffenwerk(s).schwer;
  setzeSchlagAn(s, sch);
  s.phase = phase; s.zeit = anteil * (phase === 'vorlauf' ? sch.vorlauf : sch.aktiv);
  const g = neuerKaempfer('g', WOLF, 0, -1.2, blickAuf(0, -1.2, 0, 0));
  setzeSchlagAn(g); g.phase = 'aktiv'; g.zeit = 0;
  loeseTreffer(g, [s]);
  return (s.phase as string) === 'zucken';
}
pruefe('(d) aus: der schwere Messerhieb zuckt auch im Aktiven', zucktMesser('aktiv', 0.5));
schalteGewicht({ ...aus, ruestung: true });
pruefe('(d) an: im Vorlauf zuckt er noch', zucktMesser('vorlauf', 0.9));
pruefe('(d) an: ab dem Scheitel trägt er durch', !zucktMesser('aktiv', 0.1));
pruefe('(d) Axt bleibt im ganzen Vorlauf standfest', waffenwerk({ waffe: 'axt' }).leicht[0].standfestAb === undefined && !!WAFFEN.axt.leicht[0].standfest);

schalteGewicht(aus);
pruefe('zurückgeschaltet: wieder WAFFEN selbst', ARTEN.every(a => waffenwerk({ waffe: a }) === WAFFEN[a]));

console.log(`\nKampfgewicht (D570) — Abbruch Axt ${(axtAn / WAFFEN.axt.leicht[0].erholung * 100).toFixed(0)} % der Erholung, Bremszeit ${(brems * 1000).toFixed(0)} ms`);
console.log(`${bestanden} bestanden, ${gefallen} fehlgeschlagen`);
if (gefallen) process.exit(1);
