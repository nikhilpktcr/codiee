import { useEffect, useState } from 'react'

const CODE = `def two_sum(nums, target):
    i, j = 0, len(nums) - 1
    while i < j:
        total = nums[i] + nums[j]
        if total == target:
            return i, j
        if total < target: i += 1
        else: j -= 1`
const NUMS = [1, 2, 4, 7, 11, 15]
const TARGET = 9
/** Where the pointers are at each step of the search above. */
const STEPS = [
  [0, 5],
  [0, 4],
  [0, 3],
  [1, 3],
]
const LAST = CODE.length + STEPS.length

const TOKEN = /\b(def|while|if|else|return)\b|\b(\d+)\b|\b(two_sum|len)\b/g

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

/** A laptop that types a search, runs it, and starts again. Decoration only. */
export function LoginScene() {
  // Counts typed characters, then steps of the search.
  const [tick, setTick] = useState(() => (prefersStill() ? LAST : 0))
  const [tilt, setTilt] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (prefersStill()) return
    const delay =
      tick === 0 ? 1300 : tick < CODE.length ? 26 : tick === CODE.length ? 500 : tick < LAST ? 950 : 4500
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

  const step = tick - CODE.length - 1
  const [i, j] = STEPS[Math.max(step, 0)]
  const running = step >= 0
  const found = tick === LAST
  const sum = NUMS[i] + NUMS[j]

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
              {highlight(CODE.slice(0, tick))}
              {!running && <span className="caret" />}
            </pre>
            <div className={running ? 'run-view shown' : 'run-view'}>
              <div className="cells">
                {NUMS.map((n, at) => {
                  const pointer = at === i ? 'i' : at === j ? 'j' : ''
                  return (
                    <span key={n} className={`cell ${pointer} ${found && pointer ? 'match' : ''}`}>
                      {n}
                    </span>
                  )
                })}
                <span className="marker i" style={{ left: `${(i + 0.5) * (100 / NUMS.length)}%` }}>
                  i
                </span>
                <span className="marker j" style={{ left: `${(j + 0.5) * (100 / NUMS.length)}%` }}>
                  j
                </span>
              </div>
              <p className={found ? 'verdict found' : 'verdict'}>
                {NUMS[i]} + {NUMS[j]} = {sum}
                <small>{found ? 'Found it' : sum > TARGET ? 'Too big' : 'Too small'}</small>
              </p>
            </div>
          </div>
        </div>
        <div className="machine-base" />
      </div>
    </div>
  )
}
