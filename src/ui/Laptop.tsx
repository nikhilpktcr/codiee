/** A tiny laptop that opens once, then keeps typing. */
export function Laptop() {
  return (
    <svg className="laptop" viewBox="0 0 40 30" aria-hidden>
      <g className="lid">
        <rect className="case" x="6" y="1" width="28" height="21" rx="4" />
        <rect className="glass" x="8.5" y="3.5" width="23" height="16" rx="2" />
        <rect className="code one" x="11" y="6" width="10" height="2.2" rx="1.1" />
        <rect className="code two" x="13" y="10.2" width="14" height="2.2" rx="1.1" />
        <rect className="code three" x="11" y="14.4" width="7" height="2.2" rx="1.1" />
      </g>
      <path className="case" d="M3 23h34a1.5 1.5 0 0 1 1.4 2l-.8 2a3 3 0 0 1-2.8 2H5.2a3 3 0 0 1-2.8-2l-.8-2A1.5 1.5 0 0 1 3 23z" />
      <rect className="notch" x="16" y="23" width="8" height="1.8" rx="0.9" />
    </svg>
  )
}
