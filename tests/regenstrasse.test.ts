/** D1666 · Regen auf dem Asphaltband und im vermessenen Straßenprofil. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?weltlook=1&wetter=1&regenbild=1') });
const { Regenbilddaten } = await import('../src/data/schema.js');
const { TAG_SEKUNDEN } = await import('../src/bewohner/uhr.js');
const { wetterBei, WETTERWERTE } = await import('../src/engine/wetter.js');
const { REGENWERTE: R, sichtbaresWasser, strassenvorratM } = await import('../src/engine/regenbild.js');
const { baueWegKachel, zerlegeBaender } = await import('../src/world/baender.js');
const { baueHoehenfeld, baueKachelraster } = await import('../src/world/lod.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueQuerschnittMaterial, baueWegMaterial } = await import('../src/world/bandmaterial.js');
const { mitRegenfilm, setzeRegenmaterial } = await import('../src/world/regenmaterial.js');
const { Regenschutz } = await import('../src/world/regenschutz.js');

const wetter = (tag: number) => wetterBei(WETTERWERTE.saat,tag*TAG_SEKUNDEN,500);
const vorrat = (tag: number) => strassenvorratM(sichtbaresWasser(wetter(tag)));

test('Wassersäule in m aus dem Bodenspeicher, nach Regenende sinkt der Pegel', () => {
  Regenbilddaten.parse(R);
  for (const falsch of [{ einzugsverhaeltnis: 0 }, { neigungAb: R.asphalt.neigungVoll }, { bruchrauheit: 1.1 }])
    assert(!Regenbilddaten.safeParse({...R, asphalt: {...R.asphalt,...falsch}}).success);
  assert.equal(vorrat(.24),0);
  assert(Number.isFinite(strassenvorratM(1)));
  // 1 mm gespeichertes Wasser je m² Einzug = 1 Liter.
  const nass = -Math.expm1(-1/WETTERWERTE.wasser.filmMm);
  assert(Math.abs(strassenvorratM(nass)*1000-R.asphalt.einzugsverhaeltnis)<1e-10);
  assert.equal(wetter(.4).regenMmH,WETTERWERTE.lagen.landregen.regenMmH);
  assert.equal(wetter(.6).regenMmH,0);
  assert(vorrat(.6)>vorrat(.7) && vorrat(.7)>vorrat(.8) && vorrat(.8)>0);
});

test('Blumenstraße · gemeinsamer Spiegel bis zur tiefsten Lippe, der Rand fällt zuerst trocken', () => {
  const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json','utf8')).welt);
  const feld = baueHoehenfeld(welt);
  const satz = zerlegeBaender({...welt,wege:welt.wege.filter(w => w.quelle?.osmId===216519371)},feld);
  const regen = vorrat(.4), rest = vorrat(.8);
  let ufer = 0, kern = 0, geneigt = 0;
  for (const kachel of baueKachelraster(feld)) {
    const g = baueWegKachel(feld,satz,kachel,0,true,()=>1);
    if (!g) continue;
    const {position:p, bruchpegel:b, bruchschicht:s} = g.attributes;
    assert.equal(b.count,p.count);
    for (let i=0; i<p.count; i++) {
      if (!b.getX(i)) { assert.equal(s.getX(i),0); continue; }
      // Zusammenhängende Innenfläche bis zum nächsten Stück Decke.
      const kapazitaet = (b.getX(i)-1)/1000;
      const sohle = p.getY(i)-b.getY(i)/1000;
      let min = Infinity, max = -Infinity;
      for (; i<p.count && b.getX(i); i++) {
        const y = p.getY(i), ueberSohle = b.getY(i)/1000;
        assert.equal((b.getX(i)-1)/1000,kapazitaet);
        const tiefe = Math.min(kapazitaet,regen)-ueberSohle;
        // Beide Bezugshöhen sind auf Millimeter gerundet.
        assert(Math.abs(y+tiefe-(sohle+Math.min(kapazitaet,regen)))<.0011);
        min = Math.min(y,min);
        max = Math.max(y,max);
        if (tiefe>R.mulde.saumM) {
          if (ueberSohle>rest) ufer++;
          if (ueberSohle+R.mulde.saumM<Math.min(kapazitaet,rest)) kern++;
        }
      }
      assert(Math.abs(sohle-min)<.0011);
      if (max>sohle+kapazitaet+.002) geneigt++;
    }
    g.dispose();
  }
  assert(ufer>0 && kern>0 && geneigt>0);
});

function programm(m: THREE.Material) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const sh = { vertexShader, fragmentShader, uniforms: {} as Record<string, THREE.IUniform> };
  m.onBeforeCompile(sh as never,{} as THREE.WebGLRenderer);
  return { vertex:sh.vertexShader, fragment:sh.fragmentShader, name:m.customProgramCacheKey() };
}

test('Beide Straßenprogramme verwenden ihr eigenes Relief und die vorhandene Spiegelprobe', () => {
  const schutz = new Regenschutz();
  const querschnitt = baueQuerschnittMaterial(true,true,true,{
    farbreste:[], ablaeufe:[], ausbrueche:[{station:77.4,quer:-.96,laenge:.74,breite:.59}],
  });
  for (const [m,art] of [[baueWegMaterial(false,true,true),'weg'],[querschnitt,'strasse']] as const) {
    const ursprung = programm(m);
    setzeRegenmaterial(wetter(.4),schutz,30);
    assert.deepEqual(programm(mitRegenfilm(m,art,false)),ursprung);
    const { vertex,fragment } = programm(mitRegenfilm(m,art));
    if (art==='weg') {
      assert.match(vertex,/min\(\.001\*\(bruchpegel.x-1.\),uStrassenvorrat\)-\.001\*bruchpegel.y/);
      assert.match(fragment,/deckhoehe = strassenbruch.y;/);
      assert.match(fragment,/wasserstand = vRegen.y/);
      assert.match(fragment,/asphaltNass = step\(-.5,vBruchschicht\)/);
    } else {
      assert.doesNotMatch(vertex,/bruchpegel/);
      assert.match(fragment,/deckhoehe = strassenbruch.y \+ fahrbahnRelief \+ substratHoehe/);
      assert.match(fragment,/asphaltNass = asphalt;/);
    }
    assert.match(fragment,/stau-deckhoehe-senkung/);
    assert.match(fragment,/bruchkorn\*himmelBruch\*\(1.-roughnessFactor\)/);
    assert.match(fragment,/wellen \*= mix\(1.,spiegel\*vRegen.x,asphaltNass\)/);
    assert.match(fragment,/reflect\(-normalize\(vViewPosition\),spiegelLot\)/);
    assert.equal(fragment.match(/textureLod\(uOrtsbild/g)?.length,1);
    setzeRegenmaterial(undefined,schutz,1);
    assert.deepEqual(programm(m),ursprung);
    m.dispose();
  }
  schutz.dispose();
});
