import { isUnknownType, recordOf } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver, isDateValueType } from "@ts-lean/tsir/builtins"
import { answering, arg, declsOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { binop, ident, paren, proj, raw } from "../leandoc.ts"
import { jsStringTerm } from "../print.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { hasDateMember, hasRecordMember, typeofAsFnName, typeofFnName, typeofUnionOf } from "../typeof-unions.ts"
import { constantsOf, tagFnName, unionOf } from "../unions.ts"
import { heldType } from "./claims.ts"
import { presentType, tupleOf } from "./declared-types.ts"
import { testedCarrier } from "./fallible.ts"
import { refuseField, requireProperty } from "./held.ts"
import { emitOperand } from "./operand.ts"
import { emitOptionTag, libraryTag, optionRecordTag, optionTagFn, storedUnionTag, tagFieldComparison } from "./tag-reads.ts"
import { optionTest } from "./truthiness.ts"

/* `typeof`, `instanceof`, `Array.isArray` and the tests of a tag or a nil. */

/** A run-time type test. */
export function emitTypeTest(expr: Extract<TsirExpr, { readonly k: "typeTest" }>, ctx: DeclarationScope): Emission {
  if (expr.op === "tagEq") {
    const wanted = String(expr.value ?? "")
    const literal = raw(jsStringTerm(wanted))
    // `_tag` is a plain field of a union another field discriminates (`kind`), or of the record a value claimed to be a
    // variant is stored as (T-P6-223): the field is read and compared (T-P6-158).
    const compared = tagFieldComparison(expr, wanted, ctx)
    if (compared !== undefined) return ctx.emit.expr(compared, ctx)
    // Narrowed from a place stored at the union, to one variant or to some (T-P6-164): the tag of the value stored
    // there is compared (T-P6-145).
    const storedTag = expr.arg.type.k === "option" ? undefined : storedUnionTag(expr.arg, "_tag", ctx)
    if (storedTag !== undefined) return { bindings: storedTag.bindings, doc: paren(binop("==", storedTag.doc, literal)) }
    const union = unionOf(expr.arg.type, declsOf(ctx))
    if (union !== undefined) {
      const subject = ctx.emit.expr(expr.arg, ctx)
      return { bindings: subject.bindings, doc: paren(binop("==", raw(`(${tagFnName(ctx.lean, union)} ${arg(subject.doc)})`), literal)) }
    }
    // An option of a union (`u?._tag === "Ok"` on `U | undefined`, T-P2-81): an absent `u` has the tag `undefined`,
    // never equal to a tag literal (ECMA-262 §7.2.15), so the test holds only on a present value of that variant.
    const optionTag = optionTagFn(expr.arg.type, "_tag", ctx) ?? optionRecordTag(expr.arg.type, ctx)
    if (optionTag !== undefined) {
      const tag = emitOptionTag(optionTag, expr.arg, ctx)
      return { bindings: tag.bindings, doc: paren(binop("==", tag.doc, raw(`(some ${arg(literal)})`))) }
    }
    // Any other value of a record that leaves its tag out: the answer is static, once the value is evaluated.
    const constant = constantsOf(expr.arg.type, declsOf(ctx)).get("_tag")
    if (constant !== undefined) return { bindings: ctx.emit.expr(expr.arg, ctx).bindings, doc: ident(constant === wanted ? "true" : "false") }
    if (tupleOf(expr.arg.type, ctx) !== undefined) return refuse("TSL-E500", "a `_tag` test of a tuple has no emission (a tuple is a product, not a record)")
    // A plain record with a `_tag` field: an ordinary string comparison. One without it is claimed to have it (T-P6-225).
    const library = libraryTag(expr.arg, "_tag", ctx)
    if (library !== undefined) return { bindings: library.bindings, doc: paren(binop("==", library.doc, literal)) }
    const present = presentType(expr.arg.type, ctx)
    const tagged = recordOf(present, declsOf(ctx))
    if (tagged !== undefined && !tagged.fields.some((f) => f.name === "_tag")) refuseField("_tag", expr.arg.type, ctx)
    // No other value has one, whatever is claimed of it (T-P6-267).
    requireProperty(present, "_tag", ctx)
    const subject = ctx.emit.expr(expr.arg, ctx)
    return { bindings: subject.bindings, doc: paren(binop("==", proj(subject.doc, "_tag"), literal)) }
  }
  // A test of a value whose union the checker narrowed (`typeof x` after an earlier `typeof` test) reads the constructor
  // the value has in the union that holds it: the declared one while it may still be absent (`heldType`, T-P6-97).
  // A present value a type predicate falsely claimed to be a nil is a model failure, not the nil's answer (T-P6-179).
  // `instanceof` is not among the tests of the carrier read at `{}` (T-P6-175, T-P6-198): it keeps its refusal.
  const tested = expr.op === "instanceof" ? expr.arg : testedCarrier(expr.arg, ctx)
  const a = emitOperand(tested, ctx, { held: true })
  const held = heldType(expr.arg, ctx)
  // A test of an `unknown` value (T-P0-45) inspects the carrier `TsLean.Unknown` at run time: `typeof x` is its
  // `typeOf` (ECMA-262 §13.5.3, total over the carrier), the others its constructor predicates.
  if (isUnknownType(tested.type)) {
    if (expr.op === "typeof") {
      const tag = `(TsLean.Unknown.typeOf ${arg(a.doc)})`
      return { bindings: a.bindings, doc: expr.value === null ? raw(tag) : paren(binop("==", raw(tag), raw(jsStringTerm(expr.value)))) }
    }
    if (expr.op === "isArray" || expr.op === "isNull" || expr.op === "isUndef") {
      return { bindings: a.bindings, doc: raw(`(TsLean.Unknown.${expr.op} ${arg(a.doc)})`) }
    }
  }
  // `typeof x` of a union of primitive members is its constructor's tag (`Sum_X.tsTypeof`, T-P6-08): the value of
  // `typeof x` itself, and `typeof x === "…"` a comparison of it with the literal.
  if (expr.op === "typeof") {
    const tag = typeofTerm(held, arg(a.doc), ctx)
    if (tag !== undefined && expr.value === null) return answering(expr.arg, a, { bindings: a.bindings, doc: raw(tag) }, ctx)
    // Of the type the operand is held at: narrowed to one kind (`x: string | null`), a type predicate may have claimed it
    // falsely, and the value still has its own constructor (T-P6-179).
    if (tag !== undefined && typeofUnionOperand(held, ctx)) {
      return { bindings: a.bindings, doc: paren(binop("==", raw(tag), raw(jsStringTerm(String(expr.value))))) }
    }
  }
  // `Array.isArray(x)` of a union with an array member (`string | string[]`, T-P6-22): the member of tag `object`.
  if (expr.op === "isArray") {
    const test = unionIsArrayTerm(held, arg(a.doc), ctx)
    if (test !== undefined) return { bindings: a.bindings, doc: raw(test) }
  }
  // `x instanceof Date` (`tsir/0.17`, T-P6-57): decided by the operand's type, or the union's `Date` constructor.
  if (expr.op === "instanceof") {
    const test = instanceofDateTerm(held, arg(a.doc), ctx)
    return test === undefined ? refuse("TSL-E500", `\`instanceof ${String(expr.value)}\` on a \`${held.k}\` value that holds no \`Date\` has no emission`) : { bindings: a.bindings, doc: raw(test) }
  }
  // `typeof x === "…"` on a statically-typed operand is decided by the type the value is held at
  // (ECMA-262 §13.5.3): an option is its absent value's tag (`undefined`
  // for `undef`, `object` for `null`) when `none`, its payload's tag when
  // `some`. `null` and `undefined` therefore answer differently.
  // `isUndef` / `isNull` / `isArray` (`Array.isArray`, ECMA-262 §7.2.2) are decided the same way (T-P2-36): an
  // option's absent value is its own `undefined` or `null` and never an array, its payload answers when present.
  const decided =
    expr.op === "typeof" ? (typeof expr.value === "string" ? typeofDecision(held, expr.value, ctx) : undefined)
    : expr.op === "isUndef" || expr.op === "isNull" || expr.op === "isArray" ? typeTestDecision(expr.op, held, ctx)
    : undefined
  if (decided !== undefined) {
    if (decided === "none" || decided === "some") {
      const test = `(${arg(a.doc)}).isNone`
      return { bindings: a.bindings, doc: raw(decided === "none" ? test : `(!${test})`) }
    }
    return answering(expr.arg, a, { bindings: a.bindings, doc: ident(decided ? "true" : "false") }, ctx)
  }
  // A runtime type test the static type does not decide (an operand of an
  // opaque or library type, or an option of one) would need a dynamic
  // value representation the typed carriers do not have.
  return refuse("TSL-E500", `the type test \`${expr.op}${expr.value === null ? "" : ` ${JSON.stringify(expr.value)}`}\` on a \`${held.k}\` value is not decided by its static type`)
}

/** The `typeof` tag a value of `type` always has, when the type fixes it. */
function typeofTag(type: TsirType, ctx: DeclarationScope): string | undefined {
  switch (type.k) {
    case "num": return "number"
    case "str": return "string"
    case "bool": return "boolean"
    case "bigint": return "bigint"
    case "undef": return "undefined"
    case "null": return "object"
    case "lit": return typeof type.value
    case "array": case "tuple": case "map": case "set": return "object"
    case "fn": return "function"
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      return decl === undefined ? undefined : decl.k === "enum" ? "string" : decl.k === "record" || decl.k === "union" ? "object" : undefined
    }
    default: return undefined
  }
}

/** Does the operand's type hold a union of primitive members (alone, or as an option's payload)? */
function typeofUnionOperand(type: TsirType, ctx: DeclarationScope): boolean {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  return typeofUnionOf(resolved.k === "option" ? resolved.some : resolved, declsOf(ctx)) !== undefined
}

/** The Lean `JsString` term of `typeof term` for a value of `type` (ECMA-262 §13.5.3), or `undefined` when the type
 * does not fix it: a union of primitive members is its constructor's tag (`Sum_X.tsTypeof`, T-P6-08), any other type
 * with a fixed tag is that tag, and an option is its absent value's tag when `none` (`undefined`, or `object` for
 * `null`), its payload's when `some`. */
function typeofTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  const of = (t: TsirType, x: string): string | undefined => {
    const union = typeofUnionOf(t, declsOf(ctx))
    if (union !== undefined) return `(${typeofFnName(ctx.lean, union)} ${x})`
    const tag = typeofTag(declResolver(declsOf(ctx)).resolve(t), ctx)
    return tag === undefined ? undefined : jsStringTerm(tag)
  }
  if (resolved.k !== "option") return of(resolved, term)
  if (resolved.none === "both") return undefined
  // A fresh binder (T-P2-116), as every other binder of an option's payload.
  const payload = ctx.names.fresh("present")
  const some = of(resolved.some, payload)
  if (some === undefined) return undefined
  return `(match ${term} with | some ${payload} => ${some} | none => ${jsStringTerm(resolved.none === "undef" ? "undefined" : "object")})`
}

/** The Lean `Bool` term of `Array.isArray(term)` (ECMA-262 §23.1.2.2) for a value of a union of primitive members, or
 * of an option of one (T-P6-22): the value is an array exactly when it holds the union's array member, the only member
 * of tag `object` (`tsir/0.16`); an absent value (`undefined` or `null`) is none. A union without an array member
 * answers `false`: from its constructor alone, or because its object members are a `Date` (T-P6-57) and a record (T-P6-108,
 * whose located reliance the front end records: a value typed as the record is no array, EL-COMP-007 §6). `undefined` when the type holds no such union, or is the option of both
 * nils (refused by the caller, as for any type). */
function unionIsArrayTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  if (resolved.k === "option" && resolved.none === "both") return undefined
  const union = typeofUnionOf(resolved.k === "option" ? resolved.some : resolved, declsOf(ctx))
  if (union === undefined) return undefined
  if (hasDateMember(union, declsOf(ctx)) || hasRecordMember(union, declsOf(ctx))) return "false"
  const test = (x: string): string => `(${typeofFnName(ctx.lean, union)} ${x} == ${jsStringTerm("object")})`
  if (resolved.k !== "option") return test(term)
  // A fresh binder (T-P2-116), as in `typeofTerm`.
  const payload = ctx.names.fresh("present")
  return `(match ${term} with | some ${payload} => ${test(payload)} | none => false)`
}

/** The Lean `Bool` term of `term instanceof Date` (ECMA-262 §13.10.2, §7.3.21; T-P6-57) for a value typed `Date`, a value
 * of a union of primitive members and a `Date` (`string | Date`), or an option of one (of either nil, or of both). A
 * value typed `Date` has %Date.prototype% on its prototype chain (realm assumption 7, the test's located reliance); a
 * primitive, `undefined` and `null` are no objects (§7.3.21 step 3). So the test is that of the union's `.object`
 * constructor, its only `Date`; a union that also has a record member (T-P6-108) answers `"object"` to `typeof` for both, so
 * the constructor itself is tested. `undefined` when the type holds no `Date`. */
function instanceofDateTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const decls = declsOf(ctx)
  const resolved = declResolver(decls).resolve(type)
  const held = resolved.k === "option" ? declResolver(decls).resolve(resolved.some) : resolved
  const union = typeofUnionOf(held, decls)
  if (union === undefined ? !isDateValueType(held) : !hasDateMember(union, decls)) return undefined
  const test = (x: string): string =>
    union === undefined ? "true"
    : hasRecordMember(union, decls) ? `(${typeofAsFnName(ctx.lean, union, "object")} ${x}).isSome`
    : `(${typeofFnName(ctx.lean, union)} ${x} == ${jsStringTerm("object")})`
  if (resolved.k !== "option") return test(term)
  const option = resolved.none === "both" ? `(TsLean.Nilable.val? ${term})` : term
  const present = union === undefined ? "_" : ctx.names.fresh("present")
  return optionTest(option, present, resolved.some, test(present), ctx)
}

/** `typeof x === wanted` decided by the static type of `x`: a boolean when the
 * answer is constant, `"none"`/`"some"` when it is exactly "x is absent"/"x is
 * present", `undefined` when the type does not fix the tags. */
function typeofDecision(type: TsirType, wanted: string, ctx: DeclarationScope): boolean | "none" | "some" | undefined {
  if (type.k !== "option") {
    const tag = typeofTag(type, ctx)
    return tag === undefined ? undefined : tag === wanted
  }
  if (type.none === "both") return undefined
  const noneTag = type.none === "undef" ? "undefined" : "object"
  const someTag = typeofTag(type.some, ctx)
  if (someTag === undefined) return undefined
  const noneHit = noneTag === wanted
  const someHit = someTag === wanted
  return noneHit && someHit ? true : !noneHit && !someHit ? false : noneHit ? "none" : "some"
}

/** `isUndef` / `isNull` / `isArray` of a value of `type`, decided by the type as {@link typeofDecision} decides `typeof`:
 * a boolean when the answer is constant, `"none"`/`"some"` when it is exactly "absent"/"present", `undefined` when the
 * type does not fix it (an opaque or library type, alone or in an option). */
function typeTestDecision(op: "isUndef" | "isNull" | "isArray", type: TsirType, ctx: DeclarationScope): boolean | "none" | "some" | undefined {
  /** The answer for a value of a non-option type: a list (array, tuple) is an array, `undefined`/`void` is
   * `undefined`, `null` is `null`; a union of kinds is no nil, and every other type whose `typeof` is fixed is none of them. */
  const hit = (t: TsirType): boolean | undefined => {
    if (op === "isArray" && (t.k === "array" || t.k === "tuple")) return true
    if (op === "isUndef" && t.k === "undef") return true
    if (op === "isNull" && t.k === "null") return true
    if (op !== "isArray" && typeofUnionOf(t, declsOf(ctx)) !== undefined) return false
    return typeofTag(t, ctx) === undefined ? undefined : false
  }
  if (type.k !== "option") return hit(type)
  // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): left undecided, so the runtime test is refused (`TSL-E500`).
  if (type.none === "both") return undefined
  const noneHit = op === "isUndef" ? type.none === "undef" : op === "isNull" ? type.none === "null" : false
  const someHit = hit(type.some)
  if (someHit === undefined) return undefined
  return noneHit && someHit ? true : !noneHit && !someHit ? false : noneHit ? "none" : "some"
}
