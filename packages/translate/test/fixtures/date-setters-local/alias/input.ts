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

function make(t: number): Date {
  return new Date(t)
}

/** The result of a user call: its provenance is unknown to the caller (the callee may keep it). */
export function onCallResult(t: number): number {
  const d = make(t)
  d.setUTCDate(5)
  return d.getUTCDate()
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
