/** D569. Freie Kamerafahrten im regulären Spiel, ohne Ortsprofil. */
export const bachblicke = {
  wiesenbach:{name:'Œntal',region:'oental',start:[606,-1468,0],blick:[614.04,22.87,-1459.23,606.29,18.87,-1467.99]},
  moorbach:{name:'Fahlmoos',region:'fahlmoos',start:[-675,-75,0],blick:[-671.65,19.54,-64.14,-675.5,15.54,-75.19]},
};
export function bachadresse(id) {
  const b = bachblicke[id];
  return '?region='+b.region+'&weltlook=1&absetzen='+b.start+'&kamera='+b.blick+'&fov=56&zeit=.26&ortlicht=1';
}
