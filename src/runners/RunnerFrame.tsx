import { useEffect, useMemo, useRef } from 'react'
import { loadPyodideAssets } from './pyodideAssets'
import { createRunClient } from './runClient'

/** The sandbox that runs user code. Render `frame` once. */
export function useRunner() {
  const ref = useRef<HTMLIFrameElement>(null)

  const client = useMemo(
    () =>
      createRunClient({
        // A sandboxed frame has no origin to name, so '*' is required. Never send secrets here.
        post: (msg) => ref.current?.contentWindow?.postMessage(msg, '*'),
        loadPyodideAssets,
      }),
    [],
  )

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source && e.source === ref.current?.contentWindow) client.receive(e.data)
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      client.stop()
    }
  }, [client])

  // Never add allow-same-origin: it would let user code reach the signed-in session.
  const frame = <iframe ref={ref} src="/runner.html" sandbox="allow-scripts" title="Code runner" hidden />
  return { client, frame }
}
