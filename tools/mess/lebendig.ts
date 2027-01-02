/** D1711 · node --import tsx tools/mess/lebendig.ts [dorf-wirt …] [--schneider] [--fern] [--draussen] [--bilder]
 * Gegen die lokalen BVH-Dateien prüfen. Die Zielseite liest ausschließlich die
 * ausgelieferte Datei und spielt sie am angezogenen Bewohner mit dem Mixer ab. */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import ROH from '../../content/lebendig.json';
import { auswahl, istRuhe, sperrgrund } from '../../src/bewohner/lebendig.js';
import { FIGUR } from '../../src/figur/werte.js';
import { sohlenpunkte, type Bahnpunkt } from '../../src/figur/fortbewegung.js';
import { baueAufnahme, ladeWerkstatt, type Bewohneraufnahme } from '../../src/spieler/bewohneraufnahme.js';
import { lebendigClips, liesClips, platzfest, tischErreichbar } from '../../src/spieler/lebendigclips.js';
import { bereiteGelenke, stelleGelenke } from '../../src/spieler/gelenkbindung.js';
import { leseBindung } from '../../src/spieler/koerpermass.js';
import { TRESEN, tresenhoehe, WERKBANK } from '../../src/world/stube.js';
import { ladeStand } from './standmasse.js';
// @ts-expect-error Der BVH-Leser ist ein JavaScript-Bauwerkzeug.
import { vorlage } from '../lebendig.mjs';

type Orte = Record<string, T.Vector3>;
type Bild = { orte: Orte; delta: Record<string, T.Quaternion> };
const seiten = ['l', 'r'];
const arm = ['upperarm', 'lowerarm', 'hand', 'middle_01'];
const beine = ['thigh', 'calf', 'foot', 'ball'];
const mitte = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'];
const namen = [...mitte, ...seiten.flatMap(s => [...arm, ...beine, 'clavicle'].map(k => k + '_' + s))];
const v = () => new T.Vector3();
const grad = T.MathUtils.radToDeg;
const runde = (x: number) => +x.toFixed(4);

// Gleiten ist die Spannweite auf dem Boden je ununterbrochener Auflage.
// Nicht pro Bild neu verankern. Ferse und Ballen können getrennt abrollen.
function bodenprobe() {
  const feld = new Map<string, Bahnpunkt[]>();
  const mass = FIGUR.gang.sohle;
  let rutschen2 = 0, tiefe = 0, luft = 0, anzahl = 0;
  return {
    lese(p: Orte, t: number) {
      let tief = Infinity;
      for (const s of seiten) {
        const f = sohlenpunkte({ ...p['foot_' + s], t }, { ...p['ball_' + s], t }, mass);
        for (const [k, punkt] of Object.entries(f)) {
          tief = Math.min(tief, punkt.y);
          const kontakt = feld.get(k + s) ?? [];
          if (punkt.y <= mass.toleranz) {
            for (const q of kontakt) rutschen2 = Math.max(rutschen2, (punkt.x - q.x) ** 2 + (punkt.z - q.z) ** 2);
            if (kontakt.length === 1) anzahl++;
            kontakt.push(punkt);
          } else kontakt.length = 0;
          feld.set(k + s, kontakt);
        }
      }
      tiefe = Math.max(tiefe, -tief);
      luft = Math.max(luft, tief);
    },
    ergebnis: () => ({ rutschenMm: 1000 * Math.sqrt(rutschen2), bodentiefeMm: 1000 * tiefe, bodenluftMm: 1000 * luft, kontakte: anzahl }),
  };
}

// Räumlicher Winkelabstand in der Welt, unabhängig von Vorzeichen und
// Euler-Reihenfolge. Dieselbe Auswertung für Quelle und abgespielte Folge.
function bewegungsprobe(hz: number) {
  const davor = v();
  let wegM = 0, wegBodenM = 0, radiusM = 0, bilder = 0;
  function drehung() {
    const alt = new T.Quaternion(), werte: number[] = [];
    return {
      lies(q: T.Quaternion) {
        if (bilder) werte.push(grad(alt.angleTo(q)) * hz);
        alt.copy(q);
      },
      ergebnis() {
        werte.sort((a, b) => a - b);
        return { p95: werte[Math.ceil(.95 * werte.length) - 1], max: werte.at(-1)! };
      },
    };
  }
  const becken = drehung(), brust = drehung(), kopf = drehung();
  return {
    lies(p: T.Vector3, b: T.Quaternion, r: T.Quaternion, k: T.Quaternion) {
      if (bilder) {
        wegM += davor.distanceTo(p);
        wegBodenM += Math.hypot(davor.x - p.x, davor.z - p.z);
      }
      radiusM = Math.max(radiusM, Math.hypot(p.x, p.z));
      davor.copy(p);
      becken.lies(b);
      brust.lies(r);
      kopf.lies(k);
      bilder++;
    },
    ergebnis: () => ({
      sekunden: (bilder - 1) / hz, wegM, wegBodenM, radiusM,
      becken: becken.ergebnis(), brust: brust.ergebnis(), kopf: kopf.ergebnis(),
    }),
  };
}

// Gegenprobe direkt aus den Kanälen, unabhängig von der Zielbindung.
// Beide Gelenke am selben Punkt bilden die Handfläche bis HandIndex1.
function handbeleg() {
  const [hierarchie, bewegung] = readFileSync('.cache/vorlage/cmu/40_10.bvh', 'utf8').replaceAll('\r', '').split(/\bMOTION\s+/);
  const bild = 2000, werte = bewegung.trim().split('\n')[2 + bild].trim().split(/\s+/).map(Number);
  function kanal(name: string) {
    const teile = hierarchie.split('JOINT ' + name + '\n');
    if (teile.length !== 2 || !/^\s*\{\s*OFFSET[^\n]+\s+CHANNELS 3 Zrotation Yrotation Xrotation/.test(teile[1])) throw Error(name);
    const ab = [...teile[0].matchAll(/CHANNELS\s+(\d+)/g)].reduce((s, g) => s + Number(g[1]), 0);
    const [z, y, x] = werte.slice(ab, ab + 3);
    const rad = T.MathUtils.degToRad;
    const q = new T.Quaternion().setFromEuler(new T.Euler(rad(x), rad(y), rad(z), 'ZYX'));
    return { q, werte: [z, y, x].join(' / ') };
  }
  const hand = kanal('RightHand'), basis = kanal('RightFingerBase');
  const achse = v().setX(-1), alt = achse.clone().applyQuaternion(hand.q);
  const neu = achse.applyQuaternion(basis.q).applyQuaternion(hand.q);
  return `CMU 40_10, Rohbild ${bild} ab null bei 120 Hz, Z/Y/X in Grad. RightHand ${hand.werte}, RightFingerBase ${basis.werte}. Der zweite Drehpunkt liegt genau am ersten. Wer nur RightHand überträgt, verfehlt die Richtung bis RightHandIndex1 hier um ${runde(grad(alt.angleTo(neu)))}°. Der Vergleich umfasst beide Drehungen bis vor die Fingerbeuge.`;
}

// Der echte Abspieler enthält die Tempi, die Nähte und die Auswahl
// erreichbarer Abschnitte. Das ferne Ziel löst kein Zuwenden aus.
function standfolge(id: string, spiel: NonNullable<Bewohneraufnahme>, knochen: Record<string, T.Object3D>) {
  const ziel = v().set(0, 1.65, -100);
  const hz = daten.hz, n = 90 * hz;
  const probe = bewegungsprobe(hz), boden = bodenprobe();
  const p = v(), q = new T.Quaternion(), r = new T.Quaternion(), k = new T.Quaternion();
  const fuss = Object.fromEntries(['foot_l', 'ball_l', 'foot_r', 'ball_r'].map(name => [name, v()]));
  const wechsel: { t: number; clip: string }[] = [];
  const pausenS: number[] = [];
  let ruhe = 0, takte = 0, geste = '';
  for (let i = 0; i <= n; i++) {
    // Draußen die Übergabe vom Tagesgang vor dem ersten Messpunkt abwarten.
    const phase = spiel.schritt(i ? 1 / hz : innen ? 0 : 1, true, ziel);
    if (!phase) throw Error('Fehlende Aufnahme bei ' + id);
    if (wechsel.at(-1)?.clip !== phase.clip) wechsel.push({ t: i / hz, clip: phase.clip });
    const anteil = (istRuhe(phase.clip) ? phase.anteil : 0) + (istRuhe(phase.alt) ? 1 - phase.anteil : 0);
    ruhe += (i === 0 || i === n ? .5 : 1) * anteil;
    // Für die Mindestpause zählt nur reine Ruhe. Randstücke der 90 s
    // entfallen, weil sie nicht zwischen zwei Gesten liegen.
    if (anteil >= 1 - 1e-10) takte++;
    else {
      const jetzt = istRuhe(phase.clip) ? phase.alt : phase.clip;
      if (geste && (geste !== jetzt || takte > 0)) pausenS.push(takte / hz);
      geste = jetzt;
      takte = 0;
    }
    probe.lies(knochen.pelvis.getWorldPosition(p), knochen.pelvis.getWorldQuaternion(q).normalize(),
      knochen.spine_03.getWorldQuaternion(r).normalize(), knochen.Head.getWorldQuaternion(k).normalize());
    for (const [name, ort] of Object.entries(fuss)) knochen[name].getWorldPosition(ort);
    boden.lese(fuss, i / hz);
    spiel.loese();
  }
  return { id, ruheProzent: 100 * ruhe / n, pausenS, ...probe.ergebnis(), ...boden.ergebnis(), wechsel };
}

function tiefenmesser() {
  const strahl = new T.Ray(), treffer = { point: v(), distance: 0, faceIndex: 0 };
  const achsen = [v().setX(1), v().setZ(1), v().setY(1)];
  // Ärmel und Rumpf sind am Armloch offen. Eine einzelne rückwärtige
  // Fläche hinter einer offenen Kante belegt daher noch kein Eindringen.
  // Mindestens ein Gegenstrahlpaar muss beidseits von innen austreten.
  return (baum: MeshBVH, p: T.Vector3) => {
    strahl.origin.copy(p);
    for (const achse of achsen) {
      strahl.direction.copy(achse);
      const hin = baum.raycastFirst(strahl, T.DoubleSide);
      if (!hin?.face || hin.face.normal.dot(achse) <= 0) continue;
      strahl.direction.negate();
      const her = baum.raycastFirst(strahl, T.DoubleSide);
      if (her?.face && her.face.normal.dot(achse) < 0) {
        // Kürzester Weg zum Dreieck auch bei schrägem Eintritt.
        return 1000 * baum.closestPointToPoint(p, treffer)!.distance;
      }
    }
    return 0;
  };
}

// Maßprobe am schrägen Quader. Der äußere Punkt liegt noch im
// achsenparallelen Hüllkasten. Die Abstände sind in der lokalen Ebene exakt.
function pruefeTiefenmesser() {
  const dreh = new T.Quaternion().setFromAxisAngle(v().setY(1), Math.PI / 4);
  const quader = new T.BoxGeometry(.1, .2, .1).applyQuaternion(dreh);
  const baum = new MeshBVH(quader);
  const tiefeMm = tiefenmesser();
  const pruefe = (x: number) => tiefeMm(baum, v().set(x, .01, 0).applyQuaternion(dreh));
  const grund = pruefe(.038), mehr = pruefe(.033) - grund;
  if (pruefe(.055) !== 0 || Math.abs(grund - 12) > .0001 || Math.abs(mehr - 5) > .0001)
    throw Error('Maßprobe der Eindringtiefe fehlgeschlagen');
  quader.dispose();
}

// D1709/D1710: Mischzone an der Ärmelnaht ausnehmen. Die übrigen Dreiecke
// nach ihren Gewichten trennen, auch wenn Haut und Kleid ein Netz teilen.
function hautprobe(scene: T.Object3D, stelle: () => void) {
  stelle();
  const punkte: T.Vector3[] = [], alle: number[] = [];
  const gruppen: number[][] = [[], [], []]; // Leib einschließlich Beine, links, rechts
  const netze: { m: T.SkinnedMesh; ab: number }[] = [];
  scene.traverse(m => {
    if (!(m instanceof T.SkinnedMesh) || /Schattenhuelle/.test(m.name)) return;
    const ab = punkte.length;
    netze.push({ m, ab });
    const { skinIndex, skinWeight, position } = m.geometry.attributes;
    const teile = m.skeleton.bones.map(b => /^(upperarm|lowerarm|unterarm|aermel|hand|thumb|index|middle|pinky|ring|beuge_ellbogen|beuge_hand)_/.test(b.name)
      ? b.name.endsWith('_l') ? 1 : 2 : /^(spine_|pelvis|thigh_|calf_|beuge_knie_|beuge_huefte_|neck_|Head)/.test(b.name) ? 0 : -1);
    const feld = Array.from({ length: position.count }, (_, i) => {
      punkte.push(v());
      const w = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const teil = teile[skinIndex.getComponent(i, k)];
        if (teil >= 0) w[teil] += skinWeight.getComponent(i, k);
      }
      return w[1] > .55 ? 1 : w[2] > .55 ? 2 : w[0] > .5 && w[1] + w[2] < .25 ? 0 : -1;
    });
    const index = m.geometry.index;
    for (let j = 0; j < (index?.count ?? position.count); j += 3) {
      const a = index?.getX(j) ?? j, b = index?.getX(j + 1) ?? j + 1, c = index?.getX(j + 2) ?? j + 2;
      alle.push(ab + a, ab + b, ab + c);
      if (feld[a] >= 0 && feld[a] === feld[b] && feld[a] === feld[c]) gruppen[feld[a]].push(ab + a, ab + b, ab + c);
    }
  });
  const haut = netze.find(({ m }) => m.skeleton.bones.some(b => b.name === 'hand_l'));
  if (!haut || gruppen.some(g => !g.length)) throw Error('Haut oder Armflächen fehlen');
  const bindung = leseBindung(haut.m.skeleton);
  const position = new T.BufferAttribute(new Float32Array(punkte.length * 3), 3);
  const lies = () => {
    for (const { m, ab } of netze) {
      for (let i = 0; i < m.geometry.attributes.position.count; i++) {
        const p = m.getVertexPosition(i, punkte[ab + i]).applyMatrix4(m.matrixWorld);
        position.setXYZ(ab + i, p.x, p.y, p.z);
      }
    }
  };
  // Auch bei einer anders gespeicherten GLB die Bindung erzwingen. Der
  // Wurzelknochen bleibt unter der gedrehten Gruppe.
  scene.updateMatrixWorld(true);
  for (const [name, lage] of bindung) {
    if (/^(aermel_|unterarm_|hosensaum_|beuge_)/.test(name)) continue;
    const k = scene.getObjectByName(name)!;
    const e = lage.eltern ? bindung.get(lage.eltern) : undefined;
    if (!e) continue;
    const invers = e.dreh.clone().invert();
    k.position.subVectors(lage.ort, e.ort).applyQuaternion(invers);
    k.quaternion.multiplyQuaternions(invers, lage.dreh);
  }
  stelle();
  scene.updateMatrixWorld(true);
  lies();
  const baeume = gruppen.map(g => new MeshBVH(new T.BufferGeometry().setAttribute('position', position).setIndex(g.slice())));
  const ecken = gruppen.map(g => [...new Set(g)]);
  const tiefeMm = tiefenmesser();
  // Den Grundwert je Ecke getrennt abziehen. Ein tiefer Sitz an der
  // Ärmelnaht darf keine zusätzliche Durchdringung der Finger freigeben.
  function paar(a: number, b: number) {
    const ruhe = new Float64Array(punkte.length), box = new T.Box3();
    const baum = baeume[b];
    function liesTiefe(bindung: boolean) {
      baum.getBoundingBox(box);
      let tiefe = 0, mehr = 0, ecke = -1;
      for (const i of ecken[a]) {
        const p = punkte[i];
        if (!box.containsPoint(p)) continue;
        const mm = tiefeMm(baum, p);
        if (bindung) ruhe[i] = mm;
        tiefe = Math.max(tiefe, mm);
        if (mm - ruhe[i] > mehr) { mehr = mm - ruhe[i]; ecke = i; }
      }
      const netz = ecke < 0 ? undefined : netze.find(({ ab, m }) => ab <= ecke && ecke < ab + m.geometry.attributes.position.count);
      return { tiefe, mehr, stelle: netz && { netz: netz.m.name, ecke: ecke - netz.ab, ruhe: ruhe[ecke] } };
    }
    const grund = liesTiefe(true).tiefe;
    return { grund, lies: () => liesTiefe(false) };
  }
  // Vor dem ersten Mixerbild steht das Gerüst in Bindung. Auch die
  // Hilfsknochen des Schneiderärmels sind schon aktualisiert.
  const paare = { linksLeib: paar(1, 0), rechtsLeib: paar(2, 0), linksRechts: paar(1, 2), rechtsLinks: paar(2, 1) };
  const grund = Object.fromEntries(Object.entries(paare).map(([k, p]) => [k, p.grund]));
  const d = new T.Triangle(), innenbox = new T.Box3();
  // Tiefe im Quader ist der kürzeste Weg zu einer Wand. Halbierung
  // findet auch das tiefste Stück einer Kante ohne Ecke in der Platte.
  function plattentiefe(platte: T.Box3) {
    let tief = 0;
    for (let i = 0; i < alle.length; i += 3) {
      const a = punkte[alle[i]], b = punkte[alle[i + 1]], c = punkte[alle[i + 2]];
      if (Math.min(a.y, b.y, c.y) >= platte.max.y || Math.max(a.y, b.y, c.y) <= platte.min.y ||
          Math.min(a.z, b.z, c.z) >= platte.max.z) continue;
      d.set(a, b, c);
      if (!innenbox.copy(platte).expandByScalar(-tief).intersectsTriangle(d)) continue;
      let oben = (platte.max.y - platte.min.y) / 2;
      while (oben - tief > .000001) {
        const mitte = (oben + tief) / 2;
        if (innenbox.copy(platte).expandByScalar(-mitte).intersectsTriangle(d)) tief = mitte;
        else oben = mitte;
      }
    }
    return tief * 1000;
  }
  return {
    punkte, alle, bindung, grund,
    tiefen(platte?: T.Box3) {
      lies();
      for (const b of baeume) b.refit();
      const paartiefen = Object.fromEntries(Object.entries(paare).map(([k, p]) => [k, p.lies()]));
      return { paartiefen, tisch: platte ? plattentiefe(platte) : 0 };
    },
  };
}

type Haut = ReturnType<typeof hautprobe>;

// Orthogonale Geometrieansicht mit Tiefenpuffer, ohne Materialien oder
// Browser. In jeder Zeile derselbe Maßstab für Vorlage, Gerüst und Haut.
function tafel(titel: string, quelle: Bild[], platte?: T.Box3) {
  const spalte = 264, zeile = 310, oben = 82, rand = 86;
  const width = rand + spalte * 6, height = oben + zeile * 10;
  const raster = Buffer.alloc(width * height, 255);
  const tiefe = new Float32Array(zeile * spalte);
  const svg = [`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" font-size="16" fill="#243342">
    <text x="15" y="26">${titel} · rechts rot, links blau · Zeit im Clip</text>`];
  const y0 = Math.min(...quelle.flatMap(q => seiten.map(s => q.orte['ball_' + s].y))) + FIGUR.gang.sohle.ballenHoch;
  const skala = Math.min(139, ...quelle.map(q => (spalte / 2 - 22) /
    Math.max(...Object.values(q.orte).map(p => Math.max(Math.abs(p.x), Math.abs(p.z))))));
  for (let k = 0; k < 6; k++) svg.push(`<text x="${rand + (k + .5) * spalte}" y="62" text-anchor="middle">${k < 3 ? 'Front' : 'Seite'} · ${['BVH', 'Ziel', 'Netz'][k % 3]}</text>`);
  return {
    reihe(i: number, t: number, q: Orte, p: Orte, haut: Haut) {
      const y = oben + i * zeile, basis = y + zeile - 21;
      svg.push(`<text x="12" y="${y + 22}">${t.toFixed(2)} s</text><path d="M${rand} ${basis}h${6 * spalte}" stroke="#cdd7de"/>`);
      for (const seite of [false, true]) {
        const x = rand + (seite ? 3 : 0) * spalte;
        const u = (a: T.Vector3) => spalte / 2 - (seite ? a.z : a.x) * skala;
        if (platte) {
          const von = Math.max(0, u(platte.max)), bis = Math.min(spalte, u(platte.min));
          const h = basis - (platte.max.y + .0005) * skala;
          for (const k of [1, 2]) svg.push(`<path d="M${x + k * spalte + von} ${h}h${bis - von}" stroke="#996331" stroke-dasharray="4 2"/>`);
        }
        for (const orte of [q, p]) {
          const linie = (kette: string[], farbe: string) => {
            const weg = kette.map(k => {
              const a = orte[k];
              return [x + u(a) + (orte === p ? spalte : 0), basis - (a.y - (orte === q ? y0 : 0)) * skala].join(',');
            }).join(' ');
            svg.push(`<polyline points="${weg}" fill="none" stroke="${farbe}" stroke-width="2.5" stroke-linejoin="round"/>`);
          };
          linie(mitte, '#253647');
          for (const s of seiten) {
            const farbe = s === 'l' ? '#1251d5' : '#cc2828';
            linie(['spine_03', ...['clavicle', ...arm].map(k => k + '_' + s)], farbe);
            linie(['pelvis', ...beine.map(k => k + '_' + s)], farbe);
          }
        }
        tiefe.fill(-Infinity);
        const bild = haut.punkte.map(a => new T.Vector3(u(a), basis - y - skala * a.y, seite ? a.x : -a.z));
        const dreieck = new T.Triangle(), punkt = v(), w = v();
        for (let j = 0; j < haut.alle.length; j += 3) {
          const a = bild[haut.alle[j]], b = bild[haut.alle[j + 1]], c = bild[haut.alle[j + 2]];
          const z1 = a.z, z2 = b.z, z3 = c.z;
          dreieck.set(a, b, c);
          dreieck.a.z = dreieck.b.z = dreieck.c.z = 0;
          const rechts = Math.min(spalte - 1, Math.max(a.x, b.x, c.x)), unten = Math.min(zeile - 1, Math.max(a.y, b.y, c.y));
          for (let py = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))); py <= unten; py++) {
            for (let px = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); px <= rechts; px++) {
              if (!dreieck.getBarycoord(punkt.set(px, py, 0), w) || Math.min(w.x, w.y, w.z) < 0) continue;
              const z = z1 * w.x + z2 * w.y + z3 * w.z, at = py * spalte + px;
              if (z <= tiefe[at]) continue;
              tiefe[at] = z;
              raster[(y + py) * width + x + 2 * spalte + px] = T.MathUtils.clamp(126 + 168 * z, 32, 217);
            }
          }
        }
      }
    },
    async schreibe(pfad: string) {
      const { default: sharp } = await import('sharp');
      const bild = sharp(raster, { raw: { width, height, channels: 1 } }).toColourspace('srgb');
      await bild.composite([{ input: Buffer.from(svg.join('') + '</svg>') }]).png().toFile(pfad);
    },
  };
}

pruefeTiefenmesser();
const args = process.argv.slice(2);
const schneider = args.includes('--schneider'), fern = args.includes('--fern'), innen = !args.includes('--draussen');
const bilder = args.includes('--bilder');
const pfad = '.cache/bilder/D1711';
mkdirSync(pfad, { recursive: true });
const ziel = mkdtempSync(pfad + '/vergleich-');
const datei = Uint8Array.from(readFileSync('public/figuren/held/lebendig.bin'));
const daten = liesClips(datei.buffer);
const quellen = new Map<string, Bild[]>();
type Bewegung = ReturnType<ReturnType<typeof bewegungsprobe>['ergebnis']>;
const standfenster = new Map<string, Bewegung>();
const protokoll = [
  '# D1711 · Vorlage und Bewohner', '',
  `${innen ? 'Drinnen' : 'Draußen'} · ${fern ? 'Fernmodell' : 'Nahmodell'} · schneider=${+schneider} · ${datei.byteLength} Byte`, '',
  'Alle 30-Hz-Schlüssel einschließlich Endpunkt. Drehung ist der räumliche Quaternionenabstand gegen die BVH-Drehung auf der T-Bindung, einschließlich Drall. Richtung vergleicht zusätzlich die gemessenen Segmentachsen. Hand bis zum Mittelfingeransatz gegen die Handachse der Aufnahme. Die Armgrenze gilt für beide Maße und beide Seiten. Siehe zahlen.json für Maxima je Gelenk und Zeitpunkt in Clipsekunden.', '',
  handbeleg(), '',
  'Tor je Abschnitt gemäß D1711 mit höchstens 12° für Oberarm, Unterarm und Hand, mindestens einem Bodenkontakt, höchstens 20 mm Rutschen, höchstens 5 mm zusätzlicher Eindringtiefe je Ecke gegenüber der Bindung und keiner Durchdringung der Platte. Die gestrichelte Linie markiert die Plattenoberkante.', '',
  'Ferse und Ballen nach figurlaufzeit.json, Kontakt bis 6 mm über Grund. Rutschen ist die größte horizontale Punktdistanz je Kontakt. Tiefe ist das Einsinken, Luft der größte Abstand der tiefsten Sohle zum Boden. Ebene, ohne Hang, Blick und Wechsel zwischen Abschnitten. Für 40_10b/c/d und 62_11 gilt die Kontaktgrenze von 20 mm auch bei gesperrtem Abschnitt, dann ohne Rückwirkung auf die Spielauswahl.', '',
  'Zehn Netzstichproben je Abschnitt, mit --bilder auch als Tafeln. Arm gegen Leib einschließlich Beine und Kopf, Arme gegeneinander in beiden Richtungen. Mischzone am Ärmel wie D1710 ausgenommen. Innenprobe an Armecken durch zwei gegenläufige Strahlen mit Austritt auf derselben Achse (x, z oder y). Tiefe in mm als kürzester Abstand zur Gegenfläche. Δ ist das größte Plus gegenüber derselben Ecke in Bindung. Offene Ränder, mehrere Lagen und reine Kantenquerungen können der Probe entgehen. Plattentiefe am Hüllquader ohne Werkzeug, 0,5 mm Hautnachgiebigkeit wie D1709. Die BVH ist nur in der Zeichnung auf Ballenhöhe ausgerichtet.', '',
  '| Figur und Abschnitt | Oberarm ° | Unterarm ° | Hand ° | Rutschen mm | Boden mm | Luft mm | Arm–Leib links / rechts mm | Arm–Arm mm | Δ mm | Platte mm | Tor |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|',
];
const laufzeiten = [];
const folgen = [];
const bericht = [];
const spitzen = new Map<string, { grad: number; t: number; id: string; name: string }>();
const ids = args.filter(x => !x.startsWith('--'));
console.log(ziel);
if (datei.byteLength > 1_500_000) process.exitCode = 1;
for (const id of ids.length ? ids : Object.keys(ROH.bewohner)) {
  const beginn = performance.now();
  const { scene, clips } = await ladeStand(id, schneider, fern);
  const kamera = v().set(0, 1, -1), bursche = id === 'dorf-bursche';
  if (bursche) bereiteGelenke(scene);
  const stelle = () => { if (bursche) stelleGelenke(scene, kamera); };
  const haut = hautprobe(scene, stelle), mixer = new T.AnimationMixer(scene);
  const knochen = Object.fromEntries(namen.map(n => [n, scene.getObjectByName(n)!]));
  const tisch = !innen ? undefined : id === 'dorf-wirt' ? { ...TRESEN, hoehe: tresenhoehe(schneider), breite: 2.12 } : id === 'dorf-schmied' ? WERKBANK : undefined;
  // Ausstattung der Schenke/Schmiede, Halbdrehung zwischen Raum und Figur.
  const platte = tisch && new T.Box3(
    new T.Vector3(-tisch.breite / 2, tisch.hoehe - .068, -tisch.mitte - tisch.tiefe / 2),
    new T.Vector3(tisch.breite / 2, tisch.hoehe - .0005, -tisch.mitte + tisch.tiefe / 2));
  const liste = auswahl(id, innen);
  if (!liste.length) throw Error('Keine Aufnahmen für ' + id);
  const kontakte = ['40_10b', '40_10c', '40_10d', '62_11'];
  const zusatz = kontakte.filter(name => !liste.includes(name));
  const abschnitte = [...liste, ...zusatz];
  const bank = [...lebendigClips(daten, scene, clips, liste, tisch?.hoehe), ...lebendigClips(daten, scene, clips, zusatz)];
  // Dieselbe Werkzeug- und Kontaktfreigabe wie in der Stube. Die lokalen
  // GLB-Dateien liegen ohne Browser vor, die Bilddaten sind hier entbehrlich.
  const werk = innen && id === 'dorf-schmied' ? await ladeWerkstatt(async art => {
    const lader = new GLTFLoader();
    lader.register(parser => {
      parser.loadTextureImage = async () => new T.Texture();
      return { name: 'Werkzeugprobe' };
    });
    const bytes = Uint8Array.from(readFileSync('public/stuben/' + art + '.glb'));
    return (await lader.parseAsync(bytes.buffer, '')).scene;
  }) : undefined;
  const fehlt = new Set(liste.filter(name => werk && !werk.erlaubt(name)));
  const spiel = baueAufnahme(daten, scene, clips, id, innen, tisch?.hoehe, werk);
  if (!spiel) throw Error('Keine spielbare Folge für ' + id);
  const grund = haut.grund;
  const p: Orte = Object.fromEntries(namen.map(k => [k, v()]));
  const mass = v(), ist = new T.Quaternion(), soll = new T.Quaternion();
  const paar = (l: number, r: number) => runde(l) + ' / ' + runde(r);
  protokoll.push(`| ${id} · Bindung | | | | | | | ${paar(grund.linksLeib, grund.rechtsLeib)} | ${runde(Math.max(grund.linksRechts, grund.rechtsLinks))} | 0 | | Bezug |`);
  let geprueft = 0, bestanden = 0, kontakteOk = true;
  for (const name of abschnitte) {
    const clip = bank.find(c => c.name === name);
    if (!clip?.validate()) throw Error(id + ' ungültiger Clip ' + name);
    const sperre = zusatz.includes(name) ? 'nur Kontaktprobe' : sperrgrund(id, name, innen) ??
      (fehlt.has(name) ? 'Werkzeugmodell fehlt' : !tischErreichbar(clip) ? 'Tischauflage außerhalb der Reichweite'
        : !platzfest(clip) ? 'Abstand zum Platz ≥ 0,35 m' : werk && !werk.erlaubt(name) ? 'Kein erreichbarer Werkstückkontakt' : undefined);
    const spielbar = !sperre;
    const q: Bild[] = quellen.get(name) ?? vorlage(name);
    quellen.set(name, q);
    if (q.length !== Math.round(30 * clip.duration) + 1) throw Error('Zeitachse ' + name);
    if (/^40_1[01]/.test(name) && spielbar && !standfenster.has(name)) {
      const probe = bewegungsprobe(daten.hz);
      for (const { orte, delta } of q) probe.lies(orte.pelvis, delta.pelvis, delta.spine_03, delta.Head);
      standfenster.set(name, probe.ergebnis());
    }
    const fenster = standfenster.get(name);
    const ruhig = !fenster || (fenster.sekunden >= 2 && fenster.sekunden <= 5 && fenster.wegM < .25 &&
      fenster.becken.p95 < 40 && fenster.kopf.p95 < 60);
    const blatt = bilder ? tafel(id + ' · ' + name, q, platte) : undefined;
    const stichprobe = Array.from({ length: 10 }, (_, j) => Math.round(j * (q.length - 1) / 9));
    const boden = bodenprobe();
    const winkel: Record<string, { grad: number; t: number }> = {};
    const max = { linksLeib: 0, rechtsLeib: 0, arme: 0, mehr: 0, tisch: 0 };
    const schnitte = [];
    mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play().clampWhenFinished = true;
    for (const [i, bild] of q.entries()) {
      const t = i / 30;
      mixer.setTime(t);
      stelle();
      scene.updateMatrixWorld(true);
      for (const k of namen) p[k].setFromMatrixPosition(knochen[k].matrixWorld);
      boden.lese(p, t);
      function merke(k: string, w: number) {
        if (!Number.isFinite(w)) throw Error('Ungültiger Winkel ' + k);
        if (!winkel[k] || w > winkel[k].grad) winkel[k] = { grad: w, t };
      }
      for (const [k, delta] of Object.entries(bild.delta)) {
        soll.multiplyQuaternions(delta, haut.bindung.get(k)!.dreh).normalize();
        knochen[k].matrixWorld.decompose(p[k], ist, mass);
        merke(k, grad(soll.angleTo(ist.normalize())));
      }
      for (const s of seiten) for (const [j, teil] of arm.slice(0, -1).entries()) {
        const k = teil + '_' + s, ende = arm[j + 1] + '_' + s;
        const richtung = (o: Orte) => v().subVectors(o[ende], o[k]);
        merke(k + '_richtung', grad(richtung(p).angleTo(richtung(bild.orte))));
      }
      const j = stichprobe.indexOf(i);
      if (j === -1 || (!spielbar && !bilder)) continue;
      const { paartiefen, tisch } = haut.tiefen(platte);
      schnitte.push({ t, paartiefen, tisch });
      max.linksLeib = Math.max(max.linksLeib, paartiefen.linksLeib.tiefe);
      max.rechtsLeib = Math.max(max.rechtsLeib, paartiefen.rechtsLeib.tiefe);
      max.arme = Math.max(max.arme, paartiefen.linksRechts.tiefe, paartiefen.rechtsLinks.tiefe);
      max.mehr = Math.max(max.mehr, ...Object.values(paartiefen).map(p => p.mehr));
      max.tisch = Math.max(max.tisch, tisch);
      blatt?.reihe(j, t, bild.orte, p, haut);
    }
    mixer.stopAllAction();
    mixer.uncacheClip(clip);
    const werte = boden.ergebnis();
    const arme = arm.slice(0, -1).map(k => Math.max(...seiten.flatMap(s =>
      [winkel[k + '_' + s].grad, winkel[k + '_' + s + '_richtung'].grad])));
    if (spielbar) for (const [k, w] of Object.entries(winkel)) {
      if (w.grad > (spitzen.get(k)?.grad ?? -1)) spitzen.set(k, { ...w, id, name });
    }
    const kontaktOk = werte.kontakte > 0 && werte.rutschenMm <= 20;
    if (kontakte.includes(name) && !kontaktOk) kontakteOk = false;
    const ok = spielbar && ruhig && Math.max(...arme) <= 12 && kontaktOk && max.mehr <= 5 && max.tisch === 0;
    if (spielbar) {
      geprueft++;
      if (ok) bestanden++;
      else process.exitCode = 1;
    }
    const bild = id + '-' + name + '.png';
    if (blatt) await blatt.schreibe(ziel + '/' + bild);
    const titel = id + ' · ' + name;
    const zusatzstatus = kontakte.includes(name) ? ' · Kontakt ' + (kontaktOk ? 'ja' : 'nein') : '';
    const status = spielbar ? (ok ? 'ja' : 'nein') : 'gesperrt · ' + sperre + zusatzstatus;
    const netz = schnitte.length ? [paar(max.linksLeib, max.rechtsLeib), runde(max.arme), runde(max.mehr), runde(max.tisch)].join(' | ') : '— | — | — | —';
    const zeile = `| ${blatt ? '[' + titel + '](' + bild + ')' : titel} | ${[...arme, werte.rutschenMm, werte.bodentiefeMm, werte.bodenluftMm].map(runde).join(' | ')} | ${netz} | ${status} |`;
    console.log(zeile);
    protokoll.push(zeile);
    bericht.push({ id, name, bild: blatt ? bild : undefined, ok, spielbar, sperre, kontaktOk, fenster, winkel, grund, schnitte, max: schnitte.length ? max : undefined, ...werte });
  }
  const stand = standfolge(id, spiel, knochen);
  werk?.entsorge();
  const folgeOk = stand.ruheProzent >= 60 && stand.ruheProzent <= 85 && stand.radiusM < ROH.platzradius &&
    stand.pausenS.length > 0 && Math.min(...stand.pausenS) >= ROH.ruheMin;
  const sekunden = (performance.now() - beginn) / 1000;
  const tor = folgeOk && kontakteOk && geprueft >= ROH.mindestens && bestanden === geprueft && datei.byteLength <= 1_500_000 && (bilder || sekunden < 60);
  if (!tor) process.exitCode = 1;
  folgen.push({ ...stand, folgeOk, kontakteOk, tor, laufzeitS: sekunden });
  laufzeiten.push(`| ${id} | ${bestanden} / ${geprueft} | ${abschnitte.length - geprueft} | ${runde(sekunden)} | ${tor ? 'ja' : 'nein'} |`);
}
protokoll.push('', '## Standfenster aus CMU 40', '',
  'Je freigegebenem Schnitt im Originaltempo 2 bis 5 s, räumlicher Hüftweg nach Skalierung auf die Referenzbeinlänge aus D1331 unter 0,25 m, 95. Perzentil der Weltdrehung am Becken unter 40°/s, am Kopf unter 60°/s.', '',
  '| Schnitt | Dauer s | Hüftweg m | Becken P95 °/s | Kopf P95 °/s |', '|---|---:|---:|---:|---:|');
for (const [name, a] of standfenster) {
  protokoll.push(`| ${name} | ${[a.sekunden, a.wegM, a.becken.p95, a.kopf.p95].map(runde).join(' | ')} |`);
}
protokoll.push('', '## 90 s Stand je Figur', '',
  'Spielabfolge bei 30 Hz ohne Gegenüber, einschließlich aller Überblendungen. Draußen 1 s Vorlauf zur Übernahme vom Tagesgang. 60 bis 85 % Ruhe nach Mischgewicht, zwischen zwei Gesten mindestens 5 s reine Ruhe, Platzradius unter 0,35 m. Hüftweg räumlich und in der Bodenebene, Radius vom Platz in der Bodenebene. 95. Perzentil der räumlichen Drehgeschwindigkeit in der Welt, Rang aufgerundet. Die zusätzliche Rutschprobe über die Nähte hinweg steht neben dem Tor je Abschnitt. Zeiten und Spitzen in folgen.json.', '',
  '| Figur | Ruhe % | Kürzeste Pause s | Hüftweg m | Bodenweg m | Radius m | Becken P95 °/s | Brust P95 °/s | Kopf P95 °/s | Rutschen inkl. Nähte mm | Ruhe und Radius |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
for (const a of folgen) {
  const zeile = `| ${a.id} | ${[a.ruheProzent, a.pausenS.length ? Math.min(...a.pausenS) : 0, a.wegM, a.wegBodenM, a.radiusM, a.becken.p95, a.brust.p95, a.kopf.p95, a.rutschenMm].map(runde).join(' | ')} | ${a.folgeOk ? 'ja' : 'nein'} |`;
  protokoll.push(zeile);
  console.log(zeile);
}
protokoll.push('', '## Tor je Figur', '', 'Mindestens ' + ROH.mindestens + ' spielbare Abschnitte, alle bestanden, Kontaktproben und 90-s-Folge bestanden, Paket bis 1.500.000 Byte. Im Standardlauf unter 60 s je Figur einschließlich Laden. Mit --bilder schließt die Laufzeit die Tafeln ein und hat keine Grenze. Bereits gelesene Vorlagen werden geteilt. Gesperrte Abschnitte stehen zum Vergleich im Bericht, ihre Netzprobe läuft nur mit --bilder.', '',
  '| Figur | Bestanden / spielbar | Gesperrt | Sekunden | Tor |', '|---|---:|---:|---:|---|', ...laufzeiten);
protokoll.push('', '## Größte Abweichung je Gelenk in den spielbaren Abschnitten', '',
  '| Gelenk | Grad | Figur | Abschnitt | Sekunde |', '|---|---:|---|---|---:|');
for (const [k, w] of spitzen) {
  protokoll.push(`| ${k} | ${runde(w.grad)} | ${w.id} | ${w.name} | ${runde(w.t)} |`);
}
writeFileSync(ziel + '/zahlen.json', JSON.stringify(bericht, null, 2) + '\n');
writeFileSync(ziel + '/folgen.json', JSON.stringify(folgen, null, 2) + '\n');
writeFileSync(ziel + '/Bericht.md', protokoll.join('\n') + '\n');
