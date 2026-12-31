import { fitted, idModule, isUnknownType, programTypeTable, pushAll, maxOf, minOf, forEachNode } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRef } from "@ts-lean/tsir/builtins"
import { spawn } from "node:child_process"
import type { DrtChild, DrtSpawn } from "node:child_process"
import * as fc from "fast-check"
import { STACK_LIMIT, TslValueError, fromJson, isStackLimit, jsonText, reportedData, reportedJson, reportedText, toJson } from "@ts-lean/tsir"
import type { DeclaredValues, EncodeResult, TslValue, TsirModule, TsirType, TypeTable, ValueCodec, ValuePlace } from "@ts-lean/tsir"
import { argumentsArbitrary, DEFAULT_MAX_DEPTH, DEPTH_LIMIT, shallowerDepth, VALUE_LIMIT } from "./arbitrary.ts"
import { CALL_SITUATIONS, INPUT_SITUATIONS, calledWith, inputSituations, notComparedOf } from "./as-called.ts"
import type { CallSituation, InputSituation } from "./as-called.ts"
import { dischargeInputDomain, schemaArgumentsArbitrary } from "./schema.ts"
import type { SchemaParam } from "./schema.ts"
import type { LeafPool, LiteralPools } from "./arbitrary.ts"
import { declsOf } from "./handed.ts"
import { DEFAULT_PATIENCE_MS, DEFAULT_SETTLE_MS, openTsRunner } from "./tsrunner.ts"
import type { Erased, MadeObject, TsCall, TsCallback, TsFault, TsOutcome, TsRunner, TsRunnerOptions } from "./tsrunner.ts"
import { CLOCK_READ, classify, parseLeanLine, recordClassPaths, stuckText, undeclaredFields, verdictLabel } from "./compare.ts"
import { CONFIRMED_ENDLESS, CaseBudget, judgeCase, processTime, shortLimit } from "./given-time.ts"
import type { ProcessTime } from "./given-time.ts"
import { helperEnded, helperStarted } from "./helper-watch.ts"
import { openDifferentialProbe, patienceOf } from "./probe.ts"
import type { ProbeEnv } from "./probe.ts"
import type { CompareSignature, DivergenceKind, JsErrorInfo, LeanAnswer, NodeCapture, Verdict } from "./compare.ts"
import { argumentCheckedScript, captureEffect, classifyEffect, defaultScript, describeEffectNode, effectCall, effectCaseArbitrary, effectRequest, isEffectCase, isNever, makeEffectCase, requiredData } from "./effect-gate.ts"
import type { DrtEffect, EffectCase, EffectSample } from "./effect-gate.ts"

export type { DrtEffect, DrtPort, DrtPortOp, EffectCase } from "./effect-gate.ts"
// Effect Schema input domains (T-P5-07): the CLI loads a domain's schema (`loadSchema`); `schema.ts` stays the one
// module importing Effect's unstable arbitrary.
export { inSchemaDomain, loadSchema } from "./schema.ts"
export type { InputSchema, SchemaParam } from "./schema.ts"

/* T-P4-05 — the DRT run: generate → Node (the real TypeScript) → Lean (the
 * `tsl-oracle`) → compare, per exported function, seeded and deterministic
 * (ADR-EL-014, EL-COMP-009 §7–§8).
 *
 * - Inputs come from the T-P4-03 deriver (`arbitraryFor`, with the module's
 *   literal pools) under a per-function seed derived from the run seed and
 *   the declaration id, so one function's cases never depend on which other
 *   functions ran, in which order, or on how many lanes ran them.
 * - Both sides receive the SAME serialized `tsl-value/0` input: Lean the
 *   request line, Node the value decoded from it.
 * - Node runs in a worker thread per module (the module is imported once;
 *   the effect summary says no corpus function mutates module state — a
 *   module whose function does runs every call in a fresh worker), with a
 *   per-call timeout. Lean runs in one long-lived oracle process per lane,
 *   pipelined: answers come back in request order, and a request with no
 *   answer within the timeout is `div?` — the process is restarted and the
 *   requests after it are re-sent (EL-COMP-009 §7.2).
 * - A divergence is confirmed by re-running it on a fresh worker and a
 *   fresh oracle process (a divergence that does not reproduce is `flaky`
 *   and fails the gate), then shrunk with fast-check's replay (`seed` +
 *   `path`) under a property that holds unless the SAME divergence kind
 *   recurs, so every shrink step is itself a re-run divergence; the minimal
 *   input is re-run once more before it is reported. */

/* ---------------- inputs ---------------- */

/** One dispatchable declaration (the `OracleEntry` of `@ts-lean/translate`
 * plus what the Node side needs). */
export interface DrtFunction {
  /** The TSIR declaration id, `v:<module path>#<name>` (the oracle key). */
  readonly key: string
  readonly module: string
  readonly name: string
  /** The key of the oracle entry that answers it, where that is not {@link key} (T-P6-610). */
  readonly oracleKey?: string
  /** A member of a class that needs an object (T-P6-610): the first `args` of {@link params} are the arguments of the constructor, which makes
   * the object in Node as in the oracle; `rest`: the last of them is a rest list. */
  readonly made?: MadeObject
  /** As in `TsCall`. */
  readonly onObject?: true
  /** The parameters that are functions (T-P6-610). Their type in {@link params} is that of the table that a request holds. */
  readonly callbacks?: readonly TsCallback[]
  /** What an entry of the report assumes of the functions that are handed in: that they write nothing they are given (`writes`), or read no
   * argument that their type does not show (`reads`). No case hands in one that does. */
  readonly assumes?: { readonly writes: boolean; readonly reads: boolean }
  /** The module export Node calls (the oracle entry's `exportName`): a monomorphized instance `f__<key>` is run through its
   * generic's export (`f`, or `default`; `tsir/0.11`, T-P4-17): the module exports no `f__<key>`, and type arguments are
   * erased, so the generic called with the instance's arguments is the instance. Absent: `name`. */
  readonly exportName?: string
  readonly kind: "function" | "constant"
  readonly exported: boolean
  readonly params: readonly TsirType[]
  /** The parameter names, in order, when the declaration is known by name (the differential probe names the
   * argument that has no tsl-value/0 form; absent: `#<index>`). Never part of a DRT report. */
  readonly paramNames?: readonly string[]
  /** The last parameter is a REST parameter (`tsir/0.6`, T-CHK-25): its sampled list is the call's trailing arguments, so
   * Node calls the export with the list SPREAD (`TsCall.rest`). Absent: no rest parameter. */
  readonly rest?: boolean
  readonly result: TsirType
  readonly throws: TsirType | "opaque" | null
  /** Why the oracle has no entry for it (it is not run; the report says why). */
  readonly refused: string | null
  /** The TypeScript file Node imports (absolute). */
  readonly modulePath: string
  /** Parameter indices the effect summary says the function mutates, in parameter order. The oracle answers the
   * post-state of exactly these parameters (a backward-mode declaration, T-OUT-03 / T-RUN-06: `okPost` /
   * `throwPost`), and the harness compares each with Node's, on the return and on the throw path (ADR-EL-012,
   * ADR-EL-014). Every OTHER argument must be unchanged by the call: a mutation of it is a `shape` violation. */
  readonly mutatesParams: readonly number[]
  /** The function writes module-level state: its module runs every call in
   * a fresh worker. */
  readonly mutatesCaptures: boolean
  readonly async: boolean
  /** Present for an Effect function (its result, a constant's type, is `Effect<A, E, R>`) whose oracle entry answers its
   * RUN (T-P5-14, EL-COMP-009 §7.6): the channels and the ports of `R`. The gate runs it through `TsRunner.runEffect`
   * under sampled port replies and compares the run channel by channel (`effect-gate.ts`, T-P5-11). */
  readonly effect?: DrtEffect
  /** The parameters declared with an Effect schema's decoded type (the manifest's `schemaDomains`, T-P5-12), each with
   * its schema value when the harness could load it (`loadSchema`; undefined: not exported, or not a schema). A
   * parameter with a loaded schema is drawn from the schema (`schemaArgumentsArbitrary`), and the report records one
   * {@link DrtInputDomain} per domain (`DrtReport.inputDomains`). Absent or empty: every parameter is drawn from its
   * TSIR type. */
  readonly schemaDomains?: readonly SchemaParam[]
  /** What the declared types of the parameters have where the TSIR has a wider type (T-P6-678), and the place of each parameter in it: the arguments of
   * the constructor of {@link made} are at places of the constructor. Absent: every value of the TSIR type is drawn. */
  readonly declared?: { readonly values: DeclaredValues; readonly places: readonly ValuePlace[] }
  /** The program reads local time (the oracle entry's `readsLocalTime`, realm.8, T-P6-54): its oracle instantiates the
   * zone from `TSL_ZONE` (UTC when unset) and Node reads the process's, so a run without a stated zone is admitted only
   * in UTC ({@link zonelessProblem}). Absent: the program reads no zone. */
  readonly readsLocalTime?: boolean
  /** The declaration's run can read the host clock (the oracle entry's `readsClock`, H-18, T-P6-60): its oracle runs with
   * one fixed clock, so a case whose run in Node reads the clock is excluded (`clock-read`) and the others are compared.
   * Absent: no clock is read. */
  readonly readsClock?: boolean
}

/** A {@link DrtFunction} the gate runs as an Effect. */
export type EffectFunction = DrtFunction & { readonly effect: DrtEffect }
export const isEffectFunction = (fn: DrtFunction): fn is EffectFunction => fn.effect !== undefined

/** Whether a declaration has inputs to sample: parameters, or (an Effect function) a port operation whose reply varies. */
export const hasInputs = (fn: DrtFunction): boolean => fn.params.length > 0 || (fn.effect?.ports.some((p) => p.ops.length > 0 || requiredData(p).length > 0) ?? false)

export interface OracleCommand {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
}

/** One TSIR module the run read: its path and `moduleHash` (EL-COMP-009 §8.6). */
export interface DrtModuleHash {
  readonly path: string
  readonly tsirHash: string
}

/** The variable the translated oracle's `main` reads its zone from (`TsLean.JsDate.Zone.ofEnv`,
 * `lean/TsLean/Lib/DateZone.lean`): an offset table `o0;t1:o1;…` (ms), followed by `|start|table` when the zone still
 * changes its offset after the table ends (`zoneText`, `./zones.ts`); UTC when unset. */
export const ZONE_ENV = "TSL_ZONE"

/** The zone of a run (realm.8, spec 007 §10, T-P6-54): its IANA name, which is the Node side's (`TZ`), and its offset
 * table at ms precision in the {@link ZONE_ENV} form, which the oracle instantiates `TsLean.JsDate.Zone` from (a DRT
 * rule for building the test model, never a proof premise). Both are the PROCESS's: the Node workers and the oracle
 * read them from the environment the run started in, which realm.8 says does not change during the run, so a run of
 * another zone is another process. */
export interface DrtZone {
  readonly name: string
  readonly table: string
}

/** Why `env` is not the environment of a run in `zone` (`TZ` must be its name, {@link ZONE_ENV} its table), or `null`. */
export function zoneProblem(zone: DrtZone, env: Readonly<Record<string, string | undefined>>): string | null {
  if (env.TZ !== zone.name) return `a run in zone ${zone.name} must run in a process whose TZ is ${zone.name} (TZ is ${env.TZ === undefined ? "unset" : env.TZ}): the Node side reads its zone from the process, which realm.8 does not let change during the run`
  if (env[ZONE_ENV] !== zone.table) return `a run in zone ${zone.name} must run in a process whose ${ZONE_ENV} is its offset table (the oracle reads it from the environment it inherits)`
  return null
}

/** The IANA names Node resolves a zone of offset 0 at every instant to (`Intl.DateTimeFormat().resolvedOptions()`:
 * `TZ=UTC`, `Etc/UTC`, `Etc/GMT`, `Universal`, … give `UTC`; `TZ=GMT` gives `+00:00`). */
const UTC_ZONES: ReadonlySet<string> = new Set(["UTC", "Etc/UTC", "Etc/GMT", "GMT", "+00:00"])

/** Why a run that states no zone cannot run `functions` in a process whose environment is `env` and whose resolved zone
 * is `hostZone`, or `null` (realm.8, spec 007 §10 *The DRT rule*). A program that reads local time has an oracle whose
 * `main` instantiates the zone from {@link ZONE_ENV} and falls back to UTC when it is unset, while the Node side answers
 * in the process's zone: without a stated zone ({@link DrtOptions.zone}, checked by {@link zoneProblem}) the two agree
 * only when the process is in UTC and {@link ZONE_ENV} is unset; any other host would report one spurious divergence
 * per local-time function. A program that reads no local time runs in any zone. */
export function zonelessProblem(functions: readonly DrtFunction[], env: Readonly<Record<string, string | undefined>>, hostZone: string): string | null {
  const local = functions.find((f) => f.readsLocalTime === true)
  if (local === undefined) return null
  if (env[ZONE_ENV] !== undefined) return `${local.key} reads local time (realm.8) and the run states no zone, but ${ZONE_ENV} is set: the oracle would read that table while nothing checks that Node's zone is its; state the run's zone (ts-lean drt --zone, DrtOptions.zone) or unset ${ZONE_ENV} and run in UTC`
  if (!UTC_ZONES.has(hostZone)) return `${local.key} reads local time (realm.8) and the run states no zone: the oracle answers in UTC (${ZONE_ENV} unset) while Node answers in the process's zone ${hostZone}; run it in a process with TZ=UTC, or state the zone (ts-lean drt --zone <name>; DrtOptions.zone with TZ and ${ZONE_ENV} set)`
  return null
}

/** The zone Node resolves for this process (`TZ`, or the host's). */
export const hostZoneName = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone

const hostEnv = (): Readonly<Record<string, string | undefined>> => (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

export interface DrtOptions {
  readonly functions: readonly DrtFunction[]
  /** The TSIR modules the run read (the corpus scope the caller filtered to), with their `moduleHash`; recorded in
   * the report so a consumer can tell which TSIR was tested. Order does not matter: the report sorts them by path. */
  readonly modules: readonly DrtModuleHash[]
  /** The one encoder, decoder and inhabitation judge of the run, built from the program's type table. */
  readonly codec: ValueCodec
  readonly oracle: OracleCommand
  readonly seed: number
  /** Cases per function with parameters (a constant or a nullary function
   * is one case: it has one input). */
  readonly casesPerFunction: number
  /** Per-call timeout on each side (ms). */
  readonly timeoutMs: number
  /** Say of each function how many different answers its equal cases gave ({@link FunctionReport.answers}; absent: false). */
  readonly countAnswers?: true
  /** Give every case the full limits: none is cut short (T-P6-408; absent: false). */
  readonly fullLimits?: boolean
  /** How long the TypeScript runner waits beyond a budget for a worker the machine does not run (`TsRunnerOptions.patienceMs`; absent: its
   * default), and how long the oracle may stand still. */
  readonly patienceMs?: number
  /** Literal pools per module path (`literalPools`). */
  readonly literals?: ReadonlyMap<string, LiteralPools>
  /** Argument lists that a function is given besides the drawn ones, by its key (T-P6-632): calls that somebody made of it. One that does not
   * fit the parameters, or repeats another case, is left out. Not read of an Effect function, of a member of a class, or of a function that takes one. */
  readonly given?: ReadonlyMap<string, readonly (readonly unknown[])[]>
  /** Parallel lanes (an oracle process and module workers each). Results do
   * not depend on it. */
  readonly jobs?: number
  /** Run only this shard of the modules (a `--jobs` child process). */
  readonly shard?: { readonly index: number; readonly count: number }
  /** Upper bound on fast-check shrink steps per divergence. */
  readonly maxShrinks?: number
  readonly profile: string
  /** The zone the run is in (realm.8): checked against the process's environment ({@link zoneProblem}; a mismatch
   * throws before anything runs) and recorded in the report. Absent: the run states no zone. */
  readonly zone?: DrtZone
  /** The files that TypeScript does not take for ES modules, by their real paths, with their names (EL-COMP-005 §2.1, `filesNotEs` of the front end). The
   * report names those that Node ran as ES modules (T-P6-626). Absent: the caller knows of none. */
  readonly notEs?: ReadonlyMap<string, string>
  /** Why the caller has Node run the sources and not what TypeScript writes for them; the report repeats it. */
  readonly sourcesRan?: SourcesRan
  /** Progress lines (stderr in the CLI); never part of the report. */
  readonly log?: (line: string) => void
}

const numberKey = (x: number): string => (Object.is(x, -0) ? "-0" : String(x))
const sortNumbers = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => (numberKey(a) < numberKey(b) ? -1 : numberKey(a) > numberKey(b) ? 1 : 0))

interface PoolSets {
  readonly strings: Set<string>
  readonly numbers: Set<number>
  readonly texts: Set<string>
}

const newPool = (): PoolSets => ({ strings: new Set(), numbers: new Set(), texts: new Set() })
/** A string that equals none of `pool`'s: the directed pool's "no literal
 * matched" entry, so the fall-through branch after a chain of literal tests
 * (`op` not "Eq", "Neq" or "Gte") is drawn as often as each literal. */
const missing = (pool: ReadonlySet<string>): string => {
  let miss = ""
  while (pool.has(miss)) miss += "_"
  return miss
}

const freeze = (p: PoolSets): LeafPool => ({
  ...(p.strings.size > 0 ? { strings: [...p.strings, missing(p.strings)].sort() } : {}),
  ...(p.numbers.size > 0 ? { numbers: sortNumbers(p.numbers) } : {}),
  ...(p.texts.size > 0 ? { texts: [...p.texts].sort() } : {}),
})

/** The literal a comparison holds on one side, and the other side. */
const COMPARISONS: ReadonlySet<string> = new Set(["lt", "le", "gt", "ge", "eq", "ne", "neq"])

/** At most so many forms of one type ({@link jsonForms}), and so many types within each other. */
const MAX_FORMS = 12
const FORM_LEVELS = 3

/** Values that `JSON.parse` may give and that are of the type `ty`, one for each thing that a reader must keep apart (T-P6-696): `null` or
 * another, there or not, empty or not. The first is the plainest. Of a value typed `unknown`: one of each kind that JSON has. */
function jsonForms(ty: TsirType, types: TypeTable, levels = FORM_LEVELS): readonly unknown[] {
  if (isUnknownType(ty)) return [null, true, 0, "", [], {}, [null], { a: null }]
  switch (ty.k) {
    case "num": return [1, 0]
    case "str": return ["a", ""]
    case "bool": return [true, false]
    case "option": return [...jsonForms(ty.some, types, levels), ...(ty.none === "undef" ? [undefined] : [null])]
    case "array": return [...(levels === 0 ? [] : jsonForms(ty.elem, types, levels - 1).slice(0, 1).filter((x) => x !== undefined).map((x) => [x])), []]
    case "map": return ty.plain === true ? [{}] : []
    case "ref": {
      const resolved = types.resolve(ty)
      if (resolved.k === "type") return jsonForms(resolved.ty, types, levels)
      if (resolved.k !== "decl") return []
      const { decl } = resolved
      if (decl.k === "enum") return [...decl.members]
      if (decl.k !== "record" || levels === 0) return []
      const fields = decl.fields.map((f) => ({ name: f.name, forms: [...jsonForms(f.type, types, levels - 1), ...(f.optional ? [undefined] : [])] }))
      if (fields.some((f) => f.forms.length === 0)) return []
      const plainest = Object.fromEntries(fields.map((f) => [f.name, f.forms[0]]))
      return [plainest, ...fields.flatMap((f) => f.forms.slice(1).map((form) => ({ ...plainest, [f.name]: form })))].slice(0, MAX_FORMS)
    }
    default: return []
  }
}

/** At most so many questions of one branch are kept, the last ones: each is written into a set with those before it, so all of a long chain
 * would cost the square of its length. */
const ASKED_AT_ONCE = 8

/** The literals that one branch of a module asks of several fields of one variable (T-P6-696), each set once, in the order of the code:
 * `if (self.tag === "compare") { if (self.op === "Gte") …`, and `self.tag === "compare" && self.op === "Gte"`. Drawn field by field, such
 * a pair is as rare as the product of the two. With each set stands the one whose last text is none that the module asks of that field:
 * what the code does after the last question. */
function askedTogether(mod: TsirModule, fields: ReadonlyMap<string, PoolSets>): readonly Readonly<Record<string, string | number>>[] {
  type Asks = readonly { readonly ref: string; readonly name: string; readonly value: string | number }[]
  const found = new Map<string, Readonly<Record<string, string | number>>>()
  /** Each `a && b` that is read already, with the whole that it is a part of. */
  const chained = new Set<unknown>()
  /** What `cond` being true says of fields, beside `outer`; each set of two or more is kept. */
  const asksOf = (cond: unknown, outer: Asks): Asks => {
    let asks = outer
    // The parts of `a && b && c`, from left to right, without a stack as deep as they are many.
    const open: unknown[] = [cond]
    while (open.length > 0) {
      const c = open.pop() as { k?: unknown; op?: unknown; negate?: unknown; l?: unknown; r?: unknown; args?: unknown } | null
      if (c?.k === "logic" && c.op === "and") {
        chained.add(c)
        open.push(c.r, c.l)
        continue
      }
      const sides = c?.k === "eq" && c.negate !== true ? [c.l, c.r] : c?.k === "num" && c.op === "eq" && Array.isArray(c.args) ? c.args : []
      const literal = sides.find((x) => (x as { k?: unknown }).k === "lit") as { value?: unknown } | undefined
      const field = sides.find((x) => (x as { k?: unknown }).k === "field") as { name?: unknown; obj?: { k?: unknown; ref?: unknown } } | undefined
      if (field?.obj?.k !== "var" || (typeof literal?.value !== "string" && typeof literal?.value !== "number")) continue
      const ref = String(field.obj.ref)
      const name = String(field.name)
      asks = [...asks.filter((a) => a.ref !== ref || a.name !== name), { ref, name, value: literal.value }].slice(-ASKED_AT_ONCE)
      const own = asks.filter((a) => a.ref === ref)
      if (own.length < 2) continue
      const set = Object.fromEntries(own.map((a) => [a.name, a.value]))
      found.set(JSON.stringify(set), set)
      const pool = fields.get(name)
      if (typeof literal.value === "string" && pool !== undefined) {
        const none = { ...set, [name]: missing(pool.strings) }
        found.set(JSON.stringify(none), none)
      }
    }
    return asks
  }
  const seen = new Set<unknown>()
  const open: { readonly node: unknown; readonly asks: Asks }[] = mod.functions.map((fn) => ({ node: fn.body, asks: [] })).reverse()
  while (open.length > 0) {
    const { node, asks } = open.pop()!
    if (node === null || typeof node !== "object" || seen.has(node)) continue
    seen.add(node)
    const o = node as Record<string, unknown>
    const test = o["k"] === "if" ? o["cond"] : o["k"] === "cond" ? o["test"] : undefined
    const inner = test === undefined ? asks : asksOf(test, asks)
    if (o["k"] === "logic" && !chained.has(o)) asksOf(o, asks)
    for (const [key, x] of Object.entries(o).reverse()) open.push({ node: x, asks: key === "then" ? inner : asks })
  }
  return [...found.values()]
}

/** Whether `node` is a call of a static of `Number`, or of a global function, that answers yes or no of a number: is it finite, `NaN`, an integer? */
function asksOfNumber(node: Readonly<Record<string, unknown>>): boolean {
  if (node["k"] !== "libCall" || (node["type"] as TsirType | undefined)?.k !== "bool") return false
  const called = builtinRef(String(node["model"]))
  return (called?.owner === "Number" || called?.owner === GLOBAL_OWNER) && (node["args"] as readonly { readonly type?: TsirType }[])[0]?.type?.k === "num"
}

/** The directed pools of a module (T-P4-07): for every comparison of a
 * record field or a parameter with a literal (`self.tag === "compare"`,
 * `op === "Eq"`, `t.level >= 3`), the literal is added to that field's
 * (by field name) or that parameter's pool, a number with its neighbours
 * ±1 (the boundary of `<`/`<=`). */
function directedPools(mod: TsirModule, types: TypeTable): { fields: Map<string, PoolSets>; params: Map<string, Map<number, PoolSets>>; compared: Set<string> } {
  const fields = new Map<string, PoolSets>()
  const compared = new Set<string>()
  const params = new Map<string, Map<number, PoolSets>>()
  const addTo = (pool: PoolSets, lit: unknown): void => {
    if (typeof lit === "string") pool.strings.add(lit)
    else if (typeof lit === "number") {
      pool.numbers.add(lit)
      pool.numbers.add(lit + 1)
      pool.numbers.add(lit - 1)
    }
  }
  for (const fn of mod.functions) {
    const index = new Map<string, number>(fn.params.map((p, i) => [p.id as string, i] as const))
    const pair = (a: unknown, b: unknown): void => {
      for (const [lit, other] of [[a, b], [b, a]] as const) {
        const l = lit as { k?: unknown; value?: unknown }
        const o = other as { k?: unknown; name?: unknown; ref?: unknown }
        if (l?.k !== "lit" || o === null || typeof o !== "object") continue
        if (typeof l.value === "string") compared.add(l.value)
        if (o.k === "field" && typeof o.name === "string") {
          if (!fields.has(o.name)) fields.set(o.name, newPool())
          addTo(fields.get(o.name)!, l.value)
        } else if (o.k === "var" && typeof o.ref === "string" && index.has(o.ref)) {
          const byIndex = params.get(fn.id) ?? new Map<number, PoolSets>()
          params.set(fn.id, byIndex)
          const i = index.get(o.ref)!
          if (!byIndex.has(i)) byIndex.set(i, newPool())
          addTo(byIndex.get(i)!, l.value)
        }
      }
    }
    forEachNode(fn.body, (v) => {
      const o = v as { k?: unknown; op?: unknown; l?: unknown; r?: unknown; args?: unknown }
      if (o.k === "eq") pair(o.l, o.r)
      const read = (o.k === "assumeCast" ? (v as { arg?: unknown }).arg : v) as { k?: unknown; model?: unknown; args?: readonly { k?: unknown; ref?: unknown }[] } | undefined
      const called = read?.k === "libCall" ? builtinRef(String(read.model)) : undefined
      if (read !== undefined && called?.owner === "JSON" && called.member === "parse" && read.args?.[0]?.k === "var" && index.has(String(read.args[0].ref))) {
        const byIndex = params.get(fn.id) ?? new Map<number, PoolSets>()
        params.set(fn.id, byIndex)
        const i = index.get(String(read.args[0].ref))!
        if (!byIndex.has(i)) byIndex.set(i, newPool())
        const as = (v as { to?: TsirType; type?: TsirType }).to ?? (v as { type: TsirType }).type
        for (const form of jsonForms(as, types)) if (form !== undefined) byIndex.get(i)!.texts.add(JSON.stringify(form))
      }
      if (o.k === "num" && typeof o.op === "string" && COMPARISONS.has(o.op) && Array.isArray(o.args) && o.args.length === 2) pair(o.args[0], o.args[1])
    })
  }
  return { fields, params, compared }
}

/** The string and number literals of a module's code and types, plus
 * boundary values: mixed into `str`/`num` leaves so literal-guarded branches
 * (`tag === "compare"`) are reached; and the directed pools of its fields
 * and parameters (`directedPools`). Sorted, so pools are deterministic. */
export function literalPools(mod: TsirModule, types: TypeTable = programTypeTable([mod])): LiteralPools {
  // "NaN", "+Inf", "-Inf" and "Infinity": strings spelled like the number
  // sentinels of tsl-value/0 (T-P4-12) are exercised in every run; "～"
  // against "😀" orders differently by code unit and by code point (EV-11).
  const strings = new Set<string>(["", "a", "b", "x.y", "a.b.c", "é", "😀", "～", "\uD800", "NaN", "+Inf", "-Inf", "Infinity"])
  const numbers = new Set<number>([0, -0, 1, -1, 2, 3, 5, 7, 42, -5, 9007199254740991, 9007199254740992, 0.5, -2.5, NaN, Infinity, -Infinity])
  forEachNode([mod.functions, mod.constants, mod.types], (o) => {
    if (o["k"] === "lit" && typeof o["value"] === "string") strings.add(o["value"])
    if (o["k"] === "lit" && typeof o["value"] === "number") {
      numbers.add(o["value"])
      numbers.add(o["value"] + 1)
      numbers.add(o["value"] - 1)
    }
    if (o["k"] === "enum" && Array.isArray(o["members"])) for (const m of o["members"]) strings.add(String(m))
  })
  let asksFinite = false
  forEachNode(mod.functions, (o) => {
    if (asksOfNumber(o)) asksFinite = true
  })
  const directed = directedPools(mod, types)
  const together = askedTogether(mod, directed.fields)
  const byName = <T>(m: ReadonlyMap<string, T>): [string, T][] => [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return {
    strings: [...strings].sort(),
    numbers: sortNumbers(numbers),
    compared: [...directed.compared].sort(),
    ...(together.length > 0 ? { together } : {}),
    ...(asksFinite ? { asksFinite } : {}),
    fields: Object.fromEntries(byName(directed.fields).map(([name, pool]) => [name, freeze(pool)] as const)),
    params: Object.fromEntries(byName(directed.params).map(([fn, byIndex]) => {
      const n = maxOf(byIndex.keys()) + 1
      return [fn, Array.from({ length: n }, (_, i) => (byIndex.has(i) ? freeze(byIndex.get(i)!) : null))] as const
    })),
  }
}

/** The per-function seed: FNV-1a of the declaration id mixed with the run
 * seed (a 31-bit integer, as fast-check expects). */
export function functionSeed(seed: number, key: string): number {
  let h = 0x811c9dc5 ^ (seed >>> 0)
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  return h & 0x7fffffff
}

/** The generator of one function's inputs (the argument tuple): the
 * T-P4-03 deriver with the module's literal pools, the function's
 * parameter-directed pools and correlated values (`argumentsArbitrary`,
 * T-P4-07). A function with a loaded schema domain (T-P5-12) draws that
 * parameter from its schema and every other one from its TSIR type with the
 * module's literal pools (`schemaArgumentsArbitrary`): no directed pool and no
 * correlation, which would replace a schema-drawn value by one the schema
 * never produced. */
export function caseArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown[]> {
  const drawn = wideArbitrary(fn, codec, literals)
  const { declared } = fn
  if (declared === undefined) return drawn
  // No caller can pass a value that TypeScript does not take. Where nobody can say which ones it takes, the drawn one stays.
  return drawn.map((args) => args.map((arg, i) => fitted(arg, fn.params[i]!, declared.places[i]!, declared.values, codec.types)))
}

/** The inputs by the TSIR types alone. */
function wideArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown[]> {
  const domains = fn.schemaDomains ?? []
  if (domains.some((d) => d.schema !== undefined)) return schemaArgumentsArbitrary(fn.params, codec, domains, literals === undefined ? {} : { literals })
  if (literals === undefined) return argumentsArbitrary(fn.params, codec)
  const paramPools = literals.params?.[fn.key]
  return argumentsArbitrary(fn.params, codec, paramPools === undefined ? { literals } : { literals, paramPools })
}

/** The generator of one declaration's raw samples: the argument tuple (`caseArbitrary`), and for an Effect function
 * also one reply per port operation (`effectCaseArbitrary`). */
export function sampleArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown> {
  const args = caseArbitrary(fn, codec, literals)
  return isEffectFunction(fn) ? effectCaseArbitrary(fn.effect, args, codec, literals) : args
}

/** A case from a raw sample of {@link sampleArbitrary}. A sample that the engine has no stack to encode is a `RangeError`, as one too deep to draw
 * is: the codec gives the engine's text as its reason, and that is no defect of the generator (T-P6-484). */
export function caseOf(fn: DrtFunction, raw: unknown, index: number, codec: ValueCodec): DrtCase {
  const c = isEffectFunction(fn) ? makeEffectCase(fn, raw as EffectSample, index, codec) : makeCase(fn, raw as unknown[], index, codec)
  if (c.illTypedReason?.endsWith(STACK_LIMIT) === true) throw new RangeError(STACK_LIMIT)
  return c
}

/** The case's input as a report records it: the arguments, and for an Effect case one more value, the sampled replies
 * as a services script whose operations answer them by default (EL-COMP-009 §7.6; the request the gate compared
 * scripts the same replies by Node's port calls instead). A long one is cut; the replay command draws it again. */
export function inputOf(fn: DrtFunction, c: DrtCase): unknown[] {
  const args = c.args.map((arg) => reportedJson(arg))
  return isEffectFunction(fn) && isEffectCase(c) ? [...args, reportedData(defaultScript(fn.effect, c.replies, c.data))] : args
}

/* ---------------- the Lean side: a pipelined oracle process ---------------- */

interface Pending {
  readonly line: string
  readonly done: (answer: LeanAnswer) => void
  /** Whose limits the request has; absent: the process's own. */
  readonly budget?: CaseBudget
  /** The first request of a new process, which is no case: it has the time of the start. */
  readonly ready?: true
}

/** The time of the head request: its limit, the time of the process when it began (`null`: the system does not
 * say), and what the process had when the limit first passed on the wall with time left: from there on it may stand still. */
interface Watch {
  readonly limit: number
  readonly base: ProcessTime | null
  late: { readonly at: number; readonly time: ProcessTime } | null
  /** The process had nothing behind this request when its time began: what it used since then is the request's. */
  readonly alone: boolean
}
/** The time (ms) that an oracle has for its start: far more than any needs, since it is given up only once. */
const START_MS = 60_000
/** How long (ms) the output of an ended oracle is read when something that it started keeps the pipe open. */
const PIPE_MS = 2000
/** The least wait (ms) before the time of the process is read again. */
const RECHECK_MS = 10

/** The text a crash answer starts with when the oracle executable could not be started at all (missing, not
 * executable): the model did not leave its fragment, there was no model to ask (T-RUN-03 review F2). */
export const ORACLE_START_FAILURE = "oracle could not start: "

/** The start failure carried by a `crash` answer (`oracle could not start: <message>`), or `null`. */
export const oracleStartFailure = (answer: LeanAnswer): string | null => (answer.k === "crash" && answer.detail.startsWith(ORACLE_START_FAILURE) ? answer.detail : null)

/** A long-lived `tsl-oracle` process answering pipelined requests in order.
 * A request at the head of the queue that has used its limit of processor time
 * (`timeoutMs`, or what its `CaseBudget` says) with no answer is `div?`. The time
 * is that of all threads of the process and of its descendants (the command may be
 * a script that starts the oracle), so a busy machine takes nothing from it
 * (T-P6-408); a system that does not tell it (no `/proc`) leaves the clock on the
 * wall. A process that stands still for `patienceMs` is `stuck`, a fault of the
 * machine. A process that exits with requests pending answers the
 * head `crash`. Either way the process is replaced and the requests behind
 * the head are re-sent (answers carry no request id, so a late answer must
 * never be paired with a later request).
 *
 * The start of the process is not the time of a request (T-P6-527): each new one is asked something that no oracle knows first, with
 * the time `startMs`, whatever the limit of the requests. One that does not answer that has not started: every request is then
 * answered `unstarted`, a fault of the harness, and no other process is started.
 *
 * A request with a short limit has no second try, so its verdict must not depend on when this process looks. It is sent
 * alone, and the next one after its answer. What the process used from
 * then on is what the request took, and it is read again when the answer arrives: one that took the limit or more is `div?`,
 * like one that was stopped there. The same is done for every request that is alone. */
export class OracleProcess {
  private child: DrtChild | null = null
  private generation = 0
  private readonly queue: Pending[] = []
  /** How many requests of the queue the process has. */
  private sent = 0
  /** The process has answered; or an earlier one ended at the first request, so the next ones are asked their requests at once. */
  private warm = false
  private warmable = true
  /** The process has ended, and what it wrote is being read. */
  private leaving = false
  /** What every request is answered since a process did not start. */
  private unstarted: LeanAnswer | null = null
  private buffer = ""
  private stderrTail = ""
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Restarts after a timeout or a crash (reported with the run). */
  restarts = 0
  /** Answer lines that arrived with no request pending (§7.1 violation). */
  unsolicited = 0
  /** Cases asked with {@link askCase}: each has a closing request of its own. */
  private asked = 0

  private readonly spec: OracleCommand
  private readonly timeoutMs: number
  private readonly patienceMs: number
  private readonly startMs: number
  /** Reads the time of the process. */
  private readonly clock: (pid: number | undefined) => ProcessTime | null
  /** The request whose time is measured; a new one for each head. */
  private watch: Watch | null = null

  constructor(spec: OracleCommand, timeoutMs: number, patienceMs: number = DEFAULT_PATIENCE_MS, clock: (pid: number | undefined) => ProcessTime | null = processTime, startMs = START_MS) {
    this.spec = spec
    this.clock = clock
    this.timeoutMs = timeoutMs
    this.patienceMs = patienceMs
    this.startMs = startMs
  }

  private start(): void {
    const gen = ++this.generation
    this.sent = 0
    this.warm = false
    this.leaving = false
    const child = (spawn as unknown as DrtSpawn)(this.spec.command, this.spec.args, { cwd: this.spec.cwd, detached: true, stdio: ["pipe", "pipe", "pipe"] })
    // It leads a process group: what an oracle behind a proxy leaves goes with it, and it ends with this process.
    helperStarted(child.pid)
    this.child = child
    this.buffer = ""
    this.stderrTail = ""
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk: string) => {
      if (gen !== this.generation) return
      this.buffer += chunk
      let nl = this.buffer.indexOf("\n")
      if (nl < 0) return
      while (nl >= 0 && gen === this.generation) {
        const line = this.buffer.slice(0, nl)
        this.buffer = this.buffer.slice(nl + 1)
        this.answer(parseLeanLine(line))
        nl = this.buffer.indexOf("\n")
      }
      if (gen === this.generation) this.advance()
    })
    child.stderr.setEncoding("utf8")
    child.stderr.on("data", (chunk: string) => {
      if (gen === this.generation) this.stderrTail = (this.stderrTail + chunk).slice(-400)
    })
    child.on("exit", (code: number | null, signal: string | null) => {
      helperEnded(child.pid)
      // One that was stopped here was judged then.
      if (judgeCase({ before: null, now: null, limit: 0, seen: "end", stopped: gen !== this.generation }) === "timeout") return
      if (this.queue.length === 0) {
        this.child = null
        return
      }
      // Its last answers can still be in the pipe: they are read first, and it gets no more requests.
      this.leaving = true
      clearTimeout(this.timer ?? undefined)
      const judged = (): void => {
        clearTimeout(late)
        if (gen === this.generation && this.leaving) this.left(`oracle exited (code ${code}, signal ${signal})${this.stderrTail === "" ? "" : `: ${this.stderrTail.trim()}`}`)
      }
      const late = setTimeout(judged, PIPE_MS)
      child.on("close", judged)
    })
    child.stdin.on("error", () => {
      // EPIPE after a crash: the exit handler classifies the head request.
    })
    child.on("error", (failure: Error) => {
      // The executable cannot be started (missing, not executable): the head request is a crash,
      // never an uncaught `error` event (the probe never rejects, and neither does the process).
      if (gen !== this.generation) return
      this.child = null
      if (this.queue.length > 0) this.fault({ k: "crash", detail: `${ORACLE_START_FAILURE}${failure.message}` })
    })
  }

  /** The process has ended and its answers are read. The head request has none: it is to blame, unless it was never sent. */
  private left(detail: string): void {
    this.leaving = false
    this.child = null
    if (this.queue.length === 0) return
    if (this.sent > 0) {
      this.fault({ k: "crash", detail })
      return
    }
    this.start()
    this.advance()
  }

  /** The queue has another head: its time begins, and the process gets what it may have. */
  private advance(): void {
    this.clearTimer()
    let head = this.queue[0]
    if (head === undefined || this.leaving) return
    if (this.sent === 0 && !this.warm && this.warmable && head.ready !== true) {
      head = { line: syncProbe("start", 0).request, done: (a) => { if (a.k === "crash") this.warmable = false }, ready: true }
      this.queue.unshift(head)
    }
    // The account is read before the request goes out.
    const base = this.clock(this.child?.pid)
    this.send()
    this.armTimer(head, base, this.sent === 1)
  }

  /** Sends the requests of the queue that the process may have now: a request with a short limit is alone with it. */
  private send(): void {
    if (this.leaving) return
    const from = this.sent
    const short = (p: Pending | undefined): boolean => p?.budget?.short() === true
    while (this.sent < this.queue.length && (this.sent === 0 || !(short(this.queue[0]) || short(this.queue[this.sent])))) this.sent += 1
    if (this.sent > from) this.child!.stdin.write(this.queue.slice(from, this.sent).map((p) => `${p.line}\n`).join(""))
  }

  private armTimer(head: Pending, base: ProcessTime | null, alone: boolean): void {
    const watch: Watch = { limit: head.ready === true ? this.startMs : (head.budget?.next() ?? this.timeoutMs), base, late: null, alone }
    this.watch = watch
    this.timer = setTimeout(() => this.judge(watch), watch.limit)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.watch = null
  }

  /** The head request has had its limit on the wall. An answer that has arrived meanwhile is read first: this process may
   * itself have been kept waiting. */
  private judge(watch: Watch): void {
    this.timer = setTimeout(() => {
      if (watch !== this.watch) return
      const read = watch.base === null ? null : this.clock(this.child?.pid)
      if (watch.base === null || judgeCase({ before: watch.base.used, now: read?.used ?? null, limit: watch.limit, seen: "nothing", stopped: false }) === "timeout") {
        this.over(watch)
        return
      }
      const now = read ?? watch.base
      const left = watch.limit - (now.used - watch.base.used)
      watch.late ??= { at: performance.now(), time: now }
      const since = performance.now() - watch.late.at
      const idle = since - (now.used - watch.late.time.used) - (now.queued - watch.late.time.queued)
      if (idle >= this.patienceMs) this.fault({ k: "stuck", idleMs: this.patienceMs })
      else this.timer = setTimeout(() => this.judge(watch), Math.max(RECHECK_MS, Math.min(left, this.patienceMs - idle)))
    }, 0)
  }

  /** The head request has used its limit. */
  private over(watch: Watch): void {
    this.queue[0]?.budget?.missed()
    this.fault({ k: "timeout", ms: watch.limit })
  }

  private answer(a: LeanAnswer): void {
    const watch = this.watch
    // The answer is here, but it may have taken more than the limit while this process was kept from looking.
    if (watch?.alone === true && this.sent === 1 && watch.base !== null && judgeCase({ before: watch.base.used, now: this.clock(this.child?.pid)?.used ?? null, limit: watch.limit, seen: "answer", stopped: false }) === "timeout") {
      this.over(watch)
      return
    }
    this.clearTimer()
    this.warm = true
    // A request that the process does not have yet is not answered by this line.
    const head = this.sent === 0 ? undefined : this.queue.shift()
    if (head !== undefined) this.sent -= 1
    if (head === undefined) {
      // More answer lines than requests: the one-line-per-request protocol
      // is broken, so every pairing is suspect (reported as harness).
      this.unsolicited += 1
      return
    }
    head.done(a)
  }

  /** The head request gets `a`; the process is replaced and the rest re-sent. */
  private fault(a: LeanAnswer): void {
    const head = this.queue.shift()
    this.kill()
    if (head?.ready === true && (a.k === "timeout" || a.k === "stuck")) {
      const seen = a.k === "timeout" ? `used ${a.ms} ms of processor time` : `stood still for ${a.idleMs} ms`
      this.unstarted = { k: "unstarted", detail: `the oracle did not start in time: it ${seen} and had not answered its first request, which is no case, so nothing is known about any case` }
      for (const { done } of this.queue.splice(0)) done(this.unstarted)
      return
    }
    if (head?.ready !== true) this.restarts += 1
    head?.done(a)
    if (this.queue.length > 0) this.start()
    this.advance()
  }

  private kill(): void {
    this.generation += 1
    this.clearTimer()
    const child = this.child
    this.child = null
    if (child !== null) {
      child.stdin.end()
      child.kill("SIGKILL")
    }
  }

  /** Send every request (one JSON line each) and resolve with the answers in
   * request order. The first `budgeted` of them have the limits of `budget`. */
  ask(lines: readonly string[], budget?: CaseBudget, budgeted: number = lines.length): Promise<LeanAnswer[]> {
    if (lines.length === 0) return Promise.resolve([])
    if (this.unstarted !== null) return Promise.resolve(lines.map(() => this.unstarted!))
    if (this.child === null) this.start()
    const wasIdle = this.queue.length === 0
    const answers = lines.map((line, i) => new Promise<LeanAnswer>((done) => this.queue.push({ line, done, ...(budget !== undefined && i < budgeted ? { budget } : {}) })))
    if (wasIdle) this.advance()
    else this.send()
    return Promise.all(answers)
  }

  /** Asks one case. `unproved` is null when the pairing of the answer is proven: the request behind it, which names itself, got its own
   * answer, as for a chunk, and no line came that answers nothing. Such a line and the answer look the same from here when they arrive
   * together: which of the two the case got is not known. */
  async askCase(line: string): Promise<{ readonly answer: LeanAnswer; readonly unproved: Verdict | null }> {
    const before = this.unsolicited
    const answer = (await this.ask([line]))[0]!
    // None of these is a line of the oracle, and its process is gone.
    if (ended(answer)) return { answer, unproved: null }
    const probe = syncProbe("a case", this.asked++)
    const unproved = outOfStep(probe, (await this.ask([probe.request]))[0]!)
    return { answer, unproved: unproved ?? (this.unsolicited > before ? { bucket: "harness", detail: tooManyLines(this.unsolicited - before) } : null) }
  }

  close(): void {
    this.kill()
  }
}

/* ---------------- the Node side: the one TS runner (tsrunner.ts) ---------------- */

/* ---------------- one case ---------------- */

/** A generated case: the encoded input both sides receive. */
export interface DrtCase {
  readonly index: number
  readonly args: readonly TslValue[]
  /** The oracle request line. */
  readonly request: string
  /** The sample itself was ill-typed (a generator defect: harness). */
  readonly illTyped: boolean
  /** Why: the first argument whose typed encoding failed or whose encoding the codec's `inhabits` rejects. */
  readonly illTypedReason: string | null
  /** The codec's `outside` answer for the arguments (`"outside: nonIntegral"`: two fractional keys in one
   * map/set), which the Lean oracle declines with `fail input:nonIntegral`; `null` for every other case. */
  readonly outside: string | null
}

/** What the oracle answers to an input the model cannot tell apart (`Oracle.lean`, `.outside` -> `input:<reason>`). */
const ORACLE_OUTSIDE_INPUT = "input:nonIntegral"

/** Classify one case: a sample that does not inhabit its declared types is
 * a generator defect (harness), never compared silently. The oracle and the
 * codec must agree on which inputs are outside the model (`ValueCodec.outside`
 * against `fail input:nonIntegral`): a disagreement is a harness defect. */
export function classifyCase(c: DrtCase, node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, codec: ValueCodec): Verdict {
  if (c.illTyped) return { bucket: "harness", detail: `the generated sample does not inhabit its declared parameter types (generator defect${c.illTypedReason === null ? "" : `: ${c.illTypedReason}`})` }
  const declined = lean.k === "fail" && lean.reason === ORACLE_OUTSIDE_INPUT
  const answered = lean.k === "ok" || lean.k === "throw" || lean.k === "none" || lean.k === "fail"
  if (c.outside !== null && answered && !declined) return { bucket: "harness", detail: `the codec says the input is ${c.outside}, but the oracle answered ${lean.k}${lean.k === "fail" ? ` ${lean.reason}` : ""}` }
  if (c.outside === null && declined) return { bucket: "harness", detail: "the oracle declined the input as outside the model (input:nonIntegral), but the codec says it is inside" }
  return classify(node, lean, sig, codec.types)
}

export function makeCase(fn: DrtFunction, raw: readonly unknown[], index: number, codec: ValueCodec): DrtCase {
  let illTypedReason: string | null = null
  let outside: string | null = null
  let args: TslValue[] = []
  for (let i = 0; i < fn.params.length && illTypedReason === null; i += 1) {
    const encoded = codec.encodeAt(raw[i], fn.params[i]!)
    if (!encoded.ok) {
      illTypedReason = `argument ${i} does not encode at its type: ${encoded.path}: ${encoded.reason}`
      break
    }
    const mismatch = codec.inhabits(encoded.value, fn.params[i]!)
    if (mismatch !== null) {
      illTypedReason = `argument ${i} is not accepted by the oracle's decoders: ${mismatch}`
      break
    }
    outside ??= codec.outside(encoded.value, fn.params[i]!)
    args.push(encoded.value)
  }
  if (illTypedReason !== null) args = fn.params.map(() => ({ k: "undef" }))
  return { index, args, request: jsonText({ fn: fn.oracleKey ?? fn.key, args: args.map(toJson) }), illTyped: illTypedReason !== null, illTypedReason, outside: illTypedReason === null ? outside : null }
}

const isVoid = (ty: TsirType, codec: ValueCodec): boolean => {
  const form = codec.form(ty)
  return "form" in form && form.form.k === "void"
}

/** The Node call of a case: the arguments decoded from the same tsl-value
 * the oracle's request line serializes. The typed values are decoded
 * directly; the request line and the typed values agree without a type,
 * because the canonical encoding gives the string "NaN" and the number NaN
 * distinct spellings (EL-COMP-009 §3). */
export function nodeCall(fn: DrtFunction, c: DrtCase, codec: ValueCodec): TsCall {
  const { args, situations } = calledWith(fn, c, codec)
  return {
    exportName: fn.exportName ?? fn.name,
    kind: fn.kind,
    async: fn.async,
    ...(fn.rest === true ? { rest: true } : {}),
    ...(fn.made === undefined ? {} : { made: fn.made }),
    ...(fn.onObject === undefined ? {} : { onObject: fn.onObject }),
    ...(isVoid(fn.result, codec) ? { drops: true } : {}),
    ...(fn.callbacks === undefined ? {} : { callbacks: fn.callbacks }),
    ...(situations.includes("callback-writes") ? { callbacksAlso: "write" } : situations.includes("callback-reads-more") ? { callbacksAlso: "read-more" } : {}),
    args,
  }
}

/** Arguments read back from their JSON form (a reported input, a replay). */
export function argsFromJson(json: readonly unknown[]): TslValue[] {
  return json.map((j) => fromJson(j))
}

/** A kind-exact serialization (the internal form: the string "NaN" and the
 * number NaN differ, unlike their JSON spellings). */
const canonical = (v: TslValue): string => jsonText(v)

/** The wording of one fact the structured clone erased (the violation text of the report). */
export const erasedText = (e: Erased): string => {
  switch (e.what) {
    case "instance": return `${e.path}: an instance of ${e.detail ?? "an anonymous class"} (the model has plain values only)`
    case "accessor": return `${e.path}: an accessor property`
    case "symbol-keys": return `${e.path}: symbol-keyed properties`
    case "hole": return `${e.path}: an array hole`
    case "written": return `${e.path}: the member wrote the object that it was called on, at ${e.detail}; the model has no such write`
    case "misfit": return `${e.path}: the function that was handed in got an argument that is not of its type (${e.detail})`
  }
}

/** Where a bigint sits inside a value the runner returned (the runner lets bigint through the clone and does not
 * judge it, D-06; the model has no tsl-value form for it, so the report names each position). The walk is over the
 * structured CLONE the parent received: it holds plain objects, arrays, Maps and Sets only (no class prototypes,
 * accessors or symbol keys survive the clone), so a bigint field of a class instance is named too. It is NOT the old
 * worker's text exactly (deviation 5b): the bigint lines come after the erased facts, and the nine-line cap is per list. */
function bigintPaths(v: unknown, path: string, out: string[], depth: number): void {
  if (depth > 64 || out.length > 8) return
  if (typeof v === "bigint") {
    out.push(`${path}: a bigint value`)
    return
  }
  if (v === null || typeof v !== "object") return
  if (v instanceof Map) {
    let i = 0
    for (const [k, x] of v as Map<unknown, unknown>) {
      bigintPaths(k, `${path}<key #${i}>`, out, depth + 1)
      bigintPaths(x, `${path}<value #${i}>`, out, depth + 1)
      i += 1
    }
    return
  }
  if (v instanceof Set) {
    let i = 0
    for (const x of v as Set<unknown>) {
      bigintPaths(x, `${path}{#${i}}`, out, depth + 1)
      i += 1
    }
    return
  }
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i += 1) bigintPaths(v[i], `${path}[${i}]`, out, depth + 1)
    return
  }
  for (const key of Object.keys(v)) {
    bigintPaths((v as Record<string, unknown>)[key], `${path}.${key}`, out, depth + 1)
  }
}

/** Whether an erased fact is a `Date` where the declared type is one (T-P6-632), or an instance of a class the front end admitted as a record, at a path the declared type reads
 * as that class's record (T-P6-49, `recordClassPaths`): the model's value there is the record, so the instance is compared
 * by its own data properties (the structured clone keeps them; a getter or method is on the prototype, which the record
 * never holds) and is no `instance` divergence. Its root is the result (`$`), the thrown value (`$<thrown>`, at a declared
 * thrown type) or an argument after the call (`$arg<i>`, at its parameter type). */
function recordClassInstance(e: Erased, fn: DrtFunction, r: { readonly value: unknown; readonly args: readonly unknown[] }, thrown: boolean, codec: ValueCodec): boolean {
  if (e.what !== "instance" || e.detail === undefined) return false
  const root = /^\$(<thrown>|arg\d+)?/.exec(e.path)![0]
  let value: unknown
  let type: TsirType | null
  if (root === "$") [value, type] = thrown ? [undefined, null] : [r.value, fn.result]
  else if (root === "$<thrown>") [value, type] = thrown && fn.throws !== null && fn.throws !== "opaque" ? [r.value, fn.throws] : [undefined, null]
  else {
    const i = Number(root.slice(4))
    ;[value, type] = [r.args[i], fn.params[i] ?? null]
  }
  return recordClassPaths(value, type, codec.types, root).get(e.path) === e.detail
}

/** Whether the fact at `path` is at or inside one of the `void` places `dropped` (paths of the codec, which writes the
 * value of a `Map` entry as `[i].value`; the walks of a value write `<value #i>`). */
function insideDropped(path: string, dropped: readonly string[]): boolean {
  const at = path.replace(/<value #(\d+)>/g, "[$1].value")
  return dropped.some((d) => at.startsWith(d) && /^(?:$|[.[<{])/.test(at.slice(d.length)))
}

/** Encode what the worker saw into a `NodeCapture` (type-guided), with the
 * Node-side observations the model has no counterpart for as violations. `encodeValue` encodes the result or thrown
 * value at its declared type (default `codec.encodeAt`); the Effect gate passes the encoder of an Effect channel, which
 * reads an Effect `Option`/`Result` as the tagged record the runner captured (T-P5-18, EL-COMP-009 §7.6). The
 * arguments and the post-state are always `codec.encodeAt`'s. */
export function captureNode(fn: DrtFunction, c: DrtCase, outcome: TsOutcome, codec: ValueCodec, encodeValue: (x: unknown, ty: TsirType, dropped: string[]) => EncodeResult = (x, ty, dropped) => codec.encodeAt(x, ty, dropped)): NodeCapture {
  // The oracle's clock is not Node's (T-P6-60): nothing such a run gives (a value, a throw, a post-state) is comparable.
  // Read only for a declaration whose translation reads the clock: a read the model does not have is never excused.
  if (fn.readsClock === true && "clockRead" in outcome && outcome.clockRead === true) return { k: "clock" }
  /** What does not encode has left its declared type, unless the stack was too short to look: that says nothing about the program (T-P6-598).
   * Only for the reasons of the codec: a message of the worker may be a text of the program. */
  const unencodable = (what: "result" | "thrown" | "post", message: string): NodeCapture => (message.endsWith(STACK_LIMIT) ? { k: "stack" } : { k: "unencodable", what, message })
  switch (outcome.k) {
    case "timeout": return { k: "timeout", ms: outcome.ms }
    case "stack": return { k: "stack" }
    case "runner":
      return outcome.cause === "uncloneable"
        ? { k: "unencodable", what: "result", message: `the outcome cannot be copied out of the worker: ${outcome.message}` }
        : { k: "harness", message: outcome.message }
  }
  // A thrown `Error` has no tsl-value/0 encoding of its own (the comparator reads its constructor, name and message), but
  // its arguments are captured as on any throw: the post-state of the declared-mutated parameters and the violations
  // (an undeclared mutation, an erased argument), so an Error throw that agrees with the model is still held to both (T-P6-43).
  const error = outcome.k === "threw" && outcome.thrown.k === "error" ? outcome.thrown.error : null
  const r = { value: outcome.k === "returned" ? outcome.value : outcome.thrown.k === "value" ? outcome.thrown.value : undefined, args: outcome.argsAfter }
  const thrown = outcome.k === "threw"
  const instances = outcome.erased.filter((e) => recordClassInstance(e, fn, r, thrown, codec))
  const bigints: string[] = []
  if (r.value !== undefined) bigintPaths(r.value, thrown ? "$<thrown>" : "$", bigints, 0)
  r.args.forEach((a, i) => bigintPaths(a, `$arg${i}`, bigints, 0))
  const violations: string[] = []
  // The `void` places that hold a value (T-P6-262): the model holds none there, so nothing is compared at or inside them.
  const dropped: string[] = outcome.k === "returned" && outcome.dropped === true ? ["$"] : []
  const ty = thrown ? (fn.throws === "opaque" || fn.throws === null ? null : fn.throws) : fn.result
  // Typed where the declaration guides; structural exactly where it does not (an opaque or non-throwing
  // `throws`, `ty === null`): forcing a type there would reject a correct translation.
  // An Error has no value to encode (the placeholder is never read on that path): the comparator reads the error itself.
  let value: TslValue = { k: "undef" }
  if (error === null) {
    if (ty === null) {
      try {
        value = codec.encodeUntyped(r.value)
      } catch (failure) {
        return unencodable(thrown ? "thrown" : "result", failure instanceof Error ? failure.message : String(failure))
      }
    } else {
      const paths: string[] = []
      const encoded = encodeValue(r.value, ty, paths)
      if (!encoded.ok) return unencodable(thrown ? "thrown" : "result", `${encoded.path}: ${encoded.reason}`)
      value = encoded.value
      pushAll(dropped, paths.map((p) => p.replace(/^\$/, () => (thrown ? "$<thrown>" : "$"))))
    }
    // T-P6-69: in the result and the thrown value only an admitted class's instance is held to its record's keys; a plain
    // object at a declared plain record type may hold more (`undeclaredFields`, EL-COMP-009 §8.3). An argument after the
    // call still is, below: a key there that its type does not declare was written by the call, and no post-state holds it.
    pushAll(violations, undeclaredFields(r.value, ty, codec.types, thrown ? "$<thrown>" : "$", new Set(instances.map((e) => e.path))))
  }
  // Post-state (ADR-EL-012, ADR-EL-014). A parameter the effect summary declares mutated is encoded at its type,
  // on the return AND on the throw path (JavaScript preserves a partial mutation): the oracle answers it and the
  // comparator compares it. Every other argument must be unchanged: a mutation the summary did not declare is a
  // `shape` violation, because the model has no post-state for it.
  const declared = new Set(fn.mutatesParams)
  const post: TslValue[] = []
  fn.params.forEach((p, i) => {
    const after = r.args?.[i]
    const extra = undeclaredFields(after, p, codec.types, `$arg${i}`)
    if (declared.has(i)) {
      pushAll(violations, extra)
      return
    }
    let changed: string | null = null
    const encoded = codec.encodeAt(after, p)
    if (!encoded.ok) changed = `it no longer encodes (${encoded.path}: ${encoded.reason})`
    else if (canonical(encoded.value) !== canonical(c.args[i]!)) changed = "its encoding changed"
    if (changed !== null) violations.push(`$arg${i}: argument mutated by the call (${changed}); the model has no post-state for it`)
    pushAll(violations, extra)
  })
  for (const i of [...declared].sort((a, b) => a - b)) {
    const type = fn.params[i]
    if (type === undefined) continue
    const paths: string[] = []
    const encoded = codec.encodeAt(r.args?.[i], type, paths)
    if (!encoded.ok) return unencodable("post", `$arg${i}${encoded.path.replace(/^\$/, "")}: ${encoded.reason}`)
    post.push(encoded.value)
    pushAll(dropped, paths.map((p) => p.replace(/^\$/, () => `$arg${i}`)))
  }
  const facts = [
    ...outcome.erased.filter((e) => !instances.includes(e) && !insideDropped(e.path, dropped)).map(erasedText),
    ...bigints.filter((text) => !insideDropped(text.slice(0, text.lastIndexOf(": ")), dropped)),
  ]
  const seen = { post, violations: [...facts, ...violations], ...(dropped.length === 0 ? {} : { dropped }), ...(outcome.got === undefined ? {} : { got: outcome.got }) }
  if (error !== null) return { k: "error", error, ...seen }
  return { k: thrown ? "throw" : "ok", value, ...seen }
}

/** What the comparison needs of `fn`: its result and thrown types, and the declared-mutated parameters with their types
 * (ascending index: the order the oracle answers the post-state in, `Backward.lean` / `oracle.ts`). */
export const signatureOf = (fn: DrtFunction): CompareSignature => ({
  result: fn.result,
  throws: fn.throws,
  mutated: [...new Set(fn.mutatesParams)].sort((a, b) => a - b).flatMap((index) => (fn.params[index] === undefined ? [] : [{ index, type: fn.params[index]! }])),
})

/* ---------------- the report ---------------- */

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
  /** Of these, how many were given and not drawn ({@link DrtOptions.given}), and how many of them agreed on a value. Absent: none was given. */
  readonly given?: { readonly cases: number; readonly ok: number }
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

const sortedRecord = <T>(m: ReadonlyMap<string, T>): Record<string, T> => Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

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

/* ---------------- the run ---------------- */

export interface FunctionRun {
  readonly report: FunctionReport
  /** The evidence of each of the function's schema input domains, from its cases (T-P5-12). */
  readonly inputDomains: readonly DrtInputDomain[]
  readonly divergent: Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>
  /** The harness failures of its cases, then the settles the runner gave up (T-P6-281), added when its module's runner closed. */
  readonly harness: HarnessRecord[]
  /** The runner faults placed on this function's cases, read when its module's runner closed (D-06 A1). */
  faults: PlacedFault[]
}

/** The calls issued to one module's runner, in the order the runner numbered them (ids are assigned at `run`,
 * synchronously, so a span's `base` is exactly its first call's id). A runner fault names the id of the last
 * call whose reply preceded it (`afterCall`); the ledger turns that into the case whose window it surfaced in. */
export interface CallLedger {
  issued: number
  readonly spans: { readonly base: number; readonly fn: DrtFunction; readonly cases: readonly DrtCase[] }[]
}

interface Lane {
  readonly oracle: OracleProcess
  readonly workers: Map<string, TsRunner>
  readonly ledgers: Map<string, CallLedger>
}

/** What the worker of a module needs for the functions that its declarations take (T-P6-610). */
export function handedIn(functions: readonly DrtFunction[], codec: ValueCodec): Pick<TsRunnerOptions, "handed"> {
  const types = functions.flatMap((f) => f.callbacks ?? []).flatMap((c) => c.takes ?? [])
  return types.length === 0 ? {} : { handed: declsOf(types.filter((t) => t !== null), codec) }
}

const laneWorker = (lane: Lane, fn: DrtFunction, opts: DrtOptions, isolateModules: ReadonlySet<string>): TsRunner => {
  let w = lane.workers.get(fn.module)
  if (w === undefined) {
    const observeClock = opts.functions.some((f) => f.module === fn.module && f.readsClock === true)
    w = openTsRunner(fn.modulePath, { timeoutMs: opts.timeoutMs, isolation: isolateModules.has(fn.module) ? "per-call" : "per-module", observeClock, ...handedIn(opts.functions.filter((f) => f.module === fn.module), opts.codec), ...(opts.notEs === undefined ? {} : { watched: [...opts.notEs.keys()] }), ...patienceOf(opts) })
    lane.workers.set(fn.module, w)
  }
  return w
}

/** Record a chunk's calls in the module's ledger (which call id each case got). */
function record(lane: Lane, fn: DrtFunction, chunk: readonly DrtCase[]): void {
  const ledger = lane.ledgers.get(fn.module) ?? { issued: 0, spans: [] }
  lane.ledgers.set(fn.module, ledger)
  ledger.spans.push({ base: ledger.issued, fn, cases: chunk })
  ledger.issued += chunk.length
}

/** Run a chunk of cases on the module's runner and record which call id each one got. */
function runChunk(lane: Lane, worker: TsRunner, fn: DrtFunction, chunk: readonly DrtCase[], codec: ValueCodec, budget: CaseBudget): Promise<TsOutcome[]> {
  record(lane, fn, chunk)
  return callEach(chunk, budget, (c, timeoutMs) => worker.run([{ ...nodeCall(fn, c, codec), timeoutMs }]))
}

/** The outcomes of `cases` on a runner, in order: one request for each, so that the limit of a call knows how the one before it ended. */
const callEach = <C, O extends { readonly k: string }>(cases: readonly C[], budget: CaseBudget, call: (c: C, limit: () => number) => Promise<readonly O[]>): Promise<O[]> =>
  Promise.all(cases.map(async (c) => {
    const [outcome] = await call(c, budget.next)
    if (outcome!.k === "timeout") budget.missed()
    return outcome!
  }))

/** The limits of a declaration's cases on the two sides. */
interface CaseBudgets {
  readonly node: CaseBudget
  readonly lean: CaseBudget
}

/** The verdicts of a chunk of a plain declaration: Node and the oracle run in parallel on the same encoded inputs. */
async function plainChunk(fn: DrtFunction, chunk: readonly DrtCase[], start: number, lane: Lane, worker: TsRunner, opts: DrtOptions, budgets: CaseBudgets, texts: Map<number, string>): Promise<Verdict[]> {
  const sig = signatureOf(fn)
  const probe = syncProbe(fn.key, start)
  const [answers, nodes] = await Promise.all([
    lane.oracle.ask([...chunk.map((c) => c.request), probe.request], budgets.lean, chunk.length),
    runChunk(lane, worker, fn, chunk, opts.codec, budgets.node),
  ])
  // Answers carry no request id: the self-identifying probe after the
  // chunk proves every answer before it was paired with its own request.
  const unproved = outOfStep(probe, answers[chunk.length]!)
  return chunk.map((c, i) => {
    const node = captureNode(fn, c, nodes[i]!, opts.codec)
    if (opts.countAnswers === true && node.k === "ok") texts.set(c.index, jsonText([node.value, ...node.post].map(toJson)))
    return unproved ?? classifyCase(c, node, answers[i]!, sig, opts.codec)
  })
}

/** The verdict of every case of a chunk, or of one case, whose closing request got `last`: null when that proves the pairing. */
export function outOfStep(probe: { matches(a: LeanAnswer): boolean }, last: LeanAnswer): Verdict | null {
  if (probe.matches(last)) return null
  if (last.k === "unstarted") return { bucket: "harness", detail: last.detail }
  const got = ended(last) ? `no answer ${describeLean(last)}` : "another answer"
  return { bucket: "harness", detail: `the oracle's answers are out of step with its requests (the synchronization probe behind them got ${got}, EL-COMP-009 §7.1)` }
}

/** Not an answer that the oracle gave: it had none, and its process was replaced or never started. */
const ended = (a: LeanAnswer): boolean => a.k === "timeout" || a.k === "stuck" || a.k === "crash" || a.k === "unstarted"

/** An oracle that wrote `n` lines more than it was asked for. */
export const tooManyLines = (n: number): string => `the oracle wrote ${n} answer line(s) with no request pending: answers cannot be paired with requests (EL-COMP-009 §7.1)`

/** The verdicts of a chunk of an Effect function (T-P5-11, `effect-gate.ts`): Node runs first, with the sampled replies
 * as its stubs; the oracle is then asked with the services script built from the port calls Node made, every
 * operation argument-checked (EL-COMP-009 §7.6 Decision 2). */
async function effectChunk(fn: EffectFunction, chunk: readonly DrtCase[], start: number, lane: Lane, worker: TsRunner, opts: DrtOptions, budgets: CaseBudgets): Promise<Verdict[]> {
  const cases = chunk as readonly EffectCase[]
  record(lane, fn, cases)
  const outcomes = await callEach(cases, budgets.node, (c, timeoutMs) => worker.runEffect([{ ...effectCall(fn, c, opts.codec), timeoutMs }]))
  const nodes = cases.map((c, i) => captureEffect(fn, c, outcomes[i]!, opts.codec))
  const scripts = cases.map((c, i) => argumentCheckedScript(fn.effect, c, nodes[i]!.calls ?? [], opts.codec))
  const probe = syncProbe(fn.key, start)
  const answers = await lane.oracle.ask([...cases.map((c, i) => effectRequest(fn, c, scripts[i]!.script)), probe.request], budgets.lean, cases.length)
  const unproved = outOfStep(probe, answers[cases.length]!)
  return cases.map((c, i) => unproved ?? classifyEffect(fn, c, c.outside ?? scripts[i]!.outside, nodes[i]!, answers[i]!, opts.codec))
}

/** One runner fault, placed on the case of the window it surfaced in (D-06 A1). */
export interface PlacedFault {
  readonly fn: DrtFunction
  readonly first: DrtCase
  readonly message: string
  readonly afterCall: number
  /** Whose fault it is (`TsFault.call`). */
  readonly call?: number | null
  /** Nothing came, and what might have is of the calls from this one to `afterCall` (`TsFault.since`). */
  readonly since?: number
  /** The runner gave up the settle and knows nothing about the module (`TsFault.undecided`): a harness record, not a divergence. */
  readonly undecided?: true
}

/** Which case each of a module's runner faults belongs to: that of the call it comes from, whenever it arrived (T-P6-604). A fault that is no
 * call's belongs to the module, and stands at its first case. Of a worker that died or was blocked between two calls only the last reply is known:
 * it is placed on the case after it, or on the module's last one. */
export function placeFaults(ledger: CallLedger | undefined, faults: readonly TsFault[]): PlacedFault[] {
  if (ledger === undefined || ledger.spans.length === 0) return []
  const last = ledger.issued - 1
  return faults.map((fault): PlacedFault => {
    const id = Math.min(Math.max(fault.call === undefined ? fault.afterCall + 1 : fault.since ?? fault.call ?? 0, 0), last)
    const span = ledger.spans.find((s) => id >= s.base && id < s.base + s.cases.length)!
    return { fn: span.fn, first: span.cases[id - span.base]!, message: fault.message, afterCall: fault.afterCall, ...(fault.call === undefined ? {} : { call: fault.call }), ...(fault.since === undefined ? {} : { since: fault.since }), ...(fault.undecided === true ? { undecided: true } : {}) }
  })
}

/** What the record of a function says when its module left a fault that no known call answers for. */
export function describeNotJudged({ message, afterCall, since, undecided }: Pick<PlacedFault, "message" | "afterCall" | "since" | "undecided">): string {
  return `not judged: ${since !== undefined ? message : undecided === true ? describeUndecided(message, afterCall) : `the module left a runner fault that belongs to no known call (${JSON.stringify(message)})`}, and it may be this function's`
}

/** The run of a function whose agreeing cases say nothing, since `fault` may be its own: they become harness failures, so that no reader of the
 * report counts the function as compared. */
export function notJudged(run: FunctionRun, fault: PlacedFault): FunctionRun {
  const { dropped: _dropped, ...report } = run.report
  // The function where an undecided fault stands has its record already.
  const said = fault.undecided === true && fault.since === undefined && fault.fn.key === report.key
  return {
    ...run,
    report: { ...report, ok: 0, throw: 0, harness: report.harness + report.ok + report.throw },
    harness: said ? run.harness : [...run.harness, { key: report.key, caseIndex: -1, input: [], detail: reportedText(describeNotJudged(fault)) }],
  }
}

/** How a runner fault is reported. `divergence` fails the gate as a section 8.3 observation (EL-COMP-009; the
 * decision is D-06 A1 / CCR-EL-198: a fault is module behaviour the Lean model has no counterpart for, so a
 * pass would let a module differ from its translation); `warning` would list it without failing. The ONE place
 * the severity is set; the reversal is this one line plus a CCR amendment. */
export const FAULT_SEVERITY: "divergence" | "warning" = "divergence"

/** The report's wording of a runner fault: the call it comes from, or that none is known. Where only the last reply is known, it names that. */
export function describeFault({ message, afterCall, call }: Pick<PlacedFault, "message" | "afterCall" | "call">): string {
  const from = call === undefined ? `surfaced after call ${afterCall}; may originate from an earlier call or a timer` : call === null ? "it belongs to no known call, like one that the module raises while it loads" : `raised by call ${call}, or by a timer, promise or request that it left behind`
  return `the module left a runner fault: ${JSON.stringify(message)} (${from})`
}

/** The report's wording of a settle the runner gave up (T-P6-281): no statement about the module, so no `fault`. */
export function describeUndecided(message: string, afterCall: number): string {
  return `whether the module leaves a runner fault is undecided: ${JSON.stringify(message)} (after call ${afterCall})`
}

/** How many harness records of one declaration carry their input. */
const HARNESS_WITH_INPUT = 20
/** Add a harness failure of a case; beyond the first `HARNESS_WITH_INPUT` it is counted without its input. */
function pushHarness(records: HarnessRecord[], fn: DrtFunction, c: DrtCase, detail: string): void {
  if (records.length < HARNESS_WITH_INPUT) records.push({ key: fn.key, caseIndex: c.index, input: inputOf(fn, c), detail: reportedText(detail) })
  else records.push({ key: fn.key, caseIndex: c.index, input: [], detail: "(further harness errors elided)" })
}

/** The prefix of the warning a fault becomes when `FAULT_SEVERITY` is `warning` (`mergeReports` keeps them). */
const FAULT_WARNING = "runner fault: "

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

/** The number of cases a function gets (one for a nullary function or a
 * constant: it has exactly one input). */
export const casesFor = (fn: DrtFunction, perFunction: number): number => (hasInputs(fn) ? perFunction : 1)

/** The evidence of each schema input domain of `fn` from the cases it ran (T-P5-12): the argument a case checks is the
 * value Node is called with (the case's tsl-value decoded at the parameter's type, as {@link nodeCall} decodes it; an
 * ill-typed case's placeholder is `undefined`, which no schema of a parameter accepts), counted by T-P5-07's
 * `dischargeInputDomain`. No case (a declaration that was not run): 0 checked. */
export function inputDomainsOf(fn: DrtFunction, cases: readonly DrtCase[], codec: ValueCodec): DrtInputDomain[] {
  const domains = [...(fn.schemaDomains ?? [])].sort((a, b) => a.param - b.param)
  if (domains.length === 0) return []
  const tuples = cases.map((c) => (c.illTyped ? c.args.map(() => undefined) : c.args.map((a, i) => codec.decode(a, fn.params[i]!))))
  return domains.map((d) => {
    const checked = dischargeInputDomain(fn.key, d, tuples)
    return { decl: fn.key, param: d.param, schemaId: d.schemaId, drawn: d.schema === undefined ? "type" : "schema", cases: checked.cases, outside: checked.outside }
  })
}

/** Generate a function's cases: sample `i` is fast-check's run `i` under the
 * function seed, so `path: String(i)` replays it (shrinking). */
export function generateCases(fn: DrtFunction, seed: number, n: number, codec: ValueCodec, literals: LiteralPools | undefined): DrtCase[] {
  if (!hasInputs(fn)) return Array.from({ length: n }, (_, i) => caseOf(fn, isEffectFunction(fn) ? { args: [], replies: fn.effect.ports.map(() => []) } : [], i, codec))
  const samples = fc.sample(sampleArbitrary(fn, codec, literals), { seed, numRuns: n })
  return samples.map((raw, i) => caseOf(fn, raw, i, codec))
}

/** The cases of `opts.given` for `fn`, numbered after the drawn ones. */
function givenCases(fn: DrtFunction, drawn: readonly DrtCase[], opts: DrtOptions): DrtCase[] {
  if (isEffectFunction(fn) || fn.made !== undefined || (fn.callbacks ?? []).length > 0 || !hasInputs(fn)) return []
  const met = new Set(drawn.map((c) => c.request))
  const out: DrtCase[] = []
  for (const args of opts.given?.get(fn.key) ?? []) {
    const c = makeCase(fn, args, drawn.length + out.length, opts.codec)
    if (c.illTyped || met.has(c.request)) continue
    met.add(c.request)
    out.push(c)
  }
  return out
}

const CHUNK = 2000
/** A timed-out or crashed case is re-run once with this many times the budget. */
export const RETRY_FACTOR = 6

const timeSensitive = (v: Verdict): boolean =>
  // A Node timeout against any Lean answer: `timeout/ok`, `timeout/throw`, and an Effect run's `timeout/<channel>`.
  (v.bucket === "outside" && (v.reason === "div?" || v.reason === "crash")) || (v.bucket === "divergence" && v.kind.startsWith("timeout/"))
/** What a verdict of no answer says, for the count of the confirmed ones; `null` for any other (a crash is none: it needs no
 * limit to end, so its retry is short). */
const noAnswer = (v: Verdict): string | null => (v.bucket === "divergence" && v.kind.startsWith("timeout/") ? v.kind : v.bucket === "outside" && v.reason === "div?" ? v.reason : null)
/** Functions in flight per lane. */
const WINDOW = 4

/** What a failure to draw says when the engine had no stack left for a value; `null` for any other failure. No drawn value has more than
 * {@link DEPTH_LIMIT} levels, far from what the stack holds, so this is the last net: how much is free depends on the run (T-P6-484). */
const tooDeep = (failure: unknown): string | null =>
  isStackLimit(failure) ? `no value could be drawn: the engine had no stack left for one of at most ${DEPTH_LIMIT} levels, so another run may differ (${failure.message})` : null

/** Run one function's cases; a text is why the run leaves the function out: a value of its cases could not be drawn. Nothing
 * was asked of a worker or of the oracle by then. */
async function runFunction(fn: DrtFunction, lane: Lane, opts: DrtOptions, isolateModules: ReadonlySet<string>): Promise<FunctionRun | string> {
  const seed = functionSeed(opts.seed, fn.key)
  const n = casesFor(fn, opts.casesPerFunction)
  let cases: DrtCase[]
  try {
    cases = generateCases(fn, seed, n, opts.codec, opts.literals?.get(fn.module))
  } catch (failure) {
    const why = tooDeep(failure)
    if (why === null) throw failure
    return `no generator: ${why}`
  }
  const drawn = cases.length
  pushAll(cases, givenCases(fn, cases, opts))
  let givenOk = 0
  const texts = new Map<number, string>()
  const answers = new Set<string>()
  const worker = laneWorker(lane, fn, opts, isolateModules)
  const outside = new Map<string, number>()
  const divergent = new Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>()
  const harness: HarnessRecord[] = []
  const faults: PlacedFault[] = []
  let ok = 0
  let thrown = 0
  let dropped = 0
  let divergences = 0
  let outOfModel = 0
  let cutShort = 0
  const situations = new Map<CallSituation | InputSituation, SituationCount>()
  const cut = opts.fullLimits !== true
  const budgets: CaseBudgets = { node: new CaseBudget(opts.timeoutMs, cut), lean: new CaseBudget(opts.timeoutMs, cut) }
  /** How many cases were confirmed to have no answer, by what they say. Counted in the order of the cases. */
  const confirmed = new Map<string, number>()
  for (let start = 0; start < cases.length; start += CHUNK) {
    const chunk = cases.slice(start, start + CHUNK)
    const verdicts = isEffectFunction(fn) ? await effectChunk(fn, chunk, start, lane, worker, opts, budgets) : await plainChunk(fn, chunk, start, lane, worker, opts, budgets, texts)
    // A timeout or a crash on either side may be the machine, not the
    // program: such a case is re-run once on fresh processes with a
    // RETRY_FACTOR× longer budget, and that verdict is the case's verdict (a
    // program that really does not terminate times out again). This keeps
    // the report independent of machine load. Once CONFIRMED_ENDLESS cases
    // of the declaration have the same verdict of no answer from a retry,
    // the next case with that verdict keeps it untried (T-P6-408).
    for (let i = 0; i < chunk.length; i += 1) {
      if (!timeSensitive(verdicts[i]!)) continue
      const first = noAnswer(verdicts[i]!)
      if (cut && first !== null && (confirmed.get(first) ?? 0) >= CONFIRMED_ENDLESS) {
        cutShort += 1
        continue
      }
      const fresh = openCaseProbe({ codec: opts.codec, timeoutMs: opts.timeoutMs * RETRY_FACTOR, ...patienceOf(opts), oracle: opts.oracle }, "per-call")
      try {
        const again = await fresh.runCase(fn, chunk[i]!)
        verdicts[i] = again.verdict!
        // What the module left behind there may be what cost the case its first answer: it is reported like a fault of the first run.
        for (const { message, undecided } of again.faults) {
          const afterCall = chunk[i]!.index - 1
          if (undecided === true) pushHarness(harness, fn, chunk[i]!, describeUndecided(message, afterCall))
          else faults.push({ fn, first: chunk[i]!, message, afterCall })
        }
      } finally {
        fresh.close()
      }
      const again = noAnswer(verdicts[i]!)
      if (again !== null) confirmed.set(again, (confirmed.get(again) ?? 0) + 1)
    }
    chunk.forEach((c, i) => {
      const verdict = verdicts[i]!
      for (const s of [...calledWith(fn, c, opts.codec).situations, ...inputSituations(c.args)]) {
        const { cases, outside } = situations.get(s) ?? { cases: 0, outside: 0 }
        situations.set(s, { cases: cases + 1, outside: outside + (verdict.bucket === "outside" ? 1 : 0) })
      }
      switch (verdict.bucket) {
        case "agree":
          // An Effect run's success counts with the normal completions; its failures and defects with the throws.
          if (verdict.outcome === "ok" || verdict.outcome === "success") {
            ok += 1
            if (c.index >= drawn) givenOk += 1
            const text = texts.get(c.index)
            if (text !== undefined) answers.add(text)
          } else thrown += 1
          if (verdict.dropped === true) dropped += 1
          break
        case "outside":
          outOfModel += 1
          outside.set(verdict.reason, (outside.get(verdict.reason) ?? 0) + 1)
          break
        case "divergence": {
          divergences += 1
          const seen = divergent.get(verdict.kind)
          if (seen === undefined) divergent.set(verdict.kind, { first: c, firstVerdict: verdict, count: 1 })
          else seen.count += 1
          break
        }
        case "harness":
          pushHarness(harness, fn, c, verdict.detail)
          break
      }
    })
  }
  const shallower = fn.params.flatMap((type, param) => {
    // A parameter with a schema is drawn from it.
    if ((fn.schemaDomains ?? []).some((domain) => domain.param === param && domain.schema !== undefined)) return []
    const depth = shallowerDepth(type, opts.codec)
    return depth === undefined ? [] : [{ param, depth }]
  })
  const shallowerReplies = !isEffectFunction(fn) ? [] : fn.effect.ports.flatMap((port) =>
    [...port.ops.flatMap((op) => [{ name: op.name, type: op.success }, { name: `${op.name} (its failure)`, type: op.failure }]), ...requiredData(port)].flatMap(({ name, type }) => {
      const depth = isNever(type) ? undefined : shallowerDepth(type, opts.codec)
      return depth === undefined ? [] : [{ of: `${port.key}.${name}`, depth }]
    }))
  const notCompared = notComparedOf(fn)
  const report: FunctionReport = {
    key: fn.key,
    seed,
    cases: cases.length,
    ...(cases.length === drawn ? {} : { given: { cases: cases.length - drawn, ok: givenOk } }),
    ...(opts.countAnswers === true && !isEffectFunction(fn) ? { answers: answers.size } : {}),
    distinctInputs: new Set(cases.map((c) => c.request)).size,
    ok,
    throw: thrown,
    ...(dropped === 0 ? {} : { dropped }),
    outOfModel,
    outside: sortedRecord(outside),
    outOfModelRatio: cases.length === 0 ? 0 : Math.round((outOfModel / cases.length) * 10000) / 10000,
    divergences,
    harness: harness.length,
    ...(cutShort === 0 ? {} : { cutShort }),
    ...(shallower.length === 0 ? {} : { shallower }),
    ...(shallowerReplies.length === 0 ? {} : { shallowerReplies }),
    ...(situations.size === 0 ? {} : { situations: sortedRecord(situations) }),
    ...(notCompared.length === 0 ? {} : { notCompared }),
  }
  return { report, inputDomains: inputDomainsOf(fn, cases, opts.codec), divergent, harness, faults }
}

/** A request no oracle can answer with a value: an unknown declaration id
 * carrying a nonce, which the oracle names in its `error` answer (§7.2). */
export function syncProbe(key: string, start: number): { readonly request: string; matches(a: LeanAnswer): boolean } {
  const id = `v:tsl-drt-sync#${key}@${start}`
  return {
    request: JSON.stringify({ fn: id, args: [] }),
    matches: (a) => a.k === "error" && a.message.includes(id),
  }
}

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

/** One case run on processes of its own (a confirmation, a shrink step, a time-sensitive retry): the verdict (`null`
 * when the Lean side did not run), the runner faults that surfaced, and both sides as the report words them. */
export interface CaseRun {
  readonly verdict: Verdict | null
  readonly faults: readonly TsFault[]
  readonly node: string
  readonly lean: string
}

/** The one "run this case on fresh processes" operation of the gate, for a plain declaration (the differential probe,
 * `probe.ts`) and for an Effect function (`openEffectProbe`). Never rejects. */
export interface CaseProbe {
  runCase(fn: DrtFunction, c: DrtCase): Promise<CaseRun>
  close(): void
}

/** A probe of its own processes (`isolation` for the module state): it runs an Effect function's case as an Effect run
 * and any other case through the differential probe. */
export function openCaseProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): CaseProbe {
  let plain: ReturnType<typeof openDifferentialProbe> | null = null
  let effect: CaseProbe | null = null
  return {
    async runCase(fn, c) {
      if (isEffectFunction(fn) && isEffectCase(c)) return (effect ??= openEffectProbe(env, isolation)).runCase(fn, c)
      const r = await (plain ??= openDifferentialProbe(env, isolation)).runCase(fn, c)
      return { verdict: r.verdict, faults: r.faults, node: describeNode(r.node), lean: r.lean.k === "answered" ? describeLean(r.lean.answer) : `(skipped: ${r.lean.reason})` }
    },
    close() {
      plain?.close()
      effect?.close()
    },
  }
}

/** The Effect half of {@link openCaseProbe}: one runner per module and one oracle process, owned by the probe. Node runs
 * first; the oracle is asked with the services script built from Node's port calls (`effectChunk`, one case). */
function openEffectProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): CaseProbe {
  const runners = new Map<string, TsRunner>()
  let oracle: OracleProcess | null = null
  let closed = false
  const unavailable = (reason: string, node: string): CaseRun => ({ verdict: null, faults: [], node, lean: `(skipped: ${reason})` })
  return {
    async runCase(fn, c) {
      if (closed || !isEffectFunction(fn) || !isEffectCase(c)) return unavailable(closed ? "the probe was closed" : "not an Effect case", "(not run)")
      try {
        let runner = runners.get(fn.modulePath)
        if (runner === undefined) {
          runner = openTsRunner(fn.modulePath, { timeoutMs: env.timeoutMs, isolation, ...patienceOf(env) })
          runners.set(fn.modulePath, runner)
        }
        const faultsBefore = runner.faults().length
        const [outcome] = await runner.runEffect([effectCall(fn, c, env.codec)])
        await runner.settle()
        const node = captureEffect(fn, c, outcome!, env.codec)
        const faults = runner.faults().slice(faultsBefore)
        const source = typeof env.oracle === "function" ? await env.oracle() : env.oracle
        if ("unavailable" in source) return { ...unavailable(source.unavailable, describeEffectNode(node)), faults }
        const { script, outside } = argumentCheckedScript(fn.effect, c, node.calls ?? [], env.codec)
        oracle ??= new OracleProcess(source, env.timeoutMs, env.patienceMs)
        const { answer, unproved } = await oracle.askCase(effectRequest(fn, c, script))
        return { verdict: unproved ?? classifyEffect(fn, c, c.outside ?? outside, node, answer, env.codec), faults, node: describeEffectNode(node), lean: describeLean(answer) }
      } catch (failure) {
        return unavailable(`probe failure: ${failure instanceof Error ? failure.message : String(failure)}`, "(probe failure)")
      }
    },
    close() {
      closed = true
      for (const r of runners.values()) r.close()
      runners.clear()
      oracle?.close()
    },
  }
}

/** What the input of a report does not show of the call (T-P6-313). */
function madeText(fn: DrtFunction, c: DrtCase, codec: ValueCodec): { readonly calledWith?: readonly string[] } {
  const { situations } = calledWith(fn, c, codec)
  return situations.length === 0 ? {} : { calledWith: situations.map((s) => CALL_SITUATIONS[s]) }
}

/** Confirm a divergence on fresh processes, then shrink it under a property
 * that fails exactly when the same divergence kind recurs. A `fault` divergence recurs when the module
 * leaves the same runner fault (`faultMessage`) on the re-run. */
async function investigate(fn: DrtFunction, kind: DivergenceKind, first: DrtCase, detail: string, count: number, opts: DrtOptions, faultMessage: string | null): Promise<DivergenceRecord> {
  const seed = functionSeed(opts.seed, fn.key)
  const replay = `pnpm ts-lean drt --profile ${opts.profile} --seed ${opts.seed} --cases ${opts.casesPerFunction} --only ${fn.key}${opts.zone === undefined ? "" : ` --zone ${opts.zone.name}`}`
  const base = { key: fn.key, kind, functionSeed: seed, caseIndex: first.index, occurrences: count, input: inputOf(fn, first), ...madeText(fn, first, opts.codec), detail: reportedText(detail), replay }
  const env = (factor: number): ProbeEnv => ({ codec: opts.codec, timeoutMs: opts.timeoutMs * factor, ...patienceOf(opts), oracle: opts.oracle })
  const sameKind = (r: CaseRun): boolean => (kind === "fault"
    ? r.faults.some((f) => f.message === faultMessage)
    : r.verdict !== null && r.verdict.bucket === "divergence" && r.verdict.kind === kind)
  // That a call has no answer is said of the full limit only, as for a case; the shrink steps in between take the normal one.
  const full = kind.startsWith("timeout/") ? RETRY_FACTOR : 1
  const confirmer = openCaseProbe(env(full), "per-call")
  try {
    let again = await confirmer.runCase(fn, first)
    if (!sameKind(again) && again.verdict !== null && timeSensitive(again.verdict)) {
      // A confirmation that timed out or crashed may be the machine, not the
      // program: re-run once with the RETRY_FACTOR× budget, as a case is
      // (§8.5), so load never turns a real divergence into `flaky`.
      const slow = openCaseProbe(env(RETRY_FACTOR), "per-call")
      try {
        again = await slow.runCase(fn, first)
      } finally {
        slow.close()
      }
    }
    if (!sameKind(again)) return { ...base, status: "flaky", minimal: null }
  } finally {
    confirmer.close()
  }
  // Nothing was drawn, or not this case: there is nothing to shrink.
  if (!hasInputs(fn) || first.index >= casesFor(fn, opts.casesPerFunction)) {
    return { ...base, status: "confirmed", minimal: null }
  }
  // Shrink: fast-check replays run `caseIndex` (`path`) under the function
  // seed and shrinks while the property fails, i.e. while the same kind of
  // divergence recurs, so every accepted step is a re-run divergence.
  const shrinker = openCaseProbe(env(1), fn.mutatesCaptures ? "per-call" : "per-module")
  const last: { v: CaseRun | null } = { v: null }
  let ended: { readonly shrinkEnded?: string } = {}
  const noStack = (): void => { ended = { shrinkEnded: `the engine had no stack left while a smaller input was looked for (${STACK_LIMIT}), so another run may find a smaller one` } }
  try {
    const arb = fc.limitShrink(sampleArbitrary(fn, opts.codec, opts.literals?.get(fn.module)), opts.maxShrinks ?? 200)
    const details = await fc.check(
      fc.asyncProperty(arb, async (raw) => {
        let c: DrtCase
        try {
          c = caseOf(fn, raw, first.index, opts.codec)
        } catch (failure) {
          if (tooDeep(failure) === null) throw failure
          noStack()
          return true // No step: the input cannot be made a case.
        }
        const r = await shrinker.runCase(fn, c)
        if (sameKind(r)) {
          last.v = r
          return false
        }
        return true
      }),
      { seed, path: String(first.index), numRuns: first.index + 1 },
    ).catch((failure: unknown) => {
      // The divergence recurred: it stands without a smaller input when a step of the shrinking is too deep to draw.
      if (tooDeep(failure) === null) throw failure
      noStack()
      return null
    })
    if (details === null || !details.failed || details.counterexample === null) return { ...base, ...ended, status: "confirmed", minimal: null }
    const minimalCase = caseOf(fn, details.counterexample[0], first.index, opts.codec)
    // The reported minimum is re-run once more on fresh processes.
    const finalRun = openCaseProbe(env(full), "per-call")
    try {
      const r = await finalRun.runCase(fn, minimalCase)
      const confirmed = sameKind(r) ? r : full === 1 ? last.v : null
      if (confirmed === null || !sameKind(confirmed)) return { ...base, ...ended, status: "confirmed", minimal: null }
      return {
        ...base,
        ...ended,
        status: "confirmed",
        minimal: {
          input: inputOf(fn, minimalCase),
          ...madeText(fn, minimalCase, opts.codec),
          detail: kind === "fault" ? detail : confirmed.verdict?.bucket === "divergence" ? confirmed.verdict.detail : "",
          node: kind === "fault" ? `fault: ${faultMessage ?? ""}` : confirmed.node,
          lean: confirmed.lean,
          shrinks: details.numShrinks,
          path: details.counterexamplePath ?? String(first.index),
        },
      }
    } finally {
      finalRun.close()
    }
  } finally {
    shrinker.close()
  }
}

/** Partition whole modules into `n` parts, largest first onto the least
 * loaded part (ties by name): deterministic, and the result of a run does
 * not depend on it (per-declaration seeds). */
export function partitionModules(functions: readonly DrtFunction[], n: number): Map<number, Set<string>> {
  const size = new Map<string, number>()
  for (const f of functions) size.set(f.module, (size.get(f.module) ?? 0) + 1)
  const load = Array.from({ length: Math.max(1, n) }, () => 0)
  const parts = new Map<number, Set<string>>()
  for (const m of [...size.keys()].sort((a, b) => size.get(b)! - size.get(a)! || (a < b ? -1 : 1))) {
    const part = load.indexOf(minOf(load))
    load[part] = load[part]! + size.get(m)!
    parts.set(part, (parts.get(part) ?? new Set<string>()).add(m))
  }
  return parts
}

/** Run the DRT gate over `functions`. The report is deterministic for a
 * given seed, corpus and oracle: it holds no timings. */
export async function runDrt(opts: DrtOptions): Promise<DrtReport> {
  const log = opts.log ?? (() => {})
  if (opts.zone !== undefined) {
    const problem = zoneProblem(opts.zone, hostEnv())
    if (problem !== null) throw new Error(`drt: ${problem}`)
  } else {
    const problem = zonelessProblem(opts.functions, hostEnv(), hostZoneName())
    if (problem !== null) throw new Error(`drt: ${problem}`)
  }
  // A zone-less run of a program that reads local time is a UTC run (`zonelessProblem` admitted it): the report says so.
  const zone = opts.zone?.name ?? (opts.functions.some((f) => f.readsLocalTime === true) ? "UTC" : undefined)
  const sorted = [...opts.functions].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const notRun: NotRun[] = []
  const runnable: DrtFunction[] = []
  for (const fn of sorted) {
    if (!fn.exported) notRun.push({ key: fn.key, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" })
    else if (fn.refused !== null) notRun.push({ key: fn.key, exported: true, reason: `no oracle: ${fn.refused}` })
    else {
      try {
        if (hasInputs(fn)) sampleArbitrary(fn, opts.codec, opts.literals?.get(fn.module))
        runnable.push(fn)
      } catch (failure) {
        // A parameter type without a form (T-VAL-06): the codec's refusal text, which the
        // translator's oracle entry carries for the same type; the generator's own
        // refusals (a raw position, no finite value) keep their wording.
        const reason = failure instanceof TslValueError ? `no oracle: ${failure.reason}` : `no generator: ${tooDeep(failure) ?? (failure instanceof Error ? failure.message : String(failure))}`
        notRun.push({ key: fn.key, exported: true, reason })
      }
    }
  }
  if (opts.shard !== undefined) {
    // A process shard (`--jobs`): whole modules, partitioned over the FULL
    // runnable set, so the shards are disjoint and cover it.
    const mine = partitionModules(runnable, opts.shard.count).get(opts.shard.index) ?? new Set<string>()
    const kept = runnable.filter((f) => mine.has(f.module))
    runnable.length = 0
    pushAll(runnable, kept)
  }
  const isolateModules = new Set(runnable.filter((f) => f.mutatesCaptures).map((f) => f.module))
  const jobs = Math.max(1, Math.min(opts.jobs ?? 1, runnable.length))
  const byModule = new Map<string, DrtFunction[]>()
  for (const fn of runnable) byModule.set(fn.module, [...(byModule.get(fn.module) ?? []), fn])
  const modules = [...byModule.keys()].sort()
  const laneOf = new Map<string, number>()
  for (const [lane, ms] of partitionModules(runnable, jobs)) for (const m of ms) laneOf.set(m, lane)
  const runs = new Map<string, FunctionRun>()
  const pendingWarnings: string[] = []
  const [ranAsEs, mayHaveRunAsEs] = [new Set<string>(), new Set<string>()]
  const lanes: Lane[] = Array.from({ length: jobs }, () => ({ oracle: new OracleProcess(opts.oracle, opts.timeoutMs, opts.patienceMs), workers: new Map(), ledgers: new Map() }))
  try {
    await Promise.all(lanes.map(async (lane, li) => {
      // A small window of functions in flight keeps both pipes full across
      // function boundaries; each function's cases stay in order.
      const mine = modules.filter((m) => laneOf.get(m) === li).flatMap((m) => byModule.get(m)!)
      const remaining = new Map<string, number>()
      for (const fn of mine) remaining.set(fn.module, (remaining.get(fn.module) ?? 0) + 1)
      let next = 0
      const pump = async (): Promise<void> => {
        while (next < mine.length) {
          const fn = mine[next++]!
          const r = await runFunction(fn, lane, opts, isolateModules)
          if (typeof r === "string") {
            notRun.push({ key: fn.key, exported: true, reason: r })
            log(`${fn.key}: not run, ${r}`)
          } else {
            runs.set(fn.key, r)
            log(`${fn.key}: ${r.report.cases} cases, ok ${r.report.ok}, throw ${r.report.throw}, outside ${r.report.outOfModel}, divergences ${r.report.divergences}, harness ${r.report.harness}`)
          }
          const left = remaining.get(fn.module)! - 1
          remaining.set(fn.module, left)
          if (left === 0) {
            // The module's runner is done: read its faults (never a call outcome) before it closes.
            const runner = lane.workers.get(fn.module)
            // A timer or request the module still holds after its last call is waited for (the runner's settle bound,
            // `TsRunner.faults` states the limit); a per-call runner settled before every reply.
            if (runner !== undefined) await runner.settle()
            if (runner !== undefined) {
              if (runner.pendingAtBound() > 0) pendingWarnings.push(pendingWarning(fn.module, runner.pendingAtBound()))
              const ledger = lane.ledgers.get(fn.module)
              const all = placeFaults(ledger, runner.faults()).sort((a, b) => (a.call ?? -1) - (b.call ?? -1))
              for (const placed of all) {
                const run = runs.get(placed.fn.key)
                if (run === undefined || placed.since !== undefined) continue
                // Like a fault it belongs to no case, so the case counts stay as they are; the record itself fails the gate.
                if (placed.undecided === true) pushHarness(run.harness, placed.fn, placed.first, describeUndecided(placed.message, placed.afterCall))
                else run.faults.push(placed)
              }
              // It may be the fault of any function of the module, and one with a fault of its own has that in the report already (T-P6-604).
              const nobodys = all.find((placed) => typeof placed.call !== "number" && placed.since === undefined)
              const lostWith = (key: string) => all.find(({ since, afterCall }) => since !== undefined && ledger!.spans.some(({ fn: of, base, cases }) => of.key === key && base <= afterCall && base + cases.length > since))
              for (const key of new Set(ledger?.spans.map((span) => span.fn.key))) {
                const run = runs.get(key)
                const fault = nobodys ?? all.find((placed) => placed.undecided === true && placed.since === undefined && placed.fn.key === key) ?? lostWith(key)
                if (run !== undefined && run.faults.length === 0 && fault !== undefined) runs.set(key, notJudged(run, fault))
              }
            }
            for (const path of runner?.ranAsEs() ?? []) ranAsEs.add(opts.notEs!.get(path)!)
            for (const path of runner?.mayHaveRunAsEs() ?? []) mayHaveRunAsEs.add(opts.notEs!.get(path)!)
            runner?.close()
            lane.workers.delete(fn.module)
          }
        }
      }
      await Promise.all(Array.from({ length: WINDOW }, pump))
    }))
  } finally {
    for (const lane of lanes) {
      lane.oracle.close()
      for (const w of lane.workers.values()) w.close()
    }
  }
  // A function left out while it drew its cases stands among the not-run ones, in the order of the keys, whichever lane met it.
  notRun.sort(byKey)
  const ran = runnable.filter((f) => runs.has(f.key))
  const functions = ran.map((f) => runs.get(f.key)!.report)
  const unsolicited = lanes.reduce((n, lane) => n + lane.oracle.unsolicited, 0)
  const divergenceRecords: DivergenceRecord[] = []
  const faultWarnings: string[] = [...pendingWarnings]
  for (const fn of ran) {
    const run = runs.get(fn.key)!
    // A runner fault is an observation beside the case verdicts, which it never changes (A1 invariant):
    // the function's faults, first one first, become one `fault` divergence (or a warning, FAULT_SEVERITY).
    const faultKinds = new Map<string, PlacedFault[]>()
    for (const placed of run.faults) faultKinds.set(placed.message, [...(faultKinds.get(placed.message) ?? []), placed])
    const firstFault = run.faults[0]
    if (firstFault !== undefined) {
      if (FAULT_SEVERITY === "warning") {
        for (const [message, placed] of faultKinds) faultWarnings.push(`${FAULT_WARNING}${fn.key}: ${describeFault(placed[0]!)} (${placed.length} time(s))`)
      } else {
        run.divergent.set("fault", { first: firstFault.first, firstVerdict: { bucket: "divergence", kind: "fault", detail: describeFault(firstFault) }, count: run.faults.length })
      }
    }
    for (const [kind, d] of [...run.divergent].sort(([a], [b]) => (a < b ? -1 : 1))) {
      log(`investigating ${fn.key} ${kind} (case ${d.first.index})`)
      divergenceRecords.push(await investigate(fn, kind, d.first, d.firstVerdict.bucket === "divergence" ? d.firstVerdict.detail : "", d.count, opts, kind === "fault" ? firstFault!.message : null))
    }
  }
  // Records with no run of their own follow the runs' (the order `mergeReports` restores).
  const harness = ran.flatMap((f) => runs.get(f.key)!.harness)
  if (unsolicited > 0) harness.push({ key: ORACLE_RECORD, caseIndex: -1, input: [], detail: tooManyLines(unsolicited) })
  // Every domain of a declaration this run read: a run one from its cases, a not-run one with none checked. A shard
  // lists the not-run ones of the whole selection, as it lists `notRun`; a runnable one of another shard is that shard's.
  const notRunKeys = new Set(notRun.map((n) => n.key))
  const inputDomains = [...ran.flatMap((f) => runs.get(f.key)!.inputDomains), ...sorted.filter((f) => notRunKeys.has(f.key)).flatMap((f) => inputDomainsOf(f, [], opts.codec))]
  return withZone(finalizeReport(opts, functions, notRun, divergenceRecords, harness, faultWarnings, inputDomains, ranAsEs, mayHaveRunAsEs), zone)
}

/** The report with its zone recorded after `inputDomains` (none when the run stated none). */
function withZone(report: DrtReport, zone: string | undefined): DrtReport {
  if (zone === undefined) return report
  const { warnings, blindSpots, divergences, harness, ...head } = report
  return { ...head, zone, warnings, blindSpots, divergences, harness }
}

/** The modules as the report records them: sorted by path, each a fresh `{path, tsirHash}` record. */
const sortedModules = (modules: readonly DrtModuleHash[]): readonly DrtModuleHash[] =>
  modules.map((m) => ({ path: m.path, tsirHash: m.tsirHash })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

const byKey = <T extends { readonly key: string }>(a: T, b: T): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

/** The report's statement of the paths this run says nothing about (H-18, T-P6-60; EL-COMP-009 §8.6, EL-COMP-013 §7). */
export const clockWarning = (key: string, excluded: number, cases: number): string =>
  `${key}: ${excluded} of ${cases} case(s) read the host clock (\`new Date()\` / \`Date.now()\`) and are excluded from the comparison: those paths are PROVEN-only (a theorem over every clock can cover them, differential testing does not)`

/** The report from its parts: totals, warnings and the verdict are derived,
 * never carried, so a merged report equals the single-process one. */
function finalizeReport(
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
    blindSpots: [...BLIND_SPOTS, ...(ranAsEs.length === 0 ? [] : [otherFormBlindSpot(ranAsEs)]), ...(mayHaveRunAsEs.length === 0 ? [] : [otherFormBlindSpot(mayHaveRunAsEs, true)])],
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

/* ---------------- the outside pin (T-P4-13) ---------------- */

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

/** The one-line label of a verdict (re-exported for the CLI table). */
export { verdictLabel }
