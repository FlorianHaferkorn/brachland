/** D1636. Die Wasserfläche selbst bleibt im gemeinsamen Kachelband und Wasserlot. */
import { UNTERGRUND_AN } from '../spiel/fussspuren.js';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { PHYSIK } from '../engine/physik.js';
import { BACHWERTE } from '../engine/bachfein.js';
import { BACHFEIN, bachstand } from '../spiel/bachfein.js';
import { meldeWildbach } from '../ton/umwelt.js';
import { mitBachrand } from '../world/bodenmaterial.js';
import { felsoberflaeche } from '../world/felsoberflaeche.js';
import { seggenbult } from '../world/moorgraben.js';
import { krautMaterial } from './Hofkraut.js';
import { ladeBild } from '../world/bildspeicher.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { mitDurchlicht } from '../world/ortlicht.js';
import { PALETTE } from '../world/palette.js';
import { trittflaeche, trittnetz } from '../world/trittflaeche.js';
import type { Wildbach as Lauf } from '../world/wildbach.js';
import { bruchholz, felsart, verankereUferpflanzen, wildbachfarn, wildbachfels, wildbachgeschiebe, wildbachstamm } from '../world/wildbachform.js';
import { uferlagen, type Stein } from '../world/wildbachufer.js';
import { WIND_FUNKTIONEN, WIND_INSTANZ } from '../world/windfeld.js';
import { useSpielbild } from './spielbild.js';

type Lagen = ReturnType<typeof uferlagen>;
type Uhr = { value: number };

function stoff(name: string, farbe: string, scan = false) {
  function bild(art: string) {
    const t = ladeBild('/material/' + name + '-' + art + '.webp');
    t.flipY = !scan;
    t.anisotropy = 4;
    if (!scan) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (art === 'farbe' && !scan) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  return new THREE.MeshStandardMaterial({ color: farbe, map: bild('farbe'), normalMap: bild('normal'), roughness: .84 });
}

function entsorge(m: THREE.MeshStandardMaterial) {
  m.map?.dispose(); m.normalMap?.dispose(); m.dispose();
}

function Bewuchs({ lagen, zeit, feld }: { lagen: Lagen; zeit: Uhr; feld: HoehenFeld }) {
  const [farn, kraut] = useGLTF(['/props/farn_scan_a.glb', '/props/kraut_scan_hof.glb?v=747']);
  const bau = useMemo(() => {
    const gruppe = new THREE.Group();
    const boden = (x: number, z: number) => hoeheAufFlaeche(feld,x,z);
    const setze = (liste: Lagen['farn'], g: THREE.BufferGeometry, m: THREE.Material, wurzelBis: number) => {
      const n = new THREE.InstancedMesh(g, m, liste.length);
      n.receiveShadow = true;
      verankereUferpflanzen(n, liste, wurzelBis, boden);
      gruppe.add(n);
      return n;
    };
    const quelle = farn.scene.getObjectByProperty('isMesh', true) as THREE.Mesh;
    const m = stoff('farn', PALETTE.attrappe.farn, true);
    m.color.multiplyScalar(1.65);
    // Beim Verkleinern mittelt sich die Blattmaske über mehrere Fiedern.
    m.side = THREE.DoubleSide; m.alphaTest = .34;
    m.onBeforeCompile = sh => {
      sh.uniforms.uWindzeit = zeit;
      sh.vertexShader = WIND_FUNKTIONEN + sh.vertexShader.replace('#include <project_vertex>', `
        ${WIND_INSTANZ}
        float hoehe=max(0.,transformed.y);
        transformed += windLokal*.055*hoehe*hoehe;
        #include <project_vertex>`);
      sh.fragmentShader = mitDurchlicht(sh.fragmentShader);
    };
    m.customProgramCacheKey = () => 'wildbach-farn';
    // Der Fuß des Scans liegt neben der Mitte der Hüllbox. Am Hang muss
    // der Ansatz beim Neigen der Wedel am gesetzten Wurzelpunkt bleiben.
    const wedel = wildbachfarn(quelle.geometry);
    const farne = setze(lagen.farn, wedel, m, 0);
    const bult = seggenbult(false);
    const gras = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    gras.onBeforeCompile = m.onBeforeCompile;
    gras.customProgramCacheKey = () => 'wildbach-segge';
    const seggen = setze(lagen.seggen, bult, gras, -.08);
    // Die Nahnessel aus D747 trägt einzelne schmale Blattpaare. Erst die
    // quantisierten Koordinaten in Meter umrechnen, damit die Windbiegung
    // bei y = 0 am Stängelfuß beginnt.
    const staude = kraut.scene.getObjectByName('nessel_a_nah') as THREE.Mesh;
    staude.updateWorldMatrix(true,false);
    const nessel = staude.geometry.clone();
    const punkte = nessel.getAttribute('position');
    const meter = new THREE.Float32BufferAttribute(new Float32Array(punkte.count*3), 3);
    for (let i = 0; i < punkte.count; i++) meter.setXYZ(i, punkte.getX(i), punkte.getY(i), punkte.getZ(i));
    nessel.setAttribute('position', meter.applyMatrix4(staude.matrixWorld));
    nessel.computeBoundingBox();
    nessel.computeBoundingSphere();
    const blatt = krautMaterial(staude.material as THREE.MeshStandardMaterial, zeit);
    const kraeuter = setze(lagen.kraut, nessel, blatt, 0);
    return { gruppe, entsorge() {
      farne.dispose(); seggen.dispose(); kraeuter.dispose();
      wedel.dispose(); nessel.dispose(); bult.dispose(); gras.dispose(); blatt.dispose(); entsorge(m);
    } };
  }, [lagen, zeit, feld, farn, kraut]);
  useEffect(() => () => bau.entsorge(), [bau]);
  return <primitive object={bau.gruppe} />;
}

/** Spritzwasser als ein Punktnetz. Kurze ballistische Bögen zwischen
 * Austritt und Rückkehr zum lokalen Pegel, kein Wachstum der Tropfen. */
function spritzer(lagen: Lagen, zeit: Uhr) {
  const g = new THREE.BufferGeometry(), ort: number[] = [], impuls: number[] = [], dauer: number[] = [];
  for (const t of lagen.gischt) {
    ort.push(t.x, t.y, t.z); impuls.push(t.vx, t.vy, t.vz, t.phase); dauer.push(t.dauer);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3));
  g.setAttribute('impuls', new THREE.Float32BufferAttribute(impuls, 4));
  g.setAttribute('flugdauer', new THREE.Float32BufferAttribute(dauer, 1));
  g.computeBoundingSphere(); g.boundingSphere!.radius += 1;
  const [klein, gross] = BACHWERTE.fein.gischtMm;
  const m = new THREE.PointsMaterial({
    size: BACHFEIN.schaum ? .001 : .008, transparent: true, depthWrite: false,
    opacity: .90, color: PALETTE.wasser.durchsicht
  });
  m.onBeforeCompile = sh => {
    sh.uniforms.uZeit = zeit;
    // Alle Aufprallpunkte liegen zwischen den Anschlussrampen. Start und
    // Landung steigen gemeinsam, die Flugzeit bleibt unverändert.
    if (BACHFEIN.pegel) sh.uniforms.uBachHub = { get value() { return bachstand().hub; } };
    // In der Feinrunde ein Tropfen pro Bahn. Die Phase ist je Bahn
    // fest, der Durchmesser bleibt während des ganzen Flugs konstant.
    const mass = BACHFEIN.schaum
      ? `mix(${klein.toFixed(5)},${gross.toFixed(5)},fract(impuls.w*137.))`
      : 'mix(1.,18.,vSchleier)';
    const anteil = 'varying float vSchleier, vFrei;\n';
    sh.vertexShader = (BACHFEIN.pegel ? 'uniform float uBachHub;\n' : '') + anteil + 'uniform float uZeit; attribute vec4 impuls; attribute float flugdauer;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', `
        float g = ${PHYSIK.schwerkraft.toFixed(4)};
        float t = fract(uZeit/flugdauer+impuls.w)*flugdauer;
        vec3 transformed = position + impuls.xyz*t;
        transformed.y -= .5*g*t*t;
        vSchleier = ${BACHFEIN.schaum ? '0.' : 'step(.36,fract(impuls.w*17.))'};
        // Beim Austritt aus der Walze ist nur der obere Teil der
        // Sprühgruppe frei. Das verhindert Sprünge bei der Rückkehr.
        vFrei = smoothstep(0.,.032,transformed.y-position.y);${BACHFEIN.pegel ? '\n        transformed.y += uBachHub;' : ''}`)
      .replace('#include <fog_vertex>', `
        gl_PointSize *= projectionMatrix[1][1]*${mass};
        vFrei *= min(1.,gl_PointSize*gl_PointSize);
        #include <fog_vertex>`);
    sh.fragmentShader = anteil + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = gl_PointCoord-.5;
      float r2 = dot(p,p);
      diffuseColor.a *= vFrei*mix(1.-smoothstep(.01,.25,r2),.34*exp(-18.*r2),vSchleier);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wildbach-gischt' + (BACHFEIN.pegel ? '-pegel' : '') + (BACHFEIN.schaum ? '-fein' : '');
  return new THREE.Points(g, m);
}

function Ufer({ feld, bach }: { feld: HoehenFeld; bach: Lauf }) {
  const quellen = useGLTF(['/props/findling_scan_a.glb', '/props/findling_scan_b.glb', '/props/findling_scan_c.glb',
    '/props/totholz_bruchstamm.glb']);
  const bau = useMemo(() => {
    const quelle = (i: number) => (quellen[i].scene.getObjectByProperty('isMesh',true) as THREE.Mesh).geometry;
    const lagen = uferlagen(bach, (x, z) => hoeheAufFlaeche(feld, x, z));
    const zeit = { value: 0 }, gruppe = new THREE.Group(), tritt: THREE.BufferGeometry[] = [];
    const tropfen = spritzer(lagen, zeit);
    tropfen.renderOrder = 2;
    gruppe.add(tropfen);
    const o = new THREE.Object3D(), farbe = new THREE.Color();
    // D230. Die Findlingskarte ist eine lineare Modulation um 0,5.
    // Auf blankem Stein nur die Helligkeitszeichnung der Mooskarte nutzen.
    const fels = stoff('fels-moos-2', PALETTE.attrappe.findling, true);
    fels.color.multiply(new THREE.Color(1.64,1.50,1.34));
    fels.normalScale.setScalar(.87);
    fels.onBeforeCompile = sh => {
      sh.uniforms.moosfarbe = { value: new THREE.Color(PALETTE.boden.moos) };
      if (BACHFEIN.rand) mitBachrand(sh);
      const typ = BACHFEIN.rand ? 'vec3' : 'vec2';
      sh.vertexShader = `attribute ${typ} bachstein; varying ${typ} vBachstein;\n` + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float oben = inverseTransformDirection(transformedNormal,viewMatrix).y;
          vBachstein = ${typ}(bachstein.x + position.y*instanceMatrix[1].y, bachstein.y*smoothstep(.22,.80,oben)${BACHFEIN.rand ? ',bachstein.z' : ''});`);
      sh.fragmentShader = `varying ${typ} vBachstein; uniform vec3 moosfarbe;\n` + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec3 aufnahme = texture2D(map,vMapUv).rgb;
          float poren = dot(aufnahme,vec3(.30,.54,.16));
          // Bewuchs folgt dem langjährigen Spritzbereich. Ein Schauer ändert nur den Wasserfilm.
          float wuchs = smoothstep(.015,.18,vBachstein.x+.10*(poren-.5));
          float trocken = ${BACHFEIN.rand ? 'bachTrocken(vBachstein.x,vBachstein.z,poren)' : 'wuchs'};
          float polster = wuchs*smoothstep(.12,.48,vBachstein.y)*
            smoothstep(.22,.59,poren+2.6*(aufnahme.g-aufnahme.r));
          diffuseColor.rgb *= (.05+.94*poren)*mix(.46,1.,trocken);
          diffuseColor.rgb = mix(diffuseColor.rgb,moosfarbe*(.23+poren)${BACHFEIN.rand ? '*mix(.46,1.,trocken)' : ''},polster*.95);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(.36,.93,trocken);`);
    };
    fels.customProgramCacheKey = () => BACHFEIN.rand ? 'wildbach-findling-rand' : 'wildbach-findling';
    // Die ganze Gruppe geht gemeinsam mit den Tritten aus dem Nahfeld.
    const kies = felsoberflaeche('lesestein', false);
    if (BACHFEIN.rand) {
      kies.customProgramCacheKey = () => 'wildbach-kies-rand';
      kies.onBeforeCompile = sh => {
        mitBachrand(sh);
        sh.vertexShader = 'attribute vec2 bachstein; varying vec2 vKies;\n' + sh.vertexShader
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vKies = vec2(bachstein.x + position.y*instanceMatrix[1].y, bachstein.y);`);
        sh.fragmentShader = 'varying vec2 vKies;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            float trocken = bachTrocken(vKies.x,vKies.y,diffuseColor.g);
            diffuseColor.rgb *= mix(.46,1.,trocken);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = mix(.36,.93,trocken);`);
      };
    }
    const instanzen: THREE.InstancedMesh[] = [];
    const steine = (liste: Stein[], klein: boolean, variante = 0) => {
      const scan = !klein && variante < 3;
      const form = klein ? new THREE.IcosahedronGeometry(.5, 0)
        : scan ? wildbachfels(quelle(variante)) : wildbachgeschiebe();
      if (klein) {
        const farben = new Float32Array(form.getAttribute('position').count * 3).fill(1);
        form.setAttribute('color', new THREE.BufferAttribute(farben, 3));
      }
      const teile = scan && BACHFEIN.rand ? 3 : 2;
      const kontakt = scan || BACHFEIN.rand ? new THREE.InstancedBufferAttribute(new Float32Array(liste.length * teile), teile) : null;
      if (kontakt) form.setAttribute('bachstein', kontakt);
      const netz = new THREE.InstancedMesh(form, scan ? fels : kies, liste.length);
      liste.forEach((p, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.dreh, 0);
        o.scale.set(p.breit, p.hoch, p.tief); o.updateMatrix();
        netz.setMatrixAt(i, o.matrix);
        netz.setColorAt(i, farbe.setScalar((klein ? .72 : .96) + .21 * Math.sin(i * 2.4)));
        if (kontakt) {
          const profil = bach.profil(p.x, p.z, BACHFEIN.rand ? bach.reichweiteBank : undefined);
          const pegel = profil?.pegel ?? p.y;
          if (!scan) {
            kontakt.setXY(i, p.y - pegel, profil?.anteil ?? 0);
          } else {
            // Wuchsschatten durch höhere Nachbarblöcke, Farnwedel oder Hang.
            const schutz = (lagen.fels.some(f => f.y > p.y+.06 &&
              Math.hypot(f.x-p.x,f.z-p.z) < .68*(f.breit+p.breit))
              || lagen.farn.some(f => f.y+.35*f.mass > p.y && Math.hypot(f.x-p.x,f.z-p.z) < .45*f.mass)
              || hoeheAufFlaeche(feld,p.x-.72,p.z+.72) > p.y+.18);
            kontakt.setXY(i, p.y - pegel, schutz ? p.moos : 0);
            if (BACHFEIN.rand) kontakt.setZ(i, profil?.anteil ?? 0);
          }
        }
        if (!klein) tritt.push(trittnetz(form, o.matrix));
      });
      netz.receiveShadow = true; netz.castShadow = scan;
      gruppe.add(netz); instanzen.push(netz);
    };
    for (let k = 0; k < 4; k++) steine(lagen.fels.filter((f, i) => felsart(f.breit,i) === k), false, k);
    steine(lagen.kies, true);
    const rinde = stoff('rinde-fichte', 'white');
    rinde.color.setRGB(.38, .45, .48);
    rinde.map!.repeat.y = rinde.normalMap!.repeat.y = 3;
    const bruch = stoff('bruchstamm', PALETTE.attrappe.totholz, true);
    // Im Spritzbereich fehlt die starke Ausbleichung des Flutholzes.
    bruch.color.multiply(new THREE.Color(2.74,2.68,2.49)); bruch.roughness = .88;
    const auf = new THREE.Vector3(0, 1, 0);
    const setzeHolz = (teile: Lagen['holz'], form: THREE.BufferGeometry, m: THREE.Material, tragend: boolean) => {
      const holz = new THREE.InstancedMesh(form, m, teile.length);
      teile.forEach(({ a, b, radius }, i) => {
        const v = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
        o.position.set(a.x, a.y, a.z).addScaledVector(v, .5);
        o.scale.set(radius, v.length(), radius);
        o.quaternion.setFromUnitVectors(auf, v.normalize()); o.updateMatrix();
        holz.setMatrixAt(i, o.matrix);
        if (tragend) {
          const boden = trittnetz(form, o.matrix);
          if (UNTERGRUND_AN) boden.userData.holz = true;
          tritt.push(boden);
        }
      });
      holz.castShadow = holz.receiveShadow = true;
      gruppe.add(holz); instanzen.push(holz);
    };
    setzeHolz(lagen.holz, wildbachstamm(quelle(3)), bruch, true);
    setzeHolz([...lagen.aeste, ...lagen.wurzeln], bruchholz(), rinde, false);
    return {
      gruppe, lagen, zeit, tritt, entsorge() {
        tritt.forEach(g => g.dispose());
        instanzen.forEach(n => { n.geometry.dispose(); n.dispose(); });
        tropfen.geometry.dispose(); tropfen.material.dispose();
        entsorge(rinde); entsorge(bruch); entsorge(fels); entsorge(kies);
      }
    };
  }, [feld, bach, quellen]);
  useLayoutEffect(() => trittflaeche(feld).anmelden(bau.tritt, true,
    UNTERGRUND_AN ? g => g.userData.holz ? 'holz' : 'stein' : undefined), [feld, bau]);
  useEffect(() => () => bau.entsorge(), [bau]);
  useSpielbild((_, dt) => { bau.zeit.value += dt; });
  return <><primitive object={bau.gruppe} /><Suspense fallback={null}><Bewuchs lagen={bau.lagen} zeit={bau.zeit} feld={feld} /></Suspense></>;
}

export function Wildbach({ feld, bach, ziel }: {
  feld: HoehenFeld; bach: Lauf; ziel: React.RefObject<THREE.Object3D | null>;
}) {
  const [nah, setNah] = useState(false);
  useEffect(() => meldeWildbach(bach), [bach]);
  useSpielbild(() => {
    const p = ziel.current?.position;
    if (!p) return;
    const sichtbar = bach.umfasst(p.x, p.z, bach.plan.nah + (nah ? 6 : 0));
    if (nah !== sichtbar) setNah(sichtbar);
  });
  return nah ? <Suspense fallback={null}><Ufer feld={feld} bach={bach} /></Suspense> : null;
}
