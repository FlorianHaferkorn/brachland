/**
 * BRACHLAND — Bündel auf den Bildausschnitt kürzen (D736)
 *
 * Farn, ferne Sträucher und Totholz stehen in wenigen Bündeln rund um die Kamera. Die Grafikkarte rechnete deshalb jedes
 * Bild auch alle Pflanzen hinter und neben dem Betrachter. Hier rücken die Instanzen im Bild an den Anfang des Puffers,
 * der Rest fällt aus `count`. Reihenfolge, Netz und Material bleiben, das Bild ist dasselbe. Nur für Bündel ohne
 * Schattenwurf: Kamera und Sonne bräuchten sonst je Bild zwei verschiedene Puffer. `?instanzsicht=0` = alt.
 */
import { Matrix4, Vector3, type Frustum, type InstancedMesh } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

/** Zum Messen getrennt schaltbar: `?feldsicht=0`. */
export const FELDSICHT_AN = ORTSPARAMETER.get('feldsicht') !== '0';
export const INSTANZSICHT_AN = ORTSPARAMETER.get('instanzsicht') !== '0';
/** Wind biegt Farn und Strauch über ihr Ruhenetz hinaus. */
const WIND = .6;
/** Meter, um die beim Umpacken mehr behalten wird. Kleine Drehungen brauchen so keinen neuen Puffer. */
const VORRAT = 6;
/** So viele Abfragen lang gilt eine Pflanze als gebraucht. Spiegel und Hauptbild fragen abwechselnd und teilen sich den Puffer. */
const GEDAECHTNIS = 8;
/** Abfragen, bis ein zu voller Puffer wieder schrumpfen darf. */
const RUHE = 90;

/** Nach dem Füllen von Matrizen und Farben aufrufen; gibt den vollen Bestand mit der Rückgabe wieder frei. */
export function sichteInstanzen(netz: InstancedMesh): () => void {
  const voll = netz.count, g = netz.geometry, matrizen = netz.instanceMatrix, farben = netz.instanceColor;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const m0 = matrizen.array.slice(0, voll * 16), f0 = farben?.array.slice(0, voll * 3);
  const kugeln = new Float32Array(voll * 4), m = new Matrix4(), mitte = new Vector3();
  for (let i = 0; i < voll; i++) {
    m.fromArray(m0, i * 16);
    mitte.copy(g.boundingSphere!.center).applyMatrix4(m).toArray(kugeln, i * 4);
    kugeln[i * 4 + 3] = g.boundingSphere!.radius * m.getMaxScaleOnAxis() + WIND;
  }
  const geladen = new Uint8Array(voll).fill(1), gebraucht = new Int32Array(voll).fill(-GEDAECHTNIS - 1), ruhe = new Matrix4(), pruefte = netz.frustumCulled;
  const innen = (f: Frustum, i: number, rand: number) => {
    const x = kugeln[i * 4], y = kugeln[i * 4 + 1], z = kugeln[i * 4 + 2], r = kugeln[i * 4 + 3] + rand;
    for (const { normal: n, constant } of f.planes) if (n.x * x + n.y * y + n.z * z + constant < -r) return false;
    return true;
  };
  let abfrage = 0, gepackt = -RUHE;
  const alt = Object.getOwnPropertyDescriptor(netz, 'intersectsFrustum');
  netz.frustumCulled = true;
  // three fragt hier vor dem Hochladen der Puffer, eine Änderung gilt also schon für dieses Bild.
  netz.intersectsFrustum = f => {
    if (!('planes' in f) || !netz.matrixWorld.equals(ruhe)) { if (netz.count < voll) packe(() => true); return true; }
    let zahl = 0, alle = 0, fehlt = false;
    abfrage++;
    for (let i = 0; i < voll; i++) {
      if (innen(f, i, 0)) { zahl++; gebraucht[i] = abfrage; if (!geladen[i]) fehlt = true; }
      if (abfrage - gebraucht[i] <= GEDAECHTNIS) alle++;
    }
    if (!zahl) return false;
    if (fehlt || (netz.count > 2 * alle + 64 && abfrage - gepackt > RUHE)) {
      gepackt = abfrage;
      packe(i => abfrage - gebraucht[i] <= GEDAECHTNIS || innen(f, i, VORRAT));
    }
    return true;
  };
  function packe(bleibt: (i: number) => boolean) {
    let n = 0;
    for (let i = 0; i < voll; i++) {
      geladen[i] = bleibt(i) ? 1 : 0;
      if (!geladen[i]) continue;
      for (let k = 0; k < 16; k++) matrizen.array[n * 16 + k] = m0[i * 16 + k];
      if (f0) for (let k = 0; k < 3; k++) farben!.array[n * 3 + k] = f0[i * 3 + k];
      n++;
    }
    netz.count = n;
    for (const p of [matrizen, farben]) if (p) { p.clearUpdateRanges(); p.addUpdateRange(0, n * p.itemSize); p.needsUpdate = true; }
  }
  return () => {
    matrizen.array.set(m0); if (f0) farben!.array.set(f0);
    netz.count = voll; netz.frustumCulled = pruefte;
    for (const p of [matrizen, farben]) if (p) { p.clearUpdateRanges(); p.needsUpdate = true; }
    if (alt) Object.defineProperty(netz, 'intersectsFrustum', alt); else delete (netz as Partial<InstancedMesh>).intersectsFrustum;
  };
}

/**
 * D737: Kleine Pflanzenfelder nur zeichnen, wenn wirklich eine Pflanze im Bild steht. Die Kugel um ein 12-m-Feld berührt nahe
 * der Kamera fast immer das Bild: An der Felsmulde lagen 405 von 459 Aufrufen ganz daneben. Gelesen werden die ersten `count`
 * Lagen des Puffers, Ausdünnen und Umsortieren dürfen also weiterlaufen.
 */
export function pruefeFeld(netz: InstancedMesh): void {
  const g = netz.geometry, m = new Matrix4(), ebenen = new Float64Array(24);
  if (!g.boundingSphere) g.computeBoundingSphere();
  const weite = g.boundingSphere!.center.length() + g.boundingSphere!.radius;
  let radius = 0;
  for (let i = 0; i < netz.count; i++) { netz.getMatrixAt(i, m); radius = Math.max(radius, weite * m.getMaxScaleOnAxis()); }
  netz.intersectsFrustum = f => {
    if (!f.intersectsObject(netz)) return false;
    if (!('planes' in f)) return true;
    // Bildebenen in den Raum des Feldes; der Abstand bleibt in Metern der Welt.
    const w = netz.matrixWorld.elements, r = -radius * netz.matrixWorld.getMaxScaleOnAxis() - .01, a = netz.instanceMatrix.array;
    f.planes.forEach(({ normal: n, constant }, e) => {
      for (let k = 0; k < 4; k++) ebenen[e * 4 + k] = n.x * w[k * 4] + n.y * w[k * 4 + 1] + n.z * w[k * 4 + 2] + (k === 3 ? constant : 0);
    });
    naechste: for (let i = 12, ende = netz.count * 16; i < ende; i += 16) {
      for (let e = 0; e < 24; e += 4) if (ebenen[e] * a[i] + ebenen[e + 1] * a[i + 1] + ebenen[e + 2] * a[i + 2] + ebenen[e + 3] < r) continue naechste;
      return true;
    }
    return false;
  };
}

/** D1851: Alle 12-m-Felder einer Pflanze der Felsmulde als ein Bündel zeichnen. Vorgabe aus, `?pflanzenbund=1`. */
export const PFLANZENBUND_AN = ORTSPARAMETER.get('pflanzenbund') === '1';

/**
 * Ein Bündel für alle Felder derselben Pflanze (D1851). Die Felder bleiben Rechengröße: Sie bestimmen wie bisher, welche Lagen nach der
 * Ausdünnung stehen und in welcher Folge. `folge` übernimmt diese Liste, gezeichnet werden daraus nur die Lagen im Bild. Das Bündel darf
 * in einer verschobenen Gruppe liegen. `basis` enthält alle Lagen in fester Nummerierung.
 */
export function buendleFelder(netz: InstancedMesh, basis: Float32Array): { folge(nummern: Uint32Array, anzahl: number): void } {
  const g = netz.geometry, alle = basis.length / 16, kugeln = new Float32Array(alle * 4), m = new Matrix4(), mitte = new Vector3(), ebenen = new Float64Array(24);
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (let i = 0; i < alle; i++) {
    m.fromArray(basis, i * 16); mitte.copy(g.boundingSphere!.center).applyMatrix4(m).toArray(kugeln, i * 4);
    kugeln[i * 4 + 3] = g.boundingSphere!.radius * m.getMaxScaleOnAxis() + .01;
  }
  const geladen = new Uint8Array(alle), gebraucht = new Int32Array(alle).fill(-GEDAECHTNIS - 1);
  let liste = Uint32Array.from({ length: alle }, (_, i) => i), zahl = alle, neu = true, abfrage = 0, gepackt = -RUHE;
  const innen = (i: number, rand: number) => {
    const o = i * 4, r = -kugeln[o + 3] - rand;
    for (let e = 0; e < 24; e += 4) if (ebenen[e] * kugeln[o] + ebenen[e + 1] * kugeln[o + 1] + ebenen[e + 2] * kugeln[o + 2] + ebenen[e + 3] < r) return false;
    return true;
  };
  const packe = (bleibt: (i: number) => boolean) => {
    const ziel = netz.instanceMatrix, a = ziel.array; let n = 0; geladen.fill(0);
    for (let k = 0; k < zahl; k++) { const i = liste[k]; if (!bleibt(i)) continue; geladen[i] = 1; for (let q = 0; q < 16; q++) a[n * 16 + q] = basis[i * 16 + q]; n++; }
    netz.count = n; neu = false; gepackt = abfrage;
    ziel.clearUpdateRanges(); if (n) { ziel.addUpdateRange(0, n * 16); ziel.needsUpdate = true; }
  };
  netz.frustumCulled = true;
  // three fragt hier vor dem Hochladen der Puffer, eine Änderung gilt also schon für dieses Bild.
  netz.intersectsFrustum = f => {
    if (!('planes' in f)) { packe(() => true); neu = true; return netz.count > 0; }
    // Bildebenen in den Raum der Gruppe; der Abstand bleibt in Metern der Welt, die Kugeln messen in der Gruppe.
    const w = netz.matrixWorld.elements, s = 1 / netz.matrixWorld.getMaxScaleOnAxis();
    f.planes.forEach(({ normal: n, constant }, e) => { for (let k = 0; k < 4; k++) ebenen[e * 4 + k] = s * (n.x * w[k * 4] + n.y * w[k * 4 + 1] + n.z * w[k * 4 + 2] + (k === 3 ? constant : 0)); });
    let sichtbar = 0, noetig = 0, fehlt = neu; abfrage++;
    for (let k = 0; k < zahl; k++) {
      const i = liste[k];
      if (innen(i, 0)) { sichtbar++; gebraucht[i] = abfrage; if (!geladen[i]) fehlt = true; }
      if (abfrage - gebraucht[i] <= GEDAECHTNIS) noetig++;
    }
    if (!sichtbar) return false;
    if (fehlt || (netz.count > 2 * noetig + 64 && abfrage - gepackt > RUHE)) packe(i => abfrage - gebraucht[i] <= GEDAECHTNIS || innen(i, VORRAT / 3));
    return true;
  };
  return { folge(nummern, anzahl) { if (liste.length < anzahl) liste = new Uint32Array(anzahl); liste.set(nummern.subarray(0, anzahl)); zahl = anzahl; neu = true; } };
}
