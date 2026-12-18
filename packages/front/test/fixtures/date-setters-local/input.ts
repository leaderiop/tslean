// T-P6-53: which `Date` setter receivers spec 007 §4a admits (CCR-EL-313), judged by
// `packages/front/test/date-setters-local.test.ts`. Admitted: an owned, non-escaping local `Date` (declared by fresh
// storage in its own frame, never assigned, aliased, captured or handed out except by `return`), exactly where a local
// builder's write is admitted, the result of a user call with a fresh result included (T-P6-75). Everything else keeps
// `TSL-E313` with its freshness witness.

export function ownedCopy(input: Date, n: number): Date {
  const d = new Date(input)
  d.setUTCDate(d.getUTCDate() + n)
  return d
}

export function ownedTime(t: number): number {
  const d = new Date(t)
  d.setTime(t + 1)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime()
}

export function inLambda(ts: number[]): number[] {
  return ts.map((t) => {
    const d = new Date(t)
    d.setUTCMinutes(0)
    return d.getTime()
  })
}

export function freshOperand(t: number): number {
  return new Date(t).setUTCDate(1)
}

export function onParam(d: Date): number {
  d.setUTCDate(5)
  return d.getTime()
}

export function onField(o: { at: Date }): number {
  o.at.setUTCDate(5)
  return o.at.getTime()
}

export function aliasLocal(t: number): number {
  const d = new Date(t)
  const a = d
  a.setUTCDate(5)
  return d.getUTCDate()
}

export function onCaptured(t: number): number {
  const d = new Date(t)
  const set = (): void => {
    d.setUTCDate(5)
  }
  set()
  return d.getUTCDate()
}

export function outerBuilderInLambda(ts: number[]): number {
  const d = new Date(0)
  ts.forEach((t) => {
    d.setTime(t)
  })
  return d.getTime()
}

// T-P6-75: `make` returns a fresh `Date` it keeps no reference to (spec 007 §1 *Fresh result*), so the caller owns it.
function make(t: number): Date {
  return new Date(t)
}

export function onCallResult(t: number): number {
  const d = make(t)
  d.setUTCDate(5)
  return d.getUTCDate()
}

export function onModuleConstant(): number {
  EPOCH.setUTCDate(5)
  return EPOCH.getTime()
}

const EPOCH = new Date(0)

export function stored(t: number): number {
  const d = new Date(t)
  const held = [d]
  d.setUTCDate(5)
  return held[0]!.getUTCDate()
}

export function resultKept(t: number): number {
  const d = new Date(t)
  const r = d.setUTCDate(5)
  return r
}

export function reassigned(t: number): number {
  let d = new Date(t)
  d.setUTCDate(5)
  d = new Date(0)
  return d.getTime()
}

export function inFinally(t: number): Date {
  const d = new Date(t)
  try {
    return d
  } finally {
    d.setUTCDate(5)
  }
}

export function numberHintAfterSet(t: number): number {
  const d = new Date(t)
  d.setUTCDate(5)
  return +d
}

export function copyOfOwned(t: number): number {
  const a = new Date(t)
  const b = new Date(a)
  a.setUTCDate(5)
  return b.getTime()
}

export function localTimeSetter(t: number): number {
  const d = new Date(t)
  d.setDate(5)
  return d.getTime()
}
