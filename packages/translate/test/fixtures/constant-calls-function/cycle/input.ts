// `A` calls `f`, which reads `A`: `A` is in its temporal dead zone when `f` runs (a ReferenceError at load).
export const A: number = true ? f() : 0
export function f(): number {
  return A + 1
}
