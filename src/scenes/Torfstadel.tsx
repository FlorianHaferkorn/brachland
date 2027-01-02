/** D1430: Torfstadel am Filzenrand bei Dämmerung (`?torfstadel=0` schaltet ihn ab): Bretterstadel, Laterne, Pfützen, Horste. Der Hausgenerator lässt das Haus dafür aus. */
import { UNTERGRUND_AN } from '../spiel/fussspuren.js';
import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Grasbestand } from '../spiel/schleichen.js';
import type { Hausmass } from '../world/hausaufnahme.js';
import { bauteilmaterial } from '../world/altbaumaterial.js';
import { baueDachbewuchs, BEWUCHS_WEIT } from '../world/dachbewuchs.js';
import { DACHBEWUCHS_AN, TORFLATERNE_AN, TORFPFUETZEN_AN } from '../world/echt.js';
import { laternenstaerke, LATERNENFARBE } from '../world/moorabend.js';
import { MOORSTAND } from '../world/moornebel.js';
import { DIELE, fuellePfuetzen, LATERNE, laterneBrennt, moorhorste, nebelstunde, STADEL, TORWAND, vorTor, type Horstart } from '../world/torfstadel.js';
import { PHYSIK, pendelSchritt } from '../engine/physik.js';
import { WINDRICHTUNG, winddruck } from '../engine/windphysik.js';
import { WINDZEIT } from '../world/windfeld.js';
import { HAKENHOEHE, baueTorfboden, baueTorfstadel, horstgeometrie } from '../world/torfstadelbau.js';
import { holzrelief, KEGEL, laternenglas, moorstoff, torfbodenmaterial, type Laternenwerte } from '../world/torfstadelmaterial.js';
import { krautMaterial } from './Hofkraut.js';
import { Spurkontext, useSpurauflage } from './Fussspuren.js';
import type { Spurauflage } from '../spiel/fussspuren.js';
import { useSpielbild } from './spielbild.js';

const HAUS_WEIT = 1100, NAH_WEIT = 75;
export const laternenort = (): THREE.Vector3 => { const [x, z] = vorTor(LATERNE.s, LATERNE.t); return new THREE.Vector3(x, DIELE + LATERNE.y, z); };

export function Torfstadel({ mass, hoehe, gras }: { gras?: Grasbestand; mass: Hausmass; hoehe: (x: number, z: number) => number }) {
  const mitSpuren = useContext(Spurkontext)?.uniformen;
  const bau = useMemo(() => {
    const spuren: { probe?: Spurauflage } | undefined = mitSpuren || UNTERGRUND_AN ? {} : undefined;
    const haus = new THREE.Group(), nah = new THREE.Group(), weg: { dispose(): void }[] = [], ort = laternenort(), wind = { value: 0 };
    const werte: Laternenwerte = { ort: { value: ort }, licht: { value: new THREE.Color(0) }, wand: { value: new THREE.Vector2(TORWAND.nx, TORWAND.nz) }, zeit: wind };
    const netz = (in_: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, wirft: boolean, faengt = true) => { const n = new THREE.Mesh(g, m); n.castShadow = wirft; n.receiveShadow = faengt; n.matrixAutoUpdate = false; in_.add(n); weg.push(g, m); return n; };
    const { netze: b, dach } = baueTorfstadel(mass, hoehe), eisen = bauteilmaterial('blech');
    netz(haus, b.holz, moorstoff('holz', werte), false); netz(haus, b.torf, moorstoff('torf', werte), true);
    netz(haus, b.schatten, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), true, false);
    const frisch = netz(haus, b.frisch, moorstoff('torf', werte, true), true);
    const bewuchs = DACHBEWUCHS_AN ? baueDachbewuchs(dach, 1434, holzrelief()) : null;
    if (bewuchs) { bewuchs.gruppe.name = 'Dachbewuchs'; haus.add(bewuchs.gruppe); weg.push({ dispose: bewuchs.entsorge }); }
    netz(nah, b.eisen, eisen, false);
    const pendel = b.korb ? {
      gruppe: new THREE.Group(), achse: new THREE.Vector3(-WINDRICHTUNG[1], 0, WINDRICHTUNG[0]),
      winkel: 0, rate: 0,
    } : undefined;
    if (pendel && b.korb) {
      // Netze liegen in Weltkoordinaten. Drehpunkt ist der feste Haken, darüber bleibt der Träger stehen.
      const haken = pendel.gruppe.position.copy(ort);
      haken.y += HAKENHOEHE;
      b.korb.translate(-haken.x, -haken.y, -haken.z);
      b.glas.translate(-haken.x, -haken.y, -haken.z);
      netz(pendel.gruppe, b.korb, eisen, false);
      nah.add(pendel.gruppe);
    }
    netz(pendel?.gruppe ?? nah, b.glas, laternenglas(werte), false, false);
    netz(nah, baueTorfboden(hoehe, TORFPFUETZEN_AN ? fuellePfuetzen(hoehe) : [], spuren), torfbodenmaterial(werte, mitSpuren), false).name = 'Torfboden';
    const halme = krautMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), wind), o = new THREE.Object3D(), horste = moorhorste(hoehe); weg.push(halme);
    // Halme sind dünn und durchscheinend: Beide Seiten bekommen das Licht von oben, sonst sind die Rückseiten schwarz.
    const vorher = halme.onBeforeCompile;
    halme.onBeforeCompile = (s, r) => { vorher.call(halme, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);');
      // Ein Halm bleibt mindestens gut einen Bildpunkt breit, sonst zerfällt er ab acht Metern in Punkte.
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 quer;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  float fehlt = max(0., .00075 * distance(cameraPosition, instanceMatrix[3].xyz) - quer.z);\n  transformed.xz += quer.xy * fehlt; transformed.y += sign(quer.x) * fehlt * .8;\n#endif'); };
    halme.customProgramCacheKey = () => 'moorhalm-1436';
    const spitzen = gras && new Array<{ x: number; y: number; z: number; hoch: number }>();
    for (const art of ['pfeifengras', 'segge', 'wollgras', 'heide', 'duerr'] as Horstart[]) for (let v = 0; v < 2; v++) {
      const l = horste.filter((h, i) => h.art === art && i % 2 === v); if (!l.length) continue;
      const g = horstgeometrie(art, 31 + v * 7), n = new THREE.InstancedMesh(g, halme, l.length); n.receiveShadow = true;
      if (spitzen && art !== 'heide') g.computeBoundingBox();
      l.forEach((h, i) => {
        const y = hoehe(h.x, h.z), einsatz = .01;
        o.position.set(h.x, y - einsatz, h.z); o.rotation.set(0, h.dreh, 0); o.scale.setScalar(h.mass); o.updateMatrix(); n.setMatrixAt(i, o.matrix);
        if (spitzen && g.boundingBox) spitzen.push({ x: h.x, y, z: h.z, hoch: g.boundingBox.max.y * h.mass - einsatz });
      });
      n.computeBoundingSphere(); nah.add(n); weg.push(g, n);
    }
    // Die Lichtquelle bleibt immer in der Szene; käme sie erst in der Nähe dazu, übersetzte three.js alle Programme neu.
    const lampe = TORFLATERNE_AN ? new THREE.SpotLight(LATERNENFARBE, 0, KEGEL.weite, KEGEL.winkel, KEGEL.saum, 2) : null;
    if (lampe) { lampe.position.copy(ort); lampe.target.position.set(ort.x + TORWAND.nx, ort.y, ort.z + TORWAND.nz); lampe.updateMatrixWorld(); lampe.target.updateMatrixWorld(); }
    // Griff für die Einzelmessung der Kosten: Nebel, Boden mit Pfützen und Laterne lassen sich im laufenden Spiel abschalten.
    nah.name = 'Torfstadel nah'; nah.userData.stand = MOORSTAND;
    return { pendel, probe: spuren?.probe, spitzen, haus, nah, frisch, bewuchs, lampe, werte, wind, entsorge: () => { for (const w of weg) w.dispose(); lampe?.dispose(); } };
  }, [mass, hoehe, gras, mitSpuren]);
  useSpurauflage(bau.probe);
  useEffect(() => {
    if (!gras || !bau.spitzen) return;
    for (const h of bau.spitzen) gras.setze(h.x, h.y, h.z, h.hoch);
    return () => gras.leere();
  }, [bau, gras]);
  useEffect(() => bau.entsorge, [bau]);
  const stelle = (zeit: number, nebel = MOORSTAND.nebel) => {
    const an = TORFLATERNE_AN ? laternenstaerke() * laterneBrennt(zeit) : 0;
    bau.werte.licht.value.copy(LATERNENFARBE).multiplyScalar(an);
    if (bau.lampe) bau.lampe.intensity = an;
    if (nebel) { nebel.uniforms.uStunde.value = nebelstunde(zeit); (nebel.uniforms.uLaternenlicht.value as THREE.Color).copy(bau.werte.licht.value); }
  };
  useFrame(({ camera }) => {
    stelle(MOORSTAND.zeit);
    const d = Math.hypot(camera.position.x - STADEL.x, camera.position.z - STADEL.z);
    bau.haus.visible = d < HAUS_WEIT; bau.nah.visible = d < NAH_WEIT;
    // Erst wenn das Moor geheilt ist, wird wieder gestochen.
    bau.frisch.visible = MOORSTAND.geheilt === true;
    if (bau.bewuchs) bau.bewuchs.gruppe.visible = d < BEWUCHS_WEIT[1] + 6;
  });
  // In einer Spielpause stehen Wind, Wellen und Schwaden.
  useSpielbild((_, dt) => {
    bau.wind.value += dt;
    const nebel = MOORSTAND.nebel;
    if (nebel) nebel.uniforms.uWehen.value = bau.wind.value;
    const p = bau.pendel;
    if (!p) return;
    const haken = p.gruppe.position, l = PHYSIK.laterne;
    const kraft = winddruck(haken.x, haken.z, WINDZEIT.value) * l.widerstandsflaeche;
    pendelSchritt(p, HAKENHOEHE, dt, kraft, l.masse, l.daempfung);
    p.gruppe.quaternion.setFromAxisAngle(p.achse, p.winkel);
    const ort = bau.werte.ort.value.set(0, -HAKENHOEHE, 0).applyQuaternion(p.gruppe.quaternion).add(haken);
    if (bau.lampe) {
      bau.lampe.position.copy(ort);
      bau.lampe.target.position.set(ort.x + TORWAND.nx, ort.y, ort.z + TORWAND.nz);
    }
    if (nebel) (nebel.uniforms.uLaterne.value as THREE.Vector3).copy(ort);
  });
  return <><primitive object={bau.haus} /><primitive object={bau.nah} />{bau.lampe && <><primitive object={bau.lampe} /><primitive object={bau.lampe.target} /></>}</>;
}
