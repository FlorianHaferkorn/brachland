/**
 * BRACHLAND — welcher Prop-Chunk in welcher Liste landet
 *
 * Zwei Listen teilen sich alle sichtbaren Chunks: die **Nahliste** mit einem
 * `InstancedMesh` je Chunk, und das **Bündel**, in dem entfernte Props je Art
 * stecken, Baeume seit D157 zusaetzlich je Formvariante (G-111 — 175 Draw Calls kosten auf dem
 * Zielgerät 2 ms, die 50.000 Dreiecke daneben fast nichts).
 *
 * ## Warum das eine eigene Datei ist
 *
 * Weil hier genau ein Fehler möglich ist, den man im Bild nicht sieht: dass ein
 * Chunk in **keiner** der beiden Listen landet. Die Listen werden verschieden
 * oft neu bestimmt — die Nahliste alle 8 m, das Bündel alle 60 m —, und wer die
 * Grenze zwischen ihnen in beiden Fällen an der aktuellen Position festmacht,
 * bekommt ein wanderndes Loch: Chunks, die die 110-m-Grenze nach aussen
 * überqueren, fallen aus der Nahliste und sind bis zu 60 m lang noch nicht im
 * Bündel. Umgekehrt wären sie doppelt da.
 *
 * Die Lösung ist ein **gemeinsamer Anker**: Die Zugehörigkeit entscheidet der
 * Punkt, an dem das Bündel zuletzt gebaut wurde. Beide Listen wechseln damit im
 * selben Durchlauf, und dazwischen ist die Zuordnung fest.
 *
 * Als reine Funktion, damit `tests/propauswahl.test.ts` einen ganzen Lauf
 * durchsimulieren und nachweisen kann, dass kein Chunk verschwindet — im
 * Rendering wäre das ein Baum, der für ein paar Schritte weg ist, und darauf
 * fällt niemand rechtzeitig herein.
 */
import { STIMMUNGSORT } from '../world/wehrstimmung.js';
import { HOF_GRUEN_AN, HOF_STRAUCH_WEIT } from '../world/echt.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import { HOF_UNIFORM } from '../world/hofplatz.js';
import { istHofBusch } from '../world/hofgruenwahl.js';
import { VARIANTEN, type PropArt, type PropChunk, type PropInstanz } from '../world/props.js';
import { ATTRAPPE_AB, MITTEL_AB, FERN_NEUBEWERTUNG, PROP_NEUBEWERTUNG, TERRAIN_SICHT } from './sichtweiten.js';

export type PropStufe = 'nah' | 'mittel' | 'fern';

/**
 * In der **Mittelstufe** fallen die Varianten kleiner Props zusammen; Baeume behalten sie (D157).
 *
 * `chunkeProps` schlüsselt nach (Art, Variante, Kachel). Seit D157 bleiben Baeume
 * ausgenommen: ihre Formvariante muss ueber die Stufen gleich bleiben. Kleine
 * Props sparen weiterhin einen Draw Call je Variante und Kachel.
 *
 * Historische Messung vor der Baumausnahme an vier Orten (27.08.2026): Von den montierten Nahmeshes sind
 * **86 % Mittelstufe** — 84 von 98, 123 von 123, 171 von 199, 75 von 91. Legt
 * man sie je (Art, Kachel) zusammen, bleiben **30, 36, 48, 20**.
 *
 * Der Unterschied zu der bei D99 verworfenen Bündelung ist die **Kachel**: Sie
 * bleibt erhalten. Die Hüllkugel behält ihre 52 m, das Frustum schneidet weiter
 * wie bisher — es fällt nur die Variantenachse weg. Genau deshalb wirkt es hier
 * und dort nicht.
 *
 * Was bleibt: Farbe (`propTon` je Instanz aus deren **eigener** Variante),
 * Drehung und Größe. Was wegfällt: die Form. Ab 110 m ist es ohnehin dieselbe
 * Attrappe für alle kleinen Props. Fuer Baeume gilt diese Formvereinfachung nicht.
 */
const MITTEL_VARIANTE = 0;

/**
 * Arten, deren Stufenwechsel man sieht. Ein Grasbüschel, das 30 m entfernt von
 * der Nah- auf die Mittelstufe springt, fällt niemandem auf; eine 18 m hohe
 * Fichte schon. Die Liste entscheidet, wo die Teilung auf der Schwelle ihren
 * Aufruf wert ist (D162) — dieselben zwei Arten, die auch `legeMittelZusammen`
 * seit D157 von der Variantenzusammenlegung ausnimmt.
 */
const BAUM: ReadonlySet<PropArt> = new Set<PropArt>(['nadelbaum', 'laubbaum']);

/**
 * Arten, die die Sichtweite „weit“ (D247) **nicht** streckt: Blume (25 cm) und Pilz (15 cm) sind
 * jenseits ihrer 55/45 m kleiner als ein Pixel. Gestreckt kosteten sie nur Aufrufe (gemessen:
 * an zwei Standorten zusammen 21 Chunks mehr, ohne etwas im Bild).
 */
const KLEINKRAM: ReadonlySet<PropArt> = new Set<PropArt>(['blume', 'pilz']);

/**
 * Arten, deren Mittelstufe ihre Varianten **nicht** zusammenlegt (D157 Bäume, D231 Findlinge). Die
 * Variantenhöhe steckt in der Datei, nicht in der Instanzskalierung: Zusammengelegt stand jeder
 * Findling ab 45 m als `findling_scan_a` (0,45 m) da — ein 3-m-Block schrumpfte auf Kniehöhe.
 */
const FORM_BEHALTEN: ReadonlySet<PropArt> = new Set<PropArt>(['nadelbaum', 'laubbaum', 'findling']);

export interface Auswahl {
  /** Chunks mit eigenem Mesh, je nach Abstand in voller oder mittlerer Auflösung. */
  nah: { c: PropChunk; stufe: PropStufe }[];
  /** Attrappen, nach Art gebündelt. Nur befüllt, wenn `bauBuendel` gesetzt ist. */
  buendel: Map<PropArt, PropChunk[]>;
  /**
   * Kacheln, die in **diesem** Durchlauf Attrappen sind — unabhängig davon, ob das Bündel
   * neu gebaut wurde. Der Aufrufer reicht sie beim nächsten Mal als `warGebuendelt` zurück,
   * damit die Kette keine Stufe überspringt (D164). Der Schlüssel ist derselbe wie in
   * `legeMittelZusammen`: Art und Kachelmitte.
   */
  buendelKacheln: Set<string>;
}

interface PropAnkerstand {
  quelle: readonly PropChunk[];
  x: number;
  z: number;
  weite: number;
  kandidaten: PropChunk[];
  buendelKacheln?: Set<string>;
}

/** Nahkandidaten und Fernzuordnung bleiben zwischen zwei Fernankern gleich. */
export interface PropAnkerCache {
  stand?: PropAnkerstand;
  nahgruppen?: Map<string, PropChunk>;
  /** Die Szene fragt die letzte Zuordnung aus dem Anker ab. Die vollständige Schlüsselliste bleibt abrufbar. */
  fernschluesselBeiBedarf?: boolean;
}

/** Die Findlingsprobe benutzt die modellierte Höhe und die vorhandene Instanzskalierung. */
export interface Findlingsbild {
  pixelProMeter: number;
  mittel: WeakMap<PropInstanz, boolean>;
}

/** Weiträumige Auswahl über stationäre Chunkmitten. Die Listen enthalten Quellindizes,
 * damit sich auch bei Kachelwechseln die Instanzreihenfolge im GPU-Puffer erhält. */
const RASTER_METER = 256;
const propRaster = new WeakMap<readonly PropChunk[], {
  zellen: Map<string, number[]>; radius: number; sicht: number;
}>();

function ankerUmfeld(chunks: readonly PropChunk[], anker: readonly [number, number], nah: number, fern: boolean): readonly PropChunk[] {
  let raster = propRaster.get(chunks);
  if (!raster) {
    raster = { zellen: new Map(), radius: 0, sicht: TERRAIN_SICHT };
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const zelle = `${Math.floor(c.mitte[0] / RASTER_METER)}:${Math.floor(c.mitte[1] / RASTER_METER)}`;
      const liste = raster.zellen.get(zelle);
      if (liste) liste.push(i); else raster.zellen.set(zelle, [i]);
      raster.radius = Math.max(raster.radius, c.radius);
      if (KLEINKRAM.has(c.art)) raster.sicht = Math.max(raster.sicht, c.sichtweite);
    }
    propRaster.set(chunks, raster);
  }
  const reichweite = fern ? Math.max(nah, raster.sicht + raster.radius + FERN_NEUBEWERTUNG) : nah;
  const x0 = Math.floor((anker[0] - reichweite) / RASTER_METER), x1 = Math.floor((anker[0] + reichweite) / RASTER_METER);
  const z0 = Math.floor((anker[1] - reichweite) / RASTER_METER), z1 = Math.floor((anker[1] + reichweite) / RASTER_METER);
  // Für kleine Karten oder sehr große Reichweiten ist die Quellliste bereits günstiger.
  if (!Number.isFinite(reichweite + anker[0] + anker[1]) || (x1 - x0 + 1) * (z1 - z0 + 1) >= raster.zellen.size) return chunks;
  const indizes: number[] = [];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const zelle = raster.zellen.get(`${x}:${z}`);
    if (zelle) for (const i of zelle) indizes.push(i);
  }
  return indizes.sort((a, b) => a - b).map(i => chunks[i]);
}

/** Wechselnde Instanzzahlen einer Nah-/Mittelgruppe passen bis zur nächsten Zweierpotenz ins gleiche Mesh. */
export function propPufferKapazitaet(bisher: number, anzahl: number): number {
  return Math.max(bisher, 2 ** Math.ceil(Math.log2(Math.max(1, anzahl))));
}

/** Die Reihenfolge entspricht den Matrix- und Farbattributen im Instanzpuffer. */
export function gleicheInstanzen(a: readonly PropInstanz[], b: readonly PropInstanz[]): boolean {
  return a === b || (a.length === b.length && a.every((instanz, i) => instanz === b[i]));
}

function fernschluessel(stand: PropAnkerstand): Set<string> {
  if (stand.buendelKacheln) return stand.buendelKacheln;
  const liste = new Set<string>();
  const ab = ATTRAPPE_AB * stand.weite;
  for (const c of stand.quelle) {
    if (Math.hypot(stand.x - c.mitte[0], stand.z - c.mitte[1]) > ab) {
      liste.add(`${c.art}|${c.mitte[0]}|${c.mitte[1]}`);
    }
  }
  stand.buendelKacheln = liste;
  return liste;
}

/**
 * Welche der zwei verschieden getakteten Listen neu gebaut werden muss.
 * Ein neuer Fernanker erzwingt die Nahliste mit: Er verschiebt ihre gemeinsame
 * Grenze, auch wenn die letzte Nahbewertung weniger als 8 m zurueckliegt.
 */
export function propListenNeu(nahAbstand: number, fernAbstand: number): { nah: boolean; fern: boolean } {
  const fern = !(fernAbstand < FERN_NEUBEWERTUNG);
  return { nah: fern || !(nahAbstand < PROP_NEUBEWERTUNG), fern };
}

/**
 * Chunks auf die beiden Listen verteilen.
 *
 * @param p       aktuelle Kameraposition (x, z)
 * @param anker   Position, an der das Bündel zuletzt gebaut wurde (x, z)
 * @param bauBuendel  ob das Bündel in diesem Durchlauf neu befüllt wird
 * @param warGebuendelt  Kacheln, die im **vorigen** Durchlauf Attrappen waren — siehe unten
 * @param weite   Sichtweitenfaktor (D247, `Qualitaet.weite`): streckt beide Baumstufen und die
 *                Sichtweite jeder Art, höchstens bis `TERRAIN_SICHT`. 1 = Schwellen wie gemessen
 */
export function waehleProps(
  chunks: readonly PropChunk[], p: readonly [number, number],
  anker: readonly [number, number], bauBuendel: boolean,
  warGebuendelt?: ReadonlySet<string>, weite = 1, cache?: PropAnkerCache, findlingsbild?: Findlingsbild,
): Auswahl {
  const attrappeAb = ATTRAPPE_AB * weite, mittelAb = MITTEL_AB * weite;
  const sicht = (c: PropChunk) => KLEINKRAM.has(c.art) ? c.sichtweite : Math.min(TERRAIN_SICHT, c.sichtweite * weite);
  const nah: { c: PropChunk; stufe: PropStufe }[] = [];
  const buendel = new Map<PropArt, PropChunk[]>();
  const stand = cache?.stand;
  const bekannt = !bauBuendel && stand !== undefined && stand.quelle === chunks
    && stand.x === anker[0] && stand.z === anker[1] && stand.weite === weite;
  const fernBeiBedarf = cache?.fernschluesselBeiBedarf === true;
  const buendelKacheln = bekannt ? stand.buendelKacheln : fernBeiBedarf ? undefined : new Set<string>();
  const alterAnker = fernBeiBedarf && !warGebuendelt ? stand : undefined;
  const alteSchluessel = warGebuendelt ?? (alterAnker && alterAnker.quelle !== chunks ? fernschluessel(alterAnker) : undefined);
  const kandidaten: PropChunk[] | null = cache && !bekannt ? [] : null;

  const umfeld = bekannt ? stand.kandidaten : fernBeiBedarf ? ankerUmfeld(chunks, anker, attrappeAb, bauBuendel) : chunks;
  for (const c of umfeld) {
    if (!bekannt) {
      const dx = anker[0] - c.mitte[0], dz = anker[1] - c.mitte[1];
      if (fernBeiBedarf) {
        // Der Abstand auf einer Achse unterschätzt den tatsächlichen Abstand.
        // Nur sicher unsichtbare Fern-Props vor der exakten Prüfung auslassen.
        const achse = Math.max(Math.abs(dx), Math.abs(dz));
        if (achse > attrappeAb && (!bauBuendel || achse - c.radius > sicht(c) + FERN_NEUBEWERTUNG)) continue;
      }
      const vomAnker = Math.hypot(dx, dz);
      if (vomAnker > attrappeAb) {
        buendelKacheln?.add(`${c.art}|${c.mitte[0]}|${c.mitte[1]}`);
        // Sichtweite um die Ankerstrecke erweitert: Was in den nächsten 60 m in
        // Reichweite gerät, ist schon drin, statt später hineinzupoppen.
        if (bauBuendel && vomAnker - c.radius <= sicht(c) + FERN_NEUBEWERTUNG) {
          let ziel = buendel.get(c.art);
          if (!ziel) { ziel = []; buendel.set(c.art, ziel); }
          ziel.push(c);
        }
        continue;
      }
      kandidaten?.push(c);
    }
    const mitte = Math.hypot(p[0] - c.mitte[0], p[1] - c.mitte[1]);
    // Sichtbarkeit über den **nächsten Rand**: Ein Chunk, von dem eine Ecke in
    // Reichweite ragt, muss gezeichnet werden.
    if (mitte - c.radius > sicht(c)) continue;
    /**
     * Nah gegen Mittel über die **Mitte**, nicht über den Rand.
     *
     * Vorher stand hier `mitte - radius`. Bei 120-m-Chunks sind das 90 m Radius,
     * das Nahfeld reichte also bis 165 m statt bis 75 — und weil ein Chunk nur
     * ganz oder gar nicht umschaltet, wurden rund tausend Fichten in voller
     * Auflösung gezeichnet: gemessen 537.000 Dreiecke, wo 200.000 erwartet
     * waren. Über die Mitte gerechnet hebt der Fehler sich auf.
     */
    /**
     * **Nur der Chunk auf der Schwelle wird je Baum entschieden** (D162).
     *
     * Die Entscheidung über die Mitte ist im Mittel richtig und am Rand falsch:
     * Ein Chunk ist 70 m breit, sein Radius also 52,5 m. Kippt er bei 46 m
     * Mittenabstand geschlossen auf `mittel`, wechseln damit auch die Bäume an
     * seinem vorderen Rand die Silhouette — und die stehen dann keine 46 m
     * entfernt, sondern wenige Meter vor der Kamera. Gemessen an vier
     * Waldstandorten trugen **5,7 bis 9,6 %** der Bäume innerhalb von 260 m die
     * falsche Stufe, und der nächste zu grob gezeichnete stand bei **16,9 m**.
     * Genau das sieht man als Sprung, wenn der Chunk beim Weitergehen umklappt.
     *
     * **Der Ausweg ist nicht, überall je Instanz zu entscheiden.** Das kostet
     * einen Draw Call je Stufe und Chunk statt einen je Chunk, und gemessen war
     * das zu teuer: für **alle** Arten geteilt kamen an fünf Standorten 6, 31,
     * 26, 25 und 9 zusätzliche Einträge dazu — am Stauwehr 80 → 111, also +39 %.
     * Nach D100, wo um jeden Aufruf gerungen wurde, ist das der falsche Handel.
     *
     * Deshalb zwei Verengungen, beide gemessen:
     * - **Nur Bäume.** Gras, Büsche, Blumen, Totholz und Findlinge stellen die
     *   Masse der Chunks, und an ihnen sieht man den Stufenwechsel nicht. Damit
     *   fallen die Zusatzaufrufe auf 0, 18, 15, 16 und 2.
     * - **Nur der Ring, durch den die Schwelle wirklich läuft**
     *   (`|mitte − MITTEL_AB| < radius`) **und nur, wenn beide Seiten besetzt
     *   sind.** Alles andere behält seine eine Entscheidung und seinen einen
     *   Aufruf.
     *
     * Was damit **nicht** behoben ist und offen bleibt: Gras und Büsche tragen
     * weiter die Chunkstufe (der nächste zu grob gezeichnete Busch stand bei
     * 17 m), und dieselbe Bauart gilt an der Attrappengrenze, die zusätzlich
     * über den **Anker** entscheidet und damit noch gröber ist.
     */
    /**
     * **Die Kette überspringt keine Stufe** (D164).
     *
     * Gemessen mit `tools/mess/lodlauf.mjs` über 24 s Lauf in den Wald bei der Felsmulde:
     * 76 Stufenwechsel, davon **6 × `fern→nah`** — ein Baum sprang vom 12-Dreieck-Kegel
     * direkt auf das volle Modell, ohne die Mittelstufe je zu berühren. Genau das sieht
     * man als Ploppen.
     *
     * Die Ursache ist die **Ankerstrecke**: Ob ein Chunk Attrappe ist, entscheidet
     * `vomAnker`, und der Anker zieht erst alle `FERN_NEUBEWERTUNG` = 60 m nach. Läuft
     * die Figur in dieser Zeit auf einen gebündelten Chunk zu, steht er beim Nachziehen
     * unter Umständen schon innerhalb der 45 m der Nahstufe. Gemessen kam der nächste so
     * gezeichnete Baum auf **28,6 m** heran.
     *
     * Was hier **nicht** hilft und gemessen wurde: den Anker früher nachziehen (31 statt
     * 4 Bündelneubauten je 232 m, Fehler nur 28,6 → 69 m) oder Hysterese je Chunk
     * (10–17 Neubauten, 46–63 m). Beides kauft wenig für viel, weil der Rest gar nicht
     * vom Anker kommt: Die Entscheidung fällt über die **Chunkmitte**, und bei 52,5 m
     * Radius liegt der nächste Baum eines gerade noch gebündelten Chunks rechnerisch bei
     * 110 − 52,5 = **57,5 m**. Tiefer kommt keine Schwellenregel.
     *
     * Also nicht an der Schwelle drehen, sondern den **Übergang** erzwingen: Ein Chunk,
     * der im vorigen Durchlauf Attrappe war, bekommt höchstens die Mittelstufe. Die
     * Nahliste wird alle 8 m neu bestimmt, die Zwischenstufe steht also höchstens einen
     * Schritt lang — und ein Baum auf Mittelstufe statt Nahstufe für 8 m Weg ist
     * unsichtbar gegen einen Kegel, der zum Baum wird.
     */
    const kamAusDemBuendel = alteSchluessel?.has(`${c.art}|${c.mitte[0]}|${c.mitte[1]}`)
      ?? (alterAnker !== undefined
        && Math.hypot(alterAnker.x - c.mitte[0], alterAnker.z - c.mitte[1]) > ATTRAPPE_AB * alterAnker.weite);
    if (kamAusDemBuendel) { nah.push({ c, stufe: 'mittel' }); continue; }
    if (findlingsbild && c.art === 'findling' && c.instanzen.length > 0) {
      const hoehe = VARIANTEN.findling[c.variante]?.hoehe ?? VARIANTEN.findling[0].hoehe;
      const nahe: PropInstanz[] = [], mittlere: PropInstanz[] = [];
      for (const i of c.instanzen) {
        const abstand = Math.hypot(p[0] - i.position[0], p[1] - i.position[2]);
        const pixel = hoehe * i.skalierung * findlingsbild.pixelProMeter / Math.max(abstand, 0.01);
        const mittel = pixel < (findlingsbild.mittel.get(i) ? 24 : 18);
        findlingsbild.mittel.set(i, mittel);
        (mittel ? mittlere : nahe).push(i);
      }
      if (nahe.length) nah.push({ c: mittlere.length ? { ...c, instanzen: nahe } : c, stufe: 'nah' });
      if (mittlere.length) nah.push({ c: nahe.length ? { ...c, instanzen: mittlere } : c, stufe: 'mittel' });
      continue;
    }
    if (BAUM.has(c.art) && Math.abs(mitte - mittelAb) < c.radius && c.instanzen.length > 0) {
      const nahe: PropInstanz[] = [], mittlere: PropInstanz[] = [];
      for (const i of c.instanzen) {
        const d = Math.hypot(p[0] - i.position[0], p[1] - i.position[2]);
        (d > mittelAb ? mittlere : nahe).push(i);
      }
      // **Nur teilen, wenn wirklich beide Seiten besetzt sind.** Liegt alles auf
      // einer Seite — der häufigere Fall, auch im Schwellenring —, bleibt es bei
      // einem Eintrag und damit bei einem Aufruf, und das Chunk-Objekt wird nicht
      // einmal kopiert. Ein Eintrag mit leerer Instanzliste wäre ein Aufruf für
      // nichts, und ein Chunk, der dabei aus **beiden** Listen fällt, wäre der
      // Fehler, den der Lauf-Test oben seit G-111 sucht.
      if (nahe.length > 0 && mittlere.length > 0) {
        nah.push({ c: { ...c, instanzen: nahe }, stufe: 'nah' });
        nah.push({ c: { ...c, instanzen: mittlere }, stufe: 'mittel' });
      } else {
        nah.push({ c, stufe: mittlere.length > 0 ? 'mittel' : 'nah' });
      }
      continue;
    }
    nah.push({ c, stufe: mitte > mittelAb ? 'mittel' : 'nah' });
  }
  const neu = bekannt ? stand : { quelle: chunks, x: anker[0], z: anker[1], weite, kandidaten: kandidaten ?? [], buendelKacheln };
  if (cache && kandidaten) cache.stand = neu;
  const gruppen = legeMittelZusammen(nah);
  if (cache) {
    const vorher = stand?.quelle === chunks ? cache.nahgruppen : undefined;
    const aktuell = new Map<string, PropChunk>();
    for (const gruppe of gruppen) {
      const c = gruppe.c;
      const id = `${gruppe.stufe}|${c.art}|${c.variante}|${c.mitte[0]}|${c.mitte[1]}`;
      const alt = vorher?.get(id);
      if (alt && alt !== c && alt.radius === c.radius && alt.sichtweite === c.sichtweite
          && gleicheInstanzen(alt.instanzen, c.instanzen)) gruppe.c = alt;
      aktuell.set(id, gruppe.c);
    }
    cache.nahgruppen = aktuell;
  }
  return {
    nah: gruppen, buendel,
    get buendelKacheln() { return fernschluessel(neu); },
  };
}

/**
 * Mittelstufen-Chunks derselben Art und Kachel zu einem zusammenfassen.
 *
 * Die Nahstufe bleibt unangetastet. Warum überhaupt, steht bei
 * `MITTEL_VARIANTE`.
 *
 * Zwei Dinge, auf die der Test achtet, weil sie im Bild nicht auffallen würden:
 * Es darf keine Instanz verlorengehen und keine doppelt auftauchen. Ein
 * verschwundener Grasbüschel unter 3.000 sieht aus wie nichts.
 */
function legeMittelZusammen(
  eintraege: { c: PropChunk; stufe: PropStufe }[],
): { c: PropChunk; stufe: PropStufe }[] {
  const heraus: { c: PropChunk; stufe: PropStufe }[] = [];
  const zusammen = new Map<string, PropChunk>();
  for (const e of eintraege) {
    // Baumvarianten behalten dieselbe Silhouette auf jeder Stufe (D157).
    if (e.stufe !== 'mittel' || FORM_BEHALTEN.has(e.c.art) || (e.c.art === 'totholz' && e.c.variante >= 9) || (e.c.art === 'busch' && (e.c.variante >= STRAUCH_BEGINN || (HOF_GRUEN_AN && istHofBusch(e.c.mitte, e.c.radius))))) { heraus.push(e); continue; }
    const c = e.c;
    const schluessel = `${c.art}|${c.mitte[0]}|${c.mitte[1]}`;
    const da = zusammen.get(schluessel);
    if (da) {
      // Neues Array, nicht `push` auf das des ersten Chunks — der liegt in der
      // Liste, aus der bei jedem Schritt neu ausgewählt wird, und würde sonst
      // von Bild zu Bild weiterwachsen.
      da.instanzen = da.instanzen.concat(c.instanzen);
      continue;
    }
    const neu: PropChunk = { ...c, variante: MITTEL_VARIANTE, instanzen: c.instanzen.slice() };
    zusammen.set(schluessel, neu);
    heraus.push({ c: neu, stufe: 'mittel' });
  }
  return heraus;
}

/** Lokale Hofsträucher behalten neben den Baumvarianten auch ihre bisherige Schattenklasse. */
export function buendleFernProps(chunks: ReadonlyMap<PropArt, PropChunk[]>): {
  art: PropArt; variante: number; instanzen: PropInstanz[]; hofStrauch?: boolean; hofSchatten?: boolean;
}[] {
  const gruppen = new Map<string, {
    art: PropArt; variante: number; instanzen: PropInstanz[]; hofStrauch?: boolean; hofSchatten?: boolean;
  }>();
  for (const [art, teile] of chunks) {
    const baum = art === 'nadelbaum' || art === 'laubbaum';
    for (const c of teile) {
      const hofStrauch = HOF_STRAUCH_WEIT && art === 'busch' && c.variante < STRAUCH_BEGINN && istHofBusch(c.mitte, c.radius);
      const hofSchatten = hofStrauch && HOF_UNIFORM.bereit.value > 0
        && Math.hypot(c.mitte[0] - HOF_UNIFORM.mitte.value.x, c.mitte[1] - HOF_UNIFORM.mitte.value.y) < 60;
      // chunkeProps ordnet jede Kachel nach Variante. Auch gemischte Eingaben
      // behalten ihre Reihenfolge und wechseln die Gruppe erst bei einer neuen Variante.
      let gruppe: ReturnType<typeof gruppen.get>;
      for (const p of c.instanzen) {
        const variante = baum || hofStrauch || (art === 'totholz' && p.variante >= 9) || (art === 'busch' && p.variante >= STRAUCH_BEGINN) ? p.variante : 0;
        if (!gruppe || gruppe.variante !== variante) {
          const id = `${art}:${variante}${hofStrauch ? `:hof:${hofSchatten ? 1 : 0}` : ''}`;
          gruppe = gruppen.get(id);
          if (!gruppe) {
            gruppe = { art, variante, instanzen: [] };
            if (hofStrauch) gruppe.hofStrauch = true;
            if (hofSchatten) gruppe.hofSchatten = true;
            gruppen.set(id, gruppe);
          }
        }
        gruppe.instanzen.push(p);
      }
    }
  }
  return [...gruppen.values()];
}

/** D1847. Nur vom Tal aus. Die hintere Baumreihe wechselt am
 * Nahanker zur eigenen Fernansicht. Die übrigen Werfer je Netz
 * bündeln, Kamera und Licht erhalten getrennte Instanzlisten. */
export function wehrBaumgruppen(nah:Auswahl['nah'], x:number, z:number, achse:number, mitte:number) {
  if (x<=achse || Math.hypot(x-achse,z-mitte)>STIMMUNGSORT.voll) return nah;
  const aus:Auswahl['nah']=[], gruppen=new Map<string,PropChunk>();
  for (const eintrag of nah) {
    const {c,stufe}=eintrag;
    if (!BAUM.has(c.art)) { aus.push(eintrag); continue; }
    for (const baum of c.instanzen) {
      const [u,,v]=baum.position;
      const bild = stufe==='mittel' && u<achse && Math.hypot(x-u,z-v)>=75 ? 'fern' : stufe;
      const id=c.art+':'+c.variante+':'+bild+':'+!!baum.wild;
      let gruppe=gruppen.get(id);
      if (!gruppe) {
        gruppe={...c,instanzen:[],mitte:[achse,mitte],radius:0};
        gruppen.set(id,gruppe);
        aus.push({c:gruppe,stufe:bild});
      }
      gruppe.radius=Math.max(gruppe.radius,Math.hypot(u-achse,v-mitte));
      gruppe.instanzen.push(baum);
    }
  }
  return aus;
}
