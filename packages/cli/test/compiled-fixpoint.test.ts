import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { DrtReport, OracleCommand } from "@ts-lean/drt"
import { fromJson, toJson } from "@ts-lean/tsir"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "@ts-lean/translate"
import { OracleProcess } from "../../drt/src/run.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { auditLibrary } from "../src/lean/judge.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { REPO, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

const recorded = recordings(import.meta.url)

/* T-P6-315, T-P6-354: Lean issue 16887 on our toolchain. The compiler takes a `partial_fixpoint` for a function that always
 * ends: it infers that `spin` below always gives `some (ok _)`, drops the other branches at each call, and then the call,
 * when its value is not used and its arguments are constants. The compiled code would answer where the definition is
 * `none`. So each recursive function starts with `TsLean.mayNotEnd`, of which the compiler cannot tell the outcome.
 *
 * - The first block pins that no emitted form answers (EL-COMP-009 §7.2, *A compiled answer and the model*), and how
 *   deep a recursion runs with the statement in it.
 * - The second block holds the DRT to what it may conclude.
 * - The third and fourth show that no verdict rests on compiled code: `ts-lean verify` refuses the false theorem that
 *   `native_decide` proves of a recursion without the statement, and the source scan names each spelling of the compiler-trust constants. */

removeScratch()

const SPIN = `function spin(stop: boolean): boolean {
  if (stop) return stop
  return spin(stop)
}
`
const SOURCE = `${SPIN}function even(stop: boolean): boolean { return stop ? true : odd(stop) }
function odd(stop: boolean): boolean { return stop ? false : even(stop) }
function failing(n: number): number {
  if (n + 1 === 0) return n
  return failing(n)
}
function counted(n: number): number { return n === 0 ? 7 : counted(n - 1) }
function never(): number { return never() }
function first(stop: boolean): boolean { return stop ? true : second(stop) }
function second(stop: boolean): boolean { return stop ? true : third(stop) }
function third(stop: boolean): boolean { return stop ? true : first(stop) }
function nothing(stop: boolean): void { if (stop) return; nothing(stop) }
export function ends(n: number): number { spin(true); return n }
export function statement(n: number): number { spin(false); return n }
export function unusedConst(n: number): number { const _r = spin(false); return n }
export function mapped(n: number): readonly number[] { return [n].map((x) => { spin(false); return x }) }
export function iterated(n: number): number { let a = 0; for (const x of [n]) { spin(false); a = x } return a }
export function tried(n: number): number { try { spin(false); return n } catch { return 1 } }
export function inLoop(n: number): number { let go = true; while (go) { spin(false); go = false } return n }
export function mutual(n: number): number { even(false); return n }
export function circle(n: number): number { first(false); return n }
export function isVoid(n: number): number { nothing(false); return n }
export function noEnd(n: number): number { never(); return n }
export function manyCalls(n: number): number { return counted(3000000) + n }
export function used(n: number): number { return spin(false) ? n : 0 }
export function argument(n: number, stop: boolean): number { spin(stop); return n }
export function canFail(n: number): number { failing(5); return n }
export function looped(n: number): number { let go = true; while (go) { go = true } return n }
`

/** Recursion where the values are Effects. `built…` runs one while it makes the Effect, the others inside the Effect they give. */
const EFFECTS = `import { Effect } from "effect"
${SPIN}const direct = (stop: boolean): Effect.Effect<boolean> => stop ? Effect.succeed(stop) : direct(stop)
const mapped = (stop: boolean): Effect.Effect<boolean> => stop ? Effect.succeed(stop) : Effect.map(mapped(stop), (b) => b)
export const endsInGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { spin(true); yield* direct(true); yield* mapped(true); return n })
export const builtDirect = (n: number): number => { direct(false); return n }
export const builtMapped = (n: number): number => { mapped(false); return n }
export const plainInGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { spin(false); return n })
export const directInGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { yield* direct(false); return n })
export const mappedInGen = (n: number): Effect.Effect<number> => Effect.gen(function* () { yield* mapped(false); return n })
export const gen = (stop: boolean): Effect.Effect<boolean> => Effect.gen(function* () { return stop ? stop : yield* gen(stop) })
export const genCaller = (n: number): Effect.Effect<number> => Effect.gen(function* () { yield* gen(false); return n })
export const flat = (stop: boolean): Effect.Effect<boolean> => stop ? Effect.succeed(stop) : Effect.flatMap(Effect.succeed(stop), (s) => flat(s))
export const flatCaller = (n: number): Effect.Effect<number> => Effect.gen(function* () { yield* flat(false); return n })
`

/** What the kernel proves of the model. `raw` is `spin` as it was emitted before T-P6-354, without its first statement. */
const PROOFS = `import Std.Tactic.BVDecide
import TsLeanProject.Index

namespace FixProofs
open TsLean TsLeanProject.Index

theorem spin_never : spin (ε := Empty) false = none := by
  apply spin.fixpoint_induct false (fun v => v = none)
  · intro c hc h
    exact Lean.Order.PartialOrder.rel_antisymm
      (Lean.Order.csup_le (x := (none : JsResult Empty Bool)) hc (fun y hy => by rw [h y hy]; exact Lean.Order.PartialOrder.rel_refl))
      Lean.Order.FlatOrder.rel.bot
  · intro r ih
    rw [ih]
    rfl

/-- The model gives \`statement\` no value. -/
theorem statement_none (n : JsNum) : statement (ε := Empty) n = none := by
  unfold statement
  rw [spin_never]
  rfl

def raw (stop : Bool) : JsResult Empty Bool := do
  if stop then
    return stop
  raw stop
partial_fixpoint

theorem raw_never : raw false = none := by
  apply raw.fixpoint_induct false (fun v => v = none)
  · intro c hc h
    exact Lean.Order.PartialOrder.rel_antisymm
      (Lean.Order.csup_le (x := (none : JsResult Empty Bool)) hc (fun y hy => by rw [h y hy]; exact Lean.Order.PartialOrder.rel_refl))
      Lean.Order.FlatOrder.rel.bot
  · intro r ih
    rw [ih]
    rfl

def rawStatement (n : JsNum) : JsResult Empty JsNum := do
  let _ ← raw false
  return n

def answered : Bool := (rawStatement (JsNum.int 3)).run.isSome

theorem answered_false : answered = false := by
  unfold answered rawStatement
  rw [raw_never]
  rfl

end FixProofs
`

/** The opposite, by each way to trust compiled code: Lean accepts all of it. When `by_native` fails after a change of `lean-toolchain`, Lean
 * has fixed the issue, and `TsLean.mayNotEnd` can go. */
const COMPILED = PROOFS.replace("end FixProofs\n", `theorem by_native : answered = true := by native_decide
theorem by_axiom : answered = true := Lean.ofReduceBool answered true rfl
theorem by_escaped_axiom : answered = true := Lean.«ofReduceBool» answered true rfl
theorem by_sat (x y : BitVec 8) : x &&& y = y &&& x := by bv_decide
theorem nonsense : (1 : Nat) = 2 := absurd (answered_false.symm.trans by_native) (by decide)

end FixProofs
`)

const line = (text: string, of: string): number => text.split("\n").findIndex((l) => l.includes(of)) + 1

let project = ""
let module: TsirModule
let effects: TsirModule
let oracle: OracleCommand

beforeAll(async () => {
  project = tsProject({ "index.ts": SOURCE })
  const { program } = await recorded(join(project, "tsconfig.json"), { root: project })
  module = program.modules.find((m) => m.path === "index.ts") as TsirModule
  const withEffects = tsProject({ "effects.ts": EFFECTS })
  mkdirSync(join(withEffects, "node_modules"))
  symlinkSync(join(REPO, "node_modules/effect"), join(withEffects, "node_modules/effect"))
  effects = (await recorded(join(withEffects, "tsconfig.json"), { root: withEffects })).program.modules.find((m) => m.path === "effects.ts") as TsirModule
  const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module, effects], repository: REPO }, join(tempDir("tsl-compiled-fixpoint-"), "ws"))
  if ("unavailable" in built) throw new Error(built.unavailable)
  oracle = built
}, 900000)

/** The recursions here that are no tail calls: they fill the stack, and the process of the oracle ends. */
const FILLS_THE_STACK = ["index.ts#mutual", "index.ts#circle", "index.ts#isVoid", "effects.ts#builtDirect", "effects.ts#builtMapped", "effects.ts#directInGen", "effects.ts#mappedInGen"]

/** What a recursion is given that has no answer, in ms of processor time (`given-time.ts` of the DRT), so a loaded machine changes nothing. Compiled code that
 * drops the call answers at once, and three million calls take half a second (T-P6-771). */
const ENDLESS_MS = 1000
const ENDS_MS = 3000

/** The oracle's answer to `name`, after a call that ends (the control: this process answers). "no answer": the DRT's
 * `div?`, a run that outlives its budget, or a full stack where that is what the recursion does. */
async function answer(name: string, args: readonly unknown[], limitMs: number): Promise<unknown> {
  const process = new OracleProcess(oracle, limitMs)
  try {
    const [control, a] = await process.ask([{ fn: "v:index.ts#ends", args: [{ int: "7" }] }, { fn: `v:${name}`, args }].map((q) => JSON.stringify(q)))
    expect(control).toEqual({ k: "ok", value: fromJson({ int: "7" }) })
    const none = a!.k === "timeout" || (FILLS_THE_STACK.includes(name) && a!.k === "crash" && a!.detail.includes("Stack overflow"))
    return none ? "no answer" : a!.k === "ok" || a!.k === "success" ? toJson(a!.value) : a
  } finally {
    process.close()
  }
}

describe("Lean issue 16887 on the pinned toolchain: no emitted form answers where the model has no value", () => {
  // Every row calls a recursion that never ends, so the model of each is `none` (`statement_none` below proves one).
  for (const [name, args] of [
    ...["statement", "unusedConst", "iterated", "tried", "inLoop", "mutual", "circle", "isVoid", "mapped", "noEnd", "used", "canFail", "looped"].map((form) => [form, [{ int: "3" }]] as const),
    ["argument", [{ int: "3" }, false]],
  ] as const) {
    it(`${name}: the compiled code does not answer`, async () => {
      expect(await answer(`index.ts#${name}`, args, ENDLESS_MS)).toBe("no answer")
    })
  }

  it("a recursion of three million calls ends, on no more stack than one call", async () => {
    expect(await answer("index.ts#manyCalls", [{ int: "3" }], ENDS_MS)).toEqual({ int: "10" })
  })

  const NO_SERVICES = { rec: [] }
  for (const [name, services] of [["builtDirect", []], ["builtMapped", []], ["plainInGen", [NO_SERVICES]], ["directInGen", [NO_SERVICES]], ["mappedInGen", [NO_SERVICES]]] as const) {
    it(`${name}, with Effects: the compiled code does not answer`, async () => {
      expect(await answer(`effects.ts#${name}`, [{ int: "3" }, ...services], ENDLESS_MS)).toBe("no answer")
    })
  }

  it("the same recursions with Effects answer where they end", async () => {
    expect(await answer("effects.ts#endsInGen", [{ int: "3" }, NO_SERVICES], ENDS_MS)).toEqual({ int: "3" })
  })

  it("a function that calls itself inside the Effect it gives is refused, in a generator and in a callback, and so is its caller", () => {
    const { declarations } = translate([effects])
    const of = (name: string): unknown => {
      const d = declarations.get(`v:effects.ts#${name}`)!
      return d.status === "refused" ? [d.code, d.detail.split(":")[0]] : [d.status, d.recursive]
    }
    expect(["direct", "mapped"].map(of)).toEqual([["emitted", true], ["emitted", true]])
    expect(["gen", "flat"].map(of)).toEqual(Array(2).fill(["TSL-E500", "is recursive and is used as a value"]))
    expect(["genCaller", "flatCaller"].map(of)).toEqual([["TSL-E507", "uses gen, which the translator refused (TSL-E500)"], ["TSL-E507", "uses flat, which the translator refused (TSL-E500)"]])
  })
})

describe("what the DRT concludes where the model has no value (EL-COMP-009 §7.2)", () => {
  const drt = (root: string): Promise<DrtReport> => {
    const { functions, codec, literals } = corpusFunctions([module], root)
    return runDrt({
      functions: functions.filter((f) => f.name === "statement"), codec, literals, oracle, modules: [{ path: "index.ts", tsirHash: "0".repeat(64) }],
      seed: 0x7e6315, casesPerFunction: 4, timeoutMs: ENDLESS_MS, profile: "test", maxShrinks: 5,
    })
  }

  /** [cases that agree, that throw, that differ, that the harness failed, outside the model] */
  const counts = async (root: string): Promise<readonly number[]> => {
    const f = (await drt(root)).functions[0]!
    return [f.ok, f.throw, f.divergences, f.harness, Object.values(f.outside).reduce((a, b) => a + b, 0)]
  }

  it("Node's recursion never ends either: every case is outside, none is an agreement", async () => {
    expect(await counts(project)).toEqual([0, 0, 0, 0, 4])
  }, 300000)

  it("Node ends where the model does not: every case is outside, none is an agreement", async () => {
    // The oracle is the translation of SOURCE; Node runs a program whose `spin` ends, so the translation is wrong.
    expect(await counts(tsProject({ "index.ts": SOURCE.replace(SPIN, "function spin(stop: boolean): boolean {\n  return stop\n}\n") }))).toEqual([0, 0, 0, 0, 4])
  }, 300000)
})

describe("no verdict rests on compiled code", () => {
  const verify = async (proofs: string): Promise<{ readonly code: number; readonly stdout: string; readonly report: Report }> => {
    const out = tempDir("tsl-compiled-fixpoint-verify-")
    mkdirSync(join(out, "proofs"))
    writeFileSync(join(out, "proofs/FixProofs.lean"), proofs)
    const r = await verifyInProcess(
      ["--gate", "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--proofs", "FixProofs", "--proof-dir", join(out, "proofs"), "--report", join(out, "r.json")],
      processToolchain(resolveLake()),
    )
    return { ...r, report: jsonFrom<Report>(r, join(out, "r.json")) }
  }

  it("`ts-lean verify` proves that the model has no value where the compiled code answers", async () => {
    const r = await verify(PROOFS)
    expect(r.code, r.stdout).toBe(0)
    expect(r.report.theorems.map((t) => [t.name, t.status])).toEqual(["answered_false", "raw_never", "spin_never", "statement_none"].map((t) => [`FixProofs.${t}`, "PROVEN"]))
  }, 900000)

  it("`ts-lean verify` refuses the opposite by native_decide, by the axiom under each spelling and by bv_decide", async () => {
    const r = await verify(COMPILED)
    expect(r.code, r.stdout).toBe(1)
    // Lean itself accepts all of them: the build passes, the audit does not.
    expect(r.report.steps.map((s) => [s.step, s.status]).slice(2, 4), r.stdout).toEqual([["build", "pass"], ["audit", "fail"]])
    expect(r.report.theorems.filter((t) => t.status === "PROVEN")).toEqual([])
    const audit = r.report.steps.find((s) => s.step === "audit")!.failures.map((f) => ({ line: f.lean?.line, message: f.message }))
    for (const [theorem, name] of [["by_native", "native_decide"], ["by_axiom", "ofReduceBool"], ["by_escaped_axiom", "ofReduceBool"]] as const) {
      expect(audit).toContainEqual({ line: line(COMPILED, `${theorem} :`), message: `forbidden Lean token "${name}"` })
    }
    for (const theorem of ["by_native", "by_axiom", "by_escaped_axiom", "by_sat", "nonsense"]) {
      expect(audit.filter((f) => f.message.startsWith(`FixProofs.${theorem} depends on disallowed axiom `)), theorem).not.toEqual([])
    }
  }, 900000)
})

describe("the source scan names every spelling of a refused constant", () => {
  // A toolchain that runs nothing: the kernel audit does not complete (one `incomplete` finding), and the library's own files are scanned.
  const none: LeanToolchain = { id: "none", build: () => ({ exit: 1, diagnostics: [], lines: [] }), elaborate: () => ({ exit: 1, diagnostics: [], lines: [] }), inspect: () => ({ exit: 1, diagnostics: [], lines: [], report: null }), version: () => "" }
  /** The findings of the scan in the file `<srcDir>/<library>/X.lean`. */
  const scan = (text: string, library = "Lib", srcDir = "."): string[] => {
    const dir = tempDir("tsl-compiled-fixpoint-scan-")
    mkdirSync(join(dir, srcDir, library), { recursive: true })
    writeFileSync(join(dir, "lakefile.toml"), `name = "scan"\n\n[[lean_lib]]\nname = "${library}"\nsrcDir = "${srcDir}"\n`)
    writeFileSync(join(dir, srcDir, library, "X.lean"), `${text}\n`)
    const { findings } = auditLibrary(none, dir, library)
    expect(findings.at(-1)?.kind).toBe("incomplete")
    return findings.slice(0, -1).map((f) => ("line" in f ? `${f.line}: ${f.detail}` : JSON.stringify(f)))
  }
  const token = (name: string, at = 1): string[] => [`${at}: forbidden Lean token ${JSON.stringify(name)}`]

  it("in a generated, a library and a proof file alike", () => {
    for (const [library, srcDir] of [["TsLeanProject", "."], ["TsLean", "lean"], ["FixProofs", "proofs"]] as const) {
      expect(scan("theorem t : p := by native_decide", library, srcDir), library).toEqual(token("native_decide"))
      expect(scan("theorem t : p := Lean.ofReduceBool a b rfl", library, srcDir), library).toEqual(token("ofReduceBool"))
    }
  })

  for (const [text, name] of [
    ["ofReduceBool a b rfl", "ofReduceBool"],
    ["_root_.Lean.ofReduceNat a b rfl", "ofReduceNat"],
    ["Lean.«ofReduceBool» a b rfl", "ofReduceBool"],
    ["«Lean».ofReduceBool a b rfl", "ofReduceBool"],
    ["«Lean».«ofReduceBool» a b rfl", "ofReduceBool"],
    ["«ofReduceBool» a b rfl", "ofReduceBool"],
    ["Lean.trustCompiler", "trustCompiler"],
    ["Lean.reduceBool c", "reduceBool"],
    ["Lean.reduceNat c", "reduceNat"],
    ["_root_.sorryAx _", "sorryAx"],
    ["Lean.Meta.nativeEqTrue n e", "nativeEqTrue"],
    ["Lean.Environment.addDeclCore env", "addDeclCore"],
    ["Lean.addAndCompile d", "addAndCompile"],
    ["Lean.addAndCompileUnsafe d", "addAndCompileUnsafe"],
    ["Lean.setEnv e", "setEnv"],
    ["Lean.modifyEnv f", "modifyEnv"],
    ["Lean.debug.skipKernelTC", "skipKernelTC"],
    ['s!"{Lean.ofReduceBool}"', "ofReduceBool"],
  ] as const) {
    it(`refused: ${text}`, () => {
      expect(scan(`def x :=\n  ${text}`)).toEqual(token(name, 2))
    })
  }

  it("after a string literal that can be read two ways, once", () => {
    expect(scan('def x := (f "{"a"}", Lean.a.ofReduceBool, Lean.«ofReduceNat»)').map((l) => l.replace(/^1: forbidden Lean token /, ""))).toEqual(['"ofReduceBool"', '"ofReduceNat"'])
  })

  it("after such a literal far down the file, where a window of the scan starts after its first line, at its own line", () => {
    const text = `${"\n".repeat(600)}def x := "{"a"}"\ndef y := Lean.«ofReduceBool» a b rfl\ndef z := Lean.ofReduceNat a b rfl`
    expect(scan(text).sort()).toEqual([...token("ofReduceBool", 602), ...token("ofReduceNat", 603)])
  })

  it("a name of the program is not cut from its namespace where a window of the scan starts", () => {
    // The text after a literal with two readings is scanned with the 512 characters before it.
    for (const name of ["ofReduceBool", "«ofReduceBool»"]) {
      const literal = '"{"a"}"'
      expect(scan(`def x := f my.${name}${" ".repeat(512 - name.length - literal.length)}${literal} + 1`), name).toEqual([])
    }
  })

  for (const text of [
    "cfg.setEnv", // a field of the program's own record
    "(cfg).setEnv",
    ".setEnv",
    "TsLeanProject.Lean.setEnv", // a module of the program named `lean`
    "my.ofReduceBool",
    "Lean.ofReduceBool'",
    "Lean.my_ofReduceBool",
    "Lean.«ofReduceBool#0»",
    "«sorry» + x.sorry", // a keyword escaped or after a dot is a name
    '"Lean.ofReduceBool «ofReduceBool»"',
    "1 -- Lean.ofReduceBool «ofReduceBool»",
    "1 /- Lean.«ofReduceBool» -/",
  ]) {
    it(`accepted: ${text}`, () => {
      expect(scan(`def x :=\n  ${text}`)).toEqual([])
    })
  }
})
