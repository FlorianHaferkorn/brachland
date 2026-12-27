import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BAND_RAUSCHEN_GLSL } from './bandmaterial.js';
import { DORFHEUTE_AN } from './dorfheute.js';
import type { RestArt, Siedlungsrest } from './siedlungsreste.js';

type Punkt = [number, number, number];
const kiste = new THREE.BoxGeometry(1, 1, 1),
  stein = new THREE.DodecahedronGeometry(1);
const rad = new THREE.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2);
const tonne = new THREE.CylinderGeometry(1, 0.95, 1, 12),
  ring = new THREE.TorusGeometry(1, 0.084, 5, 16);
const weiss = new THREE.Color('white');

function einzelmodell(art: Exclude<RestArt, 'wagen'>, typ: number) {
  const teile: THREE.BufferGeometry[] = [];
  let saat = 137 + typ * 2753;
  const zufall = () => {
    saat = (Math.imul(saat, 1664525) + 1013904223) >>> 0;
    return saat / 4294967296;
  };
  const form = (geo: THREE.BufferGeometry, ort: Punkt, mass: Punkt, farbe: string, dreh: Punkt = [0, 0, 0]) => {
    const teil = geo.index ? geo.toNonIndexed() : geo.clone();
    teil.deleteAttribute('uv');
    teil.scale(...mass);
    teil.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...dreh)));
    teil.translate(...ort);
    const ton = new THREE.Color(farbe).multiplyScalar(0.82 + 0.23 * zufall()),
      anzahl = teil.getAttribute('position').count;
    const werte = new Float32Array(anzahl * 3);
    for (let i = 0; i < anzahl; i++) ton.toArray(werte, i * 3);
    teil.setAttribute('color', new THREE.BufferAttribute(werte, 3));
    teile.push(teil);
  };
  const b = (ort: Punkt, mass: Punkt, farbe: string, dreh: Punkt = [0, 0, 0]) => form(kiste, ort, mass, farbe, dreh);
  const holz = ['#594e3c', '#716752', '#504638', '#80715a', '#48443a'];
  const rost = ['#75492e', '#865436', '#594231', '#9a7051'];
  const wahl = (palette: string[]) => palette[Math.floor(zufall() * palette.length)]!;
  if (art === 'bus') {
    // Neunmeter-Landbus, zwei Achsen. Durch die offenen Fenster sind Sitzlehnen und Mittelgang sichtbar.
    const lack = ['#80867b', '#9b895f', '#799091'][typ]!;
    b([0, 0.53, 0], [2.3, 0.26, 9.2], '#453d31');
    for (const z of [-2.72, 2.68])
      for (const se of [-1, 1]) {
        form(rad, [se * 1.03, 0.43, z], [0.21, 0.45, 0.45], '#353633');
        form(rad, [se * 1.145, 0.43, z], [0.045, 0.255, 0.255], wahl(rost));
        form(rad, [se * 1.17, 0.43, z], [0.024, 0.11, 0.11], '#544a39');
      }
    for (const se of [-1, 1]) {
      for (let j = 0; j < 12; j++) {
        const z = -4.22 + j * 0.77,
          radhaus = Math.min(Math.abs(z + 2.72), Math.abs(z - 2.68)) < 0.71;
        const tuer = se === 1 && (j === 10 || j === 11);
        if (tuer) continue;
        const unten = radhaus ? 0.93 : 0.55;
        b([se * 1.17, (1.59 + unten) / 2, z], [0.075, 1.59 - unten, 0.755], zufall() < 0.2 ? wahl(rost) : lack, [
          0,
          0,
          0.026 * ((j % 3) - 1),
        ]);
        b([se * 1.211, 1.29, z], [0.015, 0.15, 0.752], '#626b50');
      }
      for (let j = 0; j <= 8; j++) {
        const z = -4.52 + j * 1.13;
        b([se * 1.17, 2.04, z], [0.065, 0.97, 0.055], j % 4 === 0 ? wahl(rost) : '#605e50', [0, 0, 0.014]);
      }
      b([se * 1.16, 2.52, 0], [0.11, 0.16, 9.14], lack);
      b([se * 1.18, 1.58, -0.4], [0.08, 0.07, 8.35], wahl(rost));
      for (let j = 0; j < 6; j++) {
        if (j === typ + 1 && se < 0) continue;
        const z = -3.52 + j * 1.16;
        b([se * 0.72, 1.1, z], [0.64, 0.12, 0.48], '#575849');
        b([se * 0.72, 1.36, z - 0.23], [0.62, 0.49, 0.1], '#625e4a', [0.11 + zufall() * 0.19, 0, 0]);
        b([se * 0.74, 0.87, z], [0.09, 0.39, 0.11], wahl(rost));
      }
    }
    for (let i = 0; i < 6; i++) {
      const z = -3.86 + i * 1.54;
      if (i === typ + 1) continue;
      b([0, 2.63, z], [2.34, 0.12, 1.53], i === 3 ? wahl(rost) : '#9d9985', [0.016 * ((i % 3) - 1), 0, 0.017]);
    }
    for (const z of [-4.56, 4.56]) {
      b([0, 1.0, z], [2.35, 0.86, 0.12], lack);
      b([0, 0.54, z], [2.36, 0.14, 0.18], '#514b42');
      b([0, 2.53, z], [2.32, 0.19, 0.09], lack);
      b([0, 2.01, z], [0.046, 0.92, 0.07], '#6c6858', [0, 0, -0.045]);
      for (const x of [-0.89, 0.89]) b([x, 1.02, z * 1.016], [0.3, 0.13, 0.025], z > 0 ? '#ab9a70' : '#784e3e');
    }
    for (let i = 0; i < 5; i++) b([0, 0.97 + i * 0.065, 4.629], [0.89, 0.029, 0.016], '#44453e');
    b([0, 2.48, 4.62], [1.16, 0.19, 0.02], '#423f34');
  } else if (art === 'schuppen') {
    for (const x of [-1.47, 1.47])
      for (const z of [-1.8, 1.8]) {
        const h = x < 0 ? 2.36 : 1.75;
        b([x, h / 2 - 0.06, z], [0.16, h + 0.12, 0.19], wahl(holz), [0.012, 0, x * 0.019]);
      }
    for (let i = 0; i < 15; i++) {
      const z = -1.87 + i * 0.265;
      if (i === 4 + typ || i === 6 + typ) continue;
      const h = 1.55 + zufall() * 0.66;
      b([-1.47, h / 2 - 0.09, z], [0.08, h, 0.246], wahl(holz), [0.04 * (zufall() - 0.5), 0, 0.02]);
    }
    for (let i = 0; i < 12; i++) {
      const x = -1.41 + i * 0.251,
        h = 1.65 + (1.45 - x) * 0.16 + zufall() * 0.14;
      if (i === 3 + typ) continue;
      b([x, h / 2 - 0.06, -1.8], [0.231, h, 0.09], wahl(holz), [0, 0, 0.026 * ((i % 3) - 1)]);
    }
    b([-1.41, 1.13, 0], [0.12, 0.14, 3.8], wahl(holz));
    b([0, 1.0, -1.7], [3.1, 0.14, 0.1], wahl(holz), [0, 0, -0.29]);
    for (const z of [-1.84, -0.64, 0.62, 1.84]) b([0, 2.1, z], [3.35, 0.14, 0.13], wahl(holz), [0, 0, -0.21]);
    // Rückwärtige Dachhälfte hält noch; abgesackte Seitenbleche werfen eigene Schlagschatten.
    for (let i = 0; i < 6; i++) {
      if (i === 4 || i === typ) continue;
      const z = -1.7 + i * 0.66;
      for (let j = 0; j < 7; j++) {
        const lage = z + j * 0.09;
        b([-0.02, 2.2 + (j % 2) * 0.018, lage], [3.56, 0.032, 0.105], wahl(['#716e5b', '#766650', '#706953']), [
          j % 2 ? 0.24 : -0.24,
          0,
          -0.21,
        ]);
      }
    }
    b([0.85, 0.22, 0.93], [1.32, 0.07, 0.87], wahl(rost), [0.4, 0.48, -0.17]);
  } else if (art === 'mauer') {
    const mauerton = ['#888371', '#9e9989', '#807866', '#a49b85', '#938b76'];
    for (let lage = 0; lage < 6; lage++) {
      for (let i = 0; i < 8; i++) {
        const z = -1.86 + i * 0.48 + (lage % 2) * 0.14;
        if (lage > 1.3 + 2.7 * (1 - i / 7) + 0.9 * Math.sin(i + typ)) continue;
        form(stein, [-1.45, 0.11 + lage * 0.235, z], [0.27, 0.2, 0.37], wahl(mauerton), [0.09, zufall() * 0.4, 0.04]);
      }
      for (let i = 0; i < 7; i++) {
        if (lage > 4.5 - (2.8 * i) / 6 + Math.sin(i + typ)) continue;
        form(stein, [-1.38 + i * 0.47, 0.11 + lage * 0.235, -1.8], [0.37, 0.2, 0.27], wahl(mauerton), [
          0.05,
          zufall() * 0.4,
          0.14,
        ]);
      }
    }
    for (let i = 0; i < 17; i++)
      form(
        stein,
        [-1.24 + 2.66 * zufall(), 0.06, -1.45 + 3.33 * zufall()],
        [0.19 + zufall() * 0.16, 0.1 + zufall() * 0.12, 0.16 + zufall() * 0.13],
        wahl(mauerton),
        [zufall(), zufall() * 3, 0.2],
      );
  } else {
    form(tonne, [-0.34, 0.26, 0.02], [0.26, 0.72, 0.26], wahl(rost), [1.49, 0.12, 0.21]);
    for (const z of [-0.19, 0.25]) form(ring, [-0.34, 0.27, z], [0.256, 0.256, 0.256], '#735640', [0.1, 0, 0.19]);
    for (let i = 0; i < 7; i++)
      b(
        [0.32 + (i % 3) * 0.1, 0.036 + i * 0.019, 0.24 - i * 0.08],
        [0.096, 0.042, 0.78 + zufall() * 0.22],
        wahl(holz),
        [zufall() * 0.13, 0.5 + zufall() * 1.16, 0],
      );
    form(ring, [0.29, 0.085, -0.49], [0.26, 0.26, 0.26], '#4c443a', [1.36, 0.38, 0.26]);
    for (let i = 0; i < 4; i++)
      form(stein, [-0.42 + zufall(), 0.035, 0.13 + zufall() * 0.58], [0.09, 0.08, 0.14], wahl(['#736e60', '#75614e']), [
        0.13,
        zufall() * 5,
        0,
      ]);
  }
  const geo = mergeGeometries(teile)!;
  for (const teil of teile) teil.dispose();
  return geo;
}

/** Das vorhandene CC0-Auto einmal stauchen und ausräumen. Ein Instanznetz pro Form und Ortskachel. */
async function wagenmodell() {
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('/bauten/milbinger-kleinwagen.glb');
  return verformeWagenwrack(scene);
}

/** Rest einer gesprungenen Seitenscheibe entlang ihrer tatsächlichen Modellfläche schneiden. */
function scheibenreste(glas: THREE.BufferGeometry) {
  const pos = glas.getAttribute('position'),
    werte: number[] = [];
  const abstand = (p: THREE.Vector3) => 1.078 + 0.071 * Math.sin(p.z * 18 + p.x * 4) + 0.038 * Math.sin(p.z * 47) - p.y;
  for (let i = 0; i < pos.count; i += 3) {
    const ecken = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(pos, i + j));
    const mitte = ecken[0]
      .clone()
      .add(ecken[1])
      .add(ecken[2])
      .multiplyScalar(1 / 3);
    if (Math.abs(mitte.x) < 0.65 || Math.abs(mitte.x) > 0.79 || Math.abs(mitte.z) > 0.94 || mitte.y < 0.92) continue;
    const rest: THREE.Vector3[] = [];
    for (let j = 0; j < 3; j++) {
      const a = ecken[j]!,
        b = ecken[(j + 1) % 3]!,
        da = abstand(a),
        db = abstand(b);
      if (da >= 0) rest.push(a);
      if (da < 0 !== db < 0) rest.push(a.clone().lerp(b, da / (da - db)));
    }
    for (let j = 1; j + 1 < rest.length; j++)
      for (const e of [rest[0]!, rest[j]!, rest[j + 1]!]) werte.push(e.x, e.y, e.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(werte, 3));
  geo.computeVertexNormals();
  return geo;
}

/** ADR-0017. Die CC0-Karosserie hat eine zusammenhängende Außenhaut.
 * Im Türfeld nur Blech zwischen Schweller und Fenster ausbauen, die
 * B-Säule bei z = −0,49 m durchgehen lassen (Maße am Modell in m). */
function schlachteAus(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), ecken: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i+1) + p.getX(i+2)) / 3;
    const y = (p.getY(i) + p.getY(i+1) + p.getY(i+2)) / 3;
    const z = (p.getZ(i) + p.getZ(i+1) + p.getZ(i+2)) / 3;
    if (Math.abs(x) > .72 && y > .36 && y < 1.01 && ((z > -.99 && z < -.59) || (z > -.39 && z < .47))) continue;
    for (let j = i; j < i+3; j++) ecken.push(p.getX(j), p.getY(j), p.getZ(j));
  }
  const rest = new THREE.BufferGeometry();
  rest.setAttribute('position', new THREE.Float32BufferAttribute(ecken, 3));
  return rest;
}

/** Außen wie innen Rost. Laufspuren an senkrechtem Blech, tiefer
 * Lochfraß an den länger feuchten, im Gras stehenden Schwellern. */
export function rostblech() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, side: THREE.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlech;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlech = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlech;\n' + BAND_RAUSCHEN_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 ort = vec2(vBlech.x*.69 + vBlech.z, vBlech.y + .31*vBlech.x);
        float fleck = bandRauschen(ort*6.);
        float lauf = bandRauschen(ort*vec2(53.,6.));
        float nass = 1.-smoothstep(.0,.55,vBlech.y);
        float rost = smoothstep(.19,.74,.72*fleck+.28*lauf+.22*nass);
        diffuseColor.rgb *= mix(vec3(1.13,1.26,1.49), vec3(.52,.32,.21), rost)*(.72+.56*lauf);
        if (!gl_FrontFacing) diffuseColor.rgb *= .41;`);
  };
  return m;
}

export function verformeWagenwrack(scene: THREE.Object3D, gerippe = DORFHEUTE_AN) {
  scene.updateMatrixWorld(true);
  const teile: THREE.BufferGeometry[] = [],
    materialien = new Set<THREE.MeshStandardMaterial>(),
    quellen = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const m = o.material;
    materialien.add(m);
    quellen.add(o.geometry);
    // Nur die tragende Schale bleibt. Spiegel, Spoiler, Innenraum, Räder,
    // Glas und Kunststoff sind eigene, getrennte Teile des CC0-Modells.
    if (gerippe && m.name !== 'lack-ao') return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    // KHR_mesh_quantization liefert Int16 im Intervall [-1,1]. Die Knotenskalierung
    // ergibt 4,10 m Wagenlänge und muss in einem Float-Attribut Platz haben.
    for (const art of ['position', 'normal']) {
      const quelle = g.getAttribute(art);
      if (!quelle || (!quelle.normalized && quelle.array instanceof Float32Array)) continue;
      const meter = new THREE.Float32BufferAttribute(new Float32Array(quelle.count * 3), 3);
      for (let i = 0; i < quelle.count; i++) meter.setXYZ(i, quelle.getX(i), quelle.getY(i), quelle.getZ(i));
      g.setAttribute(art, meter);
    }
    g.applyMatrix4(o.matrixWorld);
    if (gerippe) {
      const schale = schlachteAus(g);
      g.dispose();
      g = schale;
    }
    if (m.name === 'glas') {
      const scherbennetz = scheibenreste(g);
      g.dispose();
      g = scherbennetz;
    }
    for (const a of Object.keys(g.attributes)) if (!['color', 'position', 'normal'].includes(a)) g.deleteAttribute(a);
    const p = g.getAttribute('position'),
      alt = g.getAttribute('color'),
      farben = new Float32Array(p.count * 3);
    const rost = new THREE.Color('#a3714d'),
      kreidelack = new THREE.Color('#b6aea0'),
      ton = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const beule = Math.max(0, 1 - Math.hypot((x + 0.38) / 1.2, (z + 0.31) / 1.53)) * Math.max(0, y - 0.75);
      // Beidseits vorn sind die Reifen platt. Vorderachse und Aufbau folgen dem
      // verlorenen Radius; unterhalb der Nabe verbreitert sich die Aufstandsfläche.
      const durchhang = 0.16 * THREE.MathUtils.smoothstep(z, -1.38, 1.22);
      let h = y * 0.94 - 0.46 * beule - durchhang;
      if (m.name === 'gummi' && z > 0.6) {
        const last = 1 - THREE.MathUtils.smoothstep(y, 0.01, 0.31);
        h = Math.max(0.017, h);
        p.setX(i, x + Math.sign(x) * 0.037 * last);
        p.setZ(i, z + (z - 1.22) * 0.28 * last);
      }
      // Nach dem Ausbau der Achsen liegt der tiefste Schweller im Boden.
      p.setY(i, gerippe ? y - .265 - .46 * beule : h);
      if (alt) ton.fromBufferAttribute(alt, i);
      else ton.copy(weiss);
      ton.multiply(m.color);
      if (m.name === 'glas') ton.set('#81988e');
      if (m.name.startsWith('lack')) {
        ton.lerp(kreidelack, 0.31);
        ton.lerp(rost, 0.41 + 0.25 * Math.sin(z * 9 + y * 7 + x * 3));
      }
      if (gerippe) ton.copy(rost);
      ton.toArray(farben, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(farben, 3));
    g.setAttribute(
      'tuerblech',
      new THREE.Float32BufferAttribute(new Float32Array(p.count).fill(m.name.startsWith('lack') ? 1 : 0), 1),
    );
    g.computeVertexNormals();
    teile.push(g);
  });
  const result = mergeGeometries(teile)!;
  for (const g of [...teile, ...quellen]) g.dispose();
  const texturen = new Set<THREE.Texture>();
  for (const m of materialien) {
    if (m.aoMap) texturen.add(m.aoMap);
    if (m.normalMap) texturen.add(m.normalMap);
    m.dispose();
  }
  for (const t of texturen) {
    if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close();
    t.dispose();
  }
  return result;
}

/** D1635. Einmalige Ableitung aus der zusammenhängenden CC0-Schale.
 * +Z ist vorn. Schweller und Radausschnitte behalten ihre Auflage bzw.
 * ihren Radius. Verlängert werden Radstand, Gepäckraum und Vorbau (m).
 * Den Dachholm weiter zum Heck führen, die D-Säule steiler stellen. */
export function kombiAusSchale(schale: THREE.BufferGeometry) {
  const kombi = schale.clone();
  const p = kombi.getAttribute('position'), farbe = kombi.getAttribute('color');
  const s = THREE.MathUtils.smoothstep;
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const heck = s(-z, .82, 1.06);
    const laenge = .12*s(z, .81, .92) + .08*s(z, 1.59, 2.05)
      - .10*heck - .28*s(-z, 1.74, 2.05);
    // Die eingedrückte Dachmitte bleibt erhalten. Der Holm ist
    // am Ende des Laderaums nur wenige cm tiefer als an der B-Säule.
    const holm = s(y, .57, 1.03);
    const aufbau = holm * s(-z, .63, 1.44);
    const rueckversatz = .43 * aufbau * (1-s(-z, 1.70, 2.05));
    p.setXYZ(i, x, y + .068*holm + .18*aufbau*s(-z,1.04,1.85), z + laenge - rueckversatz);
    // Mattes Lackblech über der Gürtellinie, Erde am Schweller.
    const klar = s(y, .04, .52);
    const rest = (.55 + .45*Math.sin(5.3*z + 8.6*y + 2.3*x)) * klar;
    farbe.setXYZ(i, .21+.17*klar+.09*rest, .091+.079*klar+.082*rest, .041+.033*klar+.086*rest);
  }
  kombi.computeVertexNormals();
  kombi.computeBoundingBox();
  kombi.computeBoundingSphere();
  return kombi;
}

export function baueRestkacheln(liste: readonly Siedlungsrest[]) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 });
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\n' + BAND_RAUSCHEN_GLSL)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 uv=vec2(vRest.x*.83+vRest.z,vRest.y);
      float patina=bandRauschen(uv*vec2(4.,2.));
      float lauf=bandRauschen(uv*vec2(28.,2.6));
      diffuseColor.rgb*=.72+.30*patina+.19*lauf;
      float bio=(1.-smoothstep(.15,.83,vRest.y))*smoothstep(.39,.75,patina);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.061,.070,.031),bio*.60);`,
      );
  };
  const wagenmaterial = DORFHEUTE_AN ? rostblech() : material.clone();
  if (!DORFHEUTE_AN) wagenmaterial.onBeforeCompile = (s, r) => {
    material.onBeforeCompile(s, r);
    s.vertexShader = s.vertexShader
      .replace('varying vec3 vRest;', 'varying vec3 vRest; attribute float tuerblech; varying float vTuerblech;')
      .replace('vRest=position;', 'vRest=position; vTuerblech=tuerblech;');
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vRest;', 'varying vec3 vRest; varying float vTuerblech;')
      .replace(
        '#include <normal_fragment_begin>',
        `
      // Ausgeblichene untere Türhaut. Entlang der abgefallenen Seitenleiste bleiben
      // eine hellere Linie, Befestigungslöcher und einige braune Wasserläufe.
      float seitlich=smoothstep(.70,.83,abs(vRest.x));
      float laengs=1.-smoothstep(.88,1.03,abs(vRest.z+.03));
      float untereFalz=.26-.032*vRest.z;
      float oben=.88-.06*vRest.z;
      float tuer=vTuerblech*seitlich*laengs*smoothstep(untereFalz,untereFalz+.05,vRest.y)*(1.-smoothstep(oben,oben+.035,vRest.y));
      float spur=bandRauschen(vec2(vRest.z*11.,vRest.y*3.1));
      float oxyd=smoothstep(.40,.70,patina*.48+spur*.27+lauf*.25+.28*(1.-smoothstep(untereFalz,untereFalz+.19,vRest.y)));
      vec3 altlack=mix(vec3(.48,.47,.36),vec3(.39,.20,.085),oxyd);
      float leistenhoehe=oben-.30;
      float leiste=1.-smoothstep(.010,.028,abs(vRest.y-leistenhoehe));
      float haltepunkt=(1.-smoothstep(.009,.025,abs(fract((vRest.z+.03)*3.)-.5)/3.))*leiste;
      altlack=mix(altlack,vec3(.61,.55,.39),leiste*.8);
      altlack=mix(altlack,vec3(.085,.061,.035),haltepunkt);
      float spalt=1.-smoothstep(.004,.012,abs(vRest.z+.20+(vRest.y-.50)*.07));
      diffuseColor.rgb=mix(diffuseColor.rgb,altlack*mix(1.,.51,spalt),tuer*.91);
      #include <normal_fragment_begin>`,
      );
  };
  const gruppen = new Map<
    string,
    { x: number; z: number; gruppe: THREE.Group; stapel: Map<string, Siedlungsrest[]> }
  >();
  for (const o of liste) {
    const x = Math.floor(o.x / 160) * 160,
      z = Math.floor(o.z / 160) * 160,
      key = x + ':' + z;
    let k = gruppen.get(key);
    if (!k) {
      k = { x, z, gruppe: new THREE.Group(), stapel: new Map() };
      gruppen.set(key, k);
    }
    const form = o.kombi ? 'kombi' : o.art + (o.art === 'wagen' ? 0 : o.variante),
      stapel = k.stapel.get(form);
    if (stapel) stapel.push(o);
    else k.stapel.set(form, [o]);
  }
  const geometrien = new Map<string, THREE.BufferGeometry>(),
    netze: THREE.InstancedMesh[] = [];
  let aktiv = true;
  const eintragen = (geo: THREE.BufferGeometry, orte: Siedlungsrest[], gruppe: THREE.Group) => {
    const mesh = new THREE.InstancedMesh(geo, orte[0]!.art === 'wagen' ? wagenmaterial : material, orte.length),
      pose = new THREE.Object3D();
    for (let i = 0; i < orte.length; i++) {
      const o = orte[i]!;
      pose.position.set(o.x, (o.schweller ?? o.y) - (o.art === 'wagen' ? 0.025 : 0.02), o.z);
      pose.rotation.set(o.nick, o.winkel, o.roll, 'YXZ');
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      if (o.art === 'wagen') mesh.setColorAt(i, new THREE.Color(['#edf4ea', '#f7e7d0', '#e7e8df'][o.variante]));
    }
    mesh.name = 'Siedlungsrest ' + (orte[0]!.kombi ? 'Kombi' : orte[0]!.art);
    mesh.receiveShadow = mesh.castShadow = true;
    gruppe.add(mesh);
    netze.push(mesh);
  };
  const wagen: { orte: Siedlungsrest[]; gruppe: THREE.Group }[] = [];
  for (const k of gruppen.values())
    for (const [form, orte] of k.stapel) {
      const o = orte[0]!;
      if (o.art === 'wagen') {
        wagen.push({ orte, gruppe: k.gruppe });
        continue;
      }
      const geo = geometrien.get(form) ?? einzelmodell(o.art, o.variante);
      geometrien.set(form, geo);
      eintragen(geo, orte, k.gruppe);
    }
  if (wagen.length && typeof document !== 'undefined')
    void wagenmodell()
      .then((geo) => {
        if (!aktiv) {
          geo.dispose();
          return;
        }
        geometrien.set('wagen', geo);
        for (const w of wagen) {
          if (!w.orte[0].kombi) eintragen(geo, w.orte, w.gruppe);
          else {
            const kombi = geometrien.get('kombi') ?? kombiAusSchale(geo);
            geometrien.set('kombi', kombi);
            eintragen(kombi, w.orte, w.gruppe);
          }
        }
      })
      .catch((e: unknown) => console.warn('Wagenwrack konnte nicht geladen werden.', e));
  return {
    kacheln: [...gruppen.values()],
    freigeben: () => {
      aktiv = false;
      for (const g of geometrien.values()) g.dispose();
      for (const n of netze) n.dispose();
      material.dispose();
      wagenmaterial.dispose();
    },
  };
}
