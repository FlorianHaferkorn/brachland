/**
 * D1501–D1505. Vom leeren Platz zur Entscheidung. Je Adresse ein Prozess wie beim Neuladen im Spiel.
 * Wir überspringen Fußwege und setzen gewonnene Kämpfe voraus. Kein Renderer, keine geschenkten
 * Auftragsziele oder Proben. Jede Buchung läuft durch das Speicherformat, weiter geht es mit dem Rückgabewert.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ladeSpielinhalte } from '../tools/spielwelt.js';
import type { Tier } from '../tools/durchspielen.js';
import { Strecke, type Auftrag, type Fassung, type Regent } from '../src/data/schema.js';
import { type Augenblick, zuTagesbeginn } from '../src/bewohner/bedingungen.js';
import { mitBewohner, RUHE_TAGE, vonBewohner, wortlaut } from '../src/bewohner/gedaechtnis.js';
import { antworte, beende, beginne, hatAnliegen, waehleFassung, type Schritt } from '../src/bewohner/gespraech.js';
import { pruefeGespraech, pruefeWanderfigur, type Bestand } from '../src/bewohner/pruefung.js';
import { ablaufVon, aufenthalt, baueFahrplan, type Punkt } from '../src/bewohner/tageslauf.js';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { beiGeber, holeAb, lage, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { getrunken, schoepfe, schuetteAus, stelleHin, trage, wasserlage, weichtVor } from '../src/spiel/eimer.js';
import { endenAktiv, endenlage, entscheidungReif } from '../src/spiel/enden.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { offenerFund } from '../src/spiel/fundstelle.js';
import { fehlende, regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { istKleintier, reinigeKleintier, vertreibeKleintier } from '../src/spiel/kleintiere.js';
import { fuelleMarke, markenLadung } from '../src/spiel/marke.js';
import { adresseFuer, ankunft, inRegion, nachbarAn, regionAusSuche, schalterAn } from '../src/spiel/region.js';
import { FLUSSVATER_PROTOKOLL, protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { unberuehrtAnteilVon, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { erwartetSpieler, stehtBeimWolf, stueckausgang, type Stueckausgang } from '../src/spiel/stueck.js';
import { talwandelBeiRast } from '../src/spiel/talwandel.js';
import { stationstext, stationVon } from '../src/spiel/wanderfiguren.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import reinigen from '../content/reinigen.json';
import streckeRoh from '../content/strecken/weg-nach-brannburg.json';

const suche = process.argv[2];
if (!suche?.startsWith('?')) {
  for (const zusatz of ['', '&stueck=1', '&aschefeld=1&bewohner=1', '&aschefeld=1', '&aschefeld=1&stueck=1',
    '&questsprache=1&aschefeld=1', '&questsprache=1&stueck=1']) {
    for (const adresse of [`?enden=1${zusatz}&erloesen=0`, ...(['', '&aschefeld=1&bewohner=1', '&questsprache=1&aschefeld=1'].includes(zusatz) ? ['?enden=1' + zusatz] : [])]) test(adresse, t => {
      const ausgabe = execFileSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), adresse], { encoding: 'utf8' });
      t.diagnostic(ausgabe.trim());
    });
  }
} else {
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + suche) });
  await durchgang();
}

async function durchgang() {
  const { AUFTRAEGE: GRUNDBESTAND, ladeBestand, LAGER, spieleDurch, WESEN } = await import('../tools/durchspielen.js');
  const { auftragstatenAus } = await import('../src/spiel/auftragstaten.js');
  const { oentalWegtext } = await import('../src/spiel/oental-wegtext.js');
  const { AUFTRAEGE, BEWOHNER, ENDEN, FRAGMENTE, FUNDTEXTE, GEGENSTAENDE, GESPRAECHE, ORTE, REGIONEN, REGENTEN,
    REVIERWELT, REVIERREGELN, STUECK, WANDERFIGUREN, nachMetern, regionsMasse } = await ladeSpielinhalte();
  const { BEWOHNER_AN } = await import('../src/bewohner/gang.js');
  // D1802: In der Vorgabe endet jeder Regent im Kampf, direkt reinigen geht nur noch mit `?erloesen=0`.
  const { ERLOESEN_AN } = await import('../src/spiel/erloesung.js');
  const wegeDes = (['reinigen', 'sieg', 'umschreiben'] as const).filter(w => !ERLOESEN_AN || w !== 'reinigen');
  const bestand = await ladeBestand();
  const regionen = ['oental', 'fahlmoos', ...(schalterAn('aschefeld', suche) ? ['aschefeld'] : [])];
  const auftraege = AUFTRAEGE.filter(a => regionen.includes(a.region));
  const je = new Map(auftraege.map(a => [a.id, a]));
  const questsprache = schalterAn('questsprache', suche);
  if (questsprache) assert(BEWOHNER_AN, 'Die Geschichten brauchen die Gespräche');
  assert.equal(!!STUECK, schalterAn('stueck', suche));
  // Im Stück sind auch die Bezüge zum Eimer und seinen Trinkern auflösbar.
  if (questsprache && STUECK) {
    const daten: Bestand = {
      orte: ORTE, auftraege: new Set(AUFTRAEGE.map(a => a.id)), fragmente: new Set(FRAGMENTE.keys()),
      regenten: new Set(REGENTEN.keys()), gegenstaende: new Set(GEGENSTAENDE.keys()), gespraeche: GESPRAECHE,
      begegnungen: new Set([STUECK.wolf.id]), trinkende: new Set(STUECK.eimer?.trinken.map(t => t.wer)),
      lager: new Set(LAGER.map(l => l.id)),
      merkerVon: id => {
        const name = BEWOHNER.get(id)?.gespraech ?? WANDERFIGUREN.find(f => 'wanderfigur-' + f.id === id)?.gespraech;
        const g = name && GESPRAECHE.get(name);
        return g ? new Set(Object.keys(g.merker)) : undefined;
      },
    };
    assert.deepEqual([...GESPRAECHE.values()].flatMap(g => pruefeGespraech(g, daten)), []);
    assert.deepEqual(WANDERFIGUREN.flatMap(f => pruefeWanderfigur(f, daten)), []);
  }
  const basis = STUECK ? [STUECK.auftrag, ...GRUNDBESTAND] : GRUNDBESTAND;
  if (!questsprache) assert.deepEqual(AUFTRAEGE, basis);
  else {
    const vertrag = ({ id, geber, region, vorher, ziel, belohnung }: Auftrag) => ({ id, geber, region, vorher, ziel, belohnung });
    assert.deepEqual(AUFTRAEGE.map(vertrag), basis.map(vertrag));
  }
  assert.equal(je.size, auftraege.length);
  assert(endenAktiv(ENDEN, suche));
  assert.equal(ENDEN.ort.region, regionen.at(-1));
  const fundorte = new Set<string>(), enden = new Set<string>(), knoten = new Set<string>();
  const probenhinweis = 'Das Speisewasser, das Winterhaar und die Stammkarte hebst du auf. Wenn er tot ist, werden die anderen Tiere damit wieder gesund.';
  const heizer = je.get('wo-der-dachs-war')?.geber;
  let vorDemWerksleib: Fassung | undefined;
  const heizerlagen = new Set<string>();
  let schritte = 0, wege = 0;
  function lade(s: Spielstand, wo: string): Spielstand {
    const r = importiere(exportiere(s).text, ergaenzeStand);
    assert(r.ok, r.ok ? '' : wo + ' ' + r.grund);
    assert.deepEqual(r.stand, s, 'Speicherverlust bei ' + wo);
    schritte++;
    return r.stand;
  }
  const karte = (region: string) => REGIONEN.get(region)!;
  const regent = (region: string) => REGENTEN.get(karte(region).regent)!;
  function meter(region: string, ort: Punkt, id: string) {
    const [s, w, n, o] = karte(region).bbox;
    assert(ort[0] >= s && ort[0] <= n && ort[1] >= w && ort[1] <= o, id + ' außerhalb ' + region);
    return nachMetern(ort, karte(region).bbox);
  }
  function reise(s: Spielstand, region: string) {
    const von = karte(s.region), nach = karte(region);
    assert(von.nachbarn.some(n => nachbarAn(von, n.seite, suche) === region), s.region + ' → ' + region);
    const adresse = adresseFuer(region, suche);
    assert.equal(regionAusSuche(adresse), region);
    assert.equal(schalterAn('questsprache', adresse), questsprache);
    assert.equal(schalterAn('stueck', adresse), !!STUECK);
    const { breite, tiefe } = regionsMasse(nach.bbox);
    return lade({ ...s, region, position: ankunft(nach, s.region, breite, tiefe) }, region);
  }
  function lies(s: Spielstand, id: string) {
    const stellen = inRegion(FRAGMENTE.values(), s.region).map(f => {
      const [x, z] = meter(s.region, f.ort, f.id);
      return { id: f.id, position: [x, 0, z] as const, leseabstandAmBauwerk: f.leseabstandAmBauwerk };
    });
    const ziel = stellen.find(f => f.id === id);
    assert(ziel, id + ' fehlt in ' + s.region);
    const [x, , z] = ziel.position;
    while (!s.fragmente.includes(id)) {
      const f = offenerFund(stellen, new Set(s.fragmente), x, z, true);
      assert(f && FUNDTEXTE.has(f.id), id + ' öffnet sich nicht');
      s = lade({ ...s, position: [x, z], fragmente: [...s.fragmente, f.id] }, f.id);
      fundorte.add(f.id);
    }
    return s;
  }

  // Testzeit Mittag. Der Fahrplan entscheidet über den tatsächlichen Aufenthaltsort.
  const mittag = .5;
  const taten = (s: Spielstand) => auftragstatenAus(s.region, s);
  function blick(s: Spielstand, id: string): Augenblick {
    const t = taten(s), e = STUECK?.eimer, tag = s.bewohner?.uhr ?? mittag;
    return { welt: s, tag, jetztMs: TAG_SEKUNDEN * tag * 1000, waffe: false, tut: 'stehen',
      auftrag: a => je.has(a) ? lage(je.get(a)!, s.auftraege, t) : 'gesperrt',
      erreicht: a => je.has(a) && werteZiel(je.get(a)!.ziel, t).erfuellt,
      lager: l => s.lagerSieg[l] !== undefined, gedaechtnis: vonBewohner(s.bewohner, id),
      andere: wer => vonBewohner(s.bewohner, wer),
      ...(e && { wasser: { lage: wasserlage(e, s.eimer), getrunken: getrunken(e, s.eimer, tag) } }) };
  }
  function treffe(s: Spielstand, a: Auftrag) {
    const id = a.geber, o = ORTE.get(id), b = BEWOHNER.get(id), jetzt = blick(s, id);
    assert(o && o.art === 'bewohner' && o.region === s.region && a.region === s.region, a.id + ' ohne Geber');
    const tag = jetzt.tag, m = (p: Punkt) => meter(s.region, p, id);
    let position = m(o.ort);
    if (BEWOHNER_AN) {
      assert(b && b.ort === id, id);
      const platz = STUECK?.plaetze[id];
      if (STUECK && platz) {
        assert.deepEqual(o.ort, b.plaetze[platz.platz].ort);
        jetzt.platz = id === STUECK.uebergabe.wer && erwartetSpieler(STUECK, s, true) ? STUECK.uebergabe.platz
          : stehtBeimWolf(STUECK, s, true, id, weichtVor(STUECK, s, tag), tag) ? platz.beimWolf! : platz.platz;
        position = m(b.plaetze[jetzt.platz].ort);
      } else {
        const plan = baueFahrplan(b, ablaufVon(b, zuTagesbeginn(jetzt)), m);
        const wo = aufenthalt(b, plan, tag * TAG_SEKUNDEN, m);
        assert(!wo.zu && wo.tut !== 'drinnen' && Number.isFinite(wo.x + wo.z), id + ' nicht ansprechbar');
        position = [wo.x, wo.z]; jetzt.tut = wo.tut; jetzt.platz = wo.platz;
      }
    }
    const stand = lade({ ...s, position, orte: [...new Set([...s.orte, id])] }, id);
    const d = BEWOHNER_AN ? GESPRAECHE.get(b?.gespraech ?? '') : undefined;
    if (BEWOHNER_AN) assert(d, 'Gespräch fehlt bei ' + id);
    if (!d || (b?.fenster && (STUECK || !hatAnliegen(d, jetzt)))) return { stand, wege: [] };
    // Alle angebotenen Antworten bis zum Gesprächsende, einschließlich Ablehnung und Rückfragen.
    function folge(s: Spielstand, x: Schritt, weg: string[]): Spielstand[] {
      s = lade({ ...s, bewohner: mitBewohner(s.bewohner, tag, id, x.gedaechtnis) }, id + ' ' + weg.join('/'));
      for (const f of x.wirkungen) {
        if (f.art === 'gib') {
          s = lade({ ...s, beutel: { ...s.beutel, [f.gegenstand]: (s.beutel[f.gegenstand] ?? 0) + f.anzahl } }, f.gegenstand);
        } else if (f.art === 'wasser') {
          if (s.eimer) s = lade({ ...s, eimer: f.tat === 'abgeben' ? stelleHin(STUECK!.eimer!, s.eimer, position, tag)
            : schuetteAus(s.eimer, tag) }, f.tat);
        } else {
          const ziel = je.get(f.auftrag);
          assert(ziel && ziel.geber === id, f.auftrag);
          if (f.tat === 'beenden') s = lade({ ...s, auftraege: { ...s.auftraege, [ziel.id]: 'abgeholt' } }, ziel.id);
          else if (s.auftraege[ziel.id] !== 'abgeholt') s = buche(s, ziel, f.tat === 'annehmen');
        }
      }
      if (!x.lauf) return [s];
      const { knoten: k, antworten } = x.lauf;
      assert(!weg.includes(k) && antworten.length, id + ' Sackgasse ' + k);
      knoten.add(k);
      if (questsprache && id === heizer) {
        const zeilen = x.lauf.fassung.zeilen.map(z => z.sagt);
        if (s.regenten.includes('werksleib')) {
          assert(!zeilen.includes(probenhinweis), k);
          if (k === 'nach-dachs-feuer') {
            assert.deepEqual(zeilen, ['Und das Feuer?']);
            if (s.besiegt.includes('regent:werksleib') && !s.geheilt.includes('werksleib')) heizerlagen.add('früher Sieg');
          }
        } else if (k === 'nach-dachs-feuer') {
          assert(zeilen.includes(probenhinweis), k);
          vorDemWerksleib = x.lauf.fassung;
        }
      }
      return antworten.flatMap(w => folge(s, antworte(d!, w, { ...jetzt, ...blick(s, id), tut: jetzt.tut }), [...weg, k]));
    }
    return { stand, wege: folge(stand, beginne(d, jetzt), []) };
  }
  function buche(s: Spielstand, a: Auftrag, annehmen: boolean) {
    const l = lage(a, s.auftraege, taten(s));
    // D894: Auch wer den Eimer vor der Bitte findet, kann ihn direkt übergeben.
    if (!annehmen && a === STUECK?.auftrag && l === 'offen') assert(werteZiel(a.ziel, taten(s)).erfuellt);
    else assert.equal(l, annehmen ? 'offen' : 'erfuellt', a.id + ' ' + l);
    const neu = annehmen ? nimmAn(s, a.id) : holeAb(s, a);
    assert(neu, a.id);
    const stand = lade({ ...s, ...neu }, a.id);
    if (!annehmen) {
      assert.equal(holeAb(stand, a), null, a.id);
      for (const [k, n] of Object.entries(a.belohnung)) assert.equal(stand.beutel[k], (s.beutel[k] ?? 0) + n, a.id);
    }
    return stand;
  }
  function besuche(s: Spielstand, a: Auftrag, annehmen: boolean) {
    const ziel = annehmen ? 'angenommen' : 'abgeholt';
    const gesehen = new Set<string>();
    while (s.auftraege[a.id] !== ziel) {
      const { stand, wege } = treffe(s, a);
      if (!wege.length) {
        assert(beiGeber(auftraege, a.geber, stand.auftraege, taten(stand)).some(e => e.auftrag === a), a.id);
        return buche(stand, a, annehmen);
      }
      s = wege.find(w => w.auftraege[a.id] === ziel) ?? wege.at(-1)!;
      const verlauf = JSON.stringify([s.auftraege, vonBewohner(s.bewohner, a.geber).gehoert]);
      assert(!gesehen.has(verlauf), 'Kein Fortschritt bei ' + a.id);
      gesehen.add(verlauf);
    }
    return s;
  }

  function ladeMarke(s: Spielstand) {
    if (markenLadung(s) >= reinigen.ladung) return s;
    const o = inRegion(ORTE.values(), s.region).find(o => o.art === 'zuflucht');
    assert(o, s.region + ' ohne Rast');
    const reviere = reviereBeiRast(REVIERWELT, REVIERREGELN, s, regent(s.region).id);
    return lade({ ...s, position: meter(s.region, o.ort, o.id), letzteZuflucht: o.id, reviere, marke: fuelleMarke(s) }, o.id);
  }
  function begegnung(s: Spielstand, tier: Tier, art: string, rein: boolean, lager?: typeof LAGER[number]) {
    const { x, z, id, kreatur } = tier, zeit = schritte;
    if (rein) s = ladeMarke(s);
    s = { ...s, position: [x, z] };
    if (istKleintier(kreatur, s.region)) {
      const nah = { ...tier, abstand: 0, jagd: !rein };
      if (!rein) {
        const neu = vertreibeKleintier(s, nah);
        assert(neu);
        return lade({ ...s, ...neu }, id);
      }
      const neu = reinigeKleintier(s, nah, s.region, zeit);
      assert(neu);
      return lade(neu.ereignisse.reduce(vermerkeBegegnung, { ...s, ...neu.stand }), id);
    }
    const aus = folgenDerBegegnung(s, { sieg: true, markenLadung: markenLadung(s) - (rein ? reinigen.ladung : 0),
      gegner: (lager?.aufstellung ?? [art]).map((gegner, i) => ({
        id: gegner, art: gegner, kreatur: KREATUR_DER_ART[gegner] ?? gegner, mensch: !KREATUR_DER_ART[gegner],
        platz: i + 1, x, z, aufgegeben: gegner !== art, ausgang: gegner !== art ? 'verschont' : rein ? 'gereinigt' : 'getoetet',
      })) }, { begegnung: id, vorkommen: lager ? undefined : id, region: s.region, zeit });
    if (lager) aus.stand.lagerSieg = { ...s.lagerSieg, [id]: zeit };
    return lade(aus.ereignisse.reduce(vermerkeBegegnung, aus.stand), id);
  }
  function tierziel(s: Spielstand, a: Auftrag, schonend: boolean) {
    const z = a.ziel;
    assert(z.art === 'besiege' || z.art === 'reinige');
    const rein = z.art === 'reinige' || schonend;
    const fertig = () => werteZiel(z, taten(s)).erfuellt;
    for (const t of bestand[s.region]) {
      if (fertig()) break;
      if (t.kreatur !== z.kreatur || [...s.gereinigt, ...s.besiegt, ...s.vertrieben ?? []].includes(t.id)) continue;
      if (wildZustand(vorkommenSaatId(t.id), regent(s.region).befall, false) !== 'befallen') continue;
      const art = wildbegegnungsArt(t.kreatur, s.region, true, false, false);
      if (istKleintier(t.kreatur, s.region) || (art && art !== 'runde')) s = begegnung(s, t, art ?? t.kreatur, rein);
    }
    // K7 hat im freien Bestand derzeit kein befallenes Tier. Der Hund am Lager zählt über den Kampfbericht.
    for (const l of LAGER) {
      if (fertig()) break;
      const o = ORTE.get(l.bei), art = l.aufstellung.find(g => KREATUR_DER_ART[g] === z.kreatur);
      if (!o || o.region !== s.region || !art || s.lagerSieg[l.id] !== undefined) continue;
      const [x, ortZ] = meter(s.region, o.ort, l.id);
      s = begegnung(s, { id: l.id, kreatur: z.kreatur, x: x + l.x, z: ortZ + l.z }, art, rein, l);
    }
    assert(fertig(), 'Tierziel unerreichbar ' + a.id);
    return s;
  }

  // Alle Antworten der Rückkehr einschließlich Lüge, Schweigen, Ausschütten und Nachholen.
  // Nur Zustände mit derselben Wirkung auf die weitere Auftragskette werden zusammengefasst.
  function anfaenge() {
    const start = lade(LEERER_STAND, 'Anfang');
    if (!STUECK) return [start];
    const { auftrag: a, wolf, eimer: e } = STUECK;
    assert(e && a.ziel.art === 'finde');
    const [x, z] = meter(start.region, wolf.mulde.ort, wolf.id);
    const zugesagt = besuche(start, a, true);
    // Eine Absage hinterlässt gehörte Sätze. Auch nach der Gesprächspause muss die Kette noch offen sein.
    for (const bitte of [a, je.get('nach-vorher-schmecken')!]) {
      const nein = bitte === a ? 'bitte-nein' : 'saat-nein';
      let anfang = bitte === a ? start : zugesagt;
      let absagen: Spielstand[] = [];
      while (!absagen.length) {
        const wege = treffe(anfang, bitte).wege;
        assert(wege.length, 'Keine Antwort bei ' + bitte.id);
        const g = (s: Spielstand) => vonBewohner(s.bewohner, bitte.geber);
        const d = GESPRAECHE.get(BEWOHNER.get(bitte.geber)!.gespraech!)!;
        absagen = wege.filter(s => !s.auftraege[bitte.id] && d.knoten[nein].fassungen.some(f => wortlaut(f) in g(s).gehoert));
        const naechster = wege.at(-1)!;
        assert.notDeepEqual(g(naechster).gehoert, g(anfang).gehoert, 'Keine Absage bei ' + bitte.id);
        anfang = naechster;
      }
      for (const s of absagen) {
        const spaeter = lade({ ...s, bewohner: { ...s.bewohner!, uhr: mittag + RUHE_TAGE } }, 'Gesprächspause');
        assert.equal(besuche(spaeter, bitte, true).auftraege[bitte.id], 'angenommen');
      }
    }
    const weiter = new Map<string, Spielstand>();
    for (const ausgang of ['umgangen', 'gereinigt', 'getoetet'] as Stueckausgang[]) {
      for (const wasser of ['voll', 'leer', 'vor der Bitte']) {
        let s = wasser === 'vor der Bitte' ? start : zugesagt;
        if (ausgang !== 'umgangen') s = begegnung(s, { ...wolf, x, z }, wolf.gegnerart, ausgang === 'gereinigt');
        if (questsprache && ausgang !== 'umgangen') {
          // Der Kampf allein ist kein Fund. Es darf noch keinen Lohn geben.
          for (const r of treffe(s, a).wege) {
            assert.notEqual(r.auftraege[a.id], 'abgeholt', ausgang);
            assert.equal(r.beutel.quellwasser, s.beutel.quellwasser);
          }
        }
        s = lies(s, a.ziel.fragment);
        assert.equal(stueckausgang(STUECK, s), ausgang);
        if (wasser !== 'vor der Bitte') {
          const voll = schoepfe(e, s.eimer, s.position, meter(s.region, e.becken, a.id));
          assert(voll);
          s = lade({ ...s, eimer: voll }, 'Schöpfen');
          if (wasser === 'leer') {
            const tempo = e.schwappen.rennen, [u, v] = meter(s.region, ORTE.get(a.geber)!.ort, a.geber);
            const weg = Math.hypot(s.position[0] - u, s.position[1] - v);
            s = lade({ ...s, eimer: trage(e, voll, tempo, weg / tempo).stand }, 'Verschütten');
          }
          assert.equal(wasserlage(e, s.eimer), wasser);
        }
        const rueckkehr = treffe(s, a).wege;
        assert(rueckkehr.length);
        if (questsprache && wasser === 'voll') {
          const d = GESPRAECHE.get('magd')!;
          const amMorgen = (r: Spielstand) => {
            const morgen = lade({ ...r, bewohner: { ...r.bewohner!, uhr: mittag + 1 } }, 'Am nächsten Morgen');
            return beginne(d, blick(morgen, a.geber)).lauf?.knoten;
          };
          if (ausgang === 'gereinigt') {
            // Fenster mitten in der Übergabe schließen und den gespeicherten Stand wieder öffnen.
            const jetzt = blick(s, a.geber), einstieg = beginne(d, jetzt);
            assert.equal(einstieg.lauf?.knoten, 'nach-rein');
            assert(!einstieg.wirkungen.some(w => w.art === 'auftrag'));
            const abbruch = beende({ ...jetzt, gedaechtnis: einstieg.gedaechtnis });
            const neu = lade({ ...s, bewohner: mitBewohner(s.bewohner, jetzt.tag, a.geber, abbruch.gedaechtnis) }, 'Abbruch');
            const wieder = treffe(neu, a).wege;
            assert(wieder.some(r => r.auftraege[a.id] === 'abgeholt' && r.eimer?.wo === 'abgegeben'));
            for (const r of wieder) assert.equal(vonBewohner(r.bewohner, a.geber).merker['wolf-geht'], undefined);
          }
          const kippt = rueckkehr.filter(r => vonBewohner(r.bewohner, a.geber).merker['wasser-weg'] !== undefined);
          assert(kippt.length, ausgang + ' ohne Wahl beim Wasser');
          for (const r of kippt) {
            assert.equal(r.auftraege[a.id], 'abgeholt');
            assert.equal(r.beutel.quellwasser, s.beutel.quellwasser, 'Lohn trotz Ausschütten nach ' + ausgang);
            assert.equal(holeAb(r, a), null);
            assert.equal(amMorgen(r), 'morgen-ohne-wasser');
          }
          for (const was of ['oben', 'unterwegs', 'geschwiegen']) {
            const r = rueckkehr.find(r => r.eimer?.wo === 'abgegeben' &&
              vonBewohner(r.bewohner, a.geber).merker['eimer-' + was] !== undefined);
            assert(r, ausgang + ' ohne ' + was);
            assert.equal(amMorgen(r), 'morgen-' + was);
          }
        }
        for (let r of rueckkehr) {
          if (r.auftraege[a.id] !== 'abgeholt') r = besuche(r, a, false);
          const saat = je.get('nach-vorher-schmecken')!;
          r = besuche(r, saat, true);
          r = besuche(lies(r, 'saatkammer'), saat, false);
          assert.equal(r.beutel['saatgut-rein'], 1);
          weiter.set([ausgang, wasser, r.eimer?.wo, r.beutel.quellwasser].join('/'), r);
        }
      }
    }
    for (const k of ['zusage', 'nach-rein', 'nach-tot', 'nach-umgangen', 'ausgeschuettet', 'rest-tot', 'rest-geht',
      'eimer-oben', 'eimer-unterwegs', 'eimer-geschwiegen', 'saat-ja', 'saat-fertig', 'saat-jahr', 'saat-schaufel']) assert(knoten.has(k), k);
    return [...weiter.values()];
  }

  // Offene Aufträge bis zum nächsten Regentenentscheid vorantreiben. Kein Ziel wird vor seiner Freigabe verbucht.
  function erledige(s: Spielstand, schonend: boolean) {
    const hier = inRegion(auftraege, s.region);
    for (;;) {
      const t = taten(s);
      const a = hier.find(a => {
        const l = lage(a, s.auftraege, t);
        return l === 'offen' || l === 'erfuellt' || (l === 'angenommen' && !['heile', 'regent'].includes(a.ziel.art));
      });
      if (!a) return s;
      if (!s.auftraege[a.id]) s = besuche(s, a, true);
      if (!werteZiel(a.ziel, taten(s)).erfuellt) {
        if (a.ziel.art === 'regent' || a.ziel.art === 'heile') continue;
        s = a.ziel.art === 'finde' ? lies(s, a.ziel.fragment) : tierziel(s, a, schonend);
      }
      s = besuche(s, a, false);
    }
  }
  function entscheide(s: Spielstand, r: Regent, tat: 'sieg' | 'reinigen' | 'umschreiben') {
    assert.equal(r.region, s.region);
    assert(regentenAktionen(r, s, false).includes(tat === 'sieg' ? 'stellen' : tat), r.id + ' ' + tat);
    const neu = regentenfortschritt(r, s, tat);
    assert(neu);
    const stand = lade({ ...s, ...neu, position: meter(s.region, r.ort, r.id) }, r.id + ' ' + tat);
    for (const k of r.reinkulturen) assert.equal(stand.beutel[k] ?? 0, (s.beutel[k] ?? 0) - Number(tat !== 'sieg'), k);
    assert.equal(regentenfortschritt(r, stand, tat), null);
    if (questsprache && r.id === 'werksleib' && BEWOHNER_AN && !STUECK && tat !== 'umschreiben') {
      // Das Winterhaar ist vor direkter Reinigung schon abgeholt. Die tatsächlich gehörte
      // Fassung muss allein am Weltstand scheitern, auch ohne die Pause für gehörte Sätze.
      assert(heizer && vorDemWerksleib, 'Probenhinweis vor dem Werksleib nicht erreicht');
      assert.equal(waehleFassung([vorDemWerksleib], blick(stand, heizer), true), undefined, tat);
      heizerlagen.add(tat);
    }
    return stand;
  }
  function schliesseAb(s: Spielstand) {
    const r = regent(s.region);
    if (r.id === FLUSSVATER_PROTOKOLL.regent) {
      const id = protokollNachAnsprache(s, r, true);
      assert(id && FUNDTEXTE.has(id));
      fundorte.add(id);
      s = lade({ ...s, position: meter(s.region, r.ort, id), fragmente: [...s.fragmente, id] }, id);
    }
    s = erledige(s, true);
    for (const a of inRegion(auftraege, s.region)) assert.equal(s.auftraege[a.id], 'abgeholt', a.id);
    return s;
  }
  function finale(s: Spielstand) {
    assert.equal(s.region, ENDEN.ort.region);
    s = lade({ ...s, position: meter(s.region, ENDEN.ort.ort, ENDEN.ort.id) }, ENDEN.ort.id);
    assert(entscheidungReif(ENDEN, s));
    const offen = endenlage(ENDEN, s, region => unberuehrtAnteilVon(REVIERWELT, { ...s, region })).filter(l => l.offen);
    // Alle Zweitwege wurden erspielt. Zurückdrehen ist damit immer möglich, für die beiden anderen
    // entscheiden zwei geheilte bzw. zwei ungeheilte Regionen (content/enden.json, D801 und ADR-0023).
    const soll = ['zurueckdrehen'];
    if (s.geheilt.length >= 2) soll.push('vollenden');
    if (regionen.length - s.geheilt.length >= 2) soll.push('uebernehmen');
    assert.deepEqual(offen.map(l => l.ende.id).sort(), soll.sort(), 'Enden nach ' + s.geheilt.join(', '));
    for (const { ende } of offen) {
      assert(ende.knopf.trim() && ende.bilder.length && ende.bilder.every(bild => bild.trim()), ende.id);
      enden.add(ende.id);
      assert.deepEqual(lade(s, ende.id), s); // Die Rückkehr vor die Entscheidung verbraucht nichts.
    }
    wege++;
  }
  function spiele(s: Spielstand, i: number) {
    const r = regent(s.region);
    assert(!entscheidungReif(ENDEN, s));
    const vorbereitet = erledige(s, true);
    assert.equal(regentenAktionen(r, vorbereitet, false).includes('reinigen'), !ERLOESEN_AN, r.id);
    for (const weg of wegeDes) {
      // Nach einem frühen Sieg die übrigen Proben suchen. Auch Funde vor der Annahme zählen.
      let stand = weg === 'reinigen' ? entscheide(vorbereitet, r, weg) : entscheide(s, r, 'sieg');
      if (weg === 'umschreiben') for (const f of inRegion(FRAGMENTE.values(), s.region)) stand = lies(stand, f.id);
      stand = erledige(stand, false);
      if (weg === 'umschreiben') stand = entscheide(stand, r, weg);
      if (weg !== 'sieg') stand = schliesseAb(stand);
      else {
        for (const a of inRegion(auftraege, s.region)) if (a.ziel.art !== 'heile') assert.equal(stand.auftraege[a.id], 'abgeholt', a.id);
        // Auch wer erst vor dem Ende zurückkehrt, kann die Heilung nachholen.
        schliesseAb(entscheide(stand, r, 'umschreiben'));
      }
      if (i + 1 < regionen.length) spiele(reise(stand, regionen[i + 1]), i + 1);
      else finale(stand);
      if (i === 1 && stand.geheilt.includes('flussvater')) {
        const heim = reise(stand, 'oental'), bote = WANDERFIGUREN.find(f => f.id === 'bote-erbe')!;
        const nr = stationVon(bote, heim);
        assert(nr !== null);
        const station = bote.stationen[nr];
        meter(heim.region, station.ort, bote.id);
        assert.doesNotMatch(stationstext(station, heim).text, /die brütet/);
      }
    }
  }
  // Die Hauptlinie auch ohne Nebenaufträge. Die Proben können in jeder Reihenfolge
  // eintreffen, vor oder nach dem Sieg, mit und ohne vorherige Bitte des Gebers.
  function hauptlinie() {
    const strecke = Strecke.parse(streckeRoh), r = regent(strecke.region);
    const kerbe = je.get('die-letzte-kerbe')!, wehr = je.get('das-stehende-wasser')!;
    const stau = je.get('was-im-stau-liegt')!, danach = je.get('was-danach-waechst')!;
    const proben = r.reinkulturen.map(stoff => {
      const quellen = auftraege.filter(a => a.region === r.region && a.belohnung[stoff]);
      assert.equal(quellen.length, 1, stoff);
      const a = quellen[0];
      assert(a.ziel.art === 'finde' && FRAGMENTE.has(a.ziel.fragment), stoff);
      return { a, stoff, fund: a.ziel.fragment };
    });
    const hinweis = (s: Spielstand) => {
      const weg = oentalWegtext(s.region, s);
      assert(weg && weg.text.trim(), 'Kein Hinweis ' + JSON.stringify(s.auftraege));
      return weg;
    };
    const saal = ORTE.get(strecke.ankunft.zuflucht)!;
    const station = (id: string, stand: Spielstand) =>
      stationVon(WANDERFIGUREN.find(f => f.id === id)!, stand);
    function rast(s: Spielstand) {
      return lade({ ...s, ...talwandelBeiRast(s), position: meter(s.region, saal.ort, saal.id),
        letzteZuflucht: saal.id, orte: [...new Set([...s.orte, saal.id])] }, saal.id);
    }
    let s = lade(LEERER_STAND, 'Talweg');
    assert.match(hinweis(s).text, /Furt.*Magd/);
    for (const ort of strecke.stationen) {
      s = lade({ ...s, position: meter(s.region, ort.ort, ort.id) }, ort.id);
      if (ort.fragment) s = lies(s, ort.fragment);
    }
    const magd = proben.find(p => p.a.geber === strecke.ankunft.bewohner)!;
    const ankunft = treffe(s, magd.a).wege;
    assert(ankunft.length);
    for (const weg of ankunft) assert.match(hinweis(weg).text, /Saal/);
    s = rast(ankunft.at(-1)!);
    assert.equal(hinweis(s).text, saal.text);
    assert.match(saal.text, /Wirt/);
    s = besuche(s, kerbe, true);
    assert.equal(hinweis(s).text, kerbe.text);
    s = besuche(lies(s, 'pegellatte'), kerbe, false);
    assert.match(hinweis(s).text, /Werkstor/);
    assert.equal(lage(stau, s.auftraege, taten(s)), 'gesperrt');
    s = besuche(s, wehr, true);
    assert.equal(hinweis(s).text, wehr.text);
    for (const id of ['pegelwartin', 'zaehler']) assert.equal(station(id, s), 0);
    s = besuche(lies(s, 'stauwehr'), wehr, false);
    for (const id of ['pegelwartin', 'zaehler']) assert.equal(station(id, s), 1);
    s = besuche(s, stau, true);
    assert.equal(lage(danach, s.auftraege, taten(s)), 'gesperrt');

    let abschluesse = 0;
    function ausgang(stand: Spielstand, direkt: boolean) {
      const neu = entscheide(stand, r, direkt ? 'reinigen' : 'umschreiben');
      if (direkt) {
        assert.equal(station('bote-erbe', neu), null, 'Das Silo steht noch im Wasser');
        assert.equal(station('zaehler', neu), null, 'Das Becken ist noch voll');
        const trocken = rast(neu);
        assert.equal(station('bote-erbe', trocken), 1);
        assert.equal(station('zaehler', trocken), 3);
      }
      const protokoll = protokollNachAnsprache(neu, r, true);
      assert.equal(protokoll, FLUSSVATER_PROTOKOLL.id);
      assert.match(hinweis(neu).text, direkt ? /Flussvater ansprechen/ : /Protokoll am Wehr lesen/);
      let ende = lade({ ...neu, fragmente: [...neu.fragmente, protokoll] }, protokoll);
      assert.equal(!!werteZiel(stau.ziel, taten(ende)).direktGereinigt, direkt);
      if (direkt) ende = besuche(ende, stau, false);
      if (!ende.auftraege[danach.id]) ende = besuche(ende, danach, true);
      ende = besuche(ende, danach, false);
      for (const a of [kerbe, wehr, stau, danach, ...proben.map(p => p.a)]) {
        assert.equal(lage(a, ende.auftraege, taten(ende)), 'abgeholt', a.id);
        assert.equal(holeAb(ende, a), null, a.id);
      }
      if (direkt) assert.match(hinweis(ende).text, /Saal/);
      assert.equal(oentalWegtext(ende.region, rast(ende)), undefined);
      abschluesse++;
    }
    function sucheProben(stand: Spielstand, rest: typeof proben) {
      const fehlt = fehlende(r, stand), weg = hinweis(stand);
      assert.deepEqual(new Set(fehlt), new Set(rest.map(p => p.stoff)));
      assert.equal(weg.proben?.length, proben.length);
      assert.equal(weg.proben?.filter(p => !p.vorhanden && p.hinweis.trim()).length, rest.length);
      if (!stand.regenten.includes(r.id)) {
        assert.equal(regentenAktionen(r, stand, false).includes('reinigen'), !rest.length && !ERLOESEN_AN);
        if (!rest.length && !ERLOESEN_AN) ausgang(stand, true);
        let sieg = entscheide(stand, r, 'sieg');
        assert.equal(protokollNachAnsprache(sieg, r, true), undefined);
        for (const id of ['pegelwartin', 'bote-erbe']) assert.equal(station(id, sieg), null, id + ' vor der Rast');
        sieg = besuche(sieg, stau, false);
        assert.match(hinweis(sieg).text, /Saal/);
        sieg = besuche(rast(sieg), danach, true);
        assert.equal(station('pegelwartin', sieg), 2);
        assert.equal(station('bote-erbe', sieg), 0);
        assert.equal(lage(danach, sieg.auftraege, taten(sieg)), 'angenommen');
        sucheProben(sieg, rest);
      } else {
        assert.equal(regentenAktionen(r, stand, false).includes('umschreiben'), !rest.length);
        if (!rest.length) ausgang(stand, false);
      }
      for (const p of rest) for (const vorher of [false, true]) {
        let mit = vorher ? lies(stand, p.fund) : stand;
        mit = besuche(mit, p.a, true);
        if (!vorher) {
          assert.equal(lage(p.a, mit.auftraege, taten(mit)), 'angenommen');
          assert(hinweis(mit).proben?.some(z => !z.vorhanden && z.hinweis.trim()));
          mit = lies(mit, p.fund);
        }
        assert.equal(lage(p.a, mit.auftraege, taten(mit)), 'erfuellt');
        assert(!mit.beutel[p.stoff], 'Probe schon am Fundort ' + p.fund);
        mit = besuche(mit, p.a, false);
        assert.equal(mit.beutel[p.stoff], 1, p.stoff);
        sucheProben(mit, rest.filter(x => x !== p));
      }
    }
    sucheProben(s, proben);
    // Sechs Reihenfolgen × acht Fundkombinationen × (Sieg mit 0–3 Proben, nach der alten Regel auch direkt).
    assert.equal(abschluesse, 6 * 8 * (ERLOESEN_AN ? 4 : 5));
    console.log(abschluesse, 'Abschlüsse im Œntal');
  }
  if (questsprache && !STUECK) hauptlinie();
  const startstaende = anfaenge();
  for (const s of startstaende) spiele(s, 0);
  assert.equal(wege, startstaende.length * wegeDes.length ** regionen.length);
  if (questsprache && BEWOHNER_AN && !STUECK && regionen.includes('aschefeld')) {
    assert.deepEqual(heizerlagen, new Set(['früher Sieg', 'sieg', ...(ERLOESEN_AN ? [] : ['reinigen'])]));
  }
  assert.deepEqual([...enden].sort(), ['uebernehmen', 'vollenden', 'zurueckdrehen']);
  for (const [id] of FUNDTEXTE) if (regionen.includes(FRAGMENTE.get(id)?.region ?? FLUSSVATER_PROTOKOLL.region)) assert(fundorte.has(id), id);

  // A-81 / D399: Ausrottung ohne Nachzug kostet die Eiprobe, darf aber die Geschichte nicht sperren.
  const jagd = spieleDurch(bestand, WESEN.find(w => w.name === 'jagt alles')!, 1, undefined, AUFTRAEGE);
  assert(jagd.enden.size && jagd.endenVorgabe.size);
  assert.deepEqual(jagd.speicherfehler, []);
  assert.deepEqual(jagd.offen.map(o => o.split(' ')[0]), ['ein-gelege-ohne-fahl', 'was-unter-dem-torf-bruetet',
    'wenn-die-brutwaerme-nachlaesst', 'wer-zurueckkommt']);
  console.log(auftraege.length, 'Aufträge,', fundorte.size, 'Funde,', wege, 'Wege,', enden.size, 'Enden,', schritte, 'Speicherrunden');
}
