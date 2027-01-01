// ** and its corners
export function pow(a: number, b: number): number { return a ** b }
export function mpow(a: number, b: number): number { return Math.pow(a, b) }
export function square(a: number): number { let x = a; x **= 2; return x }
export function rightAssoc(): number { return 2 ** 3 ** 2 }
export function neg(a: number): number { return -(a ** 2) }
export function rem(a: number, b: number): number { return a % b }
export function wrap(i: number, n: number): number { return ((i % n) + n) % n }
export function div(a: number, b: number): number { return a / b }
export function isEven(n: number): boolean { return n % 2 === 0 }
export function isOdd(n: number): boolean { return n % 2 === 1 }
