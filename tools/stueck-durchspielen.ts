/**
 * Durchspieler für „Der Eimer“ (D894): zufällige Reihenfolgen mit den Regeln und dem Gespräch des Spiels.
 *
 * Gespielt werden Ansprechen, Weggehen mitten im Satz, Lesen, Schöpfen, Verschütten, der Wolf in allen Ausgängen, Rast
 * und Neuladen an jeder Stelle, auch vor der Bitte. Danach versucht `raeumeAuf`, den Auftrag regulär zu beenden.
 *
 * Nicht enthalten: Wege, Kollision, Kampf, Bild. Die Wirkungen eines Gesprächs sind aus `benutzeBewohner.ts` und
 * `benutzeEimer.ts` nachgebildet, weil sie dort in React-Haken stehen; ändern sie sich, gehört es hier nachgezogen.
 *
 *     npx tsx tools/stueck-durchspielen.ts [Läufe] [--ohne-stueck]
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Auftrag, ENDE, Gespraech, Stueck, type Gespraechsantwort } from '../src/data/schema.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { mitBewohner, vonBewohner } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, type Schritt } from '../src/bewohner/gespraech.js';
import { holeAb, lage, nimmAn } from '../src/spiel/auftraege.js';
import { auftragstatenAus } from '../src/spiel/auftragstaten.js';
import { getrunken, schoepfe, schuetteAus, stelleAb, stelleHin, wasserlage } from '../src/spiel/eimer.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { MULDE_ANFANG, muldenschritt, stueckausgang, wolfUnterwegs } from '../src/spiel/stueck.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const S = Stueck.parse(lies('content/stueck/der-eimer.json')), MAGD = Gespraech.parse(lies('content/gespraeche/magd.json'));
const WER = S.auftrag.geber, EIMER = S.eimer!, FUND = 'eimer-am-becken';
/** Die Magd bietet das Saatgut auch nach der Bitte um Wasser an (D1501). */
const SAAT = Auftrag.parse(lies('content/auftraege/nach-vorher-schmecken.json'));
const BITTE = new Map([
  ['bitte', S.auftrag], ['bitte-wieder', S.auftrag], ['zusage', S.auftrag],
  ['saat', SAAT], ['saat-wieder', SAAT], ['saat-ja', SAAT],
]);

export interface Stuecklauf {
  stand: Spielstand;
  /** Was geschah, für die Fehlermeldung. */
  weg: string[];
  fehler: string[];
  beendet: boolean;
  /** Nur nach Tagen zu beenden: Dreimal abgelehnt, und die Bitte fällt drei Spieltage lang nicht mehr (`RUHE_TAGE`). */
  gewartet: boolean;
  /** Welche Knoten der Magd vorkamen. */
  knoten: Set<string>;
}
export interface Vorgaben {
  zuege?: number;
  /** Falsch: `?bewohner=1` allein, ohne Wolf und Eimer. */
  stueck?: boolean;
  /** Anfang, etwa ein alter Spielstand. */
  von?: Spielstand;
  nimmAn?: typeof nimmAn;
  holeAb?: typeof holeAb;
}

function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function spieleStueck(saat: number, { zuege = 30, stueck = true, von, ...regeln }: Vorgaben = {}): Stuecklauf {
  const AUFTRAG = stueck ? S.auftrag : SAAT, fund = stueck ? FUND : 'saatkammer';
  const w = zufall(saat), waehle = <T>(l: readonly T[]): T => l[Math.floor(w() * l.length)];
  const lauf: Stuecklauf = { stand: { ...structuredClone(von ?? LEERER_STAND), region: S.region }, weg: [], fehler: [], beendet: false, gewartet: false, knoten: new Set() };
  let mulde = MULDE_ANFANG, oben = false, folgt = false, tag = .3, uhr = 1, tut: Augenblick['tut'] = 'stehen';
  const gezahlt = new Set<string>();
  const aendere = (neu: Partial<Spielstand>) => { lauf.stand = { ...lauf.stand, ...neu }; };
  const fehler = (text: string) => { lauf.fehler.push(`${text} nach: ${lauf.weg.join(' → ')}`); };
  const zustand = () => lauf.stand.auftraege[AUFTRAG.id];
  const takt = (geladen = false) => { mulde = muldenschritt(S, lauf.stand, mulde, oben ? 5 : 1000, { folgt, geladen }); };

  /** Der Haken in `benutzeEimer`: Gelesen, angenommen und noch kein Eimer heißt: voll in der Hand. */
  const eimerhaken = () => {
    if (!stueck || lauf.stand.eimer || !lauf.stand.fragmente.includes(FUND) || zustand() !== 'angenommen') return;
    if (!oben) fehler('Voller Eimer erscheint fern vom Becken');
    aendere({ eimer: schoepfe(EIMER, undefined, [0, 0], [0, 0]) });
  };
  /** Nachts ist die Magd im Haus und nur an der Tür zu sprechen (D876). */
  const nachts = () => tag % 1 >= .92 || tag % 1 < .22;
  const augenblick = (waffe = false): Augenblick => {
    const s = lauf.stand, taten = auftragstatenAus(S.region, s);
    return {
      ...(stueck && { wasser: { lage: wasserlage(EIMER, s.eimer), getrunken: getrunken(EIMER, s.eimer, tag) } }),
      wolfUnterwegs: stueck && wolfUnterwegs(S, s, mulde.wolfDa),
      welt: { fragmente: s.fragmente, regenten: s.regenten, geheilt: s.geheilt, auftraege: s.auftraege, besiegt: s.besiegt,
        gereinigt: s.gereinigt, begegnungen: s.begegnungen ?? [] },
      auftrag: a => a === SAAT.id ? lage(SAAT, s.auftraege, taten)
        : stueck && a === S.auftrag.id ? lage(S.auftrag, s.auftraege, taten) : 'gesperrt',
      gedaechtnis: vonBewohner(s.bewohner, WER), andere: x => vonBewohner(lauf.stand.bewohner, x),
      tag, jetztMs: uhr * 60_000, waffe, ...(nachts() ? { tut: 'drinnen', platz: 'schuppen' } : { tut, platz: 'bach' }),
    };
  };
  const schreibe = (x: Schritt) => {
    aendere({ bewohner: mitBewohner(lauf.stand.bewohner, tag, WER, x.gedaechtnis) });
    for (const f of x.wirkungen) {
      if (f.art === 'gib') continue;
      if (f.art === 'wasser') {
        const e = lauf.stand.eimer;
        if (e) aendere({ eimer: f.tat === 'abgeben' ? stelleHin(EIMER, e, [900, 0], tag) : schuetteAus(e, tag) });
      } else if (f.tat === 'annehmen') aendere((regeln.nimmAn ?? nimmAn)(lauf.stand, f.auftrag) ?? {});
      else if (f.tat === 'beenden') aendere({ auftraege: { ...lauf.stand.auftraege, [f.auftrag]: 'abgeholt' } });
      else {
        const ziel = f.auftrag === SAAT.id ? SAAT : S.auftrag;
        const neu = lauf.stand.auftraege[f.auftrag] === 'abgeholt' ? null : (regeln.holeAb ?? holeAb)(lauf.stand, ziel);
        if (neu) {
          if (gezahlt.has(ziel.id)) fehler(ziel.id + ' mehrfach ausgezahlt');
          gezahlt.add(ziel.id);
          aendere(neu);
        }
        if (lauf.stand.auftraege[f.auftrag] !== 'abgeholt') fehler('Die Magd nimmt an, der Auftrag bleibt offen');
      }
    }
    if (x.lauf) {
      lauf.knoten.add(x.lauf.knoten);
      lauf.weg.push('»' + x.lauf.knoten + '«');
      const bitte = BITTE.get(x.lauf.knoten);
      if (bitte === S.auftrag && stueckausgang(S, lauf.stand)) fehler('Sie bittet um etwas, das schon geschehen ist');
      if (bitte && gezahlt.has(bitte.id)) fehler('Sie bittet nach dem Abschluss noch einmal');
    }
    eimerhaken();
  };
  const rede = (waehleAntwort: (a: readonly Gespraechsantwort[]) => Gespraechsantwort | null, waffe = false) => {
    let x = beginne(MAGD, augenblick(waffe));
    schreibe(x);
    for (let n = 0; x.lauf && n < 40; n++) {
      const wahl = waehleAntwort(x.lauf.antworten), a = { ...augenblick(waffe), gedaechtnis: x.gedaechtnis };
      if (!wahl) { schreibe(beende(a)); return; }
      x = antworte(MAGD, wahl, a);
      schreibe(x);
    }
    if (x.lauf) fehler('Gespräch ohne Ende');
  };
  const neuladen = () => {
    const vorher = lauf.stand, r = importiere(exportiere(vorher).text, ergaenzeStand);
    if (!r.ok) { fehler('Stand lädt nicht: ' + r.grund); return; }
    for (const feld of ['auftraege', 'fragmente', 'besiegt', 'gereinigt', 'eimer', 'bewohner', 'beutel'] as const) {
      if (!isDeepStrictEqual(r.stand[feld], vorher[feld])) fehler(`Neuladen verändert ${feld}`);
    }
    lauf.stand = r.stand; mulde = MULDE_ANFANG;
    // Unterwegs geladen sitzt der Wolf schon am Bach (D871).
    if (!oben) folgt = false;
    takt(true); eimerhaken();
  };
  const wolf = (art: 'getoetet' | 'gereinigt' | 'verschont') => {
    const s = lauf.stand, id = S.wolf.id;
    if (s.besiegt.includes(id) || (s.gereinigt.includes(id) && art !== 'getoetet')) return;
    if (s.eimer) aendere({ eimer: stelleAb(s.eimer, [0, 0]) });
    aendere({ begegnungen: [...(s.begegnungen ?? []), { art, gegnerId: id, region: S.region, x: 0, z: 0, zeit: uhr * 60_000 }],
      ...(art === 'getoetet' && { besiegt: [...s.besiegt, id] }), ...(art === 'gereinigt' && { gereinigt: [...s.gereinigt, id] }) });
    if (art === 'gereinigt') folgt = true;
  };
  const wasser = () => {
    const e = lauf.stand.eimer;
    if (e && (e.wo === 'hand' || e.wo === 'steht')) aendere({ eimer: schoepfe(EIMER, { wo: 'hand', fuellung: e.fuellung }, [0, 0], [0, 0]) });
  };
  const geh = (hinauf: boolean) => { oben = hinauf; takt(); };

  const zug: Record<string, { oben: boolean | null; tu: () => void }> = {
    'zur Mulde': { oben: false, tu: () => geh(true) },
    reden: { oben: false, tu: () => { tut = w() < .3 ? 'waschen' : 'stehen'; rede(a => (w() < .12 ? null : waehle(a)), w() < .1); } },
    'zum Bach': { oben: true, tu: () => geh(false) },
    'zum Bach gerannt': { oben: true, tu: () => { const e = lauf.stand.eimer; if (e?.wo === 'hand') aendere({ eimer: { ...e, fuellung: EIMER.schwappen.restBeimRennen } }); geh(false); } },
    lesen: { oben: true, tu: () => { if (!lauf.stand.fragmente.includes(fund)) aendere({ fragmente: [...lauf.stand.fragmente, fund] }); eimerhaken(); } },
    schoepfen: { oben: true, tu: wasser },
    'Wolf getötet': { oben: true, tu: () => wolf('getoetet') },
    'Wolf gereinigt': { oben: true, tu: () => wolf('gereinigt') },
    'Wolf überstanden': { oben: true, tu: () => wolf('verschont') },
    'Wolf kommt an': { oben: false, tu: () => { folgt = false; takt(); } },
    'Abend werden': { oben: null, tu: () => { tag = Math.max(tag, Math.floor(tag) + (w() < .3 ? .93 : .8)); } },
    neuladen: { oben: null, tu: neuladen },
    rasten: { oben: null, tu: () => { tag = Math.floor(tag) + 1.26; } },
  };
  for (let n = 0; n < zuege; n++) {
    const name = waehle(Object.keys(zug).filter(k => (zug[k].oben === null || zug[k].oben === oben) && (stueck || !/Wolf|schoepfen/.test(k))));
    lauf.weg.push(name); uhr++; tag += .01; zug[name].tu();
  }
  /** Regulär beenden: lesen, Wasser holen, dem Wolf Zeit lassen, abgeben. */
  const raeumeAuf = () => {
    for (let runde = 0; runde < 10 && zustand() !== 'abgeholt'; runde++) {
      if (zustand() === 'angenommen' || runde > 2) { geh(true); zug.lesen.tu(); wasser(); geh(false); }
      if (runde > 4) { tag = Math.floor(tag) + 1.26; lauf.gewartet = true; }
      folgt = false; takt(); uhr += 5; tag += .05;
      rede(a => a.find(x => BITTE.get(x.nach) === AUFTRAG) ?? a.find(x => /hinstellen|tut keinem/i.test(x.text)) ?? a.find(x => x.nach !== ENDE) ?? a[0]);
      // Wer nachts klopft, wird auf den Morgen verwiesen und rastet.
      if (nachts()) tag = Math.floor(tag + .5) + .26;
    }
  };
  lauf.weg.push('| aufräumen'); raeumeAuf();
  lauf.beendet = zustand() === 'abgeholt';
  if (!lauf.beendet) fehler('Sackgasse');
  return lauf;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const laeufe = Number(process.argv[2] ?? 5000), stueck = !process.argv.includes('--ohne-stueck'), arten = new Map<string, { n: number; kurz: string }>(), knoten = new Set<string>();
  let gewartet = 0;
  for (let s = 1; s <= laeufe; s++) {
    const l = spieleStueck(s, { stueck });
    l.knoten.forEach(k => knoten.add(k));
    if (l.gewartet) gewartet++;
    for (const f of l.fehler) {
      const art = f.split(' nach: ')[0], alt = arten.get(art);
      arten.set(art, { n: (alt?.n ?? 0) + 1, kurz: alt && alt.kurz.length <= f.length ? alt.kurz : f });
    }
  }
  console.log(`${laeufe} Läufe, ${knoten.size} von ${Object.keys(MAGD.knoten).length} Knoten der Magd betreten`);
  console.log('nie:', Object.keys(MAGD.knoten).filter(k => !knoten.has(k)).join(' '));
  for (const [art, { n, kurz }] of arten) console.log(`✗ ${n}× ${art}\n    ${kurz}`);
  console.log(`${gewartet} Läufe mussten Tage warten, bis die Bitte wieder fiel`);
  if (!arten.size) console.log('✓ keine Sackgasse, kein Widerspruch');
}
