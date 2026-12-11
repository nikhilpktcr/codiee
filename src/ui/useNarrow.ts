import { useEffect, useState } from 'react'

const QUERY = '(max-width: 900px)'
const matches = () => window.matchMedia?.(QUERY).matches ?? false

/** Whether the screen is too narrow to show files, code and output side by side. */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(matches)
  useEffect(() => {
    const media = window.matchMedia?.(QUERY)
    const update = () => setNarrow(matches())
    media?.addEventListener('change', update)
    return () => media?.removeEventListener('change', update)
  }, [])
  return narrow
}

/** Keeps --app-height equal to the visible height, which shrinks under a phone's keyboard. */
export function useAppHeight() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () =>
      document.documentElement.style.setProperty('--app-height', `${viewport.height}px`)
    update()
    viewport.addEventListener('resize', update)
    return () => viewport.removeEventListener('resize', update)
  }, [])
}
