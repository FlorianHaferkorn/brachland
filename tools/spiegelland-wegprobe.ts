/** Örtlicher Felden-Prüfstand, ohne Ladeadresse, Spielzustand oder Regionsfreigabe. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { fromFile } from 'geotiff';
import proj4 from 'proj4';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { SPIELER_RADIUS, baueKollision } from '../src/spieler/kollision.js';
import { baueWelt, fahrbahnbreite } from '../src/world/osm.js';
import type { BBox, OsmWay } from '../src/world/osm.js';
import { baueHoehenfeld, hoeheAufFlaeche } from '../src/world/lod.js';
import { MASSSTAB } from '../src/world/terrain.js';
import { trittflaeche } from '../src/world/trittflaeche.js';
import { schnitt } from './spiegelland-weg.js';
import { abstandZurKante, baueSpur, distanz, pruefeSchritte, spurhoehen, unterteile } from './spiegelland-wegspur.js';
import type { Fuge, Laserlot, Punkt, Wegpunkt } from './spiegelland-wegspur.js';

type OSM = {
  bbox: BBox;
  knoten: Record<string, Punkt>;
  wege: { id: number; knoten: number[]; tags: Record<string, string> }[];
  attribution: string;
};
type DGM = { format: string; bbox: BBox; aufloesung: number; hoeheMin: number; hoehen: number[][]; kachelSha256: Record<string, string> };
type Weg = {
  bbox: BBox;
  achbruecke: { weg: number; stationVonBis: Punkt };
  profil: { weg: number; station: number; xz: Punkt }[];
  wasser: { kreuzungen: object[]; offeneAchsenkreuzungen: number; seeSchnitte: number; feuchtgebiete: object[] };
  streckeMeter: number;
};
type Achse = { utmWest: Punkt; utmOst: Punkt; achsenlaengeUTMMeter: number; osmBruecke: number };
type Anschluss = {
  lage: Achse;
  quellen: { dgm: { sha256: string } };
  eingabeSha256: { profilD686: string; wegD676: string };
  beidseitigeProfile: { querMeter: number; stichprobe: Fuge | null }[][];
  hoehenpruefung: boolean;
  messspur: Laserlot[];
};
type Bruecke = {
  lage: Achse;
  gelander: { paarigerKandidat: boolean };
  fenster: {
    stationVonBis: Punkt;
    gelanderRechts: { querMeter: { median: number } | null };
    gelanderLinks: { querMeter: { median: number } | null };
  }[];
};

const UTM = proj4('EPSG:4326', '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');
const FELDEN: BBox = [47.8245, 12.363, 47.8415, 12.3895];
const BRUECKE = 9630901, ACHEN = 9544746;
const FELDENWEG = [228260150, 226292646, BRUECKE, 9630902];
const HALBE_PRUEFSTREIFENBREITE = .43;
const RAND_RADIUS_MODELL = .10;
const rund = (x: number) => +x.toFixed(4);

function rahmen([s, w, n, o]: BBox, breite: number, tiefe: number, a: Achse) {
  function vonWgs84([lat, lon]: Punkt): Punkt {
    return [((lon - w) / (o - w) - .5) * breite, ((n - lat) / (n - s) - .5) * tiefe];
  }
  function spiel([e, nord]: Punkt): Punkt {
    const [lon, lat] = UTM.inverse([e, nord]);
    return vonWgs84([lat, lon]);
  }
  const [dx, dy] = [a.utmOst[0] - a.utmWest[0], a.utmOst[1] - a.utmWest[1]];
  const d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
  return {
    vonWgs84,
    utm([x, z]: Punkt): Punkt {
      const [e, nord] = UTM.forward([w + (x / breite + .5) * (o - w), n - (z / tiefe + .5) * (n - s)]);
      return [e, nord];
    },
    station(s: number, q: number): Punkt {
      return spiel([a.utmWest[0] + ux * s - uy * q, a.utmWest[1] + uy * s + ux * q]);
    },
  };
}

function weltwege(osm: OSM): OsmWay[] {
  return osm.wege.filter(w => w.tags.highway || w.tags.building).flatMap(w => {
    if (w.knoten.length < 2 || !w.knoten.every(id => osm.knoten[id]?.every(Number.isFinite))) return [];
    return [{ id: w.id, tags: w.tags, geometry: w.knoten.map(id => {
      const [lat, lon] = osm.knoten[id]; return { lat, lon };
    }) }];
  });
}

async function leseDgm1(pfad: string) {
  const datei = await fromFile(pfad);
  try {
    const bild = await datei.getImage();
    const [dx, dy] = bild.getResolution();
    const [e, n] = bild.getOrigin();
    const geo = bild.getGeoKeys();
    if (e !== 752000 || n !== 5303000 || dx !== 1 || dy !== -1 || bild.getWidth() !== 1000
      || bild.getHeight() !== 1000 || geo?.ProjectedCSTypeGeoKey !== 25832 || geo?.GTRasterTypeGeoKey !== 1
      || bild.getSamplesPerPixel() !== 1 || bild.getSampleFormat(0) !== 3 || bild.getBitsPerSample(0) !== 32)
      throw new Error('DGM1 muss die Felden-Kachel 752_5302 als amtliches 1-m-Raster sein.');
    const [x0, y0, x1, y1] = [707, 417, 756, 466];
    const raster = await bild.readRasters({ window: [x0, y0, x1, y1], interleave: true });
    const nodata = bild.getGDALNoData();
    return ([ost, nord]: Punkt) => {
      const x = Math.floor(ost - e), y = Math.floor(n - nord);
      if (x < x0 || x >= x1 || y < y0 || y >= y1) throw new Error('Punkt verlässt das geprüfte DGM1-Fenster.');
      const h = raster[(y - y0) * (x1 - x0) + x - x0];
      if (!Number.isFinite(h) || h === nodata || h === -9999) throw new Error('DGM1-Lücke am Anschluss.');
      return h;
    };
  } finally { await datei.close(); }
}

export function pruefstreifen(punkte: readonly Wegpunkt[], hoehen: readonly number[]) {
  const p = punkte.map(({ xz: [x, z] }, i) => {
    const a = punkte[Math.max(0, i - 1)].xz, b = punkte[Math.min(punkte.length - 1, i + 1)].xz;
    const k = HALBE_PRUEFSTREIFENBREITE / distanz(a, b), nx = (b[1] - a[1]) * k, nz = -(b[0] - a[0]) * k;
    return [[x + nx, hoehen[i], z + nz], [x - nx, hoehen[i], z - nz]];
  });
  const positionen = p.slice(1).flatMap(([c, d], i) => {
    const [a, b] = p[i];
    return [a, b, c, b, d, c].flat();
  });
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positionen, 3));
}

function randkoerper(bruecke: Bruecke, zuSpiel: ReturnType<typeof rahmen>['station']) {
  if (!bruecke.gelander.paarigerKandidat) throw new Error('Der historische D686-Randversuch braucht beidseitige Messbänder.');
  const fenster = bruecke.fenster;
  if (fenster.length !== 10 || fenster.some((f, i) => f.stationVonBis[0] !== 5 + i
    || f.stationVonBis[1] !== 6 + i || !Number.isFinite(f.gelanderRechts.querMeter?.median)
    || !Number.isFinite(f.gelanderLinks.querMeter?.median)))
    throw new Error('Die historischen Randbänder decken nicht die zehn D686-Meterfenster.');
  return (['gelanderRechts', 'gelanderLinks'] as const).flatMap(seite => {
    const kante = fenster.map(f => ({ s: f.stationVonBis[0] + .5, q: f[seite].querMeter!.median }));
    const p = [{ s: 5, q: kante[0].q }, ...kante, { s: 15, q: kante.at(-1)!.q }];
    return p.slice(1).flatMap((b, i) => {
      const a = p[i], n = Math.ceil((b.s - a.s) / .08);
      return Array.from({ length: n + 1 }, (_, j) => {
        const f = j / n;
        const [x, z] = zuSpiel(a.s + f * (b.s - a.s), a.q + f * (b.q - a.q));
        return [x, z, RAND_RADIUS_MODELL] as const;
      });
    });
  });
}

export function gewaesserschnitte(spur: readonly Wegpunkt[], osm: OSM, zuSpiel: (p: Punkt) => Punkt) {
  const kanten = osm.wege.filter(w => w.tags.waterway).flatMap(w => w.knoten.slice(1).flatMap((id, i) => {
    const a = osm.knoten[w.knoten[i]], b = osm.knoten[id];
    return a && b ? [{ a: zuSpiel(a), b: zuSpiel(b), id: w.id, tunnel: w.tags.tunnel === 'yes' }] : [];
  }));
  const treffer: { gewaesser: number; tunnel: boolean; stationD676: number; xz: Punkt }[] = [];
  for (let i = 1; i < spur.length; i++) {
    const a = spur[i - 1], b = spur[i];
    for (const k of kanten) {
      const t = schnitt(a.xz, b.xz, k.a, k.b);
      if (t === undefined) continue;
      const stationD676 = a.station + (b.station - a.station) * t;
      if (treffer.some(x => x.gewaesser === k.id && Math.abs(x.stationD676 - stationD676) < .002)) continue;
      treffer.push({ gewaesser: k.id, tunnel: k.tunnel, stationD676,
        xz: [a.xz[0] + (b.xz[0] - a.xz[0]) * t, a.xz[1] + (b.xz[1] - a.xz[1]) * t] });
    }
  }
  return treffer;
}

function pruefe(weg: Weg, anschluss: Anschluss, bruecke: Bruecke, terrain: DGM, osm: OSM, dgm1: (p: Punkt) => number) {
  if (![weg.bbox, terrain.bbox, osm.bbox].every(b => b?.length === 4 && FELDEN.every((e, i) => e === b[i]))
    || anschluss.lage.osmBruecke !== BRUECKE || weg.achbruecke.weg !== BRUECKE || !anschluss.hoehenpruefung)
    throw new Error('Felden-BBox, Brückenkennung oder geprüfte Fugen stimmen nicht.');
  if (terrain.format !== 'brachland-dgm1-terrain-v1' || terrain.aufloesung !== 384
    || terrain.hoehen.length !== 384 || terrain.hoehen.some(z => z.length !== 384 || z.some(h => !Number.isFinite(h) || h === -9999)))
    throw new Error('Das 384²-Höhenraster für Felden ist unvollständig.');
  if (anschluss.messspur.length !== 65 || anschluss.messspur.some((m, i) => m.querMeter !== 1.3 || m.stationAchseMeter !== 2 + i / 4))
    throw new Error('Es fehlen die 65 gemessenen Mittellots des D695-Befunds.');
  const welt = baueWelt(FELDEN, weltwege(osm), terrain.hoehen);
  if (welt.hoeheMin !== terrain.hoeheMin) throw new Error('Der Felden-Höhenursprung stimmt nicht.');
  const feld = baueHoehenfeld(welt, 0, []);
  const boden = trittflaeche(feld);
  const zu = rahmen(FELDEN, feld.breiteMeter, feld.tiefeMeter, anschluss.lage);
  if (anschluss.messspur.some(p => distanz(zu.station(p.stationAchseMeter, p.querMeter), p.spielXZ) > .003))
    throw new Error('Die D695-Mittellots passen nicht zur UTM-Achse und zur Felden-Spielkarte.');

  const spur = baueSpur(weg.profil, weg.achbruecke.stationVonBis, anschluss.lage.achsenlaengeUTMMeter, anschluss.messspur);
  const [west, ost] = anschluss.beidseitigeProfile.map(r => r.find(s => s.querMeter === 1.3)?.stichprobe);
  if (!west || !ost) throw new Error('Die beiden mittleren Laser-Fugenpaare fehlen.');
  const nhnZuSpiel = (h: number) => (h - welt.hoeheMin) * MASSSTAB.ueberhoehung / MASSSTAB.stauchung;
  const messHoehen = spurhoehen(anschluss.messspur, west, ost).map(nhnZuSpiel);
  const deck = pruefstreifen(spur.mitte, messHoehen);
  const ohneAufsatz = (p: Punkt) => hoeheAufFlaeche(feld, ...p);
  const abmelden = boden.anmelden([deck], true);

  try {
    const rand = randkoerper(bruecke, zu.station);
    const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []);
    const historisch = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, []);
    historisch.ergaenze(rand);
    const mitDeck = { hoehe: (p: Punkt) => boden.hoehe(...p), schiebeRaus: (p: Punkt) => historisch.schiebeRaus(...p) };
    const vor = pruefeSchritte(spur.punkte, mitDeck), zurueck = pruefeSchritte([...spur.punkte].reverse(), mitDeck);
    const kontrollspur = weg.profil.filter(p => p.weg === BRUECKE).map(p => ({ ...p, teil: 'Uferweg' as const }));
    const kontrollOsm = pruefeSchritte(kontrollspur, { hoehe: ohneAufsatz, schiebeRaus: p => historisch.schiebeRaus(...p) });
    const kontrollOsmOhneRand = pruefeSchritte(kontrollspur, { hoehe: ohneAufsatz, schiebeRaus: p => kollision.schiebeRaus(...p) });

    const breite = FELDENWEG.map(id => {
      const w = welt.wege.find(w => w.quelle?.osmId === id);
      if (!w) throw new Error(`Kartierter Weg ${id} fehlt im OSM-Archiv.`);
      return { id, breite: fahrbahnbreite(w), gemessen: w.quelle?.gemesseneBreite !== undefined };
    });
    const referenz = weg.profil.slice(1).flatMap((b, i) => {
      const a = weg.profil[i], w = breite.find(w => w.id === b.weg);
      return !w || distanz(a.xz, b.xz) === 0 ? [] : [{ a: a.xz, b: b.xz, ...w }];
    });
    const ansatz = [...spur.westAnschluss.slice(0, -1), ...spur.mitte, ...spur.ostAnschluss.slice(1)];
    const lokalVor = pruefeSchritte(ansatz, mitDeck), lokalZurueck = pruefeSchritte([...ansatz].reverse(), mitDeck);
    const lokal = unterteile(ansatz);
    const korridor = lokal.map(p => {
      const naechster = referenz.reduce<{ abstand: number; breite: number } | null>((best, r) => {
        const abstand = abstandZurKante(p.xz, r.a, r.b);
        return !best || abstand < best.abstand ? { abstand, breite: r.breite } : best;
      }, null)!;
      return { abstand: naechster.abstand, reserve: naechster.breite / 2 - SPIELER_RADIUS - naechster.abstand };
    });
    const mindestReserve = Math.min(...korridor.map(p => p.reserve));
    const anschlussLots = lokal.filter(p => p.teil !== 'Messspur').map(p => ({
      terrainSpielY: ohneAufsatz(p.xz), nativDgm1NHN: dgm1(zu.utm(p.xz)), stationD676: p.station,
    }));
    const nativeDelta = anschlussLots.map(p => p.terrainSpielY - nhnZuSpiel(p.nativDgm1NHN));
    const schulterDeck = spur.mitte.slice(1, -1).map((p, i) => {
      const a = spur.mitte[i].xz, b = spur.mitte[i + 2].xz;
      const d = distanz(a, b), nx = (b[1] - a[1]) / d, nz = -(b[0] - a[0]) / d;
      const rand = [-SPIELER_RADIUS, SPIELER_RADIUS].map(t => boden.hoehe(p.xz[0] + nx * t, p.xz[1] + nz * t));
      return Math.max(...rand.map(h => Math.abs(h - messHoehen[i + 1])));
    });
    const inDeck = anschluss.messspur.map((m, i) => ({ m, i })).filter(({ m }) =>
      m.stationAchseMeter >= west.deck.s && m.stationAchseMeter <= ost.deck.s);
    const deckObjektDifferenz = Math.max(...inDeck.map(({ m, i }) => Math.abs(boden.hoehe(...m.spielXZ) - messHoehen[i])));
    const ohneDeckTiefe = Math.max(...inDeck.map(({ m, i }) => messHoehen[i] - ohneAufsatz(m.spielXZ)));
    const maxSchulterabweichung = Math.max(...schulterDeck);
    const gewaesser = gewaesserschnitte(spur.punkte, osm, zu.vonWgs84);
    const offen = gewaesser.filter(p => !p.tunnel);
    const [wegWest, wegOst] = weg.achbruecke.stationVonBis;
    const zuWegstation = (s: number) => wegWest + (wegOst - wegWest) * s / anschluss.lage.achsenlaengeUTMMeter;
    const deckSchnitt = offen.length === 1 && offen[0].gewaesser === ACHEN
      && offen[0].stationD676 >= zuWegstation(west.deck.s) && offen[0].stationD676 <= zuWegstation(ost.deck.s)
      && boden.hoehe(...offen[0].xz) - ohneAufsatz(offen[0].xz) > .1;
    const geometrieBestanden = vor.bestanden && zurueck.bestanden && mindestReserve >= 0
      && deckObjektDifferenz <= .03 && maxSchulterabweichung <= .03 && deckSchnitt;
    return {
      status: geometrieBestanden ? 'Lokale CPU-Spur begehbar' : 'Lokale CPU-Spur mit Befund',
      geometrieBestanden, regionsfreigabe: false, runtimeFreigabe: false,
      modell: { terrain: '384²-DGM1, Spiel-LOD0, ohne Mikrorelief und ohne neue Wasserbettsetzung',
        hindernisse: 'Kartierte Gebäude und separat modellierte historische Randbänder, keine Szenenprops',
        hoehenursprungNHN: welt.hoeheMin, ueberhoehung: MASSSTAB.ueberhoehung, spielerradiusMeter: SPIELER_RADIUS,
        pruefstreifenBreiteMeter: 2 * HALBE_PRUEFSTREIFENBREITE,
        historischerRandModellradiusMeter: RAND_RADIUS_MODELL, randkoerper: rand.length,
        gebaeude: kollision.gebaeude, wasserstandNHN: null },
      laengeD676Meter: weg.streckeMeter, vor, zurueck, lokalVor, lokalZurueck, kontrollOsm, kontrollOsmOhneRand,
      korridor: { osmKlassenbreitenMeter: breite, maxAchsenabstandMeter: rund(Math.max(...korridor.map(p => p.abstand))),
        mindestReserveFuerSpielerradiusMeter: rund(mindestReserve), begehbarerRealwegGemessen: false },
      hoehe: { maxAbweichungAmDeckGegenMessmodellSpielmeter: rund(deckObjektDifferenz),
        maxSchulterabweichungSpielmeter: rund(maxSchulterabweichung), tiefsteStelleOhneDeckSpielmeter: rund(ohneDeckTiefe),
        maxDgm1AbweichungAnAnschluessenSpielmeter: rund(Math.max(...nativeDelta.map(Math.abs))) },
      gewaesser: {
        schnitteAnNeuerSpur: gewaesser.map(t => ({ ...t, stationD676: rund(t.stationD676),
          xz: t.xz.map(rund), trittY: rund(boden.hoehe(...t.xz)), untergrundY: rund(ohneAufsatz(t.xz)) })),
        offenerSchnittAufMessdeck: deckSchnitt,
        osmWegbefund: weg.wasser,
      },
      wegpunkte: spur.punkte.map(p => ({
        teil: p.teil, stationD676: rund(p.station), xz: p.xz.map(rund), trittY: rund(boden.hoehe(...p.xz)), untergrundY: rund(ohneAufsatz(p.xz)),
      })),
    };
  } finally { abmelden(); deck.dispose(); }
}

function sha(bytes: Buffer) { return createHash('sha256').update(bytes).digest('hex'); }

async function haupt() {
  const { values: a } = parseArgs({ options: {
    weg: { type: 'string' }, anschluss: { type: 'string' }, profil: { type: 'string' },
    terrain: { type: 'string' }, osm: { type: 'string' }, dgm1: { type: 'string' },
  } });
  if (!a.weg || !a.anschluss || !a.profil || !a.terrain || !a.osm || !a.dgm1)
    throw new Error('Aufruf mit --weg D676 --anschluss D695 --profil D686 --terrain D669 --osm OSM --dgm1 KACHEL');
  const bytes = await Promise.all([a.weg, a.anschluss, a.profil, a.terrain, a.osm, a.dgm1].map(p => readFile(p)));
  const [weg, anschluss, bruecke, terrain, osm] = bytes.slice(0, 5).map(b => JSON.parse(b.toString('utf8')));
  const [wegSha, anschlussSha, profilSha, terrainSha, osmSha, dgmSha] = bytes.map(sha);
  if (anschluss.eingabeSha256?.wegD676 !== wegSha || anschluss.eingabeSha256?.profilD686 !== profilSha
    || anschluss.quellen?.dgm?.sha256 !== dgmSha || terrain.kachelSha256?.['752_5302'] !== dgmSha
    || weg.eingabeSha256?.terrain !== terrainSha || weg.eingabeSha256?.osm !== osmSha)
    throw new Error('Felden-Eingaben weichen von den belegten Quellprüfsummen ab.');
  const bericht = pruefe(weg, anschluss, bruecke, terrain, osm, await leseDgm1(a.dgm1));
  console.log(JSON.stringify({ ...bericht, eingabeSha256: {
    weg: wegSha, anschluss: anschlussSha, profil: profilSha, terrain: terrainSha, osm: osmSha, dgm1: dgmSha,
  } }, null, 2));
  if (!bericht.geometrieBestanden) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  haupt().catch(fehler => {
    console.error(fehler instanceof Error ? fehler.message : String(fehler));
    process.exitCode = 1;
  });
}
