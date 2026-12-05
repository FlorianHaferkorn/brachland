import type { BufferAttribute, BufferGeometry } from 'three';

/** Reine Gewichtung fuer unterbrochene EZ-Baum-LOD-Uebergaenge. */
export type EzStufe = 'nah' | 'mittel' | 'fern';
export type EzGewichte = readonly [number, number, number];
export const EZ_STUFEN: readonly EzStufe[] = ['nah', 'mittel', 'fern'];
export const EZ_BLEND_DAUER = 0.8;
export type EzVerlauf = { beginn: number; start: EzGewichte; ziel: EzStufe };
export type EzIntervall = readonly [number, number, number, number];

/** Ermittelt die unmittelbar sichtbaren Anteile, auch bei unterbrochener Blende. */
export function ezGewichte(verlauf: EzVerlauf, zeit: number): EzGewichte {
  const t = Math.max(0, Math.min(1, (zeit - verlauf.beginn) / EZ_BLEND_DAUER));
  return [0, 1, 2].map(i => verlauf.start[i] * (1 - t) + (EZ_STUFEN[i] === verlauf.ziel ? t : 0)) as unknown as EzGewichte;
}

/** Unterbrechung friert alle aktuellen Anteile ein, bevor das neue Ziel beginnt. */
export function ezWechsel(vorher: EzStufe, ziel: EzStufe, zeit: number, laufend?: EzVerlauf): EzVerlauf {
  const start: EzGewichte = laufend ? ezGewichte(laufend, zeit)
    : [+(vorher === 'nah'), +(vorher === 'mittel'), +(vorher === 'fern')];
  return { beginn: zeit, start, ziel };
}

/** Komplementaere Bereiche auf derselben Dither-Skala; Ordnung bleibt konstant. */
export function ezIntervall(v: EzVerlauf, stufe: EzStufe): EzIntervall {
  const i = EZ_STUFEN.indexOf(stufe), z = EZ_STUFEN.indexOf(v.ziel);
  let unten = 0;
  for (let k = 0; k < i; k++) unten += v.start[k];
  return [unten, unten + v.start[i], +(i > z), +(i >= z)];
}

/** Leere Gruppen gelangen weder in die Farb- noch die Schattenliste von Three. */
export function setzeEzBelegung(paar: { stamm: EzZeichengruppe; laub: EzZeichengruppe }, anzahl: number): void {
  paar.stamm.count = paar.laub.count = anzahl;
  paar.stamm.visible = paar.laub.visible = anzahl > 0;
}
type EzZeichengruppe = { count: number; visible: boolean };

/** Saatvarianten haben teils denselben Dreiecksaufbau bei verschiedenen Koordinaten.
 * Alle Modelle dieses Durchlaufs leben zusammen bis zum Abbau der Baumprobe. */
export function teileEzIndizes(geometrien: Iterable<BufferGeometry>): void {
  const nachAnzahl = new Map<number, BufferAttribute[]>();
  for (const geo of geometrien) {
    const index = geo.getIndex();
    if (!index) continue;
    const liste = nachAnzahl.get(index.count);
    if (!liste) { nachAnzahl.set(index.count, [index]); continue; }
    const gleich = liste.find(k => k.array.constructor === index.array.constructor &&
      k.array.every((wert, i) => wert === index.array[i]));
    if (gleich) geo.setIndex(gleich);
    else liste.push(index);
  }
}

/** Abgehängte Instanzgruppen behalten ihre GPU-Bindungen bis zum nächsten Zellwechsel. */
export class EzPufferlager<K, V> {
  private frei: { quelle: K; plaetze: number; puffer: V }[] = [];
  private summe = 0;

  constructor(private readonly gruppenlimit: number, private readonly platzlimit: number,
    private readonly entsorge: (puffer: V) => void) {}

  hole(quelle: K, bedarf: number): V | undefined {
    let bester = -1;
    for (let i = 0; i < this.frei.length; i++) {
      const kandidat = this.frei[i];
      if (kandidat.quelle === quelle && kandidat.plaetze >= bedarf &&
          (bester < 0 || kandidat.plaetze < this.frei[bester].plaetze)) bester = i;
    }
    if (bester < 0) return undefined;
    const [treffer] = this.frei.splice(bester, 1);
    this.summe -= treffer.plaetze;
    return treffer.puffer;
  }

  lagere(quelle: K, plaetze: number, puffer: V): void {
    if (plaetze > this.platzlimit) { this.entsorge(puffer); return; }
    this.frei.push({ quelle, plaetze, puffer });
    this.summe += plaetze;
    while (this.frei.length > this.gruppenlimit || this.summe > this.platzlimit) {
      const alt = this.frei.shift()!;
      this.summe -= alt.plaetze;
      this.entsorge(alt.puffer);
    }
  }

  leere(): void {
    for (const eintrag of this.frei) this.entsorge(eintrag.puffer);
    this.frei.length = 0;
    this.summe = 0;
  }
}
