/**
 * BRACHLAND — Programmwache (D1067): Neues erst zeichnen, wenn der Grafiktreiber so weit ist.
 *
 * Beim ersten Start übersetzt der Treiber jeden Shader neu, gemessen 250 bis 350 ms je Stück. three stößt das im selben Bild
 * an, in dem das Objekt zum ersten Mal zu sehen ist, und wartet darauf. Dazu lädt es alle Texturen des Objekts auf einmal hoch
 * (bis 48 MB in einem Bild). So entstanden auf dem Weg zur Felsmulde sieben bis acht Ruckler bis 0,7 s je Lauf.
 *
 * Die Wache sieht neue Objekte vor dem Zeichnen, lässt ihre Programme im Hintergrund übersetzen, lädt je Bild höchstens eine
 * Textur hoch und blendet die Objekte so lange aus. Was einmal gezeichnet wurde, blendet sie nie wieder aus: Ändert sich ein
 * Material im Spiel, bleibt es beim alten Weg, sonst würde ein Ding im Blickfeld blinken.
 *
 * Ausgeblendet wird über die Ebenenmaske des einzelnen Netzes und nur während des Zeichnens. `visible` gehört den Bauteilen
 * selbst, Kinder und Strahltests bleiben unberührt. Vorgabe aus, bis der Kaltstart belegt ist; `?programmwache=1`. `?wachprotokoll=1` schreibt mit,
 * wie weit weg und wie lange nach dem Auftauchen in der Szene jedes Netz zum ersten Mal gezeichnet wurde, auch ohne Wache.
 */
import * as THREE from 'three';

export const PROGRAMMWACHE_AN = typeof location === 'undefined' || new URLSearchParams(location.search).get('programmwache') === '1';
export const WACHPROTOKOLL_AN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('wachprotokoll') === '1';
/** Danach wird das Objekt in jedem Fall gezeichnet, lieber ein Ruckler als ein fehlendes Haus. */
export const WACHE_FRIST_MS = 6000;
/** Der erste Gebrauch eines fertigen Programms fragt den Treiber noch einmal ab. Deshalb nicht mehrere in einem Bild. */
export const FREIGABEN_JE_BILD = 1;
/** Hinter einem offenen Fenster höchstens so viele neue Programme je Bild anstoßen: Schon das Zusammensetzen des Textes kostet Zeit. */
export const ANMELDUNGEN_JE_BILD = 2;

/** So oft darf ein Netz mit neuer Materialfassung wiederkommen (Bild nachgeladen, Spiegelung da), danach hält es das Laden nicht mehr auf. */
export const WIEDERHOLT_HOECHSTENS = 4;

interface Posten { material: THREE.Material; seit: number; texturen: THREE.Texture[] | null; zaehlt: boolean }
type Programm = { isReady(): boolean };
/** `programs`: ein Material hat je Objektart (Instanzen, Schatten, Eckfarben) ein eigenes Programm. */
type Eigenschaften = { programs?: Map<string, Programm>; uniforms?: Record<string, { value: unknown } | undefined> };

type Markiert = THREE.Object3D & { [k: symbol]: unknown };

const materialien = (o: THREE.Mesh): THREE.Material[] => (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);

/**
 * three übersetzt und zeichnet durchsichtige, beidseitige Materialien in zwei Zügen und zählt dabei jedes Mal selbst `version` um zwei hoch.
 * Mitgezählt wäre so ein Netz in jedem Bild neu, würde nie gezeichnet und hielte das Ladebild fest (D1806).
 */
const zweizuegig = (m: THREE.Material): boolean => m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass;

/** Alles am Objekt, woraus three ein anderes Programm ableitet, dazu das Material selbst. */
export function programmart(o: THREE.Mesh, m: THREE.Material, fassung: number | string = zweizuegig(m) ? 'z' : m.version): string {
  const a = (o.geometry as THREE.BufferGeometry).attributes, i = o instanceof THREE.InstancedMesh;
  return [m.uuid, fassung, (m as THREE.MeshStandardMaterial).envMap ? 'u' : '-', i, i && !!o.instanceColor, o.receiveShadow, (o as THREE.SkinnedMesh).isSkinnedMesh === true,
    Object.keys(o.geometry.morphAttributes).length, a.color?.itemSize, !!a.uv, !!a.uv1, !!a.uv2, !!a.tangent, !!a.normal].join();
}

/** Wartezeit eines Netzes, Abstand und Lage im Bild in dem Augenblick, in dem es zum ersten Mal gezeichnet wird. */
export interface Auftritt { name: string; wartezeit: number; abstand: number; imBild: boolean; ladend: boolean; zeit: number; kamera: [number, number] }

const _kugel = new THREE.Sphere(), _matrix = new THREE.Matrix4(), _blick = new THREE.Frustum(), _ort = new THREE.Vector3();

export class Programmwache {
  /** Bisher angemeldete und fertige Programme, für die Anzeige beim Laden. */
  angemeldet = 0;
  erledigt = 0;
  auftritte: Auftritt[] | null = null;
  /** Über der Welt ist ein Fenster offen und wird bedient (Figurwahl, Menü). Dann arbeitet auch das Laden in kleinen Schritten. */
  bedienbar = false;
  private readonly seit = new WeakMap<THREE.Object3D, number>();
  private ladend = false;
  /** Marke am Objekt selbst: `true` einmal gezeichnet. Bei 8.000 Objekten je Bild kostet das halb so viel wie eine Menge. */
  private readonly marke = Symbol('gezeichnet');
  /** Unsichtbare Instanznetze, deren Programme stehen. Ohne diese Liste würden sie in jedem Bild neu geprüft. */
  private readonly bereit = new WeakMap<THREE.Object3D, THREE.Material | THREE.Material[]>();
  private readonly fertig = new Set<string>();
  private readonly posten = new Map<string, Posten>();
  /** Anmeldungen je Art ohne Fassung: erkennt, was sich dauernd neu meldet. */
  private readonly anlaeufe = new Map<string, number>();
  private readonly benutzt = new WeakSet<object>();
  private readonly verdeckt: [THREE.Object3D, number][] = [];
  private readonly ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

  /** Programme, auf die noch gewartet wird. */
  get offen(): number { return this.posten.size; }

  /** Davon die, auf die das Laden warten darf: ohne Netze, deren Material sich dauernd ändert. */
  get wartend(): number { let n = 0; for (const p of this.posten.values()) if (p.zaehlt) n++; return n; }
  /** Fertige Programme, die als Fortschritt des Ladens zählen. */
  fortschritt = 0;

  /** Einmal je Bild: Fertiges freigeben, eine Textur hochladen. `ladend`: Hinter dem Ladebild gibt es keine Frist und, solange niemand ein Fenster bedient, keine Obergrenze je Bild. */
  schritt(gl: THREE.WebGLRenderer, jetzt: number, ladend = false): void {
    this.ladend = ladend;
    const alles = ladend && !this.bedienbar;
    let texturen = alles ? Infinity : 1, frei = alles ? Infinity : FREIGABEN_JE_BILD;
    for (const [art, p] of this.posten) {
      const e = gl.properties.get(p.material) as Eigenschaften, programme = [...e.programs?.values() ?? []];
      // Hinter dem Ladebild drängt nichts. Die Frist zählt erst, wenn jemand etwas vermissen könnte.
      if (ladend) p.seit = jetzt;
      if (jetzt - p.seit < WACHE_FRIST_MS) {
        if (programme.some(q => !q.isReady())) continue;
        p.texturen ??= this.offeneTexturen(gl, p.material, e);
        while (texturen > 0 && p.texturen.length) { const t = p.texturen.pop()!; if (this.fehlt(gl, t)) { gl.initTexture(t); texturen--; } }
        // Ein schon benutztes Programm kostet nichts mehr, auch wenn ein anderes Material es mitbringt.
        const neu = programme.some(q => !this.benutzt.has(q));
        if (p.texturen.length || (neu && frei <= 0)) continue;
        if (neu) frei--;
      }
      for (const q of programme) this.benutzt.add(q);
      this.posten.delete(art); this.fertig.add(art); this.erledigt++; if (p.zaehlt) this.fortschritt++;
    }
  }

  /** Vor dem Zeichnen: neue Netze anmelden, wartende ausblenden. */
  blendeAus(gl: THREE.WebGLRenderer, szene: THREE.Scene, kamera: THREE.Camera, jetzt: number, nurProtokoll = false): void {
    const neue: THREE.Mesh[] = [];
    const marke = this.marke;
    // Mit und ohne Nebel sind es zwei Programme.
    const dunst = szene.fog ? ((szene.fog as THREE.FogExp2).isFogExp2 ? 'q' : 'n') : '-';
    let platz = this.bedienbar ? ANMELDUNGEN_JE_BILD : Infinity;
    const pruefe = (o: THREE.Object3D): void => {
      const sichtbar = o.visible;
      if ((o as THREE.Mesh).isMesh === true && (sichtbar || (o as THREE.InstancedMesh).isInstancedMesh === true) && (o as Markiert)[marke] !== true
        && (sichtbar || this.bereit.get(o) !== (o as THREE.Mesh).material) && o.layers.test(kamera.layers)) {
        const netz = o as THREE.Mesh;
        let wartet = false, neu = false;
        if (this.auftritte && !this.seit.has(o)) this.seit.set(o, jetzt);
        if (!nurProtokoll) for (const m of materialien(netz)) {
          const art = programmart(netz, m) + dunst;
          if (this.fertig.has(art)) continue;
          wartet = true;
          if (!this.posten.has(art) && platz > 0) {
            const ohne = programmart(netz, m, '') + dunst, n = (this.anlaeufe.get(ohne) ?? 0) + 1; this.anlaeufe.set(ohne, n);
            platz--; this.posten.set(art, { material: m, seit: jetzt, texturen: null, zaehlt: n <= 1 + WIEDERHOLT_HOECHSTENS }); this.angemeldet++; neu = true;
          }
        }
        if (neu) neue.push(netz);
        if (wartet) { this.verdeckt.push([o, o.layers.mask]); o.layers.mask = 0; }
        else if (sichtbar) { (o as Markiert)[marke] = true; if (this.auftritte) this.merke(netz, kamera, jetzt); }
        else this.bereit.set(o, netz.material);
      }
      if (sichtbar) { const kinder = o.children; for (let i = 0; i < kinder.length; i++) pruefe(kinder[i]); }
    };
    pruefe(szene);
    if (!neue.length) return;
    // Gleiche Bedingungen wie im Hauptbild: Zeichenziel im linearen Licht, Lichter und Nebel der Szene. Sonst entstünde ein anderes Programm.
    const vorher = gl.getRenderTarget(), gruppe = { traverse: (f: (o: THREE.Object3D) => void) => { for (const o of neue) f(o); }, traverseVisible: () => { /* keine eigenen Lichter */ } };
    gl.setRenderTarget(this.ziel);
    try { gl.compile(gruppe as unknown as THREE.Object3D, kamera, szene); } finally { gl.setRenderTarget(vorher); }
  }

  /**
   * D1096: Die Wache schaltet sich mitten im Spiel ein (Menü, Ortsfenster). Was ohne sie schon zu sehen war, gilt als gezeichnet
   * und wird weder ausgeblendet noch angemeldet. Beim ersten Laden nicht aufrufen, sonst entfällt die Vorbereitung.
   */
  uebernimm(szene: THREE.Scene, kamera: THREE.Camera): void {
    szene.traverseVisible(o => { if ((o as THREE.Mesh).isMesh === true && o.layers.test(kamera.layers)) (o as Markiert)[this.marke] = true; });
  }

  /** Nach dem Zeichnen: Masken zurück. */
  blendeEin(): void {
    for (const [o, maske] of this.verdeckt) o.layers.mask = maske;
    this.verdeckt.length = 0;
  }

  dispose(): void { this.blendeEin(); this.ziel.dispose(); }

  private merke(o: THREE.Mesh, kamera: THREE.Camera, jetzt: number): void {
    o.updateWorldMatrix(true, false);
    _blick.setFromProjectionMatrix(_matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    const g = o.geometry as THREE.BufferGeometry, auge = _ort.setFromMatrixPosition(kamera.matrixWorld);
    if (!g.boundingSphere) g.computeBoundingSphere();
    let abstand = Infinity, imBild = false;
    const n = o instanceof THREE.InstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      _kugel.copy(g.boundingSphere!);
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(i, _matrix); _kugel.applyMatrix4(_matrix); }
      _kugel.applyMatrix4(o.matrixWorld);
      // Bei großen Netzen ist die Kugel grob: Steht die Kamera darin, gilt der Abstand als null.
      const d = Math.max(0, _kugel.center.distanceTo(auge) - _kugel.radius), drin = _blick.intersectsSphere(_kugel);
      if (drin && !imBild) { imBild = true; abstand = d; } else if (drin === imBild) abstand = Math.min(abstand, d);
    }
    let e: THREE.Object3D | null = o; while (e && !e.name) e = e.parent;
    this.auftritte!.push({ name: `${materialien(o)[0]?.name || materialien(o)[0]?.type}/${e?.name ?? '-'}`, wartezeit: jetzt - this.seit.get(o)!, abstand, imBild, ladend: this.ladend, zeit: jetzt, kamera: [auge.x, auge.z] });
  }

  private fehlt(gl: THREE.WebGLRenderer, t: THREE.Texture): boolean {
    // Zuerst der Stand auf der Karte: Schon der Griff nach einem freigegebenen Bild (D1109) entpackte es neu.
    if (!(t.version > 0) || t.isRenderTargetTexture || (gl.properties.get(t) as { __version?: number }).__version === t.version) return false;
    const bild = t.image as { complete?: boolean } | null | undefined;
    return !!bild && bild.complete !== false;
  }

  private offeneTexturen(gl: THREE.WebGLRenderer, m: THREE.Material, e: Eigenschaften): THREE.Texture[] {
    const alle = new Set<THREE.Texture>();
    for (const w of [...Object.values(m), ...Object.values(e.uniforms ?? {}).map(u => u?.value)]) if (w instanceof THREE.Texture && this.fehlt(gl, w)) alle.add(w);
    return [...alle];
  }
}

/** Die eine Wache der Szene. Der Vorlauf beim Laden wartet, bis nichts mehr offen ist. */
export const programmwache = new Programmwache();
if (WACHPROTOKOLL_AN) { programmwache.auftritte = []; (window as unknown as { __programmwache: Programmwache }).__programmwache = programmwache; }
