/** Das Feldbuch legt Schrift und wenige Messinglinien direkt über die ruhende Landschaft. */
export const FELDBUCH_CSS = `
.feldbuch {
  --schleier:
    linear-gradient(180deg, #090e0ded, #10161350 26%, #0d14112b 54%, #09100c80 80%, #080e0deb),
    linear-gradient(90deg, #0b100ede, #0c151111 48%, #0a110ebf);
  --tinte: #f8efda;
  --matt: #e2d9c4;
  --schnur: #f3cf8a;
  --kante: #d3b16c66;
  position: fixed;
  inset: 0;
  z-index: 60;
  box-sizing: border-box;
  display: flex;
  padding: max(env(safe-area-inset-top), 3vh) max(env(safe-area-inset-right), 5vw)
    max(env(safe-area-inset-bottom), 2vh) max(env(safe-area-inset-left), 5vw);
  color: var(--tinte);
  font: .9375rem/1.45 system-ui, sans-serif;
  text-shadow: 0 1px 4px #070d09;
  color-scheme: dark;
  accent-color: var(--schnur);
  scrollbar-color: #b6a37b transparent;
}
.feldbuch-band {
  inline-size: min(100%, 102rem);
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
}
.feldbuch-kopf {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: .25rem clamp(.75rem, 3vw, 4rem);
  border-bottom: 1px solid var(--kante);
  flex: none;
  padding-block: .5rem;
}
.feldbuch-titel {
  grid-area: 1 / 1;
  display: grid;
  grid-template-columns: auto auto;
  align-items: center;
  column-gap: .75rem;
  color: var(--schnur);
}
.feldbuch-titel::before { grid-row: 1 / 3; content: ""; width: 36px; height: 44px;
  background: url("data:image/svg+xml,%3Csvg%20xmlns=%22http%3A//www.w3.org/2000/svg%22%20viewBox=%220%200%2040%2048%22%20width=%2236%22%20height=%2244%22%20fill=%22none%22%20stroke=%22%23f3cf8a%22%3E%20%3Cpath%20d=%22M20%201%2036%2024%2020%2047%204%2024Z%20M20%208v33M20%2022l-7-8m7%2015%2010-12M10%2024l10%2012%209-10%22%20/%3E%20%3Cpath%20d=%22m20%206%203%206-3%205-3-5Z%22%20fill=%22%23f3cf8a%22%20/%3E%20%3C/svg%3E") center no-repeat;
}
.feldbuch-titel h2, .feldbuch-unterkopf h2, .feldbuch-lesetitel {
  color: var(--tinte);
  margin: 0;
  font: normal 1.55rem/1.2 Georgia, 'Times New Roman', serif;
  overflow-wrap: anywhere;
}
.feldbuch-titel h2 { font-size: clamp(1.45rem, 2.45vw, 2.25rem); letter-spacing: .045em; }
.feldbuch-titel span { font-size: .7rem; letter-spacing: .26em; text-transform: uppercase; }
.feldbuch-register, .feldbuch-aktionen {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .25rem;
}
.feldbuch-register { grid-area: 1 / 2; justify-content: center; }
.feldbuch-aktionen { grid-area: 1 / 3; justify-content: end; padding-right: 3rem; }
.feldbuch-kopf button, .feldbuch-unterkopf button, .feldbuch-gegenstand {
  box-sizing: border-box;
  min-block-size: 2.5rem;
  font: inherit;
  color: var(--tinte);
  background: transparent;
  cursor: pointer;
  overflow-wrap: anywhere;
  border: none;
  text-shadow: inherit;
  padding: .25rem .625rem;
}
.feldbuch-kopf button:hover, .feldbuch-unterkopf button:hover, .feldbuch-gegenstand:hover {
  background: #d5bc8524;
}
.feldbuch-register button {
  position: relative;
  font: 1.18rem/1.2 Georgia, 'Times New Roman', serif;
  letter-spacing: .045em;
  padding-inline: clamp(.625rem, 1.65vw, 1.875rem);
  border-block-end: 1px solid transparent;
}
.feldbuch-register button[aria-pressed="true"] {
  color: var(--schnur);
  background: linear-gradient(transparent, #c294462b);
  border-color: var(--schnur);
}
.feldbuch-register button[aria-pressed="true"]::after {
  content: "";
  position: absolute;
  bottom: -4px;
  left: calc(50% - 3px);
  width: 7px;
  height: 7px;
  background: var(--schnur);
  transform: rotate(45deg);
}
.feldbuch-aktionen button { color: var(--matt); font-size: .8125rem; }
.feldbuch-kopf .feldbuch-schliessen {
  grid-area: 1 / 3;
  justify-self: end;
  min-inline-size: 2.5rem;
  font: normal 1.7rem Georgia, serif;
  color: var(--schnur);
  border-left: 1px solid var(--kante);
}
.feldbuch-unterkopf {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  gap: .625rem 1rem;
  align-items: center;
  padding: .625rem;
  border-bottom: 1px solid var(--kante);
}
.feldbuch-inhalt {
  flex: 1 1 0%;
  box-sizing: border-box;
  overflow-y: auto;
  scrollbar-gutter: stable both-edges;
  overflow-wrap: anywhere;
  align-content: safe center;
}
.feldbuch-band:is([data-feldbuch-seite="einstellungen"], [data-feldbuch-seite="spielstaende"]) .feldbuch-inhalt,
.feldbuch-heft {
  max-inline-size: 51rem;
  width: 100%;
  margin-inline: auto;
  box-sizing: border-box;
  background: linear-gradient(90deg, #0a110eb8, #0d1412aa 80%, #0b131166);
  padding: 1rem;
}
.feldbuch-inhalt button:enabled { cursor: pointer; }
.feldbuch-inhalt button:enabled:hover { color: var(--schnur); }
.feldbuch :focus-visible, .feldbuch [data-menue-leseziel]:focus, .feldbuch-inhalt:focus {
  outline: 2px solid var(--schnur);
  outline-offset: -2px;
}
.feldbuch-hilfe {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .25rem .875rem;
  padding: .625rem 0;
  border-top: 1px solid var(--kante);
  color: var(--matt);
  font-size: .8125rem;
  overflow-wrap: anywhere;
}
.feldbuch-beutel {
  display: grid;
  block-size: 100%;
  max-block-size: 30rem;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.12fr);
  grid-template-rows: minmax(0, 1fr);
  grid-template-areas: "liste vorschau detail";
  gap: clamp(.5rem, 3vw, 3rem);
}
.feldbuch-beutelvorschau {
  grid-area: vorschau;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  min-inline-size: 0;
  min-block-size: 0;
}
.feldbuch-fundbild {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  min-block-size: 0;
  object-fit: contain;
  filter: drop-shadow(0 1rem 1rem #060b07a6);
}
.feldbuch-bestand {
  align-self: start;
  justify-self: stretch;
  min-inline-size: 0;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  margin: 0;
  border-block: 1px solid var(--kante);
  padding-block: clamp(.85rem, 1.8vw, 1.375rem);
}
.feldbuch-bestand > div {
  min-inline-size: 0;
  display: grid;
  align-content: start;
  gap: .375rem;
  padding-inline: clamp(.625rem, 1.5vw, 1.25rem);
}
.feldbuch-bestand > div + div { border-inline-start: 1px solid var(--kante); }
.feldbuch-bestand dt {
  color: var(--matt);
  font: .75rem/1.2 system-ui, sans-serif;
  letter-spacing: .085em;
}
.feldbuch-bestand dd {
  margin: 0;
  color: var(--schnur);
  font: 400 clamp(1.65rem, 3.2vw, 3rem)/1 Georgia, 'Times New Roman', serif;
  font-variant-numeric: lining-nums tabular-nums;
  overflow-wrap: anywhere;
}
.feldbuch-beutelliste, .feldbuch-beuteldetail {
  min-inline-size: 0;
  min-block-size: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}
.feldbuch-beutelliste {
  grid-area: liste;
  position: relative;
  display: grid;
  align-content: safe center;
  gap: 2px;
}
.feldbuch-gegenstand {
  min-inline-size: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: .625rem;
  padding: .875rem .875rem;
  border-inline-start: 2px solid transparent;
  border-block-end: 1px solid var(--kante);
  text-align: start;
  background: linear-gradient(90deg, #111b16ad, transparent);
  font: 1.125rem Georgia, serif;
}
.feldbuch-gegenstand[aria-pressed="true"] {
  background: linear-gradient(90deg, #a382465c, #3b34224a);
  border-inline-start-color: var(--schnur);
}
.feldbuch-gegenstand span:last-child {
  font-variant-numeric: tabular-nums;
  color: var(--schnur);
}
.feldbuch-beuteldetail {
  grid-area: detail;
  overflow-anchor: none;
  padding: clamp(.625rem, 2vw, 1.5rem);
  border-block: 1px solid var(--kante);
  background: linear-gradient(100deg, #0b1410ab, #0f191454);
}
.feldbuch-beuteldetail h2 { font-size: clamp(1.45rem, 3vw, 2.35rem); }
.feldbuch-wirkung { margin: .875rem 0 .25rem; color: var(--schnur); font-weight: 500; }
.feldbuch-kontext { margin: 0; color: var(--matt); font-size: .8125rem; }
.feldbuch-beschreibungsrahmen { display: flow-root; }
.feldbuch-beschreibung {
  margin: 1.25rem 0 0;
  padding-block-start: .875rem;
  border-block-start: 1px solid var(--kante);
  color: var(--matt);
  font: 1.125rem/1.55 Georgia, serif;
}
.feldbuch-heft summary { min-block-size: 2rem; cursor: pointer; }
.feldbuch-hefttext { margin: .5rem 0; color: var(--matt); font: 1rem/1.6 Georgia, 'Times New Roman', serif; }

/* Die Hilfe verwendet dieselbe Scrollfläche und dieselben Lesefokusse wie die Karte. */
.feldbuch-steuerung {
  border-block-start: 1px solid var(--kante);
  margin-block-start: .5rem;
  padding-block-start: .625rem;
}
.feldbuch-steuerung dl { margin: .375rem 0 0; }
.feldbuch-steuerung dl > div {
  padding: .375rem .5rem;
  border-block-end: 1px solid var(--kante);
}
.feldbuch-steuerung dt { font-weight: 600; }
.feldbuch-steuerung dd { margin: 0; color: var(--matt); }
.feldbuch-steuerung kbd { font: inherit; color: var(--schnur); }
.feldbuch-steuerung-hilfe {
  background: transparent;
  border: 0;
  color: var(--schnur);
  text-decoration: underline;
  cursor: pointer;
  font: inherit;
  padding: 0 .25rem;
  min-block-size: 1.5rem;
}

@media (max-width: 68rem) {
  .feldbuch-kopf { grid-template-columns: auto 1fr auto; padding-block: 0; }
  .feldbuch-aktionen { grid-area: 2 / 1 / 3 / -1; justify-content: center; padding: 0; }
  .feldbuch-aktionen button { min-block-size: 2rem; }
}
@media (max-width: 54rem), (max-height: 28rem) {
  .feldbuch-beutel {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
    grid-template-rows: 3.5rem minmax(0, 1fr);
    grid-template-areas: "liste vorschau" "liste detail";
    gap: .375rem .75rem;
  }
  .feldbuch-beutelvorschau { overflow: auto; }
  .feldbuch-bestand { border-block-end: 0; padding-block: .375rem; }
  .feldbuch-bestand > div { gap: .125rem; padding-inline: .5rem; }
  .feldbuch-bestand dt { font-size: .6875rem; letter-spacing: .045em; }
  .feldbuch-bestand dd { font-size: 1.25rem; }
  .feldbuch-gegenstand { padding: .5rem; font-size: 1rem; }
  .feldbuch-beuteldetail h2 { font-size: 1.3rem; }
}
@media (max-width: 36rem) {
  .feldbuch-beutel {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, .65fr) 3.5rem minmax(0, 1fr);
    grid-template-areas: "liste" "vorschau" "detail";
  }
  .feldbuch-register { grid-area: 2 / 1 / 3 / -1; }
  .feldbuch-aktionen { grid-row: 3; }
  .feldbuch-hilfe { justify-content: center; }
}
@media (max-height: 28rem), (max-width: 46rem) {
  .feldbuch { padding: .5rem 2vw; }
  .feldbuch-kopf { column-gap: .5rem; }
  .feldbuch-titel::before { display: none; }
  .feldbuch-titel { display: flex; flex-wrap: wrap; align-items: baseline; }
  .feldbuch-aktionen button { padding-inline: .325rem; }
  .feldbuch-hilfe { padding-block: .25rem; font-size: .75rem; }
  .feldbuch-beuteldetail { padding: .45rem; }
  .feldbuch-beschreibung, .feldbuch-wirkung { margin-top: .5rem; font: .9375rem/1.35 Georgia, serif; }
}
/* D820. Querformat mit wenig Höhe (640 × 360): Kopf, Hilfe und Beutel geben Karte und Bild den Platz. */
@media (max-height: 28rem) and (min-width: 36.01rem) {
  .feldbuch-kopf .feldbuch-register button { font-size: 1rem; min-block-size: 1.875rem; }
  .feldbuch-aktionen button { min-block-size: 1.75rem; }
  .feldbuch-hilfe { gap: 0 .5rem; padding-block: .125rem; font-size: .6875rem; line-height: 1.3; }
  .feldbuch-kartenhinweis { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .feldbuch-beutel {
    grid-template-columns: minmax(0, .9fr) minmax(0, .65fr) minmax(0, 1.45fr);
    grid-template-rows: minmax(0, 1fr);
    grid-template-areas: "liste vorschau detail";
  }
}
@media (max-height: 24rem) and (min-width: 36.01rem) {
  .feldbuch-beuteldetail { padding: .25rem .4rem; }
  .feldbuch-beuteldetail h2 { font-size: 1.25rem; }
  .feldbuch-kontext { line-height: 1.25; }
  .feldbuch-wirkung, .feldbuch-beschreibung { margin-top: .375rem; font-size: .9rem; }
  .feldbuch-beschreibung { padding-block-start: .375rem; }
}
`;
