export interface Denied {
  readonly _tag: "Denied"
  readonly reason: string
}

export const checkedDiv = (a: number, b: number): number => {
  if (b === 0) {
    throw { _tag: "Denied", reason: "division by zero" } as Denied
  }
  return a / b
}

export const sumTo = (n: number): number => (n <= 0 ? 0 : n + sumTo(n - 1))

export const spin = (n: number): number => spin(n)

export const half = (n: number): number => n / 2

export const isNaNSelf = (n: number): boolean => n !== n

export const forever = (n: number): number => {
  let i = n
  while (i === i) {
    i = i
  }
  return i
}

export const sumBelow = (n: number): number => {
  let s = 0
  let i = 0
  while (i < n) {
    s = s + i
    i = i + 1
  }
  return s
}

export const breakContinue = (n: number): number => {
  let s = 0
  for (let i = 0; i < n; i = i + 1) {
    if (i === 2) continue
    if (i === 5) break
    s = s + i
  }
  return s
}

export const firstAbove = (x: number, limit: number): number => {
  while (true) {
    if (x > limit) return x
    x = x * 2
  }
}
