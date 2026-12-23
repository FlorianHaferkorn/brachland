/**
 * D944: Mauern, Felsen und Stämme der Zielbild-Szenen als Kollisionskörper.
 *
 * Die Felsmulde aus der Zielbild-Szene (D448) kam ohne Körper ins Spiel: Figur, Wolf und Kamera gingen durch ihre Mauern
 * und Bäume. `tools/staemme.ts` kennt nur die Holznetze des Szenenbaus. Hier wird jedes feste Netz in Säulen von
 * `ZELLE` zerlegt; es zählt, was über dem gebackenen Boden zwischen Knie und Kopf im Weg ist. So bleibt ein Bogen begehbar und
 * ein Ast über dem Kopf stört nicht. Flaches (Kiesel, Streu, Pflaster, Schutt) und Laub zählen nicht.
 *
 *   npx tsx tools/szenenkoerper.ts      schreibt public/bauten-ziel/koerper.json
 *
 * Zeile: [x, z, oben]: Mitte der Säule in Weltmetern, Oberkante in Szenenmetern.
 */
import { NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS, type InstancedMesh } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

const ORDNER = 'public/bauten-ziel';
export const ZELLE = 0.4;
/** Höhenraster der Säulen. */
const STUFE = 0.2;
/** Was zwischen Knie und Kopf im Weg ist, hält die Figur auf; Niedrigeres übersteigt sie. */
const GEH_VON = 0.55, GEH_BIS = 1.6;
const FEST = /^(Mauer[A-Z](_Bogen|_Kronstein)?|Stuetzmauer(_Kronstein)?|Fels(R)?\d+)$/;
/** Laub und dünne Äste sind keine Körper; sie löst die freie Sicht im Kampf auf (D941). */
const WEICH = /leaves|branches|laub|blatt/i;

export type Koerperzeile = [number, number, number];

type Dreieck = (a: Vector3, b: Vector3, c: Vector3) => void;
function dreiecke(prim: Primitive, m: Matrix4, je: Dreieck): void {
  const pos = prim.getAttribute('POSITION')!, idx = prim.getIndices(), n = idx ? idx.getCount() : pos.getCount(), v = [0, 0, 0];
  const e: Vector3[] = [];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); e.push(new Vector3(v[0], v[1], v[2]).applyMatrix4(m)); }
  const k = (i: number) => e[idx ? idx.getScalar(i) : i];
  for (let i = 0; i + 2 < n; i += 3) je(k(i), k(i + 1), k(i + 2));
}

/** Punkte auf dem Dreieck, enger als eine Stufe. */
function abtasten(a: Vector3, b: Vector3, c: Vector3, je: (x: number, y: number, z: number) => void): void {
  const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (STUFE * 0.75)));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
    const u = i / n, v = j / n, w = 1 - u - v;
    je(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v);
  }
}

export async function berechneKoerper(log = false): Promise<Record<string, Koerperzeile[]>> {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const register = JSON.parse(readFileSync(`${ORDNER}/register.json`, 'utf8')).bauwerke as { name: string; ursprung: { x: number; z: number } }[];
  const aus: Record<string, Koerperzeile[]> = {};
  for (const b of register) {
    const saeulen = new Map<string, Set<number>>(), boden = new Map<string, number>();
    const zelle = (x: number, z: number) => `${Math.floor((x + b.ursprung.x) / ZELLE)},${Math.floor((z + b.ursprung.z) / ZELLE)}`;
    const fuelle = (x: number, y: number, z: number) => {
      const s = zelle(x, z); (saeulen.get(s) ?? saeulen.set(s, new Set()).get(s)!).add(Math.floor(y / STUFE));
    };
    for (const teil of ['boden', 'bauten', 'baeume']) {
      const pfad = `${ORDNER}/${b.name}-${teil}.glb`;
      if (!existsSync(pfad)) continue;
      for (const n of (await io.read(pfad)).getRoot().listNodes()) {
        const netz = n.getMesh(); if (!netz) continue;
        const lage = new Matrix4().fromArray(n.getWorldMatrix());
        if (teil === 'boden') {
          for (const p of netz.listPrimitives()) dreiecke(p, lage, (u, v, w) => abtasten(u, v, w, (x, y, z) => {
            const s = zelle(x, z); boden.set(s, Math.max(boden.get(s) ?? -Infinity, y));
          }));
          continue;
        }
        if (teil === 'bauten' && !FEST.test(n.getName())) continue;
        const inst = n.getExtension<InstancedMesh>('EXT_mesh_gpu_instancing'), lagen: Matrix4[] = [];
        if (inst) {
          const t = inst.getAttribute('TRANSLATION'), r = inst.getAttribute('ROTATION'), g = inst.getAttribute('SCALE');
          for (let i = 0; i < (t ?? r ?? g)!.getCount(); i++) lagen.push(lage.clone().multiply(new Matrix4().compose(
            t ? new Vector3().fromArray(t.getElement(i, [])) : new Vector3(),
            r ? new Quaternion().fromArray(r.getElement(i, [])) : new Quaternion(),
            g ? new Vector3().fromArray(g.getElement(i, [])) : new Vector3(1, 1, 1))));
        } else lagen.push(lage);
        for (const p of netz.listPrimitives()) {
          if (WEICH.test(p.getMaterial()?.getName() ?? '')) continue;
          for (const m of lagen) dreiecke(p, m, (u, v, w) => abtasten(u, v, w, fuelle));
        }
      }
    }
    const zeilen: Koerperzeile[] = [];
    for (const [s, stufen] of saeulen) {
      const [ix, iz] = s.split(',').map(Number), grund = boden.get(s) ?? 0, l = [...stufen].sort((x, y) => x - y);
      // Lücken unter 0,6 m schliessen: Hüllen sind hohl, ein Bogen ist höher.
      for (let i = 0; i < l.length;) {
        let j = i; while (j + 1 < l.length && (l[j + 1] - l[j]) * STUFE <= 0.6) j++;
        const unten = l[i] * STUFE, oben = (l[j] + 1) * STUFE;
        if (unten < grund + GEH_BIS && oben > grund + GEH_VON) { zeilen.push([+((ix + .5) * ZELLE).toFixed(1), +((iz + .5) * ZELLE).toFixed(1), +oben.toFixed(1)]); break; }
        i = j + 1;
      }
    }
    aus[b.name] = zeilen.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    if (log) console.log(`${b.name}: ${zeilen.length} Säulen sperren den Weg`);
  }
  return aus;
}

if (process.argv[1]?.endsWith('szenenkoerper.ts'))
  writeFileSync(`${ORDNER}/koerper.json`, JSON.stringify(await berechneKoerper(true)) + '\n');
