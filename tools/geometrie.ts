/**
 * BRACHLAND — Geometrie-Tor (ADR-0005, Klassen W1–W4)
 *
 *     npx tsx tools/geometrie.ts [oental|fahlmoos|aschefeld] [--verteilung] [--top N] [--liste datei.json]
 *
 * `--liste` schreibt alle auffälligen Häuser, `--bestand` trägt die heutigen Befunde als bekannt ein.
 *
 * ## Welcher Stand gemessen wird (D893)
 *
 * Die Welt des regulären Spiels aus `spielwelt.ts`, mit LoD2-Dächern, Bauwelt und Verfall. Davor lief das Tor ohne
 * `weltlook` und prüfte Häuser, die niemand sieht (A-62). Verfallene Häuser haben mit Absicht Löcher. Deshalb wird
 * jedes auffällige Haus ein zweites Mal ohne Verfall gebaut: Ist es dort auch offen, ist es ein **Baufehler**, sonst
 * **Verfall**. Verfall wird gezählt, nicht beanstandet. Ob ein Verfallsloch gut aussieht, sieht das Tor nicht.
 *
 * Bekannte Befunde stehen in `geometrie-bestand.json`. Rot wird das Tor bei jedem neuen und bei jedem, der größer
 * wird. Wer einen behebt, trägt den neuen Stand mit `--bestand` ein; die Datei soll nur schrumpfen.
 *
 * ## Warum es das gibt
 *
 * Alle bisherigen Tore messen, wie **hell das Bild** ist (Bildtor), was eine Datei
 * **wiegt** (quality) oder ob Inhalt **zusammenpasst** (validate). Kein einziger dieser
 * Werte ändert sich, wenn Geometrie falsch in der Welt sitzt: Ein versunkenes Haus hat
 * eine tadellose Leuchtdichte. Genau deshalb sind G-128 (Häuser innen nach aussen) und
 * G-130 (Kreatur nie in der Welt) wochenlang durch grüne Tore gelaufen.
 *
 * ## Was es prüft
 *
 * - **W1** Nichts schwebt, nichts versinkt — Gebäude gegen das Gelände unter ihrem
 *   Grundriss, Orte und Fundstellen gegen die Geländehöhe an ihrem Punkt.
 * - **W3** Geschlossene Körper sind geschlossen — Randkanten (Loch) und Kanten mit
 *   mehr als zwei Flächen (nicht-mannigfaltig) je Haus.
 * - **W4** Wasser liegt in seinem Bett — Wasseroberfläche gegen das Gelände daneben.
 *
 * ## Wie gemessen wird (N6)
 *
 * An der **gebauten Geometrie**, nicht an der Absicht im Code: Der Prüfer ruft
 * dieselben Bauer wie die Szene (`baueGebaeude`, `baueWasserKachel`) und liest die
 * Vertexpositionen. Was der Code zu tun glaubt, ist irrelevant — gemessen wird, was
 * gezeichnet würde.
 *
 * ## Abdeckung (N1)
 *
 * Grundgesamtheit, keine Stichprobe: alle Gebäude, alle Wasserkacheln, alle Orte und
 * Fundstellen der Region. Die Zahl steht im Ergebnis.
 */
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type * as THREE from 'three';
import type { Weltdaten } from '../src/world/osm.js';
import { innen, kantenbilanz, lochprobe, STRAHLEN } from './hausmessung.js';
import { ladeSpielwelt } from './spielwelt.js';

const ARGS = process.argv.slice(2);
const REGION = ['oental', 'fahlmoos', 'aschefeld'].find(r => ARGS.includes(r)) ?? 'oental';
/** Kindlauf: baut die genannten Häuser ohne Verfall und gibt ihre Offenheit als JSON aus. */
const REFERENZ = ARGS.includes('--referenz') ? ARGS[ARGS.indexOf('--referenz') + 1].split(',').map(Number) : undefined;
/** Ab diesem Anteil offenen Himmels gilt ein Haus als offen. */
const OFFEN_AB = 0.02;
/** So viel darf ein bekannter Baufehler wachsen: ein Strahl. */
const OFFEN_SPIEL = 1.01 / STRAHLEN;
const TOP = Number(ARGS[ARGS.indexOf('--top') + 1]) || 8;
const VERTEILUNG = ARGS.includes('--verteilung');

/**
 * Toleranz in Metern. Bewusst grosszügig für den **ersten** Lauf: Erst die Verteilung
 * lesen, dann die Schwelle setzen — eine erfundene Schwelle misst die Erfindung.
 */
const TOLERANZ = 0.30;

/**
 * Wieviel ein Wasservertex über dem Spiegel stehen darf (D162). Gesetzt nach der
 * Verteilung, nicht erfunden: Der grösste **gewollte** Aufschlag ist `FALL_HUB.kopf`
 * mit 0,15 m, der Bach liegt konstant 0,06 m über der Sohle.
 */
const WASSER_TOLERANZ = 0.20;

/**
 * Wieviel Luft eine Marke zum Rand braucht (D162).
 *
 * Die bbox allein ist das falsche Mass: Die Figur wird bei `feld/2 − 1,5 m` geklemmt,
 * und ein Fundstück löst erst bei 9 m Abstand aus. `kalkbruch` lag bei x = 1.983 von
 * 1.984 — innerhalb der bbox, also grün, und trotzdem ein Stein, der an der
 * unsichtbaren Wand klebt. Gemessen wird deshalb gegen die **begehbare** Fläche mit
 * Zugabe, damit um die Marke herum noch Boden steht.
 */
const MARKE_RAND = 15;

// Erst die Adresse, dann die Weltmodule: Ihre Schalter sind Konstanten.
const spiel = await ladeSpielwelt(REGION, REFERENZ ? 'weltverfall=0&hausheil=1' : '');
const { welt, feld, boden, nachWelt } = spiel;
const { spiegelAufFlaeche } = await import('../src/world/lod.js');
const { abstandZumRing } = await import('../src/world/hausplanum.js');
const { baueWasserKachel, baueFallKachel } = await import('../src/world/baender.js');

if (REFERENZ) {
  const offen = REFERENZ.map(i => {
    const geo = spiel.baueHaus(i);
    const befund = geo && lochprobe(geo, welt.gebaeude[i].punkte.map(nachWelt), boden.hoeheAn);
    geo?.dispose();
    return [i, befund && 'offen' in befund ? befund.offen : null];
  });
  console.log(JSON.stringify(Object.fromEntries(offen)));
  process.exit(0);
}

let blocker = 0;
const zeile = (s: string) => console.log(s);
/** `Math.max(...liste)` sprengt bei über 100.000 Werten den Aufrufstapel. */
const groesster = (xs: readonly number[]) => xs.reduce((a, b) => Math.max(a, b), -Infinity);
const p = (xs: number[], q: number) =>
  xs.length ? xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] : NaN;

/** Bekannte Befunde je Region und Klasse: Kennung und Größe. */
const BESTAND_PFAD = fileURLToPath(new URL('./geometrie-bestand.json', import.meta.url));
const BESTAND: Record<string, Record<string, Record<string, number>>> = JSON.parse(readFileSync(BESTAND_PFAD, 'utf8'));
const heute: Record<string, Record<string, number>> = {};
interface Befund { id: string; wert: number; text: string }

/** Rot bei jedem Befund, der nicht im Bestand steht oder dort um mehr als `spiel` kleiner war. */
function gegenBestand(klasse: string, name: string, befunde: readonly Befund[], spiel: number) {
  const alt = BESTAND[REGION]?.[klasse] ?? {};
  const neu = befunde.filter(b => b.wert > (alt[b.id] ?? -Infinity) + spiel);
  const behoben = Object.keys(alt).filter(id => !befunde.some(b => b.id === id));
  heute[klasse] = Object.fromEntries(befunde.map(b => [b.id, +b.wert.toFixed(4)]));
  if (neu.length) blocker++;
  zeile(`  ${neu.length ? '✗' : '✓'} ${name}: ${befunde.length ? `${befunde.length}, ${neu.length ? neu.length + ' neu oder größer' : 'alle bekannt'}` : 'keine'}`);
  for (const b of [...neu].sort((a, b) => b.wert - a.wert).slice(0, TOP)) zeile(`      ${b.text}`);
  if (behoben.length) zeile(`      behoben, mit --bestand austragen: ${behoben.join(' ')}`);
}

// ------------------------------------------------------- W1: Gebäude auf Boden

/**
 * Für jedes Gebäude: die Geländehöhe unter dem Grundriss gegen die gebaute Geometrie.
 *
 * Zwei Masse, weil zwei Fehler möglich sind:
 * - **Lücke** = tiefster Geländepunkt unter dem Haus − tiefster Hauspunkt.
 *   Positiv heisst: unter dem Haus ist Luft, es **schwebt**.
 * - **Einsenkung** = höchster Geländepunkt unter dem Haus − tiefster Hauspunkt.
 *   Ein Stück davon ist Absicht (die Schürze greift bergseitig ins Gelände), zu viel
 *   heisst, das Haus **versinkt**. Wieviel „zu viel" ist, sagt die Verteilung.
 */
function pruefeGebaeude(jeHaus: (i: number, g: Weltdaten['gebaeude'][number], geo: THREE.BufferGeometry) => void) {
  const luecken: number[] = [], senkungen: number[] = [], ueberstaende: number[] = [];
  const schlimmste: { i: number; art: string; ecken: number; luecke: number; senkung: number; ueberstand: number; hoehe: number; x: number; z: number }[] = [];
  const luft: number[] = [];
  const inDerLuft: { x: number; z: number; d: number }[] = [], vorbauten: { x: number; z: number; d: number }[] = [];
  let ohneGeometrie = 0, ersetzt = 0;

  for (const [i, g] of welt.gebaeude.entries()) {
    if (spiel.ersetzt.has(i)) { ersetzt++; continue; }
    const geo = spiel.baueHaus(i);
    if (!geo) { ohneGeometrie++; continue; }
    geo.computeBoundingBox();
    const hausMin = geo.boundingBox!.min.y;
    const hausMax = geo.boundingBox!.max.y;

    /**
     * **Nur unter dem Haus abtasten** (D162).
     *
     * Vorher: Ecken plus ein 5×5-Raster über der **Hüllbox**. Bei einem L- oder
     * Winkelgrundriss liegt ein Teil dieser Rasterpunkte neben dem Haus, und am
     * Hang ist „neben dem Haus" mehrere Meter höher. Der Prüfer mass damit den
     * Hang und schrieb ihn dem Haus als Einsenkung zu.
     *
     * Jetzt: die **Wandlinie** alle 1,5 m (dieselbe Abtastung, mit der der
     * Generator den Sockel setzt — Prüfer und Bauer reden so über dasselbe) plus
     * die Rasterpunkte, die wirklich im Grundriss liegen.
     */
    const punkte = g.punkte.map(nachWelt);
    const xs = punkte.map(q => q[0]), zs = punkte.map(q => q[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const proben: [number, number][] = [];
    // Häuser mit Teilkörpern aus LoD2 stehen auf deren Umriss, nicht auf dem aus OSM (D1082).
    for (const ring of spiel.umrisse(i)) for (let k = 0; k < ring.length - 1; k++) {
      const [ax, az] = ring[k], [bx, bz] = ring[k + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
      for (let i = 0; i <= n; i++)
        proben.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    }
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const x = x0 + (x1 - x0) * i / 4, z = z0 + (z1 - z0) * j / 4;
      if (innen(punkte, x, z)) proben.push([x, z]);
    }

    let bodenMin = Infinity, bodenMax = -Infinity;
    for (const [x, z] of proben) {
      // `tiefsteFlaeche` ist das, worauf die Szene setzt: die tiefste Geländefläche
      // über alle LOD-Stufen, damit ein Haus beim Stufenwechsel nicht in die Luft kommt.
      const h = boden.tiefsteFlaeche(x, z);
      bodenMin = Math.min(bodenMin, h); bodenMax = Math.max(bodenMax, h);
    }
    /**
     * **Haus und Vorbau getrennt** (D740). Eine Freitreppe steht auf dem Boden vor dem Haus, und der darf tiefer
     * liegen als jeder Punkt der Wandlinie. Ihr Fuss zählt deshalb gegen das Gelände an seiner eigenen Stelle.
     * Das Haus selbst sind die Punkte im Grundriss oder bis 0,3 m davor.
     */
    const pos = geo.getAttribute('position');
    let hausUnten = Infinity;
    /** Tiefster Eckpunkt je Stelle: Trittkanten liegen mit Absicht über dem Boden, ihr Fuss nicht. */
    const fuesse = new Map<string, { x: number; y: number; z: number }>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (y >= hausUnten && y >= bodenMin) continue;
      if (abstandZumRing(x, z, punkte) <= .3) { hausUnten = Math.min(hausUnten, y); continue; }
      if (y >= bodenMin) continue;
      const ort = `${Math.round(x * 20)},${Math.round(z * 20)}`, bisher = fuesse.get(ort);
      if (!bisher || y < bisher.y) fuesse.set(ort, { x, y, z });
    }
    for (const { x, y, z } of fuesse.values()) {
      const d = y - boden.hoeheAn(x, z);
      if (d > TOLERANZ) vorbauten.push({ x, z, d });
    }
    if (!Number.isFinite(hausUnten)) hausUnten = hausMin;
    /** Luft unter der Wand. Die Lücke darunter sieht nur Häuser, die zu tief reichen; ein gehobenes Haus fiel durch. */
    luft.push(hausUnten - bodenMin);
    if (hausUnten - bodenMin > TOLERANZ) inDerLuft.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, d: hausUnten - bodenMin });
    const luecke = bodenMin - hausUnten;
    const senkung = bodenMax - hausMin;
    /**
     * **Überstand**: wieviel vom Haus bergseitig noch über dem Gelände steht.
     * Die Einsenkung allein sagt nichts — an einem Steilhang greift die Schürze
     * naturgemäss tief. Entscheidend ist, ob oben noch ein Haus zu sehen ist.
     */
    const ueberstand = hausMax - bodenMax;
    luecken.push(luecke); senkungen.push(senkung); ueberstaende.push(ueberstand);
    schlimmste.push({ i, art: g.art, ecken: g.punkte.length - 1, luecke, senkung, ueberstand,
                      hoehe: hausMax - hausMin, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
    jeHaus(i, g, geo);
    geo.dispose();
  }

  zeile(`\n[W1 Gebäude]  ${welt.gebaeude.length} Grundrisse geprüft (Grundgesamtheit)`);
  if (ersetzt) zeile(`  · ${ersetzt} durch ein Hof-Modell ersetzt`);
  if (ohneGeometrie) zeile(`  · ${ohneGeometrie} ohne Geometrie (zu klein, wird nicht gebaut)`);
  zeile(`  Lücke unter dem Haus (positiv = schwebt):  p50 ${p(luecken, .5).toFixed(2)} m · p90 ${p(luecken, .9).toFixed(2)} m · max ${groesster(luecken).toFixed(2)} m`);
  zeile(`  Luft unter der Wand:                       p50 ${p(luft, .5).toFixed(2)} m · max ${groesster(luft).toFixed(2)} m`);
  zeile(`  Einsenkung bergseitig:                     p50 ${p(senkungen, .5).toFixed(2)} m · p90 ${p(senkungen, .9).toFixed(2)} m · max ${groesster(senkungen).toFixed(2)} m`);
  zeile(`  Überstand bergseitig (was rausschaut):     p50 ${p(ueberstaende, .5).toFixed(2)} m · p10 ${p(ueberstaende, .1).toFixed(2)} m · min ${Math.min(...ueberstaende).toFixed(2)} m`);
  const versunken = schlimmste.filter(s => s.ueberstand < 1.5);
  const ganz = schlimmste.filter(s => s.ueberstand <= 0);
  if (versunken.length) {
    blocker++;
    zeile(`  ✗ ${versunken.length} Gebäude schauen bergseitig weniger als 1,5 m heraus, davon ${ganz.length} gar nicht mehr`);
    for (const s of versunken.sort((a, b) => a.ueberstand - b.ueberstand).slice(0, TOP))
      zeile(`      ${s.art.padEnd(10)} bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — ${s.hoehe.toFixed(1)} m hoch, davon ${s.senkung.toFixed(1)} m im Berg, Überstand ${s.ueberstand.toFixed(2)} m`);
  } else {
    zeile('  ✓ jedes Gebäude schaut bergseitig über 1,5 m heraus');
  }
  gegenBestand('sockel', `Sockel über ${TOLERANZ} m neben dem Boden`, schlimmste.filter(s => s.luecke > TOLERANZ)
    .map(s => ({ id: String(s.i), wert: s.luecke, text: `Haus ${s.i} (${s.art}) bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — ${s.luecke.toFixed(2)} m` })), .01);
  for (const [liste, text] of [[inDerLuft, 'Gebäude haben Luft unter der Wand'], [vorbauten, 'Eckpunkte von Freitreppen ohne Boden']] as const) {
    if (!liste.length) { zeile(`  ✓ keine ${text}`); continue; }
    blocker++;
    zeile(`  ✗ ${liste.length} ${text}`);
    for (const s of [...liste].sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, TOP)) zeile(`      bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — ${s.d.toFixed(2)} m`);
  }
  if (VERTEILUNG) {
    zeile('  Einsenkung, tiefste 12:');
    for (const s of schlimmste.sort((a, b) => b.senkung - a.senkung).slice(0, 12))
      zeile(`      ${s.art.padEnd(8)} bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — ${s.senkung.toFixed(2)} m unter Grat`);
  }
}

// --------------------------------------------- W3: geschlossene Körper, Umlauf

type Haus = { i: number; art: string; x: number; z: number; offen: number | null; umgedreht: number };

/** Dieselben Häuser ohne Verfall, in einem eigenen Prozess: Die Schalter sind Konstanten der Module. */
function ohneVerfall(nummern: readonly number[]): Promise<Record<string, number | null>> {
  if (!nummern.length) return Promise.resolve({});
  return new Promise((ok, fehler) => {
    const kind = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), REGION, '--referenz', nummern.join(',')],
      { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    kind.stdout.on('data', stueck => { text += stueck; });
    kind.on('error', fehler);
    kind.on('close', code => code ? fehler(Error('Vergleichslauf ohne Verfall endet mit ' + code)) : ok(JSON.parse(text)));
  });
}

/** Misst jedes Haus, während W1 es ohnehin gebaut hat (D880, vorher wurde jedes zweimal gebaut), und berichtet danach. */
function koerperpruefung() {
  let entartet = 0;
  const offenheiten: number[] = [], haeuser: Haus[] = [];
  const miss = (i: number, g: Weltdaten['gebaeude'][number], geo: THREE.BufferGeometry) => {
    const { gleichlauf } = kantenbilanz(geo);
    const poly = g.punkte.map(nachWelt);
    const befund = lochprobe(geo, poly, boden.hoeheAn);
    // `null`: Über dem Auge ist kein Dach mehr.
    const offen = 'offen' in befund ? befund.offen : null;
    if ('nichtPruefbar' in befund && befund.nichtPruefbar === 'grundriss') entartet++;
    else if (offen !== null) offenheiten.push(offen);
    haeuser.push({ i, art: g.art, offen, umgedreht: gleichlauf,
      x: Math.round(poly.reduce((s, q) => s + q[0], 0) / poly.length), z: Math.round(poly.reduce((s, q) => s + q[1], 0) / poly.length) });
  };
  const berichte = async () => {
    const istOffen = (o: number | null | undefined) => o === null || (o ?? 0) > OFFEN_AB;
    const auffaellig = haeuser.filter(h => istOffen(h.offen));
    const heil = await ohneVerfall(auffaellig.map(h => h.i));
    const baufehler = auffaellig.filter(h => istOffen(heil[h.i])), verfall = auffaellig.filter(h => !baufehler.includes(h));
    const umgedreht = haeuser.filter(h => h.umgedreht > 0);
    const wert = (o: number | null) => o ?? 1;
    const satz = (h: Haus) => `Haus ${h.i} (${h.art}) bei ${h.x},${h.z}`;

    zeile(`\n[W3 Körper]   ${haeuser.length} Gebäude mit ${STRAHLEN} Strahlen von innen geprüft (Grundgesamtheit)`);
    if (entartet) zeile(`  · ${entartet} nicht prüfbar (entarteter Grundriss)`);
    zeile(`  Offener Himmel von innen:     p50 ${(p(offenheiten, .5) * 100).toFixed(1)} % · p90 ${(p(offenheiten, .9) * 100).toFixed(1)} % · max ${(groesster(offenheiten) * 100).toFixed(1)} %`);
    zeile(`  Offen über ${OFFEN_AB * 100} %:               ${auffaellig.length} Gebäude, davon ${verfall.length} nur durch Verfall (${verfall.filter(h => h.offen === null).length} ohne Dach über dem Auge)`);

    gegenBestand('offen', 'Baufehler, offen auch ohne Verfall', baufehler.map(h => ({ id: String(h.i), wert: wert(h.offen),
      text: `${satz(h)} — ${h.offen === null ? 'kein Dach über dem Auge' : `${(h.offen * 100).toFixed(1)} % offen`}` })), OFFEN_SPIEL);
    gegenBestand('umgedreht', 'Umgedrehte Flächen (G-128)', umgedreht.map(h => ({ id: String(h.i), wert: h.umgedreht,
      text: `${satz(h)} — ${h.umgedreht} Kanten` })), 0);

    if (ARGS.includes('--liste')) {
      const gruppe = (liste: readonly Haus[]) => [...liste].sort((a, b) => wert(b.offen) - wert(a.offen))
        .map(h => ({ haus: h.i, art: h.art, x: h.x, z: h.z, ort: welt.gebaeude[h.i].punkte[0], offen: h.offen, ohneVerfall: heil[h.i], umgedreht: h.umgedreht }));
      writeFileSync(ARGS[ARGS.indexOf('--liste') + 1], JSON.stringify({ region: REGION, baufehler: gruppe(baufehler), verfall: gruppe(verfall), umgedreht: gruppe(umgedreht) }, null, 1) + '\n');
    }
  };
  return { miss, berichte };
}

// ------------------------------------------------ W4: Wasser liegt in seinem Bett

/**
 * Jeder Vertex der Wasser- und Fallgeometrie gegen den **Wasserspiegel** an derselben
 * Stelle. Gemessen auf LOD 0, weil das Band auf der feinsten Stufe gebaut wird.
 *
 * ## Warum nicht gegen das Gelände (D162)
 *
 * Bis hierher stand `d = y - hoeheAufFlaeche(...)`, und das **konnte nie grün werden**:
 * Seit D63 wird das Bett aus dem Höhenfeld geschnitten, `feld.hoehe` ist im Bach also
 * die **Sohle** und der Spiegel liegt eine Bettiefe darüber. Die Schwelle von 1,0 m lag
 * unter den gesetzten Tiefen (`TIEFE.river` 1,6 m, stehendes Wasser 2,4 m) — der
 * Prüfer meldete die **Absicht** als Fehler. Der p50 von 0,19 m war schlicht die
 * mittlere Bettiefe, nicht Schweben. Das ist N6 in Reinform: Die Messung traf die
 * Sache nicht.
 *
 * Gemessen wird jetzt der Abstand zwischen der **gebauten Vertexhöhe** und dem
 * Spiegel **an genau dieser Stelle**. Das ist kein Zirkelschluss, sondern genau die
 * Frage, an der die Fallgeometrie scheiterte: Sie tastete den Spiegel auf der
 * Mittellinie ab und setzte den Vertex 2 m quer daneben. Was der Prüfer damit **nicht**
 * mehr sieht: einen Fehler in `spiegelAufFlaeche` selbst. Dafür ist er blind, und das
 * gehört hierhergeschrieben statt beschwiegen.
 *
 * Schwelle 0,20 m — knapp über `FALL_HUB.kopf` (0,15 m), dem grössten gewollten
 * Aufschlag. `WASSER_UEBER_GRUND` beim Bach liegt bei 0,06 m.
 */
function pruefeWasser() {
  const satz = spiel.baender();
  const kacheln = spiel.kacheln();
  const ueber: number[] = [];
  const jeArt: Record<string, number[]> = { bach: [], fall: [] };
  const schlimmste: { x: number; z: number; d: number; art: string }[] = [];
  let kachelnMitWasser = 0, vertices = 0, draussen = 0;

  for (const k of kacheln) {
    for (const [art, bauen] of [['bach', baueWasserKachel], ['fall', baueFallKachel]] as const) {
      const geo = bauen(feld, satz, k, 0);
      if (!geo) continue;
      kachelnMitWasser++;
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        // Ausserhalb der Region ist jede Höhe erfunden (das Höhenfeld klemmt die
        // Randspalte nach aussen). Getrennt zählen statt gegen Fiktion messen.
        if (Math.abs(x) > feld.breiteMeter / 2 || Math.abs(z) > feld.tiefeMeter / 2) { draussen++; continue; }
        const d = y - spiegelAufFlaeche(feld, x, z);
        vertices++;
        ueber.push(d); jeArt[art].push(d);
        if (d > WASSER_TOLERANZ) schlimmste.push({ x, z, d, art });
      }
      geo.dispose();
    }
  }

  const schwebend = ueber.filter(d => d > WASSER_TOLERANZ).length;
  zeile(`\n[W4 Wasser]   ${kachelnMitWasser} Kacheln mit Wasser, ${vertices} Vertices geprüft (Grundgesamtheit, LOD 0)`);
  if (!vertices) { zeile('  (kein Wasser gebaut)'); return; }
  if (draussen) zeile(`  ! ${draussen} Vertices ausserhalb der Region (nicht messbar, Gelände dort extrapoliert)`);
  zeile(`  Höhe über Spiegel:  p50 ${p(ueber, .5).toFixed(2)} m · p90 ${p(ueber, .9).toFixed(2)} m · p99 ${p(ueber, .99).toFixed(2)} m · max ${groesster(ueber).toFixed(2)} m`);
  for (const art of ['bach', 'fall'] as const) {
    const a = jeArt[art];
    if (a.length) zeile(`    ${art.padEnd(5)} ${String(a.length).padStart(6)} Vertices — p50 ${p(a, .5).toFixed(2)} m · p99 ${p(a, .99).toFixed(2)} m · max ${groesster(a).toFixed(2)} m`);
  }
  zeile(`  Anteil über ${WASSER_TOLERANZ} m:  ${(schwebend / vertices * 100).toFixed(1)} %  (${schwebend} Vertices)`);
  const gruppen = new Map<string, { d: number; x: number; z: number; n: number }>();
  for (const s of schlimmste) {
    const k = `${Math.round(s.x / 40)}:${Math.round(s.z / 40)}:${s.art}`;
    const v = gruppen.get(k);
    if (!v || s.d > v.d) gruppen.set(k, { d: s.d, x: s.x, z: s.z, n: (v?.n ?? 0) + 1 });
    else v.n++;
  }
  gegenBestand('wasser', `Stellen mit Wasser über ${WASSER_TOLERANZ} m über seinem Spiegel`, [...gruppen].map(([id, v]) => ({ id, wert: v.d,
    text: `bei ${v.x.toFixed(0)},${v.z.toFixed(0)} — ${v.d.toFixed(2)} m (${v.n} Vertices im Umkreis)` })), .02);
}

// --------------------------------------------- W1b: Orte und Fundstellen auf Boden

function pruefeMarken() {
  const inhalt = (ordner: string) =>
    readdirSync(`content/${ordner}`).filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(readFileSync(`content/${ordner}/${f}`, 'utf8')));
  // Die begehbare Fläche, nicht die bbox: `RegionsSzene` klemmt die Figur bei 1,5 m
  // vor der Kante. Eine Marke, die die Figur nicht erreicht, ist keine Marke.
  const halbB = feld.breiteMeter / 2 - 1.5 - MARKE_RAND;
  const halbT = feld.tiefeMeter / 2 - 1.5 - MARKE_RAND;
  let geprueft = 0;
  const daneben: string[] = [];
  for (const ordner of ['orte', 'fragmente']) {
    for (const o of inhalt(ordner)) {
      // Marken anderer Regionen stehen in deren Metern (ADR-0014) und brauchen einen Lauf über ihre Welt (G-144).
      if (!o.ort || o.region !== REGION) continue;
      const [x, z] = nachWelt(o.ort);
      geprueft++;
      if (Math.abs(x) > halbB || Math.abs(z) > halbT) {
        const raus = Math.max(Math.abs(x) - halbB, Math.abs(z) - halbT);
        daneben.push(`${o.id} bei ${x.toFixed(0)},${z.toFixed(0)} — ${raus.toFixed(0)} m zu weit draussen`);
      }
    }
  }
  zeile(`\n[W5 Marken]   ${geprueft} Orte und Fundstellen geprüft (Grundgesamtheit)`);
  zeile(`  Begehbar bis ±${halbB.toFixed(0)} · ±${halbT.toFixed(0)} m (Rand ${MARKE_RAND} m eingerechnet)`);
  if (daneben.length) {
    blocker++;
    zeile(`  ✗ ${daneben.length} nicht erreichbar:`);
    for (const d of daneben) zeile(`      ${d}`);
  } else {
    zeile('  ✓ jede Marke steht auf begehbarem Boden');
  }
}

zeile('\nGeometrie-Tor — ADR-0005 W1/W3/W4/W5');
zeile(`Region ${REGION} im Spielstand: ${welt.gebaeude.length} Gebäude · ${feld.breiteMeter.toFixed(0)}×${feld.tiefeMeter.toFixed(0)} m`);
const koerper = koerperpruefung();
pruefeGebaeude(koerper.miss);
await koerper.berichte();
pruefeWasser();
pruefeMarken();
if (ARGS.includes('--bestand')) {
  BESTAND[REGION] = heute;
  writeFileSync(BESTAND_PFAD, JSON.stringify(BESTAND, null, 1) + '\n');
  zeile('\nBestand eingetragen: tools/geometrie-bestand.json');
}
zeile(`\n${blocker} Blocker\n`);
process.exit(blocker ? 1 : 0);
