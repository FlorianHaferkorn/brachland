/** Zusätzlicher Vertrag für einen GLB im tatsächlichen Spielprofil. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Box3, Vector3, PropertyBinding } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { tsImport } from 'tsx/esm/api';
import { liesGlbMaterialdaten, validiereMaterialSoll } from './figurenmaterial.mjs';

export const hash = daten => createHash('sha256').update(daten).digest('hex');
const istHash = wert => typeof wert === 'string' && /^[a-f0-9]{64}$/.test(wert);
const indexGueltig = (liste, i) => Number.isInteger(i) && i >= 0 && i < (liste?.length ?? 0);
const zahlen = (wert, anzahl) => Array.isArray(wert) && wert.length === anzahl && wert.every(Number.isFinite);

export function validiereSpielSoll(soll) {
  assert(Array.isArray(soll.modelle) && soll.modelle.length, 'Spiel-Soll braucht Modelle');
  assert.equal(new Set(soll.modelle.map(m => m.id)).size, soll.modelle.length, 'Doppelte Modellkennung');
  for (const m of soll.modelle) {
    assert(typeof m.id === 'string' && m.id && typeof m.datei === 'string' && m.datei && istHash(m.sha256), 'Datei, ID und SHA-256 erforderlich');
    assert(Number.isFinite(m.massstab) && m.massstab > 0 && zahlen(m.ausdehnungM, 3) && m.ausdehnungM.every(x => x > 0)
      && Number.isFinite(m.toleranzM) && m.toleranzM > 0, 'Maß, Skalierung und Toleranz erforderlich · ' + m.id);
    for (const feld of ['gelenke', 'sichtbareNetze', 'sichtbareDreiecke'])
      assert(Number.isInteger(m[feld]) && m[feld] >= 0, feld + ' fehlt · ' + m.id);
    assert(Array.isArray(m.clips) && new Set(m.clips).size === m.clips.length && m.clips.every(c => typeof c === 'string' && c),
      'Eindeutige Clipnamen erforderlich · ' + m.id);
    if (m.clipsGenau !== undefined)
      assert(typeof m.clipsGenau === 'boolean' && !m.clipQuelle, 'clipsGenau gilt nur für eingebettete Clips · ' + m.id);
    if (m.clipDatenSha256 !== undefined)
      assert(m.clipsGenau && istHash(m.clipDatenSha256), 'Prüfsumme braucht den exakten eingebetteten Clipbestand · ' + m.id);
    for (const quelle of [...m.quellen ?? [], ...(m.clipQuelle ? [m.clipQuelle] : [])])
      assert(typeof quelle.datei === 'string' && quelle.datei && istHash(quelle.sha256), 'Quelle ohne Datei oder SHA-256 · ' + m.id);
    if (m.gestalt) assert(typeof m.gestalt.haar === 'string' && typeof m.gestalt.bart === 'boolean', 'Explizite Frisur und Bartwahl erforderlich');
    if (m.sichtpflicht !== undefined) assert(Array.isArray(m.sichtpflicht) && m.sichtpflicht.every(n => typeof n === 'string'), 'Sichtpflicht muss Netznamen angeben');
    for (const [feld, id] of Object.entries(m.gleich ?? {})) {
      assert(['ausdehnungM', 'bindungSha256', 'sichtbareDreiecke', 'bildHashes', 'materialSha256'].includes(feld)
        && id !== m.id && soll.modelle.some(anderes => anderes.id === id), 'Ungültiger Modellvergleich · ' + m.id);
    }
    if (m.material) validiereMaterialSoll({ kandidat: m.material });
  }
  return soll;
}

export function pruefeGlbReferenzen(daten) {
  const fehler = [];
  const pruefe = (typ, liste, index, ort) => {
    if (!indexGueltig(liste, index)) fehler.push({ art: 'referenz-fehlt', typ, index, ort });
  };
  const referenz = (objekt, feld, liste, ort) => {
    if (objekt[feld] !== undefined) pruefe(feld, liste, objekt[feld], ort);
  };
  for (const [i, k] of (daten.nodes ?? []).entries()) {
    referenz(k, 'mesh', daten.meshes, i);
    referenz(k, 'skin', daten.skins, i);
    for (const kind of k.children ?? []) pruefe('knoten', daten.nodes, kind, i);
  }
  for (const [i, szene] of (daten.scenes ?? []).entries())
    for (const knoten of szene.nodes ?? []) pruefe('szenenknoten', daten.nodes, knoten, i);
  for (const [i, haut] of (daten.skins ?? []).entries()) {
    for (const knoten of haut.joints ?? []) pruefe('gelenk', daten.nodes, knoten, i);
    referenz(haut, 'inverseBindMatrices', daten.accessors, i);
    referenz(haut, 'skeleton', daten.nodes, i);
  }
  for (const [i, m] of (daten.meshes ?? []).entries()) for (const p of m.primitives ?? []) {
    referenz(p, 'material', daten.materials, i);
    referenz(p, 'indices', daten.accessors, i);
    for (const merkmal of [p.attributes, ...p.targets ?? []]) for (const [typ, index] of Object.entries(merkmal ?? {}))
      pruefe(typ, daten.accessors, index, i);
  }
  for (const [i, a] of (daten.animations ?? []).entries()) {
    for (const k of a.channels ?? []) {
      pruefe('animationsziel', daten.nodes, k.target?.node, i);
      pruefe('sampler', a.samplers, k.sampler, i);
    }
    for (const s of a.samplers ?? []) {
      pruefe('animationszeit', daten.accessors, s.input, i);
      pruefe('animationswerte', daten.accessors, s.output, i);
    }
  }
  for (const key of ['buffers', 'images']) for (const [i, quelle] of (daten[key] ?? []).entries()) {
    if (quelle.uri && !quelle.uri.startsWith('data:')) fehler.push({ art: 'externe-referenz', typ: key, index: i, uri: quelle.uri });
    referenz(quelle, 'bufferView', daten.bufferViews, i);
    if (key === 'images' && quelle.bufferView === undefined && !quelle.uri) fehler.push({ art: 'bildquelle-fehlt', index: i });
  }
  return fehler;
}

async function ladeModell(bytes) {
  // Der CPU-Loader braucht Bildmaße. Die tatsächlichen Farbkanäle prüft weiterhin figurenmaterial-kanaele.
  const globals = { self: globalThis, createImageBitmap: async blob => {
    const { width, height } = await sharp(Buffer.from(await blob.arrayBuffer()), { limitInputPixels: 16_777_216 }).metadata();
    return { width, height, close() {} };
  } };
  const vorher = Object.fromEntries(Object.keys(globals).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    await MeshoptDecoder.ready;
    return await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
  } finally {
    for (const [k, d] of Object.entries(vorher)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
}

function pruefeBindung(mesh, fehler, gelenke) {
  const { bones, boneInverses } = mesh.skeleton;
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const gueltigeMatrizen = boneInverses.length === bones.length
    && boneInverses.every(m => m.elements.every(Number.isFinite) && Math.abs(m.determinant()) > 1e-10);
  if (!gueltigeMatrizen || !skinIndex || !skinWeight || skinIndex.count !== position.count || skinWeight.count !== position.count
    || skinIndex.itemSize !== 4 || skinWeight.itemSize !== 4) {
    fehler.push({ art: 'skinbindung-ungueltig', netz: mesh.name });
    return;
  }
  for (let i = 0; i < position.count; i++) {
    let summe = 0, gueltig = true;
    for (let k = 0; k < 4; k++) {
      const index = skinIndex.getComponent(i, k), gewicht = skinWeight.getComponent(i, k);
      gueltig &&= indexGueltig(bones, index) && Number.isFinite(gewicht) && gewicht >= 0 && gewicht <= 1;
      summe += gewicht;
    }
    if (!gueltig || Math.abs(summe - 1) > .012) {
      fehler.push({ art: 'hautgewicht-ungueltig', netz: mesh.name, vertex: i });
      break;
    }
  }
  bones.forEach((g, i) => gelenke.set(g.name, { eltern: g.parent?.name ?? '', bindung: boneInverses[i].elements }));
}

export async function pruefeSpielmodell(pfad, soll, dateiPfad) {
  const fehler = [], quellen = [];
  const bytes = await readFile(pfad);
  const sha256 = hash(bytes);
  if (sha256 !== soll.sha256) fehler.push({ art: 'modell-hash', erwartet: soll.sha256, sha256 });
  for (const quelle of [...soll.quellen ?? [], ...(soll.clipQuelle ? [soll.clipQuelle] : [])]) {
    try {
      const aktuell = hash(await readFile(dateiPfad(quelle.datei)));
      quellen.push({ datei: quelle.datei, sha256: aktuell });
      if (aktuell !== quelle.sha256 || (quelle.identisch && aktuell !== sha256))
        fehler.push({ art: 'quell-hash', datei: quelle.datei, erwartet: quelle.sha256, sha256: aktuell, identischErwartet: !!quelle.identisch });
    } catch (e) { fehler.push({ art: 'quelle-fehlt', datei: quelle.datei, grund: e.code ?? e.message }); }
  }
  const daten = await liesGlbMaterialdaten(pfad);
  const referenzen = pruefeGlbReferenzen(daten);
  const ergebnis = { sha256, quellen, spielbefunde: fehler };
  fehler.push(...referenzen);
  if (referenzen.length) return ergebnis;

  const { bildBytes } = await import('./figurenmaterial-kanaele.mjs');
  const bildHashes = (daten.images ?? []).map((_, i) => hash(bildBytes(bytes, daten, i)));
  const materialSha256 = hash(JSON.stringify(daten.materials ?? []));
  const glb = await ladeModell(bytes);
  if (soll.gestalt) {
    const { legeGestaltAn, STANDARD_HELD, HAARE } = await tsImport('../../src/spieler/held.ts', import.meta.url);
    assert(HAARE.includes(soll.gestalt.haar), 'Unbekannte Frisur');
    legeGestaltAn(glb.scene, { ...STANDARD_HELD, ...soll.gestalt }, 'oberflaeche');
  }
  glb.scene.updateMatrixWorld(true);
  const kiste = new Box3(), punkt = new Vector3(), sichtbareNetze = [], versteckteNetze = [], gelenke = new Map();
  let sichtbareDreiecke = 0;
  glb.scene.traverse(netz => {
    if (!netz.isMesh) return;
    if (netz.isSkinnedMesh) pruefeBindung(netz, fehler, gelenke);
    let knoten = netz;
    while (knoten?.visible) knoten = knoten.parent;
    if (knoten) { versteckteNetze.push(netz.name); return; }
    sichtbareNetze.push(netz.name);
    const position = netz.geometry.getAttribute('position');
    const anzahl = netz.geometry.index?.count ?? position?.count ?? 0;
    sichtbareDreiecke += anzahl / 3;
    for (let i = 0; i < position?.count; i++)
      kiste.expandByPoint(netz.getVertexPosition(i, punkt).applyMatrix4(netz.matrixWorld));
  });
  const ausdehnungM = kiste.getSize(punkt).multiplyScalar(soll.massstab).toArray();
  if (kiste.isEmpty() || ausdehnungM.some((w, i) => !Number.isFinite(w) || Math.abs(w - soll.ausdehnungM[i]) > soll.toleranzM))
    fehler.push({ art: 'spielmass', erwartet: soll.ausdehnungM, ausdehnungM, massstab: soll.massstab });
  if (sichtbareNetze.length !== soll.sichtbareNetze || sichtbareDreiecke !== soll.sichtbareDreiecke)
    fehler.push({ art: 'sichtbare-variante', netze: sichtbareNetze.length, sichtbareDreiecke });
  for (const name of soll.sichtpflicht ?? []) if (!sichtbareNetze.includes(name))
    fehler.push({ art: 'sichtnetz-fehlt', name });
  if (gelenke.size !== soll.gelenke) fehler.push({ art: 'gelenke', erwartet: soll.gelenke, tatsaechlich: gelenke.size });

  const clips = !soll.clipQuelle ? daten : await liesGlbMaterialdaten(dateiPfad(soll.clipQuelle.datei)).catch(() => undefined);
  if (soll.clipsGenau) {
    const eingebettet = (clips?.animations ?? []).map(clip => clip.name).sort();
    const erwartet = [...soll.clips].sort();
    if (JSON.stringify(eingebettet) !== JSON.stringify(erwartet))
      fehler.push({ art: 'clipbestand', erwartet, eingebettet });
  }
  if (soll.clipDatenSha256) {
    // Export-Reihenfolge und Accessor-Indizes sind für die dekodierten Spuren irrelevant.
    const reihenfolge = (a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1;
    const spuren = glb.animations.toSorted(reihenfolge).map(clip => ({
      name: clip.name,
      spuren: clip.tracks.toSorted(reihenfolge).map(s => ({
        name: s.name, interpolation: s.getInterpolation(), zeiten: Array.from(s.times), werte: Array.from(s.values),
      })),
    }));
    const tatsaechlich = hash(JSON.stringify(spuren));
    if (tatsaechlich !== soll.clipDatenSha256)
      fehler.push({ art: 'clipdaten-weichen-ab', erwartet: soll.clipDatenSha256, tatsaechlich });
  }
  for (const name of soll.clips) {
    const clip = clips?.animations?.find(a => a.name === name);
    if (!clip?.channels.length) { fehler.push({ art: 'clip-fehlt', name }); continue; }
    for (const { target } of clip.channels) {
      const ziel = clips.nodes?.[target.node]?.name;
      if (!ziel || !glb.scene.getObjectByName(PropertyBinding.sanitizeNodeName(ziel)))
        fehler.push({ art: 'clipziel-fehlt', clip: name, ziel });
    }
  }
  return { ...ergebnis, bildHashes, materialSha256, ausdehnungM, massstab: soll.massstab, sichtbareNetze, versteckteNetze, sichtbareDreiecke,
    gelenke: gelenke.size, bindungSha256: hash(JSON.stringify([...gelenke.entries()].sort())), clips: soll.clips };
}
