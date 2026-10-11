export const C: number = f(1)
export function f(n: number): number {
  if (n > 0) {
    function g(m: number): number {
      return m + 1
    }
    return g(n)
  }
  return 0
}
