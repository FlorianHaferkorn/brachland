/** Nur die Leitung unter M1-Sperre: node tools/mess/wolffang27.mjs
 * Bindelage in Modellmetern wie tierkoerper.mjs:hole. Zwei Stichproben
 * aus den Querschnitten wolffein.mjs:122–128, keine anatomische Trennlinie. */
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

// Dreiecke nur über gemeinsame Kanten verbinden. Der zweite Durchgang
// fasst exakt ortsgleiche Nahtkopien zusammen, kann auch Berührungen
// verbinden und ist deshalb kein Beweis für eine gemeinsame Indexkante.
function zusammenhang(index, orte, band, naht) {
  const kopien = new Map(), kanten = new Map(), anzahl = orte.length;
  const nummer = orte.map((p, i) => {
    if (!naht) return i;
    const k = p.join(',');
    if (!kopien.has(k)) kopien.set(k, i);
    return kopien.get(k);
  });
  const eltern = Int32Array.from({ length: index.length / 3 }, (_, i) => i);
  function wurzel(i) {
    while (i !== eltern[i]) i = eltern[i] = eltern[eltern[i]];
    return i;
  }
  const gueltig = [];
  for (let t = 0; t < eltern.length; t++) {
    const e = [0, 1, 2].map(j => nummer[index[3 * t + j]]);
    if (new Set(e).size !== 3) continue;
    gueltig.push(t);
    for (let j = 0; j < 3; j++) {
      const a = e[j], b = e[(j + 1) % 3], k = Math.min(a, b) * anzahl + Math.max(a, b);
      if (kanten.has(k)) eltern[wurzel(t)] = wurzel(kanten.get(k));
      else kanten.set(k, t);
    }
  }
  const teile = new Map();
  for (const t of gueltig) {
    const id = wurzel(t);
    if (!teile.has(id)) teile.set(id, { id, dreiecke: 0, unten: 0, oben: 0 });
    const teil = teile.get(id);
    teil.dreiecke++;
    const seiten = new Set([0, 1, 2].map(j => band[index[3 * t + j]]));
    for (const s of seiten) if (s) teil[s]++;
  }
  return { gesamt: teile.size, ausgelassen: eltern.length - gueltig.length,
    fang: [...teile.values()].filter(t => t.unten || t.oben) };
}

async function lies(pfad, namen, von, bis, unten, oben) {
  const wurzel = (await io.readBinary(await readFile(new URL(pfad, import.meta.url)))).getRoot();
  for (const name of namen) {
    const knoten = wurzel.listNodes().find(n => n.getName() === name);
    const gelenke = knoten.getSkin().listJoints().map(g => g.getName());
    for (const [nr, p] of knoten.getMesh().listPrimitives().entries()) {
      if (p.getMode() !== 4 || !p.getIndices()) throw Error(name + ': indizierte Dreiecke erwartet');
      const index = p.getIndices().getArray(), P = p.getAttribute('POSITION');
      const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0');
      if (!J || !W || p.getAttribute('JOINTS_1')) throw Error(name + ': Gewichtssätze prüfen');
      const orte = Array.from({ length: P.getCount() }, (_, i) => P.getElement(i, []));
      const band = orte.map(([, y, z]) => z < von || z > bis ? null : y <= unten ? 'unten' : y >= oben ? 'oben' : null);
      const gewichte = { unten: {}, oben: {} }, ecken = { unten: 0, oben: 0 };
      for (const i of new Set(index)) {
        const s = band[i];
        if (!s) continue;
        ecken[s]++;
        const j = J.getElement(i, []);
        W.getElement(i, []).forEach((w, k) => {
          if (w <= 0) return;
          const g = gewichte[s][gelenke[j[k]]] ??= { ecken: 0, min: 1, max: 0 };
          g.ecken++; g.min = Math.min(g.min, w); g.max = Math.max(g.max, w);
        });
      }
      console.log(JSON.stringify({ pfad, name, nr, morphziele: p.listTargets().length, ecken, gewichte,
        indexkanten: zusammenhang(index, orte, band, false), ortskanten: zusammenhang(index, orte, band, true) }));
    }
  }
}

await lies('../../assets/referenz/duo02/rotfuchs.glb', ['Rotfuchs · gesunder Stand', 'Lidwinkel und Nasenspiegel'], -.425, -.38, .385, .415);
await lies('../../public/creatures/k7-wolf-fein.glb', ['Fell'], -1.094, -1.0, .772, .822);
