/** Als erste Zeile laden: Der Regentest hängt den Film selbst an und braucht dafür die Materialien ohne Regen. */
Object.defineProperty(globalThis, 'location', { value: new URL('http://localhost/?regenbild=0'), configurable: true });
