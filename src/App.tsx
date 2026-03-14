import "./index.css";

export function App() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#fff8ea_0%,_#f8efe2_32%,_#ead8c0_100%)] text-stone-950">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-6 py-20 sm:px-10">
        <div className="mb-10 inline-flex w-fit items-center gap-3 rounded-full border border-stone-900/10 bg-white/60 px-4 py-2 text-sm tracking-[0.2em] uppercase backdrop-blur">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          Static app template
        </div>

        <div className="grid gap-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div className="space-y-8">
            <p className="max-w-xl text-sm font-medium tracking-[0.35em] text-stone-600 uppercase">
              React 19 + Tailwind 4 + Vite
            </p>
            <h1 className="max-w-4xl text-5xl font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl">
              Ship one <span className="text-amber-700">static dist folder</span> without giving up fast local feedback.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-stone-700 sm:text-xl">
              Edit components, styles, or markup and Vite updates the dev site immediately with HMR. Production builds
              compile into plain static files under <code className="rounded bg-stone-900 px-2 py-1 text-sm text-stone-50">dist/</code>.
            </p>
            <div className="flex flex-col gap-4 sm:flex-row">
              <a
                href="https://react.dev/"
                className="inline-flex items-center justify-center rounded-full bg-stone-950 px-6 py-3 text-sm font-semibold text-stone-50 transition hover:bg-stone-800"
              >
                React docs
              </a>
              <a
                href="https://tailwindcss.com/docs/installation/using-vite"
                className="inline-flex items-center justify-center rounded-full border border-stone-950/15 bg-white/70 px-6 py-3 text-sm font-semibold text-stone-900 transition hover:border-stone-950/30 hover:bg-white"
              >
                Tailwind + Vite setup
              </a>
            </div>
          </div>

          <div className="rounded-[2rem] border border-stone-900/10 bg-stone-950 p-6 text-stone-50 shadow-2xl shadow-stone-900/15">
            <div className="mb-5 flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-rose-400" />
              <span className="h-3 w-3 rounded-full bg-amber-300" />
              <span className="h-3 w-3 rounded-full bg-emerald-400" />
            </div>
            <div className="space-y-4 font-mono text-sm text-stone-300">
              <p>$ bun install</p>
              <p>$ bun run dev</p>
              <p className="text-emerald-300">Local: http://localhost:5173/</p>
              <p>$ bun run build</p>
              <p className="text-amber-300">Output: dist/</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
