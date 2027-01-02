/** BRACHLAND — Kleines Schieberhaus am Wehr (D1786, `?flut=1&wehrziel=1`): zeichnet `world/wehrhuette.ts`. Beton und Stahl hängen am Wehr selbst, hier stehen Putz, Dach, Kleinteile, Glas, Schilder und Anzeige. */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ANZEIGEBLATT, BILDFELD, BOGEN, type Wehrhuette } from '../world/wehrhuette.js';
import { bestandsanzeige, blechtafel, firmenwelle, fischzaehlung, leuchtdioden, type Wehrtexte } from '../world/wehrschilder.js';

const karte = (name: string, farbe = false) => { const t = new THREE.TextureLoader().load(`/material/dorf-1684-${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t; };
const RAUSCHEN = /* glsl */`
float hutH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float hutN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hutH(i),hutH(i+vec2(1,0)),f.x),mix(hutH(i+vec2(0,1)),hutH(i+vec2(1,1)),f.x),f.y); }
`;
/** Putzverlust: ein zusammenhängendes Feld, unten hoch, wo das Wasser stand. Über `HUT_AB` liegt das Mauerwerk frei. */
const VERLUST = /* glsl */`
#define HUT_AB .735
float hutV(vec2 p, float h){ return hutN(p*1.15+3.)*.46+hutN(p*2.9+11.)*.28+hutN(p*7.7)*.17+hutN(p*21.)*.09+.36*(1.-smoothstep(.12,1.05,h)); }
`;
function mitLage(m: THREE.MeshStandardMaterial, schluessel: string, farbe: string, kopf = '') {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bruch; varying float vInnen; varying vec3 vHut, vHutN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHut = (modelMatrix*vec4(position,1.)).xyz; vHutN = normal; vInnen = bruch;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vInnen; varying vec3 vHut, vHutN;${RAUSCHEN}${kopf}`).replace('#include <map_fragment>', `#include <map_fragment>\n${farbe}`);
  };
  m.customProgramCacheKey = () => schluessel; return m;
}
/** Verputztes Ziegelmauerwerk: Unten hat das Wasser den Putz abgenommen, darüber einzelne Schäden; Fahnen unter Traufe und Fensterbank, Moos am Boden. */
/** D1788: Auf der Talseite stand nie Wasser. Dort sitzt der Schaden über dem Erdboden (`fuss`), nicht über dem Seespiegel. */
const putzstoff = (spiegel: number, traufe: number, mitte: number, fuss: number, sued: number) => mitLage(new THREE.MeshStandardMaterial({ map: karte('white_rough_plaster-Diffuse', true), normalMap: karte('white_rough_plaster-nor_gl'), roughness: .93, color: '#9f9a90' }), `wehr-huette-putz-1788-${mitte}-${fuss}`, /* glsl */`
  { float laengs = abs(vHutN.x)>.5 ? vHut.z : vHut.x, h = vHut.y-mix(${spiegel.toFixed(2)},${fuss.toFixed(2)},smoothstep(-.3,.3,vHut.x-${mitte.toFixed(2)})), gross = hutN(vec2(laengs*.6,vHut.y*.8)+3.), fein = hutN(vec2(laengs*4.7,vHut.y*5.3));
    float tal = step(${mitte.toFixed(2)},vHut.x)*step(.5,vHutN.x);
    // D1847. Auf der Wetterseite folgen auch die großflächigen Flecken
    // der Putzaufnahme. Zweite Abtastung quer zum kleinen Korn.
    vec2 ort = vec2(laengs,vHut.y);
    float wolke = texture2D(map,mat2(.8,.6,-.6,.8)*ort/4.2).g;
    gross = mix(gross,smoothstep(.41,.78,wolke),tal);
    diffuseColor.rgb *= .72+.42*gross;
    float fahne = hutN(vec2(laengs*3.1,vHut.y*.18))*.6+hutN(vec2(laengs*8.3,vHut.y*.35))*.4, oben = smoothstep(-1.1,.1,vHut.y-${traufe.toFixed(2)});
    fahne = mix(fahne,1.-gross,tal);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.42,.39,.32), smoothstep(.45,.78,fahne+.18*oben)*.75);
    float reihe = floor(vHut.y/.083), zq = laengs/.26+.5*mod(reihe,2.), v = hutV(vec2(laengs,vHut.y),h);
    float ecke = 1.-smoothstep(.0,1.35,${sued.toFixed(2)}-vHut.z);
    float schaden = tal*(.40*ecke*(1.-smoothstep(2.2,4.2,h))+.28*(1.-smoothstep(.65,2.7,h)));
    v = mix(v,.28*v+.72*(1.-gross),tal);
    v = max(v+schaden,-vInnen);
    float ziegel = smoothstep(HUT_AB-.004,HUT_AB+.004,v);
    // Bruchkante: Der Putz ist zwei Zentimeter stark. Aussen eine helle Lippe, innen der Schatten, den sie von oben wirft.
    float lippe = smoothstep(HUT_AB-.030,HUT_AB-.006,v)*(1.-ziegel), wurf = ziegel*(1.-smoothstep(0.,.05,hutV(vec2(laengs,vHut.y+.022),h+.022)+schaden-HUT_AB));
    diffuseColor.rgb *= 1.+.32*lippe;
    vec2 zf = vec2(fract(zq)*.26,fract(vHut.y/.083)*.083); float stein = smoothstep(0.,.012,min(min(zf.x,.26-zf.x),min(zf.y,.083-zf.y))-.004), zt = hutH(vec2(floor(zq),reihe));
    stein *= mix(1.,smoothstep(.0,.013,min(zf.y,.083-zf.y)-.005*fein),tal);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(.19,.172,.145),vec3(.070,.061,.049),tal), mix(vec3(.150,.062,.042),vec3(.255,.118,.076),zt)*(.75+.5*fein)*(1.-tal*(.12+.32*fahne)), stein)*(1.-.62*wurf)*(.62+.5*gross), ziegel);
    float moos = smoothstep(.55,-.25,h-.5*(fein-.5))*smoothstep(.35,.65,hutN(vec2(laengs*1.7,vHut.y*1.3)+21.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.070,.080,.034)*(.7+.6*fein), moos*.72);
    diffuseColor.rgb *= mix(1.,.62,smoothstep(.12,-.12,h));
    if (vInnen > .5) diffuseColor.rgb = mix(vec3(.085,.088,.078),vec3(.13,.128,.112),gross); }`, VERLUST);
/** Biberschwanzdach mit Moospolstern, die an der Traufe und auf der feuchten Seite dichter sitzen. */
const dachstoff = (traufe: number, sued: number) => mitLage(new THREE.MeshStandardMaterial({ map: karte('roof_tiles_14-Diffuse', true), normalMap: karte('roof_tiles_14-nor_gl'), roughness: .86, color: new THREE.Color(.60, .40, .36), side: THREE.DoubleSide }), 'wehr-huette-dach-1786', /* glsl */`
  { float gross = hutN(vHut.xz*.9+5.), mittel = hutN(vHut.xz*3.1), fein = hutN(vHut.xz*11.); diffuseColor.rgb *= .70+.5*gross;
    float rand = max(1.-smoothstep(0.,.30,vHut.y-${traufe.toFixed(2)}), smoothstep(${(sued - .75).toFixed(2)},${sued.toFixed(2)},vHut.z)), moos = smoothstep(.635,.675,gross*.44+mittel*.30+fein*.16+hutN(vHut.xz*27.)*.10+.115*rand); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.055,.066,.020),vec3(.155,.165,.050),fein), moos*.9);
    float russ = smoothstep(.45,.75,hutN(vHut.xz*vec2(.5,2.3)+13.)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.55,.52,.50), russ*.6*(1.-moos)); }`);
/** Blinde Scheiben: am Rand verstaubt, in der Mitte sieht man hinein. */
function glasstoff() {
  const m = new THREE.MeshStandardMaterial({ color: '#39423f', roughness: .22, transparent: true, depthWrite: false }); return mitLage(m, 'wehr-huette-glas-1786', /* glsl */`
  { float staub = hutN(vHut.zy*vec2(3.1,2.3))*.6+hutN(vHut.zy*9.)*.4; diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.30,.29,.24),staub*.7); diffuseColor.a = .16+.34*smoothstep(.45,.85,staub); }`);
}
const flaeche = (b: number, h: number, male: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = b; c.height = h; male(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function schilderbogen(texte: Wehrtexte) {
  const B = 1536, H = 1024; return flaeche(B, H, c => {
    for (const [feld, male] of [[BOGEN.tafel, (b, h) => blechtafel(c, b, h, texte.tafel)], [BOGEN.zaehlung, (b, h) => fischzaehlung(c, b, h, texte.zaehlung)]] as [readonly [number, number, number, number], (b: number, h: number) => void][]) { c.save(); c.translate(feld[0] * B, feld[1] * H); c.beginPath(); c.rect(0, 0, feld[2] * B, feld[3] * H); c.clip(); male(feld[2] * B, feld[3] * H); c.restore(); }
    // Die Welle schneidet Löcher in ihren Grund und braucht deshalb ein eigenes Blatt.
    const w = document.createElement('canvas'), [u, v, b, h] = BOGEN.welle; w.width = Math.round(b * B); w.height = Math.round(h * H); firmenwelle(w.getContext('2d')!, w.width, w.height); c.drawImage(w, u * B, v * H);
  });
}

export function Wehrhuettenbild({ huette, spiegel, traufe, texte, zeilen }: { huette: Wehrhuette; spiegel: number; traufe: number; texte: Wehrtexte; /** Meldung hinter dem Fenster, leer vor dem Sieg. */ zeilen: readonly string[] }) {
  const gruppe = useMemo(() => {
    const g = new THREE.Group(); g.name = 'Schieberhaus klein';
    const bogen = schilderbogen(texte);
    const netze: [string, THREE.BufferGeometry, THREE.MeshStandardMaterial, boolean][] = [
      ['Putz', huette.putz, putzstoff(spiegel, traufe, huette.mitte, huette.fuss, huette.sued), true], ['Dach', huette.dach, dachstoff(traufe, huette.sued), true], ['Kleinteile', huette.teile, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), true],
      ['Schilder', huette.schilder, new THREE.MeshStandardMaterial({ map: bogen, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .72, color: '#b9b2a2' }), false], ['Glas', huette.glas, glasstoff(), false]];
    for (const [name, geo, stoff, schatten] of netze) { const n = new THREE.Mesh(geo, stoff); n.name = `Schieberhaus ${name}`; n.castShadow = schatten; n.receiveShadow = true; n.matrixAutoUpdate = false; if (name === 'Glas') n.renderOrder = 2; g.add(n); }
    return g;
  }, [huette, spiegel, traufe, texte]);
  useEffect(() => () => { for (const n of gruppe.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) { n.geometry.dispose(); n.material.map?.dispose(); n.material.normalMap?.dispose(); n.material.dispose(); } }, [gruppe]);
  const meldung = zeilen.join('\n');
  // Bildschirm und Leuchtdioden leuchten kühl weiss, damit die einzige Signalfarbe dem Befall bleibt.
  const anzeige = useMemo(() => {
    const [B, H] = ANZEIGEBLATT, h = BILDFELD[3] * H, texte = meldung ? meldung.split('\n') : [], t = flaeche(B, H, c => { c.save(); c.beginPath(); c.rect(0, 0, B, h); c.clip(); bestandsanzeige(c, B, h, texte); c.restore(); c.translate(0, h); leuchtdioden(c, B, H - h, !!meldung); });
    const n = new THREE.Mesh(huette.anzeige, new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#e8f4fa', emissiveIntensity: 1.2, roughness: .35 })); n.name = 'Schieberhaus Anzeige'; n.matrixAutoUpdate = false; return n;
  }, [huette, meldung]);
  useEffect(() => () => { anzeige.material.map?.dispose(); anzeige.material.dispose(); }, [anzeige]);
  return <><primitive object={gruppe} /><primitive object={anzeige} /></>;
}
