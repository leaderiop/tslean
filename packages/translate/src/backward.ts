import type { LocalId, TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { idName } from "@ts-lean/tsir"
import type { LeanNames } from "./lean-names.ts"
import { mangleIdent } from "./names.ts"
import { withEmissionNames } from "./scoped-names.ts"

/** Backward-function emission (T-P3-05, spec 007 §4 R-UniqueParam).
 *
 * A function whose parameter is mutated — accepted by
 * `analyzeParamOwnership` only under proven per-call-site uniqueness — is
 * translated as a backward function: the callee returns
 * `(result, updatedParam…)`, and the caller rebinds the argument from the
 * returned pair. This is Aeneas's `&mut` technique adapted to JS
 * (.research/07 §2).
 *
 * The v0 emission spans the bare-rebind subset: every parameter write is
 * a whole-value reassignment of the parameter itself (`p := e`), and the
 * body uses `let`, bare assigns, and `return`. Field-deep parameter
 * mutation needs the record-update encoding and lands with the
 * translator's record work; unsupported statement forms throw here (the
 * front-side analysis marks the rest for later phases, and an unsupported
 * shape must never silently emit a wrong translation).
 *
 * Unlike the forward emission (which types parameters `TsLean.Value`),
 * backward functions carry their REAL parameter types: the updated-value
 * tuple is what the caller's rebinding and the caller-sees-the-update
 * proof consume. */

/** The backward body's expression renderer. Deliberately narrow and
 * self-contained: num literals render as `(.int n)` and checked num ops as
 * `TsLean.JsNum.<op>` — the namespace the library actually defines (the
 * forward emitter's `TsLean.Num.*` path and its `Num.ofInt` literal do not
 * exist in the library; flagged to the translator owners, T-P2-06
 * follow-up). Anything outside the bare-rebind subset throws. */
function renderExpr(expr: TsirExpr, names: LeanNames): { readonly term: string } {
  if (expr.k === "lit" && typeof expr.value === "number" && Number.isSafeInteger(expr.value)) {
    return { term: `(.int ${expr.value})` }
  }
  if (expr.k === "var") {
    const ref = String(expr.ref)
    if (ref.startsWith("l:")) return { term: paramName(names, ref as LocalId, ref) }
    throw new Error(`backward: non-local reference ${ref} is outside the v0 backward subset`)
  }
  if (expr.k === "num") {
    const target = FORWARD_NUM_OPS[expr.op]
    if (target === undefined) throw new Error(`backward: num op ${expr.op} is outside the v0 backward subset`)
    const parts = expr.args.map((arg) => {
      const rendered = renderExpr(arg, names)
      return rendered.term
    })
    return { term: `(${target} ${parts.join(" ")})` }
  }
  throw new Error(`backward: expression ${expr.k} is outside the v0 backward subset`)
}

const FORWARD_NUM_OPS: Readonly<Record<string, string>> = {
  add: "TsLean.JsNum.add",
  sub: "TsLean.JsNum.sub",
  mul: "TsLean.JsNum.mul",
  lt: "TsLean.JsNum.lt",
  le: "TsLean.JsNum.le",
  gt: "TsLean.JsNum.gt",
  ge: "TsLean.JsNum.ge",
  eq: "TsLean.JsNum.eq",
  ne: "TsLean.JsNum.ne",
}

export interface BackwardEmission {
  readonly name: string
  readonly lines: readonly string[]
}

function scalarType(type: { readonly k: string; readonly decl?: string }): string {
  if (type.k === "ref") return idName(type.decl!)
  const scalar: Record<string, string> = {
    num: "TsLean.JsNum",
    bigint: "Int",
    str: "TsLean.JsString",
    bool: "Bool",
    undef: "Unit",
    null: "Unit",
    void: "Unit",
  }
  return scalar[type.k] ?? "TsLean.Value"
}

/** The Lean name of a local: the forward emission's rule (`LeanNames.local`, on a
 * function renamed by `withEmissionNames`), never a parse of the id's text:
 * the text after the last `#` of `l:x#2` is `2`, which `l:y#2` shares
 * (reviewer, T-P0-58). */
function paramName(names: LeanNames, id: LocalId, fallback: string): string {
  return mangleIdent(names.local(String(id)) || fallback)
}

function throwUnionDecl(fn: TsirFunction): readonly string[] {
  if (fn.throws === null || fn.throws.k !== "opaque") return []
  const name = `Thrown_${fn.name.replaceAll(/[^a-zA-Z0-9_]/g, "_")}`
  return [`inductive ${name} where`, `  | thrown (value : TsLean.Value)`, `  deriving Repr, BEq, Inhabited`]
}

function errorTypeName(fn: TsirFunction): string {
  if (fn.throws === null) return "Empty"
  if (fn.throws.k === "ref") return idName(fn.throws.decl)
  return `Thrown_${fn.name.replaceAll(/[^a-zA-Z0-9_]/g, "_")}`
}

/** Emit one backward function. `mutated` lists the parameter ids the
 * ownership analysis accepted. */
export function emitBackwardFunction(source: TsirFunction, mutated: readonly LocalId[], names: LeanNames): BackwardEmission {
  // Parameters are bound first, so they keep their ids and `mutated` still
  // names them; a shadowing local gets a name apart (T-P0-58).
  const fn = withEmissionNames(source, names.isVocabulary)
  const mutatedSet = new Set(mutated)
  const params = fn.params.map((p) => ({ name: paramName(names, p.id, p.name), type: scalarType(p.type as { k: string; decl?: string }), id: p.id }))
  const mutatedParams = params.filter((p) => mutatedSet.has(p.id))
  if (mutatedParams.length === 0) throw new Error(`backward: ${fn.name} has no accepted mutated parameter`)
  const resultType = scalarType(fn.result as { k: string; decl?: string })
  const ε = errorTypeName(fn)
  const tuple = [resultType, ...mutatedParams.map((p) => p.type)].join(" × ")
  const signature = `def ${fn.name} (${params
    .map((p) => `${p.name} : ${p.type}`)
    .join(" ")}) : TsLean.JsResult ${ε} (${tuple}) := do`

  const lines: string[] = [...throwUnionDecl(fn), signature]
  for (const p of mutatedParams) lines.push(`  let mut ${p.name} := ${p.name}`)
  emitBody(fn.body, mutatedParams.map((p) => p.name), lines, "  ", names)
  return { name: fn.name, lines }
}

function emitBody(
  body: readonly TsirStmt[],
  mutatedNames: readonly string[],
  lines: string[],
  indent: string,
  names: LeanNames,
): void {
  for (const statement of body) {
    emitStmt(statement, mutatedNames, lines, indent, names)
  }
}

function emitStmt(
  statement: TsirStmt,
  mutatedNames: readonly string[],
  lines: string[],
  indent: string,
  names: LeanNames,
): void {
  switch (statement.k) {
    case "let": {
      const name = paramName(names, statement.id, statement.name)
      if (statement.init === null) {
        lines.push(`${indent}${name} := (.int 0)`)
        return
      }
      const bind = statement.init.k === "num" ? "←" : ":="
      lines.push(`${indent}${name} ${bind} ${renderExpr(statement.init, names).term}`)
      return
    }
    case "assign": {
      // The supported subset: bare-local rebinds (the parameter itself, or
      // a local). A field/index place needs the record-update encoding.
      if (statement.target.k !== "local") {
        throw new Error(`backward: field/index parameter writes are outside the v0 backward subset (${statement.target.k})`)
      }
      const name = paramName(names, statement.target.local, String(statement.target.local))
      const bind = statement.value.k === "num" ? "←" : ":="
      lines.push(`${indent}${name} ${bind} ${renderExpr(statement.value, names).term}`)
      return
    }
    case "return": {
      const value = statement.value === null ? "(.int 0)" : renderExpr(statement.value, names).term
      lines.push(`${indent}pure (${[value, ...mutatedNames].join(", ")})`)
      return
    }
    default:
      throw new Error(`backward: statement ${statement.k} is outside the v0 backward subset`)
  }
}

/** The caller side: bind the call's result tuple and rebind each mutated
 * argument from it. `callText` is the rendered call (arguments included);
 * `fresh` supplies deterministic fresh names. */
export function emitBackwardCall(
  callText: string,
  mutatedNames: readonly string[],
  fresh: (base: string) => string,
): readonly string[] {
  const names = [fresh("result"), ...mutatedNames.map((n) => fresh(`${n}_updated`))]
  const binding = `let (${names.join(", ")}) ← ${callText}`
  const rebinds = mutatedNames.map((n, i) => `${n} := ${names[i + 1]}`)
  return [binding, ...rebinds]
}

