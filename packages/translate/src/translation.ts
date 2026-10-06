import { programFlowContext } from "@ts-lean/tsir"
import type { ProgramFlowContext, TsirModule } from "@ts-lean/tsir"
import { codecBlock, codecClashProblems, codecView } from "./codec.ts"
import { collectExternalSignatures, renderExternalsFile } from "./externals.ts"
import { emitConstant, emitFunction } from "./funs.ts"
import type { ConstantEmission, ErrorType, FunctionEmission } from "./funs.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { renderProgramOracle } from "./oracle.ts"
import type { OracleEntry, OracleView } from "./oracle.ts"
import { lineCommentText } from "./print.ts"
import { indexProgram } from "./program.ts"
import type { DeclRefusal, EmitGroup, Linked, ProgramIndex } from "./program.ts"
import { refusalLine, TranslatorRefusal } from "./refusal.ts"
import type { TranslatorCode } from "./refusal.ts"
import { collectShapes, renderShapesFile } from "./shapes.ts"
import { emitTypes } from "./type-decls.ts"

/** The translator's one interface (D-05 Decision 1, 5): `translate(modules, { root })`.
 *
 * The modules are ONE program. The program is indexed once (`program.ts`: the reference graph), every declaration is
 * emitted exactly once, the emission's own refusals are closed over the whole program (`TSL-E507` over references and
 * `TSL-E511` over import cycles, by id), and each module file is assembled HERE from that: the import header,
 * `open TsLean`, the module's namespace blocks (types, functions, extern comments) and the definitions in emit order
 * with `mutual … end`. What happened to each declaration is returned as an outcome; nothing is re-derived by
 * re-emitting, re-spelling or scanning the text. */

export type { TranslatorCode } from "./refusal.ts"
export type { OracleEntry } from "./oracle.ts"

export interface TranslateOptions {
  /** The root namespace of the generated Lean (`<Root>.<M>`, `<Root>.External`, …). Default {@link DEFAULT_LEAN_ROOT};
   * an invalid root throws (`leanRootProblem`). */
  readonly root?: string
}

/** A refusal of the project as a whole: its Lean layout cannot hold the modules (`TSL-E510`, `LeanNames.layoutProblems`),
 * or type declarations alone import one another in a cycle (`TSL-E511`, `Linked.typeOnlyCycles`). One per module involved. */
export interface ProjectRefusal {
  readonly code: "TSL-E510" | "TSL-E511"
  readonly module: string
  readonly message: string
}

/** A module's Lean identity and what its file imports. */
export interface ModuleOutcome {
  /** The TS module path. */
  readonly path: string
  /** The Lean module name (`<Root>.<M>`). */
  readonly lean: string
  /** The file, relative to the directory holding `<Root>.lean` (`<Root>/<M>.lean`): a key of {@link Translation.files}. */
  readonly file: string
  /** The Lean modules the file imports, in order: `TsLean`, `TsLean.Value`, `<Root>.External`, `<Root>.Shapes`, then the
   * modules whose declarations its emitted declarations mention (sorted). */
  readonly imports: readonly string[]
}

interface OutcomeBase {
  /** The TSIR declaration id. */
  readonly id: string
  /** The TS module path. */
  readonly module: string
  readonly kind: "function" | "constant" | "type"
  /** 1-based line in the module's file: the declaration, or (refused) its refusal comment. */
  readonly leanLine: number
}

export type DeclarationOutcome =
  | (OutcomeBase & {
      readonly status: "emitted"
      /** The fully qualified Lean name (`LeanNames.ref`). */
      readonly lean: string
      /** Functions only. */
      readonly errorType?: ErrorType
      /** Functions only: self- or mutually recursive (`partial_fixpoint`). */
      readonly recursive?: boolean
      /** Functions only, present exactly for a function emitted in backward mode (T-OUT-03, `backward-mode.ts`): the
       * ids of the parameters it returns with its result (and on its throw channel), in parameter order. */
      readonly backward?: { readonly mutated: readonly string[] }
      /** The names the declaration's supply invented, in order. */
      readonly invented: readonly string[]
    })
  | (OutcomeBase & {
      readonly status: "refused"
      readonly code: TranslatorCode
      readonly detail: string
      /** For `TSL-E507`/`TSL-E511`: the id of the declaration that caused the refusal. */
      readonly because?: string
    })

export interface Translation {
  readonly root: string
  /** Non-empty ⇒ `files` is empty and there are no `modules`, `declarations` or `oracle`. */
  readonly projectRefusals: readonly ProjectRefusal[]
  /** Every generated file, by path relative to the directory holding `<Root>.lean`: `<Root>.lean`, `<Root>/<M>.lean`,
   * `<Root>/External.lean`, `<Root>/Shapes.lean`, `<Root>/Oracle.lean`, `<Root>/<M>/Oracle.lean`. */
  readonly files: Readonly<Record<string, string>>
  /** By TS module path. */
  readonly modules: ReadonlyMap<string, ModuleOutcome>
  /** By TSIR id: every module-level function, constant and type. */
  readonly declarations: ReadonlyMap<string, DeclarationOutcome>
  /** The DRT oracle's dispatch table. */
  readonly oracle: readonly OracleEntry[]
}

/** The namespace blocks of a module file, as the file holds them (each ends with a newline). */
export interface ModuleBlocks {
  readonly types: string
  /** The `<Module>.Codec` block (T-VAL-05): empty when the module declares no record or union. */
  readonly codecs: string
  readonly funs: string
  readonly externals: string
}

/** Every declaration the emitter attempted, in order, since the last {@link resetEmissionLog}: the single-emission
 * counter. Test-only: exported from this module, never from the package. */
export const emissionLog: string[] = []
export function resetEmissionLog(): void {
  emissionLog.length = 0
}

/** Translate `modules` as one program. */
export function translate(modules: readonly TsirModule[], options: TranslateOptions = {}): Translation {
  return assemble(modules, options.root ?? DEFAULT_LEAN_ROOT).translation
}

export interface Assembled {
  readonly translation: Translation
  /** By TS module path. */
  readonly blocks: ReadonlyMap<string, ModuleBlocks>
}

/** A call of a function the program does not contain is the declaration's `TSL-E507` refusal (`ProgramIndex.link`),
 * not a defect of the enumeration: such a callee has no parameter sites. */
const withMissingCallees = (context: ProgramFlowContext): ProgramFlowContext => ({ ...context, signature: (callee) => context.signature(callee) ?? [] })

type Attempt<T> = { readonly emitted: T } | { readonly refusal: DeclRefusal }

function attempt<T>(emit: () => T): Attempt<T> {
  try {
    return { emitted: emit() }
  } catch (error) {
    if (error instanceof TranslatorRefusal) return { refusal: { code: error.code, detail: error.detail } }
    throw error
  }
}

/** Everything one module's emission produced, by declaration id. */
interface ModuleEmission {
  readonly module: TsirModule
  readonly order: readonly EmitGroup[]
  readonly constants: ReadonlyMap<string, Attempt<ConstantEmission>>
  readonly functions: ReadonlyMap<string, Attempt<FunctionEmission>>
}

/** Attempt every declaration of `module` once: its constants in source order, then its functions in emit order
 * (callees first). The order is observable: the module's fresh counter hands out `add_3`, `loop_12`, … in it, and
 * `LeanNames.forDeclaration` refuses any other. */
function emitModule(module: TsirModule, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): ModuleEmission {
  const constants = new Map<string, Attempt<ConstantEmission>>()
  for (const constant of module.constants) {
    emissionLog.push(constant.id as string)
    constants.set(constant.id as string, attempt(() => emitConstant(constant, program, lean, flowContext)))
  }
  const functions = new Map<string, Attempt<FunctionEmission>>()
  const byId = new Map(module.functions.map((f) => [f.id as string, f]))
  const order = program.emitOrder(module.path)
  for (const group of order) {
    for (const id of group.members) {
      emissionLog.push(id)
      functions.set(id, attempt(() => emitFunction(byId.get(id)!, group.recursive, program, lean, flowContext)))
    }
  }
  return { module, order, constants, functions }
}

/** A module's function block: constants, then defs callee-first (mutual blocks grouped and ordered by id), a refused
 * declaration being its refusal line. `sites` holds the 0-based line of each declaration within `lines`. */
function assembleFunctions(emission: ModuleEmission, linked: Linked): { readonly lines: readonly string[]; readonly sites: ReadonlyMap<string, number> } {
  const { module } = emission
  const lines: string[] = []
  const sites = new Map<string, number>()
  const place = (id: string, text: readonly string[], indent = ""): void => {
    sites.set(id, lines.length)
    for (const line of text) lines.push(`${indent}${line}`)
  }
  for (const constant of module.constants) {
    const id = constant.id as string
    const refusal = linked.refusal(id)
    if (refusal !== undefined) place(id, [refusalLine(refusal.code, "constant", constant.name, refusal.detail)])
    else place(id, (emission.constants.get(id) as { readonly emitted: ConstantEmission }).emitted.lines)
  }
  const names = new Map(module.functions.map((f) => [f.id as string, f.name]))
  for (const group of emission.order) {
    const kept: { readonly id: string; readonly lines: readonly string[] }[] = []
    for (const id of group.members) {
      const refusal = linked.refusal(id)
      if (refusal !== undefined) place(id, [refusalLine(refusal.code, "function", names.get(id)!, refusal.detail)])
      else kept.push({ id, lines: (emission.functions.get(id) as { readonly emitted: FunctionEmission }).emitted.lines })
    }
    if (group.members.length > 1 && kept.length > 0) {
      lines.push("mutual")
      for (const member of kept) place(member.id, member.lines, "  ")
      lines.push("end")
    } else {
      for (const member of kept) place(member.id, member.lines)
    }
  }
  return { lines, sites }
}

const namespaceBlock = (prefix: string, body: readonly string[]): readonly string[] => [`namespace ${prefix}`, ...body, `end ${prefix}`]
const headerLine = (comment: string): string => `-- ${lineCommentText(comment)}`
const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`

const refusedTranslation = (root: string, projectRefusals: readonly ProjectRefusal[]): Assembled => ({
  translation: { root, projectRefusals, files: {}, modules: new Map(), declarations: new Map(), oracle: [] },
  blocks: new Map(),
})

/** {@link translate}, with the module blocks the transitional `translateProgram` view returns. */
export function assemble(modules: readonly TsirModule[], root: string): Assembled {
  const program = indexProgram(modules)
  // Throws when `root` cannot be a root namespace.
  const lean = leanNames(program, root)
  const structural = lean.layoutProblems()
  const clashes = codecClashProblems(program, codecView(program, lean), new Set(structural.map((p) => p.module)))
  const layout = [...structural, ...clashes].sort((a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0))
  if (layout.length > 0) return refusedTranslation(root, layout)

  resetEmissionLog()
  const emissions = new Map<string, ModuleEmission>()
  const local = new Map<string, DeclRefusal>()
  // The context every declaration's flows are enumerated in (D-02 Decision 3): built once per translation.
  const flowContext = withMissingCallees(programFlowContext(program.modules))
  for (const module of program.modules) {
    const emission = emitModule(module, program, lean, flowContext)
    emissions.set(module.path, emission)
    for (const table of [emission.constants, emission.functions]) {
      for (const [id, tried] of table) if ("refusal" in tried) local.set(id, tried.refusal)
    }
  }
  const linked = program.link(local)
  if (linked.typeOnlyCycles.length > 0) {
    return refusedTranslation(root, linked.typeOnlyCycles.flatMap((cycle) => cycle.map((path): ProjectRefusal => ({
      code: "TSL-E511",
      module: path,
      message: `module ${path} is on an import cycle through type declarations (${[...cycle, cycle[0]].join(" → ")}); a Lean import cannot be cyclic: declare the types the modules share in one of them`,
    }))))
  }

  const files: Record<string, string> = {}
  const outcomes = new Map<string, ModuleOutcome>()
  const declarations = new Map<string, DeclarationOutcome>()
  const blocks = new Map<string, ModuleBlocks>()
  const codecs = codecView(program, lean)
  for (const module of program.modules) {
    const emission = emissions.get(module.path)!
    const identity = lean.module(module.path)
    const prefix = identity.lean
    const dependencies = linked.imports(module.path).map((d) => lean.module(d).lean)
    const imports = ["TsLean", "TsLean.Value", lean.external, lean.shapes, ...dependencies]

    const types = emitTypes(module, program.facts.types, lean)
    const functions = assembleFunctions(emission, linked)
    const typeBlock = namespaceBlock(prefix, [headerLine(`generated from ${module.path} — do not edit`), ...types.lines])
    const codecLines = codecBlock(module, codecs)
    const funBlock = namespaceBlock(prefix, [headerLine(`generated from ${module.path} — do not edit`), ...functions.lines])
    const externalBlock = namespaceBlock(prefix, [headerLine(`extern signatures for ${module.path} (T-P2-07 regeneration)`), ...module.externals.map((e) => `-- extern ${lineCommentText(e.id)}`)])
    const head = [...imports.map((m) => `import ${m}`), "", "open TsLean", ""]
    // Lines are 0-based here, `leanLine` is 1-based.
    const typesAt = head.length
    const codecAt = typesAt + typeBlock.length + 1
    const funsAt = codecAt + (codecLines.length === 0 ? 0 : codecLines.length + 1)
    const fileLines = [...head, ...typeBlock, "", ...(codecLines.length === 0 ? [] : [...codecLines, ""]), ...funBlock, "", ...externalBlock]
    files[identity.file] = text(fileLines)
    blocks.set(module.path, { types: text(typeBlock), codecs: codecLines.length === 0 ? "" : text(codecLines), funs: text(funBlock), externals: text(externalBlock) })
    outcomes.set(module.path, { path: module.path, lean: prefix, file: identity.file, imports })

    // Inside a namespace block: `namespace` and the header comment come first.
    const typeBase = typesAt + 2
    const funBase = funsAt + 2
    for (const decl of module.types) {
      const id = decl.id as string
      const base: OutcomeBase = { id, module: module.path, kind: "type", leanLine: typeBase + types.sites.get(id)! + 1 }
      const why = types.refused.get(id)
      declarations.set(id, why === undefined
        ? { ...base, status: "emitted", lean: lean.ref(id, decl.k), invented: [] }
        : { ...base, status: "refused", code: "TSL-E503", detail: why })
    }
    for (const constant of module.constants) {
      const id = constant.id as string
      const base: OutcomeBase = { id, module: module.path, kind: "constant", leanLine: funBase + functions.sites.get(id)! + 1 }
      const refusal = linked.refusal(id)
      declarations.set(id, refusal !== undefined
        ? { ...base, status: "refused", code: refusal.code, detail: refusal.detail, ...(refusal.because === undefined ? {} : { because: refusal.because }) }
        : { ...base, status: "emitted", lean: lean.ref(id), invented: (emission.constants.get(id) as { readonly emitted: ConstantEmission }).emitted.invented })
    }
    const recursive = new Map(emission.order.flatMap((group) => group.members.map((id) => [id, group.recursive] as const)))
    for (const fn of module.functions) {
      const id = fn.id as string
      const base: OutcomeBase = { id, module: module.path, kind: "function", leanLine: funBase + functions.sites.get(id)! + 1 }
      const refusal = linked.refusal(id)
      if (refusal !== undefined) {
        declarations.set(id, { ...base, status: "refused", code: refusal.code, detail: refusal.detail, ...(refusal.because === undefined ? {} : { because: refusal.because }) })
        continue
      }
      const emitted = (emission.functions.get(id) as { readonly emitted: FunctionEmission }).emitted
      declarations.set(id, { ...base, status: "emitted", lean: lean.ref(id), errorType: emitted.errorType, recursive: recursive.get(id)!, ...(emitted.backward === null ? {} : { backward: { mutated: emitted.backward } }), invented: emitted.invented })
    }
  }

  const view: OracleView = { index: program, linked, lean }
  const oracle = renderProgramOracle(view)
  files[`${root}/External.lean`] = renderExternalsFile(collectExternalSignatures(program.modules), lean)
  // One canonical structure per structural record shape (T-P2-09-F4).
  files[`${root}/Shapes.lean`] = renderShapesFile(collectShapes(program.modules, lean), lean)
  // The DRT oracles (T-P4-02): not imported by the library root.
  for (const [rel, content] of Object.entries(oracle.files)) files[`${root}/${rel}`] = content
  const paths = program.modules.map((m) => m.path)
  const rootImports = [`import ${lean.external}`, `import ${lean.shapes}`, ...paths.map((m) => `import ${lean.module(m).lean}`)]
  files[`${root}.lean`] = text(rootImports)
  return { translation: { root, projectRefusals: [], files, modules: outcomes, declarations, oracle: oracle.table }, blocks }
}
