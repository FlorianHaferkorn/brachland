/**
 * BRACHLAND — Spielphasen, echte Pause, Browser-Härtung (D415, Doc §8.5/§8.6; A-29 (1): echte Pause in
 * jedem Menü, D399)
 *
 * **Eine** Stelle entscheidet, ob die Welt läuft. Heute verteilt sich das auf rund zehn Wahrheitswerte in
 * `main.tsx` (`imKampf`, `menueOffen`, `ortOffen` …); dieses Modul ist die Regel, nach der sie
 * zusammengezogen werden — renderfrei, ohne React, mit Tests (`tests/spielphase.test.ts`).
 *
 * Phasen: `laedt` → `spielt` ⇄ `pausiert` / `menue`. Eine Pause hat **Gründe** (Spieler, Tab verborgen,
 * Grafikkontext verloren, Gamepad getrennt, Zeiger gelöst); sie endet erst, wenn kein Grund mehr übrig ist
 * **und** der Spieler fortsetzt — wer in den Tab zurückkommt, findet das Spiel angehalten vor, nicht
 * mitten in einem Schlag (Doc §8.6). Ein offenes Menü pausiert ebenso (A-29 (1)).
 *
 * Verdrahtet seit D571 (`main.tsx`, `ui/Pausenbildschirm.tsx`): Esc/Start pausiert und setzt fort, Tab
 * verborgen, Fokusverlust, Gamepad getrennt und Kontextverlust pausieren; jedes Menü (Buch, Ortsfenster,
 * Figur) ist Phase `menue`. Solange `simulationLaeuft` falsch ist, steht die Bildschleife der Welt
 * (`frameloop: 'never'` — Figur, Echtzeitkampf mit seiner Regel-Uhr, Kreaturen, Wind, Wasser, Kälte), der
 * Tageslauf zählt nicht weiter (`tageszeitWeiter`) und kein Wegelager stellt. Nur HUD-Teile ausserhalb der
 * Welt laufen weiter (Doc §3.1). Gesichert wird wie vorher (`sollSichern`), nie im Kampf.
 */

export type Phase = 'laedt' | 'spielt' | 'pausiert' | 'menue';
export type Pausengrund = 'spieler' | 'verborgen' | 'kontext' | 'gamepad' | 'zeiger';

export interface PhasenZustand {
  phase: Phase;
  /** Offene Gründe einer Pause. Leer in `spielt`. */
  gruende: Pausengrund[];
  /** Was der Spieler erfahren soll (Kontextverlust, Gamepad getrennt); `null` = nichts. */
  meldung: string | null;
}

export type Ereignis =
  | { art: 'geladen' }
  | { art: 'menue'; offen: boolean }
  | { art: 'pause' }
  | { art: 'fortsetzen' }
  | { art: 'verborgen' }
  | { art: 'sichtbar' }
  | { art: 'kontextVerloren' }
  | { art: 'kontextZurueck' }
  | { art: 'gamepadGetrennt' }
  | { art: 'zeigerGeloest' };

export const START: PhasenZustand = { phase: 'laedt', gruende: [], meldung: null };

export const MELDUNG_KONTEXT = 'Die Grafikkarte hat das Bild verloren. Das Spiel versucht es wiederherzustellen — gelingt das nicht, bitte die Seite neu laden; der Stand ist gesichert.';
export const MELDUNG_KONTEXT_ZURUECK = 'Das Bild ist wieder da.';
export const MELDUNG_GAMEPAD = 'Das Gamepad ist getrennt — das Spiel wartet.';

const mit = (g: Pausengrund[], x: Pausengrund) => (g.includes(x) ? g : [...g, x]);
const ohne = (g: Pausengrund[], x: Pausengrund) => g.filter(y => y !== x);

export function naechste(z: PhasenZustand, e: Ereignis): PhasenZustand {
  switch (e.art) {
    case 'geladen':
      if (z.phase !== 'laedt') return z;
      return z.gruende.length ? { ...z, phase: 'pausiert' } : { ...z, phase: 'spielt' };
    case 'menue':
      if (z.phase === 'laedt') return z;
      if (e.offen) return { ...z, phase: 'menue' };
      if (z.phase !== 'menue') return z;
      return { ...z, phase: z.gruende.length ? 'pausiert' : 'spielt' };
    case 'pause':
      return z.phase === 'spielt' ? { ...z, phase: 'pausiert', gruende: mit(z.gruende, 'spieler') } : z;
    case 'fortsetzen': {
      // Fortsetzen nimmt die Gründe, die der Spieler selbst aufheben kann. Kontextverlust bleibt.
      const rest = z.gruende.filter(g => g === 'kontext');
      if (z.phase !== 'pausiert') return z;
      return { ...z, gruende: rest, phase: rest.length ? 'pausiert' : 'spielt', meldung: rest.length ? z.meldung : null };
    }
    case 'verborgen':
      return pausiere(z, 'verborgen', null);
    case 'sichtbar':
      // Bleibt pausiert: Wer zurückkommt, setzt selbst fort. Der Grund wechselt auf „spieler“.
      if (!z.gruende.includes('verborgen')) return z;
      return { ...z, gruende: mit(ohne(z.gruende, 'verborgen'), 'spieler') };
    case 'kontextVerloren':
      return pausiere(z, 'kontext', MELDUNG_KONTEXT);
    case 'kontextZurueck':
      if (!z.gruende.includes('kontext')) return z;
      return { ...z, gruende: mit(ohne(z.gruende, 'kontext'), 'spieler'), meldung: MELDUNG_KONTEXT_ZURUECK };
    case 'gamepadGetrennt':
      return pausiere(z, 'gamepad', MELDUNG_GAMEPAD);
    case 'zeigerGeloest':
      return pausiere(z, 'zeiger', null);
  }
}

function pausiere(z: PhasenZustand, grund: Pausengrund, meldung: string | null): PhasenZustand {
  const gruende = mit(z.gruende, grund);
  // Im Laden und im Menü bleibt die Phase; der Grund wird gemerkt und wirkt danach.
  const phase: Phase = z.phase === 'spielt' ? 'pausiert' : z.phase;
  return { ...z, phase, gruende, meldung: meldung ?? z.meldung };
}

/** Läuft die Simulation (Tageslauf, Kampf, Kreaturen, Kälteuhr)? Nur in `spielt`. */
export const simulationLaeuft = (z: PhasenZustand) => z.phase === 'spielt';
/** Gilt Spieleingabe? Nur in `spielt` — im Menü gehört die Tastatur dem Menü. */
export const eingabeGilt = (z: PhasenZustand) => z.phase === 'spielt';
/** Soll der Ton schweigen? Verborgen nur, wenn die Einstellung `stumm-im-hintergrund` an ist. */
export const tonStumm = (z: PhasenZustand, stummImHintergrund: boolean) =>
  z.gruende.includes('verborgen') ? stummImHintergrund : false;

/**
 * Soll bei diesem Ereignis gesichert werden? Verborgen und `pagehide` sind die letzte Gelegenheit vor
 * dem Schliessen (Doc §7.1). **Nie im Kampf:** Wer den Tab im Kampf schliesst, steht beim Laden am
 * letzten Punkt davor (Doc §7.1) — sonst wäre das Schliessen ein Ausweg aus einem verlorenen Kampf mit
 * gesicherten Treffern.
 */
export function sollSichern(ereignis: 'verborgen' | 'pagehide' | 'rast' | 'zeit', imKampf: boolean, laedt = false): boolean {
  if (laedt) return false;
  if (ereignis === 'rast') return true;
  return !imKampf;
}

// ---- Pausenbildschirm (D571, Doc §4 Bildschirm 5) ------------------------------------------------------

/** Ist der Pausenbildschirm zu zeigen? Nur in `pausiert` — Menüs haben ihre eigene Oberfläche. */
export const pausenbildschirmOffen = (z: PhasenZustand) => z.phase === 'pausiert';
/** Kann „Fortsetzen“ wirken? Nicht, solange der Grafikkontext fehlt. */
export const fortsetzbar = (z: PhasenZustand) => z.phase === 'pausiert' && !z.gruende.includes('kontext');

/**
 * Tageslauf (D178) unter der Pause: Die Zeit rückt nur vor, solange die Simulation läuft. `schrittS` ist
 * der Takt in Sekunden, `tagSekunden` die Länge eines Spieltags. Zyklisch: 1 ist wieder 0.
 */
export function tageszeitWeiter(t: number, schrittS: number, tagSekunden: number, laeuft: boolean): number {
  if (!laeuft || !(tagSekunden > 0)) return t;
  return (t + schrittS / tagSekunden) % 1;
}

export type PausenTaste = 'umschalten' | 'zurueck' | 'bestaetigen' | 'hoch' | 'runter';

/**
 * Was eine Taste im Pausenbildschirm bedeutet (Doc §4: Esc/Start öffnet und schliesst, B zurück, A
 * bestätigt, Steuerkreuz und Pfeile/WASD wählen). `aktionen` sind die Aktionen der Taste aus der Belegung
 * (`aktionenVon(code)`), damit eine freie Belegung der Aktion `menue` mitgilt; Esc ist fest (Belegung `fest`).
 * Enter und Leertaste sind nicht dabei — die löst der Browser auf dem gewählten Knopf selbst aus.
 */
export function pausenTaste(code: string, key: string, aktionen: readonly string[]): PausenTaste | null {
  if (key === 'Escape' || aktionen.includes('menue')) return 'umschalten';
  if (code === 'Pad:B:tippen' || code === 'Pad:B' || code === 'Backspace') return 'zurueck';
  if (code === 'Pad:A') return 'bestaetigen';
  if (code === 'Pad:Hoch' || code === 'ArrowUp' || code === 'KeyW') return 'hoch';
  if (code === 'Pad:Runter' || code === 'ArrowDown' || code === 'KeyS') return 'runter';
  return null;
}

/** „zuletzt gesichert vor …“ (Doc §4 Bildschirm 5, §7.1). `zuletzt`/`jetzt` in ms seit 1970. */
export function gesichertText(zuletzt: number | null, jetzt: number): string {
  if (zuletzt === null) return 'in dieser Sitzung noch nicht gesichert';
  const s = Math.max(0, (jetzt - zuletzt) / 1000);
  if (s < 60) return 'zuletzt gesichert gerade eben';
  const min = Math.floor(s / 60);
  if (min < 60) return `zuletzt gesichert vor ${min} ${min === 1 ? 'Minute' : 'Minuten'}`;
  const h = Math.floor(min / 60);
  return `zuletzt gesichert vor ${h} ${h === 1 ? 'Stunde' : 'Stunden'}`;
}

/** Anzeigenamen der Schlüssel des Tageslaufs (`TAGESLAUF` in `scenes/RegionsSzene.tsx`). */
const TAGESZEIT_NAMEN: Record<string, string> = {
  nacht: 'Nacht', daemmerung: 'Dämmerung', tag: 'Tag', nebelmorgen: 'Nebelmorgen', abendrot: 'Abendrot',
};
/** Name der Tageszeit `t` (0…1): der letzte Schlüssel davor. Unbekannte Namen bleiben, wie sie sind. */
export function tageszeitName(t: number, schluessel: readonly { name: string; zeit: number }[]): string {
  const x = ((t % 1) + 1) % 1;
  let name = schluessel[0]?.name ?? '';
  for (const k of schluessel) if (x >= k.zeit) name = k.name;
  return TAGESZEIT_NAMEN[name] ?? name;
}

/**
 * Einstellungen, die der Pausenbildschirm anbietet (Auftrag D571, Phase 0 des Docs §9.1): **nur die, die der
 * Code schon liest** — eine Zeile ohne Wirkung wäre eine Lüge im Menü. Die Liste ist Code-Wissen, nicht
 * Inhalt; `tests/spielphase.test.ts` prüft sie gegen `content/einstellungen.json` und gegen jedes
 * `wert('…')` unter `src/`, damit sie nicht driftet, wenn eine Einstellung neu verdrahtet wird.
 * Reihenfolge wie in den Daten.
 */
export const PAUSEN_EINSTELLUNGEN = [
  'lautstaerke-gesamt', 'stumm-im-hintergrund', 'lautstaerke-effekte',
  'mausempfindlichkeit', 'blick-y-umkehren', 'rennen-modus', 'blocken-modus',
  'gamepad-totzone-links', 'gamepad-totzone-rechts',
  'kamerawackeln', 'figurfein', 'menuewelt', 'bodenwirkung',
] as const;

// ---- Menü in einem Guss (D573, D574) -------------------------------------------------------------------

/** Reiter des Menüs in ihrer Reihenfolge; Q/E bzw. LB/RB blättern, am Ende geht es vorn weiter. */
export const MENUE_REITER = ['heft', 'karte', 'beutel', 'system'] as const;
export type MenueReiter = typeof MENUE_REITER[number];

/** Nachbarreiter: `schritt` +1 = E/RB, −1 = Q/LB. */
export function naechsterReiter(r: MenueReiter, schritt: 1 | -1): MenueReiter {
  const n = MENUE_REITER.length;
  return MENUE_REITER[(MENUE_REITER.indexOf(r) + schritt + n) % n];
}

export type MenueTaste = 'umschalten' | 'zurueck' | 'bestaetigen' | 'hoch' | 'runter' | 'links' | 'rechts'
  | 'reiterVor' | 'reiterZurueck' | 'unterVor' | 'unterZurueck';

/**
 * Was eine Taste im offenen Menü bedeutet (D573). Esc/Start (Aktion `menue`) schliesst — aus einer Seite erst
 * zurück zur Liste; B/Rücktaste zurück; A bestätigt; Pfeile, WASD und Steuerkreuz wählen; **Q/E und LB/RB** die
 * Reiter, **Z/C und LT/RT** die Unterreiter (Heft). Enter und Leertaste bleiben beim Browser (gewählter Knopf).
 * Vor den Belegungsaktionen gefragt, weil im Menü W/S/Q/E keine Spielaktionen sind.
 */
export function menueTaste(code: string, key: string, aktionen: readonly string[]): MenueTaste | null {
  if (key === 'Escape' || aktionen.includes('menue')) return 'umschalten';
  switch (code) {
    case 'Pad:B:tippen': case 'Pad:B': case 'Backspace': return 'zurueck';
    case 'Pad:A': return 'bestaetigen';
    case 'Pad:Hoch': case 'ArrowUp': case 'KeyW': return 'hoch';
    case 'Pad:Runter': case 'ArrowDown': case 'KeyS': return 'runter';
    case 'Pad:Links': case 'ArrowLeft': case 'KeyA': return 'links';
    case 'Pad:Rechts': case 'ArrowRight': case 'KeyD': return 'rechts';
    case 'KeyE': case 'Pad:RB': return 'reiterVor';
    case 'KeyQ': case 'Pad:LB': return 'reiterZurueck';
    case 'KeyC': case 'Pad:RT': return 'unterVor';
    case 'KeyZ': case 'Pad:LT': return 'unterZurueck';
  }
  return null;
}

/**
 * Menüwelt (D573, Zusatz Flo 05.12.2026): Hinter Pause und Menü wird weiter **gezeichnet** — die Kamera fährt
 * langsam an die Figur —, aber die **Spielzeit steht**. Die Bildschleife der Szene bleibt `frameloop: 'never'`
 * (D571); `ui/Menuewelt.tsx` schiebt sie je Bild von Hand weiter (`advance`) und gibt dabei nur
 * `MENUE_SCHRITT` Sekunden Spielzeit (eine Nanosekunde) statt der vergangenen Zeit. Nicht genau null, weil
 * einige Aufrufer durch die Schrittweite teilen (`figur/inertial.ts`, `spieler/kleiderfall.ts`) — bei null
 * stünden dort `NaN`, die bleiben. Eine Stunde Menü bei 240 Bildern je Sekunde rückt die Welt um 0,9 ms vor.
 */
export const MENUE_SCHRITT = 1e-9;
/** Zeitstempel für den nächsten Menü-Takt nach `uhr` (Sekunden der Szenenuhr). */
export const menueTakt = (uhr: number) => uhr + MENUE_SCHRITT;

/**
 * D592 (A-62 (1)): **Ruhehaltung im Menü.** Bis D592 fror die Figur in der Pose ein, in der das Menü aufging (mitten
 * im Schritt). Jetzt läuft für die Figur allein eine eigene Uhr weiter: `ui/Menuewelt.tsx` schreibt je Menübild die
 * echte vergangene Zeit nach `dt`, die Spielerfigur (`RegionsSzene` `SpielerFigur`) nimmt sie statt der Nanosekunde
 * und behandelt ihr Tempo als null — sie blendet in den Stand und atmet im Stand-Clip weiter. Bewegung, Kampf, Welt
 * und Spielzeit stehen wie seit D573. Abschalten: `?menueruhe=0` (dann wie D573).
 * Soulframe: keine öffentliche Quelle zur Haltung im Menü — Empfehlung aus A-62 (1), nicht Soulframe.
 */
export const MENUE_RUHE: { an: boolean; dt: number } = { an: false, dt: 0 };

/** D592 (A-62 (6)): Merker für den Titel nach dem Neuladen (`sessionStorage`), von „Zum Titel“ gesetzt, einmal gelesen. */
export const TITEL_MERKER = 'brachland-titel';

/** Kommt das Spiel im Titel an (`ui/Titel.tsx`)? `?titel=1` oder ein Merker aus „Zum Titel“ (wird dabei gelöscht). */
export function titelBeimStart(suche: string, speicher: Pick<Storage, 'getItem' | 'removeItem'> | null): boolean {
  if (new URLSearchParams(suche).get('titel') === '1') return true;
  try {
    if (speicher?.getItem(TITEL_MERKER) !== '1') return false;
    speicher.removeItem(TITEL_MERKER);
    return true;
  } catch { return false; }
}
