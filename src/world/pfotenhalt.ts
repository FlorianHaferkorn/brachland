/**
 * D845: Eine Pfote, die steht, bleibt an ihrem Ort in der Welt, auch wenn das Tier anhält, abbiegt oder sich dreht. Wird sie zu weit
 * weggezogen, setzt sie mit einem kleinen Schritt nach. Der Clip gibt vor, wann eine Pfote steht; der Lauf darüber wird nachgeführt.
 */
import { Quaternion, Vector3, type Object3D } from 'three';

export interface Lauf { /** Drehpunkte von oben nach unten: zwei vorn, drei hinten. */ gelenke: readonly string[]; /** Knoten, der Pfote und Handgelenk trägt. */ fuss: string; pfote: string }
/** Bis zu dieser Höhe über dem Boden (m) gilt die Pfote im Clip als stehend. */
const STEHT = .043;
/** So weit darf der Körper eine stehende Pfote mitziehen, bevor sie nachsetzt: im Gang mehr, im Stand wenig. */
const ZUG = { gang: .20, stand: .05 };
const NACHSATZ = { dauer: .22, hub: .035 };

const A = new Vector3(), B = new Vector3(), E = new Vector3(), Z = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), w = new Vector3(), pol = new Vector3(), K = new Vector3(), F = new Vector3(), v3 = new Vector3();
const qp = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), qe = new Quaternion(), r1 = new Quaternion(), r2 = new Quaternion(), inv = new Quaternion();
const lage = (o: Object3D, ziel: Quaternion) => { ziel.identity(); for (let e: Object3D | null = o; e; e = e.parent) ziel.premultiply(e.quaternion); return ziel; };

export function bauePfotenhalt(objekt: Object3D, laeufe: readonly Lauf[]) {
  const hole = (n: string) => { const o = objekt.getObjectByName(n); if (!o) throw new Error('Gelenk fehlt: ' + n); return o; };
  const P = laeufe.map(l => { const k = l.gelenke.map(hole), fuss = hole(l.fuss); return { k, fuss, pfote: hole(l.pfote), art: 'neu' as 'neu' | 'fest' | 'frei' | 'nach', ort: new Vector3(), ab: new Vector3(), u: 0, ruhe: k.map(o => o.quaternion.clone()), fussort: fuss.position.clone(), veraendert: false, ende: new Vector3(), lang: 0 }; });
  // Der Knochen über der Pfote, gemessen in der Ruhelage: Richtung im Gelenk und Länge.
  objekt.updateMatrixWorld(true); for (const p of P) { const o = p.k.at(-1)!; p.lang = v1.setFromMatrixPosition(o.matrixWorld).distanceTo(v2.setFromMatrixPosition(p.fuss.matrixWorld)); p.ende.copy(o.worldToLocal(v2)); }
  /** Stellt Oberarm und Unterarm (hinten Ober- und Unterschenkel) so, dass das Ende von `E` nach `Z` kommt. Der Bug behält seine Seite. Danach steht in Z der erreichte Ort. */
  const stelle = (p: typeof P[number], l1: number, l2: number) => {
    const [a, b, e] = p.k; w.copy(Z).sub(A); const weit = w.length(), l = Math.min(weit, (l1 + l2) * .998); w.divideScalar(weit); Z.copy(A).addScaledVector(w, l);
    pol.copy(B).sub(A); pol.addScaledVector(w, -pol.dot(w)); if (pol.lengthSq() < 1e-10) return false; pol.normalize();
    const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l); K.copy(A).addScaledVector(w, x).addScaledVector(pol, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
    lage(a.parent!, qp); qa.copy(qp).multiply(a.quaternion); qb.copy(qa).multiply(b.quaternion); if (e) qe.copy(qb).multiply(e.quaternion);
    r1.setFromUnitVectors(v1.copy(B).sub(A).normalize(), v2.copy(K).sub(A).normalize());
    a.quaternion.copy(inv.copy(qp).invert()).multiply(r1).multiply(qa); qa.premultiply(r1); qb.premultiply(r1);
    r2.setFromUnitVectors(v1.copy(E).sub(B).normalize().applyQuaternion(r1), v2.copy(Z).sub(K).normalize());
    b.quaternion.copy(inv.copy(qa).invert()).multiply(r2).multiply(qb); qb.premultiply(r2);
    if (e) e.quaternion.copy(inv.copy(qb).invert()).multiply(qe);
    p.veraendert = true; return true;
  };
  /** Setzt die Pfote um `ab` (Weltkoordinaten) um. */
  const ruecke = (p: typeof P[number], ab: Vector3) => { const eltern = p.fuss.parent!, mass = v1.setFromMatrixColumn(eltern.matrixWorld, 0).length(); p.fuss.position.add(v1.copy(ab).applyQuaternion(lage(eltern, inv).invert()).divideScalar(mass)); p.veraendert = true; };
  /** D859: Zwischen zwei Clips mischt der Mischer Drehungen und Pfotenorte getrennt; der Knochen über der Pfote wurde dabei bis 5 cm länger oder kürzer. Hier bekommt er seine Länge zurück, die Pfote bleibt, wo sie ist. */
  const richte = (p: typeof P[number], skala: number) => {
    const [a, b, e] = p.k, L = p.lang * skala; F.setFromMatrixPosition(p.fuss.matrixWorld); const o = e ?? b;
    if (Math.abs(v1.setFromMatrixPosition(o.matrixWorld).distanceTo(F) - L) < .002 * skala) return;
    A.setFromMatrixPosition(a.matrixWorld); B.setFromMatrixPosition(b.matrixWorld);
    if (e) { E.setFromMatrixPosition(e.matrixWorld); Z.copy(E).sub(F).setLength(L).add(F); } else { E.copy(p.ende).applyMatrix4(b.matrixWorld); Z.copy(F); }
    if (!stelle(p, A.distanceTo(B), B.distanceTo(E))) return;
    a.updateMatrixWorld(true);
    // Reicht der Lauf nicht ganz, kommt die Pfote ihm die letzten Millimeter entgegen.
    v3.setFromMatrixPosition(o.matrixWorld).sub(F); const rest = e ? v3.length() - L : 0; if (e) v3.setLength(rest); else v3.copy(Z).sub(F);
    if (v3.lengthSq() > 1e-8) { ruecke(p, v3); p.fuss.updateMatrixWorld(true); }
  };
  /** Verschiebt eine Pfote samt Lauf um `ab` (Weltkoordinaten). */
  const fuehre = (p: typeof P[number], ab: Vector3) => {
    const [a, b, e] = p.k; A.setFromMatrixPosition(a.matrixWorld); B.setFromMatrixPosition(b.matrixWorld); E.setFromMatrixPosition(e ? e.matrixWorld : p.fuss.matrixWorld); Z.copy(E).add(ab);
    // Der Fuss folgt dem erreichten Ort, nicht dem gewünschten: So reisst er nie vom Lauf ab.
    if (stelle(p, A.distanceTo(B), B.distanceTo(E))) ruecke(p, v3.copy(Z).sub(E));
  };
  return {
    /** D1450: Nur beim Wechsel auf festen Stand muss der genaue Ort nach der Beinkorrektur gelesen werden. */
    steht(i: number) { return P[i].art === 'fest'; },
    /** Vor dem Mischer: Clipstand wiederherstellen, denn der Mischer schreibt nur, was sich geändert hat. */
    zuruck() { for (const p of P) if (p.veraendert) { p.k.forEach((o, i) => o.quaternion.copy(p.ruhe[i])); p.fuss.position.copy(p.fussort); p.veraendert = false; } },
    /** Nach dem Mischer und nach der Lage des Tiers. `halte` = false (Kampf, Sprung) lässt alles los. */
    halte(dt: number, geht: boolean, halte: boolean, skala: number, laenge = halte) {
      for (const p of P) { p.k.forEach((o, i) => p.ruhe[i].copy(o.quaternion)); p.fussort.copy(p.fuss.position); }
      objekt.updateMatrixWorld(true); if (laenge) for (const p of P) richte(p, skala);
      const grenze = (geht ? ZUG.gang : ZUG.stand) * skala; let unterwegs = 0; for (const p of P) if (p.art === 'nach') unterwegs++;
      const orte = P.map(p => new Vector3().setFromMatrixPosition(p.pfote.matrixWorld)), hoch = orte.map(o => objekt.worldToLocal(v1.copy(o)).y);
      P.forEach((p, i) => {
        const o = orte[i], boden = hoch[i] < STEHT;
        if (!halte) { p.art = 'neu'; p.ab.set(0, 0, 0); return; }
        if (p.art === 'neu') { p.art = boden ? 'fest' : 'frei'; p.ort.copy(o); p.ab.set(0, 0, 0); }
        if (p.art === 'frei') { p.ab.multiplyScalar(Math.exp(-12 * dt)); if (boden) { p.art = 'fest'; p.ort.copy(o).add(p.ab); } }
        else if (!boden) { p.ab.copy(p.ort).sub(o); p.ab.y = 0; p.art = 'frei'; }
        if (p.art === 'fest') { p.ab.copy(p.ort).sub(o); p.ab.y = 0; if (p.ab.length() > grenze && (unterwegs === 0 || p.ab.length() > grenze + .12 * skala)) { p.art = 'nach'; p.u = 0; unterwegs++; } }
        if (p.art === 'nach') {
          p.u = Math.min(1, p.u + dt / NACHSATZ.dauer); const t = 1 - p.u * p.u * (3 - 2 * p.u);
          p.ab.copy(p.ort).sub(o).multiplyScalar(t); p.ab.y = NACHSATZ.hub * skala * Math.sin(Math.PI * p.u);
          if (p.u >= 1) { p.art = 'fest'; p.ort.copy(o); p.ab.set(0, 0, 0); }
        }
      });
      for (const p of P) if (p.ab.lengthSq() > 1e-7) fuehre(p, p.ab);
    },
  };
}
