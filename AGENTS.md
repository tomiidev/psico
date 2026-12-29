## Pulso · contexto para agentes

Antes de modificar el proyecto, leé [el mapa de trabajo](docs/contexto-agentes.md) y revisá `git status --short`. Conservá los cambios previos del usuario. La [guía de operación](docs/README.md) distingue la demo, producción local y Cloud.

- Trabajá en `src/`. La carpeta `legacy/` es histórica. Usá `npm run dev` para iniciar Next.js y la API de la demo juntos.
- Usá datos ficticios. Evitá exponer secretos, historias clínicas o contenido de `storage/` en commits, registros y pruebas.
- Para cambios en pacientes, verificá ambos servidores, la carga individual de fichas y las vistas de tarjetas, lista y sidebar. Los 40 pacientes corresponden a una base local concreta.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
