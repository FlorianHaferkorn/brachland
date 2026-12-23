/**
 * BRACHLAND — Probeadresse für das Heft (D572): `?heft=probe`
 *
 * Öffnet das Menü gleich beim Start und zeigt im Reiter „Heft“ statt des eigenen Stands diese Beispieleinträge — für
 * die Formprüfung am Bild und am M1. **Nur die Anzeige**: Der Spielstand wird weder gelesen noch geschrieben
 * (`main.tsx` reicht die Felder nur an `Menue` durch und hält unter der Adresse keine Linie fest).
 *
 * Die IDs stehen in `content/`; `tests/figurenlinien.test.ts` prüft, dass jede davon dort existiert und das Heft aus
 * ihnen alle drei Abschnitte füllt.
 */
export const HEFT_PROBE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('heft') === 'probe';

export const heftProbe = {
  fragmente: ['pegellatte', 'mulde-im-heu', 'stollenmund'],
  orte: [
    'dorf-wirt',
    'wanderfigur-pegelwartin', 'wanderfigur-pegelwartin:0',
    'schuppen-nordufer',
    'steinbruch-wart',
    'wanderfigur-pegelwartin:1',
    'dorf-bursche',
  ],
  auftraege: { 'die-letzte-kerbe': 'abgeholt', 'was-noch-drin-liegt': 'abgeholt', 'schritte-auf-der-strasse': 'angenommen' } as Record<string, 'angenommen' | 'abgeholt'>,
  linien: { pegelwartin: 'gemeldet', wart: 'vorarbeiter-tot' } as Record<string, string>,
};
