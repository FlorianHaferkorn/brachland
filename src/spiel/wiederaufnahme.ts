import { istStartsuche } from '../spieler/controller.js';

/** Verlauf und Dokumentlebensdauer, bevor regionsabhängige Module geladen werden. */
export type Spieladresse = Pick<Location, 'pathname' | 'search' | 'hash'>;
type Startsuche = string;
type Verlauf = Record<string, unknown> & {
  brachlandWiederaufnahme: { pfad: string; start: Startsuche };
};

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null;
}

export function adresspfad(adresse: Spieladresse): string {
  return adresse.pathname + adresse.search + adresse.hash;
}

export function verlaufFuerFortsetzung(verlauf: unknown, pfad: string, start: Startsuche): Verlauf {
  return { ...(istObjekt(verlauf) ? verlauf : {}), brachlandWiederaufnahme: { pfad, start } };
}

/** Nur nackter Start oder genau der von uns gekennzeichnete Verlaufseintrag. */
export function startSuche(adresse: Spieladresse, verlauf: unknown): Startsuche | undefined {
  if (adresse.pathname !== '/' || adresse.hash) return undefined;
  if (istStartsuche(adresse.search)) return adresse.search;
  const eintrag = istObjekt(verlauf) ? verlauf.brachlandWiederaufnahme : undefined;
  if (!istObjekt(eintrag) || eintrag.pfad !== adresspfad(adresse)) return undefined;
  const start = eintrag.start;
  if (typeof start !== 'string' || !istStartsuche(start)) return undefined;
  const parameter = new URLSearchParams(adresse.search);
  if (!parameter.get('region') || parameter.getAll('region').length !== 1) return undefined;
  parameter.delete('region');
  return parameter.toString() === start.slice(1) ? start : undefined;
}

/** Nach erfolgreichem normalem Regionswechsel ist auch dessen neue URL ein Spieleintrag. */
export function verlaufFuerAnkunft(adresse: Spieladresse, verlauf: unknown): Verlauf | undefined {
  const parameter = new URLSearchParams(adresse.search);
  if (adresse.pathname !== '/' || adresse.hash || !parameter.get('region') || parameter.getAll('region').length !== 1) return undefined;
  parameter.delete('region');
  const start = parameter.size ? '?' + parameter : '';
  if (parameter.has('held') || !istStartsuche(start)) return undefined;
  return verlaufFuerFortsetzung(verlauf, adresspfad(adresse), start);
}

interface Aufwachquelle { platz: number; region: string; zuflucht: string }

/** Eine noch offene Aufwachfahrt bleibt bei Reload im eigenen Verlaufseintrag sichtbar. */
export function verlaufFuerAufwachen(verlauf: unknown, adresse: Spieladresse, quelle: Aufwachquelle): Record<string, unknown> {
  return {
    ...(istObjekt(verlauf) ? verlauf : {}),
    brachlandAufwachen: { pfad: adresspfad(adresse), ...quelle },
  };
}

export function aufwachenImVerlauf(verlauf: unknown, adresse: Spieladresse, quelle: Aufwachquelle): boolean {
  const eintrag = istObjekt(verlauf) ? verlauf.brachlandAufwachen : undefined;
  return istObjekt(eintrag) && eintrag.pfad === adresspfad(adresse)
    && eintrag.platz === quelle.platz && eintrag.region === quelle.region && eintrag.zuflucht === quelle.zuflucht;
}

/** Nur den bestätigten oder ausdrücklich verlassenen Aufwachvorgang entwerten. */
export function verlaufOhneAufwachen(verlauf: unknown, adresse: Spieladresse, quelle: Aufwachquelle): Record<string, unknown> | undefined {
  if (!istObjekt(verlauf) || !aufwachenImVerlauf(verlauf, adresse, quelle)) return undefined;
  const { brachlandAufwachen: _, ...rest } = verlauf;
  return rest;
}

interface Reiseabsicht { platz: number; von: string; nach: string; quellbeleg?: string }
type Reisepruefung = Pick<Reiseabsicht, 'platz' | 'nach' | 'quellbeleg'> & { standregion?: string };
interface Reiseankunft { suche: string; art: 'offen' | 'angekommen'; eintrag: string }
type Reiseablage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const REISESCHLUESSEL = 'brachland.reise';
const REISEPARAMETER = 'reise';
const DOKUMENTSCHLUESSEL = 'brachland.spieldokument';

export function neueNavigationskennung(): string {
  return crypto.getRandomValues(new Uint32Array(2)).join('-');
}

function reisewert(kennung: string, ziel: Spieladresse, { platz, von, nach, quellbeleg }: Reiseabsicht) {
  const felder = [kennung, adresspfad(ziel), platz, von, nach];
  // Vor dem Update begonnene Reisen haben fünf Felder.
  if (quellbeleg !== undefined) felder.push(quellbeleg);
  return JSON.stringify(felder);
}

/** Nur die aus dieser Bestätigung erzeugte Zieladresse kann die Reise einlösen. */
export function vermerkeReise(ablage: Reiseablage, ziel: Spieladresse, absicht: Reiseabsicht, kennung: string): string {
  const parameter = new URLSearchParams(ziel.search);
  parameter.delete(REISEPARAMETER);
  const suche = parameter.size ? '?' + parameter : '';
  ablage.setItem(REISESCHLUESSEL, reisewert(kennung, { pathname: ziel.pathname, search: suche, hash: ziel.hash }, absicht));
  parameter.set(REISEPARAMETER, kennung);
  return '?' + parameter;
}

/** Die Reise bleibt bis zum bestätigten Commit und zur bereinigten URL wiederaufnehmbar. */
export function pruefeReise(ablage: Reiseablage, adresse: Spieladresse,
  { platz, nach, standregion, quellbeleg }: Reisepruefung): Reiseankunft | undefined {
  if (!standregion) return undefined;
  const parameter = new URLSearchParams(adresse.search);
  const kennung = parameter.get(REISEPARAMETER);
  if (!kennung || parameter.getAll(REISEPARAMETER).length !== 1) return undefined;
  const eintrag = ablage.getItem(REISESCHLUESSEL);
  if (!eintrag) return undefined;
  let wert: unknown;
  try { wert = JSON.parse(eintrag); }
  catch { return undefined; }
  if (!Array.isArray(wert) || typeof wert[3] !== 'string') return undefined;
  const von: string = wert[3];
  const quelle: unknown = wert[5];
  if (quelle !== undefined && (typeof quelle !== 'string' || !quelle)) return undefined;
  // Die Quelle darf sich bis zum Einlösen nicht ändern. Nach erfolgtem Zielschreiben
  // bereinigt der Reload nur noch die URL, ohne die Figur ein zweites Mal zu versetzen.
  // Alte Kennungen ohne Beleg können eine bereits gespeicherte Ankunft abschließen.
  // Eine seitdem geladene Quelle dürfen sie nicht mehr versetzen.
  if (standregion === von && quelle !== quellbeleg) return undefined;
  if (von === nach || (standregion !== von && standregion !== nach)) return undefined;

  parameter.delete(REISEPARAMETER);
  const suche = parameter.size ? '?' + parameter : '';
  const ziel = { pathname: adresse.pathname, search: suche, hash: adresse.hash };
  if (eintrag !== reisewert(kennung, ziel, { platz, von, nach, quellbeleg: quelle })) return undefined;
  return { suche, art: standregion === nach ? 'angekommen' : 'offen', eintrag };
}

/** Ein später Abschluss darf das Merkmal einer inzwischen neuen Reise nicht entfernen. */
export function entwerteReise(ablage: Reiseablage, { eintrag }: Reiseankunft): void {
  if (ablage.getItem(REISESCHLUESSEL) === eintrag) ablage.removeItem(REISESCHLUESSEL);
}

type Speicherproblem = 'rast' | 'aktuell' | null;
type Abreise = 'gestartet' | 'abgebrochen' | NonNullable<Speicherproblem>;

/** Wartet auf die bestehende Schreibkette, auch wenn sie während der Vorbereitung wächst. */
export async function abreiseNachSchreibungen(
  letzteSchreibung: () => Promise<void>, speicherproblem: () => Speicherproblem, reiseStarten: () => boolean,
): Promise<Abreise> {
  let auftrag: Promise<void>;
  do {
    auftrag = letzteSchreibung();
    await auftrag;
  } while (auftrag !== letzteSchreibung());

  return speicherproblem() ?? (reiseStarten() ? 'gestartet' : 'abgebrochen');
}

/**
 * Die alte Szene wird wiederhergestellt, ihr eingefrorener Stand ist aber nicht mehr maßgeblich.
 * Nur ein neuer Dokumentstart darf nach der Wiederherstellung erneut schreiben.
 */
export function neueSeitennavigation(neuLaden: () => void) {
  let veraltet = false;
  let wirdNeuGeladen = false;
  let reise: 'vorbereitung' | 'abfahrt' | null = null;
  let sitzung: { ablage: Pick<Storage, 'getItem' | 'setItem'>; kennung: string } | undefined;
  const darfSchreiben = () => {
    if (veraltet) return false;
    if (!sitzung) return true;
    try { return sitzung.ablage.getItem(DOKUMENTSCHLUESSEL) === sitzung.kennung; }
    catch { return false; }
  };
  return {
    uebernimmDokument: (ablage: Pick<Storage, 'getItem' | 'setItem'>, kennung: string) => {
      try {
        ablage.setItem(DOKUMENTSCHLUESSEL, kennung);
        sitzung = { ablage, kennung };
      } catch { /* Bei gesperrtem Sitzungsspeicher nur über den Seitenlebenszyklus sperren. */ }
    },
    /** Bereits eingereihte Schreibaufträge dürfen vor einer bestätigten Abreise auslaufen. */
    darfSchreiben,
    darfSchreibauftragAnnehmen: () => darfSchreiben() && reise !== 'abfahrt',
    darfPositionSichern: (standregion: string, kartenregion: string, messprobe = false) =>
      darfSchreiben() && !reise && (standregion === kartenregion || messprobe),
    beginneReise: () => {
      if (!darfSchreiben() || reise) return false;
      reise = 'vorbereitung';
      return true;
    },
    fahreAb: () => {
      if (!darfSchreiben() || reise !== 'vorbereitung') return false;
      reise = 'abfahrt';
      return true;
    },
    brichReiseAb: () => { reise = null; },
    seiteVerbergen: (persistiert: boolean) => {
      // Bei erfolgreicher Dokumentkennung darf die gegenwärtige Seite beim
      // Verlassen noch sichern. Der nächste Start entzieht ihr die Kennung.
      if (persistiert && !sitzung) veraltet = true;
    },
    seiteZeigen: (persistiert: boolean) => {
      if (!persistiert || wirdNeuGeladen) return;
      veraltet = true;
      wirdNeuGeladen = true;
      neuLaden();
    },
  };
}

export const seitennavigation = neueSeitennavigation(() => location.reload());
