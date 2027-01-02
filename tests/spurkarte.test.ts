/** D1552: Dieselben Texel, Filter und Gleichungen wie im Nahbereich des Bodens. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import ROH from '../content/fussspuren.json';
import { Fussspuren } from '../src/data/schema.js';
import { KANTE_M, NEIGUNG, SEITE, TIEFE_M } from '../src/spiel/spurkarte.js';
import { baueSpurkarte, mitSpurrelief } from '../src/world/spurnetz.js';
import { KACHEL, SPANNE } from '../src/world/trittboden.js';

Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?region=fahlmoos&weltlook=1&grasfluss=0&grasfern=0&regenbild=0&wildbach=0&bodenlicht=0&hofkraut=0'), configurable: true });
const { baueBodenMaterial } = await import('../src/world/bodenmaterial.js');
const { torfbodenmaterial, trittbild } = await import('../src/world/torfstadelmaterial.js');
const w = Fussspuren.parse(ROH);
type Karte = ReturnType<typeof baueSpurkarte>;

function materialien(karte?: Karte) {
  // Nur Shadertext erzeugen, die Bilddateien bleiben unangetastet.
  const laden = THREE.ImageLoader.prototype.load;
  THREE.ImageLoader.prototype.load = () => ({} as HTMLImageElement);
  try {
    const u = karte?.uniformen;
    const boden = (moor: boolean) => baueBodenMaterial(undefined, undefined, false, moor, false, false, false, u);
    const torf = torfbodenmaterial({ ort: { value: new THREE.Vector3() }, licht: { value: new THREE.Color() },
      wand: { value: new THREE.Vector2() }, zeit: { value: 0 } }, u);
    const schlamm = new THREE.MeshStandardMaterial();
    return [boden(false), boden(true), torf, u ? mitSpurrelief(schlamm, u, false) : schlamm].map(m => {
      const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      m.onBeforeCompile(s as never, {} as never);
      m.dispose();
      return { ...s, schluessel: m.customProgramCacheKey() };
    });
  } finally { THREE.ImageLoader.prototype.load = laden; }
}

test('Ohne Schalter bleiben beide Shadertexte für Erde, Moor und Torfdecke bytegleich', () => {
  // Die Prüfsummen stammen aus der Zeit vor dem fernen Gras (D1535), dem Regen und dem Wildbach (alle Vorgabe seit 27.12.2026), deshalb sind sie hier aus.
  // SHA-256 vor D1550, Vertex- und Fragmenttext durch ein Nullbyte getrennt.
  const vorher = [
    '8791ff693c760a48e4471f1f0bca727fbd410d06a96f6115ddc21664a103d720',
    '20523381a47c26025c8ca941fd73cb23663b2978bb7ab9b47bca39cf02f491bf',
    '93b7b4d1bf38e6a41b7bb36767ec12e20ce3cc9f6a07326f57794855a8fb38dc',
  ];
  for (const [i,s] of materialien().entries()) {
    if (i < vorher.length) assert.equal(createHash('sha256').update(s.vertexShader+'\0'+s.fragmentShader).digest('hex'), vorher[i]);
    assert.ok(!('uSpurkarte' in s.uniforms));
  }
});

test('Nur eine Nahprobe, dieselbe Karte für Gelände, Torfdecke und Schlamm', () => {
  const karte = baueSpurkarte(w), ohne = materialien();
  for (const [i,s] of materialien(karte).entries()) {
    assert.notEqual(s.schluessel, ohne[i].schluessel);
    assert.equal(s.uniforms.uSpurkarte, karte.uniformen.uSpurkarte);
    const f = s.fragmentShader;
    assert.equal(f.match(/texture\w*\(uSpurkarte/g)?.length, 1);
    assert.match(f, /if \(weg >= uSpurradius\) return vec4\(0\.\);\s+vec4 probe = textureLod/);
    assert.ok(f.includes('ort / 8.0, 0.') && f.includes('(probe.rgb * 255. - 128.) * vec3(0.025, 0.025, 0.00032)'));
    assert.ok(f.includes('reflectedLight.indirectDiffuse *= 1. - uSpurstoff.y * spurMulde(fussspur)'));
    if (i === 2) {
      assert.ok(f.includes('vec4 fussspur = frischerTritt(vMoorPos.xz)'));
      assert.ok(f.includes('hub -= fussspur.b;') && f.indexOf('hub -=') < f.indexOf('vErde.y - hub'));
      assert.ok(f.includes('torfNeigung += fussspur.rg;') && f.includes('* 1.15 * glatt'));
    } else {
      assert.ok(f.includes('vec3(fussspur.r, 0., fussspur.g)') && f.includes('spurMulde(fussspur) * fussspur.a'));
      assert.ok(f.includes('roughnessFactor = mix(roughnessFactor, min(roughnessFactor, uSpurstoff.w), spurNass)'));
    }
  }
  karte.entsorge();
});

// RepeatWrapping + LinearFilter. Die Texelmitte liegt bei (i + ½) / n.
function probe(t: THREE.DataTexture, u: number, v: number) {
  const { data, width: n } = t.image;
  const x = u*n-.5, z = v*n-.5, i = Math.floor(x), j = Math.floor(z);
  const an = (a: number,b: number,k: number) => data![4*((a & (n-1)) + n*(b & (n-1))) + k]/255;
  const zeile = (b: number,k: number) => (1-x+i)*an(i,b,k) + (x-i)*an(i+1,b,k);
  return [0,1,2,3].map(k => (1-z+j)*zeile(j,k) + (z-j)*zeile(j+1,k));
}

function frisch(karte: Karte, x: number, z: number) {
  const u = karte.uniformen, mitte = u.uSpurmitte.value, radius = u.uSpurradius.value;
  const weg = Math.hypot(mitte.x-x, mitte.y-z);
  if (weg >= radius) return [0,0,0,0];
  const nah = 1 - THREE.MathUtils.smoothstep(weg, .8*radius, radius);
  const [r,g,b,a] = probe(u.uSpurkarte.value, x/KANTE_M, z/KANTE_M);
  return [(r*255-128)*NEIGUNG*nah, (g*255-128)*NEIGUNG*nah, (b*255-128)*TIEFE_M*nah, a];
}

const kontakt = (x: number,z: number,seite: number,kurs = 0) => ({
  x,z,seite,kurs, skala: 1, art: w.arten.spieler, nass: w.moorfeuchte,
  grund: { biom: 'moor' as const, schlamm: false, steigung: 0, befestigt: false, wasser: 0, nass: w.moorfeuchte },
});

test('Weltfeste Ringnaht, Richtungswechsel, Rückkehr und langsames Zulaufen ohne Geistertritt', () => {
  const karte = baueSpurkarte(w), t = karte.uniformen.uSpurkarte.value;
  assert.equal(t.image.width, SEITE);
  assert.equal(t.image.data!.byteLength, 4*1024*1024);
  assert.equal(t.generateMipmaps, false);
  assert.equal(t.wrapS, THREE.RepeatWrapping);
  assert.equal(t.minFilter, THREE.LinearFilter);
  assert.equal(t.magFilter, THREE.LinearFilter);
  assert.equal(t.wrapT, THREE.RepeatWrapping);
  karte.setze(kontakt(-8, 8, 1));
  karte.weiter(-8, 8, 0);
  const sohle = () => Array.from({ length: 41 }, (_,i) => frisch(karte, -8, 7.8 + i*.01));
  const alt = sohle();
  assert.ok(alt[30][2] > alt[14][2] && alt[14][2] > 0);
  assert.ok(alt.some(p => p[2] < 0));
  const stand = t.version;
  for (const x of [-7.8123,-9.6,-6]) {
    karte.weiter(x, 8, 0);
    assert.deepEqual(sohle(), alt);
    assert.equal(t.version, stand);
  }
  karte.weiter(0, 8, 0);
  assert.equal(frisch(karte, 0, 8.10)[2], 0);
  karte.weiter(-8, 8, 0);
  assert.deepEqual(sohle(), alt);
  karte.weiter(-8, 8, 20);
  assert.ok(sohle()[30][2] > 0 && sohle()[30][2] < alt[30][2]);
  karte.weiter(-8, 8, w.trockenS);
  assert.equal(sohle()[30][2], 0);
  karte.entsorge();
});

test('Die Normale folgt der Tiefe, das Licht trifft die gegenüberliegende Kante', () => {
  const karte = baueSpurkarte(w);
  karte.setze(kontakt(0,0,1));
  karte.weiter(0,0,0);
  const schritt = KANTE_M / SEITE;
  const z = 13.5*schritt;
  const hoehe = (x: number) => -frisch(karte,x,z)[2];
  for (const seite of [-1,1]) {
    const x = seite * 4.5*schritt;
    const [nx,nz] = frisch(karte,x,z);
    const hang = (hoehe(x+schritt) - hoehe(x-schritt)) / (2*schritt);
    assert.ok(Math.abs(nx + hang) <= NEIGUNG/2 + TIEFE_M/(2*schritt));
    const normale = new THREE.Vector3(nx,1,nz).normalize();
    const sonne = new THREE.Vector3(seite,1,0).normalize();
    assert.ok(normale.dot(sonne) < normale.dot(sonne.setX(-sonne.x)));
  }
  karte.entsorge();
});

// D1436: Ohne Radspur und ohne stehendes Wasser die beiden Lagen aus dem
// echten Torfmaterial abtasten. Die Neigung ist tan(Winkel zur Senkrechten)
// der normalisierten Flächennormale, die Tiefe in Metern positiv nach unten.
function scan(x: number,z: number) {
  const u = x/KACHEL, v = z/KACHEL, t = trittbild();
  const a = probe(t,u,v), b = probe(t,.57*u-.41*v+.37,.41*u+.57*v+.37);
  return [(a[0]-.5)*2.5 + b[0]-.5, (a[1]-.5)*2.5 + b[1]-.5, (.5-a[2]-.55*(b[2]-.5))*SPANNE];
}

function torf([qx,qz,tiefe]: number[], film = 0) {
  const glatt = 1 - .80*film;
  const n = new THREE.Vector3(qx*1.15*glatt, 1, qz*1.15*glatt).normalize();
  return { tiefe, neigung: Math.hypot(n.x,n.z)/n.y };
}

test('Beide frischen Sohlen erreichen Tiefe und Neigung der frischen Tritte im benachbarten Torfscan', () => {
  const karte = baueSpurkarte(w), x = -532.2, z = 574.6;
  // D1436, vierte Reihe (Frische 1), erster Absatzbereich bei (2,1 | 1,3) m
  // in der benachbarten Kachel. Gleiches Fenster 16 × 36 cm um beide Schuhe.
  const fenster = (lies: (q: number,l: number) => number[]) => {
    const werte: ReturnType<typeof torf>[] = [];
    for (let i=-16; i<=16; i++) for (let j=-36; j<=36; j++) werte.push(torf(lies(i*.005,j*.005)));
    return (art: 'tiefe' | 'neigung') => werte.map(p => p[art]).sort((a,b) => a-b)[Math.floor(.95*werte.length)];
  };
  const nebenan = fenster((q,l) => scan(-533.1 + q, 574.93 + l));
  for (const seite of [-1,1]) {
    const k = kontakt(x + .22*seite,z,seite,139*Math.PI/180);
    karte.setze(k);
    karte.weiter(x,z,0);
    const c = Math.cos(k.kurs), s = Math.sin(k.kurs);
    const abdruck = fenster((q,l) => frisch(karte,k.x+c*q-s*l,k.z-s*q-c*l));
    // Auch nach Addition auf das örtliche Relief, einschließlich der gegensinnigen Flanken.
    const zusammen = fenster((q,l) => {
      const px = k.x+c*q-s*l, pz = k.z-s*q-c*l;
      const spur = frisch(karte,px,pz);
      return scan(px,pz).map((v,i) => v + spur[i]);
    });
    for (const art of ['tiefe','neigung'] as const) {
      for (const wert of [abdruck(art), zusammen(art)])
        assert.ok(wert >= nebenan(art), [seite,art,wert,nebenan(art)].join(' '));
    }
    assert.ok(abdruck('tiefe') >= .019, 'Nenntiefe D1436');
  }
  karte.entsorge();
});
