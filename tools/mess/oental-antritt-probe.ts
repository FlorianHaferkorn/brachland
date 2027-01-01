/** G-146. CPU-Probe des Fußwegs vom regulären Lehrstart zum Wehr. Aus dem Repo-Wurzelordner starten. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import routendaten from './oental-antritt-punkte.json';
import type { BufferGeometry } from 'three';
import type { GepackteWelt, Weltdaten } from '../../src/world/osm.js';

export type Punkt = readonly [x: number, z: number];
const tastweite = 1.4;
export const distanz = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lies = (pfad: string): unknown => JSON.parse(readFileSync(pfad, 'utf8'));

let geteilteWelt: ReturnType<typeof baueOentalAntritt> | undefined;
/** Einmal je Prozess gebaut (D880): Die Welt hängt nur von Dateien im Repo ab, `trittnetze` meldet sich selbst wieder ab. */
export const ladeOentalAntritt = () => geteilteWelt ??= baueOentalAntritt();

async function baueOentalAntritt() {
  // D538-Weltstandard aktivieren, bevor die szenenabhängigen Module geladen werden.
  Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1' + (process.argv.includes('--becken') || process.env.BECKEN ? '&staubecken=1' : '') + (process.env.WEHRZIEL ? '&flut=1&welslang=1&wehrziel=1' : '')), configurable: true });
  const { entpackeWelt, fahrbahnbreite } = await import('../../src/world/osm.js');
  const { baueHoehenfeld, hoeheAufFlaeche, aufsatzboden, baueKachelraster, KACHEL } = await import('../../src/world/lod.js');
  const { baueTerrain } = await import('../../src/world/terrain.js');
  const { lageDerKlause } = await import('../../src/world/biberklause.js');
  const { hofbauLagen, mitHofterrassen } = await import('../../src/world/hofbau.js');
  const { abflussGrasmaske, abflussRelief } = await import('../../src/world/hausabfluss.js');
  const { istMilbingerRegion } = await import('../../src/world/milbingersubstanz.js');
  const { baueFeldwegrelief } = await import('../../src/world/feldwegrelief.js');
  const { baueStrassenwuchsfeld } = await import('../../src/world/strassenwuchs.js');
  const { baueQuerschnittGrasmaske, querschnittFreihaltung } = await import('../../src/world/strassenquerschnitt.js');
  const { propsWieSzene } = await import('../../src/world/szenenprops.js');
  const { baueKollision } = await import('../../src/spieler/kollision.js');
  const { verteileKreaturen } = await import('../../src/world/vorkommen.js');
  const { berichtigeHeimatplaetze } = await import('../../src/world/heimatplatz.js');
  const { regionaleVorkommen, vorkommenSaatId } = await import('../../src/world/vorkommen-id.js');
  const { wildZustand } = await import('../../src/spiel/heilung.js');
  const { wildbegegnungsArt } = await import('../../src/kampf/gegnerregister.js');
  // Nur im Inhaltslader statische Vite-Globs durch dieselben lokalen JSON-Dateien auflösen.
  const hook = registerHooks({
    load(url, kontext, weiter) {
      const modul = weiter(url, kontext);
      if (!url.endsWith('/src/data/inhalte.ts')) return modul;
      const quelle = typeof modul.source === 'string' ? modul.source : new TextDecoder().decode(modul.source ?? undefined);
      const source = quelle.replace(/import\.meta\.glob\((['"])([^'"]+)\/\*\.json\1,\s*\{[^}]+\}\)/g,
        (_: string, _quote: string, pfad: string) => {
          const ordner = new URL(pfad + '/', url);
          const namen = readdirSync(ordner).filter(name => name.endsWith('.json')).sort();
          return 'JSON.parse(' + JSON.stringify(JSON.stringify(Object.fromEntries(namen.map(name =>
            [pfad + '/' + name, JSON.parse(readFileSync(new URL(name, ordner), 'utf8'))])))) + ')';
        });
      return { ...modul, source };
    },
  });
  const [{ restHindernisse, verteileSiedlungsreste }, { ORTE, FRAGMENTE, REGIONEN, REGENTEN, STREUNENDE, nachMetern }, { baueStrassenkulissen }] =
    await Promise.all([
      import('../../src/world/siedlungsreste.js'),
      import('../../src/data/inhalte.js'),
      import('../../src/world/strassenkulisse.js'),
    ]).finally(() => hook.deregister());
  const { baueAbsetzbecken, beckenPropHoehe } = await import('../../src/world/absetzbecken.js');
  const { baueWegKachel, zerlegeBaender } = await import('../../src/world/baender.js');
  const { lehrbeginn } = await import('../../src/spiel/lehrstrecke.js');
  const { trittflaeche } = await import('../../src/world/trittflaeche.js');
  const { wegTest } = await import('../../src/world/props.js');

  const welt = entpackeWelt((lies('public/world/oental.json') as { welt: GepackteWelt | Weltdaten }).welt);
  const region = REGIONEN.get('oental');
  const fragment = FRAGMENTE.get('absetzbecken');
  const flussvater = REGENTEN.get('flussvater');
  assert(region && fragment && flussvater);
  const rohfeld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
  const punkt = (latlon: Punkt) => nachMetern(latlon, welt.bbox);
  const hoefe = hofbauLagen(region.id, welt, aufsatzboden(rohfeld));
  const klause = lageDerKlause(welt.bbox, rohfeld);
  const abfluss = istMilbingerRegion(welt) ? abflussRelief : undefined;
  const terrassen = mitHofterrassen(rohfeld, hoefe);
  const ortsfeld = { ...terrassen, feinrelief: !klause ? abfluss : {
    umfasst: (x: number, z: number, r: number) => klause.relief.umfasst(x, z, r) || !!abfluss?.umfasst(x, z, r),
    versatz: (x: number, z: number) => klause.relief.umfasst(x, z, 0) ? klause.relief.versatz(x, z) : abfluss?.versatz(x, z) ?? 0,
  } };
  const strassen = region.strassenkulisse;
  const wegdaten = strassen?.flatMap(teil => teil.wege) ?? [];
  const basis = { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(wegdaten.map(w => w.osmWeg)), false) };
  const orte = [...ORTE.values()].filter(o => o.region === region.id);
  const fund = punkt(fragment.ort);
  const bewohnt = orte.filter(o => o.art === 'bewohner' || o.art === 'zuflucht').map(o => punkt(o.ort));
  const wuchs = baueStrassenwuchsfeld(welt, strassen, bewohnt);
  const masken = wegdaten.flatMap(({ osmWeg, querschnitt }) => {
    if (!querschnitt) return [];
    const weg = welt.wege.find(w => w.quelle?.osmId === osmWeg);
    return weg ? [querschnittFreihaltung(weg.punkte.map(punkt), querschnitt, fahrbahnbreite(weg))] : [];
  });
  if (abfluss) masken.push(abflussGrasmaske());
  const maske = baueQuerschnittGrasmaske(masken);
  const daecher = lies('public/world/oental-lod2.json') as (Weltdaten['gebaeude'][number]['lod2'] | null)[];
  const becken = baueAbsetzbecken(basis, welt, fund);
  assert(becken.status === 'ok', 'Reguläres Absetzbecken ist nicht konstruierbar.');
  const feld = becken.vorher.feld;
  const props = propsWieSzene(welt, baueTerrain(welt), basis, maske?.enthaelt,
    daecher.length === welt.gebaeude.length ? daecher : undefined, hoefe, wuchs).filter(p => {
    const y = beckenPropHoehe(p, basis, becken.vorher, becken.notwendig);
    if (y === undefined) return false;
    p.position[1] = y;
    if (!klause) return true;
    const [x, , z] = p.position;
    if (klause.freihalten(x, z)) return false;
    if (p.art !== 'laubbaum' && p.art !== 'nadelbaum') return true;
    const [u, v] = klause.lokal(x, z);
    return !(Math.abs(u) < 3.05 && v > 0 && v < 8.5);
  });
  maske?.textur.dispose();
  // D1786: mit `WEHRZIEL=1` stehen Betonwehr, kleine Hütte, Treibholz und der Leib im Durchlass wie in der Szene.
  const { baueWehrhuette, raeumeHuette } = await import('../../src/world/wehrhuette.js'), huette = process.env.WEHRZIEL ? baueWehrhuette(feld) : undefined;
  const kollision = baueKollision(props, welt, basis.breiteMeter, basis.tiefeMeter, undefined, false, undefined,
    huette && new Map([[feld.staubecken!.plan.wehr!.ziel!.huette!.gebaeude, huette.koerper]]));
  if (huette) {
    const { treibholz, treibholzSperren } = await import('../../src/world/treibholz.js'), { baueWehrziel } = await import('../../src/world/wehrziel.js'), { leibsperren, WELSFELD, welslager } = await import('../../src/world/welslang.js');
    kollision.ergaenze(treibholzSperren(feld, raeumeHuette(feld, treibholz(feld, WELSFELD)))); kollision.ergaenze(baueWehrziel(feld)!.sperren); kollision.ergaenze(leibsperren(welslager(feld)!));
    trittflaeche(feld).anmelden([huette.tritt], true);
  }
  kollision.ergaenze(restHindernisse(verteileSiedlungsreste(region.id, welt, basis, kollision)));
  if (klause) kollision.ergaenze(klause.sperren);
  const lehrstart = lehrbeginn(region.id, new URL('http://localhost/'), true);
  assert(lehrstart);
  const anker = (id: string): Punkt => {
    const ort = ORTE.get(id)?.ort ?? FRAGMENTE.get(id)?.ort ?? REGENTEN.get(id)?.ort;
    assert(ort, id);
    return punkt(ort);
  };
  const weltfragmente = [...FRAGMENTE.values()].filter(f => f.region === region.id)
    .map(f => ({ id: f.id, punkt: punkt(f.ort) }));
  function pruefeOrtsradius(id: string, halt: Punkt) {
    const ort = orte.find(o => o.id === id);
    if (!ort) return undefined;
    const anker = punkt(ort.ort);
    const winkel = (ort.blick ?? 0) * Math.PI / 180;
    const gang = ort.gang ?? 0;
    const gegangenerPunkt: Punkt = [anker[0] - Math.sin(winkel)*gang, anker[1] - Math.cos(winkel)*gang];
    const maxTagsueber = Math.max(distanz(halt, anker), distanz(halt, gegangenerPunkt));
    return { maxTagsueber, abendsAndererOrt: ort.abends };
  }
  const strassendaten = new Map(wegdaten.map(w => [w.osmWeg, w] as const));
  const wegprobe = wegTest(welt, feld, false);
  const basisHoehe = (p: Punkt) => hoeheAufFlaeche(feld, ...p);
  const schub = (p: Punkt) => distanz(p, kollision.schiebeRaus(...p));
  const wasserTiefe = (p: Punkt) => feld.wasserTiefe(...p);
  const trittBoden = trittflaeche(feld);
  const trittHoehe = (p: Punkt) => trittBoden.hoehe(...p);
  const kacheln = baueKachelraster(feld);
  const raster = welt.aufloesung - 1;
  const wild = regionaleVorkommen(berichtigeHeimatplaetze(verteileKreaturen(welt, STREUNENDE.filter(k => region.kreaturen.includes(k.id)),
    (i, j) => [(j/raster-.5)*feld.breiteMeter, (i/raster-.5)*feld.tiefeMeter],
    (x, z) => hoeheAufFlaeche(feld, x, z), feld.breiteMeter, feld.tiefeMeter), welt, feld), region.id)
    .filter(v => wildbegegnungsArt(v.kreatur, 'oental',
      wildZustand(vorkommenSaatId(v.id), flussvater.befall, false) === 'befallen', false, false));
  function segmentAbstand([x,z]: Punkt, [ax,az]: Punkt, [bx,bz]: Punkt) {
    const dx = bx-ax, dz = bz-az;
    const t = Math.max(0, Math.min(1, ((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-ax-t*dx, z-az-t*dz);
  }
  const kampfkontakte = (punkte: readonly Punkt[]) => wild.flatMap(v => {
    const [x,,z] = v.position;
    let abstand = Infinity;
    for (const [i, ende] of punkte.slice(1).entries())
      abstand = Math.min(abstand, segmentAbstand([x,z], punkte[i], ende));
    // Normale Begegnung bei 4,5 m. Ein Wildtier kann sich zuvor bis etwa 13 m vom Spawn entfernen.
    return abstand <= 17.5 ? [{ id: v.id, art: v.kreatur, punkt: [x,z], abstand }] : [];
  }).sort((a,b) => a.abstand - b.abstand);
  const kampfkorridorFrei = (start: Punkt, ziel: Punkt, abstand: number) => !wild.some(({position:[x,,z]}) =>
    segmentAbstand([x,z], start, ziel) < abstand);

  function trittnetze(punkte: readonly Punkt[]) {
    const satz = zerlegeBaender(welt, feld, strassendaten, bewohnt, false, true);
    const netze: BufferGeometry[] = [];
    // Die Stützpunkte liegen höchstens 50 m auseinander. 80 m um jeden Punkt
    // schließen auch seitlich berührte Kacheln und das vorausgetastete Gefälle ein.
    for (const kachel of kacheln) {
      if (!punkte.some(p => distanz(p, kachel.mitte) <= 80 + KACHEL / 2)) continue;
      const netz = baueWegKachel(feld, satz, kachel, 0, true, wuchs?.aufgabeFuer);
      if (netz) netze.push(netz);
    }
    const kulissen = baueStrassenkulissen(welt, feld, strassen ?? [], wuchs);
    const oberseiten = kulissen.flatMap(k => k.gruppe.children.flatMap(o =>
      'geometry' in o && o.name === 'Vermessener Straßenkörper' ? [o.geometry as BufferGeometry] : []));
    const ab = trittBoden.anmelden(netze), abKulissen = trittBoden.anmelden(oberseiten, true);
    return { bandnetze: netze.length, strassenkoerper: oberseiten.length, entsorge() {
      ab(); abKulissen();
      netze.forEach(n => n.dispose());
      kulissen.forEach(k => k.entsorge());
    } };
  }
  return { start: punkt(lehrstart.ort), blick: lehrstart.blick, anker, punkt, weltfragmente, pruefeOrtsradius, basisHoehe, trittHoehe, kampfkontakte, kampfkorridorFrei,
    schub, wildpunkte: wild.map(({ position: [x, , z] }): Punkt => [x, z]), halbB: feld.breiteMeter / 2, halbT: feld.tiefeMeter / 2,
    schiebeRaus: kollision.schiebeRaus, trifftKugel: kollision.trifftKugel, wasserTiefe, becken: feld.staubecken, istWeg: (p: Punkt) => wegprobe(...p), trittnetze };
}

export type OentalAntritt = Awaited<ReturnType<typeof ladeOentalAntritt>>;
export function messeOentalSegment(
  welt: OentalAntritt, a: Punkt, b: Punkt, puffer: number, schritt: number, tritt: boolean,
) {
  const meter = distanz(a, b);
  assert(meter > 0);
  const dx = (b[0] - a[0]) / meter, dz = (b[1] - a[1]) / meter;
  const punkt = (s: number, r: number): Punkt => [a[0] + dx*s - dz*r, a[1] + dz*s + dx*r];
  const hoehe = tritt ? welt.trittHoehe : welt.basisHoehe;
  const teilung = Math.ceil(meter / schritt);
  const spurenZahl = tritt ? 9 : 5;
  const spuren = puffer
    ? Array.from({ length: spurenZahl }, (_, i) => 2 * puffer * i / (spurenZahl - 1) - puffer)
    : [0];
  let schub = 0, tiefe = 0, steil = 0, trittHub = 0, wegMeter = 0, watMeter = 0;
  let engstelle: Punkt | undefined;
  for (let i=0; i<=teilung; i++) {
    const s = meter*i/teilung;
    if (i<teilung) {
      const mitte = punkt(s + meter/(2*teilung), 0);
      if (welt.istWeg(mitte)) wegMeter += meter/teilung;
      if (welt.wasserTiefe(mitte) >= 0.30) watMeter += meter/teilung;
    }
    for (const r of spuren) {
      const p = punkt(s, r);
      const korr = welt.schub(p);
      if (korr > schub) { schub = korr; engstelle=p; }
      tiefe = Math.max(tiefe, welt.wasserTiefe(p));
      const y = hoehe(p);
      if (tritt) trittHub = Math.max(trittHub, y - welt.basisHoehe(p));
      const vorn = Math.min(meter, s + tastweite);
      if (vorn-s > .45) steil = Math.max(steil, Math.abs(hoehe(punkt(vorn, r)) - y) / (vorn-s));
    }
  }
  return { meter, schub, tiefe, steil, trittHub, wegMeter, watMeter, engstelle };
}

function alsPunkt(p: number[]): Punkt {
  assert(p.length === 2 && p.every(Number.isFinite));
  return [p[0], p[1]];
}

export const oentalAntritt = {
  region: routendaten.region,
  start: alsPunkt(routendaten.start),
  blick: routendaten.blick,
  bisWehr: routendaten.bisWehr,
  punkte: routendaten.punkte.map(alsPunkt),
  halte: routendaten.halte,
  abschnitte: routendaten.abschnitte.map(a => ({
    ...a, anker: alsPunkt(a.anker), punkte: routendaten.punkte.slice(a.von, a.bis+1).map(alsPunkt),
  })),
};

export function pruefeOentalAntritt(welt: OentalAntritt) {
  const netze = welt.trittnetze(oentalAntritt.abschnitte.flatMap(a => a.punkte));
  const geprueft = new Set<string>();
  let letztePosition: Punkt = welt.start;
  try {
    const abschnitte = oentalAntritt.abschnitte.map(a => {
      assert(a.punkte.length >= 2 && distanz(letztePosition, a.punkte[0]) < 0.001, a.id);
      const ende = a.punkte.at(-1)!;
      letztePosition = ende;
      const segmente = a.punkte.slice(1).map((b, i) => messeOentalSegment(welt, a.punkte[i], b, 0.95, 0.25, true));
      const funde: { id: string; segment: number; punkt: Punkt }[] = [];
      for (const [i, b] of a.punkte.slice(1).entries()) {
        const [x,z] = a.punkte[i];
        const anz = Math.ceil(distanz(a.punkte[i], b));
        for (let j=0; j<=anz; j++) {
          const p: Punkt = [x+(b[0]-x)*j/anz, z+(b[1]-z)*j/anz];
          for (const f of welt.weltfragmente) {
            if (geprueft.has(f.id) || distanz(f.punkt, p) > 9) continue;
            geprueft.add(f.id);
            funde.push({ id: f.id, segment: i+1, punkt: p });
          }
        }
      }
      const engstellen = segmente.flatMap((s, i) => s.schub > .01 || s.tiefe >= 1.35 || s.steil >= Math.tan(40*Math.PI/180)
        ? [{ zwischen: [a.punkte[i], a.punkte[i+1]], ...s }] : []);
      const summe = (k: 'meter' | 'wegMeter' | 'watMeter') => segmente.reduce((n, s) => n+s[k],0);
      const maximum = (k: 'schub' | 'tiefe' | 'steil' | 'trittHub') => Math.max(...segmente.map(s => s[k]));
      const echterAnker = a.art === 'weg' ? a.anker : welt.anker(a.id);
      return {
        etappe: a.etappe, id: a.id, art: a.art, ende, ausloeserRadius: a.ausloeserRadius, restabstand: distanz(ende, echterAnker),
        meter: summe('meter'), wegMeter: summe('wegMeter'), watMeter: summe('watMeter'),
        ortsgang: a.art === 'ort' ? welt.pruefeOrtsradius(a.id, ende) : undefined, schub: maximum('schub'), tiefe: maximum('tiefe'),
        hangGrad: Math.atan(maximum('steil'))*180/Math.PI, trittHub: maximum('trittHub'), funde, kampfkontakte: welt.kampfkontakte(a.punkte), engstellen,
      };
    });
    return { start: welt.start, blick: welt.blick, bandnetze: netze.bandnetze, strassenkoerper: netze.strassenkoerper, abschnitte };
  } finally { netze.entsorge(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(pruefeOentalAntritt(await ladeOentalAntritt()), null, 2));
