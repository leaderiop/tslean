// T-P2-41: `&&`, `||`, `!` and tests (`if`, `? :`, `while`) on non-boolean
// values (ECMA-262 §7.1.2 ToBoolean), and string concatenation with numbers,
// number literals, booleans and `undefined` (§7.1.17 ToString). Every function
// is checked against a fresh Node run (`packages/translate/test/truthiness.test.ts`).

export const orNum = (a: number, b: number): number => a || b
export const andNum = (a: number, b: number): number => a && b
export const notNum = (a: number): boolean => !a
export const orStr = (a: string, b: string): string => a || b
export const andStr = (a: string, b: string): string => a && b
export const notStr = (a: string): boolean => !a
export const orOpt = (a: number | undefined, b: number): number => a || b
export const notOpt = (a: number | undefined): boolean => !a
export const orCall = (a: number, b: number): number => a || b * 2
export const andCall = (a: number, b: number): number => a && b * 2

export function strPlusLit(): string {
  let s = "v"
  s += 1
  return s
}

export function strPlusNum(n: number): string {
  let s = "v"
  s += n
  return s
}

export const litConcat = (): string => "x" + 1
export const boolConcat = (b: boolean): string => "b:" + b
export const undefConcat = (o: number | undefined): string => "o:" + o

export function ifNum(n: number): number {
  if (n) return 1
  return 2
}

export const condStr = (s: string): number => (s ? 1 : 2)

export function whileNum(n: number): number {
  let i = n
  let c = 0
  while (i) {
    i = i - 1
    c = c + 1
  }
  return c
}
