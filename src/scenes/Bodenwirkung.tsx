/**
 * BRACHLAND — Bodenwirkung im Bild (D579): holt die Bodenereignisse (`spiel/bodenereignis.ts`), fragt den Untergrund
 * (`spiel/untergrund.ts`) und macht sie hör- und sichtbar — Ton je Klasse (`ton/bodenton.ts`), Staub, Spritzer, Matsch,
 * Ringe, Laub, Schneestaub als **ein Teilchen-Pool in einem InstancedMesh**, Fussabdrücke als **zweites InstancedMesh**
 * (Ringpuffer, blenden aus). Kein Objekt je Schritt, keine Zuteilung im Bild.
 *
 * Gemalter Realismus (ADR-0018): wenige weiche Formen (3–5 je Schritt), kein Funkenflug. Beleuchtet im Szenenlicht
 * (`MeshLambertMaterial`, mit Nebel), damit Dämmerung und Nebel der Stimmung sie färben; Staub, Matsch und Abdruck nehmen
 * die Stofffarbe der Klasse, Spritzer/Ring/Laub/Schnee gedeckte Farben — alle aus `content/bodenwirkung.json`, nie die
 * Signalfarbe.
 *
 * Schalter: Einstellung `bodenwirkung`, Adresse `?bodenwirkung=0`. Messung: `window.__bodenwirkung`.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { HoehenFeld } from '../world/lod.js';
import type { Weltdaten } from '../world/osm.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { baueUntergrund, type Bodenprobe } from '../spiel/untergrund.js';
import { BODENWIRKUNG, QUELLEN, WARTESCHLANGE, bodenwirkungAn, type Bodenereignis } from '../spiel/bodenereignis.js';
import { ladeBodenton, spieleBodenton } from '../ton/bodenton.js';
import type { Bodenwirkung as BodenwirkungDaten } from '../data/schema.js';

type Art = keyof BodenwirkungDaten['effekte']['arten'];
const W = BODENWIRKUNG;
const G = 9.81;

/** Weiche Formen als kleine Leinwand-Texturen (je 64 px, einmal je Seite): Fleck, Ring, Sohle. */
function formTextur(art: 'fleck' | 'ring' | 'sohle' | 'blatt'): THREE.Texture {
  const n = 64, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, n, n);
  if (art === 'fleck') {
    const v = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.45, 'rgba(255,255,255,0.7)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v; g.fillRect(0, 0, n, n);
  } else if (art === 'ring') {
    const v = g.createRadialGradient(32, 32, 18, 32, 32, 31);
    v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(0.55, 'rgba(255,255,255,0.9)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v; g.fillRect(0, 0, n, n);
  } else if (art === 'blatt') {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 32, 28, 14, 0.3, 0, Math.PI * 2); g.fill();
  } else {
    // Sohle (Stiefel, rechter Fuss, Spitze nach oben = −Z): Ballen und Ferse, weiche Kante — kein Profil (kein Mikrorauschen).
    g.filter = 'blur(2px)'; g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(33, 20, 13, 17, 0.08, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(31, 47, 10, 13, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(23, 22, 17, 24);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lambert mit Deckkraft je Instanz (`aAlpha`) — Farbe über `instanceColor`, Form über `map`. */
function baueMaterial(map: THREE.Texture, polygonOffset = false): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset, polygonOffsetFactor: polygonOffset ? -2 : 0, polygonOffsetUnits: polygonOffset ? -2 : 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlpha;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  m.customProgramCacheKey = () => `bodenwirkung-${polygonOffset}`;
  return m;
}

interface Teilchen {
  art: Art; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  alter: number; leben: number; groesse: number; wachsen: number; schwere: number; bremse: number;
  deckkraft: number; boden: number; dreh: number; drehV: number; farbe: THREE.Color; flach: boolean; blatt: boolean;
}
interface Abdruck { x: number; y: number; z: number; richtung: number; links: boolean; alter: number; farbe: THREE.Color; nx: number; nz: number }

/**
 * D592 (A-65 (b)): Soulframe bringt Schnee als Wetter der Jahreszeit (Devstream 19, Preludes 17.5 „procedural snow
 * weather“ auf dem dynamischen Wetter), nicht als feste Höhengrenze. BRACHLAND hat noch kein Wetter und keine Jahreszeit —
 * bis dahin bleibt die Schneeklasse ohne Quelle. `?schneedecke=1` legt zur Probe überall Schnee (Ton, Schneestaub,
 * Abdrücke; das Gelände bleibt grün — das Bild ist Sache der Welt).
 */
const SCHNEE_PROBE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('schneedecke') === '1';

export function Bodenwirkung({ feld, welt, aufbruch }: { feld: HoehenFeld; welt: Weltdaten; aufbruch: boolean }) {
  const camera = useThree(s => s.camera);
  const untergrund = useMemo(() => baueUntergrund({
    biom: feld.biom, wasserTiefe: feld.wasserTiefe, nass: feld.nass,
    welt, breiteMeter: feld.breiteMeter, tiefeMeter: feld.tiefeMeter, aufbruch,
    ...(SCHNEE_PROBE ? { schnee: () => 1 } : {}),
  }, W.untergrund), [feld, welt, aufbruch]);
  const boden = useMemo(() => trittflaeche(feld), [feld]);

  const pool = W.effekte.poolMax, maxAbdruck = W.effekte.abdruck.max;
  const { teilchenMesh, abdruckMesh, blattMesh, alphaT, alphaA, materialien } = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1);
    const fleck = baueMaterial(formTextur('fleck')), ring = baueMaterial(formTextur('ring'));
    const sohle = baueMaterial(formTextur('sohle'), true), blatt = baueMaterial(formTextur('blatt'));
    // Je Form ein InstancedMesh (ein Zeichenaufruf je Form): Fleck (Staub, Spritzer, Matsch, Schnee), Ring, Blatt, Sohle.
    const mk = (mat: THREE.Material, n: number) => {
      const g = quad.clone();
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aAlpha', a);
      const m = new THREE.InstancedMesh(g, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      m.count = 0; m.frustumCulled = false; m.renderOrder = 2;
      return { m, a };
    };
    const t = mk(fleck, pool), r = mk(ring, Math.max(8, pool >> 3)), b = mk(blatt, Math.max(8, pool >> 2)), s = mk(sohle, maxAbdruck);
    s.m.renderOrder = 1;
    return { teilchenMesh: t.m, alphaT: t.a, abdruckMesh: s.m, alphaA: s.a, blattMesh: { ring: r, blatt: b },
      materialien: [fleck, ring, sohle, blatt, quad] };
  }, [pool, maxAbdruck]);
  useEffect(() => () => {
    for (const m of materialien) {
      if (m instanceof THREE.Material) { (m as THREE.MeshLambertMaterial).map?.dispose(); m.dispose(); } else m.dispose();
    }
    for (const mesh of [teilchenMesh, abdruckMesh, blattMesh.ring.m, blattMesh.blatt.m]) { mesh.geometry.dispose(); mesh.dispose(); }
  }, [materialien, teilchenMesh, abdruckMesh, blattMesh]);
  useEffect(() => { if (bodenwirkungAn()) ladeBodenton(); }, []);

  const teilchen = useRef<Teilchen[]>([]);
  const abdruecke = useRef<Abdruck[]>([]);
  const naechsterAbdruck = useRef(0);
  const zufall = useRef(0x2f6b1d3);
  const messung = useRef({ ereignisse: 0, ms: 0, msSpitze: 0, bilder: 0 });
  const hilfs = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), qz: new THREE.Quaternion(),
    qr: new THREE.Quaternion(), n: new THREE.Vector3(),
    v: new THREE.Vector3(), s: new THREE.Vector3(), flach: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
    achse: new THREE.Vector3(0, 0, 1), farbe: new THREE.Color(), weiss: new THREE.Color(1, 1, 1) }), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as unknown as { __bodenwirkung?: unknown }).__bodenwirkung = {
      get teilchen() { return teilchen.current.length; },
      get abdruecke() { return abdruecke.current.length; },
      get messung() { return { ...messung.current, msMittel: messung.current.ms / Math.max(1, messung.current.bilder) }; },
      get untergrund() { return untergrund.statistik(); },
      get quellen() { return { ...QUELLEN }; },
      probe: (x: number, z: number) => untergrund.probe(x, z),
      /** Kamera in der Welt — Messhilfe, um Orte je Klasse zu finden (`suche`). */
      get kamera() { return camera.position.toArray(); },
      /** Klassen im Umkreis `r` m um (x, z), Raster `schritt` m: je Klasse die nächste Stelle. */
      suche: (x: number, z: number, r = 200, schritt = 2) => {
        const beste: Record<string, [number, number, number]> = {};
        for (let dx = -r; dx <= r; dx += schritt) for (let dz = -r; dz <= r; dz += schritt) {
          const k = untergrund.rechne(x + dx, z + dz).klasse, d = Math.hypot(dx, dz);
          if (!beste[k] || beste[k][2] > d) beste[k] = [x + dx, z + dz, d];
        }
        return beste;
      },
      speicherKB: Math.round((pool * (64 + 12 + 4) + maxAbdruck * (64 + 12 + 4) + 4 * 64 * 64 * 4) / 1024),
    };
  }, [untergrund, pool, maxAbdruck, camera]);

  const wurf = () => {
    // Xorshift — eigener Strom, damit kein anderer Zufall der Welt verschoben wird.
    let x = zufall.current; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; zufall.current = x >>> 0;
    return (x >>> 0) / 4294967296;
  };

  const erzeuge = (e: Bodenereignis, probe: Bodenprobe) => {
    const je = W.effekte.je[probe.klasse];
    if (!je) return;
    const y0 = boden.hoehe(e.x, e.z);
    const spiegel = y0 + Math.max(0, feld.wasserTiefe(e.x, e.z));
    const k = Math.sqrt(e.staerke);
    const mehr = e.art === 'landung' ? 2.2 : e.art === 'rolle' ? 1.6 : e.art === 'bremsen' ? 1.4 : 1;
    for (const art of je.teilchen) {
      // Staub steigt nicht von nassem Boden.
      if (art === 'staub' && probe.nass) continue;
      const a = W.effekte.arten[art];
      if (!a) continue;
      const n = Math.min(12, Math.round(a.anzahl * mehr * Math.pow(e.staerke, 0.7)));
      if (a.farbe === 'boden') hilfs.farbe.set(je.farbe).lerp(hilfs.weiss, a.hell);
      else hilfs.farbe.set(a.farbe);
      for (let i = 0; i < n; i++) {
        if (teilchen.current.length >= pool) teilchen.current.shift();
        const w = wurf() * Math.PI * 2, r = 0.5 + wurf() * 0.5;
        const unten = a.flach || art === 'spritzer' || art === 'ring' ? spiegel : y0;
        teilchen.current.push({
          art, x: e.x + Math.cos(w) * 0.08 * r, y: unten + (a.flach ? 0.015 : 0.04), z: e.z + Math.sin(w) * 0.08 * r,
          vx: Math.cos(w) * a.weit * k * r, vy: a.hoch * k * (0.6 + 0.4 * wurf()), vz: Math.sin(w) * a.weit * k * r,
          alter: 0, leben: a.leben * (0.8 + 0.4 * wurf()) * (a.flach ? Math.min(1.8, k) : 1),
          groesse: a.groesse * (0.8 + 0.4 * wurf()) * (a.flach ? k : 1), wachsen: a.wachsen * (a.flach ? k : 1),
          schwere: a.schwere, bremse: a.bremse, deckkraft: a.deckkraft, boden: unten,
          dreh: wurf() * Math.PI * 2, drehV: art === 'laub' ? (wurf() - 0.5) * 8 : 0,
          farbe: hilfs.farbe.clone(), flach: a.flach, blatt: art === 'laub',
        });
      }
    }
    if ((je.abdruck || (probe.nass && W.untergrund.nass.weich.includes(probe.klasse))) && (e.art === 'schritt' || e.art === 'landung')) {
      const ab = W.effekte.abdruck;
      hilfs.farbe.set(je.farbe).multiplyScalar(1 - ab.dunkel);
      // Neigung des Bodens unter der Sohle aus zwei Höhen (Abdruck liegt am Hang auf).
      const d = 0.15, nx = (boden.hoehe(e.x - d, e.z) - boden.hoehe(e.x + d, e.z)) / (2 * d), nz = (boden.hoehe(e.x, e.z - d) - boden.hoehe(e.x, e.z + d)) / (2 * d);
      const setze = (x: number, z: number, links: boolean) => {
        const a: Abdruck = { x, y: boden.hoehe(x, z) + 0.012, z, richtung: e.richtung, links, alter: 0, farbe: hilfs.farbe.clone(), nx, nz };
        if (abdruecke.current.length < ab.max) abdruecke.current.push(a);
        else { abdruecke.current[naechsterAbdruck.current] = a; naechsterAbdruck.current = (naechsterAbdruck.current + 1) % ab.max; }
      };
      if (e.art === 'landung') {
        // Beide Füsse, eine Spur breit (rund 18 cm) auseinander.
        const qx = Math.cos(e.richtung) * 0.09, qz = -Math.sin(e.richtung) * 0.09;
        setze(e.x - qx, e.z - qz, true); setze(e.x + qx, e.z + qz, false);
      } else setze(e.x, e.z, e.bein === 0);
    }
  };

  useFrame((_, dtRoh) => {
    const an = bodenwirkungAn();
    const t0 = performance.now();
    const dt = Math.min(dtRoh, 0.1);
    if (!an) {
      WARTESCHLANGE.length = 0;
      if (teilchen.current.length || abdruecke.current.length) { teilchen.current.length = 0; abdruecke.current.length = 0; }
    }
    // ---- Ereignisse
    const reich = W.ereignis.reichweite;
    for (const e of WARTESCHLANGE) {
      const abstand = Math.hypot(camera.position.x - e.x, camera.position.z - e.z);
      if (abstand > reich) continue;
      const probe = untergrund.probe(e.x, e.z);
      spieleBodenton(probe.klasse, e, Math.max(0, 1 - abstand / reich));
      erzeuge(e, probe);
      messung.current.ereignisse++;
    }
    WARTESCHLANGE.length = 0;

    // ---- Teilchen fortschreiben und zeichnen
    const h = hilfs;
    camera.getWorldQuaternion(h.q);
    let nt = 0, nr = 0, nb = 0;
    const liste = teilchen.current;
    for (let i = liste.length - 1; i >= 0; i--) {
      const p = liste[i];
      p.alter += dt;
      if (p.alter >= p.leben) { liste.splice(i, 1); continue; }
      const daempf = Math.exp(-p.bremse * dt);
      p.vx *= daempf; p.vz *= daempf; p.vy = p.vy * daempf - p.schwere * G * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.boden && !p.flach) {
        // Aufgekommen: Spritzer und Matsch verschwinden im Boden/Wasser, Laub bleibt liegen und blendet aus.
        if (p.art === 'spritzer' || p.art === 'matsch') { liste.splice(i, 1); continue; }
        p.y = p.boden; p.vx = p.vy = p.vz = 0; p.drehV = 0;
      }
      p.dreh += p.drehV * dt;
      const tl = p.alter / p.leben;
      const alpha = p.deckkraft * Math.min(1, p.alter / 0.08) * Math.pow(1 - tl, 1.5);
      const g = p.groesse + p.wachsen * p.alter;
      h.v.set(p.x, p.y, p.z);
      if (p.flach) h.qz.copy(h.flach);
      else h.qz.copy(h.q).multiply(h.qr.setFromAxisAngle(h.achse, p.dreh));
      h.s.set(g, p.blatt ? g * 0.55 : g, g);
      h.m.compose(h.v, h.qz, h.s);
      const ziel = p.art === 'ring' ? blattMesh.ring : p.blatt ? blattMesh.blatt : null;
      if (ziel) {
        const j = p.art === 'ring' ? nr++ : nb++;
        if (j >= ziel.m.instanceMatrix.count) continue;
        ziel.m.setMatrixAt(j, h.m); ziel.m.setColorAt(j, p.farbe); (ziel.a.array as Float32Array)[j] = alpha;
      } else {
        teilchenMesh.setMatrixAt(nt, h.m); teilchenMesh.setColorAt(nt, p.farbe); (alphaT.array as Float32Array)[nt] = alpha;
        nt++;
      }
    }
    const fertig = (m: THREE.InstancedMesh, a: THREE.InstancedBufferAttribute, n: number) => {
      m.count = n;
      if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; a.needsUpdate = true; }
    };
    fertig(teilchenMesh, alphaT, nt);
    fertig(blattMesh.ring.m, blattMesh.ring.a, Math.min(nr, blattMesh.ring.m.instanceMatrix.count));
    fertig(blattMesh.blatt.m, blattMesh.blatt.a, Math.min(nb, blattMesh.blatt.m.instanceMatrix.count));

    // ---- Abdrücke: altern, ausblenden (letztes Drittel), flach am Hang
    const ab = W.effekte.abdruck;
    let na = 0;
    for (const a of abdruecke.current) {
      a.alter += dt;
      if (a.alter >= ab.leben) continue;
      const alpha = ab.deckkraft * Math.min(1, (ab.leben - a.alter) / (ab.leben / 3));
      h.v.set(a.x, a.y, a.z);
      // Erst flach legen, dann um die Laufrichtung drehen (Spitze nach vorn = −Z bei Gier 0), dann der Hang.
      h.qz.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a.richtung).multiply(h.flach);
      h.qz.premultiply(h.qr.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, h.n.set(a.nx, 1, a.nz).normalize()));
      h.s.set(a.links ? -ab.breite * 2.4 : ab.breite * 2.4, ab.laenge * 1.15, 1);
      h.m.compose(h.v, h.qz, h.s);
      abdruckMesh.setMatrixAt(na, h.m); abdruckMesh.setColorAt(na, a.farbe); (alphaA.array as Float32Array)[na] = alpha;
      na++;
    }
    if (na === 0 && abdruecke.current.length) { abdruecke.current.length = 0; naechsterAbdruck.current = 0; }
    fertig(abdruckMesh, alphaA, na);

    const ms = performance.now() - t0;
    messung.current.ms += ms; messung.current.bilder++; messung.current.msSpitze = Math.max(messung.current.msSpitze, ms);
  });

  return (
    <>
      <primitive object={abdruckMesh} />
      <primitive object={teilchenMesh} />
      <primitive object={blattMesh.ring.m} />
      <primitive object={blattMesh.blatt.m} />
    </>
  );
}
