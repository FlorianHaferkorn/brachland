/** Prüft ausdrücklich verlangte Materialkanäle ohne Farbprofilumwandlung. */
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { zuPruefendeKanaele } from './figurenmaterial.mjs';

export function bildBytes(glb, daten, index) {
  const bild = daten.images[index];
  if (bild.uri?.startsWith('data:')) {
    const treffer = /^data:image\/[^;,]+;base64,(.+)$/s.exec(bild.uri);
    if (!treffer) throw Error('Bild-Daten-URI ohne Base64');
    return Buffer.from(treffer[1], 'base64');
  }
  const view = daten.bufferViews?.[bild.bufferView];
  if (view?.buffer !== 0 || !Number.isInteger(view.byteLength) || view.byteLength <= 0) {
    throw Error('Kein eingebettetes Bild im GLB-Binärpuffer');
  }
  const chunk = 20 + glb.readUInt32LE(12);
  if (chunk + 8 > glb.length || glb.toString('ascii', chunk + 4, chunk + 8) !== 'BIN\0') {
    throw Error('GLB-Binärpuffer fehlt');
  }
  const offset = view.byteOffset ?? 0;
  const ende = offset + view.byteLength;
  if (!Number.isInteger(offset) || offset < 0 || ende > glb.readUInt32LE(chunk) || chunk + 8 + ende > glb.length) {
    throw Error('Bild liegt außerhalb des GLB-Binärpuffers');
  }
  return glb.subarray(chunk + 8 + offset, chunk + 8 + ende);
}

async function farbbereiche(bytes) {
  const bild = sharp(bytes, { limitInputPixels: 16_777_216 });
  const meta = await bild.metadata();
  if (!['srgb', 'rgb16'].includes(meta.space) || meta.channels < 3) throw Error('RGB-Bild erforderlich');
  const { channels } = await bild.stats();
  return { groesse: [meta.width, meta.height], sha256: createHash('sha256').update(bytes).digest('hex'),
    rgb: channels.slice(0, 3).map(c => [c.min, c.max]) };
}

export async function pruefeMaterialKanaele(glb, daten, auftraege) {
  const analysiert = new Map();
  const messwerte = [], befund = [];
  for (const auftrag of auftraege) {
    const { materialindex, material, karte } = auftrag;
    const m = daten.materials?.[materialindex];
    const pbr = m?.pbrMetallicRoughness;
    const faktoren = { normal: m?.normalTexture?.scale, rauheit: pbr?.roughnessFactor,
      metall: pbr?.metallicFactor, farbe: Math.max(...pbr?.baseColorFactor?.slice(0, 3) ?? [1]) };
    const faktor = faktoren[karte] ?? 1;
    const adresse = { material, materialindex, karte };
    if (faktor === 0) befund.push({ ...adresse, art: 'textur-durch-faktor-null' });

    for (const index of auftrag.bilder) {
      const bild = { index, name: daten.images[index].name ?? null };
      if (!analysiert.has(index)) {
        const messung = Promise.resolve().then(() => farbbereiche(bildBytes(glb, daten, index)))
          .catch(e => ({ fehler: e.message }));
        analysiert.set(index, messung);
      }
      const messung = await analysiert.get(index);
      if (messung.fehler) {
        befund.push({ ...adresse, bild, art: 'bildkanal-unpruefbar', grund: messung.fehler });
        continue;
      }
      const kanaele = zuPruefendeKanaele[karte];
      const variiert = kanaele.some(k => messung.rgb[k]?.[0] < messung.rgb[k]?.[1]);
      messwerte.push({ ...adresse, bild, faktor, ...messung, variiert });
      if (!variiert) befund.push({ ...adresse, bild, art: 'bildkanal-konstant', kanaele: kanaele.map(k => 'RGB'[k]) });
    }
  }
  return { messwerte, befund };
}
