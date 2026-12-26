/** D1353, D1354: Setzt `?dorfneu=1`, bevor `held.ts` geladen wird. Muss der erste Import des Tests sein. Entfällt, sobald Förster und Schmiedin Vorgabe sind. */
(globalThis as { location?: { search: string } }).location = { search: '?dorfneu=1&straehnen=0' };
export {};
