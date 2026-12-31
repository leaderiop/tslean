import { isUnknownType } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { builtinConstant, declResolver } from "@ts-lean/tsir/builtins"
import { answering, arg, bindMonadic, declsOf, pure } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { binop, ident, raw } from "../leandoc.ts"
import type { LeanDoc } from "../leandoc.ts"
import { TranslatorRefusal, refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTagOf, memberTags, typeofCtorName, typeofUnionOf } from "../typeof-unions.ts"
import { widening } from "./claims.ts"
import { comparedType, isNumberPayload, leanIsOption, localType, neverNullish, presentType, receiverTuple, typeName } from "./declared-types.ts"
import { isNilType } from "../types.ts"
import type { NilKind } from "./declared-types.ts"
import { testedCarrier } from "./fallible.ts"
import { optionRef } from "./narrowing.ts"
import { emitOperand } from "./operand.ts"
import { optionTagOf } from "./tag-reads.ts"
import { oneCarrier } from "./type-relations.ts"

/* `===` and `!==` (ECMA-262 §7.2.14, §7.2.15). */

/** `===` or `!==`. */
export function emitEq(expr: Extract<TsirExpr, { readonly k: "eq" }>, ctx: DeclarationScope): Emission {
  // `null` and `undefined` are different values (ECMA-262 §7.2.14), and an
  // `option`'s `none` stands for exactly one of them (`none: "undef" |
  // "null"`; a type that holds both is `TsLean.Nilable`, tested below, T-P6-56). A
  // comparison with a nil constant is therefore `isNone` only when the
  // constant is the option's own absent value; against the other one it is
  // statically false (`null === undefined`). An operand typed `null` or
  // `undefined` is that nil too, whatever its form (T-P0-45, review F9):
  // only its bindings are kept, in source order.
  const lNil = nilOperandKind(expr.l)
  const rNil = nilOperandKind(expr.r)
  // Comparing a (possibly narrowed-typed) local with a nil constant: test
  // the Lean option itself instead of unwrapping it first. A local narrowed to
  // a nil answers from its type below, so its read is checked (T-P6-191).
  const rawSide = (side: TsirExpr): Emission =>
    side.k === "var" && nilOperandKind(side) === undefined && leanIsOption(side, ctx) && widening(side, ctx) === undefined && (lNil !== undefined || rNil !== undefined)
      ? pure(raw(optionRef(String(side.ref), ctx)))
      : emitOperand(side, ctx, { held: lNil !== undefined || rNil !== undefined })
  // The other operand of a nil test, when it reads an `unknown` element or member, is the carrier (T-P6-175).
  const left = rNil === undefined ? expr.l : testedCarrier(expr.l, ctx)
  const right = lNil === undefined ? expr.r : testedCarrier(expr.r, ctx)
  const l = rawSide(left)
  const r = rawSide(right)
  const bindings = [...l.bindings, ...r.bindings]
  const truth = (same: boolean): Emission => {
    const answer: Emission = { bindings, doc: ident(same !== expr.negate ? "true" : "false") }
    return answering(expr.l, l, answering(expr.r, r, answer, ctx), ctx)
  }
  if (lNil !== undefined || rNil !== undefined) {
    if (lNil !== undefined && rNil !== undefined) return truth(lNil === rNil)
    const nil = (rNil ?? lNil) as NilKind
    const other = rNil !== undefined ? l : r
    const otherExpr = rNil !== undefined ? left : right
    // `T | null | undefined` (T-P6-56): the carrier `TsLean.Nilable` has a constructor per nil, tested on the value
    // the local holds (its declared carrier, whatever type the checker narrowed this read to).
    if (nilableCarrier(otherExpr, ctx)) {
      const test = `(TsLean.Nilable.${nil === "null" ? "isNull" : "isUndef"} ${arg(other.doc)})`
      return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
    }
    const none = optionNone(otherExpr, ctx)
    if (none !== undefined) {
      // `null | undefined`: the value that is there is the other nil (T-P6-774).
      if (none !== nil && isNilType(presentType(otherExpr.type, ctx))) return refuse("TSL-E500", `a comparison with \`${nil === "null" ? "null" : "undefined"}\` of a value that is \`null | undefined\` and nothing else has no emission`)
      if (none !== nil) return truth(false)
      const test = `(${arg(other.doc)}).isNone`
      return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
    }
    // Not an option: a value that is itself `undefined`/`null`, or a value
    // of a type that can never be nullish, decides statically.
    if (otherExpr.type.k === "undef" || otherExpr.type.k === "null") {
      return truth((otherExpr.type.k === "null" ? "null" : "undef") === nil)
    }
    if (neverNullish(otherExpr.type, ctx)) return truth(false)
    // An `unknown` value against `null` / `undefined` (T-P0-45): the carrier's own constructor test.
    if (isUnknownType(otherExpr.type)) {
      const test = `(TsLean.Unknown.${nil === "null" ? "isNull" : "isUndef"} ${arg(other.doc)})`
      return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
    }
  }
  // Any other comparison of a `T | null | undefined` value (with a present value, with another option): no emission.
  if (nilableCarrier(expr.l, ctx) || nilableCarrier(expr.r, ctx)) {
    return refuse("TSL-E500", "`===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)")
  }
  // A union of primitive members on either side (T-P6-08): IsStrictlyEqual (ECMA-262 §7.2.15) compares the kinds
  // first, then the values of one kind, so the comparison is a match on the constructors.
  const kinded = typeofUnionEquality(expr, l, r, ctx)
  if (kinded !== undefined) return kinded
  // Lean compares two values of one type. TypeScript also accepts two types that share a nil, which Node finds equal (T-P6-761).
  if (!oneCarrier(presentType(expr.l.type, ctx), presentType(expr.r.type, ctx), ctx)) {
    return refuse("TSL-E500", `\`===\` / \`!==\` of a \`${typeName(expr.l.type, ctx)}\` and a \`${typeName(expr.r.type, ctx)}\` has no emission: Lean compares two values of one type only`)
  }
  // Two options whose absent values differ (`number | null` against
  // `number | undefined`): absent is never equal to absent, so only two
  // present payloads can compare equal.
  if (expr.l.type.k === "option" && expr.r.type.k === "option" && expr.l.type.none !== expr.r.type.none) {
    const x = ctx.names.fresh("eqx")
    const y = ctx.names.fresh("eqy")
    if (optionalNumberComparison(expr.l.type, expr.r.type)) {
      const bound = bindMonadic("eq", "", ctx)
      const value = expr.negate ? raw(`(!${bound.name})`) : ident(bound.name)
      return {
        bindings: [
          ...bindings,
          `${bound.binding}match ${arg(l.doc)}, ${arg(r.doc)} with`,
          `  | some ${x}, some ${y} => TsLean.JsNum.strictEq ${x} ${y}`,
          "  | _, _ => pure false",
        ],
        doc: value,
      }
    }
    const test = `(match ${arg(l.doc)}, ${arg(r.doc)} with | some ${x}, some ${y} => ${x} == ${y} | _, _ => false)`
    return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
  }
  // Strict equality with a NUMBER payload on an `option` side. Lean `==` on
  // `Option JsNum` is structural: `some NaN == some NaN` is `true` while JS `NaN === NaN` is
  // `false` (ECMA-262 §7.2.14). Present/present therefore goes through
  // `JsNum.strictEq` (the `num` relation, fallible on `frac`), absent/absent is
  // equal, mixed is unequal; a plain-number side is a present value (T-P0-35).
  if (optionalNumberComparison(expr.l.type, expr.r.type)) {
    const bound = bindMonadic("eq", "", ctx)
    const lifted = (e: Emission, type: TsirType): string => (type.k === "option" ? arg(e.doc) : `(some ${arg(e.doc)})`)
    const x = ctx.names.fresh("eqx")
    const y = ctx.names.fresh("eqy")
    const value = expr.negate ? raw(`(!${bound.name})`) : ident(bound.name)
    return {
      bindings: [
        ...bindings,
        `${bound.binding}match ${lifted(l, expr.l.type)}, ${lifted(r, expr.r.type)} with`,
        `  | some ${x}, some ${y} => TsLean.JsNum.strictEq ${x} ${y}`,
        "  | none, none => pure true",
        "  | _, _ => pure false",
      ],
      doc: value,
    }
  }
  if (receiverTuple(expr.l.type, ctx) !== undefined || receiverTuple(expr.r.type, ctx) !== undefined) {
    return refuse("TSL-E500", "`===` / `!==` on a tuple compares identity in JavaScript, and a Lean product has none: no emission")
  }
  // The tag of an option of a union (`s?.success === true`, `true === s?.success`, T-P2-81) is an `Option`: a
  // present (non-option) other side is lifted to it explicitly, so an absent `s` (tag `undefined`) is unequal to
  // every tag value, whichever side the literal is on, without leaning on the elaborator's `Option` coercion.
  if (optionTagOf(expr.l, ctx) !== undefined || optionTagOf(expr.r, ctx) !== undefined) {
    const lifted = (e: Emission, side: TsirExpr): LeanDoc => (side.type.k === "option" ? e.doc : raw(`(some ${arg(e.doc)})`))
    return { bindings, doc: binop(expr.negate ? "!=" : "==", lifted(l, expr.l), lifted(r, expr.r)) }
  }
  // A number and a `switch` label, which is an integer: `==` of `JsNum` is `===` there, but for the label 0, which -0 matches too.
  if (expr.r.k === "lit" && expr.r.value === 0) {
    const test = `(${arg(l.doc)} == ${arg(r.doc)} || ${arg(l.doc)} == TsLean.JsNum.negZero)`
    return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
  }
  return { bindings, doc: binop(expr.negate ? "!=" : "==", l.doc, r.doc) }
}

/** A strict comparison whose operands are numbers, at least one of them optional
 * (the pair of plain numbers is the `num` relation, decided by the front-end). */
function optionalNumberComparison(l: TsirType, r: TsirType): boolean {
  const numeric = (t: TsirType): boolean => isNumberPayload(t) || (t.k === "option" && isNumberPayload(t.some))
  return numeric(l) && numeric(r) && (l.k === "option" || r.k === "option")
}

/** The nil constant an expression is, if it is one: `undefined` or `null`. */
function nilConstKind(expr: TsirExpr): NilKind | undefined {
  if (expr.k === "libConst" && builtinConstant(expr.model)?.value === "undefined") return "undef"
  if (expr.k === "lit" && expr.value === null) return "null"
  return undefined
}

/** The nil an operand of `===` always is: a nil constant, or an operand whose type is `null` or `undefined` (a parameter
 * typed `null`, `const NIL = null`, a read narrowed to a nil; T-P0-45 review F9). `void` is not one: a `() => void`
 * slot may hold a function that returns a value. */
function nilOperandKind(expr: TsirExpr): NilKind | undefined {
  return nilConstKind(expr) ?? (expr.type.k === "null" ? "null" : expr.type.k === "undef" ? "undef" : undefined)
}

/** The absent value of the Lean `Option` an expression has (its own option
 * type, or the declared option type of a local read at a narrowed type);
 * `undefined` when it is not an option. */
function optionNone(expr: TsirExpr, ctx: DeclarationScope): "undef" | "null" | "both" | undefined {
  if (expr.type.k === "option") return expr.type.none
  if (expr.k !== "var" || widening(expr, ctx) !== undefined) return undefined
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && declared.k === "option" ? declared.none : undefined
}

/** Is the Lean value of `expr` a `TsLean.Nilable` (T-P6-56): of a `T | null | undefined` type, or a local declared at one and
 * read where the checker narrowed it (the local still holds the three-case carrier)? A record field or a tuple member
 * declared at one is not: its read is emitted at the narrowed type (`notUndef?` / `notNull?` / `val?`, review F1). */
function nilableCarrier(expr: TsirExpr, ctx: DeclarationScope): boolean {
  const both = (t: TsirType): boolean => {
    const resolved = declResolver(declsOf(ctx)).resolve(t)
    return resolved.k === "option" && resolved.none === "both"
  }
  if (both(expr.type)) return true
  if (expr.k !== "var" || widening(expr, ctx) !== undefined) return false
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && both(declared)
}

/** `a === b` (or `!==`) when an operand is a union of primitive members, or an `Option` of one against a present or an
 * optional value (T-P6-08): IsStrictlyEqual (ECMA-262 §7.2.15) is `false` across kinds; within one kind a number compares by
 * `JsNum.strictEq` (`NaN` equals nothing, a `frac` is a model failure: the `num` relation's row), any other kind by
 * value. The test is one monadic binding, a `match` on each union operand's constructor. `undefined` when no operand
 * is such a union. */
function typeofUnionEquality(expr: Extract<TsirExpr, { readonly k: "eq" }>, l: Emission, r: Emission, ctx: DeclarationScope): Emission | undefined {
  const decls = declsOf(ctx)
  const lt = comparedType(expr.l, ctx)
  const rt = comparedType(expr.r, ctx)
  const unionIn = (t: TsirType): boolean => typeofUnionOf(t.k === "option" ? t.some : t, decls) !== undefined
  if (!unionIn(lt) && !unionIn(rt)) return undefined
  /** A pattern variable, or `_` where its arm does not read it (Lean's unused-variable linter). */
  const binder = (x: string, body: string): string => (new RegExp(`(?<![\\w'])${x}(?![\\w'])`).test(body) ? x : "_")
  /** The monadic `Bool` term comparing `a : at` with `b : bt`. */
  const compare = (a: string, at: TsirType, b: string, bt: TsirType): string => {
    if (at.k === "option" && bt.k === "option") {
      // Both optional: two present values compare as below; two absent values are equal only when they are the same
      // nil (`undefined === undefined`, never `null === undefined`); one absent and one present are unequal.
      // A `T | null | undefined` operand (`TsLean.Nilable`, T-P6-56) is refused before (`emitEq`); were one to reach
      // here, its `some` pattern would not elaborate against the `Nilable` carrier (a Lean error, never a wrong answer).
      const x = ctx.names.fresh("eqx")
      const y = ctx.names.fresh("eqy")
      const inner = compare(x, at.some, y, bt.some)
      return `(match ${a}, ${b} with | some ${binder(x, inner)}, some ${binder(y, inner)} => ${inner} | none, none => pure ${at.none === bt.none} | _, _ => pure false)`
    }
    if (at.k === "option" || bt.k === "option") {
      // One side optional, the other present (a nil literal is decided above): absent is unequal.
      const [o, ot, p, pt] = at.k === "option" ? [a, at, b, bt] : [b, bt as Extract<TsirType, { k: "option" }>, a, at]
      const x = ctx.names.fresh("eqx")
      const inner = o === a ? compare(x, ot.some, p, pt) : compare(p, pt, x, ot.some)
      return `(match ${o} with | some ${binder(x, inner)} => ${inner} | none => pure false)`
    }
    for (const [u, ut, isLeft] of [[a, at, true], [b, bt, false]] as const) {
      const union = typeofUnionOf(ut, decls)
      if (union === undefined) continue
      const tags = memberTags(union, decls)
      const x = ctx.names.fresh("eqx")
      const arms = union.members.map((member, i) => {
        const inner = isLeft ? compare(x, member, b, bt) : compare(a, at, x, member)
        return `| ${typeofCtorName(ctx.lean, union, tags[i]!)} ${binder(x, inner)} => ${inner}`
      })
      return `(match ${u} with ${arms.join(" ")})`
    }
    const aTag = memberTagOf(at, decls)
    const bTag = memberTagOf(bt, decls)
    if (aTag === undefined || bTag === undefined) throw new TranslatorRefusal("TSL-E500", "`===` of a union of primitive members with a value of no primitive kind has no emission")
    if (aTag !== bTag) return "pure false"
    // Two arrays (the array member of a union, T-P6-22), two `Date`s (T-P6-57) or two records (T-P6-108) are strictly equal when they are the
    // same object (ECMA-262 §7.2.15 step 6, SameValue): an identity the model's values do not carry, so it is not compared by value.
    if (aTag === "object" || aTag === "record") throw new TranslatorRefusal("TSL-E500", "`===` of two objects (the array, `Date` or record member of a union) compares object identity, which the model does not carry")
    return aTag === "number" ? `(TsLean.JsNum.strictEq ${a} ${b})` : `pure (${a} == ${b})`
  }
  const bound = bindMonadic("eq", compare(arg(l.doc), lt, arg(r.doc), rt), ctx)
  return { bindings: [...l.bindings, ...r.bindings, bound.binding], doc: expr.negate ? raw(`(!${bound.name})`) : ident(bound.name) }
}
