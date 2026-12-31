import { z } from 'zod';
import auftragRoh from '../../content/auftraege/wenn-die-brutwaerme-nachlaesst.json';
import texteRoh from '../../content/orte/torfhuette-stecherin/rueckmeldung.json';
import { Auftrag, Ort } from '../data/schema.js';
import { lage, type Auftragsstand, type Taten } from './auftraege.js';
import { satzfassung } from './saetze.js';

const AUFTRAG = Auftrag.extend({ ziel: z.object({ art: z.literal('heile'), regent: z.string() }) }).parse(satzfassung('content/auftraege/wenn-die-brutwaerme-nachlaesst.json', auftragRoh));
const TEXTE = z.object({
  hinweg: Ort.shape.text,
  annehmen: Ort.shape.text,
  berichten: Ort.shape.text,
  begegnung: Ort.shape.text,
  nachfrage: Ort.shape.text,
  antwort: Ort.shape.text,
  heimkehr: z.object({
    titel: Ort.shape.name,
    torfstadel: Ort.shape.text,
    grenze: Ort.shape.text,
    oental: Ort.shape.text,
  }).strict(),
}).strict().parse(satzfassung('content/orte/torfhuette-stecherin/rueckmeldung.json', texteRoh));

type Rueckmeldestand = Taten & { auftraege: Readonly<Record<string, Auftragsstand>> };

function rueckmeldelage(region: string | undefined, stand: Rueckmeldestand) {
  if (region !== AUFTRAG.region || !stand.geheilt.includes(AUFTRAG.ziel.regent)) return undefined;
  return lage(AUFTRAG, stand.auftraege, stand);
}

/** Regionaler Wegtext nach bestätigter Heilung, bis der Bericht abgeschlossen ist. */
export function fahlmoosRueckweg(region: string | undefined, stand: Rueckmeldestand):
  { titel: string; text: string } | undefined {
  const zustand = rueckmeldelage(region, stand);
  if (zustand !== 'offen' && zustand !== 'erfuellt') return undefined;
  const handlung = zustand === 'offen' ? TEXTE.annehmen : TEXTE.berichten;
  return { titel: AUFTRAG.titel, text: `${TEXTE.hinweg} ${handlung}` };
}

/** Die abgeschlossene Rückmeldung führt von der Torfhütte zum vorhandenen Südübergang. */
export function fahlmoosHeimweg(region: string | undefined, stand: Rueckmeldestand):
  { titel: string; text: string } | undefined {
  if (rueckmeldelage(region, stand) !== 'abgeholt') return undefined;
  const { titel, torfstadel, grenze, oental } = TEXTE.heimkehr;
  return { titel, text: `${torfstadel} ${grenze} ${oental}` };
}

/** Hinterauers Antwort bleibt beim Wiederbesuch aus dem Auftragsabschluss ableitbar. */
export function fahlmoosRueckmeldungAmOrt(
  ort: string | undefined, stand: Rueckmeldestand & { region: string },
): string | undefined {
  if (ort !== AUFTRAG.geber) return undefined;
  const zustand = rueckmeldelage(stand.region, stand);
  if (zustand === 'abgeholt') return TEXTE.antwort;
  if (zustand === 'erfuellt') return TEXTE.nachfrage;
  if (zustand === 'offen') return TEXTE.begegnung;
  return undefined;
}
