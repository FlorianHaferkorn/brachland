/** Kühle Dämmerung am Torfstadel (D1430): Lichtwerte nur für diesen Ort, im Muster der Ortslichter von `milbingerlicht.ts`. */
import * as THREE from 'three';
import { LATERNE } from './torfstadel.js';

/** Die Sonne ist unter dem Horizont. Gerichtet bleibt nur der hellere Westhimmel, deshalb schwach und mit weichem Schatten. */
export const MOORABEND = {
  sonnenstand: new THREE.Vector3(-88, 96, 34),
  sonne: new THREE.Color('#b3b8c8'), himmel: new THREE.Color('#9296ae'), erde: new THREE.Color('#403e3e'), dunst: new THREE.Color('#3f5168'),
  nebelNah: 22, nebelFern: 210, direkt: .42, hemisphaere: 1.75, umfeld: .42, belichtung: 1.6, schatten: .55,
} as const;
/** Beleuchtungsstärke des Himmels auf waagerechtem Boden in Spieleinheiten. */
export const himmelslicht = (): number => { const c = MOORABEND.himmel; return (.2126 * c.r + .7152 * c.g + .0722 * c.b) * MOORABEND.hemisphaere; };
/** Lichtstärke der Laterne in Spieleinheiten: 10 cd stehen zu 0,35 lx Himmel wie `laternenstaerke` zu `himmelslicht`. */
export const laternenstaerke = (): number => LATERNE.candela / LATERNE.himmelLux * himmelslicht();
export const LATERNENFARBE = new THREE.Color(1, .42, .10);
