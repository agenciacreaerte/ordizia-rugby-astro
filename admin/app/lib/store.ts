// Estado compartido del panel: datos del Escritorio (publicación, recuentos de D1, solicitudes nuevas) y tema.
// Se recarga tras cada escritura (onWrite) para que «Cambios sin publicar» esté siempre al día.
import { useSyncExternalStore } from 'react';
import { api, onWrite, type Dashboard } from '../adminApi';

let dashboard: Dashboard | undefined;
let dashboardError = '';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export async function refreshDashboard() {
  try { dashboard = await api.dashboard(); dashboardError = ''; }
  catch (error) { dashboardError = error instanceof Error ? error.message : 'Error inesperado'; }
  emit();
}
onWrite(() => { void refreshDashboard(); });

export const useDashboard = () => ({
  dashboard: useSyncExternalStore(subscribe, () => dashboard),
  error: useSyncExternalStore(subscribe, () => dashboardError),
});

// Tema: claro, oscuro o el del sistema (index.html lo aplica antes de pintar).
export type Theme = 'light' | 'dark' | 'system';
const THEME_KEY = 'ore-admin-theme';
let theme: Theme = (() => { try { const saved = localStorage.getItem(THEME_KEY); return saved === 'light' || saved === 'dark' ? saved : 'system'; } catch { return 'system'; } })();
const media = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => { document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches)); emit(); };
media.addEventListener('change', applyTheme);
export function setTheme(next: Theme) {
  theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch { /* sin almacenamiento */ }
  applyTheme();
}
export const useTheme = () => useSyncExternalStore(subscribe, () => theme);
export const useIsDark = () => useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('dark'));
