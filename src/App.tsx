import { isSupabaseConfigured } from './lib/supabase'

function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full space-y-6 text-center">
        <h1 className="text-5xl font-bold tracking-tight">Haatmilao</h1>
        <p className="text-slate-400">React + Vite + Tailwind + Supabase. All on free tiers.</p>
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            isSupabaseConfigured
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          }`}
        >
          {isSupabaseConfigured
            ? 'Supabase keys found in .env.local'
            : 'Supabase not set up yet: add your keys to .env.local'}
        </div>
      </div>
    </main>
  )
}

export default App
