import { CONTROLLER } from '../spieler/controller.js';
import { useEingabeart } from './eingabeart.js';

/** D1512: Ohne Schalter abonnieren die Dialoge keinen Gerätewechsel. */
export const usePadHinweise = CONTROLLER ? () => useEingabeart() === 'pad' : () => false;
export const PAD_WAHL = 'Steuerkreuz wählen · A bestätigen';
