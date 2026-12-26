// T-P6-90 (ADR-EL-006 clause (e)): with `noUncheckedIndexedAccess` off, names bound to an index read, each used where
// JavaScript defines the use on `undefined` or where a test proved the name present, and one refused use of each kind.
// Read by packages/front/test/unchecked-index-names.test.ts and, as Node-vs-Lean rows,
// packages/translate/test/unchecked-index-names.test.ts.
export interface Box { readonly a: number }
export const iso = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:T(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2}(?::?\d{2})?)?$/

// The shape of tempo's `fromISO` (src/date.ts), its result as a string.
export function fromISO(date: string): string {
  const m = date.match(iso)!
  const [, Y, M, D = "01", H = "00", mi = "00"] = m
  const tz = m[6]
  let str = `${Y}-${M}-${D}T${H}:${mi}`
  let offsetSeconds = 0
  if (tz === "Z") {
    str += "Z"
  } else if (tz) {
    const [, sign, oh, om, os = "00"] = tz.match(/^([+-])(\d{2}):?(\d{2})(?::?(\d{2}))?$/)!
    if (Number(os)) {
      offsetSeconds = (sign === "-" ? -1 : 1) * (Number(oh) * 3600 + Number(om) * 60 + Number(os))
      str += "Z"
    } else {
      str += `${sign}${oh}:${om}`
    }
  }
  return `${str}|${offsetSeconds}`
}
// The same, with its `Date`.
export function fromISODate(date: string): Date {
  const [, Y, M] = date.match(iso)!
  return new Date(`${Y}-${M}-01T00:00:00Z`)
}
// The shape of tempo's `offsetToSecs` (src/common.ts): `_` has no use.
export function offsetToSecs(offset: string): number {
  const match = offset.match(/([+-])([0-3][0-9]):?([0-5][0-9])(?::?([0-5][0-9]))?/)!
  const [_, sign, hours, mins, secs = "0"] = match
  const totalSecs = Number(hours) * 3600 + Number(mins) * 60 + Number(secs)
  return sign === "+" ? totalSecs : -totalSecs
}

// Admitted: the uses of an index read that take `undefined`.
export function unused(xs: number[], i: number): number { const x = xs[i]; return 1 }
export function number(xs: string[], i: number): number { const x = xs[i]; return Number(x) }
export function template(xs: number[], i: number): string { const x = (xs[i]); return `<${x}>` }
export function kind(xs: number[], i: number): string { const x = xs[i]; return typeof x }
export function isUndefined(xs: number[], i: number): boolean { const x = xs[i]; return x === undefined }
export function equals(xs: string[], i: number, s: string): boolean { const x = xs[i]; return s === x }
export function equalsLiteral(xs: string[], i: number): boolean { const x = xs[i]; return x !== "x" }
export function twoNames(xs: string[], i: number, j: number): boolean { const x = xs[i]; const y = xs[j]; return x === y }
export function nullish(xs: number[], i: number): number { const x = xs[i]; return x ?? -1 }
export function tested(xs: string[], i: number): number { const x = xs[i]; if (x) return 1; return 0 }
export function testedBox(xs: Box[], i: number, c: boolean): number { const x = xs[i]; return x && c ? 1 : 0 }
export function negated(xs: Box[], i: number): boolean { const x = xs[i]; return !x }
export function returned(xs: number[], i: number): number | undefined { const x = xs[i]; return x }
export function argument(xs: number[], i: number): number { const x = xs[i]; return orZero(x) }
function orZero(v?: number): number { return v ?? 0 }
export function asserted(xs: number[], i: number): number { const x = xs[i]; return x! }
export function group(s: string): string { const m = s.match(iso); if (m) { const [, y, , d] = m; return `${y}/${d}` } return "" }
export function property(m: Record<string, number>): string { const x = m.key; return `${x}` }
export function shared(u: string | string[], i: number): string { const x = u[i]; return `${x}` }
export function annotated(xs: number[], i: number): boolean { const x: number = xs[i]; return x === undefined }
export function annotatedOption(xs: number[], i: number): boolean { const x: number | undefined = xs[i]; return x === undefined }
export function letName(xs: number[], i: number): boolean { let x = xs[i]; return x === undefined }
export function letPattern(xs: number[]): string { let [a, b] = xs; return `${a},${b}` }
export function forName(xs: number[]): number { let n = 0; for (const x = xs[0]; n < 3; n++) { if (x === undefined) return 9 } return n }
export function oneValueConstant(xs: "a"[], i: number): boolean { const x = xs[i]; return x === "a" }
export function oneValueUndefined(xs: "a"[], i: number): boolean { const x = xs[i]; return undefined === x }
export function alias(xs: number[], i: number): string { const x = xs[i]; const y = x; return `${y}` }
export function parameterPattern([a, b]: string[]): string { return `${a},${b}` }
export function callback(xs: string[][]): string[] { return xs.map(([a, b]) => `${a},${b}`) }
export function letShadowed(xs: number[], i: number, ys: number[]): boolean { let x = xs[i]; for (const y of ys) { let x = y; x = 1 } return x === undefined }

// Admitted: the element where the program proved the name present.
export function inThen(xs: string[], i: number): number { const x = xs[i]; if (x) { return x.length } return -1 }
export function inElse(xs: string[], i: number): number { const x = xs[i]; if (!x) { return -1 } else { return x.length } }
export function afterReturn(xs: string[], i: number): number { const x = xs[i]; if (x === undefined) return -1; return x.length }
export function afterElse(xs: string[], i: number): number { const x = xs[i]; let n = 0; if (x !== undefined) { n = 1 } else { return -1 } return x.length + n }
export function afterBothReturn(xs: string[], i: number, c: boolean): number { const x = xs[i]; if (undefined === x) { if (c) { return -1 } else { return -2 } } return x.length }
export function afterThrow(xs: string[], i: number): number { const x = xs[i]; if (x === undefined) { throw new Error("none") } return x.length }
export function afterContinue(xs: string[]): number { let n = 0; for (let k = 0; k < 4; k++) { const x = xs[k]; if (x === undefined) continue; n = n + x.length } return n }
export function afterBreak(xs: string[]): number { let n = 0; for (let k = 0; k < 4; k++) { const x = xs[k]; if (!x) { break } n = n + x.length } return n }
export function inSwitch(xs: string[], i: number, k: string): number { const x = xs[i]; switch (k) { case "a": if (!x) return -1; return x.length; default: if (!x) return -2; return x.length + 10 } }
export function conditional(xs: string[], i: number): number { const x = xs[i]; return x ? x.length : -1 }
export function conditionalElse(xs: string[], i: number): number { const x = xs[i]; return x === undefined ? -1 : x.length }
export function rightOfAnd(xs: string[], i: number): boolean { const x = xs[i]; return x !== undefined && x.length > 1 }
export function rightOfOr(xs: string[], i: number): boolean { const x = xs[i]; return x === undefined || x.length > 1 }
export function whileBody(xs: string[], i: number): number { const x = xs[i]; let n = 0; while (x && n < 3) { n = n + x.length + 1 } return n }
export function forBody(xs: string[], i: number): number { const x = xs[i]; let n = 0; for (; x && n < 9; n = n + x.length + 1) { n = n + x.length } return n }
export function literalTest(xs: string[], i: number): number { const x = xs[i]; if (x === "x") return x.length; return -1 }
export function typeofTest(xs: string[], i: number): number { const x = xs[i]; if (typeof x === "string") return x.length; return -1 }
export function typeofUndefined(xs: string[], i: number): number { const x = xs[i]; if (typeof x === "undefined") return -1; return x.length }
export function andTest(xs: string[], i: number, j: number): number { const x = xs[i]; const y = xs[j]; if (x && y) return x.length + y.length; return -1 }
export function orTest(xs: string[], i: number, j: number): number { const x = xs[i]; const y = xs[j]; if (!x || !y) return -1; return x.length + y.length }
export function bothTest(xs: string[], i: number): number { const x = xs[i]; if (x === "x" || x === "y") return x.length; return -1 }
export function closure(xs: string[], i: number, ys: string[]): string[] { const x = xs[i]; if (x === undefined) return []; return ys.map((y) => y + x) }
export function called(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; if (f) return f(1); return -1 }
export function present(xs: string[], i: number): string[] { const x = xs[i]; if (x === undefined) return []; const y = x; return [x, y] }

export function afterLongBlock(xs: string[], i: number): number { const x = xs[i]; let n = 0; if (x === undefined) { n = 1; return -n } return x.length }
export function templateTest(xs: string[], i: number): number { const x = xs[i]; if (x === `x`) return x.length; return -1 }
export function numberTest(xs: number[], i: number): number { const x = xs[i]; if (x === 7) return x + 1; return -1 }
export function trueTest(xs: boolean[], i: number, b: boolean): boolean { const x = xs[i]; if (x === true) return isTrue(x); return b }
export function falseTest(xs: boolean[], i: number, b: boolean): boolean { const x = xs[i]; if (x === false) return isTrue(x); return b }
function isTrue(b: boolean): boolean { return b }
export function provenTest(xs: string[], i: number, c: boolean): number { const x = xs[i]; if (x === undefined) return -1; if (x && c) return 1; return 0 }

// Not affected: the checker's type of the name is evidence.
export function honestElement(xs: (string | undefined)[], i: number): number { const x = xs[i]; return isString(x) ? x.length : -1 }
export function honestAlias(o?: string): number { const x = o; return isString(x) ? x.length : -1 }
export function honestTest(o: string | undefined, c: boolean): number { const x = o; if (x && c) return 1; return 0 }
function isString(v: string | undefined): v is string { return v !== undefined }

// Refused: the use needs the element.
export function returnedElement(xs: number[], i: number): number { const x = xs[i]; return x }
export function member(xs: string[], i: number): number { const x = xs[i]; return x.length }
export function optionalMember(xs: Box[], i: number): number { const x = xs[i]; return x?.a ?? 1 }
export function arithmetic(xs: number[], i: number): number { const x = xs[i]; return x + 1 }
export function elementArgument(xs: number[], i: number): number { const x = xs[i]; return increment(x) }
function increment(v: number): number { return v + 1 }
export function item(xs: number[], i: number): (number | undefined)[] { const x = xs[i]; return [x] }
export function shorthand(xs: number[], i: number): { readonly x?: number } { const x = xs[i]; return { x } }
export function orValue(xs: string[], i: number): string { const x = xs[i]; return x || "d" }
export function rightOfNullish(xs: number[], i: number, d?: number): number { const x = xs[i]; return d ?? x }
export function switchValue(xs: string[], i: number): number { const x = xs[i]; switch (x) { case "a": return 1; default: return 2 } }
export function switchKind(xs: number[], i: number): number { const x = xs[i]; let k: "" | "b" = ""; switch (typeof x) { case "number": k = "b"; break } return k ? 1 : 2 }
export function calledAbsent(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; return f(1) }
export function calledOptional(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; return f?.(1) ?? 0 }
export function closureElement(xs: string[], i: number, ys: string[]): number[] { const x = xs[i]; return ys.map((y) => y.length + x.length) }
export function patternElement(xs: string[]): number { const [, y] = xs; return y.length }
export function aliasElement(xs: string[], i: number): number { const x = xs[i]; const y = x; return y.length }
export function parameterElement([a]: string[]): number { return a.length }
export function fieldWrite(xs: { n: number }[], i: number): number { const x = xs[i]; x.n = 1; return 0 }
export function fieldUpdate(xs: { n: number }[], i: number): number { const x = xs[i]; x.n++; return 0 }
export function guardedWrite(xs: { n: number }[], i: number): number { const x = xs[i]; if (x) { x.n = 1 } return 0 }
// Refused: no test proves the name present there.
export function inElseOfThen(xs: string[], i: number): number { const x = xs[i]; if (x) { return 1 } else { return x.length } }
export function afterThenOnly(xs: string[], i: number): number { const x = xs[i]; let n = 0; if (!x) { n = 1 } return x.length + n }
export function beforeTest(xs: string[], i: number): number { const x = xs[i]; const n = x.length; if (x === undefined) return -1; return n }
export function leftOfAnd(xs: string[], i: number): boolean { const x = xs[i]; return x.length > 1 && x !== undefined }
export function rightOfWrongOr(xs: string[], i: number): boolean { const x = xs[i]; return !!x || x.length > 1 }
export function afterElseOnly(xs: string[], i: number): number { const x = xs[i]; let n = 0; if (x !== undefined) { n = 1 } else { n = 2 } return x.length + n }
export function afterHalfLeaves(xs: string[], i: number, c: boolean): number { const x = xs[i]; let n = 0; if (x === undefined) { if (c) { return -1 } else { n = 1 } } return x.length + n }
export function afterOtherHalfLeaves(xs: string[], i: number, c: boolean): number { const x = xs[i]; let n = 0; if (x === undefined) { if (c) { n = 1 } else { return -1 } } return x.length + n }
export function whileTest(xs: string[], i: number): number { const x = xs[i]; let n = 0; while (x.length > n && x) { n = n + 1 } return n }
export function rightOfEquals(xs: string[], i: number): boolean { const x = xs[i]; return (x === undefined) === (x.length > 1) }
export function nullishTest(xs: number[], i: number): number { const x = xs[i]; if (x ?? 0) return 1; return x + 1 }
export function typeofOtherName(xs: string[], i: number, u: string | number): number { const x = xs[i]; if (typeof u === "string") return x.length; return -1 }
export function eitherRight(xs: string[], i: number, c: boolean): number { const x = xs[i]; if (c || x) return x.length; return -1 }
export function eitherAnd(xs: string[], i: number, c: boolean): number { const x = xs[i]; if (!x && c) return -1; return x.length }
export function eitherOr(xs: string[], i: number, c: boolean): number { const x = xs[i]; if (x || c) return x.length; return -1 }
export function otherName(xs: string[], i: number, j: number): number { const x = xs[i]; const y = xs[j]; if (y) return x.length; return -1 }
export function comparedUnknown(xs: string[], i: number, s?: string): number { const x = xs[i]; if (x === s) return x.length; return -1 }
export function differsFromLiteral(xs: string[], i: number): number { const x = xs[i]; if (x !== "x") return x.length; return -1 }
export function typeofOther(xs: string[], i: number): number { const x = xs[i]; if (typeof x !== "number") return x.length; return -1 }
export function negativeTest(xs: number[], i: number): number { const x = xs[i]; if (x === undefined) return x + 1; return -1 }
export function forInitializer(xs: string[], i: number): number { const x = xs[i]; let n = 0; for (let k = x.length; x && k < 3; k++) { n = n + 1 } return n }
export function doBody(xs: string[], i: number): number { const x = xs[i]; let n = 0; do { n = n + x.length + 1 } while (x && n < 3); return n }
export function heldTest(xs: string[], i: number): number { const x = xs[i]; const has = x !== undefined; if (has) return x.length; return -1 }
export function differsFromInfinity(xs: number[], i: number): number { const x = xs[i]; if (x !== Infinity) return x + 1; return -1 }
// An `unknown` element says itself that it may be `undefined` (T-P6-217).
export function unknownElement(xs: unknown[], i: number): boolean { const x = xs[i]; return x === undefined }
// Refused: the name is assigned again, or declared at another type.
export function reassigned(xs: number[], i: number): boolean { let x = xs[i]; x = 1; return x === undefined }
export function reassignedPattern(xs: number[]): boolean { let [a] = xs; a = 1; return a === undefined }
export function reassignedShorthand(xs: number[], o: { readonly x: number }): boolean { let x = xs[0]; ({ x } = o); return x === undefined }
export function reassignedInClosure(xs: number[], ys: number[]): boolean { let x = xs[0]; ys.forEach((y) => { x = y }); return x === undefined }
export function wider(xs: number[], i: number): boolean { const x: number | string = xs[i]; return x === undefined }
export function nestedPattern(xs: number[][]): boolean { const [[a]] = xs; return a === undefined }
// Refused: a use around which the checker computes a type from the element.
export function nullishOther(xs: ("a" | "b")[], i: number): number { const x = xs[i]; const y = x ?? "c"; let r: 0 | 1 = 0; switch (y) { case "a": case "b": r = 1; break } return r ? 1 : 2 }
export function nullishRead(xs: ("a" | "b")[], i: number): number { const y = xs[i] ?? "c"; let r: 0 | 1 = 0; switch (y) { case "a": case "b": r = 1; break } return r ? 1 : 2 }
export function oneValue(xs: "a"[], i: number, v: "a" | "b"): number { const x = xs[i]; let r: 0 | 1 = 0; if (v !== x) { switch (v) { case "b": r = 1; break } return r ? 1 : 2 } return 3 }
export function oneValueRead(xs: "a"[], i: number, v: "a" | "b"): number { let r: 0 | 1 = 0; if (v !== xs[i]) { switch (v) { case "b": r = 1; break } return r ? 1 : 2 } return 3 }
// Refused: a `null` element, since no type of the model is `null | undefined`.
export type Nothing = null
export function nullRead(xs: null[], i: number): boolean { return xs[i] === null }
export function nullName(xs: null[], i: number): boolean { const x = xs[i]; return x === null }
export function nullPattern(xs: null[]): boolean { const [x] = xs; return x !== null }
export function nullMapRead(m: Record<string, null>): boolean { const x = m.k; return x === null }
export function nullAliased(xs: Nothing[], i: number): number { const x = xs[i]; if (x === null) return 1; return 2 }
// Refused: a `T | null` element, since with the flag off the lowering builds `T | undefined` only. The flag on lowers both.
export function nullableRead(xs: (number | null)[], i: number): boolean { return xs[i] === null }
export function nullableName(xs: (number | null)[], i: number): boolean { const x = xs[i]; return x === null }
