import type { ReactNode } from 'react'

const icon = (children: ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
)

export const FileIcon = () =>
  icon(<path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM12 11v6M9 14h6" />)
export const FolderIcon = () =>
  icon(
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6" />,
  )
export const PanelIcon = () =>
  icon(
    <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16" />,
  )
export const PlayIcon = () => icon(<path d="M8 5l11 7-11 7z" fill="currentColor" />)
export const StopIcon = () =>
  icon(<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />)
export const ChevronIcon = () => icon(<path d="M9 6l6 6-6 6" />)

export const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden>
    <path
      fill="#EA4335"
      d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M47 24.6c0-1.6-.2-3.1-.4-4.600H24v9h12.9c-.6 3-2.300 5.5-4.800 7.200l7.700 6C44.4 38 47 31.8 47 24.6z"
    />
    <path
      fill="#FBBC05"
      d="M10.5 28.6a14.5 14.5 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.5 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"
    />
  </svg>
)
