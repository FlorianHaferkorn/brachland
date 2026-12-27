/** D1450: Ein Spurfeld je Region. Nur der eingeschaltete Versuch hat einen Bildhaken. */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, type RefObject } from 'react';
import type { Object3D } from 'three';
import ROH from '../../content/fussspuren.json';
import { Fussspuren } from '../data/schema.js';
import { schuhwechsel, spurfeuchte, type Auftritt, type Spurauflage } from '../spiel/fussspuren.js';
import { aufSteg } from '../world/bachsteg.js';
import { wegoberflaeche } from '../world/baender.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import type { Biom, Weltdaten } from '../world/osm.js';
import { wegTest } from '../world/props.js';
import { baueSpurkarte } from '../world/spurnetz.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { useSpielbild } from './spielbild.js';

export function baueSpuren(welt: Weltdaten, feld: HoehenFeld, wasser: HoehenFeld, ziel: RefObject<Object3D | null>) {
  const w = Fussspuren.parse(ROH), bild = baueSpurkarte(w), decken = new Set<Spurauflage>();
  const hart = wegTest({ ...welt, wege: welt.wege.filter(weg =>
    weg.quelle?.oberflaeche === 'grass' || wegoberflaeche(weg).franse < .3) }, feld, false);
  const tritt = trittflaeche(feld).hoehe;
  const grund = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  function fuer(id: string): Auftritt | undefined {
    const art = w.arten[id];
    if (!art) return;
    return (x, z, kurs, seite, skala, sohle) => {
      const p = ziel.current?.position;
      if (!p || (x-p.x)**2 + (z-p.z)**2 > w.umkreisM**2) return;
      let decke: Spurauflage | undefined, oben: ReturnType<Spurauflage>;
      for (const probe of decken) {
        oben = probe(x, z);
        if (oben) { decke = probe; break; }
      }
      const untergrund = feld.biom(x, z);
      const biom: Biom = oben?.art === 'torf' && untergrund !== 'fels' ? 'moor' : untergrund;
      const boden = { biom, nass: Math.max(wasser.nass(x, z), oben?.nass ?? 0),
        wasser: Math.max(wasser.wasserTiefe(x, z), oben?.wasser ?? 0), schlamm: oben?.art === 'schlamm',
        befestigt: aufSteg(feld, x, z) || hart(x, z), steigung: 0 };
      if (!spurfeuchte(w, boden)) return;
      const y = oben?.y ?? grund(x, z);
      if (tritt(x, z) > y + .001) return;
      // Sekanten über eine Fußlänge, damit die Fläche auch an einer Dreieckskante dem Hang folgt.
      const lang = sohle?.lang ?? art.langM * skala, r = lang / 2;
      const h = (a: number, b: number) => decke?.(a, b)?.y ?? grund(a, b);
      const dx = (h(x+r,z) - h(x-r,z)) / lang, dz = (h(x,z+r) - h(x,z-r)) / lang;
      boden.steigung = Math.hypot(dx, dz);
      const nass = spurfeuchte(w, boden);
      if (!nass) return;
      bild.setze({ x, z, kurs, seite, art, skala, sohle, nass, grund: boden });
    };
  }
  function weiter(dt: number) {
    const p = ziel.current?.position;
    if (p) bild.weiter(p.x, p.z, dt);
  }
  return { uniformen: bild.uniformen, entsorge: bild.entsorge, weiter, decken, fuer, arten: w.arten, wechsel: () => schuhwechsel(w) };
}

type Spuren = ReturnType<typeof baueSpuren>;
export const Spurkontext = createContext<Spuren | null>(null);

export function useAuftritt(id: string) {
  const spuren = useContext(Spurkontext);
  return useMemo(() => spuren?.fuer(id), [spuren, id]);
}

export function useSpurauflage(probe?: Spurauflage) {
  const spuren = useContext(Spurkontext);
  useLayoutEffect(() => {
    if (!spuren || !probe) return;
    spuren.decken.add(probe);
    return () => { spuren.decken.delete(probe); };
  }, [spuren, probe]);
}

export function Spurzeichnung({ spuren }: { spuren: Spuren }) {
  useSpielbild((_, dt) => spuren.weiter(dt));
  useEffect(() => spuren.entsorge, [spuren]);
  return null;
}
