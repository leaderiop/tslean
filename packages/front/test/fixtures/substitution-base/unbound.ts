// T-P6-65: a substitution type whose base no binding answers is refused TSL-E111, naming the base and its generic.
export function applyAny(f: <T>(a: T, b: NoInfer<T>) => number): number {
  return f(1, 2)
}
export function applyHeld(f: <T extends string>(b: NoInfer<T>) => number): number {
  return f("x")
}
