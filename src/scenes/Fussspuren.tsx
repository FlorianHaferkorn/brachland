/** D1450: Ein Spurfeld je Region. Nur der eingeschaltete Versuch hat einen Bildhaken. */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, type RefObject } from 'react';
import type { Object3D } from 'three';
import ROH from '../../content/fussspuren.json';
import { Fussspuren, type Trittart } from '../data/schema.js';
import { aufsetzanteil, schuhwechsel, spurfeuchte, trittart, type Auftritt, type Spurauflage, type Spurgrund } from '../spiel/fussspuren.js';
import { baueTrittspritzer } from '../kampf/spritzer.js';
import { WETTER } from '../spiel/wetter.js';
import { SCHWIMMEN_AB } from '../spieler/tempo.js';
import type { Wehrwasser } from '../world/wehrwasser.js';
import { istKiesfeldweg } from '../world/feldwegrelief.js';
import { aufSteg } from '../world/bachsteg.js';
import { WEHRZIEL_AN } from '../world/echt.js';
import { schlammabstand } from '../world/wehrumgebung.js';
import { wegoberflaeche } from '../world/baender.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import type { Biom, Weltdaten } from '../world/osm.js';
import { wegTest } from '../world/props.js';
import { baueSpurkarte } from '../world/spurnetz.js';
import { trittflaeche, type Wasserprobe } from '../world/trittflaeche.js';
import { useSpielbild } from './spielbild.js';

interface Schrittklang {
  spiele: (art: Trittart | undefined, anteil: number) => void;
  lot?: (...p: Parameters<Wehrwasser['messe']>) => ReturnType<Wehrwasser['messe']> | null;
}

function wegbelag(weg?: Weltdaten['wege'][number]): Trittart | undefined {
  if (!weg) return;
  const art = weg.quelle?.oberflaeche;
  if (art === 'wood') return 'holz';
  if (art === 'mud') return 'schlamm';
  if (art === 'grass') return 'wiese';
  if (istKiesfeldweg(weg)) return 'kies';
  if (wegoberflaeche(weg).franse < .3) return 'stein';
}

export function baueSpuren(welt: Weltdaten, feld: HoehenFeld, wasser: HoehenFeld, ziel: RefObject<Object3D | null>,
  zeichnen = true, klang?: Schrittklang) {
  const w = Fussspuren.parse(ROH), bild = zeichnen ? baueSpurkarte(w) : undefined;
  const decken = new Set<Spurauflage>();
  const tropfen = klang && baueTrittspritzer(w.relief.saat);
  const wegAn = klang && wegTest(welt, feld, false, undefined, undefined, false, undefined, undefined, true).wegAn;
  const ufer = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined;
  const hart = bild && wegTest({ ...welt, wege: welt.wege.filter(weg =>
    weg.quelle?.oberflaeche === 'grass' || wegoberflaeche(weg).franse < .3) }, feld, false);
  const tritt = trittflaeche(feld).hoehe;
  const grund = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  function fuer(id: string): Auftritt | undefined {
    const art = w.arten[id];
    const ton = id === 'spieler' ? klang : undefined;
    if (!art || (!bild && !ton)) return;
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
      const steg = aufSteg(feld, x, z);
      const boden: Spurgrund = { biom, nass: Math.max(wasser.nass(x, z), oben?.nass ?? 0),
        wasser: 0, schlamm: oben?.art === 'schlamm', befestigt: steg, steigung: 0 };
      let erhoeht = false;
      if (ton) {
        const y = oben?.y ?? grund(x, z);
        const auflage: { belag?: 'stein' | 'holz' } = {}, probe: Wasserprobe = {};
        const stand = tritt(x, z, auflage);
        // Über der Decke zählen nur die obersten Dreiecke. Ein Weg unter
        // dem Torf erzeugt dort weder Kiesklang noch einen zweiten Abdruck.
        // D1788: Am Wehr ist die kartierte Strasse ausgewaschen und als Schlammweg gemalt; er klingt wie er aussieht.
        const schlammweg = !!ufer && schlammabstand(ufer, x, z) < ufer.schlammweg.breit;
        boden.belag = auflage.belag ?? (steg ? 'holz' : oben ? undefined : schlammweg ? 'schlamm' : wegbelag(wegAn?.(x, z)));
        erhoeht = stand > y + .001;
        boden.befestigt = boden.belag === 'stein' || boden.belag === 'holz';
        const lot = ton.lot?.(x, z, stand, probe);
        const tiefe = lot?.watTiefe ?? Math.max(0, wasser.wasserTiefe(x,z) - Math.max(0,stand-y));
        const lache = (oben?.wasser ?? 0) > tiefe && stand <= y;
        boden.wasser = steg ? 0 : lache ? oben!.wasser : tiefe;
        if (boden.wasser >= SCHWIMMEN_AB) return;
        boden.nass = Math.max(boden.nass, WETTER.aktuell?.bodennaesse ?? 0);
        // Eine unbeschriftete Trittfläche kann auch Erde sein (Nutzbeet).
        // Ihre Höhe allein beweist weder Asphalt noch Hausdielen.
        const art = erhoeht && !boden.belag && !boden.wasser ? undefined : trittart(boden, Math.random());
        const anteil = aufsetzanteil(w, sohle?.aufsetztempo ?? 0);
        ton.spiele(art, anteil);
        if (art === 'wasser') tropfen?.tritt(x, lache ? y : lot?.pegelY ?? stand + tiefe, z,
          boden.wasser, anteil, probe.kennung ?? 0, lache, lot?.strom);
      } else {
        boden.befestigt ||= !!hart?.(x, z);
        boden.wasser = Math.max(wasser.wasserTiefe(x, z), oben?.wasser ?? 0);
      }
      if (!bild || erhoeht || !spurfeuchte(w, boden)) return;
      if (!ton && tritt(x, z) > (oben?.y ?? grund(x, z)) + .001) return;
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
    if (p) bild?.weiter(p.x, p.z, dt);
  }
  function entsorge() { bild?.entsorge(); tropfen?.entsorge(); }
  return { uniformen: bild?.uniformen, tropfen, entsorge, weiter, decken, fuer, arten: w.arten, wechsel: () => schuhwechsel(w) };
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
  useEffect(() => spuren.entsorge, [spuren]);
  return <>
    {spuren.uniformen && <Spurkarte spuren={spuren} />}
    {spuren.tropfen && <primitive object={spuren.tropfen.netz} />}
  </>;
}

function Spurkarte({ spuren }: { spuren: Spuren }) {
  useSpielbild((_, dt) => spuren.weiter(dt));
  return null;
}
