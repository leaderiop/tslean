import { idName, openSharedTypes, pushAll } from "@ts-lean/tsir"
import { programFlowContext } from "@ts-lean/tsir"
import type { ProgramFlowContext, SourceSpan, TsirModule } from "@ts-lean/tsir"
import { codecBlock, codecClashProblems, codecView } from "./codec.ts"
import { collectExternalSignatures, renderExternalsFile } from "./externals.ts"
import { withDepth } from "./elaboration.ts"
import { defectLog } from "./defect-log.ts"
import { DefectFound, MOST_DEFECTS, blamed, defectOf, endingAt } from "./defects.ts"
import type { Defect } from "./defects.ts"
import { emitConstant, emitFunction } from "./funs.ts"
import type { ConstantEmission, ErrorType, FunctionEmission } from "./funs.ts"
import { atHeldTypes } from "./held-types.ts"
import { atKnownVoids } from "./void-values.ts"
import { gaveUpOn, largeDeclaration, withoutTypes } from "./large-types.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { renderProgramOracle } from "./oracle.ts"
import type { OracleEntry } from "./oracle.ts"
import type { SourceOperation } from "./operations.ts"
import { recursiveUses } from "./monotone.ts"
import type { RecursiveUses } from "./monotone.ts"
import { lineCommentText } from "./print.ts"
import { displayDecl, indexProgram, programReadsLocalTime, ZONE_VARIABLE } from "./program.ts"
import type { DeclRefusal, EmitGroup, Linked, ProgramIndex } from "./program.ts"
import { refusalLine, TranslatorRefusal } from "./refusal.ts"
import type { TranslatorCode } from "./refusal.ts"
import { collectShapes, renderShapesFile } from "./shapes.ts"
import { emitTypes } from "./type-decls.ts"
import type { TypeEmission } from "./type-decls.ts"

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
  /** What Lean gave up on when an earlier translation of these modules was built, by TSIR id, with Lean's message: refused
   * (`TSL-E500`), with what uses it (T-P6-448, `gave-up.ts`). */
  readonly gaveUp?: ReadonlyMap<string, string>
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
  /** The Lean names of the types that the module declares and no declaration of the program has: the translator made them
   * (`held-types.ts`). Absent where there are none. */
  readonly made?: readonly string[]
}

interface OutcomeBase {
  /** The TSIR declaration id. */
  readonly id: string
  /** The TS module path. */
  readonly module: string
  readonly kind: "function" | "constant" | "type"
  /** 1-based line in the module's file, or in `leanFile`: the declaration, or (refused) its refusal comment. */
  readonly leanLine: number
  /** The file that holds the declaration, a key of {@link Translation.files}, when it is not the module's: a type of a module that
   * another imports back (`Linked.sharedTypes`). */
  readonly leanFile?: string
  /** The declaration's own TSIR span, UTF-16 offsets, as the TSIR declares it (source maps read it here): always for a
   * function or constant; for a type, its `TsirTypeDecl.span` (`tsir/0.10`, T-P0-27), absent when the TSIR has none. */
  readonly span?: SourceSpan
  /** A monomorphized instance's generic's source name (`TsirFunction.instanceOf.name`, `tsir/0.11`, T-P4-17): its span is
   * the generic's node, which spells this name, never the instance's. Absent on every other declaration. */
  readonly instanceOf?: string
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
      /** What the Lean text of each expression adds, in the order of the source (T-P6-429); none for a type. */
      readonly operations: readonly SourceOperation[]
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
  /** The declarations refused `TSL-E599`, each with the error that was thrown. A command that reads a translation says each. */
  readonly defects: readonly Defect[]
}

/** Every declaration the emitter attempted, in order, since the last {@link resetEmissionLog}, a run that a defect ended left out:
 * the single-emission counter. Test-only: exported from this module, never from the package. */
export const emissionLog: string[] = []
export function resetEmissionLog(): void {
  emissionLog.length = 0
}

/** A call of a function the program does not contain is the declaration's `TSL-E507` refusal (`ProgramIndex.link`),
 * not a defect of the enumeration: such a callee has no parameter sites. */
const withMissingCallees = (context: ProgramFlowContext): ProgramFlowContext => ({ ...context, signature: (callee) => context.signature(callee) ?? [] })

type Attempt<T> = { readonly emitted: T } | { readonly refusal: DeclRefusal }

/** The refusal of a function or a constant that mentions a type refused for an error of ours, or one that holds such a type (T-P6-772): by the
 * references of the TSIR, as the link closes over the functions. */
function usesLostType(id: string, module: string, program: ProgramIndex): DeclRefusal | undefined {
  for (const { target } of program.references(id)) {
    const lost = largeDeclaration(target, program.facts.types)
    if (lost !== undefined && lost.code !== "TSL-E500") return { code: "TSL-E507", detail: `uses the type ${displayDecl(target, module)}, which the translator refused (${lost.code})`, because: target }
  }
  return undefined
}

/** Tries `emit` for the declaration `id`. `known`: the defects of the runs before; a declaration of one is refused, and its
 * names are handed out, so that the order of the others stands. */
function attempt<T>(id: string, module: string, emit: () => T, lean: LeanNames, known: ReadonlyMap<string, Defect>, program: ProgramIndex): Attempt<T> {
  const defect = known.get(id)
  const refusal = defect !== undefined ? { code: "TSL-E599", detail: defect.detail } as const : known.size === 0 ? undefined : usesLostType(id, module, program)
  if (refusal !== undefined) {
    lean.forDeclaration(id)
    return { refusal }
  }
  try {
    return { emitted: emit() }
  } catch (error) {
    if (error instanceof TranslatorRefusal) return { refusal: { code: error.code, detail: error.detail } }
    // Of a type that the emission asked for.
    if (error instanceof DefectFound) throw error
    throw new DefectFound(defectOf(id, module, error))
  }
}

/** Everything one module's emission produced, by declaration id. */
interface ModuleEmission {
  readonly module: TsirModule
  readonly order: readonly EmitGroup[]
  readonly constants: ReadonlyMap<string, Attempt<ConstantEmission>>
  readonly functions: ReadonlyMap<string, Attempt<FunctionEmission>>
}

/** Attempt every declaration of `module` once, in emit order: callees first over functions AND constants, the constants
 * that name no function of the module first in source order (T-OUT-13). The order is observable: the module's fresh
 * counter hands out `add_3`, `loop_12`, … in it, and `LeanNames.forDeclaration` refuses any other. */
function emitModule(module: TsirModule, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext, known: ReadonlyMap<string, Defect>): ModuleEmission {
  const tried = <T>(id: string, emit: () => T): Attempt<T> => attempt(id, module.path, emit, lean, known, program)
  const constants = new Map<string, Attempt<ConstantEmission>>()
  const functions = new Map<string, Attempt<FunctionEmission>>()
  const constantById = new Map(module.constants.map((c) => [c.id as string, c]))
  const functionById = new Map(module.functions.map((f) => [f.id as string, f]))
  const order = program.emitOrder(module.path)
  for (const group of order) {
    for (const id of group.members) {
      emissionLog.push(id)
      const constant = constantById.get(id)
      if (constant !== undefined) {
        constants.set(id, group.recursive
          ? tried(id, () => {
            // Hand out the names first (the emission order is checked), then refuse: Lean cannot define a constant on a cycle.
            lean.forDeclaration(id)
            const others = group.members.filter((m) => m !== id).map((m) => `\`${idName(m)}\``)
            throw new TranslatorRefusal("TSL-E500", `is on a reference cycle${others.length === 0 ? " with itself" : ` with ${others.join(", ")}`}: Lean cannot define a constant mutually with other definitions (a value has no \`partial_fixpoint\`)`)
          })
          : tried(id, () => emitConstant(constant, program, lean, flowContext)))
      }
      else functions.set(id, tried(id, () => emitFunction(functionById.get(id)!, group.recursive, program, lean, flowContext)))
    }
  }
  return { module, order, constants, functions }
}

/** The program linked with its refusals, those of the constants included that read a constant whose value the reference run
 * cannot tell and that is emitted all the same: a pure term (`funs.ts#UnprovenRead`, T-P6-209). A reader the link refuses already
 * is left as it is, and one of a reader refused here is its `TSL-E507`: a path holds the paths of the constants on it, so the
 * shorter ones are decided first. */
function withUnprovenReads(program: ProgramIndex, emissions: Iterable<ModuleEmission>, local: Map<string, DeclRefusal>): Linked {
  const linked = program.link(local)
  const unproven = [...emissions].flatMap((emission) => [...emission.constants].flatMap(([id, tried]) => ("emitted" in tried && tried.emitted.unproven !== undefined ? [{ id, ...tried.emitted.unproven }] : [])))
  const refused = unproven.sort((a, b) => a.reads.length - b.reads.length).filter(({ id, reads, refusal }) => {
    if (linked.refusal(id) !== undefined || reads.some((read) => local.has(read))) return false
    local.set(id, refusal)
    return true
  })
  return refused.length === 0 ? linked : program.link(local)
}

/** A module's declaration block: defs callee-first over constants and functions (mutual blocks grouped and ordered by id), a refused
 * declaration being its refusal line, and after a group the lemmas of the members that a recursive function is given to
 * (`monotone.ts`). `sites` holds the 0-based line of each declaration within `lines`. */
function assembleFunctions(emission: ModuleEmission, linked: Linked, uses: RecursiveUses, lean: LeanNames): { readonly lines: readonly string[]; readonly sites: ReadonlyMap<string, number> } {
  const { module } = emission
  const lines: string[] = []
  const sites = new Map<string, number>()
  const place = (id: string, text: readonly string[], indent = ""): void => blamed(id, module.path, () => {
    sites.set(id, lines.length)
    // An element may hold a multi-line term (a constant whose initialiser needs a `do` block): every physical line is
    // one line of the file, so `lines.length` stays the 0-based line of the next declaration. The indent keeps going
    // to the first line of an element only (the bytes of the file do not change).
    for (const line of text) pushAll(lines, `${indent}${line}`.split("\n"))
  })
  const names = new Map([...module.functions.map((f) => [f.id as string, f.name] as const), ...module.constants.map((c) => [c.id as string, c.name] as const)])
  const kinds = new Map([...module.functions.map((f) => [f.id as string, "function"] as const), ...module.constants.map((c) => [c.id as string, "constant"] as const)])
  for (const group of emission.order) {
    const kept: { readonly id: string; readonly lines: readonly string[] }[] = []
    for (const id of group.members) {
      const refusal = linked.refusal(id)
      if (refusal !== undefined) place(id, [refusalLine(refusal.code, kinds.get(id)!, names.get(id)!, refusal.detail)])
      else {
        const emitted = kinds.get(id) === "constant" ? emission.constants.get(id) : emission.functions.get(id)
        const text = (emitted as { readonly emitted: { readonly lines: readonly string[] } }).emitted.lines
        kept.push({ id, lines: uses.named.has(id) ? [...text.slice(0, -1), `${text.at(-1)!} monotonicity by tsl_mono`] : text })
      }
    }
    if (group.members.length > 1 && kept.length > 0) {
      lines.push("mutual")
      for (const member of kept) place(member.id, member.lines, "  ")
      lines.push("end")
    } else {
      for (const member of kept) place(member.id, member.lines)
    }
    for (const { id } of kept) {
      const params = uses.takers.get(id)
      if (params === undefined) continue
      const generic = (emission.functions.get(id) as { readonly emitted: FunctionEmission }).emitted.errorType === "generic"
      lines.push(`tsl_monotone ${lean.site(id)}${generic ? " {ε}" : ""} (${params.map((given) => (given ? "f" : "_")).join(" ")})`)
    }
  }
  return { lines, sites }
}

const namespaceBlock = (prefix: string, body: readonly string[]): readonly string[] => [`namespace ${prefix}`, ...body, `end ${prefix}`]
const headerLine = (comment: string): string => `-- ${lineCommentText(comment)}`
const text = (lines: readonly string[]): string => `${lines.join("\n")}\n`

const refusedTranslation = (root: string, projectRefusals: readonly ProjectRefusal[]): Translation => (
  { root, projectRefusals, files: {}, modules: new Map(), declarations: new Map(), oracle: [], defects: [] }
)

/** Translate `modules` as one program.
 *
 * An error that is no refusal, met while a function or a constant is emitted or gets its entry of the oracle, refuses that declaration alone (T-P6-464, T-P6-770).
 * Met in a type, in its codec or in its shape, it refuses that type, all that holds it and all that mentions it (T-P6-772). The program
 * is then translated again from its modules with the declaration refused, so the result does not depend on where the error came. An
 * error met anywhere else ends the run, with the name of the module or the file where it was met; and so does one declaration more than {@link MOST_DEFECTS}.
 *
 * Throws for a module that was read from its text and not decoded: a type that is written once would be a declaration of the program
 * (T-P6-382). */
export function translate(modules: readonly TsirModule[], options: TranslateOptions = {}): Translation {
  const root = options.root ?? DEFAULT_LEAN_ROOT
  const written = modules.find((module) => openSharedTypes(module) !== module)
  if (written !== undefined) throw new Error(`ts-lean internal error: ${written.path} is as it is written: decodeTsirModule makes the module of it`)
  // What is made of a record that a type predicate claims has more fields is typed by the record (T-P6-225).
  const held = atHeldTypes(atKnownVoids(modules))
  const known = new Map<string, Defect>()
  for (;;) {
    try {
      return translateHeld(held, root, known, options.gaveUp ?? new Map())
    } catch (error) {
      if (!(error instanceof DefectFound)) throw error
      defectLog.push(error.defect)
      // Refused already, and the error came again: it has another cause than what the refusal leaves out.
      if (known.has(error.defect.id)) throw new Error(`ts-lean internal error: ${error.defect.id} is refused and meets an error of ts-lean again: ${error.defect.detail}`, { cause: error.defect.error })
      if (known.size === MOST_DEFECTS) {
        throw new Error(`ts-lean internal error: more than ${MOST_DEFECTS} declarations met an error of ts-lean, the last ${error.defect.id}: ${error.defect.detail}`, { cause: error.defect.error })
      }
      known.set(error.defect.id, error.defect)
    }
  }
}

function translateHeld(held: ReturnType<typeof atHeldTypes>, root: string, known: ReadonlyMap<string, Defect>, gaveUp: ReadonlyMap<string, string>): Translation {
  const program = indexProgram(held.modules)
  endingAt("the types of the program", () => withoutTypes(program.facts.types, gaveUp, known))
  // Throws when `root` cannot be a root namespace.
  const lean = leanNames(program, root)
  const structural = lean.layoutProblems()
  const codecs = endingAt("the codecs of the program", () => codecView(program, lean))
  const clashes = codecClashProblems(program, codecs, new Set(structural.map((p) => p.module)))
  const layout = [...structural, ...clashes].sort((a, b) => (a.module < b.module ? -1 : a.module > b.module ? 1 : 0))
  if (layout.length > 0) return refusedTranslation(root, layout)

  resetEmissionLog()
  const emissions = new Map<string, ModuleEmission>()
  const local = new Map<string, DeclRefusal>()
  // The context every declaration's flows are enumerated in (D-02 Decision 3): built once per translation.
  const flowContext = withMissingCallees(programFlowContext(program.modules))
  for (const module of program.modules) {
    const emission = emitModule(module, program, lean, flowContext, known)
    emissions.set(module.path, emission)
    for (const table of [emission.constants, emission.functions]) {
      for (const [id, tried] of table) {
        const said = gaveUp.get(id)
        if ("refusal" in tried) local.set(id, tried.refusal)
        else if (said !== undefined) local.set(id, { code: "TSL-E500", detail: gaveUpOn(said) })
      }
    }
  }
  const emitted = new Map([...emissions.values()].flatMap((emission) => [...emission.functions].flatMap(([id, tried]) => ("emitted" in tried ? [[id, tried.emitted] as const] : []))))
  const uses = endingAt("the recursive functions of the program", () => recursiveUses(program, emitted, known))
  for (const [id, refusal] of uses.refusals) if (!local.has(id)) local.set(id, refusal)
  const linked = endingAt("the link of the program, whose modules import one another", () => withUnprovenReads(program, emissions.values(), local))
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
  // A program that reads local time binds the zone in every function block (realm.8, T-P6-54; `programReadsLocalTime`).
  const zone = programReadsLocalTime(program.modules) ? [ZONE_VARIABLE] : []
  const shapesFile = `${root}/Shapes.lean`
  /** The types of a module and their codecs. */
  const typeSection = (module: TsirModule, types: TypeEmission): readonly string[] => {
    const codecLines = codecBlock(module, codecs)
    return [...namespaceBlock(lean.module(module.path).lean, [headerLine(`generated from ${module.path} — do not edit`), ...types.lines]), "", ...(codecLines.length === 0 ? [] : [...codecLines, ""])]
  }
  const ofEach = <T>(what: string, make: (module: TsirModule) => T): ReadonlyMap<string, T> =>
    new Map(program.modules.map((module) => [module.path as string, endingAt(`the ${what} of the module ${module.path}`, () => make(module))] as const))
  const typesOf = ofEach("types", (module) => emitTypes(module, program.facts.types, lean))
  const sectionOf = ofEach("codecs", (module) => typeSection(module, typesOf.get(module.path)!))
  const functionsOf = ofEach("functions", (module) => assembleFunctions(emissions.get(module.path)!, linked, uses, lean))
  const oracle = endingAt("the oracle of the program", () => renderProgramOracle({ index: program, linked, lean }))
  const signatures = endingAt("the external calls of the program", () => collectExternalSignatures(program.modules, known))
  const externals = endingAt(`the file ${root}/External.lean`, () => renderExternalsFile(signatures, lean))
  // Whatever names a shape is made before the shapes: a tuple or a function type has one only where a text names it (T-P6-382).
  const texts = [...sectionOf.values(), ...[...functionsOf.values()].map((functions) => functions.lines)].map((lines) => lines.join("\n"))
  const shapes = endingAt(`the file ${shapesFile}, which has the types of every module`, () => renderShapesFile(collectShapes(program.modules, lean, program.facts.types, [...texts, externals, ...Object.values(oracle.files)]), lean).split("\n").slice(0, -1))
  // The 0-based line of `Shapes.lean` where the types of such a module begin.
  const sharedAt = new Map<string, number>()
  for (const path of linked.sharedTypes) {
    shapes.push("")
    sharedAt.set(path, shapes.length)
    pushAll(shapes, sectionOf.get(path)!.slice(0, -1))
  }
  for (const module of program.modules) endingAt(`the file of the module ${module.path}`, () => {
    const emission = emissions.get(module.path)!
    const identity = lean.module(module.path)
    const prefix = identity.lean
    const dependencies = linked.imports(module.path).map((d) => lean.module(d).lean)
    const imports = ["TsLean", "TsLean.Value", lean.external, lean.shapes, ...dependencies]

    const types = typesOf.get(module.path)!
    const functions = functionsOf.get(module.path)!
    const inShapes = sharedAt.get(module.path)
    const typeLines = inShapes === undefined ? sectionOf.get(module.path)! : [headerLine(`the types of ${module.path} are in ${shapesFile}: a module that it imports names one`), ""]
    const funBlock = namespaceBlock(prefix, [headerLine(`generated from ${module.path} — do not edit`), ...zone, ...functions.lines])
    const externalBlock = namespaceBlock(prefix, [headerLine(`extern signatures for ${module.path} (T-P2-07 regeneration)`), ...module.externals.map((e) => `-- extern ${lineCommentText(e.id)}`)])
    const head = [...imports.map((m) => `import ${m}`), "", "open TsLean", ""]
    // Lines are 0-based here, `leanLine` is 1-based.
    const typesAt = head.length
    const funsAt = typesAt + typeLines.length
    const fileLines = [...head, ...typeLines, ...funBlock, "", ...externalBlock]
    files[identity.file] = text(fileLines)
    // A type only the translator names is no declaration of the program. A refused one stands in the text as `opaque`: nothing was made of it.
    const made = module.types.filter((decl) => held.added.has(decl.id) && !types.refused.has(decl.id)).map((decl) => lean.ref(decl.id, decl.k))
    outcomes.set(module.path, { path: module.path, lean: prefix, file: identity.file, imports, ...(made.length === 0 ? {} : { made }) })

    // Inside a namespace block: `namespace` and the header comment come first.
    const typeBase = (inShapes ?? typesAt) + 2
    const funBase = funsAt + 2 + zone.length
    for (const decl of module.types) {
      const id = decl.id as string
      if (held.added.has(id)) continue
      const base: OutcomeBase = { id, module: module.path, kind: "type", leanLine: typeBase + types.sites.get(id)! + 1, ...(inShapes === undefined ? {} : { leanFile: shapesFile }), ...(decl.span === undefined ? {} : { span: decl.span }) }
      const why = types.refused.get(id)
      declarations.set(id, why === undefined
        ? { ...base, status: "emitted", lean: lean.ref(id, decl.k), invented: [], operations: [] }
        : { ...base, status: "refused", code: why.code, detail: why.detail, ...(why.because === undefined ? {} : { because: why.because }) })
    }
    for (const constant of module.constants) {
      const id = constant.id as string
      const base: OutcomeBase = { id, module: module.path, kind: "constant", leanLine: funBase + functions.sites.get(id)! + 1, span: constant.span }
      const refusal = linked.refusal(id)
      declarations.set(id, refusal !== undefined
        ? { ...base, status: "refused", code: refusal.code, detail: refusal.detail, ...(refusal.because === undefined ? {} : { because: refusal.because }) }
        : { ...base, status: "emitted", lean: lean.ref(id), invented: (emission.constants.get(id) as { readonly emitted: ConstantEmission }).emitted.invented, operations: (emission.constants.get(id) as { readonly emitted: ConstantEmission }).emitted.operations })
    }
    const recursive = new Map(emission.order.flatMap((group) => group.members.map((id) => [id, group.recursive] as const)))
    for (const fn of module.functions) {
      const id = fn.id as string
      const base: OutcomeBase = { id, module: module.path, kind: "function", leanLine: funBase + functions.sites.get(id)! + 1, span: fn.span, ...(fn.instanceOf === undefined ? {} : { instanceOf: fn.instanceOf.name }) }
      const refusal = linked.refusal(id)
      if (refusal !== undefined) {
        declarations.set(id, { ...base, status: "refused", code: refusal.code, detail: refusal.detail, ...(refusal.because === undefined ? {} : { because: refusal.because }) })
        continue
      }
      const emitted = (emission.functions.get(id) as { readonly emitted: FunctionEmission }).emitted
      declarations.set(id, { ...base, status: "emitted", lean: lean.ref(id), errorType: emitted.errorType, recursive: recursive.get(id)!, ...(emitted.backward === null ? {} : { backward: { mutated: emitted.backward } }), invented: emitted.invented, operations: emitted.operations })
    }
  })

  files[`${root}/External.lean`] = externals
  // One canonical structure per structural record shape (T-P2-09-F4).
  files[shapesFile] = text(shapes)
  // The DRT oracles (T-P4-02): not imported by the library root.
  for (const [rel, content] of Object.entries(oracle.files)) files[`${root}/${rel}`] = content
  const paths = program.modules.map((m) => m.path)
  const rootImports = [`import ${lean.external}`, `import ${lean.shapes}`, ...paths.map((m) => `import ${lean.module(m).lean}`)]
  files[`${root}.lean`] = text(rootImports)
  for (const [path, content] of Object.entries(files)) files[path] = endingAt(`the file ${path}`, () => withDepth(content))
  return { root, projectRefusals: [], files, modules: outcomes, declarations, oracle: oracle.table, defects: [...known.values()] }
}
