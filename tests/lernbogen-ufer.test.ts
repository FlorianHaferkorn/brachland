/** D1554. LOD0-Lot mit den Stromvektoren der Physikprobe und das Ersatzfeld vor der Kachelfreigabe. */
import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?lernbogen=1&weltlook=1&physik=1'), configurable: true,
});
const { Region, LernbogenDaten } = await import('../src/data/schema.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelraster, hoeheAufFlaeche, aufsatzboden, KACHEL } = await import('../src/world/lod.js');
const { zerlegeBaender, baueWasserKachel, baueWegKachel, baueFallKachel } = await import('../src/world/baender.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { hofbauLagen, mitHofterrassen } = await import('../src/world/hofbau.js');
const { baueWasserlot, trittflaeche } = await import('../src/world/trittflaeche.js');
const { baueKollision } = await import('../src/spieler/kollision.js');
const { propsWieSzene } = await import('../src/world/szenenprops.js');
const { baueTerrain } = await import('../src/world/terrain.js');
const { WATEN_AB, WATEN_TEMPO, WATEN_JE_SEK, SCHWIMMEN_AB, SCHWIMMEN_TEMPO, SCHWIMMEN_JE_SEK, BEWEGUNG } =
  await import('../src/spieler/tempo.js');
const { AUSDAUER_MAX } = await import('../src/spieler/ausdauer.js');
const { STEIGUNG_MAX, TAST_WEITE } = await import('../src/spieler/klettern.js');
const { baueLernbogen } = await import('../src/spiel/lernbogen.js');
const { WEG } = await import('../src/spiel/lehrstrecke.js');
const { tastenVon } = await import('../src/spieler/eingabe.js');

const lies = (pfad: string) => JSON.parse(readFileSync(pfad + '.json', 'utf8'));
const welt = entpackeWelt(lies('public/world/oental').welt);
const region = Region.parse(lies('content/regions/oental'));
const { weiher } = LernbogenDaten.parse(lies('content/strecken/weg-nach-brannburg/lernbogen'));
const strassen = new Map(region.strassenkulisse?.flatMap(s => s.wege.map(w => [w.osmWeg, w] as const)));
const roh = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen);
const hoefe = hofbauLagen(region.id, welt, aufsatzboden(roh));
const ortsfeld = mitHofterrassen(roh, hoefe);
const feld = { ...ortsfeld, feldwegrelief: baueFeldwegrelief(welt, ortsfeld, new Set(strassen.keys()), false) };
const satz = zerlegeBaender(welt, feld, strassen, undefined, false, true);
const [ux, uz] = weiher.ufer, [wx, wz] = weiher.wende;
const laenge = Math.hypot(wx - ux, wz - uz), dx = (wx - ux) / laenge, dz = (wz - uz) / laenge;
const blick = Math.atan2(-dx, -dz);
const kacheln = baueKachelraster(feld).filter(({ mitte: [x, z] }) =>
  [...weiher.zugang, weiher.ufer].some(([a, b]) => Math.hypot(x - a, z - b) < KACHEL + laenge));
const tritt = trittflaeche(feld), h = tritt.hoehe;
tritt.anmelden(kacheln.map(k => baueWegKachel(feld, satz, k, 0, true)).filter(g => g !== null));
const lot = baueWasserlot(kacheln.flatMap(k => [baueWasserKachel(feld, satz, k, 0), baueFallKachel(feld, satz, k, 0)])
  .filter(g => g !== null), (x, z) => hoeheAufFlaeche(feld, x, z));
const [sued, west, nord, ost] = welt.bbox;
const meter = ([lat, lon]: number[]): [number, number] =>
  [((lon - west) / (ost - west) - .5) * feld.breiteMeter, ((nord - lat) / (nord - sued) - .5) * feld.tiefeMeter];
const remise = meter(WEG.stationen.find(s => s.id === weiher.station)!.ort);

test('Von der Remise um das Haus zum Weiher, Hin- und Rückweg ohne Sprung oder Klettern', () => {
  const props = propsWieSzene(welt, baueTerrain(welt), feld, undefined, undefined, hoefe);
  const kollision = baueKollision(props, welt, feld.breiteMeter, feld.tiefeMeter);
  const weg = [remise, ...weiher.zugang, weiher.ufer, weiher.wende];
  for (let i = 1; i < weg.length; i++) {
    const [a, b] = weg[i - 1], vx = weg[i][0] - a, vz = weg[i][1] - b;
    const strecke = Math.hypot(vx, vz), n = Math.ceil(strecke * 10);
    const tx = vx / strecke * TAST_WEITE, tz = vz / strecke * TAST_WEITE;
    for (let j = 0; j <= n; j++) {
      const x = a + j / n * vx, z = b + j / n * vz;
      deepStrictEqual(kollision.schiebeRaus(x, z, h(x, z)), [x, z], 'Hindernis bei ' + [x, z]);
      for (const vor of [-1, 1]) {
        const anstieg = h(x + vor * tx, z + vor * tz) - h(x, z);
        ok(anstieg / TAST_WEITE <= STEIGUNG_MAX, 'Hang bei ' + [x, z]);
      }
      if (i < weg.length - 1) ok(Math.max(feld.wasserTiefe(x, z), lot(x, z, h(x, z))?.watTiefe ?? 0) < SCHWIMMEN_AB);
    }
  }
});

test('Schräg ins Wasser und zurück, keine Drift, flacher Anstieg, Reserve auch neben der Linie', () => {
  // Prüfsetzungen: alle 0,25 m quer, 400 gleiche Wege pro Spur, Neigung über 10 cm.
  const n = 400;
  for (let q = -.5; q <= .5; q += .25) {
    let steil = 0, quer = 0;
    const tiefen = [[], []] as number[][];
    for (let i = 0; i <= n; i++) {
      const x = ux + dx * laenge * i/n + q * dz, z = uz + dz * laenge * i/n - q * dx;
      const l = lot(x, z, h(x, z));
      if (l && l.watTiefe > 0) deepStrictEqual(l.strom, [0, 0]);
      tiefen[0].push(l?.watTiefe ?? 0);
      tiefen[1].push(feld.wasserTiefe(x, z));
      const anstieg = (a: number, b: number) => Math.abs(h(x + .05*a, z + .05*b) - h(x - .05*a, z - .05*b)) / .1;
      const s = anstieg(dx, dz), t = anstieg(-dz, dx);
      steil = Math.max(steil, Math.atan(s) * 180/Math.PI);
      quer = Math.max(quer, Math.atan(t) * 180/Math.PI);
      ok(Math.hypot(s, t) < STEIGUNG_MAX);
    }
    ok(steil < 16 && quer < 32, 'Neigung in Grad ' + [steil, quer]);
    for (const tief of tiefen) {
      equal(tief[0], 0);
      ok(tief[n/2] >= WATEN_AB && tief[n/2] < SCHWIMMEN_AB);
      ok(tief[n] >= SCHWIMMEN_AB);
      let waten = 0, schwimmen = 0;
      for (const d of tief.slice(1)) {
        if (d >= SCHWIMMEN_AB) schwimmen += laenge/n;
        else if (d >= WATEN_AB) waten += laenge/n;
      }
      const dauer = 2 * schwimmen / SCHWIMMEN_TEMPO;
      const kosten = dauer * SCHWIMMEN_JE_SEK + 2 * waten / WATEN_TEMPO * WATEN_JE_SEK;
      ok(kosten < AUSDAUER_MAX && dauer < BEWEGUNG.kaelte.sinktNach);
      if (!q) console.log({ steil, quer, tiefe: [tief[0], tief[n/2], tief[n]], waten, schwimmen, dauer, kosten });
    }
  }
});

test('Ein Hinweis nach dem anderen, zurück an Land endet die Übung', () => {
  const b = baueLernbogen(region.id, meter)!;
  const hinweis = (x: number, z: number, g = blick) => {
    const p = { x, z }, tiefe = lot(x, z, h(x, z))?.watTiefe ?? 0;
    b.wasserprobe(p, g, tiefe >= SCHWIMMEN_AB ? 'schwimmen' : tiefe >= WATEN_AB ? 'waten' : tiefe ? 'uebergang' : 'land');
    return b.zeichen(b.probe(p), a => tastenVon(a)[0].replace(/^Key/, ''), true);
  };
  equal(hinweis(...remise, 0), 'W Weiher');
  equal(hinweis(ux, uz), 'W Waten');
  equal(hinweis(ux, uz, 0), 'Q Drehen');
  equal(hinweis(ux, uz, blick + .2), 'E Drehen');
  equal(hinweis(ux, uz), 'W Waten');
  equal(hinweis((ux + wx)/2, (uz + wz)/2), 'W Schwimmen');
  equal(hinweis(wx, wz), 'S Ausstieg');
  equal(hinweis((ux + wx)/2, (uz + wz)/2), 'S Ausstieg');
  equal(hinweis(ux, uz), '');
  equal(hinweis(...remise), '');
});
