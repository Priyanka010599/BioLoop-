import { Gauge, Flame, Fuel, CloudOff, ShieldAlert } from 'lucide-react'
import { useCountUp, num } from './ui'

function Card({ icon: Icon, label, value, format, unit, sub, accent, headline = false }) {
  const v = useCountUp(value)
  return (
    <div
      className={`flex items-center gap-4 rounded-2xl border bg-slate-900 p-4 shadow-lg ${headline ? 'border-emerald-500/60 ring-1 ring-emerald-500/30' : 'border-slate-800'}`}
    >
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl" style={{ background: accent + '26', color: accent }}>
        <Icon size={28} />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</div>
        <div className="flex items-baseline gap-1.5">
          <span className={`font-extrabold tabular-nums text-white ${headline ? 'text-4xl' : 'text-3xl'}`}>{format(v)}</span>
          {unit && <span className="text-sm font-semibold text-slate-400">{unit}</span>}
        </div>
        <div className="truncate text-xs text-slate-400">{sub}</div>
      </div>
    </div>
  )
}

export default function KpiBar({ m }) {
  const gain = Math.round((m.util - m.baseUtil) * 100)
  return (
    <section aria-label="Impact metrics" className="grid grid-cols-1 gap-3 px-4 pb-3 sm:grid-cols-2 xl:grid-cols-5">
      <Card
        headline
        icon={Gauge}
        label="CBG Plant Capacity Utilisation"
        value={m.util * 100}
        format={(v) => `${Math.round(v)}%`}
        accent="#10b981"
        sub={`+${gain} pts vs ${Math.round(m.baseUtil * 100)}% baseline`}
      />
      <Card icon={Flame} label="CBG Produced" value={m.cbg} format={num} unit="kg" accent="#22c55e" sub={`${num(m.cbgDelivered)} kg from delivered loads`} />
      <Card icon={Fuel} label="LPG-Equivalent Displaced" value={m.lpg} format={num} unit="kg" accent="#38bdf8" sub="Energy basis (IPCC NCVs)" />
      <Card icon={CloudOff} label="Landfill CH₄ Avoided" value={m.co2e} format={num} unit="kg CO₂e" accent="#a78bfa" sub="IPCC, conservative MCF 0.4" />
      <Card
        icon={ShieldAlert}
        label="Contaminated Batches Blocked"
        value={m.blocked}
        format={(v) => String(Math.round(v))}
        accent="#f59e0b"
        sub="Plastic, glass, inerts"
      />
    </section>
  )
}
