/** D568. Die beiden OSM-Arme verlaufen von West nach Ost. Der 25-m-Höhenraster
 * enthält die Böschungen und Wege, aber keine belastbare Gewässersohle. */
import strom from '../../content/stauwehr-stroemung.json';
import type { Weltdaten } from './osm.js';

function weich(a: number, b: number, v: number) {
  const t = Math.max(0, Math.min(1, (v-a)/(b-a)));
  return t*t*(3-2*t);
}
// D571. Jedes Ufer hat seine eigene Folge aus Vorsprüngen und Buchten.
// Die Wasserkante bleibt im fein gerasterten Band. Bei der Annäherung
// an den Rand nimmt der seitliche Abtrag allmählich ab.
function uferkante(breite: number, versatz: number) {
  const b = Math.max(.69,breite+versatz);
  return b<=2.02 ? b : 2.02+(b-2.02)/(1+(b-2.02)/.67);
}
export function armpegel(x: number, nord: boolean) {
  const reihe = nord ? strom.nord : strom.sued;
  for (let i=1; i<reihe.length; i++) {
    const [a,y] = reihe[i-1], [b,h] = reihe[i];
    if (x<=b) return y + (h-y)*Math.max(0,(x-a)/(b-a));
  }
  return reihe[reihe.length-1][1];
}

export function baueWehrbett(welt: Weltdaten, breite: number, tiefe: number) {
  const [s,w,n,o] = welt.bbox;
  const arme: {a:number; b:number; z:number; steigung:number; nord:boolean}[] = [];
  for (const linie of welt.linien) {
    if (linie.art !== 'stream') continue;
    const punkte = linie.punkte.map(([lat,lon])=>[((lon-w)/(o-w)-.5)*breite, ((n-lat)/(n-s)-.5)*tiefe]);
    for (let i=1; i<punkte.length; i++) {
      const [a,z] = punkte[i-1], [b,q] = punkte[i];
      if (b<=a || b<1022 || a>1165 || Math.min(z,q)>897 || Math.max(z,q)<835) continue;
      arme.push({a,b,z,steigung:(q-z)/(b-a),nord:z<846 || (a<1091 && z<854)});
    }
  }
  if (!arme.length) return undefined;
  function profil(x: number, z: number) {
    if (x<=1022 || x>=1165 || z<835 || z>902) return;
    let u = 5, nord = false;
    for (const arm of arme) {
      if (x<arm.a || x>arm.b) continue;
      const d = z-(arm.z+(x-arm.a)*arm.steigung);
      if (Math.abs(d)<Math.abs(u)) { u=d; nord=arm.nord; }
    }
    if (Math.abs(u)>=3.6 || (nord && x<=1066)) return;
    // Die Spielroute beginnt im Zulauf des Südarms. Dort erzeugte das
    // grobe Raster kurz vor dem Steg eine Gegensteigung mit einem künstlichen Wasserfall.
    const einfluss = (nord ? weich(1066,1076,x) : weich(1022,1036,x))*(1-weich(1157,1165,x));
    // Wechselseitige Kieszungen. Die tiefste Rinne wandert an die Außenseite,
    // die flache Gegenseite trägt eine breitere, leicht gestufte Kiesbank.
    const t = x-1100+(nord?0:17);
    // Zwei unterschiedliche Uferlinien. Das Hochwasser hat am Außenbogen
    // ausgespült und etwas weiter stromab am Innenbogen Kies abgesetzt.
    // Die gepackten Baumfüße liegen jenseits der 3,55-m-Schutzzone.
    const phase = t*.233+.72*Math.sin(t*.132+1.6);
    const bogen = .72*Math.sin(phase)+.28*Math.sin(t*.46+.8);
    const zunge = weich(.15,.89,Math.abs(.76*Math.sin(phase-.38)+.24*Math.sin(t*.46+.3)));
    const bruch = weich(.22,.91,.64*Math.sin(t*1.31)+.36*Math.cos(t*2.35+.65));
    let mitte = bogen*.78+.12*Math.sin(t*.69)+.065*Math.cos(t*1.84);
    let halb = Math.min(2.49-Math.abs(mitte),
      1.99+.26*Math.sin(t*.36+.4)+.09*Math.cos(t*1.24)-.45*zunge+.17*bruch);
    // Der Zulauf der Watstrecke behält sein Profil. Unterhalb folgen auf
    // kurze Ausbrüche im Ufer längere, flach ausstreichende Kiesfächer.
    const ab = weich(1069,1077,x);
    const links = weich(.04,.93,.7*Math.sin(t*.63+.9)+.3*Math.sin(t*1.49));
    const rechts = weich(.04,.93,.65*Math.cos(t*.52-.7)+.35*Math.cos(t*1.63));
    const l = uferkante(halb-mitte,.32-.98*links+.14*Math.sin(t*1.87));
    const r = uferkante(halb+mitte,.32-.98*rechts+.14*Math.cos(t*2.08));
    mitte += ab*((r-l)*.5-mitte);
    halb += ab*((r+l)*.5-halb);
    const quer = u-mitte, rand = Math.abs(quer)-halb;
    const prall = weich(-.55,.55,quer* bogen);
    const kies = .045*Math.sin(x*3.1+z*2.7)*Math.sin(z*2.3-x*.42);
    const rinnenlage = (quer-.46*halb*bogen)/(halb-Math.sign(quer-.46*halb*bogen)*.46*halb*bogen);
    const rinnenTiefe = .73+.17*Math.sin(t*.36)+.34*Math.abs(bogen);
    const bank = zunge*(1-prall);
    const kolk = prall*bruch;
    let grund = rand<0
      ? -rinnenTiefe*Math.max(0,1-rinnenlage*rinnenlage)
        * (1-.72*bank*weich(-1.28,-.38,rand)+.19*kolk)
      : (.27+.56*prall-.13*bank)*rand+.09*weich(.24,.62,rand)
        + .23*kolk*weich(.02,.4,rand)+.11*bank*weich(.05,.46,rand)*(1-weich(.46,1.05,rand));
    // Vom Prallhang losgelöstes Geschiebe liegt in flachen Bänken auch
    // unter Wasser. Die äußere Schulter senkt sich zum alten Gelände hin,
    // statt an der ganzen Strecke einen gleich hohen Wall zu bilden.
    const faecher = Math.max(bank,quer<0 ? links : rechts);
    const flach = ab*faecher*weich(-1.28,-.35,rand)*weich(.18,.92,Math.abs(quer));
    grund += flach*(.19*rand-grund);
    if (rand>0) grund *= 1-.64*ab*weich(2.25,3.55,Math.abs(u));
    const pegel = armpegel(x,nord);
    const boden = pegel+grund+kies;
    const gewicht = einfluss*(1-weich(2.78,3.55,Math.abs(u)));
    return {pegel, boden, gewicht, einfluss, mitte, halb, rand, nord, u};
  }
  function umfasst(x:number,z:number,r:number) {
    if (x+r<1022 || x-r>1165 || z+r<835 || z-r>902) return false;
    return arme.some(p=>x+r>=p.a && x-r<=p.b &&
      Math.abs(z-p.z-(x-p.a)*p.steigung) <= 3.6 + r*Math.hypot(1,p.steigung));
  }
  // D572. Das grobe Querbett liegt im Rückstau südlich des modellierten
  // Arms stellenweise noch 60 cm unter der Staulinie. Hinter der schmalen
  // Erosionszone läuft die Kiesbank bis ins ansteigende Gelände aus.
  // Nur tiefe Stellen auffüllen. Das eigentliche Bett wird danach eingeschnitten.
  function suedbank(x: number, z: number, alt: number) {
    if (x<=1115 || x>=1165 || z<835 || z>902) return alt;
    const pegel = armpegel(x,false);
    if (alt>pegel+.55) return alt;
    for (const arm of arme) {
      if (arm.nord || x<arm.a || x>arm.b) continue;
      const u = z-(arm.z+(x-arm.a)*arm.steigung);
      if (u<=2.5 || u>=11) continue;
      const gewicht = weich(1115,1126,x)*(1-weich(1157,1165,x))
        *weich(2.5,2.78,u)*(1-weich(7,11,u));
      const kies = .044*Math.sin(x*.84+z*1.6)+.026*Math.cos(x*2.35-z);
      const bank = pegel+.12+.027*(u-2.5)+kies;
      const dh = bank-alt;
      // Weicher Übergang von der Kiesbank auf die ungestörte Böschung.
      return alt+gewicht*(Math.max(0,dh)+.025*Math.max(0,1-Math.abs(dh)/.1)**2);
    }
    return alt;
  }
  return {profil, umfasst, suedbank};
}
