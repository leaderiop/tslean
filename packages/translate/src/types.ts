import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { mangleIdent } from "./names.ts"
import { namespacePrefix } from "./layout.ts"

/** TSIR type → Lean type text (T-P2-03 mapping, T-P2-09-F3).
 *
 * One mapper serves function signatures, structure fields, `let` types and
 * the corpus externals, so a value's Lean type is the same wherever it
 * appears:
 *
 *   num → `TsLean.JsNum`      str → `TsLean.JsString`   bool → `Bool`
 *   bigint → `Int`            undef/null/void → `Unit`
 *   lit "s" / 1 / true → the carrier of the literal (JsString/JsNum/Bool)
 *   array → `List T`          tuple → `T × U`           option → `Option T`
 *   map → `TsLean.JsMap V`    set → `TsLean.JsSet`
 *   fn → `A → B → TsLean.JsResult ε R` (lambdas are emitted in `JsResult`);
 *        no parameter → `Unit → TsLean.JsResult ε R` (a thunk: its body runs
 *        at each call, never where it is created)
 *   ref → the declared record/enum/alias/union name, qualified by its
 *         module (`<Root>.<M>.Record_X`, `<Root>.<M>.Enum_X`…; `declRef`)
 *   lib / opaque → `TsLean.TslValue` (uninterpreted in v0; a residual class)
 */

/** Declarations visible to the type mapper, by TSIR type id. */
export type TypeDecls = ReadonlyMap<string, TsirTypeDecl>

export interface TypeContext {
  /** Declarations, to name a `ref` by its kind. Absent: refs are records. */
  readonly decls?: TypeDecls | undefined
  /** Every type declaration of the program, by id: names the kind of a `ref`
   * to another module's declaration (T-P2-55). */
  readonly program?: TypeDecls | undefined
  /** Error-type variable in scope for `fn` types (`ε`); absent: `TsLean.TslValue`. */
  readonly err?: string
  /** Override the Lean text of a `ref` (used to name a record by its
   * canonical shape, `shapes.ts`). Absent: `declName` by declaration kind. */
  readonly refLean?: (declId: string) => string
}

/** The Lean name of a type declaration: `Record_<Name>`, `Enum_<Name>`,
 * `Alias_<Name>` or `Union_<Name>`, keyed on the declaration kind. `<Name>`
 * keeps `[A-Za-z0-9_]` and spells every other UTF-16 unit `ᵤXXXX` (its hex;
 * `ᵤ` is a Lean identifier character, so the name stays plain and composes,
 * `enc_<name>`, `<name>.mk`). The spelling is injective (`ᵤ` itself is
 * escaped): synthesized names differing only in a lone surrogate, U+FFFD or
 * punctuation (`Shape\uD801`, `Shape\uDC01`, `Shape\uFFFD`; `a-b`, `a_b`)
 * are distinct Lean names, where `_` for each merged them (T-P2-48). */
export function declName(id: string, kind: TsirTypeDecl["k"] = "record"): string {
  const fragment = id.replace(/^t:[^#]*#/, "").replaceAll(/[^a-zA-Z0-9_]/g, (c) => `ᵤ${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`)
  const prefix = { record: "Record", enum: "Enum", alias: "Alias", union: "Union" }[kind]
  return `${prefix}_${fragment}`
}

/** The module path of a TSIR type or value declaration id (`t:apps/x.ts#N`,
 * `v:apps/x.ts#f` → `apps/x.ts`), or `null` for any other id. */
export function moduleOfId(id: string): string | null {
  const m = /^[tv]:([^#]*)#/.exec(id)
  return m === null ? null : m[1]!
}

/** THE spelling of a reference to a type declaration (T-P2-55): its name
 * qualified by its owning module's namespace, `<Root>.<Module>.Record_X`.
 * A bare `Record_X` is resolved by Lean from the namespace it is written in
 * (and its ancestors, and `open TsLean`), so it names whichever declaration of
 * that spelling is in scope there — another module's, or a nested module's —
 * and, unresolved in a signature, it would become an auto-bound implicit. The
 * fully qualified name denotes the one declaration the TSIR id names: the only
 * candidates Lean tries before it are under a namespace component spelled like
 * the root, which the layout refuses (`TSL-E510`) and the emitter keeps apart
 * (`fresh-names.ts`). A declaration SITE (`structure Record_X`) keeps
 * {@link declName}. */
export function declRef(id: string, kind: TsirTypeDecl["k"] = "record"): string {
  const path = moduleOfId(id)
  return path === null ? declName(id, kind) : `${namespacePrefix(path)}.${declName(id, kind)}`
}

const SCALARS: Readonly<Record<string, string>> = {
  num: "TsLean.JsNum",
  bigint: "Int",
  str: "TsLean.JsString",
  bool: "Bool",
  undef: "Unit",
  null: "Unit",
  void: "Unit",
}

/** Lean type text for `type`; compound types are parenthesized so the text
 * can be an application argument. */
export function leanType(type: TsirType, ctx: TypeContext = {}): string {
  const scalar = SCALARS[type.k]
  if (scalar !== undefined) return scalar
  switch (type.k) {
    case "lit":
      return typeof type.value === "string" ? "TsLean.JsString" : typeof type.value === "number" ? "TsLean.JsNum" : "Bool"
    case "ref": {
      if (ctx.refLean !== undefined) return ctx.refLean(type.decl)
      const decl = ctx.decls?.get(type.decl) ?? ctx.program?.get(type.decl)
      return declRef(type.decl, decl?.k ?? "record")
    }
    case "array":
      return `(List ${leanType(type.elem, ctx)})`
    case "tuple":
      return type.elems.length === 0 ? "Unit" : `(${type.elems.map((e) => leanType(e, ctx)).join(" × ")})`
    case "option":
      // One `none` stands for one absent value; `null === undefined` is false,
      // so a type holding both has no `Option` carrier (front-end: TSL-E123).
      if (type.none === "both") throw new Error("ts-lean internal error: an option whose none is both null and undefined has no Lean carrier (the front-end refuses it, TSL-E123)")
      return `(Option ${leanType(type.some, ctx)})`
    case "map":
      return `(TsLean.JsMap ${leanType(type.value, ctx)})`
    case "set":
      return "TsLean.JsSet"
    case "fn": {
      const err = ctx.err ?? "TsLean.TslValue"
      // A function of no parameter is a function of `Unit`, like the lambda
      // `fun () => do …` that builds one (T-P2-38): a bare `JsResult` value
      // would be computed where the function is created.
      const params = type.params.length === 0 ? ["Unit"] : type.params.map((p) => leanType(p, ctx))
      return `(${[...params, `TsLean.JsResult ${err} ${leanType(type.result, ctx)}`].join(" → ")})`
    }
    default:
      return "TsLean.TslValue"
  }
}

/** Is this TSIR type modelled as `Option _` (a union with undefined/null)? */
export function isOptionType(type: TsirType): boolean {
  return type.k === "option"
}

/** Types whose value is the unit (`undefined`/`null`/`void`). */
export function isNilType(type: TsirType): boolean {
  return type.k === "undef" || type.k === "null" || type.k === "void"
}

/** Escape a TS name into a Lean identifier (guillemets for keywords). */
export function leanName(name: string): string {
  return mangleIdent(name)
}

/** The local-variable name of a TSIR local/decl id (`l:x`, `v:m.ts#f`). A
 * local's name is its id without `l:`: `l:x#2` is `x#2` (emitted `«x#2»`),
 * the name `scoped-names.ts` kept for a binding that a visible binding of `x`
 * would otherwise shadow (T-P0-58). */
export function localName(id: string): string {
  if (String(id).startsWith("l:")) return String(id).slice(2)
  return String(id)
    .replace(/^l:/, "")
    .replace(/^v:[^#]*#/, "")
    .replace(/^.*[/#]/, "")
}
