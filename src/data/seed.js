import { triage } from '../lib/grading'

// 15 Vijayawada (Andhra Pradesh) locations: 11 supply (incl. 1 dairy as manure supply) + 3 CBG plants + 1 compost hub,
// plus the EV depot. Localities are real; the plants, apartment complexes, dairy and all volumes are fictional demo data.
export const NODES = [
  // Supply — cold storages
  { id: 'cs1', type: 'cold', name: 'Gollapudi Cold Storage', lat: 16.539, lng: 80.584 },
  { id: 'cs2', type: 'cold', name: 'Ramavarappadu Cold Storage', lat: 16.5375, lng: 80.684 },
  // Supply — mandis
  { id: 'm1', type: 'mandi', name: 'Gollapudi Wholesale Market', lat: 16.5345, lng: 80.5925 },
  { id: 'm2', type: 'mandi', name: 'Kaleswara Rao Market', lat: 16.5165, lng: 80.6125 },
  { id: 'm3', type: 'mandi', name: 'Patamata Rythu Bazaar', lat: 16.4955, lng: 80.6625 },
  // Supply — apartment complexes
  { id: 'a1', type: 'apartment', name: 'Benz Circle Residency', lat: 16.4995, lng: 80.6555 },
  { id: 'a2', type: 'apartment', name: 'Gunadala Heights', lat: 16.5255, lng: 80.661 },
  { id: 'a3', type: 'apartment', name: 'Moghalrajpuram Towers', lat: 16.506, lng: 80.639 },
  { id: 'a4', type: 'apartment', name: 'Kanuru Gardens', lat: 16.487, lng: 80.69 },
  { id: 'a5', type: 'apartment', name: 'Poranki Enclave', lat: 16.472, lng: 80.713 },
  // Supply — dairy (manure, high-nitrogen)
  { id: 'd1', type: 'dairy', name: 'Kankipadu Dairy Farm', lat: 16.44, lng: 80.77 },
  // Demand — CBG plants (capacity & current feedstock mix, tonnes/day)
  {
    id: 'g1', type: 'cbg', name: 'Gannavaram CBG Plant', lat: 16.542, lng: 80.802,
    capacityT: 50, baselineT: 29, baselineTsPct: 25, baselineNPctDM: 1.3, baselineCN: 34, mix: 'Sugarcane press mud + crop residue',
  },
  {
    id: 'g2', type: 'cbg', name: 'Nunna CBG Plant', lat: 16.587, lng: 80.655,
    capacityT: 30, baselineT: 17, baselineTsPct: 22, baselineNPctDM: 2.8, baselineCN: 16, mix: 'Hotel & canteen food waste',
  },
  {
    id: 'g3', type: 'cbg', name: 'Kondapalli CBG Plant', lat: 16.62, lng: 80.54,
    capacityT: 20, baselineT: 12, baselineTsPct: 14, baselineNPctDM: 1.9, baselineCN: 24, mix: 'Market veg waste + cattle dung',
  },
  // Demand — compost hub (Grade C only)
  { id: 'k1', type: 'compost', name: 'Ajit Singh Nagar Compost Hub', lat: 16.533, lng: 80.63, capacityT: 40 },
  // Fleet depot (all trucks start and end here)
  { id: 'dep', type: 'depot', name: 'BioLoop EV Depot, Auto Nagar', lat: 16.496, lng: 80.678 },
]

export const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]))
export const PLANTS = NODES.filter((n) => n.type === 'cbg')
export const COMPOST = NODE_BY_ID.k1
export const DEPOT = NODE_BY_ID.dep
export const isSupply = (type) => ['cold', 'mandi', 'apartment', 'dairy'].includes(type)
export const SUPPLY_NODES = NODES.filter((n) => isSupply(n.type))
export const TYPE_LABEL = {
  cold: 'Cold Storage',
  mandi: 'Mandi',
  apartment: 'Apartment Complex',
  dairy: 'Dairy Farm (manure supply)',
  cbg: 'CBG Plant',
  compost: 'Compost Hub',
  depot: 'EV Depot',
}

// A batch without an id — used for previews
export function buildBatch({ nodeId, category, weightKg, hours, contamination, confidence, source = 'user' }, now = Date.now()) {
  const t = triage({ category, hours, contamination, confidence })
  return { nodeId, category, weightKg, hours, ...t, source, createdAt: now, expiresAt: now + t.remainingMin * 60000 }
}

let seq = 0
export const makeBatch = (raw, now = Date.now()) => ({ id: `B${++seq}`, ...buildBatch(raw, now) })

const SEED = [
  ['cs1', 'Fruit & Veg Pulp', 1800, 6, 'clean'],
  ['cs2', 'Fruit & Veg Pulp', 1200, 10, 'clean'],
  ['m1', 'Leafy Greens', 2200, 8, 'clean'],
  ['m2', 'Fruit & Veg Pulp', 2400, 5, 'clean'],
  ['m2', 'Leafy Greens', 900, 12, 'minor'],
  ['m3', 'Mixed Wet Waste', 1500, 6, 'heavy'],
  ['a1', 'Cooked Food Waste', 400, 4, 'clean'],
  ['a2', 'Mixed Wet Waste', 350, 5, 'clean'],
  ['a3', 'Garden Trimmings', 300, 20, 'clean'],
  ['a2', 'Garden Trimmings', 800, 6, 'clean'],
  ['a4', 'Bakery Surplus', 150, 8, 'clean'],
  ['a5', 'Cooked Food Waste', 300, 3, 'minor'],
  ['d1', 'Dairy Manure', 2500, 6, 'clean'],
]

export const seedBatches = (now = Date.now()) =>
  SEED.map(([nodeId, category, weightKg, hours, contamination]) =>
    makeBatch({ nodeId, category, weightKg, hours, contamination, source: 'seed' }, now),
  )

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const SIM = {
  cold: { cats: ['Fruit & Veg Pulp'], kg: [500, 2000] },
  mandi: { cats: ['Fruit & Veg Pulp', 'Leafy Greens'], kg: [500, 2500] },
  apartment: { cats: ['Cooked Food Waste', 'Mixed Wet Waste', 'Bakery Surplus', 'Garden Trimmings'], kg: [100, 500] },
  dairy: { cats: ['Dairy Manure'], kg: [1000, 2500] },
}

// Random inbound batch used by the live-dispatch simulation
export function randomBatch(now = Date.now()) {
  const node = pick(SUPPLY_NODES)
  const { cats, kg } = SIM[node.type]
  const weightKg = Math.round((kg[0] + Math.random() * (kg[1] - kg[0])) / 50) * 50
  const r = Math.random()
  const contamination = r < 0.75 ? 'clean' : r < 0.9 ? 'minor' : 'heavy'
  return makeBatch({ nodeId: node.id, category: pick(cats), weightKg, hours: 1 + Math.floor(Math.random() * 10), contamination, source: 'sim' }, now)
}
