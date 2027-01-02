/** D1801: Der lange Schlafsaal, aus mit `?saal=0`. Entsteht vor der Tür in kurzen Schritten und bleibt verborgen, bis Karten, Modelle und Grafikprogramme bereit sind. */
import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { saalgangAn } from '../world/saalgang.js';
import { inHaeppchen } from '../world/stubenbau.js';
import { programmschritte } from './stubenstart.js';

/** So lange wartet der Raum höchstens auf Bilder und Modelle, danach auf seine Grafikprogramme. Was später kommt, erscheint nach. */
const LADEN_MS = 8000, UEBERSETZEN_MS = 6000;
const ladeSaal = () => import('../world/saal.js');

/** D1849: Auch der Blick zurück lädt seine Texturen und Netze schon im Stand.
 * Das reguläre Bild nutzt denselben Farbraum, die gleichen Schatten und Programme wie der Messweg.
 * Nur für dieses Bild die Kameragrenze aufheben, keine zusätzlichen Zeichenaufrufe beim Gehen. */
export function zeichneRundum(szene: THREE.Scene) {
  const vorher: THREE.Object3D[] = [];
  szene.traverseVisible(o => {
    if (o.frustumCulled && (o instanceof THREE.Mesh || o instanceof THREE.Sprite)) {
      vorher.push(o); o.frustumCulled = false;
    }
    if (o instanceof THREE.PointLight && o.castShadow) o.shadow.needsUpdate = true;
  });
  return () => { for (const o of vorher) o.frustumCulled = true; };
}

export default function Saalbild({ tageszeit, kalendertag, geheilt, fertig }: { tageszeit: number; kalendertag: number; geheilt: boolean; fertig?: () => void }) {
  const { scene, gl, camera, size, invalidate } = useThree();
  const zeit = Math.round(tageszeit * 96) / 96, werfer = useRef(-1);
  // Nichts bewegt sich, darum rechnet der Schatten nur neu, wenn sich die Zahl der Werfer ändert: `Stubentor` schaltet sie nach und nach zu, Modelle kommen nach.
  useFrame(() => {
    let zahl = 0; const lampen: THREE.PointLight[] = [];
    scene.traverseVisible(o => { if (o instanceof THREE.PointLight) { if (o.castShadow) lampen.push(o); } else if (o.castShadow) zahl++; });
    if (zahl !== werfer.current) { werfer.current = zahl; for (const l of lampen) l.shadow.needsUpdate = true; }
  });
  useLayoutEffect(() => {
    let lebt = true;
    void ladeSaal().then(m => { if (lebt) { m.stelleSaalkamera(camera as THREE.PerspectiveCamera, size.width / size.height, saalgangAn(location.search)); invalidate(); } });
    return () => { lebt = false; };
  }, [camera, size.width, size.height, invalidate]);
  useLayoutEffect(() => {
    const laden = new AbortController(), aus = laden.signal; let raum: { gruppe: THREE.Group; loese: () => void } | undefined, karten: THREE.Texture | undefined;
    const gang = saalgangAn(location.search);
    if (gang) scene.userData.saalLaedt = true;
    void ladeSaal().then(async m => {
      if (aus.aborted) return;
      let teil: { loese: () => void } | undefined; const e = await inHaeppchen(m.bauschritte(zeit, kalendertag, geheilt, gang), aus, b => { teil = b; }); if (!e || aus.aborted) { teil?.loese(); return; }
      raum = e.bau; karten = e.karte;
      // Lichter bleiben an, ihre Zahl steckt in den Grafikprogrammen.
      const verborgen = (ja: boolean) => { e.bau.gruppe.userData.verborgen = ja; for (const o of e.bau.gruppe.children) if (!(o instanceof THREE.Light)) o.visible = !ja; };
      const zeichne = () => { werfer.current = -1; invalidate(); };
      verborgen(true); scene.add(e.bau.gruppe);
      let gebaut = () => {}; const zusammen = new Promise<void>(ok => { gebaut = ok; });
      const geladen = m.richteSaalEin(e, aus, zeichne, gebaut).catch(grund => console.warn('Saal unvollständig', grund));
      // Beim Gehen auch die Modelle hinter der Kamera abwarten. Im festen Blick gilt weiter die Ladefrist.
      if (gang) await geladen;
      else await Promise.race([geladen, new Promise(ok => setTimeout(ok, LADEN_MS))]);
      await Promise.race([zusammen, geladen]); if (aus.aborted) return;
      verborgen(false);
      await inHaeppchen(programmschritte(gl, scene, camera), aus); if (aus.aborted) return;
      await Promise.race([gl.compileAsync(scene, camera), new Promise(ok => setTimeout(ok, UEBERSETZEN_MS))]).catch(() => {}); if (aus.aborted) return;
      zeichne(); void geladen.then(() => { if (!aus.aborted) zeichne(); });
    }).catch(grund => console.warn('Saal unvollständig', grund)).then(() => { if (!aus.aborted) { if (gang) delete scene.userData.saalLaedt; fertig?.(); } });
    return () => {
      if (gang) delete scene.userData.saalLaedt;
      laden.abort(); karten?.dispose(); if (!raum) return;
      scene.remove(raum.gruppe);
      for (const o of raum.gruppe.children) if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
      raum.loese();
    };
  }, [scene, gl, camera, zeit, kalendertag, geheilt, fertig, invalidate]);
  return null;
}
