// T-P6-88 (ADR-EL-006 clause (e)): with `noUncheckedIndexedAccess` off, index reads at uses JavaScript defines on
// `undefined`, and one use of each kind that needs the element or is typed from it. Read by
// packages/front/test/unchecked-index-uses.test.ts and, as Node-vs-Lean rows, packages/translate/test/unchecked-index-uses.test.ts.
export interface Box { readonly a: number }
export const pattern = /^([0-9]{4})-([0-1][0-9])(?:-([0-3][0-9]))?(?:T([0-2][0-9]))?$/

// The shape of tempo's `iso8601` (src/iso8601.ts), `typeof matches[3] !== undefined` included: a string is never
// `undefined`, so the test is always true.
export function iso8601(date: string): boolean {
  const matches = date.match(pattern)
  if (matches) {
    const month = Number(matches[2])
    if (month < 1 || month > 12) return false
    if (typeof matches[3] !== undefined) {
      const date = Number(matches[3])
      if (date < 1 || date > 31) return false
    }
    if (typeof matches[4] !== undefined) {
      const hours = Number(matches[4])
      if (hours < 0 || hours > 23) return false
    }
    return true
  }
  return false
}

// Admitted: a parameter declared `any` / `unknown`.
export function numberOfString(xs: string[], i: number): number { return Number(xs[i]) }
export function numberOfNumber(xs: number[], i: number): number { return Number(xs[i]) }
export function numberOfUnit(s: string, i: number): number { return Number((s[i])) }
export function unknownResult(xs: number[], i: number): unknown { return xs[i] }
export function numberOfUnion(u: string | string[], i: number): number { return Number(u[i]) }
export function unknownArgument(xs: number[], i: number): boolean { return isAbsent(xs[i]) }
function isAbsent(v: unknown): boolean { return v === undefined }
export function numberOfOptional(s?: string): number { return Number(s) }
// Admitted: a template literal, `typeof`.
export function template(xs: string[], i: number): string { return `<${xs[i]}>` }
export function templateOfNumber(xs: number[], i: number): string { return `${xs[i]}` }
export function kindOf(xs: number[], i: number): string { return typeof xs[i] }
export function isNumber(xs: number[], i: number): boolean { return typeof xs[i] === "number" }
export function kindIsNotUndefinedValue(xs: number[], i: number): boolean { return typeof xs[i] !== undefined }
// Admitted: `typeof` as the scrutinee of a `switch` whose exhaustiveness the checker does not decide from the element.
export function switchKindDefault(xs: number[], i: number): number { let k: "" | "b" = ""; switch (typeof xs[i]) { case "number": k = "b"; break; default: break } return k ? 1 : 2 }
export function switchKindDefaultFirst(xs: number[], i: number): number { switch (typeof xs[i]) { default: return 2; case "number": return 1 } }
export function switchKindLocal(xs: number[], i: number): number { const t = typeof xs[i]; let k: "" | "b" = ""; switch (t) { case "number": k = "b"; break } return k ? 1 : 2 }
export function switchKindParenthesized(xs: number[], i: number): number { let k: "" | "b" = ""; switch ((typeof xs[i])) { case "number": k = "b"; break } return k ? 1 : 2 }
// Admitted: truthiness.
export function ifTest(xs: string[], i: number): number { if (xs[i]) return 1; return 0 }
export function ifTestOfBox(xs: Box[], i: number): number { if (xs[i]) return 1; return 0 }
export function conditionalTest(xs: number[], i: number): number { return xs[i] ? 1 : 0 }
export function whileTest(xs: string[]): number { let n = 0; while (xs[n]) { n = n + 1 } return n }
export function forTest(xs: string[]): number { let n = 0; for (let k = 0; xs[k]; k++) { n = n + 1 } return n }
export function doTest(xs: string[]): number { let n = 0; do { n = n + 1 } while (xs[n]); return n }
export function negation(xs: string[], i: number): boolean { return !xs[i] }
export function negationOfBox(xs: Box[], i: number): boolean { return !xs[i] }
export function negationArgument(xs: Box[], i: number): boolean { return same(!xs[i]) }
function same(b: boolean): boolean { return b }
export function negationTest(xs: Box[], i: number): number { if (!xs[i]) return 1; return 0 }
export function doubleNegationTest(xs: Box[], i: number): number { if (!!xs[i]) return 1; return 0 }
export function andTest(xs: string[], i: number, j: number): number { if (xs[i] && xs[j]) return 1; return 0 }
export function andTestOfBox(xs: Box[], i: number, c: boolean): number { if (c && xs[i]) return 1; return 0 }
export function orTestOfBox(xs: Box[], i: number, c: boolean): number { if (xs[i] || c) return 1; return 0 }
export function negatedAndTest(xs: Box[], i: number, s: string): number { if (!xs[i] && s) return 1; return 0 }
export function nestedTest(xs: Box[], i: number, j: number, c: boolean): number { return (xs[i] && xs[j]) || c ? 1 : 0 }
export function negatedLocal(xs: string[], i: number): boolean { const absent = !xs[i]; return absent }
export function innerLeftTest(xs: Box[], i: number, c: boolean, d: string): number { return (xs[i] && c) || d ? 1 : 0 }
export function innerRightTest(xs: Box[], i: number, c: boolean, d: boolean): number { return (c && xs[i]) || d ? 1 : 0 }
export function recordTest(m: Record<string, string>, k: string, c: boolean): number { if (c && m[k]) return 1; return 0 }
export function recordNameTest(m: Record<string, string>, c: boolean): number { if (c && m.key) return 1; return 0 }
export function unionTest(u: string | string[], i: number, c: boolean): number { if (c && u[i]) return 1; return 0 }
// Not affected: no read here has a weakened type.
export function tupleTest(t: [string, number]): number { if (t[0] && t[1]) return 1; return 0 }
export function optionalElementValue(xs: (string | undefined)[], i: number, d: string): string { return xs[i] || d }
export function nullishTest(xs: boolean[], i: number, c: boolean): number { if (xs[i] ?? c) return 1; return 0 }
export function negationOfRecord(b: Box): boolean { return !b }
// Admitted: the same uses of a capture group that did not participate (index 3 of `pattern`).
export function groupNumber(s: string): number { const m = s.match(pattern); if (m) { return Number(m[3]) } return -1 }
export function groupTemplate(s: string): string { const m = s.match(pattern); if (m) { return `<${m[3]}>` } return "" }
export function groupKind(s: string): string { const m = s.match(pattern); if (m) { return typeof m[3] } return "" }
export function groupTest(s: string): number { const m = s.match(pattern); if (m) { return m[3] ? 1 : 0 } return -1 }
export function groupNegation(s: string): boolean { const m = s.match(pattern); if (m) { return !m[3] } return false }
export function groupIsUndefined(s: string): boolean { const m = s.match(pattern); if (m) { return m[3] === undefined } return false }

// Refused: the use needs the element.
export function numberParameter(xs: number[], i: number): boolean { return isFinite(xs[i]) }
export function genericParameter(xs: number[], i: number): number { return identity(xs[i]) }
function identity<T>(v: T): T { return v }
export function unaryPlus(xs: number[], i: number): number { return +xs[i] }
export function minusTest(xs: number[], i: number): number { if (-xs[i]) return 1; return 0 }
export function relationTest(xs: number[], i: number): number { if (xs[i] < 1) return 1; return 0 }
export function relation(xs: number[], i: number): boolean { return xs[i] < 1 }
export function member(xs: string[], i: number): number { return xs[i].length }
// Refused: the checker types the enclosing expression from the weakened element.
export function optionalMember(xs: Box[], i: number): number { return xs[i]?.a ?? 1 }
export function literalTemplate(xs: ("a" | "b")[], i: number): "x-a" | "x-b" { return `x-${xs[i]}` }
export function orValue(xs: string[], i: number): string { return xs[i] || "d" }
export function andValue(xs: string[], i: number): string { return xs[i] && "d" }
export function negationLocal(xs: Box[], i: number): boolean { const absent = !xs[i]; return absent }
export function negationAnnotated(xs: Box[], i: number): boolean { const absent: boolean = !xs[i]; return absent }
export function negationUnknown(xs: Box[], i: number): unknown { return !xs[i] }
export function doubleNegationValue(xs: Box[], i: number): boolean { return !!xs[i] }
export function negatedAndValue(xs: Box[], i: number, c: boolean): boolean { return !xs[i] && c }
export function conditionalResult(xs: number[], i: number, c: boolean): string { return `${c ? xs[i] : 1}` }
export function switchValue(xs: string[], i: number): number { switch (xs[i]) { case "a": return 1; default: return 2 } }
// Without a `default`, the checker decides from the element that the clauses are exhaustive: `k` would be `"b"` after them.
export function switchKind(xs: number[], i: number): number { let k: "" | "b" = ""; switch (typeof xs[i]) { case "number": k = "b"; break } return k ? 1 : 2 }
export function switchKindInner(xs: number[], i: number): number { let k: 0 | 1 = 0; switch (typeof (xs[i])) { case "number": k = 1; break } return k || 2 }
// Refused by the conversion itself: no form converts it (with the flag on too).
export function numberOfBoolean(xs: boolean[], i: number): number { return Number(xs[i]) }
export function stringOf(xs: string[], i: number): string { return String(xs[i]) }
export function booleanOf(xs: string[], i: number): boolean { return Boolean(xs[i]) }
export function numberOfNullable(s: string | null): number { return Number(s) }
