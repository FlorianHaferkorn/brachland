/** D1057 · Pfoten des feinen K7. Über die M1-Sperre:
 * node --import tsx tools/mess/wolffeingang.ts [30|60|120|Pfad-zur-Spielspur.json]
 * Alte Spuren liefern nur XZ, Richtung und Zeit. Der feine Wolf spielt
 * seine eigenen Clips ab dem ersten Bild neu, ohne Eingriff in die IK. */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { SkinnedMesh, Vector3 } from 'three';
import type { Tierlage } from '../../src/world/gelenktier.js';
import type { gangbilanz } from '../../src/world/gangprobe.js';
import { lade } from '../../tests/tierlader.js';
import { mitVideoclips } from '../../src/spieler/videoclips.js';

const adresse = new URL('http://localhost/?region=oental&weltlook=1&tierfein=1&gangprobe=vergleich');
Object.defineProperty(globalThis, 'location', { value: adresse });
const { WOLF_IM_SPIEL: art, WOLF_K7_FEIN } = await import('../../src/world/wolf-bewegung.js');
const { baueGelenktier } = await import('../../src/world/gelenktier.js');
const { kursNach } = await import('../../src/world/tierkurs.js');
assert.equal(art, WOLF_K7_FEIN);
assert.equal(art.datei, '/creatures/k7-wolf-fein.glb');
assert.equal(art.clips, '/creatures/k7-wolf-video.glb');
const datei = (pfad: string) => pfad.slice('/creatures/'.length, -4);
const modell = await lade(datei(art.datei));
const video = await lade(datei(art.clips));
modell.animations = mitVideoclips(modell.animations, video.animations);
assert.ok(modell.scene.getObjectByName('Haare'));
const laeufe = art.laeufe!;
assert.deepEqual(laeufe.map(l => l.pfote), ['FFL', 'FFBL', 'FFR', 'FFBR']);
type Bild = Parameters<typeof gangbilanz>[0][number];
type Lage = Tierlage & { dt: number; zeit: number; abschnitt: string };
type Boden = (x: number, z: number) => number;
const band = .0001; // 0,1 mm wie wolfstand.ts. Kein Nachweis einer Kontaktkraft.
const mm = (x: number) => +(1000 * x).toFixed(4);

// Wie gangprobe.test.ts und wolfkontakt.ts. Erst gehen, dann in beide
// Richtungen wenden und anhalten. Die Posen bestimmt allein das Spiel.
function pruefbahn(hz: number) {
  const dt = 1 / hz, bahn: Lage[] = [];
  let x = 0, z = 0, kurs = 0, gang = 0;
  for (const [abschnitt, dauer, tempo, ziel] of [
    ['Ruhe', 1.5, 0, 0], ['Gerade', 3.2, .5, 0], ['Bogen', 3.2, .5, Math.PI - .05],
    ['Gegenbogen', 3.2, .5, 0], ['Stopp', 1.5, 0, 0],
  ] as const) {
    for (let i = 0; i < Math.round(dauer * hz); i++) {
      if (tempo) {
        gang += (1 - gang) * dt * 3;
        kurs = kursNach('k7-wolf', 'ruhig', kurs, ziel, dt, gang, tempo);
        x -= Math.sin(kurs) * tempo * dt;
        z -= Math.cos(kurs) * tempo * dt;
      }
      bahn.push({ x, y: 0, z, kurs, dt, zeit: bahn.length * dt, abschnitt });
    }
  }
  return bahn;
}

async function spielweg(pfad: string) {
  const { bilder }: { bilder: Bild[] } = JSON.parse(await readFile(pfad, 'utf8'));
  assert.ok(bilder.length > 1);
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld } = await import('../../src/world/lod.js');
  const { baueFeldwegrelief } = await import('../../src/world/feldwegrelief.js');
  const { trittflaeche } = await import('../../src/world/trittflaeche.js');
  const welt = entpackeWelt(JSON.parse(await readFile('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt);
  const region = JSON.parse(await readFile('content/regions/oental.json', 'utf8'));
  const wege = new Set<number>();
  for (const teil of region.strassenkulisse ?? []) for (const w of teil.wege) wege.add(w.osmWeg);
  const boden = trittflaeche({ ...feld, feldwegrelief: baueFeldwegrelief(welt, feld, wege) }).hoehe;
  const bahn = bilder.map(({ sekunden: zeit, kurs, wurzel: [x, y, z], zusammen }, i) => {
    const dt = i ? zeit - bilder[i - 1].sekunden : 0;
    assert.ok([zeit, kurs, x, y, z].every(Number.isFinite) && (!i || (zusammen && dt > 0)), 'Lücke bei Bild ' + i);
    return { x, y, z, kurs, zeit, dt, abschnitt: 'Öntal' };
  });
  return { bahn, boden };
}

// wolffein.mjs: eigene Haarkarten außen vor. Fell enthält die geformten
// Zehen, Glanz die an FF gebundenen Krallen. Kein Index aus dem alten K7.
function bereich(netz: SkinnedMesh, namen: string[]) {
  const { skinIndex, skinWeight } = netz.geometry.attributes;
  const passt = netz.skeleton.bones.map(b => namen.includes(b.name));
  const indizes: number[] = [];
  for (let i = 0; i < skinIndex.count; i++) {
    for (let j = 0; j < skinIndex.itemSize; j++) {
      if (skinWeight.getComponent(i, j) > 0 && passt[skinIndex.getComponent(i, j)]) {
        indizes.push(i);
        break;
      }
    }
  }
  assert.ok(indizes.length, netz.name + ' fehlt an ' + namen[0]);
  return { netz, indizes, zuvor: new Map<number, Vector3>() };
}

function pruefe(krank: boolean, bahn: Lage[], boden: Boden) {
  const wolf = baueGelenktier(art, modell, boden, krank);
  const spur = wolf.pruefeGang('vergleich')!;
  const fell = wolf.objekt.getObjectByName('Fell'), glanz = wolf.objekt.getObjectByName('Glanz');
  assert.ok(fell instanceof SkinnedMesh && glanz instanceof SkinnedMesh);
  const pfoten = laeufe.map(l => ({
    pfote: l.pfote, teile: [bereich(fell, [l.pfote, l.fuss, l.gelenke.at(-1)!]), bereich(glanz, [l.pfote])],
    tief: Infinity, tiefsteStelle: { mm: Infinity, bild: -1, index: -1, netz: '', zeit: 0, abschnitt: '' },
    haltMitLuft: 0, haltMitSchnitt: 0, frei: 0, schnitt: 0, beruehrt: 0, paare: 0, haltpaare: 0, halt: 0,
    weit: null as null | { mm: number; netz: string; index: number; bild: number; von: number; bis: number; abschnitt: string; gang: string },
  }));
  const punkt = new Vector3(), clips = new Set<string>();
  let vorher: Bild | undefined;
  for (const [i, lage] of bahn.entries()) {
    wolf.zeichne(lage, lage.dt);
    wolf.objekt.updateMatrixWorld(true);
    const b = spur.bilder.at(-1)!;
    assert.ok(b && b !== vorher && (!i || b.zusammen), 'Fehlende Pose bei ' + i);
    for (const c of b.clips) if (c.gewicht > 0) clips.add(c.name);
    for (const [j, p] of pfoten.entries()) {
      let tief = Infinity, weg = -1, index = -1, name = '';
      for (const { netz, indizes, zuvor } of p.teile) {
        for (const k of indizes) {
          netz.getVertexPosition(k, punkt).applyMatrix4(netz.matrixWorld);
          const h = punkt.y - boden(punkt.x, punkt.z);
          if (h < tief) {
            tief = h;
            if (mm(h) < p.tiefsteStelle.mm) p.tiefsteStelle = { mm: mm(h), bild: i, index: k,
              netz: netz.name, zeit: lage.zeit, abschnitt: lage.abschnitt };
          }
          if (Math.abs(h) > band) { zuvor.delete(k); continue; }
          const a = zuvor.get(k);
          if (a) {
            const d = Math.hypot(punkt.x - a.x, punkt.z - a.z);
            if (d > weg) { weg = d; index = k; name = netz.name; }
          }
          zuvor.set(k, punkt.clone());
        }
      }
      assert.ok(Number.isFinite(tief));
      const paar = p.tief >= -band && tief >= -band && weg >= 0;
      p.tief = tief;
      if (tief < -band) p.schnitt++;
      else if (tief > band) p.frei++;
      else p.beruehrt++;
      if (b.fest[j]) {
        p.halt++;
        if (tief > band) p.haltMitLuft++;
        if (tief < -band) p.haltMitSchnitt++;
      }
      if (!paar) continue;
      p.paare++;
      if (!vorher?.fest[j] || !b.fest[j]) continue;
      p.haltpaare++;
      if (!p.weit || mm(weg) > p.weit.mm) p.weit = { mm: mm(weg), netz: name, index, bild: i,
        von: bahn[i - 1].zeit, bis: lage.zeit, abschnitt: lage.abschnitt, gang: b.gang?.name ?? 'Stand' };
    }
    vorher = b;
  }
  const gang = krank ? 'Wachgang' : 'Walk';
  assert.ok(clips.has(gang), gang + ' fehlt in der Spur');
  for (const p of pfoten) assert.equal(p.frei + p.schnitt + p.beruehrt, bahn.length);
  wolf.loese();
  return { datei: art.datei, quelle, massstab: 1, clips: [...clips], gang, bilder: bahn.length,
    pfoten: pfoten.map(({ teile, tief, ...bilanz }) => bilanz) };
}

const quelle = process.argv[2] ?? '60';
assert.ok(['30', '60', '120'].includes(quelle) || quelle.endsWith('.json'), '30, 60, 120 oder Öntal-Spielspur angeben');
const { bahn, boden } = quelle.endsWith('.json') ? await spielweg(quelle) : { bahn: pruefbahn(+quelle), boden: () => 0 };
const ergebnis = [true, false].map(krank => pruefe(krank, bahn, boden));
const ort = '.cache/belege/wolffeingang';
await mkdir(ort, { recursive: true });
const pfad = ort + '/' + Date.now() + '-' + process.pid + '.json';
await writeFile(pfad, JSON.stringify(ergebnis, null, 2) + '\n', { flag: 'wx' });
console.error(pfad);
for (const lauf of ergebnis) console.log(JSON.stringify(lauf));
