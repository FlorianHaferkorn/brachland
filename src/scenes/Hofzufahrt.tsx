/** D1420: Hofzufahrt an der oberen Milbinger Straße (Vorgabe, aus mit `?milbingerhof=0`): Decke, Bewuchs, Steine und das Putzhaus aus dem Altbau-Baukasten. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { baueAltbau } from '../world/altbau.js';
import { bauteilmaterial, glasmaterial, pfannenmaterial, wandmaterial } from '../world/altbaumaterial.js';
import { efeuKartenMaterial, efeuKartenTiefe, kachelGeometrie, kartenMatrizen } from '../world/efeukarten.js';
import type { Hausmass } from '../world/hausaufnahme.js';
import { ausEinfahrt, bodenhub, bruchzone, EINFAHRT, laub, MURMELN, pflanzen, putzefeu, steine, type Pflanzenart, type Stein } from '../world/hofzufahrt.js';
import { baueDecke, baueLaeden, laubgeometrie, pflanzengeometrie, schollengeometrie, steingeometrie } from '../world/hofzufahrtbau.js';
import { hofzufahrtmaterial } from '../world/hofzufahrtmaterial.js';
import { MOORSTAND } from '../world/moornebel.js';
import { krautMaterial } from './Hofkraut.js';
import { useSpielbild } from './spielbild.js';

const HAUS_WEIT = 1100, DECKE_WEIT = 260, NAH_WEIT = 55, KIES_WEIT = 24;

export function Hofzufahrt({ mass, hoehe }: { mass: Hausmass; hoehe: (x: number, z: number) => number }) {
  const bau = useMemo(() => {
    const haus = new THREE.Group(), grund = new THREE.Group(), nah = new THREE.Group(), lose = new THREE.Group(), spaet = new THREE.Group(), weg: { dispose(): void }[] = [], wind = { value: 0 };
    nah.name = 'Hofzufahrt nah'; nah.add(lose, spaet);
    const netz = (in_: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, wirft: boolean) => { const n = new THREE.Mesh(g, m); n.castShadow = wirft; n.receiveShadow = true; n.matrixAutoUpdate = false; in_.add(n); weg.push(g, m); return n; };
    const b = baueAltbau(mass, { saat: 1507, streuung: .8, grund: hoehe, scheinAnteil: 0, nahdach: (_x, _z, nx, nz) => nx * .9 + nz * .45 > .2 });
    const wand = wandmaterial(b.karte), holz = bauteilmaterial('holz'), blech = bauteilmaterial('blech');
    netz(haus, b.wand, wand.material, true); weg.push({ dispose: wand.entsorge });
    netz(haus, b.holz, holz, false); netz(haus, baueLaeden(mass.fenster, mass.tuer), holz, true); netz(haus, b.stein, bauteilmaterial('stein'), false); netz(haus, b.blech, blech, true);
    netz(haus, b.glas, glasmaterial(), false); netz(haus, b.dach, pfannenmaterial(false), false); if (b.pfannen) netz(haus, b.pfannen, pfannenmaterial(true), false);
    netz(haus, b.schatten, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), true).receiveShadow = false;

    kartenMatrizen(putzefeu(mass)).forEach((lagen, i) => {
      if (!lagen.length) return;
      const g = kachelGeometrie(i), n = new THREE.InstancedMesh(g, efeuKartenMaterial(), lagen.length); n.customDepthMaterial = efeuKartenTiefe(); n.castShadow = n.receiveShadow = true;
      lagen.forEach((l, k) => n.setMatrixAt(k, l)); n.computeBoundingSphere(); haus.add(n); weg.push(g, n);
    });

    // Vor dem Gelände zeichnen: Was die Decke deckt, rechnet das teure Bodenmaterial nicht mehr.
    netz(grund, baueDecke(hoehe), hofzufahrtmaterial(), false).renderOrder = -1;

    const o = new THREE.Object3D(), farbe = new THREE.Color();
    const schar = <T extends { u: number; v: number; dreh: number }>(in_: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, liste: readonly T[], groesse: (t: T) => number, sitz: number, wirft = false, kipp?: (t: T) => number, ton?: (t: T) => THREE.Color) => {
      if (!liste.length) { g.dispose(); return; }
      const n = new THREE.InstancedMesh(g, m, liste.length); n.castShadow = wirft; n.receiveShadow = true;
      liste.forEach((t, i) => { const [x, z] = ausEinfahrt(t.u, t.v), s = groesse(t); o.position.set(x, hoehe(x, z) + bodenhub(t.u, t.v) + sitz * s, z); o.rotation.set(kipp?.(t) ?? 0, t.dreh, 0); o.scale.setScalar(s); o.updateMatrix(); n.setMatrixAt(i, o.matrix); if (ton) n.setColorAt(i, ton(t)); });
      n.computeBoundingSphere(); in_.add(n); weg.push(g, n);
    };
    const halme = krautMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), wind), vorher = halme.onBeforeCompile; weg.push(halme);
    // Halme sind dünn und durchscheinend: Beide Seiten bekommen das Licht von oben, sonst sind die Rückseiten schwarz.
    halme.onBeforeCompile = (s, r) => { vorher.call(halme, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); };
    halme.customProgramCacheKey = () => 'moorhalm-1430';
    const bruch = bruchzone(), alle = [...pflanzen(), ...bruch.gras];
    for (const art of ['rasen', 'saum', 'dolde', 'garbe', 'klee', 'salbei'] as Pflanzenart[]) for (let v = 0; v < 2; v++) for (const s of [false, true])
      schar(s ? spaet : nah, pflanzengeometrie(art, 41 + v * 13), halme, alle.filter((p, i) => p.art === art && i % 2 === v && !!p.spaet === s), p => p.mass, -.01);
    const fels = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }); weg.push(fels);
    const { gross, kies } = steine(), grau = (t: Stein) => farbe.setRGB(.30 * t.ton, .275 * t.ton, .235 * t.ton);
    for (let v = 0; v < 3; v++) { schar(nah, steingeometrie(3, 60 + v), fels, gross.filter((_, i) => i % 3 === v), t => t.r, .28, true, undefined, grau); schar(lose, steingeometrie(0, 70 + v), fels, kies.filter((_, i) => i % 3 === v), t => t.r, .25, false, undefined, grau); }
    for (let v = 0; v < 4; v++) schar(nah, schollengeometrie(80 + v), fels, bruch.schollen.filter((_, i) => i % 4 === v), t => t.r, -.05, true, t => t.kipp, t => t.beton ? farbe.setRGB(.34 * t.ton, .33 * t.ton, .30 * t.ton) : farbe.setRGB(.15 * t.ton, .145 * t.ton, .135 * t.ton));
    schar(lose, steingeometrie(0, 73), fels, bruch.grus, t => t.r, .2, false, undefined, t => farbe.setRGB(.19 * t.ton, .18 * t.ton, .16 * t.ton));
    const blatt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }); weg.push(blatt);
    schar(nah, laubgeometrie(), blatt, laub(), t => t.mass, .05, false, t => t.kipp, t => farbe.setRGB(.30 + .10 * Math.sin(t.dreh * 3), .13 + .05 * Math.sin(t.dreh * 5), .045));
    const glas = new THREE.MeshStandardMaterial({ roughness: .12, vertexColors: false }); weg.push(glas);
    schar(lose, new THREE.SphereGeometry(1, 14, 10), glas, MURMELN.map(([u, v, art]) => ({ u, v, art, dreh: 0 })), () => .009, .9, false, undefined, t => farbe.set(['#2f6f8f', '#8f3b2a', '#4e7d3a', '#c9b06a'][t.art]));
    return { haus, grund, nah, lose, spaet, wind, entsorge: () => { for (const w of weg) w.dispose(); } };
  }, [mass, hoehe]);
  useEffect(() => bau.entsorge, [bau]);
  useFrame(({ camera }) => {
    const d = Math.hypot(camera.position.x - EINFAHRT.x, camera.position.z - EINFAHRT.z);
    bau.haus.visible = d < HAUS_WEIT; bau.grund.visible = d < DECKE_WEIT; bau.nah.visible = d < NAH_WEIT; bau.lose.visible = d < KIES_WEIT;
    // Ist das Tal geheilt, blühen die Gruppen dichter.
    bau.spaet.visible = MOORSTAND.geheilt === true;
  });
  useSpielbild((_, dt) => { bau.wind.value += dt; });
  return <><primitive object={bau.haus} /><primitive object={bau.grund} /><primitive object={bau.nah} /></>;
}
