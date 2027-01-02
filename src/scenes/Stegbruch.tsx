/**
 * BRACHLAND — Steg am Flussvater im Bild (D1787, `?flutkampf=1`): zeichnet `world/stegbruch.ts`, meldet die Bretter als Trittfläche und lässt ihn beim ersten Schlag brechen.
 * Platzhalter: Bretter aus dem Stammstück `bohle`, glatte Rundpfosten. Die Formen nach dem Zielbild baut der Wehr-Chat (D1786).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Regentenbild } from '../spiel/regentenkampf.js';
import { bohle, meldeSteg } from '../world/bachsteg.js';
import { ladeBild } from '../world/bildspeicher.js';
import type { HoehenFeld } from '../world/lod.js';
import { brichSteg, raeumeSteg, stelleSteg, taktSteg, type Steg } from '../world/stegbruch.js';
import { trittflaeche } from '../world/trittflaeche.js';
import { useSpielbild } from './spielbild.js';

/** `?flutphase=2` und `3` zeigen den See nach dem Bruch. */
const FEST = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('flutphase');
/** So weit muss die Figur nach einer Niederlage fort sein, damit niemand sieht, wie der Steg wieder dasteht. */
const FORT = 30;
const SORTEN = 4, MASS = { brett: [.2, .04], balken: [.1, .14], joch: [.1, .12] } as const;

export function Stegbruch({ steg, feld, mitte, leib, kampf, tot, ziel }: { steg: Steg; feld: HoehenFeld; /** Mitte des Durchlasses. */ mitte: readonly [number, number];
  /** Kreise des Leibs; wer fort ist, steht weit draussen. */ leib: readonly { x: number; z: number; r: number }[]; kampf: React.RefObject<Regentenbild | null>; tot: boolean; ziel: React.RefObject<THREE.Object3D | null> }) {
  const bau = useMemo(() => {
    const gruppe = new THREE.Group(), weg: { dispose(): void }[] = []; gruppe.name = 'Steg';
    const [map, normalMap] = ['', '-relief'].map(art => { const t = ladeBild(`/material/dorf-holz${art}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (!art) t.colorSpace = THREE.SRGBColorSpace; weg.push(t); return t; });
    // Verwittertes, nasses Holz wirft rund ein Sechstel des Lichts zurück; Karte und Eckfarben allein ergäben halb so viel und läsen sich als Teer.
    const holz = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: .8 }); holz.color.setRGB(1.12, 1.12, 1.1); holz.normalScale.setScalar(.6); weg.push(holz);
    const netz = (g: THREE.BufferGeometry, n: number, name: string) => { const m = new THREE.InstancedMesh(g, holz, Math.max(1, n)); m.count = n; m.name = name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); weg.push(g, m); gruppe.add(m); return m; };
    const ganz = Array.from({ length: SORTEN }, (_, k) => { const teile = steg.bretter.filter((_, i) => i % SORTEN === k); return { netz: netz(bohle(1787 + k, 1, .2, .04), teile.length, 'Steg Brett'), teile }; });
    // Die Stücke haben ihren Ursprung in der Mitte, die Bohle an der Oberkante.
    const satz = (art: 'brett' | 'balken' | 'joch', k: number, n: number) => { const [breit, dick] = MASS[art], teile = steg.stuecke.filter(s => s.art === art).filter((_, i) => i % n === k); return { netz: netz(bohle(1797 + k, 1, breit, dick).translate(0, dick / 2, 0), teile.length, `Steg ${art}`), teile }; };
    const bruch = [...[0, 1, 2, 3].map(k => satz('brett', k, SORTEN)), satz('balken', 0, 1), satz('joch', 0, 1)];
    const rund = new THREE.CylinderGeometry(.94, 1, 1, 11, 6), p = rund.getAttribute('position') as THREE.BufferAttribute, farbe = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const w = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), f = 1 + .05 * Math.sin(w * 3 + 1) + .03 * Math.sin(w * 7), h = .5 + .28 * Math.max(0, p.getY(i) * 2); if (r > .01) p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); farbe.set([h, h * .95, h * .88], i * 3); }
    rund.setAttribute('color', new THREE.BufferAttribute(farbe, 3)); rund.computeVertexNormals(); const pfosten = netz(rund, steg.pfosten.length, 'Steg Pfosten'), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    steg.pfosten.forEach((o, i) => pfosten.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, (o.oben + o.unten) / 2, o.z), q.setFromEuler(e.set(.03 * Math.sin(i * 5), i * 1.7, .035 * Math.cos(i * 3))), new THREE.Vector3(o.r, o.oben - o.unten, o.r))));
    return { gruppe, ganz, bruch, loese: () => { for (const w of weg) w.dispose(); } };
  }, [steg]);
  useEffect(() => bau.loese, [bau]);
  const hilf = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), v: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  const lege = () => {
    const { m, q, e, v, s } = hilf, setze = (n: THREE.InstancedMesh, i: number, x: number, y: number, z: number, gier: number, kipp: number, roll: number, lang: number, da: boolean) => { const g = da ? 1 : 0; n.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromEuler(e.set(kipp, gier, roll)), s.set(g, g, g * lang))); };
    for (const { netz, teile } of bau.ganz) { teile.forEach((b, i) => setze(netz, i, b.x, b.y, b.z, b.gier, 0, 0, b.lang, steg.uhr < b.bricht)); netz.instanceMatrix.needsUpdate = true; }
    // Balken und Joche stehen schon vor dem Bruch da, halbe Bretter erst danach.
    for (const { netz, teile } of bau.bruch) { teile.forEach((t, i) => setze(netz, i, t.x, t.y, t.z, t.gier, t.kipp, t.roll, t.lang, t.da || (t.art !== 'brett' && steg.uhr < t.bricht))); netz.instanceMatrix.needsUpdate = true; }
  };
  const tritt = useRef<(() => void)[]>([]), fertig = useRef(false);
  /** Trittfelder ohne Halt abmelden; die Figur fällt dann ins flache Wasser. */
  const trage = () => { const f = steg.felder; if (steg.uhr < 0 && !tritt.current.length) tritt.current = f.map(({ ecken }) => { const g = new THREE.BufferGeometry(), y = steg.hoehe; g.setAttribute('position', new THREE.Float32BufferAttribute(ecken.flatMap(([x, z]) => [x, y, z]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const ab = trittflaeche(feld).anmelden([g], true); return () => { ab(); g.dispose(); }; }); else if (steg.uhr >= 0) f.forEach((o, i) => { if (steg.uhr >= o.bricht && tritt.current[i]) { tritt.current[i]!(); tritt.current[i] = undefined as never; } }); if (tritt.current.every(t => !t)) tritt.current = []; };
  useLayoutEffect(() => {
    if (tot || Number(FEST) >= 2) raeumeSteg(steg);
    const ab = meldeSteg(feld, steg.traegt); trage(); lege();
    return () => { ab(); for (const t of tritt.current) t?.(); tritt.current = []; stelleSteg(steg); };
    // `tot` zählt nur beim Aufbau: Im laufenden Spiel treiben die Bretter mit dem Auslauf davon.
  }, [steg, feld, bau]);
  useSpielbild((_, dt) => {
    const k = kampf.current, f = ziel.current?.position, kreise = leib.filter(h => h.x < 1e6).map(h => [h.x, h.z, h.r] as const);
    if (steg.uhr < 0 && k?.phase === 'aktiv') brichSteg(steg);
    else if (steg.uhr >= 0 && !k && !tot && FEST === null && f && Math.hypot(f.x - steg.pfosten[0]!.x, f.z - steg.pfosten[0]!.z) > FORT) { stelleSteg(steg); fertig.current = false; trage(); lege(); return; }
    if (taktSteg(steg, Math.min(dt, .05), feld, mitte, kreise)) { if (!fertig.current) { trage(); fertig.current = !tritt.current.length; } lege(); }
  }, .12);
  return <primitive object={bau.gruppe} />;
}
