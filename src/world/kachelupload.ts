import * as THREE from 'three';
import { ORTSPARAMETER } from '../spiel/zielort.js';

const MINDEST_BYTES = 256 * 1024;
/** Größtes Stück je Bild. Ein Hauspuffer in einem Aufruf hielt das Spiel auf dem M1 knapp 0,3 s an (D725). */
const STUECK_BYTES = 2 * 1024 * 1024;

/** `?uploadstueck=0` lädt zum Vergleich wieder in einem Aufruf. */
const STUECKWEISE = ORTSPARAMETER.get('uploadstueck') !== '0';

/**
 * Bereitet die WebGL-Puffer einer noch nicht sichtbaren Kachelgruppe vor.
 * Three lädt im Projektionsschritt alle Attribute und bindet anschließend
 * den Index. Der leere Zeichenbereich verhindert die Rasterung.
 * Große Attribute belegen dabei nur Speicher; ihr Inhalt folgt über `bereit()` in Stücken, eines je Bild.
 */
export function baueKachelupload(gl: THREE.WebGLRenderer) {
  const ziel = new THREE.WebGLRenderTarget(1, 1);
  const szene = new THREE.Scene();
  const kamera = new THREE.Camera();
  const material = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const platzhalter = new THREE.PlaneGeometry(1, 1);
  const traeger = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(platzhalter, material);
  traeger.frustumCulled = false;
  szene.add(traeger);

  function lade(geometrie: THREE.BufferGeometry): void {
    const vorher = gl.getRenderTarget();
    const face = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel();
    const { start, count } = geometrie.drawRange;
    traeger.geometry = geometrie;
    geometrie.setDrawRange(0, 0);
    try {
      gl.setRenderTarget(ziel);
      gl.render(szene, kamera);
    } finally {
      gl.setRenderTarget(vorher, face, mip);
      geometrie.setDrawRange(start, count);
      traeger.geometry = platzhalter;
    }
  }

  const webgl = gl.getContext();
  const kontext = 'fenceSync' in webgl ? webgl : null;
  let ausstehend: WebGLSync | null = null;
  let offen: { geometrie: THREE.BufferGeometry; puffer: WebGLBuffer; daten: Uint8Array; ab: number }[] = [];
  lade(platzhalter);

  /** Three lädt neue Attribute immer ganz. Für die Dauer dieses Aufrufs legen große Felder nur ihren Speicher an. */
  function ladeInStuecken(k: WebGL2RenderingContext, geometrie: THREE.BufferGeometry): void {
    const original = k.bufferData as (art: number, daten: ArrayBufferView | number, nutzung: number) => void;
    k.bufferData = ((art: number, daten: ArrayBufferView, nutzung: number) => {
      if (!ArrayBuffer.isView(daten) || daten.byteLength <= MINDEST_BYTES) { original.call(k, art, daten, nutzung); return; }
      original.call(k, art, daten.byteLength, nutzung);
      const puffer = k.getParameter(art === k.ELEMENT_ARRAY_BUFFER ? k.ELEMENT_ARRAY_BUFFER_BINDING : k.ARRAY_BUFFER_BINDING) as WebGLBuffer;
      offen.push({ geometrie, puffer, daten: new Uint8Array(daten.buffer, daten.byteOffset, daten.byteLength), ab: 0 });
    }) as typeof k.bufferData;
    try { lade(geometrie); } finally { k.bufferData = original as typeof k.bufferData; }
    // Ein verworfener Auftrag gibt seine Puffer frei; danach darf nichts mehr hineinschreiben.
    const verwerfen = () => {
      geometrie.removeEventListener('dispose', verwerfen);
      offen = offen.filter(o => o.geometrie !== geometrie);
    };
    geometrie.addEventListener('dispose', verwerfen);
  }

  function ladeStueck(k: WebGL2RenderingContext): void {
    for (let rest = STUECK_BYTES; rest > 0 && offen.length;) {
      const o = offen[0], bytes = Math.min(rest, o.daten.byteLength - o.ab);
      // Dieses Bindeziel nimmt Eckpunkte und Indizes, und Three merkt sich dafür keinen Zustand.
      k.bindBuffer(k.COPY_WRITE_BUFFER, o.puffer);
      k.bufferSubData(k.COPY_WRITE_BUFFER, o.ab, o.daten.subarray(o.ab, o.ab + bytes));
      o.ab += bytes; rest -= bytes;
      if (o.ab === o.daten.byteLength) offen.shift();
    }
    k.bindBuffer(k.COPY_WRITE_BUFFER, null);
  }
  return {
    /** Einmal je Bild fragen: Solange Stücke offen sind, lädt der Aufruf das nächste. */
    bereit(): boolean {
      if (!kontext) return true;
      if (offen.length) {
        ladeStueck(kontext);
        if (!offen.length) ausstehend = kontext.fenceSync(kontext.SYNC_GPU_COMMANDS_COMPLETE, 0);
        return false;
      }
      if (!ausstehend) return true;
      if (kontext.clientWaitSync(ausstehend, 0, 0) === kontext.TIMEOUT_EXPIRED) return false;
      kontext.deleteSync(ausstehend);
      ausstehend = null;
      return true;
    },
    ladeGrossenPuffer(geometrie: THREE.BufferGeometry): boolean {
      const byte = Object.values(geometrie.attributes).reduce((summe, a) => summe + a.array.byteLength,
        geometrie.index?.array.byteLength ?? 0);
      if (byte < MINDEST_BYTES) return false;
      if (kontext && STUECKWEISE) ladeInStuecken(kontext, geometrie);
      else lade(geometrie);
      // Die reguläre Bildausgabe übermittelt auch diese Marke an den Treiber.
      if (kontext && !offen.length) ausstehend = kontext.fenceSync(kontext.SYNC_GPU_COMMANDS_COMPLETE, 0);
      return true;
    },
    dispose() {
      offen = [];
      if (ausstehend) kontext?.deleteSync(ausstehend);
      platzhalter.dispose();
      ziel.dispose();
      material.dispose();
    },
  };
}
