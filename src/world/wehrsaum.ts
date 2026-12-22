/** D568. Seggen und trockenes Vorjahresgras am wechselnden Wasserstand.
 * Die Halme stehen in Gruppen entlang der Böschung. Die Mitte der Kiesbank
 * bleibt an den stärker ausgespülten Stellen offen. */
import * as THREE from 'three';
import { deinterleaveGeometry, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uferauswahl } from './ufersicht.js';
import { mulberry } from './props.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { Bandsatz } from './baender.js';
import type { Bauwerk } from './bauwerke.js';

export function setzeUferfarn(o: THREE.Mesh, bau: Bauwerk, feld: HoehenFeld) {
  const box = new THREE.Box3().setFromObject(o,true), mitte = box.getCenter(new THREE.Vector3());
  const x = mitte.x + bau.ursprung.x, z = mitte.z + bau.ursprung.z;
  const ufer = feld.wehrbett?.profil(x,z);
  if (!ufer || !o.parent) return;
  const seite = ufer.u < ufer.mitte ? -1 : 1;
  const neu = z + seite*Math.max(0,.84-ufer.rand);
  const fuss = hoeheAufFlaeche(feld,x,neu);
  const delta = new THREE.Vector3(0,fuss-.085-bau.h0-box.min.y,neu-z);
  const invers = o.parent.matrixWorld.clone().invert();
  o.position.add(delta.applyMatrix4(invers).sub(new THREE.Vector3().setFromMatrixPosition(invers)));
  o.updateMatrix();
}

/** D575. Nur statische Geschwister mit einheitlichem Material. Der GLB
 * speichert die Position pro Pflanze normalisiert, daher vor dem Versatz
 * nach Float32 entpacken. Farben, Himmelslicht und Normalen bleiben gepackt. */
export function buendeleUferfarne(eltern: THREE.Object3D): THREE.BufferGeometry | undefined {
  const farne = eltern.children.filter((o): o is THREE.Mesh =>
    o instanceof THREE.Mesh && /^Farn\d+$/.test(o.name));
  if (farne.length < 2) return;
  const basis = farne[0];
  if (Array.isArray(basis.material) || farne.some(o => o.material !== basis.material ||
      o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh || !o.visible || o.children.length ||
      o.quaternion.w !== 1 || o.scale.x <= 0 || o.scale.y !== o.scale.x || o.scale.z !== o.scale.x ||
      !o.matrixAutoUpdate || o.layers.mask !== basis.layers.mask || o.renderOrder !== basis.renderOrder ||
      !o.geometry.index || o.geometry.morphAttributes.position || o.geometry.drawRange.count !== Infinity)) return;
  const teile = farne.map(o => {
    o.updateMatrix();
    const g = o.geometry.clone();
    const p = g.getAttribute('position');
    const ort = new THREE.Float32BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i=0; i<p.count; i++) ort.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i));
    g.setAttribute('position', ort.applyMatrix4(o.matrix));
    deinterleaveGeometry(g);
    return g;
  });
  const gesamt = mergeGeometries(teile, false);
  if (!gesamt) return;
  basis.geometry = gesamt;
  basis.position.setScalar(0);
  basis.scale.setScalar(1);
  basis.updateMatrix();
  eltern.remove(...farne.slice(1));
  return gesamt;
}

const SEGGEN_LOD = typeof location === 'undefined' || new URLSearchParams(location.search).get('seggenlod') !== '0';

export function baueWehrsaum(feld: HoehenFeld, baeche: Bandsatz['baeche'], lod = SEGGEN_LOD,
  hauptpass: (blick: THREE.Camera) => boolean = () => true) {
  const bett = feld.wehrbett!;
  const zufall = mulberry(948321);
  const pos: number[] = [], ton: number[] = [], index: number[] = [];
  for (let i=0;i<17;i++) {
    const winkel = i*2.39996, b = .018+.031*zufall();
    const x = Math.cos(winkel), z = Math.sin(winkel);
    const h = .46+.54*zufall(), radius = zufall()*.17, bogen = .13+.62*zufall();
    const trocken = zufall()<.19;
    const k = pos.length/3;
    for (const [t,q] of [[0,-1],[0,1],[.56,-.56],[.56,.56],[1,0]]) {
      const r = radius+(.17*t+.83*t*t)*bogen;
      pos.push(r*x+b*q*z,h*(t-.33*t*t*t*bogen)-.12,r*z-b*q*x);
      const hell = (.31+.93*t)*(.77+.31*zufall());
      if (trocken) ton.push(.29*hell,.20*hell,.093*hell);
      else ton.push(.15*hell,.205*hell,.061*hell);
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(ton,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // D569. Die beiden Knickpunkte laufen zwischen 15 und 30 m bis in
  // die Spitze. Die letzten zwei Dreiecke jedes Halms haben dann Fläche
  // null. Auch Farbe, Normale und Wind stimmen am Wechsel exakt überein.
  const fernGeo = geo.clone();
  const fernIndex: number[] = [];
  for (let k=0;k<pos.length/3;k+=5) fernIndex.push(k,k+1,k+4);
  fernGeo.setIndex(fernIndex);
  for (const [attribut,ziel] of [['position','aFernOrt'],['normal','aFernNormale'],['color','aFernTon']]) {
    const werte = geo.getAttribute(attribut).clone();
    for (let k=0;k<werte.count;k+=5) {
      werte.copyAt(k+2,werte,k+4);
      werte.copyAt(k+3,werte,k+4);
    }
    geo.setAttribute(ziel,werte);
  }
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.94});
  const zeit = {value:0};
  function wind(material: THREE.MeshStandardMaterial, biege: boolean) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uWehrZeit = zeit;
      if (biege) {
        shader.vertexShader = 'attribute vec3 aFernOrt, aFernNormale, aFernTon;\n' + shader.vertexShader
          .replace('#include <color_vertex>', `
            #include <color_vertex>
            float streckung = smoothstep(15.,30.,distance(instanceMatrix[3].xz,cameraPosition.xz));
            vColor.rgb = mix(vColor.rgb,aFernTon*instanceColor,streckung);`)
          .replace('#include <beginnormal_vertex>', `
            #include <beginnormal_vertex>
            objectNormal = mix(objectNormal,aFernNormale,streckung);`);
      }
      shader.vertexShader = 'uniform float uWehrZeit;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${biege ? 'transformed = mix(transformed,aFernOrt,streckung);' : ''}
        vec3 fuss = instanceMatrix[3].xyz;
        float neigung = max(0.,transformed.y);
        transformed.xz += vec2(.084,.035)*neigung*neigung*sin(dot(fuss.xz,vec2(.52,.26))-uWehrZeit*1.72);
        transformed.y -= smoothstep(67.,90.,distance(fuss.xz,cameraPosition.xz))*1.4;`);
    };
    material.customProgramCacheKey = ()=>biege ? 'wehrseggen-bogen' : 'wehrseggen-1';
  }
  const nahMat = mat.clone();
  wind(mat,false);
  wind(nahMat,true);
  const halme: number[][] = [];
  for (const liste of baeche.values()) for (const b of liste) {
    if (!bett.profil(b.ax,b.az)) continue;
    for (const seite of [-1,1]) {
      const zuf = mulberry(Math.floor(1217*b.ax+1348*b.az+seite*45));
      for (let insel=0;insel<3;insel++) {
        const ort = zuf(), tiefe = .04+.9*zuf();
        const deckung = .56+.44*Math.sin(b.ax*.67 + b.az*1.27 + seite*4 + ort);
        const groesse = .21 + zuf()*.48;
        for (let j=0;j<20*deckung;j++) {
          const t = ort+(zuf()+zuf()-1)*.52;
          const x = b.ax+t*(b.bx-b.ax), achse = b.az+t*(b.bz-b.az);
          const p = bett.profil(x,achse);
          if (!p) continue;
          const z = achse+p.mitte+seite*(p.halb+tiefe+.84*(zuf()+zuf()-1));
          const u = bett.profil(x,z);
          if (!u || u.rand<-.08 || u.einfluss<.8) continue;
          const y = hoeheAufFlaeche(feld,x,z);
          if (y<u.pegel-.04 || y>u.pegel+.94) continue;
          // Im neuen Zulauf am frisch angeschnittenen Prallufer bleibt der Steilhang
          // oberhalb der Wasserlinie offen. Horste sitzen in den Nischen.
          const innen = x<1066 ? hoeheAufFlaeche(feld,x,z-.26*seite) : y;
          if (y-innen>.16 && u.rand>.12) continue;
          halme.push([x,y,z,groesse*(.49+.66*zuf()),zuf()*6.28,.52+.48*zuf()]);
        }
      }
    }
  }
  const netz = new THREE.InstancedMesh(geo,mat,halme.length);
  const hilfe = new THREE.Object3D(), farbe = new THREE.Color();
  halme.forEach(([x,y,z,h,a,f],i)=>{
    hilfe.position.set(x,y,z);
    hilfe.rotation.y = a;
    hilfe.scale.set(h*.73,h,h*.73);
    hilfe.updateMatrix();
    netz.setMatrixAt(i,hilfe.matrix);
    netz.setColorAt(i,farbe.setRGB(f,f,.88*f));
  });
  netz.receiveShadow = true;
  netz.name = 'Wehrseggen';
  netz.computeBoundingSphere();
  const gruppe = new THREE.Group();
  function stufe(g:THREE.BufferGeometry,m:THREE.MeshStandardMaterial) {
    const teil = new THREE.InstancedMesh(g,m,halme.length);
    teil.name = netz.name;
    teil.receiveShadow = true;
    teil.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    teil.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(halme.length*3),3)
      .setUsage(THREE.DynamicDrawUsage);
    teil.boundingSphere = netz.boundingSphere!.clone();
    teil.boundingSphere.radius += 1.5;
    teil.count = 0;
    // Beim Start am Wehr ist die Nahstufe noch leer. Ihr erster Aufruf
    // muss schon während des Ladens erfolgen, sonst stockt der erste Gang.
    // Mit count=0 bindet Three das Programm ohne sichtbare Dreiecke.
    teil.frustumCulled = false;
    teil.onAfterRender = (_gl, szene, blick) => {
      if (szene.overrideMaterial || !hauptpass(blick)) return;
      teil.frustumCulled = true;
      teil.visible = teil.count > 0;
      teil.onAfterRender = THREE.Object3D.prototype.onAfterRender;
    };
    return teil;
  }
  const nah = stufe(geo,nahMat), fern = stufe(fernGeo,mat);
  const filtern = typeof location!=='undefined' && new URLSearchParams(location.search).get('ziel')==='stauwehr'
    && new URLSearchParams(location.search).get('ufersicht')!=='0';
  const nahsicht = filtern && uferauswahl(nah,1.4,.11);
  const fernsicht = filtern && uferauswahl(fern,1.4,.11);
  if (lod) gruppe.add(nah,fern);
  else gruppe.add(netz);
  let altX = Infinity, altZ = Infinity;
  function aktualisiere(x:number,z:number) {
    gruppe.visible = Math.abs(x-1116)<159 && Math.abs(z-853)<135;
    if (!gruppe.visible || !lod || (x-altX)**2+(z-altZ)**2 < .5**2) return;
    altX=x; altZ=z;
    nah.count = fern.count = 0;
    // 50 cm Reserve bis zur nächsten Sortierung. Die Spiegelkamera
    // ändert nur die Höhe. Beide Kameras nutzen denselben Instanzpuffer.
    const matrix = netz.instanceMatrix.array;
    for (let i=0;i<netz.count;i++) {
      const d2 = (matrix[16*i+12]-x)**2+(matrix[16*i+14]-z)**2;
      if (d2>90.5**2) continue;
      const teil = d2<30.5**2 ? nah : fern;
      teil.instanceMatrix.copyAt(teil.count,netz.instanceMatrix,i);
      teil.instanceColor!.copyAt(teil.count,netz.instanceColor!,i);
      teil.count++;
    }
    if (nahsicht && fernsicht) { nahsicht(); fernsicht(); }
    for (const teil of [nah,fern]) {
      teil.visible = teil.count>0 || !teil.frustumCulled;
      teil.instanceMatrix.needsUpdate = true;
      teil.instanceColor!.needsUpdate = true;
    }
  }
  return {netz, gruppe, zeit, aktualisiere, entsorge(){
    nah.dispose(); fern.dispose(); netz.dispose();
    mat.dispose(); nahMat.dispose(); geo.dispose(); fernGeo.dispose();
  }};
}
