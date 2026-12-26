import { fieldValueType, indexedElementOf, isUnknownType, recordOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { isNilType, isOptionType } from "../types.ts"
import { unionOf, variantOf } from "../unions.ts"
import type { Run } from "./run.ts"
import type { Scope } from "./values.ts"

/** The type a place is stored at, which a read may be narrowed from. */

/** `obj`, the receiver of a read of its field `name`, read at the record its place is stored as when a type predicate claims it is
 * another (`expr.ts#storedReceiver`, T-P6-197): a claim about another field is not checked. */
export function receiver(run: Run, obj: TsirExpr, name: string, scope: Scope): TsirExpr {
  const stored = storedType(run, obj, scope)
  const from = stored === undefined ? undefined : present(run, stored)
  const decls = run.program.facts.types
  if (from === undefined || recordOf(obj.type, decls) === undefined || recordOf(from, decls)?.fields.some((f) => f.name === name) !== true) return obj
  return { ...obj, type: from }
}

/** The tag of `union` the record `type` stands for (`expr.ts#variantNarrowing`, `convert.ts#tagOfRecord`): its own as a variant,
 * of a union told apart by the same field, else the one it holds in that field. */
export function tagOf(run: Run, type: TsirType, union: NonNullable<ReturnType<typeof unionOf>>): string | boolean | undefined {
  const own = variantOf(type, run.program.facts.types)
  return own?.union.tagField === union.tagField ? own.tag : tagHeld(run, type, union.tagField)
}

/** The tag the record `type` holds in its field `name` (`expr.ts#heldTag`). */
export function tagHeld(run: Run, type: TsirType, name: string): string | boolean | undefined {
  const held = recordOf(type, run.program.facts.types)?.fields.find((f) => f.name === name)?.type
  return held?.k === "lit" && (typeof held.value === "string" || typeof held.value === "boolean") ? held.value : undefined
}

/** Is a nil a value of `type`? Of an option, of a nil and of the `unknown` carrier, which holds both, and of no other type. */
export function takesNil(run: Run, type: TsirType): boolean {
  const resolved = run.types.resolve(type)
  return isOptionType(resolved) || isNilType(resolved) || isUnknownType(resolved)
}

/** `type` without its nils, aliases followed. */
export function present(run: Run, type: TsirType): TsirType {
  const resolved = run.types.resolve(type)
  return resolved.k === "option" ? run.types.resolve(resolved.some) : resolved
}

/** The declared type of the place `e` reads (`expr.ts#storedType`): a local, a constant, a record field, a tuple member or an
 * array element; `undefined` for any other expression. */
export function storedType(run: Run, e: TsirExpr, scope: Scope): TsirType | undefined {
  const decls = run.program.facts.types
  if (e.k === "var") return String(e.ref).startsWith("l:") ? scope.find(String(e.ref))?.t : run.program.facts.constants.get(String(e.ref))
  if (e.k === "field") {
    const field = recordOf(present(run, receiver(run, e.obj, e.name, scope).type), decls)?.fields.find((f) => f.name === e.name)
    return field === undefined ? undefined : fieldValueType(field)
  }
  if (e.k !== "index") return undefined
  const list = present(run, e.arr.type)
  if (list.k === "tuple") return e.index.k === "lit" && typeof e.index.value === "number" ? list.elems[e.index.value] : undefined
  return indexedElementOf(e.arr.type, decls)
}
