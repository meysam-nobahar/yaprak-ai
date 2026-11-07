import { prefersReducedMotion } from '@/lib/motion'

export interface SpringOptions {
  /** How quickly it reaches the target, in seconds (not a duration: the settle time follows from it). */
  response?: number
  /** 1 settles without overshoot; below 1 it overshoots a little. Use below 1 only after a gesture that carried momentum. */
  damping?: number
}

export interface Spring {
  readonly value: number
  readonly velocity: number
  /** Jump there at once (while a finger holds it). */
  set: (value: number) => void
  /** Move there from wherever it is now, keeping its speed, so it can be caught and redirected at any moment. */
  to: (target: number, options?: SpringOptions & { velocity?: number; onRest?: () => void }) => void
  stop: () => void
}

/**
 * A value that behaves like a real thing on a spring. Every move starts from the current value and speed, so nothing is
 * ever locked out while it animates. With reduced motion it simply lands on the target.
 */
export function createSpring(initial: number, onUpdate: (value: number) => void, defaults: SpringOptions = {}): Spring {
  let value = initial
  let velocity = 0
  let frame = 0

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  return {
    get value() { return value },
    get velocity() { return velocity },
    stop,
    set(next) {
      stop()
      value = next
      velocity = 0
      onUpdate(value)
    },
    to(target, options = {}) {
      stop()
      if (options.velocity !== undefined) velocity = options.velocity
      if (prefersReducedMotion()) {
        value = target
        velocity = 0
        onUpdate(value)
        options.onRest?.()
        return
      }
      const response = options.response ?? defaults.response ?? 0.4
      const damping = options.damping ?? defaults.damping ?? 1
      const omega = (2 * Math.PI) / response
      const stiffness = omega * omega
      const friction = 2 * damping * omega
      let last = performance.now()

      const tick = (now: number) => {
        // short fixed steps keep a stiff spring stable; a long gap (a busy frame) never makes it jump
        let left = Math.min((now - last) / 1000, 1 / 20)
        last = now
        while (left > 0) {
          const dt = Math.min(left, 1 / 240)
          velocity += (-stiffness * (value - target) - friction * velocity) * dt
          value += velocity * dt
          left -= dt
        }
        if (Math.abs(value - target) < 0.05 && Math.abs(velocity) < 1) {
          value = target
          velocity = 0
          frame = 0
          onUpdate(value)
          options.onRest?.()
          return
        }
        onUpdate(value)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    },
  }
}

/** Where a flick would come to rest, the way scrolling slows down. */
export function projectMomentum(velocity: number, decelerationRate = 0.998) {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** Past an edge a thing follows less and less, instead of stopping dead. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/** Remembers the last moments of a drag, to hand its speed to the spring on release. */
export function createVelocityTracker() {
  let samples: { t: number; v: number }[] = []
  return {
    add(v: number) {
      const t = performance.now()
      samples.push({ t, v })
      samples = samples.filter((s) => t - s.t < 100)
    },
    /** Units per second. */
    get() {
      if (samples.length < 2) return 0
      const a = samples[0]
      const b = samples[samples.length - 1]
      const dt = (b.t - a.t) / 1000
      return dt > 0 ? (b.v - a.v) / dt : 0
    },
    reset() { samples = [] },
  }
}
