/** Vor allen anderen Modulen einbinden: Die Oberfläche liest ihre Adresse beim Laden. */
Object.assign(globalThis, { location: { search: '?controller=1' } });
