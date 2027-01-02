/**
 * BRACHLAND — Nebenprozess für das Vorschaubild der Spielstände (D1806)
 *
 * Bekommt das Spielbild in voller Größe, verkleinert den mittigen Ausschnitt und gibt ihn als WebP-Text zurück.
 * Verkleinern und Umwandeln hielten im Hauptfaden das Spiel an.
 */
import { ausschnitt, VORSCHAU } from '../spiel/platzvorschau.js';

const leinwand = new OffscreenCanvas(VORSCHAU.breite, VORSCHAU.hoehe), stift = leinwand.getContext('2d');
const hier = self as unknown as { onmessage: ((e: MessageEvent<ImageBitmap>) => void) | null; postMessage(d: string | null): void };
const alsText = (b: Blob) => new Promise<string>((ok, nein) => {
  const leser = new FileReader();
  leser.onload = () => ok(leser.result as string);
  leser.onerror = () => nein(leser.error);
  leser.readAsDataURL(b);
});
hier.onmessage = async e => {
  const bild = e.data;
  let fertig: string | null = null;
  try {
    stift!.drawImage(bild, ...ausschnitt(bild.width, bild.height), 0, 0, VORSCHAU.breite, VORSCHAU.hoehe);
    for (const quality of VORSCHAU.gueten) {
      const text = await alsText(await leinwand.convertToBlob({ type: 'image/webp', quality }));
      if (text.length <= VORSCHAU.hoechstens) { fertig = text; break; }
    }
  } catch { /* Der Hauptfaden behält das alte Bild. */ }
  bild.close();
  hier.postMessage(fertig);
};
