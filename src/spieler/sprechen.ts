/**
 * Mundbewegung zum gezeigten Satz (D934). Es gibt keine Tonaufnahmen: Die Laute kommen aus den Buchstaben, das Tempo entspricht
 * ruhigem Sprechen. Vokale öffnen oder runden den Mund, M, B und P schliessen die Lippen, Satzzeichen sind Pausen.
 * Nur die Rechnung, die Formen `Offen` und `Rund` setzt `lidschlag.ts`.
 */
export interface Laut { offen: number; rund: number; dauer: number }

/** Rund fünf Silben je Sekunde. */
const JE_LAUT = 0.07, KOMMA = 0.22, PUNKT = 0.42;
const VOKALE: Record<string, readonly [number, number]> = {
  a: [1, 0], ä: [.8, 0], e: [.5, 0], i: [.32, 0], y: [.25, .7], o: [.6, .75], ö: [.42, .8], u: [.25, 1], ü: [.22, 1],
};

export function lautfolge(satz: string): Laut[] {
  const t = satz.toLowerCase(), folge: Laut[] = []; let silbe = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!, v = VOKALE[c];
    if (v) {
      // Die erste Silbe trägt meist den Ton; ein e danach ist ein schwacher Murmellaut. Doppelvokale gleiten.
      const matt = silbe === 0 ? 1 : c === 'e' ? .5 : .8, lang = t[i + 1] === c || t[i + 1] === 'h' ? 1.7 : 1.25;
      folge.push({ offen: v[0] * matt, rund: v[1] * matt, dauer: JE_LAUT * lang });
      if (t[i + 1] === c || t[i + 1] === 'h') i++;
      if (!VOKALE[t[i + 1] ?? '']) silbe++;
    } else if ('mbp'.includes(c)) { folge.push({ offen: 0, rund: 0, dauer: JE_LAUT }); if (t[i + 1] === c) i++; }
    else if ('fvw'.includes(c)) folge.push({ offen: .05, rund: 0, dauer: JE_LAUT * .9 });
    else if (t.startsWith('sch', i)) { folge.push({ offen: .15, rund: .55, dauer: JE_LAUT * 1.3 }); i += 2; }
    else if (/[a-zß]/.test(c)) { folge.push({ offen: .16, rund: 0, dauer: JE_LAUT * .6 }); if (t[i + 1] === c) i++; }
    else if (/[.!?…:]/.test(c)) { folge.push({ offen: 0, rund: 0, dauer: PUNKT }); while (/[.!?…:]/.test(t[i + 1] ?? '')) i++; silbe = 0; }
    else if (/[,;–—]/.test(c)) { folge.push({ offen: .04, rund: 0, dauer: KOMMA }); silbe = 0; }
    else if (/\s/.test(c)) silbe = 0;
    else if (/\d/.test(c)) folge.push({ offen: .5, rund: .2, dauer: .28 });
  }
  return folge;
}

/** Läuft durch einen Satz. `schritt` gibt die Mundstellung, träge wie Lippen und Kiefer; danach schliesst sich der Mund. */
export function baueSprechen() {
  let folge: Laut[] = [], stelle = 0, rest = 0, warten = 0; const ist = { offen: 0, rund: 0 };
  return {
    ist,
    beginne(satz: string | null, verzug = 0) { folge = satz ? lautfolge(satz) : []; stelle = 0; rest = folge[0]?.dauer ?? 0; warten = verzug; },
    get spricht() { return stelle < folge.length; },
    schritt(dt: number) {
      let d = dt;
      if (warten > 0) { const w = Math.min(warten, d); warten -= w; d -= w; }
      while (d > 0 && stelle < folge.length) { const w = Math.min(rest, d); rest -= w; d -= w; if (rest <= 1e-9) { stelle++; rest = folge[stelle]?.dauer ?? 0; } }
      const l = warten > 0 ? undefined : folge[stelle];
      for (const k of ['offen', 'rund'] as const) {
        const z = l?.[k] ?? 0, n = ist[k] + (z - ist[k]) * (1 - Math.exp(-dt / (k === 'offen' ? .042 : .06)));
        ist[k] = !l && n < .004 ? 0 : n;
      }
      return ist;
    },
  };
}
