import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Die Inhaltsmodule verwenden dieselben Vite-Globs für Story-Orte wie das Spiel.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', configFile: false });
try {
  const lade = (name) => server.ssrLoadModule('/src/' + name + '.ts');
  const { verteileSiedlungsreste, restHindernisse } = await lade('world/siedlungsreste');
  const { baueRestkacheln, verformeWagenwrack } = await lade('world/restmodelle');
  // Den Original-Positionspuffer und seine Knotenmatrizen unverändert durch
  // denselben GLTF-Loader schicken. Lediglich die Bildreferenzen entfallen im Node-Test.
  const wagen = readFileSync('public/bauten/milbinger-kleinwagen.glb');
  const jsonEnde = 20 + wagen.readUint32LE(12);
  const gltf = JSON.parse(wagen.subarray(20, jsonEnde).toString());
  for (const m of gltf.materials) {
    delete m.occlusionTexture;
    delete m.normalTexture;
  }
  const glb = Buffer.from(wagen);
  const json = Buffer.from(JSON.stringify(gltf));
  glb.fill(32, 20, jsonEnde);
  json.copy(glb, 20);
  const modell = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '');
  const wrack = verformeWagenwrack(modell.scene);
  wrack.computeBoundingBox();
  const box = wrack.boundingBox;
  const laenge = box.max.z - box.min.z,
    breite = box.max.x - box.min.x;
  assert.ok(laenge > 4.05 && laenge < 4.15, 'Der CC0-Kleinwagen muss nach dem Einbacken seine 4,10 m Länge behalten');
  assert.ok(breite > 1.65 && breite < 2.15);
  const position = wrack.getAttribute('position');
  let platt = 0;
  for (let i = 0; i < position.count; i++) if (Math.abs(Math.abs(position.getZ(i)) - 1) < 0.00001) platt++;
  assert.ok(platt < 0.025 * position.count, 'Keine abgeschnittenen Ebenen bei ±1 m durch quantisierte Koordinaten');
  console.log('CC0-Wrack nach dem Einbacken: %s × %s m', laenge.toFixed(2), breite.toFixed(2));
  wrack.dispose();
  const { entpackeWelt } = await lade('world/osm');
  const { baueHoehenfeld, hoeheAufFlaeche } = await lade('world/lod');
  const { wegTest } = await lade('world/props');
  const { baueKollision } = await lade('spieler/kollision');
  const { REGIONEN } = await lade('data/inhalte');
  for (const [region, daten] of REGIONEN) {
    const welt = entpackeWelt(JSON.parse(readFileSync('public/world/' + region + '.json', 'utf8')).welt);
    const feld = baueHoehenfeld(welt, undefined, undefined, daten.nahhoehen);
    const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []);
    const liste = verteileSiedlungsreste(region, welt, feld, kollision);
    assert.deepEqual(liste, verteileSiedlungsreste(region, welt, feld, kollision));
    assert.deepEqual([...new Set(liste.map((o) => o.art))].sort(), ['bus', 'mauer', 'schuppen', 'unrat', 'wagen']);
    const aufWeg = wegTest(welt, feld, false);
    const kreise = restHindernisse(liste);
    for (const [x, z, r] of kreise) {
      // Mitte und vier Ränder der im Spiel gesperrten Materialquerschnitte.
      for (const [dx, dz] of [
        [0, 0],
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ]) {
        assert.equal(aufWeg(x + dx, z + dz), false, 'Straße oder Fußweg zugestellt');
        assert.ok(feld.wasserTiefe(x + dx, z + dz) <= 0.025, 'Massiver Körper im Wasser');
      }
    }
    const vorher = kollision.anzahl;
    kollision.ergaenze(kreise);
    assert.equal(kollision.anzahl - vorher, kreise.length);
    for (const o of liste.filter((o) => o.art === 'bus' || o.art === 'wagen')) {
      const px = o.x + Math.cos(o.winkel) * 0.81,
        pz = o.z - Math.sin(o.winkel) * 0.81;
      const [x, z] = kollision.schiebeRaus(px, pz);
      assert.ok(Math.hypot(x - px, z - pz) > 0.1, 'Figur muss an der Fahrzeugflanke anstoßen');
      assert.ok(Math.abs(hoeheAufFlaeche(feld, o.x, o.z) - o.y) < 0.001);
    }
    const netze = baueRestkacheln(liste);
    for (const kachel of netze.kacheln)
      for (const netz of kachel.gruppe.children) {
        assert.ok(netz.isInstancedMesh);
        const p = netz.geometry.getAttribute('position');
        assert.ok(p.count > 30 && p.array.every(Number.isFinite));
      }
    netze.freigeben();
    console.log(
      'Siedlungsreste %s: %d Standorte und %d solide Querschnitte geprüft.',
      region,
      liste.length,
      kreise.length,
    );
  }
} finally {
  await server.close();
}
