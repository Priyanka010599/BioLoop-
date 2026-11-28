import { Leaf, Map as MapIcon, BarChart3, Plus, FlaskConical, RotateCcw, Siren, KeyRound } from 'lucide-react'

export function Header({ tab, setTab, demoOn, setDemoOn, onLog }) {
  const tabBtn = (id, Icon, label) => (
    <button
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
        tab === id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
      }`}
    >
      <Icon size={16} /> {label}
    </button>
  )
  return (
    <header className="flex flex-wrap items-center gap-4 border-b border-slate-800 bg-slate-950 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500 text-slate-950">
          <Leaf size={22} />
        </div>
        <div>
          <h1 className="text-xl font-extrabold leading-none tracking-tight text-white">BioLoop</h1>
          <p className="text-xs text-slate-400">CBG feedstock network · Vijayawada, Andhra Pradesh</p>
        </div>
      </div>
      <nav className="ml-4 flex gap-1 rounded-xl bg-slate-900 p-1">
        {tabBtn('map', MapIcon, 'Live Dispatch')}
        {tabBtn('analytics', BarChart3, 'Impact Analytics')}
      </nav>
      <div className="ml-auto flex items-center gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-300">
          <FlaskConical size={16} className="text-amber-400" /> Hackathon Demo
          <button
            role="switch"
            aria-checked={demoOn}
            onClick={() => setDemoOn(!demoOn)}
            className={`relative h-6 w-11 rounded-full transition ${demoOn ? 'bg-amber-500' : 'bg-slate-700'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${demoOn ? 'left-5.5' : 'left-0.5'}`} />
          </button>
        </label>
        <button
          onClick={onLog}
          className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          <Plus size={18} /> Log New Waste Batch
        </button>
      </div>
    </header>
  )
}

export function StoryBanner() {
  return (
    <p className="px-4 pb-2 pt-3 text-base text-slate-300">
      India has a CBG blending mandate but plants run under capacity for lack of reliable feedstock.{' '}
      <span className="font-bold text-emerald-400">BioLoop keeps digesters full and stable.</span>
    </p>
  )
}

export function DemoStrip({ apiKey, setApiKey, onReset, onUrgent }) {
  return (
    <div className="bl-fade flex flex-wrap items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
      <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Demo controls</span>
      <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5">
        <KeyRound size={14} className="text-slate-400" />
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value.trim())}
          placeholder="Gemini API key (optional)"
          aria-label="Gemini API key"
          autoComplete="off"
          className="w-64 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
        />
      </div>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${apiKey ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
        {apiKey ? 'Gemini Vision: live' : 'Vision grading: mock fallback'}
      </span>
      <div className="ml-auto flex gap-2">
        <button onClick={onUrgent} className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-500">
          <Siren size={16} /> Trigger Urgent Cold-Storage Alert
        </button>
        <button onClick={onReset} className="flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-slate-800">
          <RotateCcw size={16} /> Reset Demo Data
        </button>
      </div>
    </div>
  )
}
