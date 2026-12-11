/** A bar between two panels. Reports movement to the right as positive. */
export function Splitter(p: { label: string; value: number; onMove(pixels: number): void }) {
  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={p.label}
      aria-valuenow={Math.round(p.value)}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId) && e.movementX) p.onMove(e.movementX)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') p.onMove(-20)
        if (e.key === 'ArrowRight') p.onMove(20)
      }}
    />
  )
}
