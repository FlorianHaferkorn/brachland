/**
 * Gesamtlauf (D902): der Durchspieler (`tools/durchspielen.ts`) mit allem, was sonst noch am Spielstand schreibt.
 *
 * Marke und Rast, Reviere und ihr Lohn, Material, Schmiede, Tausch, Sudflasche und Kleintiere waren je für sich geprüft.
 * Hier laufen sie zusammen über drei Regionen. Zwei Fragen: Zerbricht dabei ein Auftrag oder der Spielstand? Und was
 * bleibt am Ende übrig, weil es niemand mehr braucht?
 *
 * Wer spielt, gibt aus, was er hat: Jeder mögliche Tausch und jeder Ausbau wird mit halber Wahrscheinlichkeit genommen.
 * Im Œntal kommt nach jeder Rast ein Mensch aus einem Wegelager dazu. Verhärtete stehen da wie mit dem Patch D898.
 * Seit D913 dazu: Kräuter und Bruchstücke pflücken, Dauersude kochen, Techniken lernen, Kleidung anziehen, sterben und das
 * Bündel holen, und mit der Schmiedin nur über Waffen reden, die man gefunden hat.
 * Seit D1103 redet der Lauf mit den Auftraggebern: Gespräch vor Ortsfenster, zufällige Antworten, mal geht er mittendrin.
 * Jeder folgt dabei seinem Tag, die Uhr läuft weiter.
 * Nicht enthalten: Wege, Kampfausgang. Der Verlust je Kampf ist gewürfelt.
 *
 *     npx tsx tools/gesamtlauf.ts [Läufe]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Auftrag, Bewohner, Fragment, Gegenstand, Gespraech, Oekonomie, Regent, Region, ReinigenDaten, Revierkarte } from '../src/data/schema.js';
import type { Augenblick } from '../src/bewohner/bedingungen.js';
import { Tagesgang } from '../src/bewohner/gang.js';
import { mitBewohner, vonBewohner } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
import { Spieluhr } from '../src/bewohner/uhr.js';
import { holeAb, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { tatenAus } from '../src/spiel/auftragstaten.js';
import { materialVonGetoeteten } from '../src/spiel/begegnungen.js';
import { falle, hebeAuf, vomTraeger } from '../src/spiel/buendel.js';
import { koche, sudeBei, vitalwerte } from '../src/spiel/dauersude.js';
import { nimmFunde } from '../src/spiel/funde.js';
import { ERLOESEN_AN, begegnungsart, bucheErloesung } from '../src/spiel/erloesung.js';
import { schalterAn } from '../src/spiel/region.js';
import { fehlendeWaffen, nimmWaffen, uebergabe } from '../src/spiel/fundwaffen.js';
import { getragen, istTragbar, ziehe } from '../src/spiel/kleidung.js';
import { pfluecke, SAMMELSTELLEN } from '../src/spiel/kraeuter.js';
import { freieEinsicht, lernbar, lerne, TECHNIKEN, verdient } from '../src/spiel/techniken.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { istKleintier } from '../src/spiel/kleintiere.js';
import { fuelleMarke, laeuterung, markenFassung, markenLadung, stufeDerMarke } from '../src/spiel/marke.js';
import { baueRevierwelt, regelnAus, vermerkeBegegnung, type Begegnung } from '../src/spiel/reviere.js';
import { bezahle, KEINE_STUFEN, waehleAngebot, type Schmiedewaffe } from '../src/spiel/schmiede.js';
import type { Spielstand } from '../src/spiel/spielstand.js';
import { ausbauBei, baueAus, flascheninhalt, gibBei, nimm, trinke } from '../src/spiel/sudflasche.js';
import { REINKULTUR, verhaerteteIn } from '../src/spiel/verhaertete.js';
import { ruhelohn, TAUSCHE, tausche, tauscheBei } from '../src/spiel/tausch.js';
import { ladeBestand, spieleDurch, type Bestand, type Lauf, type Systeme, type Wesen } from './durchspielen.js';

const lies = (p: string) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const alle = (ordner: string) => readdirSync(new URL(`../content/${ordner}/`, import.meta.url)).filter(n => n.endsWith('.json')).map(n => lies(`content/${ordner}/${n}`));

const WAREN = new Map(alle('gegenstaende').map(g => Gegenstand.parse(g)).map(g => [g.id, g]));
const REGENT_VON = new Map(alle('regenten').map(r => Regent.parse(r)).map(r => [r.region, r.id]));
const OEKONOMIE = Oekonomie.parse(lies('content/oekonomie.json')), REGELN = regelnAus(OEKONOMIE, schalterAn('befallsende'));
const LADUNG = ReinigenDaten.parse(lies('content/reinigen.json')).ladung;
const WELT = baueRevierwelt(alle('reviere').map(r => Revierkarte.parse(r)), alle('regions').map(r => ({ id: r.id, bbox: r.bbox })));
const WAFFEN: readonly Schmiedewaffe[] = ['klinge', 'axt', 'speer'];
/** Kleidung, die nichts bewirkt, bietet niemand an. */
const ohneWirkung = (g: string) => WAREN.get(g)?.wirkung.art === 'zeug' && !istTragbar(g, WAREN);
const QUELLEN = { auftraege: alle('auftraege').map(a => Auftrag.parse(a)), regionen: alle('regions').map(r => Region.parse(r)) };
const BEIGABEN = OEKONOMIE.brauen.beigaben.map(b => b.gegenstand);
const FRAGMENTE = alle('fragmente').map(f => Fragment.parse(f));
const AXT = OEKONOMIE.fundwaffen.waffen.find(f => f.waffe === 'axt')!;

const LEUTE = new Map(alle('bewohner').map(b => Bewohner.parse(b)).map(b => [b.ort, b])), REDEN = new Map(alle('gespraeche').map(g => Gespraech.parse(g)).map(g => [g.id, g]));
const AUFTRAG = new Map(QUELLEN.auftraege.map(x => [x.id, x]));
const AUFTRAEGE_JE = new Map(QUELLEN.auftraege.map(x => [x.geber, QUELLEN.auftraege.filter(y => y.geber === x.geber)]));
/** So oft spricht man jemanden ohne Ortsfenster (die Magd) an, bis er sein Anliegen loswird. */
const ANLAEUFE = 12;

/** Ohne Fänge: Wer fängt, spielt den alten Rundenkampf und lässt die übrigen Tiere stehen. */
export const SPIELWEISEN: readonly Wesen[] = [
  { name: 'tötet alles', toetet: 1, faengt: 0, regent: 'sieg', kaempfe: 2500, zuerst: 'jagen' },
  { name: 'reinigt alles', toetet: 0, faengt: 0, regent: 'reinigen', kaempfe: 2500, zuerst: 'jagen' },
  { name: 'halb und halb', toetet: .5, faengt: 0, regent: 'zufall', kaempfe: 500 },
  { name: 'nur Aufträge', toetet: .5, faengt: 0, regent: 'zufall', kaempfe: 4 },
];

export interface Gesamtlauf extends Lauf {
  /** Verstöße gegen das, was immer gelten muss. */
  fehler: string[];
  schlucke: number; tauschgeschaefte: number; tode: number;
  /** Gespräche, davon mittendrin verlassen; Aufträge, die im Gespräch angenommen und abgeholt wurden. */
  reden: { gespraeche: number; abgebrochen: number; angenommen: string[]; abgeholt: string[]; knoten: Set<string> };
}

/** `ohneBuch`: Gegenprobe, der Tausch der Schmiedin bleibt zu wie vor D902. */
export function spieleAlles(bestand: Bestand, wesen: Wesen, saat: number, ohneBuch = false, ohneFunde = false, stumm = false): Gesamtlauf {
  const fehler = new Set<string>();
  let leben = 1, uhr = 1, schlucke = 0, tauschgeschaefte = 0, tode = 0, ort = { x: 0, z: 0 }, a = saat * 7919;
  const wurf = () => { a = (Math.imul(a, 1103515245) + 12345) >>> 0; return (a >>> 8) / 16777216; };

  // Eigene Würfel, damit derselbe Lauf mit und ohne Gespräche vergleichbar bleibt.
  let rw = saat * 104729;
  const redewurf = () => { rw = (Math.imul(rw, 1103515245) + 12345) >>> 0; return (rw >>> 8) / 16777216; };
  const spieluhr = new Spieluhr(.26), gaenge = new Map<string, Tagesgang>();
  const reden: Gesamtlauf['reden'] = { gespraeche: 0, abgebrochen: 0, angenommen: [], abgeholt: [], knoten: new Set() };
  const sprich: Systeme['sprich'] = (stand, geber, lageVon) => {
    const b = LEUTE.get(geber), d = REDEN.get(b?.gespraech ?? '');
    let s = stand;
    if (!b || !d) { fehler.add(`${geber} hat kein Gespräch`); return { stand: {}, fenster: true }; }
    const [sued, west, nord, ost] = QUELLEN.regionen.find(r => r.id === stand.region)!.bbox;
    const augenblick = (): Augenblick => ({
      welt: { fragmente: s.fragmente, regenten: s.regenten, geheilt: s.geheilt, auftraege: s.auftraege, besiegt: s.besiegt, gereinigt: s.gereinigt, begegnungen: s.begegnungen ?? [] },
      auftrag: id => (AUFTRAG.has(id) ? lageVon(id, s) : 'gesperrt'), erreicht: id => AUFTRAG.has(id) && werteZiel(AUFTRAG.get(id)!.ziel, tatenAus(s.region, s)).erfuellt, gedaechtnis: vonBewohner(s.bewohner, b.id), andere: x => vonBewohner(s.bewohner, x),
      tag: spieluhr.stand, jetztMs: uhr, waffe: redewurf() < .1, tut: 'stehen',
    });
    const schreibe = (x: Schritt) => {
      s = { ...s, bewohner: mitBewohner(s.bewohner, spieluhr.stand, b.id, x.gedaechtnis) };
      if (x.lauf) reden.knoten.add(`${d.id}/${x.lauf.knoten}`);
      for (const w of x.wirkungen) {
        if (w.art === 'gib') { s = { ...s, beutel: { ...s.beutel, [w.gegenstand]: (s.beutel[w.gegenstand] ?? 0) + w.anzahl } }; continue; }
        if (w.art !== 'auftrag') continue;
        const l = lageVon(w.auftrag, s), soll = w.tat === 'annehmen' ? 'offen' : 'erfuellt';
        // Wie `main.tsx`: Zweimal annehmen oder abholen tut nichts, bleibt aber ein Fehler im Gespräch.
        if (l !== soll) { fehler.add(`${d.id}: ${w.tat} „${w.auftrag}“, das ist ${l}`); continue; }
        s = { ...s, ...(w.tat === 'annehmen' ? nimmAn(s, w.auftrag) : holeAb(s, AUFTRAG.get(w.auftrag)!)) };
        (w.tat === 'annehmen' ? reden.angenommen : reden.abgeholt).push(w.auftrag);
      }
    };
    const gang = gaenge.get(geber) ?? new Tagesgang(b, spieluhr, ([lat, lon]) => [(lon - west) / (ost - west) * 4000, (nord - lat) / (nord - sued) * 4000], augenblick);
    gaenge.set(geber, gang);
    for (let n = 0; n < ANLAEUFE; n++) {
      // Der Weg hierher: ein paar Minuten bis ein halber Tag.
      spieluhr.stelle(spieluhr.stand + .01 + redewurf() * .5);
      const wo = gang.jetzt(0), a = (): Augenblick => ({ ...augenblick(), tut: wo.tut, platz: wo.platz });
      if (!Number.isFinite(wo.x + wo.z)) fehler.add(`${geber} steht nirgends`);
      if (b.fenster && !hatAnliegen(d, a())) return { stand: s, fenster: true };
      reden.gespraeche++;
      let x = beginne(d, a());
      schreibe(x);
      for (let k = 0; x.lauf; k++) {
        if (k > 40) { fehler.add(`${d.id}: Gespräch ohne Ende`); break; }
        const danach = { ...a(), gedaechtnis: x.gedaechtnis };
        if (redewurf() < .06) { reden.abgebrochen++; schreibe(beende(danach)); break; }
        x = antworte(d, x.lauf.antworten[Math.floor(redewurf() * x.lauf.antworten.length)], danach);
        schreibe(x);
      }
      if (!b.fenster && AUFTRAEGE_JE.get(geber)!.every(x => !['offen', 'erfuellt'].includes(lageVon(x.id, s)))) break;
    }
    if (b.fenster) fehler.add(`${geber}: das Ortsfenster öffnet nach ${ANLAEUFE} Gesprächen nicht`);
    return { stand: s, fenster: false };
  };

  const pruefe = (s: Spielstand) => {
    for (const [g, n] of Object.entries(s.beutel)) {
      if (!Number.isInteger(n) || n < 0) fehler.add(`Beutel ${g}: ${n}`);
      if (!WAREN.has(g)) fehler.add(`Beutel kennt ${g} nicht`);
      if (n > 1 && WAREN.get(g)?.einmalig) fehler.add(`${g} ist einmalig`);
    }
    if (s.marke.ladung < 0 || s.marke.ladung > markenFassung(s)) fehler.add(`Marke ${s.marke.ladung} von ${markenFassung(s)}`);
    const f = flascheninhalt(s);
    if (f.schlucke < 0 || f.schlucke > f.hoechstens || f.staerke > 1) fehler.add(`Flasche ${JSON.stringify(f)}`);
    if (!(leben > 0 && leben <= 1)) fehler.add(`Leben ${leben}`);
    if (TECHNIKEN.reduce((n, t) => n + (s.gelernt?.includes(t.id) ? t.kosten : 0), 0) > verdient(s, QUELLEN)) fehler.add('mehr Einsicht ausgegeben als verdient');
    if (new Set(s.gelernt).size !== (s.gelernt?.length ?? 0)) fehler.add('eine Technik zweimal gelernt');
    for (const b of s.buendel ?? []) for (const [g, n] of Object.entries(b.inhalt)) if (!(n > 0) || !WAREN.get(g)?.liegtBeiTod) fehler.add(`Bündel ${g}: ${n}`);
    if (s.kleidung && !getragen(s, WAREN)) fehler.add(`trägt ${s.kleidung}, ohne es zu haben`);
    if (new Set(s.gereinigt).size !== s.gereinigt.length) fehler.add('ein Tier zweimal gereinigt');
  };
  const mitMaterial = (s: Spielstand, e: Parameters<typeof materialVonGetoeteten>[0]): Spielstand => {
    const beutel = { ...s.beutel };
    for (const [g, n] of Object.entries(materialVonGetoeteten(e))) beutel[g] = (beutel[g] ?? 0) + n;
    return { ...s, beutel };
  };
  const raste = (s: Spielstand): Spielstand => {
    let neu: Spielstand = { ...s, reviere: reviereBeiRast(WELT, REGELN, s, REGENT_VON.get(s.region!)!), marke: { ...s.marke, ...fuelleMarke(s) } };
    leben = 1;
    if (flascheninhalt(neu).schlucke !== flascheninhalt(neu).hoechstens) fehler.add('Flasche nach der Rast nicht voll');
    neu = { ...neu, ...ruhelohn(WELT, REGELN, neu)?.stand };
    if (ruhelohn(WELT, REGELN, neu)) fehler.add('Revierlohn zweimal');
    if (s.region === 'oental' && wurf() < wesen.toetet) neu = mitMaterial(neu, [{ art: 'getoetet', gegnerId: 'wegelagerer', mensch: true }]);
    // Unterwegs steht hier und da etwas, das man kennt.
    for (const o of SAMMELSTELLEN.stellen) if (o.region === s.region && wurf() < .15) neu = { ...neu, ...pfluecke(o, neu, WAREN)?.stand };
    for (const g of BEIGABEN) if (wurf() < .3) neu = { ...neu, ...gibBei(g, neu) };
    for (const g of WAREN.keys()) if (wurf() < .3) neu = { ...neu, ...ziehe(g, neu, WAREN) };
    // Je Rast höchstens ein Verhärteter.
    const v = wesen.kaempfe < 100 ? undefined : verhaerteteIn(s.region!).find(x => ![...neu.gereinigt, ...neu.besiegt, ...neu.erloest ?? []].includes(x.id));
    if (v && wurf() < wesen.toetet) neu = mitMaterial({ ...neu, besiegt: [...neu.besiegt, v.id] }, [{ art: 'getoetet', gegnerId: v.id }]);
    else if (v && wesen.toetet < 1 && (neu.beutel[REINKULTUR] ?? 0) > 0) {
      neu = { ...neu, ...(ERLOESEN_AN ? bucheErloesung(neu, v.id) : { gereinigt: [...neu.gereinigt, v.id] }), beutel: { ...neu.beutel, [REINKULTUR]: neu.beutel[REINKULTUR] - 1 } };
    }
    pruefe(neu);
    return neu;
  };

  const systeme: Systeme = {
    ...(!stumm && { sprich }),
    ohneKampf: istKleintier,
    bereite: s => {
      let neu = s;
      if (wurf() < .5) neu = { ...neu, ...hebeAuf(neu, { region: s.region!, ...ort }, WAREN.values())?.stand };
      if (leben < .5) {
        const schluck = trinke(neu, leben);
        if (schluck.art === 'getrunken') { schlucke++; leben = schluck.leben; neu = { ...neu, ...schluck.stand }; }
        // Quellwasser hebt man für die Flasche auf, bis sie fertig ist.
        const mittel = [...WAREN.values()].flatMap(g => (g.wirkung.art === 'heilung' && g.id !== 'quellwasser' ? [[g.id, g.wirkung.anteil] as const] : []));
        for (const [id, anteil] of mittel) {
          const griff = leben < .5 && wurf() < .3 ? nimm(id, anteil, neu, leben) : null;
          if (griff?.art === 'getrunken') { leben = griff.leben; neu = { ...neu, ...griff.stand }; }
        }
      }
      if (leben < .5 || markenLadung(neu) < LADUNG) neu = raste(neu);
      return neu;
    },
    nachher: (s, region, tier, ausgang) => {
      const e: Begegnung = { art: ausgang === 'erloest' ? begegnungsart() : ausgang, gegnerId: tier.id, region, x: tier.x, z: tier.z, zeit: uhr++ };
      if (!istKleintier(tier.kreatur, region)) leben = Math.max(.05, leben - wurf() * .4);
      let neu = vermerkeBegegnung({ ...mitMaterial(s, [e]), marke: { ...s.marke, ladung: markenLadung(s) - (ausgang === 'getoetet' ? 0 : LADUNG) } }, e);
      neu = { ...neu, ...vomTraeger(neu, WAREN.values())?.stand };
      // Danach gestorben: Aufwachen ist keine Rast, nur das Leben ist wieder voll.
      if (leben < .15 && wurf() < .5) { ort = { x: tier.x, z: tier.z }; neu = falle(neu, { region, ...ort }, WAREN.values(), uhr++); leben = 1; tode++; }
      pruefe(neu);
      return neu;
    },
    besuche: (s, wuerfel) => {
      let neu: Spielstand = { ...s, beutel: nimmWaffen(s, uebergabe(s)) };
      if (!ohneFunde) neu = { ...neu, ...nimmFunde(neu, FRAGMENTE, WAREN)?.stand };
      // Die Axt liegt 28 m vom Wart: Wer bei ihm war, sieht sie irgendwann.
      if (neu.auftraege['was-noch-drin-liegt'] && wuerfel() < .5) neu = { ...neu, beutel: nimmWaffen(neu, [AXT]) };
      for (let runde = 0; runde < 3; runde++) {
        const fehlt = fehlendeWaffen(neu);
        for (const w of WAFFEN) {
          if (fehlt.includes(w)) continue;
          const stufen = neu.waffenStufen ?? KEINE_STUFEN, an = waehleAngebot(w, stufen[w] ?? 0, neu.beutel);
          if (an && wuerfel() < .5) neu = { ...neu, beutel: bezahle(an, neu.beutel), waffenStufen: { ...stufen, [w]: an.stufe } };
        }
        for (const z of lernbar(neu, QUELLEN)) if (wuerfel() < .5) neu = { ...neu, ...lerne(z.id, neu, QUELLEN) };
        for (const z of sudeBei(OEKONOMIE.brauen.bei, neu)) if (wuerfel() < .5) neu = { ...neu, ...koche(z.id, neu) };
        for (const bei of new Set([...TAUSCHE.map(t => t.bei), OEKONOMIE.flasche.bei])) {
          for (const z of [...tauscheBei(bei, neu, ohneWirkung), ...ausbauBei(bei, neu)]) {
            if (wuerfel() < .5 || (ohneBuch && z.nach)) continue;
            const danach = tausche(z.id, neu, ohneWirkung) ?? baueAus(z.id, neu);
            if (danach) { tauschgeschaefte++; neu = { ...neu, ...danach }; }
          }
        }
      }
      pruefe(neu);
      return neu;
    },
    felder: ['beutel', 'marke', 'reviere', 'waffenStufen', 'getauscht', 'ruhelohn', 'flasche', 'begegnungen', 'gepflueckt', 'gebraut', 'gelernt', 'kleidung', 'buendel', 'funde', 'bewohner'],
  };
  return { ...spieleDurch(bestand, wesen, saat, undefined, undefined, systeme), fehler: [...fehler], schlucke, tauschgeschaefte, tode, reden };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  void ladeBestand().then(bestand => {
    const laeufe = Number(process.argv[2] ?? 10);
    for (const w of SPIELWEISEN) {
      const alleLaeufe = Array.from({ length: laeufe }, (_, i) => spieleAlles(bestand, w, i + 1));
      const mittel = (f: (l: Gesamtlauf) => number) => Math.round(alleLaeufe.reduce((n, l) => n + f(l), 0) / laeufe * 10) / 10;
      const offen = new Set(alleLaeufe.flatMap(l => l.offen)), rest: Record<string, number> = {};
      for (const l of alleLaeufe) for (const [g, n] of Object.entries(l.stand.beutel)) if (n) rest[g] = (rest[g] ?? 0) + n / laeufe;
      console.log(`\n${w.name}: ${laeufe} Läufe`, {
        fehler: [...new Set(alleLaeufe.flatMap(l => [...l.fehler, ...l.speicherfehler]))], offen: [...offen],
        getoetet: mittel(l => l.stand.besiegt.length), gereinigt: mittel(l => l.stand.gereinigt.length), rasten: mittel(l => l.stand.reviere.rasten),
        laeuterung: mittel(l => laeuterung(l.stand)), markenstufe: mittel(l => stufeDerMarke(l.stand)), fassung: mittel(l => markenFassung(l.stand)),
        ruhigeReviere: mittel(l => l.stand.ruhelohn?.length ?? 0),
        waffen: WAFFEN.map(x => mittel(l => l.stand.waffenStufen?.[x] ?? 0)), flasche: [mittel(l => flascheninhalt(l.stand).hoechstens), mittel(l => flascheninhalt(l.stand).staerke * 100)],
        vital: [mittel(l => vitalwerte(l.stand).leben), mittel(l => vitalwerte(l.stand).ausdauer)], techniken: mittel(l => l.stand.gelernt?.length ?? 0), einsichtUebrig: mittel(l => freieEinsicht(l.stand, QUELLEN)),
        tode: mittel(l => l.tode), buendelDraussen: mittel(l => l.stand.buendel?.length ?? 0), ohneWaffe: mittel(l => fehlendeWaffen(l.stand).length),
        schlucke: mittel(l => l.schlucke), gespraeche: mittel(l => l.reden.gespraeche), abgebrochen: mittel(l => l.reden.abgebrochen),
        imGespraech: [mittel(l => l.reden.angenommen.length), mittel(l => l.reden.abgeholt.length)], gedaechtnisKB: mittel(l => JSON.stringify(l.stand.bewohner ?? {}).length / 1024), tausch: mittel(l => l.tauschgeschaefte), enden: [...new Set(alleLaeufe.flatMap(l => [...l.enden]))],
      });
      console.log('  übrig:', Object.entries(rest).sort((x, y) => y[1] - x[1]).map(([g, n]) => `${g} ${Math.round(n * 10) / 10}`).join(', '));
    }
  });
}
