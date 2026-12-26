import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { BufferGeometry, Float32BufferAttribute } from 'three';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=oental&weltlook=1&staubecken=0'), configurable: true,
});
const { Region } = await import('../src/data/schema.js');
const { entpackeWelt, imPolygon } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelGeometrie, baueKachelraster, hoeheAufFlaeche, aufsatzboden, KACHEL } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWasserKachel, baueWegKachel, baueFallKachel, senkePegel } = await import('../src/world/baender.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { hofbauLagen, mitHofterrassen } = await import('../src/world/hofbau.js');
const { abflussRelief } = await import('../src/world/hausabfluss.js');
const { lageDerKlause } = await import('../src/world/biberklause.js');
const { HOFBAU_AN, MILBINGERMASSE_AN } = await import('../src/world/echt.js');
const { baueWasserlot, trittflaeche } = await import('../src/world/trittflaeche.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { schieberhausKoerper } = await import('../src/world/schieberhaus.js');
const { baueWehrwasser } = await import('../src/world/wehrwasser.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const welt = entpackeWelt(lies('public/world/oental.json').welt);
const region = Region.parse(lies('content/regions/oental.json'));
const strassen = new Map(region.strassenkulisse?.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
const roh = baueHoehenfeld(welt, undefined, undefined, MILBINGERMASSE_AN ? region.nahhoehen : undefined);
const terrassen = HOFBAU_AN ? mitHofterrassen(roh, hofbauLagen(region.id, welt, aufsatzboden(roh))) : roh;
const klause = lageDerKlause(welt.bbox, roh);
const ortsfeld = { ...terrassen, feinrelief: !klause ? abflussRelief : {
  umfasst: (x: number, z: number, r: number) => klause.relief.umfasst(x, z, r) || abflussRelief.umfasst(x, z, r),
  versatz: (x: number, z: number) => klause.relief.umfasst(x, z, 0) ? klause.relief.versatz(x, z) : abflussRelief.versatz(x, z),
} };
const feld = { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(strassen.keys()), false) };
const satz = zerlegeBaender(welt, feld, strassen, undefined, false, true);
const kacheln = baueKachelraster(feld);
const wehr = baueWehrwasser(region.id, feld, kacheln);
assert(wehr);

const id = (k: typeof kacheln[number]) => `${k.ix}:${k.iz}`;
const quellen = new Map<string, BufferGeometry | null>();
const umfeld = kacheln.filter(k => Math.abs(k.mitte[0] - 1167) < 104 && Math.abs(k.mitte[1] - 844) < 42);
const wege: BufferGeometry[] = [];
const gewaesser: BufferGeometry[] = [];
for (const kachel of umfeld) {
  const weg = baueWegKachel(feld, satz, kachel, 0, true);
  if (weg) wege.push(weg);
  const wasser = baueWasserKachel(feld, satz, kachel, 0);
  if (wasser) gewaesser.push(wasser);
  if (wehr.erforderlich.has(id(kachel))) quellen.set(id(kachel), wasser);
}

const tritt = trittflaeche(feld);
const abmelden = tritt.anmelden(wege);
const liesTiefe = (x: number, z: number) => wehr.messe(x, z, tritt.hoehe(x, z));
const lot = baueWasserlot(gewaesser, (x, z) => hoeheAufFlaeche(feld, x, z));

after(() => {
  wehr.zeige(undefined);
  abmelden();
  for (const g of [...wege, ...gewaesser]) g.dispose();
});

test('Der Wasserstand am Zusammenfluss stimmt mit den freigegebenen Netzen überein', () => {
  assert.deepEqual([...wehr.erforderlich], ['48:44', '49:44']);
  for (const k of umfeld.filter(k => wehr.erforderlich.has(id(k)))) {
    const fall = baueFallKachel(feld, satz, k, 0);
    fall?.dispose();
    assert.equal(fall, null, 'Die Prüffläche setzt gewöhnliche Bachbänder voraus.');
  }
  wehr.zeige(quellen);
  for (const [x, z, alt, neu] of [[1165, 845.5, .578, .052], [1170, 844.75, .505, .002]]) {
    const messung = liesTiefe(x, z);
    assert(messung?.pegelY !== undefined);
    assert(Math.abs(feld.wasserTiefe(x, z) - alt) < .005);
    assert(Math.abs(messung.watTiefe - neu) < .005);
    assert.equal(messung.pegelY, lot(x, z)?.pegelY);
    const kachel = kacheln.find(({ mitte: [a, b] }) => Math.abs(a-x) < KACHEL/2 && Math.abs(b-z) < KACHEL/2);
    assert(kachel);
    const terrain = baueKachelGeometrie(feld, kachel, 0, undefined, true);
    try {
      const zeichensohle = baueWasserlot([terrain], () => -1000)(x, z)?.pegelY;
      assert(zeichensohle !== undefined);
      assert(Math.abs(messung.pegelY - zeichensohle - messung.tiefe) < .00004);
    } finally {
      terrain.dispose();
    }
    const aufSteg = wehr.messe(x, z, messung.pegelY + .15);
    assert(aufSteg);
    assert.equal(aufSteg.watTiefe, 0);
    assert.equal(aufSteg.tiefe, messung.tiefe);
  }
  assert.deepEqual(liesTiefe(1165, 831), { tiefe: 0, watTiefe: 0 });
});

test('Fehlende Quellkacheln sperren das Lot bis zur vollständigen Veröffentlichung', () => {
  wehr.zeige(new Map([['49:44', quellen.get('49:44') ?? null]]));
  assert.equal(liesTiefe(1165, 845.5), undefined);
  wehr.zeige(quellen);
  const vor = liesTiefe(1165, 845.5);
  assert(vor?.pegelY !== undefined);
  const geaendert = quellen.get('49:44')!.clone().translate(0, -.2, 0);
  try {
    wehr.zeige(new Map([...quellen, ['49:44', geaendert]]));
    assert.deepEqual(liesTiefe(1165, 845.5), { tiefe: 0, watTiefe: 0 });
    wehr.zeige(undefined);
    assert.equal(liesTiefe(1165, 845.5), undefined);
    wehr.zeige(quellen);
    assert.deepEqual(liesTiefe(1165, 845.5), vor);
  } finally {
    geaendert.dispose();
  }
});

test('Am Kachelstoß ist der Spiegel auf beiden Seiten aus demselben Bestand abfragbar', () => {
  wehr.zeige(quellen);
  const links = kacheln.find(k => id(k) === '48:44');
  assert(links);
  const x = links.mitte[0] + KACHEL / 2;
  for (const z of [839.25, 848.5]) {
    const a = liesTiefe(x - .01, z);
    const b = liesTiefe(x + .01, z);
    assert(a?.pegelY !== undefined && b?.pegelY !== undefined, `Naht bei ${x} / ${z}`);
    assert(Math.abs(a.pegelY - b.pegelY) < .025);
  }
});

test('Grenze und Regionswechsel erhalten die vorhandene lokale Zuständigkeit', () => {
  assert.equal(baueWehrwasser('fahlmoos', feld, kacheln), undefined);
  assert.equal(baueWehrwasser(region.id, { ...feld, wehrbett: undefined }, kacheln), undefined);
  wehr.zeige(quellen);
  for (const [x, z] of [[851, -700], [1638.955, -317.262], [1078.431, 838.763], [NaN, 845]]) {
    assert.equal(liesTiefe(x, z), undefined);
  }
  for (const [x, z] of [[851, -700], [1638.955, -317.262], [1078.431, 838.763]]) {
    assert.equal(feld.wasserTiefe(x, z), 0);
  }
});

test('Anker liegen trocken, Wasser unter dem Schieberhaus bleibt im kollidierenden Grundriss', () => {
  const [sued, west, nord, ost] = welt.bbox;
  const nachWelt = ([lat, lon]: [number, number]): [number, number] => [
    ((lon - west) / (ost - west) - .5) * feld.breiteMeter,
    ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter,
  ];
  const ostabstieg: [number, number] = [851, -700];
  const turm = nachWelt(lies('content/fragmente/kirchturm.json').ort);
  const ecke = nachWelt(lies('content/schieberhaus.json').osmEcke);
  const koerper = welt.gebaeude.map(g => schieberhausKoerper(g.punkte)).find(k => k !== undefined);
  assert(koerper);
  const ring = koerper.grundriss.map(nachWelt);
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
  const innen: [number, number][] = [];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += .5) {
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += .5) {
      if (imPolygon([x, z], ring)) innen.push([x, z]);
    }
  }
  assert(innen.length > 100);
  const bezug = [ostabstieg, turm, ecke, ...ring];
  const baender: BufferGeometry[] = [];
  for (const kachel of kacheln) {
    if (!bezug.some(([x, z]) => Math.abs(x - kachel.mitte[0]) < KACHEL / 2 + 12
      && Math.abs(z - kachel.mitte[1]) < KACHEL / 2 + 12)) continue;
    const wasser = baueWasserKachel(feld, satz, kachel, 0), fall = baueFallKachel(feld, satz, kachel, 0);
    if (wasser) baender.push(wasser);
    if (fall) baender.push(fall);
  }
  const trockentest = baueWasserlot(baender, (x, z) => hoeheAufFlaeche(feld, x, z));
  try {
    for (const [x, z] of bezug.slice(0, 3)) {
      assert.equal(feld.wasserTiefe(x, z), 0);
      assert.equal(trockentest(x, z)?.tiefe ?? 0, 0);
    }
    const maxAlt = Math.max(...innen.map(([x, z]) => feld.wasserTiefe(x, z)));
    const bild = innen.map(([x, z]) => ({ x, z, tiefe: trockentest(x, z)?.tiefe ?? 0 }));
    const maxBild = Math.max(...bild.map(p => p.tiefe));
    const nass = bild.filter(p => p.tiefe >= .30);
    const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []);
    assert(nass.length > 10);
    for (const { x, z } of nass) {
      const [a, b] = kollision.schiebeRaus(x, z);
      assert(Math.hypot(x - a, z - b) >= .31);
    }
    console.log('Trockene Bezugspunkte und geprüfter Hausgrundriss', {
      ostabstieg, turm, schieberhausEcke: ecke, grundrissProben: innen.length,
      watTiefeImKollisionskoerper: nass.length, maxAlt, maxBild,
    });
    assert(Math.abs(maxAlt - 1.207) < .02 && Math.abs(maxBild - 1.179) < .02);
  } finally {
    for (const g of baender) g.dispose();
  }
});

// Vier Nachbarn. Ein diagonaler Pixelkontakt allein begründet keinen Übergang.
// Die beiden repräsentativen Starts liegen in den nassen Armkernen bei X=1120.
function ersterZusammenfluss(tiefe: (x: number, z: number) => number, schwelle: number) {
  const schritt = .25, west = 1100, nord = 831, ost = 1184, sued = 856;
  const spalten = (ost - west) / schritt + 1, zeilen = (sued - nord) / schritt + 1;
  const raster = Float32Array.from({ length: spalten * zeilen }, (_, i) =>
    tiefe(west + i % spalten * schritt, nord + Math.floor(i / spalten) * schritt));
  const punkt = (x: number, z: number) => (z - nord) / schritt * spalten + (x - west) / schritt;
  const start = punkt(1120, 846), ziel = punkt(1120, 854);
  assert(raster[start] >= schwelle && raster[ziel] >= schwelle);
  function verbunden(bis: number) {
    const gesehen = new Uint8Array(raster.length);
    const offen = [start];
    gesehen[start] = 1;
    for (const nr of offen) {
      if (nr === ziel) return true;
      const spalte = nr % spalten;
      for (const nachbar of [spalte > 0 ? nr - 1 : -1, spalte < bis ? nr + 1 : -1, nr - spalten, nr + spalten]) {
        if (nachbar < 0 || nachbar >= raster.length || gesehen[nachbar] || raster[nachbar] < schwelle) continue;
        gesehen[nachbar] = 1;
        offen.push(nachbar);
      }
    }
    return false;
  }
  let links = (1120 - west) / schritt, rechts = spalten - 1;
  if (!verbunden(rechts)) return undefined;
  while (links < rechts) {
    const mitte = Math.floor((links + rechts) / 2);
    if (verbunden(mitte)) rechts = mitte;
    else links = mitte + 1;
  }
  return west + links * schritt;
}

test('Der Übergang zwischen beiden Armen folgt dem dicht abgetasteten sichtbaren Wasser', () => {
  wehr.zeige(quellen);
  const alt = feld.wasserTiefe;
  const neu = (x: number, z: number) => liesTiefe(x, z)?.watTiefe ?? alt(x, z);
  const bild = (x: number, z: number) => lot(x, z, tritt.hoehe(x, z))?.watTiefe ?? 0;
  const ergebnis = [.30, .55].map(schwelle => ({
    schwelle, alt: ersterZusammenfluss(alt, schwelle),
    neu: ersterZusammenfluss(neu, schwelle), bild: ersterZusammenfluss(bild, schwelle),
  }));
  assert.deepEqual(ergebnis, [
    { schwelle: .30, alt: 1172.25, neu: 1169.5, bild: 1169.5 },
    { schwelle: .55, alt: 1179, neu: undefined, bild: undefined },
  ]);
  console.log('Erste Verbindung nach Osten in Spielmetern', ergebnis);
});

/** Je zwei Seiten des Übergangs, mit vollständigem Quellhalo über die Stichfläche hinaus. */
function nachbarwasser(fenster = { west: 1060, ost: 1240, nord: 814, sued: 890 }) {
  const b = new Map<string, BufferGeometry | null>();
  const f = new Map<string, BufferGeometry | null>();
  const { west, ost, nord, sued } = fenster;
  for (const kachel of kacheln) {
    const [x, z] = kachel.mitte, rand = KACHEL / 2 + 12;
    if (x + rand < west || x - rand > ost || z + rand < nord || z - rand > sued) continue;
    b.set(id(kachel), baueWasserKachel(feld, satz, kachel, 0));
    f.set(id(kachel), baueFallKachel(feld, satz, kachel, 0));
  }
  const netze = [...b.values(), ...f.values()].filter(g => g !== null);
  const neu = baueWehrwasser(region.id, feld, kacheln);
  assert(neu);
  neu.zeige(b, f);
  return {
    b, f, netze, neu,
    bild: baueWasserlot(netze, (x, z) => hoeheAufFlaeche(feld, x, z)),
    dispose() {
      neu.zeige(undefined);
      for (const g of netze) g.dispose();
    },
  };
}

test('Beide Seiten jeder bisherigen Diagnosekante folgen denselben gezeichneten Flächen', () => {
  const w = nachbarwasser();
  const bodenNetze = kacheln.filter(({ mitte: [x, z] }) =>
    x + KACHEL / 2 >= 1150 && x - KACHEL / 2 <= 1185 && z + KACHEL / 2 >= 830 && z - KACHEL / 2 <= 852)
    .map(kachel => baueKachelGeometrie(feld, kachel, 0, undefined, true));
  const zeichensohle = baueWasserlot(bodenNetze, () => -1000);
  const max = { sprungAlt: 0, sprungNeu: 0, differenzBild: 0, differenzTerrainNetz: 0, nass: 0, paare: 0 };
  let maxAltBei: { x: number; z: number; a: number; b: number } | undefined;  wehr.zeige(quellen);
  try {
    function quer(x: number, z: number, dx: number, dz: number) {
      const beide = [-1, 1].map(s => {
        const a = x + s * dx, b = z + s * dz;
        const trittY = tritt.hoehe(a, b);
        const neu = w.neu.messe(a, b, trittY), bild = w.bild(a, b, trittY);
        assert(neu, `Vollständiger LOD0-Halo bei ${a} / ${b}`);
        if (bild?.tiefe) assert.equal(neu.pegelY, bild.pegelY);
        else assert.equal(neu.pegelY, undefined);
        max.differenzBild = Math.max(max.differenzBild, Math.abs(neu.watTiefe - (bild?.watTiefe ?? 0)));
        const netzY = zeichensohle(a, b)?.pegelY;
        assert(netzY !== undefined);
        const tiefeImNetz = Math.max(0, (bild?.pegelY ?? netzY) - netzY);
        max.differenzTerrainNetz = Math.max(max.differenzTerrainNetz, Math.abs(tiefeImNetz - neu.tiefe));
        return { neu: neu.watTiefe, alt: liesTiefe(a, b)?.watTiefe ?? feld.wasserTiefe(a, b) };
      });
      const [a, b] = beide;
      max.paare++;
      if (Math.max(a.neu, b.neu) > .02) max.nass++;
      const sprungAlt = Math.abs(a.alt - b.alt);
      if (sprungAlt > max.sprungAlt) {
        max.sprungAlt = sprungAlt;
        maxAltBei = { x, z, a: a.alt, b: b.alt };
      }
      max.sprungNeu = Math.max(max.sprungNeu, Math.abs(a.neu - b.neu));
    }
    for (let z = 831; z <= 851; z += .0625) {
      quer(1151, z, .001, 0);
      quer(1184, z, .001, 0);
    }
    for (let x = 1151; x <= 1184; x += .0625) {
      quer(x, 831, 0, .001);
      quer(x, 851, 0, .001);
    }
    assert(max.nass > 150);
    assert(max.sprungAlt > .28);
    assert(max.sprungNeu < .006);
    assert(max.differenzBild < .000001);
    assert(max.differenzTerrainNetz < .001);
    console.log('Vier alte Umschaltkanten bei ±1 mm', { ...max, maxAltBei });
  } finally {
    w.dispose();
    for (const g of bodenNetze) g.dispose();
  }
});

test('Vollständige Nahabdeckung gilt flächig auch auf den angrenzenden Kacheln', () => {
  const w = nachbarwasser();
  try {
    const daten = { punkte: 0, nass: 0, nassOestlich: 0, nassWestlich: 0, fallpunkte: 0, unterlauf: 0 };
    const falllot = baueWasserlot([...w.f.values()].filter(g => g !== null), (x, z) => hoeheAufFlaeche(feld, x, z));
    for (let x = 1090; x <= 1240; x += .5) for (let z = 814; z <= 878; z += .5) {
      const sohle = tritt.hoehe(x, z);
      const bild = w.bild(x, z, sohle);
      const m = w.neu.messe(x, z, sohle);
      assert(m, `Abdeckung bei ${x} / ${z}`);
      assert.equal(m.tiefe, bild?.tiefe ?? 0);
      assert.equal(m.watTiefe, bild?.watTiefe ?? 0);
      assert.equal(m.pegelY, bild?.tiefe ? bild.pegelY : undefined);
      daten.punkte++;
      if (m.tiefe > .02) {
        daten.nass++;
        if (x < 1151) daten.nassWestlich++;
        if (x > 1184) daten.nassOestlich++;
        if (x >= 1216) daten.unterlauf++;
      }
      if ((falllot(x, z)?.tiefe ?? 0) > .02) daten.fallpunkte++;
    }
    assert(daten.nassWestlich > 100 && daten.nassOestlich > 100 && daten.unterlauf > 50);
    console.log('Nahabdeckung in der Fläche', daten);
  } finally {
    w.dispose();
  }
});

test('Die tatsächlichen Kachelstöße westlich und östlich des Zusammenflusses bleiben abgedeckt', () => {
  const w = nachbarwasser();
  try {
    const index = kacheln.filter(k => k.iz === 44 && [48, 49].includes(k.ix));
    let paarzahl = 0, nass = 0, sprung = 0;
    for (const kachel of index) for (let z = 822; z <= 862; z += .125) {
      const kante = kachel.mitte[0] + KACHEL / 2;
      const tiefe = [-.001, .001].map(delta => {
        const x = kante + delta, y = tritt.hoehe(x, z);
        const m = w.neu.messe(x, z, y);
        assert(m);
        assert.equal(m.tiefe, w.bild(x, z, y)?.tiefe ?? 0);
        return m.watTiefe;
      });
      paarzahl++;
      if (Math.max(...tiefe) > .02) nass++;
      sprung = Math.max(sprung, Math.abs(tiefe[0] - tiefe[1]));
    }
    assert(nass > 30 && sprung < .005);
    console.log('Westlicher und östlicher Kachelstoß', { paarzahl, nass, sprung });
  } finally {
    w.dispose();
  }
});

test('Nur der relevante Quellhalo muss vollständig sein und ein neuer Spiegel ersetzt den alten', () => {
  const w = nachbarwasser();
  const k = kacheln.find(kachel => id(kachel) === '49:44');
  const g = w.b.get('49:44');
  assert(g && k);
  const x = 1170, z = 841;
  const sohle = tritt.hoehe(x, z);
  const vor = w.neu.messe(x, z, sohle);
  assert(vor?.pegelY !== undefined);
  const original = Array.from(g.getAttribute('position').array);
  const tiefer = g.clone().translate(0, -.2, 0);
  try {
    // Wo der Nachbar in den Saum ragen kann, bleibt die Antwort reserviert.
    const naht = k.mitte[0] - KACHEL / 2;
    const faelleOhneNachbar = new Map(w.f);
    faelleOhneNachbar.delete('48:44');
    w.neu.zeige(w.b, faelleOhneNachbar);
    assert.equal(w.neu.messe(naht + .1, z, sohle), undefined);
    assert.deepEqual(w.neu.messe(x, z, sohle), vor);

    w.neu.zeige(new Map([...w.b, ['49:44', tiefer]]), w.f);
    const nach = w.neu.messe(x, z, sohle);
    assert(nach?.pegelY !== undefined && vor.pegelY - nach.pegelY > .199);
    w.neu.zeige(undefined);
    assert.equal(w.neu.messe(x, z, sohle), undefined);
    w.neu.zeige(w.b, w.f);
    assert.deepEqual(w.neu.messe(x, z, sohle), vor);
    assert.deepEqual(Array.from(g.getAttribute('position').array), original);
  } finally {
    tiefer.dispose();
    w.dispose();
  }
});

test('Fertige Fallstreifen ergänzen das Band und fehlende Quellen gelten als unbekannt', () => {
  const w = nachbarwasser();
  const x = 1165, z = 831.5;
  const y = hoeheAufFlaeche(feld, x, z);
  assert.equal(w.neu.messe(x, z, y)?.tiefe, 0);
  // Querstreifen über natürlichem Gelände, mit geneigtem Spiegel.
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([
    x - 1, y + 1, z - 1,
    x + 1, y + 1, z - 1,
    x, y + .5, z + 1,
  ], 3));
  try {
    const faelle = new Map(w.f);
    faelle.delete('49:44');
    w.neu.zeige(w.b, faelle);
    assert.equal(w.neu.messe(x, z, y), undefined);
    faelle.set('49:44', g);
    w.neu.zeige(w.b, faelle);
    const m = w.neu.messe(x, z, y);
    assert(m?.pegelY !== undefined);
    assert(Math.abs(m.watTiefe - .75) < .00001);
    assert.equal(w.neu.messe(x, z, y + .85)?.watTiefe, 0);
    assert(Math.abs((w.neu.messe(x, z, y + .85)?.tiefe ?? 0) - .75) < .00001);
  } finally {
    w.dispose();
    g.dispose();
  }
});


test('Der tatsächliche abgesenkte D241-Spiegel erscheint auch westlich der alten Diagnose', () => {
  const w = nachbarwasser();
  const [lat, lon] = lies('content/regenten/flussvater.json').ort;
  const [sued, west, nord, ost] = welt.bbox;
  const x = ((lon - west) / (ost - west) - .5) * feld.breiteMeter;
  const z = ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter;
  const vorher = w.neu.messe(x, z, tritt.hoehe(x, z));
  assert(vorher?.pegelY !== undefined && vorher.tiefe > .6);
  const baender = new Map([...w.b].map(([k, g]) => [
    k, g ? senkePegel(g.clone(), { x, z, radius: 45, tiefe: .35 }) : null,
  ]));
  try {
    w.neu.zeige(baender, w.f);
    const nachher = w.neu.messe(x, z, tritt.hoehe(x, z));
    assert(nachher?.pegelY !== undefined);
    assert(Math.abs(vorher.pegelY - nachher.pegelY - .35) < .001);
    assert(Math.abs(vorher.tiefe - nachher.tiefe - .35) < .001);
    console.log('D241 westlich der Diagnose', { x, z, vor: vorher.pegelY, nach: nachher.pegelY });
  } finally {
    w.dispose();
    for (const g of baender.values()) g?.dispose();
  }
});

test('Originalbänder, Teiche und Fallstreifen bleiben im geprüften Quellüberhang', () => {
  const max = { band: 0, fall: 0, bandNetze: 0, fallNetze: 0 };
  let fallprobe: { x: number; z: number; abstand: number } | undefined;
  for (const kachel of kacheln) {
    for (const art of ['band', 'fall'] as const) {
      const g = art === 'band' ? baueWasserKachel(feld, satz, kachel, 0) : baueFallKachel(feld, satz, kachel, 0);
      if (!g) continue;
      try {
        g.computeBoundingBox();
        const { min, max: ober } = g.boundingBox!;
        const [x, z] = kachel.mitte;
        max[art] = Math.max(max[art], x - min.x - KACHEL / 2, ober.x - x - KACHEL / 2,
          z - min.z - KACHEL / 2, ober.z - z - KACHEL / 2);
        if (art === 'band') max.bandNetze++;
        else {
          max.fallNetze++;
          const p = g.getAttribute('position');
          for (let i = 0; i + 2 < p.count; i += 3) {
            const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
            const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
            const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
            const abstand = Math.hypot(x - 1184, z - 841);
            if ((!fallprobe || abstand < fallprobe.abstand) && y - hoeheAufFlaeche(feld, x, z) > .3) {
              fallprobe = { x, z, abstand };
            }
          }
        }
      } finally {
        g.dispose();
      }
    }
  }
  assert(max.bandNetze > 100 && max.fallNetze > 20);
  assert(max.band < 12 && max.fall < 12);
  assert(fallprobe);
  const { x, z } = fallprobe;
  const w = nachbarwasser({ west: x, ost: x, nord: z, sued: z });
  try {
    const sohle = tritt.hoehe(x, z);
    const falllot = baueWasserlot([...w.f.values()].filter(g => g !== null),
      (a, b) => hoeheAufFlaeche(feld, a, b))(x, z, sohle);
    const bild = w.bild(x, z, sohle);
    const neu = w.neu.messe(x, z, sohle);
    assert(falllot && falllot.tiefe > .30);
    assert.equal(neu?.tiefe, bild?.tiefe);
    assert.equal(neu?.pegelY, bild?.pegelY);
    console.log('LOD0-Quellüberhang im ausgelieferten Œntal', { ...max, fallprobe, falltiefe: falllot.tiefe });
  } finally {
    w.dispose();
  }
});
