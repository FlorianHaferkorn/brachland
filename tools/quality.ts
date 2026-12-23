/**
 * BRACHLAND — Qualitätstor
 *
 * Prüft nicht "ist es gültig?" (das macht validate.ts), sondern "ist es gut genug?".
 * Läuft in CI und blockt den Merge. Jede Schwelle ist begründet und änderbar —
 * aber nur bewusst, nicht im Vorbeigehen.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { effektivitaet, schadensfaktor, ELEMENTE, BAND } from '../src/data/schema.js';
import { VARIANTEN, propPfad } from '../src/world/props.js';
import * as THREE from 'three';
import { WEGBELAG, zerlegeBaender, baueGartenKachel } from '../src/world/baender.js';
import { entpackeWelt } from '../src/world/osm.js';
import { baueGebaeude } from '../src/world/terrain.js';
import { herkunftJson } from './herkunft.js';
import { aufsatzboden, baueHoehenfeld, baueKachelraster } from '../src/world/lod.js';
import { MIT_ANBAU, baueAnbau, saatAusId } from '../src/world/kreaturgestalt.js';
import { baueSpielerTeile } from '../src/spieler/figur.js';

type Befund = { schwere: 'stop' | 'warnung'; bereich: string; text: string };
const befunde: Befund[] = [];
const stop = (bereich: string, text: string) => befunde.push({ schwere: 'stop', bereich, text });
const warn = (bereich: string, text: string) => befunde.push({ schwere: 'warnung', bereich, text });
/**
 * D286: Budgetgrenzen aufgehoben (Flo 15.11.2026: „Budgetgrenzen sind erstmal aufgehoben“, ADR-0016: Zielgerät
 * ist der neue Laptop, nicht mehr M1/Handy). Grössen-Budgets (Kreatur-GLB, Gesamtpaket, Materialien, Dreiecke je
 * Kreatur) melden nur noch als Warnung, damit die Zahl sichtbar bleibt; Herkunft und Lizenz bleiben hart.
 * Zurück: `BUDGET_HART = true`.
 */
const BUDGET_HART = false;
const budget = (bereich: string, text: string) => (BUDGET_HART ? stop : warn)(bereich, text);

// ---------------------------------------------------------------- Schwellen
const BUDGET = {
  trisStandard: 4000,
  trisBoss: 8000,
  trisMax: 8000,
  /**
   * **Die Größe, aus der alles andere folgt: was beim ersten Besuch über die
   * Leitung geht**, komprimiert, in KB.
   *
   * Nicht die Precache-Größe. Die steht bei 2.748 KB, aber Weltdaten sind JSON
   * und komprimieren 2,9-fach; über die Leitung gehen davon 886 KB. Wer die
   * unkomprimierte Zahl budgetiert, budgetiert etwas, das nie jemand überträgt.
   *
   * Gemessen am 20.08.2026, serverseitig gezählt, gzip Stufe 6:
   *
   *   Code + Bündel        373 KB   das Einzige, was das erste Bild aufhält
   *   Weltdaten            456 KB
   *   Weltdaten nochmal    456 KB   → siehe `wirdZweimalGeladen` unten
   *   Prop-Modelle          48 KB
   *   Rest                   8 KB
   *   ausgeliefert       1.382 KB   in 82 Anfragen für 41 Dateien
   *
   * Und die Zeiten, gedrosselt im Browser gemessen — **das erste Bild** braucht
   * nur das Bündel und ist von Kreaturmodellen völlig unberührt:
   *
   *   langsames 3G   8,6 s      schnelles 3G   3,2 s      4G   0,6 s
   *
   * Der Offline-Cache steht später; das ist die Zahl, die hier budgetiert wird.
   * Bei **2 MB** über die Leitung sind das rund 41 s auf langsamem 3G — und der
   * erste Besuch findet fast immer im WLAN statt, danach nie wieder einer.
   *
   * ⚠️ UNKLAR: `Network.emulateNetworkConditions` drosselt die Anfragen des
   * Service Workers nicht mit. Die Zeiten fürs erste Bild sind gemessen, die
   * für den vollständigen Cache aus Bytes durch Durchsatz gerechnet.
   */
  erstladungKB: 2048,

  /**
   * Je Kreatur, roh — **abgeleitet, nicht gesetzt.**
   *
   * Vorher stand hier 120. Das war eine Sperrklinke aus A-6: Die sechs
   * Grathorn-Dateien landeten nach der Reihenfolgekorrektur bei 100–103 KB, und
   * 120 war knapp darüber. Es beschrieb, was ein Asset einmal geschafft hat.
   *
   * Jetzt folgt die Zahl aus `erstladungKB`:
   *
   *   (2048 − 886 fest) / 14 Kreaturen        =  83 KB komprimiert
   *   × 2,3 Kompression (an zwei GLB gemessen) = 191 KB roh
   *
   * Gerundet auf **190**. Die Kette liefert mit `error: 0,01` genau 180 KB
   * (G-89) — das passt, ohne dass an der Zahl gedreht werden musste.
   *
   * Die Umkehrung, falls jemand die Erstladung anders setzen will:
   *
   *   1,5 MB → 107 KB je Kreatur   (31 s auf langsamem 3G)
   *   2,0 MB → 191 KB              (41 s)  ← gesetzt
   *   2,5 MB → 275 KB              (51 s)
   *   3,0 MB → 359 KB              (61 s)
   *
   * Und es skaliert je **Region**: Eine zweite bringt rund 456 KB komprimierte
   * Weltdaten plus ihre eigenen Kreaturen mit. Spätestens dann muss nicht mehr
   * alles in den Precache, sondern die Startregion hinein und der Rest zur
   * Laufzeit — die Zahl hier ändert daran nichts.
   */
  glbKB: 190,

  /**
   * `oental.json` geht beim ersten Besuch **zweimal** über die Leitung: einmal
   * holt es die Anwendung, einmal der Precache. Workbox umgeht dafür bewusst den
   * HTTP-Cache (`cache: 'reload'`), damit keine veraltete Fassung einzementiert
   * wird — gemessen 82 Anfragen für 41 Dateien, auch mit `max-age=3600`.
   *
   * Kostet 456 KB von 1.382, also **ein Drittel der Erstladung**. Zu beheben
   * wäre es, indem `world/*.json` aus dem Precache fällt und stattdessen eine
   * Laufzeitregel (CacheFirst) bekommt: Dann füllt der Griff der Anwendung den
   * Cache, und offline ist es ab dem ersten Start trotzdem da. Der Preis ist die
   * Garantie — precached ist es nach der Installation sicher da, laufzeitgecacht
   * erst, nachdem die Anwendung es einmal angefragt hat.
   */
  wirdZweimalGeladen: 456,

  paketMB: 60,           // Gesamtpaket im Service-Worker-Cache
  texturPx: 1024,
  beschreibungMin: 40,   // keine Platzhaltertexte
  ungebundeneVertexQuote: 0.05,
};

// ------------------------------------------------------- 1. Inhaltstiefe
const kreaturen = readdirSync('content/creatures')
  .filter(f => f.endsWith('.json'))
  .map(f => ({ f, k: JSON.parse(readFileSync(join('content/creatures', f), 'utf8')) }));

for (const { f, k } of kreaturen) {
  if (!k.beschreibung || k.beschreibung.length < BUDGET.beschreibungMin)
    stop('Inhalt', `${f}: Beschreibung fehlt oder ist ein Platzhalter (<${BUDGET.beschreibungMin} Zeichen)`);
  if (/TODO|TBD|xxx|placeholder/i.test(JSON.stringify(k)))
    stop('Inhalt', `${f}: enthält Platzhalter-Marker`);
  if ((k.zielTris ?? 4000) > BUDGET.trisMax)
    budget('Assets', `${f}: zielTris ${k.zielTris} über Budget ${BUDGET.trisMax}`);

  // Werteprogression: Zuwachs je Stufe muss im Korridor liegen
  for (let i = 1; i < k.stufen.length; i++) {
    const a = k.stufen[i - 1].werte, b = k.stufen[i].werte;
    const summe = (w: any) => w.kp + w.ang + w.ver + w.ini;
    const faktor = summe(b) / summe(a);
    if (faktor < 1.15) warn('Balance', `${f}: Stufe ${i + 1} nur ${((faktor - 1) * 100).toFixed(0)} % stärker — zu flach`);
    if (faktor > 1.45) stop('Balance', `${f}: Stufe ${i + 1} ${((faktor - 1) * 100).toFixed(0)} % stärker — Sprung zu groß`);
  }

  // Designregel: genau EIN Biotech-Merkmal
  if (k.merkmal.includes(' und ') || k.merkmal.includes(','))
    stop('Design', `${f}: mehr als ein Merkmal — verstößt gegen die Designregel`);
}

// -------------------------------------------- 2. Roster-Deckung je Region
const regionen = existsSync('content/regions')
  ? readdirSync('content/regions').filter(f => f.endsWith('.json'))
  : [];
for (const rf of regionen) {
  const r = JSON.parse(readFileSync(join('content/regions', rf), 'utf8'));
  const elemente = new Set<string>();
  for (const id of r.kreaturen ?? []) {
    const k = kreaturen.find(x => x.k.id === id)?.k;
    if (!k) { stop('Inhalt', `${rf}: Kreatur '${id}' existiert nicht`); continue; }
    k.elemente.forEach((e: string) => elemente.add(e));
  }
  if (elemente.size < 4)
    stop('Balance', `${rf}: nur ${elemente.size} Elemente vertreten — Region wird eintönig (min. 4)`);

  // Der Regent muss konterbar sein
  const regent = existsSync(`content/regenten/${r.regent}.json`)
    ? JSON.parse(readFileSync(`content/regenten/${r.regent}.json`, 'utf8')) : null;
  if (regent) {
    // Elemente der Nachbarregionen (ADR-0014): Wer hinübergeht, bringt sein Team mit. Das Fahlmoos
    // ist so gebaut, dass Frost aus dem Œntal kommen muss (D246) — ein Konter nur von dort ist ein
    // Engpass mit Absicht, keiner ganz ohne Konter bleibt ein Blocker.
    const nebenan = new Set<string>();
    for (const n of r.nachbarn ?? []) {
      const nr = existsSync(`content/regions/${n.region}.json`)
        ? JSON.parse(readFileSync(`content/regions/${n.region}.json`, 'utf8')) : null;
      for (const id of nr?.kreaturen ?? []) kreaturen.find(x => x.k.id === id)?.k.elemente.forEach((e: string) => nebenan.add(e));
    }
    // Konterbar heisst: der Angriff trifft die Phase mindestens doppelt, gerechnet wie die Engine
    // (Produkt über die Typen). Vorher musste jedes Element einzeln 2× liegen — bei einer Doppelphase
    // verlangte das 4×, und die flache Schlussphase der Brutmutter (D246) galt als unkonterbar.
    const trifft = (e: string, ph: any) => schadensfaktor(e as any, ph.elemente) >= 2;
    for (const [i, ph] of regent.phasen.entries()) {
      const konter = [...elemente].filter(e => trifft(e, ph));
      const mitgebracht = [...nebenan].filter(e => !elemente.has(e) && trifft(e, ph));
      if (konter.length === 0 && mitgebracht.length === 0)
        stop('Balance', `${rf}: Regenten-Phase ${i + 1} (${ph.elemente}) hat KEINEN Konter in der Region oder nebenan`);
      else if (konter.length === 0)
        warn('Balance', `${rf}: Phase ${i + 1} (${ph.elemente}) nur mit mitgebrachtem '${mitgebracht.join("'/'")}' `
          + `aus der Nachbarregion konterbar — bewusst: die zweite Region verlangt ein umgebautes Team (D246)`);
      else if (konter.length === 1)
        warn('Balance', `${rf}: Phase ${i + 1} nur über '${konter[0]}' konterbar`
          + (konter[0] === 'frost'
            ? ' — bewusst: der zweite Konter wäre Brand, und Brand gehört ins Aschefeld (Roster Kap. 1)'
            : ' — bewusst als Engpass?'));
    }
  }

  /**
   * Brand-Sperre für Kapitel 1.
   *
   * `brand` hat im Œntal 0 Kreaturen und 0 Moves. Das sah beim Zählen wie eine
   * Lücke aus und ist eine **Entscheidung**: `BRACHLAND_Roster_Kapitel1.md` sagt
   * „Brand existiert in Kapitel 1 nicht" und nennt den Preis, wenn man sie kippt —
   * „sonst verliert das Aschefeld sein Alleinstellungsmerkmal". Der Engpass bei
   * Flussvater-Phase 2 ist die gewollte Folge, nicht ein Nebeneffekt.
   *
   * Diese Prüfung steht hier, weil eine Entscheidung, die nur in einem Dokument
   * steht, beim nächsten Inhaltsschub ohne Absicht gekippt wird: Man legt eine
   * Linie an, die Matrix bleibt ausgewogen, `validate` bleibt grün, und niemand
   * sieht, dass gerade das Alleinstellungsmerkmal einer späteren Region ausgegeben
   * wurde. Wer Brand hier wirklich will, ändert erst das Roster-Dokument und dann
   * diese Zeile — in dieser Reihenfolge.
   */
  if (rf === 'oental.json' && elemente.has('brand'))
    stop('Balance', `${rf}: Brand-Kreatur in Kapitel 1 — Roster_Kapitel1.md schließt das aus `
      + `(„sonst verliert das Aschefeld sein Alleinstellungsmerkmal"). Erst das Dokument ändern, dann diese Prüfung`);
}

// ------------------------------------------------------ 3. Asset-Budgets
// **`public/creatures`, nicht `assets`.** Die Modelle gehen ins Bundle, also
// zaehlt der Ordner, der ausgeliefert wird. Bis zum 31.08.2026 stand hier
// `assets/creatures` — der Ordner war leer, und das Tor meldete deshalb „kein
// Kreaturenmodell", waehrend fuenf davon im Spiel standen.
if (existsSync('public/creatures')) {
  let gesamt = 0;
  for (const f of readdirSync('public/creatures').filter(f => f.endsWith('.glb'))) {
    const kb = statSync(join('public/creatures', f)).size / 1024;
    gesamt += kb;
    if (kb > BUDGET.glbKB) budget('Assets', `${f}: ${kb.toFixed(0)} KB über Budget ${BUDGET.glbKB} KB`);
  }
  if (gesamt / 1024 > BUDGET.paketMB)
    budget('Assets', `Gesamtpaket ${(gesamt / 1024).toFixed(1)} MB über ${BUDGET.paketMB} MB — Offline-Cache gefährdet`);
} else warn('Assets', 'kein Kreaturenmodell — offener Posten, nicht mehr Absicht: ADR-0002 ist seit dem '
  + '16.08.2026 erfüllt und die Stilreferenz steht. Es fehlen Rohmodelle (G-119, G-120)');

/**
 * Jedes Kreaturmodell braucht eine Herkunftszeile.
 *
 * Seit D107 stehen unter `public/creatures` auch **CC-BY**-Modelle, und CC-BY
 * verlangt die Namensnennung. Ohne Eintrag in `assets/HERKUNFT.md` wäre die
 * Lizenzbedingung nicht erfüllt — das ist kein Schönheitsfehler, sondern ein
 * Rechtsmangel, und deshalb ein **Blocker**.
 *
 * Geprüft wird in beide Richtungen: Eine Datei ohne Zeile bliebe unbelegt, eine
 * Zeile ohne Datei würde Herkunft für etwas behaupten, das es nicht gibt.
 */
if (existsSync('public/creatures')) {
  const dateien = readdirSync('public/creatures').filter(f => f.endsWith('.glb'));
  // `public/herkunft.json` muss die Tabelle sein (D127): Das Menü zeigt die
  // Namensnennung aus dieser Datei, und eine veraltete Kopie waere eine falsche
  // Nennung — schlimmer als keine.
  if (existsSync('assets/HERKUNFT.md')) {
    const soll = herkunftJson();
    const ist = existsSync('public/herkunft.json') ? readFileSync('public/herkunft.json', 'utf8') : '';
    if (soll !== ist) stop('Assets', 'public/herkunft.json ist nicht die Tabelle aus assets/HERKUNFT.md — npm run herkunft');
  }
  const herkunft = existsSync('assets/HERKUNFT.md')
    ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  if (!herkunft) {
    stop('Assets', `${dateien.length} Kreaturmodelle, aber keine assets/HERKUNFT.md`);
  } else {
    const ohne = dateien.filter(f => !herkunft.includes(f));
    if (ohne.length)
      stop('Assets', `ohne Herkunftsangabe: ${ohne.join(', ')} — CC-BY verlangt die Nennung`);
    // Rückrichtung: Zeilen, die auf nichts zeigen.
    const genannt = [...herkunft.matchAll(/`([a-z0-9-]+\.glb)`/g)].map(m => m[1]);
    const figuren = [
      ...(existsSync('public/figuren') ? readdirSync('public/figuren') : []),
      ...(existsSync('public/figuren/kampf') ? readdirSync('public/figuren/kampf') : []),
      ...(existsSync('public/figuren/bewohner') ? readdirSync('public/figuren/bewohner') : []),
      ...(existsSync('public/creatures/kampf') ? readdirSync('public/creatures/kampf').map(f => `kampf/${f}`) : []),
    ];
    const tot = genannt.filter(n => !dateien.includes(n) && !figuren.includes(n));
    if (tot.length)
      warn('Assets', `HERKUNFT.md nennt Dateien, die es nicht gibt: ${tot.join(', ')}`);
    if (!ohne.length)
      console.log(`  · [Assets] ${dateien.length} Kreaturmodelle, alle mit Herkunft belegt`);
  }
}

/**
 * Menschen (`public/figuren`, D143): Herkunft, Budget, Attribute.
 *
 * Dieselben drei Fragen wie bei den Kreaturen, mit anderen Antworten: Ein
 * Mensch traegt ein Skin (`JOINTS_0+WEIGHTS_0`), also mehr Attribute, und mit
 * Animationen mehr Bytes — 250 KB je Datei statt 190. Keine UV, keine
 * Normalen (G-131); wer beides mitbringt, hat die Kette umgangen.
 */
if (existsSync('public/figuren')) {
  const dateien = readdirSync('public/figuren').filter(f => f.endsWith('.glb'));
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  const ohne = dateien.filter(f => !herkunft.includes(f));
  if (ohne.length) stop('Menschen', `ohne Herkunftsangabe: ${ohne.join(', ')}`);
  let gesamt = 0;
  for (const f of dateien) {
    const kb = statSync(join('public/figuren', f)).size / 1024;
    gesamt += kb;
    if (kb > 250) stop('Menschen', `${f}: ${kb.toFixed(0)} KB über Budget 250 KB — Animationen kuerzen (menschbau.py) oder packen (menschpack.ts)`);
    const buf = readFileSync(join('public/figuren', f));
    const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    for (const m of g.meshes ?? []) for (const p of m.primitives ?? []) {
      const attr = Object.keys(p.attributes ?? {}).sort().join('+');
      if (attr !== 'COLOR_0+JOINTS_0+POSITION+WEIGHTS_0')
        stop('Menschen', `${f} traegt ${attr} — erlaubt ist COLOR_0+JOINTS_0+POSITION+WEIGHTS_0`);
      // Der Slot der Laufzeitfarben steht in COLOR_0.a (D146) — ohne vierte
      // Komponente laufen `Ort.farben` still ins Leere.
      const farbe = g.accessors?.[p.attributes?.COLOR_0];
      if (farbe && farbe.type !== 'VEC4')
        stop('Menschen', `${f}: COLOR_0 ist ${farbe.type}, nicht VEC4 — der Slot in Alpha fehlt (menschbau.py haengt Alpha an den Shader)`);
    }
    if (!(g.skins?.length) || !(g.animations?.length))
      stop('Menschen', `${f} ohne Skin oder Animation — ein Mensch ohne Rig steht wie ein Pfahl`);
  }
  if (!ohne.length)
    console.log(`  · [Menschen] ${dateien.length} Figuren mit Skin, Animation und Herkunft, zusammen ${gesamt.toFixed(0)} KB`);
}

/**
 * Materialien (`public/material`, D223, ADR-0013): Herkunft je Datei und ein Budget. Die Scans
 * stehen im Precache; 8 MB halten Platz für eine fünfte Schicht, nicht für 2K-Fassungen.
 * D230: 8 → 12 MB. Mit den Textursätzen der Scan-Props (Fels, Holz) stehen 7,9 MB; ohne Anhebung
 * passte kein weiterer Satz (Busch, Figuren). Das Gesamtpaket bleibt am 60-MB-Tor.
 */
if (existsSync('public/material')) {
  const dateien = readdirSync('public/material').filter(f => f.endsWith('.webp'));
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  const ohne = dateien.filter(f => !herkunft.includes(f));
  if (ohne.length) stop('Materialien', `ohne Herkunftsangabe: ${ohne.join(', ')}`);
  const gesamt = dateien.reduce((s, f) => s + statSync(join('public/material', f)).size, 0) / 1024;
  if (gesamt > 12 * 1024) budget('Materialien', `${(gesamt / 1024).toFixed(1)} MB über Budget 12 MB`);
  if (!ohne.length)
    console.log(`  · [Materialien] ${dateien.length} Bilder mit Herkunft, zusammen ${(gesamt / 1024).toFixed(1)} MB`);
  // D598: Atlas der Teil-Axt (eine Karte je Familie, A-74 (6)) 1024² → 2048², Maske 512² → 1024² (R13: 1,7 → 0,9 mm je
  // Texel im Spiel; der Atlas trägt sechs Teile und die Gestalten, 58 % belegt — ≈ 0,4 Mpx je Teil). Gemessen 1.400 KB WebP
  // (Farbe 332, Normal 624, Rauheit 372, Maske 72); Budget 1,6 MB je Familienatlas, hart (lädt nur mit `?axtbau=`).
  const axt = dateien.filter(f => f.startsWith('waffenteile-axt-')).reduce((s, f) => s + statSync(join('public/material', f)).size, 0) / 1024;
  if (axt > 1600) stop('Materialien', `Atlas waffenteile-axt ${axt.toFixed(0)} KB über Budget 1600 KB (D598)`);
  else if (axt) console.log(`  · [Materialien] Atlas waffenteile-axt ${axt.toFixed(0)} KB (Budget 1600 KB, D598)`);
}

/**
 * Kampfton (`public/ton`, D427, ADR-0013): Herkunft je Datei wie bei den Materialien, Budget 400 KB — kurze
 * Opus-Aufnahmen, die im Precache stehen (`vite.config.ts`).
 */
if (existsSync('public/ton/kampf')) {
  const dateien = readdirSync('public/ton/kampf').filter(f => f.endsWith('.ogg'));
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  const ohne = dateien.filter(f => !herkunft.includes(f));
  if (ohne.length) stop('Kampfton', `ohne Herkunftsangabe: ${ohne.join(', ')}`);
  const gesamt = dateien.reduce((s, f) => s + statSync(join('public/ton/kampf', f)).size, 0) / 1024;
  if (gesamt > 400) budget('Kampfton', `${gesamt.toFixed(0)} KB über Budget 400 KB`);
  if (!ohne.length) console.log(`  · [Kampfton] ${dateien.length} Aufnahmen mit Herkunft, zusammen ${gesamt.toFixed(0)} KB`);
}

/** Bodenton (`public/ton/boden`, D579): dieselbe Herkunftspflicht, Budget 250 KB (73 kurze Opus-Aufnahmen, Precache). */
if (existsSync('public/ton/boden')) {
  const dateien = readdirSync('public/ton/boden').filter(f => f.endsWith('.ogg'));
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  const ohne = dateien.filter(f => !herkunft.includes(f));
  if (ohne.length) stop('Bodenton', `ohne Herkunftsangabe: ${ohne.join(', ')}`);
  const gesamt = dateien.reduce((s, f) => s + statSync(join('public/ton/boden', f)).size, 0) / 1024;
  if (gesamt > 250) budget('Bodenton', `${gesamt.toFixed(0)} KB über Budget 250 KB`);
  if (!ohne.length) console.log(`  · [Bodenton] ${dateien.length} Aufnahmen mit Herkunft, zusammen ${gesamt.toFixed(0)} KB`);
}

/** Menüton (`public/ton/menue`, D592): dieselbe Herkunftspflicht, Budget 30 KB (acht kurze Opus-Aufnahmen, Precache). */
if (existsSync('public/ton/menue')) {
  const dateien = readdirSync('public/ton/menue').filter(f => f.endsWith('.ogg'));
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  const ohne = dateien.filter(f => !herkunft.includes(`ton/menue/${f}`));
  if (ohne.length) stop('Menüton', `ohne Herkunftsangabe: ${ohne.join(', ')}`);
  const gesamt = dateien.reduce((s, f) => s + statSync(join('public/ton/menue', f)).size, 0) / 1024;
  if (gesamt > 30) budget('Menüton', `${gesamt.toFixed(0)} KB über Budget 30 KB`);
  if (!ohne.length) console.log(`  · [Menüton] ${dateien.length} Aufnahmen mit Herkunft, zusammen ${gesamt.toFixed(0)} KB`);
}

/**
 * Kampfclips (`public/figuren/kampf`, D171): nur Knochen und Animation, kein Netz. Eigene Datei,
 * weil die Wanderin mit ihnen über 250 KB läge — geladen wird sie nur mit Kampfplatz. Dasselbe
 * Budget, dieselbe Herkunftspflicht, und kein Netz: Wer hier eins mitbringt, lädt die Figur zweimal.
 */
/**
 * Kampftiere (`public/creatures/kampf`, D172): das Weltmodell mit Skin und Clips. Budget 300 KB —
 * ein Tierskelett hat 38–51 Knochen, jeder Clip ist JSON je Kanal; geladen nur mit Kampfplatz.
 */
if (existsSync('public/creatures/kampf')) {
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  for (const f of readdirSync('public/creatures/kampf').filter(f => f.endsWith('.glb'))) {
    const pfad = join('public/creatures/kampf', f);
    const kb = statSync(pfad).size / 1024;
    if (!herkunft.includes(`kampf/${f}`)) stop('Kampftiere', `${f} ohne Herkunftsangabe`);
    // D576: Zielbild-Tiere (`<tier>-zb.glb`, nur mit `?tiere=zielbild`) tragen drei Karten 1024² WebP (450–590 KB) und
    // zwei LOD — eigenes Budget 1100 KB; die Obergrenzen je Tier prüft `tests/tierspiel.test.ts`.
    const budget = f.endsWith('-zb.glb') ? 1100 : 300;
    if (kb > budget) stop('Kampftiere', `${f}: ${kb.toFixed(0)} KB über Budget ${budget} KB`);
    const buf = readFileSync(pfad);
    const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    if (!g.skins?.length || !g.animations?.length) stop('Kampftiere', `${f} ohne Skin oder Clips`);
    console.log(`  · [Kampftiere] ${f}: ${g.animations?.length ?? 0} Clips, ${kb.toFixed(0)} KB`);
  }
}

if (existsSync('public/figuren/kampf')) {
  const herkunft = existsSync('assets/HERKUNFT.md') ? readFileSync('assets/HERKUNFT.md', 'utf8') : '';
  for (const f of readdirSync('public/figuren/kampf').filter(f => f.endsWith('.glb'))) {
    const pfad = join('public/figuren/kampf', f);
    const kb = statSync(pfad).size / 1024;
    if (!herkunft.includes(f)) stop('Kampfclips', `${f} ohne Herkunftsangabe`);
    // D173: Die Waffenmodelle sind Netze ohne Animation — eigenes, kleines Budget.
    // D575: `waffen-d421.glb` ist der Stand vor D575, nur mit `?waffen=d421` geladen (Vergleich am M1).
    if (f === 'waffen.glb' || f === 'waffen-d421.glb') {
      // D178: 60 → 100 KB — die meisterlichen Modelle (Stufe 3) liegen mit drin. D575: 100 → 130 KB — feinere Rundungen
      // (1300–1700 statt 200–540 Dreiecke je Waffe) und dazu Normalen und UV für die gebackenen Karten (117 KB gemessen;
      // die Karten selbst liegen unter `public/material/waffen-*.webp`). D595: 130 → 260 KB — Schliff, Axtkopf und Fasen als
      // Geometrie, Lederwicklungen und Riemen als überlappendes Band statt Hülse (Dreiecke gesamt 12.504 → 21.632, je
      // Waffe 544–3.944), und erstmals wirklich mit UV: Bis D595 warf das Packen TEXCOORD_0 weg (`prune` ohne
      // `keepAttributes`), die 117 KB von D575 waren ohne UV. 250 KB gemessen (ohne UV wären es 172). Die Datei lädt nur
      // mit Kampf; Obergrenze je Waffe in `tests/waffenform.test.ts`.
      if (kb > 260) stop('Waffenmodelle', `${f}: ${kb.toFixed(0)} KB über Budget 260 KB`);
      console.log(`  · [Waffenmodelle] ${f}: ${kb.toFixed(0)} KB`);
      continue;
    }
    // D596: Teilebibliothek — ein Modell je Teil (A-72), vier Axtköpfe und zwei Stiele (876–1476 Dreiecke je Teil,
    // `tests/teilbau.test.ts` deckelt bei 2500) plus 42 Gestalt-Netze (Wicklung, Brand, Kerben, Zeichen). 162 KB gemessen;
    // Budget 220 KB, damit Klinge, Saufeder und Zeug nach demselben Muster dazukommen können, ohne das Tor zu heben,
    // bevor man ihre Grösse kennt. Ein Atlas (`public/material/waffenteile-axt-*.webp`, seit D598 ≈ 1,4 MB) zählt im Materialbudget.
    // Die Datei lädt nur mit `?axtbau=` (bis die Schmiede Teile wählen kann).
    if (f === 'waffenteile.glb') {
      if (kb > 220) stop('Waffenteile', `${f}: ${kb.toFixed(0)} KB über Budget 220 KB`);
      const buf = readFileSync(pfad);
      const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
      const teile = (g.nodes ?? []).filter((k: { name?: string }) => k.name?.startsWith('Teil_')).length;
      if (!teile) stop('Waffenteile', `${f} ohne Knoten Teil_*`);
      console.log(`  · [Waffenteile] ${f}: ${teile} Teile, ${kb.toFixed(0)} KB`);
      continue;
    }
    // D173: 300 KB statt 250 — die UAL2-Clips (Kombos, Block, Treffer) sind je Bild geschlüsselt,
    // und die Datei lädt nur mit Kampf, nicht beim Start.
    // D184: 300 → 350 KB für die fünf Speerclips (+70 KB).
    if (kb > 350) stop('Kampfclips', `${f}: ${kb.toFixed(0)} KB über Budget 350 KB`);
    const buf = readFileSync(pfad);
    const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    if (g.meshes?.length) stop('Kampfclips', `${f} trägt ${g.meshes.length} Netze — erlaubt sind nur Knochen und Animation`);
    if (!g.animations?.length) stop('Kampfclips', `${f} ohne Animation`);
    console.log(`  · [Kampfclips] ${f}: ${g.animations?.length ?? 0} Clips, ${kb.toFixed(0)} KB`);
  }
}

/**
 * Hauptfigur (D175, `tools/heldbau.py`): eine Datei je Gestalt, texturiert, plus gemeinsame Clips.
 * Budget 1,3 MB je Gestalt (lädt einmal, nur die gewählte) und 800 KB für die Clips (seit D414, vorher 700).
 */
if (existsSync('public/figuren/held')) {
  const herkunft = readFileSync('assets/HERKUNFT.md', 'utf8');
  for (const f of readdirSync('public/figuren/held').filter(f => f.endsWith('.glb'))) {
    const kb = statSync(join('public/figuren/held', f)).size / 1024;
    if (!herkunft.includes(f)) stop('Held', `${f} ohne Herkunftsangabe`);
    // D184: Clips 600 → 700 KB für die fünf Speerclips (+89 KB).
    // D414: 700 → 800 KB für sechs Messerclips und Geraet_Blasebalg (+128 KB, 657 → 785). Lädt einmal, mit der Figur.
    // D456: 800 → 1100 KB (789 → 1024). 33 Clips sind neu aus Schlüsselbildern gebaut, davon 17 zusätzlich (fünf Klinge,
    // vier Hirschfänger, vier Körper; die vier UAL2-Klingenhiebe bleiben für den Wegelagerer), und jeder trägt jetzt
    // jedes Bild statt nur der Schlüssel (Bögen, Überlappung, stehende Füsse — `tests/clipguete.test.ts`). Das
    // Gesamtbudget ist seit D286 nur Warnung; sparen liesse sich mit den UAL2-Hieben (rund 60 KB), sobald der
    // Wegelagerer die eigenen Clips spielt.
    // D460: 1100 → 1400 KB (1024 → 1339). Siebzehn Clips dazu: die Fortbewegung als gerechnete Zyklen (Gang, Laufschritt,
    // Sprint, Anlauf, Abstoppen, Wenden ×4, Rolle, Sprung ×2, Klettern, Schwimmen — jedes Bild steht in der Datei, Lauf
    // und Sprint mit 48 Bildern/s, weil der Fuss dort nur 0,10–0,21 s steht) und drei Trage-Huten. `Run_Paket` und
    // `Roll_Paket` (die abgelösten Paketclips, rund 30 KB) bleiben für den Vergleich am M1 und als Rückweg; die fünf
    // UAL2-Klingenclips bleiben, bis D458 die Gegner umgestellt hat. Das Gesamtbudget ist seit D286 nur Warnung.
    const grenze = f === 'held-clips.glb' ? 1400 : f.includes('-leicht') ? 650 : 1300;
    if (kb > grenze) stop('Held', `${f}: ${kb.toFixed(0)} KB über Budget ${grenze} KB`);
    console.log(`  · [Held] ${f}: ${kb.toFixed(0)} KB`);
  }
}

/**
 * Bewohner auf Zielbild-Niveau (D577, `tools/bewohnerbau.py`): eine Datei je Figur am Spielskelett, gelistet in
 * `public/figuren/bewohner/register.json` mit Budget (Grösse, Dreiecke je LOD). Jede Datei braucht Herkunft und
 * einen Registereintrag; die Skelettgleichheit prüft `tests/bewohnerfigur.test.ts`.
 */
if (existsSync('public/figuren/bewohner')) {
  const herkunft = readFileSync('assets/HERKUNFT.md', 'utf8');
  const reg = JSON.parse(readFileSync('public/figuren/bewohner/register.json', 'utf8')) as
    { budget: { kb: number; lod0: number; lod1: number }; figuren: Record<string, { lod0: number; lod1: number }> };
  for (const f of readdirSync('public/figuren/bewohner').filter(f => f.endsWith('.glb'))) {
    const kb = statSync(join('public/figuren/bewohner', f)).size / 1024, e = reg.figuren[f.replace('.glb', '')];
    if (!herkunft.includes(`bewohner/${f}`)) stop('Bewohner', `${f} ohne Herkunftsangabe`);
    if (!e) { stop('Bewohner', `${f} fehlt in register.json`); continue; }
    if (kb > reg.budget.kb) stop('Bewohner', `${f}: ${kb.toFixed(0)} KB über Budget ${reg.budget.kb} KB`);
    if (e.lod0 > reg.budget.lod0 || e.lod1 > reg.budget.lod1) stop('Bewohner', `${f}: ${e.lod0}/${e.lod1} Dreiecke über Budget ${reg.budget.lod0}/${reg.budget.lod1}`);
    console.log(`  · [Bewohner] ${f}: ${kb.toFixed(0)} KB, LOD0 ${e.lod0} △, LOD1 ${e.lod1} △`);
  }
}

/**
 * Archetyp-Rigs — dass sie da sind, nicht wie groß sie sind.
 *
 * Ein Rig ist keine Auslieferungsdatei: Es geht nie ins Bundle, sondern in
 * `autorig.py`. Deshalb kein Byte-Budget, sondern die Frage, ob `npm run assets`
 * für eine Bauform überhaupt laufen kann. Fehlt das Rig, überspringt `pipeline.sh`
 * die Kreatur mit einer Zeile, die im Stapellauf leicht untergeht (Ledger B-10).
 */
/**
 * `quadruped_small` hat bewusst KEINE eigene Datei und teilt sich das Rig mit
 * `quadruped`: `autorig.py` skaliert das Skelett je Achse an die Bounding Box des
 * Zielmeshes, und beide Bauformen haben dieselbe Topologie. Die Zuordnung steht in
 * `pipeline.sh`; hier wird geprüft, dass die Datei existiert, auf die sie zeigt.
 *
 * Ohne diese Zeile meldete das Tor „3/4, es fehlt quadruped_small" — eine Lücke,
 * die es nach eigener Entscheidung nicht gibt. Ein Tor, das Phantome zählt,
 * verliert seinen Wert schneller als eines, das zu wenig prüft.
 */
const RIGDATEI: Record<string, string> = {
  quadruped: 'quadruped', quadruped_small: 'quadruped',
  biped_bird: 'biped_bird', serpent: 'serpent',
};
const bauformen = Object.keys(RIGDATEI);
const gedeckt = bauformen.filter(b => existsSync(join('assets/rigs', `${RIGDATEI[b]}.glb`)));
const offen = bauformen.filter(b => !gedeckt.includes(b));
const dateien = new Set(Object.values(RIGDATEI));
console.log(`  · [Assets] Archetyp-Rigs: ${gedeckt.length}/${bauformen.length} Bauformen gedeckt`
  + ` aus ${dateien.size} Dateien`
  + (offen.length ? ` — offen: ${offen.join(', ')} (B-10)` : ''));

/**
 * Props: Datei da, genau ein Primitiv, Vertexfarben drin.
 *
 * Alle drei Bedingungen waren einmal verletzt, und keine davon hat sich als
 * Fehlermeldung gezeigt — sie zeigten sich als Bild. Ohne `COLOR_0` liefert WebGL
 * für ein deklariertes Attribut den Vorgabewert (0,0,0), und das Modell wird
 * **schwarz** gezeichnet statt gar nicht. Mit mehreren Primitiven nimmt die Szene
 * das erste und lässt den Rest weg. Beides fällt beim Spielen auf und in keinem
 * Test (G-76).
 *
 * Geprüft wird direkt in der GLB, ohne glTF-Bibliothek: Der JSON-Block steht am
 * Anfang der Datei und nennt Meshes, Primitive und Attribute im Klartext.
 */
const propDateien = (Object.values(VARIANTEN) as { datei: string }[][]).flat();
if (propDateien.length) {
  let heil = 0;
  for (const v of propDateien) {
    const pfad = join('public', propPfad(v.datei));
    if (!existsSync(pfad)) { stop('Props', `${v.datei}.glb fehlt — npm run props:bau`); continue; }
    const roh = readFileSync(pfad);
    const jsonLaenge = roh.readUInt32LE(12);
    const kopf = JSON.parse(roh.subarray(20, 20 + jsonLaenge).toString('utf8'));
    const prims = (kopf.meshes ?? []).flatMap((m: { primitives: unknown[] }) => m.primitives);
    // D229: Scan-Props (`*_scan_*`) sind texturiert — sie brauchen UV und Windgewicht statt Vertexfarbe.
    const scan = v.datei.includes('_scan_');
    if (prims.length !== 1)
      stop('Props', `${v.datei}.glb hat ${prims.length} Primitive — die Szene zeichnet nur das erste`);
    else if (scan && (!prims[0].attributes?.TEXCOORD_0 || !prims[0].attributes?._WIND))
      stop('Props', `${v.datei}.glb (Scan) ohne TEXCOORD_0 oder _WIND — Karte oder Wind fehlen`);
    else if (scan) heil++;
    else if (!prims[0].attributes?.COLOR_0)
      stop('Props', `${v.datei}.glb ohne COLOR_0 — wird mit vertexColors gezeichnet und bliebe schwarz`);
    else heil++;
  }
  console.log(`  · [Assets] Props: ${heil}/${propDateien.length} mit einem Primitiv und Vertexfarbe (Scans: UV + Wind)`);
}

/**
 * Dreiecke je Objektklasse — Korridor, nicht nur Deckel.
 *
 * Bis zum 02.09.2026 gab es Budgets nur nach oben, und nur für Kreaturen. Die
 * Klassen, die das Bild tragen, hatten keine Zahl: Ein Haus lag im Median bei
 * **236** Dreiecken, ein Findling bei **37**, ein Busch bei 39 — während eine
 * Kreatur 2.000 bekam. Dabei hat G-111 gemessen, dass Dreiecke auf dem
 * Zielgerät fast nichts kosten (11 µs je Draw Call, die Geometrie daneben
 * kaum messbar). Das Budget begrenzte die falsche Größe, und zwar von oben, wo
 * das Problem unten lag.
 *
 * Deshalb je Klasse ein **Korridor** (D111): Unterschreitet der Median die
 * Untergrenze, ist das eine Warnung — das Bild hat weniger, als es sich
 * leisten kann. Überschreitet das Maximum den Deckel, ist es ein Blocker.
 * Die Untergrenzen sind aus der Stilreferenz abgeleitet, die Deckel aus der
 * Bildzeit (`npm run zaehlen`, 19 ms p95 am Gerät).
 *
 * Häuser werden **gesampelt** (jedes zehnte), sonst kostet das Tor 30 s mehr.
 */
const KORRIDOR: Record<string, { min: number; max: number }> = {
  'Haus':            { min: 600, max: 1500 },
  'Prop':            { min: 150, max: 800 },
  // Untergrenze 100: die Fernstufe (`baum_fern`, 120–340). Deckel 4.500 → 6.000 (D155): Blattmassen mit
  // 80 statt 20 Dreiecken, weil 20-Dreieck-Ikosaeder als facettierte Baelle am Waldrand standen; ein
  // Nahbaum liegt damit bei ~5.000. ADR-0006: gemessen (60 B/s bei 1,4 M Dreiecken am M1), nicht gedeckelt.
  'Baum (Blender)':  { min: 100, max: 6000 },
  // D229: Gescannte Props (Poly Haven, ADR-0013) tragen ihre Form in Alphakarten, nicht in Facetten, und
  // stehen nur bis zur Attrappengrenze (Farn 42 m). Eigene Klasse wie die Blender-Bäume.
  'Prop (Scan)':     { min: 300, max: 2500 },
  // Untergrenze 1.200 → 500 (D129): Die neun Poly-by-Google-Modelle haben 568–1.200
  // Dreiecke und sind so gebaut — facettiert, unverschweisst. Unterteilen hat sie
  // zu Schuppentieren gemacht, nicht zu besseren; die Facetten sind der Stil.
  'Kreatur (Modell)': { min: 500, max: 3000 },
};
{
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
  const glbTris = (pfad: string): number => {
    const buf = readFileSync(pfad);
    const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    let t = 0;
    for (const m of g.meshes ?? []) for (const p of m.primitives ?? [])
      t += g.accessors[p.indices ?? p.attributes.POSITION].count / 3;
    return Math.round(t);
  };
  const klassen: Record<string, number[]> = {};
  if (existsSync('public/props')) {
    const dateien = readdirSync('public/props').filter(f => f.endsWith('.glb'));
    klassen['Prop'] = dateien.filter(f => !f.startsWith('baum-') && !f.includes('_scan_')).map(f => glbTris(join('public/props', f)));
    const scans = dateien.filter(f => f.includes('_scan_'));
    if (scans.length) klassen['Prop (Scan)'] = scans.map(f => glbTris(join('public/props', f)));
    // Blender-Baeume (ADR-0006, `tools/baumbau.py`): eigene Klasse, weil sie das Bild tragen und der
    // Prop-Korridor (150–800) fuer Attrappen gedacht war. Der Deckel ist grosszuegig — gemessen, nicht gewuenscht.
    const baeume = dateien.filter(f => f.startsWith('baum-'));
    if (baeume.length) klassen['Baum (Blender)'] = baeume.map(f => glbTris(join('public/props', f)));
  }
  if (existsSync('public/creatures')) {
    const dateien = readdirSync('public/creatures').filter(f => f.endsWith('.glb'));
    klassen['Kreatur (Modell)'] = dateien.map(f => glbTris(join('public/creatures', f)));
    /**
     * Genau POSITION und COLOR_0, sonst nichts (G-131). Der Anbau (D128) wird mit
     * dem Koerper zu einer Geometrie gefasst, und `mergeGeometries` verlangt
     * gleiche Attribute: Ein TEXCOORD_0 am Koerper — neun Poly-Modelle brachten
     * es mit — liess die Szene still auf den Koerper ohne Anbau zurueckfallen.
     */
    for (const f of dateien) {
      const buf = readFileSync(join('public/creatures', f));
      const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
      for (const m of g.meshes ?? []) for (const p of m.primitives ?? []) {
        const attr = Object.keys(p.attributes ?? {}).sort().join('+');
        if (attr !== 'COLOR_0+POSITION')
          stop('Kreaturen', `${f} traegt ${attr} — erlaubt ist COLOR_0+POSITION, sonst verliert die Szene den Anbau (G-131)`);
      }
    }
  }
  const region = readdirSync('public/world').map(f => join('public/world', f))
    .find(f => f.endsWith('.json') && JSON.parse(readFileSync(f, 'utf8')).welt);
  if (region) {
    const welt = entpackeWelt(JSON.parse(readFileSync(region, 'utf8')).welt);
    const boden = aufsatzboden(baueHoehenfeld(welt));
    const stichprobe = welt.gebaeude.filter((_, i) => i % 10 === 0);
    const geometrien = stichprobe.map(g => baueGebaeude(welt, boden, [g]));
    klassen['Haus'] = geometrien
      .filter((g): g is NonNullable<typeof g> => !!g)
      .map(g => g.getAttribute('position').count / 3);

    /**
     * Umlaufsinn (G-128): Zeigen die Wände nach aussen?
     *
     * Bis zum 07.09.2026 zeigten 70 % der Wanddreiecke mit der Normale ins
     * Haus und alle Dachflächen nach unten — bei einseitigem Material also
     * weggeschnitten, und niemand hat es gemerkt, weil `flatShading` eine
     * Innenseite wie eine Aussenseite beleuchtet. Geprüft wird hier, was sich
     * ohne Bild prüfen lässt: Für jedes senkrechte Dreieck nahe der Wandlinie
     * muss der Punkt 0,25 m in Normalenrichtung **ausserhalb** des Grundrisses
     * liegen. Ein paar Prozent sind erlaubt — an einer einspringenden Ecke
     * trifft der Prüfpunkt die Nachbarwand.
     */
    {
      const [sued, west, nord, ost] = welt.bbox;
      let aussen = 0, innen = 0;
      stichprobe.forEach((g, i) => {
        const geo = geometrien[i]; if (!geo) return;
        const p = g.punkte.map(([lat, lon]) => [
          ((lon - west) / (ost - west) - 0.5) * boden.breiteMeter,
          ((nord - lat) / (nord - sued) - 0.5) * boden.tiefeMeter,
        ] as [number, number]);
        const drin = (x: number, z: number) => {
          let d = false;
          for (let a = 0, b = p.length - 2; a < p.length - 1; b = a++) {
            const [xa, za] = p[a], [xb, zb] = p[b];
            if ((za > z) !== (zb > z) && x < ((xb - xa) * (z - za)) / (zb - za) + xa) d = !d;
          }
          return d;
        };
        const nahe = (x: number, z: number) => {
          for (let k = 0; k < p.length - 1; k++) {
            const [x1, z1] = p[k], [x2, z2] = p[k + 1];
            const l2 = (x2 - x1) ** 2 + (z2 - z1) ** 2; if (l2 < 1e-6) continue;
            const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / l2));
            if (Math.hypot(x - x1 - (x2 - x1) * t, z - z1 - (z2 - z1) * t) < 0.5) return true;
          }
          return false;
        };
        const P = geo.getAttribute('position').array as Float32Array;
        for (let t = 0; t < P.length; t += 9) {
          const ax = P[t], ay = P[t + 1], az = P[t + 2], bx = P[t + 3], by = P[t + 4], bz = P[t + 5];
          const cx = P[t + 6], cy = P[t + 7], cz = P[t + 8];
          const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
          const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
          const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
          const l = Math.hypot(nx, ny, nz); if (l < 1e-6 || Math.abs(ny / l) > 0.05) continue;
          const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3;
          if (!nahe(mx, mz)) continue;
          if (drin(mx + nx / l * 0.25, mz + nz / l * 0.25)) innen++; else aussen++;
        }
      });
      const anteil = innen / Math.max(1, innen + aussen) * 100;
      const lage = `Umlauf: ${anteil.toFixed(2)} % der Wanddreiecke zeigen nach innen (${innen} von ${innen + aussen}, ${stichprobe.length} Häuser)`;
      if (anteil > 5) stop('Klassen', `${lage} — Häuser rendern innen nach aussen (G-128)`);
      else if (anteil > 1) warn('Klassen', lage);
      else console.log(`  · [Klassen] ${lage}`);
    }
  }
  for (const [name, werte] of Object.entries(klassen)) {
    if (!werte.length) continue;
    const k = KORRIDOR[name]; const med = median(werte); const max = Math.max(...werte);
    const lage = `${name}: Median ${med}, max ${max} Dreiecke (Korridor ${k.min}–${k.max}, n=${werte.length})`;
    if (max > k.max) stop('Klassen', `${lage} — über dem Deckel`);
    else if (med < k.min) warn('Klassen', `${lage} — unter der Untergrenze, das Bild hat weniger, als es sich leisten kann`);
    else console.log(`  · [Klassen] ${lage}`);
  }
}

/**
 * Gleiche Attribute, wo gefasst wird (D140).
 *
 * `mergeGeometries` verweigert still, wenn zwei Geometrien nicht dieselben
 * Attribute tragen — und die Szene fasst an drei Stellen: Häuser mit Gärten je
 * Kachelgruppe (`LodBaender`), Kreaturkörper mit Anbau (`KreaturModell`), die
 * Teile der Spielerfigur (`figur.ts`). Dreimal ist genau das passiert, und
 * jedes Mal fiel es erst im Bild oder in der Konsole auf: G-131 (Anbauten mit
 * UV), D134 (Gärten ohne `glut` — alle Häuser weg), D139 (Primitive mit
 * Normalen). Hier wird gebaut, was die Szene baut, und verglichen, was sie
 * vergleicht. Ein Blocker, kein Hinweis: Was hier scheitert, verschwindet im
 * Spiel ohne Fehlermeldung.
 */
{
  const attribute = (g: { attributes: Record<string, unknown> } | null) =>
    g ? Object.keys(g.attributes).sort().join('+') : '—';
  // Häuser und Gärten
  const region = readdirSync('public/world').map(f => join('public/world', f))
    .find(f => f.endsWith('.json') && JSON.parse(readFileSync(f, 'utf8')).welt);
  if (region) {
    const welt = entpackeWelt(JSON.parse(readFileSync(region, 'utf8')).welt);
    const feld = baueHoehenfeld(welt);
    const boden = aufsatzboden(feld);
    const satz = zerlegeBaender(welt, feld);
    const kacheln = baueKachelraster(feld);
    const haus = attribute(baueGebaeude(welt, boden, [welt.gebaeude[0]]));
    const kachelMitGarten = kacheln.find(k => satz.gaerten.has(`${k.ix}:${k.iz}`));
    const garten = kachelMitGarten ? attribute(baueGartenKachel(feld, satz, kachelMitGarten, 0)) : null;
    if (garten && garten !== haus)
      stop('Fassen', `Haus trägt ${haus}, Garten ${garten} — die Hauskachel fiele still aus dem Bild (D134)`);
    else console.log(`  · [Fassen] Haus und Garten: ${haus}`);
  }
  // Kreaturkörper (Datei: COLOR_0+POSITION, oben geprüft) und Anbau
  const koerper = new THREE.BoxGeometry(0.6, 1, 1.4).toNonIndexed();
  koerper.deleteAttribute('normal'); koerper.deleteAttribute('uv');
  koerper.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(koerper.getAttribute('position').count * 3), 3));
  const soll = attribute(koerper);
  let anbauten = 0;
  for (const art of MIT_ANBAU) {
    const anbau = baueAnbau(art, koerper, 1, saatAusId(art));
    if (!anbau) continue;
    anbauten++;
    const ist = attribute(anbau);
    if (ist !== soll) stop('Fassen', `Anbau ${art} trägt ${ist}, der Körper ${soll} — der Anbau ginge still verloren (G-131)`);
  }
  console.log(`  · [Fassen] ${anbauten} Anbauten mit ${soll}`);
  // Spielerfigur: `fertig()` wirft, wenn Teile nicht zusammenpassen.
  try {
    const t = baueSpielerTeile();
    console.log(`  · [Fassen] Spielerfigur: Rumpf ${t.rumpf.getAttribute('position').count / 3}, Bein ${t.bein.getAttribute('position').count / 3}, Arm ${t.arm.getAttribute('position').count / 3} Dreiecke`);
  } catch (fehler) {
    stop('Fassen', `Spielerfigur: ${(fehler as Error).message}`);
  }
}

/**
 * Stehen die Häuser einer Region auf Siedlung?
 *
 * Gemessen standen **1.608 von 2.033 im Biom `wiese`** (G-81): Bayerische Dörfer
 * tragen in OSM oft kein `landuse=residential`. Sichtbar war das nur indirekt —
 * an Wiesendichten im Dorf und daran, dass `landuse=farmyard`-Kreaturen 48 ha
 * statt der bewohnten Fläche fanden.
 *
 * Geprüft wird die **gebaute Datei**, nicht die Regel: Die Regel testet
 * `tests/siedlung.test.ts`. Hier geht es darum, dass niemand eine alte Weltdatei
 * mitschleppt oder eine neue Region ohne den Schritt baut.
 */
for (const datei of readdirSync('public/world').filter(f => f.endsWith('.json'))) {
  // Seit D85 liegen in `public/world` zwei Arten Datei: Regionen (`{ welt: … }`)
  // und Fernlandraster (`{ bbox, aufloesung, hoehen }`). Wer alles als Region
  // liest, stirbt am ersten Fernland — dieses Tor ist genau daran gescheitert.
  const roh = JSON.parse(readFileSync(join('public/world', datei), 'utf8'));
  if (!roh.welt) continue;
  // Entpackt, nicht roh: Die Weltdatei ist gepackt, und `welt.biome` ist darin
  // kein Raster. Roh gelesen lief die Prüfung ins Leere statt in einen Befund.
  const welt = entpackeWelt(roh.welt);
  const gebaeude = welt.gebaeude ?? [];
  if (!gebaeude.length) continue;
  const [s2, w2, n2, e2] = welt.bbox;
  const N = welt.aufloesung;
  let drauf = 0;
  for (const g of gebaeude) {
    const p: [number, number][] = g.punkte;
    const lat = p.reduce((a, q) => a + q[0], 0) / p.length;
    const lon = p.reduce((a, q) => a + q[1], 0) / p.length;
    const i = Math.max(0, Math.min(N - 1, Math.round((n2 - lat) / (n2 - s2) * (N - 1))));
    const j = Math.max(0, Math.min(N - 1, Math.round((lon - w2) / (e2 - w2) * (N - 1))));
    const b = welt.biome[i][j];
    if (b === 'siedlung' || b === 'industrie') drauf++;
  }
  const anteil = 100 * drauf / gebaeude.length;
  if (anteil < 80)
    stop('Welt', `${datei}: nur ${anteil.toFixed(0)} % der ${gebaeude.length} Gebäude stehen auf`
      + ' Siedlung oder Industrie — Weltdatei veraltet? npm run world <region> 384 dgm1 (G-81)');
  else
    console.log(`  · [Welt] ${datei}: ${anteil.toFixed(0)} % der ${gebaeude.length} Gebäude stehen auf Siedlung oder Industrie`);
}

/**
 * Jede Wegklasse in den Weltdaten braucht einen Belag.
 *
 * Ohne Eintrag fällt `belagFuer` still auf einen neutralen Standard zurück — und
 * eine neue Region mit `motorway` oder `steps` sähe wieder aus wie vorher: alles
 * derselbe Weg. Ein stiller Rückfall ist kein Fehler, den man sieht, sondern
 * einer, den man nicht sieht.
 */
for (const datei of readdirSync('public/world').filter(f => f.endsWith('.json'))) {
  // Fernlandraster überspringen, siehe oben — sie tragen kein `welt`.
  const roh = JSON.parse(readFileSync(join('public/world', datei), 'utf8'));
  if (!roh.welt) continue;
  const welt = entpackeWelt(roh.welt);
  const arten = new Set<string>(welt.wege.map(w => w.art));
  const offen = [...arten].filter(a => !WEGBELAG[a]);
  if (offen.length)
    warn('Welt', `${datei}: Wegklassen ohne Belag — ${offen.join(', ')} (src/world/baender.ts)`);
  else
    console.log(`  · [Welt] ${datei}: alle ${arten.size} Wegklassen haben einen Belag`);
}

// ------------------------------------- 3b. Inhalte innerhalb der Region?
//
// Ein Fundstück, das ausserhalb der bbox liegt, ist nicht schwer zu finden — es
// ist **unerreichbar**: Die Bewegung klemmt den Spieler auf ±1976 m (X) und
// ±1996 m (Z) (`RegionsSzene.tsx`), weil dahinter kein Gelände mehr steht.
// Gefunden an `bruchkante` (lon 12,10967 gegen Ostkante 12,108 → x = 2.109 m):
// Der Zähler „x von 13 Fundstücken" kann damit nie 13 erreichen, und nichts im
// Repo hat es gemeldet. Das Schema prüft die Form der Koordinate, nicht ihre Lage.
//
// Warnung und nicht Blocker, weil die Behebung eine **inhaltliche** Entscheidung
// ist (wohin verschiebt man den Stein?) und ein Blocker die Kette anhielte,
// bevor jemand sie treffen kann. Wird Blocker, sobald die offenen Fälle behoben sind.
type Verortet = { id: string; region?: string; ort?: [number, number] };
const ausOrdner = (p: string): Verortet[] => existsSync(p)
  ? readdirSync(p).filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(readFileSync(join(p, f), 'utf8')) as Verortet)
  : [];
const verortet: [string, Verortet[]][] = [
  ['Fundstück', ausOrdner('content/fragmente')],
  ['Ort', ausOrdner('content/orte')],
];

for (const rf of regionen) {
  const region = JSON.parse(readFileSync(join('content/regions', rf), 'utf8'));
  const [sued, west, nord, ost] = region.bbox as [number, number, number, number];
  const drin = (o: [number, number]) =>
    o[0] >= sued && o[0] <= nord && o[1] >= west && o[1] <= ost;
  let geprueft = 0;
  for (const [art, liste] of verortet) {
    for (const e of liste) {
      if (e.region !== region.id || !e.ort) continue;
      geprueft++;
      if (drin(e.ort)) continue;
      // Randabstand mitliefern — „knapp daneben" und „400 m daneben" sind
      // verschiedene Fehler.
      const dLat = Math.max(sued - e.ort[0], e.ort[0] - nord, 0) * 111_320;
      const dLon = Math.max(west - e.ort[1], e.ort[1] - ost, 0) * 111_320
                   * Math.cos(e.ort[0] * Math.PI / 180);
      warn('Welt', `${art} '${e.id}' liegt ausserhalb von ${region.id} `
        + `(${Math.round(Math.max(dLat, dLon))} m jenseits der Kante) — unerreichbar, `
        + `die Bewegung klemmt am Geländerand`);
    }
  }
  console.log(`  · [Welt] ${region.id}: ${geprueft} verortete Inhalte gegen die bbox geprüft`);
}


// ------------------------------------- 3c. Führt irgendetwas zum Regenten?
//
// Der Flussvater stand seit dem ersten Tag im Œntal und ist **nie gefunden
// worden** (G-101). Nicht, weil er versteckt war, sondern weil nichts hinführte:
// 1.381 m vom Start, Nebelende bei 420 m, die Peilung zeigt nur auf Kreaturen,
// 0 von 4 Aufträgen nannten ihn, 0 Texte erwähnten ihn — und die Zielart
// `regent` war im Schema implementiert und von **keiner** Auftragsdatei benutzt.
//
// Ein Regent ohne Weg dorthin ist kein Geheimnis, sondern ein Inhalt, den es für
// den Spieler nicht gibt. Deshalb **Blocker**, nicht Warnung: Die Behebung ist
// eine Auftragsdatei, keine Grundsatzentscheidung, und die Kette anzuhalten ist
// billiger als eine weitere Region mit demselben Loch auszuliefern.
type Ziel = { art: string; regent?: string; fragment?: string };
type AuftragDatei = { id: string; region?: string; ziel?: Ziel; vorher?: string };
const auftraege = (existsSync('content/auftraege')
  ? readdirSync('content/auftraege').filter(f => f.endsWith('.json'))
      .map(f => JSON.parse(readFileSync(join('content/auftraege', f), 'utf8')) as AuftragDatei)
  : []);
const nachId = new Map(auftraege.map(a => [a.id, a]));

/** Hängt der Auftrag an einer Kette, die irgendwo ohne `vorher` anfängt? */
function erreichbar(a: AuftragDatei): boolean {
  const gesehen = new Set<string>();
  let lauf: AuftragDatei | undefined = a;
  while (lauf) {
    if (gesehen.has(lauf.id)) return false;   // Ringschluss
    gesehen.add(lauf.id);
    if (!lauf.vorher) return true;
    lauf = nachId.get(lauf.vorher);
  }
  return false;                                // `vorher` zeigt ins Leere
}

for (const rf of regionen) {
  const region = JSON.parse(readFileSync(join('content/regions', rf), 'utf8'));
  const eigene = ausOrdner('content/regenten').filter(r => r.region === region.id);
  for (const r of eigene) {
    const wege = auftraege.filter(a => a.ziel?.art === 'regent' && a.ziel.regent === r.id);
    if (!wege.length) {
      stop('Inhalt', `Regent '${r.id}' in ${region.id}: kein Auftrag mit `
        + `Zielart 'regent' zeigt auf ihn — er ist im Spiel nicht auffindbar (G-101)`);
      continue;
    }
    const offen = wege.filter(erreichbar);
    if (!offen.length) {
      stop('Inhalt', `Regent '${r.id}' in ${region.id}: ${wege.length} Auftrag/Aufträge `
        + `zeigen auf ihn, aber keiner ist über eine Kette erreichbar `
        + `(fehlendes oder ringförmiges 'vorher')`);
      continue;
    }
    console.log(`  · [Inhalt] Regent '${r.id}': ${offen.length} erreichbarer Weg `
      + `(${offen.map(a => a.id).join(', ')})`);
  }
}

// -------------------------------------------------- 4. System-Invarianten
let matrixOk = true;
for (const a of ELEMENTE) {
  const s = ELEMENTE.filter(d => effektivitaet(a, d) === 2).length;
  const n = ELEMENTE.filter(d => effektivitaet(d, a) === 2).length;
  if (s !== 2 || n !== 2) { matrixOk = false; stop('System', `Element '${a}' unausgewogen (${s}/${n})`); }
}
// Fokus-Effizienz: normal und schwer müssen gleich effizient sein (Tempo statt Effizienz)
const eff = (b: keyof typeof BAND) => BAND[b].power / BAND[b].fokus;
if (Math.abs(eff('normal') - eff('schwer')) > 0.01)
  stop('System', `Fokus-Effizienz normal (${eff('normal')}) ≠ schwer (${eff('schwer')}) — Entscheidung wird zur Falle`);

// ------------------------------------------------------------- Ausgabe
const stops = befunde.filter(b => b.schwere === 'stop');
const warns = befunde.filter(b => b.schwere === 'warnung');
console.log(`\nQualitätstor — ${kreaturen.length} Kreaturen, ${regionen.length} Regionen\n`);
for (const b of stops) console.log(`  ✗ [${b.bereich}] ${b.text}`);
for (const b of warns) console.log(`  ! [${b.bereich}] ${b.text}`);
if (!befunde.length) console.log('  Alle automatischen Prüfungen bestanden.');
console.log(`\n${stops.length} Blocker, ${warns.length} Warnungen`);
console.log(matrixOk ? 'Matrix-Invariante hält.\n' : 'MATRIX VERLETZT.\n');
process.exit(stops.length ? 1 : 0);
