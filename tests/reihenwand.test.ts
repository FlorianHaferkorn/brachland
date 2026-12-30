// D1751: Reihenhausdächer enden an der gemeinsamen Wand, freie Giebel und Dächer über Anbauten behalten ihren Überstand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
Object.assign(globalThis, { location: { search: '?bau=1&lod2=1&reihendach=1' } });
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueGebaeude } = await import('../src/world/terrain.js');
const { baueHoehenfeld } = await import('../src/world/lod.js');

test('Dächer der Reihe 1016 bis 1018 ragen nicht ins Nachbarhaus', () => {
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const lod2 = JSON.parse(readFileSync('public/world/oental-lod2.json', 'utf8'));
  const akte = JSON.parse(readFileSync('tools/ort/reihe.json', 'utf8'));
  const { breiteMeter, tiefeMeter } = baueHoehenfeld(welt);
  const boden = { breiteMeter, tiefeMeter, hoeheAn: () => 0, tiefsteFlaeche: () => 0 };
  const c = Math.cos(akte.hausbau.drehung), s = Math.sin(akte.hausbau.drehung);
  // Längs der Reihe, Null an der Wand zwischen 1017 und 1018.
  const spanne = (nr: number) => {
    const p = baueGebaeude(welt, boden, [{ ...welt.gebaeude[nr]!, lod2: lod2[nr] }], [])!.attributes.position!;
    let von = Infinity, bis = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) - akte.ursprung.x) * c - (p.getZ(i) - akte.ursprung.z) * s;
      von = Math.min(von, u); bis = Math.max(bis, u);
    }
    return [von, bis] as const;
  };
  const [links, rechts] = spanne(1017), [wand, frei] = spanne(1018);
  assert(rechts < .25 && links > -6.2, `1017 reicht von ${links} bis ${rechts}`);
  assert(wand > -.25, `1018 ragt ${-wand} m in 1017`);
  assert(frei > 6.2 + 1, 'Der freie Giebel hat seinen Überstand verloren');
});

const flach = { breiteMeter: 1000, tiefeMeter: 1000, hoeheAn: () => 0, tiefsteFlaeche: () => 0 };
const kasten = (x0: number, x1: number, z0: number, z1: number, art = 'house', ebenen = 2) => ({ art, ebenen,
  punkte: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]): [number, number] => [.5 - z! / 1000, .5 + x! / 1000]) });
const breiteUndFirst = (nachbar: ReturnType<typeof kasten>) => {
  const haus = kasten(0, 7, -6, 6);
  const welt = { bbox: [0, 0, 1, 1], aufloesung: 2, hoehen: [[0, 0], [0, 0]], hoeheMin: 0, hoeheMax: 0,
    biome: [['wiese', 'wiese'], ['wiese', 'wiese']], flaechen: [], linien: [], gebaeude: [haus, nachbar], wege: [], marker: [] };
  const p = baueGebaeude(welt as unknown as Parameters<typeof baueGebaeude>[0], flach, [haus], [])!.attributes.position!;
  let rechts = -Infinity;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 3) rechts = Math.max(rechts, p.getX(i));
  return rechts;
};
test('Ohne Vermessung läuft der First von Haus zu Haus und das Dach endet an der Wand', () =>
  assert(breiteUndFirst(kasten(7, 14, -6, 6)) < 7.25));
test('Über eine Garage darf das Dach ragen', () =>
  assert(breiteUndFirst(kasten(7, 10, -6, 6, 'garage', 1)) > 7.5));
