import { recordOf, restSplit, unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { DeclarationScope } from "./scope.ts"
import type { Emission } from "./expr.ts"
import { emitExpr, indentBlock, tyOf } from "./expr.ts"
import { emitStmts, renderDoc, unreachableEnd } from "./stmt.ts"
import { conversion, leanKey } from "./convert.ts"
import { rebindStatements } from "./builders.ts"
import { ident, paren, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import { mangleIdent, projName } from "./names.ts"
import { refuse, TranslatorRefusal } from "./refusal.ts"
import { EFFECT_MODEL, isNeverType } from "./types.ts"
import { asFnName, unionOf } from "./unions.ts"
import { errorTypeOf } from "./scope.ts"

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

/** The Lean namespace of the adapter's model. */
const LIB = "TsLean.Lib.Effect"
/** Lean's empty type, spelled from the root (a source local named `Empty` cannot capture it; `types.ts`). */
const EMPTY = "_root_.Empty"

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

/** Is `ctx` (or the scope it was copied from) an effect scope: does its `do` block run in `JsResult (EffFault E)`? */
export function isEffectScope(ctx: DeclarationScope): boolean {
  return ctx.errName.startsWith(`(${LIB}.EffFault `)
}

/** A channel's Lean type (`never` is `Empty`, or `Unit` as a requirement). */
function channel(t: TsirType, never: string, ctx: DeclarationScope): string {
  return isNeverType(t) ? never : tyOf(t, ctx)
}

/** The channels of an Effect type: what it succeeds with, fails with and requires (EL-COMP-011 §2). */
interface Channels {
  readonly A: TsirType
  readonly E: TsirType
  readonly R: TsirType
}

/** The channels of an Effect type (through aliases), or `undefined`. */
export const effectChannels = (type: TsirType, ctx: DeclarationScope): Channels | undefined => channelsIn(type, ctx.program.facts.types)

/** {@link effectChannels} over the declarations `decls`, before the program is indexed (`held-types.ts`). */
export function channelsIn(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Channels | undefined {
  const t = unaliased(type, decls)
  if (t.k !== "lib" || t.model !== EFFECT_MODEL || t.args.length !== 3) return undefined
  const [A, E, R] = t.args as readonly [TsirType, TsirType, TsirType]
  return { A, E, R }
}

function channelsOf(type: TsirType, what: string, ctx: DeclarationScope): Channels {
  return effectChannels(type, ctx) ?? refuse("TSL-E500", `${what} is not typed as an \`Effect<A, E, R>\` (EL-COMP-011 §10)`)
}

/** Are two TSIR types one Lean type? */
function sameLean(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  if (isNeverType(a) || isNeverType(b)) return isNeverType(a) && isNeverType(b)
  const ka = leanKey(a, ctx)
  return ka !== undefined && ka === leanKey(b, ctx)
}

/** The projection `π : R → R1` of the services record (EL-COMP-011 §4): `null` when `R1` is `R`; `fun _ => ()` for a
 * closed effect (`R1 = never`); the sub-record of the ports `R1` names, each read from `R`. Refused when `R1` has a port
 * `R` does not. */
function projectionOf(R1: TsirType, R: TsirType, ctx: DeclarationScope): string | null {
  if (sameLean(R1, R, ctx)) return null
  if (isNeverType(R1)) return "(fun _ => ())"
  const inner = recordOf(R1, ctx.program.facts.types)
  const outer = recordOf(R, ctx.program.facts.types)
  if (inner === undefined || outer === undefined) return refuse("TSL-E500", `the requirement \`${tyOf(R1, ctx)}\` does not embed into \`${channel(R, "Unit", ctx)}\` (EL-COMP-011 §4: a requirement set embeds when it is a subset)`)
  const fields = inner.fields.map((f) => {
    const own = outer.fields.find((o) => o.name === f.name)
    if (own === undefined || own.optional !== f.optional || !sameLean(own.type, f.type, ctx)) {
      return refuse("TSL-E500", `the requirement \`${tyOf(R1, ctx)}\` does not embed into \`${tyOf(R, ctx)}\`: its port \`${f.name}\` is not one of the enclosing requirement's (EL-COMP-011 §4)`)
    }
    const name = projName(f.name)
    return `${name} := o.${name}`
  })
  return `(fun o => ({ ${fields.join(", ")} } : ${tyOf(R1, ctx)}))`
}

/** The injection `ι : E1 → E` of the typed failure (EL-COMP-011 §4): `null` when `E1` is `E` (one Lean type);
 * `Empty.elim` for `never`. A proper sub-union (`"A"` into `"A" | "B"` as distinct carriers, a record into a union) would
 * re-tag each failure by the union's injection, a value conversion the one conversion point (`convert.ts`) does not
 * enumerate for a channel: refused in v0. */
function injectionOf(E1: TsirType, E: TsirType, ctx: DeclarationScope): string | null {
  if (sameLean(E1, E, ctx)) return null
  if (isNeverType(E1)) return `(fun x => ${EMPTY}.elim x)`
  return refuse("TSL-E500", `the error type \`${channel(E1, EMPTY, ctx)}\` embeds into \`${channel(E, EMPTY, ctx)}\` only by a union injection, which has no emission in v0 (EL-COMP-011 §4: the channels must be one type, or the embedded one \`never\`)`)
}

/** `term` (an `EffM R1 E1 A` of TSIR type `from`) at the channels `E`, `R` (EL-COMP-011 §4): unchanged when they are its
 * own, else `TsLean.Lib.Effect.embed π ι term`. */
export function embedTerm(term: string, from: TsirType, E: TsirType, R: TsirType, ctx: DeclarationScope): string {
  const own = channelsOf(from, "the embedded value", ctx)
  const pi = projectionOf(own.R, R, ctx)
  const iota = injectionOf(own.E, E, ctx)
  if (pi === null && iota === null) return term
  return `(${LIB}.embed ${pi ?? "(fun x => x)"} ${iota ?? "(fun x => x)"} ${term})`
}

/** The conversion of an Effect value between two Effect types (a flow site, `convert.ts`): the channels embed and the
 * success value converts under `mapM`. `undefined` when either type is not an Effect. */
export function effectConversion(from: TsirType, to: TsirType, ctx: DeclarationScope, success: (from: TsirType, to: TsirType) => ((term: string) => string) | "identity" | undefined): ((term: string) => string) | "identity" | undefined {
  const src = effectChannels(from, ctx)
  const dst = effectChannels(to, ctx)
  if (src === undefined || dst === undefined) return undefined
  let pi: string | null
  let iota: string | null
  try {
    pi = projectionOf(src.R, dst.R, ctx)
    iota = injectionOf(src.E, dst.E, ctx)
  } catch (error) {
    if (error instanceof TranslatorRefusal) return undefined
    throw error
  }
  const value = isNeverType(src.A) ? ((term: string) => `(${EMPTY}.elim ${term})`) : success(src.A, dst.A)
  if (value === undefined) return undefined
  if (pi === null && iota === null && value === "identity") return "identity"
  return (term) => {
    const embedded = pi === null && iota === null ? term : `(${LIB}.embed ${pi ?? "(fun x => x)"} ${iota ?? "(fun x => x)"} ${term})`
    return value === "identity" ? embedded : `(${LIB}.mapM (fun x => ${value("x")}) ${embedded})`
  }
}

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
  const body = rebindStatements(gen.body, ctx.rebindings)
  const lines = [...emitStmts(body, inner).lines, ...unreachableEnd(body, A)]
  return { bindings: [], doc: raw(effectLambda(lines, frame, A, ctx)) }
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
  const e = emitExpr(operand, ctx)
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

/** The value of type `given` that a row hands to its callback, at the parameter `own` the callback declares (T-P6-258): the Lean
 * binder of the callback, and what stands between it and the body. A callback that declares the type it is given binds the value
 * itself; any other binds what the one conversion point makes of it (`convert.ts`), and a rest parameter the list of that one
 * value. The argument of a row is at no flow site, so the front end has not looked for an excess own key of the value: a conversion
 * that fills a field with `none` is refused, as one that does not exist is. */
function parameterOf(own: Lambda["params"][number], fn: TsirType, given: TsirType, what: string, ctx: DeclarationScope): { readonly binder: string; readonly landing: string } {
  const name = mangleIdent(ctx.lean.local(String(own.id)) || own.name)
  const elem = fn.k === "fn" ? restSplit(fn).elem : undefined
  const at = { rule: "parameter", path: `${what}'s callback`, calling: true } as const
  const landed = conversion(given, elem ?? own.type, at, ctx)
  if (landed instanceof TranslatorRefusal) throw landed
  if (landed.k === "identity" && elem === undefined) return { binder: `(${name} : ${tyOf(own.type, ctx)})`, landing: "" }
  if (landed.k !== "identity" && (landed.k !== "term" || landed.absent.length > 0)) {
    return refuse("TSL-E512", `${at.rule} at ${at.path}: the value the row hands over converts through a position nothing checks for an excess key (${landed.k === "term" ? landed.absent.join(", ") : landed.k})`)
  }
  const handed = ctx.names.fresh("p")
  const value = landed.k === "identity" ? handed : landed.apply(handed)
  // A value that is not read (`undefined` into an option): `_`, for Lean's unused-variable linter.
  return { binder: `(${value.includes(handed) ? handed : "_"} : ${tyOf(given, ctx)})`, landing: `let ${name} : ${tyOf(own.type, ctx)} := ${elem === undefined ? value : `[${value}]`}; ` }
}

/** A row's callback (`(x) => body`, or `() => body`, which ignores its argument; an expression body) as a Lean function
 * into `EffM R E B`: `body` is emitted in an effect scope of the row's channels. `param` is the type of the value the
 * row hands the callback, converted to the parameter the arrow declares (`parameterOf`). `effectful`: the body is an Effect
 * (`flatMap`, `catch`, `catchTag`), embedded into the channels and brought to the row's success type `B` (`atSuccess`);
 * else (`map`) a plain value, and a `pure` body is the plain function `fun x => v` (`plain`). */
function callback(fn: TsirExpr | undefined, what: string, E: TsirType, R: TsirType, effectful: { readonly B: TsirType } | null, param: TsirType, ctx: DeclarationScope): { readonly term: string; readonly plain: boolean } {
  if (fn === undefined || fn.k !== "lambda" || fn.params.length > 1 || Array.isArray(fn.body)) {
    return refuse("TSL-E500", `${what} whose callback is not an arrow of at most one parameter with an expression body has no emission (EL-COMP-011 §4, v0)`)
  }
  const lambda = fn as Lambda
  const locals = new Map(ctx.locals)
  const own = lambda.params[0]
  if (own !== undefined) locals.set(String(own.id), own.type)
  const { binder, landing } = own === undefined ? { binder: `(_ : ${channel(param, EMPTY, ctx)})`, landing: "" } : parameterOf(own, lambda.type, param, what, ctx)
  const body = lambda.body as TsirExpr
  // What the callback gives is of its result type: a body that is a claimed record keeps the type it is read at (T-P6-225).
  const given = lambda.type.k === "fn" ? lambda.type.result : body.type
  if (effectful !== null) {
    const { B } = effectful
    const result = channelsOf(given, `${what}'s callback result`, ctx).A
    const { inner, frame } = effectScope(ctx, B, E, R, locals)
    const e = emitExpr(body, inner)
    const embedded = atSuccess(embedTerm(renderDoc(paren(e.doc)), given, E, R, inner), result, B, E, R, `${what}'s callback`, ctx)
    if (e.bindings.length === 0) return { term: `(fun ${binder} => ${landing}${embedded})`, plain: false }
    frame.used = true
    return { term: `(fun ${binder} => ${landing}${effectLambda([...e.bindings, `${embedded} ${frame.r}`], frame, B, ctx)})`, plain: false }
  }
  const B = given
  const { inner, frame } = effectScope(ctx, B, E, R, locals)
  const e = emitExpr(body, inner)
  if (e.bindings.length === 0) return { term: `(fun ${binder} => ${landing}${renderDoc(e.doc)})`, plain: true }
  return { term: `(fun ${binder} => ${landing}${effectLambda([...e.bindings, `pure ${renderDoc(paren(e.doc))}`], frame, B, ctx)})`, plain: false }
}

/** One argument of a row, emitted in the enclosing scope (a JavaScript argument is evaluated where the row is called). */
function operand(expr: TsirExpr | undefined, what: string, ctx: DeclarationScope): Emission {
  if (expr === undefined) return refuse("TSL-E500", `${what} is missing an argument (EL-COMP-011 §10)`)
  return emitExpr(expr, ctx)
}

const ascribed = (term: string, type: TsirType, ctx: DeclarationScope): string => `(${term} : ${tyOf(type, ctx)})`

/** The absent value of a parameter of type `type` that the call of a port operation omits, by the rule of a call of the program
 * (`expr.ts#omittedArguments`): it is at no flow site, so it is no conversion. `undefined` for a type that has none. */
function absentArgument(type: TsirType, ctx: DeclarationScope): string | undefined {
  const at = unaliased(type, ctx.program.facts.types)
  if (at.k === "undef" || at.k === "void") return "()"
  return at.k !== "option" ? undefined : at.none === "both" ? "TsLean.Nilable.undef" : "none"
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
  const given = args.map((a) => emitExpr(a, ctx))
  const omitted = fixed.slice(args.length).map((to, k) => absentArgument(to, ctx) ?? refuse("TSL-E500", `a port operation called without its parameter ${args.length + k + 1} of ${fixed.length}, which is not optional, has no emission (a non-optional parameter has no absent value to pass)`))
  const passed = given.slice(0, fixed.length).map((e) => print(paren(e.doc)))
  const list = elem === undefined ? [] : [`[${given.slice(fixed.length).map((e) => print(e.doc)).join(", ")}]`]
  const terms = [...passed, ...omitted, ...list]
  return { bindings: given.flatMap((e) => e.bindings), terms: terms.length === 0 ? ["()"] : terms }
}

/** The channel of its first argument, the computation it is given, whose value each row that takes a callback hands to it
 * (EL-COMP-011 §4): what the computation succeeds with, or what it fails with (`catchTag` hands on a variant of that). */
const HANDS: ReadonlyMap<string, "A" | "E"> = new Map([
  ["map", "A"],
  ["flatMap", "A"],
  ["catch", "E"],
  ["catchTag", "E"],
])

/** The row of `Effect` that `expr` is a call of (`map`), or `undefined`. Each is generic in the channels of the computations it is
 * given; a port read or a port operation is no such row: it takes its arguments at the types the port declares. */
export function effectRowOf(expr: TsirExpr): string | undefined {
  const prefix = "pkg:effect/Effect#"
  return expr.k === "libCall" && expr.model.startsWith(prefix) ? expr.model.slice(prefix.length) : undefined
}

/** The type of the value the call `expr` of a row of `Effect` hands to its callback: `undefined` where the row is not known to take one,
 * or its first argument is no computation. */
export function handedByRow(expr: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType | undefined {
  const channel = HANDS.get(effectRowOf(expr) ?? "")
  const given = expr.args[0]
  return channel === undefined || given === undefined ? undefined : channelsIn(given.type, decls)?.[channel]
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
      const e = emitExpr(thunk.body as TsirExpr, inner)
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
      const f = callback(args[1], what, E, R, row === "Effect#flatMap" ? { B: A } : null, channelsOf(args[0]!.type, what, ctx).A, ctx)
      const term = f.plain ? `${LIB}.mapM ${f.term} ${source}` : `${LIB}.flatMapM ${f.term} ${source}`
      return { bindings: ea.bindings, doc: raw(ascribed(term, expr.type, ctx)) }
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
      const h = callback(args[1], "`Effect.catch`", E, R, { B: A }, own.E, ctx)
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
      const h = callback(args[2], "`Effect.catchTag`", E, R, { B: A }, variantType, ctx)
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
      const receiver = emitExpr(expr.receiver, ctx)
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
 * lifted by `liftJs` (its exception becomes a defect); any other is refused. A constant names no thrown type: its error type is
 * open or the opaque one. A function a local holds has the computation's own, which says nothing of its exception. */
export function effectCallLift(callee: string, ctx: DeclarationScope): ((applied: string) => string) | null {
  const decl = callee.startsWith("v:") ? ctx.program.declaration(callee) : undefined
  if (decl === undefined || decl.kind === "type") {
    return refuse("TSL-E500", `a call of the function value \`${callee}\` inside an Effect computation has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)`)
  }
  const fixed = ctx.program.fixedError(callee)
  const kind = decl.kind === "function" ? errorTypeOf(decl.node, fixed, ctx.program.meetsFunctionField(callee)) : fixed ? "opaque" : "generic"
  if (kind === "generic") return null
  if (kind === "opaque") {
    lifted++
    return (applied) => `${LIB}.liftJs (${applied})`
  }
  return refuse("TSL-E500", `a call of \`${callee}\`, which throws a declared type, inside an Effect computation has no emission: a JavaScript exception there is a defect, and the defect channel carries a \`TslValue\` (EL-COMP-011 §2)`)
}
