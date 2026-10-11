// `BOOM` throws while the module loads: the module cannot be imported in JavaScript.
export function boom(n: number): number {
  if (n > 0) {
    throw 7
  }
  return n
}
export const BOOM: number = boom(1)
