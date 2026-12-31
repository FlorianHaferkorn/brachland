/** D1655. Die Leinwand gehört nur diesem Raum. Im Stadel genügt je ein
 * Bild beim Aufbau, nachgeladenen Möbelstück oder Wechsel des Formats. */
import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group, PerspectiveCamera } from 'three';
import { baueStubenbild, raumdateien, richteEin, stelleStubenkamera } from '../world/stubenbild.js';
import type { Einblick } from './einblick.js';
import { hatEinblick } from './oberflaeche.js';
import { legeBereit } from '../world/stubendatei.js';

/** Ein Bild des Spiels abwarten, im verdeckten Fenster höchstens 100 ms. */
const naechstesBild = () => new Promise<void>(ok => { const uhr = setTimeout(ok, 100); requestAnimationFrame(() => { clearTimeout(uhr); setTimeout(ok, 0); }); });
/** D1782: Die neue Wirtsstube kommt erst mit ihrem Schalter in den Speicher. */
const ladeWirtsstube = () => import('../world/wirtsstube.js');
export const ladeRaumVor = (id: string): void => { if (hatEinblick(id)) void ladeWirtsstube().then(m => legeBereit(m.WIRTSDATEIEN)); else legeBereit(raumdateien(id)); };

export default function Stubenbild({ id, tageszeit, kalendertag, geheilt, fertig, einblick, nah }: {
  id: string; tageszeit: number; kalendertag: number; geheilt: boolean;
  /** D1729: Alle Möbel und Bilder hängen, oder sie fehlen endgültig. */
  fertig?: () => void;
  /** D1782: Läuft er, führt er die Kamera; `nah` meldet die Ankunft am Tresen. */
  einblick?: Einblick; nah?: () => void;
}) {
  const { scene, camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    stelleStubenkamera(camera as PerspectiveCamera, id, size.width / size.height, einblick?.naehe());
    invalidate();
  }, [camera, id, size.width, size.height, invalidate, einblick]);
  const zuletzt = useRef(1);
  useFrame((_, dt) => {
    if (!einblick) return;
    const angekommen = einblick.schritt(dt), naehe = einblick.naehe();
    // Auch nach einem Tastendruck einmal nachstellen; danach ruht die Kamera wieder.
    if (naehe !== zuletzt.current || naehe < 1) stelleStubenkamera(camera as PerspectiveCamera, id, size.width / size.height, naehe);
    zuletzt.current = naehe;
    if (angekommen) nah?.();
  });
  useLayoutEffect(() => {
    const laden = new AbortController();
    if (hatEinblick(id)) {
      let raum: { gruppe: Group; loese: () => void } | undefined;
      void ladeWirtsstube().then(async m => {
        if (laden.signal.aborted) return;
        const schritte = m.bauschritte(tageszeit, kalendertag, geheilt); let r = schritte.next();
        for (; !r.done; r = schritte.next()) { await naechstesBild(); if (laden.signal.aborted) { r.value.loese(); return; } }
        const e = r.value; raum = e.bau; scene.add(e.bau.gruppe); invalidate(); await naechstesBild(); if (laden.signal.aborted) return;
        await m.richteWirtsstubeEin(e, laden.signal, invalidate);
      }).catch(grund => console.warn('Wirtsstube unvollständig', grund)).then(() => { if (!laden.signal.aborted) fertig?.(); });
      return () => { laden.abort(); if (raum) { scene.remove(raum.gruppe); raum.loese(); } };
    }
    const bau = baueStubenbild(id, tageszeit, kalendertag, geheilt);
    void richteEin(bau, id, tageszeit, kalendertag, geheilt, laden.signal, invalidate)
      .then(() => { if (!laden.signal.aborted) fertig?.(); });
    scene.add(bau.gruppe);
    invalidate();
    return () => {
      laden.abort();
      scene.remove(bau.gruppe);
      bau.loese();
    };
  }, [id, scene, tageszeit, kalendertag, geheilt, invalidate, fertig]);
  return null;
}
