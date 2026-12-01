// Sondeo del directo (D11): sustituye el Durable Object con WebSocket de Ordizia_Rugby (services/liveService.ts).
// Lógica pura para poder probarla sin navegador; el DOM se actualiza en components/LiveMatch.astro.
import { safeWebUrl, youtubeEmbedUrl } from '../../../shared/safeUrls';

export const LIVE_KEYS = ['live_match_url', 'live_match_2_url'] as const;
export const LIVE_POLL_MS = 60_000;
export type LiveValues = Record<(typeof LIVE_KEYS)[number], string>;
export interface LiveChannel { embed: string; external: string }

/** Canales como en LiveMatch.tsx: iframe solo para YouTube y enlace externo para cualquier URL HTTPS. */
export const liveChannels = (values: LiveValues): LiveChannel[] =>
  LIVE_KEYS.map(key => ({ embed: youtubeEmbedUrl(values[key]), external: safeWebUrl(values[key], false) }));

/** Respuesta de GET /api/live; cualquier forma inesperada se trata como error (se conserva el último valor). */
export function parseLive(data: unknown): LiveValues {
  const record = data as Partial<Record<string, unknown>> | null;
  if (!record || typeof record !== 'object' || LIVE_KEYS.some(key => typeof record[key] !== 'string')) throw new Error('invalid');
  return { live_match_url: record.live_match_url as string, live_match_2_url: record.live_match_2_url as string };
}

interface PollerOptions {
  initial: LiveValues;
  fetchLive: () => Promise<unknown>;
  isVisible: () => boolean;
  onChange: (values: LiveValues) => void;
}

/** tick(): no consulta con la pestaña oculta; si la API falla, conserva el último valor; avisa solo si cambia una URL. */
export function createLivePoller({ initial, fetchLive, isVisible, onChange }: PollerOptions) {
  let current = initial;
  let busy = false;
  return {
    get current() { return current; },
    async tick(): Promise<void> {
      if (busy || !isVisible()) return;
      busy = true;
      try {
        const next = parseLive(await fetchLive());
        if (LIVE_KEYS.some(key => next[key] !== current[key])) { current = next; onChange(next); }
      } catch { /* Sin red o API caída: se mantiene lo que se está viendo. */ }
      finally { busy = false; }
    },
  };
}
