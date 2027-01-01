import { createHash } from "node:crypto"
import { blamedOnce } from "./defects.ts"
import type { Defect } from "./defects.ts"
import { sharedTypeName, typeKey } from "@ts-lean/tsir"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isStructure } from "./tuple-forms.ts"
import type { TypeDecls } from "./types.ts"
import type { LeanNames } from "./lean-names.ts"
import { docCommentText } from "./print.ts"
import { indexProgram } from "./program.ts"

/* ------------------------------------------------------------------ *
 * Corpus externals (T-P2-09-F2): signature-keyed opaque declarations.
 *
 * A TSIR `extCall` names a library operation only by id, while the
 * operation's argument and result types differ per call site (`find` over
 * `Account[]` vs over `string[]`). The signature is therefore derived FROM
 * THE CALL SITE and keyed by its text (the module's `externals[].params`,
 * recorded since T-CHK-08 for the checker-resolved view, are not read here):
 * `ext_<id>_<8-hex sha256 of the signature text>`. The emitter (`emitExpr`,
 * `extCall`) and the `External.lean` generator both call `externalSignature`,
 * so the name a module calls is by construction the name `External.lean`
 * declares.
 *
 * `null` and `undefined` are one Lean value at `Unit` (`()`) and at `Option`
 * (`none`), but a library function tells them apart (`xs.includes(null)`,
 * `xs.toSorted()` over `(string | null)[]`). Two calls that differ only in
 * the nil must not share a declaration, or Lean proves their results equal:
 * a `null` carries the comment `NULL_MARK` in the signature text, so it is
 * part of the hash (T-P6-131). `undefined` is unmarked, and so is
 * `TsLean.Nilable`, whose values keep the two nils apart.
 *
 * The same holds of what the encoding of an operand drops and the call site
 * fixes (T-P6-293): `(0).toFixed(2)` and `(-0).toFixed(2)` are applied to
 * the one `int 0`, and two object literals with another key order to one
 * record. And of what only a type says, inside a declaration or where the encoding
 * is shared: a list of the variant `X` and one of the variant `Y` are one list of
 * the shape they share, and `Array.from` moves either into a list of `X | Y`,
 * whose tags are then read. Each such detail (`externalOperands`, `fixed`) is a
 * comment after the type of the parameter or of the result, so it is part of the
 * hash and those calls call two constants. `external-operands.ts` has the
 * operands whose value decides.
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
  /** The result has a type variable that no parameter names, so Lean does not read it off the arguments: the call says its type (T-P6-241). */
  readonly openResult?: true
}

/** What a call site and its types fix of the details the encodings of its operands and of its result drop: a text for each,
 * `undefined` for none. */
export interface FixedDetails {
  readonly receiver?: string | undefined
  readonly args: readonly (string | undefined)[]
  readonly result?: string | undefined
}

/** `text` as a Lean comment after a type: every character but a plain one escaped, so it neither ends the comment nor opens
 * another, and two texts stay two. */
const fixedMark = (text: string | undefined): string =>
  text === undefined || text === "" ? "" : ` /- ${text.replaceAll(/[^A-Za-z0-9.,:{}[\]"_+-]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)} -/`

/** Marks the `Unit` or the `Option` whose nil is `null` in a signature's text: a Lean comment, so the type is unchanged. */
const NULL_MARK = "/- null -/"

function generalisedType(type: TsirType, vars: Map<string, string>, decls: TypeDecls): string {
  const scalar: Record<string, string> = {
    num: "TsLean.JsNum", bigint: "Int", str: "TsLean.JsString", bool: "Bool", undef: "Unit", null: `Unit ${NULL_MARK}`, void: "TsLean.JsVoid",
  }
  const known = scalar[type.k]
  if (known !== undefined) return known
  const variableOf = (): string => {
    const key = typeKey(type)
    let variable = vars.get(key)
    if (variable === undefined) {
      variable = `α${vars.size}`
      vars.set(key, variable)
    }
    return variable
  }
  // A type that is written once (T-P6-382) is a variable, as a type of the program is: its name is in `Shapes.lean`, which this file does not
  // import. What the variable hides of it is in `fixed` (`typeSays`).
  if (sharedTypeName(type) !== undefined) return variableOf()
  // So is a tuple that is a structure (T-P6-450), which may repeat no part. The comment is the digest of the product that would stand here, with its `null`s and its members' types.
  if (type.k === "tuple" && isStructure(type, decls)) return `${variableOf()}${fixedMark(`Tuple-${digestOf(productOf(type.elems, new Map(), decls))}`)}`
  switch (type.k) {
    case "lit":
      return typeof type.value === "string" ? "TsLean.JsString" : typeof type.value === "number" ? "TsLean.JsNum" : "Bool"
    case "array":
      return `(List ${generalisedType(type.elem, vars, decls)})`
    case "tuple":
      return type.elems.length === 0 ? "Unit" : productOf(type.elems, vars, decls)
    case "option":
      return `(${type.none === "both" ? "TsLean.Nilable" : type.none === "null" ? `Option ${NULL_MARK}` : "Option"} ${generalisedType(type.some, vars, decls)})`
    case "map":
      return `(TsLean.JsMap ${generalisedType(type.value, vars, decls)})`
    case "set":
      return "TsLean.JsSet"
    case "fn": {
      // A function of no parameter is a function of `Unit`, as `leanType` types it and as the lambda `fun () => do …`
      // is emitted (T-P2-38); a bare `JsResult` parameter would reject that lambda (T-P0-36 item 3).
      const params = type.params.length === 0 ? ["Unit"] : type.params.map((p) => generalisedType(p, vars, decls))
      return `(${[...params, `TsLean.JsResult ε ${generalisedType(type.result, vars, decls)}`].join(" → ")})`
    }
    default:
      return variableOf()
  }
}

const digestOf = (text: string): string => createHash("sha256").update(text).digest("hex")

const productOf = (members: readonly TsirType[], vars: Map<string, string>, decls: TypeDecls): string => `(${members.map((e) => generalisedType(e, vars, decls)).join(" × ")})`

/** The signature-keyed external for one call site. `receiver` is the type of
 * the value a member call is called on; it becomes the first parameter. A
 * receiver that is an option is an optional-chain receiver (`o?.a.f(x)`, T-BLT-12):
 * the external runs only when the chain is present, so its parameter is the
 * payload and its result is the type of the whole chain (`result`, already
 * `T | undefined`). The emitter and `collectExternalSignatures` both call this,
 * so the name a module calls is still the name `External.lean` declares. `fixed` is what the call site fixes of what the
 * operands' encodings drop (T-P6-293), and `decls` says which tuples of the program are structures. */
export function externalSignature(
  id: string,
  args: readonly TsirType[],
  result: TsirType,
  receiver?: TsirType,
  fixed: FixedDetails = { args: [] },
  decls: TypeDecls = new Map(),
): ExternalSignature {
  const vars = new Map<string, string>()
  const member = receiver !== undefined && receiver.k === "option" ? receiver.some : receiver
  const marks = member === undefined ? fixed.args : [fixed.receiver, ...fixed.args]
  const params = (member === undefined ? args : [member, ...args]).map((a, i) => `(p${i} : ${generalisedType(a, vars, decls)}${fixedMark(marks[i])})`)
  const named = vars.size
  const resultText = `TsLean.JsResult ε ${generalisedType(result, vars, decls)}${fixedMark(fixed.result)}`
  const signature = `${params.join(" ")} : ${resultText}`.trim()
  const hash = digestOf(signature).slice(0, 8)
  const stem = id.replace(/^x:/, "").replaceAll(/[^a-zA-Z0-9_]/g, "_")
  const name = `ext_${stem}_${hash}`
  const binders = ["{ε : Type}", ...(vars.size === 0 ? [] : [`{${[...vars.values()].join(" ")} : Type}`])]
  return { name, id, ...(vars.size > named ? { openResult: true as const } : {}), decl: `opaque ${name} ${binders.join(" ")} ${signature}`.replace(/\s+:\s+TsLean\.JsResult/, " : TsLean.JsResult") }
}

/** The distinct external signatures the given modules call, sorted by name
 * (deterministic; one declaration per signature-keyed name). The calls are
 * the program index's (`externalUses`: every `extCall` of each module's
 * functions and constants). `known`: the declarations that are refused for an error of ours (T-P6-772). */
export function collectExternalSignatures(modules: readonly TsirModule[], known: ReadonlyMap<string, Defect> = new Map()): readonly ExternalSignature[] {
  const index = indexProgram(modules)
  const found = new Map<string, ExternalSignature>()
  // An error of ours in the signature of a call is that of the function that calls it. Another function with the same call meets it too.
  for (const module of modules) for (const owner of [...module.functions, ...module.constants]) blamedOnce(owner.id, module.path, known, () => {
    for (const call of index.externalUsesOf(owner.id)) {
      const sig = externalSignature(call.ext, call.args, call.type, call.receiver, call.fixed, index.facts.types)
      const before = found.get(sig.name)
      // Eight digits, and an id without its punctuation: two calls can have one name, and one constant would make them one function.
      if (before !== undefined && (before.id !== sig.id || before.decl !== sig.decl)) throw new Error(`ts-lean internal error: external name ${sig.name} denotes two different calls: ${before.id}, ${sig.id}`)
      found.set(sig.name, before ?? sig)
    }
  })
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

/** The `<Root>/External.lean` file (`lean/TsLeanCorpus/External.lean`): one `opaque` per signature
 * (never `axiom`: an opaque constant elaborates against the `Inhabited
 * (JsResult ε α)` instance, so the axiom gate stays clean). */
export function renderExternalsFile(signatures: readonly ExternalSignature[], names: LeanNames): string {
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
    `namespace ${names.external}`,
    "",
  ]
  for (const sig of signatures) {
    lines.push(`/-- \`${docCommentText(sig.id)}\` -/`, sig.decl, "")
  }
  lines.push(`end ${names.external}`)
  return `${lines.join("\n")}\n`
}
