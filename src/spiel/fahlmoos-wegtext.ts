import ankunftDatei from '../../content/orte/torfstadel/ankunft.json';
import torfstadelDatei from '../../content/orte/torfstadel.json';
import hinterauer from '../../content/orte/torfhuette-stecherin.json';
import uebergangDatei from '../../content/orte/torfstadel/uebergang.json';
import rueckmeldungDatei from '../../content/orte/torfhuette-stecherin/rueckmeldung.json';
import fahlmoosDatei from '../../content/regions/fahlmoos.json';
import oentalDatei from '../../content/regions/oental.json';
import brutmutter from '../../content/regenten/brutmutter.json';
import eiprobeRoh from '../../content/auftraege/ein-gelege-ohne-fahl.json';
import molchdaten from '../../content/fahlmoos-zuwanderung.json';
import kapitelwegeDatei from '../../content/orte/torfhuette-stecherin/kapitelwege.json';
import { Auftrag, Region } from '../data/schema.js';
import { werteZiel } from './auftraege.js';
import { fahlmoosHeimweg } from './fahlmoos-rueckmeldung.js';
import { ANKUNFT_ABSTAND } from './region.js';
import { masseAus, type Revierwelt } from './reviere.js';
import reinigung from '../../content/reinigen.json';
import { markenLadung } from './marke.js';
import { moorbestandGenuegt, nordhangMolche, nordhangSpur } from './fahlmoos-zuwanderung.js';
import type { Spielstand } from './spielstand.js';
import { fahlmoosAnkunftshinweis } from './fahlmoos-einstieg.js';
import { satzfassung } from './saetze.js';

const ankunft = satzfassung('content/orte/torfstadel/ankunft.json', ankunftDatei);
const torfstadel = satzfassung('content/orte/torfstadel.json', torfstadelDatei);
const uebergang = satzfassung('content/orte/torfstadel/uebergang.json', uebergangDatei);
const rueckmeldung = satzfassung('content/orte/torfhuette-stecherin/rueckmeldung.json', rueckmeldungDatei);
const fahlmoos = satzfassung('content/regions/fahlmoos.json', fahlmoosDatei);
const oental = satzfassung('content/regions/oental.json', oentalDatei);
const kapitelwege = satzfassung('content/orte/torfhuette-stecherin/kapitelwege.json', kapitelwegeDatei);

/** Der Ausgangspunkt bleibt beim Wiederlesen ausdrücklich benannt. */
export function fahlmoosWegtext(
  region: string | undefined, besuchteOrte: readonly string[],
): { titel: string; text: string } | undefined {
  if (region !== ankunft.nach || besuchteOrte.includes(satzfassung('content/orte/torfhuette-stecherin.json', hinterauer).id)) return undefined;
  if (besuchteOrte.includes(torfstadel.id)) {
    return { titel: 'Vom Torfstadel zu Hinterauer', text: torfstadel.text };
  }
  const text = fahlmoosAnkunftshinweis(ankunft.von, region, besuchteOrte);
  return text === undefined ? undefined : { titel: 'Vom Südrand zum Torfstadel', text };
}

const bbox = Region.parse(fahlmoos).bbox;
const { tiefe } = masseAus(bbox);
const [sued, , nord] = bbox;
// Auch am nördlichen Zugang vor der ersten Nähe-Meldung nach dem Laden (ORT_AB).
const VORPLATZ = 7;
const abstandStadelZumSuedrand = ((torfstadel.ort[0] - sued) / (nord - sued)) * tiefe;

type Heimwegstand = Parameters<typeof fahlmoosHeimweg>[1] & { orte: readonly string[] };

/** Nach dem Bericht zählt auf der Karte die aktuelle Rückwegetappe. */
export function fahlmoosHeimwegVorOrt(
  region: string | undefined, stand: Heimwegstand, ortNah: string | null, z: number,
): { titel: string; text: string } | undefined {
  if (!fahlmoosHeimweg(region, stand)) return;
  const abstandZumSuedrand = tiefe / 2 - z;
  const { grenze, oental } = rueckmeldung.heimkehr;
  if (abstandZumSuedrand <= 2 * ANKUNFT_ABSTAND) {
    return { titel: uebergang.suedrand.titel, text: `${uebergang.suedrand.text} ${oental}` };
  }
  if (ortNah === torfstadel.id || (stand.orte.includes(torfstadel.id) && abstandZumSuedrand <= abstandStadelZumSuedrand + VORPLATZ)) {
    return { titel: uebergang.stadelRueckweg, text: `${grenze} ${oental}` };
  }
}

const EIPROBE = Auftrag.parse(satzfassung('content/auftraege/ein-gelege-ohne-fahl.json', eiprobeRoh));
const NORDHANG = 'oental-nordhang';
const nordhangquellen = new Set(molchdaten.quellen.map(q => q.id));
const { tiefe: taltiefe } = masseAus(Region.shape.bbox.parse(oental.bbox));
// Wie beim Übergangshinweis an der Kirche gehört der erste Hangbogen zur Ankunft.
const NORDRANDUMGEBUNG = 300;

/** Der laufende Moorauftrag bleibt während des Nordhang-Ausflugs auf der Œntaler Karte lesbar. */
export function fahlmoosNordhangweg(
  region: string | undefined, stand: Spielstand, welt: Revierwelt, position: readonly [number, number],
): { titel: string; text: string } | undefined {
  if (region !== oental.id || stand.region !== region || stand.auftraege[EIPROBE.id] !== 'angenommen'
    || stand.geheilt.includes(satzfassung('content/regenten/brutmutter.json', brutmutter).id)) return;
  const amNordhang = welt.revierAn(region, ...position)?.id === NORDHANG;
  const abstandNordrand = position[1] + taltiefe / 2;
  if (!amNordhang && abstandNordrand > NORDRANDUMGEBUNG) return;

  const fortschritt = werteZiel(EIPROBE.ziel, stand);
  const { nordhangSuche, nordhangRueckfahrt, rueckkehr } = kapitelwege.eiprobe;
  const nordhangNachweis = stand.begegnungen.some(b => b.region === region && b.art === 'gereinigt' && !b.mensch
    && nordhangquellen.has(b.gegnerId) && stand.gereinigt.includes(b.gegnerId));
  const zurGrenze = abstandNordrand <= 2 * ANKUNFT_ABSTAND ? '' : `${uebergang.kirche.text} `;
  if (!fortschritt.erfuellt) {
    const spur = nordhangSpur(nordhangMolche(stand));
    if (!spur) {
      if (!nordhangNachweis) return;
      const { hinweg, nordhangRest, keinZuzug } = kapitelwege.eiprobe;
      const ziel = moorbestandGenuegt(stand) ? `${zurGrenze}${nordhangRest}` : keinZuzug;
      return { titel: hinweg, text: `${ziel} ${fortschritt.ist}/${fortschritt.soll} gereinigt.` };
    }
    const rast = markenLadung(stand) < reinigung.ladung - 1e-9 ? `${kapitelwege.eiprobe.nordhangRast} ` : '';
    const anreise = amNordhang ? '' : `${rueckmeldung.heimkehr.oental} `;
    return {
      titel: nordhangSuche.titel,
      text: `${anreise}${rast}${nordhangSuche.text.replace('{spur}', spur)} ${fortschritt.ist}/${fortschritt.soll} gereinigt.`,
    };
  }
  if (!nordhangNachweis) return;
  return { titel: rueckkehr.titel, text: `${zurGrenze}${nordhangRueckfahrt}` };
}
