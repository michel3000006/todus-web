import { useEffect, useState } from 'react';
import { metaRepo } from '@/lib/db/repositories/app-meta';

/** Lee el teléfono recordado en IndexedDB (nunca la contraseña). */
export function usePhoneHint(): string | null {
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    metaRepo
      .get('phoneHint')
      .then(value => {
        if (alive && typeof value === 'string' && value) setHint(value);
      })
      .catch(() => {
        // IndexedDB puede estar bloqueada (modo privado); el login sigue funcionando.
      });
    return () => {
      alive = false;
    };
  }, []);

  return hint;
}
