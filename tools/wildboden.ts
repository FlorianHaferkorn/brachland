/** D1724 · Ein Prozess pro Region wie in spielwelt.ts. Gesellschaft, Ortsnähe und
 * abgewiesene Würfe am Rand der 10-m-Zellen backen, keine Pflanzenpositionen. */
import { writeFileSync } from 'node:fs';
import { wildprobe } from '../tests/wildprobe.js';

const id=process.argv[2];
if(!['oental','fahlmoos','aschefeld'].includes(id)) throw Error('Region fehlt');
const {wild}=await wildprobe(id);
const {wildboden}=await import('../src/world/wildwuchs.js');
writeFileSync('content/wildboden-'+id+'.json', JSON.stringify(wildboden(wild))+'\n');
