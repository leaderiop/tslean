/** Calls whose result the program does not fix (T-P6-89; EL-COMP-013 §3).
 *
 * An `extCall` is emitted as one `opaque` Lean constant applied to its operands (`packages/translate/src/externals.ts`), so
 * two calls with equal operands are equal by `rfl`: `Math.random() - Math.random() = 0` had a proof, and so had
 * `performance.now() - performance.now() = 0`. That is only true of an external that is a function of its operands. The
 * built-in catalogue says which are (`externalFixity`), and a registry entry can say it of a package function
 * (`LibraryModelEntry.deterministic`; none does today); a declaration that calls any other is refused, wherever the call
 * sits: one call is enough, because two calls of the declaration are then equal too. A clock read has a model and is no
 * external (`clock.ts`); randomness and the rest have none. */
import { walkExpr, walkStmts, type DeclId, type LibModelId, type SourceSpan, type TsirExpr, type TsirProgram, type TsirVisitor } from "@ts-lean/tsir"
import { externalFixity } from "@ts-lean/tsir/builtins"
import type { LateRefusal } from "./lower/module.ts"
import type { LibraryRegistry } from "./registry/index.ts"

type ExternalCall = Extract<TsirExpr, { readonly k: "extCall" }>

/** Why the call has no value in the model, or `null` when its operands fix its result. */
function problem(call: ExternalCall, registry: LibraryRegistry): string | null {
  const fixity = externalFixity(call.ext)
  const name = call.ext.replace(/^x:/, "")
  if (fixity === "fixed" || registry.get(`pkg:${name}` as LibModelId)?.deterministic === true) return null
  const why = fixity === "varies" ? "gives a result its arguments do not determine" : "is an external the model knows nothing about: its result may differ between two calls with the same arguments"
  return `\`${name}\` ${why}, and the model would hold it as one fixed function of them, so two calls would be provably equal (T-P6-89)`
}

/** The declarations that call an external whose result its operands do not fix, each refused `TSL-E214` at its first such call. */
export function externalReadRefusals(program: TsirProgram, registry: LibraryRegistry): readonly LateRefusal[] {
  const out: LateRefusal[] = []
  const judge = (decl: DeclId, walk: (visitor: TsirVisitor) => void): void => {
    let first: { readonly why: string; readonly span: SourceSpan } | undefined
    walk({
      expr: (e) => {
        if (first !== undefined || e.k !== "extCall") return
        const why = problem(e, registry)
        if (why !== null) first = { why, span: e.span }
      },
    })
    if (first !== undefined) out.push({ decl, code: "TSL-E214", message: `line ${first.span.line}: ${first.why}`, span: first.span })
  }
  for (const module of program.modules) {
    for (const constant of module.constants) judge(constant.id, (visitor) => walkExpr(constant.value, visitor))
    for (const fn of module.functions) judge(fn.id, (visitor) => walkStmts(fn.body, visitor))
  }
  return out
}
