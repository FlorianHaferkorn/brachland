/** D1060: Nur Figuren rücken ihre Schattentiefe ans Licht; Richtung, Größe und Grenze des Versatzes. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FIGURSCHATTEN, haengeFigurschattenEin, liesFigurschatten } from '../src/world/figurschatten.js';

const V = { dicke: .08, wurf: .5, empfang: .25 };
assert.deepEqual(liesFigurschatten(null, .56), FIGURSCHATTEN);
assert(FIGURSCHATTEN.wurf < .56);
assert.deepEqual(liesFigurschatten('0', .56, V), { dicke: 0, wurf: 0, empfang: 0 });
assert.deepEqual(liesFigurschatten('0.1,0.4,0.2', .56), { dicke: .1, wurf: .4, empfang: .2 });
// Mehr als der Versatz der Karte würde Boden vor der Figur beschatten.
assert(liesFigurschatten('0.1,1', .56).wurf < .56);

const wurzelnVorher = [THREE.ShaderLib.depth.vertexShader, THREE.ShaderChunk.shadowmap_vertex];
haengeFigurschattenEin(699.5, .56, { dicke: 0, wurf: 0, empfang: .3 });
assert.deepEqual([THREE.ShaderLib.depth.vertexShader, THREE.ShaderChunk.shadowmap_vertex], wurzelnVorher, 'ausgeschaltet bleibt three unberührt');
haengeFigurschattenEin(699.5, .56, { dicke: .08, wurf: .5, empfang: .25 });
const wurf = /gl_Position\.z -= ([\d.]+) \* gl_Position\.w;\s+#endif/.exec(THREE.ShaderLib.depth.vertexShader);
assert(/gl_Position\.xy \+= 0\.0800 \*/.test(THREE.ShaderLib.depth.vertexShader));
// Namen aus dem Skelett-Baustein von three, auf die sich der Eingriff stützt.
assert(['boneMatX', 'boneMatW'].every(n => THREE.ShaderChunk.skinbase_vertex.includes('mat4 ' + n)) && THREE.ShaderChunk.skinning_pars_vertex.includes('bindMatrixInverse'));
const empfang = /#ifdef USE_SKINNING\s+vDirectionalShadowCoord\[ i \]\.z -= ([\d.]+) \*/.exec(THREE.ShaderChunk.shadowmap_vertex);
assert(wurf && empfang, 'Stelle in three nicht gefunden');

// Gegen die echte Schattenkamera: Der Versatz muss 0,5 m Weg zum Licht entsprechen.
const k = new THREE.OrthographicCamera(-250, 250, 250, -250, .5, 700); k.updateMatrixWorld(true);
const ndc = (z: number) => new THREE.Vector3(0, 0, z).project(k).z;
assert(Math.abs((ndc(-300) - ndc(-299.5)) - Number(wurf[1])) < 1e-6);
assert(Math.abs((ndc(-300) - ndc(-299.75)) / 2 - Number(empfang[1])) < 1e-6);
[THREE.ShaderLib.depth.vertexShader, THREE.ShaderChunk.shadowmap_vertex] = wurzelnVorher as [string, string];
console.log('figurschatten: ok');
