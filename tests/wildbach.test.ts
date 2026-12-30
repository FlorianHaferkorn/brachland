/** D1636–D1645. Nur Daten, Netze und Rechenregeln. Keine Bild- oder Zeitmessung. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { InstancedMesh, Matrix4, ShaderLib, Mesh, type MeshPhysicalMaterial, Object3D, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import plan from '../content/wildbach.json';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&wildbach=1') });
const { Wildbachplan } = await import('../src/data/schema.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { WILDBACH_AN, wildbachAn } = await import('../src/world/echt.js');
const { baueHoehenfeld, baueKachelraster, hoeheAufFlaeche, spiegelAufFlaeche, baueKachelGeometrie } = await import('../src/world/lod.js');
const { baueWasserKachel, baueFallKachel, zerlegeBaender, WASSER_UEBER_GRUND } = await import('../src/world/baender.js');
const { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { mitWildbach, normalabfluss, querpunkt } = await import('../src/world/wildbach.js');
const { uferlagen } = await import('../src/world/wildbachufer.js');
const { baueNahwasser } = await import('../src/world/wehrwasser.js');
const { felsart, wildbachgeschiebe, wildbachstamm, wildbachfels, wildbachfarn, verankereUferpflanzen } = await import('../src/world/wildbachform.js');
const { seggenbult } = await import('../src/world/moorgraben.js');
const { GROESSE } = await import('../src/world/terrain.js');
const { NEIGUNG_START } = await import('../src/spieler/blickneigung.js');
const { indiziere, trittnetz, trittflaeche } = await import('../src/world/trittflaeche.js');
const { WATEN_AB, SCHWIMMEN_AB } = await import('../src/spieler/tempo.js');
const { STEIGUNG_MAX, wandVoraus } = await import('../src/spieler/klettern.js');
const { fallrauschen } = await import('../src/ton/umwelt.js');
async function modell(name: string) {
  const b = readFileSync('public/props/' + name + '.glb');
  const g = await new GLTFLoader().parseAsync(Uint8Array.from(b).buffer, '');
  return (g.scene.children[0] as Mesh).geometry;
}
const formen = await Promise.all(['a','b','c'].map(async k => wildbachfels(await modell('findling_scan_' + k))));
formen.push(wildbachgeschiebe());
const stamm = wildbachstamm(await modell('totholz_bruchstamm'));
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const roh = baueHoehenfeld(welt);
const alt = { ...roh, feldwegrelief: baueFeldwegrelief(welt, roh) };
const feldFuer = (an: boolean, region = 'oental') => mitWildbach(an, region, welt, alt, hoeheAufFlaeche, spiegelAufFlaeche, WASSER_UEBER_GRUND);
const feld = feldFuer(WILDBACH_AN), bach = feld.wildbach!;
const boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const raster = baueKachelraster(feld), kachel = raster.find(k => k.ix === 45 && k.iz === 41)!;
const satz = zerlegeBaender(welt, feld), vorher = zerlegeBaender(welt, alt);
const wasser = baueWasserKachel(feld, satz, kachel, 0)!;
const nahe = (a: number, b: number, e = 1e-8) => assert(Math.abs(a - b) < e, a + ' statt ' + b);

test('Vorgabe an, nur wildbach=0, fremde Region und Fernstufe behalten die Bestandsdaten', () => {
  assert(WILDBACH_AN && bach);
  for (const suche of ['', 'wildbach=1', 'weltlook=1&physik=1']) assert(wildbachAn(new URLSearchParams(suche)));
  assert.equal(feldFuer(wildbachAn(new URLSearchParams('wildbach=0'))), alt);
  assert.equal(feldFuer(true, 'fahlmoos'), alt);
  assert(!alt.wildbach);
  assert.equal(bach.faelle.length, 11);
  nahe(plan.abfluss, 1.15);
  assert(!Wildbachplan.safeParse({ ...plan, rauschsteine: [...plan.rauschsteine, plan.rauschsteine[0]] }).success);
  assert(!Wildbachplan.safeParse({ ...plan, spritzhoehe: -.1 }).success);
  assert(!Wildbachplan.safeParse({ ...plan, hanggrasAb: plan.kiessaum }).success);
  assert(!Wildbachplan.safeParse({ ...plan, banksteigung: -.01 }).success);
  assert(!Wildbachplan.safeParse({ ...plan, stufen: [...plan.stufen].reverse() }).success);
  assert(!Wildbachplan.safeParse({ ...plan, stufen: [[1, 1, 2, 0, 0, 3]] }).success);
  for (const [x, z] of [[907, 672], [1060, 880], [-62, 23]]) {
    assert.equal(boden(x, z), hoeheAufFlaeche(alt, x, z));
    assert.equal(feld.wasserTiefe(x, z), alt.wasserTiefe(x, z));
  }
  for (const baue of [baueFallKachel, baueWasserKachel]) {
    const a = baue(alt, vorher, kachel, 1)!, b = baue(feld, satz, kachel, 1)!;
    for (const k in a.attributes) assert.deepEqual(a.attributes[k].array, b.attributes[k].array);
  }
});

test('Zulauf und Weiterlauf treffen dieselben Randpunkte, die alte Rampe entfällt', () => {
  assert.equal(baueFallKachel(feld, satz, kachel, 0), null);
  const links = raster.find(k => k.ix === 44 && k.iz === 41)!;
  const oben = baueFallKachel(alt, vorher, links, 0)!, unten = baueWasserKachel(alt, vorher, kachel, 0)!;
  for (const [g, p] of [[oben, bach.reihe[0]], [unten, bach.reihe.at(-1)!]] as const) {
    for (const q of [-2, 2]) for (const netz of [g, wasser]) {
      const v = netz.getAttribute('position');
      let d = Infinity;
      for (let i = 0; i < v.count; i++) d = Math.min(d, Math.hypot(v.getX(i) - p.x - q * p.nx, v.getZ(i) - p.z - q * p.nz, v.getY(i) - p.pegel));
      assert(d < .0001, 'Anschluss fehlt um ' + d + ' m');
    }
  }
  const v = wasser.getAttribute('position');
  for (let i = 0; i < v.count; i += 3) {
    const dx = (j: number) => v.getX(i + j) - v.getX(i), dz = (j: number) => v.getZ(i + j) - v.getZ(i);
    assert(dz(1) * dx(2) - dx(1) * dz(2) > 0, 'umgeschlagenes Band');
  }
});

test('Manning-Strickler, Erhaltung des Abflusses und ballistische Fallstrecken', () => {
  const { tempo, tiefe } = normalabfluss(plan.abfluss, 3.2, plan.beckengefaelle);
  const radius = 3.2 * tiefe / (3.2 + 2 * tiefe);
  nahe(tempo * Math.hypot(1, plan.beckengefaelle), radius ** (2 / 3) * Math.sqrt(plan.beckengefaelle) / .045);
  assert.throws(() => normalabfluss(plan.abfluss, 3, 0));
  let y = Infinity;
  for (const p of bach.reihe) {
    assert(p.pegel < y && p.pegel > boden(p.x, p.z));
    nahe(2 * p.halb * p.tiefe * p.tempo, plan.abfluss);
    y = p.pegel;
  }
  nahe(y, bach.unten);
  for (const f of bach.faelle) {
    const a = bach.punkt(f.s), b = bach.punkt(f.fuss);
    nahe(f.krone - f.ziel, 9.81 * f.dauer ** 2 / 2);
    nahe(Math.hypot(a.x - b.x, a.z - b.z), a.tempo * f.dauer);
    nahe(a.tempo ** 2, 9.81 * a.tiefe);
    assert(a.tempo > tempo);
    const p = bach.punkt((f.s + f.fuss) / 2);
    nahe(p.x, (a.x + b.x) / 2); nahe(p.z, (a.z + b.z) / 2);
    nahe(p.tempo ** 2, a.tempo ** 2 + 2 * 9.81 * (a.pegel - p.pegel));
  }
});

test('Beide Scharten und das Becken führen im gezeichneten Netz zusammen den ganzen Abfluss', () => {
  const lauf = wasser.getAttribute('wasserlauf'), pos = wasser.getAttribute('position');
  for (let i = 0; i < bach.reihe.length - 1; i++) {
    const p = bach.reihe[i], fall = p.flug && bach.faelle.find(f => f.s <= p.s && p.s < f.fuss);
    let fluss = 0;
    for (let j = 0; j < 8; j++) {
      const a = i * 48 + j * 6, b = a + 1;
      // Projektion senkrecht zur Strömung, nicht die schräge Länge der Lippe.
      const breite = (pos.getX(b)-pos.getX(a))*p.nx + (pos.getZ(b)-pos.getZ(a))*p.nz;
      const tempo = Math.hypot(lauf.getX(a), lauf.getY(a), 9.81 * p.zeit);
      assert(breite > 0 && pos.getY(a + 2) < pos.getY(a));
      fluss += breite * tempo * (lauf.getZ(a) + lauf.getZ(b)) / 2;
      if (fall) {
        assert.equal(lauf.getZ(a) === 0, j === 4 + fall.fels);
        const dt = (bach.reihe[i + 1].s - p.s) / fall.tempo;
        nahe(pos.getX(a + 2) - pos.getX(a), lauf.getX(a) * dt, .0001);
        nahe(pos.getZ(a + 2) - pos.getZ(a), lauf.getY(a) * dt, .0001);
      }
    }
    nahe(fluss, plan.abfluss, .0001);
  }
});

test('Felsnasen, Pegel und Spritzer folgen derselben geknickten Lippe', () => {
  const { fels, gischt } = uferlagen(bach, boden);
  for (const f of bach.faelle) {
    const p = bach.punkt(f.s);
    const nase = querpunkt(p, f.breite * f.fels / 8);
    assert(fels.some(k => Math.hypot(k.x - nase.x, k.z - nase.z) < .001 && k.y > f.krone));
    const rand = [-1, 1].map(u => querpunkt(p, p.halb * u));
    assert(Math.hypot(rand[0].x + rand[1].x - 2*p.x, rand[0].z + rand[1].z - 2*p.z) > .05);
    for (const s of [f.s, (f.s + f.fuss)/2, f.fuss]) {
      const q = bach.punkt(s);
      for (let j = -4; j <= 4; j++) {
        const { x, z } = querpunkt(q, q.halb * j / 4);
        const profil = bach.profil(x, z)!;
        nahe(profil.s, s);
        nahe(profil.pegel, q.pegel, .006); // Lineare Sehne der Wurfparabel
      }
    }
    for (const t of gischt.filter(t => t.y === f.ziel)) {
      nahe(bach.profil(t.x, t.z)!.s, f.fuss);
      assert(t.y > boden(t.x, t.z));
    }
  }
});

test('Bodenkontakt, Furt, Waten und Ausstieg an beiden Ufern', () => {
  const netz = baueKachelGeometrie(feld, kachel, 0, undefined, true);
  const lot = indiziere(netz, 1);
  const lagen = uferlagen(bach, boden);
  assert.deepEqual(lagen, uferlagen(bach, boden));
  assert(lagen.farn.length && lagen.kies.length && lagen.fels.length);
  assert(lagen.kraut.length && lagen.seggen.length && lagen.wurzeln.length);
  assert(netz.getAttribute('bachkies').array.some(k => k < 0));
  for (const w of lagen.wurzeln) {
    assert(w.a.y < boden(w.a.x,w.a.z) || w.b.y < boden(w.b.x,w.b.z));
  }
  for (const p of [...lagen.kies, ...lagen.fels, ...lagen.farn, ...lagen.kraut, ...lagen.seggen]) {
    const y = lot(p.x, p.z, -Infinity);
    nahe(y, boden(p.x, p.z), .001);
    if ('hoch' in p) assert(p.y > y && p.y - p.hoch < y);
    else assert(p.y <= y && p.y > y - .04);
  }
  for (const h of lagen.holz) for (const p of [h.a, h.b])
    assert(Math.abs(p.y - lot(p.x, p.z, -Infinity)) < h.radius * .8);
  const o = new Object3D(), tritt = trittflaeche(feld);
  const netze = lagen.fels.map((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.dreh, 0);
    o.scale.set(p.breit, p.hoch, p.tief); o.updateMatrix();
    return trittnetz(formen[felsart(p.breit,i)], o.matrix);
  });
  for (const { a, b, radius } of lagen.holz) {
    const v = new Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    o.position.set(a.x, a.y, a.z).addScaledVector(v, .5);
    o.scale.set(radius, v.length(), radius);
    o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v.normalize());
    o.updateMatrix();
    const stammnetz = trittnetz(stamm, o.matrix);
    netze.push(stammnetz);
    const pos = stammnetz.getAttribute('position');
    for (const seite of [-1,1]) {
      let unten = Infinity, oben = -Infinity;
      for (let i=0; i<pos.count; i++) {
        if (stamm.getAttribute('position').getY(i)*seite < .4) continue;
        const h = pos.getY(i) - boden(pos.getX(i),pos.getZ(i));
        unten = Math.min(unten,h); oben = Math.max(oben,h);
      }
      assert(unten < 0 && oben > 0, 'Bruchstamm ohne Bodenanschluss');
    }
  }
  for (const [i,f] of lagen.fels.entries()) {
    const pos = netze[i].getAttribute('position');
    let kontakt = false;
    for (let j = 0; j < pos.count && !kontakt; j++) {
      kontakt = pos.getY(j) <= boden(pos.getX(j),pos.getZ(j));
    }
    assert(kontakt, 'Fels schwebt bei ' + f.x + ', ' + f.z);
  }
  const abmelden = tritt.anmelden(netze, true);
  for (const p of lagen.fels) assert(tritt.hoehe(p.x, p.z) > boden(p.x, p.z));
  const { a, b } = lagen.holz.at(-1)!;
  assert(tritt.hoehe((a.x + b.x) / 2, (a.z + b.z) / 2) > (a.y + b.y) / 2);
  const nah = baueNahwasser('oental', feld, raster)!;
  const karte = new Map<string, typeof wasser | null>(raster.map(k => [k.ix + ':' + k.iz, null]));
  const faelle = new Map(karte);
  karte.set('45:41', wasser);
  nah.zeige(karte, faelle);
  for (const p of bach.reihe) {
    const y = boden(p.x, p.z), w = nah.messe(p.x, p.z, y)!;
    assert(w.watTiefe < SCHWIMMEN_AB);
    if (p.flug && p.zeit > .02) nahe(w.watTiefe, Math.max(0, p.watpegel - y), .001);
    if (!p.flug && p.s > 1 && p.s < bach.laenge - 1) nahe(w.pegelY!, p.pegel, .001);
  }
  const furt = bach.punkt((plan.furt[0] + plan.furt[1]) / 2);
  assert(feld.wasserTiefe(furt.x, furt.z) >= WATEN_AB);
  for (const p of [furt, bach.punkt(20), bach.punkt(27)]) for (const seite of [-1, 1]) {
    const h = (q: number) => tritt.hoehe(p.x + seite * q * p.nx, p.z + seite * q * p.nz);
    for (let q = 0; q < 2.8; q += .1) {
      const stufe = h(q + 1.4) - h(q);
      assert(stufe / 1.4 <= STEIGUNG_MAX || wandVoraus(false, stufe / 1.4, stufe));
    }
  }
  abmelden();
  for (const p of lagen.fels) nahe(tritt.hoehe(p.x, p.z), boden(p.x, p.z));
  assert(fallrauschen(bach, furt) > fallrauschen(bach, { x: 907, z: 700 }));
  assert.equal(fallrauschen(bach, { x: 0, z: 0 }), 0);
});

test('Wasserprogramm bindet Reisezeit, Luft und Aufprall nur im Bachband ein', () => {
  const m = baueWasserMaterial(false, false, 'band');
  const shader = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(shader, null!);
  assert.match(shader.fragmentShader, /bool kaskade/);
  assert.doesNotMatch(shader.fragmentShader, /uFlocken|uSchauer|tropfenring|uBachHub/);
  assert.match(shader.fragmentShader, /float luft =/);
  assert.match(shader.fragmentShader, /float ring =/);
  assert.match(shader.fragmentShader, /outgoingLight = glanz.*\+ diffus/);
  assert.match(shader.fragmentShader, /phase = vBand.y - zeit/);
  assert.match(shader.fragmentShader, /spurlicht\*exp\(-alter\)/);
  assert.match(shader.vertexShader, /vBachwirbel = bachwirbel/);
  assert.match(shader.fragmentShader, /bachwelle = felswasser/);
  assert.match(shader.fragmentShader, /max\(0\.,ab\)-phase\*normaltempo/);
  assert.doesNotMatch(shader.fragmentShader, /zeit\*tempoWasser\*\(5\.6\/3\.8\)/);
  assert.match(shader.fragmentShader, /einschlag,schaum\*walze/);
  assert.match(shader.fragmentShader, /dicke \+ weg/);
  assert.match(shader.fragmentShader, /radiance \*= mix.*spiegelWelt\.y/);
  assert(shader.fragmentShader.includes('exp(-' + plan.extinktion.toFixed(4) + '*lichtweg)'));
  // Schlick und Snellius wie im Programm. Grenzen für klares Wasser
  // ohne Luftblasen, mit senkrechtem Hinweg des Grundlichts.
  const durchlass = (d: number, cos: number) => {
    const n = (m as MeshPhysicalMaterial).ior;
    const f0 = ((n-1)/(n+1))**2;
    const f = f0 + (1-f0)*(1-cos)**5;
    const weg = d + d/Math.sqrt(1-(1-cos*cos)/(n*n));
    return (1-f)*Math.exp(-plan.extinktion*weg);
  };
  nahe(durchlass(0,1), 1-((1.333-1)/(1.333+1))**2);
  nahe(durchlass(.45,0),0);
  assert(durchlass(.05,1) > .7 && durchlass(.45,1) < .15);
  assert.match(shader.fragmentShader, /strahlkern\*mix/);
  assert.equal(shader.uniforms.zeit, m.userData.zeit);
  m.dispose();
  for (const material of [baueWasserMaterial(true), baueWasserMaterial(false, false, 'weiher')]) {
    const s = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
    material.onBeforeCompile(s, null!);
    assert.doesNotMatch(s.fragmentShader, /kaskade/);
    material.dispose();
  }
});

test('Das Band trägt je Fall Flugzeit und ab dem Einschlag eine eigene, zunehmende Schaumzeit', () => {
  const uv = wasser.getAttribute('uv'), lauf = wasser.getAttribute('wasserlauf');
  const pos = wasser.getAttribute('position');
  let faelle = 0, kolke = 0;
  // Je Abschnitt acht Querstreifen mit je zwei Dreiecken. Die beiden
  // Seiten derselben Naht brauchen verschiedene Uhren.
  for (let i = 1; i < bach.reihe.length; i++) {
    const a = bach.reihe[i - 1], b = bach.reihe[i];
    const v = (i - 1) * 48 + 24;
    nahe(pos.getY(v), a.pegel, .00001);
    nahe(uv.getY(v), a.alter, .00001);
    const dt = uv.getY(v + 2) - uv.getY(v);
    assert(dt > 0);
    if (a.flug) {
      if (a.zeit === 0) faelle++;
      nahe(dt * a.horizontal, b.s - a.s, .00001);
      nahe(lauf.getW(v), 4 + a.zeit / bach.faelle[faelle - 1].dauer, .00001);
      if (!b.flug) nahe(lauf.getW(v + 2), 5, .00001);
    } else {
      if (a.distanz === 0) {
        kolke++;
        nahe(uv.getY(v), 0);
        nahe(lauf.getW(v), 6);
      }
      nahe(dt * (a.horizontal + b.horizontal) / 2, b.s - a.s, .00001);
      if (kolke) assert(lauf.getW(v + 2) > lauf.getW(v));
    }
  }
  assert.equal(faelle, plan.stufen.length);
  assert.equal(kolke, faelle);
});

test('Spritzer landen im Wasser, ihre Startenergie kommt aus dem Fall', () => {
  const { gischt } = uferlagen(bach, boden);
  for (const f of bach.faelle) {
    const tropfen = gischt.filter(t => t.y === f.ziel);
    assert(tropfen.length > 0);
    for (const t of tropfen) {
      const { vx, vy, vz, dauer } = t;
      assert(vy**2/(2*9.81) <= plan.spritzhoehe + 1e-8);
      assert(vy > 0 && vx*vx + vy*vy + vz*vz < f.tempo**2 + 2*9.81*(f.krone-f.ziel));
      const x = t.x + vx*dauer, z = t.z + vz*dauer;
      const p = bach.profil(x, z)!;
      assert(p.rand < 0 && p.pegel > boden(x, z));
      nahe(t.y + vy*dauer - 9.81*dauer*dauer/2, p.pegel, .001);
    }
  }
});

test('Querholz überbrückt das Becken, die Äste sitzen im Stamm und das Gras weicht am Rand', () => {
  const { holz, aeste } = uferlagen(bach, boden);
  const { a, b, radius } = holz.at(-1)!;
  const punkt = (p: typeof a) => new Vector3(p.x, p.y, p.z);
  const achse = punkt(b).sub(punkt(a));
  assert(a.y + 1 < b.y && a.z > b.z + 1);
  assert(aeste.length > 0);
  for (const ast of aeste) {
    const v = punkt(ast.a).sub(punkt(a));
    const t = v.dot(achse) / achse.lengthSq();
    assert(t > 0 && t < 1);
    nahe(v.addScaledVector(achse, -t).length(), 0);
  }
  for (let j = 0; j <= 20; j++) {
    const p = punkt(a).lerp(punkt(b), j / 20);
    const profil = bach.profil(p.x, p.z)!;
    if (j === 0 || j === 20) assert(profil.rand > 0);
    if (j === 10) assert(profil.rand < -1);
    if (profil.rand < 0) assert(p.y - radius > profil.pegel);
  }
  for (const p of bach.reihe) {
    assert(bach.hochgrasGesperrt(p.x, p.z));
    for (const seite of [-1, 1]) {
      const q = seite * (p.halb + plan.kiessaum);
      assert(bach.hochgrasGesperrt(p.x + q*p.nx, p.z + q*p.nz));
    }
  }
  assert(!bach.hochgrasGesperrt(907, 672));
  const becken = bach.punkt(19);
  for (const seite of [-1, 1]) for (const ab of [-.05, .05]) {
    const { x, z } = querpunkt(becken, seite * (becken.halb + plan.hochgrasAb + ab));
    assert.equal(bach.hochgrasGesperrt(x, z), ab < 0);
  }
});

test('Bugwellen liegen auf den Rauschsteinen und übernehmen die Fallhöhe des eigenen Kolks', () => {
  const wirbel = wasser.getAttribute('bachwirbel'), { fels } = uferlagen(bach,boden);
  assert.equal(wirbel.count, wasser.getAttribute('position').count);
  assert.equal(bach.bloecke.filter(Boolean).length,plan.rauschsteine.length);
  for (const [k, f] of bach.faelle.entries()) {
    const block = bach.bloecke[k];
    const start = bach.reihe.findIndex(p => p.s === f.fuss);
    const ende = bach.reihe.findIndex(p => p.s === (bach.faelle[k+1]?.s ?? bach.laenge));
    assert(start >= 0 && ende > start);
    if (block) {
      const stein = fels.find(p => p.x === block.x && p.z === block.z)!;
      nahe(stein.breit, 2*block.radius);
      assert(stein.y > block.pegel && stein.y-stein.hoch < boden(stein.x, stein.z));
    }
    for (let i = start*48; i < ende*48; i++) {
      nahe(wirbel.getW(i),f.krone-f.ziel,.00001);
      nahe(wirbel.getZ(i),block?.radius ?? 0,.00001);
      if (block) {
        nahe(wirbel.getX(i),block.x,.0001);
        nahe(wirbel.getY(i),block.z,.0001);
      }
    }
  }
});

test('Die Wellenkämme am Stein behalten ihren Abstand auch nach langer Laufzeit', () => {
  const normal = normalabfluss(plan.abfluss,plan.beckenbreite,plan.beckengefaelle).tempo;
  for (const block of bach.bloecke) {
    if (!block) continue;
    const nah = bach.reihe.filter(p => !p.flug && p.s >= block.s && p.s <= block.s + 2*block.radius);
    assert(nah.length >= 2);
    const phase = (p: typeof nah[number], zeit: number) => {
      const ab = Math.max(0,(p.x-block.x)*p.nz - (p.z-block.z)*p.nx);
      const uhr = (ab-(p.alter-zeit)*normal)*(5.6/3.8);
      return 5.6*ab - 3.8*uhr;
    };
    for (const p of nah) {
      const a = nah[0];
      nahe(phase(p,3600)-phase(a,3600),phase(p,0)-phase(a,0));
      nahe(phase(p,p.alter-a.alter),phase(a,0));
    }
  }
});

test('Hangbank hält den Blick auf die mittleren Kolke frei und trägt die kurzen Halme', () => {
  // Schrägblick als geometrische Probe, ohne Kamerakollision, Pflanzen oder Fels.
  const gier = -.55, arm = GROESSE.kameraAbstand;
  const x = 907 + arm*Math.cos(NEIGUNG_START)*Math.sin(gier);
  const z = 672 + arm*Math.cos(NEIGUNG_START)*Math.cos(gier);
  const y = boden(907,672) + GROESSE.kameraBlickHoehe + arm*Math.sin(NEIGUNG_START);
  for (const s of [9,11,15]) {
    const p = bach.punkt(s);
    for (let j = 1; j <= 100; j++) {
      const t = j/100;
      assert(boden(x+t*(p.x-x), z+t*(p.z-z)) < y+t*(p.pegel-y), 'Boden vor Kolk bei ' + s);
    }
    const hang = querpunkt(p,p.halb + .75);
    nahe(boden(hang.x,hang.z)-p.pegel,.75*plan.banksteigung,.025);
    for (const seite of [-1,1]) {
      const q = querpunkt(p,seite*(p.halb + (plan.hochgrasAb+plan.hanggrasAb)/2));
      assert.equal(bach.hochgrasGesperrt(q.x,q.z),seite > 0);
    }
  }
});

test('Auch geneigte Farn- und Seggenfüße greifen an beiden Ufern in den Boden', async () => {
  const lagen = uferlagen(bach,boden);
  const farn = wildbachfarn(await modell('farn_scan_a'));
  for (const [form, liste, grenze] of [[farn,lagen.farn,0],[seggenbult(false),lagen.seggen,-.08]] as const) {
    const netz = new InstancedMesh(form,undefined,liste.length);
    const matrix = new Matrix4(), punkt = new Vector3(), v = form.getAttribute('position');
    verankereUferpflanzen(netz,liste,grenze,boden);
    for (const seite of [-1,1]) assert(liste.some(p => p.nx*seite > 0));
    liste.forEach((_,i) => {
      netz.getMatrixAt(i,matrix);
      let wurzeln = 0, frei = 0;
      for (let j = 0; j < v.count; j++) {
        punkt.fromBufferAttribute(v,j).applyMatrix4(matrix);
        const hoehe = punkt.y-boden(punkt.x,punkt.z);
        if (v.getY(j) <= grenze) {
          assert(hoehe < -.007);
          wurzeln++;
        } else if (hoehe > 0) frei++;
      }
      assert(wurzeln && frei, 'Pflanze ohne Wurzeln oder ganz verschüttet');
    });
    netz.dispose();
    form.dispose();
  }
});
