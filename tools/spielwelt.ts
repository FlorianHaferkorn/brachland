/**
 * Die Welt so, wie `RegionsSzene.tsx` sie im regulären Spiel baut, für Prüfwerkzeuge in Node (D893).
 *
 * Node kennt kein `window`, deshalb bleibt `WELTLOOK_AN` dort aus und Werkzeuge messen sonst eine Welt ohne LoD2-Dächer,
 * Bauwelt und Verfall. Hier wird die Adresse gesetzt, bevor das erste Weltmodul lädt. Je Prozess eine Region und ein Satz
 * Schalter: Die Schalter sind Konstanten der Module.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import type { Dorfaufnahme } from '../src/world/dorfteil.js';
import type { Weltdaten } from '../src/world/osm.js';

type Haus = Weltdaten['gebaeude'][number];
export type Spielwelt = Awaited<ReturnType<typeof ladeSpielwelt>>;

/** Löst die Vite-Globs in `src/data/inhalte.ts` durch dieselben Dateien auf. */
function inhaltshaken() {
  return registerHooks({
    load(url, kontext, weiter) {
      const modul = weiter(url, kontext);
      if (!url.endsWith('/src/data/inhalte.ts')) return modul;
      const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
      const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
        (_: string, _q: string, pfad: string) => {
          const ordner = new URL(pfad + '/', url);
          return 'JSON.parse(' + JSON.stringify(JSON.stringify(Object.fromEntries(readdirSync(ordner)
            .filter(n => n.endsWith('.json')).sort()
            .map(n => [pfad + '/' + n, JSON.parse(readFileSync(new URL(n, ordner), 'utf8'))])))) + ')';
        });
      return { ...modul, source };
    },
  });
}

/** Nur die Daten, auch für renderfreie Durchläufe. Je Schalterkombination ein eigener Prozess. */
export async function ladeSpielinhalte() {
  const haken = inhaltshaken();
  return import('../src/data/inhalte.js').finally(() => haken.deregister());
}

/** `schalter` hängt an der Adresse, etwa `kollaps=0`; ohne ihn gilt die Vorgabe des Spiels. */
export async function ladeSpielwelt(id: string, schalter = '') {
  Object.defineProperty(globalThis, 'location', {
    value: new URL(`http://localhost/?region=${id}&weltlook=1${schalter && '&' + schalter}`), configurable: true });
  const { FASSADEN, ORTE, REGIONEN, nachMetern } = await ladeSpielinhalte();
  const { entpackeWelt, imPolygon } = await import('../src/world/osm.js');
  const { aufsatzboden, baueHoehenfeld, baueKachelraster } = await import('../src/world/lod.js');
  const { baueGebaeude } = await import('../src/world/terrain.js');
  const { mitTorfhuettenGrundrissen } = await import('../src/world/torfhuette.js');
  const { ersetzteGebaeude, hofbauLagen, mitHofterrassen } = await import('../src/world/hofbau.js');
  const { lageDerKlause } = await import('../src/world/biberklause.js');
  const { abflussRelief } = await import('../src/world/hausabfluss.js');
  const { istMilbingerRegion } = await import('../src/world/milbingersubstanz.js');
  const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
  const { zerlegeBaender } = await import('../src/world/baender.js');
  const { HOFBAU_AN, LOD2_AN, MILBINGERMASSE_AN, MILBINGERHOF_AN, STRASSENVERFALL_AN, WELTLOOK_AN, WESTVERFALL_AN } = await import('../src/world/echt.js');
  if (!WELTLOOK_AN) throw Error('Weltstandard ist aus: Ein Weltmodul war vor ladeSpielwelt geladen');

  const region = REGIONEN.get(id);
  if (!region) throw Error('Unbekannte Region ' + id);
  const moor = id === 'fahlmoos', talwege = id === 'oental';
  const roh = entpackeWelt(JSON.parse(readFileSync(`public/world/${id}.json`, 'utf8')).welt);
  const {mitDorfumrissen,DORFHEUTE_AN}=await import('../src/world/dorfheute.js');
  let daecher: (Haus['lod2'] | null)[] | undefined;
  try { daecher = JSON.parse(readFileSync(`public/world/${id}-lod2.json`, 'utf8')); } catch { /* Region ohne Dachmaße */ }
  if (daecher?.length !== roh.gebaeude.length) daecher = undefined;
  let welt = moor ? mitTorfhuettenGrundrissen(roh) : roh;
  if (talwege && DORFHEUTE_AN && MILBINGERMASSE_AN && LOD2_AN) {
    const {PUTZHAUS}=await import('../src/world/hofzufahrt.js');
    welt=mitDorfumrissen(roh,daecher,g=>(MILBINGERHOF_AN && imPolygon([PUTZHAUS.x,PUTZHAUS.z],
      g.punkte.map(p=>nachMetern(p,roh.bbox)))) || !!(WESTVERFALL_AN && region.hausnutzung?.some(n=>imPolygon(n.ort,g.punkte))));
  }
  const rohfeld = baueHoehenfeld(welt, undefined, undefined, MILBINGERMASSE_AN ? region.nahhoehen : undefined);
  const terrassen = mitHofterrassen(rohfeld, HOFBAU_AN ? hofbauLagen(id, welt, aufsatzboden(rohfeld)) : []);
  const klause = talwege ? lageDerKlause(welt.bbox, rohfeld) : undefined;
  const abfluss = istMilbingerRegion(welt) ? abflussRelief : undefined;
  const ortsfeld = klause ? { ...terrassen, feinrelief: {
    umfasst: (x: number, z: number, r: number) => klause.relief.umfasst(x, z, r) || !!abfluss?.umfasst(x, z, r),
    versatz: (x: number, z: number) => klause.relief.umfasst(x, z, 0) ? klause.relief.versatz(x, z) : abfluss?.versatz(x, z) ?? 0,
  } } : abfluss ? { ...terrassen, feinrelief: abfluss } : terrassen;
  const strassen = STRASSENVERFALL_AN ? region.strassenkulisse : undefined;
  const wegdaten = strassen?.flatMap(s => s.wege) ?? [];
  const feld = talwege || moor
    ? { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(wegdaten.map(w => w.osmWeg)), moor) } : ortsfeld;
  const boden = aufsatzboden(feld);
  const bewohnt = [...ORTE.values()].filter(o => o.region === id && (o.art === 'bewohner' || o.art === 'zuflucht'))
    .map(o => nachMetern(o.ort, welt.bbox));

  const fassaden = [...FASSADEN.values()].filter(f => f.region === 'oental');
  const nutzungen = WESTVERFALL_AN ? region.hausnutzung : undefined;
  const ersetzt = HOFBAU_AN ? ersetzteGebaeude(id) : new Set<number>();
  /** Wie hausKachel in der Szene, mit den Eckbereichen der einzelnen Häuser für die Pufferprüfung. */
  const baueHauskachel = (indizes: number[], hausanfaenge?: number[], aufnahme?: Dorfaufnahme) => baueGebaeude(welt, boden, indizes.map(i => {
    const g = welt.gebaeude[i];
    return { ...g, lod2: daecher ? daecher[i] ?? undefined : g.lod2,
      fassade: fassaden.find(f => imPolygon(f.ort, g.punkte)) ?? null, hausnutzung: nutzungen?.find(n => imPolygon(n.ort, g.punkte)) };
  }), bewohnt, undefined, moor, hausanfaenge, aufnahme);
  const baueHaus = (i: number) => ersetzt.has(i) ? null : baueHauskachel([i]);
  const baender = () => zerlegeBaender(welt, feld, strassen && new Map(wegdaten.map(w => [w.osmWeg, w] as const)), bewohnt, moor, talwege);
  /** Grundrisse, auf denen Haus `i` wirklich steht: die Teilkörper aus LoD2, wo es sie gibt, sonst der Umriss aus OSM. */
  const umrisse = (i: number) => (MILBINGERMASSE_AN && daecher?.[i]?.koerper?.map(k => k.grundriss) || [welt.gebaeude[i].punkte])
    .map(ring => ring.map(ort => nachMetern([ort[0], ort[1]], welt.bbox)));
  return { id, region, welt, feld, boden, bewohnt, ersetzt, baueHaus, baueHauskachel, umrisse, baender, kacheln: () => baueKachelraster(feld),
    nachWelt: (ort: readonly [number, number]) => nachMetern(ort as [number, number], welt.bbox) };
}
