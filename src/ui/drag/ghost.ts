import { useFeel } from './feel.ts'
import { Spring } from './spring.ts'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** The drop takes at least this long, so the lift and shadow are gone before the real block shows. */
const LAND_MS = 150
const MAX_TILT = 5

/**
 * The floating copy of whatever is being dragged. It is moved straight from the frame loop, outside
 * React. It is either held by the pointer, or aimed at a place on the calendar.
 */
class Ghost {
  private el: HTMLElement | null = null
  /** Top left corner, measured from the point it is held at. */
  private x = new Spring()
  private y = new Spring()
  private w = new Spring()
  private h = new Spring()
  /** The point it is held at. While it is aimed instead, this is the corner of the screen. */
  private holdX = new Spring()
  private holdY = new Spring()
  private aiming = false
  private landing: { target: () => Box | null; done: () => void; since: number } | null = null
  private raf = 0
  private last = 0

  bind(el: HTMLElement | null): void {
    this.el = el
    if (el) el.hidden = true
  }

  /** Lifts a copy off the screen at `box`, held at the pointer. */
  lift(box: Box, pointerX: number, pointerY: number): void {
    this.finishLanding()
    this.aiming = false
    this.holdX.jump(pointerX)
    this.holdY.jump(pointerY)
    this.x.jump(box.left - pointerX)
    this.y.jump(box.top - pointerY)
    this.w.jump(box.width)
    this.h.jump(box.height)
    if (this.el) {
      this.el.hidden = false
      this.el.style.setProperty('--lift', String(useFeel.getState().feel.lift))
    }
    this.paint()
  }

  /** Held at the pointer, which may be a moment ahead of the copy. */
  hold(pointerX: number, pointerY: number): void {
    if (this.aiming) {
      this.rebase(pointerX, pointerY)
      this.aiming = false
    }
    if (useFeel.getState().feel.chase === null || still()) {
      this.holdX.jump(pointerX)
      this.holdY.jump(pointerY)
    } else {
      this.holdX.target = pointerX
      this.holdY.target = pointerY
    }
  }

  /** Eases to a new size, keeping the pointer at `gripX`, `gripY` inside the copy. */
  shape(width: number, height: number, gripX: number, gripY: number): void {
    this.w.target = width
    this.h.target = height
    this.x.target = -gripX
    this.y.target = -gripY
  }

  /** Heads for `box`, wherever the pointer is. */
  aim(box: Box): void {
    if (!this.aiming) {
      this.rebase(0, 0)
      this.aiming = true
    }
    this.x.target = box.left
    this.y.target = box.top
    this.w.target = box.width
    this.h.target = box.height
  }

  /** The calendar scrolled under an aimed copy, which goes along with it. */
  scrolled(distance: number): void {
    if (this.aiming) this.y.value -= distance
  }

  /** Puts the copy exactly at `box`. Used for resizing, where an edge follows the pointer. */
  place(box: Box): void {
    this.rebase(0, 0)
    this.aiming = true
    this.x.jump(box.left)
    this.y.jump(box.top)
    this.w.jump(box.width)
    this.h.jump(box.height)
  }

  /** One frame while held. */
  frame(seconds: number): void {
    const { rate, chase } = useFeel.getState().feel
    this.step(seconds, rate)
    if (!this.aiming && chase !== null) {
      this.holdX.step(seconds, chase)
      this.holdY.step(seconds, chase)
    }
    this.paint()
  }

  /** Lets go. The copy glides to wherever `target` is, even if that scrolls, and then `done` runs. */
  land(target: () => Box | null, ring: boolean, done: () => void): void {
    this.rebase(0, 0)
    this.aiming = true
    this.last = performance.now()
    this.landing = { target, done, since: this.last }
    if (this.el) this.el.dataset.landing = ring ? 'ring' : ''
    if (still()) this.finishLanding()
    else this.raf = window.requestAnimationFrame(this.landFrame)
  }

  finishLanding(): void {
    window.cancelAnimationFrame(this.raf)
    const landing = this.landing
    this.landing = null
    if (this.el) {
      this.el.hidden = true
      delete this.el.dataset.landing
    }
    landing?.done()
  }

  private landFrame = (now: number): void => {
    const box = this.landing?.target()
    if (!this.landing || !box) {
      this.finishLanding()
      return
    }
    this.aim(box)
    const seconds = Math.min(0.05, Math.max(0, now - this.last) / 1000)
    this.last = now
    this.step(seconds, useFeel.getState().feel.landRate)
    if (now - this.landing.since >= LAND_MS && [this.x, this.y, this.w, this.h].every((spring) => spring.resting)) {
      this.finishLanding()
      return
    }
    this.paint()
    this.raf = window.requestAnimationFrame(this.landFrame)
  }

  private step(seconds: number, rate: number): void {
    for (const spring of [this.x, this.y, this.w, this.h]) {
      if (still()) spring.settle()
      else spring.step(seconds, rate)
    }
  }

  /** Measures from another point without moving the copy on screen. */
  private rebase(x: number, y: number): void {
    this.x.value += this.holdX.value - x
    this.y.value += this.holdY.value - y
    this.holdX.jump(x)
    this.holdY.jump(y)
  }

  private paint(): void {
    if (!this.el) return
    const { tilt } = useFeel.getState().feel
    const turn = tilt && !this.aiming && !still() ? Math.max(-MAX_TILT, Math.min(MAX_TILT, this.holdX.velocity * tilt)) : 0
    this.el.style.transformOrigin = `${-this.x.value}px ${-this.y.value}px`
    this.el.style.transform = `translate3d(${this.x.value + this.holdX.value}px, ${this.y.value + this.holdY.value}px, 0)${turn ? ` rotate(${turn.toFixed(2)}deg)` : ''}`
    this.el.style.width = `${Math.max(0, this.w.value)}px`
    this.el.style.height = `${Math.max(0, this.h.value)}px`
  }
}

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

/** Reduced motion: the copy goes straight to its place. */
function still(): boolean {
  return reduced.matches
}

export const ghost = new Ghost()
