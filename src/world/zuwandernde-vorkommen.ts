/** Projektion bestätigter Zuwanderung auf die sichtbaren Vorkommen. */
import type { Kollisionsfeld } from '../spieler/kollision.js';
import { mutationBei, STUFE_MAX } from '../spiel/fortschritt.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { regionaleVorkommenId } from './vorkommen-id.js';
import type { KreaturSpawn, Vorkommen } from './vorkommen.js';

export interface ZuwanderndesVorkommen {
  readonly id: string;
  readonly kreatur: string;
  readonly region: string;
  readonly quellRegion: string;
  readonly quellId: string;
  readonly x: number;
  readonly z: number;
  readonly stufe: number;
  readonly drehung: number;
}

// 10 m Laufziel und bis zu 3 m Nachlauf der vorhandenen Wildtierbewegung.
const RANDABSTAND = 13;
const VORKOMMENSABSTAND = 17;
const WATTIEFE = 0.30;
const KOLLISIONSTOLERANZ = 0.01;
const ZIEL_ID = /^myzelmolch:zuwanderung:.+$/;
const QUELL_ID = /^myzelmolch:\d+:\d+(?::region:[a-z-]+)?$/;

export function mitZuwanderndenVorkommen(
  bestand: Vorkommen[], zuwanderer: readonly ZuwanderndesVorkommen[] | undefined,
  region: string | undefined, kreaturen: readonly KreaturSpawn[] | undefined, feld: HoehenFeld,
  kollision: Pick<Kollisionsfeld, 'schiebeRaus'>, verbraucht?: ReadonlySet<string>,
): Vorkommen[] {
  if ((region !== 'fahlmoos' && region !== 'oental') || !zuwanderer?.length) return bestand;
  const zielIds = new Set<string>();
  const quellIds = new Set<string>();
  const entnommen = new Set<string>();
  const ziele: ZuwanderndesVorkommen[] = [];
  for (const eintrag of zuwanderer) {
    const { id, kreatur, region: zielRegion, quellRegion, quellId, x, z, stufe, drehung } = eintrag;
    if (zielRegion !== 'fahlmoos' || kreatur !== 'myzelmolch' || !ZIEL_ID.test(id) || !QUELL_ID.test(quellId)
      || (quellRegion !== 'oental' && quellRegion !== 'fahlmoos')
      || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(drehung)
      || !Number.isInteger(stufe) || stufe < 1 || stufe > STUFE_MAX) continue;
    const idRegion = quellId.split(':')[4];
    if (idRegion && idRegion !== quellRegion) continue;
    const lokaleQuelle = regionaleVorkommenId(quellId, quellRegion);
    const quelle = `${quellRegion}/${lokaleQuelle}`;
    if (zielIds.has(id) || quellIds.has(quelle)) continue;
    zielIds.add(id);
    quellIds.add(quelle);
    if (quellRegion === region) entnommen.add(lokaleQuelle);
    // Die Entnahme bleibt bestehen. Einen verbrauchten Zuzug vor der Abstandsprüfung auslassen.
    if (zielRegion === region && !verbraucht?.has(id)) ziele.push(eintrag);
  }
  const uebrig = entnommen.size ? bestand.filter(v => !entnommen.has(v.id)) : bestand;
  if (!ziele.length) return uebrig;
  const molch = kreaturen?.find(k => k.id === 'myzelmolch');
  if (!molch?.stufen.length) return uebrig;

  const bestehendeIds = new Set(bestand.map(v => v.id));
  const hinzu: Vorkommen[] = [];
  for (const { id, kreatur, x, z, stufe, drehung } of ziele) {
    if (bestehendeIds.has(id) || Math.abs(x) > feld.breiteMeter / 2 - RANDABSTAND
      || Math.abs(z) > feld.tiefeMeter / 2 - RANDABSTAND || feld.wasserTiefe(x, z) >= WATTIEFE) continue;
    const [freiX, freiZ] = kollision.schiebeRaus(x, z);
    if (Math.hypot(x - freiX, z - freiZ) > KOLLISIONSTOLERANZ) continue;
    const zuNah = (v: Vorkommen) => Math.hypot(v.position[0] - x, v.position[2] - z) < VORKOMMENSABSTAND;
    if (bestand.some(zuNah) || hinzu.some(zuNah)) continue;

    const y = hoeheAufFlaeche(feld, x, z);
    if (!Number.isFinite(y)) continue;
    hinzu.push({ id, kreatur, stufe, mutation: mutationBei(stufe, molch.stufen.length), position: [x, y, z], drehung });
  }
  return hinzu.length ? uebrig.concat(hinzu) : uebrig;
}
