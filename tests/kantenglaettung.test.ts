/** D739: Auswahl der Glättung und Kantendeckung nur an ausgestanzten Karten. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { deckeKarten, DECKUNG_GLSL, haengeDeckungEin, liesKanten } from '../src/world/kantenglaettung.js';

assert.deepEqual(liesKanten(null), { msaa: 0, smaa: false, taa: false }, 'Vorgabe muss aus sein');
assert.deepEqual(liesKanten('msaa2,smaa'), { msaa: 2, smaa: true, taa: false });
assert.deepEqual(liesKanten('taa'), { msaa: 0, smaa: false, taa: true });
assert.deepEqual(liesKanten('msaa8'), { msaa: 0, smaa: false, taa: false });

const vorher = THREE.ShaderChunk.alphatest_fragment;
// Fällt der Name in three weg, liefe die Deckung still ins Leere.
assert(vorher.includes('ALPHA_TO_COVERAGE') && vorher.includes('diffuseColor.a'));
haengeDeckungEin(liesKanten('smaa'));
assert.equal(THREE.ShaderChunk.alphatest_fragment, vorher);
haengeDeckungEin(liesKanten('msaa2'));
assert.equal(THREE.ShaderChunk.alphatest_fragment, DECKUNG_GLSL);
THREE.ShaderChunk.alphatest_fragment = vorher;

const karte = new THREE.MeshStandardMaterial({ alphaTest: .5 }), stein = new THREE.MeshStandardMaterial(),
  glas = new THREE.MeshStandardMaterial({ alphaTest: .5, transparent: true });
const szene = new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry(), [karte, stein]), new THREE.Mesh(new THREE.BufferGeometry(), glas));
const gesehen = new WeakSet<THREE.Material>();
assert.equal(deckeKarten(szene, gesehen), 1);
assert(karte.alphaToCoverage && !stein.alphaToCoverage && !glas.alphaToCoverage);
assert.equal(deckeKarten(szene, gesehen), 0, 'zweiter Durchgang übersetzt nichts neu');
// Die Zwischenbilder von SMAA sind in three privat. Heißen sie einmal anders, soll das hier auffallen und nicht im Spiel.
const { SMAAPass } = await import('three/examples/jsm/postprocessing/SMAAPass.js');
assert('_edgesRT' in SMAAPass.prototype || /this\._edgesRT = .*[^]*this\._weightsRT = /.test(SMAAPass.toString()));
console.log('kantenglaettung: ok');
