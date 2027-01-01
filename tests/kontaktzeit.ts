/** D1241 · Drei Gegenproben am selben Hieb. Der Angreifer wird nie neu
 * ausgerichtet. Nullpunkt ist das echte Schadenereignis, auch beim Nachhieb. */
import assert from 'node:assert/strict';
import { Line3, Vector3, type AnimationClip } from 'three';
import { SCHRITT, SPIELERIN, STOSS_DAUER, TREFFERSTOPP, WAFFEN, type Treffer } from '../src/kampf/echtzeit.js';
import { standfolge, type Zielbild } from './schneidenziel.js';
import { vergleiche, type Spur } from './schneidenspur.js';

type Bild = {
  takt: number; phase: string; zeit: number; vorlauf: number; fenster: number;
  ereignis?: Treffer; clip: string; clipbild: number; angreifer: string; reichweite: number;
  weltlinien: Line3[]; x: number; z: number; radius: number; spalt: number;
  becken: number; fuss: number; hand: number; schneide: number;
};
type Abstand = (a: Vector3, b: Vector3, x: number, z: number, unten: number, oben: number) => number;
type Koerper = { clip: string; sek: number; haut: Spur['haut'] };
const ms = SCHRITT * 1000;

// Beide Endbilder frei. Im mitbewegten Kapselraum ist die maximale
// Endpunktverschiebung eine obere Schranke für die Änderung des kleinsten
// Abstands. Bei Erreichen der Rechengrenze keine Berührung behaupten.
function kapseldurchgang(alt: Line3[], neu: Line3[], a: Zielbild, b: Zielbild, abstand: Abstand) {
  const { radius: r, hoehe } = SPIELERIN;
  const ort = (s: Zielbild) => new Vector3(s.x, s.y, s.z);
  const u = ort(a), v = ort(b);
  let offen = false;
  for (let i = 0; i < neu.length; i++) {
    const p = alt[i].start.clone().sub(u), q = alt[i].end.clone().sub(u);
    const x = neu[i].start.clone().sub(v), y = neu[i].end.clone().sub(v);
    const weg = Math.max(p.distanceTo(x), q.distanceTo(y));
    const pruefe = (von: number, bis: number): number | null => {
      const t = (von + bis) / 2;
      const d = abstand(p.clone().lerp(x, t), q.clone().lerp(y, t), 0, 0, r, hoehe - r) - r;
      if (d <= 0) return t;
      if (d > weg * (bis - von) / 2) return null;
      if (bis - von <= 1 / 4096) { offen = true; return null; }
      return pruefe(von, t) ?? pruefe(t, bis);
    };
    const t = pruefe(0, 1);
    if (t !== null) return { probe: t, stueck: i };
  }
  return offen ? { probe: null, stueck: null } : null;
}

export function pruefeKapseldurchgang(abstand: Abstand) {
  const s = { x: 0, y: 0, z: 0, phase: 'bereit', blick: 0 };
  const strecke = (x: number) => [new Line3(new Vector3(x, .8, -.1), new Vector3(x, .8, .1))];
  assert.equal(kapseldurchgang(strecke(-1), strecke(1), s, s, abstand)?.probe, .5);
  assert.equal(kapseldurchgang(strecke(-1), strecke(1), s, { ...s, x: 2 }, abstand), null);
}

export async function untersuche(bilder: Bild[], ziele: Zielbild[], clips: AnimationClip[], abstand: Abstand) {
  const treffer = bilder.find(b => b.ereignis);
  assert.ok(treffer && treffer.ereignis!.schaden > 0);
  const ziel = (b: Bild) => ziele[b.takt - 1];
  const i = bilder.indexOf(treffer), vorher = bilder[i - 1];
  assert.ok(i > 0 && vorher.phase === 'vorlauf' && ziel(vorher).phase === 'bereit');
  assert.equal(ziel(treffer).phase, 'zucken');
  assert.ok(ziel(treffer).von);
  const aktiv = bilder.filter(b => b.phase === 'aktiv');
  assert.equal(aktiv[0], treffer);
  const stopp = aktiv.filter(b => b.zeit === treffer.zeit).length - 1;
  assert.equal(stopp, Math.ceil(TREFFERSTOPP / SCHRITT));
  const ursprung = ziel(vorher);
  const weg = (s: Zielbild) => Math.hypot(s.x - ursprung.x, s.z - ursprung.z);
  const versatz = bilder.slice(i).find(b => weg(ziel(b)) > 1e-9);
  assert.ok(versatz && versatz.takt === treffer.takt + stopp + 1);
  assert.ok(bilder.every((b, n) => b.takt === bilder[0].takt + n));
  assert.ok(Math.abs(treffer.zeit - (treffer.clip === 'Gegner_Hieb_B' ? 0 : .005)) < 1e-9);
  assert.ok(Math.abs(weg(ziel(versatz)) - .30 * SCHRITT / STOSS_DAUER) < 1e-9);
  const relativ = (b: Bild) => (b.takt - treffer.takt) * ms;
  // Kontinuierliche Regelzeit ab Aktivbeginn. Der Stopp hat Bilddauer,
  // aber keine Regeldauer. Bei A ist der Übertrag aus dem Vorlauf positiv.
  const regel = (b: Bild) => 1000 * (b.phase === 'vorlauf' ? b.zeit - b.vorlauf
    : b.phase === 'aktiv' ? b.zeit : b.fenster + b.zeit);
  const zeit = (b: Bild, t = 1) => {
    const a = bilder[b.takt - bilder[0].takt - 1] ?? b;
    const seitRegelMs = relativ(b) - (1 - t) * ms;
    const abAktivMs = regel(a) + t * (regel(b) - regel(a));
    return { seitRegelMs, seitStoppendeMs: seitRegelMs - stopp * ms,
      seitOrtsversatzMs: seitRegelMs - relativ(versatz), abAktivMs, abHiebRegelMs: abAktivMs + b.vorlauf * 1000,
      abErstemHiebbildMs: seitRegelMs - relativ(bilder[0]), imFenster: abAktivMs >= 0 && abAktivMs < b.fenster * 1000,
      takt: b.takt - 1 + t, clipbild: a.clipbild + t * (b.clipbild - a.clipbild) };
  };
  const protokoll = [];
  for (const art of ['fixiert', 'ungetroffen', 'regulaer'] as const) {
    // Bis T−1 exakt dieselbe Vorgeschichte, einschließlich früherer Treffer
    // und ihres Rückstoßes. Erst ab T fehlt nur dieser eine neue Einschlag.
    const pose = await standfolge(clips);
    for (let n = 0; n < bilder[0].takt - 1; n++) pose(ziele[n]);
    let fix: Koerper | undefined;
    let letztesZiel: Zielbild | undefined;
    let vor: Spur | undefined, vorherGetroffen = false;
    const raster = [], durchgaenge = [], nurDazwischen = [], kapseln = [], kapselDazwischen = [];
    let amTreffer = false, letzterSpalt = 0;
    for (const b of bilder) {
      const nach: boolean = b.takt >= treffer.takt;
      const s = nach && art !== 'regulaer' ? ursprung : ziel(b);
      const stand = () => {
        const { clip, sek, haut } = pose(s);
        return { clip, sek, haut: haut() };
      };
      const koerper: Koerper | undefined = nach && art === 'fixiert' ? fix : stand();
      assert.ok(koerper);
      if (b === vorher) {
        assert.equal(koerper.clip, WAFFEN.klinge.haltung);
        fix = koerper;
      }
      if (b === treffer) {
        assert.ok(fix);
        assert.equal(koerper.clip, art === 'regulaer' ? 'HitRecieve' : WAFFEN.klinge.haltung);
        if (art === 'fixiert') assert.equal(koerper, fix);
        if (art === 'ungetroffen') assert.notEqual(koerper.sek, fix.sek);
      }
      const jetzt = { kante: b.weltlinien, haut: koerper.haut };
      const { raster: punkt, bahn } = vergleiche(vor, jetzt);
      const kopf = { zielclip: koerper.clip, zielSek: koerper.sek, phase: s.phase, versatzM: weg(s) };
      if (punkt) raster.push({ ...zeit(b), ...kopf, ...punkt });
      if (bahn) {
        // Eine Verbindung zur ersten Reaktionspose beweist keinen Kontakt
        // vor der Reaktion. Diese Grenze nur als eigenes Intervall melden.
        const wechselInReaktion = b === treffer && art === 'regulaer';
        const fund = { ...zeit(b, bahn.ab), ...bahn, vonTakt: b.takt - 1, bisTakt: b.takt,
          punktBeiMs: zeit(b, bahn.probe).seitRegelMs, wechselInReaktion };
        durchgaenge.push(fund);
        if (!vorherGetroffen && !punkt) nurDazwischen.push(fund);
      }
      const r = SPIELERIN.radius;
      const spalt = Math.min(...b.weltlinien.map(l =>
        abstand(l.start, l.end, s.x, s.z, s.y + r, s.y + SPIELERIN.hoehe - r) - r));
      if (art === 'regulaer') assert.ok(Math.abs(spalt - b.spalt) < 1e-9);
      if (vor && letztesZiel && spalt > 0 && letzterSpalt > 0) {
        const fund = kapseldurchgang(vor.kante, jetzt.kante, letztesZiel, s, abstand);
        if (fund) kapselDazwischen.push({ vonTakt: b.takt - 1, bisTakt: b.takt,
          nachweis: fund.probe === null ? null : zeit(b, fund.probe), stueck: fund.stueck });
      }
      letztesZiel = s; letzterSpalt = spalt;
      const rumpf = Math.hypot(s.x - b.x, s.z - b.z) - r - b.radius;
      kapseln.push({ ...zeit(b), ...kopf, spaltM: spalt, schneideTiefM: Math.max(0, -spalt),
        koerperTiefM: Math.max(0, -rumpf) });
      if (b === treffer) amTreffer = !!punkt;
      vor = jetzt;
      vorherGetroffen = !!punkt;
    }
    assert.ok(fix);
    const erst = raster[0], durch = durchgaenge.find(d => !d.wechselInReaktion);
    const erster = !durch || (erst && erst.seitRegelMs <= durch.seitRegelMs) ? erst : durch;
    protokoll.push({ art, vorpose: { takt: vorher.takt, clip: fix.clip, sek: fix.sek },
      amTreffer, bereitsImErstenBild: erst?.takt === bilder[0].takt,
      erster: erster ?? null, erstesRaster: erst ?? null,
      erstesAktivRaster: raster.find(k => k.imFenster) ?? null,
      imVorlauf: raster.filter(k => k.seitRegelMs < 0).length,
      wechselInReaktion: durchgaenge.find(d => d.wechselInReaktion) ?? null,
      nurDazwischen, kapselDazwischen, kapselAmTreffer: kapseln[i],
      ersteKapselRaster: kapseln.find(k => k.spaltM <= 0) ?? null,
      tiefsteSchneide: kapseln.reduce((a, b) => a.spaltM <= b.spaltM ? a : b),
      koerperTiefMaxM: Math.max(...kapseln.map(k => k.koerperTiefM)) });
  }
  assert.deepEqual(protokoll[0].vorpose, protokoll[1].vorpose);
  assert.deepEqual(protokoll[1].vorpose, protokoll[2].vorpose);
  const vor = protokoll.slice(0, 2);
  // Kein früher Dauerkontakt als Nachweis eines passend getakteten Hiebs.
  const vorReaktionImTreffertakt = vor.every(p => p.amTreffer && p.erster &&
    p.erster.seitRegelMs > -ms && p.erster.imFenster && p.kapselAmTreffer.koerperTiefM === 0);
  const ersterRegulaer = protokoll[2].erster;
  const bezug = !ersterRegulaer ? 'kein Nachweis' : ersterRegulaer.seitRegelMs < 0 ? 'vor Reaktion'
    : ersterRegulaer.seitRegelMs === 0 ? 'Reaktionsbild'
    : ersterRegulaer.seitStoppendeMs <= 0 ? 'im Stopp'
    : ersterRegulaer.seitOrtsversatzMs < 0 ? 'im ersten Rückstoßtakt' : 'ab erstem Ortsversatz';
  const lage = (b: Bild) => ({ bild: b.clipbild, beckenM: b.becken, fussLinksM: b.fuss, handM: b.hand,
    schneideM: b.schneide, gruppenwegM: Math.hypot(b.x - bilder[0].x, b.z - bilder[0].z) });
  console.log(JSON.stringify({ kontaktzeit: treffer.angreifer, hieb: treffer.clip, reichweiteM: treffer.reichweite,
    regel: zeit(treffer), stoppSollMs: TREFFERSTOPP * 1000, stoppTakte: stopp, stoppBisMs: stopp * ms,
    ersterVersatzMs: relativ(versatz), fensterMs: treffer.fenster * 1000, letztesAktivbildMs: relativ(aktiv.at(-1)!),
    vorReaktionImTreffertakt, regulaererErstkontakt: bezug, laufzeitVor: { beginn: lage(bilder[0]), vorher: lage(vorher), treffer: lage(treffer),
      amWeitesten: lage(aktiv.reduce((a, b) => a.schneide >= b.schneide ? a : b)) }, protokoll },
  (_, v) => typeof v === 'number' ? Number(v.toFixed(7)) : v));
}
