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
import { AUFTRAEGE as GRUNDBESTAND, ladeBestand, LAGER, spieleDurch, WESEN, type Tier } from '../tools/durchspielen.js';
import type { Auftrag, Regent } from '../src/data/schema.js';
import { type Augenblick, zuTagesbeginn } from '../src/bewohner/bedingungen.js';
import { mitBewohner, RUHE_TAGE, vonBewohner, wortlaut } from '../src/bewohner/gedaechtnis.js';
import { antworte, beginne, hatAnliegen, type Schritt } from '../src/bewohner/gespraech.js';
import { ablaufVon, aufenthalt, baueFahrplan, type Punkt } from '../src/bewohner/tageslauf.js';
import { TAG_SEKUNDEN } from '../src/bewohner/uhr.js';
import { wildbegegnungsArt } from '../src/kampf/gegnerregister.js';
import { KREATUR_DER_ART } from '../src/kampf/kampfende.js';
import { beiGeber, holeAb, lage, nimmAn, werteZiel } from '../src/spiel/auftraege.js';
import { auftragstatenAus } from '../src/spiel/auftragstaten.js';
import { folgenDerBegegnung } from '../src/spiel/begegnungen.js';
import { getrunken, schoepfe, schuetteAus, stelleHin, trage, wasserlage, weichtVor } from '../src/spiel/eimer.js';
import { endenAktiv, endenlage, entscheidungReif } from '../src/spiel/enden.js';
import { reviereBeiRast } from '../src/spiel/fahlmoos-zuwanderung.js';
import { offenerFund } from '../src/spiel/fundstelle.js';
import { regentenfortschritt, wildZustand } from '../src/spiel/heilung.js';
import { istKleintier, reinigeKleintier, vertreibeKleintier } from '../src/spiel/kleintiere.js';
import { fuelleMarke, markenLadung } from '../src/spiel/marke.js';
import { adresseFuer, ankunft, inRegion, nachbarAn, regionAusSuche, schalterAn } from '../src/spiel/region.js';
import { FLUSSVATER_PROTOKOLL, protokollNachAnsprache } from '../src/spiel/regentenprotokoll.js';
import { unberuehrtAnteilVon, vermerkeBegegnung } from '../src/spiel/reviere.js';
import { exportiere, importiere } from '../src/spiel/speicherformat.js';
import { ergaenzeStand, LEERER_STAND, type Spielstand } from '../src/spiel/spielstand.js';
import { erwartetSpieler, stehtBeimWolf, stueckausgang, type Stueckausgang } from '../src/spiel/stueck.js';
import { stationstext, stationVon } from '../src/spiel/wanderfiguren.js';
import { regentenAktionen } from '../src/ui/regentenEingabe.js';
import { vorkommenSaatId } from '../src/world/vorkommen-id.js';
import reinigen from '../content/reinigen.json';

const suche = process.argv[2];
if (!suche?.startsWith('?')) {
  for (const zusatz of ['', '&stueck=1', '&aschefeld=1&bewohner=1', '&aschefeld=1', '&aschefeld=1&stueck=1']) {
    const adresse = '?enden=1' + zusatz;
    test(adresse, t => {
      const ausgabe = execFileSync(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), adresse], { encoding: 'utf8' });
      t.diagnostic(ausgabe.trim());
    });
  }
} else {
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/' + suche) });
  await durchgang();
}

async function durchgang() {
  const { AUFTRAEGE, BEWOHNER, ENDEN, FRAGMENTE, FUNDTEXTE, GESPRAECHE, ORTE, REGIONEN, REGENTEN,
    REVIERWELT, REVIERREGELN, STUECK, WANDERFIGUREN, nachMetern, regionsMasse } = await ladeSpielinhalte();
  const { BEWOHNER_AN } = await import('../src/bewohner/gang.js');
  const bestand = await ladeBestand();
  const regionen = ['oental', 'fahlmoos', ...(schalterAn('aschefeld', suche) ? ['aschefeld'] : [])];
  const auftraege = AUFTRAEGE.filter(a => regionen.includes(a.region));
  const je = new Map(auftraege.map(a => [a.id, a]));
  assert.equal(!!STUECK, schalterAn('stueck', suche));
  assert.deepEqual(AUFTRAEGE, STUECK ? [STUECK.auftrag, ...GRUNDBESTAND] : GRUNDBESTAND);
  assert.equal(je.size, auftraege.length);
  assert(endenAktiv(ENDEN, suche));
  assert.equal(ENDEN.ort.region, regionen.at(-1));
  const fundorte = new Set<string>(), enden = new Set<string>(), knoten = new Set<string>();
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
    for (const weg of ['reinigen', 'sieg', 'umschreiben'] as const) {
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
  const startstaende = anfaenge();
  for (const s of startstaende) spiele(s, 0);
  assert.equal(wege, startstaende.length * 3 ** regionen.length);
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
