/**
 * BRACHLAND — die Karte als Flurkarte in Tinte (D573, A-29 (2): „handgezeichnetes Blatt“; D574: von Hand gemalte
 * Karten)
 *
 * Zeichnet dieselben Weltdaten wie `karte.ts` (das bleibt unverändert und wird nur gelesen), aber wie ein
 * Vermessungsblatt auf Papier: **Tinte auf transparentem Grund** — das Papier liegt darunter im DOM (`Menue.tsx`).
 * Höhenlinien alle 20 m aus dem Höhenraster (Marching Squares), jede fünfte kräftiger; Wald als Baumzeichen,
 * Gebüsch als Punkte, Moor als Riedstriche, Fels als Schraffur — alle an einem festen Raster mit Versatz aus der
 * Zelle (Seed, nie gespeichert); Wasserflächen als blasse Lasur mit Uferlinie, Bäche als Linie; breite Wege als
 * Doppellinie (das Innere ausgespart, das Papier scheint durch), schmale gestrichelt; Gebäude als gefüllte Grundrisse.
 * Kein Farbbild der Biome mehr: Die Karte zeigt Gelände und Wege, keine Beute (wie `karte.ts`).
 *
 * **Herkunft in der Welt** (D578): eine alte Flurkarte aus der Zeit vor dem Kollaps, gedruckt in Tinte, wie sie in
 * einer Amtsstube oder einem Hof im Tal überdauert hat — und darauf die **Nachträge in Bleistift** dessen, der sie trägt:
 * der eigene Standort als Kreis **ohne** Blickrichtung (A-29 (2)), besuchte Orte und Zufluchten mit Namen in
 * Handschrift, gelesene Fundstücke als Kreuz, das verfolgte Ziel gestrichelt umkreist. Gedruckt ist das Gelände von
 * damals; was heute stimmt, steht nur in Bleistift. Der gewählte Eintrag der Liste bekommt einen Ring in Messing
 * (Bedienung, kein Teil der Karte). Keine Signalfarbe.
 */
import type { Weltdaten, Biom } from '../world/osm.js';
import { regionsMasse } from '../data/inhalte.js';
import { weltZuKarte, type Kartenmarke } from './karte.js';

const TINTE = '#2b2418';
const BRAUN = 'rgba(118, 78, 40, ';
const WASSER = '#3d5260';
const MESSING = '#a07a36';
/** Bleistift der Nachträge: Graphit, etwas glänzend-grau gegen die braunschwarze Drucktinte. */
const GRAPHIT = '#47464a';

/** Deterministischer Versatz je Zelle, 0…1 — dieselbe Karte bei jedem Öffnen. */
function zufall(i: number, j: number, k: number): number {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Höhenlinien aus dem Raster: Segmente je Zelle für jede Stufe zwischen den Ecken. */
function hoehenlinien(ctx: CanvasRenderingContext2D, h: number[][], zelle: number, abstand: number, haupt: number) {
  const n = h.length;
  const duenn = new Path2D(), dick = new Path2D();
  const punkt = (x: number, y: number) => [x * zelle + zelle / 2, y * zelle + zelle / 2] as const;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = h[j][i], b = h[j][i + 1], c = h[j + 1][i + 1], d = h[j + 1][i];
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) continue;
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
      for (let L = Math.ceil(lo / abstand) * abstand; L < hi; L += abstand) {
        const p: (readonly [number, number])[] = [];
        // Kanten: oben a–b, rechts b–c, unten d–c, links a–d.
        if ((a - L) * (b - L) < 0) p.push(punkt(i + (L - a) / (b - a), j));
        if ((b - L) * (c - L) < 0) p.push(punkt(i + 1, j + (L - b) / (c - b)));
        if ((d - L) * (c - L) < 0) p.push(punkt(i + (L - d) / (c - d), j + 1));
        if ((a - L) * (d - L) < 0) p.push(punkt(i, j + (L - a) / (d - a)));
        const ziel = Math.round(L) % haupt === 0 ? dick : duenn;
        for (let k = 0; k + 1 < p.length; k += 2) { ziel.moveTo(p[k][0], p[k][1]); ziel.lineTo(p[k + 1][0], p[k + 1][1]); }
      }
    }
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = `${BRAUN}0.32)`; ctx.lineWidth = 0.8; ctx.stroke(duenn);
  ctx.strokeStyle = `${BRAUN}0.55)`; ctx.lineWidth = 1.3; ctx.stroke(dick);
}

/** Gelände-Zeichen je Biom an einem groben Raster (alle `schritt` Zellen), versetzt aus der Zelle. */
function zeichen(ctx: CanvasRenderingContext2D, biome: Biom[][], zelle: number, schritt: number, s: number) {
  const n = biome.length;
  const baum = new Path2D(), punkte = new Path2D(), ried = new Path2D(), fels = new Path2D();
  for (let j = 0; j < n; j += schritt) {
    for (let i = 0; i < n; i += schritt) {
      const b = biome[j]?.[i];
      const x = (i + zufall(i, j, 1) * schritt) * zelle, y = (j + zufall(i, j, 2) * schritt) * zelle;
      if (b === 'wald') {
        const r = s * (0.85 + 0.4 * zufall(i, j, 3));
        baum.moveTo(x + r, y); baum.arc(x, y, r, 0, Math.PI * 2);
        baum.moveTo(x, y + r); baum.lineTo(x, y + r * 1.9);
      } else if (b === 'gebuesch') {
        punkte.moveTo(x + s * 0.45, y); punkte.arc(x, y, s * 0.45, 0, Math.PI * 2);
      } else if (b === 'moor') {
        ried.moveTo(x - s * 1.2, y); ried.lineTo(x + s * 1.2, y);
        ried.moveTo(x - s * 0.5, y - s * 0.9); ried.lineTo(x - s * 0.2, y);
        ried.moveTo(x + s * 0.5, y - s * 0.9); ried.lineTo(x + s * 0.2, y);
      } else if (b === 'fels') {
        fels.moveTo(x - s, y + s * 0.6); fels.lineTo(x, y - s * 0.8); fels.lineTo(x + s, y + s * 0.6);
      }
    }
  }
  ctx.lineWidth = Math.max(0.7, s * 0.28);
  ctx.strokeStyle = 'rgba(43, 36, 24, 0.55)'; ctx.stroke(baum);
  ctx.fillStyle = 'rgba(43, 36, 24, 0.45)'; ctx.fill(punkte);
  ctx.strokeStyle = 'rgba(61, 82, 96, 0.6)'; ctx.stroke(ried);
  ctx.strokeStyle = 'rgba(43, 36, 24, 0.45)'; ctx.stroke(fels);
}

/**
 * Die Flurkarte zeichnen. `kante` in Gerätepixeln. Gibt die Weltmasse zurück wie `zeichneKarte`.
 * Teuer (Höhenlinien über das ganze Raster, rund 50 ms) — der Aufrufer zeichnet sie einmal in ein eigenes Canvas.
 */
export function zeichneFlurkarte(
  ctx: CanvasRenderingContext2D, welt: Weltdaten, kante: number,
): { breiteMeter: number; tiefeMeter: number } {
  const { breite: breiteMeter, tiefe: tiefeMeter } = regionsMasse(welt.bbox);
  const n = welt.biome.length;
  const zelle = kante / n;
  const mass = kante / 600; // Strichstärken wachsen mit dem Blatt
  ctx.clearRect(0, 0, kante, kante);

  const [sued, west, nord, ost] = welt.bbox;
  const zuPixel = (lat: number, lon: number): [number, number] => [
    ((lon - west) / (ost - west)) * kante,
    ((nord - lat) / (nord - sued)) * kante,
  ];
  const linie = (pfad: Path2D, punkte: [number, number][]) => {
    punkte.forEach(([la, lo], k) => { const [x, y] = zuPixel(la, lo); if (k) pfad.lineTo(x, y); else pfad.moveTo(x, y); });
  };

  // Wasserflächen: blasse Lasur, darüber die Uferlinie.
  const wasser = new Path2D();
  for (const f of welt.flaechen) if (f.biom === 'wasser' && f.punkte.length > 2) { linie(wasser, f.punkte); wasser.closePath(); }
  ctx.fillStyle = 'rgba(70, 96, 112, 0.20)'; ctx.fill(wasser, 'evenodd');
  ctx.strokeStyle = WASSER; ctx.lineWidth = 1.1 * mass; ctx.stroke(wasser);

  hoehenlinien(ctx, welt.hoehen, zelle, 20, 100);
  zeichen(ctx, welt.biome, zelle, Math.max(2, Math.round(n / 110)), 2.6 * mass);

  // Bäche
  const baeche = new Path2D();
  for (const l of welt.linien) if (l.punkte.length > 1) linie(baeche, l.punkte);
  ctx.strokeStyle = WASSER; ctx.lineWidth = 1.3 * mass; ctx.lineJoin = 'round'; ctx.stroke(baeche);

  // Wege: breit als Doppellinie (Inneres ausgespart), mittel durchgezogen, schmal gestrichelt.
  const breit = new Path2D(), mittel = new Path2D(), schmal = new Path2D();
  for (const w of welt.wege) {
    if (w.punkte.length < 2) continue;
    linie(w.breite >= 5 ? breit : w.breite >= 3 ? mittel : schmal, w.punkte);
  }
  ctx.strokeStyle = TINTE;
  ctx.lineWidth = 3.4 * mass; ctx.stroke(breit);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineWidth = 1.6 * mass; ctx.stroke(breit);
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 1.1 * mass; ctx.stroke(mittel);
  ctx.setLineDash([3.5 * mass, 2.5 * mass]); ctx.lineWidth = 0.8 * mass; ctx.stroke(schmal); ctx.setLineDash([]);

  // Gebäude als gefüllte Grundrisse.
  const haeuser = new Path2D();
  for (const g of welt.gebaeude) if (g.punkte.length > 2) { linie(haeuser, g.punkte); haeuser.closePath(); }
  ctx.fillStyle = 'rgba(43, 36, 24, 0.78)'; ctx.fill(haeuser);

  // Blattrand: doppelte Linie, Nordpfeil, Massstab.
  ctx.strokeStyle = TINTE; ctx.lineWidth = 1.6 * mass;
  ctx.strokeRect(6 * mass, 6 * mass, kante - 12 * mass, kante - 12 * mass);
  ctx.lineWidth = 0.7 * mass;
  ctx.strokeRect(10 * mass, 10 * mass, kante - 20 * mass, kante - 20 * mass);
  const nx = kante - 34 * mass, ny = 30 * mass;
  ctx.beginPath(); ctx.moveTo(nx, ny - 14 * mass); ctx.lineTo(nx + 5 * mass, ny + 6 * mass); ctx.lineTo(nx, ny + 2 * mass);
  ctx.lineTo(nx - 5 * mass, ny + 6 * mass); ctx.closePath(); ctx.fillStyle = TINTE; ctx.fill();
  ctx.font = `${13 * mass}px "EB Garamond", Georgia, serif`; ctx.textAlign = 'center';
  ctx.fillText('N', nx, ny + 20 * mass);
  const meter = 500, laenge = (meter / breiteMeter) * kante, mx = 22 * mass, my = kante - 24 * mass;
  ctx.lineWidth = 1.2 * mass;
  ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + laenge, my);
  ctx.moveTo(mx, my - 4 * mass); ctx.lineTo(mx, my + 4 * mass); ctx.moveTo(mx + laenge, my - 4 * mass); ctx.lineTo(mx + laenge, my + 4 * mass);
  ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillText(`${meter} m`, mx + laenge + 6 * mass, my + 4 * mass);

  return { breiteMeter, tiefeMeter };
}

/** Marken als Nachträge in Bleistift; `gewaehlt` (Index in `marken`) bekommt einen Messingring. */
export function zeichneFlurmarken(
  ctx: CanvasRenderingContext2D, marken: Kartenmarke[], kante: number,
  breiteMeter: number, tiefeMeter: number, gewaehlt: number | null,
): void {
  const mass = kante / 600;
  ctx.lineCap = 'round';
  marken.forEach((m, i) => {
    const [x, y] = weltZuKarte(m.x, m.z, kante, breiteMeter, tiefeMeter);
    ctx.strokeStyle = GRAPHIT; ctx.fillStyle = GRAPHIT; ctx.lineWidth = 1.4 * mass;
    if (m.art === 'spieler') {
      // Kreis ohne Blickrichtung (A-29 (2)).
      ctx.beginPath(); ctx.arc(x, y, 6 * mass, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1.8 * mass, 0, Math.PI * 2); ctx.fill();
    } else if (m.art === 'zuflucht') {
      ctx.beginPath(); ctx.moveTo(x - 5 * mass, y + 4 * mass); ctx.lineTo(x, y - 5 * mass); ctx.lineTo(x + 5 * mass, y + 4 * mass); ctx.closePath(); ctx.stroke();
    } else if (m.art === 'ort') {
      ctx.strokeRect(x - 3.5 * mass, y - 3.5 * mass, 7 * mass, 7 * mass);
    } else if (m.art === 'fund') {
      ctx.beginPath(); ctx.moveTo(x - 3.5 * mass, y - 3.5 * mass); ctx.lineTo(x + 3.5 * mass, y + 3.5 * mass);
      ctx.moveTo(x + 3.5 * mass, y - 3.5 * mass); ctx.lineTo(x - 3.5 * mass, y + 3.5 * mass); ctx.stroke();
    } else {
      ctx.setLineDash([3 * mass, 3 * mass]); ctx.beginPath(); ctx.arc(x, y, 9 * mass, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    if (m.name && (m.art === 'ort' || m.art === 'zuflucht' || m.art === 'ziel')) {
      ctx.font = `500 ${17 * mass}px "Heft Hand", "Caveat", cursive`; ctx.textAlign = 'left';
      ctx.fillText(m.name, x + 8 * mass, y - 6 * mass);
    }
    if (i === gewaehlt) {
      ctx.strokeStyle = MESSING; ctx.lineWidth = 2.4 * mass;
      ctx.beginPath(); ctx.arc(x, y, 14 * mass, 0, Math.PI * 2); ctx.stroke();
    }
  });
}
