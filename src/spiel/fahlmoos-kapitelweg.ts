import { fahlmoosHeimweg, fahlmoosRueckweg } from './fahlmoos-rueckmeldung.js';
import karteRoh from '../../content/auftraege/die-karte-hinter-glas.json';
import gelegeRoh from '../../content/auftraege/ein-gelege-ohne-fahl.json';
import torfkernRoh from '../../content/auftraege/was-unter-dem-torf-bruetet.json';
import hinterauerRoh from '../../content/orte/torfhuette-stecherin.json';
import texte from '../../content/orte/torfhuette-stecherin/kapitelwege.json';
import brutmutterRoh from '../../content/regenten/brutmutter.json';
import { Auftrag, Ort, Regent } from '../data/schema.js';
import { beiGeber } from './auftraege.js';
import { fahlmoosAuftragstaten, fahlmoosHeilhinweis } from './fahlmoos-heilweg.js';
import { regentenlage } from './heilung.js';
import type { Molchweg } from './fahlmoos-zuwanderung.js';
import type { Spielstand } from './spielstand.js';

const HINTERAUER = Ort.parse(hinterauerRoh);
const BRUTMUTTER = Regent.parse(brutmutterRoh);
const KARTE = Auftrag.parse(karteRoh);
const ETAPPEN = [
  { auftrag: KARTE, ...texte.karte },
  { auftrag: Auftrag.parse(gelegeRoh), ...texte.eiprobe },
  { auftrag: Auftrag.parse(torfkernRoh), ...texte.torfkern },
];
const AUFTRAEGE = ETAPPEN.map(etappe => etappe.auftrag);

type Kapitelstand = Pick<Spielstand,
  'orte' | 'auftraege' | 'beutel' | 'fragmente' | 'gereinigt' | 'gefangen' | 'besiegt' | 'regenten' | 'geheilt'>;

/** Zeigt nur den aus Aufträgen und dem bestätigten Heilzustand folgenden Schritt. */
export function fahlmoosKapitelweg(
  region: string | undefined, stand: Kapitelstand, ausblick?: () => Molchweg | undefined,
): { titel: string; text: string } | undefined {
  if (region !== HINTERAUER.region) return undefined;
  const heilung = regentenlage(BRUTMUTTER, stand);
  if (heilung === 'geheilt') {
    const heimweg = fahlmoosHeimweg(region, stand);
    if (heimweg) return heimweg;
    const abschluss = `${BRUTMUTTER.ortstexte.rueckkehr} ${texte.nachHeilung}`;
    const rueckweg = fahlmoosRueckweg(region, stand);
    return {
      titel: BRUTMUTTER.ortstexte.geheilt,
      text: rueckweg ? `${abschluss} ${rueckweg.text}` : abschluss,
    };
  }
  const taten = fahlmoosAuftragstaten(region, stand);
  const [naechster] = beiGeber(AUFTRAEGE, HINTERAUER.id, stand.auftraege, taten);
  // Ein tatsächlich gelesener Fund führt schon vor der ersten Ansprache zurück.
  if (!stand.orte.includes(HINTERAUER.id)
    && (naechster?.auftrag.id !== KARTE.id || !naechster.fortschritt.erfuellt)) return undefined;

  const gelegeweg = fahlmoosHeilhinweis(HINTERAUER.id, stand);
  if (gelegeweg) return { titel: texte.heilung.titel, text: gelegeweg };
  if (heilung === 'wahl') return texte.heilung.erstStellen;

  const etappe = ETAPPEN.find(e => e.auftrag.id === naechster?.auftrag.id);
  if (!naechster || !etappe) {
    return heilung === 'unvollstaendig' ? texte.heilung.unvollstaendig : undefined;
  }
  if (naechster.lage === 'erfuellt') return etappe.rueckkehr;
  if (naechster.lage === 'offen') {
    if (naechster.fortschritt.erfuellt) {
      return { titel: etappe.rueckkehr.titel, text: `${etappe.rueckkehr.text} ${texte.vorherErledigt}` };
    }
    return { titel: texte.beiHinterauer, text: `Nehmt bei Hinterauer „${etappe.auftrag.titel}“ an.` };
  }

  const { text } = etappe.auftrag;
  if (etappe.auftrag.ziel.art === 'reinige') {
    const { ist, soll } = naechster.fortschritt;
    const weg = ausblick?.();
    if (!weg) return { titel: etappe.hinweg, text: `${text} ${ist}/${soll} gereinigt. ${texte.eiprobe.marke}` };
    const hinweis = weg.art === 'rast' ? (weg.noch === 1 ? texte.eiprobe.eineRast : texte.eiprobe.rasten.replace('{zahl}', String(weg.noch)))
      : weg.art === 'nordhang' ? texte.eiprobe.nordhang.replace('{spur}', weg.spur)
      : texte.eiprobe[weg.art];
    return { titel: etappe.hinweg, text: `${hinweis} ${ist}/${soll} gereinigt.` };
  }
  return { titel: etappe.hinweg, text };
}
