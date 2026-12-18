// T-P6-53: the alias grid (D-17). Each function writes a `Date` that a second name, a closure, the caller or a stored
// element also holds; Node answers with the shared object's write, which a copy model would miss. Every one is refused
// (`TSL-E313`), judged by `packages/translate/test/date-setters-local.test.ts`.

/** D-17's row, over the UTC setter: `const a = d; a.setDate(5); d.getDate()`. */
export function aliasLocal(t: number): number {
  const d = new Date(t)
  const a = d
  a.setUTCDate(5)
  return d.getUTCDate()
}

/** The write through the original name, read through the alias. */
export function aliasLocalTwice(t: number): number {
  const d = new Date(t)
  const a = d
  d.setUTCDate(5)
  return a.getUTCDate()
}

/** A parameter: the caller holds it (R-UniqueParam has no `Date` write-back). */
export function onParam(d: Date): number {
  d.setUTCDate(5)
  return d.getTime()
}

/** A field of a parameter. */
export function onField(o: { at: Date }): number {
  o.at.setUTCDate(5)
  return o.at.getTime()
}

/** A captured local: the closure writes the enclosing frame's `Date`. */
export function onCaptured(t: number): number {
  const d = new Date(t)
  const set = (): void => {
    d.setUTCDate(5)
  }
  set()
  return d.getUTCDate()
}

function pass(d: Date): Date {
  return d
}

/** The result of a user call that returns its argument: not a fresh result (T-P6-75, spec 007 §1), the caller's
 * `shared` is the object the setter writes. */
export function onCallResult(t: number): number {
  const shared = new Date(t)
  const d = pass(shared)
  d.setUTCDate(5)
  return shared.getUTCDate()
}

/** Stored in an array, then written through the local. */
export function stored(t: number): number {
  const d = new Date(t)
  const held = [d]
  d.setUTCDate(5)
  return held[0]!.getUTCDate()
}

/** A write in a `finally` after `return d` handed the value out. */
export function setAfterReturnInFinally(t: number): Date {
  const d = new Date(t)
  try {
    return d
  } finally {
    d.setUTCDate(5)
  }
}

/** A setter whose result is kept: not the statement form the rebinding takes. */
export function resultKept(t: number): number {
  const d = new Date(t)
  const r = d.setUTCDate(5)
  return r + d.getUTCDate()
}
