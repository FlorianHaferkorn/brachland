/**
 * Regeln des Qualitätstors für Held und Skelett-Kreaturen (D713, D715), getrennt von `quality.ts`, damit die Gegenprobe
 * (`tests/figurentor.test.ts`) sie ohne Dateien prüfen kann. Ausnahmen gelten nur für namentlich geführte Dateien.
 */
/**
 * D715: Nahstufe der Hauptfigur, D920: der Magd (von der Leitung bis 2.800 freigegeben), D929: Bursche, Wirt und Alte (Leitung,
 * 23.12.2026: je bis 2.700, nach der Kleidung auf Messwert plus 5 % senken). Deckel in KB. Lädt nur bei Bedarf und steht nicht im Precache.
 */
export const HELD_NAH: ReadonlyMap<string, number> = new Map([
  ['w-waldlaeufer-fein.glb', 2810], ['w-magd-fein.glb', 2700],
  ['m-bursche-fein.glb', 2530], ['m-wirt-fein.glb', 2520], ['w-alte-fein.glb', 2600],
]);
/** Budget einer Datei unter `public/figuren/held` in KB. */
export const heldGrenze = (f: string): number => HELD_NAH.get(f) ?? (f === 'held-clips.glb' ? 1400 : f.includes('-fern') ? 250 : f.includes('-leicht') ? 650 : 1300);

/** D713/D715: Kreaturen mit eigenem Lader. `kb` ist der Deckel nach Messung, `bilder` erlaubt TEXCOORD_0 und eingebettete Bilder, `haar` ein Teil mit Haarwurzeln (D859, `src/world/haarzug.ts`). */
export const SKELETT: ReadonlyMap<string, { kb: number; bilder: boolean; haar?: boolean }> = new Map([
  ['spuerfuchs-endwirt.glb', { kb: 1450, bilder: false }],   // 1.380 KB
  ['spuerfuchs-marionette.glb', { kb: 1450, bilder: true }], // 1.379 KB, D840, lädt nur hinter `?tierfein=1`
  ['k7-wolf-fein.glb', { kb: 1380, bilder: true, haar: true }], // 1.286 KB, D1050, wie oben
  ['myzelmolch-fein.glb', { kb: 930, bilder: true }],        // 920 KB, D842, D1308, wie oben
  ['flussvater-fein.glb', { kb: 1280, bilder: true }],       // 1.279 KB, D843, D1313, wie oben
  ['flussvater-wehr.glb', { kb: 1430, bilder: true }],       // 1.356 KB
  ['myzelmolch-gelenk.glb', { kb: 600, bilder: false }],     //   562 KB
  ['k7-wolf-gelenk.glb', { kb: 1110, bilder: false }],       // 1.051 KB
]);
export interface GlbKopf {
  skins?: unknown[]; animations?: unknown[]; images?: unknown[];
  meshes?: { primitives?: { attributes?: Record<string, number> }[] }[];
}
const BASIS = ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'];

/** Verstösse einer Kreatur-Datei. Nicht geführte Dateien fallen unter die strenge Regel für starre Kreaturen (G-131). */
export function kreaturVerstoesse(f: string, g: GlbKopf, kb: number): string[] {
  const teile = (g.meshes ?? []).flatMap(m => m.primitives ?? []).map(p => Object.keys(p.attributes ?? {}).sort());
  const regel = SKELETT.get(f), aus: string[] = [];
  if (!regel) {
    for (const t of teile) if (t.join('+') !== 'COLOR_0+POSITION')
      aus.push(`${f} traegt ${t.join('+')} — erlaubt ist COLOR_0+POSITION, sonst verliert die Szene den Anbau (G-131)`);
    return aus;
  }
  if (!g.skins?.length || !g.animations?.length) aus.push(`${f} ohne Skin oder Animation — dann gehört es in die starre Klasse`);
  if (kb > regel.kb) aus.push(`${f}: ${kb.toFixed(0)} KB über Budget ${regel.kb} KB`);
  if (!regel.bilder && g.images?.length) aus.push(`${f}: ${g.images.length} Bilder — dafür braucht die Datei einen eigenen Eintrag (D715)`);
  const erlaubt = regel.bilder ? [...BASIS, 'TEXCOORD_0'] : BASIS;
  const wurzeln = 'COLOR_0+JOINTS_0+POSITION+WEIGHTS_0+_HAAR+_MASS';
  for (const t of teile) if (regel.haar && t.join('+') === wurzeln) continue;
  else if (t.some(k => !erlaubt.includes(k)) || !t.includes('JOINTS_0') || !t.includes('WEIGHTS_0'))
    aus.push(`${f}: Skelett-Teil mit ${t.join('+')} — Gelenke und Gewichte sind Pflicht, erlaubt ist ${erlaubt.join('+')}`);
  return aus;
}
