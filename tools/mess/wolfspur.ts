/** D1057 · Ein gespeicherter K7-Nahnetzlauf, keine Simulation.
 * m1-sperre.sh node --import tsx tools/mess/wolfspur.ts .cache/belege/wolf22/1-takt1-spur.json
 * Indizes ab null. XZ-Wege in mm, Zeiten in Spielsekunden. */
import { readFile } from 'node:fs/promises';
import { Vector3, type SkinnedMesh } from 'three';
import { gangbilanz } from '../../src/world/gangprobe.js';
import { krallenKontakt } from '../../src/world/wolfkontakt.js';
import { lade } from '../../tests/tierlader.js';

type Bild = Parameters<typeof gangbilanz>[0][number];
const { knoten, bilder }: { knoten: string[]; bilder: Bild[] } = JSON.parse(await readFile(process.argv[2], 'utf8'));
if (knoten.join() !== 'Body,FFL,FFBL,FFR,FFBR' || bilder.length < 2) throw Error('K7-Spur erwartet');
const pfoten = knoten.slice(1);
const mm = (m: number) => +(1000 * m).toFixed(6);
const weg = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const sohle = (i: number, j: number) => {
  const s = bilder[i].sohlen?.[j];
  if (!s) throw Error(`Keine Netzprobe in Bild ${i}, Pfote ${j}`);
  return s;
};

// Beide gepackten Skelette mit ihren Elternmatrizen. Blick vom Schwanz zum Kopf (−Z).
for (const datei of ['kampf/k7-wolf', 'k7-wolf-gelenk']) {
  const { scene, animations, parser } = await lade(datei);
  const netz = scene.getObjectByName(datei.startsWith('kampf/') ? 'Wolf' : 'Fell') as SkinnedMesh;
  const ort = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new Vector3());
  console.log(datei, 'Walk s', animations.find(a => a.name === 'Walk')!.duration, 'Kopf/Rute Z', ort('Head').z, ort('Tail1').z);
  console.table(pfoten.map((name, j) => {
    const { x, z } = ort(name), knochen = netz.skeleton.bones.findIndex(b => b.name === name);
    const seite = (z < 0 ? 'V' : 'H') + (x < 0 ? 'L' : 'R');
    return { j, punkt: j + 1, name, seite, knochen, knoten: parser.json.skins[0].joints[knochen], x, z };
  }));
}

// Nur benachbarte Paare. Beide Randintervalle der Blende gehören zum Übergang.
const paare = bilder.flatMap((b, i) => {
  if (!i || !b.zusammen) return [];
  const a = bilder[i - 1], delta = b.kurs - a.kurs;
  const grad = Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI;
  const rein = (name: string) => [a, b].every(v => v.clips.length === 1 && v.clips[0].name === name);
  const phase = rein('Walk') ? 'Walk' : rein('Idle') ? 'Idle' : b.gang ? 'Anlauf' : 'Stopp';
  const art = weg(a.wurzel, b.wurzel) ? (grad ? 'Bogen' : 'gerade') : (grad ? 'Standwende' : 'Stillstand');
  return [{ i, a, b, grad, gruppe: phase + ' ' + art }];
});
console.log('Intervalle', paare.length, 'Lücken vor Bild', bilder.flatMap((b, i) => i && !b.zusammen ? [i] : []));
const summe = (werte: number[]) => werte.reduce((a, b) => a + b, 0);
const bilanz = (reihe: typeof paare, alle = false) => pfoten.map((name, j) => {
  const stand = reihe.filter(({ a, b }) => a.stand[j] && b.stand[j]);
  const fest = ({ a, b }: typeof paare[number]) => a.fest[j] && b.fest[j];
  const rig = (p: typeof paare, art: 'vorher' | 'nachher' = 'nachher') =>
    mm(summe(p.map(({ a, b }) => weg(a[art][j + 1], b[art][j + 1]))));
  // Wie gangprobe.test.ts und wolfkontakt.ts, auf Gelände mit lokalem Bodenabstand.
  // Die alte Ecke erneut lesen. Auch eine andere, tiefer eingedrungene Ecke ausschließen.
  const haut: number[] = [], kralle: number[] = [], tol = .0001; // D859 in m
  let spitze = 0, rigAufHaut = 0, drehung = 0, verformung = 0;
  for (const { i, a, b } of alle ? reihe : stand) {
    const s = sohle(i - 1, j), t = sohle(i, j), f = t.hautFolge;
    if (!f || f.index !== s.hautIndex || t.abstandFolge == null) throw Error(`Fehlender Folgepunkt ${name} Bild ${i}`);
    if (Math.min(s.ballen, t.ballen, s.kralle, t.kralle) < -tol) continue;
    if (Math.abs(s.ballen) <= tol && Math.abs(f.abstand) <= tol) {
      // Dieselbe Marke nur verschoben, starr mitgedreht und tatsächlich verformt.
      const p = a.nachher[j + 1], q = b.nachher[j + 1];
      rigAufHaut += weg(p, q);
      drehung += weg(s.hautOrt.map((x, h) => x + (q[h] - p[h])), f.starr);
      verformung += weg(f.starr, f.ort);
      haut.push(weg(s.hautOrt, f.ort));
    }
    if (krallenKontakt(s, t)) {
      kralle.push(t.weg);
      if (!spitze || t.weg > sohle(spitze, j).weg) spitze = i;
    }
  }
  return { name, ...(alle ? {} : { stand: stand.length, vorher: rig(stand, 'vorher'), nachher: rig(stand),
    fest: rig(reihe.filter(fest)), beides: rig(stand.filter(fest)) }),
    hautN: haut.length, haut: haut.length ? mm(summe(haut)) : null,
    rigAufHaut: mm(rigAufHaut), drehung: mm(drehung), verformung: mm(verformung),
    kralleN: kralle.length, kralle: kralle.length ? mm(summe(kralle)) : null,
    maxKralle: spitze ? mm(sohle(spitze, j).weg) : null, bisBild: spitze || null };
});
console.log('Gesamt, Rig je Maske, Haut und Kralle innerhalb stand');
console.table(bilanz(paare));
console.log('Kontakt auch außerhalb stand');
console.table(bilanz(paare, true));
// Nur zwei freie Walk-Bilder. Nicht die gemischten Randpaare der
// Stütze dem Schwung zurechnen. Glanz hängt starr an FF/FFB, daher
// lässt sich am erreichten XZ die reine Höhenführung herausrechnen.
console.log('Freier Walk, gleiche Krallenecke, mm (vor Y am endgültigen XZ)');
console.table(pfoten.map((name, j) => {
  const frei = (b: Bild) => b.clips.length === 1 && b.clips[0].name === 'Walk' &&
    b.gang?.name === 'Walk' && !b.stand[j] && !b.fest[j];
  const reihe = paare.filter(({ a, b }) => frei(a) && frei(b));
  const kontakt = reihe.filter(({ i }) => krallenKontakt(sohle(i - 1, j), sohle(i, j)));
  // B enthält den Zustand vor dem Zusatzhub. Auch bei freigewordener
  // Spitze denselben Index am selben XZ in beiden Bildern ausweisen.
  const geloest = reihe.filter(({ i }) => {
    const s = sohle(i - 1, j), t = sohle(i, j);
    if (!s.schwungfrei || !t.schwungfrei || t.abstandFolge == null || krallenKontakt(s, t)) return false;
    return krallenKontakt({ ...s, ...s.schwungfrei },
      { ...t, ...t.schwungfrei, abstandFolge: t.abstandFolge - t.schwungfrei.hub });
  });
  const spitze = [...kontakt, ...geloest].sort((a, b) => sohle(b.i, j).weg - sohle(a.i, j).weg)[0];
  const weg = (i: number) => sohle(i, j).weg;
  const gesamt = { name, frei: reihe.length, kontakt: kontakt.length, geloest: geloest.length,
    weg: mm(summe(kontakt.map(p => weg(p.i)))),
    hubMax: mm(Math.max(0, ...reihe.map(p => sohle(p.i, j).schwungfrei?.hub ?? 0))) };
  if (!spitze) return gesamt;
  const { i, a, b } = spitze, s = sohle(i - 1, j), t = sohle(i, j);
  return { ...gesamt, von: i - 1, bis: i, glanz: s.index, paarweg: mm(t.weg), amBoden: krallenKontakt(s, t),
    hautA: mm(s.ballen), hautB: mm(t.ballen), kralleA: mm(s.kralle), kralleB: mm(t.abstandFolge!),
    vorYA: mm(s.kralle - (a.nachher[j + 1][1] - s.rigVor[1])),
    vorYB: mm(t.abstandFolge! - (b.nachher[j + 1][1] - t.rigVor[1])) };
}));
for (const gruppe of new Set(paare.map(p => p.gruppe))) {
  const teil = paare.filter(p => p.gruppe === gruppe);
  console.log(gruppe, teil.length, 's', summe(teil.map(p => p.b.sekunden - p.a.sekunden)), 'Grad', summe(teil.map(p => p.grad)));
  console.table(bilanz(teil));
}

// Größtes Intervall aus der Originalbilanz und die zusammenhängende Freigabe darum.
const spitze = paare.flatMap(p => pfoten.flatMap((name, j) => p.a.stand[j] && p.b.stand[j]
  ? [{ ...p, name, j, nachher: weg(p.a.nachher[j + 1], p.b.nachher[j + 1]) }] : []))
  .sort((a, b) => b.nachher - a.nachher)[0];
if (!spitze) throw Error('Kein Stützpaar');
const { i, j, a, b } = spitze;
console.log('Spitze', spitze.name, i - 1, i, 'vorher/rigVor/nachher mm', mm(weg(a.vorher[j + 1], b.vorher[j + 1])),
  mm(weg(sohle(i - 1, j).rigVor, sohle(i, j).rigVor)), mm(spitze.nachher));
let von = i - 1, bis = i;
const frei = (k: number) => bilder[k].stand[j] && !bilder[k].fest[j];
while (von && frei(von) && bilder[von].zusammen && bilder[von - 1].stand[j]) von--;
while (bis + 1 < bilder.length && frei(bis) && bilder[bis + 1].zusammen && bilder[bis + 1].stand[j]) bis++;
const folge = bilder.slice(von, bis + 1), block = gangbilanz(folge);
console.log('Block s, vorher/nachher mm', block.dauerS, mm(block.vorher.gleitenM[j]), mm(block.nachher.gleitenM[j]));
const anker = sohle(von, j).rigVor;
console.table(folge.map((bild, k) => {
  const s = sohle(von + k, j), vor = bild.vorher[j + 1];
  // Gegenprobe zur Nachsatzkurve in pfotenhalt.ts, nur horizontal.
  const u = Math.min(1, (bild.sekunden - folge[0].sekunden) / .22);
  const ziel = anker.map((x, h) => x + (vor[h] - x) * u * u * (3 - 2 * u));
  return { bild: von + k, s: +bild.sekunden.toFixed(5), phase: bild.gang?.phase, stand: bild.stand[j], fest: bild.fest[j],
    zug: mm(weg(anker, vor)), kurvenfehler: mm(weg(ziel, s.rigVor)), haut: s.hautIndex, hautweg: k ? mm(weg(sohle(von + k - 1, j).hautOrt, s.hautFolge!.ort)) : null,
    bodenY_m: s.hautOrt[1] - s.ballen, ballen: mm(s.ballen), kralle: mm(s.kralle) };
}));
