/** Kontaktpunkte des echten Stiefelnetzes. Ferse, Ballen und Seitenkanten folgen dem Original-Skinning. */
import * as THREE from 'three';
import { zweiKnochen } from './fussik.js';
import { beinebene, schuh as schuhgrenze } from './kimodogelenke.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { federSchritt, neueFeder } from '../figur/feder.js';
import type { Fussorte } from '../figur/kette.js';

import type { Auftritt, schuhwechsel } from '../spiel/fussspuren.js';

type Bindepunkt = { knochen: THREE.Object3D; x: number; y: number; z: number; gewicht: number };

export function baueSohlenkontakt(figur: THREE.Object3D, kimodo = false) {
  const proben: Bindepunkt[][][] = [[], []];
  const knochen = new Set<THREE.Object3D>();
  figur.traverse(m => {
    if (!(m instanceof THREE.SkinnedMesh) || !/_Feet(?:_Boots)?$/.test(m.name)) return;
    const pos = m.geometry.getAttribute('position'), ind = m.geometry.getAttribute('skinIndex'), gew = m.geometry.getAttribute('skinWeight');
    const p = new THREE.Vector3();
    for (const seite of ['_l', '_r']) {
      const punkte: { i: number; x: number; y: number; z: number }[] = [];
      const box = new THREE.Box3();
      for (let i = 0; i < pos.count; i++) {
        if (!m.skeleton.bones[ind.getX(i)].name.endsWith(seite)) continue;
        p.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix);
        // Im zusammengelegten Kleidernetz (D760, `_lage`) enden die Stiefel unter 22 cm.
        if (p.y > .22 && m.geometry.hasAttribute('_lage')) continue;
        punkte.push({ i, x:p.x, y:p.y, z:p.z }); box.expandByPoint(p);
      }
      if (!punkte.length) continue;
      const gewaehlt = new Set<number>();
      // Stützpunkte bei abrollender Ferse/Spitze und bis 45° geneigter Sohle.
      for (const steigung of [.3, 1]) for (let a = 0; a < 8; a++) {
        const dx = steigung * Math.cos(a*Math.PI/4), dz = steigung * Math.sin(a*Math.PI/4);
        let best = Infinity, index = 0;
        for (const v of punkte) {
          const h = v.y - v.x * dx - v.z * dz;
          if (h < best) { best = h; index = v.i; }
        }
        gewaehlt.add(index);
      }
      // Auf einer Stufe kann auch die Mitte der Sohle aufliegen.
      const raster = new Map<number, typeof punkte[number]>();
      for (const v of punkte) {
        const ix = +(v.x > (box.min.x+box.max.x)*.5);
        const iz = Math.min(3, Math.floor(4*(v.z-box.min.z)/(box.max.z-box.min.z)));
        const fach = iz*2 + ix;
        if (v.y < (raster.get(fach)?.y ?? Infinity)) raster.set(fach, v);
      }
      for (const v of raster.values()) gewaehlt.add(v.i);
      if (kimodo) {
        // Auch die Biegelinie unter den Zehen abtasten. Ihre tiefste
        // Stelle verschiebt sich beim Abrollen nach innen.
        raster.clear();
        for (const v of punkte) {
          if (v.y > box.min.y + .05) continue;
          const fach = Math.floor((v.x-box.min.x)/.02) + 32*Math.floor((v.z-box.min.z)/.015);
          if (v.y < (raster.get(fach)?.y ?? Infinity)) raster.set(fach, v);
        }
        for (const v of raster.values()) gewaehlt.add(v.i);
      }
      for (const i of gewaehlt) {
        const probe: Bindepunkt[] = [];
        for (let j = 0; j < 4; j++) {
          const gewicht = gew.getComponent(i,j);
          if (!gewicht) continue;
          const k = ind.getComponent(i,j), bone = m.skeleton.bones[k];
          p.fromBufferAttribute(pos,i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[k]);
          knochen.add(bone); probe.push({ knochen: bone, x:p.x, y:p.y, z:p.z, gewicht });
        }
        proben[seite === '_l' ? 0 : 1].push(probe);
      }
    }
  });
  if (proben.some(fuss => !fuss.length)) return null;
  const beine = ['l','r'].map(seite => ['thigh', 'calf', 'foot'].map(name => figur.getObjectByName(name + '_' + seite)));
  // Beide Sohlen teilen Hüfte und Rücken. Jede Matrix der Beinketten einmal je Messung aufbauen.
  const kette = new Set<THREE.Object3D>();
  const einordnen = (k: THREE.Object3D) => {
    if (k === figur || kette.has(k)) return;
    if (k.parent) einordnen(k.parent);
    kette.add(k);
  };
  for (const k of knochen) einordnen(k);
  const beteiligte = [...kette], clip = [0,0], spalt = [0,0], hub = [0,0], last = [0,0];
  const ziel = new THREE.Vector3(), vorne = new THREE.Vector3(), drehung = new THREE.Quaternion();
  const oben = new THREE.Quaternion(), schuh = new THREE.Quaternion(), fusslage = new THREE.Quaternion(), zehen = new THREE.Quaternion();
  const ballen = kimodo ? ['ball_l','ball_r'].map(n=>figur.getObjectByName(n)!) : undefined;
  // Bindepose von Fuß und Ballen, vor dem ersten Mixerbild gelesen.
  const ruhe = ballen?.map((b, i) => [beine[i][2]!.quaternion.clone(), b.quaternion.clone()]);
  const standorte = beine.map(() => new THREE.Vector3());
  const versatz = beine.map(() => new THREE.Vector2());
  const sinken = [0,0];
  function liesTempo(links: number, rechts: number, neu: number[], dt: number) {
    if (dt <= 0) return;
    sinken[0] = Math.max(0, (links - neu[0]) / dt);
    sinken[1] = Math.max(0, (rechts - neu[1]) / dt);
  }
  const tiefsteProbe = [0, 0];
  const aufstand = new THREE.Vector3();
  function liesPunkt(i: number) {
    aufstand.set(0, 0, 0);
    for (const p of proben[i][tiefsteProbe[i]]) {
      p.knochen.updateWorldMatrix(true, false);
      const e = p.knochen.matrixWorld.elements;
      aufstand.x += p.gewicht*(e[0]*p.x + e[4]*p.y + e[8]*p.z + e[12]);
      aufstand.z += p.gewicht*(e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14]);
    }
  }
  const letzterPunkt = [-1,-1];
  // Je Stützpunkt Welt-X, Bodenabstand und Welt-Z. Nur in der Kurve vermessen.
  const zuvor = proben.map(p => new Float64Array(3 * p.length));
  const aktuell = proben.map(p => new Float64Array(3 * p.length));
  const trug = [false, false];
  // D1463: Zeit seit Beginn des Schlags, solange dessen gehaltener Fuß noch nachsetzen muss, sonst -1.
  const festAlt: (Fussorte[0] | undefined)[] = [undefined, undefined];
  const nachsatz = [-1, -1], festort = [new THREE.Vector3(), new THREE.Vector3()], setzt = [0, 0];
  // Ort und Lage der festgehaltenen Zehen am Ende von `setze`, für `halte`.
  const haelt = [false, false], haltort = [new THREE.Vector3(), new THREE.Vector3()], haltlage = [new THREE.Quaternion(), new THREE.Quaternion()];
  const imStand = [false, false];
  const beckenFeder = neueFeder();
  function loeseStand() {
    haelt[0] = haelt[1] = false;
    imStand.fill(false); beckenFeder.x = beckenFeder.v = 0;
    letzterPunkt.fill(-1);
    trug.fill(false);
    festAlt.fill(undefined); nachsatz.fill(-1); setzt.fill(0);
    for (const v of versatz) v.set(0, 0);
  }
  // Im Standwechsel kippt die Sohle von der Ferse auf den Ballen. Das Bein darf
  // sich setzen, doch der Knöchel sollte nicht mit voller Clipgeschwindigkeit
  // quer über den Boden schnellen. Der Schwungfuss bleibt frei.
  // Der Knöchel lässt den Schuh nicht beliebig weit gegen das Schienbein. Wo die flache Sohle dafür nicht reicht,
  // hebt sich die Ferse: Schuh in seine Grenze, dann der Ballen zurück an seinen Ort. Die Zehen behalten ihre Lage.
  function hebeFerse(i: number, { x, y, z }: { x: number; y: number; z: number }, lage?: THREE.Quaternion) {
    const [ober, unter, fuss] = beine[i], b = ballen![i];
    if (lage) oben.copy(lage); else b.getWorldQuaternion(oben);
    for (let n = 0; n < 6; n++) {
      schuhgrenze(fuss!.quaternion, zehen.copy(b.quaternion), i ? -1 : 1, ruhe![i][0], ruhe![i][1]);
      fuss!.updateWorldMatrix(false, true);
      b.quaternion.copy(fuss!.getWorldQuaternion(fusslage).invert().multiply(oben));
      b.getWorldPosition(aufstand);
      if (Math.hypot(x - aufstand.x, y - aufstand.y, z - aufstand.z) < .001) break;
      fuss!.getWorldPosition(ziel);
      ziel.x += x - aufstand.x; ziel.y += y - aufstand.y; ziel.z += z - aufstand.z;
      zweiKnochen(ober!, unter!, fuss!, ziel, vorne);
    }
    b.updateWorldMatrix(true, false);
    b.getWorldPosition(aufstand);
  }
  function beruhigeStand(dt: number, alle: boolean, kurve: boolean, nachlass: number, fest?: Fussorte) {
    setzt.fill(0);
    const nachgeben = -Math.expm1(-dt / nachlass);
    for (let i = 0; i < 2; i++) {
      const [ober, unter, fuss] = beine[i], v = versatz[i], ort = standorte[i];
      const am = typeof fest?.[i] === 'number' ? null : fest?.[i] as Exclude<Fussorte[0], number> | undefined, steht = alle || !!am, neu = am !== festAlt[i];
      festAlt[i] = am;
      const traegt = kurve && clip[i] <= (trug[i] ? .075 : .038) && clip[i] <= clip[1-i] + .012;
      const gebunden = steht || traegt;
      const stand = imStand[i], warGebunden = stand || trug[i];
      trug[i] = traegt; imStand[i] = steht;
      if (!ober || !unter || !fuss || (!gebunden && v.lengthSq() === 0)) continue;
      fuss.getWorldPosition(ziel);
      if(steht && ballen) ballen[i].getWorldPosition(aufstand); else liesPunkt(i);
      if (traegt && warGebunden && !stand) {
        let dx = 0, dz = 0, gewicht = 0;
        const alt = zuvor[i], neu = aktuell[i];
        for (let j = 0; j < neu.length; j += 3) {
          // Die gemeinsame Auflage trägt weiter, auch wenn die tiefste Ecke
          // zwischen Ferse, Sohlenrand und Ballen wechselt.
          const rand = Math.max(Math.abs(alt[j+1]), neu[j+1] - spalt[i]);
          const w = 1 - THREE.MathUtils.smoothstep(rand, .003, .012);
          dx += w * (alt[j] - neu[j]);
          dz += w * (alt[j+2] - neu[j+2]);
          gewicht += w;
        }
        if (gewicht > 0) v.set(dx / gewicht, dz / gewicht).multiplyScalar(1 - nachgeben).clampLength(0,.18);
        else v.multiplyScalar(1 - nachgeben);
      } else if (am) {
        // Der Ballen bleibt ab dem ersten Bild liegen. Steht er zu weit vom Platz des Schlags, setzt er einmal nach.
        if (neu) {
          const halt = festort[i].copy(aufstand);
          if (warGebunden) halt.set(ort.x, 0, ort.z);
          if (am !== true) {
            figur.getWorldPosition(ort).add(vorne.set(am[0], 0, am[1]).applyQuaternion(drehung));
            vorne.set(0,0,1).applyQuaternion(drehung);
          }
          nachsatz[i] = am !== true && Math.hypot(halt.x - ort.x, halt.z - ort.z) > FIGUR.kimodo.bereit.nachsatz.weite ? 0 : -1;
        }
        const N = FIGUR.kimodo.bereit.nachsatz;
        let frei = 0;
        if (nachsatz[i] >= 0) {
          nachsatz[i] += dt;
          frei = THREE.MathUtils.clamp((nachsatz[i] - N.ab) / N.dauer, 0, 1);
        }
        const h = festort[i], weg = 1 - THREE.MathUtils.smoothstep(frei, 0, 1);
        v.set(h.x - aufstand.x, h.z - aufstand.z).multiplyScalar(weg);
        setzt[i] = Math.sin(Math.PI * frei);
        ziel.y += N.hub * setzt[i];
        if (frei === 1) { nachsatz[i] = -1; h.copy(aufstand); }
      } else if (steht && warGebunden) {
        if (!ballen && tiefsteProbe[i] !== letzterPunkt[i]) ort.set(aufstand.x + v.x, 0, aufstand.z + v.y);
        const kontakt = 1 - THREE.MathUtils.smoothstep(clip[i] - Math.min(clip[0], clip[1]), .012, .05);
        v.set(ort.x - aufstand.x, ort.z - aufstand.z).multiplyScalar(ballen ? 1 : kontakt * (1 - nachgeben)).clampLength(0, .18);
      } else v.multiplyScalar(1 - nachgeben);
      if (v.lengthSq() > (kimodo && steht ? 1e-12 : .000001)) {
        ziel.x += v.x; ziel.z += v.y;
        zweiKnochen(ober, unter, fuss, ziel, vorne);
        if(steht && ballen) ballen[i].getWorldPosition(aufstand); else liesPunkt(i);
      } else {
        v.set(0, 0);
      }
      if (am && ballen && !setzt[i]) hebeFerse(i, { x: festort[i].x, y: aufstand.y, z: festort[i].z });
      ort.copy(aufstand);
      letzterPunkt[i] = tiefsteProbe[i];
    }
  }
  const messen = (werte: number[], hoehe?: (x: number, z: number) => number, orte?: Float64Array[]) => {
    figur.updateWorldMatrix(true, false);
    for (const k of beteiligte) k.updateWorldMatrix(false, false);
    for (let i = 0; i < 2; i++) {
      let tief = Infinity;
      for (let j = 0; j < proben[i].length; j++) {
        const probe = proben[i][j];
        let x = 0, y = 0, z = 0;
        for (const p of probe) {
          const e = p.knochen.matrixWorld.elements, w = p.gewicht;
          y += w*(e[1]*p.x + e[5]*p.y + e[9]*p.z + e[13]);
          if (hoehe) {
            x += w*(e[0]*p.x + e[4]*p.y + e[8]*p.z + e[12]);
            z += w*(e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14]);
          }
        }
        const abstand = hoehe ? y - hoehe(x,z) : y - figur.matrixWorld.elements[13];
        if (orte) {
          const o = orte[i];
          o[j*3] = x; o[j*3+1] = abstand; o[j*3+2] = z;
        }
        if (abstand < tief) {
          tief = abstand;
          if (!hoehe) tiefsteProbe[i] = j;
        }
      }
      werte[i] = tief;
    }
  };
  // D1338: Dieselben Hautproben am Ziel des Knöchels auswerten. Nur Fuß und
  // Ballen tragen die Sohle. So genügt eine IK, auch wenn die Zehen abrollen.
  // Rundungsreserve für die iterative Sohlenlösung. Deren Abbruch
  // liegt bei 10 µm je Achse, auch nach dem zweiten IK-Schritt.
  const reserve=kimodo ? .00005 : 0;
  function knoechelhoehe(i: number, x: number, z: number, q: THREE.Quaternion, ballen: THREE.Object3D,
    hoehe: (x: number, z: number) => number): number {
    let hoch = -Infinity;
    const fuss = proben[i];
    for (let j = 0; j < fuss.length; j++) {
      const probe = fuss[j];
      ziel.set(0, 0, 0);
      for (let k = 0; k < probe.length; k++) {
        const p = probe[k];
        aufstand.set(p.x, p.y, p.z);
        if (p.knochen === ballen) aufstand.applyQuaternion(ballen.quaternion).add(ballen.position);
        ziel.addScaledVector(aufstand, p.gewicht);
      }
      ziel.applyQuaternion(q);
      hoch = Math.max(hoch, hoehe(x + ziel.x, z + ziel.z) - ziel.y);
    }
    return hoch+reserve;
  }
  return {
    knoechelhoehe,
    /** D1241 · Nur messen, ohne Schrittsteuerung oder Änderung der Beinketten. */
    bodenabstand(hoehe: (x: number, z: number) => number) {
      messen(spalt, hoehe);
      return Math.min(spalt[0], spalt[1]);
    },
    /** Vor der Gelände-IK lesen. So kann eine hohe Bordkante den Schwungfuß nicht zum Standbein erklären. */
    liesSchritt(dt?: number) {
      if (!dt) return messen(clip);
      const links = clip[0], rechts = clip[1];
      messen(clip);
      // Annäherung vor der IK in m/s. Das Nachführen des Beckens
      // und die Korrektur des Standbeins erzeugen keinen Aufprall.
      liesTempo(links, rechts, clip, dt);
    },
    loeseStand,
    /** D1450: Erst nach der Korrektur und nur beim Lastwechsel die ganze Sohle verorten.
     * Die tiefste Ecke allein würde beim Abrollen den Abdruck um eine halbe Schuhlänge verschieben. */
    tritte(wechsel: ReturnType<typeof schuhwechsel>, tritt: Auftritt, kurs: number, hoehe: (x: number, z: number) => number, gang = true, zyklus?: number,
      ende?: 'rolle' | 'auslauf', falltempo = 0, dt = 0) {
      let gelesen = false, rollfuss = -1;
      if (ende === 'rolle') {
        // Ohne Eingriff in die Rollpose die wirkliche Bodenlücke lesen.
        const links = spalt[0], rechts = spalt[1];
        messen(spalt, hoehe, aktuell);
        liesTempo(links, rechts, spalt, dt);
        rollfuss = wechsel.rolle(spalt[0], spalt[1]);
        if (rollfuss < 0) return;
        gelesen = true;
      }
      for (let i = 0; i < 2; i++) {
        if (rollfuss >= 0 ? i !== rollfuss : !wechsel.auflage(i, clip[i], last[i], ende === 'auslauf')) continue;
        if (!gelesen) { messen(spalt, hoehe, aktuell); gelesen = true; }
        // Die Cliplast steigt häufig schon vor dem Kontakt. Erst die aufgelegte Sohle verbraucht den Schritt.
        if (rollfuss < 0 && !wechsel.aufgesetzt(i, spalt[i], gang, zyklus)) continue;
        // Knöchel → Ballen gibt die tatsächliche Auswärtsdrehung vor.
        // Die Aufstandsfläche in diesen Achsen messen, damit ein diagonaler
        // Schuh weder länger noch breiter wird. Bei Kurs 0 liegt vorn bei −Z.
        const fuss = beine[i][2], ballen = fuss?.getObjectByName(i ? 'ball_r' : 'ball_l');
        let winkel = kurs;
        if (fuss && ballen) {
          fuss.getWorldPosition(ziel);
          ballen.getWorldPosition(vorne);
          winkel = Math.atan2(ziel.x - vorne.x, ziel.z - vorne.z);
        }
        const s = Math.sin(winkel), c = Math.cos(winkel), o = aktuell[i];
        let q0 = Infinity, l0 = Infinity, q1 = -Infinity, l1 = -Infinity;
        for (let k = 0; k < o.length; k += 3) {
          const q = c*o[k] - s*o[k+2], l = -s*o[k] - c*o[k+2];
          q0 = Math.min(q0, q); q1 = Math.max(q1, q);
          l0 = Math.min(l0, l); l1 = Math.max(l1, l);
        }
        const q = (q0+q1)/2, l = (l0+l1)/2;
        tritt(c*q - s*l, -s*q - c*l, winkel, i ? 1 : -1, 1, { lang: l1-l0, breit: q1-q0, aufsetztempo: Math.max(falltempo, sinken[i]) });
      }
    },
    setze(hoehe: (x: number, z: number) => number, dt = 0, steht = false, kurve = false, weich = 0, nachlass = .25, fest?: Fussorte) {
      vorne.set(0,0,1).applyQuaternion(figur.getWorldQuaternion(drehung));
      if (kurve) messen(spalt, hoehe, aktuell);
      if (dt > 0) beruhigeStand(dt, steht, kurve, nachlass, fest);
      messen(spalt, hoehe);
      const tiefer = Math.min(clip[0], clip[1]);
      const kontakt = 1 - THREE.MathUtils.smoothstep(tiefer, .038, .075);
      for (let i = 0; i < 2; i++) {
        last[i] = fest?.[i] && typeof fest[i] !== 'number' ? 1 - Math.sqrt(setzt[i]) : kontakt * (1 - THREE.MathUtils.smoothstep(clip[i] - tiefer, .006, .027));
        hub[i] = THREE.MathUtils.clamp(-spalt[i], -.25, .25) * (spalt[i] < 0 ? 1 : last[i]);
      }
      // Bei doppeltem Bodenkontakt zunächst zum tieferen Aufstand senken. Das andere Bein kann
      // sich zur höheren Stufe beugen; bergab müsste es sich sonst über seine Länge strecken.
      const stand = clip[0] < clip[1] ? 0 : 1, anderer = 1-stand;
      const ganz = last[anderer] > .01 ? Math.min(hub[stand], hub[anderer]) : hub[stand];
      // D1332: `weich` (Halbwertszeit in s) führt das Becken gedämpft nach, das Bein gleicht den Rest aus. Ohne Angabe
      // springt der ganze Körper im selben Bild auf die Sohle, am Hang bei jedem Schritt.
      const becken = weich > 0 && dt > 0 ? federSchritt(beckenFeder, ganz, weich, dt) : ganz;
      figur.position.y += becken;
      for (let i = 0; i < 2; i++) {
        let anheben = hub[i] - becken + reserve;
        if (weich > 0 && anheben < 0) anheben *= last[i];
        if ((weich > 0 ? Math.abs(anheben) : anheben) <= (kimodo ? 0 : .0005) || (last[i] < .01 && spalt[i] + becken >= 0)) continue;
        const [ober, unter, fuss] = beine[i];
        if (!ober || !unter || !fuss) continue;
        fuss.getWorldPosition(ziel); ziel.y += anheben;
        zweiKnochen(ober, unter, fuss, ziel, vorne);
      }
      if (kimodo && steht) {
        // Beim Halt kann die letzte Sohlenkorrektur das Scharnier aus
        // der zulässigen Ebene drehen. Knöchel und Stiefellage erhalten.
        for (const [ober, unter, fuss] of beine) {
          if (!ober || !unter || !fuss) continue;
          const becken = ober.parent!.quaternion;
          oben.multiplyQuaternions(becken, ober.quaternion).normalize();
          ziel.set(1,0,0).applyQuaternion(oben);
          if (Math.abs(Math.atan2(ziel.y,ziel.x)) <= FIGUR.kimodo.gelenke.ebene*GRAD) continue;
          schuh.copy(oben).multiply(unter.quaternion).multiply(fuss.quaternion);
          beinebene(oben,unter.quaternion,unter.position.length(),fuss.position.length());
          ober.quaternion.copy(becken).invert().multiply(oben);
          fuss.quaternion.copy(oben).multiply(unter.quaternion).invert().multiply(schuh);
        }
      }
      if (kurve) messen(spalt, hoehe, zuvor);
      for (let i = 0; i < 2; i++) {
        const phase = fest?.[i], [ober, unter, fuss] = beine[i];
        if (typeof phase === 'number' && ober && unter && fuss) {
          // Der Schrittfuß streift in der Eingangsblende nicht über den Boden.
          messen(spalt, hoehe);
          const fehlt = FIGUR.kimodo.bereit.nachsatz.hub * Math.sin(Math.PI * phase) - spalt[i];
          if (fehlt > 0) { fuss.getWorldPosition(ziel); ziel.y += fehlt; zweiKnochen(ober, unter, fuss, ziel, vorne); }
        }
        haelt[i] = !!ballen && !!fest?.[i];
        if (haelt[i]) { ballen![i].getWorldPosition(haltort[i]); ballen![i].getWorldQuaternion(haltlage[i]); }
      }
    },
    /** D1463 · Festgehaltene Füße nach einer späteren Blende der Beine wieder an ihren Ort. */
    halte() {
      for (let i = 0; i < 2; i++) if (haelt[i]) { ballen![i].getWorldPosition(aufstand); hebeFerse(i, haltort[i], haltlage[i]); }
    },
  };
}
