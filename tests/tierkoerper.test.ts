/**
 * BRACHLAND — Tierkörper (D593), ohne Renderer und ohne Blender: der Bauplan `content/tierkoerper.json` für den
 * Feldkörper (`tools/tierkoerper.py`, `TIER_KOERPER=sdf`).
 *
 *  1. **Schema und Quellen:** jede Art valide (`Tierkoerper`), Quellen genannt (Massliteratur, Präparat, Seitenfoto),
 *     jede Begründung (`…Warum`, `warum`) vorhanden.
 *  2. **Skelett aus realen Massen:** Widerrist in der Spanne der Art (Rotfuchs 0,35–0,50 m), Knochenverhältnisse zum
 *     Oberarm wie am Präparat (± `pruefung.toleranz`), ausgenommen nur benannte Knochen; Gelenke über dem Boden, Zehen
 *     am Boden; Läufe als Ketten auf den Gelenkpunkten (die Landmarken des Kampfskeletts hängen daran).
 *  3. **Fell als Masse:** Fellmasse je Zone 1 mm bis 6 cm (Fuchs real 2–6 cm Haar, anliegend), Lunte dicker als der Rücken.
 *  4. **Formen:** jede Kette, auf die eine Form zeigt, existiert; Radien des glatten Minimums klein gegen die Form.
 *  5. **Messreferenz:** der Fotoumriss `tools/tierkoerper-umriss.json` ist ein geschlossenes Polygon mit Quelle und Lizenz.
 */
import { readFileSync } from 'node:fs';
import { Tierkoerper } from '../src/data/schema.js';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}
const abstand = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const roh = JSON.parse(readFileSync('content/tierkoerper.json', 'utf8'));
const r = Tierkoerper.safeParse(roh);
pruefe('Schema Tierkoerper', r.success, r.success ? '' : r.error.issues.slice(0, 3).map(i => `${i.path.join('.')} ${i.message}`).join('; '));
if (!r.success) { console.log(`\nTierkörper (D593): ${bestanden} bestanden, ${gefallen} gefallen`); process.exit(1); }
const D = r.data;

// 1. Quellen
for (const q of ['csanyi2023', 'praeparat', 'seitenfoto']) pruefe(`Quelle ${q}`, (D.quellen[q] ?? '').length > 20);
pruefe('Präparat frei lizenziert', /CC0|CC BY/.test(D.quellen.praeparat ?? ''));
pruefe('Seitenfoto frei lizenziert', /CC0|CC BY/.test(D.quellen.seitenfoto ?? ''));

const SPANNE: Record<string, [number, number]> = { spuerfuchs: [0.35, 0.50] };
for (const [art, A] of Object.entries(D.arten)) {
  // 2. Skelett
  const sp = SPANNE[art];
  if (sp) pruefe(`${art}: Widerrist in der Spanne der Art`, A.widerrist >= sp[0] && A.widerrist <= sp[1], `${A.widerrist}`);
  const P = A.skelett.punkte, K = A.skelett.knochen, px = A.skelett.praeparatPixel, tol = A.skelett.pruefung.toleranz;
  const ober = abstand(P[K.oberarm[0]], P[K.oberarm[1]]);
  for (const [k, [a, b]] of Object.entries(K)) {
    pruefe(`${art}: Knochen ${k} hat Punkte`, a in P && b in P);
    if (!(k in px) || A.skelett.pruefung.ausgenommen.includes(k)) continue;
    const soll = px[k] / px.oberarm, ist = abstand(P[a], P[b]) / ober;
    pruefe(`${art}: ${k} / Oberarm wie am Präparat (± ${tol * 100} %)`, Math.abs(ist / soll - 1) <= tol, `ist ${ist.toFixed(3)}, Präparat ${soll.toFixed(3)}`);
  }
  for (const k of A.skelett.pruefung.ausgenommen) pruefe(`${art}: Ausnahme ${k} begründet`, A.skelett.praeparatWarum.toLowerCase().includes(k));
  for (const [n, p] of Object.entries(P)) pruefe(`${art}: Gelenk ${n} über dem Boden`, p[2] > 0.005 && p[2] < A.widerrist * 1.2, `${p[2]}`);
  for (const z of ['zehe_v', 'zehe_h']) if (z in P) pruefe(`${art}: ${z} am Boden`, P[z][2] < 0.03);
  // Läufe: Ketten liegen auf den Gelenken (Landmarken des Kampfskeletts)
  const kette = (n: string) => A.ketten[n] as number[][];
  if (A.ketten.vl && A.ketten.hl) {
    const vl = kette('vl'), hl = kette('hl');
    for (const [i, g] of [[0, 'schulter'], [1, 'ellbogen'], [2, 'karpus']] as const) pruefe(`${art}: vl[${i}] = ${g}`, abstand(vl[i], P[g]) < 0.002);
    for (const [i, g] of [[0, 'huefte'], [1, 'knie'], [3, 'sprung']] as const) pruefe(`${art}: hl[${i}] = ${g}`, abstand(hl[i], P[g]) < 0.002);
    pruefe(`${art}: Läufe links (y > 0), rechts wird gespiegelt`, [...vl, ...hl].every(p => p[1] > 0.02));
  }
  // 3. Fell
  for (const z of A.fell.zonen) pruefe(`${art}: Fellmasse ${z.name} in 0–6 cm`, z.dicke >= 0 && z.dicke <= 0.06);
  const ruecken = A.fell.zonen.find(z => z.name === 'Rücken');
  const lunte = A.fell.teile.schwanz;
  if (ruecken && lunte) pruefe(`${art}: Lunte trägt mehr Fell als der Rücken`, lunte.mitte > ruecken.dicke);
  pruefe(`${art}: Halskrause dicker als Kopf`, (A.fell.zonen.find(z => z.name === 'Halskrause')?.dicke ?? 0) > (A.fell.zonen.find(z => z.name === 'Kopf')?.dicke ?? 1));
  // 4. Formen
  for (const f of A.formen) {
    if (typeof f.punkte === 'string') pruefe(`${art}: Form ${f.name} → Kette ${f.punkte}`, f.punkte in A.ketten);
    pruefe(`${art}: Form ${f.name} weich, nicht verschmiert (k ≤ 5 cm)`, f.k <= 0.05);
  }
  pruefe(`${art}: Nahtstellen Achsel, Kniefalte, Halsansatz`, ['achsel', 'kniefalte', 'halsansatz'].every(s => s in A.naht.stellen));
}

// 5. Messreferenz
const U = JSON.parse(readFileSync('tools/tierkoerper-umriss.json', 'utf8'));
pruefe('Umriss: Quelle mit Lizenz', /CC BY|CC0/.test(U.quelle));
pruefe('Umriss: Polygon mit ≥ 20 Punkten', Array.isArray(U.umriss) && U.umriss.length >= 20);
pruefe('Umriss: Boden unter Rückenlinie', U.boden_y > U.ruecken_y);
pruefe('Umriss: Pfote vorn im Bild', U.pfote_vorn_x > 0 && U.umriss.some((p: number[]) => Math.abs(p[0] - U.pfote_vorn_x) < 60));

console.log(`\nTierkörper (D593): ${bestanden} bestanden, ${gefallen} gefallen`);
if (gefallen) process.exit(1);
