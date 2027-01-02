/** D570. Freigespülte Wurzeln ragen aus dem Steilufer. Auf der Kiesbank
 * bleibt Hochwasserholz schräg zur Fließrichtung hängen. */
import * as THREE from 'three';
import type { Bandsatz } from './baender.js';
import { uferlage } from './bachbett.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';
import { riegelholz } from './riegelholz.js';

type Gruppe = {
  fuss: THREE.Vector3;
  wurzel: boolean;
  teile: { matrix: THREE.Matrix4; farbe: THREE.Color }[];
};

export function uferholzLagen(feld: HoehenFeld, baeche: Bandsatz['baeche']) {
  const gruppen: Gruppe[] = [];
  const hoch = new THREE.Vector3(0,1,0);
  for (const liste of baeche.values()) for (const b of liste) {
    if (b.graben || b.fall) continue;
    const dx = b.bx-b.ax, dz = b.bz-b.az;
    const laenge = Math.hypot(dx,dz);
    if (laenge<.6) continue;
    const st = feld.bachbett?.stueck(b.ax+dx*.5,b.az+dz*.5);
    const zuf = mulberry(Math.floor(199711*b.ax+13487*b.az));
    const t = .25+.5*zuf();
    const ax = b.ax+t*dx, az = b.az+t*dz;
    const wehr = feld.wehrbett?.profil(ax,az);
    if (!wehr && !st) continue;
    if (zuf()>laenge/(wehr ? 8 : 8.5)) continue;
    const seite = zuf()<.5 ? -1 : 1;
    const ort = st ? uferlage(st,t,seite,0) : {x:ax,z:az+wehr!.mitte+seite*wehr!.halb};
    const profil = wehr ? feld.wehrbett!.profil : feld.bachbett!.profil;
    const tx = dx/laenge, tz = dz/laenge;
    // Von der rechnerischen Kante auf die tatsächliche Wasserlinie gehen.
    const nx = -tz*seite, nz = tx*seite;
    for (let i=0;i<3;i++) {
      const p = profil(ort.x,ort.z);
      if (!p) break;
      ort.x -= p.rand*nx;
      ort.z -= p.rand*nz;
    }
    const p = profil(ort.x,ort.z);
    if (!p || p.gewicht<.78 || Math.abs(p.rand)>.12) continue;
    function punkt(langs:number, quer:number, hub:number) {
      const x=ort.x+langs*tx+quer*nx, z=ort.z+langs*tz+quer*nz;
      return new THREE.Vector3(x,hoeheAufFlaeche(feld,x,z)+hub,z);
    }
    const wurzel = punkt(0,.65,0).y-p.pegel>.32;
    const fuss = punkt(0,wurzel ? .6 : .12+.21*zuf(),0);
    const ufer = profil(fuss.x,fuss.z);
    if (!ufer || ufer.rand<.035 || ufer.gewicht<.45 || fuss.y<ufer.pegel-.04 || fuss.y>ufer.pegel+.86) continue;
    if (gruppen.some(g=>g.fuss.distanceToSquared(fuss)<4**2)) continue;
    const teile: Gruppe['teile'] = [];
    const pegel = p.pegel;
    const ton = new THREE.Color(wurzel ? '#645040' : '#987b5c').multiplyScalar(.67+.53*zuf());
    // Leicht überlappende Segmente schließen auch den Knick am Astansatz.
    function ast(a:THREE.Vector3,b:THREE.Vector3,r:number) {
      const v = b.clone().sub(a);
      const h = v.length();
      if (h<.002) return;
      const dreh = new THREE.Quaternion().setFromUnitVectors(hoch,v.normalize());
      const mass = new THREE.Vector3(r,h+r*.94,r*.9);
      const matrix = new THREE.Matrix4().compose(a.clone().lerp(b,.5),dreh,mass);
      const farbe = ton.clone().multiplyScalar((.85+zuf()*.25)*(a.y<pegel+.08 ? .66 : 1));
      teile.push({matrix,farbe});
    }
    if (wurzel) {
      const hals = fuss.clone().add(new THREE.Vector3(-nx*.23,.09+zuf()*.09,-nz*.23));
      ast(fuss,hals,.135);
      const n = 3+Math.floor(zuf()*3);
      for (let j=0;j<n;j++) {
        const s = ((j+zuf())/n-.5)*2.65;
        const r = .035+.048*zuf();
        const ende = punkt(s,.36*zuf()-.08,-.05);
        const knie = hals.clone().lerp(ende,.33+zuf()*.25);
        knie.y += .05+zuf()*.15;
        const knick = knie.clone().lerp(ende,.56);
        knick.x -= nx*.115; knick.z -= nz*.115;
        ast(hals,knie,r); ast(knie,knick,r*.72); ast(knick,ende,r*.44);
        ast(knie,punkt(s*.67+zuf()*.46-.23,.16+zuf()*.24,-.025),r*.32);
      }
    } else {
      const breit = .065+.08*zuf();
      const anfang = fuss.clone();
      anfang.y += breit*.41;
      const lang = (zuf()>.35 ? 1 : -1)*(.93+1.48*zuf());
      const ende = punkt(lang,.43*zuf()-.17,.04);
      // Ein losgerissener Ast liegt auf zwei Auflagern. In tiefen Gumpen
      // begrenzt der Pegel den Durchhang des schwimmenden Endes.
      ende.y = Math.max(ende.y,p.pegel-.025);
      if (Math.abs(ende.y-anfang.y)>.62) continue;
      const gabel = anfang.clone().lerp(ende,.38+.32*zuf());
      gabel.y += .05+.14*zuf();
      ast(anfang,gabel,breit); ast(gabel,ende,breit*.77);
      const bruch = gabel.clone().lerp(ende,.54);
      bruch.x -= nx*.24; bruch.z -= nz*.24; bruch.y += .1+.35*zuf();
      ast(gabel,bruch,breit*.39);
      for (let j=0;j<4;j++) {
        const s = -(zuf()+.14)*lang*.34;
        const sporn = punkt(s,.6*zuf()-.05,0);
        sporn.y = anfang.y+.39*zuf();
        ast(anfang,sporn,breit*(.14+.26*zuf()));
      }
      const begleiter = punkt(-lang*.22,.33,.02);
      ast(begleiter,punkt(.78*lang,.4,.018),.019+.026*zuf());
    }
    gruppen.push({fuss,wurzel,teile});
  }
  gruppen.push(...riegelholz(feld));
  return gruppen;
}

/** D1788: Steckt ein Ast in der Wehrmauer oder käme auf ihrer Talseite heraus? Die Haufen gehören zum alten Erdriegel, der in der Mauer verschwunden ist. */
export function inWehrmauer(feld: HoehenFeld): ((stueck: THREE.Matrix4) => boolean) | undefined {
  const plan = feld.staubecken?.plan, W = plan?.wehr; if (!plan || !W) return;
  const X = plan.damm.linie[0]![0], vorn = X - W.dick / 2 - W.anlauf * .6;
  return ({ elements: e }) => { const r = Math.hypot(e[0], e[1], e[2]), x = e[12] + Math.abs(e[4]) / 2 + r, hinten = e[12] - Math.abs(e[4]) / 2 - r; return x > vorn && hinten < X + 3 && e[14] > W.nord - 1 && e[14] < W.sued + 1; };
}
/** `gesperrt`: Haufen, von denen ein Stück dort läge, entfallen ganz (D1786: Hütte am Wehr). `fort`: einzelne Stücke, die entfallen. */
export function baueUferholz(feld: HoehenFeld, baeche: Bandsatz['baeche'], gesperrt?: (x: number, z: number) => boolean, fort?: (stueck: THREE.Matrix4) => boolean) {
  const alle = uferholzLagen(feld,baeche);
  const frei = gesperrt ? alle.filter(g => !g.teile.some(t => gesperrt(t.matrix.elements[12], t.matrix.elements[14]))) : alle;
  const gruppen = fort ? frei.map(g => ({ ...g, teile: g.teile.filter(t => !fort(t.matrix)) })) : frei;
  const form = new THREE.CylinderGeometry(.69,1,1,7);
  const pos = form.getAttribute('position');
  const farben = [];
  for (let i=0;i<pos.count;i++) {
    const k = Math.round(Math.atan2(pos.getX(i),pos.getZ(i))*7/(2*Math.PI));
    const hell = i<16 ? .78+.23*Math.cos(k*2) : 1.48;
    const r = 1+.115*Math.sin(k*3.1+pos.getY(i)*2);
    pos.setXYZ(i,pos.getX(i)*r,pos.getY(i)+.026*Math.sin(k*4),pos.getZ(i)*r);
    farben.push(hell,hell,hell);
  }
  form.setAttribute('color',new THREE.Float32BufferAttribute(farben,3));
  const haut = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const anzahl = gruppen.reduce((n,g)=>n+g.teile.length,0);
  const netz = new THREE.InstancedMesh(form,haut,Math.max(1,anzahl));
  netz.receiveShadow = true;
  netz.name = 'Uferholz';
  netz.count = 0;
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1,anzahl)*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  let altX = Infinity, altZ = Infinity;
  const hilfe = new THREE.Matrix4(), mass = new THREE.Vector3();
  function aktualisiere(x:number,z:number) {
    if ((x-altX)**2+(z-altZ)**2<1) return;
    altX=x; altZ=z;
    netz.count=0;
    for (const g of gruppen) {
      const d2=(x-g.fuss.x)**2+(z-g.fuss.z)**2;
      if (d2>=88**2) continue;
      // Im Fernbereich nur den Querschnitt verjüngen, damit die
      // Anschlüsse der Astgabeln und der Bodenkontakt erhalten bleiben.
      const k=1-THREE.MathUtils.smoothstep(Math.sqrt(d2),54,88);
      mass.set(k,1,k);
      for (const teil of g.teile) {
        netz.setMatrixAt(netz.count,hilfe.copy(teil.matrix).scale(mass));
        netz.setColorAt(netz.count++,teil.farbe);
      }
    }
    netz.visible = netz.count>0;
    for (const a of [netz.instanceMatrix,netz.instanceColor!]) {
      a.clearUpdateRanges();
      if (netz.count) a.addUpdateRange(0,netz.count*a.itemSize);
      a.needsUpdate = true;
    }
    netz.computeBoundingSphere();
  }
  return {netz,aktualisiere,entsorge(){netz.dispose(); form.dispose(); haut.dispose();}};
}
