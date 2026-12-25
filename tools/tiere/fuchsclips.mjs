/**
 * D981: Schritt und Trab des Spürfuchses, gerechnet aus der Pfotenführung statt aus dem Prüfclip von Bau06. Reines Node, kein Aufruf für sich.
 * Der alte Schritt trug nur 25 cm je Umlauf: Bei Weltgeschwindigkeit trippelte das Tier mit 1,7 Umläufen je Sekunde. Ein Rotfuchs dieser
 * Grösse geht mit rund einem halben Meter je Umlauf und trabt mit knapp einem Meter.
 * Jede Pfote bekommt ihren Ort in Metern: Am Boden gleitet sie genau mit dem Untergrund, in der Luft holt sie aus. Schulterblatt, Buggelenk,
 * Ellbogen, Knie und Sprunggelenk folgen daraus. Blick nach −Z, Boden bei 0. Die Clips stehen auf der Stelle; Weite, Dauer, Standanteil und
 * Aufsetzzeiten stehen als `extras.gang` am Clip, damit `src/world/spuerfuchs-bewegung.ts` sie nicht ein zweites Mal führt.
 */
import { Object3D, Quaternion, Vector3 } from 'three';
import { glatt, klemme, misch } from './formnetz.mjs';

const T = Math.PI * 2, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), V = (...a) => new Vector3(...a), Q = () => new Quaternion();
/** Reihenfolge der Beine wie in `content/spuerfuchs-bau06.json`: vorn links, vorn rechts, hinten links, hinten rechts. */
const BEINE = [['.L', true], ['.R', true], ['.L', false], ['.R', false]];
/**
 * `start`: Umlaufanteil, bei dem die Pfote aufsetzt. Schritt in Viererfolge (hinten links, vorn links, hinten rechts, vorn rechts), Trab in Diagonalen
 * mit kurzer Flugphase. `mitte`: Ort der Pfote in der Standmitte gegen das Becken, `spur`: halbe Spurbreite; Füchse setzen die Pfoten fast auf eine Linie.
 */
export const GANG = {
  Schritt: { weite: .44, dauer: .90, stand: .67, aus: .27, start: [.22, .72, 0, .5], mitte: [-.345, -.058], spur: .036, hub: [.042, .034] },
  Trab: { weite: .95, dauer: .33, stand: .33, start: [.5, 0, 0, .5], mitte: [-.345, -.025], spur: .03, hub: [.062, .05] },
};

function puppe(d) {
  const obj = new Map(), knoten = new Map();
  const baue = k => { const o = new Object3D(); o.name = k.getName(); obj.set(o.name, o); knoten.set(o.name, k); for (const c of k.listChildren()) o.add(baue(c)); return o; };
  const boden = new Object3D(); for (const k of d.getRoot().listScenes()[0].listChildren()) boden.add(baue(k));
  const g = n => { const o = obj.get(n); if (!o) throw Error('Gelenk fehlt: ' + n); return o; }, ort = n => g(n).getWorldPosition(V()), lage = n => g(n).getWorldQuaternion(Q());
  const drehe = (n, achse, w) => { if (!w) return; const o = g(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromAxisAngle(achse, w)).multiply(e)); o.updateMatrixWorld(true); };
  const lege = (n, p) => { const o = g(n); o.position.copy(o.parent.worldToLocal(p.clone())); o.updateMatrixWorld(true); };
  const richte = (n, von, nach) => { const o = g(n), e = o.parent.getWorldQuaternion(Q()); o.quaternion.premultiply(e.clone().invert().multiply(Q().setFromUnitVectors(von.clone().normalize(), nach.clone().normalize())).multiply(e)); o.updateMatrixWorld(true); };
  const stelleLage = (n, q) => { const o = g(n); o.quaternion.copy(o.parent.getWorldQuaternion(Q()).invert().multiply(q)); o.updateMatrixWorld(true); };
  return { obj, knoten, boden, g, ort, lage, drehe, lege, richte, stelleLage };
}

/** Pfote im Umlauf, Weg nach hinten positiv: am Boden genau mit dem Untergrund, in der Luft mit stetiger Geschwindigkeit nach vorn. `aus`: so weit greift die Vorderpfote über den Aufsetzpunkt hinaus, als Anteil des Standwegs. */
function pfote(p, start, { weite, stand, aus = .22 }, hub, vorn) {
  let q = p - start; q -= Math.floor(q); const halb = weite * stand / 2;
  // `kipp`: Neigung des Mittelfusses gegen die Ruhe, negativ = Ferse oder Handwurzel hebt sich nach vorn über die Zehen.
  if (q < stand) { const u = q / stand; return { z: misch(-halb, halb, u), y: 0, kipp: .10 * glatt(.45, 0, u) - .42 * glatt(.78, 1, u), zeh: 0, steht: true }; }
  // Die Pfote holt früh aus, schwebt weit vorn und tastet sich dann auf den Boden zurück: der vorsichtige Gang des Zielbilds.
  const u = (q - stand) / (1 - stand), m = weite * (1 - stand), vor = -halb - (vorn ? aus : .22) * weite * stand, s = .62, bogen = (a, b, ta, tb, t) => a * (2 * t ** 3 - 3 * t * t + 1) + b * (3 * t * t - 2 * t ** 3) + ta * (t ** 3 - 2 * t * t + t) + tb * (t ** 3 - t * t);
  const z = u < s ? bogen(halb, vor, m * s, 0, u / s) : bogen(vor, -halb, 0, m * (1 - s), (u - s) / (1 - s));
  const falte = Math.sin(Math.PI * klemme(u / .66)) ** 1.2;   // Handwurzel und Sprunggelenk falten sich im Vorziehen und strecken sich vor dem Aufsetzen
  return { z, y: hub * (Math.sin(Math.PI * klemme(u / .8)) ** 1.1 + .28 * glatt(.45, .75, u) * glatt(1, .8, u)), kipp: -.42 * glatt(.45, 0, u) - (vorn ? 1.05 : .62) * falte + .10 * glatt(.72, 1, u) - .30 * glatt(.45, .68, u) * glatt(1, .8, u), zeh: -(vorn ? .8 : .55) * falte };
}

/**
 * Ein Bein bis zur Pfote: Oberes und mittleres Glied beugen sich, das Mittelgelenk bleibt auf der Seite, auf der es in der Ruhe steht. Reicht die
 * Länge nicht, richtet sich der Mittelfuss zum Buggelenk oder zur Hüfte auf: Die Ferse hebt sich über den Zehen, die Pfote bleibt liegen.
 * Rückgabe: Rest in Metern, um den das Bein trotzdem zu kurz ist.
 */
function setzeBein(P, b, ziel, kipp) {
  const [a, m, e, z] = b.n, A = P.ort(a), B = P.ort(m), l1 = A.distanceTo(B), l2 = B.distanceTo(P.ort(e)), reicht = l1 + l2 - .0015, lage = kipp.clone(), fuss = b.mittel.clone().applyQuaternion(kipp);
  if (fuss.clone().add(ziel).distanceTo(A) > reicht) {
    const auf = Q().setFromUnitVectors(fuss.clone().normalize(), A.clone().sub(ziel).normalize()), teil = t => Q().slerp(auf, t), weit = t => fuss.clone().applyQuaternion(teil(t)).add(ziel).distanceTo(A);
    let u = 0, o = 1; if (weit(1) < reicht) for (let i = 0; i < 18; i++) { const t = (u + o) / 2; if (weit(t) > reicht) u = t; else o = t; }
    lage.premultiply(teil(o)); fuss.applyQuaternion(teil(o));
  }
  const weg = fuss.add(ziel).sub(A), lang = weg.length(), l = klemme(lang, Math.abs(l1 - l2) + .002, reicht); weg.normalize();
  const pol = b.pol.clone().addScaledVector(weg, -b.pol.dot(weg)).normalize(), t = (l1 * l1 - l2 * l2 + l * l) / (2 * l), K = A.clone().addScaledVector(weg, t).addScaledVector(pol, Math.sqrt(Math.max(0, l1 * l1 - t * t)));
  P.richte(a, B.sub(A), K.clone().sub(A)); P.richte(m, P.ort(e).sub(P.ort(m)), A.clone().addScaledVector(weg, l).sub(P.ort(m)));
  P.stelleLage(e, lage.multiply(b.mittelLage)); return Math.max(0, lang - l);
}

/**
 * Schreibt `Schritt` und `Trab` neu. `ruhe`: [Clip, Zeit, Vorschub in Metern] der Haltung, aus der beide wachsen.
 * Der Rumpf trägt sich auf den Beinen: Wo die Stützbeine weit gespreizt sind, sinkt er so weit, wie sie es verlangen, und steigt über dem
 * senkrechten Bein wieder an (umgekehrtes Pendel). Rückgabe: Bericht mit Absenkung und Rest je Clip in Millimetern, der Rest soll 0 sein.
 */
export function schreibeGang(d, [ruheclip, ruhezeit, vorschub], bilder = { Schritt: 24, Trab: 16 }) {
  const P = puppe(d), wurzel = d.getRoot(), puffer = wurzel.listBuffers()[0], bericht = [];
  for (const [n, k] of P.knoten) { const o = P.g(n); o.position.fromArray(k.getTranslation()); o.quaternion.fromArray(k.getRotation()); o.scale.fromArray(k.getScale()); }
  for (const c of wurzel.listAnimations().find(a => a.getName() === ruheclip).listChannels()) { const s = c.getSampler(), z = s.getInput().getArray(); let i = 0; while (i < z.length - 1 && z[i + 1] <= ruhezeit + 1e-4) i++; const v = s.getOutput().getElement(i, []), o = P.g(c.getTargetNode().getName()); if (c.getTargetPath() === 'rotation') o.quaternion.fromArray(v); else if (c.getTargetPath() === 'translation') o.position.fromArray(v); }
  P.boden.updateMatrixWorld(true); P.lege('Becken', P.ort('Becken').add(V(0, 0, vorschub)));
  const ruhe = new Map([...P.obj].map(([n, o]) => [n, [o.position.clone(), o.quaternion.clone()]])), becken = P.ort('Becken');
  const bein = BEINE.map(([s, vorn]) => { const n = (vorn ? ['Oberarm', 'Unterarm', 'Vordermittelfuss', 'Vorderzehen'] : ['Oberschenkel', 'Unterschenkel', 'Hintermittelfuss', 'Hinterzehen']).map(k => k + s), [A, B, E, F] = n.map(P.ort), w = E.clone().sub(A).normalize(), k = B.clone().sub(A); return { s, vorn, n, pol: k.sub(w.clone().multiplyScalar(k.dot(w))).normalize(), fuss: F, mittel: E.clone().sub(F), mittelLage: P.lage(n[2]), zehLage: P.lage(n[3]), seite: Math.sign(F.x) }; });

  /** Stellt die Haltung zum Umlaufanteil `p`; Rückgabe: grösster Rest der Stützbeine in Metern. */
  let greif = 0;   // so viel fehlt dem vorgreifenden Vorderlauf im Schritt; auch dafür senkt sich der Rumpf
  function stelle(name, p, senke = 0) {
    let rest = 0; greif = 0;
    const G = GANG[name], trab = name === 'Trab', welle = (k, ab) => Math.sin(T * (k * p - ab)), F = bein.map((b, i) => pfote(p, G.start[i], G, G.hub[b.vorn ? 0 : 1], b.vorn));
    for (const [n, o] of P.obj) { o.position.copy(ruhe.get(n)[0]); o.quaternion.copy(ruhe.get(n)[1]); } P.boden.updateMatrixWorld(true);
    // Rumpf: tief kurz nach jedem Aufsetzen, hoch über dem tragenden Bein. Im Trab federt er einmal je Diagonale und schwebt dazwischen.
    const hub = trab ? .013 * Math.cos(2 * T * (p - .36)) : .0055 * Math.cos(2 * T * (p - .06));
    P.lege('Becken', becken.clone().add(V(trab ? 0 : .007 * welle(1, .06), hub - (trab ? .010 : .012) - senke, 0)));
    P.drehe('Becken', Z, (trab ? .02 : .05) * welle(1, .05)); P.drehe('Becken', Y, -(trab ? .05 : .075) * Math.cos(T * (p + .02))); P.drehe('Becken', X, (trab ? .012 : .008) * Math.cos(2 * T * (p - .2)));
    P.drehe('Brust', Y, (trab ? .09 : .13) * Math.cos(T * (p - .22))); P.drehe('Brust', Z, -(trab ? .03 : .075) * welle(1, .2));
    // Der Kopf hängt schwer: Er nickt mit jedem Vorderbein und kommt eine Achtelwelle später an.
    P.drehe('Hals', Y, -.07 * Math.cos(T * (p - .27))); P.drehe('Hals', X, (trab ? .025 : .05) * Math.cos(2 * T * (p - .17))); P.drehe('Kopf', X, -(trab ? .02 : .035) * Math.cos(2 * T * (p - .21))); P.drehe('Kopf', Z, .03 * welle(1, .25));
    for (const [n, s] of [['Ohr.L', 1], ['Ohr.R', -1]]) P.drehe(n, X, (trab ? .06 : .03) * Math.cos(2 * T * (p - .3)) + s * .01);
    // Bögen und Lunte sind Masse an einem Ende: Sie federn mit dem Rücken, jedes Glied etwas später als das davor.
    for (const [n, w] of [['HakenSchulter', 1], ['HakenBecken', -1]]) for (let i = 1; i <= 4; i++) { P.drehe(n + i, X, w * (trab ? .016 : .010) * Math.cos(2 * T * (p - .16 - i * .045))); P.drehe(n + i, Z, (trab ? .008 : .014) * welle(1, .12 + i * .05)); }
    for (let i = 1; i <= 5; i++) { P.drehe('Lunte' + i, Y, (trab ? .05 : .075) * Math.cos(T * (p - .12 - i * .09))); P.drehe('Lunte' + i, X, (trab ? .03 : .014) * Math.cos(2 * T * (p - .2 - i * .06))); }
    bein.forEach((b, i) => {
      const f = F[i], ziel = V(b.seite * G.spur, b.fuss.y + f.y, becken.z + G.mitte[b.vorn ? 0 : 1] + f.z);
      // Das Schulterblatt schwingt mit der Pfote und gleitet im Vorgreifen an der Rippenwand nach vorn unten; es trägt gut ein Drittel der Schrittweite. D991: Es dreht im Schritt um 42°, deshalb muss der Rumpf für den weiten Griff nicht mehr sinken.
      if (b.vorn) { const n = 'Schulterblatt' + b.s, vor = klemme(-f.z / .15, -1, 1); P.drehe(n, X, vor * (vor > 0 ? .40 : .34)); P.lege(n, P.ort(n).add(V(0, -.030 * Math.max(0, vor) ** 2, -(vor > 0 ? .045 : .026) * vor))); }
      const r = setzeBein(P, b, ziel, Q().setFromAxisAngle(X, f.kipp - f.z * .5)); if (f.steht) rest = Math.max(rest, r); else if (b.vorn && !trab) greif = Math.max(greif, r - .005);
      P.stelleLage(b.n[3], Q().setFromAxisAngle(X, f.zeh).multiply(b.zehLage));
    });
    return rest;
  }
  for (const [name, G] of Object.entries(GANG)) {
    const N = bilder[name], a = wurzel.listAnimations().find(x => x.getName() === name), spur = new Map();
    for (const c of a.listChannels()) { const s = c.getSampler(); c.dispose(); s.dispose(); }
    // Absenkung je Bild, dann über drei Nachbarn das Grösste und geglättet, damit der Rumpf nicht stufig fällt.
    let senke = Array.from({ length: N }, (_, i) => { let q = 0; for (let k = 0; k < 8; k++) { const r = Math.max(stelle(name, i / N, q), greif); if (r < 2e-4) break; q += r * 1.3 + 2e-4; } return q; });
    const um = (f, i) => f[(i + N) % N]; senke = senke.map((_, i) => Math.max(um(senke, i - 1), senke[i], um(senke, i + 1))); for (let k = 0; k < 2; k++) senke = senke.map((v, i) => (um(senke, i - 1) + 2 * v + um(senke, i + 1)) / 4); senke = senke.map(v => v * 1.08 + .0012);
    let rest = 0;
    for (let i = 0; i <= N; i++) { rest = Math.max(rest, stelle(name, i === N ? 0 : i / N, senke[i % N])); for (const [n, o] of P.obj) { if (!P.knoten.has(n)) continue; const e = spur.get(n) ?? { t: [], o: [] }, q = o.quaternion.toArray(); spur.set(n, e); e.t.push(...o.position.toArray()); if (e.o.length && e.o.slice(-4).reduce((s, x, j) => s + x * q[j], 0) < 0) q.forEach((x, j) => { q[j] = -x; }); e.o.push(...q); } }
    const zeit = d.createAccessor().setType('SCALAR').setArray(Float32Array.from({ length: N + 1 }, (_, i) => G.dauer * i / N)).setBuffer(puffer), ruht = (f, n) => { for (let i = n; i < f.length; i++) if (Math.abs(f[i] - f[i % n]) > 2e-5) return false; return true; };
    for (const [n, e] of spur) for (const [weg, art, feld, breite] of [['translation', 'VEC3', e.t, 3], ['rotation', 'VEC4', e.o, 4]]) {
      const k = P.knoten.get(n), grund = weg === 'rotation' ? k.getRotation() : k.getTranslation(), gleich = feld.slice(0, breite).every((x, j) => Math.abs(x - grund[j]) < 2e-5);
      if (ruht(feld, breite) && (gleich || n === 'Spuerfuchs')) continue;
      const s = d.createAnimationSampler().setInput(zeit).setOutput(d.createAccessor().setType(art).setArray(new Float32Array(feld)).setBuffer(puffer)).setInterpolation('LINEAR'); a.addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(k).setTargetPath(weg).setSampler(s));
    }
    bericht.push(`${name}: Rumpf sinkt ${(Math.min(...senke) * 1000).toFixed(0)}–${(Math.max(...senke) * 1000).toFixed(0)} mm, Rest ${(rest * 1000).toFixed(1)} mm`);
    a.setExtras({ gang: { weite: G.weite, dauer: G.dauer, stand: G.stand, start: G.start } });
  }
  return 'Gang: ' + bericht.join(' · ');
}
