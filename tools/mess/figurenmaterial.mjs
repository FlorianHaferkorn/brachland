/** Materialbeziehungen aus dem GLB-JSON, bevor ein Importer sie umformt. */
import { open } from 'node:fs/promises';

const kartennamen = {
  farbe: 'pbrMetallicRoughness.baseColorTexture',
  normal: 'normalTexture',
  rauheit: 'pbrMetallicRoughness.metallicRoughnessTexture',
  metall: 'pbrMetallicRoughness.metallicRoughnessTexture',
  ao: 'occlusionTexture',
  emission: 'emissiveTexture',
};
export const zuPruefendeKanaele = { farbe: [0, 1, 2], normal: [0, 1], rauheit: [1], metall: [2] };
const bildErweiterungen = ['KHR_texture_basisu', 'EXT_texture_webp', 'EXT_texture_avif'];

export async function liesGlbMaterialdaten(datei) {
  const fd = await open(datei, 'r');
  try {
    const kopf = Buffer.alloc(20);
    const { size } = await fd.stat();
    if ((await fd.read(kopf, 0, kopf.length, 0)).bytesRead !== kopf.length
      || kopf.toString('ascii', 0, 4) !== 'glTF' || kopf.readUInt32LE(4) !== 2
      || kopf.readUInt32LE(8) !== size || kopf.toString('ascii', 16, 20) !== 'JSON'
      || kopf.readUInt32LE(12) > size - kopf.length) throw Error('Ungültiger GLB-Kopf · ' + datei);
    const daten = Buffer.alloc(kopf.readUInt32LE(12));
    let offset = 0;
    while (offset < daten.length) {
      const { bytesRead } = await fd.read(daten, offset, daten.length - offset, kopf.length + offset);
      if (!bytesRead) throw Error('Unvollständiger GLB-Kopf · ' + datei);
      offset += bytesRead;
    }
    return JSON.parse(daten.toString('utf8'));
  } finally { await fd.close(); }
}

function sammleKarten(objekt, pfad = '') {
  return Object.entries(objekt ?? {}).flatMap(([name, wert]) => {
    if (!wert || typeof wert !== 'object' || name === 'extras') return [];
    const key = pfad + name;
    return name.endsWith('Texture') ? [[key, wert]] : sammleKarten(wert, key + '.');
  });
}

function accessorGueltig(daten, index, typen, anzahl) {
  const a = Number.isInteger(index) && daten.accessors?.[index];
  return !!a && typen.includes(a.type) && a.count > 0 && a.count === anzahl;
}

function bildHatQuelle(daten, index) {
  const bild = Number.isInteger(index) && daten.images?.[index];
  return !!bild && (typeof bild.uri === 'string' && bild.uri.length > 0
    || Number.isInteger(bild.bufferView) && (daten.bufferViews?.[bild.bufferView]?.byteLength ?? 0) > 0);
}

export function materialInventar(daten) {
  const teile = [];
  const befund = [];
  const gebundeneBilder = new Set();

  for (const [netz, mesh] of (daten.meshes ?? []).entries()) {
    for (const [teil, p] of (mesh.primitives ?? []).entries()) {
      const material = daten.materials?.[p.material];
      const name = material?.name ?? (p.material === undefined ? 'Standard' : 'Material ' + p.material);
      const anzahl = daten.accessors?.[p.attributes?.POSITION]?.count;
      const uv = Object.keys(p.attributes ?? {}).flatMap(key => {
        const treffer = /^TEXCOORD_(\d+)$/.exec(key);
        return treffer && accessorGueltig(daten, p.attributes[key], ['VEC2'], anzahl) ? [Number(treffer[1])] : [];
      }).sort((a, b) => a - b);
      const vertexfarbe = accessorGueltig(daten, p.attributes?.COLOR_0, ['VEC3', 'VEC4'], anzahl);
      const adresse = { netz, teil, material: name, materialindex: p.material ?? null };
      const karten = {};
      for (const [slot, texturinfo] of sammleKarten(material)) {
        const textur = Number.isInteger(texturinfo.index) && daten.textures?.[texturinfo.index];
        const bildquellen = textur
          ? [textur.source, ...bildErweiterungen.map(e => textur.extensions?.[e]?.source)].filter(i => i !== undefined)
          : [];
        const bilder = [...new Set(bildquellen.filter(i => bildHatQuelle(daten, i)))];
        for (const i of bilder) gebundeneBilder.add(i);
        const uvSatz = texturinfo.extensions?.KHR_texture_transform?.texCoord ?? texturinfo.texCoord ?? 0;
        const uvGueltig = uv.includes(uvSatz);
        karten[slot] = { uvSatz, bilder, verwendbar: uvGueltig && bilder.length > 0 };
        if (!uvGueltig) befund.push({ ...adresse, art: 'uv-satz-fehlt', slot, uvSatz });
        if (!bilder.length || bildquellen.some(i => !bilder.includes(i))) befund.push({ ...adresse, art: 'bildbindung-fehlt', slot });
      }
      const pbr = material?.pbrMetallicRoughness ?? {};
      teile.push({ ...adresse, uv, vertexfarbe, grundfarbfaktor: pbr.baseColorFactor ?? [1, 1, 1, 1],
        rauheitsfaktor: pbr.roughnessFactor ?? 1, karten });
    }
  }
  const bilder = (daten.images ?? []).map((b, index) => ({
    index, name: b.name ?? null, eingebettet: b.bufferView !== undefined || b.uri?.startsWith('data:') === true,
    gebunden: gebundeneBilder.has(index),
  }));
  const ungebundeneBilder = bilder.filter(b => !b.gebunden);
  return { teile, bilder, ungebundeneBilder, befund };
}

function objekt(wert, pfad) {
  if (!wert || typeof wert !== 'object' || Array.isArray(wert)) throw Error('Objekt erwartet · ' + pfad);
}

function pruefeVorgaben(soll, pfad, extra) {
  objekt(soll, pfad);
  for (const key of Object.keys(soll)) {
    if (!['karten', 'variierendeKarten', 'uv', 'farbe', ...extra].includes(key)) throw Error('Unbekannte Materialvorgabe · ' + pfad + '.' + key);
  }
  if (soll.karten !== undefined && (!Array.isArray(soll.karten) || !soll.karten.every(k => Object.hasOwn(kartennamen, k)))) {
    throw Error('Kartenliste erwartet · ' + pfad + '.karten');
  }
  if (soll.variierendeKarten !== undefined && (!Array.isArray(soll.variierendeKarten)
    || !soll.variierendeKarten.every(k => Object.hasOwn(zuPruefendeKanaele, k)))) {
    throw Error('Nur Farb-, Normalen-, Rauheits- und Metallkanäle sind prüfbar · ' + pfad + '.variierendeKarten');
  }
  if (soll.uv !== undefined && (!Array.isArray(soll.uv) || !soll.uv.every(i => Number.isInteger(i) && i >= 0))) {
    throw Error('Liste von UV-Sätzen erwartet · ' + pfad + '.uv');
  }
  if (soll.farbe !== undefined && !['vertex', 'textur', 'vertex-oder-textur'].includes(soll.farbe)) {
    throw Error('Ungültige Farbvorgabe · ' + pfad + '.farbe');
  }
}

export function validiereMaterialSoll(soll) {
  objekt(soll, 'Material-Soll');
  if (!Object.keys(soll).length) throw Error('Mindestens eine Modellrolle im Material-Soll angeben');
  for (const [rolle, modell] of Object.entries(soll)) {
    if (!['welt', 'kampf', 'kandidat'].includes(rolle)) throw Error('Unbekannte Modellrolle im Material-Soll · ' + rolle);
    pruefeVorgaben(modell, rolle, ['materialien', 'keineUngebundenenBilder']);
    if (modell.keineUngebundenenBilder !== undefined && typeof modell.keineUngebundenenBilder !== 'boolean') {
      throw Error('Wahrheitswert erwartet · ' + rolle + '.keineUngebundenenBilder');
    }
    if (modell.materialien !== undefined) {
      objekt(modell.materialien, rolle + '.materialien');
      for (const [name, vorgabe] of Object.entries(modell.materialien)) pruefeVorgaben(vorgabe, rolle + '.materialien.' + name, []);
    }
  }
  return soll;
}

export function pruefeMaterialSoll(inventar, soll) {
  const befund = [];
  const betroffen = new Set();
  function pruefe(teile, vorgabe) {
    for (const teil of teile) {
      const { netz, teil: index, material, karten, uv, vertexfarbe } = teil;
      const adresse = { netz, teil: index, material };
      betroffen.add(netz + '/' + index);
      for (const karte of new Set([...(vorgabe.karten ?? []), ...(vorgabe.variierendeKarten ?? [])])) {
        if (!karten[kartennamen[karte]]) befund.push({ ...adresse, art: 'karte-fehlt', karte });
      }
      for (const uvSatz of vorgabe.uv ?? []) {
        if (!uv.includes(uvSatz)) befund.push({ ...adresse, art: 'soll-uv-fehlt', uvSatz });
      }
      const farbtextur = karten[kartennamen.farbe]?.verwendbar;
      if (vorgabe.farbe === 'vertex' && !vertexfarbe
        || vorgabe.farbe === 'textur' && !farbtextur
        || vorgabe.farbe === 'vertex-oder-textur' && !vertexfarbe && !farbtextur) {
        befund.push({ ...adresse, art: 'farbquelle-fehlt', soll: vorgabe.farbe });
      }
    }
  }
  if (soll.karten !== undefined || soll.variierendeKarten !== undefined || soll.uv !== undefined || soll.farbe !== undefined || soll.materialien === undefined) {
    pruefe(inventar.teile, soll);
  }
  for (const [material, vorgabe] of Object.entries(soll.materialien ?? {})) {
    const teile = inventar.teile.filter(t => t.material === material);
    if (!teile.length) befund.push({ art: 'material-fehlt', material });
    pruefe(teile, vorgabe);
  }
  for (const e of inventar.befund) if (betroffen.has(e.netz + '/' + e.teil)) befund.push(e);
  if (soll.keineUngebundenenBilder) {
    for (const bild of inventar.ungebundeneBilder) befund.push({ art: 'bild-ungebunden', bild });
  }
  return befund;
}

export function kanalAuftraege(inventar, soll) {
  const auftraege = new Map();
  for (const teil of inventar.teile) {
    const materialSoll = Object.hasOwn(soll.materialien ?? {}, teil.material) ? soll.materialien[teil.material] : undefined;
    const karten = new Set([...(soll.variierendeKarten ?? []), ...(materialSoll?.variierendeKarten ?? [])]);
    for (const karte of karten) {
      const bindung = teil.karten[kartennamen[karte]];
      if (bindung?.verwendbar) auftraege.set(teil.materialindex + '/' + karte, {
        material: teil.material, materialindex: teil.materialindex, karte, bilder: bindung.bilder,
      });
    }
  }
  return [...auftraege.values()];
}
