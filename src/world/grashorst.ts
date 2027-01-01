/**
 * BRACHLAND — Grashorst-Atlas: Foto-Büschel statt gezeichneter Halme (D272, `?gras=3`)
 *
 * Flo 13.11.2026: „die Grashalme sind so unrealistisch, zu gross und nicht dicht genug … gibt es nicht
 * schon fertige Assets?“ — Ja: Poly Haven (CC0) `grass_medium_01` und `grass_medium_02` sind Foto-Scans
 * einzelner Büschel (0,12–0,36 m), als Blattkarten mit der Silhouette der Halme geschnitten. Roh sind sie
 * bis 25.000 Dreiecke je Büschel — zu schwer für 20–100 Büschel je m². Sie wurden deshalb einmal je Netz
 * seitlich mit orthografischer Kamera in ein Bild gerendert (`tools/grashorste.mjs`) und zu einem Atlas
 * gepackt: 22 Kacheln à 384² (7 grün, 5 trocken, 4 Kraut, 3 Blüten, 3 Halme mit Samenständen), Alpha aus der Silhouette, Farbe unter dem Rand nach aussen gefüllt (keine
 * dunklen Säume). `public/material/gras-horste.json` hält je Kachel das Rechteck im Atlas und die Kantenlänge
 * der Kachel in Metern; Herkunft in `assets/HERKUNFT.md`.
 *
 * Laufzeit: Sechs Mip-Stufen mitteln die gescannte Farbe in linearem Licht mit der
 * Deckung. Der Atlas bleibt auf Stufe fünf bei zwölf Texeln je Kachel, damit
 * benachbarte Arten nicht ineinander laufen.
 */
import * as THREE from 'three';
import { ladeRgba, leereKarte, setzeAlphaMips, setzeHorstMips } from './alphamips.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import { nurAufDerKarte } from './bildspeicher.js';

/** Alpha-Schwelle des Grasteppichs bei ausgeschnittenen Halmen. */
export const HORST_SCHWELLE = 0.3;
/** Kacheln je Art im Atlas (Reihenfolge: grün, trocken, Kraut, Blume, Halm); wird beim Laden gegen die JSON geprüft. */
export const HORST_GRUEN = 7;
export const HORST_STROH = 5;
export const HORST_KRAUT = 4;
export const HORST_BLUME = 3;
export const HORST_HALM = 3;
export const HORST_ZAHL = HORST_GRUEN + HORST_STROH + HORST_KRAUT + HORST_BLUME + HORST_HALM;
const MIP_STUFEN = 6;

export interface HorstKachel {
  quelle?: string;
  art: 'gruen' | 'stroh' | 'kraut' | 'blume' | 'halm';
  /** Rechteck im Atlas in UV (x, y, Breite, Höhe), unten links. */
  rect: [number, number, number, number];
  /** Kantenlänge der quadratischen Kachel in Metern. */
  groesse: number;
}
export interface HorstAtlas {
  textur: THREE.DataTexture;
  kacheln: HorstKachel[];
}

/** Karten-UV (v=0 an der Wurzel) in Bildzeilen der unverkehrt geladenen DataTexture. */
export function horstRechteckAbWurzel(kachel: HorstKachel): HorstKachel['rect'] {
  const [x, y, breite, hoehe] = kachel.rect;
  return [x, 1 - y, breite, -hoehe];
}

/** Durchsichtiger 1×1-Platzhalter, bis der Atlas da ist: der Teppich bleibt kurz leer, statt zu brechen. */
export const leereHorstTextur = leereKarte;

// Alle Wiesenringe teilen die linearen, nach Blattdeckung gewichteten Mipstufen.
let wiesentextur: THREE.DataTexture | undefined;
export function wiesengrasTextur(): THREE.DataTexture {
  if (wiesentextur) return wiesentextur;
  const textur = leereKarte();
  wiesentextur = textur;
  if (typeof document !== 'undefined') {
    const lade = () => ladeRgba('/material/wiesengras.webp', false).then(({ data, b, h }) => {
      setzeHorstMips(textur, data, b, h, 7);
      textur.colorSpace = THREE.SRGBColorSpace;
      textur.anisotropy = 4;
    });
    nurAufDerKarte(textur, lade);
    void lade();
  }
  return textur;
}

let atlas: Promise<HorstAtlas> | null = null;

/** Atlas und Kachelliste laden (einmal, geteilt von allen Ringen); ohne Browser nie erfüllt. */
export function ladeHorstAtlas(): Promise<HorstAtlas> {
  if (atlas) return atlas;
  if (typeof document === 'undefined' || typeof fetch === 'undefined') return (atlas = new Promise(() => {}));
  atlas = (async () => {
    const [daten, bild] = await Promise.all([
      fetch('/material/gras-horste.json').then((r) => r.json()) as Promise<{ kacheln: HorstKachel[] }>,
      ladeRgba('/material/gras-horste.webp', false),
    ]);
    const zahl = (a: string) => daten.kacheln.filter((k) => k.art === a).length;
    if (zahl('gruen') !== HORST_GRUEN || zahl('stroh') !== HORST_STROH || zahl('kraut') !== HORST_KRAUT || zahl('blume') !== HORST_BLUME || zahl('halm') !== HORST_HALM)
      console.warn(`[grashorst] Atlas hat ${zahl('gruen')}/${zahl('stroh')}/${zahl('kraut')}/${zahl('blume')}/${zahl('halm')} Kacheln, erwartet ${HORST_GRUEN}/${HORST_STROH}/${HORST_KRAUT}/${HORST_BLUME}/${HORST_HALM}`);
    const t = leereKarte();
    setzeHorstMips(t, bild.data, bild.b, bild.h, MIP_STUFEN);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    t.flipY = false;
    nurAufDerKarte(t, () => ladeRgba('/material/gras-horste.webp', false).then(b => setzeHorstMips(t, b.data, b.b, b.h, MIP_STUFEN)));
    return { textur: t, kacheln: daten.kacheln };
  })();
  return atlas;
}

// D1635. Ein Bild für die aufrechten Zwischentriebe im Teppich und
// für alle sieben Netzarten. GLB-UV ab der oberen Zeile, ohne flipY.
export function blattkarte({data,b,h}:Awaited<ReturnType<typeof ladeRgba>>) {
  const karte=leereKarte();
  karte.colorSpace=THREE.SRGBColorSpace;
  karte.anisotropy=4;
  setzeAlphaMips(karte,data,b,h,{schwelle:HORST_SCHWELLE,atlas:[4,2],stufen:6});
  return karte;
}
let dorfkarte:Promise<THREE.DataTexture>|undefined;
export function dorfatlas() {
  if(!DORFHEUTE_AN) throw Error('Pflanzenatlas benötigt dorfheute=1');
  return dorfkarte ??= ladeRgba('/material/dorf11/wiese-diff.webp').then(blattkarte)
    .catch(f=>{ dorfkarte=undefined; throw f; });
}
