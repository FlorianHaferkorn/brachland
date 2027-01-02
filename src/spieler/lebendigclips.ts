/** D1711 · Bindung der 30-Hz-Aufnahmen am tatsächlich geladenen Skelett.
 * Alle Orte in m. Die Drehrichtung stammt aus der BVH, auch um die Längsachse. */
import { leereHaende } from './leerehaende.js';
import * as T from 'three';
import PLAN from '../../content/lebendig.json';
import GRIFFE from '../kampf/griffe.json';
import type { Aufnahme } from '../bewohner/lebendig.js';
import { TRESEN, WERKBANK } from '../world/stube.js';
import { sohlenpunkte } from '../figur/fortbewegung.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { leseBindung, ruhehand, type Bindung } from './koerpermass.js';
import { basis, gelenk } from './standclips.js';

type Schnitt = Aufnahme & { start: number; anzahl: number };
export type Clipdaten = { bein: number; hz: number; namen: string[]; clips: Record<string, Schnitt>; werte: Int16Array };
const seiten = ['l', 'r'] as const;
const v = () => new T.Vector3();
const minus = (a: T.Vector3, b: T.Vector3) => v().subVectors(a, b);
const hin = (a: T.Vector3, b: T.Vector3) => new T.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());

export function liesClips(bytes: ArrayBuffer): Clipdaten {
  const n = new DataView(bytes).getUint32(0, true);
  const kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))) as Clipdaten;
  const werte = new Int16Array(bytes, 4 + n + n % 2);
  if (!(kopf.bein > 0) || kopf.hz !== 30 || kopf.namen.length !== 22 || Object.values(kopf.clips).some(c =>
    c.start < 0 || c.anzahl < 61 || c.anzahl > 601 || c.start + c.anzahl * (9 + 4 * kopf.namen.length) > werte.length))
    throw Error('Ungültiger Bewohnerclip');
  return { ...kopf, werte };
}

type Bild = {
  p: T.Vector3; fuss: T.Vector3[]; d: Record<string, T.Quaternion>;
  // Unveränderte Drehungen für das gemeinsame Limit von Stoff und Platte.
  quelle: Record<string, T.Quaternion>;
};
function lese(daten: Clipdaten, name: string, b: Bindung) {
  const { namen, werte, clips } = daten, { start, anzahl } = clips[name];
  const ort = (k: string) => b.get(k)!.ort;
  const bein = ort('thigh_l').distanceTo(ort('calf_l')) + ort('calf_l').distanceTo(ort('foot_l'));
  const korrektur = new Map<string, T.Quaternion>();
  for (const s of seiten) {
    for (const [k, kind] of [['upperarm', 'lowerarm'], ['lowerarm', 'hand'], ['hand', 'middle_01'], ['thigh', 'calf'], ['calf', 'foot']]) {
      const n = k + '_' + s;
      const achse = k === 'thigh' || k === 'calf' ? v().setY(-1) : v().setX(s === 'l' ? -1 : 1);
      korrektur.set(n, hin(minus(ort(kind + '_' + s), ort(n)), achse));
    }
  }
  let i = start;
  const punkt = () => v().set(werte[i++], werte[i++], werte[i++]).multiplyScalar(bein / daten.bein / 10000);
  return Array.from({ length: anzahl }, (): Bild => {
    const p = punkt(), fuss = [punkt(), punkt()], d: Bild['d'] = {}, quelle: Bild['quelle'] = {};
    for (const k of namen) {
      d[k] = new T.Quaternion().fromArray(werte, i).normalize();
      i += 4;
      if (k.startsWith('upperarm_') || k.startsWith('lowerarm_')) quelle[k] = d[k].clone();
      const q = korrektur.get(k);
      if (q) d[k].multiply(q);
    }
    return { p, fuss, d, quelle };
  });
}

// Kosinussatz mit Knie bzw. Ellbogen in der gemessenen Beugeebene.
// Die Weltdrehung von Hand und Fuß bleibt beim Versetzen erhalten.
function fuehre(r: Bild, b: Bindung, a: string, m: string, e: string, weg: T.Vector3) {
  const oben = minus(b.get(m)!.ort, b.get(a)!.ort).applyQuaternion(r.d[a]);
  const unten = minus(b.get(e)!.ort, b.get(m)!.ort).applyQuaternion(r.d[m]);
  const l = oben.length(), k = unten.length(), d = weg.length();
  if (d > l + k || d <= Math.abs(l - k)) return false;
  const achse = weg.clone().normalize();
  const pol = oben.clone().projectOnPlane(oben.clone().add(unten).normalize());
  if (pol.lengthSq() < 1e-6 && a.startsWith('thigh')) pol.set(0, 0, -1).applyQuaternion(r.d[a]);
  const x = (l * l - k * k + d * d) / (2 * d);
  const mitte = pol.projectOnPlane(achse).normalize().multiplyScalar(Math.sqrt(Math.max(0, l * l - x * x))).addScaledVector(achse, x);
  const q = hin(oben, mitte.clone()), u = hin(unten, minus(weg, mitte));
  if (r.quelle[a] && (q.clone().multiply(r.d[a]).angleTo(r.quelle[a]) > 11.9 * GRAD ||
      u.clone().multiply(r.d[m]).angleTo(r.quelle[m]) > 11.9 * GRAD)) return false;
  r.d[a].premultiply(q);
  r.d[m].premultiply(u);
  return true;
}

function boden(b: Bindung, bilder: Bild[]) {
  const weg = (a: string, e: string) => minus(b.get(e)!.ort, b.get(a)!.ort);
  const beine = seiten.map((s, h) => {
    const o = 'thigh_' + s, u = 'calf_' + s, f = 'foot_' + s, z = 'ball_' + s;
    const reichweite = weg(o, u).length() + weg(u, f).length() - .0012; // D1331
    const tief = Math.min(...bilder.map(r => r.fuss[h].y));
    const bahn = bilder.map((r, i) => {
      const knoechel = r.fuss[h], davor = bilder[Math.max(0, i - 1)].fuss[h], danach = bilder[Math.min(i + 1, bilder.length - 1)].fuss[h];
      const huefte = weg('pelvis', o).applyQuaternion(r.d.pelvis);
      const fuss = huefte.clone().add(weg(o, u).applyQuaternion(r.d[o])).add(weg(u, f).applyQuaternion(r.d[u]));
      const sohle = sohlenpunkte({ ...v(), t: 0 }, { ...weg(f, z).applyQuaternion(r.d[f]), t: 0 }, FIGUR.gang.sohle);
      const unten = sohle.ferse.y < sohle.ballen.y ? sohle.ferse : sohle.ballen;
      const punkt = v().set(unten.x, unten.y, unten.z);
      // Setzung für langsame Tätigkeiten: < 0,25 m/s und innerhalb
      // 35 mm des tiefsten Knöchels. Auftritt aus der Quelle, nicht der IK.
      const tempo = davor.distanceTo(danach) * 15, hub = knoechel.y - tief;
      return { huefte, fuss, punkt, sohle, tempo, hub, fest: tempo < .25 && hub < .035, ziel: fuss.clone().add(r.p) };
    });
    return { o, u, f, z, reichweite, bahn };
  });
  // Die ausgewählten Aufnahmen enthalten keine Flugphase. Mindestens eine
  // Seite trägt. Für den freien Fuß bleibt der Hub der Aufnahme erhalten.
  bilder.forEach((r, i) => {
    const paar = beine.map(k => k.bahn[i]);
    if (!paar.some(p => p.fest)) paar.sort((a, b) => a.hub + a.tempo * .05 - b.hub - b.tempo * .05)[0].fest = true;
    for (const p of paar) p.ziel.y = -p.punkt.y + (p.fest ? 0 : Math.max(.007, p.hub));
  });
  for (const { bahn, f, z } of beine) {
    // Zwei haftende Punkte legen auch den Kurs des Schuhs fest. Die
    // Knöchelverschiebung allein ließ die zweite Kante um die erste kreisen.
    // Kurs vom mittleren Aufnahmeschlüssel, Neigung weiter aus jedem Bild.
    const liegt = (a: typeof bahn[number], k: 'ferse' | 'ballen') =>
      a.fest && a.sohle[k].y - a.punkt.y <= FIGUR.gang.sohle.toleranz;
    const flach = bahn.map(p => liegt(p, 'ferse') && liegt(p, 'ballen'));
    const kurs = bahn.map(({ sohle: { ferse, ballen } }) => Math.atan2(ballen.x - ferse.x, ballen.z - ferse.z));
    const lot = v().setY(1), drall = bilder.map(() => new T.Quaternion());
    for (let i = 0; i < bahn.length;) {
      if (!flach[i]) { i++; continue; }
      const von = i;
      while (flach[i]) i++;
      const mitte = kurs[Math.floor((von + i - 1) / 2)];
      for (let j = von; j < i; j++) drall[j].setFromAxisAngle(lot, mitte - kurs[j]);
    }
    // Korrektur weich über das Abrollen auslaufen lassen, bis zu drei
    // Schlüssel (0,1 s bei 30 Hz, Setzung). Die freie Bahn bleibt erhalten.
    for (let i = 0; i < bahn.length;) {
      if (flach[i]) { i++; continue; }
      const von = i;
      while (i < bahn.length && !flach[i]) i++;
      const a = drall[von - 1] ?? new T.Quaternion(), e = drall[i] ?? new T.Quaternion();
      for (let j = von; j < i; j++) {
        const l = Math.max(0, 1 - (j - von + 1) / 4), r = Math.max(0, 1 - (i - j) / 4);
        if (l + r > 0) drall[j].slerp(a.clone().slerp(e, r / (l + r)), Math.min(1, l + r));
      }
    }
    bilder.forEach((r, i) => {
      r.d[f].premultiply(drall[i]);
      r.d[z].premultiply(drall[i]);
      for (const p of Object.values(bahn[i].sohle)) {
        const q = v().set(p.x, p.y, p.z).applyQuaternion(drall[i]);
        p.x = q.x;
        p.z = q.z;
      }
    });
    for (let i = 0; i < bahn.length;) {
      if (!bahn[i].fest) { i++; continue; }
      const von = i, mitte = v(), versatz = v();
      // Beim Abrollen dieselbe Kante über ein Intervall verfolgen. Der
      // Wechsel des tiefsten Punkts darf die Fußlänge nicht versetzen.
      while (i < bahn.length && bahn[i].fest) {
        const p = bahn[i];
        if (i > von) {
          const alt = bahn[i - 1];
          const k = liegt(alt, 'ballen') && liegt(p, 'ballen') ? 'ballen'
            : liegt(alt, 'ferse') && liegt(p, 'ferse') ? 'ferse'
              : alt.sohle.ferse.y < alt.sohle.ballen.y ? 'ferse' : 'ballen';
          versatz.x += alt.sohle[k].x - p.sohle[k].x;
          versatz.z += alt.sohle[k].z - p.sohle[k].z;
        }
        mitte.add(p.ziel).sub(versatz);
        p.ziel.set(versatz.x, -p.punkt.y, versatz.z);
        i++;
      }
      mitte.setY(0).divideScalar(i - von);
      for (let j = von; j < i; j++) bahn[j].ziel.add(mitte);
    }
    // Freie Bahn an die beiden festgesetzten Enden anschließen.
    for (let i = 0; i < bahn.length;) {
      if (bahn[i].fest) { i++; continue; }
      const von = i;
      while (i < bahn.length && !bahn[i].fest) i++;
      const versatz = (j: number) => bahn[j] ? minus(bahn[j].ziel, bahn[j].fuss).sub(bilder[j].p).setY(0) : v();
      const a = versatz(von - 1), e = versatz(i);
      for (let j = von; j < i; j++) bahn[j].ziel.add(a.clone().lerp(e, (j - von + 1) / (i - von + 1)));
    }
  }
  // Ein konstanter Höhenversatz lässt die Beckenbewegung intakt. Nur
  // an der Streckgrenze senkt sich das Becken für die beiden Beinlängen.
  const abstand = bilder.map((r, i) => {
    const p = beine.map(k => k.bahn[i]).filter(p => p.fest);
    return p.reduce((y, q) => y + q.ziel.y - q.fuss.y, 0) / p.length - r.p.y;
  }).sort((a, b) => a - b)[Math.floor(bilder.length / 2)];
  bilder.forEach((r, i) => {
    r.p.y += abstand;
    for (const { bahn, reichweite } of beine) {
      const { ziel, huefte } = bahn[i], d = minus(ziel, huefte).sub(r.p);
      r.p.y = Math.min(r.p.y, ziel.y - huefte.y + Math.sqrt(Math.max(0, reichweite ** 2 - d.x ** 2 - d.z ** 2)));
    }
    for (const { o, u, f, bahn } of beine) {
      const { ziel, huefte } = bahn[i];
      if (!fuehre(r, b, o, u, f, minus(ziel, huefte).sub(r.p))) throw Error('Bein außer Reichweite');
    }
  });
}

function ort(r: Bild, b: Bindung, k: string): T.Vector3 {
  if (k === 'pelvis') return r.p.clone();
  const l = b.get(k)!, e = l.eltern!;
  return minus(l.ort, b.get(e)!.ort).applyQuaternion(r.d[e]).add(ort(r, b, e));
}

// Ohne Schritt gibt es keinen neuen Standplatz. Knöchel und Schuhwinkel
// aus ArmsBySide_ID (an der Bank 62_03) über die Nähte halten. Erst die
// Abstände der Hüften zum Boden begrenzen, dann mit den Beugeebenen
// der aktuellen Aufnahme beide Beine an dieselben Kontakte binden.
function standkontakte(daten: Clipdaten, b: Bindung, tisch?: number, vorbild?: Vorbild) {
  const name = tisch === WERKBANK.hoehe ? '62_03' : 'ArmsBySide_ID';
  const ruhe = lese(daten, name, b);
  boden(b, ruhe);
  if (tisch !== undefined) {
    for (const r of ruhe) kleidung(b, r);
    auflage(name, b, ruhe, tisch);
  }
  const mitte = ruhe[Math.floor(ruhe.length / 2)];
  const kontakte = seiten.map(s => {
    const o = 'thigh_' + s, u = 'calf_' + s, f = 'foot_' + s, z = 'ball_' + s;
    const reichweite = b.get(o)!.ort.distanceTo(b.get(u)!.ort) + b.get(u)!.ort.distanceTo(b.get(f)!.ort) - .0012;
    return { o, u, f, z, reichweite, ziel: ort(mitte, b, f) };
  });
  if (vorbild) {
    // D1844: Wer sich schräg auf den Tresen stützt, stellt auch die Füße schräg. Abstand und Winkel zueinander bleiben aus der Aufnahme.
    const q = fussdrehung(vorbild), m = kontakte[0]!.ziel.clone().add(kontakte[1]!.ziel).multiplyScalar(.5).setY(0), [x, z] = vorbild.fuesse.ort as [number, number];
    for (const k of kontakte) { k.ziel.sub(m).applyQuaternion(q).add(vek(x, 0, z)); mitte.d[k.f]!.premultiply(q); mitte.d[k.z]!.premultiply(q); }
  }
  // D1844: Gestreckte Beine aus der Aufnahme geben dem tieferen Becken keine Beugeebene, das Knie sprang. Hier zeigt es dorthin, wohin der Fuß zeigt.
  const knie = vorbild && [1, -1].map(s => fussdrehung(vorbild).multiply(new T.Quaternion().setFromAxisAngle(vek(1, 0, 0), s * .3)));
  return (r: Bild) => {
    if (knie) for (const { o, u } of kontakte) { r.d[o]!.copy(knie[0]!); r.d[u]!.copy(knie[1]!); }
    for (const { o, ziel, reichweite } of kontakte) {
      const d = minus(ziel, ort(r, b, o));
      const y = Math.sqrt(Math.max(0, reichweite ** 2 - d.x ** 2 - d.z ** 2));
      r.p.y += Math.min(0, y + d.y);
    }
    for (const { o, u, f, z, ziel } of kontakte) {
      if (!fuehre(r, b, o, u, f, minus(ziel, ort(r, b, o)))) throw Error('Standkontakt außer Reichweite');
      r.d[f].copy(mitte.d[f]);
      r.d[z].copy(mitte.d[z]);
    }
  };
}

// Bei überkreuzten Armen die engste Stelle zwischen den beiden
// Unterarmen samt Handfläche prüfen. Der Kontakt wirkt auf beide Seiten
// entgegengesetzt. Richtung aus der Aufnahme, kein Wechsel der Armreihenfolge.
function gegenarm(b: Bindung, r: Bild) {
  const reihen = seiten.map(s => {
    const ell = ort(r, b, 'lowerarm_' + s), hand = ort(r, b, 'hand_' + s);
    const ballen = ort(r, b, 'middle_01_' + s);
    return Array.from({ length: 11 }, (_, i) => ({
      ort: i <= 8 ? ell.clone().lerp(hand, i / 8) : hand.clone().lerp(ballen, (i - 8) / 2),
      radius: .045 - .015 * Math.min(1, i / 8),
    }));
  });
  const druck = v();
  let tiefe = 0;
  for (const l of reihen[0]) for (const rechts of reihen[1]) {
    const abstand = l.ort.distanceTo(rechts.ort);
    const schnitt = l.radius + rechts.radius - abstand;
    if (schnitt > tiefe && abstand > 1e-6) {
      tiefe = schnitt;
      druck.subVectors(l.ort, rechts.ort).setLength(schnitt / 2);
    }
  }
  return druck;
}

// Näherung aus der Bindung: Abstand Schulterachsen und Taillentiefe.
// Die Korrektur bewegt nur tatsächlich in die Hülle ragende Armabschnitte.
// Setzung: 45 mm Ärmelradius, 30 mm Handballen, 2 mm Luft.
function kleidung(b: Bindung, r: Bild, handschutz = false, gewicht = 1) {
  const brust = ort(r, b, 'spine_02'), invers = r.d.spine_02.clone().invert();
  const druck = handschutz ? gegenarm(b, r) : undefined;
  const breite = Math.abs(b.get('upperarm_l')!.ort.x);
  const tiefe = Math.abs(b.get('clavicle_l')!.ort.z - b.get('upperarm_l')!.ort.z) + .055;
  for (const s of seiten) {
    const o = 'upperarm_' + s, u = 'lowerarm_' + s, h = 'hand_' + s;
    const schulter = ort(r, b, o), ell = ort(r, b, u), hand = ort(r, b, h);
    const schub = v();
    // In der Tasche und hinter der Weste kann der Knöchel noch frei
    // liegen, während die Handfläche bereits in Hose oder Rücken steckt.
    const ballen = handschutz ? ort(r, b, 'middle_01_' + s) : hand;
    for (let i = 0; i <= (handschutz ? 6 : 4); i++) {
      const t = Math.min(1, i / 4);
      const p = (i <= 4 ? ell.clone().lerp(hand, t) : hand.clone().lerp(ballen, (i - 4) / 2))
        .sub(brust).applyQuaternion(invers);
      if (p.y > .22 || p.y < (handschutz ? -.58 : -.43)) continue;
      const a = breite + .047 - .015 * t, c = tiefe + .047 - .015 * t;
      const l = Math.hypot(p.x / a, p.z / c);
      if (l > 0 && l < 1) {
        const d = p.setY(0).multiplyScalar(1 / l - 1);
        if (d.lengthSq() > schub.lengthSq()) schub.copy(d);
      }
    }
    schub.applyQuaternion(r.d.spine_02);
    if (druck) {
      // Den anderen Ärmel nicht durch die Weste hindurch freilegen.
      const seitlich = druck.clone().multiplyScalar(s === 'l' ? 1 : -1);
      if (seitlich.dot(schub) < 0) seitlich.projectOnPlane(schub.clone().normalize());
      schub.add(seitlich);
    }
    if (schub.lengthSq() < 1e-8) continue;
    // Starre Korrektur des Armzuges um die Schulter. Kein künstlicher
    // Ellbogenwinkel. 8° lassen Reserve für die Modellachsen (Tor 12°).
    const achse = minus(hand, schulter);
    const q = hin(achse.clone(), achse.add(schub));
    const korrektur = new T.Quaternion().rotateTowards(q, 8 * GRAD);
    // Modellachsen und Korrektur teilen sich die Grenze. Den Drall der
    // Aufnahme erhalten, auch wenn nicht der ganze Schub möglich ist.
    let anteil = gewicht;
    if (r.quelle[o]) {
      const passt = (x: number) => [o, u].every(k => new T.Quaternion().slerp(korrektur, x)
        .multiply(r.d[k]).angleTo(r.quelle[k]) <= 11.9 * GRAD);
      if (!passt(anteil)) {
        let unten = 0, oben = anteil;
        for (let i = 0; i < 10; i++) {
          const mitte = (unten + oben) / 2;
          if (passt(mitte)) unten = mitte;
          else oben = mitte;
        }
        anteil = unten;
      }
    }
    korrektur.slerp(new T.Quaternion(), 1 - anteil);
    r.d[o].premultiply(korrektur);
    r.d[u].premultiply(korrektur);
  }
}

/** D1739: Umriss von Rock, Schürze und Hose unter der Taille, am geladenen Modell gemessen: je 2 cm Höhe halbe Breite,
 * Mitte und halbe Tiefe in m, relativ zum Becken in der Bindung. */
type Umriss = Map<number, { breite: number; mitte: number; tiefe: number }>;
const STUFE = .02;
function rockumriss(scene: T.Object3D, b: Bindung): Umriss {
  const reihen = new Map<number, { x: number[]; z: number[] }>(), becken = b.get('pelvis')!.ort, p = v();
  scene.traverse(m => {
    if (!(m instanceof T.SkinnedMesh) || /Schatten|Haar|Fern/.test(m.name)) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    const leib = m.skeleton.bones.map(k => /^(pelvis|spine_01|thigh_|beuge_huefte_)/.test(k.name));
    for (let i = 0; i < position.count; i++) {
      let anteil = 0;
      for (let k = 0; k < 4; k++) if (leib[skinIndex.getComponent(i, k)]) anteil += skinWeight.getComponent(i, k);
      if (anteil < .8) continue;
      p.fromBufferAttribute(position, i).applyMatrix4(m.bindMatrix).sub(becken);
      const h = Math.round(p.y / STUFE), r = reihen.get(h) ?? { x: [], z: [] };
      r.x.push(Math.abs(p.x));
      r.z.push(p.z);
      reihen.set(h, r);
    }
  });
  // Einzelne Schleifenenden und Zipfel zählen nicht zum Umriss.
  const rang = (a: number[], t: number) => a.sort((x, y) => x - y)[Math.floor(t * (a.length - 1))];
  return new Map([...reihen].filter(([, r]) => r.x.length > 20).map(([h, r]) => {
    const vorn = rang(r.z, .02), hinten = rang(r.z, .98);
    return [h, { breite: rang(r.x, .98), mitte: (vorn + hinten) / 2, tiefe: (hinten - vorn) / 2 }];
  }));
}

/** Hängende Arme liegen seitlich an der Kleidung an statt darin. Die Aufnahme stammt von einem Darsteller in enger Hose, Schürze
 * und Rock stehen 4 bis 10 cm weiter ab. Nur seitliches Abspreizen um die Schulter, höchstens 11,9° gegen die Aufnahme. */
function amRock(b: Bindung, r: Bild, umriss: Umriss) {
  const invers = r.d.pelvis.clone().invert();
  for (const s of seiten) {
    const o = 'upperarm_' + s, u = 'lowerarm_' + s, h = 'hand_' + s, aussen = Math.sign(b.get(o)!.ort.x);
    const schulter = ort(r, b, o), ell = ort(r, b, u), hand = ort(r, b, h), ballen = ort(r, b, 'middle_01_' + s);
    let winkel = 0;
    for (let i = 0; i <= 10; i++) {
      // Ellbogen, Handgelenk, Grundknöchel und noch einmal so weit bis zu den Fingern. Halbe Dicke 40 mm am Ellbogen, 24 mm an der Hand samt Luft (Setzung).
      const p = i <= 4 ? ell.clone().lerp(hand, i / 4) : hand.clone().lerp(ballen, (i - 4) / 3);
      const lage = minus(p, r.p).applyQuaternion(invers), k = umriss.get(Math.round(lage.y / STUFE));
      if (!k) continue;
      const dick = .04 - .016 * Math.min(1, i / 4), quer = (lage.z - k.mitte) / (k.tiefe + dick);
      if (Math.abs(quer) >= 1) continue;
      const fehlt = (k.breite + dick) * Math.sqrt(1 - quer * quer) - aussen * lage.x;
      if (fehlt > 0) winkel = Math.max(winkel, Math.atan2(fehlt, schulter.y - p.y));
    }
    if (winkel <= 0) continue;
    const achse = v().set(0, 0, aussen).applyQuaternion(r.d.pelvis);
    const passt = (x: number) => [o, u].every(k => new T.Quaternion().setFromAxisAngle(achse, x)
      .multiply(r.d[k]).angleTo(r.quelle[k]) <= 11.9 * GRAD);
    let unten = 0, oben = winkel;
    if (passt(oben)) unten = oben;
    else for (let i = 0; i < 10; i++) {
      const mitte = (unten + oben) / 2;
      if (passt(mitte)) unten = mitte;
      else oben = mitte;
    }
    const q = new T.Quaternion().setFromAxisAngle(achse, unten);
    r.d[o].premultiply(q);
    r.d[u].premultiply(q);
  }
}

// Vor der Umrechnung ins lokale (je nach Gerüst gedrehte) Wurzelsystem.
// Eine lineare Mischung zweier zulässiger Orte bleibt im selben Kreis.
const amPlatz = new WeakSet<T.AnimationClip>();
export const platzfest = (clip: T.AnimationClip) => amPlatz.has(clip);
const gesperrt = new WeakSet<T.AnimationClip>();
export const tischErreichbar = (clip: T.AnimationClip) => !gesperrt.has(clip);

/** Den ganzen Stand einmal zur Kante ausrichten. Niemals den Körper
 * während des Takes nachführen. Höchstens 6 cm Hub an der Hand (Flo).
 * Die Stütze setzt beide Handballen durchgehend voraus, die Werkzeuge
 * lassen die freie Hand vor der Kante und heben beim Rückhub ab. */
function auflage(name: string, b: Bindung, bilder: Bild[], y: number) {
  const bank = y === WERKBANK.hoehe, platte = bank ? WERKBANK : TRESEN;
  const kante = platte.mitte - platte.tiefe / 2;
  const stuetze = name === '22_18', werkzeug = /^62_/.test(name);
  const griffe = FIGUR.standbewegung.griffe;
  const hoehe = y + (bank ? griffe.werkbank.ort[1] : griffe.tresen.ort[1]);
  // Längs der Tiefe ist der Standort des Darstellers in der BVH
  // beliebig. Der vorderste zulässige Standort folgt aus den tiefen
  // Händen, Ellbogen und dem Becken. Setzungen für die Hülle in m.
  let rueck = -Infinity, griff = Infinity;
  for (const r of bilder) {
    rueck = Math.max(rueck, -kante - r.p.z + .16);
    for (const s of seiten) {
      const o = 'upperarm_' + s, u = 'lowerarm_' + s, h = 'hand_' + s;
      const hand = ort(r, b, h), schulter = ort(r, b, o);
      const hub = hoehe - hand.y, arbeit = werkzeug && s === 'r';
      if (stuetze || (arbeit && hub > 0)) {
        // Bei fast gestrecktem oder stark gebeugtem Arm ergibt eine
        // reine Höhenkorrektur leicht zu viel Beugung. Dann den Abstand
        // zur Schulter halten. Der gesamte Weg zählt gegen die 6 cm.
        const ziel = minus(hand, schulter), laenge = ziel.length();
        ziel.y += hub;
        const waagrecht = ziel.clone().setY(0);
        const radial = waagrecht.setLength(Math.sqrt(Math.max(0, laenge ** 2 - ziel.y ** 2))).setY(ziel.y);
        const passt = [radial, ziel].some(q => {
          if (q.distanceTo(minus(hand, schulter)) > .06 || !fuehre(r, b, o, u, h, q)) return false;
          hand.copy(q).add(schulter);
          return true;
        });
        if (stuetze && !passt) return false;
      }
      const knoechel = ort(r, b, 'middle_01_' + s);
      if (hand.y < hoehe - .0001) rueck = Math.max(rueck, -kante - hand.z + .04);
      if (!arbeit && knoechel.y < y + .02) rueck = Math.max(rueck, -kante - knoechel.z + .07);
      const ell = ort(r, b, u);
      if (ell.y < y + .05) rueck = Math.max(rueck, -kante - ell.z + .05);
      if (arbeit && hand.y >= hoehe - .0001 && hand.y <= hoehe + .06)
        griff = Math.min(griff, hand.z);
    }
  }
  // Unterhalb der Platte bleibt der Arm diesseits der Kante. Über ihr
  // muss die Arbeitshand mindestens bis auf die Plattenfläche gelangen.
  const z = werkzeug ? Math.max(rueck, -kante - griff - .08) : Math.max(0, rueck);
  if (werkzeug && !(griff + z <= -kante)) return false;
  for (const r of bilder) r.p.z += z;
  return true;
}

function finger(bank: T.AnimationClip[], werkzeug: boolean) {
  const ruhe = bank.find(c => c.name === 'Idle')!;
  // D1327, Werkzeugstiel der rechten Hand auf dem Gerüst der Werkfrau.
  const griff = GRIFFE.griffe['w-waldlaeufer+mass'].axt.r.finger;
  return ruhe.tracks.filter(t => /^(thumb|index|middle|ring|pinky)_0[123]_[lr]\.quaternion$/.test(t.name)).map(t => {
    const i = werkzeug && t.name.endsWith('_r.quaternion') ? GRIFFE.reihe.indexOf(t.name.split('_r.')[0]) : -1;
    return new T.QuaternionKeyframeTrack(t.name, [0], i < 0 ? t.values.slice(0, 4) : griff[i]);
  });
}

// Beim Mischen lokaler Gelenkwinkel ist der Weg eines Knöchels ein
// Kreisbogen. Den festen Kontakt in jeder laufenden Naht erneut lösen.
// Alle Orte liegen im Binderaum vor der Platzierung in der Spielwelt.
const nahtkontakt = new WeakMap<T.AnimationClip, (anteil: number) => void>();
export function halteNaht(clip: T.AnimationClip, anteil: number) {
  nahtkontakt.get(clip)?.(anteil);
}

function kontakteAnDerNaht(scene: T.Object3D, b: Bindung, halte: ReturnType<typeof standkontakte>, platte?: number, stuetze?: (r: Bild) => void) {
  const d: Bild['d'] = {}, p = v(), r: Bild = { d, p, fuss: [], quelle: {} };
  const becken = scene.getObjectByName('pelvis')!.position;
  const wurzel = b.get(b.get('pelvis')!.eltern!)!, rueck = wurzel.dreh.clone().invert();
  const knochen = ['pelvis', 'spine_01', 'spine_02', 'spine_03', ...seiten.flatMap(s =>
    ['thigh_', 'calf_', 'foot_', 'ball_', 'clavicle_', 'upperarm_', 'lowerarm_', 'hand_'].map(n => n + s))].map(k => {
    const l = b.get(k)!, e = b.get(l.eltern!)!;
    const welt = d[k] = new T.Quaternion(), q = scene.getObjectByName(k)!.quaternion;
    const eltern = d[l.eltern!];
    return { welt, q, eltern, l, e, invers: l.dreh.clone().invert(), zurueck: e.dreh.clone().invert() };
  });
  const hilfe = new T.Quaternion();
  return (anteil: number) => {
    p.copy(becken).applyQuaternion(wurzel.dreh).add(wurzel.ort);
    for (const { welt, q, eltern, e, invers } of knochen) {
      welt.copy(e.dreh).multiply(q).multiply(invers);
      if (eltern) welt.premultiply(eltern);
    }
    halte(r);
    if (stuetze) stuetze(r);
    else {
    // Die Enden sind bereits korrigiert. Nur den Weg dazwischen auf die
    // Hülle prüfen und die Zusatzkorrektur an beiden Enden ausblenden.
    kleidung(b, r, true, 4 * anteil * (1 - anteil));
    if (platte !== undefined) ueberDieKante(b, r, platte);
    }
    becken.subVectors(p, wurzel.ort).applyQuaternion(rueck);
    for (const { welt, q, eltern, l, zurueck } of knochen) {
      if (eltern) q.copy(zurueck).multiply(hilfe.copy(eltern).invert()).multiply(welt).multiply(l.dreh).normalize();
    }
  };
}

/** D1739: Verschränkte Arme. Beim Darsteller liegt die linke Hand nicht am Ärmel, Finger fehlen der Aufnahme ganz. Arme und
 * Finger kommen deshalb aus der am angezogenen Förster geprüften Haltung (D1690), fest am Brustkorb. Atmung, Rumpf, Kopf und Beine bleiben. */
const AUFGELEGT = /^(clavicle|upperarm|lowerarm|hand|(thumb|index|middle|ring|pinky)_0[123])_[lr]\.quaternion$/;
/** Der Ärmel des Wirts sitzt anders als am Förster. Kleinste Drehung um die Querachse in Grad (Handgelenk, je Fingerglied), mit der die linke Hand wieder aufliegt. */
/** Grad. `arm`: Zusatzdrehung X, Y, Z des linken Arms, wenn der rechte Ärmel dicker ist als beim Vorbild der Haltung (D1767). */
/** D1844: Haltung nach einem Zielbild, siehe `LebendigDaten` im Schema. */
export type Vorbild = { platte: number; /** Maß der Hände in dieser Haltung (Kamerahilfe des Zielbilds), 1 = Figur. */ handmass?: number; becken: number[]; fuesse: { ort: number[]; grad: number }; dreh: Record<string, number[]> };
export type Handanlage = { vorbild?: Vorbild; /** D1820: In jeder ruhigen Haltung liegen beide Hände auf dem Tresen. */ tresen?: true; arm?: { upperarm: number[]; lowerarm: number[]; hand: number[] }; hand: number; index: number; middle: number; ring: number; pinky: number; thumb: number };
function aufgelegt(clip: T.AnimationClip, bank: T.AnimationClip[], anlage?: Handanlage) {
  const quer = new T.Vector3(1, 0, 0), beuge = new T.Quaternion();
  const vorlage = new Map(bank.find(c => c.name === 'Idle_Ruhig')?.tracks.map(t => [t.name, t]));
  return new T.AnimationClip(clip.name, clip.duration, clip.tracks.map(t => {
    const ruhe = AUFGELEGT.test(t.name) && vorlage.get(t.name);
    if (!ruhe) return t;
    const teil = anlage && /^(hand|thumb|index|middle|ring|pinky)(_0[123])?_l\./.exec(t.name)?.[1] as Exclude<keyof Handanlage, 'arm' | 'tresen' | 'vorbild'> | undefined;
    const arm = anlage?.arm?.[/^(upperarm|lowerarm|hand)_l\./.exec(t.name)?.[1] as 'hand'];
    const q = new T.Quaternion().fromArray(ruhe.values as unknown as number[]);
    if (arm) q.multiply(new T.Quaternion().setFromEuler(new T.Euler(...(arm.map(g => g * Math.PI / 180) as [number, number, number]))));
    if (anlage && teil) q.multiply(beuge.setFromAxisAngle(quer, anlage[teil] * Math.PI / 180));
    return new T.QuaternionKeyframeTrack(t.name, [0], q.toArray());
  }));
}

/** Handgelenk über der Platte in m. Der Wirt misst 1,70 m, seine Hand ist flacher als die 42 mm aus D1709. */
const TRESENHAND = .036;
const vek = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** D1820: Zwischen hängendem Arm und Tresen hebt sich die Hand, bevor sie die Kante erreicht. Der gemischte Weg liefe sonst durch das Holz. */
function ueberDieKante(b: Bindung, r: Bild, y: number) {
  const kante = TRESEN.mitte - TRESEN.tiefe / 2, frei = y + TRESENHAND;
  for (const s of seiten) {
    const hand = ort(r, b, 'hand_' + s), ballen = ort(r, b, 'middle_01_' + s), nah = T.MathUtils.smoothstep(Math.max(-hand.z, -ballen.z), kante - .08, kante), hub = nah * Math.max(0, frei - hand.y);
    if (hub > 0) fuehre(r, b, 'upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, minus(hand, ort(r, b, 'upperarm_' + s)).add(vek(0, hub, 0)));
  }
}

/** Mitte der Fingerkuppe über der Platte in m, wenn die Haut das Holz berührt. */
const KUPPE = { index: .005, middle: .005, ring: .0045, pinky: .0045, thumb: .007 } as const;
/** D1820: Jeder Finger krümmt sich, bis seine Kuppe auf der Platte liegt. Die fast gestreckte Hand aus D1709 berührte nur mit dem Ballen, die Kuppen schwebten 20 mm darüber. */
function flacheHaende(clip: T.AnimationClip, b: Bindung, r: Bild) {
  const lage = new Map<string, T.Quaternion>();
  for (const s of seiten) {
    const hand = b.get('hand_' + s)!, welt = r.d['hand_' + s]!.clone().multiply(hand.dreh), stufen = Array.from({ length: 60 }, (_, k) => ruhehand(b, s, .035 + k * .02, true, true));
    /** Höhe der Kuppe über der Platte. */
    const kuppe = (f: string, q: (n: string) => T.Quaternion) => {
      const p = v().copy(b.get(f + '_01_' + s)!.ort).sub(hand.ort).applyQuaternion(r.d['hand_' + s]!), dreh = welt.clone();
      for (const k of [1, 2, 3]) { const n = `${f}_0${k}_${s}`, l = b.get(n)!, kind = b.get(k === 3 ? `${f}_04_leaf_${s}` : `${f}_0${k + 1}_${s}`)!; dreh.multiply(q(n)); p.add(minus(kind.ort, l.ort).applyQuaternion(l.dreh.clone().invert()).applyQuaternion(dreh)); }
      return p.y + TRESENHAND;
    };
    for (const f of ['index', 'middle', 'ring', 'pinky'] as const) {
      const stufe = stufen.find(m => kuppe(f, n => m.get(n)!) <= KUPPE[f]) ?? stufen.at(-1)!;
      for (const k of [1, 2, 3]) lage.set(`${f}_0${k}_${s}`, stufe.get(`${f}_0${k}_${s}`)!);
    }
    // Der Daumen dreht sich als Ganzes im Sattelgelenk, bis er aufliegt.
    const ruhe = stufen[0]!, wurzel = `thumb_01_${s}`, quer = minus(b.get('index_01_' + s)!.ort, b.get('pinky_01_' + s)!.ort).applyQuaternion(r.d['hand_' + s]!).setY(0).normalize().applyQuaternion(welt.clone().invert());
    const gehoben = (g: number) => new T.Quaternion().setFromAxisAngle(quer, g * Math.PI / 180).multiply(ruhe.get(wurzel)!), hoch = (g: number) => kuppe('thumb', n => n === wurzel ? gehoben(g) : ruhe.get(n)!);
    const bester = Array.from({ length: 81 }, (_, k) => k - 40).reduce((a, g) => Math.abs(hoch(g) - KUPPE.thumb) < Math.abs(hoch(a) - KUPPE.thumb) ? g : a, 0);
    lage.set(wurzel, gehoben(bester)); for (const k of [2, 3]) lage.set(`thumb_0${k}_${s}`, ruhe.get(`thumb_0${k}_${s}`)!);
  }
  return new T.AnimationClip(clip.name, clip.duration, clip.tracks.map(k => { const q = lage.get(k.name.replace('.quaternion', '')); return q ? new T.QuaternionKeyframeTrack(k.name, [0], q.toArray()) : k; }));
}

/** D1820 · Hände auf dem Tresen in jeder ruhigen Haltung (Vorlage haltung-wirt, Griff aus D1709). Der rechte Arm steckte dem Wirt sonst bis 37 mm im
 * anderen Ärmel. Rumpf, Atmung und Kopf kommen aus der Aufnahme, die Handgelenke stehen fest über der Platte, der Ellbogen gleicht aus. */
function amTresen(b: Bindung, bilder: Bild[], y: number) {
  const griff = FIGUR.standbewegung.griffe.tresen, kante = TRESEN.mitte - TRESEN.tiefe / 2, weg = (a: string, e: string) => minus(b.get(e)!.ort, b.get(a)!.ort);
  const mitte = v(); for (const r of bilder) mitte.add(r.p); mitte.divideScalar(bilder.length);
  for (const r of bilder) for (const s of seiten) {
    const seite = s === 'l' ? -1 : 1, o = 'upperarm_' + s, u = 'lowerarm_' + s, h = 'hand_' + s, spiegel = ([x, y, z]: number[]) => vek(seite * x!, y!, z!);
    // Links liegt die Hand etwas weiter vorn und innen: Zwei gleiche Arme sähen gestellt aus. Handballen mindestens 5 cm hinter der Kante.
    const ziel = vek(mitte.x + seite * (s === 'l' ? .125 : .165), y + TRESENHAND, -kante - (s === 'l' ? .065 : .05)), schulter = ort(r, b, o);
    const ell = gelenk(schulter, ziel, vek(seite * .35, -1, .3), weg(o, u).length(), weg(u, h).length()), ober = minus(ell, schulter), unter = minus(ziel, ell);
    r.d[o] = basis(ober, unter).multiply(basis(weg(o, u), vek(0, 0, -1)).invert());
    r.d[u] = new T.Quaternion().setFromUnitVectors(weg(u, h).applyQuaternion(r.d[o]).normalize(), unter.clone().normalize()).multiply(r.d[o]);
    const hand = weg(h, 'middle_01_' + s), hohl = hand.clone().cross(weg('pinky_01_' + s, 'index_01_' + s)).multiplyScalar(-seite), richtung = spiegel(griff.richtung as unknown as number[]);
    richtung.x -= seite * .28; // Hände zeigen leicht zueinander, wie von selbst abgelegt.
    r.d[h] = basis(richtung, spiegel(griff.innen as unknown as number[])).multiply(basis(hand, hohl).invert());
  }
}

const fussdrehung = (h: Vorbild) => new T.Quaternion().setFromAxisAngle(vek(0, 1, 0), h.fuesse.grad * GRAD);
/** Anteil der aufgezeichneten Bewegung, der auf der Haltung des Zielbilds liegt: Atmen und leichtes Wiegen. Mit mehr wandert der aufgestützte Ellbogen sichtbar. Setzung. */
const REGUNG = .35;
/** D1844 · Aufgestützt wie im Zielbild. Die Haltung ist an dessen Bildpunkten angepasst, nicht erdacht. Aus den Aufnahmen kommt nur noch die Regung.
 * Hände und Finger liegen fest, der Ellbogen gleicht die Regung der Schulter aus. */
function nachVorbild(b: Bindung, h: Vorbild) {
  const dreh = new Map(Object.entries(h.dreh).map(([k, q]) => [k, new T.Quaternion().fromArray(q).normalize()])), ruhe: Bild = { p: v().fromArray(h.becken), fuss: [], d: Object.fromEntries(dreh), quelle: {} };
  const weg = (a: string, e: string) => minus(b.get(e)!.ort, b.get(a)!.ort), rumpf = [...dreh.keys()].filter(k => /^(pelvis|spine|neck|Head|clavicle)/.test(k));
  const arme = seiten.map(s => { const o = 'upperarm_' + s, u = 'lowerarm_' + s, hand = 'hand_' + s; return { o, u, hand, ell: ort(ruhe, b, u), ziel: ort(ruhe, b, hand) }; });
  const stuetze = (r: Bild) => {
    for (const { o, u, hand, ell, ziel } of arme) {
      const schulter = ort(r, b, o), e = gelenk(schulter, ziel, minus(ell, schulter), weg(o, u).length(), weg(u, hand).length());
      r.d[o] = hin(weg(o, u).applyQuaternion(dreh.get(o)!), minus(e, schulter)).multiply(dreh.get(o)!);
      r.d[u] = hin(weg(u, hand).applyQuaternion(dreh.get(u)!), minus(ziel, e)).multiply(dreh.get(u)!);
      r.d[hand] = dreh.get(hand)!.clone();
    }
  };
  const stelle = (bilder: Bild[]) => {
    const m = bilder[Math.floor(bilder.length / 2)]!, mp = m.p.clone(), md = Object.fromEntries(rumpf.map(k => [k, m.d[k]!.clone().invert()]));
    for (const r of bilder) {
      r.p.sub(mp).multiplyScalar(REGUNG).add(ruhe.p);
      for (const k of rumpf) r.d[k] = new T.Quaternion().slerp(r.d[k]!.clone().multiply(md[k]!), REGUNG).multiply(dreh.get(k)!);
    }
  };
  const finger = (clip: T.AnimationClip) => new T.AnimationClip(clip.name, clip.duration, clip.tracks.map(t => {
    const k = t.name.replace('.quaternion', ''), q = dreh.get(k); if (!q || !/_0[123]_[lr]$/.test(k)) return t;
    const e = b.get(k)!.eltern!; return new T.QuaternionKeyframeTrack(t.name, [0], dreh.get(e)!.clone().multiply(b.get(e)!.dreh).invert().multiply(q).multiply(b.get(k)!.dreh).normalize().toArray());
  }));
  return { stelle, stuetze, finger };
}

/** Das Vorbild gilt nur an der Platte, für die es gemessen ist. */
export const tresenvorbild = (anlage?: Handanlage, tisch?: number) => anlage?.vorbild && tisch !== undefined && Math.abs(tisch - anlage.vorbild.platte) < .001 ? anlage.vorbild : undefined;

export function lebendigClips(daten: Clipdaten, scene: T.Object3D, bank: T.AnimationClip[], namen: string[], tisch?: number, anlage?: Handanlage): T.AnimationClip[] {
  let sk: T.Skeleton | undefined;
  scene.traverse(m => {
    if (!sk && m instanceof T.SkinnedMesh && m.skeleton.bones.some(k => k.name === 'hand_l')) sk = m.skeleton;
  });
  if (!sk) throw Error('Bewohnerskelett fehlt');
  const b = leseBindung(sk), wurzel = b.get(b.get('pelvis')!.eltern!)!;
  const bild = tresenvorbild(anlage, tisch), vorbild = bild && nachVorbild(b, bild), halte = standkontakte(daten, b, tisch, bild), umriss = rockumriss(scene, b);
  const naht = kontakteAnDerNaht(scene, b, halte, anlage?.tresen ? tisch : undefined, vorbild?.stuetze);
  return namen.map(name => {
    // D1820: Am Tresen liegen die Hände in jeder ruhigen Haltung auf, sonst verschwänden sie dahinter. Die Abwechslung kommt aus Rumpf und Kopf der Aufnahmen.
    const gestuetzt = !!anlage?.tresen && tisch !== undefined && /^(Arms(Folded|BySide)|HandsInPockets|40_10e$)/.test(name), bilder = lese(daten, name, b);
    boden(b, bilder);
    for (const r of bilder) {
      kleidung(b, r, gestuetzt || /^(HandsInPockets|ArmsFolded)/.test(name));
      if (name.startsWith('ArmsBySide') && !gestuetzt) amRock(b, r, umriss);
    }
    const erlaubt = tisch === undefined || auflage(name, b, bilder, tisch);
    // Die alten Gehstücke sind reine Kontaktproben. Sie behalten ihre
    // einzelnen Stützphasen und werden nie in den Stand eingeblendet.
    if (gestuetzt && vorbild) vorbild.stelle(bilder);
    if (erlaubt && !/^40_10[bcd]$/.test(name)) bilder.forEach(halte);
    if (gestuetzt && vorbild) bilder.forEach(vorbild.stuetze);
    else if (gestuetzt) amTresen(b, bilder, tisch);
    const zeiten = bilder.map((_, i) => i / daten.hz);
    const spuren = daten.namen.map(k => {
      const l = b.get(k)!, e = l.eltern!, vater = b.get(e)!;
      const werte = new Float32Array(4 * bilder.length);
      bilder.forEach(({ d }, i) => {
        const q = vater.dreh.clone().invert();
        if (d[e]) q.multiply(d[e].clone().invert());
        q.multiply(d[k]).multiply(l.dreh).normalize().toArray(werte, 4 * i);
      });
      return new T.QuaternionKeyframeTrack(k + '.quaternion', zeiten, werte);
    });
    const becken = bilder.flatMap(r => minus(r.p, wurzel.ort).applyQuaternion(wurzel.dreh.clone().invert()).toArray());
    const werkzeug = /^62_/.test(name);
    const roh = new T.AnimationClip(name, zeiten.at(-1), [new T.VectorKeyframeTrack('pelvis.position', zeiten, becken),
      ...spuren, ...finger(bank, werkzeug)]);
    const clip = werkzeug ? roh : gestuetzt && vorbild ? vorbild.finger(roh) : gestuetzt ? flacheHaende(roh, b, bilder[0]!) : /^ArmsFolded/.test(name) ? aufgelegt(roh, bank, anlage) : leereHaende(roh);
    nahtkontakt.set(clip, naht);
    if (bilder.every(({ p }) => Math.hypot(p.x, p.z) < PLAN.platzradius)) amPlatz.add(clip);
    if (!erlaubt || name === '22_18') gesperrt.add(clip);
    return clip;
  });
}
