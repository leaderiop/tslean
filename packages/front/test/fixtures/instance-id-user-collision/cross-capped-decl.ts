// T-P6-35: `q` has 17 distinct type-argument tuples (> the instance cap of 16), so it is refused for its cap, and this
// module declares `q__num`; the call `q(n)` at `number` is in cross-capped-use.ts.
export function q<T>(x: T): T {
  return x
}

export function q__num(): number {
  return 9
}

export function useManyQ(s: string, b: boolean): number {
  q(s)
  q(b)
  q("a")
  q("b")
  q("c")
  q("d")
  q("e")
  q("f")
  q("g")
  q("h")
  q("i")
  q("j")
  q("k")
  q("l")
  q("m")
  q("n")
  return 0
}
