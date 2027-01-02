/** D1786: das Betonwehr nach seinen zwei Zielbildern (`?flut=1&wehrziel=1`): Schalter, freier Durchlass, Rücken frei, gleiche Trefferkörper, Strahlen nur hinten, Aufwand. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Box3, Matrix4, SkinnedMesh, Vector3, type BufferGeometry } from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { endhoehe, treibholz, treibholzSperren, treibplatte } = await import('../src/world/treibholz.js'), { baueWehr } = await import('../src/world/wehrbau.js');
const { AUSTRITT, baueWehrziel, tropfenfeld, schuetzwinde, Zielnetz } = await import('../src/world/wehrziel.js'), { welslager, WELSFELD } = await import('../src/world/welslang.js'), { lade } = await import('./tierlader.js'), { landschaftsStrauchGeometrie } = await import('../src/world/hofstrauch.js'), { STRAUCH_BEGINN, STRAUCHARTEN } = await import('../src/world/straucharten.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, W = becken.plan.wehr!, Z = W.ziel!, X = becken.plan.damm.linie[0]![0], halb = W.weite / 2, boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);
const ziel = baueWehrziel(feld)!, alt = baueWehr(feld)!, mitte = [...W.felder].sort((a, b) => a - b)[1]!, decke = S + Z.steg + .28;
const ecken = (g: BufferGeometry) => { const p = g.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i)); };
const beton = ecken(ziel.beton), stahl = ecken(ziel.stahl);

test('Der Schalter ist ohne Angabe aus und braucht Flut und Betonwehr', () => {
  const an = (q: string) => spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `globalThis.location=new URL('http://localhost/?region=oental&weltlook=1${q}');const m=await import('./src/world/echt.ts');console.log((m.default??m).WEHRZIEL_AN)`], { encoding: 'utf8' }).stdout.trim();
  assert.deepEqual(['&flut=1', '&flut=1&wehrziel=1', '&wehrziel=1', '&flut=1&wehr=0&wehrziel=1'].map(an), ['false', 'true', 'false', 'false']);
});

test('Kein Beton im Durchlass, die Mauer steckt im Boden, der Pfeilerfuss bricht nur nach innen aus', () => {
  for (let i = 0; i < beton.length; i += 3) { const [a, b, c] = beton.slice(i, i + 3) as [Vector3, Vector3, Vector3], z = (a.z + b.z + c.z) / 3; assert(!(W.felder.some(m => Math.abs(z - m) < halb - .01) && Math.min(a.y, b.y, c.y) < S + .3), `Beton im Durchlass bei ${z.toFixed(2)}`); }
  for (let z = W.nord + .1; z < W.sued; z += .5) { const unten = Math.min(...beton.filter(p => Math.abs(p.z - z) < 5.5).map(p => p.y)); for (const ab of [-W.dick / 2, W.dick / 2]) assert(boden(X + ab, z) > unten, `Luft unter der Mauer bei z ${z}`); }
  const bruch = ziel.beton.getAttribute('bruch'); let tief = 0; for (let i = 0; i < bruch.count; i++) if (bruch.getX(i) > .3 && bruch.getX(i) < 2.5 /* 3 ist Moos auf der Krone */) { tief++; assert(beton[i]!.x > X + .5 && beton[i]!.y < S, 'freier Zuschlag auf der Seeseite'); } assert(tief > 100, 'Der Fuss ist nicht ausgespült');
});

test('D1847: Die Ausbruchkante steht über Kies und Wasser, Zuschlag an allen vier Köpfen', async () => {
  const baum = await lade('../props/baum-jungmoorbirke-0-mittel');
  const stamm = baum.scene.getObjectByProperty('isMesh',true) as SkinnedMesh;
  assert.equal(ziel.birken.length,3);
  assert(stamm.geometry.index!.count/3<=1230);
  const box = new Box3().setFromObject(baum.scene,true);
  for (const m of ziel.birken) {
    const o = new Vector3().setFromMatrixPosition(m);
    assert(o.y+box.min.y*m.elements[5]!/4.51<ziel.deck && Math.abs(o.z-mitte)>halb);
  }
  const {pestwurzblatt,wehrEfeu,blattgruppen}=await import('../src/world/wehrziel.js');
  const {wilderEfeu}=await import('../src/world/wildefeu.js');
  const wand=wehrEfeu(feld)!;
  let spitze=0;
  wilderEfeu(wand,k=>{spitze=Math.max(spitze,k.ort[1]);});
  assert(spitze>wand.oeffnungen[0]!.y0 && spitze<=wand.traufe);
  assert(ziel.brombeeren.every(m=>Math.abs(m.elements[13]!-boden(m.elements[12]!,m.elements[14]!))<.001));
  const blatt=pestwurzblatt();
  blatt.computeBoundingBox();
  assert.equal(blatt.boundingBox!.min.y,0);
  assert(blatt.boundingBox!.max.y>.9 && blatt.boundingBox!.max.y<1.1);
  const { scene } = await lade('../props/kraut_scan_hof');
  scene.updateMatrixWorld(true);
  for (const g of blattgruppen(scene.getObjectByName('kraut_a_nah') as SkinnedMesh,scene.getObjectByName('nessel_a_nah') as SkinnedMesh)) {
    g.computeBoundingBox();
    assert(Math.abs(g.boundingBox!.max.y-1)<.001);
    assert(g.getAttribute('normal').array.every(Number.isFinite));
  }
  for (const name of ['kraut_a_nah','nessel_a_nah']) {
    const pflanze = scene.getObjectByName(name)!;
    const g = (pflanze as SkinnedMesh).geometry;
    assert(Math.max(...g.index!.array.slice(0,g.index!.count/3)) < g.getAttribute('position').count/3);
    assert(new Box3().setFromObject(pflanze,true).getSize(new Vector3()).y>1);
  }
  for (const ufer of [-1,1]) {
    const hier = (m:Matrix4)=>(m.elements[14]!-859)*ufer>0;
    const zahl = ziel.uferkraut.filter(hier).length*(ufer>0 ? 1 : 2)
      +ziel.farne.filter(hier).length+ziel.brombeeren.filter(hier).length;
    assert(zahl>=25 && zahl<=40);
  }
  const marke = ziel.steine.getAttribute('bruch'), korn = ecken(ziel.steine);
  const ab = (W.weite+W.pfeiler)/2;
  for (const z of new Set(W.felder.flatMap(m => [m-ab,m+ab]))) {
    const x = X+2.5, grund = boden(x,z);
    const wunde = korn.filter((p,i) => marke.getX(i) === 1 && Math.abs(p.z-z)<.7 && p.x>x-.35);
    const oben = Math.max(...wunde.map(p=>p.y));
    assert(oben-grund-feld.wasserTiefe(x,z)>1.0 && oben-grund<=1.45);
    assert(wunde.some(p=>x-p.x>.10 && x-p.x<=.25));
    assert(wunde.length>1800);
    for (const seite of [-1,1]) assert(korn.filter(p=>p.x<x-.35 && (p.z-z)*seite>.45 && (p.z-z)*seite<.81 && p.y>grund).length>350);
    const lippe = korn.filter((p,i)=>marke.getX(i)===4 && Math.abs(p.z-z)<.81).map(p=>p.y);
    const versatz = Math.max(...lippe)-Math.min(...lippe);
    assert(versatz>=.20 && versatz<=.40,`Lippe bei ${z} um ${versatz} m versetzt`);
  }
  assert.equal(ziel.uferkraut.length,Z.umgebung.steine.pestwurz.length+Z.umgebung.steine.kraut.length);
  for (const m of ziel.uferkraut) {
    const p = new Vector3().setFromMatrixPosition(m);
    assert(Math.abs(p.y-boden(p.x,p.z))<.001);
  }
});

test('Trefferkörper bleiben: Sperren wie ohne Schalter, tiefes neues Holz liegt am alten Verhau', () => {
  assert.deepEqual(ziel.sperren, alt.sperren);
  const vorher = treibholz(feld, WELSFELD), jetzt = treibholz(feld, WELSFELD, true), lage = (h: (typeof jetzt)[number]) => JSON.stringify([h.art, h.a, h.b, h.r, h.rolle]), alte = new Set(vorher.map(lage)), neu = jetzt.filter(h => !alte.has(lage(h))), fehlt = vorher.filter(h => !jetzt.some(j => lage(j) === lage(h)));
  assert(fehlt.length > 20 && fehlt.every(h => W.felder.some(m => m !== mitte && Math.abs((h.a[2] + h.b[2]) / 2 - m) < halb) && Math.max(h.a[0], h.b[0]) > X), 'Es fehlt nur Holz aus den äusseren Feldern'); // D1788: im Bild weniger waagerechte Stämme, die Sperren bleiben
  assert(neu.some(h => h.art === 'wurzel') && !neu.some(h => Math.abs(h.a[2] - mitte) < halb));
  const fest = treibholzSperren(feld, vorher);
  const pfosten = Z.umgebung.pfosten.stehend, istPfosten = (h: (typeof neu)[number]) => pfosten.some(([x, z]) => Math.hypot((h.a[0] + h.b[0]) / 2 - x, (h.a[2] + h.b[2]) / 2 - z) < .3); assert.equal(neu.filter(istPfosten).length, pfosten.length);
  for (const h of neu) if ((h.art === 'bruch' || h.art === 'moder') && !istPfosten(h)) for (let t = 0; t <= 1; t += .1) { const p = h.a.map((v, i) => v + (h.b[i]! - v) * t) as [number, number, number]; if (p[1] - h.r > boden(p[0], p[2]) + 1.9) continue; assert(fest.some(([x, z, r]) => Math.hypot(x - p[0], z - p[2]) < r + h.r + .55), `Stamm steht ohne Sperre im Weg bei ${p.map(v => v.toFixed(1))}`); }
});

test('Gatter und Dachstück liegen auf dem gesperrten Verhau und sinken als Ganzes, bis sie aufliegen', () => {
  const fest = treibholzSperren(feld, treibholz(feld, WELSFELD)), latten = treibholz(feld, WELSFELD, true).slice(-13), tiefe = becken.plan.auslauf!.tiefe;
  for (const [art, teile] of [['gatter', latten.slice(0, 8)], ['dach', latten.slice(8)]] as const) {
    const { sinkt } = treibplatte(feld, art)!; assert(sinkt > .2 && sinkt < tiefe, `${art} sinkt ${sinkt}`);
    for (const h of teile) for (const [p, r] of [[h.a, h.ruht[0]], [h.b, h.ruht[1]]] as const) {
      assert(p[0] < X - W.dick / 2 && Math.abs(p[2] - mitte) > halb, `${art} ragt in die Mauer oder ins mittlere Feld`);
      assert(fest.some(([x, z, q]) => Math.hypot(x - p[0], z - p[2]) < q + 1), `${art} liegt ausserhalb des Verhaus`);
      for (const t of [.4, 1.2, tiefe]) { const y = endhoehe(p[1], Math.min(t, becken.senkbar(p[0], p[2])), boden(p[0], p[2]), r); assert(Math.abs(p[1] - y - Math.min(t, sinkt)) < .02, `${art} verbiegt sich bei ${t} m um ${(p[1] - y - Math.min(t, sinkt)).toFixed(3)}`); }
    }
  }
  assert.equal(ziel.dachsinkt, treibplatte(feld, 'dach')!.sinkt);
});

test('Mittleres Feld frei für den Flussvater: Tafel über seinem Rücken, unter dem gebrochenen Steg', async () => {
  assert(!treibholz(feld, WELSFELD, true).some(h => h.a[0] > X && Math.abs(h.a[2] - mitte) < halb - .1 && Math.abs(h.b[2] - mitte) < halb));
  const ort = welslager(feld)!, { scene } = await lade('flussvater-lang'); scene.updateMatrixWorld(true); const haut = scene.getObjectByName('Haut') as SkinnedMesh, v = new Vector3(), n = haut.geometry.getAttribute('position').count;
  for (let i = 0; i < n; i++) { haut.getVertexPosition(i, v).applyMatrix4(haut.matrixWorld); if (Math.abs(v.x + .28) > .35) continue; const y = ort[1] + v.y, luft = ziel.unterkante(ort[2] + v.z) - y; assert(luft > .1, `Die Tafel steckt bei z ${(ort[2] + v.z).toFixed(1)} im Rücken: ${luft.toFixed(2)} m`); }
  assert(S + Z.tafelmitte.unten + Z.tafelmitte.hoch + Z.tafelmitte.kipp / 2 < decke, 'Die Tafel ragt über den Steg');
  // Maße für das Tier: Unterkante bei 48,5, lichte Breite zwischen den Führungen, nichts hängt tiefer als die Tafel.
  assert(Math.abs(ziel.unterkante(mitte) - 48.5) < .01 && Math.abs(ziel.unterkante(mitte + 2.6) - 48.4) < .01 && Math.abs(ziel.unterkante(mitte - 2.6) - 48.6) < .01);
  for (const p of [...beton, ...stahl]) if (Math.abs(p.z - mitte) < 2.59 && p.y > S + .3) assert(p.y > ziel.unterkante(p.z) - .01, `Etwas hängt ins Feld: ${p.x.toFixed(2)}/${p.y.toFixed(2)}/${p.z.toFixed(2)}`);
});

test('Strahlen: Tempo aus der Wasserhöhe, Austritt in einer Lücke, freie Bahn bis auf Bach oder Kies; nach dem Auslaufen liegt jeder Austritt trocken', () => {
  const druck = ziel.strahl.filter(s => !s.stamm), schleier = ziel.strahl.filter(s => s.stamm); assert(druck.filter(s => s.breit > .05).length <= 20 && druck.filter(s => s.breit < .05).length >= 16 && schleier.length >= 14 && ziel.strahl.length < 90, `${druck.length} Strahlen, ${schleier.length} Schleier`); const rest = S - becken.plan.auslauf!.tiefe, staemme = treibholz(feld, WELSFELD, true).filter(h => h.bricht && (h.art === 'bruch' || h.art === 'moder'));
  for (const { von, nach, v, zeit, stamm, trifft } of ziel.strahl) {
    assert(von[0] > .35 && nach[0] > von[0] + (stamm ? .03 : .5)); assert(von[1] < S - .1 && (stamm || von[1] > rest), `Austritt ${von[1]}`); assert(Math.abs(von[2] - mitte) > halb && Math.abs(nach[2] - mitte) > halb);
    // Am Stamm treibt nur das Gefälle: langsamer als jeder Strahl, und bergab.
    if (stamm) { assert(Math.hypot(...v) < 1.5 && stamm[0]![1] >= von[1] - 1e-6 && stamm[0]![1] < S); } else assert(Math.abs(Math.hypot(...v) - AUSTRITT * Math.sqrt(2 * 9.81 * (S - von[1]))) < 1e-9, 'Torricelli mit Beiwert');
    if (!trifft) { const g = boden(X + nach[0], nach[2]), t = feld.wasserTiefe(X + nach[0], nach[2]); assert(nach[1] > g - .12 && nach[1] < g + t + .03, `endet bei ${nach[1]}, Boden ${g}, Wasser ${t}`); }
    for (let u = 0; u < zeit; u += .03) { const p = [X + von[0] + v[0] * u, von[1] + v[1] * u - 4.905 * u * u, von[2] + v[2] * u]; for (const h of staemme) { const d = h.b.map((q, i) => q - h.a[i]!), k = Math.max(0, Math.min(1, d.reduce((s, q, i) => s + q * (p[i]! - h.a[i]!), 0) / d.reduce((s, q) => s + q * q, 0))); assert(Math.hypot(...d.map((q, i) => p[i]! - h.a[i]! - q * k)) > h.r, 'Ein Strahl schneidet einen Stamm'); } }
  }
  // Je Feld liegen die Austritte verschieden hoch, und tiefe springen schneller heraus.
  for (const m of W.felder) if (m !== mitte) { const y = druck.filter(s => Math.abs(s.von[2] - m) < halb).map(s => s.von[1]); assert(new Set(y.map(q => q.toFixed(2))).size >= 5 && Math.max(...y) - Math.min(...y) > .8, `Feld ${m}`); }
  const p = ziel.strahlen.getAttribute('position'); for (let i = 0; i < p.count; i++) assert(p.getX(i) > X + .35); assert(p.count / 3 < 1100, `${p.count / 3} Dreiecke`);
});

test('D1847: Durchfluss aus freien Lücken und Stauhöhe, an jeder Station Q = b·d·v', async () => {
  const { spaltfuellung, feldstrom } = await import('../src/world/flutpegel.js');
  const a = becken.plan.auslauf!, q = 3 * feldstrom(a, W.weite, 0);
  assert.equal(spaltfuellung(a, W.weite, q * 2), .5);
  assert.equal(spaltfuellung(a, W.weite, q / 2), 1);
  assert.equal(spaltfuellung(a, W.weite, 0), 0);
  const zufluss = ziel.strahl.filter(s => !s.folge);
  assert(zufluss.reduce((n, t) => n + t.strom, 0) <= q + 1e-8);
  const { normalabfluss } = await import('../src/engine/wasserphysik.js');
  const { STURZ } = await import('../src/world/wehrsturz.js');
  for (const [i, m] of W.felder.filter(z => z !== mitte).entries()) {
    const arm = zufluss.filter(s => Math.abs(s.von[2] - m) < halb), haupt = arm.filter(s => s.haupt);
    assert(haupt.length >= 2 && haupt.length <= 3);
    for (const s of haupt) {
      assert.equal(s.film?.length,3,'Filmanfang am Stamm');
      const pos = ziel.strahlen.getAttribute('position'), zug = ziel.strahlen.getAttribute('zug');
      const id = ziel.strahl.indexOf(s), uv = ziel.strahlen.getAttribute('uv');
      const breite = Array.from({ length: pos.count },(_,i) => i)
        .filter(i => Math.round(uv.getY(i)/3.7) === id && ziel.strahlen.getAttribute('lauf').getY(i)<.5)
        .map(i=>zug.getW(i));
      assert(Math.abs(breite[0]!-.60)<.001 && Math.abs(breite.at(-2)!-1.20)<.001);
      // Im letzten Dreieck liegt Ecke 2 am Aufprall, Ecke 3 wieder eine Reihe davor.
      const faecher = breite.at(-2)! / breite[0]!;
      assert(faecher >= 2 && faecher <= 3, `Breitenverhältnis ${faecher}`);
    }
    for (const s of haupt) assert(s.breit >= .4 && s.breit <= .900001 && s.v[0] > .9 * Math.hypot(...s.v));
    const strom = arm.reduce((n, s) => n + s.strom, 0);
    const { tiefe } = normalabfluss(strom, W.weite, STURZ.gefaelle);
    assert(Math.abs(W.weite * tiefe * ziel.ablauf[i]! - strom) < 1e-7);
  }
  const { schicht, zug, lauf, uv } = ziel.strahlen.attributes;
  for (let i = 0; i < lauf!.count; i++) {
    if (lauf!.getY(i) >= .5) continue;
    const s = ziel.strahl[Math.round(uv!.getY(i) / 3.7)]!;
    const v = Math.hypot(zug!.getX(i), zug!.getY(i), zug!.getZ(i));
    assert(Math.abs(s.strom - v * zug!.getW(i) * schicht!.getX(i)) < 1e-6);
  }
});

test('D1847: Dichte Fasern im Kern, Lücken am Rand und Ringe an Treffern im Bach', () => {
  const { breite, hoehe, daten, karte } = tropfenfeld();
  assert(daten.includes(0) && daten.includes(255), 'Lücken und volle Striche');
  // Dieselbe lineare Deckungskarte wie Farbe und Tiefe. Kern und
  // Rand jeder einzelnen Zeile, damit das Mittel keine Löcher verdeckt.
  for (let j = 0; j < hoehe; j++) {
    let kern = 0, faeden = 0, vorher = false;
    for (let i = 0; i < breite; i++) {
      const alpha = karte[2*(j*breite+i)+1]! / 255, x = Math.abs((i+.5)/breite-.5)*.8;
      if (alpha >= .7) {
        kern += .8 / breite;
        assert(alpha <= .85 && x <= .125);
      } else assert(alpha < .30 && x >= .075);
      const faden = alpha > .0 && alpha < .30;
      if (faden && !vorher) faeden++;
      vorher = faden;
    }
    assert(kern >= .15 && kern <= .25 && faeden >= 6 && faeden <= 12);
  }
  const {data,width,height} = ziel.grundkarte.image;
  assert(data && data.length===4*width*height);
  assert(data.some((v, i) => i % 4 === 1 && v !== 128));
  const nass = data.filter((v,i)=>i%4===2 && v>0);
  assert(nass.length>0 && nass.length<=.12*width*height);
  for (const z of [852,866]) {
    const k = 4*width*(z-847)*8;
    assert(data.slice(k-4*width*8,k+4*width*8).some((v,i)=>i%4===2 && v>0));
  }
  assert.equal(ziel.wellen.length, 8);
  for (let i = 0; i < 8; i += 2) {
    const x = ziel.wellen[i]!, z = ziel.wellen[i + 1]!;
    assert((i < 4 ? z > mitte : z < mitte) && feld.wasserTiefe(x, z) > .04);
    assert(ziel.strahl.some(s => !s.trifft && x === X + s.nach[0] && z === s.nach[2]));
    if (i % 4) assert(Math.hypot(x - ziel.wellen[i - 2]!, z - ziel.wellen[i - 1]!) > .6);
  }
});

test('D1847: Bahnen und Sprühfächer bleiben außerhalb der Mitte, Spritzer kosten höchstens die Aufprallenergie', () => {
  const netz = ziel.strahlen, p = netz.getAttribute('position'), zug = netz.getAttribute('zug'), lauf = netz.getAttribute('lauf');
  const quellen = ziel.strahl.filter(s => s.breit >= .06);
  const holz = quellen.filter(s => s.trifft), geteilt = new Map(holz.map(s => [s, new Set<number>()]));
  const jeArm = [0, 0];
  let nebel = 0, flaeche = 0, spitze = 0, tropfen = 0, breit = 0;
  for (let i = 0; i < p.count; i += 6) {
    const art = lauf.getY(i), breite = zug.getW(i), rand = Math.abs(p.getZ(i) - mitte) - halb;
    assert(breite > 0 && breite / 2 <= rand + .001);
    if (art < .5) {
      if (breite > .6) breit++;
      continue;
    }
    const s = quellen.find(({ nach, von }) => Math.abs(von[1] - lauf.getX(i)) < .001 &&
      Math.hypot(X + nach[0] - p.getX(i), nach[1] - p.getY(i), nach[2] - p.getZ(i)) < .001);
    assert.ok(s, 'Sprühwasser beginnt am Aufprall');
    if (art === 2) {
      const h = p.getY(i + 2) - p.getY(i);
      const energie = .5*Math.hypot(s.v[0],s.v[1]-9.81*s.zeit,s.v[2])**2;
      assert(s.haupt && !s.trifft && h>=1 && h<=2.001);
      assert(Math.abs(h-Math.min(2,.6*energie/9.81))<.001);
      flaeche += breite * h;
      const j = p.getZ(i) > mitte ? 0 : 1;
      jeArm[j] = jeArm[j]! + 1;
      nebel++;
    } else {
      const vx = zug.getX(i), vy = zug.getY(i), vz = zug.getZ(i), dauer = 2 * vy / 9.81;
      assert(vy > 0 && Math.abs(vz) * dauer + breite / 2 < rand);
      assert(Math.hypot(vx, vy, vz) <= Math.SQRT1_2 * Math.hypot(s.v[0], s.v[1] - 9.81 * s.zeit, s.v[2]) + .00001);
      assert(breite >= .003999 && breite <= .010001);
      if (s.trifft) geteilt.get(s)!.add(Math.sign(vz));
      spitze = Math.max(spitze, vy * vy / (2 * 9.81));
      tropfen++;
    }
  }
  assert(breit > 0 && spitze > .9 && spitze <= 1);
  assert(holz.length > 0);
  for (const seiten of geteilt.values()) assert(seiten.size === 1 && !seiten.has(0));
  assert(jeArm.every(n => n >= 2 && n <= 4));
  assert.equal(nebel, quellen.filter(s => s.haupt).length);
  assert.equal(tropfen, 3 * (quellen.length - holz.length) + 3 * nebel + holz.length);
  assert(flaeche < 12 * 2.3 * 1.3, 'Kleiner als die Untergrenze der zwölf alten Nebelflächen');
});

test('Stämme kreuz und quer: jeder liegt auf, keiner steckt in Pfeiler, Führung oder Tafel; in der Mauer bleibt kein altes Holz', async () => {
  const neu = treibholz(feld, WELSFELD, true).filter(h => h.bricht), staemme = neu.filter(h => h.art === 'bruch' || h.art === 'moder'), teller = neu.filter(h => h.art === 'wurzel'), punkt = (h: (typeof neu)[number], t: number) => h.a.map((v, i) => v + (h.b[i]! - v) * t) as [number, number, number];
  const abstand = (a: (typeof neu)[number], b: (typeof neu)[number]) => { let d = Infinity; for (let i = 0; i <= 40; i++) for (let k = 0; k <= 40; k++) { const p = punkt(a, i / 40), q = punkt(b, k / 40); d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } return d; };
  assert(teller.length >= 4); assert(staemme.filter(h => Math.abs(h.a[1] - h.b[1]) > .2 * Math.abs(h.a[2] - h.b[2])).length > staemme.length / 2, 'Die meisten liegen schräg');
  for (const h of staemme) {
    const m = W.felder[h.bricht!.feld]!, schraeg = Math.abs(h.a[1] - h.b[1]) / Math.hypot(h.a[0] - h.b[0], h.a[1] - h.b[1], h.a[2] - h.b[2]); let halt = 0;
    for (const p of [h.a, h.b]) { const wange = halb - Math.abs(p[2] - m) - h.r * schraeg; assert(wange > -.02, `Stamm ragt ${wange} m in die Wange`); assert(p[0] - h.r > X + .3, 'Stamm steckt in Führung, Pfropf oder Tafel'); if (wange < .1 || p[1] - h.r < boden(p[0], p[2]) + .15) halt++; }
    for (const n of neu) if (n !== h && n.bricht !== h.bricht && (n.art !== 'ast' && n.art !== 'stab')) { const d = h.r + (n.art === 'wurzel' ? n.r * .6 : n.r) - abstand(h, n); if (d > -.06) halt++; if (n.art !== 'wurzel') assert(d < .21, `Zwei Stämme stecken ${d.toFixed(2)} m ineinander`); }
    if (teller.some(n => n.bricht === h.bricht)) halt++; // Der Teller stützt sein Ende.
    assert(halt >= 2, `Stamm schwebt: ${h.a.map(v => v.toFixed(1))} → ${h.b.map(v => v.toFixed(1))}`);
  }
  for (const h of teller) { const m = W.felder[h.bricht!.feld]!, z = (h.a[2] + h.b[2]) / 2; assert(halb - Math.abs(z - m) > h.r, 'Wurzelteller steckt im Pfeiler'); assert(Math.min(h.a[0], h.b[0]) - h.r > X + .4); }
  const { uferholzLagen, inWehrmauer } = await import('../src/world/uferholz.js'), { zerlegeBaender } = await import('../src/world/baender.js'), fort = inWehrmauer(feld)!, alle = uferholzLagen(feld, zerlegeBaender(welt, feld).baeche).flatMap(g => g.teile.map(t => t.matrix));
  const raus = alle.filter(fort); assert(raus.length > 20 && raus.length < alle.length / 2, `${raus.length} von ${alle.length}`); assert(raus.every(q => Math.abs(q.elements[12]! - X) < 5 && q.elements[14]! > W.nord - 2 && q.elements[14]! < W.sued + 2));
});

test('Winde: ein Stammstück, dreimal aufgestellt, in der Mitte gesackt; Aufwand bleibt klein', () => {
  const n = new Zielnetz(0, 1.6); schuetzwinde(n, new Matrix4(), [-.4, 1.9]); const g = n.fertig(); g.computeBoundingBox(); assert(g.boundingBox!.max.y < 2.2 && g.boundingBox!.max.z - g.boundingBox!.min.z < 3.2);
  assert(Z.bruch.kipp > 5); // Der Sockel steht auf der Tafel, nicht in ihr.
  const w = Z.bruch.kipp * Math.PI / 180, fuss = [-.45, 1.55].map(z => decke - Z.bruch.winde - z * Math.sin(w) - ziel.unterkante(mitte - .95 + z) - Z.tafelmitte.hoch); assert(Math.min(...fuss) > -.03 && Math.min(...fuss) < .06, `Winde und Tafel: ${fuss}`);
  const gruen = ziel.bewuchs.map(({ art, lage }) => { const o = new Vector3().setFromMatrixPosition(lage); assert(art < 3 && Math.abs(o.z - mitte) > halb, 'Busch im mittleren Feld'); return landschaftsStrauchGeometrie(STRAUCH_BEGINN + art, 'fern').index!.count / 3; });
  assert.equal(STRAUCHARTEN[0]!.name, 'Hasel');
  // Das durchgehende Fußrelief zählt zusammen mit dem Geröll in wehrumgebung.test.
  const zahl = [ziel.beton, ziel.stahl, ziel.dach].reduce((s, q) => s + q.getAttribute('position').count / 3, 0) + gruen.reduce((s, n) => s + n, 0); assert(zahl < 11100 /* D1786, Farbrunde: davon rund 1500 für die Moospolster auf vier Pfeilern; D1788: rund 550 für Seitenmauer, Treppe und Geländer */, `${zahl} Dreiecke`);
  for (const q of [ziel.beton, ziel.stahl, ziel.steine, ziel.strahlen, ziel.dach]) for (const a of ['position', 'normal', 'uv']) for (const w of q.getAttribute(a).array) assert(Number.isFinite(w), a);
  assert(Math.min(...stahl.map(p => p.y)) > 40);
});

test('Steg 3,5 m über dem See; die Seitenmauer reicht hinauf, läuft zum Hang aus und lässt den Weg dahinter frei', () => {
  const r = (W.weite + W.pfeiler) / 2, innen = Math.max(...W.felder) + r + W.pfeiler / 2, { stufen, auftritt, fuss } = Z.seitenmauer, kopf = W.sued - stufen * auftritt, m = beton.filter(p => p.z > innen + .1);
  assert.equal(Z.steg, 3.5); assert(Z.tafel.unten + Z.tafel.hoch + Z.tafel.kipp / 2 < Z.steg && W.steg === 2.75, 'ohne Schalter bleibt der Steg');
  assert(m.some(p => Math.abs(p.y - decke) < .01 && Math.abs(p.z - kopf) < .01)); assert(kopf > innen + 2, 'Oben bleibt ein ebenes Stück');
  assert(Math.max(...m.map(p => p.z)) <= W.sued + .01, 'Die Mauer ist länger geworden');
  assert(Math.abs(S + fuss - boden(X, W.sued)) < .35, `Die Treppe endet nicht am Hang: ${boden(X, W.sued) - S}`);
  // Wer davorsteht, stösst an die Sperre, bevor er im Beton steckt. Der Anlauf unter der alten Krone ist wie ohne Schalter.
  for (const p of m) if (p.y > S + W.krone + .01) assert(ziel.sperren.some(([x, z, q]) => Math.hypot(x - p.x, z - p.z) < q + .35), `Beton ohne Sperre bei ${p.x}/${p.z}`);
});
