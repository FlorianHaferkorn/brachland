/**
 * D1001: Haltung und Bewegungen des Myzelmolchs. Kein Aufruf für sich, `molchfein.mjs` ruft `baueClips`.
 * Die Füsse hängen an der Wurzel: Ein stehender Fuss behält so auch beim Überblenden zweier Clips seinen Ort, Ober- und Unterarm folgen ihm.
 * Gang nach dem Vorbild des Salamanders: Beine über Kreuz fast gemeinsam, der Rumpf schwingt als stehende Welle zwischen Schulter und Becken;
 * die Schulter dreht zu dem Vorderfuss, der gerade vorn aufsetzt, das Becken gegenläufig zum Hinterfuss der anderen Seite.
 * Den Schwanz trägt er frei wie in beiden Rissen; er liegt nur auf, wenn der Bauch schleift und im Tod (`LIEGT`). Blick nach −Z, Boden bei 0, Masse in Metern.
 */
import { Bone, Quaternion, Vector3 } from 'three';
import { glatt, klemme, misch } from './formnetz.mjs';

const TAU = Math.PI * 2, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), V = (...a) => new Vector3(...a), D = (a, w) => new Quaternion().setFromAxisAngle(a, w);
const dreh = (y, x, z) => D(Y, y).multiply(D(X, x)).multiply(D(Z, z));
/** Weite je Umlauf in Metern, Dauer in Sekunden, Anteil der Stützphase. `src/world/molch-bewegung.ts` führt dieselben Weiten, `tests/molchfein.test.ts` prüft sie. */
export const GANG = {
  Walk: { weite: .36, dauer: .72, stand: .7 }, Schreiten: { weite: .62, dauer: 1.24, stand: .69 }, Schleppen: { weite: .50, dauer: 1.0, stand: .74 }, Rueckwaerts: { weite: -.30, dauer: .9, stand: .74 },
};
/** Aufsetzen je Bein als Anteil des Umlaufs: Hinten links, kurz darauf vorn rechts, dann die andere Diagonale. */
export const AUFSATZ = { hl: 0, vr: .06, hr: .5, vl: .56 };
const BEINE = ['vl', 'vr', 'hl', 'hr'], weich = (t, ...L) => { for (let i = 1; i < L.length; i++) if (t <= L[i][0]) return misch(L[i - 1][1], L[i][1], glatt(L[i - 1][0], L[i][0], t)); return L.at(-1)[1]; };

export function baueClips({ KNOCHEN, LAGE, KIEFER, SCHWANZ, SPITZE }) {
  const k = {}; for (const [n, e, p] of KNOCHEN) { const b = new Bone(); b.name = n; if (e) { k[e].add(b); b.position.copy(V(...p).sub(V(...LAGE[e]))); } k[n] = b; }
  const ruhe = Object.fromEntries(KNOCHEN.map(([n]) => [n, k[n].position.clone()])), welt = o => o.getWorldPosition(V()), wq = o => o.getWorldQuaternion(new Quaternion());
  const mess = { rest: 0 };
  /** Ober- und Unterarm zum Ort des Fusses; der Bug zeigt nach `pol`. */
  function fuehre(b, ziel, q, pol) {
    const O = k['Ober_' + b], U = k['Unter_' + b], F = k['Fuss_' + b], S = welt(O), l1 = U.position.length(), arm = V(...LAGE['Fuss_' + b]).sub(V(...LAGE['Unter_' + b])), l2 = arm.length();
    const weg = ziel.clone().sub(S), roh = weg.length(), l = klemme(roh, Math.abs(l1 - l2) + .001, l1 + l2 - .0008); mess.rest = Math.max(mess.rest, Math.abs(roh - l)); weg.normalize();
    const a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), p = pol.clone().addScaledVector(weg, -pol.dot(weg)).normalize(), E = S.clone().addScaledVector(weg, a).addScaledVector(p, h), T = S.clone().addScaledVector(weg, l);
    // Kleinste Drehung aus der Ruhelage im Raum des Gürtels: So verdreht sich die Haut an der Schulter nicht.
    const eltern = wq(O.parent), q1 = new Quaternion().setFromUnitVectors(U.position.clone().applyQuaternion(eltern).normalize(), E.clone().sub(S).normalize()).multiply(eltern);
    const q2 = new Quaternion().setFromUnitVectors(arm.clone().applyQuaternion(q1).normalize(), T.clone().sub(E).normalize()).multiply(q1);
    O.quaternion.copy(eltern.clone().invert()).multiply(q1); U.quaternion.copy(q1.clone().invert()).multiply(q2);
    F.position.copy(T).sub(V(...LAGE.Wurzel)); F.quaternion.copy(q);
  }
  const POL = { v: f => V(f * .6, .75, .65), h: f => V(f * .6, .75, -.35) };
  /**
   * Eine Haltung als Abweichung von der Ruhe. Winkel im Bogenmass, `gier` > 0 dreht nach links, `nick` > 0 hebt das vordere Ende, `roll` > 0 senkt links.
   *   ort [x, y, z] und gier/nick/roll des Beckens · biegung: Becken gegen Schulter · brust/hals/kopf [nick, gier, roll] · maul 0…1 · kehle, atem
   *   schwanz(i) → Gier je Glied · hoehe(i, y) → Höhe des nächsten Glieds, `y` liegt auf · faecher [auf, vor, seit], `stuetz` richtet ihn unter der Last auf · kette: eigener Gier je Wirbel
   *   fuss(b) → { p: [aussen, hoch, hinten] ab Ruhe, aus?: Fuss nach aussen gedreht, q? } oder { an: Ort am Rumpf, q? }
   */
  function haltung({ ort = [0, 0, 0], gier = 0, nick = 0, roll = 0, biegung = 0, brust = [0, 0, 0], hals = [0, 0, 0], kopf = [0, 0, 0], maul = 0, kehle = 0, schwanz = () => 0, hoehe = (_, y) => y, faecher = [0, 0, 0], stuetz = 0, kette = {}, fuss = stehe(FREI) }) {
    for (const n of Object.keys(k)) { k[n].quaternion.identity(); k[n].position.copy(ruhe[n]); }
    k.Becken.position.add(V(...ort)); k.Becken.quaternion.copy(dreh(gier + biegung, nick, roll));
    ['Rumpf1', 'Rumpf2', 'Brust'].forEach((n, i) => k[n].quaternion.copy(dreh((kette[n] ?? 0) - biegung * 2 / 3 + brust[1] / 3, brust[0] / 3, brust[2] / 3)));
    k.Hals.quaternion.copy(dreh((kette.Hals ?? 0) + biegung * .55 + hals[1], hals[0], hals[2])); k.Kopf.quaternion.copy(dreh((kette.Kopf ?? 0) + biegung * .45 + kopf[1], kopf[0], kopf[2]));
    // In der Bindelage steht das Maul offen, `maul` 0 schliesst es.
    k.Kiefer.quaternion.copy(D(X, KIEFER.winkel * (1 - maul * 2.4))); k.Kehle.position.y -= .010 * kehle; k.Kehle.position.z -= .003 * kehle;
    ['Faecher1', 'Faecher2', 'Faecher3'].forEach((n, i) => { const w = [1, .8, .7][i]; k[n].quaternion.copy(dreh(faecher[2] * w, (faecher[1] + stuetz) * w, faecher[0] * w)); });
    k.Wurzel.updateMatrixWorld(true);
    // Schwanz: Gier aus der Welle, die Neigung folgt der gewünschten Höhe des nächsten Glieds.
    let kurs = gier + biegung; const sinkt = welt(k[SCHWANZ[0]]).y - LAGE[SCHWANZ[0]][1];
    SCHWANZ.forEach((n, i) => {
      kurs += schwanz(i); const naechst = i + 1 < SCHWANZ.length ? LAGE[SCHWANZ[i + 1]] : SPITZE, o = naechst.map((v, j) => v - LAGE[n][j]), L = Math.hypot(...o), y = welt(k[n]).y, soll = hoehe(i + 1, naechst[1] + sinkt * [.62, .30, .08, 0, 0][i]);
      const p = Math.atan2(o[1], o[2]) - Math.asin(klemme((soll - y) / L, -.96, .96)); k[n].quaternion.copy(wq(k[n].parent).invert()).multiply(D(Y, kurs)).multiply(D(X, p)); k[n].updateMatrixWorld(true);
    });
    for (const b of BEINE) { const f = b[1] === 'l' ? -1 : 1, { p = [0, 0, 0], q = new Quaternion(), an, aus = 0 } = fuss(b), R = LAGE['Fuss_' + b]; let Zi = V(R[0] + p[0] * f, R[1] + p[1], R[2] + p[2]), Q = D(Y, -f * aus).multiply(q), pol = POL[b[0]](f);
      if (an) { const G = k[b[0] === 'v' ? 'Brust' : 'Becken'], g = wq(G); Zi = V(an[0] * f, an[1], an[2]).applyQuaternion(g).add(welt(G)); Q = g.clone().multiply(q); pol = V(f * .5, .5, b[0] === 'v' ? -.4 : -.7).applyQuaternion(g); }
      fuehre(b, Zi, Q, pol); }
  }
  /** Stehende Füsse, je Bein der Versatz [aussen, hoch, hinten, Drehung nach aussen], am Zielbild gemessen: Der rechte Vorderfuss steht weit vor, unter der Last der linke zurück. */
  const FREI = { vl: [0, 0, -.01, 0], vr: [0, 0, -.225, 0], hl: [0, 0, .035, 0], hr: [0, 0, -.02, 0] }, SCHWER = { vl: [.025, 0, .250, .55], vr: [0, 0, -.225, 0], hl: [.02, 0, .065, .2], hr: [.01, 0, -.05, 0] };
  const stehe = S => b => ({ p: S[b], aus: S[b][3] });
  /** Seitliche Welle beim Schwimmen: Am Kopf klein, am Schulterring am kleinsten, zur Schwanzspitze wachsend; eine Welle ist gut zwei Meter lang, knapp eine Körperlänge. */
  const seite = (z, s) => (.045 + .02 * klemme((-.35 - z) / .8) + .19 * klemme((z + .35) / 1.5) ** 1.7) * Math.sin(s - 3.1 * (z + .81));
  const GLIEDER = ['Kopf', 'Hals', 'Brust', 'Rumpf2', 'Rumpf1', 'Becken', ...SCHWANZ], STUETZE = [-1.17, ...['Kopf', 'Hals', 'Brust', 'Rumpf2', 'Rumpf1', ...SCHWANZ].map(n => LAGE[n][2]), SPITZE[2]];
  /** Kurs jedes Glieds aus der Welle, damit das Tier ihr folgt statt um das Becken zu pendeln. */
  function schlaengeln(s) {
    const w = Object.fromEntries(GLIEDER.map((n, i) => [n, Math.asin(klemme((seite(STUETZE[i + 1], s) - seite(STUETZE[i], s)) / (STUETZE[i + 1] - STUETZE[i]), -.95, .95))]));
    return { gier: w.Becken, kette: Object.fromEntries(GLIEDER.slice(0, 5).map((n, i) => [n, w[n] - w[GLIEDER[i + 1]]])), schwanz: i => w[SCHWANZ[i]] - w[GLIEDER[5 + i]] };
  }
  /** Höhe der Glieder 2 bis 5 und der Spitze, wenn der Schwanz auf dem Boden liegt. */
  const LIEGT = [0, .225, .088, .054, .034, .010], legt = a => (i, y) => misch(y, Math.min(y, LIEGT[i]), a);
  const welle = (phase, a, wachs = .16, lauf = .75) => i => a * (.5 + (i + 1) * wachs) * Math.sin(phase - (i + 1) * lauf);
  /** Fuss im Umlauf: Anfang vorn, in der Stützphase mit dem Weg nach hinten, dann gehoben nach vorn. Ferse und Zehen rollen ab. */
  const tritt = ({ weite, stand }, p, { hub = .05, aussen = .012, vor = 0 } = {}) => b => {
    let q = p - AUFSATZ[b]; q -= Math.floor(q); const halb = weite * stand / 2, f = b[1] === 'l' ? -1 : 1;
    if (q < stand) return { p: [0, 0, vor + misch(-halb, halb, q / stand)] };
    // Beim Abheben hängen die Zehen nach unten, beim Aufsetzen zeigen sie nach oben. Um so viel, wie sie hängen, steigt das Fussgelenk mehr.
    const u = (q - stand) / (1 - stand), w = glatt(0, 1, u), s = Math.sin(Math.PI * u), kipp = 9 * hub * s * Math.cos(Math.PI * u * .9); return { p: [aussen * s, hub * s * (1 - .25 * Math.cos(Math.PI * u)) + .21 * Math.sin(Math.max(0, kipp)), vor + misch(halb, -halb, w)], q: D(Y, -f * .16 * s).multiply(D(X, -kipp)) };
  };
  /** Kehlpumpe: Molche haben keine Rippenatmung, sie drücken die Luft mit dem Mundboden. */
  const pumpe = (t, hz) => Math.max(0, Math.sin(t * TAU * hz)) ** 1.5;

  // Krank trägt er links am Hals die Last: Nach dem Seitenriss „Schwer“ liegt der Leib vorn rund 7 cm tiefer, das Becken nur 2 cm, dort steht der Schwanz an; der Rumpf hängt nach links. Im Gang sinkt er weiter ab, bis der Bauch schleift.
  const STUETZ = .07, LAST = { ort: [0, -.024, .012], roll: .05, nick: -.078 }, gebeugt = (h = {}) => ({ ...LAST, stuetz: STUETZ, fuss: stehe(SCHWER), brust: [.004, 0, .035], hals: [.10, .04, 0], kopf: [.02, .02, -.05], ...h });
  const mehr = (a, b) => a.map((v, i) => v + b[i]);
  // Beim Zusammenbrechen gleiten die Füsse nach aussen; rechts vorn zieht ihn der Rumpf nach, der sich nach links krümmt.
  const GLEITET = { vl: [.05, 0, -.02, 0], vr: [-.03, 0, .09, 0], hl: [.05, 0, .05, 0], hr: [.05, 0, .05, 0] };
  const CLIPS = {
    Idle: [6, t => { const s = t * TAU / 6; haltung({ ort: [.008 * Math.sin(s), .003 * Math.sin(s * 2), 0], biegung: .045 * Math.sin(s + .5), hals: [.02 * Math.sin(s * 2 + .4), .03 * Math.sin(s + 1), 0], kopf: [.02 * Math.sin(s + 2), .05 * Math.sin(s + .6), 0], kehle: pumpe(t, 1.5) * (.55 + .45 * Math.sin(s)), schwanz: welle(s, .05) }); }],
    // Der Fächer hebt und senkt sich mit dem Atem, der Kopf geht mit; links gibt der Rumpf jedes Mal etwas nach.
    Lauern: [5, t => { const s = t * TAU / 5, atem = .5 - .5 * Math.cos(s * 2), nach = .5 - .5 * Math.cos(s * 2 - .8); haltung(gebeugt({ ort: mehr(LAST.ort, [-.006 * Math.sin(s), .008 * atem, 0]), roll: .05 - .012 * nach, biegung: .05 + .02 * Math.sin(s), hals: [.10 + .025 * nach, .04, 0], kopf: [.02 - .02 * nach, .02 + .05 * Math.sin(s + .8), -.05], maul: .05 * atem, kehle: pumpe(t, 1.6), schwanz: welle(s, .07), faecher: [.05 * atem, -.12 * atem, .03 * nach] })); }],
    Walk: [GANG.Walk.dauer, t => { const p = t / GANG.Walk.dauer, s = p * TAU; haltung({ ort: [0, -.006 + .004 * Math.cos(s * 2), 0], roll: .02 * Math.sin(s), biegung: -.19 * Math.cos(s), kehle: .3, schwanz: welle(s + .4, .13), fuss: tritt(GANG.Walk, p) }); }],
    Schreiten: [GANG.Schreiten.dauer, t => { const p = t / GANG.Schreiten.dauer, s = p * TAU; haltung({ ort: [.012 * Math.sin(s + .3), -.014 + .006 * Math.cos(s * 2 + .5), 0], roll: .028 * Math.sin(s + .2), biegung: -.27 * Math.cos(s - .1), hals: [.02 * Math.cos(s * 2), 0, 0], kopf: [-.02 * Math.cos(s * 2), 0, -.015 * Math.sin(s)], kehle: pumpe(t, 2 / GANG.Schreiten.dauer) * .5, schwanz: welle(s + .3, .17), fuss: tritt(GANG.Schreiten, p, { hub: .06, aussen: .022, vor: .012 }) }); }],
    // Der Bauch schleift: Der Rumpf bleibt unten, sinkt nach links nach, wenn dort ein Fuss fehlt, und der Fächer schwingt später als der Rumpf.
    Schleppen: [GANG.Schleppen.dauer, t => { const p = t / GANG.Schleppen.dauer, s = p * TAU; haltung(gebeugt({ ort: mehr(LAST.ort, [.010 * Math.sin(s), -.066 + .006 * Math.cos(s * 2 + .6), .010 * Math.sin(s * 2)]), roll: .05 + .035 * Math.sin(s + .5), biegung: .03 - .20 * Math.cos(s - .1), hals: [.10 + .03 * Math.sin(s * 2), .03, 0], kopf: [.01, .02, -.05 - .02 * Math.sin(s)], maul: .08, kehle: .4, schwanz: welle(s + .3, .12), hoehe: legt(1), faecher: [.05 * Math.sin(s - .9), .035 * Math.sin(s * 2 - 1), .03 * Math.sin(s - .6)], fuss: tritt(GANG.Schleppen, p, { hub: .035, aussen: .03 }) })); }],
    Rueckwaerts: [GANG.Rueckwaerts.dauer, t => { const p = t / GANG.Rueckwaerts.dauer, s = p * TAU; haltung({ ort: [0, -.03 + .004 * Math.cos(s * 2), 0], biegung: .13 * Math.cos(s), hals: [.10, 0, 0], kopf: [.02, 0, 0], kehle: .5, schwanz: welle(-s, .09), fuss: tritt(GANG.Rueckwaerts, p, { hub: .035 }) }); }],
    // Im Wasser treibt ihn die Welle, die vom Kopf zum Schwanz läuft und dabei wächst. Die Beine liegen am Rumpf. Der tiefste Punkt liegt auf 0, die Wassertiefe setzt der Aufrufer.
    Schwimmen: [1.1, t => {
      const s = t / 1.1 * TAU;
      haltung({ ...schlaengeln(s), ort: [seite(LAGE.Becken[2], s), -.135, 0], hals: [.03, 0, 0], kopf: [.02, 0, 0], kehle: .1, hoehe: i => .222 - i * .006,
        fuss: b => (b[0] === 'v' ? { an: [.225, -.10, .30], q: D(X, -2.75) } : { an: [.165, -.085, .375], q: D(X, -2.75) }) });
    }],
    // Er wirft die abgestorbene Last ab: Der Ruck läuft vom Kopf zum Schwanz, dabei stemmt er sich aus der geduckten Lage hoch.
    Schuetteln: [2.4, t => {
      const hoch = glatt(1.0, 2.1, t), an = glatt(.12, .4, t) * glatt(2.0, 1.35, t), r = ab => an * Math.sin(t * TAU * 3.1 - ab), u = 1 - hoch;
      haltung({ ort: [.018 * r(1.2), LAST.ort[1] * u + .012 * Math.sin(Math.PI * hoch), LAST.ort[2] * u], nick: LAST.nick * u, roll: LAST.roll * u + .12 * r(1.6), biegung: .05 * u + .08 * r(1.1), brust: [.004 * u, .05 * r(.6), .035 * u + .10 * r(.8)], hals: [.10 * u - .02, .08 * r(.2), .10 * r(.3)], kopf: [.02 - .05 * an, .10 * r(0), .16 * r(0)], maul: .25 * an, kehle: .3 * u, schwanz: i => .10 * r(2 + i * .7) + .06 * u, stuetz: STUETZ * u, faecher: [.10 * r(1.4), .05 * r(1.0), .08 * r(1.2)], fuss: b => ({ aus: misch(SCHWER[b][3], FREI[b][3], hoch), p: SCHWER[b].map((v, i) => misch(v, FREI[b][i], hoch) + (i === 1 ? .03 * Math.sin(Math.PI * klemme((hoch - (b[0] === 'v' ? .1 : .4)) / .5)) * (hoch > 0 && hoch < 1 ? 1 : 0) : 0)) }) });
    }],
    Attack: [.92, t => {
      // Ausholen, Zuschnappen und Nachsetzen liegen auf den Zeiten aus `SCHNAPPEN` in molch-bewegung.ts: Scheitel .36, Durchzug .50.
      const holt = glatt(0, .30, t) * glatt(.43, .35, t), vor = glatt(.34, .44, t) * glatt(.92, .54, t), auf = weich(t, [.12, 0], [.36, 1], [.43, .9], [.49, 0]), ruck = glatt(.48, .52, t) * glatt(.70, .54, t) * Math.sin((t - .48) * TAU * 7);
      // Der belastete Vorderfuss setzt beim Stoss nach vorn um und tritt danach zurück, sonst reichte der Arm nicht.
      const setzt = glatt(.36, .46, t) * glatt(.90, .66, t), hebt = Math.sin(Math.PI * glatt(.36, .46, t)) + Math.sin(Math.PI * glatt(.90, .66, t));
      haltung({ fuss: b => (b === 'vl' ? { p: [SCHWER.vl[0], .035 * hebt, SCHWER.vl[2] - .235 * setzt], aus: SCHWER.vl[3] * (1 - .6 * setzt) } : stehe(SCHWER)(b)), ort: [-.012 * holt, LAST.ort[1] + .010 * holt - .004 * vor, LAST.ort[2] + .085 * holt - .14 * vor], roll: .05, nick: LAST.nick + .012 * holt, biegung: .05 - .16 * holt, brust: [.004 + .05 * holt - .01 * vor, 0, .035], hals: [.10 + .16 * holt - .02 * vor, .04 + .12 * holt - .06 * vor + .10 * ruck, 0], kopf: [.02 + .10 * holt - .04 * vor + .14 * auf, .02 + .10 * holt + .12 * ruck, -.05 + .10 * vor + .16 * ruck], maul: auf, kehle: auf * .8, schwanz: i => .10 * holt - .07 * vor * (1 + i * .2), stuetz: STUETZ, faecher: [.10 * holt - .06 * vor, -.08 * holt + .12 * vor, 0] });
    }],
    ...Object.fromEntries([['Left', 1], ['Right', -1]].map(([n, f]) => ['Idle_HitReact_' + n, [.55, t => { const a = glatt(0, .09, t) * glatt(.55, .16, t), n2 = glatt(.03, .16, t) * glatt(.55, .22, t); haltung(gebeugt({ ort: [.028 * a * f, LAST.ort[1] - .008 * a, LAST.ort[2] + .03 * a], roll: .05 - .07 * a * f, biegung: .05 + .17 * a * f, brust: [.004 + .02 * a, 0, .035 - .06 * a * f], hals: [.10 + .05 * a, .04 - .18 * a * f, 0], kopf: [.02 + .12 * a, .02 - .22 * a * f, -.05 + .2 * a * f], maul: .3 * a, schwanz: i => .22 * n2 * f * Math.sin(1.2 + i * .8), faecher: [-.12 * a * f, .10 * n2, .08 * a * f] })); }]])),
    Death: [1.6, t => {
      const a = glatt(.05, .75, t), b = glatt(.45, 1.35, t), prall = glatt(.62, .72, t) * glatt(1.0, .74, t);
      haltung({ ort: [-.02 * b, LAST.ort[1] - .048 * a + .010 * prall, LAST.ort[2] + .01 * a], roll: .05 + .03 * b, nick: LAST.nick * (1 - .55 * a), biegung: .05 + .14 * b, brust: [.004 + .02 * a, 0, .035], hals: [misch(.10, -.05, a) + .02 * prall, .04 + .10 * b, 0], kopf: [misch(.02, -.08, b), .02 + .14 * b, -.05 + .19 * b], maul: .16 * b, schwanz: i => .13 * b * Math.sin(1.1 - i * .7), hoehe: legt(a), stuetz: STUETZ, faecher: [.05 * prall - .10 * b, .08 * b, 0], fuss: q => ({ aus: SCHWER[q][3], p: SCHWER[q].map((v, i) => v + GLEITET[q][i] * b) }) });
    }],
  };
  return { CLIPS, knochen: k, ruhe, mess };
}
