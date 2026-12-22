/** D566. Lokale Schattenwerfer für Orte, deren Boden erst im Spiel entsteht.
 * Die GLBs bleiben im Arbeitsordner. Die Szene verwendet weiter die Originale. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Akte } from './ortlogik.js';
import type { Weltdaten } from '../src/world/osm.js';
import type { BufferGeometry } from 'three';

const werkzeug = fileURLToPath(import.meta.url);
const hash = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
export function ortsnetze(a: Akte, plan: boolean, basis = '.cache/ortkette') {
  const ordner = join(basis, a.id, 'ortsnetze');
  const ziel = ['boden', 'bauten'].map((t) => join(ordner, a.id + '-' + t + '.glb'));
  const stand = join(ordner, 'stand.json');
  const eingaben = [
    werkzeug,
    'src/spiel/zielort.ts',
    'src/spiel/region.ts',
    'src/data/schema.ts',
    'package-lock.json',
    ...['src/world', 'content', 'content/orte'].flatMap((p) =>
      readdirSync(p)
        .sort()
        .filter((d) => /\.(ts|json)$/.test(d))
        .map((d) => join(p, d)),
    ),
    'tools/ort/' + a.id + '.json',
    'public/bauten/register.json',
    'content/regions/' + a.region + '.json',
    'public/world/' + a.region + '.json',
    'public/world/' + a.region + '-lod2.json',
    'public/world/' + a.region + '-torfhuetten-lod2.json',
    ...a.bauteile.flatMap((t) => (t.datei?.endsWith('.glb') ? [join('public', a.spiel.ordner, t.datei)] : [])),
  ];
  const finger = createHash('sha256')
    .update(eingaben.map((p) => (existsSync(p) ? hash(p) : '-')).join(' '))
    .digest('hex');
  const signatur = () => JSON.stringify([finger, ...ziel.map(hash)]);
  if (existsSync(stand) && ziel.every((p) => existsSync(p)) && readFileSync(stand, 'utf8') === signatur()) {
    console.log(a.id, '– lokale Ortsnetze aktuell');
    return 'aktuell';
  }
  if (plan) {
    console.log(a.id, '– Ortsnetze aus Spielgeometrie erzeugen');
    return 'geplant';
  }
  mkdirSync(ordner, { recursive: true });
  // Die Spielschalter lesen die Region bei Modulinitialisierung. Getrennte Prozesse
  // verhindern, dass die erste Akte die Höhen und Häuser der nächsten beeinflusst.
  execFileSync(process.execPath, ['--import', 'tsx', werkzeug, a.id, ordner], { stdio: 'inherit' });
  writeFileSync(stand, signatur());
  return 'gebaut';
}

async function bauen(id: string, ordner: string) {
  if (!id || !ordner || !/^[a-z0-9-]+$/.test(id)) throw Error('Ungültiger Ort');
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?ziel=' + id) });
  const { Akte } = await import('./ortlogik.js');
  const lesen = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
  const a = Akte.parse(lesen('tools/ort/' + id + '.json'));
  const { Region, Ort } = await import('../src/data/schema.js');
  const { entpackeWelt, imPolygon } = await import('../src/world/osm.js');
  const { mitTorfhuettenGrundrissen } = await import('../src/world/torfhuette.js');
  const { baueHoehenfeld, aufsatzboden, baueKachelraster, baueKachelGeometrie, KACHEL } = await import('../src/world/lod.js');
  const { hofbauLagen, mitHofterrassen, ersetzteGebaeude } = await import('../src/world/hofbau.js');
  const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
  const { baueGebaeude } = await import('../src/world/terrain.js');
  const { abflussRelief } = await import('../src/world/hausabfluss.js');
  const { istMilbingerRegion } = await import('../src/world/milbingersubstanz.js');
  const { bestimmeHof } = await import('../src/world/hofplatz.js');
  const { bestimmeHofhaeuser } = await import('../src/world/hofhaeuser.js');
  const schalter = await import('../src/world/echt.js');
  const { ORTSPARAMETER } = await import('../src/spiel/zielort.js');
  const { BAUWERKE } = await import('../src/world/bauwerke.js');
  const { Document, NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { MeshoptDecoder, MeshoptEncoder } = await import('meshoptimizer');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  const region = Region.parse(lesen('content/regions/' + a.region + '.json'));
  const moor = a.region === 'fahlmoos';
  const roh = entpackeWelt(lesen('public/world/' + a.region + '.json').welt);
  const welt = moor ? mitTorfhuettenGrundrissen(roh) : roh;
  const grund = baueHoehenfeld(welt, undefined, undefined, schalter.MILBINGERMASSE_AN ? region.nahhoehen : undefined);
  const lagen = schalter.HOFBAU_AN ? hofbauLagen(a.region, welt, aufsatzboden(grund)) : [];
  const feld = mitHofterrassen(grund, lagen);
  if (schalter.ORTSHAUS_AN && istMilbingerRegion(welt)) feld.feinrelief = abflussRelief;
  const talwege = a.region === 'oental' && ORTSPARAMETER.get('oentalnatur') !== '0';
  if ((talwege || moor) && ORTSPARAMETER.get('weltlook') !== '0' && ORTSPARAMETER.get('erdwege') !== '0')
    feld.feldwegrelief = baueFeldwegrelief(
      welt,
      feld,
      new Set(region.strassenkulisse?.flatMap((s) => s.wege.map((w) => w.osmWeg))),
      moor,
    );
  const { x, z } = a.ursprung;
  // Nahbereich um den Aktenursprung mit zusätzlich 40 m Strahlreichweite auf dem Gelände.
  const radius = 48;
  const nah = (u: number, v: number, rand = 0) => Math.max(Math.abs(x - u), Math.abs(z - v)) <= radius + rand;
  const lage = lagen.find((h) => nah(h.ort[0], h.ort[2]));
  const bau = BAUWERKE.find((b) => b.name === a.laufzeit?.modellgruppe);
  const quelle = bau ? bau.ordner + '/' + bau.name + '-bauten.glb' : lage && 'bauten/' + lage.modell + '.glb';
  const bauten = quelle ? await io.read('public/' + quelle) : new Document();
  const boden = new Document();
  const szene = bauten.getRoot().listScenes()[0] ?? bauten.createScene();
  boden.createScene();
  if (quelle) {
    const gruppe = bauten.createNode('Bestand');
    for (const n of szene.listChildren()) gruppe.addChild(n);
    const [u, h, v] = bau ? [bau.ursprung.x, bau.h0, bau.ursprung.z] : lage!.ort;
    gruppe.setTranslation([u - x, h - a.h0, v - z]);
    if (!bau && lage)
      gruppe
        .setRotation([0, Math.sin(lage.drehung / 2), 0, Math.cos(lage.drehung / 2)])
        .setScale([1, 1, lage.querSpiegeln ? -1 : 1]);
    szene.addChild(gruppe);
  }
  function ergaenze(d: InstanceType<typeof Document>, g: BufferGeometry, name: string) {
    // ortlicht.ts addiert beim Boden den Versatz des Blender-Exports.
    g.translate(-x, -a.h0 - (d === boden ? 0.02 : 0), -z);
    const p = g.getAttribute('position');
    const buf = d.getRoot().listBuffers()[0] ?? d.createBuffer();
    const prim = d
      .createPrimitive()
      .setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(new Float32Array(p.array)).setBuffer(buf));
    if (!p.count || !p.array.every(Number.isFinite)) throw Error(id + ' – ungültige Ortsgeometrie ' + name);
    if (g.index) prim.setIndices(d.createAccessor().setArray(new Uint32Array(g.index.array)).setBuffer(buf));
    const farbe = g.getAttribute('color');
    if (farbe) {
      let r = 0,
        gr = 0,
        b = 0;
      for (let i = 0; i < farbe.count; i++) {
        r += farbe.getX(i);
        gr += farbe.getY(i);
        b += farbe.getZ(i);
      }
      prim.setMaterial(d.createMaterial().setBaseColorFactor([r / farbe.count, gr / farbe.count, b / farbe.count, 1]));
    }
    d.getRoot()
      .listScenes()[0]
      .addChild(d.createNode(name).setMesh(d.createMesh().addPrimitive(prim)));
    g.dispose();
    return (g.index?.count ?? p.count) / 3;
  }
  let flaechen = 0;
  for (const k of baueKachelraster(feld))
    if (nah(...k.mitte, KACHEL / 2 + 40))
      flaechen += ergaenze(boden, baueKachelGeometrie(feld, k, 0, 0, true), 'Boden-' + k.ix + '-' + k.iz);
  const [s, w, n, o] = welt.bbox;
  const dach = 'public/world/' + a.region + '-lod2.json';
  const daten: Weltdaten['gebaeude'][number]['lod2'][] = existsSync(dach) ? lesen(dach) : [];
  const ersetzt = schalter.HOFBAU_AN ? ersetzteGebaeude(a.region) : new Set<number>();
  const auswahl = welt.gebaeude.flatMap((g, i) => {
    if (
      ersetzt.has(i) ||
      !g.punkte.some(([lat, lon]) =>
        nah(((lon - w) / (o - w) - 0.5) * feld.breiteMeter, ((n - lat) / (n - s) - 0.5) * feld.tiefeMeter),
      )
    )
      return [];
    return [
      {
        ...g,
        lod2: daten.length === welt.gebaeude.length ? daten[i] : g.lod2,
        hausnutzung: region.hausnutzung?.find((h) => imPolygon(h.ort, g.punkte)),
      },
    ];
  });
  const auflage = aufsatzboden(feld);
  const hof = schalter.HOF_HAEUSER_AN ? bestimmeHofhaeuser(welt, auflage, bestimmeHof(welt, auflage)) : undefined;
  const bewohnt = readdirSync('content/orte')
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => Ort.parse(lesen(join('content/orte', f))))
    .filter((ort) => ort.region === a.region)
    .map(
      ({ ort: [lat, lon] }) =>
        [((lon - w) / (o - w) - 0.5) * feld.breiteMeter, ((n - lat) / (n - s) - 0.5) * feld.tiefeMeter] as const,
    );
  const haeuser = baueGebaeude(welt, auflage, auswahl, bewohnt, hof, moor);
  if (haeuser) ergaenze(bauten, haeuser, 'Spielgebäude');
  const dreiecke = bauten
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce((sum, p) => sum + (p.getIndices() ?? p.getAttribute('POSITION')!).getCount() / 3, 0);
  if (!dreiecke || !flaechen) throw Error(id + ' – Ortsnetz unvollständig');
  for (const [teil, d] of [
    ['boden', boden],
    ['bauten', bauten],
  ] as const) {
    const pfad = join(ordner, id + '-' + teil + '.glb');
    const zwischen = pfad + '.' + process.pid;
    writeFileSync(zwischen, await io.writeBinary(d));
    renameSync(zwischen, pfad);
  }
  console.log(id, '– lokale Dreiecke Boden', flaechen, 'Bauten', dreiecke, quelle ?? 'Spielgebäude');
}
if (resolve(process.argv[1] ?? '') === werkzeug) await bauen(process.argv[2], process.argv[3]);
