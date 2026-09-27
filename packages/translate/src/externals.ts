import type { TsirExternal, TsirType } from "@ts-lean/tsir"
import { mangleIdent } from "./names.ts"
import { withHeader } from "./guard.ts"

/** Render a TSIR type as the Lean type syntax used by external templates.
 * v0 surface: JsNum, String, Bool, record references, arrays. The full type
 * emission is T-P2-03's; externals only need the opaque signature shapes. */
export function renderTsirType(type: TsirType): string {
  switch (type.k) {
    case "num":
      return "JsNum"
    case "str":
      return "String"
    case "bool":
      return "Bool"
    case "ref":
      return mangleIdent(type.decl.replace(/^[^#]*#/, ""))
    case "array":
      return `List (${renderTsirType(type.elem as TsirType)})`
    case "option":
      return `Option (${renderTsirType(type.some as TsirType)})`
    default:
      return "JsResult.Effect.Anonymous"
  }
}

/** The Lean opaque declaration for one external callee. `opaque`, never
 * `axiom`: `opaque f : A → JsResult ε B` elaborates against the `Inhabited`
 * instance TsLean provides for `JsResult`, while `axiom` would bypass the
 * kernel (ADR-EL-013). */
export function renderExternal(external: TsirExternal): string {
  const name = external.id.replace(/^x:/, "")
  const mangled = mangleIdent(name)
  const params = external.params
    .map((param) => renderTsirType(param))
    .join(" → ")
  const result = renderTsirType(external.result)
  const signature =
    params === "" ? result : `${params} → ${result}`
  return `opaque ${mangled} : ${signature}`
}

/** Render the whole `FunsExternal_Template.lean` for a module: the generated
 * header (content-hash guarded) plus one opaque declaration per external. */
export function renderExternalTemplate(externals: readonly TsirExternal[]): string {
  const body = [
    "/-! External callees observed in this module. Copy this file to",
    "FunsExternal.lean and fill in the definitions; the template is",
    "regenerated on every run and never overwrites the user-owned file. -/",
    "",
    ...externals.map((external) => renderExternal(external)),
  ].join("\n")
  return withHeader(body)
}
