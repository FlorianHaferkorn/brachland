/**
 * BRACHLAND — Kampfablauf am Flussvater im Bild (D1787, `?flutkampf=1`): führt `world/flutkampf.ts`, hängt drei Gitterleuchten ans Wehr und stellt den Ton.
 * Schwarzes Wasser und Sog zeichnet der Wasserstoff selbst (`world/bandmaterial.ts`).
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Regentenbild } from '../spiel/regentenkampf.js';
import { wehrton } from '../ton/wehrton.js';
import { FLUTKAMPF, flutkampfstand, gluehlicht, netzspannung, PUMPMENGE, taktFlutkampf } from '../world/flutkampf.js';
import { PUMPSTROM } from '../world/flutpegel.js';
import { WASSERLAGE } from './Welslang.js';
import { useSpielbild } from './spielbild.js';

/** `?flutphase=1…3` hält den Abschnitt für Bilder fest, ohne Kampf. */
const FEST = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('flutphase');

/** Masse der Ovalleuchte in Metern (Mlight 81-3202, 185 × 125 × 105 mm, 60 W; nur angesehen, elektrikshop.de). */
const LEUCHTE = { hoch: .185, breit: .125, tief: .105, sockel: .03 } as const;
/**
 * Stammstück Gitterleuchte: ovaler Gusssockel, geripptes Glas, Drahtbügel. Ursprung auf der Wand, −x zeigt in den Raum, y nach oben.
 * `glas` leuchtet, `guss` nicht.
 */
export function gitterleuchte(): { guss: THREE.BufferGeometry; glas: THREE.BufferGeometry } {
  const { hoch, breit, tief, sockel } = LEUCHTE, gerade = (hoch - breit) / 2, huelle = (r: number, lang: number, t: number, rippen: number) => {
    // Halbes Langrund: y und z im Umriss, −x als Höhe.
    const g = new THREE.SphereGeometry(1, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), h = p.getY(i), z = p.getZ(i), rund = Math.hypot(x, z), f = Math.max(0, 1 - Math.max(0, h) ** 3.5) ** (1 / 3.5), q = rund > 1e-4 ? 1 / rund : 0, rippe = 1 - rippen * (i % 41 % 2), voll = rund < 1e-4 ? 0 : f;
      p.setXYZ(i, -h * t, x * q * voll * r * rippe + Math.sign(Math.abs(x) < 1e-4 ? 0 : x) * lang * Math.min(1, voll * 1.0), z * q * voll * r * rippe); }
    g.computeVertexNormals(); return g;
  };
  const glas = huelle(breit / 2 - .012, gerade, tief - sockel, .035).translate(-sockel, 0, 0);
  const umriss = new THREE.Shape(); umriss.absarc(0, gerade, breit / 2, 0, Math.PI, false); umriss.absarc(0, -gerade, breit / 2, Math.PI, Math.PI * 2, false);
  const platte = new THREE.ExtrudeGeometry(umriss, { depth: sockel - .006, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 1, curveSegments: 10 }).rotateY(-Math.PI / 2);
  const draht = (punkte: [number, number, number][]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p))), 18, .0022, 5);
  const b = breit / 2 - .003, h = hoch / 2 - .003, t = tief + .004, buegel = [-.032, .032].map(y => draht([[-sockel, y, -b], [-t * .75, y, -b * .93], [-t, y, -b * .5], [-t, y, b * .5], [-t * .75, y, b * .93], [-sockel, y, b]]));
  buegel.push(draht([[-sockel, -h, 0], [-t * .75, -h * .96, 0], [-t, -h * .68, 0], [-t, h * .68, 0], [-t * .75, h * .96, 0], [-sockel, h, 0]]));
  // Stahlpanzerrohr der Zuleitung, nach oben weg.
  const rohr = new THREE.CylinderGeometry(.009, .009, .55, 7).translate(-.014, hoch / 2 + .27, 0), teile = [platte, ...buegel, rohr].map(g => { const o = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(o.attributes)) if (n !== 'position' && n !== 'normal') o.deleteAttribute(n); return o; });
  const guss = mergeGeometries(teile)!; for (const g of teile) g.dispose(); return { guss, glas };
}

/** Ort auf der Wand; `rund`: Halbmesser eines Pfeilerkopfs, 0 an ebener Wand. */
export interface Lampenort { x: number; y: number; z: number; rund: number }

/** Beleuchtete Wand um jede Lampe. Sie hellt auf, was schon im Bild steht (Bild × (1 + Licht)), und kostet kein Licht der Szene. */
function wandschein(orte: readonly Lampenort[]): THREE.BufferGeometry {
  const ort: number[] = [], uv: number[] = [], R = 1.5, n = 14, am = (o: Lampenort, u: number, v: number) => { const s = u * R, y = o.y + v * R; if (!o.rund) return [o.x - .012, y, o.z + s]; const w = Math.max(-1.45, Math.min(1.45, s / o.rund)), r = o.rund + .02; return [o.x + o.rund - Math.cos(w) * r, y, o.z + Math.sin(w) * r]; };
  for (const o of orte) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const u = (i + a) / n * 2 - 1, v = (j + b) / n * 2 - 1; ort.push(...am(o, u, v)); uv.push(u * R, v * R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}

export function Flutkampf({ kampf, leib, lampen, sirene, tot, ziel }: { kampf: React.RefObject<Regentenbild | null>; /** Lager des Flussvaters. */ leib: readonly [number, number, number]; lampen: readonly Lampenort[];
  /** Hier steht die Sirene, nur für die Lautstärke. */ sirene: readonly [number, number]; tot: boolean; ziel: React.RefObject<THREE.Object3D | null> }) {
  const ton = useMemo(wehrton, []), stand = useRef(flutkampfstand());
  const bau = useMemo(() => {
    const gruppe = new THREE.Group(), { guss, glas } = gitterleuchte(), m = new THREE.Matrix4(), schein = wandschein(lampen); gruppe.name = 'Wehrlampen';
    const gussstoff = new THREE.MeshStandardMaterial({ color: '#55564f', roughness: .75, metalness: .35 }), glasstoff = new THREE.MeshStandardMaterial({ color: '#6c6a5e', roughness: .32, emissive: '#ffb566', emissiveIntensity: 0 });
    const scheinstoff = new THREE.ShaderMaterial({ uniforms: { licht: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec2 vO; void main(){ vO = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // Beleuchtungsstärke auf der Wand: I·d/(r²+d²)^1,5, d = Abstand des Glaskörpers. Der Sockel wirft unten und oben keinen Schatten, so flach ist er.
      fragmentShader: 'varying vec2 vO; uniform float licht; void main(){ float d = .14, q = dot(vO,vO); gl_FragColor = vec4(vec3(1.,.56,.24)*licht*.062/pow(q+d*d,1.5)*.14*(1.-smoothstep(1.1,2.1,q)),1.); }' });
    const hofstoff = new THREE.SpriteMaterial({ map: hofbild(), color: '#ffab5c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const a = new THREE.InstancedMesh(guss, gussstoff, lampen.length), b = new THREE.InstancedMesh(glas, glasstoff, lampen.length); a.castShadow = false; a.receiveShadow = b.receiveShadow = true; a.name = 'Gitterleuchte'; b.name = 'Gitterleuchte Glas';
    lampen.forEach((o, i) => { m.makeTranslation(o.x, o.y, o.z); a.setMatrixAt(i, m); b.setMatrixAt(i, m); const s = new THREE.Sprite(hofstoff); s.position.set(o.x - .09, o.y, o.z); s.scale.setScalar(1.1); s.renderOrder = 4; s.visible = false; gruppe.add(s); });
    const w = new THREE.Mesh(schein, scheinstoff); w.name = 'Wandschein'; w.renderOrder = 3; w.visible = false; gruppe.add(a, b, w);
    return { gruppe, glasstoff, scheinstoff, hofstoff, w, loese() { guss.dispose(); glas.dispose(); schein.dispose(); a.dispose(); b.dispose(); gussstoff.dispose(); glasstoff.dispose(); scheinstoff.dispose(); hofstoff.map!.dispose(); hofstoff.dispose(); } };
  }, [lampen]);
  useEffect(() => () => bau.loese(), [bau]);
  useEffect(() => { FLUTKAMPF[4] = leib[0] + WASSERLAGE.ort[0]; FLUTKAMPF[5] = leib[2] + WASSERLAGE.ort[2]; FLUTKAMPF[6] = leib[0]; FLUTKAMPF[7] = leib[2]; return () => { FLUTKAMPF.fill(0); PUMPSTROM[0] = 0; ton.aus(); }; }, [leib, ton]);
  useSpielbild((_, dt) => {
    const k = kampf.current, s = stand.current, schritt = Math.min(dt, .1);
    if (FEST === null) taktFlutkampf(s, schritt, k ? k.stufe : -1, tot || k?.phase === 'gefallen');
    else { const p = Number(FEST); FLUTKAMPF[0] = p >= 2 ? 40 : 0; FLUTKAMPF[1] = p >= 2 ? 1 : 0; FLUTKAMPF[2] = p >= 3 ? netzspannung(10) : 0; FLUTKAMPF[3] = p >= 3 ? 1 : 0; PUMPSTROM[0] = FLUTKAMPF[3] * PUMPMENGE; }
    const licht = gluehlicht(FLUTKAMPF[2]), an = licht > .002; bau.glasstoff.emissiveIntensity = 9 * licht; bau.scheinstoff.uniforms.licht.value = licht; bau.hofstoff.opacity = .30 * licht; bau.w.visible = an;
    for (const n of bau.gruppe.children) if (n instanceof THREE.Sprite) n.visible = an;
    const p = ziel.current?.position; ton.takt(schritt, s.strom, FLUTKAMPF[3], p ? Math.hypot(p.x - sirene[0], p.z - sirene[1]) : 30);
  }, .1);
  return <primitive object={bau.gruppe} />;
}
/** Lichthof im Regen: heller Kern, lang auslaufend. */
function hofbild(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, 'rgba(255,255,255,.55)'); g.addColorStop(.35, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
