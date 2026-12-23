/**
 * BRACHLAND — Figurenlinien: Zweige, Ausgänge, Zerstören (D572, A-27 (8))
 *
 * `docs/design/BRACHLAND_Quests_v1.md` §5 beschreibt neun Linien mit je zwei bis drei Ausgängen; §2.4 legt fest, dass
 * eine Linie nur durch eine Tat des Spielers oder eine Weltwende verloren geht, und dass Töten sie **endgültig**
 * beendet. Hier steht die Auswertung dazu, als Daten aus `content/figurenlinien/` (Schema `Figurenlinie`):
 *
 * - **Abgeleitet, wo es geht** (wie `spiel/auftraege.ts` und `spiel/wanderfiguren.ts`): Ob ein Zweig gilt, folgt aus
 *   dem Spielstand. Alle Bedingungen wachsen nur in eine Richtung.
 * - **Festgehalten, wo die Reihenfolge zählt:** „Den Flussvater besiegt, *bevor* man im Stadel war“ lässt sich aus
 *   dem Stand später nicht mehr lesen — beide Listen sind dann voll. Ein Zweig mit `endgueltig` (und jeder Zweig der
 *   Art `zerstoert`) wird deshalb im Augenblick, in dem er gilt, in `stand.linien` geschrieben (`entscheideLinien`,
 *   gerufen bei jeder Änderung des Stands in `main.tsx`) und gilt danach weiter, was auch kommt.
 * - **Unmöglich** ist ein Zweig, sobald eine seiner `ohne`-Bedingungen gilt (sie wird nie wieder falsch). Sind alle
 *   Ausgänge einer Linie unmöglich und keiner festgehalten, ist die Linie ebenfalls zerstört — „eine Bedingung wurde
 *   unmöglich“.
 *
 * `pruefeLinien` ist die Prüfung für `npm run validate` (tote Zweige, Verweise, Regel 5), hier, damit ein Test sie
 * ohne den ganzen Inhalt aufrufen kann.
 *
 * Reines Modul ohne three.js und React (`tests/figurenlinien.test.ts`).
 */
import type { Auftrag, Figurenlinie, Linienbedingung, Linienzweig, Stationsbedingung } from '../data/schema.js';
import { gilt as giltStation, type Weltstand } from './wanderfiguren.js';

/** Was die Auswertung vom Spielstand braucht — `Weltstand` plus Aufträge mit `angenommen`. */
export interface Linienwelt extends Weltstand {
  auftraege: Readonly<Record<string, string>>;
}

const zaehle = (ids: readonly string[] = [], kreatur: string) => ids.filter(id => id.startsWith(`${kreatur}:`)).length;

export function giltLinie(b: Linienbedingung, w: Linienwelt): boolean {
  switch (b.art) {
    case 'angenommen': return w.auftraege[b.auftrag] === 'angenommen' || w.auftraege[b.auftrag] === 'abgeholt';
    case 'getoetet':  return zaehle(w.besiegt, b.kreatur) >= b.anzahl;
    case 'gereinigt': return zaehle(w.gereinigt, b.kreatur) >= b.anzahl;
    case 'begegnung': return (w.begegnungen ?? []).some(e => e.art === b.ausgang && e.gegnerId.startsWith(`${b.kreatur}:${b.lager}:`));
    default: return giltStation(b as Stationsbedingung, w);
  }
}

/** Gilt der Zweig jetzt: alle `wenn`, kein `ohne`. */
export const zweigGilt = (z: Linienzweig, w: Linienwelt) => z.wenn.every(b => giltLinie(b, w)) && !(z.ohne ?? []).some(b => giltLinie(b, w));
/** Kann der Zweig nie mehr gelten: eine `ohne`-Bedingung ist eingetreten (sie bleibt es). */
export const zweigUnmoeglich = (z: Linienzweig, w: Linienwelt) => (z.ohne ?? []).some(b => giltLinie(b, w));
const haelt = (z: Linienzweig) => z.art === 'zerstoert' || z.endgueltig === true;

export interface Linienlage {
  /** Der Zweig, der jetzt gilt: der festgehaltene, sonst der erste geltende in der Reihenfolge der Daten. */
  zweig: Linienzweig | null;
  /** Steht im Spielstand fest. */
  festgehalten: boolean;
  /** Durch eine Tat (Zweig `zerstoert`) oder weil kein Ausgang mehr möglich ist. */
  zerstoert: boolean;
  /** Ausgänge, die noch eintreten können (gilt nicht, aber nicht unmöglich). Leer, sobald etwas festgehalten ist. */
  offen: string[];
}

/** Wo eine Linie steht. `fest` ist der Eintrag aus `stand.linien`; eine unbekannte Zweig-ID gilt als nicht gesetzt. */
export function lageDerLinie(l: Figurenlinie, w: Linienwelt, fest?: string): Linienlage {
  const gehalten = fest ? l.zweige.find(z => z.id === fest) : undefined;
  if (gehalten) return { zweig: gehalten, festgehalten: true, zerstoert: gehalten.art === 'zerstoert', offen: [] };
  const jetzt = l.zweige.find(z => zweigGilt(z, w)) ?? null;
  const ausgaenge = l.zweige.filter(z => z.art === 'ausgang');
  const offen = ausgaenge.filter(z => z !== jetzt && !zweigGilt(z, w) && !zweigUnmoeglich(z, w)).map(z => z.id);
  // Ausgänge, die erst Entwurf sind (`fehlt`), können noch eintreten — eine Linie mit solchen ist nie „unmöglich“.
  const keinerMehr = !jetzt && !l.fehlt?.length && ausgaenge.every(z => zweigUnmoeglich(z, w));
  return { zweig: jetzt, festgehalten: false, zerstoert: jetzt?.art === 'zerstoert' || keinerMehr, offen };
}

/**
 * Was ab jetzt festgehalten wird: je Linie ohne Eintrag der **erste** geltende Zweig, der hält (`endgueltig` oder
 * `zerstoert`). Gibt dasselbe Objekt zurück, wenn sich nichts ändert — der Aufrufer schreibt dann nicht.
 */
export function entscheideLinien(linien: readonly Figurenlinie[], w: Linienwelt,
  bisher: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  let neu: Record<string, string> | null = null;
  for (const l of linien) {
    if (bisher[l.id] && l.zweige.some(z => z.id === bisher[l.id])) continue;
    const z = l.zweige.find(x => haelt(x) && zweigGilt(x, w));
    if (z) (neu ??= { ...bisher })[l.id] = z.id;
  }
  return neu ?? bisher;
}

/** Aufträge, die nach festgehaltenen Zweigen niemand mehr anbietet. Angenommene bleiben (der Aufrufer filtert nur offene). */
export function gesperrteAuftraege(linien: readonly Figurenlinie[], fest: Readonly<Record<string, string>>): Set<string> {
  const raus = new Set<string>();
  for (const l of linien) for (const id of l.zweige.find(z => z.id === fest[l.id])?.sperrt ?? []) raus.add(id);
  return raus;
}

/**
 * Fäden für die Enden (Quests v1 §6, A-27 (5)): Eine Fraktion hat in einer Region einen Faden, wenn mindestens eine
 * ihrer Linien dort nicht zerstört ist.
 */
export function faeden(linien: readonly Figurenlinie[], w: Linienwelt, fest: Readonly<Record<string, string>>, region: string) {
  const raus = new Set<'enklave' | 'moenche' | 'erbe'>();
  for (const l of linien) if (l.region === region && l.fraktion !== 'keine' && !lageDerLinie(l, w, fest[l.id]).zerstoert) raus.add(l.fraktion);
  return raus;
}

// ---- Prüfung für `validate` ----------------------------------------------------------------------

/** Was die Prüfung über die übrigen Inhalte wissen muss. */
export interface Linienkontext {
  auftraege: readonly Auftrag[];
  fragmente: ReadonlySet<string>;
  regenten: ReadonlySet<string>;
  wanderfiguren: ReadonlySet<string>;
  /** Kreaturen und Gegnerarten (Menschen). */
  kreaturen: ReadonlySet<string>;
  /** Gegnerarten mit Block `mensch` (geben auf, sind nicht reinigbar). */
  menschen: ReadonlySet<string>;
  /** Wegelager mit ihrer Aufstellung (Kreatur-IDs). */
  lager: ReadonlyMap<string, readonly string[]>;
  /** Gegenstände, die nie hinter einer zerstörbaren Linie liegen dürfen (Komponenten, Werkzeuge). */
  notwendig: ReadonlySet<string>;
}

const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Was aus einer Bedingung sicher folgt (sie eingeschlossen). Nur, was für tote Zweige zählt: ein abgeholter Auftrag
 * war angenommen und sein Ziel erfüllt; Heilen setzt den besiegten Regenten voraus.
 */
export function folgerungen(b: Linienbedingung, auftraege: readonly Auftrag[]): Linienbedingung[] {
  const raus: Linienbedingung[] = [b];
  const dazu = (x: Linienbedingung) => { if (!raus.some(y => gleich(x, y))) { raus.push(x); for (const f of folgerungen(x, auftraege)) if (!raus.some(y => gleich(f, y))) raus.push(f); } };
  if (b.art === 'heile') dazu({ art: 'regent', regent: b.regent });
  if (b.art === 'auftrag') {
    dazu({ art: 'angenommen', auftrag: b.auftrag });
    const a = auftraege.find(x => x.id === b.auftrag);
    if (a?.vorher) dazu({ art: 'auftrag', auftrag: a.vorher });
    const z = a?.ziel;
    if (z?.art === 'finde') dazu({ art: 'finde', fragment: z.fragment });
    if (z?.art === 'regent') dazu({ art: 'regent', regent: z.regent });
    if (z?.art === 'heile') dazu({ art: 'heile', regent: z.regent });
    if (z?.art === 'besiege') dazu({ art: 'getoetet', kreatur: z.kreatur, anzahl: z.anzahl });
    if (z?.art === 'reinige') dazu({ art: 'gereinigt', kreatur: z.kreatur, anzahl: z.anzahl });
  }
  if (b.art === 'angenommen') {
    const a = auftraege.find(x => x.id === b.auftrag);
    if (a?.vorher) dazu({ art: 'auftrag', auftrag: a.vorher });
  }
  return raus;
}

/** Folgt `b` aus der Menge `gegeben` (mit Schwellen: „40 Eingriffe“ folgt aus „50 Eingriffe“)? */
function folgt(b: Linienbedingung, gegeben: readonly Linienbedingung[]): boolean {
  return gegeben.some(g => {
    if (gleich(g, b)) return true;
    if ((g.art === 'getoetet' || g.art === 'gereinigt') && g.art === b.art && g.kreatur === (b as typeof g).kreatur) return g.anzahl >= (b as typeof g).anzahl;
    if (g.art === 'eingriffe' && b.art === 'eingriffe' && gleich(g.gewichte, b.gewichte)) return g.anzahl >= b.anzahl;
    return false;
  });
}

/** Alle Befunde einer Linie. Leer heisst: in Ordnung. */
export function pruefeLinien(linien: readonly Figurenlinie[], k: Linienkontext): string[] {
  const raus: string[] = [];
  const auftragIds = new Set(k.auftraege.map(a => a.id));
  const verweis = (l: Figurenlinie, z: string, b: Linienbedingung) => {
    const m = (was: string) => raus.push(`Linie '${l.id}', Zweig '${z}': ${was}`);
    if ('fragment' in b && !k.fragmente.has(b.fragment)) m(`Fragment '${b.fragment}' gibt es nicht`);
    if ('regent' in b && !k.regenten.has(b.regent)) m(`Regent '${b.regent}' gibt es nicht`);
    if ('auftrag' in b && !auftragIds.has(b.auftrag)) m(`Auftrag '${b.auftrag}' gibt es nicht`);
    if ('kreatur' in b && !k.kreaturen.has(b.kreatur)) m(`Kreatur '${b.kreatur}' gibt es nicht`);
    if (b.art === 'begegnung') {
      const auf = k.lager.get(b.lager);
      if (!auf) m(`Wegelager '${b.lager}' gibt es nicht`);
      else if (!auf.includes(b.kreatur)) m(`'${b.kreatur}' steht nicht im Wegelager '${b.lager}' (${auf.join(', ')})`);
      if (b.ausgang === 'verschont' && !k.menschen.has(b.kreatur)) m(`'verschont' gibt es nur bei Menschen, '${b.kreatur}' ist keiner`);
      if (b.ausgang === 'gereinigt' && k.menschen.has(b.kreatur)) m(`Menschen sind nicht reinigbar (D385)`);
    }
  };
  for (const l of linien) {
    if (l.wanderfigur && !k.wanderfiguren.has(l.wanderfigur)) raus.push(`Linie '${l.id}': Wanderfigur '${l.wanderfigur}' gibt es nicht`);
    for (const a of l.auftraege) if (!auftragIds.has(a)) raus.push(`Linie '${l.id}': Auftrag '${a}' gibt es nicht`);
    for (const f of l.fragmente) if (!k.fragmente.has(f)) raus.push(`Linie '${l.id}': Fragment '${f}' gibt es nicht`);
    l.zweige.forEach((z, i) => {
      for (const b of [...z.wenn, ...(z.ohne ?? [])]) verweis(l, z.id, b);
      // Tot in sich: was `wenn` verlangt, schliesst `ohne` schon ein.
      const sicher = z.wenn.flatMap(b => folgerungen(b, k.auftraege));
      const widerspruch = (z.ohne ?? []).find(o => folgt(o, sicher));
      if (widerspruch) raus.push(`Linie '${l.id}', Zweig '${z.id}' ist tot: verlangt, was er unter 'ohne' ausschliesst (${widerspruch.art})`);
      // Verdeckt: Ein früherer Zweig gilt immer mit — und gewinnt, weil er vorn steht oder hält.
      for (const e of l.zweige.slice(0, i)) {
        const deckt = e.wenn.every(b => folgt(b, sicher)) && (e.ohne ?? []).every(o => (z.ohne ?? []).some(x => gleich(x, o)));
        if (deckt && (haelt(e) || !haelt(z))) raus.push(`Linie '${l.id}', Zweig '${z.id}' ist tot: '${e.id}' gilt immer mit und steht vorn`);
      }
      if (z.sperrt?.length && !haelt(z)) raus.push(`Linie '${l.id}', Zweig '${z.id}': sperrt nur, wenn er hält (endgueltig oder zerstoert)`);
      for (const a of z.sperrt ?? []) {
        const auftrag = k.auftraege.find(x => x.id === a);
        if (!auftrag) { raus.push(`Linie '${l.id}', Zweig '${z.id}': gesperrter Auftrag '${a}' gibt es nicht`); continue; }
        // Regel 5: Was nur dieser Auftrag gibt und notwendig ist, darf nicht hinter der Linie liegen.
        for (const g of Object.keys(auftrag.belohnung)) {
          if (!k.notwendig.has(g)) continue;
          const anders = k.auftraege.some(x => x.id !== a && !(z.sperrt ?? []).includes(x.id) && g in x.belohnung);
          if (!anders) raus.push(`Linie '${l.id}', Zweig '${z.id}': sperrt '${a}', die einzige Quelle von '${g}' (Quests v1 §2.4 Regel 5)`);
        }
      }
    });
  }
  return raus;
}
