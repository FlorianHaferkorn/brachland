/** D1822, D1823 · Haarfarbe, Jackenstoff und Leinentasche der neu geschneiderten Brachgängerin (`?gangkleid=1`). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Document, Primitive } from '@gltf-transform/core';
import sharp from 'sharp';
import * as T from 'three';
import { FIGUR } from '../src/figur/werte.js';
import { Figurlaufzeit } from '../src/data/schema.js';
import { lagenShader } from '../src/spieler/lagenstoff.js';
import { gestaltPfad, haarbraun } from '../src/spieler/held.js';
// @ts-expect-error Werkzeug ohne Typen
import { bereit, io } from '../tools/schneiderei/einkleiden.mjs';
// @ts-expect-error Werkzeug ohne Typen
import { bruchprobe, abriebort, BEREICHE, KANTE, RUHIG, lichtort, lichtfaktor, feinprobe, lehmort } from '../tools/schneiderei/gaengerabrieb.mjs';

const W = { koerper: 'w', kleid: 'waldlaeufer' } as const, NEU = process.env.GANGKLEID ?? 'public' + gestaltPfad(W, true);
await bereit;
const lade = async (datei: string): Promise<Primitive> => ((await io.read(datei)) as Document).getRoot().listMeshes().flatMap(m => m.listPrimitives()).find(p => p.getAttribute('_SAUM'))!;

test('D1822: Ihr Braun wechselt nur bei ihr und nur mit dem Schalter', () => {
  const sie = { koerper: 'w', haarfarbe: '#423325' } as const;
  assert.equal(haarbraun(sie, true), '#4f3927'); assert.equal(haarbraun(sie, false), '#423325');
  assert.equal(haarbraun({ ...sie, koerper: 'm' }, true), '#423325'); assert.equal(haarbraun({ ...sie, eigen: 'w-magd' }, true), '#423325'); assert.equal(haarbraun({ ...sie, haarfarbe: '#c9a36a' }, true), '#c9a36a', 'Gewählte Farben bleiben');
});

test('D1823: Die Plätze auf der Abriebkarte überlappen nicht', () => {
  const k = BEREICHE.map(({ wo, platz }: { wo: number[]; platz: number[] }) => [platz[0]!, platz[1]!, platz[0]! + (wo[2]! - wo[0]!) * platz[2]!, platz[1]! + (wo[3]! - wo[1]!) * platz[2]!]);
  k.forEach((a: number[], i: number) => { assert(a[2]! <= KANTE && a[3]! <= KANTE, 'Platz ' + i + ' ragt hinaus'); for (const b of k.slice(i + 1)) assert(a[2]! <= b[0]! || b[2]! <= a[0]! || a[3]! <= b[1]! || b[3]! <= a[1]!, 'Platz ' + i + ' überlappt'); });
});

test('D1823: Nur Jacke und Schulterbesatz tragen den Abrieb, Tasche und Hose nicht', async () => {
  const p = await lade(NEU), U = p.getAttribute('TEXCOORD_0')!, V = p.getAttribute('TEXCOORD_1')!, L = p.getAttribute('_LAGE')!; let drauf = 0, jacke = 0;
  for (let i = 0; i < L.getCount(); i++) { const lage = Math.floor(L.getScalar(i) + .5), v = V.getElement(i, []), soll = lage ? RUHIG : abriebort(...(U.getElement(i, []).map(x => x * .15) as [number, number]));
    assert(Math.hypot(v[0]! - soll[0], v[1]! - soll[1]) < .003, `Ecke ${i}, Lage ${lage}`); if (!lage) { jacke++; if (soll !== RUHIG) drauf++; } }
  assert(drauf / jacke > .7, `nur ${(100 * drauf / jacke).toFixed(0)} % der Jacke auf der Karte`);
});

/** D1825: Die erste Karte trug die Faltenschatten der Studie. Auf anderen Falten sahen sie wie Brandflecken aus. */
test('D1825: Die Abriebkarte trägt nur Abrieb an Kanten, kein Licht und keinen Schatten', async () => {
  const m = (await lade(NEU)).getMaterial()!; assert.deepEqual(m.getExtras(), { abrieb: true });
  const { data, info } = await sharp(m.getOcclusionTexture()!.getImage()!).removeAlpha().raw().toBuffer({ resolveWithObject: true }); assert.equal(info.width, KANTE);
  const feld = (x0: number, y0: number, x1: number, y1: number) => { let s = 0, q = 0, n = 0, tief = 9; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = (data[3 * (y * KANTE + x)]! / 127.5) ** 2; s += v; q += v * v; n++; tief = Math.min(tief, v); } const mittel = s / n; return { mittel, streu: Math.sqrt(Math.max(0, q / n - mittel ** 2)) / mittel, tief }; };
  const { wo, platz } = BEREICHE[0] as { wo: number[]; platz: number[] }, [x, y] = [platz[0]!, platz[1]!], [b, h] = [(wo[2]! - wo[0]!) * platz[2]!, (wo[3]! - wo[1]!) * platz[2]!], an = (u: number, v: number) => [Math.round(x + u * b), Math.round(y + v * h)] as const;
  const mitte = feld(...an(.1, .15), ...an(.4, .6)), rand = feld(817, 30, 825, 260), alles = feld(...an(0, 0), ...an(1, 1)); // `rand`: beide Reihen um u = π · 0,17 m.
  assert(mitte.streu < .08, 'Ruhige Fläche fleckig: ' + mitte.streu.toFixed(3)); assert(mitte.mittel > .95 && mitte.mittel < 1.1, 'Mittel ' + mitte.mittel.toFixed(2));
  assert(alles.tief > .7, /* knapp unter 1 schwingt nur die Bildverdichtung */ 'Dunkle Stelle in der Karte: ' + alles.tief.toFixed(2)); assert(rand.mittel > mitte.mittel + .04, `Naht ${rand.mittel.toFixed(2)}, Fläche ${mitte.mittel.toFixed(2)}`);
  const r = Math.floor(RUHIG[0] * KANTE); assert(Math.abs(data[3 * (r * KANTE + r)]! - 128) <= 2, 'Ruhiger Punkt ist neutral');
});

test('D1836: Gewebte Einsätze sitzen im Jackennetz, die mittlere Doppelnaht hat zwei Grate', async () => {
  const p = await lade(NEU), u = p.getAttribute('TEXCOORD_0')!, l = p.getAttribute('_LAGE')!, s = p.getAttribute('_SAUM')!;
  const ort = p.getAttribute('POSITION')!, teile = new Set<number>();
  for (let i = 0; i < u.getCount(); i++) {
    assert.notEqual(Math.round(l.getScalar(i)), 6, 'alter Kragen im Netz');
    if (l.getScalar(i) || Math.abs(u.getElement(i, [])[0]! * .15 - 2) > .1) continue;
    assert.equal(s.getScalar(i), 1, 'Flicken sitzt vor der Jacke');
    teile.add(ort.getElement(i, [])[1]! > 1.2 ? 1 : 0);
  }
  assert.equal(teile.size, 2, 'Ellenbogen oder Rücken fehlt');
  // G150, Nahansicht links und Rückansicht. Der Beleg gehört zum
  // Kapuzenblatt, unter dem Zwirn bleibt der grüne Grund.
  const farbe = p.getAttribute('COLOR_0')!, belege = new Set<number>();
  let grueneMitte = 0;
  for (let i = 0; i < u.getCount(); i++) {
    if (l.getScalar(i)) continue;
    const [x, y] = u.getElement(i, []).map(a => a * .15) as [number, number];
    const [rot, gruen] = farbe.getElement(i, [0, 0, 0] as [number, number, number]);
    if (Math.abs(x - 5.157) < .001) {
      assert(gruen > rot, 'Durchgehendes braunes Band auf der Mittelnaht');
      grueneMitte++;
    }
    const a = Math.abs(x - 4.5);
    if (a > .17 && a < .31 && y < .019 && rot > gruen) belege.add(Math.sign(x - 4.5));
  }
  assert(grueneMitte > 0, 'Mittelnaht fehlt');
  assert.equal(belege.size, 2, 'Braunes Futter muss auf beiden Halsseiten stehen');
  const karte = await sharp(p.getMaterial()!.getOcclusionTexture()!.getImage()!).removeAlpha().raw().toBuffer();
  // 15-nah, Kapuzensteg. Zwei erhabene Reihen, dazwischen
  // bleibt der aufgescheuerte Steg frei vom Garn.
  const [steg,v]=abriebort(5.157,.05);
  const x=Math.round(steg*KANTE), y=Math.round(v*KANTE);
  const profil=(dx:number,c:number)=>Array.from({length:100},(_,j)=>
    karte[3*((y+j)*KANTE+x+dx)+c]!).reduce((a,b)=>a+b)/100;
  const reihen=[-1,1].map(v=>[2,3,4,5].map(i=>i*v).sort((a,b)=>profil(b,0)-profil(a,0))[0]!);
  const abstand=(reihen[1]-reihen[0])/1.1;
  assert(Math.abs(abstand-6)<1,'Reihenabstand in mm '+abstand);
  for(const d of reihen){
    assert(profil(d,0)>profil(0,0)+20,'Zwirn fehlt');
    // Bei 0,55 Texel Garnbreite kann das Maximum auf einer der
    // Flanken liegen. Beide Neigungen müssen den Nullwert kreuzen.
    const flanken=[-1,0,1].map(k=>profil(d+k,1));
    assert(Math.min(...flanken)<121 && Math.max(...flanken)>135,'Kein Grat unter dem Zwirn');
  }
  assert(Math.abs(profil(0,0)-128)<2,'Alte Mittelreihe auf dem Steg');
});

test('D1839: vier Steuernetze mit Ankern und freien Kanten in der gepackten Kleidung', async () => {
  const dokument: Document = await io.read(NEU);
  const netz = dokument.getRoot().listMeshes().find(m => m.listPrimitives()[0]?.getAttribute('_SAUM'))!;
  const p = netz.listPrimitives()[0]!, id = p.getAttribute('_STUECK')!, ort = p.getAttribute('_STEUER')!;
  const { stuecke, netze } = netz.getExtras() as {
    stuecke: string[], netze: { id: number, punkte: number[][], dreiecke: number[][], fest: number[] }[]
  };
  assert.deepEqual(netze.map(n => stuecke[n.id]), ['Feldjacke', 'Schultertuch', 'Kapuzensack', 'Hemdschoss']);
  assert.equal(id.getCount(), p.getAttribute('POSITION')!.getCount());
  assert.equal(ort.getCount(), id.getCount());
  for (const n of netze) {
    const z = n.punkte.length;
    assert(z >= 80 && z <= 250 && n.fest.length > 0 && n.fest.length < z);
    assert(n.punkte.every(q => q.length === 3 && q.every(Number.isInteger)));
    assert(new Set(n.dreiecke.flat()).size === z);
    assert(n.dreiecke.every(q => new Set(q).size === 3 && q.every(i => i >= 0 && i < z)));
    assert(n.fest.every(i => i >= 0 && i < z));
  }
  for (let i=0; i<id.getCount(); i++) {
    assert(stuecke[id.getScalar(i)]);
    const j = ort.getScalar(i);
    if (j !== 255) assert(j < (netze.find(n => n.id === id.getScalar(i))?.punkte.length ?? 0));
  }
});

test('D1841: Scanwahl, Glanzzonen und trockener Lehm sind in der gepackten Figur enthalten', async () => {
  const dokument: Document = await io.read(NEU);
  const netz = dokument.getRoot().listMeshes().find(m => m.listPrimitives()[0]?.getAttribute('_GEWEBE'))!;
  const p = netz.listPrimitives()[0]!, g = p.getAttribute('_GEWEBE')!, id = p.getAttribute('_STUECK')!;
  const teile = netz.getExtras().stuecke as string[];
  const erwartet = new Map<string, number>([
    ['Strickpullover',1], ['Rippbund',2], ['Buendchen',2], ['Hemdschoss',3], ['Hose',4],
    ['Female_Ranger_Feet',5], ['Schultertuch',9], ['Kapuzensack',9], ['Riemen',11], ['Knoepfe',8], ['Schnallen',8],
    ['BL_Taschenklappe/Brachland · Wollköper',12], ['BL_Taschenklappe/Brachland · gewalktes Leder',12],
  ]);
  const da = new Set<string>(), fett = new Set<string>();
  const stelle = p.getAttribute('POSITION')!;
  let arm = 0, ruecken = 0;
  for (let i=0; i<id.getCount(); i++) {
    const name=teile[id.getScalar(i)], [lage,glanz,,hoehe]=g.getElement(i,[0,0,0,0] as [number,number,number,number]);
    if (erwartet.has(name)) {
      assert.equal(lage,erwartet.get(name),name);
      da.add(name);
    }
    if (lage===10) {
      const [x,y]=stelle.getElement(i,[0,0,0] as [number,number,number]);
      if (y>1.1) { assert(x<0,'Flicken am rechten Ellenbogen'); arm++; }
      else ruecken++;
    }
    if (glanz>128) fett.add(name);
    if (hoehe>0) assert(lage===4 || name==='Female_Ranger_Feet');
  }
  assert.equal(da.size,erwartet.size);
  assert(arm>0 && ruecken>0);
  assert(fett.has('Belege') && fett.has('Tasche1'));
  const material = p.getMaterial()!;
  for (const t of [material.getBaseColorTexture(), material.getNormalTexture(), material.getMetallicRoughnessTexture()]) {
    const [b,h]=t!.getSize()!;
    assert.equal(h,13*b);
  }
  const {data, info}=await sharp(material.getMetallicRoughnessTexture()!.getImage()!).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const b=info.width;
  const tropfen=(a:number,z:number)=>{
    let n=0;
    for(let i=(6*b+a)*b; i<(6*b+z)*b; i++) if(data[3*i]>48) n++;
    return n;
  };
  assert(tropfen(75,135)>tropfen(385,445) && tropfen(385,445)>0,'Spritzdichte vom Saum zum Knie');
  assert.equal(tropfen(470,510),0,'Lehm oberhalb des Knies');
});

test('D1841: Nur der neue Stapel blendet Fäden und Einzelstiche nach Bildgröße aus', () => {
  const dokument = Object.getOwnPropertyDescriptor(globalThis,'document');
  const stift = { drawImage() {}, getImageData: () => ({data:new Uint8Array(4*13)}) };
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>stift})}});
  try {
    for (const lagen of [9,13]) {
      const bild = () => new T.Texture({width:1,height:lagen} as HTMLImageElement);
      const mat = new T.MeshStandardMaterial({map:bild(),normalMap:bild(),roughnessMap:bild(),aoMap:bild()});
      if(lagen===13) {
        mat.emissiveMap=bild();
        mat.emissiveMap.name='Feinfall';
        mat.emissiveMap.colorSpace=T.SRGBColorSpace;
      }
      mat.userData.abrieb = true;
      lagenShader(mat,lagen===13,lagen===13);
      const sh = { vertexShader:T.ShaderLib.standard.vertexShader, fragmentShader:T.ShaderLib.standard.fragmentShader,
        uniforms:{} } as Parameters<T.Material['onBeforeCompile']>[0];
      mat.onBeforeCompile(sh, {} as T.WebGLRenderer);
      assert.equal(sh.vertexShader.includes('vGewebe = _gewebe'),lagen===13);
      assert.equal(sh.vertexShader.includes('attribute vec4 _schoss'),lagen===13);
      assert.equal(sh.vertexShader.includes('_schoss.zw*uSchoss.y'),lagen===13);
      assert.equal(sh.vertexShader.includes('_sprint_r.xyz*uSprint.y'),lagen===13);
      assert.equal(sh.fragmentShader.includes('karte.xy *= fein'),lagen===13);
      assert(!sh.fragmentShader.includes('breite / schritt'),'Keine erzwungene volle Stichlänge');
      assert.equal(sh.fragmentShader.includes('naht.gb'),lagen===13);
      assert.match(sh.fragmentShader,lagen===13 ? /float deck = max\(0\.,\(255\.\*naht\.r-128\.\)\/127\./ : /vec4 fall = /);
      assert.equal(sh.fragmentShader.includes('texture2D(emissiveMap,vBruch.xy)'),lagen===13);
      assert.equal(sh.vertexShader.includes('attribute vec4 _profil'),lagen===13);
      assert.equal(sh.fragmentShader.includes('seitmass'),lagen===13);
      // D1845: Fransen sind deckend und hart beschnitten. Eine Teildeckung zeichnet den Saum im Spiel weiß.
      assert(!mat.transparent && !mat.alphaToCoverage && mat.blending===T.NormalBlending);
      if(lagen===13) {
        assert(sh.fragmentShader.includes('if(loch || (franse && deckung<0.5)) discard;'));
        assert(sh.fragmentShader.includes('gl_FragColor.a=1.0;'));
        for(const quelle of [sh.vertexShader,sh.fragmentShader]) assert(quelle.includes('centroid varying vec4 vSaumfaden'));
        assert(!sh.fragmentShader.includes('directionalLights['),'Kein unverschattetes Sonnenlicht in der Kniekehle');
        assert(sh.fragmentShader.includes('indirectDiffuse*=max(1.0,soll/max(ist,0.000001))'));
      } else {
        assert(!sh.fragmentShader.includes('gl_FragColor.a='));
      }
      assert(!sh.fragmentShader.includes('indirectDiffuse+=diffuseColor.rgb'));
      for(const begriff of ['normal=nonPerturbedNormal','0.5*RECIPROCAL_PI*stoffhell','0.25*netz','0.79*1.18'])
        assert.equal(sh.fragmentShader.includes(begriff),lagen===13,begriff);
      for(const begriff of ['bool horn','float messing','1.-naht.a','dFdx(knick)','float kontakt','vec3(1.38,1.46,1.63)','vec3(1.26,1.36,1.46)','vec3(1.13,1.17,1.19)','vec3(.72,.69,.69)','vec3(1.17,1.21,1.26)','vec3 ritz','vec3(1.18,1.23,1.28)','vec3(1.17,1.23,1.26)','vec3(1.12,1.11,1.14)','vec3(1.,1.03,1.07)','1.4*hell/dot(garn,STOFFLUM)','bueschel*bueschel','randfaser*(1.0-min','vec3(.81,.77,.74)','vec3(.83,.79,.77)','0.39+0.65*griff','mix(grob,probe,nah)','float fadenende','150.0/50.0','mix(0.90,0.75','uniform vec4 uStoffschatten','abs(bahn.x-751.2)<1.3 && bahn.y<15.0','directSpecular *= .5','clamp(stoffrau.g,.85,1.)','1.-smoothstep(.95,1.32,bildpunkt)'])
        assert.equal(sh.fragmentShader.includes(begriff),lagen===13,begriff);
      assert.equal(sh.fragmentShader.includes('mm*ortbreite'),lagen===13);
      if(lagen===13) assert.equal(mat.emissiveMap!.colorSpace,T.NoColorSpace);
      assert.doesNotMatch(sh.fragmentShader,/\S[^\n]*#(?:define|include|if|endif)\b/);
    }
  } finally {
    if (dokument) Object.defineProperty(globalThis,'document',dokument);
    else Reflect.deleteProperty(globalThis,'document');
  }
});

test('D1845: Faltenbahnen, Schoßweite und unabhängige Bindung der Umhängetasche', async () => {
  const { GLIEDER, gangstand, missStandbreiten } = await import('../tools/mess/gliedmass.js');
  const { scene } = await gangstand(NEU,'Auf_Stand');
  const m = scene.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
  const { _stueck, _falte, _gewebe, skinWeight, skinIndex, uv } = m.geometry.attributes;
  const linien = GLIEDER.brachgaengerin.schulter!.falten;
  for (const [teil,min] of Object.entries({Jacke:40,Hose:30,Hemd:12,Tuch:10})) {
    assert(linien[teil].length>=min);
    for(const l of linien[teil]) assert(l.length===9 && l[6]>0 && l[7]>0);
  }
  for(const z of missStandbreiten(scene,true)) {
    if(z.zeile===220 || z.zeile===250) assert(Math.abs(z.ist-(z.zeile===220?376:416))<=20, String(z.ist));
  }
  const tasche:T.Vector3[]=[], arm:T.Vector3[]=[];
  for(let i=0;i<_stueck.count;i++){
    const name=m.userData.stuecke[_stueck.getX(i)];
    if(/^(Feldjacke|Schultertuch|Hose|Hemdschoss|Kapuzensack)$/.test(name)) assert.equal(_falte.getW(i),1);
    if(/^(Riemen|Schnallen|BL_|Deckenrolle)/.test(name)) for(let j=0;j<4;j++) {
      if(skinWeight.getComponent(i,j)>0) assert.match(m.skeleton.bones[skinIndex.getComponent(i,j)].name,/^(pelvis|spine_\d+)$/);
    }
    const ort=()=>m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld);
    if(_gewebe.getX(i)===12) tasche.push(ort());
    if(name==='Feldjacke' && uv.getX(i)*.15>.7) arm.push(ort());
  }
  assert(tasche.length && arm.length);
  for (const p of tasche) for (const q of arm) assert(p.distanceToSquared(q)>=.015**2);
});

test('D1845: Vier Kartenorte folgen dem getragenen Stoff nach Maßanpassung und Unterarmdrall', async () => {
  const { gangstand } = await import('../tools/mess/gliedmass.js');
  const { scene } = await gangstand(NEU,'Auf_Stand');
  const m = scene.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
  const { _stueck, _falte, _profil, uv, _saum } = m.geometry.attributes;
  const mitte = scene.getObjectByName('upperarm_l')!.getWorldPosition(new T.Vector3())
    .lerp(scene.getObjectByName('upperarm_r')!.getWorldPosition(new T.Vector3()),.5);
  const links=new Set<string>(), rechts=new Set<string>(), ort=new T.Vector3();
  let naht=0;
  for(let i=0;i<_stueck.count;i++){
    const name=m.userData.stuecke[_stueck.getX(i)];
    if(name==='Hosennaht') { assert.equal(_saum.getX(i),0); naht++; }
    if(!/^(Feldjacke|Schultertuch|Hose|Hemdschoss|Kapuzensack)$/.test(name)) continue;
    const teil=name==='Feldjacke' && uv.getX(i)*.15>.7 ? 'Ärmel' : name;
    if(_profil.getY(i)>64) rechts.add(teil);
    if(_profil.getY(i)<-64) links.add(teil);
    m.getVertexPosition(i,ort).applyMatrix4(m.matrixWorld);
    const x=mitte.x+(168-1024*_falte.getX(i))/500, y=1.618-1024*_falte.getY(i)/680;
    const z=.058+(424-_profil.getX(i)/8)/470;
    // 7 mm Hub und 1 mm Reserve für die Packung aller vier Gewichte.
    const d=Math.hypot(x-ort.x,y-ort.y,z-ort.z);
    assert(d<.008,teil+' '+i+' Versatz in mm '+d*1000);
  }
  assert(naht>0);
  for(const teil of ['Ärmel','Hose','Kapuzensack']) assert(links.has(teil)&&rechts.has(teil),teil);
});

test('D1845: Die belastete Seitenbahn bleibt im aufgenommenen Lauf vom Unterarm frei', async () => {
  const { gangstand, missAermelkontakt, stelleGangarme } = await import('../tools/mess/gliedmass.js');
  const { scene, clips } = await gangstand(NEU,'Auf_Lauf');
  const mixer = new T.AnimationMixer(scene), clip = clips.find(c=>c.name==='Auf_Lauf')!;
  // Die frühere Engstelle bei 0,42 s zusätzlich zu den zwölf Phasen aus D1839.
  for(const t of [.42,...Array.from({length:12},(_,i)=>i*clip.duration/12)]) {
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    mixer.setTime(t);
    stelleGangarme(scene,'Auf_Lauf');
    const {links,rechts}=missAermelkontakt(scene);
    for(const seite of ['l','r']) {
      const bahn=scene.getObjectByName('spine_02_seitenbahn_'+seite)!;
      const brust=scene.getObjectByName('spine_02')!;
      const weg=new T.Vector3().setFromMatrixPosition(bahn.matrixWorld)
        .distanceTo(new T.Vector3().setFromMatrixPosition(brust.matrixWorld));
      assert(weg<=.04101, t+' s, Stauchung in m '+weg);
    }
    assert(Math.max(links,rechts)<=5, t+' s, Durchtritt in mm '+links+' / '+rechts);
  }
});

test('D1845: Register der 22 Lichtproben und Projektion wie in heldbild', async () => {
  const { GLIEDER }=await import('../tools/mess/gliedmass.js');
  const licht=GLIEDER.brachgaengerin.schulter!.licht;
  assert.equal(licht.length,22);
  for(const hinten of [0,1]) {
    const d=Math.hypot(5,.1);
    const kamera=new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(1.95/(2*d))),1280/2200,.01,100);
    kamera.position.set(0,1,hinten?5:-5);
    kamera.lookAt(0,.9,0);
    kamera.updateMatrixWorld();
    for(const [name,h,x,y,r,g,b] of licht) {
      if(h!==hinten) continue;
      const p=new T.Vector3(x/640-1,1-y/1100,0).unproject(kamera);
      const [u,v]=lichtort(...p.toArray(),h);
      assert(Math.hypot(x-u,y-v)<.001,name);
      const teil=name.startsWith('Rumpf') || name.startsWith('Ärmel')?'Feldjacke':
        ({Jackentasche:'Tasche1',Tuch:'Schultertuch',Gurt:'Riemen',Pullover:'Strickpullover',
          Hemd:'Hemdschoss',Stiefel:'Female_Ranger_Feet',Flicken:'Feldjacke',Kapuze:'Kapuzensack',
          Umhängetasche:'BL_Taschenklappe'} as Record<string,string>)[name]??'Hose';
      const ort=name.startsWith('Ärmel')?1:name==='Flicken'?2:0;
      const f=lichtfaktor(licht,teil,ort,[x,y],[x,y],h);
      for(const [i,soll] of [r,g,b].entries()) assert(Math.abs(f[i]/soll-1)<.001,name);
    }
    const a=lehmort(480,1790,hinten,false), b=lehmort(481.125,1788.875,hinten,false);
    assert(Math.abs(b[0]-a[0]-1)<1e-6 && Math.abs(b[1]-a[1]-1)<1e-6);
  }
});

test('D1845: Lichtfaktoren, örtlicher Faltenhub und offener Hemdsaum nach dem Packen',async()=>{
  const { GLIEDER }=await import('../tools/mess/gliedmass.js');
  const { feinprobe:werte }=GLIEDER.brachgaengerin.schulter!;
  const probe=(name:string,u:number,x:number,y:number,r=0,seite=0)=>
    feinprobe(werte,name,u,[x,y],[x,y],r,seite);
  assert.deepEqual(probe('Feldjacke',.1,520,900),[1.03,1.08,1.09,1,2.2]);
  assert.deepEqual(probe('Feldjacke',1,380,790,0,1).slice(0,3),[1,1,1]);
  assert.deepEqual(probe('Hose',0,510,1300),[.9,.96,1,1.2,4]);
  assert.deepEqual(probe('Female_Ranger_Feet',0,480,2010).slice(0,3),[1.4,1.4,1.4]);
  const p=await lade(NEU), profil=p.getAttribute('_PROFIL')!, uv=p.getAttribute('TEXCOORD_0')!, g=p.getAttribute('_GEWEBE')!;
  assert.equal(profil.getElementSize(),4);
  let rand=0,bein=0;
  for(let i=0;i<profil.getCount();i++){
    const [,,hub,fein]=profil.getElement(i,[0,0,0,0] as [number,number,number,number]);
    assert(hub>=80 && hub<=160 && fein>=100 && fein<=400);
    const lage=g.getElement(i,[])[0];
    if(lage===3 && uv.getElement(i,[])[1]>20.1 && hub===160) rand++;
    if(lage===4 && fein===400) bein++;
  }
  assert(rand>20 && bein>20,'Hemdfransen oder obere Köperbahn fehlen');
  const index=p.getIndices()!;
  let saum=false;
  for(let j=0;j<index.getCount();j+=3) {
    const i=index.getScalar(j);
    const frei=g.getElement(i,[])[0]===3 && uv.getElement(i,[])[1]>19;
    assert(!saum || frei,'Deckende Fläche nach dem halbtransparenten Saum');
    saum=frei;
  }
  assert(saum);
});

test('D1845: Freie Kettfäden und Stopfgarn übernehmen den Ton ihrer Unterlage',async()=>{
  const p=await lade(NEU), c=p.getAttribute('COLOR_0')!, uv=p.getAttribute('TEXCOORD_0')!;
  const g=p.getAttribute('_GEWEBE')!, ort=p.getAttribute('POSITION')!;
  const ecken=Array.from({length:c.getCount()},(_,i)=>i);
  const y=(i:number)=>{
    const [r,b,h]=c.getElement(i,[0,0,0] as [number,number,number]);
    return r*.2126+b*.7152+h*.0722;
  };
  const art=(i:number)=>g.getElement(i,[])[0];
  const u=(i:number)=>uv.getElement(i,[])[0], v=(i:number)=>uv.getElement(i,[])[1];
  for(const saum of [true,false]){
    const grund=ecken.filter(i=>saum ? art(i)===3&&v(i)>5&&v(i)<19 : art(i)===10);
    const frei=ecken.filter(i=>art(i)===3&&(saum?v(i)>19:Math.abs(u(i)-5.008)<.009&&v(i)<.1));
    assert(frei.length>100 && grund.length>100);
    const orte=grund.map(i=>new T.Vector3().fromArray(ort.getElement(i,[])));
    for(const i of frei){
      const a=new T.Vector3().fromArray(ort.getElement(i,[]));
      if(saum && v(i)>20.06) a.y+=.012;
      const j=orte.reduce((k,b,l)=>b.distanceToSquared(a)<orte[k].distanceToSquared(a)?l:k,0);
      assert(y(i)*(saum?1:1.18)<=y(grund[j])*(saum?1.3:1.5),'Eckfarbe '+i);
    }
  }
});

test('D1845: Indirektes Licht behält die Leuchtdichte, direkte Sonne den Ton', () => {
  const {ton,sonnenanteil}=Figurlaufzeit.parse(FIGUR).stoffschatten;
  const messung=new T.Vector3(.017,.017,.021), y=new T.Vector3(.2126,.7152,.0722);
  function farbe(anteil:number) {
    const b=messung.clone().multiply(new T.Vector3(...ton).lerp(new T.Vector3(1,1,1),T.MathUtils.smoothstep(anteil,0,sonnenanteil)));
    return b.multiplyScalar(messung.dot(y)/b.dot(y));
  }
  const b=farbe(0);
  assert(b.x/b.z>=1.3 && b.x/b.z<=1.5);
  assert(Math.abs(b.dot(y)-messung.dot(y))<1e-10);
  assert(farbe(1).distanceTo(messung)<1e-10);
});

test('D1845: Das Garn bleibt schmaler als der Abrieb und die Gehfalten haben zwei Flanken', async () => {
  const mat=(await lade(NEU)).getMaterial()!;
  const felder=await bruchprobe(mat.getOcclusionTexture()!.getImage()!);
  assert.equal(felder.length,4);
  for(const [name,texel,mittel,p98] of felder) assert(texel>=7 && mittel>1 && p98>15,name);
  const bild=await sharp(mat.getOcclusionTexture()!.getImage()!).ensureAlpha().raw().toBuffer();
  const [u,v]=abriebort(Math.PI*.17,1.08);
  const x=Math.round(u*KANTE), y=Math.round(v*KANTE);
  const rand=(d:number,j:number)=>255-bild[4*((y+j)*KANTE+x+d)+3]!;
  // 720 Texel/m. Halbe Höhe quer zur Rückenmitte und
  // wechselnder Kontakt entlang der gekräuselten Naht.
  const spur=Array.from({length:80},(_,j)=>j);
  // 16-nah. Die Kräuselung sitzt unter den beiden Garnreihen.
  const reihen=[-3,2];
  for(const d of reihen) {
    const kontakt=spur.map(j=>rand(d,j));
    assert(Math.max(...kontakt)-Math.min(...kontakt)>40);
  }
  // Einzelne querende Knitterbrüche sind kein Teil des Nahtbands.
  const quer=(d:number)=>spur.map((_,j)=>rand(d,j)).sort((a,b)=>a-b)[40]!;
  for(const d of reihen) assert(quer(0)<quer(d)/2, "Dunkler Steg fehlt");
  for(const d of [-14,14]) assert.equal(quer(d),0);
  // Mit jedem Mipschritt bleibt die über beide Reihen
  // integrierte Fadenfläche erhalten. Keine Abschneideschwelle.
  const deckung=Array.from({length:16},(_,i)=>bild[4*(y*KANTE+x-8+i)]!-128);
  const summe=(a:number[])=>a.reduce((s,z)=>s+z,0);
  assert(summe(deckung)>40 && deckung[8]===0);
  for(const n of [2,4,8]){
    const mip=Array.from({length:16/n},(_,j)=>Math.round(summe(deckung.slice(n*j,n*j+n))/n));
    assert(Math.abs(n*summe(mip)-summe(deckung))<=8);
    assert(mip.filter(a=>a>0).length>=2);
  }
  const breite=Array.from({length:25},(_,i)=>quer(i-12)).filter(a=>a>Math.max(...reihen.map(quer))/2).length/.72;
  assert(breite>=5 && breite<=15,'Breite der Scheuerstelle in mm '+breite);
  const {data,info}=await sharp(mat.getNormalTexture()!.getImage()!).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const b=info.width;
  const spann=Array.from({length:Math.round(b*.12)},(_,j)=>
    data[3*((6*b+Math.round(b*.10)+j)*b+Math.round(b*.24))+1]!);
  assert(Math.min(...spann)<100 && Math.max(...spann)>155,'Keine Gehfalten im Grünkanal');
});

test('D1845: Feinfall ist eine einzelne Datenkarte ohne Eigenlicht', async () => {
  const mat=(await lade(NEU)).getMaterial()!, karte=mat.getEmissiveTexture()!;
  assert.equal(karte.getName(),'Feinfall');
  assert.deepEqual(mat.getEmissiveFactor(),[0,0,0]);
  assert.deepEqual(karte.getSize(),[1024,1024]);
  assert.equal((await sharp(karte.getImage()!).metadata()).hasAlpha,false,
    'Der alte Alphakanal mit den hellen Linien muss entfallen');
  const {data}=await sharp(karte.getImage()!).removeAlpha().raw().toBuffer({resolveWithObject:true});
  for(const hinten of [0,512]) {
    const bereich=[0,0,0];
    for(let y=0;y<1024;y++) for(let x=hinten;x<hinten+512;x++) {
      for(let k=0;k<3;k++) if(Math.abs(data[3*(1024*y+x)+k]-128)>10) bereich[k]++;
    }
    assert(bereich.every(n=>n>1000),'Fehlende Flanken oder Verdeckung '+bereich);
  }
  const { GLIEDER }=await import('../tools/mess/gliedmass.js');
  const neu=GLIEDER.brachgaengerin.schulter!.nachlicht;
  assert.deepEqual(Object.keys(neu).map(Number),[5,10,11,14,16,19,20]);
});

test('D1845: Der gepackte Schoß hebt sich auf der Seite des angehobenen Knies',async()=>{
  const {gangstand}=await import('../tools/mess/gliedmass.js');
  const {schosshub,sprinthub}=await import('../src/spieler/lagenstoff.js');
  const {scene,clips}=await gangstand(NEU,'Auf_Stand');
  const m=scene.getObjectByName('Female_Ranger_Feet') as T.SkinnedMesh;
  const hub=schosshub(m.material as T.Material), formen=m.geometry.attributes._schoss;
  const sprint=sprinthub(m.material as T.Material);
  assert.deepEqual(hub.toArray(),[0,0]);
  assert.deepEqual(sprint.toArray(),[0,0]);
  assert.equal(formen.itemSize,4);
  const mixer=new T.AnimationMixer(scene);
  for(const [clip,zeit,links,rechts] of [
    ['Koerper_Laufschritt',.550,38/55,0],['Koerper_Laufschritt',.883,0,38/55],
    ['Koerper_Sprint',.344,1,0],['Koerper_Sprint',.075,0,1]
  ] as const){
    mixer.stopAllAction();
    mixer.clipAction(clips.find(c=>c.name===clip)!).play();
    mixer.setTime(zeit);scene.updateMatrixWorld(true);
    // Auf ganze Grad gerundete Beugung aus den Aufnahmen.
    assert(Math.abs(hub.x-links)<1/55&&Math.abs(hub.y-rechts)<1/55,clip+' '+zeit+' s '+hub.toArray());
    const seite=links?'l':'r', form=m.geometry.attributes['_sprint_'+seite];
    assert.equal(form.itemSize,4);
    if(clip==='Koerper_Sprint'){
      assert(sprint.getComponent(links?0:1)>.7 && sprint.getComponent(links?1:0)===0);
      const bewegt=new Set<string>();
      for(let i=0;i<form.count;i++) if(form.getX(i)||form.getY(i)||form.getZ(i))
        bewegt.add(m.userData.stuecke[m.geometry.attributes._stueck.getX(i)]);
      for(const teil of ['Feldjacke','Hemdschoss','Tasche'+(links?-1:1),'Klappe'+(links?-1:1)]) assert(bewegt.has(teil),teil);
      assert(!bewegt.has('Hose')&&!bewegt.has('Schultertuch'));
    }else assert.deepEqual(sprint.toArray(),[0,0]);
    const k=links?0:2;
    let bewegt=false;
    for(let i=0;i<formen.count;i++){
      if(m.userData.stuecke[m.geometry.attributes._stueck.getX(i)]!=='Hemdschoss') continue;
      if(formen.getComponent(i,k)||formen.getComponent(i,k+1)){bewegt=true;break;}
    }
    assert(bewegt,'Korrektur des Hemds fehlt');
  }
});
