import { constantFlows, functionFlows } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import type { ProgramFlowContext, TsirConst, TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { emitStmts, unreachableEnd } from "./stmt.ts"
import { emitExpr, tyOf } from "./expr.ts"
import { print } from "./print.ts"
import { mangleIdent } from "./names.ts"
import { leanType } from "./types.ts"
import type { ProgramIndex } from "./program.ts"
import { assignedOuterLocals } from "./loops.ts"
import type { LeanNames } from "./lean-names.ts"
import type { DeclarationScope } from "./scope.ts"
import { refuse } from "./refusal.ts"

/** Declaration emission (T-P2-06, ADR-EL-007/010): ONE function or module constant at a time.
 *
 * Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the
 * thrown type (`TsLean.TslValue` for an opaque thrown value, the record for a
 * declared one) and a generic `{ε : Type}` when the function never throws.
 * Self- and mutual recursion use `partial_fixpoint`; there is NO termination
 * synthesis: termination is a separate proof obligation, not a generation-time
 * synthesis (ADR-EL-007: this is the class of legacy-emitter complexity the
 * new pipeline removes).
 *
 * Which declarations are emitted, in which order, and how the module file is
 * assembled from them is `translation.ts`'s: this file builds the
 * {@link DeclarationScope} of a declaration and emits it. */

/** What a function's `JsResult` is parameterised by: `generic` (the function never throws: `{ε : Type}`), `opaque`
 * (`TsLean.TslValue`: the thrown value has no declared type) or the declared thrown type. */
export type ErrorType = "generic" | "opaque" | { readonly declared: TsirType }

export interface FunctionEmission {
  readonly name: string
  /** The `def`/`partial_fixpoint` lines, in placement order. */
  readonly lines: readonly string[]
  readonly errorType: ErrorType
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
}

export interface ConstantEmission {
  /** The `def` line. */
  readonly lines: readonly string[]
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
}

/** The error type of `fn`: the thrown type when it throws a declared record (`ref`), `opaque` (`TsLean.TslValue`) for
 * an opaque thrown value (the front-end could not name it) or for a function that throws only because it calls (or
 * reads) a thrower, and `generic` when it never throws: it is emitted generic in `{ε : Type}`, so it composes with
 * every caller's error type (an `Empty` fixed at the definition would not unify with a throwing caller's `ε`).
 *
 * The front-end's effect summary is intraprocedural (a caller of a throwing function can still have `throws: null`),
 * so `throws` is the PROGRAM's closure (`ProgramIndex.throws`), across modules (T-P2-55). */
export function errorTypeOf(fn: TsirFunction, throws: boolean): ErrorType {
  if (fn.throws === null) return throws ? "opaque" : "generic"
  if (fn.throws.k === "ref") return { declared: fn.throws }
  return "opaque"
}

/** The Lean text of an error type (`null`: generic). */
function errorTypeText(kind: ErrorType, program: ProgramIndex, lean: LeanNames): string | null {
  if (kind === "generic") return null
  if (kind === "opaque") return "TsLean.TslValue"
  return leanType(kind.declared, { decls: program.facts.types, names: lean })
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` clause after the body and no termination evidence. */
export function emitFunction(source: TsirFunction, recursive: boolean, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): FunctionEmission {
  // Every local is emitted under a name no visible binding shares (T-P0-58).
  const names = lean.forDeclaration(source.id as string)
  const fn = names.source as TsirFunction
  // The effect summary is the ownership contract the translator consumes
  // (T-P3-08, spec 007 §4): a write into a parameter's value is an update the
  // caller observes in JavaScript, which a forward `def` returning only the
  // result would drop. The backward emission (`backward.ts`, T-P3-05) carries
  // it once the front-end admits such a function (T-P2-31 / T-P0-48 narrow
  // TSL-E313/E314); until then any producer that hands one over gets a loud
  // refusal (`TSL-E501`, and `TSL-E507` for its users), never a silent
  // forward def. (`mutatesCaptures` is not consulted: the front-end sets it
  // for any local reassignment, and R-Capture is enforced at lowering,
  // TSL-E302.)
  if (fn.effects.mutatesParams.length > 0) {
    const writes = fn.effects.mutatesParams.map((p) => `its parameter ${String(p)}`)
    refuse("TSL-E501", `writes ${writes.join(", ")}; the forward emission would drop the update (spec 007 §4, backward functions)`)
  }
  // A parameter the body reassigns (`n = n - 1`) is a JS local: it becomes a
  // `let mut` copy (a Lean parameter is immutable).
  const paramNames = new Set(fn.params.map((p) => names.local(String(p.id)) || p.name))
  const reassigned = assignedOuterLocals(fn.body, names.local).filter((name) => paramNames.has(name))
  const locals = new Map<string, TsirType>()
  const kind = errorTypeOf(fn, program.throws(fn.id as string))
  const errorType = errorTypeText(kind, program, lean)
  // Invented names avoid every name of the declaration (T-P2-40): `names.fresh`.
  const scope: DeclarationScope = {
    program,
    lean,
    names,
    errName: errorType ?? "ε",
    thrownType: typeof kind === "object" ? kind.declared : null,
    resultType: fn.result,
    locals,
    flows: functionFlows(fn, flowContext, BUILTIN_FLOW_FACTS),
  }
  const params = fn.params.map((p) => {
    const name = names.local(String(p.id)) || p.name
    locals.set(String(p.id), p.type)
    return { name, text: `(${mangleIdent(name)} : ${tyOf(p.type, scope)})` }
  })
  const binder = errorType === null ? "{ε : Type} " : ""
  const resultType = tyOf(fn.result, scope)
  const signature = `def ${lean.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${errorType ?? "ε"} ${resultType} :=`
  const lines: string[] = [signature.replace(/ +:/, " :")]
  if (fn.body.length === 0) {
    lines.push("  pure ()")
  } else {
    lines.push("  do")
    const body = emitStmts(fn.body, scope)
    const closing = unreachableEnd(fn.body, fn.result)
    const copies = reassigned.map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`)
    for (const line of body.lines.length === 0 ? ["pure ()"] : [...copies, ...body.lines, ...closing]) lines.push(`    ${line}`)
  }
  if (recursive) lines.push("partial_fixpoint")
  return { name: fn.name, lines, errorType: kind, invented: [...names.invented] }
}

/** The pure-vs-monadic emission discipline from T-P2-04 carries: a
 * function whose body needs no `do` bindings emits a pure term. */
export function isPureBody(fn: TsirFunction): boolean {
  return fn.throws === null && fn.effects.throws === false && fn.effects.libEffects.length === 0
}

/** A module constant: `def NAME : T := <pure term>`; a fallible initialiser
 * (one that needs bindings) is refused. */
export function emitConstant(constant: TsirModule["constants"][number], program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): ConstantEmission {
  const names = lean.forDeclaration(constant.id as string)
  const source = names.source as TsirConst
  const value = source.value
  // A constant has no enclosing function to `return` from: its scope's result is `void` (what a lambda inheriting it
  // coerces to is nothing), exactly the "no result type" an unset field used to mean.
  const scope: DeclarationScope = { program, lean, names, errName: "ε", thrownType: null, resultType: { k: "void" }, locals: new Map(), flows: constantFlows(source, flowContext, BUILTIN_FLOW_FACTS) }
  const emitted = emitExpr(value, scope)
  if (emitted.bindings.length > 0) refuse("TSL-E502", "has a fallible initialiser (not a pure term)")
  return { lines: [`def ${lean.site(constant.id as string)} : ${tyOf(constant.type, scope)} := ${print(emitted.doc)}`], invented: [...names.invented] }
}
