/** D1705–D1708, zweite Runde. Nur im bestehenden Wasserband. */
import * as THREE from 'three';
import { BACHWERTE, bachabfluss, beckenwellen, schaumfeld } from '../engine/bachfein.js';
import { mulberry } from './wandschaden.js';

const { fein, beckenbreite, schaumSekunden } = BACHWERTE;
const zahl = (n: number) => n.toFixed(7);
let karte: THREE.DataTexture | undefined;

/** Eine gemeinsame, lineare Datenkarte für alle Kacheln. Die kleinsten
 * Blasenfelder gehen unterhalb der Pixelgröße in die mittlere Dichte ein. */
export function bindeBachschaum(shader: THREE.WebGLProgramParametersWithUniforms) {
  if (!karte) {
    const { daten, breite, hoehe } = schaumfeld(mulberry(BACHWERTE.saat+4));
    karte = new THREE.DataTexture(daten, breite, hoehe);
    karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
    karte.generateMipmaps = true;
    karte.minFilter = THREE.LinearMipmapLinearFilter;
    karte.magFilter = THREE.LinearFilter;
    karte.needsUpdate = true;
  }
  shader.uniforms.uFlocken = { value: karte };
  shader.fragmentShader = 'uniform sampler2D uFlocken;\n' + shader.fragmentShader;
}

export function bachschaum() {
  const [kurz, lang] = fein.aufprallM;
  return /* glsl */ `
      // Die Fracht hängt am Abwurfzeitpunkt. Quer 2,56 m und längs
      // 5,12 m bei Normalabfluss. Große Wirbel verziehen die Wiederholung.
      float normaltempo = ${zahl(bachabfluss(0).tempo)};
      vec2 fluss = vec2(quer*${zahl(beckenbreite/2)}+.105*zug+3.7*vBachwirbel.w,phase*normaltempo);
      vec4 feld = texture2D(uFlocken,fluss/vec2(2.56,5.12));
      float fracht = vBachgang.y*sqrt(uBachFluss);
      // Eintrag mit dem senkrechten Impuls. Bei 1 m Fallhöhe volle
      // Mischlänge, kürzere Walze bei geringerer Auftreffgeschwindigkeit.
      float stoss = min(1.,sqrt(max(0.,vBachwirbel.w))*uBachFluss);
      float laenge = mix(${zahl(kurz)},${zahl(lang)},stoss*feld.a);
      float walze = 1.-smoothstep(.12*laenge,laenge,weg);
      float dicht = (.64+.34*feld.g)*smoothstep(.0,.56,fracht);
      // Risse bleiben in den Fäden, wenn die Walze schon abgeklungen ist.
      luft = max(dicht*walze,feld.r*min(.92,fracht)*(.52+.48*feld.a));
      if (vBachwirbel.z > .0) {
        vec2 strom = gewaesser.xy/max(.01,tempoWasser);
        float ab = dot(vWasserPos.xz-vBachwirbel.xy,strom);
        float uhr = (max(0.,ab)-phase*normaltempo)*(5.6/3.8);
        // Die glatte Bugmaske ändert nur die Neigung. Schaum verlässt
        // den Stein an beiden Schultern, wenn dort ein Kamm bricht.
        bachwelle = felswasser(vWasserPos,vec4(vBachwirbel.xyz,vWasserPos.y-.20),
          vec3(strom,vWasserPos.y+.10),uhr);
        float seit = vBachgang.z/uBachTempo;
        float querab = (quer-vBachgang.w)*${zahl(beckenbreite/2)};
        float flanke = abs(abs(querab)-vBachwirbel.z-.23*(feld.b-.5)-.08*(zug-.5));
        float geboren = -phase*normaltempo*(5.6/3.8);
        float kamm = sin(-3.8*geboren+.63*sin(.95*geboren)+.72*querab);
        float quelle = smoothstep(.18,.95,kamm)*exp(-max(0.,seit)/${zahl(schaumSekunden)});
        float spur = smoothstep(0.,.09,seit)*(1.-smoothstep(.04,.23,flanke))
          *(1.-smoothstep(.85,${zahl(fein.nachlaufM)},ab));
        // Dünne Verbindungen reißen vor den dichten Blasennestern.
        float faden = smoothstep(.10,.85,feld.r-.21*max(0.,ab));
        luft = max(luft,faden*spur*quelle*sqrt(uBachFluss));
      }
      // Die äußeren beiden Reihen des Hochwasserkeils tragen beide
      // |u|=1. Erst die vorzeichenbehaftete Resttiefe trennt nass und trocken.
      float wasserhaut = smoothstep(0.,${zahl(fein.filmM)},vWasserlauf.z);
      float kern = 1.-smoothstep(.72,.93,abs(quer));
      luft = min(.96,luft)*kern*smoothstep(${zahl(fein.filmM)},.15,vWasserlauf.z);
      diffuseColor.a = wasserhaut;`;
}

/** Kleine Wellen nur als Neigungen. Tiefwasserdispersion im Bezugsstrom,
 * Ausblenden vor der Abtastgrenze bei zwei Pixeln pro Wellenlänge. */
export function beckenwellenGlsl() {
  const zuege = beckenwellen().map((w, i) => /* glsl */ `
        {
          vec2 achse = vec2(${zahl(w.laengs)},${zahl(w.quer)});
          float winkel = dot(ort,achse)*${zahl(w.k)} - zeit*${zahl(w.omega)};
          float sichtbar = 1.-smoothstep(.2,.5,pixel/${zahl(w.laenge)});
          // Wellengruppen: Kämme sind krumm und kurz. Ohne sie steht ein
          // gleichmäßiges Waschbrett auf dem ganzen Becken.
          vec2 g = ort/${zahl(w.laenge)};
          float biegung = 1.9*sin(.41*g.x+${zahl(1.7*i+.4)}+1.3*sin(.29*g.y+${zahl(2.3*i)}))
            + 1.4*sin(.53*g.y-.17*g.x+${zahl(.9*i+1.1)});
          float gruppe = .5+.5*sin(.23*g.x-.37*g.y+${zahl(2.9*i+.7)}+1.6*sin(.19*g.y+.11*g.x+${zahl(1.3*i)}));
          gefaelle -= achse*(${zahl(w.steigung)}*cos(winkel+paket+biegung)*sichtbar*gruppe*gruppe);
        }`).join('');
  return /* glsl */ `
      float querM = vBand.x*${zahl(beckenbreite/2)};
      float bezug = ${zahl(bachabfluss(0).tempo)};
      vec2 ort = vec2(vWasserlauf.w-6.-zeit*bezug,querM);
      vec2 gefaelle = vec2(0.);
      ${zuege}
      // Die Front breitet sich relativ zum Wasser aus. Kein Ring bei
      // bloß nassem Boden. Unterhalb der Auflösung verschwindet er.
      if (uSchauer > .001 && pixel < .015) {
        vec2 regenort = vec2(laufzeit*bezug,querM);
        gefaelle += tropfenring(regenort)*uSchauer*(1.-smoothstep(.005,.015,pixel));
      }
      neigungswechsel = (strom*gefaelle.x + quer*gefaelle.y)*smoothstep(.01,.14,dicke);`;
}
