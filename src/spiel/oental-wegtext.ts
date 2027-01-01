import kerbeDatei from '../../content/auftraege/die-letzte-kerbe.json';
import nordprobeDatei from '../../content/auftraege/was-der-tresen-weiss.json';
import saatRoh from '../../content/auftraege/nach-vorher-schmecken.json';
import stollenRoh from '../../content/auftraege/was-am-stollen-steht.json';
import saatgutDatei from '../../content/gegenstaende/saatgut-rein.json';
import katalysatorDatei from '../../content/gegenstaende/katalysator-v3.json';
import wasserprobeDatei from '../../content/gegenstaende/wasserprobe-quell.json';
import wehrDatei from '../../content/auftraege/das-stehende-wasser.json';
import imStauRoh from '../../content/auftraege/was-im-stau-liegt.json';
import danachRoh from '../../content/auftraege/was-danach-waechst.json';
import flussvaterDatei from '../../content/regenten/flussvater.json';
import saalRoh from '../../content/orte/terrasse-saal.json';
import streckeRoh from '../../content/strecken/weg-nach-brannburg.json';
import texteDatei from '../../content/strecken/weg-nach-brannburg/heimkehr.json';
import { schalterAn } from './region.js';
import { Auftrag, Ort, Strecke, questfassung } from '../data/schema.js';
import { lage, type Auftragsstand, type Taten } from './auftraege.js';
import { fehlende, regentAbgeschlossen } from './heilung.js';
import { protokollAmRegenten } from './regentenprotokoll.js';
import { satzfassung } from './saetze.js';

const kerbeRoh = satzfassung('content/auftraege/die-letzte-kerbe.json', kerbeDatei);
const nordprobeRoh = satzfassung('content/auftraege/was-der-tresen-weiss.json', nordprobeDatei);
const saatgut = satzfassung('content/gegenstaende/saatgut-rein.json', saatgutDatei);
const katalysator = satzfassung('content/gegenstaende/katalysator-v3.json', katalysatorDatei);
const wasserprobe = satzfassung('content/gegenstaende/wasserprobe-quell.json', wasserprobeDatei);
const wehrRoh = satzfassung('content/auftraege/das-stehende-wasser.json', wehrDatei);
const flussvater = satzfassung('content/regenten/flussvater.json', flussvaterDatei);
const texte = satzfassung('content/strecken/weg-nach-brannburg/heimkehr.json', texteDatei);

const leseAuftrag = (roh: unknown) => Auftrag.parse(questfassung(roh, schalterAn('questsprache')));
const STRECKE = Strecke.parse(satzfassung('content/strecken/weg-nach-brannburg.json', streckeRoh));
const SAAL = Ort.parse(satzfassung('content/orte/terrasse-saal.json', saalRoh));
const KERBE = leseAuftrag(kerbeRoh);
const NORDPROBE = leseAuftrag(nordprobeRoh);
const WEHR = leseAuftrag(wehrRoh);
const IM_STAU = leseAuftrag(satzfassung('content/auftraege/was-im-stau-liegt.json', imStauRoh));
const DANACH = leseAuftrag(satzfassung('content/auftraege/was-danach-waechst.json', danachRoh));

type Wegstand = Taten & {
  beutel: Readonly<Record<string, number>>;
  orte: readonly string[];
  talwandel?: boolean;
  auftraege: Readonly<Record<string, Auftragsstand>>;
};

interface Probenzeile { name: string; hinweis: string; vorhanden: boolean }
export type Wegtext = { titel: string; text: string; proben?: Probenzeile[] };

const QUELLEN = [
  { stoff: saatgut, weg: texte.probenwege['saatgut-rein'], auftrag: leseAuftrag(satzfassung('content/auftraege/nach-vorher-schmecken.json', saatRoh)) },
  { stoff: katalysator, weg: texte.probenwege['katalysator-v3'], auftrag: leseAuftrag(satzfassung('content/auftraege/was-am-stollen-steht.json', stollenRoh)) },
  { stoff: wasserprobe, weg: texte.probenwege['wasserprobe-quell'], auftrag: NORDPROBE },
];

/** Ein Fund vor Annahme erspart den zweiten Gang zum Fundort. Nur der Beutel zählt am Wehr. */
function probenliste(stand: Wegstand): Probenzeile[] {
  const fehlt = fehlende(flussvater, stand);
  return QUELLEN.map(({ stoff, weg, auftrag }) => {
    const { name, id } = stoff;
    if (!fehlt.includes(id)) return { name, vorhanden: true, hinweis: 'im Beutel' };
    const { bei, fund } = weg;
    const status = lage(auftrag, stand.auftraege, stand);
    const gelesen = auftrag.ziel.art === 'finde' && stand.fragmente.includes(auftrag.ziel.fragment);
    const hinweis = status === 'abgeholt' ? 'abgeholt, fehlt im Beutel'
      : status === 'erfuellt' ? 'Abholen ' + bei
      : status === 'angenommen' ? fund
      : gelesen ? 'Fund melden ' + bei : '„' + auftrag.titel + '“ ' + bei;
    return { name, vorhanden: false, hinweis };
  });
}

function mitAuftrag(weg: Wegtext, auftrag: string): Wegtext {
  return { ...weg, text: `${weg.text} ${auftrag}` };
}

// Auch am Werkstor gilt derselbe belegte Abschluss wie am Wehr. Die abgeleitete
// Sicht verändert weder den früheren Spielstand noch die Freischaltung von Fähigkeiten.
export function oentalAuftragstaten(region: string, taten: Taten): Taten {
  const id = flussvater.id;
  if (region !== STRECKE.region || taten.regenten.includes(id) || !regentAbgeschlossen(id, taten)) return taten;
  return { ...taten, regenten: [...taten.regenten, id] };
}

function kapitelweg(region: string, stand: Wegstand): Wegtext | undefined {
  if (protokollAmRegenten(stand, flussvater) === 'ansprechbar') {
    // Dieselbe Unterscheidung wie am Wehr: direkte Reinigung oder Heilung nach einem Sieg.
    return stand.besiegt.includes(`regent:${flussvater.id}`) ? texte.wehrprotokoll : texte.flussvaterAnsprache;
  }

  const regentErledigt = regentAbgeschlossen(flussvater.id, stand);
  const wehr = lage(WEHR, stand.auftraege, stand);
  if (wehr === 'abgeholt') {
    const imStau = lage(IM_STAU, stand.auftraege, oentalAuftragstaten(region, stand));
    if (imStau === 'offen') return texte.nachWehr;
    if (imStau === 'angenommen') return fehlende(flussvater, stand).length ? texte.flussvater : texte.wehrBereit;
    if (imStau === 'erfuellt') return mitAuftrag(texte.zumWerkstor, texte.siegAbholen);
    const danach = lage(DANACH, stand.auftraege, stand);
    if (danach === 'erfuellt') return texte.nachHeilung;
    if (danach === 'offen' && stand.geheilt.includes(flussvater.id)) return texte.danachGeheilt;
    if (imStau === 'abgeholt' && regentErledigt && !stand.talwandel) return texte.heimkehr;
    if (danach === 'offen') return texte.danachOffen;
    if (danach === 'angenommen') {
      const offen = fehlende(flussvater, stand).length;
      if (!offen) return texte.umschreiben;
      return offen === flussvater.reinkulturen.length ? texte.proben : texte.probenTeilweise;
    }
    return undefined;
  }
  if (stand.fragmente.includes(wehrRoh.ziel.fragment)) {
    return mitAuftrag(texte.zumWerkstor, wehr === 'offen' ? texte.wehrAnnehmen : texte.wehrAbholen);
  }
  if (regentErledigt) return texte.wehrNachFruehemAbschluss;
  if (wehr === 'angenommen') return { titel: texte.wehr, text: WEHR.text };

  const kerbe = lage(KERBE, stand.auftraege, stand);
  if (kerbe !== 'abgeholt' && stand.fragmente.includes(kerbeRoh.ziel.fragment)) {
    return mitAuftrag(texte.zumWirt, kerbe === 'offen' ? texte.kerbeAnnehmen : texte.kerbeAbholen);
  }
  if (kerbe === 'angenommen') return { titel: texte.pegellatte, text: KERBE.text };
  if (stand.orte.includes(WEHR.geber)) return texte.amWerkstor;
  if (kerbe === 'abgeholt') return texte.werkstor;
  if (stand.orte.includes(STRECKE.ankunft.zuflucht)) {
    return { titel: texte.wirt, text: SAAL.text };
  }
  if (stand.orte.includes(KERBE.geber)) return texte.wirtZumSaal;
  if (stand.orte.includes(STRECKE.ankunft.bewohner)) {
    return { titel: texte.saal, text: STRECKE.ankunft.text };
  }
  return texte.talweg;
}

/** Die Nordprobe ergänzt die jeweilige Hauptetappe, sobald sie verfolgt wird. */
export function oentalWegtext(region: string | undefined, stand: Wegstand): Wegtext | undefined {
  if (region !== STRECKE.region) return undefined;

  let weg = kapitelweg(region, stand);
  if (!weg || stand.geheilt.includes(flussvater.id)) return weg;

  if (lage(IM_STAU, stand.auftraege, oentalAuftragstaten(region, stand)) === 'angenommen'
    || (stand.talwandel && lage(DANACH, stand.auftraege, stand) === 'angenommen')) {
    weg = { ...weg, proben: probenliste(stand) };
  }
  const nordprobe = lage(NORDPROBE, stand.auftraege, stand);
  if (nordprobe === 'angenommen') return mitAuftrag(weg, NORDPROBE.text);
  if (nordprobe === 'erfuellt') return mitAuftrag(weg, texte.wasserprobeZurueck);

  if (nordprobe === 'offen' && stand.talwandel && lage(DANACH, stand.auftraege, stand) === 'angenommen'
    && fehlende(flussvater, stand).includes(wasserprobe.id)) {
    const annehmen = mitAuftrag(weg, texte.wasserprobeAnnehmen);
    return stand.fragmente.includes(nordprobeRoh.ziel.fragment)
      ? mitAuftrag(annehmen, texte.wasserprobeFrueherFund) : annehmen;
  }
  return weg;
}
