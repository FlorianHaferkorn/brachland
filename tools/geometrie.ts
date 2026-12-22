/**
 * BRACHLAND — Geometrie-Tor (ADR-0005, Klassen W1–W4)
 *
 *     npx tsx tools/geometrie.ts [--verteilung] [--top N]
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
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { entpackeWelt, type Weltdaten } from '../src/world/osm.js';
import { baueGebaeude } from '../src/world/terrain.js';
import { baueHoehenfeld, aufsatzboden, spiegelAufFlaeche, baueKachelraster } from '../src/world/lod.js';
import { abstandZumRing } from '../src/world/hausplanum.js';
import { zerlegeBaender, baueWasserKachel, baueFallKachel } from '../src/world/baender.js';

const ARGS = process.argv.slice(2);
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

const welt: Weltdaten = entpackeWelt(
  JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt,
);
const feld = baueHoehenfeld(welt);
const boden = aufsatzboden(feld);
const [sued, west, nord, ost] = welt.bbox;
const nachWelt = ([lat, lon]: [number, number]): [number, number] => [
  ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
  ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
];

let blocker = 0;
const zeile = (s: string) => console.log(s);
const p = (xs: number[], q: number) =>
  xs.length ? xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] : NaN;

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
function pruefeGebaeude(jeHaus: (g: Weltdaten['gebaeude'][number], geo: THREE.BufferGeometry) => void) {
  const luecken: number[] = [], senkungen: number[] = [], ueberstaende: number[] = [];
  const schlimmste: { art: string; ecken: number; luecke: number; senkung: number; ueberstand: number; hoehe: number; x: number; z: number }[] = [];
  const luft: number[] = [];
  const inDerLuft: { x: number; z: number; d: number }[] = [], vorbauten: { x: number; z: number; d: number }[] = [];
  let ohneGeometrie = 0;

  for (const g of welt.gebaeude) {
    const geo = baueGebaeude(welt, boden, [g]);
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
    for (let k = 0; k < punkte.length - 1; k++) {
      const [ax, az] = punkte[k], [bx, bz] = punkte[k + 1];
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
    schlimmste.push({ art: g.art, ecken: g.punkte.length - 1, luecke, senkung, ueberstand,
                      hoehe: hausMax - hausMin, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
    jeHaus(g, geo);
    geo.dispose();
  }

  const schweben = luecken.filter(l => l > TOLERANZ).length;
  zeile(`\n[W1 Gebäude]  ${welt.gebaeude.length} Grundrisse geprüft (Grundgesamtheit)`);
  if (ohneGeometrie) zeile(`  · ${ohneGeometrie} ohne Geometrie (zu klein, wird nicht gebaut)`);
  zeile(`  Lücke unter dem Haus (positiv = schwebt):  p50 ${p(luecken, .5).toFixed(2)} m · p90 ${p(luecken, .9).toFixed(2)} m · max ${Math.max(...luecken).toFixed(2)} m`);
  zeile(`  Luft unter der Wand:                       p50 ${p(luft, .5).toFixed(2)} m · max ${Math.max(...luft).toFixed(2)} m`);
  zeile(`  Einsenkung bergseitig:                     p50 ${p(senkungen, .5).toFixed(2)} m · p90 ${p(senkungen, .9).toFixed(2)} m · max ${Math.max(...senkungen).toFixed(2)} m`);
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
  if (schweben) {
    blocker++;
    zeile(`  ✗ ${schweben} Gebäude schweben über ${TOLERANZ} m`);
    for (const s of schlimmste.sort((a, b) => b.luecke - a.luecke).slice(0, TOP))
      zeile(`      ${s.art.padEnd(8)} ${s.ecken} Ecken bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — Lücke ${s.luecke.toFixed(2)} m`);
  } else {
    zeile(`  ✓ kein Gebäude schwebt über ${TOLERANZ} m`);
  }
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

/**
 * Kantenbilanz eines Netzes.
 *
 * Jede Kante eines geschlossenen Körpers gehört zu **genau zwei** Dreiecken, und zwar
 * in entgegengesetzter Richtung (a→b beim einen, b→a beim anderen). Daraus folgen drei
 * Befunde, ohne dass man die Form kennen muss:
 *
 * - **Rand** (Kante in nur einer Richtung, kein Gegenstück): ein Loch.
 * - **Nicht-mannigfaltig** (mehr als zwei Flächen an einer Kante): T-Stück.
 * - **Gleichläufig** (dieselbe Richtung zweimal): eine der beiden Flächen ist
 *   umgedreht — das war G-128, nur dass es damals niemand gezählt hat.
 *
 * Positionen werden auf 1 mm gerundet, sonst trennt Fliesskomma zwei Ecken, die
 * dieselbe sind.
 */
function kantenbilanz(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const n = idx ? idx.count : pos.count;
  // Jede Stelle bekommt eine Nummer, jede gerichtete Kante eine Zahl daraus (D880, vorher Zeichenketten).
  const nummern = new Map<string, number>(), jeVertex = new Int32Array(pos.count).fill(-1);
  const schluessel = (i: number) => {
    const v = idx ? idx.getX(i) : i;
    if (jeVertex[v] >= 0) return jeVertex[v];
    const stelle = `${Math.round(pos.getX(v) * 1000)},${Math.round(pos.getY(v) * 1000)},${Math.round(pos.getZ(v) * 1000)}`;
    let nummer = nummern.get(stelle);
    if (nummer === undefined) nummern.set(stelle, nummer = nummern.size);
    return jeVertex[v] = nummer;
  };
  const FAKTOR = 2 ** 26;
  const gerichtet = new Map<number, number>();
  const zaehle = (u: number, v: number) => { const k = u * FAKTOR + v; gerichtet.set(k, (gerichtet.get(k) ?? 0) + 1); };
  for (let t = 0; t < n; t += 3) {
    const a = schluessel(t), b = schluessel(t + 1), c = schluessel(t + 2);
    zaehle(a, b); zaehle(b, c); zaehle(c, a);
  }
  let rand = 0, gleichlauf = 0, vielfach = 0;
  for (const [k, anzahl] of gerichtet) {
    const v = k % FAKTOR, u = (k - v) / FAKTOR;
    const zurueck = gerichtet.get(v * FAKTOR + u) ?? 0;
    if (anzahl > 1) gleichlauf += anzahl - 1;      // dieselbe Richtung mehrfach
    if (zurueck === 0) rand += anzahl;              // kein Gegenstück
    if (anzahl + zurueck > 2) vielfach++;
  }
  return { rand, gleichlauf, vielfach, dreiecke: n / 3 };
}

/** Punkt im Polygon (Strahlverfahren) — für die Wahl eines Startpunkts im Haus. */
function innen(poly: [number, number][], px: number, pz: number) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) d = !d;
  }
  return d;
}

/**
 * **Lochprobe: was ein Spieler sieht, nicht was die Topologie sagt.**
 *
 * Der erste Anlauf zählte Randkanten (Kante mit nur einer Fläche = Loch). Ergebnis:
 * 2.033 von 2.033 Gebäuden „mit Loch", 2,07 Mio. Randkanten. Das war **der Prüfer**,
 * nicht der Bestand: Ein Haus dieses Generators ist eine Montage aus Quads und Kästen
 * (Wand, Dach, Band, Balkon), kein geschweisster Körper — da ist fast jede Kante ein
 * Rand. Ein Tor, das 2.033 Fehlalarme meldet, ist schlimmer als keines.
 *
 * Also die Frage stellen, die zählt: **Kommt man von innen nach draussen?** Aus der
 * Mitte des Grundrisses, auf Augenhöhe, Strahlen in die obere Halbkugel (Wände und
 * Dach — nach unten schaut niemand von innen). Jeder Strahl, der kein Dreieck trifft,
 * ist ein Loch, durch das man den Himmel sieht.
 */
const STRAHLEN = 240;

/**
 * **Woher die Augenhöhe kommt — und was daran zweimal falsch war (D162).**
 *
 * Der Aufruf lautete `lochprobe(geo, poly, boden.tiefsteFlaeche(mx, mz))`. Zwei
 * Fehler in einer Zeile, zusammen **25,9 % Fehlalarm** bei gleichzeitig 48
 * übersehenen echten Fällen:
 *
 * 1. `tiefsteFlaeche` ist die **tiefste LOD-Schürzenfläche**, nicht der Boden, auf
 *    dem das Haus steht — bis zu 5,3 m darunter. Der Generator setzt den Sockel
 *    auf `hoeheAn` entlang der Wandlinie. Beim `roof` bei 1796,674 stand das Auge
 *    dadurch **1,4 m unter dem eigenen Wandfuss**, also im Freien: 73,8 % „offen",
 *    mit korrekter Höhe 0,4 %. Das war kein Loch, das war eine Kamera im Boden.
 * 2. Die Höhe wurde am **Schwerpunkt** genommen, der Strahlursprung liegt bei
 *    nicht-konvexen Grundrissen aber woanders. Höhe und Ort gehörten nicht
 *    zusammen.
 *
 * Deshalb bestimmt die Probe den Ursprung jetzt selbst, nimmt die Höhe **dort**,
 * klemmt sie in die Hüllbox des Hauses und schiesst zur Sicherung einen Strahl
 * senkrecht nach oben: Trifft der nichts, steht das Auge über dem Dach — das ist
 * „nicht prüfbar" und wird **genannt**, nicht als 100 % Loch gemeldet.
 */
/** `--raycaster`: die Lochprobe Strahl für Strahl gegen three.js. Dauert so lange wie das Tor vor D880. */
const GEGENRECHNUNG = ARGS.includes('--raycaster');
function raycaster(geo: THREE.BufferGeometry, start: THREE.Vector3) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld();
  const rc = new THREE.Raycaster();
  rc.far = STRAHLWEITE;
  return (dx: number, dy: number, dz: number) => {
    rc.set(start, new THREE.Vector3(dx, dy, dz));
    return rc.intersectObject(mesh, false).length > 0;
  };
}

type Lochbefund = { offen: number } | { nichtPruefbar: 'grundriss' | 'freistehend' };

/** So weit reicht ein Prüfstrahl, in Metern. */
const STRAHLWEITE = 400;

/**
 * Trifft der Strahl irgendein Dreieck, von welcher Seite auch immer? (D880)
 *
 * Bis D880 lief hier `THREE.Raycaster`: Er schneidet jedes Dreieck, sammelt alle Treffer und sortiert sie. Gefragt
 * ist nur, ob es einen gibt. Schnittrechnung und Randfälle sind die von `Ray.intersectTriangle`, dazu dieselbe
 * Reichweite; `--raycaster` rechnet jeden Strahl zusätzlich mit three.js und bricht bei einer Abweichung ab.
 * `dreiecke` liegt nach Größe sortiert, damit Wände und Dach vor den Leisten drankommen.
 */
function trifft(dreiecke: Float64Array, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): boolean {
  for (let i = 0; i < dreiecke.length; i += 9) {
    const ax = dreiecke[i], ay = dreiecke[i + 1], az = dreiecke[i + 2];
    const e1x = dreiecke[i + 3] - ax, e1y = dreiecke[i + 4] - ay, e1z = dreiecke[i + 5] - az;
    const e2x = dreiecke[i + 6] - ax, e2y = dreiecke[i + 7] - ay, e2z = dreiecke[i + 8] - az;
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    let dn = dx * nx + dy * ny + dz * nz, zeichen = 1;
    if (dn < 0) { zeichen = -1; dn = -dn; } else if (dn === 0) continue;
    const qx = ox - ax, qy = oy - ay, qz = oz - az;
    const b1 = zeichen * (dx * (qy * e2z - qz * e2y) + dy * (qz * e2x - qx * e2z) + dz * (qx * e2y - qy * e2x));
    if (b1 < 0) continue;
    const b2 = zeichen * (dx * (e1y * qz - e1z * qy) + dy * (e1z * qx - e1x * qz) + dz * (e1x * qy - e1y * qx));
    if (b2 < 0 || b1 + b2 > dn) continue;
    const qn = -zeichen * (qx * nx + qy * ny + qz * nz);
    if (qn >= 0 && qn <= STRAHLWEITE * dn) return true;
  }
  return false;
}

/** Alle Dreiecke als Zahlenreihe, die größten zuerst. */
function dreiecksliste(geo: THREE.BufferGeometry): Float64Array {
  const pos = geo.getAttribute('position'), idx = geo.getIndex();
  const n = (idx ? idx.count : pos.count) / 3;
  const roh = new Float64Array(n * 9), groesse = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    for (let e = 0; e < 3; e++) {
      const v = idx ? idx.getX(t * 3 + e) : t * 3 + e;
      roh[t * 9 + e * 3] = pos.getX(v); roh[t * 9 + e * 3 + 1] = pos.getY(v); roh[t * 9 + e * 3 + 2] = pos.getZ(v);
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = roh.subarray(t * 9, t * 9 + 9);
    groesse[t] = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
      (bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  }
  const folge = Array.from({ length: n }, (_, t) => t).sort((a, b) => groesse[b] - groesse[a]);
  const liste = new Float64Array(n * 9);
  folge.forEach((t, i) => liste.set(roh.subarray(t * 9, t * 9 + 9), i * 9));
  return liste;
}

function lochprobe(geo: THREE.BufferGeometry, poly: [number, number][]): Lochbefund {
  // Startpunkt: Schwerpunkt, falls er im Polygon liegt, sonst der erste Rasterpunkt darin.
  const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]);
  let sx = xs.reduce((a, b) => a + b, 0) / xs.length, sz = zs.reduce((a, b) => a + b, 0) / zs.length;
  if (!innen(poly, sx, sz)) {
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    let gefunden = false;
    for (let i = 1; i < 8 && !gefunden; i++) for (let j = 1; j < 8 && !gefunden; j++) {
      const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * j / 8;
      if (innen(poly, x, z)) { sx = x; sz = z; gefunden = true; }
    }
    if (!gefunden) return { nichtPruefbar: 'grundriss' };   // entartetes Polygon
  }
  // Augenhöhe **am Strahlursprung**, auf dem Boden, auf dem der Generator baut,
  // und in die Hüllbox geklemmt — siehe der Kommentar über dieser Funktion.
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const y = Math.min(bb.max.y - 0.2, Math.max(bb.min.y + 0.2, boden.hoeheAn(sx, sz) + 1.5));
  const dreiecke = dreiecksliste(geo);
  const vergleich = GEGENRECHNUNG ? raycaster(geo, new THREE.Vector3(sx, y, sz)) : undefined;
  const offenNach = (dx: number, dy: number, dz: number) => {
    const treffer = trifft(dreiecke, sx, y, sz, dx, dy, dz);
    if (vergleich && vergleich(dx, dy, dz) !== treffer) throw Error(`Strahl ${dx},${dy},${dz} von ${sx},${y},${sz}: three.js sieht es anders`);
    return !treffer;
  };
  // Sicherung: steht das Auge im Freien, ist jede Zahl danach wertlos.
  if (offenNach(0, 1, 0)) return { nichtPruefbar: 'freistehend' };
  let offen = 0;
  for (let i = 0; i < STRAHLEN; i++) {
    // Fibonacci-Halbkugel: gleichmässig verteilt, y >= 0 (Wände und Dach).
    const t = (i + 0.5) / STRAHLEN;
    const phi = Math.acos(1 - t);                    // 0 = hoch, PI/2 = waagerecht
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    if (offenNach(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))) offen++;
  }
  return { offen: offen / STRAHLEN };
}

/** Misst jedes Haus, während W1 es ohnehin gebaut hat (D880, vorher wurde jedes zweimal gebaut), und berichtet danach. */
function koerperpruefung() {
  let gleichlaufGesamt = 0, mitGleichlauf = 0;
  const unpruefbar = { grundriss: 0, freistehend: 0 };
  const offenheiten: number[] = [];
  const schlimmste: { art: string; offen: number; x: number; z: number; gleich: number }[] = [];
  const miss = (g: Weltdaten['gebaeude'][number], geo: THREE.BufferGeometry) => {
    const b = kantenbilanz(geo);
    if (b.gleichlauf > 0) { mitGleichlauf++; gleichlaufGesamt += b.gleichlauf; }
    const poly = g.punkte.map(nachWelt);
    const mx = poly.reduce((s, q) => s + q[0], 0) / poly.length;
    const mz = poly.reduce((s, q) => s + q[1], 0) / poly.length;
    const befund = lochprobe(geo, poly);
    if ('nichtPruefbar' in befund) unpruefbar[befund.nichtPruefbar]++;
    else {
      offenheiten.push(befund.offen);
      if (befund.offen > 0.02 || b.gleichlauf > 0)
        schlimmste.push({ art: g.art, offen: befund.offen, x: mx, z: mz, gleich: b.gleichlauf });
    }
  };
  const berichte = () => {
    const mitLoch = offenheiten.filter(o => o > 0.02).length;
    zeile(`\n[W3 Körper]   ${offenheiten.length} Gebäude mit ${STRAHLEN} Strahlen von innen geprüft (Grundgesamtheit)`);
    if (unpruefbar.grundriss) zeile(`  · ${unpruefbar.grundriss} nicht prüfbar (entarteter Grundriss)`);
    if (unpruefbar.freistehend) zeile(`  · ${unpruefbar.freistehend} nicht prüfbar (Auge über dem Dach — Startpunkt, nicht Loch)`);
    zeile(`  Umgedrehte Flächen (G-128):   ${mitGleichlauf} Gebäude, ${gleichlaufGesamt} Kanten`);
    zeile(`  Offener Himmel von innen:     p50 ${(p(offenheiten, .5) * 100).toFixed(1)} % · p90 ${(p(offenheiten, .9) * 100).toFixed(1)} % · max ${(Math.max(...offenheiten) * 100).toFixed(1)} %`);
    if (mitLoch) {
      blocker++;
      zeile(`  ✗ ${mitLoch} Gebäude mit Loch (über 2 % offen)`);
      for (const s of schlimmste.sort((a, b) => b.offen - a.offen).slice(0, TOP))
        zeile(`      ${s.art.padEnd(10)} bei ${s.x.toFixed(0)},${s.z.toFixed(0)} — ${(s.offen * 100).toFixed(1)} % offen${s.gleich ? `, ${s.gleich} umgedreht` : ''}`);
    } else {
      zeile('  ✓ kein Gebäude offen über 2 %');
    }
    if (mitGleichlauf) blocker++;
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
  const satz = zerlegeBaender(welt, feld);
  const kacheln = baueKachelraster(feld);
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
  zeile(`  Höhe über Spiegel:  p50 ${p(ueber, .5).toFixed(2)} m · p90 ${p(ueber, .9).toFixed(2)} m · p99 ${p(ueber, .99).toFixed(2)} m · max ${Math.max(...ueber).toFixed(2)} m`);
  for (const art of ['bach', 'fall'] as const) {
    const a = jeArt[art];
    if (a.length) zeile(`    ${art.padEnd(5)} ${String(a.length).padStart(6)} Vertices — p50 ${p(a, .5).toFixed(2)} m · p99 ${p(a, .99).toFixed(2)} m · max ${Math.max(...a).toFixed(2)} m`);
  }
  zeile(`  Anteil über ${WASSER_TOLERANZ} m:  ${(schwebend / vertices * 100).toFixed(1)} %  (${schwebend} Vertices)`);
  if (schwebend) {
    blocker++;
    const gruppen = new Map<string, { d: number; x: number; z: number; n: number }>();
    for (const s of schlimmste) {
      const k = `${Math.round(s.x / 40)}:${Math.round(s.z / 40)}:${s.art}`;
      const v = gruppen.get(k);
      if (!v || s.d > v.d) gruppen.set(k, { d: s.d, x: s.x, z: s.z, n: (v?.n ?? 0) + 1 });
      else v.n++;
    }
    zeile(`  ✗ Wasser steht an ${gruppen.size} Stellen über ${WASSER_TOLERANZ} m über seinem Spiegel:`);
    for (const [, v] of [...gruppen].sort((a, b) => b[1].d - a[1].d).slice(0, TOP))
      zeile(`      bei ${v.x.toFixed(0)},${v.z.toFixed(0)} — ${v.d.toFixed(2)} m über Grund (${v.n} Vertices im Umkreis)`);
  }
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
      // Das Tor misst die Welt aus `oental.json`; Marken anderer Regionen stehen in deren Metern
      // (ADR-0014) und gehören in einen eigenen Lauf über ihre Welt (G-144).
      if (!o.ort || o.region !== 'oental') continue;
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
zeile(`Region: ${welt.gebaeude.length} Gebäude · ${feld.breiteMeter.toFixed(0)}×${feld.tiefeMeter.toFixed(0)} m`);
const koerper = koerperpruefung();
pruefeGebaeude(koerper.miss);
koerper.berichte();
pruefeWasser();
pruefeMarken();
zeile(`\n${blocker} Blocker\n`);
process.exit(blocker ? 1 : 0);
