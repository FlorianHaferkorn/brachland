/** D1057 · Nur die Leitung unter M1-Sperre. Reiner Walk des feinen K7 auf y=0.
 * Der kleinste signierte Abstand eines Dreiecks zur Ebene wird an mindestens
 * einer Ecke erreicht. Messung am verformten Nahnetz, keine Kontaktkraft. */
import assert from 'node:assert/strict';
import { Matrix4, SkinnedMesh, Vector3 } from 'three';
import type { gangbilanz } from '../../src/world/gangprobe.js';
import { lade } from '../../tests/tierlader.js';
import { mitVideoclips } from '../../src/spieler/videoclips.js';
import { ansatz, zehenprobe } from './wolfzehe90.js';
import { kontaktprobe } from './wolfkontakt108.js';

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

// Nur diese lokale Gangprobe erweitern. gelenktier.ts ruft vorher() im
// selben zeichne() nach dem Mixer und unmittelbar vor pfoten.halte() auf.
const knotenVorher = spur.vorher;
let aufrufe = 0;
spur.vorher = () => {
  knotenVorher();
  wolf.objekt.updateMatrixWorld(true);
  zehen?.forEach(z => z.vor());
  rollen?.forEach(r => r.vor());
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
  const orte = mitAbrollen || mitKontakt ? new Map<number, Vector3>() : undefined;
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
function abrollprobe(j: number) {
  const s = krallen.netz.skeleton, lauf = laeufe[j];
  const ff = s.bones.findIndex(b => b.name === lauf.pfote), ik = s.bones.findIndex(b => b.name === lauf.fuss);
  assert.ok(ff >= 0 && ik >= 0);
  assert.equal(s.bones[ff].parent, s.bones[ik]);
  const zehe = new Vector3().setFromMatrixPosition(s.boneInverses[ff].clone().invert());
  const drehung = () => new Matrix4().extractRotation(
    new Matrix4().multiplyMatrices(s.bones[ik].matrixWorld, s.boneInverses[ik]));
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

const pfoten = laeufe.map((l, j) => {
  const { statisch } = bindungen[j];
  const kontakt = mitKontakt ? kontaktprobe(wolf.objekt, l, band,
    new Set(bindungen[j].gruppen.flatMap(g => ansatz(krallen, g).spitze.ids))) : undefined;
  // Zeitlich zusammenhängende Zustände. Die Minima dürfen beim Abrollen
  // den Index wechseln. Die Höhenänderung dagegen gilt für dieselbe Ecke.
  const netze = [haut, krallen];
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
      abrollen: rollen?.[j].bilanz(), kontakt: kontakt?.bilanz() }),
  };
});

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
  bilder++;
}
assert.ok(umbruch === 3 && bilder > 0);
wolf.loese();
console.log(JSON.stringify({ datei: art.datei, clip: walk.name, dauerS: walk.duration, tempo, dt, bilder, bandMm: band * 1000,
  art: 'Rig/Haut/Kralle', phase: 'fortlaufende Umläufe, erstes bis letztes beobachtetes Bild ab null',
  vergleich: 'Rig/vor/nach, Anzahlen in Bildern, Delta nach minus vor an der nachher tiefsten Ecke je Bild',
  pfoten: pfoten.map(p => p.bilanz()) }));
