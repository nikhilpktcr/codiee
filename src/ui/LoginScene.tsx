import { useEffect, useState } from 'react'
import { DEMO_ANSWER, DEMO_CODE, DEMO_NUMS } from './loginDemo'

// Typing the code, then one step for each number, then the answer.
const LAST = DEMO_CODE.length + DEMO_NUMS.length + 1

const TOKEN = /\b(for|in)\b|\b(\d+)\b|\b(print)\b/g

function highlight(code: string) {
  const parts = []
  let from = 0
  for (const match of code.matchAll(TOKEN)) {
    const kind = match[1] ? 'keyword' : match[2] ? 'number' : 'name'
    parts.push(
      code.slice(from, match.index),
      <span key={match.index} className={`token-${kind}`}>
        {match[0]}
      </span>,
    )
    from = match.index + match[0].length
  }
  return [...parts, code.slice(from)]
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A laptop that types a short sum, runs it, and starts again. Decoration only. */
export function LoginScene() {
  // Counts typed characters, then steps of the search.
  const [tick, setTick] = useState(() => (prefersStill() ? LAST : 0))
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (prefersStill()) return
    const delay =
      tick === 0 ? 1300 : tick < DEMO_CODE.length ? 55 : tick === DEMO_CODE.length ? 500 : tick < LAST ? 950 : 4500
    const timer = setTimeout(() => setTick(tick === LAST ? 0 : tick + 1), delay)
    return () => clearTimeout(timer)
  }, [tick])

  useEffect(() => {
    if (prefersStill()) return
    const onMove = (e: PointerEvent) =>
      setTilt({ x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 })
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  const step = tick - DEMO_CODE.length - 1
  const running = step >= 0
  const done = tick === LAST
  const at = Math.min(Math.max(step, 0), DEMO_NUMS.length - 1)
  const total = DEMO_NUMS.slice(0, at + 1).reduce((a, b) => a + b, 0)

  return (
    <div className="scene" aria-hidden>
      <span className="chip chip-a">O(n)</span>
      <span className="chip chip-b">{'{ }'}</span>
      <span className="chip chip-c">[i]</span>
      <div
        className="machine"
        style={{ transform: `rotateY(${tilt.x * 14 - 5}deg) rotateX(${3 - tilt.y * 8}deg)` }}
      >
        <div className="machine-lid">
          <div className="machine-screen">
            <pre>
              {highlight(DEMO_CODE.slice(0, tick))}
              {!running && <span className="caret" />}
            </pre>
            <div className={running ? 'run-view shown' : 'run-view'}>
              <div className="cells">
                {DEMO_NUMS.map((n, i) => (
                  <span key={n} className={running && (done || i <= at) ? 'cell added' : 'cell'}>
                    {n}
                  </span>
                ))}
                <span
                  className="marker"
                  style={{ left: `${(at + 0.5) * (100 / DEMO_NUMS.length)}%` }}
                >
                  n
                </span>
              </div>
              <p className={done ? 'verdict done' : 'verdict'}>
                {done ? `Output: ${DEMO_ANSWER}` : `total = ${total}`}
              </p>
            </div>
          </div>
        </div>
        <div className="machine-base" />
      </div>
    </div>
  )
}
