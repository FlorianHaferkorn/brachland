/**
 * D845: Beim Reinigen fällt der Befall Stück für Stück ab, statt in einem Bild zu verschwinden. Kein neues Material, kein Umbau der
 * Ecken: Die Dreiecke werden einmal nach zusammenhängenden Stücken sortiert, danach zeichnet die Karte jedes Bild weniger davon.
 */
import { BufferAttribute, BufferGeometry, type Mesh } from 'three';

const reihen = new WeakMap<BufferGeometry, { index: BufferAttribute; stufen: Uint32Array }>();
function ordne(g: BufferGeometry) {
  let r = reihen.get(g); if (r) return r;
  const alt = g.index!.array, n = g.attributes.position.count, haupt = new Uint32Array(n);
  for (let i = 0; i < n; i++) haupt[i] = i;
  const wurzel = (i: number) => { while (haupt[i] !== i) i = haupt[i] = haupt[haupt[i]]; return i; };
  for (let t = 0; t < alt.length; t += 3) { const a = wurzel(alt[t]); haupt[wurzel(alt[t + 1])] = a; haupt[wurzel(alt[t + 2])] = a; }
  const stuecke = new Map<number, number[]>();
  for (let t = 0; t < alt.length; t += 3) { const w = wurzel(alt[t]); let l = stuecke.get(w); if (!l) stuecke.set(w, l = []); l.push(alt[t], alt[t + 1], alt[t + 2]); }
  // Reihenfolge fest, aber ohne erkennbares Muster: Was zuletzt in der Liste steht, fällt zuerst.
  const liste = [...stuecke].sort((a, b) => (Math.imul(a[0] + 1, 0x9e3779b1) >>> 0) - (Math.imul(b[0] + 1, 0x9e3779b1) >>> 0)).map(e => e[1]);
  const neu = new Uint16Array(alt.length), stufen = new Uint32Array(liste.length + 1); let ab = 0;
  liste.forEach((l, i) => { neu.set(l, ab); ab += l.length; stufen[i + 1] = ab; });
  r = { index: new BufferAttribute(neu, 1), stufen }; reihen.set(g, r); return r;
}

/** Liefert eine Funktion, die den Anteil des noch haftenden Befalls setzt (1 = alles, 0 = nichts). Das Netz bekommt eine eigene Hülle um dieselben Ecken. */
export function befallSchwund(netz: Mesh): (anteil: number) => void {
  const quelle = netz.geometry as BufferGeometry, { index, stufen } = ordne(quelle), g = new BufferGeometry();
  for (const [n, a] of Object.entries(quelle.attributes)) g.setAttribute(n, a);
  g.setIndex(index); g.boundingSphere = quelle.boundingSphere; g.boundingBox = quelle.boundingBox; netz.geometry = g;
  return anteil => {
    if (anteil >= 1) { netz.geometry = quelle; return; }
    netz.geometry = g; g.setDrawRange(0, stufen[Math.round(Math.max(0, anteil) * (stufen.length - 1))]);
  };
}
