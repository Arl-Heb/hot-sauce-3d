import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quality } from '../src/ui/quality.ts'

const run = (q: Quality, fps: number, seconds: number, resting = true) => {
  const changes: number[] = []
  for (let i = 0; i < fps * seconds; i++) { const n = q.frame(1 / fps, resting); if (n !== undefined) changes.push(n) }
  return changes
}

test('leaves a fast device alone', () => {
  assert.deepEqual(run(new Quality([1, 0.8, 0.6]), 60, 30), [])
})
test('drops one step at a time on a slow device, then stops', () => {
  const q = new Quality([1, 0.8, 0.6])
  assert.deepEqual(run(q, 28, 30), [0.8, 0.6])
  assert.equal(q.drowning, false)
})
test('skips a step when it is really struggling', () => {
  assert.deepEqual(run(new Quality([1, 0.8, 0.7, 0.6]), 18, 30), [0.7, 0.6])
})
test('notices when even the lowest setting is too much', () => {
  const q = new Quality([1, 0.8])
  run(q, 8, 40)
  assert.equal(q.drowning, true)
})
test('waits for a pause in scrolling unless it is really struggling', () => {
  assert.deepEqual(run(new Quality([1, 0.8]), 40, 10, false), [])
  assert.deepEqual(run(new Quality([1, 0.8]), 40, 10, true), [0.8])
})
test('climbs back when things improve, but gives up after two goes', () => {
  const q = new Quality([1, 0.8]), changes: number[] = []
  for (let i = 0; i < 5; i++) changes.push(...run(q, 25, 6), ...run(q, 60, 14))
  assert.deepEqual(changes, [0.8, 1, 0.8, 1, 0.8])
})
test('ignores the gap after switching tabs', () => {
  const q = new Quality([1, 0.8])
  for (let i = 0; i < 200; i++) assert.equal(q.frame(5, true), undefined)
})
