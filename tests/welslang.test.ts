/** D1781: der lange Flussvater im Betonwehr (`?flut=1&welslang=1`): Lage im Durchlass, Heck auf dem Kies, Schläge auf den Punkt, Sterben, Sperren, Schalter. */
import test from 'node:test';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Mesh, Ray, SkinnedMesh, Vector3 } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js');
const { welslager, leibsperren, WELSFELD, LEIBSPERREN } = await import('../src/world/welslang.js'), { LANGKUGEL, langwurf, WASSERLAGE } = await import('../src/scenes/Welslang.js'), { kampfclip, kampfzusatz } = await import('../src/scenes/Flussvater.js');
const { WELSLANG_AN } = await import('../src/world/echt.js'), { lade } = await import('./tierlader.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, W = becken.plan.wehr!, ort = welslager(feld)!, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const { scene, animations } = await lade('flussvater-lang'), haut = scene.getObjectByName('Haut') as SkinnedMesh, zeiten = haut.userData.kampf as Record<string, number[]>, regeln = JSON.parse(readFileSync('content/regentenkampf/flussvater.json', 'utf8'));
const mixer = new AnimationMixer(scene), v = new Vector3();
/** Ecken der Haut in Metern der Welt; ohne Clip die Ruhelage. */
function ecken(clip = '', t = 0, jede = 3): Vector3[] {
  mixer.stopAllAction(); if (clip) { mixer.clipAction(animations.find(a => a.name === clip)!).play(); mixer.setTime(Math.min(t, animations.find(a => a.name === clip)!.duration - 1e-4)); }
  scene.updateMatrixWorld(true); haut.skeleton.update(); const n = haut.geometry.getAttribute('position').count, l: Vector3[] = [];
  for (let i = 0; i < n; i += jede) l.push(haut.getVertexPosition(i, v).clone().applyMatrix4(haut.matrixWorld)); return l;
}
const ruhe = ecken('', 0, 1), vorn = haut.userData.vorn as number;
const kartenbreite = 2304, kartenhoehe = 2464, hautende = kartenbreite / kartenhoehe;
const bindung = ruhe.map((_, i) => new Vector3().fromBufferAttribute(haut.geometry.getAttribute('position'), i).applyMatrix4(haut.bindMatrix));

test('Ein Tier von gut 30 m: Der Leib füllt den Durchlass und steckt nicht im Pfeiler', () => {
  assert(WELSLANG_AN && ort[2] === WELSFELD && ort[1] === becken.spiegel);
  const quer = ruhe.filter(p => Math.abs(p.x) < W.dick / 2), sued = Math.max(...quer.map(p => p.z)), nord = Math.min(...quer.map(p => p.z)), halb = W.weite / 2;
  assert(sued > halb * .75 && nord < -halb * .75, `Der Leib reicht von ${nord.toFixed(2)} bis ${sued.toFixed(2)}, der Durchlass ist ±${halb}`);
  assert(sued < halb && nord > -halb, `Der Leib steckt im Pfeiler: ${nord.toFixed(2)} bis ${sued.toFixed(2)}`);
  assert(haut.userData.lang > 30 && haut.userData.lang < 38);
});

/** D1837: Querschnitte hinter dem Wehr entlang der Leibesachse, die hinter dem Wehr nach Norden schwingt; `quer` zur Achse, `luft` über dem Kies darunter. */
const schnitte = LEIBSPERREN.flatMap(([x, z], i) => { if (x < 3 || i < 8 || i === LEIBSPERREN.length - 1) return []; const a = LEIBSPERREN[i - 1], b = LEIBSPERREN[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return [{ x, z, p: ruhe.filter(p => p.x > 1 && Math.abs((p.x - x) * t[0] + (p.z - z) * t[1]) < .28 && Math.hypot(p.x - x, p.z - z) < 2.8).map(p => ({ quer: (p.x - x) * -t[1] + (p.z - z) * t[0], luft: ort[1] + p.y - boden(ort[0] + p.x, ort[2] + p.z) })) }]; });

test('Vorn liegt er im Wasser, hinten auf dem trockenen Kies: Das Heck schwebt nicht und steckt nicht tief', () => {
  const vorn = ruhe.filter(p => p.x < -3); assert(vorn.some(p => p.y > .8) && vorn.some(p => p.y < -1), 'Der Vorderleib ragt nicht halb aus dem Wasser');
  // Das Bett ist uneben: Es zählt der kleinste Abstand im ganzen Querschnitt, nicht der unter dem tiefsten Punkt.
  for (const { x, z, p } of schnitte.slice(1)) { const luft = Math.min(...p.map(q => q.luft)); assert(luft < .15 && luft > -.8, `Bei ${x}/${z} liegen ${luft.toFixed(2)} m zwischen Bauch und Kies`); }
});

test('Hinter dem Wehr läuft der Leib stetig aus und liegt breit auf dem Kies (Zielbild ort-wehr-hinten, D1785)', () => {
  /* Der letzte Schnitt trifft schon die Flosse. */ const breit = schnitte.slice(0, -1).filter((_, i) => i % 2 === 0).map(({ p }) => { const s = p.filter(q => q.luft > .35).map(q => q.quer); return Math.max(...s) - Math.min(...s); });
  assert(breit[0] > 3.2, `Gleich hinter dem Wehr nur ${breit[0].toFixed(2)} m breit`); for (let i = 1; i < breit.length; i++) assert(breit[i] < breit[i - 1] * 1.12 && breit[i] > breit[i - 1] * .45, `Der Leib springt: ${breit.map(b => b.toFixed(2)).join(' ')}`);
  for (const { x, z, p } of schnitte.slice(3)) assert(p.filter(q => q.luft < .22).length > 20, `Bei ${x}/${z} berührt er den Kies kaum`);
});

test('Das Heck schwingt nach rechts und lässt Pfeiler, Hütte und den Bach im Süden frei (Zielbild regent-flussvater-schwanz, D1837)', () => {
  /* Die Pfeiler selbst prüft der erste Test. */ const heck = ruhe.filter(p => p.x > 1), pfeiler = (W.felder[1] + W.felder[2]) / 2 - ort[2], ende = ruhe.filter(p => p.x > 1).reduce((a, b) => (b.z < a.z ? b : a));
  assert(ende.z < -6.2 && ende.z > -8, `Die Flosse endet bei ${ende.z.toFixed(1)}`); assert(Math.min(...heck.filter(p => p.z < pfeiler + W.pfeiler / 2 - .15).map(p => p.x)) > 4, 'Der Schwanz liegt am Pfeiler');
  assert(Math.max(...heck.filter(p => p.x > 2).map(p => p.z)) < 2.4, 'Er liegt noch im südlichen Bach'); assert(ort[2] + ende.z > W.ziel!.huette!.tuer.z + 4, 'Die Hütte ist verstellt');
});

test('Im Durchlass des Tiers klemmt kein Holz, die anderen Felder bleiben unverändert', () => {
  const mit = treibholz(feld), ohne = treibholz(feld, WELSFELD), im = (h: { a: readonly number[]; b: readonly number[] }, m: number) => [h.a, h.b].every(q => q[0] > ort[0] && Math.abs(q[2] - m) < W.weite / 2);
  assert(mit.some(h => im(h, WELSFELD)) && !ohne.some(h => im(h, WELSFELD)));
  assert.deepEqual(ohne, mit.filter(h => !im(h, WELSFELD)));
});

test('Sperren folgen dem Leib: Jede sitzt auf der Achse und ragt nicht aus der Haut', () => {
  assert.equal(leibsperren(ort).length, LEIBSPERREN.length);
  for (const [x, z, r] of LEIBSPERREN) { const s = ruhe.filter(p => Math.hypot(p.x - x, p.z - z) < r + 1.2); assert(s.length > 20, `Kein Leib bei ${x}/${z}`); const weit = Math.max(...s.map(p => Math.hypot(p.x - x, p.z - z))); assert(weit > r * .8, `Sperre bei ${x} ist breiter als der Leib`); }
  // D1830: auch am eingedrückten Rand vor den Pfeilern müssen die grösseren
  // Sperrkreise innerhalb des projizierten Hautumrisses bleiben.
  for (const [x, z, r] of LEIBSPERREN) if (x <= 0) for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24;
    assert(schnitt(ruhe, x + r * Math.sin(a), z + r * Math.cos(a)).length >= 2, `Sperre ${x}/${z} ragt bei ${i} aus der Haut`);
  }
  for (let i = 1; i < LEIBSPERREN.length; i++) { const [a, b] = [LEIBSPERREN[i - 1], LEIBSPERREN[i]]; assert(Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + .1, `Lücke hinter ${a[0]}`); }
});

test('Jeder Schlag des Regelwerks hat seine Bewegung; Ansage, Treffer und Ausklang stimmen mit den Kampfdaten', () => {
  const namen: Record<string, string[]> = { wehrschlag: ['Wehrschlag_L', 'Wehrschlag_R', 'Wehrschlag_S'], stauwelle: ['Stauwelle'], schlickgriff: ['Schlickgriff'], klaerstrom: ['Klaerstrom'] };
  for (const s of regeln.schlaege) for (const n of namen[s.move]) { assert.deepEqual(zeiten[n], [s.vorlauf, s.aktiv, s.erholung]); const c = animations.find(a => a.name === n)!; assert(Math.abs(c.duration - s.vorlauf - s.aktiv - s.erholung) < .02); assert(langwurf(n).length); }
  assert.equal(zeiten.Betaeubt[0], regeln.betaeubt); assert.equal(zeiten.Umschalten[0], regeln.umschalten);
  for (const [ziel, soll] of [[.6, 'Wehrschlag_L'], [-.6, 'Wehrschlag_R'], [Math.PI, 'Wehrschlag_S']] as const) assert.equal(kampfclip({ move: 'wehrschlag', phase: 'vorlauf', zeit: .3, ziel, achse: 0 }, zeiten)!.name, soll);
  const { Sterben, ...rest } = zeiten; assert(Sterben[0] > 8); kampfzusatz(animations, rest);
});

const kopf = (clip: string, t: number) => { const l = ecken(clip, t, 7).filter((_, i) => ruhe[i * 7].x < -14); return l.reduce((a, p) => a.add(p), new Vector3()).divideScalar(l.length); };
test('Der Kopf ist im Treffer am schnellsten: Die Schläge sitzen auf dem Punkt', () => {
  for (const n of ['Wehrschlag_L', 'Wehrschlag_R', 'Stauwelle']) { const [vor] = zeiten[n], tempo = (t: number) => kopf(n, t + .04).distanceTo(kopf(n, t - .04)) / .08, treffer = tempo(vor - .06);
    // Seitlich zieht der Muskel, beim Ausfall fällt der Vorderleib nur unter seinem Gewicht.
    assert(treffer > (n === 'Stauwelle' ? 2.4 : 4) && treffer < 14, `${n}: ${treffer.toFixed(1)} m/s beim Treffer`); assert(treffer > 2.5 * tempo(vor * .5), `${n} holt so schnell aus, wie er schlägt`); }
  // +x hebt, was davor liegt: Beim Ausfall geht der Kopf vor dem Schlag hoch.
  assert(kopf('Stauwelle', zeiten.Stauwelle[0] - .5).y > kopf('', 0).y + .8);
  // Links vom Tier liegt im Kampf die Seite mit positivem Winkel; blickt es nach Südwesten, ist das der Südosten.
  const l = kopf('Wehrschlag_L', zeiten.Wehrschlag_L[0]).sub(kopf('', 0)), blick = 2.27; assert(l.x * -Math.sin(blick + Math.PI / 2) + l.z * -Math.cos(blick + Math.PI / 2) > 1, 'Der linke Schlag geht nicht nach links');
});

test('Sterben: Er rollt zur Seite, sinkt und liegt am Ende still', () => {
  const T = zeiten.Sterben[0], anfang = kopf('Sterben', 0), ende = kopf('Sterben', T); assert(ende.y < anfang.y - .3, `Der Kopf sinkt nur um ${(anfang.y - ende.y).toFixed(2)} m`); assert(kopf('Sterben', T - 1).distanceTo(ende) < .08, 'Er bewegt sich noch');
  for (const [i, p] of ecken('Sterben', T, 9).entries()) if (Math.abs(ruhe[i * 9].x) < .8) assert(p.distanceTo(ruhe[i * 9]) < .6, 'Der verwachsene Leib löst sich aus dem Wehr');
});

test('Die Wasserebene liegt längs im Vorderleib: Maul bei −z, der Trefferkörper mittendrin', () => {
  const { ort: o, dreh } = WASSERLAGE, c = Math.cos(dreh), sn = Math.sin(dreh), lokal = (p: Vector3) => [(p.x - o[0]) * c - (p.z - o[2]) * sn, (p.x - o[0]) * sn + (p.z - o[2]) * c];
  // D1830: Der breitere Leib reicht im selben Weltstreifen bis s 13,3. Die alte
  // Grenze z < 1,5 galt der schmalen Flanke. Prüfe jetzt jeden Punkt längs gegen
  // seinen Bindespant (Ursprung 6,6 m hinter der Kampfmitte bei s 4,95).
  for (const [i, p] of ruhe.entries()) if (p.x < -7 && p.x > -15 && Math.abs(p.y) < .3) {
    const [x, z] = lokal(p), s = bindung[i].z + vorn;
    assert(Math.abs(x) < 3.2 && Math.abs(s - z - 11.55) < .4, `${x.toFixed(1)}/${z.toFixed(1)}`);
  }
  const [x, z] = lokal(new Vector3(-12.3, 0, 7.4)); assert(Math.abs(x) < .3 && Math.abs(z + 6.6) < .3);
});

test('Keine Haltung verlässt die Hülle; Aufwand und Wasserdaten stimmen', () => {
  for (const a of animations) for (const q of [0, .3, .55, .8, 1]) for (const p of ecken(a.name, a.duration * q, 23)) assert(LANGKUGEL.containsPoint(p), `${a.name} verlässt die Hülle`);
  let dreiecke = 0; scene.traverse(o => { if (o instanceof Mesh) dreiecke += o.geometry.index!.count / 3; }); assert(dreiecke < 65000, `${dreiecke} Dreiecke`);
  assert(readFileSync('public/creatures/flussvater-lang.glb').byteLength <= 1250 * 1024);
  assert.equal(haut.skeleton.bones.length, 25);
  const w = haut.userData.wasser; assert(w.spanten.length === w.gelenke.length && w.spanten.flat().every(Number.isFinite)); for (const [n] of [...w.gelenke.flat(), ...w.faeden]) assert(scene.getObjectByName(n), n);
});

test('Ohne Schalter ändert sich nichts', () => { const t = readFileSync('src/world/echt.ts', 'utf8'); assert.match(t, /WELSLANG_AN = FLUT_AN && WEHRBAU_AN && an\('welslang'\)/); });

test('D1812: Das Maul ist breiter als tief, der Unterkiefer dick', () => {
  const g = haut.geometry, P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), G = g.getAttribute('skinWeight'), nr = haut.skeleton.bones.findIndex(b => b.name === 'Kiefer'), l: Vector3[] = [];
  for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) if (I.getComponent(i, k) === nr && G.getComponent(i, k) > .95) l.push(new Vector3().fromBufferAttribute(P, i).applyMatrix4(haut.bindMatrix));
  const spanne = (k: 'x' | 'y' | 'z') => Math.max(...l.map(p => p[k])) - Math.min(...l.map(p => p[k])); assert(spanne('x') > spanne('z') * 1.6, `Kiefer ${spanne('x').toFixed(2)} m breit, ${spanne('z').toFixed(2)} m lang`);
  assert(spanne('y') > .5);
});

/** Senkrechte durch die Dreiecke der gepackten GLB. Mit den Flächengewichten
 * lässt sich derselbe Hautpunkt anschliessend durch alle Haltungen verfolgen. */
function schnitt(orte: Vector3[], x: number, z: number) {
  const idx = haut.geometry.index!, treffer = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2), A = orte[a], B = orte[b], C = orte[c];
    const bx = B.x - A.x, bz = B.z - A.z, cx = C.x - A.x, cz = C.z - A.z, det = bx * cz - bz * cx;
    if (!det) continue;
    const u = ((x - A.x) * cz - (z - A.z) * cx) / det, w = ((z - A.z) * bx - (x - A.x) * bz) / det;
    if (u < 0 || w < 0 || u + w > 1) continue;
    const punkt = (lage: Vector3[]) => lage[a].clone().multiplyScalar(1 - u - w).addScaledVector(lage[b], u).addScaledVector(lage[c], w);
    treffer.push({ y: punkt(orte).y, punkt });
  }
  return treffer.sort((a, b) => a.y - b.y);
}

// Aus der ausgerichteten Mundlinie in maul. Die Prüfstrahlen laufen
// am vorgezogenen Bogen entlang, auch am tiefer liegenden linken Ende.
function lippenbogen(x: number, s: number) {
  const rund = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const links = rund((x - .05) / 1.57) * rund((1.02 - s) / .76);
  return new Vector3(x - .136 * links, .015 - .024 * links, 15.2 - vorn + s - .40 - .15 * links);
}

test('D1830: Lippen über die ganze Breite bis in beide Winkel am Spiegel, beim Atmen höchstens 3 cm offen', t => {
  // Kopf und Kiefer haben schon ohne Clip verschieden gedrehte Gelenkrahmen.
  // Darum im ruhenden Kopf schneiden, sonst zählt seitlicher Versatz als Öffnung.
  ecken('', 0, 99999);
  const lokal = scene.getObjectByName('Kopf')!.matrixWorld.clone().invert();
  const imKopf = ruhe.map(p => p.clone().applyMatrix4(lokal));
  // D1830: Kontaktlinie im Grund der neuen Furche. Die Mundwinkel liegen
  // weiter aussen und der Spalt ist laut Freigabe vom 01.01. über Wasser.
  const spalte = [];
  for (const f of [-1, 1]) for (let i = 0; i <= 61; i++) {
    const s = .24 + (i - 30) * .0395;
    const x = f * (i <= 30 ? 1.8 * i / 30 : 1.8 + .21 * (1 - Math.exp(-4 * (s - .24))));
    const z = i <= 30 ? .095 + .145 * (i / 30) ** 4 : s;
    const ort = lippenbogen(x, z);
    const rand = schnitt(imKopf, ort.x, ort.z).filter(p => Math.abs(p.y - ort.y) < .045);
    assert.equal(rand.length, 2, `Lippen bei ${x}/${z}`);
    spalte.push([rand[0].punkt, rand[1].punkt]);
  }
  let hoch = -1, tief = 1, weit = 0;
  // Alle Stützzeiten des 24-s-Clips. Die Punkte bleiben auf ihren Dreiecken.
  for (const zeit of animations.find(a => a.name === 'Ruhe')!.tracks.find(k => k.name === 'Kopf.quaternion')!.times) {
    const lage = ecken('Ruhe', zeit, 1);
    for (const [unten, oben] of spalte) {
      const a = unten(lage), b = oben(lage);
      tief = Math.min(tief, a.y, b.y); hoch = Math.max(hoch, a.y, b.y); weit = Math.max(weit, a.distanceTo(b));
      assert(b.y >= a.y, 'Lippen durchdringen sich');
    }
  }
  t.diagnostic(`Spalthöhe ${(tief * 100).toFixed(1)} bis ${(hoch * 100).toFixed(1)} cm, Spalt höchstens ${(weit * 100).toFixed(1)} cm`);
  // Die Winkel liegen tiefer als der vorgewölbte Mittelteil der Übermalung.
  assert(tief >= .25 && hoch <= .47 && weit <= .03);
  const [unten, oben] = spalte[0], schlag = ecken('Stauwelle', zeiten.Stauwelle[0] - .3, 1);
  assert(oben(schlag).distanceTo(unten(schlag)) > .95, 'Kiefer öffnet im Schlag nicht');
});

test('D1830: Die Haut umschliesst die Trefferpille einschliesslich der beiden runden Enden', () => {
  // Wie echtzeit.ts: Der Bogen trifft in x/z. Die Höhe ist die zulässige
  // Höhendifferenz der Kämpfer, keine 1,8 m hohe senkrechte Wand am Maul.
  assert.deepEqual(regeln.koerper, { radius: .75, halbLaenge: 4.2, hoehe: 1.8 });
  // D1850 A ersetzt die alte Breitenvorgabe hinter den Augen.
  // Vorne gilt die bisherige Ausladung aus 1fe46352 weiterhin.
  const alt = [[2.007, 2.082, 2.113], [2.018, 2.128, 2.141]];
  const spanten = Array.from({ length: 20 }, () => [0, 0]);
  for (const [i, p] of bindung.entries()) if (haut.geometry.getAttribute('uv').getY(i) < hautende) {
    const s = p.z + vorn, seite = p.x < 0 ? 0 : 1;
    if (s < 1.5) assert(Math.abs(p.x) <= alt[seite][Math.max(0, Math.floor(2*s))] + .25);
    if (s >= 1.5 && s < 12.5) assert(Math.abs(p.x) <= W.weite / 2);
    const band = Math.floor((s - 2.5) * 2);
    if (spanten[band]) spanten[band][seite] = Math.max(spanten[band][seite], Math.abs(p.x));
  }
  for (const [links, rechts] of spanten) assert(links + rechts >= .90 * W.weite);
  const { radius: r, halbLaenge: h } = regeln.koerper, fx = -Math.sin(2.27), fz = -Math.cos(2.27);
  const innen = (l: number, q: number) => {
    const ys = schnitt(ruhe, -12.3 + l * fx + q * fz, 7.4 + l * fz - q * fx);
    assert(ys.length >= 2 && ys[0].y < 0 && ys[ys.length - 1].y > 0, `Treffer ausserhalb bei ${l}/${q}`);
  };
  for (const f of [-1, 1]) {
    for (let i = 0; i <= 42; i++) innen(h * (i / 21 - 1), f * r);
    for (let i = 1; i < 24; i++) {
      const a = Math.PI * (i / 24 - .5);
      innen(f * (h + r * Math.cos(a)), r * Math.sin(a));
    }
  }
});

test('D1830: Rücken steigt zum Scheitel vor dem Steg, breitester Schnitt vor den Pfeilern', t => {
  const profil = Array.from({ length: 75 }, (_, i) => {
    const s = 1 + .25 * i, quer: number[] = [];
    let oben = -9;
    bindung.forEach((p, j) => {
      if (Math.abs(p.z + vorn - s) > .25) return;
      oben = Math.max(oben, ruhe[j].y); quer.push(p.x);
    });
    return { s, oben, breite: Math.max(...quer) - Math.min(...quer) };
  });
  const gipfel = profil.reduce((a, b) => a.oben > b.oben ? a : b);
  const breit = profil.filter(p => p.s >= 8).reduce((a, b) => a.breite > b.breite ? a : b);
  t.diagnostic(`Scheitel ${gipfel.oben.toFixed(2)} m bei s ${gipfel.s}, Breite ${breit.breite.toFixed(2)} m bei s ${breit.s}`);
  assert(gipfel.s >= 12 && gipfel.s <= 13 && gipfel.oben >= 2.4 && gipfel.oben <= 2.8);
  assert(breit.s >= 14 && breit.s < 19 && breit.breite >= 4.8 && breit.breite <= 5.4);
  // Über je einen Meter prüfen, damit die einzelnen Hautfalten nicht als Delle zählen.
  for (let i = 4; i < profil.length; i++) {
    const a = profil[i - 4], b = profil[i];
    if (b.s <= gipfel.s) assert(b.oben >= a.oben - .02, `Delle s ${b.s}`);
    if (a.s >= gipfel.s) assert(b.oben <= a.oben + .02, `Buckel s ${b.s}`);
  }
});

test('D1830 ersetzt das Aufwölben aus D1812: Nach dem Anlegen fällt der Rücken ab der Tafel', async () => {
  const { legeRueckenAn, rueckentafel, ANLAGE } = await import('../src/world/welsruecken.js');
  const tier = (await lade('flussvater-lang')).scene, netze = ['Haut', 'Augen', 'Anlage'].map(n => tier.getObjectByName(n) as SkinnedMesh);
  const tafel = rueckentafel(feld, true)!, h = netze[0];
  tier.updateMatrixWorld(true); legeRueckenAn(netze, h, tafel);
  const punkte = ruhe.map((_, i) => h.getVertexPosition(i, new Vector3()).applyMatrix4(h.matrixWorld));
  const unter = punkte.filter(p => Math.abs(p.x - tafel.x) <= ANLAGE.halb);
  assert(unter.every(p => p.y < tafel.kante(p.z) && p.y > -becken.plan.damm.scharten[1].tiefe));
  const spann = (x: number) => punkte.filter(p => Math.abs(p.x - x) <= .22).map(p => p.y);
  let hoch = Math.max(...unter.map(p => p.y));
  for (let x = .25; x < 6; x += .5) {
    const oben = Math.max(...spann(x));
    assert(oben < hoch, `Hinter der Tafel steigt der Rücken bei x ${x} auf ${oben}`); hoch = oben;
  }
  const dick = (x: number) => Math.max(...spann(x)) - Math.min(...spann(x));
  assert(dick(2.4) > dick(5) && dick(5) < 3.8 && dick(9) < dick(5) * .6);
});

// D1830, flussvaterkopf01-boden.txt, b43bb221. Weltmeter [x,z,y] für Mitte, links, rechts ab x 1088.
const KIES = [
  [1088.00, 858.90, 42.51, 1087.81, 856.26, 43.18, 1088.18, 861.54, 42.41],
  [1088.49, 858.83, 42.52, 1088.31, 856.29, 42.94, 1088.67, 861.37, 42.41],
  [1089.00, 858.88, 42.53, 1089.10, 856.42, 43.17, 1088.89, 861.34, 42.43],
  [1089.50, 858.89, 42.54, 1089.60, 856.50, 43.30, 1089.39, 861.28, 42.43],
  [1089.99, 858.93, 42.54, 1090.09, 856.64, 43.20, 1089.90, 861.22, 42.44],
  [1090.49, 858.96, 42.54, 1090.64, 856.80, 43.01, 1090.34, 861.12, 42.47],
  [1090.99, 858.98, 42.55, 1091.13, 856.97, 42.86, 1090.85, 861.00, 42.49],
  [1091.47, 858.90, 42.56, 1091.11, 856.93, 42.88, 1091.83, 860.86, 42.54],
  [1091.99, 858.95, 42.57, 1091.66, 857.13, 42.84, 1092.33, 860.77, 42.63],
  [1092.48, 858.82, 42.62, 1091.57, 857.00, 42.86, 1093.39, 860.63, 42.62],
  [1093.01, 858.76, 42.67, 1092.15, 857.04, 42.86, 1093.88, 860.48, 42.60],
  [1093.53, 858.68, 42.72, 1092.74, 857.09, 42.86, 1094.32, 860.26, 42.67],
  [1093.95, 858.27, 42.80, 1092.94, 857.05, 42.87, 1094.96, 859.50, 42.72],
  [1094.38, 858.01, 42.88, 1093.38, 856.80, 42.91, 1095.38, 859.23, 42.75],
  [1094.68, 857.49, 42.96, 1093.36, 856.72, 42.92, 1096.00, 858.27, 43.06],
  [1095.12, 857.17, 43.04, 1093.95, 856.48, 42.99, 1096.30, 857.86, 43.13],
  [1095.38, 856.64, 43.12, 1094.16, 856.24, 43.04, 1096.59, 857.05, 43.23],
  [1095.44, 856.14, 43.18, 1094.35, 855.77, 43.11, 1096.52, 856.50, 43.26],
  [1095.56, 855.56, 43.24, 1094.43, 855.48, 43.26, 1096.70, 855.65, 43.37],
  [1095.53, 854.98, 43.40, 1094.57, 855.14, 43.40, 1096.49, 854.82, 43.36],
  [1095.46, 854.39, 43.43, 1094.65, 854.72, 43.42, 1096.28, 854.07, 43.32],
  [1095.18, 853.94, 43.37, 1094.51, 854.27, 43.36, 1095.84, 853.61, 43.29],
  [1095.02, 853.43, 43.24, 1094.39, 853.79, 43.24, 1095.65, 853.07, 43.19],
  [1094.88, 852.79, 43.12, 1094.27, 853.32, 43.15, 1095.48, 852.27, 42.91],
  [1094.27, 852.70, 42.94, 1093.25, 853.38, 43.18, 1095.29, 852.02, 42.69],
  [1094.43, 852.43, 42.72, 1093.25, 852.22, 42.41, 1095.62, 852.64, 43.07],
  [1094.51, 851.93, 42.46, 1093.53, 851.76, 42.35, 1095.48, 852.11, 42.81],
];
const messpunkte = [...KIES.flatMap(r => [0, 3, 6].map(i => r.slice(i, i + 3))), [1094.20, 851.60, 42.40]];
// Gleitende Ausgleichsebene durch die benachbarten Messpunkte. Die Gewichtung läuft
// über die Messweite von 0,5 m weich aus, auch wo sich die Querschnitte kreuzen.
function kies(x: number, z: number) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, k = 0;
  for (const [px, pz, y] of messpunkte) {
    const u = px - x, v = pz - z, w = 1 / (.08 + u * u + v * v) ** 3;
    a += w; b += w * u; c += w * v; d += w * u * u; e += w * u * v; f += w * v * v;
    g += y * w; h += y * w * u; k += y * w * v;
  }
  const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d;
  return (g * A + h * B + k * C) / (a * A + b * B + c * C);
}

test('D1830: erst freier Austritt, dann 10 bis 15 cm Auflage im Kies, die Flosse reicht bis zum Grund', t => {
  // Höhen b43bb221 statt des älteren Talbodens dieser Arbeitskopie.
  const heck = ruhe.flatMap((p, i) => {
    if (p.x < 1) return [];
    const x = ort[0] + p.x, z = ort[2] + p.z;
    return [{ x, z, luft: ort[1] + p.y - kies(x, z), flosse: haut.geometry.getAttribute('uv').getY(i) > hautende }];
  });
  // Für jeden Hautpunkt die Höhe senkrecht darunter bestimmen, erst danach
  // je Messstelle das Minimum im 0,5-m-Streifen der Leibesachse suchen.
  const abstand = KIES.map(([x, z]) => Math.min(...heck.filter(p => Math.hypot(p.x - x, p.z - z) < .44).map(p => p.luft)));
  const lage = abstand.slice(3, -1), spitze = heck.reduce((a, b) => a.z < b.z ? a : b);
  assert(heck.every(p => p.luft >= -.15));
  assert(heck.filter(p => p.x <= 1089).every(p => p.luft > 0));
  assert(lage.every(h => h <= -.10 && h >= -.15), lage.join(', '));
  // D1830, Heck-Übermalung: Nur die freie Kante liegt auf dem Kies.
  // Der Ansatz am Leib und die Strahlen steigen jetzt schräg daraus auf.
  assert(spitze.flosse && spitze.luft <= .05 && Math.hypot(spitze.x - 1094.20, spitze.z - 851.60) < .15);
  t.diagnostic(`Auflage ${Math.min(...lage).toFixed(3)} bis ${Math.max(...lage).toFixed(3)} m, Spitze ${spitze.luft.toFixed(3)} m`);
});

/** Strahl gegen die verformten Dreiecke, ohne Karten oder Renderer. */
function hautstrahl(dabei: (i: number) => boolean) {
  const idx = haut.geometry.index!, flaechen: number[] = [];
  for (let i = 0; i < idx.count; i += 3) if (dabei(idx.getX(i))) flaechen.push(i);
  const p = new Vector3();
  return (von: Vector3, nach: Vector3) => {
    const strahl = new Ray(von, nach.clone().sub(von).normalize());
    let ab = Infinity;
    for (const i of flaechen) {
      const a = ruhe[idx.getX(i)], b = ruhe[idx.getX(i + 1)], c = ruhe[idx.getX(i + 2)];
      if (strahl.intersectTriangle(a, b, c, false, p)) ab = Math.min(ab, von.distanceTo(p));
    }
    return ab;
  };
}

test('D1830: Aus maul trifft der Blick zuerst Oberlippe, zurückgesetzte Furche und Unterlippe über Wasser', t => {
  ecken('', 0, 99999);
  const kopf = scene.getObjectByName('Kopf')!.matrixWorld, zurueck = kopf.clone().invert();
  const kamera = new Vector3(1069, 48.6, 874).sub(new Vector3(...ort)), ab = hautstrahl(i => bindung[i].z + vorn < 5);
  let tiefe = Infinity, vorsprung = Infinity;
  for (let i = -8; i <= 8; i++) {
    const x = i / 5;
    const ort = lippenbogen(x, .095 + .145 * (x / 1.8) ** 4);
    const treffer = (dy: number) => {
      const ziel = ort.clone().setY(ort.y + dy).applyMatrix4(kopf);
      const weg = ab(kamera, ziel);
      assert(Number.isFinite(weg));
      return ziel.sub(kamera).setLength(weg).add(kamera);
    };
    const unten = treffer(-.19), mitte = treffer(-.061), oben = treffer(.085);
    assert(unten.y >= .22 && mitte.y > unten.y && oben.y > mitte.y);
    const grund = mitte.applyMatrix4(zurueck);
    assert(Math.abs(grund.y - ort.y) < .02, 'Der Überhang verdeckt die Furche');
    tiefe = Math.min(tiefe, grund.z - unten.applyMatrix4(zurueck).z);
    vorsprung = Math.min(vorsprung, grund.z - oben.applyMatrix4(zurueck).z);
  }
  t.diagnostic(`Furche mindestens ${tiefe.toFixed(3)} m, Überhang ${vorsprung.toFixed(3)} m`);
  assert(tiefe >= .08 && vorsprung >= .15);
});

test('D1830: Freie Sicht von maul12 auf die Pupillen im Lid', t => {
  ecken('', 0, 99999);
  const auge = scene.getObjectByName('Augen') as SkinnedMesh, farbe = auge.geometry.getAttribute('color');
  const kamera = new Vector3(1066.9, 49, 877).sub(new Vector3(...ort)), ab = hautstrahl(() => true);
  const lokal = scene.getObjectByName('Kopf')!.matrixWorld.clone().invert();
  let sichtbar = 0;
  for (const f of [-1, 1]) {
    const punkte: Vector3[] = [], pupille: Vector3[] = [];
    for (let i = 0; i < farbe.count; i++) {
      const p = auge.getVertexPosition(i, new Vector3()).applyMatrix4(auge.matrixWorld);
      if (Math.sign(p.clone().applyMatrix4(lokal).x) !== f) continue;
      punkte.push(p);
      if (farbe.getX(i) < .01) pupille.push(p);
    }
    assert(pupille.length > 0);
    const durchmesser = (l: Vector3[]) => Math.max(...l.map(a => Math.max(...l.map(b => a.distanceTo(b)))));
    const d = durchmesser(punkte), anteil = durchmesser(pupille) / d;
    assert(d >= .13 && d <= .17 && anteil >= .45 && anteil <= .55);
    const mitte = pupille.reduce((m, p) => m.add(p), new Vector3()).divideScalar(pupille.length);
    // Der Schwerpunkt liegt hinter der gekrümmten Oberfläche.
    const ziel = pupille.reduce((a, b) => a.distanceTo(mitte) < b.distanceTo(mitte) ? a : b);
    const frei = pupille.filter(p => ab(kamera, p) > p.distanceTo(kamera)).length;
    t.diagnostic(`Seite ${f}: ${frei} von ${pupille.length} Pupillenpunkten sichtbar`);
    if (ab(kamera, ziel) > ziel.distanceTo(kamera) && frei > pupille.length / 2) sichtbar++;
  }
  t.diagnostic(`${sichtbar} Pupillen frei`);
  assert(sichtbar >= 1);
});

test('D1830: Der Saum steckt durchgehend in der Haut, seine Rippen enden knapp über dem Kies', t => {
  const uv = haut.geometry.getAttribute('uv'), grenze = hautende;
  const ab = hautstrahl(i => ruhe[i].x > 1 && uv.getY(i) < grenze);
  // Ein UV-Querschnitt je Stützstelle, über das Binden und Meshopt hinweg.
  const reihen = new Map<number, number[]>();
  for (const [i, p] of ruhe.entries()) if (p.x > 1 && uv.getY(i) > grenze) {
    const u = uv.getX(i);
    if (!reihen.has(u)) reihen.set(u, []);
    reihen.get(u)!.push(i);
  }
  const luft: number[] = [], rand: Vector3[] = [], saum: boolean[] = [];
  let tiefe = Infinity, kurz = Infinity, lang = 0;
  for (const u of [...reihen.keys()].sort((a, b) => a - b)) {
    const l = reihen.get(u)!.sort((a, b) => uv.getY(a) - uv.getY(b));
    assert.equal(l.length, 8);
    const innen = ruhe[l[0]], aussen = ruhe[l[7]], weg = innen.distanceTo(aussen);
    // Ein Treffer vor der Kante und keiner innen auf der Gegenseite der Wurzel.
    const d = ab(innen, aussen);
    assert(d >= .05 && d < weg && ab(innen, innen.clone().multiplyScalar(2).sub(aussen)) >= .05);
    tiefe = Math.min(tiefe, d);
    saum.push(bindung[l[0]].z < 12.6); // bis zum Ansatz des breiteren Schwanzfächers
    if (saum.at(-1)) {
      kurz = Math.min(kurz, weg); lang = Math.max(lang, weg);
    }
    rand.push(aussen);
    luft.push(ort[1] + aussen.y - kies(ort[0] + aussen.x, ort[2] + aussen.z));
  }
  assert(rand.length > 200 && kurz >= .6 && lang <= 1);
  assert(luft.every(h => h >= .03 && h <= .06));
  for (let i = 4; i < rand.length; i += 4) {
    // Saum entlang der Haut. Am aufgefächerten Ende gilt die Teilung im
    // Grundriss, die freie Kante folgt zusätzlich dem Gefälle der Kiesbank.
    const a = rand[i - 4], b = rand[i], schritt = saum[i] ? a.distanceTo(b) : Math.hypot(a.x - b.x, a.z - b.z);
    assert(schritt >= .25 && schritt <= .35, `Strahlabstand ${schritt} bei ${i}`);
    // An der gemessenen Flossenspitze hat die Auflage Vorrang.
    if (rand[i].z > -6.8 && rand[i - 2].z > -6.8) assert(luft[i] - luft[i - 2] >= .02);
  }
  t.diagnostic(`${rand.length} Schnitte, Ansatz mindestens ${tiefe.toFixed(3)} m tief, Breite ${kurz.toFixed(2)}–${lang.toFixed(2)} m, Rand ${Math.min(...luft).toFixed(3)}–${Math.max(...luft).toFixed(3)} m`);
});

test('D1830: Anstieg des Rückens s 7 bis 11 an den tatsächlichen Spantschnitten', t => {
  const idx = haut.geometry.index!;
  const oben = (s: number) => {
    let hoch = -Infinity;
    for (let i = 0; i < idx.count; i += 3) for (let j = 0; j < 3; j++) {
      const a = idx.getX(i + j), b = idx.getX(i + (j + 1) % 3);
      const u = (s - vorn - bindung[a].z) / (bindung[b].z - bindung[a].z);
      if (u >= 0 && u <= 1) hoch = Math.max(hoch, ruhe[a].y + u * (ruhe[b].y - ruhe[a].y));
    }
    return hoch;
  };
  const profil = [7, 8, 9, 10, 11].map(oben), anstieg = profil.slice(1).map((y, i) => y - profil[i]);
  t.diagnostic(`Anstieg in m/m ${anstieg.map(y => y.toFixed(4)).join(', ')}`);
  assert(profil[4] - profil[0] >= 1);
  // Vorgabe in Zentimetern, auf ganze Zentimeter am gepackten Netz prüfen.
  assert(anstieg.every(h => Math.round(100 * h) >= 25));
});

// D1850. Singulärwerte der Abbildung Kartenpixel → Meter am ruhenden,
// bereits gebogenen Tier. UV-Fläche separat, ohne die beiden Streifen.
function hautmass(b: number, h: number, grenze: number) {
  const idx = haut.geometry.index!, uv = haut.geometry.getAttribute('uv');
  const bis = [4.4, 10, 15, 19.5, 24, 29, 34];
  const reihen = bis.map(() => [] as { fl: number; dichte: number; dehnung: number }[]);
  let belegt = 0;
  for (let j = 0; j < idx.count; j += 3) {
    const a = idx.getX(j), c = idx.getX(j + 1), e = idx.getX(j + 2);
    if (uv.getY(a) > grenze) continue;
    const x = ruhe[c].clone().sub(ruhe[a]), y = ruhe[e].clone().sub(ruhe[a]);
    const fl = x.clone().cross(y).length() * .5;
    if (!fl) continue;
    const u = (uv.getX(c) - uv.getX(a)) * b, v = (uv.getY(c) - uv.getY(a)) * h;
    const r = (uv.getX(e) - uv.getX(a)) * b, w = (uv.getY(e) - uv.getY(a)) * h;
    const det = Math.abs(u * w - v * r);
    belegt += det * .5;
    const du = x.clone().multiplyScalar(w).addScaledVector(y, -v), dv = y.clone().multiplyScalar(u).addScaledVector(x, -r);
    const spur = du.lengthSq() + dv.lengthSq(), produkt = 2 * fl * det;
    const gross2 = .5 * (spur + Math.sqrt(Math.max(0, spur * spur - 4 * produkt * produkt)));
    const s = vorn + (bindung[a].z + bindung[c].z + bindung[e].z) / 3;
    reihen[bis.findIndex(z => s < z)].push({ fl, dichte: det ? .01 * det / Math.sqrt(gross2) : 0, dehnung: det ? gross2 / produkt : Infinity });
  }
  const masse = reihen.map(l => {
    const fl = l.reduce((a, p) => a + p.fl, 0);
    const wert = (name: 'dichte' | 'dehnung', q: number) => {
      let rest = fl * q;
      for (const p of l.sort((a, b) => a[name] - b[name])) if ((rest -= p.fl) <= 0) return p[name];
      throw Error('Leerer Abschnitt');
    };
    return [fl, wert('dichte', .5), wert('dichte', .1), wert('dehnung', .5), wert('dehnung', .9)];
  });
  return { masse, leer: grenze - belegt / (b * h) };
}

// Nur belegte Haut, ohne Inselränder und die Streifen für Flossen und Barteln.
function feldrichtungen(grau: Buffer) {
  const idx = haut.geometry.index!, uv = haut.geometry.getAttribute('uv'), b = kartenbreite;
  const maske = new Uint8Array(b*b);
  for (let j = 0; j < idx.count; j += 3) {
    const a = idx.getX(j), c = idx.getX(j+1), e = idx.getX(j+2);
    if (uv.getY(a) > hautende) continue;
    const x = uv.getX(a)*b, y = uv.getY(a)*kartenhoehe;
    const u = uv.getX(c)*b - x, v = uv.getY(c)*kartenhoehe - y;
    const r = uv.getX(e)*b - x, w = uv.getY(e)*kartenhoehe - y;
    const d = u*w - v*r;
    if (!d) continue;
    for (let l = Math.floor(y+Math.min(0,v,w)); l <= y+Math.max(0,v,w); l++) {
      for (let k = Math.floor(x+Math.min(0,u,r)); k <= x+Math.max(0,u,r); k++) {
        const f = ((k+.5-x)*w - (l+.5-y)*r)/d, g = ((l+.5-y)*u - (k+.5-x)*v)/d;
        if (f >= 0 && g >= 0 && f+g <= 1) maske[l*b+k] = 1;
      }
    }
  }
  // Scharr-Gradient quer zur Kante. Ab 3 Graustufen je Pixel,
  // Gegenrichtungen zusammengefasst, Fächer um 0°, 10° … 170°.
  const fach = Array<number>(18).fill(0);
  for (let i = b+1; i < maske.length-b-1; i++) {
    if (!(maske[i] && maske[i-b-1] && maske[i-b+1] && maske[i+b-1] && maske[i+b+1])) continue;
    const p = 3*(grau[i+b+1]-grau[i-b-1]), q = 3*(grau[i-b+1]-grau[i+b-1]);
    const dx = p+q + 10*(grau[i+1]-grau[i-1]), dy = p-q + 10*(grau[i+b]-grau[i-b]);
    if (dx*dx + dy*dy >= (32*3)**2) fach[(27+Math.round(Math.atan2(dy,dx)*18/Math.PI))%18]++;
  }
  return fach;
}

function hautkarte(art = 'farbe') {
  const glb = readFileSync('public/creatures/flussvater-lang.glb'), laenge = glb.readUInt32LE(12);
  const kopf = JSON.parse(glb.subarray(20, 20 + laenge).toString());
  const bild = kopf.images.find((i: { name: string }) => i.name === 'Haut_' + art);
  const feld = kopf.bufferViews[bild.bufferView], ab = 28 + laenge + (feld.byteOffset ?? 0);
  assert(glb.length <= 1_250_000);
  return sharp(glb.subarray(ab, ab + feld.byteLength));
}

test('D1850: Acht bis zwölf breite Kämme hinter dem Kopf, Täler in der Farbkarte dunkler', async t => {
  const rau = await hautkarte('rauheit').extractChannel(1).raw().toBuffer({ resolveWithObject: true });
  const farbe = await hautkarte().greyscale().raw().toBuffer();
  const uv = haut.geometry.getAttribute('uv');
  // Mittellinie in der Bindelage. Zwischen den Ecken interpolieren,
  // auch auf breiten Dreiecken ohne Eckpunkt an der Messstelle.
  const idx = haut.geometry.index!;
  const reihe = Array.from({ length: 460 }, (_, i) => {
    const s = 2.50 + i*.02;
    let r = 0, f = 0, n = 0;
    for (let j = 0; j < idx.count; j+=3) {
      const a = idx.getX(j), b = idx.getX(j+1), c = idx.getX(j+2);
      const p = bindung[a], q = bindung[b], t = bindung[c];
      if (p.y < .6 || uv.getY(a) >= hautende || Math.min(p.x,q.x,t.x)>0 || Math.max(p.x,q.x,t.x)<0) continue;
      const x = q.x-p.x, y = q.z-p.z, u = t.x-p.x, v = t.z-p.z, det = x*v-y*u;
      if (!det) continue;
      const z = s-vorn-p.z, l = (-p.x*v-z*u)/det, m = (z*x+p.x*y)/det;
      if (l < 0 || m < 0 || l+m > 1) continue;
      const du = (1-l-m)*uv.getX(a)+l*uv.getX(b)+m*uv.getX(c);
      const dv = (1-l-m)*uv.getY(a)+l*uv.getY(b)+m*uv.getY(c);
      const ort = (b: number, h: number) => Math.floor(dv*h)*b + Math.floor(du*b);
      r += rau.data[ort(rau.info.width, rau.info.height)]/255;
      f += farbe[ort(kartenbreite, kartenhoehe)];
      n++;
    }
    assert(n > 0);
    return { s, r: r/n, f: f/n };
  });
  const kaemme: typeof reihe = [];
  let anfang = -1;
  for (const [i,p] of reihe.entries()) {
    if (p.r < .21 && anfang < 0) anfang = i;
    if (p.r >= .21 && anfang >= 0) {
      if (i-anfang >= 6) kaemme.push(reihe[Math.floor((i+anfang)/2)]);
      anfang = -1;
    }
  }
  t.diagnostic('Kämme ab Maul in m ' + kaemme.map(p => p.s.toFixed(2)).join(' '));
  assert(kaemme.length >= 8 && kaemme.length <= 12);
  for (let i = 1; i < kaemme.length; i++) {
    const abstand: number = kaemme[i].s - kaemme[i-1].s;
    assert(abstand >= .4-1e-6 && abstand <= .9+1e-6);
  }
  const mittel = (werte: number[]) => werte.reduce((a,b) => a+b)/werte.length;
  assert(mittel(reihe.filter(p => p.r > .26).map(p => p.f)) < mittel(kaemme.map(p => p.f)));
});

test('D1850: Kein 10-Grad-Fach der Feldränder über dem 1,5-Fachen des Mittels', async t => {
  const kanten = feldrichtungen(await hautkarte().greyscale().raw().toBuffer());
  const zahl = kanten.reduce((a,b) => a+b);
  assert(zahl > 0);
  t.diagnostic(`${zahl} Feldränder, 0° bis 170° in % ${kanten.map(n => (100*n/zahl).toFixed(2)).join(' ')}`);
  assert(Math.max(...kanten) <= 1.5 * zahl/kanten.length);
});

test('D1850: Massstab und Dehnung der gepackten Haut je Abschnitt', async t => {
  const karte = await hautkarte().metadata();
  assert.equal(karte.width, kartenbreite);
  assert.equal(karte.height, kartenhoehe);
  const { masse, leer } = hautmass(karte.width, karte.height, hautende);
  t.diagnostic('Füllfläche ' + (leer * 100).toFixed(2) + ' %');
  for (const [i, l] of masse.entries()) {
    t.diagnostic('m², Dichte P50/P10, Dehnung P50/P90 ' + l.map(x => x.toFixed(3)).join(' '));
    const [, mitte, unten, dehnung, oben] = l;
    assert(mitte >= (i ? .70 : .85) && unten >= (i ? .70 : .85));
    assert(dehnung <= 1.15 && oben <= 1.5);
  }
  const webp = readFileSync('public/creatures/flussvater-feinhaut.webp'), fein = await sharp(webp).metadata();
  assert(webp.length <= 150000 && fein.width === fein.height && fein.width >= 4 * 250);
});
