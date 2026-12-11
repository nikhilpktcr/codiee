import { useEffect, useState } from 'react'

export interface Layout {
  sidebar: number
  output: number
  sidebarHidden: boolean
}

const KEY = 'codiee.layout'
const DEFAULT: Layout = { sidebar: 260, output: 360, sidebarHidden: false }

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback

function tidy(layout: Partial<Layout>): Layout {
  return {
    sidebar: clamp(layout.sidebar, 230, 420, DEFAULT.sidebar),
    output: clamp(layout.output, 240, 720, DEFAULT.output),
    sidebarHidden: layout.sidebarHidden === true,
  }
}

function load(): Layout {
  try {
    return tidy(JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {})
  } catch {
    return DEFAULT
  }
}

/** Panel sizes, kept on this device because screens differ. */
export function useLayout() {
  const [layout, setLayout] = useState(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(layout))
    } catch {
      // Storage may be full or blocked. The layout still works for now.
    }
  }, [layout])

  const change = (part: (old: Layout) => Partial<Layout>) =>
    setLayout((old) => tidy({ ...old, ...part(old) }))

  return { layout, change }
}
