import { CONTROLLER } from '../spieler/controller.js';
import { knopfCodes } from '../spieler/gamepad.js';

interface RegentenPadKnopfstand {
  a: boolean;
  b: boolean;
  x: boolean;
  start?: boolean;
  andere: boolean;
  richtung?: string;
  vorrang?: string;
}

const RICHTUNG = ['Pad:Hoch', 'Pad:Runter', 'Pad:Links', 'Pad:Rechts'];
const ANDERE = ['Pad:X', 'Pad:Start', ...RICHTUNG];
// Ein Poll kann mehrere Flanken enthalten. Nur eine davon bewegt im Menü den Fokus.
const VORRANG = ['Pad:Start', ...RICHTUNG, 'Pad:LB', 'Pad:RB', 'Pad:LT', 'Pad:RT', 'Pad:X'];
const RUHE: RegentenPadKnopfstand = { a: false, b: false, x: false, andere: false };

export function liesRegentenPad(): RegentenPadKnopfstand {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return RUHE;
  try {
    const pad = [...navigator.getGamepads()].find(p => p?.connected && p.mapping === 'standard');
    if (!pad) return RUHE;
    const knoepfe = knopfCodes(pad.buttons);
    return { a: knoepfe.has('Pad:A'), b: knoepfe.has('Pad:B'), x: knoepfe.has('Pad:X'), start: knoepfe.has('Pad:Start'), andere: ANDERE.some(t => knoepfe.has(t)),
      richtung: RICHTUNG.find(t => knoepfe.has(t)),
      vorrang: CONTROLLER ? VORRANG.find(t => knoepfe.has(t)) : undefined };
  } catch {
    // Gesperrte Gamepad-API darf die Regentenwahl per Tastatur nicht stören.
    return RUHE;
  }
}

/** Der Poller meldet A vor Richtungen und Schultertasten, B beim Loslassen. */
export function padNachrang(code: string): boolean {
  if (!CONTROLLER || !code.startsWith('Pad:')) return false;
  const { vorrang, b } = liesRegentenPad();
  return (b && code === 'Pad:A') || (!!vorrang && code !== vorrang);
}

/** B kommt im Spiel erst beim Loslassen als Tippen an. Ein begonnenes B darf weder abbrechen noch nachrollen. */
export class RegentenPad {
  private offen = false;
  private aNachDialog = false;
  private bVonVorher = false;
  private bNachDialog = false;

  constructor(private readonly lies = liesRegentenPad) {}

  oeffne(): void {
    this.offen = true;
    this.bVonVorher = this.lies().b || this.bNachDialog;
  }

  sichtbar(): void {
    if (this.offen && this.lies().b) this.bVonVorher = true;
  }

  schliesse(): void {
    if (this.offen) {
      const pad = this.lies();
      if (pad.a) this.aNachDialog = true;
      if (pad.b) this.bNachDialog = true;
    }
    this.offen = false;
  }

  runter(code: string, bereit: boolean, regentenangebot?: () => boolean): 'abbrechen' | 'sperren' | undefined {
    // D1512: Die gemeinsame Ortseingabe verwirft angefangene B-Tipps jetzt am Poller.
    // Ein zweiter Merker sähe dafür kein Loslassen mehr und verschluckte den nächsten Tipp.
    if (CONTROLLER && code.startsWith('Pad:B:')) return;
    if (code === 'Pad:B:tippen' && (this.offen || this.bNachDialog)) {
      const abbrechen = this.offen && bereit && !this.bVonVorher && !this.bNachDialog && !this.lies().andere;
      this.bVonVorher = false;
      this.bNachDialog = false;
      return abbrechen ? 'abbrechen' : 'sperren';
    }
    if (code === 'Pad:B:halten' && (this.offen || this.bNachDialog)) return 'sperren';
    if (this.offen && RICHTUNG.includes(code)) {
      // Bei einem diagonalen Steuerkreuz gibt es höchstens einen Fokusschritt je Pad-Bild.
      const richtung = this.lies().richtung;
      if (richtung && richtung !== code) return 'sperren';
    }
    if (code === 'Pad:A') {
      // Der Poller kann B-Abbruch noch vor A-Beginn aus demselben Bild liefern.
      if (this.aNachDialog) return 'sperren';
      if (this.offen || regentenangebot?.()) {
        const pad = this.lies();
        // A wird im Öffnungsbild vor X gemeldet. Bei anderen Ortsangeboten bleibt der Weltpfad gleich.
        if (this.offen ? pad.b || pad.andere : pad.x) return 'sperren';
      }
    }
    return undefined;
  }

  hoch(code: string): void {
    if (code === 'Pad:A') this.aNachDialog = false;
    if (code === 'Pad:B:halten') {
      this.bVonVorher = false;
      this.bNachDialog = false;
    }
  }
}
