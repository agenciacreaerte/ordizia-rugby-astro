# Ordizia Rugby — web estática (Astro) + Workers

Monorepo con npm workspaces: `web` (Astro estático), `api` (Worker `ordizia-api`), `admin` (Worker `ordizia-admin` + panel React) y `shared/`. Plan: `../PLAN_MIGRACION_ASTRO.md`.

## Local (sin cuenta de Cloudflare)

```
npm install
cp admin/.dev.vars.example admin/.dev.vars
npm run db:local        # aplica migrations/ a la D1 local (.wrangler/state)
npm run dev:api         # http://127.0.0.1:8787/api/live
npm run dev:admin       # http://127.0.0.1:8788 (compila el panel y arranca el Worker)
npm run dev:web         # astro dev
npm test                # vitest
npm run build           # typecheck + web/dist + admin/dist
```

Los dos Workers comparten la D1 y el R2 locales (`--persist-to .wrangler/state`). El modo de desarrollo de Access (`ACCESS_DEV_EMAIL`) solo funciona con `ENVIRONMENT=local` y host `localhost`/`127.0.0.1`.
