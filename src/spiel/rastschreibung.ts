import type { Spielstand } from './spielstand.js';
import type { Revierstand } from './reviere.js';
import { bestaetigteTauchluft, fuelleTauchluft, type Tauchluft } from '../spieler/tauchen.js';
import { talwandelBeiRast } from './talwandel.js';
import { mitVorrat } from '../kampf/lebensvorrat.js';
import { warteBis, type Warteziel } from '../bewohner/uhr.js';
import { schalterAn } from './region.js';

type RastErholung = Pick<Spielstand, 'team' | 'marke' | 'letzteZuflucht' | 'leben'>;

interface Schreiboptionen {
  rast?: boolean;
  /** Gehört ausschließlich in die bestätigte Paar-Schreibung. */
  erholung?: RastErholung;
  /** Dieselbe Rast, nur mit einer gewählten Aufwachstunde. */
  wartenBis?: Warteziel;
  /** Der Still-Autosave meldet Position und Live-Luft, aber keine neue Spielhandlung. */
  nurPosition?: true;
  schliesstTalwandelAb?: boolean;
  fuelltTauchluft?: boolean;
  berechneReviere?: (stand: Spielstand) => Revierstand;
  beiErfolg?: (stand: Spielstand) => void;
}

type Schreiber = (stand: Spielstand, optionen: { rast?: boolean }) => Promise<boolean>;

/** Folgeschreibungen behalten ihr Gedächtnis. Nur die Uhr kann überholt sein. */
function mindestensBis(stand: Spielstand, tage: number): Spielstand {
  if (stand.bewohner && stand.bewohner.uhr >= tage) return stand;
  return { ...stand, bewohner: { ...stand.bewohner, je: stand.bewohner?.je ?? {}, uhr: tage } };
}

/** Eine bestätigte Erholung in einen inzwischen durch eine andere Handlung ergänzten Stand übernehmen. */
export function uebernimmRastErholung(stand: Spielstand, vorher: Spielstand, erholt: Spielstand, gewartet = false): Spielstand {
  if (stand.region !== vorher.region) return stand;
  const uhr = gewartet ? erholt.bewohner?.uhr : undefined;
  return mitVorrat({
    ...(uhr === undefined ? stand : mindestensBis(stand, uhr)),
    marke: stand.marke.ladung === vorher.marke.ladung ? erholt.marke : stand.marke,
    letzteZuflucht: stand.letzteZuflucht === vorher.letzteZuflucht ? erholt.letzteZuflucht : stand.letzteZuflucht,
    team: stand.team.map((tier, i) => {
      const alt = vorher.team[i];
      const neu = erholt.team[i];
      if (!alt || !neu || tier.kreatur !== alt.kreatur || tier.stufe !== alt.stufe
        || tier.erfahrung !== alt.erfahrung || (tier.zustand ?? 'rein') !== (alt.zustand ?? 'rein')
        || tier.kp !== alt.kp) return tier;
      return { ...tier, kp: neu.kp };
    }),
  }, stand.leben === vorher.leben ? erholt.leben : stand.leben);
}

/**
 * Eine Spielseite, ein aktiver Speicherplatz. Die Schreibreihenfolge bleibt auch
 * während einer Rast erhalten. Ein schon eingereihter älterer Stand darf den
 * bestätigten Wandel beim folgenden Speichern nicht wieder verlieren.
 */
export function neueRastschreibung(schreibe: Schreiber, uhrMitPosition = schalterAn('oberflaeche')) {
  let letzterAuftrag: Promise<void> | null = null;
  let letzterVollauftrag: Spielstand | undefined;
  let wandelBestaetigt = false;
  let reviereBestaetigt: Revierstand | undefined;
  let luftBestaetigt: Tauchluft | undefined;
  let letzteErholung: { vorher: Spielstand; nachher: Spielstand; gewartet: boolean } | undefined;

  return (stand: Spielstand, optionen: Schreiboptionen = {}): Promise<void> => {
    const erholungBeimEinreihen = letzteErholung;
    const schreibeJetzt = async () => {
      // Ein Still-Autosave kann vor dem UI-Commit noch auf den vorherigen Spielstand schauen.
      const mitPosition = optionen.nurPosition && letzterVollauftrag?.region === stand.region
        ? mitVorrat({ ...letzterVollauftrag, position: stand.position, tauchluft: stand.tauchluft ?? letzterVollauftrag.tauchluft }, stand.leben)
        : stand;
      // Auch vor der ersten Rast läuft die Uhr beim Positionsspeichern mit.
      // Ein schon eingereihter alter Stand darf sie nicht wieder zurückdrehen.
      const auftrag = uhrMitPosition && optionen.nurPosition && stand.bewohner
        ? mindestensBis(mitPosition, stand.bewohner.uhr) : mitPosition;
      // Ein Vollauftrag aus einem Gespräch kann schon vor dem Rast-Commit eingereiht sein.
      const aktuell = !optionen.rast && letzteErholung && (letzteErholung !== erholungBeimEinreihen
        || auftrag.reviere.rasten < letzteErholung.nachher.reviere.rasten)
        ? uebernimmRastErholung(auftrag, letzteErholung.vorher, letzteErholung.nachher, letzteErholung.gewartet) : auftrag;
      // Der nächste Autosave kann einen gescheiterten Vollauftrag erneut speichern.
      // Die Grundlage enthält nur den Zustand vor der Erholung, bis beide Fassungen bestätigt sind.
      if (!optionen.nurPosition) letzterVollauftrag = aktuell;
      // Ein Autosave kann schon vor dem Rast-Callback mit einem alten Revierstand eingereiht sein.
      const basis = reviereBestaetigt && reviereBestaetigt.rasten > aktuell.reviere.rasten
        ? { ...aktuell, reviere: reviereBestaetigt }
        : aktuell;
      const ausgeruht = optionen.rast && optionen.erholung
        ? mitVorrat({ ...basis, ...optionen.erholung }, optionen.erholung.leben)
        : basis;
      // Vor der Bestätigung bleibt die laufende Spieluhr unverändert.
      const mitErholung = optionen.rast && optionen.wartenBis && ausgeruht.bewohner
        ? mindestensBis(ausgeruht, warteBis(ausgeruht.bewohner.uhr, optionen.wartenBis))
        : ausgeruht;
      const vorbereitet = optionen.rast && optionen.berechneReviere
        ? { ...mitErholung, reviere: optionen.berechneReviere(mitErholung) }
        : mitErholung;
      const vorherigeLuft = bestaetigteTauchluft(vorbereitet.tauchluft, luftBestaetigt);
      const tauchluft = optionen.rast && optionen.fuelltTauchluft ? fuelleTauchluft(vorherigeLuft) : vorherigeLuft;
      const mitLuft = tauchluft === vorbereitet.tauchluft ? vorbereitet : { ...vorbereitet, tauchluft };
      const wandel = optionen.rast && optionen.schliesstTalwandelAb ? talwandelBeiRast(mitLuft) : null;
      const schreibstand = (wandelBestaetigt || wandel) && mitLuft.talwandel !== true
        ? { ...mitLuft, talwandel: true }
        : mitLuft;
      if (await schreibe(schreibstand, { rast: optionen.rast })) {
        letzterVollauftrag = schreibstand;
        if (schreibstand.talwandel === true) wandelBestaetigt = true;
        if (optionen.rast && optionen.fuelltTauchluft) luftBestaetigt = schreibstand.tauchluft;
        if (optionen.rast && optionen.berechneReviere) reviereBestaetigt = schreibstand.reviere;
        if (optionen.rast && optionen.erholung) letzteErholung = { vorher: aktuell, nachher: schreibstand, gewartet: !!optionen.wartenBis };
        optionen.beiErfolg?.(schreibstand);
      }
    };
    const lauf = letzterAuftrag ? letzterAuftrag.then(schreibeJetzt, schreibeJetzt) : schreibeJetzt();
    letzterAuftrag = lauf;
    const beendet = () => { if (letzterAuftrag === lauf) letzterAuftrag = null; };
    void lauf.then(beendet, beendet);
    return lauf;
  };
}
