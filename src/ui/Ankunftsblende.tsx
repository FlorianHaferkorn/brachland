import { OBERFLAECHE } from './oberflaeche.js';
import { useLayoutEffect, useRef } from 'react';
import { ANKUNFTSBLENDE } from '../scenes/ankunftsblende.js';

/**
 * D1084: Dunkle Fläche über der Welt, unter allen Anzeigen. Sie schaltet am DOM vorbei an React, damit sie noch im Bild
 * des Sprungs steht; ein Zustandswechsel käme erst danach.
 */
export function Ankunftsblende() {
  const flaeche = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const zeige = () => {
      const stil = flaeche.current?.style;
      if (!stil) return;
      stil.transition = ANKUNFTSBLENDE.zu ? 'none' : 'opacity 700ms ease-out';
      stil.opacity = ANKUNFTSBLENDE.zu ? '1' : '0';
    };
    zeige();
    return ANKUNFTSBLENDE.abonniere(zeige);
  }, []);
  return <div ref={flaeche} aria-hidden="true" data-ankunftsblende
    style={{ position: 'fixed', inset: 0, zIndex: 5, pointerEvents: 'none', background: '#0b0f0d', opacity: 0 }}>
    {OBERFLAECHE && <span className="of-rubrik">Aufwachen</span>}
  </div>;
}
