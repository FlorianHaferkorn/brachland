/**
 * BRACHLAND — Tierleben (D591), ohne Renderer: Atmung, Schwanz als Federkette, Ohren, Leerlauf, LOD.
 *
 *  1. **Atmung:** Ruherate je Art wie in `content/tierleben.json`, nach Galopp schneller und tiefer, klingt über die
 *     Erholung wieder ab; Hub bleibt in den Grenzen der Tiefe × Lesbarkeit; Einatmen kürzer als Ausatmen.
 *  2. **Schwanz:** hängt in Ruhe auf dem Ruhewinkel (Fuchs-Lunte im Bogen, nicht waagerecht), hebt sich bei Erregung,
 *     schwingt nach einem Halt nach (Spitze weiter als Wurzel) und kommt zur Ruhe; die Wende lenkt ihn seitlich aus.
 *  3. **Leerlauf:** dieselbe Saat, dieselbe Folge; Ereignisse nur, wenn das Tier ruhig steht; jedes vorgesehene
 *     Ereignis kommt vor.
 *  4. **LOD:** Umschalten nach Bildhöhe, Hysterese ohne Flackern.
 *  5. **Nur Darstellung:** Die Eingabe wird nicht verändert.
 */
import { Tierschicht, TIERLEBEN, atemForm, lodStufe, bildPixel, type TierEingabe, type TierAusgabe } from '../src/figur/tierleben.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

const DT = 1 / 60;
const ruhe = (): TierEingabe => ({ dt: DT, tempo: 0, laengs: 0, quer: 0, kampf: false, erregung: 0, gangPhase: null });

/** Läuft `sek` Sekunden mit der Eingabe `e(t)` und gibt alle Ausgaben zurück. */
function lauf(s: Tierschicht, sek: number, e: (t: number) => TierEingabe = ruhe): TierAusgabe[] {
  const aus: TierAusgabe[] = [];
  for (let i = 0; i < Math.round(sek / DT); i++) aus.push(s.schritt(e(i * DT)));
  return aus;
}

/** Atemzüge je Sekunde: Maxima des Hubs zählen. */
function rate(a: TierAusgabe[]): number {
  let n = 0;
  for (let i = 1; i < a.length - 1; i++) if (a[i].atemHub > a[i - 1].atemHub && a[i].atemHub >= a[i + 1].atemHub && a[i].atemHub > 1e-4) n++;
  return n / (a.length * DT);
}

const galopp = (t: number): TierEingabe => ({ ...ruhe(), tempo: 9, gangPhase: (t * 2.5) % 1, erregung: 0.8 });

for (const art of Object.keys(TIERLEBEN.arten)) {
  const W = TIERLEBEN.arten[art];
  const L = TIERLEBEN.lesbarkeit;

  // 1. Atmung in Ruhe.
  {
    const s = new Tierschicht(TIERLEBEN, art, 7);
    lauf(s, 5);
    const a = lauf(s, 60);
    const r = rate(a);
    pruefe(`${art}: Ruherate ${r.toFixed(2)} Hz ≈ ${W.atem.ruheHz}`, Math.abs(r - W.atem.ruheHz) < 0.05);
    const max = Math.max(...a.map(x => x.atemHub)), min = Math.min(...a.map(x => x.atemHub));
    pruefe(`${art}: Ruhehub ${(max * 1000).toFixed(1)} mm ≈ Tiefe × Lesbarkeit`, Math.abs(max - W.atem.ruheTiefe * L) < W.atem.ruheTiefe * 0.05 && min >= 0);
  }
  // … nach Galopp schneller und tiefer, dann abklingend.
  {
    const s = new Tierschicht(TIERLEBEN, art, 7);
    lauf(s, 20, galopp);
    const nach = lauf(s, 6);
    const rNach = rate(nach), hubNach = Math.max(...nach.map(x => x.atemHub));
    pruefe(`${art}: nach Galopp Rate ${rNach.toFixed(2)} Hz deutlich über Ruhe`, rNach > W.atem.ruheHz * 1.8);
    pruefe(`${art}: nach Galopp tiefer`, hubNach > W.atem.ruheTiefe * L * 1.2);
    pruefe(`${art}: Hub nie über Lasttiefe × Lesbarkeit`, nach.every(x => x.atemHub <= W.atem.lastTiefe * L + 1e-9));
    const a0 = nach[nach.length - 1].anstrengung;
    lauf(s, 90);
    const spaet = lauf(s, 30);
    const a1 = spaet[spaet.length - 1].anstrengung;
    pruefe(`${art}: Anstrengung klingt ab (${a0.toFixed(2)} → ${a1.toFixed(2)})`, a1 < a0 * 0.1);
    pruefe(`${art}: zwei Minuten danach wieder Ruherate`, Math.abs(rate(spaet) - W.atem.ruheHz) < 0.08);
  }

  // 2. Schwanz in Ruhe: hängt auf dem Ruhewinkel, nicht waagerecht.
  {
    const s = new Tierschicht(TIERLEBEN, art, 3);
    const a = lauf(s, 8);
    const end = a[a.length - 1];
    pruefe(`${art}: Schwanz hängt in Ruhe`, end.schwanzNick.every((g, i) => Math.abs(g - W.schwanz.ruheGrad[i]) < 3), end.schwanzNick.map(g => g.toFixed(0)).join(','));
    pruefe(`${art}: Schwanz nicht waagerecht`, Math.max(...end.schwanzNick) > 30);
    // Erregung hebt ihn.
    const e = lauf(s, 4, () => ({ ...ruhe(), erregung: 1 }));
    const g = e[e.length - 1].schwanzNick;
    pruefe(`${art}: Erregung hebt den Schwanz`, g[0] < end.schwanzNick[0] - 5 * Math.sign(W.schwanz.ruheGrad[0] - W.schwanz.erregtGrad[0]) && g[0] < W.schwanz.ruheGrad[0]);
  }
  // Nachschwingen beim Halt: harte Bremsung, dann Stand.
  {
    const s = new Tierschicht(TIERLEBEN, art, 3);
    lauf(s, 4, t => ({ ...ruhe(), tempo: 4, gangPhase: (t * 2) % 1 }));
    const brems = lauf(s, 0.4, () => ({ ...ruhe(), tempo: 2, laengs: -10 }));
    const nach = lauf(s, 6);
    const n = W.schwanz.glieder.length;
    const auslenk = (i: number) => Math.max(...brems.concat(nach.slice(0, 60)).map(x => Math.abs(x.schwanzNick[i] - W.schwanz.ruheGrad[i])));
    pruefe(`${art}: Halt lenkt die Spitze aus (${auslenk(n - 1).toFixed(0)}°)`, auslenk(n - 1) > 5);
    pruefe(`${art}: Spitze schwingt weiter als die Wurzel`, n === 1 || auslenk(n - 1) > auslenk(0));
    const ende = nach[nach.length - 1];
    pruefe(`${art}: Schwanz kommt zur Ruhe`, ende.schwanzNick.every((g, i) => Math.abs(g - W.schwanz.ruheGrad[i]) < 2));
    pruefe(`${art}: Gelenkanschläge`, brems.concat(nach).every(x => x.schwanzNick.every(g => g >= -90 && g <= 120)));
  }
  // Wende: Querbeschleunigung nach links → Schwanz schwingt nach rechts (aussen).
  {
    const s = new Tierschicht(TIERLEBEN, art, 3);
    const w = lauf(s, 0.5, () => ({ ...ruhe(), tempo: 5, quer: 8 }));
    const n = W.schwanz.glieder.length;
    pruefe(`${art}: Wende lenkt seitlich aus (nach aussen)`, w[w.length - 1].schwanzGier[n - 1] < -0.5);
  }

  // 3. Leerlauf mit Saat.
  {
    const a = lauf(new Tierschicht(TIERLEBEN, art, 42), 120).map(x => x.ereignis);
    const b = lauf(new Tierschicht(TIERLEBEN, art, 42), 120).map(x => x.ereignis);
    const c = lauf(new Tierschicht(TIERLEBEN, art, 43), 120).map(x => x.ereignis);
    pruefe(`${art}: gleiche Saat, gleiche Folge`, a.every((x, i) => x === b[i]));
    pruefe(`${art}: andere Saat, andere Folge`, a.some((x, i) => x !== c[i]));
    const kinds = new Set(a.concat(lauf(new Tierschicht(TIERLEBEN, art, 5), 300).map(x => x.ereignis)).filter(Boolean));
    const soll = Object.entries(W.leerlauf.gewichte).filter(([k, v]) => v > 0 && (k !== 'ohr' || W.ohren)).map(([k]) => k);
    pruefe(`${art}: jedes Leerlauf-Ereignis kommt vor`, soll.every(k => kinds.has(k as never)), [...kinds].join(','));
    const lauft = lauf(new Tierschicht(TIERLEBEN, art, 42), 60, t => ({ ...ruhe(), tempo: 3, gangPhase: t % 1 }));
    pruefe(`${art}: kein Leerlauf im Lauf`, lauft.every(x => x.ereignis === null));
    const kampf = lauf(new Tierschicht(TIERLEBEN, art, 42), 60, () => ({ ...ruhe(), kampf: true, erregung: 1 }));
    pruefe(`${art}: kein Leerlauf im Kampf`, kampf.every(x => x.ereignis === null));
    const kopf = lauf(new Tierschicht(TIERLEBEN, art, 42), 120);
    pruefe(`${art}: Kopf bewegt sich im Leerlauf`, Math.max(...kopf.map(x => Math.abs(x.kopfNick))) > 3);
  }

  // 5. Eingabe bleibt unverändert.
  {
    const e = { ...ruhe(), tempo: 5, laengs: 2, quer: 1, kampf: true, erregung: 0.5, gangPhase: 0.3 };
    const kopie = JSON.stringify(e);
    new Tierschicht(TIERLEBEN, art, 1).schritt(e);
    pruefe(`${art}: Eingabe unverändert`, JSON.stringify(e) === kopie);
  }
}

// Atemform: Einatmen kürzer als Ausatmen, Maximum am Ende des Einatmens.
{
  const ein = 0.4;
  pruefe('Atemform: 0 am Anfang, 1 nach dem Einatmen', Math.abs(atemForm(0, ein)) < 1e-9 && Math.abs(atemForm(ein, ein) - 1) < 1e-9);
  pruefe('Atemform: stetig über die Periode', Math.abs(atemForm(0.9999, ein)) < 1e-3);
}

// 4. LOD mit Hysterese.
{
  const { pixel, hysterese } = TIERLEBEN.lod;
  const h = 1.6, fov = 50, bild = 1080;
  let stufe: 0 | 1 = 0;
  const wechsel: number[] = [];
  for (let d = 2; d <= 30; d += 0.05) { const neu = lodStufe(stufe, h, d, fov, bild, pixel, hysterese); if (neu !== stufe) wechsel.push(d); stufe = neu; }
  pruefe('LOD: weit weg LOD1', stufe === 1);
  pruefe('LOD: genau ein Wechsel beim Entfernen', wechsel.length === 1, String(wechsel));
  const dWeg = wechsel[0];
  pruefe('LOD: Wechsel unter der Schwelle', bildPixel(h, dWeg, fov, bild) < pixel);
  wechsel.length = 0;
  for (let d = 30; d >= 2; d -= 0.05) { const neu = lodStufe(stufe, h, d, fov, bild, pixel, hysterese); if (neu !== stufe) wechsel.push(d); stufe = neu; }
  pruefe('LOD: nah wieder LOD0', stufe === 0 && wechsel.length === 1);
  pruefe('LOD: Hysterese (zurück erst näher)', wechsel[0] < dWeg - 0.3);
  // Pendeln an der Schwelle: kein Flackern.
  let s2: 0 | 1 = 0, n = 0;
  for (let i = 0; i < 200; i++) { const d = dWeg + Math.sin(i) * 0.2; const neu = lodStufe(s2, h, d, fov, bild, pixel, hysterese); if (neu !== s2) n++; s2 = neu; }
  pruefe('LOD: kein Flackern an der Schwelle', n <= 1);
}

console.log(`\nTierleben (D591): ${bestanden} bestanden, ${gefallen} gefallen`);
if (gefallen) process.exit(1);
