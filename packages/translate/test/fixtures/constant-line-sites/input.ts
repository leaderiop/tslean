// Constants whose initialiser needs a `do` block (a function value with a binding in its body) are emitted over
// several physical lines: every declaration after one must still be recorded at the line of its own `def`.
const FLAG: boolean = true

export const MAYBE: ((n: number) => number) | undefined = FLAG ? (n: number): number => n * 2 : undefined

export const PLAIN: number = 7

export const SECOND: ((n: number) => number) | undefined = FLAG ? (n: number): number => n * 3 + n * 4 : undefined

export const after = (n: number): number => n + 1

// The control: a function whose body is several lines.
export function control(n: number): number {
  const a = n * 2
  const b = a * 3
  return a + b
}

export function isEven(n: number): boolean {
  return n === 0 ? true : isOdd(n - 1)
}

export function isOdd(n: number): boolean {
  return n === 0 ? false : isEven(n - 1)
}

export const LAST: number = 9
