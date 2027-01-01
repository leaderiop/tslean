/** Own keys that the model does not hold (T-P6-839; EL-COMP-007 §10).
 *
 * `TsLean.Unknown` holds a list as its elements and an object as the keys that `Object.keys` gives. Node has values with more:
 * `"a".match(/a/)` is a list with the further keys `index`, `input` and `groups`, and `Object.defineProperty({}, "k", { value: 2 })` has a
 * key that is hidden. `Object.keys`, `Object.values` and `Object.hasOwn` tell them from the values that the model holds. So does `in`, but the model stops at
 * the `in` of a list, and of an object it is the matter of `a:prototype.*`.
 *
 * What the PROGRAM makes is refused where it can get to such a question: a match. It makes no other such value (the rows of
 * `own-keys.test.ts`). Read by index, by `length` or with a method of lists, a match is as good as any list, and so is `[...m]`.
 *
 * What comes from OUTSIDE is assumed: one located `external` entry for each value that can get to such a question,
 * `a:own-keys.<declaration>.<n>`. A hidden key that an `in` or a read by key asks for is in the entry `a:prototype.*`
 * of the same value.
 *
 * The ways are those of `no-prototype.ts`: too many of them, never too few. */
import type { Assumption, TsirProgram } from "@ts-lean/tsir"
import type { LateRefusal } from "./diagnostics.ts"
import { entriesOf, hidden, Ways } from "./no-prototype.ts"

/** The id prefix of the entry of a value from outside whose own keys can be asked. */
export const OWN_KEYS_PREFIX = "a:own-keys."

const NAMES = [["keys", "`Object.keys`"], ["values", "`Object.values`"], ["hasOwn", "`Object.hasOwn`"]] as const
type Asked = ReturnType<Ways["asked"]>
const placesOf = (asked: Asked): readonly string[] => NAMES.flatMap(([by, name]) => (asked[by].length === 0 ? [] : [`the ${name} at ${asked[by].join(", ")}`]))

/** The declarations of `program` that make a list with further own keys which a question about its keys can get. */
export function ownKeyRefusals(program: TsirProgram): readonly LateRefusal[] {
  const ways = new Ways(program, "lists")
  return ways.made.flatMap(({ decl, span, what, node }) => {
    const [asked] = placesOf(ways.asked(node))
    if (asked === undefined) return []
    const message = `line ${span.line}: the match that ${what} gives has the own keys \`index\`, \`input\` and \`groups\` beside its elements, which the model does not hold, and it can get to ${asked}: \`Object.keys("a".match(/a/))\` has 4 keys in Node and 1 in the model. Hand on a list of its elements, \`[...m]\`, or the one that is needed, \`m[0]\`.`
    return [{ decl, code: "TSL-E214" as const, message, span }]
  })
}

/** The assumptions of `program` about the own keys of what comes from outside it, by module path. */
export function ownKeyAssumptions(program: TsirProgram): ReadonlyMap<string, readonly Assumption[]> {
  const lists = new Ways(program, "lists", true)
  const objects = new Ways(program, "objects", true)
  /** What each value is asked: its lists, and the `Object.hasOwn` of its objects. */
  const found = new Map<string, { readonly entry: Ways["outside"][number]; lists: readonly string[]; objects: readonly string[] }>()
  const at = (entry: Ways["outside"][number]) => {
    const key = `${entry.decl} ${entry.span.start} ${entry.what}`
    const known = found.get(key) ?? { entry, lists: [], objects: [] }
    found.set(key, known)
    return known
  }
  for (const entry of lists.outside) {
    const places = placesOf(lists.asked(entry.node))
    if (places.length > 0) at(entry).lists = places
  }
  for (const entry of objects.outside) {
    const places = objects.asked(entry.node).hasOwn
    if (places.length > 0) at(entry).objects = places
  }
  return entriesOf(program, OWN_KEYS_PREFIX, [...found.values()].map(({ entry, lists: ofLists, objects: ofObjects }) => {
    const gets = ofLists.length > 0 ? ofLists.join(" and to ") : `the \`Object.hasOwn\` at ${ofObjects.join(", ")}`
    const needs = [
      ...(ofLists.length > 0 ? ["every list in it, however deep, is assumed to have no own key but its elements and `length`: a match, `\"a\".match(/a/)`, has `index`, `input` and `groups` too, and breaks every claim that rests on that"] : []),
      ...(ofObjects.length > 0 ? [`of every plain object in it, however deep, it is assumed that ${hidden("`Object.hasOwn`")}`] : []),
    ]
    return { decl: entry.decl, span: entry.span, note: `own keys of a value from outside (EL-COMP-007 §10, ASSUMED): ${entry.what} can get to ${gets}; ${needs.join("; ")}` }
  }))
}
