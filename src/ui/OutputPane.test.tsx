// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { OutputPane } from './OutputPane'

const show = (p: Partial<ComponentProps<typeof OutputPane>>) =>
  render(<OutputPane lines={[]} status="idle" outcome={null} onClear={() => {}} {...p} />)

test('shows output as plain text', () => {
  show({ lines: [{ stream: 'stdout', text: '<b>x</b>' }] })
  expect(screen.getByText('<b>x</b>')).toBeTruthy()
})
test('finished', () => {
  show({ outcome: { kind: 'finished', durationMs: 12.3 } })
  expect(screen.getByText('Finished in 12 ms')).toBeTruthy()
})
test('stopped', () => {
  show({ outcome: { kind: 'stopped' } })
  expect(screen.getByText('Stopped')).toBeTruthy()
})
test('timed out', () => {
  show({ outcome: { kind: 'timeout' } })
  expect(screen.getByText('Stopped after 10 seconds')).toBeTruthy()
})
test('error with a line', () => {
  show({ outcome: { kind: 'error', error: { message: 'boom', line: 3 } } })
  expect(screen.getByText('Line 3: boom')).toBeTruthy()
})
test('error without a line', () => {
  show({ outcome: { kind: 'error', error: { message: 'boom' } } })
  expect(screen.getByText('boom')).toBeTruthy()
})
test('loading Python', () => {
  show({ status: 'loading-python' })
  expect(screen.getByText('Loading Python...')).toBeTruthy()
})

test('goes to the line of an error', () => {
  const onGoToLine = vi.fn()
  show({ outcome: { kind: 'error', error: { message: 'boom', line: 3 } }, onGoToLine })
  fireEvent.click(screen.getByRole('button', { name: 'Go to line 3' }))
  expect(onGoToLine).toHaveBeenCalledWith(3)
})
test('does not offer a line when its file is not open', () => {
  show({ outcome: { kind: 'error', error: { message: 'boom', line: 3 } } })
  expect(screen.queryByRole('button', { name: 'Go to line 3' })).toBeNull()
})
