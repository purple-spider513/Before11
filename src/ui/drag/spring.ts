/** A critically damped spring: it always heads for the target from wherever it is, and never overshoots. */
export class Spring {
  value: number
  target: number
  velocity = 0

  constructor(value = 0) {
    this.value = value
    this.target = value
  }

  jump(value: number): void {
    this.value = value
    this.target = value
    this.velocity = 0
  }

  /** `rate` is how quickly it closes the gap, per second. Exact for any frame length. */
  step(seconds: number, rate: number): void {
    const gap = this.value - this.target
    const push = (this.velocity + rate * gap) * seconds
    const decay = Math.exp(-rate * seconds)
    this.value = this.target + (gap + push) * decay
    this.velocity = (this.velocity - rate * push) * decay
  }

  get resting(): boolean {
    return Math.abs(this.value - this.target) < 0.4 && Math.abs(this.velocity) < 12
  }

  settle(): void {
    this.jump(this.target)
  }
}
