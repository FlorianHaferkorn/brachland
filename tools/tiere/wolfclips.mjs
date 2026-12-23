/**
 * D845: Die Bewegungen des K7-Wolfs für „Der Eimer“, gerechnet aus Haltung und Pfotenführung. Reines Node.
 * Krank ist er eine Wachlinie: Alles ist gleich lang, gleich hoch, gleich weit. Geheilt trägt er Gewicht, federt und schwingt nach.
 * Jede Pfote bekommt ihren Ort in Metern; Schulter, Ellbogen, Knie und Sprunggelenk folgen daraus. Blick nach −Z, Boden bei 0.
 */
import { Object3D, Quaternion, Vector3 } from 'three';
import { glatt, klemme, misch } from './formnetz.mjs';

const T = Math.PI * 2, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), V = (...a) => new Vector3(...a), Q = () => new Quaternion();
const FUSS = { vl: ['.L', true], vr: ['.R', true], hl: ['.L', false], hr: ['.R', false] };
/** Weite je Umlauf in Metern und Dauer in Sekunden. `src/world/wolf-bewegung.ts` führt dieselben Weiten, `tests/tiergelenke.test.ts` prüft sie. */
export const GANG = { Walk: { weite: 1.04, dauer: .74 }, Spur: { weite: 1.04, dauer: .74 }, Wachgang: { weite: .9, dauer: .643 }, Trab: { weite: 1.6, dauer: .53 }, Rueckwaerts: { weite: -.3, dauer: .6 }, Hinken: { weite: .6, dauer: .857 }, Gallop: { weite: 2, dauer: .417 }, Jagd: { weite: 3.6, dauer: .327 } };

/** Stützstellen [Zeit, Wert] mit weichem Übergang. */
const spur = (...L) => t => { for (let i = 1; i < L.length; i++) if (t <= L[i][0]) return misch(L[i - 1][1], L[i][1], glatt(L[i - 1][0], L[i][0], t)); return L.at(-1)[1]; };

function puppe(d) {
  const wurzel = d.getRoot(), obj = new Map(), knoten = new Map();
  const baue = k => { const o = new Object3D(); o.name = k.getName(); o.position.fromArray(k.getTranslation()); o.quaternion.fromArray(k.getRotation()); o.scale.fromArray(k.getScale()); obj.set(o.name, o); knoten.set(o.name, k); for (const c of k.listChildren()) o.add(baue(c)); return o; };
  const boden = new Object3D(); for (const k of wurzel.listScenes()[0].listChildren()) boden.add(baue(k));
  const g = n => obj.get(n), ort = n => g(n).getWorldPosition(V()), lage = n => g(n).getWorldQuaternion(Q());
  const drehe = (n, achse, w) => { if (!w) return; const o = g(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromAxisAngle(achse, w)).multiply(e)); o.updateMatrixWorld(true); };
  const lege = (n, p) => { const o = g(n); o.position.copy(o.parent.worldToLocal(p.clone())); o.updateMatrixWorld(true); };
  const richte = (n, von, nach) => { const o = g(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromUnitVectors(von.clone().normalize(), nach.clone().normalize())).multiply(e)); o.updateMatrixWorld(true); };
  const stelleWelt = (n, p, q) => { const o = g(n); lege(n, p); o.quaternion.copy(o.parent.getWorldQuaternion(Q()).invert().multiply(q)); o.updateMatrixWorld(true); };
  /** Dreht einen Knoten samt Kindern um einen Punkt der Welt. */
  const drehUm = (n, punkt, achse, w) => { if (!w) return; const q = Q().setFromAxisAngle(achse, w), p = ort(n).sub(punkt).applyQuaternion(q).add(punkt); stelleWelt(n, p, q.multiply(lage(n))); };
  return { obj, knoten, boden, g, ort, lage, drehe, lege, richte, stelleWelt, drehUm };
}

/** Grundhaltung: erstes Bild eines Clips (oder die Bindelage), dazu alle Längen und Richtungen, die die Beinführung braucht. */
function grund(P, d, clip) {
  for (const [n, k] of P.knoten) { const o = P.g(n); o.position.fromArray(k.getTranslation()); o.quaternion.fromArray(k.getRotation()); }
  if (clip) for (const c of d.getRoot().listAnimations().find(a => a.getName() === clip).listChannels()) { const o = P.g(c.getTargetNode().getName()), v = c.getSampler().getOutput().getElement(0, []); if (c.getTargetPath() === 'rotation') o.quaternion.fromArray(v); else if (c.getTargetPath() === 'translation') o.position.fromArray(v); }
  P.boden.updateMatrixWorld(true);
  const ruhe = new Map([...P.obj].map(([n, o]) => [n, [o.position.clone(), o.quaternion.clone()]])), G = { ruhe, bein: {} };
  for (const [f, [s, vorn]] of Object.entries(FUSS)) {
    const [a, b, e] = vorn ? ['FrontUpperLeg', 'FrontLowerLeg', null] : ['BackLeg', 'BackUpperLeg', 'BackLowerLeg'], ik = (vorn ? 'IKFrontLeg' : 'IKBackLeg') + s, zeh = (vorn ? 'FF' : 'FFB') + s, A = P.ort(a + s), B = P.ort(b + s), fuss = P.ort(ik), E = vorn ? fuss : P.ort(e + s);
    const w = E.clone().sub(A).normalize(), k = B.clone().sub(A);
    G.bein[f] = { s, vorn, a: a + s, b: b + s, e: e && e + s, ik, zeh: P.ort(zeh), fuss, fussLage: P.lage(ik), l1: A.distanceTo(B), l2: B.distanceTo(E), pol: k.sub(w.clone().multiplyScalar(k.dot(w))).normalize(), sprung: E.clone().sub(fuss), achse2: E.clone().sub(B).applyQuaternion(P.lage(b + s).invert()), achse3: e && fuss.clone().sub(E).applyQuaternion(P.lage(e + s).invert()) };
  }
  return G;
}

export const RUTE_RADIUS = [.094, .102, .112, .104, .088, .070, .054];   // Umfang der Rute an Tail2 bis Tail8, Fell zusammengedrückt
const KETTE = { hals: ['Neck1', 'Neck2', 'Neck3'], rute: ['Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6'] };
/**
 * Stellt eine Haltung. Alles ist Abweichung von der Grundhaltung, Winkel im Bogenmass, Wege in Metern:
 * `rumpf` {x,y,z,nick,gier,roll} um die Hüfte, `brust` {nick,gier,roll}, `hals` [drei Nicken], `halsgier`, `kopf` {nick,gier,roll}, `ohr`,
 * `rute` {nick,gier,liegt} (nick > 0 senkt sie und klemmt sie ein, `liegt` 0…1 legt sie auf den Boden), `schulter` {l,r: [y,z]}, je Pfote {x,y,z,kipp} und hinten `ferse` (> 0 legt das Sprunggelenk zum Boden).
 */
function stelle(P, G, h, mess) {
  for (const [n, o] of P.obj) { o.position.copy(G.ruhe.get(n)[0]); o.quaternion.copy(G.ruhe.get(n)[1]); } P.boden.updateMatrixWorld(true);
  const r = h.rumpf ?? {}, b = h.brust ?? {}, k = h.kopf ?? {}, ru = h.rute ?? {};
  const huefte = P.ort('Back'); P.drehUm('Body', huefte, X, r.nick ?? 0); P.drehUm('Body', huefte, Y, r.gier ?? 0); P.drehUm('Body', huefte, Z, r.roll ?? 0); P.lege('Body', P.ort('Body').add(V(r.x ?? 0, r.y ?? 0, r.z ?? 0)));
  P.drehe('Back', Z, h.becken?.roll ?? 0); P.drehe('Back', Y, h.becken?.gier ?? 0);
  for (const [n, t] of [['Torso', .5], ['Torso2', .5]]) { P.drehe(n, X, (b.nick ?? 0) * t); P.drehe(n, Y, (b.gier ?? 0) * t); P.drehe(n, Z, (b.roll ?? 0) * t); }
  for (const [s, v] of [['.L', h.schulter?.l], ['.R', h.schulter?.r]]) if (v) P.lege('FrontShoulder' + s, P.ort('FrontShoulder' + s).add(V(0, ...v)));
  KETTE.hals.forEach((n, i) => P.drehe(n, X, h.hals?.[i] ?? 0)); KETTE.hals.forEach((n, i) => { P.drehe(n, Y, (h.halsgier ?? 0) * [.3, .35, .35][i]); P.drehe(n, Z, (h.halsroll ?? 0) / 3); });
  // Die Ohren hängen am Hals, nicht am Kopf: Sie drehen um denselben Punkt mit.
  { const p = P.ort('Head'); for (const n of ['Head', 'Ear1.L', 'Ear1.R']) { P.drehUm(n, p, X, k.nick ?? 0); P.drehUm(n, p, Y, k.gier ?? 0); P.drehUm(n, p, Z, k.roll ?? 0); } }
  const o = h.ohr ?? 0, [ol, or] = Array.isArray(o) ? o : [o, o]; for (const [n, w, s] of [['Ear1.L', ol, 1], ['Ear1.R', or, -1]]) { const q = P.lage('Head').multiply(G.kopfLage ??= P.lage('Head').invert()); P.drehe(n, X.clone().applyQuaternion(q), w); P.drehe(n, Z.clone().applyQuaternion(q), s * w * .35); }
  KETTE.rute.forEach((n, i) => { P.drehe(n, X, (ru.nick ?? 0) * [.42, .26, .14, .08, .05, .05][i]); P.drehe(n, Y, (ru.gier ?? 0) * .3 * Math.cos((ru.phase ?? 0) - i * .55)); });
  // Der Boden hält jedes Glied der Rute auf der Höhe seines Umfangs. Darüber hängt sie, wie `nick` sie stellt; bei `liegt` = 1 ruht sie ganz auf.
  if (ru.liegt !== undefined) for (let i = 0; i < 5; i++) {
    const A = P.ort(KETTE.rute[i]), w = P.ort(KETTE.rute[i + 1]).sub(A), l = w.length(), ruht = RUTE_RADIUS[i] - A.y, y = klemme(misch(Math.max(w.y, ruht), ruht, ru.liegt), -l * .95, l * .95);
    const k = Math.sqrt(l * l - y * y) / (Math.hypot(w.x, w.z) || 1e-6); P.richte(KETTE.rute[i], w, V(w.x * k, y, w.z * k));
  }
  for (const [f, B] of Object.entries(G.bein)) {
    const v = h[f] ?? {}, kipp = Q().setFromAxisAngle(X, v.kipp ?? 0), versatz = V(v.x ?? 0, v.y ?? 0, v.z ?? 0), fuss = B.fuss.clone().sub(B.zeh).applyQuaternion(kipp).add(B.zeh).add(versatz);   // der Fuss dreht um die Zehen
    P.stelleWelt(B.ik, fuss, kipp.clone().multiply(B.fussLage));
    const Ziel = B.vorn ? fuss : B.sprung.clone().applyAxisAngle(X, (v.kipp ?? 0) * .55 + .5 * (v.z ?? 0) + (v.ferse ?? 0)).add(fuss);
    const A = P.ort(B.a), weg = Ziel.clone().sub(A), l = klemme(weg.length(), Math.abs(B.l1 - B.l2) + .002, B.l1 + B.l2 - .0015); mess[f] = Math.max(mess[f] ?? 0, Math.abs(weg.length() - l));   // zu weit gestreckt oder zu eng gefaltet
    weg.normalize();
    const p = B.pol.clone().addScaledVector(weg, -B.pol.dot(weg)).normalize(), a = (B.l1 ** 2 - B.l2 ** 2 + l * l) / (2 * l), K = A.clone().addScaledVector(weg, a).addScaledVector(p, Math.sqrt(Math.max(0, B.l1 ** 2 - a * a)));
    P.richte(B.a, P.ort(B.b).sub(A), K.sub(A)); const O = P.ort(B.b); P.richte(B.b, B.achse2.clone().applyQuaternion(P.lage(B.b)), Ziel.clone().sub(O));
    if (B.e) P.richte(B.e, B.achse3.clone().applyQuaternion(P.lage(B.e)), fuss.clone().sub(P.ort(B.e)));
  }
}

/** Pfote im Umlauf: am Boden gleitet sie mit dem Untergrund, in der Luft holt sie aus und zieht vor dem Aufsetzen schon zurück. */
function pfote(p, start, weite, stand, hub, { rolle = .5, vor = 0, steif = 0, zug = 1 } = {}) {
  let q = p - start; q -= Math.floor(q); const halb = weite * stand / 2, sg = Math.sign(weite);
  if (q < stand) { const u = q / stand; return { z: vor + misch(-halb, halb, u), y: 0, kipp: sg > 0 ? -rolle * glatt(.72, 1, u) : 0, u: u * .5 }; }
  const u = (q - stand) / (1 - stand), m = weite * (1 - stand) * zug, u2 = u * u, u3 = u2 * u, z = halb * (2 * u3 - 3 * u2 + 1) - halb * (3 * u2 - 2 * u3) + m * (u3 - 2 * u2 + u) + m * (u3 - u2);
  const hoch = steif ? glatt(0, .3, u) * glatt(1, .72, u) : Math.sin(Math.PI * u ** .85) ** 1.15;
  return { z: vor + z, y: hub * hoch, kipp: sg > 0 ? -rolle * glatt(.5, 0, u) - rolle * 1.2 * Math.sin(Math.PI * u) * (1 - steif * .6) + .10 * glatt(.7, .95, u) * glatt(1, .93, u) : -.12 * Math.sin(Math.PI * u), u: .5 + u * .5 };
}
/** Schulterblatt: Es schwingt mit der Pfote und trägt fast die Hälfte der Weite. */
const blatt = (f, anteil, tief) => [-tief * Math.abs(f.z) / .3 + f.y * .25, f.z * anteil];

const HALTUNG = {
  /** Wachlinie: Kopf auf Höhe des Widerrists, starr. */
  wache: { hals: [-.42, -.34, -.16], kopf: { nick: .58 }, rute: { nick: .05 } },
  /** Scheu: Gewicht hinten, Kopf eingezogen, Ohren und Rute tief, die Augen bleiben oben. */
  scheu: { rumpf: { y: -.055, z: .060, nick: -.035 }, hals: [-.30, -.44, -.10], kopf: { nick: .50 }, ohr: -.75, rute: { nick: .42 } },
};
const SPUR = { rumpf: { y: -.055, z: -.03, nick: -.14 }, brust: { nick: -.07 }, hals: [-.80, -.10, .06], kopf: { nick: .14 }, ohr: .12, rute: { nick: .16 } };
const plus = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = o[k] === undefined ? v : typeof v === 'number' ? o[k] + v : Array.isArray(v) ? v.map((x, i) => x + (o[k][i] ?? 0)) : plus(o[k], v); return o; };
const mal = (a, t) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'number' ? v * t : Array.isArray(v) ? v.map(x => x * t) : mal(v, t)]));

/** D953, Zusatz `video`: Kopf und Rumpf schwingen, wie ein Schutzhund im gestreckten Galopp gemessen ist (`tools/_INDEX.md`, wolfvideo.mjs). */
function gang(name, video = false) {
  const { weite } = GANG[name];
  // Schritt in Viererfolge: hinten links, vorn links, hinten rechts, vorn rechts. Trab und Rückwärts in Diagonalen.
  if (name === 'Walk' || name === 'Spur') return p => {
    const o = { rolle: .55 }, hl = pfote(p, 0, weite, .62, .075, o), vl = pfote(p, .25, weite, .62, .085, { ...o, vor: .035 }), hr = pfote(p, .5, weite, .62, .075, o), vr = pfote(p, .75, weite, .62, .085, { ...o, vor: .035 }), s = Math.sin(T * p), z2 = Math.cos(2 * T * (p - .06));
    const h = { rumpf: { x: .014 * Math.sin(T * (p - .06)), y: -.040 + .011 * z2, nick: .010 * Math.cos(2 * T * (p - .19)) }, becken: { roll: .045 * Math.sin(T * (p - .05)), gier: -.06 * Math.cos(T * (p + .02)) }, brust: { gier: .09 * Math.cos(T * (p - .27)), roll: -.035 * Math.sin(T * (p - .28)) },
      schulter: { l: blatt(vl, .34, .012), r: blatt(vr, .34, .012) }, hals: [-.24 + .034 * Math.cos(2 * T * (p - .16)), -.10, -.04 + .02 * z2], halsgier: -.05 * Math.cos(T * (p - .30)), kopf: { nick: .24 - .036 * Math.cos(2 * T * (p - .20)), roll: .02 * s }, ohr: .05 * Math.cos(2 * T * (p - .3)), rute: { nick: .06 + .03 * z2, gier: .42, phase: T * (p + .1) }, hl, vl, hr, vr };
    // Spur: derselbe Schritt mit gesenkter Brust, die Nase dicht am Boden. Gleiche Fussfolge, damit beide sich mischen lassen.
    return name === 'Spur' ? plus(h, SPUR) : h;
  };
  if (name === 'Wachgang') return p => {
    const o = { rolle: .42, steif: 1 }, hl = pfote(p, 0, weite, .64, .060, o), vl = pfote(p, .25, weite, .64, .060, { ...o, vor: .025 }), hr = pfote(p, .5, weite, .64, .060, o), vr = pfote(p, .75, weite, .64, .060, { ...o, vor: .025 });
    // Rumpf und Kopf bleiben auf einer Linie, nur die Läufe arbeiten: Daran erkennt man die Maschine im Tier.
    return plus(HALTUNG.wache, { rumpf: { y: -.036, nick: -.012 }, schulter: { l: blatt(vl, .32, .010), r: blatt(vr, .32, .010) }, hl, vl, hr, vr });
  };
  // Hinken, vorn links (dort sitzt der Befall): Der Lauf tritt kurz und nur mit den Zehen auf, der rechte springt sofort ein.
  // Trägt der gesunde, fällt der Kopf; tritt der kranke auf, reisst er ihn hoch und nimmt so Gewicht vom Bein.
  if (name === 'Hinken') return p => {
    const hl = pfote(p, 0, weite, .70, .045, { rolle: .4 }), hr = pfote(p, .5, weite, .70, .045, { rolle: .4 }), vr = pfote(p, .77, weite, .74, .055, { rolle: .5, vor: .03 }), vl = pfote(p, .47, weite, .32, .115, { rolle: .5, vor: -.03 });
    const auf = Math.cos(T * (p - .63)), hoch = klemme(.5 + .5 * auf) ** 1.4, faellt = klemme(.5 - .5 * auf) ** 1.4;   // Mitte des kranken Auftritts bei .63
    return { rumpf: { x: .022 * faellt - .008, y: -.050 - .030 * faellt, nick: -.035 * faellt + .020 * hoch, roll: -.050 * faellt + .015 }, becken: { roll: .03 * Math.sin(T * (p - .05)) }, brust: { nick: -.05 * faellt + .03 * hoch, roll: -.045 * faellt },
      schulter: { l: blatt(vl, .30, .004), r: blatt(vr, .32, .020) }, hals: [-.52 * faellt - .30 * hoch, -.38 * faellt - .26 * hoch, -.10], kopf: { nick: .54 * faellt + .44 * hoch, roll: .05 * faellt }, ohr: [-.65, -.45], rute: { nick: 1.1 + .03 * auf },
      hl, hr, vr, vl: { ...vl, y: vl.y + .014, kipp: vl.kipp - .34 } };
  };
  // Galopp in zwei Weiten mit derselben Fussfolge, damit sie sich mischen: hinten links, hinten rechts, vorn links, vorn rechts.
  // Nach dem Abstoss hinten fliegt er gestreckt, nach dem Abheben vorn gesammelt; der Rücken streckt und krümmt sich im selben Takt.
  if (name === 'Gallop' || name === 'Jagd') return p => {
    const j = name === 'Jagd' ? 1 : 0, S = misch(.29, .19, j), o = { rolle: misch(.75, .95, j), zug: misch(.55, .34, j) }, f = (mitte, hub, vor) => pfote(p, mitte - S / 2, weite, S, hub, { ...o, vor });
    const hl = f(.62, misch(.15, .20, j), -.07), hr = f(.75, misch(.15, .20, j), -.05), vl = f(1.12, misch(.18, .24, j), .05), vr = f(1.33, misch(.18, .24, j), .03);
    const krumm = -Math.cos(T * (p - .97)), hoch = Math.cos(T * (p - .95)), rn = misch(.035, .065, j) * krumm + misch(.01, -.01, j), bn = -misch(.075, .150, j) * krumm, H = [misch(-.34, -.50, j), misch(-.16, -.12, j), -.04], hk = H[0] + H[1] + H[2];
    // Rumpf vorn am tiefsten, wenn die Vorderläufe tragen (.22); der Kopf fällt schon beim Abstoss hinten (.02) und steigt, wenn die Läufe sich sammeln.
    if (video) {
      const r = -misch(.055, .080, j) * Math.cos(T * (p - .22)), k = -misch(.17, .24, j) * Math.cos(T * (p - .02));
      return { rumpf: { y: misch(-.045, -.070, j) + misch(.022, .034, j) * hoch, nick: rn + r - bn * .5 }, becken: { roll: .035 * Math.sin(T * (p - .68)), gier: .03 * Math.sin(T * (p - .68)) }, brust: { nick: bn, roll: -.03 * Math.sin(T * (p - .22)) },
        schulter: { l: blatt(vl, .22, .010), r: blatt(vr, .22, .010) }, hals: [H[0] + k * .75, H[1] + k * .35, H[2]], kopf: { nick: -hk - k * .25 - misch(.10, .04, j) }, ohr: misch(-.25, -.60, j) - .15 * Math.cos(T * (p - .30)), rute: { nick: misch(-.30, -.52, j) - .22 * Math.cos(T * (p - .45)), gier: .10, phase: T * p }, hl, hr, vl, vr };
    }
    return { rumpf: { y: misch(-.045, -.070, j) + misch(.018, .024, j) * hoch, nick: rn }, becken: { roll: .035 * Math.sin(T * (p - .68)), gier: .03 * Math.sin(T * (p - .68)) }, brust: { nick: bn, roll: -.03 * Math.sin(T * (p - .22)) },
      schulter: { l: blatt(vl, .22, .010), r: blatt(vr, .22, .010) }, hals: [H[0] - (rn + bn) * .7, H[1], H[2]], kopf: { nick: -hk - (rn + bn) * .3 - misch(.10, .04, j) }, ohr: misch(-.25, -.60, j), rute: { nick: misch(-.30, -.52, j) - .10 * krumm, gier: .10, phase: T * p }, hl, hr, vl, vr };
  };
  if (name === 'Trab') return p => {
    const o = { rolle: .75 }, hl = pfote(p, 0, weite, .42, .115, o), vr = pfote(p, .01, weite, .42, .125, { ...o, vor: .035 }), hr = pfote(p, .5, weite, .42, .115, o), vl = pfote(p, .51, weite, .42, .125, { ...o, vor: .035 }), f = Math.cos(2 * T * (p - .21));
    return { rumpf: { y: -.036 - .020 * f, nick: .012 * Math.sin(2 * T * (p - .1)) }, becken: { roll: .03 * Math.sin(T * (p - .2)), gier: -.05 * Math.cos(T * p) }, brust: { gier: .05 * Math.cos(T * p) },
      schulter: { l: blatt(vl, .40, .014), r: blatt(vr, .40, .014) }, hals: [-.30 + .03 * f, -.16, -.06], kopf: { nick: .34 - .03 * f }, ohr: -.12 + .05 * f, rute: { nick: -.42 - .06 * f, gier: .16, phase: T * p }, hl, vl, hr, vr };
  };
  return p => {
    const o = { rolle: 0 }, hl = pfote(p, .10, weite, .66, .040, o), vr = pfote(p, .16, weite, .66, .034, o), hr = pfote(p, .60, weite, .66, .040, o), vl = pfote(p, .66, weite, .66, .034, o), f = Math.cos(2 * T * (p - .3));
    return plus(HALTUNG.scheu, { rumpf: { x: .008 * Math.sin(T * (p - .1)), y: .006 * f }, becken: { roll: .03 * Math.sin(T * (p - .05)) }, schulter: { l: blatt(vl, .3, .004), r: blatt(vr, .3, .004) }, hl, vl, hr, vr });
  };
}

/** Einmalige Bewegungen und Stände: [Dauer, Bilder je Sekunde, Grundhaltung, Haltung zur Zeit t]. */
const TAT = {
  // Der Stand zwischen den Schritten vor der Magd. Er atmet flach und rührt sich sonst nicht; nur ein Ohr geht einmal nach vorn.
  Scheu: [3.2, 7.5, null, t => plus(HALTUNG.scheu, { rumpf: { y: .003 * Math.sin(T * t / .8) }, brust: { nick: .006 * Math.sin(T * t / .8) }, ohr: [.35 * glatt(1.5, 1.7, t) * glatt(2.2, 1.9, t), 0], kopf: { nick: .008 * Math.sin(T * t / 1.6) } })],
  // Ansage 0,5 s: In 0,22 s sinkt er zurück und hält still. Dann der Biss, 0,1 s, und das Gewicht kommt nach.
  Biss: [1.3, 30, 'Lauern', t => {
    const a = glatt(0, .22, t) * glatt(.60, .50, t), zu = .25 * glatt(.22, .50, t) * a, v = glatt(.50, .60, t) * glatt(1.12, .66, t), k = glatt(.5, .57, t) * glatt(.78, .62, t);
    return { rumpf: { y: -.070 * (a + zu) + .020 * v, z: .115 * (a + zu) - .195 * v, nick: -.10 * a + .06 * v }, brust: { nick: -.10 * a + .10 * v }, hals: [.34 * a - .30 * v, -.42 * a + .10 * v, -.20 * a + .16 * v], kopf: { nick: .32 * a - .10 * v - .24 * k }, ohr: -.85 * Math.max(a, v), rute: { nick: .25 * a + .55 * v },
      vl: { y: .055 * Math.sin(Math.PI * klemme((t - .50) / .13)), z: -.135 * glatt(.50, .61, t) * glatt(1.2, .8, t), kipp: -.5 * Math.sin(Math.PI * klemme((t - .5) / .13)) }, vr: { y: .070 * Math.sin(Math.PI * klemme((t - .49) / .13)), z: -.095 * glatt(.49, .6, t) * glatt(1.2, .8, t), kipp: -.6 * Math.sin(Math.PI * klemme((t - .49) / .13)) },
      hl: { kipp: -.42 * v }, hr: { kipp: -.30 * v } };
  }],
  // Haken: Er steht mitten im Schritt still. Fünfmal setzt er im selben Takt zum selben Schritt an und kommt nicht weiter.
  Haken: [2.5, 30, 'Lauern', t => {
    const ein = glatt(0, .10, t), aus = glatt(2.5, 2.1, t), a = ein * aus, takt = .42, n = Math.floor((t - .10) / takt), s = t - .10 - n * takt, ruck = t > .1 && n < 5 ? Math.exp(-s * 13) * Math.cos(s * 58) * (1 - n * .12) : 0;
    return { rumpf: { y: -.020 * a, z: .03 * a, nick: .03 * a, roll: .055 * a }, brust: { nick: .05 * a, roll: .05 * a + .012 * ruck }, hals: [.16 * a, .10 * a, -.10 * a + .03 * ruck], halsgier: .42 * a, kopf: { nick: -.12 * a + .05 * ruck, roll: .50 * a + .05 * ruck }, ohr: [-.7 * a, .25 * a], rute: { nick: .5 * a },
      vr: { y: .125 * a - .028 * ruck * a, z: .06 * a - .022 * ruck * a, kipp: -1.05 * a + .12 * ruck } };
  }],
  // Aufbäumen 0,5 s: Hinten sinkt er ein, dann heben beide Vorderläufe vom Boden. Danach fällt sein ganzes Gewicht nach vorn.
  Aufbaeumen: [1.2, 30, 'Lauern', t => {
    const a = glatt(.06, .42, t) * glatt(.60, .51, t), d = glatt(0, .14, t) * glatt(.34, .16, t), v = glatt(.51, .60, t) * glatt(1.15, .72, t), l = glatt(.10, .40, t) * glatt(.60, .52, t);
    return { rumpf: { y: -.05 * d - .075 * a - .06 * v, z: .05 * d + .11 * a - .15 * v, nick: .52 * a - .05 * v }, brust: { nick: .20 * a - .08 * v }, hals: [.30 * a - .22 * v, .22 * a, .10 * a], halsgier: .12 * a, kopf: { nick: -.42 * a - .16 * v }, ohr: -.9 * Math.max(a, v), rute: { nick: -.45 * a + .3 * v },
      vl: { y: .37 * l, z: -.06 * l - .05 * v, kipp: -1.15 * l }, vr: { y: .47 * l, z: .10 * l - .05 * v, kipp: -1.35 * l }, hl: { kipp: -.10 * a - .2 * v }, hr: { kipp: -.10 * a - .2 * v } };
  }],
  // Zusammenbruch: Der kranke Vorderlauf links knickt weg, der rechte rutscht nach vorn, die Brust schlägt auf (0,28 s).
  // Ein erster Versuch aufzustehen misslingt (0,74 s), der zweite gelingt über den rechten Lauf. Ab 1,25 s steht er.
  Zusammenbruch: [1.4, 20, 'Lauern', t => {
    const l = spur([0, 0], [.04, 0], [.24, 1], [.50, 1], [.72, .66], [.84, .92], [1.25, .10], [1.4, 0])(t), re = spur([0, 0], [.10, 0], [.30, 1], [.48, 1], [.70, .48], [.84, .84], [1.12, .06], [1.4, 0])(t), a = .5 * (l + re), stoss = t > .28 ? Math.exp(-(t - .28) * 9) * Math.sin((t - .28) * 30) : 0, muehe = glatt(.50, .66, t) * glatt(.86, .76, t) + glatt(.86, 1.0, t) * glatt(1.4, 1.2, t);
    return { rumpf: { y: -.075 * a, z: -.05 * a, nick: -.30 * a + .02 * stoss, roll: .16 * (l - .55 * re) + .05 * a }, brust: { nick: -.10 * a + .05 * stoss, roll: .10 * (l - re) + .04 * a }, hals: [.26 * a - .34 * muehe, .16 * a - .10 * muehe, .08 * a], halsgier: -.12 * a, kopf: { nick: -.06 * a + .30 * muehe - .06 * stoss, roll: .20 * l }, ohr: -.8 * Math.max(a, muehe), rute: { nick: -.50 * a },
      vl: { y: .055 * Math.sin(2.1 * l) + .012 * l, z: .06 * l, kipp: -2.1 * l }, vr: { x: .02 * re, z: -.13 * re, y: .030 * Math.sin(Math.PI * klemme((t - .86) / .16)) }, hl: { kipp: -.12 * a }, hr: { kipp: -.20 * a } };
  }],
  // Schütteln: Die Welle läuft vom Kopf zur Rute, rund 4,5 Schläge je Sekunde, wie bei einem Hund seiner Masse.
  Schuetteln: [1.6, 30, null, t => {
    const w = (von, bis, ph) => glatt(von, von + .16, t) * glatt(bis, bis - .30, t) * Math.sin(T * 4.5 * t - ph), k = w(.06, 1.15, 0), b = w(.18, 1.32, .9), h = w(.32, 1.46, 1.9), e = glatt(0, .15, t) * glatt(1.6, 1.3, t);
    return { rumpf: { y: -.035 * e }, becken: { roll: .16 * h }, brust: { roll: .30 * b - .16 * h, nick: -.05 * e }, hals: [-.34 * e, -.16 * e, -.05 * e], halsroll: .34 * k, kopf: { nick: .22 * e, roll: .46 * k }, ohr: [-.35 * e - .5 * k, -.35 * e + .5 * k], rute: { nick: .22 * e, gier: 1.1 * Math.abs(w(.45, 1.6, 0)), phase: T * 4.5 * t } };
  }],
  // Hinsetzen (bis 1,4 s): Er setzt hinten links und rechts nacheinander unter, senkt die Kruppe und stützt sich auf gerade Vorderläufe.
  // Ab 1,4 s sitzt er, das Sprunggelenk am Boden, und atmet; von dort läuft der Clip im Kreis.
  Sitzen: [3.4, 12, null, t => {
    const s = glatt(.12, 1.25, t), l = glatt(.10, .46, t), re = glatt(.42, .80, t), f = glatt(.30, 1.05, t), nach = t < 1.4 ? .010 * Math.sin(Math.PI * klemme((t - 1.05) / .35)) : 0, atem = t > 1.4 ? Math.sin(T * (t - 1.4) / 2) : 0;
    // Der Weg der Pfote endet, bevor sie aufsetzt: Sonst hält sie der Pfotenhalt (D845) kurz vor ihrem Platz fest.
    const hinten = (w, n) => { const weg = glatt(.08, .88, w); return { x: .035 * n * weg, y: .050 * Math.sin(Math.PI * w), z: -.55 * weg, kipp: .55 * f - .5 * Math.sin(Math.PI * w), ferse: 1.25 * f + .275 * weg }; };
    return { rumpf: { y: -.670 * s - nach, z: -.14 * s + .05 * Math.sin(Math.PI * s), nick: .918 * s }, brust: { nick: .10 * s + .006 * atem }, hals: [-.10 * s, -.04 * s, 0], kopf: { nick: -.84 * s - .004 * atem }, ohr: .12 * s,
      rute: { nick: -2.5 * s, gier: .30 * s, liegt: glatt(.70, 1.25, t) }, hl: hinten(l, -1), hr: hinten(re, 1) };
  }],
  // Am Wasser: Er steht, senkt die Brust, trinkt drei Züge lang, hebt den Kopf und horcht. Die Schnauze taucht 4 cm unter seine Standhöhe.
  AmWasser: [12, 11, null, t => {
    const tief = spur([0, 0], [1.6, 0], [2.9, 1], [7.4, 1], [8.5, 0], [12, 0])(t), schau = spur([0, .4], [1.2, .55], [2.2, .2], [8.2, 0], [9.6, 0], [10.6, .3], [12, .4])(t), horch = spur([0, 0], [8.6, 0], [9.2, 1], [10.3, 1], [11.2, 0], [12, 0])(t), leck = tief > .98 && !(t > 5 && t < 5.5) ? Math.sin(T * 3.1 * t) : 0, atem = Math.sin(T * t / 3);
    return { rumpf: { y: -.085 * tief + .003 * atem, z: -.140 * tief, nick: -.24 * tief, x: .012 * Math.sin(T * t / 12) }, brust: { nick: -.16 * tief + .006 * atem }, hals: [-.90 * tief - .30 * schau, -.02 * tief - .22 * schau, .10 * tief - .06 * schau + .035 * leck], halsgier: .75 * horch, kopf: { nick: .20 * tief + .10 * schau + .05 * leck, gier: .22 * horch, roll: -.05 * horch }, ohr: [.16 * horch - .2 * tief, .10 * horch - .15 * tief], rute: { nick: .05 * atem + .38 * tief, gier: .22, phase: T * t / 6 },
      vl: { x: -.03 * tief, z: .02 * tief }, vr: { x: .03 * tief, z: .06 * tief } };
  }],
};

/** D953: Biss mit Absprung nach dem Schutzhund. Ansage und Trefferzeit bleiben: Er sammelt sich bis 0,5 s, dann hebt der Rumpf in 0,17 s um 27 Grad,
 * beide Vorderläufe verlassen angezogen den Boden, die Hinterläufe strecken sich durch. Ab 0,75 s fällt er auf die Vorderläufe zurück. */
const TAT_VIDEO = {
  Biss: [1.3, 30, 'Lauern', t => {
    const a = glatt(0, .24, t) * glatt(.58, .49, t), zu = .35 * glatt(.24, .48, t) * a, v = glatt(.49, .64, t) * glatt(1.02, .74, t), fall = glatt(.78, .92, t) * glatt(1.25, .96, t), k = glatt(.5, .57, t) * glatt(.80, .64, t), l = glatt(.48, .60, t) * glatt(.94, .76, t);
    return { rumpf: { y: -.085 * (a + zu) + .015 * v - .055 * fall, z: .125 * (a + zu) - .20 * v - .06 * fall, nick: -.09 * a + .40 * v - .07 * fall }, brust: { nick: -.13 * a + .10 * v - .05 * fall }, hals: [.36 * a + .16 * v - .22 * fall, -.44 * a + .16 * v, -.20 * a + .10 * v], kopf: { nick: .30 * a - .16 * v - .24 * k + .12 * fall }, ohr: -.85 * Math.max(a, v), rute: { nick: .25 * a - .35 * v + .20 * fall },
      vl: { y: .52 * l, z: -.16 * glatt(.50, .62, t) * glatt(1.2, .85, t), kipp: -1.15 * l }, vr: { y: .58 * l, z: -.10 * glatt(.49, .6, t) * glatt(1.2, .85, t), kipp: -1.25 * l }, hl: { kipp: -.85 * v }, hr: { kipp: -.75 * v } };
  }],
};

/** Baut alle Clips in das Dokument; gleichnamige alte werden ersetzt. Mit `video` nur die Fassungen nach Aufnahmen (D953). */
export function wolfclips(d, skin, video = false) {
  const P = puppe(d), puffer = d.getRoot().listBuffers()[0], namen = skin.listJoints().map(k => k.getName()), meldung = [];
  const baue = (name, dauer, N, clip, haltung) => {
    const G = grund(P, d, clip), spuren = new Map(namen.map(n => [n, [[], []]])), mess = {};
    for (let i = 0; i <= N; i++) { stelle(P, G, haltung(i / N), mess); for (const [n, [t, q]] of spuren) { const o = P.g(n), v = o.quaternion.toArray(); if (q.length && q.slice(-4).reduce((s, x, k) => s + x * v[k], 0) < 0) v.forEach((x, k) => { v[k] = -x; }); t.push(...o.position.toArray()); q.push(...v); } }
    for (const a of d.getRoot().listAnimations()) if (a.getName() === name) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
    const a = d.createAnimation(name), zeit = d.createAccessor().setBuffer(puffer).setType('SCALAR').setArray(Float32Array.from({ length: N + 1 }, (_, i) => i / N * dauer));
    for (const [n, felder] of spuren) felder.forEach((w, k) => { const s = d.createAnimationSampler().setInput(zeit).setInterpolation('LINEAR').setOutput(d.createAccessor().setBuffer(puffer).setType(k ? 'VEC4' : 'VEC3').setArray(Float32Array.from(w))); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(P.knoten.get(n)).setTargetPath(k ? 'rotation' : 'translation').setSampler(s)); });
    const weit = Math.max(...Object.values(mess)); if (weit > .004) meldung.push(`${name}: ${Object.entries(mess).filter(e => e[1] > .004).map(([f, v]) => `${f} ${(v * 1000).toFixed(0)} mm`).join(', ')}`);
  };
  for (const [n, [dauer, takt, clip, h]] of Object.entries(video ? TAT_VIDEO : TAT)) baue(n, dauer, Math.round(dauer * takt), clip, u => h(u * dauer));
  for (const [n, { dauer }] of Object.entries(GANG)) if (!video || n === 'Gallop' || n === 'Jagd') baue(n, dauer, 24, null, gang(n, video));
  console.log(`Clips: ${(video ? [...Object.keys(TAT_VIDEO), 'Gallop', 'Jagd'] : [...Object.keys(TAT), ...Object.keys(GANG)]).join(', ')}${meldung.length ? ' · Läufe erreichen die Pfote nicht: ' + meldung.join(' | ') : ' · alle Pfoten erreicht'}`);
}
