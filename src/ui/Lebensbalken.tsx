import { OBERFLAECHE } from './oberflaeche.js';
/** D1245: zeichnet die Lebensbalken der Gegner; Regeln in `balkenlauf.ts`. Die Knoten hängen am Bildtakt, nicht am React-Zustand. */
import { useEffect, useRef } from 'react';
import { PALETTE } from '../world/palette.js';
import { REGENTENHINWEIS, balkenSicht, laufeBalken, type Balkengegner, type Balkenlauf } from './balkenlauf.js';

const LEBEN = '#a0392e', VERLUST = '#d8cdb4', HALTUNG = OBERFLAECHE ? 'var(--zink)' : '#b89a5a', TAUMELT = '#6f8fb0', SIGNAL = PALETTE.befall.signal;

function baue(name?: string): HTMLDivElement {
  const k = document.createElement('div'); k.dataset.balken = name ? 'regent' : 'gegner';
  const breit = name ? 'min(620px, 62vw)' : '92px', hoch = name ? 9 : 5;
  k.style.cssText = `position:absolute;opacity:0;width:${breit};${name ? 'left:50%;bottom:calc(env(safe-area-inset-bottom, 8px) + 118px);transform:translateX(-50%)' : 'left:0;top:0;will-change:transform'}`;
  k.innerHTML = `<div data-t="name" style="font:15px/1.3 system-ui,sans-serif;color:#e6ddcb;text-shadow:0 1px 3px #000;margin-bottom:4px"></div>
<div style="position:relative;height:${hoch}px;background:#0d1210d0;outline:1px solid #14100cd0">
<div data-t="nach" style="position:absolute;inset:0;background:${VERLUST};transform-origin:left"></div>
<div data-t="leben" style="position:absolute;inset:0;background:${LEBEN};transform-origin:left"></div>
<div data-t="wund" style="position:absolute;top:-2px;bottom:-2px;width:2px"></div></div>
<div style="height:${name ? 3 : 2}px;margin-top:2px;background:#0d121090"><div data-t="haltung" style="height:100%;transform-origin:left"></div></div>`;
  const n = k.querySelector<HTMLElement>('[data-t=name]')!;
  if (name) n.textContent = name; else n.remove();
  return k;
}

export function Lebensbalken({ stand, wundAb }: { stand: React.RefObject<{ gegnerbalken?: Balkengegner[] } | null>; wundAb?: number }) {
  const wurzel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const alle = new Map<string, { k: HTMLDivElement; l: Balkenlauf | undefined; teil: Record<string, HTMLElement> }>();
    let vor = performance.now(), id = 0;
    const schritt = (ms: number) => {
      const dt = Math.min(0.1, Math.max(0, (ms - vor) / 1000)); vor = ms;
      const gegner = stand.current?.gegnerbalken ?? [], da = new Set(gegner.map(g => g.id));
      for (const [i, b] of alle) if (!da.has(i)) { b.k.remove(); alle.delete(i); }
      for (const g of gegner) {
        let b = alle.get(g.id);
        if (!b) {
          const k = baue(g.name); wurzel.current?.append(k);
          b = { k, l: undefined, teil: Object.fromEntries([...k.querySelectorAll<HTMLElement>('[data-t]')].map(e => [e.dataset.t!, e])) };
          alle.set(g.id, b);
        }
        if (REGENTENHINWEIS && g.name && b.teil.name.textContent !== g.name) b.teil.name.textContent = g.name;
        b.l = laufeBalken(b.l, g.leben, dt);
        b.k.style.opacity = String(g.name || g.ort ? balkenSicht(g, b.l) : 0);
        if (!g.name && g.ort) b.k.style.transform = `translate(${(g.ort.x * innerWidth).toFixed(1)}px, ${(g.ort.y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
        b.teil.leben.style.transform = `scaleX(${g.leben.toFixed(4)})`;
        b.teil.nach.style.transform = `scaleX(${b.l.nach.toFixed(4)})`;
        b.teil.haltung.style.transform = `scaleX(${g.haltung.toFixed(4)})`;
        b.teil.haltung.style.background = g.betaeubt ? TAUMELT : HALTUNG;
        b.teil.wund.style.opacity = g.wund && wundAb !== undefined ? '1' : '0';
        if (g.wund && wundAb !== undefined) { b.teil.wund.style.left = `${wundAb * 100}%`; b.teil.wund.style.background = g.leben <= wundAb ? SIGNAL : '#f3f0e6'; }
      }
      id = requestAnimationFrame(schritt);
    };
    id = requestAnimationFrame(schritt);
    return () => { cancelAnimationFrame(id); for (const b of alle.values()) b.k.remove(); };
  }, [stand, wundAb]);
  return <div ref={wurzel} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} />;
}
