/** T-P6-573: functions that say they throw nothing. What `packages/translate/test/throw-free-compared.test.ts` has to find in each stands in the test. */

type Item = { readonly k: "item"; readonly tag: string }
type Gap = { readonly k: "gap"; readonly n: number }
type Part = Item | Gap

/** Node loads no module with an enum: this one is loaded without it. */
export enum Level { Low = "low", High = "high" }

export function twice(n: number): number { return n + n }
export function longer(s: string, t: string): string { return s.length < t.length ? t : s }
/** A record: whether it throws is compared, its value is not. */
export function boxed(n: number): { readonly n: number } { return { n } }
/** A `!` that is wrong for an empty list. */
export function first(xs: readonly { readonly n: number }[]): number { return xs[0]!.n }
/** A cast that is wrong for a gap. */
export function castTag(p: Part): number { return (p as Item).tag.length }
/** A predicate that is wrong for a gap. */
const isItem = (p: Part): p is Item => p.k.length > 0
export function claimedTag(p: Part): number { return isItem(p) ? p.tag.length : 0 }
/** Node takes the `catch`, and Lean gives no value. */
export function caught(xs: readonly { readonly n: number }[]): number { try { return first(xs) } catch { return 1 } }
/** Node returns what the type excludes. */
export function firstOf(xs: readonly number[]): number { return xs[0]! }
/** A predicate that is wrong for every text but one: Lean keeps the texts, as Node does. */
export function claimedTexts(xs: readonly string[]): readonly "a"[] { return xs.filter((x): x is "a" => x.length > 0) }
/** A library function without a body. */
export function point(n: number): number | undefined { return "abc".codePointAt(n) }
/** An argument that nothing can write down. */
export function applied(f: (n: number) => number): number { return f(1) }
/** It takes some tenths of a second in Node. Lean is not asked, since the order of texts has no body there. */
export function slow(s: string): number {
  let n = 0
  for (let i = 0; i < 300000000; i++) n = (n + i) % 7
  return n + s.localeCompare("a")
}
/** A result without a copy: whether it throws is seen in a second run. */
export function adder(n: number): (m: number) => number { return (m) => n + m }
/** A text of 2 ** 30 letters is longer than Node allows. */
export function grown(n: number): number {
  let t = "a"
  for (let i = 0; i < 30; i++) t = t + t
  return t.length + n
}
/** The two that throw, and say so. The tests take the word away. */
export function checked(n: number): number { if (n > 0) throw new RangeError("large"); return n }
export function tooMany(n: number): number { if (n > 0) throw new RangeError("Invalid array length"); return n }
/** Its members need an object, and the constructor makes one: a record drawn field by field could have `low` above `high`. */
export class Range {
  readonly low: number
  readonly high: number
  readonly others: number
  constructor(a: number, b: number, ...others: readonly string[]) {
    this.low = a < b ? a : b
    this.high = a < b ? b : a
    this.others = others.length
  }
  get inOrder(): boolean { return !(this.high < this.low) }
  counts(n: number, ...more: readonly string[]): number { return this.others + n + more.length }
}
/** Its constructor throws, and says so. The member throws nothing. */
export class Above {
  readonly n: number
  constructor(n: number) {
    if (n < 1) throw new RangeError("low")
    this.n = n
  }
  get next(): number { return this.n + 1 }
}
/** It has no constructor of its own. */
export class Wider extends Range {
  get above(): boolean { return this.low < this.high }
}
