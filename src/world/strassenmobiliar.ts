import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAND_RAUSCHEN_GLSL } from './bandmaterial.js';
import { ladeKleinwagen } from './strassenfahrzeug.js';

interface Standort {
  x: number;
  z: number;
  /** Blickrichtung der Vorderseite bzw. des Lampenarms, 0° = Norden (−Z). */
  richtung: number;
  verfall?: number;
  geschichte?: boolean;
  gepflegt?: boolean;
  /** Neigung in Radiant und Hangrichtung im geprüften Seitenraum. */
  falllage?: { richtung: number; neigung: number };
}

export type Strassenmobiliar = Standort & (
  | { art: 'strassenname'; text: string; ruecktext?: string }
  | { art: 'tempo'; tempo: number }
  | { art: 'ortstafel'; text: string; ruecktext?: string }
  | { art: 'laterne' }
  | { art: 'kleinwagen' } | { art: 'reifen' } | { art: 'spielroller' }
);

type Koerperart = Exclude<Strassenmobiliar['art'], 'kleinwagen'>
  | 'laterne-offen' | 'mastrest' | 'laterne-gefallen' | 'laterne-armbruch' | 'schildstumpf';
type Schildart = 'strassenname' | 'tempo' | 'ortstafel';
const SCHILDER = {
  strassenname: { breite: .98, hoehe: .20, mitte: 2.26, tiefe: .012 },
  tempo: { breite: .60, hoehe: .60, mitte: 2.36, tiefe: .024 },
  ortstafel: { breite: .90, hoehe: .60, mitte: 2.28, tiefe: .034 },
} satisfies Record<Schildart, { breite: number; hoehe: number; mitte: number; tiefe: number }>;
const RAHMEN_Z = .061;
const KACHEL_B = 384, KACHEL_H = 256;
const BILD_B = 256, BILD_H = 128, SPALTEN = 4, ZEILEN = 4, RAND = 8;

type Punkt = [number, number, number];
interface Schildseite {
  art: Schildart;
  text: string;
  rueck: boolean;
  matrix: THREE.Matrix4;
  verfall: number;
  kollaps: boolean;
  verbogen: boolean;
}

function verformeSchild(geometrie: THREE.BufferGeometry, breite: number, hoehe: number) {
  const position = geometrie.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const quer = position.getX(i) / breite, hoch = position.getY(i) / hoehe;
    const knick = THREE.MathUtils.smoothstep(quer + .21 * hoch, .13, .57);
    position.setXYZ(i, position.getX(i) - breite * .07 * knick,
      position.getY(i) - hoehe * .11 * knick, position.getZ(i) - breite * .17 * knick);
  }
  geometrie.computeVertexNormals();
}

/** Die Bodenprobe in weltmobiliar.ts deckt den gesamten liegenden Mast ab. */
export const MAST_FALLLAENGE = 4.65;

function koerper(art: Koerperart, detail: boolean, weltalterung: boolean, verbogen: boolean): THREE.BufferGeometry {
  const teile: THREE.BufferGeometry[] = [];
  const teil = (geo: THREE.BufferGeometry, farbe: string, stoff = 0) => {
    const c = new THREE.Color(farbe), anzahl = geo.getAttribute('position').count;
    const rgb = new Float32Array(anzahl * 3);
    for (let i = 0; i < anzahl; i++) c.toArray(rgb, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (detail) geo.setAttribute('werkstoff', new THREE.Float32BufferAttribute(new Float32Array(anzahl).fill(stoff), 1));
    teile.push(geo);
  };
  const kasten = (b: number, h: number, t: number, ort: Punkt, farbe: string, stoff = 0) =>
    teil(new THREE.BoxGeometry(b, h, t).translate(...ort), farbe, stoff);
  const rohr = (von: Punkt, nach: Punkt, rUnten: number, rOben: number, farbe: string) => {
    const a = new THREE.Vector3(...von), b = new THREE.Vector3(...nach);
    const entlang = new THREE.Vector3().subVectors(b, a);
    const drehung = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), entlang.clone().normalize());
    const mitte = a.add(b).multiplyScalar(.5);
    teil(new THREE.CylinderGeometry(rOben, rUnten, entlang.length(), 8)
      .applyQuaternion(drehung).translate(...mitte.toArray()), farbe);
  };

  // Unregelmäßiger Rand eines hohlen, rundum korrodierten Stahlrohrs.
  const bruch = (ort: Punkt, radius: number, ziehung: number, laengs: boolean) => {
    const position: number[] = [];
    const varianten = [0, .63, .22, .86, 1, .34, .68, .18];
    const ring = (i: number, r: number, t: number) => {
      const a = i * Math.PI / 4, u = Math.cos(a) * r, v = Math.sin(a) * r;
      return laengs ? [ort[0] + u, ort[1] + v, ort[2] + t] : [ort[0] + u, ort[1] + t, ort[2] + v];
    };
    for (let i = 0; i < varianten.length; i++) {
      const ziehe = ziehung * varianten[i], naechste = ziehung * varianten[(i + 1) % varianten.length];
      const a = ring(i, radius, -.10), b = ring(i + 1, radius, -.10);
      const c = ring(i + 1, radius, naechste), d = ring(i, radius, ziehe);
      const e = ring(i, radius * .65, ziehe), f = ring(i + 1, radius * .65, naechste);
      const g = ring(i, radius * .65, -.10), h = ring(i + 1, radius * .65, -.10);
      position.push(...a, ...b, ...c, ...a, ...c, ...d, ...d, ...c, ...f, ...d, ...f, ...e,
        ...e, ...f, ...h, ...e, ...h, ...g);
    }
    const roh = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    const indizes = Array.from({ length: position.length / 3 }, (_, i) => i);
    // Die stehende und liegende Radialbasis haben verschiedene Händigkeit.
    if (!laengs) for (let i = 0; i < indizes.length; i += 3) [indizes[i + 1], indizes[i + 2]] = [indizes[i + 2], indizes[i + 1]];
    roh.setIndex(indizes);
    roh.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(indizes.length * 2), 2));
    roh.computeVertexNormals();
    teil(roh, '#665447');
  };

  if (art === 'laterne-gefallen') {
    rohr([0, -.09, 0], [0, .35, 0], .095, .077, '#59554b');
    bruch([0, .34, 0], .077, .105, false);
    rohr([0, .105, .29], [0, .105, 3.46], .071, .044, '#665c4d');
    bruch([0, .105, 3.47], .045, .12, true);
    rohr([.008, .112, 3.46], [.042, .091, 3.77], .011, .005, '#433b33');
    rohr([-.03, .065, 4.08], [.064, .068, 4.42], .044, .038, '#554a3b');
    teil(new THREE.CapsuleGeometry(.085, .21, 2, 8).scale(.82, 1, .44)
      .rotateX(Math.PI / 2).rotateY(.34).translate(.075, .068, 4.42), '#493e31');
  } else if (art === 'laterne-armbruch') {
    rohr([0, -.09, 0], [0, .25, 0], .091, .077, '#5d5a50');
    rohr([0, .23, 0], [.05, 4.4, .11], .074, .041, '#6d6c5e');
    bruch([.05, 4.49, .11], .040, .09, false);
    rohr([.06, 4.47, .12], [.15, 4.28, .10], .008, .005, '#3a3028');
    rohr([.058, 4.44, .103], [.105, 4.11, .131], .009, .004, '#432f24');
    kasten(.081, .275, .019, [0, .65, .075], '#4c4a3e');
  } else if (art === 'schildstumpf') {
    rohr([0, -.09, 0], [.017, .43, .06], .040, .028, '#55554a');
    bruch([.017, .46, .06], .028, .055, false);
  } else if (art === 'mastrest') {
    rohr([0, -.11, 0], [0, .19, 0], .095, .081, '#626762');
    rohr([0, .17, 0], [.05, 2.26, -.095], .079, .050, '#74796e');
    rohr([.05, 2.25, -.095], [.13, 2.49, -.15], .052, .044, '#686454');
    rohr([.12, 2.32, -.14], [.20, 2.17, -.20], .007, .005, '#3e362e');
    kasten(.080, .27, .018, [0, .66, .072], '#626964');
  } else if ((art === 'laterne' || art === 'laterne-offen') && detail) {
    rohr([0, -.08, 0], [0, .17, 0], .09, .078, '#626762');
    rohr([0, .16, 0], [0, 4.92, 0], .075, .042, '#848981');
    const arm = new THREE.CatmullRomCurve3([[0,4.9,0],[0,5.22,.07],[0,5.44,.31],[0,5.47,.72],[0,5.48,1.04]]
      .map(([x,y,z]) => new THREE.Vector3(x,y,z)));
    teil(new THREE.TubeGeometry(arm, weltalterung ? 9 : 18, .033, 8, false), '#747d77');
    teil(new THREE.CapsuleGeometry(.106, .27, weltalterung ? 2 : 3, weltalterung ? 8 : 12).scale(1, 1, .54)
      .rotateX(Math.PI / 2).translate(0, 5.48, 1.19), '#545c56');
    if (art === 'laterne-offen') {
      kasten(.102, .034, .16, [0, 5.42, 1.23], '#494236');
      rohr([.016, 5.43, 1.25], [.081, 5.19, 1.31], .008, .005, '#3b362c');
    } else {
      teil(new THREE.CapsuleGeometry(.084, .22, 2, weltalterung ? 8 : 12).scale(1, 1, .21)
        .rotateX(Math.PI / 2).translate(0, 5.425, 1.20), '#aba994', 1);
    }
    kasten(.079, .28, .020, [0, .69, .070], '#626964');
    for (const y of [.575, .805]) rohr([0, y, .079], [0, y, .087], .006, .006, '#9a9381');
  } else if (art === 'laterne' || art === 'laterne-offen') {
    rohr([0, -.07, 0], [0, .48, 0], .096, .086, '#41463a');
    rohr([0, .42, 0], [0, 5.18, 0], .081, .045, '#646c63');
    rohr([0, 5.18, 0], [0, 5.64, .23], .045, .036, '#61695f');
    rohr([0, 5.64, .23], [0, 5.74, .84], .036, .026, '#61695f');
    kasten(.24, .102, .47, [0, 5.73, .99], '#3f4741');
    kasten(.195, .024, .341, [0, 5.671, 1.024], '#9c9b81');
    kasten(.081, .29, .014, [0, .64, .084], '#484b40');
  } else if (art === 'reifen') {
    const profil = [[.173,.012],[.222,.009],[.277,.027],[.298,.052],[.304,.085],
      [.300,.138],[.290,.164],[.251,.179],[.175,.163],[.165,.147],[.173,.012]];
    teil(new THREE.LatheGeometry(profil.map(([x,y]) => new THREE.Vector2(x,y)), 24), '#30312a', 2);
    rohr([0, .036, 0], [0, .139, 0], .178, .177, '#695848');
    rohr([0, .139, 0], [0, .153, 0], .129, .123, '#51443b');
    rohr([0, .151, 0], [0, .167, 0], .061, .057, '#76695b');
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2, x = Math.sin(a) * .094, z = Math.cos(a) * .094;
      rohr([x,.153,z], [x,.155,z], .013, .013, '#2c2e26');
    }
  } else if (art === 'spielroller') {
    for (const z of [-.237, .262]) {
      teil(new THREE.CylinderGeometry(.051, .051, .032, 16).rotateZ(Math.PI / 2).translate(0, .051, z), '#565a4b', 2);
      rohr([-.022,.051,z], [.022,.051,z], .017, .017, '#9c9786');
    }
    kasten(.097, .027, .403, [0, .085, -.018], '#588075', 3);
    kasten(.079, .005, .351, [0, .100, -.018], '#383f33', 2);
    rohr([0,.077,.254], [0,.59,.157], .017, .014, '#aaab95');
    rohr([-.129,.595,.154], [.129,.595,.154], .014, .014, '#878a7d');
    for (const sx of [-1, 1]) {
      rohr([sx*.083,.595,.154], [sx*.138,.595,.154], .020, .020, '#587260');
    }
    rohr([.033,.081,-.091], [.088,.003,-.14], .008, .008, '#736b54');
  } else {
    const { breite, hoehe, mitte, tiefe } = SCHILDER[art];
    const hoch = mitte + hoehe * .41;
    rohr([0, -.08, 0], [0, .23, 0], .038, .035, '#55564a');
    rohr([0, .21, 0], [0, hoch, 0], .031, .029, '#767b71');
    if (art === 'tempo') {
      teil(new THREE.CylinderGeometry(breite / 2, breite / 2, tiefe, 32)
        .rotateX(Math.PI / 2).translate(0, mitte, RAHMEN_Z), '#66695d');
    } else {
      const tafel = new THREE.BoxGeometry(breite, hoehe, tiefe, verbogen ? 6 : 1, verbogen ? 3 : 1);
      if (verbogen) verformeSchild(tafel, breite, hoehe);
      teil(tafel.translate(0, mitte, RAHMEN_Z), '#626962');
    }
    kasten(.118, .036, .065, [0, mitte - hoehe * .29, .017], '#545a53');
  }

  const geo = mergeGeometries(teile);
  teile.forEach(teil => teil.dispose());
  if (!geo) throw new Error(`Straßenmobiliar-Geometrie unvollständig (${art}).`);
  return geo;
}

/** Jede Form einmal bauen, je Kachel nur kopieren (D1806). Eigene Puffer, denn jede Kachel trägt ihre Alterung und gibt frei. */
const koerperVorlagen = new Map<string, THREE.BufferGeometry>();
function koerperKopie(art: Koerperart, detail: boolean, weltalterung: boolean, verbogen: boolean): THREE.BufferGeometry {
  const schluessel = [art, detail, weltalterung, verbogen].join();
  let vorlage = koerperVorlagen.get(schluessel);
  if (!vorlage) koerperVorlagen.set(schluessel, vorlage = koerper(art, detail, weltalterung, verbogen));
  return vorlage.clone();
}

function verwittertesMobiliar(weltalterung: boolean, kollaps: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: .28 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float werkstoff; varying float vWerkstoff; varying vec3 vMastOrt;'
        + (weltalterung ? '\nattribute vec2 alterung; varying vec2 vAlterung;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWerkstoff = werkstoff; vMastOrt = position;'
        + (weltalterung ? '\nvAlterung = alterung;' : ''));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWerkstoff; varying vec3 vMastOrt;\n'
        + (weltalterung ? 'varying vec2 vAlterung;\n' : '') + BAND_RAUSCHEN_GLSL)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  vec2 p = vec2(vMastOrt.x + vMastOrt.z * .69, vMastOrt.y);
  float fleck = bandRauschen(p * vec2(57.0, 10.0));
  float bodenkontakt = 1.0 - smoothstep(.045, .58, vMastOrt.y);
  float metall = 1.0 - step(.5, vWerkstoff);
  float linse = 1.0 - step(.40, abs(vWerkstoff - 1.0));
  float oxid = metall * smoothstep(.57, .89, fleck + .31 * bodenkontakt);
  diffuseColor.rgb *= .86 + .22 * fleck;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.162, .074, .031), oxid * .61);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.078, .076, .044), bodenkontakt * (.17 + .25 * fleck));
  ${weltalterung ? `
  vec2 wetterOrt = p + vec2(vAlterung.y, vAlterung.y * .41);
  float laufspur = bandRauschen(wetterOrt * vec2(43.0, 1.3));
  float rost = smoothstep(.47, .83, .67 * laufspur + .33 * fleck + bodenkontakt * .21) * vAlterung.x * metall;
  float moos = (1.0 - smoothstep(.13, .66, p.y)) * smoothstep(.33, .71, laufspur) * vAlterung.x;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.168, .061, .020), rost * .78);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .074, .027), moos * .73);
  oxid = max(oxid, rost);
  ${kollaps ? `
  float zerfall = smoothstep(.47, .95, vAlterung.x) * metall;
  float narben = bandRauschen(wetterOrt * vec2(101.0, 34.0));
  float dunkelrost = smoothstep(.20, .58, .48 * laufspur + .33 * fleck + .19 * narben) * zerfall;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.060, .025, .014), vec3(.22, .083, .031), narben), dunkelrost * .90);
  oxid = max(oxid, dunkelrost);
  ` : ''}
  ` : ''}
`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .12 * oxid, .43, linse);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= metall * (1.0 - .81 * oxid);');
  };
  material.customProgramCacheKey = () => weltalterung ? `brachland-weltmobiliar-${kollaps}` : 'brachland-verwittertes-strassenmobiliar';
  return material;
}

function schrift(ctx: CanvasRenderingContext2D, text: string, hoehe: number, y: number) {
  ctx.font = `700 ${hoehe}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, KACHEL_B * .5, y, KACHEL_B * .84);
}

function zeichneSchild(ctx: CanvasRenderingContext2D, seite: Schildseite, x: number, y: number, weltalterung: boolean): void {
  const b = KACHEL_B, h = KACHEL_H;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(BILD_B / b, BILD_H / h);
  ctx.beginPath();
  ctx.rect(0, 0, b, h);
  ctx.clip();
  if (seite.kollaps) {
    ctx.fillStyle = '#68604c';
    ctx.fillRect(0, 0, b, h);
    // Nach Jahrzehnten bleibt am Blech nur der Schatten des ursprünglichen Aufdrucks.
    ctx.globalAlpha = THREE.MathUtils.lerp(.46, .06, THREE.MathUtils.smoothstep(seite.verfall, .55, .91));
  }
  switch (seite.art) {
    case 'tempo': {
      ctx.fillStyle = '#9e2e27';
      ctx.fillRect(0, 0, b, h);
      ctx.fillStyle = '#dbdaca';
      ctx.beginPath();
      ctx.ellipse(b / 2, h / 2, b * .386, h * .386, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#252820';
      schrift(ctx, seite.text, 126, h * .52);
      break;
    }
    case 'ortstafel': {
      ctx.fillStyle = '#d8ab38';
      ctx.fillRect(0, 0, b, h);
      ctx.strokeStyle = '#262a20';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(12, 11, b - 24, h - 22, 12);
      ctx.stroke();
      ctx.fillStyle = '#282a21';
      const zeilen = seite.text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3);
      for (const [i, zeile] of zeilen.entries()) {
        schrift(ctx, zeile, i === 0 ? 62 : 31, h * (.52 + (i - (zeilen.length - 1) / 2) * .21));
      }
      if (seite.rueck) {
        ctx.strokeStyle = '#a94235';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(23, h - 27);
        ctx.lineTo(b - 23, 27);
        ctx.stroke();
      }
      break;
    }
    case 'strassenname': {
      ctx.fillStyle = '#254253';
      ctx.fillRect(0, 0, b, h);
      ctx.strokeStyle = '#b9c1b8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(7, 13, b - 14, h - 26, 11);
      ctx.stroke();
      ctx.fillStyle = '#e0e2d1';
      schrift(ctx, seite.text, 100, h * .53);
      break;
    }
  }

  // Regenläufer und abgeplatzte Beschichtung bleiben in der Schriftzone zurückhaltend.
  let saat = 9277;
  for (const c of seite.text) saat = Math.imul(saat ^ c.charCodeAt(0), 16777619);
  const zufall = () => {
    saat = (Math.imul(saat, 1664525) + 1013904223) | 0;
    return (saat >>> 0) / 4294967296;
  };
  if (seite.kollaps) {
    ctx.globalAlpha = 1;
    for (let i = 0; i < 95; i++) {
      const u = zufall() * b, v = zufall() * h;
      const rand = Math.min(u / b, 1 - u / b, v / h, 1 - v / h);
      const r = (rand < .18 ? 3 + zufall() * 36 : 1 + zufall() * 15) * (.55 + .52 * seite.verfall);
      const hoch = r * (.24 + zufall() * 1.24);
      const farbe = ['65,42,29', '95,69,44', '130,88,49', '165,145,111', '86,91,65'][i % 5];
      ctx.fillStyle = `rgba(${farbe},${.24 + zufall() * .52})`;
      ctx.beginPath();
      for (let e = 0; e < 8; e++) {
        const a = e * Math.PI / 4, streuung = .48 + zufall() * .65;
        ctx.lineTo(u + Math.cos(a) * r * streuung, v + Math.sin(a) * hoch * streuung);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  for (let i = 0; i < 230; i++) {
    const u = zufall() * b, v = zufall() * h;
    const mitte = u > 34 && u < b - 34 && v > h * .28 && v < h * .74;
    const alpha = ((mitte ? .13 : .38) * seite.verfall * (.35 + zufall() * .65)).toFixed(3);
    ctx.fillStyle = i % 4 === 0 ? `rgba(218,207,172,${alpha})` : `rgba(65,58,37,${alpha})`;
    ctx.fillRect(u, v, .6 + zufall() * 6, .5 + zufall() * (mitte ? 4 : 18));
  }
  if (weltalterung) {
    ctx.fillStyle = `rgba(156,145,111,${.35 * seite.verfall})`;
    ctx.fillRect(0, 0, b, h);
    for (let i = 0; i < 22; i++) {
      const u = zufall() * b, v = i % 2 ? zufall() * 15 : h - zufall() * 21;
      const laenge = (3 + zufall() * 22) * seite.verfall;
      ctx.fillStyle = i % 3 ? '#6d533a' : '#9d977d';
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.lineTo(u + laenge, v + zufall() * 4);
      ctx.lineTo(u + .4 * laenge, v + (i % 2 ? 1 : -1) * laenge * .35);
      ctx.fill();
    }
  }
  ctx.restore();
}

function schildbogen(vorlagen: readonly (readonly Schildseite[])[], weltalterung: boolean) {
  const c = document.createElement('canvas');
  // Eine Kachel pro eindeutiger Vorlage. Randpixel schützen die Vorlage
  // beim Minifizieren vor Farben aus den benachbarten Kacheln.
  const spalten = Math.min(SPALTEN, vorlagen.length);
  c.width = spalten * (BILD_B + RAND * 2);
  c.height = Math.ceil(vorlagen.length / spalten) * (BILD_H + RAND * 2);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Straßenschilder benötigen einen Canvas-2D-Kontext.');
  const flaechen = vorlagen.flatMap((seiten, i) => {
    const x = (i % spalten) * (BILD_B + RAND * 2) + RAND;
    const y = Math.floor(i / spalten) * (BILD_H + RAND * 2) + RAND;
    zeichneSchild(ctx, seiten[0], x, y, weltalterung);
    const breitMitRand = BILD_B + RAND * 2;
    ctx.drawImage(c, x, y, 1, BILD_H, x - RAND, y, RAND, BILD_H);
    ctx.drawImage(c, x + BILD_B - 1, y, 1, BILD_H, x + BILD_B, y, RAND, BILD_H);
    ctx.drawImage(c, x - RAND, y, breitMitRand, 1, x - RAND, y - RAND, breitMitRand, RAND);
    ctx.drawImage(c, x - RAND, y + BILD_H - 1, breitMitRand, 1,
      x - RAND, y + BILD_H, breitMitRand, RAND);
    return seiten.map(seite => {
      const { breite, hoehe, mitte, tiefe } = SCHILDER[seite.art];
      const geo = seite.art === 'tempo' ? new THREE.CircleGeometry(breite * .5, 32)
        : new THREE.PlaneGeometry(breite, hoehe, seite.verbogen ? 6 : 1, seite.verbogen ? 3 : 1);
      const uv = geo.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) {
        uv.setXY(j, (x + uv.getX(j) * BILD_B) / c.width, 1 - (y + (1 - uv.getY(j)) * BILD_H) / c.height);
      }
      if (seite.rueck) geo.rotateY(Math.PI);
      if (seite.verbogen) verformeSchild(geo, breite, hoehe);
      geo.translate(0, mitte, RAHMEN_Z + (seite.rueck ? -1 : 1) * (tiefe * .5 + .001));
      return geo.applyMatrix4(seite.matrix);
    });
  });
  const geo = mergeGeometries(flaechen);
  flaechen.forEach(flaeche => flaeche.dispose());
  if (!geo) throw new Error('Schildflächen konnten nicht zusammengeführt werden.');
  const atlas = new THREE.CanvasTexture(c);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map: atlas, roughness: .84, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  return { netz: new THREE.Mesh(geo, material), atlas };
}

export function baueStrassenmobiliar(
  eintraege: readonly Strassenmobiliar[],
  bodenHoehe: (x: number, z: number) => number,
  weltalterung = false,
  kollaps = false,
): { gruppe: THREE.Group; freigeben: () => void } {
  const gruppe = new THREE.Group();
  gruppe.name = 'Straßenmobiliar';
  const detail = weltalterung || eintraege.some(e => e.geschichte);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .10 });
  const detailMaterial = detail ? verwittertesMobiliar(weltalterung, kollaps) : null;
  const fahrzeuge: (() => void)[] = [];
  type Koerperinstanz = { matrix: THREE.Matrix4; verfall: number; versatz: number };
  const koerperNachArt = new Map<string, { art: Koerperart; verbogen: boolean; instanzen: Koerperinstanz[] }>();
  const seitenNachVorlage = new Map<string, Schildseite[]>();
  const meldeSchildseite = (seite: Schildseite) => {
    const schluessel = JSON.stringify([seite.art, seite.text, seite.rueck, seite.verfall, seite.kollaps]);
    const stapel = seitenNachVorlage.get(schluessel) ?? [];
    stapel.push(seite);
    seitenNachVorlage.set(schluessel, stapel);
  };
  const haltung = new THREE.Object3D();
  let abgerissen = 0, erloschen = 0, gefallen = 0;
  for (const e of eintraege) {
    if (![e.x, e.z, e.richtung].every(Number.isFinite)) continue;
    const y = bodenHoehe(e.x, e.z);
    if (!Number.isFinite(y)) continue;
    const alter = e.verfall !== undefined && Number.isFinite(e.verfall) ? THREE.MathUtils.clamp(e.verfall, 0, 1) : .65;
    const aufgegeben = weltalterung && kollaps && e.gepflegt !== true;
    const verfall = weltalterung && kollaps && e.gepflegt ? Math.min(alter, .42) : alter;
    if (e.art === 'kleinwagen') {
      fahrzeuge.push(ladeKleinwagen({ ...e, verfall }, bodenHoehe, gruppe));
      continue;
    }
    const taumeln = Math.sin(e.x * 18.419 + e.z * 3.716) * verfall;
    const formSaat = .5 + .5 * Math.sin(e.x * .273 + e.z * .177);
    const falllage = aufgegeben && e.art === 'laterne' && formSaat < .35 && verfall > .65 ? e.falllage : undefined;
    const armbruch = aufgegeben && e.art === 'laterne' && formSaat < .73;
    const schild = e.art === 'strassenname' || e.art === 'ortstafel' || e.art === 'tempo';
    const stumpf = aufgegeben && schild && verfall > .69 && formSaat < .22;
    const verbogen = aufgegeben && schild && e.art !== 'tempo' && !stumpf && formSaat < .79;
    haltung.position.set(e.x, y - (e.art === 'reifen' ? .02 : 0), e.z);
    const kippen = weltalterung && verfall > .69 ? (e.art === 'laterne' ? 3.1 : 5.2) : 1;
    haltung.rotation.set(.016 * taumeln * kippen, Math.PI - THREE.MathUtils.degToRad(e.richtung), -.042 * taumeln * kippen, 'YXZ');
    if (falllage) haltung.rotation.set(-falllage.neigung, Math.PI - THREE.MathUtils.degToRad(falllage.richtung), 0, 'YXZ');
    else if (verbogen) haltung.rotation.z += .28 * taumeln;
    haltung.updateMatrix();
    const matrix = haltung.matrix.clone();
    let art: Koerperart = e.art;
    if (falllage) { art = 'laterne-gefallen'; gefallen++; }
    else if (armbruch) { art = verfall > .92 && taumeln < 0 ? 'mastrest' : 'laterne-armbruch'; erloschen++; }
    else if (e.art === 'laterne' && weltalterung && (aufgegeben || verfall > .81)) {
      art = verfall > .94 && taumeln < 0 ? 'mastrest' : 'laterne-offen';
    } else if (stumpf) { art = 'schildstumpf'; abgerissen++; }
    const schluessel = verbogen ? art + '-verbogen' : art;
    let stapel = koerperNachArt.get(schluessel);
    if (!stapel) { stapel = { art, verbogen, instanzen: [] }; koerperNachArt.set(schluessel, stapel); }
    stapel.instanzen.push({ matrix, verfall, versatz: taumeln * 1.37 });
    if (!schild || stumpf) continue;
    const seite = { art: e.art, matrix, verfall, kollaps: aufgegeben, verbogen };
    meldeSchildseite({ ...seite, text: e.art === 'tempo' ? String(e.tempo) : e.text, rueck: false });
    if (e.art !== 'tempo' && e.ruecktext) meldeSchildseite({ ...seite, text: e.ruecktext, rueck: true });
  }

  const koerperNetze: THREE.InstancedMesh[] = [];
  for (const [schluessel, { art, verbogen, instanzen }] of koerperNachArt) {
    const geometrie = koerperKopie(art, detail, weltalterung, verbogen);
    if (weltalterung) geometrie.setAttribute('alterung', new THREE.InstancedBufferAttribute(
      new Float32Array(instanzen.flatMap(({ verfall, versatz }) => [verfall, versatz])), 2));
    const netz = new THREE.InstancedMesh(geometrie, detailMaterial ?? material, instanzen.length);
    instanzen.forEach(({ matrix }, i) => netz.setMatrixAt(i, matrix));
    netz.instanceMatrix.needsUpdate = true;
    netz.castShadow = netz.receiveShadow = true;
    netz.name = `Straßenmobiliar ${schluessel}`;
    gruppe.add(netz);
    koerperNetze.push(netz);
  }
  gruppe.userData.strassenmobiliar = koerperNetze.reduce((summe, netz) => summe + netz.count, fahrzeuge.length);
  if (kollaps) gruppe.userData.strassenrelikte = { abgerissen, erloschen, gefallen };
  const boegen: ReturnType<typeof schildbogen>[] = [];
  const vorlagen = Array.from(seitenNachVorlage.values());
  if (typeof document !== 'undefined') for (let i = 0; i < vorlagen.length; i += SPALTEN * ZEILEN) {
    const bogen = schildbogen(vorlagen.slice(i, i + SPALTEN * ZEILEN), weltalterung);
    bogen.netz.receiveShadow = true;
    bogen.netz.name = 'Schildflächen';
    gruppe.add(bogen.netz);
    boegen.push(bogen);
  }
  return {
    gruppe,
    freigeben: () => {
      fahrzeuge.forEach(freigabe => freigabe());
      for (const netz of koerperNetze) {
        netz.geometry.dispose();
        netz.dispose();
      }
      for (const { netz, atlas } of boegen) {
        netz.geometry.dispose();
        netz.material.dispose();
        atlas.dispose();
      }
      material.dispose();
      detailMaterial?.dispose();
    },
  };
}
