/** Plan- und Schrittprüfung des örtlichen Feldenwegs, unabhängig von Szene und Eingaben. */
export type Punkt = readonly [x: number, z: number];
export type Wegpunkt = { xz: Punkt; teil: 'Uferweg' | 'Westanschluss' | 'Messspur' | 'Ostanschluss'; station: number };
export type Laserlot = {
  stationAchseMeter: number;
  querMeter: number;
  spielXZ: Punkt;
  laserBodenNHN: number | null;
  laserDeckkandidatNHN: number | null;
};
export type Fuge = { weg: { s: number; hoehe: number }; deck: { s: number; hoehe: number } };

type OSMProfil = { weg: number; station: number; xz: Punkt };
type Basis = Omit<Wegpunkt, 'teil'>;
const BRUECKE = 9630901;

export const distanz = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const minus = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
const addiere = (a: Punkt, b: Punkt, k: number): Punkt => [a[0] + k * b[0], a[1] + k * b[1]];
const mische = (a: Punkt, b: Punkt, f: number): Punkt => addiere(a, minus(b, a), f);
const rund = (x: number) => +x.toFixed(4);

function einheit(a: Punkt, b: Punkt): Punkt {
  const d = distanz(a, b);
  if (!(d > 0) || !Number.isFinite(d)) throw new Error('Weg hat eine Kante ohne gültige Richtung.');
  return addiere([0, 0], minus(b, a), 1 / d);
}

export function abstandZurKante(p: Punkt, a: Punkt, b: Punkt) {
  const [dx, dz] = minus(b, a), [x, z] = minus(p, a);
  const d2 = dx * dx + dz * dz;
  return d2 === 0 ? distanz(p, a) : distanz(p, mische(a, b, Math.min(1, Math.max(0, (x * dx + z * dz) / d2))));
}

function beiStation(profil: readonly Basis[], station: number) {
  const i = profil.findIndex(p => p.station >= station);
  if (i <= 0) throw new Error('Der kartierte Uferweg reicht nicht bis zum Anschlussanker.');
  const a = profil[i - 1], b = profil[i];
  return { station, xz: mische(a.xz, b.xz, (station - a.station) / (b.station - a.station)),
    richtung: einheit(a.xz, b.xz) };
}

function ueberleitung(von: Basis, bis: Basis, tangentVon: Punkt, tangentBis: Punkt, teil: Wegpunkt['teil']) {
  const d = distanz(von.xz, bis.xz);
  const p1 = addiere(von.xz, tangentVon, d / 3), p2 = addiere(bis.xz, tangentBis, -d / 3);
  const n = Math.ceil((distanz(von.xz, p1) + distanz(p1, p2) + distanz(p2, bis.xz)) / .25);
  return Array.from({ length: n + 1 }, (_, i): Wegpunkt => {
    const t = i / n;
    const a = mische(von.xz, p1, t), b = mische(p1, p2, t), c = mische(p2, bis.xz, t);
    return { teil, xz: mische(mische(a, b, t), mische(b, c, t), t),
      station: von.station + t * (bis.station - von.station) };
  });
}

/** Ersetzt ausschließlich das örtliche Brückenstück und bindet mit den Tangenten des OSM-Wegs an. */
export function baueSpur(profil: readonly OSMProfil[], brueckenstation: Punkt, achsenlaenge: number,
  messspur: readonly Laserlot[]) {
  const [west, ost] = brueckenstation;
  if (!(ost > west) || !(achsenlaenge > 0) || messspur.length < 2)
    throw new Error('Es fehlen vermessene Brückenstationen.');
  const exportBruecke = profil.filter(p => p.weg === BRUECKE);
  if (exportBruecke[0]?.station !== west || exportBruecke.at(-1)?.station !== ost)
    throw new Error('Der D676-Brückenabschnitt ist inkonsistent.');
  const land = profil.filter(p => p.weg !== BRUECKE);
  const westWeg = land.filter(p => p.station <= west), ostWeg = land.filter(p => p.station >= ost);
  const a = beiStation(westWeg, west - 3), b = beiStation(ostWeg, ost + 3);
  const inSpiel = (s: number) => west + (ost - west) * s / achsenlaenge;
  const mitte = messspur.map((m, i): Wegpunkt => {
    if (!m.spielXZ.every(Number.isFinite) || !Number.isFinite(m.stationAchseMeter)
      || (i > 0 && m.stationAchseMeter <= messspur[i - 1].stationAchseMeter))
      throw new Error('Die Brückenmessspur enthält einen ungültigen oder ungeordneten Punkt.');
    return { xz: m.spielXZ, station: inSpiel(m.stationAchseMeter), teil: 'Messspur' };
  });
  const M = mitte.length - 1;
  const westAnschluss = ueberleitung(a, mitte[0], a.richtung, einheit(mitte[0].xz, mitte[1].xz), 'Westanschluss');
  const ostAnschluss = ueberleitung(mitte[M], b, einheit(mitte[M - 1].xz, mitte[M].xz), b.richtung, 'Ostanschluss');
  const ufer = (p: Basis): Wegpunkt => ({ xz: p.xz, station: p.station, teil: 'Uferweg' });
  return { westAnschluss, ostAnschluss, mitte, punkte: [
    ...westWeg.filter(p => p.station < a.station).map(ufer), ...westAnschluss.slice(0, -1), ...mitte,
    ...ostAnschluss.slice(1), ...ostWeg.filter(p => p.station > b.station).map(ufer),
  ] };
}

export function spurhoehen(messspur: readonly Laserlot[], west: Fuge, ost: Fuge) {
  if (!(west.weg.s < west.deck.s && west.deck.s < ost.deck.s && ost.deck.s < ost.weg.s)
    || [west.weg, west.deck, ost.deck, ost.weg].some(p => !Number.isFinite(p.hoehe)))
    throw new Error('Die Messpaare begrenzen keine geordnete Deckfläche.');
  return messspur.map(p => {
    const s = p.stationAchseMeter;
    const fuge = s > west.weg.s && s < west.deck.s ? west : s > ost.deck.s && s < ost.weg.s ? ost : null;
    const hoehe = fuge
      ? fuge.weg.hoehe + (s - fuge.weg.s) * (fuge.deck.hoehe - fuge.weg.hoehe) / (fuge.deck.s - fuge.weg.s)
      : s >= west.deck.s && s <= ost.deck.s ? p.laserDeckkandidatNHN : p.laserBodenNHN;
    if (hoehe === null || !Number.isFinite(hoehe)) throw new Error(`Keine gemessene Tritthöhe an Station ${s}.`);
    return hoehe;
  });
}

/** Bewahrt jeden Stützpunkt, damit kurze Kanten und Fugen nicht übersprungen werden. */
export function unterteile(punkte: readonly Wegpunkt[], maxSchritt = .12) {
  if (!(maxSchritt > 0) || !Number.isFinite(maxSchritt) || punkte.length < 2)
    throw new Error('Schrittweite oder Weg ungültig.');
  const aus = [punkte[0]];
  for (let i = 1; i < punkte.length; i++) {
    const a = punkte[i - 1], b = punkte[i], d = distanz(a.xz, b.xz);
    if (!Number.isFinite(d)) throw new Error('Nicht endliche Weglänge.');
    if (d === 0) continue;
    const n = Math.ceil(d / maxSchritt);
    for (let j = 1; j <= n; j++) aus.push(j === n ? b : {
      xz: mische(a.xz, b.xz, j / n), station: a.station + (b.station - a.station) * j / n, teil: b.teil,
    });
  }
  if (aus.length < 2) throw new Error('Weg hat keinen horizontalen Fortschritt.');
  return aus;
}

type Weltabfrage = { hoehe: (p: Punkt) => number; schiebeRaus: (p: Punkt) => Punkt };

export function pruefeSchritte(punkte: readonly Wegpunkt[], welt: Weltabfrage) {
  // 1,4 m Bodentastung und 40 Grad Gehgrenze wie in RegionsSzene. Schrittweite maximal 0,12 m.
  const tastweite = 1.4, grenze = Math.tan(40 * Math.PI / 180);
  const spur = unterteile(punkte);
  let maxAnstieg = 0, maxSchub = 0, maxStufe = 0, meter = 0, blockiert = 0, steil = 0;
  let ersterFehler: { station: number; grund: string; xz: Punkt } | null = null;
  const fehler = (p: Wegpunkt, grund: string) => ({ station: rund(p.station), grund, xz: p.xz });
  for (let i = 0; i < spur.length; i++) {
    const p = spur[i], h = welt.hoehe(p.xz), schub = distanz(p.xz, welt.schiebeRaus(p.xz));
    if (!Number.isFinite(h) || !Number.isFinite(schub)) throw new Error('Fehlende Tritthöhe oder Kollisionsantwort.');
    if (schub > .002) { blockiert++; ersterFehler ??= fehler(p, 'Kollisionsschub'); }
    maxSchub = Math.max(maxSchub, schub);
    const v = spur[i + 1];
    if (!v) continue;
    const hv = welt.hoehe(v.xz), vor = welt.hoehe(addiere(p.xz, einheit(p.xz, v.xz), tastweite));
    if (!Number.isFinite(hv) || !Number.isFinite(vor)) throw new Error('Fehlende Tritthöhe beim nächsten Schritt.');
    const anstieg = (vor - h) / tastweite;
    if (anstieg > grenze) { steil++; ersterFehler ??= fehler(p, 'Gehgrenze überschritten'); }
    maxAnstieg = Math.max(maxAnstieg, anstieg);
    maxStufe = Math.max(maxStufe, Math.abs(hv - h));
    meter += distanz(p.xz, v.xz);
  }
  return { bestanden: ersterFehler === null, pruefpunkte: spur.length, meter: rund(meter),
    maxAnstiegMeterJeMeter: rund(maxAnstieg), maxStufeMeterJeSchritt: rund(maxStufe),
    maxKollisionsschubMeter: rund(maxSchub), blockiert, steil, ersterFehler };
}
