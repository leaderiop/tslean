// T-P0-48 fixture: the interior assignment TSL-E314 re-admits. A depth-1 field
// assignment (`o.f = v`, `o.f += v`) on a `let` local of a record type that is
// initialised by fresh storage, lives in the same function body as every use, and
// is otherwise only read through a field or index (`o.f`, `o[k]`) or returned
// whole (`return o`): no other name, element, closure or call can hold the value,
// so the emitted rebinding `o := { o with f := v }` is the JavaScript update.
// Every function is `#guard`-evaluated in Lean against a fresh Node run
// (`packages/front/test/receiver-mutation.test.ts`).

export const readmitBump = (): { n: number } => { let o = { n: 0 }; o.n += 1; return o }
export const readmitFields = (k: number): number => { let o = { a: k, b: 2 }; o.a = o.b * 10 + o.a; o.b -= 1; return o.a + o.b }
export const readmitBranch = (c: boolean): number => {
  let o = { n: 1 }
  if (c) {
    o.n = 5
  } else {
    o.n *= 3
  }
  return o.n
}
export const readmitLoop = (k: number): number => {
  let o = { n: 0, s: 0 }
  for (let i = 0; i < k; i++) {
    o.n += 1
    o.s += i
  }
  return o.n * 100 + o.s
}
export const readmitInLambda = (xs: readonly number[]): number[] => xs.map((x) => { let o = { n: 0 }; o.n = x * 2; return o.n })
export const readmitConditionalInit = (c: boolean): number => { let o = c ? { n: 1 } : { n: 2 }; o.n += 10; return o.n }
export const readmitCast = (): number => { let o = { n: 1, m: 2 } as { n: number }; o.n = 5; return o.n }
