/** D1635 · Wohnblock 1709. Geschlossene Wandfelder und Pfannen teilen
 * ein Netz, Zweige, Blattbüschel und Straucharten eigene Instanzen. Der Rohbau bleibt im Hauspuffer. */
import * as T from 'three';
import { blattlicht } from './Dorflaub.js';
import { DORF_TIEFE, dorfmessAus } from '../world/dorfheute.js';
import { blockputz } from './Blockputz.js';
import { ladePutzhoehen, putzfotos, putzmaterial, putzrelief } from './Putzrelief.js';
import daten from '../../content/dorfheute.json';
import { blendeFerne, schattenhuelle } from './Dorfpfannen.js';
import { ladeBild } from '../world/bildspeicher.js';
import { landschaftsStrauchGeometrie, hofStrauchMaterial } from '../world/hofstrauch.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import type { Blockhaut } from '../world/dorfteil.js';

type Licht = (m:T.MeshStandardMaterial)=>T.MeshStandardMaterial;

/** Einmal beim Bau aus den Blattmitten. Nur örtliche Himmelsverdeckung
 * auf Putz und Dach, kein weiterer Sonnenpass. 32 cm Raster als Setzung,
 * linear auf die acht Nachbarzellen verteilt. Ein entfernter Vorhang an
 * der Balkonbrüstung wirft so keinen Kontaktschatten auf die Rückwand. */
function laubschatten(wand:T.BufferGeometry,laub:T.InstancedMesh) {
  const schritt=.32;
  wand.computeBoundingBox();
  const box=wand.boundingBox!.clone().expandByScalar(2*schritt);
  const {x:b,y:h,z:t}=box.getSize(new T.Vector3()).divideScalar(schritt).ceil();
  const daten=new Uint8Array(b*h*t);
  const lage=new T.Matrix4(), p=new T.Vector3(), mass=new T.Vector3();
  for(let i=0;i<laub.count;i++) {
    laub.getMatrixAt(i,lage);
    p.setFromMatrixPosition(lage).sub(box.min).divideScalar(schritt).subScalar(.5);
    mass.setFromMatrixScale(lage);
    const deckung=255*.54*mass.x*mass.y/(schritt*schritt);
    for(let x=Math.floor(p.x);x<=p.x+1;x++)
      for(let y=Math.floor(p.y);y<=p.y+1;y++)
        for(let z=Math.floor(p.z);z<=p.z+1;z++) {
          if(x<0 || x>=b || y<0 || y>=h || z<0 || z>=t) continue;
          const j=x+b*(y+h*z);
          const gewicht=(1-Math.abs(x-p.x))*(1-Math.abs(y-p.y))*(1-Math.abs(z-p.z));
          daten[j]=Math.min(255,Math.round(daten[j]+gewicht*deckung));
        }
  }
  const feld=new T.Data3DTexture(daten,b,h,t);
  feld.format=T.RedFormat;
  feld.minFilter=feld.magFilter=T.LinearFilter;
  feld.needsUpdate=true;
  return {feld,start:box.min,mass:new T.Vector3(b,h,t).multiplyScalar(schritt)};
}

function kalkputz(schatten:ReturnType<typeof laubschatten>) {
  const fotos=daten.muster.fotos;
  // Den geschlossenen, mattgrauen Grundkörper auch bei fehlender Karte
  // beibehalten. Erst mit vollständigem Satz auf den Fotoauftrag gehen.
  const bereit={value:false};
  const dachBereit={value:false};
  let geladen=0, dachGeladen=0;
  const fertig=()=>{bereit.value=++geladen===putzfotos.length+1;};
  const bilder=putzfotos.map(p=>ladeBild(p,fertig));
  const karte=(name:string,art='Diffuse')=>{
    const t=ladeBild(`/material/dorf-1684-${name}-${art}.webp`,()=>{
      if(name===fotos.pfanne) {
        dachBereit.value=++dachGeladen===2;
        return;
      }
      fertig();
    });
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(art==='Diffuse') {
      t.colorSpace=T.SRGBColorSpace;
      t.anisotropy=4;
    }
    return t;
  };
  const kern=karte(fotos.unterputz);
  const pfanne=karte(fotos.pfanne), wulst=karte(fotos.pfanne,'nor_gl');
  const putz=putzmaterial(bilder,true);
  putz.customProgramCacheKey=()=>'block-1709';
  putz.onBeforeCompile=sh=>{
    sh.uniforms.uLaub={value:schatten.feld};
    sh.uniforms.uLaubStart={value:schatten.start};
    sh.uniforms.uLaubMass={value:schatten.mass};
    sh.uniforms.uUnterputz={value:kern};
    sh.uniforms.uPutzBereit=bereit;
    sh.uniforms.uPfanne={value:pfanne};
    sh.uniforms.uWulst={value:wulst};
    sh.uniforms.uDachBereit=dachBereit;
    // 16 Spalten und 13 Reihen im Foto, Maße wie in Musterdach.
    const mass=daten.pfanne;
    sh.uniforms.uDeckmass={value:new T.Vector2(16*mass.breiteM,13*mass.schrittM)};
    sh.vertexShader=`attribute vec3 laibung; attribute float nass; varying float vNass, vDach; uniform vec2 uDeckmass;
      uniform vec3 uLaubStart, uLaubMass; varying vec3 vLaub;
    `+sh.vertexShader.replace(
      '#include <uv_vertex>', `#include <uv_vertex>
      vLaub=(position+.12*normal-uLaubStart)/uLaubMass;
      vNass=nass; vDach=1.-step(-.5,putz.z);
      vNormalMapUv/=vDach>.5 ? uDeckmass : vec2(3.2);`).replace('#include <project_vertex>',`#include <project_vertex>
      if(dot(cameraPosition.xz,laibung.xy)<laibung.z) gl_Position=vec4(2.,2.,2.,1.);`);
    sh.fragmentShader=`uniform bool uPutzBereit, uDachBereit;
      uniform highp sampler3D uLaub; varying vec3 vLaub;
      uniform sampler2D uUnterputz, uPfanne, uWulst;
      varying float vNass, vDach;
    `+sh.fragmentShader.replace(
      '#include <map_fragment>',`
      if(vDach>.5) {
        vec3 ziegel=texture2D(uPfanne,vNormalMapUv).rgb;
        // Staufeuchte in rauen Fugen, mit höherem Anteil an der Tropflinie.
        float moos=smoothstep(.22,.54,texture2D(uUnterputz,vMapUv*.21).g+.12*vNass);
        float falz=1.-smoothstep(.06,.32,ziegel.g);
        vec3 alt=mix(ziegel*vec3(.76,.70,.61),vec3(.063,.076,.022),moos*falz);
        diffuseColor.rgb*=uDachBereit ? alt : vec3(.105,.081,.064);
      } else {
      // Ablauf an Trauflecks und unter den Bankenden.
      vec2 p=vMapUv+verschiebung;
      vec2 ablauf=vec2(p.x*1.7+.036*sin(p.y*6.),p.y*.28);
      float spur=texture2D(uUnterputz,ablauf).g;
      float wolke=.5+.24*sin(.91*p.x+.58*p.y)+.24*cos(1.38*p.x-.81*p.y);
      float feuchte=clamp(vNass*(.62+1.35*spur)+.14*wolke,0.,1.);

      // Beim Sockel trägt w die Höhe über Grund für den Algenrand.
      vec3 grund=vec3(.63,.59,.51)*(rolle==4. ? 1. : vPutz.w);
      diffuseColor.rgb*=uPutzBereit ? grund*(1.-.44*feuchte-.16*wolke) : vec3(.24,.205,.165);
      }
    `).replace('#include <aomap_fragment>',dorfmessAus('ranken') ? '#include <aomap_fragment>' : `#include <aomap_fragment>
      reflectedLight.indirectDiffuse*=1.-.56*texture(uLaub,vLaub).r*(1.-smoothstep(78.,100.,length(vViewPosition)));
    `);
    putzrelief(sh,bilder,true,!dorfmessAus('putzpom'),DORF_TIEFE);
    sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 profil=texture2D(uWulst,vNormalMapUv).xyz*2.-1.;
      if(uDachBereit) normal=normalize(tbn*profil);
    `);
  };
  return {putz,kern,pfanne,wulst};
}

/** Ein einzelnes Endblatt oder zwei versetzte Blattpaare und ein Endblatt
 * auf denselben zwei Dreiecken. Alle Maße in Einheiten der Spreite.
 * Die seitlichen Blätter drehen sich um ihren Ansatz am Mitteltrieb. */
const BUESCHEL=2.4;
function blattmaterial() {
  const m=new T.MeshStandardMaterial({roughness:.83,side:T.DoubleSide});
  m.customProgramCacheKey=()=>'blattbueschel-1709';
  m.onBeforeCompile=sh=>{
    sh.vertexShader='attribute float bueschel; varying vec4 vSpreite;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vSpreite=vec4(uv,step(.9*length(instanceMatrix[1].xyz),length(instanceMatrix[0].xyz)),bueschel);`);
    sh.fragmentShader=`varying vec4 vSpreite;
      float spreite(vec2 p) {
        float quer=abs(p.x)*2., hoch=p.y;
        float radius=clamp(hoch,0.,1.);
        float rund=4.*radius*(1.-radius);
        float rand=sqrt(rund)*mix(1.09-.34*radius,1.,vSpreite.z);
        if(quer>rand || hoch<.15*quer || hoch>1.) return 0.;
        return .72+.26*hoch+.11*step(0.,p.x)+.13*(1.-smoothstep(.0,.055,quer));
      }
    `+sh.fragmentShader.replace('#include <map_fragment>',`
      vec2 uvBlatt=vSpreite.xy-vec2(.5,0.);
      float ton;
      if(vSpreite.w>.5) {
        vec2 p=uvBlatt*${BUESCHEL};
        float stiel=abs(p.x)<.024 && p.y<1.5 ? .52 : 0.;
        vec2 seite=vec2(abs(p.x),p.y-.16*step(0.,p.x));
        mat2 dreh=mat2(.6,.8,-.8,.6);
        float unten=spreite(dreh*(seite-vec2(0.,.34)));
        float oben=spreite(dreh*(seite-vec2(0.,1.02)));
        ton=max(max(stiel,.82*unten),max(oben,spreite(p-vec2(0.,1.4))));
      } else ton=spreite(uvBlatt);
      if(ton<=0.) discard;
      diffuseColor.rgb*=ton;`);
  };
  return blattlicht(m);
}

function ranknetz(haut:Blockhaut,licht:Licht,blatt:boolean) {
  const teile=dorfmessAus('ranken') ? [] : haut.ranken.filter(t=>t.form===(blatt ? 'blatt' : 'rohr'));
  const geometrie=blatt ? new T.PlaneGeometry() : new T.CylinderGeometry(.41,.5,1,3,1,true);
  const material=blatt ? blattmaterial() : new T.MeshStandardMaterial({roughness:.92});
  const netz=new T.InstancedMesh(geometrie,licht(material),teile.length);
  const lage=new T.Matrix4(), ton=new T.Color();
  const bueschel=new T.InstancedBufferAttribute(new Uint8Array(teile.length),1);
  if(blatt) geometrie.setAttribute('bueschel',bueschel);
  const mass=new T.Vector3(BUESCHEL,BUESCHEL,1);
  teile.forEach(({ort,x,y,z,farbe,bueschel:gruppe},i)=>{
    lage.set(x[0],y[0],z[0],ort[0], x[1],y[1],z[1],ort[1], x[2],y[2],z[2],ort[2], 0,0,0,1);
    if(gruppe) {
      // Lokaler Ursprung der Karte an der unteren Kante bleibt auf dem Holz.
      bueschel.setX(i,1);
      lage.scale(mass);
      for(let j=0;j<3;j++) lage.elements[12+j]+=y[j]*(BUESCHEL-1)*.5;
    }
    netz.setMatrixAt(i,lage);
    netz.setColorAt(i,ton.set(farbe));
  });
  blendeFerne(material,78,100);
  netz.receiveShadow=true;
  return netz;
}

function gebuesch(haut:Blockhaut,art:'hasel'|'hartriegel') {
  const gruppen=haut.straeucher.filter(p=>p.art===art);
  // Haselausschlag und seitlich verzweigte Hartriegelruten, beide mit
  // Wind und Zweigatlas des regionalen Bestands. Die Geometrie ist 1 m hoch.
  const variante=STRAUCH_BEGINN+(art==='hasel' ? 0 : 4);
  const netz=new T.InstancedMesh(landschaftsStrauchGeometrie(variante,'mittel'),
    hofStrauchMaterial(variante),gruppen.length);
  const lage=new T.Matrix4(), mass=new T.Vector3();
  gruppen.forEach(({winkel,hoehe,ort},i)=>{
    netz.setMatrixAt(i,lage.makeRotationY(winkel).scale(mass.setScalar(hoehe)).setPosition(...ort));
  });
  netz.receiveShadow=true;
  return netz;
}

export function baueBlockhaut(haut:Blockhaut,licht:Licht,hoehen?:Uint8Array) {
  const g=blockputz(haut,hoehen);
  const laub=ranknetz(haut,licht,true), holz=ranknetz(haut,licht,false);
  const schatten=laubschatten(g,laub);
  const {putz,kern,pfanne,wulst}=kalkputz(schatten);
  const wand=new T.Mesh(g,licht(putz));
  const hasel=gebuesch(haut,'hasel'), hartriegel=gebuesch(haut,'hartriegel');
  // Das Aufmaß hat alle Öffnungen. Schutt, Schollen und Putzrelief
  // gehören nur ins Farbbild, auch nach dem Laden der Höhenkarte.
  const huelle=schattenhuelle('Schatten 1709',haut.position.concat(haut.laibungen?.position??[]));
  wand.add(huelle);
  wand.receiveShadow=true;
  let aktiv=true;
  // Bis zum Eintreffen der CPU-Höhen bleiben die Wandfelder geschlossen.
  if(!hoehen) void ladePutzhoehen().then(daten=>{
    if(!aktiv) return;
    wand.geometry=blockputz(haut,daten);
    g.dispose();
  }).catch(fehler=>console.warn('Block bleibt ohne Putzausbrüche',fehler));
  const gruppe=new T.Group().add(wand,laub,holz,hasel,hartriegel);
  return {gruppe,haut,abstand(d:number) {
    // Nach dem Ausblenden des Laubs auch die Instanzarbeit sparen.
    laub.visible=holz.visible=d<106 && laub.count>0;
  },freigeben() {
    aktiv=false;
    gruppe.removeFromParent();
    huelle.geometry.dispose();
    huelle.material.dispose();
    // Die Strauchformen und ihr Windmaterial gehören dem geteilten Bestand.
    for(const netz of [laub,holz,hasel,hartriegel]) netz.dispose();
    for(const netz of [laub,holz,wand]) {
      netz.geometry.dispose();
      netz.material.map?.dispose();
      netz.material.normalMap?.dispose();
      netz.material.dispose();
    }
    kern.dispose();
    pfanne.dispose();
    wulst.dispose();
    schatten.feld.dispose();
  }};
}
