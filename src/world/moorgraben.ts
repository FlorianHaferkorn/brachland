/** Unterbrochene Seggenhorste mit dunklem Wurzelfilz an kartierten Moorgräben. */
import * as THREE from 'three';
import { uferlage } from './bachbett.js';
import type { Bandsatz } from './baender.js';
import { baueInstanzsaum, saumZelle, type SaumInstanz } from './lesesteine.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';

export function moorgrabenLagen(baeche: Bandsatz['baeche'], feld: HoehenFeld, frei: (x: number, z: number) => boolean) {
  const zellen = new Map<string, SaumInstanz[]>();
  for (const teile of baeche.values()) for (const st of teile) {
    if (!st.graben || st.fall) continue;
    const dx = st.bx - st.ax, dz = st.bz - st.az, laenge = Math.hypot(dx, dz), halb = Math.hypot(st.nx, st.nz);
    if (laenge < 1 || halb < .25) continue;
    const nx = st.nx / halb, nz = st.nz / halb;
    const zufall = mulberry(Math.imul(Math.round(st.ax * 31), 73244475) ^ Math.round(st.az * 47));
    for (const seite of [-1, 1]) {
      const flanke = .5 + .5*Math.sin(.126*st.ax - .059*st.az + 1.8*seite);
      if (zufall() < .17 + .53*flanke) continue;
      const mitte = .22 + zufall() * .56, ausdehnung = Math.min(3.2, laenge * .38);
      const anzahl = 2 + Math.floor(zufall() * Math.min(6, laenge));
      const start = Math.max(.035, mitte - ausdehnung / laenge), ende = Math.min(.965, mitte + ausdehnung / laenge);
      for (let i = 0; i < anzahl; i++) {
        const station = start + (ende - start) * (i + zufall()) / anzahl;
        const quer = seite * (halb + .08 + zufall() ** 1.7 * (1.42 - .57*flanke));
        const x = st.ax + dx * station + nx * quer, z = st.az + dz * station + nz * quer;
        if (!frei(x, z) || feld.wasserTiefe(x, z) > .01) continue;
        const biom = feld.biom(x,z);
        if (biom === 'siedlung' || biom === 'industrie' || biom === 'acker' || biom === 'fels') continue;
        const mass = .40 + zufall() ** 1.3 * .70;
        const instanz = { art: zufall() < .38 ? 1 : 0, x, z, y: hoeheAufFlaeche(feld,x,z),
          winkel: zufall() * Math.PI * 2, breite: mass, tiefe: mass * (.78 + zufall() * .47),
          hoehe: mass * (.69 + zufall() * .35) };
        const id = saumZelle(x,z), liste = zellen.get(id);
        if (liste) liste.push(instanz); else zellen.set(id, [instanz]);
      }
    }
  }
  return zellen;
}

/** Die Szene bündelt beide Säume in denselben Zellen. Die Grabenprobe
 * bleibt unabhängig von den erodierten Bachprofilen im Höhenfeld. */
export function uferseggenLagen(baeche: Bandsatz['baeche'], feld: HoehenFeld, frei: (x: number, z: number) => boolean) {
  const zellen = moorgrabenLagen(baeche, feld, frei);
  if (feld.bachbett) for (const st of feld.bachbett.teile.values()) {
    const zufall = mulberry(Math.imul(Math.round(st.a.x*23),66170757)^Math.round(st.a.z*47));
    for (const seite of [-1,1]) {
      // Offenere Kiesbänke, dichtere Gruppen an der gegenüberliegenden Kante.
      const kante = seite*st.a.bogen;
      if (zufall()<.28-.18*kante) continue;
      const ort = zufall(), groesse = .52+zufall()*.79, zahl = 2+Math.floor(zufall()*8);
      for (let i=0;i<zahl;i++) {
        const t = ort+(zufall()-zufall())*.45;
        if(t<0 || t>1) continue;
        const {x,z} = uferlage(st,t,seite,.06+.57*zufall()**2);
        const p = feld.bachbett.profil(x,z);
        if (!p || p.gewicht<.4 || p.rand<-.035 || p.rand>1 || !frei(x,z)) continue;
        const y = hoeheAufFlaeche(feld,x,z);
        if (y<p.pegel-.04 || y>p.pegel+.78) continue;
        const mass = groesse*(.51+.65*zufall());
        const instanz = {art:zufall()<.27 ? 1 : 0,x,y,z,winkel:zufall()*Math.PI*2,
          breite:mass,tiefe:mass*(.74+.45*zufall()),hoehe:mass*(.68+.54*zufall())};
        const id = saumZelle(x,z), liste = zellen.get(id);
        if(liste) liste.push(instanz); else zellen.set(id,[instanz]);
      }
    }
  }
  return zellen;
}

export function seggenbult(alt: boolean) {
  // Metermaße vor Standortskalierung. Braune Außenblätter hängen über den
  // Wurzelfilz, steilere grüne Blattfächer entspringen mehreren Vegetationspunkten.
  const zufall = mulberry(alt ? 6744 : 9371);
  const position: number[] = [], farben: number[] = [], index: number[] = [];
  const ecke = (x: number, y: number, z: number, ton: THREE.Color, licht: number) => {
    farben.push(ton.r * licht, ton.g * licht, ton.b * licht);
    position.push(x, y, z);
    return position.length / 3 - 1;
  };
  // Liegende Blattspreiten laufen einzeln in den Torf aus. Der Horst hat
  // keinen geschlossenen Körper; an der Wasserkante wächst jede Faser aus dem Boden.
  const torf = new THREE.Color('#4c4932'), filz = new THREE.Color('#837951');
  for (let j = 0; j < 19; j++) {
    const t = j*2.4 + zufall()*.6, ux = Math.cos(t), uz = Math.sin(t);
    const reichweite = .15 + zufall()*.26, breit = .008 + zufall()*.009;
    const a = ecke(ux*.05 - uz*breit, -.07, uz*.05 + ux*breit, torf, .52);
    ecke(ux*.05 + uz*breit, -.07, uz*.05 - ux*breit, torf, .52);
    ecke(ux*reichweite*.55 - uz*breit*.64, .014+zufall()*.035, uz*reichweite*.55 + ux*breit*.64, filz, .69);
    ecke(ux*reichweite*.55 + uz*breit*.64, .024, uz*reichweite*.55 - ux*breit*.64, filz, .78);
    ecke(ux*reichweite, -.055, uz*reichweite, filz, .67);
    index.push(a,a+1,a+2, a+2,a+1,a+3, a+2,a+3,a+4);
  }
  const stroh = new THREE.Color('#8a8259'), gruen = new THREE.Color(alt ? '#716f3d' : '#718043');
  for (let f = 0; f < 7; f++) {
    const achse = f * 2.40 + zufall() * .5, r = .13 * Math.sqrt(zufall());
    const x0 = Math.cos(achse)*r, z0 = Math.sin(achse)*r;
    for (let i = 0; i < 7; i++) {
      const t = achse + (zufall() - .5) * 2.8, ux = Math.cos(t), uz = Math.sin(t);
      const aussen = i < (alt ? 4 : 2), h = (.21 + .53 * zufall()) * (aussen ? .72 : 1);
      const aus = .12 + .25*zufall() + (aussen ? .20 : 0), b = .006 + .007*zufall();
      const ton = (aussen ? stroh : gruen).clone().lerp(torf, zufall()*(aussen ? .38 : .20));
      const basis = position.length / 3;
      for (const [weg, y, halb] of [[0,-.082,b*.85],[aus*.29,h*.74,b],[aus*.70,h,b*.64]]) {
        const x = x0+ux*weg, z = z0+uz*weg, licht = .52 + .56*Math.max(0,y/h);
        ecke(x-uz*halb,y,z+ux*halb,ton,licht);
        ecke(x+uz*halb,y,z-ux*halb,ton,licht*.83);
      }
      ecke(x0+ux*aus, h*(aussen ? .23 : .87), z0+uz*aus,ton,1);
      index.push(basis,basis+1,basis+2,basis+2,basis+1,basis+3,
        basis+2,basis+3,basis+4,basis+4,basis+3,basis+5,basis+4,basis+5,basis+6);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(farben,3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function baueMoorgrabensaum(baeche: Bandsatz['baeche'], feld: HoehenFeld, frei: (x: number,z: number) => boolean, mitGraeben = true) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // Vor dem Wechsel der 32-m-Zellen unter die Böschung ziehen.
  if (feld.bachbett) {
    material.customProgramCacheKey = ()=>'uferhorst-1';
    material.onBeforeCompile = shader=>{
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.y -= 1.24*smoothstep(48.,62.,distance(instanceMatrix[3].xz,cameraPosition.xz));`);
    };
  }
  const saum = baueInstanzsaum(uferseggenLagen(mitGraeben ? baeche : new Map(), feld, frei), [seggenbult(false), seggenbult(true)], material,
    ['Grabenseggen', 'Grabenseggen mit Altlaub']);
  return { ...saum, entsorge() { saum.entsorge(); material.dispose(); } };
}
