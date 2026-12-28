/**
 * Step vocabulary for the `ts-lean verify` CLI contract (REQ-EL-012,
 * BDD-S41..S45; the ADR-EL-010 loop lowering and the ADR-EL-013 file and
 * axiom boundaries, BDD-S57..S61, T-P2-17). Steps invoke the real CLI (`ts-lean verify --project`) as a
 * child process on a fresh temp project per scenario (outside the
 * repository: the project needs nothing but TypeScript), with an optional
 * proof library, and assert on the exit code, the text summary and the
 * `tsl-report/1` document it writes. The generated Lake workspace requires
 * this repository for TsLean, so the build is real Lean.
 */
import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"
import { runCommand } from "../../tests/support/run-command.mjs"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))

const TSCONFIG = JSON.stringify({
  compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true },
  include: ["./**/*.ts"],
})

const DOUBLE = "export function double(n: number): number {\n  return n * 2\n}\n"

/** The loop project (ADR-EL-010): a `for…of` left by an early `return` (a Lean `for`), a `while` that never
 * ends (a `TsLean.Loop.run`), and a `return` out of a `finally` block, which no lowering preserves (`TSL-E504`). */
const LOOPS = [
  "export function firstAbove(xs: readonly number[], limit: number): number {",
  "  for (const x of xs) {",
  "    if (x > limit) {",
  "      return x",
  "    }",
  "  }",
  "  return -1",
  "}",
  "",
  "export function forever(n: number): number {",
  "  let i = n",
  "  while (i === i) {",
  "    i = i",
  "  }",
  "  return i",
  "}",
  "",
  "export function cleanup(n: number): number {",
  "  try {",
  "    return n",
  "  } finally {",
  "    return 0",
  "  }",
  "}",
  "",
].join("\n")

/** The generated module of `index.ts` under the default root namespace. */
const INDEX_LEAN = path.join("TsLeanProject", "Index.lean")

/** A file the user wrote on the generated tree (ADR-EL-013): it must survive every run byte for byte. */
const HAND_WRITTEN = "theorem mine : True := trivial\n"

interface ReportFailure {
  readonly message: string
  readonly ts: readonly { readonly decl: string; readonly file: string; readonly line: number; readonly column: number }[]
}
interface Report {
  readonly verdict: string
  readonly steps: readonly { readonly step: string; readonly status: string; readonly failures: readonly ReportFailure[] }[]
  readonly theorems: readonly { readonly name: string; readonly status: string; readonly kernelChecked: boolean; readonly axioms: readonly string[]; readonly about: readonly string[] }[]
  readonly declarations: readonly { readonly id: string; readonly extraction: { readonly status: string }; readonly translation: { readonly status: string; readonly codes: readonly string[] }; readonly build: string }[]
}

interface VerifyRun {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
  readonly report: Report | null
  readonly wroteTsir: boolean
  /** The generated `TsLeanProject/Index.lean`, read before the temp project is removed (`null`: not written). */
  readonly lean: string | null
  /** The hand-written file the scenario put on the generated tree, as it is after the run (`null`: gone). */
  readonly handWritten: string | null
}

/** Per-scenario state (vitest runs with isolate:false; every Given resets it). */
let root: string | undefined
let proofLibrary: string | undefined
let lastRun: VerifyRun | undefined
/** The workspace-relative path of the hand-written file the scenario placed, if any. */
let handWrittenPath: string | undefined

function freshProject(files: Readonly<Record<string, string>>): void {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
  lastRun = undefined
  proofLibrary = undefined
  handWrittenPath = undefined
  root = mkdtempSync(path.join(tmpdir(), "tsl-bdd-verify-"))
  mkdirSync(path.join(root, "project"))
  writeFileSync(path.join(root, "project", "tsconfig.json"), TSCONFIG)
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(root, "project", name), text)
}

/** A JS integer as a `JsNum` term. */
const num = (n: number): string => (n < 0 ? `(JsNum.int (${n}))` : `(JsNum.int ${n})`)

/** `double N = M`, `firstAbove [A, B, …] L = M` → the Lean statement about the translated function. */
function leanClaim(claim: string): string {
  const double = /^double (\d+) = (\d+)$/.exec(claim)
  if (double !== null) return `double (ε := Empty) ${num(Number(double[1]))} = pure ${num(Number(double[2]))}`
  const first = /^firstAbove \[([-\d, ]*)\] (-?\d+) = (-?\d+)$/.exec(claim)
  if (first !== null) {
    const xs = (first[1] ?? "").split(",").map((x) => x.trim()).filter((x) => x !== "").map((x) => num(Number(x)))
    return `firstAbove (ε := Empty) [${xs.join(", ")}] ${num(Number(first[2]))} = pure ${num(Number(first[3]))}`
  }
  assert.fail(`unsupported claim "${claim}" (expected "double <n> = <m>" or "firstAbove [<xs>] <limit> = <m>")`)
}

/** A claim and the proof the scenario gives it: a closed computation is `rfl`; `forever N diverges` is the
 * divergence of a `TsLean.Loop.run` loop, proved from its invariant (`run_eq_none_of_invariant`, ADR-EL-010). */
function provedClaim(claim: string): { readonly statement: string; readonly proof: readonly string[] } {
  const diverges = /^forever (\d+) diverges$/.exec(claim)
  if (diverges === null) return { statement: leanClaim(claim), proof: ["by rfl"] }
  const start = num(Number(diverges[1]))
  return {
    statement: `(forever (ε := Empty) ${start}).run = none`,
    proof: [
      "by",
      "  unfold forever",
      "  dsimp only",
      `  rw [TsLean.Loop.run_eq_none_of_invariant _ (fun s => s = ${start}) ?h _ rfl]`,
      "  · rfl",
      "  · intro s hs",
      "    subst hs",
      "    exact ⟨_, rfl, rfl⟩",
    ],
  }
}

/** Writes `proofs/<lib>.lean` holding `declarations` (each a list of lines) in `namespace <lib>`. */
function writeProofLibrary(lib: string, declarations: readonly (readonly string[])[]): void {
  assert.ok(root !== undefined, "no temp project was created")
  proofLibrary = lib
  mkdirSync(path.join(root, "proofs"), { recursive: true })
  writeFileSync(
    path.join(root, "proofs", `${lib}.lean`),
    ["import TsLeanProject.Index", "", `namespace ${lib}`, "open TsLean TsLeanProject.Index", "", ...declarations.flatMap((d) => [...d, ""]), `end ${lib}`, ""].join("\n"),
  )
}

function writeProofs(lib: string, theorem: string, statement: string, proof: string): void {
  writeProofLibrary(lib, [[`theorem ${theorem} : ${statement} := by ${proof}`]])
}

function runVerify(withProofs: boolean): void {
  const dir = root
  assert.ok(dir !== undefined, "no temp project was created")
  const report = path.join(dir, "out", "report.json")
  const workspace = path.join(dir, "out", "workspace")
  const proofs = withProofs ? ["--proofs", proofLibrary ?? "", "--proof-dir", path.join(dir, "proofs")] : []
  try {
    const r = runCommand(
      process.execPath,
      ["--experimental-strip-types", path.join(REPO_ROOT, "packages/cli/src/main.ts"), "verify", "--gate", "--project", path.join(dir, "project", "tsconfig.json"), "--workspace", workspace, "--report", report, ...proofs],
      // Below the 900 s that the feature gives a scenario.
      { cwd: REPO_ROOT, limitMs: 800_000 },
    )
    lastRun = {
      status: r.code,
      stdout: r.stdout,
      stderr: r.stderr,
      report: existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as Report) : null,
      wroteTsir: existsSync(path.join(workspace, "tsir")),
      lean: existsSync(path.join(workspace, INDEX_LEAN)) ? readFileSync(path.join(workspace, INDEX_LEAN), "utf8") : null,
      handWritten: handWrittenPath !== undefined && existsSync(path.join(workspace, handWrittenPath)) ? readFileSync(path.join(workspace, handWrittenPath), "utf8") : null,
    }
  } finally {
    // The temp project never outlives its scenario, assertion failure or not.
    rmSync(dir, { recursive: true, force: true })
    root = undefined
  }
}

function run(): VerifyRun {
  assert.ok(lastRun !== undefined, "verify did not run")
  return lastRun
}

function report(): Report {
  const r = run()
  assert.ok(r.report !== null, `no report written; stdout: ${r.stdout.slice(0, 500)} stderr: ${r.stderr.slice(0, 500)}`)
  return r.report
}

/** The generated definition of `name` in `TsLeanProject/Index.lean`: its `def` line up to the next declaration
 * or the end of its namespace. */
function leanDef(name: string): string {
  const lean = run().lean
  assert.ok(lean !== null, "no generated TsLeanProject/Index.lean")
  const lines = lean.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `))
  assert.ok(start >= 0, `no \`def ${name}\` in the generated module:\n${lean}`)
  // The body is indented; the first unindented line after the `def` line ends it.
  const rest = lines.slice(start + 1).findIndex((l) => /^(def |theorem |end |namespace |-- )/.test(l))
  return lines.slice(start, rest < 0 ? undefined : start + 1 + rest).join("\n")
}

function stepOf(name: string): Report["steps"][number] {
  const s = report().steps.find((x) => x.step === name)
  assert.ok(s !== undefined, `the report has no ${name} step`)
  return s
}

export const verifySteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("a temp project whose module {string} exports the function {string}", function* (module: string, fn: string) {
    assert.equal(`${module}#${fn}`, "index.ts#double", "the vocabulary knows one project: index.ts exporting double")
    freshProject({ [module]: DOUBLE })
  })

  Given("a temp project whose module {string} also declares a variable with a type error on line {int}", function* (module: string, line: number) {
    // DOUBLE is three lines; the ill-typed declaration is the fourth.
    assert.equal(line, 4)
    freshProject({ [module]: `${DOUBLE}export const broken: number = "not a number"\n` })
  })

  Given("a temp project whose module {string} exports the loop functions {string}, {string} and {string}", function* (module: string, a: string, b: string, c: string) {
    assert.equal(`${module}#${a},${b},${c}`, "index.ts#firstAbove,forever,cleanup", "the loop vocabulary knows one project: index.ts exporting firstAbove, forever and cleanup")
    freshProject({ [module]: LOOPS })
  })

  Given("the workspace already holds a hand-written file {string}", function* (rel: string) {
    assert.ok(root !== undefined, "no temp project was created")
    handWrittenPath = rel
    const file = path.join(root, "out", "workspace", rel)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, HAND_WRITTEN)
  })

  Given("a proof library {string} whose theorem {string} proves {string}", function* (lib: string, theorem: string, claim: string) {
    const { statement, proof } = provedClaim(claim)
    writeProofLibrary(lib, [[`theorem ${theorem} : ${statement} := ${proof[0]}`, ...proof.slice(1)]])
  })

  Given("a proof library {string} whose theorem {string} claims {string}", function* (lib: string, theorem: string, claim: string) {
    // The same proof as the true claim: `rfl` cannot close a false one.
    writeProofs(lib, theorem, leanClaim(claim), "rfl")
  })

  Given("a proof library {string} whose theorem {string} states {string} by sorry", function* (lib: string, theorem: string, claim: string) {
    writeProofs(lib, theorem, leanClaim(claim), "sorry")
  })

  Given("a proof library {string} whose theorem {string} states {string} by an axiom", function* (lib: string, theorem: string, claim: string) {
    // The axiom states the claim itself: the theorem type-checks, and only the audit can tell it is not proved.
    writeProofLibrary(lib, [[`axiom ${theorem}_ax : ${leanClaim(claim)}`], [`theorem ${theorem} : ${leanClaim(claim)} := ${theorem}_ax`]])
  })

  When("verify runs on the project with the proof library", function* () {
    assert.ok(proofLibrary !== undefined, "no proof library was written")
    runVerify(true)
  })

  When("verify runs on the project without a proof library", function* () {
    runVerify(false)
  })

  Then("the verify exit status is {int}", function* (expected: number) {
    const r = run()
    assert.equal(r.status, expected, `stdout: ${r.stdout.slice(0, 2000)} stderr: ${r.stderr.slice(0, 1000)}`)
  })

  Then("every verify step passes", function* () {
    const doc = report()
    assert.deepEqual(doc.steps.map((s) => [s.step, s.status]), [["extract", "pass"], ["translate", "pass"], ["build", "pass"], ["audit", "pass"], ["theorems", "pass"]])
    assert.equal(doc.verdict, "pass")
    assert.ok(run().stdout.includes("verify: verdict pass"), run().stdout)
  })

  Then("theorem {string} is PROVEN, kernel-checked, about {string}", function* (name: string, decl: string) {
    const t = report().theorems.find((x) => x.name === name)
    assert.ok(t !== undefined, `theorem ${name} not reported`)
    assert.equal(t.status, "PROVEN")
    assert.equal(t.kernelChecked, true)
    assert.deepEqual(t.about, [decl])
    const row = report().declarations.find((d) => d.id === decl)
    assert.ok(row !== undefined, `no declaration row ${decl}`)
  })

  Then("theorem {string} is UNPROVEN, depending on {string}", function* (name: string, axiom: string) {
    const t = report().theorems.find((x) => x.name === name)
    assert.ok(t !== undefined, `theorem ${name} not reported`)
    assert.equal(t.status, "UNPROVEN")
    assert.ok(t.axioms.includes(axiom), `axioms: ${t.axioms.join(", ")}`)
    assert.equal(report().verdict, "fail")
  })

  Then("the {string} step fails at {string} for {string}", function* (name: string, at: string, decl: string) {
    const s = stepOf(name)
    assert.equal(s.status, "fail")
    const [file, line, column] = at.split(":")
    const located = s.failures.find((f) => f.ts.some((t) => t.decl === decl && t.file === file && t.line === Number(line) && t.column === Number(column)))
    assert.ok(located !== undefined, `no ${name} failure at ${at} (${decl}): ${JSON.stringify(s.failures)}`)
    // The text summary names the TS location too (what a user reads).
    assert.ok(run().stdout.includes(`— at ${at} (${decl})`), run().stdout)
  })

  Then("the {string} step fails at {string} with {string}", function* (name: string, at: string, code: string) {
    const s = stepOf(name)
    assert.equal(s.status, "fail")
    assert.ok(s.failures.some((f) => f.message.startsWith(`${at}: ${code} `)), JSON.stringify(s.failures))
    assert.ok(run().stdout.includes(`${at}: ${code} `), run().stdout)
  })

  Then("the {string}, {string}, {string} and {string} steps are skipped", function* (a: string, b: string, c: string, d: string) {
    for (const name of [a, b, c, d]) assert.equal(stepOf(name).status, "skipped", name)
  })

  Then("the {string}, {string} and {string} steps are skipped", function* (a: string, b: string, c: string) {
    for (const name of [a, b, c]) assert.equal(stepOf(name).status, "skipped", name)
  })

  Then("the {string} step fails because {string} is not a file it generates", function* (name: string, rel: string) {
    assert.equal(stepOf(name).status, "fail")
    const out = run().stdout
    assert.ok(out.includes(`${rel}: on a path the translator owns`) && out.includes("but not a file it generates") && out.includes("(nothing was written)"), out)
  })

  Then("the hand-written file {string} is unchanged", function* (rel: string) {
    assert.equal(rel, handWrittenPath, "the scenario placed another file")
    assert.equal(run().handWritten, HAND_WRITTEN, `${rel} was overwritten or deleted`)
  })

  Then("the generated Lean lowers {string} to a Lean for loop", function* (name: string) {
    const def = leanDef(name)
    assert.match(def, /^\s+for \w+ in \w+ do$/m, def)
    assert.doesNotMatch(def, /TsLean\.Loop\.run/, def)
  })

  Then("the generated Lean lowers {string} to TsLean.Loop.run", function* (name: string) {
    const def = leanDef(name)
    assert.match(def, /← TsLean\.Loop\.run \(ε := ε\)/, def)
    assert.match(def, /pure \(TsLean\.Loop\.Step\.next /, def)
    assert.doesNotMatch(def, /^\s+for \w+ in /m, def)
  })

  Then("declaration {string} is refused by the translator with {string}", function* (decl: string, code: string) {
    const row = report().declarations.find((d) => d.id === decl)
    assert.ok(row !== undefined, `no declaration row ${decl}`)
    assert.deepEqual([row.extraction.status, row.translation.status, row.translation.codes], ["extracted", "refused", [code]])
    assert.equal(row.build, "not-reached")
  })

  Then("the generated Lean states {string} in place of {string}", function* (refusal: string, name: string) {
    const lean = run().lean
    assert.ok(lean !== null, "no generated TsLeanProject/Index.lean")
    assert.ok(lean.split("\n").some((l) => l.startsWith(`-- ${refusal}`)), lean)
    assert.ok(!lean.split("\n").some((l) => l.startsWith(`def ${name} `)), `a refused declaration was emitted:\n${lean}`)
  })

  Then("no TSIR was written to the workspace", function* () {
    assert.equal(run().wroteTsir, false, "a refused project must not write TSIR")
  })

  Then("no theorem is reported", function* () {
    assert.deepEqual(report().theorems, [])
  })

  Then("declaration {string} is extracted, translated and built", function* (decl: string) {
    const row = report().declarations.find((d) => d.id === decl)
    assert.ok(row !== undefined, `no declaration row ${decl}`)
    assert.deepEqual([row.extraction.status, row.translation.status, row.build], ["extracted", "translated", "built"])
  })
})
