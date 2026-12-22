import { create } from 'zustand'

export interface Feel {
  /**
   * What the floating copy follows. `slot`: it jumps from stop to stop, so the copy is always where
   * the block would land. `notch`: the same, but it leans with the pointer and gives way between
   * stops. `pointer`: it stays under the pointer, and an outline shows where it would land.
   */
  follow: 'slot' | 'notch' | 'pointer'
  /** How fast the copy closes the gap to where it is going, per second. */
  rate: number
  /** With `pointer`: how fast it catches up with the hand. Null is exactly 1:1. */
  chase: number | null
  /** Degrees of tilt per pixel a second of sideways speed. */
  tilt: number
  /** Other blocks keep still until the drop, instead of making room on the way. */
  calm: boolean
  lift: number
  landRate: number
}

export const FEELS = {
  snap: { follow: 'slot', rate: 48, chase: null, tilt: 0, calm: true, lift: 1.015, landRate: 40 },
  notch: { follow: 'notch', rate: 60, chase: null, tilt: 0, calm: true, lift: 1.02, landRate: 34 },
  float: { follow: 'pointer', rate: 26, chase: 30, tilt: 0.0045, calm: true, lift: 1.045, landRate: 20 },
  classic: { follow: 'pointer', rate: 30, chase: null, tilt: 0, calm: false, lift: 1.025, landRate: 26 },
} satisfies Record<string, Feel>

export type FeelId = keyof typeof FEELS

export const useFeel = create<{ id: FeelId; feel: Feel }>(() => ({ id: 'classic', feel: FEELS.classic }))

export function setFeel(id: FeelId): void {
  useFeel.setState({ id, feel: FEELS[id] })
}
