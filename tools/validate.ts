import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { PALETTE } from '../src/world/palette.js';
import { baueRevierwelt, masseAus } from '../src/spiel/reviere.js';
import { join } from 'node:path';
import { SAETZE } from '../src/spiel/saetze.js';
import { ERLOESEN } from '../src/spiel/erloesung.js';
import { LOHN } from '../src/spiel/regentenlohn.js';
import { pruefeSatzliste } from './satzliste.js';
import { Reihengarten } from '../src/data/reihengarten.js';
import { Hausrand, Hausvorlage, Laubgruppen1018, Laubinseln1018, Reihenlicht, Vorlagerand } from '../src/data/schema.js';
import { Anatomie, Reihenende, Hausblatt, FigurenwahlDaten, KampfflussDaten, KampfprobeDaten, AktionsblickDaten, BlickDaten, HausfussDaten, HauszugangDaten, KamerafahrtDaten, Clipmarken, Haltestellen, Strassenpunkte, GegnersinnDaten } from '../src/data/schema.js';
import { Bewohner, Gespraech, Koerpergroessen, LebendigDaten } from '../src/data/schema.js';
import { Heftnotizen, Kartenzeichnung } from '../src/data/schema.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { pruefeBewohner, pruefeGespraech, pruefeWanderfigur, type Bestand } from '../src/bewohner/pruefung.js';
import { Tierbiegung, AufgabeDaten, Bewegung, Physik, Wildboden, Wildwuchsplan, Wildbachplan, Wetterdaten, Regenbilddaten, Gewicht, Figurlaufzeit, Figurgegner, Kampfton, Belohnungen, Oekonomie, Techniken, Sammelstellen, Waffenbaukasten, Waffenfamilienplan, Wirken, Geraetewerte, Geraete, BELOHNUNGS_KATEGORIEN, Kreatur, Move, Regent, Kleintiere, Tiergang, Fussspuren, Verhaertete, Gegenstand, Fragment, Ort, Auftrag, Region, Wanderfigur, Enden, Stueck, Strecke, LernbogenDaten, LEKTIONEN, WaffenDaten, GegnerDaten, Regentenkampf, ReinigenDaten, TrinkenDaten, Fassade, Massstab, Hofbauten, Hofbaukasten, Einstellungen, QUALITAETSSTUFEN, Belegung, Revierkarte, Dorfheute,
         effektivitaet, schadensfaktor, ELEMENTE } from '../src/data/schema.js';

let ok = 0, fehler = 0;

/** Ein Ordner gegen ein Schema. Gibt die geparsten Objekte zurueck. */
function pruefe<T>(ordner: string, schema: { safeParse: (x: unknown) => any }, je?: (datei: string) => typeof schema | undefined): T[] {
  const raus: T[] = [];
  for (const f of readdirSync(ordner).filter(f => f.endsWith('.json')).sort()) {
    const raw = JSON.parse(readFileSync(join(ordner, f), 'utf8'));
    const eigen = je ? je(f) : schema;
    if (!eigen) { console.log(`  ✗ ${f}: kein Schema für diesen Dateinamen`); fehler++; continue; }
    const r = eigen.safeParse(raw);
    if (r.success) { console.log(`  ✓ ${f}`); ok++; raus.push(r.data); }
    else {
      console.log(`  ✗ ${f}`);
      r.error.issues.forEach((i: any) => console.log(`      ${i.path.join('.')}: ${i.message}`));
      fehler++;
    }
  }
  return raus;
}

const pruefeStill = (ordner: string): { id: string }[] => readdirSync(ordner).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(join(ordner, f), 'utf8')));

console.log('Moves:');
const moves = pruefe<{ id: string }>('content/moves', Move);
console.log('\nKreaturen:');
const kreaturen = pruefe<any>('content/creatures', Kreatur);
console.log('\nRegenten:');
const regenten = pruefe<any>('content/regenten', Regent);
console.log('\nGegenstände:');
const gegenstaende = pruefe<any>('content/gegenstaende', Gegenstand);
console.log('\nFragmente:');
const fragmente = pruefe<any>('content/fragmente', Fragment);
{
  const r = Heftnotizen.safeParse(JSON.parse(readFileSync('content/heftnotizen.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/heftnotizen.json', JSON.stringify(r.error.issues)); fehler++; }
  else ok++;
}
console.log('\nOrte:');
const orte = pruefe<any>('content/orte', Ort);
// Neben den Reihenenden liegen Bewuchs, Licht und Rand in eigenen Dateien. Das Schema folgt dem Dateinamen, Unbekanntes ist ein Fehler.
const REIHENENDE = JSON.parse(readFileSync('content/hausblaetter/zuschnitte/siedlung-1018.json', 'utf8'));
const alsEfeu = { safeParse: (x: unknown) => Reihenende.safeParse({ ...REIHENENDE, efeu: x }) };
const ZUSCHNITTE: Record<string, { safeParse: (x: unknown) => any }> = {
  siedlung: Reihenende, bewuchs: alsEfeu, kernlaub: alsEfeu, trauflaub: alsEfeu, efeudach: Laubgruppen1018, laubgruppen: Laubgruppen1018, trieblage: Laubgruppen1018,
  laubinseln: Laubinseln1018, reihengarten: Reihengarten, reihenlicht: Reihenlicht, vorlage: Hausvorlage, hausrand: Hausrand, vorlagerand: Vorlagerand,
};
pruefe('content/hausblaetter/zuschnitte', Reihenende, f => ZUSCHNITTE[f.split('-')[0]!]);
const hausnamen = new Set<string>(), hausorte = new Set<string>();
for (const { spiel } of pruefe<Hausblatt>('content/hausblaetter', Hausblatt)) {
  const ort = spiel.region + '/' + spiel.gebaeude;
  if (hausnamen.has(spiel.name) || hausorte.has(ort) ||
      !orte.some(o => o.id === spiel.ort && o.region === spiel.region && o.innen)) {
    console.log('  ✗ Hausblatt doppelt oder ohne Innenraum am Ort', spiel.name, ort);
    fehler++;
  }
  hausnamen.add(spiel.name);
  hausorte.add(ort);
}
console.log('\nFassaden:');
pruefe<any>('content/fassaden', Fassade);
{
  const r = FigurenwahlDaten.safeParse(JSON.parse(readFileSync('content/figurenwahl.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/figurenwahl.json', JSON.stringify(r.error.issues)); fehler++; }
  else ok++;
}
{
  const r = Haltestellen.safeParse(JSON.parse(readFileSync('content/haltestellen.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/haltestellen.json', JSON.stringify(r.error.issues)); fehler++; }
  else ok++;
}
{
  const r = Strassenpunkte.safeParse(JSON.parse(readFileSync('content/strassenpunkte.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/strassenpunkte.json', JSON.stringify(r.error.issues)); fehler++; }
  else ok++;
}
{
  const h = Hofbauten.safeParse(JSON.parse(readFileSync('content/hofbauten.json', 'utf8')));
  if (!h.success) { console.log('  ✗ content/hofbauten.json', JSON.stringify(h.error.issues)); fehler++; }
  else for (const b of h.data.hofbauten) {
    if (!existsSync(`public/bauten/${b.modell}.glb`)) { console.log(`  ✗ hofbauten: public/bauten/${b.modell}.glb fehlt`); fehler++; }
    else ok++;
  }
  const dorf = Dorfheute.safeParse(JSON.parse(readFileSync('content/dorfheute.json', 'utf8')));
  if (!dorf.success) { console.log('  ✗ content/dorfheute.json', JSON.stringify(dorf.error.issues)); fehler++; }
  else ok++;
  const r = Massstab.safeParse(JSON.parse(readFileSync('content/massstab.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/massstab.json', JSON.stringify(r.error.issues)); fehler++; }
  else ok++;
}
{
  // D360: Hof-Baukasten. Eine Zahl ohne annahme muss auf die Bauwelt-Notiz oder eine Ledger-Zeile zeigen.
  const r = Hofbaukasten.safeParse(JSON.parse(readFileSync('content/hofbaukasten.json', 'utf8')));
  if (!r.success) { console.log('  ✗ content/hofbaukasten.json', JSON.stringify(r.error.issues)); fehler++; }
  else {
    const eintraege: [string, { quelle: string; annahme: boolean }][] = [
      ...Object.entries(r.data.masse), ...Object.entries(r.data.farben),
      ...r.data.verfall.flatMap(s => Object.entries(s).filter(([, w]) => typeof w === 'object') as [string, any][])
        .map(([k, w]) => [`verfall.${k}`, w] as [string, any]),
    ];
    const ohne = eintraege.filter(([, w]) => !w.annahme && !/Bauwelt|Ledger D\d+/.test(w.quelle));
    ohne.forEach(([k]) => console.log(`  ✗ hofbaukasten ${k}: kein Beleg und nicht als annahme gekennzeichnet`));
    if (ohne.length) fehler++; else { console.log(`  ✓ hofbaukasten.json (${eintraege.filter(([, w]) => w.annahme).length} Annahmen)`); ok++; }
  }
}
console.log('\nAufträge:');
const auftraege = pruefe<any>('content/auftraege', Auftrag);
console.log('\nRegionen:');
const regionen = pruefe<any>('content/regions', Region);
console.log('\nWanderfiguren:');
const wanderfiguren = pruefe<any>('content/wanderfiguren', Wanderfigur);
console.log('\nGespräche und Bewohner:');
{
  const gespraeche = pruefe<Gespraech>('content/gespraeche', Gespraech), bewohner = pruefe<Bewohner>('content/bewohner', Bewohner);
  const ids = (l: { id: string }[]) => new Set(l.map(x => x.id));
  // Das Stück liegt hinter einem Schalter, seine Kennungen gelten hier mit (D809).
  const st = Stueck.parse(JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8')));
  const bestand: Bestand = {
    begegnungen: new Set([st.wolf.id]),
    lager: new Set([...readFileSync('src/main.tsx', 'utf8').match(/const WEGELAGER[\s\S]*?\n\];/)![0].matchAll(/id: '([^']+)'/g)].map(m => m[1])), trinkende: new Set(st.eimer?.trinken.map(t => t.wer)),
    orte: new Map(orte.map(o => [o.id, o])), auftraege: ids([...pruefeStill('content/auftraege'), st.auftrag]), fragmente: ids([...fragmente, ...st.fragmente]),
    regenten: ids(regenten), gegenstaende: ids(gegenstaende), gespraeche: new Map(gespraeche.map(g => [g.id, g])),
    merkerVon: id => {
      const w = wanderfiguren.find(y => `wanderfigur-${y.id}` === id)?.gespraech;
      const g = gespraeche.find(x => x.id === (w ?? bewohner.find(y => y.id === id)?.gespraech));
      return g && new Set(Object.keys(g.merker));
    },
  };
  const maengel = [...gespraeche.flatMap(g => pruefeGespraech(g, bestand)), ...bewohner.flatMap(b => pruefeBewohner(b, bestand)),
    ...wanderfiguren.flatMap(f => pruefeWanderfigur(f, bestand))];
  for (const m of maengel) { console.log(`  ✗ ${m}`); fehler++; }
  for (const g of gespraeche) for (const [art, liste] of Object.entries(g.bezuege)) for (const [name, id] of Object.entries(liste)) {
    if (id === null) console.log(`  · ${g.id}: ${art}.${name} noch nicht geliefert, der Zweig schläft`);
  }
}
console.log('\nWaffen:');
const waffen = pruefe<any>('content/waffen', WaffenDaten);
{
  // Die Datei heisst wie ihre Waffe — `echtzeit.ts` importiert sie über den Namen.
  for (const f of readdirSync('content/waffen').filter(f => f.endsWith('.json'))) {
    const id = JSON.parse(readFileSync(join('content/waffen', f), 'utf8')).id;
    if (`${id}.json` !== f) { console.log(`  ✗ ${f} trägt id '${id}'`); fehler++; }
  }
  // `istSchwer` erkennt den schweren Schlag am Namen: Ein Name, der zweimal vorkommt, entlädt den
  // Funken aus dem falschen Schlag oder nie.
  const namen = waffen.flatMap((w: any) => [...w.leicht, w.schwer, w.lauf].map((s: any) => s.name));
  const doppelt = namen.filter((n: string, i: number) => namen.indexOf(n) !== i);
  if (doppelt.length) { console.log(`  ✗ Schlagnamen doppelt: ${[...new Set(doppelt)].join(', ')}`); fehler++; }
  else console.log(`  ✓ ${namen.length} Schlagnamen eindeutig`);
}
console.log('\nGegner:');
const gegnerDaten = pruefe<any>('content/gegner', GegnerDaten);
console.log('\nRegenten im Echtzeitkampf (D905):');
{
  // Jeder Regent hat genau einen Satz, jeder Schlag darin steht auch bei seinen Moves, und je Phase gibt es eine Pause.
  const saetze = pruefe<Regentenkampf>('content/regentenkampf', Regentenkampf);
  for (const r of regenten) if (!saetze.some(k => k.id === r.id)) { console.log(`  ✗ Regent '${r.id}' ohne content/regentenkampf/${r.id}.json`); fehler++; }
  for (const k of saetze) {
    const r = regenten.find((x: any) => x.id === k.id);
    if (!r) { console.log(`  ✗ regentenkampf/${k.id}: den Regenten gibt es nicht`); fehler++; continue; }
    const fremd = k.schlaege.filter(s => !r.moves.includes(s.move)).map(s => s.move);
    if (fremd.length) { console.log(`  ✗ regentenkampf/${k.id}: ${fremd.join(', ')} steht nicht bei den moves`); fehler++; }
    if (k.pausen.length !== r.phasen.length) { console.log(`  ✗ regentenkampf/${k.id}: ${k.pausen.length} Pausen, ${r.phasen.length} Phasen`); fehler++; }
    if (new Set(k.schlaege.map(s => s.move)).size !== k.schlaege.length) { console.log(`  ✗ regentenkampf/${k.id}: ein Schlag steht doppelt`); fehler++; }
  }
}
console.log('\nStrecken:');
const strecken = pruefe<any>('content/strecken', Strecke);
// Wie bei den Waffen: Dateiname = id, `echtzeit.ts` importiert über den Namen.
for (const f of readdirSync('content/gegner').filter(f => f.endsWith('.json'))) {
  const id = JSON.parse(readFileSync(join('content/gegner', f), 'utf8')).id;
  if (`${id}.json` !== f) { console.log(`  ✗ ${f} trägt id '${id}'`); fehler++; }
}

console.log('\nReinigen (D376):');
{
  const t = TrinkenDaten.safeParse(JSON.parse(readFileSync('content/trinken.json', 'utf8')));
  if (t.success) { console.log('  ✓ trinken.json'); ok++; }
  else { console.log(`  ✗ trinken.json: ${t.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++; }
  const r = ReinigenDaten.safeParse(JSON.parse(readFileSync('content/reinigen.json', 'utf8')));
  if (r.success) { console.log('  ✓ reinigen.json'); ok++; }
  else { console.log(`  ✗ reinigen.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++; }
  // D389: Jedes Tier trägt seine eigene Reinigungsdauer, kein Mensch eine (ausser freiwillig befallen,
  // D385); die Griffzahl `ceil(dauer / halten)` bleibt im bestätigten Band (D379).
  if (r.success) {
    const band = r.data.griffe;
    let gut = 0;
    for (const f of readdirSync('content/gegner').filter(f => f.endsWith('.json'))) {
      const g = GegnerDaten.safeParse(JSON.parse(readFileSync(join('content/gegner', f), 'utf8')));
      if (!g.success) continue;
      const tier = !!g.data.elemente?.length && !g.data.mensch;
      if (tier && !g.data.reinigen) { console.log(`  ✗ ${f}: Tier ohne \`reinigen\` (D389)`); fehler++; continue; }
      if (!g.data.reinigen) continue;
      const griffe = Math.ceil(g.data.reinigen.dauer / (g.data.reinigen.halten ?? r.data.halten) - 1e-9);
      if (griffe < band.min || griffe > band.max) {
        console.log(`  ✗ ${f}: ${griffe} Griffe, erlaubt ${band.min}–${band.max} (reinigen.json griffe)`); fehler++;
      } else gut++;
    }
    console.log(`  ✓ ${gut} Gegner mit eigener Reinigungsdauer, Griffzahl ${band.min}–${band.max}`); ok++;
  }
}

console.log('\nAufgabe (D426):');
{
  const r = AufgabeDaten.safeParse(JSON.parse(readFileSync('content/aufgabe.json', 'utf8')));
  if (r.success) { console.log('  ✓ aufgabe.json'); ok++; }
  else { console.log(`  ✗ aufgabe.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++; }
}

console.log('\nEinstellungen (D394):');
{
  // Das Schema prüft Eindeutigkeit, Standard und Stufenwerte im Wertebereich. Hier zusätzlich: Eine
  // Grafik-Einstellung mit Stufenwerten nennt alle vier Stufen — sonst bliebe beim Wechsel der
  // Qualitätsstufe ein Wert der alten Stufe stehen.
  const r = Einstellungen.safeParse(JSON.parse(readFileSync('content/einstellungen.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ einstellungen.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    let luecken = 0;
    for (const e of r.data.einstellungen) {
      const fehlt = e.stufen ? QUALITAETSSTUFEN.filter(s => !(s in e.stufen!)) : [];
      if (fehlt.length) { console.log(`  ✗ ${e.id}: Stufenwert fehlt für ${fehlt.join(', ')}`); fehler++; luecken++; }
    }
    if (!luecken) { console.log(`  ✓ einstellungen.json: ${r.data.einstellungen.length} Einstellungen, Stufenwerte vollständig`); ok++; }
  }
}

console.log('\nBelegung (D415):');
{
  // Das Schema prüft ids, Sperrliste und die Verweise in `geteilt`. Hier zusätzlich: Die Automatik der
  // Einstellungen hat Zielbildzeiten für alle vier Stufen, und keine ungeduldete Kollision steht in der
  // Standardbelegung (die Kontextregel steht in `src/spieler/eingabe.ts`, getestet in `tests/eingabe.test.ts`).
  const r = Belegung.safeParse(JSON.parse(readFileSync('content/belegung.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ belegung.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    const { kollisionen, standardKarte } = await import('../src/spieler/eingabe.js');
    const offen = kollisionen(standardKarte()).filter(k => !k.geduldet);
    if (offen.length) { for (const k of offen) console.log(`  ✗ belegung.json: ${k.taste} doppelt (${k.aktionen.join(' / ')}) in ${k.zustaende.join(', ')}`); fehler += offen.length; }
    else { console.log(`  ✓ belegung.json: ${r.data.aktionen.length} Aktionen, ${r.data.geteilt.length} geduldete Überschneidungen, keine Kollision`); ok++; }
  }
  const e = Einstellungen.safeParse(JSON.parse(readFileSync('content/einstellungen.json', 'utf8')));
  const z = e.success ? e.data.automatik?.zielBildzeitMs : undefined;
  const fehltZiel = z ? QUALITAETSSTUFEN.filter(s => !(s in z)) : ['automatik fehlt'];
  if (fehltZiel.length) { console.log(`  ✗ einstellungen.json automatik: Zielbildzeit fehlt für ${fehltZiel.join(', ')}`); fehler++; }
  else { console.log('  ✓ einstellungen.json automatik: Zielbildzeiten für alle vier Stufen'); ok++; }
}

{
  const bild = Regenbilddaten.safeParse(JSON.parse(readFileSync('content/regenbild.json', 'utf8')));
  if (!bild.success) { console.log('  ✗ regenbild.json', bild.error.issues); fehler++; }
  else console.log('  ✓ regenbild.json');
  const r = Wetterdaten.safeParse(JSON.parse(readFileSync('content/wetter.json', 'utf8')));
  if (!r.success) { console.log('  ✗ wetter.json', r.error.issues); fehler++; }
  else console.log('  ✓ wetter.json');
}

{
  const r = Physik.safeParse(JSON.parse(readFileSync('content/physik.json', 'utf8')));
  if (!r.success) { console.log('  ✗ physik.json', r.error.issues); fehler++; }
  else console.log('  ✓ physik.json');
  for(const id of ['oental','fahlmoos','aschefeld']) {
    const datei='content/wildboden-'+id+'.json';
    const karte=Wildboden.safeParse(JSON.parse(readFileSync(datei,'utf8')));
    if(!karte.success) { console.log('  ✗ '+datei, JSON.stringify(karte.error.issues)); fehler++; }
  }
  const wild = Wildwuchsplan.safeParse(JSON.parse(readFileSync('content/wildwuchs.json', 'utf8')));
  if (!wild.success) { console.log('  ✗ content/wildwuchs.json', JSON.stringify(wild.error.issues)); fehler++; }
  const bach = Wildbachplan.safeParse(JSON.parse(readFileSync('content/wildbach.json', 'utf8')));
  if (!bach.success) { console.log('  ✗ wildbach.json', bach.error.issues); fehler++; }
  else console.log('  ✓ wildbach.json');
}

console.log('\nBewegung (D412):');
{
  // Das Schema prüft Grenzen, Reihenfolge der Schwellen und dass das leichteste Tragtier den Reiter
  // bei seinem Traglastanteil trägt (D398). Hier zusätzlich die Querverweise: Der Anzug der Kälteuhr
  // ist ein Gegenstand, der Auftrag des Tragtiers gibt es.
  const r = Bewegung.safeParse(JSON.parse(readFileSync('content/bewegung.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ bewegung.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    const b = r.data;
    const fehlt: string[] = [];
    if (!existsSync(join('content/gegenstaende', `${b.kaelte.anzug}.json`))) fehlt.push(`kaelte.anzug '${b.kaelte.anzug}' ist kein Gegenstand`);
    if (!existsSync(join('content/auftraege', `${b.tragtier.auftrag}.json`))) fehlt.push(`tragtier.auftrag '${b.tragtier.auftrag}' fehlt`);
    if (fehlt.length) { for (const f of fehlt) console.log(`  ✗ bewegung.json: ${f}`); fehler += fehlt.length; }
    else {
      console.log(`  ✓ bewegung.json: Rennen ${b.laufen.rennen.standard} m/s, Kimodo ${b.laufen.rennen.kimodo} m/s (Probe ${b.laufen.rennenProbe.join(' / ')}), Reiten ${b.reiten.gehen} / ${b.reiten.rennen}, Klettern ${b.klettern.tempo}, Fall ${b.fall.schadlosBis}–${b.fall.toedlichAb} m; Tauchen und Tragtier Entwurf`);
      ok++;
    }
  }
}

console.log('\nClipmarken (D456, nur Darstellung):');
{
  const r = Clipmarken.safeParse(JSON.parse(readFileSync('content/clipmarken.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ clipmarken.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    console.log(`  ✓ clipmarken.json: ${Object.keys(r.data.clips).length} Clips, ${Object.keys(r.data.hut).length} Huten, ${r.data.bildrate} Bilder/s`);
  }
}

console.log('\nLaufzeit der Bewegung (D457, nur Darstellung):');
{
  const r = Anatomie.safeParse(JSON.parse(readFileSync('content/anatomie.json', 'utf8')));
  if (!r.success) {
    console.log('  ✗ anatomie.json', r.error.issues); fehler++;
  } else {
    console.log('  ✓ anatomie.json: Gelenke, Mitbewegung und Referenzlagen'); ok++;
  }
}
{
  const r = Figurlaufzeit.safeParse(JSON.parse(readFileSync('content/figurlaufzeit.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ figurlaufzeit.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    const u = r.data.uebergang;
    console.log(`  ✓ figurlaufzeit.json: ${Object.keys(u).length} Übergangsarten, ${Math.min(...Object.values(u)) * 1000}–${Math.max(...Object.values(u)) * 1000} ms`);
  }
}

{
  const r = Koerpergroessen.safeParse(JSON.parse(readFileSync('content/koerpergroessen.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ koerpergroessen.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    console.log(`  ✓ koerpergroessen.json: ${Object.entries(r.data.groessen).map(([n, g]) => `${n} ${g.groesse} m`).join(', ')}`); ok++;
  }
}

{
  const r = LebendigDaten.safeParse(JSON.parse(readFileSync('content/lebendig.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ lebendig.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else console.log(`  ✓ lebendig.json: ${Object.keys(r.data.bewohner).length} Bewohner, ${Object.keys(r.data.schnitte).length} Abschnitte`);
}

console.log('\nKörpersprache der Gegner (D458, nur Darstellung):');
{
  const r = Figurgegner.safeParse(JSON.parse(readFileSync('content/figurgegner.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ figurgegner.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    // Jeder Gegner mit Bauplan hat ein Ansageprofil — sonst stünde er im Vorlauf nur da.
    const profile = Object.keys(r.data.ansage.profile);
    const ohne = readdirSync('content/gegner').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(id => !profile.includes(id));
    if (ohne.length) { console.log(`  ✗ figurgegner.json: kein Ansageprofil für ${ohne.join(', ')}`); fehler++; }
    else console.log(`  ✓ figurgegner.json: ${profile.length} Ansageprofile, Vierbeiner, Taumeln, Schütteln, Abgang, Sturz`);
  }
}

{
  const f = HausfussDaten.safeParse(JSON.parse(readFileSync('content/hausfuss.json', 'utf8')));
  if (f.success) { console.log('  ✓ hausfuss.json'); ok++; }
  else { console.log('  ✗ hausfuss.json', f.error.issues); fehler++; }
  const r = HauszugangDaten.safeParse(JSON.parse(readFileSync('content/hauszugang.json', 'utf8')));
  if (r.success) { console.log('  ✓ hauszugang.json'); ok++; }
  else { console.log('  ✗ hauszugang.json', r.error.issues); fehler++; }
}

{
  const r = KamerafahrtDaten.safeParse(JSON.parse(readFileSync('content/kamerafrei.json', 'utf8')));
  if (r.success) { console.log('  ✓ kamerafrei.json'); ok++; }
  else { console.log('  ✗ kamerafrei.json', r.error.issues); fehler++; }
}

{
  const r = BlickDaten.safeParse(JSON.parse(readFileSync('content/blick.json', 'utf8')));
  if (r.success) { console.log('  ✓ blick.json'); ok++; }
  else { console.log('  ✗ blick.json', r.error.issues); fehler++; }
}

{
  const r = AktionsblickDaten.safeParse(JSON.parse(readFileSync('content/aktionsblick.json', 'utf8')));
  if (r.success) { console.log('  ✓ aktionsblick.json'); ok++; }
  else { console.log('  ✗ aktionsblick.json', r.error.issues); fehler++; }
}

{
  const r = GegnersinnDaten.safeParse(JSON.parse(readFileSync('content/gegnersinn.json', 'utf8')));
  if (r.success) { console.log('  ✓ gegnersinn.json'); ok++; }
  else { console.log('  ✗ gegnersinn.json', r.error.issues); fehler++; }
}

{
  const r = KampfflussDaten.safeParse(JSON.parse(readFileSync('content/kampffluss.json', 'utf8')));
  if (r.success) { console.log('  ✓ kampffluss.json'); ok++; }
  else { console.log('  ✗ kampffluss.json', r.error.issues); fehler++; }
}

{
  const r = KampfprobeDaten.safeParse(JSON.parse(readFileSync('content/kampfprobe.json', 'utf8')));
  if (r.success) { console.log('  ✓ kampfprobe.json'); ok++; }
  else { console.log('  ✗ kampfprobe.json', r.error.issues); fehler++; }
}

console.log('\nGewicht (D420, nur Darstellung):');
{
  // Schema: Grenzen und Reihenfolge der Schwellen. Hier die Querverweise: jede Waffe ist eine Waffenfamilie, jede
  // Baukasten-Familie gibt es in waffenteile.json, jedes Ziel ist ein Gegner, die Tonreferenz ist eine der Waffen.
  const r = Gewicht.safeParse(JSON.parse(readFileSync('content/gewicht.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ gewicht.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    const g = r.data, fehlt: string[] = [];
    const familien = (JSON.parse(readFileSync('content/waffenfamilien.json', 'utf8')).familien as { id: string }[]).map(f => f.id);
    const teile = JSON.parse(readFileSync('content/waffenteile.json', 'utf8')).familien as Record<string, unknown>;
    for (const [id, w] of Object.entries(g.waffen)) {
      if (!familien.includes(id)) fehlt.push(`waffen.${id} ist keine Waffenfamilie`);
      if ('baukasten' in w && !(w.baukasten in teile)) fehlt.push(`waffen.${id}.baukasten '${w.baukasten}' fehlt in waffenteile.json`);
    }
    for (const id of Object.keys(g.ziele.je)) if (!existsSync(join('content/gegner', `${id}.json`))) fehlt.push(`ziele.${id} ist kein Gegner`);
    if (!(g.ton.referenz in g.waffen)) fehlt.push(`ton.referenz '${g.ton.referenz}' ist keine der Waffen`);
    if (fehlt.length) { for (const f of fehlt) console.log(`  ✗ gewicht.json: ${f}`); fehler += fehlt.length; }
    else {
      console.log(`  ✓ gewicht.json: ${Object.keys(g.waffen).length} Waffen, ${Object.keys(g.ziele.je).length} Ziele, Trefferstopp ${g.trefferstopp.min * 1000}–${g.trefferstopp.max * 1000} ms`);
      ok++;
    }
  }
}

console.log('\nKampfton (D427):');
{
  // Jede Datei liegt unter public/<ordner>/ und steht mit Namen in assets/HERKUNFT.md (ADR-0013); jede Oberfläche
  // gehört zu einem Gegner; jede Waffe, die einen Klang braucht, hat Masse in gewicht.json.
  const r = Kampfton.safeParse(JSON.parse(readFileSync('content/kampfton.json', 'utf8')));
  if (!r.success) {
    console.log(`  ✗ kampfton.json: ${r.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`); fehler++;
  } else {
    const k = r.data, fehlt: string[] = [];
    const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
    let dateien = 0;
    for (const [band, b] of Object.entries({ ...k.baender, ...k.untergrund })) for (const f of b.dateien) {
      dateien++;
      if (!existsSync(join('public', k.ordner, f))) fehlt.push(`${band}: public/${k.ordner}/${f} fehlt`);
      if (!herkunft.includes(f)) fehlt.push(`${band}: ${f} ohne Herkunft in assets/HERKUNFT.md`);
    }
    for (const id of Object.keys(k.oberflaechen.je)) if (!existsSync(join('content/gegner', `${id}.json`))) fehlt.push(`oberflaechen.${id} ist kein Gegner`);
    for (const o of new Set([k.oberflaechen.standard, k.oberflaechen.spielerin, k.oberflaechen.gedeckt, ...Object.values(k.oberflaechen.je)]))
      if (!(`treffer-${o}` in k.baender)) fehlt.push(`Oberfläche '${o}' hat kein Band treffer-${o}`);
    if (fehlt.length) { for (const f of fehlt) console.log(`  ✗ kampfton.json: ${f}`); fehler += fehlt.length; }
    else { console.log(`  ✓ kampfton.json: ${Object.keys(k.baender).length} Bänder, ${Object.keys(k.untergrund).length} Trittarten, ${dateien} Dateiverweise mit Herkunft`); ok++; }
  }
}

// Querverweise: jede referenzierte Move-ID muss es geben. Ohne diese Pruefung
// faellt ein Tippfehler erst im Kampf auf — und dort als leerer Move-Knopf.
console.log('\nQuerverweise:');
const bekannt = new Set(moves.map(m => m.id));
let tote = 0;
const melde = (wer: string, id: string) => {
  if (bekannt.has(id)) return;
  console.log(`  ✗ ${wer} verweist auf unbekannten Move '${id}'`);
  tote++;
};
for (const k of kreaturen) {
  k.grundMoves.forEach((m: string) => melde(k.id, m));
  k.stufen.forEach((s: any) => s.signaturMove && melde(k.id, s.signaturMove));
}
for (const r of regenten) r.moves.forEach((m: string) => melde(r.id, m));
console.log(tote === 0 ? `  ✓ alle ${bekannt.size} Moves aufgeloest` : `  ${tote} tote Verweise`);

// Ohne Beute im Spiel gibt es keine Gegenstaende — dann ist der Beutel Deko.
const mitBeute = gegenstaende.filter((g: any) => g.beuteChance > 0).length;
console.log(mitBeute > 0
  ? `  ✓ ${mitBeute} von ${gegenstaende.length} Gegenstaenden fallen als Beute an`
  : '  ✗ kein Gegenstand faellt als Beute an — der Beutel bliebe leer');
if (mitBeute === 0) fehler++;

// Zwei Fragmente am selben Ort findet man nie beide — der zweite Auslöser feuert nie.
let doppelt = 0;
for (let i = 0; i < fragmente.length; i++)
  for (let j = i + 1; j < fragmente.length; j++) {
    const a = fragmente[i].ort, b = fragmente[j].ort;
    // ~0,0002 Grad sind rund 20 m — knapp unter dem Fundradius.
    if (Math.abs(a[0] - b[0]) < 0.0002 && Math.abs(a[1] - b[1]) < 0.0002) {
      console.log(`  ✗ '${fragmente[i].id}' und '${fragmente[j].id}' liegen am selben Ort`);
      doppelt++;
    }
  }
console.log(doppelt === 0
  ? `  ✓ ${fragmente.length} Fragmente liegen einzeln`
  : `  ${doppelt} Ueberschneidungen`);
fehler += doppelt;
if (tote > 0) fehler += tote;

/**
 * Aufträge gegen die Welt prüfen.
 *
 * Ein Auftrag ist die einzige Inhaltsart, die auf **vier** andere zeigt: Geber,
 * Zielobjekt, Belohnung und Vorgänger. Jeder dieser Verweise ist ein Tippfehler
 * entfernt davon, einen Auftrag unerfüllbar zu machen — und unerfüllbar merkt man
 * erst, wenn jemand ihn angenommen hat und stundenlang nichts passiert.
 */
let auftragsfehler = 0;
const meldeA = (id: string, was: string) => {
  console.log(`  ✗ Auftrag '${id}': ${was}`);
  auftragsfehler++;
};
const bewohner = new Set(orte.filter((o: any) => o.art === 'bewohner').map((o: any) => o.id));
const gegenstandIds = new Set(gegenstaende.map((g: any) => g.id));
const kreaturIds = new Set(kreaturen.map((k: any) => k.id));
const fragmentIds = new Set(fragmente.map((f: any) => f.id));
{
  // D915: Was bei den Fundstücken liegt, ist bekannt, Einmaliges liegt nur einmal, und je Region stimmt die Summe mit der Ökonomie.
  const rechnung = JSON.parse(readFileSync('content/oekonomie.json', 'utf8')).regionen, schlecht: string[] = [];
  const mitFund = fragmente.filter((f: any) => f.fund);
  for (const f of mitFund) {
    const g = gegenstaende.find((x: any) => x.id === f.fund.gegenstand);
    if (!g) schlecht.push(`${f.id}: '${f.fund.gegenstand}' gibt es nicht`);
    else if (g.einmalig && (f.fund.menge > 1 || mitFund.some((x: any) => x !== f && x.fund.gegenstand === g.id))) schlecht.push(`${f.id}: '${g.id}' ist einmalig`);
  }
  for (const [region, r] of Object.entries<any>(rechnung)) for (const g of ['chitinspan', 'federstahl', 'eichsiegel', 'setzling', 'reinprobe']) {
    const summe = mitFund.filter((f: any) => f.region === region && f.fund.gegenstand === g).reduce((n: number, f: any) => n + f.fund.menge, 0);
    if (summe !== (r.einmalig[g] ?? 0)) schlecht.push(`${region}: ${summe} ${g} bei Fundstücken, die Ökonomie rechnet mit ${r.einmalig[g] ?? 0}`);
  }
  // D916: Jede Zeichnung gehört zu einem Blatt, das es gibt, und liegt samt Kreuz in ihrer Region.
  const blaetter = Kartenzeichnung.array().safeParse(JSON.parse(readFileSync('content/kartenzeichnungen.json', 'utf8')));
  if (!blaetter.success) schlecht.push(`kartenzeichnungen.json: ${blaetter.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  else for (const b of blaetter.data) {
    const g = gegenstaende.find((x: any) => x.id === b.gegenstand), r = regionen.find((x: any) => x.id === b.region);
    if (!['karte', 'schrift'].includes(g?.wirkung.form)) schlecht.push(`kartenzeichnungen.json: '${b.gegenstand}' ist weder Karte noch Schrift`);
    if (!r || [...b.linie, ...b.kreuz ? [b.kreuz] : []].some(([la, lo]) => la < r.bbox[0] || la > r.bbox[2] || lo < r.bbox[1] || lo > r.bbox[3])) schlecht.push(`kartenzeichnungen.json: '${b.gegenstand}' liegt nicht in '${b.region}'`);
  }
  for (const s of schlecht) console.log(`  ✗ Fund ${s}`);
  if (schlecht.length) fehler += schlecht.length;
  else console.log(`  ✓ ${mitFund.length} Funde bei Fundstücken, Summen wie in der Ökonomie`);
}
const regentIds = new Set(regenten.map((r: any) => r.id));
const auftragIds = new Set(auftraege.map((a: any) => a.id));

// Belohnungen und Ökonomie (D393): Jede Kategorie des Vertrags mit D392 löst sich in vorhandene
// Gegenstände der passenden Art auf; Unikate sind einmalig und liegen in genau einem Vorrat.
{
  const meldeB = (was: string) => { console.log(`  ✗ Belohnungen: ${was}`); auftragsfehler++; };
  const art = (id: string) => gegenstaende.find((g: any) => g.id === id)?.wirkung.art;
  const einmalig = (id: string) => gegenstaende.find((g: any) => g.id === id)?.einmalig === true;
  const b = Belohnungen.safeParse(JSON.parse(readFileSync('content/belohnungen.json', 'utf8')));
  if (!b.success) meldeB(b.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; '));
  else {
    for (const k of BELOHNUNGS_KATEGORIEN) if (!(k in b.data.mengen) && !(k in b.data.unikate)) meldeB(`Kategorie '${k}' fehlt`);
    for (const [k, liste] of Object.entries(b.data.mengen)) for (const e of liste!) {
      if (!gegenstandIds.has(e.gegenstand)) { meldeB(`${k}: '${e.gegenstand}' gibt es nicht`); continue; }
      if (einmalig(e.gegenstand)) meldeB(`${k}: '${e.gegenstand}' ist einmalig und keine Mengenware`);
      const stufe = /^aufwertung-(\d)$/.exec(k)?.[1];
      const g = gegenstaende.find((x: any) => x.id === e.gegenstand);
      if (stufe && !(g.wirkung.art === 'material' && g.wirkung.stufe === Number(stufe))) meldeB(`${k}: '${e.gegenstand}' ist kein Material der Stufe ${stufe}`);
      if (k === 'marke' && g.wirkung.art !== 'marke') meldeB(`marke: '${e.gegenstand}' stärkt die Marke nicht`);
    }
    const ARTEN: Record<string, string> = { werkzeug: 'werkzeug', waffe: 'waffe', ruestung: 'zeug', wissen: 'wissen', zugang: 'zugang' };
    const gesehen = new Set<string>();
    for (const [k, jeRegion] of Object.entries(b.data.unikate)) for (const [region, vorrat] of Object.entries(jeRegion!)) {
      if (!regionen.some((r: any) => r.id === region)) meldeB(`${k}: Region '${region}' gibt es nicht`);
      for (const id of vorrat) {
        if (!gegenstandIds.has(id)) { meldeB(`${k}: '${id}' gibt es nicht`); continue; }
        if (!einmalig(id)) meldeB(`${k}: '${id}' ist nicht einmalig`);
        if (ARTEN[k] && art(id) !== ARTEN[k]) meldeB(`${k}: '${id}' hat Art '${art(id)}', erwartet '${ARTEN[k]}'`);
        if (gesehen.has(id)) meldeB(`'${id}' liegt in zwei Vorräten — das wäre eine Kopier-Belohnung`);
        gesehen.add(id);
      }
    }
    for (const g of gegenstaende) if (g.gewicht === undefined) meldeB(`'${g.id}' hat kein Gewicht (D398)`);
    for (const g of gegenstaende) if (g.einmalig && !gesehen.has(g.id)) meldeB(`'${g.id}' ist einmalig, liegt aber in keinem Vorrat`);
    for (const sprosse of b.data.leiter) if (sprosse.unikat && !sprosse.kategorien.some(k => k in b.data.unikate))
      meldeB(`Sprosse '${sprosse.rang}' verspricht ein Unikat, nennt aber keine Unikat-Kategorie`);
  }
  const o = Oekonomie.safeParse(JSON.parse(readFileSync('content/oekonomie.json', 'utf8')));
  if (!o.success) meldeB(`oekonomie.json: ${o.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  else {
    const d = o.data;
    const kenne = (wo: string, ids: string[]) => { for (const id of ids) if (!gegenstandIds.has(id)) meldeB(`oekonomie.json ${wo}: '${id}' gibt es nicht`); };
    d.schmiede.forEach(s => kenne(`schmiede Stufe ${s.stufe}`, Object.keys(s.preis)));
    if (d.schmiede.some((s, i) => s.stufe !== i + 1)) meldeB('oekonomie.json schmiede: Stufen lückenlos ab 1');
    kenne('beute', [d.beute.tier.gegenstand, d.beute.mensch.gegenstand, d.beute.verhaerteter.gegenstand, d.beute.regent.gegenstand]);
    kenne('marke.ruhigesRevier', Object.keys(d.marke.ruhigesRevier));
    kenne('flasche', [...Object.keys(d.flasche.schlucke.preis), ...Object.keys(d.flasche.staerke.preis)]);
    for (const t of d.tausch) {
      if (!bewohner.has(t.bei)) meldeB(`oekonomie.json tausch: '${t.bei}' ist kein Bewohner-Ort`);
      kenne(`tausch bei ${t.bei}`, [...Object.keys(t.gibt), ...Object.keys(t.nimmt), ...(t.braucht ? [t.braucht] : [])]);
      if (t.einmal !== Object.keys(t.gibt).some(g => gegenstaende.find((x: any) => x.id === g)?.einmalig)) meldeB(`oekonomie.json tausch bei ${t.bei}: 'einmal' gehört genau zu einmaliger Ware`);
      if (t.braucht && art(t.braucht) !== 'wissen') meldeB(`oekonomie.json tausch: '${t.braucht}' ist kein Wissen`);
      if (t.nach && (!t.braucht || !existsSync(`content/auftraege/${t.nach}.json`))) meldeB(`oekonomie.json tausch: 'nach' ${t.nach} braucht einen Auftrag und ein 'braucht'`);
    }
    // D400: Brauen und Techniken.
    kenne('brauen.bossteil', [d.brauen.bossteil.getoetet, d.brauen.bossteil.gereinigt]);
    for (const sud of d.brauen.dauersude) {
      kenne(`brauen.${sud.id}`, [...Object.keys(sud.preis), ...sud.bossteile]);
      for (const id of [...Object.keys(sud.preis), ...sud.bossteile]) {
        const g = gegenstaende.find((x: any) => x.id === id);
        if (g && !(g.wirkung.art === 'zutat' && g.wirkung.fuer === 'dauersud')) meldeB(`brauen.${sud.id}: '${id}' ist keine Zutat für Dauersude`);
      }
      if (!sud.bossteile.every(t => t === d.brauen.bossteil.getoetet || t === d.brauen.bossteil.gereinigt)) meldeB(`brauen.${sud.id}: unbekanntes Bossteil`);
    }
    for (const bg of d.brauen.beigaben) {
      kenne('brauen.beigaben', [bg.gegenstand]);
      const g = gegenstaende.find((x: any) => x.id === bg.gegenstand);
      if (g && !(g.wirkung.art === 'zutat' && g.wirkung.fuer === 'beigabe')) meldeB(`brauen.beigaben: '${bg.gegenstand}' ist keine Beigabe`);
    }
    // D912: Fundwaffen — Gegenstand passt zur Waffe, Auftrag und Lage gibt es.
    for (const f of d.fundwaffen.waffen) {
      const g = gegenstaende.find((x: any) => x.id === f.gegenstand);
      if (!(g?.wirkung.art === 'waffe' && g.wirkung.waffe === f.waffe)) meldeB(`fundwaffen: '${f.gegenstand}' ist keine Fundwaffe '${f.waffe}'`);
      if (f.auftrag && !existsSync(`content/auftraege/${f.auftrag}.json`)) meldeB(`fundwaffen ${f.waffe}: Auftrag '${f.auftrag}' fehlt`);
      const bbox = f.region && existsSync(`content/regions/${f.region}.json`) && JSON.parse(readFileSync(`content/regions/${f.region}.json`, 'utf8')).bbox;
      if (f.ort && (!bbox || f.ort[0] < bbox[0] || f.ort[0] > bbox[2] || f.ort[1] < bbox[1] || f.ort[1] > bbox[3])) meldeB(`fundwaffen ${f.waffe}: liegt nicht in '${f.region}'`);
    }
    // D907: Sammelstellen — nur Beigaben, bekannte Regionen, Lage in der Region.
    const ss = Sammelstellen.safeParse(JSON.parse(readFileSync('content/sammelstellen.json', 'utf8')));
    if (!ss.success) meldeB(`sammelstellen.json: ${ss.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    else for (const s of ss.data.stellen) {
      if (s.einmalig ? !d.brauen.dauersude.some(x => s.gegenstand in x.preis) : !d.brauen.beigaben.some(b => b.gegenstand === s.gegenstand)) meldeB(`sammelstellen ${s.id}: '${s.gegenstand}' passt nicht`);
      const bbox = existsSync(`content/regions/${s.region}.json`) && JSON.parse(readFileSync(`content/regions/${s.region}.json`, 'utf8')).bbox;
      if (!bbox || s.ort[0] < bbox[0] || s.ort[0] > bbox[2] || s.ort[1] < bbox[1] || s.ort[1] > bbox[3]) meldeB(`sammelstellen ${s.id}: liegt nicht in '${s.region}'`);
    }
    // D403: Baukasten — Schema, Preise, Zeug-Grundstücke.
    const wb = Waffenbaukasten.safeParse(JSON.parse(readFileSync('content/waffenteile.json', 'utf8')));
    if (!wb.success) meldeB(`waffenteile.json: ${wb.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    else {
      for (const [fam, f] of Object.entries(wb.data.familien)) for (const t of [...f.kopf, ...f.schaft]) kenne(`waffenteile ${fam}/${t.id}`, Object.keys(t.preis));
      for (const m of wb.data.material) kenne(`waffenteile material ${m.id}`, Object.keys(m.preis));
      kenne('waffenteile zeug', wb.data.zeug.grundstuecke.map(g => g.gegenstand));
      for (const g of wb.data.gestalten) kenne(`waffenteile gestalten ${g.id}`, Object.keys(g.preis ?? {}));
    }
    if (d.baukasten) kenne('baukasten.umbau', Object.keys(d.baukasten.umbau));
    // D405: Waffenfamilien (Plan), Fernkampf-Entwurf, Wirken der Marke.
    const wf = Waffenfamilienplan.safeParse(JSON.parse(readFileSync('content/waffenfamilien.json', 'utf8')));
    if (!wf.success) meldeB(`waffenfamilien.json: ${wf.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    else {
      for (const fam of wf.data.familien.filter(x => x.status === 'bestand'))
        if (!existsSync(`content/waffen/${fam.id}.json`)) meldeB(`waffenfamilien.json: Bestandsfamilie '${fam.id}' hat keine Datei in content/waffen/`);
      const fernIds = new Set(wf.data.fernkampf.waffen.map(x => x.id));
      for (const g of wf.data.fernkampf.geschosse) {
        kenne(`waffenfamilien fernkampf ${g.id}`, Object.keys(g.preis));
        for (const w of g.fuer) if (!fernIds.has(w)) meldeB(`waffenfamilien.json: Geschoss '${g.id}' nennt die Fernwaffe '${w}', die es nicht gibt`);
      }
      const k1 = wf.data.familien.filter(x => x.kapitel === 1 && x.status !== 'zurueckgestellt').length;
      if (k1 < 4 || k1 > 6) meldeB(`waffenfamilien.json: ${k1} Familien in Kapitel 1, vorgesehen sind etwa fünf (D404)`);
    }
    // D410: Geräte — Betriebsstoff gibt es als Gegenstand, Nahbereich, je Element eines.
    const gw = Geraetewerte.safeParse(JSON.parse(readFileSync('content/geraetewerte.json', 'utf8')));
    if (!gw.success) meldeB(`geraetewerte.json: ${gw.error.message}`);
    const ge = Geraete.safeParse(JSON.parse(readFileSync('content/geraete.json', 'utf8')));
    if (!ge.success) meldeB(`geraete.json: ${ge.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    else for (const g of ge.data.filter(x => x.status !== 'geparkt')) {
      kenne(`geraete ${g.id}`, [g.betriebsstoff.gegenstand]);
      const stoff = gegenstaende.find((x: any) => x.id === g.betriebsstoff.gegenstand);
      if (stoff && stoff.traglast === undefined) meldeB(`geraete.json: Betriebsstoff '${stoff.id}' von '${g.id}' hat keine Traglast`);
      for (const a of g.aufsaetze) if (a.verbrauch > g.betriebsstoff.jeFuellung) meldeB(`geraete.json: ${g.id}/${a.id} verbraucht mehr als eine Füllung`);
    }
    const wk = Wirken.safeParse(JSON.parse(readFileSync('content/wirken.json', 'utf8')));
    if (!wk.success) meldeB(`wirken.json: ${wk.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    else for (const w of wk.data) if (w.markenStufe > d.marke.schwellen.length) meldeB(`wirken.json: '${w.id}' verlangt Markenstufe ${w.markenStufe}, es gibt nur ${d.marke.schwellen.length}`);
    const tk = Techniken.safeParse(JSON.parse(readFileSync('content/techniken.json', 'utf8')));
    if (!tk.success) meldeB(`techniken.json: ${tk.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    for (const [region, r] of Object.entries(d.regionen)) {
      if (!regionen.some((x: any) => x.id === region)) meldeB(`oekonomie.json: Region '${region}' gibt es nicht`);
      kenne(`regionen.${region}.einmalig`, Object.keys(r.einmalig));
    }
  }
}

for (const a of auftraege) {
  if (!bewohner.has(a.geber)) meldeA(a.id, `Geber '${a.geber}' ist kein Bewohner-Ort`);
  if (a.vorher && !auftragIds.has(a.vorher)) meldeA(a.id, `Vorbedingung '${a.vorher}' gibt es nicht`);
  if (a.vorher === a.id) meldeA(a.id, 'ist seine eigene Vorbedingung');
  for (const g of Object.keys(a.belohnung))
    if (!gegenstandIds.has(g)) meldeA(a.id, `Belohnung '${g}' gibt es nicht`);
  const z = a.ziel;
  if ((z.art === 'besiege' || z.art === 'reinige') && !kreaturIds.has(z.kreatur))
    meldeA(a.id, `Ziel-Kreatur '${z.kreatur}' gibt es nicht`);
  if (z.art === 'finde' && !fragmentIds.has(z.fragment))
    meldeA(a.id, `Ziel-Fragment '${z.fragment}' gibt es nicht`);
  if ((z.art === 'regent' || z.art === 'heile') && !regentIds.has(z.regent))
    meldeA(a.id, `Ziel-Regent '${z.regent}' gibt es nicht`);
}

// Heilung (D240): Jede Reinkultur-Komponente eines Regenten muss es als Gegenstand der Art
// `komponente` geben und als Belohnung irgendeines Auftrags — sonst ist die Heilung unerreichbar.
const belohnt = new Set(auftraege.flatMap((a: any) => Object.keys(a.belohnung)));
const meldeR = (id: string, was: string) => { console.log(`  ✗ Regent '${id}': ${was}`); auftragsfehler++; };
for (const r of regenten) for (const k of r.reinkulturen) {
  const g = gegenstaende.find((x: any) => x.id === k);
  if (!g) meldeR(r.id, `Reinkultur '${k}' gibt es nicht als Gegenstand`);
  else if (g.wirkung.art !== 'komponente') meldeR(r.id, `Reinkultur '${k}' ist keine Komponente`);
  // Ein Regent, dessen Region noch nicht angelegt ist (D246, Brutmutter vor Fahlmoos), hat
  // keine Aufträge, die belohnen könnten. Die Erreichbarkeit wird hart, sobald die Region da ist.
  if (!belohnt.has(k) && existsSync(`content/regions/${r.region}.json`))
    meldeR(r.id, `Reinkultur '${k}' ist keine Belohnung — Heilung unerreichbar`);
}
for (const r of regenten) if (!existsSync(`content/regions/${r.region}.json`))
  console.log(`  · Regent '${r.id}': Region '${r.region}' fehlt noch — im Spiel nicht erreichbar, `
    + `Reinkulturen erst mit der Region prüfbar`);
// Regionen als eigene Karten (ADR-0014): Was eine Region nennt, muss es geben, und was in einer
// Region liegt, muss in ihrer Bbox liegen — sonst rechnet `nachMetern` es über den Rand hinaus.
{
  const meldeG = (id: string, was: string) => { console.log(`  ✗ Region '${id}': ${was}`); auftragsfehler++; };
  const gegenueber = { nord: 'sued', sued: 'nord', ost: 'west', west: 'ost' } as const;
  const nachId = new Map(regionen.map((r: any) => [r.id, r]));
  const drin = (r: any, [lat, lon]: [number, number]) =>
    lat >= r.bbox[0] && lat <= r.bbox[2] && lon >= r.bbox[1] && lon <= r.bbox[3];
  for (const r of regionen) {
    if (!existsSync(`public/world/${r.id}.json`)) meldeG(r.id, `Weltdaten fehlen — npm run world ${r.id} 384`);
    if (!regentIds.has(r.regent)) meldeG(r.id, `Regent '${r.regent}' gibt es nicht`);
    for (const k of r.kreaturen) if (!kreaturIds.has(k)) meldeG(r.id, `Kreatur '${k}' gibt es nicht`);
    for (const n of r.nachbarn) {
      const ziel: any = nachId.get(n.region);
      if (!ziel) meldeG(r.id, `Nachbarin '${n.region}' gibt es nicht`);
      else if (!ziel.nachbarn.some((m: any) => m.region === r.id && m.seite === gegenueber[n.seite as keyof typeof gegenueber]))
        meldeG(r.id, `'${n.region}' kennt den Weg zurück nicht (Seite ${gegenueber[n.seite as keyof typeof gegenueber]})`);
    }
    // Eine feste Art steht an einer Koordinate — in einer anderen Region stünde sie irgendwo draußen.
    for (const k of r.kreaturen) {
      const kr = kreaturen.find((x: any) => x.id === k);
      if (kr?.position && !drin(r, kr.position)) meldeG(r.id, `feste Kreatur '${k}' steht ausserhalb der Bbox`);
    }
  }
  const lage = (was: string, x: any, ort: [number, number] | undefined) => {
    const r = nachId.get(x.region);
    if (!r) meldeG(x.region, `${was} '${x.id}' nennt eine Region, die es nicht gibt`);
    else if (ort && !drin(r, ort)) meldeG(x.region, `${was} '${x.id}' liegt ausserhalb der Bbox`);
  };
  for (const f of fragmente) lage('Fragment', f, f.ort);
  for (const o of orte) lage('Ort', o, o.ort);
  for (const r of regenten) lage('Regent', r, r.ort);
  for (const a of auftraege) {
    lage('Auftrag', a, undefined);
    const g = orte.find((o: any) => o.id === a.geber);
    if (g && g.region !== a.region) meldeA(a.id, `Geber '${a.geber}' steht in '${g.region}', nicht in '${a.region}'`);
    const f = a.ziel.art === 'finde' ? fragmente.find((x: any) => x.id === a.ziel.fragment) : null;
    if (f && f.region !== a.region) meldeA(a.id, `Fundstück '${f.id}' liegt in '${f.region}'`);
  }
  console.log(`  ✓ ${regionen.length} Regionen gegen Kreaturen, Regenten, Nachbarn und Bbox geprüft`);
}

// Rückkehr nach der Heilung (D241): nur Arten, die es gibt.
for (const r of regenten) for (const n of r.nachHeilung ?? [])
  if (!kreaturIds.has(n.kreatur)) meldeR(r.id, `Rückkehrer '${n.kreatur}' gibt es nicht`);

// Zyklus in den Vorbedingungen: Zwei Aufträge, die aufeinander warten, sind beide
// für immer gesperrt — und im Spiel sichtbar nur als „da ist nichts".
for (const a of auftraege) {
  const gesehen = new Set<string>([a.id]);
  let k = a.vorher;
  while (k) {
    if (gesehen.has(k)) { meldeA(a.id, `Vorbedingungen laufen im Kreis (über '${k}')`); break; }
    gesehen.add(k);
    k = auftraege.find((x: any) => x.id === k)?.vorher;
  }
}

// Ein Bewohner ohne Auftrag ist ein Knopf, der nichts tut.
for (const o of orte.filter((x: any) => x.art === 'bewohner'))
  if (!auftraege.some((a: any) => a.geber === o.id))
    meldeA(o.id, 'Bewohner ohne einen einzigen Auftrag');

/**
 * Laufzeitfarben (D146) muessen im Kreaturband liegen — dieselbe Regel wie fuer
 * jede Palettenfarbe an einer Figur (D112/D117): Was heller ist, brennt im
 * Sonnenfleck weiss aus, was dunkler ist, faellt unter die Schwarzgrenze.
 * Haut und Haar duerfen darunter (Haar 0,05 in der Palette).
 */
{
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const { unten, oben } = PALETTE.kreaturBand;
  for (const o of orte as any[]) {
    for (const [slot, hex] of Object.entries(o.farben ?? {}) as [string, string][]) {
      const y = 0.2126 * lin(parseInt(hex.slice(1, 3), 16)) + 0.7152 * lin(parseInt(hex.slice(3, 5), 16)) + 0.0722 * lin(parseInt(hex.slice(5, 7), 16));
      const min = slot === 'haar' || slot === 'haut' || slot === 'stiefel' || slot === 'riemen' ? 0.02 : unten;
      if (y < min || y > oben)
        meldeA(o.id, `Farbe ${slot} ${hex} hat Leuchtdichte ${y.toFixed(3)} — erlaubt ${min}…${oben} (Kreaturband)`);
    }
  }
}

/**
 * Wie freistehend stehen die Orte wirklich?
 *
 * `content/orte/_INDEX.md` behauptete „0 Nachbarn im 70-m-Umkreis". Nachgemessen
 * waren es bei zwei der vier je einer — die Zahl stimmte, als sie geschrieben
 * wurde, und ist seitdem stehengeblieben. Deshalb steht sie jetzt hier: Eine
 * Marke ist nur auffindbar, wenn sie nicht zwischen zwanzig Häusern sitzt, und
 * das ist eine Messung, keine Behauptung.
 *
 * Keine Fehlergrenze, nur eine Ausgabe: Ab wann ein Ort „zu dicht" steht, hängt
 * am Gefühl beim Spielen, und eine erfundene Schwelle wäre schlimmer als keine.
 */
// Je Region gegen ihre eigene Welt (ADR-0014): Bis zum Fahlmoos stand hier fest `oental.json`, und ein
// Ort im Moor maß seinen Wandabstand gegen Häuser 5 km weiter südlich.
const alleOrte = orte;
for (const region of regionen) for (const orte of [alleOrte.filter((o: any) => o.region === region.id)])
if (orte.length && existsSync(`public/world/${region.id}.json`)) {
  const welt = JSON.parse(readFileSync(`public/world/${region.id}.json`, 'utf8')).welt;
  const M = 111_000, MO = 111_000 * Math.cos((region.bbox[0] + region.bbox[2]) / 2 * Math.PI / 180);
  const zentren = welt.gebaeude.map((g: any) => {
    let a = 0, b = 0;
    for (const [la, lo] of g.punkte) { a += la; b += lo; }
    return [a / g.punkte.length, b / g.punkte.length];
  });
  const nachbarn = orte.map((o: any) => {
    const d = zentren.map(([la, lo]: number[]) =>
      Math.hypot((la - o.ort[0]) * M, (lo - o.ort[1]) * MO));
    return { id: o.id, n: d.filter((x: number) => x > 1 && x < 70).length };
  });
  // D182: Jede Zuflucht braucht einen Aufwachpunkt ausserhalb jedes Grundrisses, 2 m von der Wand.
  const innen = (p: number[], P: number[][]) => {
    let c = false;
    for (let i = 0; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1];
      if ((y1 > p[1]) !== (y2 > p[1]) && p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1) c = !c;
    }
    return c;
  };
  const kante = (p: number[], a: number[], b: number[]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
  };
  for (const o of orte.filter((x: any) => x.art === 'zuflucht')) {
    if (!o.aufwachen) { console.log(`  ✗ ${o.id}: Zuflucht ohne Aufwachpunkt`); auftragsfehler++; continue; }
    const p = o.aufwachen;
    const naehe = welt.gebaeude.map((g: any) => g.punkte.map(([la, lo]: number[]) => [(lo - o.ort[1]) * MO, -(la - o.ort[0]) * M]))
      .filter((P: number[][]) => P.some(q => Math.hypot(q[0], q[1]) < 60));
    const drin = naehe.some((P: number[][]) => innen(p, P));
    const abstand = Math.min(99, ...naehe.flatMap((P: number[][]) => P.slice(1).map((q, i) => kante(p, P[i], q))));
    if (drin || abstand < 2) {
      console.log(`  ✗ ${o.id}: Aufwachpunkt ${drin ? 'im Grundriss' : `nur ${abstand.toFixed(1)} m von der Wand`}`);
      auftragsfehler++;
    } else console.log(`  ✓ ${o.id}: Aufwachpunkt draussen, ${abstand.toFixed(1)} m von der Wand`);
  }
  // Das Haus zum Raum steht am Ort (D1801): Wer eintritt, steht davor oder darin, höchstens 6 m von der Wand.
  for (const o of orte.filter((x: any) => x.gebaeude !== undefined)) {
    const g = welt.gebaeude[o.gebaeude], P = g?.punkte.map(([la, lo]: number[]) => [(lo - o.ort[1]) * MO, -(la - o.ort[0]) * M]);
    const weit = !P ? Infinity : innen([0, 0], P) ? 0 : Math.min(...P.slice(1).map((q: number[], i: number) => kante([0, 0], P[i], q)));
    if (!o.innen || weit > 6) { console.log(`  ✗ ${o.id}: ${!o.innen ? 'Haus ohne Raum' : `Haus ${o.gebaeude} ${P ? `steht ${weit.toFixed(1)} m weg` : 'gibt es nicht'}`}`); auftragsfehler++; }
    else console.log(`  ✓ ${o.id}: Haus ${o.gebaeude}, ${weit.toFixed(1)} m vom Ort`);
  }
  // Ein Bewohner steht vor dem Haus, nicht darin (D145) — geprüft, seit das Hilfsskript dafür in
  // `.cache/` verloren ging und der erste Fahlmoos-Bewohner auf dem Hüttenmittelpunkt stand (D248).
  for (const o of orte.filter((x: any) => x.art === 'bewohner')) {
    const naehe = welt.gebaeude.map((g: any) => g.punkte.map(([la, lo]: number[]) => [(lo - o.ort[1]) * MO, -(la - o.ort[0]) * M]))
      .filter((P: number[][]) => P.some(q => Math.hypot(q[0], q[1]) < 60));
    if (naehe.some((P: number[][]) => innen([0, 0], P))) {
      console.log(`  ✗ ${o.id}: Bewohner steht im Grundriss`);
      auftragsfehler++;
    }
  }
  const schlimmster = nachbarn.reduce((a, b) => (b.n > a.n ? b : a));
  console.log(`  ✓ ${region.id}: ${orte.length} Orte freistehend: höchstens ${schlimmster.n} Nachbargebäude `
    + `im 70-m-Umkreis (${schlimmster.id}), ${nachbarn.filter(x => x.n === 0).length} ganz allein`);
}

/**
 * Lage der Enklave, Flut und Wege (Story-Bibel v2 §3–§5, D375).
 *
 * Alles hier misst gegen das Höhenraster der Region. Die Schwellen sind Entwurfsregeln aus der Story-Bibel, keine
 * Spielwerte: Sie entscheiden nicht, was im Spiel passiert, sondern ob die Ortsliste noch zu dem passt, was
 * entschieden wurde.
 */
{
  /** Reinkultur-Orte: Mindestabstand zur Enklave und zur Regionsmitte (Spielstart), Story-Bibel v2 §4 / D375. */
  const REINKULTUR_FERN = 900;
  /** „In drei Himmelsrichtungen“: Zwei Reinkultur-Orte liegen von der Enklave aus mindestens so weit auseinander. */
  const REINKULTUR_WINKEL = 45;
  /** Der Abendweg (D177) ist eine Gerade durch alles, was im Weg steht — länger soll sie nicht sein. */
  const ABENDWEG_MAX = 150;
  const meldeL = (was: string) => { console.log(`  ✗ ${was}`); auftragsfehler++; };
  for (const region of regionen) {
    if (!existsSync(`public/world/${region.id}.json`)) continue;
    const welt = JSON.parse(readFileSync(`public/world/${region.id}.json`, 'utf8')).welt;
    const [sued, west, nord, ost] = region.bbox as number[];
    const n: number = welt.aufloesung;
    const roh = Buffer.from(welt.hoehenB64, 'base64');
    const breite = (ost - west) * 111_320 * Math.cos((sued + nord) / 2 * Math.PI / 180), tiefe = (nord - sued) * 111_320;
    /** Wie `nachMetern` (`src/data/inhalte.ts`) und `weltZuRaster` (`src/world/terrain.ts`). */
    const meter = ([lat, lon]: number[]): [number, number] =>
      [((lon - west) / (ost - west) - 0.5) * breite, ((nord - lat) / (nord - sued) - 0.5) * tiefe];
    const hoehe = (ort: number[]) => {
      const [x, z] = meter(ort);
      const i = Math.max(0, Math.min(n - 1, Math.round((z / tiefe + 0.5) * (n - 1))));
      const j = Math.max(0, Math.min(n - 1, Math.round((x / breite + 0.5) * (n - 1))));
      return roh.readInt16LE((i * n + j) * 2) / 10;
    };
    const weite = (a: number[], b: number[]) => { const p = meter(a), q = meter(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
    const hiesige = alleOrte.filter((o: any) => o.region === region.id);

    // Tagesroutine: Ziel gibt es, ist ein Bewohner derselben Region, und der Weg ist kurz.
    for (const o of hiesige.filter((x: any) => x.abends)) {
      const zielOrt = hiesige.find((x: any) => x.id === o.abends);
      if (!zielOrt || zielOrt.art !== 'bewohner') meldeL(`${o.id}: Abendziel '${o.abends}' ist kein Bewohner in ${region.id}`);
      else if (weite(o.ort, zielOrt.ort) > ABENDWEG_MAX)
        meldeL(`${o.id}: Abendweg ${weite(o.ort, zielOrt.ort).toFixed(0)} m zu '${o.abends}' — höchstens ${ABENDWEG_MAX} m`);
    }

    const flut: number | undefined = region.flutlinie;
    if (flut !== undefined) {
      if (flut <= welt.hoeheMin || flut >= welt.hoeheMax) meldeL(`${region.id}: Flutlinie ${flut} m liegt ausserhalb des Geländes`);
      // D1772: Der Talboden darunter ist trocken, aber verlassen. Wer wohnt oder rastet, tut es am Hang.
      const nass = hiesige.filter((o: any) => hoehe(o.ort) <= flut);
      nass.forEach((o: any) => meldeL(`${o.id}: liegt auf ${hoehe(o.ort)} m unter der Flutlinie ${flut} m`));
      const unter = welt.gebaeude.filter((g: any) => hoehe(g.punkte[0]) < flut).length;
      if (!nass.length) console.log(`  ✓ ${region.id}: Flutlinie ${flut} m — ${hiesige.length} Orte darüber, ${unter} von ${welt.gebaeude.length} Gebäuden darunter`);
    }

    const enklave = region.enklave;
    if (enklave) {
      if (flut !== undefined && hoehe(enklave.ort) <= flut + 3) meldeL(`${region.id}: Enklave „${enklave.name}“ liegt nicht über der Flut`);
      // Keine Nabe (Story-Struktur v1): nicht die Mehrheit der Enklaven-Bewohner in einem 80-m-Kreis.
      const nah = hiesige.filter((o: any) => o.art === 'bewohner' && weite(o.ort, enklave.ort) < 600);
      const dichtester = Math.max(0, ...nah.map((a: any) => nah.filter((b: any) => weite(a.ort, b.ort) <= 80).length));
      if (nah.length >= 4 && dichtester > nah.length / 2) meldeL(`${region.id}: ${dichtester} von ${nah.length} Enklaven-Bewohnern in einem 80-m-Kreis — das ist eine Nabe`);
      // Reinkulturen: fern von Enklave und Start, und nicht alle in einer Richtung.
      const regent = regenten.find((r: any) => r.id === region.regent);
      const stellen: { k: string; ort: number[] }[] = [];
      for (const k of regent?.reinkulturen ?? []) {
        const a = auftraege.find((x: any) => k in x.belohnung && x.ziel.art === 'finde');
        const f = a && fragmente.find((x: any) => x.id === a.ziel.fragment);
        if (f) stellen.push({ k, ort: f.ort });
      }
      const peil = (ort: number[]) => { const p = meter(ort), e = meter(enklave.ort); return Math.atan2(p[0] - e[0], -(p[1] - e[1])) * 180 / Math.PI; };
      for (const st of stellen) {
        const zurEnklave = weite(st.ort, enklave.ort), zumStart = Math.hypot(...meter(st.ort));
        if (zurEnklave < REINKULTUR_FERN || zumStart < REINKULTUR_FERN)
          meldeL(`${region.id}: Reinkultur '${st.k}' liegt ${zurEnklave.toFixed(0)} m von der Enklave und ${zumStart.toFixed(0)} m vom Start — mindestens ${REINKULTUR_FERN} m`);
      }
      for (let i = 0; i < stellen.length; i++) for (let j = i + 1; j < stellen.length; j++) {
        const d = Math.abs(((peil(stellen[i].ort) - peil(stellen[j].ort) + 540) % 360) - 180);
        if (d < REINKULTUR_WINKEL) meldeL(`${region.id}: Reinkulturen '${stellen[i].k}' und '${stellen[j].k}' liegen in derselben Richtung (${d.toFixed(0)}°)`);
      }
      console.log(`  ✓ ${region.id}: Enklave „${enklave.name}“ auf ${hoehe(enklave.ort)} m, ${nah.length} Bewohner (dichtester 80-m-Kreis: ${dichtester}), ${stellen.length} Reinkultur-Orte: `
        + stellen.map(st => `${st.k} ${weite(st.ort, enklave.ort).toFixed(0)} m/${((peil(st.ort) + 360) % 360).toFixed(0)}°`).join(', '));
    }

    // Verborgene Orte: Die Kreatur lebt hier, das Fundstück gibt es, und kein Auftrag zeigt darauf.
    for (const v of region.verborgeneOrte ?? []) {
      const [lat, lon] = v.ort;
      if (lat < sued || lat > nord || lon < west || lon > ost) meldeL(`${region.id}: verborgener Ort '${v.id}' liegt ausserhalb der Bbox`);
      if (!region.kreaturen.includes(v.verhaerteter)) meldeL(`${region.id}: verborgener Ort '${v.id}' nennt '${v.verhaerteter}', das hier nicht lebt`);
      const f = v.fragment ? fragmente.find((x: any) => x.id === v.fragment) : undefined;
      if (v.fragment && !f) meldeL(`${region.id}: verborgener Ort '${v.id}' nennt ein Fundstück '${v.fragment}', das es nicht gibt`);
      if (f && weite(f.ort, v.ort) > 30) meldeL(`${region.id}: Fundstück '${f.id}' liegt ${weite(f.ort, v.ort).toFixed(0)} m vom verborgenen Ort '${v.id}'`);
      const verraeter = auftraege.find((a: any) => a.ziel.art === 'finde' && a.ziel.fragment === v.fragment);
      if (verraeter) meldeL(`${region.id}: Auftrag '${verraeter.id}' zeigt auf den verborgenen Ort '${v.id}' — dann ist er nicht verborgen`);
    }
    if (region.verborgeneOrte?.length) console.log(`  ✓ ${region.id}: ${region.verborgeneOrte.length} verborgene Orte, von keinem Auftrag genannt`);

    // Wanderfiguren: Bedingungen zeigen auf Vorhandenes; unter der Flutlinie steht niemand, solange der Regent staut.
    const hiesigeFiguren = wanderfiguren.filter((f: any) => f.region === region.id);
    for (const f of hiesigeFiguren) {
      let trocken = false;          // ab hier ist der Regent sicher besiegt
      for (const st of f.stationen) {
        for (const b of [st.ab, st.bis].filter(Boolean)) {
          if (b.art === 'finde' && !fragmente.some((x: any) => x.id === b.fragment && x.region === region.id)) meldeL(`Wanderfigur '${f.id}': Fundstück '${b.fragment}' gibt es in ${region.id} nicht`);
          if ((b.art === 'regent' || b.art === 'heile') && b.regent !== region.regent) meldeL(`Wanderfigur '${f.id}': Regent '${b.regent}' ist nicht der von ${region.id}`);
          if (b.art === 'nachbarGeheilt') {
            const nachbar = regionen.find((r: any) => r.id === b.region);
            if (!nachbar || b.region === region.id || nachbar.regent !== b.regent
              || !region.nachbarn.some((n: any) => n.region === b.region)) {
              meldeL(`Wanderfigur '${f.id}': '${b.regent}' gehört nicht zum direkten Nachbarn '${b.region}' von ${region.id}`);
            }
          }
          if (b.art === 'auftrag' && !auftraege.some((x: any) => x.id === b.auftrag)) meldeL(`Wanderfigur '${f.id}': Auftrag '${b.auftrag}' gibt es nicht`);
        }
        const [lat, lon] = st.ort;
        if (lat < sued || lat > nord || lon < west || lon > ost) meldeL(`Wanderfigur '${f.id}': Station „${st.wo}“ liegt ausserhalb der Bbox`);
        if (st.ab && (st.ab.art === 'regent' || st.ab.art === 'heile')) trocken = true;
        if (flut !== undefined && !trocken && hoehe(st.ort) <= flut) meldeL(`Wanderfigur '${f.id}': Station „${st.wo}“ liegt auf ${hoehe(st.ort)} m unter der Flutlinie, bevor das Wasser sinkt`);
        // Im Grundriss stünde sie in der Wand.
        const drin = welt.gebaeude.some((g: any) => { const q: number[][] = g.punkte; let c = false;
          for (let i = 0; i < q.length - 1; i++) { const [y1, x1] = q[i], [y2, x2] = q[i + 1];
            if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) c = !c; }
          return c; });
        if (drin) meldeL(`Wanderfigur '${f.id}': Station „${st.wo}“ steht im Grundriss`);
        if (st.bis && (st.bis.art === 'regent' || st.bis.art === 'heile')) trocken = true;
      }
    }
    if (enklave) for (const fr of ['enklave', 'moenche', 'erbe'])
      if (hiesigeFiguren.filter((f: any) => f.fraktion === fr).length !== 1) meldeL(`${region.id}: genau eine Wanderfigur der Fraktion '${fr}' erwartet (Story-Bibel v2 §5)`);
    if (hiesigeFiguren.length) console.log(`  ✓ ${region.id}: ${hiesigeFiguren.length} Wanderfiguren mit ${hiesigeFiguren.reduce((a: number, f: any) => a + f.stationen.length, 0)} Stationen`);

    // Lehrstrecken (D381, D390): Lage, Verweise, Lektionen. Schwellen sind Entwurfsregeln wie oben, keine Spielwerte.
    /** So nah an der Station liegen ihr Fundstück und ihre Zuflucht (Fundradius 9 m, Ortsradius 7 m, dazu Spielraum). */
    const STATION_NAH = 40;
    for (const s of strecken.filter((x: any) => x.region === region.id)) {
      const meldeS = (was: string) => meldeL(`Strecke '${s.id}': ${was}`);
      const imGrundriss = ([lat, lon]: number[]) => welt.gebaeude.some((g: any) => { const q: number[][] = g.punkte; let c = false;
        for (let i = 0; i < q.length - 1; i++) { const [y1, x1] = q[i], [y2, x2] = q[i + 1];
          if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) c = !c; }
        return c; });
      const ziel = hiesige.find((o: any) => o.id === s.ankunft.bewohner);
      if (!ziel || ziel.art !== 'bewohner') meldeS(`Ankunft '${s.ankunft.bewohner}' ist kein Bewohner in ${region.id}`);
      else if (enklave && weite(ziel.ort, enklave.ort) > 600) meldeS(`Ankunft '${ziel.id}' liegt ${weite(ziel.ort, enklave.ort).toFixed(0)} m von der Enklave — das ist nicht die Enklave`);
      if (!hiesige.some((o: any) => o.id === s.ankunft.zuflucht && o.art === 'zuflucht')) meldeS(`Ankunfts-Zuflucht '${s.ankunft.zuflucht}' gibt es in ${region.id} nicht`);
      if (weite(s.start.ort, s.stationen[0].ort) > STATION_NAH) meldeS(`die erste Station liegt ${weite(s.start.ort, s.stationen[0].ort).toFixed(0)} m vom Start`);
      const gelehrt = new Set<string>();
      let davor = Infinity, luftlinie = 0;
      s.stationen.forEach((st: any, i: number) => {
        const wo = `Station „${st.name}“`;
        const [lat, lon] = st.ort;
        if (lat < sued || lat > nord || lon < west || lon > ost) meldeS(`${wo} liegt ausserhalb der Bbox`);
        if (flut !== undefined && hoehe(st.ort) <= flut) meldeS(`${wo} liegt auf ${hoehe(st.ort)} m unter der Flutlinie`);
        if (imGrundriss(st.ort)) meldeS(`${wo} steht im Grundriss`);
        // Jede Station führt näher ans Ziel — sonst ist es keine Strecke, sondern eine Liste von Orten.
        if (ziel) { const d = weite(st.ort, ziel.ort); if (d >= davor) meldeS(`${wo} liegt nicht näher an der Ankunft als die Station davor`); davor = d; }
        if (i > 0) luftlinie += weite(s.stationen[i - 1].ort, st.ort);
        st.lehrt.forEach((l: string) => gelehrt.add(l));
        const arten = st.gegner.map((g: any) => gegnerDaten.find((x: any) => x.id === g.art));
        st.gegner.forEach((g: any, k: number) => {
          if (!arten[k]) meldeS(`${wo}: Gegner '${g.art}' gibt es nicht in content/gegner`);
          else if (!arten[k].linien && !arten[k].mensch) meldeS(`${wo}: '${g.art}' ist der Platzhalter ohne Körperbau, kein Gegner für die Welt`);
        });
        // Die Marke greift nur bei Befallenen (D385): Reinigen lernt man an einem Tier.
        if (st.lehrt.includes('reinigen') && !arten.some((a: any) => a && !a.mensch)) meldeS(`${wo} lehrt Reinigen, hat aber kein Tier`);
        const kampf = ['leichter-angriff', 'ausdauer', 'rolle', 'block', 'parade', 'lock-on', 'haltung', 'reinigen'];
        if (st.lehrt.some((l: string) => kampf.includes(l)) && !st.gegner.length) meldeS(`${wo} lehrt eine Kampfhandlung ohne Gegner`);
        if (st.lehrt.includes('lock-on') && st.gegner.reduce((a: number, g: any) => a + g.anzahl, 0) < 2) meldeS(`${wo} lehrt den Zielwechsel an weniger als zwei Gegnern`);
        if (st.lehrt.includes('rast') && !st.zuflucht) meldeS(`${wo} lehrt die Rast ohne Zuflucht`);
        if (st.fragment) {
          const f = fragmente.find((x: any) => x.id === st.fragment && x.region === region.id);
          if (!f) meldeS(`${wo}: Fundstück '${st.fragment}' gibt es in ${region.id} nicht`);
          else if (weite(f.ort, st.ort) > STATION_NAH) meldeS(`${wo}: Fundstück '${f.id}' liegt ${weite(f.ort, st.ort).toFixed(0)} m entfernt`);
          if ((region.verborgeneOrte ?? []).some((v: any) => v.fragment === st.fragment)) meldeS(`${wo} zeigt auf das Fundstück eines verborgenen Orts`);
        }
        if (st.zuflucht) {
          const z = hiesige.find((o: any) => o.id === st.zuflucht && o.art === 'zuflucht');
          if (!z) meldeS(`${wo}: Zuflucht '${st.zuflucht}' gibt es in ${region.id} nicht`);
          else if (weite(z.ort, st.ort) > STATION_NAH) meldeS(`${wo}: Zuflucht '${z.id}' liegt ${weite(z.ort, st.ort).toFixed(0)} m entfernt`);
        }
      });
      const fehlt = LEKTIONEN.filter(l => !gelehrt.has(l));
      if (fehlt.length) meldeS(`lehrt nicht: ${fehlt.join(', ')}`);
      if (ziel) luftlinie += weite(s.stationen[s.stationen.length - 1].ort, ziel.ort);
      console.log(`  ✓ ${region.id}: Strecke „${s.name}“ — ${s.stationen.length} Stationen, ${luftlinie.toFixed(0)} m von Station zu Station bis zur Ankunft, `
        + `${s.stationen.reduce((a: number, st: any) => a + st.gegner.reduce((b: number, g: any) => b + g.anzahl, 0), 0)} Gegner, ${gelehrt.size} von ${LEKTIONEN.length} Lektionen`);
    }
  }
  for (const f of wanderfiguren) if (!regionen.some((r: any) => r.id === f.region)) meldeL(`Wanderfigur '${f.id}' nennt eine Region, die es nicht gibt`);

  // Enden (D801): Jede Bedingung zeigt auf Vorhandenes in ihrer Region, und mindestens ein Ende behält in
  // jeder Region einen Weg, den keine frühere Tat zerstört. Sonst könnte ein Spielstand vor drei verschlossenen Enden stehen.
  const enden = Enden.parse(JSON.parse(readFileSync('content/enden.json', 'utf8')));
  const pruefeBedingung = (wo: string, b: any, region?: string) => {
    if (b.art === 'finde' && !fragmente.some((x: any) => x.id === b.fragment && (!region || x.region === region))) meldeL(`${wo}: Fundstück '${b.fragment}' fehlt`);
    if (b.art === 'auftrag' && !auftraege.some((x: any) => x.id === b.auftrag && (!region || x.region === region))) meldeL(`${wo}: Auftrag '${b.auftrag}' fehlt`);
    if ((b.art === 'regent' || b.art === 'heile') && !regionen.some((x: any) => x.regent === b.regent && (!region || x.id === region))) meldeL(`${wo}: Regent '${b.regent}' fehlt`);
  };
  for (const b of enden.voraussetzung) pruefeBedingung('enden.json voraussetzung', b);
  if (!regionen.some((x: any) => x.id === enden.ort.region)) meldeL(`enden.json: Region '${enden.ort.region}' gibt es nicht`);
  if (new Set(enden.enden.map(e => e.fraktion)).size !== 3) meldeL('enden.json: jede Fraktion braucht genau ein Ende');
  if (!enden.enden.some(e => e.faeden.every(f => f.wege.some(w => !w.nicht?.length)))) meldeL('enden.json: Kein Ende hat in jeder Region einen unzerstörbaren Weg');
  for (const e of enden.enden) for (const f of e.faeden)
    for (const w of f.wege) for (const b of [...w.alle, ...(w.nicht ?? [])]) pruefeBedingung(`Ende '${e.id}' in ${f.region}`, b, f.region);
  console.log(`  ✓ Enden: ${enden.enden.map(e => e.name).join(', ')} (${enden.aktiv ? 'offen' : 'hinter Schalter'})`);
  // Verhärtete (D898): lebende Art, passende Kampfwerte, und wer an einem verborgenen Ort steht, ist der dort genannte.
  const verhaertete = Verhaertete.parse(JSON.parse(readFileSync('content/verhaertete.json', 'utf8')));
  for (const v of verhaertete) {
    const r = regionen.find((x: any) => x.id === v.region), wo = `verhaertete.json '${v.id}'`;
    if (!r?.kreaturen.includes(v.kreatur)) meldeL(`${wo}: '${v.kreatur}' lebt nicht in '${v.region}'`);
    if (KREATUR_DER_ART[v.gegnerart] !== v.kreatur) meldeL(`${wo}: Gegnerart '${v.gegnerart}' gehört nicht zu '${v.kreatur}'`);
    const o = r?.verborgeneOrte?.find((x: any) => x.id === v.platz);
    if (!o && v.platz !== 'uferweg') meldeL(`${wo}: Platz '${v.platz}' gibt es nicht`);
    if (o && (o.verhaerteter !== v.kreatur || Math.hypot((o.ort[0] - v.ort[0]) * 111_320, (o.ort[1] - v.ort[1]) * 74_900) > 30)) meldeL(`${wo}: passt nicht zum verborgenen Ort '${o.id}'`);
  }
  // D1803: Der Träger des Gleiters steht an einem Platz, der Gegenstand kann gleiten, jede Freigabe hat einen Regenten.
  if (!verhaertete.some(v => 'verhaertet:' + v.id === LOHN.gleiter.von)) meldeL(`regentenlohn.json: '${LOHN.gleiter.von}' gibt es nicht`);
  if ((gegenstaende.find((g: any) => g.id === LOHN.gleiter.gegenstand) as any)?.wirkung.faehigkeit !== 'gleiten') meldeL(`regentenlohn.json: '${LOHN.gleiter.gegenstand}' gleitet nicht`);
  for (const f of LOHN.freigaben) if (!regenten.some((r: any) => r.id === f.regent)) meldeL(`regentenlohn.json: Regent '${f.regent}' gibt es nicht`);
  const spuren = Fussspuren.parse(JSON.parse(readFileSync('content/fussspuren.json', 'utf8')));
  for (const art of Object.keys(spuren.arten)) {
    if (art !== 'spieler' && !existsSync(`content/creatures/${art}.json`)) meldeL(`fussspuren.json: '${art}' gibt es nicht`);
  }
  Tierbiegung.parse(JSON.parse(readFileSync('content/tierbiegung.json', 'utf8')));   // D1815
  { const gang = Tiergang.parse(JSON.parse(readFileSync('content/tiergang.json', 'utf8')));   // D1057
    for (const art of [...Object.keys(gang.arten), ...gang.imWasser]) if (!existsSync(`content/creatures/${art}.json`)) meldeL(`tiergang.json: '${art}' gibt es nicht`); }
  const kleintiere = Kleintiere.parse(JSON.parse(readFileSync('content/kleintiere.json', 'utf8')));
  // D1802: Nur noch erlösen. Was ein erlöster Verhärteter hinterlässt, muss ein Dauersud brauchen können.
  const { bossteil, dauersude } = JSON.parse(readFileSync('content/oekonomie.json', 'utf8')).brauen;
  if (!Object.values(bossteil).includes(ERLOESEN.bossteil) || !dauersude.some((s: any) => s.bossteile.includes(ERLOESEN.bossteil))) meldeL(`erloesen.json: Bossteil '${ERLOESEN.bossteil}' kennt kein Sud`);
  for (const f of pruefeSatzliste(SAETZE, { auftraege: Auftrag, bewohner: Bewohner, creatures: Kreatur, fragmente: Fragment, gegenstaende: Gegenstand, gespraeche: Gespraech, moves: Move,
    orte: Ort, regenten: Regent, regions: Region, wanderfiguren: Wanderfigur, stueck: Stueck, strecken: Strecke })) meldeL('erloesen-saetze.json: ' + f);
  const lernbogen = LernbogenDaten.parse(JSON.parse(readFileSync('content/strecken/weg-nach-brannburg/lernbogen.json', 'utf8')));
  const lehrweg = strecken.find(s => s.id === 'weg-nach-brannburg') as Strecke | undefined;
  for (const id of [lernbogen.talweg.station, lernbogen.hof.station, lernbogen.weiher.station, ...lernbogen.ohneAuftrag]) {
    if (!lehrweg?.stationen.some(s => s.id === id)) meldeL(`lernbogen.json: Station '${id}' fehlt`);
  }
  if (!kleintiere.arten.includes(lernbogen.kleintier.kreatur)) meldeL('lernbogen.json: Der erste Griff braucht ein Kleintier');
  for (const art of kleintiere.arten) {
    if (!existsSync(`content/creatures/${art}.json`)) meldeL(`kleintiere.json: '${art}' gibt es nicht`);
  }
  const ohnePlatz = regionen.flatMap((r: any) => r.verborgeneOrte ?? []).filter((o: any) => !verhaertete.some(v => v.platz === o.id));
  console.log(`  ✓ Verhärtete: ${verhaertete.length} Plätze${ohnePlatz.length ? `, offen: ${ohnePlatz.map((o: any) => `${o.id} (${o.verhaerteter})`).join(', ')}` : ''}`);
  // Das Stück (D809): Kennungen dürfen den normalen Bestand nicht überschreiben, jeder Verweis zeigt auf Vorhandenes.
  const stueck = Stueck.parse(JSON.parse(readFileSync('content/stueck/der-eimer.json', 'utf8')));
  if (fragmente.some((f: any) => stueck.fragmente.some(x => x.id === f.id)) || auftragIds.has(stueck.auftrag.id)) meldeL('der-eimer.json: Kennung doppelt vergeben');
  for (const id of [stueck.auftrag.geber, ...Object.keys(stueck.rueckkehr), ...Object.keys(stueck.plaetze)]) if (!orte.some((o: any) => o.id === id && o.region === stueck.region)) meldeL(`der-eimer.json: Ort '${id}' fehlt`);
  for (const [id, p] of Object.entries(stueck.plaetze)) for (const platz of [p.platz, ...(p.beimWolf ? [p.beimWolf] : []), ...(p.abend ? [p.abend.platz] : [])]) if (!existsSync(`content/bewohner/${id}.json`) || !JSON.parse(readFileSync(`content/bewohner/${id}.json`, 'utf8')).plaetze?.[platz]) meldeL(`der-eimer.json: Platz '${platz}' fehlt in content/bewohner/${id}.json`);
  {
    const u = stueck.uebergabe, wer = existsSync(`content/bewohner/${u.wer}.json`) ? JSON.parse(readFileSync(`content/bewohner/${u.wer}.json`, 'utf8')) : {};
    if (!wer.gespraech || !wer.plaetze?.[u.platz] || !JSON.parse(readFileSync(`content/gespraeche/${wer.gespraech}.json`, 'utf8')).knoten[u.knoten]) meldeL(`der-eimer.json: Übergabe zeigt auf '${u.wer}/${u.platz}/${u.knoten}', das gibt es nicht`);
  }
  for (const t of [...stueck.eimer?.trinken ?? [], ...(stueck.geleit ? [stueck.geleit] : [])]) if (!existsSync(`content/bewohner/${t.wer}.json`)) meldeL(`der-eimer.json: Bewohner '${t.wer}' fehlt`);
  const eimerziel = stueck.auftrag.ziel;
  if (eimerziel.art !== 'finde' || !stueck.fragmente.some(f => f.id === eimerziel.fragment)) meldeL('der-eimer.json: Ziel ist kein eigenes Fundstück');
  for (const t of [stueck.wolf, ...stueck.nachTod]) if (!kreaturIds.has(t.kreatur)) meldeL(`der-eimer.json: Kreatur '${t.kreatur}' fehlt`);
  for (const g of Object.keys(stueck.auftrag.belohnung)) if (!gegenstandIds.has(g)) meldeL(`der-eimer.json: Belohnung '${g}' fehlt`);
  console.log(`  ✓ Stück: ${stueck.id} (hinter Schalter)`);
  for (const s of strecken) if (!regionen.some((r: any) => r.id === s.region)) meldeL(`Strecke '${s.id}' nennt eine Region, die es nicht gibt`);
}

const zufluchten = orte.filter((o: any) => o.art === 'zuflucht').length;
for (const r of regionen) if (!orte.some((o: any) => o.art === 'zuflucht' && o.region === r.id)) {
  console.log(`  ✗ ${r.id}: keine Zuflucht — dann bleibt die Niederlage der beste Weg zu vollen KP`);
  auftragsfehler++;
}
console.log(auftragsfehler === 0
  ? `  ✓ ${auftraege.length} Aufträge und ${orte.length} Orte hängen zusammen (${zufluchten} Zufluchten)`
  : `  ${auftragsfehler} Fehler in Aufträgen und Orten`);
fehler += auftragsfehler;

// D416: Reviere — Raster lückenlos (jede Zelle genau ein bekanntes Revier, also auch keine Überlappung), jedes Revier
// zusammenhängend, Nachbarschaft symmetrisch und gleich der Zellkante, jede Zuflucht in genau einem Revier.
console.log('\nReviere (D416):');
{
  let rf = 0;
  const melde = (was: string) => { console.log(`  ✗ ${was}`); rf++; };
  const karten = existsSync('content/reviere') ? pruefe<any>('content/reviere', Revierkarte) : [];
  const alleIds = new Map<string, any>();
  for (const k of karten) for (const r of k.reviere) alleIds.set(r.id, r);
  for (const k of karten) {
    const region = regionen.find((r: any) => r.id === k.region);
    if (!region) { melde(`reviere/${k.region}: Region gibt es nicht`); continue; }
    const { spalten, zeilen, karte, vorkommenRaster } = k.raster;
    const welt = existsSync(`public/world/${k.region}.json`) ? JSON.parse(readFileSync(`public/world/${k.region}.json`, 'utf8')).welt : null;
    if (welt && welt.aufloesung !== vorkommenRaster) melde(`reviere/${k.region}: vorkommenRaster ${vorkommenRaster} ≠ Weltraster ${welt.aufloesung}`);
    const nachZeichen = new Map<string, any>(k.reviere.map((r: any) => [r.zeichen, r]));
    const zellen = new Map<string, number>(), kante = new Map<string, Set<string>>();
    for (let i = 0; i < zeilen; i++) for (let j = 0; j < spalten; j++) {
      const ch = karte[i][j];
      if (!nachZeichen.has(ch)) { melde(`reviere/${k.region}: Zelle ${i}/${j} '${ch}' gehört keinem Revier (Lücke)`); continue; }
      zellen.set(ch, (zellen.get(ch) ?? 0) + 1);
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const ni = i + di, nj = j + dj;
        if (ni >= zeilen || nj >= spalten || karte[ni][nj] === ch || !nachZeichen.has(karte[ni][nj])) continue;
        const a = nachZeichen.get(ch).id, b = nachZeichen.get(karte[ni][nj]).id;
        (kante.get(a) ?? kante.set(a, new Set()).get(a)!).add(b);
        (kante.get(b) ?? kante.set(b, new Set()).get(b)!).add(a);
      }
    }
    const { breite, tiefe } = masseAus(region.bbox);
    const zellKm2 = breite * tiefe / (spalten * zeilen) / 1e6;
    const kreaturIds = new Set(kreaturen.map((x: any) => x.id));
    for (const r of k.reviere) {
      if (!r.id.startsWith(`${k.region}-`)) melde(`Revier '${r.id}': ID ohne Vorsilbe '${k.region}-' (ADR-0020: Nachbarn über die Grenze)`);
      const n = zellen.get(r.zeichen) ?? 0;
      if (!n) { melde(`Revier '${r.id}': keine Zelle im Raster`); continue; }
      // Zusammenhang: Flutfüllung von der ersten Zelle.
      const start = karte.flatMap((z: string, i: number) => [...z].map((c, j) => [c, i, j] as const)).find(([c]: readonly [string, number, number]) => c === r.zeichen)!;
      const gesehen = new Set<string>([`${start[1]}/${start[2]}`]);
      const offen: [number, number][] = [[start[1], start[2]]];
      while (offen.length) {
        const [i, j] = offen.pop()!;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj, s = `${ni}/${nj}`;
          if (ni < 0 || nj < 0 || ni >= zeilen || nj >= spalten || gesehen.has(s) || karte[ni][nj] !== r.zeichen) continue;
          gesehen.add(s); offen.push([ni, nj]);
        }
      }
      if (gesehen.size !== n) melde(`Revier '${r.id}': zerfällt in Teile (${gesehen.size} von ${n} Zellen zusammenhängend)`);
      if (Math.abs(r.flaecheKm2 - n * zellKm2) > 0.011) melde(`Revier '${r.id}': flaecheKm2 ${r.flaecheKm2} ≠ ${(n * zellKm2).toFixed(2)} aus dem Raster`);
      const soll = [...(kante.get(r.id) ?? [])].sort();
      const hier = r.nachbarn.filter((id: string) => alleIds.has(id) && id.startsWith(`${k.region}-`)).sort();
      if (soll.join() !== hier.join()) melde(`Revier '${r.id}': Nachbarn ${hier.join(',')} ≠ Zellkante ${soll.join(',')}`);
      for (const id of r.nachbarn) {
        const nb = alleIds.get(id);
        if (!nb) melde(`Revier '${r.id}': Nachbar '${id}' gibt es nicht`);
        else if (!nb.nachbarn.includes(r.id)) melde(`Revier '${r.id}': Nachbarschaft zu '${id}' nicht symmetrisch`);
      }
      for (const kr of Object.keys(r.tiere)) if (!kreaturIds.has(kr)) melde(`Revier '${r.id}': Kreatur '${kr}' gibt es nicht`);
    }
    // Jede Zuflucht und jeder verborgene Ort der Region in genau einem Revier — und zwar in dem, in dessen Zellen er liegt.
    const rw = baueRevierwelt([k], [{ id: k.region, bbox: region.bbox }]);
    const pruefeOrt = (id: string, ort: [number, number], feld: 'zufluchten' | 'verborgeneOrte') => {
      const in_ = k.reviere.filter((r: any) => r[feld].includes(id));
      const [sued, west, nord, ost] = region.bbox;
      const x = ((ort[1] - west) / (ost - west) - 0.5) * breite, z = ((nord - ort[0]) / (nord - sued) - 0.5) * tiefe;
      const da = rw.revierAn(k.region, x, z);
      if (in_.length !== 1) melde(`reviere/${k.region}: '${id}' steht in ${in_.length} Revieren (${feld}), nicht in genau einem`);
      else if (da?.id !== in_[0].id) melde(`reviere/${k.region}: '${id}' liegt in '${da?.id}', steht aber bei '${in_[0].id}'`);
    };
    for (const o of orte.filter((o: any) => o.region === k.region && o.art === 'zuflucht')) pruefeOrt(o.id, o.ort, 'zufluchten');
    for (const v of region.verborgeneOrte ?? []) pruefeOrt(v.id, v.ort, 'verborgeneOrte');
    const bekannt = new Set([...orte.filter((o: any) => o.region === k.region && o.art === 'zuflucht').map((o: any) => o.id), ...(region.verborgeneOrte ?? []).map((v: any) => v.id)]);
    for (const r of k.reviere) for (const id of [...r.zufluchten, ...r.verborgeneOrte]) if (!bekannt.has(id)) melde(`Revier '${r.id}': '${id}' ist keine Zuflucht/kein verborgener Ort der Region`);
    if (!rf) {
      const tiere = k.reviere.reduce((n: number, r: any) => n + Object.values(r.tiere as Record<string, number>).reduce((a, b) => a + b, 0), 0);
      console.log(`  ✓ ${k.region}: ${k.reviere.length} Reviere, ${spalten}×${zeilen} Zellen lückenlos, zusammenhängend, Nachbarn symmetrisch, ${bekannt.size} Zufluchten/Orte je in genau einem, ${tiere} Tiere`);
      ok++;
    }
  }
  // Die Regel am Zähler (`misstraut`) braucht Reviere in ihrer Region.
  for (const f of wanderfiguren) for (const s of f.stationen) for (const b of [s.ab, s.bis]) {
    if (b?.art === 'misstraut' && !karten.some((k: any) => k.region === f.region)) melde(`Wanderfigur '${f.id}': 'misstraut' ohne Reviere in '${f.region}'`);
  }
  fehler += rf;
}

console.log(`\n${ok} gültig, ${fehler} fehlerhaft\n`);

// Matrix-Selbsttest: jedes Element muss 2 Siege, 2 Niederlagen, 3 neutral haben
console.log('Matrix-Selbsttest:');
let matrixOk = true;
for (const a of ELEMENTE) {
  const s = ELEMENTE.filter(d => effektivitaet(a, d) === 2).length;
  const n = ELEMENTE.filter(d => effektivitaet(d, a) === 2).length;
  const gut = s === 2 && n === 2;
  if (!gut) matrixOk = false;
  console.log(`  ${gut ? '✓' : '✗'} ${a.padEnd(9)} schlägt ${s}, unterliegt ${n}`);
}
console.log(matrixOk ? '  Matrix ausgewogen.\n' : '  MATRIX UNAUSGEWOGEN!\n');

console.log('Doppeltyp-Stichprobe (Verteidigung):');
console.log(`  Angriff holz  auf [stein]            → ${schadensfaktor('holz', ['stein'])}`);
console.log(`  Angriff holz  auf [stein, alt-tech]  → ${schadensfaktor('holz', ['stein','alt-tech'])}   (4x = Abstand 1)`);
console.log(`  Angriff frost auto [holz, sporen]    → ${schadensfaktor('frost', ['holz','sporen'])}`);

process.exit(fehler > 0 || !matrixOk ? 1 : 0);
