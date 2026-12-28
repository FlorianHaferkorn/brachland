/** D1570: Zuschnitt vor der Netzvereinfachung, in Metern in der Bindepose. */
import assert from 'node:assert/strict';
import { Box3, Line3, Ray, Triangle, Vector3 } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { verringere } from '../tools/magdteile.mjs';
import { ladeSkelett } from '../tools/kleidbau.mjs';
import { BEWOHNER, masse } from '../tools/bewohnerschnitt.mjs';
import { lade, maleHaende, raender, stoffbild } from '../tools/magdkleid.mjs';
import { bewohnerkleid, schnuerstiefel } from '../tools/bewohnerkleid.mjs';
import { faltenort } from '../tools/faltenkarte.mjs';
import { aermelform, hosenform, MANSCHETTE, schienbein, schliesseHose, umschlag } from '../tools/foersterschnitt.mjs';

const { orte, nr, haltung } = await ladeSkelett(BEWOHNER.foerster.skelett);
const { bein, elle } = masse(orte);
const roh = lade('assets/kleid/foerster', 'hose');
const knie = orte.get('calf_l')[1];
const hose = schliesseHose({ ...roh, P: hosenform(roh.P) }, bein, knie);
// D1574: Stetige Beugung über 180 mm, maximaler Anstieg des
// kubischen Übergangs 1,5 / 0,18 m. Keine Gewichtssprünge quer zur Naht.
for (const v of [-1, 1]) {
  const bahn = hose.P.flatMap(([x, y], i) => v * x > 0 && Math.abs(y - knie) < .09
    ? [[y, new Map(hose.G[i]).get(schienbein(v)[0][0]) ?? 0]] : []).sort((a, b) => a[0] - b[0]);
  assert(bahn.length && bahn[0][1] > .95 && bahn.at(-1)[1] < .05);
  for (let i = 1; i < bahn.length; i++) {
    const [y, w] = bahn[i], [vor, alt] = bahn[i - 1];
    assert(w <= alt && alt - w <= (y - vor) * 1.5 / .18 + 1e-10);
  }
}
const ringe = raender(hose.F).filter(r => hose.P[r[0]][1] < .3);
assert.equal(ringe.length, 2);
for (const v of [-1, 1]) {
  const rand = ringe.find(r => v * hose.P[r[0]][0] > 0);
  assert(rand, 'Ein Hosenbein fehlt');
  const g = umschlag(v, bein);
  for (const [a, b, c] of g.karte) {
    assert(a[0] < b[0] && b[1] < c[1], 'Fadenlauf kehrt an der Umschlagkante um');
  }
  const hoehen = g.P.map(p => p[1]), unten = Math.min(...hoehen), oben = Math.max(...hoehen);
  assert(oben - unten > .029 && oben - unten < .035, 'Setzung 30 mm mit gerundeten Kanten');
  const knochen = [[v < 0 ? 'calf_l' : 'calf_r', 1]];
  assert.deepEqual(schienbein(v), knochen);
  for (const i of rand) {
    const [, y] = hose.P[i];
    assert(y > unten && y < oben, 'Hosenrand ausserhalb des Umschlags');
    assert.deepEqual(hose.G[i], knochen, 'Saum und Umschlag müssen beim Schritt zusammenbleiben');
  }
  // Innenweite als Ellipse aus der vernähten Stoffbahn. Der Schaft muss bis
  // über die Oberkante reichen und darf das Hosenbein nirgends durchstossen.
  const [x, , z] = g.innen;
  const radius = p => Math.hypot((p[0] - x) / .06, (p[2] - z) / .077);
  for (const i of rand) assert(Math.abs(radius(hose.P[i]) - 1) < 1e-6);
  const { leder, sohle } = schnuerstiefel(v, v * bein, 1, false, true);
  assert(leder.P.some(p => p[1] > oben));
  for (const p of leder.P) if (p[1] >= unten) assert(radius(p) < 1, 'Stiefel sticht durch den Bund');
  // D1571: Die Rahmenschicht unter dem Leder muss vorn und seitlich
  // überstehen. Gegen die Kanten der Sohle auf gleicher Längshöhe testen.
  assert.equal(raender(sohle.F).length, 0, 'Sohle ist offen');
  const rahmen = sohle.P.slice(2 * 44, 3 * 44);
  // D1573: 16 mm Gesamtstärke am Ballen. Kleiner Absatz mit
  // freier Taille und aufgebogener Spitze. Maße sind Schnittsetzungen.
  const boden = sohle.P.filter(p => p[1] === 0);
  assert(sohle.P.every(p => p[1] >= 0));
  assert(boden.some(p => p[2] < -.07) && boden.some(p => p[2] > .09), 'Zwei Auflagebereiche nötig');
  assert(sohle.P.filter(p => Math.abs(p[2]) < .02).every(p => p[1] >= .003), 'Taille liegt auf');
  const ballen = sohle.P.filter(p => p[2] > -.1 && p[2] < -.06);
  assert(Math.abs(Math.max(...ballen.map(p => p[1])) - .016) < 1e-6);
  // Rahmen eng am Leder, 3 mm Zugabe plus 3 mm für die Abtastung.
  const kanten = leder.F.flatMap(q => q.map((e, i) => [leder.P[e], leder.P[q.at(i - 1)]]))
    .filter(([a, b]) => Math.max(a[1], b[1]) <= .052)
    .map(([a, b]) => new Line3(new Vector3(a[0], 0, a[2]), new Vector3(b[0], 0, b[2])));
  for (const [x, , z] of rahmen) {
    const p = new Vector3(x, 0, z), q = new Vector3();
    assert(kanten.some(l => l.closestPointToPoint(p, true, q).distanceTo(p) < .006),
      'Rahmen über 6 mm vom Leder entfernt bei ' + [x, z]);
  }
  // D1572: Die Spitze darf nicht wieder zum breiten, eckigen Brett
  // werden. Setzung: 5 mm hinter der Spitze weniger als 70 mm breit.
  const spitze = Math.min(...rahmen.map(p => p[2]));
  const vorn = rahmen.filter(p => p[2] <= spitze + .005).map(p => p[0]);
  assert(vorn.length >= 3 && Math.max(...vorn) - Math.min(...vorn) < .07);
  for (const [x, y, z] of leder.P) {
    if (y > .052) continue;
    const rand = [];
    rahmen.forEach(([a, , links], i) => {
      const [b, , rechts] = rahmen[(i + 1) % rahmen.length];
      if (links === rechts || (links - z) * (rechts - z) > 0) return;
      rand.push(a + (b - a) * (z - links) / (rechts - links));
    });
    assert(x > Math.min(...rand) && x < Math.max(...rand), 'Leder ragt über den Rahmen');
  }
  // Unter dem Schaft bleibt die vernähte Weite erhalten. Oberhalb
  // braucht der Stoff Platz für die Staufalte (Setzung mindestens 8 mm).
  const vorne = hose.P.filter(p => p[0] * v > 0 && Math.abs(p[0] - x) < .015 && p[2] < z);
  const stau = vorne.filter(p => p[1] > .206 && p[1] < .26);
  assert(stau.some(p => z - p[2] > .077 + .008), 'Staufalte am Stiefel glattgezogen');
}

// Runde Testquerschnitte mit 50 mm Radius. Die Mehrweite muss auf beiden
// Seiten vollständig in die 34 mm am Handgelenk eingezogen werden (Setzung).
const arm = [];
for (const v of [-1, 1]) for (let i = 0; i <= 21; i++) for (let j = 0; j < 32; j++) {
  const w = j * Math.PI / 16;
  arm.push([v * (.28 + i * .02), 1.5 + .05 * Math.sin(w), .05 * Math.cos(w)]);
}
const hemd = aermelform(arm, arm, elle);
for (const [x, y, z] of hemd) {
  const r = Math.hypot(y - 1.5, z);
  assert(Number.isFinite(r));
  if (Math.abs(x) > .699) assert(Math.abs(r - .034) < 1e-6);
  if (Math.abs(x) >= .7 - MANSCHETTE) assert(r <= .036);
}
// D1571: Die ungleich verteilten Körperpunkte der echten Figur liessen
// den Ärmel in r1 seitlich ausbrechen. Gegen die fertigen Manschetten prüfen.
const vierte = ['4','5'].includes(process.env.FOERSTERSTOFF) && Number(process.env.FOERSTERSTOFF);
const { teile, haende } = await bewohnerkleid('foerster', undefined, [], undefined, vierte);
if (vierte) assert(teile.get('Kragenfasern')?.idx.length, 'Freie Blattkante ohne Fasern');
// D1575: Am vollständigen Zuschnitt müssen beide Schulterstücke im
// Atlas oberhalb der Rumpfbahn enden, auch nach dem Umschlagen der Kante.
{
  const { uv } = teile.get('Weste');
  const rumpf = [], schulter = [];
  for (let i = 0; i < uv.length; i += 2) {
    const u = uv[i], [,v] = faltenort('Weste',u,uv[i+1]);
    (u > 1 ? schulter : rumpf).push(v);
  }
  assert(schulter.length && rumpf.length);
  assert(Math.max(...rumpf) < Math.min(...schulter), 'Schulter überschreibt die Falten der Vorderbahn');
  assert(Math.max(...schulter) < 1);
}
for (const [name, teil] of teile) {
  assert(teil.pos.every(Number.isFinite) && teil.nor.every(Number.isFinite), name);
  assert(teil.gel.every(Number.isInteger) && teil.gew.every(Number.isFinite), name);
}
for (const name of ['Taschenrand', 'Eingriff', 'Rueckennaht', 'Gesaessnaht']) {
  assert(teile.get(name)?.idx.length, name + ' ohne Stoff darunter');
}
const punkt = (teil, i) => teil.pos.slice(3 * i, 3 * i + 3);
const punkte = teil => [...new Set(teil.idx)].map(i => punkt(teil, i));
let blattkante;
if (vierte === 5) {
  // Wie in heldfein: Bindepose ohne steh, Ziel aus DORFZIEL.
  await MeshoptSimplifier.ready;
  const roh = { ...teile.get('Hemdkragen'), steh: undefined };
  const blatt = verringere(roh,1770);
  blattkante = new Set(blatt.idx);
  assert(blatt.idx.length <= 1770*3 && blatt.idx.length < roh.idx.length);
  assert(roh.fest.some(Boolean));
  assert(roh.fest.every((fest,i) => !fest || blattkante.has(i)), 'Blattkante vereinfacht');
  // Die Schattierung folgt erst danach. Vorher darf es auf keiner
  // Seite einen zweiten Filzton oder einen abgedunkelten Rücken geben.
  const weste = teile.get('Weste');
  const grund = weste.far.slice(0,3);
  for (const i of new Set(weste.idx)) {
    const hell = weste.far[3*i]/grund[0];
    assert(hell >= .93/1.07 && hell <= 1.07/.93, 'Filz ausserhalb der ±7 % Melierung');
    for (const k of [1,2]) assert(Math.abs(weste.far[3*i+k]/grund[k]-hell) < 1e-10);
  }
}
const leinen = teile.get('Hemd');
for (const v of [-1, 1]) {
  const bund = teile.get(v < 0 ? 'ManschetteL' : 'ManschetteR');
  const gelenk = nr.get(v < 0 ? 'lowerarm_l' : 'lowerarm_r');
  const fest = (teil, i) => {
    assert.equal(teil.gel[i * 4], gelenk);
    assert.equal(teil.gew[i * 4], 1, 'Naht muss beim Schwingen am selben Knochen bleiben');
  };
  for (const i of bund.idx) fest(bund, i);
  const P = punkte(bund);
  const mitte = x => [x, ...[1, 2].map(j => {
    const werte = P.filter(p => p[0] === x).map(p => p[j]);
    return (Math.min(...werte) + Math.max(...werte)) / 2;
  })];
  const a = mitte(v * Math.min(...P.map(p => v * p[0])));
  const b = mitte(v * Math.max(...P.map(p => v * p[0])));
  let ueberstand = 0;
  for (const i of new Set(leinen.idx)) {
    const p = punkt(leinen, i), weg = v * (p[0] - a[0]);
    if (weg < 0) continue;
    fest(leinen, i);
    const t = weg / Math.abs(b[0] - a[0]);
    const r = Math.hypot(...[1, 2].map(j => p[j] - a[j] - t * (b[j] - a[j])));
    assert(r < .037, 'Ärmel steht seitlich über der Manschette');
    ueberstand = Math.max(ueberstand, weg);
  }
  assert(ueberstand > .009 && ueberstand < .03, 'Nahtzugabe unter dem Bund fehlt oder reicht zu weit');
}
// Oberkante des Filzes am Nacken höchstens 20 mm tiefer als an den
// Seiten (Schnittsetzung). Der tiefe V-Ausschnitt aus r1 verfehlt das.
const kragen = punkte(teile.get('Westenkragen')).filter(p => p[2] > .03);
const hoch = P => Math.max(...P.map(p => p[1]));
assert(hoch(kragen) - hoch(kragen.filter(p => Math.abs(p[0]) < .012)) < .02);

// D1572: Gleiche Knochenmischung wie beim Anziehen. D1574: zusätzlich
// drei Schrittphasen, jeweils ohne die Korrekturen beim Laden.
const uebertritt = punkte(teile.get('Schlitz')).filter(p => Math.abs(p[0]) < .06);
assert(uebertritt.length && uebertritt.every(p => p[2] < 0), 'Übertritt fehlt oder läuft in den Zwickel');
// Auch nach dem Absenken gilt die Beinbindung aus bewohnerfein.test.ts.
const beinkleid = teile.get('Hose'), gelenke = new Map([...nr].map(([name, i]) => [i, name]));
for (const i of new Set(beinkleid.idx)) {
  const [x, y] = punkt(beinkleid, i);
  if (y > .7) continue;
  for (let j = 4 * i; j < 4 * i + 4; j++) if (beinkleid.gew[j] > .05) {
    assert(!gelenke.get(beinkleid.gel[j]).endsWith(x < 0 ? '_r' : '_l'), 'Zwickel zieht am anderen Bein');
  }
}
const start = haltung('Walk', 1)[nr.get('calf_r')];
for (const [name, zeit] of [['Idle', 0], ['Walk', 0], ['Walk', .25], ['Walk', .5], ['Walk', .75]]) {
  const clip = name + ' bei ' + zeit + ' s';
  const matrizen = haltung(name, 1, zeit);
  if (zeit > 0) assert(!matrizen[nr.get('calf_r')].equals(start), clip + ': Schienbein noch in Startpose');
  const bewegt = teil => Array.from({ length: teil.pos.length / 3 }, (_, i) => {
    const p = new Vector3(...punkt(teil, i)), q = new Vector3();
    for (let j = 4 * i; j < 4 * i + 4; j++) if (teil.gew[j]) {
      q.addScaledVector(p.clone().applyMatrix4(matrizen[teil.gel[j]]), teil.gew[j]);
    }
    return q;
  });
  if (blattkante) {
    const blatt = bewegt(teile.get('Hemdkragen')), fasern = teile.get('Kragenfasern');
    const anker = [...blattkante].map(i => blatt[i]);
    const P = bewegt(fasern);
    for (let j = 0; j < fasern.idx.length; j += 3) {
      const ecken = fasern.idx.slice(j,j+3);
      assert(ecken.some(i => anker.some(p => p.distanceTo(P[i]) < 1e-8)),
        clip + ': Faseransatz nach Vereinfachung frei');
    }
  }
  // D1574: Die schräge Hosentasche kam links durch die Westenspitze.
  // Beide Kantenrichtungen prüfen, auch wenn keine Ecke im anderen
  // Dreieck liegt. Gilt vor der Vereinfachung und der Körperkorrektur.
  const dreiecke = name => {
    const teil = teile.get(name), P = bewegt(teil);
    return Array.from({ length: teil.idx.length / 3 }, (_, i) =>
      new Triangle(...teil.idx.slice(i * 3, i * 3 + 3).map(j => P[j])));
  };
  const strahl = new Ray(), treffer = new Vector3();
  const kreuzt = ({ a, b, c }, ziel) => [[a, b], [b, c], [c, a]].some(([p, q]) => {
    strahl.origin.copy(p);
    strahl.direction.subVectors(q, p).normalize();
    return strahl.intersectTriangle(ziel.a, ziel.b, ziel.c, false, treffer)
      && treffer.distanceToSquared(p) <= q.distanceToSquared(p);
  });
  const getrennt = (unten, oben, fehler) => {
    const mitBox = d => [d, new Box3().setFromPoints([d.a, d.b, d.c])];
    const innen = unten.flatMap(dreiecke).map(mitBox);
    const bereich = innen.reduce((feld, [,b]) => feld.union(b),new Box3());
    for (const w of oben.flatMap(dreiecke)) {
      const [,box] = mitBox(w);
      if (!bereich.intersectsBox(box)) continue;
      for (const [t,b] of innen) if (box.intersectsBox(b)) {
        assert(!kreuzt(w,t) && !kreuzt(t,w), clip + ': ' + fehler + ' bei ' + t.a.toArray());
      }
    }
  };
  getrennt(['Taschenrand','Eingriff'], ['Weste','Westenkante0'], 'Hosentasche durchstösst den Filz');
  getrennt(['Oesenleiste','Oesen'], ['UmschlagL','UmschlagR','Hose'], 'Ösenleiste durchstösst die Hose');
  // Setzungen: 5 mm umgelegter Tweed plus 2 mm Spiel für die
  // Dreiecksfläche, beim aufgenähten Hemdknopf 4 mm bis zur Leiste.
  for (const [oben, unten, spiel] of [...(vierte ? [['Kragenfasern','Hemdkragen',.0035]] : []),
    ['Schlitz', 'Hose', .007], ['Taschenrand', 'Hose', .007],
    ['Oesenleiste', 'Stiefel', .005], ['Oesen', 'Oesenleiste', .004],
    ['Flicken0', 'Hose', .007], ['Flicken1', 'Hose', .007],
    ['Eingriff', 'Hose', .007], ['Gesaessnaht', 'Hose', .007], ['Rueckennaht', 'Weste', .007], ['Schlitzkante', 'Hose', .007], ['Hemdgarn', 'Leiste', .004]]) {
    const grund = teile.get(unten), P = bewegt(grund), q = new Vector3();
    const auflage = bewegt(teile.get(oben));
    assert(auflage.length > 0);
    const bereich = new Box3().setFromPoints(auflage).expandByScalar(spiel), flaechen = [];
    for (let j = 0; j < grund.idx.length; j += 3) {
      const d = new Triangle(P[grund.idx[j]], P[grund.idx[j + 1]], P[grund.idx[j + 2]]);
      if (bereich.intersectsTriangle(d)) flaechen.push(d);
    }
    for (const p of auflage) {
      const nah = flaechen.some(d => d.closestPointToPoint(p, q).distanceTo(p) <= spiel);
      assert(nah, `${clip}: ${oben} löst sich von ${unten}`);
    }
  }
}
// D1573: Gleiches Garn bei verschiedenen Wolkenwerten muss dasselbe
// Leinen ergeben. Die Probe trennt die Fadenhöhe von der Wolkenfarbe.
{
  const leinen = wert => stoffbild('Knitter', 128, {
    wolken: () => wert,
    gewebe: b => ({ hoehe: new Float32Array(b * b).fill(.5), wolke: new Float32Array(b * b).fill(wert) }),
  });
  assert.deepEqual(leinen(0), leinen(1));
}
// Kleine Atlasprobe mit demselben Handnetz. Beide Handrücken brauchen
// Hautfarbe und Relief. Der Atlas bleibt ausschliesslich im Speicher.
{
  const b = 512, platz = haende.inseln.map((_, i) => [i % 2 * 256, Math.floor(i / 2) * 256, 960]);
  const feld = () => new Uint8Array(b * b * 3);
  const atlas = { farbe: feld(), normale: feld(), rau: feld() };
  await maleHaende(haende, orte, atlas, b, [146, 111, 89], platz, .42, .9, true);
  for (const i of [0, 2]) {
    const ab = platz[i][1] * b * 3, bis = ab + 256 * b * 3;
    assert(atlas.farbe.slice(ab, bis).some(v => v > 0));
    // D1575: Farbverhältnis der Wange trotz Adern und lokaler Röte.
    // Testsetzung ±0,02 für beide Handrücken, je ein Feld von 256².
    let rot = 0, gruen = 0;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const o = ab + 3*(y*b+x);
      rot += atlas.farbe[o]; gruen += atlas.farbe[o+1];
    }
    assert(Math.abs(gruen/rot - 111/146) < .02, 'Hand weicht vom Wangenton ab');
    assert(atlas.normale.slice(ab, bis).some((v, j) => j % 3 !== 2 && v > 140));
  }
}
console.log('✓ Försterschnitt: Hosenränder, Stiefel, Manschetten, Nacken und Auflagen in Idle und Walk');
