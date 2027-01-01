/**
 * BRACHLAND — Übergangsarten und Clipzeit eines Hiebs (D457), rein, ohne three.js.
 *
 * **Die Regel ist die Wahrheit** (`src/kampf/echtzeit.ts`): Vorlauf, Aktiv, Erholung, `KOMBO_AB`. Dieses Modul
 * legt nur fest, **welche Stelle des Clips** zu welchem Augenblick der Regel gezeigt wird und wie lange der
 * Versatz beim Wechsel abklingt. Es ändert keinen Zeitpunkt, an dem etwas trifft oder abgebrochen werden darf.
 *
 * **Ketten ohne Rückkehr in die Hut:** Jeder Clip beginnt und endet in der Grundhaltung seiner Waffe. Folgt ein
 * Hieb auf einen Hieb, wäre der Weg „Nachschwung → Hut → Ausholen“ ein sichtbarer Umweg. Mit Clipmarken
 * (D456, `content/clipmarken.json`) geht es direkt:
 *
 * - `kettenpose` (Clipsekunde in der Erholung): Bis `KOMBO_AB` der Erholung läuft der Clip vom Durchzug genau
 *   bis dorthin — in dem Augenblick, in dem die Regel den nächsten Hieb erlaubt, steht die Figur in der Pose,
 *   aus der er kommt. Wird nicht gekettet, läuft der Rest der Erholung von dort in die Hut.
 * - `einstieg` (Clipsekunde im Ausholen): Ein geketteter Hieb beginnt dort statt bei 0 und überspringt den
 *   Weg aus der Hut; sein Vorlauf (unverändert lang) verteilt sich auf Einstieg → Scheitel.
 *
 * Ohne Marken: Einstieg 0, Erholung gleichmässig bis zum Clipende — die Zuordnung von vor D457, und der
 * Versatz zwischen Nachschwung und Clipanfang klingt per Inertialisierung ab (`inertial.ts`).
 */
import type { Figurlaufzeit } from '../data/schema.js';
import axt from '../../content/waffen/axt.json';

/** Was die Figur gerade zeigt — bestimmt die Dauer des Übergangs. */
export type Bewegungsart = 'stand' | 'gang' | 'hut' | 'hieb' | 'block' | 'rolle' | 'treffer' | 'fall' | 'landung' | 'luft' | 'wende' | 'bremsen';

/**
 * Dauer, über die der Versatz beim Wechsel `von` → `nach` abklingt, aus den Daten. `gleicheArt` meint einen
 * Neustart innerhalb derselben Art (Hieb → Hieb ist die Kette, Rolle → Rolle eine zweite Rolle).
 */
export function uebergangsDauer(von: Bewegungsart, nach: Bewegungsart, u: Figurlaufzeit['uebergang'], rolleneinstieg?: number): number {
  if (nach === 'fall') return u.fall;
  if (nach === 'treffer') return u.treffer;
  // D458: in die Landung so schnell wie in einen Treffer — der Aufprall wartet nicht; heraus wie aus dem Treffer.
  if (nach === 'landung') return u.treffer;
  // D461: in die Luft (Absprung, Fall über eine Kante) und zwischen Abdruck und Flughaltung.
  if (nach === 'luft') return u.luft;
  // D461: Wendeclip im Stand — der Oberkörper klingt aus, die Beine wechseln hart (`laufzeit.ts` `wechsel(…, hart)`).
  if (nach === 'wende') return u.standard;
  // Eigener Einstieg nur beim Ausweichen mit Kimodo. Die Landerolle bleibt unverändert.
  if (nach === 'rolle') return rolleneinstieg ?? u.rolle;
  if (nach === 'block') return u.block;
  if (nach === 'hieb') return von === 'hieb' ? u.kette : u.hutHieb;
  // Ab hier: zurück in Stand, Hut oder Gang.
  if (von === 'hieb') return u.hiebHut;
  if (von === 'rolle') return u.rolleEnde;
  if (von === 'treffer' || von === 'landung') return u.trefferEnde;
  // D461: aus der Luft ohne Landeclip (Absatz unter `landung.merklichAb`).
  if (von === 'luft') return u.luft;
  if (von === 'block') return u.abbruch;
  if (von === 'gang' || nach === 'gang') return u.gang;
  return u.standard;
}

/** Wo im Clip Scheitel und Durchzug liegen (Clipsekunden), seine Länge und — wenn vorhanden — die Kettenmarken. */
export interface Hiebmarken {
  scheitel: number;
  durchzug: number;
  dauer: number;
  /** Clipsekunde, an der ein geketteter Hieb einsteigt (0 ≤ einstieg < scheitel). */
  einstieg?: number;
  /** Clipsekunde der Kettenpose in der Erholung (durchzug < kettenpose < dauer). */
  kettenpose?: number;
  /** D782: Clipsekunde, in der die Waffe beim Gegner ankommt; ohne Angabe der Scheitel. */
  kontakt?: number;
}

export interface Schlagzeiten { vorlauf: number; aktiv: number; erholung: number; clip?: string }

/**
 * Clipsekunde zu einem Augenblick der Regel. `ausKette`: Dieser Hieb folgte unmittelbar auf einen Hieb.
 * `komboAb` ist `KOMBO_AB` aus `echtzeit.ts` (Anteil der Erholung, ab dem der nächste Hieb darf).
 *
 * Ohne Marken und ohne Kette ist das genau die Zuordnung von D168/D171:
 * Vorlauf 0 → Scheitel, Aktiv Scheitel → Durchzug, Erholung Durchzug → Clipende.
 *
 * `spannen` (D957, 0 = aus): In diesem Anteil des Vorlaufs ist die Waffe oben. Dort bleibt sie gespannt stehen und schlägt erst
 * los, wenn der Clip in seinem eigenen Tempo gerade noch zum Augenblick des Schadens ankommt. Beginn und Ende bleiben gleich.
 */
export function hiebClipzeit(
  phase: 'vorlauf' | 'aktiv' | 'erholung', zeit: number, s: Schlagzeiten, m: Hiebmarken, ausKette: boolean, komboAb: number, spannen = 0,
): number {
  const anteil = (dauer: number) => (dauer > 0 ? Math.max(0, Math.min(1, zeit / dauer)) : 1);
  const kp = m.kettenpose !== undefined && m.kettenpose > m.durchzug && m.kettenpose < m.dauer ? m.kettenpose : undefined;
  // D782: Die Regel rechnet den Schaden im ersten Augenblick von `aktiv`. Mit Kontaktmarke steht die Waffe dann beim
  // Gegner, nicht mehr oben im Ausholen; `aktiv` spielt den Durchschwung im selben Tempo weiter. Ohne Marke wie bisher.
  const kontakt = m.kontakt !== undefined && m.kontakt > m.scheitel && m.kontakt <= m.durchzug ? m.kontakt : undefined;
  const treffer = kontakt ?? m.scheitel;
  const durch = kontakt === undefined ? m.durchzug
    : Math.min(kontakt + (m.durchzug - m.scheitel), kontakt + ((kp ?? m.dauer) - kontakt) * 0.75);
  let sek: number;
  if (phase === 'vorlauf') {
    const start = ausKette && m.einstieg !== undefined && m.einstieg > 0 && m.einstieg < m.scheitel ? m.einstieg : 0;
    sek = spannen > 0 ? gespannt(zeit, s.vorlauf, start, m.scheitel, treffer, spannen) : start + (treffer - start) * anteil(s.vorlauf);
  } else if (phase === 'aktiv') {
    sek = treffer + (durch - treffer) * anteil(s.aktiv);
  } else {
    const u = anteil(s.erholung);
    if (kp !== undefined && komboAb > 0 && komboAb < 1) {
      sek = u < komboAb ? durch + (kp - durch) * (u / komboAb)
        : kp + (m.dauer - kp) * ((u - komboAb) / (1 - komboAb));
    } else sek = durch + (m.dauer - durch) * u;
  }
  return Math.min(sek, m.dauer * 0.999);
}

/** D1463 · Normale der Schlagebene im Rahmen der Figur, danach steht die Schneide der Axt. Im Ausholen und Durchzug fest,
 * in der Erholung rollt der Stiel in den Fäusten zur Ebene des nächsten leichten Hiebs. `sek` ist die Clipzeit. */
export function schlagebene(clip: string, sek: number): readonly [number, number, number] | undefined {
  const { leicht, schwer } = axt.kimodo;
  const i = leicht.findIndex(h => h.clip === clip), h = i < 0 ? (schwer.clip === clip ? schwer : undefined) : leicht[i];
  if (!h) return undefined;
  const a = h.quer as [number, number, number], b = i < 0 ? a : leicht[(i + 1) % leicht.length]!.quer as [number, number, number];
  const t = Math.max(0, Math.min(1, (sek * 120 - h.vorlauf - h.aktiv) / h.erholung)), u = t * t * (3 - 2 * t);
  const winkel = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  if (u === 0 || winkel < 1e-4) return a;
  const s = Math.sin(winkel), p = Math.sin((1 - u) * winkel) / s, q = Math.sin(u * winkel) / s;
  return [p * a[0] + q * b[0], p * a[1] + q * b[1], p * a[2] + q * b[2]];
}

/** D1463 · Schreitet die Aufnahme dieses Schlags? Dann führt sie die Füße, die Standsperre bleibt aus. */
export const schreitet = (clip: string): boolean => [...axt.kimodo.leicht, axt.kimodo.schwer].some(h => h.clip === clip && h.schritt > 0);

/** D1463 · Je Fuß der Ort des Ballens zur Figur bei Beginn des Schlags (hält ab dem ersten Bild), `true` (hält, wo er
 * gerade steht), der Anteil des Schritts von 0 bis 1 oder null (frei). */
export type Fussorte = readonly [Fussort, Fussort];
type Fussort = readonly [number, number] | number | true | null;
type Paar = readonly [number, number] | null;
const STAENDE = new Map([...axt.kimodo.leicht, axt.kimodo.schwer].map(h => [h.clip, h as unknown as { fest?: readonly [Paar, Paar]; steht?: readonly [Paar, Paar]; hebt?: readonly [Paar, Paar] }]));
export function standfuesse(clip: string, zeit: number): Fussorte | undefined {
  const h = STAENDE.get(clip);
  if (!h?.fest && !h?.steht && !h?.hebt) return undefined;
  const j = zeit * 120;
  const am = (i: 0 | 1): Fussort => {
    const steht = h.steht?.[i], hebt = h.hebt?.[i];
    if (h.fest?.[i]) return h.fest[i];
    if (steht && j >= steht[0] && j <= steht[1]) return true;
    return hebt && j > hebt[0] && j < hebt[1] ? (j - hebt[0]) / (hebt[1] - hebt[0]) : null;
  };
  return [am(0), am(1)];
}

/** Rest des Ausholens, der noch während des Haltens geschieht: Die Waffe steht nicht still, sie zieht weiter an. */
const NACHZIEHEN = 0.08;
/** Ab wann (s) die Waffe oben steht und wann sie losschlägt. Ohne Kontaktmarke fallen Losschlagen und Schaden zusammen. */
export function spannZeiten(vorlauf: number, scheitel: number, treffer: number, spannen: number): { steht: number; los: number } {
  const los = Math.max(vorlauf * 0.5, vorlauf - (treffer - scheitel));
  return { steht: Math.min(vorlauf * spannen, los), los };
}
function gespannt(zeit: number, vorlauf: number, start: number, scheitel: number, treffer: number, spannen: number): number {
  const { steht, los } = spannZeiten(vorlauf, scheitel, treffer, spannen), oben = start + (scheitel - start) * (1 - NACHZIEHEN);
  if (zeit >= vorlauf) return treffer;
  if (zeit >= los) return scheitel + (treffer - scheitel) * (zeit - los) / Math.max(1e-6, vorlauf - los);
  if (zeit >= steht) return oben + (scheitel - oben) * (zeit - steht) / Math.max(1e-6, los - steht);
  const u = Math.max(0, zeit) / steht;
  return start + (oben - start) * u * (2 - u);
}

/**
 * D784 (A-55 Frage 1, nach der Empfehlung gebaut, Frage an Flo offen): Welchen Clip die Spielfigur beim Treffer spielt.
 * `Kampf_Rueckstoss` senkt das Becken nach 0,3 s fast auf den Boden (D458) — das gehört zum Haltungsbruch
 * (`betaeubt`); jeder andere Treffer spielt den kurzen `HitRecieve`, wie die Gegner.
 */
export const trefferClipName = (phase: string): 'Kampf_Rueckstoss' | 'HitRecieve' => (phase === 'betaeubt' ? 'Kampf_Rueckstoss' : 'HitRecieve');

/**
 * D787: Zeichenzeit eines Tierangriffs. Die Regel setzt den Schaden im ersten Augenblick von `aktiv`
 * (`echtzeit.ts`); der gezeichnete Satz begann erst dort und war am Ende von `aktiv` vorn — das Tier traf, während
 * es noch zurückgelehnt stand. Der Satz läuft jetzt in seiner alten Dauer **vor** diesem Augenblick (höchstens im
 * halben Vorlauf), das Ausholen davor entsprechend schneller. Nur Darstellung; Bogen und Glühen folgen der Regel.
 */
export function satzZeit<P extends string>(phase: P, zeit: number, s: { vorlauf: number; aktiv: number }): { phase: P | 'vorlauf' | 'aktiv'; zeit: number } {
  if (phase === 'aktiv') return { phase: 'aktiv', zeit: s.aktiv };
  if (phase !== 'vorlauf') return { phase, zeit };
  const satz = Math.min(s.aktiv, s.vorlauf / 2), rest = zeit - (s.vorlauf - satz);
  return rest < 0 ? { phase: 'vorlauf', zeit: zeit * s.vorlauf / (s.vorlauf - satz) } : { phase: 'aktiv', zeit: (rest / satz) * s.aktiv };
}
