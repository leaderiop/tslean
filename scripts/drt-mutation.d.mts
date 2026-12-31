// Type surface of scripts/drt-mutation.mjs for workspace typecheck imports
// (the harness itself is plain ESM JavaScript run by Node; T-P4-07).

export interface TranslatorMutant {
  readonly id: string
  readonly kind: "translator"
  readonly op: string
  readonly file: string
  readonly line: number
  readonly module: string
  readonly decl: string
  readonly original: string
  readonly mutated: string
  readonly needsMutantModule?: boolean
}

export interface ModelMutant {
  readonly id: string
  readonly kind: "model"
  readonly op: string
  readonly bug: string
  readonly target: string
  readonly edits: readonly { readonly file: string; readonly hits: number; readonly text: string }[]
  readonly needsMutantModule: true
}

export interface CorpusFile {
  readonly file: string
  readonly text: string
  /** Set on the entries of the synthetic backward program (its sources and its generated Lean): hashed, not enumerated. */
  readonly program?: true
}

/** One line edit of a post-state mutant: 1-based `line` of the ORIGINAL text, `mutated` may hold two lines. */
export interface PostEdit {
  readonly file: string
  readonly line: number
  readonly original: string
  readonly mutated: string
}

export type PostOp = "post-ok-stale" | "post-throw-stale" | "post-swapped" | "post-short" | "post-long"

export interface PostStateMutant {
  readonly id: string
  readonly kind: "post-state"
  readonly op: PostOp
  readonly file: string
  readonly module: string
  readonly decl: string
  /** `v:<module>#<decl>`, the key of the declaration in a DRT report. */
  readonly key: string
  readonly target: string
  readonly params: readonly string[]
  /** The divergence kinds (or `harness`) that kill it. */
  readonly expected: readonly string[]
  readonly edits: readonly PostEdit[]
  readonly program?: "corpus" | "synthetic"
}

export interface BackwardDecl {
  readonly decl: string
  readonly source: string
  readonly key: string
  readonly mutated: readonly { readonly name: string; readonly type: string }[]
}

/** The scratch-only Lean module holding the model mutants' buggy definitions. */
export const MUTANT_LEAN: string
/** The model mutants: the TsLean definition redirected and its buggy copy. */
export const MODEL_MUTANTS: readonly { readonly op: string; readonly target: string; readonly replacement: string; readonly bug: string }[]
/** Mutant id → the argument that no input distinguishes it. */
export const EQUIVALENT: Readonly<Record<string, string>>
/** Every translator mutation site of one generated corpus file. */
export function enumerateFile(text: string, file: string): TranslatorMutant[]
/** One model mutant per library definition, redirecting every corpus reference. */
export function enumerateModel(files: readonly CorpusFile[]): ModelMutant[]
/** file → the TypeScript modules whose declarations can reach it. */
export function reachers(files: readonly CorpusFile[]): (file: string) => string[]

/** The five post-state mutant classes, in report order. */
export const POST_OPS: readonly PostOp[]
/** The divergence kinds (or `harness`) that kill each class. */
export const POST_EXPECTED: Readonly<Record<PostOp, readonly string[]>>
/** The backward-mode declarations of one generated module file, found by structure. */
export function backwardDecls(text: string): BackwardDecl[]
/** Every post-state mutant of one program's generated Lean files (module files and their oracle files). */
export function enumeratePostState(files: readonly CorpusFile[]): PostStateMutant[]
/** The mutated text of every file a post-state mutant edits. */
export function postMutantTexts(mutant: { readonly id: string; readonly edits: readonly PostEdit[] }, byFile: ReadonlyMap<string, string>): Map<string, string>
/** The post classes without a mutant. */
export function emptyPostClasses(mutants: readonly { readonly op: string }[]): PostOp[]
/** The shape of backward function each class needs a target of. */
export const POST_SHAPES: Readonly<Record<PostOp, string>>
/** One loud line per post class without a target. */
export function emptyPostMessages(post: { readonly program: "corpus" | "synthetic"; readonly mutants: readonly { readonly op: string }[] }): string[]
/** The post-state targets: the corpus's backward functions, else the synthetic program's. */
export function postTargets(files: { readonly corpus: readonly CorpusFile[]; readonly synthetic: readonly CorpusFile[] }): { readonly program: "corpus" | "synthetic"; readonly mutants: PostStateMutant[] }
/** The status of a post-state mutant from the DRT report of its run. */
export function judgePost(
  mutant: { readonly key: string; readonly expected: readonly string[] },
  report: { readonly divergences: readonly { readonly key: string; readonly kind: string; readonly status: string; readonly caseIndex: number; readonly occurrences?: number; readonly input?: unknown; readonly detail?: string; readonly minimal?: { readonly input?: unknown; readonly node?: string; readonly lean?: string; readonly detail?: string } | null }[]; readonly harness: readonly { readonly key: string; readonly caseIndex: number; readonly input: unknown; readonly detail: string }[] },
): { readonly status: "killed" | "survived"; readonly killedBy?: { readonly key: string; readonly kind: string; readonly casesToDetect: number; readonly detail?: string }; readonly detail?: string }
/** The synthetic backward program as the script uses it (the shared module of `packages/cli/test/support`, or a stub of it). */
export interface SyntheticProgram {
  readonly PROGRAM_SOURCES: readonly string[]
  readonly programLean: () => readonly { readonly file: string; readonly text: string }[]
  readonly [member: string]: unknown
}
/** The parsed command line. */
export interface MutationArgs {
  readonly root: string | null
  readonly profile: "pr" | "nightly"
  readonly seed: string | null
  readonly cases: string | null
  readonly only: readonly string[]
  readonly jobs: number
  readonly out: string
  readonly from: string | null
  readonly all: boolean
  readonly scope: "all" | "program"
  readonly list: boolean
  readonly keep: boolean
}
/** Parses the arguments after the script name (throws on a usage error). */
export function parseArgs(argv: readonly string[]): MutationArgs
/** The script: resolves to its exit code (0 all killed, 1 a survivor / an empty post class / an error, 2 usage or build).
 * `deps.program` replaces the synthetic backward program, `deps.equivalent` the equivalence claims of the default root, `deps.register` those of any root
 * (test seams). */
export function main(argv: readonly string[], deps?: { readonly program?: SyntheticProgram; readonly equivalent?: Readonly<Record<string, string>>; readonly register?: Readonly<Record<string, string>>; readonly build?: unknown; readonly drt?: unknown }): Promise<number>
/** The files the mutants are found in and made from: the generated Lean and the synthetic program (sources and generated Lean). */
export function corpusFiles(root: string, program?: SyntheticProgram): CorpusFile[]
/** `corpusFiles` without the synthetic program's entries. */
export function leanCorpus(files: readonly CorpusFile[]): CorpusFile[]
/** The oracle files of the generated corpus. */
export function corpusOracleFiles(root: string): CorpusFile[]
/** What a run of a corpus mutant gave. */
export interface CorpusResult {
  readonly status: string
  readonly modules: readonly string[]
  readonly run: { readonly cases: number; readonly agree: number; readonly outside: number; readonly divergences: number; readonly flaky: number; readonly harness: number; readonly cutShort?: number }
  readonly killedBy?: { readonly key: string; readonly kind: string; readonly casesToDetect: number | null; readonly occurrences?: number; readonly minimalInput?: unknown; readonly node?: string | null; readonly lean?: string | null }
  readonly detail?: string
}
/** The status of a corpus mutant from the DRT report of its run and of the unmutated run (T-P4-13): a confirmed
 * divergence kills; a flaky or harness record is an error; an outside count above the unmutated run's kills
 * (`outside-drift`, the outside pin of EL-COMP-009 §8.6); the rest is uncompared, outside-only or survived. `declarations`:
 * those that can reach the mutant's own (null: it is judged on its modules alone). */
export function judgeCorpusRun(
  report: import("../packages/drt/src/report.ts").DrtReport,
  baseline: import("../packages/drt/src/report.ts").DrtReport | null,
  modules: readonly string[],
  declarations?: readonly string[] | null,
): CorpusResult & { readonly status: "killed" | "error" | "uncompared" | "outside-only" | "survived" }
/** The record of a mutant that survived the PR profile (`pr`), once its nightly run is judged (T-P4-28). */
export function escalated(pr: CorpusResult, nightly: CorpusResult): CorpusResult & { readonly profile?: "nightly"; readonly pr?: CorpusResult["run"]; readonly nightly?: { readonly status: string; readonly run: CorpusResult["run"] | null; readonly detail?: string } }
/** The declarations (`v:<module>#<name>`) whose run can reach declaration `decl` of module `module` (T-P4-28). */
export function declarationReachers(files: readonly { readonly file: string; readonly text: string }[]): (module: string, decl: string) => string[]

/** Any mutant of the enumeration. */
export type Mutant = TranslatorMutant | ModelMutant | PostStateMutant
/** What the run of a mutant covers: its modules, and the declarations it is judged on (null: its modules alone). */
export function scopeOf(lean: readonly CorpusFile[]): (mutant: Mutant) => { readonly modules: readonly string[]; readonly declarations: readonly string[] | null }
/** Every mutant of the corpus under `root`, in report order. `files` is `corpusFiles(root, prog)`. */
export function enumerateMutants(root: string, files: readonly CorpusFile[], prog?: SyntheticProgram): {
  readonly lean: CorpusFile[]
  readonly oracleFiles: CorpusFile[]
  readonly post: { readonly program: "corpus" | "synthetic"; readonly mutants: PostStateMutant[] }
  readonly all: Mutant[]
}
/** The committed report, relative to the root. */
export const DEFAULT_OUT: string
/** The command that makes the committed report again. */
export const REGENERATE: string
/** The totals of a report. */
export interface Totals {
  readonly mutants: number
  readonly killed: number
  readonly killedNightly: number
  readonly survived: number
  readonly equivalent: number
  readonly uncompared: number
  readonly outsideOnly: number
  readonly unreachable: number
  readonly stillborn: number
  readonly errors: number
  readonly wrongEquivalenceClaims: number
  readonly staleEquivalenceClaims: number
  readonly killRate: number
}
/** The totals from the mutants of a report and the number of stale equivalence claims. */
export function totalsOf(mutants: readonly { readonly status: string; readonly equivalence?: string | null; readonly profile?: string }[], staleEquivalenceClaims: number): Totals
/** The one line that a run and check-step 86 print of the totals. */
export function summaryOf(totals: Totals): string
/** The report at `file`, or what is wrong with it. */
export function readReport(file: string): { readonly report: KeyedReport; readonly problem?: undefined } | { readonly report?: undefined; readonly problem: string }
/** Is the committed report complete, passing, of the default settings and of the current mutants, and is each key the current one? */
export function checkFresh(root: string, out?: string, prog?: SyntheticProgram, options?: { readonly scope?: "all" | "program"; readonly claims?: Readonly<Record<string, string>> }): { readonly code: 0 | 1 | 2; readonly message: string }
/** A report whose results carry their keys (`tsl-drt-mutation/1`, T-P6-402), as far as the tests read it. */
export interface KeyedReport {
  readonly format: string
  /** What the report says of itself, and the results that were older than a shared input when it was written. */
  readonly claim: string
  readonly olderThanShared: { readonly results: number; readonly changed: readonly string[]; readonly mutants: readonly string[] }
  readonly inputs: { readonly program: Readonly<Record<string, Readonly<Record<string, string>>>>; readonly shared: Readonly<Record<string, Readonly<Record<string, string>>>> }
  readonly mutants: readonly { readonly id: string; readonly status: string; readonly profile?: string; readonly modules?: readonly string[]; readonly equivalence?: string | null; readonly key: { readonly mutation: string; readonly program: string; readonly shared: string } }[]
  readonly [field: string]: unknown
}
