/** Kontakt der Grashorste mit dem feinen Dreiecksnetz auf alten Feldwegen.
 * Ein Texel enthält die Ebenen beider Dreiecke einer 0,5-m-Zelle. Nur
 * betroffene 4-m-Quadrate werden vermessen. In der freien Wiese reichen neun
 * Geländeecken, am Weg werden alle feinen Ecken gemessen. Beim Wandern bleiben die
 * überlappenden Quadrate an derselben Stelle der umlaufenden Textur. */
import * as THREE from 'three';
import type { BaumRaster } from './streukarten.js';
import { FELDWEG_TEILE, LOD_STUFEN, hoeheAufFlaeche, type HoehenFeld } from './lod.js';

const SCHRITT = LOD_STUFEN[0].schritt / FELDWEG_TEILE;
const METER = 8 * SCHRITT;
const umlauf = (a: number, n: number) => ((a % n) + n) % n;

export function baueHalmsohle(feld: HoehenFeld, feldbreite: number, fernwiese = false, wurzeln = false) {
  const relief = feld.feldwegrelief;
  // D1826. Am Ortsrelief auch die Viertelmeter-Dreiecke mitnehmen.
  const teile = wurzeln && feld.feinrelief ? 2 * FELDWEG_TEILE : FELDWEG_TEILE;
  const schritt = LOD_STUFEN[0].schritt / teile, SEITE = METER / schritt;
  const anzahl = Math.ceil(feldbreite / METER) + 2, breite = anzahl * SEITE;
  const daten = new Float32Array(4 * breite * breite);
  const karte = new THREE.DataTexture(daten, breite, breite, THREE.RGBAFormat, THREE.FloatType);
  karte.needsUpdate = true;
  const ursprung = new THREE.Vector2(-feld.breiteMeter / 2, -feld.tiefeMeter / 2);
  const rahmen = new THREE.Vector4(1e9, 1e9, -1e9, -1e9);
  const plaetze: ({ ix: number; iz: number; belegt: boolean } | undefined)[] = new Array(anzahl * anzahl);
  const ecken = new Float64Array((SEITE + 1) ** 2);
  const grobseite = SEITE / teile;
  const wiesenecken = new Float64Array((grobseite + 1) ** 2);
  let geaendert = false;

  function fuelle(x: number, z: number, leer = false) {
    const ix = Math.floor((x - ursprung.x) / METER), iz = Math.floor((z - ursprung.y) / METER);
    const sx = umlauf(ix, anzahl), sz = umlauf(iz, anzahl), platz = sz * anzahl + sx;
    const vorher = plaetze[platz];
    if (vorher?.ix === ix && vorher.iz === iz) return;
    const x0 = ursprung.x + ix * METER, z0 = ursprung.y + iz * METER;
    const mx = x0 + METER / 2, mz = z0 + METER / 2;
    const rand = METER * .71 + SCHRITT;
    const amWeg = !leer && (!!relief?.umfasst(mx, mz, rand) || !!feld.wildbach?.umfasst(mx, mz, rand)
      || (wurzeln && !!(feld.feinrelief?.umfasst(mx, mz, rand) || feld.bachbett?.umfasst(mx, mz, rand)
        || feld.wehrbett?.umfasst(mx, mz, rand))));
    let amRain = wurzeln && !leer && !amWeg;
    if (!wurzeln && !amWeg && feld.wiesenrelief && !feld.feinrelief?.umfasst(mx,mz,METER*.71)) {
      for (let j = 0; j <= grobseite && !amRain; j++) for (let i = 0; i <= grobseite && !amRain; i++)
        amRain = Math.abs(feld.wiesenrelief(x0 + i * LOD_STUFEN[0].schritt, z0 + j * LOD_STUFEN[0].schritt)) > .0005;
    }
    const belegt = amWeg || amRain;
    plaetze[platz] = { ix, iz, belegt };
    if (!belegt && !vorher?.belegt) return;
    if (amRain) {
      // Alle vier feinen Diagonalen entlang der groben Diagonale liegen auf
      // derselben Dreieckskante. Die übrigen Teilzellen sind jeweils eben.
      for (let j = 0; j <= grobseite; j++) for (let i = 0; i <= grobseite; i++)
        wiesenecken[j * (grobseite+1) + i] = feld.hoehe(x0 + i * LOD_STUFEN[0].schritt, z0 + j * LOD_STUFEN[0].schritt);
      for (let j = 0; j <= SEITE; j++) for (let i = 0; i <= SEITE; i++) {
        const a = Math.min(grobseite-1, Math.floor(i/teile)), b = Math.min(grobseite-1, Math.floor(j/teile));
        const u = i/teile - a, v = j/teile - b, k = b*(grobseite+1)+a;
        ecken[j*(SEITE+1)+i] = u+v <= 1
          ? (1-u-v)*wiesenecken[k] + u*wiesenecken[k+1] + v*wiesenecken[k+grobseite+1]
          : (u+v-1)*wiesenecken[k+grobseite+2] + (1-u)*wiesenecken[k+grobseite+1] + (1-v)*wiesenecken[k+1];
      }
    } else if (amWeg) {
      for (let j = 0; j <= SEITE; j++) for (let i = 0; i <= SEITE; i++) {
        ecken[j * (SEITE + 1) + i] = hoeheAufFlaeche(feld, x0 + i * schritt, z0 + j * schritt);
      }
    }
    // 128 kennzeichnet eine vermessene Zelle, auch auf Höhe null.
    // Nur das zusätzliche Wegprofil läuft bei 25–50 m aus. Die
    // Wiesendreiecke bleiben bis zum Ende des Fernrings bestehen.
    const kennung = fernwiese && amRain ? 256 : 128;
    for (let j = 0; j < SEITE; j++) {
      const anfang = ((sz * SEITE + j) * breite + sx * SEITE) * 4;
      if (!belegt) daten.fill(0, anfang, anfang + 4 * SEITE);
      else for (let i = 0; i < SEITE; i++) {
        const k = j * (SEITE + 1) + i, y = ecken[k];
        const dx = ecken[k + 1] - y, dz = ecken[k + SEITE + 1] - y;
        const o = anfang + 4 * i;
        daten[o] = y; daten[o + 1] = dx; daten[o + 2] = dz;
        daten[o + 3] = kennung + ecken[k + SEITE + 2] - y - dx - dz;
      }
      karte.addUpdateRange(anfang, 4 * SEITE);
    }
    geaendert = true;
  }
  function uebernehmen() {
    if (!geaendert) return;
    rahmen.set(1e9, 1e9, -1e9, -1e9);
    for (const p of plaetze) if (p?.belegt) {
      const x = ursprung.x + METER * p.ix, z = ursprung.y + METER * p.iz;
      rahmen.x = Math.min(rahmen.x, x); rahmen.y = Math.min(rahmen.y, z);
      rahmen.z = Math.max(rahmen.z, x + METER); rahmen.w = Math.max(rahmen.w, z + METER);
    }
    // Three überträgt jeden Teilbereich als eigene Zeile. Nach Ortswechseln
    // ist eine zusammenhängende Übertragung günstiger als Hunderte kurze.
    if (karte.updateRanges.length > karte.image.height) karte.clearUpdateRanges();
    karte.needsUpdate = true;
    geaendert = false;
  }
  return { karte, rahmen, ursprung, fuelle, uebernehmen, schritt, anzahl };
}

export const halmsohleGlsl = (fernwiese: boolean, wurzelschritt?: number) => /* glsl */ `
uniform sampler2D uHalmsohle;
uniform vec2 uSohlenUrsprung;
uniform vec4 uSohlenRahmen;
float halmSohle(vec2 fuss, float grob${wurzelschritt ? ', out vec2 gefaelle' : ''}) {${wurzelschritt ? '\n  gefaelle = vec2(0.);' : ''}
  if (any(lessThan(fuss,uSohlenRahmen.xy)) || any(greaterThanEqual(fuss,uSohlenRahmen.zw))) return grob;
  vec2 raster = (fuss - uSohlenUrsprung) / ${(wurzelschritt ?? SCHRITT).toFixed(2)};
  ivec2 adresse = ivec2(mod(floor(raster), vec2(textureSize(uHalmsohle, 0))));
  vec4 h = texelFetch(uHalmsohle, adresse, 0);
  vec2 f = fract(raster);
  if (h.w < 1.0) return grob;${fernwiese ? '\n  if (h.w > 192.) return h.x + dot(h.yz, f) + (h.w-256.)*max(0., f.x+f.y-1.);' : ''}
  float nah = h.x + dot(h.yz, f) + (h.w-128.0)*max(0.0, f.x+f.y-1.0);
  ${wurzelschritt ? `gefaelle = (h.yz + (f.x + f.y > 1. ? h.w - 128. : 0.)) / ${wurzelschritt.toFixed(2)};
  return nah;` : 'return mix(nah, grob, smoothstep(25.0, 50.0, distance(cameraPosition.xz, fuss)));'}
}`;

/** D1826. Die Sohle um das Auge reicht bis über die Grenze des 2-m-Geländes.
 * Ein vollständiger Umlauf hält die Zuordnung auch beim Sprung der Kamera eindeutig.
 * Die Sonnenkamera liest dieselbe Karte, ohne ihren eigenen Stand einzutragen. */
export function baueWurzelsohle(feld: HoehenFeld, kronen?: BaumRaster | null) {
  const sohle = baueHalmsohle(feld, 2 * LOD_STUFEN[0].bisMeter, false, true);
  let spalte = NaN, zeile = NaN;
  function nachziehen(x: number, z: number) {
    const { ursprung, anzahl } = sohle;
    const ix = Math.floor((x - ursprung.x) / METER - anzahl / 2);
    const iz = Math.floor((z - ursprung.y) / METER - anzahl / 2);
    if (ix === spalte && iz === zeile) return;
    for (let j = iz; j < iz + anzahl; j++) for (let i = ix; i < ix + anzahl; i++) {
      if (i >= spalte && i < spalte + anzahl && j >= zeile && j < zeile + anzahl) continue;
      const mx = ursprung.x + (i+.5) * METER, mz = ursprung.y + (j+.5) * METER;
      // Das Kronenraster enthält bereits alle acht Nachbarzellen (8 m).
      // Ohne Nachbarn kann kein Anlauf in das 4-m-Quadrat reichen.
      const leer = !!kronen && !kronen.get(Math.floor(mx/8))?.has(Math.floor(mz/8));
      sohle.fuelle(mx, mz, leer);
    }
    spalte = ix;
    zeile = iz;
    sohle.uebernehmen();
  }
  return { ...sohle, nachziehen, glsl: halmsohleGlsl(false, sohle.schritt) };
}
