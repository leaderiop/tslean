import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { declarationsAt } from "@ts-lean/translate"
import type { ModuleSourceMap, SourceOperation, Translation } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { ProjectRefused, compareTree, formatDiagnostic, leanCorpusTranslation, readTsirGoldens, staleTsirFiles, tsirGoldenFiles, writeLeanTree } from "../corpus.ts"
import type { GoldenManifest } from "../corpus.ts"
import { prepareProofs, prepareWorkspace, proofsWorkspace, checkWorkspace, emptyWorkspace, foreignEntry, isInside, readLakefile } from "../lean/index.ts"
import type { WorkspaceProblem } from "../lean/index.ts"
import { copiedWorkspace, copyPackages, proofBuild } from "../lean/package-copy.ts"
import type { ProofBuild } from "../lean/package-copy.ts"
import { NoResult, TranslatorFailure, defectLine, failureOf } from "./defects.ts"
import { annotatedBy, documentedContracts, extractTypeValid, unreadAnnotations } from "./extract.ts"
import type { CliExtractResult } from "./extract.ts"
import { CORPUS, projectLayout } from "./layout.ts"
import type { ProjectLayout } from "./layout.ts"
import { fileExists, relative, tsPath } from "./locate.ts"
import { generatedGraph } from "./module-builds.ts"
import { onlyOf, step } from "./steps.ts"
import type { ReportFailure, StepOutcome } from "./steps.ts"

/** The verify seam (T-PIPE-04, D-07 Decision 3): what differs between
 * verifying the repository corpus and verifying a project is a
 * {@link VerifyTarget}; the steps, the skip rule and the evidence are
 * `runVerifyPipeline`'s, once. Two production adapters: {@link corpusTarget}
 * (committed goldens, committed Lean corpus, the repository's own Lake
 * workspace) and {@link projectTarget} (extract to a generated Lake workspace
 * and build there). */

/** The proof library of a user, in a workspace that we wrote. */
export interface ForeignProofs {
  /** The repository, whose compiled files stay from run to run. */
  readonly repository: string
  readonly workspace: string
  /** The folder from which a failure names a file. */
  readonly base: string
  /** What to build there, once the generated library is built. */
  plan(): ProofBuild
}

/** What extraction left for translation to read: the directory of TSIR module documents and their manifest. */
export interface ExtractedTsir {
  readonly tsirDir: string
}

/** A translation that produced usable output: the decoded TSIR with its manifest, the source maps and each module's Lean name. */
export interface TranslatedLean {
  readonly manifest: GoldenManifest
  readonly modules: readonly TsirModule[]
  readonly maps: readonly ModuleSourceMap[]
  /** The Lean module name of each TS module (`Translation.modules`), by TS module path. */
  readonly leanModules: ReadonlyMap<string, string>
  /** The generated modules each generated module imports, by Lean name (`generatedGraph`, T-P6-317). */
  readonly leanImports: ReadonlyMap<string, readonly string[]>
  /** What the Lean text of each expression adds, by declaration id (T-P6-429). */
  readonly operations: ReadonlyMap<string, readonly SourceOperation[]>
  /** What a translation without some declarations could still build: the ids at a position of a generated file
   * (`declarationsAt`). `null`: the Lean is committed, so nothing is left out of it. */
  readonly declarationsAt: ((file: string, line: number) => readonly string[]) | null
}

const operationsOf = (translation: Translation): ReadonlyMap<string, readonly SourceOperation[]> =>
  new Map([...translation.declarations].flatMap(([id, d]) => (d.status === "emitted" ? [[id, d.operations] as const] : [])))

export interface VerifyTarget {
  readonly layout: ProjectLayout
  /** The repository, which provides TsLean and what the libraries are read with. */
  readonly repository: string
  /** The Lake root introspected. */
  readonly workspace: string
  /** Whether translation consumes extraction's output (project) or committed goldens (corpus). */
  readonly translateNeedsExtract: boolean
  extract(): Promise<StepOutcome<ExtractedTsir>>
  translate(tsir: ExtractedTsir | null, gaveUp: ReadonlyMap<string, string>): StepOutcome<TranslatedLean>
  /** Project: `prepareWorkspace`; corpus: `null`. Runs between translation and build. */
  prepare(): WorkspaceProblem | null
  /** The generated library first, and the proof library, whose build runs its own code, in a build after it. */
  readonly builds: readonly { readonly cwd: string; readonly targets: readonly string[] }[]
  readonly audits: readonly { readonly cwd: string; readonly lib: string }[]
  /** The proof library, or `null` (a project verified without one). */
  readonly proofs: string | null
  /** The proofs are the user's, and so is the code that runs while they are built (T-P6-472); `null` when all code is of this repository. */
  readonly foreign: ForeignProofs | null
  /** How the generated library is built alone, where there is a wall (T-P6-517); `null` when it is of the repository, which stays built. */
  readonly generated: { readonly repository: string; plan(): ProofBuild } | null
  /** Absolute directories a tool's message may name; the report names none. */
  readonly pathsToRelativize: readonly string[]
}

/** The failures of a refused project, or of its annotations: each located diagnostic, at its
 * TypeScript location (relative to the report's source root). */
const refusalFailures = (error: Pick<ProjectRefused, "diagnostics">, sourceRoot: string): ReportFailure[] =>
  error.diagnostics.map((d) => ({ message: formatDiagnostic(d, sourceRoot), lean: null, theorem: null, ts: [] }))

const refusedExtract = (error: unknown, sourceRoot: string): StepOutcome<ExtractedTsir> => {
  if (error instanceof NoResult) throw error
  return error instanceof ProjectRefused
    ? step("extract", "fail", `${error.what}: ${error.diagnostics.length} error diagnostic(s)`, refusalFailures(error, sourceRoot))
    : step("extract", "fail", error instanceof TranslatorFailure ? error.message : `project refused: ${error instanceof Error ? error.message : String(error)}`)
}

/** {@link extractTypeValid}; an error that is no answer about the project is one of ts-lean, and the command says so (T-P6-578). */
async function extracted(tsconfig: string, projectDir: string): Promise<CliExtractResult> {
  try {
    return await extractTypeValid(tsconfig, projectDir)
  } catch (error) {
    throw error instanceof ProjectRefused || error instanceof NoResult ? error : failureOf(error)
  }
}

/** A run that could not read an annotation does not pass: who wrote it takes a `pass` for a word about it (T-P6-578). */
const unreadDetail = (unread: ReturnType<typeof unreadAnnotations>): string =>
  unread.length === 0 ? "" : `; ${unread.length} \`//@\` annotation(s) not read, and a function with one of them is taken without any of its annotations`

/** Beside it, and no fault of the run: the contracts in the words of a comment, each of which can be a remark (T-P6-697). */
const documentedDetail = (said: ReturnType<typeof documentedContracts>): string =>
  said.length === 0 ? "" : `; ${said.length} comment(s) with the words of a contract, which is not read (TSL-E264): ${[...said.slice(0, 5).map(({ span }) => `${span.file}:${span.line}`), ...(said.length > 5 ? ["…"] : [])].join(", ")}`

const sourceMaps = (files: Readonly<Record<string, string>>): ModuleSourceMap[] =>
  Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)

const translatedCounts = (maps: readonly ModuleSourceMap[]): { readonly count: number; readonly refusedT: number } => ({
  count: maps.reduce((n, m) => n + m.entries.length, 0),
  refusedT: maps.reduce((n, m) => n + m.refused.filter((r) => r.reporter === "translator").length, 0),
})

/** The proofs are read by the Lean that `root` pins (its version is the one that `verify` checks): `null`, or why they are not. */
function otherToolchain(root: string, lakeRoot: string): WorkspaceProblem | null {
  const pin = (dir: string): string | null => (fileExists(join(dir, "lean-toolchain")) ? readFileSync(join(dir, "lean-toolchain"), "utf8").trim() : null)
  const [ours, theirs] = [pin(root), pin(lakeRoot)]
  return theirs === null || ours === theirs ? null : { problem: `${lakeRoot}/lean-toolchain names ${JSON.stringify(theirs)}, and ${root} is pinned to ${JSON.stringify(ours)}: a proof library is checked by the pinned Lean` }
}

/** Why there is no translation: an error of ts-lean says so itself, any other is one of the TSIR read. */
const noTranslation = (error: unknown): string => (error instanceof TranslatorFailure ? error.message : `TSIR refused: ${error instanceof Error ? error.message : String(error)}`)

/** The declarations that ts-lean could not translate for an error of its own (`TSL-E599`), as failures of the step: a run that met one does
 * not pass, where any other refusal lets it (T-P6-464). */
const defectFailures = (translation: Translation, sourceRoot: string): ReportFailure[] =>
  translation.defects.map((defect) => {
    const span = translation.declarations.get(defect.id)?.span
    return { message: defectLine(defect), lean: null, theorem: null, ts: span === undefined ? [] : [{ decl: defect.id, file: tsPath(sourceRoot, span.file), line: span.line, column: span.column }] }
  })

/** The repository corpus: its TS source must extract to the committed goldens (step 1), those goldens must translate to
 * the committed Lean corpus (step 2), and the corpus and the proof library build and are audited where they are.
 * `root` is the repository (absolute); `lakeRoot` holds the proof library (the repository by default). With another
 * `lakeRoot`, `copies` is a new folder of this run: the sources of its packages are copied there and built there (T-P6-515). */
export function corpusTarget(root: string, options: { readonly lakeRoot: string; readonly proofs: string; readonly copies?: string | null }): VerifyTarget {
  const { lakeRoot, proofs, copies = null } = options
  const workspace = copies === null ? lakeRoot : copiedWorkspace(copies)
  const goldens = resolve(root, CORPUS.goldens)
  return {
    layout: CORPUS.layout,
    repository: root,
    workspace,
    translateNeedsExtract: false,
    async extract() {
      try {
        const result = await extracted(relative(CORPUS.sourceRoot, CORPUS.tsconfig), resolve(root, CORPUS.sourceRoot))
        const fresh = tsirGoldenFiles(result, { prefix: CORPUS.scopePrefix, source: CORPUS.source, scope: CORPUS.scope })
        const diff = compareTree(goldens, fresh.files, [""])
        const unread = unreadAnnotations(result.program)
        const stale = [
          ...diff.stale.map((f) => `stale TSIR golden ${CORPUS.goldens}/${f}: the TS source no longer extracts to it (regenerate: node --experimental-strip-types scripts/gen-tsir-goldens.mjs)`),
          ...diff.missing.map((f) => `missing TSIR golden ${CORPUS.goldens}/${f}`),
          ...diff.orphan.map((f) => `orphan TSIR golden ${CORPUS.goldens}/${f}: no module extracts to it`),
        ].map((message) => ({ message, lean: null, theorem: null, ts: [] }))
        const failures = [...stale, ...refusalFailures({ diagnostics: unread }, CORPUS.sourceRoot)]
        const refused = result.outcomes.filter((o) => o.status === "refused").length
        return { ...step("extract", failures.length === 0 ? "pass" : "fail", `${CORPUS.tsconfig}: ${fresh.manifest.modules.length} modules in ${CORPUS.scope}, ${result.outcomes.length} declaration outcomes (${refused} refused); committed goldens ${stale.length === 0 ? "identical" : "STALE"}${unreadDetail(unread)}${documentedDetail(documentedContracts(result.program))}`, failures, { tsirDir: goldens }), ...onlyOf("declarations", [...stale.map(() => null), ...unread.map((d) => annotatedBy(result.program.modules, d))]) }
      } catch (error) {
        return refusedExtract(error, CORPUS.sourceRoot)
      }
    },
    translate() {
      // The committed goldens, strictly decoded, must translate to the committed Lean corpus.
      let golden: { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] }
      try {
        golden = readTsirGoldens(goldens)
      } catch (error) {
        return step("translate", "fail", `TSIR refused: ${error instanceof Error ? error.message : String(error)}`)
      }
      // The goldens decoded: the later steps run even if translating them fails (the report then says so).
      let maps: ModuleSourceMap[] = []
      let leanModules: ReadonlyMap<string, string> = new Map()
      let leanImports: ReadonlyMap<string, readonly string[]> = new Map()
      let operations: TranslatedLean["operations"] = new Map()
      try {
        const { files, translation } = leanCorpusTranslation(golden.manifest, golden.modules, { root: CORPUS.leanRoot })
        leanModules = new Map([...translation.modules].map(([path, m]) => [path, m.lean]))
        leanImports = generatedGraph(CORPUS.leanRoot, translation.modules.values())
        operations = operationsOf(translation)
        maps = sourceMaps(files)
        const diff = compareTree(resolve(root, CORPUS.leanDir), files, [CORPUS.leanRoot])
        const failures = [
          ...diff.stale.map((f) => `stale Lean corpus file ${CORPUS.leanDir}/${f}: the goldens no longer translate to it (regenerate: ts-lean translate)`),
          ...diff.missing.map((f) => `missing Lean corpus file ${CORPUS.leanDir}/${f}`),
          ...diff.orphan.map((f) => `orphan Lean corpus file ${CORPUS.leanDir}/${f}`),
        ].map((message): ReportFailure => ({ message, lean: null, theorem: null, ts: [] })).concat(defectFailures(translation, CORPUS.layout.sourceRoot))
        const { count, refusedT } = translatedCounts(maps)
        return step("translate", failures.length === 0 ? "pass" : "fail", `${golden.modules.length} modules (TSIR ${golden.manifest.schemaVersion}, strict decoder), ${count} declarations translated, ${refusedT} refused by the translator; committed Lean corpus ${failures.length === 0 ? "identical" : "STALE"}`, failures, { manifest: golden.manifest, modules: golden.modules, maps, leanModules, leanImports, operations, declarationsAt: null })
      } catch (error) {
        return step("translate", "fail", noTranslation(error), [], { manifest: golden.manifest, modules: golden.modules, maps, leanModules, leanImports, operations, declarationsAt: null })
      }
    },
    prepare: () => otherToolchain(root, lakeRoot) ?? (copies === null ? null : copyPackages(lakeRoot, root, copies)),
    builds: [{ cwd: root, targets: [CORPUS.leanRoot] }, ...(copies === null ? [{ cwd: workspace, targets: [proofs] }] : [])],
    audits: [{ cwd: copies === null ? root : workspace, lib: CORPUS.leanRoot }, { cwd: workspace, lib: proofs }],
    proofs,
    generated: null,
    foreign: copies === null ? null : { repository: root, workspace, base: workspace, plan: () => proofBuild(workspace, { proofs, repository: root, generated: root, root: CORPUS.leanRoot }) },
    pathsToRelativize: copies === null ? [lakeRoot, root] : [workspace, copies, lakeRoot, root],
  }
}

/** Any other project, in a generated Lake workspace: it must type-check and extract (its TSIR and manifest go to
 * `<workspace>/tsir`), that TSIR translates to `<workspace>/<Root>.lean` and `<Root>/**`, and the workspace (requiring
 * `root` for `TsLean`) builds. A usage problem (a name taken by the repository, a missing proof file, a workspace that is
 * not one verify generated) is a {@link WorkspaceProblem}: exit 2, nothing written. */
export function projectTarget(root: string, tsconfig: string, options: {
  readonly workspace: string
  readonly namespace: string
  readonly proofs: { readonly lib: string; readonly dir: string } | null
}): VerifyTarget | WorkspaceProblem {
  let lakefile: ReturnType<typeof readLakefile>
  try {
    lakefile = readLakefile(root)
  } catch {
    return { problem: `--root ${root} has no lakefile.toml (it must be this repository, which provides TsLean)` }
  }
  const libraries = lakefile.libraries.map((l) => l.name)
  if (lakefile.name === null || !libraries.includes("TsLean")) return { problem: `--root ${root}: its lakefile.toml does not declare the TsLean library` }
  const packageName = lakefile.name
  const leanRoot = options.namespace
  // The workspace requires the repository: a root or proof library named like
  // one of its libraries would be two libraries of one name.
  // Compared without case: `<Lib>.lean` and `<lib>.lean` are one file on a
  // case-insensitive file system.
  const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
  const taken = (lib: string): boolean => libraries.some((l) => sameName(l, lib) || sameName(l.split(".")[0]!, lib))
  if (taken(leanRoot)) return { problem: `--namespace ${leanRoot} is a library of ${root}, which the generated workspace requires: choose another root namespace` }
  const proofs = options.proofs
  if (proofs !== null && (taken(proofs.lib) || sameName(proofs.lib, leanRoot))) return { problem: `--proofs ${proofs.lib} is ${sameName(proofs.lib, leanRoot) ? "the root namespace" : `a library of ${root}`}: name the proof library differently` }
  const proofDir = proofs === null ? null : resolve(proofs.dir)
  if (proofs !== null && proofDir !== null && !fileExists(join(proofDir, `${proofs.lib}.lean`))) return { problem: `--proof-dir ${proofs.dir} has no ${proofs.lib}.lean` }
  const { dir: projectDir, tsconfig: tsconfigRel, layout } = projectLayout(tsconfig, leanRoot)
  const workspace = resolve(options.workspace)
  if (workspace === projectDir || projectDir.startsWith(`${workspace}/`)) return { problem: `--workspace ${workspace} would contain the project; choose a directory of its own` }
  // Each run removes files in the workspace: the user's sources are never there, whatever way their folder is written.
  if (proofs !== null && proofDir !== null && isInside(proofDir, workspace)) return { problem: `--proof-dir ${proofs.dir} is in the workspace ${workspace}, which each run makes anew; choose another directory for one of them` }
  const foreign = checkWorkspace(workspace, root) ?? foreignEntry(workspace, leanRoot)
  if (foreign !== null) return foreign
  const tsirDir = join(workspace, "tsir")
  const libs = proofs === null ? [leanRoot] : [leanRoot, proofs.lib]
  /** The workspace in which Lean finds all that the run reads. */
  const read = proofs === null ? workspace : proofsWorkspace(workspace)
  return {
    layout,
    repository: root,
    workspace: read,
    translateNeedsExtract: true,
    async extract() {
      // The project type-checks and extracts; its TSIR and manifest go to
      // <workspace>/tsir (what `ts-lean extract --out` writes).
      try {
        const result = await extracted(tsconfigRel, projectDir)
        const golden = tsirGoldenFiles(result, { prefix: "", source: tsconfigRel, scope: "." })
        // Here, and not in `prepare`: a run extracts once, and may translate and build again. A refused project leaves all as it was.
        const filled = emptyWorkspace(workspace, root, leanRoot)
        if (filled !== null) return step("extract", "fail", filled.problem)
        const stale = staleTsirFiles(tsirDir, new Set(Object.keys(golden.files)))
        mkdirSync(tsirDir, { recursive: true })
        for (const f of stale) rmSync(join(tsirDir, f))
        for (const [f, text] of Object.entries(golden.files)) writeFileSync(join(tsirDir, f), text, "utf8")
        const refusedDecls = result.outcomes.filter((o) => o.status === "refused").length
        const unread = unreadAnnotations(result.program)
        return { ...step("extract", unread.length === 0 ? "pass" : "fail", `${tsconfigRel}: ${golden.manifest.modules.length} modules, ${result.outcomes.length} declaration outcomes (${refusedDecls} refused); TSIR and manifest written to tsir/ in the workspace${unreadDetail(unread)}${documentedDetail(documentedContracts(result.program))}`, refusalFailures({ diagnostics: unread }, layout.sourceRoot), { tsirDir }), ...onlyOf("declarations", unread.map((d) => annotatedBy(result.program.modules, d))) }
      } catch (error) {
        return refusedExtract(error, layout.sourceRoot)
      }
    },
    translate(tsir, gaveUp) {
      // That TSIR, read back through the strict decoder (as `ts-lean translate
      // --tsir` reads it), to <workspace>/<Root>.lean + <Root>/**.
      try {
        const golden = readTsirGoldens((tsir ?? { tsirDir }).tsirDir)
        const { files, translation } = leanCorpusTranslation(golden.manifest, golden.modules, { prefix: "", root: leanRoot, gaveUp })
        const leanModules = new Map([...translation.modules].map(([path, m]) => [path, m.lean]))
        const leanImports = generatedGraph(leanRoot, translation.modules.values())
        const operations = operationsOf(translation)
        const maps = sourceMaps(files)
        const removed = writeLeanTree(workspace, files, leanRoot).removed
        const { count, refusedT } = translatedCounts(maps)
        const failures = defectFailures(translation, layout.sourceRoot)
        return step("translate", failures.length === 0 ? "pass" : "fail", `${golden.modules.length} modules (TSIR ${golden.manifest.schemaVersion}, strict decoder), ${count} declarations translated, ${refusedT} refused by the translator; ${Object.keys(files).length} files written under ${leanRoot}${removed.length === 0 ? "" : `, ${removed.length} no longer generated removed`}`, failures, { manifest: golden.manifest, modules: golden.modules, maps, leanModules, leanImports, operations, declarationsAt: (file, line) => declarationsAt(translation, file, line) })
      } catch (error) {
        if (error instanceof ProjectRefused) return step("translate", "fail", `${error.what}: ${error.diagnostics.length} module(s)`, refusalFailures(error, layout.sourceRoot))
        return step("translate", "fail", noTranslation(error))
      }
    },
    prepare() {
      const spec = { repository: root, packageName, root: leanRoot, oracle: null }
      const problem = prepareWorkspace(workspace, spec)
      if (problem === null && proofs !== null && proofDir !== null) prepareProofs(workspace, spec, proofs.lib, proofDir)
      return problem
    },
    builds: [{ cwd: workspace, targets: [leanRoot] }],
    audits: libs.map((lib) => ({ cwd: read, lib })),
    proofs: proofs === null ? null : proofs.lib,
    generated: { repository: root, plan: () => proofBuild(workspace, { proofs: leanRoot, repository: root, generated: root, root: null }) },
    foreign: proofs === null ? null : { repository: root, workspace: read, base: workspace, plan: () => proofBuild(read, { proofs: proofs.lib, repository: root, generated: workspace, root: leanRoot }) },
    pathsToRelativize: [workspace, projectDir, root],
  }
}

