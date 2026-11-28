import {
  FEEDSTOCK,
  CN_TARGET,
  KG_CBG_PER_M3_BIOGAS,
  CBG_PRICE_INR_PER_KG,
  LANDFILL_CO2E_KG_PER_KG,
  NOT_LANDFILL_BOUND,
} from '../config/constants'

export const CATEGORIES = Object.keys(FEEDSTOCK)

export const GRADES = {
  A: { label: 'High-Yield', color: '#16a34a', dest: 'CBG plant (priority)' },
  B: { label: 'Blend-Grade', color: '#f59e0b', dest: 'CBG plant (blended)' },
  C: { label: 'Compost-Only', color: '#9a3412', dest: 'Compost hub' },
}

export const CONTAMINATION = {
  clean: 'Clean',
  minor: 'Minor plastic',
  heavy: 'Heavy plastic / glass / inerts',
}

/**
 * Energy-value triage. Contamination comes from a preset, Gemini Vision, or the form.
 * Grade C is only for heavy contamination (compost hub); minor contamination knocks A down to B.
 */
export function triage({ category, hours, contamination = 'clean', confidence }) {
  const f = FEEDSTOCK[category]
  let grade
  let reason
  if (contamination === 'heavy') {
    grade = 'C'
    reason = 'Plastic / glass / inerts detected — would foul the digester. Blocked from CBG; compost hub only.'
  } else if (f.baseGrade === 'A' && contamination === 'minor') {
    grade = 'B'
    reason = 'High-yield feedstock with minor plastic — needs depackaging, routed as blend-grade.'
  } else if (f.baseGrade === 'A') {
    grade = 'A'
    reason = `Clean, high-yield feedstock (~${f.biogasM3PerT} m³ biogas per tonne).`
  } else {
    grade = 'B'
    reason =
      category === 'Dairy Manure'
        ? `Low yield but nitrogen-rich (C:N ${f.cn}) — balances carbon-heavy digesters.`
        : category === 'Garden Trimmings'
          ? `Low yield but carbon-rich (C:N ${f.cn}) — co-substrate for nitrogen-heavy digesters. Branch-heavy woody loads are better composted.`
          : `Lower yield (~${f.biogasM3PerT} m³/t) — best blended (C:N ${f.cn}).`
  }
  return {
    grade,
    contamination,
    confidence: confidence ?? { A: 92, B: 88, C: 95 }[grade],
    remainingMin: Math.round(Math.max(f.pickupWindowH - hours, 0.5) * 60),
    reason,
  }
}

// ── Energy & emissions per batch ─────────────────────────────────────────────
export const biogasM3 = (b) => (b.weightKg / 1000) * FEEDSTOCK[b.category].biogasM3PerT
export const cbgKg = (b) => (b.grade === 'C' ? 0 : biogasM3(b) * KG_CBG_PER_M3_BIOGAS)
export const gasValueINR = (b) => cbgKg(b) * CBG_PRICE_INR_PER_KG
export const landfillCO2e = (b) => (NOT_LANDFILL_BOUND.includes(b.category) ? 0 : b.weightKg * LANDFILL_CO2E_KG_PER_KG)

export function cnStatus(cn) {
  if (cn < CN_TARGET[0]) return { label: 'Nitrogen-rich — ammonia risk', tone: '#f59e0b' }
  if (cn > CN_TARGET[1]) return { label: 'Carbon-rich — N-limited, slow', tone: '#f59e0b' }
  return { label: 'Stable', tone: '#22c55e' }
}

export function fmtCountdown(ms, withSeconds = true) {
  if (ms <= 0) return 'Expired'
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h === 0 && withSeconds) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`
}

const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(file)
  })

// Live Gemini Vision: contamination detection + category. Throws on failure so the caller can fall back.
export async function geminiInspect(apiKey, file) {
  const prompt =
    'You inspect photos of organic waste bound for an anaerobic digester at a compressed-biogas (CBG) plant. ' +
    `1) Pick the waste category from: ${CATEGORIES.join(', ')}. ` +
    '2) Detect contamination that would damage a digester: "clean" = no visible non-organic material; ' +
    '"minor" = a few plastic bags or wrappers that can be screened out; ' +
    '"heavy" = substantial plastic, glass, metal, stones, sand or other inerts. ' +
    'Reply with JSON only: {"category":"...","contamination":"clean"|"minor"|"heavy","contaminants":["..."],"confidence":0-100,"notes":"<=15 words"}'
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: file.type || 'image/jpeg', data: await fileToBase64(file) } }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  })
  if (!res.ok) throw new Error(`Gemini ${res.status}`)
  const json = await res.json()
  const out = JSON.parse(json.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}')
  if (!Object.keys(CONTAMINATION).includes(out.contamination)) throw new Error('Unexpected Gemini response')
  return {
    category: CATEGORIES.includes(out.category) ? out.category : null,
    contamination: out.contamination,
    contaminants: Array.isArray(out.contaminants) ? out.contaminants.map(String).slice(0, 4) : [],
    confidence: Math.round(Number(out.confidence) || 85),
    notes: String(out.notes ?? ''),
  }
}
