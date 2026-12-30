/** D1575: Einheiten und Nähte am kleinen freien Tuch. Kein Blender, kein Browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { armloch, falte, faltenkuppen, nachformen } from '../tools/foersterfalten.mjs';
import { westenarmloch } from '../tools/foersterschnitt.mjs';
import { faktoren, faltenvergleich, spannweiteMm } from '../tools/mess/foersterstoff.mjs';
import { knitter } from '../tools/stoffarten.mjs';
import { faeden } from '../tools/stofffall.mjs';
import { eckmassen, falle, STOFFE, zuschnitt } from '../tools/foersterfall.mjs';
import { faltenkarte, faltenort, SCHULTER } from '../tools/faltenkarte.mjs';

const F = [[0,1,2,3]];
const bahn = (y, hub = 0) => Array.from({ length: 13 }, (_, i) => {
  const h = y + hub*i/12;
  return Float64Array.of(0,h,0, 0,h,.012, .012,h,.012, .012,h,0);
});
const teil = { F, bilder: bahn(.01), halt: [0,0,0,0],
  schnitt: [[0,0,0],[0,0,.012],[.012,0,.012],[.012,0,0]] };
const leer = { F, bilder: bahn(-1) };
for (const [name, kg] of [['hemd',.18],['hose',.4],['weste',.55]]) {
  const stoff = STOFFE[name];
  assert.equal(stoff.masse, kg);
  const m = eckmassen(F, teil.schnitt, stoff.masse);
  for (const wert of m) assert(Math.abs(wert - kg*.012**2/4) < 1e-14);
  // Erster Schritt des symplektischen Euler-Verfahrens, aus Ruhe:
  // Δv = g·dt, Δy = Δv·dt, unabhängig vom Flächengewicht.
  const frei = falle(teil, leer, stoff, faeden, 1);
  assert(Math.abs((.01-frei[1])*600**2 - 9.81) < 1e-9);
  const auf = falle(teil, { F, bilder: bahn(0,.003) }, stoff, faeden);
  for (let i = 1; i < auf.length; i += 3) assert(Math.abs(auf[i]-.003-stoff.dick) < 1e-7);
  // Auflage gleitet um 1 mm je Schritt seitwärts. Aus Ruhe gilt
  // bei Gleitreibung ohne andere horizontale Kräfte a = µ·g.
  const gleitend = bahn(.01-stoff.dick).map((bild,f) => bild.map((v,j) => j%3 ? v : v+f*.025));
  const mit = falle(teil, { F, bilder: gleitend }, stoff, faeden, 1);
  assert(Math.abs(mit[0]*600**2 - stoff.reib*9.81) < 1e-9);
  const naht = { ...teil, bilder: bahn(.01,.008), halt: [1,1,0,0] };
  const ende = falle(naht, leer, stoff, faeden);
  assert.deepEqual(ende.slice(0,6), naht.bilder.at(-1).slice(0,6));
  assert(ende[7] < ende[4], 'Freier Rand hängt nicht unter der Naht');
  assert.deepEqual(falle(naht, leer, stoff, faeden), ende);
}

// Die Nahtabstände bleiben in der Animation gleich. Die 25 mm Zugabe
// am Ärmel und 19 mm über dem Schaft gehören allein zur Ruheform.
for (const v of [-1,1]) {
  const arm = a => zuschnitt('hemd', [0,1.5-a,0], [v*a], .463,.702)[1];
  assert(Math.abs(arm(.30)-arm(.65)-.35*(1+STOFFE.hemd.lang)-.025) < 1e-10);
}
const bein = y => zuschnitt('hose',[.11,y,.08],[.11])[1];
assert(Math.abs(bein(.39)-bein(.19)-.20*(1+STOFFE.hose.lang)-.019) < 1e-10);

const daten = JSON.parse(gunzipSync(readFileSync('assets/kleid/foerster/stofffall.json.gz')));
const { data, info } = await sharp(Buffer.from(daten.karte,'base64')).raw().toBuffer({ resolveWithObject: true });
assert.equal(info.channels, 3);
// Bei gleicher Garnphase darf die Projektion von oben nicht nochmals
// dieselbe Faltenkarte treffen. Auch auf der gebackenen Karte prüfen.
const reihe = (u,v) => faltenort('Weste',u,v)[1] * info.height;
assert(reihe(SCHULTER,1.19) > reihe(0,1.54) + 12);
assert(reihe(SCHULTER,1.49) < info.height);
// Eine geneigte Fläche wirft keinen Schatten auf sich selbst. Beide
// Felder liegen bei denselben Garnkoordinaten, die Schulter bleibt eben.
{
  const karte = faltenkarte(), feld = u => [[u,1.2],[u+.1,1.2],[u+.1,1.3],[u,1.3]];
  karte.lege('Weste', { F: [[0,1,2,3],[4,5,6,7]], karte: [feld(0),feld(SCHULTER)] },
    { form: [0,2000,2000,0,0,0,0,0], rest: [0,1000,1000,0,0,0,0,0] });
  const bild = await sharp(await karte.backe()).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.height,bild.info.height);
  assert.equal(info.width,bild.info.width);
  for (const u of [0,SCHULTER]) {
    const [x,y] = faltenort('Weste',u+.05,1.25);
    const i = 3*(Math.floor(y*info.height)*info.width + Math.floor(x*info.width));
    const [r,g,b] = bild.data.subarray(i,i+3);
    // Neigung −10 mm / 100 mm am Rumpf, ±4 Stufen für WebP.
    assert(r >= 251 && Math.abs(g-(u ? 128 : 102.5)) <= 4 && Math.abs(b-128) <= 4);
  }
}
// Je eine belegte Insel je Teil: Beide Normalenrichtungen und der
// Horizont müssen Informationen enthalten, unabhängig vom Garnbild.
for (const [name,u,v] of [['Hemd',1,.46],['Hemd',3,.46],['Hose',3,.42],['Hose',5,.42],['Weste',.23,1.2]]) {
  const { form, rest } = daten[name.toLowerCase()];
  assert.equal(form.length,rest.length);
  assert(form.some(x => Math.abs(x) > 100) && rest.some(x => Math.abs(x) > 10));
  const [a,b] = faltenort(name,u,v), werte = [[],[],[]];
  for (let y = -60; y <= 60; y++) for (let x = -60; x <= 60; x++) {
    const i = (Math.floor(b*info.height)+y)*info.width + Math.floor(a*info.width)+x;
    werte.forEach((feld,k) => feld.push(data[3*i+k]));
  }
  assert(Math.min(...werte[0]) < 250, name+' ohne Verdeckung');
  for (const feld of werte.slice(1)) assert(Math.min(...feld) < 121 && Math.max(...feld) > 135, name+' ohne Neigung');
}
console.log('✓ Stofffall: Masse, Schwerkraft, bewegte Auflage, Naht, deterministischer Fall und Faltenkarte');

// D1575/4: Rein synthetische Farb- und Höhenproben, ohne Fotolauf.
assert.deepEqual(faktoren([.04,.02,.02],[.02,.025,.02]),[.5,1.25,1]);
assert.deepEqual(faktoren([.1,.01,.02],[0,.1,.02]),[.35,1.8,1]);
assert.deepEqual(faktoren([.02,.04,.05],[.03,.04,.025],[.75,1,1.125]),[1.125,1,.5625]);
assert.throws(() => faktoren([0,.02,.02],[.02,.025,.02]));
assert.equal(spannweiteMm([-.012,...Array(20).fill(-.001),...Array(20).fill(.003),.028]),4);
for (const [breite,zugabe] of [[.043,.0046],[.024,.00075],[.022,.00049]]) {
  // Numerische Bogenlänge eines unbelasteten Einzelbruchs in m.
  let laenge = 0, alt = 0;
  for (let i=1; i<=256; i++) {
    const h = falte(breite*(i/256-.5),breite,zugabe);
    laenge += Math.hypot(breite/256,h-alt);
    alt = h;
  }
  assert(laenge > breite+.9*zugabe && laenge <= breite+zugabe);
  assert.equal(alt,0);
}
{
  const ctx = { t: { mass: { elle: .46, schulter: .21, arm: { y:1.415,z:.055 }, bein:.11 } },
    s: { orte: new Map([['calf_l',[0,.48,0]]]) }, aermelende:.70 };
  for (const v of [-1,1]) {
    const alt = { form:[123,-121,0], rest:[21,5,0] };
    const pruefe = (teil,bindung) => {
      const neu = nachformen(teil,alt,{ ...ctx,bindung });
      for (const [i,p] of bindung.entries()) {
        assert.equal(neu.form[i]+neu.rest[i],alt.form[i]+alt.rest[i], 'Netzanteil doppelt gebacken');
        if (i===2) assert.equal(neu.relief(...p),0, 'Vernähter Saum verändert');
        else assert(neu.relief(...p)>0 && neu.form[i]>alt.form[i]);
      }
    };
    pruefe('hose',[[v*.11,.225,-.01],[v*.11,.472,.12],[v*.11,.18,.01]]);
    pruefe('hemd',[[v*.477,1.415,-.01],[v*.576,1.415,-.01],[v*.655,1.415,-.01]]);
  }
}
{
  const garn = knitter(128,true);
  assert.deepEqual(garn,knitter(128,true));
  assert.notDeepEqual(garn.ton,knitter(128).ton);
  assert(garn.ton.every(v => Number.isFinite(v) && v>0) && garn.h.every(Number.isFinite));
}
console.log('✓ Vierte Probe: Farbkorrektur, Bogenlänge, Aufteilung der Faltentiefe und Flachsgarn');

// Folgeprobe. Synthetischer Schnitt in m, ohne Bildmessung.
{
  // Gleichmässig 2 mm angehobene Fläche, dann 2 mm Grat im
  // Feinrelief bzw. im Netz. Nur die Kuppe trägt den Abrieb.
  const F = [[0,1,2,3]], bindung = [[0,0,0],[1,0,0],[1,1,0],[0,1,0]];
  const tuch = { bindung, form:[200,200,200,200], rest:[0,0,0,0], relief:() => 0 };
  assert.deepEqual(faltenkuppen(F,tuch),[0,0,0,0]);
  assert.deepEqual(faltenkuppen(F,{...tuch,relief:(x,y) => x*y*.002}),[0,0,1,0]);
  assert.deepEqual(faltenkuppen(F,{...tuch,form:[200,200,400,200]}),[0,0,1,0]);
}
{
  const mass = { elle:.46, schulter:.17, arm:{ y:1.415,z:.055 }, bein:.11 };
  const ctx = { t:{ mass }, s:{ orte:new Map([['calf_l',[0,.48,0]]]) }, aermelende:.70 };
  const vergleich = faltenvergleich();
  for (const v of [-1,1]) {
    const profil = (name,bindung) => {
      const alt = { form:bindung.map(() => 0), rest:bindung.map(() => 0) };
      const neu = nachformen(name,alt,{ ...ctx,bindung },vergleich.probe,5);
      for (const [i,p] of bindung.entries()) {
        assert.equal(neu.form[i]+neu.rest[i],0);
        assert(Number.isFinite(neu.relief(...p)));
      }
      return neu.relief;
    };
    const naht = -armloch(0,1.415,mass,true);
    for (const y of [1.32,1.37,1.415,1.445,1.47]) {
      const ort = -armloch(0,y,mass,true);
      assert(Math.abs(armloch(v*ort,y,mass,true)) < 1e-12);
      const ab = westenarmloch(ort,y);
      assert(ab >= -.002001 && ab <= .001001 && (y > 1.415 || ab < 0));
    }
    const arm = profil('hemd',[[v*naht,1.415,-.01],[v*.37,1.415,-.01],
      [v*.51,1.415,-.01],[v*.59,1.415,-.01],[v*.023,1.34,-.08]]);
    assert(arm(v*naht,1.415,-.01) > .001, 'Nahtkamm fehlt');
    assert(arm(v*(naht+.006),1.415,-.01) < 0, 'Einstich fehlt');
    assert.equal(arm(v*.226,1.415,.055),0,'Ring am alten Nahtort');
    assert.equal(arm(v*.65,1.415,-.01),0, 'Raffung unter dem Bund');
    const quer = Array.from({length:177},(_,i) => arm(v*(.46+i*.001),1.415,-.01));
    for (const ab of [0,59,118]) assert(Math.max(...quer.slice(ab,ab+59)) > .001, 'Unterarm bleibt glatt');
    const hose = profil('hose',[[v*.056,.78,-.06],[v*.11,.48,.121],[v*.11,.26,.008],[v*.11,.225,.005]]);
    assert(hose(v*.11,.472,.121) > .002, 'Kehle ohne Querbruch');
    assert.equal(hose(v*.11,.48,-.043),0, 'Kniespiegel gestaucht');
    assert(hose(v*.16,.443,.025) > .001, 'Seitlicher Zug am Knie fehlt');
    assert.equal(hose(v*.11,.193,.005),0, 'Stau hebt Umschlag');
  }
  const bericht = vergleich.bericht();
  assert.equal(bericht.Schaft.vorher,0);
  assert(bericht.Schaft.nachher > bericht.Schaft.netzNachher && bericht.Schaft.netzNachher > 0);
  assert.equal(bericht.Knopfleiste.netzNachher,0, 'Knopfauflage versetzt');
  // Eine 12-mm-Spitze nur innen kürzen. Die Höhenbilanz mit Relief bleibt.
  const bindung = [[.51,1.36,-.01],[.51,1.47,-.01]];
  const ellbogen = nachformen('hemd',{form:[1200,1200],rest:[10,10]},{ ...ctx,bindung },undefined,5);
  assert(ellbogen.form[0] <= 700 && ellbogen.form[1] >= 1200);
  for (const i of [0,1]) assert.equal(ellbogen.form[i]+ellbogen.rest[i],1210);
  const leinen = knitter(128,5);
  assert.deepEqual(leinen,knitter(128,5));
  assert.notDeepEqual(leinen.ton,knitter(128,true).ton);
  assert(leinen.ton.every(v => Number.isFinite(v) && v>0) && leinen.h.every(Number.isFinite));
}
console.log('✓ Folgeprobe: Armloch, Unterarm, Nahtenden, Knie, Höhenbericht und Garnpartien');
