/** Gestein in Handgröße. Rundes Geschiebe bleibt am Wasser, Scherben liegen am
 * felsigen Hang, im Wald schauen meist nur die Rücken der Lesesteine heraus. */
import * as THREE from 'three';
import { uferauswahl } from './ufersicht.js';
import { uferlage } from './bachbett.js';
import type { Bandsatz } from './baender.js';
import { mulberry, type PropInstanz } from './props.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { WEHRZIEL_AN } from './echt.js';
import { trittnetz } from './trittflaeche.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { nassesGeroll } from './felsoberflaeche.js';
import { kiesanteil } from './wehrumgebung.js';

export interface SaumInstanz {
  art: number;
  x: number;
  y: number;
  z: number;
  winkel: number;
  breite: number;
  hoehe: number;
  tiefe: number;
}
const ZELLE = 32;
export const saumZelle = (x: number, z: number) => Math.floor(x / ZELLE) + ',' + Math.floor(z / ZELLE);
export function lesesteine(props: readonly PropInstanz[], feld: HoehenFeld, baeche?: Bandsatz['baeche']) {
  const zellen = new Map<string, SaumInstanz[]>();
  const bank = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined;
  function setze(stein: SaumInstanz) {
    // Im ausgeräumten Bett ersetzt die sortierte Fracht die Ufertrauben.
    if (bank && stein.x > 1087 && stein.x < 1109 && kiesanteil(bank,stein.x,stein.z) > .1) return;
    const id = saumZelle(stein.x, stein.z);
    const liste = zellen.get(id);
    if (liste) liste.push(stein);
    else zellen.set(id, [stein]);
  }
  for (const p of props) {
    if (p.art !== 'findling') continue;
    const [x, , z] = p.position;
    const saat = Math.imul(Math.round(x * 11), 2654435761) ^ Math.imul(Math.round(z * 13), 1597334677);
    const zufall = mulberry(saat);
    if (zufall() > 0.39) continue;
    const biom = feld.biom(x, z);
    if (!['wasser', 'wald', 'fels', 'gebuesch'].includes(biom) && feld.nass(x, z) < 0.14) continue;
    const nass = feld.nass(x, z) > 0.25 || biom === 'wasser';
    const art = nass ? 0 : biom === 'fels' ? 1 : 2;
    const richtung = zufall() * Math.PI * 2;
    const anzahl = 3 + Math.floor(zufall() * (nass ? 14 : 7));
    for (let i = 0; i < anzahl; i++) {
      const entlang = 0.65 + zufall() ** 1.25 * (nass ? 4.6 : 2.9),
        quer = (zufall() - 0.5) * (0.64 + entlang * 0.33);
      const a = x + Math.sin(richtung) * entlang + Math.cos(richtung) * quer;
      const b = z + Math.cos(richtung) * entlang - Math.sin(richtung) * quer;
      if (feld.wasserTiefe(a, b) > 0.14) continue;
      const breite = 0.055 + zufall() ** 1.65 * (nass ? 0.23 : 0.36);
      const hoehe = breite * (art === 1 ? 0.4 + zufall() * 0.4 : 0.27 + zufall() * 0.29);
      const y = hoeheAufFlaeche(feld, a, b);
      const stein = {
        art,
        x: a,
        y: y - hoehe * (art === 2 ? 0.22 : 0.06),
        z: b,
        winkel: richtung + (zufall() - 0.5) * 3.3,
        breite,
        hoehe,
        tiefe: breite * (0.48 + 0.45 * zufall()),
      };
      setze(stein);
    }
  }

  if (baeche)
    for (const teile of baeche.values())
      for (const b of teile) {
        if (b.fall || b.v2 - b.v1 < 2 || Math.hypot(b.nx, b.nz) < 1.45) continue;
        const wurf = mulberry(Math.imul(Math.round(b.ax * 19), 2654435761) ^ Math.round(b.az * 31));
        // Breite Kieszungen tragen dichte Gruppen von kleinen Steinen.
        // Tiefere Rinnen bleiben offen. Die Gruppe folgt dem modellierten Bett.
        if (feld.wehrbett?.profil(b.ax,b.az)) {
          for (const seite of [-1,1]) {
            const anzahl = 12+Math.floor(wurf()**2*66);
            const t0 = wurf();
            for (let i=0;i<anzahl;i++) {
              const t = t0+.39*(wurf()+wurf()-1);
              const x = b.ax+t*(b.bx-b.ax), achse = b.az+t*(b.bz-b.az);
              const p = feld.wehrbett.profil(x,achse);
              if (!p) continue;
              const abstand = (wurf()+wurf()-1)*1.32;
              const z = achse + p.mitte + seite*(p.halb+abstand);
              const ufer = feld.wehrbett.profil(x,z);
              if (!ufer || ufer.rand>.94 || ufer.einfluss<.5) continue;
              const breite = .07+.33*wurf()**3+(i===0?.34:0);
              const hoehe = breite*(.29+.22*wurf());
              if (p.pegel-ufer.boden > hoehe+.24) continue;
              setze({art:0, x,z, y:hoeheAufFlaeche(feld,x,z)-hoehe*.22,
                winkel:1.75+(wurf()-.5)*2.1, breite, hoehe, tiefe:breite*(.48+.44*wurf())});
            }
          }
          continue;
        }
        const st = feld.bachbett?.stueck((b.ax+b.bx)/2,(b.az+b.bz)/2);
        if (st && feld.bachbett) {
          const seite = st.a.bogen+st.b.bogen>0 ? -1 : 1;
          const ort = wurf(), menge = Math.floor(5+32*wurf()**2);
          for (let i=0;i<menge;i++) {
            const t = ort+(wurf()-wurf())*.56;
            if (t<0 || t>1) continue;
            const {x,z} = uferlage(st,t,seite,(wurf()-wurf())*1.35-.18);
            const p = feld.bachbett.profil(x,z);
            if (!p || p.gewicht<.55 || p.rand>.83 || p.rand<-.62) continue;
            const breite = .07+.32*wurf()**2+(i===0?.37:0);
            const hoehe = breite*(.32+.25*wurf());
            if (p.pegel-p.boden>hoehe+.19) continue;
            setze({art:0,x,z,breite,hoehe,tiefe:breite*(.48+.41*wurf()),
              winkel:Math.atan2(-st.dz,st.dx)+wurf()-.5,y:hoeheAufFlaeche(feld,x,z)-hoehe*.22});
          }
          continue;
        }
        if (wurf() > 0.23) continue;
        const dx = b.bx - b.ax,
          dz = b.bz - b.az,
          winkel = Math.atan2(dx, dz),
          seite = wurf() < 0.5 ? -1 : 1;
        const f = 0.24 + 0.52 * wurf(),
          x = b.ax + dx * f + b.nx * seite,
          z = b.az + dz * f + b.nz * seite;
        if (feld.biom(x, z) === 'moor' || feld.biom(x + 3, z) === 'moor') continue;
        for (let i = 0; i < 15; i++) {
          const entlang = (wurf() - 0.5) * 4.8,
            quer = (wurf() - 0.5) * (0.35 + 1.1 * (1 - Math.abs(entlang) / 2.4));
          const a = x + Math.sin(winkel) * entlang + Math.cos(winkel) * quer;
          const c = z + Math.cos(winkel) * entlang - Math.sin(winkel) * quer;
          const wassertiefe = feld.wasserTiefe(a, c);
          if (wassertiefe > 0.2 || (feld.trittweg?.deckung(a, c) ?? 0) > 0.2) continue;
          const groesse = 0.052 + wurf() ** 2 * 0.23,
            h = groesse * (0.31 + 0.22 * wurf());
          setze({
            art: 0,
            x: a,
            y: hoeheAufFlaeche(feld, a, c) - h * 0.14,
            z: c,
            winkel: winkel + (wurf() - 0.5) * 2.1,
            breite: groesse,
            hoehe: h,
            tiefe: groesse * (0.51 + 0.36 * wurf()),
          });
        }
      }
  return zellen;
}

/** Flussabrieb als Glättung der Scanform. Auch an den UV-Nähten hat
 * ein Ort nur eine Nachbarschaft. Die Karte selbst bleibt unberührt. */
function rundeKorn(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position'), index = g.index!;
  const orte = new Map<string,number>(), nachbarn: Set<number>[] = [];
  let punkte: THREE.Vector3[] = [];
  const ort = Array.from({length:pos.count},(_,i)=>{
    const v = new THREE.Vector3().fromBufferAttribute(pos,i), k = v.toArray().join(',');
    if (!orte.has(k)) { orte.set(k,punkte.length); punkte.push(v); nachbarn.push(new Set()); }
    return orte.get(k)!;
  });
  const ecken = Array.from(index.array,i=>ort[i]!);
  for (let i=0;i<ecken.length;i++) {
    const a = ecken[i]!, b = ecken[i%3===2 ? i-2 : i+1]!;
    nachbarn[a]!.add(b); nachbarn[b]!.add(a);
  }
  const kreuz = new THREE.Vector3();
  function volumen() {
    let v = 0;
    for (let i=0;i<ecken.length;i+=3)
      v += punkte[ecken[i]!]!.dot(kreuz.crossVectors(punkte[ecken[i+1]!]!,punkte[ecken[i+2]!]!));
    return Math.abs(v)/6;
  }
  const soll = volumen();
  // Kürzere Schritte auf der groben Fernstufe. Danach den Maßkasten
  // wiederherstellen und das eingeschlossene Volumen darin einpassen.
  for (let k=0;k<(index.count>500 ? 6 : 2);k++) {
    punkte = punkte.map((v,i)=>{
      const summe = new THREE.Vector3(), ring = nachbarn[i]!;
      for (const j of ring) summe.add(punkte[j]!);
      return ring.size ? summe.multiplyScalar(.5/ring.size).addScaledVector(v,.5) : v;
    });
  }
  const box = new THREE.Box3().setFromPoints(punkte);
  const mitte = box.getCenter(new THREE.Vector3()), mass = box.getSize(new THREE.Vector3());
  const form = punkte.map(v=>v.clone().sub(mitte).divide(mass));
  let a = -.9, b = .49;
  for (let k=0;k<16;k++) {
    const f = (a+b)/2, dehne = (x:number)=>x*(1+f*(1-4*x*x));
    form.forEach(({x,y,z},i)=>punkte[i]!.set(dehne(x),dehne(y),dehne(z)));
    if (volumen()<soll) a=f; else b=f;
  }
  const normale = punkte.map(()=>new THREE.Vector3()), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  for (let i=0;i<ecken.length;i+=3) {
    const a = ecken[i]!, b = ecken[i+1]!, c = ecken[i+2]!;
    kreuz.crossVectors(ab.subVectors(punkte[b]!,punkte[a]!),ac.subVectors(punkte[c]!,punkte[a]!));
    for (const j of [a,b,c]) normale[j]!.add(kreuz);
  }
  const n = g.getAttribute('normal');
  ort.forEach((j,i)=>{
    const v = punkte[j]!, u = normale[j]!.normalize();
    pos.setXYZ(i,v.x,v.y,v.z); n.setXYZ(i,u.x,u.y,u.z);
  });
  g.computeBoundingBox();
}

/** D1847. Die Knotentransformation enthält auch die Rückrechnung der
 * Quantisierung. Lange Achse in X, Mitte im Ursprung, Original-UV. */
export function wehrkorn(szene: THREE.Object3D, name: string) {
  const quelle = szene.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  quelle.updateWorldMatrix(true,false);
  const g = quelle.geometry, geo = new THREE.BufferGeometry();
  for (const art of ['position','normal','uv']) {
    const a = g.getAttribute(art), werte = new Float32Array(a.count*a.itemSize);
    for (let i=0;i<a.count;i++) for (let j=0;j<a.itemSize;j++) werte[i*a.itemSize+j]=a.getComponent(i,j);
    geo.setAttribute(art,new THREE.BufferAttribute(werte,a.itemSize));
  }
  geo.setIndex(g.index!.clone());
  geo.applyMatrix4(quelle.matrixWorld).center();
  const mass = geo.boundingBox!.getSize(new THREE.Vector3());
  geo.scale(1/mass.x,1/mass.y,1/mass.z);
  if (mass.z>mass.x) geo.rotateY(Math.PI/2);
  rundeKorn(geo);
  return { geo, stoff: quelle.material };
}

/** Je Scan Blöcke, Zuschlag und die ferne Kiesbank in drei Zügen.
 * Die Figur tritt auf dieselben Dreiecke wie in der Nahansicht. */
export function trittsteine(bau: import('./wehrziel.js').Wehrziel, szene: THREE.Object3D) {
  const feld = bau.feld, plan = feld.staubecken!.plan, { formen, fern, rundsteine } = plan.wehr!.ziel!.umgebung.steine;
  const tritt: THREE.BufferGeometry[] = [], netze: THREE.InstancedMesh[] = [];
  const gruppen = formen.map((nr,n)=>{
    const nah = wehrkorn(szene,'korn'+nr+'nah'), klein = wehrkorn(szene,'korn'+nr+'fern');
    const kies = wehrkorn(szene,'korn'+nr+'kies').geo;
    const material = nassesGeroll(nah.stoff);
    const bank = bau.rund.filter((_,i)=>i%formen.length===n).map(s=>({
      lage:new THREE.Matrix4().makeRotationY(s.winkel).scale(new THREE.Vector3(s.breite,s.hoehe,s.tiefe))
        .setPosition(s.x,s.y+s.hoehe/2,s.z),
      ort:new THREE.Vector3(s.x,s.y+s.hoehe/2,s.z)
    }));
    const gross: THREE.Matrix4[] = [], mittel: THREE.Matrix4[] = [];
    bau.lager.forEach((s,i)=>{
      if (i%formen.length!==n) return;
      const m = new THREE.Matrix4().makeRotationY(s.winkel).scale(new THREE.Vector3(s.breite,s.hoehe,s.tiefe))
        .setPosition(s.x,s.y+s.hoehe/2,s.z);
      const block = s.breite>=.30;
      (block ? gross : mittel).push(m);
      const hoch = s.y+s.hoehe-hoeheAufFlaeche(feld,s.x,s.z);
      if (hoch>.07 && hoch<.42 && (s.x<plan.damm.linie[0]![0]+1.7 || feld.wasserTiefe(s.x,s.z)<.45))
        tritt.push(trittnetz(block ? nah.geo : klein.geo,m));
    });
    const boden = mittel.length;
    // Einbindetiefe entlang der örtlichen Außenrichtung am gedrehten
    // Korn messen. Der Ursprung der Scanform ist nicht ihr Schwerpunkt.
    const pos = klein.geo.getAttribute('position'), v = new THREE.Vector3();
    bau.zuschlag.forEach(({lage,aussen,anteil},i)=>{
      if (i%formen.length!==n) return;
      const drehung = new THREE.Matrix3().setFromMatrix4(lage);
      let min = Infinity, max = -Infinity;
      for (let j=0;j<pos.count;j++) {
        const d = v.fromBufferAttribute(pos,j).applyMatrix3(drehung).dot(aussen);
        min = Math.min(min,d); max = Math.max(max,d);
      }
      const m = lage.clone();
      m.setPosition(v.setFromMatrixPosition(lage).addScaledVector(aussen,-min-anteil*(max-min)));
      mittel.push(m);
    });
    const schotter = bank.map(s=>s.lage);
    function instanzen(geo: THREE.BufferGeometry, lagen: THREE.Matrix4[]) {
      const o = new THREE.InstancedMesh(geo,material,lagen.length+(lagen===mittel ? bank.length : 0));
      o.count = lagen.length;
      lagen.forEach((m,i)=>{
        o.setMatrixAt(i,m);
        // Nur freies Geröll erhält den dunklen Kontakt zum Kies.
        o.setColorAt(i,new THREE.Color(lagen===mittel && i>=boden ? 0x000000 : lagen===gross ? 0xffffff : 0xff00ff));
      });
      o.receiveShadow = true;
      o.computeBoundingSphere();
      netze.push(o);
      return o;
    }
    const block = instanzen(nah.geo,gross);
    const vorne = instanzen(klein.geo,mittel), hinten = instanzen(kies,schotter);
    // Im Nahbereich zum Zuschlag umsortieren. Beide Hüllen enthalten
    // die ganze Bank, auch wenn gerade alle Steine dieselbe Stufe haben.
    vorne.boundingSphere!.union(hinten.boundingSphere!);
    const farbe = new THREE.Color(0xff00ff);
    for (let i=0;i<bank.length;i++) vorne.setColorAt(mittel.length+i,farbe);
    function verteile(p:THREE.Vector3) {
      vorne.count=mittel.length; hinten.count=0;
      for (const s of bank) {
        const ziel = s.ort.distanceToSquared(p)<rundsteine.fern**2 ? vorne : hinten;
        ziel.setMatrixAt(ziel.count++,s.lage);
      }
      vorne.instanceMatrix.needsUpdate = hinten.instanceMatrix.needsUpdate = true;
    }
    return { block, nah:nah.geo, klein:klein.geo, kies, material, verteile };
  });
  const lot = tritt.length ? [mergeGeometries(tritt)!] : [];
  tritt.forEach(g=>g.dispose());
  let imBett = false;
  const zuletzt = new THREE.Vector3(Infinity,0,0);
  return { netze, lot, aktualisiere(p: THREE.Vector3) {
    const d = Math.hypot(p.x-plan.damm.linie[0]![0],p.z-plan.wehr!.felder[1]!);
    if (d<30 ? zuletzt.distanceToSquared(p)>.25**2 : imBett) {
      imBett = d<30;
      for (const g of gruppen) g.verteile(p);
      zuletzt.copy(p);
    }
    for (const g of gruppen) g.block.geometry=d>fern ? g.klein : g.nah;
    for (const o of netze) o.visible=d<70;
  }, entsorge() {
    netze.forEach(o=>o.dispose());
    lot.forEach(g=>g.dispose());
    for (const g of gruppen) { g.nah.dispose(); g.klein.dispose(); g.kies.dispose(); g.material.dispose(); }
  } };
}
export function steinform(art: number, fern = false) {
  const zufall = mulberry(173801 + art),
    seiten = art === 1 ? 6 : 9;
  const pos: number[] = [],
    farbe: number[] = [],
    uv: number[] = [];
  const radien = Array.from({ length: seiten }, () => 0.83 + 0.28 * zufall());
  const ringe = (
    art === 1
      ? [
          [-0.26, 0.43],
          [0.06, 1],
          [0.71, 0.82],
          [0.9, 0.39],
        ]
      : [
          [-0.35, 0.45],
          [-0.04, 0.91],
          [0.41, 1],
          [0.78, 0.74],
          [0.96, 0.29],
        ]
  ).map(([y, r]) =>
    radien.map(
      (v, k) =>
        new THREE.Vector3(
          Math.cos((k * 2 * Math.PI) / seiten) * 0.5 * r * v,
          y + (zufall() - 0.5) * (art === 1 ? 0.17 : 0.09),
          Math.sin((k * 2 * Math.PI) / seiten) * 0.5 * r * v,
        ),
    ),
  );
  const spitze = new THREE.Vector3(0.025, 1, 0.04);
  if (fern) {
    // Gleiche Zufallsfolge und Dreiecksreihenfolge wie im Nahnetz. Je drei
    // Seiten schrumpfen auf zwei. Der oberste Ring wird zur Spitze.
    for (let h=0; h<ringe.length; h++) {
      const ring = ringe[h];
      if (h === 4) ring.fill(spitze);
      else for (let k=1; k<seiten; k+=3) {
        const mitte = ring[k].clone().lerp(ring[k+1],.5);
        mitte.x *= 1.06;
        mitte.z *= 1.06;
        ring[k] = ring[k+1] = mitte;
      }
    }
    for (const punkt of new Set(ringe[1])) punkt.y -= .15;
    ringe[0] = ringe[1];
  }
  function tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const oben = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z));
    const hell = 0.96 + zufall() * (art === 1 ? 0.1 : 0.035);
    for (const v of [a, b, c]) {
      pos.push(...v.toArray());
      uv.push((oben || Math.abs(n.z) > Math.abs(n.x) ? v.x : v.z) * 0.42, (oben ? v.z : v.y) * 0.42);
      const k = (0.61 + 0.28 * Math.max(0, v.y)) * hell;
      farbe.push(k * (art === 1 ? 1.06 : 0.98), k, k * (art === 2 ? 0.8 : 0.93));
    }
  }
  for (let k = 0; k < seiten; k++) {
    const j = (k + 1) % seiten;
    for (let h = 1; h < ringe.length; h++) {
      const a = ringe[h - 1],
        b = ringe[h];
      tri(a[k], b[k], b[j]);
      tri(a[k], b[j], a[j]);
    }
    const o = ringe[ringe.length - 1];
    tri(o[k], spitze, o[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** D569. Zwischen zehn und sechs Pixeln Breite läuft das Geschiebe
 * stufenlos in die Fernform. Deren 30 verbleibende Dreiecke behalten
 * Farbe und UVs der gleichen Flächen im Nahnetz. */
function kiesStufe(nah: THREE.BufferGeometry, material: THREE.Material) {
  const fern = steinform(0,true);
  const normale = fern.getAttribute('normal');
  const ursprung = nah.getAttribute('normal');
  const index = [];
  for (let i=0; i<normale.count; i+=3) {
    if (normale.getX(i) || normale.getY(i) || normale.getZ(i)) index.push(i,i+1,i+2);
    else for (let j=i;j<i+3;j++) normale.setXYZ(j,ursprung.getX(j),ursprung.getY(j),ursprung.getZ(j));
  }
  fern.setIndex(index);
  fern.setAttribute('uv',nah.getAttribute('uv'));
  fern.setAttribute('color',nah.getAttribute('color'));
  nah.setAttribute('aKiesOrt',fern.getAttribute('position'));
  nah.setAttribute('aKiesNormale',normale);
  const haut = material.clone();
  const mass = { value: 1e6 };
  haut.customProgramCacheKey = () => material.customProgramCacheKey()+'-kies';
  haut.onBeforeCompile = (shader,renderer) => {
    material.onBeforeCompile(shader,renderer);
    shader.uniforms.uKiesMass = mass;
    shader.vertexShader = 'attribute vec3 aKiesOrt, aKiesNormale; uniform float uKiesMass;\n'+
      shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        float kiesAbstand = max(.01,distance(instanceMatrix[3].xz,cameraPosition.xz));
        float kiesNah = smoothstep(6.,10.,length(instanceMatrix[0].xyz)*uKiesMass/kiesAbstand);
        objectNormal = mix(aKiesNormale,objectNormal,kiesNah);`)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed = mix(aKiesOrt,transformed,kiesNah);`);
  };
  return { fern, haut, mass };
}

/** Nur fünf mal fünf benachbarte Zellen durchlaufen. Das Geschiebe
 * sortiert sich zusätzlich nach einem Meter Kamerabewegung neu. */
export function baueSteinsaum(
  props: readonly PropInstanz[],
  feld: HoehenFeld,
  material: THREE.Material,
  baeche: Bandsatz['baeche'],
) {
  const zellen = lesesteine(props, feld, baeche);
  const formen = [0, 1, 2].map(a=>steinform(a));
  const lod = typeof location==='undefined' || new URLSearchParams(location.search).get('kieslod')!=='0';
  const saum = baueInstanzsaum(zellen, formen, material, ['Ufergeschiebe', 'Bruchschutt', 'Lesesteine'],
    lod ? kiesStufe(formen[0],material) : undefined);
  return saum;
}

export function baueInstanzsaum(zellen: ReadonlyMap<string, SaumInstanz[]>, formen: THREE.BufferGeometry[],
  material: THREE.Material, namen: string[], kies?: ReturnType<typeof kiesStufe>) {
  const maxZelle = formen.map(() => 0);
  for (const z of zellen.values()) {
    const n = formen.map(() => 0);
    for (const k of z) n[k.art]++;
    for (let a = 0; a < formen.length; a++) maxZelle[a] = Math.max(maxZelle[a], n[a]);
  }
  const gruppe = new THREE.Group(),
    hilfe = new THREE.Object3D();
  if (kies) {
    maxZelle.push(maxZelle[0]);
    formen.push(kies.fern);
    namen.push('Ufergeschiebe-Ferne');
  }
  const netze = maxZelle.map((n, a) => {
    const art = kies && a===3 ? 0 : a;
    let gesamt = 0;
    for (const liste of zellen.values()) for (const k of liste) if (k.art===art) gesamt++;
    const m = new THREE.InstancedMesh(formen[a], kies && a===0 ? kies.haut : material,
      Math.max(1, Math.min(n * 25, gesamt)));
    m.count = 0;
    m.receiveShadow = true;
    m.name = namen[a];
    gruppe.add(m);
    return m;
  });
  const filtern = kies && typeof location!=='undefined' && new URLSearchParams(location.search).get('ziel')==='stauwehr'
    && new URLSearchParams(location.search).get('ufersicht')!=='0';
  const auswahl = netze.map((netz,i)=> filtern && (i===0 || i===3) ? uferauswahl(netz,1.55,0) : undefined);
  let blickX = Infinity, blickZ = Infinity, mass = 0;
  let altX = Infinity,
    altZ = Infinity;
  return {
    gruppe,
    aktualisiere(x: number, z: number, kamera?: THREE.Camera, bildhoehe?: number) {
      const i = Math.floor(x / ZELLE),
        j = Math.floor(z / ZELLE);
      const zellwechsel = i!==altX || j!==altZ;
      if (kies && kamera && bildhoehe) {
        const k = kamera.position;
        // Für Haupt- und Spiegelbild dieselbe Stufe. Die verschobene
        // Spiegelprojektion wäre als Pixelmaß ungeeignet.
        const neu = bildhoehe * kamera.projectionMatrix.elements[5] * .5;
        if (!zellwechsel && neu===mass && (k.x-blickX)**2+(k.z-blickZ)**2 < 1) return;
        blickX = k.x;
        blickZ = k.z;
        mass = kies.mass.value = neu;
      } else if (!zellwechsel) return;
      const beweglich = (a:number) => zellwechsel || a===0 || a===3;
      altX = i;
      altZ = j;
      for (let a=0;a<netze.length;a++) if (beweglich(a)) netze[a].count = 0;
      for (let a = i - 2; a <= i + 2; a++)
        for (let b = j - 2; b <= j + 2; b++) {
          for (const s of zellen.get(a + ',' + b) ?? []) {
            if (!beweglich(s.art)) continue;
            let art = s.art;
            if (kies && !art && mass) {
              const d2 = (s.x-blickX)**2+(s.z-blickZ)**2;
              // Ein Meter Puffer bis zur nächsten Sortierung. Bei 61 m
              // ist der Stein im Material bereits ganz im Boden versunken.
              if (d2 > 62.01**2) continue;
              if (d2 > (1.01 + mass*s.breite/6)**2) art = 3;
            }
            hilfe.position.set(s.x, s.y, s.z);
            hilfe.rotation.y = s.winkel;
            hilfe.scale.set(s.breite, s.hoehe, s.tiefe);
            hilfe.updateMatrix();
            const m = netze[art];
            m.setMatrixAt(m.count++, hilfe.matrix);
          }
        }
      for (let a=0;a<netze.length;a++) {
        if (!beweglich(a)) continue;
        const m = netze[a];
        m.visible = m.count > 0;
        // Nur den genutzten Bereich der beiden Kiesspeicher hochladen.
        // Bei längerer Unsichtbarkeit frühere Aufträge vollständig ersetzen.
        if (kies && (a===0 || a===3)) {
          m.instanceMatrix.clearUpdateRanges();
          if (m.count) m.instanceMatrix.addUpdateRange(0,16*m.count);
        }
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
        auswahl[a]?.();
      }
    },
    entsorge() {
      kies?.haut.dispose();
      for (const m of netze) {
        m.geometry.dispose();
        m.dispose();
      }
    },
  };
}
