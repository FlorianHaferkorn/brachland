/** D1635. Halmstreifen und gescannte Begleitpflanzen. Der ruhende Bestand bleibt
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

/** Fünf gebogene Blattspreiten mit gemeinsamem Wurzelhals, je zwei
 * Dreiecke. Die ersten drei bilden in der Ferne die gleiche Blattfläche
 * näherungsweise ab. X/Z in Metern, Y relativ zur Höhe des Büschels. */
function halmnetz(fern:boolean) {
  const netz=new T.BufferGeometry();
  const ort:number[]=[], normale:number[]=[], farbe:number[]=[], index:number[]=[];
  const breitenfaktor=fern ? 5/3 : 1;
  for(const [i,[winkel,h,r]] of [[.2,1,.032],[2.5,.91,.089],[4.4,.85,.063],
      [1.4,.83,.070],[5.6,.96,.048]].entries()) {
    if(fern && i>=3) break;
    const c=Math.cos(winkel), s=Math.sin(winkel);
    const b=dorf.muster.wiese.blattbreiteM*.5*breitenfaktor;
    // Das Blatt steigt erst steil an, dann biegt es unter Eigenlast aus.
    const x=c*r*.23, z=s*r*.23, j=ort.length/3;
    ort.push(0,0,0, x-s*b,.48*h,z+c*b, x+s*b,.48*h,z-c*b, c*r,h,s*r);
    index.push(j,j+1,j+2, j+2,j+1,j+3);
    // Normale der gemeinsamen Hülle, beide Blattseiten streuen Himmelslicht.
    for(let k=0;k<4;k++) normale.push(.32*c,1,.32*s);
    farbe.push(.025,.028,.009, .108,.133,.037, .108,.133,.037, .285,.317,.085);
  }
  netz.setIndex(index);
  netz.setAttribute('position',new T.Float32BufferAttribute(ort,3));
  netz.setAttribute('normal',new T.Float32BufferAttribute(normale,3));
  netz.setAttribute('color',new T.Float32BufferAttribute(farbe,3));
  return netz;
}

function halme(karten:[T.Texture,T.Texture,T.Texture], fern:boolean, zeit:{value:number}, rasen=false) {
  const [map,normalMap,arm]=karten;
  const m = rasen ? new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}) :
    new T.MeshStandardMaterial({map,normalMap:fern?null:normalMap,roughnessMap:fern?null:arm,
      roughness:1,alphaTest:HORST_SCHWELLE,alphaToCoverage:true,side:T.DoubleSide});
  m.normalScale.setScalar(.52);
  m.customProgramCacheKey = ()=>'dorfgras13-'+fern+'-'+rasen;
  m.onBeforeCompile = shader => {
    mitWindfeld(shader);
    shader.uniforms.uZeit = zeit;
    const kopf = 'varying float vSpitze, vWeite;\n';
    shader.vertexShader = kopf+'uniform float uZeit;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vec3 wurzel = instanceMatrix[3].xyz;
      vWeite = distance(wurzel, cameraPosition);
      // Die Sichtauswahl umfasst je 16 Wurzeln. Einzelne Restpflanzen
      // vor Wind, Rasterung und erster Atlasprobe vollständig auslassen.
      if (${fern ? `vWeite <= ${wechsel[0].toFixed(3)} || ` : ''}vWeite >= ${(fern ? SCAN_AUSLAUF[1] : wechsel[1]).toFixed(3)}) {
        gl_Position = vec4(2.,2.,2.,1.);
        return;
      }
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
        ${rasen ? '' : `float rand = max(.001, .5*fwidth(diffuseColor.a));
        diffuseColor.a = smoothstep(alphaTest-rand,alphaTest+rand,diffuseColor.a);
        if(diffuseColor.a < .5) discard;
        diffuseColor.rgb *= mix(.76,1.20,vSpitze);`}
        // Die beiden Stufen teilen sich die Bildpunkte im Übergang.
        float los = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float fernanteil = smoothstep(${grenzen(wechsel)},vWeite);
        ${fern ? `if(los >= fernanteil - smoothstep(${grenzen(SCAN_AUSLAUF)},vWeite)) discard;` :
          'if(los < fernanteil) discard;'}
      `)
      .replace('#include <normal_fragment_maps>',rasen ? 'normal *= faceDirection;' : `
        // Beide Seiten teilen sich dieselbe Reliefkarte. Three dreht die
        // dritte Achse des Tangentenraums auf der Rückseite automatisch.
        normal *= faceDirection;
        #ifdef USE_NORMALMAP_TANGENTSPACE
          tbn[2] = normal;
        #endif
        #include <normal_fragment_maps>
        // Die dünnen Blattseiten teilen sich das Licht der oberen Halbkugel.
        // Die Normale zur mittleren Hülle des Grasstocks neigen (Setzung).
        vec3 oben = viewMatrix[1].xyz;
        normal = normalize(normal + oben * (.46 - 2. * min(0.,dot(normal,oben))));
      `)
      // Die ARM-Kanäle für Rauheit und Verdeckung liegen am selben Ort.
      // Nur eine Probe, in der leichten Stufe genügt die Farbkarte.
      .replace('#include <aomap_fragment>',rasen || fern ? '' :
        'reflectedLight.indirectDiffuse *= mix(1.,texelRoughness.r,.32*(1.-fernanteil));')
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
  bermuda:.153, mittel1:.106, mittel2:.201, scharbock:.082, loewenzahn:.049, sauerampfer:.107, kraut:.074,
};
// Linearer Farbgewinn je Scan. Die Bildhelligkeit bleibt von der Sonne abhängig.
const ton: Record<Scanart,number> = {
  bermuda:1.43, mittel1:1.46, mittel2:.64, scharbock:1.18, loewenzahn:1.45, sauerampfer:1.07, kraut:1.59,
};

export function baueScanwiese(pflanzen:Pflanzen, szene:T.Group, karten:[T.Texture,T.Texture,T.Texture], zeit:{value:number}) {
  const gruppe = new T.Group(), matrix = new T.Matrix4(), skala = new T.Vector3(), farbe = new T.Color();
  const auswahl:ReturnType<typeof hofauswahl>[] = [];
  const stoff = [false,true].map(fern=>halme(karten,fern,zeit));
  const rasen = [false,true].map(fern=>halme(karten,fern,zeit,true));
  const netze:T.InstancedMesh[] = [];
  for(const art of ['halm',...SCANARTEN] as const) {
    const zellen = pflanzen.filter(p=>p.art===art);
    if(!zellen.length) continue;
    // Benachbarte Instanzen teilen einen Sichttest.
    zellen.sort((a,b)=>Math.floor(a.x)-Math.floor(b.x) || a.z-b.z);
    for(const fern of [false,true]) {
      const name = art+(fern?'Fern':'');
      const vorlage = szene.getObjectByName(name);
      const geometrie = art==='halm' ? halmnetz(fern) : vorlage instanceof T.Mesh ? vorlage.geometry : null;
      if(!geometrie) throw Error('Pflanzennetz fehlt: '+name);
      const n = new T.InstancedMesh(geometrie,(art==='halm'?rasen:stoff)[Number(fern)],zellen.length);
      n.name = name;
      n.castShadow = false;
      n.receiveShadow = true;
      zellen.forEach(({x,y,z,mass,dreh,neigung,hoehe,stroh,hoch},i)=>{
        if(art==='halm') {
          matrix.makeRotationY(dreh).scale(skala.set(mass,hoehe+.002,mass)).setPosition(x,y-.002,z);
          n.setMatrixAt(i,matrix);
          n.setColorAt(i,farbe.setRGB(1+.59*stroh,1-.10*stroh,.95+.16*stroh));
          return;
        }
        const b = (hoch ? .16 : breite[art])*mass;
        matrix.makeRotationY(dreh).scale(skala.set(b,hoehe,b)).setPosition(x,y-.002,z);
        // Wuchsneigung als seitlicher Versatz proportional zur Höhe.
        // Der Wurzelhals und die Standhöhe ändern sich dabei nicht.
        matrix.elements[4] = Math.cos(dreh)*neigung*hoehe;
        matrix.elements[6] = -Math.sin(dreh)*neigung*hoehe;
        n.setMatrixAt(i,matrix);
        n.setColorAt(i,farbe.setRGB(1.37+.88*stroh,1.08-.08*stroh,1.02-.09*stroh).multiplyScalar(ton[art]));
      });
      // .352/m × (0,30 m)² < 32 mm, einschließlich Wuchsneigung.
      const sicht = hofauswahl(n,fern ? SCAN_AUSLAUF[1] : wechsel[1],fern ? wechsel[0] : 0,.032);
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
    for(const n of netze) {
      if(n.name.startsWith('halm')) n.geometry.dispose();
      n.dispose();
    }
    szene.traverse(o=>{ if(o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    for(const m of [...stoff,...rasen]) m.dispose();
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
