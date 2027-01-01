/** D1745, D1762. Einrichtung der einfachen Stuben und Zufluchten, wie `Stubenbild.tsx` erst mit dem offenen Fenster geladen und danach freigegeben. */
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ANSICHT, type InnenArt } from '../world/stube.js';
import { einrichtungsschritte, ladeEinrichtung, TOR } from '../world/stubeneinrichtung.js';
import { naechstesBild, type Stubenbau } from '../world/stubenbau.js';
import { ladeTalaufnahme, stubenlicht, talbild } from '../world/stubental.js';

/** Himmelslicht: Die Fensterfläche strahlt in den ganzen Halbraum, am stärksten geradeaus. cd je Einheit von `helligkeit`, Setzung. */
const HIMMEL = 7;
/** So lange wartet der Raum höchstens auf seine Bilder und Modelle; was später kommt, erscheint nach. */
const LADEN_MS = 8000;
/** So lange wartet er danach höchstens auf seine Grafikprogramme. */
const UEBERSETZEN_MS = 6000;

/** Das Tal steht als Tafel 12 × 6 m bei z = −8 wie im Stubenbild. Der Blick durch die Fenstermitte trifft sie hier: Bergspitze und Baumgruppe zusammen. */
const TAFEL = { z: -8, breit: 12, hoch: 6, u: .59, v: .6 };

/** Legt jede Ecke einer Öffnung auf den Punkt der Tafel, den das Auge dahinter sieht. So stimmt die Größe der Ferne, ohne dass Licht durch die Fugen der Wand fällt. */
function blickInsTal(g: THREE.BufferGeometry, lage: THREE.Matrix4, auge: THREE.Vector3, mitte: THREE.Vector3) {
  const p = g.attributes.position!, uv = g.attributes.uv!, v = new THREE.Vector3(), auf = (q: THREE.Vector3) => q.sub(auge).multiplyScalar((TAFEL.z - auge.z) / q.z).add(auge), m = auf(mitte.clone());
  for (let i = 0; i < p.count; i++) { auf(v.fromBufferAttribute(p, i).applyMatrix4(lage)); uv.setXY(i, TAFEL.u + (v.x - m.x) / TAFEL.breit, TAFEL.v + (v.y - m.y) / TAFEL.hoch); }
}

/** Blaue Stunde: Der graue Tageshimmel der Aufnahme wird oben violett und über dem Grat rötlich, das Land dunkel. Größte Wirkung kurz nach Sonnenuntergang und vor Sonnenaufgang. */
const blaueStunde = (nacht: number) => Math.exp(-(((nacht - .46) / .13) ** 2));
const TAL = [[0, '#5d5b86'], [.26, '#8b7396'], [.4, '#d99c8c'], [.5, '#a0808c'], [.6, '#3c3f4c'], [1, '#2b2d33']] as const;
function daemmere(karte: THREE.CanvasTexture, nacht: number) {
  const d = blaueStunde(nacht); if (d < .02) return;
  const { width: w, height: h } = karte.image as HTMLCanvasElement, ctx = (karte.image as HTMLCanvasElement).getContext('2d')!, g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [o, f] of TAL) g.addColorStop(o, f);
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = d; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore(); karte.needsUpdate = true;
}

export default function Stubenmoebel({ id, art, fenster, auge, tageszeit, kalendertag, geheilt, spindOffen, fertig }: {
  id: string; art: InnenArt; fenster: { mitte: [number, number, number]; breite: number; hoehe: number }; auge: [number, number, number];
  tageszeit: number; kalendertag: number; geheilt: boolean; spindOffen?: boolean; fertig?: () => void;
}) {
  const { scene, gl, camera, invalidate } = useThree();
  // Blick und Licht aus derselben Rechnung wie im Stubenbild (D1620, D1655): Was im Fenster steht, leuchtet auch herein.
  const zeit = Math.round(tageszeit * 96) / 96;
  const aussen = useMemo(() => {
    const l = stubenlicht(zeit, kalendertag, geheilt), helligkeit = 4.5 * l.licht * (1 - .7 * l.nacht);
    return { nacht: l.nacht, helligkeit, farbe: l.farbe.clone().lerp(new THREE.Color(0xc3d7ee), .45), karte: talbild(l, false) };
  }, [zeit, kalendertag, geheilt]);
  const ausblick = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), []);
  useLayoutEffect(() => {
    const laden = new AbortController();
    // Das Auge ist in der Dämmerung an den dunklen Raum gewöhnt, der Himmel wirkt heller als am Tag gemessen.
    ausblick.map = aussen.karte; ausblick.color.setScalar(1 + .7 * blaueStunde(aussen.nacht)); ausblick.needsUpdate = true;
    void ladeTalaufnahme(aussen.karte, aussen.nacht, laden.signal).then(() => { if (!laden.signal.aborted) { daemmere(aussen.karte, aussen.nacht); invalidate(); } });
    invalidate();
    return () => { laden.abort(); aussen.karte.dispose(); };
  }, [aussen, ausblick, invalidate]);
  useLayoutEffect(() => {
    const laden = new AbortController(), blick = new THREE.Vector3(...auge), mitte = new THREE.Vector3(...fenster.mitte); let bau: Stubenbau | undefined;
    void (async () => {
    const schritte = einrichtungsschritte(art, id, fenster, spindOffen); let r = schritte.next();
    for (; !r.done; r = schritte.next()) { bau = r.value; await naechstesBild(); if (laden.signal.aborted) return; }
    const e = r.value; bau = e.bau; scene.add(e.bau.gruppe);
    // Erst mit allen Karten übersetzen und dann zeigen, sonst entstünde jedes Grafikprogramm zweimal. Lichter bleiben an, ihre Zahl steckt in den Programmen.
    const verborgen = (ja: boolean) => { e.bau.gruppe.userData.verborgen = ja; for (const o of e.bau.gruppe.children) if (!(o instanceof THREE.Light)) o.visible = !ja; };
    const geladen = ladeEinrichtung(e, laden.signal);
    // Die Scheibe steht schief wie ihr Rahmen; ihr Rand reicht 15 mm in die Wand.
    const scheibe = new THREE.Mesh(new THREE.PlaneGeometry(fenster.breite + .03, fenster.hoehe + .03).translate(mitte.x, mitte.y, mitte.z - .02).applyMatrix4(e.fensterstand), ausblick);
    e.bau.gruppe.add(scheibe);
    // Durch ein offenes Tor steht derselbe Himmel wie im Fenster (D1762).
    for (const o of e.bau.gruppe.children) if (o instanceof THREE.Mesh && o.userData.draussen) { (o.material as THREE.Material).dispose(); o.material = ausblick; }
    for (const o of e.bau.gruppe.children) if (o instanceof THREE.Mesh && o.material === ausblick) { o.updateMatrix(); blickInsTal(o.geometry, o.matrix, blick, mitte); }
    verborgen(true);
    void Promise.race([geladen.catch(grund => console.warn('Stube unvollständig', grund)), new Promise(ok => setTimeout(ok, LADEN_MS))]).then(async () => {
      if (laden.signal.aborted) return;
      verborgen(true);
      await Promise.race([gl.compileAsync(scene, camera), new Promise(ok => setTimeout(ok, UEBERSETZEN_MS))]).catch(() => {});
      if (laden.signal.aborted) return;
      verborgen(false); invalidate(); fertig?.();
      // Was die Frist verpasst hat, erscheint nach und braucht dann ein eigenes Bild.
      void geladen.catch(() => {}).then(() => { if (!laden.signal.aborted) invalidate(); });
    });
    })().catch(grund => { console.warn('Stube unvollständig', grund); if (!laden.signal.aborted) fertig?.(); });
    return () => {
      laden.abort(); if (!bau) return; scene.remove(bau.gruppe);
      for (const o of bau.gruppe.children) if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
      bau.loese();
    };
  }, [scene, gl, camera, id, art, fenster, auge, ausblick, spindOffen, fertig, invalidate]);
  // Je m² Öffnung gleich viel Licht, aus der Scheibe und aus einem offenen Tor.
  useLayoutEffect(() => {
    const [x, y, z] = fenster.mitte, lichter: THREE.SpotLight[] = [], lampe = (cd: number) => { const l = new THREE.SpotLight(aussen.farbe, cd, 0, 1.5, 1, 2); lichter.push(l); return l; };
    const anteil = ANSICHT[id]?.tageslicht ?? 1, l = lampe(HIMMEL * aussen.helligkeit * anteil); l.position.set(x, y, z + .1); l.target.position.set(x, y - .25, z + 1);
    // Der tiefe Himmel über dem Hang wirft das Fensterkreuz auf den Boden.
    const schraeg = new THREE.SpotLight(aussen.farbe, 6 * aussen.helligkeit * anteil, 14, .55, .8, 2); schraeg.position.set(x, y + .8, z - 3); schraeg.target.position.set(x * .5, 0, 0);
    schraeg.castShadow = true; schraeg.shadow.mapSize.set(1024, 1024); lichter.push(schraeg);
    const tor = TOR[id];
    if (tor) { const [von, bis, hoch] = tor, t = lampe(HIMMEL * aussen.helligkeit * (bis - von) * hoch / (fenster.breite * fenster.hoehe)); t.position.set((von + bis) / 2, hoch / 2, z - .05 + .2); t.target.position.set((von + bis) / 2 + .3, hoch / 2 - .5, z + 1); }
    for (const l of lichter) scene.add(l, l.target);
    invalidate();
    return () => { for (const l of lichter) { scene.remove(l, l.target); l.dispose(); } };
  }, [scene, id, fenster, aussen, invalidate]);
  return null;
}
