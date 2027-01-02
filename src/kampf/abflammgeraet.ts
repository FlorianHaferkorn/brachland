/**
 * D1380 — das Abflammgerät im Bild: Modell, linke Hand am Griff, Weg vom Gurt ins Ziel und zurück. Regeln stehen in `echtzeit.ts` und `geraete.ts`,
 * die Flamme in `flamme.ts`. Baulich ein Handbrenner, wie Dachdecker ihn führen: Pistolengriff, Ventilblock mit Stellrad, Stahlrohr, Brennerglocke.
 * Die Schraubkartusche hängt vor dem Griff senkrecht nach unten, Ventil oben: Nur so kommt Gas und nicht Flüssigkeit in die Düse.
 *
 * Raum des Geräts wie bei den Waffen (`griff.ts`): Nullpunkt Mitte des Griffs, +Y zum unteren Ende. Das Rohr zeigt nach `ROHR`.
 */
import * as THREE from 'three';
import { baueFlamme, type Brennender } from './flamme.js';
import type { Figurlaufzeit } from '../data/schema.js';
import { baueGeraethalt } from './griff.js';
import { brandPrasseln, flammeAn, flammeKlick } from '../ton/flammenton.js';

/** Was der Kampf je Bild meldet (`Kampfplatz.tsx`) und die Figur zeigt. Ohne Kampf hängt das Gerät am Gurt. */
export const GERAETEBILD = {
  /** `vorlauf` hebt und zündet, `stoss` brennt, `tausch` wechselt die Kartusche. `anteil` 0…1 der Phase, `dauer` Sekunden. */
  stand: 'gurt' as 'gurt' | 'vorlauf' | 'stoss' | 'nach' | 'tausch', anteil: 0, dauer: 1,
  blick: 0, boden: 0,
  /** Mitte und Halbmesser dessen, der im Kegel steht. */
  ziel: null as { x: number; y: number; z: number; radius: number } | null,
  /** Ort eines Treffers in diesem Bild; wer ihn zeigt, leert ihn. */
  treffer: null as THREE.Vector3 | null,
  brennt: [] as Brennender[],
};
export const geraeteRuhe = (): void => { GERAETEBILD.stand = 'gurt'; GERAETEBILD.ziel = GERAETEBILD.treffer = null; GERAETEBILD.brennt = []; };

/** Halbmesser des Griffs, Meter: der Schaft, für den die Finger gerechnet sind (`tools/griffe.ts` `STAERKE`, `einsatzaxt` links). */
export const GRIFFMASS = { radius: 0.0165, lang: 0.118 };
/** Neigung des Rohrs gegen den Griff: 108° zum Griffende, wie an einer Bohrmaschine. Dann bleibt das Handgelenk gerade. */
const NEIGUNG = 108 * Math.PI / 180;
export const ROHR = new THREE.Vector3(Math.sin(NEIGUNG), Math.cos(NEIGUNG), 0);
/** Lage der Teile, Meter: Kopf über der Faust, Kartusche vor den Fingern, Mündung der Glocke; Kartusche 0,35 kg Gas und Blech. */
export const MASS = { kopf: -0.078, kartusche: { vor: 0.098, radius: 0.036, lang: 0.17 }, muendung: 0.44, glocke: 0.028 };
/** Sichtbare Länge der Flamme ab Mündung: Mit Arm und Rohr reicht sie so weit wie die Regel (2,0 m ab Körpermitte). */
export const FLAMMENLAENGE = 1.5;

/** Farbe und Rauheit je Ecke streuen: Abrieb, Staub, Anlauffarben. Fester Startwert. */
function faerbe(g: THREE.BufferGeometry, farbe: (p: THREE.Vector3, w: number) => THREE.Color): THREE.BufferGeometry {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const h = Math.sin(v.x * 913.1 + v.y * 517.7 + v.z * 1291.3) * 43758.5453;
    farbe(v, h - Math.floor(h)).toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const f = (h: string) => new THREE.Color(h);

export function baueAbflammgeraet() {
  const gruppe = new THREE.Group(); gruppe.name = 'Abflammgeraet';
  const gummi = new THREE.MeshStandardMaterial({ color: '#1d1c1a', roughness: 0.82 });
  const stahl = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.85 });
  const lack = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
  const messing = new THREE.MeshStandardMaterial({ color: '#9a7636', roughness: 0.45, metalness: 0.8 });
  const teil = (g: THREE.BufferGeometry, m: THREE.Material, eltern: THREE.Object3D = gruppe) => { const n = new THREE.Mesh(g, m); n.castShadow = true; n.receiveShadow = true; eltern.add(n); return n; };
  // Griff: Gummi mit Rillen, unten ein Wulst, damit er nicht aus der Faust rutscht.
  const r = GRIFFMASS.radius, l = GRIFFMASS.lang, rillen: THREE.Vector2[] = [new THREE.Vector2(0, -l / 2 - 0.012)];
  for (let i = 0; i <= 44; i++) { const y = -l / 2 - 0.012 + (l + 0.02) * i / 44; rillen.push(new THREE.Vector2(r + (i % 4 < 2 ? 0 : -0.0011) + Math.max(0, y - l / 2 + 0.012) * 0.28, y)); }
  rillen.push(new THREE.Vector2(0, l / 2 + 0.008));
  teil(new THREE.LatheGeometry(rillen, 20), gummi);
  // Alles Weitere liegt am Rohr: eigene Gruppe, −Y des Zylinders zeigt nach hinten.
  const lauf = new THREE.Group(); lauf.position.set(0, MASS.kopf, 0); lauf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ROHR); gruppe.add(lauf);
  const grau = f('#8d8c86'), dunkel = f('#4b4944');
  const block = new THREE.CapsuleGeometry(0.0155, 0.125, 4, 14); block.translate(0, 0.048, 0);
  teil(faerbe(block, (_, w) => grau.clone().lerp(dunkel, w * 0.45)), stahl, lauf);
  const rad = teil(new THREE.CylinderGeometry(0.017, 0.017, 0.014, 18), messing, lauf); rad.position.y = -0.04;      // Stellrad hinten, wo der Daumen hinkommt
  for (let i = 0; i < 6; i++) { const z = teil(new THREE.CylinderGeometry(0.0035, 0.0035, 0.015, 6), messing, lauf); z.position.set(Math.cos(i * 1.047) * 0.017, -0.04, Math.sin(i * 1.047) * 0.017); }
  const rohr = new THREE.CylinderGeometry(0.0062, 0.0062, 0.26, 12, 8); rohr.translate(0, 0.24, 0);
  teil(faerbe(rohr, (p, w) => grau.clone().lerp(f('#6d5638'), Math.max(0, (p.y - 0.2) / 0.17) * 0.8).lerp(dunkel, w * 0.3)), stahl, lauf);
  // Glocke: Stahlblech, von der Hitze strohgelb bis blau angelaufen, innen verrusst; vier Luftlöcher als dunkle Ringe am Hals.
  const m = MASS.muendung, R = MASS.glocke, wand = [[0.0085, m - 0.095], [0.0125, m - 0.088], [0.0135, m - 0.07], [0.02, m - 0.055], [R - 0.001, m - 0.035], [R, m - 0.012], [R + 0.0012, m]].map(([x, y]) => new THREE.Vector2(x, y));
  const innen = wand.slice(1).reverse().map(p => new THREE.Vector2(p.x - 0.0016, p.y));
  const glocke = new THREE.LatheGeometry([...wand, ...innen], 28);
  teil(faerbe(glocke, (p, w) => { const aussen = Math.hypot(p.x, p.z) > (p.y > m - 0.035 ? R - 0.0012 : 0.0118) - (p.y < m - 0.05 ? 0.002 : 0), t = (p.y - m + 0.095) / 0.095;
    return !aussen ? f('#1a1613') : grau.clone().lerp(f('#8a6a3a'), Math.min(1, t * 2)).lerp(f('#4a4a66'), Math.max(0, t * 2 - 1)).lerp(dunkel, w * 0.35); }), stahl, lauf).material.side = THREE.DoubleSide;
  for (let i = 0; i < 4; i++) { const loch = teil(new THREE.CylinderGeometry(0.0032, 0.0032, 0.0278, 8), new THREE.MeshBasicMaterial({ color: '#0b0a09' }), lauf); loch.rotation.z = Math.PI / 2; loch.rotation.y = i * Math.PI / 4; loch.position.y = m - 0.078; loch.castShadow = false; }
  // Abzug mit Zünder unter dem Block, vor dem Zeigefinger.
  const abzug = teil(new THREE.BoxGeometry(0.008, 0.032, 0.009), gummi); abzug.position.set(0.032, -0.05, 0); abzug.rotation.z = -0.35;
  // Kartusche: gezogenes Blech mit eingezogener Schulter und Bodenwulst, Lack abgestossen, ohne Marke. Hängt am Block, quer zum Rohr.
  const K = MASS.kartusche, kartusche = new THREE.Group(); kartusche.position.set(0, K.vor, 0); kartusche.rotation.z = Math.PI / 2; lauf.add(kartusche);
  const profil = [[0, 0.012], [0.011, 0.012], [0.011, 0.026], [0.0165, 0.029], [0.027, 0.035], [K.radius - 0.002, 0.044], [K.radius, 0.052], [K.radius, 0.09], [K.radius, 0.13], [K.radius, K.lang + 0.012], [K.radius + 0.0012, K.lang + 0.016], [K.radius - 0.002, K.lang + 0.021], [0.024, K.lang + 0.014], [0, K.lang + 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
  const dose = new THREE.LatheGeometry(profil, 30);
  teil(faerbe(dose, (p, w) => { const kante = p.y < 0.05 || p.y > K.lang + 0.01, band = p.y > 0.085 && p.y < 0.135; return kante ? f('#8b8a84').lerp(f('#6b4a30'), w * 0.6) : f(band ? '#c9c2ad' : '#5c6468').lerp(f('#6b5a44'), w * 0.22); }), lack, kartusche);
  const muendung = new THREE.Object3D(); muendung.position.y = m - 0.02; lauf.add(muendung);
  return { gruppe, kartusche, muendung, weg() { gruppe.removeFromParent(); gruppe.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); } };
}

const UNTEN = new THREE.Vector3(0, -1, 0), _z = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();
/** Rohrrahmen im Raum des Geräts: Rohr, quer dazu zum Griffende, Seite. */
const RAHMEN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ROHR, new THREE.Vector3(0, 0, 1).cross(ROHR), new THREE.Vector3(0, 0, 1))).invert();
/** Drehung des Geräts, damit das Rohr nach `ziel` zeigt und das Griffende nach `ende`. */
export function richte(q: THREE.Quaternion, ziel: THREE.Vector3, ende: THREE.Vector3): THREE.Quaternion {
  _z.crossVectors(ziel, ende).normalize(); _n.crossVectors(_z, ziel);
  return q.setFromRotationMatrix(_m.makeBasis(ziel, _n, _z)).multiply(RAHMEN);
}
const glatt = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** Griffmitte im Anschlag, von der linken Schulter aus, in Armlängen: vorn, unten, zur Mitte. Ellbogen rund 110°, Griff vor der unteren Rippe. */
const ANSCHLAG = { vorn: 0.66, unten: 0.52, innen: 0.1 };
/** Neigung des Rohrs ohne Ziel und ihre Grenzen, rad; Schwenk während des Stosses, rad. */
const SENKE = -0.16, SENKE_VON = -0.7, SENKE_BIS = 0.15, SCHWENK = 0.11;

/** Ort der Griffmitte im Anschlag, von der linken Schulter aus. */
function griffort(ort: THREE.Vector3, schulter: THREE.Vector3, arm: number, blick: number): void {
  const fx = -Math.sin(blick), fz = -Math.cos(blick);
  ort.set(schulter.x + (fx * ANSCHLAG.vorn - fz * ANSCHLAG.innen) * arm, schulter.y - ANSCHLAG.unten * arm, schulter.z + (fz * ANSCHLAG.vorn + fx * ANSCHLAG.innen) * arm);
}
const richteRohr = (q: THREE.Quaternion, blick: number, senke: number) => richte(q, _v.set(-Math.sin(blick) * Math.cos(senke), Math.sin(senke), -Math.cos(blick) * Math.cos(senke)), UNTEN);
/** Der ganze Anschlag, für die Prüfung in `tests/griff.test.ts`. */
export function anschlag(ort: THREE.Vector3, q: THREE.Quaternion, schulter: THREE.Vector3, arm: number, blick: number, senke: number): void { griffort(ort, schulter, arm, blick); richteRohr(q, blick, senke); }

/** Dieselbe Bindung für Gurt, Griffweg und Netztest. */
type Brennerlage = Figurlaufzeit['kimodo']['tragen']['brenner'];
export function geraetAmGurt(netz: THREE.SkinnedMesh, lage?: Brennerlage) {
  // Platz am Gurt, in Ruhelage gerechnet: links an der Hüfte, Rohr nach unten, Griffende nach hinten.
  const ruhe = (name: string) => netz.skeleton.boneInverses[netz.skeleton.bones.findIndex(b => b.name === name)].clone().invert(), B = ruhe('pelvis'), ort = (n: string) => new THREE.Vector3().setFromMatrixPosition(ruhe(n));
  const links = ort('upperarm_l').sub(ort('upperarm_r')).normalize(), hoch = ort('upperarm_l').add(ort('upperarm_r')).multiplyScalar(0.5).sub(ort('pelvis')).normalize(), vorn = new THREE.Vector3().crossVectors(links, hoch).normalize();
  if (lage) {
    // Mit links erreichbar. Das Rohr weist quer hinter dem Gurt nach rechts unten.
    const griff = new THREE.Vector3(...lage.griff), rohr = new THREE.Vector3(...lage.rohr).normalize();
    const ende = new THREE.Vector3(-1,-1,0).applyAxisAngle(rohr,THREE.MathUtils.degToRad(lage.drehGrad));
    return new THREE.Matrix4().compose(griff, richte(new THREE.Quaternion(), rohr, ende), _s.set(1,1,1)).premultiply(B.invert());
  }
  return new THREE.Matrix4().compose(ort('pelvis').addScaledVector(links, 0.205).addScaledVector(hoch, 0.05).addScaledVector(vorn, 0.03), richte(new THREE.Quaternion(), hoch.clone().multiplyScalar(-1).addScaledVector(vorn, -0.12).normalize(), vorn.clone().negate()), _s.set(1, 1, 1)).premultiply(B.invert());
}

export type Geraetfuehrung = NonNullable<ReturnType<typeof baueGeraetfuehrung>>;
/** Hängt das Gerät an die Figur. `null`, wenn ihr ein Knochen oder der gerechnete Griff fehlt. */
export function baueGeraetfuehrung(figur: THREE.Object3D, gestalt: string, lage?: Brennerlage) {
  const halt = baueGeraethalt(figur, gestalt), becken = figur.getObjectByName('pelvis'), netz = (() => { let n: THREE.SkinnedMesh | null = null; figur.traverse(o => { if (!n && (o as THREE.SkinnedMesh).isSkinnedMesh) n = o as THREE.SkinnedMesh; }); return n as THREE.SkinnedMesh | null; })();
  if (!halt || !becken || !netz) return null;
  const geraet = baueAbflammgeraet(), flamme = baueFlamme(); figur.add(geraet.gruppe);
  const gurt = geraetAmGurt(netz, lage);
  const pG = new THREE.Vector3(), qG = new THREE.Quaternion(), pA = new THREE.Vector3(), qA = new THREE.Quaternion(), p = new THREE.Vector3(), q = new THREE.Quaternion(), duese = new THREE.Vector3(), richtung = new THREE.Vector3(), masse = new THREE.Vector3(1, 1, 1);
  let zug = 0, kraft = 0, uhr = 0, geklickt = false, lichter: THREE.Light[] = [], szene: THREE.Scene | null = null, warm = false;
  /** Licht der Szene im Verhältnis zum hellen Tag. Die Flamme bleibt gleich hell, die Umgebung nicht. */
  const tageslicht = () => { let s = 0; for (const l of lichter) s += l.intensity * (0.2126 * l.color.r + 0.7152 * l.color.g + 0.0722 * l.color.b) * (l instanceof THREE.DirectionalLight ? 0.45 : 0.6); return Math.min(1.5, s / TAG); };
  return {
    geraet: geraet.gruppe, muendung: geraet.muendung, halt,
    /** Vor dem Mixer: nimmt die eigene Bewegung wieder heraus. Vor `Griff.loese`. */
    loese() { halt.loese(); },
    /** Nach Mixer, Füssen und Waffengriff. */
    schritt(dt: number, kamera: THREE.Camera, gl?: THREE.WebGLRenderer) {
      const G = GERAETEBILD, an = G.stand !== 'gurt'; uhr += dt;
      if (!flamme.gruppe.parent) { let o: THREE.Object3D = figur; while (o.parent) o = o.parent; if (!(o as THREE.Scene).isScene) return; szene = o as THREE.Scene; szene.add(flamme.gruppe); }
      if (!warm && gl && szene) { warm = true; flamme.waermeVor(gl, szene, kamera); }
      // Vom Gurt in den Anschlag über den Vorlauf, zurück in 0,35 s.
      if (G.stand === 'vorlauf') zug = Math.max(zug, Math.min(1, G.anteil / 0.8)); else if (G.stand === 'tausch') zug = Math.max(zug, Math.min(1, G.anteil * G.dauer / 0.35)); else if (an) zug = Math.min(1, zug + dt / 0.12); else zug = Math.max(0, zug - dt / 0.35);
      becken.updateWorldMatrix(true, false); _m.multiplyMatrices(becken.matrixWorld, gurt).decompose(pG, qG, masse); p.copy(pG); q.copy(qG);
      if (zug > 0) {
        const arm = halt.arm(), fx = -Math.sin(G.blick), fz = -Math.cos(G.blick), schulter = halt.schulter(_w);
        griffort(pA, schulter, arm, G.blick);
        let senke = SENKE, schwenk = 0;
        if (G.stand === 'tausch') { const t = glatt(Math.min(G.anteil, 1 - G.anteil) * 5); senke = SENKE + 0.75 * t; pA.y += 0.1 * t; pA.x -= fx * 0.08 * t; pA.z -= fz * 0.08 * t; }
        else if (G.ziel) senke = Math.min(SENKE_BIS, Math.max(SENKE_VON, Math.atan2(G.ziel.y - pA.y - 0.08, Math.hypot(G.ziel.x - pA.x, G.ziel.z - pA.z))));
        if (G.stand === 'stoss') { schwenk = SCHWENK * Math.sin(G.anteil * Math.PI * 2); pA.y += 0.004 * Math.sin(uhr * 61); }
        richteRohr(qA, G.blick + schwenk, senke);
        // Erst greift die Hand am Gurt, dann kommt das Gerät im Bogen aussen herum nach vorn.
        const t = glatt((zug - 0.25) / 0.75); p.lerpVectors(pG, pA, t); q.slerpQuaternions(qG, qA, t); const aussen = Math.sin(t * Math.PI) * (lage?.bogen ?? 0.1); p.x += fz * aussen; p.z -= fx * aussen;
      }
      halt.schritt(p, q, glatt(zug / 0.25));
      // An der Figur befestigt, in der Welt gerechnet: Der Arm kann kürzer sein als der Weg, dann gilt die Hand.
      if (zug > 0.25) halt.ort(p);
      figur.updateWorldMatrix(true, false); _m.copy(figur.matrixWorld).invert().multiply(new THREE.Matrix4().compose(p, q, masse)); _m.decompose(geraet.gruppe.position, geraet.gruppe.quaternion, geraet.gruppe.scale); geraet.gruppe.updateMatrixWorld(true);
      geraet.kartusche.visible = !(G.stand === 'tausch' && G.anteil > 0.3 && G.anteil < 0.62);
      // ---- Flamme
      if (G.stand === 'vorlauf') { if (!geklickt && G.anteil > 0.75) { geklickt = true; flammeKlick(); if (szene) { lichter = []; szene.traverseVisible(o => { if (o instanceof THREE.DirectionalLight || o instanceof THREE.HemisphereLight || o instanceof THREE.AmbientLight) lichter.push(o); }); } } } else geklickt = false;
      const soll = G.stand === 'stoss' ? 1 : G.stand === 'vorlauf' && G.anteil > 0.85 ? 0.12 : 0;
      kraft = soll > kraft ? Math.min(soll, kraft + dt / 0.09) : Math.max(soll, kraft - dt / 0.13); flammeAn(soll === 1);
      geraet.muendung.getWorldPosition(duese); richtung.copy(ROHR).applyQuaternion(geraet.gruppe.getWorldQuaternion(_q)).normalize();
      const weit = G.ziel ? Math.max(0.2, Math.hypot(G.ziel.x - duese.x, G.ziel.y - duese.y, G.ziel.z - duese.z) - G.ziel.radius * 0.8) : 99;
      if (G.treffer) { flamme.treffer(G.treffer, _v.copy(richtung).negate().setY(0.5)); G.treffer = null; }
      if (kraft > 0 || G.brennt.length || flamme.gruppe.visible) flamme.schritt(dt, duese, richtung, kraft, FLAMMENLAENGE, weit, G.boden, G.brennt, tageslicht());
      brandPrasseln(dt, G.brennt.reduce((s, b) => s + b.staerke, 0));
    },
    weg() { halt.loese(); flammeAn(false); flamme.weg(); geraet.weg(); },
  };
}
/** Lichtsumme der Szene am hellen Tag, an der `tageslicht` misst. */
const TAG = 2.2;
