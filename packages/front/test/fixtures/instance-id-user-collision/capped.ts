// T-P6-35: `k` has 17 distinct type-argument tuples (> the instance cap of 16), so it is refused for its cap; its call at
// `number` would still name the instance `k__num`, the name of a user declaration of this module.
export function k<T>(x: T): T {
  return x
}

export function k__num(): number {
  return 7
}

export function useCapped(n: number): number {
  return k(n)
}

export function useMany(s: string, b: boolean): number {
  k(s)
  k(b)
  k("a")
  k("b")
  k("c")
  k("d")
  k("e")
  k("f")
  k("g")
  k("h")
  k("i")
  k("j")
  k("k")
  k("l")
  k("m")
  k("n")
  return 0
}
