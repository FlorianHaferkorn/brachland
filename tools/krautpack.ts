/**
 * D747: Nesseln und Blattkraut für verlassene Höfe. Die Netze sind dieselben Poly-Haven-Scans (CC0) wie in der
 * Felsmulde; hier stehen sie einzeln, mit dem Fuss bei y = 0 und der Höhe 1, jedes Blatt als eigene
 * gewölbte Fläche, dazu je eine Fernstufe.
 * Aufruf: npx tsx tools/krautpack.ts → public/props/kraut_scan_hof.glb
 */
import { NodeIO, type Document, type Primitive, type vec3 } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, prune, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const QUELLE = 'public/bauten-ziel/felsmulde-pflanzen.glb', ZIEL = 'public/props/kraut_scan_hof.glb';
/** Netz in der Quelle → Name im Spiel. */
const WAHL: Record<string, string> = { 'Plane.092': 'nessel_a', 'Plane.089': 'nessel_b', 'Plane.097': 'kraut_a', 'Plane.101': 'kraut_b' };
/** Nesseln treiben aus Ausläufern: ein Horst aus mehreren Stängeln, [x, z, Drehung, Höhe] bei Horsthöhe 1. */
const HORST = [[0, 0, 0, 1], [.22, .10, 2.1, .86], [-.17, .20, 4.0, .93], [.03, -.25, 5.3, .78]] as const;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(QUELLE), wurzel = doc.getRoot();

/** Fuss auf y = 0, Mitte auf der Achse, Höhe 1. */
function aufrichten(d: Document, teil: Primitive): void {
  const alt = teil.getAttribute('POSITION')!, min = alt.getMinNormalized([]), max = alt.getMaxNormalized([]);
  const hoehe = max[1] - min[1], neu = new Float32Array(alt.getCount() * 3), p: vec3 = [0, 0, 0];
  for (let i = 0; i < alt.getCount(); i++) {
    alt.getElement(i, p);
    neu.set([(p[0] - (min[0] + max[0]) / 2) / hoehe, (p[1] - min[1]) / hoehe, (p[2] - (min[2] + max[2]) / 2) / hoehe], i * 3);
  }
  teil.setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(neu).setBuffer(alt.getBuffer()));
}

/** Kleinste Quadrate über Normalgleichungen mit Pivotsuche; `a` und `r` werden verbraucht. */
function loese(a: number[][], r: number[][]): number[][] {
  const n = a.length;
  for (let i = 0; i < n; i++) {
    let q = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k][i]) > Math.abs(a[q][i])) q = k;
    [a[i], a[q]] = [a[q], a[i]]; [r[i], r[q]] = [r[q], r[i]];
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = a[k][i] / a[i][i];
      for (let j = i; j < n; j++) a[k][j] -= f * a[i][j];
      for (let j = 0; j < 3; j++) r[k][j] -= f * r[i][j];
    }
  }
  return r.map((zeile, i) => zeile.map(v => v / a[i][i]));
}

type Ecken = { ort: number[]; normale: number[]; uv: number[]; index: number[] };
/**
 * Jedes Blatt des Scans wird eine gewölbte Fläche: Der Ort ist ein Polynom zweiten Grades über der Bildlage, den Umriss
 * trägt der Alphakanal. Kantenkollaps zerdrückte die Blätter zu Splittern und liess nur die Stiele stehen.
 */
function blattflaechen(teil: Primitive, laengs: number, quer: number, jedes = 1): Ecken {
  const ort = teil.getAttribute('POSITION')!, uv = teil.getAttribute('TEXCOORD_0')!, ix = teil.getIndices()!.getArray()!;
  const n = ort.getCount(), eltern = Int32Array.from({ length: n }, (_, i) => i), bekannt = new Map<string, number>();
  const wurzelVon = (i: number) => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = (ort.getElement(i, [0, 0, 0]) as number[]).map(v => v.toFixed(5)).join();
    if (bekannt.has(k)) eltern[wurzelVon(i)] = wurzelVon(bekannt.get(k)!); else bekannt.set(k, i);
  }
  for (let i = 0; i < ix.length; i += 3) { eltern[wurzelVon(ix[i])] = wurzelVon(ix[i + 1]); eltern[wurzelVon(ix[i + 1])] = wurzelVon(ix[i + 2]); }
  const gruppen = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const w = wurzelVon(i); (gruppen.get(w) ?? gruppen.set(w, []).get(w)!).push(i); }
  const aus: Ecken = { ort: [], normale: [], uv: [], index: [] };
  // Fern steht nur jedes zweite Blatt, dafür in doppelter Fläche, die Deckung bleibt gleich.
  let blatt = 0;
  const streckung = Math.sqrt(jedes);
  for (const liste of gruppen.values()) {
    if (liste.length < 7 || blatt++ % jedes) continue;
    // Bildachsen des Blatts: längs und quer, damit das Rechteck eng am Umriss liegt.
    const t = liste.map(i => uv.getElement(i, [0, 0])), mu = t.reduce((s, v) => s + v[0], 0) / t.length, mv = t.reduce((s, v) => s + v[1], 0) / t.length;
    let uu = 0, uw = 0, ww = 0;
    for (const [u, w] of t) { uu += (u - mu) ** 2; uw += (u - mu) * (w - mv); ww += (w - mv) ** 2; }
    const winkel = .5 * Math.atan2(2 * uw, uu - ww), c = Math.cos(winkel), s = Math.sin(winkel);
    const st = t.map(([u, w]) => [c * (u - mu) + s * (w - mv), c * (w - mv) - s * (u - mu)]);
    const s0 = Math.min(...st.map(v => v[0])), s1 = Math.max(...st.map(v => v[0])), t0 = Math.min(...st.map(v => v[1])), t1 = Math.max(...st.map(v => v[1]));
    if (s1 - s0 < 1e-4 || t1 - t0 < 1e-4) continue;
    const basis = (a: number, b: number) => [1, a, b, a * a, a * b, b * b];
    const A = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => i === j ? 1e-4 : 0)), R = Array.from({ length: 6 }, () => [0, 0, 0]);
    liste.forEach((i, k) => {
      const f = basis(2 * (st[k][0] - s0) / (s1 - s0) - 1, 2 * (st[k][1] - t0) / (t1 - t0) - 1), p = ort.getElement(i, []);
      for (let x = 0; x < 6; x++) { for (let y = 0; y < 6; y++) A[x][y] += f[x] * f[y]; for (let y = 0; y < 3; y++) R[x][y] += f[x] * p[y]; }
    });
    const K = loese(A, R), start = aus.ort.length / 3;
    for (let i = 0; i <= laengs; i++) for (let j = 0; j <= quer; j++) {
      const x = 2 * i / laengs - 1, y = 2 * j / quer - 1, f = basis(x, y), fx = [0, 1, 0, 2 * x, y, 0], fy = [0, 0, 1, 0, x, 2 * y];
      const summe = (g: number[]) => [0, 1, 2].map(k => g.reduce((v, w, m) => v + w * K[m][k], 0));
      const p = summe(f), dx = summe(fx), dy = summe(fy);
      const nn = [dx[1] * dy[2] - dx[2] * dy[1], dx[2] * dy[0] - dx[0] * dy[2], dx[0] * dy[1] - dx[1] * dy[0]], l = Math.hypot(...nn) || 1;
      const a = s0 + (x + 1) / 2 * (s1 - s0), b = t0 + (y + 1) / 2 * (t1 - t0);
      aus.ort.push(...p.map((v, k) => K[0][k] + (v - K[0][k]) * streckung)); aus.normale.push(...nn.map(v => v / l)); aus.uv.push(mu + c * a - s * b, mv + s * a + c * b);
    }
    for (let i = 0; i < laengs; i++) for (let j = 0; j < quer; j++) {
      const e = start + i * (quer + 1) + j, g = e + quer + 1;
      aus.index.push(e, g, e + 1, e + 1, g, g + 1);
    }
  }
  return aus;
}

/** Stellt `anzahl` Pflanzen der Gruppe zusammen und schreibt sie als ein Netz. */
function gruppe(d: Document, vorlage: Primitive, e: Ecken, anzahl: number, weite: number): Primitive {
  const p: number[] = [], nn: number[] = [], uv: number[] = [], ix: number[] = [];
  for (const [x, z, dreh, h] of HORST.slice(0, anzahl)) {
    const c = Math.cos(dreh), s = Math.sin(dreh), versatz = p.length / 3;
    for (let i = 0; i < e.ort.length; i += 3) {
      p.push((c * e.ort[i] + s * e.ort[i + 2]) * h + x * weite, e.ort[i + 1] * h, (c * e.ort[i + 2] - s * e.ort[i]) * h + z * weite);
      nn.push(c * e.normale[i] + s * e.normale[i + 2], e.normale[i + 1], c * e.normale[i + 2] - s * e.normale[i]);
    }
    uv.push(...e.uv);
    for (const i of e.index) ix.push(i + versatz);
  }
  const puffer = vorlage.getAttribute('POSITION')!.getBuffer();
  const feld = (typ: 'VEC2' | 'VEC3' | 'SCALAR', w: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) => d.createAccessor().setType(typ).setArray(w).setBuffer(puffer);
  return d.createPrimitive().setMaterial(vorlage.getMaterial()).setAttribute('POSITION', feld('VEC3', new Float32Array(p)))
    .setAttribute('NORMAL', feld('VEC3', new Float32Array(nn))).setAttribute('TEXCOORD_0', feld('VEC2', new Float32Array(uv))).setIndices(feld('SCALAR', new Uint16Array(ix)));
}

/** Die Scans schneiden den Blattrand mit dem Netz. Die Bildlage der Originaldreiecke wird hier zur Alphamaske. */
async function umriss(teile: Primitive[]): Promise<void> {
  const bild = teile[0].getMaterial()!.getBaseColorTexture()!;
  const { data, info } = await sharp(Buffer.from(bild.getImage()!)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const B = info.width, H = info.height, maske = Buffer.alloc(B * H);
  for (const teil of teile) {
    const uv = teil.getAttribute('TEXCOORD_0')!, ix = teil.getIndices()!;
    for (let i = 0; i < ix.getCount(); i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => { const t = uv.getElement(ix.getScalar(i + k), [0, 0]); return [t[0] * B - .5, t[1] * H - .5]; });
      const f = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(f) < 1e-6) continue;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(B - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
          const u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / f, v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / f;
          if (u >= -.02 && v >= -.02 && u + v <= 1.02) maske[y * B + x] = 255;
        }
    }
  }
  // Der Scanhintergrund ist schwarz; wo das vereinfachte Netz übersteht, gehört er nicht zum Blatt.
  for (let i = 0; i < B * H; i++) if (Math.max(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) < 34) maske[i] = 0;
  // Farbe über den Rand hinaus füllen, sonst zieht der Hintergrund in den Mipstufen als Saum ins Blatt.
  const deckend = Buffer.alloc(B * H * 3);
  for (let i = 0; i < B * H; i++) if (maske[i]) data.copy(deckend, i * 3, i * 3, i * 3 + 3);
  const weit = (d: Buffer, channels: 1 | 3) => sharp(d, { raw: { width: B, height: H, channels } }).blur(12).toColourspace(channels === 1 ? 'b-w' : 'srgb').raw().toBuffer();
  const [farbe, menge] = [await weit(deckend, 3), await weit(maske, 1)], aus = Buffer.alloc(B * H * 4);
  let mittel = [0, 0, 0], zahl = 0;
  for (let i = 0; i < B * H; i++) if (maske[i]) { zahl++; for (let k = 0; k < 3; k++) mittel[k] += data[i * 3 + k]; }
  mittel = mittel.map(v => v / zahl);
  for (let i = 0; i < B * H; i++) {
    for (let k = 0; k < 3; k++) aus[i * 4 + k] = maske[i] ? data[i * 3 + k] : menge[i] > 7 ? Math.min(255, farbe[i * 3 + k] * 255 / menge[i]) : mittel[k];
    aus[i * 4 + 3] = maske[i];
  }
  bild.setImage(await sharp(aus, { raw: { width: B, height: H, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toBuffer()).setMimeType('image/webp');
  teile[0].getMaterial()!.setAlphaMode('MASK').setAlphaCutoff(.5).setDoubleSided(true);
  console.log(`Umriss ${B}×${H}, Blattanteil ${(100 * zahl / B / H).toFixed(0)} %`);
}

const netze = new Map(wurzel.listMeshes().map(m => [m.getName(), m]));
for (const art of ['nessel', 'kraut'])
  await umriss(Object.entries(WAHL).filter(([, name]) => name.startsWith(art)).map(([quelle]) => netze.get(quelle)!.listPrimitives()[0]));
for (const n of wurzel.listNodes()) n.dispose();
const szene = wurzel.listScenes()[0];
for (const [quelle, name] of Object.entries(WAHL)) {
  const teil = netze.get(quelle)?.listPrimitives()[0];
  if (!teil) throw new Error(`${quelle} fehlt in ${QUELLE}`);
  const nah = teil.clone();
  nah.setAttribute('COLOR_0', null);
  aufrichten(doc, nah);
  const nessel = name.startsWith('nessel');
  const stufen = [['nah', gruppe(doc, nah, blattflaechen(nah, nessel ? 2 : 3, nessel ? 1 : 2), 3, nessel ? 1 : 7)],
    ['fern', gruppe(doc, nah, blattflaechen(nah, nessel ? 1 : 2, 1, 2), 3, nessel ? 1 : 7)]] as const;
  for (const [stufe, p] of stufen) {
    szene.addChild(doc.createNode(`${name}_${stufe}`).setMesh(doc.createMesh(`${name}_${stufe}`).addPrimitive(p)));
    console.log(`${name}_${stufe}: ${p.getIndices()!.getCount() / 3} Dreiecke`);
  }
}
for (const m of netze.values()) m.dispose();
// Das Kraut steht im Gras: Farbe und Umriss reichen, Normal- und Rauheitskarte sparen Speicher.
for (const m of wurzel.listMaterials()) m.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(.85).setMetallicFactor(0);
await doc.transform(prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(ZIEL, doc);
