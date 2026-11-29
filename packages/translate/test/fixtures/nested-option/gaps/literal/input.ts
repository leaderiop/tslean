// T-BLT-34 (C03.43): an optional chain whose receiver is the literal `undefined` / `null` gets a typed `none`.

export function optLit(): number | undefined {
  return (undefined as { n: number } | undefined)?.n
}
export function litNone(): number | undefined {
  const o = undefined as { n: number } | undefined
  return o?.n
}
export function litNull(): number | undefined {
  return (null as { n: number } | null)?.n ?? undefined
}
export function litNum(): number | undefined {
  return (undefined as number[] | undefined)?.length
}
// a literal receiver in a call position
export function litCall(): number | undefined {
  return (undefined as { f(): number } | undefined)?.f()
}
// control, elaborates on `main` (the receiver is a typed parameter)
export function optProp(o: { n: number } | undefined): number | undefined {
  return o?.n
}
