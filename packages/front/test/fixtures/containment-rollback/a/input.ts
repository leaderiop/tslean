// T-P0-52 review: a declaration that registers a type, an assumption and a
// lambda before its lowering throws leaves nothing behind (b/ is a/ without it).
export interface Box {
  readonly v: number
}

export const before = (n: number): number => n + 1

export const boom = (n: number): { readonly left: number; readonly right: string } => {
  const f = (x: number): Box => ({ v: x } as Box)
  const pair = { left: f(n).v, right: "r" }
  return pair // containment-rollback-probe
}

export const after = (x: number): Box => ({ v: x * 2 } as Box)
