// D785: Waffen bleiben in der Hand, auch wenn React im Dev-Server (StrictMode) doppelt anlegt und einmal abhängt.
import * as THREE from 'three';
import { haengeWiederAn, merkeHalter } from '../src/kampf/waffenhand.js';

let ok = 0, fehl = 0;
const pruefe = (name: string, bedingung: boolean) => {
  if (bedingung) ok++; else fehl++;
  console.log(`  ${bedingung ? '✓' : '✗'} ${name}`);
};

const figur = new THREE.Group(), hand = new THREE.Bone(), becken = new THREE.Bone();
figur.add(hand, becken);
// Wie `SpielerFigur`: in die Hand hängen, Körperkopie an den Knochen, alte Körperkopien vorher abnehmen.
const lege = () => {
  const waffe = new THREE.Group(); hand.add(waffe);
  const alt: THREE.Object3D[] = [];
  figur.traverse(o => { if (o.name === 'Koerper_klinge') alt.push(o); });
  for (const o of alt) o.removeFromParent();
  const koerper = new THREE.Group(); koerper.name = 'Koerper_klinge'; becken.add(koerper);
  return { waffe, koerper, halter: merkeHalter([waffe, koerper]) };
};

const erster = lege();
lege(); // StrictMode: der zweite Durchlauf wird verworfen, seine Nebenwirkungen bleiben.
haengeWiederAn(erster.halter, figur);
for (const [teil] of erster.halter) teil.removeFromParent(); // Probe-Abhängen
haengeWiederAn(erster.halter, figur);

pruefe('die behaltene Waffe hängt wieder in der Hand', erster.waffe.parent === hand);
pruefe('genau eine Körperkopie, und zwar die behaltene', becken.children.length === 1 && becken.children[0] === erster.koerper);
pruefe('Teile ohne Halter werden nicht gemerkt', merkeHalter([new THREE.Group(), undefined]).length === 0);

console.log(`\n${ok} bestanden, ${fehl} fehlgeschlagen`);
process.exit(fehl ? 1 : 0);
