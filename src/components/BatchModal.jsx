import { useEffect, useRef, useState } from 'react'
import { X, Upload, Apple, Salad, Trash2, ShieldCheck, Timer, Sparkles, Loader2, ImageIcon, Flame, Factory } from 'lucide-react'
import { SUPPLY_NODES, TYPE_LABEL } from '../data/seed'
import { CATEGORIES, CONTAMINATION, GRADES, fmtCountdown, cbgKg, gasValueINR, geminiInspect } from '../lib/grading'
import { TRUCK_CAP_KG } from '../config/constants'
import { GradeChip, inr, num } from './ui'

const PRESETS = [
  { name: 'Clean Cold-Storage Fruit Pulp', icon: Apple, nodeId: 'cs1', category: 'Fruit & Veg Pulp', weightKg: 1500, hours: 4, contamination: 'clean', confidence: 97 },
  { name: 'Mixed Mandi Leafy Waste', icon: Salad, nodeId: 'm1', category: 'Leafy Greens', weightKg: 1200, hours: 8, contamination: 'clean', confidence: 90 },
  { name: 'Plastic-Laden Wet Waste', icon: Trash2, nodeId: 'a3', category: 'Mixed Wet Waste', weightKg: 400, hours: 6, contamination: 'heavy', confidence: 95 },
]

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-400">{label}</span>
      {children}
    </label>
  )
}

const input = 'w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500'
const chip = (on) =>
  `rounded-lg border px-3 py-2 text-sm font-semibold transition ${on ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'}`

function Body({ onClose, onSubmit, apiKey, preview }) {
  const [f, setF] = useState({ nodeId: 'cs1', category: 'Fruit & Veg Pulp', weightKg: 1000, hours: 4, contamination: 'clean' })
  const [conf, setConf] = useState(null) // confidence from a preset or Gemini
  const [presetName, setPresetName] = useState(null)
  const [photo, setPhoto] = useState(null) // { url, name }
  const [vision, setVision] = useState(null) // { loading } | Gemini result | { mock } | { error }
  const token = useRef(0)

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo])

  const edit = (patch) => {
    setPresetName(null)
    setConf(null)
    setF((p) => ({ ...p, ...patch }))
  }

  const applyPreset = (p) => {
    token.current++
    setPhoto(null)
    setVision(null)
    setPresetName(p.name)
    setConf(p.confidence)
    setF({ nodeId: p.nodeId, category: p.category, weightKg: p.weightKg, hours: p.hours, contamination: p.contamination })
  }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const mine = ++token.current
    setPresetName(null)
    setConf(null)
    setPhoto({ url: URL.createObjectURL(file), name: file.name })
    if (!apiKey) return setVision({ mock: true })
    setVision({ loading: true })
    try {
      const r = await geminiInspect(apiKey, file)
      if (mine !== token.current) return
      setVision(r)
      setConf(r.confidence)
      setF((p) => ({ ...p, contamination: r.contamination, category: r.category ?? p.category }))
    } catch (err) {
      if (mine === token.current) setVision({ error: err.message })
    }
  }

  const weightKg = Math.min(TRUCK_CAP_KG, Math.max(0, Number(f.weightKg) || 0))
  const hours = Math.min(96, Math.max(0, Number(f.hours) || 0))
  const raw = { nodeId: f.nodeId, category: f.category, weightKg, hours, contamination: f.contamination, confidence: conf ?? undefined }
  const { batch: t, a, dest } = preview(raw)
  const g = GRADES[t.grade]

  return (
    <div className="fixed inset-0 z-[2000] flex justify-end bg-black/60" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Log new waste batch" className="bl-slide flex h-full w-full max-w-xl flex-col border-l border-slate-700 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-white">Log New Waste Batch</h2>
            <p className="text-xs text-slate-400">AI energy-value & contamination triage</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"><X size={20} /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Quick demo presets</div>
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => applyPreset(p)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs font-semibold transition ${
                    presetName === p.name ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <p.icon size={22} /> {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Field label="Source node">
                <select value={f.nodeId} onChange={(e) => setF({ ...f, nodeId: e.target.value })} className={input}>
                  {['cold', 'mandi', 'apartment', 'dairy'].map((type) => (
                    <optgroup key={type} label={TYPE_LABEL[type]}>
                      {SUPPLY_NODES.filter((n) => n.type === type).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Field>
            </div>
            <div className="col-span-2">
              <Field label="Waste category">
                <div className="grid grid-cols-3 gap-2">
                  {CATEGORIES.map((c) => (
                    <button key={c} type="button" onClick={() => edit({ category: c })} aria-pressed={f.category === c} className={chip(f.category === c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <div className="col-span-2">
              <Field label="Contamination">
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(CONTAMINATION).map(([k, label]) => (
                    <button key={k} type="button" onClick={() => edit({ contamination: k })} aria-pressed={f.contamination === k} className={chip(f.contamination === k)}>
                      {label}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <Field label={`Weight (kg, max ${num(TRUCK_CAP_KG)})`}>
              <input type="number" min="1" max={TRUCK_CAP_KG} value={f.weightKg} onChange={(e) => setF({ ...f, weightKg: e.target.value })} className={input} />
            </Field>
            <Field label="Hours since collection">
              <input type="number" min="0" max="96" step="0.5" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} className={input} />
            </Field>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Photo evidence</div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-700 p-3 transition hover:border-emerald-500">
              {photo ? <img src={photo.url} alt="Uploaded waste" className="h-16 w-16 rounded-lg object-cover" /> : <div className="grid h-16 w-16 place-items-center rounded-lg bg-slate-900 text-slate-500"><ImageIcon size={24} /></div>}
              <div className="text-sm">
                <div className="flex items-center gap-1.5 font-semibold text-slate-200"><Upload size={14} /> {photo ? photo.name : 'Upload a photo of the batch'}</div>
                <div className="text-xs text-slate-400">{apiKey ? 'Gemini Vision checks for plastic, glass & inerts' : 'No API key — falls back to the form values'}</div>
              </div>
              <input type="file" accept="image/*" className="sr-only" onChange={onFile} />
            </label>
            {vision?.loading && <p className="mt-2 flex items-center gap-2 text-xs text-sky-300"><Loader2 size={14} className="animate-spin" /> Gemini is checking for contamination…</p>}
            {vision?.error && <p className="mt-2 text-xs text-amber-400">Gemini unavailable ({vision.error}) — using the form values instead.</p>}
            {vision?.contamination && (
              <p className="mt-2 text-xs text-emerald-300">
                Gemini: {vision.category ?? 'category unclear'} · {CONTAMINATION[vision.contamination]}
                {vision.contaminants.length > 0 && ` (${vision.contaminants.join(', ')})`}
                {vision.notes && ` — ${vision.notes}`}
              </p>
            )}
            {vision?.mock && <p className="mt-2 text-xs text-slate-400">Mock mode: photo noted; grade uses the category & contamination set above.</p>}
          </div>

          <div className="bl-fade rounded-2xl border p-4" style={{ borderColor: g.color, background: g.color + '14' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white"><Sparkles size={16} style={{ color: g.color }} /> AI triage result</div>
              <GradeChip grade={t.grade} full />
            </div>
            <p className="mt-2 text-sm text-slate-200">{t.reason}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-900/70 p-2"><ShieldCheck size={15} className="mx-auto text-emerald-400" /><div className="text-lg font-extrabold text-white">{t.confidence}%</div><div className="text-[11px] text-slate-400">Confidence</div></div>
              <div className="rounded-lg bg-slate-900/70 p-2"><Flame size={15} className="mx-auto text-emerald-400" /><div className="text-lg font-extrabold text-white">{cbgKg(t).toFixed(1)} kg</div><div className="text-[11px] text-slate-400">CBG · {inr(gasValueINR(t))}</div></div>
              <div className="rounded-lg bg-slate-900/70 p-2"><Timer size={15} className="mx-auto text-amber-400" /><div className="text-lg font-extrabold text-white">{fmtCountdown(t.remainingMin * 60000, false)}</div><div className="text-[11px] text-slate-400">Pickup window</div></div>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-900/70 p-3 text-sm">
              <Factory size={16} className="mt-0.5 shrink-0 text-violet-300" />
              {dest ? (
                <div>
                  <div className="font-bold text-white">Assigned → {dest.name}</div>
                  {a.cnBefore != null && (
                    <div className="text-xs text-slate-400">
                      C:N {a.cnBefore.toFixed(1)} → {a.cnAfter.toFixed(1)} · utilisation {Math.round(a.utilBefore * 100)}% → {Math.round(a.utilAfter * 100)}%
                    </div>
                  )}
                </div>
              ) : (
                <div className="font-bold text-white">{a.reason}</div>
              )}
            </div>
            {t.grade === 'C' && <p className="mt-3 text-xs font-bold text-red-300">🛑 Blocked from CBG digesters — compost hub only.</p>}
          </div>
        </div>

        <div className="border-t border-slate-800 p-4">
          <button
            disabled={weightKg <= 0 || vision?.loading}
            onClick={() => onSubmit(raw)}
            className="w-full rounded-xl bg-emerald-500 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add to Map & Re-optimize Routes
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BatchModal({ open, ...rest }) {
  return open ? <Body {...rest} /> : null
}
