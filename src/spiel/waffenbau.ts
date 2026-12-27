/** D1581–D1585 · Die Schmiedin bewahrt bezahlte Einsätze auf. Nur Kennungen und Stufen
 * bleiben im Stand. Menü und Kampf leiten aus demselben Werkstück dieselben Schläge ab. */
import { KAMPFFLUSS } from './region.js';
import roh from '../../content/waffenteile.json';
import { schwerkraft } from '../../content/physik.json';
import { Waffenbaukasten, type Werkstueck } from '../data/schema.js';
import { koerper, mitFaktoren, regelWaffe, type Familie } from '../kampf/baukasten.js';
import { WAFFEN_DATEN } from '../kampf/echtzeit.js';
import { GEWICHT, schwung, waffenkoerper } from '../kampf/gewicht.js';
import { bezahlbar, bezahle, materialangebot, MAX_STUFE, type Angebot, type WaffenStufen } from './schmiede.js';

let teile: Waffenbaukasten | undefined;
export const baukasten = () => teile ??= Waffenbaukasten.parse(roh);
export const FAMILIEN = ['klinge', 'axt', 'speer'] as const;

export function werkstueck(stufen: WaffenStufen, art: Familie): Werkstueck {
  const alt = stufen.werkstatt?.[art], f = baukasten().familien[art];
  const bisher = stufen[art] ?? 0;
  const stufe = Number.isFinite(bisher) ? Math.min(MAX_STUFE, Math.max(0, Math.floor(bisher))) : 0;
  const bezahlt = Math.max(alt?.bezahlt ?? 0, stufe);
  // Unbekannte oder zurückgezogene Teile durch das passende Grundteil ersetzen.
  return {
    kopf: f.kopf.find(t => !t.brauchtPose && t.id === alt?.kopf)?.id ?? f.referenz.kopf,
    schaft: f.schaft.find(t => !t.brauchtPose && t.id === alt?.schaft)?.id ?? f.referenz.schaft,
    bezahlt, aktiv: alt?.aktiv ?? stufe,
  };
}

/** Die Einlage sitzt angenähert im Kopfschwerpunkt. I um die Hand in kg·m²,
 * Haltemoment in N·m bei waagerechter Waffe. Einhändig begrenzt das
 * Handgelenk (Knauf als Gegengewicht), beidhändig der Unterarm als Ersatzhebel
 * für beide Arme zusammen. Das ist eine Setzung für die Ausdauer. */
function kennwerte(k: Waffenbaukasten, art: Familie, bau: Werkstueck) {
  const b = koerper(k, art, bau), kopf = k.familien[art].kopf.find(t => t.id === bau.kopf)!;
  const einsatz = k.werkstatt.stufen[bau.aktiv], dm = einsatz.zusatzKg;
  const masse = b.masse + dm;
  const schwerpunkt = (b.masse * b.schwerpunkt + dm * b.kopfAbstand) / masse;
  const traegheit = b.traegheit + dm * b.kopfAbstand ** 2;
  const grund = waffenkoerper(art, GEWICHT, k);
  const moment = masse * schwerkraft * Math.abs((grund.zweihand ? GEWICHT.physik.unterarm : 0) + schwerpunkt);
  const bewegung = schwung({ ...grund, ...b, masse, traegheit }, GEWICHT, k);
  // Gleiche Kontaktlänge und Kraft: Druck umgekehrt proportional zur Breite.
  // D403-Schneide als gesetzter Formbeiwert. Keine Schnittverbesserung am Hammer.
  const breite = kopf.stumpf ? null : einsatz.breiteUm / b.schneide;
  const schneide = breite === null ? b.schneide : k.werkstatt.stufen[0].breiteUm / breite;
  return { masse, schwerpunkt, traegheit, moment, breite, schneide, spitze: b.spitze, bewegung };
}

export function fuehrung(art: Familie, bau: Werkstueck, k = baukasten()) {
  const f = k.familien[art], p = k.physik;
  const b = kennwerte(k, art, bau), r = kennwerte(k, art, { ...f.referenz, aktiv: 0, bezahlt: 0 });
  const zeit = b.bewegung.zeit / r.bewegung.zeit;
  const drehZeit = Math.cbrt((p.armTraegheit + b.traegheit) / (p.armTraegheit + r.traegheit));
  // D403: Arbeit des gesamten Antriebs P·t bei gleicher Leistung pro Familie.
  // Haltung und Rückstoß folgen dem Waffenimpuls aus D420. Kosten sind Spielpunkte
  // für Antriebsarbeit und statisches Halten, keine Joule. Fenster und Schritt bleiben.
  const energie = zeit, impuls = b.bewegung.impuls / r.bewegung.impuls;
  const kosten = p.anteilEnergie * energie + (1 - p.anteilEnergie) * (b.moment / r.moment);
  const waffe = regelWaffe(mitFaktoren(WAFFEN_DATEN[art], {
    zeit, drehZeit, energie, impuls, kosten, schaden: energie * (b.schneide / r.schneide),
    haltungsschaden: impuls, nachdrehen: 1 / drehZeit, reichweite: b.spitze - r.spitze,
  }, f.bewegung === 'stoss'));
  if (KAMPFFLUSS) waffe.koerper = { ...waffenkoerper(art, GEWICHT, k),
    masse: b.masse, traegheit: b.traegheit, kopfAbstand: koerper(k, art, bau).kopfAbstand, spitze: b.spitze };
  return { ...b, waffe };
}

/** Nur beim Wechsel der Ausrüstung aufrufen. Auch das Modell liest die aktive Stufe. */
export function kampfbau(stufen: WaffenStufen) {
  const k = werkstueck(stufen, 'klinge'), a = werkstueck(stufen, 'axt'), s = werkstueck(stufen, 'speer');
  return { klinge: k.aktiv, axt: a.aktiv, speer: s.aktiv, gebaut: {
    klinge: fuehrung('klinge', k).waffe, axt: fuehrung('axt', a).waffe, speer: fuehrung('speer', s).waffe,
  } };
}

export interface Umbau extends Angebot { danach: Werkstueck; text: string }

/** D1583 · Der erste leichte Schlag, ohne Kette oder Abbruch. Tempo als
 * Wiederholungen je Minute. Die Rundung gilt nur für den Vergleich im Fenster. */
export function werkvergleich(art: Familie, jetzt: Werkstueck, danach: Werkstueck) {
  const werte = (bau: Werkstueck) => {
    const v = fuehrung(art, bau), s = v.waffe.schlag;
    return {
      Schaden: s.schaden, Wucht: s.haltungsschaden,
      Tempo: 60 / (s.vorlauf + s.aktiv + s.erholung),
      Reichweite: s.reichweite * 100, Gewicht: v.masse * 1000,
    };
  };
  const alt = werte(jetzt), neu = werte(danach);
  const zeile = (name: keyof typeof alt, einheit = '') => ({
    name, einheit, vorher: Math.round(alt[name]), nachher: Math.round(neu[name]),
  });
  return [zeile('Schaden'), zeile('Wucht'), zeile('Tempo', '/min'), zeile('Reichweite', 'cm'), zeile('Gewicht', 'g')]
    .filter(z => z.vorher !== z.nachher);
}

/** Ein Arbeitsgang tauscht genau ein Teil oder einen Einsatz. Der alte Einsatz
 * passt nach dem Umsetzen wieder. Alte Köpfe und Schäfte werden verbraucht. */
export function arbeiten(stufen: WaffenStufen, art: Familie): Umbau[] {
  const k = baukasten(), f = k.familien[art], jetzt = werkstueck(stufen, art);
  const liste: Umbau[] = [];
  for (const ort of ['kopf', 'schaft'] as const) {
    for (const t of f[ort]) {
      if (t.brauchtPose || jetzt[ort] === t.id) continue;
      liste.push({ waffe: art, stufe: jetzt.aktiv, preis: t.preis, name: t.name, text: t.text,
        danach: { ...jetzt, [ort]: t.id } });
    }
  }
  const rat = k.werkstatt.einsatzrat;
  const stumpf = f.kopf.find(t => t.id === jetzt.kopf)!.stumpf;
  for (const [aktiv, einsatz] of k.werkstatt.stufen.entries()) {
    if (aktiv === jetzt.aktiv || aktiv > jetzt.bezahlt + 1) continue;
    const neu = aktiv > jetzt.bezahlt;
    const preis = neu ? materialangebot(art, jetzt.bezahlt)!.preis : {};
    liste.push({ waffe: art, stufe: aktiv, preis, name: einsatz.name,
      text: aktiv < jetzt.aktiv ? rat.leichter : stumpf ? rat.hammer : f.bewegung === 'stoss' ? rat.spitze : rat.schneide,
      danach: { ...jetzt, aktiv, bezahlt: Math.max(aktiv, jetzt.bezahlt) } });
  }
  return liste;
}

/** Nur ein aktuell angebotenes Ziel gilt. Auch nach Doppelklick oder veraltetem
 * Dialog werden Preis, Verfügbarkeit und Stufenfolge am aktuellen Stand geprüft. */
export function schmiedeUm(stufen: WaffenStufen, beutel: Record<string, number>, art: Familie,
  ziel: Werkstueck, fehlt: readonly string[]) {
  if (fehlt.includes(art) || !FAMILIEN.includes(art)) return null;
  const a = arbeiten(stufen, art).find(({ danach: d }) => d.kopf === ziel.kopf && d.schaft === ziel.schaft
    && d.aktiv === ziel.aktiv && d.bezahlt === ziel.bezahlt);
  if (!a || !bezahlbar(a, beutel)) return null;
  return { beutel: bezahle(a, beutel), waffenStufen: { ...stufen, werkstatt: { ...stufen.werkstatt, [art]: a.danach } } };
}
