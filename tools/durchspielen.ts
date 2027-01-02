/**
 * Durchspieler (D881): spielt Aufträge, Regenten und Enden aller Regionen mit den Regeln des Spiels durch.
 *
 * Frage: Kann sich jemand mit erlaubten Zügen den Weg verbauen? Jeder Lauf zieht zufällige Züge mit einem eigenen
 * Wesen (jagt, reinigt, heilt zuerst …). Danach versucht `raeumeAuf` alles nachzuholen, was noch offen ist. Was dann
 * noch fehlt, ist eine Sackgasse. Nach jedem Abschnitt läuft der Stand durch Speichern und Laden.
 *
 * Nicht enthalten: Wege, Kollision, Kampfausgang und Zeit. Fundstücke gelten als erreichbar (das prüfen die Wegtests),
 * Kämpfe als gewonnen. Wegelager sind nach ihrer Ruhe wieder besetzt; wer darauf warten muss, steht in `wartet`.
 *
 *     npx tsx tools/durchspielen.ts [Läufe] [--stueck]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Auftrag, Enden, Fragment, Kreatur, Regent, Region, Stueck } from '../src/data/schema.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { auftragstiereAus, giltAuftrag, wirdGereinigt, type Auftragstiere } from '../src/spiel/aufnahmebruecke.js';
import { lage, type Lage as Auftragslage, type Taten } from '../src/spiel/auftraege.js';
import { auftragstatenAus } from '../src/spiel/auftragstaten.js';
import { endenImAschefeld, endenlage } from '../src/spiel/enden.js';
import { bucheErloesung, nurErloesbar } from '../src/spiel/erloesung.js';
import { fehlende, regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
const alle = <T>(ordner: string, schema: { parse: (x: unknown) => T }): T[] =>
  readdirSync(new URL(`../content/${ordner}/`, import.meta.url)).filter(n => n.endsWith('.json')).sort()
    .map(n => schema.parse(lies(`content/${ordner}/${n}`)));

export const AUFTRAEGE = alle('auftraege', Auftrag);
/** Wie `inhalte.ts` mit `?stueck=1`: Der Eimer kommt zu den Aufträgen am Bach hinzu. */
const STUECK = Stueck.parse(lies('content/stueck/der-eimer.json'));
export const AUFTRAEGE_IM_STUECK = [STUECK.auftrag, ...AUFTRAEGE];
const FRAGMENTE = alle('fragmente', Fragment), KREATUREN = new Map(alle('creatures', Kreatur).map(k => [k.id, k]));
const REGENTEN = new Map(alle('regenten', Regent).map(r => [r.region, r]));
/** Wie in `main.tsx`. */
const TEAM_MAX = Number(readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8').match(/TEAM_MAX = (\d+)/)![1]);
/** Mit dem Aschefeld (ADR-0023); ohne den Schalter gelten die Enden aus `ENDEN_VORGABE`. */
const ENDEN_VORGABE = Enden.parse(lies('content/enden.json')), ENDEN = endenImAschefeld(ENDEN_VORGABE);
export const REGIONEN = [...REGENTEN.keys()].sort().reverse();

export interface Tier { id: string; kreatur: string; x: number; z: number; mutation?: number }
export type Bestand = Readonly<Record<string, readonly Tier[]>>;

/** Die Tiere aller Karten, wie die Szene sie setzt. */
export async function ladeBestand(): Promise<Bestand> {
  if (!('location' in globalThis)) Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/') });
  const [{ entpackeWelt }, { baueHoehenfeld, hoeheAufFlaeche }, { verteileKreaturen }, { regionaleVorkommen }] = await Promise.all([
    import('../src/world/osm.js'), import('../src/world/lod.js'), import('../src/world/vorkommen.js'), import('../src/world/vorkommen-id.js')]);
  return Object.fromEntries(REGIONEN.map(id => {
    const region = Region.parse(lies(`content/regions/${id}.json`));
    const welt = entpackeWelt(lies(`public/world/${id}.json`).welt);
    const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), r = welt.aufloesung - 1;
    const tiere = verteileKreaturen(welt, [...KREATUREN.values()].filter(k => region.kreaturen.includes(k.id)),
      (i, j) => [(j / r - .5) * feld.breiteMeter, (i / r - .5) * feld.tiefeMeter],
      (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter);
    return [id, regionaleVorkommen(tiere, id).map(v => ({ id: v.id, kreatur: v.kreatur, x: v.position[0], z: v.position[2], mutation: v.mutation }))];
  }));
}

/** Begleittiere der Wegelager im Œntal, gelesen aus `main.tsx`. */
export const LAGER = [...readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8').match(/const WEGELAGER[\s\S]*?\n\];/)![0]
  .matchAll(/id: '([\w-]+)'.*?bei: '([\w-]+)', versatz: \[(-?\d+), (-?\d+)\], aufstellung: \[([^\]]*)\]/g)]
  .map(m => {
    const aufstellung = [...m[5].matchAll(/'(\w+)'/g)].map(x => x[1]);
    return { id: m[1], bei: m[2], x: Number(m[3]), z: Number(m[4]), aufstellung,
      tiere: aufstellung.map(art => KREATUR_DER_ART[art]).filter(Boolean) };
  });

export interface Wesen {
  name: string;
  /** Anteil der Kämpfe, die mit dem Tod enden; der Rest wird gereinigt, wo die Regeln es erlauben. */
  toetet: number;
  /** Anteil der Fänge in Rundenkämpfen, wo sie erlaubt sind. */
  faengt: number;
  /** Wie der Regent endet: besiegt, direkt gereinigt oder je nach Saat. */
  regent: 'sieg' | 'reinigen' | 'zufall';
  /** Kämpfe vor dem Aufräumen und Reihenfolge der Züge. */
  kaempfe: number;
  zuerst?: 'heilen' | 'jagen';
}

export const WESEN: readonly Wesen[] = [
  { name: 'heilt zuerst', toetet: 0, faengt: 0, regent: 'reinigen', kaempfe: 0, zuerst: 'heilen' },
  { name: 'jagt alles', toetet: 1, faengt: 0, regent: 'sieg', kaempfe: 2500, zuerst: 'jagen' },
  { name: 'reinigt alles', toetet: 0, faengt: 1, regent: 'reinigen', kaempfe: 2500, zuerst: 'jagen' },
  { name: 'streift umher', toetet: .5, faengt: .3, regent: 'zufall', kaempfe: 120 },
  { name: 'eilt durch', toetet: .5, faengt: 0, regent: 'zufall', kaempfe: 4 },
];

/** Was neben Aufträgen und Regenten noch am Spielstand schreibt (D902, `tools/gesamtlauf.ts`). */
export interface Systeme {
  /** Nimmt dieses befallene Tier die Marke ohne Kampf an? */
  ohneKampf: (kreatur: string, region: string) => boolean;
  /** Vor dem Reinigen: genug Ladung und Leben besorgen. */
  bereite: (stand: Spielstand) => Partial<Spielstand>;
  /** Ein Tier ist erledigt; `besiegt` und `gereinigt` stehen schon im Stand. */
  nachher: (stand: Spielstand, region: string, tier: Tier, ausgang: 'getoetet' | 'gereinigt' | 'erloest') => Partial<Spielstand>;
  /** Eine Runde durch die Siedlung. */
  besuche: (stand: Spielstand, wuerfel: () => number) => Partial<Spielstand>;
  /** D1103: Den Geber ansprechen, bevor das Ortsfenster drankommt. `fenster`: Darf man danach im Fenster annehmen und abholen? */
  sprich?: (stand: Spielstand, geber: string, lageVon: (id: string, stand: Spielstand) => Auftragslage) => { stand: Partial<Spielstand>; fenster: boolean };
  /** Was außer den Taten nach dem Laden gleich sein muss. */
  felder: readonly (keyof Spielstand)[];
}

export interface Lauf {
  stand: Spielstand;
  /** Nicht mehr abschließbare Aufträge. */
  offen: string[];
  /** Aufträge, die nur noch über wieder besetzte Wegelager gehen, mit der Zahl der Wartezeiten. */
  wartet: Record<string, number>;
  /** Enden, die in diesem Lauf irgendwann offenstanden. */
  enden: Set<string>;
  /** Dasselbe ohne Schalter, mit der Entscheidung am Steigrohr. */
  endenVorgabe: Set<string>;
  /** Unterschiede nach Speichern und Laden. */
  speicherfehler: string[];
}

/** So, wie es in der Datei steht. */
const roh = (x: unknown): unknown => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function spieleDurch(bestand: Bestand, wesen: Wesen, saat: number,
  tatenAus: (region: string, stand: Spielstand) => Taten = auftragstatenAus, auftraege: readonly Auftrag[] = AUFTRAEGE, systeme?: Systeme): Lauf {
  const wuerfel = zufall(saat);
  const waehle = <T>(liste: readonly T[]): T => liste[Math.floor(wuerfel() * liste.length)];
  const lauf: Lauf = { stand: { ...structuredClone(LEERER_STAND), region: 'oental' }, offen: [], wartet: {}, enden: new Set(), endenVorgabe: new Set(), speicherfehler: [] };
  const weg = new Set<string>();
  let fang = 0, uhr = 1;
  const aendere = (neu: Partial<Spielstand>) => { lauf.stand = { ...lauf.stand, ...neu }; };

  const lagen = (region: string) => {
    const t = tatenAus(region, lauf.stand);
    return auftraege.filter(a => a.region === region).map(a => ({ a, lage: lage(a, lauf.stand.auftraege, t) }));
  };
  /** Bei allen Bewohnern der Region annehmen und abholen, bis sich nichts mehr bewegt. */
  const besuche = (region: string, auswahl: () => boolean = () => true) => {
    for (let bewegt = true; bewegt;) {
      bewegt = false;
      for (const { a, lage: vorher } of lagen(region)) {
        if ((vorher !== 'offen' && vorher !== 'erfuellt') || !auswahl()) continue;
        let l: Auftragslage = vorher;
        if (systeme?.sprich) {
          const lageVon = (id: string, s: Spielstand) => lage(auftraege.find(x => x.id === id)!, s.auftraege, tatenAus(region, s));
          const r = systeme.sprich(lauf.stand, a.geber, lageVon);
          aendere(r.stand);
          l = lageVon(a.id, lauf.stand);
          if (l !== vorher) bewegt = true;
          if (!r.fenster || (l !== 'offen' && l !== 'erfuellt')) continue;
        }
        const beutel = { ...lauf.stand.beutel };
        if (l === 'erfuellt') for (const [id, n] of Object.entries(a.belohnung)) beutel[id] = (beutel[id] ?? 0) + n;
        aendere({ beutel, auftraege: { ...lauf.stand.auftraege, [a.id]: l === 'offen' ? 'angenommen' : 'abgeholt' } });
        bewegt = true;
      }
    }
    if (systeme) aendere(systeme.besuche(lauf.stand, wuerfel));
  };
  const geheilt = (region: string) => lauf.stand.geheilt.includes(REGENTEN.get(region)!.id);
  const befallen = (region: string, id: string) => !geheilt(region)
    && wildZustand(vorkommenSaatId(id), REGENTEN.get(region)!.befall, false) === 'befallen';
  const auftragstiere = (region: string) => auftragstiereAus(auftraege.filter(a => a.region === region), lauf.stand.auftraege);

  /** Ein Kampf nach den Regeln der Welt. Falsch, wenn das Tier sich gerade nicht stellt. */
  const kaempfe = (region: string, tier: Tier, gejagt: Auftragstiere, vorbereitung: boolean, tod: boolean): boolean => {
    if (weg.has(tier.id)) return false;
    const krank = befallen(region, tier.id);
    const art = wildbegegnungsArt(tier.kreatur, region, krank, vorbereitung, giltAuftrag(gejagt, tier.kreatur, krank));
    const jagd = gejagt.jagd.has(tier.kreatur), klein = !!systeme && !vorbereitung && systeme.ohneKampf(tier.kreatur, region);
    // D904: Ein Auftragstier, das nur weg soll, läuft davon. Wer lieber reinigt, reinigt.
    if (klein && jagd && (tod || !krank)) {
      weg.add(tier.id); aendere({ vertrieben: [...lauf.stand.vertrieben ?? [], tier.id] });
      return true;
    }
    const ohneKampf = klein && krank;
    // D1802 (Vorgabe): Diese Stufe rettet die Marke nicht. Im Rundenkampf bleibt dann nur der Rückzug.
    const erloest = !tod && nurErloesbar({ id: tier.id, mutation: tier.mutation ?? 0, ursprung: KREATUREN.get(tier.kreatur)?.ursprung }, krank);
    if (erloest && !ohneKampf && (!art || art === 'runde')) return false;
    if ((!art && !ohneKampf) || (ohneKampf && tod)) return false;
    weg.add(tier.id);
    if (systeme) aendere(systeme.bereite(lauf.stand));
    const gefangen = lauf.stand.gefangen.length;
    if (erloest) {
      aendere(bucheErloesung(lauf.stand, tier.id));
      if (systeme) aendere(systeme.nachher(lauf.stand, region, tier, 'erloest'));
      return true;
    }
    if (ohneKampf) aendere({ gereinigt: [...lauf.stand.gereinigt, tier.id] });
    else if (art === 'runde' && !tod) {
      if (wirdGereinigt(gejagt, tier.kreatur, krank)) aendere({ gereinigt: [...lauf.stand.gereinigt, tier.id] });
      else if (vorbereitung && KREATUREN.get(tier.kreatur)!.fangbar && fang < TEAM_MAX - 1) {
        fang++; // Ein Platz gehört dem Starter; freilassen lässt sich keines.
        aendere({ gefangen: [...lauf.stand.gefangen, tier.id] });
      } else { weg.delete(tier.id); return false; } // Rückzug, das Tier bleibt.
    } else if (tod) aendere({ besiegt: [...lauf.stand.besiegt, tier.id] });
    else aendere({ gereinigt: [...lauf.stand.gereinigt, tier.id] });
    if (systeme && lauf.stand.gefangen.length === gefangen) aendere(systeme.nachher(lauf.stand, region, tier, tod ? 'getoetet' : 'gereinigt'));
    return true;
  };
  const regent = (region: string, wie: 'sieg' | 'reinigen' | 'umschreiben') => {
    const r = REGENTEN.get(region)!;
    if (!regentenAktionen(r, lauf.stand, false).includes(wie === 'sieg' ? 'stellen' : wie)) return;
    const neu = regentenfortschritt(r, lauf.stand, wie);
    if (neu) aendere(neu);
  };
  const lese = (region: string, anteil = 1) => aendere({ fragmente: [...new Set([...lauf.stand.fragmente, ...(auftraege.some(a => a.id === STUECK.auftrag.id) && region === STUECK.region ? STUECK.fragmente.map(f => f.id) : []),
    ...FRAGMENTE.filter(f => f.region === region && wuerfel() < anteil).map(f => f.id)])] });
  const pruefeEnden = () => {
    for (const e of endenlage(ENDEN, lauf.stand)) if (e.offen) lauf.enden.add(e.ende.id);
    for (const e of endenlage(ENDEN_VORGABE, lauf.stand)) if (e.offen) lauf.endenVorgabe.add(e.ende.id);
  };
  const speichere = () => {
    const r = importiere(exportiere(lauf.stand).text, ergaenzeStand);
    if (!r.ok) { lauf.speicherfehler.push(r.grund); return; }
    for (const region of REGIONEN) {
      const vorher = JSON.stringify(lagen(region).map(e => e.lage));
      const alt = lauf.stand;
      lauf.stand = r.stand;
      if (JSON.stringify(lagen(region).map(e => e.lage)) !== vorher) lauf.speicherfehler.push('Auftragslage ändert sich in ' + region);
      if (JSON.stringify([alt.besiegt, alt.gereinigt, alt.gefangen, alt.geheilt, alt.regenten, alt.erloest ?? []].map(l => [...l].sort()))
        !== JSON.stringify([r.stand.besiegt, r.stand.gereinigt, r.stand.gefangen, r.stand.geheilt, r.stand.regenten, r.stand.erloest ?? []].map(l => [...l].sort()))) {
        lauf.speicherfehler.push('Taten ändern sich');
      }
      for (const f of systeme?.felder ?? []) {
        // Gleich heißt gleicher Inhalt; die Reihenfolge der Schlüssel darf der Prüfer beim Laden ordnen.
        if (!isDeepStrictEqual(roh(alt[f]), roh(r.stand[f]))) lauf.speicherfehler.push(`${f} ändert sich`);
      }
    }
  };
  /** Die Proben sammeln und den Regenten so früh wie möglich reinigen; nichts sonst. */
  const heileSofort = (region: string) => {
    const r = REGENTEN.get(region)!, noetig = new Set<string>();
    const nimm = (id: string) => { const a = auftraege.find(x => x.id === id)!; noetig.add(id); if (a.vorher) nimm(a.vorher); };
    for (const a of auftraege) if (a.region === region && a.ziel.art !== 'regent' && r.reinkulturen.some(k => a.belohnung[k])) nimm(a.id);
    for (let runde = 0; runde < 6 && !geheilt(region); runde++) {
      for (const { a, lage: l } of lagen(region)) {
        if (!noetig.has(a.id)) continue;
        if (l === 'offen') aendere({ auftraege: { ...lauf.stand.auftraege, [a.id]: 'angenommen' } });
        const ziel = a.ziel;
        if (ziel.art === 'finde') aendere({ fragmente: [...new Set([...lauf.stand.fragmente, ziel.fragment])] });
        if (ziel.art === 'reinige') {
          let n = 0;
          for (const t of bestand[region]) if (n < ziel.anzahl && t.kreatur === ziel.kreatur && kaempfe(region, t, auftragstiere(region), false, false)) n++;
        }
        if (l === 'erfuellt') {
          const beutel = { ...lauf.stand.beutel };
          for (const [id, m] of Object.entries(a.belohnung)) beutel[id] = (beutel[id] ?? 0) + m;
          aendere({ beutel, auftraege: { ...lauf.stand.auftraege, [a.id]: 'abgeholt' } });
        }
      }
      regent(region, 'reinigen');
      // D1802: Direkt reinigen geht nicht mehr. Der früheste Weg ist dann, ihn mit allen Proben im Beutel zu stellen.
      if (!geheilt(region) && !fehlende(r, lauf.stand).length) { regent(region, 'sieg'); regent(region, 'umschreiben'); }
    }
  };
  /** Alles nachholen, was noch geht. */
  const raeumeAuf = (region: string) => {
    lese(region);
    for (let runde = 0; runde < 12; runde++) {
      besuche(region);
      const offene = lagen(region).filter(e => e.lage === 'angenommen');
      if (!offene.length) break;
      for (const { a } of offene) {
        const z = a.ziel;
        if (z.art === 'regent') regent(region, wesen.regent === 'reinigen' ? 'reinigen' : 'sieg');
        if (z.art === 'regent') regent(region, 'sieg');
        if (z.art === 'heile') { pruefeEnden(); regent(region, 'reinigen'); regent(region, 'umschreiben'); }
        if (z.art !== 'besiege' && z.art !== 'reinige') continue;
        const erledigt = () => lage(a, lauf.stand.auftraege, tatenAus(region, lauf.stand)) !== 'angenommen';
        const gejagt = auftragstiere(region);
        for (const t of bestand[region]) {
          if (erledigt()) break;
          if (t.kreatur === z.kreatur) kaempfe(region, t, gejagt, false, z.art === 'besiege');
        }
        const lager = region === 'oental' ? LAGER.filter(l => l.tiere.includes(z.kreatur)) : [];
        for (let n = 0; lager.length && !erledigt() && n < 20; n++) {
          const id = `${z.kreatur}:${lager[n % lager.length].id}:2:${uhr++}`;
          aendere(z.art === 'besiege' ? { besiegt: [...lauf.stand.besiegt, id] } : { gereinigt: [...lauf.stand.gereinigt, id] });
          // Das erste Treffen je Lager kostet keine Wartezeit.
          if (n >= lager.length) lauf.wartet[a.id] = (lauf.wartet[a.id] ?? 0) + 1;
        }
      }
    }
  };

  for (const region of REGIONEN) {
    aendere({ region });
    if (wesen.zuerst === 'heilen') heileSofort(region);
    else {
      lese(region, wuerfel());
      besuche(region, () => wesen.zuerst === 'jagen' || wuerfel() < .6);
      const tiere = [...bestand[region]].sort((x, y) => x.id < y.id ? -1 : 1);
      const gejagt = auftragstiere(region);
      for (let n = 0; n < wesen.kaempfe; n++) {
        const tier = wesen.zuerst === 'jagen' ? tiere[n] : waehle(tiere);
        if (!tier) break;
        kaempfe(region, tier, gejagt, !lauf.stand.regenten.includes(REGENTEN.get(region)!.id) && wuerfel() < wesen.faengt, wuerfel() < wesen.toetet);
      }
      besuche(region, () => wuerfel() < .7);
      const wie = wesen.regent === 'zufall' ? wuerfel() < .5 ? 'sieg' : 'reinigen' : wesen.regent;
      if (wuerfel() < .7) regent(region, wie);
      if (wuerfel() < .3) regent(region, 'umschreiben');
    }
    pruefeEnden();
    speichere();
  }
  for (const region of [...REGIONEN].reverse()) { aendere({ region }); raeumeAuf(region); pruefeEnden(); speichere(); }
  lauf.offen = REGIONEN.flatMap(region => lagen(region).filter(e => e.lage !== 'abgeholt').map(e => `${e.a.id} (${e.lage})`));
  return lauf;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  void ladeBestand().then(bestand => {
    const laeufe = Number(process.argv[2] ?? 40), auftraege = process.argv.includes('--stueck') ? AUFTRAEGE_IM_STUECK : AUFTRAEGE;
    for (const w of WESEN) {
      const offen: Record<string, number> = {}, wartet: Record<string, number> = {}, enden: Record<string, number> = {}, fehler = new Set<string>();
      for (let s = 1; s <= laeufe; s++) {
        const l = spieleDurch(bestand, w, s, undefined, auftraege);
        for (const id of l.offen) offen[id] = (offen[id] ?? 0) + 1;
        for (const [id, n] of Object.entries(l.wartet)) wartet[id] = Math.max(wartet[id] ?? 0, n);
        for (const e of l.enden) enden[e] = (enden[e] ?? 0) + 1;
        l.speicherfehler.forEach(f => fehler.add(f));
      }
      console.log(`${w.name}: ${laeufe} Läufe`, { offen, wartet, enden, speicherfehler: [...fehler] });
    }
  });
}
