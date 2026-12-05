import { gesperrt } from './bauwerke.js';
import type { HoehenFeld } from './lod.js';
import type { PropInstanz } from './props.js';

type Standort = Pick<HoehenFeld, 'hoehe' | 'biom' | 'wasserTiefe' | 'trittweg'>;

/** Liegendes Starkholz folgt dem Gelände. Freigespülte Wurzeln bleiben am lebenden Stamm.
 * Ausgangspunkt sind die bestehenden Holzwürfe, damit die übrige Zufallsfolge erhalten bleibt. */
export function passeWaldholzAn(
  props: PropInstanz[], feld: Standort, aufWeg: (x: number, z: number) => boolean,
  freihalten?: (x: number, z: number) => boolean,
): void {
  const zellen = new Map<number, PropInstanz[]>();
  const schluessel = (i: number, j: number) => i * 65536 + j;
  const belegt = new Set<PropInstanz>();
  function tragfaehig(x: number, z: number) {
    return !aufWeg(x, z) && !freihalten?.(x, z) && !gesperrt(x, z, 'props')
      && feld.biom(x, z) === 'wald' && feld.wasserTiefe(x, z) <= .02 && (feld.trittweg?.deckung(x, z) ?? 0) < .1;
  }
  for (const p of props) {
    if ((p.art !== 'nadelbaum' && p.art !== 'laubbaum') || p.variante === 4 || p.variante === 6) continue;
    const k = schluessel(Math.floor(p.position[0] / 8), Math.floor(p.position[2] / 8));
    const liste = zellen.get(k);
    if (liste) liste.push(p);
    else zellen.set(k, [p]);
  }

  for (const p of props) {
    if (p.art !== 'totholz') continue;
    let [x, , z] = p.position;
    if (feld.biom(x, z) !== 'wald') continue;
    let variante = p.variante, winkel = p.drehung;
    let halbeLaenge: number;
    let baum: PropInstanz | undefined;
    if (variante === 0 || variante === 2) {
      // Neben dünnen Ästen liegt ein Teil der gebrochenen Hauptschäfte.
      if (winkel > 4.65) continue;
      variante = variante === 0 ? 9 : 10;
      halbeLaenge = variante === 9 ? 2.03 : 1.53;
    } else if (variante === 4 || variante === 5 || variante === 7 || variante === 8) {
      let kleinsterAbstand = 5.5;
      const ix = Math.floor(x / 8), iz = Math.floor(z / 8);
      for (let i = ix - 1; i <= ix + 1; i++) {
        for (let j = iz - 1; j <= iz + 1; j++) {
          const nachbarn = zellen.get(schluessel(i, j));
          if (!nachbarn) continue;
          for (const nachbar of nachbarn) {
            const abstand = Math.hypot(x - nachbar.position[0], z - nachbar.position[2]);
            if (abstand >= kleinsterAbstand || belegt.has(nachbar)) continue;
            kleinsterAbstand = abstand;
            baum = nachbar;
          }
        }
      }
      if (!baum) continue;
      const dx = x - baum.position[0], dz = z - baum.position[2];
      winkel = Math.atan2(-dz, dx) + (variante >= 7 ? Math.PI / 2 : 0);
      const fuss = .68 * p.skalierung / Math.max(.001, kleinsterAbstand);
      x = baum.position[0] + dx * fuss;
      z = baum.position[2] + dz * fuss;
      halbeLaenge = variante >= 7 ? .72 : 1.14;
    } else continue;

    const c = Math.cos(winkel), s = Math.sin(winkel);
    const halb = halbeLaenge * p.skalierung, quer = (variante === 9 ? .48 : .21) * p.skalierung;
    if (!tragfaehig(x, z) || !tragfaehig(x - halb*c, z + halb*s) || !tragfaehig(x + halb*c, z - halb*s)
      || !tragfaehig(x - quer*s, z - quer*c) || !tragfaehig(x + quer*s, z + quer*c)) continue;
    const hinten = feld.hoehe(x - halb*c, z + halb*s), vorn = feld.hoehe(x + halb*c, z - halb*s);
    const quergefaelle = (feld.hoehe(x + quer*s, z + quer*c) - feld.hoehe(x - quer*s, z - quer*c)) / (2 * quer);
    const mitte = feld.hoehe(x, z);
    if (Math.abs((hinten + vorn) * .5 - mitte) > .12 || Math.abs(vorn - hinten) > halb * 1.65) continue;
    p.variante = variante;
    p.drehung = winkel;
    p.bodenwinkel = [Math.atan2(vorn - hinten, 2 * halb), Math.atan(quergefaelle)];
    p.position = [x, mitte - (baum ? .017 : .025) * p.skalierung, z];
    if (baum) belegt.add(baum);
  }
}
