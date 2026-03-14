# dodo

`dodo` is a question game for a group. Players open tasks, answer the questions against the clock, and the worst performer for each task can be revealed afterward. It works the same way as the Finnish TV series `Myyrä`.

## How It Works

Each task collects answers and completion time for the player who runs it.

All data is stored in the browser's localStorage.

To check who did the worst on a task, press and hold that task button on the home screen. This opens the reveal view, where the player with the most wrong answers drops down. If players are tied on wrong answers, the slower time loses.

To open the admin page, tap the `Dodo` title repeatedly on the home screen. In admin, you can edit questions, review submitted answers, clear stored answers, or reset all saved data and task configuration.

## Commands

```bash
bun install
bun run dev
bun run build
bun run preview
```

`bun run build` produces a deployable `dist/` directory containing static assets only.

The app is hosted at `https://touho.kapsi.fi/dodo/`.

To verify the production build locally, serve `dist/` over HTTP with `bun run preview`.
Opening `dist/index.html` directly with a `file://` URL can fail in browsers because Vite's production bundle uses module loading, which is subject to browser CORS restrictions for local files.
