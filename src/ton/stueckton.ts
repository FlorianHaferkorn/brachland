/**
 * D824 — Der Wolf im Kampf: ruft die Klänge aus `stueckklang.ts` über den Effekte-Bus und merkt sich,
 * ob die Tiere ringsum schweigen. Ein Aufruf je Bild aus `Kampfplatz.tsx`.
 */
import { effekteAusgang } from './kampfton.js';
import { befreit, griffKlang, hecheln, heulen, knurren, verstummt, type GriffKlang } from './stueckklang.js';
import { STILLE_NACH_TOD, wolfEreignisse, wolfPegel, type WolfBild, type WolfMerker } from './stuecklage.js';
import { meldeUntertitel } from './untertitel.js';

const merker = new Map<string, WolfMerker>();
let griff: { ctx: BaseAudioContext; klang: GriffKlang } | null = null;
let ruheBis = 0, wolfBis = 0;

const sekunden = () => performance.now() / 1000;

/** `true`, solange Vögel, Grillen und Frösche schweigen: ein Wolf ist da oder eben gestorben. */
export const tiereSchweigen = (jetztS = sekunden()) => jetztS < ruheBis || jetztS < wolfBis;

const TITEL = {
  heulen: 'Ein Wolf heult',
  knurren: 'Knurren — er setzt an',
  hecheln: 'Er hechelt, angeschlagen',
  befreit: 'Ein Aufatmen — er ist frei',
  verstummt: 'Dann ist es still',
} as const;

export interface KampfWolf extends WolfBild { id: string }

/** Pro Bild je Wolf im Kampf. */
export function taktStueckKlang(woelfe: readonly KampfWolf[], jetztS = sekunden()): void {
  const aus = effekteAusgang();
  for (const w of woelfe) {
    const { merker: neu, klaenge } = wolfEreignisse(merker.get(w.id), w, jetztS);
    merker.set(w.id, neu);
    if (w.phase !== 'gefallen') wolfBis = jetztS + 1.5;
    for (const k of klaenge) {
      // Ein neuer Kampf beginnt ohne Rest vom letzten.
      if (k === 'heulen') ruheBis = 0;
      if (k === 'verstummt') ruheBis = jetztS + STILLE_NACH_TOD;
      if (k === 'befreit') { ruheBis = 0; wolfBis = 0; }
      meldeUntertitel(TITEL[k], k === 'knurren' || k === 'hecheln' ? 8 : 4);
      if (!aus) continue;
      const t = aus.ctx.currentTime, laut = wolfPegel(w.abstand);
      if (k === 'heulen') heulen(aus.ctx, aus.bus, t, 1);
      else if (k === 'knurren') knurren(aus.ctx, aus.bus, t, laut);
      else if (k === 'hecheln') hecheln(aus.ctx, aus.bus, t, laut);
      else if (k === 'befreit') befreit(aus.ctx, aus.bus, t);
      else verstummt(aus.ctx, aus.bus, t);
    }
    if (aus && w.griff && w.phase !== 'gefallen') {
      if (griff?.ctx !== aus.ctx) griff = { ctx: aus.ctx, klang: griffKlang(aus.ctx, aus.bus) };
      griff.klang.setze(w.reinigung, aus.ctx.currentTime);
    }
  }
}

/** Beim Aufbau eines neuen Kampfes: Wölfe von früher vergessen, damit der nächste wieder heult. */
export function neuerStueckKampf(): void {
  merker.clear();
}
