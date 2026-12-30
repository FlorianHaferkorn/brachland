/** D1729. Dateien eines Stubenbilds holen. Vorab bestellte liegen bis zum ersten Öffnen bereit, danach genügt der Zwischenspeicher des Browsers. */
const vorrat = new Map<string, Promise<Blob>>();

/** Holt die Dateien vorab. Was schon unterwegs ist, wird nicht noch einmal bestellt. */
export function legeBereit(pfade: readonly string[]): void {
  for (const pfad of pfade) {
    if (vorrat.has(pfad)) continue;
    const auftrag = fetch(pfad).then(a => { if (!a.ok) throw new Error(pfad + ' ' + a.status); return a.blob(); });
    vorrat.set(pfad, auftrag);
    auftrag.catch(() => { if (vorrat.get(pfad) === auftrag) vorrat.delete(pfad); });
  }
}

export async function datei(pfad: string, signal: AbortSignal): Promise<Response> {
  const vorab = vorrat.get(pfad);
  if (vorab) {
    vorrat.delete(pfad);
    // Scheiterte die Bestellung, geht es unten den gewohnten Weg.
    const inhalt = await vorab.catch(() => null);
    signal.throwIfAborted();
    if (inhalt) return new Response(inhalt);
  }
  const antwort = await fetch(pfad, { signal });
  if (!antwort.ok) throw new Error(pfad + ' ' + antwort.status);
  return antwort;
}
