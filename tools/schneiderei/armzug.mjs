/** D1690 · Korrekturformen für das Försterhemd, ausschließlich beim Bau.
 * Alle Längen in m. Die Formen verschieben Punkte vor der Hautbindung.
 * Der Vertexshader benötigt je Seite nur die Faktoren aus aermel.ts. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { haltungFuer, menschlicheMasse } from '../../src/spieler/koerpermass.ts';
import { drehtMit } from '../../src/spieler/unterarm.ts';
import * as T from 'three';
import { FORMEN } from '../../src/spieler/aermel.ts';
const v = () => new T.Vector3();

function ausgleichen(m, lagen, kreuz = false) {
  const { position: p, skinIndex: j, skinWeight: w } = m.geometry.attributes;
  const idx = m.geometry.index.array, bahnen = m.userData.bahnen;
  const alle = [], netz = new Map(), flaechen = [];
  const { bones, boneInverses } = m.skeleton;
  const welt = i => m.getVertexPosition(i, v()).applyMatrix4(m.matrixWorld);
  // Doppelte UV-Kanten teilen Verschiebungen auf 10 µm genau. Die
  // Manschette und die Hemdmitte bleiben fest. Nachgiebigkeit zum
  // Armloch hin erhöhen (Setzung 29/m, ab 1,31 m konstant).
  const zuordnung = new Map();
  function punkt(i) {
    if (zuordnung.has(i)) return zuordnung.get(i);
    const pos = welt(i);
    const id = pos.toArray().map(x => Math.round(x * 1e5)).join('/');
    if (!netz.has(id)) {
      const arm = kreuz ? pos.y > .96 : Math.abs(pos.x + .014) > .08 && pos.y > .961 && pos.y < 1.49;
      const e = { pos, i, arm, frei: kreuz ? 1 : Math.exp(29 * Math.min(.18, pos.y - 1.13)), seite: pos.x < 0 ? 0 : FORMEN, w: new Float64Array(3 * FORMEN), d: [0, 0, 0], ab: alle.length * 15 };
      alle.push(e); netz.set(id, e);
    }
    const e = netz.get(id);
    zuordnung.set(i, e);
    return e;
  }
  const bahn = kreuz ? Object.keys(bahnen).filter(n => /^(hemd|weste)-/.test(n)) : ['hemd-aermel-m', 'hemd-aermel-p', 'hemd-besatz-uebertritt-und-manschettenkanten', 'hemd-ruecken', 'hemd-passe', 'hemd-vorderteil-p', 'hemd-vorderteil-m'];
  for (const name of bahn) {
    const [ab, n] = bahnen[name];
    for (let i = ab; i < ab + n; i += 3) {
      const rumpf = !name.includes('aermel') && !name.includes('manschette');
      if (name.includes('manschette') && Math.abs(welt(idx[i]).x) < .16) continue;
      if (!kreuz && rumpf && [i, i + 1, i + 2].some(k => Math.abs(welt(idx[k]).x + .014) < .06)) continue;
      const e = [punkt(idx[i]), punkt(idx[i + 1]), punkt(idx[i + 2])];
      if (!rumpf) for (const ecke of e) ecke.aermel = true;
      if (rumpf && !e.some(p => p.arm)) continue;
      const [a, b, c] = e;
      const x = v().subVectors(b.pos, a.pos), y = v().subVectors(c.pos, a.pos);
      const breite = x.length(), fuss = y.dot(x.normalize()), hoehe = y.addScaledVector(x, -fuss).length();
      flaechen.push({ e, rumpf, breite: 1 / breite, fuss, hoehe: 1 / hoehe, i, aktiv: [] });
    }
  }

  // Bei verschränkten Armen spannt sich die Schulterpasse. Für alle
  // acht Atemphasen eine gemeinsame Zusatzform lösen. Die gepackten Formen der
  // allgemeinen Armbewegung bleiben dabei unverändert.
  if (kreuz) {
    for (const l of lagen) {
      l.arm = l.werte;
      l.werte = Array(FORMEN * 2).fill(0);
      l.werte[0] = l.werte[FORMEN] = 1;
    }
  }
  // A enthält die Formfaktoren einer Seite, eine Zeile pro Haltung.
  // (AᵀA + 0,7 I)⁻¹ Aᵀ verteilt einen Korrekturschritt über die
  // korrelierten Formen. Die Diagonale stabilisiert seltene Drehungen.
  for (const l of lagen) l.richtung = [];
  for (const start of [0, FORMEN]) {
    const a = Array.from({ length: FORMEN }, (_, j) => Array.from({ length: FORMEN * 2 }, (_, k) => k >= FORMEN ? +(j === k - FORMEN) :
      lagen.reduce((s, l) => s + l.werte[start + j] * l.werte[start + k], j === k ? .7 : 0)));
    for (let j = 0; j < FORMEN; j++) {
      const d = a[j][j];
      for (let k = 0; k < 2 * FORMEN; k++) a[j][k] /= d;
      for (let i = 0; i < FORMEN; i++) if (i !== j) {
        const d = a[i][j];
        for (let k = 0; k < 2 * FORMEN; k++) a[i][k] -= a[j][k] * d;
      }
    }
    for (const l of lagen) for (let k = 0; k < FORMEN; k++) l.richtung.push(a[k].slice(FORMEN).reduce((s, w, j) => s + w * l.werte[j + start], 0));
  }

  // Je Punkt und Haltung drei Ortswerte, drei Werte ohne Korrektur
  // und die neun Ableitungen nach der Verschiebung im Binderaum.
  const ziel = lagen.map(l => l.ziel), laenge = alle.length * 15;
  const daten = new Float64Array(laenge * lagen.length);
  const mat = new T.Matrix4(), ort0 = v(), delta = v();
  for (let l = 0; l < lagen.length; l++) for (const e of alle) {
    const a = e.ab + l * laenge;
    mat.elements.fill(0);
    for (let k = 0; k < 4; k++) {
      const M = lagen[l].mat[j.getComponent(e.i, k)].elements;
      for (let r = 0; r < 16; r++) mat.elements[r] += M[r] * w.getComponent(e.i, k);
    }
    ort0.fromBufferAttribute(p, e.i);
    if (kreuz) for (let k = 0; k < 2 * FORMEN; k++) {
      ort0.addScaledVector(delta.fromBufferAttribute(m.geometry.morphAttributes.position[k], e.i), lagen[l].arm[k]);
    }
    ort0.applyMatrix4(mat).toArray(daten, a + 3);
    for (let k = 0; k < 9; k++) daten[a + 6 + k] = mat.elements[k + Math.floor(k / 3)];
  }
  function ort(e, versatz, werte) {
    const a = versatz + e.ab;
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < FORMEN; k++) {
      const d = werte[e.seite + k];
      x += e.w[3 * k] * d; y += e.w[3 * k + 1] * d; z += e.w[3 * k + 2] * d;
    }
    for (let k = a; k < a + 3; k++) daten[k] = daten[k + 3] + daten[k + 6] * x + daten[k + 9] * y + daten[k + 12] * z;
  }

  const bogen = [], glaette = [];
  // Nur im zweiten Lauf. Im Außenbogen liegt der Ärmel auf einer
  // abgerundeten Hülle zwischen Ober- und Unterarm. Die Mittellinie
  // läuft etwas innerhalb des Gelenkpunktes. Die Innenseite darf sich
  // weiter in Falten legen. Alle Setzungen in m.
  if (kreuz) {
    const gelenk = name => {
      const i = bones.findIndex(b => b.name === name);
      return v().setFromMatrixPosition(lagen[0].mat[i].clone().multiply(m.bindMatrix.clone().invert()).multiply(boneInverses[i].clone().invert()));
    };
    for (const s of ['l', 'r']) {
      const ell = gelenk('lowerarm_' + s);
      const oben = gelenk('upperarm_' + s).sub(ell).normalize();
      const unten = gelenk('hand_' + s).sub(ell).normalize();
      const innen = oben.clone().add(unten).normalize();
      const quer = oben.clone().cross(unten).normalize();
      const mitte = ell.clone().addScaledVector(innen, .010).addScaledVector(quer, s === 'l' ? -.001 : -.0005);
      for (const e of alle) {
        if (!e.aermel || (e.pos.x < 0) !== (s === 'l')) continue;
        const a = e.ab;
        const punkt = v().fromArray(daten, a + 3);
        const d = punkt.clone().sub(mitte);
        const o = d.dot(oben), u = d.dot(unten);
        const f = 1 - T.MathUtils.smoothstep(d.length(), .055, .089);
        if (!f) continue;
        const achse = o > u ? oben : unten;
        const radial = d.addScaledVector(achse, -Math.max(0, o, u));
        const anteil = f * (1 - T.MathUtils.smoothstep(radial.dot(innen), -.002, .024));
        const schub = radial.clone().setLength(.044).sub(radial).multiplyScalar(anteil);
        // Weltverschiebung vor die lineare Hautbindung zurückholen.
        const invers = new T.Matrix3().fromArray(daten, a + 6).invert();
        schub.applyMatrix3(invers).toArray(e.w);
        if (anteil) bogen.push({ e, invers, mitte, oben, unten, anteil, ort: v() });
      }
      // Stützgeraden der Silhouette in Beugeebene und Vorderansicht.
      // Drei benachbarte Geraden begrenzen einen Kreis. Einzelne Spitzen
      // bis auf dessen Tangente zurücksetzen, dann den Zug erneut lösen.
      const mantel = bogen.filter(p => p.mitte === mitte);
      const vorne = d => d.clone().setZ(0).normalize();
      for (const [o, u] of [[oben, unten], [vorne(oben), vorne(unten)]]) {
        const aussen = o.clone().add(u).normalize().negate(), laengs = u.clone().sub(o).normalize();
        const winkel = Math.PI / 36, c = Math.cos(5 * winkel);
        const richtungen = Array.from({ length: 21 }, (_, j) => {
          const w = (j - 10) * winkel;
          return aussen.clone().multiplyScalar(Math.cos(w)).addScaledVector(laengs, Math.sin(w));
        });
        glaette.push(() => {
          for (const p of mantel) {
            ort(p.e, 0, lagen[0].werte);
            p.ort.fromArray(daten, p.e.ab).sub(ell);
          }
          const h = richtungen.map(n => mantel.reduce((max, p) => Math.max(max, p.ort.dot(n)), -Infinity));
          for (let j = 5; j <= 15; j++) {
            const n = richtungen[j];
            // Zielradius 40 mm mit Reserve für Zugausgleich und Rundung.
            const grenze = (h[j - 5] + h[j + 5] - 2 * (1 - c) * .040) / (2 * c);
            if (h[j] <= grenze) continue;
            for (const p of mantel) {
              const zug = p.ort.dot(n) - grenze;
              if (zug <= 0) continue;
              const schub = n.clone().multiplyScalar(-zug * .55).applyMatrix3(p.invers);
              for (let k = 0; k < 3; k++) p.e.w[k] += schub.getComponent(k);
            }
          }
        });
      }
    }
  }

  // Freiraum zwischen Oberärmel und Westenzwickel im Brustraum.
  // Halbe Weite 168 bis 155 mm aus den Schrittproben.
  const brust = bones.findIndex(b => b.name === 'spine_02');
  const bezug = bones[brust].matrixWorld.clone().multiply(boneInverses[brust]).multiply(m.bindMatrix);
  const kontakt = [];
  for (let l = 0; l < lagen.length; l++) {
    if (!/^Koerper_(Gang|Laufschritt)/.test(lagen[l].name)) continue;
    const { werte, richtung, mat } = lagen[l];
    const raum = bezug.clone().multiply(mat[brust].clone().invert());
    for (const e of alle) {
      if (!e.aermel || e.pos.y < 1.20 || e.pos.y > 1.304 || Math.abs(e.pos.x + .014) > .211) continue;
      const a = e.ab + l * laenge, s = e.pos.x < 0 ? -1 : 1;
      const v = raum.elements;
      const d = [6, 9, 12].map(j => s * (v[0] * daten[a + j] + v[4] * daten[a + j + 1] + v[8] * daten[a + j + 2]));
      const rand = .168 - .013 * T.MathUtils.smoothstep(e.pos.y, 1.26, 1.31);
      const weg = rand - s * (v[0] * daten[a + 3] + v[4] * daten[a + 4] + v[8] * daten[a + 5] + v[12] + .014);
      const gradient = [], schritt = [];
      let norm = 0;
      for (let k = 0; k < FORMEN; k++) for (const g of d) {
        gradient.push(g * werte[e.seite + k]);
        schritt.push(g * richtung[e.seite + k]);
        norm += gradient.at(-1) * schritt.at(-1);
      }
      if (norm > 1e-8) kontakt.push({ e, weg, gradient, schritt: schritt.map(x => x / norm) });
    }
  }
  function halteFrei() {
    for (const { e, weg, gradient, schritt } of kontakt) {
      let rest = weg;
      for (let k = 0; k < gradient.length; k++) rest -= gradient[k] * e.w[k];
      if (rest > 0) for (let k = 0; k < gradient.length; k++) e.w[k] += rest * schritt[k];
    }
  }

  // Größter Singulärwert des Deformationsgradienten in der Ebene
  // des Standdreiecks. Den Überschuss entlang seiner Ableitung
  // auf die freien Ecken und dann die Formkoeffizienten verteilen.
  const faktor = [0, 0, 0];
  let max = 0, stelle, zahl = 0;
  function entspanne(f, l, pruefen, relax) {
    // f.hoehe ist die reziproke Dreieckshöhe. Unter 0,25 mm extra
    // Rundungsreserve. Außerhalb der Schritt- und Stubenproben dient
    // der Rumpf nur als Zugbremse am Armloch. Bei starker Armhebung
    // würde sein voller Ausgleich die Manschette vom Handgelenk ziehen.
    const schmal = f.hoehe > 4000 && ziel[l] < 1.6;
    const bremse = f.rumpf && ziel[l] > 1.6 && !lagen[l].name.startsWith('Idle_Ruhig');
    const grenzwert = schmal ? 1.37 : bremse ? 3.8 : ziel[l];
    const versatz = l * laenge, e = f.e;
    const a = versatz + e[0].ab, b = versatz + e[1].ab, c = versatz + e[2].ab;
    const werte = lagen[l].werte;
    if (!pruefen) { ort(e[0], versatz, werte); ort(e[1], versatz, werte); ort(e[2], versatz, werte); }
    const x = (daten[b] - daten[a]) * f.breite, y = (daten[b + 1] - daten[a + 1]) * f.breite, z = (daten[b + 2] - daten[a + 2]) * f.breite;
    const u = (daten[c] - daten[a] - x * f.fuss) * f.hoehe, v = (daten[c + 1] - daten[a + 1] - y * f.fuss) * f.hoehe, t = (daten[c + 2] - daten[a + 2] - z * f.fuss) * f.hoehe;
    const links = x * x + y * y + z * z, rechts = u * u + v * v + t * t, quer = x * u + y * v + z * t, grenze = grenzwert ** 2;
    if (links <= grenze && rechts <= grenze && quer * quer <= (grenze - links) * (grenze - rechts)) return;
    const zug = Math.sqrt(.5 * (links + rechts + Math.sqrt((links - rechts) ** 2 + 4 * quer * quer)));
    if (zug <= grenzwert + 1e-6) return;
    zahl++;
    if (zug - grenzwert > max) { max = zug - grenzwert; stelle = [lagen[l].name, f.i / 3, e.map(a => a.pos.toArray().map(r => Math.round(r * 1e3)).join('/')).join(' ')]; }
    if (pruefen) {
      if (zug - grenzwert > f.max) { f.max = zug - grenzwert; f.neu = l; }
      return;
    }
    const winkel = .5 * Math.atan2(2 * quer, links - rechts), dx = Math.cos(winkel), dy = Math.sin(winkel);
    const rx = (x * dx + u * dy) / zug, ry = (y * dx + v * dy) / zug, rz = (z * dx + t * dy) / zug;
    faktor[2] = dy * f.hoehe; faktor[1] = (dx - f.fuss * faktor[2]) * f.breite; faktor[0] = -faktor[1] - faktor[2];
    let quadrat = 0;
    for (let i = 0; i < 3; i++) {
      const { arm, d, ab } = e[i];
      if (!arm) continue;
      for (let k = 0; k < 3; k++) {
        const j = versatz + ab + 6 + 3 * k;
        d[k] = faktor[i] * (rx * daten[j] + ry * daten[j + 1] + rz * daten[j + 2]);
        quadrat += e[i].frei * d[k] * d[k];
      }
    }
    let norm = 0;
    const start = e[0].seite;
    for (let k = 0; k < FORMEN; k++) norm += werte[start + k] * lagen[l].richtung[start + k];
    if (quadrat * norm < 1e-10) return;
    const richtung = lagen[l].richtung, weg = relax * (zug - grenzwert) / (quadrat * norm);
    for (let i = 0; i < 3; i++) {
      const { arm, w, d } = e[i];
      if (!arm) continue;
      for (let k = 0; k < FORMEN; k++) {
        const l = weg * richtung[start + k] * e[i].frei;
        w[k * 3] -= l * d[0]; w[k * 3 + 1] -= l * d[1]; w[k * 3 + 2] -= l * d[2];
      }
    }
  }

  // Zwischendurch alle Haltungen prüfen und je Dreieck den größten
  // verbleibenden Fehler in die aktive Menge aufnehmen.
  for (let r = 0; r <= 3600; r++) {
    if (r % 5 === 0) halteFrei();
    if (kreuz && r < 18) for (const { e, invers, mitte, oben, unten, anteil } of bogen) {
      ort(e, 0, lagen[0].werte);
      const d = v().fromArray(daten, e.ab).sub(mitte);
      const o = d.dot(oben), u = d.dot(unten);
      d.addScaledVector(o > u ? oben : unten, -Math.max(0, o, u));
      const schub = d.clone().setLength(.044).sub(d).multiplyScalar(.25 * anteil).applyMatrix3(invers);
      for (let j = 0; j < 3; j++) e.w[j] += schub.getComponent(j);
    }
    if (r >= 18 && r < 100) for (const glatteKontur of glaette) glatteKontur();
    const pruefen = r % (r < 120 ? 10 : r < 450 ? 30 : r < 1200 ? 75 : 150) === 0;
    max = 0; zahl = 0;
    if (pruefen) {
      for (const f of flaechen) f.max = 0;
      for (let l = 0; l < lagen.length; l++) {
        for (const e of alle) ort(e, l * laenge, lagen[l].werte);
        for (const f of flaechen) entspanne(f, l, true, 0);
      }
      for (const f of flaechen) {
        if (f.max && !f.aktiv.includes(f.neu)) f.aktiv.push(f.neu);
        if (!f.max && r >= 400) f.inaktiv = (f.inaktiv ?? 0) + 1;
        else f.inaktiv = 0;
      }
      console.log('Armzug · Schritt', r, 'Überschreitungen', zahl, 'größter Rest', max, zahl ? stelle : '');
      if (!zahl || kreuz && r >= 450) break;
    }
    for (const f of flaechen) if (f.inaktiv < 3) for (const l of f.aktiv) entspanne(f, l, false, 1.55);
  }
  const aus = new Float32Array(p.count * 3 * FORMEN);
  for (const [i, e] of zuordnung) if (e.arm) aus.set(e.w, i * 3 * FORMEN);
  return aus;
}

export async function backeArmzug(fein) {
  // Der zweite Durchgang sieht die gleiche Rundung wie die Spielfigur.
  return backe(await backe(fein, false), true);
}

async function backe(fein, kreuz) {
  const lader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  lader.register(parser => {
    parser.loadTextureImage = async () => new T.Texture();
    return { name: 'Schnittprobe' };
  });
  const lade = daten => lader.parseAsync(Uint8Array.from(daten).buffer, '');
  const { scene } = await lade(fein);
  const m = scene.getObjectByName('SchneiderKleid');
  if (!m?.userData.aermelstand) throw new Error('Standmatrizen des Schneiderkleids fehlen');
  if (m.geometry.hasAttribute('_armzug_0') !== kreuz) {
    throw new Error('Unerwartete Korrekturformen im Eingang');
  }
  if (kreuz) m.geometry.deleteAttribute('_kreuz');
  menschlicheMasse(scene, 'm');
  drehtMit(scene);
  const { animations } = await lade(await readFile('public/figuren/held/held-clips.glb'));
  const clips = haltungFuer(animations, scene, 'm', true);
  const mixer = new T.AnimationMixer(scene);
  const stelle = (clip, anteil) => {
    mixer.stopAllAction();
    mixer.clipAction(clip).reset().play();
    mixer.setTime(clip.duration * anteil);
    scene.updateMatrixWorld(true);
  };
  const lagen = [];
  for (const clip of clips) {
    if (kreuz && clip.name !== 'Idle_Ruhig') continue;
    const gang = /^(Koerper_Gang|Koerper_Laufschritt)$/.test(clip.name);
    const kampf = /^(Messer|Speer|Axt|Hirsch|Klinge|Kampf)_/.test(clip.name);
    const griff = clip.name === 'Koerper_Griff';
    const n = gang ? 24 : 8;
    for (let i = 0; i < n + Number(griff); i++) {
      stelle(clip, i === n ? .99 : i / n);
      lagen.push({
        werte: [...m.morphTargetInfluences], name: clip.name + i,
        ziel: gang || clip.name === 'Koerper_Landung_Hart' || griff ? 1.54 : kampf ? 1.93 : 1.69,
        mat: m.skeleton.bones.map((b, k) => b.matrixWorld.clone().multiply(m.skeleton.boneInverses[k]).multiply(m.bindMatrix)),
      });
    }
  }
  stelle(clips.find(c => c.name === 'Idle'), 0);
  if (kreuz && lagen.length !== 8) throw new Error('Idle_Ruhig fehlt');
  const daten = ausgleichen(m, lagen, kreuz);
  return packe(fein, m, daten, kreuz);
}

async function packe(fein, m, daten, kreuz) {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const d = await io.readBinary(fein);
  const kleid = d.getRoot().listNodes().find(n => n.getName() === 'SchneiderKleid').getMesh().listPrimitives()[0];
  const n = kleid.getAttribute('POSITION').getCount();
  if (daten.length !== n * 3 * FORMEN) throw new Error('Andere Ärmelteilung');
  const seite = Int16Array.from({ length: n }, (_, i) =>
    m.getVertexPosition(i, v()).applyMatrix4(m.matrixWorld).x < 0 ? -1 : 1);
  for (let k = 0; k < FORMEN; k++) {
    if (kreuz && k) break;
    const a = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) {
      // Winzige Falten reagieren empfindlich auf Rundung. W enthält
      // Vorzeichen der Seite und Auflösung in Schritten zu 0,1 µm.
      const ab = (i * FORMEN + k) * 3;
      const mass = Math.max(1, Math.ceil(Math.max(Math.abs(daten[ab]), Math.abs(daten[ab + 1]), Math.abs(daten[ab + 2])) * 10000000 / 32767));
      if (!Number.isFinite(mass) || mass > 32767) throw new Error('Form zu groß');
      for (let j = 0; j < 3; j++) {
        const x = Math.round(daten[(i * FORMEN + k) * 3 + j] * 10000000 / mass);
        if (!Number.isFinite(x) || Math.abs(x) > 32767) throw new Error('Form zu groß ' + x);
        a[4 * i + j] = x;
      }
      if (a[4 * i] || a[4 * i + 1] || a[4 * i + 2]) a[4 * i + 3] = seite[i] * mass;
    }
    if (kreuz) kleid.getAttribute('_KREUZ')?.dispose();
    kleid.setAttribute(kreuz ? '_KREUZ' : '_ARMZUG_' + k, d.createAccessor().setBuffer(d.getRoot().listBuffers()[0]).setType('VEC4').setArray(a));
  }
  // Leere Formfelder (z.B. Gesichtsmimik) als glTF-Nullfelder
  // ausgeben. Das spart auch die Blockheader des Meshopt-Stroms.
  if (kreuz) for (const a of d.getRoot().listAccessors()) {
    if (!a.getArray().some(x => x !== 0)) a.setSparse(true);
  }
  d.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const neu = await io.writeBinary(d);
  console.log('Mit Korrekturformen', neu.length, 'Byte');
  if (kreuz && neu.length > 4_640_000) throw new Error('4.640 KB überschritten');
  if (neu.length > 5_000_000) throw new Error('5 MB überschritten');
  return neu;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fein = await readFile(process.argv[2]);
  await writeFile(process.argv[3], process.argv.includes('--kreuz') ? await backe(fein, true) : await backeArmzug(fein));
}
