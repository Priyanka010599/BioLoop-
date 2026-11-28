import { useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, Polygon, GeoJSON, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import { renderToStaticMarkup } from 'react-dom/server'
import { Snowflake, Store, Building2, Milk, Factory, Sprout, Warehouse, Truck, Play, Loader2 } from 'lucide-react'
import { NODES, NODE_BY_ID, TYPE_LABEL, isSupply } from '../data/seed'
import { GRADES, CONTAMINATION, fmtCountdown, cbgKg, cnStatus } from '../lib/grading'
import { pointAlong } from '../lib/routing'
import apBoundary from '../data/ap-boundary.json'
import { GradeChip, num, inr } from './ui'

const ICONS = { cold: Snowflake, mandi: Store, apartment: Building2, dairy: Milk, cbg: Factory, compost: Sprout, depot: Warehouse }
const BG = { cbg: '#7c3aed', compost: '#78350f', depot: '#475569' }
const URGENT_MS = 2.5 * 3600000
const iconCache = new Map()

function nodeIcon(node, ring, urgent) {
  const key = `${node.type}|${ring}|${urgent}`
  if (iconCache.has(key)) return iconCache.get(key)
  const supply = isSupply(node.type)
  const size = supply ? 38 : 44
  const Icon = ICONS[node.type]
  const style = `width:${size}px;height:${size}px;background:${supply ? '#2563eb' : BG[node.type]};border-radius:${supply ? '50%' : '12px'};${
    ring ? `outline:4px solid ${ring};outline-offset:2px;` : ''
  }`
  const icon = L.divIcon({
    html: `<div class="bl-pin ${urgent ? 'bl-pulse' : ''}" style="${style}">${renderToStaticMarkup(<Icon size={20} strokeWidth={2.2} />)}</div>`,
    className: 'bl-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
  iconCache.set(key, icon)
  return icon
}

function truckIcon(color) {
  const key = `truck|${color}`
  if (iconCache.has(key)) return iconCache.get(key)
  const icon = L.divIcon({
    html: `<div class="bl-pin" style="width:34px;height:34px;border-radius:50%;background:${color}">${renderToStaticMarkup(<Truck size={17} />)}</div>`,
    className: 'bl-marker',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })
  iconCache.set(key, icon)
  return icon
}

// The demo is locked to Andhra Pradesh: OSM's standard tiles draw India's disputed national borders (J&K, Arunachal)
// differently from the official Survey of India boundary, so the map never zooms or pans out far enough to show them.
// State outline: OpenStreetMap relation 2022095 (simplified), © OpenStreetMap contributors, ODbL.
const AP_LIMITS = [
  [12.1, 76.2],
  [19.7, 85.3],
]
const toLatLng = (ring) => ring.map(([lng, lat]) => [lat, lng])
const AP_POLYS = apBoundary.geometry.type === 'MultiPolygon' ? apBoundary.geometry.coordinates : [apBoundary.geometry.coordinates]
// Dim everything outside the state: a large rectangle with the state's outer rings cut out as holes
const OUTSIDE_MASK = [
  [
    [5, 68],
    [5, 92],
    [26, 92],
    [26, 68],
  ],
  ...AP_POLYS.map((poly) => toLatLng(poly[0])),
]

// Fit all nodes once the container has its final (flex) size — fitting at mount uses a stale height.
const ALL_BOUNDS = NODES.map((n) => [n.lat, n.lng])
function FitAll() {
  const map = useMap()
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize()
      map.fitBounds(ALL_BOUNDS, { padding: [40, 40] })
    }, 50)
    return () => clearTimeout(t)
  }, [map])
  return null
}

function FlyTo({ focus, markers }) {
  const map = useMap()
  useEffect(() => {
    if (!focus) return
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 12), { duration: 0.8 })
    const t = setTimeout(() => markers.current[focus.id]?.openPopup(), 900)
    return () => clearTimeout(t)
  }, [focus, map, markers])
  return null
}

const Kicker = ({ color, children }) => (
  <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color }}>
    {children}
  </div>
)

function SupplyPopup({ node, batches, now, picked, assignment }) {
  return (
    <div>
      <Kicker color="#2563eb">{TYPE_LABEL[node.type]}</Kicker>
      <div className="mb-1 text-base font-extrabold">{node.name}</div>
      {batches.length === 0 && <p className="text-sm text-slate-500">No pending batches.</p>}
      {batches.map((b) => {
        const left = b.expiresAt - now
        const dest = NODE_BY_ID[assignment[b.id]?.plantId]
        return (
          <div key={b.id} className="mt-2 rounded-lg border border-slate-200 p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">{b.category}</span>
              <GradeChip grade={b.grade} />
            </div>
            <div className="mt-1 flex items-center justify-between text-sm">
              <span className="font-semibold">{num(b.weightKg)} kg</span>
              <span className={left < URGENT_MS ? 'font-bold text-red-600' : 'text-slate-600'}>⏱ {fmtCountdown(left)} pickup window</span>
            </div>
            <div className="text-xs text-slate-500">
              {CONTAMINATION[b.contamination]} · {b.grade === 'C' ? 'no CBG' : `~${cbgKg(b).toFixed(1)} kg CBG`} → {dest ? dest.name : 'holding'}
              {picked.has(b.id) && <span className="ml-1 font-bold text-emerald-600">· ✓ loaded</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function PlantPopup({ plant, inbound }) {
  const s = cnStatus(plant.cn)
  return (
    <div>
      <Kicker color="#7c3aed">CBG Plant · {plant.capacityT} t/day</Kicker>
      <div className="mb-1 text-base font-extrabold">{plant.name}</div>
      <p className="text-xs text-slate-500">Current mix: {plant.mix}</p>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded bg-slate-200">
        <div className="h-full bg-violet-400" style={{ width: `${(plant.baselineT / plant.capacityT) * 100}%` }} />
        <div className="h-full bg-emerald-500" style={{ width: `${((plant.loadT - plant.baselineT) / plant.capacityT) * 100}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-600">
        <b>{Math.round(plant.util * 100)}% utilised</b> — {plant.loadT.toFixed(1)} t ({(plant.loadT - plant.baselineT).toFixed(1)} t from BioLoop)
      </p>
      <p className="mt-1 text-xs">
        Blended C:N <b>{plant.cn.toFixed(1)}</b> · <span style={{ color: s.tone }} className="font-bold">{s.label}</span>
      </p>
      {inbound.map((r) => (
        <div key={r.id} className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 p-2 text-sm">
          <span className="font-semibold">
            {r.id} · {num(r.loadKg)} kg {r.held && <span className="text-slate-400">(holding)</span>}
          </span>
          <GradeChip grade={r.grade} />
        </div>
      ))}
    </div>
  )
}

function SimplePopup({ node, inbound }) {
  return (
    <div>
      <Kicker color={BG[node.type]}>{TYPE_LABEL[node.type]}</Kicker>
      <div className="mb-1 text-base font-extrabold">{node.name}</div>
      <p className="text-sm text-slate-600">
        {node.type === 'depot' ? 'All EV trucks start and end each trip here.' : 'Grade C only — contaminated or very-low-yield waste, screened and composted.'}
      </p>
      {inbound.map((r) => (
        <div key={r.id} className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 p-2 text-sm">
          <span className="font-semibold">{r.id} · {num(r.loadKg)} kg</span>
          <GradeChip grade={r.grade} />
        </div>
      ))}
    </div>
  )
}

export default function MapView({ batches, routes, plants, assignment, now, picked, progress, dispatching, canDispatch, onDispatch, focus }) {
  const markers = useRef({})
  const plantById = Object.fromEntries(plants.map((p) => [p.id, p]))
  return (
    <div className="relative h-full min-h-[420px] overflow-hidden rounded-2xl border border-slate-800 shadow-xl">
      <MapContainer bounds={ALL_BOUNDS}
        boundsOptions={{ padding: [40, 40] }}
        maxBounds={AP_LIMITS}
        maxBoundsViscosity={1}
        minZoom={7} className="h-full w-full" scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Polygon positions={OUTSIDE_MASK} pathOptions={{ stroke: false, fillColor: '#0f172a', fillOpacity: 0.35 }} interactive={false} />
        <GeoJSON data={apBoundary} style={{ color: '#059669', weight: 3, fill: false }} interactive={false} />
        <FitAll />
        <FlyTo focus={focus} markers={markers} />

        {routes.filter((r) => !r.held).map((r) => (
          <Polyline key={`${r.id}-c`} positions={r.path} pathOptions={{ color: '#fff', weight: 10, opacity: 0.85 }} />
        ))}
        {routes.map((r) => (
          <Polyline
            key={r.id}
            positions={r.path}
            pathOptions={{ color: GRADES[r.grade].color, weight: r.held ? 4 : 5, opacity: r.held ? 0.55 : 0.95, dashArray: r.held ? '8 10' : null }}
          >
            <Tooltip sticky>
              {r.id} → {r.dest.name} · {r.distanceKm.toFixed(1)} km · {num(r.loadKg)} kg
              {r.grade !== 'C' && (
                <>
                  <br />
                  Gas {inr(r.value)} · blending {inr(r.blend)} · haul {inr(r.cost)} · <b>{r.held ? 'Holding' : 'Dispatched'}</b>
                  {!r.held && r.value < r.cost && ' — Dispatched for blending value'}
                </>
              )}
            </Tooltip>
          </Polyline>
        ))}

        {NODES.map((n) => {
          const supply = isSupply(n.type)
          const mine = supply ? batches.filter((b) => b.nodeId === n.id) : []
          const urgentest = mine.reduce((a, b) => (!a || b.expiresAt < a.expiresAt ? b : a), null)
          const ring = urgentest ? GRADES[urgentest.grade].color : null
          const urgent = urgentest ? urgentest.expiresAt - now < URGENT_MS : false
          const inbound = supply ? [] : routes.filter((r) => r.dest.id === n.id)
          return (
            <Marker key={n.id} position={[n.lat, n.lng]} icon={nodeIcon(n, ring, urgent)} ref={(m) => (markers.current[n.id] = m)}>
              <Popup>
                {supply ? (
                  <SupplyPopup node={n} batches={mine} now={now} picked={picked} assignment={assignment} />
                ) : n.type === 'cbg' ? (
                  <PlantPopup plant={plantById[n.id]} inbound={inbound} />
                ) : (
                  <SimplePopup node={n} inbound={inbound} />
                )}
              </Popup>
            </Marker>
          )
        })}

        {dispatching &&
          routes.map((r) => <Marker key={`t-${r.id}`} position={pointAlong(r, progress)} icon={truckIcon(GRADES[r.grade].color)} zIndexOffset={1000} interactive={false} />)}
      </MapContainer>

      <button
        onClick={onDispatch}
        disabled={dispatching || !canDispatch}
        className="absolute right-4 top-4 z-[1000] flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-xl transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {dispatching ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
        {dispatching ? `Dispatching… ${Math.round(progress * 100)}%` : 'Simulate Live Dispatch'}
      </button>

      <div className="absolute bottom-4 left-4 z-[1000] rounded-xl bg-slate-950/90 p-3 text-xs text-slate-200 shadow-xl backdrop-blur">
        <div className="mb-1.5 font-bold uppercase tracking-wider text-slate-400">Legend</div>
        <div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-blue-600" /> Supply (cold storage · mandi · apartment · dairy)</div>
        <div className="mt-1 flex items-center gap-2"><span className="h-3 w-3 rounded bg-violet-600" /> CBG plant</div>
        <div className="mt-1 flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ background: BG.compost }} /> Compost hub</div>
        <div className="mt-1 flex items-center gap-2"><span className="h-3 w-3 rounded bg-slate-500" /> EV depot (trips start here)</div>
        {['A', 'B', 'C'].map((g) => (
          <div key={g} className="mt-1 flex items-center gap-2">
            <span className="h-1.5 w-5 rounded" style={{ background: GRADES[g].color }} /> Grade {g} → {GRADES[g].dest}
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2"><span className="w-5 border-t-[3px] border-emerald-600" /> Andhra Pradesh state boundary</div>
        <div className="mt-1 flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-slate-400" /> Holding — gas + blending value &lt; haul cost</div>
      </div>
    </div>
  )
}
