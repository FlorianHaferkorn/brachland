/** D1594 · Kontakt in der Bodenebene. Einheiten kg, m, s. Keine Bild- oder Eingabeuhr. */
import roh from '../../content/kampffluss.json';
import { schwerkraft } from '../../content/physik.json';
import { KampfflussDaten } from '../data/schema.js';
import { schwung, waffenkoerper, zielMasse, type Waffenkoerper } from './gewicht.js';
import type { Kaempfer, Linie, Schieber, WaffenArt } from './echtzeit.js';

const werte = KampfflussDaten.parse(roh);
const rad = Math.PI / 180;
const bremsung = werte.reibung * schwerkraft;

export interface Kontakt {
  masse: number;
  tempo: number;
  x: number;
  z: number;
  linie?: Linie;
}

export interface Kampffluss {
  block?: boolean;
  blockTipp?: boolean;
  konter?: number;
  wechsel?: { art: WaffenArt; rest: number; faktor: number };
  kontakt?: Kontakt;
}

/** Am bewegten Kopf gilt m_eff = I/r², v = ωr. Beim geraden Stoß bewegt sich die ganze Waffe. */
export function kontaktAmKopf(w: Waffenkoerper, blick: number, linie?: Linie): Kontakt {
  const drehung = w.bewegung === 'schwung';
  const masse = drehung ? w.traegheit / w.kopfAbstand ** 2 : w.masse;
  const seite = !drehung ? 0 : linie === 'rechts' ? 1 : linie === 'links' ? -1 : 0;
  const winkel = blick + seite * werte.seitlichGrad * rad;
  // Die vertikale Komponente des Oberhiebs geht über die Standfläche in den Boden.
  const waagerecht = drehung && linie === 'oben' ? Math.cos(werte.abwaertsGrad * rad) : 1;
  const tempo = schwung(w).tempo;
  return { masse, tempo: (drehung ? tempo * w.kopfAbstand : tempo) * waagerecht,
    x: -Math.sin(winkel), z: -Math.cos(winkel), linie };
}

/** Vollkommen unelastisch entlang der Kontaktachse. Der Kopf verliert genau J,
 * das Ziel gewinnt J in N·s. Der nächste Kontakt desselben Schwungs erbt nur den Rest. */
export function uebertrageImpuls(kopf: Kontakt, zielKg: number, tempo: { x: number; z: number }): number {
  const relativ = kopf.tempo - (tempo.x * kopf.x + tempo.z * kopf.z);
  const j = Math.max(0, relativ) / (1 / kopf.masse + 1 / zielKg);
  kopf.tempo -= j / kopf.masse;
  tempo.x += kopf.x * j / zielKg;
  tempo.z += kopf.z * j / zielKg;
  return j;
}

export interface Einschlag { x: number; z: number; impuls: number; linie?: Linie }

/** Nur wirkliche Waffen gegen bewegliche Körper mit zugeordnetem Profil. */
export function waffentreffer(a: Kaempfer, z: Kaempfer, zweihand: boolean): Einschlag | undefined {
  const f = a.kampffluss;
  // Wie beim Block kennzeichnet die vorhandene Rolle die Spielerin, auch ohne explizites Ausrüsten.
  if (!f || a.schlag.geraet || (!z.werte.gegnerart && !z.werte.rolle.dauer)) return;
  const art: WaffenArt | undefined = a.werte.rolle.dauer ? a.waffe ?? 'klinge' : werte.gegnerwaffen[a.werte.gegnerart ?? ''];
  if (!art) return;
  if (!f.kontakt) {
    const waffe = a.werkstatt?.[art]?.koerper ?? waffenkoerper(art);
    const folge = a.werte.mensch?.linienFolge;
    const linie = a.schlagLinie ?? a.schlag.linie ?? (folge && folge[(a.schwung - 1) % folge.length]);
    // Der Zweihandhieb der Klinge nutzt die Leistung beider Arme aus D420.
    f.kontakt = kontaktAmKopf(zweihand && !waffe.zweihand ? { ...waffe, zweihand } : waffe, a.blick, linie);
  }
  const kopf = f.kontakt;
  const impuls = uebertrageImpuls(kopf, zielMasse(z.werte.gegnerart ?? 'spielerin'), z.gleiten ??= { x: 0, z: 0 });
  return { x: kopf.x, z: kopf.z, impuls, linie: kopf.linie };
}

/** Coulomb-Reibung F = μmg. Bis zum Stillstand exakt integrieren, nie darüber hinaus.
 * An einer Wand nimmt der Untergrund auch die gesperrte Geschwindigkeitskomponente auf. */
export function gleiteNach(k: Kaempfer, dt: number, schiebe?: Schieber): void {
  const v = k.gleiten!;
  const tempo = Math.hypot(v.x, v.z);
  if (!tempo) { k.gleiten = undefined; return; }
  const t = Math.min(dt, tempo / bremsung);
  const wegJeTempo = t * (1 - bremsung * t / (2 * tempo));
  const x = k.x + v.x * wegJeTempo, z = k.z + v.z * wegJeTempo;
  const [nx, nz] = schiebe ? schiebe(x, z) : [x, z];
  if (t < dt || tempo <= bremsung * t) k.gleiten = undefined;
  else {
    const rest = 1 - bremsung * t / tempo;
    const dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
    const normal = d2 > 0 ? Math.max(0, (v.x * dx + v.z * dz) / d2) : 0;
    v.x = (v.x - dx * normal) * rest;
    v.z = (v.z - dz * normal) * rest;
  }
  k.x = nx; k.z = nz;
}
