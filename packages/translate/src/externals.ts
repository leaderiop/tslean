import { createHash } from "node:crypto"
import type { TsirExternal, TsirModule, TsirType } from "@ts-lean/tsir"
import { mangleIdent } from "./names.ts"
import { withHeader } from "./guard.ts"
import { currentLeanRoot } from "./layout.ts"
import { docCommentText } from "./print.ts"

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

/* ------------------------------------------------------------------ *
 * Corpus externals (T-P2-09-F2): signature-keyed opaque declarations.
 *
 * A TSIR `extCall` names a library operation only by id, and the goldens'
 * `externals[].params` are empty, while the operation's argument and result
 * types differ per call site (`find` over `Account[]` vs over `string[]`).
 * The signature is therefore derived FROM THE CALL SITE and keyed by its
 * text: `ext_<id>_<8-hex sha256 of the signature text>`. The emitter
 * (`emitExpr`, `extCall`) and the `External.lean` generator both call
 * `externalSignature`, so the name a module calls is by construction the
 * name `External.lean` declares.
 *
 * External.lean is imported by every corpus module, so it cannot mention
 * module-local record types: every `ref`/`opaque`/`lib` type in a signature
 * is generalised to a universe-`Type` variable (`α0`, `α1`, … by first
 * occurrence), while primitives, `List`/`Option`/`×`/`JsMap`/`JsSet` and
 * function shapes stay concrete. Lambda arguments are `fn` types whose Lean
 * shape (`A → TsLean.JsResult ε R`) is exactly how `emitExpr` emits lambdas.
 *
 * The receiver of a member call (`xs.find(f)`, TSIR `extCall.receiver`,
 * T-P0-23) is the FIRST parameter: `xs.find(f)` calls
 * `ext_es_ReadonlyArray_prototype_find_<hash> xs f`, with the receiver's type
 * generalised like every other parameter. A call without a receiver (a
 * static member, a package function) has no such parameter.
 * ------------------------------------------------------------------ */

export interface ExternalSignature {
  /** The Lean constant name (unqualified; declared in `<Root>.External`). */
  readonly name: string
  /** The full `opaque` declaration text (one line). */
  readonly decl: string
  /** The extern id (`x:es/ReadonlyArray#prototype.find`). */
  readonly id: string
}

/** The namespace External.lean declares its constants in
 * (`TsLeanCorpus.External` under the default root). */
export const externalNamespace = (): string => `${currentLeanRoot()}.External`

function generalisedType(type: TsirType, vars: Map<string, string>): string {
  const scalar: Record<string, string> = {
    num: "TsLean.JsNum", bigint: "Int", str: "TsLean.JsString", bool: "Bool", undef: "Unit", null: "Unit", void: "Unit",
  }
  const known = scalar[type.k]
  if (known !== undefined) return known
  switch (type.k) {
    case "lit":
      return typeof type.value === "string" ? "TsLean.JsString" : typeof type.value === "number" ? "TsLean.JsNum" : "Bool"
    case "array":
      return `(List ${generalisedType(type.elem, vars)})`
    case "tuple":
      return type.elems.length === 0 ? "Unit" : `(${type.elems.map((e) => generalisedType(e, vars)).join(" × ")})`
    case "option":
      return `(Option ${generalisedType(type.some, vars)})`
    case "map":
      return `(TsLean.JsMap ${generalisedType(type.value, vars)})`
    case "set":
      return "TsLean.JsSet"
    case "fn":
      return `(${[...type.params.map((p) => generalisedType(p, vars)), `TsLean.JsResult ε ${generalisedType(type.result, vars)}`].join(" → ")})`
    default: {
      const key = JSON.stringify(type)
      let variable = vars.get(key)
      if (variable === undefined) {
        variable = `α${vars.size}`
        vars.set(key, variable)
      }
      return variable
    }
  }
}

/** The signature-keyed external for one call site. `receiver` is the type of
 * the value a member call is called on; it becomes the first parameter. */
export function externalSignature(
  id: string,
  args: readonly TsirType[],
  result: TsirType,
  receiver?: TsirType,
): ExternalSignature {
  const vars = new Map<string, string>()
  const params = (receiver === undefined ? args : [receiver, ...args]).map((a, i) => `(p${i} : ${generalisedType(a, vars)})`)
  const resultText = `TsLean.JsResult ε ${generalisedType(result, vars)}`
  const signature = `${params.join(" ")} : ${resultText}`.trim()
  const hash = createHash("sha256").update(signature).digest("hex").slice(0, 8)
  const stem = id.replace(/^x:/, "").replaceAll(/[^a-zA-Z0-9_]/g, "_")
  const name = `ext_${stem}_${hash}`
  const binders = ["{ε : Type}", ...(vars.size === 0 ? [] : [`{${[...vars.values()].join(" ")} : Type}`])]
  return { name, id, decl: `opaque ${name} ${binders.join(" ")} ${signature}`.replace(/\s+:\s+TsLean\.JsResult/, " : TsLean.JsResult") }
}

/** Every `extCall` reachable from the module's functions and constants. */
function collectExtCalls(
  value: unknown,
  out: { ext: string; args: TsirType[]; type: TsirType; receiver?: TsirType }[],
): void {
  if (value === null || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const item of value) collectExtCalls(item, out)
    return
  }
  const view = value as Record<string, unknown>
  if (view.k === "extCall") {
    const args = (view.args as readonly { type: TsirType }[]).map((a) => a.type)
    const receiver = view.receiver as { type: TsirType } | undefined
    out.push({ ext: String(view.ext), args, type: view.type as TsirType, ...(receiver === undefined ? {} : { receiver: receiver.type }) })
  }
  for (const child of Object.values(view)) collectExtCalls(child, out)
}

/** The distinct external signatures the given modules call, sorted by name
 * (deterministic; one declaration per signature-keyed name). */
export function collectExternalSignatures(modules: readonly TsirModule[]): readonly ExternalSignature[] {
  const found = new Map<string, ExternalSignature>()
  for (const module of modules) {
    const calls: { ext: string; args: TsirType[]; type: TsirType; receiver?: TsirType }[] = []
    collectExtCalls(module.functions, calls)
    collectExtCalls(module.constants, calls)
    for (const call of calls) {
      const sig = externalSignature(call.ext, call.args, call.type, call.receiver)
      if (!found.has(sig.name)) found.set(sig.name, sig)
    }
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** The `<Root>/External.lean` file (`lean/TsLeanCorpus/External.lean`): one `opaque` per signature
 * (never `axiom`: an opaque constant elaborates against the `Inhabited
 * (JsResult ε α)` instance, so the axiom gate stays clean). */
export function renderExternalsFile(signatures: readonly ExternalSignature[]): string {
  const lines = [
    "import TsLean",
    "",
    "/-!",
    "# Corpus externals",
    "",
    "Declarations for the library operations the TSIR goldens call but the",
    "TsLean facade does not model (T-P2-09-F2). Generated by",
    "`scripts/gen-corpus-lean.mjs` from the call sites; do not edit.",
    "",
    "Every constant is `opaque` (never `axiom`) and keyed by its signature: the",
    "name ends in the first 8 hex digits of the SHA-256 of the signature text.",
    "The receiver of a member call (`xs.find f`) is the first parameter.",
    "Types local to a module are generalised to the variables `α0 α1 …`.",
    "-/",
    "",
    `namespace ${externalNamespace()}`,
    "",
  ]
  for (const sig of signatures) {
    lines.push(`/-- \`${docCommentText(sig.id)}\` -/`, sig.decl, "")
  }
  lines.push(`end ${externalNamespace()}`)
  return `${lines.join("\n")}\n`
}
