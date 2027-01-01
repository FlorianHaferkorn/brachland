/**
 * BRACHLAND — Feines Modell einer Figur, nur in ihrer Nähe (D920)
 *
 * In der Ferne steht das leichte Modell mit Umriss und Farben der feinen Figur (`tools/fernfigur.mjs`). Kommt die Kamera
 * näher, lädt die feine Fassung ohne Suspense, bindet sich an dasselbe Skelett und löst das leichte Netz ab, sobald ihre
 * Programme übersetzt sind. Weil beide dieselben Knochen tragen, läuft die Bewegung über den Wechsel hinweg weiter.
 * Den Schatten wirft immer die Hülle des Fernmodells, er ändert sich beim Wechsel nicht.
 * Ohne Pfad (alle anderen Bewohner) tut der Haken nichts.
 */
import type { Standhaltung } from '../data/schema.js';
import { LEBENDIG_AN } from '../bewohner/lebendig.js';
import { GELENKE_AN } from '../figur/gelenke.js';
import { bereiteGelenke, stelleGelenke } from '../spieler/gelenkbindung.js';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { bindeAnSkelett, legeGestaltAn, nutzeSchattenhuelle, type HeldWahl } from '../spieler/held.js';
import { bereiteLagen, lagenbilder } from '../spieler/lagenstoff.js';
import { SCHNEIDER_AN, schneiderBild } from '../spieler/schneiderstoff.js';
import { bereiteBild, uebersetze, zeichenziel } from './vorladen.js';
import { straehnenBereit } from '../spieler/straehnen.js';
import { baueLidschlag, blickart } from '../spieler/lidschlag.js';
import { begrenzeFigur, FIGURGRENZE_AN } from '../world/figurgrenze.js';
import { BILDZEIT_AN } from '../world/pflanzensicht.js';

/** Meter zur Kamera: laden, zeigen, wieder ablösen. Bei 18 m ist die Figur rund 90 von 900 Bildpunkten hoch. */
export const NAH = { laden: 60, zeigen: 18, loesen: 22 } as const;
/** Ob die feine Fassung zu sehen ist. Zwischen den Grenzen bleibt es, wie es war, sonst flackerte der Wechsel. */
export const zeigtNah = (abstand: number, bisher: boolean): boolean => abstand < (bisher ? NAH.loesen : NAH.zeigen);

/**
 * D929: Am Bach stehen bis zu vier feine Figuren beieinander. Sie laden nacheinander, die nächste zuerst, und je Bild geht
 * höchstens eine Textur auf die Karte. Alle zugleich hiesse: gut 20 Bilder in einem einzigen Bild hochladen.
 */
export function neueLadeschlange(): { stell(abstand: () => number, los: () => Promise<void>): void } {
  const wartend: { abstand: () => number; los: () => Promise<void> }[] = []; let belegt = false;
  const weiter = async () => {
    if (belegt) return;
    belegt = true;
    await null; // Wer im selben Bild ansteht, wird mitverglichen.
    while (wartend.length) {
      let i = 0;
      for (let k = 1; k < wartend.length; k++) if (wartend[k]!.abstand() < wartend[i]!.abstand()) i = k;
      await wartend.splice(i, 1)[0]!.los().catch(() => { /* ohne Datei bleibt das leichte Modell stehen */ });
    }
    belegt = false;
  };
  return { stell(abstand, los) { wartend.push({ abstand, los }); void weiter(); } };
}
const schlange = neueLadeschlange();
const naechstesBild = () => new Promise<void>(r => { requestAnimationFrame(() => r()); });

/** D929: Bilder, die in allen feinen Figuren gleich sind (`tests/bewohnerfein.test.ts` prüft das), liegen nur einmal auf der Karte. */
export const GETEILTE_BILDER: ReadonlySet<string> = new Set(['Haarfoto', 'Haarfoto rein']);
/** Bilder mit Deckkraft. `bereiteBild` wirft sie weg, das Haar stünde als schwarze Platten da (D1226). `tests/bewohnerfein.test.ts` prüft die Dateien dagegen. */
export const BILDER_MIT_DECKUNG: ReadonlySet<string> = new Set([...GETEILTE_BILDER, 'Haarkarte', 'Haarfoto mit Bart']);
const geteilt = new Map<string, { bild: THREE.Texture; nutzer: number }>();
const BILDER = ['map', 'normalMap', 'roughnessMap', 'alphaMap'] as const;
export function teileBilder(m: THREE.MeshStandardMaterial): void {
  for (const k of BILDER) {
    const t = m[k];
    if (!t || !GETEILTE_BILDER.has(t.name)) continue;
    const da = geteilt.get(t.name + k);
    if (!da) geteilt.set(t.name + k, { bild: t, nutzer: 1 });
    else { da.nutzer++; if (da.bild !== t) { m[k] = da.bild; t.dispose(); } }
  }
}
export function gibBilderFrei(m: THREE.MeshStandardMaterial): void {
  for (const k of BILDER) {
    const t = m[k], da = t && geteilt.get(t.name + k);
    if (!t) continue;
    if (da?.bild === t) { if (--da.nutzer) continue; geteilt.delete(t.name + k); }
    t.dispose();
  }
  // D1575: Die private Faltenkarte der Försterprobe liegt neben den Lagen.
  if (m.userData.stofffall === true) m.aoMap?.dispose();
  // D1690: Die Stoffmaske liegt im Emissionskanal, Verdeckung und Metall teilen die Rauheitskarte.
  if (m.name === 'Schneider') m.emissiveMap?.dispose();
  for (const t of lagenbilder(m)) t.dispose();
}

export interface Nahfigur { schritt(dt: number, abstand: number, gespraech: boolean, satz?: { text: string } | null, gegenueber?: THREE.Vector3): void }

export function useNahfigur(pfad: string | null, wahl: HeldWahl | null, fern: THREE.Object3D, gruppe: RefObject<THREE.Group | null>, ebene: number, standhaltung?: Standhaltung, id?: string): Nahfigur | null {
  const { gl, camera, scene } = useThree();
  const stand = useRef<{ laedt: boolean; abstand: number; fein: THREE.Group | null; bereit: boolean; an: boolean; lid: ReturnType<typeof baueLidschlag>; satz: { text: string } | null; lauf: number; paletten?: Set<THREE.Skeleton> }>(null);
  useEffect(() => {
    if (pfad) nutzeSchattenhuelle(fern, ebene);
    const s = stand.current = { laedt: false, abstand: Infinity, fein: null, bereit: false, an: false, lid: null, satz: null, lauf: 0 } as NonNullable<typeof stand.current>;
    const raeume = () => {
      s.lauf++; // Ein laufendes Laden bricht damit ab.
      s.fein?.removeFromParent();
      s.fein?.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of new Set([o.material].flat() as THREE.MeshStandardMaterial[])) { gibBilderFrei(m); m.dispose(); }
      });
      // bindeAnSkelett teilt die Knochen mit dem Fernmodell, die Palette
      // gehört der Nahfigur. Der Vorlauf kann sie schon vor dem Zeigen anlegen.
      s.paletten?.forEach(p => p.dispose());
      s.paletten = undefined;
      for (const o of leichteNetze(fern)) o.visible = true;
      s.fein = null; s.lid = null; s.bereit = s.an = false; s.laedt = true;
    };
    // Verliert der Browser den Grafikkontext, sind die Bilder auf der Karte weg (`bereiteBild` hält keine Abschrift): neu laden, bis dahin steht das leichte Modell.
    const zurueck = () => { s.laedt = false; }, karte = gl.domElement;
    if (pfad) { karte.addEventListener('webglcontextlost', raeume); karte.addEventListener('webglcontextrestored', zurueck); }
    return () => { karte.removeEventListener('webglcontextlost', raeume); karte.removeEventListener('webglcontextrestored', zurueck); raeume(); };
  }, [pfad, fern, ebene, gl]);
  return useMemo(() => pfad && wahl ? {
    schritt(dt, abstand, gespraech, satz = null, gegenueber) {
      const s = stand.current;
      if (!s) return;
      s.abstand = abstand;
      if (!s.laedt && abstand < NAH.laden) {
        s.laedt = true;
        const lauf = s.lauf, lebt = () => s.lauf === lauf;
        schlange.stell(() => s.abstand, async () => {
          if (!lebt()) return;
          const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(pfad);
          const fein = bindeAnSkelett(g.scene, fern);
          if (!fein || !lebt()) return;
          const warte = async () => { await naechstesBild(); return lebt(); };
          if (!await bereiteLagen(fein, warte)) return;
          legeGestaltAn(fein, wahl);
          if (GELENKE_AN || standhaltung || (LEBENDIG_AN && wahl.eigen === 'm-bursche')) bereiteGelenke(fein, standhaltung);
          await straehnenBereit(); // D1232: mit `?straehnen=0` sofort
          if (!lebt()) return;
          fein.traverse(o => { o.castShadow = false; if (o.name === 'Schattenhuelle') o.visible = false; });
          fein.name = 'Nahfigur';
          // Hinter der Kamera nicht zeichnen (D735): Die Grenze der leichten Figur gilt nur für deren Netze.
          if (FIGURGRENZE_AN) begrenzeFigur(fein, new THREE.Vector3(0, 1, 0), 2.4);
          // Bilder und Programme vorher auf die Karte, sonst stockt das Bild beim ersten Zeigen.
          const stoffe = new Set<THREE.MeshStandardMaterial>();
          fein.traverse(o => {
            if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) stoffe.add(m as THREE.MeshStandardMaterial);
            if (BILDZEIT_AN && o instanceof THREE.SkinnedMesh) (s.paletten ??= new Set()).add(o.skeleton);
          });
          for (const m of stoffe) teileBilder(m);
          s.fein = fein; // Ab hier räumt der Abbau oben mit auf.
          for (const t of new Set([...stoffe].flatMap(m => [...Object.values(m), ...lagenbilder(m)]).filter((t): t is THREE.Texture => t instanceof THREE.Texture && !!t.image))) {
            const eigen = !BILDER_MIT_DECKUNG.has(t.name) && await bereiteBild(t);
            if (!await warte()) return;
            gl.initTexture(t);
            if (eigen) (t.source.data as ImageBitmap).close();
          }
          // D1690: Die gemeinsame RGBA-Reihe liegt nur am Shader. Ihr Alpha
          // enthält die Rauheit und darf nicht durch die undurchsichtige Leinwand.
          if (SCHNEIDER_AN) for (const m of stoffe) if (m.name === 'Schneider') {
            const karte = await schneiderBild(m);
            if (!lebt()) return;
            if (karte) {
              if (!await warte()) return;
              gl.initTexture(karte);
            }
          }
          const ziel = await zeichenziel(scene, camera, warte);
          if (ziel === undefined || !lebt()) return;
          await uebersetze(gl, fein, camera, scene, ziel, BILDZEIT_AN ? warte : undefined);
          if (!lebt() || !gruppe.current) return;
          fein.visible = false;
          gruppe.current.add(fein);
          s.lid = baueLidschlag(fein, undefined, blickart(id)); s.bereit = true;
        });
      }
      if (!s.fein || !s.bereit) return;
      const an = zeigtNah(abstand, s.an);
      if (an !== s.an) { s.an = an; s.fein.visible = an; for (const o of leichteNetze(fern)) o.visible = !an; }
      if (an) s.lid?.schritt(Math.min(dt, .1), gespraech, gespraech || abstand < 6 ? gegenueber : undefined); // Sonst starrte jeder auf der Strasse zur Spielfigur.
      if (GELENKE_AN || standhaltung || (LEBENDIG_AN && wahl.eigen === 'm-bursche')) stelleGelenke(s.fein, camera.position, fern);
      // Nach `schritt`: Beim ersten Satz zögert sie, der Mund wartet so lange.
      if (an && satz !== s.satz) { s.satz = satz; s.lid?.sprich(satz?.text ?? null); }
    },
  } : null, [pfad, wahl?.name, fern, gruppe, ebene, gl, camera, scene, standhaltung, id]);
}

function leichteNetze(fern: THREE.Object3D): THREE.Object3D[] {
  const aus: THREE.Object3D[] = [];
  fern.traverse(o => { if (o.name === 'Fernfigur_Feet') aus.push(o); });
  return aus;
}
