/** D1338/1339 · Querschnitte am Spielnetz. Einmal in Ruhe schneiden, danach
 * dieselben Materialpunkte mitführen. So kann weder ein verrutschter Ärmel
 * noch ein davorliegender Körperteil den Schnitt im nächsten Bild ersetzen. */
import * as T from 'three';

type Schnittpunkt = { i: number; j: number; t: number; ort: T.Vector3 };

// Betrag des Flächenvektors (doppelte Fläche in m²). Bei einem verformten,
// nicht mehr ebenen Ring zählt die Projektion senkrecht zu seiner mittleren
// Normalen. Eine reine Drehung im Raum ändert den Wert nicht.
function doppelflaeche(ring: Schnittpunkt[]) {
  const summe = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  for (let i = 2; i < ring.length; i++) {
    a.subVectors(ring[i - 1].ort, ring[0].ort);
    b.subVectors(ring[i].ort, ring[0].ort);
    summe.add(a.cross(b));
  }
  return summe.length();
}

function schnitt(netz: T.SkinnedMesh, mitte: T.Vector3, achse: T.Vector3) {
  const index = netz.geometry.index!;
  const punkte = Array.from({ length: netz.geometry.getAttribute('position').count }, (_, i) =>
    netz.getVertexPosition(i, new T.Vector3()).applyMatrix4(netz.matrixWorld).sub(mitte));
  const abstand = punkte.map(p => p.dot(achse));
  const strecken: Schnittpunkt[][] = [];
  for (let f = 0; f < index.count; f += 3) {
    const paar: Schnittpunkt[] = [];
    for (let e = 0; e < 3; e++) {
      const i = index.getX(f + e), j = index.getX(f + (e + 1) % 3);
      if ((abstand[i] > 0) === (abstand[j] > 0)) continue;
      const t = abstand[i] / (abstand[i] - abstand[j]);
      paar.push({ i, j, t, ort: punkte[i].clone().lerp(punkte[j], t) });
    }
    // Suchradius 19 cm als Setzung für den weiten Ärmel an der Schulter.
    if (paar.length === 2 && paar.every(p => p.ort.length() < .19)) strecken.push(paar);
  }
  // An UV-Nähten sind Ecknummern verschieden. Bis 0,01 mm gelten die
  // Schnittpunkte als gleich. Bei mehreren Lagen zählt der größte
  // geschlossene Ring. Einzelne Schnallen und offene Kanten fallen weg.
  const gleich = (a: Schnittpunkt, b: Schnittpunkt) => a.ort.distanceToSquared(b.ort) < 1e-10;
  let ring: Schnittpunkt[] = [];
  while (strecken.length) {
    const zug = strecken.pop()!;
    while (!gleich(zug[0], zug[zug.length - 1])) {
      const ende = zug[zug.length - 1];
      const k = strecken.findIndex(paar => paar.some(p => gleich(p, ende)));
      if (k < 0) break;
      const [a, b] = strecken.splice(k, 1)[0];
      zug.push(gleich(a, ende) ? b : a);
    }
    if (!gleich(zug[0], zug[zug.length - 1])) continue;
    zug.pop();
    if (doppelflaeche(zug) > doppelflaeche(ring)) ring = zug;
  }
  if (ring.length < 3 || !(doppelflaeche(ring) > 0)) throw new Error('Kein geschlossener Schnitt an ' + mitte.toArray());
  const ecken = new Map<number, T.Vector3>();
  for (const { i, j } of ring) {
    ecken.set(i, new T.Vector3());
    ecken.set(j, new T.Vector3());
  }
  function flaeche() {
    for (const [i, p] of ecken) netz.getVertexPosition(i, p).applyMatrix4(netz.matrixWorld);
    for (const { ort, i, j, t } of ring) ort.lerpVectors(ecken.get(i)!, ecken.get(j)!, t);
    return doppelflaeche(ring);
  }
  const ruhe = flaeche();
  return () => flaeche() / ruhe;
}

/** Nach bereiteSkelett in Ruhelage anlegen. Ergebnis je Bild als Anteil der
 * Ruhefläche am weiblichen Waldläufermodell einschließlich D1351. */
export function netzpruefung(figur: T.Object3D): () => Record<string, number> {
  const schnitte: Record<string, () => number> = {};
  const aktualisiere = () => {
    figur.parent?.updateWorldMatrix(true, false);
    figur.updateMatrixWorld(true); // aktualisiert auch bindMatrixInverse des SkinnedMesh
  };
  aktualisiere();
  for (const s of ['l', 'r']) {
    const ort = (name: string) => figur.getObjectByName(name + '_' + s)!.getWorldPosition(new T.Vector3());
    const setze = (stelle: string, von: string, bis: string, t: number, netz = 'Female_Ranger_Feet') => {
      const a = ort(von), b = ort(bis);
      schnitte[stelle + '_' + s] = schnitt(figur.getObjectByName(netz) as T.SkinnedMesh,
        a.clone().lerp(b, t), b.sub(a).normalize());
    };
    // Schnittorte als Setzung in Anteilen der Knochenlänge. Die Haut
    // des Handgelenks liegt im Netz „Kopf“, die Manschette davor im Ärmel.
    setze('Schulter', 'upperarm', 'lowerarm', .2);
    setze('Oberarm', 'upperarm', 'lowerarm', .5);
    setze('Unterarm', 'lowerarm', 'hand', .25);
    setze('Unterarm_vorn', 'lowerarm', 'hand', .75);
    setze('Manschette', 'lowerarm', 'hand', .93);
    setze('Handgelenk', 'lowerarm', 'hand', 1, 'Kopf');
    // Am Knöchel senkrecht zur Winkelhalbierenden beider Segmente durch
    // das Gelenk schneiden, damit die Schuhspitze außerhalb bleibt.
    const fuss = ort('foot');
    const achse = fuss.clone().sub(ort('calf')).normalize().add(ort('ball').sub(fuss).normalize()).normalize();
    schnitte['Knoechel_' + s] = schnitt(figur.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh, fuss, achse);
  }
  return () => {
    aktualisiere();
    const werte: Record<string, number> = {};
    for (const stelle in schnitte) werte[stelle] = schnitte[stelle]();
    return werte;
  };
}
