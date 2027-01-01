import { OBERFLAECHE } from './oberflaeche.js';
/**
 * BRACHLAND — Witterungsanzeige
 *
 * Zeigt Richtung und Abstand zur nächsten Kreatur.
 *
 * Der Grund ist gemessen, nicht gefühlt: Im Œntal stehen im Schnitt 3,7 Kreaturen
 * in Sichtweite, die nächste 62 m entfernt. Eine 0,9 m hohe Silhouette ist auf 62 m
 * bei 55° Sichtfeld aber nur **zwölf Pixel** hoch — im Dämmerlicht, im Nebel, gegen
 * einen dunklen Hang. Wer nichts findet, hat nicht schlecht gesucht; das Auge kann
 * das nicht leisten. Mehr Kreaturen hätten daran nichts geändert.
 *
 * Bewusst zurückhaltend: ein Strich, ein Zahlenwert, gedämpfte Farbe. **Nicht** die
 * Signalfarbe — die gehört dem Befall (ADR-0002). Der Balken wird kräftiger, je
 * näher die Kreatur ist; das ersetzt eine Karte, die es nicht geben soll.
 *
 * Läuft über requestAnimationFrame und schreibt direkt in den DOM-Knoten. Ein
 * React-State bei 60 Bildern je Sekunde wäre für einen gedrehten Strich absurd.
 */
import { useEffect, useRef } from 'react';
import { LADEBILD_AN, ladezeit } from '../scenes/ladezeit.js';
import type { Naehe } from '../scenes/RegionsSzene.js';
import { WETTER } from '../spiel/wetter.js';
import { WETTERWERTE } from '../engine/wetter.js';
import { peilung } from '../spieler/peilung.js';
import type { Spur } from './benutzeTechniken.js';

/** Weiter entfernte Kreaturen zeigt die Anzeige nicht — sonst führt sie quer durchs Tal. */
const REICHWEITE = 260;

export function Witterung({ naehe, spur, ort }: {
  naehe: React.RefObject<Naehe>;
  /** D909: Fährte und Sammlerblick, erst wenn gelernt. D911: das Bündel. */
  spur?: React.RefObject<Spur>; ort?: () => { x: number; z: number } | undefined;
}) {
  const spurHuelle = useRef<HTMLDivElement>(null);
  const spurText = useRef<HTMLSpanElement>(null);
  const spurPfeil = useRef<HTMLSpanElement>(null);
  const huelle = useRef<HTMLDivElement>(null);
  const pfeil = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let laeuft = true;
    let letzterText = '';
    const schritt = () => {
      if (!laeuft) return;
      const n = naehe.current;
      const h = huelle.current;
      if (h && n) {
        const sichtbar = n.abstand < REICHWEITE;
        h.style.opacity = sichtbar ? '1' : '0';
        if (sichtbar) {
          // Nah = kräftig, fern = blass. Der Verlauf ist die eigentliche Information.
          const naeher = 1 - Math.min(1, n.abstand / REICHWEITE);
          if (pfeil.current) {
            pfeil.current.style.transform = `rotate(${n.winkel}rad)`;
            pfeil.current.style.opacity = String(0.35 + 0.65 * naeher);
          }
          const neu = `${Math.round(n.abstand)} m`;
          if (text.current && neu !== letzterText) { text.current.textContent = neu; letzterText = neu; }
        }
      }
      const u = spur?.current, o = ort?.();
      if (spurHuelle.current && spurText.current && spurPfeil.current) {
        const q = u?.ziel, d = q && o ? Math.hypot(q.x - o.x, q.z - o.z) : null;
        const zeile = [u?.revier, q && d !== null ? `${q.name} ${Math.round(d)} m` : ''].filter(Boolean).join(' · ');
        if (spurText.current.textContent !== zeile) spurText.current.textContent = zeile;
        spurHuelle.current.style.opacity = zeile ? '1' : '0';
        // Die Blickrichtung liefert die Szene (`gier`). Ohne sie bleibt nur der Abstand.
        const gier = n?.gier;
        spurPfeil.current.style.display = q && o && gier !== undefined ? 'inline-block' : 'none';
        if (q && o && gier !== undefined) spurPfeil.current.style.transform = `rotate(${peilung(o.x, o.z, q.x, q.z, gier)}rad)`;
      }
      requestAnimationFrame(schritt);
    };
    const id = requestAnimationFrame(schritt);
    return () => { laeuft = false; cancelAnimationFrame(id); };
  }, [naehe, spur, ort]);

  return (<>
    <div ref={huelle} className={OBERFLAECHE ? 'of-anzeige' : undefined} style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)',
      bottom: 'calc(env(safe-area-inset-bottom, 8px) + 30px)',
      display: 'flex', alignItems: 'center', gap: 8, zIndex: 10,
      pointerEvents: 'none', transition: 'opacity 400ms ease',
      background: '#141b17cc', padding: '5px 11px', borderRadius: 20,
      border: '1px solid #8a764899',
    }}>
      <div ref={pfeil} style={{
        width: 15, height: 15, color: '#e2d9c4',
        display: 'grid', placeItems: 'center',
      }}>
        {/* Ein Strich mit Spitze — kein Symbol, das erklärt werden muss. */}
        <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
          <path d="M7.5 1.5 L11.5 12 L7.5 9.4 L3.5 12 Z" fill="currentColor" />
        </svg>
      </div>
      <span ref={text} style={{
        fontFamily: 'ui-monospace, monospace', fontSize: 11, color: '#e2d9c4',
        letterSpacing: 0.3, minWidth: 42,
      }}>—</span>
    </div>
    {spur && <div ref={spurHuelle} className={OBERFLAECHE ? 'of-spur' : undefined} style={{
      position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(env(safe-area-inset-bottom, 8px) + 6px)',
      zIndex: 10, pointerEvents: 'none', opacity: 0, transition: 'opacity 400ms ease', whiteSpace: 'nowrap',
      font: '11px/1.4 ui-monospace, monospace', color: '#e2d9c4', textShadow: '0 1px 2px #000',
    }}><span ref={spurText} /><span ref={spurPfeil} style={{ display: 'none', marginLeft: 6 }}>↑</span></div>}
  </>);
}

const WETTERSATZ: Partial<Record<string, string>> = {
  nieselregen: 'Es nieselt.', landregen: 'Es regnet.', gewitter: 'Ein Gewitter zieht auf.', nebel: 'Nebel zieht auf.', foehn: 'Der Föhn kommt durch.',
};
const SATZ_MS = 5000;
/** So lange blendet das Ladebild aus. */
const LADEBLENDE_MS = 800;

/** Der Wetterhinweis wartet, bis das Ladebild weg ist: Sonst läge er darüber, und der Satz zum Regen liefe ungesehen ab. `offenSeit` ist null, solange noch geladen wird. */
export const wetterhinweisFrei = (ladebild: boolean, offenSeit: number | null, jetzt: number) => !ladebild || (offenSeit !== null && jetzt - offenSeit >= LADEBLENDE_MS);

/** Was man beim Umschlag liest. Trocken und bedeckt sieht man, nur das Ende des Regens steht da. */
export function wettersatz(vorher: { lage: string; rutschig: boolean } | undefined, jetzt: { lage: string; rutschig: boolean }): string {
  const nass = (l?: string) => l === 'nieselregen' || l === 'landregen' || l === 'gewitter';
  const lage = vorher?.lage === jetzt.lage ? '' : WETTERSATZ[jetzt.lage] ?? (nass(vorher?.lage) ? 'Der Regen hört auf.' : '');
  return [lage, jetzt.rutschig && !vorher?.rutschig ? 'Der Boden ist rutschig.' : ''].filter(Boolean).join(' ');
}

/** Spieler lesen beim Wetterwechsel kurz einen Satz. Die Zahlen gehören zur Messansicht (F3). */
export function Wetterzeile({ messung }: { messung: boolean }) {
  const zeile = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let vorher: { lage: string; rutschig: boolean } | undefined, bis = 0, offenSeit: number | null = null;
    const schreibe = () => {
      const w = WETTER.aktuell, el = zeile.current;
      if (!el) return;
      if (offenSeit === null && ladezeit() !== null) offenSeit = performance.now();
      if (!w || !wetterhinweisFrei(LADEBILD_AN, offenSeit, performance.now())) { el.hidden = true; return; }
      if (!messung) {
        const jetzt = { lage: w.lage, rutschig: w.bodennaesse > WETTERWERTE.tritt.matschAb };
        const satz = wettersatz(vorher, jetzt);
        vorher = jetzt;
        if (satz) { el.textContent = satz; bis = performance.now() + SATZ_MS; }
        el.hidden = performance.now() >= bis;
        return;
      }
      const name = (art: string) => art === 'foehn' ? 'Föhn' : art[0].toUpperCase() + art.slice(1);
      const lage = w.wechselanteil > 0 && w.wechselanteil < 1 && w.von !== w.nach
        ? name(w.von) + ' → ' + name(w.nach) : name(w.lage);
      const ziel = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][(Math.round(Math.atan2(w.windX, -w.windZ) * 4 / Math.PI) + 8) % 8];
      const regen = w.regenMmH > 0 ? ' · ' + w.regenMmH.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' mm/h' : '';
      const boden = w.bodennaesse > WETTERWERTE.tritt.matschAb ? ' · Weniger Halt' : '';
      el.hidden = false;
      el.textContent = `${lage}${regen} · ${Math.round(w.temperaturC)} °C · Wind nach ${ziel} ${Math.round(w.windMs)} m/s${boden}`;
    };
    schreibe();
    const takt = window.setInterval(schreibe, 1000);
    return () => window.clearInterval(takt);
  }, [messung]);
  return <div ref={zeile} role="status" className="brach-tafel brach-meldung" style={{ top: 12, pointerEvents: 'none' }} />;
}
