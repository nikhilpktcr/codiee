/** The name with a tiny laptop, which opens once and then types at its prompt. */
export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 30 22" aria-hidden>
        <g className="logo-lid">
          <rect x="5" y="1.2" width="20" height="14.6" rx="3" />
          <path d="M9.6 5.9l2.6 2.6-2.6 2.6" />
          <path className="logo-type" pathLength="1" d="M15 11.1h5.4" />
        </g>
        <path d="M1.5 20h27" />
      </svg>
      codiee
    </span>
  )
}
