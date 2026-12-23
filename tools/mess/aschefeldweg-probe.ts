/**
 * G-200. Sucht im Aschefeld den Fußweg vom Ankunftsort zu jedem Ort, Fundstück und zum Werksleib (D891).
 *
 *   node --import tsx tools/mess/aschefeldweg-probe.ts [--gegenprobe]
 *
 * Gleiche Weltabfragen und Grenzen wie `moorweg-probe.ts`, aber Wasser nur aus dem Bettprofil des Höhenfelds.
 * Kein Nachweis für den Browser. Endet mit 1, wenn ein Ziel nicht zu Fuß erreichbar ist.
 * `--gegenprobe` zählt Hindernisse und tiefes Wasser und verlangt, dass Mauer und tiefes Wasser den Weg sperren.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import type { Weltdaten } from '../../src/world/osm.js';
import { laenge, sucheWeg, type Gehwelt } from './wegsuche.js';

type Punkt = readonly [number, number];
const wurzel = new URL('../../', import.meta.url);
const lies = (pfad: string): unknown => JSON.parse(readFileSync(new URL(pfad, wurzel), 'utf8'));
const REGION = 'aschefeld';
const ANKUNFT = 'blockstelle';
const RADIUS = { orte: 7, fragmente: 4, regent: 18 } as const;

export async function ladeAschefeld() {
  Object.defineProperty(globalThis, 'location', {
    value: new URL('http://localhost/?region=aschefeld&aschefeld=1&weltlook=1'), configurable: true,
  });
  const hook = registerHooks({
    load(url, kontext, weiter) {
      const modul = weiter(url, kontext);
      if (!url.endsWith('/src/data/inhalte.ts')) return modul;
      const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
      const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
        (_: string, _q: string, pfad: string) => {
          const ordner = new URL(pfad + '/', url);
          const daten = Object.fromEntries(readdirSync(ordner).filter(n => n.endsWith('.json')).sort()
            .map(n => [pfad + '/' + n, JSON.parse(readFileSync(new URL(n, ordner), 'utf8'))]));
          return 'JSON.parse(' + JSON.stringify(JSON.stringify(daten)) + ')';
        });
      return { ...modul, source };
    },
  });
  const { restHindernisse, verteileSiedlungsreste } =
    await import('../../src/world/siedlungsreste.js').finally(() => hook.deregister());
  const { Ort, Region, Regent } = await import('../../src/data/schema.js');
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld, aufsatzboden, hoeheAufFlaeche } = await import('../../src/world/lod.js');
  const { baueTerrain } = await import('../../src/world/terrain.js');
  const { hofbauLagen, mitHofterrassen } = await import('../../src/world/hofbau.js');
  const { HOFBAU_AN, KOLLAPS_AN } = await import('../../src/world/echt.js');
  const { wegTest } = await import('../../src/world/props.js');
  const { propsWieSzene } = await import('../../src/world/szenenprops.js');
  const { baueKollision } = await import('../../src/spieler/kollision.js');

  const region = Region.parse(lies('content/regions/' + REGION + '.json'));
  const welt = entpackeWelt((lies('public/world/' + REGION + '.json') as { welt: Weltdaten }).welt);
  const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const hoefe = HOFBAU_AN ? hofbauLagen(region.id, welt, aufsatzboden(roh)) : [];
  const feld = mitHofterrassen(roh, hoefe);
  const [sued, west, nord, ost] = welt.bbox;
  const punkt = ([lat, lon]: Punkt): Punkt => [
    ((lon - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter];
  const kollision = baueKollision(propsWieSzene(welt, baueTerrain(welt), feld, undefined, undefined, hoefe, undefined),
    welt, feld.breiteMeter, feld.tiefeMeter, undefined, false);
  if (KOLLAPS_AN) kollision.ergaenze(restHindernisse(verteileSiedlungsreste(region.id, welt, feld, kollision)));
  const wegprobe = wegTest(welt, feld, false);
  const gehwelt: Gehwelt = {
    schub: p => { const q = kollision.schiebeRaus(...p); return Math.hypot(p[0] - q[0], p[1] - q[1]); },
    hoehe: p => hoeheAufFlaeche(feld, ...p), tiefe: p => feld.wasserTiefe(...p), aufWeg: p => wegprobe(...p),
    tiere: [], halbB: feld.breiteMeter / 2, halbT: feld.tiefeMeter / 2,
  };
  const alle = (ordner: string) => readdirSync(new URL('content/' + ordner + '/', wurzel)).filter(n => n.endsWith('.json'))
    .map(n => lies('content/' + ordner + '/' + n) as { id: string; region?: string; ort?: Punkt })
    .filter(e => e.region === REGION && e.ort);
  const orte = alle('orte').map(e => Ort.parse(e));
  const regent = Regent.parse(lies('content/regenten/' + region.regent + '.json'));
  const ziele = [
    ...orte.map(o => ({ id: o.id, punkt: punkt(o.ort), radius: RADIUS.orte })),
    ...alle('fragmente').map(f => ({ id: f.id, punkt: punkt(f.ort!), radius: RADIUS.fragmente })),
    { id: regent.id, punkt: punkt(regent.ort), radius: RADIUS.regent },
  ];
  const start = orte.find(o => o.id === ANKUNFT)!;
  const [ax, az] = start.aufwachen ?? [2, 2];
  const [sx, sz] = punkt(start.ort);
  return { gehwelt, ziele, start: [sx + ax, sz + az] as Punkt };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { gehwelt: w, ziele, start } = await ladeAschefeld();
  console.log('Start', start.map(n => n.toFixed(1)).join(' '), 'Schub', w.schub(start).toFixed(2), 'Tiefe', w.tiefe(start).toFixed(2));
  if (process.argv.includes('--gegenprobe')) {
    let proben = 0, hindernis = 0, tiefes = 0;
    let see: Punkt | undefined;
    for (let x = -w.halbB + 10; x < w.halbB - 10; x += 10) for (let z = -w.halbT + 10; z < w.halbT - 10; z += 10) {
      proben++;
      if (w.schub([x, z]) > 1e-4) hindernis++;
      if (w.tiefe([x, z]) > 1.35) { tiefes++; see ??= [x, z]; }
    }
    console.log(proben, 'Rasterpunkte,', hindernis, 'in Hindernissen,', tiefes, 'in tiefem Wasser');
    const mauer: Gehwelt = { ...w, schub: p => {
      const d = Math.hypot(p[0] - start[0], p[1] - start[1]);
      return d > 56 && d < 64 ? 1 : w.schub(p);
    } };
    const gesperrt = (welt: Gehwelt, ziel: Punkt) => { try { sucheWeg(welt, start, ziel, 1); return false; } catch { return true; } };
    const ok = hindernis > 0 && gesperrt(mauer, [start[0] + 200, start[1]]) && (!see || gesperrt(w, see));
    console.log('Gegenprobe', ok ? 'bestanden' : 'NICHT bestanden', see ? 'mit Wasser' : 'ohne Wasser, keines tief genug');
    process.exit(ok ? 0 : 1);
  }
  let fehlt = 0;
  for (const z of ziele) {
    const lage = `Schub ${w.schub(z.punkt).toFixed(2)}, Tiefe ${w.tiefe(z.punkt).toFixed(2)}`;
    try {
      const p = sucheWeg(w, start, z.punkt, z.radius);
      console.log('ok   ', z.id, Math.round(laenge(p)) + ' m,', lage);
    } catch (fehler) {
      fehlt++;
      console.log('FEHLT', z.id, (fehler as Error).message + ',', lage);
    }
  }
  console.log(ziele.length - fehlt, 'von', ziele.length, 'Zielen zu Fuß erreichbar');
  if (fehlt) process.exitCode = 1;
}
