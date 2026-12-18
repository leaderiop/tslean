// T-P6-56: what stays `TSL-E123` after the option of both nils is lowered.

// An optional field that also admits `null`: the field's own absence and the option's nils are three states of a key.
export interface Opt {
  readonly x?: number | null
}
export function readOpt(o: Opt): number {
  return o.x ?? 0
}

// A nil beneath the option's nils (an instantiated type parameter): the carrier has no third nil.
export function idU<T>(x: T | undefined): T | undefined {
  return x
}
export function nested(): number | null | undefined {
  return idU<number | null>(null)
}

// An optional call of a callee that may be either nil: no call emission (TSL-E214).
export function callIt(f?: (() => number) | null): number | undefined {
  return f?.()
}
