/**
 * D1786: Wege zur kleinen Hütte am Wehr, vor und nach dem Sieg, auf der Gehwelt des Spiels (`wegsuche.ts`) mit `wehrziel=1`.
 *
 *   node --import tsx tools/mess/wehrwege.ts [--json]
 *
 * Trocken heisst: höchstens 1,1 m Wasser (`TIEFE_MAX`). Schwimmend zählt der See wie flaches Wasser. Die letzten Meter über die Stufen liegen unter dem
 * 2-m-Raster und werden in Schritten von 5 cm mit den Regeln der Figur gegangen: Körper, Gehgrenze über die Tastweite, Trittfläche.
 */
import { pathToFileURL } from 'node:url';

type Punkt = readonly [number, number];
export interface Wehrweg { zeit: 'vor dem Sieg' | 'nach dem Sieg'; start: string; ziel: string; art: 'zu Fuss' | 'schwimmend'; meter?: number; geschwommen?: number; punkte?: Punkt[]; hakt?: string }

export async function wehrwege(): Promise<{ wege: Wehrweg[]; schluessel: string }> {
  process.env.WEHRZIEL = '1';
  const { ladeGehwelt, sucheWeg, laenge } = await import('./wegsuche.js'), { ladeOentalAntritt } = await import('./oental-antritt-probe.js');
  const welt = await ladeGehwelt('oental'), w = await ladeOentalAntritt(), { FLUTPEGEL } = await import('../../src/world/flutpegel.js'), { STEIGUNG_MAX, TAST_WEITE } = await import('../../src/spieler/klettern.js'), { SCHWIMMEN_AB } = await import('../../src/spieler/tempo.js'), { FUND_AB } = await import('../../src/spiel/fundstelle.js');
  const becken = w.becken!, H = becken.plan.wehr!.ziel!.huette!, X = becken.plan.damm.linie[0]![0], S = becken.spiegel, mitte = X + H.vorn - H.podest.tief / 2 - .1, tuer: Punkt = [mitte, H.tuer.z], fund = becken.plan.fund as unknown as Punkt;
  // Fuss der Treppe: so weit nördlich, bis die Stufen im Seegrund enden.
  let z = H.tuer.z - .65; while (w.trittHoehe([mitte, z - .1]) > w.basisHoehe([mitte, z - .1]) + .01) z -= .1; const fuss: Punkt = [mitte, z - .6];
  const watTiefe = (p: Punkt) => { const t = w.wasserTiefe(p); return t > 0 ? Math.max(0, w.basisHoehe(p) + t - w.trittHoehe(p)) : 0; };
  const nass = (punkte: readonly Punkt[]) => { let m = 0; for (let i = 1; i < punkte.length; i++) { const [a, b] = [punkte[i - 1]!, punkte[i]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .1); for (let k = 0; k < n; k++) if (watTiefe([a[0] + (b[0] - a[0]) * (k + .5) / n, a[1] + (b[1] - a[1]) * (k + .5) / n]) >= SCHWIMMEN_AB) m += l / n; } return m; };
  /** Gerade Strecke wie die Figur: Gibt die Stelle zurück, an der sie hängen bleibt. */
  const gehe = (von: Punkt, nach: Punkt): string | undefined => {
    const l = Math.hypot(nach[0] - von[0], nach[1] - von[1]), ux = (nach[0] - von[0]) / l, uz = (nach[1] - von[1]) / l;
    for (let s = 0; s <= l; s += .05) {
      const p: Punkt = [von[0] + ux * s, von[1] + uz * s], y = w.trittHoehe(p), schwimmt = watTiefe(p) >= SCHWIMMEN_AB, [kx, kz] = w.schiebeRaus(p[0], p[1], schwimmt ? S - SCHWIMMEN_AB : y);
      if (Math.hypot(kx - p[0], kz - p[1]) > .01) return `Körper bei ${p.map(v => v.toFixed(1))}`;
      const t = Math.min(TAST_WEITE, l - s), steil = (w.trittHoehe([p[0] + ux * t, p[1] + uz * t]) - y) / TAST_WEITE;
      if (!schwimmt && steil > STEIGUNG_MAX) return `zu steil bei ${p.map(v => v.toFixed(1))}`;
    }
    return undefined;
  };
  const wege: Wehrweg[] = [], starts: [string, Punkt][] = [['Lehrstart', w.start], ['Fund', fund], ['Südufer', [1038, 908]], ['Nordufer', [1040, 800]]];
  for (const zeit of ['vor dem Sieg', 'nach dem Sieg'] as const) {
    FLUTPEGEL[1] = zeit === 'vor dem Sieg' ? 0 : becken.plan.auslauf!.tiefe;
    // Rund ums Wehr genügt: Eine erfolglose Suche liefe sonst über die ganze Region.
    const nah = { ...welt, tiefe: (p: Punkt) => Math.abs(p[0] - 1050) < 150 && Math.abs(p[1] - 870) < 120 ? welt.tiefe(p) : Infinity };
    // Im See zählt beim Schwimmen der Spiegel als Boden. Tiere bleiben gemieden wie in der Wegsuche.
    const see = { ...nah, tiefe: (p: Punkt) => { const t = nah.tiefe(p); return Number.isFinite(t) ? Math.min(1.05, t) : t; }, hoehe: (p: Punkt) => { const t = welt.tiefe(p); return welt.hoehe(p) + Math.max(0, t - 1.05); } };
    for (const [start, von] of starts) for (const [ziel, ort, radius, treppe] of [['Fund stauwehr', fund, FUND_AB - 1, false], ['Tafel und Tür', fuss, 2, true]] as const) for (const art of ['zu Fuss', 'schwimmend'] as const) {
      // Vom Lehrstart geht es zum Fund, vom Fund zur Hütte.
      if ((start === 'Lehrstart' && treppe) || (start === 'Fund' && !treppe)) continue;
      if (art === 'schwimmend' && wege.at(-1)!.meter !== undefined) continue;
      const weg: Wehrweg = { zeit, start, ziel, art }; wege.push(weg);
      try {
        const punkte = sucheWeg(start === 'Lehrstart' ? welt : art === 'zu Fuss' ? nah : see, von, ort, radius);
        if (treppe) { const hakt = gehe(punkte.at(-1)!, fuss) ?? gehe(fuss, tuer); if (hakt) { weg.hakt = hakt; continue; } punkte.push(fuss, tuer); }
        weg.punkte = punkte; weg.meter = Math.round(laenge(punkte)); weg.geschwommen = +nass(punkte).toFixed(1);
      } catch (f) { weg.hakt = (f as Error).message; }
    }
  }
  FLUTPEGEL.fill(0);
  return { wege, schluessel: 'schluessel-schieberhaus liegt nach dem Sieg beim Fund stauwehr am Ufer (src/spiel/schieberhaus.ts), nur mit ?regentenlohn=1 und ?wehrziel=1' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { wege, schluessel } = await wehrwege();
  if (process.argv.includes('--json')) console.log(JSON.stringify(wege));
  else for (const g of wege) console.log(`${g.zeit} | ${g.start} → ${g.ziel} | ${g.art} | ${g.hakt ? 'HAKT: ' + g.hakt : `${g.meter} m, davon ${g.geschwommen} m schwimmend | ${g.punkte!.slice(-7).map(p => p.map(v => v.toFixed(0)).join('/')).join(' ')}`}`);
  if (!process.argv.includes('--json')) console.log(schluessel);
}
