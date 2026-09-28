import type { LeanDoc } from "./leandoc.ts"
import { ident, leanDo, raw } from "./leandoc.ts"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { emitStmts, renderDoc } from "./stmt.ts"
import type { EmitContext } from "./expr.ts"
import { emitExpr } from "./expr.ts"

/** Function emission (T-P2-06, ADR-EL-007/010).
 *
 * Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the
 * thrown-type union (`Empty` when the function never throws — an
 * uninhabited error type makes `.error` unreachable). Self- and mutual
 * recursion use `partial_fixpoint` (a `mutual` block ordered by id);
 * there is NO termination synthesis (the two Lean modifiers other emitters
 * append): termination is a separate proof obligation, not a generation-time
 * synthesis (ADR-EL-007: this is the class of legacy-emitter complexity the
 * new pipeline removes). */

export interface FunctionEmission {
  readonly name: string
  /** The `def`/`partial_fixpoint` lines, in placement order. */
  readonly lines: readonly string[]
}

/** The Lean error-type name for a function: `Empty` when `throws` is null
 * (never throws → `.error` unreachable), otherwise the thrown union. */
export function errorTypeName(fn: TsirFunction): string {
  if (fn.throws === null) return "Empty"
  const k = fn.throws.k
  if (k === "ref") return fn.throws.decl.replace(/^t:[^#]*#/, "")
  return `Thrown_${sanitize(fn.name)}`
}

function sanitize(name: string): string {
  return name.replaceAll(/[^a-zA-Z0-9_]/g, "_")
}

function throwUnionDecl(fn: TsirFunction): readonly string[] {
  if (fn.throws === null || fn.throws.k !== "opaque") return []
  const name = errorTypeName(fn)
  return [`inductive ${name} where`, `  | thrown (value : TsLean.Value)`, `  deriving Repr, BEq, Inhabited`]
}

/** Recursion detection: which functions of the module reference which. */
export function callGraph(module: TsirModule): ReadonlyMap<string, readonly string[]> {
  const graph = new Map<string, string[]>()
  const namesOf = module.functions.map((f) => f.name)

  const addCallee = (fnName: string, callee: string): void => {
    const name = callee.replace(/^l:/, "").replace(/^v:[^#]*#/, "").replace(/^.*[/#]/, "")
    const arr = graph.get(fnName) ?? []
    arr.push(name)
    graph.set(fnName, arr)
  }

  const visitExpr = (owner: string, value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) {
      for (const item of value) visitExpr(owner, item)
      return
    }
    const view = value as Record<string, unknown>
    if (view.k === "call") addCallee(owner, String(view.callee))
    for (const key of ["args", "l", "r", "arg", "test", "then", "else", "receiver", "value", "obj", "index", "base"]) {
      visitExpr(owner, view[key])
    }
  }

  const visitStmt = (owner: string, value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) {
      for (const item of value) visitStmt(owner, item)
      return
    }
    const view = value as Record<string, unknown>
    if (view.value !== undefined) visitExpr(owner, view.value)
    if (view.expr !== undefined) visitExpr(owner, view.expr)
    if (view.init !== undefined && !Array.isArray(view.init)) visitExpr(owner, view.init)
    if (view.cond !== undefined && !Array.isArray(view.cond)) visitExpr(owner, view.cond)
    for (const key of ["then", "else", "body", "update", "handler", "finalizer", "default"]) {
      visitStmt(owner, view[key])
    }
    if (view.cases !== undefined) visitStmt(owner, view.cases)
  }

  for (const fn of module.functions) {
    graph.set(fn.name, [])
    visitStmt(fn.name, fn.body)
  }
  void namesOf
  return graph
}

/** The functions in a `mutual` block: strongly-connected components of the
 * call graph with more than one member (self-recursion needs no mutual). */
export function mutualGroups(module: TsirModule): readonly (readonly string[])[] {
  const graph = callGraph(module)
  const names = module.functions.map((f) => f.name)
  const groups: string[][] = []
  const assigned = new Set<string>()
  for (const name of names) {
    if (assigned.has(name)) continue
    const group = [name]
    assigned.add(name)
    for (const other of names) {
      if (other === name || assigned.has(other)) continue
      const a = graph.get(name) ?? []
      const b = graph.get(other) ?? []
      if (a.includes(other) && b.includes(name)) {
        group.push(other)
        assigned.add(other)
      }
    }
    if (group.length > 1) groups.push([...group].sort())
    else groups.push([name])
  }
  return groups
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` modifier and no termination evidence. */
export function emitFunction(fn: TsirFunction, module: TsirModule, recursive: boolean, ctx: EmitContext): FunctionEmission {
  const params = fn.params.map((p) => String(p.id).replace(/^l:/, "").replace(/^.*[/#]/, "") || p.name)
  const ε = errorTypeName(fn)
  const result = typeText(fn.result)
  const signature = `def ${fn.name} (${params.map((p) => `${p} : TsLean.Value`).join(" ")}) : JsResult ${ε} ${result} :=`
  const lines: string[] = [...throwUnionDecl(fn), recursive ? `partial_fixpoint ${signature}` : signature]
  const body = emitStmts(fn.body, ctx)
  if (fn.body.length === 0) {
    lines.push(`  pure (TsLean.Value.undef)`)
  } else {
    lines.push("  do")
    for (const line of body.lines) lines.push(`    ${line}`)
  }
  return { name: fn.name, lines }
}

function typeText(type: { readonly k: string; readonly decl?: string }): string {
  if (type.k === "ref") return type.decl!.replace(/^t:[^#]*#/, "")
  const scalar: Record<string, string> = {
    num: "TsLean.JsNum", bigint: "Int", str: "TsLean.JsString", bool: "Bool",
    undef: "Unit", null: "Unit", void: "Unit",
  }
  return scalar[type.k] ?? "TsLean.Value"
}

/** The pure-vs-monadic emission discipline from T-P2-04 carries: a
 * function whose body needs no `do` bindings emits a pure term. */
export function isPureBody(fn: TsirFunction): boolean {
  return fn.throws === null && fn.effects.throws === false && fn.effects.libEffects.length === 0
}

/** Assemble a module's function block (helpers first, then defs, mutual
 * blocks grouped and ordered by id). */
export function emitFunctions(module: TsirModule, ctx: EmitContext): readonly string[] {
  const groups = mutualGroups(module)
  const byName = new Map(module.functions.map((f) => [f.name, f]))
  const lines: string[] = []
  for (const group of groups) {
    const recursive = group.length > 1 || bodyCallsSelf(byName.get(group[0]!), module)
    if (group.length > 1) {
      lines.push("mutual")
      for (const name of group) {
        const fn = byName.get(name)!
        for (const line of emitFunction(fn, module, true, ctx).lines) lines.push(`  ${line}`)
      }
      lines.push("end")
    } else {
      const fn = byName.get(group[0]!)!
      lines.push(...emitFunction(fn, module, recursive, ctx).lines)
    }
  }
  return lines
}

function bodyCallsSelf(fn: TsirFunction | undefined, module: TsirModule): boolean {
  if (fn === undefined) return false
  const graph = callGraph(module)
  return (graph.get(fn.name) ?? []).includes(fn.name)
}

/** The module's function block as one LeanDoc. */
export function emitFunctionBlock(module: TsirModule, ctx: EmitContext): LeanDoc {
  return leanDo(emitFunctions(module, ctx).map((l) => raw(l)))
}
