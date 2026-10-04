import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { LeanDoc } from "./leandoc.ts"
import { raw } from "./leandoc.ts"
import { docCommentText, lineCommentText } from "./print.ts"
import type { TsirModule, TsirProgram, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { assembleModule, emitProgram } from "./funs.ts"
import { importsOf, indexProgram } from "./program.ts"
import { renderProgramOracle } from "./oracle.ts"
import type { ProgramOracle } from "./oracle.ts"
import { leanType } from "./types.ts"
import type { TypeDecls } from "./types.ts"
import { mangleIdent } from "./names.ts"
import { DEFAULT_LEAN_ROOT, leanNames, scopeNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { derivable, shapeOfRecord } from "./shapes.ts"
import { declEdges, declarationGroups, isRecursive } from "@ts-lean/tsir"
import { unionHelperLines, unionInductiveLines } from "./unions.ts"
import { assertNever } from "./refusal.ts"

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
  return [`-- ${lineCommentText(comment)}`]
}

/** `root` defaults to {@link DEFAULT_LEAN_ROOT}: the entry of the tests and the loop-example generator.
 *
 * @deprecated transitional (T-NAME-01): the production entry is {@link translateModules}, which takes the root
 * (required). Deleted by T-OUT-01. */
export function translateProgram(program: TsirProgram, root: string = DEFAULT_LEAN_ROOT): readonly TranslatedFile[] {
  return translateModules(program.modules, { root }).modules.flatMap((t) => t.files)
}

/** The three generated files of a module, relative to the output root (Aeneas pattern, ADR-EL-013):
 * what `ModuleTranslation.files` carries. The corpus merges them into the one `<Root>/<M>.lean`
 * (`LeanNames.module(path).file`). */
function moduleFiles(modulePath: string): { readonly types: string; readonly funs: string; readonly externals: string } {
  const dir = modulePath.replace(/\.ts$/, "")
  return { types: `${dir}/Types.lean`, funs: `${dir}/Funs.lean`, externals: `${dir}/FunsExternal_Template.lean` }
}

/** What a translation options object holds. */
export interface TranslateOptions {
  /** The root namespace of the generated Lean (`<Root>.<M>`, `<Root>.External`, …): required. */
  readonly root: string
}

/** A refusal of the project as a whole: its Lean layout cannot hold the modules (`TSL-E510`, `LeanNames.layoutProblems`),
 * or type declarations alone import one another in a cycle (`TSL-E511`, `Linked.typeOnlyCycles`). One per module involved. */
export interface ProjectRefusal {
  readonly code: "TSL-E510" | "TSL-E511"
  readonly module: string
  readonly message: string
}

/** One module's translation: its three files and the other modules its Lean
 * text imports ({@link moduleDependencies}). */
export interface ModuleTranslation {
  readonly module: TsirModule
  readonly files: readonly TranslatedFile[]
  readonly dependencies: readonly string[]
}

/** What {@link translateModules} returns. */
export interface TranslatedModules {
  readonly modules: readonly ModuleTranslation[]
  /** The program's import cycles no declaration refusal breaks (type
   * declarations only): the caller refuses the project (`TSL-E511`). */
  readonly cycles: readonly (readonly string[])[]
  /** The refusals of the project as a whole, `TSL-E510` (the layout) or, when the layout holds, `TSL-E511` (a type-only
   * import cycle), one per module involved. A project the layout refuses is not translated: `modules` is empty. */
  readonly projectRefusals: readonly ProjectRefusal[]
  /** The names every file of this translation is spelled with: the External, Shapes and source-map renderers read them. */
  readonly lean: LeanNames
  /** The DRT oracle files and dispatch table, rendered from THIS translation's
   * emission and refusals (no declaration is emitted again), on first read. */
  readonly oracle: ProgramOracle
}

/** Translate `modules` as ONE program (T-P2-55, T-REF-01): the program is
 * indexed once (`program.ts`: the reference graph), every declaration is
 * emitted exactly once, the emission's own refusals are closed over the whole
 * program (`TSL-E507` over references and `TSL-E511` over import cycles, by
 * id), and each module is assembled from that: a refused declaration is its
 * refusal line, every other declaration names only declarations that are
 * emitted, in modules the file imports. */
export function translateModules(modules: readonly TsirModule[], options: TranslateOptions): TranslatedModules {
  const programIndex = indexProgram(modules)
  const lean = leanNames(programIndex, options.root)
  const layoutRefusals = lean.layoutProblems()
  if (layoutRefusals.length > 0) {
    // The layout cannot hold these modules: nothing is translated for it.
    return { modules: [], cycles: [], projectRefusals: layoutRefusals, lean, oracle: { files: {}, table: [] } }
  }
  const emitted = emitProgram(modules, options.root, { index: programIndex, lean })
  const { index, linked } = emitted
  const out: ModuleTranslation[] = []
  for (const mod of modules) {
    const prefix = lean.module(mod.path).lean
    const layout = moduleFiles(mod.path)
    const decls: TypeDecls = new Map(mod.types.map((d) => [d.id as string, d]))
    const body: string[] = [
      ...header(`generated from ${mod.path} — do not edit`),
      ...emitTypeDecls(mod, decls, index.facts.types, lean),
    ]
    const funs: string[] = [...header(`generated from ${mod.path} — do not edit`), ...assembleModule(emitted.emissions.get(mod.path)!, linked.refusal)]
    const externals: string[] = [
      ...header(`extern signatures for ${mod.path} (T-P2-07 regeneration)`),
      ...mod.externals.map((e) => `-- extern ${lineCommentText(e.id)}`),
    ]
    out.push({
      module: mod,
      files: [
        { path: layout.types, content: `${namespaceBlock(prefix, body).join("\n")}\n` },
        { path: layout.funs, content: `${namespaceBlock(prefix, funs).join("\n")}\n` },
        { path: layout.externals, content: `${namespaceBlock(prefix, externals).join("\n")}\n` },
      ],
      dependencies: linked.imports(mod.path),
    })
  }
  let oracle: ProgramOracle | undefined
  return {
    modules: out,
    cycles: linked.typeOnlyCycles,
    projectRefusals: linked.typeOnlyCycles.flatMap((cycle) => cycle.map((path): ProjectRefusal => ({
      code: "TSL-E511",
      module: path,
      message: `module ${path} is on an import cycle through type declarations (${[...cycle, cycle[0]].join(" → ")}); a Lean import cannot be cyclic: declare the types the modules share in one of them`,
    }))),
    lean,
    get oracle(): ProgramOracle {
      oracle ??= renderProgramOracle(emitted)
      return oracle
    },
  }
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
export function emitTypeDecls(mod: TsirModule, decls: TypeDecls, program?: TypeDecls, names: LeanNames = scopeNames({}, mod)): readonly string[] {
  const lines: string[] = []
  const emitted = new Set<string>()
  const byId = new Map(mod.types.map((d) => [d.id as string, d]))
  const graph = new Map(mod.types.map((d) => [d.id, d]))
  const groups = declarationGroups(graph)
  // Every type a declaration mentions is a qualified reference (`LeanNames.ref`,
  // T-P2-55); `program` names the kind of another module's declaration.
  const tctx = { decls, program, names, err: "TsLean.TslValue" }
  const depsOf = (decl: TsirTypeDecl): string[] => declEdges(decl).map((edge) => edge.id)

  const structureLines = (decl: Extract<TsirTypeDecl, { k: "record" }>, indent: string, derive: boolean): string[] => {
    const out = [`${indent}structure ${names.site(decl.id, "record")} where`]
    for (const field of decl.fields) {
      const base = leanType(field.type, tctx)
      const type = field.optional && field.type.k !== "option" ? `(Option ${base})` : base
      out.push(`${indent}  ${mangleIdent(field.name)} : ${type}`)
    }
    if (decl.fields.length === 0) out.push(`${indent}  unit : Unit := ()`)
    if (derive && decl.fields.every((f) => derivable(f.type, decls))) out.push(`${indent}  deriving Repr, BEq`)
    return out
  }

  const emitDecl = (decl: TsirTypeDecl): void => {
    switch (decl.k) {
      case "record": {
        const shape = shapeOfRecord(decl, decls, names)
        if (shape !== undefined) {
          lines.push(`/-- \`${docCommentText(decl.name)}\`: the canonical shape \`${shape.name}\` (structural identity, T-P2-09-F4). -/`)
          lines.push(`abbrev ${names.site(decl.id, "record")} := ${shape.qualified}`)
          break
        }
        lines.push(...structureLines(decl, "", true))
        break
      }
      case "enum":
        lines.push(`/-- \`${docCommentText(decl.name)}\`: a union of string literals (${decl.members.map(docCommentText).join(" | ")}). -/`)
        lines.push(`abbrev ${names.site(decl.id, "enum")} := TsLean.JsString`)
        break
      case "alias":
        lines.push(`abbrev ${names.site(decl.id, "alias")} := ${leanType(decl.target, tctx)}`)
        break
      case "union":
        lines.push(...unionInductiveLines(names, decl), ...unionHelperLines(names, decl))
        break
      default:
        assertNever(decl, "TSIR type declaration")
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
    // An alias cannot be a member of a `mutual` block (an `abbrev` is not an
    // inductive family). Where it sits on a cycle, the members that mention it
    // get its target expanded in place, and the alias is emitted after the block
    // as the abbreviation it is. An alias that reaches itself through aliases
    // and containers ONLY (`type J = ReadonlyArray<J>`) denotes no inductive
    // family: it is refused (`TSL-E503`) and stays an `opaque` type (the
    // front-end never produces an alias declaration; this is the guard for a
    // foreign TSIR).
    const aliases = new Map(ordered.filter((d): d is Extract<TsirTypeDecl, { k: "alias" }> => d.k === "alias").map((d) => [d.id as string, d]))
    const cyclic = new Set([...aliases.values()].filter((a) => reachesAlias(a.target, a.id as string, aliases, new Set())).map((a) => a.id as string))
    for (const a of aliases.values()) {
      if (!cyclic.has(a.id as string)) continue
      lines.push(`-- TSL-E503: type alias ${lineCommentText(a.name)} is recursive through aliases and containers only; that denotes no inductive family and is not emitted`)
      lines.push(`opaque ${names.site(a.id, "alias")} : Type`)
    }
    emitGroup(ordered.filter((d) => !cyclic.has(d.id as string)), new Map([...aliases].filter(([id]) => !cyclic.has(id))))
  }

  /** One `mutual` group (or a single recursive record), with the aliases of
   * the group expanded inside its members and emitted after it. */
  const emitGroup = (ordered: readonly TsirTypeDecl[], aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>): void => {
    const nonAliases = ordered.filter((d) => d.k !== "alias").map((d) => (d.k === "record" ? { ...d, fields: d.fields.map((f) => ({ ...f, type: expandAliases(f.type, aliases) })) } : d))
    if (nonAliases.length === 1 && nonAliases[0]!.k === "record") {
      lines.push(...structureLines(nonAliases[0]!, "", false))
    } else if (nonAliases.length > 0) {
      lines.push("mutual")
      for (const member of nonAliases) {
        if (member.k === "record") lines.push(...structureLines(member, "  ", false))
        else if (member.k === "union") lines.push(...unionInductiveLines(names, member, "  "))
        else throw new Error(`ts-lean internal error: ${member.k} ${member.id} inside a recursive type group`)
      }
      lines.push("end")
      for (const member of nonAliases) if (member.k === "union") lines.push(...unionHelperLines(names, member))
    }
    for (const a of aliases.values()) {
      if (ordered.includes(a)) lines.push(`abbrev ${names.site(a.id, "alias")} := ${leanType(a.target, tctx)}`)
    }
  }
  for (const decl of mod.types) visit(decl)
  return lines
}

/** Whether `type` reaches the alias `target` through aliases and containers
 * (`array`/`option`/`tuple`/`map`/`set`/`fn`/`lib`) without passing a record or
 * a union: the alias-only recursion that denotes no inductive family. */
function reachesAlias(type: TsirType, target: string, aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>, visited: Set<string>): boolean {
  switch (type.k) {
    case "ref": {
      if (type.decl === target) return true
      const next = aliases.get(type.decl)
      if (next === undefined || visited.has(type.decl)) return false
      visited.add(type.decl)
      return reachesAlias(next.target, target, aliases, visited)
    }
    case "array": return reachesAlias(type.elem, target, aliases, visited)
    case "option": return reachesAlias(type.some, target, aliases, visited)
    case "set": return reachesAlias(type.elem, target, aliases, visited)
    case "tuple": return type.elems.some((e) => reachesAlias(e, target, aliases, visited))
    case "map": return reachesAlias(type.key, target, aliases, visited) || reachesAlias(type.value, target, aliases, visited)
    case "fn": return type.params.some((p) => reachesAlias(p, target, aliases, visited)) || reachesAlias(type.result, target, aliases, visited)
    case "lib": return type.args.some((a) => reachesAlias(a, target, aliases, visited))
    default: return false
  }
}

/** `type` with every reference to one of `aliases` replaced by the alias's
 * target (recursively): what a member of a `mutual` group mentions in place of
 * an alias it cannot reference by name. The caller excludes the aliases that
 * cycle among themselves, so this terminates. */
function expandAliases(type: TsirType, aliases: ReadonlyMap<string, Extract<TsirTypeDecl, { k: "alias" }>>): TsirType {
  switch (type.k) {
    case "ref": {
      const alias = aliases.get(type.decl)
      return alias === undefined ? type : expandAliases(alias.target, aliases)
    }
    case "array": return { ...type, elem: expandAliases(type.elem, aliases) }
    case "option": return { ...type, some: expandAliases(type.some, aliases) }
    case "set": return { ...type, elem: expandAliases(type.elem, aliases) }
    case "tuple": return { ...type, elems: type.elems.map((e) => expandAliases(e, aliases)) }
    case "map": return { ...type, key: expandAliases(type.key, aliases), value: expandAliases(type.value, aliases) }
    case "fn": return { ...type, params: type.params.map((p) => expandAliases(p, aliases)), result: expandAliases(type.result, aliases) }
    case "lib": return { ...type, args: type.args.map((a) => expandAliases(a, aliases)) }
    default: return type
  }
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

/** The other modules this module's Lean text refers to, which the generator
 * imports: the owning module of every declaration it mentions — a callee, a
 * constant or a function read as a value, a type (`ref`, an `object`'s
 * declaration, a union variant's record) — in its type declarations and in
 * every constant and function it emits. A declaration the translator refuses
 * mentions nothing (its refusal line is all that is emitted), so the refusals
 * of an import cycle (`TSL-E511`) leave the imports acyclic. Sorted,
 * deduplicated.
 *
 * @deprecated transitional (T-REF-01): the imports of a program are
 * `Linked.imports` (`program.ts`); this is the module alone, with the refusals
 * `facts` holds. Deleted by T-OUT-01. */
export function moduleDependencies(mod: TsirModule, facts: { readonly refusals?: ReadonlyMap<string, unknown> } = {}): readonly string[] {
  return importsOf(mod, (id) => facts.refusals?.has(id) === true)
}
