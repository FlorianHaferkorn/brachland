/** D1801: Der lange Schlafsaal, nur mit `?saal=1`. Entsteht vor der Tür in kurzen Schritten und bleibt verborgen, bis Karten, Modelle und Grafikprogramme bereit sind. */
import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { naechstesBild } from '../world/stubenbau.js';

/** So lange wartet der Raum höchstens auf Bilder und Modelle, danach auf seine Grafikprogramme. Was später kommt, erscheint nach. */
const LADEN_MS = 8000, UEBERSETZEN_MS = 6000;
const ladeSaal = () => import('../world/saal.js');

export default function Saalbild({ tageszeit, kalendertag, geheilt, fertig }: { tageszeit: number; kalendertag: number; geheilt: boolean; fertig?: () => void }) {
  const { scene, gl, camera, size, invalidate } = useThree();
  const zeit = Math.round(tageszeit * 96) / 96;
  useLayoutEffect(() => {
    let lebt = true;
    void ladeSaal().then(m => { if (lebt) { m.stelleSaalkamera(camera as THREE.PerspectiveCamera, size.width / size.height); invalidate(); } });
    return () => { lebt = false; };
  }, [camera, size.width, size.height, invalidate]);
  useLayoutEffect(() => {
    const laden = new AbortController(), aus = laden.signal; let raum: { gruppe: THREE.Group; loese: () => void } | undefined, karten: THREE.Texture | undefined;
    void ladeSaal().then(async m => {
      if (aus.aborted) return;
      const schritte = m.bauschritte(zeit, kalendertag, geheilt); let r = schritte.next();
      for (; !r.done; r = schritte.next()) { await naechstesBild(); if (aus.aborted) { r.value.loese(); return; } }
      const e = r.value; raum = e.bau; karten = e.karte;
      // Lichter bleiben an, ihre Zahl steckt in den Grafikprogrammen.
      const verborgen = (ja: boolean) => { e.bau.gruppe.userData.verborgen = ja; for (const o of e.bau.gruppe.children) if (!(o instanceof THREE.Light)) o.visible = !ja; };
      // Nichts bewegt sich: Der Schatten wird einmal gerechnet und danach nur, wenn noch etwas hinzukommt.
      const zeichne = () => { for (const o of e.bau.gruppe.children) if (o instanceof THREE.PointLight && o.castShadow) o.shadow.needsUpdate = true; invalidate(); };
      verborgen(true); scene.add(e.bau.gruppe);
      const geladen = m.richteSaalEin(e, aus, zeichne).catch(grund => console.warn('Saal unvollständig', grund));
      await Promise.race([geladen, new Promise(ok => setTimeout(ok, LADEN_MS))]); if (aus.aborted) return;
      verborgen(false);
      await Promise.race([gl.compileAsync(scene, camera), new Promise(ok => setTimeout(ok, UEBERSETZEN_MS))]).catch(() => {}); if (aus.aborted) return;
      zeichne(); void geladen.then(() => { if (!aus.aborted) zeichne(); });
    }).catch(grund => console.warn('Saal unvollständig', grund)).then(() => { if (!aus.aborted) fertig?.(); });
    return () => {
      laden.abort(); karten?.dispose(); if (!raum) return;
      scene.remove(raum.gruppe);
      for (const o of raum.gruppe.children) if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
      raum.loese();
    };
  }, [scene, gl, camera, zeit, kalendertag, geheilt, fertig, invalidate]);
  return null;
}
