/** The corpus as a DRT run sees it, and the one way to build the oracle
 * (T-PIPE-05, D-07 Decision 3). `corpusFunctions` needs the translator's
 * oracle table, and ADR-EL-002 forbids `drt -> translate`, so it lives here
 * and not in `@ts-lean/drt`. */

import { realpathSync } from "node:fs"
import { resolve } from "node:path"
import { functionInputDuties, idName, programTypeTable, restingOnKinds, valueCodec } from "@ts-lean/tsir"
import type { Assumption, DeclaredValues, GoldenSchemaDomain, TsirFunction, TsirModule, ValueCodec } from "@ts-lean/tsir"
import { holdsOpenObject, literalPools, SchemaFailure } from "@ts-lean/drt/without-runner"
import type { SchemaModules } from "@ts-lean/drt/without-runner"
import type { DrtFunction, LiteralPools, OracleCommand, SchemaParam } from "@ts-lean/drt"
import { DEFAULT_LEAN_ROOT } from "@ts-lean/translate"
import { LeanToolchainError, LeanToolchainMismatch, LeanToolchainMissing, LeanToolchainTimeout, alteredLine, alteredProgram, checkToolchainVersion, checkToolchainVersionAsync, processToolchain, readLakefile, resolveLake, settleKeptLibrary, toolchainHint } from "../lean/index.ts"
import type { LeanRun, LeanToolchain } from "../lean/index.ts"
import { translating } from "./translation.ts"
import { failedTargets } from "./locate.ts"
import { step } from "./steps.ts"
import type { StepOutcome } from "./steps.ts"

/** PR profile: cases per function with parameters. */
export const PR_CASES = 200
/** Nightly profile: the case floor over the whole corpus (TSL-S3). */
export const NIGHTLY_MIN_TOTAL = 1_000_000

/** Why a plain-call consumer of the corpus (the differential probe: SMT replay, `analyze`) does not run an answered Effect
 * entry: the oracle answers the RUN of the Effect under a services script (EL-COMP-009 §7.6), a request the plain call
 * path does not make, and Node runs it through `TsRunner.runEffect`, not `run`. Only the DRT gate's view
 * (`corpusFunctions(…, { effects: "run" })`, T-P5-11) runs it; every other view lists it as not run with this reason. */
export const EFFECT_NOT_WIRED = "an Effect function is run only by the DRT gate (TsRunner.runEffect under a services script, EL-COMP-009 §7.6), not by a plain call"

/** Which view of the corpus a consumer takes of an answered Effect entry. `run`: the DRT gate's, which runs it through
 * its Effect path (`DrtFunction.effect`, `packages/drt/src/effect-gate.ts`); `refuse` (the default): a plain-call
 * consumer's, which lists it as not run with {@link EFFECT_NOT_WIRED}. */
export interface CorpusView {
  readonly effects?: "run" | "refuse"
  /** `declaredValues` of the front end (T-P6-678). Default: every value of the TSIR type is drawn. */
  readonly declared?: DeclaredValues
}

/** The entries that say what no case may hand in: their note is read, or only their id. */
const FUNCTION_INPUT = /^a:function-input\.(.*)\.\d+$/
const OF_A_VALUE = /^a:(own-keys|prototype)\.(.*)\.\d+$/
const OF_A_RECORD = /^a:realm\.6\./

/** What a comparison with Node reads of the assumptions of a module. The others, and the words of an entry of which only the id is read, decide no case. */
export const assumptionsOfRun = (assumptions: readonly Assumption[]): readonly Assumption[] =>
  assumptions.flatMap((a) => (FUNCTION_INPUT.test(a.id) || OF_A_RECORD.test(a.id) ? [a] : OF_A_VALUE.test(a.id) ? [{ ...a, note: "" }] : []))

/** The corpus as the DRT run sees it: every function/constant with its
 * oracle entry, effect summary and TypeScript file. */
export function corpusFunctions(modules: readonly TsirModule[], sourceRoot: string, view: CorpusView = {}): { functions: DrtFunction[]; codec: ValueCodec; literals: Map<string, LiteralPools> } {
  const runEffects = view.effects === "run"
  const codec = valueCodec(programTypeTable(modules))
  const byId = new Map(modules.flatMap((m) => m.functions.map((f) => [f.id as string, f] as const)))
  const assumed = new Map<string, string>()
  for (const m of modules) for (const a of m.assumptions) {
    const at = FUNCTION_INPUT.exec(a.id)
    if (at !== null) assumed.set(`v:${m.path}#${at[1]}`, `${assumed.get(`v:${m.path}#${at[1]}`) ?? ""}${a.note}`)
  }
  // The table is the same under every root: the oracle this command runs is the corpus's.
  const { oracle } = translating(modules, { root: DEFAULT_LEAN_ROOT })
  const literals = new Map(modules.map((m) => [m.path as string, literalPools(m, codec.types)] as const))
  const assumedKeys = new Set(modules.flatMap((m) => m.assumptions.flatMap((a) => {
    const at = OF_A_VALUE.exec(a.id)
    return at === null ? [] : [`${at[1]} v:${m.path}#${at[2]}`]
  })))
  const kindsAssumed = restingOnKinds(modules)
  const others = new Set(oracle.flatMap((e) => (e.made === undefined ? [] : [e.made.member])))
  const functions = oracle.filter((e) => !others.has(e.key)).map((e): DrtFunction => {
    const key = e.made?.member ?? e.key
    const fn = byId.get(key)
    const maker = e.made === undefined ? undefined : byId.get(`v:${e.module}#${idName(key).split(".")[0]}.constructor`)
    const mutated = new Set<string>(fn?.effects.mutatesParams ?? [])
    // The object of a method is made by the constructor, and is no argument, or it is a record that fills the object (T-P6-659).
    const from = e.made === undefined || e.made.filled !== undefined ? 0 : 1
    const params = [...(maker?.params ?? []), ...(fn?.params.slice(from) ?? [])]
    const places = [...(maker?.params ?? []).map((_, i) => ({ owner: maker!.id, path: [i] })), ...(fn?.params ?? []).map((_, i) => ({ owner: key, path: [i] })).slice(from)]
    return {
      key,
      ...(e.made === undefined ? {} : { oracleKey: e.key, made: { args: e.made.args, ...(e.made.rest === true ? { rest: true } : {}), ...(e.made.filled === undefined ? {} : { filled: e.made.filled }) } }),
      module: e.module,
      name: e.name,
      exportName: e.exportName,
      kind: e.kind,
      exported: e.exported,
      params: e.params,
      paramNames: params.map((p) => p.name),
      ...(view.declared === undefined || view.declared.size === 0 ? {} : { declared: { values: view.declared, places } }),
      ...(fn?.params.at(-1)?.rest === true ? { rest: true } : {}),
      result: e.result,
      throws: e.throws,
      ...(e.callbacks === undefined ? {} : { callbacks: e.callbacks, assumes: assumedOfFunctions([key, ...(maker === undefined ? [] : [maker.id])], byId, assumed) }),
      // The worker of an Effect program makes no other kind of value, and defines no hidden key.
      ...(e.effect !== undefined || kindsAssumed.has(key) ? { kindsKept: true as const } : {}),
      ...ownKeysOf([key, ...(maker === undefined ? [] : [maker.id])], assumedKeys, e.effect === undefined && holdsOpenObject(e.params, codec.types) ? (literals.get(e.module)?.strings ?? []) : undefined),
      refused: e.refused ?? (e.effect !== undefined && !runEffects ? EFFECT_NOT_WIRED : null),
      modulePath: resolve(sourceRoot, e.module),
      mutatesParams: params.flatMap((p, i) => (mutated.has(p.id) ? [i] : [])),
      mutatesCaptures: fn?.effects.mutatesCaptures === true || maker?.effects.mutatesCaptures === true,
      async: fn?.effects.async ?? false,
      ...(e.effect !== undefined && e.refused === null && runEffects ? { effect: e.effect } : {}),
      // realm.8 (T-P6-54): the oracle reads its zone from TSL_ZONE, Node from the process (`zonelessProblem`).
      ...(e.readsLocalTime === true ? { readsLocalTime: true } : {}),
      // H-18 (T-P6-60): the oracle's clock is not Node's, so the cases that read it are excluded.
      ...(e.readsClock === true ? { readsClock: true } : {}),
    }
  })
  return { functions, codec, literals }
}

/** What a case may give the values of `keys` (a member and the constructor of its object) beside the keys of its request: what no entry of them assumes
 * away (T-P6-839). A field that says nothing is left out, as every other one of a declaration. */
function ownKeysOf(keys: readonly string[], assumed: ReadonlySet<string>, names: readonly string[] | undefined): Pick<DrtFunction, "listKeysAssumed" | "hiddenNames"> {
  if (keys.some((key) => assumed.has(`own-keys ${key}`))) return { listKeysAssumed: true }
  return names === undefined || keys.some((key) => assumed.has(`prototype ${key}`)) ? {} : { hiddenNames: names }
}

/** What the entries of `keys` (a member and the constructor of its object), and of every declaration that they can reach, assume of a function that a caller hands in. */
function assumedOfFunctions(keys: readonly string[], byId: ReadonlyMap<string, TsirFunction>, notes: ReadonlyMap<string, string>): { readonly writes: boolean; readonly reads: boolean } {
  const reached = new Set(keys)
  for (const id of reached) for (const [, other] of JSON.stringify(byId.get(id)?.body ?? []).matchAll(/"(v:[^"]+)"/g)) if (byId.has(other!)) reached.add(other!)
  const said = functionInputDuties([...reached].map((id) => notes.get(id) ?? "").join())
  return { writes: said.includes("writes"), reads: said.includes("reads") }
}

/** The files `names` below `sourceRoot` by their real paths, under which Node loads them (`DrtOptions.notEs`, T-P6-626). One that is gone is loaded by nobody. */
export function realFiles(sourceRoot: string, names: readonly string[]): ReadonlyMap<string, string> {
  return new Map(names.flatMap((name) => {
    try {
      return [[realpathSync(resolve(sourceRoot, name)), name] as const]
    } catch {
      return []
    }
  }))
}

/** The functions with their schema input domains (T-P5-12, EL-COMP-011 §6): each domain the manifest records
 * (`schemaDomains`) is attached to its function as a {@link SchemaParam}, with the schema of the
 * module under `sourceRoot` when the const is exported and `Schema.isSchema` holds of it (`SchemaModules.load`); otherwise the
 * schema is undefined, the parameter keeps its TSIR-type inputs and its discharge stays ASSUMED. Of a module that gives
 * no answer the reason is kept: nobody can say what the domain is, and the run fails at the declaration. A function with no domain is returned as it was.
 * `modules` is the caller's, who closes it after the run.
 * `fileOf`: the file that Node runs for a source file (`emittedForm`, T-P6-627). */
export async function withSchemaDomains(modules: SchemaModules, functions: readonly DrtFunction[], domains: readonly GoldenSchemaDomain[], sourceRoot: string, fileOf: (source: string) => string = (source) => source): Promise<DrtFunction[]> {
  const byDecl = new Map<string, SchemaParam[]>()
  for (const d of domains) {
    const loaded = d.schema.exported ? await schemaOf(modules, fileOf(resolve(sourceRoot, d.schema.module)), d.schema.name) : { schema: undefined }
    byDecl.set(d.decl, [...(byDecl.get(d.decl) ?? []), { param: d.param, schemaId: `${d.schema.module}#${d.schema.name}`, ...loaded }])
  }
  return functions.map((f) => {
    const own = byDecl.get(f.key)
    return own === undefined ? f : { ...f, schemaDomains: own }
  })
}

const schemaOf = async (modules: SchemaModules, path: string, name: string): Promise<Pick<SchemaParam, "schema" | "failure">> => {
  try {
    return { schema: await modules.load(path, name) }
  } catch (failure) {
    if (!(failure instanceof SchemaFailure)) throw failure
    return { schema: undefined, failure: failure.message }
  }
}

/** Cases per function with parameters: `--cases`, else the profile's (PR:
 * `PR_CASES`; nightly: the `NIGHTLY_MIN_TOTAL` floor spread over the WHOLE
 * corpus's runnable declarations, one case per constant or nullary one), so
 * a declaration's cases never depend on which others `--only` selects. */
export function profileCases(profile: "pr" | "nightly", cases: number | null, corpus: readonly DrtFunction[]): number {
  if (cases !== null) return cases
  if (profile === "pr") return PR_CASES
  const runnable = corpus.filter((f) => f.exported && f.refused === null)
  const withParams = runnable.filter((f) => f.kind === "function" && f.params.length > 0).length
  const nullary = runnable.length - withParams
  return Math.ceil(Math.max(0, NIGHTLY_MIN_TOTAL - nullary) / Math.max(1, withParams))
}

/** The message for a toolchain error that is data to a command (the tool is
 * missing, has the wrong version, or could not run); `null` for any other error. */
export function toolchainProblem(error: unknown): string | null {
  if (error instanceof LeanToolchainTimeout) return `oracle build timed out after ${seconds(error.timeoutMs / 1000)}s`
  if (error instanceof LeanToolchainMissing || error instanceof LeanToolchainMismatch) return toolchainHint(error)
  if (error instanceof LeanToolchainError) return error.message
  return null
}

/** The bound on the oracle build of `analyze`, in seconds, when neither `--oracle-build-timeout` nor
 * {@link ORACLE_BUILD_TIMEOUT_ENV} says otherwise. A cold `lake build tsl-oracle` takes about a minute on an idle machine
 * (PROTOCOL section 14: about 69 s wall, 300 CPU-seconds) and several on a loaded one; the bound is thirty minutes, an
 * order of magnitude above the loaded cold build, so it fires on a hung `lake`, never on a slow one. */
export const ORACLE_BUILD_TIMEOUT_SECONDS = 1800
/** The environment variable that sets the bound (seconds) when the flag is absent. */
export const ORACLE_BUILD_TIMEOUT_ENV = "TSL_ORACLE_BUILD_TIMEOUT"

/** A bound as the flag and the variable spell it: a positive finite number of seconds (fractions allowed); `null` for
 * any other text. A bound above what the adapter's timers can wait for (2^31 - 1 ms) is accepted here and clamped to
 * that maximum by `processToolchain` (T-RUN-14), so it never becomes a 1 ms kill. */
export function parseOracleBuildTimeout(text: string): number | null {
  if (!/^\s*(?:\d+(?:\.\d*)?|\.\d+)\s*$/.test(text)) return null
  const n = Number(text)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** The bound in force: the explicit one (`--oracle-build-timeout`), else {@link ORACLE_BUILD_TIMEOUT_ENV} (an invalid
 * value throws, so `analyze` can refuse it as a usage error), else {@link ORACLE_BUILD_TIMEOUT_SECONDS}. */
export function oracleBuildTimeoutSeconds(explicit?: number, env: Readonly<Record<string, string | undefined>> = process.env): number {
  if (explicit !== undefined) return explicit
  const fromEnv = env[ORACLE_BUILD_TIMEOUT_ENV]
  if (fromEnv === undefined || fromEnv === "") return ORACLE_BUILD_TIMEOUT_SECONDS
  const parsed = parseOracleBuildTimeout(fromEnv)
  if (parsed === null) throw new Error(`${ORACLE_BUILD_TIMEOUT_ENV} must be a positive number of seconds, got ${JSON.stringify(fromEnv)}`)
  return parsed
}

/** `3` for 3, `0.5` for 0.5: a bound as the reason spells it. */
const seconds = (n: number): string => String(Number(n.toFixed(3)))

/** What bounds and interrupts an oracle build. */
export interface OracleBuildOptions {
  /** The bound on each `lake` call of the build, in seconds. Default: {@link oracleBuildTimeoutSeconds}. */
  readonly timeoutSeconds?: number
  /** Aborts an asynchronous build (the lake it started is killed). */
  readonly signal?: AbortSignal
}

/** Why `root` cannot provide `TsLean` and `tsl-oracle` (it has no readable `lakefile.toml`), as the reason every Lean side
 * carries. The one text for the corpus oracle and the generated workspaces of `--project` and `--bench`. */
export function noRepositoryReason(root: string): string {
  return `--root ${root} has no lakefile.toml (it must be this repository, which provides TsLean)`
}
const hasLakefile = (root: string): boolean => {
  try {
    readLakefile(root)
    return true
  } catch {
    return false
  }
}

/** The production toolchain with the oracle build's bound. */
export const boundedToolchain = (timeoutSeconds: number | undefined): LeanToolchain =>
  processToolchain(resolveLake(), { timeoutMs: Math.max(1, Math.round(oracleBuildTimeoutSeconds(timeoutSeconds) * 1000)) })

/** What Lean gave up on in a failed build, by TSIR id (`gaveUpIn`). */
export type GaveUp = (build: LeanRun) => ReadonlyMap<string, string>

/** The oracle is built from the compiled files of `root`, which a run that trusted code of others may have left changed (T-P6-472). */
function settle(root: string): (build: LeanRun) => LeanRun {
  const kept = settleKeptLibrary(root)
  if ("problem" in kept) throw new LeanToolchainError(kept.problem, ["lake", "build"])
  if (kept.removed !== null) console.error(`ts-lean: ${kept.removed}`)
  return (build) => {
    const problem = kept.disturbed()
    if (problem !== null) throw new LeanToolchainError(problem, ["lake", "build"])
    return build
  }
}

/** `lake build tsl-oracle` in `root` through the port (after
 * `checkToolchainVersion`): the executable's `OracleCommand`, or a failed
 * `build` outcome whose detail is the message (the toolchain problem, or the
 * build's diagnostics and output). A failing build or an unusable toolchain
 * is data, never a throw; any other error propagates. */
export function buildOracle(tc: LeanToolchain, root: string, gaveUp: GaveUp = () => new Map()): OracleCommand | StepOutcome<never> {
  let build
  try {
    checkToolchainVersion(tc, root)
    const undisturbed = settle(root)
    build = undisturbed(tc.build(root, ["tsl-oracle"]))
  } catch (error) {
    const problem = toolchainProblem(error)
    if (problem === null) throw error
    return step("build", "fail", problem)
  }
  return oracleOrFailure(build, root, gaveUp)
}

function oracleOrFailure(build: LeanRun, root: string, gaveUp: GaveUp): OracleCommand | StepOutcome<never> {
  if (build.exit !== 0) {
    // First, for a reader of the first lines only (`oracle unavailable: …`): the warnings of every library stand before it.
    const memory = failedTargets(build).filter((t) => t.outOfMemory).map((t) => `${t.target} was not built: ${t.unlocated.join(" | ")}`)
    const shown = [...memory, ...build.diagnostics.map((d) => `${d.severity}: ${d.file}:${d.line}:${d.column}: ${d.message}`), ...build.lines]
    return { ...step("build", "fail", `lake build tsl-oracle failed (exit ${build.exit}):\n${shown.join("\n")}`), gaveUp: gaveUp(build) }
  }
  const altered = alteredOracle(root)
  if (altered !== null) return { ...step("build", "fail", altered), noResult: true }
  return { command: resolve(root, ".lake/build/bin/tsl-oracle"), args: [], cwd: root }
}

/** Why the `tsl-oracle` that lies in `root` must not be asked: it is not the program that its build made (T-P6-636). */
export const alteredOracle = (root: string): string | null => alteredLine(alteredProgram(root, "tsl-oracle"), "the answers of Lean may be those of another program")

/** Why there is no oracle. With `noResult` the run must not go on without one either: what lies there is not what was built. */
export interface NoOracle {
  readonly unavailable: string
  readonly noResult?: true
}

/** {@link buildOracle} that does not block the event loop (through the adapter's `buildAsync` and `versionAsync` when it
 * has them), so a signal reaches the caller while `lake` runs and `options.signal` can stop the build. An interrupted
 * build rejects (it is not data: the run is ending). */
export async function buildOracleAsync(tc: LeanToolchain, root: string, options: { readonly signal?: AbortSignal } = {}, gaveUp: GaveUp = () => new Map()): Promise<OracleCommand | StepOutcome<never>> {
  let build
  try {
    await checkToolchainVersionAsync(tc, root, options)
    const undisturbed = settle(root)
    build = undisturbed(tc.buildAsync === undefined ? tc.build(root, ["tsl-oracle"]) : await tc.buildAsync(root, ["tsl-oracle"], options))
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    const problem = toolchainProblem(error)
    if (problem === null) throw error
    return step("build", "fail", problem)
  }
  return oracleOrFailure(build, root, gaveUp)
}

/** Narrows `buildOracle`'s result. */
export const isOracleCommand = (r: OracleCommand | StepOutcome<never>): r is OracleCommand => "command" in r

/** The corpus oracle for a run that may not have one (T-RUN-03, D-06 Decision 6): the built executable, or why there
 * is none, as the reason every Lean side then carries (`oracle unavailable: <the toolchain problem, or the build's
 * first error>`). Never throws a toolchain problem; the build time is the caller's to record. */
export function corpusOracle(root: string, options: OracleBuildOptions = {}): OracleCommand | NoOracle {
  if (!hasLakefile(root)) return { unavailable: `oracle unavailable: ${noRepositoryReason(root)}` }
  let built: OracleCommand | StepOutcome<never>
  try {
    built = buildOracle(boundedToolchain(options.timeoutSeconds), root)
  } catch (error) {
    return { unavailable: `oracle unavailable: ${toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))}` }
  }
  return corpusOracleOf(built)
}

/** {@link corpusOracle} that does not block the event loop (`analyze`'s way: a signal interrupts it). An interrupted
 * build rejects. */
export async function corpusOracleAsync(root: string, options: OracleBuildOptions = {}): Promise<OracleCommand | NoOracle> {
  if (!hasLakefile(root)) return { unavailable: `oracle unavailable: ${noRepositoryReason(root)}` }
  let built: OracleCommand | StepOutcome<never>
  try {
    built = await buildOracleAsync(boundedToolchain(options.timeoutSeconds), root, options.signal === undefined ? {} : { signal: options.signal })
  } catch (error) {
    if (options.signal?.aborted === true) throw error
    return { unavailable: `oracle unavailable: ${toolchainProblem(error) ?? (error instanceof Error ? error.message : String(error))}` }
  }
  return corpusOracleOf(built)
}

function corpusOracleOf(built: OracleCommand | StepOutcome<never>): OracleCommand | NoOracle {
  if (isOracleCommand(built)) return built
  const lines = built.detail.split("\n").filter((l) => l.trim() !== "")
  return { unavailable: `oracle unavailable: ${lines.slice(0, 2).join(" - ")}`, ...(built.noResult === true ? { noResult: true } : {}) }
}
