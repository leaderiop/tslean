/** Public extraction entry: a tsconfig path in, a validated TSIR program out.
 *
 * The per-declaration census outcomes ride alongside the program so
 * TSL-C1-style counts and refusal codes stay observable. The effect
 * summaries are refined to a call-graph fixpoint and every trust point
 * (`@ts-ignore`/`@ts-expect-error` comments, `any` values, number inputs,
 * casts, non-null assertions) is an explicit assumption (T-P0-10, TSL-S4). */
import { writeFileSync } from "node:fs"
import { CODES, type DiagnosticCode, type LateRefusal } from "./diagnostics.ts"
import { idModule, idName, pushAll } from "@ts-lean/tsir"
import type { Assumption, DeclaredValues, DeclId, Diagnostic, SourceSpan, TsirProgram, TsirTypeDecl } from "@ts-lean/tsir"
import type { LoadedProject } from "./project.ts"
import { classFieldsDefined, importsHelpers } from "./compiler-options.ts"
import { extractProgram as extractProgramInternal, refuseAfterLowering, refuseUnmodelledModuleState, refusedForState, type StatePlaces, type DeclarationOutcome as LoweredOutcome, loaderOfProject, writersNotVerified } from "./lower/module.ts"
import { canLoadUnseen, refusedForLoaders } from "./lower/loads-the-project.ts"
import { unreadCode, unreadCodeAssumptions } from "./lower/unread-code.ts"
import { spanOf } from "./span.ts"
import type { Node, SourceFile } from "./tsapi.ts"
import { builtInAssumptions, builtInWrites, runsOneOf, usersOf, usersOfLacking } from "./lower/changed-built-in.ts"
import type { Writes } from "./lower/built-in-writes.ts"
import type { HandOffReliance } from "./ownership/external.ts"
import { filesAssumption } from "./imported-files.ts"
import { scriptFilesAssumption } from "./script-files.ts"
import { silencedErrorRefusals } from "./silenced-errors.ts"
import { classMembers as classMembersOf, type ClassMembers } from "./class-members.ts"
import { filesOfEffect, installedEffectAssumption, installedEffectsIn, type InstalledEffect } from "./adapters/effect-release.ts"
import { declaredTypesAssumption, declaredTypesIn, filesBelieved, type DeclaredTypes } from "./declared-types.ts"
import { listExactConstantReflection, REALM_SIX, type ExactnessViolation, type RealmReliance } from "./ownership/exact.ts"
import { callersInSource, classesInSource, reachedInSource } from "./ownership/callers.ts"
import { attachOwnershipFacts, ownershipFindings } from "./ownership/integrate.ts"
import { programWritableResults } from "./ownership/local.ts"
import { provisionalBuilderRefusals, rebuildUnionWrites, uncarriedWriteRefusal } from "./lower/receiver-mutation.ts"
import { localTimeReliances, realmAssumptions, REALM_EIGHT, REALM_FIVE, REALM_SEVEN } from "./ownership/realm.ts"
import { libraryObjectReliances } from "./ownership/library-object.ts"
import { caughtOverflows } from "./caught-overflow.ts"
import { asyncAssumptions, otherAsyncFunctions } from "./adapters/async.ts"
import { noPrototypeRefusals, prototypeAssumptions } from "./no-prototype.ts"
import { ownKeyAssumptions, ownKeyRefusals } from "./own-keys.ts"
import { thenAssumptions, thenRefusals } from "./hidden-then.ts"
import { EFFECT_APPLICATIONS, effectAssumptions, schemaInputDomains, type SchemaInputDomain } from "./adapters/effect.ts"
import { libraryRegistry, type LibraryRegistry } from "./registry/index.ts"
import { clockRefusals, refineMutationEffects, refineThrowEffects } from "./effects.ts"
import { callbackArguments } from "./callback-arguments.ts"
import { externalReadRefusals, functionInputAssumptions } from "./external-reads.ts"
import { fileKinds } from "./lower/file-kind.ts"
import { projectCode } from "./lower/project-code.ts"
import { declaredValues } from "./types/declared-values.ts"
import { callableMembers, listedExports, type CallableMembers, type ListedExports } from "./export-names.ts"
import { heldEarlyAssumptions } from "./held-early.ts"
import { typesByLiteral, type TypesByLiteral } from "./types/plain-types.ts"
import { foreignWriteAssumptions } from "./foreign-writes.ts"
import { keyedReadAssumptions } from "./keyed-reads.ts"
import type { KeyedReads } from "./lower/module-init.ts"
import { analyzeThrownTypes, applyThrownTypes } from "./throws.ts"
import { anyAssumptions, numberInputAssumption, resetTrustAssumptionIds, scanAnyTypedValues, scanTsIgnoreComments, type AnyScan, type Declarator, type UnknownNode } from "./trust.ts"
import { predicateAssumptions } from "./type-predicates.ts"
import { annotationsOf, attachSpecAnnotations, collectExactBoundaries, contractsOfDeclarationFiles, type Annotations } from "./specs.ts"
import type { BelievedPlaces, GivenExports } from "./foreign-writes.ts"
import { functionSources } from "./function-sources.ts"

export { refineMutationEffects, refineThrowEffects } from "./effects.ts"
export { anyAssumptions, numberInputAssumption, scanAnyTypedValues, scanTsIgnoreComments } from "./trust.ts"
export type { AnyScan } from "./trust.ts"
export type { ExtractOptions } from "./lower/module.ts"

export interface NumberInputPolicy {
  /** perFunction (default): one `numberInput` assumption per function that
   * has a `number` parameter. off: no number-input assumptions. */
  readonly mode: "perFunction" | "off"
}

export interface DeclarationOutcome {
  readonly decl: string
  readonly status: "extracted" | "refused" | "reexport" | "typeOnly"
  readonly codes: readonly DiagnosticCode[]
  /** Span of the top-level statement the outcome came from (T-P2-08): the
   * only place a refused declaration or a type-only declaration is located,
   * because neither becomes a TSIR node with a span. */
  readonly span?: SourceSpan
  /** The first parameter of the extracted function is the object `this` of a method or an accessor, which the TSIR names
   * `self` like any parameter of that name (T-P6-469). */
  readonly receiver?: true
  /** Of an instance of a generic function, refused or not: the name of that function in the source (T-P6-320). */
  readonly instanceOf?: string
}

/** One declaration's reliance on realm assumption 6 (T-P3-11, spec 007 §6)
 * or 7 (T-P6-846, spec 007 §10, a place that asks a `Date`, a `Map`, a `Set` or the
 * iterator of an `Effect` which the program did not make) or 8 (T-P6-54, a local-time read): the located `realm`
 * assumption `id` its module carries (next to the module-wide `a:realm.6` /
 * `a:realm.7` / `a:realm.8`), so a report names which
 * declarations, and so which theorems about them, are conditional on it. */
export interface RealmRelianceRecord {
  readonly decl: DeclId
  readonly assumption: typeof REALM_FIVE | typeof REALM_SIX | typeof REALM_SEVEN | typeof REALM_EIGHT
  readonly id: Assumption["id"]
  readonly span: SourceSpan
  readonly note: string
}

export interface ExtractResult {
  readonly program: TsirProgram
  readonly outcomes: readonly DeclarationOutcome[]
  /** R-Exact findings (`TSL-E305`, spec 007 §6), each of which refused its
   * declaration (enforced since T-P3-11; T-P3-08 only computed them). Every
   * ownership round's findings are kept. */
  readonly exactnessFindings: readonly ExactnessViolation[]
  /** The declarations of the extracted program that rely on realm
   * assumption 6, sorted by declaration then position (T-P3-11), then those
   * that rely on realm assumption 7, by declaration then position (T-P6-52), then those that rely on realm assumption 8
   * (T-P6-54), likewise. */
  readonly realmReliances: readonly RealmRelianceRecord[]
  /** The declaration files whose types the results believe, all of them (T-P6-554): the entry `a:declared-types.1` names five of a package. Absent: none. */
  readonly declaredTypes?: readonly DeclaredTypes[]
  /** The copies of `effect` whose behaviour the results rely on (T-P6-804), about which the entry `a:installed-effect.1` is. Absent: none. */
  readonly installedEffect?: readonly InstalledEffect[]
  /** The members that hold code of each class that writes some, refused or not (T-P6-320). Absent: none. */
  readonly classMembers?: readonly ClassMembers[]
}

export interface FrontExtractOptions {
  readonly repoRoot: string
  readonly numberInputs?: NumberInputPolicy
  /** Census support (T-P0-13/T-P1-14): lower only the module at this
   * repo-relative path (the project still opens whole, so cross-file
   * symbols resolve). The wrapper MUST forward this — a rewrite once
   * dropped it and every census worker lowered its whole import closure. */
  readonly onlyModule?: string
  /** Census support: observed once the project is open, before lowering
   * (the census reads checker advisories off it). */
  readonly onLoaded?: (project: LoadedProject) => void
  /** The library registry every pass reads (T-P3-17): the lowering, the thrown types, the ownership passes and the spec
   * annotations, and through it the external contracts (`LibraryModelEntry.contract`) R-External judges by. Default: the
   * registry of the discovered area modules (`libraryRegistry`). */
  readonly registry?: LibraryRegistry
  /** TEST ONLY (T-P0-47): keep the declarations TSL-E313/TSL-E314 refuse, for the
   * ownership-pass tests. See `ExtractOptions.keepReceiverMutation`. */
  readonly keepReceiverMutation?: boolean
  /** TEST ONLY (T-P3-08): run the ownership passes but refuse nothing, so the
   * pass unit tests (`ownership-local`, `ownership-params`) analyze the raw
   * lowered IR, which the refusals would otherwise prune. The same pin as
   * `keepReceiverMutation` (`receiver-mutation.test.ts`): no production source
   * sets it. */
  readonly reportOwnershipOnly?: boolean
}

export async function extractProgram(tsconfigPath: string, options: FrontExtractOptions): Promise<ExtractResult> {
  return extract(tsconfigPath, options)
}

/** `onBuilt`: called with the project, still open, when the program is final. */
async function extract(tsconfigPath: string, options: FrontExtractOptions, onBuilt?: (project: LoadedProject, program: TsirProgram) => void, unreadRequires?: Map<DeclId, string>): Promise<ExtractResult> {
  const policy = options.numberInputs ?? { mode: "perFunction" as const }
  const registry = options.registry ?? (await libraryRegistry)
  let exactnessFindings: readonly ExactnessViolation[] = []
  let realmReliances: readonly RealmRelianceRecord[] = []
  let declaredTypes: readonly DeclaredTypes[] = []
  let installedEffect: readonly InstalledEffect[] = []
  let classMembers: readonly ClassMembers[] = []
  let types: readonly string[] | undefined
  let annotations: Annotations = new Map()
  const lowered = await extractProgramInternal(tsconfigPath, {
    repoRoot: options.repoRoot,
    // Census plumbing (T-P0-13): the per-file workers restrict lowering to
    // their assigned module and read checker advisories off the loaded
    // project. DROPPED once by a wrapper rewrite (T-PS-02 merge) — every
    // census worker then lowered its whole import closure and the panic
    // attribution was wrong; hardening.test.ts pins the forwarding.
    onlyModule: options.onlyModule,
    onLoaded: options.onLoaded,
    registry,
    keepReceiverMutation: options.keepReceiverMutation === true,
    annotate: (program, project, outcomes) => {
      types = project.options.types
      // Two declarations never share an id (T-P6-35): a reference, an outcome row or a Lean name would resolve to the
      // wrong one. The lowering guarantees it (the monomorphization plan refuses an instance named like a declaration
      // of its module); this checks it once, before any pass keys a table by id.
      assertUniqueDeclIds(program)
      // The `any` walk of every module, once, before anything else reads the
      // program: a node the checker panicked on refuses the declaration holding
      // it (T-CHK-20) like a lowering refusal, so the passes below never see it.
      const anyScans = scanModules(program, project, options.repoRoot)
      refuseUnanswered(program, outcomes, anyScans)
      // A built-in that the project itself changes (T-P6-490): who uses it is refused first, so what follows takes it for code that the
      // model does not run.
      const inputs = { adapter: project.adapter, program: project.program, sourceFiles: project.sourceFiles, repoRoot: options.repoRoot }
      const builtIns = builtInWrites(inputs)
      const placesOf = ({ changes, receiving: at, loading }: Pick<Writes, "changes" | "receiving" | "loading">): StatePlaces => ({ foreign: at.length === 0 ? undefined : { at, isRunBy: runsOneOf(inputs, changes) }, loading })
      refuseAfterLowering(program, outcomes, usersOf(program, inputs, builtIns.changes).map((use) => ({ ...use, code: "TSL-E244" as const })))
      // And who uses one that Node 22 does not have (T-P6-830).
      refuseAfterLowering(program, outcomes, usersOfLacking(program, inputs, outcomes.flatMap(({ decl, status, span }) => (status === "refused" && span !== undefined ? [{ decl, span }] : []))).map((use) => ({ ...use, code: "TSL-E255" as const })))
      // Before any pass that believes the types: what is said of a call, and of a function that is handed on, rests on them (T-P6-762).
      refuseAfterLowering(program, outcomes, silencedErrorRefusals(project, program, outcomes, options.repoRoot))
      refineThrowEffects(program)
      // Parameter mutation through callees (T-P0-40): one program-wide fixpoint.
      refineMutationEffects(program)
      // Thrown types (T-P0-18): a refused function is removed from its module;
      // its outcome, its users (TSL-E217) and its diagnostic's span go through
      // the same post-lowering refusal as the ownership passes (T-P3-08: the
      // diagnostic used to carry a placeholder span and the outcome stayed
      // `extracted`).
      const spans = new Map(program.modules.flatMap((m) => m.functions.map((fn) => [fn.id as string, fn.span] as const)))
      const analysis = analyzeThrownTypes(program, registry)
      const { refused } = applyThrownTypes(program, analysis)
      refuseAfterLowering(
        program,
        outcomes,
        refused.map((r) => ({ decl: r.decl, code: r.code, message: r.message, ...(spans.has(r.decl) ? { span: spans.get(r.decl) as SourceSpan } : {}) })),
      )
      // A user call's result is a local builder's fresh storage only when the callee returns fresh, unshared values
      // (T-P6-75, spec 007 §4a): the lowering admitted such builders provisionally, one declaration at a time; the
      // whole program's fact re-judges them here, before any pass reads the program as final.
      // (TEST ONLY `keepReceiverMutation` keeps every declaration `TSL-E313` would refuse, these included.)
      if (options.keepReceiverMutation !== true) refuseAfterLowering(program, outcomes, provisionalRefusals(program))
      // A field write no other name observes is carried only into one known record (T-P6-296): the lowering admitted it by its
      // names alone, and the declarations of the whole program say what its local is.
      if (options.keepReceiverMutation !== true) refuseAfterLowering(program, outcomes, uncarriedWriteRefusals(program))
      // Clock reads (H-18, T-P6-60): each is one fresh value of the run, so one where a place of the program can run twice, or
      // where no clock reaches, is refused. Judged on the program before the ownership refusals, which only remove
      // declarations: a use of a reader removed later is refused anyway (`TSL-E217`).
      refuseAfterLowering(program, outcomes, clockRefusals(program).map((r) => ({ decl: r.decl, code: "TSL-E214", message: `line ${r.span.line}: ${r.message}`, span: r.span })))
      // An object without a prototype that the program makes and could ask `k in v` (T-P6-421), judged on the same program.
      refuseAfterLowering(program, outcomes, noPrototypeRefusals(program))
      // A list with further own keys that the program makes and could ask for its keys (T-P6-839).
      refuseAfterLowering(program, outcomes, ownKeyRefusals(program))
      // A member `then` that the program makes, and Node calls when an async function gives the object back (T-P6-844).
      const thenMethods = outcomes.filter(({ decl }) => decl.endsWith(".then"))
      refuseAfterLowering(program, outcomes, thenRefusals(program, thenMethods, (accepted) => otherAsyncFunctions(projectCode(project.sourceFiles), accepted, options.repoRoot)))
      // The declared exact boundaries (`//@ exact <param>`, T-P3-11) feed
      // R-Exact, so they are scanned before the passes run.
      const files = new Map(project.sourceFiles.map((file) => [relPathOf(options.repoRoot, file.fileName), file]))
      annotations = annotationsOf(program, (path) => files.get(path))
      const boundaries = collectExactBoundaries(program, annotations)
      // The ownership passes (T-P3-08, spec 007): refusing a declaration can
      // change another's verdict (a call site disappears), so to a fixpoint;
      // the set of functions only shrinks.
      // Every round's R-Exact findings are kept (each refuses its declaration,
      // so the next round no longer sees it); the reliances on realm
      // assumption 6 are the last round's, i.e. the final program's.
      const exactness = new Map<string, ExactnessViolation>()
      let reliances: readonly RealmReliance[] = []
      // Then (T-P2-56) what code the model does not run can write: every
      // refused initializer and function is such code, so this runs once the
      // lowering, thrown-type and ownership refusals are in, and the
      // ownership passes run again over what is left.
      let keyedReads: KeyedReads | undefined
      let runsText: readonly Node[] = []
      // The declarations that rest on the type of a value (T-P6-560), with the places of those values.
      const believed = new Map<string, BelievedPlaces>()
      const givenExports = new Map<string, GivenExports>()
      // Who can call a function (D-30), read off the source: a refused declaration's calls are no longer in the program.
      const callers = callersInSource(files, options.repoRoot)
      let handOffs: readonly HandOffReliance[] = []
      for (;;) {
        const findings = ownershipFindings(program, { registry, exactParamNames: boundaries.paramNames, callers })
        for (const f of findings.exactness) exactness.set(`${f.decl}\u0000${f.message}`, f)
        reliances = findings.reliances
        handOffs = findings.handOffs
        if (options.reportOwnershipOnly === true) break
        if (findings.refusals.length > 0) {
          refuseAfterLowering(program, outcomes, findings.refusals)
          continue
        }
        // An external whose result its operands do not fix (T-P6-89): refused once the ownership rules have judged the
        // hand-off (a finding there is the older cause and keeps its code), and before the module-state scan, for which a
        // refused declaration is code the model does not run.
        const externalReads = externalReadRefusals(program, registry)
        if (externalReads.length > 0) {
          refuseAfterLowering(program, outcomes, externalReads)
          continue
        }
        // A function of the program that takes a rest list, at a place that hides it (T-P6-303).
        const { refused: restHidden } = callbackArguments(program, functionSources(program, EFFECT_APPLICATIONS))
        if (restHidden.length > 0) {
          refuseAfterLowering(program, outcomes, restHidden)
          continue
        }
        // Again until nothing falls: a declaration that falls with the state it reads was modelled in the belief that this state holds
        // what its type says, and can write anything that its code can (T-P6-560).
        const moduleState = refuseUnmodelledModuleState(program, project, outcomes, options.repoRoot, believed, givenExports, placesOf(builtIns))
        keyedReads = moduleState.reads
        runsText = moduleState.builds
        if (moduleState.refused > 0) continue
        // The state that JavaScript behind a declaration of the project gets at, because it loads the file that holds it (T-P6-673).
        const loaded = refusedForLoaders(program, project, options.repoRoot, (at) => refusedForState(program, project, outcomes, options.repoRoot, { ...placesOf(builtIns), loading: [at] }))
        if (loaded.length === 0) break
        refuseAfterLowering(program, outcomes, loaded)
      }
      exactnessFindings = [...exactness.values()].sort((a, b) => a.decl.localeCompare(b.decl) || a.message.localeCompare(b.message))
      // `Object.keys`/`values`/`entries` of an exact module constant become the list they return, computed from its
      // literal (T-P6-24): on the final program, so the constant and R-Exact's judgement of it are the ones that stand.
      if (options.reportOwnershipOnly !== true) listExactConstantReflection(program)
      attachOwnershipFacts(program)
      // A field write on a union local becomes the rebuild of the variant it holds (T-P6-296): last, since every pass above
      // judges the write as the source makes it, in place.
      if (options.reportOwnershipOnly !== true) rebuildUnionFieldWrites(program)
      resetTrustAssumptionIds()
      annotateTrust(program, project, options.repoRoot, policy, anyScans)
      // Spec 007 §10: every report states the realm assumptions verbatim; they
      // ride on every module (T-P3-06 built them, this wires them). Then the
      // per-declaration reliances on the sixth (T-P3-11): one located `realm`
      // assumption `a:realm.6.<name>.<n>` each, and the declared exact
      // boundaries of the functions that survived.
      const surviving = new Set(program.modules.flatMap((m) => [...m.functions.map((f) => f.id as string), ...m.constants.map((c) => c.id as string)]))
      const records: RealmRelianceRecord[] = []
      const counters = new Map<string, number>()
      for (const reliance of reliances) {
        if (!surviving.has(reliance.decl)) continue
        const n = (counters.get(reliance.decl) ?? 0) + 1
        counters.set(reliance.decl, n)
        const name = idName(reliance.decl)
        records.push({ decl: reliance.decl, assumption: REALM_SIX, id: `${REALM_SIX}.${name}.${n}` as Assumption["id"], span: reliance.span, note: reliance.note })
      }
      // The per-call reliances on the seventh (T-P6-52): one located `a:realm.7.<name>.<n>` per use of a `Date`, a `Map`, a `Set` or an
      // `Effect` that the program did not make (T-P6-846), read off the final program (every declaration in it survived).
      const sevens = libraryObjectReliances(program, EFFECT_APPLICATIONS).sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : a.span.start - b.span.start))
      const sevenCounters = new Map<string, number>()
      for (const reliance of sevens) {
        const n = (sevenCounters.get(reliance.decl) ?? 0) + 1
        sevenCounters.set(reliance.decl, n)
        records.push({ decl: reliance.decl, assumption: REALM_SEVEN, id: `${REALM_SEVEN}.${idName(reliance.decl)}.${n}` as Assumption["id"], span: reliance.span, note: reliance.note })
      }
      // The per-call reliances on the eighth (T-P6-54): one located `a:realm.8.<name>.<n>` per local-time read (a local
      // getter, `getTimezoneOffset`, a local setter), whatever its receiver, read off the final program.
      const eights = localTimeReliances(program).sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : a.span.start - b.span.start))
      const eightCounters = new Map<string, number>()
      for (const reliance of eights) {
        const n = (eightCounters.get(reliance.decl) ?? 0) + 1
        eightCounters.set(reliance.decl, n)
        records.push({ decl: reliance.decl, assumption: REALM_EIGHT, id: `${REALM_EIGHT}.${idName(reliance.decl)}.${n}` as Assumption["id"], span: reliance.span, note: reliance.note })
      }
      // The reliances on the fifth (T-P6-312): one located `a:realm.5.<name>.<n>` per `try` that can answer for a full stack.
      const fiveCounters = new Map<string, number>()
      for (const { decl, span, note } of caughtOverflows(program, functionSources(program, EFFECT_APPLICATIONS))) {
        const n = (fiveCounters.get(decl) ?? 0) + 1
        fiveCounters.set(decl, n)
        records.push({ decl, assumption: REALM_FIVE, id: `${REALM_FIVE}.${idName(decl)}.${n}` as Assumption["id"], span, note })
      }
      realmReliances = records
      // Every call of a function the program is given (T-P6-91, EL-COMP-013 §3): it is assumed to answer equal calls
      // equally, one located assumption each, read off the final program. One that hands the function a value it could write also
      // states that it does not (D-30, EL-COMP-007 §9).
      const functionInputs = functionInputAssumptions(program, EFFECT_APPLICATIONS, handOffs)
      // Every value read after code the program does not show has run, and every module constant such code can write (T-P6-302).
      const byName = reachedInSource(files, options.repoRoot)
      const foreignWrites = foreignWriteAssumptions(program, EFFECT_APPLICATIONS, byName, () => writersNotVerified(program, project, outcomes, options.repoRoot), classesInSource(files, options.repoRoot, classFieldsDefined(project.program) === true), new Set(outcomes.flatMap((o) => (o.receiver === true ? [o.decl] : []))), believed, givenExports)
      // Every value from outside that an `in` of an `unknown` value can ask: its prototype (T-P6-421).
      const prototypes = prototypeAssumptions(program)
      // And every one whose own keys are asked (T-P6-839).
      const ownKeys = ownKeyAssumptions(program)
      // And every one that an async function can give back (T-P6-844).
      const hiddenThen = thenAssumptions(program, thenMethods)
      // Every use of a constructor that a package of the project was given, and of what a write changes whose target the source does not show (T-P6-490).
      const { unshown } = builtIns
      const stateful = unshown.receiving.length === 0 && unshown.loading.length === 0 ? [] : refusedForState(program, project, outcomes, options.repoRoot, placesOf(unshown))
      const ofBuiltIns = builtInAssumptions(program, inputs, builtIns, new Set(stateful.map(({ decl }) => decl)))
      // Every function that can run before a value it reads is there (T-P6-640).
      const early = heldEarlyAssumptions(program, outcomes, project, options.repoRoot, () => loaderOfProject(program, project, outcomes, options.repoRoot))
      // The declaration files whose types a result believes (T-P6-554).
      const stating = filesBelieved(files, project, outcomes)
      declaredTypes = declaredTypesIn(project.adapter, stating.files, options.repoRoot)
      // The copies of Effect that the rows rely on (T-P6-804).
      const ofEffect = filesOfEffect(project.adapter, stating.named)
      installedEffect = installedEffectsIn(project, ofEffect)
      const usingEffect = stating.leadingTo(ofEffect)
      classMembers = classMembersOf(files, outcomes)
      // Every claim that rests on module state, where the program reaches code that nobody read (T-P6-521).
      const unread = [...unreadCode(project.adapter, project.sourceFiles, importsHelpers(project.program)), ...runsText.map((at) => ({ what: "a text that is run as code, a file that is loaded while the program runs, or a part of Node that can do it", at }))]
      // Code that can load what nobody sees can change the order in which the files run (T-P6-847).
      const unseen = runsText.length > 0 || (unread.length > 0 && canLoadUnseen(project)) ? new Set(runsText.map((at) => (at.getSourceFile() as SourceFile).fileName.toLowerCase())) : undefined
      const underUnread = unread.length === 0 ? [] : refusedForState(program, project, outcomes, options.repoRoot, { ...placesOf(builtIns), loading: unread.map(({ at }) => at), unseen })
      // A function that reads a value of its module is one of them too: a file that is loaded early can call it before the value is there.
      const named = (held: ReadonlyMap<string, readonly Assumption[]>): readonly string[] => [...held].flatMap(([path, all]) => all.map(({ id }) => `v:${path}#${/^a:held-early\.(.*)\.1$/.exec(id)![1]}`))
      const known = new Set(named(early))
      const late = unseen !== undefined ? named(heldEarlyAssumptions(program, outcomes, project, options.repoRoot, () => undefined, unseen)).filter((decl) => !known.has(decl)) : []
      const ofUnread = unreadCodeAssumptions(program, unread.map(({ what, at }) => ({ what, at: spanOf(at, at.getSourceFile() as SourceFile, options.repoRoot) })), new Set([...underUnread.map(({ decl }) => decl as string), ...late]))
      for (const module of program.modules) {
        const span: SourceSpan = { file: module.path, start: 0, end: 0, line: 1, column: 1 }
        const own = (id: string): boolean => idModule(id) === module.path
        const assumptions = module.assumptions as unknown as Assumption[]
        pushAll(assumptions, realmAssumptions(span))
        if (project.filesNote !== undefined) assumptions.push(filesAssumption(project.filesNote, span))
        const alone = scriptFilesAssumption(project.scripts, unshown.loading, span)
        if (alone !== undefined) assumptions.push(alone)
        const stated = declaredTypesAssumption(declaredTypes, span)
        if (stated !== undefined) assumptions.push(stated)
        if (usingEffect.has(module.path)) assumptions.push(installedEffectAssumption(span))
        pushAll(assumptions, records.filter((r) => own(r.decl)).map((r): Assumption => ({ id: r.id, k: "realm", span: r.span, note: r.note })))
        // Every surviving async function: no concurrent interleaving is modelled (T-P5-05, realm assumption 4, located).
        pushAll(assumptions, asyncAssumptions(module))
        // Every surviving declaration that builds or returns an Effect computation: sequential semantics only
        // (T-P5-17, EL-COMP-011 §7, located).
        pushAll(assumptions, effectAssumptions(module))
        pushAll(assumptions, functionInputs.get(module.path) ?? [])
        pushAll(assumptions, foreignWrites.get(module.path) ?? [])
        pushAll(assumptions, prototypes.get(module.path) ?? [])
        pushAll(assumptions, ownKeys.get(module.path) ?? [])
        pushAll(assumptions, hiddenThen.get(module.path) ?? [])
        pushAll(assumptions, early.get(module.path) ?? [])
        pushAll(assumptions, keyedReadAssumptions(module, keyedReads))
        pushAll(assumptions, ofBuiltIns.filter((assumption) => assumption.span.file === module.path))
        pushAll(assumptions, ofUnread.filter((assumption) => assumption.span.file === module.path))
        pushAll(assumptions, module.functions.flatMap((fn) => boundaries.assumptions.get(fn.id) ?? []))
      }
      pushAll(program.diagnostics as unknown as Diagnostic[], boundaries.diagnostics)
      if (options.onlyModule === undefined) pushAll(program.diagnostics as unknown as Diagnostic[], contractsOfDeclarationFiles(files))
      onBuilt?.(project, program)
    },
  })
  // T-PS-12: `//@ requires` / `//@ ensures` reach TsirFunction.specs (one
  // extra project pass, only when some module carries an annotation).
  return attachSpecAnnotations(
    { ...lowered, outcomes: lowered.outcomes as readonly LoweredOutcome[], exactnessFindings, realmReliances, ...(declaredTypes.length === 0 ? {} : { declaredTypes }), ...(installedEffect.length === 0 ? {} : { installedEffect }), ...(classMembers.length === 0 ? {} : { classMembers }) },
    annotations,
    tsconfigPath,
    options.repoRoot,
    registry,
    types,
    unreadRequires,
  )
}

/** The declarations whose local builder the lowering admitted on its provisional reading of a user call's result and the
 * program's fact (a fresh result the caller can still write, T-P6-75, T-P6-294) does not: each is
 * refused `TSL-E313` at the first such call. A callee refused at extraction is not in the program, so it contributes no
 * fact (its callers are refused `TSL-E217` in any case). */
function provisionalRefusals(program: TsirProgram): LateRefusal[] {
  const writable = programWritableResults(program)
  const refusals: LateRefusal[] = []
  for (const module of program.modules) {
    for (const fn of module.functions) {
      const refused = provisionalBuilderRefusals(fn.body, new Set(fn.params.map((p) => String(p.id))), writable)
      if (refused !== undefined) refusals.push({ decl: fn.id, code: "TSL-E313", message: refused.message, span: refused.span })
    }
  }
  return refusals
}

/** The type declarations of every module of the program, by id. */
const typeDeclarationsOf = (program: TsirProgram): ReadonlyMap<string, TsirTypeDecl> => new Map(program.modules.flatMap((m) => m.types.map((t) => [t.id as string, t] as const)))

/** The declarations that hold a field write the emission does not carry (T-P6-296): each is refused `TSL-E314` at the first one. */
function uncarriedWriteRefusals(program: TsirProgram): LateRefusal[] {
  const decls = typeDeclarationsOf(program)
  return program.modules.flatMap((module) =>
    [...module.functions.map((fn) => ({ id: fn.id, root: fn.body })), ...module.constants.map((constant) => ({ id: constant.id, root: constant.value }))].flatMap(({ id, root }) => {
      const refused = uncarriedWriteRefusal(root, decls)
      return refused === undefined ? [] : [{ decl: id, code: "TSL-E314" as const, message: refused.message, span: refused.span }]
    }),
  )
}

/** Makes every field write on a union local of the final program the rebuild of the record it holds (`rebuildUnionWrites`, T-P6-296). */
function rebuildUnionFieldWrites(program: TsirProgram): void {
  const decls = typeDeclarationsOf(program)
  for (const module of program.modules) {
    for (const fn of module.functions) rebuildUnionWrites(fn.body, decls)
    for (const constant of module.constants) rebuildUnionWrites(constant.value, decls)
  }
}

/** Internal error unless the program's declaration ids are unique (T-P6-35): every function and constant id across
 * the whole program (a `DeclId` names one declaration of one module), and every type id within its module's table (a
 * module may list a type it imports, so the same type id may appear in two modules). */
export function assertUniqueDeclIds(program: TsirProgram): void {
  const values = new Set<string>()
  for (const module of program.modules) {
    for (const decl of [...module.functions, ...module.constants]) {
      if (values.has(decl.id)) throw new Error(`ts-lean/front: internal error: the declaration id ${decl.id} names two declarations (T-P6-35)`)
      values.add(decl.id)
    }
    const types = new Set<string>()
    for (const decl of module.types) {
      if (types.has(decl.id)) throw new Error(`ts-lean/front: internal error: the type id ${decl.id} names two declarations of ${module.path} (T-P6-35)`)
      types.add(decl.id)
    }
  }
}

/** The loader refusals (the `loader` block of spec 008) a result carries: a project the loader refused and could not
 * extract (TSL-E003 unopened, TSL-E005 outside the repository root) is a program with no modules and the located
 * diagnostic. A caller that must not proceed past a refused project (the CLI's `extractTypeValid`) reads them here. */
export function loaderRefusals(result: ExtractResult): readonly Diagnostic[] {
  return result.program.diagnostics.filter((d) => (CODES as Record<string, { readonly block: string }>)[d.code]?.block === "loader")
}

/** The project is not type-valid (ADR-EL-006, INV-EL-010): every error-category TypeScript diagnostic is `TSL-E001`, a
 * project without `strict` is `TSL-E002`, and a project the loader could not open for extraction is `TSL-E003` or
 * `TSL-E005`. Thrown by {@link extractTypeValid} before any declaration is lowered (the CLI maps it to its
 * `ProjectRefused`, T-PIPE-07). */
export class ProjectErrors extends Error {
  readonly errors: readonly { readonly code: string; readonly message: string; readonly span: SourceSpan }[]

  constructor(errors: readonly { readonly code: string; readonly message: string; readonly span: SourceSpan }[]) {
    super(`project refused: ${errors.map((e) => `${e.span.file}:${e.span.line}:${e.span.column}: ${e.code} ${e.message}`).join("; ")}`)
    this.name = "ProjectErrors"
    this.errors = errors
  }
}

/** The type-validity check of {@link extractTypeValid}, as an `onLoaded` observer: throws {@link ProjectErrors} when the
 * loaded project carries a project error. For the callers that need the lowering's internal door (its TEST-ONLY
 * effect-computation option, which the public door deliberately does not expose) and must still refuse an ill-typed
 * project before lowering. */
export function assertTypeValid(project: LoadedProject): void {
  if (project.errors.length > 0) throw new ProjectErrors(project.errors.map((e) => ({ code: e.code, message: e.message, span: e.span })))
}

interface WithSchemaDomains extends TypesByLiteral {
  /** What the declared types have where the TSIR has a wider type (T-P6-678). */
  readonly declaredValues: DeclaredValues
  /** The functions with a `requires` in the source that the TSIR does not have, for the reason that a diagnostic gives. Nobody knows which inputs
   * their author allows (T-P6-678). With what says so: an annotation, or a comment (T-P6-697). */
  readonly unreadRequires: ReadonlyMap<DeclId, string>
  readonly listedExports: ListedExports
  readonly callableMembers: CallableMembers
  readonly schemaDomains: readonly SchemaInputDomain[]
  /** The files of the program that TypeScript does not take for ES modules, or not surely (EL-COMP-005 §2.1), sorted (T-P6-626). Absent: none. */
  readonly notEs?: readonly string[]
}

/** {@link extractProgram} that refuses an ill-typed project before lowering anything: the type-valid door
 * (T-PIPE-07, C07.11). Type validity is the caller's job on `extractProgram`; every caller outside this package
 * extracts through here (the CLI wraps it in `pipeline/extract.ts#extractTypeValid`, and `check-extract-callers`
 * fails a new caller of the untyped door). Throws {@link ProjectErrors}; `options.onLoaded` still runs, after the
 * check. With `schemaDomains` the result also has the candidate schema input domains, the names in the module's export lists and the types whose objects are plain, read
 * from the same opened project. */
export async function extractTypeValid(tsconfigPath: string, options: FrontExtractOptions & { readonly schemaDomains: true }): Promise<ExtractResult & WithSchemaDomains>
export async function extractTypeValid(tsconfigPath: string, options: FrontExtractOptions): Promise<ExtractResult>
export async function extractTypeValid(tsconfigPath: string, options: FrontExtractOptions & { readonly schemaDomains?: true }): Promise<ExtractResult & Partial<WithSchemaDomains>> {
  let schemaDomains: readonly SchemaInputDomain[] = []
  let listed: ListedExports = new Map()
  let callable: CallableMembers = new Map()
  let declared: DeclaredValues = new Map()
  const unreadRequires = new Map<DeclId, string>()
  let byLiteral: TypesByLiteral = { plainTypes: new Set(), openTypes: new Set(), classTypes: new Set() }
  let notEs: readonly string[] = []
  const result = await extract(tsconfigPath, {
    ...options,
    onLoaded: (project) => {
      assertTypeValid(project)
      // The recognizer and the list of the exports read syntax only.
      if (options.schemaDomains === true) {
        schemaDomains = schemaInputDomains(project.sourceFiles, options.repoRoot)
        const pathOf = (file: LoadedProject["sourceFiles"][number]): string => relPathOf(options.repoRoot, file.fileName)
        const kindOf = fileKinds(project.program.getCompilerOptions().module)
        notEs = projectCode(project.sourceFiles).filter((file) => kindOf(file) !== "es").map((file) => pathOf(file)).sort()
        listed = listedExports(project.sourceFiles, pathOf)
        callable = callableMembers(project.adapter, project.sourceFiles, pathOf)
      }
      options.onLoaded?.(project)
    },
  }, options.schemaDomains === true ? (project, program) => {
    byLiteral = typesByLiteral(project.adapter)
    declared = declaredValues(project.adapter, program)
  } : undefined, unreadRequires)
  // A project the loader could not open (a source file or the tsconfig outside the root, TSL-E005; an unopened
  // project, TSL-E003) comes back as a program with no modules and the located refusal.
  const refusals = loaderRefusals(result)
  if (refusals.length > 0) throw new ProjectErrors(refusals.map((d) => ({ code: d.code, message: d.message, span: d.span })))
  return options.schemaDomains === true ? { ...result, schemaDomains, listedExports: listed, callableMembers: callable, declaredValues: declared, unreadRequires, ...byLiteral, ...(notEs.length === 0 ? {} : { notEs }) } : result
}

/** The `any` walk of every module of the program (by module path). */
function scanModules(program: TsirProgram, project: LoadedProject, repoRoot: string): Map<string, AnyScan> {
  const filesByPath = new Map(project.sourceFiles.map((file) => [relPathOf(repoRoot, file.fileName), file]))
  const scans = new Map<string, AnyScan>()
  for (const module of program.modules) {
    const file = filesByPath.get(module.path)
    if (file !== undefined) scans.set(module.path, scanAnyTypedValues(file, project.adapter, repoRoot))
  }
  return scans
}

/** A node whose type the checker could not answer is an unknown, never "no
 * `any`": every declaration that holds one is refused `TSL-E241` (T-CHK-20).
 * A declaration is held by an unknown when its span contains the node's: the
 * extracted functions and constants (what gets pruned), and any extracted
 * outcome whose statement contains it (so a shape without a function of its own
 * is still not reported extracted). The declarations of one top-level variable
 * statement all carry the statement's span, so an unknown inside one of its
 * declarators holds only the declarations of that declarator: its name, or an
 * instance of it (`name__<key>`, a generic arrow; see `ownsDeclaration` for a
 * sibling whose name extends it); a sibling declarator is not collateral
 * (T-CHK-37). */
function refuseUnanswered(program: TsirProgram, outcomes: LoweredOutcome[], scans: ReadonlyMap<string, AnyScan>): void {
  const refusals: LateRefusal[] = []
  const holds = (decl: string, outer: SourceSpan, inner: UnknownNode): boolean =>
    outer.file === inner.file && outer.start <= inner.start && inner.end <= outer.end && (inner.declarator === undefined || ownsDeclaration(inner.declarator, idName(decl)))
  for (const module of program.modules) {
    const unknowns = scans.get(module.path)?.unknowns ?? []
    if (unknowns.length === 0) continue
    const holders = new Map<string, SourceSpan>()
    for (const fn of module.functions) holders.set(fn.id as string, fn.span)
    for (const constant of module.constants) holders.set(constant.id as string, constant.span)
    for (const outcome of outcomes) {
      if (outcome.status === "extracted" && outcome.span !== undefined && outcome.span.file === module.path) holders.set(outcome.decl, outcome.span)
    }
    for (const [decl, span] of holders) {
      const held = unknowns.find((unknown) => holds(decl, span, unknown))
      if (held === undefined) continue
      refusals.push({ decl, code: "TSL-E241", message: `the checker could not answer the type of a value at line ${held.line} of ${idModule(decl)}, so ${idName(decl)} is not trusted as free of \`any\` values`, span })
    }
  }
  refuseAfterLowering(program, outcomes, refusals)
}

/** Whether a declaration named `declaration` comes from `declarator` (a binding pattern, name undefined, yields no
 * extracted declaration): its own name, or a monomorphic instance of it (`name__<key>`). The owner is the LONGEST
 * declarator name of the statement the declaration equals or extends by `__`, so a sibling whose name extends another's
 * (`g` and `g__x`) is its own declarator, not an instance of `g`. This is exact: an instance key starts with a type
 * encoding (`num`, `lit(…)`, `ref(…)`, …) and joins its parts with a single `_`, so an instance of `g` never extends
 * a sibling `g__x` by `__`, and an instance named exactly like a sibling would already be a duplicate declaration id. */
function ownsDeclaration(declarator: Declarator, declaration: string): boolean {
  if (declarator.name === undefined) return false
  const owner = declarator.names
    .filter((name) => declaration === name || declaration.startsWith(`${name}__`))
    .reduce<string | undefined>((longest, name) => (longest === undefined || name.length > longest.length ? name : longest), undefined)
  return owner === declarator.name
}

/** Attach trust assumptions per module: ts-ignore comment scans, `any`-typed
 * values, and the number-input policy for functions with `number` params. */
function annotateTrust(
  program: TsirProgram,
  project: LoadedProject,
  repoRoot: string,
  policy: NumberInputPolicy,
  anyScans: ReadonlyMap<string, AnyScan>,
): void {
  const filesByPath = new Map(project.sourceFiles.map((file) => [relPathOf(repoRoot, file.fileName), file]))
  const extracted = new Map<string, SourceSpan[]>()
  for (const { functions, constants } of program.modules) {
    for (const { span } of [...functions, ...constants]) {
      const spans = extracted.get(span.file)
      if (spans === undefined) extracted.set(span.file, [span])
      else spans.push(span)
    }
  }
  for (const module of program.modules) {
    const file = filesByPath.get(module.path)
    if (file === undefined) continue
    const trust: Assumption[] = [
      ...scanTsIgnoreComments(file, project.adapter, repoRoot),
      ...anyAssumptions(anyScans.get(module.path) ?? { anyValues: [], unknowns: [] }),
      ...predicateAssumptions(file, project.adapter, repoRoot, extracted),
    ]
    for (const fn of module.functions) {
      const numberInput = numberInputAssumption(
        fn.name,
        fn.params.map((p) => p.type),
        fn.span,
        policy,
      )
      if (numberInput !== null) trust.push(numberInput)
    }
    pushAll(module.assumptions as unknown as Assumption[], trust)
  }
}

function relPathOf(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}
