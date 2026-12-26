/** G-144. CPU-Begehung vom Torfstadel bis zum Gelege auf dem realen Fahlmoos-Profil. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import type { GepackteWelt, Weltdaten } from '../../src/world/osm.js';

export type Punkt = readonly [x: number, z: number];
export const abstand = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const wurzel = new URL('../../', import.meta.url);
const lies = (pfad: string): unknown => JSON.parse(readFileSync(new URL(pfad, wurzel), 'utf8'));
export const GRENZEN = Object.freeze({ ort: 7, molch: 4.5, gelege: 18, schwimmen: 1.35, waten: .3,
  gefaelle: Math.tan(40 * Math.PI / 180), tastweite: 1.4 });

let geteilteWelt: ReturnType<typeof baueMoorweg> | undefined;
/**
 * Einmal je Prozess gebaut (D880): Der Aufbau kostet rund 20 s und hängt nur von Dateien im Repo ab. Deshalb gibt
 * `entsorge` nichts frei, sonst nähme ein Test dem nächsten im selben Prozess die Welt.
 */
export const ladeMoorweg = () => geteilteWelt ??= baueMoorweg();

async function baueMoorweg() {
  // Vor dem ersten Laden der Weltmodule die reguläre Region wählen.
  Object.defineProperty(globalThis, 'location', {
    value: new URL('http://localhost/?region=fahlmoos&weltlook=1'), configurable: true,
  });
  const { Kreatur, Ort, Region, Regent } = await import('../../src/data/schema.js');
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld, aufsatzboden, hoeheAufFlaeche, baueKachelraster } = await import('../../src/world/lod.js');
  const { baueTerrain } = await import('../../src/world/terrain.js');
  const { mitTorfhuettenGrundrissen } = await import('../../src/world/torfhuette.js');
  const { hochrunstTrittboden, istHochrunst } = await import('../../src/world/hochrunst.js');
  const { hofbauLagen, mitHofterrassen } = await import('../../src/world/hofbau.js');
  const { baueFeldwegrelief } = await import('../../src/world/feldwegrelief.js');
  const { HOFBAU_AN, KOLLAPS_AN, LOD2_AN, MILBINGERMASSE_AN, STRASSENVERFALL_AN, WEGBRACHE_AN } = await import('../../src/world/echt.js');
  const { baueStrassenwuchsfeld, liesStrassenprobe } = await import('../../src/world/strassenwuchs.js');
  const { wegTest } = await import('../../src/world/props.js');
  const { propsWieSzene } = await import('../../src/world/szenenprops.js');
  // Wie die Œntal-Antrittsprobe löst Node nur die statischen Inhaltsglobs lokal auf.
  const hook = registerHooks({
    load(url, kontext, weiter) {
      const modul = weiter(url, kontext);
      if (!url.endsWith('/src/data/inhalte.ts')) return modul;
      const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
      const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
        (_: string, _quote: string, pfad: string) => {
          const ordner = new URL(pfad + '/', url);
          const namen = readdirSync(ordner).filter(name => name.endsWith('.json')).sort();
          const daten = Object.fromEntries(namen.map(name =>
            [pfad + '/' + name, JSON.parse(readFileSync(new URL(name, ordner), 'utf8'))]));
          return 'JSON.parse(' + JSON.stringify(JSON.stringify(daten)) + ')';
        });
      return { ...modul, source };
    },
  });
  const { restHindernisse, verteileSiedlungsreste } =
    await import('../../src/world/siedlungsreste.js').finally(() => hook.deregister());
  const { baueWasserKachel, baueFallKachel, baueWegKachel, zerlegeBaender } = await import('../../src/world/baender.js');
  const { trittflaeche } = await import('../../src/world/trittflaeche.js');
  const { baueKollision } = await import('../../src/spieler/kollision.js');
  const { verteileKreaturen } = await import('../../src/world/vorkommen.js');
  const { berichtigeHeimatplaetze } = await import('../../src/world/heimatplatz.js');
  const { regionaleVorkommen, vorkommenSaatId } = await import('../../src/world/vorkommen-id.js');
  const { wildZustand } = await import('../../src/spiel/heilung.js');
  const { wildbegegnungsArt } = await import('../../src/kampf/gegnerregister.js');

  const region = Region.parse(lies('content/regions/fahlmoos.json'));
  const regent = Regent.parse(lies('content/regenten/' + region.regent + '.json'));
  const torfstadel = Ort.parse(lies('content/orte/torfstadel.json'));
  const hinterauer = Ort.parse(lies('content/orte/torfhuette-stecherin.json'));
  const weltRoh = lies('public/world/fahlmoos.json') as { welt: GepackteWelt | Weltdaten };
  const welt = mitTorfhuettenGrundrissen(entpackeWelt(weltRoh.welt));
  const roh = baueHoehenfeld(welt, undefined, undefined, MILBINGERMASSE_AN ? region.nahhoehen : undefined);
  const hoefe = HOFBAU_AN ? hofbauLagen(region.id, welt, aufsatzboden(roh)) : [];
  const ortsfeld = mitHofterrassen(roh, hoefe);
  const strassen = STRASSENVERFALL_AN ? region.strassenkulisse : undefined;
  const wegdaten = strassen?.flatMap(teil => teil.wege) ?? [];
  const feld = { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(wegdaten.map(w => w.osmWeg)), true) };
  const [sued, west, nord, ost] = welt.bbox;
  const punkt = ([lat, lon]: Punkt): [number, number] => [
    ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter,
  ];
  const orte = readdirSync(new URL('content/orte/', wurzel))
    .filter(name => name.endsWith('.json')).map(name => Ort.parse(lies('content/orte/' + name)))
    .filter(o => o.region === region.id && (o.art === 'bewohner' || o.art === 'zuflucht'));
  const bewohnt = orte.map(o => punkt(o.ort));
  const wuchs = WEGBRACHE_AN ? baueStrassenwuchsfeld(welt, strassen, bewohnt,
    liesStrassenprobe(new URLSearchParams(location.search))) : undefined;
  // Der Fahlmooser Stand hat keinen gesonderten vermessenen Straßenkörper.
  assert(!wegdaten.some(weg => weg.querschnitt), 'Neue vermessene Straßenkörper in die Trittprobe aufnehmen.');
  const daecher = lies('public/world/fahlmoos-lod2.json') as (Weltdaten['gebaeude'][number]['lod2'] | null)[];
  const lod2 = LOD2_AN && daecher.length === welt.gebaeude.length ? daecher : undefined;
  const props = propsWieSzene(welt, baueTerrain(welt), feld, undefined, lod2, hoefe, wuchs);
  const hochrunst = welt.gebaeude.find(g => istHochrunst(g.art, g.punkte));
  const hochrunstBoden = hochrunst && hochrunstTrittboden(hochrunst.punkte.map(punkt), feld.hoehe);
  const kollision = baueKollision(props, welt, feld.breiteMeter, feld.tiefeMeter, undefined, !!hochrunstBoden);
  if (KOLLAPS_AN) kollision.ergaenze(restHindernisse(verteileSiedlungsreste(region.id, welt, feld, kollision)));
  const tritt = trittflaeche(feld);
  const satz = zerlegeBaender(welt, feld, strassen && new Map(wegdaten.map(w => [w.osmWeg, w] as const)), bewohnt, true, false);
  const wegprobe = wegTest(welt, feld, false);
  const { baueNahwasser } = await import('../../src/world/wehrwasser.js');
  const kacheln = baueKachelraster(feld);
  const lot = baueNahwasser(region.id, feld, kacheln);
  assert(lot, 'Nahwasserlot im Fahlmoos fehlt');
  const baender = new Map<string, ReturnType<typeof baueWasserKachel>>();
  const faelle = new Map<string, ReturnType<typeof baueFallKachel>>();
  const netze = kacheln.flatMap(kachel => {
    const id = kachel.ix + ':' + kachel.iz;
    baender.set(id, baueWasserKachel(feld, satz, kachel, 0));
    faelle.set(id, baueFallKachel(feld, satz, kachel, 0));
    const netz = baueWegKachel(feld, satz, kachel, 0, true, wuchs?.aufgabeFuer);
    return netz ? [netz] : [];
  });
  lot.zeige(baender, faelle);
  tritt.anmelden(netze);
  if (hochrunstBoden) tritt.anmelden([hochrunstBoden], true);
  const kreaturen = readdirSync(new URL('content/creatures/', wurzel)).filter(n => n.endsWith('.json')).sort()
    .map(n => Kreatur.parse(lies('content/creatures/' + n))).filter(k => region.kreaturen.includes(k.id));
  const raster = welt.aufloesung - 1;
  const vorkommen = regionaleVorkommen(berichtigeHeimatplaetze(verteileKreaturen(welt, kreaturen,
    (i, j) => [(j / raster - .5) * feld.breiteMeter, (i / raster - .5) * feld.tiefeMeter],
    (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter), welt, feld), region.id);
  const molche = vorkommen.filter(v => v.kreatur === 'myzelmolch'
    && wildbegegnungsArt(v.kreatur, region.id,
      wildZustand(vorkommenSaatId(v.id), regent.befall, false) === 'befallen', false, false) === 'myzelmolch')
    .map(({ id, position: [x, , z] }) => ({ id, punkt: [x, z] as Punkt }));
  const winkel = (hinterauer.blick ?? 0) * Math.PI / 180;
  const gang = hinterauer.gang ?? 0;
  const huette = punkt(hinterauer.ort), stadel = punkt(torfstadel.ort);
  const [aufwachX, aufwachZ] = torfstadel.aufwachen ?? [2, 2];
  // Derselbe Endknoten wie im bestehenden Torfweg an der Stadelzufahrt.
  const zufahrt = welt.wege[65];
  assert(zufahrt?.art === 'track');
  const start = zufahrt.punkte.map(punkt).find(p => abstand(p, [-537.3, 580.5]) < .3);
  assert(start && abstand(start, stadel) < GRENZEN.ort, 'Anschluss des vorhandenen Torfwegs fehlt.');
  return { stadel, start, aufwachen: [stadel[0] + aufwachX, stadel[1] + aufwachZ] as Punkt, huette,
    huettengang: [huette[0] - Math.sin(winkel) * gang, huette[1] - Math.cos(winkel) * gang] as Punkt,
    gelege: punkt(regent.ort), molche, vorkommen, kollision, breite: feld.breiteMeter, tiefe: feld.tiefeMeter,
    kacheln, baender, faelle, lot, punkt,
    bettTiefe: (p: Punkt) => feld.wasserTiefe(...p),
    wasser(p: Punkt) {
      const probe = lot.messe(p[0], p[1], tritt.hoehe(...p));
      assert(probe, 'Kein bestätigtes Nahwasser an ' + p);
      return probe.watTiefe;
    },
    hoehe: (p: Punkt) => tritt.hoehe(...p), aufWeg: (p: Punkt) => wegprobe(...p),
    bestand: { props: props.length, hindernisse: kollision.anzahl, grundrisse: kollision.gebaeude, wegnetze: netze.length },
    entsorge() {},
    };
}

export type Moorwelt = Awaited<ReturnType<typeof ladeMoorweg>>;

export interface Moorabschnitt {
  id: string;
  art: 'ort' | 'molch' | 'regent';
  von: number;
  bis: number;
}
export interface Moorroute {
  punkte: readonly Punkt[];
  abschnitte: readonly Moorabschnitt[];
}

const SCHRITT_M = .20;
const RAND_M = .55;
const SPUREN = [-RAND_M, -RAND_M / 2, 0, RAND_M / 2, RAND_M];

export function messeMoorsegment(welt: Moorwelt, a: Punkt, b: Punkt) {
  const meter = abstand(a, b);
  assert(meter > 0, 'Wegsegment ohne Bewegung');
  const dx = (b[0] - a[0]) / meter, dz = (b[1] - a[1]) / meter;
  const n = Math.ceil(meter / SCHRITT_M);
  const daten = { meter, proben: 0, schub: 0, tiefe: 0, steigung: 0, trittHub: 0, watMeter: 0, wegMeter: 0 };
  for (const rand of SPUREN) {
    let letzterY: number | undefined;
    for (let i = 0; i <= n; i++) {
      const weg = meter * i / n;
      const p: Punkt = [a[0] + dx * weg - dz * rand, a[1] + dz * weg + dx * rand];
      assert(Math.abs(p[0]) <= welt.breite / 2 - 1.5 && Math.abs(p[1]) <= welt.tiefe / 2 - 1.5,
        'Weg berührt die Regionsklemme');
      const sohle = welt.hoehe(p);
      const tiefe = welt.wasser(p);
      const tatsache = welt.kollision.schiebeRaus(...p);
      assert([sohle, tiefe, ...tatsache].every(Number.isFinite), 'Geländeprobe ohne endliche Messung');
      daten.proben++;
      daten.schub = Math.max(daten.schub, abstand(p, tatsache));
      daten.tiefe = Math.max(daten.tiefe, tiefe);
      if (letzterY !== undefined) daten.trittHub = Math.max(daten.trittHub, Math.abs(sohle - letzterY));
      letzterY = sohle;
      if (i === n) continue;
      const voraus: Punkt = [p[0] + dx * GRENZEN.tastweite, p[1] + dz * GRENZEN.tastweite];
      const vorhoehe = welt.hoehe(voraus);
      assert(Number.isFinite(vorhoehe), 'Tastpunkt ohne Geländehöhe');
      daten.steigung = Math.max(daten.steigung, (vorhoehe - sohle) / GRENZEN.tastweite);
      if (!rand && tiefe >= GRENZEN.waten) daten.watMeter += meter / n;
      if (!rand && welt.aufWeg(p)) daten.wegMeter += meter / n;
    }
  }
  return daten;
}

function segmentabstand(p: Punkt, a: Punkt, b: Punkt) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return abstand(p, [a[0] + dx * t, a[1] + dz * t]);
}

export function pruefeMoorweg(welt: Moorwelt, route: Moorroute, verbraucht: ReadonlySet<string> = new Set()) {
  const { punkte, abschnitte } = route;
  assert(punkte.length >= 2 && punkte.every(p => p.length === 2 && p.every(Number.isFinite)), 'Ungültige Stützpunkte');
  assert(abstand(punkte[0], welt.start) < .05, 'Der Abschnitt beginnt am Endknoten des vorhandenen Torfwegs');
  assert.deepEqual(abschnitte.map(a => a.art), ['ort', 'molch', 'molch', 'ort', 'regent'], 'Falsche Reihenfolge der Halte');
  assert.equal(new Set(abschnitte.filter(a => a.art === 'molch').map(a => a.id)).size, 2, 'Zwei individuelle Molche erforderlich');
  const erreichbar = lies('content/fahlmoos-zuwanderung.json') as { erreichbar: readonly string[] };
  const erledigteMolche = new Set(verbraucht);
  let am = 0;
  const lauf = abschnitte.map(a => {
    assert(a.von === am && Number.isInteger(a.bis) && a.bis > am && a.bis < punkte.length,
      'Offener Abschnittsübergang bei ' + a.id);
    const molch = a.art === 'molch' ? welt.molche.find(m => m.id === a.id) : undefined;
    if (a.art === 'molch') {
      assert(molch && erreichbar.erreichbar.includes(a.id) && !erledigteMolche.has(a.id), 'Molch fehlt, ist verbraucht oder unbefallen: ' + a.id);
    } else {
      assert.equal(a.id, a.art === 'ort' ? 'torfhuette-stecherin' : 'brutmutter');
    }
    const anker = molch?.punkt ?? (a.art === 'ort' ? welt.huette : welt.gelege);
    const ausloeserRadius = a.art === 'ort' ? GRENZEN.ort : a.art === 'molch' ? GRENZEN.molch : GRENZEN.gelege;
    const haltpunkt = punkte[a.bis];
    const distanz = Math.max(abstand(haltpunkt, anker), a.art === 'ort' ? abstand(haltpunkt, welt.huettengang) : 0);
    assert(distanz + RAND_M < ausloeserRadius, 'Aktionsradius am Halt verfehlt: ' + a.id);

    const sums = { meter: 0, proben: 0, schub: 0, tiefe: 0, steigung: 0, trittHub: 0, watMeter: 0, wegMeter: 0 };
    const beruehrte = new Map<string, number>();
    for (let i = am; i < a.bis; i++) {
      const p = punkte[i], q = punkte[i + 1];
      const m = messeMoorsegment(welt, p, q);
      assert(m.schub <= 1e-5, 'Kollision vor Wegpunkt ' + (i + 1));
      assert(m.tiefe < GRENZEN.schwimmen, 'Schwimmstrecke vor Wegpunkt ' + (i + 1));
      assert(m.steigung < GRENZEN.gefaelle, 'Steigung sperrt die Gehbewegung vor Wegpunkt ' + (i + 1));
      sums.meter += m.meter; sums.proben += m.proben; sums.watMeter += m.watMeter; sums.wegMeter += m.wegMeter;
      for (const name of ['schub', 'tiefe', 'steigung', 'trittHub'] as const) sums[name] = Math.max(sums[name], m[name]);
      for (const tier of welt.molche) {
        if (tier.id === a.id || erledigteMolche.has(tier.id)) continue;
        const d = segmentabstand(tier.punkt, p, q);
        if (d <= 17.5 && d < (beruehrte.get(tier.id) ?? Infinity)) beruehrte.set(tier.id, d);
      }
    }
    am = a.bis;
    if (molch) erledigteMolche.add(molch.id);
    const moeglicheBegegnungen = [...beruehrte].map(([id, abstand]) => ({ id, abstand })).sort((a, b) => a.abstand - b.abstand);
    return { ...a, anker, ausloeserRadius, haltpunkt, distanz, ...sums, moeglicheBegegnungen };
  });
  assert.equal(am, punkte.length - 1, 'Lose Wegpunkte nach dem letzten Halt');
  const blick = Math.atan2(punkte[0][0] - punkte[1][0], punkte[0][1] - punkte[1][1]);
  return { start: punkte[0], blick, punkte, abschnitte: lauf,
    meter: lauf.reduce((summe, a) => summe + a.meter, 0),
    proben: lauf.reduce((summe, a) => summe + a.proben, 0), bestand: welt.bestand };
}

export function ladeMoorroute(): Moorroute {
  return lies('tools/mess/moorweg-punkte.json') as Moorroute;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const welt = await ladeMoorweg();
  try {
    console.log(JSON.stringify(pruefeMoorweg(welt, ladeMoorroute()), null, 2));
  } finally { welt.entsorge(); }
}
