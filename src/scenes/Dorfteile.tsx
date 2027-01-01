/** D1621. Die Hauskachel liefert ganze Baugruppen, gezeichnet in Instanzpuffern. */
import dorf from '../../content/dorfheute.json';
import { DACHFEIN_AN, DORFEFEU_AN, DORF_LAUB, DORF_PUFFER, DORF_PFANNEN, dorfmessAus } from '../world/dorfheute.js';
import { schnitte } from './Dorfputz.js';
import { blattlicht, efeupuffer } from './Dorflaub.js';
import { efeu } from './Mustergarten.js';
import { baueBlockhaut } from './Dorfblock.js';
import { TERRAIN_SICHT } from './sichtweiten.js';
import { blendeFerne, hofauswahl, pfannensatz } from './Dorfpfannen.js';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { Dorfgruppe, Dorfteil } from '../world/dorfteil.js';

type Quelle = React.RefObject<{ je: Map<string, Dorfgruppe[]>; stand: number }>;
type Form = Dorfteil['form'];

function puffersatz(licht: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) {
  const farbe = (side: THREE.Side, von=62, bis=82) => {
    const m = licht(new THREE.MeshStandardMaterial({ roughness: .86, side }));
    blendeFerne(m,von,bis);
    return m;
  };
  const massiv = farbe(THREE.FrontSide), laub = farbe(THREE.DoubleSide);
  const netz = (geo: THREE.BufferGeometry, max: number, beidseitig = false) => {
    const n = new THREE.InstancedMesh(geo, beidseitig ? laub : massiv, max);
    n.count = 0;
    n.visible = false;
    n.receiveShadow = true;
    return n;
  };
  const blatt = new THREE.BufferGeometry();
  blatt.setAttribute('position', new THREE.Float32BufferAttribute([0,-.5,0, .5,-.14,0, 0,.5,0, -.5,-.14,0], 3));
  blatt.setIndex([0,1,2, 0,2,3]);
  blatt.computeVertexNormals();
  // Eigener Blattpuffer für die Dorfwände. Die Hofbirke behält ihre Spreite.
  const ranke=netz(efeu().translate(0,-.5,0),16000,true);
  const [von,bis] = dorf.tempo.ranklaubM;
  ranke.material=blattlicht(DORF_LAUB ? farbe(THREE.DoubleSide,von,bis) : farbe(THREE.DoubleSide));
  ranke.material.vertexColors=true;
  // Rotationskörper mit Boden, drei Sicken, umgelegtem Rand und
  // freier Mündung. Radien und Höhen relativ zu Durchmesser und Höhe.
  const fass = new THREE.LatheGeometry([
    [0,-.5],[.49,-.5],[.5,-.485],
    ...[-.21,.18,.475].flatMap(y=>[[.5,y-.018],[.52,y-.012],[.52,y+.012],[.5,y+.018]]),
    [.5,.5],[.49,.5],[.49,-.49],[0,-.49],
  ].map(([r,y])=>new THREE.Vector2(r,y)),24);
  return {
    fass: netz(fass,64),
    blatt: netz(blatt, 16000, true),
    quader: netz(new THREE.BoxGeometry(), 3200),
    rohr: netz(new THREE.CylinderGeometry(.5,.5,1,6), 5200),
    kugel: netz(new THREE.IcosahedronGeometry(.5), 600),
    ranke,
  };
}

/** Puffer und Sichtauswahl auch für die kameragesteuerte Ortsprobe. */
export function dorfsatz(licht: Parameters<typeof puffersatz>[0], ohneKleinteile=dorfmessAus('kleinteile')) {
  const netze = puffersatz(licht), pfannen = pfannensatz(licht), teile=Object.values(netze);
  const dachfein=DACHFEIN_AN ? pfannensatz(licht,true) : undefined;
  const efeu=DORFEFEU_AN && !ohneKleinteile && !dorfmessAus('ranken')
    ? efeupuffer(netze.ranke.material,dorf.wuchs.giebelefeu.ferneM) : undefined;
  const fern=efeu ? new WeakMap<Dorfgruppe,Dorfgruppe>() : undefined;
  if(efeu) {
    licht(efeu.netz.material);
    blendeFerne(efeu.netz.material,62,82);
  }
  const s = { block:new THREE.Group(), ansicht:undefined as ReturnType<typeof baueBlockhaut>|undefined,
    alle: [...teile,pfannen.netz,...(dachfein ? [dachfein.netz] : []),...(efeu ? [efeu.netz] : [])], matrix: new THREE.Matrix4(), farbe: new THREE.Color(),
    stand: -1, wandstand: -1, ort: new THREE.Vector3(Infinity,0,0), zeit: -Infinity };
  // Auch außerhalb des Hofs die Massenpuffer für Triebe und Blätter
  // blockweise prüfen. Kästen, Kugeln und Fässer behalten ihre Auswahl.
  // Die gewölbten Wandblätter haben keinen Windversatz. Die Hülle
  // enthält die gesamte gedrehte Spreite, auch beim Schwenk.
  const auslesen=(n:THREE.InstancedMesh)=>DORF_LAUB && n===netze.ranke
    ? hofauswahl(n,dorf.tempo.ranklaubM[1],0,0) : hofauswahl(n,82);
  const ranken=[netze.ranke,netze.blatt,netze.rohr].map(auslesen);
  let zuletzt:Dorfgruppe[]|undefined, hof=false, auswahl:ReturnType<typeof hofauswahl>[]|undefined;
  // THREE.Color.setStyle zerlegt sonst dieselben Farbtexte je Blatt bei
  // jedem Nachziehen aufs Neue. Der Farbvorrat gehört genau diesem Satz.
  const toene=DORF_PUFFER ? new Map<string,THREE.Color>() : undefined;
  function farbwert(text:string) {
    if(!toene) return s.farbe.set(text);
    let farbe=toene.get(text);
    if(!farbe) { farbe=new THREE.Color(text); toene.set(text,farbe); }
    return farbe;
  }
  function freigeben() {
    s.ansicht?.freigeben();
    s.ansicht=undefined;
    efeu?.netz.material.map?.dispose();
    efeu?.netz.material.normalMap?.dispose();
    s.stand=s.wandstand=-1;
    s.zeit=-Infinity;
    zuletzt=undefined;
    toene?.clear();
    for (const n of s.alle) { n.geometry.dispose(); n.dispose(); }
    for (const m of new Set(s.alle.map(n=>n.material as THREE.Material))) m.dispose();
  }
  function sichte(camera: THREE.Camera) {
    // Der Pfannensatz aktualisiert die Kameramatrix einmal für alle Netze.
    if(!hof && !DORF_PFANNEN) camera.updateMatrixWorld();
    pfannen.sichte(camera);
    dachfein?.sichte(camera);
    for(const sicht of (hof && auswahl ? auswahl : ranken)) sicht.sichte(camera);
  }
  function aktualisiere(q: Quelle['current'], camera: THREE.Camera, zeit:number) {
    // Neue Wandfelder sofort mit dem Rohbau zeigen. Die übrigen
    // Instanzlisten behalten beim Nachladen ihren bisherigen 5-Hz-Takt.
    if (q.stand!==s.wandstand) {
      s.wandstand=q.stand;
      let block: Dorfgruppe | undefined;
      for (const gruppen of q.je.values()) {
        block=gruppen.find(g=>g.block);
        if (block) break;
      }
      if (s.ansicht?.haut!==block?.block) {
        s.ansicht?.freigeben();
        s.ansicht=block?.block ? baueBlockhaut(block.block,licht) : undefined;
        if (s.ansicht) s.block.add(s.ansicht.gruppe);
      }
    }
    const imVorrat=camera.position.distanceToSquared(s.ort)<9;
    if (zeit-s.zeit<.2 || (q.stand===s.stand && imVorrat)) {
      sichte(camera);
      return;
    }
    s.zeit = zeit; s.stand = q.stand;
    const distanz = (g: Dorfgruppe) => Math.max(0, Math.hypot(g.x-camera.position.x,g.z-camera.position.z) - (g.radius ?? 0));
    const nah: Dorfgruppe[] = [];
    for (const gruppen of q.je.values()) for (const g of gruppen) {
      const d=distanz(g);
      if(g.block) {
        s.block.visible=d<=TERRAIN_SICHT;
        s.ansicht?.abstand(d);
      }
      if(d>90) continue;
      // In der Ferne bleibt die zusammenhängende Blattmasse samt Holz.
      // Eigene Gruppenidentität, damit die Übergabe auch im Vorrat greift.
      if(fern && g.efeu?.nah.size && d>dorf.wuchs.giebelefeu.ferneM) {
        let gruppe=fern.get(g);
        if(!gruppe) {
          const {nah}=g.efeu;
          gruppe={...g,teile:g.teile.filter(t=>!nah.has(t))};
          fern.set(g,gruppe);
        }
        nah.push(gruppe);
      } else nah.push(g);
    }
    nah.sort((a,b) => distanz(a) - distanz(b) || a.x-b.x || a.z-b.z);
    // 1709 bleibt auch bei Annäherung in der Mittelfassung.
    const [x,z]=dorf.muster.wiese.mitte;
    const imHof=q.je.has('hofbirke') && Math.hypot(camera.position.x-x,camera.position.z-z)<dorf.muster.strassenRadiusM;
    // Auch eine neue Kachel am Horizont erhöht q.stand. Die Hausgruppen
    // werden beim Laden ersetzt, niemals vor Ort verändert. Identische
    // Gruppen in derselben Reihenfolge belegen dieselben Pufferplätze.
    const alt=zuletzt;
    const gleich=hof===imHof && alt?.length===nah.length && nah.every((g,i)=>g===alt[i]);
    if(gleich && imVorrat) return sichte(camera);
    // Die Pfannen haben zusätzlich eine Sichtweite je Instanz. Ihren
    // Anker nur beim Neuaufbau nachführen (38 m Vorrat, bei 34 m ausgeblendet).
    s.ort.copy(camera.position);
    const dachgruppen=dorfmessAus('dach') ? [] : nah.filter(g=>!g.block);
    const reserviert=pfannen.setze(dachgruppen,s.ort,imHof || DORF_PFANNEN,DORF_PUFFER);
    if(dachfein) dachfein.setze(dachgruppen,s.ort,true,true,
      Math.min(dachfein.netz.instanceMatrix.count,Math.floor(reserviert*32/16)));
    // Der Einzelversuch ohne Pfannensicht braucht den vollständigen
    // Upload des Dachpuffers auch bei unverändertem Zubehör.
    if(gleich && (imHof || (DORF_PUFFER && DORF_PFANNEN))) return sichte(camera);
    zuletzt=nah;
    hof=imHof;
    // Nur die Zubehörpuffer. Der Block und die separat ausgewählten
    // Pfannen bleiben auch beim Gegenlauf in derselben Sichtauswahl.
    if(ohneKleinteile && imHof) return sichte(camera);
    for (const n of teile) n.count=0;
    if(efeu) { efeu.netz.count=0; efeu.netz.visible=false; }
    const bedarf: Record<Form, number> = { quader: 0, rohr: 0, fass: 0, blatt: 0, kugel: 0 };
    if(!ohneKleinteile) for (const { teile,ranklaub,efeu:wuchs } of nah) {
      const puffer=(form:Form)=>ranklaub && form==='blatt' ? netze.ranke : netze[form];
      bedarf.quader = bedarf.fass = bedarf.rohr = bedarf.blatt = bedarf.kugel = 0;
      if (teile.some(({ form }) => ++bedarf[form] + puffer(form).count > puffer(form).instanceMatrix.count)) continue;
      if(wuchs?.karten.length) efeu?.setze(wuchs);
      for (const { form, ort, x, y, z, farbe } of teile) {
        const n = puffer(form), m = s.matrix;
        m.set(x[0],y[0],z[0],ort[0], x[1],y[1],z[1],ort[1], x[2],y[2],z[2],ort[2], 0,0,0,1);
        // Spiegelsymmetrische Grundkörper, aber InstancedMesh braucht positive Determinanten.
        if (m.determinant() < 0) for (let i=0; i<3; i++) m.elements[i] *= -1;
        n.setMatrixAt(n.count, m);
        n.setColorAt(n.count++, farbwert(farbe));
      }
    }
    if(hof) {
      auswahl??=teile.map(auslesen);
      for(const sicht of auswahl) sicht.merke();
      return sichte(camera);
    }
    for(const sicht of ranken) sicht.merke();
    for (const n of s.alle) {
      if(n===efeu?.netz || n===dachfein?.netz || n===netze.ranke || n===netze.blatt || n===netze.rohr || (DORF_PFANNEN && n===pfannen.netz)) continue;
      n.visible = n.count > 0;
      if (!n.visible) continue;
      for(const puffer of [n.instanceMatrix,n.instanceColor]) if(puffer) {
        puffer.clearUpdateRanges();
        puffer.addUpdateRange(0,n.count*puffer.itemSize);
        puffer.needsUpdate=true;
      }
      n.computeBoundingSphere();
    }
    sichte(camera);
  }
  return {alle:s.alle,block:s.block,aktualisiere,freigeben};
}

export function Dorfteile({ quelle, licht, hausMaterial }: { quelle: Quelle; hausMaterial:THREE.Material; licht: Parameters<typeof puffersatz>[0] }) {
  const putz=useMemo(()=>schnitte(hausMaterial),[hausMaterial]);
  useEffect(()=>()=>putz.freigeben(),[putz]);
  useFrame(({camera})=>putz.aktualisiere(quelle.current,camera));
  const s = useMemo(() => dorfsatz(licht), [licht]);
  useEffect(() => s.freigeben, [s]);
  useFrame(({ camera, clock }) => s.aktualisiere(quelle.current,camera,clock.elapsedTime));
  return <><primitive object={putz.netz}/><primitive object={s.block}/>{s.alle.map(n => <primitive key={n.uuid} object={n} />)}</>;
}
