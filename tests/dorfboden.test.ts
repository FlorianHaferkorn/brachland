/** D1635. Ladewege und tatsächliche Packung der Wiesenschichten ohne Browser. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as T from 'three';
import daten from '../content/dorfheute.json';

const an = process.argv[2] !== 'aus';
if (an) execFileSync(process.execPath,['--import','tsx',process.argv[1],'aus'],{stdio:'inherit'});
Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?weltlook=1'+'&dorfheute='+Number(an))});
const { baueBodenMaterial } = await import('../src/world/bodenmaterial.js');

// Drei verschiedene Materialkarten. Nur die Bildgrenze simulieren, die
// Auswahl und das Packen des Arrays einschließlich Mip-Filter bleiben echt.
const aufrufe: string[] = [];
T.ImageLoader.prototype.load = (url, da) => {
  aufrufe.push(url);
  const bild = {width:1,height:1,src:url} as HTMLImageElement;
  da?.(bild);
  return bild;
};
let kanal = 0;
const zeichner = {
  setTransform() {},
  drawImage(bild: HTMLImageElement) {
    kanal = bild.src.endsWith('-diff.webp') ? 10 : bild.src.endsWith('-nor.webp') ? 20
      : bild.src.endsWith('-hvr.webp') ? 30 : 0;
  },
  getImageData: () => ({data:new Uint8ClampedArray([kanal+1,kanal+2,kanal+3,255])}),
};
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>zeichner})}});

function baue() {
  const m = baueBodenMaterial();
  const s = {...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>};
  m.onBeforeCompile(s as never,{} as T.WebGLRenderer);
  assert.equal('DORFBODEN' in (m.defines ?? {}),an);
  return s;
}

const shader = baue();
assert.equal(baue().uniforms.uFelsNormal,shader.uniforms.uFelsNormal,'gemeinsamer Bildspeicher');
await new Promise<void>(fertig=>setImmediate(fertig));
const gras = aufrufe.filter(p=>p.includes('dorf11'));
assert.deepEqual(gras,an ? ['diff','nor','hvr'].map(k=>'/material/dorf11/leafy_grass-'+k+'.webp') : []);
assert.equal(aufrufe.filter(p=>p.endsWith('/fels-normal.webp')).length,1);
const t = shader.uniforms.uFelsNormal.value;
assert.equal(t instanceof T.DataArrayTexture,an);
const f = shader.fragmentShader;
assert.equal(f.includes('float dorfBodenmaske'),an);
assert.equal(f.includes('dorfGrund && (alleLagen'),an);
assert.equal(f.includes('dorfAnteil == 1. ? 0. : scanGewicht.x'),an);
assert.equal(f.includes('mix(pomLagen,4.,dorfMaske*pomAnteil.x)'),an);
assert.equal(f.includes('hof*smoothstep(5.,8.,pomAbstand)'),an);
assert.equal(f.includes('hof*smoothstep(3.5,5.,pomAbstand)'),an);
assert.equal(f.match(/uniform (?:highp )?sampler2D(?:Array)? uFelsNormal;/g)?.length,1);
if (an) {
  assert.deepEqual([...t.image.data],[1,2,3,255,11,12,13,31,21,22,32,33]);
  assert.ok(t.generateMipmaps && t.minFilter===T.LinearMipmapLinearFilter);
  for (const p of daten.muster.wiese.torweg) assert.ok(f.includes('vec2('+p.join(',')+')'));
  assert.ok(f.includes('dorfHoehe(w, dxW, dyW)') && f.includes('vec3(felsUv.xy,0.)'));
  assert.ok(f.includes('scanAufWelt(blatt,scanBasis)') && f.includes('dorfRelief.z, dorfAnteil)'));
}
console.log('Dorfwiese',an?'an':'aus',gras.length,'zusätzliche Bildabrufe');
