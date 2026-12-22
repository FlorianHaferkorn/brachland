/** G-146. Veröffentlichtes LOD0-Nahwasser für die beiden Landwege nachbauen und vermessen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import type { Fangweg } from './wehrfang-probe.js';

export async function messeFangwasser(route: readonly Fangweg[]) {
  // Vor dem ersten Laden der Weltmodule den normalen Weltstandard wählen.
  Object.defineProperty(globalThis, 'location', {
    value: new URL('http://localhost/?region=oental&weltlook=1'), configurable: true,
  });
  const { Region } = await import('../../src/data/schema.js');
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld, baueKachelraster, aufsatzboden } = await import('../../src/world/lod.js');
  const { zerlegeBaender, baueWasserKachel, baueWegKachel, baueFallKachel } = await import('../../src/world/baender.js');
  const { baueFeldwegrelief } = await import('../../src/world/feldwegrelief.js');
  const { hofbauLagen, mitHofterrassen } = await import('../../src/world/hofbau.js');
  const { abflussRelief } = await import('../../src/world/hausabfluss.js');
  const { lageDerKlause } = await import('../../src/world/biberklause.js');
  const { HOFBAU_AN, MILBINGERMASSE_AN } = await import('../../src/world/echt.js');
  const { trittflaeche } = await import('../../src/world/trittflaeche.js');
  const { baueWehrwasser } = await import('../../src/world/wehrwasser.js');

  // Geländezusammensetzung analog zum bestehenden Test des Nahwasserlots.
  const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../../' + pfad, import.meta.url), 'utf8'));
  const welt = entpackeWelt(lies('public/world/oental.json').welt);
  const region = Region.parse(lies('content/regions/oental.json'));
  const strassen = new Map(region.strassenkulisse?.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
  const roh = baueHoehenfeld(welt, undefined, undefined, MILBINGERMASSE_AN ? region.nahhoehen : undefined);
  const terrassen = HOFBAU_AN ? mitHofterrassen(roh, hofbauLagen(region.id, welt, aufsatzboden(roh))) : roh;
  const klause = lageDerKlause(welt.bbox, roh);
  const ortsfeld = { ...terrassen, feinrelief: !klause ? abflussRelief : {
    umfasst: (x: number, z: number, r: number) => klause.relief.umfasst(x, z, r) || abflussRelief.umfasst(x, z, r),
    versatz: (x: number, z: number) => klause.relief.umfasst(x, z, 0) ? klause.relief.versatz(x, z) : abflussRelief.versatz(x, z),
  } };
  const feld = { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(strassen.keys()), false) };
  const satz = zerlegeBaender(welt, feld, strassen, undefined, false, true);
  const kacheln = baueKachelraster(feld);
  const wehr = baueWehrwasser(region.id, feld, kacheln);
  assert(wehr);

  const baender = new Map<string, BufferGeometry | null>();
  const faelle = new Map<string, BufferGeometry | null>();
  const netze: BufferGeometry[] = [];
  for (const kachel of kacheln) {
    // Höchstens 37 m zwischen Stützpunkten. 70 m schließen beide Nachbarreihen und Überhang ein.
    if (!route.some(weg => weg.punkte.some(([x, z]) => Math.hypot(x - kachel.mitte[0], z - kachel.mitte[1]) < 70))) continue;
    const id = kachel.ix + ':' + kachel.iz;
    baender.set(id, baueWasserKachel(feld, satz, kachel, 0));
    faelle.set(id, baueFallKachel(feld, satz, kachel, 0));
    const weg = baueWegKachel(feld, satz, kachel, 0, true);
    if (weg) netze.push(weg);
  }
  const tritt = trittflaeche(feld);
  const abmelden = tritt.anmelden(netze);
  wehr.zeige(baender, faelle);
  try {
    return route.map(weg => {
      let proben = 0, fehlende = 0;
      let tiefste = { tiefe: 0, punkt: [0, 0] };
      for (const [i, ende] of weg.punkte.slice(1).entries()) {
        const [x0, z0] = weg.punkte[i], dx = ende[0] - x0, dz = ende[1] - z0;
        const meter = Math.hypot(dx, dz), schritte = Math.ceil(meter / .2);
        for (let j = 0; j <= schritte; j++) for (const rand of [-.6, 0, .6]) {
          const x = x0 + dx * j / schritte + dz / meter * rand;
          const z = z0 + dz * j / schritte - dx / meter * rand;
          const messung = wehr.messe(x, z, tritt.hoehe(x, z));
          proben++;
          if (!messung) fehlende++;
          else if (messung.watTiefe > tiefste.tiefe) tiefste = { tiefe: messung.watTiefe, punkt: [x, z] };
        }
      }
      return { id: weg.id, proben, fehlende, tiefste };
    });
  } finally {
    abmelden();
    for (const g of [...baender.values(), ...faelle.values(), ...netze]) g?.dispose();
  }
}
