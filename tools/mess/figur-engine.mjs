// Kontrollszene ohne Welt, Zeitsteuerung und HUD. Identische GLB in beiden Renderern.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { playwright } from './pw.mjs';

const [datei,studio,ziel,modus]=process.argv.slice(2);
const werkstatt=modus==='--werkstatt';
const licht=JSON.parse(await readFile(studio,'utf8'));
await mkdir(ziel,{recursive:true});
const {outputFiles}=await build({
  stdin:{contents:`
    import * as T from 'three';
    import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
    import {haengeAgxLookEin} from '../../src/scenes/tonwert.ts';
    haengeAgxLookEin();
    const r=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
    r.toneMapping=T.CustomToneMapping;
    r.shadowMap.enabled=true;
    r.shadowMap.type=T.PCFShadowMap;
    document.body.appendChild(r.domElement);
    const szene=new T.Scene(), kamera=new T.PerspectiveCamera(28,1,.01,100);
    let spieler;
    window.laden=async werte=>{
      r.toneMappingExposure=2**werte.belichtung;
      const glb=window.modell
        ?await new GLTFLoader().parseAsync(window.modell,'')
        :await new GLTFLoader().loadAsync('/figur.glb');
      window.modell=null;
      if(werte.film){
        spieler=new T.AnimationMixer(glb.scene);
        const spur=glb.animations.find(a=>a.name===werte.film.clip);
        if(!spur)throw Error('Animationsspur fehlt');
        window.waehle=name=>{
          spieler.stopAllAction();
          const clip=glb.animations.find(a=>a.name===name);
          spieler.clipAction(clip).reset().play();
          return clip.duration;
        };
        window.waehle(spur.name);
        window.namen=glb.animations.map(a=>a.name);
      }
      glb.scene.traverse(o=>{
        if(!o.isMesh) return;
        o.castShadow=!o.material.userData.feuchtfilm&&!o.material.userData.feinhaar;
        o.receiveShadow=!o.material.userData.hornhaut;
        if(o.material.userData.feuchtfilm) {
          // In hellen Reflexen darf die transparente Schicht die Iris verdecken.
          o.material.depthWrite=false;
          o.material.onBeforeCompile=shader=>{
            const ausgabe='#include <opaque_fragment>';
            if(!shader.fragmentShader.includes(ausgabe)) throw Error('Ausgabe für Feuchtfilm prüfen');
            shader.fragmentShader=shader.fragmentShader.replace(ausgabe,[
              // Spiegelung des hellen Studiofensters an der gewölbten Hornhaut.
              ...(o.material.userData.lichtfenster?[
                'vec3 strahl = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);',
                o.material.userData.breit?'float fenster = dot(normalize(strahl*vec3(0.69,1.4,1.0)),normalize(vec3(-0.02,0.65,-1.0)));':'float fenster = dot(strahl,normalize(vec3(-0.08,0.54,-1.0)));',
                o.material.userData.breit?'outgoingLight += vec3(1.0,0.96,0.85) * (0.32*smoothstep(0.899,0.997,fenster));':'outgoingLight += vec3(1.0,0.98,0.93) * (0.366*smoothstep(0.923,0.998,fenster));'
              ]:[]),
              'float reflex = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);',
              'diffuseColor.a = mix(0.055, 0.96, smoothstep(0.04, 0.55, reflex));',
              ausgabe
            ].join('\\n'));
          };
          o.material.customProgramCacheKey=()=>o.material.userData.breit?'augenfilm-3':o.material.userData.lichtfenster?'augenfilm-2':'augenfilm-1';
        }
        if(!o.material.userData.hautstreuung) return;
        // Nur den diffusen Lichtanteil am Übergang zum Schatten verbreitern.
        // Eine Näherung ohne zusätzlichen Renderpass, keine Volumensimulation.
        o.material.onBeforeCompile=shader=>{
          const licht=T.ShaderChunk.lights_physical_pars_fragment;
          const vorher='reflectedLight.directDiffuse += irradiance * diffuseBRDF';
          if(!licht.includes(vorher)) throw Error('Three.js-Lichtmodell prüfen');
          const nachher=[
            'vec3 breite = vec3(0.38, 0.17, 0.09);',
            'float einfall = dot(geometryNormal, directLight.direction);',
            'vec3 weich = max(vec3(0.), einfall + breite) / ((1. + breite) * (1. + breite));',
            'vec3 hautlicht = mix(irradiance, weich * directLight.color, 0.36);',
            'reflectedLight.directDiffuse += hautlicht * diffuseBRDF'
          ].join('\\n');
          shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',licht.replace(vorher,nachher));
        };
        o.material.customProgramCacheKey=()=> 'hautstreuung-1';
      });
      szene.add(glb.scene,new T.AmbientLight(new T.Color(...werte.welt),Math.PI));
      for(const [position,staerke,farbe] of werte.licht) {
        const licht=new T.DirectionalLight(new T.Color(...farbe),staerke);
        licht.target.position.set(0,.92,0);
        licht.position.fromArray(position).add(licht.target.position);
        licht.castShadow=true;
        licht.shadow.mapSize.set(2048,2048);
        Object.assign(licht.shadow.camera,{left:-1.18,right:1.18,bottom:-1.18,top:1.18,near:1,far:10});
        licht.shadow.camera.updateProjectionMatrix();
        licht.shadow.normalBias=.0008;
        licht.shadow.bias=-.00009;
        licht.shadow.radius=3;
        szene.add(licht,licht.target);
      }
    };
    window.bild=([[mitte,richtung,hoehe,b,h],zeit],direkt=false)=>{
      if(spieler)spieler.setTime(zeit);
      const v=new T.Vector3(...richtung);
      kamera.position.fromArray(mitte).add(v);
      kamera.lookAt(...mitte);
      kamera.fov=T.MathUtils.radToDeg(2*Math.atan(hoehe/(2*v.length())));
      kamera.aspect=b/h;
      kamera.updateProjectionMatrix();
      if(r.domElement.width!==b||r.domElement.height!==h)r.setSize(b,h,false);
      r.render(szene,kamera);
      if(direkt)return;
      return [r.domElement.toDataURL('image/png').split(',')[1],r.info.render.triangles];
    };
  `,resolveDir:fileURLToPath(new URL('.',import.meta.url))},
  bundle:true,write:false,platform:'browser',target:'es2022',minify:werkstatt,
});
if(werkstatt){
  const vorlage=await readFile(new URL('mimik.html',import.meta.url),'utf8');
  const lizenz=await readFile('node_modules/three/LICENSE','utf8');
  const modell=await readFile(datei);
  const html=vorlage.replace('/*STUDIO*/',()=>JSON.stringify(licht))
    .replace('/*THREE*/',()=>outputFiles[0].text.replaceAll('</script','<\\/script'))
    .replace('<!--LIZENZ-->',()=>grenze(lizenz))
    .replace('/*MODELL*/',()=>modell.toString('base64'));
  await writeFile(join(ziel,'Gesicht.html'),html,{flag:'wx'});
  process.exit(0);
}
function grenze(lizenz){return '<!-- '+lizenz.replaceAll('--','–')+' -->';}
const {chromium}=await playwright();
const browser=await chromium.launch({args:['--use-angle=metal','--ignore-gpu-blocklist']});
try {
  const seite=await browser.newPage();
  const fehler=[];
  seite.on('pageerror',e=>fehler.push(String(e)));
  seite.on('console',m=>{if(m.type()==='error')fehler.push(m.text())});
  await seite.route('**/*',r=>r.fulfill({body:'<!doctype html><body></body>',contentType:'text/html'}));
  await seite.goto('http://localhost/');
  await seite.addScriptTag({content:outputFiles[0].text});
  // Die gesamte Base64-Nachricht großer Figuren überschreitet das
  // Chromium-Limit von 100 MiB. Wie in der Werkstatt direkt aus dem Puffer laden.
  const modell=await readFile(datei),block=3*1024*1024;
  await seite.evaluate(n=>{window.modell=new ArrayBuffer(n);},modell.length);
  for(let i=0;i<modell.length;i+=block){
    await seite.evaluate(([offset,daten])=>{
      new Uint8Array(window.modell,offset).set(Uint8Array.fromBase64(daten));
    },[i,modell.subarray(i,i+block).toString('base64')]);
  }
  await seite.evaluate(w=>window.laden(w),licht);
  for(const [name,daten] of Object.entries(licht.ansichten)) {
    const film=licht.film;
    for(const i of film?.auswahl??Array.from({length:film?.bilder??1},(_,i)=>i)){
      const [bild,dreiecke]=await seite.evaluate(p=>window.bild(p),[daten,i/(film?.fps??1)]);
      const suffix=film?String(i).padStart(4,'0'):name;
      await writeFile(join(ziel,'Engine-'+suffix+'.png'),Buffer.from(bild,'base64'));
      if(i%24===0)console.log(name,i,dreiecke);
      if(fehler.length)throw Error(fehler.join('\n'));
    }
  }
  if(fehler.length)throw Error(fehler.join('\n'));
} finally { await browser.close(); }
