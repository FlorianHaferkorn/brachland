/** D1818 · Umfang, Breite und Tiefe von Ärmel und Hosenbein gegen die Ganzkörperstudie.
 * node --import tsx tools/mess/gliedmass.ts [brachgaengerin] [--modell <datei.glb>]
 * Gemessen wird das Modell in der Haltung der Studie, je Stelle ein Schnitt quer zum Glied. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as T from 'three';
import { stelleGangarme } from '../../src/figur/laufzeit.js';
export { stelleGangarme };
import { ladeHeld } from './standmasse.js';
import { ladeFigur, stoffrand, type Figur, type Paar } from './koerperbild.js';

export interface Stelle { name: string; von: string; bis: string; t?: number; hoehe?: number; breite?: number; tiefe?: number; umfang?: number }
interface Schulter {
  feinprobe: Record<number, [number,number,number,number,number]>;
  nachlicht: Record<number, [number,number,number]>;
  licht: [string,number,number,number,number,number,number,number][];
  falten: Record<string, number[][]>;
  stoff: Record<string, [number, number, number?, number?][]>;
  rumpf: [zeile: number, links: number, rechts: number, hintenLinks: number, hintenRechts: number][];
  stand: [zeile: number, vorn: number, hinten?: number][];
  mm: number; sohle: number; vorn: number; hinten: number; seite: number;
  kragen: { oben: number; links: Paar; rechts: Paar; offen: Paar };
  tuchVorn: { links: Paar; rechts: Paar; tiefLinks: Paar; tiefRechts: Paar; innenLinks: Paar; innenRechts: Paar };
  profil: { hinten: number; oben: Paar; kragen: Paar[]; spitze: Paar; arm: number; saumHinten: Paar; saumVorn: Paar };
  kapuze: { oben: number; links: Paar; rechts: Paar; spitze: Paar; naht: number; querschnitte: [zeile: number, links: number, rechts: number][] };
  tuchHinten: { links: Paar; rechts: Paar; mitte: number };
}
export const GLIEDER = (({ herkunft: _, ...rest }) => rest)(JSON.parse(readFileSync(new URL('./gliedmass.json', import.meta.url), 'utf8')) as { herkunft: string } & Record<string, unknown>) as Record<string, { id: string; stellen: Stelle[]; schulter?: Schulter }>;
/** Körpergrösse ohne Haar in mm, Bezug der 1,5 % wie in `koerperbild.ts`. */
export const GROESSE = 1742;
const ARM = 2, BEIN = 3, HAND = 5, v = () => new T.Vector3();

/** D1839 · Gepackte Figur wie im Spiel. Beide Standclips haben eine eigene Grundhaltung.
 * Den Mixer für die Aufnahme auf der Zeit der Probe halten, die Laufzeitfeder einschwingen lassen. */
export async function gangstand(datei: string, clip = 'Idle', frei = true, sekunden = 0, vorBindung?: (scene: T.Object3D) => void) {
  const { scene, clips } = await ladeHeld('w', false, datei, clip.startsWith('Auf_'), vorBindung);
  const mixer = new T.AnimationMixer(scene);
  mixer.clipAction(clips.find(c => c.name === clip)!).play(); mixer.setTime(sekunden);
  stelleGangarme(scene, clip, frei);
  return { scene, clips };
}

/** Die Breite jeder Studienzeile an den geschnittenen Dreieckskanten der sichtbaren Netze in mm. */
export function missStandbreiten(scene: T.Object3D, nurRumpf = false) {
  const s = GLIEDER.brachgaengerin.schulter!, p = v();
  let sohle = Infinity;
  const netze: T.SkinnedMesh[] = [];
  scene.traverse(o => {
    const m = o as T.SkinnedMesh;
    if (m.isSkinnedMesh && !m.name.startsWith('Schattenhuelle')) netze.push(m);
  });
  const haut = netze.map(m => {
    const g = m.geometry, n = g.attributes.position.count, P = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).toArray(P, 3 * i);
      sohle = Math.min(sohle, p.y);
    }
    return { name: m.name, P, I: g.index!.array, teil: new Uint8Array(n) };
  });
  const rand = haut.flatMap((n, k) => {
    // D1839. Feldjacke = Stück 0. Die Ärmel liegen auf den beiden
    // eigenen Schnittbahnen bei u = 1 und 3 m (feldbahnen).
    const { _stueck, uv } = netze[k]!.geometry.attributes;
    if (nurRumpf && !_stueck) return [];
    return [stoffrand(n, i => !nurRumpf || (_stueck!.getX(i) === 0 && uv!.getX(i) * .15 < .7),
      (x, y) => [s.sohle - (y - sohle) * 1000 / s.mm, x * 1000, 1])];
  });
  const ziel = nurRumpf ? s.rumpf.map(([y, l, r, a, b]) => [y, (r-l)*s.mm, (b-a)*s.mm] as const) : s.stand;
  return ziel.map(([zeile, vorn, hinten]) => {
    const ist = Math.max(...rand.map(r => r.unten.get(zeile) ?? -Infinity)) - Math.min(...rand.map(r => r.oben.get(zeile) ?? Infinity));
    return { zeile, vorn, hinten, ist };
  });
}

/** D1841 · Waagerechter Durchtritt in mm an den Ecken des Ärmels.
 * Die Querrichtung passt zum Seitenabnäher. Die Probe reicht bis an
 * die Passe und lässt die gemeinsame Ansatznaht am Schulterkopf aus.
 * Keine Messung des kürzesten Wegs durch den Stoff. */
export function missAermelkontakt(scene: T.Object3D) {
  let m: T.SkinnedMesh | undefined;
  scene.traverse(o => { if (o instanceof T.SkinnedMesh && o.geometry.attributes._stueck) m=o; });
  if (!m) throw Error('Schnittteile fehlen');
  const g = m.geometry, {uv,_stueck} = g.attributes, I = g.index!.array;
  const P = Array.from({length:uv.count},(_,i) => _stueck.getX(i) === 0 ?
    m!.getVertexPosition(i,v()).applyMatrix4(m!.matrixWorld) : null);
  const aermel: T.Vector3[] = [], flanke: T.Vector3[][] = [];
  P.forEach((p,i)=>{
    if (p && Math.abs(Math.abs(uv.getX(i)*.15-2)-1)<.3 && uv.getY(i)*.15>=.2) aermel.push(p);
  });
  for (let j=0;j<I.length;j+=3) {
    const q=[I[j],I[j+1],I[j+2]];
    if (q.every(i=>P[i] && uv.getX(i)*.15<.7 && uv.getY(i)*.15<1.334 && Math.abs(P[i]!.x)>.04))
      flanke.push(q.map(i=>P[i]!));
  }
  if (!aermel.length || !flanke.length) throw Error('Ärmel oder Seitenbahn fehlt');
  const tiefe = (seite:number) => {
    let mm=0;
    for (const [a,b,c] of flanke) {
      if ((a.x+b.x+c.x)*seite<0) continue;
      const u=b.y-a.y,w=b.z-a.z,f=c.y-a.y,h=c.z-a.z,det=u*h-f*w;
      if (Math.abs(det)<1e-10) continue;
      const von=Math.min(a.y,b.y,c.y), bis=Math.max(a.y,b.y,c.y);
      for (const {x,y,z} of aermel) {
        if (x*seite<.05 || y<von || y>bis) continue;
        const l=((y-a.y)*h-(z-a.z)*f)/det,r=((z-a.z)*u-(y-a.y)*w)/det;
        if(l<0 || r<0 || l+r>1) continue;
        mm=Math.max(mm,1000*seite*(a.x+(b.x-a.x)*l+(c.x-a.x)*r-x));
      }
    }
    return mm;
  };
  return {links:tiefe(-1),rechts:tiefe(1)};
}

/** Haltung der Studie: Arme 16 Grad abgespreizt, Beine 2,6 Grad. So stimmt die Breite über beide Arme von der Schulter bis zur Hand auf 1,4 % der Körpergrösse je Seite. */
export async function inStudienhaltung(id: string, datei?: string): Promise<Figur> {
  const f = await ladeFigur(id, false, false, undefined, datei); f.stelle({ arm: [.28, .28], ell: [.12, .12], bein: [.045, .045] }); return f;
}
/** Breite, Tiefe und Umfang (Maßband um die äussere Hülle) in mm. */
export function schnitt(f: Figur, netze: ReturnType<Figur['netze']>, s: Stelle, seite: 'r' | 'l'): { breite: number; tiefe: number; umfang: number } {
  const a = f.ort(s.von + '_' + seite), b = f.ort(s.bis + '_' + seite), arm = s.von !== 'thigh' && s.von !== 'calf', teile = arm ? [ARM, HAND] : [BEIN];
  const sohle = Math.min(...netze.map(n => { let y = 9; for (let i = 1; i < n.P.length; i += 3) y = Math.min(y, n.P[i]!); return y; }));
  // Am Bein liegt der Schnitt waagrecht wie eine Bildzeile der Studie, am Arm quer zum Knochen.
  const r = arm ? b.clone().sub(a).normalize() : new T.Vector3(0, -1, 0), c = a.clone().lerp(b, s.t ?? (a.y - sohle - s.hoehe!) / (a.y - b.y));
  const quer = v().crossVectors(new T.Vector3(0, 0, 1), r).normalize(), vor = v().crossVectors(r, quer).normalize(), pts: [number, number][] = [];
  for (const n of netze) for (let j = 0; j < n.I.length; j += 3) {
    const k = [n.I[j]!, n.I[j + 1]!, n.I[j + 2]!]; if (!k.every(i => teile.includes(n.teil[i]!) && Math.sign(n.P[3 * i]!) === Math.sign(a.x))) continue;
    const p = k.map(i => v().fromArray(n.P, 3 * i).sub(c)), d = p.map(x => x.dot(r));
    for (const [x, y] of [[0, 1], [1, 2], [2, 0]] as const) if (d[x]! * d[y]! < 0) { const m = p[x]!.clone().lerp(p[y]!, d[x]! / (d[x]! - d[y]!)); if (m.length() < .16) pts.push([1000 * m.dot(quer), 1000 * m.dot(vor)]); }
  }
  if (pts.length < 6) throw new Error('Kein Schnitt bei ' + s.name);
  const weite = (i: 0 | 1) => Math.max(...pts.map(p => p[i])) - Math.min(...pts.map(p => p[i]));
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const kreuz = (o: number[], p: number[], q: number[]) => (p[0]! - o[0]!) * (q[1]! - o[1]!) - (p[1]! - o[1]!) * (q[0]! - o[0]!);
  const halb = (l: [number, number][]) => { const h: [number, number][] = []; for (const p of l) { while (h.length > 1 && kreuz(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  const h = [...halb(pts), ...halb([...pts].reverse())];
  return { breite: weite(0), tiefe: weite(1), umfang: h.reduce((z, p, i) => z + Math.hypot(p[0] - h[(i + 1) % h.length]![0], p[1] - h[(i + 1) % h.length]![1]), 0) };
}
export interface Gliedfehler { name: string; seite: 'r' | 'l'; ist: ReturnType<typeof schnitt>; soll: Stelle; /** Grösster Versatz einer Kante, Anteil der Körpergrösse. */ kante: number; /** Abweichung des Umfangs, Anteil des Solls. */ umfang: number }
export function missGlieder(f: Figur, stellen: Stelle[]): Gliedfehler[] {
  const netze = f.netze();
  return stellen.flatMap(soll => (['r', 'l'] as const).map(seite => {
    const ist = schnitt(f, netze, soll, seite), kanten = (['breite', 'tiefe'] as const).flatMap(k => soll[k] === undefined ? [] : [Math.abs(ist[k] - soll[k]) / 2 / GROESSE]);
    return { name: soll.name, seite, ist, soll, kante: Math.max(0, ...kanten), umfang: soll.umfang ? ist.umfang / soll.umfang - 1 : 0 };
  }));
}

/** D1836 · Drei orthogonale Ansichten. Die Mittellage wird am Skelett festgelegt,
 * nicht am Umriss, dessen Versatz wir messen. Vorne und hinten trennt die
 * Schulterachse den Kragen vom Sack und den Brustsaum vom Rückensaum. */
export function missSchulter(f: Figur, s: Schulter) {
  const netze = f.netze(), n = netze.find(n => (f.scene.getObjectByName(n.name) as T.SkinnedMesh).geometry.attributes._lage);
  if (!n) throw Error('Kleidernetz fehlt');
  const { _lage, uv, uv1 } = (f.scene.getObjectByName(n.name) as T.SkinnedMesh).geometry.attributes;
  if (!uv1) return []; // Vor D1823 gab es diese Aufteilung der Leinenkarte noch nicht.
  const schulter = f.ort('upperarm_r').lerp(f.ort('upperarm_l'), .5), k = 1000 / s.mm;
  let sohle = Infinity;
  for (const netz of netze) for (let i = 1; i < netz.P.length; i += 3) sohle = Math.min(sohle, netz.P[i]);
  // Meter auf der Leinenkarte. D1825 hatte den vorderen Kragen noch auf Lage 6.
  const u = (i: number) => uv.getX(i) * .15, lage = (i: number) => Math.round(_lage.getX(i));
  const tuch = (i: number) => !lage(i) && u(i) > 5.4;
  const kapuze = (i: number) => lage(i) === 6 || !lage(i) && u(i) >= 3.99 && u(i) < 5.35;
  const naht = (i: number) => !lage(i) && u(i) >= 5.099 && u(i) <= 5.251;
  const rand = (teil: (i: number) => boolean, sicht: 'vorn' | 'hinten' | 'seite' | 'quer') =>
    stoffrand(n, teil, (x, y, z) => {
      const quer = (x - schulter.x) * k, tief = (z - schulter.z) * k, zeile = s.sohle - (y - sohle) * k;
      // Achsen tauschen, damit stoffrand die Dreieckskanten an jeder Bildzeile schneidet.
      if (sicht === 'quer') return [zeile, s.hinten + quer, tief];
      return sicht === 'seite' ? [s.seite - tief, zeile, teil === kapuze ? 1 : quer] : sicht === 'vorn' ? [s.vorn - quer, zeile, -tief] : [s.hinten + quer, zeile, tief];
    });
  const ergebnis: { name: string; ist: Paar; soll: Paar; mm: number; anteil: number }[] = [];
  const punkt = (name: string, ist: Paar, soll: Paar) => {
    const mm = s.mm * Math.hypot(ist[0] - soll[0], ist[1] - soll[1]);
    ergebnis.push({ name, ist, soll, mm, anteil: mm / GROESSE });
  };
  const zeile = (name: string, p: Paar, y: number) => punkt(name, p, [p[0], y]);
  const weite = (name: string, r: ReturnType<typeof rand>, ziel: { links: Paar; rechts: Paar }) => {
    punkt(name + ' links', r.links, ziel.links); punkt(name + ' rechts', r.rechts, ziel.rechts);
  };
  // Wo der Umschlag offen ist, zählt der nächstliegende Rand mit seinem
  // waagrechten Versatz. Fehlender Stoff an der Messspalte ist kein Treffer.
  const saum = (name: string, rand: Map<number, number>, soll: Paar) => {
    const x = [...rand.keys()].reduce((a, b) => Math.abs(a - soll[0]) < Math.abs(b - soll[0]) ? a : b);
    punkt(name, [x, rand.get(x)!], soll);
  };
  const kragen = rand(kapuze, 'vorn'), vorn = rand(tuch, 'vorn');
  zeile('Kragen oben', kragen.hoch, s.kragen.oben); weite('Kragen', kragen, s.kragen);
  saum('Halsausschnitt', kragen.oben, s.kragen.offen);
  weite('Tuch vorn', vorn, s.tuchVorn);
  for (const links of [true, false]) {
    const tief = vorn.ecken.filter(p => (p[0] < s.vorn) === links).reduce((a, b) => a[1] > b[1] ? a : b);
    punkt('Tuch tief ' + (links ? 'links' : 'rechts'), tief, links ? s.tuchVorn.tiefLinks : s.tuchVorn.tiefRechts);
    saum('Tuch innen ' + (links ? 'links' : 'rechts'), vorn.unten, links ? s.tuchVorn.innenLinks : s.tuchVorn.innenRechts);
  }
  const seite = rand(kapuze, 'seite'), arm = rand(tuch, 'seite');
  punkt('Profil hinten', seite.links, [s.profil.hinten, seite.links[1]]);
  punkt('Profil oben', seite.hoch, s.profil.oben); punkt('Profil Spitze', seite.tief, s.profil.spitze);
  for (const ziel of s.profil.kragen) saum('Profil Kragen ' + ziel[0], seite.oben, ziel);
  saum('Profil über Arm', arm.unten, [s.seite, s.profil.arm]);
  saum('Profil Tuch hinten', arm.unten, s.profil.saumHinten); saum('Profil Tuch vorn', arm.unten, s.profil.saumVorn);
  const sack = rand(kapuze, 'hinten'), hinten = rand(tuch, 'hinten');
  zeile('Kapuze oben', sack.hoch, s.kapuze.oben); weite('Kapuze', sack, s.kapuze);
  punkt('Kapuze Spitze', sack.tief, s.kapuze.spitze);
  const quer = rand(kapuze, 'quer');
  for (const [y, links, rechts] of s.kapuze.querschnitte) {
    const l = quer.oben.get(y), r = quer.unten.get(y);
    if (l === undefined || r === undefined) throw Error('Kapuze fehlt in Zeile ' + y);
    punkt('Kapuze Z. ' + y + ' links', [l, y], [links, y]);
    punkt('Kapuze Z. ' + y + ' rechts', [r, y], [rechts, y]);
  }
  weite('Tuch hinten', hinten, s.tuchHinten); saum('Tuch Mitte', hinten.unten, [s.hinten, s.tuchHinten.mitte]);
  // Von der Oberkante bis zur Spitze: größter seitlicher Versatz der Naht.
  if (n.teil.some((_, i) => naht(i))) {
    const r = rand(naht, 'hinten'), x = s.kapuze.naht;
    const p = r.ecken.reduce((a, b) => Math.abs(a[0] - x) > Math.abs(b[0] - x) ? a : b);
    punkt('Mittelnaht', p, [x, p[1]]);
    zeile('Naht oben', r.hoch, s.kapuze.oben); zeile('Naht unten', r.tief, s.kapuze.spitze[1]);
  }
  return ergebnis;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wer = process.argv[2] ?? 'brachgaengerin', m = process.argv.indexOf('--modell'), g = GLIEDER[wer]; if (!g) throw new Error('Unbekannte Figur ' + wer);
  const z = (n?: number) => n === undefined ? '   –' : n.toFixed(0).padStart(4);
  console.log('Stelle            Seite  Breite ist/soll  Tiefe ist/soll  Umfang ist/soll        Kante');
  const f = await inStudienhaltung(g.id, m > 0 ? process.argv[m + 1] : undefined);
  for (const e of missGlieder(f, g.stellen)) console.log(e.name.padEnd(18), e.seite, '    ', z(e.ist.breite), z(e.soll.breite), '     ', z(e.ist.tiefe), z(e.soll.tiefe), '     ', z(e.ist.umfang), z(e.soll.umfang), (e.soll.umfang ? (100 * e.umfang).toFixed(1) + ' %' : '').padStart(8), (100 * e.kante).toFixed(2).padStart(6) + ' %');
  const schulter = g.schulter && m > 0 ? missSchulter(f, g.schulter) : [];
  if (schulter.length) {
    console.log('Stelle               Bildpunkt ist/soll     Abstand    Anteil');
    for (const e of schulter) console.log(e.name.padEnd(19), e.ist.map(z).join(''), '/', e.soll.map(z).join(''), z(e.mm), 'mm', (100 * e.anteil).toFixed(2).padStart(6) + ' %');
  }
}
