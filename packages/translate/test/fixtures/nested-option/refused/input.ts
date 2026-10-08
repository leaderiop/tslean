// T-BLT-15: `pop` and `shift` mutate the receiver, which the front refuses (TSL-E313) whatever the element type.

export interface Rec {
  readonly a: number
}

export function popped(xs: (string | undefined)[]): string | undefined {
  const c = [...xs]
  return c.pop()
}

export function shifted(xs: (string | undefined)[]): boolean {
  const c = [...xs]
  return c.shift() === undefined
}
