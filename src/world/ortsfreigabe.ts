/**
 * BRACHLAND — Verlassene Bauwerke geben ihren Platz auf der Grafikkarte frei (D1109, `?ortsfreigabe=1`)
 *
 * Außerhalb des Laderadius hängt die Szene ein Bauwerk aus, `useGLTF` behält aber die Datei, und mit ihr blieben alle Texturen auf der
 * Karte: nach einem Besuch der Felsmulde gut 1000 MiB bis zum Neuladen. Hier gehen sie weg, sobald man deutlich weiter weg ist und
 * nichts in der Szene sie noch benutzt. Beim Zurückkommen werden erst die Bilder entpackt, dann erscheint das Bauwerk.
 *
 * Vorgabe aus: Das neue Hochladen bei der Rückkehr kann einzelne Bilder verzögern, das ist nur auf dem Zielgerät zu beurteilen.
 */
import * as THREE from 'three';
import { BILDSPEICHER_AN, holeTexturen, parke } from './bildspeicher.js';

export const ORTSFREIGABE_AN = BILDSPEICHER_AN && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ortsfreigabe') === '1';
/** Erst ab dem 1,4-Fachen des Laderadius: Wer an der Grenze hin- und hergeht, soll nicht jedes Mal neu hochladen. */
const ABSTAND = 1.4;
/** So lange nach dem Ortswechsel hat React ausgehängt. */
const WARTE_MS = 5000;

interface Ort { name: string; ursprung: { x: number; z: number } }
export interface Vorrat { texturen: Set<THREE.Texture>; geometrien: Set<THREE.BufferGeometry> }

/** Alles, was unter `wurzel` an Texturen und Netzen hängt, auch in den Uniforms eigener Materialien. */
export function sammleVorrat(wurzel: THREE.Object3D): Vorrat {
  const v: Vorrat = { texturen: new Set(), geometrien: new Set() };
  wurzel.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.geometry) v.geometrien.add(m.geometry);
    for (const stoff of [m.material, m.customDepthMaterial, m.customDistanceMaterial].flat()) if (stoff) {
      const uniforms = Object.values((stoff as THREE.ShaderMaterial).uniforms ?? {}).map(u => u?.value as unknown);
      for (const t of [...Object.values(stoff), ...uniforms].flat()) if (t instanceof THREE.Texture) v.texturen.add(t);
    }
  });
  return v;
}

/** Zwischen `sichtbareBauwerke` und dem Aushängen. `setze` bekommt nur Bauwerke, deren Bilder da sind. */
export class Ortsfreigabe<T extends Ort> {
  private readonly vorrat = new Map<string, { ort: T; dinge: Vorrat; geparkt: THREE.Texture[] | null }>();
  private nah: T[] = []; private hier = { x: 0, z: 0 }; private uhr: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly szene: THREE.Object3D, private readonly radius: number, private readonly setze: (nah: T[]) => void) {}

  wechsle(nah: T[], x: number, z: number): void {
    for (const ort of this.nah) if (!nah.includes(ort) && !this.vorrat.has(ort.name)) {
      const gruppe = this.finde(ort.name);
      if (gruppe) this.vorrat.set(ort.name, { ort, dinge: sammleVorrat(gruppe), geparkt: null });
    }
    this.nah = nah; this.hier = { x, z };
    for (const o of nah) {
      const v = this.vorrat.get(o.name);
      if (!v) continue;
      const p = v.geparkt && holeTexturen(v.geparkt);
      if (!p) { this.vorrat.delete(v.ort.name); continue; }
      void p.then(() => { if (this.nah.includes(v.ort)) { this.vorrat.delete(v.ort.name); this.zeige(); } });
    }
    this.zeige();
    clearTimeout(this.uhr);
    if (this.vorrat.size) this.uhr = setTimeout(() => this.raeume(), WARTE_MS);
  }

  /** Ein geparktes Bauwerk steht so lange im Vorrat, bis seine Bilder wieder da sind. */
  private zeige(): void { this.setze(this.nah.filter(o => !this.vorrat.has(o.name))); }

  private finde(name: string): THREE.Object3D | undefined {
    let g: THREE.Object3D | undefined;
    this.szene.traverse(o => { if (o.userData.bauwerk === name) g = o; });
    return g;
  }

  raeume(): void {
    const reif = [...this.vorrat.values()].filter(v => !v.geparkt && !this.nah.includes(v.ort)
      && Math.hypot(v.ort.ursprung.x - this.hier.x, v.ort.ursprung.z - this.hier.z) > this.radius * ABSTAND);
    if (!reif.length) return;
    const benutzt = sammleVorrat(this.szene);
    for (const v of reif) {
      v.geparkt = [...v.dinge.texturen].filter(t => !benutzt.texturen.has(t) && parke(t, '/bauten'));
      // Die Zahlen der Netze bleiben im Arbeitsspeicher, three.js lädt sie beim nächsten Zeigen neu hoch.
      for (const g of v.dinge.geometrien) if (!benutzt.geometrien.has(g)) g.dispose();
    }
  }
}
