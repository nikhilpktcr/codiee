import { sendMessage } from './sendMessage'

const message = { name: 'Asha', email: 'asha@example.com', message: 'Hello' }
const reply = (status: number, body: unknown) =>
  vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }))

test('sends the message with the key', async () => {
  const post = reply(200, { success: true })
  await sendMessage('key-1', message, post)
  const [url, init] = post.mock.calls[0]
  expect(url).toBe('https://api.web3forms.com/submit')
  expect(JSON.parse(init.body as string)).toEqual({
    access_key: 'key-1',
    subject: 'Question about codiee',
    ...message,
  })
})

test('fails when the service refuses the message', async () => {
  await expect(sendMessage('k', message, reply(429, { success: false }))).rejects.toThrow()
  await expect(sendMessage('k', message, reply(200, { success: false }))).rejects.toThrow()
})

test('fails when the answer is not readable', async () => {
  const post = async () => new Response('<html>', { status: 200 })
  await expect(sendMessage('k', message, post)).rejects.toThrow()
})
