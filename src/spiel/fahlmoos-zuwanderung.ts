/** D399. Nur lebende, befallene Grundvorkommen aus einem erreichbaren Nachbarrevier umsetzen. */
import { z } from 'zod';
import datenRoh from '../../content/fahlmoos-zuwanderung.json';
import auftragRoh from '../../content/auftraege/ein-gelege-ohne-fahl.json';
import brutmutterRoh from '../../content/regenten/brutmutter.json';
import flussvaterRoh from '../../content/regenten/flussvater.json';
import reinigung from '../../content/reinigen.json';
import kapitelwegeDatei from '../../content/orte/torfhuette-stecherin/kapitelwege.json';
import { schalterAn } from './region.js';
import { Auftrag, Regent } from '../data/schema.js';
import { lokaleVorkommenVermerke } from '../world/vorkommen-id.js';
import { werteZiel } from './auftraege.js';
import { wildZustand } from './heilung.js';
import { markenLadung } from './marke.js';
import { werteRastAus, type Revierregeln, type Revierstand, type Revierwelt, type Zuwanderer } from './reviere.js';
import type { Spielstand } from './spielstand.js';
import { satzfassung } from './saetze.js';

const kapitelwege = satzfassung('content/orte/torfhuette-stecherin/kapitelwege.json', kapitelwegeDatei);

const warnung = schalterAn('questsprache') ? z.string().min(1).parse(kapitelwege.eiprobe.questsprache.letzteMolche)
  : kapitelwege.eiprobe.letzteMolche;
const GELEGE = Auftrag.parse(satzfassung('content/auftraege/ein-gelege-ohne-fahl.json', auftragRoh));
const BRUTMUTTER = Regent.parse(satzfassung('content/regenten/brutmutter.json', brutmutterRoh));
const FLUSSVATER = Regent.parse(satzfassung('content/regenten/flussvater.json', flussvaterRoh));
const ZIEL = 'fahlmoos-filze';
const QUELLE = 'oental-nordhang';
const MOLCH = 'myzelmolch';
const daten = z.object({
  bestand: z.array(z.string()),
  erreichbar: z.array(z.string()),
  quellen: z.array(z.object({ id: z.string(), stufe: z.number().int().positive() })),
  plaetze: z.array(z.object({ x: z.number().finite(), z: z.number().finite() })),
}).strict().parse(datenRoh);
const grundbestand = new Set(daten.bestand);
const wanderId = (quellId: string) => `${MOLCH}:zuwanderung:${BRUTMUTTER.region}:${FLUSSVATER.region}:${quellId}`;

type Vorkommensstand = Pick<Spielstand, 'besiegt' | 'gefangen' | 'gereinigt' | 'begegnungen' | 'erloest'>;

function vermerke(stand: Vorkommensstand, region: string) {
  const enden = stand.begegnungen.filter(b => !b.mensch && b.region === region);
  const entfernt = lokaleVorkommenVermerke([
    ...stand.besiegt, ...stand.gefangen, ...stand.erloest ?? [], ...enden.filter(b => b.art === 'getoetet').map(b => b.gegnerId),
  ], region);
  const gereinigt = lokaleVorkommenVermerke([
    ...stand.gereinigt, ...enden.filter(b => b.art === 'gereinigt').map(b => b.gegnerId),
  ], region);
  return { entfernt, gereinigt };
}

/** Der Befallsfilter kombiniert diesen Beleg mit der bisherigen Heil- und Reinigungssperre. */
export function istZugvorkommen(id: string, region: string, reviere: Revierstand | undefined): boolean {
  return !!reviere?.zuwanderer?.some(v => v.id === id && v.region === region);
}

/**
 * Revierstand für dieselbe atomare Rastschreibung vorbereiten. Der Aufrufer
 * veröffentlicht ihn erst, wenn die Fassung aktuell und die Rastfassung bestätigt sind.
 */
export function reviereBeiRast(welt: Revierwelt, regeln: Revierregeln, stand: Spielstand, regentId: string): Revierstand {
  const geheilt = stand.geheilt.includes(regentId);
  const befallEnde = geheilt || (regeln.neuerBefallBis === 'sieg' && stand.regenten.includes(regentId));
  if (stand.region !== BRUTMUTTER.region) {
    return werteRastAus(welt, stand, regeln, {
      geheilt: befallEnde, nurAktiveRegion: true, istQuelle: id => welt.regionVon(id) === stand.region,
    }).reviere;
  }

  const { bisher, moor, erledigt, fehlt, verfuegbareQuellen } = molchlage(stand);
  const zuwanderer = [...bisher];
  const plaetze = daten.plaetze.filter(p =>
    welt.revierAn(BRUTMUTTER.region, p.x, p.z)?.id === ZIEL
    && !bisher.some(v => v.region === BRUTMUTTER.region && v.x === p.x && v.z === p.z && !moor.entfernt.has(v.id)),
  );

  // D1804: Ausnahme für `ein-gelege-ohne-fahl`. Im Moor wandern nur Molche für diesen Auftrag nach, und nur solange er
  // offen ist. Das endet weiter erst mit der Heilung, sonst wäre er nach dem Sieg nicht mehr lösbar.
  const rast = werteRastAus(welt, stand, regeln, {
    geheilt, ohneVerhaertung: befallEnde, nurAktiveRegion: true,
    istQuelle: id => id === QUELLE && !erledigt && fehlt > 0 && verfuegbareQuellen.length > 0 && plaetze.length > 0,
    vorkommenLage: id => {
      const v = bisher.find(v => v.id === id && v.region === BRUTMUTTER.region);
      return v ? [v.x, v.z] : null;
    },
    zuwandern: plan => {
      if (plan.revier !== ZIEL || !plan.aus.includes(QUELLE)) return 0;
      const anzahl = Math.min(plan.anzahl, fehlt, verfuegbareQuellen.length, plaetze.length);
      for (let i = 0; i < anzahl; i++) {
        const q = verfuegbareQuellen[i], p = plaetze[i];
        const v: Zuwanderer = {
          id: wanderId(q.id),
          kreatur: MOLCH, region: BRUTMUTTER.region, revier: ZIEL,
          quelle: QUELLE, quellRegion: FLUSSVATER.region, quellId: q.id,
          x: p.x, z: p.z, stufe: q.stufe, drehung: 0,
        };
        zuwanderer.push(v);
      }
      return anzahl;
    },
  }).reviere;
  return zuwanderer.length > bisher.length ? { ...rast, zuwanderer } : rast;
}

function molchlage(stand: Spielstand) {
  const bisher = stand.reviere.zuwanderer ?? [];
  const moor = vermerke(stand, BRUTMUTTER.region), tal = vermerke(stand, FLUSSVATER.region);
  const istFrei = (id: string) => !moor.entfernt.has(id) && !moor.gereinigt.has(id);
  const hier = bisher.filter(v => v.region === BRUTMUTTER.region && v.kreatur === MOLCH).map(v => v.id);
  const lebendeMolche = new Set([...grundbestand, ...hier].filter(istFrei));
  const fortschritt = werteZiel(GELEGE.ziel, stand);
  const braucht = fortschritt.soll - fortschritt.ist;
  // Erst bei belegtem Mangel eingreifen. Ein verbliebenes Tier ohne Wegbeleg
  // ersetzt im Mangelfall keinen der beiden geprüften Plätze.
  const erreichbar = new Set([...daten.erreichbar, ...hier].filter(istFrei)).size;
  const fehlt = lebendeMolche.size < braucht ? Math.max(0, braucht - erreichbar) : 0;
  const erledigt = stand.auftraege[GELEGE.id] === 'abgeholt' || fortschritt.erfuellt;
  const verfuegbareQuellen = stand.geheilt.includes(FLUSSVATER.id) ? [] : daten.quellen.filter(q =>
    !tal.entfernt.has(q.id) && !tal.gereinigt.has(q.id) && istFrei(wanderId(q.id))
    && !bisher.some(v => v.quellRegion === FLUSSVATER.region && v.quellId === q.id)
    && wildZustand(q.id, FLUSSVATER.befall, false) === 'befallen',
  );
  return { bisher, moor, erledigt, fehlt, braucht, lebendeMolche, verfuegbareQuellen, hier: hier.filter(istFrei) };
}

/** Vor dem ersten Schlag aus den lebenden Vorkommen ableiten, auch vor der Auftragsannahme. */
export function fahlmoosMolchhinweis(stand: Spielstand, vorkommen: string): string | undefined {
  if (stand.region !== BRUTMUTTER.region || stand.geheilt.includes(BRUTMUTTER.id)) return;
  const { erledigt, braucht, lebendeMolche } = molchlage(stand);
  if (erledigt || !lebendeMolche.has(vorkommen)) return;

  const knapp = lebendeMolche.size <= braucht;
  const ladungFehlt = markenLadung(stand) < reinigung.ladung - 1e-9;
  if (!knapp && !ladungFehlt) return;
  const texte = kapitelwege.eiprobe;
  const handlung = ladungFehlt ? texte.ladungFehlt : texte.reinigung;
  return knapp ? `${warnung} ${handlung}` : handlung;
}

/**
 * Die Eiprobe zählt auch im Œntal. Bei Mangel im Moor sind nur die noch
 * lebenden Nordhangquellen für den Auftrag erreichbar. Eine bereits
 * gewanderte Quelle darf kein zweites Mal gereinigt werden.
 */
export function nordhangMolche(stand: Spielstand | null): ReadonlySet<string> | undefined {
  if (!stand || stand.region !== FLUSSVATER.region || stand.auftraege[GELEGE.id] !== 'angenommen'
    || stand.geheilt.includes(FLUSSVATER.id) || stand.geheilt.includes(BRUTMUTTER.id)) return;
  const { erledigt, fehlt, verfuegbareQuellen } = molchlage(stand);
  if (!erledigt && fehlt > 0 && verfuegbareQuellen.length) return new Set(verfuegbareQuellen.map(q => q.id));
}

export function moorbestandGenuegt(stand: Spielstand): boolean {
  const { lebendeMolche, braucht } = molchlage(stand);
  return lebendeMolche.size >= braucht;
}

/** Die Ortsangaben sind vom Kirchplatz aus nach Entfernung geordnet. */
export function nordhangSpur(quellen: ReadonlySet<string> | undefined): string | undefined {
  return kapitelwege.eiprobe.spuren.find(spur => quellen?.has(spur.id))?.text;
}

export type Molchweg =
  | { art: 'nordhang'; spur: string }
  | { art: 'rast'; noch: number }
  | { art: 'nah' | 'fern' | 'beide' | 'keinZuzug' };

/** Eine Kopie auswerten. Nur eine real mögliche Rast darf auf der Karte als nächster Schritt stehen. */
export function molchweg(welt: Revierwelt, regeln: Revierregeln, stand: Spielstand): Molchweg | undefined {
  if (stand.region !== BRUTMUTTER.region || stand.geheilt.includes(BRUTMUTTER.id)) return;
  const { erledigt, fehlt, hier, bisher: zug, verfuegbareQuellen } = molchlage(stand);
  if (erledigt) return;
  if (!fehlt) {
    if (!hier.length) return;
    const [nah, fern] = daten.plaetze.map(p => zug.some(v => hier.includes(v.id) && v.x === p.x && v.z === p.z));
    if (nah) return { art: fern ? 'beide' : 'nah' };
    return fern ? { art: 'fern' } : undefined;
  }
  const bisher = stand.reviere.je[ZIEL]?.wartet ?? 0;
  const probe = reviereBeiRast(welt, regeln, stand, BRUTMUTTER.id);
  if ((probe.je[ZIEL]?.wartet ?? 0) > bisher) {
    return { art: 'rast', noch: Math.max(1, regeln.nachwachsen.abRasten - bisher) };
  }
  const spur = nordhangSpur(new Set(verfuegbareQuellen.map(q => q.id)));
  return spur ? { art: 'nordhang', spur } : { art: 'keinZuzug' };
}
