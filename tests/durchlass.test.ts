/** D1821: Der Durchlass am Wehr ist begehbar, sobald Wassertiefe mal Tempo unter 1 m²/s liegt; vorher trägt die Strömung die Figur mit, niemand sitzt fest. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { baueWehrziel } = await import('../src/world/wehrziel.js'), { baueWehrhuette, raeumeHuette } = await import('../src/world/wehrhuette.js');
const { treibholz, treibholzSperren } = await import('../src/world/treibholz.js'), { BRUCH, welslager, WELSFELD, leibsperren } = await import('../src/world/welslang.js'), { baueKollision } = await import('../src/spieler/kollision.js'), { driftSchritt } = await import('../src/spieler/wegphysik.js');
const { anfangsstand, FELDOFFEN, FELDSTROM, FLUTPEGEL, zieheFlutpegel } = await import('../src/world/flutpegel.js'), { durchlassBegehbar, durchlasslast, durchlassstrom, HALT } = await import('../src/world/durchlass.js'), { SCHWIMMEN_AB, SCHWIMMEN_TEMPO, WATEN_TEMPO } = await import('../src/spieler/tempo.js');
const lies = (p: string) => JSON.parse(readFileSync(p, 'utf8')), region = lies('content/regions/oental.json'), welt = entpackeWelt(lies('public/world/oental.json').welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), plan = feld.staubecken!.plan, W = plan.wehr!, H = W.ziel!.huette!, ort = welslager(feld)!, [X, Y, Z] = ort, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const kollision = baueKollision([], welt, feld.breiteMeter, feld.tiefeMeter, undefined, false, [], new Map([[H.gebaeude, baueWehrhuette(feld)!.koerper]]));
kollision.ergaenze(treibholzSperren(feld, raeumeHuette(feld, treibholz(feld, WELSFELD)))); kollision.ergaenze(baueWehrziel(feld)!.sperren); const leib = kollision.ergaenze(leibsperren(ort));
const leer = () => { FLUTPEGEL.fill(0); FELDOFFEN.fill(0); FELDSTROM.fill(0); };

/** Pegel und Menge `bis` Sekunden nach dem Fallen des Flussvaters. */
function stand(bis: number) { leer(); const s = anfangsstand(false); for (let t = 0; t < bis; t += .1) zieheFlutpegel(s, .1, true, plan.auslauf!, W.weite); return s; }
/** Eine Figur, die nach `wohin` will; dieselbe Reihenfolge wie im Spiel. Ohne Ziel lässt sie sich treiben. */
function figur(x: number, z: number, wohin: readonly [number, number] | null, sekunden: number, s: ReturnType<typeof anfangsstand>) {
  const aus: [number, number] = [0, 0], sog = { x: 0, z: 0 }, dt = 1 / 30; let getragen = 0, t = 0;
  for (; t < sekunden; t += dt) {
    zieheFlutpegel(s, dt, true, plan.auslauf!, W.weite);
    const tief = feld.wasserTiefe(x, z), schwimmt = tief >= SCHWIMMEN_AB, y = schwimmt ? boden(x, z) + tief - 1.2 : boden(x, z); let dx = 0, dz = 0;
    if (wohin) { const l = Math.hypot(wohin[0] - x, wohin[1] - z); if (l < .5) break; const v = (schwimmt ? SCHWIMMEN_TEMPO : WATEN_TEMPO) * dt; dx = (wohin[0] - x) / l * v; dz = (wohin[1] - z) / l * v; }
    if (durchlassstrom(x - X, y - Y, z - Z, tief, aus)) { driftSchritt(sog, aus, dt); dx += sog.x * dt; dz += sog.z * dt; getragen += dt; } else sog.x = sog.z = 0;
    [x, z] = kollision.schiebeRaus(x + dx, z + dz, y);
  }
  return { x, z, t, getragen };
}

test('Begehbar wird er aus Tiefe mal Tempo, rund drei Minuten nach dem Fallen, nach dem Laden sofort', t => {
  t.after(leer); leer(); const s = anfangsstand(false); let frei = 0, uhr = 0, last = 0;
  for (; uhr < 600 && !frei; uhr += .1) { zieheFlutpegel(s, .1, true, plan.auslauf!, W.weite); last = Math.max(last, durchlasslast()); if (uhr > BRUCH.bricht + 1 && durchlassBegehbar()) frei = uhr; }
  t.diagnostic(`frei nach ${frei.toFixed(0)} s, See noch ${(plan.auslauf!.tiefe - FLUTPEGEL[1]).toFixed(2)} m über dem Bach, Spitze ${last.toFixed(1)} m²/s`);
  assert(last > 5 && frei > 120 && frei < 240, `${frei}`); for (; uhr < 900; uhr += .1) { zieheFlutpegel(s, .1, true, plan.auslauf!, W.weite); assert(durchlassBegehbar()); }
  leer(); zieheFlutpegel(anfangsstand(true), .1, true, plan.auslauf!, W.weite); assert(durchlassBegehbar() && FLUTPEGEL[1] > 2); assert.equal(HALT.schwimmt, SCHWIMMEN_AB);
});

test('Aus dem Tal kommt vorher niemand durch, danach jeder, in beide Richtungen', t => {
  t.after(leer); const see = [X - 6, Z] as const, tal = [X + 12, Z + 1.5] as const; for (const h of leib) h.x = 1e9;
  for (const ab of [40, 60, 80]) { const e = figur(tal[0], tal[1], see, 12, stand(ab)); t.diagnostic(`ab ${ab} s aus dem Tal: nach 12 s bei x ${(e.x - X).toFixed(1)}, getragen ${e.getragen.toFixed(1)} s`); assert(e.x > X - .7, `ab ${ab} s: ${e.x - X}`); }
  for (const [von, nach] of [[tal, see], [see, tal]] as const) { const e = figur(von[0], von[1], nach, 40, stand(200)); t.diagnostic(`nach 200 s: ${e.t.toFixed(0)} s, Rest ${Math.hypot(e.x - nach[0], e.z - nach[1]).toFixed(1)} m`); assert(Math.hypot(e.x - nach[0], e.z - nach[1]) < 1 && !e.getragen); }
});

test('Wer sich treiben lässt, kommt frei: durch das Feld ins Tal oder ans Ufer, nie in eine Falle', t => {
  t.after(leer); let durch = 0, n = 0;
  for (let dx = -14; dx <= -2; dx += 3) for (let dz = -9; dz <= 9; dz += 3) { if (feld.wasserTiefe(X + dx, Z + dz) < .3) continue; const [x0, z0] = kollision.schiebeRaus(X + dx, Z + dz, boden(X + dx, Z + dz)); n++;
    const s = stand(37), e = figur(x0, z0, null, 120, s); if (e.x > X + 2) durch++; const merke = [FLUTPEGEL[1], s.uhr] as const; let weit = 0;
    for (let w = 0; w < 16 && weit < 3; w++) { FLUTPEGEL[1] = merke[0]; s.uhr = merke[1]; const a = w * Math.PI / 8, f = figur(e.x, e.z, [e.x + 30 * Math.cos(a), e.z + 30 * Math.sin(a)], 12, s); weit = Math.max(weit, Math.hypot(f.x - e.x, f.z - e.z)); }
    assert(weit >= 3, `${dx}/${dz} sitzt fest bei ${(e.x - X).toFixed(1)}/${(e.z - Z).toFixed(1)}: ${weit.toFixed(1)} m`); }
  t.diagnostic(`${durch} von ${n} gehen durch das Feld`); assert(n > 8 && durch > 0);
});

test('Hütte, Fund und Ufer bleiben die ganze Zeit ausserhalb des Sogs', t => {
  t.after(leer); const aus: [number, number] = [0, 0], orte: [string, number, number][] = [['Tür', X + H.vorn - 1.4, H.tuer.z], ['Treppe', X + H.vorn - H.podest.tief - .8, H.tuer.z - 2.6], ['Fund', ...(plan.fund as [number, number])]];
  for (const ab of [28, 40, 60, 90, 130]) { stand(ab); for (const [name, x, z] of orte) { const tief = feld.wasserTiefe(x, z), y = boden(x, z) + Math.max(0, tief - 1.2), zieht = durchlassstrom(x - X, y - Y, z - Z, tief, aus); if (zieht) t.diagnostic(`${name} nach ${ab} s: ${Math.hypot(...aus).toFixed(2)} m/s bei ${tief.toFixed(1)} m`); assert(!zieht || Math.hypot(...aus) < SCHWIMMEN_TEMPO * .6, `${name} nach ${ab} s`); } }
});
