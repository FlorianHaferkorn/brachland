import { OBERFLAECHE } from './ui/oberflaeche.js';
import {
  adresspfad, neueNavigationskennung, seitennavigation, startSuche, verlaufFuerFortsetzung, type Spieladresse,
} from './spiel/wiederaufnahme.js';

/** Die Adresswahl muss vor dem Import der regionsabhängigen Module feststehen. */
export async function starteSpiel(
  adresse: Spieladresse,
  leseRegion: () => Promise<string | null | undefined>,
  regionBekannt: (region: string) => Promise<boolean>,
  setzeAdresse: (adresse: string, verlauf: unknown) => void,
  ladeSpiel: () => Promise<unknown>,
  ladeStandardVor?: () => void,
  liesVerlauf: () => unknown = () => undefined,
): Promise<void> {
  const basis = startSuche(adresse, liesVerlauf());
  if (basis !== undefined) {
    const bisher = adresspfad(adresse);
    const unveraendert = () => adresspfad(adresse) === bisher && startSuche(adresse, liesVerlauf()) === basis;
    const setze = (suche: string) => {
      if ('/' + suche !== bisher) setzeAdresse('/' + suche, verlaufFuerFortsetzung(liesVerlauf(), '/' + suche, basis));
    };
    const region = await leseRegion();
    if (region === null && unveraendert()) {
      setze(basis);
      ladeStandardVor?.();
    } else if (region && (region === 'oental' || await regionBekannt(region)) && unveraendert()) {
      const parameter = new URLSearchParams(basis);
      if (region !== 'oental') parameter.set('region', region);
      setze(parameter.size ? '?' + parameter : '');
    }
  }
  await ladeSpiel();
}

if (typeof window !== 'undefined') {
  const figuren = new URLSearchParams(location.search).get('figureneditor') === '1';
  const editorstil = figuren ? import('./ui/Figureneditor.css') : undefined;
  const gestaltung = OBERFLAECHE || figuren ? import('./ui/Oberflaeche.css') : undefined;
  if (OBERFLAECHE) document.documentElement.classList.add('oberflaeche');
  if (OBERFLAECHE || figuren) {
    // Vor den Dialogen registrieren. Das Pad sendet synthetische Tasten, auch nach Mausklicks.
    const fokus = (an: boolean) => document.documentElement.toggleAttribute('data-tastenfokus', an);
    window.addEventListener('keydown', () => fokus(true), true);
    window.addEventListener('pointerdown', () => fokus(false), true);
  }
  try { seitennavigation.uebernimmDokument(sessionStorage, neueNavigationskennung()); }
  catch { /* Auch bei gesperrtem Sitzungsspeicher starten. */ }
  window.addEventListener('pagehide', ereignis => seitennavigation.seiteVerbergen(ereignis.persisted), { capture: true });
  window.addEventListener('pageshow', ereignis => seitennavigation.seiteZeigen(ereignis.persisted), { capture: true });
  void starteSpiel(location,
    async () => (await import('./spiel/spielstand.js')).leseWiederaufnahmeRegion(),
    // D827: Hier nur die Dateinamen ansehen. `data/inhalte.js` wertet beim Laden die Region aus der Adresse aus;
    // vor dem Umstellen der Adresse bliebe das Dokument im Œntal, und der Stand liesse sich nicht fortsetzen.
    async region => `../content/regions/${region}.json` in import.meta.glob('../content/regions/*.json'),
    (adresse, verlauf) => {
      if (seitennavigation.darfSchreiben()) history.replaceState(verlauf, '', adresse);
    },
    async () => {
      if (gestaltung) await gestaltung;
      if (editorstil) await editorstil;
      if (seitennavigation.darfSchreiben()) return import('./main.js');
    },
    () => {
      // Bei kontrollierter PWA und offline die Cache-API in weltladen nutzen.
      if (!seitennavigation.darfSchreiben() || !navigator.onLine || navigator.serviceWorker?.controller) return;
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'fetch';
      link.crossOrigin = 'anonymous';
      link.href = '/world/oental.json';
      document.head.appendChild(link);
    },
    () => history.state);
}
