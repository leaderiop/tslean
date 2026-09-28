import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { LeanDoc } from "./leandoc.ts"
import { raw } from "./leandoc.ts"
import type { TsirModule, TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emitFunctions } from "./funs.ts"
import { declName, leanName, leanType } from "./types.ts"
import type { TypeDecls } from "./types.ts"
import type { EmitContext } from "./expr.ts"
import { moduleFiles, namespacePrefix } from "./layout.ts"

/** The program entry: `translateProgram(tsir) → files` (T-P2-06).
 *
 * Per module (Aeneas layout, T-P2-02): `<Module>/Types.lean`,
 * `<Module>/Funs.lean`, `<Module>/FunsExternal_Template.lean`, each wrapped
 * in the module's `TsLeanCorpus.<PascalPath>` namespace. Deterministic:
 * same TSIR → same bytes, no timestamps. */

export interface TranslatedFile {
  readonly path: string
  readonly content: string
}

function namespaceBlock(prefix: string, body: readonly string[]): readonly string[] {
  return [`namespace ${prefix}`, ...body, `end ${prefix}`]
}

function header(comment: string): readonly string[] {
  return [`-- ${comment}`]
}

export function translateProgram(program: TsirProgram): readonly TranslatedFile[] {
  const files: TranslatedFile[] = []
  for (const mod of program.modules) {
    const prefix = namespacePrefix(mod.path)
    const layout = moduleFiles(mod.path)
    const decls: TypeDecls = new Map(mod.types.map((d) => [d.id as string, d]))
    const body: string[] = [
      ...header(`generated from ${mod.path} — do not edit`),
      ...emitTypeDecls(mod, decls),
    ]
    const funs: string[] = [...header(`generated from ${mod.path} — do not edit`), ...emitFunctions(mod, freshCtx(mod, decls))]
    const externals: string[] = [
      ...header(`extern signatures for ${mod.path} (T-P2-07 regeneration)`),
      ...mod.externals.map((e) => `-- extern ${e.id}`),
    ]
    files.push({ path: layout.types, content: `${namespaceBlock(prefix, body).join("\n")}\n` })
    files.push({ path: layout.funs, content: `${namespaceBlock(prefix, funs).join("\n")}\n` })
    files.push({ path: layout.externals, content: `${namespaceBlock(prefix, externals).join("\n")}\n` })
  }
  return files
}

/** Type declarations for the module (T-P2-09-F3): function parameters,
 * results and fields are emitted with their MAPPED types, so a field
 * projection on a record-typed parameter is an ordinary Lean structure
 * projection. Records become `structure`s (derived `Repr`/`BEq` when every
 * field type supports them), enums are string-literal unions —
 * `abbrev Enum_X := TsLean.JsString` — and aliases/unions abbreviate their
 * target (unions stay uninterpreted in v0: `TsLean.TslValue`). Declarations
 * are ordered so every referenced type precedes its users. */
export function emitTypeDecls(mod: TsirModule, decls: TypeDecls): readonly string[] {
  const lines: string[] = []
  const emitted = new Set<string>()
  const byId = new Map(mod.types.map((d) => [d.id as string, d]))
  const tctx = { decls, err: "TsLean.TslValue" }
  const refsOf = (type: TsirType, out: string[]): void => {
    if (type.k === "ref") out.push(type.decl)
    else if (type.k === "array") refsOf(type.elem, out)
    else if (type.k === "option") refsOf(type.some, out)
    else if (type.k === "map") refsOf(type.value, out)
    else if (type.k === "tuple") for (const t of type.elems) refsOf(t, out)
  }
  const visit = (decl: TsirTypeDecl): void => {
    if (emitted.has(decl.id)) return
    emitted.add(decl.id)
    const deps: string[] = []
    if (decl.k === "record") for (const f of decl.fields) refsOf(f.type, deps)
    if (decl.k === "alias") refsOf(decl.target, deps)
    for (const dep of deps) {
      const target = byId.get(dep)
      if (target !== undefined) visit(target)
    }
    switch (decl.k) {
      case "record": {
        lines.push(`structure ${declName(decl.id, "record")} where`)
        for (const field of decl.fields) {
          const base = leanType(field.type, tctx)
          const type = field.optional && field.type.k !== "option" ? `(Option ${base})` : base
          lines.push(`  ${leanName(field.name)} : ${type}`)
        }
        if (decl.fields.length === 0) lines.push(`  unit : Unit := ()`)
        if (decl.fields.every((f) => derivable(f.type, decls))) lines.push("  deriving Repr, BEq")
        break
      }
      case "enum":
        lines.push(`/-- \`${decl.name}\`: a union of string literals (${decl.members.join(" | ")}). -/`)
        lines.push(`abbrev ${declName(decl.id, "enum")} := TsLean.JsString`)
        break
      case "alias":
        lines.push(`abbrev ${declName(decl.id, "alias")} := ${leanType(decl.target, tctx)}`)
        break
      case "union":
        lines.push(`/-- \`${decl.name}\`: tagged union (tag \`${decl.tagField}\`), uninterpreted in v0. -/`)
        lines.push(`abbrev ${declName(decl.id, "union")} := TsLean.TslValue`)
        break
    }
  }
  for (const decl of mod.types) visit(decl)
  return lines
}

/** Can `deriving Repr, BEq` be applied to a field of this type? */
function derivable(type: TsirType, decls: TypeDecls): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "undef": case "null": case "void": case "lit":
      return true
    case "array":
      return derivable(type.elem, decls)
    case "option":
      return derivable(type.some, decls)
    case "tuple":
      return type.elems.every((t) => derivable(t, decls))
    case "ref": {
      const decl = decls.get(type.decl)
      if (decl === undefined || decl.k === "union") return false
      if (decl.k === "alias") return derivable(decl.target, decls)
      if (decl.k === "record") return decl.fields.every((f) => derivable(f.type, decls))
      return true
    }
    default:
      return false
  }
}

function freshCtx(mod: TsirModule, decls: TypeDecls): EmitContext {
  let counter = 0
  const fnSigs = new Map(mod.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }]))
  return { fresh: (base: string) => `${base}_${++counter}`, decls, fnSigs, modulePath: mod.path }
}

/** Write the translated files under `outDir`. */
export function writeTranslated(files: readonly TranslatedFile[], outDir: string): void {
  for (const file of files) {
    const p = join(outDir, file.path)
    mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
    writeFileSync(p, file.content, "utf8")
  }
}

/** LeanDoc escape hatch for callers assembling larger blocks. */
export function rawBlock(lines: readonly string[]): LeanDoc {
  return raw(lines.join("\n"))
}

/** The other modules whose functions this module calls (`v:<path>#name`
 * callees): the corpus generator imports each one. Sorted, deduplicated. */
export function moduleDependencies(mod: TsirModule): readonly string[] {
  const found = new Set<string>()
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
      return
    }
    const view = value as Record<string, unknown>
    if (view.k === "call") {
      const m = /^v:([^#]*)#/.exec(String(view.callee))
      if (m !== null && m[1] !== mod.path) found.add(m[1]!)
    }
    for (const child of Object.values(view)) walk(child)
  }
  walk(mod.functions)
  walk(mod.constants)
  return [...found].sort()
}
