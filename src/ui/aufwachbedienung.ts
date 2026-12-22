import { starteGamepad } from '../spieler/gamepad.js';
import { einstellungen } from '../spiel/einstellungen.js';

/** Ein bereits verbundenes Pad kann sichtbar sein, bevor die Szene ein Spiel gestartet hat. */
export function starteAufwachPad(fenster: Window): void {
  starteGamepad(() => ({
    totzoneLinks: Number(einstellungen().wert('gamepad-totzone-links')) / 100,
    totzoneRechts: Number(einstellungen().wert('gamepad-totzone-rechts')) / 100,
  }));
  try {
    if ([...(navigator.getGamepads?.() ?? [])].some(pad => pad?.connected && pad.mapping === 'standard')) {
      fenster.dispatchEvent(new Event('gamepadconnected'));
    }
  } catch { /* Auch ohne Zugriff auf das Pad bleibt die Tastatur verfügbar. */ }
}

/** Schützt beide Aufwachaktionen bis zum Verlassen der Fehleransicht. */
export class Aufwachwahl {
  private begonnen = false;
  ausloesen(aktion: () => void | false): boolean {
    if (this.begonnen) return false;
    this.begonnen = true;
    let erfolgreich = false;
    try {
      erfolgreich = aktion() !== false;
      return erfolgreich;
    } finally {
      if (!erfolgreich) this.begonnen = false;
    }
  }

  zuruecksetzen(): void { this.begonnen = false; }
}
