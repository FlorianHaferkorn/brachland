/**
 * BRACHLAND — Glanz der Teil-Axt (D598, Flo 06.12.2026: „zu matt und knetig“): der Atlas `public/material/waffenteile-axt-*`
 * gegen die Werte in `tools/waffenstoffe.py` `stahl_teil` und die Regeln aus `docs/referenz/REFERENZ_WAFFEN.md`.
 *
 * Gelesen wird die ausgelieferte Karte (WebP über sharp), Zonen aus der Maske (R Nähe zur Schneide, G ≥ 0,25 Stahl):
 *  - Format: Farbe/Normal/Rauheit 2048², Maske 1024² (R13: Texel ≤ 0,9 mm im Spiel statt 1,7 mm);
 * *  - Schliffband (R ≥ 0,5): Rauheit Median 0,15–0,30 (blank, Flo); Stahl im 0,1-Perzentil nicht unter 0,13 (keine Spiegel, R4);
 *  - Kopfkörper (R < 0,45): Median 0,35–0,55 (Zunder/Patina halbmatt), Streuung σ ≥ 0,06 (Glanzlichter streuen, kein
 *    gleichmässiges Matt), höchstens 20 % über 0,60 (nicht flächig 0,6+);
 *  - Feinstruktur: Hochpass der Albedo (L*, Gauss σ ≈ 2,4 px) im Kopf ≥ 1,0 und der Normalkarte ≥ 1,5° — Struktur auf Lesegrösse,
 *    gemessen statt Rauschen; Obergrenze gegen Pixelrauschen (ADR-0018 „kein Mikrorauschen“): der Hochpass mit Box r 1
 *    (drei Durchgänge) höchstens 85 % des Hochpasses mit r 2 — weisses Pixelrauschen ergäbe 97 %, der D596-Atlas 72 %;
 *  - Shader: die Rauheitsschicht und die Waffenumgebung (nur Spiegelung) stehen in `src/kampf/teilwaffe.ts`.
 */
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

let bestanden = 0, gefallen = 0;
function pruefe(name: string, ok: boolean, hinweis = '') {
  if (ok) { bestanden++; return; }
  gefallen++;
  console.log(`  ✗ ${name}${hinweis ? ` — ${hinweis}` : ''}`);
}

const PFAD = 'public/material/waffenteile-axt-';
async function lies(name: string, groesse?: number) {
  let s = sharp(`${PFAD}${name}.webp`).removeAlpha();
  const meta = await sharp(`${PFAD}${name}.webp`).metadata();
  if (groesse) s = s.resize(groesse, groesse, { kernel: 'nearest' });
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  return { data, b: info.width, h: info.height, kanaele: info.channels, roh: meta.width ?? 0 };
}

const farbe = await lies('farbe'), normal = await lies('normal'), orm = await lies('orm');
const maskeRoh = await sharp(`${PFAD}maske.webp`).metadata();
pruefe('Farbe 2048²', farbe.b === 2048 && farbe.h === 2048, `${farbe.b}×${farbe.h}`);
pruefe('Normal 2048²', normal.b === 2048 && normal.h === 2048, `${normal.b}×${normal.h}`);
pruefe('Rauheit/Metall 2048²', orm.b === 2048 && orm.h === 2048, `${orm.b}×${orm.h}`);
pruefe('Maske 1024²', maskeRoh.width === 1024 && maskeRoh.height === 1024, `${maskeRoh.width}×${maskeRoh.height}`);
const N = orm.b;
const maske = await lies('maske', N);

const zone = { band: [] as number[], kopf: [] as number[] };
const istKopf = new Uint8Array(N * N);
const stahlWerte: number[] = [];
for (let i = 0; i < N * N; i++) {
  const r = maske.data[i * 3] / 255, g = maske.data[i * 3 + 1] / 255;
  if (g < 0.25) continue;
  const rau = orm.data[i * 3 + 1] / 255;
  stahlWerte.push(rau);
  if (r >= 0.5) zone.band.push(rau);
  else if (r < 0.45) { zone.kopf.push(rau); istKopf[i] = 1; }
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const sigma = (a: number[]) => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
pruefe('Schliffband und Kopf in der Karte', zone.band.length > 1000 && zone.kopf.length > 10000, `${zone.band.length} / ${zone.kopf.length}`);
const stahlMin = [...stahlWerte].sort((x, y) => x - y)[Math.floor(stahlWerte.length * 0.001)];   // 0,1-Perzentil: einzelne Randtexel (WebP, Lanczos) zählen nicht
const mb = median(zone.band), mk = median(zone.kopf), sk = sigma(zone.kopf);
const ueber060 = zone.kopf.filter(x => x > 0.6).length / zone.kopf.length;
pruefe('Schliffband blank: Rauheit Median 0,15–0,30', mb >= 0.15 && mb <= 0.30, mb.toFixed(3));
pruefe('kein Spiegel: Stahl (0,1-Perzentil) nicht unter 0,13', stahlMin >= 0.13 - 1 / 255, stahlMin.toFixed(3));
pruefe('Kopf halbmatt: Median 0,35–0,55', mk >= 0.35 && mk <= 0.55, mk.toFixed(3));
pruefe('Kopf streut: σ ≥ 0,06', sk >= 0.06, sk.toFixed(3));
pruefe('Kopf nicht flächig 0,6+: ≤ 20 % über 0,60', ueber060 <= 0.2, `${(ueber060 * 100).toFixed(1)} %`);

// Feinstruktur (Hochpass), Box-Unschärfe als Gauss-Näherung (drei Durchgänge)
function weich(src: Float32Array, r: number): Float32Array {
  let a = Float32Array.from(src), b = new Float32Array(src.length);   // Kopie: die Durchgänge schreiben abwechselnd in beide Puffer
  for (let d = 0; d < 3; d++) {
    for (const quer of [true, false]) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let s = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = quer ? x + k : x, yy = quer ? y : y + k;
          if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          s += a[yy * N + xx]; n++;
        }
        b[y * N + x] = s / n;
      }
      [a, b] = [b, a];
    }
  }
  return a;
}
const lstern = new Float32Array(N * N), neig = new Float32Array(N * N);
for (let i = 0; i < N * N; i++) {
  const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const Y = 0.2126 * lin(farbe.data[i * 3]) + 0.7152 * lin(farbe.data[i * 3 + 1]) + 0.0722 * lin(farbe.data[i * 3 + 2]);
  lstern[i] = Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
  const nx = normal.data[i * 3] / 127.5 - 1, ny = normal.data[i * 3 + 1] / 127.5 - 1, nz = normal.data[i * 3 + 2] / 127.5 - 1;
  neig[i] = Math.atan2(Math.hypot(nx, ny), Math.max(nz, 1e-3)) * 180 / Math.PI;
}
// drei Box-Durchgänge: Varianz je Durchgang ((2r+1)² − 1)/12 → r 2 ≈ Gauss σ 2,4 px, r 1 ≈ σ 1,4 px
const hp = (feld: Float32Array, r: number) => { const w = weich(feld, r); let s = 0, n = 0; for (let i = 0; i < N * N; i++) if (istKopf[i]) { s += (feld[i] - w[i]) ** 2; n++; } return Math.sqrt(s / n); };
const hpL4 = hp(lstern, 2), hpL1 = hp(lstern, 1), hpN4 = hp(neig, 2);
pruefe('Feinstruktur Albedo im Kopf (Hochpass L*) ≥ 1,0', hpL4 >= 1.0, hpL4.toFixed(2));
pruefe('Feinstruktur Normalkarte im Kopf (Hochpass) ≥ 1,5°', hpN4 >= 1.5, `${hpN4.toFixed(2)}°`);
pruefe('kein Mikrorauschen: Hochpass r 1 ≤ 85 % von r 2 (weisses Rauschen 97 %, D596 72 %)', hpL1 <= 0.85 * hpL4, `${hpL1.toFixed(2)} / ${hpL4.toFixed(2)}`);

// D599: ORM-Rot trägt die Kante (gebacken, `KanteMaske`) — am Stahl nur an Kanten hoch, sonst nahe 0
{
  const kanten: number[] = [];
  for (let i = 0; i < N * N; i++) if (maske.data[i * 3 + 1] / 255 >= 0.25) kanten.push(orm.data[i * 3] / 255);
  const s = kanten.sort((x, y) => x - y), p = (q: number) => s[Math.floor(s.length * q)];
  pruefe('Kantenkarte (ORM-Rot): Stahl im Median < 0,25, p99 > 0,4', p(0.5) < 0.25 && p(0.99) > 0.4, `Median ${p(0.5).toFixed(2)}, p99 ${p(0.99).toFixed(2)}`);
}
const quelle = readFileSync('src/kampf/teilwaffe.ts', 'utf8');
pruefe('Shader: Kante aus ORM-Rot, Meisterstück, Federstahl und Härtling getrennt (D599)', quelle.includes('texture2D(roughnessMap, vRoughnessMapUv).r') && quelle.includes('uMeister') && quelle.includes('tFeder') && quelle.includes('tMuschel'));
pruefe('Shader: Rauheitsschicht D598', quelle.includes('TEILSTOFF_RAUHEIT') && quelle.includes('clamp(0.43 + (roughnessFactor - 0.45) * 0.9, 0.32, 0.55)'));
pruefe('Shader: Waffenumgebung nur als Spiegelung', quelle.includes('iblIrradiance *= 1.0 - uNurGlanz'));
pruefe('Szene setzt die Waffenumgebung ohne scene.environment', readFileSync('src/scenes/RegionsSzene.tsx', 'utf8').includes('<WaffenUmgebung s={s} />'));

console.log(`teilglanz: ${bestanden} bestanden, ${gefallen} gefallen — Band ${mb.toFixed(2)}, Kopf ${mk.toFixed(2)} ± ${sk.toFixed(2)}, `
  + `> 0,6: ${(ueber060 * 100).toFixed(0)} %, Hochpass L* ${hpL4.toFixed(2)} (1 px ${hpL1.toFixed(2)}), Normal ${hpN4.toFixed(2)}°`);
if (gefallen) process.exit(1);
