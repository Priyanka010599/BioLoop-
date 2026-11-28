// C:N blending and plant-assignment scoring for BioLoop.
// C:N of a mix is total carbon / total nitrogen, never an average of ratios.
// Each feedstock needs: ts (total solids, fraction of wet mass), nPctDM (N as % of dry matter), cn.
import { CN_TARGET, BLEND_WEIGHTS } from '../config/constants'

export const CN_BAND = { min: CN_TARGET[0], max: CN_TARGET[1] }

const nitrogenPerKg = (f) => f.ts * (f.nPctDM / 100)
const carbonPerKg = (f) => nitrogenPerKg(f) * f.cn

export function blendTotals(components) {
  return components.reduce(
    (acc, c) => ({
      carbon: acc.carbon + c.massKg * carbonPerKg(c),
      nitrogen: acc.nitrogen + c.massKg * nitrogenPerKg(c),
      massKg: acc.massKg + c.massKg,
    }),
    { carbon: 0, nitrogen: 0, massKg: 0 },
  )
}

export function blendCN(components) {
  const { carbon, nitrogen } = blendTotals(components)
  return nitrogen > 0 ? carbon / nitrogen : null
}

export function distanceToBand(cn, band = CN_BAND) {
  if (cn == null) return 0
  if (cn < band.min) return band.min - cn
  if (cn > band.max) return cn - band.max
  return 0
}

// Carbon-equivalent kg this load moves the plant toward the C:N band (negative = away).
export function pullTowardBand(components, load, band = CN_BAND) {
  const { carbon: C0, nitrogen: N0 } = blendTotals(components)
  const c = load.massKg * carbonPerKg(load)
  const n = load.massKg * nitrogenPerKg(load)
  const cn = C0 / N0
  const C1 = C0 + c
  const N1 = N0 + n
  // Out of band: pull toward the near edge, minus any overshoot past the FAR edge.
  if (cn > band.max) {
    let pull = band.max * n - c
    if (C1 / N1 < band.min) pull -= band.min * N1 - C1
    return pull
  }
  if (cn < band.min) {
    let pull = c - band.min * n
    if (C1 / N1 > band.max) pull -= C1 - band.max * N1
    return pull
  }
  if (C1 / N1 > band.max) return -(C1 - band.max * N1)
  if (C1 / N1 < band.min) return -(band.min * N1 - C1)
  return 0
}

// Today's feed = the plant's regular feed plus everything BioLoop has assigned to it.
export function todaysFeed(plant, assignedBatches) {
  const regular = {
    massKg: plant.capacityTpd * 1000 * plant.baselineUtilisation,
    ...plant.regularFeed,
  }
  return [regular, ...assignedBatches.map((b) => ({ massKg: b.massKg, ...b.feedstock }))]
}

// kg of a corrective feedstock needed to bring today's feed to the nearest band edge.
// Solves (C0 + c·x) / (N0 + n·x) = target for x.
export function correctiveNeedKg(components, corrective, band = CN_BAND) {
  const { carbon: C0, nitrogen: N0 } = blendTotals(components)
  const cn = C0 / N0
  if (cn >= band.min && cn <= band.max) return { needKg: 0, direction: 'in-band', target: null }

  const target = cn > band.max ? band.max : band.min
  const direction = cn > band.max ? 'needs-nitrogen' : 'needs-carbon'
  const c = carbonPerKg(corrective)
  const n = nitrogenPerKg(corrective)
  const denom = target * n - c

  // Corrective feedstock must lie on the other side of the target, or it can never close the gap.
  const helps = direction === 'needs-nitrogen' ? corrective.cn < target : corrective.cn > target
  if (!helps || denom === 0) return { needKg: Infinity, direction, target }

  return { needKg: Math.max(0, (C0 - target * N0) / denom), direction, target }
}

// "Gannavaram needs ~8 t of N-rich feed today; BioLoop's loads close 30% of the gap."
export function gapToBand(plant, assignedBatches, correctives, band = CN_BAND) {
  const before = [{ massKg: plant.capacityTpd * 1000 * plant.baselineUtilisation, ...plant.regularFeed }]
  const after = todaysFeed(plant, assignedBatches)
  const cnBefore = blendCN(before)
  const cnAfter = blendCN(after)

  const corrective = cnBefore > band.max ? correctives.nitrogenRich : correctives.carbonRich
  const need = correctiveNeedKg(before, corrective, band)

  const helpful = assignedBatches.filter((b) =>
    need.direction === 'needs-nitrogen' ? b.feedstock.cn < band.max : need.direction === 'needs-carbon' ? b.feedstock.cn > band.min : false,
  )
  const deliveredKg = helpful.reduce((s, b) => s + b.massKg, 0)

  // Coverage and remainingKg use pullTowardBand — the same quantity as the assigner's C:N bonus — so a load that
  // scores negative there also reduces coverage here. Gap = the corrective's pull at needKg; summing ALL assigned
  // loads nets out any that push the wrong way, and pull ≥ gap exactly when cnAfter reaches the band edge.
  let coverage = 1
  let remainingKg = 0
  if (need.direction !== 'in-band') {
    if (!isFinite(need.needKg)) {
      coverage = 0
      remainingKg = Infinity
    } else {
      const gap = need.needKg * pullTowardBand(before, { massKg: 1, ...corrective }, band)
      const pull = assignedBatches.reduce((s, b) => s + pullTowardBand(before, { massKg: b.massKg, ...b.feedstock }, band), 0)
      coverage = Math.min(1, Math.max(0, pull / gap))
      remainingKg = (need.needKg * Math.max(0, gap - pull)) / gap // can exceed needKg when loads pushed the wrong way
    }
  }

  return {
    cnBefore,
    cnAfter,
    direction: need.direction,
    target: need.target,
    needKg: need.needKg,
    remainingKg,
    deliveredKg,
    coverage,
    inBandAfter: distanceToBand(cnAfter, band) === 0,
  }
}

// Higher is better. Returns parts so the analytics panel can show why a plant won.
export function scoreBatchForPlant(batch, plant, assignedToPlant, { cbgPricePerKg, haulCostPerKm, distanceKm }, weights = BLEND_WEIGHTS) {
  const gasValue = (batch.massKg / 1000) * batch.feedstock.cbgKgPerTonne * cbgPricePerKg
  const haulCost = distanceKm * haulCostPerKm

  const current = todaysFeed(plant, assignedToPlant)
  const withBatch = [...current, { massKg: batch.massKg, ...batch.feedstock }]
  const cnBonus = pullTowardBand(current, { massKg: batch.massKg, ...batch.feedstock }) * weights.perKgCarbonPull

  const capacityKg = plant.capacityTpd * 1000
  const loadAfter = blendTotals(withBatch).massKg
  const spareFraction = (capacityKg - loadAfter) / capacityKg
  const capacityBonus = spareFraction >= 0 ? spareFraction * weights.capacity : -weights.overCapacityPenalty

  const tripWorthIt = gasValue > haulCost

  return {
    score: gasValue - haulCost + cnBonus + capacityBonus,
    gasValue,
    haulCost,
    cnBonus,
    capacityBonus,
    tripWorthIt,
    cnAfter: blendCN(withBatch),
  }
}
