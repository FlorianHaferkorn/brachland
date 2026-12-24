/** Meldet viermal je Sekunde, was in Griffweite liegt: das eigene Bündel (D911), eine Fundwaffe (D912). */
import { useEffect, useRef, useState } from 'react';

export function benutzeNaehe<T extends string>(an: boolean, lies: () => T | null): T | null {
  const jetzt = useRef(lies); jetzt.current = lies;
  const [nah, setNah] = useState<T | null>(null);
  useEffect(() => {
    if (!an) return;
    const takt = setInterval(() => setNah(jetzt.current()), 250);
    return () => clearInterval(takt);
  }, [an]);
  return nah;
}
