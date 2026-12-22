import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=oental&weltlook=1&wehrwasser=1'), configurable: true,
});
const { Fragment, Region } = await import('../src/data/schema.js');
const { neuerTauchgang, tauchgangSchritt, tauchlot, tauchschrittGrenze, tauchstartSchritt } = await import('../src/spieler/tauchen.js');
const { baueAbsetzbecken, waehleBeckenstufen } = await import('../src/world/absetzbecken.js');
const { zerlegeBaender, baueWasserKachel, baueWegKachel, baueFallKachel } = await import('../src/world/baender.js');
const { lageDerKlause } = await import('../src/world/biberklause.js');
const { HOFBAU_AN, MILBINGERMASSE_AN } = await import('../src/world/echt.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { abflussRelief } = await import('../src/world/hausabfluss.js');
const { hofbauLagen, mitHofterrassen } = await import('../src/world/hofbau.js');
const { aufsatzboden, baueHoehenfeld, baueKachelraster, KACHEL } = await import('../src/world/lod.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { trittflaeche } = await import('../src/world/trittflaeche.js');
const { baueWehrwasser } = await import('../src/world/wehrwasser.js');

const lies = (pfad: string) => JSON.parse(readFileSync(new URL('../' + pfad, import.meta.url), 'utf8'));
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
ok(wehr);
const ZIEL = [-185.761052, -741.433756] as const;
const TROCKEN = [-195, -735] as const;
const SCHWIMMEN_AB = 1.35;
const SCHWIMM_TIEFGANG = 1.15;
const quellen = kacheln.filter(k => Math.abs(k.mitte[0] - ZIEL[0]) <= 64 && Math.abs(k.mitte[1] - ZIEL[1]) <= 64)
  .map(k => ({ id: `${k.ix}:${k.iz}`, wasser: baueWasserKachel(feld, satz, k, 0),
    fall: baueFallKachel(feld, satz, k, 0), weg: baueWegKachel(feld, satz, k, 0, true) }));
const baender = new Map(quellen.map(q => [q.id, q.wasser]));
const faelle = new Map(quellen.map(q => [q.id, q.fall]));
const boden = trittflaeche(feld);
const abmelden = boden.anmelden(quellen.flatMap(q => q.weg ? [q.weg] : []));
const sohle = boden.hoehe(...ZIEL);

after(() => {
  wehr.zeige(undefined);
  abmelden();
  quellen.forEach(({ wasser, fall, weg }) => { wasser?.dispose(); fall?.dispose(); weg?.dispose(); });
});

type Quelle = ReturnType<typeof wehr.messe>;
function tauchlotAus(quelle: Quelle, fuss = sohle) {
  if (quelle === undefined) return undefined;
  return quelle.pegelY === undefined ? null
    : tauchlot(fuss, quelle.pegelY, quelle.watTiefe, SCHWIMMEN_AB, SCHWIMM_TIEFGANG);
}

test('Der ersten bestätigten Schwimmhöhe am gespeicherten X/Z geht keine abgebrochene Wiederaufnahme voraus', () => {
  wehr.zeige(undefined);
  const ankunft = tauchstartSchritt(false, sohle, tauchlotAus(wehr.messe(...ZIEL, sohle)));
  deepStrictEqual(ankunft, { stehtAn: true, y: sohle });
  ok(feld.wasserTiefe(...ZIEL) < SCHWIMMEN_AB);

  wehr.zeige(baender, faelle);
  const gemessen = tauchlotAus(wehr.messe(...ZIEL, sohle));
  ok(gemessen && gemessen.schwimmY > sohle + 0.2);
  deepStrictEqual(tauchstartSchritt(false, ankunft.y, gemessen), { stehtAn: false, y: gemessen.schwimmY });
  const start = neuerTauchgang({ liter: 42, fuellung: 2 });
  const oben = tauchgangSchritt(start, gemessen.schwimmY, 0.1, gemessen, true);
  deepStrictEqual(oben, { gang: start, y: gemessen.schwimmY });

  deepStrictEqual(tauchstartSchritt(true, sohle, undefined), { stehtAn: false, y: sohle });
  deepStrictEqual(tauchstartSchritt(true, sohle, gemessen), { stehtAn: false, y: sohle });

  const amTrockenen = boden.hoehe(...TROCKEN);
  deepStrictEqual(wehr.messe(...TROCKEN, amTrockenen), { tiefe: 0, watTiefe: 0 });
  deepStrictEqual(tauchstartSchritt(false, amTrockenen, null), { stehtAn: false, y: amTrockenen });
});

test('Eine ausstehende echte Quellkachel verwirft den Tauchgang und die Luftrechnung beim Weiterlaufen nicht', () => {
  wehr.zeige(baender, faelle);
  const gemessen = tauchlotAus(wehr.messe(...ZIEL, sohle));
  ok(gemessen);
  const start = neuerTauchgang({ liter: 42, fuellung: 2 });
  const frei = tauchgangSchritt(start, gemessen.schwimmY, 0.1, gemessen, false);
  const ab = tauchgangSchritt(frei.gang, frei.y, 0.1, gemessen, true);
  equal(ab.gang.modus, 'taucht');
  ok(ab.gang.luft.liter < start.luft.liter);

  const id = `${Math.floor((ZIEL[0] + feld.breiteMeter / 2) / KACHEL)}:${Math.floor((ZIEL[1] + feld.tiefeMeter / 2) / KACHEL)}`;
  const ohneQuellkachel = new Map(baender);
  ok(ohneQuellkachel.delete(id));
  wehr.zeige(ohneQuellkachel, faelle);
  const offen = tauchlotAus(wehr.messe(...ZIEL, sohle));
  equal(offen, undefined);
  const wartend = tauchgangSchritt(ab.gang, ab.y, 0.1, offen, false);
  deepStrictEqual(wartend, ab);
  deepStrictEqual(tauchgangSchritt(frei.gang, frei.y, 0.1, offen, true), frei);

  wehr.zeige(baender, faelle);
  const danach = tauchlotAus(wehr.messe(...ZIEL, sohle));
  deepStrictEqual(danach, gemessen);
  const auf = tauchgangSchritt(wartend.gang, wartend.y, 0.1, danach, false);
  ok(auf.y > wartend.y && auf.gang.luft.liter < wartend.gang.luft.liter);
  const ufer = tauchgangSchritt(ab.gang, ab.y, 0.1, null, false);
  equal(ufer.gang.modus, 'oberflaeche');
  deepStrictEqual(ufer.gang.luft, ab.gang.luft);
});

test('Eine offene Nachbarkachel stoppt am echten Teich den Querschritt ohne erzwungenen Aufstieg', () => {
  const von = [-179.961052, -757.833756] as const;
  const nach = [-180.161052, -757.833756] as const;
  const fussVon = boden.hoehe(...von), fussNach = boden.hoehe(...nach);
  wehr.zeige(baender, faelle);
  const anfang = tauchlotAus(wehr.messe(...von, fussVon), fussVon);
  const ziel = tauchlotAus(wehr.messe(...nach, fussNach), fussNach);
  ok(anfang && ziel);
  const bereit = tauchgangSchritt(neuerTauchgang(), anfang.schwimmY, .1, anfang, false);
  const ab = tauchgangSchritt(bereit.gang, bereit.y, .1, anfang, true);
  equal(tauchschrittGrenze(ziel, ab.y), null);

  const ohneQuellkachel = new Map(baender);
  ok(ohneQuellkachel.delete('27:19'));
  wehr.zeige(ohneQuellkachel, faelle);
  deepStrictEqual(tauchlotAus(wehr.messe(...von, fussVon), fussVon), anfang);
  const anDerGrenze = tauchlotAus(wehr.messe(...nach, fussNach), fussNach);
  const grenze = tauchschrittGrenze(anDerGrenze, ab.y);
  const weiter = tauchgangSchritt(ab.gang, ab.y, .1, anfang, grenze !== 'ufer');
  equal(grenze, 'unbekannt');
  equal(tauchschrittGrenze(null, ab.y), 'ufer');
  equal(weiter.gang.modus, 'taucht');
  ok(weiter.gang.luft.liter < ab.gang.luft.liter);
});

test('Die bestätigte Rastabsenkung am Absetzbecken beendet den Tauchgang mit dem neuen realen Lot', () => {
  const tafel = Fragment.parse(lies('content/fragmente/absetzbecken.json'));
  const [lat, lon] = tafel.ort;
  const [sued, west, nord, ost] = welt.bbox;
  const x = ((lon - west) / (ost - west) - 0.5) * feld.breiteMeter;
  const z = ((nord - lat) / (nord - sued) - 0.5) * feld.tiefeMeter;
  const becken = baueAbsetzbecken(feld, welt, [x, z]);
  ok(becken.status === 'ok');
  const vorher = waehleBeckenstufen(becken, 'fern', false, false).wasser;
  const danach = waehleBeckenstufen(becken, 'fern', true, true).wasser;
  const fuss = trittflaeche(becken.vorher.feld).hoehe(x, z);
  const pegelVorher = vorher.spiegelAn(x, z), pegelDanach = danach.spiegelAn(x, z);
  ok(pegelVorher !== undefined && pegelDanach !== undefined && pegelVorher > pegelDanach);
  const vorherLot = tauchlot(fuss, pegelVorher, vorher.feld.wasserTiefe(x, z), SCHWIMMEN_AB, SCHWIMM_TIEFGANG);
  ok(vorherLot);
  const frei = tauchgangSchritt(neuerTauchgang({ liter: 99, fuellung: 1 }), vorherLot.schwimmY, .1, vorherLot, false);
  const ab = tauchgangSchritt(frei.gang, frei.y, .1, vorherLot, true);
  wehr.zeige(undefined);
  equal(wehr.messe(x, z, fuss), undefined);
  const nachLot = tauchlot(fuss, pegelDanach, danach.feld.wasserTiefe(x, z), SCHWIMMEN_AB, SCHWIMM_TIEFGANG);
  equal(nachLot, null);
  const seicht = tauchgangSchritt(ab.gang, ab.y, .1, nachLot, true);
  equal(seicht.gang.modus, 'oberflaeche');
  deepStrictEqual(seicht.gang.luft, ab.gang.luft);
});
