/** T-P6-573: functions that say they throw nothing. What `packages/translate/test/throw-free-compared.test.ts` has to find in each stands in the test. */

type Item = { readonly k: "item"; readonly tag: string }
type Gap = { readonly k: "gap"; readonly n: number }
type Part = Item | Gap

/** Node loads no module with an enum: this one is loaded without it. */
export enum Level { Low = "low", High = "high" }

export function twice(n: number): number { return n + n }
export function longer(s: string, t: string): string { return s.length < t.length ? t : s }
/** A record. */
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
/** Lean cannot be asked. */
export function clocked(n: number): number { return Date.now() > n ? 1 : 2 }
/** An argument that nothing can write down. */
export function applied(f: (n: number) => number): number { return f(1) }
/** It takes a tenth of a second in Node: more than the 30 ms of one row, and below the second of the others on a slow machine too. Lean is not asked, since it has no clock. */
export function slow(s: string): number {
  let n = 0
  for (let i = 0; i < 40000000; i++) n = (n + i) % 7
  return Date.now() > n ? s.length : n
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
/** It writes no constructor, and has no field of its own. */
export class Wider extends Range {
  get above(): boolean { return this.low < this.high }
}
/** In each of these the constructor alone has what Lean cannot be asked about; the member reads a field (T-P6-657). */
export class Ordered {
  readonly after: boolean
  constructor(s: string) { this.after = s.localeCompare("a") > 0 }
  get isAfter(): boolean { return this.after }
}
/** Node throws here at some calls: a failure of the model would hide that. */
export class LateOrdered {
  readonly after: boolean
  constructor(s: string, n: number) {
    this.after = s.localeCompare("a") > 0
    if (n < 1) throw new RangeError("low")
  }
  get isAfter(): boolean { return this.after }
}
export class Stamped {
  readonly at: number
  constructor(n: number) { this.at = Date.now() + n }
  get isFinite(): boolean { return this.at < Infinity }
}
interface Fault { readonly code: number }
/** What this constructor throws is a record, which has a type of its own in Lean. */
export class Coded {
  readonly n: number
  constructor(n: number) {
    if (n < 1) {
      const fault: Fault = { code: n }
      throw fault
    }
    this.n = n
  }
  get next(): number { return this.n + 1 }
}
/** The translator refuses the constructor, for `includes` on a tuple, and not the member. */
export class Tupled {
  readonly has: boolean
  constructor(a: readonly [number, string], b: string) { this.has = a.includes(b) }
  get hasIt(): boolean { return this.has }
}
/** For the other modules `Named` is the class below, and this one has no name. */
export default class Named {
  readonly n: number
  constructor(n: number) { this.n = n }
  get next(): number { return this.n + 1 }
}
class Other {
  readonly n: number
  constructor(n: number) { this.n = n }
  get next(): number { return this.n + 2 }
}
export { Other as Named }
/** No constructor of its own: it takes that of `Range`, and its initialiser reads a field of the base. */
export class Spread extends Range {
  readonly by = this.high - this.low
  isWide(n: number): boolean { return this.by > n }
}
/** Nothing gives the fields a value: the object is made by filling them. */
export class Bare {
  readonly left!: number
  readonly right!: number
  gap(k: number): number { return this.left - this.right + k }
}
export class BareToo extends Bare {
  readonly name!: string
  get size(): number { return this.name.length + this.left }
}
/** An interface merges with it, so its source alone does not say what its objects hold. */
export class Merged { readonly n!: number; next(): number { return this.n + 1 } }
export interface Merged { readonly n: number }
/** The front end refuses the constructor, for the method that it calls. */
export class Called { readonly n: number; constructor() { this.n = this.kind() } kind(): number { return 1 } }
