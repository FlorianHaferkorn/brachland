/**
 * Seit 01.01.2027 gilt als Vorgabe: Regenten werden nur noch erlöst (D1774, D1802). Die alte Regel bleibt mit
 * `?erloesen=0` erreichbar, und alte Stände tragen direkt gereinigte Regenten. Tests dazu laden diese Datei als ERSTEN Import,
 * damit `erloesung.ts` die Adresse schon vorfindet. Die neue Regel prüfen `erloesung`, `erloesen-*`, `liegende` und `geschichte`.
 */
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?erloesen=0'), configurable: true, writable: true });
export {};
