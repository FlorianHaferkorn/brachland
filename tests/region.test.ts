/**
 * Tests für die Regionswahl (ADR-0014): eine Karte je Region, Übergang an der Kante.
 *
 * Geprüft wird, was beim Hinübergehen schiefgehen kann: die falsche Kante, ein Schalter in der
 * Adresse, der verloren geht, und eine Ankunft auf der falschen Seite der neuen Karte.
 */
import { readFileSync } from 'node:fs';
import { Region } from '../src/data/schema.js';
import { START_REGION, AKTIVE_REGION, regionAusSuche, randSeite, nachbarAn, adresseFuer, ankunft,
         inRegion, ANKUNFT_ABSTAND } from '../src/spiel/region.js';
import { BAUWERKE, SZENEN_STAEMME } from '../src/world/bauwerke.js';

import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { baueGebaeude } from '../src/world/terrain.js';
import { baueHoehenfeld, aufsatzboden } from '../src/world/lod.js';
import { entpackeWelt } from '../src/world/osm.js';
import { hochrunstTrittboden, istHochrunst } from '../src/world/hochrunst.js';

import { baueKollision } from '../src/spieler/kollision.js';
import { trittflaeche } from '../src/world/trittflaeche.js';

let pass = 0, fail = 0;
const pruefe = (name: string, ist: boolean, detail = '') => {
  console.log(`  ${ist ? '✓' : '✗'} ${name}${detail ? `  ${detail}` : ''}`);
  ist ? pass++ : fail++;
};
const lies = (id: string) => Region.parse(JSON.parse(readFileSync(new URL(`../content/regions/${id}.json`, import.meta.url), 'utf8')));
const oental = lies('oental'), fahlmoos = lies('fahlmoos');

console.log('\n1. Adresse\n');
pruefe('ohne Angabe das Œntal', regionAusSuche('') === 'oental' && regionAusSuche('?weite=1.6') === 'oental');
pruefe('?region=fahlmoos', regionAusSuche('?region=fahlmoos') === 'fahlmoos');
pruefe('Grossschreibung egal', regionAusSuche('?region=Fahlmoos') === 'fahlmoos');
pruefe('ausserhalb des Browsers das Œntal', AKTIVE_REGION === START_REGION);
pruefe('Hinüber behält die anderen Schalter', adresseFuer('fahlmoos', '?weite=1.6') === '?weite=1.6&region=fahlmoos',
  adresseFuer('fahlmoos', '?weite=1.6'));
pruefe('Zurück ins Œntal nimmt den Schalter heraus', adresseFuer('oental', '?region=fahlmoos') === '');

console.log('\n2. Kante\n');
pruefe('innen keine Kante', randSeite(10, 10, 100, 100) === null);
pruefe('z negativ ist Nord', randSeite(0, -101, 100, 100) === 'nord');
pruefe('z positiv ist Süd', randSeite(0, 101, 100, 100) === 'sued');
pruefe('x positiv ist Ost', randSeite(101, 0, 100, 100) === 'ost');
pruefe('Ecke: die weiter überschrittene Seite', randSeite(101, -105, 100, 100) === 'nord' && randSeite(105, -101, 100, 100) === 'ost');
pruefe('Œntal: im Norden das Fahlmoos', nachbarAn(oental, 'nord') === 'fahlmoos');
pruefe('Œntal: im Westen nichts', nachbarAn(oental, 'west') === null && nachbarAn(oental, null) === null);
pruefe('Fahlmoos: im Süden zurück', nachbarAn(fahlmoos, 'sued') === 'oental');
// ADR-0023: Das Aschefeld liegt hinter einem Schalter. Wer schon drin ist, kommt ohne ihn wieder heraus.
pruefe('Fahlmoos: im Osten ohne Schalter nichts', nachbarAn(fahlmoos, 'ost', '') === null && nachbarAn(fahlmoos, 'ost', '?aschefeld=0') === null);
pruefe('Fahlmoos: im Osten mit Schalter das Aschefeld', nachbarAn(fahlmoos, 'ost', '?region=fahlmoos&aschefeld=1') === 'aschefeld');
pruefe('Aschefeld: zurück immer', nachbarAn(lies('aschefeld'), 'west', '') === 'fahlmoos');
pruefe('Der Schalter überlebt den Übergang', adresseFuer('aschefeld', '?region=fahlmoos&aschefeld=1') === '?region=aschefeld&aschefeld=1');

console.log('\n3. Ankunft\n');
{
  const [x, z] = ankunft(fahlmoos, 'oental', 4000, 4000);
  pruefe('aus dem Œntal am Südrand des Fahlmooses', x === 0 && z === 2000 - ANKUNFT_ABSTAND, `(${x}, ${z})`);
  const [x2, z2] = ankunft(oental, 'fahlmoos', 4000, 4000);
  pruefe('aus dem Fahlmoos am Nordrand des Œntals', x2 === 0 && z2 === -(2000 - ANKUNFT_ABSTAND), `(${x2}, ${z2})`);
  pruefe('unbekannte Herkunft: Mitte', ankunft(oental, 'nirgends', 4000, 4000).every(v => v === 0));
  pruefe('Ankunft liegt innerhalb der Klemmung (Rand 1,5 m)', ANKUNFT_ABSTAND > 1.5);
}

console.log('\n4. Was in einer Region liegt\n');
{
  const dinge = [{ id: 'a', region: 'oental' }, { id: 'b', region: 'fahlmoos' }];
  pruefe('inRegion filtert', inRegion(dinge, 'fahlmoos').map(d => d.id).join() === 'b');
  // Ohne Adresse (hier) ist es das Œntal: Stauwehr und Felsmulde bleiben, wie sie waren.
  pruefe('Œntal behält seine Blender-Szenen', BAUWERKE.length === 2 && BAUWERKE.every(b => b.region === 'oental'));
  pruefe('und ihre Stämme', SZENEN_STAEMME.length > 0);
}

// Durch den regulären Hausbau auf dem originalen Moorboden: maßstäblicher
// First, ein freier Durchblick durch die Tür und der Aushang davor.
{
  const welt = entpackeWelt(JSON.parse(readFileSync(new URL('../public/world/fahlmoos.json', import.meta.url), 'utf8')).welt);
  const huetten = welt.gebaeude.filter(g => istHochrunst(g.art, g.punkte));
  pruefe('Genau ein kartierter Grundriss gehört zur Diensthütte', huetten.length === 1);
  const feld=baueHoehenfeld(welt), boden = aufsatzboden(feld);
  const g = baueGebaeude(welt, boden, huetten, [], undefined, true)!;
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const mesh = new Mesh(g, material);
  g.computeBoundingBox();
  const grund = boden.hoeheAn(88.25,-1083.93);
  const first = g.boundingBox!.max.y - grund;
  pruefe('Diensthütte eingeschossig mit Giebeldach', first > 3.40 && first < 3.90, first.toFixed(2)+' m über Gelände');
  const strahl = new Raycaster();
  const vomWeg = new Vector3(.567,0,.824).normalize();
  strahl.set(new Vector3(88.25,grund+1.4,-1083.93).addScaledVector(vomWeg,-1.7),vomWeg);
  const eingang = strahl.intersectObject(mesh)[0];
  pruefe('Durch die offene Schwelle ist der Innenraum sichtbar', !!eingang && eingang.distance > 3);
  const stand = new Vector3(87.49,grund+1.455,-1085.025);
  const ziel = new Vector3(87.38,stand.y,-1083.715);
  strahl.set(stand,ziel.clone().sub(stand).normalize());
  const karte = strahl.intersectObject(mesh)[0];
  pruefe('Aus dem Graswegzugang trifft der Blick die befestigte Dienstkarte', !!karte && karte.point.distanceTo(ziel) < .035);
  pruefe('Unterbau greift ins Gelände', g.boundingBox!.min.y < grund);
  const kollision=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],true);
  const zu=baueKollision([],welt,feld.breiteMeter,feld.tiefeMeter,[],false);
  const [sued,west,nord,ost] = welt.bbox;
  const tritt=hochrunstTrittboden(huetten[0].punkte.map(([lat,lon])=>[
    ((lon-west)/(ost-west)-.5)*feld.breiteMeter,((nord-lat)/(nord-sued)-.5)*feld.tiefeMeter,
  ]),feld.hoehe);
  const abmelden=trittflaeche(feld).anmelden([tritt]);
  const schwelle=new Vector3(88.24614,0,-1083.92974);
  const ueber = (meter:number) => schwelle.clone().addScaledVector(vomWeg,meter);
  const schritt = (p:Vector3,dx:number,dz:number) => {
    const [x,z]=kollision.schiebeRaus(p.x+dx,p.z+dz);
    p.set(x,0,z);
  };
  const lauf=ueber(-1.5);
  for(let j=0;j<20;j++) schritt(lauf,vomWeg.x*.14,vomWeg.z*.14);
  pruefe('Spielfigur überquert die Schwelle ins Zimmer',lauf.distanceTo(ueber(1.3))<.003);
  for(let j=0;j<20;j++) schritt(lauf,-vomWeg.x*.14,-vomWeg.z*.14);
  pruefe('Rückweg durch dieselbe Tür frei',lauf.distanceTo(ueber(-1.5))<.003);
  const vor=ueber(.32), alt=zu.schiebeRaus(vor.x,vor.z);
  pruefe('Vergleichsmodell ohne Moorhütte behält geschlossene Hauskollision',Math.hypot(alt[0]-vor.x,alt[1]-vor.z)>.4);
  const quer=new Vector3(vomWeg.z,0,-vomWeg.x);
  const innen=ueber(1.4);
  for(let j=0;j<32;j++) schritt(innen,quer.x*.12,quer.z*.12);
  pruefe('Seitliche Innenwand begrenzt Spieler aus dem Zimmer heraus',innen.clone().sub(ueber(1.4)).dot(quer)<1.50);
  const inWand = kollision.schiebeRaus(87.38,-1083.715);
  const inStand= kollision.schiebeRaus(87.49,-1085.025);
  pruefe('Türblatt blockiert, Lesestand davor bleibt frei', Math.hypot(inWand[0]-87.38,inWand[1]+1083.715)>.25 &&
    Math.hypot(inStand[0]-87.49,inStand[1]+1085.025)<.001);
  for(const [name,v] of [['Schwelle',0],['Dielen',.9],['hintere Dielen',3.3]] as const) {
    const p=ueber(v);
    strahl.set(new Vector3(p.x,grund+.8,p.z),new Vector3(0,-1,0));
    const oben=strahl.intersectObject(mesh)[0];
    pruefe(name+': Sohlenhöhe auf der gezeichneten Fläche',!!oben && Math.abs(trittflaeche(feld).hoehe(p.x,p.z)-oben.point.y)<.002);
  }
  abmelden(); tritt.dispose();
  mesh.geometry.dispose(); material.dispose();
}

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen\n`);
process.exit(fail ? 1 : 0);
