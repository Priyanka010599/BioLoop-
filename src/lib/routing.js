import { NODE_BY_ID, PLANTS, COMPOST, DEPOT } from '../data/seed'
import { roadKm } from './geo'
import { gasValueINR, cbgKg, landfillCO2e } from './grading'
import { blendCN, todaysFeed, gapToBand, scoreBatchForPlant } from './blending'
import {
  FEEDSTOCK,
  KG_CBG_PER_M3_BIOGAS,
  CBG_PRICE_INR_PER_KG,
  HAUL_COST_INR_PER_KM,
  TRUCK_CAP_KG,
  SPEED_KMPH,
  STOP_MIN,
  URGENCY_KM_PER_H,
  LPG_KG_PER_KG_CBG,
  CORRECTIVES,
} from '../config/constants'

// ── Adapters from BioLoop's batch/plant shapes to the blending module's ─────
const feedOf = (category) => {
  const f = FEEDSTOCK[category]
  return { ts: f.tsPct / 100, nPctDM: f.nPctDM, cn: f.cn, cbgKgPerTonne: f.biogasM3PerT * KG_CBG_PER_M3_BIOGAS }
}
const asBatch = (b) => ({ massKg: b.weightKg, feedstock: feedOf(b.category) })
const asPlant = (p) => ({
  capacityTpd: p.capacityT,
  baselineUtilisation: p.baselineT / p.capacityT,
  regularFeed: { ts: p.baselineTsPct / 100, nPctDM: p.baselineNPctDM, cn: p.baselineCN },
})
const CORRECTIVE_FEEDS = { nitrogenRich: feedOf(CORRECTIVES.nitrogenRich), carbonRich: feedOf(CORRECTIVES.carbonRich) }

// Batches already delivered to each plant today
const deliveredByPlant = (history) => Object.fromEntries(PLANTS.map((p) => [p.id, history.filter((b) => b.destId === p.id).map(asBatch)]))
const loadKg = (feed) => feed.reduce((s, c) => s + c.massKg, 0)

// Extra km of inserting `node` into a depot → pickups → plant path at its cheapest position.
// Approximation: ignores truck capacity, so a group that later needs a second truck is under-charged.
function insertion(path, node, plant) {
  const pts = [DEPOT, ...path, plant]
  let km = Infinity
  let at = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const d = roadKm(pts[i], node) + roadKm(node, pts[i + 1]) - roadKm(pts[i], pts[i + 1])
    if (d < km) {
      km = d
      at = i
    }
  }
  return { km, at }
}

/**
 * Blending assignment — most urgent batches first, each to the CBG plant with the best
 * gas value − insertion haul cost + C:N pull bonus + spare-capacity score. Grade C → compost hub.
 * Plants without room are never offered, so utilisation can't pass 100 %.
 */
export function assign(batches, history) {
  const assigned = deliveredByPlant(history)
  const paths = Object.fromEntries(PLANTS.map((p) => [p.id, { A: [], B: [] }])) // pickup order per plant & grade (trucks never mix grades)
  const out = {}
  for (const b of [...batches].sort((x, y) => x.expiresAt - y.expiresAt)) {
    if (b.grade === 'C') {
      out[b.id] = { plantId: COMPOST.id }
      continue
    }
    const ab = asBatch(b)
    const options = PLANTS.map((p) => {
      const plant = asPlant(p)
      const current = todaysFeed(plant, assigned[p.id])
      const capKg = p.capacityT * 1000
      const ins = insertion(paths[p.id][b.grade], NODE_BY_ID[b.nodeId], p)
      const s = scoreBatchForPlant(ab, plant, assigned[p.id], {
        cbgPricePerKg: CBG_PRICE_INR_PER_KG,
        haulCostPerKm: HAUL_COST_INR_PER_KM,
        distanceKm: ins.km,
      })
      return {
        ...s,
        plantId: p.id,
        insertAt: ins.at,
        insertKm: ins.km,
        cnBefore: blendCN(current),
        utilBefore: loadKg(current) / capKg,
        utilAfter: (loadKg(current) + b.weightKg) / capKg,
      }
    }).filter((o) => o.utilAfter <= 1)
    if (!options.length) {
      out[b.id] = { plantId: null, reason: 'All CBG plants at daily capacity' }
      continue
    }
    const best = options.reduce((a, c) => (c.score > a.score ? c : a))
    assigned[best.plantId].push(ab)
    paths[best.plantId][b.grade].splice(best.insertAt, 0, NODE_BY_ID[b.nodeId])
    out[b.id] = { ...best, options }
  }
  return out
}

/**
 * Greedy nearest-neighbour routing per (grade, assigned plant) — grades never share a truck.
 * Each truck leaves the depot, picks the next stop minimising road-km + URGENCY × hours-left,
 * drops at its plant and returns to the depot. A trip is HELD for batching only when
 * gas value + blending value (summed C:N pull bonus of its loads) < haul cost.
 */
export function planRoutes(batches, assignment, now = Date.now()) {
  const groups = {}
  for (const b of batches) {
    const a = assignment[b.id]
    if (!a?.plantId) continue
    ;(groups[`${b.grade}|${a.plantId}`] ??= []).push(b)
  }
  const counter = { A: 0, B: 0, C: 0 }
  const routes = []
  for (const key of Object.keys(groups).sort()) {
    const [grade, plantId] = key.split('|')
    const dest = NODE_BY_ID[plantId]
    let left = groups[key]
    while (left.length) {
      let pos = DEPOT
      const picked = []
      let load = 0
      for (;;) {
        let best = null
        let bestScore = Infinity
        for (const c of left) {
          if (load + c.weightKg > TRUCK_CAP_KG) continue
          const score = roadKm(pos, NODE_BY_ID[c.nodeId]) + URGENCY_KM_PER_H * Math.max(0, (c.expiresAt - now) / 3.6e6)
          if (score < bestScore) {
            bestScore = score
            best = c
          }
        }
        if (!best) break
        picked.push(best)
        load += best.weightKg
        pos = NODE_BY_ID[best.nodeId]
        left = left.filter((x) => x !== best)
      }
      if (!picked.length) {
        picked.push(left[0]) // oversize batch — carry it alone
        load = left[0].weightKg
        left = left.slice(1)
      }

      const nodes = [DEPOT, ...picked.map((b) => NODE_BY_ID[b.nodeId]), dest]
      const cum = [0]
      for (let i = 1; i < nodes.length; i++) cum.push(cum[i - 1] + roadKm(nodes[i - 1], nodes[i]))
      const oneWay = cum[cum.length - 1]
      const tripKm = oneWay + roadKm(dest, DEPOT)
      const value = picked.reduce((s, b) => s + gasValueINR(b), 0)
      const blend = picked.reduce((s, b) => s + (assignment[b.id].cnBonus ?? 0), 0)
      const cost = tripKm * HAUL_COST_INR_PER_KM
      const stops = picked.map((batch, i) => {
        const etaMin = (cum[i + 1] / SPEED_KMPH) * 60 + STOP_MIN * i
        return { batch, node: nodes[i + 1], etaMin, atRisk: etaMin * 60000 > batch.expiresAt - now, frac: cum[i + 1] / oneWay }
      })
      routes.push({
        id: `EV-${grade}${++counter[grade]}`,
        grade,
        stops,
        dest,
        distanceKm: tripKm,
        loadKg: load,
        etaMin: (oneWay / SPEED_KMPH) * 60 + STOP_MIN * picked.length,
        atRisk: stops.some((s) => s.atRisk),
        value,
        blend,
        cost,
        held: grade !== 'C' && value + blend < cost,
        path: nodes.map((x) => [x.lat, x.lng]),
        cum,
      })
    }
  }
  return routes
}

// Plant state after the dispatchable (non-held) routes are delivered
export function plantView(routes, history) {
  const assigned = deliveredByPlant(history)
  for (const r of routes) if (!r.held && assigned[r.dest.id]) r.stops.forEach((s) => assigned[r.dest.id].push(asBatch(s.batch)))
  return PLANTS.map((p) => {
    const plant = asPlant(p)
    const feed = todaysFeed(plant, assigned[p.id])
    const loadT = loadKg(feed) / 1000
    return { ...p, loadT, cn: blendCN(feed), util: loadT / p.capacityT, gap: gapToBand(plant, assigned[p.id], CORRECTIVE_FEEDS) }
  })
}

export function runPlan(batches, history, now = Date.now()) {
  const assignment = assign(batches, history)
  const routes = planRoutes(batches, assignment, now)
  return {
    assignment,
    routes,
    unassigned: batches.filter((b) => !assignment[b.id]?.plantId),
    plants: plantView(routes, history),
  }
}

// Position [lat,lng] at progress p (0..1) along a route's path
export function pointAlong(route, p) {
  const total = route.cum[route.cum.length - 1]
  const target = p * total
  let i = 1
  while (i < route.cum.length - 1 && route.cum[i] < target) i++
  const seg = route.cum[i] - route.cum[i - 1] || 1
  const t = Math.min(1, Math.max(0, (target - route.cum[i - 1]) / seg))
  const [a, b] = [route.path[i - 1], route.path[i]]
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

export function metrics({ routes, plants, batches, history }) {
  const scheduled = routes.filter((r) => !r.held).flatMap((r) => r.stops.map((s) => s.batch))
  const counted = [...scheduled, ...history]
  const cbg = counted.reduce((s, b) => s + cbgKg(b), 0)
  const all = [...batches, ...history]
  const byGrade = { A: 0, B: 0, C: 0 }
  const byCategory = {}
  for (const b of all) {
    byGrade[b.grade] += b.weightKg
    byCategory[b.category] = (byCategory[b.category] || 0) + b.weightKg
  }
  const capT = plants.reduce((s, p) => s + p.capacityT, 0)
  return {
    cbg,
    cbgDelivered: history.reduce((s, b) => s + cbgKg(b), 0),
    lpg: cbg * LPG_KG_PER_KG_CBG,
    co2e: counted.reduce((s, b) => s + landfillCO2e(b), 0),
    blocked: all.filter((b) => b.contamination === 'heavy').length,
    util: plants.reduce((s, p) => s + p.loadT, 0) / capT,
    baseUtil: plants.reduce((s, p) => s + p.baselineT, 0) / capT,
    heldTrips: routes.filter((r) => r.held).length,
    byGrade,
    byCategory,
  }
}
