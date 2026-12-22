import type { Transition } from 'motion/react'

/**
 * The app has three speeds. `quick` is for small things that answer a press, `glide` for panels and
 * rows that make room, and `page` for moving through time. All start fast and end gently, and none bounce.
 */
export const EASE = [0.22, 1, 0.36, 1] as const
export const quick: Transition = { duration: 0.18, ease: EASE }
export const glide: Transition = { duration: 0.32, ease: EASE }
export const page: Transition = { duration: 0.42, ease: EASE }
/** For the side panel, which moves the whole calendar with it: eases in as well as out. */
export const slide: Transition = { duration: 0.34, ease: [0.45, 0, 0.15, 1] }
export const leave: Transition = { duration: 0.13, ease: 'easeIn' }
