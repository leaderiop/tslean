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

// T-BLT-32: `||` with a `boolean` left operand and a `boolean | undefined` right operand (ECMA-262 §13.13): `c || p`
// is `true` when `c`, else `p`; `p` is evaluated only on the path that reaches it. The option-first shapes are
// controls, emitted as before.
export function orIf(c: boolean, p: boolean | undefined): number {
  if (c || p) return 1
  return 0
}
export const orVal = (c: boolean, p: boolean | undefined): boolean | undefined => c || p
export const orCoal = (c: boolean, p: boolean | undefined): boolean => (c || p) ?? false
export const optOrBool = (p: boolean | undefined, c: boolean): boolean => p || c
export const optOrOpt = (p: boolean | undefined, q: boolean | undefined): boolean | undefined => p || q
export const optAndBool = (p: boolean | undefined, c: boolean): boolean | undefined => p && c
export const optAndOpt = (p: boolean | undefined, q: boolean | undefined): boolean | undefined => p && q
// The right operand faults the model (`x + 0.5` is a value-erased fraction): it must run only on the path that reaches it.
export const shortOr = (c: boolean, x: number): boolean | undefined => c || (x + 0.5 > 1 ? true : undefined)

// T-FLOW-32: `c && p` is `p` when `c`, else `false` itself, which lands at the optional result (the left operand's flow
// site); `p` is evaluated only when `c`. And `n || p` with a `number` `n` and a `number | undefined` result: `n` lands
// at the result as `some n`, so it is tested at that type; its payload at `n`'s own type (`0 || p` is typed `5 | undefined`).
export function andIf(c: boolean, p: boolean | undefined): number {
  if (c && p) return 1
  return 0
}
export const andVal = (c: boolean, p: boolean | undefined): boolean | undefined => c && p
export const andCoal = (c: boolean, p: boolean | undefined): boolean => (c && p) ?? false
export const shortAnd = (c: boolean, x: number): boolean | undefined => c && (x + 0.5 > 1 ? true : undefined)
export const numOrOpt = (n: number, p: number | undefined): number | undefined => n || p
export const strOrOpt = (s: string, p: string | undefined): string | undefined => s || p
export const zeroOrOpt = (p: 5 | undefined): 5 | undefined => 0 || p

// T-FLOW-32 (review F3/F4): a left operand that lands as a VARIANT of a union result (`.boolean c` of a `Sum`, or
// `some (.boolean c)` of an `Option Sum`) is tested at the landed union, its own variant's arm at the left operand's OWN
// type: the checker drops its falsy part from the result (`c && n` is `false | number`, `s || n` for `s: "" | "a"` is
// `"a" | number`), so the member's type would fold the test. An optional `a` of `a || b` with a union result lands at
// `Option` of it (`Option.map .number x`) and is tested the same way under `some`.
export const boolOrNum = (c: boolean, n: number) => c || n
export const boolOrOptNum = (c: boolean, n: number | undefined) => c || n
export const boolOrNullNum = (c: boolean, x: number | null) => c || x
export const boolAndNum = (c: boolean, n: number) => c && n
export const boolAndStr = (c: boolean, s: string) => c && s
export const boolAndOptNum = (c: boolean, n: number | undefined) => c && n
export const boolAndOptNumAnnotated = (c: boolean, n: number | undefined): number | boolean | undefined => c && n
export const boolAndNumOrBool = (c: boolean, n: number | boolean) => c && n
export const numOrStr = (n: number, s: string) => n || s
export const strOrNum = (s: string, n: number) => s || n
export const strLitOrNum = (s: "" | "a", n: number) => s || n
export const numOrOptStr = (n: number, s: string | undefined) => n || s
export const optOrStr = (x: number | undefined, s: string) => x || s
export const optNumOrBool = (x: number | undefined, b: boolean) => x || b
export const boolAndOptBoolOr = (c: boolean, p: boolean | undefined, q: number) => (c && p) || q
