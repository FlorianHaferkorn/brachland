/**
 * D859: Haarkarten im Browser aufziehen. In der Datei steht je Karte nur die Wurzel (Ort, Normale, Strich, Masse, Ton, Gelenke),
 * die Ecken entstehen beim Laden. Das spart beim K7-Wolf 259 KB; gezeichnet wird dasselbe Netz wie zuvor.
 * `packe` läuft in den Bauwerkzeugen, `ziehHaare` im Spiel. Beide teilen sich Kodierung und Form der Karte.
 */
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, type Material, type Mesh, type Object3D } from 'three';

/** Was viele Karten gemeinsam haben: Knick in der Mitte, Durchhang, Tiefstmass über dem Boden, Helligkeit der Spitze und des Bandes darunter, Einstich in die Haut. */
export interface Haarklasse { knick: boolean; fall: number; unten: number; spitze: number; tief: number; mitte?: number }
export interface Haarwurzel { p: readonly number[]; n: readonly number[]; strich: readonly number[]; lang: number; breit: number; hub: number; farbe: readonly number[]; feld: readonly [number, number]; klasse: number }
/** Grösste Werte der drei Masse: Länge (m), Breite je Länge, Hub je Länge. */
const MASS = [.24, 1, 1.2] as const, RASTER = 4;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Zwei Bytes auf die Kugel (Oktaeder) und zurück. */
function kugel(u: number, v: number, o: number[]) {
  let x = u / 255 * 2 - 1, y = v / 255 * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) { const a = x; x = (1 - Math.abs(y)) * (a < 0 ? -1 : 1); y = (1 - Math.abs(a)) * (y < 0 ? -1 : 1); }
  const l = Math.sqrt(x * x + y * y + z * z); o[0] = x / l; o[1] = y / l; o[2] = z / l;
}
/** Zwei Achsen quer zur Normalen (Duff u. a., 2017). */
function achsen(n: readonly number[], a: number[], b: number[]) {
  const s = n[2] >= 0 ? 1 : -1, k = -1 / (s + n[2]), m = n[0] * n[1] * k;
  a[0] = 1 + s * n[0] * n[0] * k; a[1] = s * m; a[2] = -s * n[0]; b[0] = m; b[1] = s + n[1] * n[1] * k; b[2] = -n[1];
}
const N = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0];

/** Eine Wurzel in zweimal vier Bytes und den Ton in drei. */
export function packe(w: Haarwurzel): { haar: number[]; mass: number[]; ton: number[] } {
  const l = Math.abs(w.n[0]) + Math.abs(w.n[1]) + Math.abs(w.n[2]); let x = w.n[0] / l, y = w.n[1] / l;
  if (w.n[2] < 0) { const a = x; x = (1 - Math.abs(y)) * (a < 0 ? -1 : 1); y = (1 - Math.abs(a)) * (y < 0 ? -1 : 1); }
  const u = byte(x / 2 + .5), v = byte(y / 2 + .5); kugel(u, v, N); achsen(N, A, B);
  const dreh = Math.atan2(w.strich[0] * B[0] + w.strich[1] * B[1] + w.strich[2] * B[2], w.strich[0] * A[0] + w.strich[1] * A[1] + w.strich[2] * A[2]);
  return { haar: [u, v, Math.round((dreh / (2 * Math.PI) + 1) % 1 * 256) % 256, w.feld[0] + w.feld[1] * RASTER + w.klasse * 16], mass: [byte(w.lang / MASS[0]), byte(w.breit / w.lang / MASS[1]), byte(w.hub / MASS[2]), 0], ton: w.farbe.map(byte) };
}

/** Drei Werte je Ecke auf vier Bytes Schritt, wie der Lader sie anlegt. */
const drei = (feld: Int8Array | Uint8Array) => new InterleavedBufferAttribute(new InterleavedBuffer(feld, 4), 3, 0, true);

/** Zieht aus den Wurzeln einer Geometrie die Karten auf. Hält alle `HAPPEN` Karten an, damit der Aufrufer die Arbeit verteilen kann. */
const HAPPEN = 64;
function* zug(wurzeln: BufferGeometry): Generator<void, BufferGeometry> {
  const { position: P, _haar: H, _mass: M, color: C, skinIndex: J, skinWeight: W } = wurzeln.attributes, klassen = wurzeln.userData.klassen as Haarklasse[], zahl = P.count;
  let ecken = 0; for (let i = 0; i < zahl; i++) ecken += klassen[H.getW(i) >> 4].knick ? 6 : 4;
  const pos = new Float32Array(ecken * 3), nor = new Int8Array(ecken * 4), ton = new Uint8Array(ecken * 4), uv = new Uint8Array(ecken * 2), jo = new Uint8Array(ecken * 4), we = new Uint8Array(ecken * 4), idx = new Uint16Array((ecken - 2 * zahl) * 3);
  let e = 0, d = 0; const s = [0, 0, 0], q = [0, 0, 0], p = [0, 0, 0];
  for (let i = 0; i < zahl; i++) {
    if (i % HAPPEN === HAPPEN - 1) yield;
    const art = H.getW(i), k = klassen[art >> 4], sp = art & 3, ze = (art >> 2) & 3, lang = M.getX(i) / 255 * MASS[0], breit = M.getY(i) / 255 * MASS[1] * lang, hub = M.getZ(i) / 255 * MASS[2], w = H.getZ(i) / 128 * Math.PI, cw = Math.cos(w), sw = Math.sin(w);
    kugel(H.getX(i), H.getY(i), N); achsen(N, A, B); for (let j = 0; j < 3; j++) s[j] = A[j] * cw + B[j] * sw;
    q[0] = N[1] * s[2] - N[2] * s[1]; q[1] = N[2] * s[0] - N[0] * s[2]; q[2] = N[0] * s[1] - N[1] * s[0];
    p[0] = P.getX(i); p[1] = P.getY(i); p[2] = P.getZ(i); const stufen = k.knick ? 3 : 2, ab = e;
    for (let r = 0; r < stufen; r++) for (let seite = -1; seite < 2; seite += 2) {
      const t = r / (stufen - 1), h = r === 0 ? 0 : k.knick && r === 1 ? hub * .72 : hub, hell = r === stufen - 1 ? k.spitze : r ? k.mitte ?? 1 : 1;
      for (let j = 0; j < 3; j++) pos[e * 3 + j] = p[j] - N[j] * k.tief + s[j] * lang * t + N[j] * lang * h + q[j] * breit * .5 * seite;
      pos[e * 3 + 1] = Math.max(pos[e * 3 + 1] - lang * k.fall * t * t, k.unten + (1 - t) * .003);
      const nx = N[0] + q[0] * seite * .35 + s[0] * .15 * t, ny = N[1] + q[1] * seite * .35 + s[1] * .15 * t, nz = N[2] + q[2] * seite * .35 + s[2] * .15 * t, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nor[e * 4] = Math.round(nx / l * 127); nor[e * 4 + 1] = Math.round(ny / l * 127); nor[e * 4 + 2] = Math.round(nz / l * 127);
      ton[e * 4] = Math.min(255, C.getX(i) * 255 * hell); ton[e * 4 + 1] = Math.min(255, C.getY(i) * 255 * hell); ton[e * 4 + 2] = Math.min(255, C.getZ(i) * 255 * hell); ton[e * 4 + 3] = 255;
      uv[e * 2] = Math.round((sp + .5 + seite * .49) / RASTER * 255); uv[e * 2 + 1] = Math.round((ze + 1 - .01 - t * .98) / RASTER * 255);
      // Die Summe bleibt genau 1, der Rest geht an das stärkste Gelenk: Sonst rückt die Ecke um Millimeter zur Mitte.
      let rest = 255, stark = 0; for (let j = 0; j < 4; j++) { jo[e * 4 + j] = J.getComponent(i, j); rest -= we[e * 4 + j] = Math.round(W.getComponent(i, j) * 255); if (we[e * 4 + j] > we[e * 4 + stark]) stark = j; } we[e * 4 + stark] += rest;
      e++;
    }
    // Der Umlauf richtet sich nach der Normalen: Ob das Licht von vorn oder hinten kommt, entscheidet bei beidseitigen Flächen die Seite.
    for (let r = 0; r < stufen - 1; r++) for (let h = 0; h < 2; h++) {
      const o = ab + r * 2, i0 = o + h, i1 = o + 2, i2 = h ? o + 3 : o + 1, a = i0 * 3, b = i1 * 3, c = i2 * 3;
      const x1 = pos[b] - pos[a], y1 = pos[b + 1] - pos[a + 1], z1 = pos[b + 2] - pos[a + 2], x2 = pos[c] - pos[a], y2 = pos[c + 1] - pos[a + 1], z2 = pos[c + 2] - pos[a + 2];
      const aussen = (y1 * z2 - z1 * y2) * N[0] + (z1 * x2 - x1 * z2) * N[1] + (x1 * y2 - y1 * x2) * N[2] >= 0;
      idx[d++] = i0; idx[d++] = aussen ? i1 : i2; idx[d++] = aussen ? i2 : i1;
    }
  }
  yield;
  const g = new BufferGeometry(); g.name = wurzeln.name;
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', drei(nor)); g.setAttribute('color', drei(ton)); g.setAttribute('uv', new BufferAttribute(uv, 2, true));
  g.setAttribute('skinIndex', new BufferAttribute(jo, 4)); g.setAttribute('skinWeight', new BufferAttribute(we, 4, true)); g.setIndex(new BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/** Alles in einem Zug, für Werkzeuge und Tests. */
export function ziehKarten(wurzeln: BufferGeometry): BufferGeometry {
  const z = zug(wurzeln); for (;;) { const s = z.next(); if (s.done) return s.value; }
}

const gestreut = new WeakSet<Material>(), LICHTENDE = '#include <lights_fragment_end>';
/**
 * D1046: Licht im Pelz. Zwischen den Haaren streut das Licht weiter, deshalb ist Fell in der Sonne matter und im Schatten heller als eine
 * feste Fläche derselben Farbe. Das Modell nennt die beiden Gewichte (Sonne, Umgebung) in `streulicht` seines Materials; ohne sie ändert sich nichts.
 * Klone erben das Licht: `Material.clone` nimmt `onBeforeCompile` nicht mit.
 * D1304: `himmelsglanz` spiegelt den Himmel auf nassen Stoffen. Das Umgebungslicht des Spiels ist ein Halbkugellicht und gibt in three nur Streulicht;
 * nasses Schwarz bliebe im Schatten stumpf. Der Glanz liest dieselben beiden Farben in der Spiegelrichtung ab, wie am Molch (D1008).
 */
export function streulicht(m: Material): void {
  const w = m.userData.streulicht as readonly [number, number] | undefined, g = m.userData.himmelsglanz as number | undefined; if ((!w && !g) || gestreut.has(m)) return;
  gestreut.add(m); const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey(), klone = m.clone;
  m.onBeforeCompile = function (shader, renderer) {
    vorher.call(this, shader, renderer);
    const himmel = g ? `#if NUM_HEMI_LIGHTS > 0
  radiance += ${(g / Math.PI).toFixed(4)} * mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, smoothstep( - .3, .4, dot( reflect( - geometryViewDir, geometryNormal ), hemisphereLights[ 0 ].direction ) ) );
#endif\n` : '', streu = w ? `\n  reflectedLight.directDiffuse *= ${w[0].toFixed(3)}; reflectedLight.indirectDiffuse *= ${w[1].toFixed(3)};` : '';
    shader.fragmentShader = shader.fragmentShader.replace(LICHTENDE, himmel + LICHTENDE + streu);
  };
  m.customProgramCacheKey = () => `${schluessel}${w ? `-streulicht-${w.join('-')}` : ''}${g ? `-himmel-${g}` : ''}`;
  m.clone = function (this: Material) { const k = klone.call(this); streulicht(k); return k; } as typeof m.clone;
}

const gezogen = new WeakMap<BufferGeometry, BufferGeometry>();
/** Ersetzt gepackte Haargeometrien durch die gezogenen. Klone teilen sich das Ergebnis, gerechnet wird einmal je Datei. */
export function ziehHaare(wurzel: Object3D): void {
  wurzel.traverse(o => {
    const m = o as Mesh; if (!m.isMesh) return; for (const s of [m.material].flat()) streulicht(s);
    if (!m.geometry.attributes._haar) return;
    let g = gezogen.get(m.geometry); if (!g) gezogen.set(m.geometry, g = ziehKarten(m.geometry)); m.geometry = g;
    // D972: Haar vor allem anderen zeichnen. Lückige Karten zwingen die Grafikkarte sonst, Fell und Gelände dahinter erst fertig zu färben. Klone erben den Wert.
    m.renderOrder = -1;
  });
}

const laufend = new WeakMap<Object3D, Promise<void>>();
/** Ein Bild abwarten. Im verdeckten Fenster gibt es keine Bilder, dort geht es nach 50 ms weiter. */
const naechstesBild = () => new Promise<void>(fertig => { setTimeout(fertig, 50); if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fertig()); });
/**
 * Dasselbe wie `ziehHaare`, über mehrere Bilder verteilt: In einem Zug stünde das Spiel beim ersten Wolf mehrere Bilder lang still.
 * `scheibe`: Millisekunden je Bild. Liefert `null`, wenn nichts zu tun ist.
 */
export function ziehHaareSanft(wurzel: Object3D, scheibe = 3): Promise<void> | null {
  const schon = laufend.get(wurzel); if (schon) return schon;
  const offen: BufferGeometry[] = [];
  wurzel.traverse(o => { const m = o as Mesh; if (m.isMesh && m.geometry.attributes._haar && !gezogen.has(m.geometry)) offen.push(m.geometry); });
  if (!offen.length) { ziehHaare(wurzel); return null; }
  const lauf = (async () => {
    const beginn = performance.now(); let rechnen = 0, laengster = 0;
    for (const g of offen) {
      const z = zug(g); let start = performance.now(); const zaehle = () => { const t = performance.now() - start; rechnen += t; laengster = Math.max(laengster, t); };
      for (;;) {
        const s = z.next(); if (s.done) { gezogen.set(g, s.value); zaehle(); break; }
        if (performance.now() - start > scheibe) { zaehle(); await naechstesBild(); start = performance.now(); }
      }
    }
    ziehHaare(wurzel); laufend.delete(wurzel);
    // Für Messläufe: gerechnete Zeit und längster Block am Stück, in Millisekunden.
    performance.measure('brachland-haarkarten', { start: beginn, detail: { rechnen, laengster } });
  })();
  laufend.set(wurzel, lauf); return lauf;
}
