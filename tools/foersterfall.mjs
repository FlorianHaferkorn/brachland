/**
 * D1575 · node tools/stofffall.mjs foerster [blender]
 * Einmaliger Fall auf der eigenen Figur. Meter, y hoch, vorn −z. Im Bau
 * werden nur die gespeicherten Höhen in der Standhaltung angewendet.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';
import { Matrix4, Vector3 } from 'three';
import { mische, normalen } from './kleidbau.mjs';
import { faltenkuppen, nachformen } from './foersterfalten.mjs';
import { faltenkarte } from './faltenkarte.mjs';
import { raender } from './magdkleid.mjs';

const DATEI = 'assets/kleid/foerster/stofffall.json.gz';
const G = 9.81, DT = 1 / 600; // m/s², s. Wie beim Fall D923.
const BILDER = 13, TAKT = 25; // bei 24 Bildern/s eine halbe Sekunde, danach setzen
// kg/m² laut Auftrag. Setzungen für unseren Maschenabstand: Nachgiebigkeit
// der Kanten-, Diagonal- und Biegesehnenfedern in m/N, Gleitreibung ohne
// Einheit, Abstand in m. Biegung über zwei und fünf Maschen wie D923.
// Längs- und Querzugabe sind Anteile am geschlossenen Schnitt.
export const STOFFE = {
  hemd:  { masse: .18, zug: 3e-5, druck: .00035, scher: .002, bieg: .062, weit: .31, reib: .36, dick: .003, lang: .027, quer: .031 },
  hose:  { masse: .40, zug: 2e-5, druck: .00025, scher: .001, bieg: .013, weit: .064, reib: .46, dick: .005, lang: .016, quer: .011 },
  weste: { masse: .55, zug: 1e-5, druck: .00018, scher: .0006, bieg: .003, weit: .009, reib: .54, dick: .006, lang: .011, quer: .006 },
};
const stufe = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t*t*(3 - 2*t); };
const flach = P => Float64Array.from(P.flat());
const punkt = (A, i) => [A[3*i], A[3*i+1], A[3*i+2]];

// Mehrlänge in m, Setzungen. Nur die Ruhelängen wachsen. Der Übergang
// läuft über die ganze Zugabezone, keine vorgegebenen Wellen oder Knicke.
// In der Bindepose läuft der Ärmel entlang x, im Stand hängt er nach −y.
export function zuschnitt(name, [x,y,z], [arm], elle, ende) {
  const { lang, quer } = STOFFE[name];
  let h = y * (1 + lang);
  if (name === 'hemd') {
    h -= .016 * stufe(elle - .115, elle + .078, Math.abs(arm))
       + .009 * stufe(ende - .18, ende - .065, Math.abs(arm));
  } else if (name === 'hose') {
    h -= .019 * stufe(.383, .196, y) + .009 * stufe(.605, .4, y)
       + .005 * stufe(.89, .73, y);
  }
  return [x * (1 + quer), h, z * (1 + quer)];
}

export function eckmassen(F, P, dicht) {
  const M = new Float64Array(P.length), u = new Vector3(), v = new Vector3();
  for (const q of F) {
    const a = new Vector3(...P[q[0]]);
    let flaeche = 0;
    for (let j = 2; j < q.length; j++) {
      u.set(...P[q[j-1]]).sub(a);
      v.set(...P[q[j]]).sub(a);
      flaeche += .5 * u.cross(v).length();
    }
    for (const i of q) M[i] += dicht * flaeche / q.length;
  }
  return M;
}

// Vorgegebene Gelenkbahn, kein freier Fall des Menschen. Unterarm 14° weiter
// nach vorn, Unterschenkel 9° zurück (Setzungen), dann in unseren Idle-Stand.
function bahn({ s, stand }) {
  return Array.from({ length: BILDER }, (_, f) => {
    const u = stufe(BILDER - 1, 0, f);
    if (!u) return stand;
    const bild = s.haltung('Idle', .92 - .075 * u);
    for (const seite of ['_l', '_r']) for (const [knochen, winkel, folge] of [
      ['lowerarm', 14, /^(lowerarm|hand|thumb|index|middle|ring|pinky)/],
      ['calf', -9, /^(calf|foot|ball)/],
    ]) {
      const name = knochen + seite;
      const p = new Vector3(...s.orte.get(name)).applyMatrix4(bild[s.nr.get(name)]);
      const dreh = new Matrix4().makeTranslation(p).multiply(new Matrix4().makeRotationX(u * winkel * Math.PI / 180))
        .multiply(new Matrix4().makeTranslation(-p.x, -p.y, -p.z));
      for (const [b, i] of s.nr) if (b.endsWith(seite) && folge.test(b)) bild[i].premultiply(dreh);
    }
    return bild;
  });
}
function bewege(P, gewichte, bilder, nr) {
  return bilder.map(b => {
    const a = new Float64Array(P.length * 3);
    P.forEach((p, i) => new Vector3(...p).applyMatrix4(mische(gewichte[i], b, nr)).toArray(a, 3*i));
    return a;
  });
}

// Durchgenähte Teile teilen Ecken. Schulter, Armloch, Hals, Bund und
// Manschetten folgen der Nahtbahn. Abseits davon hängt der Stoff frei.
function naht(name, [x, y, z], { t: { mass: m }, aermelende }) {
  const a = Math.abs(x);
  if (name === 'hose') return y > m.bund - .024 || y < .194;
  if (y > 1.47 && a < m.schulter || y > 1.38 && a < .11) return true;
  if (name === 'hemd') return y < m.bund + .021 || a > aermelende - .064
    || Math.abs(a - m.schulter - .025) < .006 && y > 1.29
    || a < .017 && z < 0;
  return false;
}

// Bewegte Kontaktfläche. Nächste Stützstelle alle acht Schritte neu
// bestimmen, dazwischen ihre Tangentialebene mit der Haut mitführen.
function auflage({ F, bilder }) {
  const z = bilder[0].length / 3, Z = .019;
  const N = bilder.map(A => flach(normalen(F, Array.from({ length: z }, (_, i) => punkt(A, i)))));
  const gitter = new Map(), schluessel = (x, y, z) => x*1048576 + y*1024 + z;
  let bild = -1;
  return (P, A, W, t, s, nah) => {
    const f = Math.min(BILDER-1, Math.floor(t/TAKT)), r = f === BILDER-1 ? 0 : (t % TAKT + 1)/TAKT;
    const B = bilder[f], D = bilder[f+1] ?? B, n = N[f], m = N[f+1] ?? n;
    const suche = bild !== f || t % 8 === 0;
    if (suche && (bild !== f || r)) {
      bild = f;
      gitter.clear();
      for (let j = 0; j < B.length; j += 3) {
        const ort = k => Math.floor((B[k] + r*(D[k]-B[k])) / Z);
        const id = schluessel(ort(j), ort(j+1), ort(j+2));
        if (!gitter.has(id)) gitter.set(id, []);
        gitter.get(id).push(j);
      }
    }
    for (let i = 0; i < W.length; i++) {
      if (!W[i]) continue;
      const o = 3*i, x = P[o], y = P[o+1], h = P[o+2];
      if (suche) {
        const id = schluessel(Math.floor(x/Z), Math.floor(y/Z), Math.floor(h/Z));
        let best = Z*Z, treffer = -1;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const liste = gitter.get(id + schluessel(a,b,c));
          if (!liste) continue;
          for (const j of liste) {
            const d = (B[j]+r*(D[j]-B[j])-x)**2 + (B[j+1]+r*(D[j+1]-B[j+1])-y)**2 + (B[j+2]+r*(D[j+2]-B[j+2])-h)**2;
            if (d < best) { best = d; treffer = j; }
          }
        }
        nah[i] = treffer;
      }
      const j = nah[i];
      if (j < 0) continue;
      let nx = n[j]+r*(m[j]-n[j]), ny = n[j+1]+r*(m[j+1]-n[j+1]), nz = n[j+2]+r*(m[j+2]-n[j+2]);
      // Auch zwischen zwei Bildern muss die Komponente in Normalenrichtung
      // eine Länge in Metern bleiben, sonst bremst Reibung auch den Rückprall.
      const laenge = Math.sqrt(nx*nx + ny*ny + nz*nz);
      if (laenge < 1e-8) continue;
      nx /= laenge; ny /= laenge; nz /= laenge;
      const dx = D[j]-B[j], dy = D[j+1]-B[j+1], dz = D[j+2]-B[j+2];
      const d = s.dick - (x-B[j]-r*dx)*nx - (y-B[j+1]-r*dy)*ny - (h-B[j+2]-r*dz)*nz;
      if (d <= 0) continue;
      // Coulomb-Reibung nur auf den Weg relativ zur bewegten Auflage.
      const vx = x-A[o]-dx/TAKT, vy = y-A[o+1]-dy/TAKT, vz = h-A[o+2]-dz/TAKT;
      const vn = vx*nx + vy*ny + vz*nz, tx = vx-vn*nx, ty = vy-vn*ny, tz = vz-vn*nz;
      const druck = Math.min(.002, d), reib = Math.min(1, s.reib*druck/(Math.hypot(tx,ty,tz) || 1));
      P[o] += druck*nx - reib*tx;
      P[o+1] += druck*ny - reib*ty;
      P[o+2] += druck*nz - reib*tz;
    }
  };
}

export function falle({ F, schnitt, halt, bilder }, grund, s, faeden, schritte = 480) {
  const z = schnitt.length, P = bilder[0].slice(), A = P.slice(), V = new Float64Array(P.length);
  const W = eckmassen(F, schnitt, s.masse).map((m, i) => halt[i] || !m ? 0 : 1/m);
  const netz = faeden(F, schnitt, z), nah = new Int32Array(z), kontakt = auflage(grund);
  // Ein XPBD-Schritt je 1/600 s wie D923. Die Biegesehnen wirken gegen
  // Knicke, nicht gegen Dehnung der ohnehin zugfesten Kettfäden.
  function feder({ I, L }, zug, druck) {
    for (let i = 0; i < L.length; i++) {
      const a = I[2*i], b = I[2*i+1], j = 3*a, k = 3*b;
      const x = P[j]-P[k], y = P[j+1]-P[k+1], h = P[j+2]-P[k+2];
      const l = Math.sqrt(x*x+y*y+h*h) || 1e-9, d = l-L[i];
      const f = d / l / (W[a]+W[b]+(d > 0 ? zug : druck)/(DT*DT));
      const u = f*W[a], v = f*W[b];
      P[j] -= u*x; P[j+1] -= u*y; P[j+2] -= u*h;
      P[k] += v*x; P[k+1] += v*y; P[k+2] += v*h;
    }
  }
  for (let t = 0; t < schritte; t++) {
    A.set(P);
    const f = Math.min(BILDER-1, Math.floor(t/TAKT)), r = (t % TAKT + 1)/TAKT;
    const B = bilder[f], D = bilder[f+1] ?? B;
    const daempfung = Math.exp(-DT * (t < 300 ? 3 : 15)); // 1/s, Setzung zum Ausschwingen
    for (let i = 0; i < P.length; i++) {
      if (!W[Math.floor(i/3)]) P[i] = B[i] + r*(D[i]-B[i]);
      else P[i] += (V[i]*daempfung - (i%3 === 1 ? G*DT : 0))*DT;
    }
    feder(netz.zug, s.zug, s.druck);
    feder(netz.schraeg, s.scher, s.scher);
    feder(netz.bieg, 1, s.bieg);
    feder(netz.weit, 1, s.weit);
    kontakt(P, A, W, t, s, nah);
    for (let i = 0; i < P.length; i++) V[i] = (P[i]-A[i])/DT;
  }
  return P;
}

function blender(name, teil, grund) {
  mkdirSync('.cache', { recursive: true });
  const ziel = mkdtempSync('.cache/stofffall-');
  for (const [art, { bilder, ...info }] of [[name, teil], ['koerper', grund]]) {
    writeFileSync(ziel+'/'+art+'.json', JSON.stringify({ ...info, z: bilder[0].length/3,
      foerster: true, dauer: 20, guete: 5, kontakt: 3 }));
    writeFileSync(ziel+'/'+art+'.f32', Buffer.concat(bilder.map(A => Buffer.from(Float32Array.from(A).buffer))));
  }
  const lauf = spawnSync('/Users/Flo/brachland-sicherung/m1-sperre.sh', [
    'perl', '-e', 'alarm 88; exec @ARGV', '/Applications/Blender.app/Contents/MacOS/Blender',
    '-b', '--factory-startup', '--python-exit-code', '1', '-P', 'tools/kleidbau.py', '--', ziel,
  ], { stdio: 'inherit' });
  assert.equal(lauf.status, 0, 'Blender oder M1-Sperre fehlgeschlagen: ' + ziel);
  const a = readFileSync(ziel+'/'+name+'-aus.f32');
  assert.equal(a.length, teil.schnitt.length * 12);
  return new Float32Array(a.buffer, a.byteOffset, a.length / 4);
}

function glaette(A, nach, n) {
  for (let r = 0; r < n; r++) A = A.map((v, i) => {
    const l = nach[i];
    return .45*v + .55*l.reduce((s,j) => s+A[j], 0)/l.length;
  });
  return A;
}

// Nur den Anteil quer zum Schnitt übertragen. Eine wandernde Faltenmitte
// darf weder den Umriss verschieben noch die anliegenden Taschen versetzen.
// Auslenkungen und Auslaufzonen sind Setzungen für die Skelettanimation.
function trenne(name, k, ctx, aus, halt) {
  const N = normalen(k.F, k.P), nach = k.P.map(() => new Set());
  for (const q of k.F) q.forEach((i,j) => { nach[i].add(q.at(j-1)); nach[i].add(q[(j+1)%q.length]); });
  const um = nach.map(l => [...l]);
  const roh = k.P.map((p,i) => N[i].reduce((s,v,j) => s+v*(aus[3*i+j]-p[j]), 0));
  assert(roh.every(Number.isFinite), name + ': ungültiger Fall');
  const frei = glaette(halt.map(h => 1-h), um, 4);
  const lage = glaette(roh, um, 52), filz = name === 'weste';
  const hub = roh.map((d,i) => {
    if (halt[i]) return 0;
    const [x,y,z] = ctx.bindung[i], a = Math.abs(x);
    let raum;
    if (name === 'hemd') {
      const arm = stufe(.166,.277,a);
      raum = (.004+.009*arm) * stufe(.064,.091,ctx.aermelende-a)
        * (1-stufe(1.38,1.445,y)*(1-arm)) * stufe(.014,.04,a);
    } else if (name === 'hose') {
      const knie = stufe(.36,.455,y)*stufe(.62,.54,y)*stufe(.03,-.05,z);
      // Druck am Kniespiegel und an der Seitennaht begrenzt den Hub.
      // Im Zwickel die Naht selbst festlassen, die danebenliegende Bahn freigeben.
      const seite = stufe(.145,.215,a);
      raum = (.011 + .006*stufe(.375,.27,y)) * stufe(.194,.219,y)
        * stufe(.922,.825,y)*stufe(.005,.033,a)*(1-.75*knie)*(1-.36*seite);
    } else raum = .007 * stufe(.973,1.059,y)*stufe(1.456,1.37,y);
    if (!raum) return 0;
    return frei[i]*raum*Math.tanh((d-.84*lage[i])/raum);
  });
  // Die enge Beuge des Leinens blieb nach einmaligem Glätten weder
  // im Netz noch in der Karte. Den verlorenen Anteil im Leinen erhalten.
  const fein = filz ? glaette(hub, um, 3) : hub.map((v,i) =>
    v + (name === 'hemd' ? .28 : .58) * (um[i].reduce((s,j) => s+hub[j],0)/um[i].length-v));
  const gross = glaette(hub, um, filz ? 9 : 4);
  // Höhen in 0,01 mm. Rest für Tangentenneigung und Abschattung.
  const form = gross.map((v,i) => halt[i] ? 0 : Math.round(v*1e5));
  const rest = fein.map((v,i) => halt[i] ? 0 : Math.round((v-gross[i])*1e5));
  assert(form.some(Boolean) && rest.some(Boolean), name + ': keine Falten');
  return { form, rest };
}

function anlegen(k, { form }) {
  assert.equal(form.length, k.P.length, 'Schnitt geändert, Stoff neu berechnen');
  const N = normalen(k.F, k.P);
  return { ...k, P: k.P.map((p,i) => p.map((v,j) => v+N[i][j]*form[i]/1e5)) };
}
export function liesFall(stufe = false, probe) {
  const daten = JSON.parse(gunzipSync(readFileSync(DATEI)));
  if (stufe) {
    const karte = faltenkarte(), neu = {};
    const fall = (name,k,ctx) => {
      neu[name] = nachformen(name,daten[name],ctx,probe,stufe);
      const tuch = anlegen(k,neu[name]);
      if (stufe === 5 && name === 'hose') tuch.kuppen = faltenkuppen(k.F,neu[name]);
      return tuch;
    };
    fall.lege = (name,g) => {
      const stoff = neu[name.toLowerCase()];
      if (stoff) karte.lege(name,g,stoff);
    };
    fall.backe = karte.backe;
    return fall;
  }
  const fall = (name, k) => anlegen(k, daten[name]);
  fall.bild = Buffer.from(daten.karte, 'base64');
  return fall;
}

export async function berechne(faeden, weg = 'xpbd') {
  assert(['xpbd','blender'].includes(weg));
  const { bewohnerkleid, schnuerstiefel } = await import('./bewohnerkleid.mjs');
  const karte = faltenkarte();
  const daten = { weg }, innen = [];
  const rechnen = (name, k, ctx) => {
    const { t, s, stand, bindung } = ctx, stoff = STOFFE[name];
    const bilder = bahn(ctx), rand = new Set(raender(k.F).flat());
    const halt = bindung.map((p,i) => +(rand.has(i) || naht(name, p, ctx)));
    const schnitt = k.P.map((p,i) => zuschnitt(name, p, bindung[i], t.mass.elle, ctx.aermelende));
    const teil = { F: k.F, schnitt, halt, masse: stoff.masse, bilder: bewege(bindung,k.G,bilder,s.nr) };
    const unter = [t];
    if (name === 'hose') for (const v of [-1,1]) {
      const { leder } = schnuerstiefel(v, v*t.mass.bein, 1, false, true);
      unter.push({ ...leder, G: leder.P.map(() => [[v < 0 ? 'calf_l' : 'calf_r', 1]]) });
    }
    if (name === 'weste') unter.push(...innen);
    const P = [], F = [], G = [];
    for (const lage of unter) {
      const ab = P.length;
      for (const q of lage.F) F.push(q.map(i => i+ab));
      P.push(...lage.P); G.push(...lage.G);
    }
    const grund = { F, bilder: bewege(P,G,bilder,s.nr) };
    console.log(name, k.P.length, 'Ecken, davon', halt.filter(Boolean).length, 'vernäht');
    const aus = weg === 'blender' ? blender(name, teil, grund) : falle(teil, grund, stoff, faeden);
    daten[name] = trenne(name,k,ctx,aus,halt);
    const neu = anlegen(k,daten[name]);
    innen.push({ ...neu, P: neu.P.map((p,i) => new Vector3(...p).applyMatrix4(mische(k.G[i],stand,s.nr).invert()).toArray()) });
    return neu;
  };
  rechnen.lege = (name, g) => {
    const fall = daten[name.toLowerCase()];
    if (fall?.rest) karte.lege(name, g, fall);
  };
  await bewohnerkleid('foerster', undefined, [], rechnen);
  for (const name of Object.keys(STOFFE)) assert(daten[name]);
  daten.karte = (await karte.backe()).toString('base64');
  // Ein abgebrochener Backlauf darf die zuletzt gültige Probe nicht beschädigen.
  const neu = DATEI + '.' + process.pid + '.tmp';
  writeFileSync(neu, gzipSync(JSON.stringify(daten), { level: 9 }), { flag: 'wx' });
  renameSync(neu, DATEI);
}
