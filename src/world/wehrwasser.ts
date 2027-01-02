import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import type { BufferGeometry } from 'three';
import { KACHEL, hoeheAufFlaeche, type HoehenFeld, type Kachel } from './lod.js';
import { baueWasserlot, type Wasserprobe } from './trittflaeche.js';

/** Nur für den alten Diagnoseanschluss, bis er auch die Fallstreifen liefert. */
const DIAGNOSE = { west: 1151, ost: 1184, nord: 831, sued: 851 };
/** Reserve für die Zuordnung zur Stückmitte, Querprofile und Fallanschlüsse.
 * Der Test prüft diesen Überhang an den fertigen Wassernetzen beider Regionen. */
const UEBERHANG = 12;

export interface WehrwasserMessung {
  pegelY?: number;
  /** Horizontale Komponenten in m/s am Ort des Lots, nur mit physik=1. */
  strom?: readonly [number, number];
  tiefe: number;
  watTiefe: number;
}

type Wasserkacheln = ReadonlyMap<string, BufferGeometry | null>;
type EinzelLot = ReturnType<typeof baueWasserlot>;
const TROCKEN: Readonly<WehrwasserMessung> = Object.freeze({ tiefe: 0, watTiefe: 0 });

/**
 * Das Nahwasserlot liest die veröffentlichten LOD0-Dreiecke ohne feste Ortsgrenze.
 * Der Aufrufer übergibt beide Karten atomar. `null` bestätigt eine geprüfte leere
 * Quelle. Fehlende Einträge sind unbekannt. Die Darstellung besitzt die Netze und
 * veröffentlicht bei Änderung der Geometrie eine neue Identität.
 */
export function baueWehrwasser(region: string | undefined, feld: HoehenFeld, kacheln: readonly Kachel[]) {
  if (region !== 'oental' || !feld.wehrbett) return undefined;
  const rand = KACHEL / 2 + UEBERHANG;
  const erforderlich: ReadonlySet<string> = new Set(kacheln
    .filter(({ mitte: [x, z] }) => x + rand >= DIAGNOSE.west && x - rand <= DIAGNOSE.ost
      && z + rand >= DIAGNOSE.nord && z - rand <= DIAGNOSE.sued)
    .map(k => `${k.ix}:${k.iz}`));
  if (!erforderlich.size) return undefined;
  return kachellot(feld, erforderlich);
}

/** Moorgräben und Seen benötigen kein Wehrbett. Das alte Diagnosefenster bleibt aufs Œntal begrenzt. */
export function baueNahwasser(region: string | undefined, feld: HoehenFeld, kacheln: readonly Kachel[]) {
  if (region !== 'fahlmoos') return baueWehrwasser(region, feld, kacheln);
  if (!kacheln.length || feld.wehrbett) return undefined;
  return kachellot(feld, new Set());
}

function kachellot(feld: HoehenFeld, erforderlich: ReadonlySet<string>) {

  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const xHalb = feld.breiteMeter / 2, zHalb = feld.tiefeMeter / 2;
  const nx = Math.ceil(feld.breiteMeter / KACHEL), nz = Math.ceil(feld.tiefeMeter / KACHEL);
  const einzelLote = new WeakMap<BufferGeometry, EinzelLot>();
  let stand: { baender: Wasserkacheln; faelle?: Wasserkacheln } | undefined;

  function lotFuer(g: BufferGeometry) {
    let lot = einzelLote.get(g);
    if (!lot) einzelLote.set(g, lot = baueWasserlot([g], boden));
    return lot;
  }

  return {
    erforderlich,
    /** Ohne Fallkarte bleibt das bisherige örtliche Diagnosefenster aktiv. */
    zeige(baender: Wasserkacheln | undefined, faelle?: Wasserkacheln) {
      stand = baender && { baender, faelle };
    },
    messe(x: number, z: number, trittY: number, probe?: Wasserprobe): Readonly<WehrwasserMessung> | undefined {
      if (!stand || !Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(trittY)
        || Math.abs(x) > xHalb || Math.abs(z) > zHalb) return undefined;

      let treffer: ReturnType<EinzelLot>;
      const pruefe = (g: BufferGeometry | null) => {
        if (!g) return;
        const art: Wasserprobe | undefined = probe && {};
        const punkt = lotFuer(g)(x, z, trittY, art);
        if (punkt && (!treffer || punkt.pegelY > treffer.pegelY)) {
          treffer = punkt;
          if (probe) probe.kennung = art?.kennung;
        }
      };

      if (stand.faelle) {
        const links = Math.max(0, Math.floor((x + xHalb - UEBERHANG) / KACHEL));
        const rechts = Math.min(nx - 1, Math.floor((x + xHalb + UEBERHANG) / KACHEL));
        const oben = Math.max(0, Math.floor((z + zHalb - UEBERHANG) / KACHEL));
        const unten = Math.min(nz - 1, Math.floor((z + zHalb + UEBERHANG) / KACHEL));
        for (let iz = oben; iz <= unten; iz++) for (let ix = links; ix <= rechts; ix++) {
          const id = `${ix}:${iz}`;
          const band = stand.baender.get(id), fall = stand.faelle.get(id);
          if (band === undefined || fall === undefined) return undefined;
          pruefe(band);
          pruefe(fall);
        }
      } else {
        if (!erforderlich.size || x < DIAGNOSE.west || x > DIAGNOSE.ost || z < DIAGNOSE.nord || z > DIAGNOSE.sued) return undefined;
        for (const id of erforderlich) {
          const band = stand.baender.get(id);
          if (band === undefined) return undefined;
          pruefe(band);
        }
      }

      if (!treffer) return Number.isFinite(boden(x, z)) ? TROCKEN : undefined;
      if (treffer.tiefe === 0) return TROCKEN;
      const profil = feld.wildbach?.profil(x,z);
      if (profil && profil.watpegel < profil.pegel) {
        const pegelY = profil.watpegel + (BACHFEIN.pegel ? profil.anteil * bachstand().hub : 0);
        return { pegelY, tiefe: Math.max(0,pegelY-treffer.bodenY),
          watTiefe: Math.max(0,pegelY-Math.max(treffer.bodenY,trittY)) };
      }
      const { pegelY, tiefe, watTiefe, strom } = treffer;
      return strom ? { pegelY, tiefe, watTiefe, strom } : { pegelY, tiefe, watTiefe };
    },
  };
}

export type Wehrwasser = NonNullable<ReturnType<typeof baueWehrwasser>>;
