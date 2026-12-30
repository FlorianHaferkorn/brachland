/** D1655. Die Leinwand gehört nur diesem Raum. Im Stadel genügt je ein
 * Bild beim Aufbau, nachgeladenen Möbelstück oder Wechsel des Formats. */
import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { baueStubenbild, raumdateien, richteEin, stelleStubenkamera } from '../world/stubenbild.js';
import { legeBereit } from '../world/stubendatei.js';

export const ladeRaumVor = (id: string): void => legeBereit(raumdateien(id));

export default function Stubenbild({ id, tageszeit, kalendertag, geheilt, fertig }: {
  id: string; tageszeit: number; kalendertag: number; geheilt: boolean;
  /** D1729: Alle Möbel und Bilder hängen, oder sie fehlen endgültig. */
  fertig?: () => void;
}) {
  const { scene, camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    stelleStubenkamera(camera as PerspectiveCamera, id, size.width / size.height);
    invalidate();
  }, [camera, id, size.width, size.height, invalidate]);
  useLayoutEffect(() => {
    const laden = new AbortController();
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
