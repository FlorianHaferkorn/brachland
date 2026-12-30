import { z } from 'zod';

const meter = z.number().finite();
const ort = z.tuple([meter,meter]);
const orte = z.array(ort).nonempty();
const hoehen = z.tuple([meter.positive(),meter.positive()]).refine(([a,b])=>a<b);
const bestand = z.array(z.tuple([meter,meter,meter.positive()])).nonempty();

export const Reihengarten = z.object({
  quelle:z.string().min(1), bezug:z.string().min(1), frontPx:z.tuple([meter,meter,meter])
    .refine(([links,tuer,rechts])=>links<tuer && tuer<rechts),
  bankPx:meter.positive(), einbindungM:meter.nonnegative(),
  birkeBhdM:meter.min(.12).max(.25), fernM:meter.positive(),
  nesselM:hoehen, brombeereM:hoehen, farn:orte,
  buche:orte, birke:orte, front:bestand, flanke:bestand,
  spreite:z.array(ort).length(10), gliedM:meter.positive(), decke:z.array(orte).nonempty(), streu:orte,
}).strict();
