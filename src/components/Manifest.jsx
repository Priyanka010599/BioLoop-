import { Truck, Route, Weight, Clock, AlertTriangle, MapPin, ArrowRight, PauseCircle } from 'lucide-react'
import { GRADES, fmtCountdown } from '../lib/grading'
import { TRUCK_CAP_KG } from '../config/constants'
import { GradeChip, inr, num } from './ui'

function RouteCard({ r, now, dispatching, progress, highlight, onFocus }) {
  const color = GRADES[r.grade].color
  const state = r.held ? 'Holding' : !dispatching ? 'Dispatched' : progress >= 1 ? 'Delivered' : 'En route'
  return (
    <article
      className={`rounded-2xl border bg-slate-900 p-4 transition ${highlight ? 'border-red-500 ring-2 ring-red-500/50' : 'border-slate-800'} ${r.held ? 'opacity-75' : ''}`}
      style={{ borderLeft: `6px ${r.held ? 'dashed' : 'solid'} ${color}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck size={18} style={{ color }} />
          <h3 className="text-base font-extrabold text-white">{r.id}</h3>
          <GradeChip grade={r.grade} full />
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            r.held ? 'bg-slate-700 text-slate-200' : dispatching ? 'bg-sky-500/20 text-sky-300' : 'bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {state}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat icon={Route} value={`${r.distanceKm.toFixed(1)} km`} label="Round trip" />
        <Stat icon={Weight} value={`${num(r.loadKg)} kg`} label={`of ${num(TRUCK_CAP_KG)} kg`} />
        <Stat icon={Clock} value={`${Math.round(r.etaMin)} min`} label={r.grade === 'C' ? 'To hub' : 'To plant'} />
      </div>

      {r.grade !== 'C' && (
        <div className={`mt-2 rounded-lg px-3 py-1.5 text-xs ${r.held ? 'bg-slate-800 text-slate-300' : 'bg-emerald-500/10 text-emerald-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <span>
              Gas <b>{inr(r.value)}</b> + blending <b>{inr(r.blend)}</b> vs haul <b>{inr(r.cost)}</b>
            </span>
            <b>{r.held ? 'Holding' : 'Dispatched'}</b>
          </div>
          {!r.held && r.value < r.cost && <div className="mt-0.5 font-semibold text-amber-300">Dispatched for blending value</div>}
        </div>
      )}

      {dispatching && !r.held && (
        <div className="mt-3 h-1.5 overflow-hidden rounded bg-slate-800">
          <div className="h-full" style={{ width: `${progress * 100}%`, background: color }} />
        </div>
      )}

      <ol className="mt-3 space-y-1.5">
        {r.stops.map((s, i) => {
          const left = s.batch.expiresAt - now
          return (
            <li key={s.batch.id}>
              <button
                onClick={() => onFocus(s.node)}
                className="flex w-full items-center gap-2 rounded-lg bg-slate-800/60 px-2.5 py-2 text-left text-sm transition hover:bg-slate-800"
              >
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: color }}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-100">{s.node.name}</span>
                  <span className="block truncate text-xs text-slate-400">{s.batch.category} · {num(s.batch.weightKg)} kg · ETA {Math.round(s.etaMin)}m</span>
                </span>
                <span className={`flex shrink-0 items-center gap-1 text-xs font-bold ${s.atRisk ? 'text-red-400' : left < 9e6 ? 'text-amber-400' : 'text-slate-300'}`}>
                  {s.atRisk && <AlertTriangle size={12} />}
                  {fmtCountdown(left, false)}
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      <button
        onClick={() => onFocus(r.dest)}
        className="mt-2 flex w-full items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-2 text-left text-sm text-violet-200 transition hover:bg-violet-500/20"
      >
        <ArrowRight size={14} />
        <span className="min-w-0 flex-1 truncate font-semibold">{r.dest.name}</span>
        <MapPin size={14} />
      </button>
      {r.atRisk && <p className="mt-2 text-xs font-semibold text-red-400">⚠ ETA exceeds pickup window on at least one stop</p>}
    </article>
  )
}

function Stat({ icon: Icon, value, label }) {
  return (
    <div className="rounded-lg bg-slate-800/60 px-2 py-1.5">
      <Icon size={14} className="mx-auto text-slate-400" />
      <div className="text-sm font-extrabold tabular-nums text-white">{value}</div>
      <div className="text-[11px] text-slate-400">{label}</div>
    </div>
  )
}

export default function Manifest({ routes, unassigned, now, dispatching, progress, highlightId, onFocus }) {
  const active = routes.filter((r) => !r.held).length
  return (
    <aside aria-label="Route manifest" className="flex h-full min-h-0 flex-col rounded-2xl border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h2 className="text-base font-extrabold text-white">Route Manifest</h2>
        <span className="text-xs text-slate-400">
          {active} dispatchable · {routes.length - active} holding · grades never mixed
        </span>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {routes.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No pending batches. Log a new waste batch or trigger the urgent alert.</p>}
        {routes.map((r) => (
          <RouteCard
            key={r.id}
            r={r}
            now={now}
            dispatching={dispatching}
            progress={progress}
            highlight={r.stops.some((s) => s.batch.id === highlightId)}
            onFocus={onFocus}
          />
        ))}
        {unassigned.length > 0 && (
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-300">
            <div className="mb-1 flex items-center gap-2 font-bold text-white"><PauseCircle size={16} /> Unassigned — all CBG plants at capacity</div>
            {unassigned.map((b) => <div key={b.id}>{b.category} · {num(b.weightKg)} kg</div>)}
          </div>
        )}
      </div>
    </aside>
  )
}
