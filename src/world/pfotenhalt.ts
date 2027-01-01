/**
 * D845: Eine Pfote, die steht, bleibt an ihrem Ort in der Welt, auch wenn das Tier anhält, abbiegt oder sich dreht. Wird sie zu weit
 * weggezogen, setzt sie mit einem kleinen Schritt nach. Der Clip gibt vor, wann eine Pfote steht; der Lauf darüber wird nachgeführt.
 */
import { Quaternion, Vector3, type Object3D } from 'three';

export interface Lauf { /** Drehpunkte von oben nach unten: zwei vorn, drei hinten. */ gelenke: readonly string[]; /** Knoten, der Pfote und Handgelenk trägt. */ fuss: string; pfote: string }
interface Schritt { stuetze: boolean[]; phase: number; antritt: boolean; start: Record<string, number>; stand: number }
/** Bis zu dieser Höhe über dem Boden (m) gilt die Pfote im Clip als stehend. */
const STEHT = .043;
/** So weit darf der Körper eine stehende Pfote mitziehen, bevor sie nachsetzt: im Gang mehr, im Stand wenig. */
const ZUG = { gang: .20, stand: .05 };
const NACHSATZ = { dauer: .22, hub: .035 };
const loeseVersatz = (ab: Vector3, dt: number) => ab.multiplyScalar(Math.exp(-12 * dt));
const reichweiteOben = (l1: number, l2: number) => (l1 + l2) * .998;

const A = new Vector3(), B = new Vector3(), E = new Vector3(), Z = new Vector3(), v1 = new Vector3(), v2 = new Vector3(), w = new Vector3(), pol = new Vector3(), K = new Vector3(), F = new Vector3(), v3 = new Vector3();
const qp = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), qe = new Quaternion(), r1 = new Quaternion(), r2 = new Quaternion(), inv = new Quaternion();
const lage = (o: Object3D, ziel: Quaternion) => { ziel.identity(); for (let e: Object3D | null = o; e; e = e.parent) ziel.premultiply(e.quaternion); return ziel; };

/** D1815 `weich`: Hebt der Clip eine Pfote mitten im Nachsetzen ab, geht sie vom erreichten Ort weiter. Ohne das sprang sie in einem Bild zum alten Standort zurück, im Bogen bis 29 cm. */
export function bauePfotenhalt(objekt: Object3D, laeufe: readonly Lauf[], weich = false) {
  const hole = (n: string) => { const o = objekt.getObjectByName(n); if (!o) throw new Error('Gelenk fehlt: ' + n); return o; };
  const P = laeufe.map(l => { const k = l.gelenke.map(hole), fuss = hole(l.fuss); return { k, fuss, pfote: hole(l.pfote), art: 'neu' as 'neu' | 'fest' | 'frei' | 'nach', ort: new Vector3(), ab: new Vector3(), u: 0, ruhe: k.map(o => o.quaternion.clone()), fussort: fuss.position.clone(), veraendert: false, ende: new Vector3(), lang: 0 }; });
  // Der Knochen über der Pfote, gemessen in der Ruhelage: Richtung im Gelenk und Länge.
  objekt.updateMatrixWorld(true); for (const p of P) { const o = p.k.at(-1)!; p.lang = v1.setFromMatrixPosition(o.matrixWorld).distanceTo(v2.setFromMatrixPosition(p.fuss.matrixWorld)); p.ende.copy(o.worldToLocal(v2)); }
  /** Stellt Oberarm und Unterarm (hinten Ober- und Unterschenkel) so, dass das Ende von `E` nach `Z` kommt. Der Bug behält seine Seite. Danach steht in Z der erreichte Ort. */
  const stelle = (p: typeof P[number], l1: number, l2: number, mitdrehen = false) => {
    const [a, b, e] = p.k; w.copy(Z).sub(A); const weit = w.length(), l = Math.min(weit, reichweiteOben(l1, l2)); w.divideScalar(weit); Z.copy(A).addScaledVector(w, l);
    pol.copy(B).sub(A);
    if (mitdrehen) pol.applyQuaternion(r1.setFromUnitVectors(v1.copy(E).sub(A).normalize(), w));
    pol.addScaledVector(w, -pol.dot(w)); if (pol.lengthSq() < 1e-10) return false; pol.normalize();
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
  // D1057 · Der Clip führt das Sprunggelenk E und den Fuß F getrennt.
  // Bei festem Mittelfußwinkel reicht A–E nicht bis zum alten Standpunkt.
  // Die noch mögliche Streckung auf Knie und Sprunggelenk im Verhältnis
  // ihrer Reserven im aktuellen Clipbild verteilen. Beide Beugeseiten
  // mit der Zielrichtung mitdrehen, Zehendrehung aus dem Clip belassen.
  const hinterlauf = (p: typeof P[number], ab: Vector3, skala: number) => {
    const [a, b, e] = p.k;
    // Nach dem Entpacken sind die Quaternionen nicht exakt normiert.
    // Das Invertieren in stelle setzt Einheitsquaternionen voraus.
    for (const o of p.k) o.quaternion.normalize();
    p.veraendert = true;
    a.updateMatrixWorld(true);
    A.setFromMatrixPosition(a.matrixWorld); B.setFromMatrixPosition(b.matrixWorld);
    E.setFromMatrixPosition(e.matrixWorld); F.setFromMatrixPosition(p.fuss.matrixWorld);
    const l1 = A.distanceTo(B), l2 = B.distanceTo(E), l3 = p.lang * skala;
    const oben = reichweiteOben(l1, l2), lang = oben + l3;
    const vorher = A.distanceTo(F), achse = v1.copy(F).add(ab).sub(A);
    const nachher = achse.length();
    if (!nachher || vorher >= lang) return false;
    achse.normalize();
    const reichweite = Math.min(nachher, lang);
    const ae = oben - (oben - A.distanceTo(E)) * (lang - reichweite) / (lang - vorher);
    if (ae < Math.abs(l1 - l2) || ae > oben || Math.abs(reichweite - ae) > l3 || ae + reichweite < l3) return false;
    // Schnitt der Kugeln um Hüfte und Fuß. Der Pol kommt aus dem Walk-Bild.
    const richtung = v2.copy(F).sub(A).normalize();
    pol.copy(E).sub(A).applyQuaternion(r1.setFromUnitVectors(richtung, achse));
    pol.addScaledVector(achse, -pol.dot(achse)).normalize();
    const x = (ae * ae - l3 * l3 + reichweite * reichweite) / (2 * reichweite);
    Z.copy(A).addScaledVector(achse, x).addScaledVector(pol, Math.sqrt(Math.max(0, ae * ae - x * x)));
    const ziel = v3.copy(A).addScaledVector(achse, reichweite);
    if (!stelle(p, l1, l2, true)) return false;
    r1.setFromUnitVectors(v1.copy(F).sub(E).normalize(), v2.copy(ziel).sub(Z).normalize());
    e.quaternion.premultiply(inv.copy(qb).invert().multiply(r1).multiply(qb));
    for (const o of p.k) o.quaternion.normalize();
    ruecke(p, ziel.sub(F));
    return true;
  };
  // Auch in der Kurve darf der Gegenweg einer aufliegenden Ecke
  // den Lauf nicht wieder über die Körpermitte ziehen.
  const begrenzeQuer = (p: typeof P[number], ab: Vector3) => {
    const seite = v2.setFromMatrixColumn(objekt.matrixWorld, 0).setY(0).normalize();
    const quer = v1.setFromMatrixPosition(p.pfote.matrixWorld).sub(w.setFromMatrixPosition(objekt.matrixWorld)).dot(seite);
    if (quer * (quer + ab.dot(seite)) < 0) ab.addScaledVector(seite, -quer - ab.dot(seite));
  };
  let antritt: { lauf: typeof P[number]; ort: Vector3; versatz: Vector3; ab: Vector3; rest: Vector3; phase: number; fest: boolean; abbruch: boolean } | undefined;
  return {
    loeseVersatz,
    /** D1057 · Der IK-Fuß F ist ein eigener Ast. B–F bzw. E–F aus
     * der Ruhelage übernehmen, nie aus der bereits gemischten Pose.
     * Die Vertikale durch das Ziel mit der Reichweite schneiden. */
    setzeHoehe(i: number, dy: number, versatz?: Vector3) {
      const p = P[i], [a, b, e] = p.k;
      for (const o of p.k) o.quaternion.normalize();
      p.veraendert = true;
      a.updateMatrixWorld(true);
      A.setFromMatrixPosition(a.matrixWorld);
      B.setFromMatrixPosition(b.matrixWorld);
      F.setFromMatrixPosition(p.fuss.matrixWorld);
      if (e) E.setFromMatrixPosition(e.matrixWorld);
      else E.copy(p.ende).applyMatrix4(b.matrixWorld);
      const ende = p.lang * objekt.scale.x;
      const l1 = A.distanceTo(B), l2 = e ? B.distanceTo(E) : ende;
      const oben = reichweiteOben(l1, l2), unten = Math.abs(l1 - l2);
      const aussen = e ? oben + ende : oben;
      const innen = e ? Math.max(0, unten - ende, ende - oben) : unten;
      if (versatz) begrenzeQuer(p, versatz);
      const ziel = v3.copy(F);
      if (versatz) ziel.add(versatz);
      const quer2 = (ziel.x - A.x) ** 2 + (ziel.z - A.z) ** 2;
      if (quer2 > aussen * aussen) return false;
      const tief = Math.sqrt(aussen * aussen - quer2);
      const hoch = Math.sqrt(Math.max(0, innen * innen - quer2));
      ziel.y = Math.max(A.y - tief, Math.min(A.y - hoch, F.y + dy));
      if (!e) Z.copy(ziel);
      else {
        // Möglichst die Richtung des Mittelfußes beibehalten. An der
        // Reichweitengrenze liegt E auf dem Schnittkreis um A und F.
        Z.copy(E).sub(F).setLength(ende).add(ziel);
        const ae = A.distanceTo(Z);
        if (ae < unten || ae > oben) {
          const radius = Math.max(unten, Math.min(oben, ae));
          const achse = v1.copy(ziel).sub(A), d = achse.length();
          if (!d) return false;
          achse.divideScalar(d);
          pol.copy(Z).sub(A);
          pol.addScaledVector(achse, -pol.dot(achse));
          if (!pol.lengthSq()) return false;
          const x = (radius * radius - ende * ende + d * d) / (2 * d);
          Z.copy(A).addScaledVector(achse, x).addScaledVector(pol.normalize(), Math.sqrt(Math.max(0, radius * radius - x * x)));
        }
      }
      if (!stelle(p, l1, l2, true)) return false;
      if (e) {
        // stelle erhält die Weltdrehung von E. Seine Knochenachse
        // danach auf den tatsächlich erreichten Fuß richten.
        const achse = v1.copy(p.ende).applyMatrix4(e.matrixWorld).sub(E).normalize();
        r1.setFromUnitVectors(achse, v2.copy(ziel).sub(Z).normalize());
        e.quaternion.premultiply(inv.copy(qb).invert().multiply(r1).multiply(qb));
      }
      for (const o of p.k) o.quaternion.normalize();
      p.fuss.position.copy(p.fuss.parent!.worldToLocal(ziel));
      a.updateMatrixWorld(true);
      p.fuss.updateMatrixWorld(true);
      return true;
    },
    /** D1057 · Doppelverankerung aus tiere19, nur als Gegenprobe. */
    setzeAuf(i: number, ab: Vector3) {
      const p = P[i];
      begrenzeQuer(p, ab);
      fuehre(p, ab);
      p.k[0].updateMatrixWorld(true);
      p.fuss.updateMatrixWorld(true);
    },
    /** D1450: Nur beim Wechsel auf festen Stand muss der genaue Ort nach der Beinkorrektur gelesen werden. */
    steht(i: number) { return antritt?.lauf === P[i] && !antritt.abbruch ? antritt.fest : P[i].art === 'fest'; },
    /** Vor dem Mischer: Clipstand wiederherstellen, denn der Mischer schreibt nur, was sich geändert hat. */
    zuruck() { for (const p of P) if (p.veraendert) { p.k.forEach((o, i) => o.quaternion.copy(p.ruhe[i])); p.fuss.position.copy(p.fussort); p.veraendert = false; } },
    /** Nach dem Mischer und nach der Lage des Tiers. `halte` = false (Kampf, Sprung) lässt alles los. */
    halte(dt: number, geht: boolean, halte: boolean, skala: number, laenge = halte, schritt?: Schritt) {
      for (const p of P) { p.k.forEach((o, i) => p.ruhe[i].copy(o.quaternion)); p.fussort.copy(p.fuss.position); }
      objekt.updateMatrixWorld(true); if (laenge) for (const p of P) richte(p, skala);
      const orte = P.map(p => new Vector3().setFromMatrixPosition(p.pfote.matrixWorld)), hoch = orte.map(o => objekt.worldToLocal(v1.copy(o)).y);
      if (!halte) antritt = undefined;
      if (antritt && !antritt.abbruch) {
        if (schritt && schritt.phase < antritt.phase && antritt.phase >= schritt.stand) antritt = undefined;
        else if (!schritt || schritt.phase < antritt.phase) {
          // Bei Abbruch vom erreichten Standpunkt aus nachsetzen.
          const p = antritt.lauf;
          p.art = antritt.fest ? 'fest' : 'frei';
          p.ort.copy(antritt.ort); p.ab.copy(antritt.ab);
          antritt.abbruch = true;
        }
      }
      const grenze = (geht ? ZUG.gang : ZUG.stand) * skala; let unterwegs = 0; for (const p of P) if (p.art === 'nach') unterwegs++;
      P.forEach((p, i) => {
        const o = orte[i], boden = hoch[i] < STEHT;
        if (!halte) { p.art = 'neu'; p.ab.set(0, 0, 0); return; }
        // Nur den bereits stehenden Hinterlauf am Übergang Idle → Walk
        // übernehmen. Die normale Führung läuft als Ziel für die Landung
        // weiter. So ändert sich auch die Nachsatzfolge der übrigen Läufe nicht.
        if (schritt?.antritt && schritt.start[p.pfote.name] === 0 && p.k.length === 3 &&
            p.art === 'fest' && boden && schritt.stuetze[i]) {
          antritt = { lauf: p, ort: p.ort.clone(), versatz: new Vector3(), ab: new Vector3(),
            rest: new Vector3(), phase: 0, fest: true, abbruch: false };
        }
        if (p.art === 'neu') { p.art = boden ? 'fest' : 'frei'; p.ort.copy(o); p.ab.set(0, 0, 0); }
        if (p.art === 'frei') { loeseVersatz(p.ab, dt); if (boden) { p.art = 'fest'; p.ort.copy(o).add(p.ab); } }
        else if (!boden) {
          // K7-Probe: Hebt der Clip beim Nachsetzen ab, ist der alte
          // Standpunkt längst verlassen. Vom erreichten Versatz aus lösen,
          // sonst springt die Pfote in der Luft zum alten Anker zurück.
          const erreicht = weich && p.art === 'nach';
          if (!erreicht && (p.art !== 'nach' || !schritt || schritt.stuetze[i])) p.ab.copy(p.ort).sub(o);
          if (!erreicht) p.ab.y = 0;
          p.art = 'frei';
        }
        if (p.art === 'fest') { p.ab.copy(p.ort).sub(o); p.ab.y = 0; if (p.ab.length() > grenze && (unterwegs === 0 || p.ab.length() > grenze + .12 * skala)) { p.art = 'nach'; p.u = 0; unterwegs++; } }
        if (p.art === 'nach') {
          p.u = Math.min(1, p.u + dt / NACHSATZ.dauer); const t = 1 - p.u * p.u * (3 - 2 * p.u);
          p.ab.copy(p.ort).sub(o).multiplyScalar(t); p.ab.y = NACHSATZ.hub * skala * Math.sin(Math.PI * p.u);
          if (p.u >= 1) { p.art = 'fest'; p.ort.copy(o); p.ab.set(0, 0, 0); }
        }
      });
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        if (antritt?.lauf !== p) {
          if (p.ab.lengthSq() > 1e-7) fuehre(p, p.ab);
          continue;
        }
        let ab = p.ab;
        if (schritt && !antritt.abbruch) {
          antritt.phase = schritt.phase;
          if (antritt.fest && hoch[i] < STEHT) {
            ab = antritt.ab.copy(antritt.ort).sub(orte[i]).setY(0);
            // In der Kurve nicht über die Körpermitte greifen. Den
            // unvermeidlichen Querweg mitzählen, auch bei festem Halt.
            const seite = v2.setFromMatrixColumn(objekt.matrixWorld, 0).setY(0).normalize();
            const quer = ab.dot(seite);
            const breite = Math.min(grenze, Math.abs(objekt.worldToLocal(v1.copy(orte[i])).x) * skala);
            if (Math.abs(quer) > breite) {
              ab.addScaledVector(seite, Math.sign(quer) * breite - quer);
              antritt.ort.copy(orte[i]).add(ab);
            }
            if (schritt.stuetze[i]) antritt.versatz.copy(ab);
            else antritt.rest.copy(ab).sub(antritt.versatz);
          } else if (!antritt.fest && hoch[i] < STEHT) {
            // Bei erneutem Bodenkontakt gehört der Anker dem normalen Pfad.
            antritt = undefined;
            if (p.ab.lengthSq() > 1e-7) fuehre(p, p.ab);
            continue;
          } else if (!schritt.stuetze[i]) {
            // Über den vorhandenen Schwung (dz in wolfbau.mjs) zurück
            // zum normalen Pfad. Keine zweite Uhr und kein neuer Schritt.
            const u = (schritt.phase - schritt.stand) / (1 - schritt.stand);
            // Die kleine Differenz zwischen Clipende der Stütze und
            // tatsächlichem Abheben löst sich wie im Zustand „frei“.
            loeseVersatz(antritt.rest, dt);
            ab = antritt.ab.copy(antritt.versatz).lerp(p.ab, u * u * (3 - 2 * u)).add(antritt.rest);
            antritt.fest = false;
            antritt.ort.copy(orte[i]).add(ab);
          } else antritt.abbruch = true;
        }
        if (ab.lengthSq() > 1e-7 && !hinterlauf(p, ab, skala)) fuehre(p, ab);
        if (antritt.abbruch && ab.lengthSq() <= 1e-7) antritt = undefined;
      }
    },
  };
}
