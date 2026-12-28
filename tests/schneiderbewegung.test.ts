/** D1690 · node --import tsx tests/schneiderbewegung.test.ts
 * Künstliche Stoffstücke am echten Försterskelett, zusätzlich die Ausgabe von einkleiden.mjs, sobald sie vorliegt. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { haltungFuer, menschlicheMasse } from '../src/spieler/koerpermass.js';
import { bewohnerClips } from '../src/spieler/bewohnerclips.js';
import { seitenprobe } from './schneiderseite.js';
import { drehtMit } from '../src/spieler/unterarm.js';
import { schneiderShader } from '../src/spieler/schneiderstoff.js';

const datei = (process.env.SCHNEIDER_ORDNER ?? 'public/figuren/held') + '/m-foerster-schneider.glb';
const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
lader.register(parser => {
  parser.loadTextureImage = async () => new T.Texture();
  return { name: 'Schnittprobe' };
});
const lade = (pfad: string) => lader.parseAsync(Uint8Array.from(readFileSync(pfad)).buffer, '');
const { animations } = await lade('public/figuren/held/held-clips.glb');

// Auftrag D1690. Alle Positionen in Metern, relative Längenzunahme gegenüber dem angezogenen Stand.
const HAUT = .003, ZUG = .60;
const teile = ['hemd', 'weste', 'hose', 'stiefel'] as const;
type Bereiche = Record<typeof teile[number], [number, number]>;
type Bahnen = Record<string, [number, number]>;
type Punkte = T.Vector3[];

function netzeVon(figur: T.Object3D) {
  const netze: T.SkinnedMesh[] = [];
  figur.traverse(o => { if (o instanceof T.SkinnedMesh) netze.push(o); });
  return netze;
}

function budget(pfad: string, netze: T.SkinnedMesh[], grenze: number) {
  const bytes = statSync(pfad).size;
  const anzahl = (netz: T.SkinnedMesh) => netz.geometry.index!.count / 3;
  const schatten = netze.filter(n => n.name === 'Schattenhuelle');
  assert.equal(schatten.length, 1, pfad + ' braucht eine Schattenhülle');
  const huelle = anzahl(schatten[0]);
  const sichtbar = netze.reduce((summe, n) => summe + anzahl(n), 0) - huelle;
  console.log(`${pfad} · ${bytes} B · ${sichtbar} Dreiecke sichtbar, ${huelle} Schatten`);
  assert(bytes <= 4_640_000, pfad + ' über 4.640 KB');
  assert(huelle > 0 && huelle <= 4000, pfad + ' Schattenhülle');
  assert(sichtbar > 0 && sichtbar <= grenze, pfad + ' Dreieckszahl');
}

function gewichtsfehler(netz: T.SkinnedMesh) {
  const w = netz.geometry.getAttribute('skinWeight'), j = netz.geometry.getAttribute('skinIndex');
  let max = 0;
  assert.equal(w.count, netz.geometry.getAttribute('position').count);
  for (let i = 0; i < w.count; i++) {
    let summe = 0;
    for (let k = 0; k < 4; k++) {
      const anteil = w.getComponent(i, k);
      assert(anteil >= 0 && anteil <= 1 && netz.skeleton.bones[j.getComponent(i, k)], 'Ungültiges Hautgewicht oder Gelenk');
      summe += anteil;
    }
    max = Math.max(max, Math.abs(summe - 1));
  }
  return max;
}

// GLTFLoader normalisiert schon beim Laden. Deshalb die Summen auch vor dieser Reparatur prüfen.
async function roherFehler() {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const modell = (await io.read(datei)).getRoot();
  const kleid = modell.listMeshes().flatMap(m => m.listPrimitives()).find(p => p.getMaterial()?.getName() === 'Schneider');
  const w = kleid?.getAttribute('WEIGHTS_0');
  assert(w && w.getCount() > 0);
  const werte: number[] = [];
  let max = 0;
  for (let i = 0; i < w.getCount(); i++) {
    w.getElement(i, werte);
    assert(werte.every(x => x >= 0 && x <= 1));
    max = Math.max(max, Math.abs(werte.reduce((s, x) => s + x, 0) - 1));
  }
  return max;
}

function welt(netz: T.SkinnedMesh): Punkte {
  return Array.from({ length: netz.geometry.getAttribute('position').count }, (_, i) =>
    netz.getVertexPosition(i, new T.Vector3()).applyMatrix4(netz.matrixWorld));
}

/** Größte Hauptstreckung. Das Maximum von |Fu| / |u| über ALLE Richtungen der Dreiecksfläche.
 * F hat in der orthonormalen Basis entlang AB und quer dazu die Spalten x, y.
 * Der größte Eigenwert von FᵀF erfasst auch Scherung zwischen den drei Kantenrichtungen. */
function zug(stand: Punkte, lage: Punkte, index: number[]) {
  const u = new T.Vector3(), v = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3();
  let max = 0, dreieck = -1, darueber = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    u.subVectors(stand[b], stand[a]);
    v.subVectors(stand[c], stand[a]);
    const breite = u.length(), fuss = v.dot(u.normalize()), hoehe = v.addScaledVector(u, -fuss).length();
    assert(breite > 0 && hoehe > 0, 'Entartetes Standdreieck ' + i / 3);
    x.subVectors(lage[b], lage[a]).divideScalar(breite);
    y.subVectors(lage[c], lage[a]).addScaledVector(x, -fuss).divideScalar(hoehe);
    const p = x.lengthSq(), q = y.lengthSq();
    const dehnung = Math.sqrt((p + q + Math.hypot(p - q, 2 * x.dot(y))) / 2) - 1;
    assert(Number.isFinite(dehnung));
    if (dehnung > ZUG) darueber++;
    if (dehnung > max) { max = dehnung; dreieck = i / 3; }
  }
  return { max, dreieck, darueber };
}

function baum(punkte: Punkte, index: number[]) {
  const g = new T.BufferGeometry().setFromPoints(punkte);
  g.setIndex([...index]); // MeshBVH darf seine Dreiecke umsortieren.
  return new MeshBVH(g);
}

function schnitte(hemd: MeshBVH, weste: MeshBVH) {
  let paare = 0;
  hemd.bvhcast(weste, new T.Matrix4(), {
    intersectsTriangles(a, b) { if (a.intersectsTriangle(b)) paare++; return false; },
  });
  return paare;
}

const mm = (x: number) => (1000 * x).toFixed(2);
const ortMm = (p: T.Vector3) => p.toArray().map(mm).join('/') + ' mm';

// Alle Ecken und Flächenschwerpunkte gegen das nächste Dreieck der Unterlage.
// Die Auswahl stammt aus dem Stand, damit sich die Probe in der Hocke mitbewegt.
function luft(lage: Punkte, index: number[], ziel: MeshBVH, gilt = (_p: T.Vector3) => true, stand = lage) {
  const ort = new T.Vector3(), ursprung = new T.Vector3(), mitte = new T.Vector3(), m0 = new T.Vector3();
  let min = Infinity, max = -Infinity;
  const pruefe = (p: T.Vector3, p0: T.Vector3) => {
    const h = ziel.closestPointToPoint(p);
    assert(h, 'Unterlage fehlt');
    min = Math.min(min, h.distance);
    if (h.distance > max) { max = h.distance; ort.copy(p); ursprung.copy(p0); }
  };
  for (const i of new Set(index)) if (gilt(stand[i])) pruefe(lage[i], stand[i]);
  for (let i = 0; i < index.length; i += 3) {
    const zentrum = (p: Punkte) => mitte.copy(p[index[i]]).add(p[index[i + 1]]).add(p[index[i + 2]]).divideScalar(3);
    if (gilt(m0.copy(zentrum(stand)))) pruefe(zentrum(lage), m0);
  }
  assert(Number.isFinite(max), 'Keine Abstandsproben');
  return { min, max, ort, ursprung };
}

// Die bloße Differenz der Höhen übersieht einen zu engen Umschlag. Im
// Überlappungsbereich zählt der Abschnitt, wo der Stiefel vor der Hose liegt.
// 32 radiale Blickrichtungen, Höhenraster 1 mm (Setzungen). Je Fuß getrennt,
// damit das andere Hosenbein einen freiliegenden Schaft nicht verdeckt.
function schaft(schuhe: Punkte, sohlen: number[], hose: Punkte, beine: number[], saum: number[], seite: number) {
  const aufSeite = (p: Punkte, i: number[]) => i.filter(k => seite * p[k].x > 0);
  const leder = aufSeite(schuhe, sohlen), rand = aufSeite(hose, saum);
  assert(leder.length && rand.length && leder.length % 3 === 0, 'Schaft oder Umschlag fehlt');
  const stiefel = baum(schuhe, leder);
  const bein: number[] = [];
  for (let i = 0; i < beine.length; i += 3) {
    const f = beine.slice(i, i + 3);
    if (f.every(k => seite * hose[k].x > 0)) bein.push(...f);
  }
  const tuch = baum(hose, bein);
  const oben = Math.max(...leder.map(k => schuhe[k].y));
  const mitte = new T.Box3().setFromPoints(leder.map(k => schuhe[k]).filter(p => p.y > oben - .015)).getCenter(new T.Vector3());
  const unten = Math.min(...rand.map(k => hose[k].y));
  const strahl = new T.Ray();
  let frei = Math.max(0, unten - oben);
  for (let i = 0; i < 32; i++) {
    const winkel = i * Math.PI / 16;
    strahl.direction.set(Math.sin(winkel), 0, Math.cos(winkel));
    strahl.origin.copy(mitte).addScaledVector(strahl.direction, -.3);
    let millimeter = 0;
    for (let y = oben - .0005; y > unten; y -= .001) {
      strahl.origin.y = y;
      const schuh = stiefel.raycastFirst(strahl, T.DoubleSide);
      if (schuh && !tuch.raycastFirst(strahl, T.DoubleSide, 0, schuh.distance)) millimeter++;
    }
    frei = Math.max(frei, millimeter / 1000);
  }
  return { frei, ueberdeckung: oben - unten };
}

// Die umgelegte Spitze kann in Richtung Hals zeigen. Daher die orientierte
// Fläche der ganzen Bahn am Hals prüfen und lokal den gegensinnigen Umlauf
// jeder geteilten Kante, unabhängig vom Faltwinkel.
function umschlag(stand: Punkte, index: number[], hals: T.Vector3) {
  const n = new T.Vector3(), radial = new T.Vector3(), v = new T.Vector3();
  const kanten = new Set<string>();
  let orientierung = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = stand[index[i]], b = stand[index[i + 1]], c = stand[index[i + 2]];
    radial.copy(a).add(b).add(c).divideScalar(3).sub(hals).setY(0).normalize();
    orientierung += n.subVectors(b, a).cross(v.subVectors(c, a)).dot(radial);
    for (let j = 0; j < 3; j++) {
      const kante = index[i + j] + '/' + index[i + (j + 1) % 3];
      if (kanten.has(kante)) return false;
      kanten.add(kante);
    }
  }
  return orientierung > 0;
}

// R5 · Beide Spitzen müssen aus der Front vor dem Hemd liegen. Ein
// korrekt orientierter Umschlag allein kann im Hemd verschwinden.
// Sichtprobe an Flächenschwerpunkten unterhalb der vorderen Stegkante.
function spitzen(p: Punkte, kragen: number[], ziel: MeshBVH, seite: number, hoehe: number) {
  const strahl = new T.Ray(new T.Vector3(), new T.Vector3(0, 0, 1));
  let frei = 0, gesamt = 0;
  for (let i = 0; i < kragen.length; i += 3) {
    const t = new T.Triangle(p[kragen[i]], p[kragen[i + 1]], p[kragen[i + 2]]);
    const m = t.getMidpoint(strahl.origin);
    if (m.x * seite <= 0 || m.y >= hoehe) continue;
    const flaeche = t.getArea();
    gesamt += flaeche;
    m.z -= 1;
    if (!ziel.raycastFirst(strahl, T.DoubleSide, 0, 1 - 1e-5)) frei += flaeche;
  }
  return { frei, gesamt };
}

// Geometrische Sichtprobe statt Bildaussage. Bei einem offenen Armloch
// darf die Innenseite sichtbar sein, sie braucht dort eigenes Stofflicht.
function rueckseiten(lage: Punkte, stoff: number[], bahnen: Bahnen, haut: MeshBVH) {
  // indirect lässt die GLB-Reihenfolge der Bahnen unangetastet.
  const optionen = { indirect: true, maxLeafTris: 10 };
  const kleid = new MeshBVH(new T.BufferGeometry().setFromPoints(lage).setIndex(stoff), optionen);
  assert.deepEqual(Array.from(kleid.geometry.index!.array), stoff);
  const n = new T.Vector3(), m = new T.Vector3(), strahl = new T.Ray();
  const blicke = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4).flatMap(a =>
    [0, .55].map(b => new T.Vector3(Math.sin(a), b, Math.cos(a)).normalize()));
  const sichtbar = new Set<number>();
  for (const [teil, [start, l]] of Object.entries(bahnen)) {
    if (!/^(weste-(ruecken|vorderteil|stehkragen)|hemd-(steg|kragen|vorderteil|passe|aermel))/.test(teil)) continue;
    for (let i = start; i < start + l; i += 3) {
      const a = lage[stoff[i]], b = lage[stoff[i + 1]], c = lage[stoff[i + 2]];
      T.Triangle.getNormal(a, b, c, n);
      m.copy(a).add(b).add(c).divideScalar(3);
      for (const d of blicke) {
        if (d.dot(n) >= 0) continue;
        strahl.origin.copy(m).addScaledVector(d, 3);
        strahl.direction.copy(d).negate();
        const h = kleid.raycastFirst(strahl, T.DoubleSide);
        if (h?.faceIndex === i / 3 && !haut.raycastFirst(strahl, T.DoubleSide, 0, h.distance)) {
          sichtbar.add(i);
          break;
        }
      }
    }
  }
  return sichtbar;
}

function innenstoff(mat: T.Material | T.Material[]) {
  if (!(mat instanceof T.MeshStandardMaterial) || mat.side !== T.DoubleSide || !mat.vertexColors || !mat.map || !mat.emissiveMap) return false;
  schneiderShader(mat);
  const sh = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0];
  mat.onBeforeCompile(sh, {} as T.WebGLRenderer);
  return sh.fragmentShader.includes('!gl_FrontFacing') && sh.fragmentShader.includes('diffuseColor.rgb = vColor.rgb;');
}

function mitFutter(farbe: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) {
  // Weiße Multiplikatoren gehören zum Besatz, Schwarz ist kein Innenstoff.
  const v = new T.Vector3().fromBufferAttribute(farbe, i);
  return v.x < .99 && Math.min(...v.toArray()) > 0 && Math.max(...v.toArray()) < 1;
}

// R9 am gepackten Netz. Meshopt darf die drei Indizes eines
// Dreiecks zyklisch verschieben. Die Nahtordnung liefert deshalb UV1.
function pruefeAusputz(kleid: T.SkinnedMesh, p: Punkte, bahn: (name: string) => number[]) {
  const uv = kleid.geometry.getAttribute('uv1'), farbe = kleid.geometry.getAttribute('color');
  const pruefeKennung = (name: string, rot: number) => {
    const ids = bahn(name);
    assert(ids.length && ids.every(i => Math.abs(farbe.getX(i) - rot) < .001), name + ' Stoffkennung');
    return ids;
  };
  for (const name of ['hemd-kragen', 'hemd-steg', 'hemd-besatz-uebertritt-und-manschettenkanten']) {
    pruefeKennung(name, .51);
  }
  const saum = pruefeKennung('weste-umschlag', .12);
  let kreise = 0;
  assert.equal(saum.length % 12, 0);
  for (let k = 0; k < saum.length; k += 12) {
    const ids = [...new Set(saum.slice(k, k + 12))];
    assert.equal(ids.length, 6);
    const von = Math.min(...ids.map(i => uv.getX(i)));
    if (von === 0) kreise++;
    for (const i of ids.filter(i => uv.getY(i) === 1)) {
      const quer = ids.filter(j => uv.getX(j) === uv.getX(i)).sort((a,b) => uv.getY(a) - uv.getY(b));
      assert.equal(quer.length, 3);
      const breite = p[i].distanceTo(p[quer[0]]), dicke = p[i].distanceTo(p[quer[2]]);
      assert(breite >= .009 && breite <= .012 && dicke >= .004 && dicke <= .005, 'Lodenkante ' + k);
    }
  }
  assert.equal(kreise, 3, 'Armlöcher und Außenkante');
  for (const s of ['p', 'm']) {
    pruefeKennung('hemd-aermel-' + s, .52);
    // Umkreis der Saumpunkte am Tiefpunkt und zwei Randkanten
    // beiderseits. Damit misst die Probe den Bogen im Raum.
    const idx = bahn('weste-vorderteil-' + s), frei = new Set<string>();
    for (let j = 0; j < idx.length; j += 3) for (let k = 0; k < 3; k++) {
      const a = idx[j + k], b = idx[j + (k + 1) % 3];
      if (!frei.delete(b + '/' + a)) frei.add(a + '/' + b);
    }
    const vor = new Map<number, number>(), nach = new Map<number, number>();
    for (const paar of frei) {
      const [a, b] = paar.split('/').map(Number);
      vor.set(b, a);
      nach.set(a, b);
    }
    const i = [...vor.keys()].reduce((a,b) => p[a].y < p[b].y ? a : b);
    const a = p[vor.get(vor.get(i)!)!], b = p[nach.get(nach.get(i)!)!];
    const radius = a.distanceTo(b) * a.distanceTo(p[i]) * b.distanceTo(p[i]) / (4 * new T.Triangle(a, p[i], b).getArea());
    console.log('Westenradius', s, mm(radius), 'mm');
    assert(radius >= .025 && radius <= .030);
  }
  for (const name of ['weste-besatz-brustflicken', 'hose-besatz-knieflicken-links', 'hose-besatz-knieflicken-rechts']) {
    const tuch = pruefeKennung(name, .14), garn = pruefeKennung(name + '-zwirn', .16);
    const grund = baum(p, bahn(name.split('-')[0] + '-vorderteil-' + (name.endsWith('rechts') ? 'm' : 'p')));
    // Die Seitenwände laufen bis auf den Träger. Die Decklage
    // muss über 1 mm stehen und darf nirgends über 2 mm reichen.
    const d = [...new Set(tuch)].map(i => grund.closestPointToPoint(p[i])!.distance);
    assert(Math.max(...d) <= .002 && d.filter(x => x >= .001).length > d.length / 2, name + ' Auflage');
    assert.equal(garn.length % 6, 0);
    for (let k = 0; k < garn.length; k += 6) {
      const ids = [...new Set(garn.slice(k, k + 6))];
      assert.equal(ids.length, 4);
      const l = Math.max(...ids.flatMap(i => ids.map(j => p[i].distanceTo(p[j]))));
      assert(l >= .008 && l <= .010, name + ' Stichlänge');
    }
    console.log(name, garn.length / 6, 'Stiche, Höhe bis', mm(Math.max(...d)), 'mm');
  }
}

function passprobe(kleid: T.SkinnedMesh, stoff: number[], stand: Punkte, lage: Punkte, haut: MeshBVH,
                    name: string, befunde: string[], sichtbar: boolean) {
  const bahnen: Bahnen = kleid.userData.bahnen;
  const bahn = (...namen: string[]) => namen.flatMap(n => {
    const [ab, l] = bahnen[n];
    assert(l > 0 && ab + l <= stoff.length, 'Ungültige Bahn ' + n);
    return stoff.slice(ab, ab + l);
  });
  const oben = Math.max(...bahn('hose-besatz-lederguertel').map(i => stand[i].y));
  const leinen = baum(lage, bahn('hemd-ruecken', 'hemd-passe', 'hemd-vorderteil-p', 'hemd-vorderteil-m',
    'hemd-aermel-m', 'hemd-aermel-p'));
  const r = luft(lage, bahn('weste-ruecken-m', 'weste-ruecken-p'), leinen, p => p.y > oben, stand);
  const k = luft(lage, bahn('hemd-steg'), haut, undefined, stand);
  const fehler = (text: string, mass: typeof r) => befunde.push(name + ' ' + text + ' ' + mm(mass.max) +
    ' mm bei ' + ortMm(mass.ort) + ' (Stand ' + ortMm(mass.ursprung) + ')');
  if (r.max > .03) fehler('Westenrücken', r);
  if (k.max > .015) fehler('Kragenluft', k);
  let bericht = 'Westenrücken ' + mm(r.min) + '–' + mm(r.max) + ' mm · Kragenluft ' + mm(k.min) + '–' + mm(k.max) + ' mm';
  if (sichtbar) {
    const innen = rueckseiten(lage, stoff, bahnen, haut), aktiv = innenstoff(kleid.material);
    const farbe = kleid.geometry.getAttribute('color');
    let offen = 0;
    for (const i of innen) {
      if (!aktiv || !farbe || stoff.slice(i, i + 3).some(j => !mitFutter(farbe, j))) offen++;
    }
    bericht += ' · Rückseiten ' + innen.size + ' davon ohne Innenstoff ' + offen;
    if (offen) befunde.push(name + ' ' + offen + ' Rückseiten ohne Innenstoff');
  }
  return bericht;
}

/** Abstand des Stoffes unter der erhaltenen Haut, positiv nach innen. Keine künstliche Haut
 * über den offenen Abschnitten an Hals und Händen ergänzen. Deshalb muss das Lot wirklich
 * die nächste Hautfläche treffen. Proben an allen Ecken und Schwerpunkten, in Berührungsnähe
 * zusätzlich ein Dreiecksgitter mit höchstens 2 mm Schritt (Setzung). Zwischen den Proben
 * und bei Lotfuß jenseits eines Schnittrands ist das keine geschlossene Volumenprüfung. */
function hauttiefe(haut: MeshBVH, stoff: Punkte, index: number[], mitRandtest = false) {
  const g = haut.geometry, p = g.getAttribute('position'), ix = g.index!;
  const t = new T.Triangle(), n = new T.Vector3(), delta = new T.Vector3();
  const treffer = { point: new T.Vector3(), faceIndex: 0, distance: 0 };
  let max = 0, roh = 0;
  const ort = new T.Vector3();
  // Ein Lot auf die Rückseite z.B. der Ohrmuschel oder durch die offene
  // Halsunterseite beweist noch keine Durchdringung. Bei den ausgeschnittenen
  // Spielnetzen prüfen wir zusätzlich, ob die gezeichnete Haut den Punkt
  // umschließt. Raumwinkel nach van Oosterom/Strackee, durch 4π geteilt.
  // Keine künstlichen Deckelflächen. Das bisherige Lot bleibt im Bericht.
  function umschlossen(v: T.Vector3) {
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), kreuz = new T.Vector3();
    let summe = 0;
    for (let i = 0; i < ix.count; i += 3) {
      a.fromBufferAttribute(p, ix.getX(i)).sub(v).normalize();
      b.fromBufferAttribute(p, ix.getX(i + 1)).sub(v).normalize();
      c.fromBufferAttribute(p, ix.getX(i + 2)).sub(v).normalize();
      summe += Math.atan2(a.dot(kreuz.crossVectors(b, c)), 1 + a.dot(b) + b.dot(c) + c.dot(a));
    }
    return summe > Math.PI;
  }
  const pruefe = (v: T.Vector3) => {
    const h = haut.closestPointToPoint(v, treffer);
    assert(h, 'Haut fehlt');
    if (h.distance > max) {
      const i = h.faceIndex * 3;
      t.a.fromBufferAttribute(p, ix.getX(i));
      t.b.fromBufferAttribute(p, ix.getX(i + 1));
      t.c.fromBufferAttribute(p, ix.getX(i + 2));
      const innen = delta.subVectors(h.point, v).dot(t.getNormal(n));
      if (innen > max && h.distance - innen < 1e-9) {
        roh = Math.max(roh, innen);
        if (!mitRandtest || umschlossen(v)) { max = innen; ort.copy(v); }
      }
    }
    return h.distance;
  };
  for (const i of new Set(index)) pruefe(stoff[i]);
  const m = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const a = stoff[index[i]], b = stoff[index[i + 1]], c = stoff[index[i + 2]];
    m.copy(a).add(b).add(c).divideScalar(3);
    if (pruefe(m) > HAUT + Math.max(m.distanceTo(a), m.distanceTo(b), m.distanceTo(c))) continue;
    u.subVectors(b, a);
    v.subVectors(c, a);
    const reihen = Math.ceil(Math.max(u.length(), v.length(), b.distanceTo(c)) / .002);
    for (let j = 0; j <= reihen; j++) for (let k = 0; k <= reihen - j; k++) {
      if (j === reihen || k === reihen || j + k === 0) continue;
      pruefe(m.copy(a).addScaledVector(u, j / reihen).addScaledVector(v, k / reihen));
    }
  }
  return { max, roh, ort };
}

// Gegenproben. Bei dieser Scherung wachsen die drei Kanten um höchstens 41,5 %,
// die Hauptstreckung liegt aber bei (1 + √5) / 2. Die schneidende Fläche trifft keine Ecke.
{
  const flaeche = (z: number) => [new T.Vector3(0, 0, z), new T.Vector3(.01, 0, z), new T.Vector3(0, .01, z)];
  const basis = flaeche(0), index = [0, 1, 2], schief = flaeche(0);
  schief[2].x = .01;
  assert(Math.abs(zug(basis, schief, index).max - (Math.sqrt(5) - 1) / 2) < 1e-9);
  assert(zug(basis, schief, index).max > ZUG);
  const haut = baum(basis, index);
  assert(luft(flaeche(.016), index, haut).max > .015, 'Kragenluft über 15 mm');
  assert(luft(flaeche(.031), index, haut).max > .03, 'Rücken über 30 mm');
  assert.equal(spitzen(flaeche(.016), index, haut, 1, .01).frei, 0);
  assert(spitzen(flaeche(-.016), index, haut, 1, .01).frei > 0);
  assert(umschlag(flaeche(.016), index, new T.Vector3()));
  assert(!umschlag(flaeche(.016), [0, 2, 1], new T.Vector3()));
  const falte = [...flaeche(.016), new T.Vector3(.002, .0085, .012)];
  assert(umschlag(falte, [0, 1, 2, 2, 1, 3], new T.Vector3()));
  assert(!umschlag(falte, [0, 1, 2, 1, 2, 3], new T.Vector3()));
  const hinterseite = { 'hemd-steg': [0, 3] } satisfies Bahnen;
  assert.equal(rueckseiten(flaeche(-.016), index, hinterseite, haut).size, 1);
  const farben = new T.Float32BufferAttribute([1, 1, 1, 0, 0, 0, .016, .02, .012], 3);
  assert.deepEqual([0, 1, 2].map(i => mitFutter(farben, i)), [false, false, true]);
  const schacht = (radius: number, saum: number, rand: number) => {
    const g = new T.CylinderGeometry(radius, radius, rand - saum, 32, 1, true).translate(.1, (saum + rand) / 2, 0);
    return { p: Array.from({ length: g.attributes.position.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(g.attributes.position, i)), i: Array.from(g.index!.array) };
  };
  const rohr = schacht(.05, -.15, .15), mitte = new T.Vector3(.1, 0, 0), achse = new T.Vector3(0, 1, 0);
  assert(umfang(rohr.p, rohr.i, mitte, achse) > .99);
  assert(umfang(rohr.p, rohr.i, new T.Vector3(.16, 0, 0), achse) < .01);
  const flach = rohr.p.map(p => p.clone().setZ(.5 * p.z));
  const kreis = flaecheAmGelenk(baum(rohr.p, rohr.i), mitte, achse);
  assert(Math.abs(kreis / (Math.PI * .05 ** 2) - 1) < .01);
  assert(flaecheAmGelenk(baum(flach, rohr.i), mitte, achse) / kreis < .55);
  const schuh = schacht(.05, 0, .2);
  function frei(radius: number, saum: number) {
    const h = schacht(radius, saum, .4);
    return schaft(schuh.p, schuh.i, h.p, h.i, h.i, 1).frei;
  }
  assert.equal(frei(.06, .16), 0);
  assert(frei(.04, .16) > .03, 'Zu enger Umschlag');
  assert(frei(.06, .24) > .03, 'Zu kurze Hose');
  assert.equal(hauttiefe(haut, flaeche(.004), index).max, 0);
  assert(hauttiefe(haut, flaeche(-.004), index).max > HAUT);
  const innen = flaeche(.004).map(p => p.multiplyScalar(.25).setZ(.004).add(new T.Vector3(.001, .001, 0)));
  assert(hauttiefe(baum(innen, index), basis, index).max > HAUT, 'Kleine Hautfläche zwischen den Stoffecken');
  const ecken = new T.BoxGeometry(.04, .04, .04);
  const kasten = new MeshBVH(ecken);
  assert(hauttiefe(kasten, flaeche(.016), index, true).max > HAUT, '4 mm in gezeichneter Haut');
  const rand = hauttiefe(haut, flaeche(-.004), index, true);
  assert(rand.roh > HAUT && rand.max === 0, 'Eine offene Ebene allein schließt kein Volumen ein');
  const quer = flaeche(.004);
  quer[0].z = -.004;
  assert.equal(schnitte(haut, baum(quer, index)), 1);
}

// Künstliche Lagen am Skelett der Fernfigur. Gleiche Gewichte auf einer Probe, an der
// Hüfte mit zwei Gelenken. Die Abstände sind Testdaten und keine Materialkennwerte.
function probe(vorlage: T.SkinnedMesh, haut: boolean) {
  const s = vorlage.skeleton, punkte: Punkte = [], gelenke: number[] = [], gewichte: number[] = [];
  const nummer = (name: string) => s.bones.findIndex(b => b.name === name);
  function stueck(name: string, abstand: number, zweites = name) {
    const i = nummer(name), j = nummer(zweites);
    const ort = new T.Vector3().setFromMatrixPosition(s.boneInverses[i].clone().invert());
    for (const [x, y] of [[-.01, -.01], [.01, -.01], [0, .01]]) {
      punkte.push(new T.Vector3(x, y, abstand).add(ort));
      gelenke.push(i, j, 0, 0);
      gewichte.push(.75, .25, 0, 0);
    }
  }
  stueck('spine_03', haut ? 0 : .002);
  stueck('lowerarm_l', haut ? 0 : .002);
  if (!haut) stueck('spine_03', .005);
  for (const s of ['l', 'r']) stueck('thigh_' + s, haut ? 0 : .002, 'pelvis');
  if (!haut) stueck('foot_l', .002);
  const g = new T.BufferGeometry().setFromPoints(punkte).setIndex(punkte.map((_, i) => i));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(gelenke, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(gewichte, 4));
  const netz = new T.SkinnedMesh(g);
  netz.bind(s, new T.Matrix4());
  netz.userData.bau = 'foersterSchnitt';
  if (!haut) netz.userData.schneider = { hemd: [0, 6], weste: [6, 3], hose: [9, 6], stiefel: [15, 3] };
  return netz;
}

const haltungen = [
  ['Stand', 'Idle', 0],
  ['Gehen links vor', 'Koerper_Gang', 0],
  ['Gehen rechts vor', 'Koerper_Gang', .5],
  ['Laufen', 'Koerper_Laufschritt', .25],
  ['Arm vorn', 'Koerper_Griff', .99],
  ['Hocke', 'Koerper_Landung_Hart', .25],
] as const;

// Das Schermaß bleibt die Prüfgröße. Die zehn am stärksten verlängerten
// Einzelkanten dienen der Fehlersuche. Eine gemeinsame Kante nur einmal zählen.
function kantenbericht(kleid: T.SkinnedMesh, index: number[], stand: Punkte) {
  const { skinIndex, skinWeight } = kleid.geometry.attributes;
  const bahnen: Record<string, [number, number]> = kleid.userData.bahnen ?? kleid.userData.schneider;
  const ort = (i: number) => stand[i].toArray().map(x => (1000 * x).toFixed(2)).join('/');
  const gewichte = (i: number) => [0, 1, 2, 3].filter(k => skinWeight.getComponent(i, k) > 0)
    .map(k => kleid.skeleton.bones[skinIndex.getComponent(i, k)].name + '=' + skinWeight.getComponent(i, k).toFixed(5)).join(' ');
  // UV-Nähte können dieselbe Kante mit zwei Indexpaaren führen.
  const ortId = stand.map(p => p.toArray().map(x => Math.round(x * 1e6)).join('/'));
  const kanten = new Map<string, { a: number; b: number; teil: string; laenge: number; zug: number; pose: string }>();
  for (const [teil, [ab, n]] of Object.entries(bahnen)) for (let i = ab; i < Math.min(index.length, ab + n); i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index[i + j], b = index[i + (j + 1) % 3];
      const id = [ortId[a], ortId[b]].sort().join('–');
      kanten.set(id, { a, b, teil, laenge: stand[a].distanceTo(stand[b]), zug: 0, pose: 'Stand' });
    }
  }
  return {
    ergaenze(pose: string, lage: Punkte) {
      for (const k of kanten.values()) {
        const zug = lage[k.a].distanceTo(lage[k.b]) / k.laenge - 1;
        if (zug > k.zug) { k.zug = zug; k.pose = pose; }
      }
    },
    ausgabe() {
      console.log('Zehn größte Kantenverlängerungen, Standorte in mm, Knochen nach dem Laden');
      for (const k of [...kanten.values()].sort((a, b) => b.zug - a.zug).slice(0, 10)) {
        console.log(k.pose, k.teil, (100 * k.zug).toFixed(3) + '%', ort(k.a), gewichte(k.a), '–', ort(k.b), gewichte(k.b));
      }
    },
  };
}

// R6 · Die Ebene durch den Ellbogen halbiert den Winkel zwischen den
// Längsachsen. Im Unterarm schneiden wir senkrecht zur Elle. Die Summe
// der orientierten Schnittsegmente zählt den Umlauf um den Achsenpunkt.
// So verfälscht eine nach innen geschlagene Falte mit drei Treffern die
// Innenprobe nicht. Offene Ärmelenden können Teilbögen beitragen.
function umfang(lage: Punkte, index: number[], ort: T.Vector3, achse: T.Vector3) {
  const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3();
  let umlauf = 0;
  const ebene = achse.dot(ort);
  for (let i = 0; i < index.length; i += 3) {
    const a = lage[index[i]], b = lage[index[i + 1]], c = lage[index[i + 2]];
    const u = achse.dot(a) - ebene, v = achse.dot(b) - ebene, w = achse.dot(c) - ebene;
    if ((u < 0) === (v < 0) && (u < 0) === (w < 0)) continue;
    if ((u < 0) !== (v < 0)) (u < 0 ? x : y).lerpVectors(a, b, u / (u - v));
    if ((v < 0) !== (w < 0)) (v < 0 ? x : y).lerpVectors(b, c, v / (v - w));
    if ((w < 0) !== (u < 0)) (w < 0 ? x : y).lerpVectors(c, a, w / (w - u));
    x.sub(ort); y.sub(ort);
    umlauf += Math.atan2(z.crossVectors(x, y).dot(achse), x.dot(y));
  }
  return Math.abs(umlauf) / (2 * Math.PI);
}

// Polarintegral ½ ∫ r² dφ bis zur ersten Stofflage, 64 Strahlen als
// Setzung. Fehlende Treffer zählen als null. Prüft nur den eigenen Ärmel.
function flaecheAmGelenk(netz: MeshBVH, ort: T.Vector3, achse: T.Vector3) {
  const x = new T.Vector3(1, 0, 0);
  if (Math.abs(achse.x) > .9) x.set(0, 1, 0);
  x.cross(achse).normalize();
  const y = new T.Vector3().crossVectors(achse, x);
  const strahl = new T.Ray(ort);
  let summe = 0;
  for (let i = 0; i < 64; i++) {
    const w = i * Math.PI / 32;
    strahl.direction.copy(x).multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w));
    const r = netz.raycastFirst(strahl, T.DoubleSide)?.distance ?? 0;
    summe += r * r;
  }
  return summe * Math.PI / 64;
}

// Die Haut am Ellbogen fehlt im Spielnetz. Ein 40 mm breiter Streifen
// der MPFB-Standhaut bewegt sich als starre Näherung um den halben
// Beugewinkel. Kein Weichteilmodell. Die sichtbare Haut prüfen wir separat.
async function schnitthaut() {
  const modell = await lade('.cache/schneiderei/koerper.glb');
  const g = (modell.scene.getObjectByName('Förster') as T.Mesh).geometry;
  const stand = g.morphAttributes.position?.[0];
  assert(stand, 'Standhaltung am Schnittkörper fehlt');
  return Array.from({ length: g.attributes.position.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(g.attributes.position, i)
      .add(new T.Vector3().fromBufferAttribute(stand, i))
      .multiply(new T.Vector3(-1, 1, -1)));
}

// R8 · Stützfunktion des tatsächlichen Umrisses. Ein Kreis vom Radius R
// erfüllt h(a−d) + h(a+d) − 2 cos(d) h(a) = 2 R (1−cos(d)), unabhängig
// vom Mittelpunkt. Diskrete Krümmung über 25° je Seite statt Einzelkanten
// des Dreiecksnetzes. Beugeebene und frontale Projektion getrennt prüfen.
function aussenradius(p: Punkte, index: number[], ell: T.Vector3, oben: T.Vector3, unten: T.Vector3) {
  const rand = [...new Set(index)].map(i => p[i].clone().sub(ell));
  const front = (d: T.Vector3) => d.clone().setZ(0).normalize();
  let kleinster = Infinity;
  for (const [o, u] of [[oben, unten], [front(oben), front(unten)]]) {
    const quer = o.clone().sub(u).normalize(), lang = o.clone().add(u).normalize();
    const h = (grad: number) => {
      const w = T.MathUtils.degToRad(grad);
      const n = quer.clone().multiplyScalar(Math.cos(w)).addScaledVector(lang, Math.sin(w));
      return rand.reduce((max, punkt) => Math.max(max, punkt.dot(n)), -Infinity);
    };
    const c = Math.cos(T.MathUtils.degToRad(25));
    for (let a = -25; a <= 25; a += 5) {
      kleinster = Math.min(kleinster, (h(a - 25) + h(a + 25) - 2 * c * h(a)) / (2 * (1 - c)));
    }
  }
  return kleinster;
}

// Die Ärmel sind am Bund und Ansatz offen. Mehrheitsprobe in den sechs
// Achsenrichtungen gegen die erste Stofflage, kein künstlicher Deckel.
// Abstand an Ecken, Kantenmitten und Flächenschwerpunkten in Metern.
function kontakt(p: Punkte, index: number[], ziel: MeshBVH) {
  const richtungen = [1, -1].flatMap(s => [new T.Vector3(s, 0, 0), new T.Vector3(0, s, 0), new T.Vector3(0, 0, s)]);
  const strahl = new T.Ray(), mitte = new T.Vector3();
  let luft = Infinity, tiefe = 0;
  function probe(x: T.Vector3) {
    const h = ziel.closestPointToPoint(x);
    assert(h);
    luft = Math.min(luft, h.distance);
    if (h.distance <= tiefe) return;
    let innen = 0;
    for (const r of richtungen) {
      const treffer = ziel.raycastFirst(strahl.set(x, r), T.DoubleSide);
      if (treffer?.face && treffer.face.normal.dot(r) > 0) innen++;
    }
    if (innen >= 4) tiefe = h.distance;
  }
  for (const i of new Set(index)) probe(p[i]);
  for (let i = 0; i < index.length; i += 3) {
    const a = p[index[i]], b = p[index[i + 1]], c = p[index[i + 2]];
    probe(mitte.copy(a).add(b).add(c).divideScalar(3));
    probe(mitte.lerpVectors(a, b, .5));
    probe(mitte.lerpVectors(b, c, .5));
    probe(mitte.lerpVectors(c, a, .5));
  }
  return { luft, tiefe };
}

async function armprobe(scene: T.Object3D, kleid: T.SkinnedMesh, haut: T.SkinnedMesh, stand: Punkte,
  clips: T.AnimationClip[], mixer: T.AnimationMixer) {
  const bahnen: Bahnen = kleid.userData.bahnen, stoff = Array.from(kleid.geometry.index!.array);
  const hautindex = Array.from(haut.geometry.index!.array);
  const alle = process.argv.includes('--arme');
  assert(kleid.geometry.userData.aermelEigen, 'Ärmelkorrektur fehlt');
  const ruhehaut = welt(haut);
  const figur = alle || existsSync('.cache/schneiderei/koerper.glb') ? await schnitthaut() : [];
  const arme = ['l', 'r'].map(seite => {
    const [ab, n] = bahnen['hemd-aermel-' + (seite === 'l' ? 'p' : 'm')];
    const index = stoff.slice(ab, ab + n);
    const [bund, laenge] = bahnen['hemd-manschette-' + (seite === 'l' ? 'p' : 'm')];
    const mitBund = [...index, ...stoff.slice(bund, bund + laenge)];
    const knochen = (name: string) => scene.getObjectByName(name + '_' + seite)!;
    const o = knochen('upperarm'), u = knochen('lowerarm'), h = knochen('hand');
    function lage() {
      const ell = u.getWorldPosition(new T.Vector3());
      const oben = ell.clone().sub(o.getWorldPosition(new T.Vector3())).normalize();
      const unten = h.getWorldPosition(new T.Vector3()).sub(ell).normalize();
      const mitte = oben.clone().add(unten).normalize();
      const dreh = new T.Quaternion().setFromUnitVectors(oben, mitte).multiply(o.getWorldQuaternion(new T.Quaternion()));
      return { ell, oben, unten, mitte, dreh };
    }
    const ruhe = lage(), invers = ruhe.dreh.clone().invert();
    const ring = figur.map(p => p.clone().sub(ruhe.ell))
      .filter(p => Math.abs(p.dot(ruhe.mitte)) < .020 && p.length() < .070)
      .map(p => p.applyQuaternion(invers));
    if (figur.length) assert(ring.length > 20);
    const basis = flaecheAmGelenk(baum(stand, index), ruhe.ell, ruhe.mitte);
    assert(basis > .004 && basis < .014);
    console.log(seite, 'Ruhefläche mm²', Math.round(basis * 1e6), 'Hautproben', ring.length);
    // Nur an der Standlage auswählen, damit die Hände nach dem
    // Überkreuzen nicht versehentlich dem eigenen Ärmel zugeordnet werden.
    const hand: number[] = [], unter: number[] = [], ober: number[] = [];
    for (let i = 0; i < hautindex.length; i += 3) {
      const p = ruhehaut[hautindex[i]];
      if (p.y < 1.05 && (p.x < 0) === (seite === 'l')) hand.push(hautindex[i], hautindex[i + 1], hautindex[i + 2]);
    }
    for (let i = 0; i < mitBund.length; i += 3) {
      const abschnitt = stand[mitBund[i]].y < ruhe.ell.y ? unter : ober;
      abschnitt.push(mitBund[i], mitBund[i + 1], mitBund[i + 2]);
    }
    assert(hand.length && unter.length);
    return { lage, ring, basis, index, mitBund, seite, hand, unter, ober };
  });
  // R9 · Die nächste Stelle einer ganzen Hand konnte schon der
  // Ringfinger allein liefern. Pro Kuppe nur Haut mit mehr als halbem
  // Gewicht am Endglied wählen. Bei gebeugtem Arm die Zuordnung halten.
  const linkeHand = [...new Set(arme[0].hand)];
  const gelenke = haut.geometry.getAttribute('skinIndex'), gewichte = haut.geometry.getAttribute('skinWeight');
  const kuppen = ['index', 'middle', 'ring', 'pinky', 'thumb'].map(finger => {
    const ende = haut.skeleton.bones.findIndex(b => b.name === finger + '_03_l');
    const punkte = linkeHand.filter(i => {
      for (let k = 0; k < 4; k++) {
        if (gelenke.getComponent(i, k) === ende && gewichte.getComponent(i, k) > .5) return true;
      }
      return false;
    });
    assert(punkte.length, 'Keine Haut am linken Endglied ' + finger);
    return { finger, punkte };
  });
  const aermel = arme.flatMap(a => a.mitBund);
  // Die beiden Manschettenkanten teilen eine Bahn mit der Brustleiste.
  // Zuordnung nach der Standlage am Handgelenk. Knöpfe mitprüfen.
  for (const [teil, [ab, n]] of Object.entries(bahnen)) if (teil.startsWith('hemd-besatz-') && teil.includes('manschette')) {
    for (let i = ab; i < ab + n; i += 3) if (Math.abs(stand[stoff[i]].x) > .16 && stand[stoff[i]].y < 1.03) {
      aermel.push(stoff[i], stoff[i + 1], stoff[i + 2]);
    }
  }
  const seite = seitenprobe(stand, stoff, bahnen, scene);
  type Ergebnis = {
    loch: number; sichtbar: number; zugGrenze: number; flaechenGrenze: number;
    umlauf: number; flaeche: number; abstand: number; tiefe: number; dehnung: number;
    gesamt: number; zeile: string; ok: boolean;
  };
  const ergebnisse: Ergebnis[] = [];
  for (const clip of clips) {
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().play();
    for (let i = 0; i < 8; i++) {
      mixer.setTime(clip.duration * i / 8);
      scene.updateMatrixWorld(true);
      const p = welt(kleid);
      const name = clip.name + ' ' + i + '/8';
      let radius = Infinity, aussen = 0;
      let flaeche = Infinity, abstand = 0, umlauf = Infinity, winkel = 0;
      for (const arm of arme) {
        const { ell, oben, unten, mitte, dreh } = arm.lage();
        winkel = Math.max(winkel, oben.angleTo(unten) * 180 / Math.PI);
        const netz = baum(p, arm.index);
        flaeche = Math.min(flaeche, flaecheAmGelenk(netz, ell, mitte) / arm.basis);
        umlauf = Math.min(umlauf, umfang(p, arm.index, ell, mitte));
        for (let k = 1; k <= 12; k++) {
          const ort = ell.clone().addScaledVector(unten, k * .020);
          umlauf = Math.min(umlauf, umfang(p, arm.mitBund, ort, unten));
        }
        const aus = oben.clone().sub(unten);
        if (clip.name === 'Idle_Ruhig') radius = Math.min(radius, aussenradius(p, arm.index, ell, oben, unten));
        for (const punkt of arm.ring) {
          const h = netz.closestPointToPoint(punkt.clone().applyQuaternion(dreh).add(ell));
          assert(h);
          if (punkt.clone().applyQuaternion(dreh).dot(aus) > 0) aussen = Math.max(aussen, h.distance);
          abstand = Math.max(abstand, h.distance);
        }
      }
      if (clip.name === 'Idle_Ruhig') {
        assert(winkel > 90, 'Arme nicht verschränkt');
        const hand = (s: string) => scene.getObjectByName('hand_' + s)!.getWorldPosition(new T.Vector3());
        assert(hand('l').x > hand('r').x, 'Hände nicht gekreuzt');
        assert(hand('l').y > hand('r').y, 'Falscher Unterarm oben');
        const netze = arme.map(arm => baum(p, arm.mitBund));
        const [ab, n] = kleid.userData.schneider.weste;
        const bauch = baum(p, stoff.slice(ab, ab + n));
        const [von, laenge] = kleid.userData.schneider.hemd;
        const paareBrust = schnitte(baum(p, stoff.slice(von, von + laenge)), bauch);
        assert.equal(paareBrust, 0, name + ' Hemd durch Weste oder Umschlag');
        const hautpunkte = welt(haut);
        const auflage = arme.map((arm, j) => kontakt(p, arm.mitBund, netze[1 - j]));
        const haende = arme.map((arm, j) => kontakt(hautpunkte, arm.hand, netze[1 - j]));
        const bund = kontakt(p, arme[1].unter, bauch);
        const rechts = [...new Set(arme[1].hand)];
        const frei = rechts.filter(i => !netze[0].raycastFirst(
          new T.Ray(hautpunkte[i], new T.Vector3(0, 0, -1)), T.DoubleSide)).length;
        const anteil = frei / rechts.length;
        const tiefe = Math.max(...[...auflage, ...haende, bund].map(k => k.tiefe));
        // Fingerspitzen der oberen Hand müssen den Ärmel tatsächlich
        // erreichen. Probe jenseits der Knöchel im Brustraum.
        const brust = scene.getObjectByName('spine_03')!.matrixWorld.clone().invert();
        const finger = [...new Set(arme[0].hand)].filter(i => hautpunkte[i].clone().applyMatrix4(brust).x < -.18);
        const fingerluft = Math.min(...finger.map(i => netze[1].closestPointToPoint(hautpunkte[i])!.distance));
        // Setzungen zur Auflage am rechten Oberarm. Bis 0,5 mm Spalt
        // (Faserflor), 10–40° Beugung im Mittelgelenk der Langfinger.
        const oberarm = baum(p, arme[1].ober);
        const luft = kuppen.map(({ finger, punkte }) => {
          const abstand = Math.min(...punkte.map(i => oberarm.closestPointToPoint(hautpunkte[i])!.distance));
          assert(abstand <= .0005, name + ' Kuppe ' + finger + ' schwebt ' + mm(abstand) + ' mm');
          if (finger !== 'thumb') {
            const [a, b, c] = [1, 2, 3].map(n =>
              scene.getObjectByName(finger + '_0' + n + '_l')!.getWorldPosition(new T.Vector3()));
            const grad = T.MathUtils.radToDeg(b.clone().sub(a).angleTo(c.sub(b)));
            assert(grad >= 10 && grad <= 40, name + ' Beugung ' + finger + ' ' + grad + '°');
          }
          return mm(abstand);
        });
        console.log(name, 'Kuppenabstand mm (Zeige bis klein, Daumen)', luft.join('/'));
        const spalt = Math.max(...haende.map(k => k.luft), bund.luft, auflage[0].luft, fingerluft);
        console.log(name, 'Außenradius mm', mm(radius), 'Außenluft mm', figur.length ? mm(aussen) : '–',
          'Kontaktspalt mm', mm(spalt), 'Eindringtiefe mm', mm(tiefe), 'rechte Hand frei %', (100 * anteil).toFixed(1));
        assert(radius >= .035 && aussen <= .012, name + ' Ellbogen außen');
        assert(tiefe <= .005 && spalt <= .005, name + ' Kontakt');
        assert(anteil < .2, name + ' rechte Hand nicht unter dem Arm');
      }
      const dehnung = zug(stand, p, aermel).max;
      const gross = zug(stand, p, stoff), gesamt = gross.max;
      if (clip.name === 'Idle_Ruhig') {
        assert.equal(kleid.morphTargetInfluences?.at(-1), 1, 'Entlastung der Passe fehlt');
        assert(gesamt <= .75, name + ' Gesamtdehnung über 75 %');
      }
      const ort = Object.entries(bahnen).find(([, [a, n]]) => a <= gross.dreieck * 3 && gross.dreieck * 3 < a + n)?.[0];
      const hautnetz = baum(welt(haut), hautindex);
      const paare = schnitte(hautnetz, baum(p, aermel));
      const tiefe = paare ? hauttiefe(hautnetz, p, aermel, true).max : 0;
      const { tiefe: loch, sichtbar } = seite(p);
      const kampf = /^(Axt|Klinge|Messer|Hirsch|Speer|Kampf)_/.test(clip.name);
      const zugGrenze = kampf ? 1 : .75, flaechenGrenze = kampf ? .40 : .55;
      const ok = umlauf > .5 && flaeche >= flaechenGrenze && abstand <= .035 && tiefe <= HAUT &&
        dehnung <= zugGrenze && loch <= .060 && sichtbar === 0;
      const zeile = [name, 'Beugung', winkel.toFixed(1), 'Umlauf', umlauf.toFixed(2), 'Fläche %', (flaeche * 100).toFixed(2),
        'Abstand mm', figur.length ? mm(abstand) : '–', 'Haut mm', mm(tiefe), 'Paare', paare, 'Zug %', (dehnung * 100).toFixed(2), 'Armloch mm', mm(loch), 'frei', sichtbar, 'Gesamtkleid %', (gesamt * 100).toFixed(2), ort, ok ? 'Arm/Seite OK' : 'Arm/Seite ROT'].join(' ');
      console.log(zeile);
      ergebnisse.push({ loch, sichtbar, zugGrenze, flaechenGrenze, umlauf, flaeche, abstand, tiefe, dehnung, gesamt, zeile, ok });
    }
  }
  assert(clips.some(c => c.name === 'Idle_Ruhig'));
  assert.equal(ergebnisse.length, 8 * clips.length);
  const schlecht = ergebnisse.filter(e => !e.ok);
  console.log('Armprobe', clips.length, 'Clips', ergebnisse.length, 'Haltungen', schlecht.length, 'rot',
    'Achse', ergebnisse.filter(e => e.umlauf <= .5).length, 'Fläche', ergebnisse.filter(e => e.flaeche < e.flaechenGrenze).length,
    'Abstand', ergebnisse.filter(e => e.abstand > .035).length, 'Haut', ergebnisse.filter(e => e.tiefe > HAUT).length,
    'Ärmelzug', ergebnisse.filter(e => e.dehnung > e.zugGrenze).length,
    'Armloch mm', mm(Math.max(...ergebnisse.map(e => e.loch))), 'frei', ergebnisse.reduce((summe, e) => summe + e.sichtbar, 0),
    '· zusätzlich Gesamtkleid über 75 %', ergebnisse.filter(e => e.gesamt > .75).length,
    'über jeweiliger Grenze', ergebnisse.filter(e => e.gesamt > e.zugGrenze).length);
  const wert = (e: Ergebnis) => Math.max(e.umlauf <= .5 ? 2 : 0, e.flaechenGrenze / e.flaeche, e.abstand / .035, e.tiefe / HAUT, e.dehnung / e.zugGrenze, e.loch / .060, Number(e.sichtbar > 0) * 2);
  for (const e of ergebnisse.sort((a, b) => wert(b) - wert(a)).slice(0, 5)) console.log('Maximum', e.zeile);
  assert.equal(schlecht.length, 0);
}

async function pruefe(kunst: boolean) {
  const { scene } = await lade(kunst ? 'public/figuren/held/m-foerster-fern.glb' : datei);
  const netze = netzeVon(scene);
  let kleid: T.SkinnedMesh, haut: T.SkinnedMesh;
  if (kunst) {
    for (const netz of netze) netz.userData.bau = 'foersterSchnitt';
    kleid = probe(netze[0], false);
    haut = probe(netze[0], true);
    scene.add(kleid, haut);
    const w = kleid.geometry.getAttribute('skinWeight');
    w.setX(0, .5);
    assert.equal(gewichtsfehler(kleid), .25);
    w.setX(0, .75);
  } else {
    budget(datei, netze, 90_000);
    const fern = datei.replace('.glb', '-fern.glb');
    budget(fern, netzeVon((await lade(fern)).scene), 9000);
    kleid = netze.find(o => !Array.isArray(o.material) && o.material.name === 'Schneider')!;
    haut = netze.find(o => o.name === 'Kopf')!;
    assert(kleid && haut, 'Kleid oder sichtbare Haut fehlt');
  }
  const bereiche: Bereiche = kleid.userData.schneider, index = Array.from(kleid.geometry.index!.array);
  const stiefel = netze.find(n => n.name === 'Stiefel_Feet');
  if (!kunst) assert(stiefel || bereiche.stiefel, 'Stiefel fehlen');
  let bis = 0;
  for (const teil of teile) {
    if (teil === 'stiefel' && stiefel) continue;
    const [start, anzahl] = bereiche[teil];
    assert(start === bis && anzahl > 0 && anzahl % 3 === 0, 'Ungültiger Bereich ' + teil);
    bis += anzahl;
  }
  assert.equal(bis, index.length);
  const stoff = index.slice(0, bereiche.stiefel?.[0] ?? index.length);
  assert(stoff.length / 3 <= 42_000, 'Kleidung über 42.000 Dreiecke');
  const teilIndex = (teil: keyof Bereiche) => {
    const [start, anzahl] = bereiche[teil];
    return index.slice(start, start + anzahl);
  };
  function pruefeBundUndSchaft(lage: Punkte, name: string) {
    if (!stiefel || kunst) return;
    const bahnen: Bahnen = kleid.userData.bahnen;
    const [start, n] = bahnen['hose-besatz-lederguertel'];
    const hose = baum(lage, teilIndex('hose'));
    const weste = baum(lage, teilIndex('weste'));
    const guertel = schnitte(baum(lage, stoff.slice(start, start + n)), weste);
    const uebergriff = schnitte(hose, weste);
    const bahn = (teil: string) => stoff.slice(bahnen[teil][0], bahnen[teil][0] + bahnen[teil][1]);
    const leinen = ['hemd-passe', 'hemd-vorderteil-p', 'hemd-vorderteil-m'].flatMap(bahn);
    const kragen = schnitte(baum(lage, bahn('hemd-kragen')), baum(lage, leinen));
    if (kragen) befunde.push(name + ' Kragen/Passe oder Vorderteil ' + kragen);
    if (uebergriff) befunde.push(name + ' Weste/Hose ' + uebergriff);
    const bund = schnitte(baum(lage, teilIndex('hemd')), hose);
    const schuh = schnitte(baum(welt(stiefel), Array.from(stiefel.geometry.index!.array)), hose);
    if (guertel || bund || schuh) befunde.push(name + ' Weste/Gürtel ' + guertel + ', Hemd/Hose ' + bund + ', Stiefel/Hose ' + schuh);
  }
  const vorher = Math.max(gewichtsfehler(kleid), stiefel ? gewichtsfehler(stiefel) : 0, kunst ? 0 : await roherFehler());
  menschlicheMasse(scene, 'm');
  drehtMit(scene);
  const fehler = Math.max(vorher, gewichtsfehler(kleid));
  const clips = haltungFuer(animations, scene, 'm', true);
  const mixer = new T.AnimationMixer(scene);
  let stand: Punkte | undefined, bericht: ReturnType<typeof kantenbericht> | undefined;
  const befunde: string[] = [];
  console.log((kunst ? 'Künstliche Flächen' : datei) + ' · größte Abweichung der Gewichtssumme von 1', fehler);
  if (fehler > 1e-6) befunde.push('Gewichtssumme'); // Float32-Rundung
  for (const [name, clipname, anteil] of haltungen) {
    const clip = clips.find(c => c.name === clipname)!;
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().play();
    mixer.setTime(clip.duration * anteil);
    scene.updateMatrixWorld(true);
    const ort = (n: string) => scene.getObjectByName(n)!.getWorldPosition(new T.Vector3());
    // Verhindert einen scheinbar grünen Durchlauf bei stehendem Skelett. Spielblick entlang −Z.
    const schritt = ort('foot_l').z - ort('foot_r').z;
    if (name === 'Gehen links vor') assert(schritt < -.3);
    if (name === 'Gehen rechts vor' || name === 'Laufen') assert(schritt > .3);
    if (name === 'Arm vorn') assert(ort('hand_l').z < ort('upperarm_l').z - .35);
    if (name === 'Hocke') assert(ort('pelvis').y < .6);

    const lage = welt(kleid);
    stand ??= lage;
    if (!kunst && process.argv.includes('--arme')) {
      assert.deepEqual(befunde, []);
      const fern = await lade(datei.replace('.glb', '-fern.glb'));
      menschlicheMasse(fern.scene, 'm');
      drehtMit(fern.scene);
      for (const [figur, teile] of [[scene, ['SchneiderKleid', 'Schattenhuelle']],
        [fern.scene, ['Fernfigur_Feet', 'Schattenhuelle']]] as const) {
        for (const teil of teile) {
          const netz = figur.getObjectByName(teil);
          assert(netz instanceof T.SkinnedMesh && netz.geometry.userData.aermelEigen, teil + ' ohne Ärmelbindung');
          assert(gewichtsfehler(netz) <= 1e-6);
        }
      }
      return armprobe(scene, kleid, haut, stand, bewohnerClips(clips, fern.animations), mixer);
    }
    pruefeBundUndSchaft(lage, name);
    if (!kunst) {
      bericht ??= kantenbericht(kleid, stoff, stand);
      bericht.ergaenze(name, lage);
    }
    const dehnung = zug(stand, lage, stoff);
    const hautnetz = baum(welt(haut), Array.from(haut.geometry.index!.array));
    if (!kunst) {
      if (name === 'Stand') {
        const bahnen: Bahnen = kleid.userData.bahnen;
        const bahn = (n: string) => stoff.slice(bahnen[n][0], bahnen[n][0] + bahnen[n][1]);
        pruefeAusputz(kleid, stand, bahn);
        if (!umschlag(stand, bahn('hemd-kragen'), ort('neck_01'))) befunde.push('Umlaufsinn am Kragenumschlag');
        const mantel = baum(stand, stoff);
        const auflage = baum(stand, [...bahn('hemd-vorderteil-p'), ...bahn('hemd-vorderteil-m'),
          ...bahn('hemd-aermel-p'), ...bahn('hemd-aermel-m'), ...bahn('hemd-passe')]);
        const hosenstoff = baum(stand, ['vorderteil-p', 'vorderteil-m', 'hinterteil-p', 'hinterteil-m']
          .flatMap(n => bahn('hose-' + n)));
        for (const n of ['saumbruch', 'umschlagkante']) {
          const besatz = bahn('hose-besatz-' + n);
          const farbe = kleid.geometry.getAttribute('color');
          assert(besatz.every(i => Math.abs(farbe.getX(i) - .060) < .001), 'Wollköper fehlt am ' + n);
          if (schnitte(hosenstoff, baum(stand, besatz))) befunde.push('Schnitt am ' + n);
        }
        for (const seite of [-1, 1]) {
          const schuh = seite < 0 ? 'links' : 'rechts';
          const s = schaft(stiefel ? welt(stiefel) : stand, stiefel ? Array.from(stiefel.geometry.index!.array) : teilIndex('stiefel'),
            stand, teilIndex('hose'), bahn('hose-besatz-saumbruch'), seite);
          console.log('Schaft', schuh, mm(s.frei), 'mm frei, Saum', mm(s.ueberdeckung), 'mm unter Schaftrand');
          // R4 lag der Saum im Stand 31,07 bzw. 31,10 mm unter der
          // Schaftkante. Auftrag R5 verlängert genau diese Beine um 50–60 mm.
          const vorher = seite < 0 ? .03107 : .03110;
          const laenger = s.ueberdeckung - vorher;
          if (laenger < .05 || laenger > .06) befunde.push('Saum ' + schuh + ' Zugabe außerhalb 50–60 mm');
          if (s.frei > .03) befunde.push('Schaft ' + schuh + ' über 30 mm frei');
          const vorn = bahn('weste-vorderteil-' + (seite < 0 ? 'p' : 'm'));
          const zugabe = (seite < 0 ? .969 : .977) - Math.min(...vorn.map(i => stand![i].y));
          const spitze = spitzen(stand, bahn('hemd-kragen'), mantel, seite, 1.47);
          const schulter = luft(stand, vorn, auflage, p => p.y > 1.46 && (p.x + .014) * seite > .16);
          console.log(schuh, 'Westenzugabe', mm(zugabe), 'mm · Schulterluft bis', mm(schulter.max),
            'mm · Kragenspitze frei', Math.round(spitze.frei * 1e6), 'von', Math.round(spitze.gesamt * 1e6), 'mm²');
          // Setzungen zur Formkontrolle am R4-Schnitt. Je Spitze
          // mindestens 8 cm² und zwei Drittel der Fläche frei.
          if (spitze.frei < .0008 || spitze.frei < spitze.gesamt * 2 / 3) befunde.push('Kragenspitze ' + schuh);
          if (schulter.max > .012) befunde.push('Schulter ' + schuh + ' über 12 mm');
          if (Math.abs(zugabe - .030) > .003) befunde.push('Westenzugabe ' + schuh);
        }
      }
      console.log(name, passprobe(kleid, stoff, stand, lage, hautnetz, name, befunde, true));
    }
    const tiefe = hauttiefe(hautnetz, lage, stoff, !kunst);
    // Am ausgeschnittenen Hals ist der Lotabstand kein geschlossenes
    // Volumen. Die wirklichen Dreiecksschnitte daher zusätzlich zählen.
    const hautpaare = schnitte(hautnetz, baum(lage, stoff));
    const paare = schnitte(baum(lage, teilIndex('hemd')), baum(lage, teilIndex('weste')));
    console.log(`${name} · ${clipname} ${anteil * 100} % · Haut ${(tiefe.max * 1000).toFixed(3)} mm (Lot bisher ${(tiefe.roh * 1000).toFixed(3)} mm, ${hautpaare} Schnittpaare) · Hemd/Weste ${paare} Schnittpaare · Zug ${(100 * dehnung.max).toFixed(3)} % (${dehnung.darueber} Dreiecke über 60 %)`);
    if (tiefe.max > HAUT) befunde.push(name + ' Haut über 3 mm bei ' + tiefe.ort.toArray().map(x => x.toFixed(4)).join('/') + ' m');
    if (paare) befunde.push(name + ' Hemd/Weste');
    if (dehnung.max > ZUG) befunde.push(name + ' Zug über 60 % im Dreieck ' + dehnung.dreieck);
  }
  if (!kunst && stand && kleid.userData.aermelstand) {
    // Die Stubenhaltung auch im normalen Prüflauf ohne lokalen Schnittkörper.
    const idle = clips.find(c => c.name === 'Idle')!;
    mixer.stopAllAction();
    mixer.clipAction(idle).reset().play();
    mixer.setTime(0);
    scene.updateMatrixWorld(true);
    await armprobe(scene, kleid, haut, stand, clips.filter(c => c.name === 'Idle_Ruhig'), mixer);
  }
  if (!kunst && stand && process.argv.includes('--schritte')) {
    // Alle 24 Phasen nach Packen und Laden erneut prüfen. Die Ärmelkorrektur
    // nutzt diese Zeitpunkte beim Bau, die ursprüngliche Gewichtssuche nur einen Teil.
    for (const clipname of ['Koerper_Gang', 'Koerper_Laufschritt']) {
      const clip = clips.find(c => c.name === clipname)!;
      mixer.stopAllAction();
      mixer.clipAction(clip).reset().play();
      for (let i = 0; i < 24; i++) {
        mixer.setTime(clip.duration * i / 24);
        scene.updateMatrixWorld(true);
        const lage = welt(kleid), dehnung = zug(stand, lage, stoff);
        const paare = schnitte(baum(lage, teilIndex('hemd')), baum(lage, teilIndex('weste')));
        const hautnetz = baum(welt(haut), Array.from(haut.geometry.index!.array));
        const hautpaare = schnitte(hautnetz, baum(lage, stoff));
        const kontakt = hautpaare ? hauttiefe(hautnetz, lage, stoff, true) : undefined;
        const name = clipname + ' ' + i + '/24';
        pruefeBundUndSchaft(lage, name);
        const masse = passprobe(kleid, stoff, stand, lage, hautnetz, name, befunde, false);
        bericht?.ergaenze(name, lage);
        console.log(name, masse, 'Hautpaare', hautpaare, 'Hemd/Weste', paare, 'Zug', (100 * dehnung.max).toFixed(3) + ' %',
          kontakt ? 'Haut ' + (kontakt.max * 1000).toFixed(3) + ' mm' : '');
        if (paare) befunde.push(name + ' Hemd/Weste');
        if (dehnung.max > ZUG) befunde.push(name + ' Zug über 60 % im Dreieck ' + dehnung.dreieck);
        if (kontakt && kontakt.max > HAUT) befunde.push(name + ' Haut über 3 mm');
      }
    }
  }
  bericht?.ausgabe();
  assert.deepEqual(befunde, []);
}

await pruefe(true);
if (process.argv.includes('--arme')) assert(existsSync(datei), datei);
if (existsSync(datei)) await pruefe(false);
else console.log('Echte Schnittprüfung ausstehend, ' + datei + ' fehlt.');
