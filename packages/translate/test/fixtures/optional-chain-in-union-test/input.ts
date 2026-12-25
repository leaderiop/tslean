// T-P6-187: the test of a value of a union of primitive members that holds an optional chain (`i || !o?.a`).
type Text = string | number | boolean
interface P { readonly z: string; readonly w?: string }
interface O { readonly a: string; readonly n: number; readonly xs: readonly string[]; readonly p: P }

export function c1(o: O | null, i: Text): number { if (i || !o?.a) return 1; return 0 }
export function c2(o: O | null, i: Text): number { if (i || !o?.n) return 1; return 0 }
export function c4(o: O | null, i: Text): number { if (i || !o?.xs.length) return 1; return 0 }
export function c5(o: O | null, i: Text): number { if (i || !o?.a.trim()) return 1; return 0 }
export function c6(o: O | null, i: Text, j: Text): number { if (i ? j : !o?.a) return 1; return 0 }
export function c8(o: O | null, i: Text): number { if (i || o?.a === "x") return 1; return 0 }
export function d1(o: O | null, i: Text): number { if (i || !(o?.a ?? "")) return 1; return 0 }

// The other places a value that holds the chain is tested in.
export function andLast(o: O | null, i: Text): number { if (i && !o?.a) return 1; return 0 }
export function negated(o: O | null, i: Text): number { if (!(i || !o?.a)) return 1; return 0 }
export function ternary(o: O | null, i: Text): number { return i || !o?.a ? 1 : 0 }
export function loop(o: O | null, i: Text): number {
  let n = 0
  while (i || !o?.a) {
    n = n + 1
    if (n > 2) break
  }
  return n
}
export function undef(o: O | undefined, i: Text): number { if (i || !o?.a) return 1; return 0 }
export function bothNils(o: O | null | undefined, i: Text): number { if (i || !o?.a) return 1; return 0 }
export function deep(o: O | null, i: Text): number { if (i || !o?.p.z) return 1; return 0 }
export function deepOptional(o: O | null, i: Text): number { if (i || !o?.p.w) return 1; return 0 }
export function element(o: O | null, i: Text): number { if (i || !o?.xs[0]) return 1; return 0 }
export function absent(o: O | null, i: Text): number { if (i || o?.a === undefined) return 1; return 0 }

// The tested term is a name, bound to a value that holds the chain.
export function bound(o: O | null, i: Text): number {
  const c = i || !o?.a
  if (c) return 1
  return 0
}
export function twice(o: O | null, i: Text): number { if (i || !o?.a || !o?.n) return 1; return 0 }

// A chain's payload that is itself a value of the union.
export function textField(o: { readonly t: Text } | null, i: Text): number { if (i || !o?.t) return 1; return 0 }

// `o?.a ?? d` as a tested string, in no union: it did not elaborate either.
export function nullishString(o: O | null): number { if (!(o?.a ?? "")) return 1; return 0 }
export function nullishBound(o: O | null): boolean {
  const c = !(o?.a ?? "")
  return c
}

// `o?.n ?? d`, a number, in the union.
export function nullishNumber(o: O | null, i: Text): number { if (i || (o?.n ?? 0)) return 1; return 0 }
