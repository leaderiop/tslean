import { logicLeftFlows } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { NARROW_FAIL } from "../convert.ts"
import { arg, bindMonadic, conditionalBinding, declsOf, ifThen, indentBlock, render, tyOf } from "../emission.ts"
import type { ConversionOverride, Emission, TestEmission } from "../emission.ts"
import { app, decided, ident, lambda, paren, raw } from "../leandoc.ts"
import { holdsFunction, opensErrorType } from "../open-functions.ts"
import { TranslatorRefusal, refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { memberTagOf, memberTags, typeofCtorName, typeofUnionOf } from "../typeof-unions.ts"
import { isNilType, isOptionType } from "../types.ts"
import { boolLogic } from "./conditions.ts"
import { bothOption, isBoolType, neverNullish, presentType } from "./declared-types.ts"
import { FLAT_CHAIN_MIN, flatChains, thunkList, writesLocal } from "./flat-chains.ts"
import { heldAs } from "./held.ts"
import { emitOperand } from "./operand.ts"
import { optionTest, testDoc, truthiness } from "./truthiness.ts"
import { sameLeanType } from "./type-relations.ts"

/* `&&`, `||` and `??` (ECMA-262 §13.13). */

/** `&&`, `||` or `??`. */
export function emitLogic(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission {
  // A `T | null | undefined` left operand (`TsLean.Nilable`, T-P6-56): `a ?? b` and `a || b` yield `a` only when it
  // is present (`??`) or truthy (`||`), and `b` for either nil, so the left operand is read through `val?` (both nils
  // `none`) and the expression is the one over `T | undefined`. `a && b` yields a falsy `a` itself, which may be
  // either nil: refused.
  if (bothOption(expr.l.type, ctx) !== undefined) return nilableLogic(expr, ctx)
  // T-OUT-23: a long chain of one operator is emitted flat (`flatChain`), not one nesting level per operand.
  const chain = flatChain(expr, ctx)
  if (chain !== undefined) return chain
  if (expr.op === "nullish") {
    const optionRight = isOptionType(expr.r.type) || isNilType(expr.r.type)
    // `a ?? b` with a left operand that is never `null`/`undefined` (`(a, x) => x ?? a` over `number` elements, whose
    // type the checker records as the left's, or a local narrowed by `a !== undefined`, whose Lean value is still an
    // `Option` and is read at its payload): `b` is unreachable (ECMA-262 §13.13.2), so the value is `a`, and `b`, an
    // option with no conversion to the left's type, is never emitted (T-BLT-34). The same holds for a right operand
    // at the left's type (`n ?? xs[i]!`, `(a as number) ?? d` for `n: number`, T-FLOW-25): `b` is dead, so it is
    // never emitted and its model failure (an out-of-range index) cannot surface. Neither `match a with | some v`
    // nor `Logic.nullish a (fun () => b)` elaborates over a non-option `a` (no `Nullish` instance for `JsNum`).
    if (neverNullish(expr.l.type, ctx)) return ctx.emit.expr(expr.l, ctx)
    // A nil result (`y ?? y`, `y ?? null` with `y` read at its nil, T-P6-133): `a` is a nil too, so the value is `b`
    // and there is no option to match. `a` is still evaluated, for its effects and its check.
    if (isNilType(expr.type)) {
      const nil = ctx.emit.expr(expr.l, ctx)
      const right = ctx.emit.expr(expr.r, ctx)
      return { bindings: [...nil.bindings, ...right.bindings], doc: right.doc }
    }
    // `a ?? b` with an option right operand and an option result: `a` when present, else `b`, ONE option level
    // (`Logic.nullish` returns the payload, so it has no instance for an option `b`). `b` runs only in the `none` arm.
    // An `a` narrowed to its nil lands as the option that holds it (`heldNilLands`), so it takes the same form (T-P6-133).
    if (optionRight && (expr.l.type.k === "option" || isNilType(expr.l.type)) && expr.type.k === "option") return optionNullish(expr, ctx)
  }
  // `a ?? b` and `a || b` over an optional `a` unwrap it themselves: `a` lands at the `Option` of the result.
  const consumed = consumedAt(expr, declResolver(declsOf(ctx)))
  // Operands of `||` / `&&` over values that are not booleans must be values of the result's type, or the
  // expression has no single Lean carrier (`0 || ""`): that refusal is `TSL-E500`, not a missing conversion.
  const valueOperands = expr.op !== "nullish" && !(isBoolType(expr.l.type) && isBoolType(expr.r.type))
  let l: Emission
  let r: Emission
  try {
    l = emitLeft(expr, ctx, consumed === undefined ? {} : { to: consumed })
    r = ctx.emit.expr(expr.r, ctx)
  } catch (error) {
    if (valueOperands && error instanceof TranslatorRefusal && error.code === "TSL-E512") {
      return refuse("TSL-E500", `\`${expr.op === "and" ? "&&" : "||"}\` over a \`${expr.l.type.k}\` and a \`${expr.r.type.k}\` value with a \`${expr.type.k}\` result has no single Lean carrier`)
    }
    throw error
  }
  if (expr.op === "nullish") {
    if (r.bindings.length === 0) {
      return { bindings: l.bindings, doc: paren(app(ident("TsLean.Logic.nullish"), paren(l.doc), lambda([], r.doc))) }
    }
    // The right operand is fallible: run it only in the `none` arm. The payload's binder is fresh (T-P2-116): a
    // fixed `v` shadowed a source `let mut v`, which Lean rejects.
    const bound = bindMonadic("nullish", "", ctx)
    const payload = ctx.names.fresh("present")
    return {
      bindings: [
        ...l.bindings,
        `${bound.binding}match ${render(l.doc)} with`,
        `  | some ${payload} => pure ${payload}`,
        "  | none => do",
        ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
      ],
      doc: ident(bound.name),
    }
  }
  // T-FLOW-32: the type the left operand landed at: its flow site's target (the result's type, `logicLeftFlows`), or
  // its own type (the left operand of a non-boolean `&&` is no flow). An optional left operand of `a || b` with a
  // non-optional result is consumed as the `Option` of the result instead, and tested at its own type below.
  const landed = logicLeftFlows(expr) ? expr.type : expr.l.type
  if (!isBoolType(expr.l.type) || !isBoolType(expr.r.type)) return valueLogic(expr, l, r, landed, ctx)
  return boolLogic(expr.op, asTest(l, expr.l.type, ctx), asTest(r, expr.r.type, ctx), ctx)
}

/** The value `e` of type `type` as a test: a boolean is one. */
const asTest = (e: Emission, type: TsirType, ctx: DeclarationScope): TestEmission => ({ bindings: e.bindings, doc: testDoc(e.doc, type, ctx) })

/** The left operand of a `&&`, a `||` or a `??`. It lands at its flow site. One of a `&&` that has none (`logicLeftFlows`) lands nowhere
 * as a whole: it is tested as it is held, and only what is falsy of it is yielded, at the type of the result ({@link falsyLogic}).
 * Lean reads the one of a `??` before the right one: where only the right one's functions have their type, a use of the value could
 * give the left one's another first (T-P6-190). */
function emitLeft(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  return (expr.op === "nullish" && !opensErrorType(expr.r, ctx) ? emitOperand : ctx.emit.expr)(expr.l, ctx, { ...override, lands: false })
}

/** `a ?? b` with an option `a`, an option (or `undefined`) `b` and an option result (ECMA-262 §13.13.2, T-BLT-34): `a`
 * when it is present, else `b`, which is evaluated only then. Both operands landed at the result's `Option` at their
 * flow sites, so the present arm re-wraps the payload of the same type and the result is ONE option level (a joined
 * element read `xs[i]` over `(W | undefined)[]` is already `Option W`, T-BLT-15): an absent `a` and an absent `b` are
 * one `none`, never `some none`. `b`'s bindings run inside the `none` arm only. */
function optionNullish(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission {
  return nullishOf(emitLeft(expr, ctx), ctx.emit.expr(expr.r, ctx), expr.type, ctx)
}

/** The option `a ?? b` and `a || b` take `a` at when they unwrap it themselves ({@link ConversionOverride.to}): of the result's
 * present value, with the nils of `a`. `undefined` when `a` lands at its flow site. The reference run of a constant asks the
 * same question (`model-run.ts`, T-P6-203): a container that lands at the type its place holds is not read there either. */
export function consumedAt(expr: Extract<TsirExpr, { readonly k: "logic" }>, types: TypeResolver): Extract<TsirType, { readonly k: "option" }> | undefined {
  if (expr.op === "and") return undefined
  const left = types.resolve(expr.l.type)
  if (left.k === "option" && left.none === "both") return { k: "option", some: expr.type.k === "option" ? expr.type.some : expr.type, none: "both" }
  return expr.l.type.k === "option" && expr.type.k !== "option" ? { k: "option", some: expr.type, none: expr.l.type.none } : undefined
}

/** `a ?? b` / `a || b` with a `T | null | undefined` left operand (T-P6-56): both nils select `b` (ECMA-262 §13.13.2,
 * §7.1.2), so `a` is read through `TsLean.Nilable.val?` and the expression is emitted as the one over `T | undefined`
 * (`a`'s payload, its absent value `undefined`). `a && b` yields a falsy `a` itself, whichever nil it is: refused. */
function nilableLogic(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission {
  if (expr.op === "and") return refuse("TSL-E500", "`&&` whose left operand is `T | null | undefined` has no emission: its value is the falsy operand itself, `null` or `undefined`")
  // The present payload is converted to the result's: the result itself, or its payload when it is an option (`q || a`
  // with `a: number | undefined`), which may be a wider union than the operand's own (T-P6-184).
  const resultBoth = bothOption(expr.type, ctx)
  if (resultBoth !== undefined) return refuse("TSL-E500", `\`${expr.op === "or" ? "||" : "??"}\` whose value is \`T | null | undefined\` has no emission`)
  const consumed = consumedAt(expr, declResolver(declsOf(ctx)))!
  const payload = consumed.some
  const l = ctx.emit.expr(expr.l, ctx, { to: consumed })
  const lOption: Emission = { bindings: l.bindings, doc: raw(`(TsLean.Nilable.val? ${arg(l.doc)})`) }
  const asUndef: TsirType = { k: "option", some: payload, none: "undef" }
  if (expr.op === "nullish") {
    if (expr.type.k === "option") return nullishOf(lOption, ctx.emit.expr(expr.r, ctx), expr.type, ctx)
    const r = ctx.emit.expr(expr.r, ctx)
    const bound = bindMonadic("nullish", "", ctx)
    const present = ctx.names.fresh("present")
    return {
      bindings: [
        ...lOption.bindings,
        `${bound.binding}match ${render(lOption.doc)} with`,
        `  | some ${present} => pure ${present}`,
        "  | none => do",
        ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
      ],
      doc: ident(bound.name),
    }
  }
  // `a || b`: tested as the option of the result it now is (`valueLogic`'s optional left operand).
  const view = { ...expr, l: { ...expr.l, type: asUndef } } as Extract<TsirExpr, { readonly k: "logic" }>
  return valueLogic(view, lOption, ctx.emit.expr(expr.r, ctx), view.l.type, ctx, (term) => {
    const present = ctx.names.fresh("present")
    // The type may say too much: that of `q || 5` with `q: 0 | null | undefined` is `5`, always truthy, and the `0` it holds before
    // the test was yielded (T-P6-184). `truthiness` tests a literal as its kind.
    const some = truthiness(present, payload, ctx)
    return some === undefined ? undefined : optionTest(term, present, payload, some, ctx)
  })
}

/** The truthiness of the value `term` of a union of primitive members: one arm per constructor, the member tested at the
 * type `at` gives for its tag. `undefined` when a member has no test. */
function memberTest(term: string, union: NonNullable<ReturnType<typeof typeofUnionOf>>, at: (tag: string, member: TsirType) => TsirType, ctx: DeclarationScope): string | undefined {
  const tags = memberTags(union, declsOf(ctx))
  const arms: string[] = []
  for (const [i, member] of union.members.entries()) {
    const truth = truthiness("v", at(tags[i]!, member), ctx)
    if (truth === undefined) return undefined
    arms.push(`| .${tags[i]} ${/(?<![\w'])v(?![\w'])/.test(truth) ? "v" : "_"} => ${truth}`)
  }
  return `(match ${term} with ${arms.join(" ")})`
}

/** `a ?? b` over option operands at an option result, from the operands' emissions. At a `T | null | undefined` result
 * the operands are `TsLean.Nilable`s, and either nil of `a` selects `b` (T-P6-133).
 *
 * The `match` carries its type when an operand is a compound term (T-P6-192): a chain (`_root_.Option.map (fun o => o.a) p`)
 * is an untyped projection, and inside another term (`o?.a ?? p?.a ?? ""`, `(o?.a ?? null) === null`) nothing else gave Lean
 * the type to look `a` up in. Two names or constants need none, and keep their text, unless they hold functions, whose type
 * may still be open (T-P6-190). An operand of several lines is in parentheses: what follows its last line stands left of
 * the arm, where Lean ends the arm. */
function nullishOf(l: Emission, r: Emission, type: TsirType, ctx: DeclarationScope): Emission {
  const v = ctx.names.fresh("present")
  const [some, nil] = bothOption(type, ctx) !== undefined ? ["TsLean.Nilable.val", "_"] : ["some", "none"]
  if (r.bindings.length === 0) {
    const [left, right] = [render(l.doc), render(r.doc)]
    const typed = /\s/.test(`${left}${right}`) || holdsFunction(type, ctx) ? ` : ${tyOf(type, ctx)}` : ""
    return { bindings: l.bindings, doc: raw(`(match ${left} with | ${some} ${v} => ${some} ${v} | ${nil} => ${right.includes("\n") ? arg(r.doc) : right}${typed})`) }
  }
  const bound = bindMonadic("nullish", "", ctx)
  return {
    bindings: [
      ...l.bindings,
      `${bound.binding}match ${render(l.doc)} with`,
      `  | ${some} ${v} => pure (${some} ${v})`,
      `  | ${nil} => do`,
      ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
    ],
    doc: ident(bound.name),
  }
}

/** The operands of the chain of `expr`'s operator that `expr` heads (both sides: `||`, `&&` and `??` are associative in
 * value and in evaluation order), or `undefined` when the chain is shorter than {@link FLAT_CHAIN_MIN} or `expr` is not a
 * chain of a kind the flat form takes (boolean `||` / `&&`; `??` over options at an option result, the {@link optionNullish}
 * case, but not at `T | null | undefined`: `List.findSome?` reads an `Option`, not a `TsLean.Nilable`). An inner node
 * joins the chain only when its type is its parent's: an operand of `||` / `&&` / `??` is a flow site
 * to its parent's own type (`flows.ts`, `self`), so the conversion `emitExpr` would apply to it is then the identity, and
 * skipping it changes nothing. Any other node is an operand, emitted (and converted) by `emitExpr`. */
function chainOperands(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): readonly TsirExpr[] | undefined {
  const joins = (e: TsirExpr): e is Extract<TsirExpr, { readonly k: "logic" }> => {
    if (e.k !== "logic" || e.op !== expr.op) return false
    if (e.op !== "nullish") return isBoolType(e.l.type) && isBoolType(e.r.type)
    return !neverNullish(e.l.type, ctx) && (isOptionType(e.r.type) || isNilType(e.r.type)) && e.l.type.k === "option" && e.type.k === "option" && bothOption(e.type, ctx) === undefined
  }
  if (!flatChains.enabled || !joins(expr)) return undefined
  const operands: TsirExpr[] = []
  const collect = (e: TsirExpr, parent: TsirType | null): void => {
    if (joins(e) && (parent === null || JSON.stringify(e.type) === JSON.stringify(parent))) {
      collect(e.l, e.type)
      collect(e.r, e.type)
    } else operands.push(e)
  }
  collect(expr, null)
  return operands.length >= FLAT_CHAIN_MIN ? operands : undefined
}

/** T-OUT-23: a long `||` / `&&` / `??` chain ({@link chainOperands}), flat. Its operands are emitted in source order.
 *  - Every operand after the first is a pure term: the chain is one pure term over a list, `List.or` / `List.and` /
 *    `List.findSome?` (the first's bindings run first, as before; a pure term has no effect, so evaluating every item
 *    gives the same value as stopping at the first decisive one).
 *  - Otherwise one binding runs the operands as thunks, left to right, stopping at the first `true` (`||`), the first
 *    `false` (`&&`) or the first present value (`??`): `JavaScript`'s short circuit, each operand evaluated at most once.
 *  - An operand whose bindings write a local cannot move into a thunk ({@link writesLocal}): the chain keeps the nested
 *    emission. */
function flatChain(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission | undefined {
  const operands = chainOperands(expr, ctx)
  if (operands === undefined) return undefined
  const emitted = operands.map((o) => ctx.emit.expr(o, ctx))
  const rest = emitted.slice(1)
  const op = expr.op
  if (rest.some((e) => writesLocal(e.bindings))) {
    if (op === "nullish") return rest.reduce((acc, r) => nullishOf(acc, r, expr.type, ctx), emitted[0]!)
    return emitted.map((e, i) => asTest(e, operands[i]!.type, ctx)).reduce((acc, r) => boolLogic(op, acc, r, ctx))
  }
  if (rest.every((e) => e.bindings.length === 0)) {
    const items = emitted.map((e) => render(e.doc)).join(", ")
    const term = op === "nullish" ? `(_root_.List.findSome? (fun o => o) [${items}])` : `(_root_.List.${op} [${items}])`
    return { bindings: emitted[0]!.bindings, doc: raw(term) }
  }
  const combinator = op === "nullish" ? "findSomeM?" : op === "and" ? "allM" : "anyM"
  const bound = bindMonadic(op, "", ctx)
  return { bindings: thunkList(`${bound.binding}_root_.List.${combinator} (fun x => x ())`, emitted.map((e) => ({ bindings: e.bindings, value: arg(e.doc) }))), doc: ident(bound.name) }
}

/** `a || b` / `a && b` over non-boolean operands (ECMA-262 §13.13): the value
 * of an operand, not a boolean. `a || b` is `a` when `a` is truthy, else `b`;
 * `a && b` is `b` when `a` is truthy, else `a`; `b` is evaluated only on the
 * path that reaches it. The left value is bound once (`let or_l_N := a`) and
 * tested in the shape it landed in at its flow site ({@link landedTest}).
 * Both operands have the result's Lean type (converted at their sites), except
 * `a || b` with an optional `a` and a non-optional result: `a` lands at
 * `Option` of the result (`x || 0`, or `Option.map .number x` for `x || s`); a
 * truthy `a` is present, so it is unwrapped (a model failure if not, never a
 * wrong value). A shape with no single carrier (`0 || ""`) or no test over the
 * left operand where it lands is refused. `leftTest` is the test of the left value
 * when the caller converted it itself ({@link nilableLogic}). */
function valueLogic(
  expr: Extract<TsirExpr, { readonly k: "logic" }>,
  l: Emission,
  r: Emission,
  landed: TsirType,
  ctx: DeclarationScope,
  leftTest?: (term: string) => string | undefined,
): Emission {
  // Both operands were converted to the result's type at their flow sites (`emitExpr`): a pair with no single
  // carrier never gets here. An optional `a` of `a || b` lands at `Option` of the result and is unwrapped below.
  const optionL = expr.op === "or" && expr.l.type.k === "option" && expr.type.k !== "option"
  // `a && b` yields `a` itself when it is falsy. Its left operand is a flow site only when that value is `false`
  // (`logicLeftFlows`, T-FLOW-32: `c && p`, converted there to the result); otherwise it must already be a value of
  // the result's Lean type.
  if (expr.op === "and" && tyOf(landed, ctx) !== tyOf(expr.type, ctx)) {
    // `o && [1]`: of an option of a value that is always truthy, `a && b` yields the nil only, which the result holds (T-P6-334).
    const [held, result] = [heldAs(expr.l, expr.l.type, ctx), heldAs(expr, expr.type, ctx)]
    if (yieldsNilOnly(held, result, ctx)) return falsyLogic(l, held, r, result, ctx)
    return refuse("TSL-E500", `\`&&\` over a \`${expr.l.type.k}\` and a \`${expr.r.type.k}\` value with a \`${expr.type.k}\` result has no single Lean carrier`)
  }
  // A left operand with no flow site is held as its place stores it, which a type predicate may claim is more (T-P6-223).
  if (expr.op === "and" && !logicLeftFlows(expr)) {
    const [held, result] = [heldAs(expr.l, expr.l.type, ctx), heldAs(expr, expr.type, ctx)]
    if (!sameLeanType(held, result, ctx)) return falsyLogic(l, held, r, result, ctx)
  }
  // The binding is tested in the shape it landed in, not its TSIR type's (`landedTest`): `c || p` / `c && p` with a
  // `boolean` `c` and an optional result bind `some c` (T-BLT-32, T-FLOW-32), `n || p` binds `some n` (C01.26), `c || n`
  // binds `.boolean c` of a `Sum` (T-FLOW-32 F3), and the optional `a` of `a || b` binds `Option` of the result (F4).
  // Any other landing has no test over the left operand's value, so the shape is refused, never emitted ill-typed.
  const landedTestOf = leftTest ?? landedTest(expr, landed, optionL, ctx)
  if (landedTestOf === undefined) {
    return refuse("TSL-E500", `the left operand of \`${expr.op === "or" ? "||" : "&&"}\` (\`${tyOf(expr.l.type, ctx)}\`) lands at the result's \`${optionL ? `(Option ${tyOf(expr.type, ctx)})` : tyOf(landed, ctx)}\`, neither its own Lean type, an \`Option\` of it, nor a variant of a union: no single Lean carrier`)
  }
  const left = ctx.names.fresh(`${expr.op}_l`)
  const truth = landedTestOf(left)
  if (truth === undefined) return refuse("TSL-E500", `the truthiness of a \`${expr.l.type.k}\` value is not decided by its static type`)
  const test = decided(raw(truth))
  const bindings = [...l.bindings, `let ${left} := ${render(l.doc)}`]
  if (!optionL && r.bindings.length === 0) {
    const doc = expr.op === "or" ? `(${ifThen(test)} ${left} else ${arg(r.doc)})` : `(${ifThen(test)} ${arg(r.doc)} else ${left})`
    return { bindings, doc: raw(doc) }
  }
  // The binding carries the result's Lean type (T-P6-64): both arms are values of it (the left one unwrapped when
  // `optionL`). Untyped, Lean may not have inferred it when a later reader elaborates against `Prop` (a source variable
  // bound to it, `const u = x && (s || f(n)); if (u)`, tested by the `match` of its truthiness), and fails `Decidable`.
  const untyped = bindMonadic(expr.op, "", ctx)
  const bound = { binding: `let ${untyped.name} : ${tyOf(heldAs(expr, expr.type, ctx), ctx)} ← `, name: untyped.name }
  const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
  const leftLines = optionL ? [`${left}.getDM (${NARROW_FAIL})`] : [`pure ${left}`]
  const [thenLines, elseLines] = expr.op === "or" ? [leftLines, rLines] : [rLines, leftLines]
  return { bindings: [...bindings, ...conditionalBinding(bound, test, thenLines, elseLines)], doc: ident(bound.name) }
}

/** Is each value of `held` its one nil, which `result` holds as its own, or truthy (a record, a list, a map)? */
function yieldsNilOnly(held: TsirType, result: TsirType, ctx: DeclarationScope): boolean {
  const [from, into] = [declResolver(declsOf(ctx)).resolve(held), declResolver(declsOf(ctx)).resolve(result)]
  return from.k === "option" && into.k === "option" && from.none === into.none && truthiness("v", from.some, ctx) === "true"
}

/** `a && b` where `a` is held at another Lean type, `held`, than the result, `result` (T-P6-223). It yields `a` only when it is falsy
 * (ECMA-262 §13.13.1): the nil of an option, `false`, `""`, a zero or `NaN`. So `a` is read once as an option of the result, its falsy
 * value or none when it is truthy, and `b` runs in the latter case only. A record is truthy: none is yielded, and what a type predicate
 * claims of one is asked of no value here. A kind that `result` lacks is held by a false claim only: a model failure. */
function falsyLogic(l: Emission, held: TsirType, r: Emission, result: TsirType, ctx: DeclarationScope): Emission {
  const type = tyOf(result, ctx)
  const falsy = ctx.names.fresh("and_l")
  const bindings = [...l.bindings, `let ${falsy} : _root_.Option ${arg(raw(type))} ← ${falsyPart(arg(l.doc), held, result, ctx)}`]
  if (r.bindings.length === 0) return { bindings, doc: raw(`(_root_.Option.getD ${falsy} ${arg(r.doc)})`) }
  const [bound, present] = [ctx.names.fresh("and"), ctx.names.fresh("present")]
  return {
    bindings: [
      ...bindings,
      `let ${bound} : ${type} ← match ${falsy} with`,
      `  | some ${present} => pure ${present}`,
      "  | none => do",
      ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
    ],
    doc: ident(bound),
  }
}

/** The step that gives `value`, held at `held`, as an option of `result`: the value when it is falsy, none when it is truthy
 * ({@link falsyLogic}). */
function falsyPart(value: string, held: TsirType, result: TsirType, ctx: DeclarationScope): string {
  const [decls, at] = [declsOf(ctx), declResolver(declsOf(ctx)).resolve(held)]
  const [from, into] = [typeofUnionOf(presentType(held, ctx), decls), typeofUnionOf(presentType(result, ctx), decls)]
  const optional = at.k === "option"
  const v = ctx.names.fresh("falsy")
  const pattern = (inner: string): string => (optional ? `some (${inner})` : inner)
  const claimed = into === undefined ? [] : memberTags(into, decls)
  const own = from === undefined ? [] : memberTags(from, decls)
  const kinds = own.flatMap((tag, i) => {
    if (!claimed.includes(tag)) return []
    const truth = truthiness(v, from!.members[i]!, ctx) ?? refuse("TSL-E500", `the truthiness of a \`${tag}\` value is not decided by its static type`)
    const ctor = pattern(`${typeofCtorName(ctx.lean, from!, tag)} ${truth === "true" ? "_" : v}`)
    return [`  | ${ctor} => pure ${truth === "true" ? "none" : `(${ifThen(decided(raw(truth)))} none else some (${pattern(`${typeofCtorName(ctx.lean, into!, tag)} ${v}`)}))`}`]
  })
  return [
    `match ${value} with`,
    ...(optional ? ["  | none => pure (some none)"] : []),
    ...kinds,
    // The payload is a record, or one of the kinds the claim leaves out.
    ...(from === undefined ? ["  | _ => pure none"] : own.some((tag) => !claimed.includes(tag)) ? [`  | _ => ${NARROW_FAIL}`] : []),
  ].join("\n")
}

/** The truthiness test of the left operand of a value-returning `||` / `&&`, read in the shape the left operand LANDED in
 * at its flow site (`landed`, T-FLOW-32), as a function of the binding's name; `undefined` when no test over the left
 * operand's value reads that shape (the caller refuses it TSL-E500). The left value `a` (of TSIR type `L`) is held as:
 *
 * - itself, when it landed at its own Lean type (`0 || 5`, `c && d`);
 * - `some a`, when it landed at an `Option` whose payload has its Lean type (`c || p`, `c && p`, `n || p`);
 * - `.<tag> a`, when it landed at a `typeofUnion` with a member of its `typeof` tag (`c || n`: `.boolean c`), or
 *   `some (.<tag> a)` at an `Option` of one (`c || n` with `n: number | undefined`);
 * - for an optional `a` of `a || b` with a non-optional result (`optionL`), `Option` of the result: its payload either
 *   has the result's Lean type (`x || 0`) or is the `.<tag>` variant of the result's union (`x || s`).
 *
 * The `Option` is a `TsLean.Nilable` when the result is `T | null | undefined` (`n || q`, T-P6-184): it is read through `val?`.
 *
 * The left operand's own value is always tested at its OWN type (`L`, or `L`'s payload), never at the member or the
 * payload of the result: the checker drops the left operand's falsy part from the result's type (`0 || 5` is typed `5`,
 * `s || n` for `s: "" | "a"` is `"a" | number`), so a test at the result's would fold to `true` and take the falsy one. The
 * arms of the other union members are unreachable (the binding is built with the left's own tag) and test each member
 * by its own `ToBoolean` (ECMA-262 §7.1.2). */
function landedTest(expr: Extract<TsirExpr, { readonly k: "logic" }>, landed: TsirType, optionL: boolean, ctx: DeclarationScope): ((term: string) => string | undefined) | undefined {
  const decls = declsOf(ctx)
  const resolve = (t: TsirType): TsirType => declResolver(decls).resolve(t)
  // The left operand's absent value is `none` here: a `T | null | undefined` left operand (`TsLean.Nilable`, T-P6-56) is
  // read through `val?` before (`nilableLogic`), both nils `none`.
  const inOption = (held: TsirType, inner: (term: string) => string | undefined) => (term: string): string | undefined => {
    const payload = ctx.names.fresh("present")
    const some = inner(payload)
    return some === undefined ? undefined : optionTest(term, payload, held, some, ctx)
  }
  // The value `own` (of TSIR type `ownType`) held as `carrier`: itself, or the variant of its `typeof` tag of a union.
  const asHeld = (ownType: TsirType, carrier: TsirType): ((term: string) => string | undefined) | undefined => {
    if (tyOf(carrier, ctx) === tyOf(ownType, ctx)) return (term) => truthiness(term, ownType, ctx)
    const union = typeofUnionOf(carrier, decls)
    const tag = memberTagOf(ownType, decls)
    // A union without a member of the left operand's tag has no conversion into it (`convert.ts#intoTypeofUnion`).
    if (union === undefined || tag === undefined) return undefined
    return (term) => memberTest(term, union, (at, member) => (at === tag ? ownType : member), ctx)
  }
  if (optionL) {
    // `optionL` holds only for an `option` left operand (the `k` test narrows it for the compiler).
    if (expr.l.type.k !== "option") return undefined
    const inner = asHeld(expr.l.type.some, expr.type)
    return inner === undefined ? undefined : inOption(expr.type, inner)
  }
  const direct = asHeld(expr.l.type, landed)
  if (direct !== undefined) {
    // A value of a union is tested through `Option.any` of `some` of it (T-P6-192). The binding is a `let` whose value Lean may
    // not have finished (`.number (n ?? 0)`): it reduced a `match` on the name, bare or applied, into that value to decide the
    // `Prop` of the `if`, and was stuck. `Option.any` is not reduced there.
    if (typeofUnionOf(landed, decls) === undefined) return direct
    const test = inOption(landed, direct)
    return (term) => test(`(some ${term})`)
  }
  const at = resolve(landed)
  if (at.k !== "option") return undefined
  const inner = asHeld(expr.l.type, at.some)
  if (inner === undefined) return undefined
  const test = inOption(at.some, inner)
  return at.none === "both" ? (term) => test(`(TsLean.Nilable.val? ${term})`) : test
}
