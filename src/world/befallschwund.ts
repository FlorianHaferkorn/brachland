/**
 * D848: Beim Reinigen bricht der Befall in Brocken ab, die fallen, aufschlagen, sich flach legen und liegen bleiben. Nach zwölf Sekunden
 * sinken sie in den Boden (Abweichung zugunsten des Spiels: In Wirklichkeit blieben sie liegen, bis sie verrotten).
 *
 * Kein neues Material und damit kein neuer Schatter mitten im Spiel: Die Brocken sind wieder ein Netz mit Gelenken, je Brocken eines,
 * dessen Lage die Fallrechnung setzt. Die Ecken eines Brockens werden in dem Bild auf Weltmass gebracht, in dem er abbricht.
 */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { BufferAttribute, BufferGeometry, Bone, type Mesh, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';

/** Zahl der Brocken, Fallbeschleunigung, Rückprall einer morschen Kruste, Liegezeit und Einsinken in Sekunden. */
const BROCKEN = 48, G = PHYSIK.schwerkraft, PRALL = .16, LIEGT = 12, SINKT = 4;

interface Bruch { index: BufferAttribute; stufen: Uint32Array; ecken: Uint32Array; ab: Uint32Array; bruchindex: BufferAttribute }
const brueche = new WeakMap<BufferGeometry, Bruch>();
/** Zerlegt den Befall einmal je Vorlage: kleine Teile bleiben ganz, die grossen Krusten brechen entlang der Dreiecke. */
export function brichBefall(g: BufferGeometry): Bruch {
  const fertig = brueche.get(g); if (fertig) return fertig;
  const alt = g.index!.array, ort = g.attributes.position, n = ort.count, T = alt.length / 3, haupt = new Uint32Array(n);
  for (let i = 0; i < n; i++) haupt[i] = i;
  const wurzel = (i: number) => { while (haupt[i] !== i) i = haupt[i] = haupt[haupt[i]]; return i; };
  for (let t = 0; t < T; t++) { const a = wurzel(alt[t * 3]); haupt[wurzel(alt[t * 3 + 1])] = a; haupt[wurzel(alt[t * 3 + 2])] = a; }
  const m = new Float32Array(T * 3), teil = new Map<number, [number, number, number, number]>();
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) { const i = alt[t * 3 + k]; m[t * 3] += ort.getX(i) / 3; m[t * 3 + 1] += ort.getY(i) / 3; m[t * 3 + 2] += ort.getZ(i) / 3; }
    const w = wurzel(alt[t * 3]); let s = teil.get(w); if (!s) teil.set(w, s = [0, 0, 0, 0]); s[0] += m[t * 3]; s[1] += m[t * 3 + 1]; s[2] += m[t * 3 + 2]; s[3]++;
  }
  // Keime: immer der Punkt, der von allen bisherigen am weitesten weg liegt.
  const keime: number[][] = [], fern = new Float32Array(T).fill(Infinity); let naechster = 0;
  while (keime.length < Math.min(BROCKEN, T)) {
    const k = [m[naechster * 3], m[naechster * 3 + 1], m[naechster * 3 + 2]]; keime.push(k); let weit = -1;
    for (let t = 0; t < T; t++) { const d = (m[t * 3] - k[0]) ** 2 + (m[t * 3 + 1] - k[1]) ** 2 + (m[t * 3 + 2] - k[2]) ** 2; if (d < fern[t]) fern[t] = d; if (fern[t] > weit) { weit = fern[t]; naechster = t; } }
  }
  const keim = (x: number, y: number, z: number) => { let b = 0, d = Infinity; keime.forEach((k, i) => { const e = (x - k[0]) ** 2 + (y - k[1]) ** 2 + (z - k[2]) ** 2; if (e < d) { d = e; b = i; } }); return b; };
  const ganz = new Map([...teil].filter(([, s]) => s[3] < 480).map(([w, s]) => [w, keim(s[0] / s[3], s[1] / s[3], s[2] / s[3])])), listen: number[][] = keime.map(() => []);
  for (let t = 0; t < T; t++) listen[ganz.get(wurzel(alt[t * 3])) ?? keim(m[t * 3], m[t * 3 + 1], m[t * 3 + 2])].push(t);
  // Reihenfolge fest, aber ohne erkennbares Muster. Was zuletzt in der Liste steht, bricht zuerst.
  const liste = listen.filter(l => l.length).sort((a, b) => (Math.imul(a[0] + 1, 0x9e3779b1) >>> 0) - (Math.imul(b[0] + 1, 0x9e3779b1) >>> 0));
  const neu = new Uint16Array(alt.length), stufen = new Uint32Array(liste.length + 1), ecken: number[] = [], ab = new Uint32Array(liste.length + 1), eigen = new Uint16Array(alt.length); let o = 0;
  liste.forEach((l, b) => { const da = new Map<number, number>(); for (const t of l) for (let k = 0; k < 3; k++) { const i = alt[t * 3 + k]; let e = da.get(i); if (e === undefined) { da.set(i, e = ecken.length); ecken.push(i); } neu[o] = i; eigen[o++] = e; } stufen[b + 1] = o; ab[b + 1] = ecken.length; });
  const r = { index: new BufferAttribute(neu, 1), stufen, ecken: Uint32Array.from(ecken), ab, bruchindex: new BufferAttribute(eigen, 1) }; brueche.set(g, r); return r;
}

interface Stueck { p: Vector3; v: Vector3; q: Quaternion; achse: Vector3; dreh: number; halb: Vector3; dicke: Vector3; liegt: number; ziel: Quaternion | null; boden: number; fuss: number; fest: number }
const S = new Matrix4(), a = new Vector3(), b = new Vector3(), qd = new Quaternion(), EINS = new Vector3(1, 1, 1);
const streu = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/** `setze(anteil)`: Anteil des noch haftenden Befalls (1 = alles, 0 = nichts). `schritt(dt)` lässt die Brocken fallen und meldet, ob noch einer zu sehen ist. */
export function befallSchwund(netz: Mesh, hoeheAn: (x: number, z: number) => number) {
  const quelle = netz.geometry as BufferGeometry, bruch = brichBefall(quelle), { stufen, ecken, ab } = bruch, N = stufen.length - 1, rest = new BufferGeometry();
  for (const [n, w] of Object.entries(quelle.attributes)) rest.setAttribute(n, w);
  rest.setIndex(bruch.index); rest.boundingSphere = quelle.boundingSphere; rest.boundingBox = quelle.boundingBox;
  const gn = new BufferGeometry(), gelenke = Array.from({ length: N }, () => { const k = new Bone(); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; k.matrixWorld.makeScale(0, 0, 0); return k; });
  for (const [n, w] of Object.entries(quelle.attributes)) {
    const neu = new BufferAttribute(new (w.array.constructor as Float32ArrayConstructor)(ecken.length * w.itemSize), w.itemSize, w.normalized);
    if (n !== 'position' && n !== 'normal' && n !== 'skinIndex' && n !== 'skinWeight') for (let e = 0; e < ecken.length; e++) for (let k = 0; k < w.itemSize; k++) neu.setComponent(e, k, w.getComponent(ecken[e], k));
    gn.setAttribute(n, neu);
  }
  for (let i = 0; i < N; i++) for (let e = ab[i]; e < ab[i + 1]; e++) { gn.attributes.skinIndex.setX(e, i); gn.attributes.skinWeight.setX(e, 1); }
  gn.setIndex(bruch.bruchindex); gn.setDrawRange(0, 0);
  const haut = netz as SkinnedMesh, fall = new SkinnedMesh(gn, netz.material), stuecke: (Stueck | null)[] = Array.from({ length: N }, () => null);
  fall.name = 'Befallbruch'; fall.castShadow = fall.receiveShadow = true; fall.frustumCulled = false; fall.bind(new Skeleton(gelenke, gelenke.map(() => new Matrix4())), new Matrix4()); netz.parent!.add(fall);
  let haftet = N;
  /** Bringt Brocken `i` mit der Haltung dieses Bildes auf Weltmass und gibt ihm Schwung. */
  const loesen = (i: number) => {
    const P = quelle.attributes.position, Q = quelle.attributes.normal, J = quelle.attributes.skinIndex, W = quelle.attributes.skinWeight, B = haut.skeleton.boneMatrices!, zp = gn.attributes.position, zn = gn.attributes.normal, von = ab[i], bis = ab[i + 1], mitte = new Vector3(), dicke = new Vector3();
    for (let e = von; e < bis; e++) {
      const o = ecken[e]; S.elements.fill(0);
      for (let k = 0; k < 4; k++) { const w = W.getComponent(o, k); if (w) { const j = J.getComponent(o, k) * 16; for (let x = 0; x < 16; x++) S.elements[x] += B[j + x] * w; } }
      S.multiply(haut.bindMatrix); a.fromBufferAttribute(P, o).applyMatrix4(S); b.fromBufferAttribute(Q, o).transformDirection(S); mitte.add(a); dicke.add(b); zp.setXYZ(e, a.x, a.y, a.z); zn.setXYZ(e, b.x, b.y, b.z);
    }
    mitte.divideScalar(bis - von); if (dicke.lengthSq() < 1e-6) dicke.set(0, 1, 0); dicke.normalize();
    // Halbe Masse des Brockens: quer zur Haut (dünn) und in den beiden Richtungen der Fläche.
    const laengs = a.set(Math.abs(dicke.y) < .9 ? 0 : 1, Math.abs(dicke.y) < .9 ? 1 : 0, 0).cross(dicke).normalize().clone(), quer = laengs.clone().cross(dicke), halb = new Vector3();
    for (let e = von; e < bis; e++) { b.fromBufferAttribute(zp, e).sub(mitte); zp.setXYZ(e, b.x, b.y, b.z); halb.max(a.set(Math.abs(b.dot(dicke)), Math.abs(b.dot(laengs)), Math.abs(b.dot(quer)))); }
    // Nur die Ecken dieses Brockens gehen zur Karte.
    for (const w of [zp, zn]) { (w as BufferAttribute).addUpdateRange(von * 3, (bis - von) * 3); w.needsUpdate = true; }
    const weg = dicke.clone().setY(0); if (weg.lengthSq() < .05) weg.set(streu(i, 1) - .5, 0, streu(i, 2) - .5); weg.normalize();
    stuecke[i] = { p: mitte, v: weg.multiplyScalar(.35 + .75 * streu(i, 3)).setY(.1 + .5 * streu(i, 4)), q: new Quaternion(), achse: new Vector3(streu(i, 5) - .5, .3 * (streu(i, 6) - .5), streu(i, 7) - .5).normalize(), dreh: 1.5 + 5 * streu(i, 8), halb, dicke, liegt: -1, ziel: null, boden: 0, fuss: 0, fest: 0 };
  };
  /** Halbe Höhe des gedrehten Brockens über seiner Mitte; das Drittel gleicht aus, dass eine gewölbte Kruste ihren Quader nicht füllt. */
  const stuetze = (s: Stueck) => { a.copy(s.dicke).applyQuaternion(s.q); const y = Math.abs(a.y); return s.halb.x * y * .67 + Math.min(s.halb.y, s.halb.z) * Math.sqrt(1 - y * y); };
  /** D970: Abstand der Mitte von der tiefsten Ecke, wenn der Brocken in `ziel` auf dem Hang liegt. Einmal je Brocken beim Aufschlag; der Quader allein liess dicke Klumpen 6 cm über dem Boden schweben. */
  const auflage = (i: number, ziel: Quaternion, hang: Vector3) => { const P = gn.attributes.position; let t = Infinity; for (let e = ab[i]; e < ab[i + 1]; e++) t = Math.min(t, b.fromBufferAttribute(P, e).applyQuaternion(ziel).dot(hang)); return -t / Math.max(.3, Math.abs(hang.y)); };
  return {
    netz: fall,
    setze(anteil: number) {
      if (anteil >= 1) { netz.geometry = quelle; return; }
      const soll = Math.round(Math.max(0, anteil) * N); if (haftet > soll) haut.skeleton.update(); while (haftet > soll) loesen(--haftet);
      netz.geometry = rest; rest.setDrawRange(0, stufen[haftet]); gn.setDrawRange(stufen[haftet], stufen[N] - stufen[haftet]);
    },
    schritt(dt: number) {
      let da = haftet > 0;
      for (let i = haftet; i < N; i++) {
        const s = stuecke[i]; if (!s) continue; da = true;
        if (s.liegt < 0) {
          if (PHYSIK_AKTIV) s.p.y += .5 * G * dt * dt;
          s.v.y -= G * dt; s.p.addScaledVector(s.v, dt);
          if (s.ziel) s.q.slerp(s.ziel, Math.min(1, dt * 14)); else s.q.premultiply(qd.setFromAxisAngle(s.achse, s.dreh * dt));
          s.boden = hoeheAn(s.p.x, s.p.z); if (s.ziel) s.fest = Math.min(1, s.fest + dt * 6);
          const quader = stuetze(s), tief = s.boden + quader + (s.fuss - quader) * s.fest;
          if (s.p.y < tief) {
            s.p.y = tief; s.v.set(s.v.x * .45, s.v.y < -.8 ? -s.v.y * PRALL : 0, s.v.z * .45);
            if (!s.ziel) {   // Aufgeschlagen: Die flache Seite legt sich auf den Hang.
              const e = .12, hang = new Vector3(hoeheAn(s.p.x - e, s.p.z) - hoeheAn(s.p.x + e, s.p.z), 2 * e, hoeheAn(s.p.x, s.p.z - e) - hoeheAn(s.p.x, s.p.z + e)).normalize(); const auf = hang.clone(); a.copy(s.dicke).applyQuaternion(s.q); if (a.y < 0) hang.negate(); s.ziel = qd.setFromUnitVectors(a, hang).clone().multiply(s.q); s.fuss = auflage(i, s.ziel, auf) - .01;   // einen Zentimeter in der Erde
            }
            if (s.fest === 1 && s.v.lengthSq() < .0025 && s.q.angleTo(s.ziel) < .02) s.liegt = 0;
          }
        } else { s.liegt += dt; if (s.liegt < LIEGT) continue; s.p.y -= dt * (s.halb.x * 2 + .05) / SINKT; if (s.liegt > LIEGT + SINKT) { stuecke[i] = null; gelenke[i].matrixWorld.makeScale(0, 0, 0); continue; } }
        gelenke[i].matrixWorld.compose(s.p, s.q, EINS);
      }
      return da;
    },
    /** Räumt Brocken weg und gibt dem Netz den vollen Befall zurück. */
    loese() { netz.geometry = quelle; fall.removeFromParent(); fall.skeleton.dispose(); gn.dispose(); rest.dispose(); },
  };
}
