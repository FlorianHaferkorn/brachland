/** D311: Puffer unveränderter räumlicher Kachelgruppen beim Nachladen behalten. */
import { ArrayCamera, Box3, BufferAttribute, BufferGeometry, Frustum, Group, Matrix4 } from 'three';
import { mergeAttributes, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Camera, Mesh } from 'three';
import type { Kachel } from './lod.js';

type Quelle = { reihe: number; spalte: number; geometrie: BufferGeometry };
export type Kachelsammlung = Map<string, Quelle[]>;
export type Kachelpuffer = Map<string, { quellen: BufferGeometry[]; geometrie: BufferGeometry }>;

export function sammleKachel(sammlung: Kachelsammlung, kachel: Kachel, geometrie: BufferGeometry, art: string, seite = 4): void {
  // Zwei bis vier 64-m-Kacheln je Achse halten den Upload klein und die Aufrufzahl begrenzt.
  const schluessel = `${art}:${Math.floor(kachel.ix / seite)}:${Math.floor(kachel.iz / seite)}`;
  const quelle = { reihe: kachel.iz, spalte: kachel.ix, geometrie };
  const gruppe = sammlung.get(schluessel);
  if (gruppe) gruppe.push(quelle);
  else sammlung.set(schluessel, [quelle]);
}

type Kachelbereich = { start: number; ende: number; box: Box3 };
const bereiche = new WeakMap<BufferGeometry, Kachelbereich[]>();

/** Die Teilkacheln liegen in zusammenhängenden Index-/Vertexbereichen. Ihre Hüllen bleiben nach
 * dem Bau fest, auch wenn das Rendernetz später ein anderer Bänder- oder Terrainpuffer nutzt. */
function* merkeBereiche(gesamt: BufferGeometry, quellen: BufferGeometry[], fein: boolean): Generator<void> {
  // D1700 prüft auch für eine einzelne Feinkachel die Entfernung.
  if (quellen.length < 2 && !fein) return;
  const kacheln: Kachelbereich[] = [];
  let start = 0;
  for (const quelle of quellen) {
    if (!quelle.boundingBox) {
      quelle.computeBoundingBox();
      yield;
    }
    const ende = start + (quelle.index ?? quelle.attributes.position).count;
    kacheln.push({ start, ende, box: quelle.boundingBox! });
    start = ende;
  }
  bereiche.set(gesamt, kacheln);
}

/** Bei Teilsicht reicht der bisherige Zeichenaufruf vom ersten bis zum letzten sichtbaren
 * Quellstück. Dazwischen bleiben Dreiecksreihenfolge, Tiefe und Material unverändert. */
export function nutzeKachelbereiche(netz: Mesh | null, bisMeter = Infinity): void {
  if (!netz) return;
  const matrix = new Matrix4(), sicht = new Frustum();
  const welt = new Box3();
  let geaendert = false, start = 0, anzahl = Infinity;
  // D1700. Starre Hauskacheln liegen in Weltmetern. Die Entfernung
  // zur nächsten Kante unterschätzt den Abstand jedes Fragments.
  const trifft = (box: Box3, eng: unknown, kamera: Camera) =>
    (bisMeter === Infinity || box.distanceToPoint(kamera.position) <= bisMeter) &&
    (eng instanceof Frustum ? eng.intersectsBox(welt.copy(box).applyMatrix4(netz.matrixWorld)) : sicht.intersectsBox(box));
  const setze = (kamera: Camera, g: BufferGeometry) => {
    const kacheln = bereiche.get(g);
    if (!kacheln || kamera instanceof ArrayCamera) return;
    start = g.drawRange.start;
    anzahl = g.drawRange.count;
    matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse).multiply(netz.matrixWorld);
    sicht.setFromProjectionMatrix(matrix, kamera.coordinateSystem, kamera.reversedDepth);
    const eng = kamera.userData.werfersicht;
    let links = 0, rechts = kacheln.length - 1;
    while (links <= rechts && !trifft(kacheln[links].box, eng, kamera)) links++;
    while (rechts > links && !trifft(kacheln[rechts].box, eng, kamera)) rechts--;
    if (links === 0 && rechts === kacheln.length - 1) return;
    const ab = links <= rechts ? Math.max(start, kacheln[links].start) : start;
    g.setDrawRange(ab, links <= rechts ? Math.max(0, Math.min(start + anzahl, kacheln[rechts].ende) - ab) : 0);
    geaendert = true;
  };
  const zurueck = () => {
    if (geaendert) netz.geometry.setDrawRange(start, anzahl);
    geaendert = false;
  };
  netz.onBeforeRender = (_gl, _szene, kamera, g) => setze(kamera, g);
  netz.onBeforeShadow = (_gl, _szene, _kamera, sonne, g) => setze(sonne, g);
  netz.onAfterRender = netz.onAfterShadow = zurueck;
}

/** Hauskacheln bereits in der Projektion prüfen. Der Zeichenbereich im
 * onBeforeRender kommt zu spät, um den ersten Upload zu vermeiden. Nur
 * für starre Netze. Die Sonne liefert ihren eigenen, erweiterten Blick. */
export function nutzeHausbereiche(netz: Mesh | null): void {
  if (!netz) return;
  nutzeKachelbereiche(netz);
  const welt = new Box3();
  netz.intersectsFrustum = f => {
    if (!f.intersectsObject(netz)) return false;
    const teile = bereiche.get(netz.geometry);
    if (!teile || !(f instanceof Frustum)) return true;
    for (const teil of teile) {
      if (f.intersectsBox(welt.copy(teil.box).applyMatrix4(netz.matrixWorld))) return true;
    }
    return false;
  };
}

/** Auch die Reihenfolge der Quellen bleibt bei einer anderen Spielerposition stabil. */
export function aktualisiereKachelpuffer(alt: Kachelpuffer, sammlung: Kachelsammlung, sichtgrenzen = false): Kachelpuffer {
  const arbeit = bereiteKachelpuffer(alt, sammlung, undefined, false, sichtgrenzen);
  for (let schritt = arbeit.next(); ; schritt = arbeit.next()) {
    if (schritt.done) return schritt.value;
  }
}

/** Kacheln ohne Morph-Ziele, mit und ohne Index. Typ und Reihenfolge bleiben wie bei Three. */
export function* fuegeKachelnGestaffelt(quellen: BufferGeometry[]): Generator<void, BufferGeometry | null> {
  const namen = Object.keys(quellen[0].attributes);
  const indiziert = !!quellen[0].index;
  const kompatibel = quellen.every(g => !!g.index === indiziert && g.hasAttribute('position')
    && !g.morphTargetsRelative && Object.keys(g.morphAttributes).length === 0
    && Object.keys(g.attributes).length === namen.length && namen.every(n => g.hasAttribute(n)));
  if (!kompatibel) return mergeGeometries(quellen, false);

  const geometrie = new BufferGeometry();
  if (indiziert) {
    const ecken = quellen.reduce((anzahl, g) => anzahl + g.attributes.position.count, 0);
    const anzahl = quellen.reduce((summe, g) => summe + g.index!.count, 0);
    const indizes = ecken > 65535 ? new Uint32Array(anzahl) : new Uint16Array(anzahl);
    let start = 0, offset = 0, maximum = 0;
    for (const g of quellen) {
      const index = g.index!;
      for (let i = 0; i < index.count; i++) {
        const wert = offset + index.getX(i);
        indizes[start++] = wert;
        if (wert > maximum) maximum = wert;
      }
      offset += g.attributes.position.count;
      yield;
    }
    geometrie.setIndex(new BufferAttribute(indizes instanceof Uint32Array && maximum < 65535
      ? new Uint16Array(indizes) : indizes, 1));
  }
  for (const name of namen) {
    const attribut = mergeAttributes(quellen.map(g => g.attributes[name] as BufferAttribute));
    if (!attribut) return null;
    geometrie.setAttribute(name, attribut);
    yield;
  }
  return geometrie;
}

/** D1500: Ein fehlgeschlagener Zusammenbau darf keine belegte Gruppe verschwinden lassen.
 * Die ausführliche Liste entsteht ausschließlich im Fehlerfall. */
export function verlangeKachelgeometrie(geometrie: BufferGeometry | null, quellen: BufferGeometry[], teil: string): BufferGeometry {
  if (geometrie) return geometrie;
  const liste = quellen.map((g, i) => {
    const attribute = Object.entries(g.attributes).map(([name, a]) =>
      `${name}×${a.itemSize} ${a.array.constructor.name}${a.normalized ? ' normiert' : ''}`);
    return `Teil ${i} ${g.name || 'Kachel'} (${g.index ? 'mit' : 'ohne'} Index) [${attribute.join(', ')}]`;
  });
  throw new Error(`Zusammenbau ${teil} fehlgeschlagen: ${liste.join(' | ')}`);
}

/** Unterbricht nur nach einer tatsächlichen Pufferkopie. Alte Puffer bleiben bis zur Freigabe nutzbar. */
export function* bereiteKachelpuffer(alt: Kachelpuffer, sammlung: Kachelsammlung,
  vorladen?: (geometrie: BufferGeometry) => boolean, kopienVerteilen = false, sichtgrenzen = false): Generator<void, Kachelpuffer> {
  const neu: Kachelpuffer = new Map();
  for (const [schluessel, gruppe] of sammlung) {
    const quellen = gruppe.sort((a, b) => a.reihe - b.reihe || a.spalte - b.spalte).map(q => q.geometrie);
    const vorher = alt.get(schluessel);
    if (vorher && vorher.quellen.length === quellen.length && quellen.every((g, i) => vorher.quellen[i] === g)) {
      neu.set(schluessel, vorher);
      continue;
    }
    const ergebnis = kopienVerteilen
      ? yield* fuegeKachelnGestaffelt(quellen) : mergeGeometries(quellen, false);
    const geometrie = verlangeKachelgeometrie(ergebnis, quellen, schluessel);
    neu.set(schluessel, { quellen, geometrie });
    yield;
    if (kopienVerteilen) {
      geometrie.computeBoundingSphere();
      yield;
    }
    if (sichtgrenzen) yield* merkeBereiche(geometrie, quellen, schluessel.startsWith(FEINTEILE + ':') && !!quellen[0].boundingBox);
    if (vorladen?.(geometrie)) yield;
  }
  return neu;
}

/** Gruppe der Fensterlaibungen und Sprossen (D759): Ihr Schatten ist schmaler als ein Punkt der Schattenkarte. */
export const FEINTEILE = 'hausfein';
export function geometrienAusKachelpuffern(puffer: Kachelpuffer): BufferGeometry[] {
  return Array.from(puffer, ([schluessel, g]) => {
    if (schluessel.startsWith(FEINTEILE + ':')) g.geometrie.userData.ohneSchatten = true;
    return g.geometrie;
  });
}


/** Für direkte Kindnetze mit festen lokalen Koordinaten. Kachelwechsel ändern Geometrie
 * oder Instanzpuffer; nur neu eingehängte Netze und bewegte Eltern brauchen Weltmatrizen. */
export class FesteNetzgruppe extends Group {
  private readonly letzterStand = new Matrix4();
  private neueKinder = true;

  constructor() {
    super();
    this.addEventListener('childadded', () => { this.neueKinder = true; });
  }

  override updateMatrixWorld(): void {
    this.updateWorldMatrix(false, false, true);
    if (!this.neueKinder && this.matrixWorld.equals(this.letzterStand)) return;
    this.letzterStand.copy(this.matrixWorld);
    this.neueKinder = false;
    for (const kind of this.children) kind.updateMatrixWorld(true);
  }
}

/** Flache, breite Blender-Netze ragen mit der Hüllkugel weit über ihre tatsächliche Höhe hinaus.
 * Three ruft dieselbe Prüfung mit dem Sichtvolumen der Spiel-, Spiegel- und Schattenkamera auf.
 * Nur für starre Einzelnetze ohne Vertexversatz verwenden.
 */
export function begrenzeStarresNetz(netz: Mesh): void {
  const geometrie = netz.geometry;
  if (!geometrie.boundingBox) geometrie.computeBoundingBox();
  const lokal = geometrie.boundingBox;
  if (!lokal) return;
  const welt = new Box3();
  netz.intersectsFrustum = sicht => sicht.intersectsObject(netz)
    && sicht.intersectsBox(welt.copy(lokal).applyMatrix4(netz.matrixWorld));
}
