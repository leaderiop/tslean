export const C: boolean = isEven(4)
export function isEven(n: number): boolean {
  return n === 0 ? true : isOdd(n - 1)
}
export function isOdd(n: number): boolean {
  return n === 0 ? false : isEven(n - 1)
}
