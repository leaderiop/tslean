// T-P6-182: the test of a value that holds the truthiness of an option (`!b`), for every union of primitive members.
type Text = string | number | boolean

export function f(s: string, i: Text, b: string | null): number {
  if ((s || i) || !b) return 1
  return 0
}
export function andLast(s: string, i: Text, b: string | null): number {
  if ((s || i) && !b) return 1
  return 0
}
export function negated(s: string, i: Text, b: string | null): number {
  if (!(s || i || !b)) return 1
  return 0
}
export function ternary(s: string, i: Text, b: string | null): number {
  return s || i || !b ? 1 : 0
}
export function undef(s: string, i: Text, b: string | undefined): number {
  if (s || i || !b) return 1
  return 0
}
export function numberOption(s: string, i: Text, b: number | null): number {
  if (s || i || !b) return 1
  return 0
}
export function rung(s: string, i: Text, b: string | null): number {
  if (s === "z") return 2
  else if (s || i || !b) return 1
  return 0
}
export function loop(s: string, i: Text, b: string | null): number {
  let n = 0
  while (s || i || !b) {
    n = n + 1
    if (n > 2) break
  }
  return n
}
export function bound(s: string, i: Text, b: string | null): number {
  const c = s || i || !b
  if (c) return 1
  return 0
}
export function twice(s: string, i: Text, b: string | null): boolean {
  return !!(s || i || !b)
}
export function longer(s: string, i: Text, b: string | null, c: string | null): number {
  if (s || i || !b || !c) return 1
  return 0
}
export function boundTernary(s: string, i: Text, b: string | null): number {
  const c = s || i || !b
  return c ? 1 : 0
}
export function condTest(i: Text, j: Text, b: string | null): number {
  if (i ? j : !b) return 1
  return 0
}
export function condTestBound(i: Text, j: Text, b: string | null): number {
  const c: Text = i ? j : !b
  if (c) return 1
  return 0
}
export function boundCondTest(s: string, i: Text, b: string | null): number {
  const l = s || i
  const c: Text = l ? l : !b
  if (c) return 1
  return 0
}
export function condLet(s: string, i: Text, j: Text, b: string | null): number {
  const l = s || i
  if (l ? j : !b) return 1
  return 0
}
export function dateOption(s: string, i: Text, d: string | Date | null): number {
  if (s || i || !(d instanceof Date)) return 1
  return 0
}
export function narrowedOption(s: string, i: Text, b: Text | null): number {
  if (b === false) return 2
  if (s || i || !b) return 1
  return 0
}
export function narrowedValue(b: Text | null): number {
  if (b === false) return 2
  const c = b || 5
  if (c === 5) return 1
  return 0
}
interface A { readonly kind: "a"; readonly n: number }
interface B { readonly kind: "b"; readonly s: string }
export function narrowedRecord(s: string, i: Text, r: A | B | null): number {
  if (r !== null && r.kind === "a") return 2
  if (s || i || !r) return 1
  return 0
}
export function bothNils(s: string, i: Text, b: string | null | undefined): number {
  if (s || i || !b) return 1
  return 0
}
export function landedOption(n: number, m: number | null, b: string | null): number {
  const c = n || m
  if (c || !b) return 1
  return 0
}
export function narrowedLiterals(s: string, i: Text, k: "" | "x" | "y" | null): number {
  if (k === "y") return 2
  if (s || i || !k) return 1
  return 0
}
export function wantedNumber(s: string, i: Text, b: number | null): boolean {
  return !!(s || i || !b)
}
export function nilableLeft(b: number | null | undefined): number {
  const c = b || 5
  if (c === 5) return 1
  return 0
}
