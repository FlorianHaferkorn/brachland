/** D568. Vor dem Packen des Stauwehr-Grüns mit tsx tools/wehrwald.ts --setzen.
 * Danach staemme.ts, stauwehrfelder.mjs und himmelboden.ts stauwehr ausführen. */
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync } from 'node:fs';
import { Box3, Vector3, Matrix4, Matrix3, Mesh, MeshBasicMaterial, Raycaster, DoubleSide } from 'three';
// Die Ortswahl muss vor dem ersten Import der Höhen- und Wasserfunktionen stehen.
if (process.argv[1]?.endsWith('wehrwald.ts')) {
  const suchpfad = process.argv.includes('--setzen') ? '?ziel=stauwehr&wehrbett=0' : '?ziel=stauwehr';
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + suchpfad) });
}
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueWeiher } = await import('../src/world/weiher.js');
const { baueWasserfeld } = await import('../src/world/wasserfeld.js');
const { BAUWERKE } = await import('../src/world/bauwerke.js');

const b = BAUWERKE.find((o) => o.name === 'stauwehr')!;
const ursprung = new Vector3(b.ursprung.x, b.h0, b.ursprung.z);
const matrix = (node: Node) =>
  new Matrix4().fromArray(node.getWorldMatrix()).premultiply(new Matrix4().makeTranslation(ursprung));
function teile(node: Node) {
  const netz = node.getMesh()!.listPrimitives()[0],
    pos = netz.getAttribute('POSITION')!,
    idx = netz.getIndices()!;
  const m = matrix(node),
    v = new Vector3(),
    p: number[] = [];
  if (pos.getComponentType() !== 5122 || !pos.getNormalized() || node.getMesh()!.listPrimitives().length !== 1)
    throw Error('Unerwartetes Netzformat ' + node.getName());
  const n = pos.getCount(),
    eltern = new Int32Array(n);
  // An den Nähten desselben Netzes liegen quantisierte Punkte mehrfach vor.
  const bekannt = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = pos.getElement(i, p);
    const k = Math.round(x * 32767) * 2 ** 32 + Math.round(y * 32767) * 65536 + Math.round(z * 32767);
    eltern[i] = bekannt.get(k) ?? i;
    bekannt.set(k, eltern[i]);
  }
  function wurzel(i: number) {
    while (i !== eltern[i]) i = eltern[i] = eltern[eltern[i]];
    return i;
  }
  for (let i = 0; i < idx.getCount(); i += 3) {
    const a = wurzel(idx.getScalar(i));
    eltern[wurzel(idx.getScalar(i + 1))] = a;
    eltern[wurzel(idx.getScalar(i + 2))] = a;
  }
  const gruppen = new Map<number, { box: Box3; liste: number[] }>();
  for (let i = 0; i < n; i++) {
    const a = wurzel(i);
    if (!gruppen.has(a)) gruppen.set(a, { box: new Box3(), liste: [] });
    const g = gruppen.get(a)!;
    g.liste.push(i);
    g.box.expandByPoint(v.fromArray(pos.getElement(i, p)).applyMatrix4(m));
  }
  return { pos, m, gruppen: [...gruppen.values()] };
}
export async function pruefeWehr(setzen = false) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  const lade = (teil: string) => io.read('public/bauten/stauwehr-' + teil + '.glb');
  const [bau, gruen] = await Promise.all([lade('bauten'), lade('gruen')]);
  const finde = (name: string) =>
    [...bau.getRoot().listNodes(), ...gruen.getRoot().listNodes()].find((n) => n.getName() === name)!;
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt);
  const wasser = baueWasserfeld(welt, feld.breiteMeter, feld.tiefeMeter);
  const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const wehr = finde('Wehr'),
    box = new Box3();
  for (const prim of wehr.getMesh()!.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')!,
      m = matrix(wehr);
    const p: number[] = [];
    for (let i = 0; i < pos.getCount(); i++)
      box.expandByPoint(new Vector3().fromArray(pos.getElement(i, p)).applyMatrix4(m));
  }
  const weiher = baueWeiher(box, hoehe);
  if (!weiher) throw Error('Stauwasser fehlt');
  const flaeche = new Mesh(weiher.geometrie, new MeshBasicMaterial({ side: DoubleSide }));
  const strahl = new Raycaster(undefined, new Vector3(0, -1, 0));
  function nass(x: number, z: number) {
    if (feld.wasserTiefe(x, z) > 0) return true;
    strahl.ray.origin.set(x, weiher!.spiegel + 1, z);
    return strahl.intersectObject(flaeche).length > 0 && hoehe(x, z) < weiher!.spiegel;
  }
  const holz = teile(finde('WaldHolz'));
  const staemme = holz.gruppen.filter((g) => g.box.max.y - g.box.min.y > 8);
  // Nur der Fußring ist der Standort. Kronen, Äste und Wurzelfächer dürfen
  // über den Fluss ragen. Der alte Kollisionsschnitt enthält auch dicke Äste.
  function fuss(netz: typeof holz, g: (typeof staemme)[number]) {
    const ring = new Box3(),
      v = new Vector3(),
      p: number[] = [];
    for (const i of g.liste) {
      v.fromArray(netz.pos.getElement(i, p)).applyMatrix4(netz.m);
      if (v.y < g.box.min.y + 0.09) ring.expandByPoint(v);
    }
    return ring.getCenter(new Vector3());
  }
  // Der Fichtenstamm aus szenenbau.py ist ein achtseitiger Kegelstumpf,
  // die Buchenstämme sind wesentlich dichter unterteilte Kurven.
  const wald = staemme.map((g) => ({ g, ort: fuss(holz, g), delta: new Vector3(), nadel: g.liste.length < 100 }));
  const weiden = bau
    .getRoot()
    .listNodes()
    .filter((n) => /^Weide\d+_Holz$/.test(n.getName()))
    .map((node) => {
      const netz = teile(node);
      const g = netz.gruppen.sort((a, b) => b.box.max.y - b.box.min.y - (a.box.max.y - a.box.min.y))[0];
      return { node, ort: fuss(netz, g), delta: new Vector3() };
    });
  const bestand = [...wald, ...weiden];
  function trocken(x: number, z: number, r: number) {
    // Zum neu geformten Bett im Wehrkern beim Setzen 10 cm Quantisierungsreserve.
    const quer = wasser.querAn(x, z, 4);
    if (
      quer &&
      Math.abs(quer.mx - b.ursprung.x) < 60 &&
      Math.abs(quer.mz - b.ursprung.z) < 48 &&
      quer.abstand < (r === 1.08 ? 3.55 : 3.654)
    )
      return false;
    if (nass(x, z)) return false;
    for (let i = 0; i < 16; i++)
      if (nass(x + Math.cos((i * Math.PI) / 8) * r, z + Math.sin((i * Math.PI) / 8) * r)) return false;
    return true;
  }
  let anzahl = 0,
    imWasser = 0;
  for (const stamm of bestand) {
    const { x, y, z } = stamm.ort;
    if (trocken(x, z, 1.08)) continue;
    if (nass(x, z)) imWasser++;
    anzahl++;
    let kosten = Infinity;
    for (let r = 0.5; r <= 14 && r < kosten; r += 0.5)
      for (let i = 0; i < 48; i++) {
        const u = x + r * Math.cos((i * Math.PI) / 24),
          v = z + r * Math.sin((i * Math.PI) / 24);
        if (!trocken(u, v, 1.6)) continue;
        if (bestand.some((s) => s !== stamm && (s.ort.x + s.delta.x - u) ** 2 + (s.ort.z + s.delta.z - v) ** 2 < 4.2 ** 2))
          continue;
        const boden = hoehe(u, v),
          preis = r + Math.abs(boden - y) * 0.25;
        if (preis < kosten) {
          kosten = preis;
          stamm.delta.set(u - x, boden - 0.4 - y, v - z);
        }
      }
    if (!isFinite(kosten)) throw Error('Kein Uferplatz');
    console.log(
      'Standort',
      stamm.ort.toArray().map((v) => v.toFixed(1)),
      stamm.delta.toArray().map((v) => v.toFixed(1)),
    );
  }
  console.log('Standorte', wald.length, weiden.length, 'im Wasser', imWasser, 'mit Ufersaum', anzahl);
  // D745: Standorte für die Weltbäume (`tools/wehrbaeume.ts`): Fußpunkt, Art und Höhe des Holzes.
  const baeume = wald.map((w) => ({ x: w.ort.x, z: w.ort.z, nadel: w.nadel, holz: w.g.box.max.y - w.g.box.min.y }));
  if (!setzen || !anzahl) return { anzahl, imWasser, bestand: bestand.length, baeume };
  if (bestand.length !== 208) throw Error('Abweichender Waldexport. Vor dem Setzen die Stammzuordnung prüfen.');
  // Weiden liegen als getrennte Objekte in zwei Dateien.
  for (const w of weiden)
    if (w.delta.lengthSq()) {
      for (const n of [w.node, finde(w.node.getName().replace('_Holz', '_Krone'))]) {
        n.setTranslation(new Vector3(...n.getTranslation()).add(w.delta).toArray());
      }
    }
  // Im gepackten Wald keine Dreiecke durchtrennen. Jeder Ast und jede
  // Blattmasse wird als vollständige zusammenhängende Insel umgesetzt.
  function verschiebe(netz: typeof holz, g: (typeof staemme)[number], d: Vector3) {
    if (!d.lengthSq()) return;
    const v = new Vector3(),
      p: number[] = [];
    const lokal = d.clone().applyMatrix3(new Matrix3().setFromMatrix4(netz.m).invert());
    for (const i of g.liste) {
      v.fromArray(netz.pos.getElement(i, p)).add(lokal);
      if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 1) throw Error('Außerhalb der Quantisierung');
      netz.pos.setElement(i, v.toArray());
    }
  }
  const nadeln = wald.filter((w) => w.nadel);
  const laub = wald.filter((w) => !w.nadel);
  function naechster(c: Vector3, baeume: typeof wald) {
    let best = Infinity,
      baum = baeume[0];
    for (const w of baeume) {
      const preis = w.g.box.distanceToPoint(c);
      if (preis < best) {
        best = preis;
        baum = w;
      }
    }
    return baum;
  }
  const aeste = new Map(wald.map((w) => [w.g, w]));
  for (const g of holz.gruppen) {
    const w = aeste.get(g) ?? naechster(g.box.getCenter(new Vector3()), laub);
    aeste.set(g, w);
    verschiebe(holz, g, w.delta);
  }
  for (const name of ['WaldLaub', 'WaldNadeln']) {
    const netz = teile(finde(name));
    for (const g of netz.gruppen) {
      const c = g.box.getCenter(new Vector3());
      let w = naechster(c, name === 'WaldNadeln' ? nadeln : laub);
      if (name === 'WaldLaub') {
        let d = w.g.box.distanceToPoint(c);
        for (const [ast, baum] of aeste) {
          if (baum.nadel || Math.abs(c.x - baum.ort.x) > 10 || Math.abs(c.z - baum.ort.z) > 10) continue;
          const preis = ast.box.distanceToPoint(c);
          if (preis < d) {
            d = preis;
            w = baum;
          }
        }
      }
      verschiebe(netz, g, w.delta);
    }
  }
  for (const [t, doc] of [
    ['gruen', gruen],
    ['bauten', bau],
  ] as const) {
    if (t === 'bauten' && !weiden.some((w) => w.delta.lengthSq())) continue;
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    await io.write('public/bauten/stauwehr-' + t + '.glb', doc);
  }
  return { anzahl, imWasser, bestand: bestand.length, baeume };
}
if (process.argv[1]?.endsWith('wehrwald.ts')) await pruefeWehr(process.argv.includes('--setzen'));
