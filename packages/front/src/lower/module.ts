import { nominalBrand } from "../adapters/effect-brand.ts"
import { matcherFunction } from "../adapters/effect-match.ts"
import { realpathSync } from "node:fs"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { isAbsolute, relative } from "node:path"

import type { Assumption, DeclId, Diagnostic, ExternalId, SourceSpan, LocalId, Origin, Place, TsirConst, TsirExpr, TsirExternal, TsirFunction, TsirModule, TsirProgram, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { fieldValueType, forEachNode, idModule, idName, maxOf, pushAll, typeKey as mappedTypeKey, walkStmts, SCHEMA_VERSION, withContentHash, type LibModelId } from "@ts-lean/tsir"
import { certain, CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { TupleElementKind, TypeRef } from "../tsapi.ts"
import type { Node, SignatureRef, SourceFile, VariableStatement } from "../tsapi.ts"
import { quoted } from "../form-names.ts"
import { classFieldsDefined } from "../compiler-options.ts"
import { CODES, type DiagnosticCode } from "../diagnostics.ts"
import { resolveOrigin } from "../origin.ts"
import { spanOf } from "../span.ts"
import { libraryRegistry, modelIdForOrigin, type LibraryRegistry } from "../registry/index.ts"
import { ProjectRefusal, withProject, type LoadedProject, type ProjectError } from "../project.ts"
import { withUses } from "../types/declared-values.ts"
import { checkpointTypeMap, collectTypeDecls, collectedType, createTypeMapContext, declarationDiagnostics, declarationSpan, declarations, isErrorClassShape, isOfAnotherModule, isRecordClassRefusal, mapType, recordClassShape, topLevelOf, refusedTypes, type RecordClassBase, type RecordClassMethod, type RecordClassShape, rollbackTypeMap, type CheckerType, type ConditionalInstantiation, type TypeMapContext, restListOf } from "../types.ts"
import { DEFAULT_INSTANCE_CAP, planMonomorphizationSafe, type MonoBinding, type MonoInstance } from "../mono.ts"
import { refuseUnknownUse, typeHoldsUnknown, unknownUseRefusal } from "./unknown-uses.ts"
import { beginDeclaration, bindLocal, bug, functionInitializer, freshSynthesizedLocal, refuseExpr, refuseOtherRestParameter, refuseTupleRestParameter, reserveLocalId, valueDeclId, withLocalScope, ownSignature, lowerExpr, type LowerContext } from "./context.ts"
import { makeLowerContext } from "./lowerers.ts"
import { findEmbeddedDiagnostic } from "../types/codes.ts"
import { retractType } from "../types/context.ts"
import { DEFAULT_EXPORT } from "../types/names.ts"
import { letWrittenAt, writtenAt, writtenDetail } from "./written-names.ts"
import { assertWellScoped, missingTypes, namedTypes, type Lowered } from "../tsir-scope.ts"
import { SELF_ID, unbuiltFields, widerRecordClassValue, withClassReceiver, withOwnParameters } from "./expr.ts"
import { lowerDefaultParameter, lowerPatternParameter, prependHeadBindings } from "./default-params.ts"
import { dependentNonFiniteMessage, firstNonFiniteLiteral, nonFiniteLiteralMessage } from "../literal-range.ts"
import { desugarMapWriteBacks, refuseInPlaceMutation } from "./receiver-mutation.ts"
import { loadsBackOf, requiredOf } from "./loads-the-project.ts"
import { elideVisitedSets } from "./visited-set.ts"
import { lowerOpaqueCall } from "./call-flows.ts"
import { isAmbientStatement, isInstantiatedNamespace, loaderAt, moduleInitJudgement, moduleInitRefusals, presentDeclarations, unverifiedWriters, type KeyedReads, type ModuleInitInputs } from "./module-init.ts"
import { paramMutationFacts } from "../effects.ts"
import { dataClassOf, keepsItsArguments, LAYER_TYPE, schemaWiring, serviceTable } from "../adapters/effect-types.ts"
import { asyncFunctionRefusal, asyncResultType, isAsyncFunction, withAsyncFrame } from "../adapters/async.ts"

export type LoweredStatements = readonly TsirStmt[] | Diagnostic

function refuseStmt(ctx: LowerContext, code: DiagnosticCode, node: Node, detail: string): Diagnostic {
  return refuseExpr(ctx, code, node, detail)
}

function typeAt(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0)
}

/** The type a declaration is annotated with; `undefined` without one, or where the mapper refuses it. */
function annotationOf(ctx: LowerContext, declaration: Node): TsirType | undefined {
  const annotation = (declaration as unknown as { readonly type?: Node }).type
  const type = annotation === undefined ? undefined : typeAt(ctx, annotation)
  return type === undefined || "code" in type ? undefined : type
}

/** The result of a function that carries no annotation of its own: the one of the function type its constant is declared at
 * (`const mk: (n: number) => Opt = (n) => ({ v: n })`, T-P6-353), so that each `return` lands there; else the inferred one. A
 * declared `void` says nothing about the value. */
function unannotatedResult(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const parent = certain(() => ctx.adapter.parentOf(node))
  const annotated = parent?.kind === SyntaxKind.VariableDeclaration ? annotationOf(ctx, parent) : undefined
  const declared = annotated?.k === "option" ? annotated.some : annotated
  return declared?.k !== "fn" || declared.result.k === "void" ? returnTypeAt(ctx, node) : declared.result
}

/** The inferred return type of a function-like node (its own signature's). */
function returnTypeAt(ctx: LowerContext, node: Node): TsirType | Diagnostic {
  const own = ownSignature(ctx, node)
  if (own === undefined) return refuseExpr(ctx, "TSL-E230", node, "a function without exactly one call signature")
  const result = certain(() => ctx.adapter.signatureShape(own).returnType)
  if (result === undefined) return refuseExpr(ctx, "TSL-E230", node, "a function whose return type does not resolve")
  return mapType(ctx.types, result, node, 0)
}

function span(ctx: LowerContext, node: Node) {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

function isDiagnostic(value: LoweredFunction | LoweredStatements | Diagnostic): value is Diagnostic {
  return "code" in value
}


import { isBindingPattern } from "./patterns.ts"
import { lowerFunctionBody, lowerStmtList, resetLabelState } from "./stmt.ts"
import type { LateRefusal } from "../diagnostics.ts"
import { type UnverifiedWriters } from "../foreign-writes.ts"
import type { BelievedPlaces, GivenExports } from "../foreign-writes.ts"

/** Per-declaration census record (TSL-C1 counts declarations). All-or-nothing
 * per declaration: a declaration either lowers fully or is omitted from the
 * module with every diagnostic it produced. */
export interface DeclarationOutcome {
  readonly decl: string
  readonly status: "extracted" | "refused" | "reexport" | "typeOnly"
  readonly codes: readonly DiagnosticCode[]
  /** Span of the top-level statement the outcome came from (T-P2-08). */
  readonly span?: SourceSpan
  /** The first parameter of the extracted function is the object `this` of a method or an accessor (T-P6-469). The TSIR does
   * not say it: a parameter that the program itself names `self` looks the same there. */
  readonly receiver?: true
  /** Of an instance of a generic function, refused or not: the name of that function in the source (T-P6-320). */
  readonly instanceOf?: string
  /** Of a constant that holds a schema, until the last refusal is in (T-P6-802): the constants that it reads and that have to be accepted, and why Effect may
   * refuse to make it. */
  readonly wiring?: { readonly waitsFor: readonly string[]; readonly doubt?: string | undefined }
}

export interface ExtractResult {
  readonly program: TsirProgram
  readonly outcomes: readonly DeclarationOutcome[]
}

const TYPESCRIPT_VERSION = "7.0.2"

/** Extract a whole project into a TSIR program: every project-owned source
 * file becomes a module; function declarations and arrow-function consts
 * become functions, top-level consts become constants, opaque package/lib
 * callees become externals, and interfaces/type aliases become type
 * declarations. Modules are sorted by path and functions by name within a
 * module. */
export interface ExtractOptions {
  /** Repository root (absolute). */
  readonly repoRoot: string
  /** Pre-hash hook (T-P0-10): refines effect summaries and appends trust
   * assumptions to the built program before the content hash is computed. */
  /** Post-lowering annotation (effects, thrown types, trust, ownership). It
   * may refuse declarations with {@link refuseAfterLowering}, which updates
   * `outcomes` and the program's diagnostics in place (T-P3-08). */
  readonly annotate?: (program: TsirProgram, project: LoadedProject, outcomes: DeclarationOutcome[]) => void
  /** Census support (T-P0-13): extract only the module at this
   * repo-relative path (the project still opens whole, so cross-file
   * symbols resolve); other loaded files are ignored. */
  readonly onlyModule?: string | undefined
  /** Census support (T-P0-13): observed once the project is open, before
   * lowering — the census reads checker-level semantic diagnostics
   * (advisory Effect LSP codes, EV-20) from it. */
  readonly onLoaded?: ((project: LoadedProject) => void) | undefined
  /** The library registry the lowering reads (T-P3-17): the model entries, and the external contracts they carry
   * (`LibraryModelEntry.contract`). Default: the registry of the discovered area modules (`libraryRegistry`). */
  readonly registry?: LibraryRegistry | undefined
  /** TEST ONLY (T-P0-47). Keep the declarations TSL-E313/TSL-E314 refuse. Their Lean
   * would drop the mutation (see `receiver-mutation.ts`), so nothing that emits
   * or reports on the program may set this: it exists so the ownership passes
   * (`ownership/*`, unwired until T-P3-08) can still be tested on real lowered
   * IR that mutates a receiver. `receiver-mutation.test.ts` pins that no
   * production source sets it. */
  readonly keepReceiverMutation?: boolean | undefined
  /** TEST ONLY, no effect since T-P5-03b. It kept the declarations TSL-E400 withheld (Effect computations the translator
   * could not emit, T-P5-02); the translator emits them now (`packages/translate/src/effect.ts`) and the gate is gone, so
   * every extraction keeps them. Kept so the tests that pass it still type-check; T-BLT-22 retires it with them. */
  readonly keepEffectComputations?: boolean | undefined
}

export async function extractProgram(
  tsconfigPath: string,
  options?: ExtractOptions,
): Promise<ExtractResult> {
  const registry = options?.registry ?? (await libraryRegistry)
  const repoRoot = options?.repoRoot
  if (repoRoot === undefined) throw new Error("extractProgram: options.repoRoot is required")
  try {
    return withProject({ repoRoot, tsconfig: tsconfigPath }, (project) => {
      options?.onLoaded?.(project)
      // A project whose source files leave the root has no program to build: every span is repository-relative
      // (TSL-E005), so the refusal is the whole result, not a throw from the first span.
      const unextractable = project.errors.filter((error) => error.code === "TSL-E005")
      if (unextractable.length > 0) return refusedExtraction(tsconfigPath, project.options, unextractable, repoRoot)
      const result = buildProgram(project, registry, tsconfigPath, repoRoot, options?.onlyModule, options?.keepReceiverMutation === true, options?.keepEffectComputations === true)
      // What code the model does not run can write is refused (T-P2-56). The
      // production wrapper does it inside `annotate`, after the ownership
      // refusals (a refused initializer is unmodelled code too).
      if (options?.annotate === undefined) refuseUnmodelledModuleState(result.program, project, result.outcomes as DeclarationOutcome[], repoRoot, new Map(), new Map())
      options?.annotate?.(result.program, project, result.outcomes as DeclarationOutcome[])
      refuseVanished(result.program, result.outcomes as DeclarationOutcome[])
      // Every extraction result is well-scoped TSIR (T-P0-54, EL-COMP-005 §5.1):
      // a violation is a front-end bug and fails the extraction, never an
      // `extracted` outcome whose Lean names a binding it does not have.
      assertWellScoped(result.program, options?.onlyModule === undefined ? "project" : "one module")
      return { program: withContentHash(result.program), outcomes: result.outcomes.map(({ wiring: _, ...row }) => row) }
    })
  } catch (error) {
    // The loader refused before there was a project (the tsconfig is outside the root, or TypeScript did not open it).
    if (error instanceof ProjectRefusal) return refusedExtraction(tsconfigPath, {}, [error.refusal], repoRoot)
    throw error
  }
}

/** The result for a project the loader refused and could not extract: no modules, no outcomes, and the located
 * refusals as program diagnostics (`loaderRefusals` reads them back). */
function refusedExtraction(
  tsconfigPath: string,
  compilerOptions: object,
  refusals: ReadonlyArray<ProjectError>,
  repoRoot: string,
): ExtractResult {
  const program: Omit<TsirProgram, "contentHash"> = {
    schemaVersion: SCHEMA_VERSION,
    project: {
      tsconfig: tsconfigPath,
      compilerOptions: serializableOptions(compilerOptions, repoRoot),
      typescriptVersion: TYPESCRIPT_VERSION,
    },
    dependencies: {},
    modules: [],
    diagnostics: refusals.map(({ code, category, message, span, hint }) => ({ code, category, message, span, ...(hint === undefined ? {} : { hint }) })),
  }
  return { program: withContentHash(program), outcomes: [] }
}

function identifierText(node: Node): string | undefined {
  return (node as unknown as { text?: string }).text
}

interface LoweredFunction {
  readonly function: TsirFunction
  readonly externals: TsirExternal[]
  readonly diagnostics: readonly Diagnostic[]
}

// --- program assembly -------------------------------------------------------

export function buildProgram(
  project: LoadedProject,
  registry: LibraryRegistry,
  tsconfigPath: string,
  repoRoot: string,
  onlyModule?: string | undefined,
  keepReceiverMutation = false,
  keepEffectComputations = false,
): ExtractResult {
  const sourceFiles = project.sourceFiles.filter(
    (file) =>
      !file.isDeclarationFile &&
      (onlyModule === undefined || relPath(repoRoot, file) === onlyModule),
  )
  const outcomes: DeclarationOutcome[] = []
  const programDiagnostics: Diagnostic[] = []
  const modules: TsirModule[] = []
  // Why the types of the modules that have no declaration were refused, by id.
  const refusals = new Map<string, Diagnostic>()
  const named: NamedTypes = new Map()

  // The ids of every collected module-level declaration. A reference resolves
  // to one of them by symbol identity (`resolveModuleDecl`), so two modules
  // exporting the same name never shadow each other.
  const declIds = new Set<DeclId>()
  const sorted = [...sourceFiles].sort((a, b) => relPath(repoRoot, a).localeCompare(relPath(repoRoot, b)))

  // Monomorphization plan (T-P0-19): one project-wide pre-pass resolves the
  // type-argument tuples of every generic call site; the per-file lowering
  // then emits one concrete instance per tuple instead of refusing.
  const monoTypeContexts = new Map<Node, TypeMapContext>()
  // With onlyModule (census workers), the planner walks the target module
  // only: the unfiltered closure made the planner pay for files this worker
  // never lowers (Qadi.ts worker: >4 min of RPC-bound walking). Cross-file
  // call sites into the target are a per-file-isolation trade-off the census
  // accepts by construction.
  const planSourceFiles =
    onlyModule === undefined ? sorted : sorted.filter((f) => relPath(repoRoot, f) === onlyModule)
  const mono = planMonomorphizationSafe({
    adapter: project.adapter,
    sourceFiles: planSourceFiles,
    cap: DEFAULT_INSTANCE_CAP,
    mapArg: (file, type, at, bindings) => {
      const fileKey = file as unknown as Node
      let types = monoTypeContexts.get(fileKey)
      if (types === undefined) {
        types = typeContext(project, file, repoRoot)
        // Collect the file's own and imported type declarations so named
        // references encode the same decl ids the lowering contexts use.
        collectTypeDecls(types, [file])
        monoTypeContexts.set(fileKey, types)
      }
      const outer = types.typeBindings
      if (bindings !== undefined) types.typeBindings = bindings
      try {
        const mapped = mapType(types, type, at, 0)
        return "code" in mapped ? null : mapped
      } catch (error) {
        // A contained checker panic on an exotic actual type: the candidate
        // is simply not inferable, so the tuple stays unresolvable. Any other
        // error is a defect of the type mapper and is thrown (T-CHK-48, C09.51).
        if (!(error instanceof CheckerPanicError)) throw error
        return null
      } finally {
        types.typeBindings = outer
      }
    },
    relOf: (file) => relPath(repoRoot, file),
  })

  for (const file of sorted) {
    for (const name of moduleLevelNames(file)) {
      // Instance-backed generics no longer own their base declaration id —
      // every reference must go through a monomorphic instance.
      const id = valueDeclId(repoRoot, file.fileName, name)
      if (mono.genericDeclIds.has(id)) continue
      declIds.add(id)
    }
  }

  for (const file of sorted) {
    const rel = relPath(repoRoot, file)
    const moduleDiagnostics: Diagnostic[] = []
    const moduleAssumptions: Assumption[] = []
    const context = makeLowerContext({
      adapter: project.adapter,
      program: project.program,
      sf: file,
      sourceFiles: project.sourceFiles,
      repoRoot,
      declIds,
      diagnostics: moduleDiagnostics,
      assumptions: moduleAssumptions,
      registry,
      types: typeContext(project, file, repoRoot),
      mono,
      keepReceiverMutation,
      keepEffectComputations,
    })
    // Two-phase named types (T-P0-29): every named declaration of the module
    // is registered (ids, then bodies) BEFORE any signature maps, so a
    // recursive or mutually recursive type is met as a declaration reference
    // (`ref`) and never re-expanded until the depth bound.
    collectTypeDecls(context.types, [file])
    const lowered = lowerModuleDeclarations(context, file, rel)
    pushAll(moduleDiagnostics, lowered.diagnostics)
    const types = typeDeclarations(context)
    for (const [id, refusal] of refusedTypes(context.types)) if (idModule(id) === rel) refusals.set(id, refusal)
    for (const [id, type] of namedTypesOf(context, file, rel)) named.set(id, type)
    // T-P0-28: type-collection refusals (unmappable field, refused
    // dependency, index signature, class, enum, alias) are diagnostics of
    // the module, and the type declaration they sit on is a refused
    // outcome — never a `typeOnly` declaration that quietly lost a field.
    surfaceTypeRefusals(context, moduleDiagnostics, lowered.outcomes)
    // After the type refusals, which find a row by its statement's span: one row per declaration id (T-P6-38).
    const merged = oneRowPerDeclaration(lowered.outcomes)
    for (const outcome of merged) outcomes.push(outcome)
    // The TSIR follows the row: a value whose row is refused leaves the module, with the externals only it used.
    const refused = new Set(merged.filter((o) => o.status === "refused").map((o) => o.decl))
    const functions = lowered.functions.filter((fn) => !refused.has(fn.id))
    const constants = lowered.constants.filter((constant) => !refused.has(constant.id))
    const pruned = functions.length !== lowered.functions.length || constants.length !== lowered.constants.length
    const used = new Set<string>()
    if (pruned) collectExternalIds([functions, constants], used)
    modules.push({
      path: rel,
      types,
      functions: [...functions].sort((a, b) => a.name.localeCompare(b.name)),
      constants,
      externals: pruned ? lowered.externals.filter((e) => used.has(e.id)) : lowered.externals,
      assumptions: moduleAssumptions,
    })
    pushAll(programDiagnostics, moduleDiagnostics)
  }

  // No two rows share an id (T-P6-38): checked once, before any pass finds a row by id (the closure below, the late
  // refusals, the census, the reports).
  assertUniqueOutcomeIds(outcomes)
  const closed = closeOverRefusedDependencies(modules, outcomes, programDiagnostics, onlyModule === undefined ? "project" : "one module", refusals, named)
  refuseUnmadeWiring(outcomes, programDiagnostics, onlyModule === undefined)
  // A refused named type re-refuses at every reference site with its own
  // located diagnostic (T-P0-28): one entry per distinct (code, message, span).
  const seen = new Set<string>()
  const distinct = programDiagnostics.filter((d) => {
    const key = `${d.code}|${d.category}|${d.message}|${d.span.file}|${d.span.start}|${d.span.end}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  const program: Omit<TsirProgram, "contentHash"> = {
    schemaVersion: SCHEMA_VERSION,
    project: {
      tsconfig: tsconfigPath,
      compilerOptions: serializableOptions(project.options, repoRoot),
      typescriptVersion: TYPESCRIPT_VERSION,
    },
    dependencies: {},
    modules: [...closed].sort((a, b) => a.path.localeCompare(b.path)),
    diagnostics: distinct,
  }
  return { program: withContentHash(program), outcomes }
}

/** The status a merged row takes from its parts, strongest first (T-P6-38). */
const STATUS_RANK: readonly DeclarationOutcome["status"][] = ["refused", "extracted", "typeOnly", "reexport"]

/** One outcome row per declaration id, in first-occurrence order (T-P6-38). TypeScript merges several statements into
 * one declaration (`var v` twice, interface or enum merging, a function or class with a namespace or an interface of its
 * name), and two module-level statements on one line share the id `v:<rel>#top-level@<line>`. Their rows become one:
 * - its status is the strongest of its parts' (`refused` when any part is refused, then `extracted`, `typeOnly`,
 *   `reexport`), and its codes are the union of the parts' codes, in order, each once;
 * - its span runs from the first part's start (its line and column) to the end of the last part, so every diagnostic of
 *   a part lies inside the row (the census attributes a diagnostic to the refused row whose span holds it), and the
 *   module-state pass (`module-init.ts`, which finds a statement's rows by its start) still finds it at the first part.
 * The caller removes the function or constant of a refused row from the program. A merged TYPE stays a type of the
 * program when the type collection mapped it (a class merged with an interface: the interface's record), as the instance
 * type of any refused class does: the row is about the declaration, the type about the values that have it. */
function oneRowPerDeclaration(rows: readonly DeclarationOutcome[]): DeclarationOutcome[] {
  const groups = new Map<string, DeclarationOutcome[]>()
  for (const row of rows) {
    const group = groups.get(row.decl)
    if (group === undefined) groups.set(row.decl, [row])
    else group.push(row)
  }
  return [...groups.values()].map((parts) => {
    if (parts.length === 1) return parts[0]!
    const status = STATUS_RANK.find((s) => parts.some((p) => p.status === s)) ?? parts[0]!.status
    const codes = [...new Set(parts.flatMap((p) => p.codes))]
    const spans = parts.flatMap((p) => (p.span === undefined ? [] : [p.span]))
    const first = spans[0]
    const span = first === undefined ? undefined : { ...first, end: maxOf(spans.map((s) => s.end)) }
    const wiring = parts.find((p) => p.wiring !== undefined)?.wiring
    return { decl: parts[0]!.decl, status, codes, ...(span === undefined ? {} : { span }), ...(wiring === undefined ? {} : { wiring }) }
  })
}

/** Two outcome rows of one program never share an id (T-P6-38): a pass that finds a row by id (`findIndex`), the census
 * and the reports would act on, count or hide the wrong one. The lowering guarantees it (`oneRowPerDeclaration`); a
 * duplicate is an internal error. */
export function assertUniqueOutcomeIds(outcomes: readonly DeclarationOutcome[]): void {
  const seen = new Set<string>()
  for (const outcome of outcomes) {
    if (seen.has(outcome.decl)) throw new Error(`ts-lean/front: internal error: the outcome id ${outcome.decl} names two rows (T-P6-38)`)
    seen.add(outcome.decl)
  }
}

/** Every `v:` declaration a lowered body mentions (calls and value
 * references), in first-occurrence order. */
function mentionedDeclarations(value: unknown, out: Set<string>): void {
  forEachNode(value, (node) => {
    if (node["k"] === "call" && typeof node["callee"] === "string" && node["callee"].startsWith("v:")) out.add(node["callee"])
    if (node["k"] === "var" && typeof node["ref"] === "string" && node["ref"].startsWith("v:")) out.add(node["ref"])
  })
}

function collectExternalIds(value: unknown, out: Set<string>): void {
  forEachNode(value, (node) => {
    if (node["k"] === "extCall" && typeof node["ext"] === "string") out.add(node["ext"])
  })
}

/** What a message says of a declaration that is not in the program and that nothing refused. No program is known to reach it. */
export const UNEXPLAINED = "is not extracted and nothing refused it, which is a defect of ts-lean"

const lostDiagnostic = (message: string, span: SourceSpan): Diagnostic =>
  ({ code: "TSL-E217", category: "error", message: `${CODES["TSL-E217"].title}: ${message}`, span, hint: CODES["TSL-E217"].hint }) as Diagnostic

/** The named types of the source by id, each with what the collection made of it. */
type NamedTypes = Map<string, { readonly name: string; readonly stands: TsirType | Diagnostic | undefined }>

const isRefusal = (type: TsirType | Diagnostic): type is Diagnostic => "code" in type

/** The named types that `file` declares. A generic one is none: each use maps its own instantiation (T-P6-13). So does each use of an
 * alias that has no reading of its own (`type Counts = { [k: string]: number }`, `mapAliasTargetNode`). Nor is a class
 * without a record (an error class, a port, a refused one): the lowering judges it by its members. */
function namedTypesOf(ctx: LowerContext, file: Node, rel: string): NamedTypes {
  const found: NamedTypes = new Map()
  for (const statement of topLevelStatements(file)) {
    const isClass = statement.kind === SyntaxKind.ClassDeclaration
    if (!isClass && ![SyntaxKind.InterfaceDeclaration, SyntaxKind.TypeAliasDeclaration, SyntaxKind.EnumDeclaration].includes(statement.kind)) continue
    const name = declarationName(statement)
    if (name === undefined || ((statement as unknown as { readonly typeParameters?: readonly Node[] }).typeParameters?.length ?? 0) > 0) continue
    const stands = collectedType(ctx.types, name)
    if (statement.kind === SyntaxKind.TypeAliasDeclaration && stands === undefined && !refusedTypes(ctx.types).has(`t:${rel}#${name}`)) continue
    if (!isClass || (stands !== undefined && !isRefusal(stands))) found.set(`t:${rel}#${name}`, { name, stands })
  }
  return found
}

/** The last word of an extraction: a function or constant that has an accepted row is in the program (T-P6-488). One that is not was
 * lost by a pass that refused nothing: its row becomes a refusal that says so, and the project is not lost with it. The types were
 * judged by the closure of the lowering, and none leaves after it. */
export function refuseVanished(program: TsirProgram, outcomes: DeclarationOutcome[]): void {
  const present = new Set<string>(program.modules.flatMap((module) => [...module.functions, ...module.constants].map((item) => item.id)))
  for (const [index, row] of outcomes.entries()) {
    if (row.status !== "extracted" || !row.decl.startsWith("v:") || present.has(row.decl)) continue
    if (row.span !== undefined) (program.diagnostics as Diagnostic[]).push(lostDiagnostic(`${idName(row.decl)} ${UNEXPLAINED}`, row.span))
    outcomes[index] = { ...row, status: "refused", codes: ["TSL-E217"] }
  }
}

/** The row of the generic function whose instance `id` names (`v:a.ts#g__str` of `v:a.ts#g`), for an instance without a row: a
 * generic overload set is refused as one, and no instance of it is lowered (T-P6-669). */
function rowOfGeneric(rows: ReadonlyMap<string, number>, id: string): number | undefined {
  const module = idModule(id)
  if (module === undefined || !id.startsWith("v:")) return undefined
  const name = idName(id)
  for (let end = name.indexOf("__", 1); end !== -1; end = name.indexOf("__", end + 1)) {
    const row = rows.get(`v:${module}#${name.slice(0, end)}`)
    if (row !== undefined) return row
  }
  return undefined
}

/** A function or constant that mentions a declaration which is not in the
 * program (refused, or never lowered) cannot be emitted: the reference would
 * dangle, and a proof about it would be about a different program. It is
 * refused with TSL-E217, to a fixpoint over the call graph (across modules).
 * Before T-P0-29 this never fired: a caller of a refused function was refused
 * for its own signature. With named types collected first, the caller's
 * signature maps and the dependency is the only thing left to check.
 * A type that no module declares is such a dependency too, whether or not it has a row (T-P6-488): each module maps an imported
 * class by itself, so a contained checker panic that refused the class in its own module left the importers' references to it
 * dangling (T-P6-102), and an instantiation of a generic that is refused after another type was mapped inside it left that type's.
 * A type declaration that names one leaves the program with it. A type of the source without a declaration (`named`: `type L =
 * Box<number>`) is accepted for what it stands for, and refused with it. `refusals` is why the mapper refused the types without a row. */
export function closeOverRefusedDependencies(
  modules: readonly TsirModule[],
  outcomes: DeclarationOutcome[],
  diagnostics: Diagnostic[],
  lowered: Lowered,
  refusals: ReadonlyMap<string, Diagnostic> = new Map(),
  named: NamedTypes = new Map(),
): readonly TsirModule[] {
  const rows = new Map(outcomes.map(({ decl }, i) => [decl as string, i] as const))
  const declared = new Set<string>(modules.flatMap((module) => module.types.map((type) => type.id)))
  const missing = missingTypes(modules, lowered)
  const isLost = (id: string): boolean => taken.has(id) || missing(id) || (rows.has(id) && !declared.has(id))
  // Each declaration that left the program with one it names, and that one.
  const taken = new Map<string, string>()
  // What a declaration names does not change while others leave: read once. A function or a constant names what the externals it
  // calls name.
  const names = new Map<string, { readonly values: ReadonlySet<string>; readonly types: ReadonlySet<string> }>()
  for (const module of modules) {
    const byExternal = new Map<string, ReadonlySet<string>>(module.externals.map((external) => [external.id, namedTypes(external)]))
    for (const type of module.types) names.set(type.id, { values: new Set(), types: namedTypes(type) })
    for (const item of [...module.functions, ...module.constants]) {
      const values = new Set<string>()
      mentionedDeclarations("params" in item ? [item.params, item.body] : item, values)
      const externals = new Set<string>()
      collectExternalIds(item, externals)
      names.set(item.id, { values, types: new Set([...namedTypes(item), ...[...externals].flatMap((id) => [...(byExternal.get(id) ?? [])])]) })
    }
  }
  const reason = (id: string): string => {
    const row = outcomes[rows.get(id) ?? rowOfGeneric(rows, id) ?? -1]
    const codes = row?.status === "refused" ? row.codes : []
    const refusal = refusals.get(id)
    if (row?.status === "typeOnly" && id.startsWith("v:")) return "is a Schema or service declaration, which has no value in the program"
    if (codes.length > 0) return `is refused (${codes.join(", ")})`
    return refusal === undefined ? UNEXPLAINED : `is refused (${refusal.code})`
  }
  /** The type that a type which left is gone for in the end. What is found is kept, so a long chain is gone through once. In a
   * ring (a type that names an alias which stands for that type; no program is known to give one) it is the first one met again. */
  const causes = new Map<string, string>()
  const causeOf = (id: string): string => {
    const met = new Set<string>()
    let cause = id
    while (cause.startsWith("t:") && taken.has(cause)) {
      if (met.has(cause)) return cause
      met.add(cause)
      cause = causes.get(cause) ?? taken.get(cause)!
    }
    for (const one of met) causes.set(one, cause)
    return cause
  }
  /** Why `id` is not in the program: of a type that went with another one, which type is the cause. */
  const why = (id: string): string => {
    const cause = causeOf(id)
    return cause === id ? `it ${reason(id)}` : `it names ${cause}, which ${reason(cause)}`
  }

  // What is judged, in the order of the program: what the modules declare, then the rows of the named types that stand for others.
  const judged: ({ readonly item: { readonly id: string; readonly name: string; readonly span?: SourceSpan | undefined } } | { readonly row: number })[] = []
  const users = new Map<string, number[]>()
  const usedBy = (ids: Iterable<string>, user: number): void => {
    for (const id of ids) {
      const known = users.get(id)
      if (known === undefined) users.set(id, [user])
      else known.push(user)
    }
  }
  const present = new Set<string>()
  for (const module of modules) {
    for (const item of [...module.types, ...module.functions, ...module.constants]) {
      const { values, types } = names.get(item.id)!
      usedBy(values, judged.length)
      usedBy(types, judged.length)
      judged.push({ item })
    }
    for (const { id } of [...module.functions, ...module.constants]) present.add(id)
  }
  for (const [row, { decl }] of outcomes.entries()) {
    const type = named.get(decl)
    if (type === undefined || declared.has(decl)) continue
    if (type.stands !== undefined && !isRefusal(type.stands)) usedBy(namedTypes(type.stands), judged.length)
    judged.push({ row })
  }

  // A round takes all that names what the rounds before it took; after the first one only the users of what the last one took can.
  for (let round: Iterable<number> = judged.keys(); ; ) {
    const dangling = new Map<string, { readonly callee: string; readonly span: SourceSpan | undefined; readonly name: string }>()
    for (const at of round) {
      const one = judged[at]!
      if ("item" in one) {
        const { item } = one
        if (taken.has(item.id)) continue
        const { values, types } = names.get(item.id)!
        const callee = [...values].find((id) => id !== item.id && !present.has(id)) ?? [...types].find(isLost)
        if (callee === undefined) continue
        // A synthesized type has no row, and the row of a merged one may be refused already: it goes without a diagnostic.
        const silent = item.id.startsWith("t:") && (outcomes[rows.get(item.id) ?? -1]?.status ?? "refused") === "refused"
        dangling.set(item.id, { callee, span: silent ? undefined : item.span, name: item.name })
        continue
      }
      const row = outcomes[one.row]!
      if (row.status === "refused") continue
      const type = named.get(row.decl)!
      const callee = type.stands === undefined || isRefusal(type.stands) ? row.decl : [...namedTypes(type.stands)].find(isLost)
      if (callee === row.decl) {
        // The collection refused it, and no message is at its statement (a member of the union is at the class that refuses it).
        const refusal = refusals.get(row.decl)
        if (row.span !== undefined) diagnostics.push(refusal === undefined ? lostDiagnostic(`${type.name} ${UNEXPLAINED}`, row.span) : { ...refusal, span: row.span })
        outcomes[one.row] = { ...row, status: "refused", codes: [(refusal?.code ?? "TSL-E217") as DiagnosticCode] }
      } else if (callee !== undefined) dangling.set(row.decl, { callee, span: row.span, name: type.name })
    }
    if (dangling.size === 0) break
    for (const [id, info] of [...dangling].sort(([a], [b]) => a.localeCompare(b))) {
      if (info.span !== undefined) diagnostics.push(lostDiagnostic(`${info.name} uses ${info.callee}, and ${why(info.callee)}`, info.span))
      const index = rows.get(id)
      const outcome = outcomes[index ?? -1]
      if (index !== undefined && outcome !== undefined && outcome.status !== "refused") outcomes[index] = { ...outcome, status: "refused", codes: ["TSL-E217"] }
    }
    for (const [id, { callee }] of dangling) {
      taken.set(id, callee)
      present.delete(id)
    }
    // In the order of the program: it decides between two ids that `localeCompare` holds equal.
    round = [...new Set([...dangling.keys()].flatMap((id) => users.get(id) ?? []))].sort((a, b) => a - b)
  }
  if (taken.size === 0) return modules
  return modules.map((module) => {
    if (![...module.functions, ...module.constants, ...module.types].some((item) => taken.has(item.id))) return module
    const types = module.types.filter((type) => !taken.has(type.id))
    const functions = module.functions.filter((fn) => !taken.has(fn.id))
    const constants = module.constants.filter((constant) => !taken.has(constant.id))
    // An external only a refused declaration used is no longer needed.
    const used = new Set<string>()
    collectExternalIds([functions, constants], used)
    return { ...module, types, functions, constants, externals: module.externals.filter((e) => used.has(e.id)) }
  })
}

/** What the project does to built-in objects and to those of Node. */
export type StatePlaces = Pick<ModuleInitInputs, "foreign" | "loading" | "unseen">
/** What {@link refuseUnmodelledModuleState} refuses. */
export const refusedForState = (program: TsirProgram, project: LoadedProject, outcomes: readonly DeclarationOutcome[], repoRoot: string, places: StatePlaces): readonly LateRefusal[] =>
  moduleInitRefusals({ ...moduleInitInputs(program, project, outcomes, repoRoot), ...places }, presentDeclarations(program)).refusals

/** Refuse every declaration that holds module state code the model does not
 * run can write, and every reader of one (T-P2-56, `module-init.ts`), from
 * the outcomes as they stand: the unmodelled code is fixed by them. Returns
 * the number of refusals, and the keyed reads that claims of the program rest on. `believed` gets the declarations that rest on a type (T-P6-560), and
 * `given` those that rest on the exports of a CommonJS file whose object is given away (T-P6-609).
 * `places`: what the project does to built-in objects and to those of Node (`changed-built-in.ts`). */
export function refuseUnmodelledModuleState(program: TsirProgram, project: LoadedProject, outcomes: DeclarationOutcome[], repoRoot: string, believed: Map<string, BelievedPlaces>, given: Map<string, GivenExports>, places: StatePlaces = {}): { readonly refused: number; readonly builds: readonly Node[]; readonly reads: KeyedReads | undefined } {
  const { refusals, reads, builds, believed: held, given: open } = moduleInitJudgement({ ...moduleInitInputs(program, project, outcomes, repoRoot), ...places }, presentDeclarations(program))
  for (const [decl, members] of held) believed.set(decl, members)
  for (const [decl, places] of open) given.set(decl, places)
  // The rule judges statements, and an overload set is several statements of one declaration (T-P6-85): a call signature is
  // refused with its implementation, for the same state or for naming the function itself. A declaration refused at its own
  // statement is reported there only (a refusal lies in its declaration's file, so the offset tells); one refused only
  // elsewhere (a method, at its class) keeps every refusal.
  const own = new Map(program.modules.flatMap((module) => module.functions).map((fn) => [fn.id as string, fn.span.start]))
  const atOwn = ({ decl, span }: LateRefusal): boolean => span !== undefined && own.get(decl) === span.start
  const reported = new Set(refusals.filter(atOwn).map((refusal) => refusal.decl))
  refuseAfterLowering(program, outcomes, refusals.filter((refusal) => atOwn(refusal) || !reported.has(refusal.decl)))
  return { refused: refusals.length, reads, builds }
}

function moduleInitInputs(program: TsirProgram, project: LoadedProject, outcomes: readonly DeclarationOutcome[], repoRoot: string): ModuleInitInputs {
  const lowered = new Set(program.modules.map((m) => m.path))
  // A refused type row says nothing about code (T-P6-130). A class lowered member by member that lost only its record is judged
  // by its members' rows: with its own row too, the body of each extracted member would be code the model does not run. A
  // statement left without a row (a class refused whole, an enum) is such code.
  const ofCode = outcomes.filter((outcome) => outcome.status !== "refused" || !outcome.decl.startsWith("t:"))
  return { adapter: project.adapter, program: project.program, sourceFiles: project.sourceFiles, repoRoot, lowered, outcomes: ofCode, loadsBack: loadsBackOf(project), required: requiredOf(project, repoRoot), wiring: { decls: wiringOf(outcomes), keeps: (call) => keepsItsArguments(project.adapter, call) }, absent: namesThatCanBeAbsent(program) }
}

const wiringOf = (outcomes: readonly DeclarationOutcome[]): ReadonlySet<string> => new Set(outcomes.filter(({ decl, status }) => status === "typeOnly" && decl.startsWith("v:")).map(({ decl }) => decl))

/** The names a record type of the program can leave out. An instance used at such a type is read under a name that its class does not
 * declare: `const p: { n?: number } = new C()` finds a `C.prototype.n` (T-P6-468).
 * A cast or a predicate can also claim a name that is not optional (`new C() as C & { readonly n: number }`). No such claim is translated
 * (`TSL-E500`, `TSL-E507`, `TSL-E512`); a translator that admits one needs its names here. */
const namesThatCanBeAbsent = (program: TsirProgram): ReadonlySet<string> =>
  new Set(program.modules.flatMap((m) => m.types).flatMap((t) => (t.k === "record" ? t.fields.filter((f) => fieldValueType(f).k === "option").map((f) => f.name) : [])))

/** The code of the project that `program` does not hold and that can write an object it is handed (T-P6-441), once the outcomes are final. */
export const writersNotVerified = (program: TsirProgram, project: LoadedProject, outcomes: readonly DeclarationOutcome[], repoRoot: string): UnverifiedWriters =>
  unverifiedWriters(moduleInitInputs(program, project, outcomes, repoRoot))

/** The place of the project that can get at a function without its name (T-P6-640), once the outcomes are final. */
export const loaderOfProject = (program: TsirProgram, project: LoadedProject, outcomes: readonly DeclarationOutcome[], repoRoot: string): Node | undefined =>
  loaderAt(moduleInitInputs(program, project, outcomes, repoRoot))

/** Refuse declarations AFTER lowering (T-P3-08): each is removed from its
 * module with the externals only it used, its outcome becomes `refused` with
 * every code found for it, a located error diagnostic is added (the
 * declaration's span, never a placeholder), and every user of a removed
 * declaration is refused in turn (`TSL-E217`, the same closure as the
 * lowering's). Mutates `program` and `outcomes` in place, like the rest of the
 * annotation step; the content hash is recomputed by the caller. */
export function refuseAfterLowering(program: TsirProgram, outcomes: DeclarationOutcome[], refusals: readonly LateRefusal[]): void {
  if (refusals.length === 0) return
  const diagnostics = program.diagnostics as unknown as Diagnostic[]
  const spans = new Map<string, SourceSpan>()
  for (const module of program.modules) {
    for (const fn of module.functions) spans.set(fn.id, fn.span)
    for (const constant of module.constants) spans.set(constant.id, constant.span)
  }
  const codesByDecl = new Map<string, DiagnosticCode[]>()
  for (const refusal of refusals) {
    const span = spans.get(refusal.decl) ?? refusal.span
    if (span !== undefined) {
      diagnostics.push({
        code: refusal.code,
        category: "error",
        message: `${CODES[refusal.code].title}: ${refusal.message}`,
        span,
        hint: CODES[refusal.code].hint,
      } as Diagnostic)
    }
    const codes = codesByDecl.get(refusal.decl) ?? []
    if (!codes.includes(refusal.code)) codes.push(refusal.code)
    codesByDecl.set(refusal.decl, codes)
  }
  for (const [decl, codes] of codesByDecl) {
    const index = outcomes.findIndex((o) => o.decl === decl)
    const outcome = outcomes[index]
    if (outcome === undefined) continue
    const merged = outcome.status === "refused" ? [...new Set([...outcome.codes, ...codes])] : codes
    outcomes[index] = { ...outcome, status: "refused", codes: merged }
  }
  const pruned = program.modules.map((module) => {
    const functions = module.functions.filter((fn) => !codesByDecl.has(fn.id))
    const constants = module.constants.filter((constant) => !codesByDecl.has(constant.id))
    if (functions.length === module.functions.length && constants.length === module.constants.length) return module
    const used = new Set<string>()
    collectExternalIds([functions, constants], used)
    return { ...module, functions, constants, externals: module.externals.filter((e) => used.has(e.id)) }
  })
  // No type leaves after the lowering, whose closure judged them all; the check at the end of the extraction judges them again.
  const closed = closeOverRefusedDependencies(pruned, outcomes, diagnostics, "one module")
  ;(program as { modules: readonly TsirModule[] }).modules = closed
  refuseUnmadeWiring(outcomes, diagnostics, false)
}

/** A schema constant that reads a constant which is refused goes with it, as any user does: nothing says then that it is made (T-P6-802). That is its reason before
 * any of its own. It is judged after the lowering and after each later refusal. `isWhole`: each constant of the program has its row. */
function refuseUnmadeWiring(outcomes: DeclarationOutcome[], diagnostics: Diagnostic[], isWhole: boolean): void {
  const rows = new Map(outcomes.map((row, i) => [row.decl, i] as const))
  // What a constant that left is gone for in the end.
  const roots = new Map<string, string>()
  const settled = new Set<number>()
  const settle = (index: number): DeclarationOutcome => {
    const { wiring, ...row } = outcomes[index]!
    if (wiring === undefined || row.status === "refused" || settled.has(index)) return outcomes[index]!
    settled.add(index)
    const refuse = (code: DiagnosticCode, message: string): void => {
      if (row.span !== undefined) diagnostics.push({ code, category: "error", message: `${CODES[code].title}: ${idName(row.decl)} ${message}`, span: row.span, hint: CODES[code].hint } as Diagnostic)
      outcomes[index] = { ...row, status: "refused", codes: [code] }
    }
    const lost = wiring.waitsFor.find((id) => (rows.has(id) ? settle(rows.get(id)!).status === "refused" : isWhole))
    if (lost !== undefined) {
      const root = roots.get(lost) ?? lost
      roots.set(row.decl, root)
      const codes = outcomes[rows.get(root) ?? -1]?.codes
      refuse("TSL-E217", `uses ${root}, and it ${codes === undefined ? UNEXPLAINED : `is refused (${codes.join(", ")})`}`)
    } else if (wiring.doubt !== undefined) refuse("TSL-E401", `holds a schema, and it is not known that Effect makes it while the module loads: ${wiring.doubt} (EL-COMP-011 §6)`)
    return outcomes[index]!
  }
  for (const index of outcomes.keys()) settle(index)
}

function typeContext(
  project: LoadedProject,
  file: SourceFile,
  repoRoot: string,
): TypeMapContext {
  return createTypeMapContext({ adapter: project.adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot })
}

function sameSpan(a: SourceSpan, b: SourceSpan): boolean {
  return a.file === b.file && a.start === b.start && a.end === b.end
}

/** Merge the diagnostics `collectTypeDecls` recorded into the module's and
 * turn every `typeOnly` outcome whose statement carries one into a refusal
 * with that code. Idempotent against diagnostics lowering already emitted. */
function surfaceTypeRefusals(
  ctx: LowerContext,
  moduleDiagnostics: Diagnostic[],
  outcomes: DeclarationOutcome[],
): void {
  for (const diagnostic of declarationDiagnostics(ctx.types)) {
    const known = moduleDiagnostics.some(
      (d) => d.code === diagnostic.code && d.message === diagnostic.message && sameSpan(d.span, diagnostic.span),
    )
    if (!known) moduleDiagnostics.push(diagnostic)
    const index = outcomes.findIndex(
      (o) => o.status === "typeOnly" && o.decl.startsWith("t:") && o.span !== undefined && sameSpan(o.span, diagnostic.span),
    )
    const outcome = outcomes[index]
    if (outcome !== undefined) {
      outcomes[index] = { ...outcome, status: "refused", codes: [diagnostic.code as DiagnosticCode] }
    }
  }
}

/** The module's type declarations: the collected named ones plus every
 * anonymous record and union lowering synthesized on the way (one shared
 * table, `declarations(ctx.types)`). */
/** The module's type declarations, each with its span (T-P0-27, EL-COMP-005 §2): the mapper keeps a declaration's site
 * beside it, never in it, and the TSIR declaration carries it. */
function typeDeclarations(ctx: LowerContext): readonly TsirTypeDecl[] {
  return [...declarations(ctx.types).values()].filter((decl) => !isOfAnotherModule(ctx.types, decl.id)).map((decl) => {
    const span = declarationSpan(ctx.types, decl.id)
    return span === undefined ? decl : { ...decl, span }
  })
}

// --- module-level declaration walk ------------------------------------------

function topLevelStatements(file: Node): readonly Node[] {
  const statements: Node[] = []
  file.forEachChild((child) => {
    if (child == null || child.kind === 1 /* EndOfFileToken — runtime value; the unstable declaration omits it */) return
    statements.push(child)
  })
  return statements
}

/** Names a top-level statement binds at module scope (for `declIds`). */
function moduleLevelNames(file: Node): string[] {
  const names: string[] = []
  for (const statement of topLevelStatements(file)) {
    const kind = statement.kind
    if (kind === SyntaxKind.FunctionDeclaration) {
      names.push(functionName(statement))
      continue
    }
    if (kind === SyntaxKind.VariableStatement) {
      for (const declaration of (statement as VariableStatement).declarationList.declarations) {
        const name = (declaration.name as unknown as { text?: string }).text
        if (name !== undefined) names.push(name)
      }
    }
  }
  return names
}

interface LoweredModule {
  readonly functions: TsirFunction[]
  readonly constants: TsirConst[]
  readonly externals: TsirExternal[]
  readonly diagnostics: Diagnostic[]
  readonly outcomes: DeclarationOutcome[]
}

function lowerModuleDeclarations(ctx: LowerContext, file: Node, rel: string): LoweredModule {
  const functions: TsirFunction[] = []
  const constants: TsirConst[] = []
  const externals: TsirExternal[] = []
  const diagnostics: Diagnostic[] = []
  const outcomes: DeclarationOutcome[] = []

  const statements = topLevelStatements(file)
  for (let index = 0; index < statements.length; index++) {
    const statement = statements[index]!
    const before = ctx.diagnostics.length
    const name = declarationName(statement) ?? `<${statementKindLabel(statement)}>`
    beginDeclaration(ctx)
    // An overloaded function declaration (its call signatures, then the implementation) is ONE declaration: one id, one
    // outcome (T-CHK-46, C09.49). Its statements are consumed together here, never lowered one signature at a time.
    const overloads = overloadSet(statements, index)
    index += overloads.length - 1
    // The statement that runs: the implementation of an overload set (T-P6-85), the statement itself otherwise.
    const running = overloads[overloads.length - 1]!
    const outcome = containFailure(ctx, running, rel, functions, constants, externals, () =>
      overloads.length > 1 ? lowerOverloadSet(ctx, overloads, rel, functions, constants, externals) : lowerTopLevel(ctx, statement, rel, functions, constants, externals),
    )
    // No binding outlives the declaration that made it (T-P0-54).
    if (ctx.locals.size !== 0) bug(`${ctx.locals.size} local binding(s) outlived the top-level declaration ${name} of ${rel}`)
    pushAll(diagnostics, ctx.diagnostics.slice(before))
    for (const entry of outcome) outcomes.push({ ...entry, span: entry.span ?? span(ctx, running) })
    void name
  }
  return { functions, constants, externals: oneEntryPerExternal(externals), diagnostics, outcomes }
}

/** Whether a function-like declaration (a `function` statement or a method) has a body: one without is an overload signature
 * (or an ambient declaration). */
function hasBody(node: Node): boolean {
  return (node as unknown as { readonly body?: Node }).body !== undefined
}

/** The overload set that starts at `nodes[start]`: a body-less function-like declaration followed by more of the same name
 * and kind (TypeScript requires them adjacent), up to and including the first one with a body, the implementation. Ambient
 * and non-ambient declarations never mix in one set. A declaration that starts no set yields itself alone. `nameOf` reads a
 * member's or a statement's name. */
function overloadRun(nodes: readonly Node[], start: number, nameOf: (node: Node) => string | undefined, ambient: (node: Node) => boolean): readonly Node[] {
  const first = nodes[start]!
  if (hasBody(first)) return [first]
  const name = nameOf(first)
  const run = [first]
  for (let next = start + 1; next < nodes.length; next++) {
    const node = nodes[next]!
    if (node.kind !== first.kind || nameOf(node) !== name || ambient(node) !== ambient(first)) break
    run.push(node)
    if (hasBody(node)) break
  }
  return run
}

/** The top-level overload set of `function` declarations that starts at `statements[start]` (T-CHK-46). */
function overloadSet(statements: readonly Node[], start: number): readonly Node[] {
  const first = statements[start]!
  if (first.kind !== SyntaxKind.FunctionDeclaration) return [first]
  return overloadRun(statements, start, (statement) => overloadName(statements, statement), isAmbientStatement)
}

/** The name of the set that a `function` declaration belongs to. A signature may leave it out where the implementation has one
 * (`export default function(a: string): string;` before `export default function g(…) {…}`, T-P6-669): it then belongs to the
 * declaration that follows it, if that is the default export as well. Another function there is a declaration of its own: TypeScript
 * reports it, and a comment can silence that. */
function overloadName(statements: readonly Node[], statement: Node): string | undefined {
  const name = declarationName(statement)
  if (name !== undefined || hasBody(statement)) return name
  const next = statements[statements.indexOf(statement) + 1]
  return next?.kind === SyntaxKind.FunctionDeclaration && isDefaultExport(next) ? overloadName(statements, next) : undefined
}

/** The located refusal of an overload set, at its first signature, naming it: the count of call signatures, whether an
 * implementation follows, the lines it spans, and why it is not lowered. TSIR has one signature per function (T-CHK-30
 * refuses overloaded function TYPES with the same code). */
function overloadRefusal(ctx: LowerContext, label: string, run: readonly Node[], reason: string): Diagnostic {
  const signatures = run.filter((node) => !hasBody(node)).length
  const implemented = hasBody(run[run.length - 1]!)
  const lines = `${span(ctx, run[0]!).line}-${span(ctx, run[run.length - 1]!).line}`
  return refuseStmt(ctx, "TSL-E230", run[0]!, `${label} is overloaded: ${signatures} call signature${signatures === 1 ? "" : "s"} and ${implemented ? "an implementation" : "no implementation"} (lines ${lines}); ${reason}`)
}

/** Why an overload set with no lowering of its own is refused (a method's, and one without an implementation). */
const OVERLOADS_OUTSIDE_V0 = "an overload set is outside v0 (one signature per function)"

/** The one outcome of a top-level overload set (T-CHK-46, C09.49; T-P6-85). An ambient set (`declare function`) keeps its
 * `TSL-E243` (one refusal, at the first signature).
 *
 * JavaScript runs the implementation, whichever overload the checker picks, so the function is the implementation: its
 * parameters, its result, its body and its span. A call is typed by the overload it resolves to, and TypeScript checks an
 * overload against the implementation only loosely (the results need to be assignable in EITHER direction, `any` passes for
 * every parameter), so what the overload says of the arguments and of the result is a claim. `overloadGap` admits the set only
 * when each claim is a fact read off the implementation signature; every call is then a call that signature accepts itself,
 * with the result type it states, and no call site needs a rule of its own. Any other set is refused whole, `TSL-E230` at its
 * first signature. */
function lowerOverloadSet(ctx: LowerContext, run: readonly Node[], rel: string, functions: TsirFunction[], constants: TsirConst[], externals: TsirExternal[]): DeclarationOutcome[] {
  const first = run[0]!
  const refusedAt = (outcomes: readonly DeclarationOutcome[]) => outcomes.map((outcome) => ({ ...outcome, span: span(ctx, first) }))
  if (isAmbientStatement(first)) return refusedAt(lowerAmbient(ctx, first, rel))
  const gap = overloadGap(ctx, run)
  if (gap === undefined) return lowerTopLevel(ctx, run[run.length - 1]!, rel, functions, constants, externals)
  const name = functionName(run[run.length - 1]!)
  const diagnostic = overloadRefusal(ctx, `function ${name}`, run, gap)
  return refusedAt([{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }])
}

/** The first claim of an overload set that its implementation signature does not state (T-P6-85), in words; `undefined`
 * when there is none. Judged on the checker's types, not on mapped ones (`1 | 2` and `number` are both `num`):
 *
 * - result: every overload has the implementation's own result type. A narrower one is what the set wants a caller to
 *   believe and the body is not checked against it (`pick(a: string): string` over a body that returns `string | number`);
 *   a wider one is true, but the call's type would not be the type of the value the function returns;
 * - arguments: every value an overload admits at a position is admitted there by the implementation (`foreignArguments`), and
 *   a position the overload does not have takes `undefined`. An overload with more parameters than the implementation is
 *   refused: the call would pass an argument the function does not take;
 * - the function as a value: with two or more overloads its type is an overload set, refused where it is mapped (T-CHK-30);
 *   with ONE the checker types it by that overload, a plain function type, so that overload must have the implementation's
 *   parameter types exactly.
 *
 * Types are compared by the checker's identity, function types by what they state (`typeKey`). An object type literal is a new
 * type wherever it is written: a set that writes `{ readonly a: number }` in each signature is refused, and the reason says to
 * name the type once (`WRITTEN_TWICE`).
 *
 * The implementation's types are those of its own signature (`ownSignature`, T-P6-93), as for any other function: a parameter
 * with a default value takes `undefined` as well (an overload may omit it), one that destructures has the type of the value it
 * takes apart, and the result of an implementation without an annotation is the one the checker infers from the body.
 *
 * Not lowered, whatever the types: a generic set (an instance is chosen by the overload's type arguments), a rest parameter
 * (the call packs its arguments by the overload), and a type predicate or an assertion (a claim the result type does not
 * show). */
function overloadGap(ctx: LowerContext, run: readonly Node[]): string | undefined {
  interface Declared {
    readonly name: Node
    readonly parameters: readonly { readonly name: Node; readonly dotDotDotToken?: unknown }[]
    readonly type?: Node
  }
  const implementation = run[run.length - 1]!
  if (!hasBody(implementation)) return OVERLOADS_OUTSIDE_V0
  if (run.some(hasTypeParameters)) return "an overload set with type parameters is outside v0"
  if (run.some((node) => (node as unknown as Declared).type?.kind === SyntaxKind.TypePredicate)) return "a type predicate or an assertion in an overload set is outside v0"
  const view = implementation as unknown as Declared
  // `this` is no argument, and the checker's signatures omit it (`lowerFunctionLikeBound`).
  const parameters = view.parameters.filter((parameter) => identifierText(parameter.name) !== "this")
  for (const parameter of parameters) {
    const text = parameter.name.getText()
    if (parameter.dotDotDotToken !== undefined) return `the rest parameter \`${text}\` of its implementation is outside v0`
  }
  const typeOf = (node: Node): TypeRef => certain(() => ctx.adapter.typeAt(node)) ?? bug(`no checker type at SyntaxKind ${node.kind}`)
  const text = (type: TypeRef): string => certain(() => ctx.adapter.typeText(type, implementation))
  const partsOf = (type: TypeRef): readonly TypeRef[] => certain(() => ctx.adapter.unionParts(type))
  /** Whether each of `parts` reads as a constituent of `type` does. */
  const readsAs = (parts: readonly TypeRef[], type: TypeRef): boolean => {
    const texts = new Set(partsOf(type).map(text))
    return parts.every((part) => texts.has(text(part)))
  }
  const readsTheSame = (a: TypeRef, b: TypeRef): boolean => readsAs(partsOf(a), b) && readsAs(partsOf(b), a)
  const signatures = certain(() => ctx.adapter.callSignatures(typeOf(implementation)))
  if (signatures.length !== run.length - 1) return `the checker sees ${signatures.length} call signatures: another declaration of the name adds one`
  const own = ownSignature(ctx, implementation) ?? bug("the implementation of an overload set has no signature")
  const result = certain(() => ctx.adapter.signatureShape(own).returnType) ?? bug("the implementation of an overload set has no result type")
  const declared = parameters.map((_, position) => certain(() => ctx.adapter.parameterType(own, position)) ?? bug(`the implementation of an overload set has no type at parameter ${position + 1}`))
  for (const [index, signature] of signatures.entries()) {
    const label = `call signature ${index + 1}`
    const shape = ctx.adapter.signatureShape(signature)
    if (certain(() => shape.rest)) return `the rest parameter of ${label} is outside v0`
    const returned = certain(() => shape.returnType) ?? bug(`${label} has no result type`)
    if (typeKey(ctx, returned) !== typeKey(ctx, result)) return `${label} returns \`${text(returned)}\` where the implementation returns \`${text(result)}\`, ${readsTheSame(returned, result) ? (view.type === undefined ? INFERRED_ALIKE : WRITTEN_TWICE) : "and a call would be typed by the first while the body returns the second"}`
    const taken = certain(() => shape.parameters).length
    if (taken > declared.length) return `${label} has ${taken} parameters where the implementation has ${declared.length}`
    for (const [position, type] of declared.entries()) {
      const parameter = `parameter \`${parameters[position]!.name.getText()}\``
      if (position >= taken) {
        if (signatures.length === 1 || !certain(() => ctx.adapter.unionParts(type)).some((part) => ctx.adapter.typeFacts(part).has("undefined"))) return `${label} omits the ${parameter} of the implementation, typed \`${text(type)}\``
        continue
      }
      const passed = certain(() => ctx.adapter.parameterType(signature, position)) ?? bug(`${label} has no type at parameter ${position + 1}`)
      const foreign = signatures.length === 1 ? [] : foreignArguments(ctx, type, passed)
      if (signatures.length === 1 ? typeKey(ctx, passed) === typeKey(ctx, type) : foreign.length === 0) continue
      const twice = signatures.length === 1 ? readsTheSame(passed, type) : readsAs(foreign, type)
      return `${label} passes \`${text(passed)}\` to the ${parameter} of the implementation, typed \`${text(type)}\`${twice ? `, ${WRITTEN_TWICE}` : ""}`
    }
  }
  return undefined
}

/** The cause and the fix when two types the checker tells apart read the same. */
const WRITTEN_TWICE = "written alike but two types to the checker: a type literal written in each signature is a new type each time; name the type once (`type T = …`) and use the name in every signature"

/** The same when the implementation writes no result type. */
const INFERRED_ALIKE = "read alike but two types to the checker, the second inferred from the body: annotate the implementation with the named type its overloads return"

/** The identity of a type, for comparing the signatures of an overload set: the checker's, except for a function type literal
 * (`(part: Part) => boolean`, T-P6-98), alone or in a union (an optional parameter's). The checker makes that a new type wherever
 * it is written; two that state the same are one type, and one `fn` in the model, where an object type literal is a declaration
 * per site. A union without one keeps its own identity, which tells `Kind` from the literals it names. */
function typeKey(ctx: LowerContext, type: TypeRef): string {
  const id = String(ctx.adapter.typeId(type))
  const parts = certain(() => ctx.adapter.unionParts(type))
  if (parts.length === 1) return functionTypeKey(ctx, type) ?? id
  const keys = parts.map((part) => functionTypeKey(ctx, part))
  if (keys.every((key) => key === undefined)) return id
  return keys.map((key, index) => key ?? String(ctx.adapter.typeId(parts[index]!))).sort().join(" | ")
}

/** What a function type literal states: the type of each parameter, whether it is optional or a rest, and the result, each type by
 * the checker's identity (assignability both ways is weaker: `any` passes, and it is not transitive). The types are read from the
 * call signature, where the arguments of a generic alias are applied. `undefined` for any other type, and for a literal with
 * something its signature does not show: type parameters, a `this` parameter, a type predicate or an assertion. */
function functionTypeKey(ctx: LowerContext, type: TypeRef): string | undefined {
  interface Written {
    readonly parameters: readonly { readonly name: Node; readonly dotDotDotToken?: unknown; readonly questionToken?: unknown }[]
    readonly type?: Node
  }
  const symbol = certain(() => ctx.adapter.typeSymbol(type))
  const literal = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))
  if (literal?.kind !== SyntaxKind.FunctionType || hasTypeParameters(literal)) return undefined
  const written = literal as unknown as Written
  if (written.type?.kind === SyntaxKind.TypePredicate || written.parameters.some((parameter) => identifierText(parameter.name) === "this")) return undefined
  const signature = certain(() => ctx.adapter.callSignatures(type))[0] ?? bug("a function type literal has no call signature")
  const shape = ctx.adapter.signatureShape(signature)
  const taken = certain(() => shape.parameters).map((parameter, index) => {
    const declared = certain(() => ctx.adapter.typeOfSymbol(parameter)) ?? bug(`a function type literal has no type at parameter ${index + 1}`)
    const { dotDotDotToken, questionToken } = written.parameters[index]!
    return `${dotDotDotToken === undefined ? "" : "..."}${ctx.adapter.typeId(declared)}${questionToken === undefined ? "" : "?"}`
  })
  const result = certain(() => shape.returnType) ?? bug("a function type literal has no result type")
  return `(${taken.join(", ")}) => ${ctx.adapter.typeId(result)}`
}

const PRIMITIVE_FACTS = ["stringLike", "numberLike", "booleanLike", "bigintLike", "null", "undefined"] as const

/** The constituents of `passed` with a value that `declared` may not take: none when every value assignable to `passed` is
 * assignable to `declared` DIRECTLY, not only through `passed`. TypeScript's assignability is not transitive (`{ x; y: number }`
 * to `{ x }` to `{ x; y?: string }`), and the argument of a call reaches the implementation's parameter from its own type. So
 * each constituent of `passed` is a constituent of `declared` too (`typeKey`), or a primitive assignable to it (what is assignable to a
 * primitive type is primitive, where the relation is inclusion), or `declared` is `unknown`. */
function foreignArguments(ctx: LowerContext, declared: TypeRef, passed: TypeRef): readonly TypeRef[] {
  if (ctx.adapter.typeFacts(declared).has("unknown")) return []
  const own = new Set(certain(() => ctx.adapter.unionParts(declared)).map((part) => typeKey(ctx, part)))
  return certain(() => ctx.adapter.unionParts(passed)).filter((part) => {
    if (own.has(typeKey(ctx, part))) return false
    const facts = ctx.adapter.typeFacts(part)
    return !(PRIMITIVE_FACTS.some((fact) => facts.has(fact)) && certain(() => ctx.adapter.isAssignable(part, declared)) === true)
  })
}

/** Lower one top-level declaration; if its lowering throws (a node the
 * lowering does not handle — T-P0-52: a `for` update handed `lowerAssignment`
 * a stand-in node without `getStart`, and the `TypeError` ended the whole
 * extraction, every declaration of every module lost), the declaration is
 * refused with a located `TSL-E241` naming the failure, whatever it pushed is
 * rolled back, and the next declaration lowers from a clean state. */
function containFailure(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
  lower: () => DeclarationOutcome[],
): DeclarationOutcome[] {
  // The declared name (`statementKindLabel` reads `export const boom = …`).
  const declared = () => declarationName(statement) ?? statementKindLabel(statement)
  // A class is refused under its type id, the id of its own outcome (`lowerClass`): the type mapper declares an admitted class
  // as the record `t:<file>#<Class>` (T-P6-05), so the refusal replaces that outcome instead of leaving the record without one.
  const typeKind = statement.kind === SyntaxKind.InterfaceDeclaration || statement.kind === SyntaxKind.TypeAliasDeclaration || statement.kind === SyntaxKind.EnumDeclaration || statement.kind === SyntaxKind.ClassDeclaration
  return contained(ctx, statement, declared, typeKind ? "t" : "v", rel, functions, constants, externals, lower)
}

/** What a declaration's lowering may change, and how to undo it: the module's tables, the context's counters, its diagnostics,
 * the type mapper's state and the local scope (`contained`, and the trial lowering of `olderCauseOrNonFinite`). */
function checkpointLowering(ctx: LowerContext, functions: TsirFunction[], constants: TsirConst[], externals: TsirExternal[]): () => void {
  const marks = { functions: functions.length, constants: constants.length, externals: externals.length, assumptions: ctx.assumptions.length, genDepth: ctx.genDepth.value, assumeCounter: ctx.assumeCounter.n, diagnostics: ctx.diagnostics.length }
  // The type mapper registers declarations lazily and in transactions that
  // restore only on a refusal, not on a throw: without this checkpoint a failed
  // declaration left its types (and, mid-transaction, an id with no
  // declaration) to every later declaration of the module (reviewer, T-P0-52).
  // The mapper owns what "its state" is (T-CHK-02); `typeBindings` is the
  // context's own field and is restored here.
  const typeMap = checkpointTypeMap(ctx.types)
  const typeBindings = ctx.types.typeBindings
  return () => {
    functions.length = marks.functions
    constants.length = marks.constants
    externals.length = marks.externals
    ctx.assumptions.length = marks.assumptions
    ctx.genDepth.value = marks.genDepth
    ctx.assumeCounter.n = marks.assumeCounter
    ctx.diagnostics.length = marks.diagnostics
    rollbackTypeMap(ctx.types, typeMap)
    ctx.types.typeBindings = typeBindings
    ctx.locals.clear()
    resetLabelState(ctx)
  }
}

/** The rollback and refusal of `containFailure`, for any boundary: a whole statement, or one declarator of a variable
 * statement (`lowerModuleConst`, T-CHK-37), so a throw while lowering one declarator rolls back that declarator only
 * and is refused at it, by its own name. */
function contained(
  ctx: LowerContext,
  at: Node,
  declaredName: () => string,
  kind: "t" | "v",
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
  lower: () => DeclarationOutcome[],
): DeclarationOutcome[] {
  const restore = checkpointLowering(ctx, functions, constants, externals)
  try {
    return lower()
  } catch (error) {
    restore()
    const message = error instanceof Error ? error.message : String(error)
    const declared = declaredName()
    // A query about an infinite literal type (a constant, alias or member typed by `1e999`) is a named refusal, not a lowering defect (T-CHK-35).
    const diagnostic = error instanceof InfiniteLiteralTypeError
      ? refuseStmt(ctx, "TSL-E218", at, dependentNonFiniteMessage(ctx.adapter, at, declared, message))
      : refuseStmt(ctx, "TSL-E241", at, `the lowering of ${declared} failed: ${message.replace(/\s+/g, " ")}`)
    return [{ decl: `${kind}:${rel}#${declared}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
}

function statementKindLabel(statement: Node): string {
  const m = /^(?:export )?(?:const|let|var|function(?:\*)?|class|interface|type) (\w+)/.exec(statement.getText())
  return m?.[1] ?? "anonymous"
}

function lowerTopLevel(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  // A literal past the double range (T-CHK-35) is the cause only when no older one decides the declaration (T-CHK-39).
  const literal = nonFiniteValueLiteral(statement)
  if (literal === undefined) return lowerStatement(ctx, statement, rel, functions, constants, externals)
  const name = declarationName(statement) ?? "<anonymous>"
  const kind = statement.kind === SyntaxKind.FunctionDeclaration ? "v" : "t"
  return olderCauseOrNonFinite(ctx, literal, `${kind}:${rel}#${name}`, name, functions, constants, externals, () => lowerStatement(ctx, statement, rel, functions, constants, externals))
}

function lowerStatement(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  // An ambient declaration (`declare …`, `declare module "m"`, `declare
  // global`) has no run-time code: the host provides its value, the program
  // does not (T-P2-56). Its types stay types; a value it declares is refused,
  // and every reader with it (TSL-E217).
  if (isAmbientStatement(statement)) return lowerAmbient(ctx, statement, rel)
  switch (statement.kind) {
    case SyntaxKind.ImportDeclaration:
    case SyntaxKind.ImportEqualsDeclaration:
    case SyntaxKind.EmptyStatement:
      return []
    case SyntaxKind.ExportDeclaration:
      return reexportRow(ctx, statement, rel)
    case SyntaxKind.InterfaceDeclaration:
    case SyntaxKind.TypeAliasDeclaration:
    case SyntaxKind.EnumDeclaration:
      return lowerTypeOnly(ctx, statement, rel)
    case SyntaxKind.ClassDeclaration:
      return lowerClass(ctx, statement, rel, functions, externals)
    case SyntaxKind.FunctionDeclaration:
      return refuseWritten(ctx, statement, statement, functionName(statement), rel, "function") ?? lowerFunctionDeclaration(ctx, statement, rel, functions, externals)
    case SyntaxKind.VariableStatement:
      return lowerModuleConst(ctx, statement, rel, functions, constants, externals)
    case SyntaxKind.ModuleDeclaration: {
      // A namespace of types only emits nothing; one with values runs its body.
      const name = declarationName(statement) ?? "<namespace>"
      if (!isInstantiatedNamespace(statement)) return [{ decl: `t:${rel}#${name}`, status: "typeOnly", codes: [] }]
      const diagnostic = refuseStmt(ctx, "TSL-E242", statement, `the namespace ${name} runs its body when the module loads, and the model does not run it`)
      return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
    }
    case SyntaxKind.ExportAssignment: {
      const expression = (statement as unknown as { readonly expression: Node }).expression
      // `export default name` re-exports a declaration; any other expression is
      // a value the model does not have (and runs when the module loads).
      if (expression.kind === SyntaxKind.Identifier) return reexportRow(ctx, statement, rel)
      const form = statement.getText().trimStart().startsWith("export =") ? "`export =`" : "`export default`"
      const diagnostic = refuseStmt(ctx, "TSL-E242", statement, `${form} of an expression evaluates it when the module loads, and the model has no declaration for it`)
      return [{ decl: `v:${rel}#default`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
    }
    case SyntaxKind.ExpressionStatement:
      // A directive prologue (`"use strict"`) is not code.
      if ((statement as unknown as { readonly expression: Node }).expression.kind === SyntaxKind.StringLiteral) return []
      return refuseModuleStatement(ctx, statement, rel)
    default:
      return refuseModuleStatement(ctx, statement, rel)
  }
}

/** The refusal of a declaration whose name the program writes (T-P6-682): what a reader of it gets is no constant. */
function refuseWritten(ctx: LowerContext, statement: Node, declaration: Node, name: string, rel: string, what: string): DeclarationOutcome[] | undefined {
  const write = writtenAt(ctx, declaration)
  if (write === undefined) return undefined
  const diagnostic = refuseStmt(ctx, "TSL-E253", statement, `${what} ${name} ${writtenDetail(write)}`)
  return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
}

/** The row of a re-export statement (`export { a }`, `export * from "m"`, `export default name`): it declares nothing, so
 * it is named by its position, `v:<rel>#reexport@<line>:<column>` (T-P6-38). Every re-export of a module shared the id
 * `v:<rel>#reexport` until then, which was also the id of a declaration named `reexport`; `@` never occurs in an
 * identifier, and the position separates two re-exports. */
function reexportRow(ctx: LowerContext, statement: Node, rel: string): DeclarationOutcome[] {
  const at = span(ctx, statement)
  return [{ decl: `v:${rel}#reexport@${at.line}:${at.column}`, status: "reexport", codes: [] }]
}

/** The refusal of a numeric literal that is not a finite double (`1e999`: JavaScript's `Infinity`): `TSL-E218`, located at the
 * literal (T-CHK-35, C09.35). The native checker cannot answer ANY query that returns the type of such a literal (its value
 * `+Inf` does not survive the JSON response), so the declaration is refused before it asks. */
function refuseNonFiniteLiteral(ctx: LowerContext, literal: Node, declared: string): Diagnostic {
  return refuseStmt(ctx, "TSL-E218", literal, nonFiniteLiteralMessage(literal, declared))
}

/** The first non-finite literal of a class or function declaration (a variable statement is judged per declarator,
 * `lowerModuleDeclarator`). An interface, alias or enum is not judged by its spelling: the type collection asks the checker,
 * and refuses it `TSL-E218` only when the checker cannot answer for it (`collectTypeDecls`, T-CHK-39, C09.40), so a literal
 * in a key position the checker reads (`Omit<I, 1e999>`, `{ [k in 1e999]: number }`) does not refuse the alias. */
function nonFiniteValueLiteral(statement: Node): Node | undefined {
  if (statement.kind !== SyntaxKind.ClassDeclaration && statement.kind !== SyntaxKind.FunctionDeclaration) return undefined
  return firstNonFiniteLiteral(statement)
}

/** The outcome of a declaration that spells a non-finite literal (T-CHK-39, C09.41). The declaration is lowered on trial: when
 * the lowering refuses it for another cause (a class outside the v0 shape `TSL-E121`, a generator `TSL-E238`, an Effect value
 * `TSL-E401`, an ambient `TSL-E243`, …), that older cause decides it and is reported alone: it is what the user must change,
 * whichever literal the declaration holds. A query the checker cannot answer is an `InfiniteLiteralTypeError` out of `certain`
 * (every read of the lowering is one, `lower-panic.test.ts` pins it), which ends the trial; no trial runs inside a `contained`
 * boundary of its own, so a refusal it returns is never `TSL-E218` or `TSL-E241`. Otherwise (the lowering accepted it, a query could not be answered, or
 * the trial threw) everything the trial did is rolled back and the declaration is refused `TSL-E218` at the literal: the literal
 * is the reason. Any other throw is left to the enclosing boundary. */
function olderCauseOrNonFinite(
  ctx: LowerContext,
  literal: Node,
  decl: string,
  declared: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
  lower: () => DeclarationOutcome[],
): DeclarationOutcome[] {
  const restore = checkpointLowering(ctx, functions, constants, externals)
  let outcomes: DeclarationOutcome[] | undefined
  try {
    outcomes = lower()
  } catch (error) {
    // Only the checker's failure on the literal ends the trial here; any other throw is the enclosing boundary's (`contained`:
    // `TSL-E241` naming it), so a defect of the lowering is not reported as the literal.
    if (!(error instanceof InfiniteLiteralTypeError)) throw error
    outcomes = undefined
  }
  if (outcomes !== undefined && outcomes.length > 0 && outcomes.every((outcome) => outcome.status === "refused")) return outcomes
  restore()
  return [{ decl, status: "refused", codes: [refuseNonFiniteLiteral(ctx, literal, declared).code as DiagnosticCode] }]
}

/** A top-level statement that is not a declaration runs when the module
 * loads: the model does not run it, so it is refused, located (T-P2-56). What
 * its code can write is refused with it (`module-init.ts`, TSL-E244). */
function refuseModuleStatement(ctx: LowerContext, statement: Node, rel: string): DeclarationOutcome[] {
  const at = span(ctx, statement)
  const diagnostic = refuseStmt(ctx, "TSL-E242", statement, rel.endsWith(".json") ? "the content of a JSON file: the model does not read it, so write it as a `const` of a module" : `${statementForm(ctx.sf, statement)} at module level runs when the module loads, and the model does not run it`)
  return [{ decl: `v:${rel}#top-level@${at.line}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
}

function statementForm(sf: SourceFile, statement: Node): string {
  switch (statement.kind) {
    case SyntaxKind.ExpressionStatement:
      return "an expression statement"
    case SyntaxKind.IfStatement:
      return "an `if` statement"
    case SyntaxKind.ForStatement:
    case SyntaxKind.ForInStatement:
    case SyntaxKind.ForOfStatement:
    case SyntaxKind.WhileStatement:
    case SyntaxKind.DoStatement:
      return "a loop"
    case SyntaxKind.Block:
      return "a block"
    case SyntaxKind.TryStatement:
      return "a `try` statement"
    case SyntaxKind.SwitchStatement:
      return "a `switch` statement"
    case SyntaxKind.ThrowStatement:
      return "a `throw` statement"
    case SyntaxKind.LabeledStatement:
      return "a labeled statement"
    default:
      return `the statement ${quoted(sf, statement)}`
  }
}

/** An ambient declaration's outcomes: a value (`declare const`, `declare
 * function`, `declare let`) is refused TSL-E243 at the statement, its readers
 * TSL-E217; a class, enum or namespace declares types only (its value reads
 * do not resolve, TSL-E213). */
function lowerAmbient(ctx: LowerContext, statement: Node, rel: string): DeclarationOutcome[] {
  switch (statement.kind) {
    case SyntaxKind.VariableStatement: {
      const list = (statement as VariableStatement).declarationList
      return list.declarations.map((declaration) => {
        const name = declaratorName(ctx, declaration as unknown as Node)
        const diagnostic = refuseStmt(ctx, "TSL-E243", statement, `\`declare\` ${name}: an ambient declaration has no value in the program (the host provides it, or nothing does)`)
        return { decl: `v:${rel}#${name}`, status: "refused" as const, codes: [diagnostic.code as DiagnosticCode] }
      })
    }
    case SyntaxKind.FunctionDeclaration: {
      const name = declarationName(statement) ?? "<anonymous>"
      const diagnostic = refuseStmt(ctx, "TSL-E243", statement, `\`declare function\` ${name}: an ambient declaration has no value in the program (the host provides it, or nothing does)`)
      return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
    }
    case SyntaxKind.InterfaceDeclaration:
    case SyntaxKind.TypeAliasDeclaration:
      return lowerTypeOnly(ctx, statement, rel)
    default: {
      const name = declarationName(statement) ?? (statement.kind === SyntaxKind.ModuleDeclaration ? "global" : "<anonymous>")
      return [{ decl: `t:${rel}#${name}`, status: "typeOnly", codes: [] }]
    }
  }
}

function lowerTypeOnly(ctx: LowerContext, statement: Node, rel: string): DeclarationOutcome[] {
  const name = declarationName(statement) ?? "<anonymous>"
  // The collection set it aside because the checker could not answer for the literal it spells, and refused it there (T-CHK-39).
  const literal = firstNonFiniteLiteral(statement)
  if (literal !== undefined) {
    const at = span(ctx, literal)
    const refused = declarationDiagnostics(ctx.types).find((d) => d.code === "TSL-E218" && sameSpan(d.span, at))
    if (refused !== undefined) return [{ decl: `t:${rel}#${name}`, status: "refused", codes: [refused.code as DiagnosticCode] }]
  }
  // A generic interface or type alias is no declaration of its own (T-P6-13): each use at concrete type arguments maps to
  // its named instantiation (`Box<string>` → `t:<module>#Box__str`, the type mapper's `namedInstanceRecord`), and a use
  // whose arguments do not map refuses at the use. Like any type declaration it has no value, so it is `typeOnly`.
  return [{ decl: `t:${rel}#${name}`, status: "typeOnly", codes: [] }]
}

function declarationName(statement: Node): string | undefined {
  const view = statement as unknown as { name?: Node }
  return view.name === undefined ? undefined : identifierText(view.name)
}

/** The name of a function declaration. One without a name can only be the default export, and it is `default` for its importers and for JavaScript
 * itself (ECMA-262 §16.2.3.7), a word that names no other declaration (T-P6-325). */
const functionName = (statement: Node): string => declarationName(statement) ?? DEFAULT_EXPORT

/** A generic type declaration is refused whole, defaults or not (v0 scope); the refusal names the defaults it does not read (T-CHK-14). */
function typeParameterDefaultsNote(ctx: LowerContext, statement: Node): string {
  const defaulted: string[] = []
  for (const parameter of (statement as unknown as { typeParameters?: readonly { name: Node }[] }).typeParameters ?? []) {
    const defaultNode = certain(() => ctx.adapter.typeParameterDefault(parameter as unknown as Node))
    if (defaultNode !== undefined) defaulted.push(`${identifierText(parameter.name) ?? "?"} = ${certain(() => ctx.adapter.nodeText(defaultNode)).replace(/\s+/g, " ")}`)
  }
  return defaulted.length === 0 ? "" : ` (its type parameter default${defaulted.length === 1 ? "" : "s"} ${defaulted.join(", ")} ${defaulted.length === 1 ? "does" : "do"} not make it instantiable)`
}

function hasTypeParameters(statement: Node): boolean {
  const view = statement as unknown as { typeParameters?: readonly Node[] }
  return (view.typeParameters?.length ?? 0) > 0
}

// --- functions --------------------------------------------------------------

/** A `function` declaration is hoisted (T-OUT-16, CCR-EL-230): the whole function exists from the start of the module,
 * so a constant above it may call it. The fact is written ONLY here (every instance of a generic declaration too), never
 * for an arrow or function-expression `const`, which is in its temporal dead zone until its place in the module. */
function hoisted(lowered: ReturnType<typeof lowerFunctionLike>): ReturnType<typeof lowerFunctionLike> {
  return "code" in lowered ? lowered : { ...lowered, function: { ...lowered.function, hoisted: true } }
}

/** A monomorphized instance links to its generic (`tsir/0.11`, T-P4-17): `generic` is the generic declaration's own source
 * name, and `isDefault` says the module exports it as its default export. DRT and the oracle tests call the generic's
 * Node export with the instance's arguments (type arguments are erased), and the source-map round trip finds the
 * generic's name in the instance's span (the generic's node). The instance keeps its generic statement's `exported`. */
function instanceOf(lowered: ReturnType<typeof lowerFunctionLike>, generic: string, isDefault: boolean): ReturnType<typeof lowerFunctionLike> {
  if ("code" in lowered) return lowered
  return { ...lowered, function: { ...lowered.function, instanceOf: isDefault ? { name: generic, default: true } : { name: generic } } }
}

/** A plain function the module exports as its default export (`export default function f(..)`, `tsir/0.12`, T-P4-18), or a member of a class
 * that it exports so (T-P6-643): its module export is `default`, not `f`, so DRT and the oracle tests call it through `default` (`exportNameOf`). `exported`
 * stays `true` (ownership reads it as "unknown callers"). An instance carries the fact as `instanceOf.default` instead. */
function defaultExport(lowered: ReturnType<typeof lowerFunctionLike>, isDefault: boolean): ReturnType<typeof lowerFunctionLike> {
  return !isDefault || "code" in lowered ? lowered : { ...lowered, function: { ...lowered.function, defaultExport: true } }
}

function lowerFunctionDeclaration(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const name = functionName(statement)
  // Another declaration of the name (a module augmentation) adds an overload (T-P6-96): a call may be typed by it, and the
  // body is not checked against it. `overloadGap` has judged a set the file writes before its implementation comes here.
  if (ownSignature(ctx, statement) === undefined) {
    const diagnostic = refuseStmt(ctx, "TSL-E230", statement, `another declaration of ${name} (a module augmentation, for example) adds a call signature: a call may be typed by it, and the body is not checked against it`)
    return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  if (hasTypeParameters(statement)) {
    return lowerGenericInstances(ctx, statement, name, rel, functions, externals, (node, instanceName, bindings) =>
      instanceOf(hoisted(lowerFunctionLike(ctx, node, instanceName, rel, undefined, isExported(statement), bindings)), name, isDefaultExport(statement)),
    )
  }
  const exported = isExported(statement)
  const lowered = defaultExport(hoisted(lowerFunctionLike(ctx, statement, name, rel, undefined, exported)), isDefaultExport(statement))
  if ("code" in lowered) {
    // The refusal diagnostic surfaces in program.diagnostics: outcome codes
    // alone lose the attribution detail (T-P1-17's classification relies on
    // it).
    ctx.diagnostics.push(lowered)
    return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [lowered.code as DiagnosticCode] }]
  }
  functions.push(lowered.function)
  pushAll(externals, lowered.externals)
  const codes = uniqueCodes(lowered.diagnostics)
  return [{ decl: `v:${rel}#${name}`, status: "extracted", codes }]
}

/** The checker's own instantiation of the conditional types of a generic declaration's signature at one monomorphized
 * instance (T-P6-15). A conditional on the declaration's type parameter stays deferred in the declaration, and the front
 * end never evaluates one: the checker resolves it at each call site, in the call's resolved signature (its parameter
 * types and its result). Each parameter and result type of the declared signature is paired, by type id, with the type
 * the resolved signature has in its place (the mapper asks only for conditional ones); a conditional resolves only when every call site of the instance
 * answers and all answer the same type (`ambiguous` otherwise: the instance key maps their type arguments alike, the
 * checker does not). The table is built on the first conditional the mapper meets, so an instance without one asks the
 * checker nothing more. */
function conditionalInstantiations(ctx: LowerContext, instance: MonoInstance): (type: CheckerType) => ConditionalInstantiation {
  let table: ReadonlyMap<number, ConditionalInstantiation> | undefined
  return (type) => {
    table ??= instanceConditionals(ctx, instance)
    return table.get(ctx.adapter.typeId(type))
  }
}

function instanceConditionals(ctx: LowerContext, instance: MonoInstance): ReadonlyMap<number, ConditionalInstantiation> {
  const adapter = ctx.adapter
  const calls = [...(ctx.mono?.instanceByCall ?? [])].filter(([, at]) => at.id === instance.id).map(([call]) => call)
  const perCall: Map<number, TypeRef>[] = []
  for (const call of calls) {
    const resolved = certain(() => adapter.resolvedSignature(call))
    const declared = resolved === undefined ? undefined : certain(() => adapter.declaredSignature(resolved))
    // A call site the checker does not answer leaves every conditional of the instance unresolved.
    if (resolved === undefined || declared === undefined) return new Map()
    const answers = new Map<number, TypeRef>()
    const declaredShape = adapter.signatureShape(declared)
    const resolvedShape = adapter.signatureShape(resolved)
    const pairs: [TypeRef | undefined, TypeRef | undefined][] = certain(() => declaredShape.parameters).map((_, index) => [
      certain(() => adapter.parameterType(declared, index)),
      certain(() => adapter.parameterType(resolved, index)),
    ])
    pairs.push([certain(() => declaredShape.returnType), certain(() => resolvedShape.returnType)])
    for (const [formal, actual] of pairs) {
      if (formal === undefined || actual === undefined) continue
      answers.set(adapter.typeId(formal), actual)
    }
    perCall.push(answers)
  }
  const table = new Map<number, ConditionalInstantiation>()
  const [first, ...rest] = perCall
  for (const [key, type] of first ?? []) {
    const agreed = rest.every((answers) => {
      const other = answers.get(key)
      return other !== undefined && adapter.typeId(other) === adapter.typeId(type)
    })
    table.set(key, agreed ? { k: "resolved", type } : { k: "ambiguous" })
  }
  return table
}

/** Lower a generic declaration's monomorphic instances (T-P0-19). When the
 * plan holds no instances for the declaration — no resolvable call sites,
 * polymorphic recursion, or the instance cap — the declaration keeps its
 * TSL-E122 refusal with the planner's reason. */
function lowerGenericInstances(
  ctx: LowerContext,
  node: Node,
  name: string,
  rel: string,
  functions: TsirFunction[],
  externals: TsirExternal[],
  lower: (node: Node, instanceName: string, bindings: ReadonlyMap<string, TsirType>) => ReturnType<typeof lowerFunctionLike>,
): DeclarationOutcome[] {
  const mapBinding = (binding: MonoBinding): TsirType | null => {
    // A default that names earlier parameters (T-CHK-14) is mapped with those parameters' own bindings (re-mapped here first) in force.
    let under: Map<number, TsirType> | undefined
    if (binding.under !== undefined) {
      under = new Map()
      for (const [symbolId, earlier] of binding.under) {
        const mapped = mapBinding(earlier)
        if (mapped === null) return null
        under.set(symbolId, mapped)
      }
    }
    const outer = ctx.types.typeBindings
    if (under !== undefined) ctx.types.typeBindings = under
    try {
      const mapped = mapType(ctx.types, binding.checkerType, binding.at, 0)
      return "code" in mapped ? null : mapped
    } catch (error) {
      // A contained checker panic: the binding does not map, so the instance refuses. Any other error is a defect of the
      // type mapper and is thrown (T-CHK-48, C09.51).
      if (!(error instanceof CheckerPanicError)) throw error
      return null
    } finally {
      ctx.types.typeBindings = outer
    }
  }
  const mono = ctx.mono
  const reason = mono?.refusalsByDecl.get(node)
  if (reason !== undefined) {
    const diagnostic = refuseStmt(ctx, "TSL-E122", node, `${name} is generic: ${reason}`)
    ctx.diagnostics.push(diagnostic)
    return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  const instances = mono?.instancesByDecl.get(node)
  if (instances === undefined || instances.length === 0) {
    // The planner finds the calls of a generic by its name.
    const why = name === DEFAULT_EXPORT ? "it has no name, so no call is known to be of it: give it one" : mono?.unresolvedByDecl.get(node)
    const diagnostic = refuseStmt(ctx, "TSL-E122", node, `${name} is generic — no monomorphic call site resolved a type-argument tuple${why === undefined ? "" : ` (${why})`}`)
    ctx.diagnostics.push(diagnostic)
    return [{ decl: `v:${rel}#${name}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  const outcomes: DeclarationOutcome[] = []
  for (const instance of instances) {
    // Re-map each binding inside THIS module's type context so type refs
    // stay consistent with the module's declaration universe.
    const mappedBindings = new Map<string, TsirType>()
    let mappingFailed = false
    for (const [paramName, binding] of instance.bindings) {
      const mapped = mapBinding(binding)
      if (mapped === null) {
        mappingFailed = true
        break
      }
      mappedBindings.set(paramName, withUses(mapped, instance.uses.get(paramName)!))
    }
    if (mappingFailed) {
      const diagnostic = refuseStmt(ctx, "TSL-E122", node, `${instance.name}: a type argument does not map to a verified type`)
      ctx.diagnostics.push(diagnostic)
      outcomes.push({ decl: instance.id, status: "refused", codes: [diagnostic.code as DiagnosticCode], instanceOf: name })
      continue
    }
    const outerConditional = ctx.types.instantiateConditional
    ctx.types.instantiateConditional = conditionalInstantiations(ctx, instance)
    let lowered: ReturnType<typeof lowerFunctionLike>
    try {
      lowered = lower(node, instance.name, mappedBindings)
    } finally {
      ctx.types.instantiateConditional = outerConditional
    }
    if ("code" in lowered) {
      ctx.diagnostics.push(lowered)
      outcomes.push({ decl: instance.id, status: "refused", codes: [lowered.code as DiagnosticCode], instanceOf: name })
      continue
    }
    functions.push(lowered.function)
    pushAll(externals, lowered.externals)
    outcomes.push({ decl: instance.id, status: "extracted", codes: uniqueCodes(lowered.diagnostics), instanceOf: name })
  }
  return outcomes
}

function lowerFunctionLike(
  ctx: LowerContext,
  node: Node,
  name: string,
  rel: string,
  self: { selfId: LocalId; selfType: TsirType } | undefined,
  exported: boolean,
  bindings?: ReadonlyMap<string, TsirType> | undefined,
  hooks?: FunctionHooks,
): LoweredFunction | Diagnostic {
  // The function's own lexical scope: its parameters and locals end with it
  // (T-P0-54: they used to stay bound for every later declaration).
  // Local ids are unique per lowered function (T-P0-58): each instance and
  // each method numbers its bindings afresh.
  beginDeclaration(ctx)
  if (bindings === undefined) return withLocalScope(ctx, () => lowerFunctionLikeBound(ctx, node, name, rel, self, exported, hooks))
  // Monomorphized instance (T-P0-19): the declaration's own type parameters
  // resolve through the instance's bindings for the duration of this body
  // only, identified by the checker's symbol of each type parameter (T-P0-54:
  // by name, a generic lambda's own `T` in the body was the instance's `T`).
  const byName = bindings
  const bySymbol = new Map<number, TsirType>()
  for (const parameter of (node as unknown as { typeParameters?: readonly { name: Node }[] }).typeParameters ?? []) {
    const parameterName = identifierText(parameter.name)
    const symbol = certain(() => ctx.adapter.symbolAt(parameter.name))
    const type = parameterName === undefined ? undefined : byName.get(parameterName)
    if (symbol === undefined || type === undefined) bug(`type parameter ${parameterName ?? "<anonymous>"} of the instance ${name} has no symbol or no binding`)
    bySymbol.set(ctx.adapter.symbolId(symbol), type)
  }
  const previous = ctx.types.typeBindings
  ctx.types.typeBindings = bySymbol
  try {
    return withLocalScope(ctx, () => lowerFunctionLikeBound(ctx, node, name, rel, self, exported, hooks))
  } finally {
    ctx.types.typeBindings = previous
  }
}

/** What a function lowered from a class's construction replaces (T-P6-09): its body (the constructor's statements turned
 * into the field values and the record they build) and its result (the record). Its `node` is the constructor, or the
 * class itself for an implicit constructor (no parameters). */
interface FunctionHooks {
  readonly body: (params: TsirFunction["params"]) => LoweredStatements
  /** The parameters, where they are not those of the node: a derived class that writes no constructor takes its base's. */
  readonly parameters?: readonly Node[]
  /** A parameter that no node writes: the value a `Match.type` or a `Brand.nominal` is called with. */
  readonly given?: TsirFunction["params"][number]
  /** The id of a local that the body declares by itself. */
  readonly reserved?: LocalId
  readonly result: TsirType
}

function lowerFunctionLikeBound(
  ctx: LowerContext,
  node: Node,
  name: string,
  rel: string,
  self: { selfId: LocalId; selfType: TsirType } | undefined,
  exported: boolean,
  hooks?: FunctionHooks,
): LoweredFunction | Diagnostic {
  const view = node as unknown as {
    parameters: readonly { name: Node; initializer?: Node; dotDotDotToken?: unknown }[]
    body?: Node
    type?: Node
  }
  const params: { id: LocalId; name: string; type: TsirType; rest?: true }[] = []
  const paramIds: LocalId[] = []
  // The parameters' head bindings, in parameter order: a default's `x := x' ?? e` (T-P6-31), a pattern's names (T-P6-45).
  const head: Extract<TsirStmt, { k: "let" }>[] = []
  let nextPosition = 0
  if (self !== undefined) {
    reserveLocalId(ctx, self.selfId)
    params.push({ id: self.selfId, name: "self", type: self.selfType })
    paramIds.push(self.selfId)
  }
  if (hooks?.given !== undefined) {
    reserveLocalId(ctx, hooks.given.id)
    params.push(hooks.given)
    paramIds.push(hooks.given.id)
  }
  // Before the parameters: one that has its name gets another id, as beside the receiver of a method.
  if (hooks?.reserved !== undefined) reserveLocalId(ctx, hooks.reserved)
  for (const parameter of (hooks?.parameters as typeof view.parameters | undefined) ?? view.parameters ?? []) {
    const parameterName = identifierText(parameter.name)
    // A `this` parameter (`function f(this: void, x) {..}`, a method's `m(this: C, k)`; `this` is a reserved word, so a
    // parameter of that name is always this one) is a type annotation, not an argument: JS never passes it, and the
    // checker's signature omits it, so every call site passes one argument fewer. Dropped, as a lambda's is (T-P0-66,
    // expr.ts; T-P0-71: kept, `declThis(this: void, x)` was lowered with params `[this, x]`). A method keeps its receiver
    // `self` above. A function body that reads `this` is still refused at the read (TSL-E211).
    if (parameterName === "this") continue
    // The parameter's index in the checker's signature, which omits `this`.
    const position = nextPosition++
    if (parameterName === undefined) {
      // T-P6-45: `function f([a, b]: T)` is one parameter `l:pat'` of type `T` and the head `const [a, b] = pat'`.
      if (!isBindingPattern(parameter.name)) return refuseExpr(ctx, "TSL-E230", parameter.name, `parameter of ${name} has no simple name`)
      const destructured = lowerPatternParameter(ctx, node, position, parameter)
      if ("code" in destructured) return destructured
      params.push(destructured.param)
      paramIds.push(destructured.param.id)
      pushAll(head, destructured.head)
      continue
    }
    if (parameter.initializer !== undefined) {
      // T-P6-31: `x: T = e` is a `T | undefined` parameter and a head binding `x := x' ?? e` (`default-params.ts`).
      const defaulted = lowerDefaultParameter(ctx, node, position, { name: parameter.name, initializer: parameter.initializer }, parameterName)
      if ("code" in defaulted) return defaulted
      params.push(defaulted.param)
      paramIds.push(defaulted.param.id)
      head.push(defaulted.binding)
      continue
    }
    const id = bindLocal(ctx, parameter.name, parameterName)
    const mapped = typeAt(ctx, parameter.name)
    if ("code" in mapped) return mapped
    if (parameter.dotDotDotToken !== undefined) {
      // A rest parameter is an ordinary LIST parameter flagged `rest` (`tsir/0.6`, T-CHK-25): a call packs its trailing
      // arguments into one list (`lowerCall`), and the DRT call spreads the sampled list. A tuple rest is refused by kind.
      const list = restListOf(ctx.types, mapped)
      if (list.k === "tuple") return refuseTupleRestParameter(ctx, parameter.name, parameterName)
      if (list.k === "other") return refuseOtherRestParameter(ctx, parameter.name, parameterName)
      params.push({ id, name: parameterName, type: list.type, rest: true })
      paramIds.push(id)
      continue
    }
    params.push({ id, name: parameterName, type: mapped })
    paramIds.push(id)
  }
  if (view.body === undefined && hooks === undefined) {
    return refuseExpr(ctx, "TSL-E230", node, `function ${name} has no body`)
  }
  // An async generator or an async method is outside the async adapter's sequential semantics (T-P5-05, TSL-E406).
  const asyncRefusal = asyncFunctionRefusal(ctx, node, name, self !== undefined)
  if (asyncRefusal !== undefined) return asyncRefusal
  // A function that builds a Layer is dependency-injection wiring, outside
  // every verified function (EL-COMP-011 §5, T-P5-02).
  if (view.type !== undefined) {
    const declared = typeAt(ctx, view.type)
    if (!("code" in declared) && declared.k === "lib" && declared.model === LAYER_TYPE) {
      return refuseExpr(ctx, "TSL-E402", node, `${name} returns a Layer (EL-COMP-011 §5)`)
    }
  }
  const before = ctx.diagnostics.length
  const body = view.body
  // The async frame: `await` is admitted inside it, and a function that awaits is checked for shared state (T-P5-05).
  const loweredBody = hooks !== undefined ? hooks.body(params) : withAsyncFrame(ctx, node, () => lowerFunctionBody(ctx, body!))
  if (isDiagnostic(loweredBody)) return loweredBody
  // A function literal at an annotated position (`const f: (w: W) => Pt = (p: Pt) => p`) is judged as a lambda is, after
  // its body (T-P6-103). A declaration has no contextual type.
  const wider = node.kind === SyntaxKind.ArrowFunction || node.kind === SyntaxKind.FunctionExpression ? widerRecordClassValue(ctx, node) : undefined
  if (wider !== undefined) return wider
  const lowered = prependHeadBindings(head, loweredBody)
  // The get-then-push idiom over a local map builder is an update of the map (T-P2-31): rewritten before the
  // receiver-mutation check and every pass, which then see the `set` it is. The `set` is built by the one constructor
  // of opaque call nodes, at a synthesized site (its arguments are the source's `get` key and a copy of the entry).
  const desugared = desugarMapWriteBacks(lowered, declarations(ctx.types), (fields, span) => {
    const built = lowerOpaqueCall(ctx, { synthesized: "the write-back of a map entry" }, { extCall: fields }, body ?? node, "`Map#set`")
    if ("code" in built) throw new Error(`a synthesized call is never refused: ${built.message}`)
    return { ...built, span }
  })
  // The identity-keyed visited set of an explicit-stack walk changes nothing the walk computes on an acyclic graph
  // (T-P0-75, spec 007 §5a): dropped before the identity rule (`TSL-E304`) and every other pass see it.
  const statements = elideVisitedSets(desugared, new Set<string>(paramIds))
  // A receiver-mutating built-in on a non-temporary vanishes from the value
  // semantics (T-P0-47): refuse before the body is emitted as a different program.
  const mutation = ctx.keepReceiverMutation ? undefined : refuseInPlaceMutation(statements, new Set<string>(paramIds))
  if (mutation !== undefined) {
    ctx.diagnostics.push(mutation)
    return mutation
  }
  // Without an annotation the result is the signature's RETURN type (the type
  // at the node is the function's own type; T-P5-02 found it on the
  // unannotated service accessors, `static readonly op = (id) => Tag.use(…)`).
  // An async function's result is the awaited type of its Promise (T-P5-05, EL-COMP-011 §11).
  const declaredResult = hooks !== undefined ? hooks.result : isAsyncFunction(node) ? undefined : view.type === undefined ? unannotatedResult(ctx, node) : typeAt(ctx, view.type)
  const loweredResult = asyncResultType(ctx, node, name, declaredResult)
  if ("code" in loweredResult) return loweredResult
  const result: TsirType = loweredResult
  // Safety net (TSL-S1): no unmappable type may ride into the IR inside a
  // lowered function. The site-specific fallbacks (conditional, array
  // literal) run first; anything left is refused here, never emitted.
  const embedded = findEmbeddedDiagnostic([params, statements, result])
  if (embedded !== undefined) return embedded
  // Every use of an `unknown` value inspects it (T-P0-45), or the function is refused naming the first use that does not.
  const unknownUse = unknownUseRefusal(params, statements, result, span(ctx, node), declarations(ctx.types))
  if (unknownUse !== undefined) return refuseUnknownUse(ctx, unknownUse)
  const externals = collectExternals(ctx, node, [params, statements, result])
  if ("code" in externals) return externals
  const effects = effectSummary(statements, paramIds, isAsyncFunction(node))
  return {
    function: {
      id: `v:${rel}#${name}`,
      name,
      exported,
      typeParams: [],
      params,
      result,
      throws: null,
      effects,
      ownership: null,
      body: statements,
      span: span(ctx, node),
      specs: null,
    },
    externals,
    diagnostics: ctx.diagnostics.slice(before),
  }
}

function isExported(node: Node): boolean {
  return node.getText().trimStart().startsWith("export")
}

/** `export default function f(..)`: the module exports the declaration as `default`, not under its name. */
function isDefaultExport(node: Node): boolean {
  return /^export\s+default\b/.test(node.getText().trimStart())
}

// --- module constants -------------------------------------------------------


function lowerModuleConst(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const outcomes: DeclarationOutcome[] = []
  const list = (statement as VariableStatement).declarationList
  const binding = bindingKind(list)
  // Each declarator is its own contained-failure boundary (T-CHK-37, C09.38): a throw while lowering one rolls back
  // that declarator only and refuses it, located at it and by its name; the declarators before and after it keep
  // their outcomes and what they lowered.
  for (const declaration of list.declarations) {
    pushAll(outcomes, contained(ctx, declaration, () => declaratorName(ctx, declaration as unknown as Node), "v", rel, functions, constants, externals, () =>
      lowerModuleDeclarator(ctx, statement, declaration as unknown as Node, binding, rel, functions, constants, externals),
    ))
  }
  return outcomes
}

/** The name in the outcome id `v:<rel>#<name>` of a module-level declarator: its identifier, or, for a binding pattern
 * (`const [a, b] = e`, `const { x, y: [z] } = o`), the names the pattern binds and the position of the pattern,
 * `{a,b}@<line>:<column>` (T-P6-36). The fixed `anonymous` it replaces gave two patterns of one module one outcome id, and
 * was the id of a declaration named `anonymous`; a brace never occurs in an identifier, and the position separates two
 * patterns that bind the same names (`var [r]` twice) or none (`const [] = e`). */
function declaratorName(ctx: LowerContext, declaration: Node): string {
  const nameNode = (declaration as unknown as { name: Node }).name
  const name = identifierText(nameNode)
  if (name !== undefined) return name
  const at = spanOf(nameNode, ctx.sf, ctx.repoRoot)
  return `{${patternNames(nameNode).join(",")}}@${at.line}:${at.column}`
}

/** The names a binding pattern binds, in source order, through nested patterns (an omitted element binds nothing). */
function patternNames(pattern: Node): string[] {
  const names: string[] = []
  pattern.forEachChild((element) => {
    const bound = (element as unknown as { name?: Node }).name
    if (bound === undefined) return
    const name = identifierText(bound)
    if (name !== undefined) names.push(name)
    else pushAll(names, patternNames(bound))
  })
  return names
}

/** The outcomes of one declarator of a module-level variable statement. */
function lowerModuleDeclarator(
  ctx: LowerContext,
  statement: Node,
  declaration: Node,
  binding: ReturnType<typeof bindingKind>,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const isLet = binding === "let"
  const isConstKeyword = binding === "const"
  const nameNode = (declaration as unknown as { name: Node }).name
  const name = identifierText(nameNode)
  const id: DeclId = `v:${rel}#${declaratorName(ctx, declaration)}`
  if (name === undefined) {
    return [{
      decl: id,
      status: "refused",
      codes: [refuseStmt(ctx, "TSL-E230", statement, "destructuring module constants bind several names — declare each binding separately").code as DiagnosticCode],
    }]
  }
  // `using` / `await using` (flags `Using` = 4; `await using` also carries
  // the `Const` bit): the value is disposed when the module body ends —
  // code the model does not run (T-P2-56; it lowered as a constant).
  if (binding === "using" || binding === "awaitUsing") {
    return [{
      decl: id,
      status: "refused",
      codes: [refuseStmt(ctx, "TSL-E242", statement, `module-level \`using ${name}\` disposes its value when the module body ends, and the model does not run that`).code as DiagnosticCode],
    }]
  }
  if (!isConstKeyword) {
    // A `let` that nothing in the program writes is a constant for all who read it (T-P6-325). One without a value is not: a write gives it one.
    const { initializer } = declaration as unknown as { readonly initializer?: Node }
    const write = isLet && initializer !== undefined ? letWrittenAt(ctx, declaration) : undefined
    if (!isLet || write !== undefined || initializer === undefined) {
      const keyword = isLet ? "let" : "var"
      return [{
        decl: id,
        status: "refused",
        codes: [refuseStmt(ctx, "TSL-E231", statement, `module-level \`${keyword} ${name}\` is mutable state${write === undefined ? "" : ` (written at ${write})`} — use a const, or wrap the state in a function`).code as DiagnosticCode],
      }]
    }
  }
  const written = refuseWritten(ctx, statement, declaration, name, rel, "constant")
  if (written !== undefined) return written
  // A literal past the double range (T-CHK-35) is the cause only when no older one decides the declarator (T-CHK-39).
  const nonFinite = firstNonFiniteLiteral(declaration)
  if (nonFinite !== undefined) {
    return olderCauseOrNonFinite(ctx, nonFinite, id, name, functions, constants, externals, () => lowerConstDeclarator(ctx, statement, declaration, nameNode, name, id, rel, functions, constants, externals))
  }
  return lowerConstDeclarator(ctx, statement, declaration, nameNode, name, id, rel, functions, constants, externals)
}

/** A module constant's declarator past its binding checks (`lowerModuleDeclarator`). */
function lowerConstDeclarator(
  ctx: LowerContext,
  statement: Node,
  declaration: Node,
  nameNode: Node,
  name: string,
  id: DeclId,
  rel: string,
  functions: TsirFunction[],
  constants: TsirConst[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const initializer = (declaration as unknown as { initializer?: Node }).initializer
  // A const-form Context.Service declaration is a port of the services
  // record (EL-COMP-011 §5): no value IR (T-P5-02).
  if (serviceTable(ctx.adapter, ctx.sourceFiles).byDeclaration.has(declaration)) {
    return [{ decl: id, status: "typeOnly", codes: [] }]
  }
  // A Layer value is dependency-injection wiring (§5): recognized, never
  // verified.
  {
    const declared = typeAt(ctx, nameNode)
    if (!("code" in declared) && declared.k === "lib" && declared.model === LAYER_TYPE) {
      const diagnostic = refuseStmt(ctx, "TSL-E402", statement, `${name} is a Layer (EL-COMP-011 §5)`)
      return [{ decl: id, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
    }
  }
  // Schema wiring (T-P1-16): a constant that holds an Effect schema carries TYPE definitions, and the type mapper owns them. It gives no value IR, so
  // it is `typeOnly` and not refused for the library's callee. What it holds decides, never what the program calls the module, and making it must run nothing
  // that the model would have to know (T-P6-288).
  const wiring = initializer === undefined ? undefined : schemaWiring(ctx.adapter, initializer)
  if (wiring !== undefined) {
    const waitsFor = wiring.waits.map((declared) => `v:${relPath(ctx.repoRoot, declared.getSourceFile() as SourceFile)}#${declarationName(declared)}`)
    return [{ decl: id, status: "typeOnly", codes: [], ...(waitsFor.length === 0 && wiring.doubt === undefined ? {} : { wiring: { waitsFor, doubt: wiring.doubt } }) }]
  }
  // Arrow-function consts are FUNCTIONS in the IR (T-P0-08): the const binding is the function's name, not a constant value.
  // So is one declared at a type that admits `undefined` or `null` too: each read of it has the function's type (`expr/var.ts`, T-P6-353).
  if (initializer !== undefined && functionInitializer(declaration) !== undefined) {
    const generic = (initializer as unknown as { typeParameters?: readonly Node[] }).typeParameters
    if ((generic?.length ?? 0) > 0) {
      return lowerGenericInstances(ctx, initializer, name, rel, functions, externals, (node, instanceName, bindings) =>
        instanceOf(lowerFunctionLike(ctx, node, instanceName, rel, undefined, isExported(statement), bindings), name, false),
      )
    }
    const lowered = lowerFunctionLike(ctx, initializer, name, rel, undefined, isExported(statement))
    if ("code" in lowered) {
      ctx.diagnostics.push(lowered)
      return [{ decl: id, status: "refused", codes: [lowered.code as DiagnosticCode] }]
    }
    functions.push(lowered.function)
    pushAll(externals, lowered.externals)
    return [{ decl: id, status: "extracted", codes: uniqueCodes(lowered.diagnostics) }]
  }
  // So is a `Match.type<T>().pipe(…)`, which is a `switch` over its one parameter, and a `Brand.nominal<T>()`, which gives it back.
  const made = initializer === undefined ? undefined : matcherFunction(ctx, initializer, nameNode) ?? nominalBrand(ctx, initializer, nameNode)
  if (made !== undefined) {
    const lowered = "code" in made ? made : lowerFunctionLike(ctx, initializer!, name, rel, undefined, isExported(statement), undefined, { ...made, parameters: [] })
    if ("code" in lowered) return [{ decl: id, status: "refused", codes: [lowered.code as DiagnosticCode] }]
    functions.push(lowered.function)
    pushAll(externals, lowered.externals)
    return [{ decl: id, status: "extracted", codes: uniqueCodes(lowered.diagnostics) }]
  }
  if (initializer === undefined) {
    return [{
      decl: id,
      status: "refused",
      codes: [refuseStmt(ctx, "TSL-E230", statement, `module const ${name} has no initializer`).code as DiagnosticCode],
    }]
  }
  const lowered = lowerExpr(ctx, initializer)
  if ("code" in lowered) return [{ decl: id, status: "refused", codes: [lowered.code as DiagnosticCode] }]
  const embedded = findEmbeddedDiagnostic(lowered)
  if (embedded !== undefined) {
    ctx.diagnostics.push(embedded)
    return [{ decl: id, status: "refused", codes: [embedded.code as DiagnosticCode] }]
  }
  // A module constant never holds an `unknown` value (a stored value, not an inspection), and its initialiser only
  // inspects one (T-P0-45). Its own type is the annotation's (`const x: unknown = 2`), not the initialiser's.
  const declaredConst = typeAt(ctx, nameNode)
  const decls = declarations(ctx.types)
  const unknownUse = typeHoldsUnknown(lowered.type, decls) || (!("code" in declaredConst) && typeHoldsUnknown(declaredConst, decls))
    ? { reason: `the module constant \`${name}\` holds an \`unknown\` value: a stored value, not an inspection`, span: lowered.span }
    : unknownUseRefusal([], lowered, null, lowered.span, decls)
  if (unknownUse !== undefined) return [{ decl: id, status: "refused", codes: [refuseUnknownUse(ctx, unknownUse).code as DiagnosticCode] }]
  // A constant's initialiser is a body too (T-P0-47): `const n = shared.push(1)`.
  const mutation = ctx.keepReceiverMutation ? undefined : refuseInPlaceMutation(lowered)
  if (mutation !== undefined) {
    ctx.diagnostics.push(mutation)
    return [{ decl: id, status: "refused", codes: [mutation.code as DiagnosticCode] }]
  }
  const constType = typeAt(ctx, nameNode)
  // The declarators before this one keep their outcome rows (it used to return this row alone).
  if ("code" in constType) return [{ decl: id, status: "refused", codes: [constType.code as DiagnosticCode] }]
  const constExternals = collectExternals(ctx, initializer, lowered)
  if ("code" in constExternals) return [{ decl: id, status: "refused", codes: [constExternals.code as DiagnosticCode] }]
  constants.push({
    id,
    name,
    exported: isExported(statement),
    type: withOwnParameters(ctx, nameNode, constType),
    value: lowered,
    span: span(ctx, statement),
  })
  pushAll(externals, constExternals)
  return [{ decl: id, status: "extracted", codes: [] }]
}

// --- classes (v0: readonly fields + methods; heritage of a program class or of Error, T-P6-06) ---

function lowerClass(
  ctx: LowerContext,
  statement: Node,
  rel: string,
  functions: TsirFunction[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const name = declarationName(statement) ?? "<anonymous>"
  const typeId: `t:${string}#${string}` = `t:${rel}#${name}`
  // The record+methods shape (T-P6-05): the one predicate the type mapper reads too, so the class type maps to the record
  // `typeId` exactly when this lowering admits the class.
  const shape = recordClassShape(ctx.sf, statement, ctx)
  // A decorator runs when the module loads and may replace the class or the
  // member it decorates: the model would describe the undecorated one (T-P2-56).
  // It is refused before the adapter classes are recognised.
  if (isRecordClassRefusal(shape) && shape.code === "TSL-E242") {
    const diagnostic = refuseStmt(ctx, "TSL-E242", shape.node, `a decorator of class ${name} runs when the module loads and may replace the class or its member; the model does not run it`)
    return [{ decl: typeId, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  // A name that the program writes is no constant, whatever class it was given (T-P6-682).
  if (isRecordClassRefusal(shape) && shape.code === "TSL-E253") {
    const diagnostic = refuseStmt(ctx, "TSL-E253", statement, `class ${name} ${shape.detail}`)
    retractType(ctx.types, typeId, diagnostic)
    return [{ decl: typeId, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  // Effect adapter classes (T-P5-02): a tagged data class is the record of its
  // data fields (EL-COMP-011 §6; the type mapper declares it), and a
  // class-form Context.Service is a port whose static accessors are functions
  // (§5). Both extend a LIBRARY class, which the adapter owns (E121 is for
  // user class inheritance).
  const data = dataClassOf(ctx.adapter, statement)
  if (data !== undefined) {
    if (data.hasMembers) {
      const diagnostic = refuseStmt(ctx, "TSL-E401", statement, `the ${data.kind} class ${name} declares members; v0 maps a data class whose body is empty`)
      return [{ decl: typeId, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
    }
    return [{ decl: typeId, status: "typeOnly", codes: [] }]
  }
  const port = serviceTable(ctx.adapter, ctx.sourceFiles).byDeclaration.get(statement)
  if (port !== undefined) return lowerServiceClass(ctx, statement, name, typeId, rel, port, functions, externals)
  if (isRecordClassRefusal(shape)) {
    const note = shape.code === "TSL-E122" ? typeParameterDefaultsNote(ctx, statement) : ""
    const diagnostic = refuseStmt(ctx, shape.code, shape.node, `class ${name} ${shape.detail}${note}`)
    return [{ decl: typeId, status: "refused", codes: [diagnostic.code as DiagnosticCode] }]
  }
  // An error class (T-P6-06) adds nothing to the instance: `new C(m)` lowers to the modelled error value of its native base
  // (`lowerCall`), and the class itself puts no record and no function in the program.
  if (isErrorClassShape(shape)) return [{ decl: typeId, status: "extracted", codes: [] }]
  const selfId: LocalId = SELF_ID
  const selfType: TsirType = { k: "ref", decl: typeId }
  // A field whose type the mapper refuses refuses the class with the field type's code (the type mapper refuses the record
  // with it too).
  for (const field of shape.fields) {
    const fieldType = typeAt(ctx, field.name)
    if ("code" in fieldType) return [{ decl: typeId, status: "refused", codes: [fieldType.code as DiagnosticCode] }]
  }
  // A contained checker panic made the collection set the class aside (T-P6-102): its members are functions over a record that
  // was never declared, so the class is refused whole with the collection's `TSL-E241`, and a caller of its constructor or of
  // a member is refused with it (`closeOverRefusedDependencies`, TSL-E217).
  const at = span(ctx, statement)
  if (declarationDiagnostics(ctx.types).some((d) => d.code === "TSL-E241" && sameSpan(d.span, at))) return [{ decl: typeId, status: "refused", codes: ["TSL-E241"] }]
  const lost = refusedMergedRecord(ctx, statement)
  if (lost !== undefined) return refuseClassWithItsRecord(ctx, statement, shape, name, typeId, rel, lost)
  const record = refusedOwnRecord(ctx, statement)
  const classExported = isExported(statement)
  const isDefault = isDefaultExport(statement)
  // Each member is its own declaration `Class.member` with its own outcome (T-P0-70, like the generic instances and the
  // service accessors): a refused member is located and the others are still lowered, so every function the class puts in
  // the program has an outcome. A caller of the refused member is refused with it (`closeOverRefusedDependencies`,
  // TSL-E217), and a class with a refused outcome at its span is unmodelled code for the module-state pass (T-P2-56).
  // T-P6-09: a method and a get accessor are functions over `self`, whose `this` is `self`; a static method is a module
  // function whose `this` (the class) is refused; the constructor is the function `Class.constructor` returning the record.
  const memberOutcomes: DeclarationOutcome[] = []
  const lowerMembers = (members: readonly RecordClassMethod[], instance: boolean): void => {
    const nodes = members.map((member) => member.node)
    for (let index = 0; index < members.length; index++) {
      const member = members[index]!
      const decl = `v:${rel}#${name}.${member.key}` as const
      // An overloaded method is one declaration `Class.method`, refused once at its first signature (T-CHK-46, C09.49);
      // its later signatures and its implementation are consumed with it.
      const overloads = overloadRun(nodes, index, (node) => members.find((m) => m.node === node)?.key, () => false)
      if (overloads.length > 1) {
        index += overloads.length - 1
        const diagnostic = overloadRefusal(ctx, `method ${name}.${member.key}`, overloads, OVERLOADS_OUTSIDE_V0)
        memberOutcomes.push({ decl, status: "refused", codes: [diagnostic.code as DiagnosticCode] })
        continue
      }
      // An inherited member (T-P6-06) is the base's member over this class's record: its body is lowered again with `self` of
      // this record, read in the file that declares it (its spans and checker reads are that file's).
      const memberCtx = member.file === ctx.sf ? ctx : { ...ctx, sf: member.file }
      const plain = instance
        ? withClassReceiver(memberCtx, { k: "instance", node: member.node, selfType }, () => lowerFunctionLike(memberCtx, member.node, `${name}.${member.key}`, rel, { selfId, selfType }, classExported))
        : withClassReceiver(memberCtx, { k: "static", node: member.node, className: name }, () => lowerFunctionLike(memberCtx, member.node, `${name}.${member.key}`, rel, undefined, classExported))
      const lowered = defaultExport(plain, isDefault)
      if ("code" in lowered) {
        // The refusal surfaces in program.diagnostics, located, like a refused function's (the program dedupes a refusal
        // lowering already pushed).
        ctx.diagnostics.push(lowered)
        memberOutcomes.push({ decl, status: "refused", codes: [lowered.code as DiagnosticCode] })
        continue
      }
      functions.push(lowered.function)
      pushAll(externals, lowered.externals)
      memberOutcomes.push({ decl, status: "extracted", codes: uniqueCodes(lowered.diagnostics), ...(instance ? { receiver: true as const } : {}) })
    }
  }
  lowerMembers(shape.methods, true)
  lowerMembers(shape.getters, true)
  lowerMembers(shape.statics, false)
  const made = lowerClassConstructor(ctx, statement, shape, name, typeId, rel, classExported)
  const constructed = made === undefined ? undefined : defaultExport(made, isDefault)
  if (constructed !== undefined) {
    const decl = `v:${rel}#${name}.constructor` as const
    if ("code" in constructed) {
      ctx.diagnostics.push(constructed)
      memberOutcomes.push({ decl, status: "refused", codes: [constructed.code as DiagnosticCode] })
    } else {
      functions.push(constructed.function)
      pushAll(externals, constructed.externals)
      memberOutcomes.push({ decl, status: "extracted", codes: uniqueCodes(constructed.diagnostics) })
    }
  }
  const row: DeclarationOutcome = record === undefined ? { decl: typeId, status: "extracted", codes: [] } : { decl: typeId, status: "refused", codes: [record.code as DiagnosticCode] }
  return [row, ...memberOutcomes]
}

/** Why a class that is not merged has no record in the program (T-P6-130), as a diagnostic located at the class: the type
 * collection's, or, for a class without a name (`export default class { … }`), which the collection skips because it has
 * nothing to key a record by, one reported here. Only the row of the class is refused with it: each member is lowered and
 * keeps its own cause, and one that uses the record is refused by `closeOverRefusedDependencies`. `undefined` when the
 * record is declared; also for a class that spells a literal past the double range: the literal is its cause, which
 * `olderCauseOrNonFinite` reports only when no row here gives an older one. */
function refusedOwnRecord(ctx: LowerContext, statement: Node): Diagnostic | undefined {
  if (isMergedClass(ctx, statement) || firstNonFiniteLiteral(statement) !== undefined) return undefined
  if (declarationName(statement) === undefined) return refuseStmt(ctx, "TSL-E121", statement, "class <anonymous> has no name: a class record is keyed by the class's name, so the program has none for it")
  const at = span(ctx, statement)
  return declarationDiagnostics(ctx.types).find((d) => sameSpan(d.span, at))
}

/** Whether an interface of the class's name is declared at the top level of its file, and so merges with it. */
function isMergedClass(ctx: LowerContext, statement: Node): boolean {
  const name = declarationName(statement)
  return name !== undefined && topLevelOf(ctx.sf).interfaces.has(name)
}

/** The refusal of the record of a class merged with an interface of its name (declared at the top level of the same file; a
 * member that an interface of another file or of a module augmentation adds refuses the class before, `recordClassShape`), when the type mapper refused it (T-P6-106): that record is the interface's, which has members the
 * class's own shape does not show. `undefined` when it maps, and for a class that is not merged: its record is its own
 * fields', and what refuses them refuses the members that use them, each with its own cause. */
function refusedMergedRecord(ctx: LowerContext, statement: Node): Diagnostic | undefined {
  const nameNode = (statement as unknown as { readonly name?: Node }).name
  if (nameNode === undefined || !isMergedClass(ctx, statement)) return undefined
  const record = typeAt(ctx, nameNode)
  return "code" in record ? record : undefined
}

/** A merged class whose record was refused, with each of its members (T-P6-106): no body is lowered over a type that has no
 * declaration. The class carries the record's code; each member (a static one too: the class it belongs to is not in the
 * program) is refused TSL-E217 at its declaration, and a caller of one is refused with it (`closeOverRefusedDependencies`). */
function refuseClassWithItsRecord(
  ctx: LowerContext,
  statement: Node,
  shape: RecordClassShape,
  name: string,
  typeId: `t:${string}#${string}`,
  rel: string,
  record: Diagnostic,
): DeclarationOutcome[] {
  const rows: DeclarationOutcome[] = [{ decl: typeId, status: "refused", codes: [record.code as DiagnosticCode] }]
  const refuseMember = (key: string, node: Node, sf: SourceFile): void => {
    const decl = `v:${rel}#${name}.${key}` as const
    // An overloaded method is one declaration, refused once at its first signature, as `lowerClass` refuses it.
    if (rows.some((row) => row.decl === decl)) return
    refuseExpr({ ...ctx, sf }, "TSL-E217", node, `${name}.${key} uses ${typeId}, and it is refused (${record.code})`)
    rows.push({ decl, status: "refused", codes: ["TSL-E217"] })
  }
  for (const member of [...shape.methods, ...shape.getters, ...shape.statics]) refuseMember(member.key, member.node, member.file)
  if (hasConstructorFunction(shape)) refuseMember("constructor", shape.ctor ?? statement, ctx.sf)
  return rows
}

/** Whether an admitted class has the function `Class.constructor`: not a class with neither a constructor nor an initialiser
 * for every field, and not one that extends such a class. */
function hasConstructorFunction(shape: RecordClassShape): boolean {
  if (shape.base === undefined) return shape.ctor !== undefined || unbuiltFields(shape).length === 0
  return hasConstructorFunction(shape.base.shape) && unbuiltFields({ fields: ownFields(shape) }).length === 0
}

/** The fields that the class body itself declares: those of the base stand before them. */
const ownFields = (shape: RecordClassShape): RecordClassShape["fields"] => shape.fields.slice(shape.base?.shape.fields.length ?? 0)

/** The constructor function `Class.constructor` of an admitted record class (T-P6-09): its parameters are the
 * constructor's, its result the record `typeId`. It runs what `new` runs: each field initialiser in declaration order
 * (`readonly k = e`, before the body, ECMA-262 §10.2.1.3 InitializeInstanceElements), then the body, whose top-level
 * `this.<field> = <value>` statements give the other fields their values; it returns the record of those values. The body
 * must assign every field exactly once (an initialiser counts), before any other read of `this`, and must not let `this`
 * escape: `this` anywhere else (a read, a call, an assignment inside a branch, a closure), a `return`, an optional field,
 * a `declare` field, an order of the fields' first definitions other than their declaration order (the instance's key
 * order would then depend on `useDefineForClassFields`), or, in a class merged with an interface, a field of the record
 * that the class body does not define as a field and that is required or a method of the class (T-P6-120) refuses the
 * constructor TSL-E121, located; the class and its other members stand, and a `new` of it is refused with it (TSL-E217).
 * `undefined` when the class has no constructor function (`hasConstructorFunction`; its `new` is refused TSL-E205). */
function lowerClassConstructor(
  ctx: LowerContext,
  statement: Node,
  shape: RecordClassShape,
  name: string,
  typeId: `t:${string}#${string}`,
  rel: string,
  exported: boolean,
): LoweredFunction | Diagnostic | undefined {
  if (!hasConstructorFunction(shape)) return undefined
  const refused = (at: Node, detail: string): Diagnostic => refuseExpr(ctx, "TSL-E121", at, `class ${name} constructor ${detail}`)
  const node = shape.ctor ?? statement
  for (const field of ownFields(shape)) {
    if (field.optional) return refused(field.name, `cannot build the optional field ${field.key}: every construction defines it (with \`undefined\` when unassigned), which an absent optional field is not`)
    const declaration = certain(() => ctx.adapter.parentOf(field.name))
    if (((declaration as unknown as { readonly modifiers?: readonly Node[] } | undefined)?.modifiers ?? []).some((m) => m.kind === SyntaxKind.DeclareKeyword)) {
      return refused(field.name, `cannot build the \`declare\` field ${field.key}: it has no definition of its own, so its key's place depends on \`useDefineForClassFields\``)
    }
  }
  if (shape.base !== undefined) return lowerDerivedConstructor(ctx, statement, shape, shape.base, name, typeId, rel, exported, refused)
  const body = (): LoweredStatements => {
    const out: TsirStmt[] = []
    const values = new Map<string, { readonly id: LocalId; readonly type: TsirType }>()
    // The order of the fields' first definitions: initialised fields first (declaration order), then the assignments.
    const order: string[] = []
    const bind = (key: string, nameNode: Node, valueNode: Node): Diagnostic | undefined => {
      const field = shape.fields.find((f) => f.key === key)!
      const type = typeAt(ctx, field.name)
      if ("code" in type) return type
      const value = lowerExpr(ctx, valueNode)
      if ("code" in value) return value
      const id = freshSynthesizedLocal(ctx, /^[A-Za-z_$][\w$]*$/.test(key) ? key : "field")
      out.push({ k: "let", id, name: key, type, mutable: false, init: value })
      values.set(key, { id, type })
      order.push(key)
      void nameNode
      return undefined
    }
    for (const field of shape.fields) {
      if (field.initializer === undefined) continue
      const use = firstThisUse(field.initializer)
      if (use !== undefined) return refused(use, `reads \`this\` in the initialiser of ${field.key}: the instance is not built until every field has its value`)
      const failure = bind(field.key, field.name, field.initializer)
      if (failure !== undefined) return failure
    }
    const statements = shape.ctor === undefined ? [] : ((shape.ctor as unknown as { readonly body?: { readonly statements: readonly Node[] } }).body?.statements ?? [])
    for (const current of statements) {
      const assignment = thisFieldAssignment(current)
      if (assignment !== undefined) {
        if (!shape.fields.some((f) => f.key === assignment.key)) return refused(current, `assigns ${assignment.key}, which is not a readonly field of the class`)
        if (values.has(assignment.key)) return refused(current, `assigns the field ${assignment.key} twice (an initialiser counts): the record holds one value per field`)
        const use = firstThisUse(assignment.value)
        if (use !== undefined) return refused(use, `reads \`this\` in the value of ${assignment.key}: the instance is not built until every field has its value`)
        const failure = bind(assignment.key, assignment.name, assignment.value)
        if (failure !== undefined) return failure
        continue
      }
      const use = firstThisUse(current)
      if (use !== undefined) return refused(use, "uses `this` outside a top-level `this.<field> = <value>` statement: the instance is not built until every field has its value, and it must not escape")
      const returned = firstReturn(current)
      if (returned !== undefined) return refused(returned, "returns: a constructor that returns ends before its fields are all assigned, or replaces the instance")
      const lowered = lowerStmtList(ctx, [current])
      if ("code" in lowered) return lowered
      pushAll(out, lowered)
    }
    const missing = shape.fields.find((f) => !values.has(f.key))
    if (missing !== undefined) return refused(node, `does not assign the field ${missing.key}: the instance would not hold the key its record declares`)
    const beyond = beyondTheFields(ctx, typeId, shape)
    if (beyond !== undefined) return refused(node, beyond)
    // Where class fields are defined (`useDefineForClassFields`, the default from ES2022 on), every field is defined in
    // declaration order before the body runs, so the instance's keys are in the record's order. Otherwise a field is
    // created by its initialiser or its assignment, in the order `order` records; where the options do not say which, the
    // two orders must agree.
    if (classFieldsDefined(ctx.program) !== true && order.some((key, index) => key !== shape.fields[index]!.key)) {
      return refused(node, `defines its fields in the order ${order.join(", ")}, not their declaration order ${shape.fields.map((f) => f.key).join(", ")}: where class fields are not defined (\`useDefineForClassFields\` off, or a target before ES2022), the instance's keys follow the definitions, not the record`)
    }
    const at = span(ctx, node)
    const fields = shape.fields.map((f) => {
      const value = values.get(f.key)!
      return { name: f.key, value: { k: "var" as const, ref: value.id, type: value.type, span: at } }
    })
    out.push({ k: "return", value: { k: "object", decl: typeId, fields, type: { k: "ref", decl: typeId }, span: at } })
    return out
  }
  return lowerFunctionLike(ctx, node, `${name}.constructor`, rel, undefined, exported, undefined, { body, result: { k: "ref", decl: typeId } })
}

/** Why `new` does not give an instance all that the record of its class holds. The record of a class merged with an interface is that of the whole
 * instance type (T-P6-120), and `new` gives the instance the fields of the class bodies only: a field of the interface is absent at run time, and a method
 * (a field of that record too) is on the prototype. The record may leave out an optional field of the interface, which the instance has not either;
 * not an optional method of a class body, which a read finds on the prototype. */
function beyondTheFields(ctx: LowerContext, typeId: `t:${string}#${string}`, shape: RecordClassShape): string | undefined {
  const record = declarations(ctx.types).get(typeId)
  if (record?.k !== "record") return undefined
  const unbuilt = record.fields.find((f) => !shape.fields.some((own) => own.key === f.name) && (!f.optional || shape.methods.some((m) => m.key === f.name)))
  return unbuilt === undefined ? undefined : `does not build ${unbuilt.name}, a field of the record ${typeId} (the class is merged with an interface): \`new\` gives the instance the fields of the class body only`
}

/** The function `Class.constructor` of a class that extends a program class and writes no constructor (T-P6-657), which is
 * then `constructor(...args) { super(...args) }` (ECMA-262 §15.7.14): it calls the constructor function of the base with
 * its own parameters, which are the base's (a default or a pattern among them refuses both), and then runs the initialisers of its own fields in declaration order. An
 * initialiser may read a field of the base as `this.<field>`, which the object has by then. `this` in any other place is refused:
 * a method or an accessor of the base may be overridden, and an object that is not finished must not escape. A base
 * whose constructor is refused refuses this one (`closeOverRefusedDependencies`, TSL-E217). */
function lowerDerivedConstructor(
  ctx: LowerContext,
  statement: Node,
  shape: RecordClassShape,
  base: RecordClassBase,
  name: string,
  typeId: `t:${string}#${string}`,
  rel: string,
  exported: boolean,
  refused: (at: Node, detail: string) => Diagnostic,
): LoweredFunction | Diagnostic {
  const nameNode = (base.declaration as unknown as { readonly name?: Node }).name
  const baseName = nameNode === undefined ? undefined : identifierText(nameNode)
  if (nameNode === undefined || baseName === undefined) return refused(statement, "calls that of its base, which has no name")
  const baseType = typeAt(ctx, nameNode)
  if ("code" in baseType) return baseType
  if (baseType.k !== "ref") return refused(statement, `calls that of ${baseName}, whose instance has no record here`)
  const inherited = new Set(base.shape.fields.map((f) => f.key))
  let first: RecordClassShape = base.shape
  while (first.base !== undefined) first = first.base.shape
  const parameters = (first.ctor as unknown as { readonly parameters: readonly Node[] } | undefined)?.parameters ?? []
  for (const parameter of parameters as unknown as readonly { readonly name: Node; readonly initializer?: Node }[]) {
    if (parameter.initializer !== undefined || identifierText(parameter.name) === undefined) return refused(statement, `takes the parameters of the constructor of ${baseName}, and one of them has a default or is a pattern`)
  }
  const at = span(ctx, statement)
  const body = (params: TsirFunction["params"]): LoweredStatements => {
    const self: TsirExpr = { k: "var", ref: SELF_ID, type: baseType, span: at }
    const out: TsirStmt[] = []
    // `...others` is handed on as `...others`: the list for a rest parameter has it as its spread item, as in every call (`lowerRestArguments`).
    const args = params.map((p): TsirExpr => {
      const value: TsirExpr = { k: "var", ref: p.id, type: p.type, span: at }
      return p.rest === true ? { k: "array", items: [{ k: "spread", value }], type: p.type, span: at } : value
    })
    out.push({ k: "let", id: SELF_ID, name: "self", type: baseType, mutable: false, init: { k: "call", callee: valueDeclId(ctx.repoRoot, base.file.fileName, `${baseName}.constructor`), args, type: baseType, span: at } })
    const fields = base.shape.fields.map((f): { name: string; value: TsirExpr } | Diagnostic => {
      const type = typeAt(ctx, f.name)
      return "code" in type ? type : { name: f.key, value: { k: "field", obj: self, name: f.key, optionalChain: false, type, span: at } }
    })
    const failed = fields.find((f) => "code" in f)
    if (failed !== undefined && "code" in failed) return failed
    for (const field of ownFields(shape)) {
      const use = thisBeyondFields(field.initializer!, inherited)
      if (use !== undefined) return refused(use, `reads \`this\` in the initialiser of ${field.key} in another way than as a field of ${baseName}: the instance is not built until every field has its value`)
      const type = typeAt(ctx, field.name)
      if ("code" in type) return type
      const node = certain(() => ctx.adapter.parentOf(field.name))!
      const value = withClassReceiver(ctx, { k: "instance", node, selfType: baseType }, () => lowerExpr(ctx, field.initializer!))
      if ("code" in value) return value
      const id = freshSynthesizedLocal(ctx, /^[A-Za-z_$][\w$]*$/.test(field.key) ? field.key : "field")
      out.push({ k: "let", id, name: field.key, type, mutable: false, init: value })
      fields.push({ name: field.key, value: { k: "var", ref: id, type, span: at } })
    }
    const beyond = beyondTheFields(ctx, typeId, shape)
    if (beyond !== undefined) return refused(statement, beyond)
    out.push({ k: "return", value: { k: "object", decl: typeId, fields: fields as { name: string; value: TsirExpr }[], type: { k: "ref", decl: typeId }, span: at } })
    return out
  }
  return lowerFunctionLike(ctx, statement, `${name}.constructor`, rel, undefined, exported, undefined, { body, result: { k: "ref", decl: typeId }, parameters, reserved: SELF_ID })
}

/** The first use of `this` or `super` in `node` that is not a read `this.<field>` of one of `fields`. */
function thisBeyondFields(node: Node, fields: ReadonlySet<string>): Node | undefined {
  if (node.kind === SyntaxKind.ThisKeyword || node.kind === SyntaxKind.SuperKeyword) return node
  if (node.kind === SyntaxKind.PropertyAccessExpression) {
    const access = node as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
    const key = identifierText(access.name)
    if (access.expression.kind === SyntaxKind.ThisKeyword && access.questionDotToken === undefined && key !== undefined && fields.has(key)) return undefined
  }
  let found: Node | undefined
  node.forEachChild((child) => {
    if (found === undefined) found = thisBeyondFields(child, fields)
  })
  return found
}

/** `this.<name> = <value>;` as a statement of its own (no compound operator, no element key, no parentheses): the
 * assignment of the field `<name>` a constructor's body may make (T-P6-09). */
function thisFieldAssignment(statement: Node): { readonly key: string; readonly name: Node; readonly value: Node } | undefined {
  if (statement.kind !== SyntaxKind.ExpressionStatement) return undefined
  const expression = (statement as unknown as { readonly expression: Node }).expression
  if (expression.kind !== SyntaxKind.BinaryExpression) return undefined
  const binary = expression as unknown as { readonly left: Node; readonly operatorToken: Node; readonly right: Node }
  if (binary.operatorToken.kind !== SyntaxKind.EqualsToken || binary.left.kind !== SyntaxKind.PropertyAccessExpression) return undefined
  const target = binary.left as unknown as { readonly expression: Node; readonly name: Node; readonly questionDotToken?: unknown }
  if (target.expression.kind !== SyntaxKind.ThisKeyword || target.name.kind !== SyntaxKind.Identifier || target.questionDotToken !== undefined) return undefined
  return { key: (target.name as unknown as { readonly text: string }).text, name: target.name, value: binary.right }
}

/** The first `this` or `super` in `node`, through every nested function (a closure would let `this` escape). */
function firstThisUse(node: Node): Node | undefined {
  if (node.kind === SyntaxKind.ThisKeyword || node.kind === SyntaxKind.SuperKeyword) return node
  let found: Node | undefined
  node.forEachChild((child) => {
    if (found === undefined) found = firstThisUse(child)
  })
  return found
}

/** The first `return` statement of a constructor body's statement `node`, outside nested functions and classes. */
function firstReturn(node: Node): Node | undefined {
  if (node.kind === SyntaxKind.ReturnStatement) return node
  switch (node.kind) {
    case SyntaxKind.FunctionDeclaration:
    case SyntaxKind.FunctionExpression:
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.ClassDeclaration:
    case SyntaxKind.ClassExpression:
      return undefined
  }
  let found: Node | undefined
  node.forEachChild((child) => {
    if (found === undefined) found = firstReturn(child)
  })
  return found
}

/** A class-form Context.Service (EL-COMP-011 §5): the class is a port (no
 * value type), each `static readonly op = (…) => …` accessor is a function
 * `Class.op`. Any other member is its own refused declaration `Class.member`
 * (TSL-E402 for a Layer — `static readonly layer = Layer.…` is the usual DI
 * wiring — TSL-E403 otherwise); the port and its accessors stand. */
function lowerServiceClass(
  ctx: LowerContext,
  statement: Node,
  name: string,
  typeId: `t:${string}#${string}`,
  rel: string,
  port: ReturnType<ReturnType<typeof serviceTable>["byDeclaration"]["get"]> & object,
  functions: TsirFunction[],
  externals: TsirExternal[],
): DeclarationOutcome[] {
  const exported = isExported(statement)
  const outcomes: DeclarationOutcome[] = [{ decl: typeId, status: "typeOnly", codes: [] }]
  for (const member of port.strayMembers) {
    const memberName = (member as unknown as { name?: { text?: string } }).name?.text ?? "<member>"
    const memberType = typeAt(ctx, (member as unknown as { name?: Node }).name ?? member)
    const layer = !("code" in memberType) && memberType.k === "lib" && memberType.model === LAYER_TYPE
    const diagnostic = layer
      ? refuseStmt(ctx, "TSL-E402", member, `${name}.${memberName} is a Layer (EL-COMP-011 §5)`)
      : refuseStmt(ctx, "TSL-E403", member, `the service class ${name} member ${memberName} is not a \`static readonly\` accessor function`)
    outcomes.push({ decl: `v:${rel}#${name}.${memberName}`, status: "refused", codes: [diagnostic.code as DiagnosticCode] })
  }
  for (const [member, accessor] of [...port.accessors].sort(([a], [b]) => a.localeCompare(b))) {
    const decl = `v:${rel}#${name}.${member}`
    const lowered = lowerFunctionLike(ctx, accessor, `${name}.${member}`, rel, undefined, exported)
    if ("code" in lowered) {
      ctx.diagnostics.push(lowered)
      outcomes.push({ decl, status: "refused", codes: [lowered.code as DiagnosticCode] })
      continue
    }
    functions.push(lowered.function)
    pushAll(externals, lowered.externals)
    outcomes.push({ decl, status: "extracted", codes: uniqueCodes(lowered.diagnostics) })
  }
  return outcomes
}

// --- effects ----------------------------------------------------------------

/** The function's effect summary derives from the lowered statements: throws
 * come from `throw`, param mutation from `assign` Places rooted at a
 * parameter and from `paramMutationFacts` (T-P0-40: writes through an alias,
 * calls of the mutating-member table; mutation through a callee is resolved
 * program-wide by `refineMutationEffects`), and lib effects from the `libCall`
 * models actually called.
 *
 * `mutatesCaptures` is false only where it is known that no write outlives the call: every other write counts. A new value for
 * a local that the body itself declares is such a one. A write below a local (`c.n = x`) is not: the local may be another
 * name for a value of the module. The DRT gate runs each case of such a module in a fresh thread (T-P6-565). */
export function effectSummary(statements: readonly TsirStmt[], paramIds: readonly LocalId[], async = false): TsirFunction["effects"] {
  let throws = false
  const mutates = new Set<LocalId>()
  let mutatesCaptures = false
  const declared = new Set<LocalId>()
  const rebound = new Set<LocalId>()
  const libEffects = new Set<string>()
  // A lambda's own parameters are not captures of the enclosing function.
  const lambdaParams = new Set<LocalId>()

  // One total walk (@ts-lean/tsir walk.ts, T-P0-38): every statement and expression
  // position is reached, object/spread fields, conditions, iterables,
  // discriminants and lambda bodies included.
  walkStmts(statements, {
    stmt: (statement) => {
      if (statement.k === "throw") throws = true
      if (statement.k === "let") declared.add(statement.id)
      if (statement.k === "assign") {
        const root = placeRoot(statement.target)
        // A whole-parameter assignment (`x = x + 1`) rebinds the callee's own
        // name: the caller's value is untouched, so it is not a parameter
        // mutation (T-P3-08: counted as one, it made R-UniqueParam refuse an
        // exported function that only rebinds, TSL-E301). Only a write into a
        // place below the parameter reaches the caller's storage.
        if (root !== undefined && paramIds.includes(root)) {
          if (statement.target.k !== "local") mutates.add(root)
        } else if (root !== undefined && !lambdaParams.has(root)) {
          if (statement.target.k === "local") rebound.add(root)
          else mutatesCaptures = true
        }
      }
    },
    expr: (expr) => {
      if (expr.k === "libCall") libEffects.add(expr.model)
      if (expr.k === "lambda") for (const param of expr.params) lambdaParams.add(param.id)
    },
  })
  for (const param of paramMutationFacts(statements, paramIds).direct) mutates.add(param)
  return {
    throws,
    mutatesParams: paramIds.filter((id) => mutates.has(id)),
    mutatesCaptures: mutatesCaptures || [...rebound].some((local) => !declared.has(local)),
    async,
    libEffects: [...libEffects] as LibModelId[],
  }
}

function placeRoot(place: Place): LocalId | undefined {
  let current: Place = place
  while (current.k !== "local") current = current.base
  return current.local
}

// --- externals --------------------------------------------------------------

/** Externals are the opaque callees the lowering EMITTED: the `extCall` ids of
 * the declaration's lowered TSIR (`lowered`), never "origin not registered"
 * (T-BUG-06, D-03/D-10 C03.12). A registered origin whose call shape the
 * facade does not model still lowers to an `extCall`, so it is listed.
 * Signatures resolve through the checker at the original call nodes, one entry
 * per call node (the module-level merge widens them). An
 * emitted id with no call node in the syntax walk fails loudly: the register
 * must never silently omit a trust point. */
function collectExternals(ctx: LowerContext, node: Node, lowered: unknown): TsirExternal[] | Diagnostic {
  const externals: TsirExternal[] = []
  let refusal: Diagnostic | undefined
  const seen = new Set<string>()
  const emitted = new Set<string>()
  collectExternalIds(lowered, emitted)
  const walk = (current: Node): void => {
    if (refusal !== undefined) return
    if (current.kind === SyntaxKind.CallExpression || current.kind === SyntaxKind.NewExpression) {
      // The ORIGIN lives on the callee (lowerCall resolves it there); the
      // call node itself has none.
      const [calleeNode, firstArgument] = childNodes(current)
      if (calleeNode === undefined) {
        current.forEachChild((child) => walk(child))
        return
      }
      const origin = resolveOrigin(ctx.adapter, ctx.program, calleeNode)
      if (origin !== undefined && (origin.k === "package" || origin.k === "lib")) {
        const name = origin.k === "package" ? `${origin.pkg}/${origin.module}#${origin.export}` : origin.name
        const id: ExternalId = `x:${name}` as ExternalId
        if (emitted.has(id)) {
          // EVERY call node of an emitted id is registered and examined (the E214
          // refusal included); `oneEntryPerExternal` widens them to one entry.
          seen.add(id)
          const signature = certain(() => ctx.adapter.resolvedSignature(current))
          const params = signature === undefined ? [] : externalParameters(ctx, signature, current, origin)
          if ("code" in params) {
            refusal = params
            return
          }
          const returnType = signature === undefined ? undefined : certain(() => ctx.adapter.signatureShape(signature).returnType)
          let result: TsirType
          if (returnType === undefined) {
            const direct = typeAt(ctx, current)
            result = "code" in direct ? { k: "opaque", origin } : direct
          } else {
            const mapped = mapType(ctx.types, returnType, current, 0)
            result = "code" in mapped ? { k: "opaque", origin } : mapped
          }
          // The external contract of an `opaque` registry entry (T-P3-17, spec 007 §9): copied, never inferred (a
          // `readonly` parameter is no contract, §2); absent, the external is uncontracted.
          const model = modelIdForOrigin(origin)
          const contract = model === undefined ? undefined : ctx.registry.get(model)?.contract
          externals.push({ id, origin, params, result, throws: null, ...(contract === undefined ? {} : { contract }) })
        }
      }
    }
    for (const child of childNodes(current)) walk(child)
  }
  walk(node)
  if (refusal !== undefined) return refusal
  for (const id of emitted) {
    if (!seen.has(id)) throw new Error(`internal error: the lowering emitted an extCall to ${id} but no call node for it was found, so it cannot be registered as an external`)
  }
  return externals
}

/** One entry per external id in a module (T-CHK-19, C09.17b). `collectExternals`
 * deduplicates per declaration only, so a module whose declarations call the
 * same id listed it once per declaration, and a generic callee at different
 * instantiations (`genericRest(1, "x")` here, `genericRest(true)` there; `map<U>`
 * at two element types) listed it with different `params` and `result`.
 * Consumers keyed by id would see whichever came last. The module's record of an
 * id is the WIDENING of every instantiation, never one of them: equal answers
 * stay; positions that differ become `opaque`; lists of different arity become
 * one `array` of `opaque` (the rest over-approximation of `externalParameters`).
 * Order is first occurrence, so the output is deterministic. Today's consumers
 * read only `id` (`translation.ts` writes one `-- extern <id>` comment line per
 * entry, so a duplicated id was a duplicated line; the Lean `opaque` of a call
 * is keyed by its call site in `externalSignature`, never by this record). */
function oneEntryPerExternal(externals: readonly TsirExternal[]): TsirExternal[] {
  // Group first, widen once over ALL of an id's entries: pairwise folding is not
  // associative (`[num]`, `[str, str]` then `[num]` again would give `array<opaque>`
  // and then `[opaque]`, a one-position list for a two-argument call).
  const byId = new Map<string, TsirExternal[]>()
  for (const external of externals) {
    const group = byId.get(external.id)
    if (group === undefined) byId.set(external.id, [external])
    else group.push(external)
  }
  return [...byId.values()].map(widenExternals)
}

function widenExternals(group: readonly TsirExternal[]): TsirExternal {
  const [first, ...rest] = group as [TsirExternal, ...TsirExternal[]]
  if (rest.length === 0) return first
  const opaque: TsirType = { k: "opaque", origin: first.origin }
  const same = (x: TsirType, y: TsirType): boolean => mappedTypeKey(x) === mappedTypeKey(y)
  const widen = (types: readonly TsirType[]): TsirType => (types.every((type) => same(type, types[0] as TsirType)) ? (types[0] as TsirType) : opaque)
  const arity = first.params.length
  const params: TsirType[] = group.every((entry) => entry.params.length === arity)
    ? first.params.map((_, index) => widen(group.map((entry) => entry.params[index] as TsirType)))
    : [{ k: "array", elem: opaque, readonly: false }]
  // The contract is the origin's registry entry's, so every entry of an id carries the same one.
  return { id: first.id, origin: first.origin, params, result: widen(group.map((entry) => entry.result)), throws: first.throws, ...(first.contract === undefined ? {} : { contract: first.contract }) }
}

/** The checker-resolved parameter types of an external's signature at its call
 * (spec 005 §2; T-CHK-08, T-CHK-17): one entry per positional parameter of the
 * RESOLVED signature, so a generic callee's type parameters are already
 * instantiated (`map<U>` at `string[]`). A parameter type the mapper does not
 * take stays `opaque` (as the result does); an optional or defaulted parameter
 * is its `option`. A rest parameter is recorded as one list-typed entry, last
 * (`...xs: T[]`). A TUPLE rest (`...args: [A, B?]`) is the checker's positional
 * view: `getParameterType(signature, rest index)` answers only the FIRST tuple
 * element (observed: `...args: [number, string]` gave `number`, so recording
 * one `array` of it was wrong), so the rest symbol's tuple type is expanded to
 * one entry per element (an optional element is its `option`, a rest element in the tuple a
 * trailing list). Hence `params.length` is the positional arity, not
 * `shape.parameters.length`. The receiver of a member call and a `this`
 * parameter are not parameters of the signature and are not listed here
 * (`extCall.receiver`); a destructured parameter is its one declared type.
 *
 * Rest shapes (T-CHK-18, C09.15), decided with evidence:
 *  - EMPTY tuple rest (`...a: []`): arity 0, NO entry. `tupleElements` answers
 *    `[]` for the empty tuple; it is not the array fallback.
 *  - UNION rest with a tuple member (`...a: [number] | [string, boolean]`,
 *    `[number, string] | number[]`, `([number] & Brand) | [string]`): the
 *    positional arity is not one list (overload-like), and an array member's
 *    element type says nothing of the tuple's positions (the fallback recorded
 *    `array<num>` for `[number, string] | number[]`, narrower than the call). It
 *    is ONE `array` of an `opaque` element, a DELIBERATE over-approximation,
 *    never the first member's list. A union of plain arrays has no tuple member
 *    and takes the array fallback (exact: the element type is the union's).
 *  - INTERSECTION rest (T-CHK-19, C09.16), decided per shape (the table):
 *      | `readonly [A, B]`, `Readonly<Pair>`, an alias, a `T extends [A, B]` at a call | the tuple's positions, exact (`tupleElements` sees through them) |
 *      | `[A, B] & {}`, `[A, B] & [A, B]`                                           | exact: the checker already reduced it to the tuple |
 *      | `[A, B] & {tag: 1}`, `[A, B] & Brand`, `[A, B?] & Brand`, `Pair & Brand`, `[] & Brand` | the ONE tuple member's positions, exact (the object part constrains no position; it was the array fallback `[array<num>]`, narrower) |
 *      | `number[] & {tag: 1}`, `readonly number[]`, `readonly number[] & {tag: 1}` | the array fallback, exact (the element type) |
 *      | `[A, ...B[]] & [A, B]`, `[A, B] & readonly B[]` (two tuples, or a tuple and an array) | REFUSED `TSL-E214` at the call: the members intersect position by position, which this list cannot state |
 *    Every read (the intersection's members, each member's tuple decoding and
 *    its array fact) is made for any rest type, so the lower-panic sweep reaches
 *    it, and a refusal here refuses the declaration that makes the call
 *    (`collectExternals` returns the diagnostic).
 *  - One ID, many ENTRIES (C09.17b): `externalParameters` answers for ONE call.
 *    `oneEntryPerExternal` merges every call of a module by id, widening
 *    (differing positions `opaque`, differing arities one `array<opaque>`).
 *  - VARIADIC-GENERIC rest (`...a: [...T, string]`, `...a: T`): a call's
 *    RESOLVED signature has `T` instantiated, so the rest type is an ordinary
 *    tuple and is expanded exactly (`variadic<[number, number]>` records
 *    `[num, num, str]`). A call that passes the type parameter through (a
 *    spread or an uninstantiated `T`) is not lowered to an `extCall`, so it has
 *    no external. Should a `variadic` tuple element survive in the checker's
 *    answer anyway, it is recorded as a trailing list of `opaque` (its type is
 *    the spread's own array type, not an element), the same explicit
 *    over-approximation.
 *  - A synthesized record, enum or union a parameter maps to (a destructured
 *    parameter, an interface or alias declared in the package) gets the id
 *    `t:<module>#<Name>` of the module the call LIVES in (the owner of the
 *    declaration, by the id grammar: `idModule`/`idName` in `@ts-lean/tsir`),
 *    named from its shape (`RecordAB`). It never embeds the path of the
 *    callee's declaring file nor a directory outside the repository root, so
 *    the same package declaration at any location records the same id. */
function externalParameters(ctx: LowerContext, signature: SignatureRef, at: Node, origin: Origin): TsirType[] | Diagnostic {
  const shape = ctx.adapter.signatureShape(signature)
  const parameters = certain(() => shape.parameters) ?? []
  const count = parameters.length
  const rest = certain(() => shape.rest) ?? false
  const opaque: TsirType = { k: "opaque", origin }
  const mapOf = (type: TypeRef | undefined): TsirType => {
    const mapped = type === undefined ? undefined : mapType(ctx.types, type, at, 0)
    return mapped === undefined || "code" in mapped ? opaque : mapped
  }
  /** The positional members of a tuple type (none for the empty tuple), else `undefined`. */
  const decodeTuple = (type: TypeRef): readonly { readonly kind: TupleElementKind; readonly type: TypeRef }[] | undefined => certain(() => ctx.adapter.tupleElements(type))
  /** A type that is, or intersects, a tuple. */
  const tupleish = (type: TypeRef): boolean => certain(() => ctx.adapter.intersectionParts(type)).some((member) => decodeTuple(member) !== undefined)
  const params: TsirType[] = []
  const pushElements = (elements: readonly { readonly kind: TupleElementKind; readonly type: TypeRef }[]): void => {
    for (const element of elements) {
      // `TupleElementKind` is a tuple element role, not a syntax kind
      const role = element.kind
      if (role === "variadic") {
        // the element's type is the spread's own array type, not an element type
        params.push({ k: "array", elem: opaque, readonly: false })
        continue
      }
      const mapped = mapOf(element.type)
      const trailing = role === "rest"
      // an optional element's checker type already carries `undefined`, so it maps to its `option`
      params.push(trailing ? { k: "array", elem: mapped, readonly: false } : mapped)
    }
  }
  for (let index = 0; index < count; index++) {
    if (rest && index === count - 1) {
      const restSymbol = parameters[index]
      const restType = restSymbol === undefined ? undefined : certain(() => ctx.adapter.typeOfSymbol(restSymbol))
      if (restType !== undefined) {
        // every read is made for any rest type (an array rest too), so each is reached and `certain`
        const unionMembers = certain(() => ctx.adapter.unionParts(restType))
        const members = certain(() => ctx.adapter.intersectionParts(restType))
        const decoded = members.map((member) => decodeTuple(member))
        const memberIsArray = members.map((member) => certain(() => ctx.adapter.typeFacts(member).has("array")))
        const text = certain(() => ctx.adapter.typeText(restType, at))
        const unionHasTuple = unionMembers.map((member) => tupleish(member))
        // a union with a tuple member is not one positional list (the arity differs by member, or a member is a list
        // whose element type says nothing of the tuple's positions): one explicit over-approximation, tested first so
        // that no single type is read as a union
        if (unionMembers.length > 1 && unionHasTuple.some((isTupleMember) => isTupleMember)) {
          params.push({ k: "array", elem: opaque, readonly: false })
          continue
        }
        const tuples = decoded.flatMap((elements, member) => (elements === undefined ? [] : [member]))
        if (tuples.length > 1 || (tuples.length === 1 && members.length > 1 && memberIsArray.some((isArray) => isArray))) {
          // two tuples, or a tuple and an array, intersect position by position: not a list this record can state
          return refuseExpr(ctx, "TSL-E214", at, `a call whose external rest parameter cannot be recorded as one list: it has the type \`${text}\`, an intersection of several tuples or of a tuple and an array`)
        }
        const [only] = tuples
        // a single tuple (bare, readonly, aliased, instantiated, or intersected with an object): its members are the positions
        const elements = only === undefined ? undefined : decoded[only]
        if (elements !== undefined) {
          pushElements(elements)
          continue
        }
      }
      // `getParameterType` at the rest position answers the ELEMENT type of an array rest.
      params.push({ k: "array", elem: mapOf(certain(() => ctx.adapter.parameterType(signature, index))), readonly: false })
      continue
    }
    params.push(mapOf(certain(() => ctx.adapter.parameterType(signature, index))))
  }
  return params
}

// --- helpers ----------------------------------------------------------------

function childNodes(node: Node): Node[] {
  const children: Node[] = []
  node.forEachChild((child) => {
    if (child != null) children.push(child)
  })
  return children
}

function relPath(repoRoot: string, file: { fileName: string }): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return file.fileName.startsWith(root) ? file.fileName.slice(root.length) : file.fileName
}

/** The text options that TypeScript leaves as they are written: `/src` in the first two is a place of whoever reads the source map, and
 * the others are no places at all. */
const AS_WRITTEN: ReadonlySet<string> = new Set(["mapRoot", "sourceRoot", "jsxImportSource", "jsxFactory", "jsxFragmentFactory", "reactNamespace", "ignoreDeprecations"])

/** The absolute `place` from the root: `.` for the root itself, `../out` for a place outside it. TypeScript gives some places by their
 * real path (what a linked package says), so where the root is reached through a link the shorter of both ways counts. */
function fromRoot(place: string, repoRoot: string): string {
  const [given, real] = [repoRoot, realpathSync(repoRoot)].map((root): string => relative(root, place).replaceAll("\\", "/"))
  const up = (way: string): number => way.split("/").filter((part) => part === "..").length
  return (up(real!) < up(given!) ? real! : given!) || "."
}

/**
 * The options as the document has them, the same in every copy of the repository: TypeScript resolves each other option that
 * names a place to an absolute path, and it is written from `repoRoot`. The price: a tsconfig that itself says an absolute path
 * outside the root (`/opt/out`) gives another text in a copy at another depth, since what TypeScript gives for it looks like
 * what it gives for `../out`.
 */
function serializableOptions(options: object, repoRoot: string): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {}
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue
    // `configFilePath` is the checker's ABSOLUTE path to the parsed
    // tsconfig: machine-specific and already carried repo-relative by
    // `project.tsconfig`. Including it made the content hash (and every
    // TSIR golden) differ across checkouts — discovered by the T-P0-17
    // canary, whose pin-vs-pin sanity check failed in a temp worktree.
    if (key === "configFilePath") continue
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      out[key] = typeof value === "string" && isAbsolute(value) && !AS_WRITTEN.has(key) ? fromRoot(value, repoRoot) : value
    }
  }
  return out
}

function uniqueCodes(diagnostics: readonly Diagnostic[]): DiagnosticCode[] {
  return [...new Set(diagnostics.map((d) => d.code as DiagnosticCode))]
}
