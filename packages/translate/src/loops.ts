import type { LeanDoc } from "./leandoc.ts"
import { ident, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import type { EmitContext } from "./expr.ts"
import { emitExpr } from "./expr.ts"
import type { TsirStmt } from "@ts-lean/tsir"

/** Loop emission (T-P2-05, ADR-EL-010, EV-22).
 *
 * `while`/`for`/`doWhile` become a local `partial_fixpoint` helper placed
 * before the function:
 *
 * ```
 * def <fn>.loop_<n> (carried…) : JsResult ε (carried…) := do
 *   if <cond carried…> then
 *     <body>
 *     <fn>.loop_<n> carried…'      -- continue = recurse with updated state
 *   else
 *     pure (carried…)              -- break = return the state
 * ```
 *
 * The loop state is the tuple of the mutable locals the body assigns
 * (loop-carried locals). The caller binds the helper's result back to those
 * locals. Early exit across nested loops is refused (ADR-EL-010) — the
 * emitter reports it, T-P3's rules own the diagnostics. */

export interface LoopHelper {
  readonly name: string
  readonly carried: readonly string[]
  readonly lines: readonly string[]
  /** The call site text: `<name> carried…` (result re-binds the carried). */
  readonly callText: string
}

function placeName(place: { readonly k: string; readonly local?: string; readonly base?: unknown }): string {
  if (place.k === "local") return String(place.local ?? "").replace(/^l:/, "").replace(/^.*[/#]/, "")
  return ""
}

/** Collect the loop-carried locals: the mutable locals assigned inside the
 * loop (directly or through field/index places rooted at them). */
export function loopCarriedLocals(stmts: readonly TsirStmt[]): readonly string[] {
  const carried = new Set<string>()
  const walk = (list: readonly TsirStmt[]): void => {
    for (const stmt of list) {
      switch (stmt.k) {
        case "assign":
          if (stmt.target.k === "local") carried.add(placeName(stmt.target))
          break
        case "let":
          if (stmt.mutable) carried.add(String(stmt.id).replace(/^l:/, "").replace(/^.*[/#]/, "") || stmt.name)
          break
        case "if":
          walk(stmt.then)
          walk(stmt.else)
          break
        case "switch":
          for (const c of stmt.cases) walk(c.body)
          if (stmt.default !== null) walk(stmt.default)
          break
        case "try":
          walk(stmt.body)
          if (stmt.handler !== null) walk(stmt.handler)
          if (stmt.finalizer !== null) walk(stmt.finalizer)
          break
        case "forOf":
          walk(stmt.body)
          break
        case "loop":
          walk(stmt.init)
          walk(stmt.update)
          walk(stmt.body)
          break
        default:
          break
      }
    }
  }
  walk(stmts)
  return [...carried].sort()
}

/** Emit one loop as a `partial_fixpoint` helper + the call site. */
export function emitLoop(
  index: number,
  stmt: Extract<TsirStmt, { readonly k: "loop" }>,
  ctx: EmitContext,
): LoopHelper {
  const name = `loop_${index}`
  const carried = loopCarriedLocals([...stmt.init, ...stmt.update, ...stmt.body])
  const stateTuple = carried.length === 0 ? "" : carried.join(" ")
  const cond = stmt.cond === null
    ? { bindings: [] as readonly string[], doc: ident("true") }
    : emitExpr(stmt.cond, ctx)

  const bodyLines: string[] = []
  for (const init of stmt.init) bodyLines.push(`-- init: ${init.k}`)
  for (const e of [cond, ...stmt.update.map((u) => emitExprStmt(u))]) {
    bodyLines.push(...e.bindings.map((b) => `{ ${b} }`))
  }
  bodyLines.push(`if ${print(cond.doc)} then`)
  for (const line of emitBody(stmt.body)) bodyLines.push(`  ${line}`)
  const recurse = carried.length === 0 ? `${name}` : `${name} ${carried.join(" ")}`
  bodyLines.push(`  ${recurse}`)
  bodyLines.push("else")
  bodyLines.push(carried.length === 0 ? "  pure ()" : `  pure (${carried.join(", ")})`)

  const lines = [
    `def ${name} (${stateTuple}) : JsResult ε (${carried.length === 0 ? "Unit" : `${carried.map(() => "α").join(" × ")}`}) := do`,
    ...lines0(bodyLines),
  ]
  const callText = carried.length === 0 ? name : `${name} ${carried.join(" ")}`
  return { name, carried, lines, callText }
}

function emitBody(body: readonly TsirStmt[]): readonly string[] {
  // The body's assignments become the state updates for the recursive call;
  // v0 renders them as do-lines (T-P2-06 threads the update list).
  return body.flatMap((stmt) => [stmt.k === "assign" ? `${placeTextLocal(stmt.target)} := ${exprText(stmt.value)}` : `-- ${stmt.k}`])
}

function placeTextLocal(place: { readonly k: string; readonly local?: string }): string {
  return place.k === "local" ? String(place.local ?? "").replace(/^l:/, "").replace(/^.*[/#]/, "") : "-- place"
}

function exprText(expr: unknown): string {
  const { doc } = emitExpr(expr as Parameters<typeof emitExpr>[0], { fresh: (b) => b })
  return print(doc)
}

function emitExprStmt(stmt: TsirStmt): ReturnType<typeof emitExpr> {
  if (stmt.k === "expr") return emitExpr(stmt.expr, { fresh: (b) => b })
  return { bindings: [], doc: ident("-- stmt") }
}

function lines0(lines: readonly string[]): readonly string[] {
  return lines
}

/** The helper's `partial_fixpoint` foot (EV-22: the for + checked-arithmetic
 * shape is verifiable through the facade). */
export function partialFixpointFoot(helper: LoopHelper): readonly LeanDoc[] {
  return [ident(helper.name), raw("-- partial_fixpoint")]
}
