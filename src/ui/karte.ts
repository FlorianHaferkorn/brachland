/**
 * BRACHLAND — Regionskarte auf ein Canvas zeichnen
 *
 * ## Warum es sie jetzt doch gibt
 *
 * `Witterung.tsx` hielt fest: „das ersetzt eine Karte, die es nicht geben soll."
 * Der Gedanke war richtig und die Folge falsch. Richtig ist: Eine Karte, die
 * jeden Fundort verrät, nimmt der Region das Suchen. Falsch ist der Umkehrschluss
 * — ohne **jede** Übersicht steht der Regent 1.381 m entfernt hinter einer
 * Nebelgrenze von 420 m, und niemand findet ihn je (G-101).
 *
 * Diese Karte zeigt deshalb **Gelände und Wege, aber keine Beute**: wo man war,
 * wohin man laufen kann, und die drei Dinge, die man selbst freigespielt hat
 * (besuchte Orte, gelesene Fundstücke, das verfolgte Auftragsziel). Sie zeigt
 * keine Kreaturen, keine ungelesenen Fundstücke und keine Zufluchten, die man
 * noch nicht gesehen hat.
 *
 * ## Warum Biome und nicht Schummerung
 *
 * `tools/hoehenbild.mjs` zeichnet eine Schummerung, und die liest sich als
 * Landschaft. Auf 300 px Handybreite liest sie sich als grauer Fleck. Was man
 * auf einer Spielkarte wiedererkennt, sind **Flächen und Linien**: der Wald
 * dunkel, die Wiese hell, die Wege als Netz. Deshalb Biomraster als Grund,
 * Höhenlinien nur als Andeutung darüber.
 */
import { CONTROLLER } from '../spieler/controller.js';
import { padNachrang } from './regentenPad.js';
import type { Weltdaten, Biom } from '../world/osm.js';

/** Gedämpfte Kartentöne — nicht die Weltpalette, die ist für Licht gemacht. */
const GRUND: Record<Biom, string> = {
  fels: '#333630',
  wald: '#1c2a22',
  gebuesch: '#243024',
  wiese: '#2b3527',
  acker: '#33351f',
  wasser: '#1b2c35',
  siedlung: '#39352c',
  industrie: '#2f2b28',
  ruine: '#302b26',
  unbekannt: '#22261f',
  moor: '#28281c',
};
const AUSWEICH = '#22261f';

export interface Kartenmarke {
  x: number;
  z: number;
  art: 'spieler' | 'ort' | 'zuflucht' | 'fund' | 'ziel';
  name?: string;
}

/**
 * Karte zeichnen. Gibt die Weltmaße zurück, damit der Aufrufer Klicks
 * zurückrechnen kann.
 *
 * `kante` ist die Seitenlänge in Gerätepixeln — der Aufrufer skaliert mit `dpr`,
 * damit die Karte auf dem Handy nicht matschig wird.
 */
export function zeichneKarte(
  ctx: CanvasRenderingContext2D, welt: Weltdaten, kante: number, masse: { breite: number; tiefe: number },
): { breiteMeter: number; tiefeMeter: number } {
  const { breite: breiteMeter, tiefe: tiefeMeter } = masse;
  const n = welt.biome.length;
  const zelle = kante / n;

  ctx.fillStyle = AUSWEICH;
  ctx.fillRect(0, 0, kante, kante);

  // Grund: Biomraster. `+1` bei der Kantenlänge, weil zwischen zwei Zellen sonst
  // eine Haarlinie Hintergrund durchscheint — auf 300 px ein sichtbares Gitter.
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = GRUND[welt.biome[j][i]] ?? AUSWEICH;
      ctx.fillRect(i * zelle, j * zelle, zelle + 1, zelle + 1);
    }
  }

  // Höhenlinien alle 100 m, nur angedeutet. Sie machen aus der Fläche ein
  // Gelände, ohne den Kontrast der Biome zu schlucken.
  ctx.strokeStyle = '#00000038';
  ctx.lineWidth = 1;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const h = welt.hoehen[j][i];
      if (!Number.isFinite(h)) continue;
      const stufe = Math.floor(h / 100);
      if (Math.floor(welt.hoehen[j][i + 1] / 100) !== stufe
          || Math.floor(welt.hoehen[j + 1][i] / 100) !== stufe) {
        ctx.strokeRect(i * zelle, j * zelle, zelle, zelle);
      }
    }
  }

  // Wege — das Netz, an dem man sich orientiert. Breite Klassen heller.
  const [sued, west, nord, ost] = welt.bbox;
  const zuPixel = (lat: number, lon: number): [number, number] => [
    ((lon - west) / (ost - west)) * kante,
    ((nord - lat) / (nord - sued)) * kante,
  ];
  for (const w of welt.wege) {
    if (w.punkte.length < 2) continue;
    ctx.strokeStyle = w.breite >= 5 ? '#7a7059' : w.breite >= 3 ? '#5d5747' : '#46422f';
    ctx.lineWidth = w.breite >= 5 ? 1.8 : 1;
    ctx.beginPath();
    w.punkte.forEach(([la, lo], k) => {
      const [px, py] = zuPixel(la, lo);
      k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Bäche über die Wege, weil sie die Region gliedern und oft daneben laufen.
  ctx.strokeStyle = '#3f6a7d';
  ctx.lineWidth = 1.2;
  for (const l of welt.linien) {
    if (l.punkte.length < 2) continue;
    ctx.beginPath();
    l.punkte.forEach(([la, lo], k) => {
      const [px, py] = zuPixel(la, lo);
      k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Gebäude als Punkte. Einzelne Grundrisse sind auf dieser Größe nicht lesbar,
  // aber ihre **Häufung** ist genau das, was ein Dorf auf einer Karte ausmacht.
  ctx.fillStyle = '#6c6350';
  for (const g of welt.gebaeude) {
    if (!g.punkte.length) continue;
    const [px, py] = zuPixel(g.punkte[0][0], g.punkte[0][1]);
    ctx.fillRect(px - 0.9, py - 0.9, 1.8, 1.8);
  }

  return { breiteMeter, tiefeMeter };
}

/** Weltkoordinate zu Kartenpixel. Die Welt liegt zentriert um (0,0). */
export function weltZuKarte(
  x: number, z: number, kante: number, breiteMeter: number, tiefeMeter: number,
): [number, number] {
  return [
    (x / breiteMeter + 0.5) * kante,
    (z / tiefeMeter + 0.5) * kante,
  ];
}

const MARKENFARBE: Record<Kartenmarke['art'], string> = {
  spieler: '#3fd9a0',
  ort: '#c8a86b',
  zuflucht: '#7fc8a0',
  fund: '#8a93c8',
  ziel: '#e0743f',
};

/** Marken über die gezeichnete Karte legen. */
export function zeichneMarken(
  ctx: CanvasRenderingContext2D, marken: Kartenmarke[], kante: number,
  breiteMeter: number, tiefeMeter: number,
): void {
  for (const m of marken) {
    const [px, py] = weltZuKarte(m.x, m.z, kante, breiteMeter, tiefeMeter);
    ctx.fillStyle = MARKENFARBE[m.art];
    if (m.art === 'spieler') {
      // Der Spieler bekommt einen Ring statt eines Punktes — er muss auch dann
      // auffindbar sein, wenn er auf einer Marke steht.
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#3fd9a0';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (m.art === 'ziel') {
      // Das verfolgte Ziel ist das Einzige, was man aus der Ferne wiederfinden
      // muss — deshalb größer und mit Fadenkreuz.
      ctx.strokeStyle = MARKENFARBE.ziel;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 9, py); ctx.lineTo(px - 3, py);
      ctx.moveTo(px + 3, py); ctx.lineTo(px + 9, py);
      ctx.moveTo(px, py - 9); ctx.lineTo(px, py - 3);
      ctx.moveTo(px, py + 3); ctx.lineTo(px, py + 9);
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}


export interface Kartenlayout {
  nebeneinander: boolean;
  kartenspalte: number;
  kante: number;
  textbreite: number;
}

export const KARTENABSTAND = 20;
export const KARTENTEXTBREITE = 340;
/** In niedrigen Fenstern steht der Wegtext schmaler daneben, statt die Karte nach unten zu schieben. */
const TEXTBREITE_SCHMAL = 240, NIEDRIG = 300;

/** Die Spaltenbreite bleibt unabhängig von der gemessenen Höhe der Legende. */
export function kartenlayout(breite: number, hoehe: number, fuss: number, mitText: boolean): Kartenlayout {
  const breit = breite >= 300 + KARTENABSTAND + KARTENTEXTBREITE;
  const niedrig = !breit && hoehe < NIEDRIG && breite >= 200 + KARTENABSTAND + TEXTBREITE_SCHMAL;
  const nebeneinander = mitText && (breit || niedrig);
  const textbreite = niedrig ? Math.max(TEXTBREITE_SCHMAL, Math.min(KARTENTEXTBREITE, Math.round(breite / 2))) : KARTENTEXTBREITE;
  const kartenspalte = Math.max(3, Math.min(460,
    breite - (nebeneinander ? textbreite + KARTENABSTAND : 0)));
  const maxKante = kartenspalte - 2; // der Canvas-Rahmen gehört zur Spalte
  // In sehr niedrigen Fenstern bleibt die Karte lesbar und der ganze Inhalt scrollbar.
  const kante = Math.max(Math.min(140, maxKante), Math.min(maxKante, Math.floor(hoehe - fuss - 2)));
  return { nebeneinander, kartenspalte, kante, textbreite };
}

export type Menueeingabe = 'schliessen' | 'abbrechen' | 'bestaetigen' | 'zurueck' | 'vor' |
  'reiterZurueck' | 'reiterVor' | 'hoch' | 'runter' | 'seiteHoch' | 'seiteRunter' | 'anfang' | 'ende' | 'sperren';

export function menueeingabe(code: string, key: string, shift: boolean, aktionen: readonly string[]): Menueeingabe | undefined {
  if (code === 'Escape' || key === 'Escape' || aktionen.includes('menue')) return 'schliessen';
  if (CONTROLLER && code === 'Pad:LT') return 'seiteHoch';
  if (CONTROLLER && code === 'Pad:RT') return 'seiteRunter';
  switch (code) {
    case 'Pad:B:tippen': return 'abbrechen';
    case 'Enter': case 'NumpadEnter': case 'Space': case 'Pad:A': return 'bestaetigen';
    case 'Tab': return shift ? 'zurueck' : 'vor';
    case 'ArrowLeft': case 'Pad:Links': return 'zurueck';
    case 'ArrowRight': case 'Pad:Rechts': return 'vor';
    case 'Pad:LB': return 'reiterZurueck';
    case 'Pad:RB': return 'reiterVor';
    case 'ArrowUp': case 'Pad:Hoch': return 'hoch';
    case 'ArrowDown': case 'Pad:Runter': return 'runter';
    case 'PageUp': return 'seiteHoch';
    case 'PageDown': return 'seiteRunter';
    case 'Home': return 'anfang';
    case 'End': return 'ende';
    default: return aktionen.length || code.startsWith('Pad:') ? 'sperren' : undefined;
  }
}

/** Auch bei sehr kleinem Scrollbereich bleibt zwischen zwei Schritten eine Zeile überlappend lesbar. */
export function menueScrollschritt(hoehe: number, seite: boolean): number {
  return Math.max(1, Math.min(seite ? Infinity : 64, hoehe - (seite ? 32 : 20)));
}

type Rollflaeche = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;
/** Steht der Fokus in einer Liste, die nicht weiter rollt, rollt der Text daneben. Sonst bliebe sein Ende ungelesen. */
export function menueScrollziel<T extends Rollflaeche>(umFokus: T | null, detail: T | null, auf: boolean): T | null {
  const rolltNoch = (el: T) => auf ? el.scrollTop > 0 : el.scrollHeight - el.clientHeight - el.scrollTop > 1;
  return umFokus && (rolltNoch(umFokus) || !detail || !rolltNoch(detail)) ? umFokus : detail;
}

export function menueFokusindex(index: number, anzahl: number, schritt: -1 | 1): number {
  if (anzahl === 0) return -1;
  if (index < 0 || index >= anzahl) return schritt === 1 ? 0 : anzahl - 1;
  return (index + schritt + anzahl) % anzahl;
}

export type MenueeingabeEmpfaenger = (art: Menueeingabe, frisch: boolean, ereignis: KeyboardEvent) => void;

/** Das offene Menü übernimmt seine Tasten vor der Szene. Loslassen muss die Szene weiter erreichen. */
export function bindeMenueeingabe(
  ziel: EventTarget,
  aktionen: (code: string) => readonly string[],
  verarbeite: MenueeingabeEmpfaenger,
  schliesstMitTaste = true,
  istAktiv = () => true,
): () => void {
  const gedrueckt = new Set<string>();
  const runter = (ereignis: Event) => {
    if (!istAktiv()) return;
    const e = ereignis as KeyboardEvent;
    const belegt = aktionen(e.code);
    if (e.altKey || e.ctrlKey || e.metaKey) {
      // Browserkombinationen nicht umdeuten. Spielaktionen trotzdem abfangen.
      if (belegt.length) e.stopImmediatePropagation();
      return;
    }
    const art = menueeingabe(e.code, e.key, e.shiftKey, belegt);
    if (!art || (art === 'schliessen' && !schliesstMitTaste)) return;
    const frisch = !e.repeat && !gedrueckt.has(e.code);
    gedrueckt.add(e.code);
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!padNachrang(e.code)) verarbeite(art, frisch, e);
  };
  const hoch = (e: Event) => { gedrueckt.delete((e as KeyboardEvent).code); };
  const blur = () => gedrueckt.clear();
  const capture = { capture: true };
  ziel.addEventListener('keydown', runter, capture);
  ziel.addEventListener('keyup', hoch, capture);
  ziel.addEventListener('blur', blur);
  return () => {
    ziel.removeEventListener('keydown', runter, capture);
    ziel.removeEventListener('keyup', hoch, capture);
    ziel.removeEventListener('blur', blur);
  };
}

/** In schmalen Dialogen auch den Text oberhalb des ersten Knopfs lesbar halten. */
export function blaettereDialog(code: string, aussen?: HTMLElement): boolean {
  if (!CONTROLLER || (code !== 'Pad:LT' && code !== 'Pad:RT')) return false;
  const dialog = document.activeElement?.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  const feld = aussen ?? dialog;
  if (dialog && feld && feld.scrollHeight > feld.clientHeight) {
    const vorher = feld.scrollTop;
    feld.scrollTop += (code === 'Pad:LT' ? -1 : 1) * menueScrollschritt(feld.clientHeight, true);
    // Ein nach oben oder unten verschwundener Knopf darf nicht unbemerkt aktiv bleiben.
    if (feld.scrollTop !== vorher) {
      dialog.setAttribute('tabindex', '-1');
      dialog.focus({ preventScroll: true });
    }
  }
  return true;
}
