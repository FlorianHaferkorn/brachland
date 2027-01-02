/**
 * BRACHLAND — Heilung einer Region (D240)
 *
 * Story-Bibel v2 §6: Den Regenten besiegen oder mit vollständigem Reinkultursatz
 * unmittelbar reinigen. Nach einem Sieg kann die Region später geheilt werden.
 * D1802 (Vorgabe, `?erloesen=0` = alte Regel): Die drei Proben heilen das Tal, nicht den Regenten. Er wird nur im Kampf erlöst, der Weg ohne
 * Kampf entfällt. Alte Stände mit gereinigtem Regenten bleiben geheilt.
 *
 * Reinigung und spätere Heilung verwenden je eine Einheit aller erforderlichen Komponenten.
 *
 * Reines Modul ohne three.js und React (`tests/heilung.test.ts`).
 */
import { ERLOESEN_AN, bucheErloesung } from './erloesung.js';
import { LOHN_AN } from './regentenlohn.js';

/** Was die Regel vom Spielstand braucht — bewusst klein, wie `Taten`. */
export interface Heilstand {
  regenten: readonly string[];
  geheilt: readonly string[];
  beutel: Readonly<Record<string, number>>;
}

/** Was die Regel vom Regenten braucht. */
export interface Heilziel {
  id: string;
  reinkulturen: readonly string[];
}

type Heilung = { beutel: Record<string, number>; geheilt: string[] };

export type Heillage = 'unbesiegt' | 'unvollstaendig' | 'bereit' | 'geheilt';

/** Welche Komponenten noch fehlen, in der Reihenfolge des Regenten. */
export function fehlende(r: Heilziel, s: Heilstand): string[] {
  return r.reinkulturen.filter(id => {
    const anzahl = s.beutel[id] ?? 0;
    return !Number.isFinite(anzahl) || anzahl < 1;
  });
}

export function heillage(r: Heilziel, s: Heilstand): Heillage {
  if (s.geheilt.includes(r.id)) return 'geheilt';
  if (!s.regenten.includes(r.id)) return 'unbesiegt';
  return fehlende(r, s).length ? 'unvollstaendig' : 'bereit';
}

/**
 * Setzt die Komponenten ein: je eine verbraucht, Regent in `geheilt`. Liefert `null`,
 * wenn die Lage nicht `bereit` ist — dann bleibt alles, wie es war.
 */
export function heile(r: Heilziel, s: Heilstand): Heilung | null {
  if (heillage(r, s) !== 'bereit') return null;
  const beutel = { ...s.beutel };
  for (const id of r.reinkulturen) {
    beutel[id] -= 1;
    if (beutel[id] <= 0) delete beutel[id];
  }
  return { beutel, geheilt: [...s.geheilt, r.id] };
}

/** Felder aus alten Ständen dürfen fehlen. Der Siegschlüssel kennzeichnet weiterhin den Kampfweg. */
export interface Regentenstand extends Partial<Heilstand> {
  besiegt?: readonly string[];
  gereinigt?: readonly string[];
  erloest?: readonly string[];
  ohneGleiter?: readonly string[];
}

export type Regentenlage = Heillage | 'wahl';
export type Regentenhandlung = 'sieg' | 'reinigen' | 'umschreiben' | 'abbruch';
export type Regentenfortschritt = { regenten: string[]; ohneGleiter?: string[] } & ({ besiegt: string[]; gereinigt?: string[]; erloest?: string[] } | Heilung);

const siegschluessel = (id: string) => `regent:${id}`;

/** Gemeinsamer Abschluss für Aufträge, Ort und späteren Talwandel. */
export function regentAbgeschlossen(id: string, stand: Regentenstand): boolean {
  return !!(stand.regenten?.includes(id) || stand.geheilt?.includes(id)
    || stand.besiegt?.includes(siegschluessel(id)));
}

/**
 * Lebt der Regent noch und lässt sich ansprechen? Nur, wer ohne Sieg geheilt wurde (alte Stände). In der Vorgabe (D1802) ist er in jedem Fall tot:
 * Dann liest man am Ort das Protokoll. Der Spielstand bleibt unverändert, ohne Schalter gilt wieder die alte Fassung.
 */
export function regentLebt(id: string, stand: Regentenstand, nurErloesen = ERLOESEN_AN): boolean {
  return !nurErloesen && !!stand.geheilt?.includes(id) && !stand.besiegt?.includes(siegschluessel(id));
}

function heilstandAmRegenten(r: Heilziel, stand: Regentenstand): Heilstand {
  const regenten = stand.regenten ?? [];
  return {
    regenten: !regenten.includes(r.id) && regentAbgeschlossen(r.id, stand) ? [...regenten, r.id] : regenten,
    geheilt: stand.geheilt ?? [],
    beutel: stand.beutel ?? {},
  };
}

/** Vor der Begegnung bedeutet `wahl`, dass neben dem Stellen auch Reinigung möglich ist. */
export function regentenlage(r: Heilziel, stand: Regentenstand, nurErloesen = ERLOESEN_AN): Regentenlage {
  const heilstand = heilstandAmRegenten(r, stand);
  const lage = heillage(r, heilstand);
  return lage === 'unbesiegt' && !nurErloesen && fehlende(r, heilstand).length === 0 ? 'wahl' : lage;
}

/**
 * Eine bestätigte Handlung am Regentenort als Änderung für den Spielstand.
 * `sieg` kommt ausschließlich aus dem erfolgreichen Kampfende. Die Regel
 * prüft die Komponenten bei der Handlung erneut. Abbruch und Wiederholung
 * liefern keine Änderung.
 */
export function regentenfortschritt(
  r: Heilziel, stand: Regentenstand, handlung: Regentenhandlung, nurErloesen = ERLOESEN_AN, lohn = LOHN_AN,
): Regentenfortschritt | null {
  if (handlung === 'abbruch' || (nurErloesen && handlung === 'reinigen')) return null;
  const heilstand = heilstandAmRegenten(r, stand);
  const abgeschlossen = heilstand.regenten.includes(r.id);
  // D1803: Dieser Regent fällt nach der neuen Regel, der Gleiter liegt dann am Quelltopf.
  const ohneGleiter = lohn && !abgeschlossen ? { ohneGleiter: [...stand.ohneGleiter ?? [], r.id] } : undefined;
  if (handlung === 'sieg') {
    if (abgeschlossen) return null;
    // Der Schlüssel in `besiegt` steht für den Weg über den Kampf und bleibt, auch wenn der Kampf eine Erlösung war.
    const besiegt = [...(stand.besiegt ?? []), siegschluessel(r.id)];
    return {
      regenten: [...heilstand.regenten, r.id], besiegt,
      ...(nurErloesen && bucheErloesung({ ...stand, besiegt }, siegschluessel(r.id))),
      ...ohneGleiter,
    };
  }
  if (handlung === 'reinigen' ? abgeschlossen : !abgeschlossen) return null;
  const regenten = abgeschlossen ? [...heilstand.regenten] : [...heilstand.regenten, r.id];
  const heilung = heile(r, { ...heilstand, regenten });
  return heilung ? { regenten, ...heilung, ...ohneGleiter } : null;
}

/**
 * Zustand eines Wildlings aus einem Vorkommen (D241). Vor der Heilung ist ein fester Anteil
 * `befall` befallen — welcher, entscheidet ein Hash der Vorkommen-Id, nicht der Zufall: Dasselbe
 * Tier ist bei jeder Begegnung dasselbe, und ein Neuladen würfelt nichts neu. Nach der Heilung
 * ist jedes Vorkommen rein.
 */
export function wildZustand(vorkommen: string, befall: number, geheilt: boolean): 'rein' | 'befallen' {
  if (geheilt || befall <= 0) return 'rein';
  return idAnteil(vorkommen) < befall ? 'befallen' : 'rein';
}

/** Fester Wert von 0 bis unter 1 aus einer ID. Dasselbe Tier gibt bei jedem Laden denselben Wert. */
export function idAnteil(vorkommen: string): number {
  let h = 2166136261;
  for (let i = 0; i < vorkommen.length; i++) { h ^= vorkommen.charCodeAt(i); h = Math.imul(h, 16777619); }
  // Nachmischen (fmix32): FNV allein streut fortlaufende Ids schief (0,35 statt 0,30 gemessen).
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
