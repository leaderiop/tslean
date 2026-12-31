import { recordOf, restSplit, unaliased } from "@ts-lean/tsir"
import type { LocalId, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { DeclarationScope } from "./scope.ts"
import { conversion } from "./convert.ts"
import { calleeType } from "./expr/claims.ts"
import { channel, channelsOf, embedTerm, EMPTY, isEffectScope, LIB, sameLean } from "./effect-types.ts"
import { rebindStatements } from "./builders.ts"
import { ident, paren, raw } from "./leandoc.ts"
import { listItem, listTerm } from "./literal-size.ts"
import { print } from "./print.ts"
import { mangleIdent, projName } from "./names.ts"
import { inSource, refuse, TranslatorRefusal } from "./refusal.ts"
import { isNeverType, undefinedAt } from "./types.ts"
import { asFnName, unionOf } from "./unions.ts"
import { errorTypeOfDeclaration } from "./scope.ts"
import { tyOf, indentBlock, renderDoc } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { unreachableEnd } from "./block-end.ts"

export { embedTerm } from "./effect-types.ts"

/** The translator's Effect adapter (T-P5-03b; EL-COMP-011 §2-§5, §10; ADR-EL-016).
 *
 * The front-end lowers the admitted Effect surface to `pkg:effect/…` library calls, `genBlock`s and `yieldStar`s
 * (EL-COMP-011 §10). This module emits them into `TsLean.Lib.Effect` (`lean/TsLean/Lib/Effect.lean`):
 *
 * - every Effect value is a term of `EffM R E A` (`types.ts` maps `Effect<A, E, R>`), built by the row it is
 *   (`succeed`, `fail`, `sync`, `mapM`, `flatMapM`, `catchFail`, `catchTag`, `either`, `option`, the port read
 *   `service`); building one evaluates only the row's JavaScript arguments, in the enclosing `JsResult`;
 * - an `Effect.gen` block is `fun (r : R) => do …`: a `do` block in `JsResult (EffFault E)` with the services record
 *   `r` in scope. `yield* eff` binds `eff` run on `r`, after embedding `eff`'s channels into the block's
 *   (`TsLean.Lib.Effect.embed`, §4 "Composition widens the channels"); a port read (`yield* Tag`) is the field of `r`;
 * - a row's callback (`map`, `flatMap`, `catch`, `catchTag`) is emitted the same way, as an effect of the row's
 *   channels;
 * - the **effect scope** (a `gen` block and a callback, lambdas inside them included) runs in `JsResult (EffFault E)`.
 *   A JavaScript exception raised there is a defect, never a typed failure (§2): a call of a function that throws
 *   (`TsLean.TslValue` thrown) and a port operation are lifted by `TsLean.Lib.Effect.liftJs`, which routes the thrown
 *   value to `EffFault.die`; a function that never throws is generic in its error type and needs no lift. Every
 *   other way an exception could reach the scope (a `throw` or `try` anywhere in it, a function with a declared thrown
 *   type, a backward function, a function value or an external) is refused, so the scope never holds a typed failure
 *   that is not a `yield*`ed one.
 *
 * Anything else Effect-originated refuses with `TSL-E500` (the adapter has no emission for it), never an opaque value. */

/** The services record in scope of a `gen` block or a row callback, and the block's channels. */
interface Frame {
  /** The Lean binder of the services record. */
  readonly r: string
  /** The block's requirement and error channels (TSIR). */
  readonly R: TsirType
  readonly E: TsirType
  /** Set when the body read `r` (a `yield*`): an unread binder is written `_`. */
  used: boolean
}

/** The frame of each effect scope (the scope object `emitGen`/`callback` built; a lambda inside it is a copy, which
 * has no frame: JavaScript has no `yield` in a nested function). */
const frames = new WeakMap<DeclarationScope, Frame>()

/** The error type of an effect scope's `JsResult` (`EffFault E`). */
const faultOf = (E: TsirType, ctx: DeclarationScope): string => `(${LIB}.EffFault ${channel(E, EMPTY, ctx)})`

/** A fresh binder of the services record. */
const freshRecord = (ctx: DeclarationScope): string => ctx.names.fresh("svc")

/** The scope of an effect body: the enclosing scope with the block's error type, its own locals and result, forward
 * (a backward function's post-state cannot ride the effect's channels), and the frame. */
function effectScope(ctx: DeclarationScope, A: TsirType, E: TsirType, R: TsirType, locals: Map<string, TsirType>): { readonly inner: DeclarationScope; readonly frame: Frame } {
  if (ctx.backward !== null) refuse("TSL-E500", "an Effect computation inside a function that writes back to its parameters (backward mode) has no emission: the post-state cannot ride the effect's channels")
  const inner: DeclarationScope = { ...ctx, locals, resultType: A, errName: faultOf(E, ctx), backward: null, thrownType: null }
  const frame: Frame = { r: freshRecord(ctx), R, E, used: false }
  frames.set(inner, frame)
  return { inner, frame }
}

/** `fun (r : R) => do <lines>` ascribed `EffM R E A`; an unread record is bound as `_`. */
function effectLambda(lines: readonly string[], frame: Frame, A: TsirType, ctx: DeclarationScope): string {
  const binder = frame.used ? frame.r : "_"
  const R = channel(frame.R, "Unit", ctx)
  return `((fun (${binder} : ${R}) => do\n${indentBlock(lines.length === 0 ? ["pure ()"] : lines, 4).join("\n")}) : ${LIB}.EffM ${R} ${channel(frame.E, EMPTY, ctx)} ${channel(A, EMPTY, ctx)})`
}

/** `Effect.gen(function* () { body })` (EL-COMP-011 §3, §10): `fun (r : R) => do body`. */
function emitGen(expr: Extract<TsirExpr, { readonly k: "libCall" }>, ctx: DeclarationScope): Emission {
  const { A, E, R } = channelsOf(expr.type, "`Effect.gen`", ctx)
  const fn = expr.args[0]
  const block = fn !== undefined && fn.k === "lambda" && Array.isArray(fn.body) && fn.params.length === 0 && expr.args.length === 1 ? (fn.body as readonly TsirStmt[]) : undefined
  const gen = block !== undefined && block.length === 1 && block[0]!.k === "genBlock" ? block[0] : undefined
  if (gen === undefined || gen.k !== "genBlock") return refuse("TSL-E500", "an `Effect.gen` call that is not one inline generator block has no emission (EL-COMP-011 §10)")
  const { inner, frame } = effectScope(ctx, A, E, R, new Map(ctx.locals))
  return { bindings: [], doc: raw(effectLambda(blockLines(gen.body, A, inner), frame, A, ctx)) }
}

/** The lines of a `do` block for the statements of a generator or of a callback, which give a value of type `result`. */
function blockLines(statements: readonly TsirStmt[], result: TsirType, inner: DeclarationScope): readonly string[] {
  const body = rebindStatements(statements, inner.rebindings)
  return [...inner.emit.stmts(body, inner).lines, ...unreachableEnd(body, result)]
}

/** `yield* eff` inside a `gen` block (EL-COMP-011 §3): a port read is the record's field; any other effect is bound,
 * embedded into the block's channels and run on the record. */
export function emitYieldStar(expr: Extract<TsirExpr, { readonly k: "yieldStar" }>, ctx: DeclarationScope): Emission {
  const frame = frames.get(ctx)
  if (frame === undefined) return refuse("TSL-E500", "`yield*` outside an `Effect.gen` block has no emission (EL-COMP-011 §3)")
  frame.used = true
  const operand = expr.arg
  if (operand.k === "libCall" && operand.model === "pkg:effect/Context#Service") {
    const key = portKey(operand)
    // `yield* Tag` reads the port's field of the block's record, which holds every port of the requirement (§5).
    const outer = recordOf(frame.R, ctx.program.facts.types)
    if (outer === undefined || !outer.fields.some((f) => f.name === key)) {
      return refuse("TSL-E500", `the port \`${key}\` is not a field of the block's requirement \`${channel(frame.R, "Unit", ctx)}\` (EL-COMP-011 §5)`)
    }
    return { bindings: [], doc: raw(`${frame.r}.${projName(key)}`) }
  }
  const e = ctx.emit.expr(operand, ctx)
  const embedded = embedTerm(print(paren(e.doc)), operand.type, frame.E, frame.R, ctx)
  const name = ctx.names.fresh("yielded")
  return { bindings: [...e.bindings, `let ${name} ← ${embedded} ${frame.r}`], doc: ident(name) }
}

/** The key literal of a port read (`libCall pkg:effect/Context#Service "key"`). */
function portKey(call: Extract<TsirExpr, { readonly k: "libCall" }>): string {
  const key = call.args[0]
  if (call.args.length !== 1 || key === undefined || key.k !== "lit" || typeof key.value !== "string") {
    return refuse("TSL-E500", "a port read whose key is not one string literal has no emission (EL-COMP-011 §10)")
  }
  return key.value
}

type Lambda = Extract<TsirExpr, { readonly k: "lambda" }>

/** How many calls the effect scopes have lifted by `liftJs` (a JavaScript exception routed to the defect channel): a
 * row whose emission must not raise one (the `sync` thunk) compares the count before and after its body. Emission is
 * synchronous, so a lambda nested in the body (a copy of the scope, with no frame) is counted too. */
let lifted = 0

/** `term`, an `EffM R E A1` (`A1` the TSIR success type `from`), at the success type `to` (EL-COMP-011 §4): unchanged when
 * they are one Lean type; a `never` success (`Effect.fail(e)`, a computation that never succeeds) is mapped by
 * `Empty.elim`; any other difference has no emission in v0 (a success value conversion under `mapM`, not enumerated
 * here), refused, never a term Lean rejects. `R`, `E` are the term's channels (after its embedding). */
function atSuccess(term: string, from: TsirType, to: TsirType, E: TsirType, R: TsirType, what: string, ctx: DeclarationScope): string {
  if (sameLean(from, to, ctx)) return term
  if (isNeverType(from)) return `(${LIB}.mapM (fun x => ${EMPTY}.elim x) ${term} : ${LIB}.EffM ${channel(R, "Unit", ctx)} ${channel(E, EMPTY, ctx)} ${channel(to, EMPTY, ctx)})`
  return refuse("TSL-E500", `${what} succeeds with \`${tyOf(from, ctx)}\` where the row's success type is \`${channel(to, EMPTY, ctx)}\`: a success value conversion under the row has no emission in v0 (EL-COMP-011 §4)`)
}

/** What stands between a value of type `from` and the type `to`, on the way from a row into its callback or back (T-P6-258, T-P6-343);
 * `null`: nothing. Neither is a flow site, so the front end has not looked for an excess own key of the value: a conversion that fills
 * a field with `none` is refused, as one that does not exist is. */
function handedOver(from: TsirType, to: TsirType, rule: "parameter" | "result", what: string, ctx: DeclarationScope): ((term: string) => string) | null {
  const at = { rule, path: `${what}'s callback`, calling: true } as const
  const landed = conversion(from, to, at, ctx)
  if (landed instanceof TranslatorRefusal) throw landed
  if (landed.k === "identity") return null
  if (landed.k === "term" && landed.absent.length === 0) return landed.apply
  return refuse("TSL-E512", `${rule} at ${at.path}: the value ${rule === "parameter" ? "the row hands over" : "the callback gives"} converts through a position nothing checks for an excess key (${landed.k === "term" ? landed.absent.join(", ") : landed.k})`)
}

/** The value of type `given` that a row hands to its callback, at the parameter `own` the callback declares (T-P6-258): the Lean
 * binder of the callback, and what stands between it and the body. A callback that declares the type it is given binds the value
 * itself; any other binds what the one conversion point makes of it (`convert.ts`), and a rest parameter the list of that one
 * value. */
function parameterOf(own: Lambda["params"][number], fn: TsirType, given: TsirType, what: string, ctx: DeclarationScope): { readonly binder: string; readonly landing: string } {
  const name = mangleIdent(ctx.lean.local(String(own.id)) || own.name)
  const elem = fn.k === "fn" && fn.params.length === 1 ? restSplit(fn).elem : undefined
  const landed = handedOver(given, elem ?? own.type, "parameter", what, ctx)
  if (landed === null && elem === undefined) return { binder: `(${name} : ${tyOf(own.type, ctx)})`, landing: "" }
  const handed = ctx.names.fresh("p")
  const value = landed === null ? handed : landed(handed)
  // A value that is not read (`undefined` into an option): `_`, for Lean's unused-variable linter.
  return { binder: `(${value.includes(handed) ? handed : "_"} : ${tyOf(given, ctx)})`, landing: `let ${name} : ${tyOf(own.type, ctx)} := ${elem === undefined ? value : `[${value}]`}; ` }
}

/** What `map` gives, `term`, at the success type of the row: the callback's result, `given`, is converted to it as at a flow site. A
 * function that gives nothing has the result `undefined`, where the row succeeds with a `void`. */
function asSuccess(term: string, given: TsirType, to: { readonly A: TsirType; readonly E: TsirType; readonly R: TsirType }, what: string, ctx: DeclarationScope): string {
  if (sameLean(given, to.A, ctx)) return term
  const landed = handedOver(given, to.A, "result", what, ctx)
  if (landed === null) return term
  const name = ctx.names.fresh("r")
  return `${LIB}.mapM (fun ${name} => ${landed(name)}) (${term} : ${LIB}.EffM ${channel(to.R, "Unit", ctx)} ${channel(to.E, EMPTY, ctx)} ${channel(given, EMPTY, ctx)})`
}

/** The function that a row is given, as an arrow (T-P6-343): an arrow and a function expression are one already, and a function of the
 * program by its name, `f`, is `(x) => f(x)`, since a row calls it with one value and nothing else. Any other value of a function
 * type could throw what the scope has no place for (`effectCallLift`). */
function arrowOf(fn: TsirExpr | undefined, what: string, ctx: DeclarationScope): Lambda {
  if (fn?.k === "lambda") return fn
  if (fn?.k !== "var" || !fn.ref.startsWith("v:") || fn.type.k !== "fn") {
    return refuse("TSL-E500", `${what} whose callback is neither written in the call nor a function of the program by its name has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)`)
  }
  const { span, type } = fn
  // The call takes the parameters that the function declares, which a type predicate or an overload may tell otherwise.
  const declared = calleeType(fn.ref, ctx)
  if (declared === undefined || !sameLean(declared, type, ctx)) return refuse("TSL-E500", `${what} whose callback ${inSource([fn.ref])} is read at another type than it is declared with has no emission: write the call, \`(x) => f(x)\``)
  const name = ctx.names.fresh("x")
  const params = type.params.slice(0, 1).map((p) => ({ id: `l:${name}` as LocalId, name, type: p }))
  const body: TsirExpr = { k: "call", callee: fn.ref, args: params.map((p) => ({ k: "var", ref: p.id, type: p.type, span })), type: type.result, span }
  // The parameters after the first are left out of the call, which passes what is absent.
  return { k: "lambda", params, body, captures: [], type: { ...type, params: type.params.slice(0, 1) }, span }
}

/** What a parameter after the first one is: a row hands over one value (T-P6-343). */
function furtherParameters(lambda: Lambda, what: string, ctx: DeclarationScope): string {
  const rest = lambda.type.k === "fn" && restSplit(lambda.type).elem !== undefined
  return lambda.params.slice(1).map((p, i) => {
    const absent = rest && i === lambda.params.length - 2 ? "[]" : absentArgument(p.type, ctx)
    return `let ${mangleIdent(ctx.lean.local(String(p.id)) || p.name)} : ${tyOf(p.type, ctx)} := ${absent ?? refuse("TSL-E500", `${what}'s callback has a parameter ${i + 2} that is not optional: a row hands over one value (EL-COMP-011 §4)`)}; `
  }).join("")
}

/** A row's callback as a Lean function into `EffM R E B`: `body` is emitted in an effect scope of the row's channels. `param` is the
 * type of the value the row hands the callback, converted to the parameter the callback declares (`parameterOf`). `effectful`: the
 * body gives an Effect (`flatMap`, `catch`, `catchTag`), embedded into the channels and brought to the row's success type `B`
 * (`atSuccess`); else (`map`) a plain value, and a `pure` body is the plain function `fun x => v` (`plain`). A block is run for the
 * value it returns, wherever it returns it. */
function callback(fn: TsirExpr | undefined, row: "map" | "flatMap" | "catch" | "catchTag", E: TsirType, R: TsirType, effectful: { readonly B: TsirType } | null, param: TsirType, ctx: DeclarationScope): { readonly term: string; readonly plain: boolean; readonly given: TsirType } {
  const what = `\`Effect.${row}\``
  const lambda = arrowOf(fn, what, ctx)
  // `flatMap` calls a function whose `length` is 1 with its fiber as a second argument, and `(x, y = 1)` and `(x, ...r)` have that length
  // as `(x)` has; what a function declares after its first parameter does not say which it is.
  if (row === "flatMap" && fn?.type.k === "fn" && fn.type.params.length > 1) return refuse("TSL-E500", `${what} whose callback declares a further parameter has no emission: Effect may hand it the fiber that runs it. Write \`(x) => f(x)\``)
  const locals = new Map(ctx.locals)
  for (const p of lambda.params) locals.set(String(p.id), p.type)
  const own = lambda.params[0]
  const first = own === undefined ? { binder: `(_ : ${channel(param, EMPTY, ctx)})`, landing: "" } : parameterOf(own, lambda.type, param, what, ctx)
  const head = `fun ${first.binder} => ${first.landing}${furtherParameters(lambda, what, ctx)}`
  // What the callback gives is of its result type: a body that is a claimed record keeps the type it is read at (T-P6-225).
  const given = lambda.type.k === "fn" ? lambda.type.result : (lambda.body as TsirExpr).type
  const { inner, frame } = effectScope(ctx, given, E, R, locals)
  const block = Array.isArray(lambda.body) ? blockLines(lambda.body as readonly TsirStmt[], given, inner) : undefined
  if (effectful === null) {
    if (block !== undefined) return { term: `(${head}${effectLambda(block, frame, given, ctx)})`, plain: false, given }
    const e = ctx.emit.expr(lambda.body as TsirExpr, inner)
    if (e.bindings.length === 0) return { term: `(${head}${renderDoc(e.doc)})`, plain: true, given }
    return { term: `(${head}${effectLambda([...e.bindings, `pure ${renderDoc(paren(e.doc))}`], frame, given, ctx)})`, plain: false, given }
  }
  const { B } = effectful
  const result = channelsOf(given, `${what}'s callback result`, ctx).A
  const { bindings, term } = block !== undefined ? returnedEffect(block, given, inner) : effectOf(ctx.emit.expr(lambda.body as TsirExpr, inner))
  const embedded = atSuccess(embedTerm(term, given, E, R, inner), result, B, E, R, `${what}'s callback`, ctx)
  if (bindings.length === 0) return { term: `(${head}${embedded})`, plain: false, given }
  frame.used = true
  return { term: `(${head}${effectLambda([...bindings, `${embedded} ${frame.r}`], frame, B, ctx)})`, plain: false, given }
}

const effectOf = (e: Emission): { readonly bindings: readonly string[]; readonly term: string } => ({ bindings: e.bindings, term: renderDoc(paren(e.doc)) })

/** The Effect that a block returns, under a name: the block ends where it returns, and the Effect runs after it. */
function returnedEffect(block: readonly string[], type: TsirType, inner: DeclarationScope): { readonly bindings: readonly string[]; readonly term: string } {
  const name = inner.names.fresh("made")
  return { bindings: [`let ${name} ← ((do\n${indentBlock(block, 4).join("\n")}) : TsLean.JsResult ${inner.errName} ${tyOf(type, inner)})`], term: name }
}

/** One argument of a row, emitted in the enclosing scope (a JavaScript argument is evaluated where the row is called). */
function operand(expr: TsirExpr | undefined, what: string, ctx: DeclarationScope): Emission {
  if (expr === undefined) return refuse("TSL-E500", `${what} is missing an argument (EL-COMP-011 §10)`)
  return ctx.emit.expr(expr, ctx)
}

const ascribed = (term: string, type: TsirType, ctx: DeclarationScope): string => `(${term} : ${tyOf(type, ctx)})`

/** The absent value of a parameter of type `type` that the call of a port operation omits, by the rule of a call of the program
 * (`expr/call.ts#omittedArguments`): it is at no flow site, so it is no conversion. `undefined` for a type that has none. */
function absentArgument(type: TsirType, ctx: DeclarationScope): string | undefined {
  return unaliased(type, ctx.program.facts.types).k === "void" ? "TsLean.JsVoid.dropped" : undefinedAt(type, ctx.program.facts.types)
}

/** The arguments of a port operation of type `type`, as its Lean function takes them (T-P6-240). Each argument of the call is
 * converted at its flow site (`flows.ts#parameter`). JavaScript passes the arguments one by one, and TSIR keeps them so; the Lean
 * function takes every parameter it declares: an omitted one is `undefined` at the parameter's type, and the arguments from a rest
 * parameter on are its list. A function of no parameter takes `()`. */
function operationArguments(args: readonly TsirExpr[], type: TsirType, ctx: DeclarationScope): { readonly bindings: readonly string[]; readonly terms: readonly string[] } {
  const fn = unaliased(type, ctx.program.facts.types)
  if (fn.k !== "fn") return refuse("TSL-E500", "a port operation whose value is no function has no emission (EL-COMP-011 §10)")
  const { fixed, elem } = restSplit(fn)
  if (elem === undefined && args.length > fixed.length) return refuse("TSL-E500", `a port operation of ${fixed.length} parameters called with ${args.length} arguments has no emission (EL-COMP-011 §10)`)
  const given = args.map((a) => ctx.emit.expr(a, ctx))
  const omitted = fixed.slice(args.length).map((to, k) => absentArgument(to, ctx) ?? refuse("TSL-E500", `a port operation called without its parameter ${args.length + k + 1} of ${fixed.length}, which is not optional, has no emission (a non-optional parameter has no absent value to pass)`))
  const passed = given.slice(0, fixed.length).map((e) => print(paren(e.doc)))
  const list = elem === undefined ? [] : [listTerm(given.slice(fixed.length).map((e, i) => listItem(args[fixed.length + i]!, print(e.doc))), ctx.cutsLists, (elements) => `[${elements}]`)]
  const terms = [...passed, ...omitted, ...list]
  return { bindings: given.flatMap((e) => e.bindings), terms: terms.length === 0 ? ["()"] : terms }
}

/** Every Effect row of EL-COMP-011 §4, §5, §7 the front-end lowers to a `pkg:effect/…` library call (§10). */
export function emitEffectCall(expr: Extract<TsirExpr, { readonly k: "libCall" }>, ctx: DeclarationScope): Emission {
  const row = expr.model.slice("pkg:effect/".length)
  const args = expr.args
  switch (row) {
    case "Effect#gen":
      return emitGen(expr, ctx)
    case "Effect#succeed":
    case "Effect#fail": {
      if (args.length !== 1) return refuse("TSL-E500", `\`Effect.${row.slice(7)}\` takes one argument (EL-COMP-011 §4)`)
      // The argument lands in the row's channel (`A` of `succeed`, `E` of `fail`) as it is: no flow site converts the
      // argument of a row, so a value of another Lean type (a variant record into its `_tag` union, under
      // `Effect.fail<Fault>({ … })`) has no emission in v0, refused, never a term Lean rejects.
      const { A: okType, E: errType } = channelsOf(expr.type, `\`Effect.${row.slice(7)}\``, ctx)
      const slot = row === "Effect#succeed" ? okType : errType
      if (!sameLean(args[0]!.type, slot, ctx)) {
        return refuse("TSL-E500", `the argument of \`Effect.${row.slice(7)}\` is a \`${channel(args[0]!.type, EMPTY, ctx)}\` where its channel is \`${channel(slot, EMPTY, ctx)}\`: a value conversion into the channel has no emission in v0 (EL-COMP-011 §4)`)
      }
      const a = operand(args[0], `\`Effect.${row.slice(7)}\``, ctx)
      return { bindings: a.bindings, doc: raw(ascribed(`${LIB}.${row === "Effect#succeed" ? "succeed" : "fail"} ${print(paren(a.doc))}`, expr.type, ctx)) }
    }
    case "Effect#sync": {
      // The model's `sync` cannot raise a typed failure, and a JavaScript exception in the thunk is a defect (§4 `sync`).
      // In an effect scope the only way the thunk's emission can raise one is a call lifted by `liftJs` (a `throw`, a
      // `try`, a declared thrower, a function value and an external are refused there): a thunk that lifts one refuses.
      // Every other binding (arithmetic, a narrowing read) fails only with a model error, the honest out-of-model stop
      // (`EffM` carries it unchanged): the thunk is then the effect lambda of its bindings, run on each run.
      const { A, E, R } = channelsOf(expr.type, "`Effect.sync`", ctx)
      const thunk = args[0]
      if (args.length !== 1 || thunk === undefined || thunk.k !== "lambda" || thunk.params.length !== 0 || Array.isArray(thunk.body)) {
        return refuse("TSL-E500", "`Effect.sync` whose thunk is not an arrow of no parameter with an expression body has no emission (EL-COMP-011 §4 `sync`)")
      }
      const { inner, frame } = effectScope(ctx, A, E, R, new Map(ctx.locals))
      const before = lifted
      const e = ctx.emit.expr(thunk.body as TsirExpr, inner)
      if (lifted !== before) {
        return refuse("TSL-E500", "the thunk of `Effect.sync` may fail (it calls a function that throws): the model's `sync` cannot fail, so the thunk must be a pure, total term (EL-COMP-011 §4 `sync`)")
      }
      if (e.bindings.length === 0) return { bindings: [], doc: raw(ascribed(`${LIB}.sync (fun _ => ${renderDoc(e.doc)})`, expr.type, ctx)) }
      return { bindings: [], doc: raw(effectLambda([...e.bindings, `pure ${renderDoc(paren(e.doc))}`], frame, A, ctx)) }
    }
    case "Effect#map":
    case "Effect#flatMap": {
      const what = `\`Effect.${row.slice(7)}\``
      if (args.length !== 2) return refuse("TSL-E500", `${what} takes an effect and a function (the data-first form, EL-COMP-011 §4)`)
      const { A, E, R } = channelsOf(expr.type, what, ctx)
      const ea = operand(args[0], what, ctx)
      const source = embedTerm(print(paren(ea.doc)), args[0]!.type, E, R, ctx)
      const f = callback(args[1], row === "Effect#flatMap" ? "flatMap" : "map", E, R, row === "Effect#flatMap" ? { B: A } : null, channelsOf(args[0]!.type, what, ctx).A, ctx)
      const term = f.plain ? `${LIB}.mapM ${f.term} ${source}` : `${LIB}.flatMapM ${f.term} ${source}`
      return { bindings: ea.bindings, doc: raw(ascribed(row === "Effect#map" ? asSuccess(term, f.given, { A, E, R }, what, ctx) : term, expr.type, ctx)) }
    }
    case "Effect#catch": {
      if (args.length !== 2) return refuse("TSL-E500", "`Effect.catch` takes an effect and a handler (EL-COMP-011 §4)")
      // `Effect.catch(fst, () => snd)` is the *orElse* spelling (§4): a handler that ignores the failure.
      const { A, E, R } = channelsOf(expr.type, "`Effect.catch`", ctx)
      const own = channelsOf(args[0]!.type, "`Effect.catch`'s effect", ctx)
      const ea = operand(args[0], "`Effect.catch`", ctx)
      // The protected effect keeps its own error type (the handler receives it); only its requirement embeds, and its
      // success is the row's (`A1 | A2`: a `never` side maps by `Empty.elim`).
      const source = atSuccess(embedTerm(print(paren(ea.doc)), args[0]!.type, own.E, R, ctx), own.A, A, own.E, R, "`Effect.catch`'s effect", ctx)
      const h = callback(args[1], "catch", E, R, { B: A }, own.E, ctx)
      return { bindings: ea.bindings, doc: raw(ascribed(`${LIB}.catchFail ${source} ${h.term}`, expr.type, ctx)) }
    }
    case "Effect#catchTag": {
      if (args.length !== 3) return refuse("TSL-E500", "`Effect.catchTag` takes an effect, one tag and a handler (EL-COMP-011 §4)")
      const { A, E, R } = channelsOf(expr.type, "`Effect.catchTag`", ctx)
      const tag = args[1]!
      if (tag.k !== "lit" || typeof tag.value !== "string") return refuse("TSL-E500", "`Effect.catchTag` with a tag that is not one string literal has no emission (EL-COMP-011 §4)")
      const own = channelsOf(args[0]!.type, "`Effect.catchTag`'s effect", ctx)
      const union = unionOf(unaliased(own.E, ctx.program.facts.types), ctx.program.facts.types)
      const variant = union?.variants.find((v) => v.tag === tag.value)
      if (union === undefined || union.tagField !== "_tag" || variant === undefined) {
        return refuse("TSL-E500", `\`Effect.catchTag\` over an error type that is not a \`_tag\` union with a \`${tag.value}\` variant has no emission (EL-COMP-011 §4 \`catchTag\`)`)
      }
      // The model's `catchTag` keeps the error type: the unhandled variants fail again as themselves. TypeScript narrows
      // the result's error type to the variants left (`Exclude<E, { _tag: T }>`), a value conversion of each re-raised
      // failure the channel embedding does not perform: refused (v0), never a mistyped failure.
      if (!sameLean(own.E, E, ctx)) {
        return refuse("TSL-E500", `\`Effect.catchTag\` that narrows the error type (\`${channel(own.E, EMPTY, ctx)}\` to \`${channel(E, EMPTY, ctx)}\`) has no emission in v0: the model's \`catchTag\` keeps the error type (EL-COMP-011 §4 \`catchTag\`)`)
      }
      const variantType = { k: "ref", decl: variant.record } as TsirType
      const ea = operand(args[0], "`Effect.catchTag`", ctx)
      const source = atSuccess(embedTerm(print(paren(ea.doc)), args[0]!.type, E, R, ctx), own.A, A, E, R, "`Effect.catchTag`'s effect", ctx)
      // The handler receives the variant's record.
      const h = callback(args[2], "catchTag", E, R, { B: A }, variantType, ctx)
      return { bindings: ea.bindings, doc: raw(ascribed(`${LIB}.catchTag ${asFnName(ctx.lean, union, tag.value)} ${h.term} ${source}`, expr.type, ctx)) }
    }
    case "Effect#result":
    case "Effect#option": {
      const what = `\`Effect.${row.slice(7)}\``
      if (args.length !== 1) return refuse("TSL-E500", `${what} takes one effect (EL-COMP-011 §4)`)
      const { R } = channelsOf(expr.type, what, ctx)
      const own = channelsOf(args[0]!.type, what, ctx)
      const ea = operand(args[0], what, ctx)
      const source = embedTerm(print(paren(ea.doc)), args[0]!.type, own.E, R, ctx)
      return { bindings: ea.bindings, doc: raw(ascribed(`${LIB}.${row === "Effect#result" ? "either" : "option"} ${source}`, expr.type, ctx)) }
    }
    case "Effect#all": {
      // A tuple of effects in sequence (EL-COMP-011 §7): left to right, the first failure short-circuits.
      const { E, R } = channelsOf(expr.type, "`Effect.all`", ctx)
      const tuple = args[0]
      if (args.length !== 1 || tuple === undefined || tuple.k !== "array" || tuple.items.some((i) => i.k !== "item")) {
        return refuse("TSL-E500", "`Effect.all` over anything but a tuple literal of effects has no emission (EL-COMP-011 §7)")
      }
      const members = tuple.items.map((i) => (i as { readonly value: TsirExpr }).value)
      const emitted = members.map((m) => operand(m, "`Effect.all`", ctx))
      const r = freshRecord(ctx)
      const names = members.map(() => ctx.names.fresh("all"))
      const lines = members.map((m, i) => `let ${names[i]} ← ${embedTerm(print(paren(emitted[i]!.doc)), m.type, E, R, ctx)} ${r}`)
      const value = names.length === 0 ? "()" : names.length === 1 ? names[0]! : `(${names.join(", ")})`
      const term = `((fun (${members.length === 0 ? "_" : r} : ${channel(R, "Unit", ctx)}) => do\n${indentBlock([...lines, `pure ${value}`], 4).join("\n")}) : ${tyOf(expr.type, ctx)})`
      return { bindings: emitted.flatMap((e) => e.bindings), doc: raw(term) }
    }
    case "Context#Service": {
      // A port read that is not `yield*`ed (`Tag.use(f)`): `service` of the port's field (EL-COMP-011 §5).
      const key = portKey(expr)
      const { R } = channelsOf(expr.type, "a port read", ctx)
      if (recordOf(R, ctx.program.facts.types)?.fields.some((f) => f.name === key) !== true) return refuse("TSL-E500", `the port read \`${key}\` is not typed by a requirement that holds it (EL-COMP-011 §10)`)
      return { bindings: [], doc: raw(ascribed(`${LIB}.service (fun o => o.${projName(key)})`, expr.type, ctx)) }
    }
    case "Context#Service.op": {
      // A port operation (`port.op(args)`): the operation is a function value of the port's record, whose structure
      // field is `_ → JsResult TslValue (EffM …)`. It runs inside an effect scope, and a JavaScript exception it raises
      // there is a defect (§2): `liftJs`.
      if (!isEffectScope(ctx)) return refuse("TSL-E500", "a port operation outside an `Effect.gen` block or a row's callback has no emission (EL-COMP-011 §3)")
      if (expr.receiver === null) return refuse("TSL-E500", "a port operation without its operation value has no emission (EL-COMP-011 §10)")
      const receiver = ctx.emit.expr(expr.receiver, ctx)
      const operands = operationArguments(args, expr.receiver.type, ctx)
      const applied = [print(paren(receiver.doc)), ...operands.terms].join(" ")
      const name = ctx.names.fresh("op")
      lifted++
      return { bindings: [...receiver.bindings, ...operands.bindings, `let ${name} ← ${LIB}.liftJs (${applied})`], doc: ident(name) }
    }
    default:
      return refuse("TSL-E500", `the Effect row \`${expr.model}\` has no emission (EL-COMP-011 §4)`)
  }
}

/** The lift of a call of a module function, or of a function a module constant holds, inside an effect scope (EL-COMP-011 §2):
 * one that never throws is generic in its error type and is applied as it is (`null`); one that throws an opaque value is
 * lifted by `liftJs` (its exception becomes a defect); any other is refused. A constant has the error type of the
 * function it holds. A function a local holds has the computation's own, which says nothing of its exception. */
export function effectCallLift(callee: string, ctx: DeclarationScope): ((applied: string) => string) | null {
  const decl = callee.startsWith("v:") ? ctx.program.declaration(callee) : undefined
  if (decl === undefined || decl.kind === "type") {
    return refuse("TSL-E500", `a call of the function value ${inSource([callee])} inside an Effect computation has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)`)
  }
  const kind = errorTypeOfDeclaration(callee, ctx.program)
  if (kind === "generic") return null
  if (kind === "opaque") {
    lifted++
    return (applied) => `${LIB}.liftJs (${applied})`
  }
  return refuse("TSL-E500", `a call of \`${callee}\`, which throws a declared type, inside an Effect computation has no emission: a JavaScript exception there is a defect, and the defect channel carries a \`TslValue\` (EL-COMP-011 §2)`)
}
