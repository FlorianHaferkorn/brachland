/** D1823 · Umhängetasche in Leinen mit gerollter Decke, nach g150-brachgaengerin-studie-01 (Ansicht von vorn und hinten).
 * `haengeTasche` setzt den alten Beutel an die Hüfte. Boden, Deckel und Beschläge folgen gemeinsam dem Zug der beiden Ringe.
 * Varianten für weitere Figuren: `platz`, `LEINEN`, `ROLLE`. Farben linear gegen `GRUND`, gemessen in der Studie. */
import { zu } from '../magdkleid.mjs';

export const LEINEN = zu('#715944'), ROLLE = zu('#82756a'), GURT = zu('#3a281d'), FUGE = zu('#3d352d');
const plus = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), lang = a => Math.hypot(...a), klemme = v => Math.min(1, Math.max(0, v));
/** Gewachstes Leinen auf die Taschenteile: Kanten und Boden abgerieben, Kachel in echten Metern. */
export function inLeinen(n, kachel) {
  const P = i => n.pos.slice(3 * i, 3 * i + 3), U = i => n.uv.slice(2 * i, 2 * i + 2), N = i => n.nor.slice(3 * i, 3 * i + 3), z = n.pos.length / 3, mass = [], kante = new Float32Array(z), nachbar = new Uint16Array(z); let lo = 9;
  for (let i = 0; i < z; i++) { lo = Math.min(lo, n.pos[3 * i + 1]); }
  for (let f = 0; f < n.idx.length; f += 3) for (let k = 0; k < 3; k++) { const a = n.idx[f + k], b = n.idx[f + (k + 1) % 3], l = lang(plus(P(a), P(b), -1)), u = Math.hypot(U(a)[0] - U(b)[0], U(a)[1] - U(b)[1]); if (u > 1e-5 && l > 1e-4) mass.push(l / u); const knick = 1 - N(a).reduce((s, v, q) => s + v * N(b)[q], 0); kante[a] += knick; kante[b] += knick; nachbar[a]++; nachbar[b]++; }
  // D1841. Deckel und Beutel teilen den Rapport. Die
  // freiliegenden Kanten und der aufgesetzte Boden scheuern hell.
  mass.sort((a, b) => a - b);
  const f = mass[mass.length >> 1] / kachel;
  n.uv = n.uv.map(v => v * f);
  n.far = Array.from({length:z}, (_,i)=>{
    const rand = klemme(2.2*kante[i]/Math.max(1,nachbar[i]));
    const boden = klemme((lo+.014-P(i)[1])/.014);
    return LEINEN.map(v=>v*(1+.45*rand+.21*boden));
  }).flat();
  return n;
}

/** Gerollte Decke: Spirale aus Tuch, außen ein Gurt. Mitte `p`, Achse `quer`, `rauf` senkrecht dazu, starr mit den Gewichten der Tasche. */
export function deckenrolle({ p, quer, rauf, vor, gel, gew }, kachel, { lang: L = .105, r = .03, gaenge = 2.2, dick = .0072 } = {}) {
  const n = { pos: [], nor: [], uv: [], far: [], gel: [], gew: [], idx: [] }, Z = 38;
  const ecke = (x, a, rad, nor, far) => { const q = plus(plus(plus(p, quer, x), rauf, Math.sin(a) * rad), vor, Math.cos(a) * rad); n.pos.push(...q); n.nor.push(...nor); n.uv.push(x / kachel, a * rad / kachel); n.far.push(...far); n.gel.push(...gel); n.gew.push(...gew); return n.pos.length / 3 - 1; };
  const nach = a => plus(rauf.map(v => v * Math.sin(a)), vor, Math.cos(a)), vier = (a, b, c, d) => n.idx.push(a, b, c, a, c, d);
  const rad = a => r - (r - dick * .7) * (1 - a / (2 * Math.PI * gaenge)) * .94, A = k => 2 * Math.PI * gaenge * k / Z;
  const tuch = () => ROLLE;
  for (const s of [-1, 1]) { // Stirn: Kante des Tuchs als Spirale, dazwischen dunkle Fuge, innen etwas eingezogen.
    const x = k => s * (L / 2 - .004 * (1 - k / Z)), nor = quer.map(v => v * s); let vorher;
    for (let k = 0; k <= Z; k++) { const a = A(k), R = rad(a), e = [ecke(x(k), a, R, nor, tuch(s, a)), ecke(x(k), a, Math.max(.0008, R - dick), nor, tuch(s, a))]; if (vorher) s > 0 ? vier(vorher[0], e[0], e[1], vorher[1]) : vier(e[0], vorher[0], vorher[1], e[1]); vorher = e; }
    const m = ecke(s * (L / 2 - .007), 0, 0, nor, FUGE), ring = Array.from({ length: 12 }, (_, k) => ecke(s * (L / 2 - .007), k / 6 * Math.PI, r * .9, nor, FUGE)); ring.forEach((e, k) => { const f = ring[(k + 1) % 12]; s > 0 ? n.idx.push(m, e, f) : n.idx.push(m, f, e); });
  }
  const zylinder = (x0, x1, um, farbe) => { const M = 15; let v; for (let k = 0; k <= M; k++) { const a = A(Z) - 2 * Math.PI * (1 - k / M), R = rad(a) + um, e = [x0, x1].map(x => ecke(x, a, R, nach(a), farbe(x, a))); if (v) vier(v[0], e[0], e[1], v[1]); v = e; } };
  const E = L / 2 - .001, g = L * .08; zylinder(-E, g, 0, tuch); zylinder(g, E, 0, tuch); zylinder(g - .006, g + .006, .0018, () => GURT); // Gurt drückt nicht ein, er liegt auf.
  return n;
}

/** D1845. G150, Rückansicht Sp. 866–915, Boden bei Z. 307,
 * an den Ecken 6 px höher. Der Zug läuft zu den beiden Aufhängungen.
 * Seillinie bei gleichmäßig verteilter Last in der waagerechten
 * Projektion. Dieselbe Abbildung für Umschlag und Verschlüsse. */
export function taschenfall(netze, sitz) {
  const b = (915-866)*.003107/2, senke = 6*.003107;
  const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
  // Aufgerundete Ecken folgen dem Rückriss. Der Beutel verjüngt
  // sich am Boden von 49 auf 39 px. Oben schließt der Überschlag
  // den flacheren Rand ein. Das Faltmaß steckt weiter in der Klappe.
  const form = p => {
    const v = plus(p,sitz.p,-1), q = dot(v,sitz.quer), d = dot(v,sitz.n);
    const t = klemme((.069-v[1])/.155), w = klemme(q*q/(b*b));
    const rund = klemme(((d-.04)/.04)**2);
    const unten = klemme((t-.52)/.48);
    const hang = senke*(1-w)*(.28+.72*t);
    const breit = 1.08*q*(1-.12*rund-.20*unten*unten-.15*Math.sin(Math.PI*t)*w);
    const tief = .037 + (d-.037)*(1-.32*w)*(1-.22*(1-t)**2)+.010*t*(1-w)-.009*unten*(1-w);
    // Der gefaltete Umschlag hängt in der Mitte unter dem Knopf
    // um etwa zwei Studienpixel tiefer als an den Ecken.
    const hoch = v[1]-.105*q-hang+.010*unten*w-.006*(1-w)*Math.exp(-((v[1]-.036)**2)/.0005);
    return plus(plus(plus(sitz.p,[0,1,0],hoch),sitz.quer,breit),sitz.n,tief);
  };
  const kreuz = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
  for (const n of netze) for (let i=0; i<n.pos.length; i+=3) {
    // Transport der Normalen an den gewölbten Nähten über beide
    // Tangenten. Ein gemeinsamer Ort bleibt über UV-Grenzen dicht.
    const p = n.pos.slice(i,i+3), a = form(p), N = n.nor.slice(i,i+3);
    const u = kreuz(N,Math.abs(N[1])<.9 ? [0,1,0] : [1,0,0]), v = kreuz(N,u);
    const ab = t => plus(form(plus(p,t,.0001)),a,-1);
    const normal = kreuz(ab(u),ab(v));
    const l = lang(normal)||1;
    for(let k=0;k<3;k++) { n.nor[i+k] = normal[k]/l; n.pos[i+k] = a[k]; }
  }
}
