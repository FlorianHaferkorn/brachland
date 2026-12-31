/** D1057 · Tiere26. Nur die Leitung, ab Repo-Wurzel:
 * node --import tsx tools/mess/wolfstand.ts .cache/belege/wolf24d
 * Welteinheit m, Uhr in s, Bilder ab null. Keine neu gestartete Gangsteuerung. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AnimationMixer, Group, Matrix4, Vector3, type Object3D, type SkinnedMesh } from 'three';
import type { gangbilanz } from '../../src/world/gangprobe.js';
import { bauePfotenhalt } from '../../src/world/pfotenhalt.js';
import { baueWolfkontakt, krallenKontakt, type Sohlenbild } from '../../src/world/wolfkontakt.js';
import { lade } from '../../tests/tierlader.js';

type Bild = Parameters<typeof gangbilanz>[0][number];
const band = .0001; // D859 in m, unverändert
const genau = 1e-6; // Modellabgleich wie wolfphase.ts, kein Kontaktband
const mm = (x: number) => +(1000 * x).toFixed(6);
const v = (p: number[]) => new Vector3().fromArray(p);
const xz = (p: Vector3, q: Vector3) => Math.hypot(p.x - q.x, p.z - q.z);
const ort = (o: Object3D) => o.getWorldPosition(new Vector3());
const spalt = (s: Sohlenbild) => Math.min(s.ballen, s.kralle);
const sohle = (b: Bild, j: number) => b.sohlen![j];
const rein = (b: Bild, name: string) => b.clips.length === 1 && b.clips[0].name === name && b.clips[0].gewicht === 1;
const phase = (a: Bild, b: Bild) => rein(a, 'Walk') && rein(b, 'Walk') ? 'Walk' :
  rein(a, 'Idle') && rein(b, 'Idle') ? 'Idle' : b.gang ? 'Start' : 'Stopp';
const maske = (a: Bild, b: Bild, j: number) => a.stand[j] !== b.stand[j] || a.fest[j] !== b.fest[j] ? 'Rand' :
  a.stand[j] ? a.fest[j] ? 'Halt' : 'nur Standmaske' : a.fest[j] ? 'nur fest' : 'frei';

// Keine Differenz der Minima. weg und abstandFolge gehören dem Index
// des VORbildes. Die Haut hat zusätzlich eine unabhängige Folgespur.
function kontakt(s: Sohlenbild, t: Sohlenbild) {
  const f = t.hautFolge;
  assert.ok(f && f.index === s.hautIndex && t.abstandFolge != null);
  if (Math.min(spalt(s), spalt(t)) < -band) return 'Schnitt';
  if (krallenKontakt(s, t)) return 'Kralle';
  if (Math.abs(s.ballen) <= band && Math.abs(f.abstand) <= band) {
    // In wolf24d ist bei tragender Haut immer die Haut der Startpunkt.
    assert.ok(s.teil === 'ballen' && s.index === f.index);
    assert.ok(Math.abs(t.weg - xz(v(s.hautOrt), v(f.ort))) < genau);
    return 'Haut';
  }
  if (spalt(s) > band || spalt(t) > band) return 'Flugrand oder frei';
  return 'Auflagewechsel';
}

async function lies(n: number) {
  const spur = async (teil: string): Promise<{ bilder: Bild[]; knoten: string[] }> =>
    JSON.parse(await readFile(join(process.argv[2], n + '-takt' + n + '-' + teil + '.json'), 'utf8'));
  const haupt = await spur('spur'), nah = await spur('nahspur');
  const naht = haupt.bilder.findIndex(b => b.sekunden === nah.bilder[0].sekunden);
  assert.ok(naht > 0);
  assert.deepEqual(haupt.bilder.slice(naht), nah.bilder.slice(0, haupt.bilder.length - naht));
  const alle = [...haupt.bilder.slice(0, naht), ...nah.bilder];
  const namen = haupt.knoten.slice(1);
  assert.deepEqual(namen, ['FFL', 'FFBL', 'FFR', 'FFBR']);
  const paare = alle.slice(1).flatMap((b, i) => {
    const a = alle[i];
    assert.ok(b.zusammen && b.sekunden > a.sekunden);
    return namen.map((name, j) => {
      const s = sohle(a, j), t = sohle(b, j);
      const art = kontakt(s, t), last = art === 'Kralle' || art === 'Haut';
      return { i, j, name, phase: phase(a, b), maske: maske(a, b, j), art, index: s.index, last, weg: t.weg };
    });
  });
  const gruppen = new Map<string, typeof paare>();
  for (const p of paare) {
    const key = [p.name, p.phase, p.maske, p.art].join(' / ');
    if (!gruppen.has(key)) gruppen.set(key, []);
    gruppen.get(key)!.push(p);
  }
  console.log('Raster', n, 'Bilder', alle.length, 'Nahspur ab', naht);
  console.table([...gruppen].map(([gruppe, g]) => {
    const p = g.reduce((a, b) => a.weg >= b.weg ? a : b);
    return { gruppe, anzahl: g.length, ...(p.last && { summeMm: mm(g.reduce((w, x) => w + x.weg, 0)),
      maxMm: mm(p.weg), index: p.index, von: p.i, abS: alle[p.i].sekunden, bisS: alle[p.i + 1].sekunden }) };
  }));
  const max = paare.filter(p => p.last && p.maske === 'Halt').reduce((a, b) => a.weg >= b.weg ? a : b);
  console.log('Größtes Haltpaar', max, 'Nahbild', max.i - naht);
  return { n, alle, max, paare };
}

// Nur der lokale Terrainabschnitt. Die auf der Spur geloteten Höhen
// müssen dazu passen, auch nach dem Versetzen zählt jedes Ecklot neu.
async function oental() {
  const { entpackeWelt } = await import('../../src/world/osm.js');
  const { baueHoehenfeld } = await import('../../src/world/lod.js');
  const { baueFeldwegrelief } = await import('../../src/world/feldwegrelief.js');
  const { trittflaeche } = await import('../../src/world/trittflaeche.js');
  const welt = entpackeWelt(JSON.parse(await readFile('public/world/oental.json', 'utf8')).welt);
  const feld = baueHoehenfeld(welt);
  const region = JSON.parse(await readFile('content/regions/oental.json', 'utf8'));
  const wege = new Set<number>();
  for (const teil of region.strassenkulisse ?? []) for (const w of teil.wege) wege.add(w.osmWeg);
  return trittflaeche({ ...feld, feldwegrelief: baueFeldwegrelief(welt, feld, wege) }).hoehe;
}

function basis(x: Vector3, y: Vector3) {
  const z = new Vector3().crossVectors(x, y).normalize();
  return new Matrix4().makeBasis(x.normalize(), new Vector3().crossVectors(z, x), z);
}

// Gelenke in der Reihenfolge Schulter/Ellbogen bzw. Hüfte/Knie/Sprung,
// dann IK-Fuß und Zehe. Beugeseite gegen dieselbe Kette im Originalclip.
const laengen = (p: Vector3[]) => p.slice(1).map((b, i) => b.distanceTo(p[i]));
function gelenke(p: Vector3[]) {
  return p.slice(1, -1).map((b, i) => {
    const u = p[i].clone().sub(b), w = p[i + 2].clone().sub(b);
    return { grad: u.angleTo(w) * 180 / Math.PI, normale: u.cross(w).normalize() };
  });
}
function pruefeLauf(p: Vector3[], ruhe: number[], clip: ReturnType<typeof gelenke>) {
  const l = laengen(p), fuss = p.at(-2)!;
  const oben = (l[0] + l[1]) * .998; // reichweiteOben in pfotenhalt.ts
  const unten = Math.abs(l[0] - l[1]), ende = l.length === 4 ? ruhe[2] : 0;
  const ae = p[0].distanceTo(p[2]), weit = p[0].distanceTo(fuss);
  const reserve = Math.min(oben - ae, ae - unten, oben + ende - weit,
    weit - Math.max(0, unten - ende, ende - oben));
  const fehler = Math.max(...l.map((x, i) => Math.abs(x - ruhe[i])));
  const winkel = gelenke(p);
  const umkehr = winkel.map((w, i) => w.normale.dot(clip[i].normale) <= 0);
  return { reserve, fehler, weit, winkel, umkehr };
}

const daten = [await lies(1), await lies(0)];
// D538 wie in oental-antritt-probe.ts, vor den Weltimporten.
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1') });
const boden = await oental();
const { WOLF_K7 } = await import('../../src/world/wolf-bewegung.js');
const laeufe = WOLF_K7.laeufe!, takt = WOLF_K7.schrittKontakt!;

async function replay({ n, alle, max, paare }: typeof daten[number]) {
  console.log('Replay auf Raster', n);
  const { scene, animations } = await lade('k7-wolf-gelenk');
  const objekt = new Group().add(scene), mischer = new AnimationMixer(scene);
  const aktionen = animations.filter(c => ['Walk', 'Idle'].includes(c.name)).map(c => mischer.clipAction(c).play());
  const halt = bauePfotenhalt(objekt, laeufe);
  const probe = () => baueWolfkontakt(objekt, laeufe, boden);
  const original = probe(), zwischen = probe(), nachher = probe();
  const lesen = (netz: ReturnType<typeof probe>) => netz.bild(halt, 0, undefined, 'vergleich', 0);
  const knoten = (n: string) => scene.getObjectByName(n)!;
  const punkte = ['Body', ...laeufe.map(l => l.pfote)].map(knoten);
  const ketten = laeufe.map(l => [...l.gelenke, l.fuss, l.pfote].map(knoten));
  const ruhe = ketten.map(k => laengen(k.map(ort)));
  const ecke = (s: Sohlenbild) => {
    const netz = knoten(s.teil === 'kralle' ? 'Glanz' : 'Fell') as SkinnedMesh;
    return netz.getVertexPosition(s.index, new Vector3()).applyMatrix4(netz.matrixWorld);
  };
  const folge = laeufe.map(() => ({ ab: new Vector3(), von: 0, bis: 0, start: new Vector3() }));
  const grenzen = laeufe.map(() => new Map<string, { min: number; max: number; beiMin: number; beiMax: number }>());
  const statistik = laeufe.map(() => ({ versuche: 0, begrenzt: 0, umkehrVor: 0, umkehrNach: 0,
    kontaktverlust: 0, neuerSchnitt: 0, neuerKontakt: 0, haltVor: 0, haltNach: 0, restMax: 0, bei: 0,
    haltPaare: 0, haltNachNeu: 0, haltPaareNeu: 0, ueberMitteVor: 0, ueberMitteNach: 0 }));
  let letzteSohlen: Sohlenbild[] = [];
  const vergleich = new Map<string, { anzahl: number; vor: number; nach: number; maxNach: number; bis: number; verloren: number }>();
  let letzter: Vector3[] = [], groessterRest = 0;
  for (const [i, b] of alle.entries()) {
    const a = alle[i - 1];
    const pruefe = (d: number, was: string) => {
      groessterRest = Math.max(groessterRest, Math.abs(d));
      assert.ok(Math.abs(d) < genau, i + ' ' + was + ' Abweichung mm ' + mm(d));
    };
    halt.zuruck();
    objekt.quaternion.identity();
    objekt.position.fromArray(b.wurzel);
    for (const aktion of aktionen) {
      const c = b.clips.find(c => c.name === aktion.getClip().name);
      if (c) assert.equal(c.dauer, aktion.getClip().duration);
      aktion.time = c?.zeit ?? 0;
      aktion.setEffectiveWeight(c?.gewicht ?? 0);
    }
    if (b.gang) {
      const walk = b.clips.find(c => c.name === 'Walk')!;
      assert.ok(Math.abs(walk.zeit / walk.dauer - b.gang.phase) < 1e-8);
      for (const [j, l] of laeufe.entries()) {
        const q: number = (b.gang.phase - takt.start[l.pfote] + 1) % 1;
        assert.equal(b.stand[j], q < takt.stand);
      }
    }
    mischer.update(0);
    // Wie Tiere25. Nick und Roll fehlen im Puffer, alle fünf Knoten
    // müssen nach der starren Übertragung die Messpunkte wieder treffen.
    const richtung = (j: number) => v(b.vorher[j]).sub(objekt.position);
    const lokal = (j: number) => ort(punkte[j]).sub(objekt.position);
    objekt.quaternion.setFromRotationMatrix(basis(richtung(1), richtung(2)).multiply(basis(lokal(1), lokal(2)).transpose()));
    punkte.forEach((p, j) => pruefe(ort(p).distanceTo(v(b.vorher[j])), p.name));
    const seite = new Vector3().setFromMatrixColumn(objekt.matrixWorld, 0).setY(0).normalize();
    const quer = (p: Vector3) => p.clone().sub(objekt.position).dot(seite);
    halt.halte(i ? b.sekunden - a.sekunden : 0, !!b.gang, false, 1, false);
    const clip = ketten.map(k => gelenke(k.map(ort)));
    const pose = ketten.map(k => k.map(o => ({ q: o.quaternion.clone(), p: o.position.clone() })));
    // Der IK-Fuß ist ein eigener Ast. Im Clip beginnen und nur den Ort
    // aus der Spur einsetzen. Keine erneute Integration des ersten Ankers.
    function stelle(j: number, ziel: Vector3) {
      const k = ketten[j], fuss = k.at(-2)!, zehe = k.at(-1)!;
      k.forEach((o, h) => {
        o.quaternion.copy(pose[j][h].q);
        o.position.copy(pose[j][h].p);
      });
      const ab = ziel.clone().sub(ort(zehe));
      // Eine im Original bereits gekreuzte Zehe wie in wolfphase.ts
      // absolut einsetzen. Die Korrektur darf die Überschreitung nie
      // vergrößern. Zur eigenen Seite zurück immer vom Clip aus lösen.
      if (quer(ort(zehe)) * quer(ziel) < 0) {
        fuss.position.copy(fuss.parent!.worldToLocal(ort(fuss).add(ab)));
        fuss.updateMatrixWorld(true);
        ab.setScalar(0);
      }
      const dy = ab.y;
      return halt.setzeHoehe(j, dy, ab.setY(0)) && ort(zehe).distanceTo(ziel) < genau;
    }
    const ausgang = laeufe.map((_, j) => v(b.nachher[j + 1]));
    for (const [j, ziel] of ausgang.entries()) assert.ok(stelle(j, ziel), i + ' Ausgangsstellung ' + j);
    const vor = lesen(original);
    const lauf = (j: number) => pruefeLauf(ketten[j].map(ort), ruhe[j], clip[j]);
    const alt = laeufe.map((_, j) => lauf(j));
    const paar = (j: number) => paare[(i - 1) * laeufe.length + j];
    const ziel = ausgang.map(p => p.clone());
    const anker: (Vector3 | undefined)[] = [];
    const versuch = laeufe.map(() => false);
    const zurueck = (j: number, grund: string) => {
      console.log('Grenze, Original bleibt', i, laeufe[j].pfote, grund);
      statistik[j].begrenzt++;
      versuch[j] = false;
      assert.ok(stelle(j, ausgang[j]));
    };
    for (const [j, s] of vor.entries()) {
      const t = sohle(b, j), name = laeufe[j].pfote;
      pruefe(v(s.ort).distanceTo(v(t.ort)), name + ' tiefste Ecke');
      pruefe(s.kralle - t.kralle, name + ' Krallenlot');
      pruefe(s.ballen - t.ballen, name + ' Hautlot');
      assert.equal(s.index, t.index);
      assert.equal(s.teil, t.teil);
      if (!i) continue;
      const p = paar(j), vorher = sohle(a, j), punkt = ecke(vorher);
      pruefe(xz(v(vorher.ort), punkt) - t.weg, name + ' gleicher Index');
      pruefe(punkt.y - boden(punkt.x, punkt.z) - t.abstandFolge!, name + ' Folgelot');
      const f = folge[j];
      if (p.last && p.maske === 'Halt' && p.phase === 'Walk') {
        // Das tatsächliche Material von i−1 im Bild i zurück an seinen
        // letzten Ort führen. Keine Addition skalarer Weglängen.
        anker[j] = letzter[j];
        f.ab.copy(letzter[j]).sub(punkt).setY(0);
      } else if (spalt(t) > band && f.ab.lengthSq() > 0) {
        // Versatz erst im aufgezeichneten Flug zurücknehmen. Dieselbe
        // glatte Rückkehr wie im Walk, zwischen den realen Randzeiten.
        if (i > f.bis) {
          f.von = i - 1;
          f.bis = i;
          while (f.bis + 1 < alle.length && spalt(sohle(alle[f.bis + 1], j)) > band) f.bis++;
          f.start.copy(f.ab);
        }
        const u = (b.sekunden - alle[f.von].sekunden) / (alle[f.bis].sekunden - alle[f.von].sekunden);
        f.ab.copy(f.start).multiplyScalar(1 - u * u * (3 - 2 * u));
      }
      if (i === max.i + 1 && j === max.j) {
        const rig = v(t.rigVor), [x, z] = t.zweiterAnker!;
        const wunsch = new Vector3(x, 0, z);
        const abgeschnitten = wunsch.clone().addScaledVector(seite, -quer(rig) - wunsch.dot(seite));
        console.log('Quer mm, Clip / rigVor alt / rigVor / Ziel / erreicht',
          [v(b.vorher[j + 1]), v(vorher.rigVor), rig, rig.clone().add(wunsch), ausgang[j]].map(o => mm(quer(o))),
          'Weg rigVor mm', mm(xz(v(vorher.rigVor), rig)), 'Verformung mm', mm(v(t.hautFolge!.starr).distanceTo(punkt)));
        assert.ok(quer(rig) * quer(rig.clone().add(wunsch)) < 0);
        pruefe(xz(rig.add(abgeschnitten), ausgang[j]), 'begrenzeQuer');
      }
      if (f.ab.lengthSq() === 0) continue;
      versuch[j] = true;
      statistik[j].versuche++;
      ziel[j].add(f.ab);
      const seitenzeichen = Math.sign(quer(v(b.vorher[j + 1])));
      if (seitenzeichen * quer(ziel[j]) < Math.min(0, seitenzeichen * quer(ausgang[j])) - genau)
        zurueck(j, 'weiter über Mitte');
      else if (!stelle(j, ziel[j])) zurueck(j, 'XZ nicht erreichbar');
    }
    if (versuch.some(Boolean)) {
      const neu = lesen(zwischen);
      for (const [j, s] of neu.entries()) {
        if (!versuch[j]) continue;
        // Auch beim Auflagewechsel und im Flug den alten Abstand zum
        // Boden erhalten. Bei festem Kontakt die identische Ecke loten.
        const punkt = ecke(sohle(a, j));
        const dy = anker[j] ? boden(punkt.x, punkt.z) - punkt.y : spalt(vor[j]) - spalt(s);
        if (!stelle(j, ziel[j].add(new Vector3(0, dy, 0)))) { zurueck(j, 'Y nicht erreichbar'); continue; }
        const k = lauf(j);
        if (k.reserve < -genau || k.fehler > band || k.umkehr.some((x, h) => x && !alt[j].umkehr[h]))
          zurueck(j, 'Reichweite, Länge oder Beugeseite');
      }
      const kontrolle = lesen(zwischen);
      for (const [j, s] of kontrolle.entries()) {
        if (!versuch[j]) continue;
        if (spalt(s) < -band || Math.abs(spalt(s) - spalt(vor[j])) > band) zurueck(j, 'Auflage');
      }
    }
    const nach = lesen(nachher);
    for (const [j, s] of nach.entries()) {
      const g = grenzen[j], z = statistik[j];
      const merke = (name: string, wert: number) => {
        const m = g.get(name) ?? { min: wert, max: wert, beiMin: i, beiMax: i };
        if (wert < m.min) { m.min = wert; m.beiMin = i; }
        if (wert > m.max) { m.max = wert; m.beiMax = i; }
        g.set(name, m);
      };
      const k = lauf(j);
      clip[j].forEach((w, h) => merke('Clip ' + ketten[j][h + 1].name + ' °', w.grad));
      for (const [art, werte] of [['vor', alt[j]], ['nach', k]] as const) {
        merke(art + ' Reichweite mm', mm(werte.weit));
        merke(art + ' Reserve mm', mm(werte.reserve));
        merke(art + ' Längenfehler mm', mm(werte.fehler));
        werte.winkel.forEach((w, h) => merke(art + ' ' + ketten[j][h + 1].name + ' °', w.grad));
      }
      if (alt[j].umkehr.some(Boolean)) z.umkehrVor++;
      if (k.umkehr.some(Boolean)) z.umkehrNach++;
      const eigen = Math.sign(quer(v(b.vorher[j + 1])));
      if (eigen * quer(ausgang[j]) < 0) z.ueberMitteVor++;
      if (eigen * quer(ort(punkte[j + 1])) < 0) z.ueberMitteNach++;
      if (k.reserve < -genau || k.fehler > band) {
        console.error('Kettengrenze', i, laeufe[j].pfote, mm(k.reserve), mm(k.fehler));
        process.exitCode = 1;
      }
      if (spalt(s) < -band && spalt(vor[j]) >= -band) z.neuerSchnitt++;
      if (spalt(s) <= band && spalt(vor[j]) > band) z.neuerKontakt++;
      if (!i) continue;
      const p = paar(j), punkt = ecke(sohle(a, j)), weg = xz(letzter[j], punkt);
      const abstand = punkt.y - boden(punkt.x, punkt.z);
      // Zweite Bilanz mit freier Wahl der tiefsten Ecke im korrigierten
      // Netz. Ein neuer Kontakt darf sich nicht in der festen Auswahl verstecken.
      const altS = letzteSohlen[j];
      if (p.maske === 'Halt' && Math.abs(spalt(altS)) <= band && Math.abs(s.abstandFolge!) <= band && spalt(s) >= -band) {
        z.haltPaareNeu++;
        z.haltNachNeu += s.weg;
      }
      const verloren = Math.abs(abstand) > band || spalt(s) < -band || spalt(altS) < -band ||
        Math.abs(letzter[j].y - boden(letzter[j].x, letzter[j].z)) > band;
      if (p.last) {
        const key = [p.name, p.phase, p.maske, p.art].join(' / ');
        const gruppe = vergleich.get(key) ?? { anzahl: 0, vor: 0, nach: 0, maxNach: 0, bis: i, verloren: 0 };
        gruppe.anzahl++;
        gruppe.vor += p.weg;
        gruppe.nach += weg;
        if (weg > gruppe.maxNach) { gruppe.maxNach = weg; gruppe.bis = i; }
        if (verloren) { gruppe.verloren++; z.kontaktverlust++; }
        vergleich.set(key, gruppe);
      }
      if (p.last && p.maske === 'Halt') {
        z.haltPaare++;
        z.haltVor += p.weg;
        z.haltNach += weg;
        if (weg > z.restMax) { z.restMax = weg; z.bei = i; }
        if (i === max.i + 1 && j === max.j) {
          console.log('Maximum im selben Paar, mm', mm(p.weg), mm(weg), 'Folgelot mm', mm(abstand), 'Reserve mm', mm(k.reserve));
          if (weg > genau || Math.abs(abstand) > genau) process.exitCode = 1;
        }
      }
      merke(p.phase + ' ' + p.maske + ' Materialweg auch ohne Kontakt mm', mm(weg));
      if (!versuch[j]) folge[j].ab.setScalar(0);
    }
    letzter = b.sohlen!.map(ecke);
    letzteSohlen = nach;
  }
  console.log('Größter Rest der Rekonstruktion mm', mm(groessterRest));
  console.log('Dieselben Materialpaare, auch bei Kontaktverlust weitergezählt');
  console.table([...vergleich].map(([gruppe, g]) => ({ gruppe, anzahl: g.anzahl, verloren: g.verloren,
    vorMm: mm(g.vor), nachMm: mm(g.nach), maxNachMm: mm(g.maxNach), bis: g.bis, bisS: alle[g.bis].sekunden })));
  for (const [j, z] of statistik.entries()) {
    console.log(laeufe[j].pfote, 'alle ursprünglichen Haltpaare, Wege in mm', {
      ...z, haltVor: mm(z.haltVor), haltNach: mm(z.haltNach), haltNachNeu: mm(z.haltNachNeu), restMax: mm(z.restMax) });
    console.table(Object.fromEntries(grenzen[j]));
    for (const [name, wert] of grenzen[j]) {
      if (!name.startsWith('nach ') || !name.endsWith(' °')) continue;
      const vor = grenzen[j].get(name.replace('nach ', 'vor '))!;
      const clip = grenzen[j].get(name.replace('nach ', 'Clip '))!;
      // Diagnose gegen belegte Winkelbereiche. Keine biologischen Grenzwerte
      // aus einer seitlichen Hundefotografie ableiten.
      console.log(name, 'Erweiterung gegenüber Clip und Ausgangslösung unten/oben in Grad',
        Math.max(0, Math.min(clip.min, vor.min) - wert.min), Math.max(0, wert.max - Math.max(clip.max, vor.max)));
    }
    if (z.kontaktverlust || z.neuerSchnitt || z.neuerKontakt || z.umkehrNach > z.umkehrVor ||
        z.haltNach > z.haltVor + genau || z.haltNachNeu > z.haltVor + genau) process.exitCode = 1;
  }
}
for (const d of daten) await replay(d);
