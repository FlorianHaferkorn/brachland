/** Zusatz zu wolfsohle76 --kontakt. Nur ein Höhenvergleich am bereits
 * verformten Netz. Keine zweite Pose, keine Aussage über Kontaktkräfte. */
import assert from 'node:assert/strict';
import { Vector3, type Object3D } from 'three';
import type { Lauf } from '../../src/world/pfotenhalt.js';

type Teil = { y: number; index: number; orte?: Map<number, Vector3> };
type Ort = [number, number, number];
const xz = (p: Vector3, q: Vector3) => 1000 * Math.hypot(p.x - q.x, p.z - q.z);
function maximum() {
  let wert: { mm: number; bild: number } | null = null;
  return {
    pruefe(mm: number, bild: number) {
      if (!wert || mm > wert.mm) wert = { mm, bild };
    },
    get: () => wert,
  };
}

// pfotenhalt.ts, bauePfotenhalt und setzeHoehe. B–F bzw. E–F vor dem
// ersten zeichne aus der Ruhelage. Abstandshülle und hinten zusätzlich
// gleiche Mittelfußrichtung. Keine Gelenke stellen oder normalisieren.
function reichweite(objekt: Object3D, lauf: Lauf) {
  const hole = (name: string) => {
    const o = objekt.getObjectByName(name);
    assert.ok(o, name);
    return () => new Vector3().setFromMatrixPosition(o.matrixWorld);
  };
  const [a, b, e] = lauf.gelenke.map(hole), fuss = hole(lauf.fuss);
  const ruhe = (e ?? b)().distanceTo(fuss());
  assert.ok(ruhe > 0);
  return (hub: number) => {
    const A = a(), B = b(), E = e?.(), F = fuss(), ziel = F.clone();
    ziel.y += hub;
    const ende = ruhe * objekt.scale.x;
    const l1 = A.distanceTo(B), l2 = E ? B.distanceTo(E) : ende;
    const oben = (l1 + l2) * .998, unten = Math.abs(l1 - l2);
    const aussen = E ? oben + ende : oben, innen = E ? Math.max(0, unten - ende, ende - oben) : unten;
    const d = A.distanceTo(ziel);
    const reserve = Math.min(d - innen, aussen - d, A.y - ziel.y);
    const ae = E ? A.distanceTo(E.sub(F).setLength(ende).add(ziel)) : d;
    return { reserveMm: 1000 * reserve, richtungMm: 1000 * Math.min(reserve, ae - unten, oben - ae) };
  };
}

function variante(band: number, spitzen: Set<number>) {
  const hubMax = maximum(), hubSprung = maximum(), ankerSprungY = maximum(), wechselXZ = maximum();
  const paare = ['alle', 'Spitze', 'sonstige Kralle', 'Fell', 'Spitze in Reichweite mit gleicher Mittelfußrichtung'].map(art => ({
    art, bilderpaare: 0, eckenpaare: 0, schlupf: maximum(), ankerXZ: maximum(),
  }));
  let schnitt = 0, luft = 0, auflage = 0, spitze = 0, wechsel = 0, ohnePaar = 0;
  let ausserhalb = 0, richtungVerfehlt = 0, reserveMinMm = Infinity, richtungMinMm = Infinity;
  type Probe = { hub: number; anker: Vector3; k: number; index: number; punkt: Vector3; nah: Map<number, Vector3>[]; erreichbar: boolean };
  let alt: Probe | undefined;
  return {
    bild(i: number, teile: Teil[], ff: Ort, hub: number, grenze: ReturnType<ReturnType<typeof reichweite>>) {
      const k = teile[0].y <= teile[1].y ? 0 : 1, { y, index } = teile[k];
      const anker = new Vector3(...ff);
      const erreichbar = grenze.richtungMm >= 0;
      anker.y += hub;
      hubMax.pruefe(hub * 1000, i);
      if (alt) {
        hubSprung.pruefe(Math.abs(hub - alt.hub) * 1000, i);
        ankerSprungY.pruefe(Math.abs(anker.y - alt.anker.y) * 1000, i);
      }
      if (grenze.reserveMm < 0) ausserhalb++;
      if (grenze.richtungMm < 0) richtungVerfehlt++;
      reserveMinMm = Math.min(reserveMinMm, grenze.reserveMm);
      richtungMinMm = Math.min(richtungMinMm, grenze.richtungMm);
      const nah = [new Map<number, Vector3>(), new Map<number, Vector3>()];
      const punkt = teile[k].orte!.get(index)!;
      if (y + hub < -band) schnitt++;
      else if (y + hub > band) luft++;
      else {
        auflage++;
        if (k === 1 && spitzen.has(index)) spitze++;
        for (const [n, t] of teile.entries()) for (const [id, p] of t.orte!) {
          if (Math.abs(p.y + hub) <= band) nah[n].set(id, p);
        }
        if (alt && (alt.nah[0].size || alt.nah[1].size)) {
          // Ein Sprung des tiefsten Index ist kein Rutschen des Materials.
          if (k !== alt.k || index !== alt.index) {
            wechsel++;
            wechselXZ.pruefe(xz(punkt, alt.punkt), i);
          }
          const gesehen = new Set<number>();
          for (const [n, ecken] of nah.entries()) for (const [id, p] of ecken) {
            const q = alt.nah[n].get(id);
            if (!q) continue;
            const gruppen = [0, n === 0 ? 3 : spitzen.has(id) ? 1 : 2];
            if (n === 1 && spitzen.has(id) && erreichbar && alt.erreichbar) gruppen.push(4);
            for (const gruppe of gruppen) {
              const paar = paare[gruppe];
              if (!gesehen.has(gruppe)) paar.bilderpaare++;
              gesehen.add(gruppe);
              paar.eckenpaare++;
              paar.schlupf.pruefe(xz(p, q), i);
              paar.ankerXZ.pruefe(xz(anker, alt.anker), i);
            }
          }
          if (!gesehen.size) ohnePaar++;
        }
      }
      alt = { hub, anker, k, index, punkt, nah, erreichbar };
    },
    bilanz: () => ({ schnitt, luft, auflage, spitze, wechsel, ohnePaar,
      hubMax: hubMax.get(), hubSprung: hubSprung.get(), ankerSprungY: ankerSprungY.get(), wechselXZ: wechselXZ.get(),
      ausserhalb, richtungVerfehlt, reserveMinMm, richtungMinMm,
      paare: paare.map(p => ({ ...p, schlupf: p.schlupf.get(), ankerXZ: p.ankerXZ.get() })) }),
  };
}

export function kontaktprobe(objekt: Object3D, lauf: Lauf, band: number, spitzen: Set<number>) {
  assert.equal(spitzen.size, 4 * 6);
  const grenze = reichweite(objekt, lauf);
  const original = variante(band, spitzen), minimal = variante(band, spitzen);
  const ankerXZ = maximum();
  let stand: Vector3 | undefined, haltpaare = 0;
  const hubMm: number[] = [];
  const abschnitte: { art: string; von: number; bis: number; abPhase: number; bisPhase: number }[] = [];
  return {
    bild(i: number, phase: number, fest: boolean, ff: Ort, teile: Teil[]) {
      const [fell, kralle] = teile, y = Math.min(fell.y, kralle.y);
      const hub = Math.max(0, -y); // nie eine Pfote aus der Luft herunterziehen
      const jetzt = fest ? new Vector3(...ff) : undefined;
      if (stand && jetzt) {
        haltpaare++;
        ankerXZ.pruefe(xz(stand, jetzt), i);
      }
      stand = jetzt;
      hubMm.push(hub * 1000);
      original.bild(i, teile, ff, 0, grenze(0));
      minimal.bild(i, teile, ff, hub, grenze(hub));
      const ort = y > band ? 'Luft' : y === fell.y ? 'Fell' : spitzen.has(kralle.index) ? 'Spitze' : 'Krallenschaft';
      const art = (fest ? 'Halt/' : 'frei/') + ort;
      const a = abschnitte.at(-1);
      if (a?.art === art) { a.bis = i; a.bisPhase = phase; }
      else abschnitte.push({ art, von: i, bis: i, abPhase: phase, bisPhase: phase });
    },
    bilanz: () => ({ rig: { haltpaare, ankerXZ: ankerXZ.get() }, original: original.bilanz(), minimal: minimal.bilanz(), hubMm, abschnitte }),
  };
}
