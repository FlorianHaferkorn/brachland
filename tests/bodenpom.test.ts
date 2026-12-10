/** D559: Parallax Occlusion Mapping am Boden — Gewicht, Lagenzahl und Shadertext. */
import { BODEN_POM_LICHT_GLSL, FELS_POM, FELS_POM_GLSL, FELS_POM_PARS, BODEN_POM, BODEN_POM_GLSL, BODEN_POM_PARS, bodenPomGewicht, bodenPomSchritte } from '../src/world/bodenpom.js';

let ok = 0, fehler = 0;
function pruefe(name: string, gut: boolean, info = '') {
  console.log('  ' + (gut ? '✓' : '✗') + ' ' + name + ' ' + info); gut ? ok++ : fehler++;
}

console.log('Gewicht und Lagen');
pruefe('voll nah, steiler Blick, ebener Boden', bodenPomGewicht(3, 0.6, 1) === 1);
pruefe('aus jenseits nahEnde', bodenPomGewicht(BODEN_POM.nahEnde + 0.1, 0.6, 1) === 0);
pruefe('aus bei streifendem Blick', bodenPomGewicht(3, 0.05, 1) === 0);
pruefe('aus am steilen Hang (Fels triplanar)', bodenPomGewicht(3, 0.6, 0.75) === 0);
pruefe('weicher Übergang im Abstand', bodenPomGewicht(8, 0.6, 1) > 0 && bodenPomGewicht(8, 0.6, 1) < 1);
pruefe('senkrecht wenige Lagen', bodenPomSchritte(1) === BODEN_POM.schritteMin);
pruefe('streifend viele Lagen', bodenPomSchritte(0) === BODEN_POM.schritteMax);
pruefe('Schutt tiefer als Laub und Erde (Steine)', BODEN_POM.tiefe[2] > BODEN_POM.tiefe[0] && BODEN_POM.tiefe[2] > BODEN_POM.tiefe[1]);

console.log('Shadertext');
pruefe('Schleife mit fester Obergrenze', BODEN_POM_GLSL.includes(`i < ${BODEN_POM.schritteMax}`));
pruefe('hinter eigenem Define', BODEN_POM_GLSL.includes('#ifdef BODENPOM') && BODEN_POM_PARS.includes('#ifdef BODENPOM'));
pruefe('Ableitungen vor der Verzweigung', BODEN_POM_GLSL.indexOf('dFdx(uvWiese)') < BODEN_POM_GLSL.indexOf('if (pomGewicht'));
pruefe('alle drei Scan-UVs folgen dem Versatz', ['uvWiese +=', 'uvWald +=', 'uvSchutt +='].every(t => BODEN_POM_GLSL.includes(t)));

console.log('Eigenschatten (D563) und Fels-Relief (D564)');
pruefe('Schattenstrahl nur im Sonnenlicht (erste Richtung)', BODEN_POM_LICHT_GLSL.includes('UNROLLED_LOOP_INDEX == 0') && BODEN_POM_LICHT_GLSL.includes('bodenPomSchatten'));
pruefe('Schattenfunktion in den Deklarationen', BODEN_POM_PARS.includes('float bodenPomSchatten('));
pruefe('Fels-Höhe triplanar aus dem Alpha', FELS_POM_PARS.includes('uFelsFarbe') && FELS_POM_PARS.includes('.a * achse.x'));
pruefe('Fels-Versatz verschiebt alle drei Projektionen', FELS_POM_GLSL.includes('felsUv +=') && FELS_POM_GLSL.includes(`< ${FELS_POM.schritteMax}`));
pruefe('Fels-Relief tiefer als Boden, aber unter 20 cm', FELS_POM.tiefe > Math.max(...BODEN_POM.tiefe) && FELS_POM.tiefe < 0.2);
console.log(`\n${ok} bestanden, ${fehler} fehlgeschlagen`);
if (fehler) process.exit(1);
