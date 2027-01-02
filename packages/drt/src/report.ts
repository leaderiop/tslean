/** The report of a run: its form, its texts, the merging of its parts and its pin. Nothing here runs a program (`without-runner.ts`). */

import { idModule, pushAll, reportedJson, reportedText } from "@ts-lean/tsir"
import type { TslValue } from "@ts-lean/tsir"
import { DEFAULT_MAX_DEPTH, DEPTH_LIMIT, VALUE_LIMIT } from "./arbitrary.ts"
import { CALL_SITUATIONS, INPUT_SITUATIONS } from "./as-called.ts"
import { CLOCK_READ, stuckText } from "./compare.ts"
import type { DivergenceKind, LeanAnswer, NodeCapture } from "./compare.ts"
import { CONFIRMED_ENDLESS, DEFAULT_SETTLE_MS, RETRY_FACTOR, shortLimit } from "./given-time.ts"
import type { DrtOptions } from "./run.ts"

/** One TSIR module the run read: its path and `moduleHash` (EL-COMP-009 §8.6). */
export interface DrtModuleHash {
  readonly path: string
  readonly tsirHash: string
}

/** The text a crash answer starts with when the oracle executable could not be started at all (missing, not
 * executable): the model did not leave its fragment, there was no model to ask (T-RUN-03 review F2). */
export const ORACLE_START_FAILURE = "oracle could not start: "

/** The start failure carried by a `crash` answer (`oracle could not start: <message>`), or `null`. */
export const oracleStartFailure = (answer: LeanAnswer): string | null => (answer.k === "crash" && answer.detail.startsWith(ORACLE_START_FAILURE) ? answer.detail : null)

/** The DRT evidence of one schema input domain (T-P5-12): raw facts, no claim level (D-08: the DRT report is raw
 * evidence). `drawn`: `schema` when the run drew the parameter from its loaded schema, `type` when the schema did not
 * load (not exported, or not an Effect schema) and the parameter was drawn from its TSIR type. `cases`: the cases whose
 * argument was checked against the schema's validator (`Schema.is`; 0 when drawn from the type or not run); `outside`:
 * how many of them it rejected. */
export interface DrtInputDomain {
  readonly decl: string
  readonly param: number
  readonly schemaId: string
  readonly drawn: "schema" | "type"
  readonly cases: number
  readonly outside: number
}

export interface FunctionReport {
  readonly key: string
  readonly seed: number
  readonly cases: number
  /** Of these, how many were given and not drawn ({@link DrtOptions.given}), and how many of them agreed on a value. `same`: how many
   * more are equal to another case, so that they were compared with it. `inexact`: how many of both were
   * compared on a copy that is not exactly the input ({@link DrtOptions.givenInexact}). `left`: how many are no case, by reason. Absent: none was given. */
  readonly given?: { readonly cases: number; readonly ok: number; readonly same?: number; readonly inexact?: number; readonly left?: Readonly<Record<string, number>> }
  /** How many different answers the cases in `ok` gave: the result, and what the call left in the arguments it writes. Only with {@link DrtOptions.countAnswers},
   * and of no Effect function. */
  readonly answers?: number
  readonly distinctInputs: number
  /** Agreeing normal completions and agreeing throws. */
  readonly ok: number
  readonly throw: number
  /** The agreeing cases in which a place of type `void` held a value in Node (T-P6-262): that value was not compared.
   * Absent: none. */
  readonly dropped?: number
  readonly outOfModel: number
  readonly outside: Readonly<Record<string, number>>
  readonly outOfModelRatio: number
  readonly divergences: number
  readonly harness: number
  /** Of the cases with no answer, how many got no full limit, because {@link CONFIRMED_ENDLESS} others of the declaration had
   * none within it (T-P6-408, EL-COMP-009 §8.5). They are in `outside` or `divergences` as well. Absent: none. */
  readonly cutShort?: number
  /** The parameters whose values were drawn less deep than those of other types, since further ones are too large or too deep, each with the
   * depth; -1: its smallest values only (`shallowerDepth`, T-P6-448, T-P6-496). Absent: none. */
  readonly shallower?: readonly { readonly param: number; readonly depth: number }[]
  /** The same of what the ports of an Effect function give, by its name (`Db.get`, T-P6-496). Absent: none. */
  readonly shallowerReplies?: readonly { readonly of: string; readonly depth: number }[]
  /** How many cases were in each situation, and how many of them are in {@link outside} and compare nothing (T-P6-313). Absent: none. */
  readonly situations?: Readonly<Record<string, SituationCount>>
  /** What no case of this function shows ({@link notComparedOf}, T-P6-610). Absent: nothing beyond the blind spots of the run. */
  readonly notCompared?: readonly string[]
}

/** The cases in a situation that a defect may need (T-P6-313): when all of them are outside the model, the situation is a blind spot. */
export interface SituationCount {
  readonly cases: number
  readonly outside: number
}

export interface DivergenceRecord {
  readonly key: string
  readonly kind: DivergenceKind
  readonly functionSeed: number
  readonly caseIndex: number
  /** How many of the function's cases diverged with this kind. */
  readonly occurrences: number
  readonly input: readonly unknown[]
  /** How Node was called with that input and with the minimal one ({@link CALL_SITUATIONS}): neither shows it. Absent: as they stand. */
  readonly calledWith?: readonly string[]
  readonly detail: string
  /** `confirmed`: the re-run on a fresh worker and oracle reproduced it;
   * `flaky`: it did not (a harness defect: the gate fails either way). */
  readonly status: "confirmed" | "flaky"
  readonly minimal: {
    readonly input: readonly unknown[]
    readonly calledWith?: readonly string[]
    readonly detail: string
    readonly node: string
    readonly lean: string
    readonly shrinks: number
    readonly path: string
  } | null
  /** Why a smaller input was not looked for to the end (T-P6-496): the engine had no stack left for a step, which another run may have. */
  readonly shrinkEnded?: string
  readonly replay: string
}

export interface HarnessRecord {
  readonly key: string
  readonly caseIndex: number
  readonly input: readonly unknown[]
  readonly detail: string
}

/** `/2` (T-P6-411): the verdict `nothing-compared`, `totals.exported` and `totals.compared`, and `exported` of an entry of
 * `notRun`. */
export const DRT_REPORT_FORMAT = "tsl-drt-report/2"

/** A declaration that was not run. `exported`: a caller outside the module can call it, so the run owed it a comparison. */
export interface NotRun {
  readonly key: string
  readonly exported: boolean
  readonly reason: string
}

/** Whether at least one case of a function was compared with Node: both sides answered, and agreed or did not. */
export const wasCompared = (f: Pick<FunctionReport, "ok" | "throw" | "divergences">): boolean => f.ok + f.throw + f.divergences > 0

/** The modules that export a function of which none was compared, sorted. */
export function modulesNotCompared(report: Pick<DrtReport, "functions" | "notRun">): string[] {
  const compared = new Map<string, boolean>()
  const see = (key: string, was: boolean): void => {
    const module = idModule(key) ?? key
    compared.set(module, (compared.get(module) ?? false) || was)
  }
  for (const f of report.functions) see(f.key, wasCompared(f))
  for (const n of report.notRun) if (n.exported) see(n.key, false)
  return [...compared].filter(([, was]) => !was).map(([m]) => m).sort()
}

export interface DrtReport {
  readonly format: typeof DRT_REPORT_FORMAT
  /** The TSIR modules the run read, sorted by path. */
  readonly modules: readonly DrtModuleHash[]
  readonly profile: string
  readonly seed: number
  readonly casesPerFunction: number
  readonly timeoutMs: number
  /** `nothing-compared`: nothing failed, and of the exported functions none was compared, so there is no agreement either
   * (T-P6-411, EL-COMP-009 §8.6). A program without an exported function has nothing to compare and passes. */
  readonly verdict: "pass" | "fail" | "nothing-compared"
  readonly totals: {
    /** The exported functions (and constants) of the run, and those of them with a compared case ({@link wasCompared}). */
    readonly exported: number
    readonly compared: number
    /** The declarations that ran. */
    readonly functions: number
    readonly cases: number
    readonly agree: number
    readonly ok: number
    readonly throw: number
    /** The sum of `FunctionReport.dropped`; absent: 0. */
    readonly dropped?: number
    readonly outOfModel: number
    readonly outside: Readonly<Record<string, number>>
    /** The sums of `FunctionReport.situations`: every situation a run counts, one that no case was in too. */
    readonly situations: Readonly<Record<string, SituationCount>>
    readonly divergences: number
    readonly flaky: number
    readonly harness: number
    /** The sums of `FunctionReport.given.left`: calls that somebody made and that were not compared. Absent: none. */
    readonly left?: Readonly<Record<string, number>>
    /** The sum of `FunctionReport.given.inexact`. Absent: none. */
    readonly inexact?: number
  }
  readonly functions: readonly FunctionReport[]
  readonly notRun: readonly NotRun[]
  /** One record per schema input domain of a declaration the run read (T-P5-12, EL-COMP-011 §6), sorted by
   * declaration then parameter: raw evidence (how the parameter was drawn, how many arguments were checked against
   * the schema and how many it rejected), never a level; `claims.judgeInputDomain` in the CLI decides whether it
   * discharges the input-domain assumption. Every report this module writes has it; absent (a report from before
   * T-P5-12): no domain was recorded. */
  readonly inputDomains?: readonly DrtInputDomain[]
  /** The zone the run was in (`DrtOptions.zone`'s name, T-P6-54): a Date program's local-time answers are this zone's.
   * `UTC` for a run that states no zone of a program that reads local time (admitted only in UTC, `zonelessProblem`).
   * Absent: the run stated none and the program reads no local time. */
  readonly zone?: string
  /** Set where the sources ran although TypeScript writes another module form for some of them (`DrtOptions.sourcesRan`, T-P6-627). */
  readonly sourcesRan?: SourcesRan
  /** The files of `DrtOptions.notEs` that this run loaded as ES modules, sorted; `blindSpots` says what that hides (T-P6-626). Absent: none. */
  readonly ranAsEs?: readonly string[]
  /** Those of which Node did not say it: it has no hook for that (before 22.15), or could not read the file (T-P6-626). Absent: none. */
  readonly mayHaveRunAsEs?: readonly string[]
  readonly warnings: readonly string[]
  readonly blindSpots: readonly string[]
  readonly divergences: readonly DivergenceRecord[]
  readonly harness: readonly HarnessRecord[]
}

export const sortedRecord = <T>(m: ReadonlyMap<string, T>): Record<string, T> => Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** The blind spots every report states (ADR-EL-014: "reports state … known
 * blind spots"), among them the two generator properties the ADR does not
 * promise since CCR-EL-284 (function-typed inputs; what is shared). */
export const BLIND_SPOTS: readonly string[] = [
  "record field order of an answer: both encoders emit declaration order (EL-COMP-009 §4), so a JavaScript object whose own-key order differs from the declaration is not detected; the arguments of a call are given in both orders, and the report counts those cases (key-order, §8.7)",
  "post-state is compared only for the parameters the effect summary declares mutated (the oracle answers okPost / throwPost for a backward-mode declaration, EL-COMP-009 §7.2, ADR-EL-012); any other argument mutation is a shape divergence",
  "an optional record field that is absent and one holding undefined compare equal (EL-COMP-009 §7.4)",
  "a value at a place of type void: the model drops it (TsLean.JsVoid), so it is not compared, and an agreeing case where Node held one is counted (dropped)",
  "outcomes outside the model (Lean fail/none/timeout/crash, Node call-stack RangeError) are counted, not compared",
  `deep values: a generated value has at most ${DEPTH_LIMIT} levels, and behind ${DEFAULT_MAX_DEPTH} references to a declaration only the smallest value of the declaration stands, so a type that holds itself has far fewer: a defect that needs a deeper value is not found; a declaration whose smallest input has more than ${DEPTH_LIMIT} is not run, and a type that would have more is drawn less deep, with a warning; a parameter drawn from its Effect schema is as deep as Effect draws it (EL-COMP-009 §8.7)`,
  "module-level state: a module's calls share one worker unless its effect summary says a function mutates captured state",
  "only exported declarations run: the rest are reached only through the exported ones",
  "class members: a method and a get accessor run on an object that the constructor of the class has just made (T-P6-610); where `new` gives the fields no value (the class and those that it extends have no constructor and no initialiser, T-P6-659), the object is made without `new`: its fields are filled with drawn values (the situation fields-filled), and that other code gives them only values that belong together (a method, a cast, a decoder) is not seen, so an input may be one that no program makes; none runs where the model has no constructor and the TSIR does not say so, where the class is not exported, or where the member writes the object; each case makes an object of its own and calls one member once, and a write to a private #field of it is not seen: a defect there shows only through a module function that uses the class",
  "an extra own property of a plain object at a declared plain record type (an interface, an alias, an object type) in the result or the thrown value is not compared: structural typing lets a value that is not a fresh literal hold more keys, the translation converts it to the record, and verified code never reads the others (R-Exact, EL-COMP-007 §6); an instance of a class admitted as a record and an argument after the call are still held to their declared keys (T-P6-69)",
  "an instance of a class admitted as a record is compared by its own enumerable data properties where the declared type reads that class's record; the prototype is checked by the class name, not by identity; the facts inside the instance (a nested instance, an accessor, symbol keys, a hole) are still reported (T-P6-49, T-P6-63)",
  "what the copy from the worker leaves out of a result: a missing prototype (the copy has Object.prototype), a named property of an array and a property that is not enumerable (EL-COMP-009 §4, T-P6-421)",
  "argument aliasing: a request is a tree; in every second case Node is called with equal objects of the arguments made one object, and the report counts those cases (aliases). Not shared: an argument the declaration writes, which its caller owes unshared (R-UniqueParam), and what a port stub answers (EL-COMP-009 §8.7, ADR-EL-014)",
  "functions that a caller hands in: a parameter that is a function gets one that gives one of three answers, by all its arguments, never throws, and writes an object that it is given or reads further arguments only where no entry a:function-input assumes that it does not; what no case shows of a declaration stands beside it (notCompared); a function inside a record, a list or another value is not drawn, and the declaration is listed under notRun (EL-COMP-009 §8.7)",
  "a function or a port operation that answers two equal calls differently: no case holds one (a function that is handed in answers by its arguments, a port stub answers one reply), so agreement says nothing of a declaration given a function that reads a clock, randomness or state it keeps; the verify report lists that assumption at each call of a given function (`a:function-input.…`, EL-COMP-013 §3, T-P6-91)",
  "Effect functions run under sampled port stubs, never the module's own Layers; each port operation answers one reply per case, whatever its arguments; the arguments of the model's port calls are checked against Node's, but their order and multiplicity, and a call Node made that the model does not make, are not compared (EL-COMP-009 §7.6 Decisions 1 and 2, T-P5-11)",
]

/** The sources ran and not the output of the project's compiler: why, and the files that TypeScript does not take for ES modules (T-P6-627). */
export interface SourcesRan {
  readonly why: string
  readonly files: readonly string[]
}

/** What a run does not show of files that Node ran as ES modules and TypeScript takes for CommonJS modules, or for either (T-P6-626). `unsure`: Node did not
 * say in which form it ran them. */
export const otherFormBlindSpot = (files: readonly string[], unsure = false): string =>
  `the module form: TypeScript does not take these files for ES modules, and this run ${unsure ? "may have" : "has"} loaded them as such: ${files.join(", ")}. Nobody can write the exports of an ES module, so an agreement says nothing about code that writes an export of one of them, which an entry a:unwritten excludes`

/** What a run does not show of a parameter that is drawn from an Effect schema (T-P6-868). */
export const SCHEMA_BLIND_SPOT = "a parameter drawn from an Effect schema: the schema is code of the program, and it alone gives the inputs and takes them, so agreement holds for a module that does not work against ts-lean on purpose; one that does can choose the inputs that agree (EL-COMP-009 §8.3)"

/** An oracle that wrote `n` lines more than it was asked for. */
export const tooManyLines = (n: number): string => `the oracle wrote ${n} answer line(s) with no request pending: answers cannot be paired with requests (EL-COMP-009 §7.1)`


/** The report's wording of a settle the runner gave up (T-P6-281): no statement about the module, so no `fault`. */
export function describeUndecided(message: string, afterCall: number): string {
  return `whether the module leaves a runner fault is undecided: ${JSON.stringify(message)} (after call ${afterCall})`
}

/** The prefix of the warning a fault becomes when `FAULT_SEVERITY` is `warning` (`mergeReports` keeps them). */
export const FAULT_WARNING = "runner fault: "

/** The warning for a module that still held timers or requests when the runner's settle gave up (T-RUN-03 gap A): a fault
 * they raise later is not observable, so the run says so, deterministically, once per module. */
export function pendingWarning(module: string, pending: number): string {
  return `${module}: still holds ${pending} pending timer(s)/request(s) after the ${DEFAULT_SETTLE_MS} ms settle bound; a fault they raise later is not observable`
}

const seconds = (ms: number): string => `${ms / 1000} s`


/** The warning for a declaration with cases that were cut short (T-P6-408). */
export function cutShortWarning(key: string, cut: number, timeoutMs: number): string {
  const one = cut === 1
  return `${key}: ${CONFIRMED_ENDLESS} cases had no end within ${seconds(timeoutMs * RETRY_FACTOR)}, so the others were not given that long: ${cut} more had no end and ${one ? "was" : "were"} stopped early (after ${seconds(shortLimit(timeoutMs))}, or ${seconds(timeoutMs)} at most). ${one ? "It counts" : "They count"} as having no end, though a slow answer is possible. To give every case the full time: ts-lean drt --only ${key} --full-limits`
}

/** The `key` of a harness record about the oracle and not about one function. */
export const ORACLE_RECORD = "(oracle)"

/** The module of a {@link pendingWarning}, or null: what its functions did after the bound nobody saw, so no reader counts them as compared (T-P6-607). */
export const pendingModule = (warning: string): string | null => /^(.*): still holds \d+ pending timer\(s\)\/request\(s\) after the \d+ ms settle bound;/.exec(warning)?.[1] ?? null

/** Whether a warning is one of the two observability warnings (a runner fault under FAULT_SEVERITY `warning`, a pending module): `mergeReports` keeps them. */
export const isObservabilityWarning = (w: string): boolean => w.startsWith(FAULT_WARNING) || pendingModule(w) !== null

/** What the functions that were handed in got: a case does not show why they gave their answers. */
const gotText = (got: readonly string[] | undefined): string => (got === undefined ? "" : ` (it called ${got.map((call) => reportedText(call)).join(", ")})`)

/** ` post [..]` for a capture that has a post-state; nothing for a forward declaration (the text is unchanged). */
const postText = (post: readonly TslValue[]): string => (post.length === 0 ? "" : ` post ${JSON.stringify(post.map((v) => reportedJson(v)))}`)

export const describeNode = (n: NodeCapture): string => {
  switch (n.k) {
    case "ok": return `ok ${JSON.stringify(reportedJson(n.value))}${postText(n.post)}${n.violations.length > 0 ? ` [${n.violations.join("; ")}]` : ""}${gotText(n.got)}`
    case "throw": return `throw ${JSON.stringify(reportedJson(n.value))}${postText(n.post)}${n.violations.length > 0 ? ` [${n.violations.join("; ")}]` : ""}${gotText(n.got)}`
    case "error": return `threw ${n.error.ctor}: ${JSON.stringify(reportedText(n.error.message))}${postText(n.post)}${n.violations.length > 0 ? ` [${n.violations.join("; ")}]` : ""}${gotText(n.got)}`
    case "stack": return "RangeError: call stack exhausted"
    case "size": return "(more parts than are written out: not compared)"
    case "clock": return "(the run read the host clock: not compared)"
    case "timeout": return `timeout after ${n.ms} ms`
    case "unencodable": return `unencodable ${n.what}: ${n.message}`
    case "harness": return `runner error: ${n.message}`
  }
}

export const describeLean = (a: LeanAnswer): string => {
  switch (a.k) {
    case "ok": return a.post === undefined ? `{"ok":${JSON.stringify(reportedJson(a.value))}}` : `{"okPost":${JSON.stringify([reportedJson(a.value), a.post.map((v) => reportedJson(v))])}}`
    case "throw": return a.post === undefined ? `{"throw":${JSON.stringify(reportedJson(a.value))}}` : `{"throwPost":${JSON.stringify([reportedJson(a.value), a.post.map((v) => reportedJson(v))])}}`
    case "success":
    case "failure":
    case "defect": return `{"${a.k}":${JSON.stringify(reportedJson(a.value))}}`
    case "unscripted": return `{"unscripted":${JSON.stringify(reportedJson(a.call))}}`
    case "fail": return `{"fail":${JSON.stringify(a.reason)}}`
    case "none": return `{"none":${JSON.stringify(a.reason)}}`
    case "error": return `{"error":${JSON.stringify(a.message)}}`
    case "timeout": return `(no answer within ${a.ms} ms)`
    case "stuck": return `(${stuckText(a)})`
    case "unstarted": return `(${a.detail})`
    case "crash": return `(crash: ${a.detail})`
    case "garbled": return `(garbled: ${a.problem})`
  }
}

/** The report with its zone recorded after `inputDomains` (none when the run stated none). */
export function withZone(report: DrtReport, zone: string | undefined): DrtReport {
  if (zone === undefined) return report
  const { warnings, blindSpots, divergences, harness, ...head } = report
  return { ...head, zone, warnings, blindSpots, divergences, harness }
}

/** The modules as the report records them: sorted by path, each a fresh `{path, tsirHash}` record. */
const sortedModules = (modules: readonly DrtModuleHash[]): readonly DrtModuleHash[] =>
  modules.map((m) => ({ path: m.path, tsirHash: m.tsirHash })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

export const byKey = <T extends { readonly key: string }>(a: T, b: T): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

/** The report's statement of the paths this run says nothing about (H-18, T-P6-60; EL-COMP-009 §8.6, EL-COMP-013 §7). */
export const clockWarning = (key: string, excluded: number, cases: number): string =>
  `${key}: ${excluded} of ${cases} case(s) read the host clock (\`new Date()\` / \`Date.now()\`) and are excluded from the comparison: those paths are PROVEN-only (a theorem over every clock can cover them, differential testing does not)`

/** The report from its parts: totals, warnings and the verdict are derived,
 * never carried, so a merged report equals the single-process one. */
export function finalizeReport(
  opts: Pick<DrtOptions, "profile" | "seed" | "casesPerFunction" | "timeoutMs" | "modules" | "sourcesRan">,
  functions: readonly FunctionReport[],
  notRun: readonly NotRun[],
  divergences: readonly DivergenceRecord[],
  harness: readonly HarnessRecord[],
  faultWarnings: readonly string[] = [],
  inputDomains: readonly DrtInputDomain[] = [],
  otherForm: Iterable<string> = [],
  perhaps: Iterable<string> = [],
): DrtReport {
  const ranAsEs = [...new Set(otherForm)].sort()
  const mayHaveRunAsEs = [...new Set(perhaps)].filter((file) => !ranAsEs.includes(file)).sort()
  const outside = new Map<string, number>()
  for (const f of functions) for (const [r, c] of Object.entries(f.outside)) outside.set(r, (outside.get(r) ?? 0) + c)
  const left = new Map<string, number>()
  for (const f of functions) for (const [r, c] of Object.entries(f.given?.left ?? {})) left.set(r, (left.get(r) ?? 0) + c)
  const sum = (pick: (f: FunctionReport) => number): number => functions.reduce((a, f) => a + pick(f), 0)
  const warnings: string[] = []
  for (const f of functions) {
    const clock = f.outside[CLOCK_READ] ?? 0
    if (clock > 0) warnings.push(clockWarning(f.key, clock, f.cases))
    if (f.outOfModelRatio > 0.5) warnings.push(`${f.key}: ${Math.round(f.outOfModelRatio * 100)} % of the cases are outside the model (${Object.entries(f.outside).map(([r, c]) => `${r} ${c}`).join(", ")}): add preconditions or SMT inputs (T-PS-05)`)
    const drawn = [...(f.shallower ?? []).map(({ param, depth }) => [`parameter ${param + 1}`, depth] as const), ...(f.shallowerReplies ?? []).map(({ of, depth }) => [`what ${of} gives`, depth] as const)]
    for (const [what, depth] of drawn) warnings.push(`${f.key}: ${what} is not compared with Node beyond ${VALUE_LIMIT} parts or ${DEPTH_LIMIT} levels of a value: ${depth < 0 ? "only the smallest values of its type were drawn" : `its values were drawn to depth ${depth}`}`)
    if (f.cutShort !== undefined) warnings.push(cutShortWarning(f.key, f.cutShort, opts.timeoutMs))
    if (!wasCompared(f)) warnings.push(`${f.key}: no case agreed on a value (nothing was compared)`)
  }
  pushAll(warnings, [...faultWarnings].sort())
  const flaky = divergences.filter((d) => d.status === "flaky").length
  const totals = {
    exported: functions.length + notRun.filter((n) => n.exported).length,
    compared: functions.filter(wasCompared).length,
    functions: functions.length,
    cases: sum((f) => f.cases),
    agree: sum((f) => f.ok + f.throw),
    ok: sum((f) => f.ok),
    throw: sum((f) => f.throw),
    ...(functions.some((f) => f.dropped !== undefined) ? { dropped: sum((f) => f.dropped ?? 0) } : {}),
    outOfModel: sum((f) => f.outOfModel),
    outside: sortedRecord(outside),
    situations: Object.fromEntries([...Object.keys(CALL_SITUATIONS), ...INPUT_SITUATIONS].sort().map((s) => [s, { cases: sum((f) => f.situations?.[s]?.cases ?? 0), outside: sum((f) => f.situations?.[s]?.outside ?? 0) }])),
    divergences: sum((f) => f.divergences),
    flaky,
    harness: harness.length,
    ...(left.size === 0 ? {} : { left: sortedRecord(left) }),
    ...(functions.some((f) => f.given?.inexact !== undefined) ? { inexact: sum((f) => f.given?.inexact ?? 0) } : {}),
  }
  // A `fault` divergence belongs to no case, so the case counts stay as they were and the record itself fails the gate.
  const pass = divergences.length === 0 && totals.divergences === 0 && totals.harness === 0 && flaky === 0 && totals.cases === totals.agree + totals.outOfModel + totals.divergences + sum((f) => f.harness)
  return {
    format: DRT_REPORT_FORMAT,
    modules: sortedModules(opts.modules),
    profile: opts.profile,
    seed: opts.seed,
    casesPerFunction: opts.casesPerFunction,
    timeoutMs: opts.timeoutMs,
    verdict: !pass ? "fail" : totals.exported > 0 && totals.compared === 0 ? "nothing-compared" : "pass",
    totals,
    functions,
    notRun,
    inputDomains: [...inputDomains].sort((a, b) => (a.decl < b.decl ? -1 : a.decl > b.decl ? 1 : a.param - b.param)),
    ...(opts.sourcesRan === undefined ? {} : { sourcesRan: opts.sourcesRan }),
    ...(ranAsEs.length === 0 ? {} : { ranAsEs }),
    ...(mayHaveRunAsEs.length === 0 ? {} : { mayHaveRunAsEs }),
    warnings,
    blindSpots: [...BLIND_SPOTS, ...(inputDomains.some(({ drawn, cases }) => drawn === "schema" && cases > 0) ? [SCHEMA_BLIND_SPOT] : []), ...(ranAsEs.length === 0 ? [] : [otherFormBlindSpot(ranAsEs)]), ...(mayHaveRunAsEs.length === 0 ? [] : [otherFormBlindSpot(mayHaveRunAsEs, true)])],
    divergences,
    harness,
  }
}

/** Merge the reports of disjoint shards of one run (`--jobs` processes)
 * into the report one process would have written. */
export function mergeReports(parts: readonly DrtReport[]): DrtReport {
  const first = parts[0]
  if (first === undefined) throw new Error("drt: no shard reports to merge")
  for (const p of parts) {
    if (p.profile !== first.profile || p.seed !== first.seed || p.casesPerFunction !== first.casesPerFunction || p.timeoutMs !== first.timeoutMs || p.zone !== first.zone || JSON.stringify(p.modules) !== JSON.stringify(first.modules)) throw new Error("drt: shard reports of different runs")
  }
  const functions = parts.flatMap((p) => p.functions).sort(byKey)
  if (new Set(functions.map((f) => f.key)).size !== functions.length) throw new Error("drt: shards overlap")
  const notRun = [...new Map(parts.flatMap((p) => p.notRun).map((n) => [n.key, n] as const)).values()].sort(byKey)
  const divergences = parts.flatMap((p) => p.divergences).sort((a, b) => byKey(a, b) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))
  const order = new Map(functions.map((f, i) => [f.key, i] as const))
  const harness = parts.flatMap((p) => p.harness).map((h, i) => [h, i] as const)
    .sort(([a, i], [b, j]) => (order.get(a.key) ?? Infinity) - (order.get(b.key) ?? Infinity) || i - j).map(([h]) => h)
  // A not-run declaration's discharge is in every shard's report (each lists the whole notRun): one per domain.
  const inputDomains = [...new Map(parts.flatMap((p) => p.inputDomains ?? []).map((d) => [`${d.decl}\u0000${d.param}`, d] as const)).values()]
  // Each shard compiles for itself, so one alone can have run the sources.
  const why = [...new Set(parts.flatMap((p) => p.sourcesRan?.why ?? []))].sort().join("; ")
  const files = [...new Set(parts.flatMap((p) => p.sourcesRan?.files ?? []))].sort()
  const { sourcesRan: _, ...head } = first
  return withZone(finalizeReport(why === "" ? head : { ...head, sourcesRan: { why, files } }, functions, notRun, divergences, harness, parts.flatMap((p) => p.warnings.filter(isObservabilityWarning)), inputDomains, parts.flatMap((p) => p.ranAsEs ?? []), parts.flatMap((p) => p.mayHaveRunAsEs ?? [])), first.zone)
}

/** The outside reasons the pin does not hold (EL-COMP-009 §8.6): a timeout (`div?`), a dead oracle (`crash`) and a
 * Node stack overflow (`node-stack`) depend on the machine's load and on engine limits, not only on the seed and the
 * corpus, so a rise of one is not a signal. Sorted. */
export const OUTSIDE_PIN_EXEMPT: ReadonlySet<string> = new Set(["crash", "div?", "node-stack"])

/** One declaration's outside count of one reason above its pin. */
export interface OutsideRise {
  readonly key: string
  readonly reason: string
  readonly pinned: number
  readonly now: number
}

/** A module whose TSIR the pin does not hold (T-P4-14): its `tsirHash` changed (both set), the run has a module the
 * pin lacks (`pinned: null`) or the pin a module the run lacks (`now: null`). */
export interface StaleModule {
  readonly path: string
  readonly pinned: string | null
  readonly now: string | null
}

/** One declaration's cases that were cut short (T-P6-408): in the pin, and now. */
export interface CutCases {
  readonly key: string
  readonly pinned: number
  readonly now: number
}

/** A run's outside counts against its pin: `compared` declarations were held to their pinned counts, `rises` are the
 * counts above them (in report order, then by reason), `unpinned` the declarations of the run the pin cannot speak for,
 * `stale` the modules whose TSIR the pin does not hold (sorted by path). A rise, a stale module and a declaration in
 * `undecided` each fail the gate. */
export interface OutsideDrift {
  readonly compared: number
  readonly rises: readonly OutsideRise[]
  readonly unpinned: readonly { readonly key: string; readonly why: string }[]
  readonly stale: readonly StaleModule[]
  /** The held declarations with more cases that were cut short than their pin has (T-P6-408): such a case might have had an
   * answer outside the model, so a rise may be hidden there. */
  readonly undecided: readonly CutCases[]
  /** The held declarations whose pin has cases that were cut short, no fewer than now: one of them may be a case of the
   * higher count, so a rise up to that many cases is none. */
  readonly loose: readonly CutCases[]
}

/** EL-COMP-009 §8.6, the outside pin: a translation defect whose only effect is a model failure where the translator
 * used to answer (a narrowing that falls through to `failModel unsupported`) changes nothing but the outside counts,
 * which §8.1 does not compare. The report is deterministic for a seed and corpus, so the committed report of the same
 * run parameters (`pin`) is a baseline: a declaration whose outside count of a reason RISES above it is drift, and the
 * gate fails on it. A declaration is held to the pin only when the pin has it, at the same case count, and its module's
 * TSIR hash is the pinned one (a changed module draws other inputs, so its counts are not comparable: it is unpinned).
 * The pin is FRESH only when its `modules` are the run's, path for path and hash for hash (T-P4-14): a module whose TSIR
 * changed, a new module and a removed one are each `stale`, and the gate fails on them, so a change that changes the
 * corpus TSIR re-pins in the same change instead of leaving its declarations unpinned for every later change. (The
 * `modules` are the corpus scope whatever `--only` selects, §8.6, so `--only` never makes a pin stale.) The
 * {@link OUTSIDE_PIN_EXEMPT} reasons are not held. A case that was cut short in the pinned run may be one of the higher count
 * now, so a rise is one above both together (`loose`); a declaration with more such cases than the pin has is `undecided`. A pin of other run parameters is refused (the string says why). */
export function outsideDrift(pin: DrtReport, report: DrtReport): OutsideDrift | string {
  if (pin.format !== DRT_REPORT_FORMAT) return `the pin is not a ${DRT_REPORT_FORMAT} report (regenerate it: ts-lean drt --profile pr)`
  for (const field of ["profile", "seed", "casesPerFunction", "timeoutMs"] as const) {
    if (pin[field] !== report[field]) return `the pin is of another run: ${field} ${String(pin[field])}, this run ${String(report[field])}`
  }
  // Another zone is another offset function (realm.8): its outside counts are not this run's.
  if (pin.zone !== report.zone) return `the pin is of another run: zone ${pin.zone ?? "none"}, this run ${report.zone ?? "none"}`
  const pinnedHash = new Map(pin.modules.map((m) => [m.path, m.tsirHash] as const))
  const hash = new Map(report.modules.map((m) => [m.path, m.tsirHash] as const))
  const pinned = new Map(pin.functions.map((f) => [f.key, f] as const))
  const rises: OutsideRise[] = []
  const unpinned: { key: string; why: string }[] = []
  const undecided: CutCases[] = []
  const loose: CutCases[] = []
  let compared = 0
  for (const f of report.functions) {
    const p = pinned.get(f.key)
    // A key that names no module is in no pin module: it is unpinned like a changed one.
    const module = idModule(f.key) ?? ""
    if (p === undefined) unpinned.push({ key: f.key, why: "not in the pin" })
    else if (pinnedHash.get(module) === undefined || pinnedHash.get(module) !== hash.get(module)) unpinned.push({ key: f.key, why: "its module's TSIR changed since the pin" })
    else if (p.cases !== f.cases) unpinned.push({ key: f.key, why: `${p.cases} cases in the pin, ${f.cases} now` })
    else {
      compared += 1
      const cut: CutCases = { key: f.key, pinned: p.cutShort ?? 0, now: f.cutShort ?? 0 }
      if (cut.now > cut.pinned) undecided.push(cut)
      else if (cut.pinned > 0) loose.push(cut)
      for (const reason of Object.keys(f.outside).sort()) {
        const now = f.outside[reason]!
        const before = p.outside[reason] ?? 0
        if (!OUTSIDE_PIN_EXEMPT.has(reason) && now > before + cut.pinned) rises.push({ key: f.key, reason, pinned: before, now })
      }
    }
  }
  const stale: StaleModule[] = []
  for (const path of [...new Set([...pinnedHash.keys(), ...hash.keys()])].sort()) {
    const before = pinnedHash.get(path) ?? null
    const now = hash.get(path) ?? null
    if (before !== now) stale.push({ path, pinned: before, now })
  }
  return { compared, rises, unpinned, stale, undecided, loose }
}
