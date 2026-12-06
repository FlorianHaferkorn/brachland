/**
 * BRACHLAND — Waffen aus Teilmodellen zusammensetzen (D596, A-72): die reine Rechnung, ohne three.js.
 *
 * Seit D596 hat die Axt ein Modell **je Teil** (`public/figuren/kampf/waffenteile.glb`, gebaut von `tools/teilmodelle.py`):
 * vier Köpfe × zwei Stiele aus `content/waffenteile.json`, dazu die Gestalten (Wicklung, Kerben, Zeichen, Brand). Zur
 * Laufzeit sitzt der Kopf am Anker des Stiels (Auge ↔ Stielende), die Griffpunkte kommen aus dem Stiel; das Bild setzt
 * `src/kampf/teilwaffe.ts` daraus zusammen. Klinge, Saufeder und Zeug brauchen nur weitere Knoten nach demselben Muster.
 *
 * **Knotennamen:** `Teil_<familie>_kopf_<id>`, `Teil_<familie>_schaft_<id>`; Gestalten `Gestalt_<familie>_<gestalt>_<variante>_<teil>`
 * (Kerben `Gestalt_<familie>_kerbe<n>_<kopf>`). Die Extras jedes Teils tragen Masse, Schwerpunkt und Anker in Metern auf der
 * Waffenachse (three y, Kopf nach −).
 *
 * **Reichweite folgt der sichtbaren Länge** (Baukasten §7, Regel aus `tests/waffenclips.test.ts`): Die Spitze eines Baus
 * liegt um die Δ-Spitze des Baukastens (`koerper().spitze`) vor der Spitze der Referenzaxt; `tests/teilbau.test.ts` prüft
 * das für jede Kombination an der Geometrie. Spielwerte der Teile bleiben in `content/waffenteile.json`.
 *
 * Probe-Schalter (bis die Schmiede Teile waehlen kann): `?axtbau=<kopf>,<stiel>[,<material>[,<härtung>]]`, dazu
 * `&gestalt=<…>` mit Wicklung (`leder|schnur|kabel`), Kerben (`kerben<n>`, 1–7), `hofzeichen`, `schmiedmarke`,
 * Brand (`ringe|baender|spirale`), seit D599 Ziernägel (`messing|kupfer`) und `meisterstueck`.
 */
import type { Waffenbaukasten } from '../data/schema.js';
import { koerper, type Familie } from './baukasten.js';

/** Der Stiel endet 1,2 mm unter der Oberkante der Keile (`tools/waffenmodelle.py`, D429/D595). */
export const STIEL_UNTER_KEIL = 0.0012;
export const KERBEN_MAX = 7;

export interface Gestaltwahl {
  wicklung?: string;
  kerben: number;
  hofzeichen: boolean;
  schmiedmarke: boolean;
  brand?: string;
  /** D599: Ziernägel am Stiel (`messing|kupfer`). */
  beschlag?: string;
  /** D599: Meisterstück — nur Stoff (polierte Fasen, sauberer Schliff, Anlauffarben in Bändern), kein Knoten. */
  meister: boolean;
}

export interface Teilwahl {
  familie: Familie;
  kopf: string;
  schaft: string;
  material: string;
  haertung: string;
  gestalt: Gestaltwahl;
  /** Was im Schalter nicht stimmte (ersetzt durch die Referenz bzw. weggelassen). */
  fehler: string[];
}

/** Extras eines Kopfs (Rahmen: Ursprung an der Oberkante von Stiel und Keil). */
export interface KopfExtras { masse_kg: number; schwerpunkt_m: number; sitz_m: number; oben_m: number }
/** Extras eines Schafts (Rahmen: Ursprung an der rechten Hand). */
export interface SchaftExtras { masse_kg: number; schwerpunkt_m: number; anker_kopf_m: number; griff_links: number; ende_m: number }

export interface Baulage {
  /** Ursprung des Kopfs im Rahmen des Schafts (three y). */
  kopfY: number;
  /** Hier wird der Stiel bündig abgesägt (der Kopf sitzt tiefer, D596 Hammerkopf), sonst `null`. */
  saege: number | null;
  /** Spitze (kleinstes y) und Ende der zusammengesetzten Waffe. */
  spitze: number;
  ende: number;
  griffLinks: number;
  masse: number;
  /** Schwerpunkt auf der Achse (y, volumetrisch aus den Teilen). */
  schwerpunkt: number;
}

export function knotenName(familie: Familie, art: 'kopf' | 'schaft', id: string): string {
  return `Teil_${familie}_${art}_${id}`;
}

/** Wie die Teile zusammensitzen — aus den Extras der beiden Teile. */
export function baulage(kopf: KopfExtras, schaft: SchaftExtras): Baulage {
  const kopfY = schaft.anker_kopf_m + kopf.sitz_m;
  const masse = kopf.masse_kg + schaft.masse_kg;
  return {
    kopfY,
    saege: kopf.sitz_m > 0 ? kopfY + STIEL_UNTER_KEIL : null,
    spitze: Math.min(kopfY + kopf.oben_m, kopfY),
    ende: schaft.ende_m,
    griffLinks: schaft.griff_links,
    masse,
    schwerpunkt: (kopf.masse_kg * (kopfY + kopf.schwerpunkt_m) + schaft.masse_kg * schaft.schwerpunkt_m) / masse,
  };
}

/** Wo die Spitze eines Baus liegen muss: Referenzspitze minus Δ-Spitze des Baukastens (§7: Länge ↔ Reichweite). */
export function sollSpitze(k: Waffenbaukasten, familie: Familie, bau: { kopf: string; schaft: string }, referenzSpitze: number): number {
  const f = k.familien[familie];
  return referenzSpitze - (koerper(k, familie, bau).spitze - koerper(k, familie, f.referenz).spitze);
}

/** Knotennamen der gewählten Gestalten: am Schaft (Wicklung, Brand) und am Kopf (Kerben, Zeichen). */
export function gestaltKnoten(w: Teilwahl): { schaft: string[]; kopf: string[] } {
  const f = w.familie, g = w.gestalt;
  const schaft: string[] = [], kopf: string[] = [];
  if (g.wicklung) schaft.push(`Gestalt_${f}_wicklung_${g.wicklung}_${w.schaft}`);
  if (g.brand) schaft.push(`Gestalt_${f}_brand_${g.brand}_${w.schaft}`);
  if (g.beschlag) schaft.push(`Gestalt_${f}_beschlag_${g.beschlag}_${w.schaft}`);
  for (let i = 1; i <= g.kerben; i++) kopf.push(`Gestalt_${f}_kerbe${i}_${w.kopf}`);
  if (g.hofzeichen) kopf.push(`Gestalt_${f}_hofzeichen_${w.kopf}`);
  if (g.schmiedmarke) kopf.push(`Gestalt_${f}_schmiedmarke_${w.kopf}`);
  return { schaft, kopf };
}

/**
 * Liest `?axtbau=kopf,stiel[,material[,härtung]]&gestalt=…`. Ohne `axtbau` → `null`. Unbekanntes fällt auf die
 * Referenz zurück (Kopf, Schaft) bzw. auf das neutrale Material und die neutrale Härtung und steht in `fehler`.
 */
export function liesTeilwahl(k: Waffenbaukasten, suche: string, familie: Familie = 'axt'): Teilwahl | null {
  const p = new URLSearchParams(suche);
  const roh = p.get(`${familie}bau`);
  if (roh === null) return null;
  const f = k.familien[familie];
  const [kopfId, schaftId, materialId, haertungId] = roh.split(',').map(s => s.trim()).map(s => s || undefined);
  const fehler: string[] = [];
  const waehle = <T extends { id: string }>(liste: readonly T[], id: string | undefined, rueck: string, was: string): string => {
    if (id === undefined) return rueck;
    if (liste.some(t => t.id === id)) return id;
    fehler.push(`${was} '${id}' gibt es nicht`);
    return rueck;
  };
  const neutralMaterial = k.material.find(m => m.guete === 1)!.id;
  const neutralHaertung = k.haertung.find(h => h.schneide === 1 && h.wucht === 1)!.id;
  const gestalt: Gestaltwahl = { kerben: 0, hofzeichen: false, schmiedmarke: false, meister: false };
  const varianten = (id: string) => k.gestalten.find(g => g.id === id)?.varianten?.map(v => v.id) ?? [];
  for (const t of (p.get('gestalt') ?? '').split(',').map(s => s.trim()).filter(Boolean)) {
    const kerben = /^kerben?(\d*)$/.exec(t);
    if (kerben) gestalt.kerben = Math.min(KERBEN_MAX, Math.max(1, Number(kerben[1] || 1)));
    else if (t === 'hofzeichen') gestalt.hofzeichen = true;
    else if (t === 'schmiedmarke') gestalt.schmiedmarke = true;
    else if (varianten('wicklung').includes(t)) gestalt.wicklung = t;
    else if (varianten('brennen').includes(t)) gestalt.brand = t;
    else if (varianten('beschlag').includes(t)) gestalt.beschlag = t;
    else if (t === 'meisterstueck' && k.gestalten.some(g => g.id === 'meisterstueck')) gestalt.meister = true;
    else fehler.push(`Gestalt '${t}' gibt es nicht`);
  }
  return {
    familie,
    kopf: waehle(f.kopf, kopfId, f.referenz.kopf, 'Kopf'),
    schaft: waehle(f.schaft, schaftId, f.referenz.schaft, 'Schaft'),
    material: waehle(k.material, materialId, neutralMaterial, 'Material'),
    haertung: waehle(k.haertung, haertungId, neutralHaertung, 'Härtung'),
    gestalt, fehler,
  };
}

/** Werte für den Stahl der Teilmodelle (rein optisch): Anteile aus dem Material, Anlassfarbe aus der Härtung. */
export interface Stahlbild { ueberholt: number; bunt: number; naht: number; haertling: number; anlass: [number, number, number] }

export function stahlbild(k: Waffenbaukasten, material: string, haertung: string): Stahlbild {
  const m = k.material.find(x => x.id === material)?.aussehen;
  const h = k.haertung.find(x => x.id === haertung)?.anlass;
  return {
    ueberholt: m?.ueberholt ?? 0, bunt: m?.bunt ?? 0, naht: m?.naht ?? 0, haertling: m?.haertling ?? 0,
    anlass: h ? [h.ton[0], h.ton[1], h.ton[2]] : [1, 1, 1],
  };
}
