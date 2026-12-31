/** D1709/D1710 · Einmalige Anprobe auf der eigenen Geometrie aus legeAermelAn.
 * Schnittmaße in m im Binderaum des Schneider-Nahmodells. */
import * as T from 'three';

type Bahnen = Record<string, [number, number]>;
const weich = T.MathUtils.smoothstep;

export function passeStandstoffAn(m: T.SkinnedMesh) {
  const g = m.geometry, { position: p, normal } = g.attributes;
  const bahnen: Bahnen = m.userData.bahnen;
  if (!g.userData.aermelEigen || !bahnen || !g.index || g.userData.standstoff) return;
  const index = g.index;
  const punkte = (wahl: RegExp) => {
    const feld = new Set<number>();
    for (const [name, [ab, n]] of Object.entries(bahnen)) {
      if (wahl.test(name)) for (let j = ab; j < ab + n; j++) feld.add(index.getX(j));
    }
    return feld;
  };

  // Nur die Weste am Hals weiten. Die flach auslaufende Einlage hebt
  // sich hinten über den Umschlag. Der Hemdkragen behält seinen Schnitt.
  for (const i of punkte(/^weste-/)) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z - .032);
    const an = weich(y, 1.43, 1.485) * (1 - weich(r, .098, .155));
    if (!an) continue;
    const hinten = weich(z, .027, .055);
    const weg = (.0056 - .002 * hinten) * an / r;
    p.setXYZ(i, x * (1 + weg), y + an * (.001 + .0036 * hinten), z + (z - .032) * weg);
  }

  // Die Rückenfalten unter den Achseln um bis zu 4 mm einziehen.
  for (const i of punkte(/^hemd-ruecken/)) {
    const d = Math.hypot(p.getX(i) - .146, p.getY(i) - 1.283, p.getZ(i) - .072);
    const rechts = (1 - weich(d, .021, .036)) * weich(p.getZ(i), .050, .060);
    const links = Math.hypot(p.getX(i) + .153, p.getY(i) - 1.328, p.getZ(i) - .093);
    p.setX(i, p.getX(i) - .004 * rechts + .004 * (1 - weich(links, .005, .011)) * (1 - weich(p.getY(i), 1.329, 1.331)));
  }

  // Setzungen aus den 20-mm-Querschnitten um den Ellbogen der Anprobe.
  // Auf der Zugseite die Tiefe an die runde Hülle annähern. Innen wird
  // die Mehrlänge in schrägen, zu den Seiten auslaufenden Falten aufgenommen.
  const n = new T.Vector3();
  for (const i of punkte(/^hemd-aermel-/)) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const s = y - 1.125, zone = 1 - weich(Math.abs(s), .025, .085);
    if (!zone) continue;
    const quer = Math.abs(x) - (x < 0 ? .235 : .226) + .09 * s;
    const tief = z - .30 * s + .003;
    const hinten = weich(tief, .006, .045) * zone;
    const innen = weich(-tief, .010, .046) * zone;
    const welle = 2 * Math.PI / .046;
    const winkel = (s + .25 * quer) * welle;
    const glatt = Math.sqrt(Math.max(0, .057 ** 2 - quer ** 2));
    const hub = .0028 * innen;
    p.setZ(i, z + .55 * hinten * (glatt - tief) + hub * Math.sin(winkel));
    n.fromBufferAttribute(normal, i);
    n.lerp(new T.Vector3(quer, -.30 * tief, tief).normalize(), .65 * hinten);
    const neigung = n.z * hub * welle * Math.cos(winkel);
    n.x -= Math.sign(x) * .25 * neigung;
    n.y -= neigung;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }

  // Die offenen Kanten am V, an den Armlöchern und am Bund behalten.
  // Nur ganze Dreiecke innerhalb der überdeckten Rumpfbahnen auslassen.
  const verdeckt = (i: number) => {
    const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
    return y > 1.07 && y < 1.415 && (z > .08 ? x < .106 : y > 1.17 && z < -.075 && x > .100 && x < .135 && y < 1.32);
  };
  const neu: number[] = [], start = [0];
  const [ab, laenge] = m.userData.schneider.hemd;
  for (let j = 0; j < index.count; j += 3) {
    const a = index.getX(j), b = index.getX(j + 1), c = index.getX(j + 2);
    if (j < ab || j >= ab + laenge || !verdeckt(a) || !verdeckt(b) || !verdeckt(c)) neu.push(a, b, c);
    start.push(neu.length);
  }
  const kuerze = (teile: Bahnen) => Object.fromEntries(Object.entries(teile).map(([name, [ab, l]]) =>
    [name, [start[ab / 3], start[(ab + l) / 3] - start[ab / 3]]]));
  m.userData = { ...m.userData, bahnen: kuerze(bahnen), schneider: kuerze(m.userData.schneider) };
  g.setIndex(neu);
  g.userData.standstoff = true;
}

/** D1354 · Die Lederriemen der Schmiedin liegen auf dem Arbeitshemd.
 * Nur die positionsführende Kopie der neuen Gelenkpalette ändern. */
export function passeSchurzAn(g: T.BufferGeometry) {
  const lage = g.attributes._lage;
  if (!lage) return;
  const p = g.attributes.position.clone();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.round(lage.getX(i)) !== 2 || y < 1 || (y > 1.33 && Math.abs(x) < .04)) continue;
    const schulter = weich(y, 1.37, 1.455);
    const hinten = weich(z, .062, .135);
    const brust = 1 - weich(z, -.058, .026);
    p.setXYZ(i, x + Math.sign(x) * .008 * weich(y, 1.33, 1.42) * brust,
      y + .006 * schulter, z + .006 * hinten - .005 * brust * weich(y, 1.33, 1.42));
  }
  g.setAttribute('position', p);
}
