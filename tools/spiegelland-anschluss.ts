/** D686-Profile an den beiden Übergängen zwischen Achbrücke und Felden-Uferweg auswerten. */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import proj4 from 'proj4';
import { hash, laserLots, leseRaster, lotFenster, stationierung } from './spiegelland-bruecke.js';

type Punkt = readonly [number, number];
type BBox = readonly [number, number, number, number];
type Seite = 'West' | 'Ost';
type Achse = ReturnType<typeof stationierung>;
type Laserausschnitt = Parameters<typeof laserLots>[0];
type Lot = ReturnType<typeof laserLots>[number];
type Raster = Pick<Awaited<ReturnType<typeof leseRaster>>, 'abtasten'>;
type Profilbefund = {
  lage: { osmBruecke: number; utmWest: Punkt; utmOst: Punkt; achsenlaengeUTMMeter: number };
  quellen: { dom: { sha256: string }; dgm: { sha256: string }; laser: { sha256: string } };
  deck: { kandidat: boolean; laserNHN: { median: number } | null };
};
type Wegbefund = {
  bbox: BBox;
  masse: { ostNordMeter: Punkt; ueberhoehung: number; bezugNHN: number };
  achbruecke: { weg: number; stationVonBis: Punkt };
  profil: { weg: number; station: number; wgs84LatLon: Punkt; xz: Punkt }[];
};

const KORRIDOR: BBox = [752714, 5302545, 752747, 5302577];
const FELDEN: BBox = [47.8245, 12.363, 47.8415, 12.3895];
const BRUECKE = 9630901;
const UTM = proj4('EPSG:4326', '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');
const SPUREN = [.65, 1.30, 1.95] as const;
const HALBE_SPURBREITE = .30;
const PUNKTE_PRO_SEITE = 3;
const BODENKLASSE = 2, OBJEKTKLASSE = 20;
const DECKHOEHENBAND = .23;
const DOM_RASTERWEITE = .20;
const RASTER_SUCHRADIUS = .60; // LDBV-Angabe zur Lagegenauigkeit des DOM20
const RASTER_RANDHOEHENABSTAND = .55;
const RASTER_RANDHOEHENDELTA = .30;
const rund = (x: number) => +x.toFixed(3);
const leerOderRund = (x: number | null) => x === null ? null : rund(x);
const hatWert = (x: number | null): x is number => x !== null && Number.isFinite(x);
const enthaelt = (x: number, [a, b]: Punkt) => x >= a && x <= b;

function median(werte: readonly number[]) {
  if (!werte.length) return null;
  const sortiert = [...werte].sort((a, b) => a - b);
  return (sortiert[Math.floor((sortiert.length - 1) / 2)] + sortiert[Math.floor(sortiert.length / 2)]) / 2;
}

export function laserUebergang(punkte: readonly Lot[], seite: Seite, querMeter: number, deckNHN: number) {
  const suchfenster: Punkt = seite === 'West' ? [2, 6.5] : [13, 18];
  const richtung = seite === 'West' ? 1 : -1;
  const spur = punkte.filter(p => enthaelt(p.s, suchfenster) && Math.abs(p.q - querMeter) <= HALBE_SPURBREITE)
    .sort((a, b) => (a.s - b.s) * richtung);
  const boden = spur.filter(p => p.klasse === BODENKLASSE);
  const objekt = spur.filter(p => p.klasse === OBJEKTKLASSE && Math.abs(p.hoehe - deckNHN) <= DECKHOEHENBAND);
  const weg = boden.at(-1), deck = objekt[0];
  const basis = { seite, querMeter, suchfenster, anzahlBodenpunkte: boden.length, anzahlDeckkandidaten: objekt.length };
  if (!weg || !deck || boden.length < PUNKTE_PRO_SEITE || objekt.length < PUNKTE_PRO_SEITE)
    return { ...basis, status: 'zu wenige Stützpunkte', stichprobe: null } as const;

  const laengsluecke = (deck.s - weg.s) * richtung;
  if (laengsluecke <= 0) return { ...basis, status: 'Klassen in Längsrichtung überlappend', stichprobe: null } as const;
  if (laengsluecke > .65) return { ...basis, status: 'zu große Längslücke', stichprobe: null } as const;
  const wegNah = boden.filter(p => Math.abs(p.s - weg.s) <= .8);
  const deckNah = objekt.filter(p => Math.abs(p.s - deck.s) <= .8);
  if (wegNah.length < PUNKTE_PRO_SEITE || deckNah.length < PUNKTE_PRO_SEITE)
    return { ...basis, status: 'zu wenige Stützpunkte unmittelbar an der Fuge', stichprobe: null } as const;
  const medianWeg = median(wegNah.map(p => p.hoehe))!, medianDeck = median(deckNah.map(p => p.hoehe))!;
  return {
    ...basis, status: 'eingegrenzt',
    stichprobe: {
      weg, deck, stationsintervall: [Math.min(weg.s, deck.s), Math.max(weg.s, deck.s)] as const,
      laengslueckeMeter: laengsluecke, bodenabstandMeter: Math.hypot(deck.s - weg.s, deck.q - weg.q),
      laserDeckMinusWegMeter: deck.hoehe - weg.hoehe,
      nahbereich: { weg: wegNah.length, deck: deckNah.length, medianWeg, medianDeck, deckMinusWegMeter: medianDeck - medianWeg },
    },
  } as const;
}

function profilVergleich(spur: ReturnType<typeof laserUebergang>, achse: Achse, dom: Raster, dgm: Raster) {
  const p = spur.stichprobe;
  if (!p) return { ...spur, raster: null };
  function abtasten(r: Raster, s: number, q: number) {
    return leerOderRund(r.abtasten(...achse.zuUtm(s, q)));
  }
  const anLaserpunkten = (r: Raster) => {
    const weg = abtasten(r, p.weg.s, p.weg.q), deck = abtasten(r, p.deck.s, p.deck.q);
    return { wegNHN: weg, deckNHN: deck, deckMinusWegMeter: weg === null || deck === null ? null : rund(deck - weg) };
  };
  const stationMitte = (p.weg.s + p.deck.s) / 2;
  const lots = Array.from({ length: 11 }, (_, i) => stationMitte + (i - 5) * DOM_RASTERWEITE)
    .map(s => ({ stationMeter: rund(s), domNHN: abtasten(dom, s, spur.querMeter), dgmNHN: abtasten(dgm, s, spur.querMeter) }));
  const domHoehen = lots.map(l => l.domNHN);
  const nachbarn = domHoehen.slice(1).flatMap((b, i) => b === null || domHoehen[i] === null ? [] : [Math.abs(b - domHoehen[i]!)]);
  return { ...spur, raster: { dom20AnLaserpunkten: anLaserpunkten(dom), dgm1AnLaserpunkten: anLaserpunkten(dgm),
    dom20GroessteHoehendifferenzZwischenLotsMeter: nachbarn.length ? rund(Math.max(...nachbarn)) : null, lots } };
}

export function domRandtreffer(dom: Raster, achse: Achse, p: Lot, deckNHN: number) {
  const [e, n] = achse.zuUtm(p.s, p.q);
  // Lokale Lageunsicherheit berücksichtigen. Höhen außerhalb des Laser-Randbandes sind kein Treffer.
  for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) {
    if (Math.hypot(x, y) * DOM_RASTERWEITE > RASTER_SUCHRADIUS + 1e-8) continue;
    const h = dom.abtasten(e + x * DOM_RASTERWEITE, n + y * DOM_RASTERWEITE);
    if (h !== null && h >= deckNHN + RASTER_RANDHOEHENABSTAND && Math.abs(h - p.hoehe) <= RASTER_RANDHOEHENDELTA)
      return true;
  }
  return false;
}

export function pruefeGelaender(punkte: readonly Lot[], achse: Achse, dom: Raster) {
  const fenster = Array.from({ length: 10 }, (_, i) => {
    const s = i + 5;
    const f = lotFenster(punkte, s, s + 1);
    const domDeckNHN = median([.65, 1.3, 1.95].map(q => dom.abtasten(...achse.zuUtm(s + .5, q))).filter(hatWert));
    const treffer = (lots: readonly Lot[]) => domDeckNHN === null ? 0
      : lots.filter(p => domRandtreffer(dom, achse, p, domDeckNHN)).length;
    return {
      stationVonBis: [s, s + 1], laserRechts: f.rechts.length, laserLinks: f.links.length,
      domDeckNHN: leerOderRund(domDeckNHN), domRechts: treffer(f.rechts), domLinks: treffer(f.links),
      historischerAbstandVonOsmMitteRechts: f.rechts.length ? rund(Math.min(...f.rechts.map(p => Math.abs(p.q)))) : null,
      historischerMindestabstandFuerMittellot: f.rechts.length && f.links.length
        ? rund(Math.min(...f.rechts.map(p => 1.3 - p.q), ...f.links.map(p => p.q - 1.3))) : null,
    };
  });
  const laserPaarigeFenster = fenster.filter(f => f.laserRechts && f.laserLinks).length;
  const domPaarigeFenster = fenster.filter(f => f.domRechts && f.domLinks).length;
  return { fenster, laserPaarigeFenster, domPaarigeFenster, domSuchradiusMeter: RASTER_SUCHRADIUS,
    domSuchkriterien: { deltaLaserMeter: RASTER_RANDHOEHENDELTA,
      minAbstandUeberDomDeckMeter: RASTER_RANDHOEHENABSTAND },
    beideEpochenHinreichend: laserPaarigeFenster >= 8 && domPaarigeFenster >= 8 };
}

function leseWeg(weg: Wegbefund, achse: Achse) {
  const [s, w, n, o] = FELDEN;
  const { ostNordMeter: [breite, tiefe], ueberhoehung, bezugNHN } = weg.masse;
  const erwartet = [(o - w) * 111320 * Math.cos((s + n) / 2 * Math.PI / 180), (n - s) * 111320];
  if (!FELDEN.every((x, i) => weg.bbox[i] === x) || weg.achbruecke.weg !== BRUECKE
    || ![breite, tiefe, bezugNHN, ueberhoehung].every(Number.isFinite)
    || Math.abs(breite - erwartet[0]) > 1e-5 || Math.abs(tiefe - erwartet[1]) > 1e-5 || ueberhoehung !== 1.15)
    throw new Error('D676-Weg gehört nicht zur Felden-Messkarte oder hat einen anderen Spielmaßstab.');
  const brueckenpunkte = weg.profil.filter(p => p.weg === BRUECKE);
  const [von, bis] = weg.achbruecke.stationVonBis;
  const r = [brueckenpunkte[0], brueckenpunkte.at(-1)];
  if (r.some(p => !p) || !Number.isFinite(von) || !Number.isFinite(bis) || bis <= von)
    throw new Error('D676-Weg enthält keinen gültigen Brückenabschnitt.');
  for (const [i, p] of r.entries()) {
    const [lat, lon] = p!.wgs84LatLon;
    const [e, n] = UTM.forward([lon, lat]);
    const [x, y] = i ? achse.ost : achse.west;
    if (Math.hypot(e - x, n - y) > .02 || Math.abs(p!.station - [von, bis][i]) > .002)
      throw new Error('Kartierte Brückenendpunkte von D676 und D686 stimmen nicht überein.');
  }
  const latlon = ([e, nord]: Punkt): Punkt => {
    const [lon, lat] = UTM.inverse([e, nord]);
    return [lat, lon];
  };
  return {
    massstab: weg.masse, osmStationVonBis: [von, bis],
    spiel: (p: Punkt) => {
      const [lat, lon] = latlon(p);
      return { wgs84LatLon: [lat, lon], spielXZ: [rund(((lon - w) / (o - w) - .5) * breite),
        rund(((n - lat) / (n - s) - .5) * tiefe)] };
    },
  };
}

function messe(bericht: Profilbefund, laser: Laserausschnitt, weg: Wegbefund, dom: Raster, dgm: Raster) {
  if (bericht.lage.osmBruecke !== BRUECKE || !bericht.deck.kandidat || !bericht.deck.laserNHN
    || !Number.isFinite(bericht.deck.laserNHN.median))
    throw new Error('Das vorgelagerte D686-Deckprofil fehlt.');
  const achse = stationierung(bericht.lage.utmWest, bericht.lage.utmOst);
  if (Math.abs(achse.laenge - bericht.lage.achsenlaengeUTMMeter) > .002)
    throw new Error('Die UTM-Achse des D686-Befunds ist inkonsistent.');
  const ziel = leseWeg(weg, achse);
  const punkte = laserLots(laser, achse);
  const deckNHN = bericht.deck.laserNHN.median;
  const seiten = (['West', 'Ost'] as const).map(seite => SPUREN.map(q => profilVergleich(laserUebergang(punkte, seite, q, deckNHN), achse, dom, dgm)));
  const stichproben = seiten.flat().map(spur => spur.stichprobe);
  const hoehenpruefung = seiten.flat().every(spur => spur.stichprobe && spur.raster
    && spur.raster.dom20AnLaserpunkten.deckMinusWegMeter !== null
    && spur.raster.dgm1AnLaserpunkten.deckMinusWegMeter !== null
    && spur.raster.lots.every(lot => lot.domNHN !== null));
  const gelaender = pruefeGelaender(punkte, achse, dom);
  const messspur = Array.from({ length: 65 }, (_, i) => {
    const s = 2 + i / 4, q = 1.3;
    const p = achse.zuUtm(s, q);
    const nah = punkte.filter(lot => Math.abs(lot.s - s) <= .35 && Math.abs(lot.q - q) <= HALBE_SPURBREITE);
    const objekt = nah.filter(lot => lot.klasse === OBJEKTKLASSE && Math.abs(lot.hoehe - deckNHN) <= DECKHOEHENBAND);
    return { stationAchseMeter: s, querMeter: q, utm: p.map(rund), ...ziel.spiel(p),
      laserBodenNHN: leerOderRund(median(nah.filter(lot => lot.klasse === BODENKLASSE).map(lot => lot.hoehe))),
      laserDeckkandidatNHN: leerOderRund(median(objekt.map(lot => lot.hoehe))),
      domNHN: leerOderRund(dom.abtasten(...p)), dgmNHN: leerOderRund(dgm.abtasten(...p)) };
  });
  return { status: hoehenpruefung ? 'Übergangsprofile belegt' : 'Übergangsprofile unvollständig', hoehenpruefung,
    messauswahl: { querSpurenMeter: SPUREN, halbeSpurbreiteMeter: HALBE_SPURBREITE,
      bodenklasse: BODENKLASSE, objektklasse: OBJEKTKLASSE, deckHoehenbandUmMedianMeter: DECKHOEHENBAND,
      mindestLotsProSeite: PUNKTE_PRO_SEITE, domRasterweiteMeter: DOM_RASTERWEITE },
    quellen: bericht.quellen, lage: bericht.lage, messrahmen: { ...ziel.massstab, osmStationVonBis: ziel.osmStationVonBis },
    beidseitigeProfile: seiten,
    maxLaserHoehenunterschiedMeter: stichproben.some(p => p !== null)
      ? rund(Math.max(...stichproben.flatMap(p => p ? [Math.abs(p.laserDeckMinusWegMeter)] : []))) : null,
    gelaender, messspur, kollisionsfreigabe: false, regionsanschlussFreigegeben: false };
}

async function haupt() {
  const { values: a } = parseArgs({ options: {
    profil: { type: 'string' }, weg: { type: 'string' }, laser: { type: 'string' }, dom: { type: 'string' }, dgm: { type: 'string' },
  } });
  if (!a.profil || !a.weg || !a.laser || !a.dom || !a.dgm)
    throw new Error('Aufruf mit --profil D686-JSON --weg D676-JSON --laser LASER-JSON --dom DOM20-TIFF --dgm DGM1-TIFF');
  const [bericht, weg, laser] = await Promise.all([a.profil, a.weg, a.laser].map(async p => JSON.parse(await readFile(p, 'utf8'))));
  const [domSha, dgmSha, profilSha, wegSha, laserAuszugSha] = await Promise.all([
    hash(a.dom), hash(a.dgm), hash(a.profil), hash(a.weg), hash(a.laser),
  ]);
  if (domSha !== bericht.quellen.dom.sha256 || dgmSha !== bericht.quellen.dgm.sha256
    || laser.quellSha256 !== bericht.quellen.laser.sha256)
    throw new Error('Quellprüfsummen von DOM20, DGM1 oder LAZ weichen von D686 ab.');
  const crop = laser.ausschnittEpsg25832;
  if (!Array.isArray(crop) || crop.length !== 4 || !crop.every(Number.isFinite)
    || crop.some((wert, i) => i < 2 ? wert > KORRIDOR[i] : wert < KORRIDOR[i]))
    throw new Error('Die Laserpunktwolke muss den vollständigen Messkorridor umfassen.');
  const dom = await leseRaster(a.dom, .2, KORRIDOR, domSha);
  const dgm = await leseRaster(a.dgm, 1, KORRIDOR, dgmSha);
  const ergebnis = messe(bericht, laser, weg, dom, dgm);
  console.log(JSON.stringify({ ...ergebnis, eingabeSha256: {
    profilD686: profilSha, wegD676: wegSha, laserAuszug: laserAuszugSha, dom20: domSha, dgm1: dgmSha,
  } }, null, 2));
  if (!ergebnis.hoehenpruefung) process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  haupt().catch(fehler => {
    console.error(fehler instanceof Error ? fehler.message : String(fehler));
    process.exitCode = 1;
  });
}
