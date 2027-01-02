/**
 * D923: Kleidung der Brachgängerin für `heldfein.mjs`. Feldjacke und Schultertuch kommen simuliert aus `assets/kleid/brachgaengerin`, der Rest entsteht hier:
 * Pullover im Ausschnitt, Hemdschoss, Strickbündchen, aufgesetzte Taschen mit Klappe, Flicken mit Stichen, Knöpfe. Ersetzt die Teile der Studie,
 * deren Taschen, Aufschläge und Schulterbesatz zerrissen und deren Manschetten schwarz waren. Vorbild ist das eigene Zielbild G-150.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { GAENGERKOERPER, gewichte, ladeSkelett, mische, normalen, raster, spannweite, traeger, verdichte, verfeinere } from './kleidbau.mjs';
import { buendchen as strickbund, innenlagen, schulterlagen } from './schneiderei/halskragen.mjs';
import { hosenfall } from './schneiderei/gaengerhose.mjs';
import { feldbahnen, leiste, schossgewichte } from './gaengerschnitt.mjs';
import { STOFF } from './stofffall.mjs';
import { buegle, glatterRand, haende, knopf, krume, lade, mischeFarbe, raender, saum, zu } from './magdkleid.mjs';
import { band, gewichteVon, netz, richteAus, verbinde } from './magdteile.mjs';

const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), stufe = (a, b, v) => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => a.map((v, k) => v - b[k]), plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], laenge = a => Math.hypot(...a), eins = a => { const l = laenge(a) || 1; return a.map(v => v / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Bildlagen in der Reihenfolge des Stapels, Kachel in Metern (`stoffbild` in `magdkleid.mjs`). */
export const GAENGERLAGEN = [['Leinen', .15], ['Strick', .1], ['Rippe', .1], ['Hemd', .1]];
/** Danach folgen im Stapel die Stoffe der Studie: 4 Köper, 5 Leder, 6 Kragen, 7 Holz, 8 Messing. */
const GANG = !!process.env.ABRIEB;
const KOEPER = 4, LEDER = 5, MESSING = 8;
// Farben aus dem Zielbild gemessen (`g150-brachgaengerin-studie-01.png`) und auf das Licht des Prüfstands umgerechnet.
/** D1825 · Ärmel der Studie quer zum Glied, [Ort, Breite von hinten, Tiefe] in Metern. Ort: 0 Schulter, 1 Ellenbogen, 2 Handgelenk. Abgelesen wie `mess/gliedmass.json`, von vorn und hinten gemittelt. */
const AERMEL = [[.3, .076, .14], [.4, .079, .141], [.55, .086, .139], [.7, .092, .137], [.85, .102, .141], [1, .107, .145], [1.2, .102, .14], [1.38, .089, .133], [1.55, .086, .124], [1.68, .1, .118]];
/** Führt Breite und Tiefe des gefallenen Ärmels je Ort auf die Studie, wie D1818 am Hosenbein. Der Fall ließ ihn rund werden: von hinten ein Viertel zu breit, von der Seite zu flach. Falten bleiben, sie werden mitgestaucht. `ort(name)` = Gelenk in der Standhaltung. */
function formeAermel(k, ort, neu = GANG) {
  // D1836: Den Fall längs des Fadens beruhigen, ehe die Schnitte gemessen
  // werden. Querfalten bleiben in der Beuge und am Bund (G150, Z. 183–226,
  // 241–266). Gewichte nicht aus dem bei der Beugung gestauchten Abstand lesen.
  if (neu) {
    const glatt = buegle(buegle(k, 0), 0);
    const P = k.P.map((p, i) => {
      const s = p[0] > 0 ? 'r' : 'l', a = ort('upperarm_' + s), e = ort('lowerarm_' + s), h = ort('hand_' + s);
      const weg = dot(sub(p, e), eins(sub(h, a)));
      const innen = stufe(.01, -.04, p[2] - e[2]) * stufe(.085, .035, Math.abs(weg));
      const w = stufe(-.18, -.12, weg) * stufe(.16, .1, weg) * (1 - innen);
      return plus(p, sub(glatt.P[i], p), w);
    });
    k = { ...k, P };
  }
  const P = k.P.map(p => [...p]), soll = (o, c) => { const j = Math.max(1, AERMEL.findIndex(a => a[0] >= o)), A = AERMEL[j - 1], B = AERMEL[j] ?? A, f = klemme((o - A[0]) / (B[0] - A[0])); return A[c] + (B[c] - A[c]) * f; };
  for (const s of ['r', 'l']) {
    const G = ['upperarm_', 'lowerarm_', 'hand_'].map(n => ort(n + s)), achse = [0, 1].map(i => sub(G[i + 1], G[i])), Z = 60, lauf = new Map(), netz = Array.from({ length: Z }, () => [[], []]);
    k.P.forEach((p, i) => { const arm = k.G[i].reduce((w, [n, g]) => w + (/^(upperarm|lowerarm|hand)/.test(n) && n.endsWith('_' + s) ? g : 0), 0); if (arm < .5) return;
      const f = achse.map((a, j) => dot(sub(p, G[j]), a) / dot(a, a)), j = f[0] > 1 && f[1] > 0 ? 1 : 0, o = j ? 1 + f[1] : Math.min(1, f[0]), a = eins([achse[j][0], achse[j][1], 0]), m = [0, 1, 2].map(c => G[j][c] + achse[j][c] * (o - j)), q = (p[0] - m[0]) * -a[1] + (p[1] - m[1]) * a[0], z = p[2] - m[2]; if (o < .1 || o > 1.95) return;
      lauf.set(i, { o, q, z, a, arm }); const b = Math.floor(o / 2 * Z); netz[b][0].push(q); netz[b][1].push(z); });
    const rand = netz.map(b => b[0].length > 5 ? b.flatMap(v => [Math.min(...v), Math.max(...v)]) : null); for (let b = 0; b < Z; b++) rand[b] ??= rand.slice(0, b).reverse().find(Boolean) ?? rand.slice(b).find(Boolean);
    const glatt = rand.map((_, b) => [0, 1, 2, 3].map(c => { let w = 0, v = 0; for (let d = -3; d <= 3; d++) { const r = rand[Math.min(Z - 1, Math.max(0, b + d))], g = Math.exp(-d * d / 3); w += g; v += g * r[c]; } return v / w; }));
    for (const [i, { o, q, z, a, arm }] of lauf) { const x = Math.min(Z - 1.001, Math.max(0, o / 2 * Z - .5)), b = Math.floor(x), r = glatt[b].map((v, c) => v + (glatt[b + 1][c] - v) * (x - b)), w = stufe(.18, .36, o) * stufe(1.72, 1.64, o) * stufe(.5, .85, arm);
      const mq = (r[0] + r[1]) / 2, mz = (r[2] + r[3]) / 2, aussen = (s === 'r' ? .5 : -.5) * (r[1] - r[0] - soll(o, 1)) * stufe(1.05, .6, o), /* Am Oberarm bleibt die Außenkante stehen, sonst wiche er unter dem Schultertuch zurück. */ dq = w * ((soll(o, 1) / (r[1] - r[0]) - 1) * (q - mq) + aussen), dz = w * (soll(o, 2) / (r[3] - r[2]) - 1) * (z - mz);
      // G150: Der linke Ärmel steht hinten innen bei 70 % der Armlänge ab.
      // Schon vor den neuen Gewichten im Studienschnitt 107 gegen 95 mm.
      // Die innen liegende Bahn um diese Differenz anheben, bis zur Beuge
      // auslaufen lassen. Am Außenrand und im alten Halsbezug bleibt sie stehen.
      const innen = neu && s === 'l' ? .012 * stufe(.42,.64,o) * stufe(.93,.75,o) * stufe(mq,r[1],q) : 0;
      P[i] = [P[i][0] - a[1] * (dq-innen), P[i][1] + a[0] * (dq-innen), P[i][2] + dz]; }
  }
  if (!neu) return { ...k, P };
  // Am gleichen Querschnitt des Ellbogens schwankte der Anteil des Unterarms
  // zwischen 13 und 72 %. Ein stetiges Band über die Breite der Beuge trägt
  // beide Seiten gleich. Erst mit dieser Bindung zurück in die T-Haltung.
  const gew = P.map((p, i) => {
    const g = k.G[i], s = p[0] > 0 ? 'r' : 'l', oben = 'upperarm_' + s, unten = 'lowerarm_' + s;
    if (!g.every(([n]) => n === oben || n === unten)) return g;
    const e = ort(unten), achse = eins(sub(ort('hand_' + s), ort(oben))), weg = dot(sub(p, e), achse);
    if (Math.abs(weg) > .11) return g;
    // Hinteransicht Z. 190–200: Der Innenrand liegt bei etwa 170 mm.
    // Links liegt er nach dem Rücklegen bei 159 mm, rechts bei 167 mm.
    // Die ganze Stoffbahn nach außen führen, ohne ihren Umfang zu ändern.
    // Im Gang bei 42° Beugung liegt der Außenrand 45 mm unterhalb
    // der Achse links bei 66, rechts bei 58 mm. Der Versatz für die
    // Innenseite lief bisher bis über den ganzen Unterarm. Am Außenrand
    // ab der Beuge wieder zum Versatz der rechten Bahn übergehen.
    const aussen = stufe(0,.035,e[0]-p[0]) * stufe(0,.042,weg);
    p[0] += (s === 'l' ? -.011 + .008*aussen : .003) * stufe(.11, .047, Math.abs(weg));
    const w = stufe(-.068, .068, weg);
    return [[oben, 1-w], [unten, w]].filter(([,v]) => v);
  });
  return { ...k, P, G: gew };
}

/** D1841 · Am Passenschnitt (v = 1,31 m) geriet die seitliche Zugabe
 * in den Oberärmel. G150 vorn Z. 155–190: aufliegender Ärmel, darunter
 * öffnet sich die Achsel. Den Zwickel in der Seitenbahn für beide
 * Standclips abstecken, auch den Keil unter dem Ärmelaufschlag prüfen.
 * Nur die Weite bis zum Ärmelkontakt einnehmen,
 * Armstellung und Außenmaß des Ärmels bleiben an der Aufnahme.
 * Die Nahtpunkte der Armkugel bleiben geteilt und behalten ihre Gewichte. */
function achselzwickel(jacke, haltungen) {
  const uv = maschenorte(jacke), armloch = new Set();
  jacke.karte.forEach((feld,f) => {
    if (feld[0][0] > .7) for (const i of jacke.F[f]) armloch.add(i);
  });
  const aermel = [...armloch];
  // Mit der umgeschlagenen Kante liegen am Bund zwei Lagen.
  const abstand = 2 * STOFF.feldjacke.dick;
  // Parabolische Einhüllende in Höhe und Tiefe. Krümmungsradius
  // aus halber Ärmelbreite bei 40 % des Oberarms (G150, AERMEL).
  const durchmesser = AERMEL[1][1];
  for (const [i,[,v]] of uv.entries()) {
    if (armloch.has(i) || v > 1.37) continue;
    const s = Math.sign(jacke.P[i][0]);
    let abnaeher = 0;
    for (const P of haltungen) {
      const [x,y,z] = P[i];
      if (s*x < .10) continue;
      for (const e of aermel) {
        const [u,h,t] = P[e];
        if (s*u <= 0 || s*(x-u) + abstand <= abnaeher) continue;
        const versatz = ((h-y)**2 + (t-z)**2) / durchmesser;
        abnaeher = Math.max(abnaeher, s*(x-u) + abstand - versatz);
      }
    }
    // Zur Passe hin geht die Falte in die gemeinsame Ansatznaht über.
    jacke.P[i][0] -= s * abnaeher * stufe(1.37,1.33,v);
  }
}

/** D1836 · Z. 142 an der Knopfleiste, in der Mitte noch ca. 4 px offen,
 * unten am Strickbund 9 px. Vorne bis zum Rand mitnehmen, dann auslaufen. */
function schliesse(j) {
  if (!GANG) return j;
  const P = j.P.map(([x,y,z]) => {
    const f = stufe(.14, .048, Math.abs(x)) * stufe(-.02, -.06, z) * stufe(1.48, 1.40, y);
    const oben = stufe(1.05, 1.35, y);
    return [x - Math.sign(x) * f * (.019 + .014 * oben) * stufe(.91, 1, y), y, z - .006 * f];
  });
  return { ...j, P };
}

/** So weit liegt der Schulterbesatz auf der Stoffkarte neben der Jacke (40 Kacheln zu 15 cm), D1818. */
export const TUCHPLATZ = 6;
const TUCH = zu('#3e342c'), LODEN = zu('#3b372a'), WOLLE = zu('#33302e'), HEMD = zu('#4b3f31'), ERDE = zu('#5a4a38'), HORN = zu('#2b211a'), GRAU = zu('#403b36'), GARN = zu('#6b5a41'), RIEMEN = zu('#3b2c25') /* D1825: Gurtband wie in der Studie, kein rotes Leder */, MESSINGTON = zu('#6e6040'), SAUMHOEHE = .885;
// D1841 · Grundtöne aus je fünf Stellen G150. Die schmalen
// Scheuerspuren werden erst an den Schnittkanten gebacken.
const fWachs = () => zu('#3f3127');
const fSegel = p => { const f = .74 + .5 * krume(p, .06, 5), kante = Math.max(stufe(.955, .925, p[1]), Math.abs(p[0]) > .3 ? stufe(.575, .625, Math.abs(p[0])) : 0, .7 * stufe(1.44, 1.475, p[1])), alt = klemme(stufe(.5, .82, krume(p, .1, 9)) + .8 * kante * stufe(.25, .6, krume(p, .018, 23))), erde = stufe(1.06, .93, p[1]) * stufe(.4, .75, krume(p, .04, 13)); return mischeFarbe(mischeFarbe(TUCH.map(v => v * f), TUCH.map(v => v * 1.9), .55 * alt), ERDE, .45 * erde); };
const fLoden = p => { const f = .82 + .36 * krume(p, .05, 3), alt = stufe(.52, .8, krume(p, .09, 15)); return mischeFarbe(LODEN.map(v => v * f), [LODEN[0] * 1.4, LODEN[1] * 1.3, LODEN[2] * 1.2], .5 * alt); };
const fTuch = process.env.ABRIEB ? fWachs : fSegel;
/** Die Kapuze ist jünger und dunkler als der Schulterbesatz, wie im Zielbild. */
const fKapuze = p => fLoden(p).map((c, k) => c * [.94, 1.04, 1][k]);
/** Die Lage der Kapuze am Rücken sieht man nie. Sie weicht 12 mm zurück, sonst sticht sie in tiefen Falten durch die äussere. Karte: 4 + 20 Maschen von 15,5 mm sind aussen, der Rest innen. */
function innenZurueck(k) {
  const u = new Map(); k.F.forEach((q, f) => q.forEach((e, j) => u.set(e, k.karte[f][j]))); let tief = 0; for (const [, v] of u.values()) tief = Math.max(tief, v);
  return { ...k, P: k.P.map((p, i) => { const [a, v] = u.get(i) ?? [4, 0], s = klemme(-Math.sin((a - 4) / .0155 / 40 * 2 * Math.PI) * 2.5) * stufe(tief, .8 * tief, v); return [p[0], p[1], p[2] - .012 * s]; }) };
}
/** Abstand der Axtachse hinter der Körpermitte. Steht als `axtTiefe` im Modell, `trageAmKoerper` (RegionsSzene) hängt die Axt danach auf. */
export const AXTTIEFE = .243;
/** Der Axtstiel (Achse durch 0/1,22, Richtung .42/.9, 24 mm dick) drückt eine Mulde in die weiche Kapuze. Sonst steckt er im Stoff. */
function stielmulde(k) {
  const l = Math.hypot(.42, .9), platt = .176, grund = AXTTIEFE - .032;
  return { ...k, P: k.P.map(p => { const quer = Math.abs((p[0] * .9 - (p[1] - 1.22) * .42) / l), t = 1 - stufe(.026, .085, quer); if (p[2] <= platt || t <= 0) return p; const tief = p[2] - platt, enge = (grund - platt) * (1 - Math.exp(-tief / (grund - platt))); return [p[0], p[1], platt + tief + (enge - tief) * t]; }) };
}
/** D1836 · Die gefallenen Maschen behalten ihren Ort auf dem Schnitt.
 * Nach dem Unterteilen den Umschlag und die im Profil ablesbaren Brüche
 * quer zur Bahn legen. Alle Abstände in m, Bildzeilen der G150-Ganzfigur. */
function maschenorte(k) {
  const ort = [];
  k.F.forEach((q,f) => q.forEach((e,j) => { ort[e] = k.karte[f][j]; }));
  return ort;
}
const grat = (d, b) => Math.exp(-((d / b) ** 2));
function umschlag(roh) {
  const k = verfeinere(roh, roh.P, true), uv = maschenorte(k);
  k.P = k.P.map(([x,y,z],i) => {
    const [u,v] = uv[i], a = Math.abs(u-4.5), s = Math.sign(x);
    const zeile = 577 - (y+.004)/.003107;
    // Detail unten links, x 65–116 und 240–291: Der braune Beleg
    // steht zwischen Hals und grüner Rolle. Vorn sinken beide erst an
    // der Kordel zusammen. Ganzfigur Sp. 219/259 am Hals, Z. 77–113.
    const vorn = stufe(.102,.195,a) * stufe(.322,.25,a);
    // Profilmaximum bei Spalte 565 (z = 76 mm) am hinteren Halsansatz.
    const nacken = grat(z-.076,.024);
    const bruch = grat(v-.015,.011), rolle = grat(v-.044,.010);
    const innen = stufe(.033,.008,v);
    x -= s * vorn * (.022*innen + .005*bruch + .010*grat(v-.062,.009)
      + .009*rolle);
    // G150 Profil: vom Hochpunkt bei Spalte 565 sinkt der Umschlag
    // bis Spalte 605 um 22 Bildpunkte. Nur oben absenken, die auf dem
    // Tuch ruhende untere Bahn bleibt an der Kordel liegen.
    const hals = stufe(108,86,zeile);
    y -= hals * (.006 + .031*stufe(.024,-.033,z) + .008*stufe(.116,.17,z));
    y += .012*nacken*grat(v-.020,.013)
      + vorn * (.007*bruch + .010*rolle - .016*grat(v-.031,.008)
      - .008*grat(v-.062,.008) + .008*grat(v-.081,.012));
    z -= vorn * stufe(.154,.25,a) * (.007*innen + .020*rolle + .019*grat(v-.081,.014));

    // Der Beleg liegt über dem doppelt umgelegten Tuchansatz.
    const ansatz = stufe(.13,.17,v)*stufe(.01,-.027,z);
    z -= .004*ansatz;
    y += .003*ansatz;
    // Rücken Z. 82–91: umgelegtes Blatt, darunter eine flache Mulde.
    // Zwei schräg einlaufende Kehlen von beiden Seiten, im Profil von
    // (553,88) nach (514,118) und von (542,106) nach (515,138).
    const hinten = stufe(.209,.112,a), quer = Math.abs(x), seite = stufe(.01,.085,quer);
    const rollrand = grat(v-.057,.012) - .9*grat(v-.074,.010);
    // Zur Naht hin fallen die Falten flacher aus (G150, Rückansicht).
    const schraeg = zeile + (x > 0 ? 31 : 33)*(quer/.14)**1.45;
    const falten = grat(schraeg-122,4.7) + grat(schraeg-140,4.1);
    const sack = stufe(.079,.10,v) * stufe(.19,.168,v);
    const bauch = grat(zeile-139,11) * stufe(.19,.177,v);
    z += hinten * (.012*rollrand - .010*grat(zeile-101,10) * stufe(.13,.04,quer)
      + .017*bauch - .019*seite*sack*falten);
    x += s*hinten*seite*(.004*rollrand + .002*sack - .004*sack*falten);
    // Die rechte Schulterfalte endete bei 1011 statt 1002.
    x -= .014*stufe(.084,.153,x);
    // D1845. Das Profil in G150 ist zwischen Z. 93 und 141
    // flacher als der gerundete Rücken aus dem ersten Fall.
    z -= hinten*stufe(.13,.21,z)*(.011+.007*grat(zeile-113,18));
    z += hinten*.007*stufe(.16,.19,v);
    // Am tiefsten Punkt biegt das Blatt zum Rücken zurück (Sp. 533).
    return [x, y - .003*hinten*grat(v-.075,.014), z - .007*hinten*stufe(.18,.19,v)];
  });
  return stielmulde(k);
}

/** Falten auch in der Farbe: Auf dem Grat ist das Tuch abgewetzt und heller, in der Kehle sitzt der Dreck. Höhe eines Punkts über der auf rund 2 cm geglätteten Fläche. */
function faltenton(k, ruhe) {
  const nach = k.P.map(() => new Set()); for (const q of k.F) q.forEach((a, j) => { const b = q[(j + 1) % q.length]; nach[a].add(b); nach[b].add(a); });
  const N = normalen(k.F, k.P); let g = k.P; for (let r = 0; r < 14; r++) g = g.map((p, i) => { const n = [...nach[i]]; return [0, 1, 2].map(c => .4 * p[c] + .6 * n.reduce((s, e) => s + g[e][c], 0) / n.length); });
  const h = k.P.map((p, i) => klemme(dot(sub(p, g[i]), N[i]) / .0028, -1, 1)), nah = raster(ruhe);
  return (p, c) => { const e = nah(p, 3), w = e.map(([d]) => 1 / (d + .002)), t = e.reduce((s, [, i], j) => s + w[j] * h[i], 0) / w.reduce((a, b) => a + b, 0); return t < 0 ? c.map(v => v * (1 + .5 * t)) : mischeFarbe(c, c.map(v => v * 1.7), .5 * t * (.5 + krume(p, .02, 31))); };
}
const matt = (c, saat) => p => c.map(v => v * (.85 + .3 * krume(p, .04, saat)));

/**
 * D1351: Der Ärmel endete auf der Handwurzel (x = 0,643 m, das Gelenk liegt bei 0,641), das Bündchen erst 1,6 cm dahinter auf dem Handballen: Der Daumenballen
 * stach durch die Wolle, die Hand sass ohne Handgelenk im Ärmel. Jetzt endet der Ärmel 2,6 cm davor, das Bündchen 1 cm davor an der schmalsten Stelle. Unter dem Ärmel reicht es nur 3 cm weit, länger stach es beim Drehen durch.
 */
const KURZ = .026, kuerze = n => { for (let i = 0; i < n.pos.length; i += 3) { const a = Math.abs(n.pos[i]); if (a > .5 && n.pos[i + 1] > 1.2) n.pos[i] -= Math.sign(n.pos[i]) * KURZ * stufe(.5, .64, a); } };
/** Schlauch aus Ringen um das Handgelenk: geripptes Bündchen, das unter dem Ärmel hervorschaut. */
function buendchen(t, s) {
  const arm = t.P.filter(p => p[0] * s > .53 && p[0] * s < .645 && p[1] > 1.25), R = [], B = 28;
  for (const [x, d] of [[.592, .001], [.599, .003], [.609, .0048], [.619, .0052], [.628, .0044], [.63, .0026], [.625, .0012], [.613, .0008]]) {
    const nah = arm.filter(p => Math.abs(p[0] * s - x) < .014), m = [0, 1, 2].map(k => nah.reduce((a, p) => a + p[k], 0) / nah.length);
    R.push(Array.from({ length: B }, (_, j) => { const w = j / B * 2 * Math.PI, e = [Math.cos(w), Math.sin(w)]; let r = 0, g = 0; for (const p of nah) { const u = [p[1] - m[1], p[2] - m[2]], l = Math.hypot(...u), c = (u[0] * e[0] + u[1] * e[1]) / l, q = Math.max(0, c) ** 24; r += l * q; g += q; } r = r / g + d; return [x * s, m[1] + e[0] * r, m[2] + e[1] * r]; }));
  }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B, q = [[i, j, j], [i, k, j + 1], [i + 1, k, j + 1], [i + 1, j, j]]; if (s < 0) q.reverse(); F.push(q.map(([a, b]) => a * B + b)); karte.push(q.map(([a, , u]) => [u / B * .2, a * .012])); }
  return { P, F, karte };
}
/**
 * Hemdschoss unter der Jacke: ein Ring mit weichen Falten, hinten länger. D1818: Mit der geschneiderten Hose hängt er wie in der Studie 6 bis 8 cm
 * unter der Jacke hervor, weiter als das Hosenbein darunter und vorn unter dem letzten Knopf offen.
 */
function schoss(t, hose = null) {
  const koerper = spannweite(t.P), beine = hose && spannweite(hose), spann = (y, w) => Math.max(koerper(y, w), beine ? beine(y, w) - .004 : 0), B = 96, Z = hose ? 13 : 9, LANG = hose ? .07 : 0, R = []; let r0 = new Array(B).fill(0);
  for (let z = 0; z < Z; z++) { const f = z / (Z - 1); r0 = r0.map((r, j) => Math.max(r + .0008, spann(1.03 - (.175 + LANG) * f, j / B * 2 * Math.PI) + .017)); R.push(r0.map((r, j) => { const w = j / B * 2 * Math.PI, y = 1.03 - (.152 + LANG + (hose ? .014 * stufe(.75, 1, Math.cos(w)) : 0) + .016 * stufe(.3, -.8, Math.cos(w)) + .008 * Math.sin(3 * w + 1) + .004 * Math.sin(8 * w)) * f, a = .0032 * f * (Math.sin(9 * w + Math.sin(2 * w)) + .7 * Math.sin(14 * w + 2)); return [Math.sin(w) * (r + a), y, .02 - Math.cos(w) * (r + a)]; })); }
  const SCHLITZ = Math.ceil(Z * .68); // D1818: Die offene Knopfleiste läuft oben spitz zu. Als gerader Streifen sah sie aus wie ausgestanzt.
  if (hose) for (let z = SCHLITZ; z < Z; z++) { const f = (z - SCHLITZ) / (Z - 1 - SCHLITZ), m = R[z][0].map((v, k) => (v + R[z][1][k]) / 2); for (const j of [0, 1]) R[z][j] = m.map((v, k) => v + (R[z][j][k] - v) * (.04 + .96 * f)); }
  const P = R.flat(), F = [], karte = []; for (let i = 0; i + 1 < Z; i++) for (let j = 0; j < B; j++) { const k = (j + 1) % B; if (hose && !j && i >= SCHLITZ) continue; F.push([(i + 1) * B + j, (i + 1) * B + k, i * B + k, i * B + j]); karte.push([[(j) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, (i + 1) * .023], [(j + 1) / B * 1.1, i * .023], [j / B * 1.1, i * .023]]); }
  F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); // Aussenseite nach aussen
  return { P, F, karte, G: P.map(p => schossgewichte(p, [['pelvis', 1]])) };
}
/** Stich aus Garn: 9 mm langes, 1,6 mm dickes Band quer über die Kante. */
const stich = (p, n, quer) => band([-.0045, 0, .0045].map((d, i) => ({ p: plus(plus(p, quer, d), n, i === 1 ? .0022 : .0008), n })), .0018, .5);
/** Fläche über ihrer Bildkarte: Ort, Normale und Kartenachsen an einer Stelle, örtlich linear angepasst. So entstehen Taschen mit geraden Kanten, unabhängig vom Netz darunter. */
export function kartenflaeche(k, N, weit = .009) {
  const Z = .012, zellen = new Map(), da = new Set(); k.F.forEach((q, f) => q.forEach((e, j) => { const [u, v] = k.karte[f][j], s = e + ',' + Math.round(u * 1e4); if (da.has(s)) return; da.add(s); const z = Math.floor(u / Z) + ',' + Math.floor(v / Z); (zellen.get(z) ?? zellen.set(z, []).get(z)).push([u, v, e]); }));
  return (u, v) => {
    const A = [0, 0, 0, 0, 0, 0], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], a = Math.floor(u / Z), b = Math.floor(v / Z); let m = [0, 0, 0], nah = null, zahl = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [x, y, e] of zellen.get((a + i) + ',' + (b + j)) ?? []) { const du = x - u, dv = y - v, d = du * du + dv * dv, w = Math.exp(-d / weit ** 2); if (w < 1e-3) continue; zahl++; [1, du, dv, du * du, du * dv, dv * dv].forEach((t, q) => { A[q] += w * t; }); [1, du, dv].forEach((t, q) => k.P[e].forEach((o, c) => { B[q][c] += w * t * o; })); m = plus(m, N[e], w); if (!nah || d < nah[0]) nah = [d, e]; }
    if (zahl < 4) return null; const [a00, a01, a02, a11, a12, a22] = A, c00 = a11 * a22 - a12 * a12, c01 = a02 * a12 - a01 * a22, c02 = a01 * a12 - a02 * a11, D = a00 * c00 + a01 * c01 + a02 * c02; if (Math.abs(D) < 1e-14) return null;
    const c11 = a00 * a22 - a02 * a02, c12 = a01 * a02 - a00 * a12, c22 = a00 * a11 - a01 * a01, x = [[c00, c01, c02], [c01, c11, c12], [c02, c12, c22]].map(r => [0, 1, 2].map(c => (r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]) / D)), n = eins(kreuz(x[1], x[2]));
    return { p: x[0], n: dot(n, m) < 0 ? n.map(v => -v) : n, um: eins(x[1]), auf: eins(x[2]), e: nah[1] };
  };
}
/** Aufgesetztes Stück: `ecke(s, t)` gibt die Kartenstelle, `dick(s, t)` den Abstand zum Stoff darunter. Rundum schliesst eine Kante. */
export function stueck(ort, ecke, dick, nu, nv) {
  const P = [], F = [], karte = [], uv = [], B = nu + 3; let gut = true;
  for (let j = -1; j <= nv + 1; j++) for (let i = -1; i <= nu + 1; i++) { const s = klemme(i / nu), t = klemme(j / nv), rand = i < 0 || j < 0 || i > nu || j > nv, [u, v] = ecke(s, t), o = ort(u, v); if (!o) { gut = false; P.push([0, 0, 0]); } else { let q = plus(o.p, o.n, rand ? -.001 : dick(s, t)); if (rand) q = plus(plus(q, o.um, i < 0 ? -.0008 : i > nu ? .0008 : 0), o.auf, j < 0 ? -.0008 : j > nv ? .0008 : 0); P.push(q); } uv.push([u + (i < 0 ? -.004 : i > nu ? .004 : 0), v + (j < 0 ? -.004 : j > nv ? .004 : 0)]); }
  if (!gut) { console.log('Aufsatz ohne Stoff darunter'); return { P: [], F: [], karte: [] }; }
  for (let j = 0; j + 1 < nv + 3; j++) for (let i = 0; i + 1 < B; i++) { const q = [j * B + i, j * B + i + 1, (j + 1) * B + i + 1, (j + 1) * B + i]; F.push(q); karte.push(q.map(e => uv[e])); }
  const o = ort(...ecke(.5, .5)), m = F[((nv + 2) >> 1) * (B - 1) + ((nu + 2) >> 1)], n = kreuz(sub(P[m[1]], P[m[0]]), sub(P[m[3]], P[m[0]])); if (dot(n, o.n) < 0) { F.forEach(q => q.reverse()); karte.forEach(q => q.reverse()); }
  return { P, F, karte };
}
/** Stiche rund um ein Stück, 13 mm auseinander, leicht unregelmässig. */
export function naht(ort, ecke, saat) {
  const aus = [], um = []; for (let i = 0; i <= 160; i++) { const w = i / 160 * 4, k = Math.floor(w) % 4, f = w - Math.floor(w); um.push(ecke(...[[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k])); } let weg = 0, nr = 0;
  for (let i = 0; i < 160; i++) { const d = sub([...um[i + 1], 0], [...um[i], 0]), l = Math.hypot(d[0], d[1]); weg += l; if (weg < .016 || l < 1e-6) continue; weg = 0; nr++; const o = ort(...um[i]); if (!o) continue; const dreh = .5 * (krume([nr * .37, saat, 0], 1, 3) - .5), q = eins(plus(plus([0, 0, 0], o.um, d[1] / l + dreh * d[0] / l), o.auf, -d[0] / l + dreh * d[1] / l)); aus.push(stich(plus(o.p, o.n, .0035), o.n, q)); }
  return aus;
}
/** D1836 · Das Stopftuch ersetzt Maschen der Jacke, dadurch folgt es jeder
 * Falte und hat an der Kante dieselbe Bindung. Umriss am Ellenbogen nach
 * der Nahansicht G150 (x 1098–1205, y 727–855), Ausdehnung nach der ganzen
 * Figur. Rückenstück nach der Dreiviertelansicht (1309–1340, 250–282).
 * Die eingesetzten Maschen belegen ein eigenes Stück der UV-Karte. */
function stopfe(j, N) {
  const saum = new Set(), innen = new Set(), stiche = [], karte = [...j.karte];
  for (const [u,v,b,h,umriss] of [
    [1.099,.385,.088,.116, [[27,0],[61,9],[74,28],[100,91],[87,100],[44,88],[7,72],[0,38]]],
    [.41,.995,.092,.084, [[6,3],[89,0],[100,16],[96,95],[20,100],[0,89],[2,57]]],
  ]) {
    const rand = umriss.map(([x,y]) => [u + (x/100-.5)*b,v + (y/100-.5)*h]), feld = [];
    j.karte.forEach((q,f) => {
      const x = q.reduce((s,p) => s+p[0],0)/q.length, y = q.reduce((s,p) => s+p[1],0)/q.length;
      if (Math.abs(x-u) > b/2 || Math.abs(y-v) > h/2) return;
      let drin = false;
      rand.forEach(([a,c],i) => {
        const [d,e] = rand.at(i-1);
        if ((c>y) !== (e>y) && x < a + (d-a)*(y-c)/(e-c)) drin = !drin;
      });
      if (!drin) return;
      // 27 cm pro Kachel wie die CC0-Aufnahme, gegenüber 15 cm der Jacke.
      karte[f] = q.map(([a,c]) => [2+(a-u)*.15/.27,(c-v)*.15/.27+.5]);
      feld.push(j.F[f]); j.F[f].forEach(i => innen.add(i));
    });
    for (const ring of raender(feld)) {
      // 12-nah, unten Mitte. 22 kurze Überwendlinge um den
      // tatsächlichen gezackten Umriss, auch nach der Ausdünnung.
      const laengen=ring.map((i,k)=>laenge(sub(j.P[i],j.P[ring.at(k-1)])));
      const schritt=laengen.reduce((a,b)=>a+b,0)/22;
      let weg=0, ziel=schritt/2;
      ring.forEach((i,k)=>{
        saum.add(i);
        const a=j.P[ring.at(k-1)], d=sub(j.P[i],a), l=laengen[k];
        while(l && ziel<weg+l) {
          const t=(ziel-weg)/l, ort=plus(a,d,t);
          const n=eins(plus(N[i],sub(N[ring.at(k-1)],N[i]),1-t));
          const quer=eins(kreuz(d,n));
          stiche.push(band([-.004,0,.004].map(x=>({
            p:plus(plus(ort,n,x?.00155:.0024),quer,x),n})),.0016,.5));
          ziel+=schritt;
        }
        weg+=l;
      });
    }
  }
  const P = j.P.map((p,i) => innen.has(i) ? plus(p,N[i],saum.has(i) ? .0008 : .0018) : p);
  return { jacke:{ ...j,P,karte }, stiche };
}

/** Alle Teile wie `magdkleid`: Netze mit `lage`, Hände, Rückweg in die Standhaltung. `riemen(p)` schiebt Punkte vor Jacke und Schultertuch. */
/** Köper der Hose (Lage 4): Farbe des Tuchs im Ton der bisherigen Hose, `mittel` ist deren Mittelwert. `kachel` rechnet Meter in die Kachel der Studie um. */
export async function gaengerkleid(ordner = 'assets/kleid/brachgaengerin', beinkleid = null) {
  const s = await ladeSkelett(), t = traeger(s.orte, GAENGERKOERPER), nr = s.nr, teile = new Map(), stand = s.haltung('Idle', .92), dreh = (m, p, w) => { const e = m.elements; return [0, 1, 2].map(k => e[k] * p[0] + e[4 + k] * p[1] + e[8 + k] * p[2] + e[12 + k] * w); };
  const hin = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr), p, 1)) }), her = k => ({ ...k, P: k.P.map((p, i) => dreh(mische(k.G[i], stand, nr).invert(), p, 1)) });
  const lege = (name, g, G, lage, farbe, art) => { const n = netz(g.P, g.F, g.karte, G, nr, farbe, { P: hin({ P: g.P, G }).P, zurueck: (v, i) => eins(dreh(mische(G[i], stand, nr).invert(), v, 0)) }), z = n.pos.length / 3; n.lage = Array.from({ length: z }, (_, i) => art ? art(n.uv.slice(2 * i, 2 * i + 2)) : lage); if (name) teile.set(name, n); return n; };
  const gelenk = n => { const e = stand[nr.get(n)].elements; return dreh({ elements: e }, s.orte.get?.(n) ?? s.orte[n], 1); };
  const gefallen = glatterRand(buegle(hin(lade(ordner, 'feldjacke')), .005), 8), grundschnitt = schliesse(formeAermel(gefallen, gelenk));
  const basis = beinkleid && JSON.parse(gunzipSync(readFileSync(beinkleid.datei)));
  const beintuch = GANG && basis ? her(hosenfall(hin(basis), beinkleid.schuh, hin, nr, hin(t))) : basis;
  // Erst Hemd und Strick auf der Schneiderpuppe, dann die Feldjacke
  // darüber. Die alte Ärmelkugel bestimmt die Lage der Ansatznaht.
  const koerper = hin(t), hose = beintuch && hin(beintuch);
  const innen = GANG && innenlagen({koerper,J:grundschnitt,hose});
  const J = GANG ? feldbahnen(grundschnitt,[koerper,hose,innen.hemdroh,innen.pullover,innen.rippe].filter(Boolean),gelenk) : grundschnitt;
  let T, kapuze, aufStand, achse;
  if (GANG) {
    // Armöffnung des echten Standclips, im selben Bezug am Rücken.
    const { gangstand } = await import('./mess/gliedmass.js');
    const haltung = async clip => {
      const { scene } = await gangstand('public/figuren/held/w-waldlaeufer-fein.glb',clip);
      let m;
      scene.traverse(o => { if (o.isSkinnedMesh && o.geometry.attributes._saum) m = o; });
      const knochen = m.skeleton.bones, pose = [];
      for (const [name, i] of nr) {
        const k = knochen.findIndex(b => b.name === name);
        if (k >= 0) pose[i] = knochen[k].matrixWorld.clone().multiply(m.skeleton.boneInverses[k]).multiply(m.bindMatrix);
      }
      if (clip==='Auf_Stand') {
        const mitte = (scene.getObjectByName('upperarm_l').matrixWorld.elements[12]+
          scene.getObjectByName('upperarm_r').matrixWorld.elements[12])/2;
        achse = mitte;
        aufStand = pose.map(m=>{ const a=m.clone(); a.elements[12]-=mitte; return a; });
      }
      const ruecken = nr.get('spine_03'), bezug = stand[ruecken].clone().multiply(pose[ruecken].clone().invert());
      return pose.map(a => a.premultiply(bezug));
    };
    const studienpose = await haltung('Idle');
    const legeUm = (k,von,nach) => ({...k,P:k.P.map((p,i) =>
      dreh(mische(k.G[i],nach,nr).multiply(mische(k.G[i],von,nr).invert()),p,1))});
    achselzwickel(J,[studienpose,await haltung('Auf_Stand')].map(pose=>legeUm(J,stand,pose).P));
    const uv = maschenorte(J);
    // 34-mm-Gurt. Die Zugspur sinkt bis zur halben Stoffdicke
    // in die Vorderbahn ein, der Rücken bleibt unter der Kapuze frei.
    J.P.forEach((p,i)=>{
      if (uv[i][0]>.7 || p[2]>-.035) return;
      const x=.098-.206*(1.478-p[1])/.352;
      p[2]+=.003*stufe(.022,.012,Math.abs(p[0]-x))*stufe(1.10,1.15,p[1]);
    });
    const oben = schulterlagen({koerper:legeUm(koerper,stand,studienpose),J:legeUm(J,stand,studienpose),umschlag});
    T = legeUm(oben.T,studienpose,stand);
    kapuze = legeUm(oben.K,studienpose,stand);
  } else T = glatterRand(buegle(hin(lade(ordner,'schultertuch')), .005),6);
  const NJ = normalen(J.F,J.P), NT = normalen(T.F,T.P);
  const falte = faltenton(J, her(J).P);
  const einsatz = GANG ? stopfe(J,NJ) : { jacke:J, stiche:[] };
  const jacke = saum(einsatz.jacke, .0032, .016);
  lege('Feldjacke', her(jacke), jacke.G, 0, p => GANG ? fTuch(p) : falte(p, fTuch(p)));
  if (GANG) {
    const n = teile.get('Feldjacke');
    n.fein = J.fein;
    for (let i=0; i<n.uv.length/2; i++) if (Math.abs(n.uv[2*i]-2)<.1) {
      // Rand des Stopftuchs, gedunkelter Saum entlang der Handstiche.
      const u=Math.abs(n.uv[2*i]-2),v=Math.abs(n.uv[2*i+1]-.5);
      const rand=stufe(.018,.026,Math.max(u,v));
      n.far.splice(3*i,3,...zu('#534d48').map(w=>w*(1-.26*rand)));
    }
  }
  const tuch = saum(T, .0026, GANG ? .014 : .01), tuchfalte = faltenton(T, her(T).P), bleich = zu('#51493a'), schulter = zu('#5b523e');
  const mulm = zu('#302920'), tuchort = GANG && maschenorte(tuch);
  lege('Schultertuch', her({ ...tuch, karte: tuch.karte.map(q => q.map(([u, v]) => [u + TUCHPLATZ, v])) }), tuch.G, 0, (p, _, i) => {
    if (!GANG) return tuchfalte(p, fLoden(p));
    const [u,v] = tuchort[i], lauf = Math.abs(u)+.17*(v-1.313);
    // Abgelagerter Schmutz neben den beiden Armfalten von G150.
    // Ausgeblichene Kuppe zwischen den Armfalten (Sp. 574, Z. 110).
    const grund = mischeFarbe(bleich,schulter,grat(lauf-.238,.055)*stufe(1.313,1.35,v));
    return mischeFarbe(grund,mulm,.32*(grat(lauf-.298,.012)+grat(lauf-.337,.009)));
  });
  const ort = kartenflaeche(J, NJ);
  /** Abstand eines Punkts zur äussersten der Lagen, mit Normale und Gewichten. */
  const lageZu = (lagen, p) => { let b = null; for (const l of lagen) { let g; try { g = l.nah(p, 4); } catch { continue; } if (g[0][0] > .06) continue; // `raster` wirft, wenn weit und breit kein Stoff liegt.
    let s = 0, d = 0, n = [0, 0, 0]; for (const [e, i] of g) { const w = 1 / (e + .003); s += w; d += w * dot(sub(p, l.P[i]), l.N[i]); n = plus(n, l.N[i], w); } if (!b || d / s < b.d) b = { d: d / s, n: eins(n), g: gewichte(g, l.G) }; } return b; };
  const Js = { P: J.P, G: J.G, N: NJ, nah: raster(J.P) };
  const auf = (name, g, lage, farbe) => { const nah = raster(J.P), G = g.G ?? g.P.map(p => gewichte(nah(p, 4), J.G)); lege(name, her({ ...g, G }), G, lage, farbe); };
  // Aufgesetzte Taschen: Beutel mit Kellerfalte, darüber die Klappe mit Knopf. Karte: Meter um den Rumpf, Höhe.
  const knoepfe = [], stiche = einsatz.stiche;
  for (const v of GANG ? [-1, 1] : [1]) { // D1836: Beide Patten bleiben auch unter dem Trageriemen erhalten.
    const breit = GANG ? .163 : .134, x0 = GANG ? (v<0 ? -.265 : .102) : v < 0 ? -.232 : .098, rund = (s, t) => (2 * s - 1) * (1 - (GANG ? .22 : .1) * stufe(.16, 0, t)) / 2 + .5;
    const beutel = stueck(ort, (s, t) => [x0 + breit * rund(s, t), (GANG ? .936+.161*t : .948+.128*t) + (GANG ? .015 : .004) * (2 * s - 1) ** 2 * stufe(.2, 0, t)], (s, t) => (GANG ? .005 : .003) + (GANG ? .007 : .011) * Math.min(1, 2.6 * Math.sin(Math.PI * s)) * stufe(0, .14, t) * stufe(1.15, .7, t) - .003 * Math.exp(-(((s - .5) / .05) ** 2)), 12, 8);
    const klappe = stueck(ort, (s, t) => [x0 - .005 + (breit + .01) * s, (GANG ? 1.064+.056*t : 1.046+.055*t) - (GANG ? .027 : .007) * (1 - Math.abs(2 * s - 1)) * (1 - t)], (s, t) => (GANG ? .0065 : .0045) + (GANG ? .009 : .0105) * stufe(1, .35, t) * Math.min(1, 3 * Math.sin(Math.PI * s) + .35), 12, 5);
    if(GANG) {
      // Eigene Karteninseln für die gefassten Ränder, damit ihre
      // Doppelnaht nicht auf dem Jackenrumpf dahinter durchläuft.
      for(const [g,mitte] of [[beutel,-1],[klappe,-1.30]])
        g.karte=g.karte.map(q=>q.map(([u,y])=>[mitte+u-x0-breit/2,y]));
    }
    auf('Tasche' + v, beutel, 0, p => fTuch(p).map(c => c * .94)); auf('Klappe' + v, klappe, 0, p => fTuch(p).map(c => c * 1.1)); const o = ort(x0 + breit / 2, GANG ? 1.060 : 1.057); if (o) knoepfe.push(knopf(plus(o.p, o.n, GANG ? .014 : .0155), o.n));
  }
  if (GANG) {
    // D1845. Die alten Karteninseln an der Passe springen um
    // 40 mm. Die durchgehende Leiste wird auf der getragenen Jacke
    // vom echten vorderen Rand aus abgetragen (G150, 11 px Breite).
    const auflagen = [], loecher = [], rand = raender(J.F).flat().map(i=>J.P[i]);
    const kanten = (v,y) => {
      let summe=0, x=0;
      for(const p of rand) if(v*p[0]>0 && p[2]<-.04 && Math.abs(p[0])<.10) {
        const w=grat(p[1]-y,.013);
        summe+=w; x+=w*p[0];
      }
      return x/summe;
    };
    const brust = kartenflaeche({...J,karte:J.F.map(q=>q.map(i=>{
      const [x,y,z]=J.P[i];
      return [z<-.025 ? x : x+2,y];
    }))}, NJ,.011);
    for(const v of [-1,1]) {
      const an=(s,y)=>[kanten(v,y)+v*(.003+.034*s),y];
      const leiste=stueck(brust,(s,t)=>an(s,.938+.438*t),
        s=>.0018+.001*(grat(s-.12,.10)+grat(s-.88,.10)),8,46);
      // Brust verwendet Querkoordinaten, die Abriebkarte Bogenlängen.
      // Beide Zwirne der 34-mm-Leiste an ihrer Schnittkante ausrichten.
      for(const uv of new Set(leiste.karte.flat())) {
        const y=uv[1],kante=.016+.019*klemme((1.31-y)/.23)+.023*klemme((1.07-y)/.156);
        uv[0]+=v*kante-an(0,y)[0];
      }
      auflagen.push(leiste);
      // Die durchgesteppten Enden verschwinden unter dem Schultertuch.
      const passe=stueck(brust,(s,t)=>[v*(.050+.083*s),1.361+.010*t+.006*s],
        (_,t)=>.0013+.0008*grat(t-.5,.2),17,3);
      // Nur der Beleg trägt die Naht. Die Bahn darunter bleibt frei.
      passe.karte=passe.karte.map(q=>q.map(([u,y])=>[y-1.366-1.63,Math.abs(u)]));
      auflagen.push(passe);
    }
    for (const [j,y] of [1.341,1.268,1.214,1.145,1.041,.962].entries()) {
      const u = kanten(1,y)+.020, o = brust(kanten(-1,y)-.020,y);
      if (j!==2) knoepfe.push(knopf(plus(o.p,o.n,.002),o.n));
      else for(const s of [-1,1]) stiche.push(band([0,.5,1].map(t=>({
        p:plus(plus(plus(o.p,o.n,.002+.005*t),o.um,s*(.001+.005*t)),o.auf,-.012*t*t),n:o.n})),.0016));
      // Flach umstochener Schlitz mit spitz auslaufenden Enden,
      // 19 mm lang für den Hornknopf mit 17 mm Durchmesser.
      loecher.push(stueck(brust,(s,t)=>[u+(s-.5)*.019,y+(t-.5)*(.0006+.0028*Math.sin(Math.PI*s))],
        (_,t)=>.00255-.00095*grat(t-.5,.18),6,4));
    }
    for (const u of [1,3]) {
      // Beide Ärmelbahnen laufen hinten in die Kappnaht, über den
      // letzten 5 cm liegt der Umschlag mit Riegel.
      auflagen.push(stueck(ort,(s,t)=>[u+.164+s*.008,.27+t*.294],()=>.0023,2,34));
      for(const v of [-1,1]) auflagen.push(stueck(ort,(s,t)=>[u+v*s*.193,.553+t*.051],
        (_,t)=>.002+.002*stufe(.24,0,t),22,5));
    }
    auf('Belege',verbinde(auflagen.filter(k=>k.F.length)),0,fTuch);
    auf('Knopfloecher',verbinde(loecher),0,p=>fTuch(p).map(v=>v*.60));
  } else for (const y of [1.33, 1.245, 1.16, 1.075, .99]) { let b = null; J.P.forEach((p, i) => { if (Math.abs(p[1] - y) < .012 && p[2] < 0 && p[0] < 0 && p[0] > -.14 && (!b || p[0] > b[0])) b = [p[0], i]; }); if (!b) continue; const nah = raster(J.P)(plus(J.P[b[1]], [-.02, 0, 0]), 4), p = nah.reduce((a, e) => plus(a, J.P[e[1]], .25), [0, 0, 0]), n = eins(nah.reduce((a, e) => plus(a, NJ[e[1]]), [0, 0, 0])); knoepfe.push(knopf(plus(p, n, .0012), n)); }
  { // Kappnähte: 9 mm breit, 1,3 mm hoch, an Knopfleiste, Rückenmitte, Saum und Ärmelbund. Dazu Riegel mit Knopf an den Ärmeln.
    const rund = (u, v) => ort(u, v) ?? ort(u > 0 ? u - 2 * Math.PI * .17 : u + 2 * Math.PI * .17, v), vorn = v => { const L = []; raender(J.F).flat().forEach(i => { const p = J.P[i]; if (p[2] < 0 && Math.sign(p[0]) === v && Math.abs(p[0]) < .16) L.push([p[1], Math.atan2(p[0], -(p[2] - .02)) * .17]); }); return y => { let s = 0, u = 0; for (const [h, w] of L) { const g = Math.exp(-(((h - y) / .012) ** 2)); s += g; u += g * w; } return u / s; }; }, naehte = [], linie = (q, a, b, n, hoch = true, dick = .0016) => naehte.push(stueck(rund, (s, t) => { const w = a + (b - a) * (hoch ? t : s), c = q(w); return hoch ? [c + (s - .5) * .009, w] : [w, c + (t - .5) * .009]; }, () => dick, hoch ? 1 : n, hoch ? n : 1));
    // D1836: Leiste und Brustnaht im Relief der Jacke (gaengerabrieb).
    // Die früheren Streifen durchstießen nach dem Vereinfachen den Stoff.
    if (!GANG) for (const v of [-1,1]) {
      const u = vorn(v);
      linie(y => u(y) + v * .034, .94, 1.33, 20);
    }
    linie(() => Math.PI * .17, .94, 1.3, 18); const saumlinie = [vorn(-1)(.94), vorn(1)(.94)]; linie(() => .936, saumlinie[1] + .012, Math.PI * .17 - .012, 16, false, .0052); linie(() => .936, -Math.PI * .17 + .012, saumlinie[0] - .012, 16, false, .0052);
    for (const v of [1, 3]) { linie(() => .604, v - .172, v + .172, 14, false); const u0 = v + .1; naehte.push(stueck(ort, (s, t) => [u0 - .034 + .062 * s, .57 + .024 * t + (GANG ? .012*(s-.75) : 0) + (t - .5) * .012 * stufe(.75, 1, s) * -1], () => .0042, 5, 2)); const o = ort(u0 + .014, .582); if (o) knoepfe.push(knopf(plus(o.p, o.n, .0052), o.n)); }
    auf('Naehte', verbinde(naehte.filter(g => g.F.length)), 0, p => fTuch(p).map(c => c * .82)); }
  // Flicken: rechter Ellenbogen aussen, Rücken rechts unten, mit der Tasche dort links.
  if (!GANG) [[3.138, .385, .044, .058, .5, 3], [.41, .995, .046, .042, .12, 7]].forEach(([u0, v0, b, h, rundung, saat], i) => {
    const ecke = (s, t) => { const x = 2 * s - 1, y = 2 * t - 1, w = 1.6 * (krume([x * 1.3, y * 1.3, saat], 1, 5) - .5), f = 1 - rundung * .5 * x * x * y * y; return [u0 + b * f * x * (1 + .12 * w), v0 + h * f * y * (1 - .1 * w)]; };
    const f = stueck(ort, ecke, () => .0028, 9, 9), weg = i ? 1.05 : -1.05; f.karte = f.karte.map(q => q.map(([u, v]) => [u + weg, v])); // D1825: Sieben Gewebekacheln weiter liegt kein Platz der Abriebkarte. Sonst erbte der Flicken die Scheuerspur des Ellenbogens darunter.
    auf('Flicken' + i, f, 0, matt(GRAU, saat)); stiche.push(...naht(ort, ecke, saat)); });
  // Radiale Abwicklung des gewölbten Hornrandes.
  if(GANG) for(const g of knoepfe){
    const mitte=g.P.at(-1), u=eins(sub(g.P[28],g.P[35])), v=eins(sub(g.P[31],g.P[39]));
    g.karte=g.F.map(f=>f.map(i=>[u,v].map(a=>dot(sub(g.P[i],mitte),a))));
  }
  auf('Knoepfe', verbinde(knoepfe), LEDER, () => GANG ? zu('#514036') : HORN);
  if (stiche.length) auf('Stiche', verbinde(stiche), 3, () => GANG ? zu('#b59b77') : GARN);
  if (GANG) {
    // Ein Stück vom Hals bis zum Rücken. Die Mulde drückt nur unter dem Stiel,
    // die Steppnaht folgt anschließend der verformten Mittelkante.
    const K = kapuze;
    const N = normalen(K.F,K.P), falz = saum(K, .003, .012), uv = maschenorte(falz);
    // G150 Sp. 200/533/929: Im Gegenlicht des Prüfstands war vor
    // allem die Rückseite zu grün. Getragene Kanten erhielten sich
    // heller als die tiefen, vor dem Scheuern geschützten Brüche.
    const dunkel = zu('#3d392d'), aussen = zu('#474437'), futter = zu('#503d30');
    lege('Kapuzensack', her(falz), falz.G, 0, (_, __, i) => {
      const [u,v] = uv[i];
      const a = Math.abs(u-4.5), grund = mischeFarbe(dunkel,aussen,stufe(.10,.18,a));
      const schmutz = .45*(grat(v-.031,.009)+grat(v-.062,.008))*stufe(.12,.2,a);
      const kante = grat(v-.044,.009)*stufe(.17,.22,a);
      const umbruch = mischeFarbe(grund,bleich,kante);
      return mischeFarbe(mischeFarbe(umbruch,mulm,schmutz), futter, stufe(.024,.019,v)*stufe(.080,.148,a));
    });
    const mitte = new Map();
    K.F.forEach((q, f) => q.forEach((i,j) => {
      const [u,v] = K.karte[f][j];
      if (Math.abs(u-4.5) < .0001 && v >= .028) mitte.set(v, i);
    }));
    // 13-nah unten links, eine dünne Stichreihe auf der Falz, daneben der
    // grüne Grund. Die 9 mm breite Falz behält die Auflösung der Nahtkarte.
    const bahn = [...mitte].sort(([a],[b]) => a-b).map(([,i]) => ({ p: K.P[i], n:N[i] }));
    const naht = band(bahn, .009, 5.15);
    naht.karte = naht.karte.map(q => q.map(([u,v]) => [5.15 + (u-5.15)*14/9,v]));
    naht.P = naht.P.map((p,i) => plus(p,bahn[Math.floor(i/7)].n, i%7 === 3 ? -.0003 : .001));
    const nahtgrund = zu('#414335');
    auf('Kapuzennaht', { ...naht, G: naht.P.map(() => [['spine_03',1]]) }, 0,
      () => nahtgrund);
    // Kordel im offenen Ausschnitt (vorn Z. 108–120), Enden in der Falz.
    for (const v of [-1,1]) {
      const schnur = band([[38,108,-72],[26,111,-78],[15,114,-82],[9,117,-82],[6,120,-80]]
        .map(([x,y,z]) => ({p:[v*x/1000,(577-y)*.003107-.004,z/1000], n:[0,0,-1]})), .004, .45);
      auf('Kordel'+v, { ...schnur, G: schnur.P.map(() => [['spine_03',1]]) }, 3, () => GARN);
    }
  } else {
    const K = stielmulde(innenZurueck(buegle(hin(lade(ordner, 'kapuze')), .004))), sackfalte = faltenton(K, her(K).P); lege('Kapuzensack', her(K), K.G, 0, p => process.env.ABRIEB ? fKapuze(p) : sackfalte(p, fKapuze(p))); // Fällt seit D923 selbst als Stoff.
    { // Kappnaht über die Mitte der Kapuze, aussen am Rücken (Karte: siehe `kapuze` in `gaengerschnitt.mjs`).
      const g = stueck(kartenflaeche(K, normalen(K.F, K.P)), (s, t) => [4.155 + .011 * (s - .5), .008 + .172 * t], s => .0018 + .0008 * Math.sin(Math.PI * s), 3, 30); if (g.F.length) { const nah = raster(K.P), G = g.P.map(p => gewichte(nah(p, 4), K.G)); lege('Kapuzennaht', her({ ...g, G }), G, 0, p => fKapuze(p).map(c => c * 1.35)); } }
  }
  // Pullover: Vorderseite im offenen Ausschnitt, mit rundem Halsbund.
  const F = t.F.filter(q => { const m = [0, 1, 2].map(k => q.reduce((x, i) => x + t.P[i][k], 0) / 4); return m[1] > .9 && m[1] < 1.43 && Math.abs(m[0]) < .13 && m[2] < .02; }), v = verdichte(F, t.P), pull = glatterRand({ P: v.P.map((p, i) => plus(p, t.N[v.von[i]], .007)), F: v.F, G: v.von.map(i => t.G[i]), karte: v.F.map(q => q.map(i => [v.P[i][0], v.P[i][1]])) }, 10), ps = saum(pull, .003, .008);
  const drunter = (g, abstand, wo, bezug = Js) => { const steh = hin(g); return her({ ...steh, P: steh.P.map(p => { const w = wo(p); if (!w) return p; const e = lageZu([bezug], p); return e && e.d > -abstand ? plus(p, e.n, -w * (e.d + abstand)) : p; }) }); };
  const pu = GANG ? her(innen.pullover) : drunter(ps, .005, () => 1);
  let halsbezug;
  if (GANG) {
    // Die Anpassung der Halshaut in heldfein benutzt die vereinfachte
    // Strickfläche. Ihr Bezug bleibt der offene Schnitt von D1825, sonst
    // ändert selbst der tiefere Bund die Auswahl der Dreiecke am Hals.
    const offen = formeAermel(gefallen, gelenk, false);
    const bezug = drunter(ps, .005, () => 1, { ...offen, N: normalen(offen.F,offen.P), nah: raster(offen.P) });
    halsbezug = lege(null, bezug, bezug.G, 1, matt(WOLLE, 6));
    lege('Unterhemd',her(innen.unterhemd),innen.unterhemd.G,3,()=>zu('#282320'));
    lege('Strickpullover',pu,pu.G,1,()=>zu('#332c28'));
    lege('Rippbund',her(innen.rippe),innen.rippe.G,2,()=>zu('#473f39'));
  } else lege('Pullover', pu, pu.G, 1, matt(WOLLE, 6));
  teile.forEach(kuerze);
  const B = verbinde([-1, 1].map(v => GANG ? strickbund(t,v) : buendchen(t, v))); lege('Buendchen', B, gewichteVon(B.P, t), 2, GANG ? ()=>zu('#473f39') : matt(WOLLE.map(v => v * 1.35), 8));
  const Hb = GANG ? her(innen.hemdroh) : drunter(schoss(t, beintuch?.P.filter((p, i) => p[1] > .74 && p[1] < .98)), .009, p => stufe(SAUMHOEHE - .03, SAUMHOEHE, p[1]));
  // D1818: Mit eigenen Gewichten schob das hintere Bein den Hemdschoss durch die Jacke. Er folgt jetzt der Jacke, unter der er liegt, und unter ihrem Saum den Beinen.
  // D1825: Mit den neuen Gewichten wird es aus derselben Standhaltung zurückgelegt. Vorher rutschte es dabei 1 cm vor die Jacke und warf Schatten auf sie, ohne selbst zu sehen zu sein.
  if (beinkleid && !GANG) { const aussen = her(J).P, nah = raster(aussen), steh = hin(Hb); Hb.G = Hb.P.map((p, i) => { const w = stufe(SAUMHOEHE - .04, SAUMHOEHE, p[1]), m = new Map(Hb.G[i].map(([b, v]) => [b, v * (1 - w)])); for (const [b, v] of gewichte(nah(p, 8), J.G)) m.set(b, (m.get(b) ?? 0) + v * w); const l = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), n = l.reduce((a, b) => a + b[1], 0); return l.map(([b, v]) => [b, v / n]); }); Hb.P = her({ ...steh, G: Hb.G }).P; }
  const hs = GANG ? her(innen.hemd) : saum(Hb, beinkleid ? .0036 : .0016, beinkleid ? .003 : .006);
  if (GANG) for(const p of hs.P) {
    // Saumrisse vorn Z. 296–315, Mitte tiefer, zur Seite hin
    // hochgezogen. Brüche bei x 184, 209, 250, 276 der Studie.
    const x=240-p[0]/.003107, unten=stufe(.93,.85,p[1]);
    const welle = grat(x-184,9)-grat(x-209,12)+grat(x-250,7)-grat(x-276,10);
    // Die Kette löst sich schon 6 mm vor der alten Kante auf.
    // So liegt die Mitte des Fransenstreifens auf dem bisherigen Saum.
    p[1]+=unten*(.006+.009*welle+.002*stufe(.05,.18,Math.abs(p[0])));
    p[0]*=1+.09*unten;
  }
  if (GANG) {
    // Unter der Hemdkante aufgelöste Kettfäden. Die Maske bezieht
    // ihre Längen vom Scan, v = 2 m kennzeichnet den 12-mm-Streifen.
    for(const ring of raender(Hb.F)) {
      let u=0;
      ring.forEach((i,j)=>{
        const k=ring.at(j-1), a=hs.P[i], b=hs.P[k];
        if(Math.max(a[1],b[1])>.884 || Math.abs(a[1]-b[1])>.012) return;
        const m=hs.P.length, l=laenge(sub(b,a));
        if(l<.001) return;
        hs.P.push(plus(a,[0,-1,0],.012),plus(b,[0,-1,0],.012));
        hs.G.push(hs.G[i],hs.G[k]);
        hs.F.push([i,k,m+1,m]);
        hs.karte.push([[u+l,2],[u,2],[u,2.012],[u+l,2.012]]);
        u+=l;
      });
    }
  }
  lege('Hemdschoss', hs, hs.G, 3, GANG ? ()=>zu('#524133') : p => mischeFarbe(matt(HEMD, 4)(p), ERDE, .4 * stufe(.95, .86, p[1])));
  if(GANG) {
    // Saum vorn Sp. 445–617, Z. 1120–1152. Nur die ausgekämmten
    // Kettfäden im letzten Zentimeter aufhellen, der Umriss bleibt.
    const h=teile.get('Hemdschoss'), tief=new Map();
    const spalte=i=>Math.round(h.pos[3*i]/.016)+'/'+Math.sign(h.pos[3*i+2]);
    for(let i=0;i<h.pos.length/3;i++) {
      const k=spalte(i);
      tief.set(k,Math.min(tief.get(k)??Infinity,h.pos[3*i+1]));
    }
    for(let i=0;i<h.pos.length/3;i++) {
      const y=h.pos[3*i+1],rand=stufe(.011,0,y-tief.get(spalte(i)))*stufe(.884,.854,y);
      for(let j=0;j<3;j++) h.far[3*i+j]*=1+.44*rand;
    }
  }
  // D1818: Beim Gehen und beim Hieb stach der Hemdschoss hinten durch die Jacke. Über ihrem Saum liegt er in der Tiefe 6 cm dahinter (`lagenstoff.ts`), wie der Bund der Magd.
  if (beinkleid && !GANG) { const n = teile.get('Hemdschoss'); n.lage = n.lage.map((l, i) => l + .3 * stufe(SAUMHOEHE - .004, SAUMHOEHE + .012, n.pos[3 * i + 1]) * stufe(.42, .6, Math.abs(Math.atan2(n.pos[3 * i], .02 - n.pos[3 * i + 2])))); } // Nicht in der offenen Front: Dort läge er hinter dem Pullover.
  if (beinkleid) { // D1818: Hose aus dem Schnittmuster, gefallen in `schneiderei/hose.py`, zurückgelegt von `schneiderei/gaengerhose.mjs`.
    const h = beintuch, steh = hin(h), ton = faltenton(steh, h.P), grund = matt(beinkleid.mittel, 12), karte = h.karte.map(q => q.map(e => e.map(v => v / beinkleid.kachel * .3)));
    if(GANG) {
      // Seitenansichten, helle 4 mm breite Kappkante. Der äußere
      // Umbruch des Köpers liegt am größten |u| jeder Schnittreihe.
      const reihen=new Map();
      h.karte.forEach((q,i)=>{
        if(h.teil[i]) return;
        q.forEach(([u,v],j)=>{
          const e=h.F[i][j], x=h.P[e][0], k=Math.sign(x)+'/'+v;
          if(v<-.78||v>.04||Math.abs(x)<.126||Math.abs(u)>.30) return;
          if(Math.abs(u)>(reihen.get(k)?.u??0)) reihen.set(k,{e,u:Math.abs(u),v});
        });
      });
      const N=normalen(h.F,h.P);
      for(const seite of [-1,1]) {
        const r=[...reihen.values()].filter(({e})=>h.P[e][0]*seite>0).sort((a,b)=>a.v-b.v);
        let vor;
        for(const {e,v} of r) {
          const m=h.P.length;
          for(const d of [-.002,0,.002]) {
            h.P.push(plus(plus(h.P[e],N[e],d?-.001:.0015),[0,0,seite],d));
            h.G.push(h.G[e]);
          }
          if(vor && laenge(sub(h.P[e],h.P[vor.e]))<.037) {
            for(let j=0;j<2;j++) for(const f of [[m+j-3,m+j,m+j+1],[m+j-3,m+j+1,m+j-2]]) {
              h.F.push(f); h.teil.push(2);
              karte.push(f.map(i=>[(i-m+3)%3*.002,i<m?vor.v:v]));
            }
          }
          vor={e,v};
        }
      }
    }
    for (const [name, wahl, f] of [['Hose', 0, 1], ['Hosenbesatz', 1, .9],...(GANG ? [['Hosennaht',2,1.58]] : [])]) { const F = h.F.map((q, i) => [q, i]).filter(([, i]) => h.teil[i] === wahl), v = verdichte(F.map(e => e[0]), h.P); lege(name, { P: v.P, F: v.F, karte: F.map(e => karte[e[1]]) }, v.von.map(i => h.G[i]), KOEPER, GANG ? ()=>zu('#39302b').map(c=>c*f) : p => ton(p, grund(p).map(c => c * f))); } }
  // ---- Umhängetasche: Riemen von der rechten Schulter zur linken Hüfte, straff über Schultertuch, Jacke und Pullover. Gerechnet in der Standhaltung.
  const sitz = (() => {
    if (GANG) {
      // D1845. Nur die Rückansicht ist maßgebend. Spalten 866–915,
      // Z. 243–307. Auflage hinter dem Hüftbogen mit der äußeren
      // Lasche hinter der Hand. Rücksprung am Boden 6 Bildpunkte.
      const rumpf = her(J), y = .914+.040+.040;
      const n = eins([-.63,0,.78]), quer = [-n[2],0,n[0]];
      const schale = rumpf.P.filter((p,i)=>Math.abs(p[1]-y)<.09 &&
        rumpf.G[i].every(([k])=>/^(spine|pelvis|thigh)/.test(k)));
      const weit = Math.max(...schale.map(p=>dot(p,n)));
      const p = plus([-.024,y,-.035],n,weit);
      return {p,n,quer,g:[['pelvis',1]]};
    }
    const Jb = her(J), w = -.86, y = .97, r = spannweite(Jb.P.filter(p => Math.abs(p[0]) < .3 && p[1] < 1.2)), n = [Math.sin(w), 0, -Math.cos(w)], weit = Math.max(...[-.05, -.02, .02, .05, .08].map(d => r(y + d, w))), p = [n[0] * weit, y, .02 + n[2] * weit], nah = raster(Jb.P)([p[0], 1.02, p[2]], 12); const h = -.62; return { p, n: [Math.sin(h), 0, -Math.cos(h)], quer: [Math.cos(h), 0, Math.sin(h)], g: gewichte(nah, Jb.G) }; })(); // Sie hängt frei und schaut weiter nach vorn als die Hüfte dahinter.
  { const Ps = hin(pu), Ns = normalen(Ps.F, Ps.P), Q = [[J.P, NJ], [T.P, NT], [Ps.P, Ns]], ecke = v => dreh(mische(sitz.g, stand, nr), plus(plus(plus(sitz.p, sitz.quer, v * (GANG ? .069 : .052)), sitz.n, GANG ? .020 : .004), [0, 1, 0], GANG ? .093-.069*v*.105 : .048), 1), S = [.098, 1.478, .018];
    const bahn = (seite, ziel) => { // Seite −1 vorn, +1 hinten: gerade im Aufriss, in der Tiefe die straffe Hülle über allem, was darunter liegt.
      const Z = 32, L = []; for (let i = 0; i <= Z; i++) { const f = i / Z, x = S[0] + (ziel[0] - S[0]) * f, y = S[1] + (ziel[1] - S[1]) * f; let z = null, n = [0, 0, 0]; for (const [P, N] of Q) P.forEach((p, j) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d > .017 || N[j][2] * seite < -.2) return; if (z === null || p[2] * seite > z) z = p[2] * seite; n = plus(n, N[j], 1 - d / .02); }); L.push({ x, y, z, n: eins(n) }); }
      L[0].z ??= S[2] * seite; L[Z].z = ziel[2] * seite; for (let i = 1; i < Z; i++) L[i].z ??= -9; for (let r = 0; r < 900; r++) for (let i = 1; i < Z; i++) L[i].z = Math.max(L[i].z, (L[i - 1].z + L[i + 1].z) / 2 - (GANG && seite>0 ? .003 : 0));
      for (let r = 0; r < 14; r++) for (let i = 1; i < Z; i++) L[i].n = eins([0, 1, 2].map(k => L[i - 1].n[k] + 2 * L[i].n[k] + L[i + 1].n[k])); for (let r = 0; r < 3; r++) for (let i = 1; i < Z; i++) L[i].z = Math.max(L[i].z, .25 * L[i - 1].z + .5 * L[i].z + .25 * L[i + 1].z);
      return L.map(({ x, y, z, n }) => ({ p: plus([x, y, z * seite], n, .0045), n })); };
    // Das Vorderband umrundet bei der seitlichen Aufhängung den
    // Schoß. Den bisherigen geraden Zug am Übergang in die Flanke
    // beenden. Am Rücken hängt der Gurt direkt im hinteren Ring.
    const vorne = ecke(1), rueck = ecke(-1);
    const vorn = bahn(-1, GANG ? [-.108,1.126,-.081] : vorne), hinten = bahn(1,rueck), schnallen = [];
    if (GANG) {
      const start = vorn.at(-1);
      const schale = J.P.filter((p,i)=>!J.G[i].some(([k,w])=>/arm|hand/.test(k)&&w>.1));
      const r = spannweite(schale), winkel = p=>Math.atan2(p[0],.02-p[2]);
      const a = winkel(start.p), b = winkel(vorne);
      for (let j=1; j<=14; j++) {
        const f=j/14, t=a+(b-a)*f, y=start.p[1]+(vorne[1]-start.p[1])*f;
        const radial = [Math.sin(t),0,-Math.cos(t)];
        const weite = p=>Math.hypot(p[0],.02-p[2]);
        const weg=Math.max(weite(start.p)*(1-f)+weite(vorne)*f,r(y,t)+.008);
        const p=plus([0,y,.02],radial,weg);
        vorn.push({p:j===14 ? vorne : p,n:radial});
      }
      // Zug über die Flanke. Die Stützpunkte am Übergang von der
      // vorderen Bahn zum Bogen verteilen, die Schulter schließen.
      for (let k=0;k<8;k++) {
        const alt = vorn.map(a=>a.p);
        for(let i=24;i<vorn.length-1;i++) {
          const p = alt[i].map((x,j)=>.5*x+.25*(alt[i-1][j]+alt[i+1][j]));
          const t = winkel(p), radial = [Math.sin(t),0,-Math.cos(t)];
          const druck = r(p[1],t)+.004-Math.hypot(p[0],p[2]-.02);
          vorn[i]={p:plus(p,radial,Math.max(0,druck)),n:radial};
        }
      }
      // Am Rücken bis an die Lasche der gefallenen Bahn folgen.
      // Senkrechter Strahl auf die Rückseite, Ärmel bleiben außen vor.
      for(let i=8;i<hinten.length-1;i++){
        const {p}=hinten[i];
        let z=-Infinity;
        for(const f of J.F){
          if(f.some(k=>J.G[k].some(([name,w])=>/arm|hand/.test(name)&&w>.1))) continue;
          for(let j=2;j<f.length;j++){
            const a=J.P[f[0]],b=sub(J.P[f[j-1]],a),c=sub(J.P[f[j]],a);
            const d=b[0]*c[1]-b[1]*c[0],x=p[0]-a[0],y=p[1]-a[1];
            if(Math.abs(d)<1e-10) continue;
            const u=(x*c[1]-y*c[0])/d,v=(y*b[0]-x*b[1])/d;
            if(u>=0&&v>=0&&u+v<=1) z=Math.max(z,a[2]+u*b[2]+v*c[2]);
          }
        }
        if(z>.04) p[2]+=(z+.005-p[2])*stufe(8,15,i)*stufe(32,29,i);
      }
      const bruecke = vorn[0].p.map((x,k)=>(x+hinten[0].p[k])/2);
      bruecke[1]=Math.max(vorn[0].p[1],hinten[0].p[1]);
      for (const gurt of [vorn,hinten]) gurt[0]={p:bruecke,n:[0,1,0]};
    }
    // G150: vorn ein Rahmen bei (232,146), weiter unten nur ein
    // schmaler Riemenhalter bei (259,198). Hinten bleibt der Schieber.
    for (const [L, i] of [[vorn, GANG ? 11 : 8], [vorn, GANG ? 24 : 20], [hinten, GANG ? 24 : 17]]) { const { p, n } = L[i], laengs = eins(sub(L[i + 1].p, L[i - 1].p)), quer = eins(kreuz(laengs, n)), stab = (a, b) => schnallen.push(richteAus(band([a, b].map(([x, y]) => ({ p: plus(plus(plus(p, quer, x), laengs, y), n, .0042), n })), .0042), plus(p, n, .002))); if (GANG && L === vorn && i === 24) { stab([-.02,0],[.02,0]); continue; } stab([-.023, -.014], [.023, -.014]); stab([-.023, .014], [.023, .014]); stab([-.021, -.016], [-.021, .016]); stab([.021, -.016], [.021, .016]); stab([-.02, 0], [.02, 0]); }
    if (GANG) for (const gurt of [vorn,hinten]) {
      // Das Ende des 34-mm-Gurts läuft durch den Ring und
      // schlägt auf die Lasche der Tasche zurück.
      const {p,n} = gurt.at(-1), auf = eins(sub(gurt.at(-2).p,p)), q = eins(kreuz(auf,n));
      const ring = Array.from({length:21},(_,j)=>{
        const a = j*Math.PI/10;
        return {p:plus(plus(p,q,.021*Math.cos(a)),auf,.012*Math.sin(a)),n};
      });
      schnallen.push(band(ring,.0042));
      gurt.push({p:plus(plus(p,n,.004),auf,-.008),n},{p:plus(plus(p,n,.008),auf,-.017),n});
    }
    const nah = raster([...J.P, ...T.P]), GG = [...J.G, ...T.G], riemen = verbinde([band(vorn, .034), band(hinten, .034, .2)]), leg = (name, g, lage, farbe) => {
      // Die Ringe sind am Beutel angenäht. Am Arm vorbei darf der
      // Riemen keine Ärmelgewichte erben.
      const G = g.P.map(p => {
        if (!GANG) return gewichte(nah(p,6),GG);
        const unten = stufe(1.18,1.06,p[1]), oben = stufe(1.18,1.36,p[1]);
        return [['pelvis',unten],['spine_02',1-unten-oben],['spine_03',oben]].filter(([,w])=>w>0);
      });
      lege(name, her({ ...g, G }), G, lage, farbe);
    };
    leg('Riemen', riemen, 3 /* gewebtes Gurtband */, GANG ? ()=>zu('#564035') : p => RIEMEN.map(v => v * (.8 + .4 * krume(p, .03, 4)))); leg('Schnallen', verbinde(schnallen), MESSING, () => GANG ? zu('#987246') : MESSINGTON); }
  const posiere = (n,bindung=stand) => { const aus = { pos: [], nor: [], idx: n.idx }; for (let i = 0; i < n.pos.length / 3; i++) { const m = new Array(16).fill(0); for (let k = 0; k < 4; k++) { const w = n.gew[4 * i + k]; if (w) bindung[n.gel[4 * i + k]].elements.forEach((v, e) => { m[e] += v * w; }); } const f = { elements: m }; aus.pos.push(...dreh(f, n.pos.slice(3 * i, 3 * i + 3), 1)); aus.nor.push(...eins(dreh(f, n.nor.slice(3 * i, 3 * i + 3), 0))); } return aus; };
  const hemd = { /* vor dem Säumen: nur die Aussenseite, sonst heben sich die Normalen auf */ P: Hb.P, G: Hb.G, N: normalen(Hb.F, Hb.P), nah: raster(Hb.P) };
  return { teile, halsbezug, haende: haende(t.koerper, s), orte: s.orte, posiere, studienstand:n=>({...posiere(n,aufStand),achse, haut:t.P.map((p,i)=>dreh(mische(t.G[i],aufStand,nr),p,1)), flaechen:t.F}), sitz: { ...sitz, g: sitz.g.map(([k, w]) => [nr.get(k), w]) }, hemd: p => { const e = lageZu([hemd], p); return e && { ...e, g: e.g.map(([k, w]) => [nr.get(k), w]) }; } };
}

/** Zusammenhängende Teile eines Netzes, gleiche Orte zählen als verbunden. */
function inseln(n) {
  const z = n.pos.length / 3, v = Uint32Array.from({ length: z }, (_, i) => i), w = i => { while (v[i] !== i) i = v[i] = v[v[i]]; return i; }, ort = new Map(), aus = new Map();
  for (let i = 0; i < z; i++) { const s = n.pos.slice(3 * i, 3 * i + 3).map(x => Math.round(x * 1e4)).join(); if (ort.has(s)) v[w(i)] = w(ort.get(s)); else ort.set(s, i); }
  for (let i = 0; i < n.idx.length; i += 3) { v[w(n.idx[i])] = w(n.idx[i + 1]); v[w(n.idx[i + 1])] = w(n.idx[i + 2]); }
  for (let i = 0; i < n.idx.length; i += 3) { const r = w(n.idx[i]), a = aus.get(r) ?? aus.set(r, { idx: [], lo: [9, 9, 9], hi: [-9, -9, -9] }).get(r); for (let q = 0; q < 3; q++) { const e = n.idx[i + q]; a.idx.push(e); for (let c = 0; c < 3; c++) { a.lo[c] = Math.min(a.lo[c], n.pos[3 * e + c]); a.hi[c] = Math.max(a.hi[c], n.pos[3 * e + c]); } } }
  return [...aus.values()];
}
/** Von den Aufsätzen der Studie bleibt die Umhängetasche. Knopfleiste, Saum und Brusttaschen waren zerrissen, der Riemen zu starr. */
export function teileTasche(n) { return { ...n, idx: inseln(n).filter(a => (a.lo[0] + a.hi[0]) / 2 < -.09 && a.lo[0] > -.2 && a.hi[0] < -.05 && a.hi[1] < 1.07 && a.hi[2] < -.06).flatMap(a => a.idx) }; }
/** Hängt die Tasche der Studie an ihren Platz: gedreht wie die Hüfte dort, ein Drittel flacher, starr mit einem Satz Gewichte. */
export function haengeTasche(netze, sitz) {
  const P = netze.flatMap(n => Array.from({ length: n.pos.length / 3 }, (_, i) => n.pos.slice(3 * i, 3 * i + 3))), lo = [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...P.map(p => p[k]))), m = lo.map((v, k) => (v + hi[k]) / 2); let a = 0, b = 0, c = 0; for (const p of P) { const x = p[0] - m[0], z = p[2] - m[2]; a += x * x; b += x * z; c += z * z; }
  const w = .5 * Math.atan2(2 * b, a - c), quer = [Math.cos(w), 0, Math.sin(w)], raus = eins([quer[2], 0, -quer[0]]); if (raus[2] > 0) { raus[0] *= -1; raus[2] *= -1; } if (!GANG && dot(quer, sitz.quer) < 0) quer.forEach((v, k) => { quer[k] = -v; });
  const T = P.map(p => dot(sub(p, m), raus)), tief = Math.min(...T), FLACH = .66, wandle = (v, ort) => { const q = dot(v, quer), r = dot(v, raus); return ort ? plus(plus([sitz.p[0], sitz.p[1] + v[1], sitz.p[2]], sitz.quer, q), sitz.n, (r - tief) * FLACH + .004) : eins(plus(plus([0, v[1], 0], sitz.quer, q), sitz.n, r / FLACH)); };
  const G = sitz.g, s = G.reduce((x, g) => x + g[1], 0); for (const n of netze) for (let i = 0; i < n.pos.length / 3; i++) { wandle(sub(n.pos.slice(3 * i, 3 * i + 3), m), true).forEach((v, k) => { n.pos[3 * i + k] = v; }); wandle(n.nor.slice(3 * i, 3 * i + 3), false).forEach((v, k) => { n.nor[3 * i + k] = v; }); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = G[k]?.[0] ?? 0; n.gew[4 * i + k] = (G[k]?.[1] ?? 0) / s; } }
}
/** Hosenbund unter das Hemd: Über dem Saum folgt die Hose dem Hemd und bleibt 9 mm dahinter, weiter oben fällt sie weg. */
export function hoseDrunter(n, hemd, ab = .79, voll = .875) {
  const idx = []; for (let t = 0; t < n.idx.length; t += 3) if ([0, 1, 2].some(k => n.pos[3 * n.idx[t + k] + 1] < .985)) idx.push(...n.idx.slice(t, t + 3)); n.idx = idx;
  for (let i = 0; i < n.pos.length / 3; i++) { const p = n.pos.slice(3 * i, 3 * i + 3), w = stufe(ab, voll, p[1]); if (!w) continue; const e = hemd(p); if (!e) continue; if (e.d > -.009) plus(p, e.n, -w * (e.d + .009)).forEach((v, k) => { n.pos[3 * i + k] = v; });
    const g = new Map(); for (let k = 0; k < 4; k++) g.set(n.gel[4 * i + k], (g.get(n.gel[4 * i + k]) ?? 0) + n.gew[4 * i + k] * (1 - w)); for (const [b, v] of e.g) g.set(b, (g.get(b) ?? 0) + v * w); const l = [...g].sort((x, y) => y[1] - x[1]).slice(0, 4), s = l.reduce((x, y) => x + y[1], 0); for (let k = 0; k < 4; k++) { n.gel[4 * i + k] = l[k]?.[0] ?? 0; n.gew[4 * i + k] = (l[k]?.[1] ?? 0) / s; } }
}

/** D1845 · Grundhäutung vor dem Stoffgang. Binderaum in m, Maße am
 * Auf_Stand. Erst nach der Vereinfachung sind beide Seiten der UV-Nähte
 * bekannt. Die Eckenfolge bleibt für _STEUER und die Stoffketten erhalten. */
export async function grundhaut(quelle,ziel) {
  const {bereit,io,normiere}=await import('./schneiderei/einkleiden.mjs');
  const {gangstand}=await import('./mess/gliedmass.ts');
  const T=await import('three');
  const {EXTMeshoptCompression}=await import('@gltf-transform/extensions');
  await bereit;
  const d=await io.read(quelle), kn=d.getRoot().listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  const netz=kn.getMesh(), p=netz.listPrimitives()[0], I=p.getIndices().getArray();
  const attr=s=>p.getAttribute(s), pos=attr('POSITION'), W=attr('WEIGHTS_0'), J=attr('JOINTS_0');
  const namen=netz.getExtras().stuecke, gelenke=kn.getSkin().listJoints().map(b=>b.getName());
  const ids=Array.from({length:pos.getCount()},(_,i)=>i), art=ids.map(i=>namen[attr('_STUECK').getScalar(i)]);
  const P=ids.map(i=>pos.getElement(i,[])), G=ids.map(i=>W.getElement(i,[]).map((w,k)=>[J.getElement(i,[])[k],w]).filter(([,w])=>w));
  const UV=ids.map(i=>attr('TEXCOORD_0').getElement(i,[]).map(x=>x*.15));
  const {scene}=await gangstand(quelle,'Auf_Stand'), m=scene.getObjectByName(kn.getName());
  const stand=(o,i)=>o.getVertexPosition(i,new T.Vector3()).applyMatrix4(o.matrixWorld);
  const S=ids.map(i=>stand(m,i));
  const feld=ids.filter(i=>art[i]==='Feldjacke'||art[i]==='Hose'&&S[i].y>.60);
  const nah=raster(feld.map(i=>P[i])), suche=(x,n)=>nah(x,n).map(([z,j])=>[z,feld[j]]);
  // Eine gemeinsame Stützfläche. Raumkontakt erfasst auch Nahtzwillinge
  // ohne gemeinsame Indizes. Sechs Jacobi-Schritte über zwei Dreiecksringe.
  const nachbarn=feld.map(i=>suche(P[i],16));
  const mittel=(liste,g)=>{
    const summe=new Map();
    for(const [w,i] of liste) for(const [k,a] of g[i]) summe.set(k,(summe.get(k)??0)+a*w);
    return normiere(summe);
  };
  let weich=G.slice();
  for(let j=0;j<6;j++){
    const alt=weich;
    weich=alt.slice();
    feld.forEach((i,k)=>weich[i]=mittel(nachbarn[k].map(([z,l])=>[1/(.0001+z*z),l]),alt));
  }
  const vorbild=x=>{
    const f=suche(x,24), r=f.at(-1)[0]+.001;
    return mittel(f.map(([z,i])=>[(1-z/r)**2,i]),weich);
  };
  const becken=gelenke.indexOf('pelvis'), links=gelenke.indexOf('thigh_l'), rechts=gelenke.indexOf('thigh_r');
  const mischen=(a,b,t)=>mittel([[1-t,0],[t,1]],[a,b]);
  // Schoß vorn 35 bis 55 %, hinten 20 %. Über dem Hemdrand folgen auch
  // Strick und Jacke der angehobenen Seite. Bindung zur Taille auslaufen.
  function fuehre(x) {
    const [u,y,z]=x, g=vorbild(x);
    if(y>1.08||Math.abs(u)>.27) return g;
    // An der Öffnung tragen beide Beine. Nach außen übernimmt die
    // gehobene Seite früher, bevor das Knie den Hemdrand erreicht.
    const breite=.075+.06*stufe(.845,.915,y);
    const seite=stufe(-breite,breite,u), vorn=stufe(.115,-.065,z);
    const zug=(.15+.20*stufe(.065,.13,Math.abs(u)))*vorn;
    const anteil=(.20+zug)*stufe(1.015,.925,y)+(.80-zug)*stufe(.895,.695,y);
    const bein=[[becken,1-anteil],[links,anteil*(1-seite)],[rechts,anteil*seite]];
    return mischen(bein,g,stufe(.985,1.08,y));
  }
  const neu=new Map(), starr=new Map();
  for(const i of ids) {
    const name=art[i], x=P[i], a=Math.abs(x[0]);
    if(/^(Knoepfe|Schnallen)$/.test(name)) {starr.set(i,new Set([i]));continue;}
    if(!/^(Feldjacke|Belege|Knopfloecher|Naehte|Stiche|Tasche|Klappe|Hose|Hemdschoss|Strickpullover|Rippbund|Buendchen|Schultertuch)/.test(name)) continue;
    if(name.startsWith('Hose')&&x[1]<=.775) continue;
    const arm=G[i].some(([k,w])=>/arm|hand/.test(gelenke[k])&&w>.25);
    if(arm&&a>.32 && name==='Feldjacke') continue;
    const g=fuehre(x);
    const w=name.startsWith('Hose')?stufe(.775,.865,x[1]):name==='Hemdschoss'?stufe(.815,.875,x[1] + .055*stufe(.042,.09,a)):
      arm?stufe(.275,.205,a):1;
    neu.set(i,mischen(G[i],g,w));
  }
  for(let j=0;j<I.length;j+=3) if(starr.has(I[j])) {
    const a=starr.get(I[j]);
    for(const i of [I[j+1],I[j+2]]) if(a!==starr.get(i)) for(const e of starr.get(i)){a.add(e);starr.set(e,a);}
  }
  for(const gruppe of new Set(starr.values())) {
    const e=[...gruppe], x=e.reduce((s,i)=>plus(s,P[i],1/e.length),[0,0,0]);
    const g=art[e[0]]==='Schnallen'?mittel(e.map(i=>[1,i]),G):fuehre(x);
    for(const i of e) neu.set(i,g);
  }
  for(const [i,g] of neu) {
    // An der Seitenbahn bleibt eine Stelle für den Kontaktdruck frei.
    const n=P[i][1]<1.36&&Math.abs(P[i][0])<.20?3:4;
    const liste=normiere(g.slice(0,n)), w=[0,0,0,0], k=[0,0,0,0];
    liste.forEach(([b,v],j)=>{k[j]=b;w[j]=Math.round(255*v);});
    w[0]+=255-w.reduce((s,x)=>s+x);
    W.setElement(i,w.map(x=>x/255)); J.setElement(i,k);
  }
  // Unter dem Hemd endet der Hosenstoff mit 25 mm Überdeckung.
  // Nur vollständig verdeckte Dreiecke wegnehmen. Der offene Vorderteil
  // und der Rand unter der Leiste bleiben auch im tiefen Schritt stehen.
  const saum=ids.filter(i=>art[i]==='Hemdschoss'&&UV[i][1]>1.99).map(i=>S[i]);
  const winkel=v=>Math.atan2(v.x,.02-v.z);
  const rand=Array.from({length:180},(_,j)=>Math.max(...saum.filter(q=>Math.cos(winkel(q)-j*Math.PI/90)>.995).map(q=>q.y)));
  const verdeckt=ids.map(i=>{
    const {x,y,z}=S[i], a=Math.abs(x), w=winkel(S[i]);
    if(art[i].startsWith('Hose')) return y>Math.max(.885,rand[(Math.round(w*90/Math.PI)+180)%180]+.025) && (z>0||a>.052);
    if(art[i]==='Hemdschoss') return y>.996 && (z>0||a>.107);
    return /^(Strickpullover|Rippbund)$/.test(art[i]) && a>.093 && y>1.02 && y<1.36;
  });
  const idx=[];
  for(let j=0;j<I.length;j+=3) {
    const a=I[j],b=I[j+1],c=I[j+2];
    if(!verdeckt[a]||!verdeckt[b]||!verdeckt[c]) idx.push(a,b,c);
  }
  p.getIndices().setArray(I.constructor.from(idx));
  // Doppelte Schnittorte der Passe und der Armkugel erhalten denselben
  // Halt. UV, Fadenlauf und Normalen bleiben je Schnittseite getrennt.
  const randpunkte=new Map();
  for(let j=0;j<I.length;j++) if(art[I[j]]==='Feldjacke'){
    const a=I[j],b=I[j%3===2?j-2:j+1],k=Math.min(a,b)*P.length+Math.max(a,b);
    if(!randpunkte.delete(k)) randpunkte.set(k,a);
  }
  const saumorte=[...new Set(randpunkte.values())].filter(i=>S[i].y>1.25);
  // Den geteilten Zwickel in der Naht zusammenführen. Der alte
  // Passenschnitt wechselt sägezahnartig zwischen zwei Schnittzeilen.
  // Nur im Band beider Zeilen entspannen, maximal 2,6 mm im Stand.
  const nachbar=new Map();
  for(let j=0;j<I.length;j++) if(art[I[j]]==='Feldjacke'){
    const a=I[j], b=I[j%3===2?j-2:j+1];
    if(!nachbar.has(a)) nachbar.set(a,new Set());
    nachbar.get(a).add(b);
  }
  const ruhend=S.map(p=>p.clone());
  for(const i of feld){
    const s=S[i];
    if(art[i]!=='Feldjacke'||s.y<1.25||s.y>1.41||!nachbar.has(i)) continue;
    const ring=[...nachbar.get(i)], ziel=new T.Vector3();
    for(const j of ring) ziel.add(ruhend[j]);
    s.add(ziel.multiplyScalar(1/ring.length).sub(s).multiplyScalar(.48).clampLength(0,.0026));
  }
  kn.setExtras({...kn.getExtras(),grundhaut:true});
  let paare=0;
  for(const i of saumorte) {
    const j=saumorte.find(j=>j<i && laenge(sub(P[i],P[j]))<.001 && ruhend[i].distanceTo(ruhend[j])<.005);
    if(j===undefined) continue;
    S[i].lerp(S[j],.5); S[j].copy(S[i]);
    J.setElement(i,J.getElement(j,[])); W.setElement(i,W.getElement(j,[])); paare++;
  }
  // Einlagen in der offenen Front und unter dem Schoß nach innen,
  // die aufgesetzte Leiste um die fehlende Dicke nach vorn legen.
  for(const i of neu.keys()){
    const s=S[i], name=art[i];
    if(name==='Feldjacke' && s.y<.98 && s.z<-.065) {
      const t=stufe(.98,.96,s.y)*stufe(.13,.065,Math.abs(s.x));
      s.x-=Math.sign(s.x)*.002*t;
      s.y-=.002*t;
    }
    if(name==='Belege' && Math.abs(UV[i][0])<.14 && s.z<-.04) s.z-=.0024;
    if(name==='Knopfloecher') s.z-=.0024;
    if(name==='Strickpullover'||name==='Rippbund') s.z+=.0025;
    if(name==='Hemdschoss'||name.startsWith('Hose')) {
      const t=name==='Hemdschoss'?stufe(.90,.95,s.y):stufe(.77,.86,s.y);
      const weg=Math.min(.0027,t*.0027)/Math.hypot(s.x,s.z-.02);
      s.x*=1-weg; s.z-=(s.z-.02)*weg;
      if(name==='Hemdschoss') s.y+=.0027*(1-stufe(.87,.94,s.y));
    }
  }
  // Die Änderung der Bindung darf die Ruheform nicht mitdrehen.
  // Rücktransport des Standfehlers durch die gewichtete Gelenkmatrix.
  for(let j=0;j<2;j++){
    const {scene}=await gangstand(quelle,'Auf_Stand',true,0,s=>{
      const o=s.getObjectByName(kn.getName());
      o.userData.grundhaut=true;
      const a=o.geometry.attributes;
      for(const [name,feld] of [['position',pos],['skinIndex',J],['skinWeight',W]]) a[name].array.set(feld.getArray());
    });
    const o=scene.getObjectByName(kn.getName()), a=o.geometry.attributes;
    const basis=o.skeleton.bones.map((b,k)=>new T.Matrix3().setFromMatrix4(b.matrixWorld.clone().multiply(o.skeleton.boneInverses[k]).multiply(o.bindMatrix)));
    const matrix=new T.Matrix3();
    let max=0;
    for(const i of neu.keys()){
      const delta=S[i].clone().sub(stand(o,i));
      max=Math.max(max,delta.length());
      matrix.elements.fill(0);
      for(let k=0;k<4;k++){
        const w=a.skinWeight.getComponent(i,k), b=basis[a.skinIndex.getComponent(i,k)];
        for(let l=0;l<9;l++) matrix.elements[l]+=w*b.elements[l];
      }
      delta.applyMatrix3(matrix.invert());
      pos.setElement(i,plus(pos.getElement(i,[]),delta.toArray()).map(x=>Math.round(x*65536)/65536));
    }
    console.log('Standkorrektur mm',max*1000);
  }
  console.log('Grundhaut',neu.size,'Ecken, Nahtpaare',paare,'verdeckt',(I.length-idx.length)/3);
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(ziel,d);
}

/** D1845 · Nach dem Packen der Grundhaut. Die tatsächliche gebeugte
 * Hose ist der Kontaktkörper. Achse und Auflage aus Koerper_Laufschritt,
 * links bei 0,55 s und rechts bei 0,883 s (je rund 63° Beugung). */
export async function schossAnlegen(quelle,ziel) {
  const {bereit,io,normiere}=await import('./schneiderei/einkleiden.mjs');
  const {gangstand}=await import('./mess/gliedmass.ts');
  const T=await import('three');
  const {EXTMeshoptCompression}=await import('@gltf-transform/extensions');
  await bereit;
  const d=await io.read(quelle), kn=d.getRoot().listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  const netz=kn.getMesh(), p=netz.listPrimitives()[0], attr=s=>p.getAttribute(s);
  const pos=attr('POSITION'), W=attr('WEIGHTS_0'), J=attr('JOINTS_0'), namen=netz.getExtras().stuecke;
  const ids=Array.from({length:pos.getCount()},(_,i)=>i), art=ids.map(i=>namen[attr('_STUECK').getScalar(i)]);
  const uv=ids.map(i=>attr('TEXCOORD_0').getElement(i,[]).map(x=>x*.15));
  const {scene}=await gangstand(quelle,'Auf_Stand'), m=scene.getObjectByName(kn.getName());
  const ort=(o,i)=>o.getVertexPosition(i,new T.Vector3()).applyMatrix4(o.matrixWorld);
  const S=ids.map(i=>ort(m,i)), soll=S.map(x=>x.clone());
  const gew=(i)=>W.getElement(i,[]).map((w,j)=>[J.getElement(i,[])[j],w]);
  function setze(i,folge){
    const g=normiere(folge),k=[0,0,0,0],w=[0,0,0,0];
    g.forEach(([b,v],j)=>{k[j]=b;w[j]=Math.round(255*v);});
    w[0]+=255-w.reduce((s,x)=>s+x);
    W.setElement(i,w.map(x=>x/255));J.setElement(i,k);
  }
  // An der Passe teilen die UV-Zwillinge schon den Ort. Die beiden
  // wechselnden Höhen des alten Armlochs auf die lokale Nahtmitte ziehen.
  const rand=ids.filter(i=>art[i]==='Feldjacke'&&Math.abs(uv[i][1]-1.31)<.00001);
  const bindung=new Map();
  const brust=ids.filter(i=>art[i]==='Feldjacke'&&uv[i][0]<.7&&Math.abs(uv[i][1]-1.31)<.04);
  const feldbrust=raster(brust.map(i=>S[i].toArray()));
  // Keine neue Kante entlang der geteilten Punkte. Die beiden
  // Flanken tragen gemeinsam die Normale des Passenschnitts.
  const normale=attr('NORMAL'), ursprung=brust.map(i=>normale.getElement(i,[]));
  for(const i of brust){
    const t=stufe(.030,.005,Math.abs(uv[i][1]-1.31));
    const n=normale.getElement(i,[]), mittel=new T.Vector3(), richtung=new T.Vector3();
    let summe=0;
    for(const [d,j] of feldbrust(S[i].toArray(),22)){
      if(dot(n,ursprung[j])<.6) continue;
      const w=1/(.0002+d*d);
      mittel.addScaledVector(S[brust[j]],w);
      richtung.addScaledVector(new T.Vector3(...ursprung[j]),w);
      summe+=w;
    }
    const lot=richtung.normalize();
    const weg=mittel.divideScalar(summe).sub(S[i]).dot(lot);
    soll[i].addScaledVector(lot,klemme(weg,-.0025,.0025)*t);
    normale.setElement(i,new T.Vector3(...n).lerp(lot,t).normalize().toArray());
  }
  for(const i of rand) {
    const nah=rand.filter(j=>S[i].distanceTo(S[j])<.021);
    const mitte=nah.reduce((s,j)=>s+S[j].y,0)/nah.length;
    soll[i].y+=klemme(mitte-S[i].y,-.0028,.0028);
    soll[i].sub(S[i]).clampLength(0,.00285).add(S[i]);
    bindung.set(pos.getElement(i,[]).join(),i);
  }
  for(const i of ids){
    if(art[i]==='Feldjacke'&&Math.abs(uv[i][1]-1.31)<.022){
      const j=bindung.get(pos.getElement(i,[]).join());
      if(j!==undefined){soll[i].copy(soll[j]);setze(i,gew(j));normale.setElement(i,normale.getElement(j,[]));}
    }
    // Nur die zurücklaufende Innenseite des hinteren Umschlags.
    if(art[i]==='Hemdschoss'&&S[i].z>.06&&S[i].y<.94&&uv[i][1]<2&&attr('NORMAL').getElement(i,[])[2]<-.35)
    {
      const n=attr('NORMAL').getElement(i,[]);
      // Bei 6 mm Rücklauf stehen innen noch 2 mm. Die Naht ist
      // außen fest, der Umschlag liegt unter den Nachbarflächen.
      soll[i].y-=.004*stufe(.896,.904,S[i].y);
      soll[i].x+=.0028*n[0]; soll[i].z+=.0028*n[2];
    }
  }
  // Ein Satz Gewichte an der Tragkante des Beutels und seiner Klappe.
  for(const s of [-1,1]){
    const tasche=ids.filter(i=>art[i]==='Tasche'+s||art[i]==='Klappe'+s);
    const rand=tasche.filter(i=>Math.abs(uv[i][1]-1.08)<.022), summe=new Map();
    for(const i of rand) for(const [k,v] of gew(i)) summe.set(k,(summe.get(k)??0)+v);
    const fest=normiere(summe);
    for(const i of tasche){
      const f=art[i].startsWith('Klappe')?1:stufe(1.02,1.065,uv[i][1]),g=new Map();
      for(const [k,v] of gew(i)) g.set(k,(g.get(k)??0)+v*(1-f));
      for(const [k,v] of fest) g.set(k,(g.get(k)??0)+v*f);
      setze(i,g);
    }
  }
  const lade=async(clip,zeit)=>{
    const {scene}=await gangstand(quelle,clip,true,zeit,s=>{
      const a=s.getObjectByName(kn.getName()).geometry.attributes;
      for(const [k,feld] of [['position',pos],['skinIndex',J],['skinWeight',W]]) a[k].array.set(feld.getArray());
    });
    return scene.getObjectByName(kn.getName());
  };
  for(let n=0;n<2;n++){
    const o=await lade('Auf_Stand',0), zurueck=rueckweg(o,T);
    for(const i of ids) if(!soll[i].equals(S[i])||/^(Tasche|Klappe)/.test(art[i])){
      const delta=soll[i].clone().sub(ort(o,i)).applyMatrix3(zurueck(i));
      pos.setElement(i,plus(pos.getElement(i,[]),delta.toArray()).map(x=>Math.round(x*65536)/65536));
    }
  }
  const formen=new Int16Array(4*ids.length);
  for(const [seite,vorzeichen,zeit,kanal] of [['l',-1,.55,0],['r',1,.883,2]]){
    const o=await lade('Koerper_Laufschritt',zeit), zurueck=rueckweg(o,T);
    const gelenk=name=>o.skeleton.bones.find(b=>b.name===name+'_'+seite).getWorldPosition(new T.Vector3());
    const huefte=gelenk('thigh'), laengs=gelenk('calf').sub(huefte);
    laengs.x=0;laengs.normalize();
    const lot=new T.Vector3(0,-laengs.z,laengs.y);
    // Hosenoberfläche in den Achsen der angehobenen Bahn.
    const hose=ids.filter(i=>art[i]==='Hose'&&S[i].x*vorzeichen>0&&S[i].y>.58&&S[i].y<.92)
      .map(i=>ort(o,i).sub(huefte)).map(v=>[v.x,v.dot(laengs),v.dot(lot)]).filter(q=>q[2]>0);
    const nah=raster(hose.map(([x,y])=>[x,y,0]),.04);
    const bein=o.skeleton.bones.find(b=>b.name==='thigh_'+seite);
    const knie=o.skeleton.bones.find(b=>b.name==='calf_'+seite);
    const richtung=knie.position.clone().applyQuaternion(bein.quaternion)
      .transformDirection(o.skeleton.boneInverses[o.skeleton.bones.findIndex(b=>b.name==='pelvis')].clone().invert());
    const anteil=(Math.atan2(-richtung.z,-richtung.y)*180/Math.PI-25)/55;
    const verschiebung=new Map();
    let anzahl=0,hub=0;
    for(const i of ids){
      const s=soll[i], seit=s.x*vorzeichen, hemd=art[i]==='Hemdschoss';
      if(s.y>1.085||s.z>.05||seit<-.03||seit>.225) continue;
      if(!hemd&&!/^(Feldjacke|Belege|Knopfloecher|Knoepfe|Tasche|Klappe|Naehte|Stiche)/.test(art[i])) continue;
      if(art[i]==='Feldjacke'&&uv[i][0]>.7||art[i]==='Belege'&&Math.abs(uv[i][0])>.14) continue;
      const f=stufe(-.03,.064,seit)*stufe(.225,.151,seit)*stufe(.05,-.055,s.z)*stufe(1.085,.955,s.y);
      if(!f) continue;
      const q=ort(o,i).sub(huefte), ab=q.dot(laengs), hoch=q.dot(lot);
      // Freie Länge der Vorderbahn vom Taschenansatz zum Saum auf
      // die Oberschenkelachse legen. Beidseits zur Seitennaht auslaufen.
      const weg=Math.max(ab,(1.085-s.y)*.87);
      const franse=hemd && uv[i][1]>2 ? stufe(3,3.018,uv[i][1]) : 0;
      const feld=nah([q.x,weg,0],24);
      // Am Dickenwechsel der Hose stützt die äußerste Fläche den
      // Stoff. Kontakt aus der Umgebung über eine Schnittmasche.
      let h=0;
      for(const [d,j] of feld) h=Math.max(h,hose[j][2]-.5*d);
      const auflage=h+(hemd?.010:.012);
      const delta=laengs.clone().multiplyScalar(weg-ab).addScaledVector(lot,Math.max(0,auflage-hoch));
      // Von der Messpose auf das volle Formgewicht zurückrechnen.
      // Am Trägerpunkt bleibt der Überstand erhalten. Den Rücklauf
      // zwischen Jackensaum und Taschenboden entknicken. Die freien
      // Enden der 12 mm langen Kette fallen wieder nach unten.
      const ueber=stufe(1.06,.955,s.y);
      delta.z-=ueber*(hemd?.008:.017);
      delta.y+=ueber*(hemd?.004:.010);
      delta.y-=.012*franse;
      delta.multiplyScalar(f/anteil).applyMatrix3(zurueck(i));
      verschiebung.set(i,delta);
    }
    const punkte=[...verschiebung.keys()];
    const feld=raster(punkte.map(i=>soll[i].toArray()));
    for(const i of punkte){
      const delta=new T.Vector3();
      let summe=0;
      for(const [d,j] of feld(soll[i].toArray(),32)){
        const w=1/(.00018+d*d);
        delta.addScaledVector(verschiebung.get(punkte[j]),w);summe+=w;
      }
      delta.divideScalar(summe);
      if(art[i]==='Hemdschoss'&&uv[i][1]>3.01) delta.lerp(verschiebung.get(i),.75);
      formen[i*4+kanal]=Math.round(delta.y*4096);
      formen[i*4+kanal+1]=Math.round(delta.z*4096);
      hub=Math.max(hub,delta.length());anzahl++;
    }
    console.log(seite,anzahl,'Ecken, maximaler Hub in mm',hub*1000);
  }
  p.setAttribute('_SCHOSS',d.createAccessor().setType('VEC4').setArray(formen).setBuffer(pos.getBuffer()));

  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(ziel,d);
}

function rueckweg(o,T){
  const {skinIndex:j,skinWeight:w}=o.geometry.attributes;
  const basis=o.skeleton.bones.map((b,k)=>new T.Matrix3().setFromMatrix4(b.matrixWorld.clone().multiply(o.skeleton.boneInverses[k]).multiply(o.bindMatrix)));
  return i=>{
    const mat=new T.Matrix3();mat.elements.fill(0);
    for(let k=0;k<4;k++){
      const f=w.getComponent(i,k), b=basis[j.getComponent(i,k)];
      for(let l=0;l<9;l++) mat.elements[l]+=f*b.elements[l];
    }
    return mat.invert();
  };
}

// D1845 · Dritte Stütze. Nur die Kleidung über der aufgenommenen
// Schenkelbahn abwickeln. Null in Ruhe, keine geänderte Körperpose.
export async function sprintAnlegen(quelle,ziel) {
  const {bereit,io}=await import('./schneiderei/einkleiden.mjs');
  const {gangstand}=await import('./mess/gliedmass.ts');
  const {EXTMeshoptCompression}=await import('@gltf-transform/extensions');
  const T=await import('three');
  await bereit;
  const d=await io.read(quelle), kn=d.getRoot().listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  const p=kn.getMesh().listPrimitives()[0], pos=p.getAttribute('POSITION');
  const {scene,clips}=await gangstand(quelle,'Auf_Stand'), m=scene.getObjectByName(kn.getName());
  const mixer=new T.AnimationMixer(scene), {uv,_stueck}=m.geometry.attributes;
  const ids=Array.from({length:pos.getCount()},(_,i)=>i), art=ids.map(i=>m.userData.stuecke[_stueck.getX(i)]);
  const ort=i=>m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld);
  const S=ids.map(ort);
  // Hinter der Kniekehle liefen die beiden Gewichte stellenweise um
  // 31 Prozentpunkte auf 12 mm auseinander. Den Übergang entlang der
  // Beinachse führen und den Stand durch Rücktransformation erhalten.
  const J=p.getAttribute('JOINTS_0'),W=p.getAttribute('WEIGHTS_0');
  const gelenke=kn.getSkin().listJoints().map(b=>b.getName());
  const neu=[];
  for(const i of ids) {
    if(!/^Hose/.test(art[i])) continue;
    const [x,y,z]=pos.getElement(i,[]);
    if(y<.30||y>.90) continue;
    const seite=x<0?'l':'r', bein=gelenke.indexOf('thigh_'+seite);
    const knie=gelenke.indexOf('calf_'+seite);
    const a=stufe(.30,.39,y)*stufe(.90,.815,y);
    // Am hinteren Beuger über die halbe Länge beider Segmente
    // verteilen, vorn bleibt die bisherige Kniescheibenführung.
    const anteil=Math.max(stufe(.655,.73,y),stufe(-.04,.065,z));
    // An der Kreuznaht überlappen sich beide Schnittbahnen.
    // Das Vorzeichen von x allein bezeichnet dort kein Hosenbein.
    const f=a*anteil*stufe(.045,.105,Math.abs(x));
    if(!f) continue;
    const wade=klemme(.5+(.535-y)/.40);
    const huefte=stufe(.727,.91,y);
    const g=new Map([[knie,f*wade],[bein,f*(1-wade-huefte)],[gelenke.indexOf('pelvis'),f*huefte]]);
    J.getElement(i,[]).forEach((j,k)=>g.set(j,(g.get(j)??0)+(1-f)*W.getElement(i,[])[k]));
    const liste=[...g].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const j=[0,0,0,0],w=[0,0,0,0];
    liste.forEach(([b,v],k)=>{j[k]=b;w[k]=Math.round(255*v);});
    w[0]+=255-w.reduce((s,x)=>s+x);
    J.setElement(i,j); W.setElement(i,w.map(v=>v/255));
    for(let k=0;k<4;k++){
      m.geometry.attributes.skinIndex.setComponent(i,k,j[k]);
      m.geometry.attributes.skinWeight.setComponent(i,k,w[k]/255);
    }
    neu.push(i);
  }
  const stand=rueckweg(m,T);
  for(const i of neu){
    const delta=S[i].clone().sub(ort(i)).applyMatrix3(stand(i));
    const q=plus(pos.getElement(i,[]),delta.toArray()).map(x=>Math.round(x*65536)/65536);
    pos.setElement(i,q); m.geometry.attributes.position.setXYZ(i,...q);
  }
  // Unter dem Beutel reicht der Schoß schon beim Laufschritt rund
  // 20 mm weiter nach vorne als sein Ansatz. Am oberen Riegel
  // festhalten, Boden und Klappe gemeinsam nach außen drehen.
  const schoss=p.getAttribute('_SCHOSS'), traeger=m.geometry.attributes._schoss;
  for(const i of ids) if(/^(Tasche|Klappe)/.test(art[i])){
    const s=S[i], k=art[i].endsWith('-1')?0:2, a=schoss.getElement(i,[]);
    const winkel=16*Math.PI/180;
    a[k]+=Math.round(4096*((1-Math.cos(winkel))*(1.125-s.y)+.009));
    a[k+1]-=Math.round(4096*(1.125-s.y)*Math.sin(winkel));
    schoss.setElement(i,a);
    traeger.setXYZW(i,...a);
  }
  mixer.clipAction(clips.find(c=>c.name==='Koerper_Sprint')).play();
  for(const [seite,sinn,zeit] of [['l',-1,.344],['r',1,.075]]){
    mixer.setTime(zeit);scene.updateMatrixWorld(true);
    const Q=ids.map(ort), zurueck=rueckweg(m,T);
    const bein=scene.getObjectByName('thigh_'+seite),knie=scene.getObjectByName('calf_'+seite);
    const oben=bein.getWorldPosition(new T.Vector3()),achse=knie.getWorldPosition(new T.Vector3()).sub(oben);
    const becken=m.skeleton.boneInverses[m.skeleton.bones.findIndex(b=>b.name==='pelvis')].clone().invert();
    const richtung=knie.position.clone().applyQuaternion(bein.quaternion).transformDirection(becken);
    const grad=Math.atan2(-richtung.z,-richtung.y)*180/Math.PI;
    const anteil=1-klemme((110-grad)/30)**4;
    const hoehe=new Int8Array(4*ids.length);
    // Stützprofil der tatsächlichen Hosenbahn, in Metern. Mit dem
    // Abstand zum höchsten Nachbarn fällt die Bahn zur Seite ab.
    const hose=ids.filter(i=>/^Hose/.test(art[i])&&S[i].x*sinn>0&&S[i].y>.54&&S[i].y<.93);
    const feld=raster(hose.map(i=>[Q[i].x,Q[i].z,0]),.038);
    function auflage(x,z){
      let y=oben.y;
      for(const [d,j] of feld([x,z,0],32)) y=Math.max(y,Q[hose[j]].y-.45*d);
      return y;
    }
    const beutel=ids.filter(i=>art[i]==='Tasche'+sinn||art[i]==='Klappe'+sinn);
    const pivot=new T.Box3().setFromPoints(beutel.map(i=>S[i])).getCenter(new T.Vector3());
    // Tasche samt Klappe um die Querachse kippen. Gemeinsamer Hub
    // bis auch die tiefste Ecke den Schenkel freigibt.
    const dreh=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),anteil*35*Math.PI/180);
    const gedreht=s=>s.clone().sub(pivot).applyQuaternion(dreh).add(pivot)
      .add(new T.Vector3(oben.x-sinn*.104,oben.y-.98,-.063));
    let hub=0;
    for(const i of beutel){
      const q=gedreht(S[i]);
      hub=Math.max(hub,auflage(q.x,q.z)+.027-q.y);
    }
    for(const i of ids){
      const s=S[i], seit=sinn*s.x, hemd=art[i]==='Hemdschoss';
      if(!hemd&&!/^(Feldjacke|Belege|Knopfloecher|Knoepfe|Tasche|Klappe|Naehte|Stiche)/.test(art[i])) continue;
      if(art[i]==='Feldjacke'&&uv.getX(i)*.15>.7||art[i]==='Belege'&&Math.abs(uv.getX(i)*.15)>.14) continue;
      if(seit<-.056||seit>.24||s.y>1.17||s.z>.09) continue;
      const fest=art[i]==='Tasche'+sinn||art[i]==='Klappe'+sinn;
      let ziel;
      if(fest){
        ziel=gedreht(s); ziel.y+=hub;
      }else{
        const f=stufe(-.056,.054,seit)*stufe(.24,.175,seit)*stufe(.09,-.026,s.z)*stufe(1.17,1.065,s.y);
        if(!f) continue;
        const weg=klemme((1.12-s.y)/.26);
        const q=Q[i], x=q.x+weg*(s.x+oben.x-.087*sinn+.32*achse.x-q.x);
        const z=oben.z+(.27+.42*weg)*achse.z+.20*(s.z+.08);
        const franse=hemd&&uv.getY(i)*.15>3?stufe(3,3.018,uv.getY(i)*.15):0;
        // Vom Ansatz zur Mitte des Schenkels. Nicht alle Zeilen
        // auf die gleiche Höhe klemmen, sonst faltet die Bahn zurück.
        const auf=auflage(x,z);
        const y=auf+(hemd?.018:.032)+.055*(1-weg)**2-.007*franse;
        ziel=new T.Vector3(x,y,z).lerp(q,1-f);
      }
      const delta=ziel.sub(Q[i]).applyMatrix3(zurueck(i)).divideScalar(anteil);
      // Ein Byte je Achse. Bei den gemessenen Hüben bis 0,31 m
      // genügt längs 1/320 m, quer und hoch jeweils 1/512 m.
      for(let j=0;j<3;j++){
        const v=Math.round((j===2?320:512)*delta.getComponent(j));
        if(Math.abs(v)>127) throw Error('Stütze außerhalb der Packung '+art[i]+' '+i+' '+v);
        hoehe[4*i+j]=v;
      }
    }
    p.setAttribute('_SPRINT_'+seite.toUpperCase(),d.createAccessor().setType('VEC4').setArray(hoehe).setBuffer(pos.getBuffer()));
    console.log(seite,grad,'Grad, Taschenhub in mm',hub*1000);
  }
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(ziel,d);
}

// D1845 · Die bewegten Punkte der Schnittbahnen tragen einen örtlich
// linearen Gewichtsverlauf. Einfache Mittel über die Nachbarzahl würden
// an den dicht geteilten Umschlägen die ganze Bahn zur Naht ziehen.
export async function lagenAnlegen(quelle,ziel){
  const {bereit,io,normiere}=await import('./schneiderei/einkleiden.mjs');
  const {gangstand}=await import('./mess/gliedmass.ts');
  const {EXTMeshoptCompression}=await import('@gltf-transform/extensions');
  const T=await import('three');
  await bereit;
  const d=await io.read(quelle), kn=d.getRoot().listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  const p=kn.getMesh().listPrimitives()[0], attr=k=>p.getAttribute(k);
  const pos=attr('POSITION'), J=attr('JOINTS_0'), W=attr('WEIGHTS_0'), uv=attr('TEXCOORD_0');
  const namen=kn.getMesh().getExtras().stuecke, gelenke=kn.getSkin().listJoints().map(b=>b.getName());
  const ids=Array.from({length:pos.getCount()},(_,i)=>i);
  const art=ids.map(i=>namen[attr('_STUECK').getScalar(i)]), P=ids.map(i=>pos.getElement(i,[]));
  const G=ids.map(i=>W.getElement(i,[]).map((w,k)=>[J.getElement(i,[])[k],w]).filter(([,w])=>w));
  const formen=['_SCHOSS','_SPRINT_L','_SPRINT_R'].map(attr);
  const hub=ids.map(i=>formen.flatMap(f=>f.getElement(i,[])));
  const neu=new Set(), becken=gelenke.indexOf('pelvis');
  function setze(i,g){
    const w=[0,0,0,0], k=[0,0,0,0];
    normiere(g).forEach(([b,v],j)=>{k[j]=b;w[j]=Math.round(255*v);});
    w[0]+=255-w.reduce((s,x)=>s+x);
    W.setElement(i,w.map(x=>x/255)); J.setElement(i,k); neu.add(i);
  }
  function stuetze(i,h){
    for(let k=0;k<3;k++) formen[k].setElement(i,h.slice(k*4,k*4+4).map(Math.round));
  }
  // Reichweite aus den in der Sichtprobe knickenden Nachbarecken,
  // ein bis zwei Kantenlängen je Seite. Hose, Taschen und Ärmel
  // behalten den gemessenen Verlauf aus der vorigen Runde.
  const reste=new Map();
  for(const i of ids){
    const y=P[i][1], teil=art[i];
    if(teil==='Feldjacke'&&(uv.getElement(i,[])[0]*.15>.70||y>1.085)) continue;
    if(!/^(Feldjacke|Hemdschoss|Rippbund)$/.test(teil)) continue;
    if(!reste.has(teil)) reste.set(teil,[]);
    reste.get(teil).push(i);
  }
  for(const [teil,liste] of reste){
    // Die freie Länge und die ursprüngliche Bindung des Leinens bestimmen
    // den Nachlauf. Nur die beiden Hüftkorrekturen am Ansatz vereinigen.
    if(teil==='Hemdschoss') continue;
    const nah=raster(liste.map(i=>P[i]),.04);
    for(const i of liste){
      const y=P[i][1], feld=nah(P[i],48);
      const r=feld.at(-1)[0]+.001;
      // Lineare Regression mit kleiner Diagonalstütze in Normalenrichtung.
      const mittel=new T.Vector3(), a=new T.Matrix3(), v=new T.Vector3();
      a.elements.fill(0);
      let ges=0;
      const punkte=feld.map(([d,j])=>{
        const w=(1-d*d/(r*r))**3, b=liste[j];
        const e=new T.Vector3().fromArray(sub(P[b],P[i]));
        mittel.addScaledVector(e,w); ges+=w;
        return {b,e,w};
      });
      mittel.divideScalar(ges);
      for(const {e,w} of punkte){
        v.copy(e).sub(mittel);
        for(let l=0;l<3;l++) for(let k=0;k<3;k++) a.elements[3*l+k]+=w*v.getComponent(l)*v.getComponent(k);
      }
      for(const k of [0,4,8]) a.elements[k]+=ges*.003**2;
      const gefaelle=mittel.clone().applyMatrix3(a.invert());
      const summe=new Map(), h=Array(12).fill(0);
      const f=teil==='Feldjacke'?stufe(1.085,1.045,y):1;
      for(const {b,e,w} of punkte){
        const gewicht=f*w*(1/ges-gefaelle.dot(e.sub(mittel)));
        for(const [k,g] of G[b]) summe.set(k,(summe.get(k)??0)+gewicht*g);
        for(let j=0;j<h.length;j++) h[j]+=gewicht*hub[b][j];
      }
      for(const [k,g] of G[i]) summe.set(k,(summe.get(k)??0)+(1-f)*g);
      if(teil==='Rippbund'){
        // D1845 · Am unteren Bund endet die Beimischung des Schenkels.
        // Der Bund sitzt am Becken, der Strick übernimmt nach oben.
        const halt=stufe(1.036,.976,y);
        for(const [k,g] of summe) summe.set(k,(1-halt)*g);
        summe.set(becken,(summe.get(becken)??0)+halt);
      }
      setze(i,normiere(summe).slice(0,3));
      stuetze(i,h.map((v,j)=>v+(1-f)*hub[i][j]));
    }
  }
  // Jedem Faden im Sprint dieselbe Anhebung wie seiner Nahtwurzel geben.
  // Die Kette folgt weiter der unveränderten freien Kante aus D1840.
  const hemd=reste.get('Hemdschoss'), rand=hemd.filter(i=>uv.getElement(i,[])[1]*.15<2);
  const nah=raster(rand.map(i=>P[i]));
  for(const i of hemd) {
    const t=uv.getElement(i,[])[1]*.15;
    if(t<2) continue;
    const [x,y,z]=P[i], j=rand[nah([x,y+(t>3.01?.012:0),z],1)[0][1]];
    for(const a of formen) a.setElement(i,a.getElement(j,[]));
  }
  const stand=async(vor)=>{
    const {scene}=await gangstand(quelle,'Auf_Stand',true,0,s=>{
      if(vor) return;
      const a=s.getObjectByName(kn.getName()).geometry.attributes;
      for(const [k,feld] of [['position',pos],['skinIndex',J],['skinWeight',W]]) a[k].array.set(feld.getArray());
    });
    return scene.getObjectByName(kn.getName());
  };
  const vorher=await stand(true), nachher=await stand(false), zurueck=rueckweg(nachher,T);
  const ort=(o,i)=>o.getVertexPosition(i,new T.Vector3()).applyMatrix4(o.matrixWorld);
  for(const i of neu){
    const delta=ort(vorher,i).sub(ort(nachher,i)).applyMatrix3(zurueck(i));
    pos.setElement(i,plus(P[i],delta.toArray()).map(x=>Math.round(x*65536)/65536));
  }
  // D1845 · Die Strecken zwischen den tatsächlichen Stichen des
  // gezackten Randes bestimmen die Länge der einzelnen Überwendlinge.
  // Nur die beiden Flicken, keine lose Knopfschlinge.
  const garn=new Map(), I=p.getIndices().getArray();
  for(let k=0;k<I.length;k+=3){
    const i=I[k];
    if(art[i]!=='Stiche'||uv.getElement(i,[])[0]*.15<.7) continue;
    const ring=garn.get(i)??new Set([i]); garn.set(i,ring);
    for(const j of [I[k+1],I[k+2]]) for(const e of garn.get(j)??[j]){
      ring.add(e);garn.set(e,ring);
    }
  }
  const baender=[...new Set(garn.values())].map(ring=>{
    const f=[...ring], ort=f.reduce((a,i)=>plus(a,P[i],1/f.length),[0,0,0]);
    const v=f.map(i=>uv.getElement(i,[])[1]);
    const r=f.reduce((a,i,j)=>plus(a,sub(P[i],ort),v[j]),[0,0,0]);
    return {f,ort,achse:eins(r)};
  });
  const ab=baender.map(a=>Math.min(...baender.filter(b=>a!==b).map(b=>laenge(sub(a.ort,b.ort)))));
  for(const [j,{f,ort,achse}] of baender.entries()){
    const x=f.map(i=>dot(sub(P[i],ort),achse));
    const ziel=.008+.004*stufe(Math.min(...ab),Math.max(...ab),ab[j]);
    const faktor=ziel/(Math.max(...x)-Math.min(...x));
    if(!Number.isFinite(faktor)) continue;
    f.forEach((i,k)=>pos.setElement(i,plus(P[i],achse,x[k]*(faktor-1)).map(x=>Math.round(x*65536)/65536)));
  }
  // Der Alpha-Auslauf muss die Hose unter sich vorfinden, auch ohne
  // MSAA. Die drei Indizes jedes Dreiecks und der Aufruf bleiben zusammen.
  const frei=[];
  let zielindex=0;
  for(let k=0;k<I.length;k+=3){
    const j=I[k];
    if(art[j]==='Hemdschoss' && uv.getElement(j,[])[1]>19) {
      frei.push(j,I[k+1],I[k+2]);
    } else {
      I[zielindex++]=j; I[zielindex++]=I[k+1]; I[zielindex++]=I[k+2];
    }
  }
  I.set(frei,zielindex);
  console.log(baender.length,'Überwendlinge entlang der Flickenränder');
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(ziel,d);
}

// D1845, spiel22/detail.jpg. Nach der gemeinsamen Führung im gepackten
// Netz arbeiten, damit Schnitte, Knoten und beide Hüftstützen erhalten bleiben.
export async function saumkante(quelle,ziel){
  const {bereit,io,normiere}=await import('./schneiderei/einkleiden.mjs');
  const {EXTMeshoptCompression}=await import('@gltf-transform/extensions');
  await bereit;
  const d=await io.read(quelle), kn=d.getRoot().listNodes().find(n=>n.getMesh()?.getExtras().stuecke);
  const p=kn.getMesh().listPrimitives()[0], attr=k=>p.getAttribute(k), I=p.getIndices().getArray();
  const ids=Array.from({length:attr('POSITION').getCount()},(_,i)=>i);
  const art=ids.map(i=>kn.getMesh().getExtras().stuecke[attr('_STUECK').getScalar(i)]);
  const P=ids.map(i=>attr('POSITION').getElement(i,[])),uv=ids.map(i=>attr('TEXCOORD_0').getElement(i,[]));
  const J=attr('JOINTS_0'), W=attr('WEIGHTS_0'), C=attr('COLOR_0'), N=attr('NORMAL');
  const G=ids.map(i=>W.getElement(i,[]).map((w,k)=>[J.getElement(i,[])[k],w]).filter(([,w])=>w));
  // Armkugel und Seitenbahn in der Bindepose. Beidseits der
  // Schnittgrenze dieselbe Umgebung von 60 mm abtasten.
  const feld=ids.filter(i=>art[i]==='Feldjacke' && P[i][1]>1.19 && Math.abs(P[i][0])<.36);
  const nah=raster(feld.map(i=>P[i]),.06);
  const frei=i=>{
    const [x,y]=P[i];
    return art[i]==='Feldjacke' && y>1.25 && y<1.53 && Math.abs(x)>.09 && Math.abs(x)<.30;
  };
  for(const i of feld.filter(frei)){
    const [x,y]=P[i], f=stufe(.09,.15,Math.abs(x))*stufe(.30,.24,Math.abs(x))*stufe(1.25,1.31,y)*stufe(1.53,1.47,y);
    const mittel=new Map();
    for(const [r,j] of nah(P[i],128)){
      if(r>.06) break;
      for(const [k,w] of G[feld[j]]) mittel.set(k,(mittel.get(k)??0)+w*(1-r*r/.0036)**2);
    }
    const neu=new Map(G[i].map(([k,w])=>[k,w*(1-f)]));
    for(const [k,w] of normiere(mittel)) neu.set(k,(neu.get(k)??0)+f*w);
    const w=[0,0,0,0], k=[0,0,0,0];
    normiere(neu).forEach(([b,v],j)=>{k[j]=b;w[j]=Math.round(255*v);});
    w[0]+=255-w.reduce((s,x)=>s+x);
    W.setElement(i,w.map(x=>x/255)); J.setElement(i,k);
  }
  // Die geglättete Bindung in Auf_Stand zurückführen. So bleibt
  // die Breite am Oberarm trotz des neuen Zugverlaufs erhalten.
  const {gangstand}=await import('./mess/gliedmass.ts'), T=await import('three');
  const stand=async(neu)=>{
    const {scene}=await gangstand(quelle,'Auf_Stand',true,0,s=>{
      if(!neu)return;
      const a=s.getObjectByName(kn.getName()).geometry.attributes;
      a.skinIndex.array.set(J.getArray()); a.skinWeight.array.set(W.getArray());
    });
    return scene.getObjectByName(kn.getName());
  };
  const vorher=await stand(false), nachher=await stand(true), weg=rueckweg(nachher,T);
  const ort=(o,i)=>o.getVertexPosition(i,new T.Vector3()).applyMatrix4(o.matrixWorld);
  for(const i of feld.filter(frei)){
    const delta=ort(vorher,i).sub(ort(nachher,i)).applyMatrix3(weg(i));
    P[i]=plus(P[i],delta.toArray());
  }
  // 1/8192 m Raster, weniger als 0,11 mm räumlicher Rundungsfehler.
  for(const i of ids) attr('POSITION').setElement(i,P[i].map(x=>Math.round(x*8192)/8192));
  // Saum und Stiche erben Farbe und Normale ihrer Unterlage. Kein
  // zweites Licht auf den umgeschlagenen Rückseiten der kleinen Bänder.
  for(const [stoff,lose] of [
    [ids.filter(i=>art[i]==='Hemdschoss'&&uv[i][1]<19),ids.filter(i=>art[i]==='Hemdschoss'&&uv[i][1]>=19)],
    [ids.filter(i=>attr('_GEWEBE').getElement(i,[])[0]===10),ids.filter(i=>art[i]==='Stiche'&&uv[i][0]>=5)]
  ]){
    const lage=i=>attr('POSITION').getElement(i,[]);
    const nah=raster(stoff.map(lage));
    for(const i of lose){
      const q=lage(i);
      if(uv[i][1]>20.06) q[1]+=.012;
      const j=stoff[nah(q,1)[0][1]];
      C.setElement(i,C.getElement(j,[])); N.setElement(i,N.getElement(j,[]));
    }
  }
  // Die kürzeren Diagonalen konvexer Paare vermeiden spitze Zwickel.
  // Nur im selben Schnittstück und bei praktisch gleicher Flächennormale.
  const kanten=new Map(), ersetzt=new Set();
  const gut=(a,b,c)=>{
    const x=sub(P[b],P[a]),y=sub(P[c],P[a]),z=sub(P[b],P[c]);
    const n=kreuz(x,y);
    return [laenge(n)/(dot(x,x)+dot(y,y)+dot(z,z)),eins(n)];
  };
  for(let j=0;j<I.length;j+=3){
    if(!frei(I[j]) && !(art[I[j]]==='Feldjacke'&&P[I[j]][1]<1.04))continue;
    for(let k=0;k<3;k++){
      const a=I[j+k],b=I[j+(k+1)%3],c=I[j+(k+2)%3];
      const alt=kanten.get(b*P.length+a);
      kanten.set(a*P.length+b,[j,c]);
      if(!alt||ersetzt.has(alt[0]))continue;
      const [l,h]=alt;
      const [u,n]=gut(a,b,c),[v,m]=gut(b,a,h),[s,r]=gut(c,h,b),[t,q]=gut(h,c,a);
      if(Math.min(s,t)<=Math.min(u,v)*1.25||dot(n,m)<.96||dot(n,r)<.96||dot(m,q)<.96)continue;
      I.set([c,h,b],j); I.set([h,c,a],l); ersetzt.add(j); ersetzt.add(l); break;
    }
  }
  console.log(feld.filter(frei).length,'Gewichte,',ersetzt.size/2,'Diagonalen');
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
  await io.write(ziel,d);
}
