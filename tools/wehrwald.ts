/** D568/D749. Prüft, dass Bäume (`content/stauwehr-baeume.json`) und Weiden am Stauwehr trocken stehen. */
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync } from 'node:fs';
import BAEUME from '../content/stauwehr-baeume.json';
import { Box3, Vector3, Matrix4, Mesh, MeshBasicMaterial, Raycaster, DoubleSide } from 'three';
// Die Ortswahl muss vor dem ersten Import der Höhen- und Wasserfunktionen stehen.
if (process.argv[1]?.endsWith('wehrwald.ts')) {
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?ziel=stauwehr') });
}
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueWeiher } = await import('../src/world/weiher.js');
const { baueWasserfeld } = await import('../src/world/wasserfeld.js');
const { anWeidenplatz, BAUWERKE, WEIDENPLATZ } = await import('../src/world/bauwerke.js');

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
type Netz = ReturnType<typeof teile>;
/** Nur der Fußring ist der Standort. Äste und Wurzelfächer dürfen über den Fluss ragen. */
function fuss(netz: Netz, g: Netz['gruppen'][number]) {
  const ring = new Box3(),
    v = new Vector3(),
    p: number[] = [];
  for (const i of g.liste) {
    v.fromArray(netz.pos.getElement(i, p)).applyMatrix4(netz.m);
    if (v.y < g.box.min.y + 0.09) ring.expandByPoint(v);
  }
  return ring.getCenter(new Vector3());
}
export async function pruefeWehr() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  const bau = await io.read('public/bauten/stauwehr-bauten.glb');
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt);
  const wasser = baueWasserfeld(welt, feld.breiteMeter, feld.tiefeMeter);
  const hoehe = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const wehr = bau.getRoot().listNodes().find((n) => n.getName() === 'Wehr')!,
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
  // Auch die gelichteten Standorte des alten Walds werden geprüft, sie bleiben als Reserve in den Daten.
  const liste = (l: number[][], nadel?: boolean) => l.map(([x, z]) => ({ x, z, nadel }));
  const baeume = [...liste(BAEUME.nadelbaum, true), ...liste(BAEUME.laubbaum, false), ...liste(BAEUME.gelichtet)];
  const weiden = bau
    .getRoot()
    .listNodes()
    .filter((n) => /^Weide\d+_Holz$/.test(n.getName()))
    .map((node) => {
      const netz = teile(node);
      const g = netz.gruppen.sort((a, b) => b.box.max.y - b.box.min.y - (a.box.max.y - a.box.min.y))[0];
      const ort = fuss(netz, g);
      if (node.getName() !== WEIDENPLATZ?.name + '_Holz') return ort;
      const [x, z] = anWeidenplatz(ort.x, ort.z);
      return ort.set(x, ort.y, z);
    });
  const standorte: { x: number; z: number }[] = [...baeume, ...weiden];
  function trocken(x: number, z: number, r: number) {
    // Abstand zum neu geformten Bett im Wehrkern.
    const quer = wasser.querAn(x, z, 4);
    if (
      quer &&
      Math.abs(quer.mx - b.ursprung.x) < 60 &&
      Math.abs(quer.mz - b.ursprung.z) < 48 &&
      quer.abstand < 3.55
    )
      return false;
    if (nass(x, z)) return false;
    for (let i = 0; i < 16; i++)
      if (nass(x + Math.cos((i * Math.PI) / 8) * r, z + Math.sin((i * Math.PI) / 8) * r)) return false;
    return true;
  }
  const nasse = standorte.filter(({ x, z }) => !trocken(x, z, 1.08));
  const imWasser = nasse.filter(({ x, z }) => nass(x, z)).length;
  console.log('Standorte', baeume.length, weiden.length, 'im Wasser', imWasser, 'ohne Ufersaum', nasse.length);
  return { anzahl: nasse.length, imWasser, bestand: standorte.length, baeume };
}
if (process.argv[1]?.endsWith('wehrwald.ts')) await pruefeWehr();
