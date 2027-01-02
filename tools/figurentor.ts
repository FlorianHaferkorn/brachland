/**
 * Regeln des Qualitätstors für Held und Skelett-Kreaturen (D713, D715), getrennt von `quality.ts`, damit die Gegenprobe
 * (`tests/figurentor.test.ts`) sie ohne Dateien prüfen kann. Ausnahmen gelten nur für namentlich geführte Dateien.
 */
/**
 * D715: Nahstufe der Hauptfigur, D920: der Magd (von der Leitung bis 2.800 freigegeben), D929: Bursche, Wirt und Alte (Leitung,
 * 23.12.2026: je bis 2.700, nach der Kleidung auf Messwert plus 5 % senken), D1343: Brachgänger. Seit D1346 Vorgabe. Deckel in KB. Lädt nur bei Bedarf und steht nicht im Precache.
 */
export const HELD_NAH: ReadonlyMap<string, number> = new Map([
  ['w-waldlaeufer-fein.glb', 2550], ['gangkleid/w-waldlaeufer-fein.glb', 3539], // D1845 · 3.370 KiB mit 5 % Reserve
  ['m-waldlaeufer-fein.glb', 2500], ['w-magd-fein.glb', 2580],
  ['m-bursche-fein.glb', 2460], ['m-wirt-fein.glb', 2460], ['w-alte-fein.glb', 2490],
  ['m-foerster-fein.glb', 2700], ['w-schmiedin-fein.glb', 2530], // D1353, D1354: Grenze wie zu Beginn bei Bursche, Wirt und Alter, wird auf den Messwert gesenkt
  // D1690: Förster mit Kleidung aus Schnittmustern, technische Entscheidung der Leitung vom 28.12.2026 (Bildqualität vor Bildrate, D716).
  // 4.530 KB mit den Korrekturformen der Ärmel, davon 1.166 KB Stoffbilder. Lädt nur nah und nur hinter `?schneider=1`, dann anstelle von `m-foerster-fein.glb`.
  ['m-foerster-schneider.glb', 4640],
  // D1735: Wirt in derselben Kleidung, technische Entscheidung der Leitung vom 30.12.2026. Gemessen 3.918 KB, davon 839 KB Stoffbilder.
  // Lädt nur nah und nur hinter `?schneider=1`, dann anstelle von `m-wirt-fein.glb`.
  ['m-wirt-schneider.glb', 4100],
]);
/**
 * D1231 (Flo, 25.12.2026): eigene Grenzen für die Brachgängerin mit Einzelsträhnen (Vorgabe seit D1346, `?straehnen=0` ohne). `kb` gilt für Modell und Strähnen zusammen,
 * `nah` und `spiel` zählen Dreiecke der ganzen Figur bis 1,8 m und in der Spielkamera (6 m). Ohne Strähnen und für alle anderen Figuren bleiben 76.000.
 */
export const HELD_STRAEHNEN: ReadonlyMap<string, { figur: string; kb: number; nah: number; spiel: number }> = new Map([
  ['w-waldlaeufer-straehnen.bin', { figur: 'w-waldlaeufer-fein.glb', kb: 3700, nah: 330_000, spiel: 150_000 }],
  // D1841 · 120.000 sichtbare Dreiecke plus bisherige 241.346 der Nahsträhnen nach Kartentausch. 3.665 KiB plus 1.015 KiB unveränderte Strähnen.
  ['gangkleid/w-waldlaeufer-straehnen.bin', { figur: 'gangkleid/w-waldlaeufer-fein.glb', kb: 4680, nah: 361_346, spiel: 150_000 }],
  // D1343: Der Brachgänger trägt ihre Frisur und dieselben Grenzen. Freigegeben hat Flo sie für sie; für ihn ist es die Übertragung auf die zweite Fassung derselben Spielfigur, es steht immer nur eine von beiden im Bild.
  ['m-waldlaeufer-straehnen.bin', { figur: 'm-waldlaeufer-fein.glb', kb: 3700, nah: 330_000, spiel: 150_000 }],
  // D1233: Ausnahme nur für die Magd, technische Entscheidung der Leitung vom 25.12.2026; seit D1346 (Auftrag der Leitung) auch als Vorgabe.
  ['w-magd-straehnen.bin', { figur: 'w-magd-fein.glb', kb: 3700, nah: 350_000, spiel: 155_000 }],
  // D1354: Die Leitung nennt für die Schmiedin die Grenzen der Magd (26.12.2026).
  ['w-schmiedin-straehnen.bin', { figur: 'w-schmiedin-fein.glb', kb: 3700, nah: 350_000, spiel: 155_000 }],
]);
/** D1711: Bewegungsaufnahmen der Bewohner, keine Strähnen. Deckel in KB, gemessen 1.146, technische Entscheidung der Leitung vom 28.12.2026. Lädt nur hinter `?lebendig=1`. */
export const HELD_AUFNAHMEN: ReadonlyMap<string, number> = new Map([['lebendig.bin', 1250]]);
/** Verstösse einer Strähnendatei, Grössen in KB. Nicht geführte Dateien fallen durch. */
export function straehnenVerstoesse(f: string, kb: number, figurKb: number): string[] {
  const deckel = HELD_AUFNAHMEN.get(f);
  if (deckel) return kb > deckel ? [`${f}: ${kb.toFixed(0)} KB über Budget ${deckel} KB`] : [];
  const g = HELD_STRAEHNEN.get(f); if (!g) return [`${f}: Strähnen brauchen einen eigenen Eintrag (D1231)`];
  return kb + figurKb > g.kb ? [`${f} mit ${g.figur}: ${(kb + figurKb).toFixed(0)} KB über Budget ${g.kb} KB`] : [];
}
/** Budget einer Datei unter `public/figuren/held` in KB. */
export const heldGrenze = (f: string): number => HELD_NAH.get(f) ?? (f === 'held-clips.glb' ? 1400 : f.includes('-fern') ? 250 : f.includes('-leicht') ? 650 : 1300);

/** D713/D715: Kreaturen mit eigenem Lader. `kb` ist der Deckel nach Messung, `bilder` erlaubt TEXCOORD_0 und eingebettete Bilder, `haar` ein Teil mit Haarwurzeln (D859, `src/world/haarzug.ts`). */
export const SKELETT: ReadonlyMap<string, { kb: number; bilder: boolean; haar?: boolean }> = new Map([
  ['spuerfuchs-endwirt.glb', { kb: 1450, bilder: false }],   // 1.380 KB
  ['spuerfuchs-marionette.glb', { kb: 1450, bilder: true }], // 1.379 KB, D840, lädt nur hinter `?tierfein=1`
  ['k7-wolf-fein.glb', { kb: 1380, bilder: true, haar: true }], // 1.286 KB, D1050, wie oben
  ['myzelmolch-fein.glb', { kb: 930, bilder: true }],        // 920 KB, D842, D1308, wie oben
  ['wurzelkeiler-fein.glb', { kb: 1180, bilder: true }],     // 1.147 KB, D1369, wie oben
  ['flussvater-fein.glb', { kb: 1280, bilder: true }],       // 1.279 KB, D843, D1313, wie oben
  ['flussvater-lang.glb', { kb: 1280, bilder: true }],       // 1.220 KB, D1781, lädt nur hinter `?flut=1&welslang=1`
  ['flussvater-wehr.glb', { kb: 1430, bilder: true }],       // 1.356 KB
  ['myzelmolch-gelenk.glb', { kb: 600, bilder: false }],     //   562 KB
  ['k7-wolf-gelenk.glb', { kb: 1110, bilder: false }],       // 1.051 KB
]);
/** D1789: Einzelne, unbewegte Tiere mit eigenem Lader und Karten, nie mit einem Anbau gefasst. Deckel gemessen, je Datei ein Eintrag. */
export const LIEGEND: ReadonlyMap<string, { kb: number; dreiecke: number }> = new Map([
  ['altwels.glb', { kb: 180, dreiecke: 11_500 }], // 171 KB, 11.271 Dreiecke, lädt nur hinter `?flut=1&welslang=1` nach dem Tod des Flussvaters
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
  const liegt = LIEGEND.get(f);
  if (liegt) {
    if (g.skins?.length || g.animations?.length) aus.push(`${f} trägt Skin oder Animation — dann gehört es in die Liste der Skelette`);
    if (kb > liegt.kb) aus.push(`${f}: ${kb.toFixed(0)} KB über Budget ${liegt.kb} KB`);
    for (const t of teile) if (t.some(k => !['POSITION', 'NORMAL', 'COLOR_0', 'TEXCOORD_0'].includes(k))) aus.push(`${f}: Teil mit ${t.join('+')} — erlaubt ist COLOR_0+NORMAL+POSITION+TEXCOORD_0`);
    return aus;
  }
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
