/**
 * D1575, vierte Probe. Restfalten im gebügelten XPBD-Schnitt. Alle Maße
 * in m in der Bindepose. Faltenlagen und anteilige Zugaben sind Setzungen
 * für die im Fall zu grob abgetasteten Stauzonen, keine zweite Simulation.
 */
import { westenarmloch } from './foersterschnitt.mjs';

const stufe = (a,b,x) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return t*t*(3-2*t);
};
const bauch = (x,r) => Math.abs(x) < r ? .5 + .5*Math.cos(Math.PI*x/r) : 0;

// Auf Breite b ist das Profil h·cos²(πx/b). Seine zusätzliche Bogenlänge
// ist wegen √(1+s²) ≤ 1+s²/2 höchstens π²h²/(4b). So bleibt jeder
// einzelne Bruch innerhalb der dafür angesetzten Mehrlänge.
export const falte = (ab,b,zugabe) => 2*Math.sqrt(b*zugabe)/Math.PI * bauch(ab,b/2);

export function armloch(x,y,m,folge = false) {
  // Feinrunde: Nahtmitte 2 mm unter dem Filz, oben 1 mm frei
  // (Setzungen in der Bindepose). Die Zugbahnen folgen dem Schnitt.
  if (folge) return westenarmloch(Math.abs(x),y) + .002 - .003*stufe(1.428,1.467,y);
  const oben = m.schulter+.036;
  return Math.abs(x) - oben - .013*stufe(m.arm.y+.048,m.arm.y-.058,y);
}

function hemd(x,y,z,{ t: { mass: m }, aermelende },folge) {
  const a = Math.abs(x), v = Math.sign(x), ab = a-m.elle;
  const ansatz = folge ? .15 : .2;
  if (a < ansatz) {
    // Zug um die Knopflöcher, vom Übertritt aus schräg nach aussen.
    const d = Math.abs(x+.006);
    if (d > .065 || z > 0) return 0;
    // Am Rand der Leiste läuft die Falte schräg nach unten. Ihre Höhe
    // einem realen Knopf zuordnen, auch auf der abgewandten Stoffseite.
    const knopf = 1.436 - Math.round((1.436-y-(folge ? d*(.3+.14*v) : 0))/.0886)*.0886;
    const lauf = y-knopf + d*(.3+.14*v);
    return stufe(.01,.02,d)*stufe(.065,.032,d)*stufe(1.452,1.429,y)*stufe(1,1.055,y)
      * (falte(lauf+.01,.026,.00041) - .0011*bauch(lauf,.008));
  }
  const u = y-m.arm.y, tiefe = z-m.arm.z;
  if (u < -.17) return 0;
  const naht = armloch(a,y,m,folge);
  // Setzung: schmaler Kappnahtgrat (3,2 mm Halbwertsbreite).
  const kante = folge ? .0012*bauch(naht,.0032) - .00025*bauch(naht-.006,.002)
    : .0016*bauch(naht,.0055) - .0008*bauch(naht-.006,.003);
  // Zwei auslaufende Zugbahnen ab der Armkugel, vorn und hinten.
  const spanne = stufe(0,folge ? .016 : .026,naht)*stufe(.012,-.082,ab);
  const linie = u - .022 + (.16+.045*v)*naht;
  const zug = spanne * stufe(.018,.05,Math.abs(tiefe)) *
    (falte(linie,.032,.00065) - .0014*bauch(linie-.017,.009) + falte(linie+.039,.026,.00037));
  // Ärmelfalten werden zum Bund kürzer. Von 9 mm Mehrlänge aus
  // zuschnitt() entfallen in Stufe 4 4,75 mm auf diese Brüche. Schräglage nach
  // Umfang und Seite, auslaufend vor der untergeschobenen Zugabe.
  const ende = aermelende - .064, frei = ende - m.elle;
  const winkel = Math.atan2(u,-tiefe);
  let quer = 0;
  if (ab > -.012 && a < ende) {
    for (const [t,b,l,w] of (folge ? UNTERARM : AERMEL)) {
      const versatz = .009*Math.sin(winkel+w+v*.45) + .004*Math.cos(2*winkel-w);
      // Die Brüche laufen seitlich aus, sonst entstehen geschlossene
      // Ringe. Die letzten beiden fächern zur engen Manschette auf.
      const umfang = folge ? stufe(-.84,.68,Math.cos(winkel-w+.27*v)) : .68+.32*Math.cos(winkel-w);
      quer += umfang*falte(ab-t*frei-versatz,b,l);
    }
  }
  const raffung = folge ? stufe(.074,.016,ende-a) * stufe(0,.01,ende-a)
    * .0014 * Math.sin(9*winkel + 24*(ende-a) + v) : 0;
  return stufe(ansatz,folge ? .162 : .225,a)*stufe(-.17,-.119,u)*
    (kante + zug + raffung + quer*stufe(ende,ende-.019,a)*stufe(-.012,.014,ab));
}
const AERMEL = [[.1,.029,.0011,.3],[.29,.033,.00125,-.6],[.51,.024,.00075,1.5],
  [.68,.031,.00105,.6],[.86,.022,.0006,-1.2]];
// 5,8 mm von 9 mm Mehrlänge (Setzung). Faltenmitte als Anteil,
// Breite und Mehrlänge in m, Richtung der stärksten Stauchung in rad.
const UNTERARM = [[.09,.029,.0011,.25],[.24,.031,.00125,-.68],[.38,.021,.0007,2.9],
  [.49,.025,.00085,1.1],[.63,.028,.0008,-.4],[.77,.022,.00065,2.1],[.89,.019,.00045,-1]];

function hose(x,y,z,{ s, t: { mass: m } },folge) {
  const a = Math.abs(x), seite = Math.sign(x), d = a-m.bein, knie = y-s.orte.get('calf_l')[1];
  // Das Schienbein steht weiter hinten als die Hüfte. Die Vorderbahn
  // sonst bei z=0 abzuschneiden liesse den Bruch vor der Wade verschwinden.
  const mitte = folge ? .061*stufe(.72,.32,y) : 0;
  const hinten = stufe(-.018,.068,z-mitte), vorn = stufe(.019,-.045,z-mitte);
  // Der gespannte Kniespiegel bleibt flach. Die Kehle faltet sich
  // fächerförmig, insgesamt 6,5 mm von 9 mm Zugabe am Knie.
  const kehle = hinten * (falte(knie+.042+.29*d,.047,.0023)
    + falte(knie+.008-.14*d+.005*seite,.038,.0025) + falte(knie-.037-.32*d,.043,.0017));
  // Die Wolle sitzt auf dem Umschlag. 11,5 der 19 mm Zugabe stecken
  // in drei versetzten Brüchen. Das Innenbein bleibt frei.
  const w = Math.atan2(d,.081-z);
  const stau = stufe(.194,.216,y)*stufe(.007,.048,a) *
    (falte(y-.225-.012*Math.sin(w+.4*seite),.043,.0046)
    + (.78+.22*Math.cos(w))*falte(y-.264+.017*Math.sin(w-.28*seite),.051,.004)
    + (.61+.39*Math.cos(w-1))*falte(y-.312-.021*Math.sin(w+.9),.056,.0029));
  // Zuglinien vom Zwickel zur Hüfte. Die Nahtmitte trägt den Zug.
  const schritt = vorn*stufe(.014,.047,a)*stufe(.184,.098,a)*stufe(.867,.82,y)
    * (falte(y-.757-.45*a-.004*seite,.049,.0017) + falte(y-.742+.32*a,.041,.001));
  // Flacher, unterbrochener Bügelbruch läuft in der Kniebeugung aus.
  const bruch = vorn * stufe(.272,.365,y)*stufe(.794,.689,y)*stufe(.037,.117,Math.abs(knie))
    * falte(d-.008-.013*(.6-y),.022,.00049);
  if (!folge) return kehle + stau + schritt + bruch;
  // Der Faltenfächer läuft von der Kehle um die Knieseite nach vorn.
  // 1,4 mm verbleibende Zugabe am Knie, 2,1 mm über dem Schaft.
  const aussen = stufe(.008,.064,d);
  const seitenzug = aussen * (falte(knie+.054-.35*d,.038,.0008)
    + falte(knie-.032+.24*d,.031,.0006));
  const wade = stufe(.01,.055,a) * (.5+.5*Math.cos(w+.6*seite))
    * falte(y-.366-.34*d+.008*seite,.059,.0021);
  return kehle + stau + schritt + bruch + seitenzug + wade;
}

// Nur vorstehende Faltenkuppen werden blank gerieben. Die Höhe relativ
// zur benachbarten Stoffbahn schliesst flache, angehobene Felder aus.
// Setzung: von 0,25 bis 1,6 mm Überstand zunehmend freiliegende Wolle.
export function faltenkuppen(F, { bindung, form, rest, relief }) {
  const h = bindung.map((p,i) => (form[i]+rest[i])/1e5 + relief(...p));
  const nachbarn = h.map(() => new Set());
  for (const q of F) for (const i of q) for (const j of q) if (i !== j) nachbarn[i].add(j);
  return h.map((wert,i) => {
    const um = nachbarn[i];
    if (!um.size || wert <= 0) return 0;
    let summe = 0;
    for (const j of um) summe += h[j];
    return stufe(.00025,.0016,Math.min(wert,wert-summe/um.size));
  });
}

// Die breiten Anteile kommen auf das Netz. Den genauen Rest pro Texel
// berechnen, damit weder die grobe Masche noch ein UV-Stoss den Grat teilt.
export function nachformen(name, alt, ctx, probe, fassung = 4) {
  if (name === 'weste') return alt;
  const schnitt = name === 'hemd' ? hemd : hose;
  const profil = (x,y,z) => schnitt(x,y,z,ctx,fassung === 5);
  const { bindung } = ctx;
  const zusatz = bindung.map(([x,y,z],i) => {
    const hub = profil(x,y,z);
    // Unter der Westenschulter nur Relief, damit ihre Stützpunkte
    // und damit die Zuordnung zum gespeicherten Filzfall erhalten bleiben.
    const anteil = name === 'hose' ? .74 : fassung === 5
      ? .49*stufe(.21,.24,Math.abs(x)) : Math.abs(x) < .2 ? 0 : .49;
    // r1: schmale schwarze Einschnitte innen am Unterarm. Nur in der
    // engen Beuge die stärksten Spitzen des Netzes ins Relief verlagern.
    // Bis 4 mm alles stehen lassen, darüber weich auf 7 mm begrenzen.
    let netz = Math.round(hub*anteil*1e5);
    if (fassung === 5 && name === 'hemd') {
      const m = ctx.t.mass, ab = Math.abs(x)-m.elle;
      const innen = stufe(-.066,.006,ab)*stufe(.163,.088,ab)*stufe(.008,-.036,y-m.arm.y);
      const form = alt.form[i]+netz, spitze = Math.max(0,Math.abs(form)-400);
      netz -= Math.round(innen*Math.sign(form)*(spitze-300*Math.tanh(spitze/300)));
    }
    probe?.(name,bindung[i],ctx,(alt.form[i]+alt.rest[i])/1e5,hub,alt.form[i]/1e5,netz/1e5);
    return netz;
  });
  const form = alt.form.map((v,i) => v+zusatz[i]);
  return { form, rest: alt.rest.map((v,i) => v-zusatz[i]), bindung,
    relief: profil };
}
