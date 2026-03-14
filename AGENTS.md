# AGENTS

## Project Purpose

This repository is a static web app template. Production output must be a single `dist/` directory containing deployable static files only.

## Stack

- React 19
- Tailwind CSS 4
- Vite 7
- TypeScript
- Bun is the expected package manager in this workspace

## Commands

```bash
bun install
bun run dev
bun run build
bun run preview
```

## Working Rules

- Keep the app static-only. Do not add server routes, Bun `serve()`, SSR, or backend runtime requirements unless explicitly requested.
- Use Vite for local development. HMR should remain the default development experience.
- Production builds must continue to emit only `dist/`.
- Production output must work when deployed at the domain root or inside a nested subfolder.
- Use relative internal asset and app URLs. Avoid root-absolute paths like `/assets/...`, `/src/...`, or `href="/"` in shipped app code unless explicitly required for a known deployment target.
- Prefer React function components and colocated styles through Tailwind utilities in `src/`.
- Keep config minimal. Add new tooling only when it has a clear project need.
- If package choices need updating, verify against current official docs or package sources first because frontend package versions move quickly.

## File Layout

- `index.html`: Vite HTML entrypoint
- `src/main.tsx`: React bootstrap
- `src/App.tsx`: main app shell
- `src/index.css`: Tailwind import and base styles
- `vite.config.ts`: Vite + Tailwind + React configuration, including relative build paths for subfolder deployment
