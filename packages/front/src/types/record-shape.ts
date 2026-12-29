import type { TsirField, TsirType } from "@ts-lean/tsir"
import { typeKey } from "@ts-lean/tsir"

/* When two records are one by their fields: the key the mapper's index of records and its comparisons share. */

const shapeKey = (type: TsirType): string => typeKey(type, true)

/** Structural type equality for shape matching. `readonly` is not part of a
 * TypeScript type's identity for assignability (a `T[]` flows into a
 * `ReadonlyArray<T>` and back through a read), and Lean's `List` is the same
 * carrier either way, so it is ignored (as in the translator's shapes). */
export const sameType = (a: TsirType, b: TsirType): boolean => shapeKey(a) === shapeKey(b)

/** A record's fields as one key: name, optionality, marker and `shapeKey` of each, in name order. Two field lists with unique
 * names have the same signature exactly when each field of one has a field of the other of the same name and `sameField`
 * (what `namedRecordOf` matches), so the signature selects its candidates. */
export function fieldSignature(fields: readonly TsirField[]): string {
  const keyed = fields.map((f) => [f.name, f.optional, f.admitsUndefined === true, shapeKey(f.type)] as const)
  keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify(keyed)
}
