/**
 * BRACHLAND — Kantenglättung zum Vergleich (D739)
 *
 * Ohne `?echt=1` läuft weder MSAA noch TAA: Haar, Laub und jede Kante stehen als Treppe im Bild. `?kanten=` wählt
 * ein Verfahren, mehrere mit Komma: `msaa2`, `msaa4` (mit Kantendeckung für alle ausgestanzten Karten), `smaa`
 * (glättet das fertige Bild), `taa` (Verlauf aus D721 in voller Auflösung, kennt die Bewegung der Spielfigur).
 * Vorgabe: aus. `msaa*` wirkt über `MSAA` in `echt.ts`, `taa` über `HOCHSKALIERUNG_AN`.
 */
import { FramebufferTexture, RGFormat, ShaderChunk, UnsignedByteType, type Material, type Mesh, type Object3D, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

export interface Kanten { msaa: 0 | 2 | 4; smaa: boolean; taa: boolean }
export function liesKanten(roh: string | null): Kanten {
  const wahl = new Set((roh ?? '').split(','));
  return { msaa: wahl.has('msaa4') ? 4 : wahl.has('msaa2') ? 2 : 0, smaa: wahl.has('smaa'), taa: wahl.has('taa') };
}
export const KANTEN = liesKanten(ORTSPARAMETER.get('kanten'));

/** Deckung um die Schwelle zentriert (wie D300 am Laub): three setzt den Übergang ganz nach innen, dünne Haare und Halme
 * würden dadurch schmaler. Gilt nur für Programme mit Kantendeckung. */
export const DECKUNG_GLSL = /* glsl */`
#ifdef USE_ALPHATEST
  #ifdef ALPHA_TO_COVERAGE
    float kartenrand = max(fwidth(diffuseColor.a), 0.0001);
    diffuseColor.a = smoothstep(alphaTest - kartenrand * 0.5, alphaTest + kartenrand * 0.5, diffuseColor.a);
    if (diffuseColor.a == 0.0) discard;
  #else
    if (diffuseColor.a < alphaTest) discard;
  #endif
#endif
`;
/** Vor dem ersten Material aufrufen. */
export function haengeDeckungEin(kanten = KANTEN): void {
  if (kanten.msaa) ShaderChunk.alphatest_fragment = DECKUNG_GLSL;
}

/** Karte mit ausgestanztem Rand, deren Deckung noch nicht über die Abtastpunkte verteilt wird. Durchscheinende
 * Materialien mischen ihren Rand selbst. */
export const brauchtDeckung = (m: Material): boolean => m.alphaTest > 0 && !m.transparent && !m.alphaToCoverage && !m.alphaHash;

/** Schaltet die Deckung an allen Karten der Szene ein; neue Teile kommen beim nächsten Aufruf dazu. */
export function deckeKarten(szene: Object3D, gesehen: WeakSet<Material>): number {
  let neu = 0;
  szene.traverse(o => {
    const roh = (o as Mesh).material;
    if (!roh) return;
    for (const m of Array.isArray(roh) ? roh : [roh]) {
      if (gesehen.has(m)) continue;
      gesehen.add(m);
      if (brauchtDeckung(m)) { m.alphaToCoverage = true; m.needsUpdate = true; neu++; }
    }
  });
  return neu;
}

/** SMAA (Jimenez u. a. 2012, Fassung aus three.js) auf dem fertigen Bild, also nach Tonwertkurve und Farbraum:
 * Die Kantensuche braucht Helligkeiten, wie man sie sieht. Das Bild wird dafür einmal vom Bildschirm kopiert. */
export async function ladeSmaa() {
  const { SMAAPass } = await import('three/examples/jsm/postprocessing/SMAAPass.js');
  const pass = new SMAAPass();
  pass.renderToScreen = true;
  // three rechnet beide Zwischenbilder mit 16 Bit je Kanal. Die Kanten sind nur 0 oder 1, die Gewichte liegen zwischen 0 und 1;
  // die Vorlage nimmt deshalb 8 Bit. Bei 2880 × 1800 spart das zwei Drittel der bewegten Daten.
  const { _edgesRT: kanten, _weightsRT: gewichte } = pass as unknown as Record<'_edgesRT' | '_weightsRT', WebGLRenderTarget>;
  kanten.texture.type = gewichte.texture.type = UnsignedByteType;
  kanten.texture.format = RGFormat;
  let bild: FramebufferTexture | null = null;
  return {
    zeichne(gl: WebGLRenderer, breite: number, hoehe: number): void {
      if (bild?.image.width !== breite || bild.image.height !== hoehe) {
        bild?.dispose();
        bild = new FramebufferTexture(breite, hoehe);
        pass.setSize(breite, hoehe);
      }
      gl.setRenderTarget(null);
      gl.copyFramebufferToTexture(bild);
      // Der Durchgang liest vom Eingang nur die Textur.
      const quelle = { texture: bild } as unknown as Parameters<typeof pass.render>[2];
      pass.render(gl, quelle, quelle, 0, false);
    },
    weg(): void { bild?.dispose(); pass.dispose(); },
  };
}
