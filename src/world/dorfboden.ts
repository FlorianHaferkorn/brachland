/** D1635. Der Werkstatthof behält den Maßstab der Wiesenschicht (2 m
 * und 25 mm Relief, Setzung). Die Höhen laufen auch durch den Boden-POM.
 * Gemeinsam mit der Felsnormalen in einem Slot, damit im Hofmaterial
 * einschließlich Kontaktraster alle 16 Fragment-Sampler reichen. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { ladeBild } from './bildspeicher.js';
import { DORFWIESE_AN } from './dorfwiese.js';

export const DORFBODEN_AN = DORFWIESE_AN && (typeof location === 'undefined'
  || new URLSearchParams(location.search).get('detail') !== '0');

let schichten: { value: T.DataArrayTexture } | undefined;

/** Gleiche Orientierung wie TextureLoader. Alle vier WebP sind opak,
 * die Alpha-Kanäle der Array-Textur entstehen erst nach dem Entpacken. */
function bild(pfad: string) {
  return new Promise<HTMLImageElement>((fertig, fehlt) => {
    ladeBild(pfad, t => fertig(t.image as HTMLImageElement), fehlt);
  });
}

function packeBoden(fels: Uint8ClampedArray, gras?: Uint8ClampedArray[]) {
  const ziel = new Uint8Array(fels.length * (gras ? 3 : 1));
  ziel.set(fels);
  if (gras) {
    const [ton, normal, hvr] = gras;
    ziel.set(ton, fels.length);
    ziel.set(normal, 2 * fels.length);
    for (let i=0; i<fels.length; i+=4) {
      ziel[fels.length+i+3] = hvr[i];
      ziel[2*fels.length+i+2] = hvr[i+1];
      ziel[2*fels.length+i+3] = hvr[i+2];
    }
  }
  return ziel;
}

export function dorfboden() {
  if (!DORFBODEN_AN) throw Error('Dorfwiese ist ausgeschaltet');
  if (schichten) return schichten;
  const start = new T.DataArrayTexture(new Uint8Array([128,128,255,255]),1,1,1);
  start.needsUpdate = true;
  const uniform = schichten = {value:start};
  if (typeof document === 'undefined') return uniform;
  const gras = Promise.all(['diff','nor','hvr'].map(k => bild('/material/dorf11/leafy_grass-'+k+'.webp')))
    .catch(f => { console.warn('Grasboden fehlt, vorhandene Grasnarbe bleibt.', f); });
  // Die Felskarte kommt aus dem gemeinsamen Bildspeicher des Geländes.
  void Promise.all([bild('/material/fels-normal.webp'), gras]).then(([fels, karten]) => {
    const c = document.createElement('canvas');
    const b = c.width = fels.width, h = c.height = fels.height;
    const g = c.getContext('2d',{willReadFrequently:true})!;
    g.setTransform(1,0,0,-1,0,h);
    const lies = (bild: HTMLImageElement) => {
      g.drawImage(bild,0,0,b,h);
      return g.getImageData(0,0,b,h).data;
    };
    const t = new T.DataArrayTexture(packeBoden(lies(fels), karten ? karten.map(lies) : undefined),b,h,karten ? 3 : 1);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    uniform.value = t;
    start.dispose();
  }).catch(f => console.warn('Felsnormalen und Hofboden fehlen.',f));
  return uniform;
}

const { mitte, radienM, torweg, saumbreiteM } = daten.muster.wiese;

// Gleiche Ellipse und gleiche Breite je Wegabschnitt wie dorfwiesenAnteil.
// Am trockenen Wandfuß und auf Fahrwegen dämpft der vorhandene Grünanteil.
export const DORFBODEN_PARS = DORFBODEN_AN ? /* glsl */ `
uniform highp sampler2DArray uFelsNormal;
float dorfMaske;
float dorfRand(vec2 p, vec2 a, vec2 b, float trichter) {
  vec2 d = b-a;
  float t = clamp(dot(p-a,d)/max(.001,dot(d,d)),0.,1.);
  return length(p-a-d*t) - .63 - trichter*(1.-t);
}
float dorfBodenmaske(vec2 ort) {
  vec2 p = (ort-vec2(${mitte}))/vec2(${radienM});
  float r = dot(p,p);
  if (r >= 1. || textureSize(uFelsNormal,0).z < 3) return 0.;
  float wegRand = 50.;
  ${torweg.slice(1).map((b,i) => `wegRand = min(wegRand,dorfRand(ort,vec2(${torweg[i]}),vec2(${b}),${i===0?'.85':'0.'}));`).join('\n  ')}
  return (1.-smoothstep(.44,1.,r))*smoothstep(0.,${saumbreiteM.toFixed(3)},wegRand);
}
float dorfHoehe(vec2 uv, vec2 dx, vec2 dy) {
  if (dorfMaske == 0.) return textureGrad(uWieseFarbe,uv,dx,dy).a;
  float h = textureGrad(uFelsNormal,vec3(uv,1.),dx,dy).a;
  if (dorfMaske == 1.) return h;
  return mix(textureGrad(uWieseFarbe,uv,dx,dy).a,h,dorfMaske);
}
void dorfSchicht(vec2 uv,vec2 dx,vec2 dy,out vec4 ton,out vec4 relief) {
  ton = sRGBTransferEOTF(textureGrad(uFelsNormal,vec3(uv,1.),dx,dy));
  relief = textureGrad(uFelsNormal,vec3(uv,2.),dx,dy);
  relief.xy = relief.xy*2.-1.;
}
` : 'uniform sampler2D uFelsNormal;';

// Die zweite Lage ist dieselbe gedrehte Aufnahme wie in scanLesen.
// Die XY-Normale zurück in die erste Basis drehen, erst dann mischen.
export const DORFBODEN_SCAN = DORFBODEN_AN ? /* glsl */ `
  float dorfAnteil = dorfMaske;
  vec4 dorfTon = vec4(0.), dorfRelief = vec4(0.);
  vec2 dorfDx = dFdx(uvWiese), dorfDy = dFdy(uvWiese);
  if (dorfAnteil > 0.) {
    if (scanWechsel < 1.) dorfSchicht(uvWiese,dorfDx,dorfDy,dorfTon,dorfRelief);
    if (scanWechsel > 0.) {
      vec4 ton, relief;
      dorfSchicht(scanZweit(uvWiese),SCAN_DREH*dorfDx,SCAN_DREH*dorfDy,ton,relief);
      relief.xy = transpose(SCAN_DREH)*relief.xy;
      dorfTon = mix(dorfTon,ton,scanWechsel);
      dorfRelief = mix(dorfRelief,relief,scanWechsel);
    }
    // Vordergrund ort-0 (Leitung): 29/36/17 auf 41/40/21 in sRGB.
    // Nur einen Teil des linearen Farbgewinns auf den Scan legen,
    // da auch die nun beidseitig beleuchteten Halme beitragen.
    dorfTon.rgb *= vec3(1.60,1.16,1.23);
    sWiese.a = mix(sWiese.a,dorfTon.a,dorfAnteil);
  }
` : '';

export const DORFBODEN_NORMALE = DORFBODEN_AN ? /* glsl */ `
  if (dorfAnteil > 0.) {
    vec2 n = dorfRelief.xy;
    vec3 blatt = vec3(n,sqrt(max(0.,1.-dot(n,n))));
    detailW = mix(detailW,scanAufWelt(blatt,scanBasis),dorfAnteil);
  }
` : '';
