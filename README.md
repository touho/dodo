# myyra

Static React + Tailwind template built with Vite.

## Commands

```bash
bun install
bun run dev
bun run build
bun run preview
```

`bun run build` produces a deployable `dist/` directory containing static assets only.

To verify the production build locally, serve `dist/` over HTTP with `bun run preview`.
Opening `dist/index.html` directly with a `file://` URL can fail in browsers because Vite's production bundle uses module loading, which is subject to browser CORS restrictions for local files.
