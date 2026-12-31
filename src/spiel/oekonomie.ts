/**
 * BRACHLAND — Aufwertungs-Ökonomie (D393): zwei Achsen, eine Rechnung
 *
 * **Stahl** wächst aus dem, was Getötete hinterlassen (D379), **Marke** aus dem, was man reinigt.
 * Alle Zahlen stehen in `content/oekonomie.json`; hier steht nur, wie gerechnet wird. Das Spiel
 * liest das Modul noch nicht — die Schmiede läuft weiter nach D177 (`schmiede.ts`). Gebraucht wird
 * es von `tools/oekonomiesim.ts` (Überschlagsrechnung) und `tests/oekonomie.test.ts`.
 *
 * Rein, ohne three.js und React.
 */
import type { Gegenstand, Oekonomie } from '../data/schema.js';

type Vorrat = Readonly<Record<string, number>>;

export function reicht(preis: Vorrat, vorrat: Vorrat, mal = 1): boolean {
  return Object.entries(preis).every(([g, n]) => (vorrat[g] ?? 0) >= n * mal);
}

export function ziehe(preis: Vorrat, vorrat: Vorrat, mal = 1): Record<string, number> {
  const neu: Record<string, number> = { ...vorrat };
  for (const [g, n] of Object.entries(preis)) neu[g] = (neu[g] ?? 0) - n * mal;
  return neu;
}

// ------------------------------------------------------------------ Achse Marke

/** Markenstufe aus der Läuterung: Zahl der erreichten Schwellen. */
export function markenStufe(laeuterung: number, o: Oekonomie): number {
  return o.marke.schwellen.filter(s => laeuterung >= s).length;
}

/** Fassung der Marke: Grundwert und Regenten aus `content/reinigen.json`, Stufen von hier. */
export function fassung(laeuterung: number, regenten: number, grund: { start: number; jeRegent: number }, o: Oekonomie): number {
  return grund.start + grund.jeRegent * regenten + markenStufe(laeuterung, o) * o.marke.fassungJeStufe;
}

/**
 * Ein Revier ist ruhig, wenn die Eingriffe überwiegend Reinigungen waren (`ruhigAb`) **und** ein
 * Mindestanteil seiner Tiere gereinigt ist (`ruhigMindestens`). Zwei Bedingungen, weil eine allein
 * nicht trägt: „60 % aller Tiere“ (Reinigen v1 §4, A6 wörtlich) ist mit Fassung 4 zwischen zwei Rasten
 * unerreichbar, und „60 % der Eingriffe“ allein befriedet ein Revier mit einem einzigen Griff.
 * Ein leergetötetes Revier ist nur still.
 */
export function revierRuhig(gereinigt: number, getoetet: number, tiere: number, o: Oekonomie): boolean {
  const eingriffe = gereinigt + getoetet;
  return eingriffe > 0 && tiere > 0
    && gereinigt / eingriffe >= o.marke.ruhigAb - 1e-9
    && gereinigt / tiere >= o.marke.ruhigMindestens - 1e-9;
}

// ------------------------------------------------------------------ Achse Stahl

/**
 * Wie weit kommen die Waffen mit diesem Vorrat? Eine nach der anderen, die erste zuerst bis zum
 * Ende — so schmiedet, wer eine Hauptwaffe führt. Vorschlagsstufen (`vorschlag`) zählen nur auf Wunsch.
 * `spanJeFederstahl`: Preis des Tauschs bei der Schmiedin, ohne Angabe wird nicht getauscht.
 */
export function schmiedeAus(vorrat: Vorrat, o: Oekonomie, waffen = 3, mitVorschlag = false, spanJeFederstahl = 0): { stufen: number[]; rest: Record<string, number> } {
  const leiter = o.schmiede.filter(s => mitVorschlag || !s.vorschlag).sort((a, b) => a.stufe - b.stufe);
  let rest: Record<string, number> = { ...vorrat };
  const stufen: number[] = [];
  for (let w = 0; w < waffen; w++) {
    let stufe = 0;
    for (const s of leiter) {
      // Die Schmiedin gibt Federstahl für Chitinspan (`tausch`), aber nur so viel, wie zu dieser Stufe fehlt.
      const fehlt = spanJeFederstahl ? Math.max(0, (s.preis.federstahl ?? 0) - (rest.federstahl ?? 0)) : 0;
      const getauscht = fehlt ? { ...rest, federstahl: (rest.federstahl ?? 0) + fehlt, chitinspan: (rest.chitinspan ?? 0) - fehlt * spanJeFederstahl } : rest;
      if (!reicht(s.preis, getauscht)) break;
      rest = getauscht;
      rest = ziehe(s.preis, rest); stufe = s.stufe;
    }
    stufen.push(stufe);
  }
  return { stufen, rest };
}

// ------------------------------------------------------------------ Flasche

/** Schlucke und Stärke der Sudflasche aus dem, was man der Magd gebracht hat. */
export function flasche(vorrat: Vorrat, o: Oekonomie): { schlucke: number; staerke: number; rest: Record<string, number> } {
  const f = o.flasche;
  let rest: Record<string, number> = { ...vorrat };
  let schlucke = f.schlucke.start;
  while (schlucke < f.schlucke.max && reicht(f.schlucke.preis, rest)) { rest = ziehe(f.schlucke.preis, rest); schlucke++; }
  let stufe = 0;
  while (stufe < f.staerke.stufen && reicht(f.staerke.preis, rest)) { rest = ziehe(f.staerke.preis, rest); stufe++; }
  return { schlucke, staerke: Math.round((f.staerke.start + stufe * f.staerke.jeStufe) * 100) / 100, rest };
}

// ------------------------------------------------------------------ Tod

/**
 * Was beim Tod am Ort bleibt (das Bündel) und was man behält. Verloren geht nur loses Material
 * (`liegtBeiTod`); Werkzeug, Wissen, Marke und Vorräte bleiben am Körper. Unbekannte IDs bleiben
 * im Beutel — wie überall (`content/gegenstaende/_INDEX.md`, Rollback).
 */
export function todesverlust(beutel: Vorrat, gegenstaende: readonly Pick<Gegenstand, 'id' | 'liegtBeiTod'>[]): { behalten: Record<string, number>; buendel: Record<string, number> } {
  const lose = new Set(gegenstaende.filter(g => g.liegtBeiTod).map(g => g.id));
  const behalten: Record<string, number> = {}, buendel: Record<string, number> = {};
  for (const [g, n] of Object.entries(beutel)) if (n > 0) (lose.has(g) ? buendel : behalten)[g] = n;
  return { behalten, buendel };
}

// ------------------------------------------------------------------ Überschlag je Region

/** Eine Spielweise über ein Kapitel. Anteile 0…1; was übrig bleibt, wird umgangen. */
export interface Spielweise {
  name: string;
  /** Anteil der Begegnungen, die gekämpft werden (der Rest wird umgangen). */
  kaempft: number;
  /** Reinigt, solange Ladung da ist: 0 = nie, 1 = jedes Tier, dazwischen höchstens dieser Anteil. */
  reinigtBisAnteil: number;
  /** Tötet, was nicht gereinigt wird? Der Heiler lässt es stehen. */
  toetetRest: boolean;
  /** Wie viele der Verhärteten getötet werden; die übrigen werden gereinigt, soweit Reinkulturen reichen. */
  verhaerteteToeten: number;
  regent: 'toeten' | 'heilen';
  /** Getötete Menschen (D385: töten, vertreiben oder verschonen). */
  menschenToeten: number;
  /** Anteil des einmalig in der Welt Liegenden, den diese Spielweise findet. */
  findet: number;
  /** D400: abgeschlossene Figurenlinien — wem man traut, schliesst ab; wer Figuren tötet, verliert die Linie (D399). */
  linien: number;
  /**
   * D405: Anteil der Markenladungen, der ins Wirken geht statt ins Reinigen (0…1). Seit D410 nur noch
   * Lesen und Rufen — die Kontroll-Wirken sind Geräte geworden und kosten Betriebsstoff, keine Ladungen.
   */
  wirken: number;
  /**
   * D416: Anteil der Reviere, in denen diese Spielweise **nie** eingreift (sie geht hindurch und umgeht alles). Ihre
   * Kämpfe ballen sich dann in den übrigen. Nur `bilanzMitRevieren` liest es; ohne Angabe 0.
   */
  meidet?: number;
}

export interface Bilanz {
  name: string;
  getoetet: number; gereinigt: number; umgangen: number;
  verhaerteteGetoetet: number; verhaerteteGereinigt: number;
  /** D1802: Erlöste Tiere und Verhärtete, nur mit `nurErloesen`. */
  erloest: number;
  ruhigeReviere: number;
  vorrat: Record<string, number>;
  waffen: number[];
  laeuterung: number; markenStufe: number; fassung: number;
  schlucke: number; staerke: number;
  reinkulturenUebrig: number;
  anteilGereinigt: number;
  // --- D400: Fortschritt der Spielfigur
  /** Alle Eingriffe, getötet wie gereinigt — das zählt der Mönch. */
  eingriffe: number;
  leereReviere: number;
  /** Verhärtete, die in leergetötete Reviere nachgewandert sind (Verhärtung). */
  nachgewandert: number;
  mark: number; abwurf: number;
  lebenPlus: number; ausdauerPlus: number;
  einsicht: number;
  linien: number;
  /** D405: Ladungen, die über das Kapitel ins Wirken gingen. */
  wirkenLadungen: number;
  /** D403: Hat das Material für einen Umbau der Hauptwaffe (anderer Kopf, anderer Schaft) gereicht? */
  umbau: boolean;
}

/** D404/D405: Stand beim Zähler der Mönche — Getötete und Gereinigte mit den Gewichten der Station, Erlöste mit ihrem (D1802). */
export function zaehlerStand(b: Pick<Bilanz, 'getoetet' | 'gereinigt' | 'verhaerteteGetoetet' | 'verhaerteteGereinigt'> & Partial<Pick<Bilanz, 'erloest'>>,
  gewichte: { getoetet: number; gereinigt: number; erloest?: number }): number {
  return (b.getoetet + b.verhaerteteGetoetet) * gewichte.getoetet + (b.gereinigt + b.verhaerteteGereinigt) * gewichte.gereinigt
    + (b.erloest ?? 0) * (gewichte.erloest ?? 0);
}

/**
 * Dauerhafte Sude aus dem Vorrat (D400). Jeder Sud braucht seine Bruchstücke und **ein** Bossteil;
 * zuerst wird gebraut, was die wenigsten Bossteile annimmt, damit kein Abwurf an einen Sud geht,
 * den auch Mark getragen hätte.
 */
export function braue(vorrat: Vorrat, o: Oekonomie): { plus: Record<'leben' | 'ausdauer', number>; anzahl: Record<string, number>; rest: Record<string, number> } {
  let rest: Record<string, number> = { ...vorrat };
  const plus = { leben: 0, ausdauer: 0 };
  const anzahl: Record<string, number> = {};
  const reihenfolge = [...o.brauen.dauersude].sort((x, y) => x.bossteile.length - y.bossteile.length);
  for (const sud of reihenfolge) {
    anzahl[sud.id] = 0;
    // Mark vor Abwurf: das Stück nehmen, das sonst am wenigsten taugt.
    const teile = [...sud.bossteile].sort((x, y) => Number(x === o.brauen.bossteil.gereinigt) - Number(y === o.brauen.bossteil.gereinigt));
    while (anzahl[sud.id] < sud.hoechstens && reicht(sud.preis, rest)) {
      const teil = teile.find(t => (rest[t] ?? 0) > 0);
      if (!teil) break;
      rest = ziehe(sud.preis, rest); rest[teil] -= 1;
      anzahl[sud.id]++; plus[sud.wert] += sud.plus;
    }
  }
  return { plus, anzahl, rest };
}

/**
 * Überschlagsrechnung einer Spielweise über eine Region — Erwartungswerte, kein Würfeln.
 *
 * Ablauf wie Reinigen v1 §4: Zwischen zwei Rasten liegen gleich viele Begegnungen; an jeder Rast
 * füllt sich die Marke auf ihre Fassung. Reinigen kostet eine Ladung (Verhärtete drei und eine
 * Reinkultur, `reinigen.json`). Ein ruhiges Revier gibt einmalig seine Gabe, und im Abschnitt danach
 * lädt die Marke unterwegs noch einmal um den Anteil `ruhigeRast` (Rast ohne Zuflucht, A6).
 */
export function bilanz(w: Spielweise, region: string, o: Oekonomie,
  marke: { start: number; jeRegent: number; ladung: number; ladungVerhaertet: number }): Bilanz {
  const r = o.regionen[region];
  if (!r) throw new Error(`Region '${region}' fehlt in oekonomie.json`);
  const a = r.annahmen;
  const fund = (g: string) => Math.floor((r.einmalig[g] ?? 0) * w.findet + 1e-9);
  const vorrat: Record<string, number> = {};
  const plus = (g: string, n: number) => { if (n) vorrat[g] = (vorrat[g] ?? 0) + n; };
  for (const g of Object.keys(r.einmalig)) plus(g, fund(g));

  let laeuterung = (vorrat.eichsiegel ?? 0) * 5;
  delete vorrat.eichsiegel;
  let getoetet = 0, gereinigt = 0, umgangen = 0, ruhig = 0;
  let verhGetoetet = 0, verhGereinigt = 0;
  // Abschnitte von Rast zu Rast, jeder mit gleich vielen Begegnungen; Reviere der Reihe nach.
  const tiereJeAbschnitt = a.tiere / a.rasten;
  const revierVon = (abschnitt: number) => Math.min(a.reviere - 1, Math.floor(abschnitt * a.reviere / a.rasten));
  // Verhärtete stehen verteilt, einer je so vielen Abschnitten.
  const verhAlle = a.verhaertete > 0 ? Math.floor(a.rasten / a.verhaertete) : 0;
  let verhOffen = a.verhaertete, zuToeten = Math.min(w.verhaerteteToeten, a.verhaertete);
  let rG = 0, rT = 0, rB = 0, letztesRuhig = false, leer = 0, wirkenLadungen = 0;
  const schliesseRevier = () => {
    letztesRuhig = revierRuhig(rG, rT, rB, o);
    if (rB > 0 && rT / rB >= o.toeten.leerAb - 1e-9) leer++;
    if (letztesRuhig) { ruhig++; for (const [g, n] of Object.entries(o.marke.ruhigesRevier)) plus(g, n); }
    rG = 0; rT = 0; rB = 0;
  };
  for (let s = 0; s < a.rasten; s++) {
    if (s > 0 && revierVon(s) !== revierVon(s - 1)) schliesseRevier();
    // Volle Marke an der Rast; liegt ein ruhiges Revier im Rücken, dort noch einmal anteilig (Rast ohne Zuflucht).
    let ladung = fassung(laeuterung, 0, marke, o) * (letztesRuhig ? 1 + o.marke.ruhigeRast : 1);
    // D405: Wer wirkt, hat diese Ladungen nicht mehr zum Reinigen.
    wirkenLadungen += ladung * w.wirken; ladung *= 1 - w.wirken;
    if (verhOffen > 0 && verhAlle > 0 && s % verhAlle === verhAlle - 1) {
      verhOffen--; rB += 1;
      const kulturen = (vorrat.reinkultur ?? 0) + Math.floor((vorrat.reinprobe ?? 0) / 2);
      const toete = () => { verhGetoetet++; rT += 1; plus(o.beute.verhaerteter.gegenstand, o.beute.verhaerteter.menge); };
      if (zuToeten > 0) { zuToeten--; toete(); }
      else if (w.reinigtBisAnteil > 0 && kulturen > 0 && ladung >= marke.ladungVerhaertet) {
        if ((vorrat.reinkultur ?? 0) > 0) vorrat.reinkultur--; else vorrat.reinprobe -= 2;
        ladung -= marke.ladungVerhaertet; verhGereinigt++; laeuterung += o.marke.laeuterung.verhaerteter; rG += 1;
      } else if (w.toetetRest) toete();
      // sonst: umgangen, er steht noch
    }
    const gekaempft = tiereJeAbschnitt * w.kaempft;
    const rein = Math.min(gekaempft * w.reinigtBisAnteil, ladung / marke.ladung);
    const tot = w.toetetRest ? gekaempft - rein : 0;
    gereinigt += rein; getoetet += tot; umgangen += tiereJeAbschnitt - rein - tot;
    rG += rein; rT += tot; rB += tiereJeAbschnitt;
    laeuterung += rein * o.marke.laeuterung.tier;
  }
  schliesseRevier();
  return abschluss(w, o, { vorrat, plus, laeuterung, getoetet, gereinigt, umgangen, ruhig, verhGetoetet, verhGereinigt,
    leer, wirkenLadungen, menschen: a.menschen }, marke);
}

/** Zwischenstand einer Überschlagsrechnung, bevor Verhärtung, Beute, Flasche, Sude und Schmiede folgen. */
interface Zwischenstand {
  vorrat: Record<string, number>; plus: (g: string, n: number) => void;
  laeuterung: number; getoetet: number; gereinigt: number; umgangen: number; ruhig: number;
  verhGetoetet: number; verhGereinigt: number; leer: number; wirkenLadungen: number; menschen: number;
  /** Leergetötet, solange noch Befall nachwanderte (D1804). Fehlt es, gilt `leer`. */
  leerVorSieg?: number;
  erloest?: number; nachgewachsen?: number; optionen?: Bilanzoptionen;
}

/** Gemeinsamer Schluss von `bilanz` und `bilanzMitRevieren` (D416): ab der Verhärtung gleich gerechnet. */
function abschluss(w: Spielweise, o: Oekonomie, st: Zwischenstand,
  marke: { start: number; jeRegent: number; ladung: number; ladungVerhaertet: number }): Bilanz {
  const { vorrat, plus, getoetet, gereinigt, umgangen, ruhig, leer, wirkenLadungen, erloest = 0, nachgewachsen = 0, optionen = {} } = st;
  const nurErloesen = optionen.nurErloesen, waechst = (art: keyof typeof o.marke.laeuterung) => !nurErloesen || nurErloesen.laeuterung.includes(art);
  let { laeuterung, verhGetoetet, verhGereinigt } = st;
  // D400, Verhärtung: In leergetötete Reviere wandert Befall nach und bringt neue Verhärtete mit.
  const nachgewandert = Math.floor((st.leerVorSieg ?? leer) * o.toeten.verhaertungJeLeeremRevier + 1e-9);
  for (let i = 0; i < nachgewandert; i++) {
    const kulturen = (vorrat.reinkultur ?? 0) + Math.floor((vorrat.reinprobe ?? 0) / 2);
    if (w.verhaerteteToeten < 99 && w.reinigtBisAnteil > 0 && kulturen > 0) {
      if ((vorrat.reinkultur ?? 0) > 0) vorrat.reinkultur--; else vorrat.reinprobe -= 2;
      verhGereinigt++; if (waechst('verhaerteter')) laeuterung += o.marke.laeuterung.verhaerteter;
    } else if (w.toetetRest) { verhGetoetet++; plus(o.beute.verhaerteter.gegenstand, o.beute.verhaerteter.menge); }
  }
  const bossGetoetet = verhGetoetet + (w.regent === 'toeten' ? 1 : 0);
  const bossGereinigt = verhGereinigt + (w.regent === 'heilen' ? 1 : 0);
  plus(o.brauen.bossteil.getoetet, bossGetoetet);
  plus(o.brauen.bossteil.gereinigt, bossGereinigt);
  // Einsicht: was in der Welt liegt (schon im Vorrat), die Linien, der Regent — nie ein Kampf.
  const regentEinsicht = o.erfahrung.jeRegent;
  const linien = Math.min(w.linien, o.erfahrung.linien);
  const einsicht = (vorrat.einsicht ?? 0) + linien * o.erfahrung.jeLinie + regentEinsicht;
  delete vorrat.einsicht;
  plus(o.beute.tier.gegenstand, Math.round((getoetet + (w.toetetRest ? nachgewachsen : 0)) * o.beute.tier.chance));
  plus(o.beute.mensch.gegenstand, Math.min(w.menschenToeten, st.menschen) * o.beute.mensch.menge);
  if (w.regent === 'toeten') plus(o.beute.regent.gegenstand, o.beute.regent.menge);
  // D1802: Jeder Sieg über einen Regenten ist eine Erlösung, auch der des Schlächters.
  if (nurErloesen ? waechst('regent') : w.regent !== 'toeten') laeuterung += o.marke.laeuterung.regent;

  const sud = flasche(vorrat, o);
  const gebraut = braue(sud.rest, o);
  // D403: erst die eigene Form (ein Umbau), dann die Güte.
  const umbauPreis = o.baukasten?.umbau;
  const umbau = !!umbauPreis && reicht(umbauPreis, gebraut.rest);
  const geschmiedet = schmiedeAus(umbau ? ziehe(umbauPreis!, gebraut.rest) : gebraut.rest, o, 3, false, optionen.spanJeFederstahl);
  // Erlöste stehen eigens (`zaehltAls: eigen`), der Zähler der Mönche wiegt sie in `zaehlerStand`.
  // Die Verhärteten geben dem Sud trotzdem ihr Teil.
  const verhGerettet = nurErloesen ? 0 : verhGereinigt;
  const eingriffe = getoetet + gereinigt + verhGetoetet + verhGerettet;
  const rund = (x: number) => Math.round(x);
  return {
    name: w.name,
    getoetet: rund(getoetet), gereinigt: rund(gereinigt), umgangen: rund(umgangen),
    verhaerteteGetoetet: verhGetoetet, verhaerteteGereinigt: verhGerettet, // Erst die Summe runden, sonst fehlt beim Zähler ein Tier.
    erloest: rund(gereinigt + erloest) - rund(gereinigt) + verhGereinigt - verhGerettet,
    ruhigeReviere: ruhig,
    vorrat: Object.fromEntries(Object.entries(vorrat).map(([g, n]) => [g, rund(n)])),
    waffen: geschmiedet.stufen,
    laeuterung: rund(laeuterung), markenStufe: markenStufe(laeuterung, o),
    fassung: fassung(laeuterung, 1, marke, o),
    schlucke: sud.schlucke, staerke: sud.staerke,
    reinkulturenUebrig: (geschmiedet.rest.reinkultur ?? 0) + Math.floor((geschmiedet.rest.reinprobe ?? 0) / 2),
    anteilGereinigt: eingriffe > 0 ? (gereinigt + verhGerettet) / eingriffe : 0,
    eingriffe: rund(eingriffe), leereReviere: leer, nachgewandert,
    mark: bossGetoetet, abwurf: bossGereinigt,
    lebenPlus: gebraut.plus.leben, ausdauerPlus: gebraut.plus.ausdauer,
    einsicht: rund(einsicht), linien, umbau, wirkenLadungen: rund(wirkenLadungen),
  };
}

// ------------------------------------------------------------------ D416: mit den echten Revieren

/** Ein Revier, wie die Überschlagsrechnung es braucht — in der Reihenfolge, in der man es betritt. */
export interface SimRevier {
  id: string;
  /** Erwartete Tiere aus dem Vorkommen (`content/reviere/`). */
  bestand: number;
  /** Verhärtete, die dort stehen (Annahme der Rechnung). */
  verhaertete: number;
}

/** Was `bilanzMitRevieren` zusätzlich weiss. */
export interface RevierBilanz extends Bilanz {
  reviere: number;
  unberuehrt: number;
  /** Tiere, die bis zum Ende des Kapitels in leere oder angetastete Reviere nachgewachsen wären (D393/D399). */
  nachgewachsen: number;
  /** Je Revier: getötet / gereinigt / begegnet, gerundet. */
  je: { id: string; getoetet: number; gereinigt: number; begegnet: number; ruhig: boolean; leer: boolean }[];
}

/** Was `bilanzMitRevieren` anders rechnen soll. Ohne Angabe wie das Spiel ohne Schalter. */
export interface Bilanzoptionen {
  /** D1804: Mit dem Sieg nach so vielen Rasten endet neuer Befall. Ohne Angabe wandert er bis zum Ende des Kapitels nach. */
  siegNachRasten?: number;
  /** D1802: Anteil der Tiere, die nur zu erlösen sind (Verhärtete und Regent immer), an welchen die Marke wächst, und ob sie für die Mönche Eingriffe sind. */
  nurErloesen?: { anteil: number; laeuterung: readonly (keyof Oekonomie['marke']['laeuterung'])[]; eingriff: boolean };
  /** So viele Chitinspan nimmt die Schmiedin für einen Federstahl. Ohne Angabe wird nicht getauscht. */
  spanJeFederstahl?: number;
}

/**
 * Überschlagsrechnung wie `bilanz`, aber über die **echten Reviere** (D416) statt über `annahmen.reviere` gleich
 * grosse. Die Begegnungen (`annahmen.tiere`) verteilen sich nach dem Bestand der Reviere; man betritt sie in der
 * übergebenen Reihenfolge, Rasten liegen wie bisher alle `tiere / rasten` Begegnungen. Ruhig und leer nach
 * `regeln` (`reviere.bezug`: Bestand oder Begegnete). Die Rast im ruhigen Revier gibt `ruhigeRast` der Fassung dazu,
 * wenn das Revier, in dem man rastet, oder das zuletzt verlassene ruhig ist.
 *
 * Nachgewachsene Tiere geben denen, die töten, Chitinspan wie alle anderen (D1804). Gerechnet ist, dass sie jedes davon
 * töten; für das Reinigen fehlt ihnen die Ladung. Bei den Getöteten und beim Zähler stehen sie nicht.
 */
export function bilanzMitRevieren(w: Spielweise, region: string, o: Oekonomie,
  marke: { start: number; jeRegent: number; ladung: number; ladungVerhaertet: number },
  reviere: readonly SimRevier[],
  regeln: { ruhigAb: number; ruhigMindestens: number; ruhigeRast: number; leerAb: number; bezug: 'bestand' | 'begegnet';
    mindestBestand: number; nachwachsen: { abRasten: number; anteil: number; jeRast: number } },
  optionen: Bilanzoptionen = {}): RevierBilanz {
  const { siegNachRasten = Infinity, nurErloesen } = optionen;
  // Von den Gereinigten rettet die Marke nur diesen Anteil, der Rest ist erlöst und zählt je nach Regel zur Läuterung.
  const rettet = 1 - (nurErloesen?.anteil ?? 0), waechst = (art: keyof typeof o.marke.laeuterung) => !nurErloesen || nurErloesen.laeuterung.includes(art);
  const r = o.regionen[region];
  if (!r) throw new Error(`Region '${region}' fehlt in oekonomie.json`);
  const a = r.annahmen;
  const fund = (g: string) => Math.floor((r.einmalig[g] ?? 0) * w.findet + 1e-9);
  const vorrat: Record<string, number> = {};
  const plus = (g: string, n: number) => { if (n) vorrat[g] = (vorrat[g] ?? 0) + n; };
  for (const g of Object.keys(r.einmalig)) plus(g, fund(g));
  let laeuterung = (vorrat.eichsiegel ?? 0) * 5;
  delete vorrat.eichsiegel;

  const summeBestand = reviere.reduce((n, x) => n + x.bestand, 0);
  const anteilBegegnet = a.tiere / summeBestand;
  // Wer meidet, greift in den äussersten Revieren der Reihenfolge nie ein (aufgerundet: bei 13 Revieren und 0,5 sind
  // es 7) und kämpft in den übrigen so viel dichter, dass sein Anteil an allen Begegnungen gleich bleibt.
  const meidet = w.meidet ?? 0;
  const gemiedenAb = reviere.length - Math.ceil(reviere.length * meidet - 1e-9);
  const gemieden = (i: number) => meidet > 0 && i >= gemiedenAb;
  const bestandOffen = reviere.reduce((n, x, i) => n + (gemieden(i) ? 0 : x.bestand), 0);
  const kaempftIn = (i: number) => gemieden(i) ? 0 : Math.min(1, w.kaempft * summeBestand / Math.max(1, bestandOffen));

  let getoetet = 0, gereinigt = 0, umgangen = 0, ruhig = 0, leer = 0, leerVorSieg = 0, unberuehrt = 0, wirkenLadungen = 0, erloest = 0;
  let verhGetoetet = 0, verhGereinigt = 0, nachgewachsen = 0, verhNachholen = 0;
  const abschnitt = a.tiere / a.rasten;
  let rast = 0, rest = abschnitt, ladung = 0, letztesRuhig = false;
  const je: RevierBilanz['je'] = [];
  const raste = (hierRuhig: boolean) => {
    ladung = fassung(laeuterung, 0, marke, o) * (hierRuhig || letztesRuhig ? 1 + regeln.ruhigeRast : 1);
    wirkenLadungen += ladung * w.wirken; ladung *= 1 - w.wirken;
  };
  const istRuhig = (g: number, t: number, bezug: number) => g + t > 0 && bezug > 0
    && g / (g + t) >= regeln.ruhigAb - 1e-9 && g / bezug >= regeln.ruhigMindestens - 1e-9;
  raste(false);
  reviere.forEach((rv, i) => {
    const begegnet = rv.bestand * anteilBegegnet;
    const k = kaempftIn(i);
    let rG = 0, rT = 0, rE = 0;
    const bezug = () => regeln.bezug === 'bestand' ? rv.bestand : Math.max(begegnet + rv.verhaertete, rv.bestand * regeln.mindestBestand);
    // Verhärtete stehen am Eingang des Reviers.
    for (let v = 0; v < rv.verhaertete; v++) {
      const kulturen = (vorrat.reinkultur ?? 0) + Math.floor((vorrat.reinprobe ?? 0) / 2);
      const toete = () => { verhGetoetet++; rT += 1; plus(o.beute.verhaerteter.gegenstand, o.beute.verhaerteter.menge); };
      if (gemieden(i)) continue;
      if (verhGetoetet < w.verhaerteteToeten) toete();
      else if (w.reinigtBisAnteil > 0 && kulturen > 0 && ladung >= marke.ladungVerhaertet) {
        if ((vorrat.reinkultur ?? 0) > 0) vorrat.reinkultur--; else vorrat.reinprobe -= 2;
        ladung -= marke.ladungVerhaertet; verhGereinigt++; if (waechst('verhaerteter')) laeuterung += o.marke.laeuterung.verhaerteter; if (nurErloesen) rE += 1; else rG += 1;
      } else if (w.toetetRest) toete();
      else if (w.reinigtBisAnteil > 0) verhNachholen++; // keine Ladung oder Kultur: später wiederkommen
    }
    let offen = begegnet;
    while (offen > 1e-9) {
      const t = Math.min(offen, rest);
      const gekaempft = t * k;
      const rein = Math.min(gekaempft * w.reinigtBisAnteil, ladung / marke.ladung);
      const tot = w.toetetRest ? gekaempft - rein : 0;
      ladung -= rein * marke.ladung;
      gereinigt += rein * rettet; erloest += rein * (1 - rettet); getoetet += tot; umgangen += t - rein - tot;
      rG += rein * rettet; rE += rein * (1 - rettet); rT += tot; laeuterung += rein * (waechst('tier') ? 1 : rettet) * o.marke.laeuterung.tier;
      offen -= t; rest -= t;
      if (rest <= 1e-9 && rast < a.rasten - 1) { rast++; rest = abschnitt; raste(istRuhig(rG, rT, bezug())); }
    }
    const istR = istRuhig(rG, rT, bezug());
    const istL = rT > 0 && rT / bezug() >= regeln.leerAb - 1e-9;
    if (istR) { ruhig++; for (const [g, n] of Object.entries(o.marke.ruhigesRevier)) plus(g, n); }
    if (istL) { leer++; if (rast < siegNachRasten) leerVorSieg++; }
    // Für die Mönche ist ein Revier mit Erlösten nicht mehr unberührt (`zaehltFuerMoenche`).
    if (rG + rT + (nurErloesen?.eingriff ? rE : 0) < 0.5) unberuehrt++;
    letztesRuhig = istR;
    // Nachwachsen bis zum Ende des Kapitels: nach `abRasten` Rasten je Rast `jeRast`, bis zur Hälfte der Getöteten.
    if (rT > 0 && !istR) {
      const rastenDanach = Math.min(a.rasten - 1, siegNachRasten) - rast;
      const n = regeln.nachwachsen;
      const moeglich = Math.max(0, rastenDanach - n.abRasten + 1) * n.jeRast;
      nachgewachsen += Math.min(moeglich, Math.floor(rT * n.anteil + 1e-9), Math.floor(rv.bestand * n.anteil + 1e-9));
    }
    je.push({ id: rv.id, getoetet: Math.round(rT), gereinigt: Math.round(rG), begegnet: Math.round(begegnet + rv.verhaertete), ruhig: istR, leer: istL });
  });
  // Wer reinigt, holt stehen gebliebene Verhärtete mit voller Marke nach, solange Reinkulturen reichen (D393: der
  // Heiler reinigt alle fünf). Ins Revier zählt das nicht mehr — es ist schon bewertet.
  for (; verhNachholen > 0; verhNachholen--) {
    if ((vorrat.reinkultur ?? 0) > 0) vorrat.reinkultur--;
    else if ((vorrat.reinprobe ?? 0) >= 2) vorrat.reinprobe -= 2;
    else break;
    verhGereinigt++; if (waechst('verhaerteter')) laeuterung += o.marke.laeuterung.verhaerteter;
  }
  const b = abschluss(w, o, { vorrat, plus, laeuterung, getoetet, gereinigt, umgangen, ruhig, verhGetoetet, verhGereinigt,
    leer, leerVorSieg, wirkenLadungen, menschen: a.menschen, erloest, nachgewachsen, optionen }, marke);
  return { ...b, reviere: reviere.length, unberuehrt, nachgewachsen, je };
}

/**
 * Die drei Spielweisen aus Reinigen v1 §4, dazu der Umgeher (D385: dritter Stil). `linien` nach der
 * Vertrauenstabelle dort: dem Schlächter traut nur das Erbe; Gemischt und Heiler verlieren die Mönche
 * (zu viele Eingriffe); der Umgeher hat nur sie.
 */
export const SPIELWEISEN: readonly Spielweise[] = [
  { name: 'Schlächter', kaempft: 1, reinigtBisAnteil: 0, toetetRest: true, verhaerteteToeten: 99, regent: 'toeten', menschenToeten: 99, findet: 1, linien: 1, wirken: 0 },
  { name: 'Gemischt', kaempft: 1, reinigtBisAnteil: 0.4, toetetRest: true, verhaerteteToeten: 3, regent: 'heilen', menschenToeten: 2, findet: 1, linien: 2, wirken: 0.05 },
  { name: 'Heiler', kaempft: 1, reinigtBisAnteil: 1, toetetRest: false, verhaerteteToeten: 0, regent: 'heilen', menschenToeten: 0, findet: 1, linien: 2, wirken: 0.05 },
  // D416: Der Umgeher meidet die Hälfte der Reviere ganz — sonst wäre er bei echten Revieren nie „vertraut“ (D406).
  { name: 'Umgeher', kaempft: 0.12, reinigtBisAnteil: 1, toetetRest: false, verhaerteteToeten: 0, regent: 'heilen', menschenToeten: 0, findet: 0.6, linien: 1, wirken: 0.15, meidet: 0.5 },
];
