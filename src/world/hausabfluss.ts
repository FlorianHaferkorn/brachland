/** Das abgerissene Regenrohr und seine Ablagerung teilen die Lage mit den Feuchtemasken. */
import { PHYSIK } from '../engine/physik.js';
import { Box2, Color, Vector2, BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import type { Feinrelief } from './lod.js';
import inhalt from '../../content/milbinger-substanz.json';
import { baueFassadenFallrohr, type HausQuad } from './hausbauteil.js';

const daten = inhalt.hausabfluss;
const [a, b] = daten.traufkante;
const laenge = Math.hypot(b[0] - a[0], b[1] - a[1]);
const tx = (b[0] - a[0]) / laenge, tz = (b[1] - a[1]) / laenge;
const nx = -tz, nz = tx;
const station = daten.rohrstation;
const x = a[0] + tx * station, z = a[1] + tz * station;
const start: [number,number] = [x + nx * .19, z + nz * .19];
const [ex, ez] = daten.laufende;
const distanz = Math.hypot(ex - start[0], ez - start[1]);
const dx = (ex - start[0]) / distanz, dz = (ez - start[1]) / distanz;
const rohr = new Color('#585649'), rost = new Color('#654932');
const steine = ['#777266', '#6c665a', '#83776a', '#625f54'].map(f => new Color(f));
type Punkt = [number, number, number];

/** Die geringe Krümmung folgt der offenen Gartenkante. Das Gerinne weitet sich am Belagrand. */
const knick = (t: number) => .39 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
const breite = (t: number) => .10 + .33 * t * t + .21 * Math.exp(-12 * t);

// Der feuchte Einschnitt läuft in einen flachen Schwemmfächer am Belagrand aus.
const glatt = (a: number, b: number, x: number) => {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
export const abflussRelief: Feinrelief = {
  umfasst(px, pz, rand) {
    const u=px-start[0], v=pz-start[1], s=u*dx+v*dz;
    return s >= -.7-rand && s <= distanz+.9+rand && Math.abs(v*dx-u*dz) <= 1.15+rand;
  },
  versatz(px,pz) {
    const u=px-start[0], v=pz-start[1], t=(u*dx+v*dz)/distanz;
    const quer=v*dx-u*dz-knick(Math.max(0, Math.min(1,t)));
    const trichter=.16*Math.exp(-4.5*t*t*distanz*distanz-4.5*quer*quer);
    const bettbreite=.29+.14*glatt(.52,.89,t);
    const bett=.093*(1-glatt(.08,bettbreite,Math.abs(quer))) *
      glatt(-.016,.075,t)*(1-glatt(.81,.99,t));
    const faecher=glatt(.76,.93,t)*(1-glatt(.96,1.05,t));
    const bank=.040*faecher*(1-glatt(.10,.50,Math.abs(Math.abs(quer)-.29)));
    return bank-bett-trichter;
  },
};
export const abflussUhr = { value: 0 };

/** Wasser füllt nur die mit dem Rohr verbundene Mulde bis knapp unter die Überlaufschwelle. */
export function baueRohrkolk(hoehe: (x:number,z:number)=>number) {
  const n=25, mitte=(n-1)/2, raster=.075;
  const hoehen:number[]=[], kosten=new Float64Array(n*n).fill(Infinity), besucht=new Uint8Array(n*n);
  const px=(i:number)=>start[0]+(i%n-mitte)*raster;
  const pz=(i:number)=>start[1]+(Math.floor(i/n)-mitte)*raster;
  for (let i=0;i<n*n;i++) hoehen.push(hoehe(px(i),pz(i)));
  const quelle=mitte*n+mitte;
  kosten[quelle]=hoehen[quelle];
  let pegel=kosten[quelle];
  // Die erste erreichte Außenkante bestimmt den niedrigsten Überlauf über alle Pfade.
  // Die sechs Nachbarn entsprechen den tatsächlich gezeichneten Rasterdreiecken.
  while (true) {
    let ort=-1, stand=Infinity;
    for (let i=0;i<kosten.length;i++) if (!besucht[i] && kosten[i]<stand) { ort=i; stand=kosten[i]; }
    if (ort<0) return undefined;
    if (ort%n===0 || ort%n===n-1 || ort<n || ort>=n*(n-1)) { pegel=stand-.003; break; }
    besucht[ort]=1;
    for (const schritt of [-1,1,-n,n,1-n,n-1]) {
      const k=ort+schritt;
      kosten[k]=Math.min(kosten[k],Math.max(stand,hoehen[k]));
    }
  }
  if (pegel-hoehen[quelle]<.008) return undefined;
  const positionen:number[]=[], tiefen:number[]=[], tropfen:number[]=[];
  const ecke=(x:number,y:number,z:number,tiefe:number,fall:number)=>{
    positionen.push(x,y,z); tiefen.push(tiefe); tropfen.push(fall);
  };
  for (let iz=0;iz<n-1;iz++) for (let ix=0;ix<n-1;ix++) {
    const a=iz*n+ix;
    for (const dreieck of [[a,a+n,a+1],[a+1,a+n,a+n+1]]) {
      if (!dreieck.some(i=>kosten[i]<=pegel)) continue;
      const ecken:number[][]=[];
      for (let k=0;k<3;k++) {
        const i=dreieck[k], j=dreieck[(k+1)%3];
        const di=pegel-hoehen[i], dj=pegel-hoehen[j];
        if (di>0) ecken.push([px(i),pz(i),di]);
        if ((di>0)!==(dj>0)) {
          const f=di/(di-dj);
          ecken.push([px(i)+(px(j)-px(i))*f,pz(i)+(pz(j)-pz(i))*f,0]);
        }
      }
      for (let k=1;k<ecken.length-1;k++) for (const [x,z,d] of [ecken[0],ecken[k],ecken[k+1]])
        ecke(x,pegel,z,d,0);
    }
  }
  // Ein Resttropfen löst sich an der abgerissenen Muffe und trifft nach freiem Fall den Kolk.
  const rohrX=x+nx*.12, rohrZ=z+nz*.12, muendung=hoehen[quelle]+2.60;
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
    const ring=(w:number)=>ecke(rohrX+.008*Math.cos(w),muendung,rohrZ+.008*Math.sin(w),.03,1);
    ecke(rohrX,muendung+.018,rohrZ,.03,1); ring(b); ring(a);
    ring(a); ring(b); ecke(rohrX,muendung-.013,rohrZ,.03,1);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positionen,3));
  geo.setAttribute('tiefe',new Float32BufferAttribute(tiefen,1));
  geo.setAttribute('tropfen',new Float32BufferAttribute(tropfen,1)); geo.computeVertexNormals();
  const mat=new MeshStandardMaterial({color:0x566562,roughness:.18,transparent:true,depthWrite:false});
  const fallzeit=Math.sqrt(2*(muendung-pegel)/PHYSIK.schwerkraft);
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uRohrZeit=abflussUhr;
    shader.vertexShader='uniform float uRohrZeit; attribute float tiefe; attribute float tropfen; varying vec4 vTropf;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float phase=mod(uRohrZeit,1.84);
        if (tropfen>.5) {
          float fall=min(phase,${fallzeit.toFixed(5)});
          transformed.y-=${PHYSIK.schwerkraft / 2}*fall*fall;
          transformed.xz+=vec2(${(start[0]-rohrX).toFixed(5)},${(start[1]-rohrZ).toFixed(5)})*fall/${fallzeit.toFixed(5)};
        }
        vTropf=vec4(transformed.xz-${vec2(...start)},tiefe,tropfen);`);
    shader.fragmentShader='uniform float uRohrZeit; varying vec4 vTropf;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float phase=mod(uRohrZeit,1.84)-${fallzeit.toFixed(5)};
        if (vTropf.w>.5 && phase>=0.0) discard;
        diffuseColor.a = vTropf.w>.5 ? .78 : smoothstep(.001,.025,vTropf.z)*.65;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float r=length(vTropf.xy), h=r-.37*phase;
        float ring=smoothstep(0.0,.05,phase)*exp(-160.0*h*h)*sin(72.0*h)*exp(-1.9*max(phase,0.0));
        vec2 radial=vTropf.xy/max(.008,r);
        normal=normalize(normal+mat3(viewMatrix)*vec3(radial.x,0.,radial.y)*ring*.20*(1.-vTropf.w));
        diffuseColor.rgb*=1.0+.14*ring;`);
  };
  const mesh=new Mesh(geo,mat); mesh.name='Fallrohrkolk-506'; mesh.receiveShadow=true;
  return {mesh,pegel,entsorge(){geo.dispose();mat.dispose();}};
}

/** Der nackte Kern der Ausspülung steckt in der vorhandenen ortsfesten Grasdichte-Maske. */
export function abflussGrasmaske() {
  const rahmen = new Box2().setFromPoints([new Vector2(...start), new Vector2(ex, ez)]).expandByScalar(.8);
  const enthaelt = (px: number, pz: number) => {
    const u = px-start[0], v = pz-start[1], t = (u*dx + v*dz)/distanz;
    return t >= 0 && t <= 1 && Math.abs(v*dx-u*dz-knick(t)) < .18 + .95*breite(t);
  };
  return { rahmen, enthaelt };
}

export function baueHausabfluss(quad: HausQuad, boden: number, hoeheAn: (x: number, z: number) => number) {
  const welt = (u: number, y: number, v: number): Punkt => [a[0] + tx*u + nx*v, y, a[1] + tz*u + nz*v];
  const grund = hoeheAn(...start);
  const rinne = boden + a[2] + (b[2]-a[2]) * station / laenge - daten.rinnenbodenUnterWandkopf;
  // Das untere Rohrstück fehlt. Der rostige Muffenrand beendet das obere Rohr rund 2,6 m über Grund.
  baueFassadenFallrohr(quad, welt, station, [[rinne,daten.rinnenausladung], [rinne-.19,daten.rinnenausladung], [rinne-.63,.12], [grund+2.60,.12]], rohr);
  for (const y of [grund+2.60, grund+4.04, rinne-.79]) {
    baueFassadenFallrohr(quad, welt, station, [[y+.065,.12],[y,.12]], rost, .062);
    quad(welt(station-.035,y,0),welt(station-.035,y,.12),welt(station+.035,y,.12),welt(station+.035,y,0),rost,[0,1,0]);
  }
  // Im Spritztrichter bleibt gröberer Kies liegen; am Ende tritt Feinkies seitlich aus dem Lauf.
  let saat = daten.haus;
  const zufall = () => ((saat = (Math.imul(saat,1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 96; i++) {
    const t = i < 67 ? Math.pow(zufall(), 1.8) * .80 : .78 + .20*zufall(), kante = (zufall() < .5 ? -1 : 1) * (.38 + zufall()*.78);
    const quer = knick(t) + breite(t)*kante;
    const px = start[0]+dx*t*distanz-dz*quer, pz = start[1]+dz*t*distanz+dx*quer;
    const r = (.019 + .062 * zufall()) * (1 - .47*t), winkel = zufall()*Math.PI;
    const hoehe = r * (.36 + .46*zufall()), farbe = steine[i % steine.length];
    const spitze: Punkt = [px+r*.12,hoeheAn(px,pz)+hoehe,pz];
    const rand: Punkt[] = [];
    for (let k = 0; k < 4; k++) {
      const w = winkel + k*2*Math.PI/4, radius = r*(.8 + .4*zufall());
      const sx=px+Math.cos(w)*radius, sz=pz+Math.sin(w)*radius*.77;
      rand.push([sx,hoeheAn(sx,sz)-.003,sz]);
    }
    quad(spitze,rand[0],rand[1],rand[2],farbe,[0,1,0]);
    quad(spitze,rand[2],rand[3],rand[0],farbe,[0,1,0]);
  }
}

// Ortskonstanten aus derselben Bauakte ins Material backen. Keine Uniformupdates je Bild.
const vec2 = (u: number, v: number) => `vec2(${u.toFixed(5)}, ${v.toFixed(5)})`;
export const ABFLUSS_WAND_VERTEX = `
  vec2 bezug = (modelMatrix * vec4(transformed, 1.0)).xz - ${vec2(x,z)};
  vRohr = vec4(dot(bezug,${vec2(tx,tz)}), dot(bezug,${vec2(nx,nz)}), zustand.y,
    float(rolle < .5 || abs(rolle - 3.0) < .4));
`;

export const ABFLUSS_WAND = /* glsl */ `
  if (abs(vRohr.x) < 1.87 && abs(vRohr.y) < .19 && vRohr.w > .99 && vRohr.z < 6.9) {
    float h = max(vRohr.z,0.0);
    float fuss = 1.0-smoothstep(.13,1.15,h);
    float leck = 1.0-smoothstep(2.45,2.70,h);
    float aussen = .065 + .29*leck + .69*fuss;
    float fleck = rohrKorn(vRohr.xz * vec2(6.7,1.65)), laeufer = rohrKorn(vRohr.xz * vec2(27.0,3.6));
    float dist = abs(vRohr.x + .15*(fleck-.5) + .065*(laeufer-.5));
    float nass = (1.0-smoothstep(.04,aussen*(.8+.52*fleck),dist))*(.66+.32*laeufer);
    float salz = (1.0-smoothstep(.025,.11,abs(dist-aussen*.77))) * (leck*.55+fuss*.3) * smoothstep(.44,.69,laeufer);
    diffuseColor.rgb *= mix(vec3(1.0),vec3(.34,.39,.25),nass);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38,.37,.30), salz*.52);
    roughnessFactor = mix(roughnessFactor,.67,nass);
  }`;

export const ABFLUSS_KORN = /* glsl */ `
  float rohrHash(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*.1031);
    a += dot(a,a.yzx + 33.33);
    return fract((a.x+a.y)*a.z);
  }
  float rohrKorn(vec2 p) {
    vec2 g = floor(p), f = fract(p); f *= f*(3.0-2.0*f);
    return mix(mix(rohrHash(g),rohrHash(g+vec2(1,0)),f.x),mix(rohrHash(g+vec2(0,1)),rohrHash(g+vec2(1)),f.x),f.y);
  }`;

/** Begrenzte Materialmaske für Gartenboden und Asphalt mit derselben Anschlusslinie. */
export function auswaschungGlsl(ort: string, korn: string) {
  return /* glsl */ `
    vec2 vonRohr = ${ort} - ${vec2(...start)};
    vec2 laufRichtungRohr = ${vec2(dx,dz)};
    float lauf = dot(vonRohr,laufRichtungRohr) / ${distanz.toFixed(5)};
    float querLauf = dot(vonRohr,${vec2(-dz,dx)});
    float auswaschungRohr = 0.0, wasserfilmRohr = 0.0, sedimentRohr = 0.0;
    if (lauf > -.05 && lauf < 1.08 && abs(querLauf) < 1.18) {
      float t = clamp(lauf,0.0,1.0);
      float b = .21 + .21*exp(-12.0*t) + .21*t*t;
      float mitte = .39*sin(t*6.28318)*sin(t*3.14159);
      float q = querLauf-mitte;
      float d = abs(q + .095*(${korn}-.5));
      float abstandLoch = length(vec2(lauf*${distanz.toFixed(5)}, q));
      float spritzloch = 1.0-smoothstep(.10,.55,abstandLoch);
      float nass = smoothstep(-.016,.035,lauf) * (1.0-smoothstep(.80,.99,lauf));
      auswaschungRohr = max(spritzloch, (1.0-smoothstep(.22*b,b+.21,d))*nass);
      wasserfilmRohr = max(spritzloch*spritzloch, (1.0-smoothstep(.035,.13 + .085*(${korn}),d))*nass);
      float auslauf = smoothstep(.71,.92,lauf)*(1.0-smoothstep(.98,1.07,lauf));
      float zunge = abs(q - .22*sin(8.0*t) - .12*(${korn}-.5));
      sedimentRohr = auslauf * (1.0-smoothstep(.17,.87,zunge)) * (.57+.43*${korn});
    }`;
}
