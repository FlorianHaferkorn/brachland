/**
 * BRACHLAND — Regenten durchspielen (D905): ein Bot mit menschlicher Reaktion gegen jeden Regenten.
 *
 * Wie `tools/kampfbot.ts`, aber für Gegner mit mehreren Schlägen und Phasen. Er liest die Ansage, rollt zum Einschlag
 * hin (mit Fehler), tritt aus dem Wasser, wenn der Schlag nur dort trifft, und schlägt, solange nichts kommt und die
 * Ausdauer für eine Rolle bleibt. Mit Flasche trinkt er unter halbem Leben, wenn der Regent offen steht.
 *
 *   npx tsx tools/regentsim.ts [kämpfe=300] [regent]
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Regent, Regentenkampf } from '../src/data/schema.js';
import { SCHRITT, SPIELERIN, blickAuf, frei, naechsterSchlag, puffere, ruesteAus, setzeBlockAn, loeseBlock, type WaffenArt } from '../src/kampf/echtzeit.js';
import { amKoerper, baueRegentenkampf, simuliereRegent } from '../src/spiel/regentenkampf.js';
import { PROFILE, type Profil } from './kampfbot.js';
import oekonomie from '../content/oekonomie.json';

const lies = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'));
export const REGENTEN = ['flussvater', 'brutmutter', 'werksleib'] as const;
export const ladeRegent = (id: string) => ({ regent: Regent.parse(lies(`content/regenten/${id}.json`)), daten: Regentenkampf.parse(lies(`content/regentenkampf/${id}.json`)) });

const GEHEN = 4.5, TRINKDAUER = 1;
export interface Regentenergebnis { sieg: boolean; zeit: number; phase: number; erlitten: number; schluecke: number; rest: number; einschlaege: Record<string, number>; ansagen: Record<string, number> }

export function regentenkampf(id: string, waffe: WaffenArt, p: Profil, saat: number, schluecke = 0, geladen = ladeRegent(id), /** Wo er im Wasser steht; ohne Angabe der Bach: rund vier Meter breit, der Regent liegt der Länge nach darin (Achse 0 = −z). */ imWasser: (x: number, z: number) => boolean = x => Math.abs(x) < 2.1): Regentenergebnis {
  let a = (saat * 7919) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = (s: number) => s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const winkel = r() * 2 * Math.PI, { welt: w, lauf: l } = baueRegentenkampf(geladen.daten, geladen.regent, { x: 0, z: 0, achse: 0 },
    { x: -Math.sin(winkel) * 12, z: -Math.cos(winkel) * 12, blick: 0 }, saat);
  const s = w.spielerin, g = w.gegner[0];
  ruesteAus(s, waffe);
  const zaehle = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
  const einschlaege: Record<string, number> = {}, ansagen: Record<string, number> = {};
  let t = 0, rolleUm = Infinity, blockUm = Infinity, gesehenUm = Infinity, flieht = false, erlitten = 0, trinkt = 0, uebrig = schluecke, seite = 1;
  const gehe = (dx: number, dz: number, weit = Infinity) => { const d = Math.hypot(dx, dz) || 1, v = Math.min(GEHEN * SCHRITT, weit); s.x += dx / d * v; s.z += dz / d * v; };
  while (t < 300 && s.phase !== 'gefallen' && g.phase !== 'gefallen') {
    const { rand, px, pz } = amKoerper(l, g, s.x, s.z), dx = px - s.x, dz = pz - s.z;
    const droht = g.phase === 'vorlauf' && t >= gesehenUm;
    const offen = g.phase === 'betaeubt' ? (g.betaeubtFuer ?? g.werte.betaeubt) - g.zeit : g.phase === 'erholung' && !g.folge.length ? g.schlag.erholung - g.zeit : 0;
    if (trinkt > 0) {
      trinkt -= SCHRITT;
      if (trinkt <= 0) s.leben = Math.min(s.werte.lebenMax, s.leben + oekonomie.flasche.staerke.start * s.werte.lebenMax);
    } else if (t >= blockUm) {
      if (s.phase !== 'block') { s.blick = blickAuf(s.x, s.z, g.x, g.z); setzeBlockAn(s); }
      if (g.phase !== 'vorlauf' && g.phase !== 'aktiv') { loeseBlock(s); blockUm = Infinity; }
    } else if (t >= rolleUm) {
      const d = Math.hypot(dx, dz) || 1; seite = -seite;
      puffere(s, 'rolle', -dz / d * seite, dx / d * seite); rolleUm = Infinity;
    } else if (droht && flieht && frei(s)) gehe(s.x || 1, 0);
    else if (droht) { /* warten auf den Einschlag */ }
    else if (uebrig > 0 && frei(s) && s.leben < 0.5 * s.werte.lebenMax && offen > TRINKDAUER + 0.1) { trinkt = TRINKDAUER; uebrig--; }
    else if (frei(s) || s.phase === 'erholung') {
      const schwer = naechsterSchlag(s, 'schwer').schlag, art = offen > schwer.vorlauf + Math.max(0, rand - schwer.reichweite * 0.9) / GEHEN + 0.05 && g.phase === 'betaeubt' ? 'schwer' as const : 'leicht' as const;
      const hieb = naechsterSchlag(s, art).schlag, reich = hieb.reichweite * 0.9;
      if (frei(s)) s.blick = blickAuf(s.x, s.z, px, pz);
      if (rand > reich) { if (frei(s)) gehe(dx, dz, rand - reich + 0.05); }
      else if (s.ausdauer.wert - hieb.kosten >= s.werte.rolle.kosten) puffere(s, art);
    }
    const { treffer, ereignisse } = simuliereRegent(w, l, SCHRITT, { imWasser });
    for (const e of ereignisse) if (e.art === 'ansage' && l.laufend) {
      zaehle(ansagen, e.move);
      gesehenUm = t + Math.max(0.12, p.reaktion + normal(p.streuung));
      const h = l.laufend, patzt = r() < p.patzer;
      const trifft = Math.hypot(s.x - g.x, s.z - g.z) - s.werte.radius <= h.schlag.reichweite + 0.5;
      flieht = !!h.daten.nurImWasser && !patzt;
      const einschlag = t + e.dauer + normal(p.streuung) + (patzt ? 0.25 : 0);
      if (!trifft || flieht) continue;
      if (patzt && r() < 0.5) continue;
      if (p.parade && !h.schlag.durch) blockUm = Math.max(gesehenUm, einschlag - 0.07);
      else rolleUm = Math.max(gesehenUm, einschlag - 0.1);
    }
    for (const e of treffer) if (e.auf === s.id && e.schaden > 0) { erlitten += e.schaden; trinkt = 0; zaehle(einschlaege, l.laufend?.daten.move ?? '?'); }
    // Ein Nachschlag kommt ohne neue Ansage: Er sieht den Arm noch einmal hochgehen.
    if (g.phase === 'vorlauf' && g.zeit <= SCHRITT + 1e-9 && g.schlag !== g.werte.schlag) {
      const um = t + g.schlag.vorlauf - 0.1 + normal(p.streuung) + (r() < p.patzer ? 0.25 : 0);
      if (p.parade && !g.schlag.durch) blockUm = um + 0.03; else rolleUm = um;
    }
    t += SCHRITT;
  }
  return { sieg: g.phase === 'gefallen', zeit: t, phase: l.phase + 1, erlitten, schluecke: schluecke - uebrig, rest: s.leben, einschlaege, ansagen };
}

export const WAFFENARTEN = ['klinge', 'axt', 'speer'] as const;
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const n = Number(process.argv[2] ?? 300), je = { ohne: 0, mit: oekonomie.flasche.schlucke.start };
  console.log(`${n} Kämpfe je Zeile, Spielerin ${SPIELERIN.lebenMax} Leben, Flasche ${je.mit} Schlucke`);
  for (const id of REGENTEN.filter(r => !process.argv[3] || r === process.argv[3])) {
    const g = ladeRegent(id), ein: Record<string, number> = {}, an: Record<string, number> = {};
    for (const waffe of WAFFENARTEN) for (const p of PROFILE) {
      const lauf = (s: number) => Array.from({ length: n }, (_, i) => regentenkampf(id, waffe, p, i + 1, s, g));
      const o = lauf(je.ohne), m = lauf(je.mit), quote = (e: Regentenergebnis[]) => `${Math.round(e.filter(x => x.sieg).length / n * 100)} %`.padStart(5);
      const zeiten = m.filter(x => x.sieg).map(x => x.zeit).sort((a, b) => a - b), patt = m.filter(x => !x.sieg && x.rest > 0).length;
      for (const x of [...o, ...m]) { for (const [k, v] of Object.entries(x.einschlaege)) ein[k] = (ein[k] ?? 0) + v; for (const [k, v] of Object.entries(x.ansagen)) an[k] = (an[k] ?? 0) + v; }
      console.log(`${id.padEnd(11)}${waffe.padEnd(7)}${p.name.padEnd(11)} ohne ${quote(o)}  mit ${quote(m)}  Median ${(zeiten[zeiten.length >> 1] ?? NaN).toFixed(0).padStart(4)} s  Phase bei Niederlage ${(m.filter(x => !x.sieg).reduce((a, x) => a + x.phase, 0) / Math.max(1, m.filter(x => !x.sieg).length)).toFixed(1)}  Patt ${patt}`);
    }
    console.log(`  Ansagen/Treffer: ${Object.keys(an).map(k => `${k} ${an[k]}/${ein[k] ?? 0}`).join(', ')}`);
  }
}
