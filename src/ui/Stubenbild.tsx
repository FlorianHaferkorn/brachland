/** D1655. Die Leinwand gehört nur diesem Raum. Im Stadel genügt je ein
 * Bild beim Aufbau, nachgeladenen Möbelstück oder Wechsel des Formats. */
import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { baueStubenbild, richteEin, stelleStubenkamera } from '../world/stubenbild.js';

export default function Stubenbild({ id, tageszeit, kalendertag, geheilt }: {
  id: string; tageszeit: number; kalendertag: number; geheilt: boolean;
}) {
  const { scene, camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    stelleStubenkamera(camera as PerspectiveCamera, id, size.width / size.height);
    invalidate();
  }, [camera, id, size.width, size.height, invalidate]);
  useLayoutEffect(() => {
    const laden = new AbortController();
    const bau = baueStubenbild(id, tageszeit, kalendertag, geheilt);
    void richteEin(bau, id, tageszeit, kalendertag, geheilt, laden.signal, invalidate);
    scene.add(bau.gruppe);
    invalidate();
    return () => {
      laden.abort();
      scene.remove(bau.gruppe);
      bau.loese();
    };
  }, [id, scene, tageszeit, kalendertag, geheilt, invalidate]);
  return null;
}
