// T-FLOW-15 (C01.11): calls of narrowed OPTIONAL function values. TSIR records the declared type (`Option<fn>`) of each
// callee; the flow walk types the call's parameters from the `fn` arm. Each function below threw
// `ts-lean internal error: call of local l:g, which is not a function value` (or `call of unknown function`) on main.
// Each callee is a function value whose body is not in the program, so it is handed a fresh record (`{ n: r.n }`):
// handing it the parameter `r` is refused by R-External (T-P3-10, TSL-E309; the T-FLOW-15 sweep states that refusal).
export interface Rec {
  readonly n: number
}

export const viaIndexNumber = (gs: ReadonlyArray<(a: number, b: number) => number>, n: number): number => {
  const g = gs[0]
  return g === undefined ? -1 : g(n, 1)
}

export const viaIndexRecord = (gs: ReadonlyArray<(r: Rec, b: number) => number>, r: Rec): number => {
  const g = gs[0]
  if (g === undefined) return -1
  return g({ n: r.n }, 1)
}

export const viaParameter = (g: ((r: Rec) => number) | undefined, r: Rec): number => (g === undefined ? -1 : g({ n: r.n }))

export const viaNullable = (g: ((r: Rec) => number) | null, r: Rec): number => (g === null ? -1 : g({ n: r.n }))

export const viaPropertyLocal = (o: { readonly g?: (r: Rec) => number }, r: Rec): number => {
  const g = o.g
  return g === undefined ? -1 : g({ n: r.n })
}

export const viaMapGet = (m: ReadonlyMap<string, (r: Rec) => number>, r: Rec): number => {
  const g = m.get("k")
  return g === undefined ? -1 : g({ n: r.n })
}

export const viaForOf = (gs: ReadonlyArray<((r: Rec) => number) | undefined>, r: Rec): number => {
  let sum = 0
  for (const g of gs) {
    if (g !== undefined) sum = sum + g({ n: r.n })
  }
  return sum
}

export type Callback = (r: Rec) => number
export type MaybeCallback = Callback | undefined

export const viaAlias = (g: MaybeCallback, r: Rec): number => (g === undefined ? -1 : g({ n: r.n }))

const ENABLED: boolean = true
const CONSTANT: ((r: Rec) => number) | undefined = ENABLED ? (r: Rec) => r.n : undefined

export const viaModuleConstant = (r: Rec): number => (CONSTANT === undefined ? -1 : CONSTANT({ n: r.n }))
