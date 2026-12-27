import { mitRegenfilm } from './regenmaterial.js';
import * as THREE from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';
import { nachMetern, ORTE, REGIONEN } from '../data/inhalte.js';
import type { Strassenalterung, Strassenkulisse } from '../data/schema.js';
import type { Strassenwuchsfeld } from './strassenwuchs.js';
import { aufDecke, ohneAlteEinfahrt } from './hofzufahrt.js';
import { baueStrassenbewuchs } from './strassenbewuchs.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import { baueQuerschnittMaterial } from './bandmaterial.js';
import { baueStrassenmobiliar } from './strassenmobiliar.js';
import type { Strassenmobiliar } from './strassenmobiliar.js';
import { hoeheAufFlaeche, LOD_STUFEN } from './lod.js';
import type { HoehenFeld } from './lod.js';
import { fahrbahnbreite, imPolygon } from './osm.js';
import type { Weltdaten } from './osm.js';
import {
  MILBINGERBELAG_AN, MILBINGERDETAIL_AN, MILBINGERFINALE_AN, MILBINGEROBEN_AN, MILBINGERMASSE_AN, MILBINGERRAND_AN, MILBINGERSUBSTANZ_AN, STRASSENPROFIL_AN,
  BODEN_ENDE, KOLLAPS_AN, WESTANSCHLUSS_AN, WOHNWEGQUERSCHNITT_AN, WELTMOBILIAR_AN,
} from './echt.js';
import { baueStrassenquerschnitt, querschnittGrenzen } from './strassenquerschnitt.js';

type Ort = [number, number];

function zumWeg([x, z]: Ort, punkte: readonly Ort[]): Ort {
  let dx = 0, dz = 0, abstand = Infinity;
  for (let i = 1; i < punkte.length; i++) {
    const [ax, az] = punkte[i - 1], [bx, bz] = punkte[i];
    const ex = bx - ax, ez = bz - az, quadrat = ex * ex + ez * ez;
    if (quadrat <= 0) continue;
    const t = THREE.MathUtils.clamp(((x - ax) * ex + (z - az) * ez) / quadrat, 0, 1);
    const px = ax + ex * t - x, pz = az + ez * t - z;
    const q = px * px + pz * pz;
    if (q < abstand) { dx = px; dz = pz; abstand = q; }
  }
  return [dx, dz];
}

export function baueStrassenkulissen(
  welt: Weltdaten, feld: HoehenFeld, abschnitte: readonly Strassenkulisse[], wuchs?: Strassenwuchsfeld,
) {
  const zuWelt = (ort: Ort): Ort => nachMetern(ort, welt.bbox);
  const region = WESTANSCHLUSS_AN || KOLLAPS_AN
    ? [...REGIONEN.values()].find(r => r.bbox.every((wert, i) => wert === welt.bbox[i])) : undefined;
  const bewohnt = KOLLAPS_AN && region ? [...ORTE.values()]
    .filter(o => o.region === region.id && (o.art === 'bewohner' || o.art === 'zuflucht'))
    .map(o => zuWelt(o.ort)) : [];
  const wegNachId = new Map(welt.wege.flatMap(weg => weg.quelle ? [[weg.quelle.osmId, weg] as const] : []));
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const bodenraster = MILBINGERMASSE_AN ? {
    ursprung: [-feld.breiteMeter / 2, -feld.tiefeMeter / 2] as const, schritt: LOD_STUFEN[0].schritt,
  } : undefined;
  const wohnwegZugaenge = WESTANSCHLUSS_AN
    ? region?.hausnutzung
      ?.filter(nutzung => nutzung.zustand === 'instandgesetzt').map(nutzung => zuWelt(nutzung.strasse))
    : undefined;
  const grundrisse = welt.gebaeude.map(g => {
    const ring = g.punkte.map(zuWelt);
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    return { ring, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  });
  const hofzufahrtAktiv = ORTSPARAMETER.get('hofzufahrt') === '1';
  return abschnitte.map(abschnitt => {
    const querschnitte: { geometrie: THREE.BufferGeometry; verwittert: boolean; alterung?: Strassenalterung }[] = [];
    const wege = abschnitt.wege.flatMap(({ osmWeg, verfall, profil, wohnwegrand, querschnitt }) => {
      const weg = wegNachId.get(osmWeg);
      if (!weg) return [];
      const belag = weg.quelle?.oberflaeche;
      const punkte = weg.punkte.map(zuWelt);
      const vermessen = WOHNWEGQUERSCHNITT_AN ? querschnitt : undefined;
      const verwitterung = MILBINGERBELAG_AN ? vermessen?.verwitterung : undefined;
      const schotterspuren = MILBINGEROBEN_AN && !!verwitterung;
      const randverfall = MILBINGERRAND_AN && !!verwitterung;
      const alt = MILBINGERFINALE_AN && randverfall ? vermessen?.alterung : undefined;
      const hofzufahrt = !!alt && hofzufahrtAktiv;
      // Die fünf früher gestalteten Baustellenstreifen haben keinen Luftbildbeleg.
      const alterung = (hofzufahrt || DORFHEUTE_AN) && alt ? { ...alt, farbreste: [] } : alt;
      if (vermessen) {
        const geometrie = baueStrassenquerschnitt(punkte, boden, vermessen, fahrbahnbreite(weg), verwitterung, schotterspuren, bodenraster, randverfall, !!alterung, hofzufahrt);
        const alt = geometrie.getIndex();
        if (alt) { const ort = geometrie.getAttribute('position'), neu = ohneAlteEinfahrt(alt.array, i => [ort.getX(i), ort.getZ(i)]); if (neu) geometrie.setIndex(neu); }
        if (wuchs && verwitterung && KOLLAPS_AN) {
          const ort = geometrie.getAttribute('position');
          const aufgabe = Float32Array.from({ length: ort.count }, (_, i) => wuchs.aufgabeFuer(osmWeg, ort.getX(i), ort.getZ(i), true));
          geometrie.setAttribute('aufgabe', new THREE.BufferAttribute(aufgabe, 1));
        }
        querschnitte.push({ geometrie, verwittert: !!verwitterung, alterung });
      }
      return [{
        punkte,
        breite: (STRASSENPROFIL_AN ? profil?.breite : undefined) ?? fahrbahnbreite(weg),
        versatz: STRASSENPROFIL_AN ? profil?.versatz : undefined,
        saat: osmWeg, verfall,
        wohnwegrand: WESTANSCHLUSS_AN && wohnwegrand,
        querschnitt: vermessen && querschnittGrenzen(vermessen),
        vermessenerSaum: verwitterung ? vermessen : undefined,
        schotterspuren,
        nahtbewuchs: MILBINGERDETAIL_AN && !!verwitterung,
        randverfall,
        strassenfinale: !!alterung, hofzufahrt,
        bodenpassend: !!bodenraster,
        wohnwegZugaenge: WESTANSCHLUSS_AN && wohnwegrand ? wohnwegZugaenge : undefined,
        fahrbahnprofil: STRASSENPROFIL_AN,
        markierungen: STRASSENPROFIL_AN && !DORFHEUTE_AN ? profil?.markierungen : undefined,
        gebundenerBelag: belag === 'asphalt' || belag === 'concrete',
      }];
    });
    const objekte = abschnitt.objekte.flatMap<Strassenmobiliar>(eintrag => {
      const weg = wegNachId.get(eintrag.osmWeg);
      if (!weg) return [];
      const [x, z] = zuWelt(eintrag.ort);
      if (eintrag.art === 'laterne') {
        const [dx, dz] = zumWeg([x, z], weg.punkte.map(zuWelt));
        return [{ art: 'laterne', x, z, richtung: THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)), verfall: eintrag.verfall }];
      }
      const winkel = THREE.MathUtils.degToRad(eintrag.richtung);
      const profil = STRASSENPROFIL_AN ? abschnitt.wege.find(w => w.osmWeg === eintrag.osmWeg)?.profil : undefined;
      const rand = eintrag.achsenpunkt ? (profil?.breite ?? fahrbahnbreite(weg)) / 2 + (profil?.versatz ?? 0) + .65 : 0;
      return [{
        art: 'ortstafel', x: x - Math.cos(winkel) * rand, z: z - Math.sin(winkel) * rand,
        richtung: eintrag.richtung, text: eintrag.text, verfall: eintrag.verfall,
      }];
    });
    if (MILBINGERSUBSTANZ_AN) for (const eintrag of abschnitt.geschichte ?? []) {
      const [x, z] = zuWelt(eintrag.ort);
      objekte.push({ ...eintrag, x, z, geschichte: true });
    }
    const gruppe = new THREE.Group();
    gruppe.name = 'Straßenkulisse';
    const grenzen = new THREE.Box3();
    for (const weg of wege) for (const [x, z] of weg.punkte) grenzen.expandByPoint(new THREE.Vector3(x, 0, z));
    for (const { x, z } of objekte) grenzen.expandByPoint(new THREE.Vector3(x, 0, z));
    for (const { geometrie, verwittert } of querschnitte) {
      if (!verwittert) continue;
      geometrie.computeBoundingBox();
      grenzen.union(geometrie.boundingBox!);
    }
    grenzen.expandByScalar(8);
    const lokal = grundrisse.filter(g =>
      g.maxX >= grenzen.min.x && g.minX <= grenzen.max.x && g.maxZ >= grenzen.min.z && g.minZ <= grenzen.max.z);
    const frei = (x: number, z: number) =>
      feld.wasserTiefe(x, z) < .04 && !aufDecke(x, z) && !lokal.some(g =>
        x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ && imPolygon([x, z], g.ring));
    const bewuchs = baueStrassenbewuchs(wege, boden, frei);
    const strassenRelikte = KOLLAPS_AN ? objekte.map(o => ({
      ...o, gepflegt: bewohnt.some(([x, z]) => (x - o.x) ** 2 + (z - o.z) ** 2 < 55 ** 2),
    })) : objekte;
    const mobiliar = baueStrassenmobiliar(strassenRelikte, boden, WELTMOBILIAR_AN, KOLLAPS_AN);
    gruppe.add(bewuchs.gruppe, mobiliar.gruppe);
    const materialien = new Map<Strassenalterung | undefined | null, THREE.MeshStandardMaterial>();
    for (const { geometrie, verwittert, alterung } of querschnitte) {
      const schluessel = verwittert ? alterung : null;
      let material = materialien.get(schluessel);
      if (!material) {
        material = verwittert ? baueQuerschnittMaterial(MILBINGEROBEN_AN, MILBINGERDETAIL_AN, MILBINGERRAND_AN, alterung, hofzufahrtAktiv, !!wuchs && KOLLAPS_AN)
          : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .94 });
        mitRegenfilm(material, 'strasse');
        materialien.set(schluessel, material);
      }
      const mesh = new THREE.Mesh(geometrie, material);
      mesh.name = 'Vermessener Straßenkörper';
      mesh.receiveShadow = true;
      // Saumpixel mischen sich mit der Wiese. Ihr Farbwert muss bereits im
      // Ziel stehen; spätere transparente Objekte brauchen die Tiefe der Straße.
      // CustomBlending ohne transparent bleibt in der undurchsichtigen Liste.
      if (alterung) mesh.renderOrder = material.blending === THREE.CustomBlending ? BODEN_ENDE + 1 : 1;
      gruppe.add(mesh);
    }
    gruppe.userData.strassen = { wege: wege.length, objekte: objekte.length, querschnitte: querschnitte.length };
    return {
      gruppe, grenzen,
      entsorge: () => {
        bewuchs.entsorge(); mobiliar.freigeben();
        for (const { geometrie } of querschnitte) geometrie.dispose();
        for (const material of materialien.values()) material.dispose();
      },
    };
  });
}
