export type HeldAnsicht = 'ganz' | 'gesicht';

const AUSSCHNITTE = {
  ganz: { zielY: 0.92, fov: 29, halbhoehe: 1.04, halbbreite: 0.54, tiefe: 0.44 },
  gesicht: { zielY: 1.65, fov: 17, halbhoehe: 0.24, halbbreite: 0.29, tiefe: 0.28 },
} satisfies Record<HeldAnsicht, {
  zielY: number; fov: number; halbhoehe: number; halbbreite: number; tiefe: number;
}>;

/** Abstand für das Seitenverhältnis der Vorschaufläche, in Modellmetern. */
export function heldVorschauKamera(ansicht: HeldAnsicht, aspekt: number) {
  const { zielY, fov, halbhoehe, halbbreite, tiefe } = AUSSCHNITTE[ansicht];
  const halbfeld = Math.max(halbhoehe, halbbreite / Math.max(0.1, aspekt));
  return { zielY, fov, entfernung: tiefe + halbfeld / Math.tan(fov * Math.PI / 360) };
}
