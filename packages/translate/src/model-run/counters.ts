import type { Walk } from "@ts-lean/tsir"
import { pushAll } from "@ts-lean/tsir"
import { utf8Length } from "../print.ts"
import { BIND_COST, DIGIT_COST, ELEMENT_COST, KEY_COST, KIND_DEPTH, NUMBER_KEY_COST, PARSE_COST, READ_DEPTH, reference, SETTLED, TEST_DEPTH, TEXT_KEY_COST, unfolding } from "./costs.ts"
import type { Nesting } from "./costs.ts"
import { toJsString } from "./numbers.ts"
import type { Num } from "./numbers.ts"
import { Fail, TooDear } from "./stops.ts"
import { isMap, isNil, isNum, NOTHING, sharedPrefix, textsOf, truthy, UNSEEDED } from "./values.ts"
import type { Arr, Held, MapV, SetV, Value } from "./values.ts"

/** What Lean's kernel spends on a run (`costs.ts`), counted as the run goes. */

/** The steps of comparing the key `k` with another, beside the units the two share. */
export const keyCost = (k: Value): number => (isNum(k) ? NUMBER_KEY_COST : TEXT_KEY_COST)

/** The texts that the runs of a program read, and what each concatenation joins. The literals among them are written in the pieces that
 * {@link unfolding} counts (`model-run.ts#literalTerm`); the budget of each run bounds how many there are. */
export class ReadTexts {
  readonly #read = new Set<string>()
  readonly #joins = new Map<string, string[]>()

  has(text: string): boolean {
    return this.#read.has(text)
  }

  /** `text` is read, so each text that it is joined from is. */
  add(text: string): void {
    const open = [text]
    for (let one = open.pop(); one !== undefined; one = open.pop()) {
      if (this.#read.has(one)) continue
      this.#read.add(one)
      pushAll(open, this.#joins.get(one) ?? [])
    }
  }

  /** `text` is `left + right`, in some run; another one can have read it before. */
  joins(text: string, left: string, right: string): void {
    const parts = this.#joins.get(text)
    if (parts === undefined) this.#joins.set(text, [left, right])
    else parts.push(left, right)
    if (!this.has(text)) return
    this.add(left)
    this.add(right)
  }
}

/** What the kernel takes for a run: how deep it nests, its steps, those of them over texts, and what is put off on the value in hand. */
export class Counters {
  /** Of all runs of the program. */
  readonly texts: ReadTexts
  peak = 0
  work = 0
  text = 0
  /** How deep the operations put off on the value evaluated last nest. */
  deferred = 0
  /** How deep the constant the value evaluated last is nests in its own run, or 0 ({@link Held.unread}). */
  unread = 0
  /** What reading a text the run has concatenated takes, by the text: what its parts take, and the units each concatenation copies. */
  joined = new Map<string, number>()
  /** The constants, the maps and sets by their keys, and the lists by their length, that the run has counted: the kernel evaluates
   * each once. */
  counted = new Set<unknown>()

  constructor(texts: ReadTexts) {
    this.texts = texts
  }

  /** The kernel takes `steps`. */
  spend(steps: number): void {
    this.work += steps
    if (this.work > reference.workBudget) throw new TooDear()
  }

  note(depth: number): void {
    if (depth > this.peak) this.peak = depth
    if (depth > reference.depthBudget) throw new Fail(`its evaluation nests more than ${reference.depthBudget} steps deep, the most the translator leaves to Lean's kernel`)
  }

  /** One more operation, of depth `depth`, is put off on the value in hand. */
  defer(depth: Nesting): void {
    this.within()
    this.deferred = depth === SETTLED ? 0 : this.deferred + depth
  }

  /** The value in hand holds the constant it was, which is evaluated at the bottom of it. */
  within(): void {
    this.deferred = Math.max(this.deferred, this.unread)
    this.unread = 0
  }

  /** The value in hand is `held`. */
  hold(held: Held): void {
    this.deferred = held.deferred
    this.unread = held.unread
  }

  /** What `walk` answers, and how deep the kernel nests on it; the value in hand stays the one before. */
  *apart<T>(walk: Walk<T>): Walk<readonly [T, Held]> {
    const before = this.held()
    this.hold(NOTHING)
    const v = yield* walk
    const own = this.held()
    this.hold(before)
    return [v, own]
  }

  held(): Held {
    return { deferred: this.deferred, unread: this.unread }
  }

  /* An operation that depends on what a text is says so here; one that only passes a text on (a field, an element, an argument, a
   * part of a concatenation) does not, and Lean leaves it unevaluated. */

  /** The run reads the text `v`, if it is one. */
  read(v: Value): void {
    if (typeof v !== "string") return
    this.reads(this.costOf(v))
    this.texts.add(v)
  }

  /** The kernel takes `steps` over texts. */
  reads(steps: number): void {
    this.text += steps
    this.spend(steps)
  }

  /** What the kernel takes to read `text`, a literal or a concatenation of the run. */
  costOf(text: string): number {
    return this.joined.get(text) ?? unfolding(utf8Length(text))
  }

  /** `left + right`: `JsString.append` copies the units of `left`, once each time the result is read. */
  join(left: string, right: string): string {
    const text = left + right
    this.copies(text, this.costOf(left) + this.costOf(right) + left.length)
    this.texts.joins(text, left, right)
    return text
  }

  /** Reading `text` takes `steps`. One text built in two ways, or that is a literal elsewhere, takes the longer. */
  copies(text: string, steps: number): void {
    this.joined.set(text, Math.max(steps, this.costOf(text)))
  }

  /** `JsString.splitGo`: the search of `sep`, which is not empty, for at most `limit` pieces of `text`. It is compared at each
   * position up to the last match wanted, and goes on after a match. */
  searches(text: string, sep: string, limit: number): void {
    let left = limit
    for (let at = 0; at < text.length && left > 0;) {
      const shared = sharedPrefix(text, sep, at)
      this.reads(shared + 1)
      if (shared === sep.length) {
        at += shared
        left--
      } else at++
    }
  }

  /** The run tests the truth of `v`: of a text, its length; of a number, its kind. */
  test(v: Value): boolean {
    this.read(v)
    this.defer(typeof v === "string" ? READ_DEPTH : isNum(v) ? KIND_DEPTH : typeof v === "boolean" ? 0 : TEST_DEPTH)
    return truthy(v)
  }

  /** The run compares `a` and `b`: with a nil on either side, no text is read. */
  compares(a: Value, b: Value): void {
    if (isNil(a) || isNil(b)) return
    for (const text of [...textsOf(a), ...textsOf(b)]) this.read(text)
  }

  /** The run reads the map or the set `held`, for its entry of the key `sought` when there is one. Lean builds the carrier whole
   * first, whichever entry answers, comparing each key with those before it: a lone key is read only to be compared with `sought`,
   * or where the names of a plain object are listed (`plain`), each told from an array index. */
  keyed(held: MapV | SetV, sought?: Value, plain = false): void {
    const { texts, compares, shared } = held.seeded ?? UNSEEDED
    const keys = isMap(held) ? held.e.map(([k]) => k) : held.a
    if (sought !== undefined) this.spend(keys.length * keyCost(sought))
    if (texts.length === 0 || (texts.length === 1 && sought === undefined && !plain)) return
    if (!this.counted.has(held)) {
      this.counted.add(held)
      for (const text of texts) this.read(text)
      this.reads(shared)
      this.spend(compares)
    }
    if (typeof sought !== "string") return
    this.read(sought)
    for (const key of keys) if (typeof key === "string") this.reads(KEY_COST * sharedPrefix(key, sought))
  }

  /** The text `s` is read as a number. */
  parsed(s: string): void {
    this.read(s)
    this.spend(PARSE_COST * s.length)
  }

  /** The number `n` is written as a text (`JsNum.toJsString`). */
  written(n: Num, what: string): string {
    const digits = toJsString(n, what)
    this.spend(DIGIT_COST * digits.length)
    return digits
  }

  /** `n` elements of a list are gone through. */
  walk(n: number): void {
    this.spend(ELEMENT_COST * n)
  }

  /** The run reads how long the list `xs` is: Lean counts it once. */
  sized(xs: Arr): void {
    if (!this.counted.has(xs)) this.walk(xs.a.length)
    this.counted.add(xs)
  }

  /** One monadic operation. */
  bind(): void {
    this.spend(BIND_COST)
  }
}
