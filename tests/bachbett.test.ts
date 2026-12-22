import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const region = process.argv[2] ?? 'oental';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1&region=' + region) });
const { bachmitte, uferlage } = await import('../src/world/bachbett.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelraster, hoeheAufFlaeche, baueKachelGeometrie } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWasserKachel } = await import('../src/world/baender.js');
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/' + region + '.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt),
  bett = feld.bachbett;
assert(bett);

assert(bett.meter > 3000);
const satz = zerlegeBaender(welt, feld);
const vorher = zerlegeBaender(welt, bett.grundfeld);
assert.deepEqual(satz.faelle, vorher.faelle);
assert.deepEqual(satz.teiche, vorher.teiche);
let baeche = 0,
  graben = 0,
  wasser = 0,
  grund = 0;
for (const liste of satz.faelle.values())
  for (const st of liste) assert(!bett.stueck((st.ax + st.bx) / 2, (st.az + st.bz) / 2));
for (const liste of satz.baeche.values())
  for (const st of liste) {
    const x = (st.ax + st.bx) / 2,
      z = (st.az + st.bz) / 2,
      b = bett.stueck(x, z);
    if (st.graben) {
      graben++;
      assert(!b);
      assert(!bett.profil(x, z));
      assert.equal(feld.wasserTiefe(x, z), bett.grundfeld.wasserTiefe(x, z));
    }
    if (!b) continue;
    baeche++;
    if (b.a.anteil === 1 && b.b.anteil === 1) {
      assert(b.a.y >= b.b.y);
      assert(feld.wasserTiefe(x, z) > 0.1);
    }
  }
assert.equal(baeche, bett.teile.size);
assert(graben > 0);
const [a, b] = region === 'oental' ? [606, -1468] : [-675, -75];
assert.equal(bett.profil(a, b)?.gewicht, 1);
// D570. Der Niedrigwasserlauf nutzt beide Seiten der geraden Kartenachse.
// Prüfe die ganze Strecke einschließlich der Gehrungen an Richtungswechseln.
let proben = 0, kurven = 0, kolke = 0;
const sicht: number[] = [];
for (const st of bett.teile.values()) {
  if (st.a.anteil !== 1 || st.b.anteil !== 1) continue;
  for (let i = 0; i < 8; i++) {
    const t = i / 8, x = st.a.x + t * st.dx, z = st.a.z + t * st.dz;
    assert(feld.wasserTiefe(x,z) > .10);
    if (Math.hypot(x-a,z-b) < 14) sicht.push(bachmitte(st,t));
    const quer = (seite: number, abstand: number): {rand:number; boden:number; pegel:number} => {
      const punkt = uferlage(st,t,seite,abstand);
      const p = bett.profil(punkt.x,punkt.z);
      assert(p);
      return p;
    };
    for (const seite of [-1,1]) assert(quer(seite,.38).rand > 0);
    proben++;
    const bogen = (1-t)*st.a.bogen+t*st.b.bogen;
    if (Math.abs(bogen) <= .65) continue;
    const prall = Math.sign(bogen);
    const niveau = (seite: number, abstand: number): number => {
      const p = quer(seite,abstand);
      return p.boden-p.pegel;
    };
    assert(niveau(prall,.45) > niveau(-prall,.45));
    kurven++;
    if (niveau(prall,-.5) < niveau(-prall,-.5)) kolke++;
  }
}
assert(Math.min(...sicht) < -.95 && Math.max(...sicht) > .95);
assert(proben > 3000 && kurven > 1000 && kolke > .9*kurven);
console.log({proben,kurven,kolke,versatz: Math.max(...sicht)-Math.min(...sicht)});

let langsam = Infinity, schnell = 0;
for (const k of baueKachelraster(feld)) {
  if (Math.hypot(k.mitte[0] - a, k.mitte[1] - b) > 104) continue;
  const w = baueWasserKachel(feld, satz, k, 0);
  if (!w) continue;
  const pos = w.getAttribute('position'),
    lauf = w.getAttribute('wasserlauf');
  assert.equal(pos.count, lauf.count);
  for (let i = 0; i < pos.count; i++) {
    if (lauf.getW(i) !== -1) continue;
    const x = pos.getX(i),
      z = pos.getZ(i);
    const tiefe = Math.max(0.005, pos.getY(i) - hoeheAufFlaeche(feld, x, z));
    assert(Math.abs(tiefe - lauf.getZ(i)) < 0.002);
    const tempo = Math.hypot(lauf.getX(i), lauf.getY(i));
    assert(Number.isFinite(tempo) && tempo > 0);
    langsam = Math.min(langsam,tempo);
    schnell = Math.max(schnell,tempo);
    wasser++;
  }
  w.dispose();
  for (let lod = 1; lod <= 4; lod++) {
    const fern = baueKachelGeometrie(feld, k, lod, undefined, false);
    assert.equal(fern.getAttribute('bachkies').count, fern.getAttribute('position').count);
    fern.dispose();
  }
  const g = baueKachelGeometrie(feld, k, 0, undefined, true);
  const p = g.getAttribute('position');
  assert.equal(g.getAttribute('bachkies').count, p.count);
  for (let i = 0; i < p.count; i++) {
    const kies = g.getAttribute('bachkies').getX(i);
    assert(kies >= 0 && kies <= 1);
  }
  // Unter dem Feinraster bleiben ungenutzte grobe Eckpunkte im Puffer.
  // Maßgeblich sind ausschließlich die tatsächlich gezeichneten Dreiecke.
  for (const i of new Set(g.index!.array)) {
    const x = p.getX(i),
      z = p.getZ(i);
    if (Math.abs(x - k.mitte[0]) > 31.99 || Math.abs(z - k.mitte[1]) > 31.99 || !bett.profil(x, z)) continue;
    assert(
      Math.abs(p.getY(i) - hoeheAufFlaeche(feld, x, z)) < 0.002,
      JSON.stringify({ i, x, z, h: p.getY(i), f: hoeheAufFlaeche(feld, x, z), p: bett.profil(x, z) }),
    );
    grund++;
  }
  g.dispose();
}
assert(grund > 500 && wasser > 500);
assert(schnell > 2*langsam);
console.log({ region, meter: bett.meter, baeche, graben, grund, wasser });

const {moorgrabenLagen,uferseggenLagen} = await import('../src/world/moorgraben.js');
const {lesesteine} = await import('../src/world/lesesteine.js');
assert.equal(moorgrabenLagen(new Map(),feld,()=>true).size,0);
const halme = [...uferseggenLagen(new Map(),feld,()=>true).values()].flat();
const steine = [...lesesteine([],feld,satz.baeche).values()].flat().filter(s=>bett.profil(s.x,s.z));
for (const h of halme) {
  const p = bett.profil(h.x,h.z);
  assert(p && p.rand>=-.035);
  assert(Math.abs(h.y-hoeheAufFlaeche(feld,h.x,h.z))<.002);
}
assert(halme.length>500 && steine.length>500);
console.log('Horste und Steine in den Profilen',halme.length,steine.length);
