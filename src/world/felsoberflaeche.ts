import { WEHRZIEL_AN } from './echt.js';
import { STIMMUNGSORT, WEHRFARBE, wehrkiesGlsl } from './wehrstimmung.js';
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';

/** Der Nagelfluh an der Biber hat eingebettete Gerölle. Die übrigen Klippen
 * tragen die bestehende Felsaufnahme der Gelände-Palette. Maßangaben in Metern. */
export function felsoberflaeche(art: 'nagelfluh' | 'felsband' | 'lesestein', fernAbsenken = true) {
  const paar = art === 'nagelfluh' ? 'biberstein' : 'fels';
  function lade(kanal: string) {
    const t = ladeBild('/material/' + paar + '-' + kanal + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (kanal === 'farbe') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const m = new THREE.MeshStandardMaterial({
    map: lade('farbe'),
    normalMap: lade('normal'),
    normalScale: new THREE.Vector2().setScalar(art === 'nagelfluh' ? 0.30 : 0.8),
    roughness: 0.93,
    vertexColors: true,
    side: art === 'nagelfluh' ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (art === 'felsband') {
    m.onBeforeCompile = (shader) => {
      // Weltmeter verhindern, dass ein kurzer Findling dieselbe Riesenkörnung wie eine 14-m-Bank bekommt.
      shader.vertexShader = 'attribute vec3 aFelsFlaeche;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      vec3 felsOrt=(instanceMatrix*vec4(position,1.)).xyz;
      vec3 felsN=normalize(mat3(instanceMatrix)*(aFelsFlaeche/vec3(
        dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),
        dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),
        dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));
      vec3 a=abs(felsN);
      vMapUv=(a.y>max(a.x,a.z)?felsOrt.xz:(a.x>a.z?felsOrt.zy:felsOrt.xy))*.65;
      vNormalMapUv=vMapUv;`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 korn=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=clamp(.65+2.25*korn,vec3(.69),vec3(1.62));`,
      );
      // Sichtstrahl durch den blauen Hang im Nahbild trifft die Felsbank.
      // Nassgrau nach der Beleuchtung, vor Tonwertkurve und Fernnebel.
      if (WEHRZIEL_AN) shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
        vec3 felsWelt = cameraPosition - vViewPosition*mat3(viewMatrix);
        float hang = 1.-smoothstep(10.,18.,distance(felsWelt,vec3(1117.7,57.0,879.1)));
        float grau = min(.07,dot(outgoingLight,vec3(.213,.715,.072)));
        outgoingLight = mix(outgoingLight,vec3(grau),hang);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'gebankter-fels-in-metern';
  }
  if (art === 'lesestein' && fernAbsenken) {
    // Am äußeren Ring sind selbst handgroße Steine nur wenige Pixel breit. Vor dem
    // nächsten Zellwechsel verschwinden sie vollständig im Boden, ohne Alpha-Dither.
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec3 fuss=instanceMatrix[3].xyz;
      transformed.y-=1.55*smoothstep(42.,61.,length(cameraPosition.xz-fuss.xz));
      #include <project_vertex>`,
      );
    };
    if (WEHRZIEL_AN) {
      // D1788: Was der Fluss am Wehr umlagert, trägt keine Flechten: grauer und brauner Kalk mit der Zeichnung der Karte.
      const fern = m.onBeforeCompile;
      m.onBeforeCompile = (shader, renderer) => {
        fern.call(m, shader, renderer);
        shader.vertexShader = wehrkiesGlsl() + 'varying vec3 vWehrkies;\n' + shader.vertexShader.replace('vec3 fuss=instanceMatrix[3].xyz;', `vec3 fuss=instanceMatrix[3].xyz; vWehrkies=vec3(1.-smoothstep(32.,42.,distance(fuss.xz,vec2(${STIMMUNGSORT.x.toFixed(1)}+10.,${STIMMUNGSORT.z.toFixed(1)}))),fract(sin(dot(fuss.xz,vec2(12.99,78.23)))*4375.85),wehrKiesbett(fuss.xz));`);
        shader.fragmentShader = 'varying vec3 vWehrkies;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float kieston = dot(diffuseColor.rgb,vec3(.3,.5,.2));
      vec3 kalk = mix(vec3(.25,.245,.23),vec3(.34,.30,.24),vWehrkies.y)*(.72+.75*sqrt(kieston));
      // Nasser Kalk wie der nasse Boden (D239). Die Karte zeichnet auch die dunklen Einschlüsse.
      vec3 nass = kalk*${WEHRFARBE.kies}*mix(.36,.64,smoothstep(.04,.40,kieston));
      diffuseColor.rgb = mix(diffuseColor.rgb,mix(kalk,nass,vWehrkies.z),vWehrkies.x);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,.26,vWehrkies.z);`);
      };
    }
    m.customProgramCacheKey = () => WEHRZIEL_AN ? 'lesesteine-fern-wehr' : 'lesesteine-fern';
  }
  return m;
}
export function entsorgeFelsoberflaeche(m: THREE.MeshStandardMaterial) {
  m.map?.dispose();
  m.normalMap?.dispose();
  m.dispose();
}

/** Originale Farb-, Normalen- und Rauheitskarten. Dunkler Wasserfilm
 * mit Reflexen auf den nach oben gewendeten Kuppen (Talbild D1847). */
export function nassesGeroll(scan: THREE.MeshStandardMaterial) {
  const m = scan.clone();
  m.onBeforeCompile = s=>{
    s.vertexShader='varying float vKornHoehe;\n'+s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      vKornHoehe = position.y;
      #ifdef USE_INSTANCING_COLOR
        if (instanceColor.r < .5) vKornHoehe = instanceMatrix[3].y - 42.5;
      #endif`);
    s.fragmentShader='varying float vKornHoehe;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Eigenfarbe unter dem Regenhimmel, 80 % Nassfarbe (D1847).
      diffuseColor.rgb *= .80;`)
      .replace('#include <color_fragment>',`
      #ifdef USE_COLOR
        // Rot markiert freie Steine, Grün den Altbestand der Findlinge.
        // Der Mörtel bindet die Hälfte der Farbstreuung. Auf den
        // Kiesbänken bleibt die Textur im graubraunen Kalksteinton.
        float frei = vColor.r;
        float bank = frei*(1.-vColor.g);
        float ton = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb,ton*vec3(1.15,1.,.78),bank*.83);
        diffuseColor.rgb = mix(.5*(diffuseColor.rgb+vec3(.196,.159,.102)),diffuseColor.rgb,frei);
        float kontakt = mix(.58+.42*smoothstep(.0,1.2,vKornHoehe),.44+.56*smoothstep(-.17,.08,vKornHoehe),frei);
        diffuseColor.rgb *= kontakt*mix(1.,.55+.45*smoothstep(-.16,.19,vKornHoehe),bank);
      #endif`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor = mix(.25,.45,roughnessFactor);`)
      .replace('#include <opaque_fragment>',`
      // M1: P50 .035/.029, P98 .336/.106. Das zusätzliche Licht
      // sammelt sich auf dem Film oben und zum streifenden Blick hin.
      float oben = smoothstep(.16,.88,dot(normal,viewMatrix[1].xyz));
      float rand = pow(1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.),3.);
      outgoingLight += oben*min(vec3(.35),reflectedLight.indirectDiffuse*(.38+8.*rand));
      #ifdef USE_COLOR
        outgoingLight += bank*oben*pow(saturate(dot(reflect(-normalize(vViewPosition),normal),viewMatrix[1].xyz)),6.)*.12*reflectedLight.indirectDiffuse;
      #endif
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = ()=>'wehrgeroell';
  return m;
}
