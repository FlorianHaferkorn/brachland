/**
 * D788: Kein Zeitsprung beim Anhalten.
 *
 * R3F rechnet nach dem Wechsel auf `frameloop="never"` noch ein übriges Bild, wenn im selben Schritt neu gezeichnet
 * wurde (Menü, Fundstück, Kampfwechsel). In dieser Schleife gilt `delta = Zeitstempel − clock.elapsedTime`, der
 * Zeitstempel in **Millisekunden** — als Sekunden gelesen sind das Stunden. Die Kamera sprang um ihren ganzen
 * Nachlauf (gemessen 1,3 m), die Figur ging einen gedeckelten Schritt. Steht die Uhr kurz vor dem Zeitstempel, ist
 * das übrige Bild 1 ms lang (nicht 0: irgendwo wird durch `dt` geteilt).
 */
export const PAUSENBILD = 0.001;

export function stelleUhrBeimAnhalten(s: { frameloop: string; clock: { elapsedTime: number } }, zeitstempel: number): void {
  if (s.frameloop === 'never') s.clock.elapsedTime = zeitstempel - PAUSENBILD;
}
