
import { describe, expect, it } from 'vitest'
import { floatTo16BitPcm } from './pcm'

describe('floatTo16BitPcm', () => {
  it('converts silence to zero', () => {
    const input = new Float32Array([0, 0, 0])

    const result = floatTo16BitPcm(input)

    expect(Array.from(result)).toEqual([0, 0, 0])
  })

  it('converts the minimum and maximum values correctly', () => {
    const input = new Float32Array([-1, 1])

    const result = floatTo16BitPcm(input)

    expect(Array.from(result)).toEqual([-32768, 32767])
  })

  it('converts intermediate values correctly', () => {
    const input = new Float32Array([-0.5, 0.5])

    const result = floatTo16BitPcm(input)

    expect(Array.from(result)).toEqual([-16384, 16383])
  })

  it('clamps values outside the valid range', () => {
    const input = new Float32Array([-1.5, 1.5])

    const result = floatTo16BitPcm(input)

    expect(Array.from(result)).toEqual([-32768, 32767])
  })

  it('handles an empty input', () => {
    const input = new Float32Array([])

    const result = floatTo16BitPcm(input)

    expect(result.length).toBe(0)
  })
})

