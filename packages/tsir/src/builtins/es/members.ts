import type { BuiltinFacts, RowSeed } from "../catalogue.ts"
import type { Placement } from "../ref.ts"

/** One run of lib members of a canonical owner that share an ECMA-262 clause. */
export interface MemberGroup {
  readonly owner: string
  readonly placement: Placement
  /** The clause that defines these members (clause title included, so a reader can check it). */
  readonly spec: string
  /** Space-separated member names. */
  readonly names: string
  readonly family?: "TypedArray" | "Iterator"
  /** Facts every member of the group carries beyond the conservative decision tree. */
  readonly facts?: Partial<BuiltinFacts>
}

/** `valueOf` hands back the receiver itself (`Object.prototype.valueOf`, ECMA-262 §20.1.3.7, which records,
 * typed arrays and `Date` inherit or wrap; a primitive wrapper hands back a primitive, whose static type
 * carries no reference): the result IS the receiver, exactly as a returns-operand writer's result is its
 * operand (D-09 `is`: "`valueOf` and a returns-operand mutator are their operand"). Unlike a writer it
 * writes nothing, so `result.k === "operand"` does not imply `writes` (T-BLT-02; T-BLT-04 had `view`,
 * which value-sources cannot tell from a live iterator and which dropped the identity). */
export const VALUE_OF_OPERAND: Partial<BuiltinFacts> = { result: { k: "operand", operand: "receiver" } }

const keyOf = (owner: string, placement: Placement, member: string): string => `${owner}#${placement}#${member}`

/** The rows of an area file: its explicit rows (the members that carry a modelled
 * call form, or an explicit fact override), then one classified row for every
 * other lib member of the group lists. A group member an explicit row already
 * names is skipped (never a duplicate), and a name listed twice is an error.
 *
 * A generated row carries empty `facts`: `builtinRow` completes it with the
 * conservative decision tree, so listing a member here is the explicit decision
 * "this lib member has been looked at"; `builtins-lib.test.ts` (T-BLT-04) is
 * what fails when a lib member is not listed, or a listed one is not in the
 * lib, or a classified fact contradicts another. */
export function classified(explicit: readonly RowSeed[], groups: readonly MemberGroup[]): RowSeed[] {
  const seen = new Set(explicit.map((row) => keyOf(row.owner, row.placement, row.member)))
  const rows: RowSeed[] = [...explicit]
  for (const group of groups) {
    for (const member of group.names.split(/\s+/).filter((name) => name !== "")) {
      const key = keyOf(group.owner, group.placement, member)
      if (seen.has(key)) continue
      seen.add(key)
      rows.push({ owner: group.owner, member, placement: group.placement, ...(group.family !== undefined ? { family: group.family } : {}), facts: group.facts ?? {}, spec: group.spec })
    }
  }
  return rows
}

/** The callback and fold shapes the array-likes share (`Array`, the typed arrays): ECMA-262 §23.1.3
 * (`map`, `filter`, `find*`, `some`, `every`, `forEach`), §23.1.3.24 (`reduce`) and §23.1.3.30 (`sort`).
 * The fold's CALLBACK is argument 0; its SEED is argument 1 and is a value flow, never a callback. */
export const ELEMENT_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 0, params: ["element", "index", "receiver"], result: null }] }
export const MAP_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 0, params: ["element", "index", "receiver"], result: "resultElement" }] }
export const REDUCE_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 0, params: ["accumulator", "element", "index", "receiver"], result: "accumulator" }] }
/** `groupBy(items, keySelector)`: `keySelector(element, index)` names the group; its result is a key, not a stored element. */
export const GROUP_BY_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 1, params: ["element", "index"], result: null }] }
export const SORT_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 0, params: ["element", "element"], result: null }] }
/** `Array.from(items, mapfn)` / `TypedArray.from(items, mapfn)`: `mapfn(element, index)` builds the result's elements. */
export const FROM_CALLBACK: Partial<BuiltinFacts> = { callbacks: [{ arg: 1, params: ["element", "index"], result: "resultElement" }] }
/** A built-in that can throw on the arguments it validates (a `RangeError` for a bad length or code
 * point, a `TypeError` for a Symbol): the constructors and the static factories of the owners whose
 * instance members are non-retaining reads. `canonicalOwner` merges `ArrayConstructor` into `Array`,
 * so the instance classification of the owner would otherwise reach them; the lib test (per SPELLED
 * owner) pins the old `THROWING_READS` entries of the `*Constructor` interfaces. */
export const THROWS_ALWAYS: Partial<BuiltinFacts> = { throws: { k: "always" } }
