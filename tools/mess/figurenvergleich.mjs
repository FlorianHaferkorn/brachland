/**
 * G-150. Modellbestand und einzelne Kandidaten vor dem Einbau vergleichen.
 * Die Maße gelten für die GLB-Ruhepose samt Zubehör, vor der Skalierung im Spiel.
 * Versteckte Varianten und geteilte Netze gehen einmal je Netz in die Summe ein.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { kanalAuftraege, liesGlbMaterialdaten, materialInventar, pruefeMaterialSoll, validiereMaterialSoll } from './figurenmaterial.mjs';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const wurzel = fileURLToPath(new URL('../../', import.meta.url));
const ort = pfad => resolve(wurzel, pfad);
const json = async pfad => JSON.parse(await readFile(ort(pfad), 'utf8'));

async function modell(pfad, soll) {
  const datei = ort(pfad);
  const groesse = await stat(datei);
  const daten = (await io.read(datei)).getRoot();
  const szene = daten.getDefaultScene() ?? daten.listScenes()[0];
  if (!szene) throw Error('GLB ohne Szene ' + pfad);
  const { min, max } = getBounds(szene);
  const ausdehnung = max.map((wert, i) => +(wert - min[i]).toFixed(4));
  if (ausdehnung.some(w => !Number.isFinite(w) || w <= 0)) throw Error('Ungültiger Raumbedarf ' + pfad);
  let dreiecke = 0;
  for (const netz of daten.listMeshes()) {
    for (const teil of netz.listPrimitives()) {
      const zahl = (teil.getIndices() ?? teil.getAttribute('POSITION'))?.getCount();
      if (!zahl) throw Error('Leeres Netz ' + pfad);
      if (teil.getMode() === 4) dreiecke += zahl / 3;
      if ([5, 6].includes(teil.getMode())) dreiecke += Math.max(0, zahl - 2);
    }
  }
  if (!Number.isInteger(dreiecke) || dreiecke < 1) throw Error('Dreiecksbestand ungültig ' + pfad);
  const gelenke = new Set(daten.listSkins().flatMap(haut => haut.listJoints()));
  const ergebnis = {
    pfad, bytes: groesse.size, dreiecke, ausdehnungXYZ: ausdehnung,
    materialien: daten.listMaterials().length, bilder: daten.listTextures().length,
    gelenke: gelenke.size, clips: daten.listAnimations().map(a => a.getName()),
  };
  if (inventarAn || soll) {
    const materialdaten = await liesGlbMaterialdaten(datei);
    const inventar = materialInventar(materialdaten);
    ergebnis.materialinventar = inventar;
    if (soll) {
      ergebnis.materialSollBefunde = pruefeMaterialSoll(inventar, soll);
      const auftraege = kanalAuftraege(inventar, soll);
      if (auftraege.length) {
        const { pruefeMaterialKanaele } = await import('./figurenmaterial-kanaele.mjs');
        const kanaele = await pruefeMaterialKanaele(await readFile(datei), materialdaten, auftraege);
        ergebnis.materialkanaele = kanaele.messwerte;
        ergebnis.materialSollBefunde.push(...kanaele.befund);
      }
      if (ergebnis.materialSollBefunde.length) process.exitCode = 1;
    }
  }
  return ergebnis;
}

const { positionals: [auswahl, kandidat, ...rest], values } = parseArgs({
  allowPositionals: true, options: { materialien: { type: 'boolean' }, 'material-soll': { type: 'string' }, 'spiel-soll': { type: 'string' } },
});
const inventarAn = values.materialien;
if (values['spiel-soll']) {
  if (auswahl || kandidat || rest.length || values['material-soll'])
    throw Error('--spiel-soll enthält bereits Modellpfade und Materialverträge');
  const { pruefeSpielmodell, validiereSpielSoll } = await import('./figurenspiel.mjs');
  const pfad = resolve(values['spiel-soll']);
  const dateiPfad = datei => resolve(dirname(pfad), datei);
  const soll = validiereSpielSoll(await json(pfad));
  const berichte = [];
  for (const eintrag of soll.modelle) {
    const datei = dateiPfad(eintrag.datei);
    try {
      const spiel = await pruefeSpielmodell(datei, eintrag, dateiPfad);
      const unlesbar = spiel.spielbefunde.some(b => ['referenz-fehlt', 'externe-referenz', 'bildquelle-fehlt'].includes(b.art));
      const inventar = unlesbar ? {} : await modell(datei, eintrag.material ?? {});
      for (const b of inventar.materialinventar?.befund ?? []) {
        if (!inventar.materialSollBefunde?.some(a => JSON.stringify(a) === JSON.stringify(b)))
          spiel.spielbefunde.push(b);
      }
      berichte.push({ id: eintrag.id, ...inventar, ...spiel });
    } catch (e) {
      berichte.push({ id: eintrag.id, pfad: datei,
        spielbefunde: [{ art: e.code === 'ENOENT' ? 'modell-fehlt' : 'modell-unpruefbar', grund: e.message }] });
    }
  }
  for (const eintrag of soll.modelle) {
    const aktuell = berichte.find(b => b.id === eintrag.id);
    for (const [feld, quellId] of Object.entries(eintrag.gleich ?? {})) {
      const vergleich = berichte.find(b => b.id === quellId);
      if (aktuell[feld] === undefined || !vergleich || JSON.stringify(aktuell[feld]) !== JSON.stringify(vergleich[feld]))
        aktuell.spielbefunde.push({ art: 'modellvergleich', feld, quellId, erwartet: vergleich?.[feld], tatsaechlich: aktuell[feld] });
    }
  }
  if (berichte.some(b => b.spielbefunde.length || b.materialSollBefunde?.length)) process.exitCode = 1;
  console.log(JSON.stringify(berichte, null, 2));
} else {
  const bestand = new Map();
  for (const gruppe of ['creatures', 'regenten']) {
    for (const name of (await readdir(ort('content/' + gruppe))).sort()) {
      if (!name.endsWith('.json')) continue;
      const art = await json('content/' + gruppe + '/' + name);
      bestand.set(art.id, { gruppe, basis: art.basis, merkmal: art.merkmal, datei: 'creatures/' + art.id });
    }
  }
  for (const id of (await json('public/figuren/register.json')).figuren) {
    bestand.set(id, { gruppe: 'bewohner', datei: 'figuren/' + id });
  }
  bestand.set('brachgaengerin', { gruppe: 'spieler', datei: 'figuren/held/w-waldlaeufer' });
  const sollPfad = values['material-soll'];
  const materialSoll = sollPfad === undefined ? undefined : validiereMaterialSoll(await json(resolve(sollPfad)));
  if (materialSoll && !auswahl) throw Error('--material-soll benötigt eine Figuren-ID');
  if (rest.length || (auswahl && !bestand.has(auswahl))) {
    throw Error('Aufruf mit optionaler Figuren-ID und optionalem GLB-Pfad. Gültig sind ' + [...bestand.keys()].join(', '));
  }
  const ergebnisse = [];
  for (const [id, { datei, ...angaben }] of bestand) {
    if (auswahl && auswahl !== id) continue;
    const zeile = { id, ...angaben };
    for (const [art, pfad] of Object.entries({
      welt: 'public/' + datei + '.glb',
      kampf: 'public/' + datei.replace('/', '/kampf/') + '.glb',
    })) {
      try { await stat(ort(pfad)); }
      catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      zeile[art] = await modell(pfad, materialSoll?.[art]);
    }
    if (kandidat) {
      zeile.kandidat = await modell(resolve(kandidat), materialSoll?.kandidat);
      if (zeile.welt) {
        zeile.differenzZurWelt = {
          bytes: zeile.kandidat.bytes - zeile.welt.bytes,
          dreiecke: zeile.kandidat.dreiecke - zeile.welt.dreiecke,
          fehlendeEingebetteteClips: zeile.welt.clips.filter(c => !zeile.kandidat.clips.includes(c)),
        };
      }
    }
    for (const rolle of Object.keys(materialSoll || {})) {
      if (!zeile[rolle]) {
        (zeile.materialSollBefunde ??= []).push({ art: 'modell-fehlt', rolle });
        process.exitCode = 1;
      }
    }
    ergebnisse.push(zeile);
  }
  console.log(JSON.stringify(ergebnisse, null, 2));
}
