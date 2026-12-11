export interface Message {
  name: string
  email: string
  message: string
}

type Post = (url: string, init: RequestInit) => Promise<Response>

/** Emails a message to the person who runs codiee. Rejects if it was not accepted. */
export async function sendMessage(key: string, message: Message, post: Post = fetch) {
  const response = await post('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: key, subject: 'Question about codiee', ...message }),
    signal: AbortSignal.timeout(20_000),
  })
  const result = (await response.json()) as { success?: boolean }
  if (!response.ok || !result.success) throw new Error('The message was not accepted')
}
