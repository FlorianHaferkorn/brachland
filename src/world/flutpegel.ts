/**
 * BRACHLAND — Stand der Überschwemmung am Wehr (D1367, `?flut=1`)
 *
 * Solange der Flussvater den Riegel verstopft, steht das Wasser am Spiegel aus `content/staubecken.json`. Ist er besiegt, fällt es, bis
 * die Œn wieder in ihrem Bett läuft. Ein Zahlenpaar für alle: Wasserfläche, Schlammsaum, Wassertiefe der Figur, Höhe des Tiers und des
 * Treibholzes lesen es. Kein three.js; Shader bekommen das Feld selbst als Uniform (`flutPegel`).
 */
/** [0] Spiegel vor dem Sieg in Weltmetern (0: keine Flut), [1] so viele Meter ist er gesunken. */
export const FLUTPEGEL = new Float32Array(2);

/** Erst reisst das Wasser an, dann läuft es aus: 0 am Anfang, 1 am Ende. */
export const auslauf = (t: number): number => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

/** Bei einem geladenen Sieg ist der Abfluss abgeschlossen. Ein Sieg im laufenden Spiel beginnt immer bei vollem Stau. */
export function anfangsstand(offen: boolean) {
  return { t: offen ? 1 : 0, seit: 0 };
}

/** Zieht den Pegel um `dt` Sekunden weiter auf das Ziel; `true`, solange er sich bewegt. */
export function zieheFlutpegel(stand: { t: number }, dt: number, offen: boolean, tiefe: number, dauer: number): boolean {
  const alt = stand.t; stand.t = offen ? Math.min(1, stand.t + dt / dauer) : 0;
  FLUTPEGEL[1] = tiefe * auslauf(stand.t);
  return stand.t !== alt;
}
