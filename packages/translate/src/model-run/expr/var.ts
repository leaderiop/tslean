import { idName } from "@ts-lean/tsir"
import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { constantValue, functionValue } from "../calls.ts"
import { narrowed } from "../claims.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { inSource } from "../../refusal.ts"
import { Undecided } from "../stops.ts"
import type { Frame, Scope, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** The read of a local or of a declaration. */

export function* evalVar(run: Run, e: Extract<TsirExpr, { readonly k: "var" }>, scope: Scope, _fr: Frame, use: ConversionOverride): Walk<Value> {
  const ref = String(e.ref)
  if (ref.startsWith("l:")) {
    const cell = scope.find(ref)
    if (cell === undefined) throw new Undecided(`the unknown local ${inSource([ref])}`)
    run.hold(cell.held)
    return narrowed(run, cell.v, e, cell.t, `reading \`${idName(ref)}\` at ${at(e)}`, scope, use)
  }
  const decl = run.program.declaration(ref)
  if (decl === undefined) throw new Undecided(`the unknown declaration \`${ref}\``)
  if (decl.kind === "function") return functionValue(run, decl.node)
  if (decl.kind !== "constant") throw new Undecided(`the type \`${ref}\` read as a value`)
  return narrowed(run, yield* constantValue(run, ref), e, run.program.facts.constants.get(ref), `reading \`${idName(ref)}\` at ${at(e)}`, scope, use)
}
