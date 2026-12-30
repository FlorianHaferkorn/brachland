/** D1690 · Gewichte am Stoff so verteilen, dass auch quer zu einer langen,
 * dünnen Falte die Hauptstreckung klein bleibt. Nur beim Bau. */
import * as T from 'three';
import { manschettenanteile } from '../../src/spieler/unterarm.ts';

const v = () => new T.Vector3();

// Matrizen im Binderaum nach der Maßkorrektur. Die Drehung des Unterarms
// hängt vom Ort ab. Die Zwischenknochen wie im Spiel gemeinsam auswerten.
function mische(ziel, m, w) {
  ziel.elements.fill(0);
  for (let k = 0; k < w.length; k++) if (w[k]) {
    const a = m[k].elements;
    for (let j = 0; j < 16; j++) ziel.elements[j] += w[k] * a[j];
  }
  return ziel;
}

function vorbereiten(e, lagen) {
  const g = new Map(e.g);
  e.werte = e.b.map(b => g.get(b) ?? 0);
  e.lagen = lagen.map(lage => ({
    m: e.b.map(b => b.startsWith('lowerarm') ? new T.Matrix4() : lage.get(b)),
    q: v(), ableitung: e.b.map(v),
  }));
  e.d = e.b.map(() => 0);
  const k = e.b.findIndex(b => b.startsWith('lowerarm'));
  if (k >= 0) {
    const b = e.b[k], s = b.at(-1);
    e.drall = lagen.map(l => [l.get(b), l.get('unterarm_mitte_' + s), l.get('unterarm_ende_' + s)]);
    e.k = k;
  }
}

// q = M(w) S(w)⁻¹ p, p ist die Standposition. Der zweite Term der
// Ableitung ist wesentlich, da die Rückbindung selbst von w abhängt.
const invers = new T.Matrix4(), matrix = new T.Matrix4(), bindung = v(), hilfe = v();
function aktualisiere(e, arm) {
  const { lagen, werte, drall, k } = e;
  bindung.copy(e.p);
  for (let r = 0; r < (drall ? 4 : 1); r++) {
    if (drall) {
      const { ort, achse } = arm[e.b[k].at(-1)];
      const w = manschettenanteile(hilfe.subVectors(bindung, ort).dot(achse));
      for (let j = 0; j < lagen.length; j++) mische(lagen[j].m[k], drall[j], w);
    }
    mische(invers, lagen[0].m, werte).invert();
    bindung.copy(e.p).applyMatrix4(invers);
  }
  for (let j = 1; j < lagen.length; j++) {
    const { m, q, ableitung } = lagen[j];
    mische(matrix, m, werte).multiply(invers);
    q.copy(e.p).applyMatrix4(matrix);
    for (let i = 0; i < m.length; i++) {
      hilfe.copy(bindung).applyMatrix4(lagen[0].m[i]).applyMatrix4(matrix);
      ableitung[i].copy(bindung).applyMatrix4(m[i]).sub(hilfe);
    }
  }
}

const x = v(), y = v(), richtung = v(), faktor = [0, 0, 0];
function entspanne({ punkte, breite, fuss, hoehe }, j, rundenfaktor, ziel) {
  const a = punkte[0].lagen[j].q, b = punkte[1].lagen[j].q, c = punkte[2].lagen[j].q;
  x.subVectors(b, a).multiplyScalar(1 / breite);
  y.subVectors(c, a).addScaledVector(x, -fuss).multiplyScalar(1 / hoehe);
  const u = x.lengthSq(), w = y.lengthSq(), z = 2 * x.dot(y);
  const zug = Math.sqrt((u + w + Math.sqrt((u - w) ** 2 + z * z)) / 2);
  if (zug <= ziel + 1e-5) return;
  const winkel = .5 * Math.atan2(z, u - w);
  richtung.copy(x).multiplyScalar(Math.cos(winkel)).addScaledVector(y, Math.sin(winkel)).normalize();
  faktor[2] = Math.sin(winkel) / hoehe;
  faktor[1] = (Math.cos(winkel) - fuss * faktor[2]) / breite;
  faktor[0] = -faktor[1] - faktor[2];
  let quadrat = 0;
  for (let i = 0; i < 3; i++) {
    const { d, lagen, werte } = punkte[i];
    let mittel = 0, n = 0;
    for (let k = 0; k < d.length; k++) {
      d[k] = faktor[i] * richtung.dot(lagen[j].ableitung[k]);
      if (werte[k] > 0) { mittel += d[k]; n++; }
    }
    mittel /= n;
    // Bei Gewicht null sind nur positive Änderungen zulässig.
    for (let k = 0; k < d.length; k++) if (werte[k] === 0 && d[k] < mittel) {
      mittel += (d[k] - mittel) / ++n;
    }
    for (let k = 0; k < d.length; k++) {
      d[k] = werte[k] > 0 ? d[k] - mittel : Math.min(0, d[k] - mittel);
      quadrat += d[k] ** 2;
    }
  }
  if (quadrat < 1e-10) return;
  const schritt = Math.min((rundenfaktor * (zug - ziel)) / quadrat, .02 / Math.sqrt(quadrat));
  for (const e of punkte) {
    const { werte, d } = e;
    let summe = 0;
    for (let k = 0; k < d.length; k++) summe += Math.max(0, werte[k] - schritt * d[k]);
    for (let k = 0; k < d.length; k++) {
      const neu = Math.max(0, werte[k] - schritt * d[k]) / summe;
      const delta = neu - werte[k];
      if (Math.abs(delta) < 1e-14) continue;
      werte[k] = neu;
      for (let l = 1; l < e.lagen.length; l++) e.lagen[l].q.addScaledVector(e.lagen[l].ableitung[k], delta);
      e.geaendert = true;
      e.aenderung = (e.aenderung ?? 0) + Math.abs(delta);
    }
  }
}

export function zugausgleich(teile, { lagen, arm }) {
  const alle = new Set(), flaechen = [];
  for (const t of teile) {
    if (/knopf|knoepfe/.test(t.name)) continue;
    for (let i = 0; i < t.I.length; i += 3) {
      const punkte = t.I.slice(i, i + 3).map(k => t.punkte[k]);
      const [a, b, c] = punkte;
      const u = v().subVectors(b.p, a.p), w = v().subVectors(c.p, a.p);
      const breite = u.length(), fuss = w.dot(u.normalize()), hoehe = w.addScaledVector(u, -fuss).length();
      if (punkte.every(e => e.b.length === 1 && e.b[0] === a.b[0])) continue;
      flaechen.push({ punkte, breite, fuss, hoehe });
      for (const e of punkte) alle.add(e);
    }
  }
  for (const e of alle) { vorbereiten(e, lagen); aktualisiere(e, arm); }
  flaechen.sort((a, b) => b.hoehe - a.hoehe);
  for (const e of alle) e.flaechen = [];
  for (const f of flaechen) for (const e of f.punkte) e.flaechen.push(f);
  // Kleine Schritte zunächst mit der lokalen Ableitung fortführen.
  // Vor dem Abschluss die exakten Matrizen sämtlicher solcher Punkte
  // wieder prüfen. Die Toleranz betrifft nur die Häufigkeit der Inversion.
  const nachrechnen = new Set();
  let aktiv = flaechen;
  for (let r = 0; r < 8500; r++) {
    // Zunächst breit verteilen, dann nur die noch gespannten Stellen
    // behandeln. Reserve für 16-Bit-Gewichte und die Drallnäherung.
    const ziel = r < 600 ? 1.48 : r < 1600 ? 1.515 : r < 3000 ? 1.54 : r < 5000 ? 1.555 : r < 7000 ? 1.565 : 1.575;
    if (r % 500 === 0) console.log('Zugausgleich', r, aktiv.length);
    for (const f of aktiv) for (let j = 1; j < lagen.length; j++) entspanne(f, j, r < 5000 ? 1.55 : .85, ziel);
    const weiter = new Set();
    for (const f of aktiv) for (const e of f.punkte) if (e.geaendert) {
      nachrechnen.add(e);
      if (e.aenderung > .0005) {
        aktualisiere(e, arm);
        e.aenderung = 0;
        nachrechnen.delete(e);
      }
      e.geaendert = false;
      for (const nachbar of e.flaechen) weiter.add(nachbar);
    }
    if (!weiter.size || r % 100 === 99) {
      for (const e of nachrechnen) {
        aktualisiere(e, arm);
        e.aenderung = 0;
        for (const f of e.flaechen) weiter.add(f);
      }
      nachrechnen.clear();
    }
    if (!weiter.size) break;
    aktiv = [...weiter];
  }
  for (const e of alle) e.g = e.b.map((b, i) => [b, e.werte[i]]).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
}
