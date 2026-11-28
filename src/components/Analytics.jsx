import { Siren } from 'lucide-react'
import { NODE_BY_ID } from '../data/seed'
import { GRADES, CONTAMINATION, fmtCountdown, cbgKg, cnStatus } from '../lib/grading'
import * as K from '../config/constants'
import { GradeChip, num, inr } from './ui'

function Panel({ title, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-900 p-5 ${className}`}>
      <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-slate-300">{title}</h2>
      {children}
    </section>
  )
}

function Bar({ label, value, max, color, right }) {
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between text-sm"><span className="font-semibold text-slate-200">{label}</span><span className="tabular-nums text-slate-400">{right ?? `${num(value)} kg`}</span></div>
      <div className="h-3 overflow-hidden rounded bg-slate-800"><div className="h-full rounded transition-[width] duration-500" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%`, background: color }} /></div>
    </div>
  )
}

// Semicircle utilisation gauge with a baseline tick
function Gauge({ value, base }) {
  const R = 52
  const len = Math.PI * R
  const at = (t) => {
    const th = Math.PI - Math.PI * Math.min(1, t)
    return [60 + Math.cos(th), 62 - Math.sin(th)]
  }
  const [cx, cy] = at(base)
  const color = value > 0.95 ? '#f59e0b' : '#10b981'
  return (
    <svg viewBox="0 0 120 72" className="w-full max-w-[220px]" role="img" aria-label={`${Math.round(value * 100)}% utilised`}>
      <path d="M8 62 A52 52 0 0 1 112 62" fill="none" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
      <path d="M8 62 A52 52 0 0 1 112 62" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${len * Math.min(1, value)} ${len}`} className="transition-all duration-700" />
      <line x1={60 + (cx - 60) * 42} y1={62 - (62 - cy) * 42} x2={60 + (cx - 60) * 62} y2={62 - (62 - cy) * 62} stroke="#a78bfa" strokeWidth="2.5" />
      <text x="60" y="56" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="800">{Math.round(value * 100)}%</text>
    </svg>
  )
}

// C:N scale 0–50 with the 20–30 stable band
function CnBand({ cn, base }) {
  const pos = (x) => `${Math.min(100, Math.max(0, (x / 50) * 100))}%`
  const s = cnStatus(cn)
  return (
    <div>
      <div className="relative h-3 rounded bg-slate-800">
        <div className="absolute inset-y-0 rounded bg-emerald-500/40" style={{ left: pos(K.CN_TARGET[0]), width: `${((K.CN_TARGET[1] - K.CN_TARGET[0]) / 50) * 100}%` }} />
        <div className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded bg-violet-400/70" style={{ left: pos(base) }} title="Baseline" />
        <div className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded bg-white" style={{ left: pos(cn) }} title="Now" />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>0</span><span>20–30 stable</span><span>50</span></div>
      <div className="mt-1 text-sm">
        C:N <b className="text-white">{cn.toFixed(1)}</b> <span className="text-slate-500">(baseline {base})</span> ·{' '}
        <span className="font-bold" style={{ color: s.tone }}>{s.label}</span>
      </div>
    </div>
  )
}

// "Gannavaram needs ~8 t of N-rich feed today; BioLoop closes 30% of the gap."
function GapLine({ gap }) {
  if (gap.direction === 'in-band')
    return (
      <p className={`mt-3 rounded-lg p-2.5 text-xs ${gap.inBandAfter ? 'bg-emerald-500/10 text-emerald-200' : 'bg-amber-500/10 text-amber-200'}`}>
        {gap.inBandAfter ? 'Regular feed is already in band — BioLoop loads keep it there.' : 'Regular feed was in band, but today’s BioLoop loads push it out — rebalance.'}
      </p>
    )
  const nRich = gap.direction === 'needs-nitrogen'
  const ref = (nRich ? K.CORRECTIVES.nitrogenRich : K.CORRECTIVES.carbonRich).toLowerCase().replace(/ /g, '-')
  return (
    <div className="mt-3 rounded-lg bg-slate-800/70 p-2.5 text-xs text-slate-300">
      <p>
        Needs <b className="text-white">~{(gap.needKg / 1000).toFixed(1)} t of {ref}-equivalent</b> ({nRich ? 'nitrogen' : 'carbon'}-rich) today to reach C:N {gap.target}.
        BioLoop routed <b className="text-white">{(gap.deliveredKg / 1000).toFixed(1)} t</b> of {nRich ? 'N' : 'C'}-rich loads; still short{' '}
        <b className="text-white">~{(gap.remainingKg / 1000).toFixed(1)} t of {ref}-equivalent</b>
        {gap.remainingKg > gap.needKg && ` — ${nRich ? 'carbon' : 'nitrogen'}-rich loads also sent here outweighed them`}.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded bg-slate-700">
          <div className="h-full rounded bg-emerald-500 transition-[width] duration-500" style={{ width: `${gap.coverage * 100}%` }} />
        </div>
        <b className="tabular-nums text-white">{Math.round(gap.coverage * 100)}% of gap closed</b>
      </div>
    </div>
  )
}

function UrgentWhatIf({ urgentBatch, batches, before, after, assignment, beforeAssignment, onUrgent }) {
  if (!urgentBatch)
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-slate-300">Trigger the urgent alert to see how a sudden 2 t cold-storage load gets assigned, and how each plant's utilisation and C:N shift.</p>
        <button onClick={onUrgent} className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-500"><Siren size={16} /> Trigger Urgent Cold-Storage Alert</button>
      </div>
    )
  const a = assignment[urgentBatch.id]
  const reassigned = batches.filter((b) => beforeAssignment[b.id] && beforeAssignment[b.id].plantId !== assignment[b.id]?.plantId)
  const where = (id) => NODE_BY_ID[id]?.name.replace(' CBG Plant', '') ?? 'holding'
  return (
    <div>
      <p className="mb-3 text-sm text-slate-300">
        {num(urgentBatch.weightKg)} kg {urgentBatch.category} at {NODE_BY_ID[urgentBatch.nodeId].name} → <b className="text-white">{NODE_BY_ID[a.plantId]?.name ?? 'holding'}</b>
      </p>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wider text-slate-400">
          <tr><th className="py-1.5">Plant</th><th>Utilisation</th><th>Blended C:N</th><th className="text-right">Score</th></tr>
        </thead>
        <tbody>
          {after.map((p, i) => {
            const opt = a.options?.find((o) => o.plantId === p.id)
            const chosen = a.plantId === p.id
            return (
              <tr key={p.id} className={`border-t border-slate-800 ${chosen ? 'bg-emerald-500/10' : ''}`}>
                <td className="py-2 font-semibold text-slate-100">{chosen && '✓ '}{p.name}</td>
                <td className="tabular-nums text-slate-300">{Math.round(before[i].util * 100)}% → <b className="text-white">{Math.round(p.util * 100)}%</b></td>
                <td className="tabular-nums text-slate-300">
                  {before[i].cn.toFixed(1)} → <b style={{ color: cnStatus(p.cn).tone }}>{p.cn.toFixed(1)}</b>
                </td>
                <td
                  className="text-right tabular-nums text-slate-300"
                  title={
                    opt
                      ? `gas ${inr(opt.gasValue)} − haul ${inr(opt.haulCost)} (+${opt.insertKm.toFixed(1)} km) + C:N pull bonus ${inr(opt.cnBonus)} + capacity ${inr(opt.capacityBonus)}${opt.tripWorthIt ? '' : ' · gas < haul'}`
                      : ''
                  }
                >
                  {opt ? inr(opt.score) : 'full'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {a.options && (
        <p className="mt-3 text-xs text-slate-400">
          Score = gas value − insertion haul cost + C:N pull bonus + spare-capacity bonus (hover a score for its parts).
        </p>
      )}
      <p className="mt-2 text-xs text-slate-400">
        {reassigned.length
          ? `${reassigned.length} other batch${reassigned.length === 1 ? ' was' : 'es were'} reassigned to keep plants balanced: ${reassigned
              .map((b) => `${b.category} from ${NODE_BY_ID[b.nodeId].name} (${where(beforeAssignment[b.id].plantId)} → ${where(assignment[b.id]?.plantId)})`)
              .join('; ')}.`
          : 'No other batches needed reassignment.'}
      </p>
    </div>
  )
}

export default function Analytics({ m, plan, beforePlan, urgentBatch, batches, history, now, onUrgent }) {
  const total = Object.values(m.byGrade).reduce((s, v) => s + v, 0) || 1
  const maxCat = Math.max(1, ...Object.values(m.byCategory))
  const routeOf = {}
  plan.routes.forEach((r) => r.stops.forEach((s) => (routeOf[s.batch.id] = r)))
  const ledger = [
    ...batches.map((b) => ({ ...b, status: routeOf[b.id]?.held ? 'Holding' : routeOf[b.id] ? 'Scheduled' : 'Unassigned', destId: plan.assignment[b.id]?.plantId })),
    ...history.map((b) => ({ ...b, status: 'Delivered' })),
  ].sort((a, b) => b.createdAt - a.createdAt)

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-y-auto p-4 pt-0 xl:grid-cols-3">
      {plan.plants.map((p) => (
        <Panel key={p.id} title={p.name}>
          <div className="flex flex-col items-center">
            <Gauge value={p.util} base={p.baselineT / p.capacityT} />
            <p className="-mt-1 text-xs text-slate-400">
              {p.loadT.toFixed(1)} / {p.capacityT} t/day · <span className="text-violet-300">▍baseline {Math.round((p.baselineT / p.capacityT) * 100)}%</span>
            </p>
          </div>
          <p className="mb-3 mt-2 text-xs text-slate-400">Current mix: {p.mix}</p>
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Digester stability</div>
          <div className="mt-2"><CnBand cn={p.cn} base={p.baselineCN} /></div>
          <GapLine gap={p.gap} />
        </Panel>
      ))}

      <Panel title="Urgent alert — reassignment impact" className="xl:col-span-2">
        <UrgentWhatIf
          urgentBatch={urgentBatch}
          batches={batches}
          before={beforePlan.plants}
          after={plan.plants}
          assignment={plan.assignment}
          beforeAssignment={beforePlan.assignment}
          onUrgent={onUrgent}
        />
      </Panel>

      <Panel title="Waste by grade">
        {['A', 'B', 'C'].map((g) => (
          <Bar key={g} label={`Grade ${g} · ${GRADES[g].label}`} value={m.byGrade[g]} max={total} color={GRADES[g].color} right={`${num(m.byGrade[g])} kg · ${Math.round((m.byGrade[g] / total) * 100)}%`} />
        ))}
        <p className="mt-4 text-xs text-slate-400">{m.heldTrips} trip{m.heldTrips === 1 ? '' : 's'} holding for batching (gas value + blending value below haul cost).</p>
      </Panel>

      <Panel title="Batch ledger" className="xl:col-span-2">
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
              <tr><th className="py-2">Source</th><th>Category</th><th>kg</th><th>Grade</th><th>Contam.</th><th>CBG kg</th><th>Destination</th><th>Window</th><th>Status</th></tr>
            </thead>
            <tbody>
              {ledger.map((b) => (
                <tr key={b.id} className="border-t border-slate-800 text-slate-200">
                  <td className="py-2 pr-2">{NODE_BY_ID[b.nodeId].name}</td>
                  <td>{b.category}</td>
                  <td className="tabular-nums">{num(b.weightKg)}</td>
                  <td><GradeChip grade={b.grade} /></td>
                  <td className="text-xs">{CONTAMINATION[b.contamination]}</td>
                  <td className="tabular-nums">{cbgKg(b).toFixed(1)}</td>
                  <td className="text-xs">{NODE_BY_ID[b.destId]?.name ?? '—'}</td>
                  <td className="tabular-nums">{b.status === 'Delivered' ? '—' : fmtCountdown(b.expiresAt - now, false)}</td>
                  <td className={b.status === 'Delivered' ? 'text-emerald-400' : b.status === 'Scheduled' ? 'text-sky-300' : 'text-slate-400'}>{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Waste by category">
        {Object.entries(m.byCategory).map(([c, kg]) => <Bar key={c} label={c} value={kg} max={maxCat} color="#10b981" />)}
      </Panel>

      <Panel title="Assumptions & sources" className="xl:col-span-3">
        <div className="grid gap-6 text-sm text-slate-300 lg:grid-cols-3">
          <div>
            <h3 className="mb-2 font-bold text-white">Feedstock (per tonne fresh)</h3>
            <table className="w-full text-xs">
              <thead className="text-slate-400"><tr><th className="text-left">Category</th><th>m³/t</th><th>TS%</th><th>N%DM</th><th>C:N</th></tr></thead>
              <tbody>
                {Object.entries(K.FEEDSTOCK).map(([c, f]) => (
                  <tr key={c} className="border-t border-slate-800" title={f.note}><td className="py-1">{c}</td><td className="text-center">{f.biogasM3PerT}</td><td className="text-center">{f.tsPct}</td><td className="text-center">{f.nPctDM}</td><td className="text-center">{f.cn}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">Yields & TS: typical ranges from KTBL “Faustzahlen Biogas” and IEA Bioenergy Task 37. C:N: Cornell Waste Management Institute composting tables; FAO (2003) “On-farm composting methods”. N% of dry matter values are set so implied carbon is about 45% of dry matter; replace with lab values. Approximate — verify before quoting.</p>
          </div>
          <div>
            <h3 className="mb-2 font-bold text-white">Energy & emissions</h3>
            <ul className="space-y-1.5 text-xs">
              <li>• Biogas {Math.round(K.BIOGAS_CH4_FRACTION * 100)}% CH₄, {Math.round(K.UPGRADING_CH4_RECOVERY * 100)}% recovered on upgrading, CH₄ {K.CH4_DENSITY_KG_PER_M3} kg/m³ → <b>{K.KG_CBG_PER_M3_BIOGAS.toFixed(3)} kg CBG per m³ biogas</b></li>
              <li>• LPG-equivalent on net calorific value: CBG {K.CBG_NCV_MJ_PER_KG} vs LPG {K.LPG_NCV_MJ_PER_KG} MJ/kg (IPCC 2006 Vol. 2 Ch. 1 Table 1.2) → {K.LPG_KG_PER_KG_CBG.toFixed(3)} kg LPG per kg CBG</li>
              <li>
                • Landfill CH₄ avoided — IPCC 2006 Vol. 5 Ch. 3 mass balance: DOC {K.LANDFILL.DOC} (food, Vol. 5 Ch. 2 Table 2.4) × DOCf {K.LANDFILL.DOCf} × MCF {K.LANDFILL.MCF} × F {K.LANDFILL.F} × 16/12 ={' '}
                {K.LANDFILL_CH4_KG_PER_KG.toFixed(3)} kg CH₄/kg × GWP {K.LANDFILL.GWP_CH4} (IPCC AR6, non-fossil) = <b>{K.LANDFILL_CO2E_KG_PER_KG.toFixed(2)} kg CO₂e per kg</b>.
                MCF 0.4 (unmanaged shallow site) is the lowest IPCC default, so this is conservative. Manure gets no landfill credit.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-bold text-white">Economics & routing</h3>
            <ul className="space-y-1.5 text-xs">
              <li>• CBG price {inr(K.CBG_PRICE_INR_PER_KG)}/kg (approx. SATAT offtake — update to current rate)</li>
              <li>• Haul cost {inr(K.HAUL_COST_INR_PER_KM)}/km, EV truck {num(K.TRUCK_CAP_KG)} kg, {K.SPEED_KMPH} km/h, {K.STOP_MIN} min/stop, road ≈ {K.ROAD_FACTOR}× straight line</li>
              <li>• Assignment score = gas value − haul cost of the extra km to insert the pickup into that plant's route + C:N pull bonus (pull toward the {K.CN_TARGET[0]}–{K.CN_TARGET[1]} band × estimated co-substrate value; negative = away) +{inr(K.BLEND_WEIGHTS.capacity)} × spare-capacity share; plants without room are not offered</li>
              <li>• Grade C is only for heavy contamination (plastic, glass, inerts). Garden trimmings are Grade B carbon co-substrate; branch-heavy woody loads are better composted</li>
              <li>• Blended C:N = total carbon ÷ total nitrogen (N = mass × TS × N%DM; C = N × C:N) — never an average of ratios</li>
              <li>• Corrective need: kg of {K.CORRECTIVES.nitrogenRich} (N-rich) or {K.CORRECTIVES.carbonRich} (C-rich) to bring the regular feed to the nearest band edge; “gap closed” = Σ C:N pull of BioLoop loads ÷ that gap — the same pull the assigner scores</li>
              <li>• Estimated co-substrate value (₹ per kg carbon-equivalent pull): {inr(K.BLEND_WEIGHTS.perKgCarbonPull)} — represents what a C:N-imbalanced plant would pay for corrective feedstock</li>
              <li>• Trips start and end at the EV depot; a trip is held for batching only when gas value + blending value (its loads' summed C:N pull bonus) is below its haul cost (Grade C compost trips always run)</li>
              <li>• All numbers live in <code className="text-emerald-300">src/config/constants.js</code></li>
            </ul>
          </div>
        </div>
      </Panel>
    </div>
  )
}
