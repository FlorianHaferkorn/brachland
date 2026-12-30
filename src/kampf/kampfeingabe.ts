/** D1511: Gemeinsame Absichten der Echtzeitsteuerung, auch ohne Szene prüfbar. */
import type { Griff } from './geraeteeinsatz.js';
import { waehleZiel, wechsleZiel, type Kampfwelt, type Linie, type WaffenArt } from './echtzeit.js';
import { aktionenVon, halteZustand, umgeschaltet } from '../spieler/eingabe.js';
import { einstellungen } from '../spiel/einstellungen.js';

export function neueKampfabsicht() {
  return {
    schlag: null as 'leicht' | 'schwer' | null, danach: null as 'leicht' | 'schwer' | null,
    blockTipp: false, rolle: false, zielen: false, wechsel: 0 as -1 | 0 | 1,
    waffe: null as WaffenArt | 'tausch' | null, linie: null as Linie | null,
    gurt: null as Griff | 'koeder' | 'netzschlinge' | null,
    reinigen: false, trinken: false, geraet: false,
  };
}

/** Rückgabe: Die Eingabe gehört dem Kampf (Pfeile, Tab), kein Scrollen oder Fokuswechsel. */
export function kampfdruck(a: ReturnType<typeof neueKampfabsicht>, code: string, freiInWelt: boolean, geraete: boolean, kampffluss = false): boolean {
  let verbraucht = false;
  const aktionen = aktionenVon(code);
  for (const aktion of aktionen) {
    if (aktion === 'angriff_leicht' || aktion === 'angriff_schwer') {
      const art = aktion === 'angriff_leicht' ? 'leicht' : 'schwer';
      if (kampffluss && a.schlag) a.danach = art;
      else a.schlag = art;
    }
    if (aktion === 'rolle') a.rolle = true;
    if (!freiInWelt && aktion === 'zielen') a.zielen = true;
    // D174: Pfeiltasten wählen die Linie für Angriff und Block (ADR-0009 Stufe 2).
    const linie = ({ linie_oben: 'oben', linie_unten: 'unten', linie_links: 'links', linie_rechts: 'rechts' } as const)[aktion as 'linie_oben'];
    if (linie) { a.linie = linie; if (!freiInWelt) verbraucht = true; }
    if (!freiInWelt && aktion === 'zielwechsel_links') a.wechsel = -1;
    if (!freiInWelt && aktion === 'zielwechsel_rechts') a.wechsel = 1;
    if (aktion === 'waffe_klinge') a.waffe = 'klinge';
    if (aktion === 'waffe_axt') a.waffe = 'axt';
    if (aktion === 'waffe_speer') a.waffe = 'speer';
    if (aktion === 'waffe_tausch') { a.waffe = 'tausch'; if (!freiInWelt) verbraucht = true; }
    // D417: F / Gamepad X. Dieselbe Taste heisst in der Welt „Ansprechen“ — im Kampf gilt nur Reinigen.
    if (!freiInWelt && aktion === 'reinigen') a.reinigen = true;
    // D903: H / Steuerkreuz hoch. In der Welt trinkt `main.tsx` ohne Regel, hier gilt die aus `echtzeit.ts`.
    if (!freiInWelt && aktion === 'trinken') a.trinken = true;
    if (geraete && aktion.startsWith('gurt_')) {
      const griff = aktion.slice(5);
      if (griff === 'raeucherkanne' || griff === 'loescher' || griff === 'zaungeraet' || griff === 'koeder'
          || (griff === 'netzschlinge' && !freiInWelt)) a.gurt = griff;
    }
    if (geraete && aktion === 'geraet') a.geraet = true;   // D1380: R / LT
    // Umschalten (Einstellung `blocken-modus`): der Kampf ist der einzige Besitzer des Blocks.
    if (aktion === 'block' && einstellungen().wert('blocken-modus') === 'umschalten') {
      umgeschaltet.blocken = halteZustand('umschalten', umgeschaltet.blocken, true, true);
    } else if (kampffluss && aktion === 'block') a.blockTipp = true;
  }
  return verbraucht;
}

/** Zielwahl einmal übernehmen. Wahr, wenn nach dem Tastendruck „kein Ziel“ zu melden ist. */
export function zielEingabe(w: Kampfwelt, a: ReturnType<typeof neueKampfabsicht>): boolean {
  const zielen = a.zielen;
  if (zielen) {
    a.zielen = false;
    w.ziel = w.ziel ? null : (waehleZiel(w.spielerin, w.gegner, w.recht ?? null)?.id ?? null);
  }
  if (a.wechsel !== 0) {
    if (w.ziel) w.ziel = wechsleZiel(w.spielerin, w.gegner, w.ziel, a.wechsel)?.id ?? w.ziel;
    a.wechsel = 0;
  }
  return zielen && !w.ziel;
}
