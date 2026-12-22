import { describe, expect, it } from 'vitest'
import { Spring } from './spring.ts'

function run(fps: number, seconds: number): Spring {
  const spring = new Spring(0)
  spring.target = 100
  for (let i = 0; i < fps * seconds; i++) spring.step(1 / fps, 24)
  return spring
}

describe('Spring', () => {
  it('reaches the target without passing it', () => {
    const spring = new Spring(0)
    spring.target = 100
    let max = 0
    for (let i = 0; i < 60; i++) {
      spring.step(1 / 60, 24)
      max = Math.max(max, spring.value)
    }
    expect(max).toBeLessThanOrEqual(100)
    expect(spring.resting).toBe(true)
  })

  it('moves the same distance at any frame rate, so a slow laptop sees the same motion', () => {
    expect(run(20, 0.1).value).toBeCloseTo(run(120, 0.1).value, 5)
  })
})
