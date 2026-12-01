// Aviso de cambios sin guardar (antes dirtySections en AdminPanel.tsx): al cerrar la pestaña y al cambiar de sección.
import { useEffect, useId } from 'react';

const dirty = new Set<string>();
const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };

export function useUnsavedGuard(isDirty: boolean) {
  const id = useId();
  useEffect(() => {
    if (!isDirty) return;
    dirty.add(id);
    if (dirty.size === 1) window.addEventListener('beforeunload', warn);
    return () => { dirty.delete(id); if (!dirty.size) window.removeEventListener('beforeunload', warn); };
  }, [id, isDirty]);
}

/** true si no hay cambios pendientes o el usuario acepta descartarlos. */
export const canLeave = () => dirty.size === 0 || confirm('Hay cambios sin guardar. ¿Salir y descartarlos?');
