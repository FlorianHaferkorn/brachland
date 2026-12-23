/**
 * BRACHLAND — Höchstens so viele Bilder beauftragen, wie die Grafikkarte abarbeitet (D1062)
 *
 * Rechnet die Grafikkarte länger als einen Bildschirmtakt, stapelt der Browser fertig beauftragte Bilder: vier bis fünf in Chrome (D1061).
 * Jede Eingabe wartet dann hinter diesem Stapel. Die Grenze lässt ein Bild aus, solange noch `grenze` Bilder unterwegs sind. Es entstehen
 * dadurch nicht weniger Bilder, weil die Grafikkarte die Rate ohnehin bestimmt; das Spiel rechnet jedes Bild nur später und damit frischer.
 * `?stapel=2` schaltet die Grenze ein, Vorgabe aus.
 */
export interface Bildstapel {
  /** Vor dem Bild: Darf gezeichnet werden? */
  frei(): boolean;
  /** Nach dem Zeichnen: Dieses Bild ist unterwegs. */
  merke(): void;
  leere(): void;
}
type Kontext = Pick<WebGL2RenderingContext, 'fenceSync' | 'getSyncParameter' | 'deleteSync' | 'SYNC_GPU_COMMANDS_COMPLETE' | 'SYNC_STATUS' | 'SIGNALED'>;

export function liesStapel(wert: string | null): number {
  const n = Number(wert);
  return wert && Number.isInteger(n) && n > 0 ? n : 0;
}

/** Nach so vielen ms ohne Bild wird doch gezeichnet: Ein verlorener Grafikkontext meldet nie etwas als fertig. In ms und nicht in
 * Bildern, weil ein schneller Bildschirm oder ein Lauf ohne Takt 30 Bilder in wenigen ms auslässt. */
export const GEDULD = 500;

export function baueBildstapel(gl: Kontext, grenze: number, uhr: () => number = () => performance.now()): Bildstapel {
  const unterwegs: WebGLSync[] = [];
  let seit = 0;
  const leere = () => { for (const s of unterwegs) gl.deleteSync(s); unterwegs.length = 0; seit = 0; };
  return {
    frei() {
      while (unterwegs.length && gl.getSyncParameter(unterwegs[0], gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(unterwegs.shift()!);
      if (unterwegs.length < grenze) { seit = 0; return true; }
      seit ||= uhr();
      if (uhr() - seit < GEDULD) return false;
      leere();
      return true;
    },
    merke() { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) unterwegs.push(s); },
    leere,
  };
}
