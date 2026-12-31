/** D1057 · Rechenprobe an den ausgelieferten Skeletten. Keine Aufnahme,
 * kein Bildzeittest. Wie tierkurs.test.ts, aber nur beidseitig gestützte
 * Intervalle und mit den tatsächlichen Clipuhren und Rumpfpositionen. */
import assert from 'node:assert/strict';
import { AnimationMixer, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three';
import vertrag from '../content/spuerfuchs-bau06.json';
import { gangbilanz, gangprobeAusAdresse, type Gangprobe } from '../src/world/gangprobe.js';
import { baueGelenktier } from '../src/world/gelenktier.js';
import { WOLF_K7, WOLF_K7_FEIN } from '../src/world/wolf-bewegung.js';
import { krallenKontakt } from '../src/world/wolfkontakt.js';
import { MOLCH_ALT, MOLCH_FEIN } from '../src/world/molch-bewegung.js';
import { baueSpuerfuchsBewegung, FUCHSMASS } from '../src/world/spuerfuchs-bewegung.js';
import { kursNach } from '../src/world/tierkurs.js';
import { lade } from './tierlader.js';

for (const s of ['', '?gangprobe=0', '?gangprobe=ja']) assert.equal(gangprobeAusAdresse(s), undefined);
assert.equal(gangprobeAusAdresse('?gangprobe=1'), '1');
assert.equal(gangprobeAusAdresse('?gangprobe=vergleich'), 'vergleich');

const dt = 1 / 60, eben = () => 0;
const start = () => ({ x: 0, y: 0, z: 0, kurs: 0, tempo: 0, gang: 0, amOrt: false });
const faelle = ['gerade', 'bogen', 'wende'] as const;
type Fall = typeof faelle[number];
type Spur = ReturnType<ReturnType<typeof baueSpuerfuchsBewegung>['pruefeGang']>;
const summe = (a: number[]) => a.reduce((x, y) => x + y, 0);
const mm = (m: number) => +(1000 * m).toFixed(3);
const nah = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

// 90 Bilder im Stand, danach 192 Intervalle. 0,5 m/s aus RegionsSzene LAUF_TEMPO.
// 0,25 s Anlauf als gemeinsames Prüfzeitfenster (längere Wolfblende aus gelenktier.ts).
function folge(art: string, fall: Fall, zeichne: (l: ReturnType<typeof start>) => void) {
  const l = start();
  for (let i = 0; i < 90; i++) zeichne(l);
  l.amOrt = fall === 'wende';
  l.tempo = l.amOrt ? 0 : 1;
  for (let i = 0; i < 192; i++) {
    l.gang += (1 - l.gang) * dt * 3;
    l.kurs = kursNach(art, 'ruhig', l.kurs, fall === 'gerade' ? 0 : Math.PI - .05, dt, l.gang);
    l.x -= Math.sin(l.kurs) * .5 * dt * l.tempo;
    l.z -= Math.cos(l.kurs) * .5 * dt * l.tempo;
    zeichne(l);
  }
}

function befund(name: string, spur: Spur) {
  for (const [teil, von, bis] of [['Anlauf', 89, 105], ['Folge', 104, 282]] as const) {
    const b = spur.bilanz(von, bis);
    nah(b.dauerS, (bis - von - 1) * dt);
    assert.ok(b.standS.some(s => s > 0) && b.standS.every(s => s <= b.dauerS));
    for (const wert of [b.vorher, b.nachher]) assert.ok([wert.rumpfHubM, ...wert.gleitenM].every(Number.isFinite));
    console.log(name, teil, 'Stand s', b.standS.map(s => +s.toFixed(3)), 'Gleiten mm', b.nachher.gleitenM.map(mm),
      'Hub mm vor/nach', mm(b.vorher.rumpfHubM), mm(b.nachher.rumpfHubM));
  }
  return spur.bilanz(89);
}

// K7 im Weltmaß der Mutation 2 (1 + 2 × 0,2). Walk in wolfbau.mjs
// trägt je Pfote während 62 % des Umlaufs. Die Welt meldet „fest“
// aus dem Pfotenhalt und nimmt die nachsetzenden Pfoten aus.
for (const art of [WOLF_K7, WOLF_K7_FEIN, MOLCH_ALT, MOLCH_FEIN]) {
  const wolf = art === WOLF_K7 || art === WOLF_K7_FEIN;
  const skala = wolf ? 1.4 : 1;
  const vorlage = await lade(art.datei.split('/').pop()!.slice(0, -4));
  for (const fall of faelle) {
    const tier = baueGelenktier(art, vorlage, eben);
    assert.equal(tier.objekt.userData.gangprobe, undefined);
    const spur = tier.pruefeGang('1')!;
    folge(wolf ? 'k7-wolf' : 'myzelmolch', fall, l => tier.zeichne(l, dt, undefined, 0, skala));
    const b = befund(art.datei + ' ' + fall, spur);
    if (fall === 'gerade') {
      const gang = art.gaenge?.krank[0];
      const name = gang?.clip ?? 'Walk';
      const a = spur.bilder[120].clips.find(c => c.name === name)!;
      const umlauf = (gang?.weite ?? art.schritt) * skala / .5;
      nah(a.zeit / a.dauer, 31 * dt / umlauf);
      nah(b.umlaufS[name]!, umlauf);
      assert.ok(summe(b.standS) > 0 && b.nachher.rumpfHubM > 0);
      if (art === WOLF_K7) {
        nah(a.dauer, .8);
        nah(umlauf, 2.24);
        // Unabhängig vom Pfotenhalt gegen die Walk-Vorgabe prüfen.
        // Reihenfolge aus wolf-bewegung.ts: VL, HL, VR, HR.
        const walk = gangbilanz(spur.bilder.slice(104).map(bild => {
          const phase = bild.clips.find(c => c.name === 'Walk')!.zeit / a.dauer;
          return { ...bild, stand: [.25, 0, .75, .5].map(ab => (phase - ab + 1) % 1 < .62) };
        }));
        assert.deepEqual(spur.bilanz(104), walk);
        const halt = spur.haltbilanz(104);
        assert.ok(summe(halt.nachher.gleitenM) < summe(halt.vorher.gleitenM));
        console.log('K7 links hinten, Weg mm nach Clipstütze / fest', mm(walk.nachher.gleitenM[1]), mm(halt.nachher.gleitenM[1]));
      }
    }
    if (art === WOLF_K7 && fall === 'bogen') {
      const alt = baueGelenktier(art, vorlage, eben);
      const vergleich = alt.pruefeGang('vergleich')!;
      folge('k7-wolf', fall, l => alt.zeichne(l, dt, undefined, 0, skala));
      const sprung = (s: Spur) => {
        let weit = 0;
        s.bilder.forEach((bild, i) => {
          if (!i) return;
          bild.nachher.slice(1).forEach(([x, y, z], j) => {
            const [a, b, c] = s.bilder[i - 1].nachher[j + 1];
            weit = Math.max(weit, Math.hypot(x - a, y - b, z - c));
          });
        });
        return weit;
      };
      assert.deepEqual(spur.bilder.map(b => b.stand), vergleich.bilder.map(b => b.stand));
      assert.ok(sprung(spur) < sprung(vergleich));
      console.log('K7 Bogen, größte Pfotenstrecke je Intervall mm', mm(sprung(vergleich)), mm(sprung(spur)));
      alt.loese();
    }
    tier.loese();
  }
}

// K7-Weltclip, keine aus der Diagnose zurückgelesenen Startphasen.
// wolfbau.mjs schreibt 24 Intervalle. Der vorderste Zehenort (−Z)
// markiert den Start. Das Ende (+Z) liegt zwischen zwei Rasterbildern.
const k7 = await lade('k7-wolf-gelenk'), laeufe = WOLF_K7.laeufe!, mass = 1.4;
const walk = k7.animations.find(c => c.name === 'Walk')!;
const mischer = new AnimationMixer(k7.scene);
const knoten = (o: Object3D, n: string) => o.getObjectByName(n)!;
const ort = (o: Object3D) => o.getWorldPosition(new Vector3());
const laengen = (k: Object3D[]) => k.slice(1).map((o, i) => ort(o).distanceTo(ort(k[i])));
const ketten = (o: Object3D) => laeufe.map(l => [...l.gelenke, l.fuss].map(n => knoten(o, n)));
const ruhe = ketten(k7.scene).map(k => laengen(k).map(m => m * mass));
mischer.clipAction(walk).play();
const raster = Array.from({ length: 24 }, (_, i) => {
  mischer.setTime(walk.duration * i / 24);
  return laeufe.map(l => ort(knoten(k7.scene, l.pfote)));
});
// Vorlage VL vor jeder Führung. Die punktgleiche Spitze aus dem
// gepackten Glanz-Netz läuft beim Abrollen hinter dem Boden her.
const krallen = knoten(k7.scene, 'Glanz') as SkinnedMesh;
const vl = Array.from({ length: krallen.geometry.attributes.skinIndex.count }, (_, i) => i)
  .filter(i => krallen.skeleton.bones[krallen.geometry.attributes.skinIndex.getX(i)].name === 'FFL');
function kralleVL(bild: number) {
  mischer.setTime(walk.duration * bild / 24);
  k7.scene.updateMatrixWorld(true);
  return vl.map(i => {
    const p = krallen.getVertexPosition(i, new Vector3()).applyMatrix4(krallen.matrixWorld).multiplyScalar(mass);
    p.z -= WOLF_K7.schritt * mass * bild / 24;
    return { i, p };
  }).sort((a, b) => a.p.y - b.p.y)[0];
}
const vl19 = kralleVL(19), vl20 = kralleVL(20);
assert.equal(vl19.i, vl20.i);
assert.equal(mm(vl20.p.y), -56.49);
assert.equal(mm(vl20.p.z - vl19.p.z), 22.733);
mischer.stopAllAction();
const starts = laeufe.map(({ pfote }, j) => {
  const z = raster.map(b => b[j].z), ab = z.indexOf(Math.min(...z)), bis = z.indexOf(Math.max(...z));
  const kontakt = WOLF_K7.schrittKontakt!;
  nah(ab / 24, kontakt.start[pfote]);
  nah(kontakt.stand, .62);
  assert.equal((bis - ab + 24) % 24, Math.ceil(24 * kontakt.stand));
  assert.ok(raster[ab][j].y < .043 && raster[(ab + 23) % 24][j].y > .043);
  assert.ok(raster[bis][j].y < .043 && raster[(bis + 1) % 24][j].y > .043);
  console.log('Walk', pfote, 'Stütze ab/bis Phase', ab / 24, +((ab / 24 + .62) % 1).toFixed(2), 'Extrema /24', ab, bis);
  return ab / 24;
});

// Hauptfläche des verformten Fells ohne die einzeln angebauten Strähnen.
// Unter den primär an FFBL gebundenen Punkten den tiefsten im Stand
// verfolgen. Der jeweils tiefste Punkt kann beim Abrollen wechseln.
function sohle(fell: SkinnedMesh) {
  const { skinIndex } = fell.geometry.attributes, idx = fell.geometry.index!.array;
  const gruppe = Array.from({ length: skinIndex.count }, (_, i) => i);
  const wurzel = (i: number): number => gruppe[i] === i ? i : (gruppe[i] = wurzel(gruppe[i]));
  for (let i = 0; i < idx.length; i += 3) {
    gruppe[wurzel(idx[i + 1])] = wurzel(idx[i]);
    gruppe[wurzel(idx[i + 2])] = wurzel(idx[i]);
  }
  const anzahl = new Map<number, number>();
  gruppe.forEach((_, i) => anzahl.set(wurzel(i), (anzahl.get(wurzel(i)) ?? 0) + 1));
  const [haut] = [...anzahl].sort((a, b) => b[1] - a[1])[0];
  return gruppe.map((_, i) => i).filter(i => wurzel(i) === haut && fell.skeleton.bones[skinIndex.getX(i)].name === 'FFBL');
}
const sohlenpunkte = sohle(knoten(k7.scene, 'Fell') as SkinnedMesh);
type Bild = Spur['bilder'][number];
type Bahn = 'gerade' | 'bogen' | 'gegenbogen' | 'abbiegen' | 'stopp';
function k7Folge(hz: number, bahn: Bahn, modus?: Gangprobe, nurRig = false, krallenfrei = false) {
  // Die bisherigen exakten Rigregressionen zusätzlich vor der
  // Oberflächenkorrektur durchlaufen. Die Spielprobe unten hat beide Stufen.
  const tier = baueGelenktier(nurRig ? { ...WOLF_K7, sohlen: undefined } : WOLF_K7, k7, eben);
  const spur = modus && tier.pruefeGang(modus, krallenfrei);
  const l = start(), k = ketten(tier.objekt), zehen = laeufe.map(lauf => knoten(tier.objekt, lauf.pfote));
  const fell = knoten(tier.objekt, 'Fell') as SkinnedMesh;
  const punkt = (i: number) => fell.getVertexPosition(i, new Vector3()).applyMatrix4(fell.matrixWorld);
  const bilder: Bild[] = [], netz: Vector3[] = [], hoehen: number[] = [], pfoten: number[][][] = [];
  let sohlenpunkt = -1, laengenfehler = 0, reichweite = 0;
  const schritt = 1 / hz, ende = Math.round(3.2 * hz);
  // Dieselbe Folge wie oben. Nach dem Bogen ohne Halt und ohne neue
  // Clipuhr weitere 3,2 s geradeaus. Beim Abbiegen ab dem halben
  // Umlauf (Stützbeginn HR) den Kurswechsel einleiten.
  // Stopp am letzten gemeinsamen 30-Hz-Rasterpunkt der VL-Stütze. Nach
  // denselben 1,5 s Idle erneut anlaufen, ohne die Uhr zurückzusetzen.
  const pause = bahn === 'stopp' ? 1.5 * hz : 0;
  const halt = Math.floor((starts[0] + .62) * 2.24 * 30) * hz / 30;
  const bis = bahn === 'bogen' || bahn === 'gegenbogen' ? 2 * ende : ende + pause;
  const glanz = knoten(tier.objekt, 'Glanz') as SkinnedMesh;
  const letzte = laeufe.map(() => new Vector3());
  for (let i = 1 - 1.5 * hz; i <= bis; i++) {
    const geht = i > 0 && !(i > halt && i <= halt + pause);
    if (geht) {
      l.tempo = 1;
      l.gang += (1 - l.gang) * schritt * 3;
      const dreht = bahn === 'abbiegen' ? i >= .5 * 2.24 * hz : (bahn === 'bogen' || bahn === 'gegenbogen') && i <= ende;
      if (dreht) l.kurs = kursNach('k7-wolf', 'ruhig', l.kurs, (bahn === 'gegenbogen' ? -1 : 1) * (Math.PI - .05), schritt, l.gang);
      l.x -= Math.sin(l.kurs) * .5 * schritt;
      l.z -= Math.cos(l.kurs) * .5 * schritt;
    }
    tier.zeichne(l, schritt, undefined, 0, mass);
    if (i < 0) continue;
    pfoten.push(zehen.map(o => ort(o).toArray()));
    if (!spur) continue;
    const bild = spur.bilder.at(-1)!;
    bilder.push(bild);
    if (geht) {
      const a = bild.clips.find(c => c.name === 'Walk')!;
      nah(a.zeit / a.dauer, bild.gang!.phase);
      const umlauf = (i > halt ? i - pause : i) / hz / 2.24 - bild.gang!.phase;
      nah(umlauf, Math.round(umlauf));
      assert.deepEqual(bild.stand, starts.map(ab => (a.zeit / a.dauer - ab + 1) % 1 < .62));
    } else assert.equal(bild.gang, undefined);
    if (!nurRig) {
      tier.objekt.updateMatrixWorld(true);
      assert.equal(bild.sohlen!.length, 4);
      for (const [j, s] of bild.sohlen!.entries()) {
        assert.ok([s.fell, s.ballen, s.kralle, s.weg].every(Number.isFinite));
        nah(s.ort[1], Math.min(s.ballen, s.kralle));
        if (i) {
          // Unabhängig am abgebildeten Netz nachlesen. Ein Wechsel der
          // tiefsten Ecke ist kein Gleiten um deren gegenseitigen Abstand.
          const vor = bilder[i - 1].sohlen![j];
          const mesh = vor.teil === 'kralle' ? glanz : fell;
          const v = mesh.getVertexPosition(vor.index, letzte[j]).applyMatrix4(mesh.matrixWorld);
          nah(s.weg, Math.hypot(v.x - vor.ort[0], v.z - vor.ort[2]));
          nah(s.abstandFolge!, v.y);
        }
      }
    }
    k.forEach((glieder, j) => {
      const laenge = laengen(glieder);
      // D859 prüft vor der Führung ab 2 Modell-mm und setzt den Fuß
      // erst ab 0,1 Welt-mm Rest nach. Den Fehler der eigentlichen
      // Dreigelenklösung separat gegen diese zweite Grenze prüfen.
      laenge.forEach((wert, h) => {
        const fehler = Math.abs(wert - ruhe[j][h]);
        laengenfehler = Math.max(laengenfehler, fehler);
        assert.ok(fehler <= .002 * mass + .0001);
        if (modus === '1' && j === 1 && h === 2 && i > 0 && i < hz * 2.24 * .62) {
          assert.ok(fehler < .0001);
          reichweite = Math.max(reichweite, ort(glieder[0]).distanceTo(ort(glieder[3])));
          assert.ok(reichweite < summe(ruhe[j]));
        }
      });
    });
    if (bahn === 'gerade' && bild.stand[1] && i / hz < 2.24) {
      tier.objekt.updateMatrixWorld(true);
      const punkte = sohlenpunkte.map(punkt);
      hoehen.push(Math.min(...punkte.map(v => v.y)));
      if (!i) sohlenpunkt = punkte.findIndex(v => v.y === hoehen[0]);
      netz.push(punkte[sohlenpunkt]);
    }
  }
  tier.loese();
  return { bilder, pfoten, netz, hoehen, laengenfehler, reichweite };
}

function strecke(punkte: Vector3[], stand?: boolean[]) {
  let weg = 0, sprung = 0, raum = 0, standRaum = 0;
  for (let i = 1; i < punkte.length; i++) {
    const a = punkte[i - 1], b = punkte[i];
    raum = Math.max(raum, a.distanceTo(b));
    if (stand && !(stand[i - 1] && stand[i])) continue;
    standRaum = Math.max(standRaum, a.distanceTo(b));
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    weg += d;
    sprung = Math.max(sprung, d);
  }
  return [weg, sprung, raum, standRaum].map(mm);
}
function wege(b: Bild[], fest = false) {
  return starts.map((_, j) => strecke(b.map(v => new Vector3(...v.nachher[j + 1])), b.map(v => (fest ? v.fest : v.stand)[j])));
}

// Weder die Stützspur noch die Durchdringung nach Höhe, Halt oder
// Nachsatz aussortieren. Die Berührungszeit separat ausweisen. Die
// numerische Toleranz von 0,1 mm stammt aus der D859-Restprüfung oben.
const toleranz = .0001;
function oberflaeche(bilder: Bild[], hz: number) {
  return laeufe.map((_, j) => {
    const netz = bilder.map(b => b.sohlen![j]);
    let weg = 0, kontakt = 0, beruehrt = 0, schnitt = 0, spalt = 0, maximal = 0, alle = 0;
    for (let i = 0; i < bilder.length; i++) {
      const s = netz[i];
      if (s.ort[1] < -toleranz) schnitt++;
      if (bilder[i].stand[j]) spalt = Math.max(spalt, s.ort[1]);
      if (!i) continue;
      alle += s.weg;
      if (bilder[i].stand[j] && bilder[i - 1].stand[j]) {
        weg += s.weg;
        maximal = Math.max(maximal, s.weg);
      }
      if (s.ort[1] <= toleranz && netz[i - 1].ort[1] <= toleranz) {
        kontakt += s.weg;
        beruehrt++;
      }
    }
    const tief = (teil: 'ballen' | 'kralle' | 'fell') => mm(Math.min(...netz.map(s => s[teil])));
    return { ballen: tief('ballen'), kralle: tief('kralle'), fell: tief('fell'),
      rig: mm(Math.min(...bilder.map(b => b.nachher[j + 1][1]))), spalt: mm(spalt),
      stuetze: mm(weg), maximal: mm(maximal), alle: mm(alle), kontakt: mm(kontakt), kontaktS: beruehrt / hz, schnitt };
  });
}

for (const hz of [30, 60, 120]) for (const bahn of ['gerade', 'bogen', 'gegenbogen', 'abbiegen', 'stopp'] as const) {
  const alt = k7Folge(hz, bahn, 'vergleich'), neu = k7Folge(hz, bahn, '1', true), ende = Math.round(3.2 * hz);
  const spiel = k7Folge(hz, bahn, '1');
  const frei = k7Folge(hz, bahn, '1', false, true);
  const geloest = laeufe.map(() => false);
  assert.deepEqual(k7Folge(hz, bahn).pfoten, alt.pfoten, 'Vergleich entspricht der Vorgabe ohne Schalter');
  for (const [i, bild] of spiel.bilder.entries()) {
    const vor = alt.bilder[i];
    assert.deepEqual(bild.clips, vor.clips);
    assert.deepEqual(bild.vorher, vor.vorher);
    assert.deepEqual(bild.stand, vor.stand);
    assert.deepEqual(bild.fest, neu.bilder[i].fest);
    assert.deepEqual(bild.nachher[0], vor.nachher[0]);
    const probe = frei.bilder[i];
    assert.deepEqual(probe.clips, bild.clips);
    assert.deepEqual(probe.vorher, bild.vorher);
    assert.deepEqual(probe.stand, bild.stand);
    assert.deepEqual(probe.fest, bild.fest);
    assert.deepEqual(probe.nachher[0], bild.nachher[0]);
    for (const [j, s] of bild.sohlen!.entries()) {
      assert.ok(s.ort[1] >= -toleranz, [hz, bahn, i, laeufe[j].pfote, s.teil, mm(s.ort[1])].join(' '));
      const t = probe.sohlen![j], a = bild.nachher[j + 1], b = probe.nachher[j + 1];
      assert.ok(Math.min(t.ballen, t.kralle) >= -toleranz);
      nah(a[0], b[0]); nah(a[2], b[2]);
      if (i && bild.zusammen) {
        const davor = spiel.bilder[i - 1], war = krallenKontakt(davor.sohlen![j], s);
        const ist = krallenKontakt(frei.bilder[i - 1].sohlen![j], t);
        assert.ok(!ist || war, 'Kein neues Krallenkontaktpaar');
        if (davor.stand[j] && bild.stand[j]) {
          assert.equal(ist, war);
          nah(s.weg, t.weg);
          assert.deepEqual(t.hautFolge, s.hautFolge);
        }
        if (!davor.stand[j] && !bild.stand[j] && war && !ist) geloest[j] = true;
      }
      if (bild.stand[j] || bild.fest[j] || !bild.gang || bild.clips.length !== 1) {
        assert.deepEqual(b, a);
        assert.deepEqual(t.hautOrt, s.hautOrt);
        assert.deepEqual(t.ort, s.ort);
        assert.equal(t.schwungfrei, undefined);
      } else {
        const hub = t.schwungfrei?.hub ?? 0;
        nah(b[1] - a[1], hub);
        nah(t.kralle - s.kralle, hub);
        assert.ok(hub >= 0);
        if (hub) {
          const zehenhub = bild.vorher[j + 1][1] - raster[Math.round(starts[j] * 24)][j].y * mass;
          assert.ok(t.kralle <= Math.min(zehenhub, s.ballen) + toleranz);
        }
      }
    }
  }
  if (bahn === 'gerade') assert.ok(geloest.every(Boolean), 'Schwungkontakt an allen vier Pfoten gelöst');
  const vorher = oberflaeche(alt.bilder, hz), nachher = oberflaeche(spiel.bilder, hz);
  console.log('K7 Netz mm, VL HL VR HR', hz, bahn, vorher, '→', nachher);
  if (bahn === 'stopp') {
    assert.equal(spiel.bilder.filter(b => !b.gang).length, 1 + 1.5 * hz);
    continue;
  }
  if (bahn === 'gerade') {
    assert.ok(nachher[0].stuetze < vorher[0].stuetze, 'VL Materialweg über die gesamte Clipstütze');
    for (const [j, s] of nachher.entries()) {
      assert.ok(vorher[j].ballen < 0 && vorher[j].kralle < 0 && vorher[j].fell < 0);
      assert.ok(s.kontaktS > 0 && s.spalt <= vorher[j].spalt + mm(toleranz));
    }
    if (hz === 60) {
      const hinten = alt.bilder[83].sohlen![1];
      assert.equal(mm(hinten.ballen), -42.401);
      assert.equal(mm(hinten.kralle), -69.245);
      assert.equal(mm(hinten.fell), -50.759);
      assert.equal(hinten.teil, 'kralle');
      assert.ok(alt.bilder[83].nachher[2][1] > 0);
      assert.ok(Math.abs(spiel.bilder[83].sohlen![1].kralle) <= toleranz);
    }
  }
  assert.ok(neu.laengenfehler <= alt.laengenfehler + 1e-6);
  neu.bilder.forEach((bild, i) => {
    const vor = alt.bilder[i];
    assert.deepEqual(bild.clips, vor.clips);
    assert.deepEqual(bild.vorher, vor.vorher);
    assert.deepEqual(bild.stand, vor.stand);
    assert.deepEqual(bild.nachher[0], vor.nachher[0]);
    // Nach dem ersten Schwung muss FFBL wieder exakt im Bestand liegen.
    if (i >= 2.24 * hz) assert.deepEqual(bild.nachher[2], vor.nachher[2]);
    for (const j of [0, 2, 3]) assert.equal(bild.fest[j], vor.fest[j]);
    if (bahn === 'gerade') for (const j of [0, 2, 3]) assert.deepEqual(bild.nachher[j + 1], vor.nachher[j + 1]);
  });
  const a = wege(alt.bilder.slice(0, ende + 1)), b = wege(neu.bilder.slice(0, ende + 1));
  console.log('K7', hz, bahn, 'mm Weg / Maximum Stütze horizontal / Maximum 3D gesamt / 3D Stütze, VL HL VR HR', a, '→', b);
  if (bahn === 'abbiegen') {
    // Übergang selbst, bevor der anschließende Bogen die Maxima bestimmt.
    const wechsel = Math.ceil(.5 * 2.24 * hz);
    assert.ok(wege(neu.bilder.slice(wechsel - 1, wechsel + 1))[1][2] < a[1][2]);
  }
  for (const von of alt.bilder.length > ende + 1 ? [0, ende] : [0]) {
    const normal = wege(alt.bilder.slice(von, von + ende + 1)), probe = wege(neu.bilder.slice(von, von + ende + 1));
    if (von) console.log('K7', hz, 'gerade nach', bahn, normal, '→', probe);
    probe.forEach((werte, j) => werte.forEach((wert, h) => assert.ok(wert <= normal[j][h], [hz, bahn, von, j, h, wert, normal[j][h]].join(' '))));
  }
  if (bahn !== 'gerade') continue;
  const ab = Math.ceil(.25 * hz);
  console.log('HL', hz, 'Hüfte bis Fuß / Kettenlänge mm', mm(neu.reichweite), mm(summe(ruhe[1])));
  for (const folge of [alt, neu]) {
    const { bilder, netz, hoehen } = folge;
    const bis = bilder.findIndex(b => !b.stand[1]);
    assert.equal(bis, Math.ceil(2.24 * .62 * hz));
    console.log('HL', hz, folge === alt ? 'normal' : 'Probe', 'erste Stütze Bilder 0…', bis - 1,
      'mm', wege(bilder.slice(0, bis))[1], 'ab Bild', ab, wege(bilder.slice(ab))[1],
      'fest', wege(bilder.slice(ab), true)[1], 'Sohlenpunkt', strecke(netz), 'Höhen mm', [Math.min(...hoehen), Math.max(...hoehen)].map(mm));
  }
  if (hz === 60) {
    assert.equal(wege(alt.bilder.slice(ab))[1][0], 160.768);
    assert.equal(wege(alt.bilder.slice(ab), true)[1][0], 2.693);
    assert.equal(alt.bilder.findIndex(b => !b.fest[1]), 9);
    const zug = (i: number) => new Vector3(...alt.bilder[i].vorher[2]).setY(0)
      .distanceTo(new Vector3(...alt.bilder[0].nachher[2]).setY(0));
    assert.ok(zug(8) < .20 * mass && zug(9) > .20 * mass);
    console.log('Abstand zum Idle-Anker, mm, Bilder 8/9/11', [8, 9, 11].map(i => mm(zug(i))));
  }
  assert.equal(b[1][0], 0);
  assert.ok(strecke(neu.netz)[2] < strecke(alt.netz)[2]);
  assert.ok(wege(neu.bilder.slice(ab), true)[1][0] < wege(alt.bilder.slice(ab), true)[1][0]);
  assert.ok(wege(neu.bilder.slice(ab))[1][3] < wege(alt.bilder.slice(ab))[1][3]);
  assert.ok(neu.bilder.slice(0, neu.netz.length).every(b => b.fest[1]));
  assert.ok(strecke(neu.netz)[0] < strecke(alt.netz)[0]);
  assert.ok(Math.max(...neu.hoehen) < Math.max(...alt.hoehen));
  nah(Math.min(...neu.hoehen), Math.min(...alt.hoehen));
}

for (const datei of ['spuerfuchs-endwirt', 'spuerfuchs-marionette']) {
  const vorlage = await lade(datei);
  const bau06 = datei === 'spuerfuchs-endwirt';
  const lauf = (fall: Fall, modus: Gangprobe) => {
    const f = baueSpuerfuchsBewegung(vorlage, FUCHSMASS, eben);
    assert.equal(f.objekt.userData.gangprobe, undefined);
    const spur = f.pruefeGang(modus);
    folge('spuerfuchs', fall, l => f.zeichne(l, dt));
    f.loese();
    return spur;
  };
  for (const fall of faelle) {
    const alt = lauf(fall, 'vergleich'), neu = lauf(fall, '1');
    const a = befund(datei + ' ' + fall + ' Bestand', alt);
    const b = befund(datei + ' ' + fall + ' Probe', neu);
    assert.deepEqual(a.standS, b.standS);
    assert.deepEqual(a.vorher, b.vorher);
    assert.equal(a.nachher.rumpfHubM, b.nachher.rumpfHubM);
    assert.ok(summe(b.nachher.gleitenM) < summe(a.nachher.gleitenM));
    if (fall === 'gerade') nah(b.umlaufS.Schritt!, (bau06 ? .55 * .46 : .44) * FUCHSMASS / .5);
    if (bau06 && fall === 'wende') assert.ok(Math.max(...b.nachher.gleitenM) < .001, 'unter 1 mm je Stützspur');
    if (bau06 && fall === 'bogen') assert.ok(a.nachher.gleitenM[0] > .15 && b.nachher.gleitenM[0] < .001);
    for (const [i, bild] of neu.bilder.entries()) {
      assert.deepEqual(bild.clips, alt.bilder[i].clips);
      assert.deepEqual(bild.stand, alt.bilder[i].stand);
      assert.deepEqual(bild.nachher[0], alt.bilder[i].nachher[0]);
      const schritt = bild.clips.find(c => c.name === 'Schritt');
      if (!schritt || i < 98) continue;
      if (bau06) {
        const maske = vertrag.clips.Schritt.bahn[Math.round(schritt.zeit * vertrag.fps)][3];
        assert.deepEqual(bild.stand, [1, 2, 4, 8].map(bit => !!(maske & bit)));
        if (fall === 'gerade') {
          nah(schritt.dauer, 1.6);
          nah(schritt.zeit, .55 + ((i - 89) * dt * .5 / FUCHSMASS / .46) % .55);
        }
      }
      bild.stand.forEach((steht, j) => {
        if (!steht) assert.deepEqual(bild.nachher[j + 1], alt.bilder[i].nachher[j + 1], 'Schwung unverändert');
      });
    }
  }
  // Am Hang die tatsächliche Kette prüfen. Auch der Vergleichsgriff darf
  // die Ausgangsbewegung nicht ändern. Kein Längengewinn durch die Korrektur.
  const [ohne, alt, neu] = Array.from({ length: 3 }, () => baueSpuerfuchsBewegung(vorlage, FUCHSMASS, x => x * .02));
  alt.pruefeGang('vergleich');
  const spur = neu.pruefeGang('1');
  folge('spuerfuchs', 'bogen', l => {
    l.y = .02 * l.x;
    const [a, b, c] = [ohne, alt, neu].map(f => f.zeichne(l, dt));
    for (const [j, fuss] of c.fuesse.entries()) {
      const ort = (o: typeof fuss.zeh) => o.getWorldPosition(new Vector3());
      const vor = b.fuesse[j];
      assert.deepEqual(ort(a.fuesse[j].zeh), ort(vor.zeh));
      nah(ort(vor.oben).distanceTo(ort(vor.zeh)), ort(fuss.oben).distanceTo(ort(fuss.zeh)));
      const drehung = (o: typeof fuss.zeh) => o.getWorldQuaternion(new Quaternion()).normalize();
      assert.ok(drehung(fuss.zeh).angleTo(drehung(vor.zeh)) < 1e-5);
    }
  });
  neu.setzeAbstand(100);
  neu.zeichne(start(), dt);
  neu.setzeAbstand(0);
  neu.zeichne(start(), dt);
  assert.equal(spur.bilanz(-2).dauerS, 0, 'Kein Gleiten über eine Messlücke');
  for (const f of [ohne, alt, neu]) f.loese();
}

// Quaternius Animated Animal Pack (CC0), nur Clipvergleich. Keine Standmaske,
// keine Annahme über Maßstab, Bodenkontakt oder eine Gangart der lebenden Art.
for (const art of ['k7-wolf', 'spuerfuchs', 'grathorn', 'nebelgams']) {
  const { scene, animations } = await lade('kampf/' + art);
  const mischer = new AnimationMixer(scene);
  for (const name of ['Walk', 'Gallop']) {
    const clip = animations.find(a => a.name === name)!;
    mischer.clipAction(clip).play();
    const punkte = ['Body', 'FFL', 'FFR', 'FFBL', 'FFBR'].map(n => scene.getObjectByName(n)!);
    const bilder = Array.from({ length: 60 }, (_, i) => {
      mischer.setTime(clip.duration * i / 60);
      return punkte.map(p => p.getWorldPosition(new Vector3()).y);
    });
    const hub = punkte.map((_, i) => Math.max(...bilder.map(b => b[i])) - Math.min(...bilder.map(b => b[i])));
    assert.ok(hub.slice(1).every(h => h > 0));
    console.log('Quaternius', art, name, clip.duration.toFixed(6), 's, Hub Modelleinheiten', hub.map(h => +h.toFixed(4)));
    mischer.stopAllAction();
  }
}
