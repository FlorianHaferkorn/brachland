/** Netze der Bergwiese (D1461): Rispengras, umgelegtes Altgras und fünf Wiesenblumen in natürlichem Maß. `quer` trägt Richtung und halbe Breite des Halms, damit er als Band zum Blick steht und fern einen Bildpunkt breit bleibt. */
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_GLSL, mitWindfeld } from './windfeld.js';
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import { WINDRICHTUNG, type Wiesenart } from './bergwiese.js';
import { mal, ton, type P3, type Ton } from './netzbau.js';
import { mulberry } from './wandschaden.js';
import type { Narbenart } from './dorfwiese.js';
import daten from '../../content/dorfheute.json';

const mische = (a: Ton, b: Ton, f: number): Ton => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const FUSS = ton('#2b3216'), GRUEN = ton('#6f8036'), HELL = ton('#96a34f'), STROH = ton('#b7a266'), RISPE = ton('#c2ab76');

/** Die Pflanze lehnt nach +x; die Lage dreht sie in den Wind. `leicht` spart Halme und Blütenblätter für die Ferne. */
export function wiesennetz(art: Wiesenart | Narbenart, saat: number, leicht: boolean): THREE.BufferGeometry {
  const wurf = mulberry(saat), ort: number[] = [], normale: number[] = [], farbe: number[] = [], quer: number[] = [], index: number[] = [];
  /** `r` ist die Richtung des Halms, `b` seine halbe Breite mit Seite; der Vertexshader legt das Band quer zum Blick. Flächen haben Breite null. */
  const punkt = (p: P3, n: P3, f: Ton, r: P3 = [0, 1, 0], b = 0) => { ort.push(...p); normale.push(...n); farbe.push(...f); quer.push(...r, b); return ort.length / 3 - 1; };
  /** Halm der Länge `lang`: Neigung `spreiz` nach außen am Fuß, `wehen` biegt ihn zur Spitze hin mit dem Wind. Gibt Spitze und Richtung dort zurück. */
  const halm = (lang: number, breit: number, spreiz: number, wehen: number, fuss: number, unten: Ton, oben: Ton, teile = leicht ? 2 : 4, spitz = .85): { p: P3; r: P3 } => {
    const a = wurf() * 6.283, X = Math.cos(a), Z = Math.sin(a), f0 = fuss * Math.sqrt(wurf());
    const lx = X * spreiz + wehen, lz = Z * spreiz, l = Math.hypot(lx, lz) || 1, b0 = ort.length / 3;
    let p: P3 = [X * f0, 0, Z * f0], r: P3 = [0, 1, 0];
    for (let k = 0; k <= teile; k++) {
      const t = k / teile, w = Math.min(1.95, spreiz * .55 + (spreiz * .5 + wehen * 1.7) * t * t), s = Math.sin(w);
      r = [lx / l * s, Math.cos(w), lz / l * s];
      if (k) p = [p[0] + r[0] * lang / teile, p[1] + r[1] * lang / teile, p[2] + r[2] * lang / teile];
      const f = mische(unten, oben, Math.min(1, t * 1.25)), b = breit * (1 - spitz * t) / 2, n: P3 = [X * .35 + .1, .9, Z * .35];
      punkt(p, n, f, r, -b); punkt(p, n, f, r, b);
      if (k) { const o = b0 + 2 * k; index.push(o - 2, o - 1, o, o, o - 1, o + 1); }
    }
    return { p, r };
  };
  /** Blütenblatt oder Ährchen: Raute von `p` in Richtung `r`, `b` quer dazu. */
  const raute = (p: P3, r: P3, b: P3, lang: number, breit: number, innen: Ton, aussen: Ton, n: P3 = [0, 1, 0]) => {
    const m = lang * .55, i = punkt(p, n, innen); punkt([p[0] + r[0] * m + b[0] * breit, p[1] + r[1] * m + b[1] * breit, p[2] + r[2] * m + b[2] * breit], n, aussen);
    punkt([p[0] + r[0] * m - b[0] * breit, p[1] + r[1] * m - b[1] * breit, p[2] + r[2] * m - b[2] * breit], n, aussen); punkt([p[0] + r[0] * lang, p[1] + r[1] * lang, p[2] + r[2] * lang], n, aussen); index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  };
  /** Kranz aus Blättern um eine Mitte. */
  const kranz = (p: P3, zahl: number, lang: number, breit: number, hebt: number, innen: Ton, aussen: Ton) => { const o = wurf() * 6; for (let i = 0; i < zahl; i++) { const a = o + i * 6.283 / zahl, c = Math.cos(a), s = Math.sin(a), h = hebt + (wurf() - .5) * .25; raute(p, [c, h, s], [-s, 0, c], lang, breit, innen, aussen, [c * .3, .9, s * .3]); } };
  const laub = (zahl: number, hoch: number, breit: number, spreiz: number, fuss = .05) => { for (let i = 0; i < (leicht ? Math.ceil(zahl * .5) : zahl); i++) halm(hoch * (.6 + .4 * wurf()), breit * (leicht ? 1.6 : 1), spreiz * (.4 + .6 * wurf()), .15 + .2 * wurf(), fuss, FUSS, mische(GRUEN, HELL, wurf()), leicht ? 1 : 3); };
  if (art === 'kies' || art === 'falllaub') {
    // Der Rand steckt im Boden. Die Unterseite berührt ihn im Zentrum.
    const stein = art === 'kies', farbe = ton(stein ? '#928571' : '#966e3e');
    const h = stein ? .019 : .009, l = stein ? .027 : .042;
    const mitte = punkt([0,h,0],[0,1,0],farbe);
    const sohle = punkt([0,0,0],[0,-1,0],mal(farbe,.42));
    for (let i=0;i<7;i++) {
      const a=i*2*Math.PI/7, c=Math.cos(a), s=Math.sin(a);
      punkt([l*c,.001+wurf()*.002,l*s*(stein?.76:.44)],[c*.6,.8,s*.6],mal(farbe,.48+.4*wurf()));
      const aussen=sohle+1+i, weiter=sohle+1+(i+1)%7;
      index.push(mitte,weiter,aussen,sohle,aussen,weiter);
    }
  } else if (art === 'kurzgras' || art === 'hochgras' || art === 'wegerich' ||
             art === 'loewenzahn' || art === 'erdbeere' || art === 'kleeblatt') {
    const wurzel: P3 = [0,0,0];
    // Abgeknickte, noch am Stock haftende Blätter unter dem Neuaustrieb.
    for (let i=0;i<4;i++) {
      const a=i*2.4+wurf(), c=Math.cos(a), s=Math.sin(a);
      raute(wurzel,[c,.08+wurf()*.13,s],[-s,0,c],.09+.11*wurf(),.004,
        ton('#493929'),ton(i%2?'#867143':'#76613e'));
    }
    if (art === 'kurzgras' || art === 'hochgras') {
      const [kurz,lang] = daten.muster.wiese.kurzhalmM;
      const palette = ['#78843f','#697337','#889149','#b19961'].map(hex=>ton(hex));
      for (let i=0;i<7;i++) {
        const laenge = art==='hochgras' ? .14+.15*wurf() : kurz/.83+(lang-kurz/.83)*(i+wurf())/7;
        // Jedes Band beginnt im selben Wurzelhals. Seine Bogenlänge in
        // Ruhe ist unabhängig von der Neigung. Hohe Horste stehen steiler.
        halm(laenge,.003+wurf()*.003,art==='hochgras'?.33+.48*wurf():.38+.96*wurf(),
          .08+.18*wurf(),0,FUSS,palette[i%4],2);
      }
    } else {
      const dreiteilig = art==='erdbeere'||art==='kleeblatt', breit = art==='wegerich';
      for(let i=0;i<(dreiteilig?3:6);i++) {
        const a=i*2.4+.22*wurf(), c=Math.cos(a), s=Math.sin(a);
        const gruen=mische(ton('#485c27'),ton('#859348'),wurf());
        if (dreiteilig) {
          const l=art==='erdbeere'?.049:.025;
          const ende:P3=[c*.055,.048+.046*wurf(),s*.055];
          raute(wurzel,ende,[-s,0,c],1,.002,FUSS,gruen);
          for (const winkel of [a-1.6,a,a+1.6]) {
            const u=Math.cos(winkel),v=Math.sin(winkel);
            raute(ende,[u,.17,v],[-v,.12,u],l,l*.43,mal(gruen,.72),gruen);
          }
        } else {
          const l=.074+.073*wurf(), h=.26+.55*wurf();
          raute(wurzel,[c,h,s],[-s,.13,c],l,breit?.024:.014,FUSS,gruen);
          if (!breit) for (const seite of [-1,1]) {
            const p:P3=[c*l*.58,h*l*.58,s*l*.58];
            raute(p,[-c*.53-s*seite,.06,-s*.53+c*seite],[-c,0,-s],.023,.008,gruen,mal(gruen,.74));
          }
        }
      }
    }
  } else if (art === 'rispe') {
    laub(leicht ? 10 : 14, .40, .007, .7, .08);
    for (let i = 0; i < (leicht ? 5 : 8); i++) {
      const alt = wurf(), { p, r } = halm(.62 + .42 * wurf(), leicht ? .005 : .0032, .10 + .26 * wurf(), .22 + .30 * wurf(), .07, mische(FUSS, GRUEN, .4), mische(HELL, STROH, .35 + .65 * alt), leicht ? 3 : 6, .5), t = mische(RISPE, HELL, .3 * wurf());
      // Rispe: Die Ährchen setzen den Bogen des Halms fort und hängen zur Spitze hin nach unten.
      const lang = .11 + .07 * wurf(), n = leicht ? 4 : 13; let q = p, d = r;
      for (let k = 0; k < n; k++) {
        const u = k / n, a = k * 2.4, w = .42 * (1 - u) + .12;
        raute(q, [d[0] + Math.cos(a) * w, d[1] + Math.sin(a) * w * .6, d[2] + Math.sin(a) * w], [-Math.sin(a), .4, Math.cos(a)], leicht ? .052 : .032, leicht ? .0105 : .0062, mal(t, .72), t);
        q = [q[0] + d[0] * lang / n, q[1] + d[1] * lang / n, q[2] + d[2] * lang / n]; d = [d[0], d[1] - .9 / n, d[2]]; const m = Math.hypot(...d); d = [d[0] / m, d[1] / m, d[2] / m];
      }
    }
  } else if (art === 'altgras') {
    // Altgras: Der Schopf steigt auf und fließt in Windrichtung über, die Spitzen hängen.
    for (let i = 0; i < (leicht ? 30 : 80); i++) { const w = wurf(); halm(.42 + .40 * wurf(), leicht ? .008 : .0050, .15 + .60 * wurf(), .34 + .40 * wurf(), .10, mische(FUSS, GRUEN, .35), mische(HELL, STROH, .15 + .85 * w * w), leicht ? 3 : 6); }
  } else if (art === 'wildeMoehre') {
    // D1635. Grundrosette aus gefiederten Blättern, darüber die
    // Doppeldolde. Jeder Seitenstrahl beginnt an der Spitze des Stängels.
    const wurzel: P3 = [0, 0, 0], elfenbein = ton('#e1decb');
    for (let i = 0; i < (leicht ? 4 : 7); i++) {
      const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), h = .46 + .55 * wurf();
      const l = .17 + .11 * wurf(), laub = mische(GRUEN, HELL, wurf());
      raute(wurzel, [c, h, s], [-s, 0, c], l, leicht ? .035 : .006, FUSS, laub);
      if (!leicht) for (const t of [.38, .56, .74]) for (const seite of [-1, 1]) {
        const q: P3 = [c * t * l, h * t * l, s * t * l];
        raute(q, [c - s * seite, h * .38, s + c * seite], [-s, .12, c], .052 - .025 * t, .013, GRUEN, laub);
      }
    }
    const { p } = halm(.57, .005, .17, .08, 0, FUSS, GRUEN, leicht ? 2 : 4, .45);
    const n = leicht ? 7 : 16, anfang = ort.length;
    for (let i = 0; i < n; i++) {
      const a = 2.4 * i, c = Math.cos(a), s = Math.sin(a), f = Math.sqrt((i + .5) / n);
      const r: P3 = [.06 * f * c, .066 - .022 * f * f, .06 * f * s];
      raute(p, r, [-s, 0, c], 1, .0016, GRUEN, HELL);
      const q: P3 = [p[0] + r[0], p[1] + r[1], p[2] + r[2]];
      kranz(q, leicht ? 3 : 5, leicht ? .027 : .017, leicht ? .014 : .009, .35, mal(elfenbein, .75), elfenbein);
    }
    // Der äußere Blütenkranz zählt zum Durchmesser. In beiden Stufen
    // den gesamten Kopf mitsamt Strahlen um den Ansatz verkleinern.
    let d2 = 0;
    for (let i=anfang;i<ort.length;i+=3) for (let j=anfang;j<i;j+=3)
      d2=Math.max(d2,(ort[i]-ort[j])**2+(ort[i+2]-ort[j+2])**2);
    const faktor=.08/Math.sqrt(d2);
    for (let i=anfang;i<ort.length;i+=3) for (const k of [0,2]) ort[i+k]=p[k]+(ort[i+k]-p[k])*faktor;
  } else if (art === 'schafgarbe') {
    laub(12, .20, .010, .8);
    for (let i = 0; i < 4; i++) { const { p } = halm(.52 + .24 * wurf(), .0045, .22 * wurf(), .06, .05, FUSS, GRUEN, leicht ? 2 : 3, .2), r = .036 + .018 * wurf(), weiss = ton('#d9d5c4'); for (let k = 0; k < (leicht ? 5 : 15); k++) { const a = k * 2.4, q = r * Math.sqrt((k + .5) / (leicht ? 5 : 15)); kranz([p[0] + Math.cos(a) * q, p[1] + .010 - q * q * 5, p[2] + Math.sin(a) * q], leicht ? 2 : 3, leicht ? .020 : .009, leicht ? .011 : .0045, .1, mal(weiss, .8), weiss); } }
  } else if (art === 'salbei') {
    laub(9, .15, .022, .9);
    for (let i = 0; i < 5; i++) { const { p } = halm(.50 + .20 * wurf(), .004, .20 * wurf(), .05, .06, FUSS, mische(GRUEN, ton('#6d5c86'), .5), 2, .2), lila = mische(ton('#6a58b0'), ton('#8d76c8'), wurf()), n = leicht ? 6 : 16; for (let k = 0; k < n; k++) { const u = k / n, a = k * 2.4; raute([p[0], p[1] - .17 + .19 * u, p[2]], [Math.cos(a), .35, Math.sin(a)], [-Math.sin(a) * .5, .8, Math.cos(a) * .5], (leicht ? .026 : .019) * (1.1 - .6 * u), (leicht ? .012 : .005), mal(lila, .7), lila, [Math.cos(a) * .6, .7, Math.sin(a) * .6]); } }
  } else if (art === 'klee') {
    laub(12, .13, .020, .9, .10);
    for (let i = 0; i < 6; i++) { const { p } = halm(.26 + .14 * wurf(), .0035, .35 * wurf(), .05, .10, FUSS, GRUEN, 2, .2), rosa = mische(ton('#a85c86'), ton('#c48aa8'), wurf()); for (const [h, l] of [[-.1, .012], [.5, .013], [1.4, .013]] as const) kranz(p, leicht ? 3 : 7, l, leicht ? .006 : .003, h, mal(rosa, .75), rosa); }
  } else if (art === 'margerite') {
    laub(8, .18, .009, .8);
    for (let i = 0; i < 5; i++) { const { p } = halm(.44 + .22 * wurf(), .0036, .24 * wurf(), .07, .06, FUSS, GRUEN, 2, .2), weiss = ton('#e2e0d6'); kranz(p, leicht ? 5 : 13, .021, leicht ? .009 : .0036, .12, mal(weiss, .85), weiss); kranz([p[0], p[1] + .003, p[2]], leicht ? 3 : 5, .0075, .004, .25, ton('#c08a1e'), ton('#d9a62c')); }
  } else {
    laub(9, .16, .012, .8);
    for (let i = 0; i < 7; i++) { const { p } = halm(.42 + .26 * wurf(), .0030, .34 * wurf(), .06, .06, FUSS, GRUEN, 2, .2), gelb = ton('#d8b21f'); kranz(p, leicht ? 3 : 5, .0125, .0065, .45, mal(gelb, .8), gelb); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normale, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  g.setAttribute('quer', new THREE.Float32BufferAttribute(quer, 4)); g.setIndex(index); return g;
}

/** Wind als dieselbe Welle wie im Halmteppich; Halme bleiben in der Ferne einen Bildpunkt breit und lassen Gegenlicht durch. */
export function wiesenmaterial(zeit: { value: number }, fluss = false, narbe = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    mitWindfeld(s);
    s.uniforms.uZeit = zeit;
    const auslauf = narbe ? '\nvarying float vFreieSpitze;' : fluss ? '\nattribute float auslauf;' : '';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 quer;\nuniform float uZeit;' + auslauf).replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 fuss = instanceMatrix[3].xyz; float mass2 = dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
  ${PHYSIK_AKTIV ? `vec3 weht = vec3(${WIND_GLSL}.x, 0., ${WIND_GLSL}.y) * .22 * windlast(fuss.xz) * position.y * position.y * 1.6;` : `float boe = .5 + .5 * sin(dot(fuss.xz, vec2(${WINDRICHTUNG[0]}, ${WINDRICHTUNG[1]}) * .34) - uZeit * 1.4);
  vec3 weht = vec3(${WINDRICHTUNG[0]}, 0., ${WINDRICHTUNG[1]}) * (.02 + .20 * boe) * position.y * position.y * 1.6 + vec3(0., 0., .006) * sin(uZeit * 5. + fuss.x * 3.) * position.y;`}
  ${narbe ? 'vFreieSpitze = smoothstep(.024, .065, position.y); weht *= vFreieSpitze;' : ''}
  transformed += vec3(dot(weht, instanceMatrix[0].xyz), 0., dot(weht, instanceMatrix[2].xyz)) / mass2;
  if (quer.w != 0.) {
    vec3 blick = cameraPosition - (instanceMatrix * vec4(transformed, 1.)).xyz;
    vec3 seite = normalize(cross(mat3(instanceMatrix) * quer.xyz, blick) + vec3(1e-5));
    float halb = sign(quer.w) * max(abs(quer.w) * sqrt(mass2), .00062 * length(blick));
    transformed += (seite * mat3(instanceMatrix)) * halb / mass2;
  }
${narbe ? '  transformed *= 1. - smoothstep(9., 16., distance(fuss.xz, cameraPosition.xz));\n' :
      fluss ? '  transformed *= auslauf;\n' : ''}#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);').replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
  reflectedLight.directSpecular *= .2; reflectedLight.indirectSpecular *= .3;
  #if NUM_DIR_LIGHTS > 0
    float gegen = max(0., dot(-normalize(vViewPosition), directionalLights[0].direction));
    reflectedLight.directDiffuse *= 1. + .8 * gegen * gegen${narbe ? ' * vFreieSpitze' : ''};
  #endif`);
    if (narbe) s.fragmentShader = 'varying float vFreieSpitze;\n' + s.fragmentShader;
  };
  m.customProgramCacheKey = () => narbe ? 'hofnarbe-1635' : fluss ? 'bergwiese-1536' : 'bergwiese-1461';
  mitKameralaub(m);
  return m;
}

