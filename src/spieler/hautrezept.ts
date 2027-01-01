/**
 * D1819 · Gemeinsames Hautrezept der feinen Köpfe, hinter `?haut=1`: Durchblutung, Poren und Hautfett nach Lage im Gesicht.
 * Vorlagen g150-wirt-ganz-01 und -vorn-01: Nase, Wangen, Ohren und Kinn sind durchblutet und röter, um den Mund und auf der Stirn ist die Haut
 * blasser, Glanzlichter stehen weiss auf Stirn und Nase. Der Bestand hatte überall denselben Ton. Alle feinen Köpfe stammen aus einem Grundkopf
 * (Augen 64 mm auseinander, Nasenspitze 34 bis 44 mm darunter), deshalb genügt eine Lage in Metern ab der Augenmitte. An acht Köpfen nachgemessen.
 */
import * as THREE from 'three';

export const hautGewaehlt = (suche: string): boolean => new URLSearchParams(suche).get('haut') === '1';
export const HAUTREZEPT_AN = typeof location !== 'undefined' && hautGewaehlt(location.search);

/** 0 lässt die Haut, wie sie ist. */
export interface Hautart { /** Röte an Nase, Wangen, Ohren und Kinn. */ blut: number; /** Hautfett auf Stirn und Nase. */ fett: number; /** Poren und ungleichmässige Färbung. */ poren: number }
const SONST: Hautart = { blut: .45, fett: .6, poren: .7 };
/** Alter und Leben der Figur, nach den Zielbildern gesetzt. Die Magd bleibt frisch und ruhig (D385). */
const ART: Readonly<Record<string, Hautart>> = {
  'm-wirt': { blut: 1, fett: 1, poren: 1 }, 'm-foerster': { blut: .8, fett: .6, poren: 1 }, 'w-alte': { blut: .55, fett: .25, poren: .9 },
  'w-magd': { blut: .35, fett: .4, poren: .4 }, 'm-bursche': { blut: .5, fett: .7, poren: .5 }, 'w-schmiedin': { blut: .6, fett: .9, poren: .7 },
};
export const hautart = (figur: string): Hautart => ART[figur] ?? SONST;

/** Ort und Mass der Augen im Raum der Ecken: Mitte der Augäpfel (Eckfarbe 0,5) und Meter je Einheit. Gepackte Netze zählen nicht in Metern. */
export function augenmitte(m: THREE.SkinnedMesh): THREE.Vector4 | null {
  const p = m.geometry.getAttribute('position'), c = m.geometry.getAttribute('color'); if (!c || c.itemSize < 4) return null;
  const mass = m.skeleton.boneInverses[0]!.getMaxScaleOnAxis() * m.bindMatrix.getMaxScaleOnAxis(), kasten = new THREE.Box3(), q = new THREE.Vector3(); let hoch = -Infinity;
  const auge = (i: number) => { const a = c.getW(i); return a > .25 && a < .75; };
  for (let i = 0; i < p.count; i++) if (auge(i)) hoch = Math.max(hoch, p.getY(i));
  // Zähne und Mundhöhle tragen dieselbe Kennung, liegen aber 5 cm tiefer.
  for (let i = 0; i < p.count; i++) if (auge(i) && p.getY(i) > hoch - .03 / mass) kasten.expandByPoint(q.fromBufferAttribute(p, i));
  if (kasten.isEmpty()) return null; kasten.getCenter(q); q.z = kasten.min.z;
  return new THREE.Vector4(q.x, q.y, q.z, mass);
}

export const HAUT_ECKE_KOPF = 'uniform vec4 hautMitte;\nvarying vec3 vHautOrt;';
export const HAUT_ECKE = 'vHautOrt = (position - hautMitte.xyz) * hautMitte.w;';
/** `hautOrt`: x zur Seite, y nach oben, z nach hinten, in m ab der Mitte der vorderen Augenfläche. Nasenspitze (0; -.039; -.039). */
export const HAUT_BILD_KOPF = `uniform vec3 hautArt;
varying vec3 vHautOrt;
float hautFett, hautPore;
float hautWuerfel(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hautWolke(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hautWuerfel(i), hautWuerfel(i + vec3(1., 0., 0.)), f.x), mix(hautWuerfel(i + vec3(0., 1., 0.)), hautWuerfel(i + vec3(1., 1., 0.)), f.x), f.y),
    mix(mix(hautWuerfel(i + vec3(0., 0., 1.)), hautWuerfel(i + vec3(1., 0., 1.)), f.x), mix(hautWuerfel(i + vec3(0., 1., 1.)), hautWuerfel(i + 1.), f.x), f.y), f.z);
}
float hautFleck(vec3 ort, vec3 mitte, vec3 weite) { vec3 d = (vec3(abs(ort.x), ort.yz) - mitte) / weite; return exp(-dot(d, d)); }`;
/** Nach dem Hautton: Farbe. Blut nimmt Grün und Blau weg, Rot kaum. Körnung unter einem Bildpunkt blendet aus, sonst flimmert sie. */
export const HAUT_BILD_FARBE = `
      float hautKorn = length(fwidth(vHautOrt));
      if (vColor.a > .75) {
        vec3 ho = vHautOrt; float korn = hautKorn, kopf = 1. - smoothstep(.09, .12, -ho.y);
        float nase = max(hautFleck(ho, vec3(0., -.036, -.036), vec3(.019, .015, .022)), .55 * hautFleck(ho, vec3(0., -.016, -.029), vec3(.012, .02, .02)));
        float wange = hautFleck(ho, vec3(.041, -.036, -.003), vec3(.019, .017, .03));
        float ohr = smoothstep(.070, .079, abs(ho.x)) * smoothstep(.030, .044, ho.z) * (1. - smoothstep(.02, .03, abs(ho.y + .02)));
        float kinn = hautFleck(ho, vec3(0., -.105, -.017), vec3(.018, .013, .03)), stirn = hautFleck(ho, vec3(0., .058, -.004), vec3(.05, .022, .04));
        float blass = hautFleck(ho, vec3(.024, -.070, -.014), vec3(.016, .016, .03)) + .6 * hautFleck(ho, vec3(.032, -.017, -.001), vec3(.014, .006, .02));
        // Durchblutung ist nie gleichmässig: grosse Flecken von 9 mm, darin Äderchen und Punkte von 2,5 mm.
        float gross = hautWolke(ho * 110.), klein = mix(.5, hautWolke(ho * 420.), 1. - smoothstep(.0008, .0022, korn));
        float blut = hautArt.x * kopf * (max(max(nase, .95 * wange), max(.7 * ohr, .5 * kinn)) * (.45 + .75 * gross + .5 * (klein - .5)) + .4 * stirn * (.5 + gross) - .22 * blass);
        diffuseColor.rgb *= pow(vec3(.96, .60, .62), vec3(max(blut, 0.))) * mix(vec3(1.), vec3(1.0, 1.07, 1.04), clamp(-4. * blut, 0., 1.));
        // Hände: Das Bild trägt an den Knöcheln bis 5,9-mal so viel Rot wie Grün, das Gesicht 4,2-mal. Im warmen Licht der Stube sahen sie entzündet aus.
        float hand = max(smoothstep(.3, .4, abs(ho.x)), smoothstep(.35, .45, -ho.y)), rot = zeichnung.r / max(zeichnung.g, .001);
        diffuseColor.gb *= mix(1., rot / (min(rot, 3.9) + .35 * max(rot - 3.9, 0.)), hand);
        hautPore = hautArt.z * kopf * (1. - smoothstep(.0003, .0009, korn));
        diffuseColor.rgb *= 1. + hautArt.z * .10 * (klein - .5) + .10 * hautArt.z * (gross - .5);
        hautFett = hautArt.y * kopf * clamp(.75 * stirn + nase + .35 * wange + .3 * kinn, 0., 1.) * (.6 + .8 * klein);
      } else { hautFett = 0.; hautPore = 0.; }`;
/** Nach den Normalenkarten: Poren von 0,9 mm als Höhe, über Bildableitungen gekippt wie eine Reliefkarte. Nur aus der Nähe sichtbar. */
export const HAUT_BILD_RELIEF = `
      { // Ohne Verzweigung: Bildableitungen sind darin nicht festgelegt.
        float tief = hautWolke(vHautOrt * 1100.); tief = -.00016 * hautPore * (1. - smoothstep(.12, .5, tief));
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float flaeche = dot(sx, r1);
        vec3 zug = sign(flaeche) * (dFdx(tief) * r1 + dFdy(tief) * r2);
        normal = normalize(abs(flaeche) * normal - zug);
      }`;
/** Je Lichtquelle: dünner Fettfilm über der Haut, schmaler und in der Farbe des Lichts. Er liegt auf der Haut und folgt deshalb der glatten Fläche mit. */
export const HAUT_LICHT = `
          if (hautFett > .01) {
            vec3 fn = normalize(n + hautglatt), hb = normalize(licht.direction + blick);
            float a = .16, l = clamp(dot(fn, licht.direction), 0., 1.), v = clamp(dot(fn, blick), 0., 1.);
            aus.directSpecular += licht.color * l * hautFett * F_Schlick(vec3(.035), 1., clamp(dot(blick, hb), 0., 1.)) * V_GGX_SmithCorrelated(a, l, v) * D_GGX(a, clamp(dot(fn, hb), 0., 1.));
          }`;
