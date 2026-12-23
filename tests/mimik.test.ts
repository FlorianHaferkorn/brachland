/** D934: Die Ausdrücke bewegen das Gesicht wirklich. Bis dahin waren sie bei vier von fünf Köpfen leer, geprüft war nur die Ansteuerung. */
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const GEMEINSAM = ['Lidschluss', 'BlickSeite', 'BlickHoch', 'Laecheln', 'Ernst', 'Sorge'], REDE = ['Offen', 'Rund'];
const KOEPFE: Record<string, string[]> = { 'w-waldlaeufer': GEMEINSAM, 'w-magd': [...GEMEINSAM, 'Lippen', ...REDE], 'w-alte': [...GEMEINSAM, ...REDE], 'm-bursche': [...GEMEINSAM, ...REDE], 'm-wirt': [...GEMEINSAM, ...REDE] };
for (const [datei, soll] of Object.entries(KOEPFE)) {
  const kopf = (await io.read(`public/figuren/held/${datei}-fein.glb`)).getRoot().listMeshes().find(m => m.getName() === 'Kopf')!, p = kopf.listPrimitives()[0]!, namen = kopf.getExtras().targetNames as string[];
  const weite = (name: string) => { const a = p.listTargets()[namen.indexOf(name)]?.getAttribute('POSITION'); assert(a, `${datei}: ${name} fehlt`); let w = 0; for (let i = 0; i < a.getCount(); i++) w = Math.max(w, Math.hypot(...a.getElement(i, []))); return 1000 * w; };
  for (const name of soll) assert(weite(name) > 1.5, `${datei}: ${name} bewegt nur ${weite(name).toFixed(1)} mm`);
  if (soll.includes('Offen')) assert(weite('Offen') > 5 && weite('Offen') < 14, `${datei}: Mund öffnet ${weite('Offen').toFixed(1)} mm`);
}
console.log('✓ Mimik: alle fünf Köpfe bewegen sich, vier davon sprechen');
