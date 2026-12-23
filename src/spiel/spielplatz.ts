import { PLAETZE, type Platz } from './speicherformat.js';

const PLATZ_SCHLUESSEL = 'brachland.platz';

type AuswahlSpeicher = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface Platzumgebung {
  dauerhaft: () => AuswahlSpeicher;
  sitzung: () => AuswahlSpeicher;
  leseZielregion: (platz: Platz) => Promise<string | undefined>;
  speicherproblem: () => 'rast' | 'aktuell' | null;
  belegeAbfahrt: () => (() => void) | undefined;
  neuStarten: (adresse: '/') => void;
}

export type Platzwechsel = { ok: true } | { ok: false; grund: string };

type Platzwahl = { regionBekannt: (region: string) => boolean }
  | { legeAn: (platz: Platz) => Promise<Platzwechsel> };

function istPlatz(zahl: number): zahl is Platz {
  return (PLAETZE as readonly number[]).includes(zahl);
}

function leseWahl(speicher: () => AuswahlSpeicher): { platz?: Platz } | undefined {
  try {
    const n = Number(speicher().getItem(PLATZ_SCHLUESSEL));
    return istPlatz(n) ? { platz: n } : {};
  } catch { return undefined; }
}

/** Jeder Dokumentstart bindet seine Leser und Schreiber an denselben Platz. */
export function neueSpielplatzbindung(umfeld: Platzumgebung) {
  let gebunden: Platz | undefined;
  let wahlLesbar = false;
  let sitzungsbindungOffen = false;
  let laufendeSchreibungen = 0;
  let wechselt = false;
  let abfahrt = false;

  function aktiverPlatz(): Platz {
    if (gebunden === undefined) {
      const sitzung = leseWahl(umfeld.sitzung);
      const wahl = sitzung?.platz === undefined ? leseWahl(umfeld.dauerhaft) : sitzung;
      gebunden = wahl?.platz ?? 1;
      wahlLesbar = sitzung !== undefined && wahl !== undefined;
      // Bei einem Lesefehler ist der sichtbare Ersatzplatz keine bestätigte Auswahl.
      sitzungsbindungOffen = wahlLesbar && sitzung?.platz === undefined;
    }
    if (sitzungsbindungOffen && !abfahrt) {
      // Nach vorübergehend verweigerter Schreibung den geerbten Platz noch vor der Reise festhalten.
      try {
        const sitzung = umfeld.sitzung();
        if (!istPlatz(Number(sitzung.getItem(PLATZ_SCHLUESSEL)))) sitzung.setItem(PLATZ_SCHLUESSEL, String(gebunden));
        sitzungsbindungOffen = !istPlatz(Number(sitzung.getItem(PLATZ_SCHLUESSEL)));
      } catch { /* Die bestätigte Wahl bleibt für dieses Dokument gebunden. */ }
    }
    return gebunden;
  }

  function hatLesbareWahl(): boolean {
    aktiverPlatz();
    return wahlLesbar;
  }

  async function schreibe<T>(auftrag: (platz: Platz) => Promise<T>): Promise<T | undefined> {
    if (!hatLesbareWahl() || abfahrt) return undefined;
    const platz = aktiverPlatz();
    laufendeSchreibungen++;
    try { return await auftrag(platz); }
    finally { laufendeSchreibungen--; }
  }

  function waehleUndStarte(ziel: Platz): Platzwechsel {
    // Die Sitzung hält das Ziel für diesen Tab fest, die dauerhafte Wahl gilt für neue Tabs.
    const speicher = [umfeld.sitzung(), umfeld.dauerhaft()];
    const vorher = speicher.map(s => s.getItem(PLATZ_SCHLUESSEL));
    let geschrieben = 0;
    const wert = String(ziel);
    try {
      for (const s of speicher) {
        s.setItem(PLATZ_SCHLUESSEL, wert);
        geschrieben++;
        if (s.getItem(PLATZ_SCHLUESSEL) !== wert) throw Error('Platzwahl nicht gespeichert');
      }
      umfeld.neuStarten('/');
      return { ok: true };
    } catch {
      let zurueckgesetzt = true;
      for (let i = geschrieben - 1; i >= 0; i--) {
        try {
          const alt = vorher[i];
          // Ein anderer Tab kann den dauerhaften Standard inzwischen gewählt haben.
          if (speicher[i].getItem(PLATZ_SCHLUESSEL) !== wert) continue;
          if (alt === null) speicher[i].removeItem(PLATZ_SCHLUESSEL);
          else speicher[i].setItem(PLATZ_SCHLUESSEL, alt);
          if (speicher[i].getItem(PLATZ_SCHLUESSEL) !== alt) zurueckgesetzt = false;
        } catch { zurueckgesetzt = false; }
      }
      return { ok: false, grund: zurueckgesetzt
        ? 'Der Platzwechsel konnte nicht gestartet werden. Der bisherige Platz bleibt geöffnet.'
        : 'Die Platzwahl konnte nicht zurückgesetzt werden. Der bisherige Platz bleibt in diesem Fenster geöffnet.' };
    }
  }

  async function schalte(platz: Platz, letzterAuftrag: () => Promise<void>, wahl: Platzwahl): Promise<Platzwechsel> {
    if (!hatLesbareWahl()) return { ok: false, grund: 'Die Platzwahl ist gesperrt. Bitte dieses Spiel neu laden.' };
    if (!istPlatz(platz) || platz === aktiverPlatz()) return { ok: false, grund: 'Wählen Sie einen anderen Spielstandplatz.' };
    if (wechselt || abfahrt || laufendeSchreibungen) return { ok: false, grund: 'Es läuft noch eine Speicherung oder ein Platzwechsel.' };
    wechselt = true;
    let neuAngelegt = false;
    let gestartet = false;
    let gibAbfahrtFrei: (() => void) | undefined;
    try {
      if ('regionBekannt' in wahl) {
        const ziel = await umfeld.leseZielregion(platz);
        if (!ziel || !wahl.regionBekannt(ziel)) return { ok: false, grund: 'Dieser Spielstand hat keinen lesbaren Ort zum Fortsetzen.' };
      }

      // Bereits eingereihte Autosaves und Rasten gehören weiterhin zur Quelle.
      let auftrag: Promise<void>;
      do {
        auftrag = letzterAuftrag();
        await auftrag;
      } while (auftrag !== letzterAuftrag());

      if (laufendeSchreibungen || umfeld.speicherproblem()) {
        return { ok: false, grund: 'Der aktuelle Spielstand ist noch nicht bestätigt. Bitte vor dem Wechsel erneut sichern.' };
      }
      gibAbfahrtFrei = umfeld.belegeAbfahrt();
      if (!gibAbfahrtFrei) return { ok: false, grund: 'Es läuft bereits eine andere Abfahrt.' };
      abfahrt = true;
      if ('legeAn' in wahl) {
        // Bereits gesperrte Wahlspeicher erkennen, ehe der neue Stand angelegt wird.
        umfeld.sitzung().getItem(PLATZ_SCHLUESSEL);
        umfeld.dauerhaft().getItem(PLATZ_SCHLUESSEL);
        const angelegt = await wahl.legeAn(platz);
        if (!angelegt.ok) return angelegt;
        neuAngelegt = true;
      }
      const wechsel = waehleUndStarte(platz);
      gestartet = wechsel.ok;
      if (neuAngelegt && !wechsel.ok) return { ok: false, grund: `${wechsel.grund} Der neue Stand ist auf Platz ${platz} gesichert.` };
      return wechsel;
    } catch {
      return { ok: false, grund: neuAngelegt
        ? `Der neue Stand ist auf Platz ${platz} gesichert. Er kann aus der Platzübersicht fortgesetzt werden.`
        : 'Der Platzwechsel konnte nicht vorbereitet werden.' };
    } finally {
      if (!gestartet) {
        abfahrt = false;
        gibAbfahrtFrei?.();
      }
      wechselt = false;
    }
  }

  return {
    aktiverPlatz, hatLesbareWahl, schreibe,
    wechsle: (platz: Platz, letzterAuftrag: () => Promise<void>, regionBekannt: (region: string) => boolean) =>
      schalte(platz, letzterAuftrag, { regionBekannt }),
    starteLeer: (platz: Platz, letzterAuftrag: () => Promise<void>, legeAn: (platz: Platz) => Promise<Platzwechsel>) =>
      schalte(platz, letzterAuftrag, { legeAn }),
  };
}
