import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { clockReaders } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { EFFECT_CLOCK } from "../src/oracle.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { C, COUNTER, NUM, REL as BACKWARD_REL, TYPES, assign, at, call, cn, counterOf, e, fn, let_, lit, local, num as numOp, ret, sub } from "./support/backward-module.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-60 (D-17, H-18 option (a); `lean/TsLean/Lib/Clock.lean`, EL-COMP-007 §10): a function that reads the host clock
 * takes the reads of its run as a `TsLean.JsDate.Clock`, one value per position, and no theorem can relate two reads.
 *  - Node runs the fixture with a `Date` whose clock gives a list of values, one per read; Lean runs the emitted module
 *    with the clock that gives the same values at the positions of the reads, in evaluation order. The answers agree.
 *  - The statements a shared `now` or an ordered clock would prove (`Date.now() - Date.now()` is 0, or is not positive;
 *    `sameDay(null, null)` is true) are REFUTED for the emitted functions, and a direct proof of them does not compile. */

const DIR = "packages/translate/test/fixtures/clock-reads"
const REL = `${DIR}/input.ts`
const UTC = "@[instance_reducible] def utc : TsLean.JsDate.Zone := TsLean.JsDate.Zone.ofTable 0 []\nattribute [local instance] utc"

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const ns = `${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`

type Arg = number | boolean | null | undefined
interface Row {
  readonly fn: string
  /** The arguments, with the Lean type each is passed at. */
  readonly args: readonly (readonly [Arg, "num" | "bool" | "opt"])[]
  /** The clock's values in the order JavaScript reads them, each with the position the emitted Lean reads it at. */
  readonly reads: readonly (readonly [readonly number[], number])[]
}
const DAY = 86400000
const ROWS: readonly Row[] = [
  { fn: "now", args: [], reads: [[[0], 7]] },
  { fn: "now", args: [], reads: [[[0], -8640000000000000]] },
  { fn: "today", args: [], reads: [[[0], 8640000000000000]] },
  { fn: "elapsed", args: [], reads: [[[0], 9], [[1], 4]] },
  { fn: "elapsed", args: [], reads: [[[0], 4], [[1], 9]] },
  { fn: "order", args: [], reads: [[[0, 0], 1], [[1], 2], [[2, 0], 3]] },
  { fn: "branch", args: [[undefined, "opt"]], reads: [[[0], 6]] },
  { fn: "branch", args: [[5, "opt"]], reads: [] },
  { fn: "branch", args: [[-5, "opt"]], reads: [[[1, 0], 6], [[2, 0], 8]] },
  { fn: "short", args: [[false, "bool"]], reads: [] },
  { fn: "short", args: [[true, "bool"]], reads: [[[0], 6]] },
  { fn: "recursive", args: [[2, "num"]], reads: [[[1], 3], [[2, 1], 4], [[2, 2, 0], 5]] },
  { fn: "stamped", args: [[0, "num"]], reads: [[[0], 3], [[1, 0], 4]] },
  { fn: "stamped", args: [[1, "num"]], reads: [[[0], 3], [[2], 4]] },
  { fn: "shifted", args: [], reads: [[[0], 5 * DAY + 7200123]] },
  { fn: "sameDayNow", args: [], reads: [[[0, 0, 0], DAY - 1], [[0, 1, 0], DAY]] },
  { fn: "sameDayNow", args: [], reads: [[[0, 0, 0], DAY], [[0, 1, 0], DAY + 1]] },
]

/** The fixture's answers in Node, whose clock gives each row's reads in order; `extra` counts reads past the list. */
function nodeAnswers(): { readonly value: number | boolean; readonly used: number }[] {
  const script = `
    const Host = Date
    let queue = [], used = 0
    const next = () => { used += 1; return queue.length === 0 ? NaN : queue.shift() }
    globalThis.Date = class extends Host { constructor(...a) { a.length === 0 ? super(next()) : super(...a) } static now() { return next() } }
    const m = await import(${JSON.stringify(join(REPO, REL))})
    const rows = JSON.parse(process.argv[1])
    process.stdout.write(JSON.stringify(rows.map((r) => { queue = r.reads.map((x) => x[1]); used = 0; const value = m[r.fn](...r.args.map(([v]) => v ?? undefined)); return { value, used } })))`
  return JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script, JSON.stringify(ROWS)], { env: { ...process.env, TZ: "UTC" }, encoding: "utf8" })) as { value: number | boolean; used: number }[]
}

const int = (n: number): string => (n < 0 ? `(${BigInt(n)})` : `${BigInt(n)}`)
const num = (n: number): string => `(TsLean.JsNum.int ${int(n)})`
const term = ([v, at]: Row["args"][number]): string => (at === "bool" ? String(v) : at === "num" ? num(v as number) : v === undefined ? "none" : `(some ${num(v as number)})`)
const clock = (row: Row): string => `(TsLean.JsDate.Clock.ofReads [${row.reads.map(([p, v]) => `([${p.join(", ")}], ${int(v)})`).join(", ")}])`
const guard = (row: Row, value: number | boolean): string =>
  `#guard (match (${ns}.${row.fn} ${clock(row)}${row.args.map((a) => ` ${term(a)}`).join("")} : TsLean.JsResult TsLean.TslValue _).run with | some (.ok v) => v == ${typeof value === "boolean" ? value : num(value)} | _ => false)`

describe("clock reads in the real Lean compiler (T-P6-60)", () => {
  it("a function that reads the clock takes it first, each read and call has its own site, and no other function changes", async () => {
    const mod = await fixture()
    const emitted = moduleText(mod).join("\n")
    const def = (name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=^def |^end )`, "m").exec(emitted)![0]
    expect(def("elapsed")).toMatch(/^def elapsed \{ε : Type\} \((clock_\d+) : TsLean\.JsDate\.Clock\) : /)
    for (const name of ["now", "today", "elapsed", "order", "branch", "recursive", "stamped", "date", "sameDay", "sameDayNow"]) {
      const text = def(name)
      expect(text, name).toContain(" : TsLean.JsDate.Clock)")
      const sites = [...text.matchAll(/TsLean\.JsDate\.Clock\.(?:now|date|sub) \w+ (\d+)/g)].map((m) => Number(m[1]))
      expect(sites.length, name).toBeGreaterThan(0)
      expect(new Set(sites).size, `${name}: a site used twice`).toBe(sites.length)
    }
    for (const name of ["weigh", "pure'"]) expect(def(name), name).not.toContain("JsDate.Clock")
    // the translator's readers are the front end's (`clockReaders`), whose misuse refusals it repeats
    expect([...indexProgram([mod]).clockReaders].sort()).toEqual([...clockReaders([mod])].sort())
    const oracle = translate([mod]).oracle
    const reading = oracle.filter((e) => e.readsClock === true).map((e) => e.name).sort()
    expect(reading).toEqual(["branch", "date", "elapsed", "now", "order", "plusNow", "recursive", "sameDay", "sameDayNow", "shifted", "short", "stamped", "today"])
  })

  it("every row agrees with Node under the same reads in the same order; a wrong value is caught", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const answers = nodeAnswers()
    expect(answers.map((a) => a.used)).toEqual(ROWS.map((r) => r.reads.length))
    const module = moduleText(mod).join("\n")
    const guards = ROWS.map((row, i) => guard(row, answers[i]!.value))
    const good = await lean([HEADER([mod]), module, UTC, ...guards].join("\n"), { runTimeoutMs: 600000 })
    expect(good.output).not.toContain("error")
    expect(good.status).toBe(0)
    // the two orders of the same two values give different answers, so the positions are the evaluation order
    const elapsed = ROWS.filter((r) => r.fn === "elapsed")
    const bad = await lean([HEADER([mod]), module, UTC, guard(elapsed[0]!, -5)].join("\n"), { runTimeoutMs: 600000 })
    expectRejected(bad, FALSE_GUARD)
    expect(bad.output).toContain("did not evaluate to `true`")
  })

  it("two reads are independent: what a shared `now` or an ordered clock proves is refuted, and its proof does not compile", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const module = moduleText(mod).join("\n")
    const ok = (call: string): string => `(match (${call} : TsLean.JsResult Empty _).run with | some (.ok v) => some v | _ => none)`
    const refuted = [
      // Date.now() - Date.now() is not 0
      `theorem not_shared : ¬ ∀ c, ${ok(`${ns}.elapsed c`)} = some (TsLean.JsNum.int 0) := fun h =>`,
      "  absurd (h (TsLean.JsDate.Clock.ofReads [([0], 1), ([1], 0)])) (by decide)",
      // nor is a later read at least the earlier one
      `theorem not_ordered : ¬ ∀ c n, ${ok(`${ns}.elapsed c`)} = some (TsLean.JsNum.int n) → n ≤ 0 := fun h =>`,
      "  absurd (h (TsLean.JsDate.Clock.ofReads [([0], 1), ([1], 0)]) 1 (by decide)) (by decide)",
      // sameDay(null, null) is false when midnight falls between the reads
      `theorem midnight : ¬ ∀ c, ${ok(`${ns}.sameDayNow c`)} = some true := fun h =>`,
      `  absurd (h (TsLean.JsDate.Clock.ofReads [([0, 0, 0], ${DAY - 1}), ([0, 1, 0], ${DAY})])) (by decide)`,
      // what does hold holds over every clock: a read is a time value, and explicit inputs read none
      `theorem now_value (c : TsLean.JsDate.Clock) : ${ok(`${ns}.now c`)} = some (c.now 0) := rfl`,
      `theorem no_read (c d : TsLean.JsDate.Clock) (x : TsLean.JsDate.Cell) : (${ns}.date c (.val x) : TsLean.JsResult Empty _) = ${ns}.date d (.val x) := rfl`,
    ]
    const proofs = await lean([HEADER([mod]), module, UTC, ...refuted].join("\n"), { runTimeoutMs: 600000 })
    expect(proofs.output).not.toMatch(/error|sorry/)
    expect(proofs.status).toBe(0)
    for (const claim of [
      `theorem shared (c : TsLean.JsDate.Clock) : ${ok(`${ns}.elapsed c`)} = some (TsLean.JsNum.int 0) := by simp [${ns}.elapsed, TsLean.JsNum.sub, TsLean.JsDate.Clock.now]`,
      `theorem always (c : TsLean.JsDate.Clock) : ${ok(`${ns}.sameDayNow c`)} = some true := rfl`,
    ]) {
      const failed = await lean([HEADER([mod]), module, UTC, claim].join("\n"), { runTimeoutMs: 600000 })
      expectRejected(failed, claim.startsWith("theorem shared") ? "unsolved goals" : ["Not a definitional equality", "Type mismatch"], { about: claim })
    }
  })

  it("a backward function takes the clock before its parameters; one node held at two places is two reads", { timeout: 900000 }, async () => {
    // The front end admits no function that writes its parameter yet (`backward-mode.test.ts`), so the TSIR is built here.
    // `stamp(c) { c.n = Date.now(); return Date.now() }`, both reads the SAME node object.
    const read = e("libCall", NUM, { model: "lib:es/DateConstructor#now", form: "Date.now", receiver: null, args: [] })
    const mod = moduleOf(BACKWARD_REL, { types: TYPES, functions: [
      fn("stamp", C, NUM, [assign(sub(at("c"), "n"), read), ret(read)], { mutates: ["c"] }),
      fn("useStamp", [], NUM, [let_("c", COUNTER, counterOf(0)), let_("r", NUM, call("stamp", [local("c", COUNTER)], NUM)), ret(numOp("add", numOp("mul", cn("c"), lit(100)), local("r", NUM)))]),
    ] })
    const text = moduleText(mod).join("\n")
    expect(text).toMatch(/def stamp \{ε : Type\} \(clock_\d+ : TsLean\.JsDate\.Clock\) \(c : /)
    const probe = `#guard (match (${namespacePrefix(BACKWARD_REL, DEFAULT_LEAN_ROOT)}.useStamp (TsLean.JsDate.Clock.ofReads [([0, 0], 1), ([0, 1], 2)]) : TsLean.JsResult Empty _).run with | some (.ok v) => v == TsLean.JsNum.int 102 | _ => false)`
    const out = await lean([HEADER([mod]), text, probe].join("\n"), { runTimeoutMs: 600000 })
    expect(out.output).not.toContain("error")
    expect(out.status).toBe(0)
  })

  it("an Effect function that reads the clock has no oracle entry; the same function without the read has one", async () => {
    // `f() { Date.now(); return Effect.succeed(1) }`
    const mod = await fixture()
    const now = mod.functions.find((f) => f.name === "now")!
    const read = (now.body[0] as { readonly value: TsirExpr }).value
    const never = { k: "lib", model: NEVER_MODEL, args: [] }
    const effect = { k: "lib", model: EFFECT_MODEL, args: [{ k: "num" }, never, never] } as unknown as TsirFunction["result"]
    const succeed = { k: "libCall", model: "pkg:effect/Effect#succeed", form: null, receiver: null, args: [{ k: "lit", value: 1, type: { k: "lit", value: 1 }, span: read.span }], type: effect, span: read.span } as unknown as TsirExpr
    const entry = (...before: TsirFunction["body"]) => {
      const fn = { ...now, result: effect, body: [...before, { k: "return", value: succeed } as TsirFunction["body"][number]] }
      return translate([{ ...mod, functions: [fn] }]).oracle.find((e) => e.name === "now")!
    }
    expect(entry({ k: "expr", expr: read } as TsirFunction["body"][number])).toMatchObject({ readsClock: true, refused: EFFECT_CLOCK })
    expect(entry().refused).toBeNull()
  })

  it("a TSIR that reads the clock in a loop, a lambda, a function value or a constant is refused by the translator too", async () => {
    const mod = await fixture()
    const now = mod.functions.find((f) => f.name === "now")!
    const read = (now.body[0] as { readonly value: TsirExpr }).value
    const num = { k: "num" } as const
    const fnType = { k: "fn", params: [], result: num, throws: null, async: false } as unknown as TsirExpr["type"]
    const span = read.span
    const probe = (body: TsirFunction["body"]): readonly [string, string] => {
      const fn = { ...now, id: `v:${REL}#probe` as TsirFunction["id"], name: "probe", body }
      const d = translate([{ ...mod, functions: [...mod.functions, fn] }]).declarations.get(fn.id)!
      return d.status === "refused" ? [d.code, d.detail] : ["", "emitted"]
    }
    const ret = { k: "return", value: read, span } as TsirFunction["body"][number]
    expect(probe([ret])).toEqual(["", "emitted"])
    const loop = { k: "loop", kind: "while", init: [], cond: { k: "lit", value: true, type: { k: "bool" }, span }, update: [], body: [ret], label: null, span } as TsirFunction["body"][number]
    expect(probe([loop])).toEqual(["TSL-E500", expect.stringContaining("reads the host clock in a loop")])
    // every use is judged, not the first alone: a read evaluated once, then the loop
    expect(probe([{ k: "expr", expr: read, span } as TsirFunction["body"][number], loop])).toEqual(["TSL-E500", expect.stringContaining("reads the host clock in a loop")])
    const lambda = { k: "lambda", params: [], body: read, captures: [], type: fnType, span } as TsirExpr
    expect(probe([{ k: "expr", expr: lambda, span } as TsirFunction["body"][number], ret])).toEqual(["TSL-E500", expect.stringContaining("in a function value")])
    const value = { k: "var", ref: now.id, type: fnType, span } as TsirExpr
    expect(probe([{ k: "expr", expr: value, span } as TsirFunction["body"][number], ret])).toEqual(["TSL-E500", expect.stringContaining("is used as a function value")])
    // a constant, directly and through a call; the pure control is emitted
    const constant = (init: TsirExpr): readonly [string, string] => {
      const id = `v:${REL}#LOADED`
      const d = translate([{ ...mod, constants: [{ id, name: "LOADED", exported: true, type: num, value: init, span: { ...span, start: 1000000, end: 1000001 } } as unknown as TsirModule["constants"][number]] }]).declarations.get(id)!
      return d.status === "refused" ? [d.code, d.detail] : ["", "emitted"]
    }
    expect(constant(read)).toEqual(["TSL-E502", expect.stringContaining("in the initialiser of a module constant")])
    expect(constant({ k: "call", callee: now.id, args: [], type: num, span })).toEqual(["TSL-E502", expect.stringContaining("`now`, which reads the host clock, is called in the initialiser")])
    expect(constant({ k: "lit", value: 1, type: num, span })).toEqual(["", "emitted"])
  })
})
