/** Lager und Kampfeffekte teilen dasselbe Ausgabegerät, mit getrennten Pegelreglern. */
let geraet: AudioContext | null = null;

export function audiogeraet(): AudioContext | null {
  if (geraet || typeof window === 'undefined') return geraet;
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (C) {
    try { geraet = new C(); } catch { /* Erneuter Versuch innerhalb der nächsten Eingabegeste. */ }
  }
  return geraet;
}
