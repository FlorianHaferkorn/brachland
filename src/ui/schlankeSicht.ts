/**
 * D1440: Wann die schlanke Lebens- und Ausdaueranzeige zu sehen ist (Vorgabe, `?schlank=0` zeigt den alten Kasten). Nur Rechnung, ohne DOM.
 * Im Kampf voll. Sonst voll, solange sich ein Wert ändert, und noch `nachklang` Sekunden danach. Danach verschwindet sie,
 * wenn alles voll ist; fehlt Leben, bleibt sie gedämpft stehen, damit eine Wunde nicht vergessen wird.
 */
export const SCHLANK = typeof location !== 'undefined' && new URLSearchParams(location.search).get('schlank') !== '0';

export const SICHT = { nachklang: 2.5, wunde: 0.6 } as const;

export interface Sichtlage { leben?: number; ausdauer?: number; kampf: boolean; /** Sekunden seit der letzten Änderung. */ ruhe: number }

export function schlankeSicht({ leben, ausdauer, kampf, ruhe }: Sichtlage): number {
  if (kampf || (ausdauer !== undefined && ausdauer < 0.999) || ruhe < SICHT.nachklang) return 1;
  return leben !== undefined && leben < 0.999 ? SICHT.wunde : 0;
}
