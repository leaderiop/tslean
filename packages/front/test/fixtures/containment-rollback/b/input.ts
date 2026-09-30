// T-P0-52 review: a declaration that registers a type, an assumption and a
// lambda before its lowering throws leaves nothing behind (b/ is a/ without it).
export interface Box {
  readonly v: number
}

export const before = (n: number): number => n + 1

export const after = (x: number): Box => ({ v: x * 2 } as Box)
