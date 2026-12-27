/** D1621 · Verwilderung. Lage, Anschlüsse und Maßstab in Weltmetern. */
import assert from 'node:assert/strict';
import { hofbirke, dorfGehoelz, dorfRanke } from '../src/world/dorfwuchs.js';
import type { Achse, Dorfteil } from '../src/world/dorfteil.js';
import dorf from '../content/dorfheute.json';
import massstab from '../content/massstab.json';

const efeu = massstab.referenzen.find(r => r.id === 'efeublatt')!;
const basis = {
  start: [9,0], normal: [0,1], laenge: 9, boden: () => 1,
  oeffnungen: [{u0:.68,u1:1.75,y0:2,y1:3.3},{u0:7.8,u1:9,y0:1,y1:3.12}],
  traufe:7, feuchte:.93, dach:{ueber:1.2,dick:.22,neigung:.4},
} as const;
const punkt = (t: Dorfteil, f: number) => t.ort.map((c,i) => c + t.y[i]*f) as Achse;
const skalar = (a: Achse,b: Achse) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// Der Fuß jedes Zweigs und jedes Blatts muss exakt auf einem bereits gewachsenen Trieb liegen.
function verbunden(teile: Dorfteil[], boden: number) {
  const aeste: Dorfteil[] = [];
  for (const t of teile) {
    for (const a of [t.x,t.y,t.z]) assert.ok(Math.hypot(...a) > 0 && a.every(Number.isFinite));
    assert.ok(Math.abs(skalar(t.x,t.y))+Math.abs(skalar(t.z,t.y))+Math.abs(skalar(t.z,t.x)) < 1e-8);
    if (t.form === 'kugel') continue;
    const fuss = punkt(t,-.5);
    assert.ok(fuss[1] <= boden+1e-9 || aeste.some(a => {
      const anfang = punkt(a,-.5);
      const delta = fuss.map((w,i) => w-anfang[i]) as Achse;
      const anteil = Math.min(1,Math.max(0,skalar(delta,a.y)/skalar(a.y,a.y)));
      return Math.hypot(...delta.map((w,i) => w-anteil*a.y[i])) < 1e-8;
    }), 'Trieb oder Blatt ohne Ansatz');
    if (t.form === 'rohr') aeste.push(t);
  }
}
let dach = 0, wein = 0, efeublatt = 0;
const arten = new Set<string>();
for (let saat = 0; saat < 64; saat++) {
  const teile: Dorfteil[] = [], wieder: Dorfteil[] = [];
  dorfRanke(teile,{...basis,saat});
  dorfRanke(wieder,{...basis,saat});
  assert.deepEqual(teile,wieder);
  verbunden(teile,1);
  if (teile.some(t => t.ort[1] > 7.3)) dach++;
  for (const t of teile) {
    for (const f of [-.5,0,.5]) {
      const [x,y] = punkt(t,f);
      assert.ok(!basis.oeffnungen.some(o => o.u0 < 9-x && 9-x < o.u1 && o.y0 < y && y < o.y1));
    }
    if (t.form !== 'blatt') continue;
    const l = Math.hypot(...t.y);
    if (t.farbe === '#973f29' || t.farbe === '#858139') {
      wein++;
      assert.ok(l >= dorf.wuchs.weinblatt[0] && l <= dorf.wuchs.weinblatt[1]);
    } else {
      efeublatt++;
      assert.ok(l >= efeu.min && l <= efeu.max);
    }
  }
  for (const balkon of [true,false]) {
    const baum: Dorfteil[] = [];
    const frei = balkon ? 1.24 : 4.65;
    dorfGehoelz(baum,{wurzel:[1,3,2],frei,saat,balkon,feuchte:.6});
    verbunden(baum,3);
    const stamm = baum.find(t => t.form === 'rohr')!;
    arten.add(stamm.farbe);
    if (balkon) assert.ok(baum.every(t => punkt(t,.5)[1] <= 3+frei));
    else {
      assert.deepEqual(punkt(stamm,.5),[1,3+frei,2]);
      assert.ok(baum.slice(1).every(t => punkt(t,-.5)[1] >= 3+frei-1e-9));
    }
  }
}
assert.ok(dach && wein && efeublatt);
assert.equal(arten.size,3);

// Ein Feld mit Seitenbrüstungen (betonbalkon) und halbrunder Regenrinne.
// Beide Pflanzen sind voneinander unabhängig. Unter der Platte enden alle
// Blätter und Triebe. Oberhalb keimt der neue Stamm in einem Humuspolster.
let dachtriebe = 0;
const balkon = 4;
for (let saat = 0; saat < 64; saat++) {
  const teile: Dorfteil[] = [];
  dorfRanke(teile,{...basis,laenge:3.85,oeffnungen:[],saat,balkon});
  const unten = teile.filter(t => t.ort[1] < balkon), oben = teile.filter(t => t.ort[1] >= balkon);
  verbunden(unten,1);
  verbunden(oben,balkon+.04);
  const humus = oben.find(t => t.form === 'kugel')!;
  const wurzel = punkt(oben.find(t => t.form === 'rohr')!, -.5);
  assert.ok(humus.ort[1] - .39 * humus.y[1] < balkon);
  assert.ok(Math.hypot(...wurzel.map((w,i) => (w-humus.ort[i])/[humus.x[0],humus.y[1],humus.z[2]][i])) < .397);
  for (const t of teile) {
    if (t.form === 'kugel') continue;
    for (const f of [-.5,-.25,0,.25,.5]) {
      const [x,y,z] = punkt(t,f);
      if (t.ort[1] < balkon) assert.ok(y <= balkon-.18,'Trieb stößt durch die Platte');
      else assert.ok(y > balkon);
      if (y > balkon && y < balkon+.88) assert.ok(9-x > .09 && 9-x < 3.85-.09,'Seitliche Brüstung');
      if (y > basis.traufe + basis.dach.dick && z < basis.dach.ueber) dachtriebe++;
      const mitteY = basis.traufe + basis.dach.dick - .04;
      if (y <= mitteY) assert.ok(Math.hypot(y-mitteY,z-basis.dach.ueber-.075) > .081,'Rinnenhalter');
    }
  }
}
assert.ok(dachtriebe > 0);
const leer: Dorfteil[] = [];
dorfRanke(leer,{...basis,saat:1,feuchte:.1});
dorfRanke(leer,{...basis,saat:1,oeffnungen:[{u0:0,u1:9,y0:1,y1:4}]});
dorfGehoelz(leer,{saat:1,feuchte:.1,wurzel:[0,0,0],frei:6});
dorfGehoelz(leer,{saat:1,feuchte:.6,wurzel:[0,0,0],frei:.3,balkon:true});
assert.deepEqual(leer,[]);
console.log('Dorfwuchs · 64 Saaten, Öffnungen, Traufe, Anschlüsse und Blattmaße geprüft.');

const birke=hofbirke(()=>60);
assert.deepEqual([birke.x,birke.z],dorf.muster.birke);
verbunden(birke.teile,60);
assert.ok(birke.teile.filter(t=>t.form==='blatt').every(t=>Math.hypot(...t.y)<.073));
assert.ok(birke.teile.every(t=>Math.hypot(t.ort[0]-birke.x,t.ort[2]-birke.z)<birke.radius));
