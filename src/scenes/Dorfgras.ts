/** D1635. Ein GLB mit zwei Stufen je Art. Der ruhende Bestand bleibt
 * im Weltmaß, nur die Teildeckung wechselt mit der Entfernung. */
import * as T from 'three';
import dorf from '../../content/dorfheute.json';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { dorfatlas, HORST_SCHWELLE } from '../world/grashorst.js';
import { ladeBild } from '../world/bildspeicher.js';
import { DORFWIESE_AN, SCAN_AUSLAUF, SCANARTEN, type scanwiese, type Scanart } from '../world/dorfwiese.js';
import { mitWindfeld, WIND_GLSL } from '../world/windfeld.js';
import { mitKameralaub } from '../world/kameralaub.js';
import { hofauswahl } from './Dorfpfannen.js';
import { modellLader } from './Musterbau.js';

const pfad = '/material/dorf11/wiese';
const wechsel = dorf.muster.wiese.scan.wechselM;
const grenzen = (m:number[]) => m.map(n=>n.toFixed(3)).join(',');
type Pflanzen = ReturnType<typeof scanwiese>;

function halme(map:T.Texture, normalMap:T.Texture, arm:T.Texture, fern:boolean, zeit:{value:number}) {
  const m = new T.MeshStandardMaterial({map,normalMap,roughnessMap:arm,aoMap:arm,
    aoMapIntensity:.46,roughness:1,alphaTest:HORST_SCHWELLE,alphaToCoverage:true,side:T.DoubleSide});
  m.normalScale.setScalar(.52);
  m.customProgramCacheKey = ()=>'dorfgras11-'+fern;
  m.onBeforeCompile = shader => {
    mitWindfeld(shader);
    shader.uniforms.uZeit = zeit;
    const kopf = 'varying float vSpitze, vWeite;\n';
    shader.vertexShader = kopf+'uniform float uZeit;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec3 wurzel = instanceMatrix[3].xyz;
      vWeite = distance(wurzel, cameraPosition);
      vSpitze = smoothstep(.02,.88,position.y);
      // Gleicher Staudruck und dieselbe Biegerichtung wie D1461.
      // Weltmeter erst nach der Skalierung anwenden, Fuß ruht.
      float h = position.y * length(instanceMatrix[1].xyz);
      float boe = ${PHYSIK_AKTIV ? 'windlast(wurzel.xz)' : '.5+.5*sin(dot(wurzel.xz,'+WIND_GLSL+')*.34-uZeit*1.4)'};
      vec2 wind = ${WIND_GLSL} * (.352 * boe * h*h);
      vec2 achse = instanceMatrix[0].xz;
      transformed.xz += vec2(dot(wind,achse),dot(wind,instanceMatrix[2].xz))/dot(achse,achse);
    `);
    shader.fragmentShader = kopf+shader.fragmentShader
      .replace('#include <alphatest_fragment>',`
        float rand = max(.001, .5*fwidth(diffuseColor.a));
        diffuseColor.a = smoothstep(alphaTest-rand,alphaTest+rand,diffuseColor.a);
        // Komplementäre Pixel im Wechsel. Keine Größenänderung,
        // auch wenn beide Netze vorübergehend sichtbar sind.
        float los = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float fernanteil = smoothstep(${grenzen(wechsel)},vWeite);
        ${fern ? `if(los >= fernanteil - smoothstep(${grenzen(SCAN_AUSLAUF)},vWeite)) discard;` :
          'if(los < fernanteil) discard;'}
        if(diffuseColor.a < .5) discard;
        diffuseColor.rgb *= mix(.64,1.14,vSpitze);
      `)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directSpecular *= .24;
        reflectedLight.indirectSpecular *= .28;
        #if NUM_DIR_LIGHTS > 0
          float gegen = max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
          reflectedLight.directDiffuse *= 1. + .8*gegen*gegen*vSpitze;
        #endif`);
  };
  mitKameralaub(m);
  return m;
}

// Von den schmalen Gräsern erfasst der Scan nur einen Austrieb. Die
// Breite steht für den Stock mit seitlichen Ausläufern (Setzung in m).
const breite:Record<Scanart,number> = {
  bermuda:.207, mittel1:.116, mittel2:.236, scharbock:.093, loewenzahn:.054, sauerampfer:.125, kraut:.088,
};
// Linearer Farbgewinn je Scan. Die Bildhelligkeit bleibt von der Sonne abhängig.
const ton: Record<Scanart,number> = {
  bermuda:1.43, mittel1:1.46, mittel2:.64, scharbock:1.18, loewenzahn:1.45, sauerampfer:1.07, kraut:1.59,
};

export function baueScanwiese(pflanzen:Pflanzen, szene:T.Group, karten:[T.Texture,T.Texture,T.Texture], zeit:{value:number}) {
  const gruppe = new T.Group(), matrix = new T.Matrix4(), skala = new T.Vector3(), farbe = new T.Color();
  const auswahl:ReturnType<typeof hofauswahl>[] = [];
  const stoff = [halme(...karten,false,zeit),halme(...karten,true,zeit)];
  const netze:T.InstancedMesh[] = [];
  for(const art of SCANARTEN) {
    const zellen = pflanzen.filter(p=>p.art===art);
    if(!zellen.length) continue;
    // Benachbarte Instanzen teilen einen Sichttest.
    zellen.sort((a,b)=>Math.floor(a.x)-Math.floor(b.x) || a.z-b.z);
    for(const fern of [false,true]) {
      const name = art+(fern?'Fern':'');
      const vorlage = szene.getObjectByName(name);
      if(!(vorlage instanceof T.Mesh)) throw Error('Pflanzennetz fehlt: '+name);
      const n = new T.InstancedMesh(vorlage.geometry,stoff[Number(fern)],zellen.length);
      n.name = name;
      n.receiveShadow = true;
      zellen.forEach(({x,y,z,mass,dreh,neigung,hoehe,stroh,hoch},i)=>{
        const b = (hoch ? .16 : breite[art])*mass;
        matrix.makeRotationY(dreh).scale(skala.set(b,hoehe,b)).setPosition(x,y-.002,z);
        // Wuchsneigung als seitlicher Versatz proportional zur Höhe.
        // Der Wurzelhals und die Standhöhe ändern sich dabei nicht.
        matrix.elements[4] = Math.cos(dreh)*neigung*hoehe;
        matrix.elements[6] = -Math.sin(dreh)*neigung*hoehe;
        n.setMatrixAt(i,matrix);
        n.setColorAt(i,farbe.setRGB(1+.76*stroh,1-.08*stroh,.94-.15*stroh).multiplyScalar(ton[art]));
      });
      const sicht = hofauswahl(n,fern ? SCAN_AUSLAUF[1] : wechsel[1],fern ? wechsel[0] : 0);
      sicht.merke();
      auswahl.push(sicht);
      netze.push(n);
      gruppe.add(n);
    }
  }
  const {mitte,radienM} = dorf.muster.wiese;
  const reichweite = (Math.max(...radienM)+SCAN_AUSLAUF[1]+1)**2;
  return {gruppe, sichte(kamera:T.Camera) {
    const {x,z}=kamera.position;
    gruppe.visible = (x-mitte[0])**2+(z-mitte[1])**2<reichweite;
    if(gruppe.visible) for(const s of auswahl) s.sichte(kamera);
  }, entsorge() {
    for(const n of netze) n.dispose();
    szene.traverse(o=>{ if(o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    for(const m of stoff) m.dispose();
    // Die Farbkarte bleibt bei den Wiesenringen.
    karten[1].dispose(); karten[2].dispose();
  }};
}

export async function ladeScanwiese(pflanzen:Pflanzen,zeit:{value:number}) {
  if(!DORFWIESE_AN) return;
  const bild = (art:string)=>new Promise<T.Texture>((fertig,fehlt)=>ladeBild(pfad+'-'+art+'.webp',t=>{
    t.flipY=false;
    fertig(t);
  },fehlt));
  const [modell,farbe,normal,arm] = await Promise.all([modellLader().loadAsync(pfad+'.glb'),
    dorfatlas(),bild('nor'),bild('arm')]);
  return baueScanwiese(pflanzen,modell.scene,[farbe,normal,arm],zeit);
}
