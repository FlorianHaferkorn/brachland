/** D1635 · Wohnblock 1709. Geschlossene Wandfelder und Pfannen teilen
 * ein Netz, Zweige, Blattspreiten und Straucharten eigene Instanzen. Der Rohbau bleibt im Hauspuffer. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { blendeFerne } from './Dorfpfannen.js';
import { ladeBild } from '../world/bildspeicher.js';
import { landschaftsStrauchGeometrie, hofStrauchMaterial } from '../world/hofstrauch.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import type { Blockhaut } from '../world/dorfteil.js';

type Licht = (m:T.MeshStandardMaterial)=>T.MeshStandardMaterial;

function kalkputz() {
  const fotos=daten.muster.fotos;
  // Den geschlossenen, mattgrauen Grundkörper auch bei fehlender Karte
  // beibehalten. Erst mit vollständigem Satz auf den Fotoauftrag gehen.
  const bereit={value:false};
  const normalScale=new T.Vector2(0,0);
  const dachBereit={value:false};
  let geladen=0, dachGeladen=0;
  const karte=(name:string,art='Diffuse')=>{
    const t=ladeBild(`/material/dorf-1684-${name}-${art}.webp`,()=>{
      if(name===fotos.pfanne) {
        dachBereit.value=++dachGeladen===2;
        return;
      }
      if(++geladen===3) {
        bereit.value=true;
        normalScale.setScalar(.65);
      }
    });
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(art==='Diffuse') {
      t.colorSpace=T.SRGBColorSpace;
      t.anisotropy=4;
    }
    return t;
  };
  const kern=karte(fotos.unterputz), relief=karte(fotos.putz,'nor_gl');
  const pfanne=karte(fotos.pfanne), wulst=karte(fotos.pfanne,'nor_gl');
  const putz=new T.MeshStandardMaterial({map:karte(fotos.putz), normalMap:relief,
    roughness:.92});
  putz.normalScale=normalScale;
  putz.customProgramCacheKey=()=>'block-1709';
  putz.onBeforeCompile=sh=>{
    sh.uniforms.uUnterputz={value:kern};
    sh.uniforms.uPutzBereit=bereit;
    sh.uniforms.uPfanne={value:pfanne};
    sh.uniforms.uWulst={value:wulst};
    sh.uniforms.uDachBereit=dachBereit;
    // 16 Spalten und 13 Reihen im Foto, Maße wie in Musterdach.
    const mass=daten.pfanne;
    sh.uniforms.uDeckmass={value:new T.Vector2(16*mass.breiteM,13*mass.schrittM)};
    sh.vertexShader='attribute float nass; varying float vNass, vDach; uniform vec2 uDeckmass;\n'+sh.vertexShader.replace(
      '#include <uv_vertex>', `#include <uv_vertex>
      vNass=nass; vDach=step(.65,normal.y);
      vNormalMapUv/=vDach>.5 ? uDeckmass : vec2(3.2);`);
    sh.fragmentShader=`uniform bool uPutzBereit, uDachBereit;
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
      // Dieselben 3,2 und 2,1 m wie an der Halle. Das Wasser läuft an
      // einzelnen Lecks unter der Traufe und unter den Bankenden ab.
      vec2 p=vMapUv;
      vec2 ablauf=vec2(p.x*1.7+.036*sin(p.y*6.),p.y*.28);
      vec3 kalk=texture2D(map,p/3.2).rgb;
      vec3 grau=texture2D(uUnterputz,p/2.1+vec2(.37,.84)).rgb;
      float spur=texture2D(uUnterputz,ablauf).g;
      float feld=.5+.24*sin(.91*p.x+.58*p.y)+.24*cos(1.38*p.x-.81*p.y);
      float feuchte=clamp(vNass*(.62+1.35*spur)+.14*feld,0.,1.);
      float ausbruch=smoothstep(.71,.81,feuchte+.33*(grau.r-.26));
      kalk=mix(kalk,texture2D(map,p/3.2+vec2(.45,.23)).rgb,feld);
      vec3 grund=mix(kalk*vec3(.63,.59,.51),grau*vec3(.68,.66,.60),ausbruch);
      diffuseColor.rgb*=uPutzBereit ? grund*(1.-.44*feuchte-.16*feld) : vec3(.24,.205,.165);
      }
    `).replace('#include <normal_fragment_maps>',`
      if(vDach>.5) {
        vec3 profil=texture2D(uWulst,vNormalMapUv).xyz*2.-1.;
        if(uDachBereit) normal=normalize(tbn*profil);
      } else {
        #include <normal_fragment_maps>
      }
    `);
  };
  return {putz,kern,pfanne,wulst};
}

/** Gelappte Einzelblätter. Die Breite der Spreite im Verhältnis zur Länge
 * trennt Efeu und Wein. Die Faltung an der Mittelrippe ist nur eine Tönung. */
function blattmaterial() {
  const m=new T.MeshStandardMaterial({roughness:.83,side:T.DoubleSide});
  m.customProgramCacheKey=()=>'einzelblatt-1709';
  m.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 vSpreite;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      vSpreite=vec3(uv,step(.9*length(instanceMatrix[1].xyz),length(instanceMatrix[0].xyz)));`);
    sh.fragmentShader='varying vec3 vSpreite;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
      float quer=abs(vSpreite.x-.5)*2., hoch=vSpreite.y;
      float lappen=max(1.-abs(hoch-.29)*2.65,.85-abs(hoch-.61)*3.2);
      float rand=max((1.-hoch)*.83,lappen);
      rand=mix(rand, max(1.-abs(hoch-.43)*1.76,rand),vSpreite.z);
      if(quer>rand || hoch<.15*quer) discard;
      diffuseColor.rgb*=.87+.22*hoch+.14*step(.5,vSpreite.x)+.13*(1.-smoothstep(.0,.055,quer));`)
      // D1088: Durchlicht im indirekten Anteil, kein Eigenlicht.
      .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vec3(1.80, 1.95, 1.40);`);
  };
  return m;
}

function ranknetz(haut:Blockhaut,licht:Licht,blatt:boolean) {
  const teile=haut.ranken.filter(t=>t.form===(blatt ? 'blatt' : 'rohr'));
  const geometrie=blatt ? new T.PlaneGeometry() : new T.CylinderGeometry(.41,.5,1,3,1,true);
  const material=blatt ? blattmaterial() : new T.MeshStandardMaterial({roughness:.92});
  const netz=new T.InstancedMesh(geometrie,licht(material),teile.length);
  const lage=new T.Matrix4(), ton=new T.Color();
  teile.forEach(({ort,x,y,z,farbe},i)=>{
    lage.set(x[0],y[0],z[0],ort[0], x[1],y[1],z[1],ort[1], x[2],y[2],z[2],ort[2], 0,0,0,1);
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

export function baueBlockhaut(haut:Blockhaut,licht:Licht) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(haut.position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(haut.uv,2));
  g.setAttribute('nass',new T.Float32BufferAttribute(haut.nass,1));
  g.computeVertexNormals();
  const {putz,kern,pfanne,wulst}=kalkputz();
  const wand=new T.Mesh(g,licht(putz)), laub=ranknetz(haut,licht,true), holz=ranknetz(haut,licht,false);
  const hasel=gebuesch(haut,'hasel'), hartriegel=gebuesch(haut,'hartriegel');
  wand.castShadow=wand.receiveShadow=true;
  const gruppe=new T.Group().add(wand,laub,holz,hasel,hartriegel);
  return {gruppe,haut,abstand(d:number) {
    // Nach dem Ausblenden der Einzelblätter auch die Instanzarbeit sparen.
    laub.visible=holz.visible=d<106;
  },freigeben() {
    gruppe.removeFromParent();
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
  }};
}
