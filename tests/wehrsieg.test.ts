/** D1515–D1519 · Vom Stellen des großen Flussvaters bis zur Rückkehr nach einer Rast. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Auftrag } from '../src/data/schema.js';
import { neuerKampfabschluss } from '../src/kampf/kampfabschluss.js';
import { kampfEntschieden } from '../src/kampf/freieaktionen.js';
import { kampfbericht } from '../src/kampf/kampfende.js';
import { ausStand, merke, mitVorrat } from '../src/kampf/lebensvorrat.js';
import { holeAb, lage, nimmAn } from '../src/spiel/auftraege.js';
import { auftragstatenAus, tatenAus } from '../src/spiel/auftragstaten.js';
import { bossteile } from '../src/spiel/dauersude.js';
import { regentAbgeschlossen, regentenfortschritt } from '../src/spiel/heilung.js';
import { fuelleMarke, markenFassung } from '../src/spiel/marke.js';
import { neueRastschreibung } from '../src/spiel/rastschreibung.js';
import { ladePlatz, schreibePlatz, type Ablage } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { inReichweite, wehrhinweis, wehrsieg } from '../src/spiel/wehrsieg.js';
import { gleiterFrei } from '../src/spieler/gleiten.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { anfangsstand, FLUTPEGEL, zieheFlutpegel } from '../src/world/flutpegel.js';
import { entpackeWelt } from '../src/world/osm.js';
import { bauchhoehe, TIEFGANG, wehrlager, WELSGROESSE } from '../src/world/wehrlager.js';
import { REGENT_WASSER } from '../src/spiel/regentenkampf.js';
import { SCHWIMMEN_AB } from '../src/spieler/tempo.js';
import { blickAuf, SCHRITT } from '../src/kampf/echtzeit.js';
import { DATEN, spieleWehrsieg } from '../tools/kampfprobe.js';
import { ladeRegent } from '../tools/regentsim.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1&kampfprobe=1'), configurable: true });
const { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { szenenKoerper } = await import('../src/world/bauwerke.js');
const { treibholz, treibholzSperren } = await import('../src/world/treibholz.js');
const lies = (pfad: string) => JSON.parse(readFileSync(pfad, 'utf8'));
const welt = entpackeWelt(lies('public/world/oental.json').welt);
const region = lies('content/regions/oental.json');
const { regent, daten } = ladeRegent('flussvater');
const [stau, kern, danach] = ['was-im-stau-liegt', 'der-kern-im-stau', 'was-danach-waechst']
  .map(id => Auftrag.parse(lies('content/auftraege/' + id + '.json')));
const standVon = (a: Auftrag, s: Spielstand) => lage(a, s.auftraege, auftragstatenAus(region.id, s));

/** Echte Paar-Schreibung und Lader mit einer vom Spielplatz getrennten Ablage. */
function speicher() {
  const faecher = new Map<string, unknown>();
  const ablage: Ablage = {
    lies: async k => structuredClone(faecher.get(k)),
    schreibe: async (k, v) => { faecher.set(k, structuredClone(v)); },
    schluessel: async () => [...faecher.keys()],
    sicherePaar: async (aktuell, rast, huelle, raste) => {
      faecher.set(aktuell, structuredClone(huelle));
      if (raste || !faecher.has(rast)) faecher.set(rast, structuredClone(huelle));
    },
  };
  const sichere = neueRastschreibung(async (s, opt) => {
    const ergebnis = await schreibePlatz(ablage, 1, s, opt);
    assert.deepEqual(ergebnis, { ok: true });
    return ergebnis.ok;
  });
  const lade = async () => {
    const l = await ladePlatz(ablage, 1, ergaenzeStand);
    assert(l.art === 'geladen' && l.fassung === 'aktuell');
    return l.stand;
  };
  return { sichere, lade };
}

for (const flut of [false, true]) test('Stellen und siegen ' + (flut ? 'mit' : 'ohne') + ' Flut', async t => {
  t.after(() => FLUTPEGEL.fill(0));
  const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen, true, flut);
  const becken = feld.staubecken!, { auslauf } = becken.plan;
  assert.equal(!!auslauf, flut);
  const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
  const [sued, west, nord, ost] = welt.bbox;
  const rx = ((regent.ort[1] - west) / (ost - west) - .5) * feld.breiteMeter;
  const rz = ((nord - regent.ort[0]) / (nord - sued) - .5) * feld.tiefeMeter;
  // Wie RegionsSzene.regentengegner. Die Kiesbank liegt rechts der Rinne.
  const lager = wehrlager(boden, rx, rz, 6, becken.einlass, WELSGROESSE);
  const achse = lager.drehung, sn = Math.sin(achse), cs = Math.cos(achse);
  const x = lager.x - sn * daten.gross!.vor, z = lager.z - cs * daten.gross!.vor;
  const a = x - cs * DATEN.start, b = z + sn * DATEN.start, blick = blickAuf(a, b, x, z);
  const tief = feld.wasserTiefe(x, z), bauch = bauchhoehe(boden(x, z), tief, TIEFGANG.gross);
  const ort = [lager.x, bauch, lager.z] as const;
  const rand = { x: lager.x, z: lager.z - 18 };
  assert(!inReichweite(rand, [rx, rz], null, 18), 'Am Rand würde der Kartenpunkt die Aktion ablehnen');
  assert(inReichweite(rand, [rx, rz], ort, 18));
  assert(!inReichweite({ ...rand, z: rand.z - .01 }, [rx, rz], ort, 18));
  assert(inReichweite({ x: a, z: b }, [rx, rz], ort, 18));
  assert(Math.abs(bauch + TIEFGANG.gross.auflage - becken.spiegel - TIEFGANG.gross.schwimmt) < .1);
  const { sichere, lade } = speicher();
  let stand: Spielstand = { ...LEERER_STAND, position: [a, b], auftraege: { [stau.vorher!]: 'abgeholt', [kern.vorher!]: 'abgeholt' } };
  for (const auftrag of [stau, kern]) {
    assert.equal(standVon(auftrag, stand), 'offen');
    stand = { ...stand, ...nimmAn(stand, auftrag.id) };
    assert.equal(standVon(auftrag, stand), 'angenommen');
  }
  await sichere(stand, { rast: true });
  assert(regentenAktionen(regent, stand, false).includes('stellen'));
  const abschluss = neuerKampfabschluss(), pegel = anfangsstand(regentAbgeschlossen(regent.id, stand));
  if (flut) FLUTPEGEL[0] = becken.spiegel;
  let schritte = 0, tiefste = 0;
  const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, undefined, false, szenenKoerper(feld.hoehe));
  if (flut) kollision.ergaenze(treibholzSperren(feld, treibholz(feld)));
  const kampf = spieleWehrsieg({
    schiebe: (x, z) => kollision.schiebeRaus(x, z),
    ort: { x, z, achse }, figur: { x: a, z: b, blick },
    imWasser: (x, z) => feld.wasserTiefe(x, z) > REGENT_WASSER,
    hoehen: w => {
      const p = w.spielerin;
      p.y = boden(p.x, p.z);
      w.gegner[0].y = bauch;
      const tiefe = feld.wasserTiefe(p.x, p.z);
      tiefste = Math.max(tiefste, tiefe);
      schritte++;
      return tiefe;
    },
  });
  const { spielerin, gegner } = kampf.welt;
  assert(tiefste < SCHWIMMEN_AB, 'Kein Kampf im Schwimmen');
  assert.equal(kampf.lauf.phase, regent.phasen.length - 1);
  assert.equal(gegner[0].phase, 'gefallen');
  assert(spielerin.leben > 0);
  t.diagnostic(`Start ${a.toFixed(2)}/${b.toFixed(2)}/${Math.round(blick * 180 / Math.PI)}°, Sieg in ${(schritte * SCHRITT).toFixed(2)} s, bis ${tiefste.toFixed(2)} m Wassertiefe`);
  assert(kampfEntschieden(kampf.welt));
  const bericht = kampfbericht(kampf.welt, ['kapsel']);
  const meldung = { art: 'regulaer', sieg: spielerin.phase !== 'gefallen', bericht } as const;
  assert.equal(wehrsieg(regent, stand, { art: 'rueckzug' }), null);
  assert.equal(wehrsieg(regent, stand, { ...meldung, sieg: false }), null);
  assert.equal(wehrsieg(regent, stand, { ...meldung, bericht: { ...bericht, gegner: [] } }), null);
  assert(abschluss.uebernimm(meldung)?.sieg);
  assert.equal(abschluss.uebernimm(meldung), undefined);
  const sieg = wehrsieg(regent, stand, meldung);
  assert(sieg);
  const leben = merke({ zuletzt: null }, spielerin);
  stand = mitVorrat({ ...stand, ...sieg, position: [spielerin.x, spielerin.z] }, leben);
  await sichere(stand);
  const offen = regentAbgeschlossen(regent.id, stand);
  assert(offen);
  assert.equal(FLUTPEGEL[1], 0);
  if (auslauf) {
    const weite = becken.plan.wehr!.weite;
    for (let i = 0, vorher = 0; zieheFlutpegel(pegel, .1, offen, auslauf, weite); i++, vorher = FLUTPEGEL[1]) {
      assert(FLUTPEGEL[1] >= vorher && i < 9000);
      if (pegel.uhr < auslauf.felder[1].strahl!) assert.equal(FLUTPEGEL[1], 0);
    }
    assert(Math.abs(becken.spiegel - FLUTPEGEL[1] - 43.6) < 1e-5);
    assert(Math.abs(tief - feld.wasserTiefe(x, z) - auslauf.tiefe) < .01);
    assert(feld.wasserTiefe(x, z) > 1, 'Der Bach bleibt wasserführend');
  } else {
    assert.equal(feld.wasserTiefe(x, z), tief);
  }
  stand = await lade();
  assert.equal(ausStand(stand.leben), leben);
  assert.deepEqual(stand.position, [spielerin.x, spielerin.z]);
  assert.deepEqual(stand.besiegt, ['regent:flussvater']);
  assert.deepEqual(stand.regenten, [regent.id]);
  assert.deepEqual(stand.geheilt, []);
  assert(!stand.talwandel);
  assert(!regentenAktionen(regent, stand, false).includes('stellen'));
  assert.equal(wehrsieg(regent, stand, meldung), null);
  if (auslauf) {
    const gefallen = FLUTPEGEL[1];
    FLUTPEGEL[1] = 0;
    const geladen = anfangsstand(regentAbgeschlossen(regent.id, stand));
    zieheFlutpegel(geladen, 0, true, auslauf, becken.plan.wehr!.weite);
    assert.equal(FLUTPEGEL[1], gefallen, 'Beim Laden keinen zweiten Auslauf beginnen');
  }
  assert(gleiterFrei(tatenAus(region.id, stand).regenten));
  assert.equal(markenFassung(stand), markenFassung(LEERER_STAND) + 2);
  assert.deepEqual(bossteile(stand), [{ von: regent.id, teil: 'mark' }]);
  assert.deepEqual(stand.beutel, LEERER_STAND.beutel);
  assert.equal(standVon(danach, stand), 'gesperrt');
  const hinweis = wehrhinweis(stand, [stau, kern], auftragstatenAus(region.id, stand), flut);
  for (const auftrag of [stau, kern]) {
    assert(hinweis.includes(auftrag.titel + ' (Lohn abholbereit)'));
    assert.equal(standVon(auftrag, stand), 'erfuellt');
    stand = { ...stand, ...holeAb(stand, auftrag) };
    assert.equal(holeAb(stand, auftrag), null);
  }
  assert.equal(standVon(danach, stand), 'offen');
  await sichere(stand, { rast: true, schliesstTalwandelAb: true, erholung: { team: stand.team, marke: fuelleMarke(stand), leben: 1 } });
  stand = await lade();
  assert(stand.talwandel);
  assert.equal(stand.marke.ladung, markenFassung(stand));
  assert.deepEqual(stand.beutel, { ...LEERER_STAND.beutel, ...stau.belohnung, ...kern.belohnung });
  assert.equal(holeAb(stand, stau), null);
  assert.equal(holeAb(stand, kern), null);
  assert.equal(regentenfortschritt(regent, stand, 'umschreiben'), null);
});
