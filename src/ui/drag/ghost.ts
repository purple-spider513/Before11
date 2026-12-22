import { Spring } from './spring.ts'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** How fast the copy changes shape in the air, and how fast it settles, per second. */
const SHAPE_RATE = 30
const LAND_RATE = 26

/**
 * The floating copy of whatever is being dragged. It is moved straight from the frame loop, outside
 * React. While held, the pointer moves it 1:1 and only its size and grip point ease, so it can turn
 * from a list row into a calendar block without lagging behind the hand.
 */
class Ghost {
  private el: HTMLElement | null = null
  private x = new Spring()
  private y = new Spring()
  private w = new Spring()
  private h = new Spring()
  private pointerX = 0
  private pointerY = 0
  private landing: { target: () => Box | null; done: () => void } | null = null
  private raf = 0
  private last = 0

  bind(el: HTMLElement | null): void {
    this.el = el
    if (el) el.hidden = true
  }

  /** Lifts a copy off the screen at `box`, held at the pointer. */
  lift(box: Box, pointerX: number, pointerY: number): void {
    this.finishLanding()
    this.pointerX = pointerX
    this.pointerY = pointerY
    this.x.jump(box.left - pointerX)
    this.y.jump(box.top - pointerY)
    this.w.jump(box.width)
    this.h.jump(box.height)
    if (this.el) this.el.hidden = false
    this.paint()
  }

  hold(pointerX: number, pointerY: number): void {
    this.pointerX = pointerX
    this.pointerY = pointerY
  }

  /** Eases to a new size, keeping the pointer at `gripX`, `gripY` inside the copy. */
  shape(width: number, height: number, gripX: number, gripY: number): void {
    this.w.target = width
    this.h.target = height
    this.x.target = -gripX
    this.y.target = -gripY
  }

  /** Puts the copy exactly at `box`. Used for resizing, where an edge follows the pointer. */
  place(box: Box): void {
    this.x.jump(box.left - this.pointerX)
    this.y.jump(box.top - this.pointerY)
    this.w.jump(box.width)
    this.h.jump(box.height)
  }

  /** One frame while held. */
  frame(seconds: number): void {
    for (const spring of [this.x, this.y, this.w, this.h]) spring.step(seconds, SHAPE_RATE)
    this.paint()
  }

  /** Lets go. The copy glides to wherever `target` is, even if that scrolls, and then `done` runs. */
  land(target: () => Box | null, done: () => void): void {
    this.x.jump(this.x.value + this.pointerX)
    this.y.jump(this.y.value + this.pointerY)
    this.pointerX = 0
    this.pointerY = 0
    this.landing = { target, done }
    this.last = performance.now()
    if (this.el) this.el.dataset.landing = ''
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) this.finishLanding()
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
    if (!box) {
      this.finishLanding()
      return
    }
    this.x.target = box.left
    this.y.target = box.top
    this.w.target = box.width
    this.h.target = box.height
    const seconds = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const springs = [this.x, this.y, this.w, this.h]
    for (const spring of springs) spring.step(seconds, LAND_RATE)
    if (springs.every((spring) => spring.resting)) {
      this.finishLanding()
      return
    }
    this.paint()
    this.raf = window.requestAnimationFrame(this.landFrame)
  }

  private paint(): void {
    if (!this.el) return
    this.el.style.transform = `translate3d(${this.x.value + this.pointerX}px, ${this.y.value + this.pointerY}px, 0)`
    this.el.style.width = `${Math.max(0, this.w.value)}px`
    this.el.style.height = `${Math.max(0, this.h.value)}px`
  }
}

export const ghost = new Ghost()
