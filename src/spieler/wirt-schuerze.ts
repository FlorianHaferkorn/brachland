import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial,
  type Object3D, SkinnedMesh, Sphere, Vector3,
} from 'three';

const SPALTEN = 28;
const ZEILEN = 32;
const BREITE = SPALTEN + 1;
const SEITENFALL = .0036;

/** Feste Eckpunkt-/Knochenzuordnungen. Pro Pose entsteht jede Knochenmatrix genau einmal je Teil. */
function vorbereiteTeil(mesh: SkinnedMesh) {
  const geo = mesh.geometry;
  const position = geo.getAttribute('position');
  const index = geo.getIndex();
  const knochenIndex = geo.getAttribute('skinIndex'), gewicht = geo.getAttribute('skinWeight');
  const basis = new Float64Array(position.count * 3);
  const zuordnung = new Uint16Array(position.count * 4);
  const gewichte = new Float64Array(zuordnung.length);
  const belegt = new Map<number, Matrix4>();
  for (let i = 0; i < position.count; i++) {
    basis.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    for (let kanal = 0; kanal < 4; kanal++) {
      const stelle = 4 * i + kanal;
      const nummer = zuordnung[stelle] = knochenIndex.getComponent(i, kanal);
      gewichte[stelle] = gewicht.getComponent(i, kanal);
      if (gewichte[stelle] && !belegt.has(nummer)) belegt.set(nummer, new Matrix4());
    }
  }
  const matrizen = Array.from(belegt, ([nummer, matrix]) => ({
    knochen: mesh.skeleton.bones[nummer], invers: mesh.skeleton.boneInverses[nummer],
    matrix,
  }));
  const knochenElemente = Array.from({ length: mesh.skeleton.bones.length }, (_, i) => belegt.get(i)?.elements);
  const dreiecke = Uint32Array.from({ length: index?.count ?? position.count }, (_, i) => 3 * (index?.getX(i) ?? i));
  const punkte = new Float32Array(basis.length);
  const zumFigurenraum = new Matrix4(), punkt = new Vector3();

  function verforme(figurInvers: Matrix4) {
    zumFigurenraum.multiplyMatrices(figurInvers, mesh.matrixWorld);
    // Aktive Morphziele (Tunika-Saum) nutzen denselben Three.js-Pfad wie die Spielgeometrie.
    if (mesh.morphTargetInfluences?.some(wert => wert !== 0)) {
      for (let i = 0; i < position.count; i++) mesh.getVertexPosition(i, punkt).applyMatrix4(zumFigurenraum).toArray(punkte, i * 3);
      return;
    }
    zumFigurenraum.multiply(mesh.bindMatrixInverse);
    for (const { knochen, invers, matrix } of matrizen) matrix.multiplyMatrices(knochen.matrixWorld, invers).multiply(mesh.bindMatrix);
    for (let i = 0; i < position.count; i++) {
      const k = 3 * i;
      const x = basis[k], y = basis[k + 1], z = basis[k + 2];
      let sx = 0, sy = 0, sz = 0;
      for (let kanal = 0; kanal < 4; kanal++) {
        const stelle = 4 * i + kanal, gewicht = gewichte[stelle];
        if (!gewicht) continue;
        const m = knochenElemente[zuordnung[stelle]]!;
        sx += (m[0] * x + m[4] * y + m[8] * z + m[12]) * gewicht;
        sy += (m[1] * x + m[5] * y + m[9] * z + m[13]) * gewicht;
        sz += (m[2] * x + m[6] * y + m[10] * z + m[14]) * gewicht;
      }
      punkt.set(sx, sy, sz).applyMatrix4(zumFigurenraum).toArray(punkte, k);
    }
  }
  return { dreiecke, punkte, verforme };
}

/** Die Schürze sitzt unter der Tunika und endet oberhalb des Knies. Maße im Raum des Bauernmodells. */
export function baueWirtSchuerze(figur: Object3D) {
  const rumpf = figur.getObjectByName('Male_Peasant_Body');
  const beine = figur.getObjectByName('Male_Peasant_Legs');
  const becken = figur.getObjectByName('pelvis');
  if (!(rumpf instanceof SkinnedMesh) || !(beine instanceof SkinnedMesh) || !becken) return;

  const teile = [rumpf, beine].map(vorbereiteTeil);
  const matrix = new Matrix4(), anker = new Vector3();
  figur.updateWorldMatrix(true, true);
  const bindung = figur.worldToLocal(becken.getWorldPosition(new Vector3()));

  const anzahl = BREITE * (ZEILEN + 1);
  const position = new Float32BufferAttribute(new Float32Array(anzahl * 3), 3);
  const farben = new Float32BufferAttribute(new Float32Array(anzahl * 3), 3);
  const falten = new Float64Array(anzahl);
  const zuschnittX = new Float64Array(anzahl), zuschnittY = new Float64Array(anzahl);
  const spaltenWeite = new Float64Array(ZEILEN + 1);
  const oberflaeche = new Float32Array(anzahl);
  const stoff = new Color('#384942'), saum = new Color('#273b35');
  const garn = new Color('#9a9174'), genutzt = new Color('#706653'), farbe = new Color();
  const indizes: number[] = [];
  for (let j = 0; j <= ZEILEN; j++) {
    const t = j / ZEILEN;
    const halbbreite = .137 + Math.sin(t * Math.PI * .83) * .014;
    spaltenWeite[j] = 2 * halbbreite / SPALTEN;
    for (let i = 0; i <= SPALTEN; i++) {
      const u = 2 * i / SPALTEN - 1, k = j * BREITE + i;
      zuschnittX[k] = u * halbbreite + t * t * .009;
      zuschnittY[k] = -t * .334 + .009 * u * u * t * t + .004 * Math.sin(9 * u) * t ** 4;
      const rand = Math.min(i, SPALTEN - i);
      const faden = Math.sin(i * 19.7 + j * 2.3) * Math.sin(j * 15.1 - i * 1.7);
      const abrieb = Math.exp(-((u + .44 - t * .1) ** 2 / .05 + (t - .61) ** 2 / .13));
      const falte = Math.sin(1.9 + u * 11 + t * 1.5) + .36 * Math.sin(u * 18 - 2 * t);
      const tiefe = Math.fround(.003 + Math.max(0, .005 + (.002 + t * .007) * falte));
      falten[k] = .004 + tiefe * (.45 + .55 * t) + .005 * t;
      farbe.copy(stoff).lerp(genutzt, abrieb * .30 + Math.abs(u) ** 4 * .09);
      if (j < 2 || j >= ZEILEN - 1 || rand < 2) farbe.lerp(saum, .58);
      if ((rand === 2 || j === ZEILEN - 2 || j === 2) && (i + j) % 2 === 0) farbe.lerp(garn, .13);
      farbe.multiplyScalar(1 + .033 * faden + .075 * falte);
      farben.setXYZ(k, farbe.r, farbe.g, farbe.b);
      if (i < SPALTEN && j < ZEILEN) indizes.push(k, k + 1, k + BREITE, k + 1, k + BREITE + 1, k + BREITE);
    }
  }
  const geo = new BufferGeometry();
  geo.setIndex(indizes);
  geo.setAttribute('position', position);
  geo.setAttribute('color', farben);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .97, side: DoubleSide });
  const schuerze = new Mesh(geo, material);
  schuerze.name = 'Wirt – genähte Arbeitsschürze';
  schuerze.castShadow = schuerze.receiveShadow = true;
  // Auch bei geänderter Pose bleibt die Schürze innerhalb der Körperhülle.
  geo.boundingSphere = new Sphere(new Vector3(0, .9, 0), 1);
  figur.add(schuerze);

  function passeAn() {
    figur.updateWorldMatrix(true, false);
    figur.updateMatrixWorld(true);
    matrix.copy(figur.matrixWorld).invert();
    becken!.getWorldPosition(anker).applyMatrix4(matrix).sub(bindung);
    const x0 = anker.x * .8, y0 = 1.066 + anker.y, z0 = anker.z;
    oberflaeche.fill(Infinity);
    const werte = position.array;
    for (let k = 0; k < anzahl; k++) {
      werte[3 * k] = x0 + zuschnittX[k];
      werte[3 * k + 1] = y0 + zuschnittY[k];
    }
    // Die sichtbaren animierten Dreiecke frontal auf das Stoffraster projizieren.
    for (const teil of teile) {
      teil.verforme(matrix);
      const p = teil.punkte, dreiecke = teil.dreiecke;
      for (let k = 0; k < dreiecke.length; k += 3) {
        const a = dreiecke[k], b = dreiecke[k + 1], c = dreiecke[k + 2];
        const j0 = Math.max(0, Math.floor((y0 - Math.max(p[a+1], p[b+1], p[c+1])) * ZEILEN / .334) - 2);
        const j1 = Math.min(ZEILEN, Math.ceil((y0 - Math.min(p[a+1], p[b+1], p[c+1])) * ZEILEN / .334) + 2);
        if (j0 > j1) continue;
        const bx = p[b] - p[a], by = p[b+1] - p[a+1], cx = p[c] - p[a], cy = p[c+1] - p[a+1];
        const det = bx * cy - by * cx;
        if (Math.abs(det) < 1e-8) continue;
        // Konservative Tiefenschranke über eine halbe Masche in alle Richtungen.
        const radius = .008;
        const links = Math.min(p[a], p[b], p[c]) - radius, rechts = Math.max(p[a], p[b], p[c]) + radius;
        const dzB = p[b+2] - p[a+2], dzC = p[c+2] - p[a+2];
        const spielS = radius * (Math.abs(cy) + Math.abs(cx)) / Math.abs(det);
        const spielT = radius * (Math.abs(by) + Math.abs(bx)) / Math.abs(det);
        const spielSumme = radius * (Math.abs(cy - by) + Math.abs(bx - cx)) / Math.abs(det);
        const tiefe = radius * (Math.abs(dzB * cy - dzC * by) + Math.abs(dzC * bx - dzB * cx)) / Math.abs(det);
        const zMin = Math.min(p[a+2], p[b+2], p[c+2]);
        for (let j = j0; j <= j1; j++) {
          const reihe = j * BREITE, x0 = werte[3 * reihe], schritt = spaltenWeite[j];
          // Eine Pufferspalte deckt die Float32-Rundung des Stoffrasters ab.
          const linksI = reihe + Math.max(0, Math.ceil((links - x0) / schritt) - 1);
          const rechtsI = reihe + Math.min(SPALTEN, Math.floor((rechts - x0) / schritt) + 1);
          for (let i = linksI; i <= rechtsI; i++) {
            const x = werte[3 * i];
            if (x < links || x > rechts) continue;
            const dx = x - p[a], dy = werte[3 * i + 1] - p[a+1];
            const s = (dx * cy - dy * cx) / det, t = (bx * dy - by * dx) / det;
            if (s >= -spielS && t >= -spielT && s + t <= 1 + spielSumme) {
              const z = Math.max(zMin, p[a+2] + dzB * s + dzC * t - tiefe);
              oberflaeche[i] = Math.min(oberflaeche[i], z);
            }
          }
        }
      }
    }
    // Falten hängen über einzelnen Beinkanten; die Fläche brückt zwischen beiden Beinen.
    for (let j = 0; j <= ZEILEN; j++) {
      const anfang = j * BREITE, ende = anfang + SPALTEN;
      let z = Infinity;
      for (let k = anfang; k <= ende; k++) {
        z = Math.min(oberflaeche[k], z + SEITENFALL);
        werte[3 * k + 2] = Math.min(z0 - .055, z);
      }
      z = Infinity;
      for (let k = ende; k >= anfang; k--) {
        z = Math.min(oberflaeche[k], z + SEITENFALL);
        werte[3 * k + 2] = Math.min(werte[3 * k + 2], z);
      }
    }
    // Ein schmaler Saumabschnitt folgt der Beinspitze, die übrige Fläche läuft weich darauf zu.
    for (let i = 0; i <= SPALTEN; i++) {
      for (let j = 1; j <= ZEILEN; j++) {
        const k = j * BREITE + i;
        position.setZ(k, Math.min(position.getZ(k), position.getZ(k - BREITE) + .008));
      }
      for (let j = ZEILEN - 1; j >= 2; j--) {
        const k = j * BREITE + i;
        position.setZ(k, Math.min(position.getZ(k), position.getZ(k + BREITE) + .010));
      }
    }
    for (let k = 0; k < anzahl; k++) werte[3 * k + 2] -= falten[k];
    position.needsUpdate = true;
    geo.computeVertexNormals();
  }
  passeAn();
  return { mesh: schuerze, passeAn, loese() { schuerze.removeFromParent(); geo.dispose(); material.dispose(); } };
}
