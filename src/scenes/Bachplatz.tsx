/** D1081: Steine, Durchlass, Zaunrest und Bewuchs am Bachplatz (`?stueck=1`). Die Lagen kommen aus `world/bachplatzbau.ts`. */
import { UNTERGRUND_AN } from '../spiel/fussspuren.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_INSTANZ, mitWindfeld } from '../world/windfeld.js';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { SPIELPAUSE } from './spielbild.js';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { bohle, flachstein, steingrau } from '../world/bachsteg.js';
import type { Bachplatz as Platz } from '../world/bachplatz.js';
import { bewuchs, durchlass, kniesteine, saumsteine, stufenbloecke, ZAUN, type Lage } from '../world/bachplatzbau.js';
import { ladeBild } from '../world/bildspeicher.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { mitDurchlicht } from '../world/ortlicht.js';
import { PALETTE } from '../world/palette.js';
import { trittflaeche, trittnetz } from '../world/trittflaeche.js';

const FINDLINGE = ['a', 'b', 'c'].map(x => `/props/findling_scan_${x}.glb`), FARNE = ['a', 'b', 'c'].map(x => `/props/farn_scan_${x}.glb`);
const KRAUT = '/props/kraut_scan_hof.glb?v=747', KRAUTNAMEN = ['nessel_a', 'nessel_b', 'kraut_a', 'kraut_b'];
/** Ab hier zeichnet der Platz nichts mehr; Steine und Kraut sind dann unter zwei Bildpunkten groß. */
const WEIT = 90;

const netzAus = (o: THREE.Object3D) => { let m: THREE.Mesh | undefined; o.traverse(k => { if (!m && k instanceof THREE.Mesh) m = k; }); return m!; };

export function Bachplatz({ feld, platz, ziel }: { feld: HoehenFeld; platz: Platz; ziel: React.RefObject<THREE.Object3D | null> }) {
  const steine = useGLTF(FINDLINGE), farne = useGLTF(FARNE), { scene: kraut } = useGLTF(KRAUT);
  const { gruppe, tritt, zeit, entsorge } = useMemo(() => {
    const gruppe = new THREE.Group(), weg: { dispose(): void }[] = [], tritt: THREE.BufferGeometry[] = [], zeit = { value: 0 };
    const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
    const bilder = new Map<string, THREE.Texture>();
    const bild = (name: string, farbig: boolean, wiederholt = true) => {
      let t = bilder.get(name);
      if (!t) {
        t = ladeBild(`/material/${name}.webp`);
        if (wiederholt) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.flipY = wiederholt; t.anisotropy = 4;
        if (farbig) t.colorSpace = THREE.SRGBColorSpace;
        bilder.set(name, t); weg.push(t);
      }
      return t;
    };
    const stoff = (name: string, farbe: string, extra: THREE.MeshStandardMaterialParameters = {}, wiederholt = true) => {
      const m = new THREE.MeshStandardMaterial({ map: bild(name + '-farbe', true, wiederholt), normalMap: bild(name + '-normal', false, wiederholt), color: farbe, roughness: .9, ...extra });
      weg.push(m);
      return m;
    };
    // Scan-Karten sind Modulation um 0,5: Der Farbton kommt aus der Palette, doppelt genommen (`scanBasis`).
    const modulation = (name: string, art: 'findling' | 'farn') => {
      const m = stoff(name, '#ffffff', { roughness: 1 }, false);
      m.map!.colorSpace = THREE.NoColorSpace;
      m.color.set(PALETTE.attrappe[art]).multiplyScalar(2);
      return m;
    };
    const o = new THREE.Object3D(), ton = new THREE.Color();
    o.rotation.order = 'YXZ';
    /** Eine Instanzgruppe; `form` ist das Grundmaß der Vorlage, auf das die Lage skaliert. */
    const streue = (g: THREE.BufferGeometry, m: THREE.Material, lagen: readonly Lage[], form: THREE.Vector3, schatten: boolean, nass = false, vorlage?: THREE.Matrix4) => {
      if (!lagen.length) return;
      const netz = new THREE.InstancedMesh(g, m, lagen.length);
      lagen.forEach((l, i) => {
        o.position.set(l.x, l.y, l.z); o.rotation.set(l.neigung, l.dreh, l.neigung * .6);
        o.scale.set(l.breit / form.x, l.hoch / form.y, l.tief / form.z); o.updateMatrix();
        netz.setMatrixAt(i, vorlage ? o.matrix.multiply(vorlage) : o.matrix);
        // Nahe am Wasser ist Stein dunkel, darüber trocknet er hell ab.
        const p = nass ? platz.profil(l.x, l.z) : undefined;
        netz.setColorAt(i, ton.setScalar(p ? THREE.MathUtils.lerp(.62, 1, THREE.MathUtils.smoothstep(p.rand, -.1, .3)) : .9 + .1 * Math.sin(i * 7.1)));
      });
      netz.castShadow = schatten; netz.receiveShadow = true;
      netz.computeBoundingSphere();
      gruppe.add(netz); weg.push(netz);
    };
    const mass = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
    // Blöcke der Stufen: gescannte Findlinge, dieselben wie in der Landschaft.
    const block = steingrau(modulation('fels-moos-2', 'findling'));
    block.color.multiply(ton.set('#cbc6bb'));
    const bloecke = stufenbloecke(platz, boden);
    steine.forEach((s, art) => { const g = netzAus(s.scene).geometry; streue(g, block, bloecke.filter(b => b.art === art), mass(g), true, true); });
    // Kies und Handsteine.
    const kies = steingrau(stoff('fels', '#cfc8ba', { vertexColors: true, roughness: .7 })), saum = saumsteine(platz, boden);
    for (let art = 0; art < 3; art++) {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position'), farbe: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 1 + .12 * Math.sin(x * 2.3 + art * 2 + z) * Math.cos(y * 2.9 + art);
        p.setXYZ(i, x * r / 2, y * r / 2, z * r / 2);
        const h = .8 + .2 * y; farbe.push(h, h, h);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); g.computeVertexNormals(); weg.push(g);
      streue(g, kies, saum.filter(s => s.art === art), new THREE.Vector3(1, 1, 1), false, true);
    }
    const einzeln = (g: THREE.BufferGeometry, m: THREE.Material, lage: THREE.Matrix4, begehbar: boolean) => {
      const netz = new THREE.Mesh(g, m);
      netz.matrixAutoUpdate = false; netz.matrix.copy(lage); netz.castShadow = netz.receiveShadow = true;
      gruppe.add(netz); weg.push(g);
      if (begehbar) { const f = trittnetz(g, lage); tritt.push(f); weg.push(f); }
    };
    const lageVon = (x: number, y: number, z: number, dreh: number) => { o.position.set(x, y, z); o.rotation.set(0, dreh, 0); o.scale.setScalar(1); o.updateMatrix(); return o.matrix.clone(); };
    const platte = steingrau(stoff('fels', '#c8c2b5', { vertexColors: true }));
    kniesteine(platz, boden).forEach((k, i) => einzeln(flachstein(1181 + i, k.breit, k.tief, k.hoch), platte, lageVon(k.x, k.y, k.z, k.dreh), true));
    // Durchlass: zwei Wangen, drei Deckplatten, dahinter Dunkel.
    const d = durchlass(platz, boden);
    d.platten.forEach((l, i) => einzeln(flachstein(1201 + i, l.breit, l.tief * 1.25, l.dick * 1.38), platte, lageVon(l.x, l.y, l.z, d.dreh), true));
    for (const seite of [-1, 1]) for (let lage = 0; lage < 2; lage++) for (let i = 0; i < 2; i++) {
      const q = seite * (d.p.halb + .20 + .03 * lage), l = -.12 + i * .55 + .2 * lage;
      einzeln(flachstein(1221 + lage * 4 + i * 2 + seite, .42, .62, .34), platte, lageVon(d.p.x + d.p.nx * q + d.vor.x * l, d.decke - .13 - lage * .22, d.p.z + d.p.nz * q + d.vor.z * l, d.dreh + .1 * seite), false);
    }
    const dunkel = new THREE.MeshBasicMaterial({ color: '#050403' }), loch = new THREE.PlaneGeometry(d.p.halb * 2 + .5, .9);
    weg.push(dunkel);
    // Die Fläche schaut bachauf; ihre Rückseite liegt im Boden.
    const hinten = new THREE.Mesh(loch, dunkel); weg.push(loch);
    hinten.position.set(d.p.x + d.vor.x * .85, d.decke - .52, d.p.z + d.vor.z * .85);
    hinten.lookAt(hinten.position.x - d.vor.x, hinten.position.y, hinten.position.z - d.vor.z);
    gruppe.add(hinten);
    // Zaunrest aus gespaltenen Stangen; dieselbe Form wie die Bohlen, nur dünner.
    const holz = stoff('moderholz', '#b9ab98', { vertexColors: true, roughness: .95 }); holz.normalScale.setScalar(.5);
    const auf = new THREE.Vector3(0, 1, 0), fuss = ZAUN.pfosten.map(p => boden(p.x, p.z));
    const spitze = ZAUN.pfosten.map((p, i) => (h: number) => new THREE.Vector3(p.x + p.schief * h, fuss[i] + h, p.z));
    const stange = (saat: number, a: THREE.Vector3, b: THREE.Vector3, breit: number, dick: number) => {
      const v = b.clone().sub(a), lang = v.length(); v.normalize();
      const quer = new THREE.Vector3().crossVectors(Math.abs(v.y) > .9 ? new THREE.Vector3(1, 0, 0) : auf, v).normalize(), hoch = new THREE.Vector3().crossVectors(v, quer);
      einzeln(bohle(saat, lang, breit, dick), holz, new THREE.Matrix4().makeBasis(quer, hoch, v).setPosition(a.clone().lerp(b, .5)), false);
    };
    ZAUN.pfosten.forEach((p, i) => stange(1301 + i, spitze[i](-.25), spitze[i](p.hoch), .13, .12));
    ZAUN.stangen.forEach(([a, b, ha, hb], i) => {
      const u = spitze[a](ha), v = spitze[b](hb), r = v.clone().sub(u).normalize();
      if (hb < 0) v.set(v.x - r.x * .3, boden(v.x, v.z) + .05, v.z + .35);
      stange(1321 + i, u.addScaledVector(r, -.16), v.addScaledVector(r, hb < 0 ? 0 : .16), .085, .055);
    });
    // Bewuchs mit Wind und durchscheinendem Blatt.
    const wind = (m: THREE.MeshStandardMaterial, kennung: string) => {
      m.side = THREE.DoubleSide; m.transparent = false; m.depthWrite = true; m.alphaTest = .5;
      m.onBeforeCompile = sh => {
        mitWindfeld(sh);
        sh.uniforms.uZeit = zeit;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZeit;')
          .replace('#include <project_vertex>', /* glsl */`
#ifdef USE_INSTANCING
  // Der Fuß steht fest, die Spitze pendelt; gerechnet in Metern über dem Boden.
  vec4 stand = instanceMatrix * vec4(transformed, 1.);
  float ueber = max(0., stand.y - instanceMatrix[3].y);
  ${PHYSIK_AKTIV ? `${WIND_INSTANZ}
  transformed += .05 * windLokal * ueber * ueber / max(1e-6, length(instanceMatrix[0].xyz));` : `float boe = sin(uZeit * 1.7 + dot(stand.xz, vec2(.31, .23))) + .4 * sin(uZeit * 4.1 + dot(stand.xz, vec2(1.7, 2.3)));
  transformed += .05 * boe * ueber * ueber * vec3(instanceMatrix[0].x, instanceMatrix[1].x, instanceMatrix[2].x) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);`}
#endif
#include <project_vertex>`);
        sh.fragmentShader = mitDurchlicht(sh.fragmentShader);
      };
      m.customProgramCacheKey = () => kennung;
      return m;
    };
    const pflanzen = bewuchs(platz, boden), eins = new THREE.Vector3(1, 1, 1);
    kraut.updateMatrixWorld(true);
    const krautstoffe = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    KRAUTNAMEN.forEach((name, art) => {
      const quelle = kraut.getObjectByName(`${name}_nah`) as THREE.Mesh, basis = quelle.material as THREE.MeshStandardMaterial;
      let m = krautstoffe.get(basis);
      if (!m) { m = wind(basis.clone(), 'bachkraut'); krautstoffe.set(basis, m); weg.push(m); }
      streue(quelle.geometry, m, pflanzen.filter(p => p.art === art), eins, false, false, quelle.matrixWorld);
    });
    const farnstoff = wind(modulation('farn', 'farn'), 'bachfarn');
    farne.forEach((s, art) => streue(netzAus(s.scene).geometry, farnstoff, pflanzen.filter(p => p.art === 4 + art), eins, false));
    return { gruppe, tritt, zeit, entsorge: () => { for (const w of weg) w.dispose(); } };
  }, [feld, platz, steine, farne, kraut]);
  useLayoutEffect(() => trittflaeche(feld).anmelden(tritt, true, UNTERGRUND_AN ? () => 'stein' : undefined), [tritt, feld]);
  useEffect(() => entsorge, [entsorge]);
  useFrame((_, dt) => {
    if (!SPIELPAUSE.an) zeit.value += dt;
    const p = ziel.current?.position;
    gruppe.visible = !p || Math.hypot(p.x + 64, p.z - 22) < WEIT;
  });
  return <primitive object={gruppe} />;
}
