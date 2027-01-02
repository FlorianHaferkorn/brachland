/** D1788: Umgebung des Wehrs mit `?flut=1&wehrziel=1`: Kiesbett, freier Blick, tiefe Schwellen, brechende Stämme; ohne den Schalter ändert sich nichts. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=oental&weltlook=1&flut=1&wehrziel=1&welslang=1'), configurable: true });
const { entpackeWelt } = await import('../src/world/osm.js'), { baueHoehenfeld, hoeheAufFlaeche } = await import('../src/world/lod.js'), { treibholz } = await import('../src/world/treibholz.js'), { mitWehr } = await import('../src/world/staubecken.js');
const { feldsteine, kiesanteil, wassersteine, wehrbestand, wehrsteine } = await import('../src/world/wehrumgebung.js'), { propsWieSzene } = await import('../src/world/szenenprops.js'), { baueTerrain } = await import('../src/world/terrain.js'), { WELSFELD } = await import('../src/world/welslang.js'), { FELDSTROM } = await import('../src/world/flutpegel.js');
const { trittsteine } = await import('../src/world/lesesteine.js'), { trittflaeche } = await import('../src/world/trittflaeche.js');
const region = JSON.parse(readFileSync('content/regions/oental.json', 'utf8')), welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt), roh = JSON.parse(readFileSync('content/staubecken.json', 'utf8'));
const feld = baueHoehenfeld(welt, undefined, undefined, region.nahhoehen), becken = feld.staubecken!, S = becken.spiegel, W = becken.plan.wehr!, Z = W.ziel!, P = Z.umgebung, X = becken.plan.damm.linie[0]![0], boden = (x: number, z: number) => hoeheAufFlaeche(feld, x, z);

test('Schwellen der äusseren Felder liegen so tief, wie der See ausläuft; Mauer bleibt, die Mitte ist gleich tief', () => {
  const A = becken.plan.auslauf!; for (const s of Z.schwellen!) { assert(W.felder.includes(s.z)); assert(Math.abs(s.tiefe - A.tiefe - A.bachhoehe) < 1e-9, 'Sohle = Auslauf plus Bach'); for (const q of [-2, 0, 2]) assert(boden(X, s.z + q) < S - s.tiefe + .15 && boden(X, s.z + q) > S - s.tiefe - .3, `${s.z + q}: ${boden(X, s.z + q)}`); assert(boden(X, s.z + W.weite / 2 + W.pfeiler / 2) > S - .5, 'Pfeiler'); }
  assert(boden(X, WELSFELD) < S - 3, 'Der Durchlass der Mitte ist so tief wie in D1813'); const plan = { ...roh, ...roh.flut }; assert.equal(mitWehr(plan, true).damm.schwellen, undefined); assert.equal(mitWehr(plan, true, true).damm.schwellen!.length, 2);
});
test('Genau die benannten Bäume fallen weg, Blöcke und Holz kommen dazu, sonst rührt sich nichts', () => {
  const alle = propsWieSzene(welt, baueTerrain(welt), feld), neu = wehrbestand(P, alle, boden), alt = new Set(alle), geblieben = neu.filter(p => alt.has(p)), weg = alle.filter(p => !neu.includes(p));
  assert.deepEqual(geblieben, alle.filter(p => neu.includes(p)), 'Reihenfolge'); assert.equal(neu.length - geblieben.length, P.holz.length);
  const k = wehrsteine(P,boden,feld.wasserTiefe);
  assert.equal(k.filter(s => s.breite >= .5).length,P.bloecke.length);
  for (const [x,z,,d] of P.bloecke) assert(k.some(s => s.x === x && s.z === z && s.breite === d));
  for (const p of weg) assert(P.lichten.some(([x, z]: readonly number[]) => Math.hypot(p.position[0] - x!, p.position[2] - z!) < 1) || kiesanteil(P, p.position[0], p.position[2]) > 0, `${p.art} ${p.position}`); for (const [x, z] of P.lichten) assert(weg.some(p => Math.hypot(p.position[0] - x, p.position[2] - z) < 1), `${x}/${z}`);
});
test('Kies endet vor Straße und Hütte, Steine liegen nur im Kies', () => {
  for (const [x, z] of [[1103, 869], [1091, 872], [1111, 852], [1114, 863], [1087, 845]]) assert.equal(kiesanteil(P, x!, z!), 0, `${x}/${z}`); assert(kiesanteil(P, 1096, 858) > .9);
  const st = wehrsteine(P, boden, feld.wasserTiefe); assert(st.length > 300); assert.deepEqual(st.length, wehrsteine(P, boden, feld.wasserTiefe).length);
  // Im Bach stehen sie auf dem Grund und schauen heraus; wo nach dem Bruch der Weg durch die Felder führt, steht kein grosser.
  const nass = wassersteine(P, boden, feld.wasserTiefe, X, W.felder); assert(nass.length > 120 && nass.length <= P.wassersteine.zahl);
  for (const s of nass) { const g = boden(s.x, s.z), spiegel = g + feld.wasserTiefe(s.x, s.z), oben = s.y + s.hoehe; assert(s.y <= g && oben > spiegel && oben < spiegel + P.wassersteine.ueber + .1, `${s.x}/${s.z}: ${oben - spiegel}`); assert(s.breite <= 1.25); if (s.breite > .75 && s.x < X + 5) assert(W.felder.every(m => Math.abs(s.z - m) > s.breite / 2 + .5)); }
});
test('D1847: Breit aufliegende Steine mit freier Drehung, gepackte Scanformen und Fernstufen und begehbare Mulden', async () => {
  const { Wehrgeschiebe } = await import('../src/data/schema.js');
  const plan = Wehrgeschiebe.parse(P.steine);
  const kies = wehrsteine(P,boden,feld.wasserTiefe), nass = wassersteine(P,boden,feld.wasserTiefe,X,W.felder);
  const alle = [...kies,...nass,...feldsteine(P,boden,X,W.felder,W.weite)];
  assert.equal(alle.length,2170);
  const scan = kies.filter(s=>s.breite>=.25);
  for (const s of scan) assert(Math.abs((boden(s.x,s.z)-s.y)/s.hoehe-1/3)<.001);
  const { baueWehrziel } = await import('../src/world/wehrziel.js');
  const bau = baueWehrziel(feld)!;
  const { lade } = await import('./tierlader.js');
  const { scene } = await lade('../bauten/wehrgeroell');
  const satz = trittsteine(bau,scene);
  const datei = readFileSync('public/bauten/wehrgeroell.glb');
  const kopf = JSON.parse(datei.subarray(20,20+datei.readUInt32LE(12)).toString());
  for (const name of ['EXT_meshopt_compression','KHR_mesh_quantization','EXT_texture_webp']) assert(kopf.extensionsUsed.includes(name));
  assert.equal(kopf.images.length,6);
  assert(kopf.materials.every((m:{normalTexture:unknown; pbrMetallicRoughness:{baseColorTexture:unknown; metallicRoughnessTexture:unknown}})=>m.normalTexture && m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture));
  assert(datei.length+readFileSync('public/material/wehrschlamm.webp').length<6000000);
  assert.equal(satz.netze.length,18);
  assert.equal(bau.rund.length,plan.rundsteine.zahl);
  assert.equal(bau.rund.filter(k=>k.breite>=.10).length,plan.rundsteine.grobzahl);
  assert(bau.rund.filter(k=>k.breite<.08).length>bau.rund.length/2);
  for (const k of bau.rund) {
    assert(k.breite>=.03 && k.breite<=.08 || k.breite>=.10 && k.breite<=.20);
    assert(Math.abs((boden(k.x,k.z)-k.y)/k.hoehe-1/3)<1e-8);
  }
  assert.equal(bau.lager.filter(s=>s.breite>=.30).length,22);
  assert.equal(bau.lager.filter(s=>s.breite<.30 && s.breite>=.05).length,120);
  assert(Math.max(...bau.lager.map(s=>s.breite))<=.60);
  assert(bau.lager.some(s=>s.breite<.06) && bau.lager.some(s=>s.breite>.59));
  for (const s of bau.lager) {
    const sitz = (boden(s.x,s.z)-s.y)/s.hoehe;
    assert(sitz>=1/3-1e-10 && sitz<=.50+1e-10);
  }
  assert.equal(new Set(plan.formen).size,6);
  assert(bau.zuschlag.length>=4*60);
  const { Vector3, Matrix4 } = await import('three');
  const volumen = (g: import('three').BufferGeometry)=>{
    const pos = g.getAttribute('position'), index = g.index!;
    const p = (i:number)=>new Vector3().fromBufferAttribute(pos,index.getX(i));
    let v=0;
    for (let j=0;j<index.count;j+=3) v+=p(j).dot(p(j+1).cross(p(j+2)));
    g.computeBoundingBox();
    const d = g.boundingBox!.getSize(new Vector3());
    return Math.abs(v)/(6*d.x*d.y*d.z);
  };
  for (const [i,n] of satz.netze.entries()) {
    const t = n.geometry.index!.count/3;
    assert(i%3===2 ? t>=40 && t<=80 : i%3 ? t<=160 : t>=900 && t<=1400);
    const v = n.geometry.boundingBox!.getSize(new Vector3());
    assert(v.distanceTo(new Vector3(1,1,1))<.001);
    const form = Math.floor(i/3), name = 'korn'+plan.formen[form]+['nah','fern','kies'][i%3];
    const roh = (scene.getObjectByName(name) as import('three').Mesh).geometry;
    assert(Math.abs(volumen(roh)/volumen(n.geometry)-1)<.001,name);
    const uv = n.geometry.getAttribute('uv');
    assert(uv.count>(i%3===2 ? 26 : 70));
    for (let j=0;j<uv.count;j++) for (const k of [0,1])
      assert(Math.abs(uv.getComponent(j,k)-roh.getAttribute('uv').getComponent(j,k))<1e-6);
    if (i%3===1) {
      const steine = bau.zuschlag.filter((_,k)=>k%plan.formen.length===form);
      steine.forEach(({lage,aussen},j)=>{
        const m = new Matrix4(), ecke = new Vector3(), pos = n.geometry.getAttribute('position');
        n.getMatrixAt(n.count-steine.length+j,m);
        const o = new Vector3().setFromMatrixPosition(lage);
        const tiefen = Array.from({length:pos.count},(_,k)=>ecke.fromBufferAttribute(pos,k).applyMatrix4(m).sub(o).dot(aussen));
        const innen = -Math.min(...tiefen), anteil = innen/(innen+Math.max(...tiefen));
        assert(anteil>=.699 && anteil<=.751,String(anteil));
      });
    }
  }
  // Vergleich zum alten Geröll und Fuß. Weitere Aufbauten konservativ
  // einschließlich aller sechs Holzlagen, Pflanzen und Eisen berechnet.
  const zusatz = bau.farne.length*784+plan.kraut.length*264+plan.pestwurz.length*65
    +bau.brombeeren.length*152-16*180+P.holz.length*2400+480;
  satz.aktualisiere(new Vector3(1102.5,46.6,860.2));
  const fern = ()=>satz.netze.filter((_,i)=>i%3===2).reduce((s,n)=>s+n.count,0);
  assert.equal(fern(),bau.rund.length);
  const neu = satz.netze.filter((_,i)=>i%3===2).reduce((s,n)=>s+n.count*n.geometry.index!.count/3,0);
  assert.equal(neu,1620*52); // Dreieckssumme der Kiesbänke in der Talkamera
  const geroll = satz.netze.filter((_,i)=>i%3!==2).reduce((s,n)=>s+n.count*n.geometry.index!.count/3,0);
  const plus = geroll+bau.steine.getAttribute('position').count/3+zusatz-35376;
  assert(plus<=90000, `${plus} Dreiecke zusätzlich`);
  // M1-Basis 2,75 Mio. und 557 Aufrufe. Drei Jungbirken, sechs
  // Kiesgruppen, drei Krautpaare und die ausgeformten Kronen.
  const delta = neu+bau.birken.length*1230+3*264+bau.beton.getAttribute('position').count/3-3183;
  assert(2750000+delta<=2850000 && 557+satz.netze.length-12+1<=565);
  satz.aktualisiere(new Vector3(1091,44,853));
  assert(fern()>0 && fern()<bau.rund.length);
  assert.equal(satz.netze.reduce((s,n)=>s+n.count,0),bau.rund.length+bau.lager.length+bau.zuschlag.length);
  satz.aktualisiere(new Vector3(X+60,45,859));
  assert.equal(fern(),bau.rund.length);
  assert(satz.netze.every(n=>n.geometry.index!.count<=160*3));
  satz.entsorge();
  for (const seite of [-1,1]) {
    const gruppe = kies.filter(s => s.breite>=.50 && s.breite<=1.10 && (s.z-859)*seite>0);
    assert(gruppe.length>=5 && gruppe.length<=8);
    for (const b of gruppe) {
      const anliegend = kies.filter(s => s.breite>=.15 && s.breite<=.40 &&
        Math.hypot(s.x-b.x,s.z-b.z)<=(b.breite+s.breite)/2+.001);
      assert(anliegend.length>=plan.jeBlock);
    }
  }
  assert(kies.filter(s=>s.breite>=.08 && s.breite<=.20).length>=plan.mittlere);
  assert(kies.filter(s => s.breite >= .02 && s.breite <= .08).length > 1000);
  assert(kies.filter(s => s.breite >= .15 && s.breite <= .20).length > 100);
  assert.equal(P.bloecke.filter(b => b[2]).length,2);
  for (const s of [...kies,...nass]) {
    const anteil = (boden(s.x,s.z)-s.y)/s.hoehe;
    assert(anteil >= 1/3 && anteil <= .5 && s.tiefe < s.breite);
    assert(s.hoehe >= .35*s.breite && s.hoehe <= .60*s.breite);
    if (s.breite>=.25) assert(s.hoehe >= .40*s.breite && s.breite<=1.10);
  }
  assert.equal(new Set(scan.map(s=>Math.floor(4*s.winkel/(2*Math.PI)))).size,4);
  for (const [x,z] of plan.mulden) {
    for (let i=-6; i<=6; i++) for (let j=-6; j<=6; j++) {
      if (i*i+j*j > 36) continue;
      const a = x+i*.25, b = z+j*.25, g = boden(a,b), t = feld.wasserTiefe(a,b);
      const gefaelle = Math.hypot(boden(a+.05,b)-g,boden(a,b+.05)-g)/.05;
      assert(gefaelle <= Math.tan(plan.boeschung*Math.PI/180));
      assert(t >= 0 && t <= .10);
      if (!i && !j) assert(t >= .03 && Math.abs(g+t-feld.wehrbett!.profil(a,b)!.pegel) < .02);
    }
  }
});

test('D1847: Flacher Kiesanschluss am Sockel der Rückwand', () => {
  for (let z=843; z<=847.5; z+=.25) {
    const rand = X+Z.huette!.hinten;
    assert(Math.abs(boden(rand,z)-boden(rand+2,z))<.10, `Sockel bei ${z}`);
    assert(kiesanteil(P,rand+.5,z)>.4);
  }
});

test('D1847: 25 cm auf vier Meter im Talblick, Rinnsale und Anschluss ohne Gegensteigung', () => {
  for (let x=1090; x<=1097.5; x+=.5) for (let z=849; z<=866; z+=.5) {
    for (let i=0; i<16; i++) {
      const a = x+4*Math.sin(i*Math.PI/8), b = z+4*Math.cos(i*Math.PI/8);
      if (a>=1090 && a<=1097.5 && b>=849 && b<=866) assert(Math.abs(boden(a,b)-boden(x,z))<=.25);
    }
    const p = feld.wehrbett!.profil(x,z);
    if (p && Math.abs(p.u-p.mitte)<.85*p.halb) {
      const t = feld.wasserTiefe(x,z);
      assert(t>=.02 && t<=.05 && Math.abs(t+boden(x,z)-p.pegel)<.01);
    }
  }
  for (const nord of [true,false]) {
    let hoch = Infinity;
    for (let x=1089; x<=1116; x+=.5) {
      for (let z=840; z<868; z+=.5) {
        const p = feld.wehrbett!.profil(x,z);
        if (!p || p.nord!==nord || Math.abs(p.u)>.25) continue;
        assert(p.pegel<=hoch+.00001, `${x}/${z} läuft bergauf`);
        hoch = p.pegel;
      }
    }
    assert(Number.isFinite(hoch));
  }
});

test('Geröll bricht die Uferstufe in den Feldern: liegt auf, bleibt zwischen den Pfeilern und lässt den Weg durch die Mitte frei', () => {
  const st = feldsteine(P, boden, X, W.felder, W.weite); assert(st.length > 150 && st.length <= P.feldsteine.zahl * 3, `${st.length}`); const stufe = st.filter(s => Math.abs(boden(s.x + .3, s.z) - boden(s.x - .3, s.z)) > .4);
  assert(stufe.length > 25, `${stufe.length} auf der Stufe`); for (const s of st) { const g = boden(s.x, s.z), m = W.felder.reduce((a, b) => (Math.abs(b - s.z) < Math.abs(a - s.z) ? b : a)), q = Math.abs(s.z - m); assert(s.y < g && s.y + s.hoehe > g); assert(q + s.breite / 2 <= W.weite / 2 + 1e-9); assert(s.breite <= .34 || q >= .9 + s.breite / 2); }
});
test('Die Sohle steht auf den Steinen am Wehr, nicht darin, und keine Stufe ist höher als ein Schritt', async () => {
  const { scene } = await (await import('./tierlader.js')).lade('../bauten/wehrgeroell');
  const bau = (await import('../src/world/wehrziel.js')).baueWehrziel(feld)!;
  const satz = trittsteine(bau,scene);
  const netz = satz.lot, lot = trittflaeche(feld), ab = lot.anmelden(netz, true), lagen = [...wehrsteine(P, boden, feld.wasserTiefe), ...feldsteine(P, boden, X, W.felder, W.weite)].filter(s => s.hoehe > .2); let hoch = 0;
  for (const s of lagen) { const h = lot.hoehe(s.x, s.z) - boden(s.x, s.z); assert(h < .45, `${h}`); if (h > .07) hoch++; }
  assert(hoch > lagen.length * .8, `${hoch} von ${lagen.length}`); ab(); assert(Math.abs(lot.hoehe(lagen[0]!.x, lagen[0]!.z) - boden(lagen[0]!.x, lagen[0]!.z)) < 1e-6); satz.entsorge();
});
test('Was in den äusseren Feldern klemmt, bricht mit ihnen; Verhau und Treibholz nicht', () => {
  const holz = treibholz(feld, WELSFELD, true), b = holz.filter(h => h.bricht); assert(b.length > 60); assert.equal(FELDSTROM.length, 3);
  for (const h of b) { assert(Math.abs((h.a[2] + h.b[2]) / 2 - W.felder[h.bricht!.feld]!) < W.weite / 2 + .3); assert(Math.min(h.a[0], h.b[0]) > X - .8, `${h.a}`); assert(W.felder[h.bricht!.feld] !== WELSFELD); }
  assert(holz.every(h => h.bricht || Math.max(h.a[0], h.b[0]) < X + 2)); assert(treibholz(feld, WELSFELD).every(h => !h.bricht), 'ohne Schalter');
});

test('Pfosten und hohes Gras stehen am Südufer, im Boden und nicht im Kampfplatz', async () => {
  const { ufergras } = await import('../src/world/wehrumgebung.js'), { treibholz, endhoehe } = await import('../src/world/treibholz.js'), { hoeheAufFlaeche } = await import('../src/world/lod.js');
  const holz = treibholz(feld, W.felder[1], true);
  for (const [x, z, hoch] of P.pfosten.stehend) {
    const g = hoeheAufFlaeche(feld, x, z), h = holz.find(h => h.art === 'moder' && Math.hypot((h.a[0] + h.b[0]) / 2 - x, (h.a[2] + h.b[2]) / 2 - z) < .3)!;
    assert.ok(h && h.b[1] > S + .25, `Pfosten bei ${x}/${z} ragt aus dem Wasser`); assert.ok(h.a[1] < g - .3 && hoch < 1.5);
    // Fällt der See um 2,9 m, bleibt er stehen.
    assert.ok(Math.abs(endhoehe(h.b[1], 2.9, hoeheAufFlaeche(feld, h.b[0], h.b[2]), h.ruht[1]) - h.b[1]) < .02);
  }
  assert.ok(ufergras(P, 1066, 880) > .9 && ufergras(P, 1072, 862) === 0 && ufergras(P, 1067, 852) === 0);
});

test('Der Schlammweg folgt der kartierten Strasse, bleibt frei von Gras und liegt über dem See', async () => {
  const { ufergras, schlammabstand } = await import('../src/world/wehrumgebung.js'), { zerlegeBaender } = await import('../src/world/baender.js');
  const strasse = [...zerlegeBaender(welt, feld).wege.values()].flat().filter(b => b.osmWeg === 188944020 && b.ax > 1049 && b.bx < 1074 && Math.hypot(b.ax - 1062, b.az - 887) < 16);
  assert.ok(strasse.length >= 5); for (const b of strasse) assert.ok(schlammabstand(P, (b.ax + b.bx) / 2, (b.az + b.bz) / 2) < .3, `${b.ax}/${b.az}`);
  for (const [x, z] of P.schlammweg.linie) { assert.equal(ufergras(P, x, z), 0); assert.ok(feld.wasserTiefe(x, z) < .25, `${x}/${z}`); }
});

test('Schrittklang am Wehr: Schlammweg gibt Schlamm statt Stein der kartierten Strasse, flaches Wasser Wasser', async () => {
  const { baueSpuren } = await import('../src/scenes/Fussspuren.js'), { Group } = await import('three');
  const figur = new Group(), folge: unknown[] = [], spuren = baueSpuren(welt, feld, feld, { current: figur }, false, { spiele: art => folge.push(art) });
  const hoere = (x: number, z: number) => { folge.length = 0; figur.position.set(x, feld.hoehe(x, z), z); spuren.fuer('spieler')!(x, z, 0, 1, 1); return folge[0]; };
  const L = P.schlammweg.linie;
  for (let i = 1; i < L.length; i++) assert.equal(hoere((L[i - 1]![0] + L[i]![0]) / 2, (L[i - 1]![1] + L[i]![1]) / 2), 'schlamm', `Abschnitt ${i}`);
  assert.equal(hoere(1040, 840), 'wasser');
  spuren.entsorge();
});

test('D1847: Nasser Kies bis in die Zwischenräume, kleine und große Steine, konvexer Rand für beide Stoffe', async () => {
  const { ShaderLib } = await import('three'), { baueBodenMaterial } = await import('../src/world/bodenmaterial.js');
  const { WEHRFARBE } = await import('../src/world/wehrstimmung.js');
  const kies = wehrsteine(P, boden, feld.wasserTiefe);
  assert(kies.some(s => s.breite < .07) && kies.some(s => s.breite > .55));
  assert(kies.filter(s => s.breite >= .05 && s.breite <= .4).length > 520);
  assert(kies.some(s => feld.wasserTiefe(s.x, s.z) > .4 && s.breite < .4));
  for (const [x, z] of [[1091.46, 868], [1091.11, 848.86], [1094.18, 861.20]] as const) {
    assert(kiesanteil(P, x, z) > .5, `Kies am Ufer oder vor der Flosse fehlt bei ${x}/${z}`);
  }
  assert(kies.every(s => s.hoehe <= .51 * s.breite));
  assert.equal(feld.nass(1096, 858), 1);
  const ring = P.kiesbett.umriss;
  ring.forEach(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length]!;
    assert(ring.every(([u, v]) => (a - x) * (v - z) >= (b - z) * (u - x)), 'Umriss ist konvex und positiv orientiert');
  });
  const m = baueBodenMaterial(), sh = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(sh, null!);
  assert(sh.fragmentShader.includes(WEHRFARBE.kies));
  assert(sh.fragmentShader.includes('vec3(.093,.0765,.0625)/.079'));
  assert(sh.fragmentShader.includes('texture2D(uWehrSchlamm'));
  assert(sh.fragmentShader.includes('texture2D(uWehrGrund'));
  for (const uv of ['kiesOrt,7.', 'kiesQuer,8.']) assert(sh.fragmentShader.includes('.46-textureLod(uSchuttFarbe,'+uv+').a'));
  assert(sh.fragmentShader.includes('scanZweit(kiesOrt*1.37)'));
  assert(sh.fragmentShader.includes('1.-.55*wehrlache'));
  assert(sh.fragmentShader.indexOf('float kiesGlanz')>sh.fragmentShader.indexOf('#include <opaque_fragment>'));
  assert.match(sh.fragmentShader, /wehrlache = wehrbett\*\(1\.-hausbank\)\*senke\*smoothstep\([^;]+vWeltNormal.y/);
  assert.equal(sh.fragmentShader.match(/d = min\(d, dot\(p - vec2/g)?.length, ring.length);
  m.dispose();
});

test('D1847: Der See nutzt den vorhandenen Spiegel, feine Schaumfäden und Regenringe nur im Schauer', async () => {
  const { ShaderLib, MeshStandardMaterial } = await import('three');
  const { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
  const { SPIEGELBILD } = await import('../src/world/spiegelbild.js');
  const { Regenschutz } = await import('../src/world/regenschutz.js');
  const { setzeRegenmaterial } = await import('../src/world/regenmaterial.js');
  const { wetterBei, WETTERWERTE } = await import('../src/engine/wetter.js');
  const { TAG_SEKUNDEN } = await import('../src/bewohner/uhr.js');
  const { nasserGlanz } = await import('../src/world/welswasser.js');
  const m = baueWasserMaterial(false, false, 'band', null, true);
  const sh = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(sh, null!);
  assert(m.forceSinglePass);
  assert.equal(sh.uniforms.uSpiegelKarte, SPIEGELBILD.karte);
  assert.equal(sh.fragmentShader.match(/vec2 tropfenring\(/g)?.length, 1);
  assert.doesNotMatch(sh.fragmentShader, /min\(vorn,hinten\)|flutschaum|streifen\*flutRuhe/);
  assert.equal(sh.fragmentShader.match(/uniform sampler2D uFlocken/g)?.length, 1);
  assert.match(sh.fragmentShader, /radius = mix\(\.010,\.032,blase.g\)/);
  assert.match(sh.fragmentShader, /vec3\(2\.5\*wasserhell\),seeSchaum/);
  assert.match(sh.fragmentShader, /1\.05\*outgoingLight.g,1\.20\*outgoingLight.g/);
  assert.match(sh.fragmentShader, /spiegellicht = reflectedLight.indirectSpecular/);
  assert.match(sh.fragmentShader, /smoothstep\(\.10,\.14,abstand\)/);
  assert.match(sh.fragmentShader, /smoothstep\(\.19,\.25,abstand\)/);
  assert.match(sh.fragmentShader, /talfilm > \.0\) outgoingLight = min\(outgoingLight,vec3\(\.35\)/);
  assert.match(sh.fragmentShader, /schaum = sued \? \.0 : restlauf\*max\(saum,faden\)/);
  assert.doesNotMatch(sh.fragmentShader, /sturz\*smoothstep\(\.40,\.64,zug\)/);
  assert.equal(sh.uniforms.wehrGrund, (await import('../src/world/wehrstimmung.js')).WEHRGRUND);
  assert.equal(sh.uniforms.wehrAblauf!.value, (await import('../src/world/wehrstimmung.js')).WEHRABLAUF);
  assert.match(sh.fragmentShader, /clamp\(seeRing,-1\.,1\.\)/);
  assert.equal(sh.uniforms.wehrWellen!.value, (await import('../src/world/wehrstimmung.js')).WEHRWELLEN);
  assert.equal(sh.uniforms.wehrOffen!.value, (await import('../src/world/flutpegel.js')).FELDOFFEN);
  assert.match(sh.fragmentShader, /if \(steht && uSchauer > .001/);
  const schutz = new Regenschutz();
  for (const zeit of [.42, .305, .6]) {
    const w = wetterBei(WETTERWERTE.saat, zeit * TAG_SEKUNDEN, 500);
    setzeRegenmaterial(w, schutz, 30);
    assert.equal(sh.uniforms.uSchauer!.value > .001, zeit === .42 || zeit === .305);
  }
  schutz.dispose();
  const haut = nasserGlanz(new MeshStandardMaterial(), true, .9, true);
  const film = { ...ShaderLib.standard, uniforms: {} } as typeof sh;
  haut.onBeforeCompile(film, null!);
  // D1850 ersetzt den hellen Saum durch einen dunklen nassen Rand, ruhig am Pegel.
  const saum = film.fragmentShader.match(/randNass = [^;]+/)![0];
  assert.doesNotMatch(film.fragmentShader, /randSaum/);
  assert.match(saum, /vHautHoch - hautpegel/);
  assert.doesNotMatch(saum, /wwRauschen|filmuhr/);
  haut.dispose();
  m.dispose();
});

test('D1847: Regen läuft zum niedrigsten offenen Rand ab, eine Kuppe bleibt frei', async ()=>{
  const {senkentiefen} = await import('../src/world/wehrumgebung.js');
  const grund = new Float32Array([3,3,3,3,3, 3,0,1,1,3, 3,0,4,0,3, 3,3,3,2,3]);
  assert.deepEqual([...senkentiefen(grund,5)],[0,0,0,0,0, 0,2,1,1,0, 0,2,0,2,0, 0,0,0,0,0]);
});

test('D1847: Der Hochpass nimmt die breiten Wellen aus dem Schuttscan',async ()=>{
  const {default:sharp} = await import('sharp');
  const {data,info} = await sharp('public/material/schutt-farbe.webp').extractChannel(3).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,1024); assert.equal(info.height,1024);
  // Mip 7 des 2-m-Scans. Die Mittel von je vier Texeln dieser
  // Stufe mit den 50-cm-Feldern der Leitung vergleichen.
  const grob = new Float64Array(64), roh = new Float64Array(16), fein = new Float64Array(16);
  for (let i=0;i<data.length;i++) {
    const k = (i>>17)*8+((i%1024)>>7);
    grob[k] = grob[k]!+data[i]!/(255*128*128);
  }
  for (let y=0;y<1024;y+=4) for (let x=0;x<1024;x+=4) {
    const u=(x+2)/128-.5,v=(y+2)/128-.5;
    const i=Math.floor(u),j=Math.floor(v),t=u-i,r=v-j;
    const g=(a:number,b:number)=>grob[((j+b+8)%8)*8+(i+a+8)%8]!;
    const grund = (1-r)*((1-t)*g(0,0)+t*g(1,0))+r*((1-t)*g(0,1)+t*g(1,1));
    const k=(y>>8)*4+(x>>8), h=data[(y+2)*1024+x+2]!/255;
    roh[k]=roh[k]!+h/4096; fein[k]=fein[k]!+(h-grund+.46)/4096;
  }
  const streuung=(a:Float64Array)=>{
    const m=a.reduce((s,x)=>s+x,0)/a.length;
    return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/a.length);
  };
  assert(Math.abs(streuung(roh)-.089)<.003);
  assert(streuung(fein)<streuung(roh)/3);
});

test('D1847: Schatten der Pfeiler und des Schieberhauses lassen Feld und Fenster offen',async()=>{
  const {wehrdeckung}=await import('../src/world/ufersicht.js');
  const {Box3,Vector3}=await import('three');
  const verdeckt=wehrdeckung(feld)!, auge=new Vector3(1102.5,46.6,860.2);
  const hinter=(x:number,y:number,z:number)=>{
    const ort=new Vector3(x,y,z).sub(auge).multiplyScalar(2).add(auge);
    return new Box3().setFromCenterAndSize(ort,new Vector3(.3,.3,.3));
  };
  assert(verdeckt(auge,hinter(X,46,855.5)));
  assert(!verdeckt(auge,hinter(X,46,852)));
  assert(!verdeckt(auge,hinter(X,52,855.5)));
  assert(verdeckt(auge,hinter(X+2.3,46,845.95)));
  assert(!verdeckt(auge,hinter(X+2.3,48,845.95)));
  assert(!verdeckt(new Vector3(1064,48,864),hinter(X,46,855.5)));
});

test('D1847: Werfer bündeln, alle Baumorte erhalten und nur hinter dem Wehr in die Ferne wechseln',async()=>{
  const {wehrBaumgruppen,waehleProps}=await import('../src/scenes/propauswahl.js');
  const {chunkeProps}=await import('../src/world/props.js');
  const orte=wehrbestand(P,propsWieSzene(welt,baueTerrain(welt),feld),boden);
  const p=[1102.5,860.2] as const;
  const {nah}=waehleProps(chunkeProps(orte),p,p,true);
  const neu=wehrBaumgruppen(nah,...p,X,860);
  assert(wehrBaumgruppen(nah,1064,864,X,860)===nah);
  assert(neu.length<nah.length);
  const vorher=nah.flatMap(e=>e.c.instanzen), nachher=neu.flatMap(e=>e.c.instanzen);
  assert.equal(vorher.length,nachher.length);
  assert.deepEqual(new Set(vorher),new Set(nachher));
  const fern=neu.filter(e=>e.stufe==='fern' && e.c.art.endsWith('baum')).flatMap(e=>e.c.instanzen);
  assert(fern.length && fern.every(({position:[x,,z]})=>x<X && Math.hypot(x-p[0],z-p[1])>=75));
});
