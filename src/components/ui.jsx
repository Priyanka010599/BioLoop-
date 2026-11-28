import { useEffect, useRef, useState } from 'react'
import { GRADES } from '../lib/grading'

export function GradeChip({ grade, full = false, className = '' }) {
  const g = GRADES[grade]
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${className}`}
      style={{ background: g.color }}
    >
      Grade {grade}
      {full && <span className="font-medium opacity-90">· {g.label}</span>}
    </span>
  )
}

// Smoothly animates a displayed number toward `target`
export function useCountUp(target, ms = 700) {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    let raf
    const step = (t) => {
      const p = Math.min(1, (t - start) / ms)
      const v = a + (target - a) * (1 - Math.pow(1 - p, 3))
      from.current = v
      setValue(v)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN')
export const num = (n) => Math.round(n).toLocaleString('en-IN')
