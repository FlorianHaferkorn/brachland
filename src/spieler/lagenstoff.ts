/**
 * D760: Mehrere gekachelte Stoffe in einem Zeichenaufruf. `tools/heldfein.mjs` legt die Bilder als senkrechten Stapel
 * quadratischer Lagen ins Modell, das Eckfeld `_lage` nennt die Lage. Daraus wird je Kanal eine Bildreihe
 * (`DataArrayTexture`): Jede Lage kachelt und verkleinert für sich, ohne Farbe aus der Nachbarlage.
 * Der Bruchteil von `_lage` rückt die Tiefe entlang des Blicks nach hinten (0,3 = 6 cm, D920): Die Hose liegt so auch dann hinter
 * der Schürze, wenn sich das Knie beim Beugen durch das Tuch schiebt. Das Bild der Ecke bleibt, nur die Verdeckung ändert sich.
 */
import * as THREE from 'three';
import { FIGUR } from '../figur/werte.js';

// D1845 · Die sechs Plätze für den Saumnachlauf bleiben frei.
const hubwerte=new WeakMap<THREE.Material,THREE.Vector2>();
export function schosshub(mat:THREE.Material):THREE.Vector2 {
  let wert=hubwerte.get(mat);
  if(!wert) { wert=new THREE.Vector2(); hubwerte.set(mat,wert); }
  return wert;
}

const sprintwerte=new WeakMap<THREE.Material,THREE.Vector2>();
export function sprinthub(mat:THREE.Material):THREE.Vector2 {
  let wert=sprintwerte.get(mat);
  if(!wert) { wert=new THREE.Vector2(); sprintwerte.set(mat,wert); }
  return wert;
}

// Eine gemeinsame Ortsfunktion für Licht, Schatten und die nachfolgende Stoffbindung.
function hebeSchoss(sh:THREE.WebGLProgramParametersWithUniforms,mat:THREE.Material,sprint:boolean) {
  sh.uniforms.uSchoss={ value:schosshub(mat) };
  if(sprint) sh.uniforms.uSprint={ value:sprinthub(mat) };
  sh.vertexShader=sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 _schoss;
    uniform vec2 uSchoss;
    ${sprint?'attribute vec4 _sprint_l, _sprint_r; uniform vec2 uSprint;':''}
    vec3 mitSchoss(vec3 ort) {
      ort.yz+=(_schoss.xy*uSchoss.x+_schoss.zw*uSchoss.y)/4096.0;
      ${sprint?'ort+=(_sprint_l.xyz*uSprint.x+_sprint_r.xyz*uSprint.y)/vec3(512.0,512.0,320.0);':''}
      return ort;
    }`).replace('#include <begin_vertex>', `#include <begin_vertex>
    transformed=mitSchoss(transformed);`);
}

const reihen = new WeakMap<object, THREE.DataArrayTexture>();

/** Senkrechter Bildstapel → Bildreihe. `null`, solange kein Bild vorliegt (Tests ohne Browser). */
function bildreihe(t: THREE.Texture | null): THREE.DataArrayTexture | null {
  const bild = t?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!t || !bild?.width || typeof document === 'undefined') return null;
  const alt = reihen.get(bild);
  if (alt) return alt;
  const b = bild.width, lagen = bild.height / b;
  if (!Number.isInteger(lagen)) throw new Error(`Lagenstoff: ${b} × ${bild.height} ist kein Stapel quadratischer Lagen`);
  const flaeche = document.createElement('canvas');
  flaeche.width = b; flaeche.height = bild.height;
  const stift = flaeche.getContext('2d', { willReadFrequently: true })!;
  stift.drawImage(bild, 0, 0);
  const reihe = new THREE.DataArrayTexture(new Uint8Array(stift.getImageData(0, 0, b, bild.height).data.buffer), b, b, lagen);
  reihe.format = THREE.RGBAFormat; reihe.type = THREE.UnsignedByteType; reihe.colorSpace = t.colorSpace;
  reihe.wrapS = reihe.wrapT = THREE.RepeatWrapping;
  reihe.minFilter = THREE.LinearMipmapLinearFilter; reihe.magFilter = THREE.LinearFilter;
  reihe.generateMipmaps = true; reihe.anisotropy = 4; reihe.needsUpdate = true;
  reihen.set(bild, reihe);
  return reihe;
}

/** Bildreihen der Lagenstoffe unter `o` vorab anlegen, je Bild eine: In einem Zug kostete das bis zu 17 ms (D930). `lagenShader` findet sie danach fertig vor. */
export async function bereiteLagen(o: THREE.Object3D, warte: () => Promise<boolean>): Promise<boolean> {
  const bilder = new Set<THREE.Texture>();
  o.traverse(k => { if (k instanceof THREE.Mesh) for (const m of [k.material].flat() as THREE.MeshStandardMaterial[]) if (m.name === 'Brachland Lagenstoff') for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) bilder.add(t); });
  for (const t of bilder) { if (!await warte()) return false; bildreihe(t); }
  return true;
}

const vonMaterial = new WeakMap<THREE.Material, THREE.DataArrayTexture[]>();
/** Bildreihen eines umgestellten Materials: Sie hängen nur am Schattierer, wer vorlädt oder freigibt, findet sie hier (D929). */
export const lagenbilder = (mat: THREE.Material): readonly THREE.DataArrayTexture[] => vonMaterial.get(mat) ?? [];

/**
 * D1342: Lichtwerte dunkler Stoffe. `boden` = kleinster Rückwurf eines Stoffs: Echter schwarzer Stoff strahlt 3 bis 4 % zurück, einzelne Lagen lagen bei 1,6 %. Eingestellt an der Studie der Brachgängerin: Kapuze zu Stirn dort 0,14 bis 0,25, vorher im Spiel 0,07. Die Fasern behalten ihren Unterschied, gerechnet wird mit dem Mittel der Lage.
 * `himmel` = so viel mehr Umgebungslicht nehmen dunkle Stoffe auf. Das ist eine benannte Abweichung von der Wirklichkeit (D398): Die Tonwertkurve drückt alles unter 2 % ins Schwarze, das Auge täte das nicht. Heller Stoff bleibt unberührt.
 */
export const STOFFLICHT = { boden: .026, himmel: .55, dunkel: .035, hell: .13 } as const;
/** Lagen des Oberteils je Modell: Nur sie nehmen die gewählte Kleiderfarbe an. Reihenfolge der Lagen siehe `tools/heldfein.mjs`. */
export const OBERTEIL: Readonly<Record<string, readonly number[]>> = { 'w-waldlaeufer': [0], 'm-waldlaeufer': [0], 'w-magd': [0, 1], 'w-alte': [0, 1], 'm-bursche': [0], 'm-wirt': [0], 'm-foerster': [3], 'w-schmiedin': [0] };
interface Stoffwerte { uKleidton: { value: THREE.Vector4 }; uOberteil: { value: number }; uStofflicht: { value: THREE.Vector4 } }
const stoffwerte = (mat: THREE.Material): Stoffwerte => (mat.userData.stoffwerte ??= { uKleidton: { value: new THREE.Vector4(1, 1, 1, 0) }, uOberteil: { value: 0 }, uStofflicht: { value: new THREE.Vector4(STOFFLICHT.boden, STOFFLICHT.himmel, STOFFLICHT.dunkel, STOFFLICHT.hell) } }) as Stoffwerte;
/** Gewählte Kleiderfarbe auf die Lagen des Oberteils legen, ohne Angabe bleibt der Stoff der Vorlage. */
export function faerbeOberteil(mat: THREE.Material, modell: string, farbe: string | undefined): void {
  const w = stoffwerte(mat), f = new THREE.Color(farbe ?? '#ffffff');
  w.uKleidton.value.set(f.r, f.g, f.b, farbe ? .7 : 0); w.uOberteil.value = (OBERTEIL[modell] ?? []).reduce((s, l) => s + 2 ** l, 0);
}

/** Material eines Netzes mit `_lage` auf Bildreihen umstellen. Wiederholte Aufrufe ändern nichts. */
export function lagenShader(mat: THREE.MeshStandardMaterial, schoss=false, sprint=false): void {
  if (mat.userData.lagenstoff) return;
  const farbe = bildreihe(mat.map), normale = bildreihe(mat.normalMap), rau = bildreihe(mat.roughnessMap);
  if (!farbe || !normale || !rau) return;
  mat.userData.lagenstoff = true;
  vonMaterial.set(mat, [farbe, normale, rau]);
  // Der Lader dreht ohne Tangentenfeld die grüne Richtung der Normalenkarte über das Vorzeichen um.
  // D1575: Nur die Försterprobe trägt auf UV1 eine zweite, ungekachelte
  // Karte. Rot liest three.js als Verdeckung, GB sind die Neigungen
  // entlang der Stoffkarte vor der Umkehr der grünen Achse durch glTF.
  const falten = mat.userData.stofffall === true && !!mat.aoMap;
  // D1575: Der Abgleich aus dem Fotolauf gehört hinter die Anhebung
  // dunkler Stoffe. Sonst hebt der Mindestwert die Abdunklung wieder auf.
  const filz = falten && Array.isArray(mat.userData.filzabgleich)
    ? new THREE.Vector3().fromArray(mat.userData.filzabgleich) : null;
  // D1823, D1825: Abrieb der Jacke auf UV1. Rot ist bei Feinfall lineare Stichdeckung über 128, früher Wurzelmaß bis 4, GB sind die Neigungen der Falten wie bei `falten`.
  const abrieb = mat.userData.abrieb === true && !!mat.aoMap;
  // D1841 · Die frühere Abriebkarte mit neun Lagen bleibt ladbar.
  const gewebe = abrieb && farbe.image.depth === 13;
  // Freie Bildbindung ohne Emission, enthält ausschließlich lineare Daten.
  const feinfall = gewebe && mat.emissiveMap?.name==='Feinfall';
  if (feinfall && mat.emissiveMap) {
    // D1845 · Fransen werden deckend gezeichnet und hart beschnitten. Jede Teildeckung ließ am Saum den hellen
    // Hintergrund durchscheinen (Einfärbeversuch .cache/bilder/D1845/saumprobe, 02.01.2027).
    mat.emissiveMap.colorSpace = THREE.NoColorSpace;
    mat.emissiveMap.anisotropy = 4;
  }
  const gruen = Math.sign(mat.normalScale.y) || 1;
  if (gewebe && mat.aoMap) mat.aoMap.anisotropy = 4;
  if (abrieb) mat.aoMapIntensity = 0; // D1839: Eigene Kanäle. Alpha trägt bei Feinfall den Kantenabrieb.
  mat.map = mat.normalMap = mat.roughnessMap = mat.metalnessMap = null;
  mat.onBeforeCompile = sh => {
    if (feinfall) {
      const {ton,sonnenanteil}=FIGUR.stoffschatten;
      sh.uniforms.uStoffschatten={value:new THREE.Vector4(...ton,sonnenanteil)};
    }
    if (filz) sh.uniforms.uFilzabgleich = { value: filz };
    Object.assign(sh.uniforms, stoffwerte(mat), { lagenFarbe: { value: farbe }, lagenNormale: { value: normale }, lagenRau: { value: rau } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _lage;\nvarying vec2 vStoffUv;\nvarying float vLage;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStoffUv = uv; vLage = _lage;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        float zurueck = .2 * (_lage - floor(_lage + .5));
        if (zurueck > .001) { vec4 hinten = projectionMatrix * vec4(mvPosition.xyz * (1. + zurueck / length(mvPosition.xyz)), 1.); gl_Position.z = hinten.z / hinten.w * gl_Position.w; }`);
    if (feinfall && schoss) hebeSchoss(sh,mat,sprint);
    if (gewebe) sh.vertexShader = sh.vertexShader
      .replace('attribute float _lage;', 'attribute float _lage; attribute vec4 _gewebe; attribute vec4 _falte; varying vec4 vGewebe; varying vec4 vBruch;')
      .replace('vLage = _lage;', 'vLage = _lage; vGewebe = _gewebe; vBruch = _falte;');
    if (feinfall) sh.vertexShader = sh.vertexShader
      .replace('attribute vec4 _falte;', 'attribute vec4 _falte; attribute vec4 _profil; varying vec4 vProfil; centroid varying vec4 vSaumfaden;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvSaumfaden=vec4(vColor.rgb,uv.y);')
      .replace('vBruch = _falte;', 'vBruch = _falte; vProfil = _profil / vec4(8192.,127.,100.,100.);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2DArray lagenFarbe, lagenNormale, lagenRau;${filz ? ' uniform vec3 uFilzabgleich;' : ''}
        uniform vec4 uKleidton, uStofflicht; uniform float uOberteil;
        float stoffhell = 1.;${abrieb ? ' float abgewetzt = 1.;' : ''}
        const vec3 STOFFLUM = vec3(.2126, .7152, .0722);
        varying vec2 vStoffUv;
        varying float vLage;${gewebe ? ' varying vec4 vGewebe; varying vec4 vBruch;' : ''}${feinfall ? ' varying vec4 vProfil; centroid varying vec4 vSaumfaden; uniform vec4 uStoffschatten;' : ''}`)
      .replace('#include <map_fragment>', `vec3 stoffort = vec3(vStoffUv, floor(vLage + .5));
        ${gewebe ? `
        stoffort.z = floor(vGewebe.x + .5);
        ${feinfall ? `
        bool hemd = stoffort.z==3. && vStoffUv.y>5. && vBruch.w>.5;
        bool matt = stoffort.z==0. || stoffort.z==9. || hemd;
        bool horn = stoffort.z==8. && vLage<6.;
        // 21 × 20 Köperrapporte mit je vier Fäden auf 50 mm.
        if(stoffort.z==0.) stoffort.xy *= 150.0/50.0;
        bool strick = stoffort.z==1.0 || stoffort.z==2.0;
        if(strick) stoffort.xy *= 100.0/120.0;
        if(stoffort.z==9.) stoffort.xy *= 150./146.;
        ` : 'if (stoffort.z == 9.) stoffort.xy *= .15 / .271;'}
        // D1403. 24 × 32 Maschen, gröbere Leinwand ca. 130,
        // feine Bindung ca. 270 Fäden je Rapport. Bei schrägem
        // Blick gilt die schlechter aufgelöste Achse.
        float zahl = stoffort.z == 1. || stoffort.z == 2. ? 32. :
          (stoffort.z == 3. || stoffort.z == 9. ? 270. : 130.);
        float ortbreite = max(length(dFdx(stoffort.xy)), length(dFdy(stoffort.xy)));
        float fein = 1. - smoothstep(.22, .5, zahl * ortbreite);
        vec3 probe = texture(lagenFarbe, stoffort).rgb;
        // Die gröberen Anteile im Scan bleiben bis zur jeweiligen Mipstufe.
        vec3 grob = textureLod(lagenFarbe, stoffort, max(2., log2(max(1., float(textureSize(lagenFarbe, 0).x) * ortbreite)))).rgb;
        // Den groben Faden bis zur Mipgrenze halten. Nur der
        // hochfrequente Anteil verschwindet mit der Stichweite.
        vec3 bindung = mix(grob,probe,fein);
        vec3 grund = textureLod(lagenFarbe,stoffort,16.).rgb;
        // Ruhiger Köper am Oberschenkel, offene Fasern am Knie.
        // Der Übergang beginnt im Stand bei Zeile 1400 der Lichtprobe.
        float kontrast = stoffort.z == 4. ? mix(.88,1.34,smoothstep(.64,.74,vBruch.y)) :
          (stoffort.z == 0. ? 1.50 : (stoffort.z == 3. ? .7 : (stoffort.z == 10. ? .91 : 1.32)));
        ${feinfall ? `
        // licht11: Unterhalb der Stichweite bleiben noch Faserbündel
        // bis 4 mm auflösbar. Die Mipkette filtert die feine Bindung
        // anisotrop, der restliche Kontrast läuft mit dem Fußabdruck aus.
        bool stoff = stoffort.z==0. || stoffort.z==3. || stoffort.z==4. || stoffort.z==9. || stoffort.z==5. || stoffort.z==11.;
        float mm = stoffort.z==9. ? 146. : (stoffort.z==0. ? 50. : (stoffort.z==4. ? 270. : (stoffort.z==3. || stoffort.z==11. ? 100. : (stoffort.z==5. ? 400. : 150.))));
        float buendel = 1.-smoothstep(1.2,4.,mm*ortbreite);
        // Spielkamera von heldbild: 2,2 m auf 1400 Pixel bei
        // 3,57 m Abstand. Bei 3 m entspricht ein Pixel 1,32 mm.
        // Maß im Bildraum, damit die Teleaufnahme weiter auflöst.
        float bildpunkt = 1000.*min(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
        float nah = 1.-smoothstep(.95,1.32,bildpunkt);
        float knie = stoffort.z==4. ? 1.-smoothstep(.018,.077,abs(vBruch.y-.75)) : 0.;
        if(stoff) {
          fein = max(fein,buendel);
          // Fäden gehen in ihr Mittel über. In den Mipstufen
          // aufgelöste Bündel bleiben bis 4 mm erhalten.
          bindung = mix(grund,matt ? mix(grob,probe,nah) : probe,fein);
          // Am Rücken den groben Anteil des Köpers dämpfen.
          if(stoffort.z==0. && vStoffUv.x<4.67)
            bindung += .45*vBruch.z*buendel*(probe-grob);
          if(matt) fein *= nah;
          // Die Normalen tragen einen Teil der gemessenen Streuung.
          // Köper: Die diagonalen Fadenbündel sind schon in den
          // mittleren Mipstufen stark. Keine zweite Anhebung am Knie.
          if(stoffort.z==4.) kontrast=.88*(1.-knie/3.);
          if(matt) kontrast = stoffort.z==0. ?
            1.16*.72*(vStoffUv.x>4.67 ? 1.27*.95 : mix(1.20,.99*.95,vBruch.z)) :
            (hemd ? 2.45*.71 : .86*1.25*1.24);
          else if(stoffort.z==5.) kontrast *= 1.33*1.32*sqrt(vProfil.w);
          else kontrast *= sqrt(vProfil.w);
        }
        // Rippe und Perlmuster aus dem vorhandenen Maschenrapport.
        // Der Wechsel von rechts und links verschiebt die tiefen Schenkel
        // jeder zweiten Masche. Die Mipstufe mittelt den losen Flor.
        vec2 masche=stoffort.xy*vec2(24.0,32.0);
        float strickNah=1.0-smoothstep(0.24,0.5,32.0*ortbreite);
        float perle=stoffort.z==1.0 ? cos(3.141593*masche.x)*cos(3.141593*masche.y)
                                     : cos(3.141593*masche.x);
        if(strick) {
          bindung=mix(grund,grob,strickNah)*(1.0+0.22*perle*strickNah);
          kontrast=1.0;
        }
        // 20-nah, 12 mm vom Ansatz bis zur längsten freien Kette.
        // Das Kettprofil des Leinens steuert Länge und Dichte stetig.
        // Wie bei den Halmen in grasteppich am gedeckten Ort ablesen.
        // Bei schmalen Saumdreiecken kann die Pixelmitte daneben liegen.
        float saum=(vSaumfaden.w-20.0)/0.12;
        float wurzel=stoffort.x+0.028*saum;
        float kette=textureLod(lagenFarbe,vec3(wurzel,0.5,3.0),3.0).r;
        float bueschel=smoothstep(0.554,0.578,kette);
        float fadenende=(4.0+8.0*bueschel*bueschel)/12.0;
        float weich=max(0.12,0.5*fwidth(saum));
        float deckung=(1.0-smoothstep(fadenende-weich,fadenende+weich,saum))
          *mix(1.0,bueschel,smoothstep(0.0,0.38,saum));
        bool franse = stoffort.z==3.0 && saum> -0.01 && saum<1.01;
        ` : ''}
        ${feinfall ? `
        if(stoffort.z==9.0 && vStoffUv.x<34.0) kontrast*=0.48;
        if(stoffort.z==10.0) kontrast*=1.35;
        vec3 zeichnung = kontrast*(bindung-grund);
        if(matt) zeichnung *= inversesqrt(vec3(1.)+4.*zeichnung*zeichnung);
        // Verhindert schwarze Einstiche im dichten Köper.
        if (stoffort.z==4.) zeichnung *= inversesqrt(vec3(1.)+6.*zeichnung*zeichnung);
        diffuseColor.rgb *= max(vec3(.015),grund+zeichnung);` : `
        diffuseColor.rgb *= max(vec3(.015),grund+kontrast*(bindung-grund));`}
        // Vorder- und Rückenbahn treffen sich an der Seitennaht.
        ${feinfall ? `
        vec4 vorn = texture2D(emissiveMap,vBruch.xy);
        vec4 rueck = texture2D(emissiveMap,vec2(1.-vBruch.x,vBruch.y));
        ` : `
        vec3 vorn = texture(lagenNormale, vec3(vBruch.xy, 6.)).rgb;
        vec3 rueck = texture(lagenNormale, vec3(1.-vBruch.x,vBruch.y,6.)).rgb;`}
        rueck.r = 1.-rueck.r;
        vec3 bruch = (mix(vorn.rgb,rueck.rgb,vBruch.z) - 128./255.) * 2. * vBruch.w;
        ${feinfall ? `
        vec2 ortProfil = vec2(vProfil.x,vBruch.y);
        vec4 rechts = texture2D(emissiveMap,ortProfil);
        vec3 seite = (rechts.rgb-128./255.)*2.;
        vec4 links = texture2D(emissiveMap,vec2(1.-ortProfil.x,ortProfil.y));
        vec3 andere = (links.rgb-128./255.)*2.;
        andere.x = -andere.x;
        seite = mix(seite,andere,step(vProfil.y,0.));
        bruch.b = mix(bruch.b,seite.b,abs(vProfil.y));
        bruch.xy *= vProfil.z;
        seite.xy *= vProfil.z;
        bruch.b = clamp(bruch.b*vProfil.z,-1.,1.);
        // Nur auf den höchsten gebrochenen Kämmen liegen trockene
        // Fäden frei. Am Knie lagert sich in diesen Fasern Staub ab.
        float faser = smoothstep(-.05,.10,probe.r-grund.r);
        // Fadenkronen aus der gemessenen Bindung folgen den Kämmen
        // der Höhenlösung. Der Ellenbogen liegt bei v=385 mm.
        vec2 bahn = vStoffUv*150.;
        float bogen = stoffort.z==0. && bahn.x>700. ?
          1.-smoothstep(20.,59.,length(vec2(mod(bahn.x,1000.)-99.,bahn.y-385.))) : 0.;
        float verschleiss = mix(.10,.20,mix(.5,faser,nah));
        // Scheuerstellen von 14-nah auf den Kartenbahnen in mm.
        // Brust und Schulterblatt liegen jeweils seitlich des Gurts.
        vec2 feld = vec2(abs(bahn.x),bahn.y);
        float brust = length((feld-vec2(114.,1330.))/vec2(41.,34.));
        float blatt = length((feld-vec2(451.,1301.))/vec2(48.,39.));
        float kontakt = max(bogen,1.-smoothstep(.22,1.,min(brust,blatt+.55)));
        float abrieb = max(bogen,smoothstep(.09,.64,bruch.b));
        if(stoffort.z==0.) {
          diffuseColor.rgb *= 1.+kontakt*(.08+1.25*verschleiss)*smoothstep(-.4,.15,bruch.b);
        }
        if(stoffort.z==9.) diffuseColor.rgb *= vec3(1.34,1.34,1.42)*vec3(.78,.78,.73);
        if(hemd) diffuseColor.rgb *= vec3(1.33,1.46,1.65)*vec3(.72,.69,.69)*vec3(1.0,1.06,0.90);
        if(stoffort.z==10.0) diffuseColor.rgb*=0.79;
        // Filz im Kapuzenbeutel auf den Ton des Schulterblatts bringen.
        if(stoffort.z==9.0 && bahn.x<4900.0) diffuseColor.rgb*=1.17;
        // 17-nah. Der untere Zipfel liegt im Schnitt bei (4500,190).
        if(stoffort.z==9.) diffuseColor.rgb *= 1.+.17*(1.-smoothstep(0.,1.,
          length((bahn-vec2(4500.,190.))/vec2(74.,53.))));
        // Lineare Spielmessung bis licht17. Die Seitenbahn vermittelt
        // zwischen Brust und Rücken, der Ärmel ist ein eigener Schnitt.
        if(stoffort.z==0.) diffuseColor.rgb *= bahn.x>700. ?
          vec3(1.26,1.36,1.46)*vec3(.81,.77,.74) : mix(vec3(1.13,1.17,1.19),vec3(1.38,1.46,1.63)*vec3(.83,.79,.77),vBruch.z);
        if(stoffort.z==0.) {
          // Bildrechts liegt bei negativem u. Der zusätzliche Abrieb
          // trägt im Mittel rund ein Prozent am Arm, weniger am Rumpf.
          vec3 vorne = mix(vec3(1.12,1.11,1.14),vec3(1.,1.03,1.07),smoothstep(-35.,35.,bahn.x));
          diffuseColor.rgb *= bahn.x>700. ? vec3(1.18,1.23,1.28)/1.01 :
            mix(vorne,vec3(1.17,1.23,1.26),vBruch.z)/1.004;
        }
        if(horn) {
          float rand = smoothstep(.016,.026,length(vStoffUv));
          diffuseColor.rgb *= vec3(.79,1.01,1.13)*(1.-.56*rand);
        }
        // Übermalung hinten bei (820,517) und (847,524), auf
        // Außenlage und Umschlag des Tuchs zurückprojiziert.
        float rissrand = min(length((bahn-vec2(6083.,1326.))/vec2(5.,4.)),
                              length((bahn-vec2(6108.,1328.))/vec2(3.2,2.4)));
        bool loch = stoffort.z==9. && rissrand<1.;
        if(stoffort.z==9.) abrieb=max(abrieb,1.-smoothstep(1.,1.62,rissrand));
        float grat = smoothstep(.40,.91,bruch.b)*(.25+.75*faser)*buendel;
        bruch.b = matt ? min(bruch.b,0.)*(stoffort.z==0. ? .19 : .09)+verschleiss*abrieb : min(bruch.b,0.)*.15+.12*grat;
        diffuseColor.rgb *= 1.+knie*grat*.50;
        if(stoffort.z==0. && abs(bahn.x)<600.) bruch.b *= 1.-.45*vBruch.z;
        diffuseColor.rgb *= 1.+bruch.b;` : `
        float kamm = stoffort.z == 0. || stoffort.z == 9. ? 1.45 : 1.;
        diffuseColor.rgb *= max(.42,1.+kamm*bruch.b);`}
        float fett = vGewebe.y / 255.;
        if (stoffort.z == 0. && vStoffUv.x*.15 > .7) fett *= .15;
        diffuseColor.rgb *= 1. - .32 * fett;
        vec2 schlammort = vGewebe.zw / 512.;
        float staub = texture(lagenRau, vec3(schlammort,6.)).r;
        float kruste = texture(lagenRau, vec3(1.-schlammort.x,schlammort.y,6.)).b;
        float lehm = mix(staub,kruste,vBruch.z)
          * step(.5, vGewebe.w) * .78;
        ${feinfall ? `
        // Die Mipkette mittelt die lineare Deckung von Zwirn
        // und Kante über den Pixel, getrennt vom Fadenrelief.
        vec4 naht = texture2D(aoMap,vAoMapUv);
        float deck = max(0.,(255.*naht.r-128.)/127.);
        float randfaser = (1.-naht.a)*1.0625;
        ` : `
        float breite = max(length(dFdx(vAoMapUv)), length(dFdy(vAoMapUv))) * 1024.;
        float schritt = stoffort.z == 9. && vStoffUv.x > 34. && vStoffUv.x < 35. ? 9.9 : 3.46;
        vec4 naht = mix(texture2D(aoMap, vAoMapUv),
          textureLod(aoMap, vAoMapUv, log2(max(schritt, breite))),
          smoothstep(.25, .5, breite / schritt));`}
        ` : ''}
        ${feinfall ? `
        float knitter=0.0;
        if(stoffort.z==0. || stoffort.z==9.) {
          // Faserbündel unterbrechen den Bruch auch dort, wo
          // die einzelne Masche schon im Pixelmittel verschwindet.
          float griff = mix(.5,faser,buendel);
          if(stoffort.z==0.) {
            // 20-nah. Die gerichteten Grate sind in der Mitte
            // ebenso messbar. Die Steppstiche behalten ihren eigenen Ton.
            float hubAbrieb=1.25*(0.39+0.65*griff)*randfaser*(1.0-min(1.0,deck*4.0));
            knitter=hubAbrieb;
            diffuseColor.rgb *= 1.+vec3(1.,.75,.43)*hubAbrieb;
          } else {
            float tuch = bahn.x>5400. ? 1.+.75*(1.-smoothstep(.2,.6,randfaser)) : 1.;
            diffuseColor.rgb *= 1.+(.39+.65*griff)*randfaser*tuch;
          }
        }
        ` : abrieb ? 'if (floor(vLage + .5) == 0.) { vec4 fall = ' + (gewebe ? 'naht' : 'texture2D(aoMap, vAoMapUv)') + '; diffuseColor.rgb *= fall.a; float ab = fall.r * 2.; abgewetzt = ab * ab; /* Blanke Baumwolle ist grauer als gewachste. */ diffuseColor.rgb = abgewetzt * mix(diffuseColor.rgb, dot(diffuseColor.rgb, STOFFLUM) * vec3(1.16, .98, .8), clamp(.7 * (abgewetzt - 1.), 0., .5)); }' : ''}
        ${feinfall ? `
        float knick = 0.;
        float messing = 0.;
        if(stoffort.z==8. && !horn) {
          float steg = clamp(vStoffUv.x/.014,0.,1.);
          messing = smoothstep(.04,.32,abs(steg-.5)) * smoothstep(0.,.005,vStoffUv.y);
          diffuseColor.rgb *= .81+1.5*messing;
        }
        if(stoffort.z==11.) {
          float rand = abs(mod(vStoffUv.x,2.)-.17);
          diffuseColor.rgb *= 1.-.55*smoothstep(.12,.17,rand);
        }
        if(stoffort.z==5.) {
          vec2 fuss = 256.*vBruch.xy-vec2(128.,0.);
          float z = 1000.*vProfil.x;
          vec2 kappe = vec2(92.+fuss.x,70.-.94*(z+120.)-.52*(fuss.y-60.));
          vec2 ferse = vec2(282.+fuss.x,180.-fuss.y);
          vec2 flanke = vec2(184.+z,380.-fuss.y);
          vec2 ort = z< -86.? kappe : (z>68.? ferse:flanke);
          vec2 narbe = texture(lagenNormale,vec3(ort/384.,6.)).rg-128./255.;
          float rand = 1.-smoothstep(1.,7.,abs(fuss.y-37.));
          float stoss = smoothstep(85.,145.,-z)*smoothstep(36.,58.,fuss.y);
          // Fersen- und Spannfalz in der gemeinsamen Lederkarte.
          // Aus der Differenz von Grund und Falz wird Höhe in m.
          float falz = z< -86. ? 1.-smoothstep(8.,18.,abs(ort.y-63.)) :
            (z>68. ? 1.-smoothstep(6.,13.,abs(ort.y-49.)) : 0.);
          // Das freie Feld neben der Taschenklappe enthält den
          // Schaft, die Höhe läuft von der Sohle zum Hosenbein.
          vec2 punkt = vec2(z+94.,fuss.y-15.);
          float schaft = smoothstep(0.,10.,min(min(punkt.x,punkt.y),188.-max(punkt.x,punkt.y)));
          vec3 ritz = texture2D(aoMap,(vec2(916.,700.)+clamp(punkt,vec2(3.),vec2(185.))*104./188.)/1024.).rgb;
          // Am Spann bleibt das mittlere Schnürfeld frei.
          schaft *= max(smoothstep(12.,37.,abs(fuss.x)),smoothstep(8.,40.,z));
          ritz = (ritz-128./255.)*schaft;
          knick = narbe.g*falz*.0042+ritz.b*.004;
          float trieb = smoothstep(34.,52.,fuss.y);
          // Der Sohlenfalz sammelt auch zwischen den gemessenen
          // Spritzern Erde. Das Korn folgt der Narbung des Leders.
          float staubrand = (.76*rand+.25*stoss+2.3*max(0.,-narbe.g))*(.22+.78*faser);
          lehm = max(lehm,clamp(staubrand+max(0.,ritz.g)*(.75+1.15*faser),0.,1.));
          diffuseColor.rgb *= vec3(1.17,1.21,1.26)*vec3(.97,.94,.91)*vec3(.61,.66,.72)*(1.+.8*min(0.,narbe.r));
          diffuseColor.rgb += vec3(.34,.195,.072)*(max(0.,narbe.r)*trieb*buendel+1.48*max(0.,ritz.r));
          diffuseColor.rgb *= 1.+stoss*(.13+.34*faser)+.64*schaft*(1.-smoothstep(3.,12.,abs(fuss.y-150.)));
        }
        ` : ''}
        { // D1342: Mittel der Lage samt Eckfarbe
          vec3 mittel = max(textureLod(lagenFarbe, stoffort, 16.).rgb * vColor.rgb, vec3(.0005)); float m = dot(mittel, STOFFLUM);
          if (uKleidton.a > 0. && mod(floor(uOberteil / exp2(stoffort.z)), 2.) > .5) {
            float w = dot(uKleidton.rgb, STOFFLUM), heller = clamp(pow(w / m, .35), .7, 1.4);
            vec3 zug = mix(vec3(1.), clamp(uKleidton.rgb * (m / w) / mittel, .3, 3.), uKleidton.a) * heller; diffuseColor.rgb *= zug; m = dot(mittel * zug, STOFFLUM);
          }
          float boden = uStofflicht.x;${gewebe ? ' if (stoffort.z == 4.) boden *= .34;' : ''}
          float heb = sqrt(1. + (boden * boden) / (m * m)); diffuseColor.rgb *= min(heb, 4.);${filz ? ' if (stoffort.z == 3.) diffuseColor.rgb *= uFilzabgleich;' : ''}
          stoffhell = 1. + uStofflicht.y * (1. - smoothstep(uStofflicht.z, uStofflicht.w, m * heb));
        }`)
      .replace('#include <opaque_fragment>', feinfall ? 'if(loch || (franse && deckung<0.5)) discard;\n#include <opaque_fragment>\ngl_FragColor.a=1.0;' : '#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', feinfall ? '' : '#include <emissivemap_fragment>')
      .replace('#include <color_fragment>', gewebe ? `#include <color_fragment>
        ${feinfall ? `
        if(stoffort.z==0. || stoffort.z==9.) {
          float hell = dot(diffuseColor.rgb,STOFFLUM);
          // Warmgrauer Faden. Auch auf dunklen Stoffen kein
          // absoluter Helligkeitssockel. Normierung auf 1,4-faches Y.
          vec3 garn=vec3(1.11,1.0,0.82);
          diffuseColor.rgb=mix(diffuseColor.rgb,garn*(1.4*hell/dot(garn,STOFFLUM)),deck);
        }
        // spiel22/halt-s. Eckfarbe und Normale kommen vom Ansatz.
        // Der UV-Streifen steuert nur die Deckung der freien Fasern.
        bool handstich=stoffort.z==3.0 && abs(bahn.x-751.2)<1.3 && bahn.y<15.0;
        if(franse) diffuseColor.rgb=grund*vSaumfaden.rgb*vec3(1.33,1.46,1.65)*vec3(0.72,0.69,0.69)*vec3(1.0,1.06,0.90);
        if(handstich) diffuseColor.rgb=grund*vColor.rgb*(0.79*1.18);` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, ${feinfall ? '(stoffort.z==5. ? vec3(.32,.213,.129) : vec3(.24, .179, .121))' : 'vec3(.30, .19, .105)'}, lehm);` : '#include <color_fragment>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= stoffhell;
        { // D1406: Flaum (Rot der Rauheit, 1 = keiner). Abstehende Wollhärchen fangen am Umriss Licht, der Rand wird weich und hell statt dunkel.
          float flaum = 1. - smoothstep(.1, .9, stoffrau.r), umriss = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), schein = 1. + 1.1 * flaum * umriss * umriss * umriss;
          ${feinfall ? `
          if(matt) {
            schein=min(schein,1.10);
            reflectedLight.directSpecular *= .5;
            reflectedLight.indirectSpecular *= .5;
          }
          if(horn) {
            reflectedLight.directSpecular *= .26;
            reflectedLight.indirectSpecular *= .26;
          }` : ''}
          reflectedLight.directDiffuse *= schein; reflectedLight.indirectDiffuse *= schein;
          ${feinfall ? `
          if(franse || handstich) {
            reflectedLight.directSpecular=vec3(0.0);
            reflectedLight.indirectSpecular=vec3(0.0);
          }
          // Kniekehle in spiel22/detail. Das Faltenrelief darf höchstens
          // die Hälfte des Streulichts der glatten Bahn kosten.
          if(knie>0.0 && vBruch.z>0.0) {
            vec3 umgebung=getAmbientLightIrradiance(ambientLightColor);
            #if NUM_HEMI_LIGHTS
              for(int i=int(0.0); i<NUM_HEMI_LIGHTS; i++){
                umgebung+=getHemisphereLightIrradiance(hemisphereLights[i],nonPerturbedNormal);
              }
            #endif
            vec3 boden=diffuseColor.rgb*umgebung*(0.5*RECIPROCAL_PI*stoffhell*knie*vBruch.z);
            // spiel23/ruhe-w. Sonnenlicht bleibt im direkten Schattenpfad.
            // Nur die Leuchtdichte des vorhandenen Streulichts anheben.
            float ist=dot(reflectedLight.indirectDiffuse,STOFFLUM);
            float soll=dot(boden-reflectedLight.directDiffuse,STOFFLUM);
            reflectedLight.indirectDiffuse*=max(1.0,soll/max(ist,0.000001));
          }
          if(stoffort.z==0.0){
            // Nur das direkte Licht hebt den bestehenden Ockerbruch an.
            vec3 netz=vec3(1.0,0.75,0.43)*knitter;
            reflectedLight.directDiffuse*=1.0+0.25*netz/(1.0+netz);
            float blank=max(smoothstep(0.08,0.18,bruch.b),deck);
            reflectedLight.directSpecular*=mix(0.12,0.50,blank);
            reflectedLight.indirectSpecular*=0.25;
          }
          if(stoffort.z==9.0) reflectedLight.indirectDiffuse*=1.0+0.09*umriss*umriss;
          // D1845. Farbverhältnis des Hofstrohs aus grasteppich,
          // Leuchtdichte wie in milbingerlicht erhalten.
          if(stoffort.z!=8.0){
            vec3 umfeld=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
            float y=dot(umfeld,STOFFLUM);
            float sonne=dot(reflectedLight.directDiffuse,STOFFLUM)/max(0.000001,y);
            vec3 ton=mix(uStoffschatten.rgb,vec3(1.0),smoothstep(0.0,uStoffschatten.w,sonne));
            ton*=y/max(0.000001,dot(umfeld*ton,STOFFLUM));
            reflectedLight.indirectDiffuse*=ton;
            reflectedLight.indirectSpecular*=ton;
          }
          ` : ''}
        }`)
      .replace('#include <roughnessmap_fragment>', 'vec3 stoffrau = texture(lagenRau, stoffort).rgb;\nfloat roughnessFactor = roughness * stoffrau.g;' + (gewebe ? `
        if (stoffort.z == 0.) roughnessFactor *= mix(1., 1.23, smoothstep(1., 1.7, abgewetzt));
        roughnessFactor = mix(roughnessFactor * (1. - .32 * fett), .98, lehm);
        roughnessFactor = min(1., roughnessFactor + .25*max(0.,bruch.b));` : abrieb ? '\n// Gewachstes Tuch glänzt matt, wo es abgewetzt ist, steht die blanke Faser.\nroughnessFactor *= mix(.78, 1., smoothstep(.7, 1.3, abgewetzt));' : ''))
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * stoffrau.b;' +
        (feinfall ? `
          if(matt) roughnessFactor=clamp(stoffrau.g,.85,1.);
          if(stoffort.z==0.0) roughnessFactor=mix(0.90,0.75,max(smoothstep(0.08,0.18,bruch.b),deck));
          if(horn) { metalnessFactor=0.; roughnessFactor=.46; }
          else if(stoffort.z==8.) { metalnessFactor=.30+.40*messing; roughnessFactor=.58-.31*messing; }` : ''))
      .replace('#include <normal_fragment_maps>', `{
        // Tangenten aus den Bildableitungen wie im Standardmaterial ohne Tangentenfeld.
        vec3 dxOrt = dFdx(-vViewPosition), dyOrt = dFdy(-vViewPosition);
        vec2 dxUv = dFdx(vStoffUv), dyUv = dFdy(vStoffUv);
        vec3 qy = cross(dyOrt, normal), qx = cross(normal, dxOrt);
        vec3 T = qy * dxUv.x + qx * dyUv.x, B = qy * dxUv.y + qx * dyUv.y;
        float laenge = max(dot(T, T), dot(B, B)), mass = laenge == 0. ? 0. : inversesqrt(laenge);
        vec3 karte = texture(lagenNormale, stoffort).xyz * 2. - 1.;
        ${gewebe ? 'karte.xy *= fein;' : ''}
        ${feinfall ? 'karte.xy *= matt ? (stoffort.z==0. ? .60 : (hemd ? 1.23 : .68)) : sqrt(vProfil.w)*(1.-knie/3.);' : ''}
        ${feinfall ? `if(strick) {
          karte.xy*=0.35;
          karte.xy+=0.12*strickNah*vec2(sin(3.141593*masche.x),stoffort.z==1.0 ? sin(3.141593*masche.y) : 0.0);
        }` : ''}
        ${falten || abrieb ? 'karte.xy += (' + (gewebe ? 'naht' : 'texture2D(aoMap, vAoMapUv)') + '.gb - vec2(128. / 255.)) * vec2(1., -1.) * karte.z;' : ''}
        normal = normalize(T * (mass * karte.x * faceDirection) + B * (${gruen.toFixed(1)} * mass * karte.y * faceDirection) + normal * karte.z);
        ${gewebe ? `
        // Die Tangenten des Faltenblatts folgen der geskinnten Bahn.
        vec2 du = dFdx(vBruch.xy), dv = dFdy(vBruch.xy);
        vec3 quer = qy*du.x + qx*dv.x, hoch = qy*du.y + qx*dv.y;
        float faktor = inversesqrt(max(1.e-20,max(dot(quer,quer),dot(hoch,hoch))));
        ${feinfall ? `
        vec3 seit = (qy*dFdx(vProfil.x)+qx*dFdy(vProfil.x))*680./470.;
        quer *= 680./500.;
        float seitmass = inversesqrt(max(1.e-20,max(dot(seit,seit),dot(hoch,hoch))));
        faktor = inversesqrt(max(1.e-20,max(dot(quer,quer),dot(hoch,hoch))));
        normal = normalize(normal + faceDirection*mix(faktor*(quer*bruch.x+hoch*bruch.y),
          seitmass*(seit*seite.x+hoch*seite.y),abs(vProfil.y)));` : `
        normal = normalize(normal + faceDirection*faktor*(quer*bruch.x+hoch*bruch.y));`}
        // Relief der Kruste bis 1 mm entlang der tatsächlichen
        // Oberfläche (D769). Keine Verschiebung der Stiefelsohle.
        vec3 rx = cross(dyOrt, normal), ry = cross(normal, dxOrt);
        float det = dot(dxOrt,rx);
        vec3 hang = rx * dFdx(lehm) + ry * dFdy(lehm);
        ${feinfall ? 'hang += 1000.*(rx*dFdx(knick)+ry*dFdy(knick));' : ''}
        normal = normalize(normal - .001 * sign(det) * hang / max(abs(det), 1e-10));` : ''}
        ${feinfall ? 'if(franse || handstich) normal=nonPerturbedNormal;' : ''}
      }`);
  };
  mat.customProgramCacheKey = () => feinfall ? (sprint?'brachland-feinfall-licht':schoss?'brachland-feinfall-schoss':'brachland-feinfall-zwirn') : gewebe ? 'brachland-lagenstoff-v8-gewebe' : filz ? 'brachland-lagenstoff-v4-filz' : falten ? 'brachland-lagenstoff-v4-falten' : abrieb ? 'brachland-lagenstoff-v5-abrieb' : 'brachland-lagenstoff-v4';
  mat.needsUpdate = true;
}

/** D1840 · Zweite Häutung im lokalen Raum der ersten. Nur die zusätzlichen
 * Gelenke erhalten Gewichte. Der Rest bleibt auf der unveränderten Pose.
 * Dieselbe Knochenpalette gilt für die vereinfachte Schattenhülle. */
export function bindeStoffknochen(m: THREE.SkinnedMesh, palette: THREE.Matrix4[], sitz: THREE.Matrix4[],
  schnitt: THREE.Vector4[], weite: THREE.Vector4, becken: number, huelle: boolean) {
  const tief = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const vorher = m.customDepthMaterial;
  m.customDepthMaterial = tief;
  const licht = m.material as THREE.Material;
  const alt = licht.onBeforeCompile, schluessel = licht.customProgramCacheKey;
  function erweitere(mat: THREE.Material) {
    const basis = mat.onBeforeCompile, name = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => name + '-stoffknochen-' + palette.length;
    mat.onBeforeCompile = function(sh,renderer) {
      basis.call(this,sh,renderer);
      if(mat===tief && m.geometry.attributes._schoss) hebeSchoss(sh,licht,!!m.geometry.attributes._sprint_l);
      const ort=sh.uniforms.uSchoss?'mitSchoss(position)':'position';
      sh.uniforms.uSaum = { value: palette };
      sh.uniforms.uSitz = { value: sitz };
      sh.uniforms.uSchnitt = { value: schnitt };
      sh.uniforms.uWeite = { value: weite };
      sh.uniforms.uBecken = { value: becken };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform mat4 uSaum[int(${palette.length}.0)];
        uniform mat4 uSitz[int(2.0)];
        uniform float uBecken;
        uniform vec4 uSchnitt[int(3.0)], uWeite;
        attribute vec2 saumZone;
      `).replace('#include <skinbase_vertex>', `#include <skinbase_vertex>
        mat4 saumHaut = mat4(1.0);
        if (saumZone.x < 0.0) {
          saumHaut = mat4(1.0 - saumZone.y) + saumZone.y * uSaum[int(-1.0 - saumZone.x)];
        } else if (saumZone.x > 0.0) {
          vec4 ortSaum = bindMatrix * vec4(${ort}, 1.0);
          vec3 qSaum = (uSitz[int(min(1.0, saumZone.x - 1.0))] * bindMatrixInverse *
            ((boneMatX * ortSaum) * skinWeight.x + (boneMatY * ortSaum) * skinWeight.y
            + (boneMatZ * ortSaum) * skinWeight.z + (boneMatW * ortSaum) * skinWeight.w)).xyz;
          qSaum.xz -= uWeite.xy;
          vec4 bahn = uSchnitt[int(saumZone.x - 1.0)];
          float teil = (1.0 + atan(qSaum.x, qSaum.z) / (2.0 * PI)) * bahn.y;
          float bSaum = bahn.x + 2.0 * mod(floor(teil), bahn.y);
          float cSaum = bahn.x + 2.0 * mod(floor(teil) + 1.0, bahn.y);
          float last = 1.0 - smoothstep(bahn.z, bahn.w, qSaum.y);
          float frei = saumZone.x < 1.5 ? smoothstep(0.0, uBecken, length(qSaum.xz)) : smoothstep(0.0, saumZone.x < 2.5 ? uWeite.z : uWeite.w, qSaum.z);
          frei *= saumZone.y;
          float unten = smoothstep(0.0, 1.0, last);
          float rechts = smoothstep(0.0, 1.0, fract(teil));
          float lSaum = last * frei * (1.0 - rechts), rSaum = last * frei * rechts;
          saumHaut = mat4(1.0 - last * frei)
            + lSaum * ((1.0 - unten) * uSaum[int(bSaum)] + unten * uSaum[int(bSaum + 1.0)])
            + rSaum * ((1.0 - unten) * uSaum[int(cSaum)] + unten * uSaum[int(cSaum + 1.0)]);
        }
      `).replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        objectNormal = mat3(saumHaut) * objectNormal;
      `).replace('#include <skinning_vertex>', `#include <skinning_vertex>
        transformed = (saumHaut * vec4(transformed, 1.0)).xyz;
      `);
    };
    mat.needsUpdate = true;
  }
  if (!huelle) erweitere(licht);
  erweitere(tief);
  return () => {
    if (!huelle) { licht.onBeforeCompile = alt; licht.customProgramCacheKey = schluessel; licht.needsUpdate = true; }
    m.customDepthMaterial = vorher;
    tief.dispose();
  };
}
