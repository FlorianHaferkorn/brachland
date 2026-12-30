/** D1705–D1708. Näherungen und reale Kacheldreiecke, ohne WebGL. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ShaderLib } from 'three';

Object.defineProperty(globalThis, 'location', {
  value: new URL('http://localhost/?region=oental&weltlook=1&physik=1&bachfein=1'),
});
const { BACHWERTE: plan, bachabfluss, durchlass, schaumspur, speicherSchritt, zufluss } = await import('../src/engine/bachfein.js');
const { BACHFEIN, bachgruppen, bachstand } = await import('../src/spiel/bachfein.js');
const { WETTER } = await import('../src/spiel/wetter.js');
const { WETTERWERTE } = await import('../src/engine/wetter.js');
const { Wildbachplan } = await import('../src/data/schema.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld, baueKachelGeometrie, baueKachelraster, hoeheAufFlaeche, spiegelAufFlaeche } = await import('../src/world/lod.js');
const { baueWasserKachel, zerlegeBaender, WASSER_UEBER_GRUND } = await import('../src/world/baender.js');
const { baueWasserMaterial } = await import('../src/world/bandmaterial.js');
const { bachfilter } = await import('../src/world/bachlicht.js');
const { SPIEGELHIMMEL, REGENDECKE } = await import('../src/world/regenlicht.js');
const { baueFeldwegrelief } = await import('../src/world/feldwegrelief.js');
const { mitWildbach, normalabfluss } = await import('../src/world/wildbach.js');
const { baueNahwasser } = await import('../src/world/wehrwasser.js');
const { baueWasserlot } = await import('../src/world/trittflaeche.js');
const { SCHWIMMEN_AB } = await import('../src/spieler/tempo.js');
const { bachklang } = await import('../src/ton/umwelt.js');

const nahe = (a: number, b: number, e = 1e-8) => assert(Math.abs(a-b) < e, a+' statt '+b);
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const roh = baueHoehenfeld(welt);
const feld = mitWildbach(true, 'oental', welt, { ...roh, feldwegrelief: baueFeldwegrelief(welt,roh) },
  hoeheAufFlaeche, spiegelAufFlaeche, WASSER_UEBER_GRUND);
const bach = feld.wildbach!;
const raster = baueKachelraster(feld);
const kachel = raster.find(k => k.ix === 45 && k.iz === 41)!;
const satz = zerlegeBaender(welt,feld);
const netz = baueWasserKachel(feld,satz,kachel,0)!;
const ort = netz.getAttribute('position'), gang = netz.getAttribute('bachgang'), lauf = netz.getAttribute('wasserlauf');
const profil = netz.getAttribute('bachprofil');
const boden = (x: number,z: number) => hoeheAufFlaeche(feld,x,z);
const lot = baueWasserlot([netz],boden);
const nah = baueNahwasser('oental',feld,raster)!;
const karte = new Map<string, typeof netz | null>(raster.map(k => [k.ix + ':' + k.iz,null]));
const faelle = new Map(karte);
karte.set('45:41',netz);
nah.zeige(karte,faelle);
function wetter(h: number, fest = false) {
  WETTER.stelle(h/24, 500, [], fest);
  WETTER.amOrt(907,672,50);
  return bachstand();
}

test('Nur die Feinrunde aktiviert sechs getrennte Messgruppen', () => {
  assert.equal(Object.keys(BACHFEIN).length,6);
  assert(Object.values(BACHFEIN).every(Boolean));
  for (const p of ['', 'bachlicht=1','bachfein=1&wildbach=0','bachfein=1&region=fahlmoos'])
    assert(Object.values(bachgruppen(new URLSearchParams(p))).every(v => !v));
  for (const k of Object.keys(BACHFEIN)) {
    const gruppen = bachgruppen(new URLSearchParams('bachfein=1&bach'+k+'=0'));
    for (const [name, an] of Object.entries(gruppen)) assert.equal(an,name !== k);
  }
  for (const fein of [{ hubMaxM:.1 },{ absorptionProM:[.1,.2,.3] },{ gebietKm2:0 }])
    assert(!Wildbachplan.safeParse({ ...plan, fein: { ...plan.fein,...fein } }).success);
});

test('Beer-Lambert bei 1 cm und 50 cm Tiefe, doppelter senkrechter Weg, Schluff, Himmel', () => {
  assert.deepEqual(durchlass(0,0),[1,1,1]);
  assert(durchlass(.02,0).every(t => t > .99));
  const [r,g,b] = durchlass(1,0);
  assert(r < g && g < b);
  nahe(r,Math.exp(-.48)); nahe(g,Math.exp(-.205)); nahe(b,Math.exp(-.165));
  for (const [i,t] of durchlass(1,1).entries()) nahe(t,durchlass(1,0)[i]*Math.exp(-1.65));
  const filter = bachfilter(netz)!;
  assert(filter.geometry.getAttribute('position').count > 0);
  assert(!bachfilter(baueWasserKachel(feld,satz,kachel,1)!));
  const m = baueWasserMaterial(false,false,'band');
  const sh = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(sh,null!);
  assert.equal(sh.uniforms.uBachZenit.value,SPIEGELHIMMEL.zenit);
  assert.equal(sh.uniforms.uBachHorizont.value,SPIEGELHIMMEL.horizont);
  assert.equal(sh.uniforms.uBachDecke,REGENDECKE);
  assert.match(sh.fragmentShader,/mix\(radiance,decke\*envMapIntensity,uBachDecke\)/);
  assert.match(sh.fragmentShader,/exp\(-verlust\*lichtweg\)/);
  assert.match(filter.material.fragmentShader,/vec3\(0.315000,0.040000,0.\)/);
  for (const shader of [sh.vertexShader,filter.material.vertexShader])
    assert.match(shader,/transformed.y \+= uBachHub \* bachgang.x/);
  assert.equal(sh.uniforms.uBachHub,filter.material.uniforms.uBachHub);
  assert.match(sh.vertexShader,/exp\(\(uv.y-vBand.y\)/);
  assert.match(sh.fragmentShader,/fracht = vBachgang.y/);
  assert.match(sh.fragmentShader,/smoothstep\(.18,.95,kamm\)\*exp/);
  filter.geometry.dispose(); filter.material.dispose(); m.dispose();
});

test('Einzugsgebiet, Verzögerung, rascher Anstieg, langsamer Auslauf und Manning-Grenze', () => {
  const tau = WETTERWERTE.wasser.laufzeitH;
  const puls = (h: number) => zufluss(t => t >= 0 && t < 12 ? 1 : 0,h+tau);
  nahe(puls(0),0);
  const ende = puls(12);
  nahe(ende,plan.fein.gebietKm2*.3/3.6,.0001);
  assert(puls(1) < puls(3) && puls(3) < ende && puls(13) > puls(15));
  // Auf 90 % in weniger Zeit als zurück auf 10 %.
  assert(puls(4.5) > .9*ende && puls(16.5) > .1*ende);
  nahe(speicherSchritt(1.8,0,1),.9);
  const basis = bachabfluss(0), voll = bachabfluss(100);
  nahe(voll.hub,.08);
  nahe(voll.q,1.49411927);
  const d = normalabfluss(plan.abfluss,plan.beckenbreite,plan.beckengefaelle).tiefe;
  nahe((d+voll.hub)*plan.beckenbreite*voll.tempo,voll.q);
  assert(voll.tempo > basis.tempo && voll.truebung > basis.truebung && voll.welle > basis.welle);
  const erster = wetter(12);
  assert(erster.hub > wetter(9.6).hub && wetter(14).hub > erster.hub);
  assert.deepEqual(wetter(12),erster);
  assert.deepEqual(wetter(12,true),basis);
});

test('Schaum aus den Scharten, Reisephase bei Mehrabfluss, Abklingen und brechende Kämme', () => {
  const tau = plan.schaumSekunden, hoch = bachabfluss(1);
  const a = schaumspur(0,17,1,1), b = schaumspur(tau,17+tau,1,1);
  nahe(a.phase,b.phase); nahe(b.rest,1/Math.E);
  nahe(schaumspur(tau,17+tau/hoch.tempoFaktor,hoch.tempoFaktor,1).phase,a.phase);
  nahe(schaumspur(tau,4,1,0).rest,0);
  let spalt = 0, quelle = 0, vor = 0, nach = 0;
  const uv = netz.getAttribute('uv'), wirbel = netz.getAttribute('bachwirbel');
  for (let i=0; i<ort.count; i++) {
    if (lauf.getW(i)<6) continue;
    if (!wirbel.getW(i)) nahe(gang.getY(i),0);
    if (lauf.getW(i)===6 && Math.abs(uv.getX(i))<.8) {
      if (gang.getY(i)>0) quelle++; else spalt++;
    }
    if (wirbel.getZ(i)>0) {
      if (gang.getZ(i)<0) vor++; else nach++;
    }
    const t = uv.getY(i), kraft = gang.getY(i);
    const start = kraft*Math.exp(t/tau);
    const zusatz = hoch.hub * (profil.getZ(i) + hoch.hub * profil.getW(i));
    const ankunft = (t*plan.abfluss + zusatz)/hoch.q;
    nahe(kraft*Math.exp((t-ankunft)/tau), schaumspur(ankunft,0,1,start).rest);
  }
  assert(spalt && quelle && vor && nach);
});

test('Ruhiger Beckenrand trägt bei jedem Pegel genau null Schaum, auch auf dem Uferkeil', () => {
  const uv = netz.getAttribute('uv');
  let nass = 0, trocken = 0, nulltiefe = 0, fracht = 0;
  for (let i=0; i<lauf.count; i++) {
    if (lauf.getW(i)<6 || Math.abs(uv.getX(i))<.93) continue;
    for (const hub of [0,.03,plan.fein.hubMaxM]) {
      const d = lauf.getZ(i)+gang.getX(i)*hub;
      if (d < -1e-7) trocken++;
      else if (d > 1e-7) nass++;
      else nulltiefe++;
      fracht += Math.abs(gang.getY(i));
    }
  }
  assert(nass && trocken && nulltiefe);
  assert.equal(fracht,0);
  const m = baueWasserMaterial(false,false,'band');
  const sh = { ...ShaderLib.physical, uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(sh,null!);
  assert(sh.fragmentShader.includes('smoothstep(0.,'+plan.fein.filmM.toFixed(7)+',vWasserlauf.z)'));
  assert.match(sh.fragmentShader,/kern = 1\.-smoothstep\(\.72,\.93,abs\(quer\)\)/);
  assert.match(sh.fragmentShader,/luft = min\(\.96,luft\)\*kern\*smoothstep/);
  assert.doesNotMatch(sh.fragmentShader,/sammlung|bachwelle\.z/);
  m.dispose();
});

test('Alle Querschnitte führen bei Höchststand dasselbe Q, einschließlich beider Uferkeile', () => {
  const { hub, faktor, q } = wetter(263);
  let ecke = 0;
  for (const p of bach.reihe.slice(0,-1)) {
    const v = Math.hypot(lauf.getX(ecke),lauf.getY(ecke));
    const tempo = p.flug ? Math.hypot(v,9.81*p.zeit)
      : v*faktor/(1 + v*hub*(profil.getX(ecke) + hub*profil.getY(ecke))/plan.abfluss);
    let summe = 0;
    for (let j=0; j<(p.flug ? 8 : 10); j++, ecke+=6) {
      const d = (i: number) => p.flug ? lauf.getZ(i)*faktor : lauf.getZ(i)+gang.getX(i)*hub;
      const a = d(ecke), b = d(ecke+1);
      const breite = (ort.getX(ecke+1)-ort.getX(ecke))*p.nx + (ort.getZ(ecke+1)-ort.getZ(ecke))*p.nz;
      assert(breite > 0);
      // Bei den Anschlussrampen ist nur ein Teil des Keils nass.
      const mittel = Math.min(a,b)<0 ? Math.max(a,b)**2/(2*Math.abs(a-b)) : (a+b)/2;
      summe += breite*mittel*tempo;
    }
    nahe(summe,q,.00015);
  }
});

test('Dreiecke, Lot und Strömung bei Wetterwechsel ohne Netzumbau, auch am Ufer', () => {
  for (const h of [0,12,263]) {
    const stand = wetter(h,h===0);
    if (h===263) nahe(stand.hub,.08);
    let bank = 0, becken = 0, flug = 0;
    for (let i=0; i<ort.count; i+=3) {
      if (lauf.getW(i)<4) continue;
      const mittel = (f: (j: number) => number) => (f(i)+f(i+1)+f(i+2))/3;
      const x = mittel(j => ort.getX(j)), z = mittel(j => ort.getZ(j));
      const bild = mittel(j => ort.getY(j)+gang.getX(j)*stand.hub);
      const rand = mittel(j => lauf.getZ(j))<0;
      const wasser = lot(x,z);
      if (rand && mittel(j => lauf.getZ(j)+gang.getX(j)*stand.hub)<0) {
        assert(!wasser); continue;
      }
      nahe(wasser!.pegelY,bild,.0001);
      const strahl = lauf.getW(i)<6;
      nahe(wasser!.strom![0],mittel(j => {
        if (strahl) return lauf.getX(j);
        const v = Math.hypot(lauf.getX(j),lauf.getY(j));
        const flaeche = plan.abfluss/v + stand.hub*profil.getX(j) + stand.hub**2*profil.getY(j);
        return lauf.getX(j)/v * stand.q/flaeche;
      }),.0001);
      if (strahl) flug++; else if (rand) bank++; else becken++;
    }
    assert(flug && becken);
    if (stand.hub>.06) assert(bank);
  }
  for (const p of bach.reihe) {
    const y = boden(p.x,p.z), w = nah.messe(p.x,p.z,y)!;
    assert(w.watTiefe < SCHWIMMEN_AB);
    if (p.flug && p.zeit>.02) nahe(w.watTiefe,Math.max(0,p.watpegel+.08-y),.001);
    if (p.s < plan.furt[0] || p.s > plan.furt[1]) continue;
    nahe(w.pegelY!,p.pegel+.08,.001);
    nahe(feld.wasserTiefe(p.x,p.z),w.watTiefe,.001);
    nahe(nah.messe(p.x,p.z,p.pegel+.04)!.watTiefe,.04,.001);
    nahe(nah.messe(p.x,p.z,p.pegel+.10)!.watTiefe,0);
  }
});

test('Der nasse Rand bewegt sich mit Pegel und Wellen, die Bank bleibt fest', async () => {
  const { mitBachrand } = await import('../src/world/bodenmaterial.js');
  const g = baueKachelGeometrie(feld,kachel,0,undefined,true);
  const saum = g.getAttribute('bachsaum'), punkt = g.getAttribute('position');
  const sh = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof mitBachrand>[0];
  mitBachrand(sh);
  wetter(0,true);
  nahe(sh.uniforms.uBachHub.value,0);
  nahe(sh.uniforms.uBachWelle.value,.035);
  wetter(263);
  nahe(sh.uniforms.uBachHub.value,.08);
  nahe(sh.uniforms.uBachWelle.value,.06);
  let ufer = 0;
  for (let i=0; i<saum.count; i++) {
    if (saum.getY(i) < .99 || Math.abs(saum.getX(i)-.5)>.20) continue;
    const p = bach.profil(punkt.getX(i),punkt.getZ(i))!;
    nahe(.5-saum.getX(i),punkt.getY(i)-p.pegel,.0025);
    ufer++;
  }
  assert(ufer>0);
  g.dispose();
});

test('Schalldruck folgt der Wurzel der Leistung, der Absturz verdeckt den hellen Lauf', () => {
  const oben = bachklang(bach,bach.aufprall[0],1), p = bach.punkt(bach.laenge-.3);
  nahe(oben.lauf,0);
  const unten = bachklang(bach,p,1), mehr = bachklang(bach,p,1.44);
  assert(oben.fall>unten.fall && unten.lauf>unten.fall);
  nahe(mehr.fall,unten.fall*1.2); nahe(mehr.lauf,unten.lauf*1.2);
  assert.deepEqual(bachklang(bach,{x:0,z:0},1),{fall:0,lauf:0});
});
