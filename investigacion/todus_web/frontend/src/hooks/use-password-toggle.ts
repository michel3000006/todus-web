import { useState } from 'react';

/** Botón de ojo para campos de contraseña. */
export function usePasswordToggle() {
  const [visible, setVisible] = useState(false);
  return {
    type: visible ? ('text' as const) : ('password' as const),
    visible,
    toggle: () => setVisible(value => !value),
  };
}
