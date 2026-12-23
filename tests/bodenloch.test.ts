/** D722: Nur Bodenblöcke am gebackenen Zielboden tragen das Programm mit `discard`; alle übrigen behalten die frühe
 * Tiefenprüfung. Das Loch selbst muss dabei erhalten bleiben, sonst stäche der Spielboden durch die Felsmulde. */
import assert from 'node:assert/strict';
import * as THREE from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1'), configurable: true });
const { baueBodenMaterial, beruehrtBodenloch } = await import('../src/world/bodenmaterial.js');
const { BAUWERKE } = await import('../src/world/bauwerke.js');

const boden = (loch: boolean) => {
  const m = baueBodenMaterial(undefined, undefined, false, false, false, false, loch);
  const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(s as never, {} as never);
  return { ...s, schluessel: m.customProgramCacheKey() };
};
const ohne = boden(false), mit = boden(true);
assert(!/\bdiscard\b/.test(ohne.fragmentShader), 'Der gewöhnliche Boden darf kein discard tragen');
assert(!('uBodenLoch' in ohne.uniforms));
assert.match(mit.fragmentShader, /distance\(vWeltPos\.xz, uBodenLoch\.xy\) < uBodenLoch\.z\) discard;/);
assert('uBodenLoch' in mit.uniforms);
assert.notEqual(ohne.schluessel, mit.schluessel, 'Beide Programme brauchen eigene Schlüssel');

const orte = BAUWERKE.filter(b => b.boden);
assert(orte.length > 0, 'Die Welt braucht einen gebackenen Zielboden');
const block = (x: number, z: number) => new THREE.PlaneGeometry(256, 256).rotateX(-Math.PI / 2).translate(x, 0, z);
for (const b of orte) {
  const x = b.ursprung.x + b.boden!.mitte.x, z = b.ursprung.z - b.boden!.mitte.y;
  assert(beruehrtBodenloch(block(x, z)));
  // Der Lochrand liegt gerade noch im Nachbarblock.
  assert(beruehrtBodenloch(block(x + 128 + b.boden!.radius - 1, z)));
  assert(!beruehrtBodenloch(block(x + 1000, z)));
}

// Auch mit Wiesenbereich liest der Boden unsichtbare Scan-Lagen nicht mehr, außer wo eine Zusatzschicht sie braucht.
const { baueWiesenbereich } = await import('../src/world/wiesenbereich.js');
const wiese = baueBodenMaterial(baueWiesenbereich(new THREE.Vector4(0, 0, 1 / 100, 1 / 100)));
const w = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
wiese.onBeforeCompile(w as never, {} as never);
assert('BODENSCAN_FARBE' in wiese.defines!);
assert(w.fragmentShader.includes('bool alleLagen = wiesenbereichGewicht(vWeltPos.xz) > 0.0;'));
assert(ohne.fragmentShader.includes('bool alleLagen = false;'));
console.log('Bodenloch: Programmtrennung, Blockwahl und Scan-Lagen bestanden');
