/**
 * BRACHLAND — Bauwerke packen (ADR-0006, Stufe 2): Texturen nach WebP, Ecken schweissen,
 * Unbenutztes weg, Geometrie mit Meshopt komprimieren. Gruen besteht nur aus Geometrie:
 * Texturkompression allein liess Stauwehr bei 31 MB. Meshopt erhaelt deren quantisierte
 * Attribute exakt; die Engine bringt den Decoder bereits ueber useGLTF mit.
 *
 *   npx tsx tools/bautenpack.ts public/bauten/*.glb
 *   npx tsx tools/bautenpack.ts --verlustfrei --aus .cache/neuer-bau.glb public/bauten/stauwehr-gruen.glb
 * --verlustfrei: bestehende Attribute/Texturen nicht erneut quantisieren oder verlustbehaftet packen.
 * --aus: genau eine Eingabe in eine neue Datei schreiben, ohne die Quelle zu aendern.
 * --kante N: groesste Texturkante (Vorgabe 1024); 2048 fuer die Zielbild-Mauern (D448, gebacken mit 2048).
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, type InstancedMesh } from '@gltf-transform/extensions';
import { dedup, instance, prune, quantize, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { teilePflanzenfelder } from './pflanzenfelder.js';
import { texturluecken } from './texturluecken.js';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// D1721. Ein Netz aus den sechs Originaldreiecken je Blatt. Anders als bei
// pflanzenexport liegt der Blattansatz im Triebnetz bereits in Hausmetern vor.
async function blattinstanzen(eingabe:string,aoPfad?:string) {
  const {form,orte,extras}:{form:number[][];orte:number[][];extras:Record<string,unknown>} =
    JSON.parse(readFileSync(eingabe,'utf8'));
  const d=new Document(), szene=d.createScene().setExtras(extras), puffer=d.createBuffer();
  const feld=(werte:number[],typ:'VEC3'|'VEC2')=>d.createAccessor().setType(typ)
    .setArray(new Float32Array(werte)).setBuffer(puffer);
  const blatt=d.createMesh('Efeublatt').addPrimitive(d.createPrimitive()
    .setAttribute('POSITION',feld(form.flatMap(p=>p.slice(0,3)),'VEC3'))
    .setAttribute('TEXCOORD_0',feld(form.flatMap(p=>p.slice(3)),'VEC2')));
  for (const [x,y,z,l,w] of orte) szene.addChild(d.createNode().setMesh(blatt)
    .setTranslation([x,y,z]).setRotation([0,0,Math.sin(w/2),Math.cos(w/2)]).setScale([l,l,l]));
  await d.transform(instance({min:2}));
  const knoten=szene.listChildren()[0].setName('Efeublatt');
  const gruppe=knoten.getExtension<InstancedMesh>('EXT_mesh_gpu_instancing');
  if (!gruppe || gruppe.getAttribute('TRANSLATION')?.getCount()!==orte.length) throw Error('Efeu unvollständig');
  if (aoPfad) {
    // Umlicht je Blatt als RGB (szenenexport.py, UMLICHT_TEILER), früher nur die Verdeckung als eine Zahl.
    const ao=(JSON.parse(readFileSync(aoPfad,'utf8')) as (number|number[])[]).map(a=>typeof a==='number'?[a,a,a]:a);
    if (ao.length!==orte.length || !ao.every(a=>a.length===3 && a.every(k=>Number.isFinite(k) && k>=0 && k<=1))) throw Error('Blattlicht passt nicht');
    gruppe.setAttribute('_COLOR_0',feld(ao.flat(),'VEC3'));
  }
  return d;
}

export async function packeBauwerk(eingabe: string, ausgabe: string, verlustfrei = false, kante = 1024, instanzen = false, pflanzenfelder = false, haus = false, blattAO?:string) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
  });
  const vorher = statSync(eingabe).size;
  const efeu=haus && instanzen && eingabe.endsWith('.json');
  const doc = efeu ? await blattinstanzen(eingabe,blattAO) : await io.read(eingabe);
  if (!efeu && instanzen) await doc.transform(instance({ min: 2 }));
  if (haus && !efeu && !verlustfrei) await doc.transform(texturluecken());
  if (!verlustfrei) {
    await doc.transform(
      weld(),
      // Positionen 14 Bit (bei 300 m Ausdehnung 2 cm — unter der Steinfuge), Normalen und Farben 8 Bit
      quantize({ quantizePosition: haus ? 16 : 14, quantizeNormal: 8, quantizeColor: 8, quantizeTexcoord: haus ? 16 : 12 }),
      dedup({keepUniqueNames:haus}),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [kante, kante] }),
    );
  }
  if (pflanzenfelder) console.log('Pflanzenfelder:', await teilePflanzenfelder(doc));
  // Nur der Codec, ohne meshopt()-Transform: der wuerde erneut quantisieren und umsortieren.
  // QUANTIZE bezeichnet hier den Codec-Modus fuer vorhandene Attribute, keinen neuen Quantisierungsschritt.
  // FILTER waere verlustbehaftet. TRIANGLES darf lediglich den Startindex eines Dreiecks zyklisch drehen.
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  mkdirSync(dirname(ausgabe), { recursive: true });
  await io.write(ausgabe, doc);
  const nachher = statSync(ausgabe).size;
  const tris = doc.getRoot().listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
  return { vorher, nachher, dreiecke: tris, texturen: doc.getRoot().listTextures().length, netze: doc.getRoot().listMeshes().length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const eingaben: string[] = [];
  let haus = false, blattAO:string|undefined;
  let verlustfrei = false;
  let ausgabe: string | undefined;
  let kante = 1024;
  let instanzen = false;
  let pflanzenfelder = false;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--haus') haus=true;
    else if (args[i] === '--blatt-ao') blattAO=args[++i];
    else if (args[i] === '--verlustfrei') verlustfrei = true;
    else if (args[i] === '--kante') kante = Number(args[++i]);
    else if (args[i] === '--pflanzenfelder') pflanzenfelder = true;
    else if (args[i] === '--instanz') instanzen = true;
    else if (args[i] === '--aus') {
      if (ausgabe || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--aus braucht genau einen Ausgabepfad.');
      ausgabe = args[++i];
    } else if (args[i].startsWith('--')) throw new Error(`Unbekannte Option: ${args[i]}`);
    else eingaben.push(args[i]);
  }
  if (!eingaben.length || (ausgabe && eingaben.length !== 1)) throw new Error('Mindestens eine Eingabe erforderlich; mit --aus genau eine.');
  if (ausgabe && existsSync(ausgabe)) throw new Error(`Ausgabe existiert bereits: ${ausgabe}. Fuer einen neuen Lauf einen neuen Namen verwenden.`);
  for (const eingabe of eingaben) {
    const ziel = ausgabe ?? eingabe;
    const m = await packeBauwerk(eingabe, ziel, verlustfrei, kante, instanzen, pflanzenfelder, haus, blattAO);
    console.log(`${ziel}: ${(m.vorher / 1048576).toFixed(2)} → ${(m.nachher / 1048576).toFixed(2)} MiB · ${m.texturen} Texturen · ${Math.round(m.dreiecke)} Dreiecke · ${m.netze} Netze`);
  }
}
