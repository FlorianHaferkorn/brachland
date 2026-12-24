/** Kantenbilanz und Lochprobe an einem gebauten Haus (Geometrie-Tor W3; aus `geometrie.ts` herausgelöst mit D893). */
import * as THREE from 'three';

/**
 * Kantenbilanz eines Netzes.
 *
 * Jede Kante eines geschlossenen Körpers gehört zu **genau zwei** Dreiecken, und zwar
 * in entgegengesetzter Richtung (a→b beim einen, b→a beim anderen). Daraus folgen drei
 * Befunde, ohne dass man die Form kennen muss:
 *
 * - **Rand** (Kante in nur einer Richtung, kein Gegenstück): ein Loch.
 * - **Nicht-mannigfaltig** (mehr als zwei Flächen an einer Kante): T-Stück.
 * - **Gleichläufig** (dieselbe Richtung mindestens zweimal öfter als die Gegenrichtung): eine der beiden Flächen ist
 *   umgedreht — das war G-128, nur dass es damals niemand gezählt hat. Bis D893 zählte jede doppelte Richtung. Zwei
 *   geschlossene Körper, die sich an einer Kante berühren, haben sie aber zweimal hin und zweimal zurück; im Spielstand
 *   waren so über 700 Häuser gemeldet, bei denen nichts umgedreht ist.
 *
 * Positionen werden auf 1 mm gerundet, sonst trennt Fliesskomma zwei Ecken, die
 * dieselbe sind.
 *
 * Kanten unter `KURZ` zählen nicht als gleichläufig (D1082): Zwei Halme oder Risse, die an derselben Wurzel beginnen,
 * teilen dort eine Kante von wenigen Millimetern. Umgedreht ist daran nichts, und zu sehen wäre es auch nicht.
 */
const KURZ = .03;
export function kantenbilanz(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const n = idx ? idx.count : pos.count;
  // Jede Stelle bekommt eine Nummer, jede gerichtete Kante eine Zahl daraus (D880, vorher Zeichenketten).
  const nummern = new Map<number, Map<number, number>>(), jeVertex = new Int32Array(pos.count).fill(-1);
  let stellen = 0;
  const schluessel = (i: number) => {
    const v = idx ? idx.getX(i) : i;
    if (jeVertex[v] >= 0) return jeVertex[v];
    const lage = Math.round(pos.getX(v) * 1000) * 2 ** 24 + Math.round(pos.getZ(v) * 1000), hoehe = Math.round(pos.getY(v) * 1000);
    let saeule = nummern.get(lage);
    if (!saeule) nummern.set(lage, saeule = new Map());
    let nummer = saeule.get(hoehe);
    if (nummer === undefined) saeule.set(hoehe, nummer = stellen++);
    return jeVertex[v] = nummer;
  };
  const FAKTOR = 2 ** 26;
  const ort = new Map<number, number>();
  const gerichtet = new Map<number, number>();
  const zaehle = (u: number, v: number) => { const k = u * FAKTOR + v; gerichtet.set(k, (gerichtet.get(k) ?? 0) + 1); };
  for (let t = 0; t < n; t += 3) {
    const a = schluessel(t), b = schluessel(t + 1), c = schluessel(t + 2);
    if (a === b || b === c || c === a) continue;   // ohne Fläche keine Seite
    [a, b, c].forEach((nummer, e) => ort.set(nummer, idx ? idx.getX(t + e) : t + e));
    zaehle(a, b); zaehle(b, c); zaehle(c, a);
  }
  const lang = (u: number, v: number) => {
    const i = ort.get(u)!, j = ort.get(v)!;
    return Math.hypot(pos.getX(i) - pos.getX(j), pos.getY(i) - pos.getY(j), pos.getZ(i) - pos.getZ(j)) >= KURZ;
  };
  let rand = 0, gleichlauf = 0, vielfach = 0;
  for (const [k, anzahl] of gerichtet) {
    const v = k % FAKTOR, u = (k - v) / FAKTOR;
    const zurueck = gerichtet.get(v * FAKTOR + u) ?? 0;
    if (anzahl - zurueck > 1 && lang(u, v)) gleichlauf += anzahl - zurueck - 1;
    if (zurueck === 0) rand += anzahl;              // kein Gegenstück
    if (anzahl + zurueck > 2) vielfach++;
  }
  return { rand, gleichlauf, vielfach, dreiecke: n / 3 };
}

/** Punkt im Polygon (Strahlverfahren) — für die Wahl eines Startpunkts im Haus. */
export function innen(poly: [number, number][], px: number, pz: number) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) d = !d;
  }
  return d;
}

/**
 * **Lochprobe: was ein Spieler sieht, nicht was die Topologie sagt.**
 *
 * Der erste Anlauf zählte Randkanten (Kante mit nur einer Fläche = Loch). Ergebnis:
 * 2.033 von 2.033 Gebäuden „mit Loch", 2,07 Mio. Randkanten. Das war **der Prüfer**,
 * nicht der Bestand: Ein Haus dieses Generators ist eine Montage aus Quads und Kästen
 * (Wand, Dach, Band, Balkon), kein geschweisster Körper — da ist fast jede Kante ein
 * Rand. Ein Tor, das 2.033 Fehlalarme meldet, ist schlimmer als keines.
 *
 * Also die Frage stellen, die zählt: **Kommt man von innen nach draussen?** Aus der
 * Mitte des Grundrisses, auf Augenhöhe, Strahlen in die obere Halbkugel (Wände und
 * Dach — nach unten schaut niemand von innen). Jeder Strahl, der kein Dreieck trifft,
 * ist ein Loch, durch das man den Himmel sieht.
 */
export const STRAHLEN = 240;

/**
 * **Woher die Augenhöhe kommt — und was daran zweimal falsch war (D162).**
 *
 * Der Aufruf lautete `lochprobe(geo, poly, boden.tiefsteFlaeche(mx, mz))`. Zwei
 * Fehler in einer Zeile, zusammen **25,9 % Fehlalarm** bei gleichzeitig 48
 * übersehenen echten Fällen:
 *
 * 1. `tiefsteFlaeche` ist die **tiefste LOD-Schürzenfläche**, nicht der Boden, auf
 *    dem das Haus steht — bis zu 5,3 m darunter. Der Generator setzt den Sockel
 *    auf `hoeheAn` entlang der Wandlinie. Beim `roof` bei 1796,674 stand das Auge
 *    dadurch **1,4 m unter dem eigenen Wandfuss**, also im Freien: 73,8 % „offen",
 *    mit korrekter Höhe 0,4 %. Das war kein Loch, das war eine Kamera im Boden.
 * 2. Die Höhe wurde am **Schwerpunkt** genommen, der Strahlursprung liegt bei
 *    nicht-konvexen Grundrissen aber woanders. Höhe und Ort gehörten nicht
 *    zusammen.
 *
 * Deshalb bestimmt die Probe den Ursprung jetzt selbst, nimmt die Höhe **dort**,
 * klemmt sie in die Hüllbox des Hauses und schiesst zur Sicherung einen Strahl
 * senkrecht nach oben: Trifft der nichts, steht das Auge über dem Dach — das ist
 * „nicht prüfbar" und wird **genannt**, nicht als 100 % Loch gemeldet.
 */
/** `--raycaster`: die Lochprobe Strahl für Strahl gegen three.js. Dauert so lange wie das Tor vor D880. */
const GEGENRECHNUNG = process.argv.includes('--raycaster');
function raycaster(geo: THREE.BufferGeometry, start: THREE.Vector3) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld();
  const rc = new THREE.Raycaster();
  rc.far = STRAHLWEITE;
  return (dx: number, dy: number, dz: number) => {
    rc.set(start, new THREE.Vector3(dx, dy, dz));
    return rc.intersectObject(mesh, false).length > 0;
  };
}

export type Lochbefund = { offen: number } | { nichtPruefbar: 'grundriss' | 'freistehend' };

/** So weit reicht ein Prüfstrahl, in Metern. */
const STRAHLWEITE = 400;

/**
 * Trifft der Strahl irgendein Dreieck, von welcher Seite auch immer? (D880)
 *
 * Bis D880 lief hier `THREE.Raycaster`: Er schneidet jedes Dreieck, sammelt alle Treffer und sortiert sie. Gefragt
 * ist nur, ob es einen gibt. Schnittrechnung und Randfälle sind die von `Ray.intersectTriangle`, dazu dieselbe
 * Reichweite; `--raycaster` rechnet jeden Strahl zusätzlich mit three.js und bricht bei einer Abweichung ab.
 * `dreiecke` liegt nach Größe sortiert, damit Wände und Dach vor den Leisten drankommen.
 */
function trifft(dreiecke: Float64Array, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): boolean {
  for (let i = 0; i < dreiecke.length; i += 9) {
    const ax = dreiecke[i], ay = dreiecke[i + 1], az = dreiecke[i + 2];
    const e1x = dreiecke[i + 3] - ax, e1y = dreiecke[i + 4] - ay, e1z = dreiecke[i + 5] - az;
    const e2x = dreiecke[i + 6] - ax, e2y = dreiecke[i + 7] - ay, e2z = dreiecke[i + 8] - az;
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    let dn = dx * nx + dy * ny + dz * nz, zeichen = 1;
    if (dn < 0) { zeichen = -1; dn = -dn; } else if (dn === 0) continue;
    const qx = ox - ax, qy = oy - ay, qz = oz - az;
    const b1 = zeichen * (dx * (qy * e2z - qz * e2y) + dy * (qz * e2x - qx * e2z) + dz * (qx * e2y - qy * e2x));
    if (b1 < 0) continue;
    const b2 = zeichen * (dx * (e1y * qz - e1z * qy) + dy * (e1z * qx - e1x * qz) + dz * (e1x * qy - e1y * qx));
    if (b2 < 0 || b1 + b2 > dn) continue;
    const qn = -zeichen * (qx * nx + qy * ny + qz * nz);
    if (qn >= 0 && qn <= STRAHLWEITE * dn) return true;
  }
  return false;
}

/** Alle Dreiecke als Zahlenreihe, die größten zuerst. */
function dreiecksliste(geo: THREE.BufferGeometry): Float64Array {
  const pos = geo.getAttribute('position'), idx = geo.getIndex();
  const n = (idx ? idx.count : pos.count) / 3;
  const roh = new Float64Array(n * 9), groesse = new Float64Array(n);
  for (let t = 0; t < n; t++) {
    for (let e = 0; e < 3; e++) {
      const v = idx ? idx.getX(t * 3 + e) : t * 3 + e;
      roh[t * 9 + e * 3] = pos.getX(v); roh[t * 9 + e * 3 + 1] = pos.getY(v); roh[t * 9 + e * 3 + 2] = pos.getZ(v);
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = roh.subarray(t * 9, t * 9 + 9);
    groesse[t] = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
      (bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  }
  const folge = Array.from({ length: n }, (_, t) => t).sort((a, b) => groesse[b] - groesse[a]);
  const liste = new Float64Array(n * 9);
  folge.forEach((t, i) => liste.set(roh.subarray(t * 9, t * 9 + 9), i * 9));
  return liste;
}

export function lochprobe(geo: THREE.BufferGeometry, poly: [number, number][], hoeheAn: (x: number, z: number) => number): Lochbefund {
  // Startpunkt: Schwerpunkt, falls er im Polygon liegt, sonst der erste Rasterpunkt darin.
  const xs = poly.map(q => q[0]), zs = poly.map(q => q[1]);
  let sx = xs.reduce((a, b) => a + b, 0) / xs.length, sz = zs.reduce((a, b) => a + b, 0) / zs.length;
  if (!innen(poly, sx, sz)) {
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    let gefunden = false;
    for (let i = 1; i < 8 && !gefunden; i++) for (let j = 1; j < 8 && !gefunden; j++) {
      const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * j / 8;
      if (innen(poly, x, z)) { sx = x; sz = z; gefunden = true; }
    }
    if (!gefunden) return { nichtPruefbar: 'grundriss' };   // entartetes Polygon
  }
  // Augenhöhe **am Strahlursprung**, auf dem Boden, auf dem der Generator baut,
  // und in die Hüllbox geklemmt — siehe der Kommentar über dieser Funktion.
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const y = Math.min(bb.max.y - 0.2, Math.max(bb.min.y + 0.2, hoeheAn(sx, sz) + 1.5));
  const dreiecke = dreiecksliste(geo);
  const vergleich = GEGENRECHNUNG ? raycaster(geo, new THREE.Vector3(sx, y, sz)) : undefined;
  const offenNach = (dx: number, dy: number, dz: number) => {
    const treffer = trifft(dreiecke, sx, y, sz, dx, dy, dz);
    if (vergleich && vergleich(dx, dy, dz) !== treffer) throw Error(`Strahl ${dx},${dy},${dz} von ${sx},${y},${sz}: three.js sieht es anders`);
    return !treffer;
  };
  // Sicherung: steht das Auge im Freien, ist jede Zahl danach wertlos.
  if (offenNach(0, 1, 0)) return { nichtPruefbar: 'freistehend' };
  let offen = 0;
  for (let i = 0; i < STRAHLEN; i++) {
    // Fibonacci-Halbkugel: gleichmässig verteilt, y >= 0 (Wände und Dach).
    const t = (i + 0.5) / STRAHLEN;
    const phi = Math.acos(1 - t);                    // 0 = hoch, PI/2 = waagerecht
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    if (offenNach(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))) offen++;
  }
  return { offen: offen / STRAHLEN };
}
