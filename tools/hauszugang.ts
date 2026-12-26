/** D1500. Auswertung am ungeteilten Hausnetz, vor Indexierung und Nahschicht. */
import type { BufferGeometry } from 'three';
import type { Oeffnung, Zugang } from '../src/world/hausaufnahme.js';
import { PODEST, vorfeld } from '../src/world/freitreppe.js';
import Z from '../content/hauszugang.json';

type Hoehe = (x: number, z: number) => number;
const MM = .001;

/** Das Aufmaß liefert nur die Dreiecksbereiche, keine behauptete Zuordnung.
 * Die erste Trittfläche muss mittig vor einer gemeldeten Öffnung beginnen.
 * Bei den beiden Hofplatten liegen 38 cm Schwelle und eine Fuge dazwischen. */
export function pruefeZugaenge(geo: BufferGeometry, tueren: Oeffnung[], zugaenge: Zugang[], hoehe: Hoehe) {
  const pos = geo.getAttribute('position'), rolle = geo.getAttribute('rolle'), normal = geo.getAttribute('normal');
  const erreicht = new Set<Oeffnung>();
  const fehler = { verwaist: 0, ohneBoden: 0, ohneStein: 0, zuBreit: 0, ohnePodest: 0 };
  for (const { ab, bis, art } of zugaenge) {
    const fuesse = new Map<string, number>();
    let stein = true;
    for (let j = ab; j < bis; j++) {
      const k = pos.getX(j) + ',' + pos.getZ(j);
      const bisher = fuesse.get(k);
      if (bisher === undefined || pos.getY(j) < pos.getY(bisher)) fuesse.set(k,j);
      if (rolle.getX(j) !== 3) stein = false;
    }
    if (!stein) fehler.ohneStein++;
    if (!fuesse.size || [...fuesse.values()].some(j => pos.getY(j) >= hoehe(pos.getX(j),pos.getZ(j)) - MM))
      fehler.ohneBoden++;
    let passend = false, breit = false;
    for (const t of tueren) {
      let links = Infinity, rechts = -Infinity, nah = Infinity, fern = -Infinity, anschluss = false, podest = false;
      for (let j = ab; j < bis; j++) {
        const x = pos.getX(j)-t.x, z = pos.getZ(j)-t.z;
        const u = -x*t.nz + z*t.nx, v = x*t.nx + z*t.nz;
        links = Math.min(links,u); rechts = Math.max(rechts,u);
        nah = Math.min(nah,v); fern = Math.max(fern,v);
        if (Math.abs(pos.getY(j)-t.unten) <= .025 && normal.getY(j) > 0) {
          if (Math.abs(v) <= .05) anschluss = true;
          // Eine geneigte Zufahrt allein bietet keinen waagerechten Stand vor dem Tor.
          if (Math.abs(v-PODEST) <= MM && normal.getY(j) > .99999) podest = true;
        }
      }
      if (links >= 0 || rechts <= 0 || Math.abs(links+rechts) > .10 || nah < -.05) continue;
      if (art === 'platten' ? nah > .60 || fern > 1.65 : !anschluss || fern < PODEST-MM) continue;
      passend = true;
      if (art !== 'platten' && podest) erreicht.add(t);
      // Nur Fußzugänge im Wiesenstreifen. Die Zufahrt braucht die Torbreite.
      if (art !== 'rampe' && Math.max(-links,rechts) > Z.breite/2 + MM) breit = true;
    }
    if (!passend) fehler.verwaist++;
    if (breit) fehler.zuBreit++;
  }
  for (const t of tueren) if (!erreicht.has(t) && vorfeld(t, hoehe).noetig) fehler.ohnePodest++;
  return fehler;
}

/** Positivkontrolle für haus-a unten. Dieselbe Saat, Weg-, Wand- und
 * Wassersperre wie in RegionsSzene. Vor der Entfernungsauswahl prüfen.
 * Weltmodule erst nach ladeSpielwelt laden (Schalter beim Import). */
export async function pruefeHangwiese(spiel: import('./spielwelt.js').Spielwelt) {
  const { wieseInZelle, WIESENZELLE } = await import('../src/world/bergwiese.js');
  const { wegTest } = await import('../src/world/props.js');
  const { istLoserFeldweg } = await import('../src/world/feldwegrelief.js');
  const { baueStrassenwuchsfeld } = await import('../src/world/strassenwuchs.js');
  const { gesperrt } = await import('../src/world/bauwerke.js');
  const { mitOeffnungen } = await import('./laibungen.js');
  const { welt, feld, boden, region, bewohnt } = spiel;
  const { geo, oeffnungen } = mitOeffnungen(() => spiel.baueHaus(1871));
  geo?.dispose();
  const t = oeffnungen.tueren[0];
  const strassen = region.strassenkulisse;
  const wuchs = baueStrassenwuchsfeld(welt, strassen, bewohnt);
  const ausgebaut = new Set(strassen?.flatMap(s => s.wege.map(w => w.osmWeg)));
  const weg = wegTest(welt, feld, undefined, undefined, (x,z) => (wuchs.probe(x,z)?.gras ?? 0) > 0,
    true, undefined, w => istLoserFeldweg(w, ausgebaut));
  const ort: import('../src/world/hofkraut.js').Krautstandort = {
    hoehe: boden.hoeheAn, biom: feld.biom, aufgabe: (x,z) => wuchs.aufgabeFuer(undefined,x,z),
    wandabstand: (x,z) => feld.hausplanum?.wandabstand(x,z) ?? Infinity,
    belegt: (x,z) => weg(x,z) || feld.wasserTiefe(x,z) > .02 || gesperrt(x,z,'streu'),
  };
  let gras = 0, blueten = 0;
  // Prüfsetzung 8 m um die Schwelle, nur vor der Wand und neben dem Zugang.
  const zelle = (m: number) => Math.floor(m/WIESENZELLE);
  for (let i=zelle(t.x-8); i<=zelle(t.x+8); i++) for (let j=zelle(t.z-8); j<=zelle(t.z+8); j++) {
    const p = wieseInZelle(i,j,ort);
    if (!p) continue;
    const dx = p.x-t.x, dz = p.z-t.z;
    if (Math.hypot(dx,dz) > 8 || dx*t.nx+dz*t.nz < 0 || Math.abs(dz*t.nx-dx*t.nz) <= Z.breite/2) continue;
    if (p.art < 2) gras++; else blueten++;
  }
  return { gras, blueten };
}
