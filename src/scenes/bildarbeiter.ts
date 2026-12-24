/**
 * BRACHLAND — Nebenprozess für Kartenbilder (D930)
 *
 * Zeichnet ein entpacktes Bild auf eine eigene Leinwand und gibt es als Bild zurück, das schon auf der Karte liegt. Der
 * Hauptfaden kopiert es dort nur noch um, statt 16 MB umzurechnen und zu übertragen. Nur für Bilder ohne Deckung: Die
 * Leinwand ist undurchsichtig, die Farbe unter durchsichtigen Punkten ginge verloren.
 */
const leinwand = new OffscreenCanvas(1, 1), stift = leinwand.getContext('2d', { alpha: false });
const hier = self as unknown as { onmessage: ((e: MessageEvent<{ nr: number; bild: ImageBitmap }>) => void) | null; postMessage(d: unknown, mit?: Transferable[]): void };
hier.onmessage = e => {
  const { nr, bild } = e.data;
  try {
    leinwand.width = bild.width; leinwand.height = bild.height;
    stift!.drawImage(bild, 0, 0);
    const fertig = leinwand.transferToImageBitmap();
    hier.postMessage({ nr, bild: fertig }, [fertig]);
  } catch { hier.postMessage({ nr, bild: null }); }
  bild.close();
};
