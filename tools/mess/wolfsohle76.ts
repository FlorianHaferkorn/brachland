/** D1057 · Nur die Leitung unter M1-Sperre. Reiner Walk des feinen K7 auf y=0.
 * Der kleinste signierte Abstand eines Dreiecks zur Ebene wird an mindestens
 * einer Ecke erreicht. Messung am verformten Nahnetz, keine Kontaktkraft. */
import assert from 'node:assert/strict';
import { Matrix4, SkinnedMesh, Triangle, Vector3 } from 'three';
import type { gangbilanz } from '../../src/world/gangprobe.js';
import { lade } from '../../tests/tierlader.js';
import { mitVideoclips } from '../../src/spieler/videoclips.js';
import { ansatz, zehenprobe } from './wolfzehe90.js';
import { kontaktprobe } from './wolfkontakt108.js';
import { profilFFL } from './wolfprofil320.js';

type Bild = Parameters<typeof gangbilanz>[0][number];
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?tierfein=1&gangprobe=vergleich') });
const { WOLF_IM_SPIEL: art, WOLF_K7_FEIN } = await import('../../src/world/wolf-bewegung.js');
const { baueGelenktier } = await import('../../src/world/gelenktier.js');
assert.equal(art, WOLF_K7_FEIN);
assert.equal(art.datei, '/creatures/k7-wolf-fein.glb');
assert.equal(art.clips, '/creatures/k7-wolf-video.glb');
assert.equal(art.schrittKontakt, undefined);
assert.equal(art.sohlen, undefined);
for (const n of ['k7-wolf-fein', 'k7-wolf-video']) assert.equal(process.env[n], undefined, 'Fremder Modellpfad: ' + n);
const modell = await lade('k7-wolf-fein'), video = await lade('k7-wolf-video');
const walk = modell.animations.find(c => c.name === 'Walk');
assert.ok(walk && walk.duration > 0);
modell.animations = mitVideoclips(modell.animations, video.animations);
assert.equal(modell.animations.find(c => c.name === 'Walk'), walk);
const wolf = baueGelenktier(art, modell, () => 0, false), spur = wolf.pruefeGang('vergleich');
assert.ok(spur);
const laeufe = art.laeufe!;
assert.deepEqual(spur.knoten.slice(1), ['FFL', 'FFBL', 'FFR', 'FFBR']);
assert.deepEqual(laeufe.map(l => l.pfote), spur.knoten.slice(1));
const band = .0001; // m, wie wolffeingang.ts und D859
const mitAbrollen = process.argv.includes('--abrollen');
const mitKontakt = process.argv.includes('--kontakt');
const mitBallen = process.argv.includes('--ballen');
const mitProfil = process.argv.includes('--profil');
const zustand = (y: number) => y < -band ? 'Schnitt' : y > band ? 'Luft' : 'Band';

// wolffein.mjs: Haut mit Mischgewichten bis zum unteren Lauf, Krallen starr
// an FF. Haare sind Karten. Keine Ecke mit unklarer Zuordnung darf aufliegen.
function bindung(name: 'Fell' | 'Glanz') {
  const netz = wolf.objekt.getObjectByName(name);
  assert.ok(netz instanceof SkinnedMesh && netz.visible && netz.geometry.index);
  const { skinIndex, skinWeight } = netz.geometry.attributes;
  const lauf = netz.skeleton.bones.map(b => laeufe.findIndex(l =>
    b.name === l.pfote || (name === 'Fell' && (b.name === l.fuss || b.name === l.gelenke.at(-1)))));
  const listen = laeufe.map((): number[] => []), rest: number[] = [];
  for (const i of new Set<number>(netz.geometry.index.array)) {
    const pfoten = new Set<number>();
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const j = lauf[skinIndex.getComponent(i, k)], w = skinWeight.getComponent(i, k);
      if (j < 0 || !w) continue;
      if (name === 'Glanz') assert.equal(w, 1, 'Kralle nicht starr gebunden');
      pfoten.add(j);
    }
    if (pfoten.size === 1) {
      const [j] = pfoten;
      listen[j].push(i);
    } else rest.push(i);
  }
  assert.ok(listen.every(l => l.length > 0), name + ' fehlt an einer Pfote');
  const punkt = new Vector3();
  const bindepunkt = (i: number) => new Vector3().fromBufferAttribute(netz.geometry.attributes.position, i).applyMatrix4(netz.bindMatrix);
  const vorOrte = mitAbrollen ? laeufe.map(() => new Map<number, Vector3>()) : undefined;
  return { name, netz, listen, rest, bindepunkt, vorOrte, index: netz.geometry.index.array, vorY: new Float64Array(skinIndex.count),
    ort: (i: number) => netz.getVertexPosition(i, punkt).applyMatrix4(netz.matrixWorld) };
}
const haut = bindung('Fell'), krallen = bindung('Glanz');

// Vier einzelne Stränge je Pfote (wolffein.mjs:332–337). Größte Sehne
// je Kralle im gepackten Netz, keine geschätzte Bogenlänge. Vorn ist −Z.
function bindelage(j: number) {
  const ecken = krallen.listen[j], idx = krallen.index;
  const gruppe = new Map(ecken.map(i => [i, i]));
  const wurzel = (i: number): number => gruppe.get(i) === i ? i : wurzel(gruppe.get(i)!);
  for (let k = 0; k < idx.length; k += 3) {
    if (!gruppe.has(idx[k])) continue;
    assert.ok(gruppe.has(idx[k + 1]) && gruppe.has(idx[k + 2]));
    for (const i of [idx[k + 1], idx[k + 2]]) gruppe.set(wurzel(i), wurzel(idx[k]));
  }
  const teile = new Set(ecken.map(wurzel));
  assert.equal(teile.size, 4);
  const gruppen = [...teile].map(g => ecken.filter(i => wurzel(i) === g));
  const sehnenMm = gruppen.map(gruppe => {
    const p = gruppe.map(krallen.bindepunkt);
    return 1000 * Math.max(...p.flatMap(a => p.map(b => a.distanceTo(b))));
  });
  const rand = (t: typeof haut) => {
    const p = t.listen[j].map(t.bindepunkt);
    return { untenMm: 1000 * Math.min(...p.map(v => v.y)), vornMm: 1000 * Math.min(...p.map(v => v.z)) };
  };
  const fell = rand(haut), glanz = rand(krallen);
  return { gruppen, statisch: { sehnenMm, fell, glanz, vorstandMm: fell.vornMm - glanz.vornMm, unterstandMm: fell.untenMm - glanz.untenMm } };
}

const bindungen = laeufe.map((_, j) => bindelage(j));
const zehen = process.argv.includes('--zehen')
  ? laeufe.map((l, j) => zehenprobe(l, bindungen[j].gruppen, haut, krallen, band)) : undefined;
const rollen = mitAbrollen ? laeufe.map((_, j) => abrollprobe(j)) : undefined;
const standgrenze = process.argv.includes('--standgrenze') ? standprobe() : undefined;

// Nur diese lokale Gangprobe erweitern. gelenktier.ts ruft vorher() im
// selben zeichne() nach dem Mixer und unmittelbar vor pfoten.halte() auf.
const knotenVorher = spur.vorher;
let aufrufe = 0;
spur.vorher = () => {
  knotenVorher();
  wolf.objekt.updateMatrixWorld(true);
  zehen?.forEach(z => z.vor());
  rollen?.forEach(r => r.vor());
  standgrenze?.vor();
  ursachen?.forEach(u => u.vor());
  for (const t of [haut, krallen]) {
    for (const [j, liste] of t.listen.entries()) {
      const orte = mitAbrollen ? new Map<number, Vector3>() : undefined;
      if (orte && t.vorOrte) t.vorOrte[j] = orte;
      for (const k of liste) {
        const p = t.ort(k);
        t.vorY[k] = p.y;
        orte?.set(k, p.clone());
      }
    }
    for (const k of t.rest) t.vorY[k] = t.ort(k).y;
  }
  aufrufe++;
};
function messe(teil: ReturnType<typeof bindung>, j: number) {
  let y = Infinity, index = -1, vor = Infinity, vorIndex = -1;
  const nah = new Map<number, Vector3>();
  const orte = mitAbrollen || mitKontakt || (mitBallen && teil === haut) || (mitProfil && j === 0)
    ? new Map<number, Vector3>() : undefined;
  for (const i of teil.listen[j]) {
    const p = teil.ort(i);
    orte?.set(i, p.clone());
    if (teil.vorY[i] < vor) { vor = teil.vorY[i]; vorIndex = i; }
    if (p.y < y) { y = p.y; index = i; }
    if (Math.abs(p.y) <= band) nah.set(i, p.clone());
  }
  assert.ok(Number.isFinite(y) && Number.isFinite(vor));
  return { y, index, nah, orte, vor, vorIndex, vorAmIndex: teil.vorY[index] };
}

// Nur dieselbe Ecke im selben Netz in zwei benachbarten Bildern.
// Bei Schnitt einer Kralle zählt auch die Haut im Band nicht als Aufstand.
type Probe = ReturnType<typeof messe>;
function aufstand(teile: Probe[]) {
  return zustand(Math.min(...teile.map(t => t.y)));
}

// wolfclips.mjs:38–40,70–71: Der Fuß (IK) kippt um die Zehe (FF).
// Die Höhe von FF kommt aus der Gangprobe. Nur die Drehung aus der
// IK-Matrix verwenden, damit die Translation nicht zweimal eingeht.
function fussachse(j: number) {
  const s = krallen.netz.skeleton, lauf = laeufe[j];
  const ff = s.bones.findIndex(b => b.name === lauf.pfote), ik = s.bones.findIndex(b => b.name === lauf.fuss);
  assert.ok(ff >= 0 && ik >= 0);
  assert.equal(s.bones[ff].parent, s.bones[ik]);
  const zehe = new Vector3().setFromMatrixPosition(s.boneInverses[ff].clone().invert());
  const drehung = () => new Matrix4().extractRotation(
    new Matrix4().multiplyMatrices(s.bones[ik].matrixWorld, s.boneInverses[ik]));
  return { zehe, drehung };
}

// Derselbe Standzeitraum auf beiden Seiten von pfoten.halte. Nur eine
// notwendige geometrische Bedingung für die Haut im vorhandenen Bodenband.
// Für einen gemeinsamen Versatz u muss -band <= h+u <= band und k+u >= -band
// gelten. Keine Pose setzen, keine einzelne Ecke zum Standpunkt erklären.
function standprobe() {
  const { zehe, drehung } = fussachse(0);
  let rVor: Matrix4;
  function seite(h: number, k: number, hautId: number, krallenId: number, anker: number, r: Matrix4) {
    const p = krallen.bindepunkt(krallenId), arm = p.clone().sub(zehe);
    const hub = anker - zehe.y, drehen = arm.clone().applyMatrix4(r).y - arm.y;
    const von = Math.max(-band - h, -band - k), bis = band - h;
    return { hautId, krallenId, hautMm: h * 1000, kralleMm: k * 1000, ankerMm: anker * 1000,
      nickGrad: Math.atan2(-r.elements[9], r.elements[10]) * 180 / Math.PI,
      bindungMm: p.y * 1000, hubMm: hub * 1000, drehungMm: drehen * 1000,
      restMm: (k - p.y - hub - drehen) * 1000, haut: zustand(h), kralle: zustand(k),
      exakt: h <= k, imBand: von <= bis, nurHub: Math.max(0, von) <= bis,
      vonMm: von * 1000, bisMm: bis * 1000, fehlMm: Math.max(0, von - bis) * 1000 };
  }
  type Lage = ReturnType<typeof seite>;
  const bilder: { bild: number; phase: number; fest: boolean; vor: Lage; nach: Lage;
    deltaHautMm: number; deltaKralleMm: number }[] = [];
  function seitenbilanz(seite: 'vor' | 'nach') {
    const reihe = bilder.map(b => b[seite]);
    const anzahl = (test: (p: Lage) => boolean) => reihe.filter(test).length;
    const lagen = (netz: 'haut' | 'kralle') => ({
      luft: anzahl(p => p[netz] === 'Luft'), band: anzahl(p => p[netz] === 'Band'),
      schnitt: anzahl(p => p[netz] === 'Schnitt'),
    });
    return { haut: lagen('haut'), kralle: lagen('kralle'), exakt: anzahl(p => p.exakt),
      imBand: anzahl(p => p.imBand), nurHub: anzahl(p => p.nurHub),
      unvereinbar: anzahl(p => !p.imBand), fehlMaxMm: Math.max(...reihe.map(p => p.fehlMm)) };
  }
  return {
    vor() { rVor = drehung(); },
    bild(bild: number, phase: number, b: Bild, [h, k]: Probe[]) {
      if (!b.stand[0]) return;
      const vor = seite(h.vor, k.vor, h.vorIndex, k.vorIndex, b.vorher[1][1], rVor);
      const nach = seite(h.y, k.y, h.index, k.index, b.nachher[1][1], drehung());
      // Änderungen immer an denselben nachher tiefsten Ecken.
      bilder.push({ bild, phase, fest: b.fest[0], vor, nach,
        deltaHautMm: (h.y - h.vorAmIndex) * 1000, deltaKralleMm: (k.y - k.vorAmIndex) * 1000 });
    },
    bilanz() {
      assert.ok(bilder.length && bilder.some(b => b.bild === 155));
      return { pfote: laeufe[0].pfote, anzahl: bilder.length, vor: seitenbilanz('vor'), nach: seitenbilanz('nach'),
        neu: bilder.filter(b => b.vor.kralle !== 'Schnitt' && b.nach.kralle === 'Schnitt').length,
        behoben: bilder.filter(b => b.vor.kralle === 'Schnitt' && b.nach.kralle !== 'Schnitt').length,
        wechsel: bilder.filter(b => b.vor.imBand !== b.nach.imBand).length, bilder };
    },
  };
}

function abrollprobe(j: number) {
  const { zehe, drehung } = fussachse(j);
  let vor: Matrix4;
  const seiten = ['vorher', 'nachher'] as const;
  function aufnahme(bild: number, phase: number, b: Bild, teile: Probe[]) {
    const pose = (seite: typeof seiten[number]) => {
      const roh = seite === 'vorher';
      const orte = roh ? [haut.vorOrte![j], krallen.vorOrte![j]] : teile.map(t => t.orte!);
      const min = teile.map(t => roh ? t.vor : t.y);
      return { orte, min, lage: zustand(Math.min(...min)), ffY: b[seite][j + 1][1], r: roh ? vor : drehung() };
    };
    return { bild, phase, fest: b.fest[j], ids: teile.map(t => t.index), vorher: pose('vorher'), nachher: pose('nachher') };
  }
  type Stand = ReturnType<typeof aufnahme>;
  const xz = (p: Vector3, q: Vector3) => 1000 * Math.hypot(p.x - q.x, p.z - q.z);
  // Schnitt zählt für die Tiefenanalyse, niemals als belastbares Schlupfpaar.
  const schlupf = [haut, krallen].map(t => ({ netz: t.name, eckenpaare: 0,
    maxVorMm: null as number | null, maxNachMm: null as number | null }));
  function vergleiche(a: Stand, b: Stand) {
    if (seiten.some(s => a[s].lage !== 'Band' || b[s].lage !== 'Band')) return;
    schlupf.forEach((n, k) => {
      for (const [i, p] of a.nachher.orte[k]) {
        const q = b.nachher.orte[k].get(i)!, u = a.vorher.orte[k].get(i)!, v = b.vorher.orte[k].get(i)!;
        if ([p, q, u, v].some(o => Math.abs(o.y) > band)) continue;
        n.eckenpaare++;
        n.maxVorMm = Math.max(n.maxVorMm ?? 0, xz(u, v));
        n.maxNachMm = Math.max(n.maxNachMm ?? 0, xz(p, q));
      }
    });
  }
  // Durchgehend dieselben beiden Ecken des tiefsten Krallenbildes nach
  // Führung. Die momentanen Minima separat ausgeben, auch beim Indexwechsel.
  function abschnitt(start: Stand, tief: Stand, ende: Stand, luft?: Stand) {
    const [fell, kralle] = tief.ids, p = krallen.bindepunkt(kralle), arm = p.clone().sub(zehe);
    function punkt(b: Stand) {
      function wert(seite: typeof seiten[number]) {
        const { orte, ffY, r, min, lage } = b[seite], a = start[seite];
        const f = orte[0].get(fell)!, k = orte[1].get(kralle)!;
        const hub = ffY - zehe.y, dreh = arm.clone().applyMatrix4(r).y - arm.y;
        const nick = Math.atan2(-r.elements[9], r.elements[10]); // vorn = −Z
        const nickAnteil = (Math.cos(nick) - 1) * arm.y - Math.sin(nick) * arm.z;
        return { lage, minFellMm: min[0] * 1000, minKralleMm: min[1] * 1000,
          fellMm: f.y * 1000, kralleMm: k.y * 1000, ankerMm: ffY * 1000, hubMm: hub * 1000,
          fussGrad: nick * 180 / Math.PI, drehungMm: dreh * 1000, davonNickMm: nickAnteil * 1000,
          restMm: (k.y - p.y - hub - dreh) * 1000,
          fellVersatzXZMm: xz(f, a.orte[0].get(fell)!), krallenVersatzXZMm: xz(k, a.orte[1].get(kralle)!) };
      }
      return { bild: b.bild, phase: b.phase, fest: b.fest, vorher: wert('vorher'), nachher: wert('nachher') };
    }
    const ab = punkt(start), minimum = punkt(tief);
    const seitBeginn = seiten.map(seite => {
      const a = ab[seite], b = minimum[seite];
      return { seite, ankerMm: b.ankerMm - a.ankerMm, drehungMm: b.drehungMm - a.drehungMm,
        restMm: b.restMm - a.restMm, kralleMm: b.kralleMm - a.kralleMm, fellMm: b.fellMm - a.fellMm };
    });
    return { fell, kralle, bindungMm: p.y * 1000, ab, minimum, seitBeginn, bis: punkt(ende),
      ersteLuft: luft ? punkt(luft) : null };
  }
  const zeiten: ReturnType<typeof abschnitt>[] = [];
  let zuletzt: Stand | undefined, aktiv: { start: Stand; tief: Stand } | undefined;
  return {
    vor() { vor = drehung(); },
    nach(i: number, phase: number, b: Bild, teile: Probe[]) {
      const jetzt = aufnahme(i, phase, b, teile);
      if (zuletzt) vergleiche(zuletzt, jetzt);
      if (jetzt.nachher.lage !== 'Luft') {
        aktiv ??= { start: jetzt, tief: jetzt };
        if (jetzt.nachher.min[1] < aktiv.tief.nachher.min[1]) aktiv.tief = jetzt;
      } else if (aktiv && zuletzt) {
        zeiten.push(abschnitt(aktiv.start, aktiv.tief, zuletzt, jetzt));
        aktiv = undefined;
      }
      zuletzt = jetzt;
    },
    bilanz: () => ({ schlupf, zeiten: aktiv && zuletzt
      ? [...zeiten, abschnitt(aktiv.start, aktiv.tief, zuletzt)] : zeiten }),
  };
}

// M1 wolfkontakt108-leitung.log, pfoten[].tief: feste Ecken des gepackten
// Walk, jeweils Fell und Glanz. Bei geänderten Indizes keine Ersatzecke wählen.
const referenz: Record<string, [number, number]> = {
  FFL: [5279, 88], FFBL: [7602, 148], FFR: [5750, 268], FFBR: [8125, 447],
};

// Erst nach der Bodenanpassung (gelenktier.ts:292–319) umschließt die
// Gangprobe den Pfotenhalt. Dieselben zwei Ecken von 301, keine angenommene
// Lastfläche. Positiver Abstand bedeutet Kralle unter der Haut.
function ursachenprobe(j: number) {
  const lauf = laeufe[j], [f, k] = referenz[lauf.pfote], s = krallen.netz.skeleton;
  const ff = s.bones.findIndex(b => b.name === lauf.pfote), ik = s.bones.findIndex(b => b.name === lauf.fuss);
  assert.ok(ff >= 0 && ik >= 0);
  assert.equal(s.bones[ff].parent, s.bones[ik]);
  const arm = haut.bindepunkt(f).sub(krallen.bindepunkt(k));
  function pose() {
    const r = new Matrix4().extractRotation(new Matrix4().multiplyMatrices(s.bones[ff].matrixWorld, s.boneInverses[ff]));
    const fell = haut.ort(f).y, kralle = krallen.ort(k).y;
    // Translation fällt in der Differenz weg. Rest enthält Mischgewichte
    // der Haut sowie Abweichungen von einer starren Drehung und Rundung.
    const starr = arm.clone().applyMatrix4(r).y;
    return { wurzelMm: wolf.objekt.matrixWorld.elements[13] * 1000, ikMm: s.bones[ik].matrixWorld.elements[13] * 1000,
      zeheMm: s.bones[ff].matrixWorld.elements[13] * 1000, fellMm: fell * 1000, kralleMm: kralle * 1000,
      abstandMm: (fell - kralle) * 1000, drehanteilMm: (starr - arm.y) * 1000, restMm: (fell - kralle - starr) * 1000 };
  }
  let vor: ReturnType<typeof pose>;
  function paar(bild: number, phase: number, fest: boolean, [fell, kralle]: Probe[]) {
    const nach = pose();
    return { bild, phase, fest, vor, nach,
      tiefVor: [fell.vorIndex, kralle.vorIndex], tiefNach: [fell.index, kralle.index],
      delta: { wurzelMm: nach.wurzelMm - vor.wurzelMm, ikMm: nach.ikMm - vor.ikMm,
        zeheMm: nach.zeheMm - vor.zeheMm, fellMm: nach.fellMm - vor.fellMm,
        kralleMm: nach.kralleMm - vor.kralleMm, abstandMm: nach.abstandMm - vor.abstandMm } };
  }
  const nah: ReturnType<typeof paar>[] = [];
  return {
    vor() { vor = pose(); },
    bild(i: number, phase: number, fest: boolean, teile: Probe[]) {
      if (teile.some(t => t.vor <= band || t.y <= band)) nah.push(paar(i, phase, fest, teile));
    },
    bilanz() {
      const groesstes = (wert: (p: ReturnType<typeof paar>) => number) =>
        nah.reduce<ReturnType<typeof paar> | null>((a, b) => !a || wert(b) > wert(a) ? b : a, null);
      return { fell: f, kralle: k, bindungsabstandMm: arm.y * 1000, bodennah: nah.length,
        tiefVor: groesstes(p => -p.vor.kralleMm), tiefNach: groesstes(p => -p.nach.kralleMm),
        groessterZehenhub: groesstes(p => Math.abs(p.delta.zeheMm)),
        groessteAbstandsaenderung: groesstes(p => Math.abs(p.delta.abstandMm)),
        groessterWurzelversatz: groesstes(p => Math.max(Math.abs(p.vor.wurzelMm), Math.abs(p.nach.wurzelMm))) };
    },
  };
}
const ursachen = process.argv.includes('--ursache') ? laeufe.map((_, j) => ursachenprobe(j)) : undefined;

function hautanteile(t: typeof haut, index: number) {
  const { skinIndex, skinWeight } = t.netz.geometry.attributes;
  const gewichte: Record<string, number> = {};
  for (let k = 0; k < skinIndex.itemSize; k++) {
    const w = skinWeight.getComponent(index, k);
    if (!w) continue;
    const name = t.netz.skeleton.bones[skinIndex.getComponent(index, k)].name;
    gewichte[name] = (gewichte[name] ?? 0) + w;
  }
  return gewichte;
}
function festpunkt(j: number, t: typeof haut, index: number) {
  assert.ok(t.listen[j].includes(index), t.name + ' gehört nicht zur Referenzpfote');
  const gewichte = hautanteile(t, index);
  const spitzenring = t === krallen
    ? bindungen[j].gruppen.map(g => ansatz(krallen, g).spitze.ids).find(r => r.includes(index)) : undefined;
  if (t === krallen) assert.ok(spitzenring, 'Glanzreferenz liegt nicht auf einer Krallenspitze');
  const zeiten: { pfote: string; punkt: string; tiefsteEcke: boolean; von: number; bis: number;
    minMm: number; maxMm: number }[] = [];
  let zuletzt: Vector3 | undefined, paare = 0, schlupfMaxMm: number | null = null;
  return {
    bild(i: number, pfote: string, probe: Probe) {
      const p = t.ort(index), punkt = zustand(p.y), mm = p.y * 1000;
      const tiefsteEcke = p.y === probe.y;
      const a = zeiten.at(-1);
      if (a && a.pfote === pfote && a.punkt === punkt && a.tiefsteEcke === tiefsteEcke) {
        a.bis = i;
        a.minMm = Math.min(a.minMm, mm);
        a.maxMm = Math.max(a.maxMm, mm);
      } else zeiten.push({ pfote, punkt, tiefsteEcke, von: i, bis: i, minMm: mm, maxMm: mm });
      // Eine Fellecke im Band bei schneidender Kralle trägt keinen gültigen Vergleich.
      const jetzt = pfote === 'Band' ? probe.nah.get(index) : undefined;
      if (zuletzt && jetzt) {
        paare++;
        schlupfMaxMm = Math.max(schlupfMaxMm ?? 0, 1000 * Math.hypot(jetzt.x - zuletzt.x, jetzt.z - zuletzt.z));
      }
      zuletzt = jetzt;
    },
    bilanz(tiefIndex: number) {
      assert.equal(index, tiefIndex, 'Walk-Minimum weicht von wolfkontakt108 ab');
      return { netz: t.name, index, gewichte, spitzenring, zeiten, paare, schlupfMaxMm };
    },
  };
}

// Im baryzentrischen Dreieck ist die Höhe linear. Der zweite Schnitt
// mit den Höhen des vorigen Bildes prüft dieselben Materialpunkte beider Bilder.
function bandteil(polygon: Vector3[], hoehen: Vector3) {
  for (const seite of [-1, 1]) {
    const innen: Vector3[] = [];
    for (const [k, a] of polygon.entries()) {
      const b = polygon[(k + 1) % polygon.length];
      const x = seite * a.dot(hoehen) - band, y = seite * b.dot(hoehen) - band;
      if (x <= 0) innen.push(a);
      if ((x < 0 && y > 0) || (x > 0 && y < 0)) innen.push(a.clone().lerp(b, x / (x - y)));
    }
    polygon = innen;
  }
  return polygon;
}

// Nur die Felloberfläche im Messband. Keine Verbindung über Punktkontakt,
// aufgetrennte Atlasnähte oder geschätzte Abstände. Fläche im aktuellen Bild.
function ballenprobe(j: number) {
  const ecken = new Set(haut.listen[j]), dreiecke: number[][] = [], rand: number[][] = [];
  for (let k = 0; k < haut.index.length; k += 3) {
    const ids = [haut.index[k], haut.index[k + 1], haut.index[k + 2]];
    if (ids.every(i => ecken.has(i))) dreiecke.push(ids);
    else if (ids.some(i => ecken.has(i))) rand.push(ids);
  }
  const gewichte: Record<number, Record<string, number>> = {};
  const basis = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  let vorher = new Map<number[], Vector3>();
  function flaechen(orte: Map<number, Vector3>) {
    const jetzt = new Map<number[], Vector3>(), kanten = new Map<string, number>();
    const teile: { ids: number[]; mm2: number; auchZuvorMm2: number }[] = [];
    const gruppe: number[] = [];
    const wurzel = (n: number): number => gruppe[n] === n ? n : wurzel(gruppe[n]);
    for (const ids of dreiecke) {
      const p = ids.map(i => orte.get(i)!);
      if (p.every(v => v.y > band) || p.every(v => v.y < -band)) continue;
      const y = new Vector3(p[0].y, p[1].y, p[2].y);
      const polygon = bandteil(basis, y);
      const ort = (v: Vector3) => new Vector3().addScaledVector(p[0], v.x).addScaledVector(p[1], v.y).addScaledVector(p[2], v.z);
      const flaeche = (punkte: Vector3[]) => {
        const q = punkte.map(ort);
        let m2 = 0;
        for (let k = 2; k < q.length; k++) m2 += new Triangle(q[0], q[k - 1], q[k]).getArea();
        return m2 * 1e6;
      };
      const mm2 = flaeche(polygon);
      if (!mm2) continue;
      const alt = vorher.get(ids), n = teile.length;
      jetzt.set(ids, y);
      teile.push({ ids, mm2, auchZuvorMm2: alt ? flaeche(bandteil(polygon, alt)) : 0 });
      gruppe.push(n);
      for (const [k, a] of ids.entries()) {
        gewichte[a] ??= hautanteile(haut, a);
        const h = (k + 1) % 3, b = ids[h];
        const min = Math.min(p[k].y, p[h].y), max = Math.max(p[k].y, p[h].y);
        if (min === max ? Math.abs(min) > band : min >= band || max <= -band) continue;
        const key = [Math.min(a, b), Math.max(a, b)].join('/');
        const nachbar = kanten.get(key);
        if (nachbar === undefined) kanten.set(key, n);
        else gruppe[wurzel(n)] = wurzel(nachbar);
      }
    }
    vorher = jetzt;
    type Insel = { dreiecke: number[][]; mm2: number; auchZuvorMm2: number };
    const inseln = new Map<number, Insel>();
    teile.forEach((t, n) => {
      const w = wurzel(n);
      const g: Insel = inseln.get(w) ?? { dreiecke: [], mm2: 0, auchZuvorMm2: 0 };
      g.dreiecke.push(t.ids);
      g.mm2 += t.mm2;
      g.auchZuvorMm2 += t.auchZuvorMm2;
      inseln.set(w, g);
    });
    return [...inseln.values()];
  }
  const bilder: { bild: number; fell: string; kralle: string; randUnklar: number; inseln: ReturnType<typeof flaechen> }[] = [];
  return {
    bild(bild: number, [fell, kralle]: Probe[]) {
      if (fell.y > band) { vorher.clear(); return; }
      const orte = fell.orte!;
      const randUnklar = rand.filter(ids => ids.some(i => ecken.has(i) && orte.get(i)!.y <= band)).length;
      bilder.push({ bild, fell: zustand(fell.y), kralle: zustand(kralle.y), randUnklar, inseln: flaechen(orte) });
    },
    bilanz: () => ({ gewichte, bilder }),
  };
}

const pfoten = laeufe.map((l, j) => {
  const { statisch } = bindungen[j];
  const profil = mitProfil && j === 0 ? profilFFL(haut, krallen, bindungen[j].gruppen, i => hautanteile(haut, i)) : undefined;
  const ballen = mitBallen || profil ? ballenprobe(j) : undefined;
  const kontakt = mitKontakt ? kontaktprobe(wolf.objekt, l, band,
    new Set(bindungen[j].gruppen.flatMap(g => ansatz(krallen, g).spitze.ids))) : undefined;
  // Zeitlich zusammenhängende Zustände. Die Minima dürfen beim Abrollen
  // den Index wechseln. Die Höhenänderung dagegen gilt für dieselbe Ecke.
  const netze = [haut, krallen];
  const punkte = ursachen || process.argv.includes('--punkte')
    ? netze.map((t, k) => festpunkt(j, t, referenz[l.pfote][k])) : undefined;
  const vergleich = netze.map(t => ({ netz: t.name, schnittVor: 0, schnittNach: 0,
    neu: 0, behoben: 0, tiefVor: { mm: Infinity, index: -1, bild: -1, phase: 0 },
    beiTiefNach: { phase: 0, bindungMm: 0, clipDeltaMm: 0, vorMm: 0, deltaMm: 0, minimumVorMm: 0, indexVor: -1 },
    zeiten: [] as { art: string; von: number; bis: number; abPhase: number; bisPhase: number;
      vorMinMm: number; nachMinMm: number; deltaMinMm: number; deltaMaxMm: number }[] }));
  let zuvor: Probe[] = [];
  const abschnitte: { art: string; von: number; bis: number; abPhase: number; bisPhase: number }[] = [];
  const tief = [haut, krallen].map(t => ({ netz: t.name, ecken: t.listen[j].length, mm: Infinity, index: -1, bild: -1 }));
  let paare = 0, weit: { netz: string; index: number; abBild: number; mm: number } | null = null;
  return {
    bild(i: number, phase: number, b: Bild) {
      const fest = b.fest[j];
      const teile = [messe(haut, j), messe(krallen, j)];
      if (j === 0) standgrenze?.bild(i, phase, b, teile);
      profil?.bild(i, phase, b.stand[j], fest, teile);
      ursachen?.[j].bild(i, phase, fest, teile);
      ballen?.bild(i, teile);
      punkte?.forEach((p, k) => p.bild(i, aufstand(teile), teile[k]));
      kontakt?.bild(i, phase, fest, b.nachher[j + 1], teile);
      rollen?.[j].nach(i, phase, b, teile);
      zehen?.[j].nach(i, phase, fest, aufstand(teile));
      const art = [fest ? 'Halt' : 'frei', ...teile.map(t => zustand(t.y))].join('/');
      const a = abschnitte.at(-1);
      if (a?.art === art) { a.bis = i; a.bisPhase = phase; }
      else abschnitte.push({ art, von: i, bis: i, abPhase: phase, bisPhase: phase });
      const vergleichbar = zuvor.length > 0 && aufstand(zuvor) === 'Band' && aufstand(teile) === 'Band';
      let paar = false;
      for (const [k, t] of teile.entries()) {
        const m = tief[k];
        const v = vergleich[k], vor = 1000 * t.vor, nach = 1000 * t.y, delta = 1000 * (t.y - t.vorAmIndex);
        if (t.vor < -band) v.schnittVor++;
        if (t.y < -band) v.schnittNach++;
        if (t.vor >= -band && t.y < -band) v.neu++;
        if (t.vor < -band && t.y >= -band) v.behoben++;
        if (vor < v.tiefVor.mm) v.tiefVor = { mm: vor, index: t.vorIndex, bild: i, phase };
        if (nach < m.mm) {
          m.mm = nach; m.index = t.index; m.bild = i;
          const bindungMm = 1000 * netze[k].bindepunkt(t.index).y, vorMm = 1000 * t.vorAmIndex;
          v.beiTiefNach = { phase, bindungMm, clipDeltaMm: vorMm - bindungMm, vorMm,
            deltaMm: delta, minimumVorMm: vor, indexVor: t.vorIndex };
        }
        const wechsel = [fest ? 'Halt' : 'frei', zustand(t.vor), zustand(t.y)].join('/');
        const z = v.zeiten.at(-1);
        if (z?.art === wechsel) {
          z.bis = i; z.bisPhase = phase;
          z.vorMinMm = Math.min(z.vorMinMm, vor); z.nachMinMm = Math.min(z.nachMinMm, nach);
          z.deltaMinMm = Math.min(z.deltaMinMm, delta); z.deltaMaxMm = Math.max(z.deltaMaxMm, delta);
        } else v.zeiten.push({ art: wechsel, von: i, bis: i, abPhase: phase, bisPhase: phase,
          vorMinMm: vor, nachMinMm: nach, deltaMinMm: delta, deltaMaxMm: delta });
        if (!vergleichbar) continue;
        for (const [index, p] of t.nah) {
          const q = zuvor[k].nah.get(index);
          if (!q) continue;
          paar = true;
          const mm = 1000 * Math.hypot(p.x - q.x, p.z - q.z);
          if (!weit || mm > weit.mm) weit = { netz: m.netz, index, abBild: i - 1, mm };
        }
      }
      if (paar) paare++;
      zuvor = teile;
    },
    bilanz: () => ({ pfote: l.pfote, tief, paare, weit, abschnitte, statisch, vergleich, zehen: zehen?.[j].bilanz(),
      abrollen: rollen?.[j].bilanz(), kontakt: kontakt?.bilanz(), punkte: punkte?.map((p, k) => p.bilanz(tief[k].index)),
      ballen: ballen?.bilanz(), ursache: ursachen?.[j].bilanz(), profil: profil?.bilanz() }),
  };
});

// M1 vorprobe303/Wolf.log und pruefung302/Ballen.log. Der erste Ring
// um 5279 ist eine Netznachbarschaft, keine angenommene Standfläche.
function ursprungsprobe() {
  const [f, k] = referenz.FFL, s = krallen.netz.skeleton;
  assert.equal(haut.netz.skeleton, s);
  const ff = s.bones.findIndex(b => b.name === 'FFL');
  assert.ok(ff >= 0);
  const zehe = s.bones[ff];
  assert.equal(zehe.parent?.name, 'IKFrontLegL');
  assert.ok(bindungen[0].gruppen.some(g => ansatz(krallen, g).spitze.ids.includes(k)));
  const dreiecke: number[][] = [], idx = haut.index;
  for (let n = 0; n < idx.length; n += 3) {
    const ids = [idx[n], idx[n + 1], idx[n + 2]];
    if (ids.includes(f)) dreiecke.push(ids);
  }
  assert.ok(dreiecke.length && dreiecke.flat().every(i => haut.listen[0].includes(i)));
  const ecken = [...new Set(dreiecke.flat())];
  const bindung = s.boneInverses[ff].clone().invert();
  const spitze = krallen.bindepunkt(k), hautpunkt = haut.bindepunkt(f);
  const mm = (v: Vector3) => v.clone().multiplyScalar(1000).toArray();
  // Die Achsen des wirklichen FFL-Knochens benutzen. Für metrische
  // Abweichungen die lokalen Koordinaten zurück in den Binderaum bringen.
  function lage(roh: boolean) {
    const matrix = roh ? bindung : zehe.matrixWorld, lokal = matrix.clone().invert();
    const ort = (t: typeof haut, i: number) => roh ? t.bindepunkt(i) : t.ort(i).clone();
    const horn = ort(krallen, k), fell = ort(haut, f);
    const zurueck = (p: Vector3) => p.clone().applyMatrix4(lokal).applyMatrix4(bindung);
    const arm = hautpunkt.clone().sub(spitze);
    const starr = arm.clone().applyMatrix4(new Matrix4().extractRotation(
      new Matrix4().multiplyMatrices(matrix, s.boneInverses[ff])));
    const abstand = fell.clone().sub(horn);
    const ring = ecken.map(i => {
      const p = ort(haut, i);
      return { i, hoeheUeberKralleMm: (p.y - horn.y) * 1000,
        driftMm: zurueck(p).distanceTo(haut.bindepunkt(i)) * 1000 };
    });
    const flaecheMm2 = dreiecke.reduce((summe, [a, b, c]) =>
      summe + new Triangle(ort(haut, a), ort(haut, b), ort(haut, c)).getArea() * 1e6, 0);
    return { fellYmm: fell.y * 1000, kralleYmm: horn.y * 1000,
      fellFFL: fell.clone().applyMatrix4(lokal).toArray(), kralleFFL: horn.clone().applyMatrix4(lokal).toArray(),
      abstand3dMm: abstand.length() * 1000, abstandYmm: abstand.y * 1000,
      drehungYmm: (starr.y - arm.y) * 1000, restYmm: (abstand.y - starr.y) * 1000,
      paarDriftBinderaumMm: mm(zurueck(fell).sub(zurueck(horn)).sub(arm)),
      kralleDriftMm: zurueck(horn).distanceTo(spitze) * 1000, flaecheMm2, ring };
  }
  wolf.objekt.updateMatrixWorld(true);
  const bindepose = lage(true), ruheVorMixer = lage(false);
  const walkBilder: { bild: number; phase: number; nach: ReturnType<typeof lage> }[] = [];
  return {
    bild(bild: number, phase: number) {
      if (bild === 148 || bild === 155) walkBilder.push({ bild, phase, nach: lage(false) });
    },
    bilanz() {
      assert.equal(walkBilder.length, 2);
      assert.deepEqual(pfoten[0].bilanz().tief.map(t => [t.index, t.bild]), [[f, 148], [k, 155]],
        'Referenzecken oder Walk-Bilder weichen von vorprobe303 ab');
      return { pfote: zehe.name, fell: f, kralle: k, dreiecke, gewichteKralle: hautanteile(krallen, k),
        gewichteFell: Object.fromEntries(ecken.map(i => [i, hautanteile(haut, i)])),
        bindepose, ruheVorMixer, walkBilder };
    },
  };
}
const ursprung = process.argv.includes('--ursprung') ? ursprungsprobe() : undefined;

// Eigenes Tempo des gepackten Walk. Blick geradeaus verhindert Beimischung
// von Spur. Nach dem ersten Phasenumbruch zwei volle Umläufe bei 240 Hz wie D852.
const gang = art.gaenge!.gesund[0];
assert.equal(gang.clip, 'Walk');
const dt = 1 / 240, tempo = gang.weite / walk.duration;
const lage = { x: 0, y: 0, z: 0, kurs: 0 };
wolf.setzeBlick({ x: 0, z: -6 * gang.weite });
wolf.zeichne(lage, dt);
let umbruch = 0, letztePhase = 0, bilder = 0;
for (let schritt = 1; schritt <= Math.ceil(4 * walk.duration / dt); schritt++) {
  lage.z = -schritt * dt * tempo;
  wolf.zeichne(lage, dt);
  const b: Bild = spur.bilder.at(-1)!;
  assert.equal(aufrufe, schritt + 1, 'Vorher-Messung fehlt oder doppelt');
  assert.ok(b.zusammen && b.gang?.name === 'Walk');
  const phase: number = b.gang.phase;
  if (phase < letztePhase) umbruch++;
  letztePhase = phase;
  if (!umbruch) continue;
  if (umbruch === 3) break;
  assert.ok(b.clips.length === 1 && b.clips[0].name === 'Walk' && b.clips[0].gewicht === 1, 'Mischpose');
  assert.ok(Math.abs(b.clips[0].zeit / walk.duration - phase) < 1e-8);
  wolf.objekt.updateMatrixWorld(true);
  for (const t of [haut, krallen]) for (const k of t.rest) {
    assert.ok(t.vorY[k] > band, 'Ungeklärte Auflage vor Führung ' + t.name + ' Ecke ' + k + ' Bild ' + bilder);
    assert.ok(t.ort(k).y > band, 'Ungeklärte Auflage ' + t.name + ' Ecke ' + k + ' Bild ' + bilder);
  }
  pfoten.forEach(p => p.bild(bilder, umbruch - 1 + phase, b));
  ursprung?.bild(bilder, umbruch - 1 + phase);
  bilder++;
}
assert.ok(umbruch === 3 && bilder > 0);
wolf.loese();
console.log(JSON.stringify({ datei: art.datei, clip: walk.name, dauerS: walk.duration, tempo, dt, bilder, bandMm: band * 1000,
  art: 'Rig/Haut/Kralle', phase: 'fortlaufende Umläufe, erstes bis letztes beobachtetes Bild ab null',
  vergleich: 'Rig/vor/nach, Anzahlen in Bildern, Delta nach minus vor an der nachher tiefsten Ecke je Bild',
  pfoten: pfoten.map(p => p.bilanz()), ursprung: ursprung?.bilanz(), standgrenze: standgrenze?.bilanz() }));
