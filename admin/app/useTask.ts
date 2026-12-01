// Estado común de cada sección: ocupado, error y cambios sin guardar (con aviso al salir).
import { useState } from 'react';
import { errorText } from './adminApi';
import { useUnsavedGuard } from './useUnsavedGuard';
import { sanitizeArticleHtml } from '../../shared/sanitizeHtml';

export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  useUnsavedGuard(dirty);
  /** Ejecuta una operación; devuelve false si falla (el mensaje queda en error). */
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await task(); return true; } catch (err) { setError(errorText(err)); return false; } finally { setBusy(false); }
  };
  return { busy, setBusy, error, setError, dirty, setDirty, run };
}

/** Confirmación antes de sustituir un formulario con cambios (canReplaceDraft del panel antiguo). */
export const canReplace = (dirty: boolean) => !dirty || confirm('Hay cambios sin guardar en este formulario. ¿Descartarlos y editar otro elemento?');

// Un editor vacío emite <p></p>: tampoco es un cambio si el texto guardado está vacío.
const blank = (html: string) => !html.replace(/<p>(\s|<br\s*\/?>)*<\/p>/g, '').trim();
/** RichTextEditor reemite el contenido saneado al montarse (p. ej. &nbsp; → U+00A0): no es un cambio. */
export const sameText = (value: string, current: string) => value === current || value === sanitizeArticleHtml(current) || (blank(value) && blank(current));
