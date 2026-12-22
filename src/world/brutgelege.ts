import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';

type Ort = readonly [x: number, z: number];
type Boden = (x: number, z: number) => number;
type Nest = { x: number; z: number; breit: number; tief: number; eier: readonly Ort[] };

/** Gemessene freie Moorschulter nordwestlich des vorhandenen Regentenankers. */
const NESTER: readonly Nest[] = [
  { x: -7.65, z: -6.35, breit: 1.48, tief: 1.10,
    eier: [[-.43, -.17], [0, -.19], [.43, -.14], [-.24, .24], [.23, .25]] },
  { x: -5.08, z: -5.45, breit: 1.16, tief: .91,
    eier: [[-.26, -.12], [.23, -.09], [-.02, .27]] },
  { x: -7.02, z: -3.18, breit: 1.25, tief: 1.02,
    eier: [[-.28, -.17], [.22, -.19], [-.03, .23]] },
];
const TORFRINGE = [0, .28, .46, .64, .79, .93, 1];
const TORFHOEHEN = [.107, .107, .14, .352, .232, .045, -.043];
const WURZELRICHTUNGEN = [.18, 1.35, 2.03, 4.60];
const TORF_DUNKEL = new Color('#30271e');
const TORF_HELL = new Color('#675840');
const WURZEL = new Color('#69503b');
const WURZEL_NASS = new Color('#3c2d22');
const EI_MATT = new Color('#b5aa86');
const EI_FLECK = new Color('#776449');
const INNENSCHALE = new Color('#ded6be');
const BRUCHKANTE = new Color('#ddd0a8');

class Gelegenetz {
  private readonly positionen: number[] = [];
  private readonly farben: number[] = [];
  private readonly indizes: number[] = [];

  punkt(x: number, y: number, z: number, farbe: Color) {
    const nr = this.positionen.length / 3;
    this.positionen.push(x, y, z);
    this.farben.push(farbe.r, farbe.g, farbe.b);
    return nr;
  }

  dreieck(a: number, b: number, c: number) {
    this.indizes.push(a, b, c);
  }

  viereck(a: number, b: number, c: number, d: number) {
    this.dreieck(a, b, c);
    this.dreieck(a, c, d);
  }

  geometrie() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.positionen, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.farben, 3));
    g.setIndex(this.indizes);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function kontur(nest: Nest, nr: number, winkel: number, r: number): Ort {
  const bucht = 1 + .095 * Math.sin(3 * winkel + nr * 1.9) + .048 * Math.cos(5 * winkel - nr);
  return [nest.x + Math.cos(winkel) * nest.breit * r * bucht,
    nest.z + Math.sin(winkel) * nest.tief * r * bucht];
}

function torfhoehe(r: number, winkel: number, nr: number) {
  // Der sichtbare äußere Rand wird leicht in den Boden eingelassen.
  for (let i = 1; i < TORFRINGE.length; i++) {
    if (r > TORFRINGE[i]) continue;
    const t = (r - TORFRINGE[i - 1]) / (TORFRINGE[i] - TORFRINGE[i - 1]);
    return TORFHOEHEN[i - 1] + t * (TORFHOEHEN[i] - TORFHOEHEN[i - 1])
      + .046 * Math.sin(3 * winkel + nr * 1.37) * Math.sin(Math.PI * r) * Math.min(1, r * 2);
  }
  return TORFHOEHEN[TORFHOEHEN.length - 1];
}

function torfnest(netz: Gelegenetz, nest: Nest, nr: number, boden: Boden) {
  const ecken = 24;
  const mitte = netz.punkt(nest.x, boden(nest.x, nest.z) + TORFHOEHEN[0], nest.z, TORF_DUNKEL);
  let innen: number[] = [];
  for (const r of TORFRINGE.slice(1)) {
    const aussen = Array.from({ length: ecken }, (_, i) => {
      const w = i / ecken * Math.PI * 2;
      const [x, z] = kontur(nest, nr, w, r);
      const faser = .32 + .15 * Math.sin(i * 1.76 + nr) + .13 * Math.cos(18 * r - 2 * w);
      const farbe = TORF_DUNKEL.clone().lerp(TORF_HELL, faser * (.30 + .70 * r) + .25 * r);
      return netz.punkt(x, boden(x, z) + torfhoehe(r, w, nr), z, farbe);
    });
    for (let i = 0; i < ecken; i++) {
      const j = (i + 1) % ecken;
      if (innen.length) netz.viereck(innen[i], innen[j], aussen[j], aussen[i]);
      else netz.dreieck(mitte, aussen[j], aussen[i]);
    }
    innen = aussen;
  }
}

function wurzel(netz: Gelegenetz, nest: Nest, nr: number, arm: number, boden: Boden, zweig = false) {
  const seiten = 5, abschnitte = 6;
  let vorher: number[] = [];
  for (let i = 0; i <= abschnitte; i++) {
    const t = i / abschnitte;
    const lauf = zweig ? .44 + .49 * t : t;
    const gabel = zweig ? .45 * t * (arm % 2 === 0 ? 1 : -1) : 0;
    const w = nr * .78 + WURZELRICHTUNGEN[arm] + .26 * Math.sin(lauf * Math.PI * 1.38 + arm) + gabel;
    const r = .46 + lauf * (.66 + .11 * Math.sin(arm + nr));
    const radius = (.046 + .013 * Math.sin(arm * 1.7 + nr)) * (1 - .87 * lauf) * (zweig ? 1 - .60 * t : 1);
    const [x, z] = kontur(nest, nr, w, r);
    const y = boden(x, z) + torfhoehe(r, w, nr) + .032 * Math.sin(lauf * Math.PI) + .016
      - .075 * (1 - lauf) ** 4 - (zweig ? .024 * t : 0);
    const nachher = Array.from({ length: seiten }, (_, j) => {
      const winkel = j / seiten * Math.PI * 2;
      const seite = radius * Math.cos(winkel);
      const farbe = WURZEL_NASS.clone().lerp(WURZEL, .34 + .26 * Math.sin(winkel) + .29 * lauf);
      return netz.punkt(x - Math.sin(w) * seite, y + radius * Math.sin(winkel), z + Math.cos(w) * seite, farbe);
    });
    if (vorher.length) for (let j = 0; j < seiten; j++) {
      const k = (j + 1) % seiten;
      netz.viereck(vorher[j], nachher[j], nachher[k], vorher[k]);
    }
    vorher = nachher;
  }
}

function ei(netz: Gelegenetz, x: number, y: number, z: number, nr: number, offen: boolean) {
  const ecken = 14, ringe = 6;
  const radius = .167 + .032 * (.5 + .5 * Math.sin(nr * 7.3));
  const hoehe = .47 + .13 * (.5 + .5 * Math.cos(nr * 5.2));
  // Die geleerte Schale ist nach Norden gekippt. Der Einblick folgt dem Antritt.
  const kippung = offen ? -.63 : 0;
  const cos = Math.cos(kippung), sin = Math.sin(kippung);
  const punkt = (a: number, b: number, c: number, farbe: Color) =>
    netz.punkt(x + a, y + b * cos - c * sin, z + b * sin + c * cos, farbe);
  function ring(t: number, innen: boolean) {
    return Array.from({ length: ecken }, (_, i) => {
      const w = i * Math.PI * 2 / ecken;
      const bruch = .60 + .077 * Math.sin(w * 5 + .9) + .062 * Math.sin(3 * w - .4) + .080 * Math.sin(w);
      const h = offen ? (innen ? .14 : 0) + (bruch - (innen ? .14 : 0)) * t : t;
      const r = radius * Math.pow(Math.sin(Math.PI * h), .79) * (1.08 - .20 * h) * (innen ? .88 : 1);
      const fleck = .25 + .22 * Math.sin(w * 7.9 + nr) * Math.sin(h * 23 + nr) + .28 * (1 - h);
      const farbe = innen ? INNENSCHALE.clone().lerp(BRUCHKANTE, .17 + .14 * Math.cos(5 * w))
        : EI_MATT.clone().lerp(EI_FLECK, fleck);
      return punkt(r * Math.cos(w) + .070 * h, hoehe * h, r * Math.sin(w), farbe);
    });
  }
  function huelle(innen: boolean) {
    const grund = punkt(innen ? .0098 : 0, innen ? .14 * hoehe : 0, 0, innen ? INNENSCHALE : EI_FLECK);
    let vorher = ring(1 / ringe, innen);
    for (let i = 0; i < ecken; i++) {
      const j = (i + 1) % ecken;
      if (innen) netz.dreieck(grund, vorher[j], vorher[i]);
      else netz.dreieck(grund, vorher[i], vorher[j]);
    }
    const ende = offen ? ringe : ringe - 1;
    for (let i = 2; i <= ende; i++) {
      const nachher = ring(i / ringe, innen);
      for (let j = 0; j < ecken; j++) {
        const k = (j + 1) % ecken;
        if (innen) netz.viereck(vorher[j], vorher[k], nachher[k], nachher[j]);
        else netz.viereck(vorher[j], nachher[j], nachher[k], vorher[k]);
      }
      vorher = nachher;
    }
    return vorher;
  }
  const aussen = huelle(false);
  if (offen) {
    const innen = huelle(true);
    for (let i = 0; i < ecken; i++) {
      const j = (i + 1) % ecken;
      netz.viereck(aussen[i], innen[i], innen[j], aussen[j]);
    }
  } else {
    const spitze = netz.punkt(x + .070, y + hoehe, z, EI_MATT);
    for (let i = 0; i < ecken; i++) netz.dreieck(spitze, aussen[(i + 1) % ecken], aussen[i]);
  }
}

/** Eigenständiges Ortsmotiv. `geheilt` folgt der bestätigten Heilung, unabhängig vom Kampfsieg. */
export function baueBrutgelege(region: string | undefined, regent: string | undefined, ort: Ort | undefined,
  geheilt: boolean, hoeheAn: Boden) {
  if (region !== 'fahlmoos' || regent !== 'brutmutter' || !ort?.every(Number.isFinite)) return undefined;
  const [x, z] = ort, y = hoeheAn(x, z);
  if (!Number.isFinite(y)) return undefined;
  let gueltig = true;
  const boden: Boden = (a, b) => {
    const h = hoeheAn(x + a, z + b);
    if (!Number.isFinite(h)) { gueltig = false; return 0; }
    return h - y;
  };
  const torf = new Gelegenetz(), schalen = new Gelegenetz();
  NESTER.forEach((nest, nr) => {
    torfnest(torf, nest, nr, boden);
    for (let i = 0; i < WURZELRICHTUNGEN.length; i++) wurzel(torf, nest, nr, i, boden);
    wurzel(torf, nest, nr, 0, boden, true);
    wurzel(torf, nest, nr, 3, boden, true);
    nest.eier.forEach(([a, b], i) => {
      const ex = nest.x + a, ez = nest.z + b;
      // Der Fuß steckt im weichen Boden der Mulde, der Schalenrand liegt frei.
      const offen = geheilt && nr === 0 && i === 1;
      ei(schalen, ex, boden(ex, ez) + (offen ? .093 : .059), ez, nr * 7 + i, offen);
    });
  });
  if (!gueltig) return undefined;
  const torfnetz = new Mesh(torf.geometrie(), new MeshStandardMaterial({
    vertexColors: true, roughness: .56, metalness: 0,
  }));
  torfnetz.name = 'Nasse Torfnester mit Moorwurzeln';
  const eiernetz = new Mesh(schalen.geometrie(), new MeshStandardMaterial({
    vertexColors: true, roughness: .57, metalness: 0,
  }));
  eiernetz.name = geheilt ? 'Eier mit leerer Innenschale' : 'Eier im Gelege';
  const gruppe = new Group();
  gruppe.name = 'Gelege der Brutmutter';
  gruppe.position.set(x, y, z);
  torfnetz.castShadow = true;
  torfnetz.receiveShadow = true;
  eiernetz.castShadow = true;
  eiernetz.receiveShadow = true;
  gruppe.add(torfnetz, eiernetz);
  return { gruppe, torfnetz, eiernetz, entsorge() {
    torfnetz.geometry.dispose();
    torfnetz.material.dispose();
    eiernetz.geometry.dispose();
    eiernetz.material.dispose();
  } };
}
