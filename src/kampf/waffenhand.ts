/**
 * Lage einer Waffe an `Wrist.R` der Quaternius-Menschen (ADR-0008, D174 hierher gezogen): Klinge
 * entlang −Y, wie das Schwert im Paket. `Sword` hängt dort an `Middle1.R` (0, 0,00091, −0,00025) mit
 * −90° um Z, `Middle1.R` an `Wrist.R` (0, 0,00027, 0); die Finger sind entfernt, also direkt ans Gelenk.
 */
import * as THREE from 'three';

/**
 * D184: Der Speer aus Primitiven (kein Modell im Waffenpaket): Eschenschaft 2 m, die Hand sitzt im
 * hinteren Drittel, Spitze auf −Y wie die Klinge. Spielerin und Speermann tragen denselben.
 */
export function baueSpeer(): THREE.Group {
  const holz = new THREE.MeshStandardMaterial({ color: '#5a4431', roughness: 0.8 });
  const metall = new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.45, metalness: 0.6, name: 'Steel' });
  const teil = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
    const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; return m;
  };
  // Einfach: Eschenschaft, kegelige Spitze.
  const einfach = new THREE.Group();
  einfach.add(teil(new THREE.CylinderGeometry(0.018, 0.022, 2.0, 8), holz, -0.55));
  const spitze = teil(new THREE.ConeGeometry(0.04, 0.26, 6), metall, -1.68);
  spitze.rotation.x = Math.PI; einfach.add(spitze);
  // D186, Stufe 3 („meisterlich“): dunkler Schaft mit Messingwicklung, breites Blatt mit Mittelgrat,
  // Knebel unter dem Blatt (hält, was man trifft, auf Abstand), Schuh am Ende.
  const meister = new THREE.Group();
  const dunkel = new THREE.MeshStandardMaterial({ color: '#3b2a1e', roughness: 0.6 });
  const messing = new THREE.MeshStandardMaterial({ color: '#b08a3e', roughness: 0.35, metalness: 0.85 });
  const stahl = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.25, metalness: 0.9, name: 'Steel3' });
  meister.add(teil(new THREE.CylinderGeometry(0.019, 0.023, 2.05, 10), dunkel, -0.57));
  for (const y of [-0.05, 0.12, -1.2, -1.32]) meister.add(teil(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 10), messing, y));
  const blatt = teil(new THREE.OctahedronGeometry(0.1, 0), stahl, -1.78);
  blatt.scale.set(0.75, 3.2, 0.22); meister.add(blatt);
  const knebel = teil(new THREE.BoxGeometry(0.22, 0.03, 0.03), messing, -1.5);
  meister.add(knebel);
  meister.add(teil(new THREE.ConeGeometry(0.026, 0.1, 8), messing, 0.5));
  meister.visible = false;
  const g = new THREE.Group();
  g.add(einfach, meister);
  g.name = 'Speer';
  return g;
}

export const WAFFE_AN_HAND = {
  position: new THREE.Vector3(0, 0.00118, -0.00025),
  drehung: new THREE.Quaternion(-0.0116, 0.0118, -0.0165, 0.9997)
    .multiply(new THREE.Quaternion(0.000648, 0, -0.712020, 0.702159)).normalize(),
  // Knocheneinheiten: Die Armatur ist 100fach skaliert, Geometrie in Metern braucht 0,01.
  massstab: 0.01,
};

/** Hängt `waffe` (Meter, Griff im Ursprung) an die rechte Hand eines Menschen. `false`, wenn es keine gibt. */
export function haengeAnHand(figur: THREE.Object3D, waffe: THREE.Object3D): boolean {
  const hand = figur.getObjectByName('WristR') ?? figur.getObjectByName('Wrist.R');
  if (!hand) {
    const h = figur.getObjectByName('hand_r');
    if (!h) return false;
    legeAnHeldHand(waffe); h.add(waffe);
    return true;
  }
  waffe.position.copy(WAFFE_AN_HAND.position);
  waffe.quaternion.copy(WAFFE_AN_HAND.drehung);
  waffe.scale.setScalar(WAFFE_AN_HAND.massstab);
  hand.add(waffe);
  return true;
}

/**
 * Dieselbe Waffe an `hand_r` des neuen Skeletts (D175, UE-Mannequin): so gelegt, dass sie in der
 * Ruhe genauso im Raum liegt wie an `Wrist.R` der alten Wanderin — gerechnet mit
 * `.cache/handlage.mjs` aus beiden Dateien.
 */
export const WAFFE_AN_HELD_HAND = {
  position: new THREE.Vector3(-0.02204, 0.11643, 0.00679),
  drehung: new THREE.Quaternion(-0.49601, 0.50396, -0.49602, 0.50394).normalize(),
  massstab: 0.98399,
};
export function legeAnHeldHand(waffe: THREE.Object3D): void {
  waffe.position.copy(WAFFE_AN_HELD_HAND.position);
  waffe.quaternion.copy(WAFFE_AN_HELD_HAND.drehung);
  waffe.scale.setScalar(WAFFE_AN_HELD_HAND.massstab);
}

/**
 * D429: Die Fällaxt gleitet durch die rechte Hand (USDA Forest Service, *An Ax to Grind*, 1999): Die linke Hand hält
 * fest das Stielende, die rechte rutscht beim Ausholen zum Kopf hinauf und im Schlag zurück, im Treffen liegen beide am
 * Ende. Das Modell hängt an `hand_r` mit dem Ursprung an der **vorderen** Griffstelle (`tools/waffenmodelle.py`); die
 * Clips (`tools/waffenclips.py`, Posenfeld `griff`) legen die linke Hand dorthin, wo sie am Stiel sitzt. Hier wird das
 * Modell nach jedem Mixer-Schritt entlang seiner Achse so verschoben, dass sein Stielende (`griffLinks` hinter dem
 * Ursprung) in der linken Hand liegt.
 *
 * Gemessen wird wie in den Clips: das linke Handgelenk gegen das rechte, im Raum des Modells (Achse +Y = zum Ende).
 * Liegt die linke Hand nicht am Stiel (Rolle, Gang, Treffer) — mehr als `GLEITEN.los` quer zur Achse oder vor der
 * rechten —, bleibt die Waffe, wo die rechte Hand sie hält; dazwischen wird weich übergeblendet. Rückgabe: Verschiebung
 * in Metern des Modells (≤ 0; 0 = rechte Hand an der vorderen Griffstelle). `weite`: andere Grenzen für „gefasst“ (D1327, `GREIFT`).
 */
/**
 * D429: Bis D429 lag der Ursprung der Axt 8 cm vor dem Stielende (rechte Hand am Ende, Hände vertauscht), seither an
 * der vorderen Griffstelle 65 cm vor dem Ende. Wer noch die alten Clips spielt (die alte Wanderin, `?figur=alt`) und
 * wer die Axt am Rücken trägt, legt sie um diese Strecke versetzt an — dort bleibt alles, wie es war.
 */
export const AXT_URSPRUNG_VOR_D429 = -0.57;
export const GLEITEN = {
  /** Quer zur Achse bis hierher voll gefasst, Meter. */
  fest: 0.04,
  /** Ab hier quer zur Achse nicht gefasst, Meter. */
  los: 0.1,
  /** Kleinster Abstand der Handgelenke entlang des Stiels (zwei Fäuste nebeneinander), Meter. */
  faeuste: 0.08,
};
const _r = new THREE.Vector3(), _l = new THREE.Vector3(), _d = new THREE.Vector3();
export function gleiteAmStiel(waffe: THREE.Object3D, handR: THREE.Object3D, handL: THREE.Object3D, griffLinks: number, weite: { fest: number; los: number } = GLEITEN): number {
  const basis = (waffe.userData.gleitBasis ??= waffe.position.clone()) as THREE.Vector3;
  waffe.position.copy(basis);
  handL.updateWorldMatrix(true, false);
  waffe.updateWorldMatrix(true, false);
  waffe.worldToLocal(handR.getWorldPosition(_r));
  waffe.worldToLocal(handL.getWorldPosition(_l));
  const entlang = _l.y - _r.y, quer = Math.hypot(_l.x - _r.x, _l.z - _r.z);
  const gefasst = Math.min(1, Math.max(0, (weite.los - quer) / (weite.los - weite.fest)))
    * Math.min(1, Math.max(0, (entlang - GLEITEN.faeuste / 2) / (GLEITEN.faeuste / 2)));
  const t = gefasst * Math.max(GLEITEN.faeuste - griffLinks, Math.min(0, entlang - griffLinks));
  if (t !== 0) {
    _d.set(0, t, 0).multiply(waffe.scale).applyQuaternion(waffe.quaternion);
    waffe.position.add(_d);
    waffe.updateMatrixWorld(true);
  }
  return t;
}

/** D785: Wo jedes Teil hängt — direkt nach dem Anhängen gemerkt, bevor ein zweiter Durchlauf etwas abnimmt. */
export type Halter = [teil: THREE.Object3D, eltern: THREE.Object3D][];
export function merkeHalter(teile: (THREE.Object3D | undefined)[]): Halter {
  return teile.flatMap(o => (o?.parent ? [[o, o.parent] as [THREE.Object3D, THREE.Object3D]] : []));
}
/**
 * D785 (Muster G-137): Im Dev-Server legt React unter `<StrictMode>` die Waffen zweimal an, behält den ersten Satz
 * und hängt dann einmal ab und wieder ein. Das Aufräumen nahm die behaltenen Waffen ab, niemand hängte sie zurück:
 * Die Figur schlug mit leerer Hand, die Körperkopien des verworfenen Satzes blieben stehen. Hier wird wieder
 * eingehängt und jede fremde Körperkopie abgenommen.
 */
export function haengeWiederAn(halter: Halter, figur: THREE.Object3D): void {
  const eigene = new Set(halter.map(h => h[0]));
  const fremde: THREE.Object3D[] = [];
  figur.traverse(o => { if (o.name.startsWith('Koerper_') && !eigene.has(o)) fremde.push(o); });
  for (const o of fremde) o.removeFromParent();
  for (const [teil, eltern] of halter) eltern.add(teil);
}
