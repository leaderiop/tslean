import { spawn } from "node:child_process"
import type { OracleChild } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { pathToFileURL } from "node:url"
import * as fc from "fast-check"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl, TslValue, ValueCodec } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirProgram, fromJson, programTypeTable, toJson, valueCodec } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { holdsUnknown } from "../../front/src/unknown-holders.ts"
import { argumentDecoder, EFFECT_DATA_NO_CODEC, UNKNOWN_NO_CODEC } from "../src/oracle.ts"
import { translate } from "../src/translation.ts"
import { EFFECT_NO_CODEC } from "../src/types.ts"
import type { OracleEntry } from "../src/oracle.ts"
import { lean, leanBuild, moduleText } from "./support/lean-probe.ts"
import { arbitraryFor } from "../../drt/src/arbitrary.ts"
import { openTsRunner } from "../../drt/src/tsrunner.ts"
import type { TsOutcome } from "../../drt/src/tsrunner.ts"
import { DEFAULT_LEAN_ROOT, leanNames, moduleNamespace } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"

/* T-P4-02: the Lean DRT oracle.
 *
 * 1. Generation: the dispatch table covers every corpus function and
 *    constant, refusals carry a reason, output is order-independent.
 * 2. The corpus `tsl-oracle` executable answers hand-written requests, and a
 *    seeded differential run compares it with the REAL TypeScript (Node) on
 *    every exported corpus function: no disagreement, Lean model failures
 *    and returned `none` classified outside the model, never as values.
 * 3. A fixture compiled to a native oracle covers what the corpus lacks: a
 *    thrown record, a known-divergent `partial_fixpoint` (it times out), and
 *    the documented known disagreements (translator bugs with their tasks). */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env
const HASH = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
/** The differential run's seed (CONVENTIONS §2: fixed and logged). */
const SEED = 0x5eed4020
/** The first wait for an oracle answer, and the longer one a retry gets (T-TRK-03; same shape as packages/drt/test/run.test.ts). */
const FIRST_BUDGET_MS = 5000
const RETRY_BUDGET_MS = 20000
/** Per function: half from the T-P4-03 deriver, half from a literal-pool
 * generator that reaches the string-keyed branches (`tag === "compare"`). */
const CASES_PER_FUNCTION = 24

function corpusModules(): TsirModule[] {
  const dir = join(REPO, "fixtures/golden/tsir")
  return readdirSync(dir)
    .filter((f) => f.endsWith(".tsir.json"))
    .sort()
    .map((f) => decodeTsirProgram({
      schemaVersion: SCHEMA_VERSION,
      project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
      dependencies: {},
      modules: [JSON.parse(readFileSync(join(dir, f), "utf8"))],
      diagnostics: [],
      contentHash: HASH,
    }).modules[0]!)
    .filter((m) => m.path.startsWith("apps/"))
}

/** T-TRK-03: a request that outlived `FIRST_BUDGET_MS` where Node diverged too. The expected outcome is "no answer",
 * but the old fixed wait gave the oracle `RETRY_BUDGET_MS` to answer (a translation that bounds a loop by fuel answers
 * after seconds, not never), so its process is kept running, off to the side, until that deadline; a value answer
 * (`ok`/`throw`) on it is a disagreement, reported by `settleDivergent`. A `fail` answer is the model's own classified
 * failure (the `outside:fail:*` verdict, never a value), which a CPU-bound model run reaches after a time that depends
 * on the machine, not on correctness (T-TRK-36): it is accepted only when listed in `LATE_FAILS` with that reason. */
interface Watched {
  readonly child: OracleChild
  readonly request: string
  answer: string | null
  readonly deadline: Promise<void>
}
const watched: Watched[] = []

/** T-TRK-36: the Node-divergent requests whose model run terminates in a classified failure, and that failure's reason.
 * `sumUpTo(+Inf)`: JavaScript's `i++` stops changing at 2^53 (Node diverges), while the model stops with `unsafeNumber`
 * once the sum leaves the safe integers (about 1.34e8 iterations, about 16 s of CPU for the native probe). Whether that
 * answer lands before `RETRY_BUDGET_MS` depends on the machine's load, so both "no answer" and this answer pass. */
const LATE_FAILS: ReadonlyMap<string, string> = new Map([
  [JSON.stringify({ fn: "v:packages/translate/test/fixtures/oracle/input.ts#sumUpTo", args: ["+Inf"] }), "unsafeNumber"],
])

/** Wait out the deadlines of every watched process, kill them, and fail on a late answer that is not a listed
 * classified failure (T-TRK-36): a late `ok`/`throw`, an unlisted request's `fail`, or a listed one's other reason. */
async function settleDivergent(): Promise<void> {
  await Promise.all(watched.map((w) => w.deadline))
  const all = watched.splice(0)
  const late = all.filter((w) => w.answer !== null)
  const accepted = late.filter((w) => {
    const outcome = leanOutcome(w.answer)
    return outcome.k === "fail" && LATE_FAILS.get(w.request) === outcome.reason
  })
  if (accepted.length > 0) console.log(`T-TRK-36 late classified failures (accepted): ${accepted.map((w) => `${w.request} -> ${w.answer}`).join("; ")}`)
  const rejected = late.filter((w) => !accepted.includes(w))
  if (rejected.length > 0) {
    throw new Error(`the oracle answered a request that Node diverged on, after the first ${FIRST_BUDGET_MS} ms: ${rejected.map((w) => `${w.request} -> ${w.answer}`).join("; ")}`)
  }
}

/** A long-lived oracle process: one request line in, one outcome line out. */
class Oracle {
  private child!: OracleChild
  private lines: string[] = []
  private waiter: ((line: string) => void) | null = null
  exited = false

  private readonly command: string
  private readonly args: readonly string[]
  private readonly cwd: string

  constructor(command: string, args: readonly string[], cwd: string) {
    this.command = command
    this.args = args
    this.cwd = cwd
    this.start()
  }

  private start(): void {
    const child = spawn(this.command, this.args, { cwd: this.cwd, stdio: ["pipe", "pipe", "pipe"] })
    this.child = child
    this.lines = []
    this.waiter = null
    this.exited = false
    child.on("exit", () => {
      if (this.child === child) this.exited = true
    })
    child.stderr.resume()
    createInterface({ input: child.stdout }).on("line", (line: string) => {
      if (this.child !== child) {
        const w = watched.find((x) => x.child === child)
        if (w !== undefined && w.answer === null) w.answer = line
        return
      }
      if (this.waiter !== null) {
        const w = this.waiter
        this.waiter = null
        w(line)
      } else this.lines.push(line)
    })
  }

  /** Replace the process by a fresh one (a timed-out request leaves it busy, EL-COMP-009 §7). */
  restart(): void {
    this.close()
    this.start()
  }

  /** T-TRK-03: ask within `FIRST_BUDGET_MS`. A request that outlives it is a
   * divergence only when the caller already knows the TypeScript side diverges
   * (`expectTimeout`: the timeout is the expected outcome, no retry; the busy
   * process is kept watched until `RETRY_BUDGET_MS` after the request, see
   * `settleDivergent`, and this oracle continues on a fresh one). Otherwise
   * the first budget may be a loaded machine, not a divergence: the process is
   * restarted (it is still busy) and the request is asked ONCE more, with
   * `RETRY_BUDGET_MS`. A second timeout is returned as `null`, i.e. a timeout
   * verdict that the caller's assertions reject for a case Node answered. */
  async askBudgeted(request: unknown, expectTimeout: boolean): Promise<string | null> {
    const first = await this.ask(request, FIRST_BUDGET_MS)
    if (first !== null) return first
    if (expectTimeout) {
      const child = this.child
      const deadline = new Promise<void>((done) => {
        setTimeout(() => {
          child.kill("SIGKILL")
          done()
        }, RETRY_BUDGET_MS - FIRST_BUDGET_MS)
      })
      watched.push({ child, request: JSON.stringify(request), answer: null, deadline })
      this.start()
      return null
    }
    this.restart()
    return this.ask(request, RETRY_BUDGET_MS)
  }

  /** The answer line, or `null` when none arrives within `ms` (div?). */
  ask(request: unknown, ms: number): Promise<string | null> {
    this.child.stdin.write(`${JSON.stringify(request)}\n`)
    const queued = this.lines.shift()
    if (queued !== undefined) return Promise.resolve(queued)
    return new Promise((done) => {
      const timer = setTimeout(() => {
        this.waiter = null
        done(null)
      }, ms)
      this.waiter = (line) => {
        clearTimeout(timer)
        done(line)
      }
    })
  }

  close(): void {
    this.child.stdin.end()
    this.child.kill("SIGKILL")
  }
}

/* ---------------- Node side and comparison ---------------- */

type Outcome =
  | { readonly k: "ok"; readonly v: unknown }
  | { readonly k: "throw"; readonly v: unknown }
  | { readonly k: "fail"; readonly reason: string }
  | { readonly k: "none"; readonly reason: string }
  | { readonly k: "error"; readonly message: string }
  | { readonly k: "timeout" }
  | { readonly k: "nodeStack" }
  /** Node returned a value that is not of the declared result type: only an ASSUMED fact Node violated can do that (the
   * cast `JSON.parse(s) as T` of a text that is no `T`, T-P5-09), so it agrees with nothing but a model failure. */
  | { readonly k: "nodeIllTyped"; readonly reason: string }

function leanOutcome(line: string | null): Outcome {
  if (line === null) return { k: "timeout" }
  const j = JSON.parse(line) as Record<string, unknown>
  if ("ok" in j) return { k: "ok", v: j.ok }
  if ("throw" in j) return { k: "throw", v: j.throw }
  if ("fail" in j) return { k: "fail", reason: String(j.fail) }
  if ("none" in j) return { k: "none", reason: String(j.none) }
  return { k: "error", message: String(j.error) }
}

function contextOf(modules: readonly TsirModule[]): ValueCodec {
  return valueCodec(programTypeTable(modules))
}

/** Node's outcome. `awaited`: the function is `async` (its TSIR `effects.async`, T-P5-05): it rejects instead of
 * throwing, so its promise is awaited and the rejection is its throw (EL-COMP-011 §11). */
async function nodeOutcome(exports: Record<string, unknown>, entry: OracleEntry, args: readonly TslValue[], codec: ValueCodec, awaited = false): Promise<Outcome> {
  // A monomorphized instance runs through its generic's export (T-P4-17): the module exports no `f__<key>`.
  const target = exports[entry.exportName]
  let value: unknown
  try {
    const result = entry.kind === "constant"
      ? target
      : (target as (...xs: unknown[]) => unknown)(...args.map((a, i) => codec.decode(a, entry.params[i]!)))
    value = awaited ? await result : result
  } catch (error) {
    if (error instanceof RangeError && /call stack/.test(error.message)) return { k: "nodeStack" }
    const thrownType = entry.throws !== null && entry.throws !== "opaque" ? entry.throws : null
    return { k: "throw", v: toJson(thrownType === null ? codec.encodeUntyped(error) : codec.encode(error, thrownType)) }
  }
  const encoded = codec.encodeAt(value, entry.result)
  return encoded.ok ? { k: "ok", v: toJson(encoded.value) } : { k: "nodeIllTyped", reason: `${encoded.path}: ${encoded.reason}` }
}

/** The comparison's equivalences (EL-COMP-009 §2, §7.4): `-0` is `int 0` in
 * the model, a fraction carries no magnitude on the Lean side, and an
 * optional field that is absent equals one that is `undefined`. */
function norm(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(norm)
  if (v === null || typeof v !== "object") return v
  const o = v as Record<string, unknown>
  if ("negZero" in o) return { int: "0" }
  if ("frac" in o) return { frac: "" }
  if ("rec" in o) {
    return { rec: (o.rec as [string, unknown][]).filter(([, x]) => !(x !== null && typeof x === "object" && "undef" in (x as object))).map(([k, x]) => [k, norm(x)]) }
  }
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, norm(x)]))
}

type Verdict = "agree" | `outside:${string}` | "disagree"

function classify(node: Outcome, lean: Outcome): Verdict {
  if (lean.k === "fail") return `outside:fail:${lean.reason}`
  if (lean.k === "none") return `outside:none:${lean.reason}`
  if (lean.k === "timeout") return "outside:div?"
  if (node.k === "nodeStack") return "outside:node-stack"
  if (lean.k === "error") return "disagree"
  if ((node.k === "ok" && lean.k === "ok") || (node.k === "throw" && lean.k === "throw")) {
    return JSON.stringify(norm(node.v)) === JSON.stringify(norm(lean.v)) ? "agree" : "disagree"
  }
  return "disagree"
}

/* ---------------- seeded inputs from TSIR types ---------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NUMBERS = [0, -0, 1, -1, 2, 3, 5, 7, 42, -5, 9007199254740991, 9007199254740992, 0.5, -2.5, NaN, Infinity, -Infinity]
const STRINGS = ["", "a", "b", "x.y", "a.b.c", "a.*", "a.**", "é", "😀", "\uD800"]

function literalPools(mod: TsirModule): { readonly strings: readonly string[]; readonly numbers: readonly number[] } {
  const strings = new Set(STRINGS)
  const numbers = new Set(NUMBERS)
  JSON.stringify([mod.functions, mod.constants, mod.types], (_k, v: unknown) => {
    if (v !== null && typeof v === "object") {
      const o = v as { k?: unknown; value?: unknown; members?: unknown; tag?: unknown }
      if (o.k === "lit" && typeof o.value === "string") strings.add(o.value)
      if (o.k === "lit" && typeof o.value === "number") numbers.add(o.value)
      if (o.k === "enum" && Array.isArray(o.members)) for (const m of o.members) strings.add(String(m))
    }
    return v
  })
  return { strings: [...strings].sort(), numbers: [...numbers].sort((a, b) => (Object.is(a, b) ? 0 : String(a) < String(b) ? -1 : 1)) }
}

function generator(rand: () => number, decls: ReadonlyMap<string, TsirTypeDecl>, pools: ReturnType<typeof literalPools>) {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
  const leafy = (recordId: string): boolean => {
    const d = decls.get(recordId)
    return d?.k !== "record" || d.fields.every((f) => f.optional || f.type.k !== "ref" || decls.get(f.type.decl)?.k === "enum")
  }
  const gen = (type: TsirType, depth: number): unknown => {
    switch (type.k) {
      case "num": return pick(pools.numbers)
      case "str": return pick(pools.strings)
      case "bool": return rand() < 0.5
      case "undef": case "void": return undefined
      case "lit": return type.value
      case "array": return Array.from({ length: depth <= 0 ? 0 : Math.floor(rand() * 4) }, () => gen(type.elem, depth - 1))
      case "tuple": return type.elems.map((e) => gen(e, depth - 1))
      case "option": return depth <= 0 || rand() < 0.3 ? undefined : gen(type.some, depth - 1)
      case "set": return new Set(Array.from({ length: Math.floor(rand() * 3) }, () => gen(type.elem, depth - 1)))
      case "map": return new Map(Array.from({ length: Math.floor(rand() * 3) }, () => [gen(type.key, depth - 1), gen(type.value, depth - 1)]))
      case "ref": {
        const d = decls.get(type.decl)
        if (d === undefined) throw new Error(`no decl ${type.decl}`)
        switch (d.k) {
          case "enum": return pick(d.members)
          case "alias": return gen(d.target, depth)
          case "record": {
            const out: Record<string, unknown> = {}
            for (const f of d.fields) {
              if (f.optional) {
                const r = rand()
                if (r < 0.34) continue
                if (r < 0.5) {
                  out[f.name] = undefined
                  continue
                }
              }
              out[f.name] = gen(f.type, depth - 1)
            }
            return out
          }
          case "union": {
            const candidates = depth <= 0 ? d.variants.filter((v) => leafy(v.record)) : d.variants
            const v = pick(candidates.length > 0 ? candidates : d.variants)
            return { ...(gen({ k: "ref", decl: v.record } as TsirType, depth - 1) as object), [d.tagField]: v.tag }
          }
        }
      }
    }
    throw new Error(`no generator for ${type.k}`)
  }
  return gen
}

/* ---------------- 1. generation ---------------- */

describe("oracle generation (T-P4-02)", () => {
  const modules = corpusModules()

  it("dispatches every corpus function and constant, keyed by TSIR declaration id", () => {
    const table = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle
    const expected = modules.flatMap((m) => [...m.functions.map((f) => f.id as string), ...m.constants.map((c) => c.id as string)]).sort()
    expect(table.map((e) => e.key).sort()).toEqual(expected)
    // Apart from the two port-data-field entries below, the only corpus refusals are the positions that hold an `unknown` value (T-P0-45: no tsl-value/0 codec), itself or
    // in a record field (T-P0-46: the reason names the codec chain down to that field); each carries its reason. Every
    // Effect computation is answered (T-P5-14, EL-COMP-009 §7.6), the two whose success channel holds an Effect
    // `Option`/`Result` value too (T-P5-18: its tagged-record wire form): no entry is refused `EFFECT_NO_CODEC` or
    // `EFFECT_DATA_NO_CODEC`.
    // T-P6-72: `SignatureHistory.signaturesFor` and `signatureCount` extract (a port operation call under its Layer
    // binding's ASSUMED contract); their port record has the optional data field `name`, which no stub binds, so the
    // oracle refuses exactly these two by that reason (a DRT coverage gap, not a codec refusal).
    const portDataField = "the operation `qadi/SignatureHistory.name` is not a required function (EL-COMP-011 §5)"
    expect(table.filter((e) => e.refused === portDataField).map((e) => e.key).sort()).toEqual([
      "v:apps/signature-history.ts#SignatureHistory.signaturesFor",
      "v:apps/signature-history.ts#signatureCount",
    ])
    const refused = table.filter((e) => e.refused !== null && e.refused !== portDataField)
    const unknownField = /the field `[^`]+` holds a value typed `unknown`, which has no tsl-value\/0 codec \(T-P0-45\)$/
    expect(refused.filter((e) => e.refused !== UNKNOWN_NO_CODEC && !unknownField.test(e.refused ?? "")).map((e) => e.key)).toEqual([])
    const decls = new Map(modules.flatMap((m) => m.types).map((t) => [t.id as string, t]))
    expect(refused.every((e) => [...e.params, e.result].some((t) => holdsUnknown(t, decls)))).toBe(true)
    expect(refused.filter((e) => e.refused === EFFECT_NO_CODEC || (e.refused ?? "").includes(EFFECT_DATA_NO_CODEC))).toEqual([])
    expect(table.filter((e) => e.effect !== undefined && e.refused === null).map((e) => e.key).sort()).toEqual([
      "v:apps/authorization-service.ts#authorize",
      "v:apps/class-service-port.ts#Directory.findUser",
      "v:apps/class-service-port.ts#lookupName",
      "v:apps/decisions-fail-closed.ts#resolveAttribute",
      "v:apps/ledger-service.ts#transfer",
      "v:apps/payment-port.ts#checkout",
      "v:apps/payment-service.ts#processPayment",
      "v:apps/service-port.ts#activate",
      // T-BLT-22: the Effect rows of fixtures/apps/workflow-effect-rows.ts, each returning an Effect value.
      "v:apps/workflow-effect-rows.ts#allRow",
      "v:apps/workflow-effect-rows.ts#catchRow",
      "v:apps/workflow-effect-rows.ts#catchTagRow",
      "v:apps/workflow-effect-rows.ts#failRow",
      "v:apps/workflow-effect-rows.ts#flatMapRow",
      "v:apps/workflow-effect-rows.ts#genRow",
      "v:apps/workflow-effect-rows.ts#lookup",
      "v:apps/workflow-effect-rows.ts#mapRow",
      // T-P5-18: an Effect `Option`/`Result` on the success channel.
      "v:apps/workflow-effect-rows.ts#optionRow",
      "v:apps/workflow-effect-rows.ts#resultRow",
      "v:apps/workflow-effect-rows.ts#succeedRow",
      "v:apps/workflow-effect-rows.ts#syncRow",
    ])
    expect(refused.some((e) => e.refused === UNKNOWN_NO_CODEC) && refused.some((e) => unknownField.test(e.refused ?? ""))).toBe(true)
    const byKey = new Map(table.map((e) => [e.key, e]))
    // `Number.isNaN` is interpreted (T-P2-26): `clampDepth` reaches no external; the external witness is the native fixture's `safeOrZero`.
    expect(byKey.get("v:apps/number-guard-erasure.ts#clampDepth")).toMatchObject({ reachesExternal: false, throws: null })
    expect(byKey.get("v:apps/decision-fold.ts#evalNode")).toMatchObject({ reachesExternal: false, throws: null })
    // The `ε`-generic definitions run at `ε := Empty`: no thrown outcome can be fabricated.
    expect(translate(modules, { root: DEFAULT_LEAN_ROOT }).files[`${DEFAULT_LEAN_ROOT}/Apps/DecisionFold/Oracle.lean`]).toContain("evalNode (ε := Empty) x0 x1 x2 x3")
  })

  it("is byte-deterministic and independent of module order", () => {
    const a = translate(modules, { root: DEFAULT_LEAN_ROOT }).files
    const b = translate([...modules].reverse(), { root: DEFAULT_LEAN_ROOT }).files
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(Object.keys(a)).toContain(`${DEFAULT_LEAN_ROOT}/Oracle.lean`)
  })

  it("refuses, with a reason, what has no tsl-value/0 encoding (never a silent drop)", () => {
    const path = "apps/probe.ts"
    const f = (name: string, params: TsirType[], result: TsirType) => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: params.map((type, i) => ({ id: `l:p${i}`, name: `p${i}`, type })), result, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span: { file: path, start: 0, end: 0, line: 1, column: 1 }, specs: null,
    })
    const mod = {
      path, types: [], constants: [], externals: [], assumptions: [],
      functions: [
        f("takesNull", [{ k: "null" }], { k: "bool" }),
        f("takesBigint", [{ k: "bigint" }], { k: "bool" }),
        f("returnsFn", [], { k: "fn", params: [], result: { k: "num" }, throws: null }),
        f("nullable", [{ k: "option", some: { k: "num" }, none: "null" }], { k: "bool" }),
        f("fine", [{ k: "tuple", elems: [{ k: "num" }, { k: "str" }], readonly: true }], { k: "set", elem: { k: "str" } }),
      ],
    } as unknown as TsirModule
    const reasons = Object.fromEntries(translate([mod], { root: DEFAULT_LEAN_ROOT }).oracle.map((e) => [e.name, e.refused]))
    expect(reasons.takesNull).toMatch(/null/)
    expect(reasons.takesBigint).toMatch(/bigint/)
    expect(reasons.returnsFn).toMatch(/function value/)
    expect(reasons.nullable).toMatch(/none is null/)
    expect(reasons.fine).toBeNull()
    const text = translate([mod], { root: DEFAULT_LEAN_ROOT }).files[`${DEFAULT_LEAN_ROOT}/Apps/Probe/Oracle.lean`]!
    expect(text).toContain('.error "no oracle for v:apps/probe.ts#takesNull')
  })

  it("a monomorphized instance's entry names its generic's Node export (`instanceOf`, tsir/0.11, T-P4-17); a default-exported plain function `default` (`defaultExport`, tsir/0.12, T-P4-18); a plain function and a constant their own name", () => {
    const path = "apps/probe.ts"
    const span = { file: path, start: 0, end: 1, line: 1, column: 1 }
    const f = (name: string, extra: Record<string, unknown> = {}) => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: [{ id: "l:x", name: "x", type: { k: "num" } }], result: { k: "num" }, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null,
      body: [{ k: "return", value: { k: "var", ref: "l:x", type: { k: "num" }, span } }], span, specs: null, ...extra,
    })
    const mod = {
      path, types: [], externals: [], assumptions: [],
      constants: [{ id: `v:${path}#answer`, name: "answer", exported: true, type: { k: "num" }, value: { k: "lit", value: 42, type: { k: "num" }, span }, span }],
      functions: [f("idOf__num", { instanceOf: { name: "idOf" } }), f("pick__num", { instanceOf: { name: "pick", default: true } }), f("a__b"), f("quadruple", { defaultExport: true })],
    } as unknown as TsirModule
    const translation = translate([mod], { root: DEFAULT_LEAN_ROOT })
    const exportNames = Object.fromEntries(translation.oracle.map((e) => [e.name, e.exportName]))
    expect(exportNames).toEqual({ idOf__num: "idOf", pick__num: "default", a__b: "a__b", quadruple: "default", answer: "answer" })
    // The declaration outcome carries the generic's name for the source map (its span is the generic's node).
    const generic = (name: string) => translation.declarations.get(`v:${path}#${name}`)?.instanceOf
    expect([generic("idOf__num"), generic("pick__num"), generic("a__b"), generic("quadruple"), generic("answer")]).toEqual(["idOf", "pick", undefined, undefined, undefined])
  })
})

/* ---------------- 2. the corpus executable vs Node ---------------- */

describe("tsl-oracle: the corpus oracle executable (T-P4-02)", () => {
  const modules = corpusModules()
  let oracle: Oracle

  beforeAll(() => {
    const build = leanBuild(REPO, ["tsl-oracle"], 900000)
    expect(build.status, build.output).toBe(0)
    oracle = new Oracle(join(REPO, ".lake/build/bin/tsl-oracle"), [], REPO)
  }, 900000)
  afterAll(() => oracle?.close())

  it("answers hand-written requests (value, recursion, model failure, external, request errors)", async () => {
    const ask = async (fn: string, args: unknown[]) => oracle.askBudgeted({ fn, args }, false)
    // partial_fixpoint recursion over a tree runs natively.
    const node = (tag: string, op: string, bound: unknown, children: unknown[]) => ({ rec: [["tag", tag], ["op", op], ["bound", bound], ["children", { arr: children }]] })
    const gte3 = node("compare", "Gte", { int: "3" }, [])
    expect(await ask("v:apps/predicate-tree.ts#evalTree", [gte3, { int: "5" }])).toBe('{"ok":true}')
    expect(await ask("v:apps/predicate-tree.ts#evalTree", [gte3, { frac: "3.5" }])).toBe('{"fail":"nonIntegral"}')
    expect(await ask("v:apps/predicate-tree.ts#evalTree", [node("and", "", { int: "0" }, [gte3, node("compare", "Lt", { int: "9" }, [])]), { int: "5" }])).toBe('{"ok":true}')
    expect(await ask("v:apps/predicate-tree.ts#explainTree", [node("negate", "", "NaN", [gte3])])).toMatch(/^\{"ok":\{"arr":\[/)
    // `Number.isNaN` is the library predicate (T-P2-26): NaN is clamped to 0. (The external request is the native fixture's.)
    expect(await ask("v:apps/number-guard-erasure.ts#clampDepth", ["NaN"])).toBe('{"ok":{"int":"0"}}')
    expect(await ask("v:apps/evaluator-kernels.ts#ERROR_CODES", [])).toMatch(/^\{"ok":\{"arr":\[\{"rec":\[\["tag","AuthorizationDenied"\],\["code",\{"int":"1001"\}\]\]\}/)
    expect(await ask("v:apps/predicate-tree.ts#evalTree", [{ int: "1" }])).toBe('{"error":"arity: expected 2 argument(s), got 1"}')
    expect(await ask("v:apps/predicate-tree.ts#evalTree", [{ rec: [["tag", "true"]] }, { int: "1" }])).toBe('{"error":"malformed argument: missing required field op"}')
    expect(await ask("v:apps/nowhere.ts#f", [])).toBe('{"error":"unknown function v:apps/nowhere.ts#f"}')
  }, 60000)

  it(`agrees with Node on every exported corpus function (seed ${SEED}, ${CASES_PER_FUNCTION} cases each)`, async () => {
    console.log(`oracle DRT seed: ${SEED}`)
    const codec = contextOf(modules)
    const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
    const rand = mulberry32(SEED)
    // An Effect entry answers the run of its Effect under a services script (T-P5-14): packages/translate/test/effect-oracle.test.ts compares it with Node's runEffect.
    const table = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle.filter((e) => e.exported && e.refused === null && e.effect === undefined)
    const verdicts: { key: string; verdict: Verdict; args: unknown; node: Outcome; lean: Outcome }[] = []
    const illTyped: string[] = []
    // The async functions of the corpus (T-P5-05): Node awaits them.
    const asyncFunctions = new Set<string>(modules.flatMap((m) => m.functions.filter((f) => f.effects.async).map((f) => f.id as string)))
    for (const mod of modules) {
      const entries = table.filter((e) => e.module === mod.path)
      if (entries.length === 0) continue
      const exports = (await import(pathToFileURL(join(REPO, "fixtures", mod.path)).href)) as Record<string, unknown>
      const gen = generator(rand, decls, literalPools(mod))
      for (const entry of entries) {
        const cases = entry.kind === "constant" ? 1 : CASES_PER_FUNCTION
        const derived = entry.params.length === 0
          ? []
          : fc.sample(fc.tuple(...entry.params.map((p) => arbitraryFor(p, codec))), { seed: SEED, numRuns: cases / 2 })
        for (let c = 0; c < cases; c += 1) {
          const raw = c < derived.length ? derived[c]! : entry.params.map((p) => gen(p, 3))
          // T-P4-10: every generated sample inhabits its declared types (the
          // deriver yields a ref's smallest values at its depth bound). A
          // sample that did not would be a generator bug; it is recorded,
          // asserted empty below, and still compared, never skipped.
          const encoded = entry.params.map((p, i) => codec.encodeAt(raw[i], p))
          if (!encoded.every((e) => e.ok)) illTyped.push(`${entry.key} ${c < derived.length ? "derived" : "pool"} #${c}`)
          const values = encoded.map((e, i) => (e.ok ? e.value : codec.encodeUntyped(raw[i])))
          const args = values.map(toJson)
          // Node runs in-process here, so it never diverges: a timeout is retried once (askBudgeted), and a second one is a failure below.
          const line = await oracle.askBudgeted({ fn: entry.key, args }, false)
          // EL-COMP-009 §7: a timed-out request leaves the process busy and its late answer would pair with the next
          // request (answers carry no request id): askBudgeted restarts the process before its retry. Node answered
          // in-process, so a request that timed out twice (5 s, then 20 s) is not agreement: stop here, not 24 x 25 s later.
          if (line === null) throw new Error(`${entry.key} #${c}: the oracle gave no answer in ${FIRST_BUDGET_MS} ms nor in the retry's ${RETRY_BUDGET_MS} ms`)
          const lean = leanOutcome(line)
          const node = await nodeOutcome(exports, entry, values.map((v) => fromJson(toJson(v))), codec, asyncFunctions.has(entry.key))
          verdicts.push({ key: entry.key, verdict: classify(node, lean), args, node, lean })
        }
      }
    }
    const summary = new Map<string, Map<Verdict, number>>()
    for (const v of verdicts) {
      const row = summary.get(v.key) ?? new Map<Verdict, number>()
      row.set(v.verdict, (row.get(v.verdict) ?? 0) + 1)
      summary.set(v.key, row)
    }
    // `TSL_ORACLE_REPORT=<file>` writes the per-function verdict table and
    // every non-agreeing case (a local report; nothing tracked is written).
    const reportPath = ENV.TSL_ORACLE_REPORT
    if (reportPath !== undefined && reportPath !== "") {
      const rows = [...summary].sort().map(([key, row]) => `${key}\t${[...row].sort().map(([k, n]) => `${k}=${n}`).join(" ")}`)
      const odd = verdicts.filter((v) => v.verdict !== "agree").map((v) => JSON.stringify(v))
      writeFileSync(reportPath, `seed ${SEED}\ncases ${verdicts.length}, ill-typed samples: ${illTyped.length}\n${rows.join("\n")}\n\n${odd.join("\n")}\n`)
    }
    // Every generated case is well-typed and compared: none is skipped (T-P4-10).
    expect(illTyped).toEqual([])
    // The oracle never rejects a well-typed input, and never disagrees with Node.
    expect(verdicts.filter((v) => v.lean.k === "error")).toEqual([])
    expect(verdicts.filter((v) => v.verdict === "disagree")).toEqual([])
    // Coverage the run must reach: agreement on recursive partial_fixpoint
    // functions and model failures on fractional inputs. (Externals: the corpus has none since T-P2-26; the native
    // fixture's `safeOrZero` is the witness.)
    const count = (key: string, verdict: Verdict) => summary.get(key)?.get(verdict) ?? 0
    for (const key of ["v:apps/decision-fold.ts#evalNode", "v:apps/predicate-tree.ts#evalTree", "v:apps/simplify-policy.ts#simplify", "v:apps/role-permissions.ts#flattenPermissions", "v:apps/rule-policy-mutual.ts#ruleCount"]) {
      expect(count(key, "agree"), key).toBeGreaterThan(0)
    }
    expect(verdicts.filter((v) => v.verdict === "outside:fail:nonIntegral").length).toBeGreaterThan(0)
    // The async corpus module (T-P5-05): Node's awaited value, and its rejection as the throw, agree with Lean.
    expect(asyncFunctions.size).toBeGreaterThan(0)
    for (const key of asyncFunctions) expect(count(key, "agree"), key).toBeGreaterThan(0)
    expect(verdicts.some((v) => v.key === "v:apps/volume-quote.ts#basePrice" && v.verdict === "agree" && v.node.k === "throw")).toBe(true)
    expect(verdicts.filter((v) => v.verdict === "agree").length).toBeGreaterThan(verdicts.length / 2)
  }, 300000)
})

/* ---------------- 3. a native fixture oracle: throw, divergence, known bugs ---------------- */

const FIXTURE = "packages/translate/test/fixtures/oracle/input.ts"
const key = (name: string) => `v:${FIXTURE}#${name}`

describe("native fixture oracle: thrown values, divergence, known disagreements (T-P4-02)", () => {
  let dir: string
  let oracle: Oracle
  let exports: Record<string, unknown>
  let table: readonly OracleEntry[]
  let codec: ValueCodec

  beforeAll(async () => {
    const { program } = await extractTypeValid("packages/translate/test/fixtures/oracle/tsconfig.json", { repoRoot: REPO })
    const mod = program.modules.find((m) => m.path === FIXTURE)!
    const translation = translate([mod], { root: DEFAULT_LEAN_ROOT })
    table = translation.oracle
    codec = contextOf([mod])
    const file = (rel: string): string => translation.files[`${DEFAULT_LEAN_ROOT}/${rel}`]!
    const noImports = (t: string) => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    // A throwaway Lake package that requires this repository: the fixture
    // compiles to a NATIVE executable against the repository's own TsLean build.
    dir = mkdtempSync(join(tmpdir(), "tsl-oracle-probe-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean",
      noImports(file("Shapes.lean")), noImports(file("External.lean")), ...moduleText(mod), noImports(file(`${moduleNamespace(mod.path).split(".").join("/")}/Oracle.lean`)), noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = leanBuild(dir, ["probe"], 900000)
    expect(build.status, build.output).toBe(0)
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    exports = (await import(pathToFileURL(join(REPO, FIXTURE)).href)) as Record<string, unknown>
  }, 900000)
  afterAll(() => {
    for (const w of watched.splice(0)) w.child.kill("SIGKILL")
    oracle?.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  /** Lean's outcome: a fixed `ms` (a request known to diverge), or the budgeted ask (T-TRK-03):
   * `expectTimeout` when Node diverged too, so a timeout is the expected outcome and is not retried. */
  const run = async (name: string, args: readonly unknown[], how: number | { readonly expectTimeout: boolean } = { expectTimeout: false }) => {
    const entry = table.find((e) => e.key === key(name))!
    const request = { fn: entry.key, args }
    const lean = leanOutcome(typeof how === "number" ? await oracle.ask(request, how) : await oracle.askBudgeted(request, how.expectTimeout))
    const values = args.map((a) => fromJson(a))
    return { entry, lean, values }
  }
  /** Node through the T-P4-04 runner (worker isolation, per-call timeout):
   * the real TS module, a divergent call reports `timeout`. */
  const viaRunner = (outcome: TsOutcome, entry: OracleEntry): Outcome => {
    try {
      return mapRunner(outcome, entry)
    } catch (failure) {
      return { k: "error", message: `result outside the model: ${failure instanceof Error ? failure.message : String(failure)}` }
    }
  }
  const mapRunner = (outcome: TsOutcome, entry: OracleEntry): Outcome => {
    switch (outcome.k) {
      case "returned": return { k: "ok", v: toJson(codec.encode(outcome.value, entry.result)) }
      case "threw": {
        const thrownType = entry.throws === null || entry.throws === "opaque" ? null : entry.throws
        // An Error carries no model state: its message is the observable content (EL-COMP-009 §5).
        if (outcome.thrown.k === "error") return { k: "throw", v: toJson({ k: "str", value: outcome.thrown.error.message }) }
        return { k: "throw", v: toJson(thrownType === null ? codec.encodeUntyped(outcome.thrown.value) : codec.encode(outcome.thrown.value, thrownType)) }
      }
      case "stack": return { k: "nodeStack" }
      case "timeout": return { k: "timeout" }
      case "runner": return { k: "error", message: outcome.message }
    }
  }
  const compare = async (name: string, args: readonly unknown[]) => {
    const entry = table.find((e) => e.key === key(name))!
    const values = args.map((a) => fromJson(a))
    // Node first: when it diverges (the runner times out) the oracle's timeout is the expected outcome (no retry).
    const runner = openTsRunner(join(REPO, FIXTURE), { timeoutMs: 3000, isolation: "per-call" })
    let node: Outcome
    try {
      const [outcome] = await runner.run([{ exportName: entry.exportName, kind: "function", async: false, args: values.map((v, i) => codec.decode(v, entry.params[i]!)) }])
      node = viaRunner(outcome!, entry)
    } finally {
      runner.close()
    }
    const { lean } = await run(name, args, { expectTimeout: node.k === "timeout" })
    return { lean, node, verdict: classify(node, lean) }
  }
  /** Node in-process: an engine stack overflow is visible as a RangeError. */
  const compareInProcess = async (name: string, args: readonly unknown[]) => {
    const { entry, lean, values } = await run(name, args)
    const node = await nodeOutcome(exports, entry, values, codec)
    return { lean, node, verdict: classify(node, lean) }
  }

  it("encodes a thrown record faithfully and agrees with Node's thrown value", async () => {
    const denied = { rec: [["_tag", "Denied"], ["reason", "division by zero"]] }
    expect(await compare("checkedDiv", [{ int: "4" }, { int: "0" }])).toEqual({ lean: { k: "throw", v: denied }, node: { k: "throw", v: denied }, verdict: "agree" })
    // `-0 === 0` in JS; the model folds `-0` to `int 0`: both throw.
    expect((await compare("checkedDiv", [{ int: "4" }, { negZero: true }])).verdict).toBe("agree")
    // 3 / 2 = 1.5: a fraction on both sides (the Lean `frac` has no magnitude).
    expect(await compare("checkedDiv", [{ int: "3" }, { int: "2" }])).toMatchObject({ lean: { k: "ok", v: { frac: "" } }, node: { k: "ok", v: { frac: "1.5" } }, verdict: "agree" })
  }, 60000)

  it("an unmodelled external's compiled default is `none`: reported, never a value, outside the model (T-P2-26 moved it here)", async () => {
    expect(table.find((e) => e.key === key("safeOrZero"))).toMatchObject({ reachesExternal: true, refused: null })
    for (const arg of [{ int: "3" }, "NaN"]) {
      const { lean, node, verdict } = await compare("safeOrZero", [arg])
      expect(lean).toEqual({ k: "none", reason: "external" })
      expect(node.k).toBe("ok")
      expect(verdict).toBe("outside:none:external")
    }
  }, 60000)

  it("reports model failures and NaN paths as outcomes, never as values", async () => {
    expect(await compare("half", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" }, verdict: "outside:fail:nonIntegral" })
    expect(await compare("half", [{ int: "4" }])).toMatchObject({ lean: { k: "ok", v: { int: "2" } }, verdict: "agree" })
    expect(await compare("isNaNSelf", ["NaN"])).toMatchObject({ lean: { k: "ok", v: true }, verdict: "agree" })
    expect(await compare("isNaNSelf", ["+Inf"])).toMatchObject({ lean: { k: "ok", v: false }, verdict: "agree" })
    expect(await compare("sumTo", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" } })
  }, 60000)

  it("runs partial_fixpoint recursion natively; Node's stack limit is outside the model", async () => {
    expect(await compare("sumTo", [{ int: "100" }])).toMatchObject({ lean: { k: "ok", v: { int: "5050" } }, verdict: "agree" })
    // 10^5 frames: the native Lean oracle answers; Node exhausts its stack
    // (a RangeError is an engine limit, not ECMAScript semantics).
    const deep = await compareInProcess("sumTo", [{ int: "100000" }])
    expect(deep.lean).toEqual({ k: "ok", v: { int: "5000050000" } })
    expect(["agree", "outside:node-stack"]).toContain(deep.verdict)
  }, 60000)

  it("a known-divergent partial_fixpoint times out (div?); the process stays alive", async () => {
    const { lean } = await run("spin", [{ int: "1" }], 3000)
    expect(lean).toEqual({ k: "timeout" })
    expect(oracle.exited).toBe(false)
  }, 30000)

  it("loops agree with Node; a divergent loop is a timeout, never a value (T-P2-32)", async () => {
    // Before T-P2-32 the emitted Lean replaced the `while` with a comment:
    // `sumBelow(4)` answered 0 (TS: 6) and `forever(1)` answered 1 (TS
    // diverges). A FRESH process: the one above is still spinning.
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    for (const name of ["sumBelow", "forever", "breakContinue", "firstAbove"]) expect(table.find((e) => e.key === key(name))!.refused).toBeNull()
    expect(await compare("sumBelow", [{ int: "4" }])).toMatchObject({ lean: { k: "ok", v: { int: "6" } }, node: { k: "ok", v: { int: "6" } }, verdict: "agree" })
    // NaN never enters the loop: both return NaN.
    expect(await compare("forever", ["NaN"])).toMatchObject({ verdict: "agree" })
    // A fraction in the loop test: the model fails instead of guessing.
    expect(await compare("sumBelow", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" }, verdict: "outside:fail:nonIntegral" })
    // A seeded differential over the loop functions (seed logged): agreement,
    // or a timeout on BOTH sides for the inputs where the JS loop never ends.
    const rand = mulberry32(SEED)
    const ints = Array.from({ length: 12 }, () => Math.floor(rand() * 25) - 6)
    console.log(`loop oracle seed: ${SEED}, inputs ${JSON.stringify(ints)}`)
    for (const n of ints) {
      for (const [name, args] of [["sumBelow", [n]], ["breakContinue", [n]], ["firstAbove", [n, 20]]] as const) {
        const outcome = await compare(name, args.map((a) => ({ int: String(a) })))
        if (outcome.lean.k === "timeout") {
          // Restart: the timed-out request leaves the process spinning (EL-COMP-009 §7).
          oracle.close()
          oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
          expect(outcome.node, `${name}(${JSON.stringify(args)})`).toEqual({ k: "timeout" })
        } else if (outcome.lean.k === "fail") {
          // Doubling a negative number leaves the safe integers (JS reaches
          // -Infinity and then loops forever): the model stops there.
          expect([name, outcome.lean.reason, outcome.node.k], `${name}(${JSON.stringify(args)})`).toEqual(["firstAbove", "unsafeNumber", "timeout"])
        } else {
          expect(outcome.verdict, `${name}(${JSON.stringify(args)})`).toBe("agree")
        }
      }
    }
    // `forever(1)` diverges in TS (the runner times out) and in the model:
    // the oracle's request times out (div?), never answers a value.
    const div = await compare("forever", [{ int: "1" }])
    expect(div).toMatchObject({ lean: { k: "timeout" }, node: { k: "timeout" }, verdict: "outside:div?" })
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    // `firstAbove(0, 20)`: 0 * 2 = 0 forever.
    expect(await compare("firstAbove", [{ int: "0" }, { int: "20" }])).toMatchObject({ lean: { k: "timeout" }, node: { k: "timeout" } })
  }, 300000)

  it("`++`/`--`, compound assignment, `continue outer` and case jumps agree with Node (T-P0-52)", async () => {
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    const names = ["sumUpTo", "stepDown", "compound", "bump", "skipRows", "caseJumps"] as const
    for (const name of names) expect(table.find((e) => e.key === key(name))!.refused).toBeNull()
    // A seeded differential (seed logged): small integers, and the values
    // where `++`/`*=`/`%=` leave the integers (NaN, ±Infinity, a fraction).
    const rand = mulberry32(SEED ^ 0x52)
    const ints = Array.from({ length: 16 }, () => Math.floor(rand() * 21) - 5)
    console.log(`T-P0-52 oracle seed: ${SEED ^ 0x52}, inputs ${JSON.stringify(ints)}`)
    const specials: readonly unknown[] = ["NaN", "+Inf", "-Inf", { negZero: true }, { frac: "0.5" }, { frac: "-2.5" }]
    const verdicts = new Map<string, number>()
    for (const name of names) {
      for (const arg of [...ints.map((n) => ({ int: String(n) })), ...specials]) {
        const outcome = await compare(name, [arg])
        verdicts.set(outcome.verdict, (verdicts.get(outcome.verdict) ?? 0) + 1)
        if (outcome.lean.k === "timeout") {
          // `i < Infinity` never fails (JS: `i++` stops changing at 2^53):
          // both sides diverge. Restart (EL-COMP-009 §7).
          oracle.close()
          oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
          expect(outcome.node, `${name}(${JSON.stringify(arg)})`).toEqual({ k: "timeout" })
          continue
        }
        // Agreement, or a model failure where JavaScript computes with a
        // fraction (the model has no magnitude for it): never a wrong value.
        const ok = outcome.verdict === "agree" || outcome.verdict === "outside:fail:nonIntegral"
        expect(ok, `${name}(${JSON.stringify(arg)}): ${JSON.stringify(outcome)}`).toBe(true)
      }
    }
    console.log(`T-P0-52 oracle verdicts: ${JSON.stringify([...verdicts].sort())}`)
    expect(verdicts.get("agree")).toBeGreaterThan(100)
  }, 300000)

  it("a plain `export default function f` is called through `default` and agrees with the native oracle (tsir/0.12, T-P4-18)", async () => {
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    const entry = table.find((e) => e.key === key("quadruple"))!
    expect(entry).toMatchObject({ name: "quadruple", exportName: "default", kind: "function", exported: true, refused: null })
    expect(typeof exports["default"]).toBe("function")
    expect("quadruple" in exports).toBe(false)
    for (const arg of [{ int: "0" }, { int: "3" }, { int: "-7" }, { int: "1000000" }, { negZero: true }, "NaN", "+Inf"]) {
      const viaWorker = await compare("quadruple", [arg])
      expect(viaWorker.verdict, `quadruple(${JSON.stringify(arg)}): ${JSON.stringify(viaWorker)}`).toBe("agree")
      expect((await compareInProcess("quadruple", [arg])).verdict).toBe("agree")
    }
    expect(await compare("quadruple", [{ int: "3" }])).toMatchObject({ lean: { k: "ok", v: { int: "12" } }, node: { k: "ok", v: { int: "12" } } })
    // Called by its own name (what `exportName` was before T-P4-18), Node has no such export: a runner error, never a value.
    const runner = openTsRunner(join(REPO, FIXTURE), { timeoutMs: 3000, isolation: "per-call" })
    try {
      const [byName] = await runner.run([{ exportName: entry.name, kind: "function", async: false, args: [3] }])
      expect(byName).toMatchObject({ k: "runner", message: 'export "quadruple" is not a function' })
    } finally {
      runner.close()
    }
  }, 120000)

  // Last of the file, so the windows of the watched processes (a Node-divergent request that outlived the first
  // budget) have mostly elapsed while the tests above ran: the oracle answering one of them is a disagreement.
  it("no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", async () => {
    await settleDivergent()
  }, 60000)
})

/** A single-point mutation of a well-typed encoding: the candidates (drop a required field, add an undeclared one,
 * a wrong tag, a non-member enum string, a duplicate key, int <-> string) are listed over the whole value and one is
 * picked by the seeded `rand`. Whether the mutant still inhabits the type is the codec's answer, not assumed. */
function mutants(v: TslValue): TslValue[] {
  const out: TslValue[] = []
  switch (v.k) {
    case "rec":
      v.fields.forEach(([name, value], i) => {
        out.push({ k: "rec", fields: v.fields.filter((_, j) => j !== i) })
        for (const m of mutants(value)) out.push({ k: "rec", fields: v.fields.map((f, j) => (j === i ? [name, m] as const : f)) })
      })
      out.push({ k: "rec", fields: [...v.fields, ["zz_undeclared", { k: "int", digits: "1" }]] })
      break
    case "variant":
      out.push({ k: "variant", tag: "zz_tag", value: v.value })
      for (const m of mutants(v.value)) out.push({ k: "variant", tag: v.tag, value: m })
      break
    case "str":
      out.push({ k: "str", value: "zz~" }, { k: "int", digits: "1" })
      break
    case "int":
      out.push({ k: "str", value: v.digits })
      break
    case "arr":
      v.items.forEach((item, i) => { for (const m of mutants(item)) out.push({ k: "arr", items: v.items.map((x, j) => (j === i ? m : x)) }) })
      break
    case "set":
      if (v.values.length > 0) out.push({ k: "set", values: [...v.values, v.values[0]!] })
      v.values.forEach((item, i) => { for (const m of mutants(item)) out.push({ k: "set", values: v.values.map((x, j) => (j === i ? m : x)) }) })
      break
    case "map":
      if (v.entries.length > 0) out.push({ k: "map", entries: [...v.entries, [v.entries[0]![0], { k: "int", digits: "2" }] as const] })
      v.entries.forEach(([key, value], i) => { for (const m of mutants(value)) out.push({ k: "map", entries: v.entries.map((e, j) => (j === i ? [key, m] as const : e)) }) })
      break
    default:
      break
  }
  return out
}

describe("generated Lean decoders agree with ValueCodec.inhabits (T-P4-11, T-VAL-05)", () => {
  it("the key-form rows, 200 well-typed and 200 ill-typed encodings over the corpus declarations get the same verdict from both", async () => {
    const modules = corpusModules()
    const mod = modules.find((m) => m.types.some((d) => d.k === "enum" && d.members.length >= 2))!
    const en = mod.types.find((d) => d.k === "enum" && d.members.length >= 2) as Extract<TsirTypeDecl, { k: "enum" }>
    const [a, b] = en.members as readonly [string, string]
    const E: TsirType = { k: "ref", decl: en.id }
    const num: TsirType = { k: "num" }
    const setE: TsirType = { k: "set", elem: E }
    const mapE: TsirType = { k: "map", key: E, value: num }
    const setX: TsirType = { k: "set", elem: { k: "lit", value: "x" } }
    const set3: TsirType = { k: "set", elem: { k: "lit", value: 3 } }
    const setT: TsirType = { k: "set", elem: { k: "lit", value: true } }
    const map3: TsirType = { k: "map", key: { k: "lit", value: 3 }, value: { k: "str" } }
    const str = (value: string): TslValue => ({ k: "str", value })
    const int = (n: number): TslValue => ({ k: "int", digits: String(n) })
    const units = (value: string): TslValue => ({ k: "str", value })
    const tup = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
    const bool = (value: boolean): TslValue => ({ k: "bool", value })
    const pair = tup(num, { k: "str" })
    const nested = tup({ k: "bool" }, num, tup({ k: "str" }, { k: "bool" }))
    const tupleRows: readonly (readonly [TsirType, TslValue])[] = [
      // Well-typed.
      [pair, { k: "arr", items: [int(3), str("x")] }], [nested, { k: "arr", items: [bool(true), int(1), { k: "arr", items: [str("y"), bool(false)] }] }],
      [tup(num), { k: "arr", items: [int(2)] }], [tup(), { k: "arr", items: [] }], [{ k: "array", elem: pair, readonly: false }, { k: "arr", items: [{ k: "arr", items: [{ k: "nan" }, str("")] }] }],
      [{ k: "option", some: pair, none: "undef" }, { k: "undef" }],
      // Ill-typed: a short or long array, the elements in the wrong order, a non-array, a bad nested element.
      [pair, { k: "arr", items: [int(3)] }], [pair, { k: "arr", items: [int(3), str("x"), int(1)] }], [pair, { k: "arr", items: [str("x"), int(3)] }],
      [pair, { k: "rec", fields: [] }], [nested, { k: "arr", items: [bool(true), int(1), { k: "arr", items: [str("y"), int(0)] }] }],
      [nested, { k: "arr", items: [bool(true), int(1), str("y")] }], [tup(num), int(2)], [tup(num), { k: "arr", items: [] }], [tup(), { k: "arr", items: [int(0)] }],
      [{ k: "array", elem: pair, readonly: false }, { k: "arr", items: [{ k: "arr", items: [str("a"), str("b")] }] }],
    ]
    const cases: readonly (readonly [TsirType, TslValue])[] = [
      // Well-typed.
      [setE, { k: "set", values: [] }], [setE, { k: "set", values: [str(a)] }], [setE, { k: "set", values: [str(a), str(b)] }],
      [setE, { k: "set", values: [units(b)] }], [setE, { k: "set", values: [str(b), units(a)] }],
      [mapE, { k: "map", entries: [] }], [mapE, { k: "map", entries: [[str(a), int(1)]] }], [mapE, { k: "map", entries: [[str(a), int(1)], [str(b), { k: "nan" }]] }],
      [mapE, { k: "map", entries: [[units(b), int(-4)]] }], [setX, { k: "set", values: [str("x")] }], [setX, { k: "set", values: [] }],
      [setX, { k: "set", values: [units("x")] }], [set3, { k: "set", values: [int(3)] }], [set3, { k: "set", values: [] }],
      [setT, { k: "set", values: [{ k: "bool", value: true }] }], [setT, { k: "set", values: [] }],
      [map3, { k: "map", entries: [[int(3), str("v")]] }], [map3, { k: "map", entries: [] }],
      [{ k: "set", elem: { k: "str" } }, { k: "set", values: [str("zz"), str(a)] }], [{ k: "set", elem: num }, { k: "set", values: [int(9), { k: "negZero" }] }],
      // Ill-typed.
      [setE, { k: "set", values: [str("zz")] }], [setE, { k: "set", values: [str(a), str("zz")] }], [setE, { k: "set", values: [str(`${a}!`)] }],
      [setE, { k: "set", values: [int(1)] }], [setE, { k: "set", values: [str(a), str(a)] }], [setE, { k: "set", values: [units("zz")] }],
      [mapE, { k: "map", entries: [[str("zz"), int(1)]] }], [mapE, { k: "map", entries: [[str(a), int(1)], [str("zz"), int(2)]] }],
      [mapE, { k: "map", entries: [[int(0), int(1)]] }], [mapE, { k: "map", entries: [[str(a), str("not a number")]] }],
      [setX, { k: "set", values: [str("y")] }], [setX, { k: "set", values: [str("X")] }], [set3, { k: "set", values: [int(4)] }],
      [set3, { k: "set", values: [str("3")] }], [set3, { k: "set", values: [{ k: "nan" }] }], [setT, { k: "set", values: [{ k: "bool", value: false }] }],
      [map3, { k: "map", entries: [[int(2), str("v")]] }], [map3, { k: "map", entries: [[int(3), str("v")], [{ k: "negZero" }, str("w")]] }],
      [setE, { k: "arr", items: [str(a)] }], [{ k: "set", elem: num }, { k: "set", values: [int(0), { k: "negZero" }] }],
      // Tuples (right-nested products in Lean): the arity, the order of the elements, and a nested tuple.
      ...tupleRows,
      // Outside the model: two fractional keys cannot be told apart (EL-COMP-009 §7), well-typed all the same.
      [{ k: "set", elem: num }, { k: "set", values: [{ k: "frac", decimal: "0.5" }, { k: "frac", decimal: "1.5" }] }],
      [{ k: "map", key: num, value: num }, { k: "map", entries: [[{ k: "frac", decimal: "0.5" }, int(1)], [{ k: "frac", decimal: "1.5" }, int(2)]] }],
    ]
    const codec = contextOf(modules)
    // The declarations of the corpus with a form, as types, and the samples drawn from them.
    const declTypes: TsirType[] = modules.flatMap((m) => m.types.flatMap((d): TsirType[] => {
      if (d.k !== "record" && d.k !== "union") return []
      const ref: TsirType = { k: "ref", decl: d.id }
      if (!("form" in codec.form(ref))) return []
      try {
        arbitraryFor(ref, codec)
      } catch {
        return []
      }
      return [ref]
    }))
    expect(declTypes.length).toBeGreaterThan(20)
    const rand = mulberry32(SEED ^ 0x4005)
    const wellTyped: (readonly [TsirType, TslValue])[] = []
    declTypes.forEach((ty, k) => {
      const share = Math.ceil(200 / declTypes.length)
      for (const x of fc.sample(arbitraryFor(ty, codec), { seed: SEED + k, numRuns: share })) wellTyped.push([ty, codec.encode(x, ty)])
    })
    wellTyped.length = 200
    const illTyped: (readonly [TsirType, TslValue])[] = []
    for (let i = 0; illTyped.length < 200; i += 1) {
      const [ty, v] = wellTyped[(i * 7) % wellTyped.length]!
      const candidates = mutants(v)
      if (candidates.length === 0) continue
      illTyped.push([ty, candidates[Math.floor(rand() * candidates.length)]!])
    }
    const all = [...cases, ...wellTyped, ...illTyped]
    // Only the key rows' inhabitation was fixed above; the sampled ones are decided by the codec alone.
    const verdictOf = (t: TsirType, v: TslValue): string => (codec.outside(v, t) !== null ? "outside" : codec.inhabits(v, t) === null ? "ok" : "malformed")
    const expected = all.map(([t, v]) => verdictOf(t, v))
    expect(cases.map(([t, v]) => codec.inhabits(v, t) === null).filter((x) => x).length).toBe(28)
    expect(expected.slice(0, cases.length).filter((x) => x === "outside").length).toBe(2)
    // The sampled well-typed values inhabit by construction; the mutants must exercise rejection in earnest.
    expect(expected.slice(cases.length, cases.length + 200).every((x) => x === "ok")).toBe(true)
    expect(expected.slice(cases.length + 200).filter((x) => x === "malformed").length).toBeGreaterThan(120)
    // Every declaration owner's module is imported: the decoders name `<Module>.Codec.dec_<decl>`.
    const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
    const owners = modules.filter((m) => m.types.some((d) => d.k === "record" || d.k === "union")).map((m) => names.module(m.path).lean)
    const built = leanBuild(REPO, owners, 540000)
    expect(built.status, built.output).toBe(0)
    const program = ["import TsLean.Oracle", ...owners.map((o) => `import ${o}`), "open TsLean", ""]
    all.forEach(([t, v], k) => {
      program.push(`#eval IO.println s!"KEYCASE ${k} {match TslValue.fromJsonString ${JSON.stringify(JSON.stringify(toJson(v)))} with | none => "noparse" | some v => match ${argumentDecoder(t, modules[0]!, modules, DEFAULT_LEAN_ROOT)} v with | .ok _ => "ok" | .error (.malformed _) => "malformed" | .error (.outside _) => "outside"}"`)
    })
    const r = await lean(`${program.join("\n")}\n`)
    expect(r.status, r.output.slice(0, 4000)).toBe(0)
    const verdicts = new Map([...r.output.matchAll(/KEYCASE (\d+) (\w+)/g)].map((m) => [Number(m[1]), m[2]!]))
    const disagreements = all.flatMap(([t, v], k) => (verdicts.get(k) === expected[k] ? [] : [`${k}: ${JSON.stringify(t)} ${JSON.stringify(toJson(v))} oracle=${verdicts.get(k)} codec=${expected[k]}`]))
    expect(verdicts.size).toBe(all.length)
    expect(disagreements).toEqual([])
    expect(all.length).toBeGreaterThanOrEqual(400)
  }, 900000)
})
