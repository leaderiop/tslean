import { idName, pushAll } from "@ts-lean/tsir"
import type { ModuleSourceMap, SourceMapEntry } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import type { GoldenManifest } from "../corpus.ts"
import { judgeTheorem, notPassed } from "../claims.ts"
import type { TheoremEvidence } from "../claims.ts"
import { FolderChanges, LeanToolchainError, LeanToolchainTimeout, NotCarried, giveUpKeptLibrary, withoutHash } from "../lean/index.ts"
import { buildStore, giveUpStore, walledBuilds } from "../lean/walled-build.ts"
import type { WalledBuilds } from "../lean/walled-build.ts"
import { FORBIDDEN_EXTENSIONS, compiledJudge, withJudge, auditAndIntrospect, auditLibrary, auditedLibraries, alteredModules, changedFiles, formatAuditFinding, introspect, mayBeMissing, misplacedModules, saidOfNothing, withFindings, workspaceMarks } from "../lean/judge.ts"
import { notCopied } from "../lean/package-copy.ts"
import type { LeanInspection, LeanRun, LeanToolchain, Theirs, Wall } from "../lean/index.ts"
import type { FileMarks, AuditFinding, IntrospectedTheorem, Introspection, IntrospectionFailure, IntrospectionRequest, LeanAudit, Verdict } from "../lean/judge.ts"
import { join } from "node:path"
import { byString, declarationsBehind, gaveUpIn, indexMaps, lakeFailures, locateLean, namedExactly, relative, toPosix, tsPath, typesByShape, unknownNames } from "./locate.ts"
import type { SourceIndex } from "./locate.ts"
import { moduleBuilds, moduleBuildsDetail } from "./module-builds.ts"
import type { ModuleBuild } from "./module-builds.ts"
import { onlyOf, runSteps, step } from "./steps.ts"
import type { ReportFailure, StepOutcome, StepPlan } from "./steps.ts"
import type { ExtractedTsir, ForeignProofs, TranslatedLean, VerifyTarget } from "./target.ts"

/** The verify pipeline (T-PIPE-04, D-07 Decision 3/4): steps 1-5 on a
 * {@link VerifyTarget}, once, whatever the target. It returns EVIDENCE: what
 * each step did and what the Lean environment said. It decides no claim level
 * (D-08 / T-CLAIM-02): the report assembler turns evidence into the report. */

export const EMPTY_MANIFEST: GoldenManifest = { goldenVersion: "", schemaVersion: "", source: "", scope: "", modules: [], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] }

/** The words of a source that leave something unproved, as an axiom that Lean then names (`source-scan.ts`). */
const AXIOM_WORDS: ReadonlySet<string> = new Set(["axiom", "sorry", "admit", "native_decide"].map((word) => `forbidden Lean token ${JSON.stringify(word)}`))

/** What the level of each theorem of `intro` is judged by. */
export function evidenceIn(intro: Pick<Introspection, "kernel" | "decls">, index: SourceIndex, trusted: boolean): (t: IntrospectedTheorem) => TheoremEvidence {
  // The names of no declaration that each declaration rests on.
  const below = new Map(intro.decls.flatMap((d) => {
    const names = unknownNames(index, d.deps ?? [])
    const id = namedExactly(index, d.lean)?.tsirId
    return id === undefined || names.length === 0 ? [] : [[id, names] as const]
  }))
  const types = typesByShape(index, intro.decls)
  return (t) => evidenceOf(t, intro, index, trusted, declarationsBehind(index, types, t.about).flatMap((e) => below.get(e.tsirId) ?? []))
}

function evidenceOf(t: IntrospectedTheorem, intro: Pick<Introspection, "kernel">, index: SourceIndex, trusted: boolean, below: readonly string[]): TheoremEvidence {
  const unknown = [...new Set([...unknownNames(index, t.about), ...below])].sort(byString)
  const unread = t.followed?.map((lean) => namedExactly(index, lean)?.tsirId ?? lean).sort(byString)
  return { name: t.name, kernelChecked: intro.kernel.ok, axioms: t.axioms, ...(trusted ? { buildTrusted: true } : {}), ...(unread === undefined ? {} : { unread }), ...(unknown.length === 0 ? {} : { unknown }) }
}

export interface VerifyEvidence {
  /** Exactly the five, in order, details relativized. */
  readonly steps: readonly StepOutcome<unknown>[]
  readonly manifest: GoldenManifest
  readonly modules: readonly TsirModule[]
  readonly maps: readonly ModuleSourceMap[]
  /** The Lean module name of each TS module, by TS module path (what the source maps are keyed by). */
  readonly leanModules: ReadonlyMap<string, string>
  /** What the Lean text of each expression adds, by declaration id (T-P6-429). */
  readonly operations: TranslatedLean["operations"]
  /** The Lean audit of each audited library, in order (an audit that could not run is a step failure, not an entry). */
  readonly audits: readonly LeanAudit[]
  /** What each generated Lean module's build came to, by Lean name (T-P6-317): all `built` when the build passed.
   * `null`: the build did not run, or `lake` gave no answer per module. */
  readonly moduleBuilds: ReadonlyMap<string, ModuleBuild> | null
  /** Of a passing build: the theorems and every translated declaration. Of a failed one: the declarations of the
   * modules that were built, and no theorem (the audit did not run). `null`: no module was built, or it is not known. */
  readonly introspection: Introspection | IntrospectionFailure | null
  /** How the packages of others were built: their names, and whether behind a wall (`wall.ts`). `null`: none was. */
  readonly proofBuild: { readonly wall: boolean; readonly packages: readonly string[] } | null
  /** Why builds of this run do not stay for the next one, as a sentence, or `null` when all do or there is no store. */
  readonly unkept: string | null
  /** How Lean got the program that audits: from the file that the repository has compiled, or from its text (`judge-build.ts`). `null`:
   * nothing was read. One run of Lean from the text is enough for `text`. */
  readonly auditProgram: "compiled" | "text" | null
  /** How the compiled files of `TsLean` are known, when not by the committed hashes alone (`own-library.ts`). `changed`: by their traces only. */
  readonly ownLibrary: "built again" | "changed" | null
  /** The exit-2 refusal: nothing was checked (the project was refused, or the corpus' TSIR could not be read). */
  readonly refused: boolean
}

/** No absolute path in the report: a tool's message naming a file under one
 * of `dirs` is made relative to it. Deeper directories first, so a workspace
 * inside the repository is stripped as the workspace. */
function relativeTo(dirs: readonly string[]): (text: string) => string {
  const ordered = [...new Set(dirs)].sort((a, b) => b.length - a.length)
  return (text) => ordered.reduce((t, dir) => t.split(`${dir}/`).join(""), text)
}

const COMPILED_FILE = /\.olean(?:\.server|\.private)?$/

/** What the build step leaves for the steps after it. */
interface Built {
  readonly introspection: Introspection | IntrospectionFailure
  /** The audits, all clean, when they came with the introspection. */
  readonly audits: readonly LeanAudit[] | null
}

/** What names a file of the workspace of the proofs, with the file named from the folder that a reader knows. */
const from = ({ workspace, base }: ForeignProofs) => <T extends object>(each: T): T => {
  const { file } = each as { readonly file?: unknown }
  return workspace === base || typeof file !== "string" || file.startsWith("/") || file.startsWith("<") ? each : { ...each, file: toPosix(relative(base, join(workspace, file))) }
}

/** `3` for 3000 ms, `0.5` for 500 ms: a bound as a message spells it. */
const boundSeconds = (ms: number): string => String(Number((ms / 1000).toFixed(3)))

/** Why a `lake` call could not give an answer (it outlived the toolchain's bound and was killed, or could not run), as a
 * step failure message: never an exception (T-RUN-13). */
export function lakeCallProblem(what: string, error: LeanToolchainError): string {
  if (error instanceof LeanToolchainTimeout) return `${what} timed out after ${boundSeconds(error.timeoutMs)}s (the lake it started was killed)`
  return `${what} could not run: ${error.message}`
}

/** After a `lake` call that blocked the event loop (the bounded synchronous `elaborate` of the kernel audit and the
 * theorem introspection): lets the loop dispatch a SIGINT/SIGTERM that arrived meanwhile, then rethrows when it aborted
 * the run. Without it the rest of the pipeline runs in microtasks only, the run's handlers are removed before the
 * pending signal is dispatched, and the signal is lost (T-RUN-13). Two timer turns, so the loop passes its poll phase
 * (where a pending signal is dispatched) at least once, whatever phase this continuation runs in. */
async function yieldForSignal(signal: AbortSignal | undefined): Promise<void> {
  if (signal === undefined) return
  for (let i = 0; i < 2; i += 1) await new Promise<void>((r) => setTimeout(r, 0))
  if (signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error("verify was interrupted")
}

/** Steps 1-5 with the skip rules (`runSteps`), once. No claim level is decided here (D-08 / T-CLAIM-02).
 *
 * The build waits on `lake` through the adapter's `buildAsync` when it has one (the process adapter), so a signal is
 * handled while it runs; `deps.signal` aborts it (the lake it started is killed, and the pipeline rejects). The kernel
 * audit and the theorem introspection block (`elaborate` is synchronous): after each, the pipeline yields to the event
 * loop so a signal that arrived during it is dispatched, and rejects when it aborted the run. A `lake` call that
 * outlives the toolchain's bound is a step failure, never an exception.
 *
 * One Lean run gives the audits and the introspection when every library is clean (T-P6-424). When it does not, for a
 * finding, or because the run failed or was ended, the introspection and each library's audit run one by one. */
export async function runVerifyPipeline(target: VerifyTarget, deps: { readonly toolchain: LeanToolchain; readonly signal?: AbortSignal; readonly trustProofBuild?: boolean; readonly disturbed?: () => string | null; readonly store?: string | null; readonly userStore?: () => string | null; readonly onInterrupt?: (close: () => void) => void }): Promise<VerifyEvidence> {
  const { toolchain } = deps
  /** What reads the libraries: behind the wall, once there is one, and told where they are. */
  let tc = toolchain
  const signal = deps.signal
  const { layout } = target
  const audits: LeanAudit[] = []
  let introspection: Introspection | IntrospectionFailure | null = null
  /** The files of the workspaces when the generated library was built and the proof library was not (T-P6-465). */
  let marks: ReadonlyMap<string, FileMarks> = new Map()
  const { foreign } = target
  let wall: Wall | null = null
  /** The modules of the proof library once it is built, and what was said when they were read as data (T-P6-474). */
  let theirs: Theirs | null = null
  let carried: string | null = null
  /** Why they could not be read, once that was tried. */
  let lost: NotCarried | null = null
  let proofBuild: VerifyEvidence["proofBuild"] = null
  let nothingKept: string | null = null
  /** What builds behind the wall; `undefined` until a wall was looked for, `null` where there is none. */
  let builds: WalledBuilds | null | undefined
  const closeBuilds = (): void => {
    builds?.close()
    wall?.close()
  }
  // A signal ends the process before anything below can clean up.
  deps.onInterrupt?.(closeBuilds)
  /** Each removes compiled files that stay for the next run, once code of others is about to be built beside them without a wall. */
  const giveUp: (() => void)[] = []
  let auditProgram: VerifyEvidence["auditProgram"] = null
  let ownLibrary: VerifyEvidence["ownLibrary"] = null
  let modulesBuilt: ReadonlyMap<string, ModuleBuild> | null = null
  let index = indexMaps([], new Map())
  /** The declarations with an annotation that was not read, where the failure of the extraction is about these alone. */
  let unread: readonly string[] = []
  const located = (e: SourceMapEntry): ReportFailure["ts"][number] => ({ decl: e.tsirId, file: tsPath(layout.sourceRoot, e.ts!.file), line: e.ts!.line, column: e.ts!.column })
  const tsOf = (about: readonly string[]): ReportFailure["ts"] => {
    const types = typesByShape(index, introspection !== null && "decls" in introspection ? introspection.decls : [])
    const ts = declarationsBehind(index, types, about).filter((e) => e.ts !== null).map(located)
    return [...new Map(ts.map((x) => [x.decl, x])).values()]
  }

  const lakeBuild = async (cwd: string, targets: readonly string[]): Promise<LeanRun> =>
    toolchain.buildAsync === undefined ? toolchain.build(cwd, targets) : await toolchain.buildAsync(cwd, targets, signal === undefined ? {} : { signal })
  /** Reads the declarations `maps` name (and the theorems of `proofs`) from the environment of the built `imports`. */
  const introspected = async (translated: TranslatedLean, request: { readonly proofs: string | null; readonly imports?: readonly string[] }): Promise<Introspection | IntrospectionFailure> => {
    let read: Introspection | IntrospectionFailure
    try {
      read = introspect(tc, target.workspace, { ...request, ...asked(translated, request.imports === undefined ? null : new Set(request.imports)) })
    } catch (error) {
      if (!(error instanceof LeanToolchainError)) throw error
      read = { failure: lakeCallProblem("the theorem introspection (lake env lean)", error) }
    }
    await yieldForSignal(signal)
    return read
  }

  /** `intro`, where each of the theorems `accepted` that says nothing says so. A run of Lean that gives no answer takes nothing away: no remark is made. */
  const withRemarks = (intro: Introspection, accepted: readonly string[]): Introspection => {
    let said: ReadonlyMap<string, number | null>
    try {
      said = saidOfNothing(tc, target.workspace, { root: layout.leanRoot, proofs: target.proofs!, names: accepted })
    } catch (error) {
      if (!(error instanceof LeanToolchainError)) throw error
      return intro
    }
    return { ...intro, theorems: intro.theorems.map((t) => (said.has(t.name) ? { ...t, never: said.get(t.name)! } : t)) }
  }

  const asked = (translated: TranslatedLean, wanted: ReadonlySet<string> | null): Pick<IntrospectionRequest, "corpusNames" | "refused" | "root" | "followed"> => {
    const maps = translated.maps.filter((m) => wanted === null || wanted.has(translated.leanModules.get(m.module)!))
    // Also those of the modules that are not read: a reader of the report has all of them before him.
    const refused = translated.maps.flatMap((m) => m.refused.flatMap(({ tsirId }) => (tsirId === null ? [] : [`${translated.leanModules.get(m.module)!}.${idName(tsirId)}`])))
    const lean = unread.map((id) => translated.maps.flatMap((m) => m.entries).find((e) => e.tsirId === id)?.lean)
    // One that is not in Lean cannot be followed, and what stands for it in its callers is not known here.
    const followed = lean.every((name) => name !== undefined) ? lean : []
    return { corpusNames: maps.flatMap((m) => m.entries.map((e) => e.lean)).sort(byString), refused: [...new Set(refused)].sort(byString), root: layout.leanRoot, ...(followed.length === 0 ? {} : { followed }) }
  }
  /** The audits and the introspection in one run (T-P6-424), or `null`: then each is asked for alone. */
  const verdict = async (translated: TranslatedLean): Promise<Verdict | null> => {
    const request = { ...asked(translated, null), proofs: target.proofs }
    const libs = auditedLibraries(request)
    if (target.audits.length !== libs.length || target.audits.some((a, i) => a.cwd !== target.workspace || a.lib !== libs[i])) return null
    let read: Verdict | null
    try {
      read = auditAndIntrospect(tc, target.workspace, request)
    } catch (error) {
      if (!(error instanceof LeanToolchainError)) throw error
      read = null
    }
    await yieldForSignal(signal)
    return read
  }

  const plan: StepPlan<ExtractedTsir, TranslatedLean, Built> = {
    translateNeedsExtract: target.translateNeedsExtract,
    async extract() {
      const extracted = await target.extract()
      unread = extracted.only?.declarations ?? []
      return extracted
    },
    translate: (extracted, gaveUp) => target.translate(extracted, gaveUp),
    // 3. build.
    async build(translated) {
      index = indexMaps(translated.maps, translated.leanModules)
      theirs = null
      lost = null
      // Once for the run: what Lean gave up on is left out and built again (T-P6-448).
      const repository = (foreign ?? (deps.store == null ? null : target.generated))?.repository ?? null
      if (repository !== null && builds === undefined) {
        builds = null
        const offered = (toolchain.buildAsync === undefined ? undefined : toolchain.openWall?.(repository)) ?? { reason: "this toolchain has none" }
        if ("start" in offered) {
          wall = offered
          const store = deps.store == null ? null : buildStore(deps.store)
          const release = store === null ? null : toolchain.releaseOf?.(repository) ?? null
          if (deps.store != null && store === null) nothingKept = "another run with --trust-proof-build is at work, or the folder for it cannot be made"
          else if (store !== null && release === null) nothingKept = "this Lean is no release as elan installs it"
          builds = walledBuilds({ wall, repository, store, release, run: (dir, targets, behind) => toolchain.buildAsync!(dir, targets, { ...(signal === undefined ? {} : { signal }), behind }) })
        } else if (foreign !== null && deps.trustProofBuild !== true) {
          const why = `the proof library ${target.proofs!} runs its code while it is built, and nothing here can shut that code off: ${offered.reason}. Nothing was built. Run verify on Linux with bubblewrap (the program bwrap), or, if you know that code, with --trust-proof-build: what is proven then rests on it`
          return step("build", "fail", "the proofs were not built: there is no wall for their code", [{ message: why, lean: null, theorem: null, ts: [] }])
        } else if (deps.store != null) nothingKept = `there is no wall: ${offered.reason}`
      }
      // Taken before the code of any proof library runs. Where that has no wall, no compiled file of the repository is believed, this one neither.
      const compiled = foreign === null || wall !== null ? await compiledJudge(toolchain, target.repository, signal === undefined ? {} : { signal }) : null
      const judging = withJudge(toolchain, compiled)
      // Built then too, and for the same reason.
      let carrier: string | null = null
      if (target.proofs !== null && toolchain.carrier !== undefined) {
        try {
          carrier = await toolchain.carrier(target.repository, signal === undefined ? {} : { signal })
        } catch (error) {
          if (signal?.aborted === true || !(error instanceof LeanToolchainError)) throw error
          return step("build", "fail", error.message, [{ message: error.message, lean: null, theorem: null, ts: [] }])
        }
      }
      tc = {
        ...judging,
        inspect(workspace, program, options) {
          if (theirs !== null && lost !== null) throw lost
          let run: LeanInspection
          try {
            run = judging.inspect(workspace, program, { ...options, theirs })
          } catch (error) {
            if (error instanceof NotCarried) lost = error
            throw error
          }
          carried = run.carried ?? carried
          auditProgram = run.loaded === true && auditProgram !== "text" ? "compiled" : "text"
          return run
        },
      }
      const problem = target.prepare()
      if (problem !== null) return step("build", "fail", problem.problem, [{ message: problem.problem, lean: null, theorem: null, ts: [] }])
      const failures: ReportFailure[] = []
      const gaveUp = new Map<string, string>()
      const graph = translated.leanImports
      /** Adds the failures of a run, each once: a further run repeats what an earlier one said. Only a build of the generated library
       * (`generated`) says what Lean gave up on: a proof library can have a file with the path of a generated module. */
      const failed = (run: LeanRun, cwd: string, generated: boolean): void => {
        const known = new Set(failures.map((f) => JSON.stringify(f)))
        pushAll(failures, lakeFailures(run, cwd, index, layout).filter((f) => !known.has(JSON.stringify(f))))
        if (generated && translated.declarationsAt !== null) for (const [id, said] of gaveUpIn(run, translated.declarationsAt)) gaveUp.set(id, said)
      }
      /** `lake build`, or `null` when it gave no answer (then a failure of the step). */
      const built = async (cwd: string, targets: readonly string[], build = (): Promise<LeanRun> => lakeBuild(cwd, targets)): Promise<LeanRun | null> => {
        try {
          return await build()
        } catch (error) {
          if (signal?.aborted === true || !(error instanceof LeanToolchainError)) throw error
          failures.push({ message: lakeCallProblem(`lake build ${targets.join(" ")}`, error), lean: null, theorem: null, ts: [] })
          return null
        }
      }
      /** The modules of the repository that a build behind the wall needs: nobody could write them there. */
      const oursBuilt = async (modules: readonly string[]): Promise<boolean> => {
        if (modules.length === 0) return true
        const run = await built(repository!, modules.map((name) => `+${name}`))
        if (run !== null && run.exit !== 0) failed(run, repository!, false)
        return run?.exit === 0
      }
      const mark = (): void => {
        marks = new Map([...new Set(target.audits.map((each) => each.cwd))].map((cwd) => [cwd, workspaceMarks(cwd)]))
      }
      for (const b of target.builds) {
        if (target.proofs !== null && b.targets.includes(target.proofs)) mark()
        const generated = b.targets.includes(layout.leanRoot)
        // The generated library is built behind the wall too, so that it can stay for the next run (T-P6-517).
        const walled = generated && builds?.keeps === true ? target.generated?.plan() : undefined
        if (walled !== undefined && !(await oursBuilt(walled.ours))) break
        const again = (targets: readonly string[]): Promise<LeanRun | null> => built(b.cwd, targets, walled === undefined ? undefined : () => builds!.build(walled.builds[0]!, targets))
        const run = await again(b.targets)
        if (run !== null && run.exit !== 0) failed(run, b.cwd, generated)
        if (run === null || graph.size === 0 || !generated) continue
        // The library's build: what it says of each generated module, whatever became of the others (T-P6-317).
        modulesBuilt = run.exit === 0
          ? new Map([...graph.keys()].map((name) => [name, "built"]))
          : await moduleBuilds(graph, layout.leanRoot, run, again, (r) => failed(r, b.cwd, true))
        // The library is built again without it, over the files of this build: no code of the proof library runs before that, which could
        // leave compiled files that the next build takes for its own.
        if (gaveUp.size > 0) break
      }
      // The judge opens the compiled files of TsLean itself, so each is known before that, and not by its trace alone (T-P6-474). Asked once, and before
      // the code of a proof library of others runs: what that code changes is found by the marks.
      let asked = false
      let known = true
      const knowOurs = async (): Promise<void> => {
        if (asked || gaveUp.size > 0 || toolchain.ownLibrary === undefined) return
        asked = true
        const said = await toolchain.ownLibrary(target.repository, signal === undefined ? {} : { signal }).catch((error: unknown) => {
          if (signal?.aborted === true || !(error instanceof LeanToolchainError)) throw error
          return { problem: lakeCallProblem("the comparison of the compiled files of TsLean with its sources", error) }
        })
        if ("problem" in said) {
          known = false
          failures.push({ message: said.problem, lean: null, theorem: null, ts: [] })
        } else if (said.is !== "committed") ownLibrary = said.is
      }
      let library = carrier === null || failures.length > 0 ? null : (target.ownProofs?.plan().theirs ?? null)
      if (foreign !== null && failures.length === 0) {
        const plan = foreign.plan()
        library = plan.theirs
        proofBuild = { wall: wall !== null, packages: plan.builds.map((each) => each.package) }
        const readBehind = wall
        const { folders, ownFolders } = plan
        const reader = tc
        // What reads the libraries finds no compiled file of others: those that it needs are made for it (`carry.ts`).
        tc = { ...reader, inspect: (workspace, program) => reader.inspect(workspace, program, { folders: ownFolders, ...(readBehind === null ? {} : { wall: readBehind, reads: ownFolders }) }), ...(toolchain.moduleFolders === undefined ? {} : { moduleFolders: () => folders }) }
        // The judge opens these too.
        const strange = withoutHash(plan.ours)
        if (strange === null) await oursBuilt(plan.ours)
        else failures.push({ message: strange, lean: null, theorem: null, ts: [] })
        mark()
        await knowOurs()
        if (wall === null && failures.length === 0) {
          // What was built up to here has read the compiled files of the repository. From here on this run gives them up itself.
          const disturbed = deps.disturbed?.() ?? null
          // The store too, whether this run uses it or not: the code can write there.
          for (const mark of [() => giveUpKeptLibrary(foreign.repository), () => giveUpStore(deps.userStore ?? (() => deps.store ?? null))]) {
            const given = disturbed === null ? mark() : { problem: disturbed }
            if ("problem" in given) failures.push({ message: given.problem, lean: null, theorem: null, ts: [] })
            else giveUp.push(given)
            if (failures.length > 0) break
          }
        }
        for (const each of failures.length === 0 ? plan.builds : []) {
          const run = await built(foreign.workspace, each.targets, builds == null ? undefined : () => builds!.build(each))
          if (run !== null && run.exit !== 0) failed({ ...run, diagnostics: run.diagnostics.map(from(foreign)) }, foreign.base, false)
          // What the next package needs is not there.
          if (run === null || run.exit !== 0) break
        }
      }
      await knowOurs()
      const passed = failures.length === 0
      const targets = [...target.builds.flatMap((b) => b.targets), ...(foreign === null ? [] : [target.proofs!])]
      const how = foreign === null ? "" : wall === null ? " (the code of the proofs ran with your rights: --trust-proof-build)" : " (the code of the proofs ran behind a wall)"
      const detail = `lake build ${targets.join(" ")}${how}: ${passed ? "ok" : `${failures.length} error(s)${modulesBuilt === null ? "" : moduleBuildsDetail(modulesBuilt)}`}`
      if (gaveUp.size > 0) return { ...step<Built>("build", "fail", detail, failures), gaveUp }
      if (!passed) {
        const missing = foreign !== null ? notCopied(failures.map((f) => f.message)) : null
        if (missing !== null) failures.push({ message: missing, lean: null, theorem: null, ts: [] })
        const ok = [...translated.leanModules.values()].filter((name) => modulesBuilt?.get(name) === "built")
        if (ok.length === 0 || !known) return step("build", "fail", detail, failures)
        introspection = await introspected(translated, { proofs: null, imports: ok })
        if ("failure" in introspection) failures.push({ message: `introspection of the built modules failed: ${introspection.failure}`, lean: null, theorem: null, ts: [] })
        return step("build", "fail", detail, failures)
      }
      // Theorem introspection (needs the build): computed before the audit so
      // the audit's failures can be located through the theorems.
      if (carrier !== null && library !== null) theirs = { program: carrier, counted: FORBIDDEN_EXTENSIONS.map(([name]) => name), ...library }
      const whole = await verdict(translated)
      introspection = whole?.introspection ?? await introspected(translated, { proofs: target.proofs })
      return step<Built>("build", "pass", `${detail}${carried === null ? "" : `; ${carried}`}`, [], { introspection, audits: whole?.audits ?? null })
    },
    // 4. audit: no forbidden token, no disallowed axiom (the Lean audit).
    async audit(_translated, built) {
      const intro = "failure" in built.introspection ? null : built.introspection
      const failures: ReportFailure[] = []
      /** The declaration of the proof library that a failure is about. This is the whole list (T-P6-635): an axiom that is not allowed, a
       * declaration that depends on one, and the word in the source that makes one, where Lean says of the declaration before it that it
       * is one of these (a macro between it and the next is counted to it: whoever uses that has the axiom itself). What else depends on it has the axiom among its own, so its own level says it. */
      const owners = new Map<ReportFailure, string>()
      const own = (module: string | null): boolean => target.proofs !== null && module !== null && (module === target.proofs || module.startsWith(`${target.proofs}.`))
      const placed = (cwd: string, audit: LeanAudit): { readonly cwd: string; readonly audit: LeanAudit } => ({ cwd, audit: foreign !== null && cwd === foreign.workspace ? { ...audit, findings: audit.findings.map(from(foreign)) } : audit })
      const alone = (built.audits ?? []).map((audit, i) => placed(target.audits[i]!.cwd, audit))
      for (const a of built.audits === null ? target.audits : []) {
        try {
          alone.push(placed(a.cwd, auditLibrary(tc, a.cwd, a.lib)))
        } catch (error) {
          if (!(error instanceof LeanToolchainError)) throw error
          // The libraries are read together, so each audit can end for one and the same reason.
          if (!failures.some((said) => said.message === error.message)) failures.push({ message: error.message, lean: null, theorem: null, ts: [] })
        }
        await yieldForSignal(signal)
      }
      for (const [i, audit] of withFindings(alone.map((x) => x.audit), intro?.lookalikes ?? []).entries()) {
        const { cwd } = alone[i]!
        audits.push(audit)
        for (const f of audit.findings) {
          // The library of the proofs imports the generated one, so both have a pair of the generated one: it is said once.
          if (f.kind === "lookalike-name" && failures.some((said) => said.message === formatAuditFinding(f))) continue
          if (f.kind === "source-token" || f.kind === "source-attribute" || f.kind === "source-option" || f.kind === "unscannable") {
            const lean = { file: toPosix(f.file), line: f.line, column: 1 }
            const at = locateLean(index, cwd === foreign?.workspace ? foreign.base : cwd, lean, layout)
            const failure = { message: f.detail, lean, theorem: at.theorem, ts: at.ts }
            failures.push(failure)
            const unproved = audit.findings.find((x): x is AuditFinding => (x.kind === "axiom" || x.kind === "uses-axiom") && own(x.module) && x.decl !== null && at.theorem !== null && (x.decl === at.theorem || x.decl.endsWith(`.${at.theorem}`)) && `/${lean.file}`.endsWith(`/${x.module!.replaceAll(".", "/")}.lean`))
            if (f.kind === "source-token" && AXIOM_WORDS.has(f.detail) && unproved !== undefined) owners.set(failure, unproved.decl!)
          } else if (f.kind === "uses-axiom") {
            const t = intro?.theorems.find((x) => x.name === f.decl)
            const failure = { message: formatAuditFinding(f), lean: null, theorem: f.decl, ts: tsOf(t?.about ?? []) }
            failures.push(failure)
            if (own(f.module) && f.decl !== null) owners.set(failure, f.decl)
          } else if (f.kind === "toolchain-name" && f.file !== undefined && f.line !== undefined) {
            const lean = { file: toPosix(f.file), line: f.line, column: 1 }
            const at = locateLean(index, cwd === foreign?.workspace ? foreign.base : cwd, lean, layout)
            failures.push({ message: `${f.decl}: ${f.detail}`, lean, theorem: at.theorem, ts: at.ts })
          } else {
            const failure = { message: formatAuditFinding(f), lean: null, theorem: null, ts: [] }
            failures.push(failure)
            if (f.kind === "axiom" && own(f.module) && f.decl !== null) owners.set(failure, f.decl)
          }
        }
      }
      // Each module came from the build of the package that has its source: whatever else Lean might have found (T-P6-515).
      const loaded = new Map<string, Set<string>>()
      for (const each of audits) {
        const cwd = target.audits.find((a) => a.lib === each.library)?.cwd ?? target.workspace
        for (const name of each.summary?.moduleNames ?? []) loaded.set(cwd, (loaded.get(cwd) ?? new Set()).add(name))
      }
      if (tc.moduleFolders !== undefined) for (const [cwd, names] of loaded) {
        try {
          for (const message of misplacedModules(cwd, [...names], tc.moduleFolders(cwd))) failures.push({ message, lean: null, theorem: null, ts: [] })
        } catch (error) {
          if (!(error instanceof LeanToolchainError)) throw error
          failures.push({ message: lakeCallProblem("the folders of the compiled modules (lake env)", error), lean: null, theorem: null, ts: [] })
        }
      }
      // Each module of the proof library is there: what was said of it as data cannot leave one out (T-P6-474).
      if (theirs !== null && loaded.size > 0) {
        const names = new Set([...loaded.values()].flatMap((each) => [...each]))
        for (const name of theirs.modules) if (!names.has(name)) failures.push({ message: `the module ${name} of the proof library was built, and the audit did not find it among what the library imports`, lean: null, theorem: null, ts: [] })
      }
      // And it is the file that this build made: Lake believes whatever lies there (T-P6-615). Looked at after Lean has read it.
      const altered = tc.moduleFolders === undefined ? [] : [...new Map([...loaded].flatMap(([cwd, names]) => alteredModules(cwd, [...names])).map((each) => [each.file, each])).values()]
      // The whole folder: what was built from such a file fits its own trace. Outside the repository each run builds everything again.
      const remove = [...new Set(altered.map((each) => each.folder))]
      for (const { file, module } of altered) failures.push({ message: `${file} is not the file that the build of ${module} made: a theorem may be about another function than the one in its source. Lake does not see this and builds nothing again. Remove ${remove.join(" and ")}, then start verify again`, lean: null, theorem: null, ts: [] })
      // What was read is what was built: the proof library's code ran after the generated library was built.
      const generated = audits.find((a) => a.library === layout.leanRoot)?.summary?.moduleNames ?? []
      const merged = (all: readonly FileMarks[]): FileMarks => new Map(all.flatMap((each) => [...each]))
      const { files: changed, unmarked } = marks.size === 0 ? { files: [], unmarked: [] } : changedFiles(merged([...marks.values()]), merged([...marks.keys()].map(workspaceMarks)), { modules: generated, proofs: target.proofs })
      for (const name of unmarked) failures.push({ message: `the compiled file of the module ${name} was not found in the build folder of its package (a folder there that is a link is not entered), so nobody can say whether it changed while the proof library was built`, lean: null, theorem: null, ts: [] })
      // Behind its wall the code of the proofs can put a file only into its own package, and that is a finding: a new start finds it again. Any other
      // was put by another build (T-P6-757). Without a wall the code can have put each, with a trace that fits as well.
      const replaced = wall === null ? undefined : changed.find((path) => COMPILED_FILE.test(path) && builds?.leftSo(path) !== true)
      if (replaced !== undefined) throw new FolderChanges(replaced.replace(/(\/\.lake\/build)\/.*$/, "$1"), replaced)
      for (const path of changed) failures.push({ message: `${path} was changed after the generated library was built, while the proof library was built or read: a theorem may be about another function than the one that was translated`, lean: null, theorem: null, ts: [] })
      return { ...step("audit", failures.length === 0 ? "pass" : "fail", `check-lean-axioms ${target.audits.map((a) => a.lib).join(" ")}: ${failures.length === 0 ? "clean" : `${failures.length} finding(s)`}`, failures), ...onlyOf("proofs", failures.map((f) => (owners.has(f) ? [owners.get(f)!] : null))) }
    },
    // 5. theorems.
    async theorems(_translated, built, before) {
      const r = built.introspection
      if ("failure" in r) return step("theorems", "fail", `introspection failed: ${r.failure}`)
      const intro = r
      // One rule (claims.judgeTheorem). A failed kernel replay is one failure of its own below, so
      // the per-theorem failures are the judgements of its axioms and of what it is about (the replay taken as checked, and the steps as passed);
      // the counts are the judgements under the real replay and the real steps, this one included.
      const evidence = evidenceIn(intro, index, proofBuild?.wall === false)
      const judged = intro.theorems.map((t) => ({ t, byAxioms: judgeTheorem({ ...evidence(t), kernelChecked: true }, []) }))
      const kernelFailure = intro.kernel.ok ? [] : [{ message: `kernel replay failed, so no theorem is PROVEN: ${intro.kernel.error ?? "no result"}`, lean: null, theorem: null, ts: [] }]
      const failures = judged.flatMap((j) => (j.byAxioms.level === "UNPROVEN" ? [{ message: `UNPROVEN: ${j.byAxioms.reason}`, lean: null, theorem: j.t.name, ts: tsOf(j.t.about) }] : []))
      const missing = intro.decls.filter((d) => !d.present).map((d) => ({ message: `translated declaration ${d.lean} is not in the built environment`, lean: null, theorem: null, ts: [] }))
      const all = [...kernelFailure, ...failures, ...missing]
      const status = all.length === 0 ? "pass" : "fail"
      const only = onlyOf("proofs", [...[...kernelFailure, ...missing].map(() => null), ...failures.map((f) => [f.theorem])])
      const steps = notPassed([...before, { step: "theorems", status, ...only }])
      const levels = intro.theorems.map((t) => judgeTheorem(evidence(t), steps).level)
      // The verdict stands: what is asked now adds a remark to what the kernel accepted, in a process of its own (`never.ts`).
      const accepted = intro.theorems.filter((t, i) => levels[i] !== "UNPROVEN" && mayBeMissing(t.inputs ?? [])).map((t) => t.name)
      if (accepted.length > 0) {
        introspection = withRemarks(intro, accepted)
        await yieldForSignal(signal)
      }
      const at = (level: (typeof levels)[number]): number => levels.filter((each) => each === level).length
      const kernel = intro.kernel.ok ? `kernel replay of ${intro.kernel.checked} declarations ok` : "kernel replay FAILED"
      const listed = target.proofs === null
        ? `no proof library: 0 theorems, nothing is claimed; ${intro.decls.filter((d) => d.present).length} of ${intro.decls.length} translated declarations in the built environment`
        : `${intro.theorems.length} theorems in ${target.proofs}, ${at("PROVEN")} PROVEN, ${at("CONDITIONAL") === 0 ? "" : `${at("CONDITIONAL")} CONDITIONAL, `}${at("UNPROVEN")} UNPROVEN`
      return { ...step("theorems", status, `${listed}; ${kernel}`, all), ...only }
    },
  }
  let steps: Awaited<ReturnType<typeof runSteps<ExtractedTsir, TranslatedLean, Built>>>
  try {
    steps = await runSteps(plan)
  } finally {
    // Whatever became of the run. No process of the build is left: each lake call ends those it started.
    for (const each of giveUp) each()
    closeBuilds()
  }

  const relative = relativeTo(target.pathsToRelativize)
  const ordered = steps.map((s): StepOutcome<unknown> => ({ ...s, detail: relative(s.detail), failures: s.failures.map((f) => ({ ...f, message: relative(f.message) })) }))
  const translation = steps[1].value
  // Whatever the verdict would be: it rests on compiled files that another build has replaced since.
  builds?.unmoved()
  return {
    steps: ordered,
    manifest: translation?.manifest ?? EMPTY_MANIFEST,
    modules: translation?.modules ?? [],
    maps: translation?.maps ?? [],
    leanModules: translation?.leanModules ?? new Map(),
    operations: translation?.operations ?? new Map(),
    audits,
    moduleBuilds: modulesBuilt,
    introspection,
    proofBuild,
    unkept: nothingKept !== null
      ? `nothing is kept for the next run: ${nothingKept}`
      : builds == null || builds.unkept.size === 0 ? null : `not kept for the next run: ${[...builds.unkept].map(([name, why]) => `${name} (${why})`).join(", ")}`,
    auditProgram,
    ownLibrary,
    refused: steps[0].value === null && translation === null,
  }
}

