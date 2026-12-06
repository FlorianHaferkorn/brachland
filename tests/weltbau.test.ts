/**
 * Tests für die Weltpipeline (G-143): Multipolygon-Relationen und das Biom `moor`.
 *
 * Geprüft wird, was beim Weltbau still schiefgehen kann: ein Ring, der aus verkehrt herum
 * gezeichneten Teilstücken nicht zusammenfindet, ein Loch, das als Fläche zählt, und eine
 * Weltdatei, die nach dem elften Biom nicht mehr lesbar ist.
 */
import { relationsFlaechen, bestimmeBiom, packeWelt, entpackeWelt, fahrbahnbreite, baueWelt, BIOME, type Weltdaten } from '../src/world/osm.js';

import { baueHoehenfeld, baueKachelraster } from '../src/world/lod.js';
import { baueWasserKachel, zerlegeBaender } from '../src/world/baender.js';

let pass = 0, fail = 0;
const pruefe = (name: string, ist: boolean, detail = '') => {
  console.log(`  ${ist ? '✓' : '✗'} ${name}${detail ? `  ${detail}` : ''}`);
  ist ? pass++ : fail++;
};
const p = (lat: number, lon: number) => ({ lat, lon });

console.log('\nRelationen');
{
  // Ein Quadrat aus drei Ways, das mittlere verkehrt herum gezeichnet.
  const ringe = relationsFlaechen([
    { role: 'outer', geometry: [p(0, 0), p(0, 1)] },
    { role: 'outer', geometry: [p(1, 1), p(0, 1)] },
    { role: 'outer', geometry: [p(1, 1), p(1, 0), p(0, 0)] },
  ]);
  const r = ringe[0]?.aussen;
  pruefe('Ring aus Teilstücken, eines verkehrt herum', ringe.length === 1 && r.length === 5, `${ringe.length} Ringe`);
  pruefe('Ring ist geschlossen', r?.[0].lat === r?.at(-1)!.lat && r?.[0].lon === r?.at(-1)!.lon);
}
{
  const ringe = relationsFlaechen([
    { role: 'outer', geometry: [p(0, 0), p(0, 4), p(4, 4), p(4, 0), p(0, 0)] },
    { role: 'inner', geometry: [p(1, 1), p(1, 2), p(2, 2), p(1, 1)] },
    { role: 'outer', geometry: [p(10, 10), p(10, 11), p(11, 11), p(10, 10)] },
  ]);
  const gross = ringe.find(f => f.aussen.length === 5);
  pruefe('Innerer Ring ist ein Loch, keine eigene Fläche', ringe.length === 2 && gross?.loecher.length === 1);
  pruefe('Loch hängt am Ring, der es enthält', ringe.find(f => f.aussen.length === 4)?.loecher.length === 0);
}
{
  // Wald mit ausgespartem Moor: Die Zelle im Loch darf nicht Wald werden (Kollerfilze, G-143).
  const n = 5, ll = (a: number, b: number) => [a, b] as [number, number];
  const welt = baueWelt([0, 0, 4, 4], [
    { id: -1, tags: { landuse: 'forest' }, geometry: [p(-1, -1), p(-1, 5), p(5, 5), p(5, -1), p(-1, -1)],
      loecher: [[p(1.5, 1.5), p(1.5, 2.5), p(2.5, 2.5), p(2.5, 1.5), p(1.5, 1.5)]] },
  ], Array.from({ length: n }, () => Array(n).fill(500)));
  pruefe('Zelle im Loch ist nicht Wald', welt.biome[2][2] !== 'wald', welt.biome[2][2]);
  pruefe('Zelle daneben ist Wald', welt.biome[0][0] === 'wald');
  pruefe('Loch steht in der Weltdatei', JSON.stringify(welt.flaechen[0].loecher?.[0][0]) === JSON.stringify(ll(1.5, 1.5)));
}
pruefe('Offener Rest wird verworfen', relationsFlaechen([{ role: 'outer', geometry: [p(0, 0), p(0, 1), p(1, 1)] }]).length === 0);
pruefe('Mitglied ohne Geometrie stört nicht', relationsFlaechen([{ role: 'outer' }]).length === 0);

console.log('\nMoor');
pruefe('natural=wetland ist Moor, kein Gewässer', bestimmeBiom({ natural: 'wetland', wetland: 'bog' }) === 'moor');
pruefe('natural=water bleibt Gewässer', bestimmeBiom({ natural: 'water' }) === 'wasser');
pruefe('Moor hängt hinten an — alte Codes bleiben', BIOME.indexOf('moor') === 10 && BIOME.indexOf('unbekannt') === 9);
{
  const n = 3;
  const biome = [['wiese', 'moor', 'wald'], ['moor', 'wasser', 'unbekannt'], ['fels', 'moor', 'siedlung']] as Weltdaten['biome'];
  const welt: Weltdaten = {
    bbox: [0, 0, 1, 1], aufloesung: n, hoehen: [[1, 2, 3], [4, 5, 6], [7, 8, 9]], hoeheMin: 1, hoeheMax: 9,
    biome, flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: '',
  };
  const g = packeWelt(welt);
  pruefe('Ein Zeichen je Zelle, auch mit Moor', g.biomeStr.length === n * n, g.biomeStr);
  pruefe('Packen und Entpacken verlustfrei', JSON.stringify(entpackeWelt(g).biome) === JSON.stringify(biome));
  // Eine Weltdatei von vor G-143: Ziffern 0–9 lesen sich wie bisher.
  const alt = entpackeWelt({ ...g, biomeStr: '359150680' });
  pruefe('Alte Weltdatei liest sich unverändert', alt.biome.flat().join() === 'wiese,wasser,unbekannt,wald,wasser,fels,siedlung,ruine,fels');
}

console.log('\nStraßenquellen');
{
  const strasse = baueWelt([0, 0, 1, 1], [
    { id: 4321, tags: { highway: 'residential', name: 'Am Bahnhof', surface: 'asphalt', width: '5,4 m', lit: 'yes' },
      geometry: [p(.4, .2), p(.4, .7)] },
    { id: 4322, tags: { highway: 'path', width: 'variabel', lit: 'automatic' }, geometry: [p(.5, .2), p(.5, .7)] },
  ], [[12, 13], [14, 15]]);
  const [weg, pfad] = entpackeWelt(packeWelt(strasse)).wege;
  pruefe('Straßenattribute bleiben beim Packen erhalten', weg.quelle?.osmId === 4321
    && weg.quelle.name === 'Am Bahnhof' && weg.quelle.oberflaeche === 'asphalt'
    && weg.quelle.gemesseneBreite === 5.4 && weg.quelle.beleuchtung === 'yes');
  pruefe('5,4 m Quellenbreite überstimmen den erhaltenen Klassenwert von 5 m', fahrbahnbreite(weg) === 5.4 && weg.breite === 5);
  pruefe('Ohne Zahlenwert gilt die Pfadbreite', fahrbahnbreite(pfad) === 1.6);
  pruefe('Uneindeutige Breiten und Beleuchtung ergeben keine scheinpräzisen Daten',
    pfad.quelle?.osmId === 4322 && !('gemesseneBreite' in pfad.quelle) && !('beleuchtung' in pfad.quelle));
}

console.log('\nStillwasser und Fließgewässer');
{
  const west = .0002, ost = .00135, sued = .0002, nord = .0016;
  const punkt = (lat: number, lon: number) => ({ lat, lon });
  const karte = baueWelt([0,0,.002,.002], [
    { id: 1, tags: { natural: 'water' }, geometry: [
      punkt(sued,west),punkt(sued,ost),punkt(nord,ost),punkt(nord,west),punkt(sued,west),
    ] },
    { id: 2, tags: { waterway: 'stream', width: '4' }, geometry: [punkt(.0018,west),punkt(.0018,ost)] },
  ], [[100,100],[100,100]]);
  const feld = baueHoehenfeld(karte,0,[]), satz = zerlegeBaender(karte,feld);
  let nass = 0, flaeche = 0, pegel = true, lauf = false, flachesUfer = false, einheitlicheStufen = true;
  const soll = feld.teiche[0].spiegel!;
  for (const kachel of baueKachelraster(feld)) {
    for (const lod of [0,2]) {
      const netz = baueWasserKachel(feld,satz,kachel,lod);
      if (!netz) continue;
      const uv = netz.getAttribute('uv'), p = netz.getAttribute('position'), g = netz.getAttribute('wasserlauf');
      for (let i=0;i<p.count;i+=3) {
        if (g.getX(i) !== 0 || g.getY(i) !== 0) {
          lauf ||= g.getX(i) > 0 && Math.abs(g.getY(i)) < .001 && Math.abs(g.getZ(i)-.85)<1e-5;
          continue;
        }
        const u = (uv.getX(i)+uv.getX(i+1)+uv.getX(i+2))/3;
        flachesUfer ||= uv.getX(i) > .999 || uv.getX(i+1) > .999;
        const a = .5*Math.abs((p.getX(i+1)-p.getX(i))*(p.getZ(i+2)-p.getZ(i))-
          (p.getZ(i+1)-p.getZ(i))*(p.getX(i+2)-p.getX(i)));
        if (lod===0) { flaeche+=a; if(u<.9) nass+=a; }
        pegel &&= Math.abs(p.getY(i)-soll)<1e-5;
        einheitlicheStufen &&= g.count===p.count && Math.abs(g.getZ(i)-2.4)<1e-5;
      }
      netz.dispose();
    }
  }
  const flaecheSoll = (ost-west)*(nord-sued)/(.002*.002)*feld.breiteMeter*feld.tiefeMeter;
  pruefe('See bleibt über Kachelgrenzen flächentreu und im Inneren sichtbar',
    satz.teiche.size>1 && Math.abs(flaeche/flaecheSoll-1)<.00001 && nass>.95*flaeche);
  pruefe('Fester Seespiegel, flacher Rand und dieselben Standortdaten in naher und ferner Wassergeometrie',
    flachesUfer && pegel && einheitlicheStufen);
  pruefe('Fließband trägt die echte kartierte Ostrichtung und seine Bachtiefe',lauf);
}

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
if (fail) process.exit(1);
