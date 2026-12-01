// Devuelve el foco al elemento que abrió el diálogo al cerrarlo (con Esc o un botón).
// Radix solo lo hace con su propio Trigger; aquí los diálogos se abren por estado o por la URL.
import { useRef } from 'react';

export function useRestoreFocus(props: { onOpenAutoFocus?: (event: Event) => void; onCloseAutoFocus?: (event: Event) => void }) {
  const previous = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => { previous.current = document.activeElement as HTMLElement | null; props.onOpenAutoFocus?.(event); },
    onCloseAutoFocus: (event: Event) => {
      props.onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      const target = previous.current;
      if (target && target !== document.body && target.isConnected) target.focus();
    },
  };
}
