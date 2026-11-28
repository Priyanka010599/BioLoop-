import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Siren } from 'lucide-react'
import { NODE_BY_ID, seedBatches, makeBatch, buildBatch, randomBatch } from './data/seed'
import { runPlan, assign, metrics } from './lib/routing'
import { GRADES } from './lib/grading'
import { Header, DemoStrip, StoryBanner } from './components/Header'
import KpiBar from './components/KpiBar'
import MapView from './components/MapView'
import Manifest from './components/Manifest'
import BatchModal from './components/BatchModal'
import Analytics from './components/Analytics'

const DISPATCH_MS = 15000
const URGENT = { nodeId: 'cs1', category: 'Fruit & Veg Pulp', weightKg: 2000, hours: 22, contamination: 'clean', confidence: 97 } // 24 h window → 2 h left

function readKey() {
  try {
    return sessionStorage.getItem('bioloop-gemini-key') || ''
  } catch {
    return ''
  }
}

export default function App() {
  const [now, setNow] = useState(() => Date.now())
  const [batches, setBatches] = useState(() => seedBatches())
  const [history, setHistory] = useState([])
  const [tab, setTab] = useState('map')
  const [modal, setModal] = useState(false)
  const [demoOn, setDemoOn] = useState(true)
  const [apiKey, setApiKeyState] = useState(readKey)
  const [dispatch, setDispatch] = useState(null)
  const [progress, setProgress] = useState(0)
  const [toast, setToast] = useState(null)
  const [focus, setFocus] = useState(null)
  const [highlightId, setHighlightId] = useState(null)

  const setApiKey = (k) => {
    setApiKeyState(k)
    try {
      sessionStorage.setItem('bioloop-gemini-key', k)
    } catch {
      /* storage unavailable — key just lives in memory */
    }
  }

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(id)
  }, [toast])

  useEffect(() => {
    if (!highlightId) return
    const id = setTimeout(() => setHighlightId(null), 6000)
    return () => clearTimeout(id)
  }, [highlightId])

  const plan = useMemo(() => runPlan(batches, history, Date.now()), [batches, history])
  const urgentBatch = batches.findLast((b) => b.source === 'urgent')
  const beforePlan = useMemo(
    () => (urgentBatch ? runPlan(batches.filter((b) => b !== urgentBatch), history, Date.now()) : plan),
    [batches, history, urgentBatch, plan],
  )
  const routes = dispatch ? dispatch.routes : plan.routes
  const m = useMemo(() => metrics({ routes: plan.routes, plants: plan.plants, batches, history }), [plan, batches, history])

  const picked = useMemo(() => {
    const s = new Set()
    if (dispatch) dispatch.routes.forEach((r) => r.stops.forEach((st) => progress >= st.frac && s.add(st.batch.id)))
    return s
  }, [dispatch, progress])

  const finishDispatch = useCallback((d) => {
    const ids = new Set(d.routes.flatMap((r) => r.stops.map((s) => s.batch.id)))
    const deliveredAt = Date.now()
    const done = d.routes.flatMap((r) => r.stops.map((s) => ({ ...s.batch, destId: r.dest.id, deliveredAt })))
    const fresh = [randomBatch(), randomBatch(), randomBatch()]
    setHistory((h) => [...h, ...done])
    setBatches((bs) => [...bs.filter((b) => !ids.has(b.id)), ...fresh])
    setDispatch(null)
    setProgress(0)
    const kg = done.reduce((s, b) => s + b.weightKg, 0)
    setToast({ msg: `${d.routes.length} trucks delivered ${kg.toLocaleString('en-IN')} kg · held loads wait for more feedstock · 3 new batches arrived`, tone: 'ok' })
  }, [])

  useEffect(() => {
    if (!dispatch) return
    let raf
    const step = () => {
      const p = Math.min(1, (Date.now() - dispatch.start) / DISPATCH_MS)
      setProgress(p)
      if (p < 1) raf = requestAnimationFrame(step)
      else finishDispatch(dispatch)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [dispatch, finishDispatch])

  const dispatchable = plan.routes.filter((r) => !r.held)
  const startDispatch = () => {
    if (dispatch || !dispatchable.length) return
    setProgress(0)
    setDispatch({ routes: dispatchable, start: Date.now() })
  }

  // Where would this batch go right now? (used by the slide-over preview)
  const preview = (raw) => {
    const batch = { ...buildBatch(raw), id: '__preview' }
    const a = assign([...batches, batch], history)[batch.id]
    return { batch, a, dest: NODE_BY_ID[a.plantId] }
  }

  const addBatch = (raw, source) => {
    const b = makeBatch({ ...raw, source })
    const dest = NODE_BY_ID[assign([...batches, b], history)[b.id]?.plantId]
    setBatches((bs) => [...bs, b])
    setHighlightId(b.id)
    setFocus({ ...NODE_BY_ID[b.nodeId], t: Date.now() })
    return { b, dest }
  }

  const submitBatch = (raw) => {
    const { b, dest } = addBatch(raw, 'user')
    setModal(false)
    setToast({
      msg: `${raw.weightKg.toLocaleString('en-IN')} kg graded ${b.grade} (${GRADES[b.grade].label}) → ${dest?.name ?? 'holding — plants full'}. Routes re-optimized.`,
      tone: b.grade === 'C' ? 'warn' : 'ok',
    })
  }

  const urgent = () => {
    setTab('map')
    const { dest } = addBatch(URGENT, 'urgent')
    setToast({ msg: `URGENT: 2,000 kg fruit pulp at Gollapudi Cold Storage — 2 h window. Assigned → ${dest?.name ?? 'holding'}.`, tone: 'alert' })
  }

  const reset = () => {
    setDispatch(null)
    setProgress(0)
    setHistory([])
    setBatches(seedBatches())
    setHighlightId(null)
    setFocus(null)
    setToast({ msg: 'Demo data reset.', tone: 'ok' })
  }

  const focusNode = (n) => {
    setTab('map')
    setFocus({ ...n, t: Date.now() })
  }

  return (
    <div className="flex h-full flex-col">
      <Header tab={tab} setTab={setTab} demoOn={demoOn} setDemoOn={setDemoOn} onLog={() => setModal(true)} />
      {demoOn && <DemoStrip apiKey={apiKey} setApiKey={setApiKey} onReset={reset} onUrgent={urgent} />}
      <StoryBanner />
      <KpiBar m={m} />
      <main className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        {tab === 'map' ? (
          <div className="flex h-full flex-col gap-4 px-4 pb-4 lg:flex-row">
            <div className="h-[60vh] min-w-0 lg:h-full lg:flex-1">
              <MapView
                batches={batches}
                routes={routes}
                plants={plan.plants}
                assignment={plan.assignment}
                now={now}
                picked={picked}
                progress={progress}
                dispatching={!!dispatch}
                canDispatch={dispatchable.length > 0}
                onDispatch={startDispatch}
                focus={focus}
              />
            </div>
            <div className="min-h-[50vh] lg:h-full lg:w-[460px] lg:shrink-0">
              <Manifest
                routes={routes}
                unassigned={plan.unassigned}
                now={now}
                dispatching={!!dispatch}
                progress={progress}
                highlightId={highlightId}
                onFocus={focusNode}
              />
            </div>
          </div>
        ) : (
          <Analytics m={m} plan={plan} beforePlan={beforePlan} urgentBatch={urgentBatch} batches={batches} history={history} now={now} onUrgent={urgent} />
        )}
      </main>

      <BatchModal open={modal} onClose={() => setModal(false)} onSubmit={submitBatch} apiKey={apiKey} preview={preview} />

      {toast && (
        <div
          role="status"
          className={`bl-fade fixed bottom-6 left-1/2 z-[3000] flex max-w-3xl -translate-x-1/2 items-center gap-3 rounded-xl px-5 py-3 text-sm font-semibold shadow-2xl ${
            toast.tone === 'alert' ? 'bg-red-600 text-white' : toast.tone === 'warn' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
          }`}
        >
          {toast.tone === 'alert' ? <Siren size={20} /> : <CheckCircle2 size={20} />}
          {toast.msg}
        </div>
      )}
    </div>
  )
}
