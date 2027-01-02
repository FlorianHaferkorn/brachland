/** D1844 · node --import tsx tools/schneiderei/tresen/stand.ts <ziel ohne Endung> [ausgang]
 * Mit `ausgang` in der festen Ausgangshaltung aus ausgang.json, damit die Lösung nicht von der zuletzt eingetragenen Haltung abhängt.
 * Wirt in der Spielaufnahme am Tresen: alle Netze gestellt, Gewichte, Knochen. Figurachsen (+Y oben, Blick nach -Z). */
import * as T from 'three'; import { readFileSync, writeFileSync } from 'node:fs';
const C = process.cwd();
const { liesClips } = await import(C + '/src/spieler/lebendigclips.ts'); const { baueAufnahme } = await import(C + '/src/spieler/bewohneraufnahme.ts'); const { ladeStand } = await import(C + '/tools/mess/standmasse.ts');
const { default: PLAN } = await import(C + '/content/lebendig.json');
if (process.argv[3] === 'ausgang') PLAN.bewohner['dorf-wirt'].handanlage.vorbild = JSON.parse(readFileSync(new URL('ausgang.json', import.meta.url), 'utf8')).stand;
const { scene, clips } = await ladeStand('dorf-wirt', true, false, C + '/public/figuren/held/m-wirt-schneider.glb');
const daten = liesClips(Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin')).buffer), auf = baueAufnahme(daten, scene, clips, 'dorf-wirt', true, .94)!;
const mixer = new T.AnimationMixer(scene); mixer.clipAction(clips.find((c: any) => c.name === 'Idle_Ruhig')!).play(); mixer.update(1 / 30); auf.schritt(1 / 30, true, new T.Vector3()); scene.updateMatrixWorld(true);
const aus: any = { netze: {}, knochen: {} }, stuecke: Buffer[] = []; let ab = 0;
const lege = (a: ArrayLike<number>, art: 'f' | 'i') => { const b = Buffer.from(art === 'f' ? Float32Array.from(a).buffer : Int32Array.from(a).buffer); const o = [ab, a.length, art]; ab += b.length; stuecke.push(b); return o; };
scene.traverse((o: any) => {
  if (o.isBone) aus.knochen[o.name] = o.matrixWorld.toArray();
  if (!o.isSkinnedMesh) return;
  const g = o.geometry as T.BufferGeometry, n = g.attributes.position.count, P = new Float32Array(n * 3), v = new T.Vector3();
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(P, 3 * i); }
  const feld = (k: string) => { const a = g.attributes[k]; if (!a) return; const r: number[] = []; for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) r.push(a.getComponent(i, j)); return lege(r, 'f'); };
  aus.netze[o.name] = { n, punkte: lege(P, 'f'), index: lege(g.index!.array, 'i'), uv: feld('uv'), farbe: feld('color'), gelenk: feld('skinIndex'), gewicht: feld('skinWeight'), namen: o.skeleton.bones.map((b: any) => b.name), invers: o.skeleton.boneInverses.map((m: any) => m.toArray()), bind: o.bindMatrix.toArray(), bahnen: o.userData.bahnen };
});
writeFileSync(process.argv[2] + '.bin', Buffer.concat(stuecke)); writeFileSync(process.argv[2] + '.json', JSON.stringify(aus));
for (const [k, v] of Object.entries(aus.netze) as any) console.log(k, v.n, v.index[1] / 3);
