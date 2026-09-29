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
import { derivable, shapeOfRecord } from "./shapes.ts"
import { declEdges, declarationGroups, isRecursive } from "@ts-lean/tsir"
import { unionHelperLines, unionInductiveLines } from "./unions.ts"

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
 * `abbrev Enum_X := TsLean.JsString` — aliases abbreviate their target, and
 * a discriminated union is an `inductive` with one constructor per variant
 * (`unions.ts`, T-P0-29). Declarations are ordered so every referenced type
 * precedes its users; a RECURSIVE or MUTUALLY RECURSIVE group (a strongly
 * connected component of the declaration graph, `@ts-lean/tsir` groups.ts)
 * is emitted at once: a single self-recursive record as a plain recursive
 * `structure`, anything larger inside one `mutual … end` block. Lean 4.34
 * accepts `structure` and `inductive` members in one `mutual` block and
 * nested occurrences through `List`/`Option`/`×` (measured, T-P0-29
 * frontier report); `deriving` cannot see through a recursive family and is
 * never requested for one. */
export function emitTypeDecls(mod: TsirModule, decls: TypeDecls): readonly string[] {
  const lines: string[] = []
  const emitted = new Set<string>()
  const byId = new Map(mod.types.map((d) => [d.id as string, d]))
  const graph = new Map(mod.types.map((d) => [d.id, d]))
  const groups = declarationGroups(graph)
  const tctx = { decls, err: "TsLean.TslValue" }
  const depsOf = (decl: TsirTypeDecl): string[] => declEdges(decl).map((edge) => edge.id)

  const structureLines = (decl: Extract<TsirTypeDecl, { k: "record" }>, indent: string, derive: boolean): string[] => {
    const out = [`${indent}structure ${declName(decl.id, "record")} where`]
    for (const field of decl.fields) {
      const base = leanType(field.type, tctx)
      const type = field.optional && field.type.k !== "option" ? `(Option ${base})` : base
      out.push(`${indent}  ${leanName(field.name)} : ${type}`)
    }
    if (decl.fields.length === 0) out.push(`${indent}  unit : Unit := ()`)
    if (derive && decl.fields.every((f) => derivable(f.type, decls))) out.push(`${indent}  deriving Repr, BEq`)
    return out
  }

  const emitDecl = (decl: TsirTypeDecl): void => {
    switch (decl.k) {
      case "record": {
        const shape = shapeOfRecord(decl, decls)
        if (shape !== undefined) {
          lines.push(`/-- \`${decl.name}\`: the canonical shape \`${shape.name}\` (structural identity, T-P2-09-F4). -/`)
          lines.push(`abbrev ${declName(decl.id, "record")} := ${shape.qualified}`)
          break
        }
        lines.push(...structureLines(decl, "", true))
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
        lines.push(...unionInductiveLines(decl), ...unionHelperLines(decl))
        break
    }
  }

  const visit = (decl: TsirTypeDecl): void => {
    if (emitted.has(decl.id)) return
    const members = (groups.get(decl.id) ?? [decl.id]).map((id) => byId.get(id)!).filter((d) => d !== undefined)
    if (!isRecursive(graph, groups, decl.id)) {
      emitted.add(decl.id)
      for (const dep of depsOf(decl)) {
        const target = byId.get(dep)
        if (target !== undefined) visit(target)
      }
      emitDecl(decl)
      return
    }
    // A recursive group: everything OUTSIDE it that it mentions first, then
    // the whole group at once, in module declaration order.
    for (const member of members) emitted.add(member.id)
    for (const member of members) {
      for (const dep of depsOf(member)) {
        const target = byId.get(dep)
        if (target !== undefined && !members.includes(target)) visit(target)
      }
    }
    const ordered = mod.types.filter((d) => members.includes(d))
    if (ordered.length === 1 && ordered[0]!.k === "record") {
      lines.push(...structureLines(ordered[0]!, "", false))
      return
    }
    lines.push("mutual")
    for (const member of ordered) {
      if (member.k === "record") lines.push(...structureLines(member, "  ", false))
      else if (member.k === "union") lines.push(...unionInductiveLines(member, "  "))
      else throw new Error(`ts-lean internal error: ${member.k} ${member.id} inside a recursive type group`)
    }
    lines.push("end")
    for (const member of ordered) if (member.k === "union") lines.push(...unionHelperLines(member))
  }
  for (const decl of mod.types) visit(decl)
  return lines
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
