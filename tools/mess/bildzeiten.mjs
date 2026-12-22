/** D574. Jede Reihe beginnt mit einer neuen Uhr. Zwischen zwei Läufen
 * liegt kein Bildintervall. Alle Intervalle haben das gleiche Gewicht. */
export function laufzeiten(...reihen) {
  return bildzeiten(reihen.flatMap(bilder => {
    if (bilder.length < 2) throw Error('Zu kurzer Messlauf');
    return bilder.slice(1).map(([t],i) => t - bilder[i][0]);
  }));
}

/** Intervalle zwischen zwei requestAnimationFrame-Zeitstempeln in Millisekunden. */
export function bildzeiten(zeiten, zielFps = 60) {
  if (!Number.isFinite(zielFps) || zielFps <= 0) throw Error('Ungültige Zielbildrate');
  if (zeiten.some(ms => !Number.isFinite(ms) || ms <= 0)) throw Error('Ungültiges Bildintervall');

  const sortiert = [...zeiten].sort((a, b) => a - b);
  // Gleiche Quantilkonvention wie bei den historischen A/B-Berichten.
  const quantil = p => sortiert[Math.min(sortiert.length - 1, Math.floor(sortiert.length * p))] ?? null;
  const dauerMs = zeiten.reduce((summe, ms) => summe + ms, 0);
  const budgetMs = 1000 / zielFps;
  // Ein 60-Hz-Takt erscheint bei auf Zehntelmillisekunden gerundeten Marken
  // abwechselnd als 16,6 / 16,7 ms. Das Band erklärt den Rohbefund, zählt ihn aber mit.
  const rundungsbandMs = 0.1;
  const ueberBudget = zeiten.filter(ms => ms > budgetMs).length;
  const ueberBudgetMitAbstand = zeiten.filter(ms => ms > budgetMs + rundungsbandMs).length;
  return {
    bilder: zeiten.length, dauerMs, fps: dauerMs > 0 ? zeiten.length * 1000 / dauerMs : null,
    medianMs: quantil(.5), p95Ms: quantil(.95), p99Ms: quantil(.99), maxMs: quantil(1),
    ueber25ms: zeiten.filter(ms => ms > 25).length, ueber50ms: zeiten.filter(ms => ms > 50).length,
    zielFps, budgetMs, rundungsbandMs, ueberBudget, davonImRundungsband: ueberBudget - ueberBudgetMitAbstand,
    ueberBudgetMitAbstand, alleIntervalleImBudget: zeiten.length > 0 && ueberBudget === 0,
  };
}
