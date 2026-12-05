/** Messung am dargestellten Mesh, nach Mixer und IK. Die ersten beiden Funktionen laufen per page.evaluate. */
export function bereiteStandfuss() {
  const koerper = window.__messgewand;
  const szene = window.__szene;
  if (!koerper?.isSkinnedMesh || typeof szene?.userData.standfussHoehe !== 'function') {
    throw Error('Für die Sohlenprobe werden die gewählte Figur und der Spielschalter standfussprobe=1 benötigt.');
  }
  const schuhe = [];
  szene.traverse(m => {
    if (m.isSkinnedMesh && /_Feet(?:_Boots)?$/.test(m.name)
      && m.skeleton.bones.some(b => koerper.skeleton.bones.includes(b))) schuhe.push(m);
  });
  if (schuhe.length !== 1) throw Error('Stiefelnetz der gewählten Figur nicht eindeutig: ' + schuhe.length);
  const schuh = schuhe[0];
  const ind = schuh.geometry.getAttribute('skinIndex');
  const ecken = { links: [], rechts: [] };
  for (let i = 0; i < ind.count; i++) {
    const name = schuh.skeleton.bones[ind.getX(i)].name;
    if (name.endsWith('_l')) ecken.links.push(i);
    if (name.endsWith('_r')) ecken.rechts.push(i);
  }
  if (!ecken.links.length || !ecken.rechts.length) throw Error('Stiefel ohne zuordenbare Ecken auf beiden Seiten.');
  window.__standfuss = { schuh, ecken, vorher: {}, punkt: schuh.position.clone() };
}

export function liesStandfuss() {
  // Wie content/figurlaufzeit.json, gang.sohle.toleranz: 6 mm Abstand gelten als bodennah.
  const toleranz = .006;
  const { schuh, ecken, vorher, punkt } = window.__standfuss;
  const hoehe = window.__szene.userData.standfussHoehe;
  const werte = {};
  for (const [seite, indices] of Object.entries(ecken)) {
    const kontakt = new Map();
    let tief = Infinity, drift = Infinity;
    for (const i of indices) {
      schuh.getVertexPosition(i, punkt).applyMatrix4(schuh.matrixWorld);
      const abstand = punkt.y - hoehe(punkt.x, punkt.z);
      if (!Number.isFinite(abstand)) throw Error('Bodenkontakt konnte nicht vermessen werden.');
      tief = Math.min(tief, abstand);
      if (Math.abs(abstand) > toleranz) continue;
      kontakt.set(i, [punkt.x, punkt.z]);
      const alt = vorher[seite]?.get(i);
      if (alt) drift = Math.min(drift, Math.hypot(punkt.x-alt[0], punkt.z-alt[1]));
    }
    vorher[seite] = kontakt;
    werte[seite] = { sohlenabstandMm: 1000*tief, kontaktpunkte: kontakt.size,
      // Kleinster Versatz eines in beiden Bildern bodennahen Materialpunkts. Ein Abrollen
      // darf den tiefsten Vertex wechseln; allein daraus folgt kein messbares Rutschen.
      driftMm: Number.isFinite(drift) ? drift*1000 : null };
  }
  return werte;
}

export function werteStandfuss(bilder) {
  if (!bilder.length) throw Error('Keine Bilder für die Standfußauswertung.');
  const bericht = {};
  for (const seite of ['links', 'rechts']) {
    const fuesse = bilder.map(b => b.fuesse[seite]);
    // Bei einer Teilauswertung beginnt das erste Bild ein neues Intervall.
    const drift = fuesse.slice(1).map(f => f.driftMm).filter(Number.isFinite).sort((a,b) => a-b);
    const staende = fuesse.filter(f => f.kontaktpunkte > 0);
    bericht[seite] = { bilder: fuesse.length, kontaktbilder: staende.length,
      groesstesEinsinkenMm: Math.max(0, ...fuesse.map(f => -f.sohlenabstandMm)),
      groessterAbstandMm: Math.max(...fuesse.map(f => f.sohlenabstandMm)),
      driftIntervalle: drift.length, driftP95Mm: drift[Math.floor(drift.length*.95)] ?? null,
      driftMaximumMm: drift.at(-1) ?? null };
  }
  return bericht;
}
