/**
 * BRACHLAND — Die zwei Eimer der Magd (D864)
 *
 * Blecheimer, 29 cm hoch, 28 cm weit, wie ein handelsüblicher Zehnlitereimer; Drahtbügel mit blauem Garn am Griff.
 * Ein Netz mit Farben je Punkt und ein Material, also ein Aufruf je Eimer. Sie hängen senkrecht unter der Hand.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HOCH = 0.29, BUEGEL = 0.17;
/** Bodenabstand des abgestellten Eimers ist 0; getragen hängt er mit dem Griff in der Hand. */
export const EIMER_HAENGT = HOCH + BUEGEL;

function gefaerbt(g: THREE.BufferGeometry, farbe: string): THREE.BufferGeometry {
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(f, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(f, 3));
  const o = g.index ? g.toNonIndexed() : g;
  o.deleteAttribute('uv');
  return o;
}

export function baueEimer(): { eimer: [THREE.Mesh, THREE.Mesh]; wasser: [THREE.Mesh, THREE.Mesh]; entsorge: () => void } {
  const wand = new THREE.CylinderGeometry(.14, .105, HOCH, 16, 1, true).translate(0, HOCH / 2, 0);
  const boden = new THREE.CircleGeometry(.105, 16).rotateX(-Math.PI / 2).translate(0, .012, 0);
  const rand = new THREE.TorusGeometry(.14, .006, 5, 16).rotateX(Math.PI / 2).translate(0, HOCH, 0);
  const buegel = new THREE.TorusGeometry(.14, .0035, 4, 14, Math.PI).scale(1, BUEGEL / .14, 1).translate(0, HOCH, 0);
  const garn = new THREE.CylinderGeometry(.011, .011, .1, 7).rotateZ(Math.PI / 2).translate(0, HOCH + BUEGEL, 0);
  const netz = mergeGeometries([gefaerbt(wand, '#7d8482'), gefaerbt(boden, '#5c6260'), gefaerbt(rand, '#8f9693'),
    gefaerbt(buegel, '#6b706e'), gefaerbt(garn, '#3f5f8a')])!;
  const spiegel = new THREE.CircleGeometry(.13, 16).rotateX(-Math.PI / 2).translate(0, HOCH * .82, 0);
  const blech = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .45, side: THREE.DoubleSide });
  const nass = new THREE.MeshStandardMaterial({ color: '#2c3b3d', roughness: .08, metalness: 0 });
  const bau = () => { const m = new THREE.Mesh(netz, blech); m.castShadow = true; m.receiveShadow = true; return m; };
  const eimer: [THREE.Mesh, THREE.Mesh] = [bau(), bau()];
  const fuelle = (e: THREE.Mesh) => { const w = new THREE.Mesh(spiegel, nass); e.add(w); return w; };
  const wasser: [THREE.Mesh, THREE.Mesh] = [fuelle(eimer[0]), fuelle(eimer[1])];
  return { eimer, wasser, entsorge: () => { for (const x of [wand, boden, rand, buegel, garn, netz, spiegel]) x.dispose(); blech.dispose(); nass.dispose(); } };
}
