/** D1057 · Diagnose am gepackten K7. Über die M1-Sperre mit
 * node --import tsx tools/mess/wolfkontakt.ts [30|60|120].
 * Ebene, Maßstab, Anlauf und Bahnen wie in tests/gangprobe.test.ts.
 * Beim Wechsel nach dem ersten Bogen mit derselben Walk-Uhr zurückdrehen. */
import { Vector3, type Object3D, type SkinnedMesh } from 'three';
import { lade } from '../../tests/tierlader.js';
import { gangbilanz } from '../../src/world/gangprobe.js';
import { baueGelenktier } from '../../src/world/gelenktier.js';
import { kursNach } from '../../src/world/tierkurs.js';
import { WOLF_K7 } from '../../src/world/wolf-bewegung.js';

const hz = Number(process.argv[2] ?? 60);
if (![30, 60, 120].includes(hz)) throw Error('30, 60 oder 120 Hz angeben');
const k7 = await lade('k7-wolf-gelenk');
const dt = 1 / hz, ende = Math.round(3.2 * hz), anlauf = Math.ceil(.25 * hz), mass = 1.4;
const mm = (m: number) => +(1000 * m).toFixed(3);
const toleranz = .0001; // D859 und gangprobe.test.ts, nur für die Kontaktbilanz
type Bild = Parameters<typeof gangbilanz>[0][number] & { marken: Vector3[] };

const ketten = (o: Object3D) => WOLF_K7.laeufe!.map(l => [...l.gelenke, l.fuss].map(n => o.getObjectByName(n)!));
const von = new Vector3(), bis = new Vector3();
const laenge = (k: Object3D[], i: number) => k[i].getWorldPosition(von).distanceTo(k[i + 1].getWorldPosition(bis));
const ruhe = ketten(k7.scene).map(k => k.slice(1).map((_, i) => mass * laenge(k, i)));

function bilanz(bilder: Bild[], j: number) {
  let rig = 0, vor = 0, haut = 0, marke = 0, drehung = 0, verformung = 0, material = 0;
  let kontakt = 0, intervalle = 0, anker = 0, versatz = 0, rest = 0;
  let krallenweg = 0, krallenintervalle = 0;
  let vorwaerts = 0, rueckwaerts = 0, ballen = Infinity, kralle = Infinity;
  for (const [i, b] of bilder.entries()) {
    const s = b.sohlen![j], q = b.nachher[j + 1];
    ballen = Math.min(ballen, s.ballen);
    kralle = Math.min(kralle, s.kralle);
    const x = q[0] - s.rigVor[0], z = q[2] - s.rigVor[2];
    versatz = Math.max(versatz, Math.hypot(x, z));
    if (s.zweiterAnker) {
      const [ax, az] = s.zweiterAnker;
      anker = Math.max(anker, Math.hypot(ax, az));
      rest = Math.max(rest, Math.hypot(x - ax, z - az));
    }
    const a = bilder[i - 1], f = s.hautFolge;
    if (!a || !b.zusammen || !a.stand[j] || !b.stand[j] || !f) continue;
    const t = a.sohlen![j], p = a.nachher[j + 1];
    marke += Math.hypot(b.marken[j].x - a.marken[j].x, b.marken[j].z - a.marken[j].z);
    const dx = q[0] - p[0], dz = q[2] - p[2];
    const hautX = f.ort[0] - t.hautOrt[0], hautZ = f.ort[2] - t.hautOrt[2];
    const laengs = -hautX * Math.sin(b.kurs) - hautZ * Math.cos(b.kurs);
    vorwaerts += Math.max(0, laengs);
    rueckwaerts += Math.max(0, -laengs);
    vor += Math.hypot(s.rigVor[0] - t.rigVor[0], s.rigVor[2] - t.rigVor[2]);
    rig += Math.hypot(dx, dz);
    material += s.weg;
    haut += Math.hypot(hautX, hautZ);
    // Vektoren zerlegen, erst dann Beträge bilden. Keine Differenz von Wegsummen.
    drehung += Math.hypot(f.starr[0] - t.hautOrt[0] - dx, f.starr[2] - t.hautOrt[2] - dz);
    verformung += Math.hypot(f.ort[0] - f.starr[0], f.ort[2] - f.starr[2]);
    // Keine Luftstrecke, durchgesteckte Kralle oder abgehobene alte Ecke als Gleiten zählen.
    if (Math.abs(t.ballen) <= toleranz && Math.abs(f.abstand) <= toleranz &&
        Math.min(t.kralle, s.kralle, s.ballen) >= -toleranz) {
      kontakt += Math.hypot(hautX, hautZ);
      intervalle++;
    }
    if (t.teil === 'kralle' && Math.abs(t.kralle) <= toleranz && s.abstandFolge !== undefined &&
        Math.abs(s.abstandFolge) <= toleranz && Math.min(s.kralle, s.ballen) >= -toleranz) {
      krallenweg += s.weg;
      krallenintervalle++;
    }
  }
  return { rigVor: mm(vor), rig: mm(rig), idleMarke: mm(marke), haut: mm(haut),
    vorwaerts: mm(vorwaerts), rueckwaerts: mm(rueckwaerts),
    drehung: mm(drehung), verformung: mm(verformung), hautOderKralle: mm(material),
    kontakt: intervalle ? mm(kontakt) : null, intervalle, ballenMin: mm(ballen), kralleMin: mm(kralle),
    krallenkontakt: krallenintervalle ? mm(krallenweg) : null, krallenintervalle,
    ankerMax: mm(anker), versatzMax: mm(versatz), ankerRestMax: mm(rest) };
}

for (const bahn of ['gerade', 'bogen', 'gegenbogen', 'abbiegen', 'wechsel', 'stopp']) {
  const lage = { x: 0, y: 0, z: 0, kurs: 0, tempo: 0, gang: 0, amOrt: false };
  const laeufe = (['rig', '1', 'hoehe', 'doppelt', 'vergleich'] as const).map(modus => {
    const tier = baueGelenktier(WOLF_K7, k7, () => 0);
    const spur = tier.pruefeGang(modus)!;
    const fell = tier.objekt.getObjectByName('Fell') as SkinnedMesh;
    return { tier, spur, fell, bilder: [] as Bild[], abweichung: [0, 0, 0, 0],
      glieder: ketten(tier.objekt), laengenfehler: [0, 0, 0, 0], fundorte: [] as string[], antrittHL: 0 };
  });
  const pause = bahn === 'stopp' ? 1.5 * hz : 0;
  const halt = Math.floor((.25 + .62) * 2.24 * 30) * hz / 30;
  const bogen = bahn === 'bogen' || bahn === 'gegenbogen' || bahn === 'wechsel';
  const punkt = new Vector3();
  for (let i = 1 - 1.5 * hz; i <= (bogen ? 2 * ende : ende + pause); i++) {
    if (i > 0 && !(i > halt && i <= halt + pause)) {
      lage.tempo = 1;
      lage.gang += (1 - lage.gang) * dt * 3;
      if (bahn === 'abbiegen' ? i >= .5 * 2.24 * hz : bogen && (i <= ende || bahn === 'wechsel')) {
        const ziel = i > ende ? 0 : (bahn === 'gegenbogen' ? -1 : 1) * (Math.PI - .05);
        lage.kurs = kursNach('k7-wolf', 'ruhig', lage.kurs, ziel, dt, lage.gang);
      }
      lage.x -= Math.sin(lage.kurs) * .5 * dt;
      lage.z -= Math.cos(lage.kurs) * .5 * dt;
    }
    for (const lauf of laeufe) {
      lauf.tier.zeichne(lage, dt, undefined, 0, mass);
      if (i < 0) continue;
      const bild = lauf.spur.bilder.at(-1)!;
      // Feste Marken aus dem letzten Idle-Bild der Referenz. Auch nach
      // Abheben und Wenden dieselben Indizes, unabhängig von der Kontaktbilanz.
      const idle = laeufe[0].bilder[0] ?? bild;
      const marken = idle.sohlen!.map(s => lauf.fell.getVertexPosition(s.hautIndex, new Vector3()).applyMatrix4(lauf.fell.matrixWorld));
      lauf.bilder.push({ ...bild, marken });
      // In allen Varianten die identische Hautstelle von tiere18 vergleichen,
      // selbst wenn die jeweilige tiefste Ecke eine andere ist.
      for (const [j, s] of laeufe[0].bilder[i].sohlen!.entries()) {
        const v = lauf.fell.getVertexPosition(s.hautIndex, punkt).applyMatrix4(lauf.fell.matrixWorld);
        lauf.abweichung[j] = Math.max(lauf.abweichung[j], Math.hypot(v.x - s.hautOrt[0], v.z - s.hautOrt[2]));
        for (const [h, l] of ruhe[j].entries()) {
          const k = lauf.glieder[j], ist = laenge(k, h), fehler = Math.abs(ist - l);
          if (fehler > lauf.laengenfehler[j]) {
            lauf.laengenfehler[j] = fehler;
            lauf.fundorte[j] = `Bild ${i} ${k[h].name}–${k[h + 1].name} Soll/Ist ${mm(l)}/${mm(ist)}`;
          }
          if (j === 1 && h === 2 && i > 0 && i < hz * 2.24 * .62) lauf.antrittHL = Math.max(lauf.antrittHL, fehler);
        }
      }
    }
  }
  const bestand = laeufe.find(l => l.spur.modus === 'vergleich')!.bilder;
  for (const { tier, spur, bilder, abweichung, laengenfehler, fundorte, antrittHL } of laeufe) {
    console.log(hz, bahn, spur.modus, 'mm VL HL VR HR, größte horizontale Hautabweichung zu rig', abweichung.map(mm));
    console.log('Größter Gliedlängenfehler in mm', laengenfehler.map(mm), fundorte, 'HL letztes Glied Antritt', mm(antrittHL));
    if ((spur.modus === 'rig' || spur.modus === '1') && !pause) {
      // Gleicher Rückkehrpunkt wie im Rigtest, auch innerhalb der Netzprobe.
      const ab = bilder.findIndex((b, i) => {
        const ort = spur.modus === 'rig' ? b.nachher[2] : b.sohlen![1].rigVor;
        return i >= 2.24 * hz && ort.some((x, h) => !Object.is(x, bestand[i].nachher[2][h]));
      });
      console.log('FFBL nach erstem Schwung, erstes abweichendes Rigbild', ab < 0 ? null : ab);
    }
    if (spur.modus === '1' || spur.modus === 'hoehe') {
      const i = bilder.findIndex(b => b.sohlen!.some(s => Math.min(s.ballen, s.kralle) < -toleranz));
      if (i >= 0) {
        const j = bilder[i].sohlen!.findIndex(s => Math.min(s.ballen, s.kralle) < -toleranz);
        console.log('Erster Schnitt', i, WOLF_K7.laeufe![j].pfote, bilder[i].sohlen![j], bilder[i].nachher[j + 1]);
      }
    }
    if (bahn === 'gerade') {
      console.log('VL Materialweg gesamte Clipstütze in mm', bilanz(bilder, 0).hautOderKralle);
      if (hz === 30) console.log('HR Bild 2 Kralle in mm', mm(bilder[2].sohlen![3].kralle));
    }
    if (bahn === 'gerade' && hz === 60) {
      const halt = gangbilanz(bilder.slice(anlauf).map(b => ({ ...b, stand: b.fest })));
      const summe = (wege: number[]) => mm(wege.reduce((a, b) => a + b, 0));
      console.log('Zeile 88, Summe fest vor/nach in mm', summe(halt.vorher.gleitenM), summe(halt.nachher.gleitenM));
      console.log('HL Bild 83', bilder[83].sohlen![1]);
    }
    const grenzen = bogen ? [0, ende, 2 * ende] : [0, anlauf, ende + pause];
    for (const [k, bis] of grenzen.slice(1).entries()) {
      const teil = bilder.slice(grenzen[k], bis + 1);
      console.log('Bilder', grenzen[k], bis, WOLF_K7.laeufe!.map((_, j) => bilanz(teil, j)));
    }
    tier.loese();
  }
}
