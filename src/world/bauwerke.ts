/**
 * BRACHLAND — Bauwerke aus der Blender-Szene (ADR-0006, Stufe 2)
 *
 * `tools/szenenbau.py` baut einen realen Ausschnitt als Blender-Szene, `tools/szenenexport.py`
 * backt die Materialien und schreibt GLB-Dateien plus `public/bauten/register.json`. Diese Datei
 * liest das Register — die **einzige** Liste (D137: Listen kommen aus dem Werkzeug) — und liefert,
 * was Engine und Tore gemeinsam brauchen: Ursprung, Hoehe, Terrasse.
 *
 * **Terrasse.** Die Szene ebnet eine Scheibe im Hang (`terrasse()` im Szenenbau), damit Mauer und
 * Hof nicht auf 30 Grad stehen. Dieselbe Scheibe muss das Hoehenfeld der Engine kennen, sonst
 * versinkt der Hof bergseitig und schwebt talseitig — genau W1 aus ADR-0005. Deshalb steht sie
 * hier und nicht im Szenenbau allein, und `baueHoehenfeld` nimmt sie als Vorgabe: jeder Aufrufer
 * (Szene, Geometrie-Tor, Checks) sieht denselben Boden.
 *
 * Achsen: glTF ist Y-oben. Blender (X, Y, Z) wird zu (X, Z, −Y); der Terrainexport hat das Gelaende
 * als (x, −z, y) geschrieben — also ist das GLB im Weltraster, sobald es am Ursprung (x, h0, z) steht.
 */
import { HOFKREISE } from './wirtshof.js';
import { TORFKREISE, torfsperre } from './torfstadel.js';
import { stueckAktiv } from '../spiel/stueck.js';
import { z } from 'zod';
import REGISTER from '../../public/bauten/register.json';
import ZIEL_REGISTER from '../../public/bauten-ziel/register.json';
import STAEMME from '../../public/bauten/staemme.json';
import WEHRBAEUME from '../../content/stauwehr-baeume.json';
import ZIELKOERPER from '../../public/bauten-ziel/koerper.json';
import { AKTIVE_REGION } from '../spiel/region.js';
import { ORTSPARAMETER, ZIELORT } from '../spiel/zielort.js';
import { LOOK_FELS_AN, WEIDENPLATZ_AN, WELTZIELBAU_AN } from './echt.js';

export const Terrasse = z.object({ x: z.number(), z: z.number(), rInnen: z.number().positive(), rAussen: z.number().positive() });
export type Terrasse = z.infer<typeof Terrasse>;

export const Bauwerk = z.object({
  name: z.string().regex(/^[a-z0-9-]+$/),
  ortlicht: z.string().regex(/^[0-9a-f]{16}$/).optional(),
  /** D1087: Rückstrahlung für die Stände der wirklichen Sonnenbahn (`tools/ruecklicht.ts`). */
  rueckstrahl: z.string().regex(/^[0-9a-f]{16}$/).optional(),
  weltStandard: z.boolean().optional(),
  /**
   * Region, in deren Metern `ursprung`, `terrasse` und `frei` stehen (ADR-0014). Das Register
   * kennt das Feld bisher nicht; alle Szenen darin sind im Œntal gebaut.
   */
  region: z.string().default('oental'),
  ursprung: z.object({ x: z.number(), z: z.number() }),
  /** Gelaendehoehe am Ursprung **vor** der Terrasse (Weltmeter ueber `hoeheMin`), aus dem Terrainexport. */
  h0: z.number(),
  terrasse: Terrasse.optional(),
  /**
   * Freihaltung um (x, z): keine Engine-Baeume im Radius `props`, keine Streuschicht im Radius `streu`,
   * keine OSM-Haeuser im Radius `haeuser` (D155: am Stauwehr stand ein Engine-Hof vor der Kamera, den die
   * Szene mit `loch_im_fernen` laengst ausgeblendet hatte — Blender und Engine muessen dasselbe Loch sehen).
   */
  frei: z.object({
    x: z.number(), z: z.number(),
    props: z.number().nonnegative(), streu: z.number().nonnegative(), haeuser: z.number().nonnegative().default(0),
  }).optional(),
  dateien: z.array(z.enum(['bauten', 'gruen', 'wasser', 'boden', 'pflanzen', 'schatten', 'baeume', 'bergruecken', 'fernhang', 'bueschel', 'zweige', 'efeu'])),
  objekte: z.record(z.array(z.string())).optional(),
  /** Ordner unter `public/`: `bauten` (Szenenbau) oder `bauten-ziel` (Zielbild-Szene, D448, `?lookfels=1`). */
  ordner: z.enum(['bauten', 'bauten-ziel', 'hausbau']).default('bauten'),
  /**
   * Aus dem Zielbild gebackener Boden (D448, `tools/bodenexport.py`): Kreis um `mitte` (Blender-Meter X, Y) mit
   * `radius`, Terrassenhöhe `zt` im Render. Das Spiel setzt das ganze Bauwerk so, dass `zt` auf seiner eigenen
   * Terrassenhöhe liegt — Render- und Spielgelände stammen aus verschiedenen Exporten (h0 452,91 gegen 453,12).
   */
  boden: z.object({ mitte: z.object({ x: z.number(), y: z.number() }), radius: z.number().positive(), zt: z.number() }).optional(),
});
export type Bauwerk = z.infer<typeof Bauwerk>;

/** Nur die Szenen der geladenen Region — sonst stünde das Stauwehr in Œntal-Metern mitten im Moor. */
const SZENENBAU: Bauwerk[] = z.object({ bauwerke: z.array(Bauwerk) }).parse(REGISTER).bauwerke;
/**
 * D448 (`?lookfels=1`): die Felsmulde aus der Zielbild-Szene (`stilframes.py` Runde 4, `SZENE_ZIEL=1`) statt aus dem
 * Szenenbau — Bruchsteinmauern, Scan-Felsen, Streu und Boden so, wie das Zielbild sie zeigt. Terrasse und
 * Freihaltung bleiben die des Szenenbaus (gleiche Scheibe im Hang); die Streuschicht der Engine weicht dem
 * gebackenen Boden ganz.
 */
const gruppe = ZIELORT?.laufzeit.modellgruppe ?? (LOOK_FELS_AN ? 'felsmulde' : undefined);
const basis = SZENENBAU.filter(b => b.region === AKTIVE_REGION);
function bauwerkeAmOrt(): Bauwerk[] {
  if (!gruppe && !WELTZIELBAU_AN) return basis;
  const ziele = z.object({ bauwerke: z.array(Bauwerk) }).parse(ZIEL_REGISTER).bauwerke
    .filter(b => b.region === AKTIVE_REGION && (b.name === gruppe || WELTZIELBAU_AN && b.weltStandard));
  const auswahl = new Map(basis.map(b => [b.name, b]));
  for (const ziel of ziele) {
    const alt = auswahl.get(ziel.name);
    const frei = alt?.frei ?? ziel.frei;
    auswahl.set(ziel.name, { ...ziel, ordner: 'bauten-ziel', terrasse: alt?.terrasse ?? ziel.terrasse,
      frei: frei && ziel.boden ? { ...frei, streu: ziel.boden.radius } : frei });
  }
  return [...auswahl.values()];
}
export const BAUWERKE = bauwerkeAmOrt();

/**
 * Stämme der Szenen als Kreise `[x, z, r]` in Weltmetern (G-136) — aus den GLB geschnitten von
 * `tools/staemme.ts`, nicht von Hand. Ohne sie lief man im Freihalte-Radius durch jeden Blender-Baum,
 * und die Lock-On-Sicht (D192) sah sie nicht. `baueKollision` nimmt sie als Vorgabe.
 */
const Kreis = z.tuple([z.number(), z.number(), z.number().positive()]);
const STAEMME_JE_SZENE = z.record(z.array(Kreis)).parse(STAEMME);
// Die Körper der Zielbild-Szene (D448) stehen in `SZENEN_KOERPER` (D944).
/**
 * D1817: Die Weide im Vordergrund stand mitten im Staubecken und verdeckte vom See aus Hütte und linkes Wehrfeld. Sie steht jetzt am Bach
 * weiter nördlich, ihre Krone hängt wie in `ort-wehr.jpg` nur in den linken Bildrand. Die GLB bleibt, wie sie ist: Netz und Stammkreis
 * drehen und rücken hier gemeinsam. Orte in Weltmetern (Ost, Süd), `dreh` in Grad um den Stamm, `hoch` gleicht den Bodenunterschied aus.
 */
const Weidenplatz = z.object({ name: z.string(), von: z.tuple([z.number(), z.number()]), nach: z.tuple([z.number(), z.number()]), stamm: z.object({ mitte: z.tuple([z.number(), z.number()]), r: z.number() }).strict(), dreh: z.number(), hoch: z.number() }).strict();
export const WEIDENPLATZ = WEIDENPLATZ_AN ? Weidenplatz.parse(WEHRBAEUME.weide) : undefined;
export function anWeidenplatz(x: number, z: number, w = WEIDENPLATZ): [number, number] {
  if (!w) return [x, z];
  const a = w.dreh * Math.PI / 180, dx = x - w.von[0], dz = z - w.von[1];
  return [w.nach[0] + dx * Math.cos(a) + dz * Math.sin(a), w.nach[1] - dx * Math.sin(a) + dz * Math.cos(a)];
}
/** Kreise bis 5 m um den alten Fuß gehören zu dieser Weide: der Stamm und das kahle Ende eines Asts, das `kuerzeWeidenaeste` abschneidet. */
const staemmeVonBau = (b: Bauwerk) => {
  const alle = b.ordner === 'bauten' ? STAEMME_JE_SZENE[b.name] ?? [] : [], w = b.name === 'stauwehr' ? WEIDENPLATZ : undefined;
  return w ? alle.flatMap(k => {
    const ab = Math.hypot(k[0] - w.von[0], k[1] - w.von[1]);
    return ab > 5 ? [k] : ab < .5 ? [[...anWeidenplatz(k[0], k[1]), k[2]] as [number, number, number]] : [];
  }) : alle;
};
export const SZENEN_STAEMME: readonly (readonly [number, number, number])[] = [...BAUWERKE.flatMap(staemmeVonBau), ...HOFKREISE, ...TORFKREISE];
/**
 * D944: Mauern, Felsen und Stämme der Zielbild-Szenen als `[x, z, oben]` in Weltmetern, geschnitten von `tools/szenenkoerper.ts`.
 * Bis dahin gingen Figur und Wolf in der Felsmulde durch jede Mauer.
 */
const KOERPER_JE_SZENE = z.record(z.array(z.tuple([z.number(), z.number(), z.number()]))).parse(ZIELKOERPER);
/** Mit Geländehöhe stehen die Oberkanten, wo das Spiel die Szene aufstellt (`bauwerkHoehe`); ohne sie bis 22 cm daneben. */
export const szenenKoerper = (hoeheAn?: (x: number, z: number) => number): (readonly [number, number, number])[] => BAUWERKE.flatMap(b => {
  if (b.ordner !== 'bauten-ziel') return [];
  const m = b.boden?.mitte ?? { x: 0, y: 0 }, fuss = (hoeheAn?.(b.ursprung.x + m.x, b.ursprung.z - m.y) ?? b.h0) - (b.boden?.zt ?? 0);
  return (KOERPER_JE_SZENE[b.name] ?? []).map(([x, z, oben]) => [x, z, oben + fuss] as const);
});
export const SZENEN_KOERPER = szenenKoerper();
export const staemmeVon = (name: string) => { const b = BAUWERKE.find(x => x.name === name); return b ? staemmeVonBau(b) : STAEMME_JE_SZENE[name] ?? []; };

/**
 * Der Nebel endet je Stimmung spaetestens bei rund 420 m. Mit 650 m wird eine
 * bis zu 150 m breite Blender-Szene geladen, bevor ihr naher Rand sichtbar wird.
 *
 * D733: Im Stück („Der Eimer“) führt der Weg sicher zur Felsmulde, 938 m vom Start am Bach. Sie lädt dort gleich mit; sonst
 * stünde das Bild unterwegs beim ersten Zeichnen ihrer Pflanzen.
 */
export const BAUWERK_LADE_RADIUS = ORTSPARAMETER.get('stueck') === '1' && ORTSPARAMETER.get('bauvorlauf') !== '0' ? 1100 : 650;

/** Nur Szenen im sichtbaren Umkreis montieren; entscheidend ist der Spieler, nicht die Kamera. */
export function sichtbareBauwerke(x: number, z: number, radius = BAUWERK_LADE_RADIUS): Bauwerk[] {
  const quadrat = radius * radius;
  return BAUWERKE.filter(b => {
    const dx = x - b.ursprung.x, dz = z - b.ursprung.z;
    return dx * dx + dz * dz <= quadrat;
  });
}

/** Alle Terrassen der Region — Vorgabe fuer `baueHoehenfeld`. */
export const TERRASSEN: Terrasse[] = BAUWERKE.flatMap(b => (b.terrasse ? [b.terrasse] : []));

const STUECK_AN = stueckAktiv(typeof location === 'undefined' ? '' : location.search);

/**
 * Liegt (x, z) in einer Freihaltung? `props`: Baeume und Buesche der Engine, `streu`: Bodendecker.
 * Die Blender-Szene bringt ihre eigene Vegetation mit; zwei Waelder an einer Stelle sind einer zu viel.
 */
export function gesperrt(x: number, z: number, art: 'props' | 'streu' | 'haeuser'): boolean {
  for (const b of BAUWERKE) {
    const f = b.frei; if (!f) continue;
    const r = art === 'props' ? f.props : art === 'streu' ? f.streu : f.haeuser;
    if (r > 0 && (x - f.x) * (x - f.x) + (z - f.z) * (z - f.z) < r * r) return true;
  }
  // D756: der Schlammfleck mit den zwei Spuren, nur im Stück „Der Eimer“.
  return STUECK_AN && art !== 'haeuser' && Math.hypot(x + 206, z - 166) < 2.5 || art === 'streu' && torfsperre(x, z) > 0;
}

/**
 * D1093: Anteil der Wiese im Übergang zu einem Ort. Die Bodenscheibe reicht weiter als seine Terrasse; dazwischen stand
 * nur Textur, am Scheibenrand brach das Gras an einer Kreislinie ab. 0 bis zum Terrassenfuß, 1 ab dem Scheibenrand.
 */
export function wiesenanteil(x: number, z: number): number {
  let anteil = 1;
  for (const b of BAUWERKE) {
    const f = b.frei, t = b.terrasse;
    if (!f || !(f.streu > 0)) continue;
    const d = Math.hypot(x - f.x, z - f.z);
    if (d >= f.streu) continue;
    anteil = Math.min(anteil, t && t.rAussen < f.streu ? Math.max(0, (d - t.rAussen) / (f.streu - t.rAussen)) : 0);
  }
  return anteil;
}

declare const __BAUWERKDATEIEN__: Readonly<Record<string, string>>;

/** D828: Jede Datei trägt ihren Stand in der Adresse; sonst behält der CacheFirst-Bestand nach einem Update die alte. */
export function bauwerkPfad(b: Bauwerk, teil: Bauwerk['dateien'][number]): string {
  const datei = `${b.ordner}/${b.name}-${teil}.glb`;
  const stand = typeof __BAUWERKDATEIEN__ !== 'undefined' ? __BAUWERKDATEIEN__[datei] : undefined;
  return `/${datei}${stand ? `?v=${stand}` : ''}`;
}

/**
 * Terrasse auf eine Hoehe anwenden: innen flach auf `zt`, bis `rAussen` weich ins Gelaende.
 * Dieselbe Kurve wie `terrasse()` im Szenenbau (smoothstep), damit Blender und Engine einen Boden haben.
 */
export function terrassiere(h: number, x: number, z: number, t: Terrasse, zt: number): number {
  const d = Math.hypot(x - t.x, z - t.z);
  if (d >= t.rAussen) return h;
  if (d <= t.rInnen) return zt;
  const s = (d - t.rInnen) / (t.rAussen - t.rInnen);
  const f = s * s * (3 - 2 * s);
  return zt * (1 - f) + h * f;
}
