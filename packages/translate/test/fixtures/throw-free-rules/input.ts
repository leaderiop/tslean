import { Effect } from "effect"

/** T-P6-573: a function for each rule by which a function "throws nothing". `RULES` in `packages/front/test/support/throw-rules.ts` says which rule each one is for. */

export function twice(n: number): number { return n + n }

// The rows of the library
export function wellFormed(s: string): string { return s.toWellFormed() }
export function order(s: string, t: string): number { return s.localeCompare(t) }
export function fromTheRight(xs: readonly number[]): number { return xs.reduceRight((sum, x) => sum - x, 0) }
export function threeDigits(n: number): string { return n.toPrecision(3) }
export function normal(s: string): string { return s.normalize("NFC") }
export function padded(s: string): string { return s.padEnd(6, "-") }
export function letters(s: string): number { return Array.from(s).length }
export function between(n: number): string { return String.raw({ raw: ["a", "b"] }, n) }
export function joined(xs: readonly number[]): string { return xs.join("-") }
export function moved(xs: readonly number[]): number { return [...xs].copyWithin(0, 1).length }

// The kinds of argument
/** With a model by itself `search`, `split`, `sort` and their like are forms; these have none. */
export function replaced(s: string, part: string): string { return s.replaceAll(part, "b") }
export function parted(s: string): number { return s.split(s.length > 2 ? /a/ : /b/).length }
export function sorted(xs: readonly (number | undefined)[]): number { return xs.toSorted((a, b) => (a ?? 0) - (b ?? 0)).length }
export function within(xs: readonly number[], ys: readonly number[]): boolean { return new Set(xs).isSubsetOf(new Set(ys)) }
export function withinKeys(xs: readonly number[], n: number): boolean { return new Set(xs).isSubsetOf(new Map([[n, n]])) }
export function frozenList(n: number): number { return Object.freeze([n]).length }
export function frozenRecord(n: number): number { return Object.freeze({ n }).n }

// A form with a model, and a package
export function larger(n: number, m: number): number { return Math.max(n, m) }
export function succeeds(n: number): Effect.Effect<number> { return Effect.succeed(n) }

// Functions
const pick = twice
const table = { run: twice }
export function twiceTwice(n: number): number { return twice(twice(n)) }
export function chosen(n: number): number { return pick(n) }
export function byLocal(n: number): number {
  const more = (x: number): number => x + 1
  return more(n)
}
export function eachTwice(xs: readonly number[]): readonly number[] { return xs.map(twice) }
export function fromTable(n: number): number { const run = table.run; return run(n) }
