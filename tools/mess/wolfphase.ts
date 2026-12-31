/** D1057 · Tiere25. Isolierte Wiedergabe ab der Sohlenführung, vor dem
 * Zusatzhub. Kein Neustart des Tiers mitten im Diagnosepuffer.
 * node --import tsx tools/mess/wolfphase.ts .cache/belege/wolf24d */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AnimationMixer, Group, Matrix4, Vector3, type SkinnedMesh } from 'three';
import type { gangbilanz } from '../../src/world/gangprobe.js';
import { bauePfotenhalt } from '../../src/world/pfotenhalt.js';
import { WOLF_K7 } from '../../src/world/wolf-bewegung.js';
import { baueWolfkontakt, krallenKontakt, type Sohlenbild } from '../../src/world/wolfkontakt.js';
import { lade } from '../../tests/tierlader.js';

type Bild = Parameters<typeof gangbilanz>[0][number];
type Blick = { j: number; b: { zeit: number; gang: Bild['gang']; wurzel: number[] }; ende: Bild['gang'] };
const laeufe = WOLF_K7.laeufe!, kontakt = WOLF_K7.schrittKontakt!;
const namen = laeufe.map(l => l.pfote);
const band = .0001; // D859 in m
const mm = (x: number) => +(1000 * x).toFixed(6);
const v = (p: number[]) => new Vector3().fromArray(p);
const xz = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
const rein = (b: Bild) => b.gang?.name === 'Walk' && b.clips.length === 1 &&
  b.clips[0].name === 'Walk' && b.clips[0].gewicht === 1;
const frei = (b: Bild, j: number) => rein(b) && !b.stand[j] && !b.fest[j];
const phase = (b: Bild, j: number) => (b.gang!.phase - kontakt.start[namen[j]] + 1) % 1;
const grad = (d: number) => Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI;
const paare = (bilder: Bild[]) => bilder.slice(1).map((b, i) => ({ a: bilder[i], b, i }));

async function lies(n: number) {
  const datei = (teil: string) => readFile(join(process.argv[2], `${n}-takt${n}-${teil}.json`), 'utf8');
  const haupt: { knoten: string[]; bilder: Bild[] } = JSON.parse(await datei('spur'));
  const nah: Bild[] = JSON.parse(await datei('nahspur')).bilder;
  const blicke: Blick[] = JSON.parse(await datei('phasen'));
  assert.deepEqual(haupt.knoten, ['Body', ...namen]);
  assert.equal(haupt.bilder.length, 600);
  assert.equal(nah.length, 600);
  const naht = haupt.bilder.findIndex(b => b.sekunden === nah[0].sekunden);
  assert.ok(naht > 0, 'Überlappung fehlt');
  assert.deepEqual(haupt.bilder.slice(naht), nah.slice(0, 600 - naht));
  const alle = [...haupt.bilder.slice(0, naht), ...nah];
  for (const { a, b } of paare(alle)) assert.ok(b.zusammen && b.sekunden > a.sekunden, 'Spurlücke');
  for (const { j, b, ende } of blicke) {
    const von = nah.findIndex(x => x.sekunden === b.zeit);
    assert.deepEqual(nah[von].gang, b.gang);
    assert.deepEqual(nah[von].wurzel, b.wurzel);
    const bis = nah.findIndex((x, i) => i >= von && x.gang?.name === ende?.name && x.gang?.phase === ende?.phase);
    assert.ok(bis >= von);
    if (j === 12) console.log('Blick 12, Lauf', n, 'Nahbilder', von, bis, b.gang, ende);
  }
  return { haupt: haupt.bilder, nah, alle, naht };
}

// Bereits verschiedene Phasen an den Intervallenden schließen den Vergleich
// aus. Bei einem Treffer wären zusätzlich Pfote, Ecke, Masken und Kurs nötig.
const spuren = [await lies(0), await lies(1)];
for (const fenster of ['haupt', 'nah', 'alle'] as const) {
  const [a, b] = spuren.map(s => paare(s[fenster]).filter(p => rein(p.a) && rein(p.b)));
  const gleich = a.filter(p => b.some(q => [p.a, p.b].every((x, i) => {
    const d = Math.abs(x.gang!.phase - [q.a, q.b][i].gang!.phase);
    return Math.min(d, 1 - d) < 1e-8; // nur Rundung der Spieluhr
  })));
  console.log(fenster, 'Walk A/B, gleiche Phasenpaare', a.length, b.length, gleich.length);
  assert.equal(gleich.length, 0, 'Andere Daten als wolf24d, Treffer einzeln prüfen');
}

// Fehlendes Nicken und Rollen aus den gemessenen Vektoren Wurzel → VL/HL.
// Die übrigen Punkte prüfen die Transformation einschließlich Skala 1.
function basis(x: Vector3, y: Vector3) {
  const z = new Vector3().crossVectors(x, y).normalize();
  return new Matrix4().makeBasis(x.normalize(), new Vector3().crossVectors(z, x), z);
}
async function wiedergabe(bilder: Bild[], mitHub: boolean) {
  const { scene, animations } = await lade('k7-wolf-gelenk');
  const objekt = new Group().add(scene), mischer = new AnimationMixer(scene);
  const walk = animations.find(c => c.name === 'Walk')!;
  const aktion = mischer.clipAction(walk).play();
  const punkte = ['Body', ...namen].map(n => scene.getObjectByName(n)!);
  const glanz = scene.getObjectByName('Glanz') as SkinnedMesh;
  const { skinIndex, skinWeight } = glanz.geometry.attributes;
  const halt = bauePfotenhalt(objekt, laeufe);
  // Nur die originale Hubkurve lesen. Das örtliche Bodenlot ist aufgezeichnet.
  const sohle = baueWolfkontakt(objekt, laeufe, () => { throw Error('Kein Ersatzboden'); },
    { vorlage: scene, clip: walk, start: kontakt.start });
  const schleift = namen.map(() => false);
  let rest = 0;
  function pruefe(fehler: number, ort: string) {
    rest = Math.max(rest, Math.abs(fehler));
    assert.ok(Math.abs(fehler) < 1e-6, `${ort} Abweichung ${mm(fehler)} mm`); // 1 µm wie wolfschwung
  }
  const reihe = bilder.map((b, i) => {
    if (!rein(b)) { schleift.fill(false); return; }
    const c = b.clips[0];
    assert.equal(c.dauer, walk.duration);
    assert.ok(Math.abs(c.zeit / c.dauer - b.gang!.phase) < 1e-8);
    halt.zuruck();
    objekt.quaternion.identity();
    aktion.time = c.zeit;
    mischer.update(0);
    const ort = (j: number) => punkte[j].getWorldPosition(new Vector3());
    objekt.position.fromArray(b.wurzel);
    const richtung = (j: number) => v(b.vorher[j]).sub(objekt.position);
    const lokal = (j: number) => ort(j).sub(objekt.position);
    objekt.quaternion.setFromRotationMatrix(basis(richtung(1), richtung(2)).multiply(basis(lokal(1), lokal(2)).transpose()));
    punkte.forEach((p, j) => pruefe(ort(j).distanceTo(v(b.vorher[j])), `${i} ${p.name} Mischpose`));
    const hub = sohle.cliphub!();
    // Nur die Clipstellung für zuruck() sichern. Anker und Nachsatz stammen
    // aus der Spur, kein zweiter Pfotenhalt mit unbekannter Vorgeschichte.
    halt.halte(b.sekunden - bilder[i - 1].sekunden, true, false, 1, false);
    return namen.map((name, j) => {
      const s = b.sohlen![j], r = s.schwungfrei, stelle = `${i} ${name}`;
      assert.equal(b.stand[j], phase(b, j) < kontakt.stand);
      assert.equal(!!r, mitHub && frei(b, j), stelle);
      if (!frei(b, j)) { schleift[j] = false; return; }
      if (r) pruefe(hub[j] - r.cliphub, stelle + ' Cliphub');
      const vor = r ?? s;
      const ziel = v(b.nachher[j + 1]);
      ziel.y -= r?.hub ?? 0;
      // IK-Fuß und Zehe sind ein eigener Ast. Die Drehung bleibt aus dem
      // Walk. Beide Varianten beginnen am selben aufgezeichneten Ort.
      const fuss = scene.getObjectByName(laeufe[j].fuss)!;
      const delta = ziel.clone().sub(ort(j + 1));
      fuss.position.copy(fuss.parent!.worldToLocal(fuss.getWorldPosition(new Vector3()).add(delta)));
      fuss.updateMatrixWorld(true);
      assert.ok(halt.setzeHoehe(j, 0), stelle + ' Ausgangsstellung unerreichbar');
      pruefe(ort(j + 1).distanceTo(ziel), stelle + ' vor Hub');
      const ecke = (index: number) => {
        assert.equal(glanz.skeleton.bones[skinIndex.getX(index)].name, name);
        assert.equal(skinWeight.getX(index), 1);
        return glanz.getVertexPosition(index, new Vector3()).applyMatrix4(glanz.matrixWorld);
      };
      const alt = bilder[i - 1].sohlen![j];
      const indizes = new Set<number>();
      if (s.teil === 'kralle') indizes.add(s.index);
      if (frei(bilder[i - 1], j) && alt.teil === 'kralle') indizes.add(alt.index);
      const a = new Map([...indizes].map(k => [k, ecke(k)] as const));
      // Schnitt vor Y am erreichten XZ. Das interne Schnittflag fehlt in
      // der Spur. Den Auslöser daher gegen jeden realen B-Hub absichern.
      const dy = ziel.y - s.rigVor[1];
      if (dy > 0 && vor.kralle < dy && Math.abs(vor.kralle) <= band && vor.ballen > band) schleift[j] = true;
      const fehlt = Math.min(hub[j], vor.ballen) - vor.kralle;
      if (fehlt <= 0) schleift[j] = false;
      if (schleift[j]) halt.setzeHoehe(j, fehlt);
      const erreicht = ort(j + 1).y - ziel.y;
      if (r) {
        pruefe(erreicht - r.hub, stelle + ' Zusatzhub');
        pruefe(vor.kralle + erreicht - s.kralle, stelle + ' Spitzenabstand');
      }
      const nach = new Map([...indizes].map(k => [k, ecke(k)] as const));
      for (const [k, p] of a) {
        const q = nach.get(k)!;
        pruefe(xz(p, q), stelle + ' XZ');
        pruefe(q.y - p.y - erreicht, stelle + ' starre Bindung');
      }
      if (s.teil === 'kralle') {
        assert.ok(vor.kralle <= vor.ballen, stelle + ' andere Ausgangsecke');
        pruefe((mitHub ? nach : a).get(s.index)!.distanceTo(v(s.ort)), stelle + ' Glanz');
      }
      return { a, nach, erreicht };
    });
  });
  console.log('Modellabgleich, größter Rest mm', mm(rest));
  return reihe;
}

function art(s: Sohlenbild, t: Sohlenbild) {
  if (Math.min(s.kralle, t.kralle, s.ballen, t.ballen) < -band) return 'Schnitt';
  if (krallenKontakt(s, t)) return 'Boden';
  if (Math.min(s.kralle, t.kralle, s.ballen, t.ballen) > band) return 'Flug';
  return 'Rand oder Wechsel';
}

for (const n of [1, 0]) {
  const { alle, naht, haupt } = spuren[n];
  console.log('Original', n, 'Bilder', alle.length, 'Nahspur ab', naht);
  const rigweg = (a: Bild, b: Bild) => xz(v(a.nachher[1]), v(b.nachher[1]));
  const spitze = paare(haupt).filter(({ a, b }) => a.stand[0] && b.stand[0])
    .reduce((p, q) => rigweg(p.a, p.b) > rigweg(q.a, q.b) ? p : q);
  const { a, b } = spitze;
  console.log('FFL Maximum innerhalb stand', spitze.i, spitze.i + 1, 'Rig mm', mm(rigweg(a, b)),
    'Grad', grad(b.kurs - a.kurs), [a, b].map(x => ({ s: x.sekunden, phase: x.gang?.phase,
      fest: x.fest[0], hautMm: mm(x.sohlen![0].ballen), kralleMm: mm(x.sohlen![0].kralle) })));
  const paar = paare(alle);
  const reihe = await wiedergabe(alle, n === 1);
  for (const [j, name] of namen.entries()) {
    const zeilen = paar.map(({ a, b, i }) => {
      const s = a.sohlen![j], t = b.sohlen![j];
      const maske = [a, b].every(x => x.stand[j] && x.fest[j]) ? 'Halt' :
        [a, b].every(x => x.stand[j] && !x.fest[j]) ? 'nur Standmaske' :
        frei(a, j) && frei(b, j) ? 'freier Walk' : 'übrige';
      const original = art(s, t);
      const leer = { i, maske, original, weg: t.weg, vor: '', nach: '' };
      if (maske !== 'freier Walk') return leer;
      const p = reihe[i]?.[j], q = reihe[i + 1]?.[j];
      if (!p || !q || s.teil !== 'kralle' || t.abstandFolge == null) return { ...leer, vor: 'keine Krallenspur' };
      const k = s.index; // t.index darf beim Abrollen wechseln
      const weg = xz(p.a.get(k)!, q.a.get(k)!);
      const weiter = xz(p.nach.get(k)!, q.nach.get(k)!);
      assert.ok(Math.abs(weg - t.weg) < 1e-6 && Math.abs(weiter - t.weg) < 1e-6, `${name} ${i} Glanz ${k} Weg`);
      const folge = t.abstandFolge - (t.schwungfrei?.hub ?? 0);
      const start = { ...s, ...s.schwungfrei }, ende = { ...t, ...t.schwungfrei, abstandFolge: folge };
      const vor = art(start, ende);
      // Für B ist die Haut nach dem Hub gemessen. Auf Raster A ist nur
      // die starre Krallenecke übertragbar, kein neuer Hautbefund.
      const nach = n ? original : Math.abs(start.kralle + p.erreicht) <= band && Math.abs(folge + q.erreicht) <= band
        ? 'Spitze am Boden' : Math.min(start.kralle + p.erreicht, folge + q.erreicht) > band ? 'Spitze frei' : 'Rand';
      if (vor === 'Boden' || nach === 'Boden' || nach === 'Spitze am Boden') {
        console.log('Kontakt', JSON.stringify({ name, glanz: k, i, bis: i + 1, nah: i >= naht ? i - naht : null,
          sekunden: [a.sekunden, b.sekunden], phaseSeitAufsetzen: [phase(a, j), phase(b, j)], grad: grad(b.kurs - a.kurs),
          vor, nach, wegMm: mm(weg), weiterMm: mm(weiter), vorMm: [mm(start.kralle), mm(folge)],
          nachMm: [mm(start.kralle + p.erreicht), mm(folge + q.erreicht)] }));
      }
      return { ...leer, vor, nach };
    });
    for (const [fenster, von, bis] of [['Haupt', 0, 599], ['Nah', naht, alle.length - 1], ['Gesamt', 0, alle.length - 1]] as const) {
      const auswahl = zeilen.filter(z => z.i >= von && z.i < bis);
      const freiheit = auswahl.filter(z => z.maske === 'freier Walk');
      const kontaktweg = (zeilen: typeof auswahl) => mm(zeilen.reduce((summe, z) => summe + z.weg, 0));
      const vorher = freiheit.filter(z => z.vor === 'Boden');
      const nachher = freiheit.filter(z => z.nach === 'Boden' || z.nach === 'Spitze am Boden');
      for (const z of vorher) {
        if (z.nach !== (n ? 'Flug' : 'Spitze frei')) {
          console.error('Restkontakt oder unvollständige Ablösung', name, z.i, z.nach);
          process.exitCode = 1;
        }
      }
      if (nachher.length) process.exitCode = 1;
      console.log(name, fenster, 'frei / davon Krallenspur / Boden vor und nach Hub / Kontaktweg mm vor und nach',
        freiheit.length, freiheit.filter(z => z.vor !== 'keine Krallenspur').length,
        vorher.length, nachher.length, kontaktweg(vorher), kontaktweg(nachher));
      const gruppen = new Map<string, { anzahl: number; weg: number }>();
      for (const z of auswahl) {
        const key = [z.maske, z.original, z.vor, z.nach].join(' / ');
        const g = gruppen.get(key) ?? { anzahl: 0, weg: 0 };
        g.anzahl++;
        if (z.original === 'Boden' || z.vor === 'Boden') g.weg += z.weg;
        gruppen.set(key, g);
      }
      console.log(name, fenster, auswahl.length, 'Paare. Maske / Original / vor / nach. Weg nur bei Bodenkontakt im Original oder vor Hub.');
      console.table([...gruppen].map(([gruppe, g]) => ({ gruppe, anzahl: g.anzahl, mm: mm(g.weg) })));
    }
  }
}
