/** D1721 · Vollständige Instanzliste für die Spiellogik und fremde Kameras,
 * getrennte Zeichenlisten für Spielblick und Sonne. three r187 lädt die
 * Instanzattribute je Objekt nur einmal, bereits vor onBeforeShadow. */
import * as T from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';
import regen from '../../content/regenbild.json';

export const bildzeitAn = (parameter: URLSearchParams) => parameter.get('bildzeit') === '1';
export const BILDZEIT_AN = bildzeitAn(ORTSPARAMETER);

const sonnen = new WeakSet<T.Frustum>();
const augen = new Set<T.Camera>();
export function meldePflanzenblick(kamera: T.Camera, licht: T.DirectionalLight) {
  const f = licht.shadow.getFrustum();
  sonnen.add(f);
  augen.add(kamera);
  return () => { sonnen.delete(f); augen.delete(kamera); };
}

const matrix = new T.Matrix4(), blick = new T.Frustum();
export function spielblick(f: T.Frustum) {
  // Der WebGLRenderer verwendet dasselbe Frustum-Objekt für verschiedene
  // Kameras. Deshalb alle sechs aktuellen Ebenen exakt vergleichen.
  naechste: for (const k of augen) {
    if (k instanceof T.ArrayCamera) continue;
    blick.setFromProjectionMatrix(matrix.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse),
      k.coordinateSystem, k.reversedDepth);
    for (let i=0; i<6; i++) if (!blick.planes[i].equals(f.planes[i])) continue naechste;
    return k;
  }
}

// Je unveränderlichem Netz einmal. Ganze Dreiecke zuordnen, auch wenn
// sie mehrere Oktanten der Krone überbrücken. Keine Abhängigkeit vom
// Windzeitpunkt. WIND_INSTANZ kann in jeder Modellachse ausschlagen.
const baumhuellen = new WeakMap<T.BufferGeometry, T.Box3[]>();
const strauchhuellen = new WeakMap<T.BufferGeometry, T.Box3[]>();
function windhuellen(g: T.BufferGeometry, baum: boolean) {
  const huellen = baum ? baumhuellen : strauchhuellen;
  const amplitude = baum ? .55 : .12; // RegionsSzene.baumWerte und hofStrauchMaterial
  const alt = huellen.get(g);
  if (alt) return alt;
  if (!g.boundingBox) g.computeBoundingBox();
  if (!baum) {
    // Für das niedrige Unterholz genügt eine einzige Hülle je Pflanze.
    const wind = g.getAttribute('aWind');
    let gewicht = 0;
    if (wind) for (let i=0; i<wind.count; i++) gewicht = Math.max(gewicht,Math.abs(wind.getX(i)));
    const box = [g.boundingBox!.clone().expandByScalar(amplitude * gewicht)];
    huellen.set(g,box);
    return box;
  }
  const mitte = g.boundingBox!.getCenter(new T.Vector3());
  const teile = Array.from({length:8}, () => new T.Box3());
  const {position, aWind} = g.attributes;
  const ecke = new T.Vector3(), dreieck = new T.Box3(), zentrum = new T.Vector3();
  const n = g.index?.count ?? position.count;
  for (let i=0; i<n; i+=3) {
    dreieck.makeEmpty();
    let wind = 0;
    for (let j=i; j<i+3; j++) {
      const k = g.index ? g.index.getX(j) : j;
      dreieck.expandByPoint(ecke.fromBufferAttribute(position,k));
      if (aWind) wind = Math.max(wind,Math.abs(aWind.getX(k)));
    }
    dreieck.getCenter(zentrum);
    const teil = +(zentrum.x > mitte.x) + 2 * +(zentrum.y > mitte.y) + 4 * +(zentrum.z > mitte.z);
    teile[teil].union(dreieck.expandByScalar(amplitude * wind));
  }
  const voll = teile.filter(t => !t.isEmpty());
  huellen.set(g,voll);
  return voll;
}

function zeichenliste(quelle: T.InstancedMesh, schatten: boolean) {
  const platz = quelle.instanceMatrix.count;
  const ziel = new T.InstancedMesh(quelle.geometry, quelle.material, platz);
  ziel.name = (schatten ? 'Werfer ' : 'Sicht ') + quelle.name;
  ziel.matrixAutoUpdate = false;
  // Auch im Programmvorlauf dieselbe Materialvariante wie das Elternnetz.
  // Nur der in intersectsFrustum gewählte Zweig gelangt auf die Zeichenliste.
  ziel.castShadow = quelle.castShadow;
  ziel.receiveShadow = quelle.receiveShadow;
  ziel.customDepthMaterial = quelle.customDepthMaterial;
  ziel.renderOrder = quelle.renderOrder;
  ziel.layers = quelle.layers;
  ziel.count = 0;
  ziel.raycast = () => {};
  ziel.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if (quelle.instanceColor) ziel.instanceColor =
    new T.InstancedBufferAttribute(new Float32Array(platz*3),3).setUsage(T.DynamicDrawUsage);
  quelle.add(ziel);

  // Bei geänderter Quellversion auch bisherige Plätze vergleichen. So
  // löst ein ausgetauschter Baum außerhalb der Sicht keinen Upload aus.
  function spalte(a: T.InstancedBufferAttribute, b: T.InstancedBufferAttribute) {
    let von = platz, bis = 0;
    function kopiere(i: number, j: number) {
      const n = a.itemSize;
      for (let k=0; k<n; k++) if (a.array[i*n+k] !== b.array[j*n+k]) {
        b.copyAt(j,a,i);
        von = Math.min(von,j);
        bis = j+1;
        break;
      }
    }
    function melde() {
      if (!bis) return;
      b.addUpdateRange(von*b.itemSize,(bis-von)*b.itemSize);
      b.needsUpdate = true;
      von = platz;
      bis = 0;
    }
    return {kopiere, melde};
  }
  const matrizen = spalte(quelle.instanceMatrix,ziel.instanceMatrix);
  const farben = quelle.instanceColor && ziel.instanceColor && spalte(quelle.instanceColor,ziel.instanceColor);
  const indizes = new Int32Array(platz).fill(-1);
  let zahl = 0;
  function uebernehme(i: number) {
    const j = zahl++;
    if (indizes[j] === i) return;
    indizes[j] = i;
    matrizen.kopiere(i,j);
    farben?.kopiere(i,j);
  }
  function fertig() {
    ziel.count = zahl;
    zahl = 0;
    matrizen.melde();
    farben?.melde();
    return ziel.count > 0;
  }
  return {ziel, uebernehme, fertig, verwerfe: () => indizes.fill(-1)};
}

/** Nur für feste Instanzplätze mit baueWindMaterial, ohne zusätzliche
 * Instanzattribute. Der Quellpuffer bleibt auch zwischen zwei Pässen intakt. */
export function sichteGehoelz(quelle: T.InstancedMesh, uebergabe?: T.Vector2) {
  const baum = !!uebergabe;
  const teile = windhuellen(quelle.geometry,baum);
  const einzeln = quelle.instanceMatrix.count === 1;
  const farbe = einzeln ? undefined : zeichenliste(quelle,false);
  const tiefe = !einzeln && quelle.castShadow ? zeichenliste(quelle,true) : undefined;
  const alt = Object.getOwnPropertyDescriptor(quelle,'intersectsFrustum');
  const pruefte = quelle.frustumCulled;
  const welt = new T.Matrix4(), ort = new T.Matrix4(), auge = new T.Vector3();
  const boxen: T.Box3[] = [], wurzeln: T.Vector3[] = [];
  let stand = -1, ton = -1, anzahl = -1;
  const voll = new T.Box3();
  function aktualisiere() {
    const gleich = stand === quelle.instanceMatrix.version;
    if (!gleich || ton !== (quelle.instanceColor?.version ?? -1)) {
      farbe?.verwerfe();
      tiefe?.verwerfe();
      stand = quelle.instanceMatrix.version;
      ton = quelle.instanceColor?.version ?? -1;
      // Die Quelle kommt unter Umständen lange nur als CPU-Bestand vor.
      // Offene Teilupdates für eine spätere Spiegelkamera zusammenhalten.
      for (const a of [quelle.instanceMatrix,quelle.instanceColor]) if (a && a.updateRanges.length > 1) {
        let start = Infinity, ende = 0;
        for (const r of a.updateRanges) {
          start = Math.min(start,r.start);
          ende = Math.max(ende,r.start+r.count);
        }
        a.clearUpdateRanges();
        a.addUpdateRange(start,ende-start);
      }
    }
    if (gleich && anzahl === quelle.count && welt.equals(quelle.matrixWorld)) return;
    anzahl = quelle.count;
    welt.copy(quelle.matrixWorld);
    // Beim Weltmatrixwechsel bleiben die lokalen Instanzdaten unverändert.
    voll.makeEmpty();
    // Bei gleicher Sortierung bleibt auch die Reihenfolge zu Nachbargruppen.
    quelle.computeBoundingSphere();
    if (farbe) farbe.ziel.boundingSphere = quelle.boundingSphere;
    const w = welt.elements;
    const rand = .02 + (baum ? regen.blattSenkungM * Math.max(
      Math.hypot(w[0],w[4],w[8]), Math.hypot(w[1],w[5],w[9]), Math.hypot(w[2],w[6],w[10])) : 0);
    for (let i=0, j=0; i<anzahl; i++) {
      quelle.getMatrixAt(i,ort);
      ort.premultiply(welt);
      if (baum) (wurzeln[i] ??= new T.Vector3()).setFromMatrixPosition(ort);
      for (const teil of teile) {
        // Regen biegt längs der normierten zweiten Instanzachse. 2 cm
        // Rundungsreserve wie bei der bisherigen Übergabe an den Fernatlas.
        voll.union((boxen[j++] ??= new T.Box3()).copy(teil).applyMatrix4(ort).expandByScalar(rand));
      }
    }
  }

  // In beiden three-Durchläufen folgt auf das Elternnetz sofort der
  // Besuch seiner Kinder, auch wenn das Elternnetz selbst verworfen wird.
  let auswahl: typeof farbe;
  quelle.frustumCulled = true;
  quelle.intersectsFrustum = f => {
    auswahl = undefined;
    // Mehrfachkameras erhalten den vollständigen Bestand.
    if (!(f instanceof T.Frustum)) return true;
    aktualisiere();
    if (!anzahl || !f.intersectsBox(voll)) return false;
    const sonne = sonnen.has(f);
    const kamera = sonne ? undefined : spielblick(f);
    // Spiegel, fremde Kameras und Lichter greifen auf die Quelle zurück.
    // Sie können die vorbereiteten Zeichenlisten nicht überschreiben.
    if (!sonne && !kamera) return true;
    const liste = sonne ? tiefe : farbe;
    if (!liste && !einzeln) return true;
    // Niemals die Impostor-Grenze der Kamera auf Werfer anwenden.
    const ende = kamera && uebergabe ? (uebergabe.x+.02)**2 : Infinity;
    if (kamera && baum) auge.setFromMatrixPosition(kamera.matrixWorld);
    for (let i=0, j=0; i<anzahl; i++,j+=teile.length) {
      if (ende < Infinity && wurzeln[i].distanceToSquared(auge) >= ende) continue;
      for (let k=0; k<teile.length; k++) if (f.intersectsBox(boxen[j+k])) {
        if (!liste) return true;
        liste.uebernehme(i);
        break;
      }
    }
    if (liste?.fertig()) auswahl = liste;
    return false;
  };
  if (farbe) farbe.ziel.intersectsFrustum = () => quelle.frustumCulled && auswahl === farbe;
  if (tiefe) tiefe.ziel.intersectsFrustum = () => quelle.frustumCulled && quelle.castShadow && auswahl === tiefe;
  return () => {
    quelle.frustumCulled = pruefte;
    if (alt) Object.defineProperty(quelle,'intersectsFrustum',alt);
    else delete (quelle as Partial<T.InstancedMesh>).intersectsFrustum;
    for (const liste of [farbe,tiefe]) if (liste) {
      quelle.remove(liste.ziel);
      liste.ziel.dispose();
    }
  };
}
