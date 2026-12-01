// Estado de publicación y botón Publicar (plan §5).
// PUBLISH_MODE=local: solo registra la fila en publications y devuelve el comando a ejecutar.
// PUBLISH_MODE=github: workflow_dispatch de publish.yml (preparado; se activa en C1 con GITHUB_REPO y GITHUB_TOKEN).
import { fail, json } from '../../shared/http';
import { purgeTrash } from './cms';

export interface PublishEnv { DB: D1Database; PUBLISH_MODE?: string; GITHUB_REPO?: string; GITHUB_TOKEN?: string }

async function revisions(db: D1Database) {
  const row = await db.prepare(`SELECT (SELECT version FROM content_revision WHERE id=1) AS revision,
    (SELECT MAX(revision) FROM publications) AS published,
    (SELECT requested_at FROM publications ORDER BY id DESC LIMIT 1) AS last_at,
    (SELECT requested_by FROM publications ORDER BY id DESC LIMIT 1) AS last_by`).first<{ revision: number; published: number | null; last_at: number | null; last_by: string | null }>();
  return { revision: row?.revision ?? 0, published: row?.published ?? null, lastAt: row?.last_at ?? null, lastBy: row?.last_by ?? null };
}

export async function status(env: PublishEnv) {
  const state = await revisions(env.DB);
  return json({ ...state, pending: state.published === null || state.revision > state.published, mode: env.PUBLISH_MODE ?? 'disabled' });
}

async function dispatchWorkflow(env: PublishEnv) {
  if (!env.GITHUB_REPO || !env.GITHUB_TOKEN) fail(503, 'publish_unconfigured');
  const response = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/publish.yml/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ordizia-admin' },
    body: JSON.stringify({ ref: 'main' }),
  });
  if (response.status !== 204) {
    // Estado y mensaje de GitHub (sin el token) para diagnosticar con wrangler tail o Workers Logs.
    console.error('workflow_dispatch', response.status, (await response.text()).slice(0, 300));
    fail(502, 'publish_failed');
  }
}

export async function publish(env: PublishEnv, email: string) {
  const mode = env.PUBLISH_MODE;
  if (mode !== 'local' && mode !== 'github') return fail(503, 'publish_disabled');
  await purgeTrash(env.DB); // papelera de más de 30 días (L9)
  const { revision } = await revisions(env.DB);
  if (mode === 'github') await dispatchWorkflow(env);
  await env.DB.prepare('INSERT INTO publications(requested_at, requested_by, revision, target) VALUES(?,?,?,?)')
    .bind(Date.now(), email, revision, mode === 'local' ? 'local' : 'preview').run();
  return json({ mode, revision, ...(mode === 'local' ? { command: 'npm run publish:local' } : {}) }, 201);
}
