/**
 * D1844 · node tools/schneiderei/tresenpaket.mjs <binde.json> <farbe.png> <form-n.png> <haut.png> <ziel.glb>
 * Packt das in der Haltung geschnittene Kleid des Wirts und die Korrekturform seiner Hände zu einem GLB.
 * `TresenForm` trägt je geänderter Ecke des Netzes `Kopf` Nummer, Bindungsort, Versatz und Normale.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { Document } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { bereit, io } from './einkleiden.mjs';

const [plan, farbe, form, haut, ziel] = process.argv.slice(2);
await bereit;
const j = JSON.parse(await readFile(plan, 'utf8')), roh = await readFile(plan.replace(/\.json$/, '.bin'));
const feld = n => { const [ab, zahl, art] = j.felder[n], K = art === 'i' ? Int32Array : Float32Array; return new K(roh.buffer.slice(roh.byteOffset + ab, roh.byteOffset + ab + zahl * 4)); };
const d = new Document(), puffer = d.createBuffer(), szene = d.createScene();
// Budget 1.300 KB je Gestalt: Orte auf 1/32768 m (0,03 mm) gerundet packen sich deutlich kleiner, die Nähte bleiben deckungsgleich.
const grob = a => Float32Array.from(a, x => Math.round(x * 32768) / 32768);
const acc = (typ, daten) => d.createAccessor().setType(typ).setArray(daten).setBuffer(puffer);
d.createExtension(EXTTextureWebP).setRequired(true); d.createExtension(KHRMeshQuantization).setRequired(true);
d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const bild = async (name, pfad, guete) => d.createTexture(name).setMimeType('image/webp').setImage(await sharp(pfad).removeAlpha().webp({ quality: guete, smartSubsample: true }).toBuffer());
const stoff = d.createMaterial('Tresenkleid').setRoughnessFactor(.92).setMetallicFactor(0)
  .setBaseColorTexture(await bild('Tresenkleid Farbe', farbe, 82)).setNormalTexture(await bild('Tresenkleid Form', form, 78));
const kleid = d.createPrimitive().setMaterial(stoff).setIndices(acc('SCALAR', Uint32Array.from(feld('I'))))
  .setAttribute('POSITION', acc('VEC3', grob(feld('P')))).setAttribute('NORMAL', acc('VEC3', feld('N'))).setAttribute('TEXCOORD_0', acc('VEC2', feld('U')))
  .setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(feld('G')))).setAttribute('WEIGHTS_0', acc('VEC4', Uint8Array.from(feld('W'))).setNormalized(true));
await d.transform(quantize({ pattern: /^(NORMAL|TEXCOORD)/, quantizeNormal: 10, quantizeTexcoord: 14 }), reorder({ encoder: MeshoptEncoder, target: 'size' }));
// Nach dem Umsortieren anfügen: Die Nummern der Korrekturecken gelten für das Kopfnetz der Figur.
const zehntel = a => Int16Array.from(a, x => Math.round(x * 1e5)), eck = acc('VEC3', feld('kb'));
const ton = d.createMaterial('Tresenhaut').setBaseColorTexture(await bild('Tresenhaut Ton', haut, 90));
const punkte = d.createPrimitive().setMode(0).setMaterial(ton).setAttribute('POSITION', eck).setAttribute('_VERSATZ', acc('VEC3', zehntel(feld('kd'))))
  .setAttribute('_NEUN', acc('VEC3', Float32Array.from(feld('kn')))).setAttribute('_NR', acc('SCALAR', Uint16Array.from(feld('nr'))));
// Hals und Brust: Der Hals zeigt auf das Hautbild der Figur und bekommt im Spiel deren Hautmaterial. Farbe = Verdeckung.
const hals = d.createPrimitive().setIndices(acc('SCALAR', Uint16Array.from(feld('hI')))).setAttribute('POSITION', acc('VEC3', grob(feld('hP')))).setAttribute('NORMAL', acc('VEC3', feld('hN')))
  .setAttribute('TEXCOORD_0', acc('VEC2', feld('hU'))).setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(feld('hG')))).setAttribute('WEIGHTS_0', acc('VEC4', Uint8Array.from(feld('hW'))).setNormalized(true))
  .setAttribute('COLOR_0', acc('VEC4', Uint8Array.from(feld('hF'), x => Math.round(255 * Math.min(1, x)))).setNormalized(true));
szene.addChild(d.createNode('TresenHals').setMesh(d.createMesh('TresenHals').addPrimitive(hals)).setExtras({ namen: j.namen }));
szene.addChild(d.createNode('TresenKleid').setMesh(d.createMesh('TresenKleid').addPrimitive(kleid)).setExtras({ namen: j.namen }));
szene.addChild(d.createNode('TresenForm').setMesh(d.createMesh('TresenForm').addPrimitive(punkte)).setExtras({ kopfecken: j.kopfecken }));
const aus = await io.writeBinary(d);
await writeFile(ziel, aus);
console.log(ziel.split('/').pop(), aus.length, 'B,', kleid.getIndices().getCount() / 3, 'Dreiecke,', kleid.getAttribute('POSITION').getCount(), 'Ecken');
