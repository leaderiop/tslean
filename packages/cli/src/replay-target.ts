// The production ReplayTarget (T-RUN-02, T-RUN-03, D-06 Decisions 5 and 6): drt's differential probe mapped onto
// smt's replay port. smt owns the port and imports no execution code; this is the one type-checked mapping between
// the two. Every attempt runs on BOTH sides: the real TypeScript on the one runner, and the Lean oracle on one
// long-lived process of the run, with the verdicts of the DRT comparator (`classifyCase`) mapped onto `LeanReplay`.
//
// One probe per run (per-call isolation: the worker is recycled after each call, so module state never carries
// over between attempts); `close()` closes the runners and the oracle process. `analyze` opens one target per run
// (the module loop and the bench) and closes it in `finally`.
//
// The oracle is resolved LAZILY (`options.oracle`, called at most once per scope, and only when an attempt reaches the Lean
// side: no refusal, every argument encodable), so a run that never replays, or replays only inputs the oracle cannot
// take, builds nothing.

import { resolve } from "node:path"
import { describeLean, describeNode, describeUndecided, openDifferentialProbe, oracleStartFailure, tooManyLines } from "@ts-lean/drt"
import type { DifferentialProbe, DrtFunction, Erased, LeanSide, NodeCapture, ObjectAt, OracleCommand, ProbeRun, TsOutcome, Verdict } from "@ts-lean/drt"
import type { LeanReplay, ReplayRequest, ReplayRun, ReplayTarget, TsReplay } from "@ts-lean/smt"
import { exportNameOf, programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { DeclaredValues, TsirFunction, TsirModule, ValueCodec } from "@ts-lean/tsir"
import { callsFor, type ClassProgram, type Input, type InputOfCalls, type Search } from "./class-objects.ts"

const ERASED_WHAT: Readonly<Record<Erased["what"], (fact: Erased) => string>> = {
  instance: (fact) => `an instance of ${fact.detail ?? "a class"}`,
  accessor: () => "an accessor property",
  "symbol-keys": () => "symbol keys",
  hole: () => "an array hole",
  written: (fact) => `a write of the object of the member at ${fact.detail}`,
  misfit: (fact) => `a call of a function with a value that is not of its type (${fact.detail})`,
}

/** The reason a value carrying erased facts is outside the model: replay
 * judges the structured clone, and these facts are what the clone dropped. */
export function erasedReason(erased: readonly Erased[]): string {
  const first = erased[0]!
  const more = erased.length > 1 ? ` (and ${erased.length - 1} more)` : ""
  return `the structured clone erases ${ERASED_WHAT[first.what](first)} at ${first.path}${more}`
}

/** What the real TypeScript did, as the replay rules read it (spec 010 §7).
 * Total: a new `TsOutcome` variant fails to compile here. */
export function tsReplayOf(outcome: TsOutcome): TsReplay {
  switch (outcome.k) {
    case "returned":
      // Erased facts (on the result, or on an argument the call left behind)
      // are outside the model: the clone is not what the program produced.
      return outcome.erased.length > 0 ? { k: "outside", reason: erasedReason(outcome.erased) } : { k: "returned", value: outcome.value }
    case "threw":
      return { k: "threw", message: outcome.thrown.k === "error" ? outcome.thrown.error.message : String(outcome.thrown.value) }
    case "stack":
      return { k: "outside", reason: "call-stack RangeError: bounded recursion is a realm assumption" }
    case "timeout":
      return { k: "timeout", reason: `timed out after ${outcome.ms} ms` }
    case "runner":
      if (outcome.cause === "unmade") return { k: "unmade", reason: `the call that makes an object of the input did not give it again: ${outcome.message}` }
      return { k: "failed", reason: outcome.message }
    default: {
      const unreachable: never = outcome
      return unreachable
    }
  }
}

/** What the Lean oracle said, as the replay rules read it (spec 010 §7, D-06 Decision 7): the comparator's verdict
 * for the pair, in the port's words. A skipped side keeps its reason; an answered one is `agree`, a divergence
 * (kind and both sides' text), `outside` (Lean fail / none / timeout / crash, or a Node call-stack overflow: ADR-EL-014)
 * or `harness` (the comparator could not classify, never agreement). Total over `Verdict` and `LeanSide`. */
export function leanReplayOf(lean: LeanSide, verdict: Verdict | null, node: NodeCapture, unsolicited = 0): LeanReplay {
  if (lean.k === "skipped") return { k: "skipped", reason: lean.reason }
  // An oracle that could not be started never ran: the model did not leave its fragment, there was none to ask (a
  // skip with the cause, not `outside: crash`, which is a real Lean crash mid-run).
  const startFailure = oracleStartFailure(lean.answer)
  if (startFailure !== null) return { k: "skipped", reason: `oracle unavailable: ${startFailure}` }
  if (verdict === null) return { k: "harness", detail: "the oracle answered but the pair was not classified" }
  // Answers that cannot be paired with requests (EL-COMP-009 section 7.1) make every pairing suspect, as in DRT:
  // never agreement, whatever the paired answer says.
  if (unsolicited > 0) return { k: "harness", detail: tooManyLines(unsolicited) }
  switch (verdict.bucket) {
    case "agree":
      return { k: "agree" }
    case "divergence":
      // The call did not finish where the model returned: no TypeScript value was captured, so there is nothing to
      // disagree with (D-06 Decision 7: a divergence stands only against a captured TS value, and a timeout is the
      // machine's as much as the program's). It is `outside`, with the comparator's words, never `diverge` without a
      // finding (T-RUN-03 review F3: `lean.k === "diverge"` holds exactly when the attempt has a translation-divergence finding).
      if (verdict.kind.startsWith("timeout/")) return { k: "outside", reason: `${verdict.kind}: the TypeScript call timed out, so no TypeScript value was captured to compare with the model's answer (${describeLean(lean.answer)})` }
      return { k: "diverge", kind: verdict.kind, ts: describeNode(node), lean: describeLean(lean.answer) }
    case "outside":
      return { k: "outside", reason: verdict.reason }
    case "harness":
      return { k: "harness", detail: verdict.detail }
    default: {
      const unreachable: never = verdict
      return unreachable
    }
  }
}

/** One probe run as a replay run: the TS side, the Lean side, the oracle request line and the runner faults. A settle the
 * runner gave up (`TsFault.undecided`, T-P6-281) is no fault of the module: it is what the run could not decide. */
export function replayRunOf(run: ProbeRun): ReplayRun {
  const undecided = run.faults.filter((f) => f.undecided === true).map((f) => describeUndecided(f.message, f.afterCall))
  const faults = run.faults.filter((f) => f.undecided !== true).map((f) => ({ message: f.message, afterCall: f.afterCall }))
  return { ts: tsReplayOf(run.ts), lean: leanReplayOf(run.lean, run.verdict, run.node, run.unsolicited), request: run.request, faults, ...(undecided.length === 0 ? {} : { undecided }) }
}

/** The probe's view of a TSIR function, for a program that is not the corpus (a `--project`, the bench's scratch
 * modules): no oracle table to refuse it, so `refused` is null and the Lean side is decided by the arguments and the
 * oracle alone. `throws` is the declared thrown type, `"opaque"` for a function that throws something undeclared. */
export function drtFunctionOf(request: Pick<ReplayRequest, "module" | "fn" | "modulePath">): DrtFunction {
  const fn: TsirFunction = request.fn
  const mutated = new Set<string>(fn.effects.mutatesParams)
  return {
    key: fn.id as string,
    module: request.module.path as string,
    name: fn.name,
    kind: "function",
    exported: fn.exported,
    params: fn.params.map((p) => p.type),
    paramNames: fn.params.map((p) => p.name),
    ...(fn.params.at(-1)?.rest === true ? { rest: true } : {}),
    result: fn.result,
    throws: fn.throws ?? (fn.effects.throws ? "opaque" : null),
    refused: null,
    modulePath: resolve(request.modulePath),
    mutatesParams: fn.params.flatMap((p, i) => (mutated.has(p.id as string) ? [i] : [])),
    mutatesCaptures: fn.effects.mutatesCaptures,
    async: fn.effects.async,
  }
}

/** Whether the first input of `fn` is the object of a class that it is called on. The front end names a member `Class.member` and that object `l:self`;
 * a static method whose first parameter is named `self` and has the type of its class looks the same, and only `callableMembers` tells them apart. */
function objectOf({ module, fn }: Pick<ReplayRequest, "module" | "fn">, callable: ReadonlySet<string> | undefined): "none" | "made" | { readonly unable: string } {
  const name = fn.name.slice(0, Math.max(0, fn.name.indexOf(".")))
  const [self] = fn.params
  if (self?.id !== "l:self" || self.type.k !== "ref" || self.type.decl !== `t:${module.path}#${name}`) return "none"
  const isStatic = callable?.has(fn.name) === true
  const isOfObject = callable?.has(fn.name.replace(".", "#")) === true
  if (isStatic !== isOfObject) return isStatic ? "none" : "made"
  return { unable: `the input is an object of the class \`${name}\`, and nothing says that code outside the class can call \`${fn.name}\` on one` }
}

/** Why a counterexample has no value for an input of `fn`, or no caller for it (T-P6-628, T-P6-637). A model has no value for a function; one that
 * can be left out is left out (T-P6-639). */
export function noValue(request: Pick<ReplayRequest, "module" | "fn">, callable?: ReadonlySet<string>): string | undefined {
  const handed = request.fn.params.find((p) => p.type.k === "fn")
  if (handed !== undefined) return `the parameter \`${handed.name}\` is a function, and a counterexample has no value for it`
  const object = objectOf(request, callable)
  return typeof object === "string" ? undefined : object.unable
}

/** The name under which Node has the declaration that the request is about, or undefined when the module exports it under none (T-P6-643): another
 * declaration may be exported under its name (`export { g as f }`). */
function nodeNameOf({ module, fn }: Pick<ReplayRequest, "module" | "fn">, listed: ReplayTargetOptions["listedExports"]): string | undefined {
  if (fn.exported) return exportNameOf(fn)
  const [local, ...member] = (fn.instanceOf?.name ?? fn.name).split(".")
  const name = listed?.get(module.path)?.get(local!)
  return name === undefined ? undefined : [name, ...member].join(".")
}

const notMade = ({ param, unknown, tried, notRun, unread, barred, inner }: Search & { readonly param: string; readonly unknown: string }, isCalledOn = false): string =>
  `${isCalledOn ? "the call is on" : `the parameter \`${param}\` holds`} an object of the type \`${unknown}\` by its fields, and whether the program can make one is not known${notRun !== undefined ? ` (Node could not try the calls that may make it: ${notRun})` : tried === 0 ? "" : ` (none of the ${tried} calls that were tried gives it)`}${unread.map(({ maker, requires }) => `; \`${maker}\` was not called, since ts-lean did not read its ${requires}`).join("")}${barred.map((name) => `; \`${name}\` was not called, since its \`//@ requires\` allows none of the arguments that ts-lean tried`).join("")}${inner.map(({ maker, runs, requires }) => `; \`${maker}\` was not called, since it can run \`${runs}\`, whose ${requires} such a call can break`).join("")}`

export interface ReplayTargetOptions {
  /** Per module, the declarations that a list or `export default f` exports, with their name in Node (`listedExports` of the front end). Default: none. */
  readonly listedExports?: ReadonlyMap<string, ReadonlyMap<string, string>>
  /** The ids of the types whose objects are plain (`plainTypes` of the front end). An input that holds an object of another type is not run (T-P6-647). Default: nothing is asked. */
  readonly plainTypes?: ReadonlySet<string>
  /** `openTypes` of the front end: TypeScript takes an object literal with their fields for them, though classes declare them (T-P6-648). Default: none. */
  readonly openTypes?: ReadonlySet<string>
  /** `classTypes` of the front end: the ids that stand for a class whose objects can be wherever the id is. Default: none. */
  readonly classTypes?: ReadonlySet<string>
  /** What the declared types have where the TSIR has a wider type (T-P6-678). Default: every value of the TSIR type. */
  readonly declared?: DeclaredValues
  /** The functions with a `requires` that was not read (`unreadRequires` of the front end): no input of them counts, and no object that they make. Default: none. */
  readonly unreadRequires?: ReadonlyMap<string, string>
  /** `callableMembers` of the front end: per module, the constructors, the static methods and the members of an object that code outside their class can call. Default: none. */
  readonly callableMembers?: ReadonlyMap<string, ReadonlySet<string>>
  /** The modules whose classes make objects, all under one directory. Default: the module of the request. */
  readonly modules?: readonly TsirModule[]
  /** Per-call budget on each side (ms). */
  readonly timeoutMs: number
  /** The one encoder of the run (the program's type table). Default: each request's own module's table, which is
   * enough for a program of one module (a test). */
  readonly codec?: ValueCodec
  /** The probe's function for a declaration id: the oracle table's entry (with its refusal), used as it is; `undefined`
   * for a declaration the table does not know (then `drtFunctionOf(request)`); `skipLean` runs the TypeScript side
   * and skips the Lean side with that reason, verbatim. Default: every function is derived. */
  readonly functions?: (fnId: string, request: ReplayRequest) => DrtFunction | { readonly skipLean: string } | undefined
  /** Lazy: called at most once, at the first attempt that can reach the Lean side (it may be asynchronous: `analyze`'s
   * build does not block the event loop, T-RUN-09). `{ unavailable }` is the reason
   * every Lean side is then `skipped` (the oracle did not build, the toolchain is missing, a project has no oracle).
   * Default: no oracle (every Lean side is skipped). */
  readonly oracle?: (scope: string) => OracleCommand | { readonly unavailable: string } | Promise<OracleCommand | { readonly unavailable: string }>
  /** The file that Node runs for a source file (`emittedForm`, T-P6-627), asked at the first attempt. Default: the source itself. */
  readonly fileInNode?: (source: string) => Promise<string>
  /** Which oracle a request asks: requests of the same scope share one probe and one oracle process, and
   * `oracle` is called once per scope. Default: one scope, `""`. `analyze` has two: the analyzed program, and the
   * bench's scratch modules, which have an oracle of their own. */
  readonly scope?: (request: ReplayRequest) => string
  /** `off`: the Lean side is `skipped: "disabled"` on every attempt (`--lean-replay off`); the TS side still runs. */
  readonly leanReplay?: "auto" | "off"
}

/** How both sides are called. The Lean entry of a member has the arguments of the constructor in place of the object (`made`, T-P6-610), so where the
 * constructor made the object, both sides make it from these (T-P6-637). An object that came another way is made in Node alone. */
function calledAs(entry: DrtFunction, plain: DrtFunction, input: InputOfCalls, isOnObject: boolean): { readonly fn: DrtFunction; readonly args: readonly unknown[]; readonly calls: readonly ObjectAt[]; readonly skip?: string } {
  const standsForIt = ({ path }: ObjectAt): boolean => path.length === 1 && path[0] === 0
  const object = input.calls.find(standsForIt)?.call
  if (object === undefined || (entry.made === undefined && !isOnObject)) return { fn: entry, args: input.args, calls: input.calls }
  const isConstructed = object.exportName.endsWith(".constructor")
  if (!isConstructed || entry.made?.args !== object.args.length) {
    const why = !isConstructed ? "the constructor did not make the object, and the Lean side makes one by the constructor only"
      : entry.made === undefined ? "the Lean side has no entry that makes the object"
      : `the call that made the object gives the constructor ${object.args.length} arguments, and its entry on the Lean side takes ${entry.made.args}`
    return { fn: isOnObject ? { ...plain, onObject: true } : plain, args: input.args, calls: input.calls, skip: `not replayed: ${why}` }
  }
  const others = input.calls.filter((at) => !standsForIt(at)).map(({ path: [arg, ...path], call }) => ({ path: [(arg as number) - 1 + object.args.length, ...path], call }))
  return { fn: entry, args: [...object.args, ...input.args.slice(1)], calls: [...(object.objects ?? []), ...others] }
}

/** The reason of every Lean side when the target was given no oracle. */
export const NO_ORACLE = "no oracle configured"

export function openReplayTarget(options: ReplayTargetOptions): ReplayTarget & { close(): void } {
  const off = options.leanReplay === "off"
  const fileInNode = options.fileInNode ?? ((source: string) => Promise.resolve(source))
  const oracle = options.oracle ?? ((): { readonly unavailable: string } => ({ unavailable: NO_ORACLE }))
  // One probe (one oracle process) per run when the codec is given; else one per module, each with its own table.
  const probes = new Map<unknown, DifferentialProbe>()
  const probeOf = (request: ReplayRequest): DifferentialProbe => {
    const scope = options.scope?.(request) ?? ""
    const key = options.codec === undefined ? request.module : scope
    let probe = probes.get(key)
    if (probe === undefined) {
      const codec = options.codec ?? valueCodec(programTypeTable([request.module]))
      probe = openDifferentialProbe({ codec, timeoutMs: options.timeoutMs, oracle: off ? { unavailable: "disabled" } : () => oracle(scope) }, "per-call")
      probes.set(key, probe)
    }
    return probe
  }
  const known: ClassProgram["known"] = new Map()
  /** The name by which code outside its class calls a member that makes an object; undefined when it cannot. */
  const makerName = (module: TsirModule, fn: TsirFunction): string | undefined => {
    const callable = options.callableMembers?.get(module.path)
    return callable?.has(fn.name) !== true || noValue({ module, fn }, callable) !== undefined ? undefined : nodeNameOf({ module, fn }, options.listedExports)
  }
  /** How a caller gets the input of the request, when some type of the program is known not to be plain. */
  const inputOf = async (request: ReplayRequest, plain: ReadonlySet<string>, isOnObject: boolean): Promise<Input> => {
    const { module, fn, args } = request
    const self = isOnObject ? fn.params[0]!.type : undefined
    const isOfProgram = options.modules?.includes(module) === true
    const file = resolve(request.modulePath)
    const root = file.endsWith(module.path) ? file.slice(0, -module.path.length) : undefined
    const sourceOf = (of: TsirModule): string => (of === module ? file : `${root}${of.path}`)
    const searched = isOfProgram && root !== undefined ? options.modules! : [module]
    const inNode = new Map(await Promise.all(searched.map(async (of) => [of, await fileInNode(sourceOf(of))] as const)))
    return callsFor({
      types: (options.codec ?? valueCodec(programTypeTable([module]))).types,
      modules: searched,
      plain,
      open: options.openTypes ?? new Set(),
      classes: options.classTypes ?? new Set(),
      ...(self?.k === "ref" ? { calledOn: self.decl, ...(request.from === undefined ? {} : { from: request.from }) } : {}),
      declared: options.declared ?? new Map(),
      unreadRequires: options.unreadRequires ?? new Map(),
      nameOf: makerName,
      fileOf: (of) => inNode.get(of) ?? sourceOf(of),
      find: (calls, want) => probeOf(request).find({ ...drtFunctionOf(request), modulePath: inNode.get(module) ?? file }, calls, want),
      known,
    }, fn, args)
  }
  const unable = (request: Pick<ReplayRequest, "module" | "fn">): string | undefined => {
    const unread = options.unreadRequires?.get(request.fn.id)
    return unread === undefined ? noValue(request, options.callableMembers?.get(request.module.path)) : `\`${request.fn.name}\` has a ${unread} that ts-lean did not read, so which inputs it allows is not known`
  }
  let closed = false
  return {
    unable,
    canMake: ({ module, fn }) => options.unreadRequires?.has(fn.id) !== true && makerName(module, fn) !== undefined,
    async replay(request: ReplayRequest): Promise<ReplayRun> {
      // A replay after close() starts no worker (the port never rejects).
      if (closed) return { ts: { k: "failed", reason: "the replay target was closed" }, lean: { k: "skipped", reason: "the replay target was closed" }, request: null, faults: [] }
      const notRun = (k: "absent" | "unmade", reason: string): ReplayRun => ({ ts: { k, reason }, lean: { k: "skipped", reason: off ? "disabled" : `not replayed: ${reason}` }, request: null, faults: [] })
      const exportName = nodeNameOf(request, options.listedExports)
      if (exportName === undefined) return notRun("absent", `the module does not export \`${request.fn.name}\``)
      const isOnObject = objectOf(request, options.callableMembers?.get(request.module.path)) === "made"
      let input: InputOfCalls = { args: request.args, calls: [], shown: [] }
      if (options.plainTypes !== undefined) {
        const found = await inputOf(request, options.plainTypes, isOnObject)
        if ("unknown" in found) return notRun("unmade", notMade(found, isOnObject && found.param === request.fn.params[0]!.name))
        input = found
      }
      // A record with the fields has none of the members of the class.
      if (isOnObject && !input.calls.some(({ path }) => path.length === 1 && path[0] === 0)) return notRun("unmade", `no call is known that makes the object of the call of \`${request.fn.name}\``)
      const found = options.functions?.(request.fn.id as string, request) ?? drtFunctionOf(request)
      const { fn, args, calls, skip } = calledAs("skipLean" in found ? drtFunctionOf(request) : found, drtFunctionOf(request), input, isOnObject)
      // The translator's refusal is `no oracle entry: <reason>`; an argument with no tsl-value form is the more specific
      // reason for THIS attempt (it names the argument), so it is checked first: the refusal is the skip the probe applies
      // to an attempt whose arguments all encode, verbatim, as `skipLean` does.
      const refusal = fn.refused === null ? undefined : `no oracle entry: ${fn.refused}`
      const skipLean = "skipLean" in found ? found.skipLean : refusal ?? skip
      const probed = await probeOf(request).run({ ...fn, exportName, refused: null, modulePath: await fileInNode(resolve(request.modulePath)) }, args, skipLean, calls.length === 0 ? undefined : calls)
      const run: ReplayRun = { ...replayRunOf(probed), ...(input.shown.length === 0 ? {} : { made: input.shown }), ...(input.near === undefined ? {} : { near: { args: input.args, reason: notMade(input.near, isOnObject && input.near.param === request.fn.params[0]!.name) } }) }
      // `--lean-replay off` is the reason whatever else would have skipped the Lean side.
      return off ? { ...run, lean: { k: "skipped", reason: "disabled" } } : run
    },
    close(): void {
      closed = true
      for (const probe of probes.values()) probe.close()
      probes.clear()
    },
  }
}
