/** D1710 · Kragen in der Standlage (m, vorne −Z). Der Ausschnitt und damit
 * die Lage der Naht stammen vom gefallenen R8-Hemd. Vorgeformte Einlage
 * statt einer zweiten Stoffsimulation für die kurze, doppelte Bahn. */
import assert from 'node:assert/strict';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const v = () => new T.Vector3();
const stufe = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const steg = .030, radius = .004, halbeDicke = .00075;
const radial = p => v().set(p.x + .0145, 0, p.z - .012).normalize();

// Ansatzmarken im Vorderteil feiner als im Nacken. Richtungen in Grad
// von der Senkrechten abwärts zur Schulter. Setzung nach den Spalten
// zwischen Leinen und Loden am ruhenden Förster, links und rechts getrennt.
const marken = [
  [0, 34], [2, 41], [4, 48], [6, 48], [9, 54], [12, 56], [15, 66],
  [18, 66], [21, 60], [24, 58], [27, 38], [30, 21], [33, 11], [36, 12],
  [39, 20], [42, 33], [45, 50], [48, 60], [51, 62], [54, 70],
  [57, 78], [60, 72], [63, 55], [66, 47], [68, 45], [70, 41], [72, 42],
];

// D1735 · Kragen, der auf der Weste liegt (g150-wirt-ganz-01). Das Blatt fällt je Marke so steil wie möglich, ohne
// die Kleidung darunter zu berühren. Vorn weisen die Spitzen zur Seite statt nach vorn, Spitzen dort 80 mm.
const LAENGE = .080, ABSTAND = .0045;
const vorderanteil = k => 1 - stufe(3, 17, Math.min(k, 72 - k));
function blattrichtung(p, k, winkel) {
  const seite = v().set(k < 36 ? -1 : 1, 0, -.45).normalize();
  const flach = radial(p).lerp(seite, .88 * vorderanteil(k)).normalize(), a = T.MathUtils.degToRad(winkel);
  return flach.multiplyScalar(Math.sin(a)).setY(-Math.cos(a)).normalize();
}
function liegewinkel(P, bahnen, reihen) {
  const I = Object.entries(bahnen).filter(([n]) => /^weste-/.test(n) || /^hemd-(vorderteil|ruecken|passe)/.test(n)).flatMap(([, i]) => i);
  const baum = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(I)), strahl = new T.Ray();
  const frei = reihen.map(({ ab, k }) => {
    for (let w = 14; w < 100; w += 1.5) {
      strahl.set(ab, blattrichtung(ab, k, w));
      if (baum.raycastFirst(strahl, T.DoubleSide, 0, LAENGE + .01)) continue;
      const nah = [.25, .5, .75, 1].every(f => baum.closestPointToPoint(strahl.at(f * LAENGE, v())).distance > ABSTAND * (1 + 1.4 * vorderanteil(k)));
      if (nah) return w;
    }
    return 95;
  });
  // Erst der Höchstwert der Nachbarn, dann glätten: Der Stoff überbrückt, er knickt nicht an jeder Marke.
  const hoch = frei.map((_, i) => Math.max(...frei.slice(Math.max(0, i - 1), i + 2)));
  return hoch.map((_, i) => { const f = hoch.slice(Math.max(0, i - 1), i + 2); return f.reduce((a, b) => a + b) / f.length; });
}

function querschnitt(p, oben, k, winkel, liegt = false) {
  const senkrecht = oben.clone().sub(p).normalize();
  if (!k || k === 72) senkrecht.addScaledVector(radial(p), -.090).normalize();
  const aussen = radial(p).projectOnPlane(senkrecht).normalize();
  const an = p.clone().addScaledVector(senkrecht, steg);
  const reihe = [p];
  for (let j = 0; j <= 4; j++) {
    const a = Math.PI * j / 4;
    reihe.push(an.clone().addScaledVector(aussen, radius * (1 - Math.cos(a)))
      .addScaledVector(senkrecht, radius * Math.sin(a)));
  }
  const bruch = reihe.at(-1), spitze = 1 - stufe(0, 8, Math.min(k, 72 - k));
  if (liegt) {
    const lang = .066 + (LAENGE - .066) * spitze, richtung = blattrichtung(p, k, winkel);
    for (const f of [.15, .4, .7, 1]) reihe.push(bruch.clone().addScaledVector(richtung, f * lang));
    return reihe;
  }
  const zwischen = p.clone().addScaledVector(aussen, .008);
  reihe.push(bruch.clone().lerp(zwischen, .5).addScaledVector(aussen, .001), zwischen);
  // Die Breite wird am Stoff von der höchsten Linie des Umbruchs aus
  // abgetragen. Vorne bis 74 mm, im Nacken 66 mm gemäß Auftrag.
  const rest = .066 + .008 * spitze - Math.PI * radius / 2 -
    reihe[6].distanceTo(bruch) - reihe[6].distanceTo(zwischen);
  const a = T.MathUtils.degToRad(winkel);
  const richtung = radial(p).multiplyScalar(Math.sin(a)).setY(-Math.cos(a));
  if (k > 64) richtung.x -= .2 * stufe(64, 72, k);
  richtung.normalize();
  for (const f of [.5, 1]) reihe.push(zwischen.clone().addScaledVector(richtung, rest * f));
  return reihe;
}

// Die rechte Westenkante sitzt bei R9 bis in den Umbruch. Nur am
// Hals die Einlage nach außen rollen. Vor dem Umschlagen durchführen,
// damit Dicke und Stichlage der Lodenkante erhalten bleiben.
export function halsweite(P, bahnen) {
  for (const [name, feld] of Object.entries(bahnen)) {
    if (!name.startsWith('weste-')) continue;
    for (const i of new Set(feld)) {
      const p = P[i], d = Math.hypot(p.x - .055, p.y - 1.510, p.z + .022);
      const links = Math.hypot(p.x + .102, p.y - 1.520, p.z - .035);
      p.x += .004 * (1 - stufe(.019, .040, d)) * (1 - stufe(.061, .074, p.x))
        - .003 * (1 - stufe(.009, .028, links)) * stufe(-.115, -.103, p.x);
    }
  }
}

// Den Saum der Einlage an der Hemdfläche mitführen. Im Nacken
// dreht sich der Steg mit dem Hals, über dem Schlüsselbein nimmt
// die Schulter das Leinen mit. Einlagenmitte für beide Stoffseiten.
function bindung(P, bahnen, G) {
  const netz = new MeshBVH(new T.BufferGeometry().setFromPoints(P).setIndex(
    ['hemd-passe', 'hemd-vorderteil-p', 'hemd-vorderteil-m'].flatMap(n => bahnen[n])));
  return (p, j) => {
    const w = stufe(1.43, 1.545, p.y);
    const anteil = (.60 - .10 * stufe(.065, .095, -p.x)) * stufe(6, 9, j);
    const g = new Map([['neck_01', w * (1 - anteil)], ['spine_03', (1 - w) * (1 - anteil)]]);
    if (anteil) {
      const h = netz.closestPointToPoint(p);
      const ecken = Array.from(netz.geometry.index.array.slice(3 * h.faceIndex, 3 * h.faceIndex + 3));
      const bary = new T.Triangle(...ecken.map(i => P[i])).getBarycoord(h.point, v()).toArray();
      ecken.forEach((i, k) => {
        for (const [b, f] of G[i]) g.set(b, (g.get(b) ?? 0) + f * anteil * bary[k]);
      });
    }
    const a = [...g].filter(([, f]) => f > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const summe = a.reduce((s, [, f]) => s + f, 0);
    const neu = a.map(([b, f]) => [b, Math.round(65535 * f / summe) / 65535]);
    neu[0][1] += 1 - neu.reduce((s, [, f]) => s + f, 0);
    return neu;
  };
}

export function kragen(P, bahnen, wert, punkt, G, liegt = false) {
  const gewichte = bindung(P, bahnen, G);
  const ids = name => [...new Set(bahnen[name])];
  const uv = i => wert('TEXCOORD_1', i);
  const alt = ids('hemd-steg');
  const unten = alt.filter(i => uv(i)[1] === 1).sort((a, b) => uv(a)[0] - uv(b)[0]);
  assert.equal(unten.length, 73, 'Halsausschnitt R8 erwartet');
  const lage = winkel => marken.map(([k, fest], n) => {
    const i = unten[k];
    const oben = alt.filter(j => uv(j)[0] === uv(i)[0]).reduce((a, b) => uv(a)[1] < uv(b)[1] ? a : b);
    return querschnitt(P[i], P[oben], k, winkel?.[n] ?? fest, liegt);
  });
  let reihen = lage();
  if (liegt) reihen = lage(liegewinkel(P, bahnen, reihen.map((r, n) => ({ ab: r[5], k: marken[n][0] }))));
  const bahnenSteg = [], aussen = [], innen = [], saume = [];
  const breite = reihen[0].length - 1, ende = reihen.length - 1;
  const abstand = reihe => {
    const s = [0];
    for (let i = 1; i < reihe.length; i++) s.push(s.at(-1) + reihe[i].distanceTo(reihe[i - 1]));
    return s;
  };
  const lauf = abstand(reihen.map(r => r.at(-1)));
  // Das Maß zur Naht liegt in der jeweiligen Stoffbahn. Abstand zum
  // freien Rand statt der entlang des schrägen Fadenlaufs gemessenen Länge.
  const zuRand = kante => {
    const kanten = kante.slice(1).map((p, i) => new T.Line3(kante[i], p));
    return p => Math.min(...kanten.map(k => p.distanceTo(k.closestPointToPoint(p, true, v()))));
  };
  const links = zuRand(reihen[0]), rechts = zuRand(reihen.at(-1)), saum = zuRand(reihen.map(r => r.at(-1)));
  const ecken = new Map();
  const bahn = reihen.map((reihe, i) => {
    const weg = abstand(reihe);
    return reihe.map((mitte, j) => {
      const quer = reihen[Math.min(i + 1, ende)][j].clone().sub(reihen[Math.max(i - 1, 0)][j]);
      const hoch = reihe[Math.min(j + 1, breite)].clone().sub(reihe[Math.max(j - 1, 0)]);
      const normal = v().crossVectors(hoch, quer).normalize();
      if (j >= 1 && j <= 5) normal.copy(mitte).sub(reihe[1].clone().lerp(reihe[5], .5)).normalize();
      const faden = [lauf[i], 1 - (weg.at(-1) - weg[j])];
      const naht = [.51, .01 + Math.min(links(mitte), rechts(mitte)), .01 + saum(mitte)];
      const g = gewichte(mitte, j);
      const seite = s => {
        const ort = mitte.clone().addScaledVector(normal, s * halbeDicke);
        const quelle = unten[marken[i][0]];
        const id = punkt(quelle, ort, normal.clone().multiplyScalar(s), naht, faden, g);
        ecken.set(id, { quelle, ort, faden, g });
        return id;
      };
      return [seite(1), seite(-1)];
    });
  });
  const quad = (liste, a, b, c, d) => liste.push(a, b, c, a, c, d);
  // An der Stoffstärke eigene Normalen. Zwischen Innen- und Außenseite
  // würde die lineare Interpolation der Gegenrichtungen durch Null gehen.
  function kante(a, b, c, d) {
    const e = [a, b, c, d].map(i => ecken.get(i));
    const n = new T.Triangle(e[0].ort, e[1].ort, e[2].ort).getNormal(v());
    const rand = e.map(({ quelle, ort, faden, g }) => punkt(quelle, ort, n, [.51, .01, .16], faden, g));
    quad(saume, ...rand);
  }
  for (let i = 0; i <= ende; i++) for (let j = 0; j <= breite; j++) {
    const [a, b] = bahn[i][j];
    if (i && j) {
      const [c, d] = bahn[i - 1][j - 1], [e, f] = bahn[i][j - 1], [g, h] = bahn[i - 1][j];
      quad(j === 1 ? bahnenSteg : aussen, c, g, a, e);
      quad(innen, d, f, b, h);
    }
    if (i && j === breite) kante(bahn[i - 1][j][1], b, a, bahn[i - 1][j][0]);
    if (j && i === ende) kante(bahn[i][j - 1][0], a, b, bahn[i][j - 1][1]);
    if (j && i === 0) kante(bahn[i][j - 1][1], b, a, bahn[i][j - 1][0]);
  }
  bahnen['hemd-kragen'] = aussen;
  bahnen['hemd-steg'] = bahnenSteg;
  bahnen['hemd-kragen-futter'] = innen;
  bahnen['hemd-kragen-kante'] = saume;

  // Die unterste Scheibe steckt im Übertritt 12 mm über der Schnalle.
  // Der eingesteckte Hemdzipfel braucht unter dem Gürtel keinen Verschluss.
  bahnen['hemd-besatz-knoepfe'] = bahnen['hemd-besatz-knoepfe'].filter(i => P[i].y > 1.10);
  bahnen['hemd-leistenansatz'] = uebertritt(P, unten, punkt, gewichte);
  return halsknopf(P, bahnen['hemd-besatz-knoepfe'], reihen, gewichte);
}

// Der offene Knopf sitzt auf dem Steg. Der alte Ort läge hinter der
// neuen Einlage. Knopf und Ösen starr zusammen auf die Außenlage setzen.
function halsknopf(P, knoepfe, reihen, gewichte) {
  const ids = [...new Set(knoepfe)].filter(i => P[i].y > 1.46);
  const a = reihen.at(-1), b = reihen.at(-2);
  const n = new T.Triangle(a[0], a[1], b[0]).getNormal(v());
  if (n.z > 0) n.negate();
  const tiefster = Math.min(...ids.map(i => P[i].clone().sub(a[0]).dot(n)));
  const versatz = n.multiplyScalar(halbeDicke + .002 - tiefster);
  const mitte = v();
  for (const i of ids) mitte.add(P[i].add(versatz));
  const g = gewichte(mitte.divideScalar(ids.length), 0);
  return new Map(ids.map(i => [i, g]));
}

// Die alte Leiste endet unter dem V und die ausgeschnittene Haut
// endet darüber. Die rechte Seite bis zur Stegnaht einschlagen.
// Unterer Rand und Knickmarken aus dem R8-Übertritt (m), 1 mm Auflage.
function uebertritt(P, unten, punkt, gewichte) {
  const an = P[unten.at(-1)];
  const ende = P[unten.at(-3)];
  const streifen = [
    [v().set(-.023, 1.427, -.098), v().set(.001, 1.431, -.097)],
    [v().set(-.017, 1.438, -.094), v().set(.006, 1.442, -.092)],
    [v().set(-.009, 1.446, -.087), v().set(.012, 1.450, -.081)],
    [v().set(.001, 1.454, -.077), v().set(.017, 1.458, -.070)],
    [an, ende],
  ];
  const feld = [];
  let davor;
  for (const [k, [links, rechts]] of streifen.entries()) {
    const hoch = streifen[Math.min(k + 1, streifen.length - 1)][0].clone().sub(streifen[Math.max(0, k - 1)][0]);
    const n = hoch.cross(rechts.clone().sub(links)).normalize();
    const [a, b] = [links, rechts].map((p, j) => punkt(unten.at(-1), p, n,
      [.51, .01, .16], [j * links.distanceTo(rechts), 1 - (p.y - 1.427)], gewichte(p, 0)));
    if (k) feld.push(davor[0], a, b, davor[0], b, davor[1]);
    davor = [a, b];
  }
  return feld;
}
