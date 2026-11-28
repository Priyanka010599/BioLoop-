// ─────────────────────────────────────────────────────────────────────────────
// BioLoop — every tunable number lives in this file.
// Values are approximate, literature-range figures for a hackathon demo.
// Verify against current sources before quoting them as facts.
// ─────────────────────────────────────────────────────────────────────────────

// ── Feedstock properties (per tonne of FRESH material) ──────────────────────
// biogasM3PerT : biogas yield, m³ per tonne fresh matter
// tsPct        : total solids, % of fresh mass
// nPctDM       : nitrogen, % of dry matter (carbon is derived as N × C:N)
// cn           : carbon-to-nitrogen ratio
// baseGrade    : grade when clean (contamination can only lower it)
// pickupWindowH: hours after collection before odour / leachate / volatile-solids loss make pickup urgent
//
// Sources (typical ranges, not exact values):
//   • Biogas yield & TS: KTBL "Faustzahlen Biogas"; IEA Bioenergy Task 37 feedstock publications.
//   • C:N ratios: Cornell Waste Management Institute composting C:N tables; FAO (2003) "On-farm composting methods".
//   • N % of dry matter: set so implied carbon is about 45% of dry matter; replace with lab values.
export const FEEDSTOCK = {
  'Fruit & Veg Pulp': { biogasM3PerT: 90, tsPct: 12, nPctDM: 1.8, cn: 25, baseGrade: 'A', pickupWindowH: 24, note: 'Range ~60–120 m³/t; C:N ~20–35' },
  'Cooked Food Waste': { biogasM3PerT: 150, tsPct: 25, nPctDM: 3.0, cn: 15, baseGrade: 'A', pickupWindowH: 12, note: 'Range ~100–200 m³/t; C:N ~14–20' },
  'Bakery Surplus': { biogasM3PerT: 450, tsPct: 65, nPctDM: 1.5, cn: 30, baseGrade: 'A', pickupWindowH: 72, note: 'High-solids; dosed with dilution. Range ~350–550 m³/t' },
  'Leafy Greens': { biogasM3PerT: 45, tsPct: 8, nPctDM: 3.3, cn: 14, baseGrade: 'B', pickupWindowH: 18, note: 'Very wet, low solids. Range ~30–60 m³/t' },
  'Mixed Wet Waste': { biogasM3PerT: 80, tsPct: 20, nPctDM: 2.2, cn: 20, baseGrade: 'B', pickupWindowH: 12, note: 'Unsegregated household organics; variable' },
  'Dairy Manure': { biogasM3PerT: 30, tsPct: 10, nPctDM: 3.0, cn: 15, baseGrade: 'B', pickupWindowH: 48, note: 'Dung + urine slurry. Dry cow dung alone is often quoted near C:N 24' },
  'Garden Trimmings': { biogasM3PerT: 20, tsPct: 40, nPctDM: 0.8, cn: 60, baseGrade: 'B', pickupWindowH: 96, note: 'Low yield but carbon-rich co-substrate; branch-heavy woody loads are better composted' },
}

export const CN_TARGET = [20, 30] // stable digester band

// ── Biogas → CBG → LPG-equivalent ───────────────────────────────────────────
export const BIOGAS_CH4_FRACTION = 0.58 // raw biogas is typically 50–65 % CH4
export const UPGRADING_CH4_RECOVERY = 0.95 // methane recovered through upgrading (rest is slip/loss)
export const CH4_DENSITY_KG_PER_M3 = 0.717 // at 0 °C, 1 atm
export const KG_CBG_PER_M3_BIOGAS = BIOGAS_CH4_FRACTION * UPGRADING_CH4_RECOVERY * CH4_DENSITY_KG_PER_M3
// Net calorific values — IPCC 2006 Guidelines, Vol. 2, Ch. 1, Table 1.2
export const CBG_NCV_MJ_PER_KG = 48.0 // natural gas
export const LPG_NCV_MJ_PER_KG = 47.3 // LPG
export const LPG_KG_PER_KG_CBG = CBG_NCV_MJ_PER_KG / LPG_NCV_MJ_PER_KG

// ── Landfill methane avoided (conservative) ─────────────────────────────────
// IPCC 2006 Guidelines, Vol. 5, Ch. 3 mass balance: CH4 = W × DOC × DOCf × MCF × F × 16/12 × (1 − OX)
export const LANDFILL = {
  DOC: 0.15, // food waste, wet basis — IPCC 2006 Vol. 5 Ch. 2 Table 2.4
  DOCf: 0.5, // fraction of DOC that decomposes (IPCC default)
  MCF: 0.4, // unmanaged shallow site — the LOWEST IPCC MCF, hence conservative (managed anaerobic = 1.0)
  F: 0.5, // CH4 fraction of landfill gas (IPCC default)
  OX: 0, // oxidation factor (IPCC default for unmanaged sites)
  GWP_CH4: 27, // IPCC AR6 100-yr GWP, non-fossil methane
}
export const LANDFILL_CH4_KG_PER_KG = LANDFILL.DOC * LANDFILL.DOCf * LANDFILL.MCF * LANDFILL.F * (16 / 12) * (1 - LANDFILL.OX)
export const LANDFILL_CO2E_KG_PER_KG = LANDFILL_CH4_KG_PER_KG * LANDFILL.GWP_CH4
export const NOT_LANDFILL_BOUND = ['Dairy Manure'] // manure would not have gone to landfill — no credit

// ── Economics ────────────────────────────────────────────────────────────────
export const CBG_PRICE_INR_PER_KG = 54 // approx. SATAT oil-company offtake price — revise to the current rate
export const HAUL_COST_INR_PER_KM = 22 // EV light truck incl. driver & lease (assumption); scoring charges insertion km
// Trip-hold rule: a route is held only when (gas value + blending value) < haul cost. Grade C compost trips always run.

// ── Blending-assignment weights (₹-equivalent so they add to gas value − haul) ─
export const BLEND_WEIGHTS = {
  // Estimated co-substrate value (₹ per kg carbon-equivalent pull) — what a C:N-imbalanced plant would pay for
  // corrective feedstock. Pull toward the 20–30 band is positive, away is negative.
  perKgCarbonPull: 4,
  capacity: 800, // × plant's spare-capacity fraction (favour under-fed digesters)
  overCapacityPenalty: 5000, // in the scorer, but assign() never offers a plant without room
}
// Reference feedstocks for "how much corrective feed does this plant need today?"
export const CORRECTIVES = { nitrogenRich: 'Dairy Manure', carbonRich: 'Garden Trimmings' }

// ── Fleet & routing ──────────────────────────────────────────────────────────
export const TRUCK_CAP_KG = 2500
export const SPEED_KMPH = 24
export const STOP_MIN = 10
export const ROAD_FACTOR = 1.3 // road km ≈ 1.3 × great-circle km
export const URGENCY_KM_PER_H = 0.4 // greedy score: km + this × hours of pickup window left
