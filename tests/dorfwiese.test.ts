/** D1635. Der Bergwiesenbestand der Werkstatt im Gelände von ort-0. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import dorf from '../content/dorfheute.json';

const welt = await ladeSpielwelt('oental', 'dorfheute=1');
const { feld, boden } = welt;
const { DORFWIESE, blockpflanzen, blockanteil, WIESENNETZE, dorfwiesenAnteil, dorfhalm, dorfsaum } = await import('../src/world/dorfwiese.js');
const { sammleWiese } = await import('../src/world/bergwiese.js');
const { wiesennetz } = await import('../src/world/bergwiesenbau.js');
const { baueGrasteppich } = await import('../src/world/grasteppich.js');
const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
const { wegTest } = await import('../src/world/props.js');
const { gesperrt } = await import('../src/world/bauwerke.js');
const { istLoserFeldweg } = await import('../src/world/feldwegrelief.js');
const saum = baueStrassenwuchsfeld(welt.welt, welt.region.strassenkulisse, welt.bewohnt);
const ausgebaut = new Set(welt.region.strassenkulisse?.flatMap(s => s.wege.map(w => w.osmWeg)));
const weg = wegTest(welt.welt, feld, undefined, undefined, (x,z) => (saum.probe(x,z)?.gras ?? 0) > 0, true,
  undefined, w => istLoserFeldweg(w, ausgebaut));
const ort = {
  hoehe: boden.hoeheAn, biom: feld.biom,
  aufgabe: (x: number,z: number) => saum.aufgabeFuer(undefined,x,z),
  wandabstand: (x: number,z: number) => feld.hausplanum?.wandabstand(x,z) ?? Infinity,
  belegt: (x: number,z: number) => weg(x,z) || feld.wasserTiefe(x,z) > .02 || gesperrt(x,z,'streu'),
};
assert.ok(DORFWIESE);
assert.equal(ort.biom(696,-657),'siedlung');
assert.equal(ort.aufgabe(696,-657),0);
const grund = feld.bodenfarbe(696,-657,new T.Color());
assert.ok(grund.r / grund.g < .80,'Grünland für die Streuschicht von D1461');
for (const [x,z] of dorf.muster.wiese.torweg) assert.equal(dorfwiesenAnteil(x,z),0);
for (const [x,z] of [[698,-726],[1486,-702],[1346,420],[362,-485]]) assert.equal(dorfwiesenAnteil(x,z),0);
assert.equal(dorfwiesenAnteil(684,-705),1,'Wiese im Rücksprung des Blocks');
const hoch=blockpflanzen(ort,weg.zurWegkante!);
assert.deepEqual(hoch,blockpflanzen(ort,weg.zurWegkante!));
assert.ok(hoch.some(p=>p.art===2 && ort.wandabstand(p.x,p.z)<.5));
for(const art of [0,1]) assert.ok(hoch.some(p=>p.art===art && ort.wandabstand(p.x,p.z)<1.2));
for(const p of hoch) {
  assert.ok(blockanteil(p.x,p.z)>0 && !ort.belegt(p.x,p.z) && weg.zurWegkante!(p.x,p.z)>=.65);
  const wand=ort.wandabstand(p.x,p.z);
  assert.ok(wand>=.22 && p.y===ort.hoehe(p.x,p.z));
  if(p.art<2) assert.ok(wand<dorf.muster.blocksaum.nesselBisM && p.hoehe>=.6 && p.hoehe<=1.2);
}
assert.deepEqual(sammleWiese(684,-701,ort,new Map(),true,DORFWIESE).filter(p=>!p.nurBild),
  sammleWiese(684,-701,ort,new Map(),true),'Auch vor dem Block bleibt die Spieldeckung gleich');
for (const zug of [0,.5,1]) {
  assert.equal(dorfsaum(0,zug),0);
  assert.equal(dorfsaum(1.8,zug),1);
}
assert.ok(dorfsaum(.8,0) < dorfsaum(.8,1),'Lückige Tropflinie');
const sammlung = () => sammleWiese(696,-657,ort,new Map(),true,DORFWIESE).filter(p => p.nurBild);
const blatt = sammlung();
const dolden = blatt.filter(p => WIESENNETZE[p.art] === 'wildeMoehre' && p.z < -657 && p.z > -664);
assert.ok(dolden.some(p => dolden.some(q => q !== p && Math.hypot(p.x-q.x,p.z-q.z) < 1.5)),
  'Dolden in Gruppen zwischen Torweg und Spieler');
assert.deepEqual(blatt,sammlung());
assert.deepEqual(sammleWiese(696,-657,ort,new Map(),true,DORFWIESE).filter(p => !p.nurBild),
  sammleWiese(696,-657,ort,new Map(),true),'Spielwirksame Halme unverändert');
for (const p of blatt) {
  assert.ok(dorfwiesenAnteil(p.x,p.z) > 0 && !ort.belegt(p.x,p.z));
  assert.ok(ort.wandabstand(p.x,p.z) >= 1.35);
  assert.equal(p.y,boden.hoeheAn(p.x,p.z));
}
for (const art of ['rispe','wildeMoehre','klee'] as const) {
  const i = WIESENNETZE.indexOf(art);
  assert.ok(blatt.some(p => p.art === i), art);
  const nah = wiesennetz(art,1461 + i,false), fern = wiesennetz(art,1461 + i,true);
  assert.ok(fern.index!.count < nah.index!.count);
  if (art === 'wildeMoehre') {
    nah.computeBoundingBox();
    assert.equal(nah.boundingBox!.min.y,0);
    assert.ok(nah.boundingBox!.max.y > .55 && nah.boundingBox!.max.y < .7);
  }
  nah.dispose(); fern.dispose();
}

// Die Dichte und die Regelhöhe müssen im tatsächlichen Feld für die Graskarten ankommen.
const ring = baueGrasteppich(feld,weg,1,12,undefined,0,1,undefined,undefined,false,false,saum,true);
ring.ziehNach(696,-657);
const netz = ring.mesh.children[0];
assert.ok(netz instanceof T.Mesh && netz.material instanceof T.MeshStandardMaterial);
const shader = { ...T.ShaderLib.standard, uniforms: {} as Record<string, T.IUniform> };
netz.material.onBeforeCompile(shader as never, {} as T.WebGLRenderer);
const ursprung = shader.uniforms.uFeldUrsprung.value;
const { width, data } = shader.uniforms.uFeld.value.image;
const stelle = (x: number,z: number) => 4 * (Math.floor(x - ursprung.x) + width * Math.floor(z - ursprung.y));
// Quer über den Saum links im Ausgangsbild. Unter dem Haus bleibt die
// Dichte null. Erst außerhalb des Überstands setzt hoher Wuchs ein.
assert.equal(data[stelle(691.5,-657.5)+1],0);
const kante = stelle(692.5,-657.5), tropfe = stelle(693.5,-657.5);
assert.ok(ort.wandabstand(692.5,-657.5) > 0 && data[kante+1] > 0);
assert.ok(data[kante+2] > .07 && data[kante+2] < data[tropfe+2] && data[tropfe+2] > .2);
assert.ok(shader.uniforms.uTon.value.image.data[kante+3] > .5, 'Trockenes Altgras am Haus');
assert.equal(netz.material.aoMap,null);
assert.ok(netz.receiveShadow && !netz.castShadow);
assert.ok(shader.vertexShader.includes('dot(hofOrt, hofOrt)') && shader.vertexShader.includes('lichterHof'));
assert.ok(shader.fragmentShader.includes('reflectedLight.indirectDiffuse *= mix(.92, 1., vDorfwiese)'));
assert.ok(shader.fragmentShader.includes("streiflicht * vDorfwiese"));
let kniehoch = 0, niedrig = 0;
for (let x = 690.5; x < 701; x++) for (let z = -663.5; z < -656; z++) {
  // Das Bankett dünnt bis 4,5 m Entfernung aus.
  if (dorfwiesenAnteil(x,z) < 1 || ort.wandabstand(x,z) < 2.2 || ort.belegt(x,z) || (saum.probe(x,z)?.rand ?? Infinity) < 4.5) continue;
  const k = stelle(x,z);
  assert.ok(data[k + 1] > .75);
  assert.ok(data[k + 2] >= dorfhalm(0) - 1e-6 && data[k + 2] <= dorfhalm(1) + 1e-6);
  if (data[k + 2] > .45) kniehoch++;
  if (data[k + 2] < .35) niedrig++;
}
assert.ok(kniehoch && niedrig,'Lange und kurze Wuchszüge');
ring.dispose();
