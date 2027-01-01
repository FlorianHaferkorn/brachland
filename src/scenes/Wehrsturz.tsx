/**
 * BRACHLAND — Sturzbach hinter dem Betonwehr im Bild (D1788, `?flut=1&wehrziel=1`): zeichnet `world/wehrsturz.ts`.
 *
 * Zwei Aufrufe: eine Wasserfläche über dem Kiesbett, deren Höhe der Eckenschattierer aus Abfluss und Pegel rechnet, und Gischt als weiche Wolken über der Walze.
 * Beide fehlen, solange nur der Bach läuft. Bei geladenem Sieg gibt es also nichts zu sehen und nichts zu zahlen.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LAUF, laufbreite, laufspiegel } from '../world/durchfluss.js';
import { FELDOFFEN, FELDSTROM, feldstrom, FLUTPEGEL, LOCHWASSER } from '../world/flutpegel.js';
import { FLUTSCHLUFF } from '../world/bandmaterial.js';
import { hoeheAufFlaeche, type HoehenFeld } from '../world/lod.js';
import { mulberry } from '../world/props.js';
import { anteil, feldsturz, STURZ, STURZLAGE, sturzstand, taltiefe, zieheSturz } from '../world/wehrsturz.js';
import { daempfeGischt } from '../world/wehrlicht.js';
import { bettmitte } from '../world/welsbruch.js';
import { useSpielbild } from './spielbild.js';
import { useWasserUmgebung } from './WasserUmgebung.js';

const RAUSCH = /* glsl */`
  float sH(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float sN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(sH(i),sH(i+vec2(1.,0.)),f.x),mix(sH(i+vec2(0.,1.)),sH(i+vec2(1.,1.)),f.x),f.y); }`;
/** D1788: Was hinter den Stämmen klemmt: Reisig in drei Richtungen, dazwischen Schlamm. Vorher eine glatte dunkle Platte. Reicht bis unter den Bach und verdeckt die gestreckte Bodenstufe. */
function reisigstoff(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vReisig;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vReisig = (modelMatrix*vec4(position,1.)).zy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vReisig;${RAUSCH}
      // Ein Zug Ruten: Streifen quer zur Richtung, leicht krumm, nach Zufall unterbrochen. x: Rute, y: Helligkeit.
      vec2 ruten(vec2 p, float w, float eng){ vec2 r = vec2(cos(w),sin(w)); float l = dot(p,r), q = dot(p,vec2(-r.y,r.x))*eng+.9*sN(vec2(l*1.3,w*9.)), i = floor(q), f = abs(fract(q)-.5)*2., los = sH(vec2(i,w*31.)); float da = smoothstep(.42,.5,sN(vec2(l*1.1+los*40.,i*7.3))); return vec2((1.-smoothstep(.35+.4*los,.5+.4*los,f))*da,(1.-.6*f*f)*(.45+.9*sH(vec2(i,w+3.)))); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 a = ruten(vReisig,.35,9.), b = ruten(vReisig+3.1,-.62,13.), c = ruten(vReisig+7.7,1.25,11.); float schlamm = sN(vReisig*3.1)*.6+sN(vReisig*9.)*.4; vec3 holz = vec3(.105,.078,.055);
        diffuseColor.rgb = mix(vec3(.012,.010,.008),vec3(.034,.027,.020),schlamm); diffuseColor.rgb = mix(diffuseColor.rgb,holz*c.y*.5,c.x); diffuseColor.rgb = mix(diffuseColor.rgb,holz*b.y*.75,b.x); diffuseColor.rgb = mix(diffuseColor.rgb,holz*a.y,a.x); }`);
  };
  m.customProgramCacheKey = () => 'wehr-reisig-1788'; return m;
}
/** Höhe der Fläche: je Feld Zunge, Fuss und Wechselsprung, darum das gefüllte Kiesbett; vor der Welle liegt sie unter dem Boden. `art`: Weisswasser, Tempo, Anteil des Bilds.
 * Im mittleren Feld schiesst der Wasserkörper des Flussvaters (`durchfluss.ts`, D1813) bis 14 m hinter das Wehr. Solange er läuft (`sturzLoch`), lässt diese Fläche ihn frei, füllt nur die Ränder
 * und setzt dort mit der Walze ein, wo sein Strahl das stehende Wasser trifft. `kern`: Abstand zu seiner Mitte in halben Breiten. */
const FLAECHE = (felder: readonly number[], weite: number) => /* glsl */`
  uniform vec4 sturzFeld[3]; uniform vec3 sturzAnteil, sturzWelle, sturzTal; uniform float sturzUhr, sturzLoch; uniform vec2 sturzKoerper;
  const float sHalb = ${(weite / 2).toFixed(3)}; const vec3 sMitte = vec3(${felder.map(f => f.toFixed(3)).join(',')});
  float sturzHoehe(float ab, float z, float boden, float kern, out vec3 art) {
    // sturzTal: Sohle, Bett am Fuss, Tiefe im Tal. sturzFeld: Grenztiefe, Fusstiefe, Sprunghöhe, Tempo. .x von sturzWelle je Feld.
    float bett = sturzTal.y - ${STURZ.gefaelle.toFixed(4)}*max(ab,0.), tal = bett + sturzTal.z, y = ab > .9 ? tal : boden - 1.; art = vec3(0.,2.4,1.);
    float vorn = max(sturzWelle.x,max(sturzWelle.y,sturzWelle.z)), frei = 1., neben = 0.;
    for (int i = 0; i < 3; i++) { vec4 f = sturzFeld[i]; float an = sturzAnteil[i], loch = i == 1 ? sturzLoch : 0.; if (an <= 0.) continue;
      float breit = sHalb + max(ab-1.2,0.)*.20, q = mix(abs(z-sMitte[i]),kern*breit,loch*smoothstep(0.,3.,ab)), quer = 1.-smoothstep(breit*.80,breit*1.04,q); if (ab < 1.2) quer = step(q,sHalb+.05);
      float kante = sturzTal.x + f.x, see = sturzTal.x + 1.5*f.x, fuss = bett + f.y, l = 3.6 + .55*f.w*.45;
      float zunge = ab < .4 ? mix(see,kante,smoothstep(-2.2,.4,ab)) : mix(kante,fuss,1.-pow(1.-clamp((ab-.4)/l,0.,1.),1.8));
      // Der Sprung wandert talab, wenn das Tal zu flach steht, um ihn zu halten.
      float sprung = l + .8 + mix(1.1,3.3,loch)*max(0.,f.z-sturzTal.z); sprung = mix(sprung,min(sprung,10.5),loch); float walze = smoothstep(sprung-.8,sprung+.9,ab)*(1.-smoothstep(sprung+3.,sprung+9.,ab));
      zunge = mix(zunge, max(tal, bett+min(f.z,sturzTal.z+.55)), smoothstep(sprung-.4,sprung+2.2,ab));
      float boi = sN(vec2(ab*.9-sturzUhr*2.6,z*1.1+float(i)*7.))-.5 + .6*(sN(vec2(ab*2.1-sturzUhr*4.1,z*2.3))-.5);
      zunge += walze*boi*.55*an; float g = quer*an*mix(1.,smoothstep(sprung-1.6,sprung-.2,ab),loch); y = mix(y,zunge,g); art.xy = mix(art.xy,vec2(walze + .35*smoothstep(1.2,l,ab)*(1.-walze),mix(f.w,2.6,smoothstep(sprung,sprung+5.,ab))),g);
      // Wo die Kiesbank höher liegt als der Strahl, fliesst er nicht; dort steht das Wasser des Tals. sturzKoerper: sein Spiegel 5 und 13 m hinter dem Wehr.
      float nass = smoothstep(.05,.40,mix(sturzKoerper.x,sturzKoerper.y,clamp((ab-5.)/8.,-.5,1.))-.55*kern*kern*kern*kern-boden);
      if (i == 1) frei = 1. - loch*nass*(1.-smoothstep(.72,.95,kern))*(1.-smoothstep(sprung-1.4,sprung+1.6,ab)); else neben = max(neben,g); }
    // Wo der Strahl eines Nachbarfelds schiesst, gehört ihm das Bild.
    art.z = max(frei,neben);
    // Zwischen Strahl und langsamem Wasser reibt es: Dort schäumt ein Streifen, nach aussen immer dünner.
    art.x = max(art.x,sturzLoch*.72*(1.-smoothstep(.95,1.75,kern+.35*(sN(vec2(ab*.7-sturzUhr*1.9,z*.9))-.5)))*smoothstep(1.,3.,ab)*(1.-smoothstep(13.,19.,ab)));
    y += .16*(sN(vec2(ab*.45-sturzUhr*1.5,z*.6))-.5)*smoothstep(2.,8.,ab)*min(1.,sturzTal.z);
    // Stirn der Welle: Zungen von einem halben Meter, davor trocken.
    float stirn = ab + 1.8*sN(vec2(z*.55,3.)) + .7*sN(vec2(z*2.1,sturzUhr*.8)), da = 1.-smoothstep(vorn-2.6,vorn,stirn); art.x = max(art.x,smoothstep(vorn-9.,vorn-2.,stirn)*da);
    return mix(boden-.4,y,da);
  }`;

function sturzstoff(X: number, felder: readonly number[], weite: number, werte: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .34, envMapIntensity: .3, transparent: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, werte); const F = FLAECHE(felder, weite), ab = `(position.x-${X.toFixed(2)})`;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float grund, kern; varying vec3 vSturz, vArt;${RAUSCH}${F}`)
      .replace('#include <beginnormal_vertex>', `vec3 sArt, sEgal; float sY = sturzHoehe(${ab},position.z,grund,kern,sArt), sX = sturzHoehe(${ab}+.22,position.z,grund,kern,sEgal), sZ = sturzHoehe(${ab},position.z+.22,grund,kern,sEgal);
      vec3 objectNormal = normalize(vec3(clamp(sY-sX,-.5,.5),.22,clamp(sY-sZ,-.5,.5)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x,sY,position.z); vSturz = vec3(position.x,sY-grund,position.z); vArt = sArt;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSturz, vArt; uniform float sturzUhr;${RAUSCH}
      // Zwei überblendete Phasen: Das Muster läuft mit dem Wasser, ohne zu zerreissen.
      float sZug(vec2 p, float v) { float a = fract(sturzUhr*.7), b = fract(a+.5), k = abs(2.*a-1.); return mix(sN(vec2(p.x-v*a/.7,p.y)),sN(vec2(p.x-v*b/.7,p.y)+17.),k); }
      float sSchaum = 0.;
#define ZUG ${STURZ.zug.toFixed(2)}
#define ACHSE ${(X + 6).toFixed(1)}
#define ENDE ${(X + STURZ.lang).toFixed(1)}`)
      .replace('#include <map_fragment>', /* glsl */`
      if (vSturz.y < .015 || vArt.z < .01) discard;
      { vec2 p = vSturz.xz; p.y += ZUG*max(p.x-ACHSE,0.); float v = vArt.y, nah = 1.-smoothstep(.02,.09,length(fwidth(p)));
        float zug = sZug(p*vec2(.55,1.7),v*.55)*.55+sZug(p*vec2(1.5,4.3)+3.,v*1.5)*.30+mix(.5,sN((p-vec2(v*sturzUhr*.0,0.))*9.+sturzUhr*vec2(-3.,.4)),nah)*.15;
        float saum = 1.-smoothstep(.04,.30,vSturz.y), korn = sZug(p*vec2(.9,1.6),v*.9)*.22+sZug(p*vec2(2.4,4.6)+11.,v*2.4)*.32+sZug(p*vec2(6.4,11.)+5.,v*6.4)*.28+mix(.5,sZug(p*vec2(15.,25.)+3.,v*15.),nah)*.18;
        sSchaum = clamp(smoothstep(.66-.40*vArt.x,.92-.34*vArt.x,mix(zug,korn,.5))*(.45+.55*vArt.x)+.5*saum*smoothstep(.40,.62,zug),0.,1.);
        vec3 tal = mix(${FLUTSCHLUFF.flach},${FLUTSCHLUFF.tief},smoothstep(.2,1.8,vSturz.y))*(.8+.5*zug), nahe = vec3(.102,.089,.051)*(.7+.5*zug), schluff = mix(nahe,tal,smoothstep(10.,34.,p.x-ACHSE+6.));
        // Wasser und Schaum am Wehr in den Farben des Wasserkörpers (durchfluss.ts), talab in der des Bachs. Schaum im Schlammwasser ist nie reinweiss.
        diffuseColor.rgb = mix(schluff,vec3(.245,.232,.198)*(.40+1.05*korn),sSchaum); diffuseColor.a = smoothstep(.015,.14,vSturz.y)*mix(.93,1.,sSchaum)*(1.-smoothstep(ENDE-9.,ENDE-1.,vSturz.x))*smoothstep(.15,.85,vArt.z+.5*(zug-.5)); if (diffuseColor.a < .01) discard; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor,.85,sSchaum);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 p = vSturz.xz; p.y += ZUG*max(p.x-ACHSE,0.); float v = vArt.y, e = .09, k = .5+.8*vArt.x, h = sZug(p*vec2(1.1,2.6),v*1.1), hx = sZug((p+vec2(e,0.))*vec2(1.1,2.6),v*1.1), hz = sZug((p+vec2(0.,e))*vec2(1.1,2.6),v*1.1);
        normal = normalize(normal + mat3(viewMatrix)*vec3(h-hx,0.,h-hz)*k*(1.-smoothstep(.05,.25,length(fwidth(p))))*1.6); }`);
  };
  m.customProgramCacheKey = () => `wehr-sturz-1788-${X}-${felder}-${weite}`; return m;
}
/** Gischt: Bällchen steigen aus der Walze, treiben talab und zergehen. Alles aus der Nummer, nichts wird gespeichert. */
function gischtstoff(X: number, felder: readonly number[], weite: number, werte: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshStandardMaterial({ color: '#e9e6de', roughness: 1, transparent: true, depthWrite: false });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, werte);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 los; varying vec2 vBall; varying vec3 vWolke; uniform vec4 sturzFeld[3]; uniform vec3 sturzAnteil, sturzTal; uniform float sturzUhr;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', /* glsl */`
      int feld = int(los.w+.5); float an = feld == 0 ? sturzAnteil.x : feld == 1 ? sturzAnteil.y : sturzAnteil.z, m = feld == 0 ? ${felder[0]!.toFixed(2)} : feld == 1 ? ${felder[1]!.toFixed(2)} : ${felder[2]!.toFixed(2)};
      vec4 f = sturzFeld[feld]; float t = fract(sturzUhr*(.32+.25*los.y)+los.x), r = (.35+1.5*t)*(.6+.8*los.z)*an, l = 3.6+.25*f.w + .8 + 1.1*max(0.,f.z-sturzTal.z);
      vec3 mitte = vec3(${X.toFixed(2)}+l-1.+5.*los.y+t*2.6,sturzTal.y+min(f.z,sturzTal.z+.6)+(.2+2.3*los.z)*(t*1.5-t*t)*an,m+(los.x*2.-1.)*${(weite / 2 + .6).toFixed(2)});
      vBall = position.xy*2.; vWolke = vec3(los.x*31.+t*.8,sin(3.1416*t)*an,los.z);
      vec3 rechts = vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x), auf = vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y); vec3 transformed = mitte + (rechts*position.x+auf*position.y)*2.*r;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBall; varying vec3 vWolke;${RAUSCH}`).replace('#include <map_fragment>', /* glsl */`
      float w = 1.-dot(vBall,vBall); if (w <= 0.) discard; float n = sN(vBall*2.2+vWolke.x)*.6+sN(vBall*5.3-vWolke.x)*.4; diffuseColor.a = w*w*smoothstep(.18,.78,n+.25*w)*vWolke.y*.46; if (diffuseColor.a < .004) discard;`);
    s.fragmentShader = daempfeGischt(s.fragmentShader);
  };
  m.customProgramCacheKey = () => `wehr-gischt-1788-${X}-${felder}-${weite}`; return m;
}

/** `sperren`: Trefferkörper der Stämme je Feld; sie fallen weg, sobald es frei ist. */
export function Wehrsturz({ feld, sperren }: { feld: HoehenFeld; sperren: readonly { x: number }[][] }) {
  const becken = feld.staubecken!, W = becken.plan.wehr!, A = becken.plan.auslauf!, S = becken.spiegel, X = becken.plan.damm.linie[0]![0], stand = useRef(sturzstand());
  const satz = useMemo(() => {
    const werte = { sturzFeld: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, sturzAnteil: { value: new THREE.Vector3() }, sturzWelle: { value: new THREE.Vector3() }, sturzTal: { value: new THREE.Vector3(S - STURZ.sohle, STURZ.bett, 0) }, sturzUhr: { value: 0 }, sturzLoch: { value: 0 }, sturzKoerper: { value: new THREE.Vector2() } };
    const xs: number[] = []; for (let ab = -2.4; ab < STURZ.lang; ab += ab < 14 ? .42 : ab < 30 ? .8 : 1.7) xs.push(X + ab);
    const zs: number[] = []; for (let z = Math.min(...W.felder) - STURZ.seite; z <= Math.max(...W.felder) + STURZ.seite; z += .5) zs.push(z);
    const ort = new Float32Array(xs.length * zs.length * 3), grund = new Float32Array(xs.length * zs.length), kern = new Float32Array(xs.length * zs.length), index: number[] = [];
    xs.forEach((x, i) => zs.forEach((z, j) => { const k = i * zs.length + j; ort[3 * k] = x; ort[3 * k + 2] = z; ort[3 * k + 1] = grund[k] = hoeheAufFlaeche(feld, x, z); const ab = Math.max(0, Math.min(LAUF.bis, x - X)); kern[k] = Math.abs(z - W.felder[1]! - bettmitte(ab)) / laufbreite(ab); if (i && j) { const a = k - zs.length - 1; index.push(a, a + 1, k, a, k, k - 1); } }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(ort, 3)); g.setAttribute('grund', new THREE.BufferAttribute(grund, 1)); g.setAttribute('kern', new THREE.BufferAttribute(kern, 1)); g.setIndex(index);
    const flaeche = new THREE.Mesh(g, sturzstoff(X, W.felder, W.weite, werte)); flaeche.name = 'Wehr Sturzbach'; flaeche.receiveShadow = true; flaeche.renderOrder = 2;
    const q = new THREE.PlaneGeometry(1, 1), b = new THREE.InstancedBufferGeometry(); b.index = q.index; b.setAttribute('position', q.attributes.position!); b.setAttribute('normal', q.attributes.normal!); b.setAttribute('uv', q.attributes.uv!);
    const w = mulberry(178_810), los = new Float32Array(STURZ.wolken * 4); for (let i = 0; i < STURZ.wolken; i++) los.set([w(), w(), w(), i % 3], 4 * i); b.setAttribute('los', new THREE.InstancedBufferAttribute(los, 4)); b.instanceCount = STURZ.wolken;
    const gischt = new THREE.Mesh(b, gischtstoff(X, W.felder, W.weite, werte)); gischt.name = 'Wehr Gischt'; gischt.renderOrder = 4;
    const gruppe = new THREE.Group(); gruppe.name = 'Wehrsturz'; gruppe.add(flaeche, gischt); for (const n of [flaeche, gischt]) { n.frustumCulled = false; n.matrixAutoUpdate = false; } gruppe.visible = false;
    // Bis zum Bruch hält ein Pfropf aus Schlamm und Reisig hinter den Stämmen den See; der Durchlass des Flussvaters hat seinen eigenen.
    const pfropf = reisigstoff(), hoch = S - STURZ.bett + .32, kasten = new THREE.BoxGeometry(.3, hoch, W.weite), mitte = [...W.felder].sort((a, b) => a - b)[1];
    const stopfen = W.felder.map((z, i) => { const n = new THREE.Mesh(kasten, pfropf); n.name = `Wehr Pfropf ${i}`; n.position.set(X + .2, S + .1 - hoch / 2, z); n.visible = z !== mitte; return n; }), alles = new THREE.Group(); alles.name = 'Wehrsturz ganz'; alles.add(gruppe, ...stopfen);
    return { alles, gruppe, werte, flaeche, gischt, stopfen, kasten, pfropf, mitte };
  }, [feld, W, S, X]);
  useEffect(() => () => { for (const n of [satz.flaeche, satz.gischt]) { n.geometry.dispose(); n.material.dispose(); } satz.kasten.dispose(); satz.pfropf.dispose(); }, [satz]);
  useEffect(() => () => { STURZLAGE.an = false; }, []); useWasserUmgebung(satz.flaeche.material);
  const frei = useRef<{ von: unknown; da: boolean[] }>({ von: null, da: [] });
  useSpielbild((_, dt) => {
    if (frei.current.von !== sperren) frei.current = { von: sperren, da: [] };
    for (let i = 0; i < 3; i++) { satz.stopfen[i]!.visible = W.felder[i] !== satz.mitte && FELDOFFEN[i]! < .12; if (FELDOFFEN[i]! >= 1 && !frei.current.da[i]) { frei.current.da[i] = true; for (const h of sperren[i] ?? []) h.x = 1e9; } }
    // `?flutstand=` hält den Auslauf für Bilder an und setzt nur den Pegel; der Abfluss folgt dann aus derselben Formel.
    const strom = [0, 1, 2].map(i => FELDSTROM[i]! || FELDOFFEN[i]! * feldstrom(A, W.weite, A.tiefe - FLUTPEGEL[1]!)), P = STURZ, w = satz.werte, s = stand.current; zieheSturz(s, P, strom, Math.min(dt, .1));
    const an = strom.map(q => anteil(P, q)); satz.gruppe.visible = Math.max(...an) > .004; Object.assign(STURZLAGE, { an: satz.gruppe.visible, achse: X, spiegel: S, weite: W.weite, felder: W.felder, strom, stand: s }); if (!satz.gruppe.visible) return;
    strom.forEach((q, i) => { const f = feldsturz(q, W.weite, S - P.sohle - P.bett); w.sturzFeld.value[i]!.set(f.grenz, f.fuss, f.sprung, f.fusstempo); });
    w.sturzAnteil.value.set(an[0]!, an[1]!, an[2]!); w.sturzWelle.value.set(...s.welle); w.sturzTal.value.z = taltiefe(P, strom[0]! + strom[1]! + strom[2]!) * Math.max(...an); w.sturzUhr.value = s.uhr % 600;
    // Der Körper hört bei 5 m³/s auf; davor übernimmt diese Fläche das Feld wieder.
    w.sturzLoch.value = LOCHWASSER[0]! * Math.max(0, Math.min(1, (strom[1]! - 5) / 2.5)); w.sturzKoerper.value.set(S + laufspiegel(5, -FLUTPEGEL[1]!, strom[1]!).y, S + laufspiegel(13, -FLUTPEGEL[1]!, strom[1]!).y);
  });
  return <primitive object={satz.alles} />;
}
