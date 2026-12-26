/** Laibungen an der gebauten Hülle, einschließlich der Türen aller LoD2-Teilkörper. */
import { Ray, Vector3, type BufferGeometry } from 'three';
import { AUFNAHME, type Zugang, type Hausmass, type Oeffnung } from '../src/world/hausaufnahme.js';

type Oeffnungen = { fenster: Oeffnung[]; tueren?: Oeffnung[]; tuer?: Oeffnung };

/** Wie nimmOeffnungen, aber das Netz bleibt für das Tor erhalten. Der Altbau braucht nur die letzte Tür. */
export function mitOeffnungen(bau: () => BufferGeometry | null) {
  const fenster: Oeffnung[] = [], tueren: Oeffnung[] = [];
  const zugaenge: Zugang[] = [];
  const vorher = AUFNAHME.laeuft;
  const aufnahme: NonNullable<typeof AUFNAHME.laeuft> = {
    fenster, zugaenge, set tuer(t: Oeffnung | undefined) { if (t) tueren.push(t); },
  };
  AUFNAHME.laeuft = aufnahme;
  try {
    const geo = bau();
    const hausmass: Hausmass | undefined = aufnahme.hausmass && { ...aufnahme.hausmass, fenster, tuer: tueren.at(-1) };
    return { geo, zugaenge, oeffnungen: { fenster, tueren }, hausmass };
  }
  finally { AUFNAHME.laeuft = vorher; }
}

/**
 * Prüfsetzung: 7 cm hinter der Wand (halbe Türtiefe) müssen die Seiten und der Sturz
 * nach innen zeigen, beim Fenster auch die Brüstung. Nur die dauerhafte Hülle zählt.
 * Faschen und Sprossen der Nahschicht dürfen keine Laibungen vortäuschen.
 */
export function pruefeLaibungen(geo: BufferGeometry, oeffnungen: Oeffnungen) {
  const pos = geo.getAttribute('position'), index = geo.getIndex();
  const anzahl = index?.count ?? pos.count;
  const fein = new Set<number>(geo.userData.feinteile);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), treffer = new Vector3();
  const ebene = geo.getAttribute('laibung');
  let rueckseitig = 0;
  const fehlt = (o: Oeffnung, tuer: boolean) => {
    const halb = o.breite / 2, hoch = (o.oben - o.unten) / 2;
    const mitte = new Vector3(o.x - .07 * o.nx, o.unten + hoch, o.z - .07 * o.nz);
    const rechts = new Vector3(-o.nz, 0, o.nx);
    const strahlen = [rechts, rechts.clone().negate(), new Vector3(0, 1, 0), new Vector3(0, -1, 0)]
      .map(richtung => new Ray(mitte, richtung));
    let offen = tuer ? 7 : 15;
    // Beim ausgebrochenen Betontor ist der Rand bis 49 cm breit (baueBetontor).
    const ausbruch = tuer && o.breite === 2.6 ? .49 : .001;
    const radius = Math.max(halb, hoch) + ausbruch;
    for (let i = 0; i < anzahl && offen; i += 3) {
      a.fromBufferAttribute(pos, index ? index.getX(i) : i);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2);
      if (Math.min(a.x, b.x, c.x) > mitte.x + radius || Math.max(a.x, b.x, c.x) < mitte.x - radius
        || Math.min(a.z, b.z, c.z) > mitte.z + radius || Math.max(a.z, b.z, c.z) < mitte.z - radius
        || Math.min(a.y, b.y, c.y) > o.oben + ausbruch || Math.max(a.y, b.y, c.y) < o.unten - .001
        || fein.has(i / 3)) continue;
      for (let j = 0; j < strahlen.length; j++) {
        if (!(offen & (1 << j)) || !strahlen[j].intersectTriangle(a, b, c, true, treffer)) continue;
        const abstand = treffer.distanceTo(mitte) - (j < 2 ? halb : hoch);
        // Türanschlag bis 4 cm nach innen, 1 mm Toleranz für Float32-Weltkoordinaten.
        if (abstand >= (tuer ? -.041 : -.001) && abstand <= ausbruch) {
          offen &= ~(1 << j);
          // Auch von innen würde eine waagerechte Brüstung nach oben zeigen.
          // Alle drei Ecken müssen dieselbe Sichtseite wie die Fassade haben.
          if (j === 3 && [i,i+1,i+2].some(k => {
            const e = index ? index.getX(k) : k;
            return !ebene || Math.abs(ebene.getX(e)-o.nx) > .001 || Math.abs(ebene.getY(e)-o.nz) > .001
              || Math.abs(ebene.getZ(e) - (o.x*o.nx + o.z*o.nz)) > .001;
          })) rueckseitig++;
        }
      }
    }
    return !!offen;
  };
  const tueren = oeffnungen.tueren ?? (oeffnungen.tuer ? [oeffnungen.tuer] : []);
  return { fenster: oeffnungen.fenster.length, tueren: tueren.length,
    fensterOhne: oeffnungen.fenster.filter(o => fehlt(o, false)).length,
    tuerenOhne: tueren.filter(o => fehlt(o, true)).length, rueckseitig };
}
